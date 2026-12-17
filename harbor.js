'use strict';

/* =====================================================================
 *  CLANKER: GADGET PANIC!  —  harbor.js
 *  WORLD 3: HARBOR TOWN
 *    HarborBackground   sky, far sea and islands, lighthouse, the Umibozu
 *    Buoy               sinks while Clanker stands on it
 *    RollingBarrel      slashed market barrels roll and bowl over yokai;
 *                       the cargo hold rolls barrels at Clanker
 *    WaveZone           spray warns, then a wave crashes over the pier
 *    SeaEnemy           Heike Gani, Funayurei, Fugu Bomber, Kamome, Tako Tsubo
 *    BossMechaKappa     the World 3 boss (with the secret bow)
 *  All art is at "art" resolution and scaled 2x with hard pixels (up2).
 * ===================================================================== */

const SEA_LINE = 474;              // sea surface (screen / world y) in Harbor Town
const hp2 = (name) => up2(A16.pr(name));


/* ---------------------------------------------------------------------
 * Background: far sea, islands, a distant lighthouse, a skyline that
 * scrolls slower, and the Umibozu rising out of the sea near the end.
 * ------------------------------------------------------------------- */
class HarborBackground {
  /* World 1's backdrop sits on the horizon across the bay (Tokyo and Fuji), with Harbor Town's own fishing houses
   * in front. Drawn exactly the way World 1 draws its backdrop: slid across once over the level, World 1's
   * cloud sprites drifting over it, and the same light haze on top. */
  constructor(theme) {
    this.arena = theme === 'harborArena';
    this.gy = CONFIG.height - 2 * T;
    const src = ASSETS16.meta.print.hb_scene_far;
    this.bh = this.gy + 4; this.bw = Math.round(src[0] * this.bh / src[1]);
    this.far = A16.prScaled('hb_scene_far', this.bw, this.bh);
    this.near = A16.prScaled('hb_scene_near', this.bw, this.bh);
    this.horizon = this.gy - this.bh + 4 + Math.round(300 * this.bh / src[1]);      // where the bay begins
    this.umi = [0, 1, 2].map((i) => hp2(`hb_tako_${i}`));                          // TAKO-NYUDO, the octopus monk
    this.levelWidth = CONFIG.width;
    const art = [0, 1, 2, 3].map((i) => A16.layer(`bg_cloud_${i}`));
    const rnd = Util.rng(42);
    this.cloudSpan = CONFIG.width + 500;
    this.clouds = Array.from({ length: 4 }, (_, i) => ({ sprite: art[i % 4], x: (i / 4) * this.cloudSpan + rnd() * 80, y: 10 + rnd() * 50, parallax: 0.06 + rnd() * 0.04, drift: 3 + rnd() * 3 }));
    this.t = 0;
  }

  update(dt) { this.t += dt; for (const c of this.clouds) c.x += c.drift * dt; }

  draw(ctx, camX) {
    const W = CONFIG.width;
    ctx.fillStyle = '#2f7fe6'; ctx.fillRect(0, 0, W, CONFIG.height);
    ctx.fillStyle = '#6aa8ee'; ctx.fillRect(0, this.gy, W, CONFIG.height - this.gy);        // the bay below the backdrop
    const k = this.levelWidth > W ? Util.clamp(camX / (this.levelWidth - W), 0, 1) : 0.5;
    const ox = -Math.round((this.bw - W) * k), oy = this.gy - this.bh + 4;
    ctx.drawImage(this.far, ox, oy);
    if (!this.arena) {
      // TAKO-NYUDO rises out of the bay off the lighthouse breakwater, arms climbing; sinks as you reach the cliff
      const cam = camX + W / 2, a = 156 * T, b = 170 * T, c = 182 * T;
      let kk = 0;
      if (cam > a && cam < c + 6 * T) kk = cam < b ? (cam - a) / (b - a) : cam < c ? 1 : 1 - (cam - c) / (6 * T);
      if (kk > 0.01) {
        const img = this.umi[kk < 0.35 ? 0 : kk < 0.7 ? 1 : 2];
        const ux = 560 + Math.sin(this.t * 0.4) * 10, sea = this.horizon + 26;
        const top = sea - Math.round(kk * 284) + Math.round(Math.sin(this.t * 1.3) * 3);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, sea); ctx.clip();
        ctx.drawImage(img, Math.round(ux - img.width / 2), top);
        ctx.restore();
        ctx.fillStyle = '#e8f8ff';
        for (let x = ux - 150; x < ux + 150; x += 6) ctx.fillRect(Math.round(x), sea - 2 + (Math.floor(x / 6 + this.t * 4) % 2) * 2, 6, 3);
      }
    }
    ctx.drawImage(this.near, ox, oy);
    for (const cl of this.clouds) {
      const x = Util.mod(cl.x - camX * cl.parallax, this.cloudSpan) - 250;
      ctx.drawImage(cl.sprite, Math.round(x), Math.round(cl.y));
    }
    ctx.fillStyle = 'rgba(214, 230, 255, 0.32)';              // World 1's haze
    ctx.fillRect(0, 0, W, this.gy + 4);
  }

  drawForeground() {}
}


/* ---------------------------------------------------------------------
 * Buoy: a one-way float that slowly sinks while Clanker stands on it.
 * Stay too long and it goes under (and so does Clanker).
 * ------------------------------------------------------------------- */
class Buoy {
  constructor(x, groundY) {
    this.w = 42; this.h = 18;
    this.x = this.prevX = x - this.w / 2;
    this.baseY = groundY + 12;
    this.y = this.prevY = this.baseY;
    this.dx = this.dy = 0;
    this.sink = 0;
    this.moving = true; this.oneway = true; this.style = 'buoy';
    this.t = Math.random() * 6;
  }

  update(dt, game) {
    this.t += dt;
    this.prevX = this.x; this.prevY = this.y;
    const on = game && game.player && game.player.ground === this;
    this.sink = Util.approach(this.sink, on ? 90 : 0, (on ? 44 : 80) * dt);
    const ny = this.baseY + this.sink + Math.round(Math.sin(this.t * 2.2) * 2);
    this.dy = ny - this.y;
    this.y = ny;
  }

  draw(ctx, camX, camY, alpha) {
    const img = this.img || (this.img = hp2('hb_buoy'));
    const x = Math.round(this.x - camX), y = Math.round(Util.lerp(this.prevY, this.y, alpha) - camY);
    if (x > CONFIG.width || x + this.w < 0) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(x - 10, 0, this.w + 20, SEA_LINE + 4 - camY); ctx.clip();
    ctx.drawImage(img, x + this.w / 2 - img.width / 2, y - 12);
    ctx.restore();
    ctx.fillStyle = '#e8f8ff';
    for (let k = 0; k < 4; k++) ctx.fillRect(x - 4 + k * 13, SEA_LINE - camY - 2 + (Math.floor(this.t * 6 + k) % 2) * 2, 8, 3);
  }
}


/* ---------------------------------------------------------------------
 * Barrels. Market barrels are solids (1 hit); slashed, they roll away and
 * bowl over any yokai in their path. In the cargo hold barrels roll at
 * Clanker (they hurt; slash or jump them).
 * ------------------------------------------------------------------- */
class RollingBarrel {
  constructor(x, y, dir, friendly) {
    Object.assign(this, { x: x - 20, y: y - 40, w: 40, h: 40, vx: dir * (friendly ? 330 : 210), vy: 0, friendly });
    this.t = 0; this.gone = false; this.breaksOnHit = true; this.cuttable = !friendly;
  }

  update(dt, game) {
    this.t += dt;
    const L = game.level;
    this.vy = Math.min(this.vy + 2000 * dt, 900);
    this.x += this.vx * dt;
    for (const s of L.solidsNear(this)) {
      if (s.oneway || s.kind === 'ground' || !Util.overlaps(this, s)) continue;
      if (s.style === 'crate' && this.friendly) { game.hitObject(s, 2, Math.sign(this.vx)); }
      this.smash(game); return;
    }
    this.y += this.vy * dt;
    for (const s of L.solidsNear(this)) {
      if (!Util.overlaps(this, s)) continue;
      if (s.oneway && this.vy < 0) continue;
      if (this.vy > 0) { this.y = s.y - this.h; this.vy = 0; }
    }
    if (this.y > CONFIG.world.drownLine) { game.sound.play('splash'); game.particles.splash(this.x + this.w / 2, SEA_LINE); this.gone = true; return; }
    if (this.friendly) {
      for (const e of game.enemyList) {
        if (e.alive && Util.overlaps(this, e)) { e.hp = 0; e.defeat(Math.sign(this.vx)); game.defeatEnemy(e); }
      }
    }
    if (this.x < -60 || this.x > L.width + 60 || this.t > 8) this.gone = true;
    if (!this.friendly && this.x < 150 * T + 4) this.smash(game);        // hits the hold wall
  }

  smash(game) {
    this.gone = true;
    game.sound.play('crateBreak');
    for (let i = 0; i < 10; i++) game.particles.emit({ x: this.x + this.w / 2, y: this.y + this.h / 2, vx: (Math.random() - 0.5) * 360, vy: -150 - Math.random() * 260, gravity: 1300, life: 0.6, size: 6, color: i % 2 ? '#a8703f' : '#6b4228', front: true });
  }

  draw(ctx, camX, camY) {
    // seen end-on, it turns clockwise when rolling right and anticlockwise when rolling left, in step with its speed
    const fr = this.frames || (this.frames = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => hp2(`hb_barrel_roll_${i}`)));
    const i = Util.mod(Math.floor(this.t * (this.vx / (Math.PI * this.w)) * 8), 8);
    ctx.drawImage(fr[i], Math.round(this.x + this.w / 2 - fr[i].width / 2 - camX), Math.round(this.y + this.h - fr[i].height + 2 - camY));
  }
}

class BarrelDropper {
  constructor(def) { Object.assign(this, def); this.t = 1.2; }
  update(dt, game) {
    const p = game.player;
    if (Math.abs(p.x - this.x) > 13 * T || p.hidden || game.state !== 'play') return;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 2.4;
    game.hazards.push(new RollingBarrel(this.x, this.y, -1, false));
  }
  draw() {}
}


/* ---------------------------------------------------------------------
 * Crashing wave over the lighthouse pier: spray warns, then the wave hits
 * everyone on the pier floor in its zone. Up on a sea wall is safe.
 * ------------------------------------------------------------------- */
const WAVE = { period: 4.4, warn: 1.3, crash: 0.6 };

class WaveZone {
  constructor(def, groundY) {
    Object.assign(this, def);
    this.groundY = groundY;
    this.t = def.phase;
    this.w = this.x1 - this.x0;
  }

  get phaseT() { return Util.mod(this.t, WAVE.period); }
  get crashing() { const p = this.phaseT; return p > WAVE.period - WAVE.crash; }
  get warning() { const p = this.phaseT; return p > WAVE.period - WAVE.crash - WAVE.warn && !this.crashing; }

  update(dt, game) {
    const p = game.player;
    if (Math.abs(p.x - (this.x0 + this.x1) / 2) > 1100) { this.t += dt; return; }
    const was = this.crashing;
    this.t += dt;
    if (this.crashing && !was) {
      game.sound.play('splash');
      game.addShake(4, 0.2);
      for (let i = 0; i < 16; i++) game.particles.emit({ x: this.x0 + Math.random() * this.w, y: this.groundY - 10, vx: (Math.random() - 0.5) * 200, vy: -200 - Math.random() * 300, gravity: 900, life: 0.7, size: 6, color: i % 2 ? '#e8f8ff' : '#9fd8ff', front: true });
    }
    if (this.crashing && game.state === 'play' && !p.hidden) {
      const cx = p.x + p.w / 2, feet = p.y + p.h;
      if (cx > this.x0 && cx < this.x1 && feet > this.groundY - 1.1 * T) {
        game.hurtPlayer(this.x1 + 40, -420);
        if (p.invuln > 1) p.vx = -360;              // washed back towards the town
      }
    }
  }

  draw(ctx, camX, camY) {
    const x = this.x0 - camX;
    if (x > CONFIG.width || x + this.w < 0) return;
    const sp = this.spray || (this.spray = [0, 1].map((i) => hp2(`hb_spray_${i}`)));
    const wv = this.wave || (this.wave = [0, 1, 2, 3].map((i) => hp2(`hb_wave_${i}`)));
    const y = this.groundY - camY;
    if (this.warning) {
      const img = sp[Math.floor(this.t * 8) % 2];
      ctx.drawImage(img, Math.round(x + this.w / 2 - img.width / 2), y - 30 - Math.round((this.phaseT % 0.3) * 20));
      if (Math.floor(this.t * 6) % 2 === 0) {                 // a blinking "!" on the pier
        ctx.fillStyle = PALETTE.outline; ctx.fillRect(Math.round(x + this.w / 2) - 6, y - 70, 12, 24);
        ctx.fillStyle = '#9fd8ff'; ctx.fillRect(Math.round(x + this.w / 2) - 3, y - 67, 6, 12); ctx.fillRect(Math.round(x + this.w / 2) - 3, y - 52, 6, 3);
      }
    } else if (this.crashing) {
      const k = (this.phaseT - (WAVE.period - WAVE.crash)) / WAVE.crash;
      const img = wv[Math.min(3, Math.floor(k * 4))];
      ctx.drawImage(img, Math.round(x + this.w / 2 - img.width / 2), y - img.height + 8, img.width, img.height);
    }
  }
}


/* ---------------------------------------------------------------------
 * Harbor Town yokai (v3 designs)
 *   kani  KANI GUARD    crab: guards with its claws (blocks slashes from the front), swipes a water wave
 *   umi   UMIBOZU MINI  water spirit: rises from the sea, lobs a water orb, sinks
 *   kasa  KASA-TAKO     floating octopus in a straw hat: spits ink bombs (ink slows Clanker)
 *   bake  BAKE-TAROU    a barrel... until Clanker comes close: rolls at him, dizzy if it hits a wall
 *   ami   SUNA-AMI      fisherman spirit: throws a net that holds Clanker for a second (mash to escape)
 * ------------------------------------------------------------------- */
const SEA_STATS = {
  kani: { w: 52, h: 40, hp: 2, score: 300 },
  umi: { w: 50, h: 50, hp: 1, score: 300 },
  kasa: { w: 56, h: 56, hp: 2, score: 300 },
  bake: { w: 42, h: 52, hp: 2, score: 400 },
  ami: { w: 50, h: 58, hp: 2, score: 400 },
};
const SEA_TYPES = new Set(Object.keys(SEA_STATS));

class SeaShot extends EnemyShot {
  constructor(kind, x, y, vx, vy, g, life) {
    super('water', x, y, vx, vy, g);
    this.sea = kind;
    const size = { wave: [30, 40], orb: [26, 26], ink: [30, 30], net: [54, 40] }[kind] || [22, 22];
    this.w = size[0]; this.h = size[1];
    this.x = x - this.w / 2; this.y = y - this.h / 2;
    this.ink = kind === 'ink'; this.net = kind === 'net';
    this.life = life || 4;
    this.cuttable = true;
  }
  update(dt, game) {
    this.t += dt;
    this.vy += this.gravity * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.t > this.life || this.y > CONFIG.height + 40) this.gone = true;
    if (this.t > 0.25 && this.sea !== 'wave') for (const s of game.level.solidsNear(this)) {
      if (!s.oneway && Util.overlaps(this, s)) {
        this.gone = true;
        if (this.ink) for (let i = 0; i < 5; i++) game.particles.emit({ x: this.x + this.w / 2, y: this.y + this.h / 2, vx: (Math.random() - 0.5) * 160, vy: -80 - Math.random() * 80, gravity: 700, life: 0.3, size: 4, color: i % 2 ? '#b064e8' : '#e6d2ff' });
        break;
      }
    }
  }
  draw(ctx, camX, camY, time) {
    const name = { wave: 'kani_wave', orb: 'umi_orb', ink: 'tako_ink', net: 'ami_net' }[this.sea];
    const i = this.sea === 'net' ? Math.min(2, Math.floor(this.t * 6)) : Math.floor(time * 10) % 2;
    const img = hp2(`en4_fx_${name}_${i}`);
    ctx.save();
    ctx.translate(Math.round(this.x + this.w / 2 - camX), Math.round(this.y + this.h / 2 - camY));
    if (this.vx < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }
}

class SeaEnemy {
  constructor(def) {
    const st = SEA_STATS[def.type];
    Object.assign(this, { type: def.type, w: st.w, h: st.h, hp: st.hp, score: st.score });
    this.homeX = def.x; this.range = def.range || 0;
    this.x = def.x - this.w / 2;
    this.y = def.y - this.h;
    this.anchorY = this.y;
    this.vx = 0; this.vy = 0; this.facing = -1; this.onGround = false;
    this.state = 'alive'; this.t = Math.random() * 5; this.flash = 0; this.frozen = 0; this.rot = 0;
    this.prevX = this.x; this.prevY = this.y;
    this.mode = 'idle'; this.modeT = Math.random() * 1.5; this.cool = 1 + Math.random();
    if (this.type === 'umi') { this.mode = 'under'; this.baseTop = SEA_LINE - this.h + 12; this.y = SEA_LINE + 60; }
    if (this.type === 'bake') this.mode = 'disguise';
  }

  get alive() { return this.state === 'alive'; }
  get submerged() { return this.type === 'umi' && this.mode === 'under'; }
  get harmless() { return this.submerged || (this.type === 'bake' && (this.mode === 'disguise' || this.mode === 'dizzy')); }

  frame(anim, i) {
    SeaEnemy.cache = SeaEnemy.cache || {};
    const k = `en4_${this.type === 'kasa' ? 'tako' : this.type}_${anim}_${i}`;
    return SeaEnemy.cache[k] || (SeaEnemy.cache[k] = hp2(k));
  }

  setMode(m) { this.mode = m; this.modeT = 0; }

  update(dt, game) {
    this.prevX = this.x; this.prevY = this.y;
    this.t += dt; this.modeT += dt; this.cool = Math.max(0, this.cool - dt);
    this.flash = Math.max(0, this.flash - dt);
    if (this.state === 'dead') {
      this.vy += 1600 * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.rot += dt * 9;
      if (this.y > CONFIG.height + 120) this.state = 'gone';
      return;
    }
    if (this.frozen > 0) { this.frozen -= dt; return; }
    const cam = game.camera;
    if (this.x + this.w < cam.x - 500 || this.x > cam.x + CONFIG.width + 500) return;
    const p = game.player, L = game.level;
    const toP = p.x + p.w / 2 - (this.x + this.w / 2), dyP = (p.y + p.h) - (this.y + this.h);
    const level = Math.abs(dyP) < 70;
    switch (this.type) {
      case 'kani': {
        // PATROL -> (Clanker close) WIND-UP 0.5 s "!" -> SWIPE (water wave) -> RECOVERY 1 s (open: double damage)
        // -> cooldown. It only GUARDS sometimes (see damage()), never while attacking or recovering.
        const near = Math.abs(toP) < 220 && level;
        this.guardCool = Math.max(0, (this.guardCool || 0) - dt);
        if (this.mode === 'windup') {
          this.vx = 0;
          if (this.modeT > 0.5) { this.setMode('swipe'); this.fired = false; }
          break;
        }
        if (this.mode === 'swipe') {
          if (!this.fired && this.modeT > 0.06) {
            this.fired = true;
            game.hazards.push(new SeaShot('wave', this.x + this.w / 2 + this.facing * 30, this.y + this.h / 2, this.facing * 320, 0, 0, 0.6));
            game.sound.play('slash');
          }
          if (this.modeT > 0.28) this.setMode('recover');
          break;
        }
        if (this.mode === 'recover') { if (this.modeT > 1.0) { this.cool = 1.6; this.setMode('idle'); } break; }
        if (this.mode === 'guard') { if (this.modeT > 0.8) { this.guardCool = 2.5; this.setMode('idle'); } break; }
        if (near) this.facing = Math.sign(toP) || this.facing;
        if (near && Math.abs(toP) < 170 && this.cool <= 0) { this.setMode('windup'); this.vx = 0; break; }
        this.vx = this.facing * (near ? 60 : 50);
        const wall = enemyMove(this, L, dt);
        const out = (this.facing < 0 && this.x + this.w / 2 < this.homeX - this.range * T) || (this.facing > 0 && this.x + this.w / 2 > this.homeX + this.range * T);
        if (!near && (wall || out || (this.onGround && !groundAhead(this, L)))) { this.x -= this.vx * dt; this.facing *= -1; }
        else if (near && this.onGround && !groundAhead(this, L)) this.x -= this.vx * dt;
        break;
      }
      case 'umi': {
        if (this.mode === 'under') { this.y = SEA_LINE + 60; if (this.modeT > 1.8 && Math.abs(toP) < 520) this.setMode('rise'); }
        else if (this.mode === 'rise') { this.y = Util.lerp(SEA_LINE + 20, this.baseTop, Math.min(1, this.modeT / 0.45)); if (this.modeT > 0.45) this.setMode('up'); }
        else if (this.mode === 'up') {
          this.y = this.baseTop + Math.sin(this.t * 3) * 3;
          this.facing = Math.sign(toP) || this.facing;
          if (!this.fired && this.modeT > 0.7) {
            this.fired = true;
            const sx = this.x + this.w / 2 + this.facing * 20, sy = this.y + 8, tt = 0.95, g = 900;
            const dy = p.y + p.h / 2 - sy;
            game.hazards.push(new SeaShot('orb', sx, sy, toP / tt, (dy - 0.5 * g * tt * tt) / tt, g));
            game.sound.play('enemyShoot');
          }
          if (this.modeT > 1.8) this.setMode('sink');
        } else { this.y = Util.lerp(this.baseTop, SEA_LINE + 40, Math.min(1, this.modeT / 0.4)); if (this.modeT > 0.4) { this.fired = false; this.setMode('under'); } }
        break;
      }
      case 'kasa': {
        this.x = this.homeX - this.w / 2 + Math.sin(this.t * 0.7) * this.range * T;
        this.y = this.anchorY + Math.sin(this.t * 2.2) * 8;
        this.facing = Math.sign(toP) || this.facing;
        if (this.mode === 'attack') {
          if (this.modeT > 0.35 && !this.fired) {
            this.fired = true;
            const sx = this.x + this.w / 2 + this.facing * 16, sy = this.y + this.h * 0.6, tt = 0.9, g = 900;
            const dy = p.y + p.h / 2 - sy;
            game.hazards.push(new SeaShot('ink', sx, sy, toP / tt, (dy - 0.5 * g * tt * tt) / tt, g));
            game.sound.play('enemyShoot');
          }
          if (this.modeT > 0.7) { this.fired = false; this.cool = 2.4; this.setMode('idle'); }
        } else if (this.cool <= 0 && Math.abs(toP) < 420 && p.y > this.y - 40) this.setMode('attack');
        break;
      }
      case 'bake': {
        if (this.mode === 'disguise') {
          if (this.cool <= 0 && Math.abs(toP) < 230 && level && !p.hidden) { this.facing = Math.sign(toP) || 1; this.setMode('alert'); game.popups.add('!', this.x + this.w / 2, this.y - 10, NEON.gold, 18); }
        } else if (this.mode === 'alert') {
          if (this.modeT > 0.45) { this.setMode('roll'); this.rollFrom = this.x; game.sound.play('enemyHop'); }
        } else if (this.mode === 'roll') {
          this.vx = this.facing * 280;
          const wall = enemyMove(this, L, dt);
          const edge = this.onGround && !groundAhead(this, L);
          if (wall || edge || Math.abs(this.x - this.rollFrom) > 7 * T) {
            if (edge) this.x -= this.vx * dt;
            this.vx = 0; this.setMode('dizzy'); game.sound.play('thud'); game.addShake(3, 0.12);
          }
        } else if (this.mode === 'dizzy') {
          if (this.modeT > 1.6) { this.cool = 1.5; this.setMode('disguise'); }
        }
        if (this.mode !== 'roll') { this.vx = 0; enemyMove(this, L, dt); }
        break;
      }
      case 'ami': {
        const near = Math.abs(toP) < 300 && Math.abs(dyP) < 120;
        if (this.mode === 'attack') {
          this.facing = Math.sign(toP) || this.facing;
          if (this.modeT > 0.4 && !this.fired) {
            this.fired = true;
            const sx = this.x + this.w / 2 + this.facing * 24, sy = this.y + 10, tt = 0.8, g = 700;
            const dy = p.y + p.h / 2 - sy;
            game.hazards.push(new SeaShot('net', sx, sy, toP / tt, (dy - 0.5 * g * tt * tt) / tt, g));
            game.sound.play('slash');
          }
          if (this.modeT > 0.8) { this.fired = false; this.cool = 2.8; this.setMode('idle'); }
          break;
        }
        if (near && this.cool <= 0 && !(p.netT > 0)) { this.setMode('attack'); break; }
        this.vx = (near ? 0 : this.facing * 40);
        if (near) this.facing = Math.sign(toP) || this.facing;
        const wall = enemyMove(this, L, dt);
        const out = (this.facing < 0 && this.x + this.w / 2 < this.homeX - this.range * T) || (this.facing > 0 && this.x + this.w / 2 > this.homeX + this.range * T);
        if (!near && (wall || out || (this.onGround && !groundAhead(this, L)))) { this.x -= this.vx * dt; this.facing *= -1; }
        break;
      }
    }
  }

  damage(amount, dir, game, shot) {
    if (!this.alive || this.submerged) return false;
    if (this.type === 'kani' && !(this.frozen > 0) && shot && shot.type !== 'fire' && shot.type !== 'ice' && shot.type !== 'stomp' && dir === -this.facing) {
      // the guard: only now and then (1 in 3) while it is just walking, never during its attack or recovery
      if (this.mode !== 'guard' && (this.mode === 'idle' || this.mode === 'walk') && !(this.guardCool > 0) && Math.random() < 1 / 3) this.setMode('guard');
    }
    if (this.type === 'kani' && this.mode === 'guard' && !(this.frozen > 0) && shot && shot.type !== 'fire' && shot.type !== 'ice' && shot.type !== 'stomp' && dir === -this.facing) {
      game.sound.play('deflect');                               // claws up: blocks from the front
      game.popups.add('BLOCK!', this.x + this.w / 2, this.y - 16, '#ffd84a', 12);
      this.flash = 0.06;
      return false;
    }
    if (this.type === 'bake' && this.mode === 'disguise') { this.setMode('alert'); this.facing = -dir || 1; }
    const dizzy = (this.type === 'bake' && this.mode === 'dizzy') || (this.type === 'kani' && this.mode === 'recover');
    this.hp -= amount * (dizzy ? 2 : 1);
    this.flash = 0.12;
    game.sound.play('enemyHit');
    if (this.hp > 0) return false;
    this.defeat(dir);
    return true;
  }

  defeat(dir) { this.state = 'dead'; this.vy = -460; this.vx = dir * 90; }

  draw(ctx, camX, camY, alpha, time) {
    if (this.state === 'gone' || this.submerged) return;
    const x = Util.lerp(this.prevX, this.x, alpha) - camX;
    if (x < -120 || x > CONFIG.width + 120) return;
    const y = Util.lerp(this.prevY, this.y, alpha) - camY;
    const loop = (anim, n, fps) => this.frame(anim, Math.floor(time * fps + this.t) % n);
    let img;
    if (this.state === 'dead') img = this.frame('defeat', 0);
    else if (this.flash > 0.07) img = this.frame('hurt', 0);
    else if (this.type === 'kani') img = this.mode === 'windup' ? loop('windup', 2, 8) : this.mode === 'swipe' ? this.frame('swipe', this.modeT < 0.14 ? 0 : 1)
      : this.mode === 'recover' ? loop('recover', 2, 4) : this.mode === 'guard' ? loop('guard', 2, 6) : Math.abs(this.vx) > 1 ? loop('walk', 4, 8) : loop('idle', 2, 3);
    else if (this.type === 'umi') img = this.mode === 'rise' || this.mode === 'sink' ? this.frame('rise', Math.min(2, Math.floor((this.mode === 'rise' ? this.modeT : 0.4 - this.modeT) / 0.15))) : this.mode === 'up' && this.modeT > 0.5 && this.modeT < 1.1 ? loop('attack', 2, 6) : loop('idle', 2, 4);
    else if (this.type === 'kasa') img = this.mode === 'attack' ? this.frame('attack', this.modeT < 0.3 ? 0 : 1) : loop('idle', 4, 6);
    else if (this.type === 'bake') img = this.mode === 'roll' ? loop('roll', 4, 12) : this.mode === 'alert' ? this.frame('alert', 0) : this.mode === 'dizzy' ? loop('dizzy', 3, 8) : this.frame('idle', 0);
    else img = this.mode === 'attack' ? this.frame('attack', this.modeT < 0.35 ? 0 : 1) : (Math.abs(this.vx) > 1 ? loop('walk', 4, 6) : loop('idle', 2, 3));
    ctx.save();
    if (this.type === 'umi') { ctx.beginPath(); ctx.rect(x - 80, 0, this.w + 160, SEA_LINE + 4 - camY); ctx.clip(); }
    ctx.translate(Math.round(x + this.w / 2), Math.round(y + this.h));
    if (this.state === 'dead') { ctx.translate(0, -this.h / 2); ctx.rotate(this.rot); ctx.translate(0, this.h / 2); }
    ctx.scale(this.facing > 0 ? 1 : -1, 1);
    ctx.drawImage(img, -img.width / 2, -img.height + 2);
    if (this.frozen > 0) { ctx.globalAlpha = 0.4; ctx.fillStyle = '#7fd6ff'; ctx.fillRect(-this.w / 2 - 4, -this.h - 4, this.w + 8, this.h + 6); ctx.globalAlpha = 1; }
    ctx.restore();
  }
}


/* =====================================================================
 *  WORLD 3 BOSS — MECHA KAPPA
 *  A grumpy kappa captain on a red-and-white fishing boat with cannons,
 *  a torpedo launcher and mechanical wheels. He sails the bay and can
 *  jump up onto the docks.
 *    CANNON        cannonballs lobbed at Clanker (2 / 3 / a fan of 3)
 *    TORPEDO       skims along at ankle height: jump it
 *    SEA MINES     bob on the water, blink, explode
 *    WATER SPIRAL  a whirlpool that pulls Clanker in: hold a mooring post
 *    JUMP          leaps onto a dock; the landing sends splash waves along it
 *  Phases: CAPTAIN -> DAMAGED (below 2/3) -> OVERHEAT (below 1/3).
 *  The kappa himself (above the deck) takes double damage.
 *
 *  THE SECRET BOW: stand close, face him, press DOWN. Clanker bows; if
 *  Mecha Kappa isn't attacking he bows back, spills the water from the
 *  dish on his head and is stunned for 2 s (double damage). It works once
 *  per encounter (losing a life does not bring it back). If he is busy
 *  attacking, the bow fails and the chance is kept. Clanker can't be hurt
 *  while bowing.
 * =================================================================== */

const MK = {
  hp: 32,
  half: 85,                      // half the hull width (px)
  laneL: 7.7 * 48, laneR: 12.3 * 48,
  docks: [3.3 * 48, 16.7 * 48],
  keelWater: SEA_LINE + 4, keelDock: 444,
  speed: [1, 1.25, 1.5],
  rest: [1.1, 0.8, 0.5],
  stun: 2.0,
  bowRange: 3 * 48,
};
const BOW = { time: 1.25, check: 0.35 };
// DIVE: he sinks under the bay, his shadow glides beneath the bridge while water geysers burst up under
// Clanker, then he surfaces somewhere else in the bay. While he is under, the bridge is free to cross.
const DIVE = { sink: 0.7, under: [3.0, 2.8, 2.6], rise: 0.7, geysers: [2, 3, 3], deep: SEA_LINE + 240 };

/** The diving Mecha Kappa's wave: it rolls across the whole arena, from one edge of the screen to the other.
 *  Jump it, or stand on top of a mooring post. A spray and a "!" at the edge warn where it comes from. */
class MKWave {
  constructor(dir, levelWidth, groundY, speed = 430, warn = 0.8) {
    Object.assign(this, { dir, speed, warn, groundY, levelWidth });
    this.t = 0; this.gone = false; this.breaksOnHit = false;
    this.w = 70; this.h = 28;                                   // low enough to jump, and a post top stays dry
    this.front = dir > 0 ? -40 : levelWidth + 40;
    this.x = -9999; this.y = groundY - this.h;
  }
  update(dt, game) {
    this.t += dt;
    const edge = this.dir > 0 ? 8 : this.levelWidth - 8;
    if (this.t < this.warn) {
      if (Math.random() < 0.7) game.particles.emit({ x: edge, y: this.groundY - 6, vx: this.dir * 60, vy: -150 - Math.random() * 150, gravity: 900, life: 0.5, size: 5, color: Math.random() < 0.5 ? '#ffffff' : '#9fd8ff' });
      if (this.t < 0.02) { game.sound.play('alarm'); game.popups.add(this.dir > 0 ? 'WAVE! >>' : '<< WAVE!', this.dir > 0 ? 110 : this.levelWidth - 110, this.groundY - 120, '#9fd8ff', 16); }
      return;
    }
    if (this.x < -999) { game.sound.play('splash'); game.addShake(4, 0.3); }
    this.front += this.dir * this.speed * dt;
    this.x = this.dir > 0 ? this.front - this.w : this.front;
    if (Math.random() < 0.9) game.particles.emit({ x: this.front, y: this.groundY - 40, vx: this.dir * (80 + Math.random() * 120), vy: -120 - Math.random() * 120, gravity: 900, life: 0.45, size: 5, color: Math.random() < 0.5 ? '#ffffff' : '#9fd8ff' });
    if ((this.dir > 0 && this.front > this.levelWidth + 140) || (this.dir < 0 && this.front < -140)) this.gone = true;
  }
  draw(ctx, camX, camY, time) {
    if (this.t < this.warn) return;
    const f = Math.round(this.front - camX), g = this.groundY - camY, d = this.dir;
    // the body of the wave trails behind its curling front
    const tail = 220;
    for (let i = 0; i < tail; i += 6) {
      const k = i / tail, hh = Math.round(52 * (1 - k) * (1 - k) + 4);
      const x = f - d * (i + 6);
      ctx.fillStyle = k < 0.15 ? '#2f7fd8' : '#4a98e8'; ctx.fillRect(d > 0 ? x : x - 6, g - hh, 6, hh + 8);
      if (i % 12 === 0) { ctx.fillStyle = '#9fd8ff'; ctx.fillRect(d > 0 ? x : x - 6, g - hh, 6, 3); }
    }
    // the curl: dark inside, white foam lip pitching forward
    ctx.fillStyle = '#1f5fb8'; ctx.fillRect(d > 0 ? f - 22 : f + 4, g - 40, 18, 40);
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 6; k++) {
      const fx = f - d * (24 - k * 5), fy = g - 58 + Math.abs(k - 3) * 3 + Math.round(Math.sin(time * 18 + k) * 2);
      ctx.fillRect(Math.round(fx) - 4, fy, 8, 6);
    }
    ctx.fillStyle = '#e8f8ff'; ctx.fillRect(d > 0 ? f - 4 : f - 8, g - 52, 12, 10); ctx.fillRect(d > 0 ? f + 2 : f - 12, g - 44, 10, 8);
    ctx.fillStyle = '#1b1233'; ctx.fillRect(d > 0 ? f + 8 : f - 10, g - 44, 2, 44);
  }
}

/** A water geyser from the diving Mecha Kappa: bubbles on the surface first (the warning), then a column of water. */
class MKGeyser {
  constructor(x, warn = 0.7, base = SEA_LINE) {
    this.cx = x; this.warn = warn; this.base = base; this.t = 0; this.gone = false; this.breaksOnHit = false;
    this.w = 64; this.h = base + 40; this.x = x - 32; this.y = -9999;         // a column from the bay or the ground right up past the top of the screen
  }
  update(dt, game) {
    this.t += dt;
    if (this.t < this.warn) {
      if (Math.random() < 0.6) game.particles.emit({ x: this.cx + (Math.random() - 0.5) * 50, y: this.base - 2, vx: 0, vy: -40 - Math.random() * 40, gravity: 60, life: 0.35, size: 4, color: this.base < SEA_LINE ? '#c8c0b0' : '#e8f8ff' });
      return;
    }
    if (this.y < 0) { this.y = this.base + 10 - this.h; game.sound.play('splash'); game.addShake(3, 0.15); }
    if (Math.random() < 0.8) game.particles.emit({ x: this.cx + (Math.random() - 0.5) * 60, y: this.base - 20, vx: (Math.random() - 0.5) * 200, vy: -100 - Math.random() * 120, gravity: 900, life: 0.5, size: 5, color: Math.random() < 0.5 ? '#ffffff' : '#9fd8ff' });
    if (this.t > this.warn + 0.5) this.gone = true;
  }
  draw(ctx, camX, camY, time) {
    const x = Math.round(this.cx - camX), sea = this.base - camY;
    if (this.base < SEA_LINE && this.t < this.warn) {            // on the quay: the cobbles crack and shake first
      ctx.fillStyle = '#1b1233';
      const r = 8 + (this.t / this.warn) * 22;
      for (let k = -2; k <= 2; k++) ctx.fillRect(Math.round(x + k * r / 2) - 1, sea + 2 + Math.abs(k) * 2, 3, 6 + (2 - Math.abs(k)) * 3);
    }
    if (this.t < this.warn) {                                    // the warning: a ring of foam that grows
      const r = 14 + (this.t / this.warn) * 26;
      ctx.fillStyle = '#e8f8ff';
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + time * 3; ctx.fillRect(Math.round(x + Math.cos(a) * r) - 2, Math.round(sea + Math.sin(a) * r * 0.25) - 2, 4, 4); }
      return;
    }
    const k = Math.min(1, (this.t - this.warn) / 0.18), h = Math.round(this.h * k * (this.t > this.warn + 0.35 ? 1 - (this.t - this.warn - 0.35) / 0.15 : 1));
    ctx.fillStyle = '#5aa8f0'; ctx.fillRect(x - 26, sea - h, 52, h + 10);
    ctx.fillStyle = '#9fd8ff'; ctx.fillRect(x - 18, sea - h, 20, h + 10);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 12, sea - h, 6, h + 10); ctx.fillRect(x + 14, sea - h + 6, 4, h);
    ctx.fillStyle = '#e8f8ff';                                    // the spray crown
    for (let i = -3; i <= 3; i++) ctx.fillRect(x + i * 9 - 4, sea - h - 8 - Math.abs(Math.sin(time * 20 + i)) * 10, 8, 8);
    ctx.fillStyle = '#1b1233'; ctx.fillRect(x - 27, sea - h - 1, 2, h + 10); ctx.fillRect(x + 25, sea - h - 1, 2, h + 10);
  }
}

class MKCannonball {
  constructor(x, y, vx, vy) {
    Object.assign(this, { x: x - 12, y: y - 12, w: 24, h: 24, vx, vy });
    this.t = 0; this.gone = false; this.breaksOnHit = true; this.cuttable = true;
  }
  update(dt, game) {
    this.t += dt; this.vy += 1000 * dt; this.x += this.vx * dt; this.y += this.vy * dt;
    const L = game.level, cx = this.x + this.w / 2;
    const overGround = L.solids.some((s) => (s.kind === 'ground' || s.style === 'bridge') && cx >= s.x && cx < s.x + s.w);
    if (overGround && this.y + this.h >= L.groundY) { this.gone = true; game.hazards.push(new MKBlast(cx, L.groundY, 70)); }
    else if (!overGround && this.y + this.h / 2 >= SEA_LINE) { this.gone = true; game.particles.splash(cx, SEA_LINE); game.sound.play('splash'); }
    if (this.t > 5) this.gone = true;
  }
  draw(ctx, camX, camY, time) {
    const img = hp2(`mk_fx_cannonball_${Math.floor(time * 10) % 2}`);
    ctx.save(); ctx.translate(Math.round(this.x + this.w / 2 - camX), Math.round(this.y + this.h / 2 - camY));
    if (this.vx < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -img.width / 2 - 6, -img.height / 2); ctx.restore();
  }
}

class MKBlast {
  constructor(cx, bottom, r) {
    Object.assign(this, { x: cx - r / 2, y: bottom - r * 0.7, w: r, h: r * 0.7, r });
    this.t = 0; this.gone = false; this.breaksOnHit = false; this.started = false;
  }
  update(dt, game) {
    if (!this.started) { this.started = true; game.sound.play('explosion'); game.particles.explosion(this.x + this.w / 2, this.y + this.h / 2, 0.6); game.addShake(4, 0.15); }
    this.t += dt; if (this.t > 0.22) this.gone = true;
  }
  draw() {}
}

class MKTorpedo {
  constructor(x, y, dir, speed) {
    Object.assign(this, { x: x - 30, y: y - 10, w: 60, h: 20, vx: dir * speed });
    this.t = 0; this.gone = false; this.breaksOnHit = true; this.cuttable = true;
  }
  update(dt, game) {
    this.t += dt; this.x += this.vx * dt;
    if (Math.random() < 0.5) game.particles.emit({ x: this.x + (this.vx > 0 ? 0 : this.w), y: this.y + this.h / 2, vx: -this.vx * 0.1, vy: -20, gravity: -20, life: 0.4, size: 3, color: '#e8f8ff' });
    if (this.x < -80 || this.x > game.level.width + 80) this.gone = true;
  }
  draw(ctx, camX, camY, time) {
    const img = hp2(`mk_fx_torpedo_${Math.floor(time * 12) % 2}`);
    ctx.save(); ctx.translate(Math.round(this.x + this.w / 2 - camX), Math.round(this.y + this.h / 2 - camY));
    if (this.vx < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
  }
}

class MKMine {
  constructor(x, life) {
    Object.assign(this, { x: x - 20, y: SEA_LINE - 34, w: 40, h: 40, life });
    this.t = 0; this.gone = false; this.breaksOnHit = true; this.cuttable = true; this.baseY = this.y;
  }
  update(dt, game) {
    this.t += dt; this.y = this.baseY + Math.sin(this.t * 3) * 4;
    if (this.t > this.life) { this.gone = true; game.hazards.push(new MKBlast(this.x + this.w / 2, this.y + this.h + 20, 130)); }
  }
  draw(ctx, camX, camY) {
    const blink = this.t > this.life - 1.2 ? Math.floor(this.t * 12) % 2 : Math.floor(this.t * 3) % 2;
    const img = hp2(`mk_fx_mine_${blink}`);
    ctx.drawImage(img, Math.round(this.x + this.w / 2 - img.width / 2 - camX), Math.round(this.y + this.h / 2 - img.height / 2 - camY));
  }
}

/** The whirlpool: hurts at its core and pulls Clanker towards it (a mooring post holds him). */
class MKWhirlpool {
  constructor(cx, life, pull) {
    Object.assign(this, { cx, life, pull, x: cx - 54, y: SEA_LINE - 40, w: 108, h: 40 });      // reaches up through the bridge planks
    this.t = 0; this.gone = false; this.breaksOnHit = false;
  }
  update(dt, game) {
    this.t += dt;
    if (this.t > this.life) { this.gone = true; return; }
    const p = game.player;
    if (game.state !== 'play' || p.hidden || p.bowT > 0) return;
    const pc = p.x + p.w / 2, dx = this.cx - pc;
    const holding = game.level.solids.some((s) => s.style === 'post' && Math.abs(pc - (s.x + s.w / 2)) < 40 && p.y + p.h <= s.y + s.h + 4);
    p.pulled = !holding && Math.abs(dx) < 620;
    if (p.pulled) p.x += Math.sign(dx) * this.pull * Math.min(1, this.t / 0.5) * dt;
  }
  draw(ctx, camX, camY, time) {
    const img = hp2(`mk_fx_spiral_${Math.floor(time * 10) % 4}`);
    const s = 1.6, w = img.width * s, h = img.height * s * 0.55;
    ctx.save(); ctx.globalAlpha = Math.min(1, this.t * 3, (this.life - this.t) * 3);
    ctx.drawImage(img, Math.round(this.cx - w / 2 - camX), Math.round(SEA_LINE - h / 2 - camY), w, h);
    ctx.restore();
  }
}

/** Mecha Kappa's straw hat, knocked off by his bow: lands in the sea and floats. */
class MKHat {
  constructor(x, y, dir) {
    const land = Util.clamp(x + dir * 130, MK.laneL - 60, MK.laneR + 60);     // always lands in the bay
    Object.assign(this, { x, y, vx: (land - x) / 0.95, vy: -420, dir });
    this.t = 0; this.gone = false; this.floating = false;
  }
  update(dt) {
    this.t += dt;
    if (!this.floating) {
      this.vy += 1200 * dt; this.x += this.vx * dt; this.y += this.vy * dt;
      if (this.y > SEA_LINE - 6 && this.vy > 0) { this.floating = true; this.y = SEA_LINE - 6; }
    }
  }
  draw(ctx, camX, camY, time) {
    const i = this.floating ? 4 : Math.min(3, Math.floor(this.t * 8));
    const img = hp2(`mk_fx_hat_${i}`);
    const bob = this.floating ? Math.round(Math.sin(time * 3) * 2) : 0;
    ctx.save(); ctx.translate(Math.round(this.x - camX), Math.round(this.y - camY) + bob);
    if (this.dir < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -img.width / 2, -img.height + 6); ctx.restore();
  }
}

class BossMechaKappa {
  constructor(levelWidth, groundY) {
    this.name = 'MECHA KAPPA';
    this.defeatLine = 'THE HARBOUR IS SAFE';
    this.weapon = null;
    this.phaseMarks = [1 / 3, 2 / 3];
    this.levelWidth = levelWidth; this.groundY = groundY;
    this.maxHp = MK.hp; this.hp = MK.hp;
    this.cx = (MK.laneL + MK.laneR) / 2; this.keel = SEA_LINE + 140;
    this.facing = -1; this.phase = 1;
    this.state = 'drop'; this.stateT = 0; this.t = 0;
    this.flash = 0; this.hitCool = 0; this.phaseInvuln = 0;
    this.defeated = false; this.alive = true;
    this.actionIndex = -1; this.bowUsed = false;
    this.white = new Map();
    this.syncBox(); this.prevX = this.x; this.prevY = this.y;
  }

  get active() { return !this.defeated && this.state !== 'drop' && !this.under; }   // under the bay: can't touch or be touched
  get phase2() { return this.phase >= 2; }
  get resting() { return this.state === 'stun'; }
  get mult() { return MK.speed[this.phase - 1]; }
  get inWater() { return this.cx > MK.laneL - 20 && this.cx < MK.laneR + 20; }
  armBoxes() { return []; }
  shotBox() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
  setState(s) { this.state = s; this.stateT = 0; }

  syncBox() {
    this.w = MK.half * 2; this.h = 168;
    this.x = this.cx - MK.half; this.y = this.keel - this.h;
  }

  headBox() { return { x: this.cx + this.facing * 14 - 42, y: this.keel - 182, w: 84, h: 80 }; }

  resetPosition(levelWidth, game) {
    if (this.defeated) return;
    this.cx = (MK.laneL + MK.laneR) / 2; this.keel = MK.keelWater; this.vy = 0;
    this.under = false;
    this.setState('idle'); this.syncBox();
    if (game && game.player) game.player.pulled = false;
  }

  /** The bow check, a moment into Clanker's bow. Returns true if he bows back. */
  bowCheck(game) {
    if (this.bowUsed || this.defeated) return false;
    if (!(this.state === 'idle' || this.state === 'sail')) { game.popups.add('...?', this.cx, this.keel - 200, '#ffffff', 14); return false; }
    this.bowUsed = true;
    this.facing = Math.sign(game.player.x + game.player.w / 2 - this.cx) || this.facing;
    this.setState('bowNotice');
    return true;
  }

  nextAction(game) {
    const seq = [
      ['sail', 'cannon', 'sail', 'dive', 'torpedo', 'sail', 'cannon'],
      ['sail', 'cannon', 'mines', 'dive', 'spiral', 'jump', 'torpedo', 'cannon'],
      ['cannon', 'dive', 'spiral', 'jump', 'torpedo', 'mines', 'dive', 'cannon', 'jump'],
    ][this.phase - 1];
    this.actionIndex = (this.actionIndex + 1) % seq.length;
    const a = seq[this.actionIndex];
    if (a === 'jump') {
      const pc = game.player.x + game.player.w / 2;
      if (!this.inWater) { this.jumpTo = (MK.laneL + MK.laneR) / 2; }                     // back into the bay
      else this.jumpTo = pc < this.levelWidth / 2 ? MK.docks[1] : MK.docks[0];        // the dock Clanker isn't on
      this.jumpFrom = this.cx; this.keelFrom = this.keel;
      this.keelTo = Math.abs(this.jumpTo - (MK.laneL + MK.laneR) / 2) < 10 ? MK.keelWater : MK.keelDock;
      game.sound.play('jump');
    }
    if (a === 'sail' && !this.inWater) { this.actionIndex = (this.actionIndex + 1) % seq.length; return this.nextAction(game); }
    if ((a === 'spiral' || a === 'dive') && !this.inWater) return this.startJumpBack(game);
    this.setState(a);
  }

  startJumpBack(game) {
    this.jumpFrom = this.cx; this.keelFrom = this.keel; this.jumpTo = (MK.laneL + MK.laneR) / 2; this.keelTo = MK.keelWater;
    this.setState('jump'); game.sound.play('jump');
  }

  update(dt, game) {
    this.prevX = this.x; this.prevY = this.y;
    this.t += dt; this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.hitCool = Math.max(0, this.hitCool - dt);
    this.phaseInvuln = Math.max(0, this.phaseInvuln - dt);
    const p = game.player, pc = p.x + p.w / 2, m = this.mult;
    if (this.state === 'defeat') {
      if (this.stateT > 1.2 && this.inWater) this.keel += 30 * dt;
      if (Math.random() < dt * 8) game.particles.emit({ x: this.cx + (Math.random() - 0.5) * 120, y: this.keel - 120 - Math.random() * 60, vx: 0, vy: -70, gravity: -10, life: 0.9, size: 6, color: Math.random() < 0.5 ? '#6b6478' : '#9a93a6' });
      if (this.stateT > 2.8 && this.alive) {
        this.alive = false;
        game.particles.explosion(this.cx, this.keel - 80, 1.0);
        game.onBossExploded();
      }
      this.syncBox(); return;
    }
    if (this.state === 'drop') {                         // rises out of the bay
      this.keel = Util.approach(this.keel, MK.keelWater, 120 * dt);
      if (Math.random() < 0.4) game.particles.emit({ x: this.cx + (Math.random() - 0.5) * 160, y: SEA_LINE, vx: 0, vy: -60 - Math.random() * 80, gravity: 300, life: 0.6, size: 6, color: '#e8f8ff' });
      if (this.keel <= MK.keelWater) { this.setState('roar'); game.sound.play('bossRoar'); game.addShake(6, 0.5); }
      this.syncBox(); return;
    }
    switch (this.state) {
      case 'roar': if (this.stateT > 1.0) this.setState('idle'); break;
      case 'idle':
        this.facing = Math.sign(pc - this.cx) || this.facing;
        if (this.stateT > MK.rest[this.phase - 1] && game.state === 'play') this.nextAction(game);
        break;
      case 'sail': {
        this.facing = Math.sign(pc - this.cx) || this.facing;
        if (this.stateT < dt * 1.5) this.sailTo = Util.clamp(pc + (Math.random() < 0.5 ? -1 : 1) * 60, MK.laneL, MK.laneR);
        this.cx = Util.approach(this.cx, this.sailTo, 90 * m * dt);
        if (this.stateT > 1.5) this.setState('idle');
        break;
      }
      case 'cannon': {
        this.facing = Math.sign(pc - this.cx) || this.facing;
        const wind = 0.55 / m, n = [2, 3, 3][this.phase - 1];
        if (this.stateT >= wind && !this.fired) {
          this.fired = true;
          const sx = this.cx + this.facing * 120, sy = this.keel - 100;
          for (let i = 0; i < n; i++) {
            const spread = this.phase === 3 ? (i - 1) * 70 : (i - (n - 1) / 2) * 90;
            const tx = pc + spread, tt = 1.0 + i * 0.08;
            const dy = this.groundY - sy;
            game.hazards.push(new MKCannonball(sx, sy, (tx - sx) / tt, (dy - 0.5 * 1000 * tt * tt) / tt));
          }
          game.sound.play('explosion'); game.addShake(3, 0.12);
        }
        if (this.stateT > wind + 0.6) { this.fired = false; this.endAttack(game); }
        break;
      }
      case 'torpedo': {
        this.facing = Math.sign(pc - this.cx) || this.facing;
        const wind = 0.5 / m, n = this.phase === 1 ? 1 : 2;
        for (let i = 0; i < n; i++) {
          if (this.stateT >= wind + i * 0.45 && !(this.torps > i)) {
            this.torps = i + 1;
            game.hazards.push(new MKTorpedo(this.cx + this.facing * 90, this.groundY - 22, this.facing, 300 * m));
            game.sound.play('fireball');
          }
        }
        if (this.stateT > wind + n * 0.45 + 0.3) { this.torps = 0; this.endAttack(game); }
        break;
      }
      case 'mines': {
        if (this.stateT >= 0.4 && !this.fired) {
          this.fired = true;
          const n = this.phase === 3 ? 3 : 2;
          const spots = [MK.laneL - 40, (MK.laneL + MK.laneR) / 2, MK.laneR + 40];
          for (let i = 0; i < n; i++) game.hazards.push(new MKMine(spots[(i + (this.t | 0)) % 3], 3.2 + i * 0.4));
          game.sound.play('thud');
        }
        if (this.stateT > 0.9) { this.fired = false; this.endAttack(game); }
        break;
      }
      case 'spiral': {
        if (this.stateT >= 0.5 && !this.fired) {
          this.fired = true;
          game.hazards.push(new MKWhirlpool((MK.laneL + MK.laneR) / 2, this.phase === 3 ? 3.6 : 3.0, this.phase === 3 ? 150 : 120));
          game.sound.play('alarm');
        }
        if (this.stateT > (this.phase === 3 ? 4.2 : 3.6)) { this.fired = false; game.player.pulled = false; this.endAttack(game); }
        break;
      }
      case 'jump': {
        const dur = 1.0 / Math.min(m, 1.3), k = Math.min(1, this.stateT / dur);
        this.cx = Util.lerp(this.jumpFrom, this.jumpTo, k);
        this.keel = Util.lerp(this.keelFrom, this.keelTo, k) - Math.sin(k * Math.PI) * 220;
        this.facing = Math.sign(this.jumpTo - this.jumpFrom) || this.facing;
        if (k >= 1) {
          this.keel = this.keelTo;
          game.addShake(8, 0.3);
          if (this.keelTo === MK.keelDock) {
            game.sound.play('thud');
            game.hazards.push(new Shockwave(this.cx - MK.half, this.groundY, -1), new Shockwave(this.cx + MK.half, this.groundY, 1));
            this.setState('dock');
          } else { game.sound.play('splash'); game.particles.splash(this.cx, SEA_LINE); game.particles.splash(this.cx - 60, SEA_LINE); this.setState('idle'); }
        }
        break;
      }
      case 'dock':                                       // sits on the dock, fires once, then jumps back
        this.facing = Math.sign(pc - this.cx) || this.facing;
        if (this.stateT > 0.6 && !this.fired) {
          this.fired = true;
          const sx = this.cx + this.facing * 120, sy = this.keel - 100, tt = 1.0, tx = pc;
          game.hazards.push(new MKCannonball(sx, sy, (tx - sx) / tt, (this.groundY - sy - 500 * tt * tt) / tt));
          game.sound.play('explosion');
        }
        if (this.stateT > 1.8 / m) { this.fired = false; this.startJumpBack(game); }
        break;
      // ---- the dive
      case 'dive': {
        const k = Math.min(1, this.stateT / DIVE.sink);
        this.keel = Util.lerp(MK.keelWater, DIVE.deep, k * k);
        if (Math.random() < 0.7) game.particles.emit({ x: this.cx + (Math.random() - 0.5) * 160, y: SEA_LINE - 2, vx: 0, vy: -60 - Math.random() * 60, gravity: 200, life: 0.5, size: 5, color: '#e8f8ff' });
        if (this.stateT < dt * 1.5) { game.sound.play('splash'); game.popups.add('DIVE!', this.cx, MK.keelWater - 200, '#9fd8ff', 16); }
        if (k >= 1) {
          this.under = true; this.geysers = 0; this.setState('under');
          const pc0 = pc;
          this.diveTo = Util.clamp(pc0 < (MK.laneL + MK.laneR) / 2 ? MK.laneR - Math.random() * 60 : MK.laneL + Math.random() * 60, MK.laneL, MK.laneR);
        }
        break;
      }
      case 'under': {
        const dur = DIVE.under[this.phase - 1], n = DIVE.geysers[this.phase - 1];
        this.cx = Util.approach(this.cx, this.diveTo, 70 * dt);           // his shadow glides under the bay
        if (this.geysers < n && this.stateT > 0.35 + this.geysers * (dur - 0.9) / n) {
          this.geysers++;
          // a column of water bursts up under Clanker - anywhere: out of the bay, through the bridge or the quays
          const gx = Util.clamp(pc, 0.6 * T, this.levelWidth - 0.6 * T);
          const overWater = gx > 6.5 * T && gx < 13.5 * T;
          game.hazards.push(new MKGeyser(gx, 0.75 / Math.min(m, 1.25), overWater ? SEA_LINE : this.groundY));
        }
        if (this.stateT > dur) { this.cx = this.diveTo; this.setState('surface'); this.under = false; game.sound.play('splash'); }
        break;
      }
      case 'surface': {
        const k = Math.min(1, this.stateT / DIVE.rise);
        this.keel = Util.lerp(DIVE.deep, MK.keelWater, 1 - (1 - k) * (1 - k));
        if (Math.random() < 0.8) game.particles.emit({ x: this.cx + (Math.random() - 0.5) * 170, y: SEA_LINE - 2, vx: (Math.random() - 0.5) * 120, vy: -120 - Math.random() * 120, gravity: 700, life: 0.5, size: 6, color: Math.random() < 0.5 ? '#ffffff' : '#9fd8ff' });
        if (k >= 1) { this.keel = MK.keelWater; game.particles.splash(this.cx, SEA_LINE); this.setState('idle'); }
        break;
      }
      // ---- the secret bow
      case 'bowNotice': if (this.stateT > 0.35) this.setState('bowBack'); break;
      case 'bowBack':
        if (this.stateT > 0.25 && !this.hatOff) {
          this.hatOff = new MKHat(this.cx + this.facing * 20, this.keel - 170, this.facing);
          game.hazardsFx.push(this.hatOff);
          game.sound.play('jump');
        }
        if (this.stateT > 0.45 && this.stateT < 0.85 && Math.random() < 0.7) {
          game.particles.emit({ x: this.cx + this.facing * 50, y: this.keel - 120, vx: this.facing * (60 + Math.random() * 60), vy: -40, gravity: 900, life: 0.6, size: 3, color: Math.random() < 0.5 ? '#5aa8f0' : '#dff6ff' });
        }
        if (this.stateT > 1.0) { this.setState('stun'); game.sound.play('splash'); game.popups.add('STUNNED!', this.cx, this.keel - 210, '#ffd84a', 16); }
        break;
      case 'stun': if (this.stateT > MK.stun) this.setState('recover'); break;
      case 'recover':
        if (this.hatOff) { this.hatOff.gone = true; this.hatOff = null; game.sound.play('enemyHop'); }
        if (this.stateT > 0.8) this.setState('idle');
        break;
    }
    this.syncBox();
  }

  endAttack(game) {
    if (this.phase === 3 && !this.combo && Math.random() < 0.5) { this.combo = true; return this.nextAction(game); }
    this.combo = false;
    this.setState('idle');
  }

  takeShot(shot, game) {
    if (this.defeated || this.state === 'drop') return 'deflect';
    if (this.phaseInvuln > 0 || this.hitCool > 0) { if (this.phaseInvuln > 0) game.sound.play('deflect'); return 'deflect'; }
    const sx = shot.x + (shot.w || 0) / 2, sy = shot.y + (shot.h || 0) / 2;
    const head = Util.overlaps(shot, this.headBox()) || shot.type === 'stomp';
    let dmg = Math.min(shot.bossCap || 2, shot.damage || 1);
    if (head) { dmg *= 2; game.popups.add('KAPPA HIT! x2', sx, sy - 20, '#9fe07a', 13); }
    if (this.state === 'stun') { dmg *= 2; game.popups.add('x2', sx, sy - 40, '#ffd84a', 16); }
    this.hp -= dmg;
    this.flash = 0.12; this.hitCool = 0.22;
    game.sound.play('bossHit');
    if (this.hp <= 0) {
      this.hp = 0; this.defeated = true;
      if (this.hatOff) { this.hatOff.gone = true; this.hatOff = null; }
      this.setState('defeat'); game.addShake(10, 0.4); game.player.pulled = false;
      game.onBossDefeated();
      return 'hit';
    }
    const phase = this.hp > this.maxHp * 2 / 3 ? 1 : this.hp > this.maxHp / 3 ? 2 : 3;
    if (phase !== this.phase) {
      this.phase = phase; this.phaseInvuln = 1.0; this.actionIndex = -1;
      if (this.state !== 'stun' && this.state !== 'bowBack' && this.state !== 'jump') this.setState('roar');
      game.sound.play('bossRoar'); game.addShake(8, 0.6);
      game.popups.add(phase === 2 ? 'DAMAGED!' : 'OVERHEAT!', this.cx, this.keel - 210, phase === 2 ? NEON.gold : '#ff7a3a', 20);
      for (let i = 0; i < 24; i++) game.particles.emit({ x: this.cx, y: this.keel - 100, vx: (Math.random() - 0.5) * 500, vy: (Math.random() - 0.5) * 500, gravity: 0, life: 0.7, size: 6, color: phase === 2 ? '#d0d0dc' : '#ff8a3d', front: true });
    }
    return 'hit';
  }

  frameImg() {
    const st = this.state, pre = this.phase === 1 || st === 'defeat' ? 'mk' : `mk${this.phase}`;
    let name;
    const t = this.t, m = this.mult;
    if (st === 'bowNotice') name = `${pre}_bow_notice_0`;
    else if (st === 'bowBack') name = `${pre}_bow_bow_${Math.min(3, Math.floor(this.stateT / 0.25))}`;
    else if (st === 'stun') name = `${pre}_bow_stun_${Math.floor(t * 6) % 4}`;
    else if (st === 'recover') name = `${pre}_bow_recover_${this.stateT < 0.35 ? 0 : 1}`;
    else if (st === 'defeat') name = `mk_defeat_${Math.min(3, Math.floor(this.stateT / 0.6))}`;
    else if (this.flash > 0) name = `${pre}_hurt_${Math.floor(this.flash * 20) % 2}`;
    else if (st === 'sail') name = `${pre}_move_${Math.floor(t * 8 * m) % 4}`;
    else if (st === 'jump' || st === 'drop') name = `${pre}_jump_${st === 'drop' ? 0 : this.stateT < 0.3 ? 0 : this.stateT < 0.6 ? 1 : 2}`;
    else if (st === 'cannon' || st === 'dock') { const w = 0.55 / m; name = `${pre}_cannon_${this.stateT < w ? 0 : this.stateT < w + 0.2 ? 1 : 2}`; }
    else if (st === 'torpedo') name = `${pre}_torpedo_${this.stateT < 0.5 / m ? 0 : Math.floor(this.stateT * 8) % 2 + 1}`;
    else if (st === 'spiral' || st === 'mines') name = `${pre}_spiral_${Math.min(3, Math.floor(this.stateT * 6) % 4)}`;
    else if (st === 'roar') name = `${pre}_hurt_0`;
    else name = `${pre}_idle_${Math.floor(t * 5) % 4}`;
    let img = hp2(name);
    if (this.flash > 0 && Math.floor(this.flash * 40) % 2 === 0 && st !== 'defeat') {
      if (!this.white.has(img)) this.white.set(img, whiteOf(img));
      img = this.white.get(img);
    }
    return img;
  }

  draw(ctx, camX, camY, alpha) {
    if (!this.alive) return;
    const img = this.frameImg();
    const cx = Math.round(this.cx - camX), keel = Math.round(this.keel - camY);
    if (this.state === 'jump') {                                // landing shadow
      const tx = Math.round(this.jumpTo - camX), ty = (this.keelTo === MK.keelDock ? this.groundY : SEA_LINE) - camY;
      ctx.fillStyle = 'rgba(20, 16, 36, 0.35)'; ctx.fillRect(tx - 80, ty - 4, 160, 8);
    }
    if (this.under || this.state === 'dive' || this.state === 'surface') {      // his dark shape under the water
      ctx.fillStyle = 'rgba(16, 30, 70, 0.35)';
      ctx.fillRect(cx - 90, SEA_LINE + 14 - camY, 180, 18); ctx.fillRect(cx - 70, SEA_LINE + 10 - camY, 140, 26);
      if (this.under) {
        ctx.fillStyle = '#e8f8ff';
        for (let k = 0; k < 5; k++) { const bx = cx - 60 + ((k * 37 + Math.floor(this.t * 40)) % 120); ctx.fillRect(bx, SEA_LINE - 3 - camY - ((this.t * 30 + k * 7) % 8), 3, 3); }
      }
    }
    ctx.save();
    if (this.inWater && this.state !== 'jump') { ctx.beginPath(); ctx.rect(cx - 200, 0, 400, SEA_LINE + 10 - camY); ctx.clip(); }
    ctx.translate(cx, keel);
    if (this.facing < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -img.width / 2, -248);                  // keel line is 248 px down the frame
    ctx.restore();
    // speech bubbles (the encounter's personality)
    const bub = this.state === 'bowBack' && this.stateT > 0.4 ? 'hb_bubble_a' : this.state === 'recover' && this.stateT > 0.3 ? 'hb_bubble_mu' : null;
    if (bub) { const b = A16.pr(bub); ctx.drawImage(b, cx - b.width / 2 + this.facing * 30, keel - 270 - b.height); }
  }
}
