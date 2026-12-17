'use strict';

/* =====================================================================
 *  CLANKER: GADGET PANIC!  —  audio.js
 *  Sound effects and chiptune music, all synthesised live with the
 *  Web Audio API (no audio files). Every melody here is original.
 *
 *  Signal path:  sfx voices ─┐
 *                            ├─ master ─ speakers
 *              music voices ─┘
 * ===================================================================== */

const NOTE_INDEX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

/** "A4" → 440 Hz */
function noteFreq(name) {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  if (!m) return null;
  const midi = NOTE_INDEX[m[1]] + (parseInt(m[2], 10) + 1) * 12;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/* ---------------------------------------------------------------------
 * SOUND — effects + shared audio graph
 * ------------------------------------------------------------------- */
class Sound {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.onUnlock = null;
  }

  get muted() { return this.settings.muted; }

  /** Browsers only allow audio after a key press, click or tap. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.applyVolumes(true);
      const len = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, len, len);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      if (this.onUnlock) this.onUnlock();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }

  /** Push the saved volume settings into the audio graph. */
  applyVolumes(instant = false) {
    if (!this.ctx) return;
    const s = this.settings, now = this.ctx.currentTime;
    const set = (param, v) => (instant ? (param.value = v) : param.setTargetAtTime(v, now, 0.03));
    set(this.master.gain, s.muted ? 0 : 1);
    set(this.sfxBus.gain, s.sfx * 0.45);
    set(this.musicBus.gain, s.music * 0.32);
  }

  toggleMute() {
    this.settings.muted = !this.settings.muted;
    this.settings.persist();
    this.applyVolumes();
  }

  tone(type, f0, f1, dur, vol = 0.2, delay = 0, bus = this.sfxBus) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noise(dur, vol, freq, delay = 0, type = 'bandpass', bus = this.sfxBus, at = null) {
    if (!this.ctx) return;
    const c = this.ctx, t = at !== null ? at : c.currentTime + delay;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.5 + Math.random();
    f.type = type;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  /** A pitch sweep with a fast vibrato: the rewind "tape" sound. */
  wobble(f0, f1, dur) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), lfo = c.createOscillator(), depth = c.createGain(), g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    lfo.frequency.value = 14;
    depth.gain.value = 70;
    lfo.connect(depth).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t); lfo.start(t);
    o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }

  play(name) {
    if (!this.ctx) return;
    const t = (...a) => this.tone(...a);
    const arp = (notes, step, wave = 'triangle', vol = 0.2, len = 0.12) =>
      notes.forEach((f, i) => t(wave, f, f, len, vol, i * step));
    switch (name) {
      // movement & pickups
      case 'jump': t('square', 260, 560, 0.12, 0.09); break;
      case 'koban': t('square', 1319, 1319, 0.05, 0.07); t('square', 1976, 1976, 0.12, 0.07, 0.05); break;
      case 'omamori': arp([784, 988, 1175, 1568], 0.07, 'triangle', 0.2, 0.2); break;
      case 'tsuru': arp([1047, 1319, 1568, 2093, 1568, 2093], 0.06, 'sine', 0.18, 0.18); break;
      case 'weapon': arp([392, 587, 784, 1175], 0.06, 'square', 0.1, 0.14); break;
      // shooting
      case 'shoot': t('square', 880, 440, 0.07, 0.06); break;
      // katana: an airy swish, brighter for charged slashes, plus a steel ring when it connects
      case 'slash': this.noise(0.09, 0.22, 3200, 0, 'bandpass'); t('triangle', 1600, 700, 0.06, 0.03); break;
      case 'slash2': this.noise(0.14, 0.3, 2400, 0, 'bandpass'); t('triangle', 1800, 600, 0.1, 0.05); break;
      case 'slash3': this.noise(0.24, 0.32, 1800, 0, 'bandpass'); t('sawtooth', 500, 160, 0.2, 0.07); t('triangle', 2200, 900, 0.16, 0.05, 0.05); break;
      case 'slashHit': t('triangle', 2600, 2200, 0.08, 0.07); this.noise(0.05, 0.18, 4000); break;
      case 'shoot_rapid': t('square', 1200, 700, 0.05, 0.05); break;
      case 'shoot_spread': t('square', 700, 350, 0.09, 0.06); t('triangle', 1400, 700, 0.06, 0.04); break;
      case 'shoot_power': t('sawtooth', 300, 120, 0.18, 0.09); this.noise(0.12, 0.15, 900); break;
      case 'enemyHit': t('square', 600, 300, 0.06, 0.08); break;
      case 'stomp': t('square', 220, 660, 0.1, 0.1); t('triangle', 880, 1320, 0.08, 0.06); this.noise(0.05, 0.1, 1800); break;
      case 'enemyDie': this.noise(0.25, 0.25, 700); t('square', 400, 90, 0.22, 0.08); break;
      case 'deflect': t('triangle', 2400, 1800, 0.06, 0.07); break;
      case 'enemyShoot': t('square', 520, 780, 0.08, 0.05); break;
      case 'fireball': this.noise(0.25, 0.18, 1200); t('sawtooth', 160, 260, 0.2, 0.05); break;
      case 'tileBreak': this.noise(0.18, 0.25, 2200); t('triangle', 1400, 900, 0.08, 0.06); break;
      case 'secret': arp([523, 659, 784, 1047, 1319], 0.06); break;
      case 'checkpoint': t('triangle', 659, 659, 0.12, 0.2); t('triangle', 988, 988, 0.25, 0.2, 0.1); break;
      case 'splash': this.noise(0.4, 0.3, 900); t('sine', 300, 80, 0.3, 0.15); break;
      case 'oneUp': arp([659, 784, 1319, 1047, 1175, 1568], 0.07, 'square', 0.1); break;
      case 'combo': t('square', 784, 1568, 0.12, 0.07); break;
      // combat
      case 'stomp': t('square', 520, 180, 0.12, 0.14); this.noise(0.08, 0.2, 1200); break;
      case 'woodHit': this.noise(0.08, 0.25, 700); t('square', 260, 140, 0.07, 0.08); break;
      case 'crateBreak': this.noise(0.18, 0.3, 900); t('square', 180, 70, 0.14, 0.12); break;
      case 'hurt': t('sawtooth', 420, 90, 0.3, 0.14); this.noise(0.15, 0.25, 600); break;
      case 'death': arp([784, 659, 523, 392, 262], 0.09, 'square', 0.12, 0.14); break;
      case 'enemyHop': t('square', 200, 400, 0.1, 0.05); break;
      case 'can': t('square', 300, 700, 0.08, 0.08); this.noise(0.06, 0.12, 2500); break;
      case 'canBounce': t('triangle', 900, 700, 0.05, 0.06); break;
      case 'bossLand': t('sine', 120, 40, 0.45, 0.35); this.noise(0.5, 0.4, 200, 0, 'lowpass'); break;
      case 'bossRoar': t('sawtooth', 110, 70, 0.7, 0.14); t('square', 165, 110, 0.7, 0.08); this.noise(0.6, 0.2, 400); break;
      case 'bossHit': t('square', 900, 200, 0.18, 0.16); this.noise(0.2, 0.3, 1500); break;
      case 'alarm': [0, 0.16, 0.32].forEach((d) => t('square', 880, 660, 0.12, 0.08, d)); break;
      case 'thud': t('sine', 150, 50, 0.3, 0.3); this.noise(0.25, 0.3, 300, 0, 'lowpass'); break;
      case 'shockwave': this.noise(0.5, 0.3, 250, 0, 'lowpass'); t('sine', 90, 40, 0.5, 0.25); break;
      case 'explosion': this.noise(0.7, 0.45, 500, 0, 'lowpass'); t('sine', 140, 30, 0.6, 0.25); break;
      // level flow
      case 'go': t('square', 523, 523, 0.1, 0.12); t('square', 1047, 1047, 0.22, 0.12, 0.12); break;
      case 'clear': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => t('square', f, f, i === 5 ? 0.45 : 0.13, 0.1, i * 0.13)); break;
      case 'tally': t('square', 1568, 1568, 0.03, 0.04); break;
      // weapons
      case 'unlock':
        arp([392, 523, 659, 784, 1047], 0.07, 'triangle', 0.22, 0.16);
        t('sine', 1568, 1568, 0.5, 0.12, 0.36);
        break;
      case 'denied': t('square', 150, 110, 0.16, 0.1); break;
      case 'charge1': t('triangle', 660, 990, 0.12, 0.1); break;
      case 'charge2': t('triangle', 990, 1480, 0.1, 0.12); t('square', 1980, 1980, 0.08, 0.05, 0.08); break;
      case 'weaponSwitch': t('square', 784, 1046, 0.06, 0.08); t('square', 1046, 1568, 0.06, 0.06, 0.05); break;
      case 'shoot_ice': t('triangle', 1600, 900, 0.1, 0.09); this.noise(0.06, 0.08, 4000); break;
      case 'freeze': t('sine', 2200, 1200, 0.18, 0.1); t('triangle', 3000, 2400, 0.12, 0.05, 0.04); break;
      // menus
      case 'menuMove': t('square', 660, 660, 0.04, 0.06); break;
      case 'menuSelect': t('square', 880, 1320, 0.09, 0.08); break;
      case 'menuBack': t('square', 520, 330, 0.08, 0.07); break;
      case 'pause': t('triangle', 988, 494, 0.15, 0.12); break;
      default: break;
    }
  }
}


/* ---------------------------------------------------------------------
 * MUSIC — a tiny step sequencer.
 *   Patterns are written one token per 16th note:
 *     "C5" plays a note, "-" holds the previous note, "." is a rest.
 *   Drum tokens: k = kick, s = snare, h = hi-hat (combine: "kh").
 *   Each channel loops on its own length.
 * ------------------------------------------------------------------- */
const bars = (...b) => b.join(' ');

const TRACKS = {
  // Title screen: bright and bouncy (G major)
  menu: {
    bpm: 116, loop: true,
    lead: bars(
      'G5 - - - D5 - G5 - B5 - A5 - G5 - - -',
      'E5 - - - C5 - E5 - G5 - F#5 - E5 - D5 -',
      'C5 - E5 - G5 - C6 - B5 - G5 - E5 - G5 -',
      'A5 - - - F#5 - - - G5 - - - . . . .',
      'B5 - - - A5 - G5 - A5 - B5 - D6 - - -',
      'C6 - B5 - A5 - G5 - E5 - G5 - A5 - - -',
      'G5 - E5 - D5 - E5 - G5 - A5 - B5 - C6 -',
      'B5 - A5 - F#5 - A5 - G5 - - - . . . .',
    ),
    bass: bars(
      'G2 - - - G3 - - - D3 - - - G3 - - -',
      'C3 - - - C4 - - - G3 - - - C4 - - -',
      'A2 - - - A3 - - - E3 - - - A3 - - -',
      'D3 - - - D4 - - - G2 - - - D3 - - -',
    ),
    drums: 'k . . . h . . . s . . . h . . h',
    leadWave: 'square', leadVol: 0.13, bassVol: 0.22,
  },

  // World 1 — Tokyo Neighborhood (C major)
  world1: {
    bpm: 132, loop: true,
    lead: bars(
      'E5 - G5 - C6 - B5 A5 G5 - E5 - D5 - C5 -',
      'D5 - E5 - G5 - - - A5 - G5 - E5 - . .',
      'F5 - A5 - C6 - B5 A5 G5 - F5 - E5 - D5 -',
      'E5 - D5 - C5 - - - . . G4 - C5 - . .',
      'A5 - A5 G5 F5 - E5 - F5 - A5 - G5 - - -',
      'E5 - E5 D5 C5 - D5 - E5 - G5 - E5 - - -',
      'F5 - F5 E5 D5 - C5 - D5 - F5 - A5 - G5 -',
      'C6 - - - G5 - E5 - C5 - - - . . . .',
    ),
    bass: bars(
      'C3 - C4 - G3 - C4 - C3 - C4 - G3 - C4 -',
      'G2 - G3 - D3 - G3 - G2 - G3 - D3 - G3 -',
      'F2 - F3 - C3 - F3 - F2 - F3 - C3 - F3 -',
      'C3 - C4 - G3 - C4 - C3 - - - G2 - - -',
      'F2 - F3 - C3 - F3 - F2 - F3 - C3 - F3 -',
      'C3 - C4 - G3 - C4 - C3 - C4 - G3 - C4 -',
      'D3 - D4 - A3 - D4 - D3 - D4 - A3 - D4 -',
      'G2 - G3 - G2 - G3 - C3 - - - - - - -',
    ),
    drums: 'k . h . s . h . k . h k s . h .',
    leadWave: 'square', leadVol: 0.12, bassVol: 0.24,
  },

  // World 2 — Bamboo Forest: a koto-like tune in the Japanese "in" scale (E F A B C), unhurried
  world2: {
    bpm: 118, loop: true,
    lead: bars(
      'E5 - - - F5 - A5 - B5 - - - A5 - F5 -',
      'E5 - - - - - B4 - C5 - E5 - - - . .',
      'A5 - B5 - C6 - B5 - A5 - - - F5 - E5 -',
      'F5 - - - E5 - C5 - B4 - - - - - . .',
      'E5 - F5 - A5 - - - B5 - C6 - E6 - - -',
      'C6 - B5 - A5 - F5 - A5 - - - . . . .',
      'B5 - A5 - F5 - E5 - F5 - A5 - B5 - - -',
      'E5 - - - - - - - . . B4 - C5 - . .',
    ),
    bass: bars(
      'E3 - - - B3 - - - E3 - - - B3 - - -',
      'A2 - - - E3 - - - A2 - - - E3 - - -',
      'F2 - - - C3 - - - F2 - - - C3 - - -',
      'E3 - - - B2 - - - E3 - - - B2 - - -',
      'A2 - - - E3 - - - A2 - - - E3 - - -',
      'F2 - - - C3 - - - F2 - - - A2 - - -',
      'B2 - - - F3 - - - B2 - - - E3 - - -',
      'E3 - - - B2 - - - E3 - - - - - - -',
    ),
    drums: 'k . . h . . s . k . h . s . . h',
    leadWave: 'triangle', leadVol: 0.2, bassVol: 0.22,
  },

  // World 3 — Harbor Town: a bright, bouncy sea-shanty in the Japanese "yo" scale (D E G A B)
  world3: {
    bpm: 138, loop: true,
    lead: bars(
      'D5 - E5 - G5 - A5 - B5 - A5 - G5 - E5 -',
      'G5 - - - E5 - D5 - E5 - - - . . . .',
      'A5 - B5 - D6 - B5 - A5 - G5 - A5 - - -',
      'B5 - A5 - G5 - E5 - D5 - - - . . . .',
      'E5 - G5 - A5 - - - B5 - A5 - G5 - - -',
      'D6 - B5 - A5 - G5 - A5 - - - . . . .',
      'G5 - A5 - B5 - D6 - E6 - D6 - B5 - A5 -',
      'G5 - - - E5 - G5 - D5 - - - . . . .',
    ),
    bass: bars(
      'D3 . A3 . D3 . A3 . G2 . D3 . G2 . D3 .',
      'E3 . B3 . E3 . B3 . D3 . A3 . D3 . A3 .',
      'G2 . D3 . G2 . D3 . A2 . E3 . A2 . E3 .',
      'B2 . E3 . B2 . E3 . D3 . A3 . D3 . . .',
      'E3 . B3 . E3 . B3 . G2 . D3 . G2 . D3 .',
      'D3 . A3 . D3 . A3 . A2 . E3 . A2 . E3 .',
      'G2 . D3 . G2 . D3 . E3 . B3 . E3 . B3 .',
      'A2 . E3 . A2 . E3 . D3 . . . D3 . . .',
    ),
    drums: 'k . h k s . h . k . h k s . h h',
    leadWave: 'square', leadVol: 0.12, bassVol: 0.22,
  },

  // Boss battle (A minor, fast)
  boss: {
    bpm: 160, loop: true,
    lead: bars(
      'A4 A4 . A4 C5 . A4 . E5 . D5 . C5 . B4 .',
      'A4 A4 . A4 C5 . A4 . G5 . F5 . E5 - - -',
      'F4 F4 . F4 A4 . F4 . C5 . B4 . A4 . G4 .',
      'E4 E4 . E4 G#4 . B4 . E5 - D5 - B4 - G#4 -',
    ),
    bass: bars(
      'A2 . A2 . A3 . A2 . A2 . A3 . A2 . A3 .',
      'A2 . A2 . A3 . A2 . A2 . A3 . A2 . A3 .',
      'F2 . F2 . F3 . F2 . F2 . F3 . F2 . F3 .',
      'E2 . E2 . E3 . E2 . E2 . E3 . E2 . E3 .',
    ),
    drums: 'k . h . s . h k k . h . s . h h',
    leadWave: 'sawtooth', leadVol: 0.07, bassVol: 0.26,
  },

  // Short jingles (no loop)
  victory: {
    bpm: 140, loop: false,
    lead: 'C5 E5 G5 C6 - - G5 - C6 - - - E6 - - - D6 - C6 - D6 - E6 - - - - - - - . .',
    bass: 'C3 - - - G2 - - - C3 - - - C3 - - - G2 - - - G2 - C3 - - - - - - - . .',
    drums: 'k . . . s . . . k . . . s . . . k . s . k . s . k . . . . . . .',
    leadWave: 'square', leadVol: 0.14, bassVol: 0.24,
  },
  gameOver: {
    bpm: 92, loop: false,
    lead: 'E5 - D5 - C5 - B4 - A4 - - - G#4 - - - A4 - - - - - - - . . . . . . . .',
    bass: 'A2 - - - - - - - E2 - - - - - - - A2 - - - - - - - . . . . . . . .',
    drums: '',
    leadWave: 'triangle', leadVol: 0.2, bassVol: 0.24,
  },
};

class Music {
  constructor(sound) {
    this.sound = sound;
    this.name = null;
    this.track = null;
    this.timer = null;
    this.pending = false;
    this.cache = {};
  }

  /** Turn pattern strings into per-step event lists. */
  compile(name) {
    if (this.cache[name]) return this.cache[name];
    const src = TRACKS[name];
    const melodic = (str) => {
      const tokens = str.trim() ? str.trim().split(/\s+/) : [];
      const steps = tokens.map(() => null);
      tokens.forEach((tok, i) => {
        const f = noteFreq(tok);
        if (!f) return;
        let dur = 1;
        while (tokens[i + dur] === '-') dur++;
        steps[i] = { f, dur };
      });
      return steps;
    };
    const drums = src.drums.trim() ? src.drums.trim().split(/\s+/) : [];
    const track = {
      bpm: src.bpm, loop: src.loop, src,
      lead: melodic(src.lead), bass: melodic(src.bass), drums,
    };
    track.length = Math.max(track.lead.length, track.bass.length, drums.length);
    this.cache[name] = track;
    return track;
  }

  play(name) {
    if (this.name === name && (this.timer || this.pending)) return;
    this.stop();
    this.name = name;
    this.track = this.compile(name);
    if (!this.sound.ctx) { this.pending = true; return; }
    this.start();
  }

  start() {
    this.pending = false;
    this.step = 0;
    this.nextTime = this.sound.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  /** Called once audio is allowed; starts whatever track was requested. */
  onUnlock() { if (this.pending && this.track) this.start(); }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.pending = false;
    this.name = null;
  }

  tick() {
    const ctx = this.sound.ctx;
    if (!ctx || ctx.state !== 'running' || !this.track) return;
    const tr = this.track, stepDur = 60 / tr.bpm / 4;
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;   // after a stall
    while (this.nextTime < ctx.currentTime + 0.15) {
      if (!tr.loop && this.step >= tr.length) { this.stop(); return; }
      this.scheduleStep(this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step++;
    }
  }

  scheduleStep(step, t, sd) {
    const tr = this.track, src = tr.src;
    const at = (list) => (list.length ? list[step % list.length] : null);
    const lead = tr.loop || step < tr.lead.length ? at(tr.lead) : null;
    if (lead) this.voice(src.leadWave, lead.f, t, lead.dur * sd, src.leadVol, true);
    const bass = tr.loop || step < tr.bass.length ? at(tr.bass) : null;
    if (bass) this.voice('triangle', bass.f, t, bass.dur * sd, src.bassVol, false);
    const d = tr.loop || step < tr.drums.length ? at(tr.drums) : null;
    if (d && d !== '.') this.drum(d, t);
  }

  voice(type, f, t, dur, vol, vibrato) {
    const c = this.sound.ctx;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (vibrato && dur > 0.25) {                       // gentle vibrato on long notes
      o.frequency.setValueAtTime(f, t + 0.15);
      o.frequency.linearRampToValueAtTime(f * 1.012, t + dur * 0.6);
    }
    const end = t + Math.max(0.05, dur - 0.02);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.setValueAtTime(vol * 0.8, Math.max(t + 0.01, end - 0.04));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(g).connect(this.sound.musicBus);
    o.start(t);
    o.stop(end + 0.02);
  }

  drum(token, t) {
    const s = this.sound, bus = s.musicBus;
    if (token.includes('k')) {
      const c = s.ctx, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + 0.16);
    }
    if (token.includes('s')) s.noise(0.12, 0.22, 1800, 0, 'bandpass', bus, t);
    if (token.includes('h')) s.noise(0.04, 0.1, 7000, 0, 'highpass', bus, t);
  }
}
