// Faces: lip sync from precomputed tracks (or the live audio), mood, blinking and gaze.
import { loadPack } from '../assets.js';
import { voiceKey } from '../../../core/voice.js';
import { clamp, damp, sat, rng } from '../../../core/util.js';
import { MAXM } from './shade.js';
import { T } from '../../../core/tuning.js';

export const LIPS = { meta: null, d: null, job: null, cache: new Map() };
export function loadLips() {
  return LIPS.job ||= loadPack('cast/lips.bin').then(pk => { LIPS.meta = pk.meta; LIPS.d = pk.u8(pk.meta.d); LIPS.cache.clear(); }).catch(() => { LIPS.job = null; });
}
// What is known about a spoken line: { track, mood, k, gesture }.
export function lineInfo(step) {
  if (!step || !LIPS.meta) return null;
  let r = LIPS.cache.get(step);
  if (r === undefined) {
    const e = LIPS.meta.l[voiceKey(step)];
    r = e ? { track: LIPS.d.subarray(e[0], e[0] + e[1]), mood: LIPS.meta.moods[e[2]], k: 0.55 + e[3] * 0.2, gesture: ['', 'laugh', 'shrug', 'whisper', 'shout'][e[4]] || '' } : null;
    if (LIPS.cache.size > 200) LIPS.cache.clear();
    LIPS.cache.set(step, r);
  }
  return r;
}

// shape weights per viseme, in the order of lips.py
const VIS = [null, { aa: 0.72, sneer: 0.12 }, { ee: 0.75, aa: 0.12, cheek: 0.25 }, { oh: 0.75, oo: 0.1 }, { oo: 0.85, oh: 0.1 }, { mm: 0.95, press: 0.15 }, { ff: 0.9 }, { ss: 0.75, cheek: 0.12 }, { ch: 0.8, sneer: 0.15 }, { aa: 0.3, ee: 0.18 }];
const MOUTH = ['aa', 'ee', 'oh', 'oo', 'mm', 'ff', 'ss', 'ch'];
export const MOODS = {
  neutral: {},
  warm: { smile: 0.4, worry: 0.08, cheek: 0.2 },
  amused: { smile: 0.75, browUp: 0.12, cheek: 0.45, squint: 0.2 },
  angry: { browDown: 0.9, squint: 0.5, frown: 0.35, press: 0.35, sneer: 0.3 },
  sad: { worry: 0.8, frown: 0.55, blink: 0.12 },
  afraid: { worry: 0.8, wide: 0.5, browUp: 0.15, frown: 0.25, ee: 0.1 },
  surprised: { browUp: 0.75, wide: 0.5, aa: 0.08 },
  cold: { squint: 0.45, browDown: 0.35, press: 0.4, blink: 0.1 },
  sly: { smirk: 0.8, squint: 0.3, brow1: 0.5, browUp: 0.08 },
  urgent: { browDown: 0.4, wide: 0.3, worry: 0.3 },
  tired: { blink: 0.25, worry: 0.25, frown: 0.2 },
  pain: { squint: 0.9, worry: 0.7, browDown: 0.5, frown: 0.45, sneer: 0.5, cheek: 0.4 },
  focus: { browDown: 0.55, squint: 0.45, press: 0.35 },
  dead: { blink: 1, aa: 0.25 },
};
// How speech is coloured by mood: jaw scale, and what rides along with the syllables.
const TONE = { angry: [1.15, { sneer: 0.35, ss: 0.15 }], urgent: [1.1, {}], amused: [1, { cheek: 0.3, ee: 0.12 }], warm: [0.95, { cheek: 0.2 }], sad: [0.8, { frown: 0.15 }], tired: [0.75, {}], cold: [0.8, { press: 0.1 }], sly: [0.9, { smirk: 0.2 }], afraid: [1, { ee: 0.12 }], pain: [1, { ss: 0.25, sneer: 0.3 }] };
// how a listener tends to answer each mood
const ECHO = { warm: 'warm', amused: 'warm', angry: 'cold', sad: 'sad', afraid: 'urgent', surprised: 'surprised', cold: 'cold', sly: 'cold', urgent: 'urgent', pain: 'afraid' };
const EXPR = ['blink', 'smile', 'frown', 'browDown', 'browUp', 'worry', 'squint', 'wide', 'smirk', 'press', 'cheek', 'brow1', 'sneer', 'shift', 'lookDown', 'lookUp'];
const QUICK = new Set(['sneer', 'lookDown', 'lookUp']);
const ALL = [...MOUTH, ...EXPR];

export class Face {
  constructor(f) {
    this.f = f; this.r = rng((Math.random() * 1e9) | 0);
    this.idx = Object.fromEntries(f.def.shapes.map((n, i) => [n, i]));
    this.w = Object.fromEntries(ALL.map(n => [n, 0])); this.t = { ...this.w };
    this.blink = 0; this.nextBlink = 1 + this.r() * 3; this.mood = 'neutral'; this.moodK = 0; this.hold = 0;
    this.gx = 0; this.gy = 0; this.sx = 0; this.sy = 0; this.nextSac = 0.5; this.away = 0; this.open = 0; this.energy = 0; this.accent = 0;
    this.gain = f.look.expr ?? 1; this.rest = MOODS[f.look.mood] || null; this.list = [];
    this.rich = this.idx.cheek !== undefined; this.beat = 0; this.beatKind = 0; this.slow = 0; this.drift = this.r() * 10; this.jaw = 0;
  }
  setMood(m, k = 1, hold = T.moodHoldSec) { if (m && MOODS[m]) { if (m !== this.mood && this.r() < 0.6) this.nextBlink = Math.min(this.nextBlink, 0.1); this.mood = m; this.moodK = k; this.hold = hold; } }

  // s: the figure's update state. yaw, pitch: where the gaze target lies relative to the head.
  update(dt, s, yaw = 0, pitch = 0) {
    const t = this.t, w = this.w, r = this.r;
    for (const n of ALL) t[n] = 0;
    const info = s.line ? lineInfo(s.line) : null, heard = s.heard ? lineInfo(s.heard) : null;
    if (info && s.line !== this.line) { this.line = s.line; this.setMood(info.mood, info.k); this.beatKind = this.r(); this.away = r() < 0.5 ? 0.5 + r() * 0.6 : 0; }
    if (!s.line) this.line = null;
    if (heard && s.heard !== this.heard) { this.heard = s.heard; if (ECHO[heard.mood]) this.setMood(ECHO[heard.mood], heard.k * 0.55, 3); }
    if (!s.line) { this.hold -= dt; if (this.hold < 0) this.moodK = damp(this.moodK, 0, 1.2, dt); }

    // ---- mouth
    let open = 0;
    const m = s.mouth, tr = info?.track;
    if (s.talk && tr && tr.length && m && m.t !== undefined) {
      const x = (m.t + T.lipLeadSec) * LIPS.meta.hz, i0 = Math.floor(x); let sum = 0;
      for (let j = -1; j <= 2; j++) { // coarticulation: neighbouring shapes overlap
        const b = tr[i0 + j]; const k = Math.max(0, 1.6 - Math.abs(i0 + j + 0.5 - x)); sum += k;
        if (!b) continue; const v = VIS[b >> 4], o = (b & 15) / 15; if (!v) continue;
        const shut = (b >> 4) === 5 || (b >> 4) === 6, a = (shut ? 1 : 0.35 + 0.75 * o) * k * (info.gesture === 'shout' ? 1.25 : info.gesture === 'whisper' ? 0.7 : 1);
        for (const n in v) t[n] += v[n] * a; if (!shut) open += o * k;
      }
      for (const n of MOUTH) t[n] /= sum || 1; open /= sum || 1;
      if (t.mm > 0.3) for (const n of ['aa', 'ee', 'oh']) t[n] *= 0.3;
    } else if (s.talk) {
      let o, wd;
      if (m) { o = m.open; wd = m.wide; }
      else { const c = this.f.t; o = sat(0.45 + 0.5 * Math.sin(c * 13) * Math.sin(c * 5.3 + 1) + 0.2 * Math.sin(c * 21)) * (Math.sin(c * 1.7) > -0.6 ? 1 : 0.1); wd = 0.3 + 0.25 * Math.sin(c * 3.7); }
      const round = sat(1 - wd * 3), wide = sat((wd - 0.3) * 3);
      t.aa = o * (1 - round * 0.6 - wide * 0.5) * 0.9; t.oh = o * round * 0.8; t.ee = o * wide; t.ss = wide * (1 - o) * 0.6; open = o;
    }
    this.open = open; this.energy = damp(this.energy, open, 3, dt);
    this.accent = damp(this.accent, sat((open - this.energy) * 2.5), 7, dt);
    // stressed phrases, slower than single syllables
    this.slow = damp(this.slow, open, 1.2, dt);
    const stress = sat((this.energy - this.slow) * 3);
    if (stress > 0.5 && this.beat < 0.15) this.beatKind = r();
    this.beat = damp(this.beat, stress, stress > this.beat ? 6 : 2.5, dt);
    const tone = TONE[this.mood];
    if (s.talk) {
      const jaw = (tone ? tone[0] : 1) * (this.f.look.jaw ?? 1);
      // a soft ceiling keeps the jaw from gaping
      const sum = t.aa + t.oh + t.ee * 0.5 + t.oo * 0.4, cap = sum > 0.55 ? (0.55 + (sum - 0.55) * 0.5) / sum : 1;
      for (const n of ['aa', 'oh', 'ee', 'oo']) t[n] *= jaw * cap;
      if (tone) for (const n in tone[1]) t[n] += tone[1][n] * (0.4 + this.energy) * this.gain;
      t.cheek += this.energy * 0.25 + t.ee * 0.2; t.shift += (0.5 + 0.5 * Math.sin(this.f.t * 1.9 + this.drift)) * 0.3 * this.energy;
      t.squint += this.accent * 0.15;
    }

    // ---- expression
    let mood = this.mood, k = this.moodK * this.gain;
    const dead = s.st === 'dead' || s.pose === 'dead';
    if (dead) { mood = 'dead'; k = 1; }
    else if (s.st === 'hurt' || s.st === 'stun') { mood = 'pain'; k = 1; }
    else if (s.combat || s.st === 'strike' || s.st === 'wind') { mood = 'focus'; k = 1; if (s.st === 'strike' || s.st === 'act') t.ss = 0.9; }
    else if (s.pose === 'lie' && !s.talk && !this.f.look.awake) { t.blink = 0.85; }
    if (this.rest && !dead) for (const n in this.rest) t[n] += this.rest[n] * 0.4;
    const M = MOODS[mood]; for (const n in M) t[n] += M[n] * k;
    if (info?.gesture === 'laugh' && s.talk) t.smile += 0.5;
    if (s.talk) {
      const b = (this.beat * 0.4 + this.accent * 0.12) * this.gain;
      if (mood === 'angry' || mood === 'cold' || mood === 'focus') t.browDown += b * 0.6;
      else if (mood === 'sad' || mood === 'afraid' || mood === 'pain') t.worry += b * 0.5;
      else if (this.rich && (this.beatKind < 0.35 || mood === 'sly')) t.brow1 += b;
      else t.browUp += b * 0.8;
      t.press *= 0.25; t.frown *= 0.6; t.smile *= 0.8; t.smirk *= 0.8;
    } else if (!dead) {
      // a resting face is never quite still
      const c = this.f.t + this.drift, idle = Math.max(0, Math.sin(c * 0.37) * Math.sin(c * 0.23 + 1) - 0.55) * 2;
      t.press += idle * 0.3; t.shift += Math.max(0, Math.sin(c * 0.29 + 2) - 0.8) * 1.5;
      if (s.heard) { t.brow1 += idle * 0.4 * this.gain; t.squint += 0.08; }
    }
    if (!this.rich) t.browUp += t.brow1 * 0.5;

    // ---- blinks
    this.nextBlink -= dt;
    if (this.nextBlink < 0 && this.blink <= 0) { this.blink = 0.001; this.nextBlink = r() < 0.12 ? 0.3 : T.blinkGapSec * (1 + r() * 2); }
    let b = 0;
    if (this.blink > 0) { this.blink += dt / T.blinkSec; b = this.blink < 0.4 ? this.blink / 0.4 : Math.max(0, 1 - (this.blink - 0.4) / 0.6); if (this.blink >= 1) this.blink = 0; }

    // ---- gaze: small saccades, and a glance away as a line begins
    this.nextSac -= dt; this.away -= dt;
    if (this.nextSac < 0) {
      this.nextSac = 0.4 + r() * 1.8; const a = s.talk || s.heard ? 0.05 : 0.16;
      this.sx = (r() - 0.5) * 2 * a; this.sy = (r() - 0.5) * a;
      if (s.talk && r() < 0.15) this.away = 0.4 + r() * 0.8;
      if (r() < 0.15) this.nextBlink = Math.min(this.nextBlink, 0.05);
    }
    let tx = yaw + this.sx, ty = pitch + this.sy;
    if (this.away > 0 && s.talk) { tx += (this.sx > 0 ? 0.2 : -0.2); ty += mood === 'sad' || mood === 'tired' ? 0.2 : -0.08; }
    if (mood === 'sad') ty += 0.08 * k;
    this.gx = damp(this.gx, clamp(tx, -0.32, 0.32), 30, dt); this.gy = damp(this.gy, clamp(ty, -0.22, 0.22), 30, dt);
    if (this.rich) { if (this.gy > 0) { t.lookDown += this.gy * 3; t.blink += this.gy * 0.4; } else t.lookUp -= this.gy * 3; }
    else if (this.gy > 0) t.blink += this.gy * 0.8;

    for (const n of MOUTH) w[n] = damp(w[n], t[n], t[n] > w[n] ? (n === 'mm' ? 40 : 26) : 18, dt);
    for (const n of EXPR) w[n] = damp(w[n], t[n], QUICK.has(n) ? 14 : dead || mood === 'pain' ? 12 : n === 'cheek' || n === 'brow1' ? 6 : 4.5, dt);
    this.apply(b);
  }
  apply(b = 0) {
    const u = this.f.u, L = this.list; L.length = 0;
    for (const n of ALL) { let v = this.w[n]; if (n === 'blink') v = Math.max(v, b); if (v > 0.02 && this.idx[n] !== undefined) L.push(n); }
    const val = n => (n === 'blink' ? Math.max(this.w[n], b) * 1.05 : this.w[n]);
    if (L.length > MAXM) L.sort((p, q) => val(q) - val(p));
    const c = Math.min(MAXM, L.length);
    for (let i = 0; i < c; i++) u.uMorph.value[i].set(this.idx[L[i]], Math.min(1.6, val(L[i])));
    u.uNM.value = c;
    const w = this.w, g = u.uGaze?.value, e = u.uExpr?.value;
    if (g) { g.set(this.gx, this.gy, Math.min(1, Math.max(w.blink, b) + w.squint * 0.25), Math.min(1, w.aa + w.oh * 0.8 + w.ee * 0.5 + w.oo * 0.3 + w.ss * 0.3 + w.ch * 0.3)); }
    if (e) { e.x = Math.min(1, w.browUp + w.worry * 0.8 + w.browDown * 0.9 + w.brow1 * 0.5); e.y = Math.min(1, w.smile + w.smirk * 0.6 + w.cheek * 0.6 + w.sneer * 0.7 + w.squint * 0.4); }
  }
  // A fixed expression, for portraits and inspection.
  pose(o) { for (const n of ALL) this.w[n] = o[n] || 0; this.apply(); }
}
