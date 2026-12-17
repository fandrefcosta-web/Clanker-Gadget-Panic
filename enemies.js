'use strict';

/* =====================================================================
 *  CLANKER: GADGET PANIC!  —  enemies.js
 *  The yokai (art from the Aoki Forest enemy sheet, plus the umbrella):
 *    Forest Slime   — oozes along and leaps at Clanker (1 hit)         [type 'walker']
 *    Karakasa       — one-eyed umbrella spirit; drifts and rains down  [type 'drone']
 *    Kitsune Spirit — floating fox that throws spirit flames (2 hits)  [type 'hopper']
 *    Forest Kamikaze — straw-hat swordsman that dashes and slashes (3 hits) [type 'lantern']
 *  and the World 1 boss, VENDO-TRON the giant vending machine.
 *  Slash enemies with the katana to defeat them; touching them hurts.
 * ===================================================================== */

/* ---------------------------------------------------------------------
 * Sprites — playful yokai from Japanese folklore (original pixel art).
 * All share one outline, one shading style and white eyes with dark
 * pupils, so they read as one cast.
 * ------------------------------------------------------------------- */
const YOKAI_COLORS = {
  w: '#ffffff', p: '#1b1233', s: '#ff9aa8',                      // eyes, pupils, blush
  b: '#b06e3c', B: '#d8975e', d: '#6e3f22', c: '#f6e2c0', m: '#4a3030', n: '#1b1233', a: '#c8702a', A: '#8a4a1a',  // tanuki
  g: '#5cc24a', G: '#9fe07a', D: '#2f8a45', h: '#1f6a4a', y: '#ffc23a', Y: '#d9901a', l: '#7fd6ff', L: '#e2f7ff',   // kappa
  t: '#a8703a', T: '#d39a5a', e: '#f2e8a8',                                                                         // kappa shell & belly
};
const ONI_SKINS = {
  red: { r: '#e8434f', R: '#ff8590', q: '#a82a35' },
  blue: { r: '#3d7fe0', R: '#8ab6ff', q: '#2a55a0' },
};

function spriteFrom(rows, pal) {
  const h = rows.length, w = rows[0].length;
  rows.forEach((r, i) => { if (r.length !== w) throw new Error(`yokai row ${i} is ${r.length} wide, expected ${w}: ${r}`); });
  return Art.upscale(Art.outlined(w, h, (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? null : pal[rows[y][x]] || null)));
}

/** Replace rows of a base sprite: patch = {rowIndex: 'new row'} */
const withRows = (base, patch) => base.map((r, i) => (patch[i] !== undefined ? patch[i] : r));

function buildEnemySprites() {
  // Animated yokai cut from the Aoki Forest enemy sheet (frames face right; the engine mirrors them).
  const P = (n) => A16.prFeet(n);
  const seq = (n, k) => Array.from({ length: k }, (_, i) => P(`${n}_${i}`));
  const kar = P('karakasa');
  const sprites = {
    slime: { idle: seq('slime_idle', 5), move: seq('slime_move', 6), hurt: P('slime_hurt'), dead: P('slime_defeat') },
    kitsune: { idle: seq('kitsune_idle', 4), move: seq('kitsune_move', 4), hurt: P('kitsune_hurt'), dead: P('kitsune_defeat') },
    kamikaze: { idle: seq('kamikaze_idle', 3), move: seq('kamikaze_move', 4), attack: seq('kamikaze_attack', 3), hurt: P('kamikaze_hurt'), dead: P('kamikaze_defeat') },
    karakasa: { float: [kar, kar, kar, kar], attack: [kar, kar], hurt: kar },
    flame: A16.pr('kitsune_flame'),
    can: A16.prop('can'),
    bottle: A16.prop('bottle'),
    crate: A16.prop('drink_crate'),
  };
  sprites.flash = new Map();
  for (const set of [sprites.slime, sprites.kitsune, sprites.kamikaze, sprites.karakasa]) {
    for (const v of Object.values(set)) for (const img of [].concat(v)) if (!sprites.flash.has(img)) sprites.flash.set(img, whiteOf(img));
  }
  return sprites;
}

function whiteOf(img) {
  const [cv, ctx] = Art.canvas(img.width, img.height);
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, img.width, img.height);
  return cv;
}

/** VENDO-TRON, cut straight from the concept print; its moods are shown by how it moves. */
class BossArt {
  constructor() {
    this.img = A16.prFeet('boss');
    this.white = whiteOf(this.img);
  }

  pick(boss) {
    if (boss.state !== 'defeat' && boss.flash > 0 && Math.floor(boss.flash * 30) % 2 === 0) return this.white;
    return this.img;
  }
}


/* ---------------------------------------------------------------------
 * Shared body physics for walking enemies
 * ------------------------------------------------------------------- */
function enemyMove(e, level, dt) {
  e.vy = Math.min(e.vy + 2000 * dt, 900);
  const solids = level.solidsNear(e);
  let hitWall = false;
  e.x += e.vx * dt;
  for (const s of solids) {
    if (s.oneway || !Util.overlaps(e, s)) continue;
    e.x = e.vx > 0 ? s.x - e.w : s.x + s.w;
    hitWall = true;
  }
  if (e.x < 0 || e.x + e.w > level.width) { e.x = Util.clamp(e.x, 0, level.width - e.w); hitWall = true; }
  const prevBottom = e.y + e.h;
  e.y += e.vy * dt;
  e.onGround = false;
  for (const s of solids) {
    if (!Util.overlaps(e, s)) continue;
    if (s.oneway) {
      if (e.vy >= 0 && prevBottom <= s.y + 2 + Math.abs(s.dy || 0)) { e.y = s.y - e.h; e.vy = 0; e.onGround = true; }
      continue;
    }
    if (e.vy > 0) { e.y = s.y - e.h; e.onGround = true; } else { e.y = s.y + s.h; }
    e.vy = 0;
  }
  return hitWall;
}

/** True if there is something to stand on just ahead of the enemy's feet. */
function groundAhead(e, level) {
  const px = e.facing > 0 ? e.x + e.w + 2 : e.x - 2;
  const py = e.y + e.h + 4;
  return level.solids.some((s) => px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h);
}


/* ---------------------------------------------------------------------
 * Enemy
 * ------------------------------------------------------------------- */
const ENEMY_STATS = {
  walker: { w: 42, h: 34, speed: 48, score: 200, hp: 1, name: 'SLIME' },
  drone: { w: 40, h: 44, speed: 0, score: 300, hp: 2, name: 'KARAKASA' },
  hopper: { w: 34, h: 50, speed: 0, score: 300, hp: 2, name: 'KITSUNE' },
  lantern: { w: 36, h: 54, speed: 0, score: 500, hp: 3, name: 'KAMIKAZE' },
};
// Forest Kamikaze: walks, crouches with its blade up ("!"), then dashes forward in a slash
const ONI = { walk: 40, charge: 340, sight: 300, warn: 0.5, chargeTime: 0.55, rest: 0.9, leash: 4 * 48 };

class Enemy {
  constructor(def, sprites) {
    const st = ENEMY_STATS[def.type];
    Object.assign(this, { type: def.type, w: st.w, h: st.h, score: st.score, hp: st.hp, armored: !!st.armored });
    this.flash = 0;
    this.fireTimer = 1.5 + Math.random();      // shooters: time until the next shot
    this.telegraph = 0;                         // shooters glow before they fire
    this.sprites = sprites;
    this.homeX = def.x;
    this.x = def.x - this.w / 2;
    this.y = def.y - this.h;
    if (def.type === 'hopper') this.y -= 40;     // the kitsune floats a little above the ground
    this.anchorY = this.y;
    this.range = def.range;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1;
    this.onGround = false;
    this.state = 'alive';
    this.t = Math.random() * 5;
    this.hopTimer = 1 + Math.random();
    this.rot = 0;
    this.prevX = this.x;
    this.prevY = this.y;
    this.skin = Util.hash(Math.floor(def.x), 3) < 0.5 ? 'red' : 'blue';   // oni come in red and blue
    this.mode = 'walk';          // oni: walk | warn | charge | rest
    this.modeTime = 0;
    this.throwAnim = 0;          // tanuki / kappa throwing pose
  }

  get alive() { return this.state === 'alive'; }

  update(dt, game) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    if (this.state === 'dead') {
      this.vy += 1600 * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.rot += dt * 9;
      if (this.y > CONFIG.height + 120) this.state = 'gone';
      return;
    }
    if (this.frozen > 0) {                       // ICE KATANA: stuck in ice, can't move or attack
      this.frozen -= dt;
      this.telegraph = 0;
      this.leaping = false;
      if (this.type !== 'drone' && this.type !== 'hopper') { this.vx = 0; enemyMove(this, game.level, dt); }   // floaters freeze in mid-air
      return this.checkDrown();
    }
    // Sleep when far off-screen (saves work; keeps enemies where you left them)
    const cam = game.camera;
    if (this.x + this.w < cam.x - 500 || this.x > cam.x + CONFIG.width + 500) return;
    const level = game.level, p = game.player;

    const toP = p.x + p.w / 2 - (this.x + this.w / 2);
    const upP = p.y + p.h - (this.y + this.h);
    this.throwAnim = Math.max(0, this.throwAnim - dt);
    if (this.type === 'walker') {
      // FOREST SLIME: oozes back and forth; when Clanker is close it wobbles ("!") and leaps at him
      const seen = Math.abs(toP) < 230 && Math.abs(upP) < 100 && !p.hidden;
      if (this.onGround) {
        this.shootCycle(dt, game, 2.4, 0.45, seen, () => {
          const dir = Math.sign(toP) || this.facing;
          this.facing = dir;
          this.vy = -560;
          this.vx = dir * Util.clamp(Math.abs(toP) * 1.2, 120, 240);
          this.onGround = false;
          this.leaping = true;
          game.sound.play('enemyHop');
        });
      }
      if (this.leaping) {                                  // in the air: keep the leap's speed
        enemyMove(this, level, dt);
        if (this.onGround) { this.leaping = false; this.vx = 0; game.particles.dust(this.x + this.w / 2, this.y + this.h, 3); }
        const cx = this.x + this.w / 2;                    // never leap out of its patch (no canal dives)
        if (Math.abs(cx - this.homeX) > this.range + 48) { this.x = Util.clamp(cx, this.homeX - this.range - 48, this.homeX + this.range + 48) - this.w / 2; this.vx = 0; }
        return this.checkDrown();
      }
      if (this.telegraph > 0) { this.facing = Math.sign(toP) || this.facing; this.vx = 0; enemyMove(this, level, dt); return this.checkDrown(); }
      this.vx = this.facing * ENEMY_STATS.walker.speed * (0.6 + 0.4 * Math.abs(Math.sin(this.t * 4)));   // ooze in pulses
      const wall = enemyMove(this, level, dt);
      const leashL = this.homeX - this.range, leashR = this.homeX + this.range;
      if (wall || (this.onGround && !groundAhead(this, level))
        || (this.facing < 0 && this.x < leashL) || (this.facing > 0 && this.x + this.w > leashR)) {
        this.facing *= -1;
      }
    } else if (this.type === 'drone') {
      // KARAKASA: bobs and sways unpredictably (several mixed rhythms), then rains drops from above
      const span = this.range || 60;
      const sway = Math.sin(this.t * 1.1) * span + Math.sin(this.t * 2.9 + this.homeX) * 16 + Math.sin(this.t * 0.47) * 10;
      const hold = this.telegraph > 0 ? 0.35 : 1;                     // hangs almost still while aiming
      const nx = this.homeX - this.w / 2 + sway;
      this.x = Util.lerp(this.x, nx, Math.min(1, dt * 10 * hold));
      this.y = this.anchorY + Math.sin(this.t * 2.4) * 12 + Math.abs(Math.sin(this.t * 3.3)) * -10;
      this.facing = Math.cos(this.t * 1.1) > 0 ? 1 : -1;
      const dx = toP, dy = p.y + p.h / 2 - (this.y + this.h / 2);
      this.shootCycle(dt, game, 2.5, 0.5, Math.abs(dx) < 300 && dy > 20 && !p.hidden, () => {
        // a spread of three raindrops, the middle one leaning toward Clanker
        const lean = Util.clamp(dx * 0.5, -110, 110);
        for (const k of [-1, 0, 1]) {
          game.hazards.push(new EnemyShot('rain', this.x + this.w / 2 + k * 12, this.y + this.h, lean + k * 45, 90, 520));
        }
        game.sound.play('enemyShoot');
      });
    } else if (this.type === 'lantern') {
      // ONI: plods slowly; when Clanker is in sight on the same level it stamps (warning), then charges
      this.modeTime += dt;
      const cx = this.x + this.w / 2;
      const leashL = this.homeX - ONI.leash, leashR = this.homeX + ONI.leash;
      const seen = Math.abs(toP) < ONI.sight && Math.abs(upP) < 90 && !p.hidden;
      if (this.mode === 'walk') {
        const patrol = Math.max(this.range, 72);
        if ((this.facing < 0 && cx < this.homeX - patrol) || (this.facing > 0 && cx > this.homeX + patrol)) this.facing *= -1;
        this.vx = this.facing * ONI.walk;
        if (seen && this.modeTime > 0.8) { this.mode = 'warn'; this.modeTime = 0; this.facing = Math.sign(toP) || this.facing; game.sound.play('enemyHop'); }
      } else if (this.mode === 'warn') {
        this.vx = 0;
        this.telegraph = this.modeTime / ONI.warn;
        if (this.modeTime >= ONI.warn) { this.mode = 'charge'; this.modeTime = 0; this.telegraph = 0; }
      } else if (this.mode === 'charge') {
        this.vx = this.facing * ONI.charge;
        if (this.modeTime > ONI.chargeTime) { this.mode = 'rest'; this.modeTime = 0; }
      } else {
        this.vx = 0;
        if (this.modeTime > ONI.rest) { this.mode = 'walk'; this.modeTime = 0; }
      }
      const wall = enemyMove(this, level, dt);
      const edge = this.onGround && !groundAhead(this, level);
      const out = (this.facing < 0 && this.x < leashL) || (this.facing > 0 && this.x + this.w > leashR);
      if (wall || edge || out) {
        if (edge || out) this.x -= this.vx * dt;                   // never step off into a canal
        if (this.mode === 'charge') { this.mode = 'rest'; this.modeTime = 0; game.shake && game.shake(4, 0.15); }
        else this.facing *= -1;
      }
    } else if (this.type === 'hopper') {
      // KITSUNE SPIRIT: floats around its spot, always watching Clanker, and throws a spirit flame
      const span = Math.max(this.range, 40);
      const nx = this.homeX - this.w / 2 + Math.sin(this.t * 0.9) * span;
      const hold = this.telegraph > 0 ? 0.2 : 1;
      this.vx = (nx - this.x) * Math.min(1, dt * 4 * hold) / Math.max(dt, 1e-4);
      this.x += this.vx * dt;
      this.y = this.anchorY + Math.sin(this.t * 2.2) * 10;
      this.facing = Math.sign(toP) || this.facing;
      const dx = toP, dy = p.y + p.h / 2 - (this.y + this.h / 2);
      const seen = Math.abs(dx) < 380 && Math.abs(dy) < 220 && !p.hidden;
      this.shootCycle(dt, game, 2.6, 0.5, seen, () => {
        const len = Math.hypot(dx, dy) || 1, sp = 250;
        const sx = this.x + this.w / 2 + this.facing * 14, sy = this.y + 16;
        game.hazards.push(new EnemyShot('spirit', sx, sy, dx / len * sp, dy / len * sp, 0));
        game.sound.play('enemyShoot');
        this.throwAnim = 0.3;
      });
    }
    this.checkDrown();
  }

  checkDrown() {
    if (this.y > CONFIG.world.drownLine) this.state = 'gone';     // fell into a canal
  }

  /** Count down to the next shot; glow during the last `warn` seconds; only fire when `inRange`. */
  shootCycle(dt, game, period, warn, inRange, fire) {
    if (!inRange) { this.fireTimer = Math.max(this.fireTimer, warn + 0.3); this.telegraph = 0; return; }
    this.fireTimer -= dt;
    this.telegraph = this.fireTimer < warn ? 1 - this.fireTimer / warn : 0;
    if (this.fireTimer <= 0) { fire(); this.fireTimer = period; this.telegraph = 0; }
  }

  /** A shot landed. Returns true if this defeated the enemy. */
  damage(amount, dir, game) {
    if (!this.alive) return false;
    this.hp -= amount;
    this.flash = 0.12;
    if (this.type === 'walker' || this.type === 'lantern') this.x += dir * 6;   // small knock-back
    if (this.type === 'hopper') this.homeX += dir * 6;
    game.sound.play(this.hp > 0 ? 'enemyHit' : 'enemyHit');
    if (this.hp > 0) return false;
    this.defeat(dir);
    return true;
  }

  /** Knocked out: flip and fall off the screen. */
  defeat(dir) {
    this.state = 'dead';
    this.vy = -460;
    this.vx = dir * 90;
  }

  draw(ctx, camX, camY, alpha, time) {
    if (this.state === 'gone') return;
    const x = Util.lerp(this.prevX, this.x, alpha) - camX;
    if (x < -80 || x > CONFIG.width + 80) return;
    const y = Util.lerp(this.prevY, this.y, alpha) - camY;
    const S = this.sprites;
    let img, shake = 0;
    const hurt = this.flash > 0 || this.state === 'dead';
    const loop = (list, fps) => list[Math.floor(time * fps + this.t * 3) % list.length];
    if (this.type === 'walker') {
      const T = S.slime;
      img = this.state === 'dead' ? T.dead : hurt ? T.hurt : this.telegraph > 0 ? T.idle[Math.floor(time * 14) % T.idle.length]
        : !this.onGround ? T.move[4] : Math.abs(this.vx) > 5 ? loop(T.move, 8) : loop(T.idle, 6);
      if (this.telegraph > 0) shake = Math.floor(time * 30) % 2 ? 2 : -2;
    } else if (this.type === 'drone') {
      const K = S.karakasa;
      img = hurt ? K.hurt : this.telegraph > 0 ? K.attack[Math.floor(time * 10) % 2] : K.float[Math.floor(time * 6 + this.t) % 4];
    } else if (this.type === 'lantern') {
      const O = S.kamikaze;
      if (this.state === 'dead') img = O.dead;
      else if (hurt) img = O.hurt;
      else if (this.mode === 'warn') { img = O.attack[0]; shake = Math.floor(time * 30) % 2 ? 2 : -2; }
      else if (this.mode === 'charge') img = O.attack[this.modeTime < 0.12 ? 1 : 2];
      else if (this.mode === 'rest') img = O.idle[0];
      else img = loop(O.move, 8);
    } else {
      const K = S.kitsune;
      img = this.state === 'dead' ? K.dead : hurt ? K.hurt : this.telegraph > 0 || this.throwAnim > 0 ? K.move[2]
        : Math.abs(this.vx) > 60 ? loop(K.move, 8) : loop(K.idle, 6);
    }
    if (this.flash > 0 && Math.floor(this.flash * 40) % 2 === 0) img = S.flash.get(img) || img;
    const warnBlink = false;
    ctx.save();
    ctx.translate(Math.round(x + this.w / 2) + shake, Math.round(y + this.h));
    if (this.state === 'dead') {
      ctx.translate(0, -this.h / 2);
      ctx.rotate(this.rot);
      ctx.scale(1, -1);
      ctx.translate(0, this.h / 2);
    }
    if (this.alive && !(this.frozen > 0)) {
      if (this.type === 'drone') {                        // the umbrella is a single pose: bob and sway
        ctx.translate(0, Math.round(Math.sin(time * 3 + this.t) * 3));
        ctx.rotate(Math.sin(time * 9 + this.t) * 0.05);
      }
      if (this.type === 'walker' && this.telegraph > 0) ctx.scale(1.1 + this.telegraph * 0.1, 0.9 - this.telegraph * 0.1);   // slime winds up
    }
    ctx.scale(this.facing > 0 ? 1 : -1, 1);
    if (this.state !== 'dead' && Player.nightRim) {  // red rim: enemies read as danger at night
      const rim = Art.rimOf(img, NEON.red);
      ctx.globalAlpha = 0.6;
      ctx.drawImage(rim, -rim.width / 2, -img.height - CONFIG.scale);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(img, -img.width / 2, -img.height);
    if (this.frozen > 0 && this.alive) {                // encased in ice
      const blink = this.frozen < 0.6 && Math.floor(time * 12) % 2;
      if (!blink) {
        ctx.globalAlpha = 0.45;
        ctx.drawImage(S.flash.get(img) || img, -img.width / 2, -img.height);
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#7fd6ff';
        ctx.fillRect(-img.width / 2 - 3, -img.height - 3, img.width + 6, img.height + 3);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#dff6ff';
        ctx.fillRect(-img.width / 2 - 3, -img.height - 3, img.width + 6, 3);
        ctx.fillRect(-img.width / 2 - 3, -img.height - 3, 3, img.height + 3);
      }
    }
    ctx.restore();
    // warning marks: a little "!" over a yokai about to attack
    if (this.alive && this.telegraph > 0 && Math.floor(time * 10) % 2 === 0) {
      const mx = Math.round(x + this.w / 2), my = Math.round(y - (this.type === 'drone' ? 30 : 18));
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(mx - 6, my - 18, 12, 24);
      ctx.fillStyle = '#ffd84a';
      ctx.fillRect(mx - 3, my - 15, 6, 12);
      ctx.fillRect(mx - 3, my, 6, 3);
    }
    if (this.alive && this.type === 'lantern' && this.mode === 'rest') {     // the kamikaze huffs after a dash
      ctx.fillStyle = '#ffffff';
      const puff = Math.floor(time * 6) % 3;
      ctx.fillRect(Math.round(x + this.w / 2 + this.facing * 18) + puff * 3, Math.round(y + 18) - puff * 3, 6, 6);
    }
  }
}


/* ---------------------------------------------------------------------
 * Enemy projectiles (they hurt Clanker and break on walls)
 * ------------------------------------------------------------------- */
class EnemyShot {
  constructor(kind, x, y, vx, vy, gravity = 0) {
    const s = kind === 'fire' || kind === 'spirit' ? 18 : kind === 'water' ? 15 : 12;
    Object.assign(this, { kind, x: x - s / 2, y: y - s / 2, w: s, h: s, vx, vy, gravity });
    this.t = 0;
    this.gone = false;
    this.breaksOnHit = true;
  }
  update(dt, game) {
    this.t += dt;
    this.vy += this.gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.t > 4 || this.y > CONFIG.height + 60) this.gone = true;
    for (const s of game.level.solidsNear(this)) {
      if (!s.oneway && Util.overlaps(this, s)) { this.gone = true; break; }
    }
    if (this.gone && this.kind !== 'fire' && this.kind !== 'pellet') {          // little splash / bounce
      const col = this.kind === 'acorn' ? '#c8702a' : this.kind === 'spirit' ? '#b9a6ff' : '#7fd6ff';
      for (let i = 0; i < 4; i++) game.particles.emit({ x: this.x + this.w / 2, y: this.y + this.h / 2, vx: (Math.random() - 0.5) * 160, vy: -80 - Math.random() * 120, gravity: 900, life: 0.35, size: 6, color: col });
    }
    if (this.kind === 'spirit' && Math.random() < 0.5) {
      game.particles.emit({ x: this.x + this.w / 2, y: this.y + this.h / 2, vx: -this.vx * 0.15, vy: -20, gravity: -30, life: 0.3, size: 3, color: Math.random() < 0.5 ? '#9c86ff' : '#ffffff' });
    }
    if (this.kind === 'fire' && Math.random() < 0.5) {
      game.particles.emit({ x: this.x + this.w / 2, y: this.y + this.h / 2, vx: -this.vx * 0.2, vy: -30, gravity: -40, life: 0.3, size: 6, color: Math.random() < 0.5 ? '#ff8a3d' : '#ffe14d' });
    }
  }
  draw(ctx, camX, camY, time) {
    const x = Math.round(this.x - camX), y = Math.round(this.y - camY), s = this.w;
    if (this.kind === 'spirit') {                      // the kitsune's blue-white spirit flame, flickering
      const img = game.sprites.enemies.flame, fh = 30 + (Math.floor(time * 16) % 2) * 2, fw = 20;
      ctx.drawImage(img, Math.round(x + s / 2 - fw / 2), Math.round(y + s - fh + 4), fw, fh);
      return;
    }
    if (this.kind === 'acorn') {                       // brown acorn with a cap, spinning
      const spin = Math.floor(time * 12) % 2;
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(x - 3, y - 3, s + 6, s + 6);
      ctx.fillStyle = '#c8702a';
      ctx.fillRect(x, y + 3, s, s - 3);
      ctx.fillStyle = '#6e3f22';
      ctx.fillRect(x, y, s, 4);
      ctx.fillRect(spin ? x + 3 : x + 6, y - 3, 3, 3);
      ctx.fillStyle = '#f0a860';
      ctx.fillRect(x + 3, y + 6, 3, 3);
      return;
    }
    if (this.kind === 'water' || this.kind === 'rain') {   // water ball / raindrop
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(x - 3, y, s + 6, s);
      ctx.fillRect(x, y - 3, s, s + 6);
      ctx.fillStyle = '#3d9fe8';
      ctx.fillRect(x, y, s, s);
      ctx.fillStyle = '#7fd6ff';
      ctx.fillRect(x, y, s - 3, s - 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 3, y + 3, 3, 3);
      if (this.kind === 'rain') { ctx.fillStyle = PALETTE.outline; ctx.fillRect(x + 3, y - 9, 6, 6); ctx.fillStyle = '#7fd6ff'; ctx.fillRect(x + 3, y - 6, 6, 3); }
      return;
    }
    if (this.kind === 'fire') {
      const f = Math.floor(time * 20) % 2;
      ctx.fillStyle = '#e8434f';
      ctx.fillRect(x, y + 3, s, s - 6);
      ctx.fillRect(x + 3, y, s - 6, s);
      ctx.fillStyle = f ? '#ffe14d' : '#ff8a3d';
      ctx.fillRect(x + 3, y + 3, s - 6, s - 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 6, y + 6, 6, 6);
    } else {
      ctx.fillStyle = Math.floor(time * 16) % 2 ? '#ff7bd5' : '#ffffff';
      ctx.fillRect(x, y + 3, s, s - 6);
      ctx.fillRect(x + 3, y, s - 6, s);
      ctx.fillStyle = '#a82a35';
      ctx.fillRect(x + 3, y + 3, s - 6, s - 6);
    }
  }
}


/* ---------------------------------------------------------------------
 * Boss projectiles
 * ------------------------------------------------------------------- */
class Can {
  constructor(x, y, vx, vy, sprite) {
    Object.assign(this, { x: x - 9, y: y - 12, w: 18, h: 24, vx, vy, sprite });
    this.bounces = 0;
    this.t = 0;
    this.gone = false;
    this.breaksOnHit = true;
  }
  update(dt, game) {
    this.t += dt;
    this.vy += 1400 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const floor = game.level.groundY;
    if (this.y + this.h >= floor && this.vy > 0) {
      this.y = floor - this.h;
      this.vy *= -0.45;
      this.vx *= 0.75;
      this.bounces++;
      game.sound.play('canBounce');
    }
    if (this.x < 0 || this.x + this.w > game.level.width) this.vx *= -1;
    if (this.bounces > 2 || this.t > 4) this.gone = true;
  }
  draw(ctx, camX, camY) {
    ctx.save();
    ctx.translate(Math.round(this.x + this.w / 2 - camX), Math.round(this.y + this.h / 2 - camY));
    ctx.rotate(Math.round(this.t * 10 / (Math.PI / 2)) * (Math.PI / 2));   // turns in 90° steps (pixel look)
    ctx.drawImage(this.sprite, -this.sprite.width / 2, -this.sprite.height / 2);
    ctx.restore();
  }
}

class Shockwave {
  constructor(x, groundY, dir) {
    Object.assign(this, { x: x - 18, y: groundY - 27, w: 36, h: 27, dir });
    this.t = 0;
    this.gone = false;
  }
  update(dt, game) {
    this.t += dt;
    this.x += this.dir * 340 * dt;
    if (this.t > 2.2 || this.x < -40 || this.x > game.level.width + 40) this.gone = true;
    if (Math.random() < 0.6) game.particles.dust(this.x + this.w / 2, this.y + this.h, 1, 0.5);
  }
  draw(ctx, camX, camY, time) {
    const x = Math.round(this.x - camX), y = Math.round(this.y - camY);
    for (let i = 0; i < 4; i++) {
      const h = 27 - i * 6 + (Math.floor(time * 30 + i) % 2) * 3;
      ctx.fillStyle = ['#ffe14d', '#ff8a3d', '#f6ecd2', '#ffffff'][i];
      ctx.fillRect(x + 6 + i * 6 * (this.dir > 0 ? 1 : 0) + (this.dir > 0 ? 0 : 18 - i * 6), y + 27 - h, 6, h);
    }
  }
}


/**
 * A case of drinks dropped by VENDO-TRON. It falls (with a shadow warning),
 * hurts if it lands on Clanker, then sits as a solid block for a few
 * seconds before popping. It never becomes solid on top of Clanker.
 */
class ProductCrate {
  constructor(x, groundY, sprite) {
    Object.assign(this, { x: x - 24, y: -80, w: 48, h: 48, vy: 0, groundY, sprite });
    this.state = 'fall';
    this.t = 0;
    this.solid = null;
    this.gone = false;
  }
  update(dt, game) {
    this.t += dt;
    const p = game.player, L = game.level;
    if (this.state === 'fall') {
      if (this.t < 0.7) return;                                   // shadow shows first
      this.vy += 2200 * dt;
      this.y += this.vy * dt;
      if (Util.overlaps(this, p) && !p.hidden) game.hurtPlayer(this.x + this.w / 2);
      if (this.y + this.h >= this.groundY) {
        this.y = this.groundY - this.h;
        game.sound.play('thud');
        game.addShake(4, 0.15);
        game.particles.dust(this.x + this.w / 2, this.groundY, 6, 1);
        if (Util.overlaps({ x: this.x - 2, y: this.y - 2, w: this.w + 4, h: this.h + 4 }, p)) { this.burst(game); return; }
        this.state = 'sit';
        this.t = 0;
        this.solid = { x: this.x, y: this.y, w: this.w, h: this.h, style: 'none', crate: true };
        L.solids.push(this.solid);
      }
    } else if (this.state === 'sit' && this.t > 5) {
      this.burst(game);
    }
  }
  /** Pop open: a burst of bottles, then disappear. */
  burst(game) {
    if (this.gone) return;
    this.gone = true;
    if (this.solid) { const L = game.level; L.solids = L.solids.filter((s) => s !== this.solid); this.solid = null; }
    const cx = this.x + this.w / 2, cy = this.y + this.h / 2;
    for (let i = 0; i < 8; i++) {
      game.particles.emit({ x: cx, y: cy, vx: (Math.random() - 0.5) * 300, vy: -200 - Math.random() * 200, gravity: 900, life: 0.6, size: 6, color: ['#e0a25a', '#ffffff', '#12b8c8', '#f02e91'][i % 4] });
    }
    game.sound.play('tileBreak');
  }
  draw(ctx, camX, camY, time) {
    if (this.gone) return;
    const x = Math.round(this.x - camX);
    if (this.state === 'fall') {                                   // growing shadow = where it will land
      const k = Util.clamp(this.t / 0.9, 0, 1);
      const sw = Math.round((18 + 30 * k) / 3) * 3;
      ctx.fillStyle = `rgba(27, 18, 51, ${0.25 + 0.25 * k})`;
      ctx.fillRect(x + 24 - sw / 2, this.groundY - camY - 6, sw, 6);
      if (this.t < 0.7) return;
    }
    if (this.state === 'sit' && this.t > 4 && Math.floor(time * 12) % 2 === 0) return;   // blinks before popping
    ctx.drawImage(this.sprite, x - 3, Math.round(this.y - camY) - 15);
  }
}

/* ---------------------------------------------------------------------
 * VENDO-TRON — World 1 boss
 *   Pattern: walk → product volley → open the dispenser (releases mini
 *   tanuki) → charge (gets dizzy at the wall).
 *   Below half health it also leaps and slams, sending shockwaves, and
 *   drops cases of drinks that become temporary obstacles.
 *   Its weak points are its head (jump and shoot) and its dispenser mouth
 *   while it is open and spitting cans. Other body shots bounce off.
 *   While dizzy, every hit lands and does double damage.
 *   Cans can be shot down.
 * ------------------------------------------------------------------- */
// How long VENDO-TRON rests (cools down) after each attack, in seconds.
const BOSS_REST = { normal: 2.4, phase2: 1.8 };

class Boss {
  constructor(x, groundY, art) {
    this.name = 'VENDO-TRON';
    this.weapon = null;           // Clanker fights with his katana only
    this.weakness = null;
    this.art = art;
    this.w = 84;
    this.h = 126;
    this.groundY = groundY;
    this.x = x;
    this.y = -this.h - 40;
    this.prevX = this.x;
    this.prevY = this.y;
    this.vx = 0;
    this.vy = 0;
    this.maxHp = 24;             // (the katana has to get close, so he is a little less tough)
    this.hp = this.maxHp;
    this.state = 'drop';
    this.stateT = 0;
    this.t = 0;
    this.facing = -1;
    this.invuln = 0;
    this.flash = 0;
    this.mouth = 0;
    this.actionIndex = -1;
    this.shotsLeft = 0;
    this.shotTimer = 0;
    this.shake = 0;
    this.alive = true;     // false once fully exploded
    this.defeated = false;
    this.crates = [];      // temporary product obstacles
    this.minions = 0;
  }

  clearCrates(game) {
    for (const c of this.crates) c.burst(game);
    this.crates = [];
  }

  get phase2() { return this.hp <= this.maxHp / 2; }
  /** Dizzy: every hit does double damage. */
  get resting() { return this.state === 'dizzy'; }
  get active() { return !this.defeated && this.state !== 'drop'; }

  setState(s) { this.state = s; this.stateT = 0; }

  nextAction() {
    const seq = this.phase2
      ? ['walk', 'shoot', 'products', 'slam', 'dispense', 'walk', 'charge']
      : ['walk', 'shoot', 'walk', 'dispense', 'walk', 'charge'];
    this.actionIndex = (this.actionIndex + 1) % seq.length;
    const a = seq[this.actionIndex];
    this.setState(a === 'charge' ? 'telegraph' : a === 'slam' ? 'crouch' : a);
    if (a === 'shoot') { this.shotsLeft = this.phase2 ? 2 : 3; this.shotTimer = 0.35; }
  }

  /** Put the boss back on its side of the arena (after Clanker respawns). */
  resetPosition(levelWidth, game) {
    if (game) this.clearCrates(game);
    if (this.defeated) return;
    this.x = levelWidth - this.w - 96;
    this.y = this.groundY - this.h;
    this.vx = this.vy = 0;
    this.setState('idle');
  }

  update(dt, game) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.t += dt;
    this.stateT += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.hurtCool = Math.max(0, (this.hurtCool || 0) - dt);
    this.mouth = Math.max(0, this.mouth - dt);
    this.shake = Math.max(0, this.shake - dt);
    for (const c of this.crates) {
      c.update(dt, game);
      // VENDO-TRON smashes any crate it walks or charges into
      if (!c.gone && c.state === 'sit' && Util.overlaps(c, this)) c.burst(game);
    }
    this.crates = this.crates.filter((c) => !c.gone);
    if (!this.alive) return;
    const p = game.player, L = game.level, floor = this.groundY - this.h;
    const cx = this.x + this.w / 2, pcx = p.x + p.w / 2;
    const speed = this.phase2 ? 115 : 75;

    switch (this.state) {
      case 'drop':
        this.vy += 1800 * dt;
        this.y += this.vy * dt;
        if (this.y >= floor) {
          this.y = floor;
          this.vy = 0;
          game.addShake(12, 0.5);
          game.sound.play('bossLand');
          game.particles.dust(cx, this.groundY, 16, 3);
          this.setState('roar');
        }
        return;
      case 'roar':
        this.mouth = 0.1;
        if (this.stateT < 0.05) { game.sound.play('bossRoar'); game.addShake(5, 0.8); }
        if (this.stateT > 1.0) this.setState('idle');
        break;
      case 'idle':
        this.facing = pcx < cx ? -1 : 1;
        if (this.stateT > (this.phase2 ? 0.35 : 0.6) && game.state === 'play') this.nextAction();
        break;
      case 'walk':
        this.facing = pcx < cx ? -1 : 1;
        // walk up to Clanker, but never shove him (that would pin him against a wall)
        if (Math.abs(pcx - cx) > this.w / 2 + 60) this.x += this.facing * speed * dt;
        if (this.stateT > (this.phase2 ? 1.2 : 1.7)) this.setState('idle');
        break;
      case 'shoot':
        this.facing = pcx < cx ? -1 : 1;
        this.shotTimer -= dt;
        if (this.shotTimer <= 0 && this.shotsLeft > 0) {
          this.fireCans(game, pcx);
          this.shotsLeft--;
          this.shotTimer = this.phase2 ? 0.7 : 0.55;
        }
        if (this.shotsLeft === 0 && this.shotTimer <= 0) this.setState('idle');
        break;
      case 'dispense': {
        // The dispenser flap opens wide (a weak point!) and out pop mini tanuki
        this.facing = pcx < cx ? -1 : 1;
        this.mouth = 0.15;
        if (this.stateT < 0.05) game.sound.play('alarm');
        const alive = game.enemyList.filter((e) => e.alive && e.minion).length;
        const want = this.phase2 ? 2 : 1;
        if (this.stateT > 0.5 && this.minions < want && alive < 2) {
          const e = new Enemy({ type: 'walker', x: cx + this.facing * 30, y: this.y + 100, range: 7 * 48 }, game.sprites.enemies);
          e.minion = true;
          e.homeX = L.width / 2;
          e.vy = -420;
          e.facing = this.facing;
          e.score = 100;
          e.fireTimer = 1.5;
          game.enemyList.push(e);
          game.particles.emit({ x: cx + this.facing * 30, y: this.y + 100, vx: 0, vy: -60, gravity: 0, life: 0.4, size: 9, color: '#ffffff' });
          game.sound.play('can');
          this.minions++;
          this.stateT = 0.2;                                     // a short pause between pops
        }
        if (this.stateT > 1.3 || (this.minions >= want && this.stateT > 0.9)) { this.minions = 0; this.setState('idle'); }
        break;
      }
      case 'products': {
        // Shakes, fires cases of drinks into the air; they land as obstacles
        this.shake = 0.1;
        this.mouth = 0.15;
        if (this.stateT > 0.45 && !this.launched) {
          this.launched = true;
          game.sound.play('can');
          const spots = [];
          for (const off of [-210, 170, -380, 330]) {
            const tx = Util.clamp(pcx + off, 96, L.width - 96);
            if (Math.abs(tx - pcx) < 110 || Math.abs(tx - cx) < 90) continue;
            if (spots.some((s) => Math.abs(s - tx) < 90)) continue;
            spots.push(tx);
            if (spots.length >= 2) break;
          }
          for (const tx of spots) this.crates.push(new ProductCrate(tx, this.groundY, game.sprites.enemies.crate));
          for (let i = 0; i < 6; i++) game.particles.emit({ x: cx, y: this.y + 10, vx: (Math.random() - 0.5) * 120, vy: -500 - Math.random() * 200, gravity: 900, life: 0.5, size: 9, color: '#e0a25a', front: true });
        }
        if (this.stateT > 0.9) { this.launched = false; this.setState('idle'); }
        break;
      }
      case 'telegraph':
        this.facing = pcx < cx ? -1 : 1;
        if (this.stateT < 0.05) game.sound.play('alarm');
        this.shake = 0.1;
        if (this.stateT > (this.phase2 ? 0.55 : 0.75)) { this.setState('charge'); this.vx = this.facing * (this.phase2 ? 470 : 400); }
        break;
      case 'charge':
        this.x += this.vx * dt;
        if (Math.random() < 0.5) game.particles.dust(cx - this.facing * 30, this.groundY, 1, 1);
        if (this.x <= 12 || this.x + this.w >= L.width - 12) {
          this.x = Util.clamp(this.x, 12, L.width - 12 - this.w);
          game.addShake(9, 0.4);
          game.sound.play('thud');
          this.setState('dizzy');
        }
        break;
      case 'cooldown':
        // Overheated after an attack: it stands still, steaming. Safe to touch, and every hit does double.
        if (this.stateT < 0.05) game.sound.play('thud');
        if (Math.random() < dt * 10) {
          game.particles.emit({ x: cx + (Math.random() - 0.5) * 60, y: this.y + 6, vx: (Math.random() - 0.5) * 30, vy: -70 - Math.random() * 50, gravity: -20, life: 0.8, size: 9, color: Math.random() < 0.5 ? '#ffffff' : '#dfe6ee', front: true });
        }
        if (this.stateT > (this.phase2 ? BOSS_REST.phase2 : BOSS_REST.normal)) this.setState('idle');
        break;
      case 'dizzy':
        if (Math.random() < dt * 6) {
          game.particles.emit({ x: cx + (Math.random() - 0.5) * 50, y: this.y - 10, vx: 0, vy: -30, gravity: 0, life: 0.6, size: 6, color: '#ffe14d', front: true });
        }
        if (this.stateT > (this.phase2 ? 1.3 : 1.8)) this.setState('idle');
        break;
      case 'crouch':
        this.shake = 0.1;
        if (this.stateT > 0.4) {
          this.setState('leap');
          this.vy = -950;
          this.vx = Util.clamp((pcx - cx) / 1.0, -260, 260);
        }
        break;
      case 'leap':
        this.vy += 1900 * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        if (this.y >= floor && this.vy > 0) {
          this.y = floor;
          this.vy = 0;
          game.addShake(14, 0.5);
          game.sound.play('shockwave');
          game.particles.dust(cx, this.groundY, 20, 3);
          game.hazards.push(new Shockwave(this.x, this.groundY, -1), new Shockwave(this.x + this.w, this.groundY, 1));
          this.setState('idle');
        }
        break;
      case 'defeat': {
        // Funny defeat: it jams, spits out its whole stock in a fountain,
        // shows OUT OF ORDER, topples over with a thud and pops.
        if (this.stateT < 0.05) this.clearCrates(game);
        const T = this.stateT;
        this.shake = T < 1.7 ? 0.1 : 0;
        this.mouth = T < 1.7 ? 0.15 : 0;
        if (T < 1.7 && Math.random() < dt * 14) {
          const sp = Math.random() < 0.5 ? game.sprites.enemies.can : game.sprites.enemies.bottle;
          game.hazardsFx.push(new Can(cx + this.facing * 20, this.y + 95, (Math.random() - 0.5) * 380, -350 - Math.random() * 450, sp));
          game.sound.play('canBounce');
        }
        if (T > 1.7 && !this.toppled) { this.toppled = true; }
        if (T > 2.25 && !this.thudded) {
          this.thudded = true;
          game.addShake(14, 0.5);
          game.sound.play('bossLand');
          game.particles.dust(cx - this.facing * 60, this.groundY, 20, 3);
        }
        if (T > 2.9) {
          this.alive = false;
          game.particles.explosion(cx, this.y + this.h / 2, 3);
          for (let i = 0; i < 10; i++) {
            game.hazardsFx.push(new Can(cx, this.y + 40, (Math.random() - 0.5) * 600, -300 - Math.random() * 500, game.sprites.enemies.can));
          }
          game.addShake(18, 0.8);
          game.sound.play('explosion');
          game.onBossExploded();
        }
        break;
      }
      default: break;
    }
    // Fair play: if Clanker ends up inside the machine outside an attack, it backs off to give him room
    if (['idle', 'walk', 'shoot', 'dispense', 'dizzy', 'roar'].includes(this.state) && Math.abs(pcx - cx) < this.w / 2 + 45) {
      const away = pcx < cx ? 1 : -1;
      const room = away > 0 ? L.width - 12 - (this.x + this.w) : this.x - 12;
      this.x += (room > 4 ? away : -away) * 160 * dt;
    }
    if (this.state !== 'defeat') this.x = Util.clamp(this.x, 12, L.width - 12 - this.w);
  }

  fireCans(game, targetX) {
    const mx = this.x + this.w / 2 + this.facing * 10, my = this.y + this.h - 30;
    // Lob high enough to reach Clanker even when he stands on a platform.
    const p = game.player, g = 1400;
    const targetY = p.y + p.h / 2;
    const rise = Math.max(96, my - targetY + 50);
    const vy = -Math.sqrt(2 * g * rise);
    const flight = -vy / g + Math.sqrt((2 * Math.max(10, targetY - (my - rise))) / g);
    const targets = this.phase2 ? [targetX - 110, targetX, targetX + 110] : [targetX];
    targets.forEach((tx, i) => {
      const vx = Util.clamp((tx - mx) / flight, -480, 480);
      const sprite = (this.t * 3 + i) % 2 < 1 ? game.sprites.enemies.can : game.sprites.enemies.bottle;   // cans and bottles
      game.hazards.push(new Can(mx, my, vx, vy, sprite));
    });
    // The last throw of a volley also drops a power orb for Clanker to catch (one at a time)
    if (this.shotsLeft === 1) {
      const lying = game.pickups.some((q) => !q.collected && q.thrown) || game.hazardsFx.some((h) => h instanceof ThrownOrb);
      if (!lying && game.run.katana !== 'fire') {     // only when Clanker doesn't have fire already
        const kind = 'fire';                              // boss fights only give fire (ice was too strong)
        const land = Util.clamp(targetX - this.facing * 140, 80, game.level.width - 80);   // a little short of Clanker
        game.hazardsFx.push(new ThrownOrb(mx, my, Util.clamp((land - mx) / 1.0, -420, 420), -620, kind));
      }
    }
    this.mouth = 0.3;
    game.sound.play('can');
  }

  /** Shots can also hit the lit sign and face screen, which rise above the body box. */
  shotBox() { return { x: this.x, y: this.y - 40, w: this.w, h: this.h + 40 }; }

  /** Its big arms stick out on both sides: touching them hurts, so there is no safe perch beside it. */
  armBoxes() {
    const reach = 56;
    return [
      { x: this.x - reach, y: this.y - 8, w: reach, h: 84 },
      { x: this.x + this.w, y: this.y - 8, w: reach, h: 84 },
    ];
  }

  /** A katana slash (or a stomp) reached the boss. Returns 'hit' or 'deflect'. */
  takeShot(shot, game) {
    if (this.defeated) return 'deflect';
    if (this.hurtCool > 0) return 'deflect';                          // still reeling from the last hit (no spamming)
    // where the blade meets the machine: the middle of the overlap with its body
    const top = Math.max(shot.y, this.y - 40), bottom = Math.min(shot.y + shot.h, this.y + this.h);
    const cy = shot.melee ? (top + bottom) / 2 : shot.y + shot.h / 2;
    const head = cy <= this.y + 80;                                   // sign and face screen (a short hop + shot)
    const mouthOpen = (this.mouth > 0 || this.state === 'shoot') && cy >= this.y + 84 && cy <= this.y + 114;
    const dizzy = this.resting;
    // Body hits count too; the head and the open mouth are weak points (double damage).
    const crit = head || mouthOpen;
    const weak = shot.type === this.weakness;
    const dmg = Math.min(shot.bossCap || 2, shot.damage) * (dizzy ? 2 : 1) * (crit ? 2 : 1) * (weak ? 2 : 1);
    if (crit) game.popups.add('CRITICAL!', shot.x + shot.w / 2, cy - 24, '#ffd84a', 13);
    this.hp -= dmg;
    this.flash = 0.1;
    this.hurtCool = 0.3;
    game.sound.play('bossHit');
    if (this.hp <= 0) {
      this.hp = 0;
      this.defeated = true;
      this.vx = 0;
      this.setState('defeat');
      game.addShake(10, 0.4);
      game.onBossDefeated();
    }
    return 'hit';
  }

  draw(ctx, camX, camY, alpha) {
    for (const c of this.crates) c.draw(ctx, camX, camY, this.t);
    if (!this.alive) return;
    const x = Util.lerp(this.prevX, this.x, alpha) - camX + (this.shake > 0 ? (Math.random() < 0.5 ? -3 : 3) : 0);
    const y = Util.lerp(this.prevY, this.y, alpha) - camY;
    const img = this.art.pick(this);
    const blink = false;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.6;
    ctx.translate(Math.round(x + this.w / 2), Math.round(y + this.h));
    if (this.state === 'defeat' && this.stateT > 1.7) {
      // topple backwards around the back bottom corner, with a little bounce
      const k = Util.clamp((this.stateT - 1.7) / 0.55, 0, 1);
      const back = -this.facing;
      const bounce = this.stateT > 2.25 ? Math.sin(Math.min(1, (this.stateT - 2.25) / 0.3) * Math.PI) * 0.08 : 0;
      const ang = (k * k * Math.PI / 2 - bounce) * back;
      const px = back * img.width / 2;
      ctx.translate(px, 0);
      ctx.rotate(ang);
      ctx.translate(-px, 0);
    }
    ctx.scale(this.facing > 0 ? -1 : 1, 1);
    const st = this.state, bt = this.t;
    if (st === 'walk' || st === 'charge') { ctx.translate(0, -Math.round(Math.abs(Math.sin(bt * (st === 'charge' ? 16 : 9))) * 5)); ctx.rotate(st === 'charge' ? -0.08 : Math.sin(bt * 9) * 0.03); }
    else if (st === 'dizzy') ctx.rotate(Math.sin(bt * 7) * 0.1);
    else if (st === 'telegraph') ctx.translate(Math.floor(bt * 30) % 2 ? 3 : -3, 0);
    else if (st === 'crouch' || st === 'products') ctx.scale(1.08, 0.9);
    else if (st === 'cooldown') ctx.scale(1.03, 0.96);
    else if (st === 'shoot' || st === 'dispense') ctx.scale(1 + (this.mouth > 0 ? 0.04 : 0), 1 - (this.mouth > 0 ? 0.04 : 0));
    else ctx.scale(1, 1 + Math.sin(bt * 3) * 0.015);
    if (Player.nightRim) {
      const rim = Art.rimOf(img, NEON.red);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(rim, -rim.width / 2, -img.height - CONFIG.scale);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(img, -img.width / 2, -img.height);
    ctx.restore();
    if (this.state === 'defeat' && this.stateT > 1.2 && Math.floor(this.stateT * 4) % 2 === 0) {
      const sx = Math.round(x + this.w / 2), sy = Math.round(y) - (this.stateT > 2.2 ? -60 : 40);
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(sx - 87, sy - 6, 174, 30);
      ctx.fillStyle = '#ffd84a';
      ctx.fillRect(sx - 84, sy - 3, 168, 24);
      Font.draw(ctx, 'OUT OF ORDER', sx, sy + 3, 13, PALETTE.outline, 'center');
    }
    if (this.state === 'cooldown' && Math.floor(this.t * 3) % 2 === 0) {       // overheated: hit it now!
      const sx = Util.clamp(Math.round(x + this.w / 2), 92, CONFIG.width - 92), sy = Math.round(y) - 44;   // (kept on screen)
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(sx - 87, sy - 6, 174, 30);
      ctx.fillStyle = '#7fd6ff';
      ctx.fillRect(sx - 84, sy - 3, 168, 24);
      Font.draw(ctx, 'COOLING DOWN', sx, sy + 3, 13, PALETTE.outline, 'center');
    }
    if (this.state === 'dispense' && Math.floor(this.t * 10) % 2 === 0) {     // the flap is open: shoot it!
      Font.draw(ctx, 'OPEN!', Math.round(x + this.w / 2), Math.round(y) + 66, 13, '#ffd84a', 'center', null, PALETTE.outline);
    }
    if (this.state === 'telegraph' && Math.floor(this.t * 10) % 2 === 0) {
      ctx.fillStyle = NEON.gold;
      ctx.fillRect(Math.round(x + this.w / 2) - 6, Math.round(y) - 48, 12, 24);
      ctx.fillRect(Math.round(x + this.w / 2) - 6, Math.round(y) - 18, 12, 9);
    }
  }
}


/* =====================================================================
 *  WORLD 2 BOSS — THE KAMAITACHI BROTHERS (鎌鼬三兄弟)
 *  Three weasel yokai riding whirlwinds. In the legend one knocks you
 *  down, one cuts you and one heals the cut — so here:
 *    TSUMUJI  flies high: gusts that push Clanker, rolling dust devils
 *    KAMA     on the ground: wind sickles (jump the low ones, stand under
 *             the high ones) and a dash-cut that brings bamboo down
 *    KUSURI   hangs back on a stump and heals his brothers — hit him
 *             while he's healing to stop it
 *  When only one brother is left he gets faster and adds a TORNADO
 *  that sweeps the arena: stand on the tall middle stump to be safe,
 *  then hit him while he's dizzy (double damage).
 * =================================================================== */

/** A Fire or Ice orb that VENDO-TRON spits out: harmless. Catch it in the air or pick it up where it lands. */
class ThrownOrb {
  constructor(x, y, vx, vy, kind) {
    Object.assign(this, { x: x - 12, y: y - 12, w: 24, h: 24, vx, vy, kind, gone: false, t: 0 });
  }
  update(dt, game) {
    this.t += dt;
    this.vy += 1400 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const floor = game.level.groundY - 54;                 // it settles about a tile above the street
    const p = game.player;
    const caught = Util.overlaps(this, p) && !(this.kind === 'ice' && !game.run.katana);
    if (caught || (this.vy > 0 && this.y >= floor)) {
      this.gone = true;
      const sprite = this.kind === 'ice' ? game.sprites.iceOrb : game.sprites.fireOrb;
      const orb = new Pickup(this.x + this.w / 2, Math.min(this.y + this.h / 2, floor + 12), sprite, this.kind);
      orb.thrown = true;
      game.pickups.push(orb);
      if (!caught) game.particles.sparkle(orb.cx, orb.cy, 10);
    }
    if (Math.random() < 0.5) game.particles.emit({ x: this.x + this.w / 2, y: this.y + this.h / 2, vx: 0, vy: 0, gravity: 0, life: 0.3, size: 3, color: this.kind === 'ice' ? '#bfeaff' : '#ffa63a' });
  }
  draw(ctx, camX, camY, time) {
    const img = A16.pr(this.kind === 'ice' ? 'ice_orb' : 'fire_orb');
    ctx.save();
    ctx.translate(Math.round(this.x + this.w / 2 - camX), Math.round(this.y + this.h / 2 - camY));
    ctx.rotate(this.t * 8);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }
}

/** A wind sickle thrown by KAMA. Low ones must be jumped; high ones pass over a standing Clanker. */
class WindSickle extends EnemyShot {
  constructor(x, y, dir) {
    super('sickle', x, y, dir * 300, 0, 0);
    this.w = 40; this.h = 22; this.x = x - 20; this.y = y - 11;
    this.dir = dir;
  }
  draw(ctx, camX, camY, time) {
    const img = A16.pr('fx_slash');
    ctx.save();
    ctx.translate(Math.round(this.x + this.w / 2 - camX), Math.round(this.y + this.h / 2 - camY));
    ctx.scale(-this.dir * 0.75, 0.75);
    ctx.globalAlpha = 0.6 + 0.4 * (Math.floor(time * 20) % 2);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }
}

/** A little dust devil from TSUMUJI that rolls along the ground (jump over it). */
class DustDevil extends EnemyShot {
  constructor(x, groundY, dir) {
    super('devil', x, groundY - 26, dir * 170, 0, 0);
    this.w = 30; this.h = 50; this.x = x - 15; this.y = groundY - 50;
  }
  update(dt, game) {
    this.t += dt;
    this.x += this.vx * dt;
    for (const s of game.level.solidsNear(this)) {           // only the stumps and fallen logs stop it
      if ((s.style === 'stump' || s.style === 'log') && Util.overlaps(this, s)) { this.gone = true; break; }
    }
    if (this.t > 6 || this.x < -40 || this.x > game.level.width + 40) this.gone = true;
    if (Math.random() < 0.3) game.particles.emit({ x: this.x + Math.random() * this.w, y: this.y + this.h - 4, vx: -this.vx * 0.2, vy: -40, gravity: 0, life: 0.3, size: 3, color: '#d8ecf6' });
  }
  draw(ctx, camX, camY, time) {
    const img = up2(A16.pr(`kt_devil_${Math.floor(time * 12) % 3}`));
    ctx.drawImage(img, Math.round(this.x + this.w / 2 - img.width / 2 - camX), Math.round(this.y + this.h - img.height + 4 - camY));
  }
}

/** A length of bamboo cut down by KAMA's dash: a shadow warns where it lands; then it lies as a log for a while. */
class FallingBamboo extends EnemyShot {
  constructor(x, groundY, delay) {
    super('bamboo', x, -120, 0, 0, 0);
    this.w = 18; this.h = 96; this.x = x - 9; this.y = -140;
    this.groundY = groundY;
    this.delay = delay;
    this.breaksOnHit = false;
  }
  update(dt, game) {
    this.t += dt;
    if (this.t < this.delay) return;                       // still swaying up in the canopy
    this.vy = Math.min(this.vy + 2600 * dt, 1100);
    this.y += this.vy * dt;
    const floor = game.level.groundY;
    let landY = floor;
    for (const s of game.level.solids) if (!s.oneway && s.style === 'stump' && this.x + this.w > s.x && this.x < s.x + s.w) landY = Math.min(landY, s.y);
    if (this.y + this.h >= landY) {
      this.gone = true;
      game.sound.play('thud');
      game.addShake(3, 0.1);
      for (let i = 0; i < 8; i++) game.particles.emit({ x: this.x + this.w / 2, y: landY - 4, vx: (Math.random() - 0.5) * 300, vy: -100 - Math.random() * 160, gravity: 900, life: 0.4, size: 3, color: '#a7c85a' });
      if (game.boss && game.boss.addLog) game.boss.addLog(this.x + this.w / 2, landY, game);
    }
  }
  draw(ctx, camX, camY, time) {
    if (this.t < this.delay) {                              // shadow on the ground: get out of the way
      const k = this.t / this.delay;
      ctx.fillStyle = `rgba(40, 30, 50, ${0.2 + 0.4 * k})`;
      const w = 18 + 30 * k;
      ctx.fillRect(Math.round(this.x + this.w / 2 - w / 2 - camX), this.groundY - 6 - camY, Math.round(w), 6);
      return;
    }
    const x = Math.round(this.x - camX), y = Math.round(this.y - camY);
    ctx.fillStyle = '#1b1233'; ctx.fillRect(x - 2, y, this.w + 4, this.h);
    ctx.fillStyle = '#8fb84a'; ctx.fillRect(x, y, this.w, this.h);
    ctx.fillStyle = '#c8e07a'; ctx.fillRect(x, y, 5, this.h);
    ctx.fillStyle = '#4f7a2a';
    for (let ny = y + 20; ny < y + this.h; ny += 30) ctx.fillRect(x - 2, ny, this.w + 4, 4);
  }
}

const KT = {
  hp: 7,                    // each brother
  w: 56, h: 96,
  hitCool: 0.25,            // a short flinch after each hit (no button-mashing through it)
  freeze: 2.5,              // Ice Katana waves freeze a brother this long (double damage meanwhile)
  tornadoH: 130,            // the middle stump (3 tiles) stands above the tornado: the safe spot
  colors: { tsumuji: '#f0b670', kama: '#a8b2d6', kusuri: '#fffcf0' },
};

class BossKamaitachi {
  constructor(levelWidth, groundY) {
    this.name = 'KAMAITACHI';
    this.defeatLine = 'THE BAMBOO FOREST IS CALM AGAIN';
    this.weapon = null;
    this.groundY = groundY;
    this.levelWidth = levelWidth;
    this.parts = ['tsumuji', 'kama', 'kusuri'].map((id) => ({
      id, name: id.toUpperCase(), w: KT.w, h: KT.h, hp: KT.hp, maxHp: KT.hp,
      x: 0, y: 0, prevX: 0, prevY: 0, facing: -1, flash: 0, hitCool: 0, stompCool: 0, frozen: 0,
      state: 'idle', stateT: 0, timer: 0, count: 0, dead: false, deathT: 0, target: null,
    }));
    this.maxHp = KT.hp * 3;
    this.flash = 0;
    this.t = 0;
    this.intro = 1.6;          // they swirl in before the fight starts
    this.defeated = false;
    this.alive = true;
    this.logs = [];
    this.white = new Map();
    this.place();
  }

  get hp() { return this.parts.reduce((a, p) => a + Math.max(0, p.hp), 0); }
  get phase2() { return this.living.length === 1; }
  get living() { return this.parts.filter((p) => !p.dead); }
  get active() { return !this.defeated && this.intro <= 0; }
  // a bounding box (used for score pop-ups and the defeat banner)
  get x() { const l = this.living[0] || this.parts[0]; return l.x; }
  get y() { const l = this.living[0] || this.parts[0]; return l.y; }
  get w() { return KT.w; }
  get h() { return KT.h; }
  armBoxes() { return []; }
  part(id) { return this.parts.find((p) => p.id === id); }

  place() {
    const gy = this.groundY, W = this.levelWidth;
    const P = (id, x, y) => { const p = this.part(id); if (p.dead) return; p.x = p.prevX = x; p.y = p.prevY = y; p.state = 'idle'; p.stateT = 0; p.timer = 1.2 + Math.random(); };
    P('tsumuji', W * 0.55, gy - 260);
    P('kama', W - 300, gy - KT.h);
    P('kusuri', 15.5 * 48 + 20, this.stumpTop(16.5 * 48) - KT.h - 6);
  }

  resetPosition(levelWidth, game) {
    if (this.defeated) return;
    this.clearLogs(game);
    this.place();
  }

  stumpTop(x) {
    // the stumps of the arena: side ones 1.8 tiles, the middle one 3 tiles
    const stumps = [[2.5, 1.8], [9, 3.0], [15.5, 1.8]];
    for (const [tx, up] of stumps) if (x >= tx * 48 && x < (tx + 2) * 48) return this.groundY - up * 48;
    return this.groundY;
  }

  addLog(x, y, game) {
    const s = { x: Util.snap(x - 32), y: y - 21, w: 66, h: 21, style: 'log', crate: true, t: 4.5 };
    game.level.solids.push(s);
    this.logs.push(s);
  }

  clearLogs(game) {
    game.level.solids = game.level.solids.filter((s) => !this.logs.includes(s));
    this.logs = [];
  }

  telegraph(p, d) { p.state = 'warn'; p.stateT = 0; p.warnFor = d; }

  update(dt, game) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    for (const l of this.logs) l.t -= dt;
    if (this.logs.some((l) => l.t <= 0)) {
      const old = this.logs.filter((l) => l.t <= 0);
      game.level.solids = game.level.solids.filter((s) => !old.includes(s));
      this.logs = this.logs.filter((l) => l.t > 0);
    }
    if (this.intro > 0) {
      this.intro -= dt;
      if (this.intro <= 0) game.sound.play('bossRoar');
    }
    const pl = game.player;
    const fast = this.phase2 ? 0.75 : 1;                  // the last brother attacks more often
    for (const p of this.parts) {
      p.prevX = p.x; p.prevY = p.y;
      p.flash = Math.max(0, p.flash - dt);
      p.hitCool = Math.max(0, p.hitCool - dt);
      p.stompCool = Math.max(0, p.stompCool - dt);
      if (p.dead) {                                       // spun away in a puff of leaves
        p.deathT += dt;
        p.y -= 260 * dt;
        continue;
      }
      p.stateT += dt;
      if (p.frozen > 0) { p.frozen -= dt; continue; }
      if (!this.active) continue;
      p.facing = pl.x + pl.w / 2 < p.x + p.w / 2 ? -1 : 1;
      if (p.state === 'tornado') { this.updateTornado(p, dt, game); continue; }
      if (p.state === 'dizzy') { if (p.stateT > 2.6) { p.state = 'idle'; p.stateT = 0; p.timer = 1; } continue; }
      if (p.state === 'tornadoWarn') { /* gathering the wind (below) */ }
      else if (p.id === 'tsumuji') this.updateTsumuji(p, dt, game, fast);
      else if (p.id === 'kama') this.updateKama(p, dt, game, fast);
      else this.updateKusuri(p, dt, game, fast);
      // the last brother standing whips up a tornado now and then
      if (this.phase2 && p.state === 'idle') {
        p.tornadoIn = (p.tornadoIn === undefined ? 4 : p.tornadoIn) - dt;
        if (p.tornadoIn <= 0) {
          p.tornadoIn = 8;
          p.state = 'tornadoWarn'; p.stateT = 0;
          game.popups.add('THE WIND RISES!  GET HIGH!', game.camera.x + CONFIG.width / 2, 140, '#bfeaff', 18);
          game.sound.play('alarm');
        }
      }
      if (p.state === 'tornadoWarn') {
        p.y = Util.approach(p.y, this.groundY - KT.h, 300 * dt);
        if (Math.random() < 0.6) game.particles.emit({ x: p.x + Math.random() * p.w, y: this.groundY - Math.random() * 120, vx: (Math.random() - 0.5) * 60, vy: -80, gravity: 0, life: 0.5, size: 3, color: '#dff0fa' });
        if (p.stateT > 1.4) {
          p.state = 'tornado'; p.stateT = 0;
          p.sweepDir = p.x + p.w / 2 < this.levelWidth / 2 ? 1 : -1;
          game.sound.play('shockwave');
        }
      }
    }
    if (!this.defeated && this.living.length === 0) {
      this.defeated = true;
      this.defeatT = 0;
      this.clearLogs(game);
      game.addShake(10, 0.4);
      game.onBossDefeated();
    }
    if (this.defeated) {
      this.defeatT += dt;
      if (this.defeatT > 1.6 && this.alive) {
        this.alive = false;
        game.particles.explosion(this.levelWidth / 2, this.groundY - 160, 1.2);
        game.onBossExploded();
      }
    }
  }

  /* ---- TSUMUJI: the trickster in the air ---- */
  updateTsumuji(p, dt, game, fast) {
    const W = this.levelWidth;
    const hx = W / 2 + Math.sin(this.t * 0.55) * (W / 2 - 170);
    p.x = Util.approach(p.x, hx - p.w / 2, 140 * dt);
    p.y = this.groundY - 262 + Math.sin(this.t * 2.1) * 16;
    const pl = game.player;
    if (p.state === 'idle') {
      p.timer -= dt;
      if (p.timer <= 0) { p.count++; this.telegraph(p, 0.6); p.next = p.count % 2 ? 'gust' : 'devils'; }
    } else if (p.state === 'warn') {
      if (p.stateT > p.warnFor) {
        p.state = p.next; p.stateT = 0;
        if (p.next === 'devils') {
          const dir = pl.x > p.x ? 1 : -1;
          game.hazards.push(new DustDevil(p.x + p.w / 2, this.groundY, dir));
          game.sound.play('enemyShoot');
        }
      }
    } else if (p.state === 'gust') {                      // push Clanker away for a moment
      const dir = Math.sign(pl.x + pl.w / 2 - (p.x + p.w / 2)) || 1;
      pl.windX = dir * 210;
      if (Math.random() < 0.8) game.particles.emit({ x: p.x + p.w / 2 + dir * 30, y: p.y + 40 + Math.random() * 180, vx: dir * 520, vy: 30, gravity: 0, life: 0.5, size: 3, color: '#eef8ff', front: true });
      if (p.stateT > 1.5) { p.state = 'idle'; p.stateT = 0; p.timer = 3.0 * fast; }
    } else if (p.state === 'devils') {                    // a second dust devil, a moment later
      if (p.stateT > 0.7 && !p.secondDevil) {
        p.secondDevil = true;
        game.hazards.push(new DustDevil(p.x + p.w / 2, this.groundY, pl.x > p.x ? 1 : -1));
        game.sound.play('enemyShoot');
      }
      if (p.stateT > 1) { p.secondDevil = false; p.state = 'idle'; p.stateT = 0; p.timer = 3.0 * fast; }
    }
  }

  /* ---- KAMA: the cutter on the ground ---- */
  updateKama(p, dt, game, fast) {
    const pl = game.player, W = this.levelWidth;
    const rideY = (x) => Math.min(this.stumpTop(x + 10), this.stumpTop(x + p.w - 10)) - p.h;   // rides up over the stumps
    if (p.state === 'idle') {
      const want = Util.clamp(pl.x + pl.w / 2 - p.facing * 250, 80, W - 80) - p.w / 2;      // keep a sickle's throw away
      p.x = Util.approach(p.x, want, 90 * dt);
      p.timer -= dt;
      if (p.timer <= 0) { p.count++; this.telegraph(p, p.count % 3 === 0 ? 0.8 : 0.5); p.next = p.count % 3 === 0 ? 'dash' : 'sickle'; }
    } else if (p.state === 'warn') {
      if (p.stateT > p.warnFor) {
        p.state = p.next; p.stateT = 0;
        if (p.next === 'sickle') {
          const high = Math.random() < 0.45;
          const y = high ? this.groundY - 104 : this.groundY - 22;
          game.hazards.push(new WindSickle(p.x + p.w / 2 + p.facing * 30, y, p.facing));
          if (this.phase2) game.hazards.push(new WindSickle(p.x + p.w / 2 - p.facing * 30, high ? this.groundY - 22 : this.groundY - 104, -p.facing));
          game.sound.play('slash2');
        } else {
          p.dashDir = p.facing;
          game.sound.play('slash3');
        }
      }
    } else if (p.state === 'sickle') {
      if (p.stateT > 0.35) { p.state = 'idle'; p.stateT = 0; p.timer = 2.6 * fast; }
    } else if (p.state === 'dash') {                       // a dash-cut across the arena
      p.x += p.dashDir * 560 * dt;
      if (Math.random() < 0.7) game.particles.emit({ x: p.x + p.w / 2, y: p.y + 30 + Math.random() * 60, vx: -p.dashDir * 200, vy: 0, gravity: 0, life: 0.25, size: 3, color: '#ffffff' });
      if (p.x < 40 || p.x + p.w > W - 40) {
        p.x = Util.clamp(p.x, 40, W - 40 - p.w);
        p.state = 'idle'; p.stateT = 0; p.timer = 2.4 * fast;
        // the bamboo he slashed through comes down (shadows show where)
        const xs = [];
        while (xs.length < 3) {
          const x = 90 + Math.random() * (W - 180);
          if (xs.every((o) => Math.abs(o - x) > 150)) xs.push(x);
        }
        xs.forEach((x, i) => game.hazards.push(new FallingBamboo(x, this.groundY, 0.9 + i * 0.35)));
        game.sound.play('tileBreak');
      }
    }
    p.y = Util.approach(p.y, rideY(p.x), 520 * dt);
  }

  /* ---- KUSURI: the healer at the back ---- */
  updateKusuri(p, dt, game, fast) {
    const W = this.levelWidth;
    const homes = [16.5 * 48, 3.5 * 48];                   // the two side stumps
    p.home = p.home || 0;
    const hx = homes[p.home] - p.w / 2;
    p.x = Util.approach(p.x, hx, 400 * dt);
    p.y = Util.approach(p.y, this.stumpTop(homes[p.home]) - p.h - 8 + Math.sin(this.t * 2.4) * 6, 400 * dt);
    if (p.state === 'idle') {
      p.timer -= dt;
      const hurt = this.living.filter((o) => o !== p && o.hp < o.maxHp);
      if (p.timer <= 0 && hurt.length) {
        p.target = hurt.sort((a, b) => a.hp - b.hp)[0];
        p.state = 'heal'; p.stateT = 0;
        game.popups.add('HEALING...', p.x + p.w / 2, p.y - 20, '#8ff0a0', 13);
      } else if (p.timer <= 0) p.timer = 1;
    } else if (p.state === 'heal') {                      // a green stream of medicine to a brother
      const t = p.target;
      if (!t || t.dead) { p.state = 'idle'; p.timer = 2; return; }
      if (Math.random() < 0.8) {
        const k = Math.random();
        game.particles.emit({ x: Util.lerp(p.x + p.w / 2, t.x + t.w / 2, k), y: Util.lerp(p.y + 40, t.y + 40, k) - Math.sin(k * Math.PI) * 60, vx: 0, vy: -20, gravity: 0, life: 0.4, size: 6, color: Math.random() < 0.5 ? '#8ff0a0' : '#ffffff' });
      }
      if (p.stateT > 1.8) {
        t.hp = Math.min(t.maxHp, t.hp + 2);
        game.popups.add('+2', t.x + t.w / 2, t.y - 10, '#8ff0a0', 16);
        game.sound.play('oneUp');
        p.state = 'idle'; p.stateT = 0; p.timer = 5 * fast;
      }
    }
    if (p.blinkIn !== undefined) {                        // after being hit he hops to the other stump
      p.blinkIn -= dt;
      if (p.blinkIn <= 0) {
        p.blinkIn = undefined;
        for (let i = 0; i < 12; i++) game.particles.emit({ x: p.x + p.w / 2, y: p.y + 40, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, gravity: 0, life: 0.4, size: 6, color: '#8fd47a' });
        p.home = 1 - p.home;
      }
    }
  }

  /* ---- the last brother's tornado sweep ---- */
  updateTornado(p, dt, game) {
    p.x += p.sweepDir * 260 * dt;
    p.y = this.groundY - KT.h;
    const pl = game.player;
    const box = this.tornadoBox(p);
    if (Util.overlaps(pl, box) && !(pl.invuln > 0)) game.hurtPlayer(box.x + box.w / 2);
    if (Math.random() < 0.9) game.particles.emit({ x: box.x + Math.random() * box.w, y: box.y + Math.random() * box.h, vx: p.sweepDir * 200, vy: -60, gravity: 0, life: 0.4, size: Math.random() < 0.3 ? 6 : 3, color: Math.random() < 0.3 ? '#8fd47a' : '#e6f2fa' });
    if (p.x < 60 || p.x + p.w > this.levelWidth - 60) {
      p.x = Util.clamp(p.x, 60, this.levelWidth - 60 - p.w);
      p.state = 'dizzy'; p.stateT = 0;
      game.addShake(6, 0.3);
      game.sound.play('thud');
      game.popups.add('DIZZY!', p.x + p.w / 2, p.y - 20, NEON.gold, 16);
    }
  }

  tornadoBox(p) { return { x: p.x + p.w / 2 - 75, y: this.groundY - KT.tornadoH, w: 150, h: KT.tornadoH }; }

  /** A katana slash, a wave or a stomp reached one brother. Returns 'hit' or 'deflect'. */
  takeShot(shot, game, p) {
    if (!p || p.dead || this.defeated) return 'deflect';
    if (p.state === 'tornado') { game.sound.play('deflect'); return 'deflect'; }      // the storm shrugs it off
    if (p.hitCool > 0) return 'deflect';
    if (shot.type === 'ice') {                             // the Ice Katana freezes a brother in place
      p.frozen = KT.freeze;
      game.sound.play('freeze');
      game.popups.add('FROZEN!', p.x + p.w / 2, p.y - 20, '#7fd6ff', 14);
    }
    const dizzy = p.state === 'dizzy' || p.frozen > 0;
    const dmg = Math.min(shot.bossCap || 2, shot.damage) * (dizzy ? 2 : 1);
    p.hp -= dmg;
    p.flash = 0.12;
    this.flash = 0.12;
    p.hitCool = KT.hitCool;
    game.sound.play('bossHit');
    if (p.id === 'kusuri') {
      if (p.state === 'heal') { p.state = 'idle'; p.timer = 3; game.popups.add('INTERRUPTED!', p.x + p.w / 2, p.y - 30, NEON.gold, 14); }
      if (p.blinkIn === undefined && Math.random() < 0.5) p.blinkIn = 0.4;
    }
    if (p.hp <= 0) {
      p.hp = 0;
      p.dead = true;
      p.deathT = 0;
      game.addShake(6, 0.25);
      game.sound.play('explosion');
      game.popups.add(`${p.name} FLEES!`, p.x + p.w / 2, p.y - 30, NEON.gold, 16);
      for (let i = 0; i < 24; i++) game.particles.emit({ x: p.x + p.w / 2, y: p.y + 50, vx: (Math.random() - 0.5) * 420, vy: (Math.random() - 0.5) * 420, gravity: 200, life: 0.7, size: 6, color: ['#8fd47a', '#e6f2fa', KT.colors[p.id]][i % 3], front: true });
      game.addScore(3000, p.x + p.w / 2, p.y, false);
    }
    return 'hit';
  }

  stomp(p, game) {
    if (p.stompCool > 0) return;
    p.stompCool = 1.0;
    this.takeShot({ type: 'stomp', damage: 2, bossCap: 2 }, game, p);
  }

  frame(p) {
    const k = Math.floor(this.t * 12 + (p.id === 'kama' ? 1 : p.id === 'kusuri' ? 2 : 0)) % 3;
    return up2(A16.pr(`kt_${p.id}_${k}`));
  }

  whiteOf(img) {
    if (!this.white.has(img)) this.white.set(img, whiteOf(img));
    return this.white.get(img);
  }

  draw(ctx, camX, camY, alpha) {
    // logs from the fallen bamboo
    for (const l of this.logs) {
      const x = Math.round(l.x - camX), y = Math.round(l.y - camY);
      if (l.t < 1 && Math.floor(l.t * 10) % 2) continue;  // blinks just before it goes
      ctx.fillStyle = '#1b1233'; ctx.fillRect(x, y, l.w, l.h);
      ctx.fillStyle = '#8fb84a'; ctx.fillRect(x + 2, y + 2, l.w - 4, l.h - 4);
      ctx.fillStyle = '#c8e07a'; ctx.fillRect(x + 2, y + 2, l.w - 4, 4);
      ctx.fillStyle = '#4f7a2a'; ctx.fillRect(x + 20, y + 2, 3, l.h - 4); ctx.fillRect(x + 44, y + 2, 3, l.h - 4);
      ctx.fillStyle = '#e8dca0'; ctx.fillRect(x + l.w - 6, y + 3, 4, l.h - 6);
    }
    if (!this.alive) return;
    for (const p of this.parts) {
      if (p.dead && p.deathT > 1.2) continue;
      const x = Util.lerp(p.prevX, p.x, alpha) - camX, y = Util.lerp(p.prevY, p.y, alpha) - camY;
      const cx = Math.round(x + p.w / 2), feet = Math.round(y + p.h + 6);
      if (p.state === 'tornado' || (p.state === 'tornadoWarn' && p.stateT > 0.9)) {
        const img = up2(A16.pr(`kt_tornado_${Math.floor(this.t * 14) % 3}`));
        const tw = 160, th = KT.tornadoH + 20;
        ctx.drawImage(img, cx - tw / 2, Math.round(this.groundY - camY) - th + 6, tw, th);
        continue;
      }
      let img = this.frame(p);
      if (p.flash > 0 && Math.floor(p.flash * 40) % 2 === 0) img = this.whiteOf(img);
      ctx.save();
      if (p.dead) ctx.globalAlpha = Math.max(0, 1 - p.deathT);
      ctx.translate(cx, feet);
      if (p.state === 'warn') ctx.translate(Math.floor(this.t * 30) % 2 ? 2 : -2, 0);
      if (p.state === 'dizzy') ctx.rotate(Math.sin(this.t * 10) * 0.15);
      if (p.dead) ctx.rotate(p.deathT * 8);
      ctx.scale(p.facing < 0 ? 1 : -1, 1);                 // the art faces left
      ctx.drawImage(img, -img.width / 2 - 8, -img.height);
      ctx.restore();
      if (p.frozen > 0) {                                  // encased in ice
        ctx.fillStyle = 'rgba(160, 220, 255, 0.45)';
        ctx.fillRect(Math.round(x) - 6, Math.round(y) - 10, p.w + 12, p.h + 16);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.fillRect(Math.round(x), Math.round(y) - 4, 4, p.h);
      }
      if (p.state === 'warn' && !p.dead) Font.draw(ctx, '!', cx, Math.round(y) - 46, 24, NEON.gold, 'center', NEON.ink);
      if (p.state === 'dizzy') {
        for (let i = 0; i < 3; i++) {
          const a = this.t * 5 + i * 2.1;
          ctx.fillStyle = NEON.gold;
          ctx.fillRect(Math.round(cx + Math.cos(a) * 26), Math.round(y - 30 + Math.sin(a) * 6), 6, 6);
        }
      }
    }
    if (this.intro > 0) {                                  // they arrive on a gust of leaves
      ctx.fillStyle = `rgba(230, 245, 255, ${Math.min(0.5, this.intro / 3)})`;
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    }
  }
}


/* =====================================================================
 *  WORLD 2 BOSS — THE BAMBOO SPIRIT
 *  An old yokai of the grove: straw hat, green robes, long white beard,
 *  a dark mask and a bamboo staff. "It uses the power of bamboo to
 *  attack the intruder!"
 *    BAMBOO SHOT      sharpened bamboo fired at Clanker (1 / 2 / a fan of 3)
 *    SPINNING LEAVES  rings of leaves spinning outward (gaps to slip through)
 *    BAMBOO PILLARS   a crack warns, then a pillar bursts out of the ground;
 *                     it stands for a moment as a platform, then crumbles
 *  Phases: CALM -> AWAKENED (below 2/3: faster) -> FURY (below 1/3: faster
 *  still, and attacks chain into combos). Fire waves burn him (x2), the Ice
 *  Katana freezes him for a moment (x2 while frozen). Every hit counts.
 * =================================================================== */

const BS = {
  hp: 30,
  w: 76, h: 132,
  speed: [1, 1.25, 1.5],          // per phase
  rest: [1.0, 0.7, 0.4],          // pause between attacks, per phase
  hitCool: 0.2,
  freeze: 1.6,
  pillarStand: 2.2,               // seconds a pillar stays up (you can stand on it)
  shieldAfter: 3,                 // fire waves in a row (within 4 s) before he raises his leaf shield
  shield: [3, 3.5, 4.5],          // seconds the leaf shield lasts, per phase
};

/** Sharpened bamboo fired by the Bamboo Spirit. */
class BambooShot extends EnemyShot {
  constructor(x, y, vx, vy) {
    super('bamboo', x, y, vx, vy, 0);
    this.w = 40; this.h = 14; this.x = x - 20; this.y = y - 7;
  }
  update(dt, game) {                       // spirit bamboo: passes through stumps and crates
    this.t += dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.t > 4 || this.y > CONFIG.height + 60 || this.x < -60 || this.x > game.level.width + 60) this.gone = true;
  }
  draw(ctx, camX, camY, time) {
    const img = up2(A16.pr(`bs_fx_shot_${Math.floor(time * 16) % 2}`));
    ctx.save();
    ctx.translate(Math.round(this.x + this.w / 2 - camX), Math.round(this.y + this.h / 2 - camY));
    ctx.rotate(Math.atan2(this.vy, this.vx));
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }
}

/** One leaf of a Spinning Leaves ring. */
class SpinLeaf extends EnemyShot {
  constructor(x, y, vx, vy) {
    super('leaf', x, y, vx, vy, 0);
    this.w = 18; this.h = 18; this.x = x - 9; this.y = y - 9;
  }
  update(dt, game) {
    this.t += dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.t > 3.2 || this.x < -40 || this.x > game.level.width + 40 || this.y < -40) this.gone = true;
  }
  draw(ctx, camX, camY, time) {
    const img = up2(A16.pr(`bs_fx_leaf_${Math.floor(time * 14 + this.x) % 4}`));
    ctx.drawImage(img, Math.round(this.x + this.w / 2 - img.width / 2 - camX), Math.round(this.y + this.h / 2 - img.height / 2 - camY));
  }
}

/** A bamboo pillar: warning crack, bursts up (hurts), stands as a platform, crumbles. */
class BambooPillar {
  constructor(cx, groundY, warn) {
    Object.assign(this, { cx, groundY, warn, t: 0, gone: false, solid: null });
    this.fullH = 148;
  }
  get stage() {
    const t = this.t - this.warn;
    if (t < 0) return 0;
    if (t < 0.24) return 1 + Math.min(2, Math.floor(t / 0.08));
    if (t < 0.24 + BS.pillarStand) return 4;
    return 5;
  }
  update(dt, game) {
    this.t += dt;
    const t = this.t - this.warn, L = game.level, p = game.player;
    if (t >= 0 && t < 0.3 && !this.burst) {
      this.burst = true;
      game.sound.play('thud');
      game.addShake(4, 0.15);
      for (let i = 0; i < 10; i++) game.particles.emit({ x: this.cx + (Math.random() - 0.5) * 40, y: this.groundY - 4, vx: (Math.random() - 0.5) * 260, vy: -200 - Math.random() * 260, gravity: 1100, life: 0.5, size: 6, color: Math.random() < 0.5 ? '#966a3e' : '#c8a070', front: true });
    }
    const h = this.stage === 0 ? 0 : this.stage === 1 ? 44 : this.stage === 2 ? 92 : this.fullH;
    const box = { x: this.cx - 14, y: this.groundY - h, w: 28, h };
    if (t >= 0 && t < 0.24 && h > 0 && Util.overlaps(p, box) && !(p.invuln > 0)) {
      game.hurtPlayer(this.cx);                            // caught by the pillar bursting up
      p.vy = -620;
    }
    if (this.stage === 4 && !this.solid) {                // now it's a pillar you can stand on
      this.solid = { x: this.cx - 14, y: this.groundY - this.fullH, w: 28, h: this.fullH, style: 'pillar', crate: true };
      if (Util.overlaps(p, this.solid)) p.x = p.x + p.w / 2 < this.cx ? this.solid.x - p.w - 1 : this.solid.x + this.solid.w + 1;
      L.solids.push(this.solid);
    }
    if (this.stage === 5 && this.solid) {
      L.solids = L.solids.filter((s) => s !== this.solid);
      this.solid = null;
      game.sound.play('tileBreak');
    }
    if (t > 0.24 + BS.pillarStand + 0.4) this.gone = true;
  }
  remove(game) {
    if (this.solid) game.level.solids = game.level.solids.filter((s) => s !== this.solid);
    this.solid = null; this.gone = true;
  }
  draw(ctx, camX, camY, time) {
    const st = this.stage;
    if (st === 0 && Math.floor(time * 8) % 2) {           // blinking crack: get off this spot!
      Font.draw(ctx, '!', Math.round(this.cx - camX), Math.round(this.groundY - 40 - camY), 20, NEON.gold, 'center', NEON.ink);
    }
    const img = up2(A16.pr(`bs_fx_pillar_${st}`));
    ctx.drawImage(img, Math.round(this.cx - img.width / 2 - camX), Math.round(this.groundY - img.height + 6 - camY));
  }
}

class BossBambooSpirit {
  constructor(levelWidth, groundY) {
    this.name = 'BAMBOO SPIRIT';
    this.phaseMarks = [1 / 3, 2 / 3];
    this.defeatLine = 'THE BAMBOO FOREST IS AT PEACE';
    this.weapon = null;
    this.levelWidth = levelWidth;
    this.groundY = groundY;
    this.w = BS.w; this.h = BS.h;
    this.maxHp = BS.hp; this.hp = BS.hp;
    this.x = levelWidth - 260; this.y = -this.h - 60;
    this.prevX = this.x; this.prevY = this.y;
    this.vx = 0; this.vy = 0;
    this.facing = -1;
    this.state = 'drop'; this.stateT = 0;
    this.t = 0; this.flash = 0; this.hitCool = 0; this.frozen = 0; this.phaseInvuln = 0;
    this.shield = 0; this.fireStreak = 0; this.lastFireT = -99;
    this.phase = 1;
    this.actionIndex = -1;
    this.pillars = [];
    this.defeated = false;
    this.alive = true;
    this.white = new Map();
  }

  get active() { return !this.defeated && this.state !== 'drop'; }
  get phase2() { return this.phase >= 2; }
  get resting() { return this.frozen > 0; }
  armBoxes() { return []; }
  shotBox() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
  setState(s) { this.state = s; this.stateT = 0; }
  get mult() { return BS.speed[this.phase - 1]; }

  resetPosition(levelWidth, game) {
    for (const p of this.pillars) p.remove(game);
    this.pillars = [];
    if (this.defeated) return;
    this.x = levelWidth - 260; this.y = this.groundY - this.h;
    this.vx = this.vy = 0;
    this.setState('idle');
  }

  nextAction(game) {
    const seq = [
      ['walk', 'shot', 'walk', 'leaves', 'walk', 'pillars', 'jump'],
      ['walk', 'shot', 'leaves', 'jump', 'pillars', 'walk', 'shot'],
      ['shot', 'leaves', 'jump', 'pillars', 'shot', 'jump', 'leaves'],
    ][this.phase - 1];
    this.actionIndex = (this.actionIndex + 1) % seq.length;
    const a = seq[this.actionIndex];
    this.setState(a);
    if (a === 'jump') {
      const pl = game.player, W = this.levelWidth;
      const target = Util.clamp(pl.x + pl.w / 2 + (Math.random() < 0.5 ? -1 : 1) * 200, 120, W - 120);
      this.vy = -980;
      this.vx = (target - (this.x + this.w / 2)) / 1.0;
      game.sound.play('jump');
    }
  }

  update(dt, game) {
    this.prevX = this.x; this.prevY = this.y;
    this.t += dt; this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.hitCool = Math.max(0, this.hitCool - dt);
    this.phaseInvuln = Math.max(0, this.phaseInvuln - dt);
    if (this.shield > 0) {
      this.shield -= dt;
      if (this.shield <= 0) game.sound.play('tileBreak');               // the leaves scatter
    }
    for (const p of this.pillars) p.update(dt, game);
    this.pillars = this.pillars.filter((p) => !p.gone);
    const floor = this.groundY - this.h, pl = game.player;
    const cx = this.x + this.w / 2, pcx = pl.x + pl.w / 2;
    if (this.state === 'defeat') {
      this.y = Math.min(floor, this.y + 400 * dt);
      if (this.stateT > 1.4 && Math.random() < dt * 6) game.particles.emit({ x: cx + (Math.random() - 0.5) * 80, y: this.y + this.h - 30, vx: 0, vy: -90, gravity: -20, life: 0.9, size: 6, color: Math.random() < 0.5 ? '#8fd0ff' : '#ffffff' });
      if (this.stateT > 2.6 && this.alive) {
        this.alive = false;
        game.particles.explosion(cx, this.y + this.h / 2, 1.0);
        game.onBossExploded();
      }
      return;
    }
    if (this.state === 'drop') {                          // floats down from the canopy in a swirl of leaves
      this.y = Math.min(floor, this.y + 360 * dt);
      if (Math.random() < 0.5) game.particles.emit({ x: cx + (Math.random() - 0.5) * 140, y: this.y + Math.random() * this.h, vx: (Math.random() - 0.5) * 80, vy: 40, gravity: 60, life: 0.8, size: 6, color: Math.random() < 0.5 ? '#6cc060' : '#b6e07a' });
      if (this.y >= floor) { this.setState('roar'); game.sound.play('bossRoar'); game.addShake(6, 0.5); }
      return;
    }
    if (this.frozen > 0) { this.frozen -= dt; return; }
    const m = this.mult;
    switch (this.state) {
      case 'roar':
        if (this.stateT > 1.0) this.setState('idle');
        break;
      case 'idle':
        this.facing = pcx < cx ? -1 : 1;
        if (this.stateT > BS.rest[this.phase - 1] && game.state === 'play') this.nextAction(game);
        break;
      case 'walk': {
        this.facing = pcx < cx ? -1 : 1;
        const d = Math.abs(pcx - cx);
        const dir = d > 300 ? this.facing : d < 170 ? -this.facing : 0;     // keep a fighting distance
        this.x = Util.clamp(this.x + dir * 80 * m * dt, 20, this.levelWidth - 20 - this.w);
        if (this.stateT > 1.3) this.setState('idle');
        break;
      }
      case 'jump':
        this.vy += 2000 * dt;
        this.x = Util.clamp(this.x + this.vx * dt, 20, this.levelWidth - 20 - this.w);
        this.y += this.vy * dt;
        if (this.vy > 0 && this.y >= floor) {
          this.y = floor; this.vy = 0; this.vx = 0;
          game.addShake(8, 0.3);
          game.sound.play('thud');
          game.particles.dust(cx, this.groundY, 14, 2);
          if (this.phase === 3) game.hazards.push(new Shockwave(this.x, this.groundY, -1), new Shockwave(this.x + this.w, this.groundY, 1));
          this.setState('idle');
        }
        break;
      case 'shot': {
        this.facing = pcx < cx ? -1 : 1;
        const wind = 0.5 / m;
        const shots = this.phase;                          // 1, 2, then a fan of 3
        if (this.stateT >= wind && !this.fired) {
          this.fired = true;
          const sx = cx + this.facing * 60, sy = this.y + 76;
          const dx = pcx - sx, dy = (pl.y + pl.h / 2) - sy;
          const base = Math.atan2(dy, dx);
          const angles = shots === 3 ? [-0.22, 0, 0.22] : [0];
          for (const a of angles) game.hazards.push(new BambooShot(sx, sy, Math.cos(base + a) * 380 * m, Math.sin(base + a) * 380 * m));
          game.sound.play('slash2');
        }
        if (this.phase === 2 && this.stateT >= wind + 0.35 && !this.fired2) {     // a second shot, a beat later
          this.fired2 = true;
          const sx = cx + this.facing * 60, sy = this.y + 76;
          game.hazards.push(new BambooShot(sx, sy, this.facing * 420, 0));
          game.sound.play('slash2');
        }
        if (this.stateT >= wind + 0.7) { this.fired = this.fired2 = false; this.endAttack(game); }
        break;
      }
      case 'leaves': {
        const rings = this.phase;
        const gap = 0.5;
        for (let r = 0; r < rings; r++) {
          if (this.stateT >= 0.3 + r * gap && !(this.ringsDone > r)) {
            this.ringsDone = r + 1;
            const n = 10 + this.phase * 2, sp = 170 * m;
            const off = r * Math.PI / n;                    // each ring is turned, so the gaps move
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2 + off;
              game.hazards.push(new SpinLeaf(cx, this.y + this.h / 2, Math.cos(a) * sp, Math.sin(a) * sp * 0.75));
            }
            game.sound.play('fireball');
          }
        }
        if (this.stateT > 0.3 + rings * gap + 0.4) { this.ringsDone = 0; this.endAttack(game); }
        break;
      }
      case 'pillars': {
        if (this.stateT >= 0.45 / m && !this.summoned) {
          this.summoned = true;
          const count = this.phase + 1, W = this.levelWidth;
          const xs = [Util.clamp(pcx, 60, W - 60)];
          for (let i = 1; i < count; i++) xs.push(Util.clamp(pcx + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 150, 60, W - 60));
          xs.forEach((x, i) => {
            const onStump = game.level.solids.some((s) => s.style === 'stump' && x > s.x - 14 && x < s.x + s.w + 14);
            if (onStump || Math.abs(x - cx) < 70) return;   // not inside a stump or under himself
            this.pillars.push(new BambooPillar(x, this.groundY, 0.9 / m + i * 0.12));
          });
          game.sound.play('alarm');
        }
        if (this.stateT > 1.4 / m) { this.summoned = false; this.endAttack(game); }
        break;
      }
    }
  }

  /** After an attack: back to idle, or (in FURY) sometimes straight into another attack. */
  endAttack(game) {
    if (this.phase === 3 && !this.combo && Math.random() < 0.5) {
      this.combo = true;
      this.nextAction(game);
      return;
    }
    this.combo = false;
    this.setState('idle');
  }

  /** A katana slash, a wave or a stomp reached him. */
  takeShot(shot, game) {
    if (this.defeated || this.state === 'drop') return 'deflect';
    if (this.phaseInvuln > 0) { game.sound.play('deflect'); return 'deflect'; }
    if (this.hitCool > 0) return 'deflect';
    const wave = !shot.melee && (shot.type === 'fire' || shot.type === 'ice');
    if (wave && this.shield > 0) {                                     // the leaf shield eats fire
      game.sound.play('deflect');
      game.popups.add('BLOCKED!', this.x + this.w / 2, this.y - 20, '#9ee07a', 12);
      return 'deflect';
    }
    if (wave) {                                                        // too much fire? leaves up!
      this.fireStreak = this.t - this.lastFireT < 4 ? this.fireStreak + 1 : 1;
      this.lastFireT = this.t;
      if (this.fireStreak >= BS.shieldAfter && this.hp > (shot.damage || 1) * 2) {
        this.fireStreak = 0;
        this.shield = BS.shield[this.phase - 1];
        game.sound.play('fireball');
        game.popups.add('LEAF SHIELD!', this.x + this.w / 2, this.y - 40, '#9ee07a', 15);
      }
    } else if (shot.melee) this.fireStreak = 0;                       // getting close resets it
    if (shot.type === 'ice') {
      this.frozen = BS.freeze;
      game.sound.play('freeze');
      game.popups.add('FROZEN!', this.x + this.w / 2, this.y - 20, '#7fd6ff', 14);
    }
    const burn = shot.type === 'fire';
    if (burn) game.popups.add('BURNS!', this.x + this.w / 2, this.y - 20, '#ffa63a', 14);
    const dmg = Math.min(shot.bossCap || 2, shot.damage) * (this.frozen > 0 ? 2 : 1) * (burn ? 2 : 1);
    this.hp -= dmg;
    this.flash = 0.12;
    this.hitCool = BS.hitCool;
    game.sound.play('bossHit');
    if (this.hp <= 0) {
      this.hp = 0;
      this.defeated = true;
      this.frozen = 0;
      for (const p of this.pillars) p.remove(game);
      this.pillars = [];
      this.setState('defeat');
      game.addShake(10, 0.4);
      game.onBossDefeated();
      return 'hit';
    }
    const phase = this.hp > this.maxHp * 2 / 3 ? 1 : this.hp > this.maxHp / 3 ? 2 : 3;
    if (phase !== this.phase) {                           // the spirit grows angrier
      this.phase = phase;
      this.phaseInvuln = 1.0;
      this.actionIndex = -1;
      this.setState('roar');
      game.sound.play('bossRoar');
      game.addShake(8, 0.6);
      game.popups.add(phase === 2 ? 'AWAKENED!' : 'FURY!', this.x + this.w / 2, this.y - 30, phase === 2 ? NEON.gold : '#c27cff', 20);
      for (let i = 0; i < 30; i++) game.particles.emit({ x: this.x + this.w / 2, y: this.y + this.h / 2, vx: (Math.random() - 0.5) * 500, vy: (Math.random() - 0.5) * 500, gravity: 0, life: 0.7, size: 6, color: phase === 2 ? '#ffd84a' : '#a070ff', front: true });
    }
    return 'hit';
  }

  frameImg() {
    const st = this.state, t = this.t;
    let anim = 'idle', i = Math.floor(t * 4) % 4;
    if (st === 'walk') { anim = 'move'; i = Math.floor(t * 8 * this.mult) % 4; }
    else if (st === 'jump' || st === 'drop') { anim = 'jump'; i = this.vy < 0 ? 1 : 2; if (st === 'drop') i = 2; }
    else if (st === 'shot') { anim = 'shot'; i = this.stateT < 0.5 / this.mult ? 0 : this.stateT < 0.5 / this.mult + 0.25 ? 1 : 2; }
    else if (st === 'leaves') { anim = 'leaves'; i = Math.floor(t * 12) % 4; }
    else if (st === 'pillars') { anim = 'pillars'; i = this.stateT < 0.45 / this.mult ? 0 : this.stateT < 0.8 / this.mult ? 1 : 2; }
    else if (st === 'roar') { anim = 'pillars'; i = 2; }
    else if (st === 'defeat') { anim = 'defeat'; i = Math.min(3, Math.floor(this.stateT / 0.55)); }
    if (this.flash > 0 && st !== 'defeat') { anim = 'hurt'; i = 0; }
    const pre = this.phase === 1 || st === 'defeat' ? 'bs' : `bs${this.phase}`;
    let img = up2(A16.pr(`${pre}_${anim}_${i}`));
    if (this.flash > 0 && Math.floor(this.flash * 40) % 2 === 0) {
      if (!this.white.has(img)) this.white.set(img, whiteOf(img));
      img = this.white.get(img);
    }
    return img;
  }

  draw(ctx, camX, camY, alpha) {
    for (const p of this.pillars) p.draw(ctx, camX, camY, this.t);
    if (!this.alive) return;
    const x = Util.lerp(this.prevX, this.x, alpha) - camX, y = Util.lerp(this.prevY, this.y, alpha) - camY;
    const cx = Math.round(x + this.w / 2), feet = Math.round(y + this.h);
    if (this.state === 'jump') {                            // shadow on the ground
      ctx.fillStyle = 'rgba(20, 16, 36, 0.35)';
      ctx.fillRect(cx - 40, Math.round(this.groundY - camY) - 4, 80, 6);
    }
    const img = this.frameImg();
    ctx.save();
    ctx.translate(cx, feet);
    if (this.facing < 0) ctx.scale(-1, 1);                // the art faces right
    ctx.drawImage(img, -img.width / 2 + 8, -img.height + 4);
    ctx.restore();
    if (this.shield > 0) {                                  // a whirl of leaves around him
      const n = 12, rx = this.w / 2 + 30, ry = this.h / 2 + 18, cy = Math.round(y + this.h / 2);
      const fading = this.shield < 0.8 && Math.floor(this.t * 12) % 2;
      for (let i = 0; i < n && !fading; i++) {
        const a = this.t * 5 + (i / n) * Math.PI * 2;
        const leaf = up2(A16.pr(`bs_fx_leaf_${(i + Math.floor(this.t * 10)) % 4}`));
        ctx.drawImage(leaf, Math.round(cx + Math.cos(a) * rx - leaf.width / 2), Math.round(cy + Math.sin(a) * ry - leaf.height / 2));
      }
    }
    if (this.frozen > 0) {
      ctx.fillStyle = 'rgba(160, 220, 255, 0.45)';
      ctx.fillRect(Math.round(x) - 10, Math.round(y) - 8, this.w + 20, this.h + 10);
    }
  }
}
