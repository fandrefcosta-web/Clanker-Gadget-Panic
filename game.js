'use strict';

/* =====================================================================
 *  CLANKER: GADGET PANIC!
 *  Stage 1: character, physics, collisions, animation, camera
 *  Stage 2: first full level, TOKYO NEIGHBORHOOD (World 1 - Stage 1)
 *  Stage 4: sound; later: Blaster with Charge Shot and special weapons won from bosses
 *  Final:   enemies, boss, score/lives/combo, music, menus and saves
 *           (see audio.js, enemies.js and screens.js)
 *
 *  Sections
 *     1. Config               9. Level (data, solids, baked art)
 *     2. Utilities           10. Particles + popups
 *     3. Input / controls    11. Level entities (movers, gears, birds,
 *     4. Art toolkit             checkpoints, secrets, goal, gadget pickups)
 *     5. Sprites: Clanker    12. Player
 *     6. Sprites: town,      13. Camera
 *        weapons             14. HUD
 *     7. Terrain styles      15. Sound (synthesised, no audio files)
 *     8. Background          16. Gadgets (inventory + the four abilities)
 *                            17. Game (states, loop, overlays)
 *
 *  All art is generated in code: small pixel grids built once at
 *  startup and upscaled 3x, so each frame is just image copies.
 * ===================================================================== */


/* ---------------------------------------------------------------------
 * 1. CONFIG — tune game feel here
 * ------------------------------------------------------------------- */
const CONFIG = {
  width: 960,
  height: 540,
  scale: 3,                 // 1 art pixel = 3 screen pixels
  tile: 48,                 // 16 art pixels * scale
  step: 1 / 120,            // fixed physics step (seconds)
  maxFrame: 0.25,           // ignore huge frame gaps (tab switches)
  physics: {
    gravity: 2300,          // px/s²
    fallMultiplier: 1.35,   // heavier on the way down = snappier jumps
    maxFall: 980,
    runSpeed: 280,
    groundAccel: 2400,
    airAccel: 1500,
    turnBoost: 1.8,         // extra accel when reversing direction
    groundFriction: 2800,
    airFriction: 500,
    jumpVelocity: 900,      // ~176 px max jump height (3 tiles + margin)
    jumpCut: 0.45,          // release early = shorter jump
    coyoteTime: 0.10,       // can still jump shortly after leaving a ledge
    jumpBuffer: 0.12,       // jump pressed shortly before landing still counts
  },
  camera: {
    smoothing: 8,
    lookAhead: 56,          // camera leads a little in the facing direction
    lookSpeed: 2.5,
    verticalAnchor: 0.55,
    marginX: 300,           // player always stays between these screen edges
  },
  weapons: {
    // KATANA: Clanker's only weapon. Tap ATTACK to slash; hold it to charge (CONFIG.charge) and let go.
    //   reach = how far in front the blade hits (px), life = how long the swing lasts (s)
    normal: { name: 'KATANA', cooldown: 0.26, damage: 1, reach: 74, life: 0.2, bossCap: 1 },
    charge1: { name: 'CHARGE SLASH', damage: 2, reach: 98, life: 0.24, bossCap: 2, smash: true },
    charge2: { name: 'SPIN SLASH', damage: 4, reach: 112, life: 0.36, bossCap: 3, smash: true, spin: true },
  },
  charge: { level1: 0.55, level2: 1.25 },      // seconds of holding ATTACK
  // FIRE ORB power-up (like a fire flower): the katana catches fire and every swing
  // sends a flame wave forward. range = how far the wave flies (px), max = waves on screen.
  fire: {
    normal: { range: 288, speed: 560, damage: 1, pierce: 0, size: 40, bossCap: 1 },
    charge1: { range: 384, speed: 600, damage: 2, pierce: 3, size: 52, bossCap: 2 },
    charge2: { range: 336, speed: 600, damage: 2, pierce: 3, size: 52, bossCap: 2 },   // spin: one wave each way
    max: 2,
    // HEAT (boss fights only): every wave burns heat; it refills slowly, and faster
    // when the plain blade lands on the boss. No heat, no wave (the slash still works).
    heat: { max: 100, cost: 25, chargeCost: 40, regen: 7, bladeBonus: 12 },
  },
  // ICE ORB (only once the katana is already on fire): ICE KATANA. Its waves fly like the
  // fire waves but freeze yokai for `freeze` seconds; a frozen yokai shatters at the next hit.
  ice: { freeze: 3 },
  weaknesses: { drone: 'fire' },                // paper umbrellas burn: flame waves do double damage
  weaponOrder: ['normal'],

  coinScale: 0.8, 
  // Things the katana can break: hits needed (a normal slash = 1, charge slash = 2, spin slash = 4)
  breakables: { crate: 2, vending: 4, barrel: 1 },          // size of the yen coins in the level (1 = the original size)
  world: {
    waterLine: 498,         // canal water surface (screen/world y)
    drownLine: 520,         // player's feet below this = fell in
  },
};

/* Neon Tokyo palette. Scenery is drawn dark; neon is reserved for light. */
const NEON = {
  navy: '#11152e', purple: '#25264b', cyan: '#12d9e8', pink: '#f02e91', red: '#ff633e', gold: '#ffc857',
  deep: '#0a0c1e', ink: '#07081a', edge: '#6b6fa8', text: '#e8e6f5', muted: '#8c8fb8', line: '#4a4c7a',
  cyanDim: '#0e8f9a', pinkDim: '#a01f62', redDim: '#b4452c', goldDim: '#a8843a',
  warm: '#ffe3a8', warmDim: '#c8963f', interior: '#3d2a44', screen: '#d8f6fa',
  sakura: '#c85a9a', sakuraDim: '#8a3a6e', sakuraLight: '#f7a8cf', grassEdge: '#3fa49a',
  farWarm: '#6a5a3a', farCyan: '#1a5a64', farPink: '#5a1f44',
};
const GLOW_COLORS = new Set(Object.values(NEON).map((c) => c.toLowerCase()).concat(['#ff8a66', '#9ff3fa', '#cfd2ff']));

const PALETTE = {
  outline: '#1b1233',
  grassLight: '#9be564', grass: '#4fbf3a', grassDark: '#2f8a2c',
  dirt: '#b8743c', dirtDark: '#8a522a', dirtLight: '#d6955a',
  brick: '#d9773a', brickLight: '#f4a35e', mortar: '#6b3518',
  crate: '#3fb5a8', crateLight: '#8fe3d6', crateDark: '#24756e',
  concrete: '#b3aec3', concreteLight: '#c9c4d6', concreteDark: '#7d7891',
  cloud: '#ffffff', cloudShade: '#cfe8ff',
  dust: '#f6ecd2',
  text: '#e8e6f5', accent: '#ffc857',
  night: '#07081a',
};


/* ---------------------------------------------------------------------
 * 2. UTILITIES
 * ------------------------------------------------------------------- */
const Util = {
  clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  approach(value, target, delta) {
    return value < target ? Math.min(value + delta, target) : Math.max(value - delta, target);
  },
  /** Positive modulo, for wrapping parallax layers and patterns. */
  mod: (n, m) => ((n % m) + m) % m,
  /** Snap to the 3px art-pixel grid. */
  snap: (v) => Math.round(v / CONFIG.scale) * CONFIG.scale,
  easeOut: (t) => 1 - (1 - t) ** 3,
  easeIn: (t) => t * t * t,
  /** Small deterministic random generator so the art is the same every run. */
  rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5;  s >>>= 0;
      return s / 4294967296;
    };
  },
  /** Deterministic noise in [0, 1) for a pair of integers. */
  hash(x, y = 0) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  },
  overlaps: (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y,
  formatTime(seconds) {
    const m = Math.floor(seconds / 60), s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  },
};


/* ---------------------------------------------------------------------
 * 3. INPUT — maps keys to actions; tracks held / just pressed
 * ------------------------------------------------------------------- */
class Input {
  constructor() {
    this.bindings = {
      left: ['ArrowLeft', 'KeyA'],
      right: ['ArrowRight', 'KeyD'],
      jump: ['ArrowUp', 'KeyW', 'Space', 'KeyZ', 'KeyK'],   // Up / W jump too
      confirm: ['Space', 'Enter'],
      shoot: ['KeyJ', 'KeyX'],
      weaponPrev: ['KeyQ'],
      weaponNext: ['KeyE', 'KeyC'],
      weapon1: ['Digit1', 'Numpad1'],
      weapon2: ['Digit2', 'Numpad2'],
      weapon3: ['Digit3', 'Numpad3'],
      weapon4: ['Digit4', 'Numpad4'],
      mute: ['KeyM'],
      debug: ['F3', 'Backquote'],
      up: ['ArrowUp', 'KeyW'],
      down: ['ArrowDown', 'KeyS'],
      back: ['Escape', 'Backspace'],
      pause: ['Escape', 'KeyP'],
    };
    this.boundCodes = new Set(Object.values(this.bindings).flat());
    this.down = new Set();
    this.pressed = new Set();
    this.virtual = new Set();       // buttons held on the touch overlay

    window.addEventListener('keydown', (e) => {
      if (this.boundCodes.has(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      if (this.boundCodes.has(e.code)) e.preventDefault();
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => this.clear());
  }

  held(action) { return this.bindings[action].some((c) => this.down.has(c) || this.virtual.has(c)); }
  /** Touch buttons report the key codes they stand for. */
  setVirtual(codes) {
    for (const c of codes) if (!this.virtual.has(c) && !this.down.has(c)) this.pressed.add(c);
    this.virtual = new Set(codes);
  }
  justPressed(action) { return this.bindings[action].some((c) => this.pressed.has(c)); }
  /** Like justPressed, but only fires once even if several physics steps run this frame. */
  consume(action) {
    const hit = this.justPressed(action);
    if (hit) this.bindings[action].forEach((c) => this.pressed.delete(c));
    return hit;
  }
  /** Horizontal axis: -1, 0 or 1. */
  axisX() { return (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0); }
  /** Called once per frame after the physics steps have consumed presses. */
  endFrame() { this.pressed.clear(); }
  clear() { this.down.clear(); this.pressed.clear(); this.virtual.clear(); }
}

/* ---------------------------------------------------------------------
 * PIXEL FONT — a 5x7 bitmap font drawn on the pixel grid. All on-screen
 * text uses it (lower-case is shown as capitals, arcade style).
 * ------------------------------------------------------------------- */
const FONT_DATA = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110', J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00010 00100 01000 11111', 3: '11111 00010 00100 00010 00001 10001 01110',
  4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000',
  8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
  ' ': '00000 00000 00000 00000 00000 00000 00000', '.': '00000 00000 00000 00000 00000 01100 01100',
  ',': '00000 00000 00000 00000 01100 00100 01000', ':': '00000 01100 01100 00000 01100 01100 00000',
  '!': '00100 00100 00100 00100 00100 00000 00100', '?': '01110 10001 00001 00010 00100 00000 00100',
  '-': '00000 00000 00000 11111 00000 00000 00000', '/': '00001 00010 00010 00100 01000 01000 10000',
  "'": '00100 00100 01000 00000 00000 00000 00000', '"': '01010 01010 00000 00000 00000 00000 00000',
  '(': '00010 00100 01000 01000 01000 00100 00010', ')': '01000 00100 00010 00010 00010 00100 01000',
  '+': '00000 00100 00100 11111 00100 00100 00000', '×': '00000 10001 01010 00100 01010 10001 00000',
  '·': '00000 00000 00000 01100 01100 00000 00000', '%': '11001 11010 00010 00100 01000 01011 10011',
  '#': '01010 11111 01010 01010 01010 11111 01010', '&': '01100 10010 10100 01000 10101 10010 01101',
  '=': '00000 00000 11111 00000 11111 00000 00000', '←': '00000 00100 01000 11111 01000 00100 00000',
  '→': '00000 00100 00010 11111 00010 00100 00000', '↑': '00100 01110 10101 00100 00100 00100 00000',
  '↓': '00000 00100 00100 00100 10101 01110 00100', '◀': '00010 00110 01110 11110 01110 00110 00010',
  '▶': '01000 01100 01110 01111 01110 01100 01000', '▲': '00000 00100 01110 11111 00000 00000 00000',
  '▼': '00000 11111 01110 00100 00000 00000 00000', '✓': '00000 00001 00010 10100 01000 00000 00000',
  // katakana for the goal sign: ゴール ("goal")
  'ゴ': '00101 11110 00010 00010 00010 11110 00000', 'ー': '00000 00000 00000 11111 00000 00000 00000',
  'ル': '01010 01010 01010 01010 01011 10110 10000',
};
const FONT = Object.fromEntries(Object.entries(FONT_DATA).map(([k, v]) => [k, v.split(' ').map((r) => [...r].map((b) => b === '1'))]));

const Font = {
  cache: new Map(),
  /** Pixel size for a nominal text size (keeps the old layouts' proportions). */
  scale(size) { return size >= 64 ? Math.round(size / 10.5) : size >= 36 ? Math.round(size / 10) : size >= 24 ? 3 : size >= 13 ? 2 : 1; },
  width(str, size) { const s = Font.scale(size); return String(str).length * 6 * s - s; },
  render(str, s, color) {
    const key = `${s}|${color}|${str}`;
    let img = Font.cache.get(key);
    if (img) return img;
    if (Font.cache.size > 800) Font.cache.clear();
    const [cv, ctx] = Art.canvas(Math.max(1, str.length * 6 * s - s), 7 * s);
    ctx.fillStyle = color;
    [...str].forEach((ch, i) => {
      const g = FONT[ch] || FONT[ch === '—' ? '-' : '?'];
      for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (g[r][c]) ctx.fillRect(i * 6 * s + c * s, r * s, s, s);
    });
    Font.cache.set(key, cv);
    return cv;
  },
  /** Draw text. align: left | center | right. shadow / outline: a dark colour or null. */
  draw(ctx, str, x, y, size, color, align = 'left', shadow = null, outline = null) {
    const text = String(str).toUpperCase();
    const s = Font.scale(size);
    const w = text.length * 6 * s - s;
    let px = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    px = Math.round(px);
    const py = Math.round(y);
    if (outline) {
      const o = Font.render(text, s, outline);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1], [2, 2]]) ctx.drawImage(o, px + dx * s, py + dy * s);
    } else if (shadow) {
      ctx.drawImage(Font.render(text, s, shadow), px + s, py + s);
    }
    ctx.drawImage(Font.render(text, s, color), px, py);
  },
};

/** Stand-in controllers used during cutscenes (intro, respawn, stage clear). */
const NO_CONTROLS = { axisX: () => 0, held: () => false, justPressed: () => false };
const AUTO_WALK = { axisX: () => 1, held: () => false, justPressed: () => false };


/* ---------------------------------------------------------------------
 * 4. ART TOOLKIT — build pixel sprites from strings or functions
 * ------------------------------------------------------------------- */
const Art = {
  canvas(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return [cv, ctx];
  },

  /** While true, scenery colours are pulled into the night palette (neon colours are kept). */
  night: false,
  gradeCache: new Map(),

  /** Map a daytime colour onto the navy-to-purple night ramp, keeping a hint of its hue. */
  grade(c) {
    if (!Art.night || !c || c[0] !== '#') return c;
    const key = c.toLowerCase();
    if (GLOW_COLORS.has(key)) return c;
    const hit = Art.gradeCache.get(key);
    if (hit) return hit;
    const n = parseInt(key.slice(1), 16);
    const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const ramp = [[10, 12, 30], [37, 38, 75], [78, 80, 132]];
    const t = Math.min(1, L) * 2, i = Math.min(1, Math.floor(t)), k = t - i;
    const base = ramp[i].map((v, j) => v + (ramp[i + 1][j] - v) * k);
    const grey = (r + g + b) / 3;
    const out = [r, g, b].map((v, j) => Math.round(Util.clamp(base[j] + (v - grey) * 0.2, 0, 255)));
    const res = `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    Art.gradeCache.set(key, res);
    return res;
  },

  /** Build scenery in night mode. */
  nightly(fn) {
    const prev = Art.night;
    Art.night = true;
    try { return fn(); } finally { Art.night = prev; }
  },

  /** A 1-art-pixel coloured outline around a sprite (for readability on dark scenes). */
  rim(img, color) {
    const [sil, sctx] = Art.canvas(img.width, img.height);
    sctx.drawImage(img, 0, 0);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = color;
    sctx.fillRect(0, 0, img.width, img.height);
    const S = CONFIG.scale;
    const [cv, ctx] = Art.canvas(img.width + 2 * S, img.height + 2 * S);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(sil, S + dx * S, S + dy * S);
    return cv;
  },

  /** Cached rim outline per sprite and colour. */
  rimCache: new Map(),
  rimOf(img, color) {
    let byColor = Art.rimCache.get(img);
    if (!byColor) { byColor = new Map(); Art.rimCache.set(img, byColor); }
    let r = byColor.get(color);
    if (!r) { r = Art.rim(img, color); byColor.set(color, r); }
    return r;
  },

  /** Crisp pixel glow: concentric rings of fading colour (drawn additively). */
  glowCache: new Map(),
  glow(color) {
    if (Art.glowCache.has(color)) return Art.glowCache.get(color);
    const n = parseInt(color.slice(1), 16);
    const rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
    const img = Art.upscale(Art.grid(24, 24, (x, y) => {
      const d = Math.hypot(x - 11.5, y - 11.5);
      const a = d < 4 ? 0.42 : d < 7 ? 0.26 : d < 9.5 ? 0.13 : d < 12 ? 0.05 : 0;
      return a ? `rgba(${rgb}, ${a})` : null;
    }));
    Art.glowCache.set(color, img);
    return img;
  },

  /** Draw a glow centred on a rectangle. */
  drawGlow(ctx, color, x, y, w, h, alpha = 1, pad = 36) {
    if (alpha <= 0) return;
    const prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(Art.glow(color), Math.round(x - pad), Math.round(y - pad), Math.round(w + 2 * pad), Math.round(h + 2 * pad));
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = prev;
  },

  /** Paint a list of colours (null = transparent) into a canvas. */
  paint(w, h, cells) {
    const [cv, ctx] = Art.canvas(w, h);
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i]) continue;
      ctx.fillStyle = Art.grade(cells[i]);
      ctx.fillRect(i % w, Math.floor(i / w), 1, 1);
    }
    return cv;
  },

  /** Rows of characters + palette → sprite. Each character is one pixel. */
  fromStrings(rows, palette) {
    const w = Math.max(...rows.map((r) => r.length));
    const cells = [];
    for (const row of rows) {
      for (let x = 0; x < w; x++) cells.push(palette[row[x]] || null);
    }
    return Art.paint(w, rows.length, cells);
  },

  /** fn(x, y) → colour or null. Optional 1px outline around the shape. */
  grid(w, h, fn, outline) {
    let cells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push(fn(x, y) || null);
    if (outline) {
      const src = cells;
      const filled = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[y * w + x];
      cells = src.map((c, i) => {
        if (c) return c;
        const x = i % w, y = Math.floor(i / w);
        return (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) ? outline : null;
      });
    }
    return Art.paint(w, h, cells);
  },

  /** Like grid, but leaves a 1px border so the outline never gets clipped. */
  outlined(w, h, fn, outline = PALETTE.outline) {
    return Art.grid(w + 2, h + 2, (x, y) => fn(x - 1, y - 1), outline);
  },

  /** Nearest-neighbour upscale so sprites can be drawn 1:1 each frame. */
  upscale(src, s = CONFIG.scale) {
    const [cv, ctx] = Art.canvas(src.width * s, src.height * s);
    ctx.drawImage(src, 0, 0, cv.width, cv.height);
    return cv;
  },

  /**
   * Paint a screen-space rectangle directly at art-pixel resolution.
   * fn(ax, ay, aw, ah, gx) → colour; gx is the world art column, so
   * patterns line up seamlessly across neighbouring rectangles.
   */
  fill(ctx, x, y, w, h, fn) {
    const S = CONFIG.scale;
    const aw = Math.round(w / S), ah = Math.round(h / S), gx0 = Math.round(x / S);
    for (let ay = 0; ay < ah; ay++) {
      let start = 0;
      let cur = fn(0, ay, aw, ah, gx0);
      for (let ax = 1; ax <= aw; ax++) {
        const c = ax < aw ? fn(ax, ay, aw, ah, gx0 + ax) : undefined;
        if (c === cur) continue;
        if (cur) { ctx.fillStyle = Art.grade(cur); ctx.fillRect(x + start * S, y + ay * S, (ax - start) * S, S); }
        start = ax;
        cur = c;
      }
    }
  },

  /** True if (x, y) lies inside any circle [cx, cy, r]. */
  inCircles(x, y, circles) {
    return circles.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);
  },
};



/* ---------------------------------------------------------------------
 * 4b. 16-BIT ART — sprite sheets from assets16.js (drawn at 2x)
 * ------------------------------------------------------------------- */
/** Scale an art-resolution image up 2x with hard pixels (cached). Used by the World 2 art. */
function up2(img) {
  if (!img) return img;
  if (!up2.cache) up2.cache = new Map();
  if (up2.cache.has(img)) return up2.cache.get(img);
  const [cv, c] = Art.canvas(img.width * 2, img.height * 2);
  c.imageSmoothingEnabled = false;
  c.drawImage(img, 0, 0, cv.width, cv.height);
  up2.cache.set(img, cv);
  return cv;
}

const A16 = {
  S: 2,                 // 1 art pixel = 2x2 screen pixels
  img: {},
  cache: new Map(),

  /** Decode every embedded sheet. Resolves when all are ready. */
  load() {
    const names = Object.keys(ASSETS16.images);
    return Promise.all(names.map((n) => new Promise((resolve) => {
      const im = new Image();
      im.onload = () => { A16.img[n] = im; resolve(); };
      im.onerror = () => { console.warn(`16-bit sheet "${n}" failed to load`); resolve(); };
      im.src = ASSETS16.images[n];
    })));
  },

  /** A region of a sheet as a 2x canvas (cached). pad = [left, top, right, bottom] in art px. */
  cut(sheet, x, y, w, h, pad = [0, 0, 0, 0]) {
    const key = `${sheet}|${x}|${y}|${w}|${h}|${pad}`;
    let cv = A16.cache.get(key);
    if (cv) return cv;
    const S = A16.S;
    let ctx;
    [cv, ctx] = Art.canvas((w + pad[0] + pad[2]) * S, (h + pad[1] + pad[3]) * S);
    ctx.drawImage(A16.img[sheet], x, y, w, h, pad[0] * S, pad[1] * S, w * S, h * S);
    A16.cache.set(key, cv);
    return cv;
  },

  prop(name) {
    const r = ASSETS16.meta.props.sprites[name];
    if (!r) throw new Error(`missing 16-bit prop ${name}`);
    return A16.cut('props', ...r);
  },

  tile(name) {
    const r = ASSETS16.meta.tiles.tiles[name];
    if (!r) throw new Error(`missing 16-bit tile ${name}`);
    return A16.cut('tiles', ...r);
  },

  /** Item / effect cell (24x24), optionally trimmed to its visible pixels. */
  fx(row, f = 0) {
    const m = ASSETS16.meta.items_fx;
    return A16.cut('items_fx', f * 24, m.rows[row].y, 24, 24);
  },

  /**
   * Character frames, re-centred so the feet anchor sits at the bottom-centre of
   * each canvas (the engine draws sprites from their bottom-centre and mirrors them).
   */
  frames(sheet, anim) {
    const m = ASSETS16.meta[sheet];
    const [cw, ch] = m.cell, [ax, ay] = m.anchorFeet;
    const a = m.animations[anim];
    if (!a) throw new Error(`missing animation ${sheet}.${anim}`);
    const half = Math.max(ax, cw - ax);
    const out = [];
    for (let i = 0; i < a.frames; i++) {
      out.push(A16.cut(sheet, i * cw, a.row * ch, cw, ay + 1, [half - ax, 0, half - (cw - ax), 0]));
    }
    return out;
  },

  /** A cut-out from the concept print, at its own size (1:1 on screen). */
  pr(name) {
    const key = `pr|${name}`;
    let cv = A16.cache.get(key);
    if (cv) return cv;
    const im = A16.img[`p_${name}`];
    if (!im) throw new Error(`missing print art ${name}`);
    let ctx;
    [cv, ctx] = Art.canvas(im.width, im.height);
    ctx.drawImage(im, 0, 0);
    A16.cache.set(key, cv);
    return cv;
  },

  /** A print character pose padded so its feet sit at the bottom-centre (the engine mirrors around it). */
  prFeet(name) {
    const key = `prf|${name}`;
    let cv = A16.cache.get(key);
    if (cv) return cv;
    const im = A16.img[`p_${name}`], ax = ASSETS16.meta.print[name][2];
    const half = Math.max(ax, im.width - ax);
    let ctx;
    [cv, ctx] = Art.canvas(half * 2, im.height);
    ctx.drawImage(im, half - ax, 0);
    A16.cache.set(key, cv);
    return cv;
  },

  /** A print image smoothly resized (for the big backdrop). */
  prScaled(name, w, h) {
    const key = `prs|${name}|${w}|${h}`;
    let cv = A16.cache.get(key);
    if (cv) return cv;
    let ctx;
    [cv, ctx] = Art.canvas(w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(A16.img[`p_${name}`], 0, 0, w, h);
    A16.cache.set(key, cv);
    return cv;
  },

  /** A background layer at 2x. */
  layer(name) { const im = A16.img[name]; return A16.cut(name, 0, 0, im.width, im.height); },

  /** Repeat a tile image across a rectangle (clipped), aligned to world x so seams line up. */
  tileRect(ctx, img, x, y, w, h, alignX = 0) {
    if (w <= 0 || h <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const x0 = x - Util.mod(x - alignX, img.width);
    for (let ty = y; ty < y + h; ty += img.height) {
      for (let tx = x0; tx < x + w; tx += img.width) ctx.drawImage(img, tx, ty);
    }
    ctx.restore();
  },
};

/* ---------------------------------------------------------------------
 * 5. SPRITES — Clanker, the player (16 x 20 art pixels, facing right)
 * ------------------------------------------------------------------- */
/* CLANKER — original samurai-helmet arcade robot. 20x20 art pixels (60x60 in game). */
const CLANKER_ART = {
  palette: {
    k: '#141a3a', // outline (deep midnight)
    n: '#1f2a5c', // helmet navy
    N: '#34468c', // helmet navy highlight
    m: '#3d6fd1', // metallic blue
    M: '#86b2f5', // metallic highlight
    s: '#2a4a99', // metallic shadow
    c: '#f4ead2', // warm cream
    C: '#d3c39f', // cream shade
    v: '#0d1230', // visor glass
    e: '#3ff0ff', // neon cyan face
    E: '#1aa6bd', // cyan dim
    w: '#ffffff', // glint
    o: '#ff7a2e', // orange
    O: '#c4501a', // orange shade
    r: '#e8343f', // red scarf
    R: '#a8202c', // red shade
    y: '#ffc23a', // gold
    Y: '#b8821c', // gold shade
  },
  head: [
    '....y..........y....',
    '....Yy...kk...yY....',
    '.....Yy.kNNk.yY.....',
    '...kkkYyNNNNyYkkk...',
    '..knnNNYyooyYNNnnk..',
    '.knnnnnnnYYnnnnnnnk.',
    'kOkmMMMMMMMMMMMMmkOk',
    'kOOkcccccccccccckOOk',
    'kOOkcvvvvvvvvvvckOOk',
    '.kOkcvvvwevvwevckOk.',
    '.kOkcvvveevveevckOk.',
    '..kkcvvvvvvvvvvckk..',
    '...kCccccccccccCk...',
  ],
  // visor rows 9..11, interior cols 5..14 (10 chars) per expression
  faces: {
    normal:   ['vvvwevvwev', 'vvveevveev', 'vvvvvvvvvv'],
    blink:    ['vvvvvvvvvv', 'vvveevveev', 'vvvvvvvvvv'],
    wink:     ['vvvwevvvvv', 'vvveevveev', 'vvvvvvvEEv'],
    determined:['vvvvevvevv', 'vvveevveev', 'vvvvvvvvvv'],
    happy:    ['vvvvevvvev', 'vvvevevevE', 'vvvvvEEEvv'],
    surprised:['vvwevvwevv', 'vveevveevv', 'vvvvveEvvv'],
    hurt:     ['vvvevvvvev', 'vvvvevvevv', 'vvvevvvvev'],
    ko:       ['vvevevevev', 'vvvevvvevv', 'vvevevevev'],
  },
  torso: {
    idle:  ['..kkk.kRrrrrrRk.....', '.ksesmMcccyccMmkmMk.', '.ksssmMccccccMmkcck.', '..kkkkmOoyyoOmk.....'],
    swing: ['..kkk.kRrrrrrRkkcck.', '.ksesmMcccyccMmkmk..', '.ksssmMccccccMmk....', '..kkkkmOoyyoOmk.....'],
    back:  ['..kkk.kRrrrrrRk.....', '.ksesmMcccyccMmk....', '.ksssmMccccccMmk....', '..kkkkmOoyyoOmk.....'],
    aim:   ['..kkk.kRrrrrrRk.kkkk', '.ksesmMcccyccMmkccoe', '.ksssmMccccccMmkkOkk', '..kkkkmOoyyoOmk.kk..'],
    recoil:['..kkk.kRrrrrrRkkkkk.', '.ksesmMcccyccMmkcoe.', '.ksssmMccccccMmkOkk.', '..kkkkmOoyyoOmkkk...'],
    palm:  ['..kkk.kRrrrrrRkkk...', '.ksesmMcccyccMmkmmcc', '.ksssmMccccccMmkkkk.', '..kkkkmOoyyoOmk.....'],
    flail: ['..kkk.kRrrrrrRk.kcc.', '.ksesmMcccyccMmkmk..', '.ksssmMccccccMmk....', '..kkkkmOoyyoOmk.....'],
    jet:   ['..kkk.kRrrrrrRk.....', '.ksesmMcccyccMmk....', '.ksssmMccccccMmkmk..', '..kOkkmOoyyoOmkkck..'],
    watch: ['..kkk.kRrrrrrRk.....', '.ksesmMcccyccMmk....', '.ksssmMccccccMmk....', '..kkkkmOoyyoOmk.....'],
  },
  legs: {
    stand:  ['......knnk.knnk.....', '......kmmk.kmmk.....', '.....kooOk.kooOk....'],
    walkA:  ['......knnk..knnk....', '.....kmmk...kmmk....', '....kooOk...kooOk...'],
    walkB:  ['.......knnkknnk.....', '......kmmk.kmmk.....', '.....kooOk.kooOk....'],
    runA:   ['.....knnk...knnk....', '....kmmk.....kmmk...', '...kooOk......kooOk.'],
    runB:   ['......knnk.knnk.....', '.....kmmk...kmmk....', '....kooOk....kooOk..'],
    pass:   ['.......knnkknk......', '.......kmmkmmk......', '......kooOkooOk.....'],
    tuck:   ['.....kmmkkmmk.......', '....kooOkooOk.......'],
    dangle: ['......knnk..knnk....', '.....kmmk....kmmk...', '.....kook....kook...'],
    squat:  ['.....kmmmk.kmmmk....', '....kooOOk.kooOOk...'],
    jet:    ['.......knnkknk......', '.......kmmkmmk......', '.......kooOOok......'],
  },
};

/** Build one frame as a list of 20 strings. opts: { face, torso, legs, patch:[[row,col,str]] } */
function clankerRows({ face = 'normal', torso = 'idle', legs = 'stand', patch = [] }) {
  const head = CLANKER_ART.head.map((r) => r);
  const f = CLANKER_ART.faces[face];
  for (let i = 0; i < 3; i++) head[9 + i] = head[9 + i].slice(0, 5) + f[i] + head[9 + i].slice(15);
  const L = CLANKER_ART.legs[legs];
  const pad = Array(3 - L.length).fill('.'.repeat(20));
  const rows = [...pad, ...head, ...CLANKER_ART.torso[torso], ...L];
  for (const [r, c, str] of patch) rows[r] = rows[r].slice(0, c) + str + rows[r].slice(c + str.length);
  rows.forEach((r, i) => { if (r.length !== 20) throw new Error(`row ${i} len ${r.length}: ${r}`); });
  if (rows.length !== 20) throw new Error('rows ' + rows.length);
  return rows;
}


/** Every animation frame for Clanker (60x60 each). Gameplay code is untouched; only drawing picks these. */
function buildPlayerFrames() {
  // Clanker, cut straight from the concept print. Each pose is centred on its feet.
  const P = (n) => A16.prFeet(`clanker_${n}`);
  const idle = P('idle'), run = P('run'), jump = P('jump'), shoot = P('shoot'), land = P('land');
  const set = (img) => ({ idle: [img], walk: [img], run: [img], jump: [img], fall: [img] });
  return {
    idle: [idle],
    walk: [run, idle],
    run: [run, land],
    jump: [jump],
    fall: [jump],
    land: [land],
    hurt: [P('hurt')],
    charge: [P('charge')],
    release: [shoot],
    victory: [jump, idle],
    defeat: [P('die')],
    aim: set(shoot),
    recoil: set(shoot),
    bow: [0, 1, 2, 3, 4].map((i) => P(`bow_${i}`)),
  };
}


/* ---------------------------------------------------------------------
 * 6. SPRITES — the neighborhood
 * ------------------------------------------------------------------- */

/* --- 6a. Buildings (art resolution; callers upscale) ----------------- */
const HOUSE_STYLES = [
  { wall: '#f3e9d2', wallShade: '#d9c9a8', roof: '#4a5a8a', roofDark: '#2f3a63', roofLight: '#7d8fc2', trim: '#8a5230', glass: '#a9d8f5' },
  { wall: '#dbe8f3', wallShade: '#b4c6d9', roof: '#c8553d', roofDark: '#8f3426', roofLight: '#e8846b', trim: '#5e3a1e', glass: '#bfe6ff' },
  { wall: '#d8efdf', wallShade: '#aed0b8', roof: '#3e5f7a', roofDark: '#26394d', roofLight: '#6f93b3', trim: '#7a4a2a', glass: '#a9d8f5' },
  { wall: '#f5dbe0', wallShade: '#d9b2ba', roof: '#5a4a7a', roofDark: '#3a2f52', roofLight: '#8a79ad', trim: '#8a5230', glass: '#bfe6ff' },
];
const SHOP_STYLES = [
  { wall: '#f3e3c3', wallShade: '#d9c49e', trim: '#8a5230', glass: '#a9d8f5', sign: '#e8434f', awning: '#e8434f', awningShade: '#a82a35', awningLight: '#ff7b85', noren: '#a82a35', neon: NEON.pink },
  { wall: '#d6ecef', wallShade: '#aacbd1', trim: '#5e3a1e', glass: '#bfe6ff', sign: '#3d7fe0', awning: '#3d7fe0', awningShade: '#2a55a0', awningLight: '#7fb0ff', noren: '#2a3f8f', neon: NEON.cyan },
  { wall: '#f6d4d9', wallShade: '#dbaeb6', trim: '#7a4a2a', glass: '#a9d8f5', sign: '#3fae54', awning: '#3fae54', awningShade: '#2f7a3a', awningLight: '#7ad46a', noren: '#5a4a7a', neon: NEON.gold },
  { wall: '#e6e0f5', wallShade: '#c3b9e0', trim: '#5e3a1e', glass: '#bfe6ff', sign: '#ff8a3d', awning: '#ff8a3d', awningShade: '#c0601f', awningLight: '#ffb27a', noren: '#2a2540', neon: NEON.red },
];
const APARTMENT_STYLES = [
  { wall: '#bfe6d2', wallShade: '#94c4ab', trim: '#6e6982', glass: '#a9d8f5', laundry: ['#ff7b85', '#7fb0ff', '#ffe14d'] },
  { wall: '#ffd3b0', wallShade: '#e0ad86', trim: '#7a4a2a', glass: '#bfe6ff', laundry: ['#ffffff', '#3fae54', '#7fb0ff'] },
  { wall: '#d7cdf5', wallShade: '#b0a3dc', trim: '#5a4a7a', glass: '#a9d8f5', laundry: ['#ffe14d', '#ff7b85', '#ffffff'] },
];
const BUILDING_HEIGHT = { house: 66, shop: 78, apartment: 64, shrine: 64 };
const BUILDING_WIDTH = { house: 72, shop: 64, apartment: 96, shrine: 84 };

/** Pick a scenery colour for the current look: day (default) or the neon night grade. */
const DN = (day, night) => (Art.night ? night : day);

/** Windows. Day: glass with a glint and the odd neon window sign. Night: some glow warm or cyan. */
function litWindow(o, key, fallback) {
  const h = Util.hash(key, o.seed || 7);
  if (!Art.night) return o.far ? fallback : h < 0.1 ? NEON.pink : h < 0.18 ? NEON.cyan : h < 0.45 ? '#ffffff' : fallback;
  if (o.far) return h < 0.22 ? NEON.farWarm : h < 0.3 ? NEON.farCyan : fallback;
  return h < 0.32 ? NEON.warmDim : h < 0.42 ? NEON.gold : h < 0.5 ? NEON.cyanDim : fallback;
}

/**
 * Kura: a traditional white-plaster village storehouse with a dark tiled
 * gable roof and a diamond-lattice (namako) base. Same footprint as the old
 * apartment block, so its walkable roof stays exactly where it was.
 */
function buildKura(variant = 0) {
  const w = BUILDING_WIDTH.apartment, h = BUILDING_HEIGHT.apartment;
  const roof = ['#4a4c6e', '#5a4a5e', '#3f5468'][variant % 3], roofLight = ['#6e7096', '#7a6a80', '#5f7690'][variant % 3];
  return Art.outlined(w, h, (x, y) => {
    // gable roof (rows 0-13): ridge with curled ends, tiled slopes, deep eaves
    if (y <= 13) {
      if (y <= 1) return (x >= 6 && x < w - 6) ? (y === 0 ? '#2a2540' : roofLight) : (y === 1 && (x === 5 || x === w - 6) ? '#2a2540' : null);
      if (y >= 12) return y === 12 ? '#2a2540' : '#6e6982';
      if (Util.mod(x + (y % 2) * 3, 6) === 0) return '#2a2540';                 // tile ribs
      return y < 5 ? roofLight : roof;
    }
    const lx = x - 4, rx = w - 5 - x;
    if (lx < 0 || rx < 0) return null;                                        // walls are a bit narrower than the eaves
    // namako base (rows 46+): dark tiles with a white diamond lattice
    if (y >= 46) {
      if (y === 46) return '#2a2540';
      return (Util.mod(x + y, 6) === 0 || Util.mod(x - y, 6) === 0) ? '#f4f0e6' : '#3a3f5c';
    }
    // big wooden door with iron bands
    const dx = Math.floor(w / 2) - 9;
    if (x >= dx && x <= dx + 18 && y >= 28) {
      if (x === dx || x === dx + 18 || y === 28) return '#2a2540';
      if (y === 34 || y === 40) return '#4a4560';
      return (x - dx) % 6 === 0 ? '#7a4a2a' : '#a86a3c';
    }
    // small barred window with shutters, and a family crest
    const wx = 14, wy = 18;
    if (x >= wx && x <= wx + 9 && y >= wy && y <= wy + 6) {
      if (x === wx || x === wx + 9 || y === wy || y === wy + 6) return '#2a2540';
      return (x - wx) % 3 === 0 ? '#2a2540' : '#c8b28a';
    }
    if (Math.hypot(x - (w - 18), y - 21) < 3.2) return Math.hypot(x - (w - 18), y - 21) < 2 ? '#e8434f' : '#2a2540';
    if (y === 14 || y === 15) return '#d8d2c2';                               // shadow under the eaves
    return Util.hash(x, y) < 0.04 ? '#e6e0d0' : '#f8f4ea';                     // white plaster
  }, PALETTE.outline);
}

/** A two-storey Japanese house with a tiled hip roof and a lower eave. */
function buildHouse(o) {
  const w = o.w || BUILDING_WIDTH.house;
  const R = 14, F1 = 22, E = 5, F0 = 25;
  const wl = 4, wr = w - 5;
  const winW = Math.min(14, Math.floor((wr - wl - 10) / 2));
  const glass = (x, y, x0) => litWindow(o, x0 * 3 + (y > 20 ? 1 : 0), o.glass);

  return Art.outlined(w, R + F1 + E + F0, (x, y) => {
    if (y < R) {                                   // tiled roof
      const inset = Math.round((R - 1 - y) * 1.35);
      if (x < inset || x > w - 1 - inset) return null;
      if (y === R - 1) return o.roofLight;
      if (y === 0 || y % 3 === 0) return o.roofDark;
      if (Util.mod(x + (Math.floor(y / 3) % 2) * 2, 5) === 0) return o.roofDark;
      return o.roof;
    }
    let yy = y - R;
    if (yy < F1) {                                 // upper floor
      if (x < wl || x > wr) return null;
      if (yy < 2) return o.wallShade;
      for (const wx of [wl + 4, wr - 3 - winW]) {
        if (x >= wx && x < wx + winW && yy >= 5 && yy <= 16) {
          if (x === wx || x === wx + winW - 1 || yy === 5 || yy === 16) return o.trim;
          if (x === wx + Math.floor(winW / 2)) return o.trim;
          return glass(x, yy, wx);
        }
      }
      return x === wl ? o.wallShade : o.wall;
    }
    yy -= F1;
    if (yy < E) {                                  // lower eave
      if (x < 1 || x > w - 2) return null;
      if (yy === E - 1) return o.roofLight;
      if (yy === 0) return o.roofDark;
      return x % 5 === 0 ? o.roofDark : o.roof;
    }
    yy -= E;
    if (x < wl || x > wr) return null;             // ground floor
    if (yy >= F0 - 2) return o.far ? o.wallShade : '#8f8aa3';
    if (yy < 2) return o.wallShade;
    const dw = 12;
    const dx = o.door === 'right' ? wr - 3 - dw : wl + 4;
    if (x >= dx && x < dx + dw && yy >= 6) {       // sliding lattice door
      if (x === dx || x === dx + dw - 1 || yy === 6) return o.trim;
      if ((x - dx) % 3 === 0 || (yy - 6) % 4 === 0) return o.trim;
      return DN('#f3ead2', o.far ? NEON.farWarm : NEON.warmDim);   // shoji door (lit at night)
    }
    const wx = o.door === 'right' ? wl + 4 : wr - 3 - winW;
    if (x >= wx && x < wx + winW && yy >= 7 && yy <= 15) {
      if (x === wx || x === wx + winW - 1 || yy === 7 || yy === 15) return o.trim;
      return (x - wx) % 2 === 0 ? o.trim : litWindow(o, wx * 5 + 2, o.glass);  // window grille
    }
    return x === wl ? o.wallShade : o.wall;
  }, o.outline);
}

/** A small shop: flat roof, signboard with made-up lettering, open front. */
function buildShop(o) {
  const w = BUILDING_WIDTH.shop;
  const goods = Art.night ? [NEON.pinkDim, NEON.goldDim, NEON.cyanDim, NEON.redDim, NEON.warmDim] : ['#ff5a6e', '#ffe14d', '#58e1ea', '#7ad46a', '#ffffff', '#ff8a3d'];
  return Art.outlined(w, BUILDING_HEIGHT.shop, (x, y) => {
    if (y < 4) return y === 0 ? '#f4f0fa' : o.wallShade;          // parapet (walkable roof)
    if (y < 26) {                                                  // upper floor
      for (const wx of [8, 36]) {
        if (x >= wx && x < wx + 20 && y >= 8 && y <= 19) {
          if (x === wx || x === wx + 19 || y === 8 || y === 19 || x === wx + 10) return o.trim;
          return litWindow({ seed: o.seed }, wx, o.glass);
        }
      }
      if (x >= 57 && x <= 62 && y >= 15 && y <= 20) return x % 2 === 0 ? '#b9b4c9' : '#eceaf2'; // AC unit
      return x === 0 ? o.wallShade : o.wall;
    }
    if (y < 38) {                                                  // signboard
      if (x < 1 || x > 62) return o.wall;
      if (y === 26 || y === 37 || x === 1 || x === 62) return o.neon;          // neon tube frame
      const cell = Math.floor((x - 6) / 7), cx = (x - 6) % 7, cy = y - 29;
      if (x >= 6 && x < 58 && cx < 5 && cy >= 0 && cy < 6) {
        if (Util.hash(cell * 11 + cx + o.seed * 131, cy) < 0.45) return o.neon;   // glowing lettering
      }
      return NEON.ink;
    }
    if (y < 47) return x === 0 ? o.wallShade : o.wall;             // behind awning
    if (y >= 75) return '#8f8aa3';                                 // step
    if (x <= 2 || x >= 61) return x === 2 ? o.wallShade : o.wall;  // pillars
    if (x >= 42 && x <= 57 && y <= 58) {                           // noren curtain
      if (x === 46 || x === 50 || x === 54) return y < 50 ? o.noren : '#3a3550';
      if (y >= 51 && y <= 53 && (x === 44 || x === 48 || x === 52 || x === 56)) return NEON.warm;
      return o.noren;
    }
    if (y === 53 || y === 61 || y === 69) return DN('#8a5230', NEON.warmDim);   // shelves
    const row = y < 53 ? 0 : y < 61 ? 1 : y < 69 ? 2 : 3;
    if (row < 3 && x % 3 !== 0 && (y === 50 + row * 8 || y === 51 + row * 8 || y === 52 + row * 8)) {
      return goods[Math.floor(Util.hash(Math.floor(x / 3) + o.seed * 31, row) * goods.length)];
    }
    return DN('#3a3550', NEON.interior);
  });
}

/** A three-storey apartment block with balconies, laundry and a stairwell. */
function buildApartment(o) {
  const w = BUILDING_WIDTH.apartment;
  return Art.outlined(w, BUILDING_HEIGHT.apartment, (x, y) => {
    if (y < 4) return y === 0 ? '#f4f0fa' : o.wallShade;
    const f = Math.floor((y - 4) / 20), fy = (y - 4) % 20;
    if (x >= 72) {                                                  // stairwell
      if (fy >= 14) {
        if (fy === 14) return '#eceaf2';
        return x % 3 === 0 ? '#eceaf2' : o.wallShade;
      }
      if (Util.mod(x - 72 + fy, 24) < 2) return '#6e6982';
      if (fy === 2 && x >= 82 && x <= 85) return NEON.screen;                // stairwell lamp
      return x === 72 ? o.trim : '#8f8aa3';
    }
    if (x % 24 === 0) return o.wallShade;                           // unit divider
    const ux = x % 24, unit = Math.floor(x / 24);
    if (f === 2 && fy >= 18) return '#8f8aa3';                      // base
    if (ux >= 3 && ux <= 8 && fy >= 4 && fy <= 18) {                // front door
      if (ux === 3 || ux === 8 || fy === 4) return o.trim;
      return ux === 7 && fy === 11 ? '#ffe14d' : '#d9d4e8';
    }
    if (f < 2 && Util.hash(unit + f * 3, 77) < 0.65 && ux >= 12 && ux <= 21) {
      if (fy === 7) return '#b9b4c9';                               // laundry pole
      if (ux >= 13 && ux <= 15 && fy >= 8 && fy <= 12) return o.laundry[(unit + f) % 3];
      if (ux >= 17 && ux <= 20 && fy >= 8 && fy <= 11) return o.laundry[(unit + f + 1) % 3];
    }
    if (ux >= 12 && ux <= 21 && fy >= 5 && fy <= 12) {              // window
      if (ux === 12 || ux === 21 || fy === 5 || fy === 12) return o.trim;
      return litWindow({ seed: o.seed || 3 }, unit * 7 + f, o.glass);
    }
    if (f < 2 && fy >= 14) {                                        // balcony
      if (fy === 14) return '#eceaf2';
      if (fy === 19) return o.wallShade;
      return ux % 3 === 0 ? '#eceaf2' : '#9c97ad';
    }
    return o.wall;
  });
}

/* --- 6b. Street furniture, plants and small details ------------------ */
function buildDecor() {
  // 16-bit props (assets16/props.png)
  const names = ['paddy', 'fence', 'haystack', 'scarecrow', 'persimmon', 'bamboo', 'nobori', 'tree', 'sakura', 'pine', 'bush', 'rock', 'sign', 'flowerRed', 'flowerBlue', 'flowerWhite', 'mailbox', 'mirror', 'warnsign', 'bench', 'stoneLantern', 'pot', 'cone'];
  const fromPrint = { sakura: 'sakura', nobori: 'nobori' };
  return Object.fromEntries(names.map((n) => [n, fromPrint[n] ? A16.pr(fromPrint[n]) : A16.prop(n)]));
}

const BACK_DECOR = new Set(['tree', 'sakura', 'pine', 'bamboo', 'torii', 'nobori', 'persimmon']);

/** A small Shinto shrine hall: tiled roof, vermilion pillars, straw rope with paper streamers. */
function buildShrine() {
  const w = 84, h = 64, red = '#e8434f';
  return Art.outlined(w, h, (x, y) => {
    if (y <= 2) {                                                         // ridge with gold caps
      if (x < 14 || x > w - 15) return null;
      return (x < 18 || x > w - 19) ? '#ffd84a' : '#2f3a63';
    }
    if (y <= 20) {                                                        // sweeping roof
      const inset = Math.max(0, Math.round((20 - y) * 0.75) - (y > 16 ? 0 : 0));
      const curl = y >= 18 ? -2 : 0;                                      // upturned eaves
      if (x < inset + curl + 2 || x > w - 3 - inset - curl) return null;
      if (y === 20) return '#7d8fc2';
      if (y % 3 === 0) return '#2f3a63';
      return Util.mod(x + (y % 2) * 2, 4) === 0 ? '#2f3a63' : '#4a5a8a';
    }
    if (x < 6 || x > w - 7) return null;
    if (y >= 59) return y === 59 ? '#d6d2e0' : '#9c97ad';                 // stone steps
    for (const px of [6, 26, 55, 75]) if (x >= px && x <= px + 2) return x === px ? '#ff7b85' : red;  // pillars
    if (y >= 22 && y <= 24) return (x + y) % 3 === 0 ? '#c9a24a' : '#e0c070';   // shimenawa rope
    if (y >= 25 && y <= 30) {                                             // zigzag shide paper
      const k = Util.mod(x - 12, 14);
      if (k <= 2 && ((y - 25) % 2 === 0 ? k <= 1 : k >= 1)) return '#ffffff';
    }
    if (y >= 48 && y <= 56 && x >= 34 && x <= 49) return y === 48 ? '#c58b4a' : (x % 3 === 0 ? '#5e3a1e' : '#8a5230');  // offering box
    if (y >= 32 && y <= 46) return (x % 4 === 0 || y % 5 === 2) ? '#8a5230' : '#f3ead2';  // lattice doors
    return '#c58b4a';
  });
}

/** Paper lantern that hangs from the wires over the shopping street. */
function buildChochin() {
  return Art.upscale(Art.grid(8, 11, (x, y) => {
    if (y === 0 || y === 10) return x >= 2 && x <= 5 ? '#2a2540' : null;
    if (((x - 3.5) / 3.9) ** 2 + ((y - 5) / 5.2) ** 2 > 1) return null;
    if (y === 1 || y === 9) return NEON.ink;
    if (y === 5 && x >= 2 && x <= 5) return NEON.warm;
    return y % 2 ? NEON.red : '#ff8a66';
  }, PALETTE.outline));
}

/** Concrete telephone pole with crossbar, insulators and a transformer. */
function buildPole() { return A16.prop('pole'); }

/** Vending machine body. Its blinking lights are drawn live on top. */
function buildVending(color) { return A16.prop(`vending_${color}`); }

/** Japanese shrine-style gate used as the stage exit. */
function buildGoalGate() {
  const red = NEON.red, redLight = '#ff8a66', redDark = NEON.redDim, black = NEON.navy;
  return Art.upscale(Art.outlined(44, 46, (x, y) => {
    if (y <= 3) {
      const lift = (x <= 1 || x >= 42) ? 0 : 1;
      if (y < lift) return null;
      return y === 1 ? NEON.line : black;
    }
    if (y <= 6 && x >= 2 && x <= 41) return y === 4 ? redLight : red;
    if (y >= 7 && y <= 13 && x >= 18 && x <= 25) {
      if (x === 18 || x === 25 || y === 7 || y === 13) return NEON.gold;
      return black;
    }
    if (y >= 11 && y <= 13 && x >= 4 && x <= 39) return y === 11 ? redLight : red;
    for (const px of [8, 32]) {
      if (x >= px && x <= px + 3 && y >= 4) {
        if (y >= 42) return black;
        return x === px ? redLight : x === px + 3 ? redDark : red;
      }
    }
    return null;
  }));
}

/* --- 6c. Collectibles and small creatures ---------------------------- */
/** Koban: an oval gold coin with stamped lines. */
/**
 * Japanese yen coins (stylised pixel art). The centre hole is left empty,
 * so the scenery shows through it.
 *   5 yen: brass, big hole, simple stamped rays  (common, 100 pts)
 *   50 yen: silver, smaller hole, dotted rim      (rarer, 500 pts)
 */
function buildYen(kind) {
  const brass = kind === 5;
  const C = brass
    ? { light: '#fff0a8', face: '#f0c04a', mid: '#d9a030', rim: '#a8741c', stamp: '#b8862a' }
    : { light: '#ffffff', face: '#dfe4ee', mid: '#c2c9d8', rim: '#7f879e', stamp: '#9aa2b8' };
  const R = 6.4, hole = brass ? 2.1 : 1.6;
  return Art.upscale(Art.grid(15, 15, (x, y) => {
    const dx = x - 7, dy = y - 7, d = Math.hypot(dx, dy);
    if (d > R) return null;
    if (d <= hole) return null;                                         // see-through hole
    if (d > R - 1.1) return dx + dy < -2 ? C.light : C.rim;            // raised rim, lit top-left
    if (d <= hole + 1) return dx + dy > 1 ? C.light : C.rim;           // hole edge, lit bottom-right
    if (brass) {
      // stamped rays below the hole, a horizontal band above
      if (dy >= 3 && Math.abs(dx) <= 3 && (x + y) % 2 === 0) return C.stamp;
      if (dy === -3 && Math.abs(dx) <= 2) return C.stamp;
    } else if (d > R - 2.1 && (Math.round(Math.atan2(dy, dx) * 4) % 2 === 0)) {
      return C.stamp;                                                   // dotted inner ring
    }
    if (dx + dy < -4) return C.light;
    return dx + dy > 4 ? C.mid : C.face;
  }, PALETTE.outline));
}
const buildKoban = () => buildYen(5);

/** Omamori: a silk charm pouch with a knotted cord. */
function buildOmamori() {
  return Art.upscale(Art.grid(10, 15, (x, y) => {
    if (y <= 2) return (x === 4 || x === 5) ? '#ffffff' : (y === 2 && (x === 3 || x === 6) ? '#ffffff' : null);
    if (x < 1 || x > 8) return null;
    if (y === 3 && (x === 1 || x === 8)) return null;                    // rounded top
    if (y === 4 || y === 13) return '#ffd84a';                           // gold trim
    if (y >= 6 && y <= 10 && x >= 3 && x <= 6) return (x + y) % 2 ? '#ffd84a' : '#fff3b0';  // woven crest
    return x === 1 ? '#ff7b85' : x === 8 ? '#a82a35' : '#e8434f';
  }, PALETTE.outline));
}

/** Tsuru: a folded paper crane. */
function buildTsuru() {
  return Art.upscale(Art.grid(16, 12, (x, y) => {
    const wingL = y >= 1 && y <= 6 && x >= 2 + y && x <= 7;
    const wingR = y >= 1 && y <= 6 && x >= 8 && x <= 13 - y;
    const body = y >= 6 && y <= 8 && x >= 3 && x <= 12 && Math.abs(x - 7.5) <= 7 - (y - 6) * 2;
    const neck = (x === 13 && y >= 4 && y <= 7) || (x === 14 && y === 3);
    const tail = (x === 2 && y === 6) || (x === 1 && y === 5);
    if (neck || tail) return '#ff7b85';
    if (wingL) return y < 3 ? '#ffd6dc' : '#ffb7c9';
    if (wingR) return y < 3 ? '#ffffff' : '#ffd6e2';
    if (body) return y === 8 ? '#e88aa8' : '#ffb7c9';
    return null;
  }, PALETTE.outline));
}


function buildHearts() {
  const rows = ['.hh.hh.', 'hwhhhhh', 'hhhhhhh', '.hhhhh.', '..hhh..', '...h...'];
  return {
    full: Art.upscale(Art.grid(7, 6, (x, y) => (rows[y][x] === '.' ? null : rows[y][x] === 'w' ? '#ffd6dc' : '#ff5a6e'), PALETTE.outline)),
    empty: Art.upscale(Art.grid(7, 6, (x, y) => (rows[y][x] === '.' ? null : '#3a3550'), PALETTE.outline)),
  };
}

function buildBirdFrames() {
  const pal = { k: PALETTE.outline, b: '#8a5a3c', w: '#e8d6b8', o: '#f0a830', e: '#1b1233' };
  const f = (rows) => Art.upscale(Art.fromStrings(rows, pal));
  return {
    perch: f(['.kkk....', 'kebbk...', 'okbbbkkk', '.kwwbbbk', '..kwwkk.', '...k.k..']),
    up: f(['....kk..', '.kkkbbk.', 'kebbbk..', 'okbbbbkk', '.kwwwbbk', '..kkkkk.']),
    down: f(['.kkk....', 'kebbk...', 'okbbbbkk', '.kwwbbbk', '..kbbk..', '...kk...']),
  };
}

function buildLantern(lit) {
  return Art.upscale(Art.grid(10, 13, (x, y) => {
    if (y === 0 || y === 12) return x >= 3 && x <= 6 ? '#2a2540' : null;
    if (((x - 4.5) / 4.8) ** 2 + ((y - 6) / 6.2) ** 2 > 1) return null;
    if (y === 1 || y === 11) return '#2a2540';
    if (y % 3 === 0) return lit ? '#ff9a5a' : '#a82a35';
    if (lit) return Math.abs(x - 4.5) < 2 ? '#ffe14d' : '#ff7b5a';
    return '#e8434f';
  }, PALETTE.outline));
}

function buildTufts() {
  const make = (lean) => Art.upscale(Art.grid(7, 6, (x, y) => {
    const blades = [[1, 4], [3, 6], [5, 3]];
    for (const [bx, h] of blades) {
      const shift = y < 2 ? lean : 0;
      if (y >= 6 - h && x === bx + shift) return y === 6 - h ? PALETTE.grassLight : PALETTE.grass;
    }
    return null;
  }));
  return { '-1': make(-1), '0': make(0), '1': make(1) };
}

/* --- 6d. Gadgets (original designs) ----------------------------------- */



/** Glass bubble that gadget pickups float inside. */
function buildBubble() {
  return Art.upscale(Art.grid(22, 22, (x, y) => {
    const d = Math.hypot(x - 10.5, y - 10.5);
    if (d > 10.5) return null;
    if (d > 9.5) return '#e9f4ff';
    if ((x - 6) ** 2 + (y - 5) ** 2 < 5) return 'rgba(255, 255, 255, 0.85)';
    return 'rgba(160, 220, 255, 0.22)';
  }));
}

/* --- 6e. Covers that hide secret areas ------------------------------- */
function buildCover(type, wArt, hArt) {
  if (type === 'hedge') {
    const bumps = [];
    for (let x = 2; x < wArt; x += 6) bumps.push([x, 6, 5 + (x % 3)]);
    return Art.upscale(Art.grid(wArt, hArt, (x, y) => {
      if (x === 0 || x === wArt - 1) return null;
      if (y < 6 && !Art.inCircles(x, y, bumps)) return null;
      const n = Util.hash(x, y + 300);
      if (y < 8) return n < 0.5 ? '#7ad46a' : '#5fc25a';
      if (y > hArt - 4) return '#2f7a3a';
      return n < 0.18 ? '#2f7a3a' : n < 0.35 ? '#5fc25a' : '#3f9a4a';
    }, PALETTE.outline));
  }
  if (type === 'canopy') {
    const rnd = Util.rng(wArt * 7 + hArt);
    const blobs = [];
    for (let i = 0; i < 14; i++) {
      blobs.push([6 + rnd() * (wArt - 12), 6 + rnd() * (hArt - 12), 6 + rnd() * 5]);
    }
    return Art.upscale(Art.grid(wArt, hArt, (x, y) => {
      if (!Art.inCircles(x, y, blobs)) return null;
      const n = Util.hash(x, y + 700);
      if (n < 0.06) return DN('#ffffff', NEON.sakuraLight);
      if (y < hArt * 0.3 && n < 0.6) return DN('#ffe0ea', NEON.sakura);
      if (y > hArt * 0.7 && (x + y) % 2 === 0) return DN('#e88aa8', '#5a2850');
      return DN('#ffb7c9', NEON.sakuraDim);
    }, PALETTE.outline));
  }
  // billboard on a rooftop
  return Art.upscale(Art.grid(wArt, hArt, (x, y) => {
    const faceH = Math.floor(hArt * 0.72);
    if (y >= faceH) return (x === 4 || x === 5 || x === wArt - 6 || x === wArt - 5) ? '#8f8aa3' : null;
    if (x === 0 || x === wArt - 1 || y === 0 || y === faceH - 1) return NEON.ink;
    if (x === 1 || y === 1 || x === wArt - 2 || y === faceH - 2) return NEON.pink;        // neon frame
    if (Math.hypot(x - wArt * 0.72, y - faceH * 0.45) < faceH * 0.28) return NEON.gold;
    if (y > faceH * 0.62 && y < faceH * 0.8 && x > 4 && x < wArt * 0.55 && Util.hash(Math.floor(x / 3), 9) < 0.6) return NEON.cyan;
    return y % 2 ? NEON.navy : NEON.purple;                                              // scan-lined screen
  }, PALETTE.outline));
}

/* --- 6f. Sky pieces ---------------------------------------------------- */
function buildCloud(rnd) {
  const w = 22 + Math.floor(rnd() * 14);
  const h = 11;
  const blobs = [];
  const count = 3 + Math.floor(rnd() * 2);
  for (let i = 0; i < count; i++) {
    const r = 3 + rnd() * 2.5;
    blobs.push([3 + r + (i / (count - 1)) * (w - 6 - 2 * r), h - 2 - r * 0.6 - rnd() * 2, r]);
  }
  return Art.upscale(Art.grid(w, h, (x, y) => {
    if (y > h - 2 || !Art.inCircles(x, y, blobs)) return null;
    if (y >= h - 3 || !Art.inCircles(x, y + 2, blobs)) return PALETTE.cloudShade;
    return PALETTE.cloud;
  }));
}

function buildSun() {
  return Art.upscale(Art.grid(20, 20, (x, y) => {
    const d = Math.hypot(x - 9.5, y - 9.5);
    if (d > 9) return null;
    if (d > 7.5) return '#ffc93c';
    if (d < 4 && x < 10 && y < 10) return '#fff6c4';
    return '#ffe066';
  }));
}

/**
 * A seamless ridge (mountains / hills). Heights come from sines with a
 * whole number of cycles across the width, so the layer tiles perfectly.
 */
function buildRidge({ w, h, base, waves, colors, snowLine = Infinity, dither = 0 }) {
  const heights = [];
  for (let x = 0; x < w; x++) {
    let v = base;
    for (const [amp, cycles, phase] of waves) v += amp * Math.sin((Math.PI * 2 * cycles * x) / w + phase);
    heights.push(Math.round(v));
  }
  return Art.upscale(Art.grid(w, h, (x, y) => {
    const top = h - heights[x];
    if (y < top) return null;
    const depth = y - top;
    const next = heights[(x + 1) % w];
    if (heights[x] > snowLine && depth < heights[x] - snowLine) return depth === 0 ? '#ffffff' : '#e6ecff';
    if (depth === 0) return colors.edge;
    if (dither && depth < dither && (x + y) % 2 === 0) return colors.edge;
    if (next < heights[x] && depth < 10) return colors.shade;
    return colors.body;
  }));
}

/** Pale distant city blocks (seamless). */
function buildSkyline() {
  const w = 640, h = 80, rnd = Util.rng(77);
  const blocks = [];
  let x = 0;
  while (x < w) {
    const bw = Math.min(12 + Math.floor(rnd() * 18), w - x);
    blocks.push({ x, w: bw, h: 22 + Math.floor(rnd() * 52), c: ['#a7b6e6', '#b3c0ec', '#9aaae0'][Math.floor(rnd() * 3)], ant: rnd() < 0.3 });
    x += bw + Math.floor(rnd() * 3);
  }
  return Art.upscale(Art.grid(w, h, (px, py) => {
    for (const b of blocks) {
      if (px < b.x || px >= b.x + b.w) continue;
      const top = h - b.h;
      if (b.ant && px === b.x + Math.floor(b.w / 2) && py >= top - 7 && py < top) return '#8d9cd2';
      if (py < top) return null;
      if (py === top) return '#c7d2f4';
      const lx = px - b.x, ly = py - top;
      if (lx >= 2 && lx < b.w - 2 && lx % 3 !== 0 && ly % 5 >= 2 && ly % 5 <= 3) {
        return Util.hash(px, py) < 0.7 ? '#c9d5f8' : '#8d9cd2';
      }
      return b.c;
    }
    return null;
  }));
}

/** Middle-distance houses and trees on a gentle hillside (seamless). */
/** Village countryside: rolling hills, rice terraces, a few farmhouses and trees (seamless). */
function buildVillageHills() {
  const w = 640, hillH = 30, townH = 70, h = townH + hillH;
  const [cv, ctx] = Art.canvas(w, h);
  const rnd = Util.rng(57);
  const ridge = (x) => townH - 26 + Math.round(Math.sin((x / w) * Math.PI * 4) * 8 + Math.sin((x / w) * Math.PI * 10 + 1) * 4);
  // green hills with stepped rice terraces
  const hills = Art.grid(w, h, (x, y) => {
    const top = ridge(x);
    if (y < top) return null;
    if (y === top) return '#c3e8b0';
    const band = (y - top) % 6;
    if (y > top + 6 && band === 0) return '#7fbf8a';                     // terrace edges
    if (y > top + 6 && band === 1 && Util.mod(x, 3) === 0) return '#d8f0c8';
    return (x + y) % 2 === 0 ? '#9fd3a8' : '#a8dab0';
  });
  ctx.drawImage(hills, 0, 0);
  // a handful of farmhouses and trees, well spaced
  const muted = { wall: '#f0e8d8', wallShade: '#d8ccb6', roof: '#8a6a5a', roofDark: '#6e5244', roofLight: '#a8887a', trim: '#8a7a6a', glass: '#dfe9ff' };
  let x = 30;
  while (x < w - 90) {
    if (rnd() < 0.45) {
      const hw = 34 + Math.floor(rnd() * 10);
      const house = buildHouse({ ...muted, w: hw, door: rnd() < 0.5 ? 'left' : 'right', far: true, outline: '#7a7aa0' });
      ctx.drawImage(house, x, ridge(x + hw / 2) - house.height + 10);
      x += hw + 60 + Math.floor(rnd() * 60);
    } else {
      const r = 5 + Math.floor(rnd() * 3);
      const tree = Art.grid(r * 2 + 2, r * 2 + 6, (px, py) => {
        if (py > r * 2 && (px === r || px === r + 1)) return '#8a7a6a';
        if ((px - r - 1) ** 2 + (py - r) ** 2 > r * r) return null;
        return py < r - 2 ? '#b8e0a8' : (px + py) % 2 === 0 ? '#7fbf8a' : '#8fcc98';
      }, '#5f8a70');
      ctx.drawImage(tree, x, ridge(x + r) - tree.height + 4);
      x += r * 2 + 30 + Math.floor(rnd() * 40);
    }
  }
  return Art.upscale(cv);
}

function buildMidTown() {
  const w = 640, hillH = 30, townH = 70, h = townH + hillH;
  const [cv, ctx] = Art.canvas(w, h);
  const rnd = Util.rng(91);
  const muted = [
    { wall: '#c9d0f0', wallShade: '#aab3dc', roof: '#7684b8', roofDark: '#5d6aa0', roofLight: '#98a5d4', trim: '#8f96c4', glass: '#e2e9ff' },
    { wall: '#d4d2f2', wallShade: '#b3b0de', roof: '#8a7fb5', roofDark: '#6e6399', roofLight: '#aaa0d0', trim: '#958fc4', glass: '#e2e9ff' },
  ];
  let x = 4;
  while (x < w - 70) {
    if (rnd() < 0.35) {
      const r = 7 + Math.floor(rnd() * 4), cx = x + r;
      const tree = Art.grid(r * 2 + 2, r * 2 + 8, (px, py) => {
        if (py > r * 2 && (px === r || px === r + 1)) return '#7f86b8';
        if ((px - r - 1) ** 2 + (py - r) ** 2 > r * r) return null;
        return py < r - 2 ? '#a8d0b8' : (px + py) % 2 === 0 ? '#7fb39a' : '#8fc4a8';
      }, '#5b6f99');
      ctx.drawImage(tree, cx - r, townH - tree.height + 2);
      x += r * 2 + 2;
    } else {
      const hw = 40 + Math.floor(rnd() * 14);
      const house = buildHouse({ ...muted[Math.floor(rnd() * 2)], w: hw, door: rnd() < 0.5 ? 'left' : 'right', far: true, outline: '#6a6fa3' });
      ctx.drawImage(house, x, townH - house.height + 2);
      x += hw + 3 + Math.floor(rnd() * 8);
    }
  }
  // hillside the town sits on
  const hill = Art.grid(w, hillH, (px, py) => {
    if (py === 0) return '#b7dcc3';
    if (py < 3 && (px + py) % 2 === 0) return '#b7dcc3';
    return py > hillH - 8 && (px + py) % 2 === 0 ? '#86b49a' : '#9ccbb0';
  });
  ctx.drawImage(hill, 0, townH);
  return Art.upscale(cv);
}

/** Close foreground bushes and fence posts (seamless). */
function buildForeground() {
  const w = 640, h = 30, rnd = Util.rng(5);
  const blobs = [];
  const fences = [];
  let x = 0;
  while (x < w) {
    if (rnd() < 0.25) {
      const len = 30 + Math.floor(rnd() * 30);
      fences.push([x, Math.min(w, x + len)]);
      x += len + 30 + Math.floor(rnd() * 60);
    } else {
      blobs.push([x, 22 - rnd() * 6, 6 + rnd() * 5]);
      x += 8 + Math.floor(rnd() * 14);
      if (rnd() < 0.3) x += 40 + Math.floor(rnd() * 60);
    }
  }
  return Art.upscale(Art.grid(w, h, (px, py) => {
    const wrapped = (b) => [[b[0], b[1], b[2]], [b[0] - w, b[1], b[2]], [b[0] + w, b[1], b[2]]];
    for (const b of blobs) {
      if (Art.inCircles(px, py, wrapped(b))) return py < b[1] - b[2] * 0.4 ? '#3f8a4a' : (px + py) % 2 === 0 ? '#24502e' : '#2f6b3a';
    }
    for (const [a, b] of fences) {
      if (px < a || px >= b) continue;
      if (Util.mod(px - a, 8) < 2 && py >= 8) return Util.mod(px - a, 8) === 0 ? '#7a4a2a' : '#4a2e18';
      if (py === 12 || py === 13) return py === 12 ? '#7a4a2a' : '#5e3a1e';
    }
    return null;
  }, '#14301c'));
}


/* ---------------------------------------------------------------------
 * 7. TERRAIN STYLES — how each kind of solid is painted
 *    fn(ax, ay, aw, ah, gx, solid) → colour, in art pixels
 * ------------------------------------------------------------------- */
function canalEdge(ax, ay, aw, s) {
  const left = s.gapLeft && ax < 2, right = s.gapRight && ax >= aw - 2;
  if (!(left || right)) return null;
  if (ay % 6 === 0) return PALETTE.concreteDark;
  return left ? PALETTE.concrete : PALETTE.concreteLight;
}

function crateCell(x, y) {
  if (x === 0 || y === 0 || x === 15 || y === 15) return PALETTE.outline;
  if ((x === 3 || x === 12) && (y === 3 || y === 12)) return DN(PALETTE.outline, NEON.cyanDim);
  if (x === 1 || y === 1) return DN(PALETTE.crateLight, NEON.cyanDim);
  if (x === 14 || y === 14) return PALETTE.crateDark;
  if (x >= 3 && x <= 12 && y >= 3 && y <= 12 && Math.abs(x - y) <= 1) return PALETTE.crateDark;
  return PALETTE.crate;
}

const TERRAIN = {
  street(ax, ay, aw, ah, gx, s) {
    if (ay >= 2) { const edge = canalEdge(ax, ay, aw, s); if (edge) return edge; }
    if (ay === 0) return DN('#f4f0fa', NEON.edge);       // walkable edge
    if (ay <= 9) {                                       // sidewalk paving
      const row = Math.floor((ay - 1) / 5);
      const bx = Util.mod(gx + row * 5, 10), by = (ay - 1) % 5;
      if (by === 4 || bx === 9) return '#9c97ad';
      if (by === 0 || bx === 0) return '#dcd8e7';
      return Util.hash(gx, ay) < 0.08 ? '#b6b1c6' : '#c8c3d6';
    }
    if (ay === 10) return '#e6e2ee';                     // curb
    if (ay <= 13) return '#a19cb4';
    if (ay === 14) return '#7d7891';
    if (ay === 15) return '#2a2540';
    if ((ay === 22 || ay === 23) && Util.mod(gx, 24) < 12) return DN('#ece9f2', NEON.goldDim); // lane marking
    const h = Util.hash(gx, ay);
    return h < 0.05 ? '#5d5973' : h < 0.1 ? '#3f3b51' : '#4c4860';
  },

  lane(ax, ay, aw, ah, gx, s) {                         // packed-earth village lane with a grassy verge
    if (ay >= 2) { const edge = canalEdge(ax, ay, aw, s); if (edge) return edge; }
    if (ay === 0) return DN('#c8ec9a', NEON.edge);       // walkable edge
    if (ay <= 3) return (ay === 3 && Util.hash(gx, 7) < 0.5) ? '#d9a868' : (Util.mod(gx + ay, 3) === 0 ? '#4fbf3a' : '#7ad46a');
    if (ay === 4) return '#b07a44';
    const h = Util.hash(gx, ay);
    if (ay <= 12) return h < 0.06 ? '#f0cf98' : h < 0.12 ? '#9a6a3a' : '#d9a868';        // pebbly earth
    if (ay === 13) return '#9a6a3a';
    if ((ay === 20 || ay === 21) && Util.mod(gx, 30) < 3) return '#b88a58';                 // cart ruts
    return h < 0.05 ? '#8a5a30' : h < 0.1 ? '#d9a868' : '#c08a52';
  },

  grass(ax, ay, aw, ah, gx, s) {
    const tip = Util.hash(gx, 901) < 0.3 ? 1 : 0;
    if (ay < tip) return null;
    if (ay > 5) { const edge = canalEdge(ax, ay, aw, s); if (edge) return edge; }
    const depth = 4 + (Util.hash(gx, 902) < 0.35 ? 1 : 0);
    if (ay === tip) return DN(PALETTE.grassLight, NEON.grassEdge);
    if (ay < depth) return PALETTE.grass;
    if (ay === depth) return PALETTE.grassDark;
    const h = Util.hash(gx, ay);
    return h < 0.06 ? PALETTE.dirtDark : h < 0.1 ? PALETTE.dirtLight : PALETTE.dirt;
  },

  brick(ax, ay, aw, ah, gx) {
    if (ay < 4) {
      const tip = Util.hash(gx, 903) < 0.3 ? 1 : 0;
      if (ay < tip) return null;
      if (ay === tip) return PALETTE.grassLight;
      return ay < 3 ? PALETTE.grass : PALETTE.grassDark;
    }
    if (ax === 0 || ax === aw - 1 || ay === ah - 1) return PALETTE.outline;
    const row = Math.floor(ay / 4);
    const bx = Util.mod(gx + (row % 2) * 4, 8), by = ay % 4;
    if (by === 3 || bx === 7) return PALETTE.mortar;
    if (by === 0 || bx === 0) return PALETTE.brickLight;
    return PALETTE.brick;
  },

  crate(ax, ay) { return crateCell(ax % 16, ay % 16); },

  wall(ax, ay, aw, ah) {                                 // concrete block wall
    if (ax === 0 || ax === aw - 1 || ay === ah - 1) return PALETTE.outline;
    if (ay === 0) return DN('#f2eef8', NEON.edge);
    if (ay === 1) return '#d6d2e0';
    if (ay === 2) return '#8f8aa3';
    const r = ay - 3, row = Math.floor(r / 5);
    const bx = Util.mod(ax + (row % 2) * 5, 10), by = r % 5;
    if (by === 4 || bx === 9) return PALETTE.concreteDark;
    if (by === 0 || bx === 1) return PALETTE.concreteLight;
    return PALETTE.concrete;
  },

  girder(ax, ay, aw, ah) {                               // steel construction beam
    if (ay === ah - 1 || ax === 0 || ax === aw - 1) return PALETTE.outline;
    if (ay === 0) return NEON.gold;
    if (ay <= 3 || ay >= ah - 5) {
      if (ay === 3 || ay === ah - 2) return '#a87a12';
      if (Util.mod(ax, 8) === 4 && (ay === 2 || ay === ah - 3)) return '#7a5410';
      return DN('#f0b429', NEON.goldDim);
    }
    const cx = Util.mod(ax, 10) - 4.5, cy = ay - 7.5;
    if (cx * cx + cy * cy < 4.5) return '#3a3550';
    return Util.mod(ax, 10) === 0 ? '#77728d' : '#5d5873';
  },

  plank(ax, ay, aw, ah) {                                // wooden one-way plank
    if (ax === 0 || ax === aw - 1 || ay === ah - 1) return PALETTE.outline;
    if (ay === 0) return NEON.gold;
    if (Util.mod(ax, 14) === 13) return '#8a5230';
    return ay === ah - 2 ? '#a8703f' : '#c58b4a';
  },

  awning(ax, ay, aw, ah, gx, s) {                        // striped shop awning
    const real = ah - 3;
    const stripe = Math.floor(ax / 6) % 2 === 0;
    const col = stripe ? s.color : '#fbf7ff';
    const shade = stripe ? s.shade : '#d6d2e0';
    if (ay < real) {
      if (ay === 0) return s.neon || PALETTE.outline;   // neon strip marks the platform
      if (ax === 0 || ax === aw - 1) return PALETTE.outline;
      if (ay === 1) return stripe ? s.light : '#ffffff';
      return ay === real - 1 ? shade : col;
    }
    const sx = ax % 6, d = ay - real;
    if (d === 0) return shade;
    if (d === 1 && sx >= 1 && sx <= 4) return shade;
    if (d === 2 && sx >= 2 && sx <= 3) return PALETTE.outline;
    return null;
  },

  steel(ax, ay, aw, ah) {                                // riveted vault plating
    if (ax === 0 || ay === 0 || ax === aw - 1 || ay === ah - 1) return PALETTE.outline;
    if (ax === 1 || ay === 1) return DN(PALETTE.crateLight, NEON.cyanDim);
    if (ax === aw - 2 || ay === ah - 2) return PALETTE.crateDark;
    if (Util.mod(ax, 6) === 3 && Util.mod(ay, 6) === 3) return NEON.cyan;
    return PALETTE.crate;
  },

  hover(ax, ay, aw) {                                    // moving hover platform deck
    if (ax === 0 || ax === aw - 1 || ay === 5) return NEON.ink;
    if (ay === 0) return NEON.cyan;
    if (ay <= 3) return (Util.mod(ax, 8) === 4 && ay === 2) ? NEON.cyan : NEON.purple;
    return Math.floor(ax / 2) % 2 ? NEON.pink : NEON.navy;
  },
};

/** 16-bit tile names for each terrain style: [top row, rows below]. */
const TILE_STYLE = {
  lane: ['lane_top', 'lane_fill'],
  grass: ['grass_top', 'grass_fill'],
  street: ['street_top', 'street_fill'],
  wall: ['stone_block', 'stone_block'],
  crate: ['crate', 'crate'],
  girder: ['girder', 'girder'],
  steel: ['steel', 'steel'],
  brick: ['brick', 'brick'],
};
const AWNING_TILES = ['awning_red', 'awning_blue', 'awning_green', 'awning_gold'];

/** Cracks on a damaged crate or vending machine: more hits, more cracks. */
function drawCracks(ctx, s) {
  const max = CONFIG.breakables[s.style];
  if (!max || s.hp === undefined || s.hp >= max) return;
  const dmg = max - s.hp, T = CONFIG.tile;
  const cells = s.style === 'crate' ? Math.max(1, Math.round(s.h / T)) : 1;
  ctx.fillStyle = s.style === 'crate' ? '#2a160a' : '#1b1233';
  for (let c = 0; c < cells; c++) {
    const top = s.y + c * (s.style === 'crate' ? T : 0), h = s.style === 'crate' ? T : s.h;
    for (let k = 0; k < dmg * (s.style === 'crate' ? 2 : 3); k++) {    // jagged cracks from random points
      let x = s.x + 6 + Util.hash(Math.round(s.x) + k * 7, c + 31) * (s.w - 12);
      let y = top + 6 + Util.hash(Math.round(s.x) + k * 13, c + 57) * (h - 12);
      for (let i = 0; i < (s.style === 'crate' ? 6 : 9); i++) {
        ctx.fillRect(Math.round(x / 3) * 3, Math.round(y / 3) * 3, 3, 3);
        x += (Util.hash(k * 5 + i, Math.round(s.x)) < 0.5 ? -3 : 3);
        y += 3;
        if (y > top + h - 6) break;
      }
    }
  }
}

/** A sturdy wooden deck of thick boards (the old steel girders, now in wood). */
function drawWoodDeck(ctx, s) {
  const x = Math.round(s.x), y = Math.round(s.y), w = Math.round(s.w), h = Math.round(s.h);
  ctx.fillStyle = '#3a2414'; ctx.fillRect(x, y, w, h);                  // dark outline
  const rows = Math.max(1, Math.round((h - 6) / 15));
  const bh = (h - 6) / rows;
  for (let r = 0; r < rows; r++) {
    const by = Math.round(y + 3 + r * bh), bhh = Math.round(bh) - 3;
    ctx.fillStyle = r % 2 ? '#b47a3e' : '#c58b4a';
    ctx.fillRect(x + 3, by, w - 6, bhh);
    ctx.fillStyle = r % 2 ? '#c8904f' : '#dca263';                       // light top edge of each board
    ctx.fillRect(x + 3, by, w - 6, 3);
    ctx.fillStyle = '#8a5a30';                                          // wood grain
    for (let gx = x + 9 + (r * 17) % 23; gx < x + w - 12; gx += 23) ctx.fillRect(gx, by + Math.round(bhh / 2), 9, 3);
    ctx.fillStyle = '#3a2414';                                          // board joints and nails
    const off = (r % 2) * 24;
    for (let jx = x + 48 + off - 24; jx < x + w - 6; jx += 48) {
      if (jx <= x + 6) continue;
      ctx.fillRect(jx, by, 3, bhh);
      ctx.fillRect(jx - 6, by + 3, 3, 3); ctx.fillRect(jx + 6, by + 3, 3, 3);
    }
  }
  ctx.fillStyle = '#f0c888'; ctx.fillRect(x + 3, y + 3, w - 6, 3);       // sunlit top: you can stand here
}

function drawSolid(ctx, s) {
  if (s.style === 'none') return;
  if (s.style === 'vending') { ctx.drawImage(s.sprite, s.x, s.y); return; }
  const T = CONFIG.tile;
  if (s.style === 'awning') {
    A16.tileRect(ctx, A16.tile(AWNING_TILES[(s.variant || 0) % 4]), s.x, s.y, s.w, s.h + 12, s.x);
    return;
  }
  if (s.style === 'plank') {                               // wooden one-way plank on two little legs
    const n = Math.max(1, Math.round(s.w / T));
    for (let i = 0; i < n; i++) {
      const name = n === 1 ? 'plank_mid' : i === 0 ? 'plank_left' : i === n - 1 ? 'plank_right' : 'plank_mid';
      ctx.drawImage(A16.tile(name), s.x + i * T, s.y);
    }
    return;
  }
  if (s.style === 'girder') { drawWoodDeck(ctx, s); return; }   // (girders are wooden decks now)
  const ground = s.kind === 'ground';
  if (ground) {                                            // grass and cobbles, cut from the print
    A16.tileRect(ctx, A16.pr('ground_strip'), s.x, s.y, s.w, s.h, 0);
    ctx.fillStyle = '#0c1024';                              // dark outline where the ground drops into a canal
    if (s.gapLeft) ctx.fillRect(s.x, s.y, 4, s.h);
    if (s.gapRight) ctx.fillRect(s.x + s.w - 4, s.y, 4, s.h);
    return;
  }
  if (s.style === 'wall') {                                // the print's raised stone pillar, fitted to the block
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(A16.pr('pillar'), s.x, s.y, s.w, Math.max(s.h, 48));
    ctx.restore();
    return;
  }
  if (s.style === 'crate' || s.style === 'brick') {
    const img = A16.pr(s.style === 'crate' ? 'tile_crate' : 'tile_brick');
    for (let ty = s.y; ty < s.y + s.h; ty += T) for (let tx = s.x; tx < s.x + s.w; tx += T) ctx.drawImage(img, tx, ty, T, T);
    return;
  }
  const [top, fill] = TILE_STYLE[s.style] || TILE_STYLE.wall;
  A16.tileRect(ctx, A16.tile(top), s.x, s.y, s.w, Math.min(s.h, T), s.x);
  if (s.h > T) A16.tileRect(ctx, A16.tile(fill), s.x, s.y + T, s.w, s.h - T, s.x);
}


/* --- 6g. Landmarks ---------------------------------------------------- */
/** Mount Fuji: a broad cone with a jagged snow cap and soft blue slopes. */
function buildFuji() {
  const w = 150, h = 62;
  return Art.upscale(Art.grid(w, h, (x, y) => {
    const cx = 75, half = 6 + y * 1.12 + (y > 40 ? (y - 40) * 0.5 : 0);   // flat top, widening slopes
    if (Math.abs(x - cx) > half) return null;
    const snowLine = 17 + Math.round(Math.sin(x * 0.9) * 2 + Math.sin(x * 0.37) * 3);
    const left = x < cx;
    if (y <= snowLine) {
      if (Math.abs(x - cx) > half - 1) return '#c9d6f2';
      return left ? '#ffffff' : '#e3ebfa';
    }
    if (y <= snowLine + 2 && (x + y) % 3 === 0) return '#e3ebfa';                       // snow streaks
    if (y <= snowLine + 6 && (x % 5 === 0) && Util.hash(x, 3) < 0.6) return '#d5e0f6';
    if (Math.abs(x - cx) > half - 1) return '#6f86c4';
    return left ? '#8ea4dc' : '#7a91cf';
  }));
}

/** Tokyo Tower: a red-orange and white lattice tower with two observation decks. */
function buildTokyoTower() {
  const w = 34, h = 76, k104 = 104 / h;
  const red = '#ff5a2e', redDark = '#c8401f', white = '#f8f6ff', whiteShade = '#d8d6e6', deck = '#f2efe6', glass = '#7fb0ff', k = '#5a3a5a';
  // half-width of the tower at each row (tall, tapering, splayed legs)
  const half = (y) => (y < 8 ? 0.6 : y < 40 ? 1 + (y - 8) * 0.12 : y < 70 ? 4.9 + (y - 40) * 0.2 : 10.9 + (y - 70) * 0.18);
  const band = (y) => Math.floor((y - 8) / 6) % 2 === 0;           // alternating aviation bands
  return Art.upscale(Art.grid(w, h, (x, yy) => {
    const y = Math.floor(yy * k104);
    const cx = 16.5, d = Math.abs(x - cx);
    if (y < 8) return x === 16 || x === 17 ? (y < 3 ? white : red) : null;          // antenna
    // observation decks
    if (y >= 38 && y <= 43 && d <= 7) {
      if (y === 38 || y === 43) return k;
      if (y === 40 || y === 41) return x % 2 ? glass : deck;
      return deck;
    }
    if (y >= 24 && y <= 27 && d <= 4) return y === 24 || y === 27 ? k : y === 25 ? glass : deck;
    const hw = half(y);
    if (d > hw) return null;
    const legGap = y > 78 ? (y - 78) * 0.42 : 0;                    // arch between the legs
    if (d < legGap && y > 80) return null;
    const edge = d > hw - 1;
    // lattice: diagonal bracing
    const lattice = (Math.floor(x + y) % 4 === 0) || (Math.floor(x - y + 64) % 4 === 0);
    const c = band(y) ? (edge ? redDark : red) : (edge ? whiteShade : white);
    if (!edge && !lattice && y > 12 && d > 1) return null;          // see-through lattice
    return c;
  }));
}

/* --- 6h. Night city pieces ------------------------------------------- */
/** Far towers: dark silhouettes with a few lit windows and red aircraft lights (seamless). */
function buildTowers(seed, w, h, colors, litRate) {
  const rnd = Util.rng(seed);
  const blocks = [];
  let x = 0;
  while (x < w) {
    const bw = Math.min(10 + Math.floor(rnd() * 22), w - x);
    blocks.push({ x, w: bw, h: Math.floor(h * (0.3 + rnd() * 0.7)), ant: rnd() < 0.35, step: rnd() < 0.3 });
    x += bw + Math.floor(rnd() * 3);
  }
  const lights = [];
  const img = Art.grid(w, h, (px, py) => {
    for (const b of blocks) {
      if (px < b.x || px >= b.x + b.w) continue;
      let top = h - b.h;
      const lx = px - b.x, mid = Math.floor(b.w / 2);
      if (b.ant && lx === mid && py >= top - 9 && py < top) return colors.edge;
      if (b.step && (lx < 2 || lx >= b.w - 2) && py < top + 5) return null;
      if (py < top) return null;
      if (py === top || (b.step && py === top + 5)) return colors.edge;
      if (lx >= 2 && lx < b.w - 2 && lx % 3 !== 0 && (py - top) % 4 === 2) {
        const r = Util.hash(px * 3 + seed, py);
        if (r < litRate * 0.65) return colors.warm;
        if (r < litRate) return colors.cool;
      }
      return colors.body;
    }
    return null;
  });
  for (const b of blocks) if (b.ant) lights.push([b.x + Math.floor(b.w / 2), h - b.h - 10]);
  return { img: Art.upscale(img), lights: lights.map(([lx, ly]) => [lx * CONFIG.scale, ly * CONFIG.scale]) };
}

/** Distant rooftop neon: small signs on the skyline that glow. */
function buildRooftopSigns(seed, w, count) {
  const rnd = Util.rng(seed);
  const cols = [NEON.pink, NEON.cyan, NEON.red, NEON.gold];
  return Array.from({ length: count }, (_, i) => ({
    x: Math.floor((i / count) * w + rnd() * 40) * CONFIG.scale,
    yOff: Math.floor(rnd() * 30) * CONFIG.scale,
    w: (6 + Math.floor(rnd() * 8)) * CONFIG.scale,
    h: (3 + Math.floor(rnd() * 3)) * CONFIG.scale,
    vertical: rnd() < 0.4,
    color: cols[Math.floor(rnd() * cols.length)],
    phase: rnd() * 10,
    flicker: rnd() < 0.3,
  }));
}

/* ---------------------------------------------------------------------
 * 8. BACKGROUND — sky, sun, parallax mountains, city, clouds, town
 * ------------------------------------------------------------------- */
const SKY_THEMES = {
  day: {
    bands: ['#2f7fe0', '#3b8deb', '#4a9cf2', '#5aaaf6', '#6cb8fa', '#80c6fc', '#96d3fe', '#b0e0ff'],
    mountains: { body: '#a3b4ea', edge: '#c7d3f7', shade: '#8a9ddc' },
    sunY: 48,
  },
  dusk: {
    bands: ['#2a1f5e', '#40287a', '#63358a', '#8a4290', '#b8567e', '#e0706a', '#f39a5e', '#ffc06a'],
    mountains: { body: '#7a5a9e', edge: '#a07ab8', shade: '#5e4688' },
    sunY: 200,
  },
  dayBoss: {
    bands: ['#2f6fd8', '#3d80e4', '#4d92ee', '#62a4f4', '#78b6f8', '#91c6fb', '#acd5fd', '#c9e4ff'],
    mountains: { body: '#9fb0e6', edge: '#c3cff5', shade: '#8798d8' },
    sunY: 70,
  },
  // Neon Tokyo: midnight navy sky that warms to a purple city glow at the horizon.
  night: {
    night: true,
    bands: ['#07081a', '#0a0c22', '#0d1028', '#11152e', '#161a3a', '#1c1e44', '#25264b', '#33285a'],
    glow: NEON.pink, moonY: 52, stars: 70,
  },
  nightBoss: {
    night: true,
    bands: ['#07081a', '#0b0a20', '#120d2a', '#1a1034', '#25123c', '#331544', '#45184a', '#5a1c4c'],
    glow: NEON.red, moonY: 90, stars: 40,
  },
};

/** World 2: sky and misty far bamboo, distant landmarks, then nearer bamboo (each at its own parallax). */
class BambooBackground {
  constructor(theme) {
    this.arena = theme === 'bambooArena';
    this.levelWidth = CONFIG.width;
    this.back = up2(A16.pr(this.arena ? 'bb_arena_bg' : 'bb_back'));
    this.mid = up2(A16.pr('bb_mid'));
    this.landmarks = this.arena ? [] : [
      { img: up2(A16.pr('bb_lm_falls')), x: 132 * T, y: 70 },
      { img: up2(A16.pr('bb_lm_pagoda')), x: 172 * T, y: 96 },
    ];
    this.t = 0;
  }

  update(dt) { this.t += dt; }

  tile(ctx, img, camX, k) {
    const off = -Util.mod(Math.round(camX * k), img.width);
    for (let x = off; x < CONFIG.width; x += img.width) ctx.drawImage(img, x, 0);
  }

  draw(ctx, camX) {
    if (this.arena) { ctx.drawImage(this.back, 0, 0); return; }
    this.tile(ctx, this.back, camX, 0.08);
    for (const l of this.landmarks) {
      const x = Math.round((l.x - camX - CONFIG.width / 2) * 0.22 + CONFIG.width / 2 - l.img.width / 2);
      if (x > -l.img.width && x < CONFIG.width) ctx.drawImage(l.img, x, l.y);
    }
    this.tile(ctx, this.mid, camX, 0.4);
  }

  drawForeground() {}
}

class Background {
  constructor(groundY, theme = 'day') {
    const { width: W, height: H } = CONFIG;
    this.groundY = groundY;
    this.theme = SKY_THEMES[theme] || SKY_THEMES.day;

    // Banded sky: a classic 16-bit look instead of a smooth gradient.
    const bands = this.theme.bands;
    const [sky, sctx] = Art.canvas(W, H);
    const bandH = Math.ceil(groundY / bands.length);
    bands.forEach((c, i) => { sctx.fillStyle = c; sctx.fillRect(0, i * bandH, W, bandH); });
    sctx.fillStyle = bands[bands.length - 1];
    sctx.fillRect(0, bands.length * bandH, W, H);
    for (let i = 1; i < bands.length; i++) {
      sctx.fillStyle = bands[i];
      for (let x = 0; x < W; x += 6) sctx.fillRect(x + ((i % 2) * 3), i * bandH - 3, 3, 3);
    }
    this.sky = sky;
    if (this.theme.night) { this.buildNight(groundY); return; }
    // the backdrop from the concept print (sky, Fuji, Tokyo Tower, neon city, temples, castle)
    const src = ASSETS16.meta.print.bg_scene;
    const bh = groundY + 4, bw = Math.round(src[0] * bh / src[1]);
    this.scene = A16.prScaled('bg_scene', bw, bh);
    this.levelWidth = CONFIG.width;
    const cloudArt = [0, 1, 2, 3].map((i) => A16.layer(`bg_cloud_${i}`));
    const rnd = Util.rng(42);
    this.cloudSpan = W + 500;
    this.clouds = Array.from({ length: 4 }, (_, i) => {
      const far = true;
      return {
        sprite: cloudArt[i % 4],
        x: (i / 4) * this.cloudSpan + rnd() * 80,
        y: 10 + rnd() * 50,
        parallax: far ? 0.06 + rnd() * 0.04 : 0.16 + rnd() * 0.14,
        drift: far ? 3 + rnd() * 3 : 7 + rnd() * 10,
        far,
      };
    });
    this.flock = Array.from({ length: 4 }, (_, i) => ({
      x: i * 260 + rnd() * 100, y: 60 + rnd() * 90, speed: 30 + rnd() * 20, phase: rnd() * 6,
    }));
  }

  /** Night-city layers: stars, moon, far towers, neon skyline, dark town, haze. */
  buildNight(groundY) {
    const { width: W, height: H } = CONFIG;
    const S = CONFIG.scale;
    const sctx = this.sky.getContext('2d');
    const rnd = Util.rng(1234);
    for (let i = 0; i < this.theme.stars; i++) {
      const x = Math.floor(rnd() * W / S) * S, y = Math.floor(rnd() * (groundY * 0.5) / S) * S;
      sctx.fillStyle = rnd() < 0.15 ? '#cfd2ff' : rnd() < 0.5 ? NEON.muted : NEON.line;
      sctx.fillRect(x, y, S, S);
    }
    // horizon city glow (stepped, not blurred)
    const n = parseInt(this.theme.glow.slice(1), 16);
    const rgb = `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
    for (let i = 0; i < 6; i++) {
      sctx.fillStyle = `rgba(${rgb}, ${0.035 + i * 0.018})`;
      sctx.fillRect(0, groundY - 260 + i * 36, W, H);
    }
    this.moon = Art.upscale(Art.grid(16, 16, (x, y) => {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d > 7) return null;
      if (Math.hypot(x - 10.5, y - 5.5) < 6.2) return d > 6 ? NEON.line : null;   // crescent cut-out
      return d > 6 ? '#cfd2ff' : (x + y) % 5 === 0 ? '#b9bce8' : '#e8e6f5';
    }));
    this.starTwinkle = Array.from({ length: 10 }, () => ({ x: Math.floor(rnd() * W / S) * S, y: Math.floor(rnd() * 130 / S) * S, p: rnd() * 6 }));

    const far = buildTowers(31, 640, 110, { body: '#141838', edge: '#23285a', warm: NEON.farWarm, cool: NEON.farCyan }, 0.12);
    const near = buildTowers(57, 640, 90, { body: '#1a1d42', edge: '#2e3266', warm: '#7a6438', cool: '#1e6a74' }, 0.18);
    this.farTowers = far.img; this.farLights = far.lights;
    this.nearTowers = near.img; this.nearLights = near.lights;
    this.roofSigns = buildRooftopSigns(88, 640, 9);
    this.midTown = Art.nightly(() => buildMidTown());
    this.foreground = Art.nightly(() => buildForeground());
    // haze streaks that drift slowly across the skyline
    this.haze = Array.from({ length: 5 }, (_, i) => ({
      x: i * 300 + rnd() * 120, y: groundY - 230 + rnd() * 140, w: 180 + Math.floor(rnd() * 160), drift: 4 + rnd() * 5,
    }));
    this.clouds = []; this.flock = [];
  }

  update(dt) {
    for (const c of this.clouds) c.x += c.drift * dt;
    for (const b of this.flock) b.x += b.speed * dt;
    if (this.haze) for (const h of this.haze) h.x += h.drift * dt;
  }

  /** Red aircraft-warning lights on tower antennas (slow blink). */
  drawAntennaLights(ctx, camX, factor, y, lights, width, time) {
    const offset = -Util.mod(Math.round(camX * factor), width);
    const S = CONFIG.scale;
    lights.forEach(([lx, ly], i) => {
      if (Math.sin(time * 2 + i * 1.7) < 0.2) return;
      for (let x = offset; x < CONFIG.width; x += width) {
        ctx.fillStyle = NEON.red;
        ctx.fillRect(x + lx, y + ly, S, S);
        Art.drawGlow(ctx, NEON.red, x + lx, y + ly, S, S, 0.5, 9);
      }
    });
  }

  drawRoofSigns(ctx, camX, factor, baseY, time) {
    const width = 640 * CONFIG.scale;
    const offset = -Util.mod(Math.round(camX * factor), width);
    for (const s of this.roofSigns) {
      const on = !s.flicker || Math.sin(time * 13 + s.phase) > -0.85 || Math.sin(time * 0.7 + s.phase) > 0;
      const w = s.vertical ? s.h : s.w, h = s.vertical ? s.w : s.h;
      for (let x = offset; x < CONFIG.width + width; x += width) {
        const sx = x + s.x, sy = baseY + s.yOff;
        if (sx > CONFIG.width + 40 || sx + w < -40) continue;
        ctx.fillStyle = NEON.ink;
        ctx.fillRect(sx - 3, sy - 3, w + 6, h + 6);
        ctx.globalAlpha = on ? 0.9 : 0.25;
        ctx.fillStyle = s.color;
        ctx.fillRect(sx, sy, w, h);
        ctx.globalAlpha = 1;
        if (on) Art.drawGlow(ctx, s.color, sx, sy, w, h, 0.45, 18);
      }
    }
  }

  drawHaze(ctx, camX) {
    ctx.fillStyle = 'rgba(140, 143, 184, 0.06)';
    const span = CONFIG.width + 600;
    for (const h of this.haze) {
      const x = Math.round((Util.mod(h.x - camX * 0.12, span) - 300) / 3) * 3;
      const y = Math.round(h.y / 3) * 3;
      ctx.fillRect(x, y, h.w, 6);
      ctx.fillRect(x + 30, y + 6, h.w - 60, 3);
      ctx.fillRect(x - 24, y + 3, 24, 3);
    }
  }

  drawNight(ctx, camX, time) {
    const gy = this.groundY;
    ctx.drawImage(this.sky, 0, 0);
    const S = CONFIG.scale;
    for (const t of this.starTwinkle) {
      if (Math.sin(time * 1.6 + t.p * 4) > 0.6) { ctx.fillStyle = '#e8e6f5'; ctx.fillRect(t.x, t.y, S, S); }
    }
    ctx.drawImage(this.moon, 760, this.theme.moonY);
    const farY = gy - this.farTowers.height - 120;
    this.drawLayer(ctx, this.farTowers, camX, 0.06, farY);
    this.drawAntennaLights(ctx, camX, 0.06, farY, this.farLights, this.farTowers.width, time);
    this.drawHaze(ctx, camX);
    const nearY = gy - this.nearTowers.height - 54;
    this.drawLayer(ctx, this.nearTowers, camX, 0.18, nearY);
    this.drawAntennaLights(ctx, camX, 0.18, nearY, this.nearLights, this.nearTowers.width, time + 1);
    this.drawRoofSigns(ctx, camX, 0.18, nearY + 30, time);
    this.drawLayer(ctx, this.midTown, camX, 0.42, gy - this.midTown.height + 6);
    // atmospheric depth: a thin dark veil over the far layers
    ctx.fillStyle = 'rgba(10, 12, 30, 0.18)';
    ctx.fillRect(0, 0, CONFIG.width, gy);
  }

  /** Draw a horizontally repeating layer with parallax. */
  drawLayer(ctx, image, camX, factor, y) {
    const offset = -Util.mod(Math.round(camX * factor), image.width);
    for (let x = offset; x < CONFIG.width; x += image.width) ctx.drawImage(image, x, y);
  }

  drawClouds(ctx, camX, far) {
    for (const c of this.clouds) {
      if (c.far !== far) continue;
      const x = Util.mod(c.x - camX * c.parallax, this.cloudSpan) - 250;
      ctx.drawImage(c.sprite, Math.round(x), Math.round(c.y));
    }
  }

  drawFlock(ctx, camX, time) {
    ctx.fillStyle = '#4a4f8a';
    const span = CONFIG.width + 200;
    for (const b of this.flock) {
      const x = Math.round((Util.mod(b.x - camX * 0.3, span) - 100) / 3) * 3;
      const y = Math.round((b.y + Math.sin(time * 1.3 + b.phase) * 8) / 3) * 3;
      const up = Math.sin(time * 10 + b.phase) > 0;
      ctx.fillRect(x, y, 3, 3);                                  // body
      ctx.fillRect(x - 6, y + (up ? -3 : 3), 3, 3);              // wings
      ctx.fillRect(x + 6, y + (up ? -3 : 3), 3, 3);
      ctx.fillRect(x - 3, y, 3, 3);
      ctx.fillRect(x + 3, y, 3, 3);
    }
  }

  draw(ctx, camX, time) {
    if (this.theme.night) { this.drawNight(ctx, camX, time); return; }
    const gy = this.groundY, img = this.scene;
    ctx.fillStyle = '#2f7fe6';
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    // the whole skyline slides across once over the length of the level
    const span = img.width - CONFIG.width;
    const k = this.levelWidth > CONFIG.width ? Util.clamp(camX / (this.levelWidth - CONFIG.width), 0, 1) : 0.5;
    ctx.drawImage(img, -Math.round(span * k), gy - img.height + 4);
    this.drawClouds(ctx, camX, true);
    ctx.fillStyle = 'rgba(214, 230, 255, 0.32)';          // light haze: pushes the backdrop into the distance
    ctx.fillRect(0, 0, CONFIG.width, gy + 4);
  }

  drawForeground() {}             // (the 16-bit village has no foreground layer)
}


/* ---------------------------------------------------------------------
 * 9. LEVEL — plain data in, collision boxes + pre-rendered art out
 * ------------------------------------------------------------------- */
const T = CONFIG.tile;

/**
 * Level data uses tile units (1 tile = 48px). "up" values are measured
 * in tiles above the street surface.
 *   ground:     [fromTile, toTile, 'street' | 'grass']   (gaps = canals)
 *   platforms:  [tileX, topUp, widthTiles, heightTiles, style, legs?]
 *               one-way styles (jump up through them): plank
 *   pillars:    [tileX, topUp]        crate columns standing in a canal
 *   vending:    [tileX, colour]       solid low obstacles
 *   buildings:  [type, tileX, style]  shops get a one-way awning and a
 *                                     walkable roof; apartments a roof
 *   movers:     moving hover platforms (one-way)
 *   koban / omamori / tsuru:  [tileX, up]  coins, rare charms, paper cranes
 *   enemies:    [type, tileX, up, rangeTiles]   walker | drone | hopper | lantern
 *   secrets:    covers that turn see-through when Clanker walks behind
 */
const LEVELS = {
  tokyo: {
    title: 'SAKURA VILLAGE',
    village: true,
    subtitle: 'WORLD 1 - STAGE 1',
    hudName: 'WORLD 1-1',
    widthTiles: 200,
    groundY: CONFIG.height - 2 * T,   // 444
    spawnTile: 3.5,
    ground: [
      [0, 30, 'lane'], [32, 50, 'lane'], [53, 75, 'grass'], [81, 104, 'street'],
      [107, 125, 'lane'], [129, 135, 'lane'], [142, 150, 'grass'], [153, 158, 'grass'],
      [161, 200, 'lane'],
    ],
    platforms: [
      // A — starting street
      [19, 1, 1, 1, 'crate'], [20, 1, 1, 1, 'crate'],
      [25, 1, 1, 1, 'crate'],
      // B — first canals and the park
      [35, 1, 1, 1, 'crate'],
      [36, 2, 1, 2, 'crate'],
      [38, 4, 4, 1, 'girder', true],
      [45.75, 1, 1, 1, 'crate'],
      [60, 3, 2, 1, 'girder', true],
      [62.5, 6, 3, 0.25, 'plank'],          // hidden inside the cherry canopy
      [70, 1, 1, 1, 'crate'],
      // C — shopping street and apartments
      [116, 3, 2, 1, 'girder', true],
      [119, 5, 2, 1, 'girder', true],
      [122, 1, 1, 1, 'crate'],
      // Crawlspaces: low tables only a shrunken Clanker fits under
      // Low crawlspaces: just tall enough for Clanker to squeeze under
      [56.2, 2.3, 2.5, 1, 'girder', true],
      [110.5, 2.3, 3, 1, 'girder', true],
      [165.8, 2.3, 2.5, 1, 'girder', true],
      // D — challenge section
      [145, 2, 1, 2, 'crate'],
      [147, 1, 1, 1, 'crate'],
      [155, 2, 1, 2, 'crate'],
      // E — home stretch
      [170, 1, 1, 1, 'crate'], [171, 1, 1, 1, 'crate'],
      [186, 1, 1, 1, 'crate'],
      [187, 2, 1, 2, 'crate'],
    ],
    pillars: [[127, 1]],
    vending: [[9, 'red'], [10.25, 'blue'], [101, 'white'], [102.25, 'red'], [164, 'blue']],
    buildings: [
      // Kept simple: only the buildings you can jump on, plus the shrine, with open sky between them
      ['shop', 11, 0],
      ['shrine', 66.8, 0],
      ['shop', 83, 1], ['shop', 87.5, 3], ['shop', 92, 0], ['shop', 96.5, 2],
      ['apartment', 108, 1],
      ['shop', 172, 3], ['apartment', 177, 2],
    ],
    walls: [
      [1, 5, 'wood'], [106, 112.5, 'block'], [142.5, 149.5, 'wood'], [176, 182, 'block'],
    ],
    // Just two pairs of poles, each with one string of lanterns
    poles: [84, 96, 166, 178],
    decor: [
      ['pine', 4.3, 0], ['paddy', 6.5, 0], ['scarecrow', 7.6, 0], ['persimmon', 21.8, 0],
      ['sakura', 48.9, 0], ['torii', 54.4, 0], ['sakura', 55, 0], ['stoneLantern', 59, 0], ['nobori', 59.9, 0],
      ['tree', 71.3, 0], ['bamboo', 73.8, 0],
      ['paddy', 113.6, 0], ['persimmon', 125.4, 0], ['paddy', 130.6, 0],
      ['bamboo', 142.9, 0], ['stoneLantern', 144.2, 0], ['sakura', 155.6, 0], ['bamboo', 157.7, 0],
      ['persimmon', 167.4, 0], ['paddy', 183.2, 0], ['sakura', 190, 0], ['sakura', 196, 0], ['bench', 197.3, 0],
    ],
    movers: [
      { tx: 75.25, up: 0.5, w: 2, axis: 'x', range: 3.5, period: 3.4, phase: 0 },
      { tx: 104.5, up: 1, w: 2, axis: 'y', range: 4.5, period: 4.2, phase: 0 },
      { tx: 135.3, up: 0.5, w: 2, axis: 'x', range: 1.7, period: 2.6, phase: 0.5 },
      { tx: 139.5, up: 0.5, w: 2, axis: 'y', range: 2.5, period: 2.4, phase: 0 },
    ],
    koban: [
      // A
      [9.6, 2.6], [10.85, 2.6], [12, 3.1], [13, 3.1], [14, 3.1],
      [30.3, 1.8], [31, 2.5], [31.7, 1.8],
      [0.5, 0.5], [1.9, 0.5],                            // secret: hedge
      // B
      [38.5, 4.6], [39.5, 4.6], [40.5, 4.6], [41.5, 4.6],
      [50.8, 2], [51.5, 2.6], [52.2, 2],
      [63, 6.6], [65, 6.6],                              // secret: canopy
      [77, 2], [79, 2],
      // C
      [84.5, 3.1], [89, 3.1], [93.5, 3.1],
      [85, 5.5], [86, 5.5], [90, 5.5], [94.5, 5.5],
      [98.7, 5.5],                                       // secret: billboard
      [105.5, 3], [109, 4.6], [110.5, 4.6], [112, 4.6],
      [119.5, 5.6], [120.5, 5.6],
      // D
      [127.5, 2.2], [137, 2], [140.5, 3.5], [151.5, 2.4], [159.5, 2.4],
      // E
      [174, 3.1], [178.5, 4.6], [180, 4.6], [181.5, 4.6],
      // Gadget rewards
      [56.8, 0.35], [57.45, 0.35], [58.1, 0.35],         // Mini-Ray crawlspaces
      [111.2, 0.35], [112, 0.35], [112.8, 0.35],
      [166.4, 0.35], [167.7, 0.35],
      [122.5, 5.6],                                      // jump off the high girder
      [70, 3.4], [71, 3.8], [72, 3.4],                   // precise jump in the park
      [136.2, 3.6], [137.2, 3.9],                        // jump from the moving platform
    ],
    // Rare charms: one inside each secret area
    omamori: [[1.2, 0.6], [64, 6.7], [99.8, 5.6]],
    // Paper cranes in the hardest optional spots
    tsuru: [
      [123.5, 5.6],          // a long jump off the high girder
      [167.05, 0.4],         // last crawlspace (Mini-Ray)
      [140.5, 7.6],          // high over the hover platforms (lift + jump + Jet Pack)
      [111, 7.6],            // above the apartment roof (a perfect jump)
    ],
    // FIRE ORBS (power-up): the katana catches fire and flings flame waves
    fireOrbs: [[23, 2.2], [91.5, 1.1], [147.5, 2.5]],
    // ICE ORBS: only work once the katana is on fire (they look faint until then)
    iceOrbs: [[34, 1.2], [114.5, 1.1], [175.5, 1.2]],
    // Makibishi spike strips: [tileX, widthTiles]
    spikes: [],                    // (no spike strips any more)
    // Loose roof tiles that fall on a rhythm: [tileX, phase 0-1]
    droppers: [[131, 0], [163, 0.3], [169.2, 0.65]],
    // Strings of paper lanterns between these poles
    lanternSpans: [[84, 96], [166, 178]],
    secrets: [
      { type: 'hedge', tx: 0, up: 0, w: 2.6, h: 2 },
      { type: 'canopy', tx: 61.6, up: 4.6, w: 5.2, h: 3.4 },
      { type: 'billboard', tx: 98.2, up: 4.94, w: 2.4, h: 2.4 },
    ],
    enemies: [
      ['walker', 16.6, 0, 1.6], ['drone', 26, 2.6, 1.2],
      ['walker', 40.5, 4, 1.8], ['drone', 51.5, 2.6, 0.8], ['hopper', 64, 0, 2], ['walker', 69, 0, 1.6],
      ['walker', 89.5, 0, 2.2], ['walker', 95, 0, 2], ['drone', 99.5, 3.2, 1], ['hopper', 117.5, 0, 1.2],
      ['drone', 132, 2.6, 1.2], ['hopper', 157, 0, 0.6],
      ['walker', 174.5, 0, 1.8], ['walker', 181, 0, 2], ['drone', 188, 2.8, 1.2],
      ['lantern', 24, 0], ['lantern', 71.8, 0], ['lantern', 100.5, 0], ['lantern', 183.2, 0],
    ],
    checkpoints: [82.5, 143],
    goalTile: 192,
  },

  // World 1 boss arena, one screen wide, at dusk
  tokyoBoss: {
    title: 'VENDO-TRON',
    subtitle: 'WORLD 1 - BOSS',
    hudName: 'WORLD 1-B',
    theme: 'dayBoss',
    widthTiles: 20,
    groundY: CONFIG.height - 2 * T,
    spawnTile: 1,
    walkableRoofs: false,       // no safe hiding spots on the rooftops
    awnings: false,             // ...or on shop awnings (shots would fly over the boss)
    village: true,
    ground: [[0, 20, 'lane']],
    platforms: [
      [2, 2, 3, 0.25, 'plank'],
      [15, 2, 3, 0.25, 'plank'],
      [8.5, 4.5, 3, 0.25, 'plank'],
    ],
    pillars: [],
    vending: [],
    buildings: [['shop', 0.5, 2], ['house', 5, 3], ['apartment', 10, 1], ['shop', 16, 1]],
    walls: [[5, 9.5, 'block']],
    poles: [4.5, 15.5],
    decor: [['nobori', 0.5, 0], ['cone', 1.6, 0], ['stoneLantern', 9.8, 0], ['pot', 15.3, 0], ['nobori', 19.5, 0]],
    koban: [[2.6, 2.9], [17.4, 2.9]],
    tsuru: [[10.7, 5.3]],
    fireOrbs: [[3.5, 2.7], [16.5, 2.7]],
    iceOrbs: [],
    lanternSpans: [[4.5, 15.5]],
    boss: { tx: 15 },
  },
  // ---- WORLD 2: BAMBOO FOREST (generated from the level design; scenery is pre-painted: 'prebaked')
  bamboo: {"title": "BAMBOO FOREST", "subtitle": "WORLD 2 - STAGE 1", "hudName": "WORLD 2-1", "theme": "bamboo", "prebaked": "bb_stage", "widthTiles": 200, "groundY": CONFIG.height - 2 * T, "spawnTile": 1, "walkableRoofs": false, "awnings": false, "ground": [[0, 29, "forest"], [31, 56, "forest"], [59, 72, "forest"], [75, 102, "forest"], [106, 112, "forest"], [118, 121, "forest"], [127, 131, "forest"], [140, 176, "forest"], [178, 200, "forest"]], "pits": [[56, 59], [72, 75], [176, 178]], "platforms": [[9, 2, 3, 0.5, "deck"], [24.3, 2.5, 2, 0.5, "deck"], [36, 2, 3, 0.5, "deck"], [46, 2, 3, 0.5, "deck"], [50, 3.5, 3, 0.5, "deck"], [54, 5, 3, 0.5, "deck"], [58, 6.5, 3, 0.5, "deck"], [63, 6.5, 3, 0.5, "deck"], [68, 4.5, 2, 0.5, "deck"], [61.5, 1.5, 2, 0.5, "deck"], [78, 2.5, 3, 0.5, "deck"], [83, 4, 3, 0.5, "deck"], [93, 1.5, 2, 0.5, "deck"], [101.5, 0, 5, 0.3, "bridge"], [119, 2.5, 1.5, 0.7, "ledge"], [122.5, 0.4, 1, 2.9, "rock"], [124.5, 0.8, 1, 3.3, "rock"], [126, 0.4, 1, 2.9, "rock"], [133.9, 3.4, 1.5, 0.7, "ledge"], [135.2, 0.8, 3.6, 3.3, "rock"], [138.9, 2.4, 1.1, 4.9, "rock"], [150, 1, 3, 1, "stone"], [153, 2, 3, 2, "stone"], [156, 3, 4, 3, "stone"], [163, 4, 10, 0.25, "roofline"], [163, 1.8, 10, 0.25, "veranda"]], "pillars": [], "vending": [], "buildings": [], "walls": [], "poles": [], "decor": [], "crates": [[16, 1], [22, 1], [23, 1], [23, 2], [66, 1], [70, 1], [186, 1], [187, 1], [187, 2]], "itemCrates": [[17, 1, "fire"], [64.5, 7.5, "ice"], [108, 1, "fire"], [128.5, 1, "ice"], [158, 4, "fire"], [190, 1, "ice"]], "moverStyle": "raft", "movers": [{"tx": 112.5, "up": 0.4, "w": 2, "axis": "x", "range": 3.5, "period": 3.6, "phase": 0}, {"tx": 131.3, "up": 0.3, "w": 2, "axis": "y", "range": 3.0, "period": 3.2, "phase": 0}], "koban": [[4.0, 1.2, 5], [5.0, 1.73, 5], [6.0, 1.73, 5], [7.0, 1.2, 5], [9.5, 2.7, 5], [10.5, 2.7, 5], [11.5, 2.7, 5], [18.0, 1.4, 5], [19.0, 1.93, 5], [20.0, 1.93, 5], [21.0, 1.4, 5], [28.6, 1.6, 5], [30.0, 2.6, 5], [31.4, 1.6, 5], [24.8, 3.2, 5], [25.8, 3.2, 5], [37, 2.7, 5], [38, 2.7, 5], [51, 4.2, 5], [52, 4.2, 5], [55, 5.7, 5], [56, 5.7, 5], [59, 7.2, 50], [60, 7.2, 50], [61, 7.2, 50], [64, 7.2, 50], [65, 7.2, 50], [56.3, 1.5, 5], [57.5, 2.7, 5], [58.7, 1.5, 5], [72.3, 1.5, 5], [73.5, 2.7, 5], [74.7, 1.5, 5], [62, 2.2, 5], [63, 2.2, 5], [79, 3.2, 5], [80, 3.2, 5], [81, 3.2, 5], [84, 4.7, 5], [85, 4.7, 5], [88.0, 1.0, 5], [89.0, 1.53, 5], [90.0, 1.53, 5], [91.0, 1.0, 5], [102.5, 1.2, 5], [103.5, 1.2, 5], [104.5, 1.2, 5], [105.5, 1.2, 5], [112.8, 1.8, 5], [113.9, 2.55, 5], [115.0, 2.8, 5], [116.1, 2.55, 5], [117.2, 1.8, 5], [119.5, 3.2, 50], [122.9, 1.4, 5], [124.9, 1.8, 5], [126.4, 1.4, 5], [128.0, 1.2, 5], [129.0, 1.8, 5], [130.0, 1.2, 5], [134.6, 4.1, 50], [136.6, 4.7, 50], [137.6, 4.5, 50], [141.0, 1.2, 5], [142.0, 1.73, 5], [143.0, 1.73, 5], [144.0, 1.2, 5], [151, 1.8, 5], [154, 2.8, 5], [157, 3.8, 5], [158.5, 3.8, 5], [164, 4.7, 5], [166, 4.7, 5], [170, 4.7, 5], [172, 4.7, 5], [176.2, 1.4, 5], [177.0, 2.6, 5], [177.8, 1.4, 5], [181.0, 1.2, 5], [182.0, 1.73, 5], [183.0, 1.73, 5], [184.0, 1.2, 5], [187.5, 3.0, 50], [190.0, 1.2, 5], [191.0, 1.65, 5], [192.0, 1.8, 5], [193.0, 1.65, 5], [194.0, 1.2, 5]], "omamori": [[90.3, 0.6], [137.0, 1.5], [169.5, 0.45]], "tsuru": [], "enemies": [["walker", 14, 0, 2], ["drone", 26, 3.4, 2], ["walker", 35, 0, 2], ["hopper", 48, 2.7, 1.5], ["lantern", 51.5, 3.5, 2], ["walker", 64, 0, 2], ["drone", 69, 3.2, 2], ["lantern", 80, 0, 2], ["hopper", 86, 4.2, 1.5], ["walker", 95, 0, 2], ["walker", 109, 0, 2], ["hopper", 115, 2.2, 1.5], ["walker", 119.7, 0, 2], ["drone", 124.5, 3.6, 2], ["hopper", 134, 4.7, 1.5], ["lantern", 143, 0, 2], ["lantern", 157.5, 3, 2], ["walker", 162, 0, 2], ["hopper", 168, 5.4, 1.5], ["lantern", 175, 0, 2], ["lantern", 181, 0, 2], ["drone", 188.5, 3.5, 2], ["walker", 192, 0, 2]], "checkpoints": [98, 184], "droppers": [[165.5, 0.0], [170.5, 0.5]], "secrets": [{"type": "p:bb_cover_log", "tx": 88.08333333333333, "up": -0.08333333333333333, "w": 5, "h": 1.6666666666666667, "zone": [88.5, 0, 4, 1.5]}, {"type": "p:bb_cover_falls", "tx": 134.8, "up": -2, "w": 4.416666666666667, "h": 11.25, "zone": [135.4, 0.8, 3.2, 1.6]}], "goalTile": 196},
  bambooBoss: {"title": "BAMBOO SPIRIT", "subtitle": "WORLD 2 - BOSS", "hudName": "WORLD 2-B", "theme": "bambooArena", "prebaked": "bb_arena", "widthTiles": 20, "groundY": CONFIG.height - 2 * T, "spawnTile": 1, "walkableRoofs": false, "awnings": false, "ground": [[0, 20, "forest"]], "pits": [], "platforms": [[2.5, 1.8, 2, 1.8, "stump"], [9, 3.0, 2, 3.0, "stump"], [15.5, 1.8, 2, 1.8, "stump"]], "pillars": [], "vending": [], "buildings": [], "walls": [], "poles": [], "decor": [], "crates": [], "itemCrates": [[6, 1, "fire"], [13, 1, "fire"]], "moverStyle": "raft", "movers": [], "koban": [[3.5, 2.6, 5], [16.5, 2.6, 5]], "omamori": [], "tsuru": [], "enemies": [], "checkpoints": [], "droppers": [], "secrets": [], "boss": {"tx": 15, "type": "bambooSpirit"}},
  // ---- WORLD 3: HARBOR TOWN (generated from /h3/level3.py; scenery pre-painted)
  harbor: {"title": "HARBOR TOWN", "subtitle": "WORLD 3 - STAGE 1", "hudName": "WORLD 3-1", "theme": "harbor", "prebaked": "hb_stage", "sea": true, "widthTiles": 200, "groundY": CONFIG.height - 2 * T, "spawnTile": 1, "walkableRoofs": false, "awnings": false, "ground": [[0, 44, "quay"], [44, 52, "pier"], [55, 63, "pier"], [67, 82, "pier"], [86, 88.5, "pier"], [115, 128, "pier"], [128, 150, "ship"], [150, 160, "hold"], [160, 178, "break"]], "pits": [], "platforms": [[4.65, 2.08, 5.4, 0.25, "awning"], [16.4, 2.33, 3, 0.25, "awning"], [30.95, 2.08, 5.4, 0.25, "awning"], [37.2, 2.33, 3, 0.25, "awning"], [70, 1.6, 9, 0.3, "boardwalk"], [101.6, 1.7, 2.2, 0.2, "net"], [106.6, 2.4, 0.9, 4.6, "pile"], [125, 1, 1, 1, "step"], [126, 2, 1, 2, "step"], [127, 3, 1, 3, "step"], [128, 3, 22, 5.5, "deck"], [132, 5.4, 2.5, 2.4, "container"], [139, 4.2, 2.5, 1.2, "container"], [145, 6.6, 3, 3.6, "container"], [166, 1.6, 0.7, 1.6, "seawall"], [172.3, 1.6, 0.7, 1.6, "seawall"], [178.2, 1.0, 3.8, 5, "terrace"], [181.2, 2.25, 4.4, 6, "terrace"], [186.8, 3.0, 13.2, 7, "terrace"], [189.6, 4.25, 10.4, 8, "plateau"]], "pillars": [], "vending": [], "buildings": [], "walls": [], "poles": [], "decor": [], "crates": [[42, 1], [43, 1], [42.5, 2], [118, 1], [119, 1], [153.4, 1], [153.4, 2]], "itemCrates": [[24.6, 1, "fire"], [106.55, 3.4, "ice"], [116.5, 1, "fire"], [151.5, 1, "ice"], [170, 1, "fire"]], "moverStyle": "boat", "movers": [{"tx": 89.5, "up": 0.7, "w": 5, "axis": "y", "range": 0.35, "period": 2.8, "phase": 0.0, "style": "boat", "color": "red", "moor": [[88.15, 0.12], [95.15, 0.38]]}, {"tx": 95.8, "up": 1.3, "w": 4.6, "axis": "y", "range": 0.35, "period": 3.3, "phase": 0.35, "style": "boat", "color": "blue", "moor": [[95.15, 0.38], [101.45, 0.9]]}, {"tx": 102.2, "up": 0.3, "w": 4.4, "axis": "y", "range": 0.35, "period": 2.6, "phase": 0.6, "style": "boat", "color": "green", "moor": [[101.45, 0.9], [106.6, 1.2]]}, {"tx": 108.4, "up": 1.0, "w": 5.2, "axis": "y", "range": 0.35, "period": 3.0, "phase": 0.15, "style": "boat", "color": "red", "moor": [[107.5, 1.2], [115.35, 0.12]]}, {"tx": 134.6, "up": 6.9, "w": 2, "axis": "x", "range": 9.5, "period": 6.5, "phase": 0, "style": "hook"}], "buoys": [64.9, 84.0], "barrels": [13, 29.6, 120.5], "puddles": [[23.4, 25.6], [33, 35.2]], "barrelDropper": [159.4, 2.3], "waves": [[161.2, 165.8, 0.0], [167, 172.1, 1.6], [173.2, 177.8, 0.8]], "umibozu": [160, 194], "koban": [[4.0, 1.2, 5], [5.0, 1.2, 5], [6.0, 1.2, 5], [7.0, 1.2, 5], [5.8, 3.4, 5], [6.93, 4.11, 5], [8.07, 4.11, 5], [9.2, 3.4, 5], [16.6, 4.2, 5], [17.4, 5.44, 5], [18.2, 5.44, 5], [19.0, 4.2, 5], [31.8, 3.4, 5], [32.93, 4.11, 5], [34.07, 4.11, 5], [35.2, 3.4, 5], [37.4, 4.2, 5], [38.2, 5.44, 5], [39.0, 5.44, 5], [39.8, 4.2, 5], [14.5, 1.2, 5], [15.5, 1.2, 5], [16.5, 1.2, 5], [26, 3.0, 50], [27, 3.0, 50], [51.6, 1.4, 5], [52.55, 2.6, 5], [53.5, 3.0, 5], [54.45, 2.6, 5], [55.4, 1.4, 5], [62.6, 1.4, 5], [63.56, 2.55, 5], [64.52, 3.13, 5], [65.48, 3.13, 5], [66.44, 2.55, 5], [67.4, 1.4, 5], [81.6, 1.4, 5], [82.56, 2.55, 5], [83.52, 3.13, 5], [84.48, 3.13, 5], [85.44, 2.55, 5], [86.4, 1.4, 5], [57.0, 1.2, 5], [58.0, 1.2, 5], [59.0, 1.2, 5], [60.0, 1.2, 5], [71.0, 2.5, 5], [72.3, 2.5, 5], [73.6, 2.5, 5], [74.9, 2.5, 5], [76.2, 2.5, 5], [77.5, 2.5, 5], [71.0, 0.6, 50], [72.3, 0.6, 50], [73.6, 0.6, 50], [74.9, 0.6, 50], [76.2, 0.6, 50], [77.5, 0.6, 50], [93.5, 2.4, 5], [94.75, 3.6, 5], [96.0, 2.4, 5], [100.0, 2.6, 5], [101.25, 3.6, 5], [102.5, 2.6, 5], [106.6, 2.2, 5], [107.7, 3.2, 5], [108.8, 2.2, 5], [101.4, 4.4, 5], [101.4, 5.4, 50], [101.4, 6.4, 50], [117.0, 1.2, 5], [118.0, 1.2, 5], [119.0, 1.2, 5], [129.0, 3.8, 5], [130.0, 3.8, 5], [131.0, 3.8, 5], [136.5, 6.0, 50], [137.5, 6.0, 50], [141.5, 7.6, 50], [142.5, 7.6, 50], [143.5, 7.6, 50], [151.5, 1.2, 5], [152.9, 1.2, 5], [154.3, 1.2, 5], [155.7, 1.2, 5], [166.0, 2.4, 5], [172.4, 2.4, 5], [175.0, 1.2, 5], [176.0, 1.2, 5], [177.0, 1.2, 5], [179.6, 2.0, 5], [180.6, 2.0, 5], [182.6, 3.2, 5], [183.6, 3.2, 5], [186.2, 3.4, 5], [187.8, 4.0, 5], [188.8, 4.0, 5], [190.6, 5.3, 5], [191.6, 5.3, 5], [196.0, 5.3, 5], [197.0, 5.3, 5]], "omamori": [[77, 0.6], [101.4, 7.0], [156.4, 0.6]], "tsuru": [], "enemies": [["kani", 12, 0, 2.2], ["bake", 20.6, 0, 0], ["kani", 27.4, 0, 1.8], ["ami", 40, 0, 1.5], ["umi", 53.5, 0, 0], ["kani", 58.5, 0, 2.5], ["umi", 65, 0, 0], ["ami", 75, 0, 2.5], ["umi", 84.2, 0, 0], ["kasa", 93.9, 3.4, 1.2], ["kasa", 100.4, 4.2, 1.2], ["kasa", 107.6, 3.6, 1.2], ["ami", 117.5, 0, 1.2], ["kani", 121.5, 0, 2], ["kasa", 133.2, 7.2, 1], ["kani", 137, 3, 1.5], ["ami", 142, 3, 1.4], ["kasa", 146.5, 8.4, 1], ["bake", 156.6, 0, 0], ["kani", 168.8, 0, 1.6], ["ami", 175, 0, 1.6], ["umi", 186.2, 0, 0], ["kasa", 187.6, 7.2, 0.6], ["kani", 191.6, 4.25, 1.6]], "checkpoints": [87, 161], "droppers": [], "secrets": [{"type": "p:hb_cover_dock", "tx": 70, "up": 0, "w": 9, "h": 1.3, "zone": [70.3, 0, 8.4, 1.25]}, {"type": "p:hb_cover_container", "tx": 155.4, "up": 0, "w": 2.5, "h": 1.6, "zone": [155.6, 0, 2.1, 1.5]}], "goalTile": 194.5, "goalUp": 4.25},
  harborBoss: {"title": "MECHA KAPPA", "subtitle": "WORLD 3 - BOSS", "hudName": "WORLD 3-B", "theme": "harborArena", "prebaked": "hb_arena", "sea": true, "widthTiles": 20, "groundY": CONFIG.height - 2 * T, "spawnTile": 1.5, "walkableRoofs": false, "awnings": false, "ground": [[0, 6.5, "quay"], [13.5, 20, "quay"]], "pits": [], "platforms": [[5.9, 0.7, 0.6, 0.7, "post"], [13.5, 0.7, 0.6, 0.7, "post"], [6.5, 0, 7, 0.5, "bridge"]], "pillars": [], "vending": [], "buildings": [], "walls": [], "poles": [], "decor": [], "crates": [], "itemCrates": [[1.5, 1, "fire"], [17.6, 1, "fire"]], "moverStyle": "boat", "movers": [], "koban": [[3, 2.4, 5], [17, 2.4, 5]], "omamori": [], "tsuru": [], "enemies": [], "checkpoints": [], "droppers": [], "secrets": [], "boss": {"tx": 10, "type": "mechaKappa"}},
};

class Level {
  constructor(data, sprites) {
    this.data = data;
    this.title = data.title;
    this.subtitle = data.subtitle;
    this.hudName = data.hudName;
    this.width = data.widthTiles * T;
    this.height = CONFIG.height;
    this.groundY = data.groundY;
    this.spawn = { x: data.spawnTile * T, y: data.groundY };
    this.solids = [];
    this.movers = [];

    this.brokenCrates = [];
    this.buildGround(data.ground);
    this.buildPlatforms(data);
    this.buildBuildings(data.buildings);
    this.buildPoles(data.poles);
    this.buildTufts();
    this.buildLanternStrings(data.lanternSpans || [], sprites.chochin);

    this.theme = data.theme || 'day';
    this.night = !!(SKY_THEMES[this.theme] || {}).night;
    this.lights.push(...(this.vendLights || []));
    for (const [type, tx] of data.decor) {
      if (type === 'stoneLantern') this.lights.push({ x: tx * T - 6, y: this.groundY - 45, w: 12, h: 9, color: NEON.gold, a: 0.6, pad: 24, reflect: true });
      if (type === 'torii') this.lights.push({ x: tx * T - 60, y: this.groundY - 140, w: 120, h: 12, color: NEON.red, a: 0.3, pad: 24 });
    }
    for (const l of this.lanterns) this.lights.push({ lantern: l, w: 18, h: 24, color: NEON.red, a: 0.45, pad: 21 });
    this.signArt = new Map();
    const spots = (list) => (list || []).map(([tx, upT]) => ({ x: tx * T, y: this.groundY - upT * T }));
    // Coins: high or hidden ones are rare silver 50 yen, the rest brass 5 yen
    this.kobanSpots = spots(data.koban).map((s, i) => ({ ...s, yen: data.koban[i][2] || (data.koban[i][1] >= 5.6 || data.koban[i][0] < 2.5 ? 50 : 5) }));
    this.omamoriSpots = spots(data.omamori);
    this.tsuruSpots = spots(data.tsuru);
    this.fireSpots = spots(data.fireOrbs);
    this.iceSpots = spots(data.iceOrbs);
    this.spikes = (data.spikes || []).map(([tx, wT]) => ({ x: Util.snap(tx * T), y: this.groundY - 15, w: Util.snap(wT * T), h: 15 }));
    this.dropperDefs = (data.droppers || []).map(([tx, phase]) => ({ x: tx * T, phase }));
    this.enemyDefs = (data.enemies || []).map(([type, tx, upT, range]) => ({ type, x: tx * T, y: this.groundY - upT * T, range: (range || 1) * T }));
    this.bossDef = data.boss ? { x: data.boss.tx * T, type: data.boss.type || 'vendotron' } : null;
    this.secretDefs = (data.secrets || []).map((s) => {
      const rect = {
        x: Util.snap(s.tx * T), y: Util.snap(this.groundY - (s.up + s.h) * T),
        w: Util.snap(s.w * T), h: Util.snap(s.h * T),
      };
      const zone = s.zone ? { x: s.zone[0] * T, y: this.groundY - (s.zone[1] + s.zone[3]) * T, w: s.zone[2] * T, h: s.zone[3] * T } : null;
      const sprite = s.type.startsWith('p:') ? up2(A16.pr(s.type.slice(2))) : A16.prop(`cover_${s.type}`);
      return { ...rect, type: s.type, sprite, zone };
    });
    this.moverDefs = (data.movers || []).map((m) => ({
      x: m.tx * T, y: this.groundY - m.up * T, w: m.w * T,
      axis: m.axis, range: m.range * T, period: m.period, phase: m.phase, style: m.style || data.moverStyle, color: m.color,
      moor: (m.moor || []).map(([tx, up]) => ({ x: tx * T, y: this.groundY - up * T })),
    }));
    // World 3 (Harbor Town): open sea, buoys, barrels, puddles, crashing waves
    this.sea = !!data.sea;
    this.buoyXs = (data.buoys || []).map((t) => t * T);
    this.puddles = (data.puddles || []).map(([a, b]) => ({ x0: a * T, x1: b * T }));
    this.barrelDropperDef = data.barrelDropper ? { x: data.barrelDropper[0] * T, y: this.groundY - data.barrelDropper[1] * T } : null;
    this.waveDefs = (data.waves || []).map(([a, b, ph]) => ({ x0: a * T, x1: b * T, phase: ph }));
    this.checkpointXs = (data.checkpoints || []).map((t) => t * T);
    this.goalX = data.goalTile ? data.goalTile * T : null;
    this.goalY = this.groundY - (data.goalUp || 0) * T;
    this.petalSources = [
      ...data.decor.filter((d) => d[0] === 'sakura').map((d) => ({ x: d[1] * T, y: this.groundY - 120, w: 110 })),
      ...this.secretDefs.filter((s) => s.type === 'canopy').map((s) => ({ x: s.x + s.w / 2, y: s.y + 30, w: s.w * 0.8 })),
    ];

    this.layer = data.prebaked ? this.bakePrebaked(sprites) : this.bake(sprites);
  }

  /** World 2 levels: the scenery is painted ahead of time (art resolution, scaled 2x here). */
  bakePrebaked(sprites) {
    const [cv, ctx] = Art.canvas(this.width, this.height);
    ctx.imageSmoothingEnabled = false;
    const art = A16.pr(this.data.prebaked);
    ctx.drawImage(art, 0, 0, art.width * 2, art.height * 2);
    if (this.goalX !== null) ctx.drawImage(sprites.gate, this.goalX, this.goalY + 3 - sprites.gate.height);
    return cv;
  }

  buildGround(segments) {
    const gy = this.groundY;
    const starts = new Set(segments.map((s) => s[0]));
    const ends = new Set(segments.map((s) => s[1]));
    this.gaps = [];
    const sorted = [...segments].sort((a, b) => a[0] - b[0]);
    sorted.forEach(([a, b, style], i) => {
      this.solids.push({
        x: a * T, y: gy, w: (b - a) * T, h: this.height - gy, style, kind: 'ground',
        gapLeft: a > 0 && !ends.has(a), gapRight: b < this.data.widthTiles && !starts.has(b),
      });
      const next = sorted[i + 1];
      if (next && next[0] > b) {
        const pit = (this.data.pits || []).some(([pa, pb]) => pa <= b && pb >= next[0]);   // a bamboo-spike pit: no water
        this.gaps.push({ x: b * T, w: (next[0] - b) * T, pit });
      }
    });
  }

  buildPlatforms(data) {
    const gy = this.groundY;
    for (const [tx, upT, wT, hT, style, legs] of data.platforms) {
      this.solids.push({
        x: Util.snap(tx * T), y: Util.snap(gy - upT * T), w: Util.snap(wT * T), h: Util.snap(hT * T),
        style, legs: !!legs, oneway: style === 'plank' || style === 'veranda' || style === 'roofline' || style === 'awning' || style === 'net' || style === 'boardwalk' || style === 'post',   // mooring posts: walk past them, hop on top
        bounce: style === 'net' ? 1250 : 0,             // (awnings are plain ledges to stand on, as in World 1)
      });
    }
    for (const [tx, upT] of data.crates || []) {                       // loose wooden crates (2 hits)
      this.solids.push({ x: Util.snap(tx * T), y: Util.snap(gy - upT * T), w: T, h: T, style: 'crate' });
    }
    for (const tx of data.barrels || []) {                             // market barrels: slash one and it rolls away
      this.solids.push({ x: Util.snap(tx * T - 20), y: gy - 44, w: 40, h: 44, style: 'barrel' });
    }
    for (const [tx, upT, item] of data.itemCrates || []) {             // crates with a Fire or Ice orb inside
      this.solids.push({ x: Util.snap(tx * T), y: Util.snap(gy - upT * T), w: T, h: T, style: 'crate', item, itemOrig: item });
    }
    for (const [tx, upT] of data.pillars) {
      const y = gy - upT * T;
      this.solids.push({ x: tx * T, y, w: T, h: this.height - y, style: 'crate' });
    }
    this.vendings = data.vending.map(([tx, color]) => {
      const sprite = buildVending(color);
      const s = { x: Util.snap(tx * T), y: gy - sprite.height, w: sprite.width, h: sprite.height, style: 'vending', sprite };
      this.solids.push(s);
      this.vendLights = this.vendLights || [];
      this.vendLights.push({ owner: s, x: s.x + 6, y: s.y + 12, w: s.w - 12, h: 30, color: color === 'red' ? NEON.red : color === 'blue' ? NEON.cyan : '#cfd2ff', a: 0.5, pad: 33, reflect: true });
      return s;
    });
  }

  buildBuildings(list) {
    const gy = this.groundY;
    this.lights = [];       // glows drawn live (signs, vending machines, lanterns)
    this.signs = [];        // vertical neon signs on building fronts
    const signCols = [NEON.pink, NEON.cyan, NEON.red, NEON.gold];
    this.buildings = list.map(([type, tx, variant], i) => {
      const x = Util.snap(tx * T);
      // 16-bit buildings, drawn to the same footprints (walkable roofs and awnings stay put)
      const name = type === 'house' ? `house_${variant % 4}` : type === 'shop' ? `shop_${variant % 4}` : type === 'shrine' ? 'shrine' : `kura_${variant % 3}`;
      const sprite = A16.prop(name);
      const w = BUILDING_WIDTH[type] * 3;
      const roofY = gy - BUILDING_HEIGHT[type] * 3 - 3;

      if (type === 'shop' && this.data.awnings !== false) {
        const st = SHOP_STYLES[variant];
        this.solids.push({ x, y: gy - 120, w, h: 18, style: 'awning', oneway: true, variant, color: st.awning, shade: st.awningShade, light: st.awningLight, neon: st.neon });
      }
      if ((type === 'shop' || type === 'apartment') && this.data.walkableRoofs !== false) {
        this.solids.push({ x, y: roofY, w, h: 12, style: 'none', oneway: true, kind: 'roof' });
      }
      const top = gy + 3 - sprite.height;
      if (type === 'shop') {
        const neon = SHOP_STYLES[variant].neon;
        this.lights.push({ x, y: top + 26 * 3, w, h: 36, color: neon, a: 0.55, pad: 30, flicker: i % 3 === 1, phase: i * 2.3, reflect: true });
        this.lights.push({ x: x + 12, y: gy - 102, w: w - 24, h: 70, color: NEON.warm, a: 0.18, pad: 18 });   // shop interior spill
        // a vertical sign hanging off the shop's side
        const side = i % 2 ? x + w - 6 : x - 12;
        this.signs.push({ x: side, y: top + 4 * 3, w: 18, h: 66, color: signCols[(i + variant + 1) % 4], seed: i * 7 + 3, flicker: i % 4 === 2, phase: i });
      } else if (type === 'apartment') {
        this.signs.push({ x: x + w - 24, y: top + 6, w: 18, h: 78, color: signCols[(i + 2) % 4], seed: i * 5 + 1, flicker: i % 2 === 0, phase: i * 1.3 });
      } else if (type === 'house') {
        this.lights.push({ x: x + 12, y: gy - 78, w: w - 24, h: 60, color: NEON.warm, a: 0.12, pad: 18 });
      } else if (type === 'shrine') {
        this.lights.push({ x: x + 60, y: gy - 120, w: w - 120, h: 60, color: NEON.gold, a: 0.2, pad: 30 });
      }
      return { sprite, x: x - 3, y: top };
    });
  }

  // (the old neon side-signs don't belong on the 16-bit village buildings)
  get noSigns() { return true; }

  buildPoles(tiles) {
    this.poleSprite = buildPole();
    const gy = this.groundY;
    const img = this.poleSprite;
    this.poles = tiles.map((t) => {
      const x = Util.snap(t * T - img.width / 2);
      const y = gy + 3 - img.height;
      const wireY = y + 9 * 3;
      return { x, y, anchors: [x + 6, x + 33, x + 60], wireY };
    });
    // Wire spans between neighbouring poles, plus perches for birds
    this.wires = [];
    this.birdSpots = [];
    for (let i = 0; i < this.poles.length - 1; i++) {
      const a = this.poles[i], b = this.poles[i + 1];
      const span = b.x - a.x;
      if (span > 16 * T) continue;                  // lone poles: no wire across half the level
      const sag = 18 + span * 0.035;
      for (let k = 0; k < 3; k++) this.wires.push({ x1: a.anchors[k], x2: b.anchors[k], y: a.wireY, sag });
      if (i % 3 === 0) {
        for (const t of [0.32, 0.45, 0.6]) {
          if (Util.hash(i, t * 100) < 0.25) continue;
          const x = Util.lerp(a.anchors[1], b.anchors[1], t);
          this.birdSpots.push({ x, y: a.wireY + sag * 4 * t * (1 - t) });
        }
      }
    }
  }

  /** Paper lanterns hanging from the middle wire between two poles. */
  buildLanternStrings(spans, sprite) {
    this.chochin = sprite;
    this.lanterns = [];
    for (const [a, b] of spans) {
      const w = this.wires.find((wr, i) => i % 3 === 1 && Math.abs(wr.x1 - (Util.snap(a * T - this.poleSprite.width / 2) + 33)) < 2);
      if (!w) continue;
      for (let x = w.x1 + 45; x < w.x2 - 30; x += 66) {
        const t = (x - w.x1) / (w.x2 - w.x1);
        this.lanterns.push({ x, y: w.y + w.sag * 4 * t * (1 - t), phase: Util.hash(x, 3) * 6 });
      }
    }
  }

  buildTufts() {
    this.tufts = [];
    for (const s of this.solids) {
      if (s.kind !== 'ground' || s.style !== 'grass') continue;
      for (let x = s.x + 30; x < s.x + s.w - 30;) {
        this.tufts.push({ x: Util.snap(x), seed: Util.hash(x, 5) * 6 });
        x += 33 + Util.hash(x, 6) * 60;
      }
    }
  }

  /** Solids near a rectangle, plus every moving platform. */
  solidsNear(r) {
    const out = [];
    for (const s of this.solids) {
      if (s.x < r.x + r.w + 96 && s.x + s.w > r.x - 96) out.push(s);
    }
    for (const m of this.movers) out.push(m);
    return out;
  }

  /** Pre-render all static art into one big canvas. */
  bake(sprites) {
    const [cv, ctx] = Art.canvas(this.width, this.height);
    const gy = this.groundY;
    const decor = sprites.decor;
    const placeDecor = (type, tx, upT) => {
      const img = type === 'torii' ? sprites.gate : decor[type];
      ctx.drawImage(img, Util.snap(tx * T - img.width / 2), Util.snap(gy - upT * T + 6 - img.height));
    };

    // 1. Buildings
    for (const b of this.buildings) ctx.drawImage(b.sprite, b.x, b.y);

    // 2. Trees behind the walls (and the trunks of secret canopies)
    for (const [type, tx, upT] of this.data.decor) if (BACK_DECOR.has(type)) placeDecor(type, tx, upT);
    for (const s of this.secretDefs) {
      if (s.type !== 'canopy') continue;
      const cx = Util.snap(s.x + s.w / 2);
      Art.fill(ctx, cx - 9, s.y + s.h - 30, 18, gy - (s.y + s.h - 30), (ax, ay, aw) =>
        (ax === 0 || ax === aw - 1) ? PALETTE.outline : ax === 1 ? '#8a5a3c' : ax === aw - 2 ? '#4a2e1e' : '#6b4228');
    }

    // 3. Garden walls and fences (background, not solid)
    for (const [a, b, kind] of this.data.walls || []) {
      const x = Util.snap(a * T), w = Util.snap((b - a) * T);
      if (kind === 'block') A16.tileRect(ctx, A16.tile('hedge_strip'), x, gy - 44, w, 44, 0);   // green hedges, not grey walls
      else A16.tileRect(ctx, A16.prop('fence_strip'), x, gy - 42, w, 42, 0);
    }

    // 4. Telephone poles and wires
    for (const p of this.poles) ctx.drawImage(this.poleSprite, p.x, p.y);
    ctx.fillStyle = NEON.ink;
    for (const wire of this.wires) {
      for (let x = wire.x1; x <= wire.x2; x += 3) {
        const t = (x - wire.x1) / (wire.x2 - wire.x1);
        ctx.fillRect(x, Util.snap(wire.y + wire.sag * 4 * t * (1 - t)), 3, 3);
      }
    }

    // 5. Scaffold legs under girders
    for (const s of this.solids) {
      if (!s.legs) continue;
      const top = s.y + s.h;
      const bottom = this.isOverGap(s.x + s.w / 2) ? this.height : gy;
      for (const lx of [s.x + 6, s.x + s.w - 18]) {                 // wooden posts
        Art.fill(ctx, lx, top, 12, bottom - top, (ax) => (ax === 0 || ax === 11 ? '#3a2414' : ax <= 3 ? '#b47a3e' : ax >= 9 ? '#6b4228' : '#8a5a30'));
      }
      ctx.fillStyle = '#7a4c28';                                       // wooden cross braces
      const span = s.w - 30;
      for (let y = top; y + 48 <= bottom; y += 48) {
        for (let i = 0; i <= span; i += 3) {
          const k = i / span;
          ctx.fillRect(Util.snap(s.x + 12 + i), Util.snap(y + k * 48), 3, 3);
          ctx.fillRect(Util.snap(s.x + 12 + i), Util.snap(y + 48 - k * 48), 3, 3);
        }
      }
    }

    // 6. Canal walls (the water is drawn live)
    for (const g of this.gaps) {
      // an open canal: a dark drop down to the water (nothing to stand on)
      const bands = ['#1a2246', '#18203f', '#151c38', '#131932', '#11162c'];
      bands.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(g.x, gy + i * 12, g.w, i === bands.length - 1 ? this.height - gy : 12); });
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';                // shadow under the near edges
      ctx.fillRect(g.x, gy, 10, this.height - gy);
      ctx.fillRect(g.x + g.w - 10, gy, 10, this.height - gy);
    }

    // 7. Solid ground, platforms, awnings, vending machines
    for (const s of this.solids) if (s.style !== 'crate' && s.style !== 'vending') drawSolid(ctx, s);   // crates and vending machines are drawn live (they can break)


    // 8. Goal gate and small decorations in front
    if (this.goalX !== null) ctx.drawImage(sprites.gate, this.goalX, gy + 3 - sprites.gate.height);
    for (const [type, tx, upT] of this.data.decor) if (!BACK_DECOR.has(type)) placeDecor(type, tx, upT);

    return cv;
  }

  restoreCrates() {
    for (const c of this.brokenCrates) this.solids.push(c.s);
    this.brokenCrates = [];
    for (const v of this.vendings) {                        // a fresh stage: every vending machine is back
      if (v.broken) { v.broken = false; this.solids.push(v); }
    }
    for (const s of this.solids) { s.hp = undefined; s.shake = 0; if (s.itemOrig) s.item = s.itemOrig; }
  }

  /** Crates and vending machines (drawn live: they shake, crack and break). */
  drawCrates(ctx, camX, camY) {
    ctx.save();
    ctx.translate(-camX, -camY);
    for (const s of this.solids) {
      if (s.style === 'barrel' && s.x + s.w > camX - 10 && s.x < camX + CONFIG.width + 10) {
        const b = up2(A16.pr('hb_barrel')), jx = s.shake > 0 ? (Math.floor(s.shake * 60) % 2 ? 3 : -3) : 0;
        ctx.drawImage(b, s.x + s.w / 2 - b.width / 2 + jx, s.y + s.h - b.height + 2);
        continue;
      }
      if ((s.style !== 'crate' && s.style !== 'vending') || s.x + s.w < camX - 10 || s.x > camX + CONFIG.width + 10) continue;
      const jx = s.shake > 0 ? (Math.floor(s.shake * 60) % 2 ? 3 : -3) : 0;
      ctx.save();
      ctx.translate(jx, 0);
      drawSolid(ctx, s);
      drawCracks(ctx, s);
      if (s.item) {                                       // an orb shows through the slats: break me!
        const orb = A16.pr(s.item === 'ice' ? 'ice_orb' : 'fire_orb');
        const t = performance.now() / 1000;
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 4 + s.x);
        ctx.fillStyle = s.item === 'ice' ? '#7fd6ff' : '#ffa63a';
        ctx.fillRect(s.x + 15, s.y + 12, 18, 24);
        ctx.globalAlpha = 1;
        ctx.drawImage(orb, s.x + s.w / 2 - orb.width * 0.4, s.y + s.h / 2 - orb.height * 0.4, orb.width * 0.8, orb.height * 0.8);
        ctx.fillStyle = '#2a160a';
        for (let k = 0; k < 3; k++) ctx.fillRect(s.x + 9, s.y + 15 + k * 9, 30, 3);    // slats over it
      }
      ctx.restore();
    }
    ctx.restore();
  }

  isOverGap(x) { return this.gaps.some((g) => x >= g.x && x < g.x + g.w); }

  isSlippery(x) { return this.puddles && this.puddles.some((q) => x >= q.x0 && x <= q.x1); }

  /** Harbor Town: the open sea in a gap (bright day water with rolling foam). */
  drawSeaGap(ctx, g, camX, camY, time) {
    const x0 = g.x - camX, top = SEA_LINE - camY;
    ctx.fillStyle = '#2e80ce'; ctx.fillRect(x0, top, g.w, CONFIG.height - top);
    ctx.fillStyle = '#1c54a0'; ctx.fillRect(x0, CONFIG.height - 20 - camY, g.w, 20);
    for (let y = top + 12; y < CONFIG.height - 20; y += 14) {
      for (let x = Util.mod(Math.floor(y * 3 + time * 20), 44); x < g.w; x += 44) { ctx.fillStyle = '#60b0ec'; ctx.fillRect(x0 + x, y, 16, 2); }
    }
    for (let x = 0; x < g.w; x += 4) {
      const wave = Math.round(Math.sin((g.x + x) * 0.06 + time * 3) * 2);
      ctx.fillStyle = '#e8f8ff'; ctx.fillRect(x0 + x, top - 2 + wave, 4, 3);
    }
  }

  draw(ctx, camX, camY) {
    ctx.drawImage(this.layer, camX, camY, CONFIG.width, CONFIG.height, 0, 0, CONFIG.width, CONFIG.height);
  }

  /** Animated parts of the scenery: canal water and vending lights. */
  drawLive(ctx, camX, camY, time) {
    const top = CONFIG.world.waterLine - camY;
    for (const g of this.gaps) {
      const x0 = g.x - camX;
      if (g.pit || x0 > CONFIG.width || x0 + g.w < 0) continue;
      if (this.sea) { this.drawSeaGap(ctx, g, camX, camY, time); continue; }
      ctx.fillStyle = this.night ? '#0d1238' : '#2f63c4';
      ctx.fillRect(x0, top, g.w, CONFIG.height - top);
      ctx.fillStyle = this.night ? '#16205a' : '#5d9bea';
      ctx.fillRect(x0, top + 9, g.w, 3);
      const neonRefl = this.night ? [NEON.pink, NEON.cyan, NEON.gold] : ['#ffffff', '#bfe6ff', '#ffffff'];
      for (let x = 0; x < g.w; x += 3) {
        const wave = Math.round(Math.sin((g.x + x) * 0.05 + time * 3) * 1.4) * 3;
        ctx.fillStyle = this.night ? NEON.cyan : '#bfe9ff';
        ctx.fillRect(x0 + x, top + wave, 3, 3);                   // bright surface line = danger edge
        // broken neon reflections rippling on the water
        const band = Math.floor((g.x + x) / 21);
        if (Util.mod(Math.floor((g.x + x + time * 25) / 3), 7) < 2) {
          ctx.globalAlpha = this.night ? 0.45 : 0.8;
          ctx.fillStyle = neonRefl[Util.mod(band, 3)];
          ctx.fillRect(x0 + x, top + 18 + (band % 3) * 9, 6, 3);
          ctx.globalAlpha = 1;
        }
      }
    }
    this.drawLights(ctx, camX, camY, time);
    this.drawSigns(ctx, camX, camY, time);
    for (const l of this.lanterns) {                       // paper lanterns sway on the wires
      const x = l.x - camX;
      if (x < -30 || x > CONFIG.width + 30) continue;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(l.y - camY) + 3);
      ctx.rotate(Math.sin(time * 1.7 + l.phase) * 0.12);
      ctx.drawImage(this.chochin, -this.chochin.width / 2, 0);
      ctx.restore();
    }
    const colors = [NEON.pink, NEON.gold, NEON.cyan];
    for (const v of this.vendings) {
      if (v.broken) continue;
      const x0 = v.x - camX + (v.shake > 0 ? (Math.floor(v.shake * 60) % 2 ? 3 : -3) : 0);
      if (x0 > CONFIG.width || x0 + v.w < 0) continue;
      for (let i = 0; i < 4; i++) {
        const on = Util.mod(Math.floor(time * 2.5) + i + v.x, 4) !== 0;
        ctx.fillStyle = on ? colors[i % 3] : NEON.line;
        ctx.fillRect(x0 + 9 + i * 12, v.y - camY + 45, 6, 3);
      }
    }
  }

  /** Is a flickering sign lit right now? Mostly on, with brief stutters. */
  static signOn(time, phase) {
    const slow = Math.sin(time * 0.6 + phase * 2.1);
    if (slow > 0.93) return Math.sin(time * 37 + phase) > 0;      // short stutter
    return true;
  }

  drawLights(ctx, camX, camY, time) {
    const gy = this.groundY - camY;
    for (const l of this.lights) {
      if (l.owner && l.owner.broken) continue;               // a smashed vending machine has gone dark
      let x = l.x, y = l.y;
      if (l.lantern) { x = l.lantern.x - 9; y = l.lantern.y + 3; }
      const sx = x - camX, sy = y - camY;
      if (sx > CONFIG.width + 60 || sx + l.w < -60) continue;
      let a = l.a;
      if (!this.night) {
        if (!l.reflect || l.color === NEON.gold || l.lantern) continue;   // only neon signs + vending glow by day
        a *= 0.35;
      }
      if (l.flicker && !Level.signOn(time, l.phase)) a *= 0.25;
      if (l.lantern) a *= 0.85 + Math.sin(time * 3 + l.lantern.phase) * 0.15;
      Art.drawGlow(ctx, l.color, sx, sy, l.w, l.h, a, l.pad);
      if (l.reflect && this.night) this.drawReflection(ctx, sx, l.w, gy, l.color, a);
    }
  }

  /** Wet pavement: a broken vertical streak of the light's colour on the street. */
  drawReflection(ctx, sx, w, gy, color, a) {
    if (gy > CONFIG.height) return;
    ctx.fillStyle = color;
    const cx = Math.round((sx + w / 2) / 3) * 3;
    const half = Math.max(6, Math.round(w / 6 / 3) * 3);
    for (let r = 0; r < 12; r++) {
      const y = gy + 9 + r * 6;
      if (y > CONFIG.height) break;
      ctx.globalAlpha = a * 0.5 * (1 - r / 12);
      const wob = (r % 2) * 3;
      ctx.fillRect(cx - half + wob, y, half * 2 - wob * 2, 3);
    }
    ctx.globalAlpha = 1;
  }

  /** Vertical neon shop signs with katakana-like glyph blocks; some stutter. */
  drawSigns(ctx, camX, camY, time) {
    if (this.noSigns) return;
    for (const s of this.signs) {
      const sx = Math.round(s.x - camX), sy = Math.round(s.y - camY);
      if (sx > CONFIG.width + 40 || sx + s.w < -40) continue;
      const on = !s.flicker || Level.signOn(time, s.phase);
      const key = `${s.seed}|${s.color}|${s.h}|${on}`;
      let img = this.signArt.get(key);
      if (!img) {
        const aw = s.w / 3, ah = s.h / 3;
        img = Art.upscale(Art.grid(aw, ah, (x, y) => {
          if (x === 0 || y === 0 || x === aw - 1 || y === ah - 1) return NEON.ink;
          if (x === 1 || y === 1 || x === aw - 2 || y === ah - 2) return on ? s.color : NEON.line;
          const cell = Math.floor((y - 3) / 5), cy = (y - 3) % 5;
          if (y >= 3 && y < ah - 3 && cy < 4 && x >= 2 && x <= 3 + 0) return null;
          if (y >= 3 && y < ah - 3 && cy < 4 && Util.hash(cell * 7 + x + s.seed * 13, cy) < 0.5) return on ? s.color : NEON.line;
          return NEON.navy;
        }));
        this.signArt.set(key, img);
      }
      ctx.drawImage(img, sx, sy);
      if (on) Art.drawGlow(ctx, s.color, sx, sy, s.w, s.h, this.night ? 0.4 : 0.12, 21);
    }
  }

  /** Grass tufts sway in the wind and bend away from Clanker. */
  drawTufts(ctx, camX, camY, time, player, tuftSprites) {
    const pcx = player.x + player.w / 2;
    const grounded = player.onGround && Math.abs(player.y + player.h - this.groundY) < 4;
    for (const t of this.tufts) {
      const x = t.x - camX;
      if (x < -30 || x > CONFIG.width + 30) continue;
      const wind = Math.sin(time * 2.2 + t.x * 0.02 + t.seed);
      let lean = wind > 0.55 ? 1 : wind < -0.55 ? -1 : 0;
      const dx = t.x + 10 - pcx;
      if (grounded && Math.abs(dx) < 30) lean = dx > 0 ? 1 : -1;
      const img = tuftSprites[lean];
      ctx.drawImage(img, x, this.groundY + 3 - img.height - camY);
    }
  }
}


/* ---------------------------------------------------------------------
 * 10. PARTICLES + POPUPS
 * ------------------------------------------------------------------- */
class Particles {
  constructor() { this.list = []; }

  emit(p) {
    this.list.push({
      age: 0, gravity: 120, drag: 4, size: 6, color: PALETTE.dust,
      shrink: true, front: false, sway: 0, seed: Math.random() * 6, ...p,
    });
  }

  dust(x, y, count, spread = 1) {
    for (let i = 0; i < count; i++) {
      this.emit({
        x: x + (Math.random() - 0.5) * 16 * spread,
        y: y - Math.random() * 4,
        vx: (Math.random() - 0.5) * 140 * spread,
        vy: -30 - Math.random() * 70,
        life: 0.3 + Math.random() * 0.2,
        size: 3 + Math.floor(Math.random() * 2) * 3,
      });
    }
  }

  sparkle(x, y, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.emit({
        x, y, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, gravity: 0, drag: 5,
        life: 0.45, size: 6, color: i % 2 ? '#fff3b0' : '#ffd84a', front: true,
      });
    }
  }

  splash(x, y) {
    for (let i = 0; i < 16; i++) {
      this.emit({
        x: x + (Math.random() - 0.5) * 24, y, vx: (Math.random() - 0.5) * 220, vy: -180 - Math.random() * 220,
        gravity: 900, drag: 1, life: 0.7, size: 6, color: i % 3 ? '#8fd0ff' : '#ffffff', front: true,
      });
    }
  }

  petal(x, y) {
    this.emit({
      x, y, vx: -30 - Math.random() * 30, vy: 22 + Math.random() * 20, gravity: 0, drag: 0,
      life: 4 + Math.random() * 2, size: 3, sway: 26, shrink: false, front: true,
      color: Math.random() < 0.5 ? '#ffb7c9' : '#ffd6e2',
    });
  }

  explosion(x, y, scale = 1) {
    const colors = ['#ffffff', '#ffe14d', '#ff8a3d', '#ff5a6e'];
    for (let i = 0; i < 14 * scale; i++) {
      const a = Math.random() * Math.PI * 2, sp = (80 + Math.random() * 220) * scale;
      this.emit({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, gravity: 80, drag: 4, life: 0.4 + Math.random() * 0.3,
        size: 6 + Math.floor(Math.random() * 2) * 3, color: colors[Math.floor(Math.random() * colors.length)], front: true,
      });
    }
    for (let i = 0; i < 5 * scale; i++) {
      this.emit({ x: x + (Math.random() - 0.5) * 30, y, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 40, gravity: -20, drag: 2, life: 0.9, size: 9, color: '#6e6982', front: true });
    }
  }

  stars(x, y) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.emit({ x, y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200 - 40, gravity: 300, drag: 3, life: 0.45, size: 6, color: i % 2 ? '#ffffff' : '#ffe14d', front: true });
    }
  }

  confetti(x, y) {
    const colors = ['#ff5a6e', '#ffe14d', '#58e1ea', '#7ad46a', '#a891f5', '#ffffff'];
    this.emit({
      x, y, vx: (Math.random() - 0.5) * 160, vy: 40 + Math.random() * 60, gravity: 60, drag: 1,
      life: 3, size: 6, sway: 40, shrink: false, front: true, color: colors[Math.floor(Math.random() * colors.length)],
    });
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vx *= Math.max(0, 1 - p.drag * dt);
      p.vy += p.gravity * dt;
      p.x += (p.vx + (p.sway ? Math.sin(p.age * 3 + p.seed) * p.sway : 0)) * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(ctx, camX, camY, front) {
    for (const p of this.list) {
      if (p.front !== front) continue;
      const t = 1 - p.age / p.life;
      const s = p.shrink ? Math.max(3, Math.round((p.size * t) / 3) * 3) : p.size;
      ctx.globalAlpha = Math.min(1, t * (p.shrink ? 1.5 : 4));
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - camX - s / 2), Math.round(p.y - camY - s / 2), s, s);
    }
    ctx.globalAlpha = 1;
  }

  clear() { this.list = []; }
}

/** Short floating texts in the world ("SECRET!", "CHECKPOINT!"). */
class Popups {
  constructor() { this.list = []; }
  add(text, x, y, color = PALETTE.text, size = 18) { this.list.push({ text, x, y, color, size, age: 0, life: size < 18 ? 0.9 : 1.4 }); }
  update(dt) {
    for (const p of this.list) p.age += dt;
    this.list = this.list.filter((p) => p.age < p.life);
  }
  draw(ctx, camX, camY, hud) {
    for (const p of this.list) {
      const k = p.age / p.life;
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      hud.text(ctx, p.text, Math.round(p.x - camX), Math.round(p.y - camY - Util.easeOut(Math.min(1, k * 2)) * 36), p.size, p.color, 'center');
    }
    ctx.globalAlpha = 1;
  }
  clear() { this.list = []; }
}


/* ---------------------------------------------------------------------
 * 11. LEVEL ENTITIES
 * ------------------------------------------------------------------- */

/** Hover platform that glides back and forth. One-way and carries Clanker. */
class MovingPlatform {
  constructor(d) {
    Object.assign(this, { baseX: d.x, baseY: d.y, w: d.w, h: 18, axis: d.axis, range: d.range, period: d.period, look: d.style || 'hover', color: d.color, moor: d.moor || [] });
    this.t = d.phase * d.period;
    this.oneway = true;
    this.moving = true;
    this.style = 'hover';
    const p = this.position(this.t);
    this.x = this.prevX = p.x;
    this.y = this.prevY = p.y;
    this.dx = this.dy = 0;
  }

  position(t) {
    const k = 0.5 - 0.5 * Math.cos((t / this.period) * Math.PI * 2);   // smooth ease at both ends
    return this.axis === 'x' ? { x: this.baseX + this.range * k, y: this.baseY } : { x: this.baseX, y: this.baseY - this.range * k };
  }

  update(dt) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.t += dt;
    const p = this.position(this.t);
    this.dx = p.x - this.x;
    this.dy = p.y - this.y;
    this.x = p.x;
    this.y = p.y;
  }

  draw(ctx, camX, camY, alpha, time) {
    const x = Math.round(Util.lerp(this.prevX, this.x, alpha) - camX);
    const y = Math.round(Util.lerp(this.prevY, this.y, alpha) - camY);
    if (x > CONFIG.width || x + this.w < 0) return;
    if (this.look === 'boat') {                                // a fishing boat rocking on the swell (World 3)
      // the hull sits IN the water: above the sea line the boat as painted, below it a water-tinted copy
      const c = this.color || 'red', img = up2(A16.pr(`hb_boat_${c}`)), sub = up2(A16.pr(`hb_boat_${c}_sub`));
      const sl = SEA_LINE - camY, bx = x - 4, by = y - 184;
      ctx.save(); ctx.beginPath(); ctx.rect(bx - 10, 0, img.width + 20, sl); ctx.clip(); ctx.drawImage(img, bx, by); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(bx - 10, sl, img.width + 20, CONFIG.height); ctx.clip(); ctx.drawImage(sub, bx, by); ctx.restore();
      // mooring ropes from the stern and bow cleats to their bollards / piles (they sag and tighten as the boat bobs)
      const cleats = [[bx + 12, by + 174], [bx + 226, by + 162]];
      ctx.strokeStyle = '#d6be8c'; ctx.lineWidth = 2;
      this.moor.forEach((m, i) => {
        if (!cleats[i]) return;
        const [cx, cy] = cleats[i], mx = m.x - camX, my = m.y - camY;
        const sag = 6 + Math.abs(mx - cx) * 0.08;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo((cx + mx) / 2, Math.max(cy, my) + sag, mx, my); ctx.stroke();
      });
      // water lapping along the hull at the sea line
      ctx.fillStyle = '#e8f8ff';
      for (let k = -6; k < img.width - 40; k += 6) ctx.fillRect(bx + 8 + k, sl - 2 + (Math.floor(time * 5 + k / 6) % 2) * 2, 4, 2);
      return;
    }
    if (this.look === 'hook') {                                // a pallet hanging from the crane hook
      ctx.fillStyle = '#463e50'; ctx.fillRect(x + this.w / 2 - 1, 60 - camY, 3, y - 60 - 26 + camY);
      ctx.fillStyle = '#5a5a6e'; ctx.fillRect(x + this.w / 2 - 8, y - 30, 16, 6);
      ctx.fillStyle = '#d6be8c';
      for (const ex of [6, this.w - 9]) { ctx.save(); ctx.translate(x + this.w / 2, y - 26); ctx.rotate(Math.atan2(ex - this.w / 2, 26) * -1); ctx.fillRect(-1, 0, 3, 28); ctx.restore(); }
      ctx.fillStyle = '#1b1233'; ctx.fillRect(x, y, this.w, 18);
      ctx.fillStyle = '#c58b4a'; ctx.fillRect(x + 3, y + 3, this.w - 6, 12);
      ctx.fillStyle = '#e0b070'; ctx.fillRect(x + 3, y + 3, this.w - 6, 3);
      for (let k = x + 12; k < x + this.w - 6; k += 16) { ctx.fillStyle = '#8a5a30'; ctx.fillRect(k, y + 6, 3, 9); }
      return;
    }
    if (this.look === 'raft') {                                // a bamboo raft (World 2)
      ctx.fillStyle = '#1b1233'; ctx.fillRect(x, y, this.w, 18);
      for (let i = 0, lx = x + 3; lx < x + this.w - 3; lx += 12, i++) {
        ctx.fillStyle = i % 2 ? '#8fb84a' : '#a7c85a'; ctx.fillRect(lx, y + 3, 10, 12);
        ctx.fillStyle = '#d4e88a'; ctx.fillRect(lx, y + 3, 10, 3);
        ctx.fillStyle = '#5a7a2a'; ctx.fillRect(lx + 4, y + 6, 2, 9);
      }
      ctx.fillStyle = '#d6be8c'; ctx.fillRect(x + 12, y, 6, 18); ctx.fillRect(x + this.w - 18, y, 6, 18);   // rope ties
      if (this.axis === 'y') { ctx.fillStyle = '#d6be8c'; ctx.fillRect(x + this.w / 2 - 1, 0, 3, y); }   // the lift hangs on a rope
      return;
    }
    A16.tileRect(ctx, A16.tile('hover'), x, y, this.w, 20, x);
    if (Math.floor(time * 20) % 2 === 0) {                     // jets flicker
      ctx.fillStyle = 'rgba(143, 248, 255, 0.55)';
      for (let jx = x + 4; jx < x + this.w - 4; jx += 10) ctx.fillRect(jx, y + 20, 6, 4);
    }
  }
}

/** Collectibles: 5 and 50 yen coins (kind 'koban'), rare omamori charms and paper tsuru cranes. */
class Pickup {
  constructor(x, y, sprite, kind = 'koban', value = 100) {
    this.value = value;
    this.cx = x;
    this.cy = y;
    this.x = x - 15;
    this.y = y - 15;
    this.w = 30;
    this.h = 30;
    this.sprite = sprite;
    this.kind = kind;
    this.phase = Util.hash(Math.round(x), Math.round(y)) * 6;
    this.collected = false;
  }

  update(dt, game) {
    this.locked = this.kind === 'ice' && !game.run.katana;      // the ice orb needs the fire katana first
    if (this.collected || this.locked || !Util.overlaps(this, game.player) || game.player.hidden) return;
    this.collected = true;
    game.collectItem(this.kind, this.cx, this.cy, this.value);
    game.particles.sparkle(this.cx, this.cy, this.kind === 'koban' ? 10 : 18);
  }

  draw(ctx, camX, camY, alpha, time) {
    if (this.collected) return;
    const x = this.cx - camX;
    if (x < -40 || x > CONFIG.width + 40) return;
    const bob = Math.round(Math.sin(time * 3 + this.phase) * 1.5) * 2;
    const img = Array.isArray(this.sprite) ? this.sprite[Math.floor(time * 9 + this.phase) % this.sprite.length] : this.sprite;
    const cx = Math.round(x - img.width / 2), cy = Math.round(this.cy - camY + bob - img.height / 2);
    if (this.kind !== 'koban') {                                   // rare items glow softly
      if (this.locked) {                                           // a faint, frozen-shut orb until the katana is on fire
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.drawImage(img, cx, cy);
        ctx.restore();
        Font.draw(ctx, 'FIRE?', cx + img.width / 2, cy - 18, 13, '#ffa63a', 'center', NEON.ink);
        return;
      }
      ctx.fillStyle = this.kind === 'omamori' ? 'rgba(255, 90, 110, 0.22)' : this.kind === 'fire' ? 'rgba(255, 140, 50, 0.3)' : this.kind === 'ice' ? 'rgba(127, 214, 255, 0.32)' : 'rgba(255, 215, 230, 0.28)';
      ctx.beginPath();
      ctx.arc(cx + img.width / 2, cy + img.height / 2, 24 + Math.sin(time * 4) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.kind === 'tsuru') {                                   // the crane drifts and tilts
      ctx.save();
      ctx.translate(cx + img.width / 2, cy + img.height / 2);
      ctx.rotate(Math.sin(time * 2 + this.phase) * 0.15);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();
      return;
    }
    ctx.drawImage(img, cx, cy);
  }
}


/** Clanker's katana, as a little pixel-art sprite (blade along +x, grip on the left). */
function buildKatana(sheathed) {
  const S = 2, L = 30;                                     // art pixels long, 2 screen px each
  const [cv, ctx] = Art.canvas((L + 2) * S, 6 * S);
  const P = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * S, y * S, w * S, h * S); };
  P(0, 2, 7, 2, '#1b1233');                                // grip wrap
  for (let i = 0; i < 3; i++) P(1 + i * 2, 2, 1, 2, '#e8434f');
  P(7, 0, 2, 6, '#1b1233'); P(7, 1, 2, 4, '#ffd84a');      // gold tsuba
  if (sheathed) {
    P(9, 1, L - 9, 4, '#1b1233'); P(9, 2, L - 10, 2, '#a82a35'); P(10, 2, L - 12, 1, '#e8434f');   // red lacquer saya
    P(L - 2, 1, 2, 4, '#ffd84a');
  } else if (sheathed === 'ice') {
    P(9, 1, L - 11, 4, '#3d7fe0'); P(9, 2, L - 11, 2, '#bfeaff'); P(9, 2, L - 11, 1, '#ffffff');   // blade rimed with frost
    P(L - 2, 2, 2, 2, '#dff6ff');
    for (let i = 12; i < L - 2; i += 5) { P(i, 0, 1, 1, '#dff6ff'); P(i + 2, 5, 1, 1, '#7fd6ff'); }
  } else if (sheathed === 'fire') {
    P(9, 1, L - 11, 4, '#d8342a'); P(9, 2, L - 11, 2, '#ffa63a'); P(9, 2, L - 11, 1, '#fff6c8');   // blade wreathed in fire
    P(L - 2, 2, 2, 2, '#ffc23a');
    for (let i = 11; i < L - 2; i += 4) P(i, 0, 2, 1, '#ff7a2e');
  } else {
    P(9, 2, L - 11, 2, '#c9d4ea'); P(9, 2, L - 11, 1, '#ffffff');   // steel blade with a bright edge
    P(L - 2, 2, 2, 1, '#ffffff'); P(L - 2, 3, 1, 1, '#c9d4ea');      // tip
    P(9, 3, 3, 1, '#9aa6c0');                                        // habaki
  }
  return cv;
}

/** A wave of fire flung off the flaming katana. It flies a set distance, then fades out. */
class FlameWave {
  constructor(power, x, y, dirX, dirY, element = 'fire') {
    const F = CONFIG.fire[power];
    this.type = element;           // 'fire' or 'ice' (for weaknesses and freezing)
    this.power = power;
    this.w = this.h = F.size;
    this.x = x - F.size / 2;
    this.y = y - F.size / 2;
    this.vx = dirX * F.speed;
    this.vy = dirY * F.speed;
    this.dirX = dirX;
    this.dirY = dirY;
    this.damage = F.damage;
    this.pierce = F.pierce;
    this.bossCap = F.bossCap;
    this.left = F.range;           // px still to travel
    this.hit = new Set();
    this.gone = false;
    this.cuts = true;              // burns enemy projectiles out of the air
    this.t = 0;
  }
  update(dt, game) {
    this.t += dt;
    const step = Math.hypot(this.vx, this.vy) * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.left -= step;
    if (this.left <= 0) { this.burst(game, 6); return; }
    for (const s of game.level.solidsNear(this)) {
      if (s.oneway || s.style === 'stump' || s.style === 'pillar' || !Util.overlaps(this, s)) continue;   // waves fly over/through bamboo stumps and pillars
      if (CONFIG.breakables[s.style] && !this.hit.has(s)) {   // waves hit crates and machines too
        this.hit.add(s);
        const burns = this.type === 'fire' && s.style === 'crate';  // wooden crates burn at once
        const broke = game.hitObject(s, burns ? 99 : this.damage, this.dirX);
        if (broke && this.power !== 'normal') continue;      // a charged wave keeps going
      }
      this.burst(game, 8);
      return;
    }
    if (Math.random() < 0.8) {                      // trail of flames and embers (or frost)
      const ice = this.type === 'ice';
      game.particles.emit({ x: this.x + Math.random() * this.w, y: this.y + Math.random() * this.h, vx: -this.vx * 0.12, vy: ice ? 20 + Math.random() * 40 : -40 - Math.random() * 60, gravity: ice ? 60 : -60, life: 0.3, size: Math.random() < 0.4 ? 6 : 3, color: (ice ? ['#7fd6ff', '#dff6ff', '#ffffff'] : ['#ff5a2a', '#ffa63a', '#ffe27a'])[Math.floor(Math.random() * 3)] });
    }
  }
  burst(game, n) {
    this.gone = true;
    for (let i = 0; i < n; i++) {
      const c = this.type === 'ice' ? (i % 2 ? '#dff6ff' : '#7fd6ff') : (i % 2 ? '#ffa63a' : '#ff5a2a');
      game.particles.emit({ x: this.x + this.w / 2, y: this.y + this.h / 2, vx: (Math.random() - 0.5) * 240, vy: -60 - Math.random() * 160, gravity: 300, life: 0.35, size: 6, color: c, front: true });
    }
  }
  draw(ctx, camX, camY) {
    const img = A16.pr(this.type === 'ice' ? 'fx_slash_ice' : 'fx_slash_fire');
    const fade = Math.min(1, this.left / 70);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(Math.round(this.x + this.w / 2 - camX), Math.round(this.y + this.h / 2 - camY));
    if (this.dirY < 0) ctx.rotate(-Math.PI / 2);
    else ctx.scale(this.dirX < 0 ? -1 : 1, 1);
    const k = (this.w / 40) * (1 + (Math.floor(this.t * 20) % 2) * 0.06);       // flickers
    ctx.scale(k, k);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }
}

/**
 * One swing of the katana. It works like a very short-lived "shot" that stays glued to
 * Clanker, so it hits enemies, the boss, cans, crates and enemy projectiles with the same rules.
 */
class Slash {
  constructor(type, player, up) {
    const W = CONFIG.weapons[type];
    this.type = type;
    this.player = player;
    this.spin = !!W.spin;
    this.up = !!up && !this.spin;
    this.dir = player.facing;
    this.damage = W.damage;
    this.bossCap = W.bossCap || 1;
    this.reach = W.reach;
    this.life = W.life;
    this.pierce = 99;            // a sword cuts through everything in its arc
    this.melee = true;
    this.hit = new Set();
    this.gone = false;
    this.t = 0;
    this.place();
  }
  get vx() { return this.dir; }
  get vy() { return this.up ? -1 : 0; }
  /** Hurts only in the middle of the swing. */
  get active() { return this.t >= 0.02 && this.t <= this.life * 0.72; }
  place() {
    const p = this.player, cx = p.x + p.w / 2;
    if (this.spin) { this.w = this.reach * 2; this.x = cx - this.reach; this.y = p.y - 30; this.h = p.h + 34; }
    else if (this.up) { this.w = 84; this.x = cx - 42; this.h = this.reach + 10; this.y = p.y - this.reach + 14; }
    else { this.w = this.reach; this.x = this.dir > 0 ? cx - 4 : cx + 4 - this.reach; this.y = p.y - 22; this.h = p.h + 14; }
  }
  update(dt, game) {
    this.t += dt;
    this.place();
    if (this.t >= this.life) { this.gone = true; return; }
    if (!this.active) return;
    for (const s of game.level.solidsNear(this)) {          // crates and vending machines take a hit per swing
      if (CONFIG.breakables[s.style] && !this.hit.has(s) && Util.overlaps(this, s)) {
        this.hit.add(s);
        game.hitObject(s, this.damage, this.dir);
      }
    }
  }
  /** Sparks where the blade connects (the swing itself carries on). */
  burst(game, n, target) {
    const r = target || this;
    const hx = target ? Util.clamp(this.player.x + this.player.w / 2 + this.dir * 40, r.x, r.x + r.w) : this.x + this.w / 2;
    const hy = target ? Util.clamp(this.y + this.h / 2, r.y, r.y + r.h) : this.y + this.h / 2;
    for (let i = 0; i < n; i++) {
      game.particles.emit({ x: hx, y: hy, vx: (Math.random() - 0.5) * 320, vy: (Math.random() - 0.5) * 320, gravity: 0, life: 0.18, size: 3, color: i % 2 ? '#ffffff' : (this.type === 'charge2' ? NEON.gold : NEON.cyan), front: true });
    }
  }
  draw(ctx, camX, camY) {
    const img = A16.pr(this.type === 'charge2' ? 'fx_slash_gold' : this.type === 'charge1' ? 'fx_slash_cyan' : 'fx_slash');
    const p = this.player, k = this.t / this.life;
    const cx = Math.round(p.x + p.w / 2 - camX), cy = Math.round(p.y + p.h / 2 - camY);
    ctx.save();
    ctx.globalAlpha = k < 0.15 ? k / 0.15 : Math.max(0, 1 - (k - 0.45) / 0.55);
    const grow = 0.85 + Math.min(1, k * 3) * 0.25;
    const big = this.reach / CONFIG.weapons.normal.reach;
    if (this.spin) {                                         // a ring of two crescents spinning round Clanker
      ctx.translate(cx, cy - 6);
      ctx.rotate(k * Math.PI * 2 * (this.dir > 0 ? 1 : -1));
      for (const side of [1, -1]) {
        ctx.save();
        ctx.scale(side * 1.1 * grow, 1.1 * grow);
        ctx.drawImage(img, 6, -img.height / 2 - 10);
        ctx.restore();
      }
    } else {
      ctx.translate(cx, cy);
      ctx.scale(this.dir, 1);
      if (this.up) ctx.rotate(-Math.PI / 2 + 0.35);
      ctx.scale(big * grow, big * grow);
      ctx.drawImage(img, 4, -img.height / 2 - 6);
    }
    ctx.restore();
  }
}

/** A loose roof tile that drops on a steady rhythm. A shadow warns you first. */
class TileDropper {
  constructor(def, groundY) {
    this.x = def.x;
    this.groundY = groundY;
    this.period = 2.8;
    this.t = def.phase * this.period;
    this.k = 0;
    this.dropped = false;
  }
  update(dt, game) {
    this.t += dt;
    this.k = Util.mod(this.t, this.period);
    if (this.k < 0.8) { this.dropped = false; return; }
    if (this.dropped) return;
    this.dropped = true;
    const cam = game.camera;
    if (this.x > cam.x - 200 && this.x < cam.x + CONFIG.width + 200) game.hazards.push(new FallingTile(this.x, 262));
  }
  draw(ctx, camX, camY) {
    if (this.k >= 1.15) return;
    const x = Math.round(this.x - camX);
    if (x < -40 || x > CONFIG.width + 40) return;
    const grow = Util.clamp(this.k / 0.8, 0.2, 1);
    const w = Math.round(30 * grow / 3) * 3;
    ctx.fillStyle = `rgba(27, 18, 51, ${0.15 + 0.3 * grow})`;
    ctx.fillRect(x - w / 2, this.groundY - camY - 3, w, 6);
    if (this.k < 0.8 && Math.floor(this.k * 12) % 2 === 0) {      // the tile wobbles on the roof edge
      ctx.fillStyle = '#4a5a8a';
      ctx.fillRect(x - 12, 262 - camY, 24, 9);
    }
  }
}

class FallingTile {
  constructor(x, y) {
    Object.assign(this, { x: x - 12, y, w: 24, h: 12, vy: 0 });
    this.gone = false;
    this.breaksOnHit = true;
    this.t = 0;
  }
  update(dt, game) {
    this.t += dt;
    this.vy = Math.min(this.vy + 1600 * dt, 900);
    this.y += this.vy * dt;
    const hitSolid = game.level.solidsNear(this).some((s) => Util.overlaps(this, s) && this.y + this.h - this.vy * dt <= s.y + 4);
    if (hitSolid || this.y + this.h >= game.level.groundY) this.shatter(game);
  }
  shatter(game) {
    this.gone = true;
    game.sound.play('tileBreak');
    for (let i = 0; i < 8; i++) {
      game.particles.emit({ x: this.x + 12, y: this.y + this.h, vx: (Math.random() - 0.5) * 260, vy: -100 - Math.random() * 200, gravity: 1200, life: 0.5, size: 6, color: i % 2 ? '#4a5a8a' : '#7d8fc2', front: true });
    }
  }
  draw(ctx, camX, camY) {
    const x = Math.round(this.x - camX), y = Math.round(this.y - camY);
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(x - 3, y - 3, 30, 18);
    ctx.fillStyle = '#4a5a8a';
    ctx.fillRect(x, y, 24, 12);
    ctx.fillStyle = '#7d8fc2';
    ctx.fillRect(x, y, 24, 3);
    ctx.fillRect(x + 9, y + 3, 3, 9);
  }
}

/** Sparrow perched on a wire; flutters away when Clanker gets close. */
class Bird {
  constructor(spot, frames) {
    this.x = spot.x;
    this.y = spot.y;
    this.frames = frames;
    this.state = 'perch';
    this.t = Math.random() * 3;
    this.facing = Math.random() < 0.5 ? -1 : 1;
    this.vx = this.vy = 0;
  }

  update(dt, game) {
    this.t += dt;
    if (this.state === 'perch') {
      const p = game.player;
      const dx = p.x + p.w / 2 - this.x;
      if (Math.abs(dx) < 130 && Math.abs(p.y - this.y) < 300) {
        this.state = 'fly';
        this.facing = dx > 0 ? -1 : 1;
        this.vx = this.facing * (140 + Math.random() * 80);
        this.vy = -170 - Math.random() * 60;
      } else if (Math.random() < dt * 0.4) {
        this.facing *= -1;                                     // look around
      }
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vy -= 30 * dt;
    }
  }

  draw(ctx, camX, camY) {
    if (this.y < -60) return;
    const x = Math.round(this.x - camX);
    if (x < -30 || x > CONFIG.width + 30) return;
    const img = this.state === 'perch' ? this.frames.perch : (Math.floor(this.t * 14) % 2 ? this.frames.up : this.frames.down);
    ctx.save();
    ctx.translate(x, Math.round(this.y - camY));
    ctx.scale(this.facing > 0 ? -1 : 1, 1);                    // art faces left
    ctx.drawImage(img, -img.width / 2, -img.height + 3);
    ctx.restore();
  }
}

/** Paper lantern on a post. Lights up and becomes the respawn point. */
class Checkpoint {
  constructor(x, groundY, sprites) {
    this.x = x;
    this.groundY = groundY;
    this.sprites = sprites;
    this.active = false;
    this.t = 0;
  }

  update(dt, game) {
    this.t += dt;
    if (this.active || game.player.x + game.player.w / 2 < this.x) return;
    this.active = true;
    game.checkpoint = { x: this.x - 15, y: this.groundY };
    game.popups.add('CHECKPOINT!', this.x, this.groundY - 150, '#ffe14d');
    game.sound.play('checkpoint');
    game.particles.sparkle(this.x + 30, this.groundY - 96, 12);
  }

  draw(ctx, camX, camY) {
    const x = Math.round(this.x - camX), base = this.groundY - camY;
    if (x < -80 || x > CONFIG.width + 80) return;
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(x - 6, base - 114, 12, 114);
    ctx.fillRect(x - 6, base - 117, 42, 9);
    ctx.fillStyle = '#7a4a2a';
    ctx.fillRect(x - 3, base - 111, 6, 111);
    ctx.fillRect(x - 3, base - 114, 36, 3);
    const img = this.active ? this.sprites.lit : this.sprites.unlit;
    const hookX = x + 30, hookY = base - 111;
    if (this.active) {
      ctx.fillStyle = `rgba(255, 200, 90, ${0.18 + Math.sin(this.t * 4) * 0.06})`;
      ctx.beginPath();
      ctx.arc(hookX, hookY + 24, 36, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(hookX, hookY);
    ctx.rotate(Math.sin(this.t * 1.8) * 0.06);
    ctx.drawImage(img, -img.width / 2, 0);
    ctx.restore();
  }
}

/** A cover (hedge, canopy, billboard) that hides a secret spot. */
class SecretCover {
  constructor(def) {
    Object.assign(this, def);
    this.alpha = 1;
    this.found = false;
    this.t = Math.random() * 4;
  }

  update(dt, game) {
    this.t += dt;
    const p = game.player;
    const inside = !p.hidden && Util.overlaps(p, this.zone || { x: this.x + 6, y: this.y, w: this.w - 12, h: this.h });
    this.alpha = Util.approach(this.alpha, inside ? 0.22 : 1, dt * 3);
    if (inside && !this.found) {
      this.found = true;
      game.stats.secrets++;
      if (game.run) game.run.secrets++;
      game.popups.add('SECRET!', p.x + p.w / 2, p.y - 20, '#a891f5');
      game.sound.play('secret');
      game.addScore(1000, p.x + p.w / 2, p.y - 50, false);
      game.particles.sparkle(p.x + p.w / 2, p.y + 10, 14);
    }
  }

  draw(ctx, camX, camY) {
    const x = this.x - camX;
    if (x > CONFIG.width || x + this.w < 0) return;
    // An undiscovered secret rustles now and then as a hint.
    const rustle = !this.found && Util.mod(this.t, 4) < 0.35 ? Math.round(Math.sin(this.t * 40)) * 3 : 0;
    ctx.globalAlpha = this.alpha;
    ctx.drawImage(this.sprite, Math.round(x) + rustle, Math.round(this.y - camY));
    ctx.globalAlpha = 1;
  }
}


/** The stage exit: a gate with a swinging ゴール (GOAL) banner. */
class Goal {
  constructor(x, groundY, gate) {
    this.x = x;
    this.groundY = groundY;
    this.gate = gate;
    this.triggerX = x + gate.width / 2;
    this.reached = false;
    this.t = 0;
  }

  update(dt, game) {
    this.t += dt;
    const p = game.player;
    if (!this.reached && !p.hidden && p.x + p.w / 2 > this.triggerX) {
      this.reached = true;
      game.completeLevel();
    }
  }

  draw(ctx, camX, camY, alpha, time, hud) {
    const x = Math.round(this.x - camX);
    if (x < -200 || x > CONFIG.width + 200) return;
    const top = this.groundY + 3 - this.gate.height - camY;
    const bx = x + this.gate.width / 2;
    const by = top + 45;
    const swing = Math.round(Math.sin(this.t * 2) * 1) * 3;
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(bx - 33 + swing, by, 66, 30);
    ctx.fillStyle = '#fbf7ff';
    ctx.fillRect(bx - 30 + swing, by + 3, 60, 24);
    hud.text(ctx, 'ゴール', bx + swing, by + 2, 24, '#e8434f', 'center', false);   // "GOAL" in Japanese
  }
}


/* ---------------------------------------------------------------------
 * 12. PLAYER
 * ------------------------------------------------------------------- */
class Animator {
  constructor(animations) {
    this.animations = animations;   // { name: { frames, fps, loop } }
    this.current = null;
    this.time = 0;
  }
  play(name) {
    if (name !== this.current) { this.current = name; this.time = 0; }
  }
  update(dt, speed = 1) { this.time += dt * speed; }
  get index() {
    const a = this.animations[this.current];
    const i = Math.floor(this.time * a.fps);
    return a.loop ? i % a.frames.length : Math.min(i, a.frames.length - 1);
  }
  get frame() { return this.animations[this.current].frames[this.index]; }
}

/** Where the blaster's barrel is, measured from Clanker's feet (screen px). */
const PLAYER_GUN = { x: 36, y: 40 };

class Player {
  constructor(x, groundY, frames) {
    this.w = 30;                 // hitbox (smaller than the 48x60 sprite)
    this.h = 54;
    this.x = x;
    this.y = groundY - this.h;
    this.prevX = this.x;
    this.prevY = this.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.ground = null;          // the solid Clanker is standing on
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.jumpHeld = false;
    this.state = 'idle';
    this.squashX = 1;
    this.squashY = 1;
    this.turnDustTimer = 0;
    this.time = 0;
    this.hidden = false;
    this.small = false;
    this.drawScale = 1;
    this.warpScale = 1;
    this.charge = 0;             // seconds SHOOT has been held with the Blaster
    this.invuln = 0;             // seconds of blinking invulnerability after a hit
    this.frames = frames;
    this.shootCooldown = 0;
    this.shootAnim = 0;          // arm stays out briefly after a shot
    this.muzzle = 0;

    this.landTime = 0;           // brief landing squat (drawing only)
    this.hurtTime = 0;           // brief damage pose (drawing only)
    this.lastInvuln = 0;
    this.pose = null;            // special pose set by the game each frame (victory, defeat)
    this.animator = new Animator({
      idle: { frames: frames.idle, fps: 5, loop: true },
      walk: { frames: frames.walk, fps: 7, loop: true },
      run: { frames: frames.run, fps: 9, loop: true },
      jump: { frames: frames.jump, fps: 5, loop: false },
      fall: { frames: frames.fall, fps: 6, loop: true },
    });
    this.animator.play('idle');
  }

  update(dt, game) {
    const P = CONFIG.physics;
    let { controls } = game;
    const { level, particles } = game;
    if (this.bowT > 0) controls = NO_CONTROLS;               // bowing: hold still
    if (this.netT > 0) {                                      // caught in a net: mash any button to break free
      const c = game.controls;
      const mash = ['jump', 'left', 'right', 'shoot', 'down'].some((k) => c.justPressed(k));
      this.netT = Math.max(0, this.netT - dt - (mash ? 0.2 : 0));
      controls = NO_CONTROLS;
    }
    this.inked = Math.max(0, (this.inked || 0) - dt);
    this.prevX = this.x;
    this.prevY = this.y;
    this.time += dt;
    const solids = level.solidsNear(this);

    /* --- ride moving platforms --- */
    if (this.ground && this.ground.moving) {
      this.y += this.ground.dy;
      this.moveX(this.ground.dx, solids);
    }

    /* --- horizontal movement --- */
    const dir = controls.axisX();
    const topSpeed = P.runSpeed * (this.inked > 0 ? 0.55 : 1);
    const slip = this.onGround && level.isSlippery && level.isSlippery(this.x + this.w / 2);
    if (dir !== 0) {
      const turning = this.vx !== 0 && Math.sign(this.vx) !== dir;
      const accel = (this.onGround ? P.groundAccel : P.airAccel) * (turning ? P.turnBoost : 1) * (slip ? 0.3 : 1);
      this.vx = Util.approach(this.vx, dir * topSpeed, accel * dt);
      this.facing = dir;
      this.turnDustTimer -= dt;
      if (turning && this.onGround && Math.abs(this.vx) > 140 && this.turnDustTimer <= 0) {
        particles.dust(this.x + this.w / 2, this.y + this.h, 3, 0.6);
        this.turnDustTimer = 0.12;
      }
    } else {
      const friction = (this.onGround ? P.groundFriction : P.airFriction) * (slip ? 0.1 : 1);
      this.vx = Util.approach(this.vx, 0, friction * dt);
    }
    if (Math.abs(this.vx) > topSpeed) this.vx = Util.approach(this.vx, Math.sign(this.vx) * topSpeed, 1200 * dt);

    /* --- katana: tap ATTACK to slash; hold it to charge, let go for a charged slash --- */
    this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    this.shootAnim = Math.max(0, this.shootAnim - dt);
    this.muzzle = 0;
    // The blade sweeps the way Clanker faces (Up is the jump key, so there is no upward slash).
    this.aim = { dx: this.facing, dy: 0 };
    if (controls.justPressed('shoot') && this.shootCooldown === 0 && game.swingKatana('normal')) {
      this.shootCooldown = CONFIG.weapons.normal.cooldown;
    }
    if (controls.held('shoot')) {
      const C = CONFIG.charge, before = this.charge;
      this.charge += dt;
      if (before < C.level1 && this.charge >= C.level1) game.sound.play('charge1');
      if (before < C.level2 && this.charge >= C.level2) game.sound.play('charge2');
    } else {
      if (this.charge >= CONFIG.charge.level1) {
        const kind = this.charge >= CONFIG.charge.level2 ? 'charge2' : 'charge1';
        if (game.swingKatana(kind)) this.shootCooldown = 0.2;
      }
      this.charge = 0;
    }

    /* --- vertical: jumping + gravity --- */
    {
      /* jump: buffer + coyote time + variable height */
      this.jumpBuffer = controls.justPressed('jump') ? P.jumpBuffer : Math.max(0, this.jumpBuffer - dt);
      this.coyote = this.onGround ? P.coyoteTime : Math.max(0, this.coyote - dt);

      if (this.jumpBuffer > 0 && this.coyote > 0) {
        this.vy = -P.jumpVelocity;
        this.jumpBuffer = 0;
        this.coyote = 0;
        this.onGround = false;
        this.ground = null;
        this.jumpHeld = true;
        this.squashX = 0.78;
        this.squashY = 1.22;
        particles.dust(this.x + this.w / 2, this.y + this.h, 5);
        game.sound.play('jump');
      }
      if (this.jumpHeld && !controls.held('jump')) {
        if (this.vy < 0) this.vy *= P.jumpCut;
        this.jumpHeld = false;
      }
      if (this.vy >= 0) this.jumpHeld = false;

      /* gravity */
      const g = this.vy > 0 ? P.gravity * P.fallMultiplier : P.gravity;
      this.vy = Math.min(this.vy + g * dt, P.maxFall);
    }

    /* --- move and collide, one axis at a time --- */
    const wasOnGround = this.onGround;
    const impactSpeed = this.vy;
    this.moveX((this.vx + (this.windX || 0)) * dt, solids);    // (windX: a boss's gust pushing Clanker)
    this.windX = 0;
    this.moveY(this.vy * dt, solids);

    if (!wasOnGround && this.onGround) this.land(impactSpeed, particles);
    if (this.onGround && this.ground && this.ground.bounce && !wasOnGround) {        // bouncy awning / fishing net
      this.vy = -this.ground.bounce * (controls.held('jump') ? 1.08 : 1);
      this.onGround = false; this.ground = null;
      this.squashX = 1.3; this.squashY = 0.72;
      game.sound.play('enemyHop');
    }

    /* --- world bounds --- */
    if (this.x < 0) { this.x = 0; this.vx = 0; }
    if (this.x + this.w > level.width) { this.x = level.width - this.w; this.vx = 0; }
    if (this.y < 6) { this.y = 6; if (this.vy < 0) this.vy = 0; }   // sky ceiling
    if (this.y > level.height + 200) this.respawn(game.checkpoint);
    this.drawScale = 1;

    /* --- squash & stretch eases back to normal --- */
    const k = Math.min(1, dt * 12);
    this.squashX = Util.lerp(this.squashX, 1, k);
    this.squashY = Util.lerp(this.squashY, 1, k);

    this.updateAnimation(dt);
  }

  /** Horizontal collisions. One-way platforms never block sideways. */
  moveX(dx, solids) {
    this.x += dx;
    for (const s of solids) {
      if (s.oneway || !Util.overlaps(this, s)) continue;
      const pushLeft = dx > 0 || (dx === 0 && this.x + this.w / 2 < s.x + s.w / 2);
      this.x = pushLeft ? s.x - this.w : s.x + s.w;
      this.vx = 0;
    }
  }

  /** Vertical collisions. One-way platforms only catch Clanker from above. */
  moveY(dy, solids) {
    const prevBottom = this.y + this.h;
    this.y += dy;
    this.onGround = false;
    this.ground = null;
    for (const s of solids) {
      if (!Util.overlaps(this, s)) continue;
      if (s.oneway) {
        const tolerance = 2 + Math.abs(s.dy || 0);
        if (dy >= 0 && prevBottom <= s.y + tolerance) {
          this.y = s.y - this.h;
          this.onGround = true;
          this.ground = s;
          this.vy = 0;
        }
        continue;
      }
      if (dy > 0) {
        this.y = s.y - this.h;
        this.onGround = true;
        this.ground = s;
      } else {
        this.y = s.y + s.h;      // bumped head
        this.jumpHeld = false;
      }
      this.vy = 0;
    }
  }

  land(impactSpeed, particles) {
    const strength = Util.clamp(impactSpeed / 1000, 0, 1);
    this.squashX = 1 + 0.3 * strength;
    this.squashY = 1 - 0.25 * strength;
    if (impactSpeed > 200) this.landTime = 0.13;
    if (impactSpeed > 250) particles.dust(this.x + this.w / 2, this.y + this.h, Math.round(3 + 5 * strength));
  }

  /** Change hitbox size, keeping the feet in place. */
  setSmall(small, newX) {
    const w = small ? 16 : 30, h = small ? 27 : 54;
    const cx = this.x + this.w / 2, bottom = this.y + this.h;
    this.small = small;
    this.w = w;
    this.h = h;
    this.x = newX !== undefined ? newX : cx - w / 2;
    this.y = bottom - h;
    this.prevX = this.x;
    this.prevY = this.y;
  }

  /** Where full-size Clanker would fit right now (nudging sideways a little), or null. */
  growSpot(level) {
    const w = 30, h = 54, cx = this.x + this.w / 2, bottom = this.y + this.h;
    for (const dx of [0, -6, 6, -12, 12, -18, 18, -24, 24]) {
      const r = { x: cx - w / 2 + dx, y: bottom - h, w, h };
      if (r.x < 0 || r.x + w > level.width || r.y < 6) continue;
      if (!level.solidsNear(r).some((s) => !s.oneway && Util.overlaps(r, s))) return r.x;
    }
    return null;
  }

  respawn(point) {
    if (this.small) this.setSmall(false);
    this.drawScale = 1;
    this.warpScale = 1;
    this.charge = 0;
    this.x = point.x;
    this.y = point.y - this.h;
    this.prevX = this.x;
    this.prevY = this.y;
    this.vx = this.vy = 0;
    this.facing = 1;
    this.ground = null;
    this.onGround = false;
    this.bowT = 0;
    this.inked = 0;
    this.netT = 0;
  }

  updateAnimation(dt) {
    if (!this.onGround) this.state = this.vy < 0 ? 'jump' : 'fall';
    else this.state = Math.abs(this.vx) > 20 ? 'run' : 'idle';
    // walk at low speed, full run cycle at speed (drawing only; 'state' is unchanged)
    const anim = this.state === 'run' && Math.abs(this.vx) < CONFIG.physics.runSpeed * 0.6 ? 'walk' : this.state;
    this.anim = anim;

    this.landTime = Math.max(0, this.landTime - dt);
    if (this.invuln > this.lastInvuln + 0.2) this.hurtTime = 0.45;   // just got hit
    this.lastInvuln = this.invuln;
    this.hurtTime = Math.max(0, this.hurtTime - dt);

    this.animator.play(anim);
    const speed = anim === 'run' || anim === 'walk' ? 0.5 + Math.abs(this.vx) / CONFIG.physics.runSpeed : 1;
    this.animator.update(dt, speed);
  }

  /** Choose the frame to draw from what's happening (never changes gameplay). */
  pickFrame() {
    const F = this.frames, t = this.time;
    const loop = (list, fps) => list[Math.floor(t * fps) % list.length];
    if (this.pose === 'defeat') return F.defeat[F.defeat.length - 1];
    if (this.pose === 'victory') return loop(F.victory, 3);
    if (this.hurtTime > 0) return loop(F.hurt, 10);
    if (this.bowT > 0 && F.bow) {                                    // the secret bow
      const k = BOW.time - this.bowT;
      return F.bow[k < 0.08 ? 0 : k < 0.18 ? 1 : k < BOW.time - 0.25 ? 2 : k < BOW.time - 0.1 ? 3 : 4];
    }
    const anim = this.anim || this.state;
    if (this.shootAnim > 0) {
      const set = (this.muzzle > 0 ? F.recoil : F.aim)[anim] || F.aim.idle;
      return set[Math.min(this.animator.index, set.length - 1)];
    }
    if (this.charge >= CONFIG.charge.level1 * 0.5) {                 // holding SHOOT: blaster up and charging
      if (anim === 'idle') return loop(F.charge, 8);
      const set = F.aim[anim] || F.aim.idle;
      return set[Math.min(this.animator.index, set.length - 1)];
    }
    if (this.landTime > 0 && this.onGround && Math.abs(this.vx) < 120) return F.land[0];
    return this.animator.frame;
  }

  draw(ctx, camX, camY, alpha, time = 0) {
    if (this.hidden) return;
    const x = Util.lerp(this.prevX, this.x, alpha);
    const y = Util.lerp(this.prevY, this.y, alpha);
    const footX = Math.round(x + this.w / 2 - camX);
    const footY = Math.round(y + this.h - camY);
    const ds = this.drawScale * this.warpScale;
    if (ds < 0.04) return;

    // Mini-Ray glow
    if (this.small) {
      ctx.fillStyle = `rgba(88, 225, 234, ${0.2 + Math.sin(time * 8) * 0.08})`;
      ctx.beginPath();
      ctx.arc(footX, footY - 15, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft contact shadow when standing
    if (this.onGround) {
      ctx.fillStyle = 'rgba(27, 18, 51, 0.25)';
      ctx.fillRect(footX - Math.round(15 * ds), footY - 3, Math.round(30 * ds), 3);
    }

    // Charge Shot build-up: sparks drawn in toward the blaster
    const C = CONFIG.charge;
    if (this.charge >= C.level1 * 0.5) {
      const full = this.charge >= C.level2, lvl1 = this.charge >= C.level1;
      const col = full ? NEON.gold : NEON.cyan;
      const mx = footX - this.facing * 10, my = footY - 72;                      // around the raised blade
      for (let i = 0; i < (full ? 6 : 4); i++) {
        const a = time * 9 + i * (Math.PI * 2 / (full ? 6 : 4));
        const r = (full ? 18 : 24) - ((time * 60 + i * 7) % 12);
        ctx.fillStyle = col;
        ctx.fillRect(Math.round((mx + Math.cos(a) * r) / 3) * 3, Math.round((my + Math.sin(a) * r) / 3) * 3, 3, 3);
      }
      if (lvl1) Art.drawGlow(ctx, col, mx - 6, my - 6, 12, 12, full ? 0.7 : 0.45, 18);
    }

    const swing = this.slash && !this.slash.gone ? this.slash : null;
    if (!swing && this.charge < CONFIG.charge.level1 * 0.5 && this.pose !== 'defeat') this.drawKatana(ctx, footX, footY, ds, 'back');
    this.drawSprite(ctx, footX, footY, ds, 1);
    if (swing) this.drawKatana(ctx, footX, footY, ds, 'swing', swing);
    else if (this.charge >= CONFIG.charge.level1 * 0.5) this.drawKatana(ctx, footX, footY, ds, 'charge');
  }

  /** The katana: sheathed on Clanker's back, raised while charging, or mid-swing. */
  drawKatana(ctx, footX, footY, ds, mode, swing) {
    if (!Player.katana) Player.katana = { blade: buildKatana(false), saya: buildKatana(true), fire: buildKatana('fire'), ice: buildKatana('ice') };
    const K = Player.katana;
    const f = this.facing, gy = 6;                           // grip centre inside the sprite (art px * 2)
    ctx.save();
    ctx.translate(footX, footY);
    ctx.scale(f * ds, ds);
    let img = this.power ? K[this.power] : K.blade, ang;
    if (mode === 'back') {                                   // across the back, hilt over the shoulder
      img = K.saya;
      ctx.translate(-12, -40);
      ang = Math.PI * 0.8;
    } else if (mode === 'charge') {                          // raised high behind the head, trembling with power
      ctx.translate(10, -34);
      ang = -2.3 + Math.sin(this.time * 40) * 0.04;
    } else {
      const k = Util.clamp(swing.t / (swing.life * 0.72), 0, 1), e = 1 - (1 - k) * (1 - k);
      if (swing.spin) { ctx.translate(0, -30); ang = -2.4 + e * Math.PI * 2; }
      else if (swing.up) { ctx.translate(12, -36); ang = Util.lerp(0.5, -2.7, e); }
      else { ctx.translate(18, -30); ang = Util.lerp(-2.3, 0.7, e); }
      if (swing.dir !== f) ctx.scale(-1, 1);
    }
    ctx.rotate(ang);
    ctx.drawImage(img, -16, -gy);
    ctx.restore();
  }

  /** The current animation frame at a given feet position and scale. */
  drawSprite(ctx, footX, footY, ds, opacity) {
    let sy = this.squashY;
    if (this.state === 'idle') sy *= 1 + Math.sin(this.time * 3) * 0.02;    // breathing
    if (this.state === 'run' && this.onGround) footY -= Math.round(Math.abs(Math.sin(this.time * 15)) * 2);   // trotting bounce
    const frame = this.pickFrame();
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(footX, footY);
    let turn = 1;
    if (this.slash && !this.slash.gone && this.slash.spin) turn = Math.cos(this.slash.t / this.slash.life * Math.PI * 2) >= 0 ? 1 : -1;   // spins round
    ctx.scale(this.facing * turn * this.squashX * ds, sy * ds);
    const sa = (this.shootAnim > 0 || this.charge > 0.2) ? (this.shootAnim > 0 ? this.shotAim : this.aim) : null;
    if (sa && sa.dy < 0) {                               // lean back to point the cannon up
      const tilt = -0.28;
      ctx.translate(0, -30); ctx.rotate(tilt); ctx.translate(0, 30);
    }
    // soft cool rim light so Clanker pops against the night city
    const C = CONFIG.charge;
    if (this.charge >= C.level1 && Math.floor(this.time * (this.charge >= C.level2 ? 20 : 12)) % 2 === 0) {
      const rim = Art.rimOf(frame, this.charge >= C.level2 ? NEON.gold : NEON.cyan);   // charging glow
      ctx.globalAlpha = opacity * 0.9;
      ctx.drawImage(rim, -rim.width / 2, -frame.height - CONFIG.scale);
      ctx.globalAlpha = opacity;
    } else if (Player.nightRim) {
      const rim = Art.rimOf(frame, '#9ff3fa');
      ctx.globalAlpha = opacity * 0.45;
      ctx.drawImage(rim, -rim.width / 2, -frame.height - CONFIG.scale);
    }
    ctx.globalAlpha = opacity;
    ctx.drawImage(frame, -frame.width / 2, -frame.height);
    ctx.restore();
  }
}


/* ---------------------------------------------------------------------
 * 13. CAMERA — smooth follow, look-ahead, margins, clamped to the level
 * ------------------------------------------------------------------- */
class Camera {
  constructor(viewW, viewH) {
    this.w = viewW;
    this.h = viewH;
    this.x = 0;
    this.y = 0;
    this.prevX = 0;
    this.prevY = 0;
    this.look = 0;
    this.bounds = { w: viewW, h: viewH };
  }

  setBounds(w, h) { this.bounds = { w, h }; }

  clamp() {
    this.x = Util.clamp(this.x, 0, Math.max(0, this.bounds.w - this.w));
    this.y = Util.clamp(this.y, 0, Math.max(0, this.bounds.h - this.h));
  }

  targetFor(t) {
    return {
      x: t.x + t.w / 2 - this.w / 2 + this.look,
      y: t.y + t.h / 2 - this.h * CONFIG.camera.verticalAnchor,
    };
  }

  snapTo(target) {
    this.look = 0;
    const p = this.targetFor(target);
    this.x = p.x;
    this.y = p.y;
    this.clamp();
    this.prevX = this.x;
    this.prevY = this.y;
  }

  follow(target, dt) {
    const C = CONFIG.camera;
    this.prevX = this.x;
    this.prevY = this.y;
    this.look = Util.lerp(this.look, target.facing * C.lookAhead, Math.min(1, dt * C.lookSpeed));
    const p = this.targetFor(target);
    const k = 1 - Math.exp(-C.smoothing * dt);   // frame-rate independent smoothing
    this.x = Util.lerp(this.x, p.x, k);
    this.y = Util.lerp(this.y, p.y, k);

    // Hard margins: Clanker never drifts too far from the centre.
    const cx = target.x + target.w / 2;
    if (cx - this.x < C.marginX) this.x = cx - C.marginX;
    if (cx - this.x > this.w - C.marginX) this.x = cx - (this.w - C.marginX);
    this.clamp();
  }
}


/* ---------------------------------------------------------------------
 * 14. HUD
 * ------------------------------------------------------------------- */
class HUD {
  constructor(sprites) {
    this.sprites = sprites;
    this.reset();
  }

  reset() {
    this.helpAlpha = 1;
    this.movedFor = 0;
    this.pulse = 0;
    this.scoreShown = 0;
  }

  bump() { this.pulse = 1; }

  update(dt, game) {
    const p = game.player;
    if (game.state === 'play' && (Math.abs(p.vx) > 0 || !p.onGround)) this.movedFor += dt;
    if (this.movedFor > 4) this.helpAlpha = Math.max(0, this.helpAlpha - dt * 0.8);
    this.pulse = Math.max(0, this.pulse - dt * 4);
    const target = game.run ? game.run.score : 0;                    // score rolls up smoothly
    this.scoreShown = this.scoreShown < target
      ? Math.min(target, this.scoreShown + Math.max(20, (target - this.scoreShown) * dt * 8)) : target;
  }

  drawBossBar(ctx, boss) {
    const w = 460, x = (CONFIG.width - w) / 2, y = CONFIG.height - 54;
    this.panel(ctx, x, y, w, 39, NEON.red);
    const nameSize = boss.name.length > 10 ? 12 : 15;                        // longer names a little smaller
    this.text(ctx, boss.name, x + 15, y + (nameSize < 15 ? 14 : 12), nameSize, NEON.red);
    const bx = x + 166, bw = w - 184;
    ctx.fillStyle = NEON.purple;
    ctx.fillRect(bx, y + 13, bw, 12);
    if (boss.parts) {                                                        // one bar per brother
      const n = boss.parts.length, gap = 6, sw = (bw - gap * (n - 1)) / n;
      boss.parts.forEach((p, i) => {
        const sx = Math.round(bx + i * (sw + gap));
        ctx.fillStyle = NEON.ink; ctx.fillRect(sx, y + 13, Math.round(sw), 12);
        ctx.fillStyle = p.flash > 0 ? NEON.text : KT.colors[p.id];
        ctx.fillRect(sx, y + 13, Math.round(sw * Math.max(0, p.hp) / p.maxHp), 12);
      });
      return;
    }
    ctx.fillStyle = boss.flash > 0 ? NEON.text : boss.phase2 ? NEON.pink : NEON.red;
    ctx.fillRect(bx, y + 13, Math.round(bw * Math.max(0, boss.hp) / boss.maxHp), 12);
    ctx.fillStyle = NEON.gold;
    for (const k of boss.phaseMarks || [0.5]) ctx.fillRect(bx + Math.round(bw * k) - 1, y + 10, 3, 18);   // phase markers
  }

  /** Weapon panel: current weapon, its energy (special weapons) or charge (Blaster), and the weapons owned. */
  drawWeapon(ctx, game) {
    const r = game.run, type = r.weapon, W = CONFIG.weapons[type];
    const x = 384, y = 15, w = 192;
    const pw = r.katana;
    const color = pw === 'ice' ? WEAPON_COLORS.ice : pw === 'fire' ? WEAPON_COLORS.fire : WEAPON_COLORS[type];
    this.panel(ctx, x, y, w, 60, color);
    this.weaponIcon(ctx, pw ? `${pw}Katana` : type, x + 12, y + 12, 1);
    this.text(ctx, pw === 'ice' ? 'ICE KATANA' : pw === 'fire' ? 'FIRE KATANA' : W.name, x + 54, y + 12, 13, color);
    const bx = x + 54, bw = w - 66, by = y + 34;
    ctx.fillStyle = NEON.ink;
    ctx.fillRect(bx, by, bw, 9);
    if (type === 'normal') {                                            // charge meter
      const C = CONFIG.charge, ch = game.player ? game.player.charge : 0;
      const k = Util.clamp(ch / C.level2, 0, 1);
      ctx.fillStyle = ch >= C.level2 ? (Math.floor(game.time * 12) % 2 ? NEON.gold : NEON.text) : ch >= C.level1 ? NEON.cyan : NEON.line;
      ctx.fillRect(bx + 3, by + 3, Math.round((bw - 6) * k), 3);
      ctx.fillStyle = NEON.muted;
      ctx.fillRect(bx + 3 + Math.round((bw - 6) * C.level1 / C.level2), by, 3, 9);
    } else {                                                            // energy cells
      const e = r.energy[type] || 0, cells = W.energy / 2;
      for (let i = 0; i < cells; i++) {
        ctx.fillStyle = i < Math.ceil(e / 2) ? (e <= W.cost * 2 && Math.floor(game.time * 8) % 2 ? NEON.red : color) : NEON.purple;
        ctx.fillRect(bx + 3 + i * Math.floor((bw - 6) / cells), by + 3, Math.floor((bw - 6) / cells) - 1, 3);
      }
    }
    if (pw && game.boss && !game.boss.defeated) {                         // heat bar (boss fights)
      const H = CONFIG.fire.heat, k = Util.clamp((r.heat || 0) / H.max, 0, 1), hy = y + 47;
      ctx.fillStyle = NEON.ink;
      ctx.fillRect(bx, hy, bw, 8);
      const low = (r.heat || 0) < H.cost;
      ctx.fillStyle = low ? (Math.floor(game.time * 8) % 2 ? NEON.red : '#7a2a2a') : '#ffa63a';
      ctx.fillRect(bx + 2, hy + 2, Math.round((bw - 4) * k), 4);
      ctx.fillStyle = NEON.muted;                                         // notches: one per wave
      for (let i = 1; i < H.max / H.cost; i++) ctx.fillRect(bx + 2 + Math.round((bw - 4) * i * H.cost / H.max), hy, 2, 8);
    }
    // the weapons you own, as small dots under the panel
    const owned = CONFIG.weaponOrder.filter((k) => r.weapons.includes(k));
    owned.forEach((k, i) => {
      const dx = x + w / 2 - (owned.length * 18) / 2 + i * 18;
      ctx.fillStyle = NEON.ink;
      ctx.fillRect(dx, y + 63, 15, 9);
      ctx.fillStyle = k === type ? WEAPON_COLORS[k] : NEON.line;
      ctx.fillRect(dx + 3, y + 66, 9, 3);
    });
    if (owned.length > 1) this.text(ctx, 'Q / E', x + w / 2, y + 78, 12, NEON.muted, 'center');
  }

  /** Small pixel icon for each weapon. */
  weaponIcon(ctx, type, x, y, s = 1) {
    const c = WEAPON_COLORS[type], P = (px, py, pw, ph, col) => { ctx.fillStyle = col; ctx.fillRect(x + px * 3 * s, y + py * 3 * s, pw * 3 * s, ph * 3 * s); };
    P(0, 0, 11, 11, NEON.ink);
    if (type === 'iceKatana') { P(1, 8, 2, 2, '#e8434f'); P(3, 7, 1, 1, NEON.gold); P(2, 6, 1, 1, NEON.gold); P(3, 6, 2, 1, '#7fd6ff'); P(4, 5, 2, 1, '#bfeaff'); P(5, 4, 2, 1, '#7fd6ff'); P(6, 3, 2, 1, '#dff6ff'); P(7, 2, 2, 1, '#ffffff'); P(8, 1, 1, 1, '#ffffff'); P(8, 4, 1, 1, '#dff6ff'); P(4, 2, 1, 1, '#dff6ff'); }
    else if (type === 'fireKatana') { P(1, 8, 2, 2, '#e8434f'); P(3, 7, 1, 1, NEON.gold); P(2, 6, 1, 1, NEON.gold); P(3, 6, 2, 1, '#ffa63a'); P(4, 5, 2, 1, '#ffa63a'); P(5, 4, 2, 1, '#ff5a2a'); P(6, 3, 2, 1, '#ffd84a'); P(7, 2, 2, 1, '#ffd84a'); P(8, 1, 1, 1, '#ffffff'); P(5, 2, 1, 1, '#ff7a2e'); }
    else if (type === 'normal') { P(1, 8, 2, 2, '#e8434f'); P(3, 7, 1, 1, NEON.gold); P(2, 6, 1, 1, NEON.gold); P(3, 6, 1, 1, '#ffffff'); P(4, 5, 1, 1, '#ffffff'); P(5, 4, 1, 1, '#ffffff'); P(6, 3, 1, 1, '#ffffff'); P(7, 2, 1, 1, '#ffffff'); P(8, 1, 1, 1, c); }
    else if (type === 'ice') { P(3, 1, 5, 9, '#dff6ff'); P(3, 3, 5, 3, c); P(4, 1, 3, 1, '#9fdcf5'); P(2, 5, 1, 1, '#ffffff'); P(8, 7, 1, 1, '#ffffff'); }
    else if (type === 'fire') { P(4, 1, 3, 3, NEON.gold); P(3, 3, 5, 5, c); P(4, 8, 3, 2, NEON.red); }
    else if (type === 'thunder') { P(5, 1, 3, 3, NEON.gold); P(4, 4, 3, 2, NEON.gold); P(3, 6, 3, 3, c); }
  }

  drawMute(ctx, muted) {
    const x = CONFIG.width - 54, y = CONFIG.height - 45;
    ctx.fillStyle = 'rgba(17, 21, 46, 0.85)';
    ctx.fillRect(x, y, 39, 30);
    ctx.fillStyle = NEON.muted;
    ctx.fillRect(x + 6, y + 12, 6, 6);                                  // speaker
    ctx.fillRect(x + 12, y + 9, 3, 12);
    ctx.fillRect(x + 15, y + 6, 3, 18);
    if (muted) {
      ctx.fillStyle = NEON.red;
      for (let i = 0; i < 4; i++) { ctx.fillRect(x + 21 + i * 3, y + 9 + i * 3, 3, 3); ctx.fillRect(x + 30 - i * 3, y + 9 + i * 3, 3, 3); }
    } else {
      ctx.fillRect(x + 21, y + 12, 3, 6);
      ctx.fillRect(x + 27, y + 9, 3, 12);
    }
  }

  drawBanner(ctx, b) {
    const k = b.t < 0.3 ? Util.easeOut(b.t / 0.3) : b.t > b.life - 0.3 ? Util.easeOut(Math.max(0, b.life - b.t) / 0.3) : 1;
    const w = 700, h = 66, x = (CONFIG.width - w) / 2, y = Math.round(Util.lerp(-h, 102, k));
    this.panel(ctx, x, y, w, h);
    this.text(ctx, b.title, CONFIG.width / 2, y + 11, 24, NEON.gold, 'center');
    this.text(ctx, b.sub, CONFIG.width / 2, y + 41, 13, PALETTE.text, 'center');
  }

  text(ctx, str, x, y, size, color, align = 'left', shadow = true) {
    Font.draw(ctx, str, x, y + 2, size, color, align, shadow ? NEON.ink : null);
  }

  /** Dark navy panel with a thin neon border (gold = stats, cyan = tools, red = danger). */
  panel(ctx, x, y, w, h, border = NEON.gold) {
    ctx.fillStyle = NEON.ink;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = border;
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = 'rgba(17, 21, 46, 0.96)';
    ctx.clearRect(x + 6, y + 6, w - 12, h - 12);
    ctx.fillStyle = NEON.ink;
    ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
    ctx.fillStyle = NEON.navy;
    ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
    ctx.fillStyle = 'rgba(37, 38, 75, 0.6)';            // faint inner highlight row
    ctx.fillRect(x + 6, y + 6, w - 12, 3);
  }

  draw(ctx, game) {
    const s = game.stats, r = game.run;
    if (!r || !s) return;
    // left: name, lives, hearts, score, combo
    this.panel(ctx, 15, 15, 258, 78);
    this.text(ctx, 'CLANKER', 30, 24, 18, NEON.gold);
    this.text(ctx, `×${r.lives}`, 124, 24, 18, NEON.text);
    for (let i = 0; i < 3; i++) {
      const img = i < r.hearts ? this.sprites.hearts.full : this.sprites.hearts.empty;
      const beat = i === r.hearts - 1 && r.hearts === 1 && Math.floor(game.time * 4) % 2 === 0 ? -3 : 0;
      ctx.drawImage(img, 186 + i * 27, 21 + beat);
    }
    this.text(ctx, 'SCORE', 30, 51, 13, NEON.muted);
    this.text(ctx, String(Math.floor(this.scoreShown)).padStart(7, '0'), 96, 51, 18, NEON.text);
    if (r.combo >= 2 && r.comboTimer > 0) {
      const mult = Game.comboMultiplier(r.combo);
      this.text(ctx, `COMBO ${r.combo}${mult > 1 ? ` ×${mult}` : ''}`, 30, 71, 13, mult > 1 ? NEON.pink : NEON.text);
      ctx.fillStyle = NEON.pink;
      ctx.fillRect(170, 76, Math.round(90 * r.comboTimer / Game.COMBO_WINDOW), 3);
    }

    // right: koban, rare charms and cranes, stage timer
    const rx = CONFIG.width - 207;
    this.panel(ctx, rx, 15, 192, 102);
    const k = this.sprites.koban, scale = 0.85 + this.pulse * 0.3;
    ctx.save();
    ctx.translate(rx + 34, 38);
    ctx.scale(scale, scale);
    ctx.drawImage(k, -k.width / 2, -k.height / 2);
    ctx.restore();
    this.text(ctx, `${String(s.koban).padStart(2, '0')}/${s.totalKoban}`, rx + 62, 29, 22, this.pulse > 0 ? NEON.gold : NEON.text);
    ctx.save();
    ctx.translate(rx + 30, 70);
    ctx.scale(0.6, 0.6);
    ctx.drawImage(this.sprites.omamori, -this.sprites.omamori.width / 2, -this.sprites.omamori.height / 2);
    ctx.restore();
    this.text(ctx, `${s.omamori}/${s.totalOmamori}`, rx + 46, 63, 14, s.totalOmamori && s.omamori === s.totalOmamori ? NEON.gold : NEON.text);
    ctx.save();
    ctx.translate(rx + 112, 70);
    ctx.scale(0.6, 0.6);
    ctx.drawImage(this.sprites.tsuru, -this.sprites.tsuru.width / 2, -this.sprites.tsuru.height / 2);
    ctx.restore();
    this.text(ctx, `${s.tsuru}/${s.totalTsuru}`, rx + 134, 63, 14, s.totalTsuru && s.tsuru === s.totalTsuru ? NEON.gold : NEON.text);
    ctx.fillStyle = NEON.line;
    ctx.fillRect(rx + 12, 84, 168, 3);                                         // divider
    this.text(ctx, game.level.hudName, rx + 12, 93, 12, NEON.muted);
    this.text(ctx, Util.formatTime(s.time), rx + 180, 90, 13, NEON.cyan, 'right');

    this.drawWeapon(ctx, game);
    if (game.boss && game.boss.alive && game.boss.state !== 'drop') this.drawBossBar(ctx, game.boss);
    this.drawMute(ctx, game.sound.muted);

    if (this.helpAlpha > 0 && game.state !== 'intro' && game.stageId === '1-1') {
      ctx.globalAlpha = this.helpAlpha;
      const w = 860, x = (CONFIG.width - w) / 2, y = CONFIG.height - 66;
      this.panel(ctx, x, y, w, 42, NEON.line);
      this.text(ctx, '← → MOVE  ↑/SPACE JUMP  J/X SLASH (HOLD = CHARGE)  ESC PAUSE  M SOUND',
        CONFIG.width / 2, y + 13, 15, NEON.text, 'center');
      ctx.globalAlpha = 1;
    }
  }
}


/* 15. SOUND now lives in audio.js (effects + music). */


/* ---------------------------------------------------------------------
 * 16. GADGETS — inventory, cooldowns and Clanker's four abilities
 *     Jet Pack (fly) · Warp Portal (blink) · Mini-Ray (shrink) ·
 *     Rewind Watch (turn back time)
 * ------------------------------------------------------------------- */


/** HUD / shot colours per weapon. */
const WEAPON_COLORS = { normal: NEON.cyan, charge1: NEON.cyan, charge2: NEON.gold, ice: '#7fd6ff', fire: '#ff7a2e', thunder: '#ffd84a' };

/** Ramune soda bottle: refills special-weapon energy. */
function buildRamune() {
  return Art.upscale(Art.grid(7, 12, (x, y) => {
    if (y <= 1) return x >= 2 && x <= 4 ? (y === 0 ? NEON.pink : '#dff6ff') : null;
    if (y <= 3) return x >= 1 && x <= 5 ? (x === 3 && y === 3 ? '#ffffff' : '#9fdcf5') : null;   // marble neck
    if (y >= 6 && y <= 8) return y === 7 ? '#ffffff' : '#3d7fe0';                                  // label
    return x === 0 ? '#ffffff' : x === 6 ? '#5fb8f0' : '#9fdcf5';
  }, PALETTE.outline));
}

/** A ramune bottle dropped by a defeated yokai: falls, sits a few seconds, refills weapon energy. */
class EnergyPickup {
  constructor(x, y, sprite) {
    Object.assign(this, { x: x - 10, y: y - 18, w: 21, h: 36, vy: -260, sprite, t: 0, gone: false, onGround: false });
  }
  update(dt, game) {
    this.t += dt;
    if (!this.onGround) {
      this.vy = Math.min(this.vy + 1400 * dt, 600);
      this.y += this.vy * dt;
      for (const s of game.level.solidsNear(this)) {
        if (this.vy > 0 && Util.overlaps(this, s) && this.y + this.h - this.vy * dt <= s.y + 2) { this.y = s.y - this.h; this.onGround = true; this.vy = 0; }
      }
      if (this.y > CONFIG.height) this.gone = true;
    }
    if (this.t > 8) this.gone = true;
    if (!this.gone && Util.overlaps(this, game.player) && !game.player.hidden) {
      this.gone = true;
      game.refillEnergy(10, this.x + this.w / 2, this.y);
    }
  }
  draw(ctx, camX, camY) {
    if (this.gone || (this.t > 6 && Math.floor(this.t * 10) % 2)) return;
    ctx.drawImage(this.sprite, Math.round(this.x - camX), Math.round(this.y - camY));
  }
}

/* ---------------------------------------------------------------------
 * 17. GAME — owns every system.
 *     Screens (menus, pause, results) live in screens.js; when no
 *     screen is open the game world runs.
 *     World states: intro → play ⇄ respawn / dying → clear | bossDefeat
 * ------------------------------------------------------------------- */
const INTRO = { slideIn: [0.35, 0.75], typeEnd: 1.6, slideOut: [2.7, 3.1] };

class Game {
  static comboMultiplier(combo) { return combo >= 20 ? 4 : combo >= 10 ? 3 : combo >= 5 ? 2 : 1; }

  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    const trim = (img) => img;                    // 16-bit item cells are 24x24 art (48 px)
    const shrink = (img, k) => {                  // smaller coins in the level (the HUD keeps the big ones)
      const [cv, c] = Art.canvas(Math.round(img.width * k), Math.round(img.height * k));
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, cv.width, cv.height);
      return cv;
    };
    const spin = (k) => Array.from({ length: 6 }, (_, i) => shrink(A16.pr(`${k}_spin_${i}`), CONFIG.coinScale));
    this.sprites = {
      player: buildPlayerFrames(),
      decor: buildDecor(),
      kobanSpin: spin('yen5'),
      yen50Spin: spin('yen50'),
      koban: A16.pr('yen5'),
      yen50: A16.pr('yen50'),
      omamori: A16.pr('omamori'),
      tsuru: trim(A16.fx('pickups', 1)),
      fireOrb: A16.pr('fire_orb'),
      iceOrb: A16.pr('ice_orb'),
      ramune: trim(A16.fx('pickups', 2)),
      chochin: A16.pr('chochin'),
      hearts: { full: A16.prop('heart_full'), empty: A16.prop('heart_empty') },
      bird: { perch: A16.prop('bird_perch'), up: A16.prop('bird_up'), down: A16.prop('bird_down') },
      lantern: { lit: A16.pr('lantern_cp'), unlit: A16.pr('lantern_cp') },
      tufts: { '-1': A16.prop('tuft_-1'), '0': A16.prop('tuft_0'), '1': A16.prop('tuft_1') },
      gate: A16.prop('gate'),
      enemies: buildEnemySprites(),
      boss: new BossArt(),
    };

    this.settings = new Settings();
    this.save = new SaveData();
    this.scores = new HighScores();
    this.input = new Input();
    this.sound = new Sound(this.settings);
    setTimeout(() => this.applyRetroStyle(), 0);
    this.music = new Music(this.sound);
    this.sound.onUnlock = () => this.music.onUnlock();
    this.pointer = new Pointer(canvas);
    this.touch = new TouchControls(this);

    this.controls = NO_CONTROLS;
    this.enemies = [];          // rectangles the Warp Portal must avoid
    this.enemyList = [];
    this.hazards = [];          // boss cans and shockwaves (they hurt)
    this.hazardsFx = [];        // harmless debris
    this.shots = [];            // Clanker's katana swings
    this.boss = null;
    this.particles = new Particles();
    this.popups = new Popups();
    this.hud = new HUD(this.sprites);
    this.debug = false;
    this.paused = false;
    this.fps = 60;
    this.time = 0;
    this.fade = { value: 1, target: 1, speed: 1, onDone: null, busy: false };
    this.shakeMag = 0;
    this.shakeTime = 0;
    this.banner = null;
    this.screenFlash = 0;
    this.damageFlash = 0;
    this.fx = Art.canvas(CONFIG.width, CONFIG.height);
    this.levels = {};
    this.backgrounds = {};
    this.camera = new Camera(CONFIG.width, CONFIG.height);
    this.player = null;
    this.level = null;
    this.run = null;
    this.screen = null;
    this.state = 'menu';
    this.stateTime = 0;

    this.accumulator = 0;
    this.lastTime = 0;
    this.loop = this.loop.bind(this);

    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('fullscreenchange', () => this.resize());
    window.addEventListener('blur', () => { this.paused = true; this.sound.suspend(); this.input.clear(); });
    window.addEventListener('focus', () => { this.paused = false; this.sound.unlock(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.paused = true; this.sound.suspend(); } });
    const wake = () => { this.paused = false; this.sound.unlock(); };
    canvas.addEventListener('pointerdown', () => { wake(); canvas.focus(); });
    window.addEventListener('keydown', wake);

    this.menuScene = new MenuScene(this);
    this.goToTitle(false);
    this.fadeTo(0, 0.6);
  }

  /* --- levels, backgrounds, stages ---------------------------------- */
  getLevel(key) {
    if (!this.levels[key]) this.levels[key] = new Level(LEVELS[key], this.sprites);
    return this.levels[key];
  }

  getBackground(theme) {
    if (!this.backgrounds[theme]) this.backgrounds[theme] = theme.startsWith('bamboo') ? new BambooBackground(theme) : theme.startsWith('harbor') ? new HarborBackground(theme) : new Background(CONFIG.height - 2 * T, theme);
    return this.backgrounds[theme];
  }

  /* --- screens and transitions --------------------------------------- */
  openScreen(screen, fade = true) {
    const go = () => {
      this.screen = screen;
      if (screen.enter) screen.enter();
      if (screen.music) this.music.play(screen.music);
    };
    if (fade) this.transition(go); else go();
  }

  closeScreen() { this.screen = null; }

  /** Fade to black, run fn, fade back in. */
  transition(fn, outTime = 0.3, inTime = 0.35) {
    if (this.fade.busy) return false;
    this.fade.busy = true;
    this.fadeTo(1, outTime, () => {
      fn();
      this.fadeTo(0, inTime, () => { this.fade.busy = false; });
    });
    return true;
  }

  goToTitle(fade = true) {
    const go = () => {                       // runs once the screen is black
      this.run = null;
      this.state = 'menu';
      this.screen = new TitleScreen(this);
      this.screen.enter();
      this.music.play('menu');
    };
    if (fade) this.transition(go); else go();
  }

  /** Start a fresh adventure (score 0, 3 lives) at a stage. */
  startRun(stageId) {
    this.run = {
      score: 0, lives: 3, hearts: 3, koban: 0, omamori: 0, tsuru: 0, enemies: 0, time: 0, weapon: 'normal', weapons: ['normal'], energy: {},
      combo: 0, comboTimer: 0, bestCombo: 0, nextLife: 10000,
      startStage: stageId, secrets: 0, damageTaken: 0, bossNoHit: true,
      stageLog: [],
    };
    this.hud.scoreShown = 0;
    this.transition(() => this.loadStage(stageId));
  }

  loadStage(stageId) {
    const stage = findStage(stageId);
    this.stageId = stageId;
    this.stage = stage;
    this.screen = null;
    this.level = this.getLevel(stage.level);
    this.background = this.getBackground(this.level.theme);
    this.background.levelWidth = this.level.width;
    Player.nightRim = this.level.night;
    this.camera.setBounds(this.level.width, this.level.height);
    this.stageStart = {
      score: this.run.score, koban: this.run.koban, omamori: this.run.omamori, tsuru: this.run.tsuru,
      enemies: this.run.enemies, secrets: this.run.secrets, weapon: this.run.weapon,
    };
    this.startLevel();
    this.music.play(stage.boss ? 'boss' : WORLDS[stage.world - 1].music);
  }

  /** Restart the current stage from the pause menu (score rolls back to the stage start). */
  restartStage() {
    const r = this.run, st = this.stageStart;
    Object.assign(r, {
      score: st.score, koban: st.koban, omamori: st.omamori, tsuru: st.tsuru, enemies: st.enemies,
      secrets: st.secrets, weapon: st.weapon, combo: 0,
    });
    this.hud.scoreShown = r.score;
    this.transition(() => this.loadStage(this.stageId));
  }

  /** (Re)build the current stage: fresh entities, stats and intro. */
  startLevel() {
    const L = this.level;
    this.movers = [...L.moverDefs.map((d) => new MovingPlatform(d)), ...(L.buoyXs || []).map((x) => new Buoy(x, L.groundY))];
    L.movers = this.movers;
    this.pickups = [
      ...L.kobanSpots.map((p) => new Pickup(p.x, p.y, p.yen === 50 ? this.sprites.yen50Spin : this.sprites.kobanSpin, 'koban', p.yen === 50 ? 500 : 100)),
      ...L.omamoriSpots.map((p) => new Pickup(p.x, p.y, this.sprites.omamori, 'omamori')),
      ...L.tsuruSpots.map((p) => new Pickup(p.x, p.y, this.sprites.tsuru, 'tsuru')),
      ...L.fireSpots.map((p) => new Pickup(p.x, p.y, this.sprites.fireOrb, 'fire')),
      ...L.iceSpots.map((p) => new Pickup(p.x, p.y, this.sprites.iceOrb, 'ice')),
    ];
    this.droppers = L.dropperDefs.map((d) => new TileDropper(d, L.groundY));
    if (L.barrelDropperDef) this.droppers.push(new BarrelDropper(L.barrelDropperDef));
    for (const w of L.waveDefs || []) this.droppers.push(new WaveZone(w, L.groundY));
    this.shots = [];
    this.birds = L.birdSpots.map((s) => new Bird(s, this.sprites.bird));
    this.checkpoints = L.checkpointXs.map((x) => new Checkpoint(x, L.groundY, this.sprites.lantern));
    this.covers = L.secretDefs.map((d) => new SecretCover(d));
    this.goal = L.goalX !== null ? new Goal(L.goalX, L.goalY, this.sprites.gate) : null;
    L.solids = L.solids.filter((s) => !s.crate);          // levels are cached: drop any leftover boss crates
    L.restoreCrates();
    this.enemyList = L.enemyDefs.map((d) => (SEA_TYPES.has(d.type) ? new SeaEnemy(d) : new Enemy(d, this.sprites.enemies)));
    this.boss = !L.bossDef ? null
      : L.bossDef.type === 'mechaKappa' ? new BossMechaKappa(L.width, L.groundY)
      : L.bossDef.type === 'bambooSpirit' ? new BossBambooSpirit(L.width, L.groundY)
      : L.bossDef.type === 'kamaitachi' ? new BossKamaitachi(L.width, L.groundY)
      : new Boss(L.bossDef.x, L.groundY, this.sprites.boss);
    this.hazards = [];
    this.hazardsFx = [];
    this.bossExplodedAt = null;
    if (this.boss && this.run.katana === 'ice') this.run.katana = 'fire';
    this.run.heat = CONFIG.fire.heat.max;   // no ice in boss fights: it becomes fire

    this.checkpoint = { ...L.spawn };
    this.lastSafe = { ...L.spawn };
    this.player = new Player(L.spawn.x, L.spawn.y, this.sprites.player);
    this.camera.snapTo(this.player);
    this.player.y = -90;                       // Clanker drops in from the sky
    this.player.prevY = this.player.y;

    // Special weapons start every stage with full energy.
    for (const k of this.run.weapons) if (CONFIG.weapons[k].energy) this.run.energy[k] = CONFIG.weapons[k].energy;
    this.drops = [];
    this.run.hearts = 3;
    this.run.combo = 0;
    this.stats = {
      koban: 0, totalKoban: L.kobanSpots.length, omamori: 0, totalOmamori: L.omamoriSpots.length,
      tsuru: 0, totalTsuru: L.tsuruSpots.length, secrets: 0, totalSecrets: this.covers.length, time: 0, enemies: 0,
    };
    this.particles.clear();
    this.popups.clear();
    this.hud.helpAlpha = 1;
    this.hud.movedFor = 0;
    this.goTimer = 0;
    this.banner = null;
    this.tally = null;
    this.setState('intro');
  }

  setState(state) {
    this.state = state;
    this.stateTime = 0;
    this.controls = (state === 'play' || state === 'bossDefeat') ? this.input : state === 'clear' ? AUTO_WALK : NO_CONTROLS;
  }

  fadeTo(target, duration, onDone = null) {
    this.fade.target = target;
    this.fade.speed = Math.abs(target - this.fade.value) / Math.max(0.01, duration);
    this.fade.onDone = onDone;
    if (target === this.fade.value && onDone) { this.fade.onDone = null; onDone(); }
  }

  updateFade(dt) {
    const f = this.fade;
    if (f.value === f.target) return;
    f.value = Util.approach(f.value, f.target, f.speed * dt);
    if (f.value === f.target && f.onDone) {
      const cb = f.onDone;
      f.onDone = null;
      cb();
    }
  }

  addShake(mag, time) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTime = Math.max(this.shakeTime, time);
  }

  showBanner(title, sub) { this.banner = { title, sub, t: 0, life: 3.4 }; }

  /** Fit the 16:9 canvas inside the window (or the screen in fullscreen). */
  resize() {
    const s = Math.min(window.innerWidth / CONFIG.width, window.innerHeight / CONFIG.height);
    this.canvas.style.width = `${Math.floor(CONFIG.width * s)}px`;
    this.canvas.style.height = `${Math.floor(CONFIG.height * s)}px`;
  }

  /* --- scoring --------------------------------------------------------- */
  addScore(base, x, y, comboable = true) {
    const r = this.run;
    if (!r) return 0;
    let mult = 1;
    if (comboable) {
      r.combo++;
      r.comboTimer = Game.COMBO_WINDOW;
      r.bestCombo = Math.max(r.bestCombo, r.combo);
      mult = Game.comboMultiplier(r.combo);
      if (r.combo === 5 || r.combo === 10 || r.combo === 20) {
        this.sound.play('combo');
        this.popups.add(`COMBO ×${mult}!`, x, y - 30, NEON.gold, 20);
      }
    }
    const pts = base * mult;
    r.score += pts;
    if (x !== undefined) this.popups.add(String(pts), x, y, mult > 1 ? NEON.gold : NEON.text, 14);
    while (r.score >= r.nextLife) {
      r.nextLife += 10000;
      r.lives++;
      this.sound.play('oneUp');
      if (this.player) this.popups.add('1UP!', this.player.x + this.player.w / 2, this.player.y - 40, NEON.cyan, 22);
    }
    return pts;
  }

  collectItem(kind, x, y, value = 100) {
    if (kind === 'fire' || kind === 'ice') {                     // power-up orbs
      const r = this.run;
      if (kind === 'fire' && r.katana !== 'ice') {               // FIRE ORB: the katana catches fire
        if (r.katana !== 'fire') this.popups.add('FIRE KATANA!', x, y - 40, '#ffa63a', 20);
        r.katana = 'fire';
      } else if (kind === 'ice') {                               // ICE ORB (needs the fire katana first)
        if (r.katana !== 'ice') this.popups.add('ICE KATANA!', x, y - 40, '#7fd6ff', 20);
        r.katana = 'ice';
      }
      this.sound.play('unlock');
      this.addScore(1000, x, y - 14, false);
      if (kind === 'ice') this.particles.sparkle(x, y, 20); else this.particles.explosion(x, y, 0.5);
      return;
    }
    this.stats[kind]++;
    this.run[kind]++;
    this.sound.play(kind);
    if (kind === 'koban') {
      this.hud.bump();
      if (value > 100) { this.sound.play('omamori'); this.popups.add('50 YEN!', x, y - 44, '#dfe4ee', 16); }
      this.addScore(value, x, y - 20, true);
    } else {
      const name = kind === 'omamori' ? 'OMAMORI CHARM!' : 'PAPER CRANE!';
      this.popups.add(name, x, y - 40, kind === 'omamori' ? NEON.red : '#ffd6e2', 20);
      this.addScore(kind === 'omamori' ? 1500 : 2000, x, y - 14, false);
    }
  }

  /** Switch to an owned weapon (Q / E to cycle, 1-4 to pick). */
  selectWeapon(type) {
    const r = this.run;
    if (!r.weapons.includes(type) || r.weapon === type) return;
    r.weapon = type;
    this.player.charge = 0;
    this.sound.play('weaponSwitch');
    this.popups.add(CONFIG.weapons[type].name, this.player.x + this.player.w / 2, this.player.y - 30, WEAPON_COLORS[type], 13);
  }

  cycleWeapon(dir) {
    const owned = CONFIG.weaponOrder.filter((k) => this.run.weapons.includes(k));
    const i = owned.indexOf(this.run.weapon);
    this.selectWeapon(owned[Util.mod(i + dir, owned.length)]);
  }

  /** Ramune: tops up the selected special weapon, or the emptiest one. */
  refillEnergy(amount, x, y) {
    const r = this.run;
    const specials = r.weapons.filter((k) => CONFIG.weapons[k].energy);
    if (!specials.length) { this.addScore(200, x, y - 20, false); this.sound.play('koban'); return; }
    const target = CONFIG.weapons[r.weapon].energy ? r.weapon
      : specials.reduce((a, b) => (r.energy[a] / CONFIG.weapons[a].energy <= r.energy[b] / CONFIG.weapons[b].energy ? a : b));
    r.energy[target] = Math.min(CONFIG.weapons[target].energy, (r.energy[target] || 0) + amount);
    this.sound.play('weapon');
    this.particles.sparkle(x, y, 10);
    this.popups.add('ENERGY +', x, y - 30, WEAPON_COLORS[target], 13);
  }

  /** Beating a boss hands Clanker its weapon (kept in the save). */
  unlockWeapon(type) {
    if (!type) return;
    this.save.unlockWeapon(type);
    if (!this.run.weapons.includes(type)) this.run.weapons.push(type);
    this.run.energy[type] = CONFIG.weapons[type].energy;
    this.newWeapon = type;
  }


  /** Swing the katana. Returns false while the previous swing is still under way. */
  swingKatana(type = 'normal') {
    const p = this.player;
    if (p.slash && !p.slash.gone && p.slash.t < p.slash.life * 0.7) return false;
    const aim = p.aim || { dx: p.facing, dy: 0 };
    p.shotAim = aim;
    p.slash = new Slash(type, p, aim.dy < 0);
    p.shootAnim = p.slash.life;
    this.shots.push(p.slash);
    this.sound.play(type === 'normal' ? 'slash' : type === 'charge1' ? 'slash2' : 'slash3');
    if (type === 'charge2') this.addShake(3, 0.12);
    if (this.run.katana) this.launchFlames(type, aim, this.run.katana);
    return true;
  }

  /** The fire (or ice) katana flings waves (at most CONFIG.fire.max at a time). */
  launchFlames(type, aim, element = 'fire') {
    const p = this.player, cx = p.x + p.w / 2, cy = p.y + p.h / 2 - 6;
    const waves = this.shots.filter((s) => s instanceof FlameWave && !s.gone).length;
    if (waves >= CONFIG.fire.max) return;
    if (this.boss && !this.boss.defeated) {                    // in boss fights fire costs heat
      const H = CONFIG.fire.heat, cost = type === 'normal' ? H.cost : H.chargeCost;
      if (this.run.heat < cost) {                               // too hot: just a puff of smoke
        for (let i = 0; i < 5; i++) this.particles.emit({ x: cx + p.facing * 30, y: cy, vx: p.facing * 60 + (Math.random() - 0.5) * 60, vy: -60 - Math.random() * 60, gravity: -40, life: 0.4, size: 6, color: Math.random() < 0.5 ? '#6b6478' : '#9a93a6' });
        if (!this.heatWarnT || this.time - this.heatWarnT > 1.2) { this.heatWarnT = this.time; this.popups.add('TOO HOT!', cx, p.y - 24, '#ffa63a', 12); }
        return;
      }
      this.run.heat -= cost;
    }
    if (type === 'charge2') {                                   // spin: fire both ways
      for (const d of [1, -1]) this.shots.push(new FlameWave(type, cx + d * 30, cy, d, 0, element));
    } else if (aim.dy < 0) {
      this.shots.push(new FlameWave(type, cx, p.y - 20, 0, -1, element));
    } else {
      this.shots.push(new FlameWave(type, cx + p.facing * 34, cy, p.facing, 0, element));
    }
    this.sound.play(element === 'ice' ? 'freeze' : 'fireball');
  }

  /** Shots against enemies, the boss and the boss's cans. */
  resolveShots() {
    for (const shot of this.shots) {
      if (shot.gone || shot.active === false) continue;
      for (const e of this.enemyList) {
        if (!e.alive || shot.hit.has(e) || !Util.overlaps(shot, e)) continue;
        const dir = shot.spin ? Math.sign(e.x + e.w / 2 - (shot.x + shot.w / 2)) || 1 : Math.sign(shot.vx);
        const weak = CONFIG.weaknesses[e.type] === shot.type;
        const shatter = e.frozen > 0;                       // a frozen yokai shatters at the next hit
        const killed = e.damage(shatter ? 99 : shot.damage * (weak ? 2 : 1), dir, this, shot);
        shot.hit.add(e);
        if (shatter) {
          this.popups.add('SHATTER!', e.x + e.w / 2, e.y - 24, '#bfeaff', 13);
          for (let i = 0; i < 14; i++) this.particles.emit({ x: e.x + Math.random() * e.w, y: e.y + Math.random() * e.h, vx: (Math.random() - 0.5) * 380, vy: -120 - Math.random() * 260, gravity: 1100, life: 0.6, size: Math.random() < 0.5 ? 6 : 3, color: ['#dff6ff', '#7fd6ff', '#ffffff'][i % 3], front: true });
        }
        if (shot.melee) { shot.burst(this, 6, e); this.sound.play('slashHit'); this.addShake(2, 0.06); }
        if (weak) this.popups.add('WEAK!', e.x + e.w / 2, e.y - 24, WEAPON_COLORS[shot.type], 13);
        if (killed) this.defeatEnemy(e);
        else if (shot.type === 'ice') { e.frozen = CONFIG.ice.freeze; e.telegraph = 0; e.flash = 0; this.sound.play('freeze'); this.popups.add('FROZEN!', e.x + e.w / 2, e.y - 24, '#7fd6ff', 13); }
        if (shot.pierce > 0 && (!e.armored || shot.type === 'thunder')) { shot.pierce--; continue; }
        shot.burst(this, 5);
        break;
      }
      if (shot.gone) continue;
      const b = this.boss;
      if (b && b.active && b.parts) {                       // a boss made of several bodies (the Kamaitachi)
        let stop = false;
        for (const part of b.parts) {
          if (part.dead || shot.hit.has(part) || !Util.overlaps(shot, part)) continue;
          shot.hit.add(part);
          const res = b.takeShot(shot, this, part);
          if (res === 'hit') this.addScore(50, part.x + part.w / 2, part.y - 10, false);
          shot.burst(this, res === 'hit' ? 6 : 3, shot.melee ? part : undefined);
          if (!shot.melee) { stop = true; break; }
        }
        if (stop) continue;
      } else if (b && b.active && !shot.hit.has(b) && Util.overlaps(shot, b.shotBox())) {
        shot.hit.add(b);                                  // one hit per swing
        const res = b.takeShot(shot, this);
        if (res === 'hit' && shot.melee) this.run.heat = Math.min(CONFIG.fire.heat.max, (this.run.heat || 0) + CONFIG.fire.heat.bladeBonus);
        if (res === 'hit') this.addScore(50, shot.x, shot.y - 10, false);
        shot.burst(this, res === 'hit' ? 6 : 3, shot.melee ? b.shotBox() : undefined);
        if (!shot.melee) continue;
      }
      for (const h of this.hazards) {
        // the katana cuts cans, bottles and enemy projectiles out of the air
        const cuttable = h instanceof Can || ((shot.melee || shot.cuts) && (h instanceof EnemyShot || h.cuttable));
        if (cuttable && !h.gone && Util.overlaps(shot, h)) {
          h.gone = true;
          shot.burst(this, 4, h);
          this.particles.explosion(h.x + h.w / 2, h.y + h.h / 2, 0.5);
          this.sound.play('enemyHit');
          this.addScore(50, h.x, h.y - 10, false);
          break;
        }
      }
    }
  }

  defeatEnemy(e) {
    if (this.run.weapons.length > 1 && !e.minion && Math.random() < 0.3) this.drops.push(new EnergyPickup(e.x + e.w / 2, e.y, this.sprites.ramune));
    this.run.enemies++;
    this.stats.enemies++;
    this.addScore(e.score, e.x + e.w / 2, e.y - 10, true);
    this.sound.play('enemyDie');
    this.particles.explosion(e.x + e.w / 2, e.y + e.h / 2, 0.7);
    this.addShake(3, 0.12);
  }

  /** The katana (or a wave) hit a crate or vending machine. Returns true if it broke. */
  hitObject(s, dmg, dir = 0) {
    const max = CONFIG.breakables[s.style];
    if (!max || !this.level.solids.includes(s)) return false;
    s.hp = (s.hp === undefined ? max : s.hp) - dmg;
    s.shake = 0.18;
    if (s.hp <= 0) {
      s.hp = undefined;
      if (s.style === 'crate') this.breakCrate(s);
      else if (s.style === 'barrel') this.breakBarrel(s, dir);
      else this.breakVending(s);
      return true;
    }
    const wood = s.style === 'crate';
    for (let i = 0; i < 6; i++) {
      this.particles.emit({ x: s.x + s.w / 2 - dir * s.w / 2, y: s.y + 10 + Math.random() * Math.min(s.h, 60), vx: -dir * (80 + Math.random() * 160) + (Math.random() - 0.5) * 80, vy: -120 - Math.random() * 200, gravity: 1200, life: 0.45, size: wood ? 6 : 3, color: wood ? (i % 2 ? '#a8703f' : '#6b4228') : (i % 2 ? '#ffffff' : '#ffd84a'), front: true });
    }
    this.sound.play(wood ? 'woodHit' : 'deflect');
    return false;
  }

  /** A market barrel tips over and rolls away from the blade, bowling over any yokai in its path. */
  breakBarrel(s, dir) {
    const L = this.level;
    L.solids = L.solids.filter((o) => o !== s);
    L.brokenCrates.push({ s, t: 9 });
    const d = dir || (this.player.x + this.player.w / 2 < s.x + s.w / 2 ? 1 : -1);
    this.hazardsFx.push(new RollingBarrel(s.x + s.w / 2, s.y + s.h, d, true));
    this.sound.play('thud');
    this.popups.add('ROLL!', s.x + s.w / 2, s.y - 10, '#ffd84a', 13);
  }

  /** WORLD 3 secret: face Mecha Kappa up close and press DOWN to bow. */
  updateBow(dt) {
    const p = this.player, b = this.boss;
    if (p.bowT > 0) {
      const before = p.bowT;
      p.bowT = Math.max(0, p.bowT - dt);
      if (before > BOW.time - BOW.check && p.bowT <= BOW.time - BOW.check && b && b.bowCheck) b.bowCheck(this);
      return;
    }
    if (!b || !b.bowCheck || !b.active || this.state !== 'play') return;
    if (!this.controls.justPressed('down') || !p.onGround || Math.abs(p.vx) > 60 || p.hidden) return;
    const pc = p.x + p.w / 2, gap = Math.abs(b.cx - pc) - MK.half;
    if (gap > MK.bowRange || Math.sign(b.cx - pc) !== p.facing) return;
    p.bowT = BOW.time;
    p.vx = 0;
    this.sound.play('weaponSwitch');
  }

  /** A vending machine gives way: it bursts open, spraying cans and bottles. It stays broken for the stage. */
  breakVending(s) {
    const L = this.level;
    L.solids = L.solids.filter((o) => o !== s);
    s.broken = true;
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
    this.particles.explosion(cx, cy, 0.9);
    for (let i = 0; i < 7; i++) {
      const sp = Math.random() < 0.5 ? this.sprites.enemies.can : this.sprites.enemies.bottle;
      this.hazardsFx.push(new Can(cx, s.y + 20, (Math.random() - 0.5) * 520, -260 - Math.random() * 420, sp));
    }
    this.sound.play('explosion');
    this.addShake(6, 0.25);
    this.popups.add('KABOOM!', cx, s.y - 20, NEON.gold, 16);
    this.addScore(500, cx, s.y, false);
  }

  /** Smash a wooden crate (it pops back a few seconds later, so no route is ever lost). */
  breakCrate(s) {
    const L = this.level;
    if (!L.solids.includes(s)) return;
    L.solids = L.solids.filter((o) => o !== s);
    L.brokenCrates.push({ s, t: this.boss && s.itemOrig ? 5 : 7 });   // boss power crates come back sooner
    const T = CONFIG.tile;
    for (let ty = s.y; ty < Math.min(s.y + s.h, L.groundY + T); ty += T) {
      for (let i = 0; i < 8; i++) {
        this.particles.emit({ x: s.x + Math.random() * s.w, y: ty + Math.random() * T, vx: (Math.random() - 0.5) * 420, vy: -200 - Math.random() * 320, gravity: 1400, life: 0.7, size: 6, color: Math.random() < 0.5 ? '#a8703f' : '#6b4228', front: true });
      }
    }
    this.sound.play('crateBreak');
    this.addShake(4, 0.12);
    this.addScore(50, s.x + s.w / 2, s.y, false);
    if (s.item) {                                       // a Fire or Ice orb was inside!
      const kind = s.item;
      s.item = null;                                    // (the crate comes back empty)
      const orb = new Pickup(s.x + s.w / 2, s.y + s.h / 2, kind === 'ice' ? this.sprites.iceOrb : this.sprites.fireOrb, kind);
      this.pickups.push(orb);
      this.particles.sparkle(s.x + s.w / 2, s.y + s.h / 2, 16);
      this.popups.add(kind === 'ice' ? 'ICE ORB!' : 'FIRE ORB!', s.x + s.w / 2, s.y - 24, kind === 'ice' ? '#7fd6ff' : '#ffa63a', 14);
      this.sound.play('secret');
    }
  }

  /** Bring smashed crates back once nobody is standing in their spot. */
  updateCrates(dt) {
    const L = this.level;
    for (const s of L.solids) if (s.shake > 0) s.shake -= dt;
    for (const c of L.brokenCrates) {
      c.t -= dt;
      if (c.t > 0) continue;
      const blocked = Util.overlaps(this.player, c.s) || this.enemyList.some((e) => e.alive && Util.overlaps(e, c.s));
      if (blocked) { c.t = 0.5; continue; }
      L.solids.push(c.s);
      c.back = true;
      // In a boss fight, Fire / Ice crates refill every time they come back
      // (as long as that orb isn't already lying on the floor).
      if (this.boss && !this.boss.defeated && c.s.itemOrig && !c.s.item) {
        const lying = this.pickups.some((q) => !q.collected && q.kind === c.s.itemOrig);
        if (!lying) c.s.item = c.s.itemOrig;
      }
      this.particles.sparkle(c.s.x + c.s.w / 2, c.s.y + 20, 6);
    }
    L.brokenCrates = L.brokenCrates.filter((c) => !c.back);
  }

  /* --- combat ------------------------------------------------------------ */
  resolveCombat() {
    const p = this.player;
    if (this.state !== 'play' || p.hidden) return;
    // Landing on a yokai's head squashes it (Mario style). Touching it any other way hurts,
    // unless it is frozen.
    const stomping = (top) => p.vy > 0 && p.prevY + p.h <= top + 16;
    const grace = this.time < (p.stompUntil || 0);
    for (const e of this.enemyList) {
      if (!e.alive || !Util.overlaps(p, e) || e.submerged) continue;
      if (stomping(e.y) && !(e.type === 'fugu' && e.mode === 'puff')) { this.stompEnemy(e); continue; }
      if (e.harmless || (e.steal && e.steal(this))) continue;
      if (!(e.frozen > 0) && !grace) this.hurtPlayer(e.x + e.w / 2);
    }
    const b = this.boss;
    if (b && b.parts) {
      if (b.active) {
        for (const part of b.parts) {
          if (part.dead || part.state === 'tornado' || !Util.overlaps(p, part)) continue;
          if (stomping(part.y)) { b.stomp(part, this); this.bounceOff(part.y, 'stomp'); }
          else if (!grace && !(part.frozen > 0)) this.hurtPlayer(part.x + part.w / 2);
        }
      }
    } else if (b && b.active && Util.overlaps(p, b)) {
      if (stomping(b.y) && !b.defeated) {                     // bounce off VENDO-TRON's lid (a small hit)
        if (this.time > (b.stompReady || 0)) {               // at most one stomp hit every 1.2 s
          b.takeShot({ x: p.x, y: b.y, w: p.w, h: 4, vx: 0, type: 'stomp', damage: 2, bossCap: 2 }, this);
          b.stompReady = this.time + 1.2;
        }
        this.bounceOff(b.y, 'stomp');
        p.vx = (p.x + p.w / 2 < b.x + b.w / 2 ? -1 : 1) * 300;   // and get knocked off its lid
      } else if (!grace) this.hurtPlayer(b.x + b.w / 2);
    } else if (b && b.active && !b.defeated && !grace && b.armBoxes().some((r) => Util.overlaps(p, r))) {
      this.hurtPlayer(b.x + b.w / 2);                          // its swinging arms hurt too
    }
    for (const h of this.hazards) {
      if (!h.gone && Util.overlaps(p, h)) {
        if (h.net) {                                          // Suna-Ami's net: holds Clanker, no damage
          if (!(p.bowT > 0) && !(p.netT > 0)) { p.netT = 1.1; this.popups.add('CAUGHT! MASH!', p.x + p.w / 2, p.y - 20, '#e8e0c8', 13); this.sound.play('thud'); }
          h.gone = true; continue;
        }
        if (h.ink) {                                          // octopus ink: no damage, but Clanker slows down
          if (!(p.bowT > 0)) { p.inked = 2; this.popups.add('INKED!', p.x + p.w / 2, p.y - 20, '#c88cff', 13); this.sound.play('splash'); }
          h.gone = true; continue;
        }
        this.hurtPlayer(h.x + h.w / 2);
        if (h.breaksOnHit) h.gone = true;
      }
    }
  }

  /** Squash a yokai by landing on it. */
  stompEnemy(e) {
    e.hp = 0;
    e.flash = 0.12;
    e.defeat(0);
    this.defeatEnemy(e);
    this.bounceOff(e.y, 'stomp');
  }

  /** Spring up off something Clanker landed on. Holding JUMP bounces higher. */
  bounceOff(top, sound) {
    const p = this.player;
    const high = this.controls.held('jump');             // (no position snap: it could push Clanker into a ledge)
    p.vy = high ? -820 : -520;
    p.jumpHeld = high;
    p.onGround = false;
    p.stompUntil = this.time + 0.15;
    this.sound.play(sound);
    this.particles.dust(p.x + p.w / 2, p.y + p.h, 5);
  }

  hurtPlayer(fromX, bounce = -380) {
    const p = this.player, r = this.run;
    if (p.invuln > 0 || p.bowT > 0 || this.state !== 'play') return;
    if (r.katana) {                                // like Mario losing a power-up: drop one level, no heart lost
      const was = r.katana;
      r.katana = was === 'ice' ? 'fire' : null;
      r.combo = 0;
      if (this.boss) r.bossNoHit = false;
      p.invuln = 1.6;
      p.vx = (p.x + p.w / 2 < fromX ? -1 : 1) * 260;
      p.vy = bounce;
      p.onGround = false;
      p.ground = null;
      this.sound.play('hurt');
      this.addShake(5, 0.2);
      this.popups.add(was === 'ice' ? 'ICE MELTED!' : 'FLAMES OUT!', p.x + p.w / 2, p.y - 30, was === 'ice' ? '#7fd6ff' : '#ff7a2e', 16);
      for (let i = 0; i < 12; i++) this.particles.emit({ x: p.x + p.w / 2, y: p.y + p.h / 2, vx: (Math.random() - 0.5) * 300, vy: -100 - Math.random() * 200, gravity: 500, life: 0.5, size: 6, color: i % 2 ? (was === 'ice' ? '#bfeaff' : '#ffa63a') : '#7d7891' });
      return;
    }
    r.hearts--;
    r.damageTaken++;
    r.combo = 0;
    if (this.boss) r.bossNoHit = false;
    p.invuln = 1.6;
    p.vx = (p.x + p.w / 2 < fromX ? -1 : 1) * 260;
    p.vy = bounce;
    p.onGround = false;
    p.ground = null;
    this.sound.play('hurt');
    this.addShake(7, 0.3);
    this.damageFlash = 0.45;
    this.particles.stars(p.x + p.w / 2, p.y + p.h / 2);
    if (r.hearts <= 0) this.die();
  }

  /** Out of hearts: Clanker pops up and tumbles off the screen. */
  die() {
    const p = this.player;
    this.run.katana = null;
    this.setState('dying');
    this.dyingCause = 'hit';
    p.vx = 0;
    p.vy = -680;
    this.sound.play('death');
    this.music.stop();
  }

  fallInCanal() {
    const p = this.player, r = this.run;
    const pit = this.level.gaps.some((g) => g.pit && p.x + p.w / 2 >= g.x - 10 && p.x + p.w / 2 <= g.x + g.w + 10);
    if (pit) { this.sound.play('hurt'); this.addShake(6, 0.2); }       // bamboo spikes
    else { this.sound.play('splash'); this.particles.splash(p.x + p.w / 2, CONFIG.world.waterLine); }
    p.hidden = true;
    r.hearts--;
    r.combo = 0;
    r.damageTaken++;
    if (r.hearts <= 0) {
      this.setState('dying');
      this.dyingCause = 'canal';
      this.music.stop();
      return;
    }
    // Still has hearts: back to the last safe ground near the canal.
    this.setState('respawn');
    this.fadeTo(1, 0.35, () => {
      p.respawn(this.lastSafe);
      p.hidden = false;
      p.invuln = 1.5;
      this.camera.snapTo(p);
      this.fadeTo(0, 0.35, () => this.setState('play'));
    });
  }

  /** After the dying animation: lose a life, then retry or game over. */
  afterDeath() {
    const r = this.run, p = this.player;
    r.lives--;
    if (r.lives <= 0) { this.endRun('over'); return; }
    this.setState('respawn');                // leave 'dying' so this runs only once
    p.respawn(this.checkpoint);
    p.hidden = false;
    p.invuln = 2;
    r.hearts = 3;
    if (r.weapon !== 'normal') this.popups.add('WEAPON LOST', p.x + p.w / 2, p.y - 60, NEON.red, 16);
    r.weapon = 'normal';
    this.shots = [];
    this.lastSafe = { ...this.checkpoint };
    this.hazards = [];
    if (this.boss) this.boss.resetPosition(this.level.width, this);
    this.camera.snapTo(p);
    this.music.play(this.stage.boss ? 'boss' : WORLDS[this.stage.world - 1].music);
    this.popups.add(`×${r.lives} LEFT`, p.x + p.w / 2, p.y - 30, PALETTE.text, 20);
    this.fadeTo(0, 0.4, () => this.setState('play'));
  }

  /** Remember solid footing well away from edges, for canal respawns. */
  trackSafeGround() {
    const p = this.player, g = p.ground;
    if (!p.onGround || !g || g.moving || p.small || g.style === 'none') return;
    if (p.x - 24 < g.x || p.x + p.w + 24 > g.x + g.w) return;
    this.lastSafe = { x: p.x, y: p.y + p.h };
  }

  /* --- stage end ---------------------------------------------------------- */
  completeLevel() {
    const r = this.run, s = this.stats;
    this.sound.play('clear');
    this.music.play('victory');
    this.setState('clear');
    this.popups.add('STAGE CLEAR!', this.player.x + this.player.w / 2, this.player.y - 30, NEON.gold);
    const timeBonus = Math.max(0, 240 - Math.floor(s.time)) * 10;
    const heartBonus = r.hearts * 500;
    const perfect = s.koban === s.totalKoban ? 5000 : 0;
    this.tally = { timeBonus, heartBonus, perfect };
    this.addScore(timeBonus + heartBonus + perfect, undefined, undefined, false);
    this.save.completeStage(this.stageId, { score: r.score - this.stageStart.score, time: s.time, koban: s.koban });
    r.stageLog.push({ id: this.stageId, time: s.time });
  }

  onBossDefeated() {
    this.unlockWeapon(this.boss.weapon);
    this.addScore(10000, this.boss.x + this.boss.w / 2, this.boss.y - 30, false);
    this.hazards = [];
    this.music.stop();
    this.setState('bossDefeat');
    const won = this.boss.weapon ? CONFIG.weapons[this.boss.weapon].name : null;
    this.showBanner(`${this.boss.name} DEFEATED!`, won ? `NEW WEAPON: ${won}  ·  SWITCH WITH Q / E` : this.boss.defeatLine || 'THE VILLAGE IS SAFE AGAIN');
  }

  onBossExploded() {
    this.bossExplodedAt = this.stateTime;
    this.music.play('victory');
    this.save.completeStage(this.stageId, { score: this.run.score - this.stageStart.score, time: this.stats.time, koban: this.stats.koban });
    this.save.defeatBoss(this.stage.world);
    this.run.stageLog.push({ id: this.stageId, time: this.stats.time });
  }

  /** Move on after a cleared stage. */
  advance() {
    const next = nextStageId(this.stageId);
    if (next && findStage(next).world === this.stage.world) {
      this.transition(() => this.loadStage(next));
    } else {
      this.openScreen(new WorldCompleteScreen(this, this.stage.world));
    }
  }

  /** The adventure is over: totals, records and the result screen. */
  endRun(kind) {
    const r = this.run;
    const summary = {
      kind, score: r.score, koban: r.koban, omamori: r.omamori, tsuru: r.tsuru, enemies: r.enemies, time: r.time,
      worlds: this.save.worldsCompleted(), bestCombo: r.bestCombo,
      fullRun: kind === 'complete' && r.startStage === '1-1',
    };
    this.save.addTotals(r, summary.fullRun ? r.time : null);
    this.state = 'menu';
    if (kind === 'over') {
      this.music.play('gameOver');
      this.openScreen(new GameOverScreen(this, summary), false);
      this.fadeTo(0, 0.5);
    } else {
      this.openScreen(new GameCompleteScreen(this, summary));
    }
  }

  /* --- main loop ------------------------------------------------------------ */
  start() {
    requestAnimationFrame((t) => {
      this.lastTime = t;
      requestAnimationFrame(this.loop);
    });
  }

  loop(time) {
    const frameTime = Math.min((time - this.lastTime) / 1000, CONFIG.maxFrame);
    this.lastTime = time;
    if (frameTime > 0) this.fps = Util.lerp(this.fps, 1 / frameTime, 0.05);

    if (!this.paused) {
      this.accumulator += frameTime;
      let steps = 0;
      while (this.accumulator >= CONFIG.step) {
        this.update(CONFIG.step);
        this.accumulator -= CONFIG.step;
        steps++;
      }
      if (steps > 0) { this.input.endFrame(); this.pointer.endFrame(); }
    }

    this.render(this.paused ? 1 : this.accumulator / CONFIG.step);
    requestAnimationFrame(this.loop);
  }

  update(dt) {
    this.time += dt;
    this.updateFade(dt);
    this.touch.update();
    if (this.input.consume('debug')) this.debug = !this.debug;
    if (this.input.consume('mute')) this.sound.toggleMute();
    this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.shakeTime === 0) this.shakeMag = 0;

    if (this.screen) {
      const overlay = this.screen.overlay;
      this.screen.update(dt);
      if (!overlay) this.particles.update(dt);
      return;
    }
    if (!this.player) return;
    this.updateWorld(dt);
  }

  updateWorld(dt) {
    if ((this.state === 'play' || this.state === 'intro') && !this.fade.busy && this.input.consume('pause')) {
      this.sound.play('pause');
      this.openScreen(new PauseScreen(this), false);
      return;
    }
    if (this.state === 'play') {
      if (this.input.consume('weaponNext')) this.cycleWeapon(1);
      if (this.input.consume('weaponPrev')) this.cycleWeapon(-1);
      CONFIG.weaponOrder.forEach((k, i) => { if (this.input.consume(`weapon${i + 1}`)) this.selectWeapon(k); });
    }
    this.stateTime += dt;
    this.updateState(dt);

    const p = this.player;
    this.background.update(dt);
    for (const m of this.movers) m.update(dt, this);
    if (this.state === 'dying') {
      if (this.dyingCause === 'hit') {
        p.prevX = p.x;
        p.prevY = p.y;
        p.vy += 2000 * dt;
        p.y += p.vy * dt;
      }
    } else if (!p.hidden) {
      p.update(dt, this);
      this.updateBow(dt);
    }
    p.invuln = Math.max(0, p.invuln - dt);
    for (const list of [this.pickups, this.birds, this.checkpoints, this.covers, this.drops, this.droppers]) {
      for (const e of list) e.update(dt, this);
    }
    for (const sh of this.shots) sh.update(dt, this);
    p.power = this.run.katana || null;
    if (p.power && !p.hidden && Math.random() < 0.35) {
      const ice = p.power === 'ice';
      this.particles.emit({ x: p.x + p.w / 2 - p.facing * 14 + (Math.random() - 0.5) * 10, y: p.y + 8 + Math.random() * 20, vx: (Math.random() - 0.5) * 30, vy: ice ? 30 + Math.random() * 30 : -50 - Math.random() * 50, gravity: ice ? 40 : -40, life: 0.45, size: 3, color: ice ? (Math.random() < 0.5 ? '#dff6ff' : '#7fd6ff') : (Math.random() < 0.5 ? '#ff7a2e' : '#ffd84a') });
    }
    this.updateCrates(dt);
    for (const e of this.enemyList) e.update(dt, this);
    this.enemyList = this.enemyList.filter((e) => e.state !== 'gone');
    this.enemies = this.enemyList.filter((e) => e.alive);
    if (this.boss) {
      this.boss.update(dt, this);
      if (this.boss.active) this.enemies.push(this.boss);
    }
    for (const h of this.hazards) h.update(dt, this);
    for (const h of this.hazardsFx) h.update(dt, this);
    this.hazards = this.hazards.filter((h) => !h.gone);
    this.hazardsFx = this.hazardsFx.filter((h) => !h.gone);
    if (this.boss) this.run.heat = Math.min(CONFIG.fire.heat.max, (this.run.heat || 0) + CONFIG.fire.heat.regen * dt);
    this.resolveShots();
    this.shots = this.shots.filter((sh) => !sh.gone);
    this.resolveCombat();
    if (this.state === 'play') {
      this.trackSafeGround();
      if (this.goal) this.goal.update(dt, this);
    }
    this.birds = this.birds.filter((b) => b.y > -80);
    this.emitPetals(dt);

    this.particles.update(dt);
    this.popups.update(dt);
    if (this.state !== 'dying') this.camera.follow(p, dt);
    this.hud.update(dt, this);
    this.goTimer = Math.max(0, this.goTimer - dt);
    this.screenFlash = Math.max(0, this.screenFlash - dt * 2);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2);
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.life) this.banner = null;
    }
    const r = this.run;
    if (r.comboTimer > 0 && this.state === 'play') {
      r.comboTimer = Math.max(0, r.comboTimer - dt);
      if (r.comboTimer === 0) r.combo = 0;
    }
  }

  updateState(dt) {
    const t = this.stateTime;
    if (this.state === 'intro') {
      if (t > 0.8 && t < INTRO.slideOut[0] && this.input.consume('confirm')) this.stateTime = INTRO.slideOut[0];
      if (this.stateTime >= INTRO.slideOut[1]) {
        this.setState('play');
        this.goTimer = 0.9;
        this.sound.play('go');
      }
    } else if (this.state === 'play') {
      this.stats.time += dt;
      this.run.time += dt;
      if (this.player.y + this.player.h > CONFIG.world.drownLine) this.fallInCanal();
    } else if (this.state === 'dying') {
      if (t > (this.dyingCause === 'hit' ? 1.5 : 0.8) && !this.dyingFade) {
        this.dyingFade = true;
        this.fadeTo(1, 0.45, () => { this.dyingFade = false; this.afterDeath(); });
      }
    } else if (this.state === 'clear') {
      if (t > 1.4) this.controls = NO_CONTROLS;
      if (t < 2.5 && Math.random() < 0.6) this.particles.confetti(this.camera.x + Math.random() * CONFIG.width, this.camera.y - 10);
      if (t > 1 && t < 3.2 && Math.floor(t * 30) !== Math.floor((t - dt) * 30)) this.sound.play('tally');
      if (t > 2.2 && (this.input.consume('confirm') || this.pointer.consumeClick()) && !this.fade.busy) this.advance();
    } else if (this.state === 'bossDefeat') {
      if (this.bossExplodedAt !== null && t - this.bossExplodedAt > 2.4 && !this.fade.busy) {
        this.bossExplodedAt = Infinity;
        this.advance();
      }
    }
  }

  emitPetals(dt) {
    const cam = this.camera;
    for (const s of this.level.petalSources) {
      if (s.x < cam.x - 200 || s.x > cam.x + CONFIG.width + 300) continue;
      if (Math.random() < dt * 2.2) this.particles.petal(s.x + (Math.random() - 0.5) * s.w, s.y + Math.random() * 40);
    }
  }

  /* --- rendering ------------------------------------------------------------ */
  render(alpha) {
    const ctx = this.ctx;
    if (this.screen && !this.screen.overlay) {
      this.screen.draw(ctx);
    } else if (this.player) {
      this.renderWorld(alpha);
      if (this.screen) this.screen.draw(ctx);
    }
    if (this.fade.value > 0) {
      ctx.globalAlpha = this.fade.value;
      ctx.fillStyle = PALETTE.night;
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
      ctx.globalAlpha = 1;
    }
    if (this.paused) this.drawPaused(ctx);
    if (this.settings && this.settings.retro) this.drawRetro(ctx);
  }

  /** SNES TV FILTER: scanlines, a soft glow line and a dark vignette, drawn as ONE pre-made overlay (cheap). */
  drawRetro(ctx) {
    const W = CONFIG.width, H = CONFIG.height;
    if (!this.retroOverlay) {
      const [ov, o] = Art.canvas(W, H);
      for (let y = 0; y < H; y += 2) {
        o.fillStyle = 'rgba(0, 0, 12, 0.22)'; o.fillRect(0, y + 1, W, 1);          // dark scanline
        o.fillStyle = 'rgba(255, 240, 220, 0.03)'; o.fillRect(0, y, W, 1);         // faint warm glow line
      }
      const g = o.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)'); g.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
      o.fillStyle = g; o.fillRect(0, 0, W, H);
      this.retroOverlay = ov;
    }
    ctx.drawImage(this.retroOverlay, 0, 0);
  }

  /** The filter also gives the screen softer, rounder TV corners and a little more colour. */
  applyRetroStyle() {
    const c = this.ctx && this.ctx.canvas;
    if (!c) return;
    const on = this.settings && this.settings.retro;
    c.style.filter = '';                       // (no CSS colour filter: it made the game lag)
    c.style.borderRadius = on ? '22px' : '';
  }

  /** Clanker's special pose for drawing (victory, defeat). Drawing only. */
  playerPose() {
    if (this.state === 'dying' || this.state === 'respawn') return 'defeat';
    if (this.state === 'clear' && this.stateTime > 0.4) return 'victory';
    if (this.state === 'bossDefeat' && this.stateTime > 1) return 'victory';
    return null;
  }

  renderWorld(alpha) {
    const ctx = this.ctx;
    const t = this.time;
    const camX = Math.round(Util.lerp(this.camera.prevX, this.camera.x, alpha));
    const camY = Math.round(Util.lerp(this.camera.prevY, this.camera.y, alpha));
    const paused = !!this.screen;
    const a = paused ? 1 : alpha;

    ctx.fillStyle = PALETTE.night;
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    ctx.save();
    if (this.shakeTime > 0 && !paused) {
      const m = this.shakeMag * Math.min(1, this.shakeTime * 4);
      ctx.translate(Math.round((Math.random() - 0.5) * m), Math.round((Math.random() - 0.5) * m));
    }
    this.background.draw(ctx, camX, t);
    this.level.draw(ctx, camX, camY);
    this.level.drawLive(ctx, camX, camY, t);
    this.level.drawCrates(ctx, camX, camY);
    if (this.goal) this.goal.draw(ctx, camX, camY, a, t, this.hud);
    for (const c of this.checkpoints) c.draw(ctx, camX, camY);
    for (const b of this.birds) b.draw(ctx, camX, camY);
    for (const m of this.movers) m.draw(ctx, camX, camY, a, t);
    for (const p of this.pickups) p.draw(ctx, camX, camY, a, t);
    for (const d of this.drops) d.draw(ctx, camX, camY);
    for (const d of this.droppers) d.draw(ctx, camX, camY);
    for (const e of this.enemyList) e.draw(ctx, camX, camY, a, t);
    if (this.boss) this.boss.draw(ctx, camX, camY, a);
    for (const h of this.hazards) h.draw(ctx, camX, camY, t);
    for (const h of this.hazardsFx) h.draw(ctx, camX, camY, t);
    this.particles.draw(ctx, camX, camY, false);
    const p = this.player;
    p.pose = this.playerPose();
    if (!(p.invuln > 0 && Math.floor(t * 20) % 2 === 0 && this.state !== 'dying')) {
      if (this.state === 'dying' && this.dyingCause === 'hit') {
        p.drawSprite(ctx, Math.round(p.x + p.w / 2 - camX), Math.round(p.y + p.h - camY), p.drawScale, 1);
      } else {
        p.draw(ctx, camX, camY, a, t);
      }
    }
    for (const sh of this.shots) sh.draw(ctx, camX, camY);
    if (p.netT > 0 && !p.hidden) {                           // the net wrapped round Clanker
      const net = up2(A16.pr('en4_fx_ami_net_1'));
      ctx.drawImage(net, Math.round(p.x + p.w / 2 - camX - net.width / 2), Math.round(p.y + p.h / 2 - camY - net.height / 2));
    }
    if (p.bowT > 0 && p.bowT < BOW.time - 0.12 && !p.hidden) {
      const bub = A16.pr('hb_bubble_pekori');
      ctx.drawImage(bub, Math.round(p.x + p.w / 2 - camX - bub.width / 2), Math.round(p.y - camY - bub.height - 6));
    }
    this.level.drawTufts(ctx, camX, camY, t, p, this.sprites.tufts);
    for (const c of this.covers) c.draw(ctx, camX, camY);
    this.particles.draw(ctx, camX, camY, true);
    this.background.drawForeground(ctx, camX);
    this.popups.draw(ctx, camX, camY, this.hud);
    ctx.restore();

    if (this.screenFlash > 0) {
      ctx.fillStyle = `rgba(200, 160, 255, ${this.screenFlash * 0.5})`;
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    }
    if (this.damageFlash > 0) this.drawDamageFlash(ctx);
    if (this.debug) this.drawDebug(ctx, camX, camY);
    this.hud.draw(ctx, this);
    if (this.banner) this.hud.drawBanner(ctx, this.banner);
    if (this.state === 'intro') this.drawIntro(ctx);
    if (this.goTimer > 0) this.drawGo(ctx);
    if (this.state === 'clear') this.drawClear(ctx);
    if (!this.screen) this.touch.draw(ctx);
  }

  drawDamageFlash(ctx) {
    const a = this.damageFlash;
    ctx.fillStyle = `rgba(255, 60, 80, ${a * 0.5})`;
    const b = 27;
    ctx.fillRect(0, 0, CONFIG.width, b);
    ctx.fillRect(0, CONFIG.height - b, CONFIG.width, b);
    ctx.fillRect(0, b, b, CONFIG.height - 2 * b);
    ctx.fillRect(CONFIG.width - b, b, b, CONFIG.height - 2 * b);
    ctx.fillStyle = `rgba(255, 60, 80, ${a * 0.15})`;
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
  }

  drawBand(ctx, offsetX, y, h) {
    ctx.fillStyle = PALETTE.outline;
    ctx.fillRect(offsetX, y, CONFIG.width, h);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(offsetX, y + 6, CONFIG.width, 3);
    ctx.fillRect(offsetX, y + h - 9, CONFIG.width, 3);
  }

  drawIntro(ctx) {
    const t = this.stateTime;
    const [inA, inB] = INTRO.slideIn, [outA, outB] = INTRO.slideOut;
    if (t < inA) return;
    let offset = 0;
    if (t < inB) offset = (1 - Util.easeOut((t - inA) / (inB - inA))) * CONFIG.width;
    else if (t > outA) offset = -Util.easeIn(Math.min(1, (t - outA) / (outB - outA))) * CONFIG.width;

    ctx.fillStyle = `rgba(7, 8, 26, ${0.35 * (1 - Math.abs(offset) / CONFIG.width)})`;
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    this.drawBand(ctx, offset, 180, 160);
    this.hud.text(ctx, 'CLANKER: GADGET PANIC!', CONFIG.width / 2 + offset, 192, 13, PALETTE.accent, 'center', false);
    const title = this.level.title;
    const k = Util.clamp((t - inB) / (INTRO.typeEnd - inB), 0, 1);
    const shown = title.slice(0, Math.ceil(title.length * k));
    this.hud.text(ctx, shown, CONFIG.width / 2 + offset, 214, 44, this.stage.boss ? NEON.red : PALETTE.text, 'center');
    if (t > INTRO.typeEnd) {
      ctx.globalAlpha = Math.min(1, (t - INTRO.typeEnd) * 3);
      this.hud.text(ctx, this.level.subtitle, CONFIG.width / 2 + offset, 280, 22, PALETTE.accent, 'center');
      ctx.globalAlpha = 1;
    }
  }

  drawGo(ctx) {
    const k = 1 - this.goTimer / 0.9;
    ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    const size = Math.round(64 + (1 - Util.easeOut(Math.min(1, k * 3))) * 40);
    this.hud.text(ctx, this.stage.boss ? 'FIGHT!' : 'GO!', CONFIG.width / 2, CONFIG.height / 2 - size / 2 - 30, size, NEON.gold, 'center');
    ctx.globalAlpha = 1;
  }

  drawClear(ctx) {
    const t = this.stateTime - 0.8;
    if (t < 0) return;
    const drop = Util.easeOut(Math.min(1, t / 0.5));
    const w = 540, h = 352, x = (CONFIG.width - w) / 2, y = Util.lerp(-h, 112, drop);
    this.hud.panel(ctx, x, y, w, h);
    const s = this.stats, tl = this.tally;
    this.hud.text(ctx, 'STAGE CLEAR!', CONFIG.width / 2, y + 20, 40, NEON.gold, 'center');
    this.hud.text(ctx, 'WELL DONE, CLANKER!', CONFIG.width / 2, y + 64, 14, PALETTE.text, 'center');
    const reveal = Util.clamp((this.stateTime - 1.2) / 1.6, 0, 1);
    const rows = [
      ['TIME', Util.formatTime(s.time)],
      ['YEN COINS', `${s.koban} / ${s.totalKoban}`],
      ['OMAMORI · TSURU', `${s.omamori}/${s.totalOmamori} · ${s.tsuru}/${s.totalTsuru}`],
      ['SECRETS', `${s.secrets} / ${s.totalSecrets}`],
      ['ENEMIES', `${s.enemies}`],
      ['TIME BONUS', `+${Math.round(tl.timeBonus * reveal)}`],
      ['HEART BONUS', `+${Math.round(tl.heartBonus * reveal)}`],
    ];
    if (tl.perfect) rows.push(['ALL KOBAN!', `+${Math.round(tl.perfect * reveal)}`]);
    rows.forEach(([label, value], i) => {
      this.hud.text(ctx, label, x + 60, y + 96 + i * 26, 17, PALETTE.text);
      this.hud.text(ctx, value, x + w - 60, y + 96 + i * 26, 17, PALETTE.accent, 'right');
    });
    if (this.stateTime > 2.2 && Math.floor(this.time * 2) % 2 === 0) {
      this.hud.text(ctx, 'PRESS SPACE TO CONTINUE', CONFIG.width / 2, y + h - 38, 16, PALETTE.text, 'center');
    }
  }

  drawDebug(ctx, camX, camY) {
    ctx.lineWidth = 2;
    const box = (r, color) => {
      ctx.strokeStyle = color;
      ctx.strokeRect(Math.round(r.x - camX) + 1, Math.round(r.y - camY) + 1, r.w - 2, r.h - 2);
    };
    for (const s of this.level.solids) box(s, s.oneway ? '#3de8ff' : '#ff3df0');
    for (const m of this.movers) box(m, NEON.gold);
    for (const c of this.covers) box(c, NEON.pink);
    for (const p of this.pickups) if (!p.collected) box(p, NEON.gold);
    for (const e of this.enemies) box(e, NEON.red);
    for (const h of this.hazards) box(h, NEON.red);
    for (const sp of this.level.spikes) box(sp, NEON.red);
    for (const sh of this.shots) box(sh, NEON.cyan);
    box(this.player, '#39ff6a');

    const p = this.player;
    const lines = [
      `FPS   ${this.fps.toFixed(0)}`,
      `STATE ${p.state}${p.onGround ? ' (ground)' : ''}`,
      `POS   ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`,
      `VEL   ${p.vx.toFixed(0)}, ${p.vy.toFixed(0)}`,
      `CAM   ${camX}, ${camY}`,
      `GAME  ${this.state}`,
      `CHARGE ${p.charge.toFixed(2)}`,
      `WEAPON ${this.run.weapon}  SHOTS ${this.shots.length}`,
    ];
    ctx.fillStyle = 'rgba(17, 21, 46, 0.8)';
    ctx.fillRect(CONFIG.width - 255, 100, 240, lines.length * 18 + 16);
    lines.forEach((l, i) => this.hud.text(ctx, l, CONFIG.width - 243, 108 + i * 18, 13, '#b9ffc8'));
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(18, 12, 36, 0.6)';
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    this.hud.text(ctx, 'PAUSED', CONFIG.width / 2, CONFIG.height / 2 - 30, 40, PALETTE.accent, 'center');
    this.hud.text(ctx, 'click the game to continue', CONFIG.width / 2, CONFIG.height / 2 + 22, 16, PALETTE.text, 'center');
  }
}
Game.COMBO_WINDOW = 2.2;


/* ---------------------------------------------------------------------
 * BOOT
 * ------------------------------------------------------------------- */
window.addEventListener('DOMContentLoaded', () => {
  A16.load().then(() => {                 // decode the 16-bit sprite sheets first
    const game = new Game(document.getElementById('game'));
    game.start();
    window.game = game;   // handy for debugging in the browser console
  });
});
