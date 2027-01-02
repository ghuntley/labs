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
const VIS = [null, { aa: 0.9 }, { ee: 0.9, aa: 0.15 }, { oh: 0.9 }, { oo: 0.9 }, { mm: 1 }, { ff: 1 }, { ss: 0.9 }, { ch: 0.9 }, { aa: 0.35, ee: 0.2 }];
const MOUTH = ['aa', 'ee', 'oh', 'oo', 'mm', 'ff', 'ss', 'ch'];
export const MOODS = {
  neutral: {},
  warm: { smile: 0.45, worry: 0.1 },
  amused: { smile: 0.85, browUp: 0.25 },
  angry: { browDown: 1, squint: 0.6, frown: 0.5, press: 0.4 },
  sad: { worry: 1, frown: 0.7 },
  afraid: { worry: 0.9, wide: 0.8, browUp: 0.3, frown: 0.3 },
  surprised: { browUp: 1, wide: 0.9 },
  cold: { squint: 0.6, browDown: 0.45, press: 0.5 },
  sly: { smirk: 0.9, squint: 0.4, browUp: 0.25 },
  urgent: { browDown: 0.55, wide: 0.5, browUp: 0.2 },
  tired: { blink: 0.3, worry: 0.3, frown: 0.3 },
  pain: { squint: 1, worry: 0.8, browDown: 0.6, frown: 0.6 },
  focus: { browDown: 0.6, squint: 0.5, press: 0.4 },
  dead: { blink: 1, aa: 0.25 },
};
// how a listener tends to answer each mood
const ECHO = { warm: 'warm', amused: 'warm', angry: 'cold', sad: 'sad', afraid: 'urgent', surprised: 'surprised', cold: 'cold', sly: 'cold', urgent: 'urgent', pain: 'afraid' };
const EXPR = ['blink', 'smile', 'frown', 'browDown', 'browUp', 'worry', 'squint', 'wide', 'smirk', 'press'];
const ALL = [...MOUTH, ...EXPR];

export class Face {
  constructor(f) {
    this.f = f; this.r = rng((Math.random() * 1e9) | 0);
    this.idx = Object.fromEntries(f.def.shapes.map((n, i) => [n, i]));
    this.w = Object.fromEntries(ALL.map(n => [n, 0])); this.t = { ...this.w };
    this.blink = 0; this.nextBlink = 1 + this.r() * 3; this.mood = 'neutral'; this.moodK = 0; this.hold = 0;
    this.gx = 0; this.gy = 0; this.sx = 0; this.sy = 0; this.nextSac = 0.5; this.away = 0; this.open = 0; this.energy = 0; this.accent = 0;
    this.gain = f.look.expr ?? 1; this.rest = MOODS[f.look.mood] || null; this.list = [];
  }
  setMood(m, k = 1, hold = T.moodHoldSec) { if (m && MOODS[m]) { if (m !== this.mood && this.r() < 0.6) this.nextBlink = Math.min(this.nextBlink, 0.1); this.mood = m; this.moodK = k; this.hold = hold; } }

  // s: the figure's update state. yaw, pitch: where the gaze target lies relative to the head.
  update(dt, s, yaw = 0, pitch = 0) {
    const t = this.t, w = this.w, r = this.r;
    for (const n of ALL) t[n] = 0;
    const info = s.line ? lineInfo(s.line) : null, heard = s.heard ? lineInfo(s.heard) : null;
    if (info && s.line !== this.line) { this.line = s.line; this.setMood(info.mood, info.k); this.away = r() < 0.5 ? 0.5 + r() * 0.6 : 0; }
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
    if (s.talk) { t.browUp += this.accent * 0.45 * this.gain * (mood === 'angry' ? 0 : 1); t.press *= 0.2; t.frown *= 0.6; t.smile *= 0.8; }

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
    if (this.away > 0 && s.talk) { tx += (this.sx > 0 ? 0.3 : -0.3); ty += mood === 'sad' || mood === 'tired' ? 0.2 : -0.08; }
    if (mood === 'sad') ty += 0.08 * k;
    this.gx = damp(this.gx, clamp(tx, -0.5, 0.5), 30, dt); this.gy = damp(this.gy, clamp(ty, -0.3, 0.3), 30, dt);
    if (this.gy > 0) t.blink += this.gy * 0.8;

    for (const n of MOUTH) w[n] = damp(w[n], t[n], t[n] > w[n] ? 28 : 20, dt);
    for (const n of EXPR) w[n] = damp(w[n], t[n], dead || mood === 'pain' ? 12 : 5, dt);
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
  }
  // A fixed expression, for portraits and inspection.
  pose(o) { for (const n of ALL) this.w[n] = o[n] || 0; this.apply(); }
}
