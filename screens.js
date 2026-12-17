'use strict';

/* =====================================================================
 *  CLANKER: GADGET PANIC!  —  screens.js
 *  Saves, settings, high scores, the world list, mouse/touch input,
 *  and every menu and result screen.
 *
 *  A screen is an object with update(dt) and draw(ctx). Screens with
 *  overlay = true are drawn on top of the frozen game world (pause).
 * ===================================================================== */

/* ---------------------------------------------------------------------
 * Local storage (wrapped: private browsing or full storage never crash)
 * ------------------------------------------------------------------- */
const Store = {
  get(key, fallback) {
    try {
      const v = window.localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) { return fallback; }
  },
  set(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  },
};

const unit = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Util.clamp(v, 0, 1) : d);

class Settings {
  constructor() {
    const d = Store.get('clanker-settings', {}) || {};
    this.music = unit(d.music, 0.7);
    this.sfx = unit(d.sfx, 0.8);
    this.muted = !!d.muted;
    this.retro = !!d.retro;                 // old-TV SNES filter (scanlines, glow, vignette)
    this.lastName = typeof d.lastName === 'string' ? d.lastName.slice(0, 3) : 'CLK';
  }
  persist() { Store.set('clanker-settings', { music: this.music, sfx: this.sfx, muted: this.muted, retro: this.retro, lastName: this.lastName }); }
}

class SaveData {
  constructor() { this.data = SaveData.tidy(SaveData.validate(Store.get('clanker-save', null))); }

  static fresh() {
    return { version: 2, unlocked: ['1-1'], stages: {}, bosses: {}, weapons: [], totals: { koban: 0, omamori: 0, tsuru: 0, enemies: 0 }, bestTime: null };
  }

  static validate(d) {
    const f = SaveData.fresh();
    if (!d || typeof d !== 'object' || !Array.isArray(d.unlocked)) return f;
    return {
      ...f, ...d,
      unlocked: d.unlocked.filter((id) => typeof id === 'string'),
      stages: d.stages && typeof d.stages === 'object' ? d.stages : {},
      bosses: d.bosses && typeof d.bosses === 'object' ? d.bosses : {},
      weapons: Array.isArray(d.weapons) ? d.weapons.filter((w) => typeof w === 'string' && CONFIG.weapons[w] && CONFIG.weapons[w].energy) : [],
      totals: { ...f.totals, ...(d.totals || {}) },
    };
  }

  /** Keep only the counters this version knows about. */
  static tidy(d) {
    const t = d.totals || {};
    d.totals = { koban: t.koban || 0, omamori: t.omamori || 0, tsuru: t.tsuru || 0, enemies: t.enemies || 0 };
    d.version = 2;
    return d;
  }

  persist() { Store.set('clanker-save', this.data); }
  isUnlocked(id) { return this.data.unlocked.includes(id); }
  stageResult(id) { return this.data.stages[id] || null; }
  bossDefeated(world) { return !!this.data.bosses[world]; }
  worldsCompleted() { return Object.keys(this.data.bosses).length; }

  completeStage(id, result) {
    const prev = this.data.stages[id];
    this.data.stages[id] = {
      best: Math.max(prev ? prev.best : 0, result.score),
      bestTime: prev && prev.bestTime ? Math.min(prev.bestTime, result.time) : result.time,
      koban: Math.max(prev ? prev.koban || 0 : 0, result.koban),
    };
    const next = nextStageId(id);
    if (next && findStage(next).playable && !this.isUnlocked(next)) this.data.unlocked.push(next);
    this.persist();
  }

  defeatBoss(world) { this.data.bosses[world] = true; this.persist(); }
  unlockWeapon(type) { if (!this.data.weapons.includes(type)) { this.data.weapons.push(type); this.persist(); } }

  addTotals(run, fullRunTime) {
    const t = this.data.totals;
    t.koban += run.koban;
    t.omamori += run.omamori;
    t.tsuru += run.tsuru;
    t.enemies += run.enemies;
    if (fullRunTime && (this.data.bestTime === null || fullRunTime < this.data.bestTime)) this.data.bestTime = fullRunTime;
    this.persist();
  }

  reset() { this.data = SaveData.fresh(); this.persist(); }
}

class HighScores {
  constructor() {
    const list = Store.get('clanker-scores', []);
    this.list = Array.isArray(list) ? list.filter((e) => e && typeof e.score === 'number').slice(0, 10) : [];
    for (const e of this.list) e.koban = e.koban || 0;
  }
  persist() { Store.set('clanker-scores', this.list); }
  get top() { return this.list.length ? this.list[0].score : 0; }
  qualifies(score) { return score > 0 && (this.list.length < 10 || score > this.list[this.list.length - 1].score); }
  /** Insert and return the 0-based rank. */
  add(entry) {
    this.list.push(entry);
    this.list.sort((a, b) => b.score - a.score);
    this.list = this.list.slice(0, 10);
    this.persist();
    return this.list.indexOf(entry);
  }
  reset() { this.list = []; this.persist(); }
}


/* ---------------------------------------------------------------------
 * Worlds and stages
 * ------------------------------------------------------------------- */
const WORLDS = [
  {
    id: 1, name: 'SAKURA VILLAGE', music: 'world1', playable: true,
    stages: [
      { id: '1-1', level: 'tokyo', name: '1-1  STREETS & CANALS' },
      { id: '1-2', level: 'tokyoBoss', name: '1-B  BOSS: VENDO-TRON', boss: true },
    ],
  },
  {
    id: 2, name: 'BAMBOO FOREST', music: 'world2', playable: true,
    stages: [
      { id: '2-1', level: 'bamboo', name: '2-1  BAMBOO FOREST' },
      { id: '2-2', level: 'bambooBoss', name: '2-B  BOSS: BAMBOO SPIRIT', boss: true },
    ],
  },
  {
    id: 3, name: 'HARBOR TOWN', music: 'world3', playable: true,
    stages: [
      { id: '3-1', level: 'harbor', name: '3-1  HARBOR TOWN' },
      { id: '3-2', level: 'harborBoss', name: '3-B  BOSS: MECHA KAPPA', boss: true },
    ],
  },
  { id: 4, name: 'MOUNTAIN SHRINE', playable: false, stages: [{ id: '4-1' }, { id: '4-2', boss: true }] },
  { id: 5, name: 'CLOUD CASTLE', playable: false, stages: [{ id: '5-1' }, { id: '5-2', boss: true }] },
];

function allStages() {
  return WORLDS.flatMap((w) => w.stages.map((s) => ({ ...s, world: w.id, playable: w.playable })));
}
function findStage(id) { return allStages().find((s) => s.id === id); }
function nextStageId(id) {
  const list = allStages(), i = list.findIndex((s) => s.id === id);
  return i >= 0 && i < list.length - 1 ? list[i + 1].id : null;
}

/** Little pixel-art postcard for each world (54 x 30 art pixels). */
function buildThumbnail(world) {
  const W = 54, H = 30;
  const scenes = {
    1: (x, y) => {                                         // sunny street
      if (y >= 25) return y === 25 ? '#f4f0fa' : '#4c4860';
      const houses = [[3, 11, '#c8553d'], [16, 12, '#4a5a8a'], [30, 11, '#5a4a7a'], [42, 13, '#c8553d']];
      for (const [hx, hw, roof] of houses) {
        if (x >= hx && x < hx + hw) {
          if (y >= 13 && y < 16 && Math.abs(x - (hx + hw / 2)) < (y - 11) * 2.2) return roof;
          if (y >= 16) return (x - hx) % 4 === 1 && y >= 18 && y <= 20 ? (hx % 2 ? NEON.gold : NEON.cyan) : '#f3e9d2';
        }
      }
      if (x === 14 && y >= 6 && y <= 15) return NEON.pink;            // vertical neon sign
      if (x === 40 && y >= 8 && y <= 14) return NEON.cyan;
      if (y === 26 && x % 9 < 3) return NEON.pinkDim;                   // wet street reflections
      if (Math.hypot(x - 46, y - 5) < 3) return '#e8e6f5';               // moon
      return y < 10 ? '#07081a' : '#11152e';
    },
    2: (x, y) => {                                         // bamboo forest
      if (y >= 26) return y === 26 ? '#7ad46a' : '#8a5230';
      for (const [sx, top] of [[4, 0], [11, 3], [19, 0], [27, 5], [34, 0], [42, 2], [49, 0]]) {
        if (x === sx || x === sx + 1) return y >= top && (y - top) % 7 === 6 ? '#24502e' : (x === sx ? '#8fd47a' : '#4f9a4a');
        if (y >= top && (y - top) % 7 === 5 && Math.abs(x - sx - 3) <= 1) return '#5aa865';
      }
      return y < 12 ? '#bfe6d2' : '#d8efdf';
    },
    3: (x, y) => {                                         // harbor
      if (y >= 22) return (x + y * 3) % 9 === 0 ? '#8fd0ff' : '#2f63c4';
      if (x >= 8 && x <= 9 && y >= 4) return '#ff8a3d';    // crane
      if (y === 5 && x >= 8 && x <= 24) return '#ff8a3d';
      if (x === 22 && y > 5 && y < 12) return '#2a2540';
      const boxes = [[30, 16, '#e8434f'], [36, 16, '#3fae54'], [33, 12, '#3d7fe0'], [42, 16, '#ffe14d']];
      for (const [bx, by, c] of boxes) if (x >= bx && x < bx + 6 && y >= by && y < by + 4) return c;
      if (y >= 20) return '#8f8aa3';
      return y < 10 ? '#5aaaf6' : '#96d3fe';
    },
    4: (x, y) => {                                         // mountain shrine at dawn
      const peak = Math.abs(x - 27) * 0.9 + 3;
      if (y >= 22) return y < 24 ? '#9c97ad' : '#5d5873';  // stone steps
      if (x >= 22 && x <= 32 && y >= 14 && y <= 21) {      // shrine hall
        if (y <= 16) return '#2f3a63';
        return (x === 22 || x === 32 || x === 27) ? '#e8434f' : '#f3ead2';
      }
      if ((x === 8 || x === 15) && y >= 12) return '#e8434f';   // torii
      if (y === 11 && x >= 6 && x <= 17) return '#2a2540';
      if (y === 13 && x >= 7 && x <= 16) return '#e8434f';
      if (y >= peak) return y < peak + 3 ? '#ffffff' : '#a3b4ea';
      return y < 10 ? '#f39a5e' : '#ffc06a';
    },
    5: (x, y) => {                                         // castle above the clouds
      if (y >= 22 && Art.inCircles(x, y, [[8, 27, 6], [20, 28, 6], [36, 27, 7], [50, 28, 6]])) return '#ffffff';
      const tiers = [[18, 36, 18, 20], [20, 34, 14, 16], [22, 32, 10, 12], [24, 30, 6, 8]];
      for (const [a, b, top, bot] of tiers) {
        if (x >= a && x <= b && y === top) return '#2f3a63';               // dark roofs
        if (x >= a + 1 && x <= b - 1 && y > top && y <= bot) return (x % 3 === 0 && y === bot) ? '#2a2540' : '#fbf7ff';
      }
      if (y === 5 && (x === 25 || x === 29)) return '#ffd84a';            // golden roof fish
      if (x >= 17 && x <= 37 && y >= 21 && y <= 24) return '#8f8aa3';      // stone base
      return y < 12 ? '#7fb0ff' : '#bfe0ff';
    },
  };
  return Art.nightly(() => Art.upscale(Art.paint(W, H, Array.from({ length: W * H }, (_, i) => scenes[world](i % W, Math.floor(i / W))))));
}


/* ---------------------------------------------------------------------
 * Mouse / touch pointer (in game coordinates)
 * ------------------------------------------------------------------- */
class Pointer {
  constructor(canvas) {
    this.x = -1;
    this.y = -1;
    this.down = false;
    this.clicked = false;
    this.moved = false;
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      this.x = ((e.clientX - r.left) * CONFIG.width) / r.width;
      this.y = ((e.clientY - r.top) * CONFIG.height) / r.height;
    };
    canvas.addEventListener('pointermove', (e) => { pos(e); this.moved = true; });
    canvas.addEventListener('pointerdown', (e) => { pos(e); this.down = true; this.moved = true; });
    window.addEventListener('pointerup', (e) => { if (this.down) { pos(e); this.clicked = true; } this.down = false; });
  }
  in(r) { return this.x >= r.x && this.x < r.x + r.w && this.y >= r.y && this.y < r.y + r.h; }
  consumeClick() { const c = this.clicked; this.clicked = false; return c; }
  endFrame() { this.clicked = false; this.moved = false; }
}

/** On-screen buttons for phones and tablets; appear after the first touch. */
class TouchControls {
  constructor(game) {
    this.game = game;
    this.enabled = false;
    this.touches = new Map();
    const c = game.canvas;
    const track = (e) => {
      if (e.pointerType !== 'touch') return;
      this.enabled = true;
      const r = c.getBoundingClientRect();
      this.touches.set(e.pointerId, { x: ((e.clientX - r.left) * CONFIG.width) / r.width, y: ((e.clientY - r.top) * CONFIG.height) / r.height });
    };
    c.addEventListener('pointerdown', track);
    c.addEventListener('pointermove', (e) => { if (this.touches.has(e.pointerId)) track(e); });
    const end = (e) => this.touches.delete(e.pointerId);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    this.buttons = [
      { x: 78, y: 466, r: 44, code: 'ArrowLeft', label: '◀' },
      { x: 186, y: 466, r: 44, code: 'ArrowRight', label: '▶' },
      { x: 880, y: 466, r: 46, code: 'Space', label: 'JUMP' },
      { x: 770, y: 476, r: 40, code: 'KeyJ', label: 'SLASH' },
      { x: 480, y: 124, r: 22, code: 'Escape', label: 'II' },
    ];
  }

  pressed(b) {
    for (const t of this.touches.values()) if (Math.hypot(t.x - b.x, t.y - b.y) < b.r * 1.2) return true;
    return false;
  }

  update() {
    if (!this.enabled) return;
    const active = this.game.screen ? [] : this.buttons.filter((b) => this.pressed(b)).map((b) => b.code);
    this.game.input.setVirtual(active);
  }

  draw(ctx) {
    if (!this.enabled) return;
    const hud = this.game.hud;
    for (const b of this.buttons) {
      const on = this.pressed(b);
      ctx.fillStyle = on ? 'rgba(255, 200, 87, 0.55)' : 'rgba(17, 21, 46, 0.45)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 230, 245, 0.6)';
      ctx.lineWidth = 3;
      ctx.stroke();
      hud.text(ctx, b.label, b.x, b.y - (b.label.length > 2 ? 8 : 11), b.label.length > 2 ? 16 : 22, PALETTE.text, 'center', false);
    }
  }
}


/* ---------------------------------------------------------------------
 * Shared pieces
 * ------------------------------------------------------------------- */

/** Scrolling neighborhood used behind every menu. */
class MenuScene {
  constructor(game) {
    this.game = game;
    this.level = game.getLevel('tokyo');
    this.bg = game.getBackground('day');
    this.camX = 0;
    this.t = 0;
  }
  update(dt) {
    this.t += dt;
    this.camX = (this.camX + 45 * dt) % (this.level.width - CONFIG.width);
    this.bg.update(dt);
  }
  draw(ctx, dim = 0.35) {
    const camX = Math.round(this.camX);
    this.bg.draw(ctx, camX, this.t);
    this.level.draw(ctx, camX, 0);
    this.level.drawLive(ctx, camX, 0, this.t);
    this.bg.drawForeground(ctx, camX);
    if (dim > 0) {
      ctx.fillStyle = `rgba(7, 8, 26, ${dim})`;
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    }
  }
}

/** Draw Clanker at 2x (still on the pixel grid). */
function drawBigClanker(ctx, game, frame, x, y, facing = 1, scale = 2) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(facing * scale, scale);
  ctx.drawImage(frame, -frame.width / 2, -frame.height);
  ctx.restore();
}

/** Text with a thick dark outline, for logos and big titles. */
function outlinedText(ctx, str, x, y, size, color, align = 'center') {
  Font.draw(ctx, str, x, y, size, color, align, null, NEON.ink);
}

/** A vertical or horizontal list of buttons, for keyboard, mouse and touch. */
class ButtonList {
  constructor(game, items, { x, y, w = 300, h = 40, gap = 10, row = false, size = 18 } = {}) {
    this.game = game;
    this.items = items;
    this.size = size;
    this.row = row;
    this.index = items.findIndex((i) => !i.disabled);
    if (this.index < 0) this.index = 0;
    this.rects = items.map((_, i) => (row
      ? { x: x + i * (w + gap), y, w, h }
      : { x, y: y + i * (h + gap), w, h }));
  }

  move(d) {
    const n = this.items.length;
    for (let k = 1; k <= n; k++) {
      const i = Util.mod(this.index + d * k, n);
      if (!this.items[i].disabled) { this.index = i; break; }
    }
    this.game.sound.play('menuMove');
  }

  update() {
    const g = this.game, inp = g.input, ptr = g.pointer;
    if (inp.consume(this.row ? 'left' : 'up')) this.move(-1);
    if (inp.consume(this.row ? 'right' : 'down')) this.move(1);
    if (ptr.moved) {
      this.rects.forEach((r, i) => {
        if (ptr.in(r) && !this.items[i].disabled && this.index !== i) { this.index = i; g.sound.play('menuMove'); }
      });
    }
    if (ptr.clicked) {
      const i = this.rects.findIndex((r) => ptr.in(r));
      if (i >= 0) { ptr.consumeClick(); this.index = i; this.activate(); return; }
    }
    if (inp.consume('confirm')) this.activate();
  }

  activate() {
    const it = this.items[this.index];
    if (!it || it.disabled) { this.game.sound.play('denied'); return; }
    this.game.sound.play('menuSelect');
    it.action();
  }

  draw(ctx) {
    const hud = this.game.hud, t = this.game.time;
    this.items.forEach((it, i) => {
      const r = this.rects[i], on = i === this.index;
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = on ? (Math.floor(t * 4) % 2 ? NEON.gold : NEON.gold) : NEON.purple;
      ctx.fillRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6);
      ctx.fillStyle = on ? NEON.purple : NEON.navy;
      ctx.fillRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
      const color = it.disabled ? NEON.line : on ? NEON.gold : PALETTE.text;
      hud.text(ctx, it.label, r.x + r.w / 2, r.y + (r.h - this.size) / 2 + 1, this.size, color, 'center');
      if (on && !this.row) {
        const bob = Math.floor(t * 6) % 2 * 3;
        hud.text(ctx, '▶', r.x - 24 + bob, r.y + (r.h - this.size) / 2 + 1, this.size, NEON.gold, 'left');
      }
    });
  }
}

/** Three-letter arcade name entry. */
class InitialsEntry {
  constructor(game, onDone) {
    this.game = game;
    this.onDone = onDone;
    this.alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const last = (game.settings.lastName || 'CLK').padEnd(3, 'A');
    this.letters = [...last].map((c) => Math.max(0, this.alphabet.indexOf(c)));
    this.pos = 0;
    this.done = false;
  }

  get name() { return this.letters.map((i) => this.alphabet[i]).join(''); }

  layout(cx, y) {
    return this.letters.map((_, i) => {
      const x = cx - 105 + i * 75;
      return { up: { x, y: y - 36, w: 60, h: 30 }, box: { x, y, w: 60, h: 66 }, down: { x, y: y + 72, w: 60, h: 30 } };
    }).concat([{ ok: { x: cx + 135, y: y + 10, w: 78, h: 46 } }]);
  }

  change(d) {
    const n = this.alphabet.length;
    this.letters[this.pos] = Util.mod(this.letters[this.pos] + d, n);
    this.game.sound.play('menuMove');
  }

  finish() {
    this.done = true;
    this.game.settings.lastName = this.name;
    this.game.settings.persist();
    this.game.sound.play('menuSelect');
    this.onDone(this.name);
  }

  update(cx, y) {
    const inp = this.game.input, ptr = this.game.pointer;
    if (inp.consume('up')) this.change(1);
    if (inp.consume('down')) this.change(-1);
    if (inp.consume('left')) { this.pos = Math.max(0, this.pos - 1); this.game.sound.play('menuMove'); }
    if (inp.consume('right')) { this.pos = Math.min(2, this.pos + 1); this.game.sound.play('menuMove'); }
    if (inp.consume('confirm')) {
      if (this.pos < 2) { this.pos++; this.game.sound.play('menuMove'); } else { this.finish(); return; }
    }
    if (ptr.clicked) {
      const L = this.layout(cx, y);
      L.forEach((cell, i) => {
        if (cell.ok && ptr.in(cell.ok)) { ptr.consumeClick(); this.finish(); return; }
        if (cell.up && ptr.in(cell.up)) { this.pos = i; this.change(1); }
        if (cell.down && ptr.in(cell.down)) { this.pos = i; this.change(-1); }
        if (cell.box && ptr.in(cell.box)) { this.pos = i; }
      });
    }
  }

  draw(ctx, cx, y) {
    const hud = this.game.hud, t = this.game.time;
    const L = this.layout(cx, y);
    L.forEach((cell, i) => {
      if (cell.ok) {
        const r = cell.ok;
        hud.panel(ctx, r.x, r.y, r.w, r.h);
        hud.text(ctx, 'OK', r.x + r.w / 2, r.y + 13, 20, NEON.gold, 'center');
        return;
      }
      const on = i === this.pos;
      hud.text(ctx, '▲', cell.up.x + 30, cell.up.y + 4, 20, on ? NEON.gold : NEON.muted, 'center');
      hud.text(ctx, '▼', cell.down.x + 30, cell.down.y + 4, 20, on ? NEON.gold : NEON.muted, 'center');
      hud.panel(ctx, cell.box.x, cell.box.y, cell.box.w, cell.box.h);
      const blink = on && Math.floor(t * 4) % 2 === 0;
      hud.text(ctx, this.alphabet[this.letters[i]], cell.box.x + 30, cell.box.y + 14, 38, blink ? NEON.text : NEON.gold, 'center');
    });
  }
}

function drawScreenTitle(game, ctx, title, y = 30) {
  outlinedText(ctx, title, CONFIG.width / 2, y, 40, NEON.gold);
}

function drawHint(game, ctx, str) {
  game.hud.text(ctx, str, CONFIG.width / 2, CONFIG.height - 30, 13, NEON.muted, 'center');
}

/** Small trophy / badge icon drawn with rectangles. */
function drawBadge(ctx, x, y, color) {
  ctx.fillStyle = PALETTE.outline;
  ctx.fillRect(x - 3, y - 3, 36, 36);
  ctx.fillStyle = color;
  ctx.fillRect(x + 3, y, 24, 15);
  ctx.fillRect(x, y + 3, 30, 6);
  ctx.fillRect(x + 12, y + 15, 6, 6);
  ctx.fillRect(x + 6, y + 21, 18, 6);
  ctx.fillStyle = NEON.text;
  ctx.fillRect(x + 6, y + 3, 3, 6);
}

function fireworks(game, rate, dt) {
  if (Math.random() > dt * rate) return;
  const x = 80 + Math.random() * (CONFIG.width - 160), y = 60 + Math.random() * 200;
  const colors = [NEON.red, NEON.gold, NEON.cyan, NEON.cyan, NEON.pink, NEON.red];
  const c = colors[Math.floor(Math.random() * colors.length)];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    game.particles.emit({ x, y, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, gravity: 120, drag: 1.5, life: 1.1, size: 6, color: i % 3 ? c : NEON.text, front: true });
  }
  game.sound.play('explosion');
}


/* ---------------------------------------------------------------------
 * TITLE
 * ------------------------------------------------------------------- */
class TitleScreen {
  constructor(game) {
    this.game = game;
    this.music = 'menu';
    this.t = 0;
    const to = (factory) => () => game.openScreen(factory());
    this.buttons = new ButtonList(game, [
      { label: 'PLAY', action: () => game.startRun('1-1') },
      { label: 'WORLD SELECT', action: to(() => new WorldSelectScreen(game)) },
      { label: 'HOW TO PLAY', action: to(() => new HowToScreen(game, () => new TitleScreen(game))) },
      { label: 'OPTIONS', action: to(() => new OptionsScreen(game, () => new TitleScreen(game))) },
      { label: 'HIGH SCORES', action: to(() => new ScoresScreen(game)) },
    ], { x: CONFIG.width / 2 - 150, y: 250, w: 300, h: 40, gap: 9 });
    this.buttons.index = game.titleIndex || 0;          // come back to the last choice
  }

  enter() { this.game.state = 'menu'; this.game.particles.clear(); }

  update(dt) {
    this.t += dt;
    this.game.menuScene.update(dt);
    this.buttons.update();
    this.game.titleIndex = this.buttons.index;
    if (Math.random() < dt * 3) {
      this.game.particles.emit({ x: Math.random() * CONFIG.width, y: 30 + Math.random() * 180, vx: 0, vy: -20, gravity: 0, drag: 0, life: 0.6, size: 3, color: NEON.gold, front: true });
    }
  }

  drawLogo(ctx) {
    // the logo from the concept print drops in and bobs gently
    const t = this.t, img = A16.pr('logo');
    const drop = Util.easeOut(Util.clamp(t / 0.6, 0, 1));
    const y = Util.lerp(-160, 24, drop) + Math.round(Math.sin(t * 2.5) * 3);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(CONFIG.width / 2, y + img.height / 2);
    ctx.rotate(Math.sin(t * 1.6) * 0.015);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }

  draw(ctx) {
    const g = this.game, t = this.t;
    g.menuScene.draw(ctx, 0.3);
    g.particles.draw(ctx, 0, 0, true);
    this.drawLogo(ctx);
    // Clanker strikes his victory pose beside the menu
    const fr = g.sprites.player.victory[Math.floor(t * 3) % 2];
    const cx = 170, cy = 444;
    drawBigClanker(ctx, g, fr, cx, cy, 1, 1.5);
    // a Forest Slime oozing about on the other side
    const bug = g.sprites.enemies.slime.move[Math.floor(t * 8) % 6];
    const bx = 800 + Math.sin(t * 0.8) * 60;
    ctx.save();
    ctx.translate(Math.round(bx), 444);
    ctx.scale(Math.cos(t * 0.8) > 0 ? 1.5 : -1.5, 1.5);
    ctx.drawImage(bug, -bug.width / 2, -bug.height);
    ctx.restore();

    this.buttons.draw(ctx);
    const hi = g.scores.top;
    g.hud.text(ctx, `HI-SCORE ${String(hi).padStart(7, '0')}`, CONFIG.width / 2, 212, 16, PALETTE.text, 'center');
    drawHint(g, ctx, '↑ ↓ CHOOSE   ENTER / SPACE / CLICK TO SELECT   M SOUND');
  }
}


/* ---------------------------------------------------------------------
 * WORLD SELECT
 * ------------------------------------------------------------------- */
class WorldSelectScreen {
  constructor(game) {
    this.game = game;
    this.music = 'menu';
    this.index = 0;
    this.stageMenu = null;
    if (!game.thumbs) game.thumbs = WORLDS.map((w) => buildThumbnail(w.id));
    this.cards = WORLDS.map((w, i) => ({ x: 32 + i * 182, y: 112, w: 168, h: 262 }));
  }

  openWorld(i) {
    const g = this.game, w = WORLDS[i];
    if (!w.playable) { g.sound.play('denied'); return; }
    g.sound.play('menuSelect');
    const items = w.stages.map((s) => {
      const unlocked = g.save.isUnlocked(s.id);
      const res = g.save.stageResult(s.id);
      return {
        label: `${s.name}${res ? '  ✓' : unlocked ? '' : '  🔒'}`.replace('🔒', '(LOCKED)'),
        disabled: !unlocked,
        action: () => g.startRun(s.id),
      };
    });
    items.push({ label: 'BACK', action: () => { this.stageMenu = null; } });
    this.stageMenu = new ButtonList(g, items, { x: CONFIG.width / 2 - 230, y: 250, w: 460, h: 42, gap: 10, size: 17 });
  }

  update(dt) {
    const g = this.game, inp = g.input, ptr = g.pointer;
    g.menuScene.update(dt);
    if (this.stageMenu) {
      if (inp.consume('back')) { this.stageMenu = null; g.sound.play('menuBack'); return; }
      this.stageMenu.update();
      return;
    }
    if (inp.consume('left')) { this.index = Util.mod(this.index - 1, WORLDS.length); g.sound.play('menuMove'); }
    if (inp.consume('right')) { this.index = Util.mod(this.index + 1, WORLDS.length); g.sound.play('menuMove'); }
    if (ptr.moved) this.cards.forEach((c, i) => { if (ptr.in(c) && this.index !== i) { this.index = i; g.sound.play('menuMove'); } });
    if (ptr.clicked) {
      const back = { x: CONFIG.width / 2 - 90, y: 400, w: 180, h: 40 };
      if (ptr.in(back)) { ptr.consumeClick(); this.leave(); return; }
      const i = this.cards.findIndex((c) => ptr.in(c));
      if (i >= 0) { ptr.consumeClick(); this.index = i; this.openWorld(i); return; }
    }
    if (inp.consume('confirm')) this.openWorld(this.index);
    if (inp.consume('back')) this.leave();
  }

  leave() {
    this.game.sound.play('menuBack');
    this.game.openScreen(new TitleScreen(this.game));
  }

  draw(ctx) {
    const g = this.game, hud = g.hud, t = g.time;
    g.menuScene.draw(ctx, 0.55);
    drawScreenTitle(g, ctx, 'WORLD SELECT');
    WORLDS.forEach((w, i) => {
      const c = this.cards[i], on = i === this.index && !this.stageMenu;
      const lift = on ? -9 : 0;
      const x = c.x, y = c.y + lift;
      hud.panel(ctx, x, y, c.w, c.h);
      if (on) { ctx.strokeStyle = Math.floor(t * 6) % 2 ? NEON.gold : NEON.text; ctx.lineWidth = 3; ctx.strokeRect(x - 2, y - 2, c.w + 4, c.h + 4); }
      const thumb = g.thumbs[i];
      ctx.drawImage(thumb, x + 3, y + 9);
      hud.text(ctx, `WORLD ${w.id}`, x + c.w / 2, y + 110, 16, PALETTE.accent, 'center');
      const words = w.name.split(' ');
      words.forEach((word, k) => hud.text(ctx, word, x + c.w / 2, y + 134 + k * 18, 13, PALETTE.text, 'center'));
      if (w.playable) {
        const cleared = w.stages.filter((s) => g.save.stageResult(s.id)).length;
        hud.text(ctx, `STAGES ${cleared}/${w.stages.length}`, x + c.w / 2, y + 186, 12, PALETTE.text, 'center');
        const boss = g.save.bossDefeated(w.id);
        hud.text(ctx, boss ? 'BOSS ✓ DEFEATED' : 'BOSS  —', x + c.w / 2, y + 206, 12, boss ? NEON.cyan : NEON.muted, 'center');
        const best = w.stages.reduce((sum, s) => sum + ((g.save.stageResult(s.id) || {}).best || 0), 0);
        hud.text(ctx, `BEST ${best}`, x + c.w / 2, y + 226, 12, NEON.muted, 'center');
      } else {
        ctx.fillStyle = 'rgba(7, 8, 26, 0.62)';
        ctx.fillRect(x + 6, y + 6, c.w - 12, c.h - 12);
        // padlock
        const lx = x + c.w / 2 - 15, ly = y + 40;
        ctx.fillStyle = NEON.gold;
        ctx.fillRect(lx + 6, ly - 15, 18, 6);
        ctx.fillRect(lx + 3, ly - 12, 6, 15);
        ctx.fillRect(lx + 21, ly - 12, 6, 15);
        ctx.fillRect(lx, ly, 30, 24);
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(lx + 12, ly + 6, 6, 12);
        hud.text(ctx, 'LOCKED', x + c.w / 2, y + 186, 14, NEON.red, 'center');
        hud.text(ctx, 'COMING SOON', x + c.w / 2, y + 208, 12, NEON.muted, 'center');
      }
    });
    if (this.stageMenu) {
      ctx.fillStyle = 'rgba(7, 8, 26, 0.7)';
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
      hud.panel(ctx, CONFIG.width / 2 - 270, 170, 540, 260);
      hud.text(ctx, `WORLD ${WORLDS[this.index].id} · ${WORLDS[this.index].name}`, CONFIG.width / 2, 196, 20, NEON.gold, 'center');
      this.stageMenu.draw(ctx);
      drawHint(g, ctx, 'ENTER PLAY   ESC BACK   EACH STAGE STARTS A NEW RUN WITH 3 LIVES');
    } else {
      const back = { x: CONFIG.width / 2 - 90, y: 400, w: 180, h: 40 };
      hud.panel(ctx, back.x, back.y, back.w, back.h);
      hud.text(ctx, 'BACK', back.x + back.w / 2, back.y + 12, 16, PALETTE.text, 'center');
      drawHint(g, ctx, '← → CHOOSE A WORLD   ENTER OPEN   ESC BACK');
    }
  }
}


/* ---------------------------------------------------------------------
 * HOW TO PLAY
 * ------------------------------------------------------------------- */
class HowToScreen {
  constructor(game, backFactory, page = 0, overlay = false) {
    this.game = game;
    this.back = backFactory;
    this.page = page;
    this.overlay = overlay;
    this.music = overlay ? null : 'menu';
    this.pages = ['CONTROLS', 'KATANA', 'ENEMIES', 'TREASURE', 'TIPS'];
  }

  update(dt) {
    const g = this.game, inp = g.input, ptr = g.pointer;
    if (!this.overlay) g.menuScene.update(dt);
    const turn = (d) => { this.page = Util.mod(this.page + d, this.pages.length); g.sound.play('menuMove'); };
    if (inp.consume('left')) turn(-1);
    if (inp.consume('right') || inp.consume('confirm')) turn(1);
    if (ptr.clicked) {
      ptr.consumeClick();
      if (ptr.y > 470 && ptr.x < 240) { this.leave(); return; }
      turn(ptr.x < CONFIG.width / 2 ? -1 : 1);
    }
    if (inp.consume('back')) this.leave();
  }

  leave() {
    this.game.sound.play('menuBack');
    this.game.openScreen(this.back(), !this.overlay);
  }

  draw(ctx) {
    const g = this.game, hud = g.hud;
    if (this.overlay) { g.renderWorld(1); ctx.fillStyle = 'rgba(7, 8, 26, 0.75)'; ctx.fillRect(0, 0, CONFIG.width, CONFIG.height); } else g.menuScene.draw(ctx, 0.65);
    drawScreenTitle(g, ctx, 'HOW TO PLAY', 22);
    hud.panel(ctx, 60, 82, 840, 384);
    hud.text(ctx, `${this.page + 1}/${this.pages.length}  ${this.pages[this.page]}`, CONFIG.width / 2, 98, 20, PALETTE.accent, 'center');
    const L = (str, y, color = PALETTE.text, x = 96, size = 15) => hud.text(ctx, str, x, y, size, color);
    if (this.page === 0) {
      const rows = [
        ['MOVE', '← →  or  A D'], ['JUMP', '↑, W, SPACE, Z or K  (hold = higher)'], ['SLASH', 'J or X  (tap)'],
        ['CHARGE SLASH', 'hold J or X, then let go'],
        ['PAUSE', 'ESC or P'], ['SOUND ON/OFF', 'M'], ['MENUS', 'ARROWS + ENTER, or the mouse'],
      ];
      rows.forEach(([a, b], i) => { L(a, 138 + i * 31, PALETTE.accent); L(b, 138 + i * 31, PALETTE.text, 330); });
    } else if (this.page === 1) {
      hud.weaponIcon(ctx, 'normal', 96, 132, 1);
      L('KATANA - Clanker\'s sword, always ready', 138, NEON.cyan, 150, 18);
      L('Tap SLASH for a quick cut in front of you.', 168, PALETTE.text, 150, 14);
      L('Jump and slash to reach yokai up high.', 192, PALETTE.text, 150, 14);
      L('CHARGE: hold SLASH and Clanker glows', 242, NEON.gold, 96, 18);
      L('CYAN (about half a second): a long charge slash, 2 damage.', 272, NEON.cyan, 96, 14);
      L('GOLD (about 1.25 s): a SPIN SLASH all round you, 4 damage.', 296, NEON.gold, 96, 14);
      L('Crates break in 2 hits, vending machines in 4 (charge = more hits).', 326, PALETTE.text, 96, 14);
      L('The blade also cuts thrown flames, raindrops and cans out of the air.', 352, NEON.muted, 96, 13);
      ctx.drawImage(g.sprites.fireOrb, 100, 380);
      L('FIRE ORB: the katana catches fire, every swing flings a flame wave.', 384, '#ffa63a', 150, 13);
      L('ICE ORB (needs the fire katana): waves freeze yokai - hit them to shatter!', 406, '#7fd6ff', 150, 13);
      L('A hit takes away one power (ice > fire > none) instead of a heart.', 428, PALETTE.text, 150, 13);
    } else if (this.page === 2) {
      const sp = g.sprites.enemies;
      const icon = (img, y) => drawBigClanker(ctx, g, img, 126, y, 1, 0.75);
      icon(sp.slime.idle[Math.floor(g.time * 6) % 5], 164);
      icon(sp.karakasa.float[Math.floor(g.time * 6) % 4], 218);
      icon(sp.kitsune.idle[Math.floor(g.time * 6) % 4], 276);
      icon(sp.kamikaze.move[Math.floor(g.time * 8) % 4], 340);
      L('FOREST SLIME - oozes about, leaps at you   1 HIT', 144, PALETTE.text, 170);
      L('KARAKASA - floats, rains drops from above  2 HITS', 196, PALETTE.text, 170);
      L('KITSUNE - floats, throws spirit flames     2 HITS', 250, PALETTE.text, 170);
      L('KAMIKAZE - dashes in with a blade slash    3 HITS', 316, PALETTE.text, 170);
      L('Slash yokai to defeat them. Touching them hurts!', 372, PALETTE.accent, 96, 15);
      L('A yellow ! means an attack is coming - get ready to jump.', 400, PALETTE.text, 96, 14);
      L('Jump on a yokai\'s head to squash it! Watch for falling tiles.', 426, PALETTE.text, 96, 14);
    } else if (this.page === 3) {
      ctx.drawImage(g.sprites.koban, 96, 290);
      ctx.drawImage(g.sprites.yen50, 146, 290);
      ctx.drawImage(g.sprites.omamori, 200, 316);
      ctx.drawImage(g.sprites.tsuru, 246, 330);
      L('5 YEN 100   50 YEN (rarer) 500', 300, NEON.gold, 300, 14);
      L('OMAMORI  charms in secrets  1500', 324, NEON.red, 300, 14);
      L('TSURU  cranes in hard spots 2000', 348, '#ffd6e2', 300, 14);
      L('COMBO: chain coins and defeats quickly:  5 = ×2   10 = ×3   20 = ×4', 392, PALETTE.text, 96, 13);
      L('EXTRA LIFE every 10,000 points', 420, NEON.cyan, 96, 13);
    } else {
      const tips = [
        'You have 3 hearts and 3 lives. Each hit costs a heart.',
        'Falling into a canal costs a heart and puts you back on',
        '  safe ground nearby. Lose all hearts and you lose a life.',
        'Paper lanterns on posts are checkpoints. Lives restart there.',
        'Walk behind hedges, trees and billboards to find secrets.',
        'Hold SLASH while you walk: a spin slash is ready for the next yokai.',
        'VENDO-TRON: its head and open mouth take double damage.',
        'BOSSES: fire uses heat. Blade hits refill it faster.',
        'BAMBOO SPIRIT: too much fire and he hides in leaves. Use the blade!',
        'HARBOR: awnings and nets bounce you high. Buoys sink!',
      ];
      tips.forEach((tip, i) => L(tip, 138 + i * 31, i % 2 ? PALETTE.text : NEON.text, 96, 15));
    }
    hud.panel(ctx, 66, 480, 150, 40);
    hud.text(ctx, 'BACK', 141, 492, 16, PALETTE.text, 'center');
    drawHint(g, ctx, '← → TURN PAGE   ESC BACK');
  }
}


/* ---------------------------------------------------------------------
 * OPTIONS
 * ------------------------------------------------------------------- */
class OptionsScreen {
  constructor(game, backFactory, overlay = false) {
    this.game = game;
    this.back = backFactory;
    this.overlay = overlay;
    this.music = overlay ? null : 'menu';
    this.index = 0;
    this.confirm = null;
    this.message = null;
    this.rows = [
      { id: 'music', label: 'MUSIC VOLUME', type: 'slider' },
      { id: 'sfx', label: 'SOUND FX VOLUME', type: 'slider' },
      { id: 'muted', label: 'MUTE ALL', type: 'toggle' },
      { id: 'fullscreen', label: 'FULLSCREEN', type: 'toggle' },
      { id: 'retro', label: 'SNES TV FILTER', type: 'toggle' },
      { id: 'controls', label: 'CONTROLS', type: 'button' },
      { id: 'reset', label: 'RESET PROGRESS', type: 'button', disabled: overlay },
      { id: 'back', label: 'BACK', type: 'button' },
    ];
    this.rects = this.rows.map((_, i) => ({ x: 170, y: 100 + i * 47, w: 620, h: 41 }));
  }

  value(id) {
    const s = this.game.settings;
    if (id === 'fullscreen') return !!document.fullscreenElement;
    return s[id];
  }

  setSetting(id, v) {
    const s = this.game.settings;
    s[id] = typeof v === 'number' ? Math.round(Util.clamp(v, 0, 1) * 10) / 10 : v;
    s.persist();
    this.game.sound.applyVolumes();
    if (id === 'sfx') this.game.sound.play('koban');
  }

  toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
      else this.message = 'FULLSCREEN NOT AVAILABLE HERE';
    } catch (e) { this.message = 'FULLSCREEN NOT AVAILABLE HERE'; }
  }

  activate(row, dir = 0) {
    const g = this.game;
    if (row.disabled) { g.sound.play('denied'); return; }
    if (row.type === 'slider') { this.setSetting(row.id, this.value(row.id) + (dir || 0.1)); return; }
    g.sound.play('menuSelect');
    if (row.id === 'muted') { g.sound.toggleMute(); }
    else if (row.id === 'fullscreen') this.toggleFullscreen();
    else if (row.id === 'retro') { this.setSetting('retro', !this.value('retro')); g.applyRetroStyle(); }
    else if (row.id === 'controls') g.openScreen(new HowToScreen(g, () => new OptionsScreen(g, this.back, this.overlay), 0, this.overlay), !this.overlay);
    else if (row.id === 'reset') this.confirm = new ButtonList(g, [
      { label: 'NO', action: () => { this.confirm = null; } },
      { label: 'YES, ERASE', action: () => {
        g.save.reset();
        g.scores.reset();
        this.confirm = null;
        this.message = 'PROGRESS AND HIGH SCORES ERASED';
      } },
    ], { x: CONFIG.width / 2 - 205, y: 310, w: 200, h: 44, gap: 10, row: true });
    else if (row.id === 'back') this.leave();
  }

  leave() {
    this.game.sound.play('menuBack');
    this.game.openScreen(this.back(), !this.overlay);
  }

  update(dt) {
    const g = this.game, inp = g.input, ptr = g.pointer;
    if (!this.overlay) g.menuScene.update(dt);
    if (this.confirm) {
      if (inp.consume('back')) { this.confirm = null; g.sound.play('menuBack'); return; }
      this.confirm.update();
      return;
    }
    const move = (d) => {
      do { this.index = Util.mod(this.index + d, this.rows.length); } while (this.rows[this.index].disabled);
      g.sound.play('menuMove');
    };
    if (inp.consume('up')) move(-1);
    if (inp.consume('down')) move(1);
    const row = this.rows[this.index];
    if (inp.consume('left')) { if (row.type === 'slider') this.activate(row, -0.1); else if (row.type === 'toggle') this.activate(row); }
    if (inp.consume('right')) { if (row.type === 'slider') this.activate(row, 0.1); else if (row.type === 'toggle') this.activate(row); }
    if (inp.consume('confirm')) this.activate(row);
    if (inp.consume('back')) { this.leave(); return; }
    if (ptr.moved) this.rects.forEach((r, i) => { if (ptr.in(r) && !this.rows[i].disabled) this.index = i; });
    if (ptr.clicked) {
      const i = this.rects.findIndex((r) => ptr.in(r));
      if (i >= 0) {
        ptr.consumeClick();
        this.index = i;
        const rw = this.rows[i];
        if (rw.type === 'slider') {
          const bar = this.sliderRect(this.rects[i]);
          if (ptr.x >= bar.x - 10) this.setSetting(rw.id, (ptr.x - bar.x) / bar.w);
        } else this.activate(rw);
      }
    }
  }

  sliderRect(r) { return { x: r.x + 330, y: r.y + 16, w: 220, h: 12 }; }

  draw(ctx) {
    const g = this.game, hud = g.hud, t = g.time;
    if (this.overlay) { g.renderWorld(1); ctx.fillStyle = 'rgba(7, 8, 26, 0.75)'; ctx.fillRect(0, 0, CONFIG.width, CONFIG.height); } else g.menuScene.draw(ctx, 0.6);
    drawScreenTitle(g, ctx, 'OPTIONS', 30);
    this.rows.forEach((row, i) => {
      const r = this.rects[i], on = i === this.index && !this.confirm;
      ctx.fillStyle = on ? 'rgba(255, 200, 87, 0.25)' : 'rgba(17, 21, 46, 0.7)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      if (on) { ctx.strokeStyle = NEON.gold; ctx.lineWidth = 3; ctx.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3); }
      hud.text(ctx, row.label, r.x + 24, r.y + 13, 17, row.disabled ? NEON.line : on ? NEON.gold : PALETTE.text);
      if (row.type === 'slider') {
        const b = this.sliderRect(r), v = this.value(row.id);
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);
        ctx.fillStyle = NEON.purple;
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = g.settings.muted ? NEON.muted : NEON.gold;
        ctx.fillRect(b.x, b.y, Math.round(b.w * v), b.h);
        ctx.fillStyle = NEON.text;
        ctx.fillRect(b.x + Math.round(b.w * v) - 3, b.y - 6, 6, b.h + 12);
        hud.text(ctx, `${Math.round(v * 100)}%`, r.x + r.w - 24, r.y + 13, 16, PALETTE.text, 'right');
      } else if (row.type === 'toggle') {
        const v = this.value(row.id);
        hud.text(ctx, v ? 'ON' : 'OFF', r.x + r.w - 24, r.y + 13, 17, v ? NEON.cyan : NEON.red, 'right');
      } else if (row.id !== 'back') {
        hud.text(ctx, '▶', r.x + r.w - 24, r.y + 13, 17, on ? NEON.gold : NEON.muted, 'right');
      }
    });
    if (this.message) hud.text(ctx, this.message, CONFIG.width / 2, 470, 15, NEON.cyan, 'center');
    if (this.confirm) {
      ctx.fillStyle = 'rgba(7, 8, 26, 0.75)';
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
      hud.panel(ctx, CONFIG.width / 2 - 260, 190, 520, 190);
      hud.text(ctx, 'ERASE ALL PROGRESS', CONFIG.width / 2, 214, 22, NEON.red, 'center');
      hud.text(ctx, 'AND HIGH SCORES?', CONFIG.width / 2, 244, 22, NEON.red, 'center');
      hud.text(ctx, 'This cannot be undone.', CONFIG.width / 2, 278, 14, PALETTE.text, 'center');
      this.confirm.draw(ctx);
    }
    drawHint(g, ctx, Math.floor(t) % 2 === 0 || true ? '↑ ↓ CHOOSE   ← → ADJUST   ENTER SELECT   ESC BACK' : '');
  }
}


/* ---------------------------------------------------------------------
 * HIGH SCORES
 * ------------------------------------------------------------------- */
class ScoresScreen {
  constructor(game, highlight = -1, backFactory = null) {
    this.game = game;
    this.music = 'menu';
    this.highlight = highlight;
    this.back = backFactory || (() => new TitleScreen(game));
  }

  update(dt) {
    const g = this.game;
    g.menuScene.update(dt);
    if (g.input.consume('back') || g.input.consume('confirm') || g.pointer.consumeClick()) {
      g.sound.play('menuBack');
      g.openScreen(this.back());
    }
  }

  draw(ctx) {
    const g = this.game, hud = g.hud, d = g.save.data, t = g.time;
    g.menuScene.draw(ctx, 0.65);
    drawScreenTitle(g, ctx, 'HIGH SCORES', 18);
    const records = [
      ['HIGHEST SCORE', String(g.scores.top)],
      ['BEST CLEAR TIME', d.bestTime ? Util.formatTime(d.bestTime) : '--:--'],
      ['TOTAL YEN COINS', String(d.totals.koban)],
      ['TOTAL ENEMIES', String(d.totals.enemies)],
      ['WORLDS COMPLETED', `${g.save.worldsCompleted()} / ${WORLDS.length}`],
    ];
    records.forEach(([label, value], i) => {
      const x = 30 + i * 182;
      hud.panel(ctx, x, 76, 172, 62);
      hud.text(ctx, label, x + 86, 88, 11, PALETTE.accent, 'center');
      hud.text(ctx, value, x + 86, 106, 20, PALETTE.text, 'center');
    });
    hud.panel(ctx, 30, 148, 900, 346);
    const cols = [[60, '#', 'left'], [110, 'NAME', 'left'], [330, 'SCORE', 'right'], [450, 'TIME', 'right'], [600, 'COINS', 'right'], [740, 'ENEMIES', 'right'], [880, 'WORLDS', 'right']];
    cols.forEach(([x, label, align]) => hud.text(ctx, label, x, 162, 13, PALETTE.accent, align));
    if (!g.scores.list.length) hud.text(ctx, 'NO SCORES YET — PLAY A GAME!', CONFIG.width / 2, 300, 18, PALETTE.text, 'center');
    g.scores.list.forEach((e, i) => {
      const y = 190 + i * 29;
      const hl = i === this.highlight;
      if (hl) { ctx.fillStyle = Math.floor(t * 4) % 2 ? 'rgba(255,200,87,0.35)' : 'rgba(255,200,87,0.2)'; ctx.fillRect(40, y - 4, 880, 26); }
      const color = i === 0 ? NEON.gold : hl ? NEON.text : PALETTE.text;
      const vals = [String(i + 1), e.name, String(e.score), e.time ? Util.formatTime(e.time) : '--:--', String(e.koban || 0), String(e.enemies || 0), String(e.worlds || 0)];
      cols.forEach(([x, , align], k) => hud.text(ctx, vals[k], x, y, 15, color, align));
    });
    drawHint(g, ctx, 'ENTER / ESC / CLICK TO GO BACK');
  }
}


/* ---------------------------------------------------------------------
 * PAUSE (drawn over the frozen game)
 * ------------------------------------------------------------------- */
class PauseScreen {
  constructor(game) {
    this.game = game;
    this.overlay = true;
    this.music = null;

    this.buttons = new ButtonList(game, [
      { label: 'RESUME', action: () => this.resume() },
      { label: 'RESTART STAGE', action: () => game.restartStage() },
      { label: 'OPTIONS', action: () => game.openScreen(new OptionsScreen(game, () => new PauseScreen(game), true), false) },
      { label: 'HOW TO PLAY', action: () => game.openScreen(new HowToScreen(game, () => new PauseScreen(game), 0, true), false) },
      { label: 'QUIT TO MENU', action: () => game.goToTitle(true) },
    ], { x: CONFIG.width / 2 - 150, y: 190, w: 300, h: 42, gap: 10 });
  }

  resume() {
    const g = this.game;
    g.closeScreen();
    g.input.clear();
  }

  update() {
    const g = this.game;
    if (g.input.consume('pause')) { g.sound.play('pause'); this.resume(); return; }
    this.buttons.update();
  }

  draw(ctx) {
    ctx.fillStyle = 'rgba(7, 8, 26, 0.6)';
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    outlinedText(ctx, 'PAUSED', CONFIG.width / 2, 110, 52, NEON.gold);
    this.buttons.draw(ctx);
    drawHint(this.game, ctx, 'ESC RESUME   ↑ ↓ CHOOSE   ENTER SELECT');
  }
}


/* ---------------------------------------------------------------------
 * GAME OVER
 * ------------------------------------------------------------------- */
class GameOverScreen {
  constructor(game, summary) {
    this.game = game;
    this.summary = summary;
    this.music = null;           // the game-over jingle is already playing
    this.t = 0;
    this.rank = -1;
    this.entry = game.scores.qualifies(summary.score) ? new InitialsEntry(game, (name) => this.submit(name)) : null;
    this.makeButtons();
    game.particles.clear();
  }

  submit(name) {
    const s = this.summary;
    this.rank = this.game.scores.add({ name, score: s.score, time: s.time, koban: s.koban, omamori: s.omamori, tsuru: s.tsuru, enemies: s.enemies, worlds: s.worlds, date: Date.now() });
    this.entry = null;
  }

  makeButtons() {
    const g = this.game;
    this.buttons = new ButtonList(g, [
      { label: 'RETRY', action: () => g.startRun(g.stageId) },
      { label: 'MAIN MENU', action: () => g.goToTitle(true) },
    ], { x: CONFIG.width / 2 - 255, y: 452, w: 250, h: 44, gap: 10, row: true });
  }

  update(dt) {
    this.t += dt;
    if (Math.random() < dt * 8) {                 // falling broken bolts
      this.game.particles.emit({ x: Math.random() * CONFIG.width, y: -10, vx: (Math.random() - 0.5) * 30, vy: 80 + Math.random() * 80, gravity: 60, drag: 0, life: 6, size: 6, shrink: false, color: Math.random() < 0.5 ? NEON.line : NEON.line, front: false });
    }
    if (this.t < 1.2) return;
    if (this.entry) this.entry.update(CONFIG.width / 2 - 40, 330);
    else this.buttons.update();
  }

  draw(ctx) {
    const g = this.game, hud = g.hud, t = this.t, s = this.summary;
    const bands = [NEON.ink, NEON.navy, NEON.navy, NEON.purple];
    bands.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, i * 135, CONFIG.width, 135); });
    g.particles.draw(ctx, 0, 0, false);
    // Clanker slumped, visor flickering
    const frame = g.sprites.player[Math.floor(t * 3) % 5 === 0 ? 'hurt' : 'defeat'][0];
    drawBigClanker(ctx, g, frame, 150, 470, 1, 1.5);
    const word = 'GAME OVER';
    [...word].forEach((ch, i) => {
      const drop = Util.easeOut(Util.clamp((t - i * 0.07) / 0.45, 0, 1));
      outlinedText(ctx, ch, CONFIG.width / 2 - 230 + i * 58, Util.lerp(-100, 40, drop), 72, NEON.red);
    });
    if (t < 0.8) return;
    const rows = [['FINAL SCORE', String(s.score)], ['YEN COINS', String(s.koban)], ['OMAMORI · TSURU', `${s.omamori} · ${s.tsuru}`], ['ENEMIES', String(s.enemies)]];
    hud.panel(ctx, CONFIG.width / 2 - 200, 140, 400, 150);
    rows.forEach(([a, b], i) => {
      hud.text(ctx, a, CONFIG.width / 2 - 170, 158 + i * 30, 17, PALETTE.text);
      hud.text(ctx, b, CONFIG.width / 2 + 170, 158 + i * 30, 17, NEON.gold, 'right');
    });
    if (this.entry) {
      hud.text(ctx, 'NEW HIGH SCORE! ENTER YOUR NAME', CONFIG.width / 2, 300, 17, Math.floor(t * 4) % 2 ? NEON.gold : NEON.text, 'center');
      if (t >= 1.2) this.entry.draw(ctx, CONFIG.width / 2 - 40, 360);
    } else {
      if (this.rank >= 0) hud.text(ctx, `HIGH SCORE RANK #${this.rank + 1}!`, CONFIG.width / 2, 320, 20, NEON.cyan, 'center');
      this.buttons.draw(ctx);
    }
  }
}


/* ---------------------------------------------------------------------
 * WORLD COMPLETE
 * ------------------------------------------------------------------- */
class WorldCompleteScreen {
  constructor(game, world) {
    this.game = game;
    this.world = world;
    this.music = null;           // the victory jingle is already playing
    this.t = 0;
    const r = game.run;
    const count = (k) => (LEVELS.tokyo[k] || []).length + (LEVELS.tokyoBoss[k] || []).length;
    this.rewards = [[`WORLD ${world} TROPHY`, NEON.gold]];
    if (r.startStage === '1-1' && r.koban >= count('koban')) this.rewards.push(['YEN COLLECTOR', NEON.gold]);
    if (r.startStage === '1-1' && r.omamori >= count('omamori')) this.rewards.push(['OMAMORI KEEPER', NEON.red]);
    if (r.startStage === '1-1' && r.tsuru >= count('tsuru')) this.rewards.push(['THOUSAND CRANES', '#ffd6e2']);
    if (r.secrets >= 3) this.rewards.push(['SECRET HUNTER', NEON.pink]);
    if (r.bossNoHit) this.rewards.push(['UNTOUCHABLE (BOSS)', NEON.cyan]);
    if (r.startStage === '1-1' && r.time < 200 && this.rewards.length < 6) this.rewards.push(['SPEED RUNNER', NEON.cyan]);
    this.buttons = new ButtonList(game, [{ label: 'CONTINUE', action: () => this.next() }],
      { x: CONFIG.width / 2 - 130, y: 470, w: 260, h: 44 });
    game.particles.clear();
  }

  next() {
    const g = this.game, nextId = nextStageId(g.stageId);
    const st = nextId ? findStage(nextId) : null;
    if (st && st.playable) g.startRun(nextId);
    else g.endRun('complete');
  }

  update(dt) {
    this.t += dt;
    this.game.menuScene.update(dt);
    fireworks(this.game, 1.6, dt);
    if (this.t > 1.5) this.buttons.update();
  }

  draw(ctx) {
    const g = this.game, hud = g.hud, t = this.t, r = g.run;
    g.menuScene.draw(ctx, 0.5);
    g.particles.draw(ctx, 0, 0, true);
    const k = Util.easeOut(Util.clamp(t / 0.6, 0, 1));
    ctx.save();
    ctx.translate(CONFIG.width / 2, 30);
    ctx.scale(k, k);
    outlinedText(ctx, `WORLD ${this.world} COMPLETE!`, 0, 0, 46, NEON.gold);
    ctx.restore();
    if (t < 0.5) return;
    hud.text(ctx, `BOSS DEFEATED: ${['VENDO-TRON', 'BAMBOO SPIRIT', 'MECHA KAPPA'][this.world - 1] || 'BOSS'}  ✓`, CONFIG.width / 2, 96, 18, NEON.cyan, 'center');
    hud.panel(ctx, 80, 130, 390, 220);
    hud.text(ctx, 'SCORE SUMMARY', 275, 146, 17, PALETTE.accent, 'center');
    const rows = [['SCORE', String(r.score)], ['YEN COINS', String(r.koban)], ['OMAMORI · TSURU', `${r.omamori} · ${r.tsuru}`], ['ENEMIES', String(r.enemies)], ['TIME', Util.formatTime(r.time)], ['BEST COMBO', String(r.bestCombo)]];
    rows.forEach(([a, b], i) => {
      hud.text(ctx, a, 104, 178 + i * 27, 16, PALETTE.text);
      hud.text(ctx, b, 446, 178 + i * 27, 16, NEON.gold, 'right');
    });
    hud.panel(ctx, 490, 130, 390, 220);
    hud.text(ctx, 'REWARDS EARNED', 685, 146, 17, PALETTE.accent, 'center');
    this.rewards.forEach(([name, color], i) => {
      if (t < 0.9 + i * 0.3) return;
      drawBadge(ctx, 520, 176 + i * 34, color);
      hud.text(ctx, name, 566, 182 + i * 34, 15, PALETTE.text);
    });
    hud.text(ctx, 'More worlds are on the way!', CONFIG.width / 2, 372, 15, NEON.muted, 'center');
    if (t > 1.5) this.buttons.draw(ctx);
  }
}


/* ---------------------------------------------------------------------
 * GAME COMPLETE
 * ------------------------------------------------------------------- */
class GameCompleteScreen {
  constructor(game, summary) {
    this.game = game;
    this.summary = summary;
    this.music = 'victory';
    this.t = 0;
    this.rank = -1;
    this.entry = game.scores.qualifies(summary.score) ? new InitialsEntry(game, (name) => this.submit(name)) : null;
    this.buttons = new ButtonList(game, [
      { label: 'PLAY AGAIN', action: () => game.startRun('1-1') },
      { label: 'MAIN MENU', action: () => game.goToTitle(true) },
    ], { x: CONFIG.width / 2 - 255, y: 470, w: 250, h: 44, gap: 10, row: true });
    game.particles.clear();
  }

  submit(name) {
    const s = this.summary;
    this.rank = this.game.scores.add({ name, score: s.score, time: s.time, koban: s.koban, omamori: s.omamori, tsuru: s.tsuru, enemies: s.enemies, worlds: s.worlds, date: Date.now() });
    this.entry = null;
  }

  update(dt) {
    this.t += dt;
    if (this.t > 5 && this.game.music.name !== 'menu') this.game.music.play('menu');
    fireworks(this.game, 2.5, dt);
    if (Math.random() < dt * 20) this.game.particles.confetti(Math.random() * CONFIG.width, -10);
    if (this.t < 1.2) return;
    if (this.entry) this.entry.update(CONFIG.width / 2 - 40, 362);
    else this.buttons.update();
  }

  draw(ctx) {
    const g = this.game, hud = g.hud, t = this.t, s = this.summary;
    const bands = [NEON.ink, '#2a1f5e', '#40287a', '#63358a', '#8a4290', '#b8567e'];
    bands.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, i * 90, CONFIG.width, 90); });
    for (let i = 0; i < 40; i++) {                            // twinkling stars
      if ((Math.floor(t * 3) + i) % 4 === 0) continue;
      ctx.fillStyle = NEON.text;
      ctx.fillRect(Math.floor(Util.hash(i, 1) * 320) * 3, Math.floor(Util.hash(i, 2) * 80) * 3, 3, 3);
    }
    g.particles.draw(ctx, 0, 0, true);
    // Clanker bounds across the screen in happy jumps
    const px = Util.mod(t * 220, CONFIG.width + 300) - 150, hop = Math.abs(Math.sin(t * 3));
    const pf = g.sprites.player;
    drawBigClanker(ctx, g, hop > 0.15 ? pf.jump[1] || pf.jump[0] : pf.land[0], px, 520 - hop * 160, 1, 1.5);
    [...'CONGRATULATIONS!'].forEach((ch, i) => {
      const y = 26 + Math.round(Math.sin(t * 4 + i * 0.5) * 2) * 3;
      outlinedText(ctx, ch, CONFIG.width / 2 - 7.5 * 50 + i * 50, y, 52, [NEON.gold, NEON.cyan, NEON.pink, NEON.cyan][(i + Math.floor(t * 4)) % 4]);
    });
    hud.text(ctx, 'CLANKER SAVED THE VILLAGE!', CONFIG.width / 2, 100, 18, PALETTE.text, 'center');
    if (t < 0.8) return;
    hud.panel(ctx, CONFIG.width / 2 - 230, 128, 460, 140);
    const rows = [['FINAL SCORE', String(s.score)], ['COINS · OMAMORI · TSURU', `${s.koban} · ${s.omamori} · ${s.tsuru}`], ['ENEMIES DEFEATED', String(s.enemies)], ['TIME', Util.formatTime(s.time)]];
    rows.forEach(([a, b], i) => {
      hud.text(ctx, a, CONFIG.width / 2 - 205, 146 + i * 29, 17, PALETTE.text);
      hud.text(ctx, b, CONFIG.width / 2 + 205, 146 + i * 29, 17, NEON.gold, 'right');
    });
    if (this.entry) {
      hud.text(ctx, 'NEW HIGH SCORE! ENTER YOUR NAME', CONFIG.width / 2, 286, 17, Math.floor(t * 4) % 2 ? NEON.gold : NEON.text, 'center');
      if (t >= 1.2) this.entry.draw(ctx, CONFIG.width / 2 - 40, 362);
    } else {
      if (this.rank >= 0) hud.text(ctx, `HIGH SCORE RANK #${this.rank + 1}!`, CONFIG.width / 2, 300, 20, NEON.cyan, 'center');
      hud.text(ctx, 'WORLDS 4-5 COMING SOON', CONFIG.width / 2, 400, 15, NEON.muted, 'center');
      this.buttons.draw(ctx);
    }
  }
}
