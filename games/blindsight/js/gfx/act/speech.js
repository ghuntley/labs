// Per-line performance data (tests/blindsight/act/lips.py) and coarticulated visemes.
import { VISEMES, MOODS } from '../core/rig.js';
import { A } from './tuning.js';

export const CUES = ['beat', 'start', 'end', 'ask', 'yes', 'no', 'laugh', 'sigh', 'cough', 'gasp', 'shrug', 'turn', 'exclaim', 'self', 'you', 'think'];
export const FLAGS = ['shout', 'whisper', 'tremble', 'tears', 'close', 'grin', 'stiff', 'teeth', 'breath', 'away'];
export const NV = VISEMES.length;
const VI = Object.fromEntries(VISEMES.map((v, i) => [v, i]));

// Story moods, for lines without a pack: [face mood, intensity, energy].
export const STORY = { warm: ['warm', .8, .45], tender: ['warm', .7, .25], joy: ['joy', 1, .85], joke: ['amused', .9, .65], tease: ['amused', .7, .55],
  wonder: ['awe', .9, .45], curious: ['thinking', .7, .55], think: ['thinking', .55, .45], firm: ['determined', .7, .55], brave: ['determined', .8, .65],
  urgent: ['urgent', .9, .85], fear: ['afraid', .85, .7], dread: ['afraid', .5, .3], sad: ['sad', .75, .25], grief: ['grief', 1, .5], weary: ['tired', .8, .2],
  whisper: ['afraid', .45, .25], plead: ['grief', .8, .75], shy: ['warm', .45, .3], confused: ['surprised', .5, .5], panic: ['afraid', 1, 1], tense: ['afraid', .4, .5],
  surprise: ['surprised', .9, .7], angry: ['angry', 1, .95], cross: ['angry', .6, .65], scorn: ['disgust', .7, .6], menace: ['cold', .9, .35], bitter: ['disgust', .6, .4],
  cold: ['cold', .6, .3], solemn: ['stern', .6, .3], eerie: ['sly', .5, .3], sly: ['sly', .75, .45], hope: ['warm', .75, .5], grand: ['determined', .9, .8],
  proud: ['smug', .75, .6], dry: ['smug', .35, .35], hollow: ['tired', .6, .15] };

// How each viseme claims the mouth: dominance, anticipation and carry-over (multiples of the base times), and how open the jaw is.
const DOM = { sil: [0.5, 1, 1.4, 0], PP: [3.5, 0.7, 0.5, 0], FF: [3, 0.8, 0.6, 0.1], TH: [1.2, 0.8, 0.7, 0.3], DD: [0.7, 0.7, 0.7, 0.3], kk: [0.45, 0.7, 0.7, 0.4],
  CH: [2, 1.5, 1, 0.2], SS: [1.5, 1, 0.8, 0.1], nn: [0.7, 0.7, 0.7, 0.35], RR: [1.2, 1.3, 1, 0.3], aa: [1.3, 1.3, 1.2, 1], E: [1.1, 1.2, 1.1, 0.6],
  I: [1.1, 1.2, 1.1, 0.35], O: [1.4, 1.7, 1.2, 0.75], U: [1.5, 1.9, 1.2, 0.25] };
const D = VISEMES.map(v => DOM[v]);
export const OPEN = D.map(d => d[3]);
export const ROUND = VISEMES.map(v => (v === 'O' || v === 'U' ? 1 : v === 'CH' || v === 'RR' ? 0.5 : 0));

export class Line {
  constructor(id, m, pk) {
    this.id = id; this.mood = MOODS[m.m] || 'neutral'; this.k = m.k; this.e = m.e; this.dur = m.d;
    this.flags = {}; FLAGS.forEach((f, i) => { if (m.f & (1 << i)) this.flags[f] = true; });
    this.turn = m.t ? { mood: MOODS[m.t[0]], k: m.t[1], e: m.t[2], t: 1e9 } : null;
    this.cues = [];
    for (let i = 0; i < (m.c || []).length; i += 2) {
      const c = { t: m.c[i] / 100, k: CUES[Math.floor(m.c[i + 1] / 10)], s: (m.c[i + 1] % 10) / 9 };
      if (c.k === 'turn' && this.turn) this.turn.t = c.t;
      this.cues.push(c);
    }
    const st = this.cues.find(c => c.k === 'start'); this.onset = st ? st.t : 0;
    this.end = this.cues.reduce((a, c) => (c.k === 'end' || c.k === 'ask' || c.k === 'exclaim' ? Math.max(a, c.t) : a), 0) || this.dur;
    this.n = 0;
    if (m.s && pk) {
      const b = pk.v.seg.subarray(m.s[0], m.s[0] + m.s[1]), T = [], V = [], G = []; let t = 0;
      for (let i = 0; i < b.length; i += 2) { t += b[i]; if (b[i + 1] === 255) continue; T.push(t / 100); V.push(b[i + 1] >> 4); G.push((b[i + 1] & 15) / 13); }
      this.setSegs(T, V, G);
      const e = pk.v.env.subarray(m.v[0], m.v[0] + m.v[1]); this.env = new Float32Array(e.length * 2);
      e.forEach((x, i) => { this.env[i * 2] = (x >> 4) / 14; this.env[i * 2 + 1] = (x & 15) / 14; });
    }
  }
  setSegs(T, V, G) {
    const n = this.n = T.length; this.T = Float32Array.from(T); this.V = Uint8Array.from(V); this.G = Float32Array.from(G); this.E = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.E[i] = i + 1 < n ? T[i + 1] : T[i] + 0.1;
      // closures need time to be seen
      if (V[i] === VI.PP && this.E[i] - T[i] < 0.06) { this.T[i] = T[i] - 0.02; this.E[i] = Math.max(this.E[i], T[i] + 0.045); }
    }
  }
  get voiced() { return this.n > 0; }
  level(t) {
    if (!this.env) return t > this.onset && t < this.end ? 0.6 : 0;
    const f = t * 20, i = Math.floor(f); if (i < 0 || i >= this.env.length - 1) return 0;
    return this.env[i] + (this.env[i + 1] - this.env[i]) * (f - i);
  }
  moodAt(t) { return this.turn && t >= this.turn.t ? this.turn : this; }
  // Calls fn for every cue in (t0, t1].
  each(t0, t1, fn) { for (const c of this.cues) { if (c.t > t1) break; if (c.t > t0) fn(c); } }
  has(k) { return this.cues.some(c => c.k === k); }

  // Dominance-weighted blend of the segments around t (Cohen and Massaro). Writes NV weights; returns jaw openness.
  visemes(t, out, gain = 1) {
    out.fill(0); if (!this.n) return 0;
    t += A.lipLeadS;
    let lo = 0, hi = this.n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.T[m] <= t) lo = m; else hi = m - 1; }
    let sum = 0, shut = 0;
    for (let i = Math.max(0, lo - 5); i < Math.min(this.n, lo + 6); i++) {
      const v = this.V[i], d = D[v], a = this.T[i], b = this.E[i];
      let w;
      if (t < a) w = Math.exp(-(((a - t) / (A.lipAttackS * d[1])) ** 2));
      else if (t > b && !(v === 0 && i === this.n - 1)) w = Math.exp(-(((t - b) / (A.lipReleaseS * d[2])) ** 2));
      else w = 1;
      if (w < 0.01) continue;
      const dom = w * d[0]; sum += dom; out[v] += dom;
      if (v) _g[v] += dom * this.G[i];
      if (v === VI.PP) shut = Math.max(shut, w);
    }
    // silence before the first sound
    if (t < this.T[0]) { const w = 0.5; sum += w; out[0] += w; }
    let open = 0;
    for (let v = 1; v < NV; v++) {
      if (!out[v]) continue;
      const g = _g[v] / out[v]; _g[v] = 0;
      let w = out[v] / sum;
      w = v === VI.PP ? Math.max(w, shut * 0.95) : Math.pow(w, A.lipSharp) * Math.min(1.2, g * gain);
      out[v] = Math.min(A.lipMax, w); open += out[v] * OPEN[v];
    }
    out[0] = sum ? out[0] / sum : 1;
    return Math.min(1, open * (1 - shut));
  }
}
const _g = new Float32Array(NV);

// A stand-in for lines without recorded timing: shapes guessed from the spelling.
const SPELL = { a: 'aa', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I', w: 'U', m: 'PP', b: 'PP', p: 'PP', f: 'FF', v: 'FF', s: 'SS', z: 'SS', c: 'kk', k: 'kk', g: 'kk', t: 'DD', d: 'DD', n: 'nn', l: 'nn', r: 'RR', j: 'CH' };
export function guess(id, text = '', mood, dur) {
  const [m, k, e] = STORY[mood] || ['neutral', 0.4, 0.45];
  dur = dur || Math.max(1.2, text.length * 0.065);
  const L = new Line(id, { m: MOODS.indexOf(m), k, e, d: dur, f: 0, c: [] });
  const T = [], V = [], G = [], words = text.toLowerCase().split(/\s+/).filter(Boolean), per = (dur - 0.2) / Math.max(1, text.length);
  let t = 0.1; L.onset = t; L.cues.push({ t, k: 'start', s: 0.6 });
  words.forEach((w, wi) => {
    if (w.length > 4 && wi % 3 === 1) L.cues.push({ t: t + 0.05, k: 'beat', s: 0.6 });
    if (/^(no|never|not|nothing)/.test(w)) L.cues.push({ t, k: 'no', s: 0.5 });
    if (/^(yes|yeah|right)/.test(w)) L.cues.push({ t, k: 'yes', s: 0.7 });
    for (const ch of w) { const v = SPELL[ch]; if (v) { T.push(t); V.push(VI[v]); G.push(0.8); } t += per; }
    t += per;
    if (/[.,?!;]$/.test(w) || wi === words.length - 1) { T.push(t - per); V.push(0); G.push(0); L.cues.push({ t, k: w.endsWith('?') ? 'ask' : w.endsWith('!') ? 'exclaim' : 'end', s: 0.7 }); if (wi < words.length - 1) L.cues.push({ t: t + per, k: 'start', s: 0.5 }); }
  });
  L.end = t; L.cues.sort((a, b) => a.t - b.t); L.setSegs(T, V, G); L.guessed = true;
  return L;
}

export class Speech {
  constructor(load, free) { this.load = load; this.free = free; this.packs = new Map(); this.lines = new Map(); this.guesses = new Map(); }
  async use(ch) {
    if (!ch) return;
    if (!this.packs.has(ch)) this.packs.set(ch, this.load(`act/lips${ch}.bin`).then(pk => ({ pk }), () => null));
    const P = await this.packs.get(ch);
    for (const k of [...this.packs.keys()]) if (this.packs.size > 2 && k !== ch) { this.packs.delete(k); this.free?.(`act/lips${k}.bin`); for (const [id, l] of this.lines) if (l.ch === k) this.lines.delete(id); }
    this.cur = P?.pk || null; this.ch = ch;
  }
  // The performance for a spoken record { id, mood, text, dur }.
  get(S) {
    if (!S) return null;
    const id = S.id || S.text; if (!id) return null;
    let L = this.lines.get(id);
    if (L) return L;
    const m = this.cur?.lines[id];
    if (m) { L = new Line(id, m, this.cur); L.ch = this.ch; this.lines.set(id, L); return L; }
    L = this.guesses.get(id);
    if (!L) { if (this.guesses.size > 40) this.guesses.clear(); L = guess(id, S.text || '', S.mood, S.dur); this.guesses.set(id, L); }
    return L;
  }
}
