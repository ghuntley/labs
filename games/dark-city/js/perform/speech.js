// Speech worked out ahead of time: timed phonemes, stressed beats, phrases and the feeling of each voiced line.
// Built by tests/dark-city/perform/speech/. The curves of the mouth are made here when a line is first spoken.
import * as assets from '../core/assets.js';
import { clamp, smooth, hash } from '../core/util.js';
import { TUNE as T } from './tuning.js';

export const VISEMES = ['PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U'];
const VI = Object.fromEntries(VISEMES.map((v, i) => [v, i])), NV = VISEMES.length;
// How far each viseme opens the mouth, rounds the lips and spreads them, at full weight.
const OPEN = [0, 0.08, 0.25, 0.28, 0.32, 0.2, 0.12, 0.3, 0.25, 1, 0.62, 0.4, 0.75, 0.35];
const ROUND = [0, 0, 0, 0, 0, 0.6, 0, 0, 0.45, 0, 0, 0, 0.8, 1];
const WIDE = [0, 0, 0.1, 0.15, 0.1, 0, 0.5, 0.1, 0, 0.1, 0.6, 0.9, 0, 0];

// Kinds of sound: [dominance, reach ahead (s), reach behind (s)]
const KIND = { vow: [1.2, 0.05, 0.04], rnd: [1.4, 0.09, 0.055], lip: [2.2, 0.03, 0.025], teeth: [1.8, 0.035, 0.03], hiss: [0.8, 0.04, 0.035],
  hush: [1.4, 0.08, 0.05], tongue: [0.4, 0.03, 0.03], back: [0.25, 0.03, 0.03], glide: [0.7, 0.045, 0.035], air: [0.05, 0.04, 0.04] };
// phone: kind, strength, mixture, and for diphthongs the mixture it ends in
const P = (k, a, m, m2) => ({ k, a, m: mix(m), m2: m2 && mix(m2), vowel: k === 'vow' || k === 'rnd' });
function mix(m) { const o = []; for (const n in m) o.push(VI[n], m[n]); return o; }
const PH = {
  AA: P('vow', 1, { aa: 1 }), AE: P('vow', 0.95, { aa: 0.65, E: 0.35 }), AH: P('vow', 0.8, { aa: 0.8, E: 0.2 }),
  AO: P('rnd', 0.95, { O: 0.7, aa: 0.3 }), AW: P('vow', 1, { aa: 1 }, { U: 0.7, O: 0.3 }), AY: P('vow', 1, { aa: 1 }, { I: 0.8, E: 0.2 }),
  EH: P('vow', 0.9, { E: 0.75, aa: 0.25 }), ER: P('vow', 0.8, { RR: 0.6, O: 0.25, E: 0.15 }), EY: P('vow', 0.9, { E: 1 }, { I: 1 }),
  IH: P('vow', 0.8, { I: 0.6, E: 0.4 }), IY: P('vow', 0.9, { I: 1 }), OW: P('rnd', 0.95, { O: 1 }, { U: 0.8, O: 0.2 }),
  OY: P('rnd', 0.95, { O: 1 }, { I: 1 }), UH: P('rnd', 0.8, { U: 0.6, O: 0.4 }), UW: P('rnd', 0.95, { U: 1 }),
  B: P('lip', 1, { PP: 1 }), P: P('lip', 1, { PP: 1 }), M: P('lip', 1, { PP: 1 }), F: P('teeth', 1, { FF: 1 }), V: P('teeth', 0.9, { FF: 1 }),
  TH: P('glide', 0.8, { TH: 1 }), DH: P('glide', 0.7, { TH: 1 }), T: P('tongue', 0.7, { DD: 1 }), D: P('tongue', 0.7, { DD: 1 }),
  N: P('tongue', 0.7, { nn: 1 }), L: P('tongue', 0.8, { nn: 0.8, E: 0.2 }), K: P('back', 0.7, { kk: 1 }), G: P('back', 0.7, { kk: 1 }), NG: P('back', 0.6, { kk: 1 }),
  S: P('hiss', 0.85, { SS: 1 }), Z: P('hiss', 0.8, { SS: 1 }), SH: P('hush', 0.95, { CH: 1 }), ZH: P('hush', 0.9, { CH: 1 }), CH: P('hush', 0.95, { CH: 1 }), JH: P('hush', 0.9, { CH: 1 }),
  R: P('glide', 0.85, { RR: 1 }), W: { ...P('rnd', 0.9, { U: 1 }), vowel: false }, Y: P('glide', 0.75, { I: 1 }), HH: P('air', 0.5, { aa: 0.5, E: 0.5 }),
  VOC: P('vow', 0.6, { aa: 0.6, E: 0.4 }), LAUGH: P('vow', 0.75, { aa: 0.6, E: 0.4 }), SIGH: P('vow', 0.3, { aa: 0.5, O: 0.5 }), GASP: P('vow', 0.6, { O: 0.6, aa: 0.4 }),
};

function widen(m) { const o = []; for (let j = 0; j < m.length; j += 2) o.push(m[j], m[j + 1] * 0.6); o.push(VI.aa, 0.45); return o; }

export const HZ = 100;
// Extra channels after the visemes.
export const C_OPEN = NV, C_ROUND = NV + 1, C_WIDE = NV + 2, C_SEAL = NV + 3, C_ACT = NV + 4, C_LAUGH = NV + 5, NC = NV + 6;

// ------------------------------------------------------------------ loading
const chapters = new Map(), known = new Map();

// Fetches the tracks of one chapter. Resolves to the pack, or null when there is none.
export function loadSpeech(ch) {
  if (!ch) return Promise.resolve(null);
  let p = chapters.get(ch);
  if (!p) {
    p = assets.bytes(`perform/speech/${ch}.bin`).then(assets.unpack).then(pk => { addSpeech(ch, pk); return pk; }, () => null);
    chapters.set(ch, p);
    if (chapters.size > 4) { const old = chapters.keys().next().value; dropSpeech(old); }
  }
  return p;
}
export function addSpeech(ch, pk) { pk.ch = ch; pk.made = new Map(); for (const k in pk.lines) known.set(k, pk); if (!chapters.has(ch)) chapters.set(ch, Promise.resolve(pk)); }
export function dropSpeech(ch) {
  const p = chapters.get(ch); chapters.delete(ch);
  p?.then(pk => { if (pk) for (const k in pk.lines) if (known.get(k) === pk) known.delete(k); });
}
export const hasSpeech = key => known.has(key);

// The track of a line, or null.
export function trackOf(key) {
  const pk = known.get(key); if (!pk) return null;
  let t = pk.made.get(key);
  if (!t) {
    t = decode(pk, key); pk.made.set(key, t);
    if (pk.made.size > 12) pk.made.delete(pk.made.keys().next().value);
  }
  return t;
}

const flags = (bits, names) => { const o = {}; names.forEach((n, i) => { if (bits & (1 << i)) o[n] = true; }); return o; };

function decode(pk, key) {
  const [dur, s0, sn, b0, bn, p0, pn, c0, cn, ar, va, k, mood, tint, first, second, deliv, cues, event, conf] = pk.lines[key];
  const S = pk.v.seg, B = pk.v.beat, F = pk.v.phr, segs = [];
  let now = 0;
  for (let i = s0; i < s0 + sn; i++) {
    const o = i * 4; now += S[o + 1];
    const len = S[o + 2], code = pk.codes[S[o]];
    if (len && code !== 'SIL') segs.push({ p: code, t0: now / 100, t1: (now + len) / 100, lv: (S[o + 3] & 63) / 63, s: S[o + 3] >> 6 });
    now += len;
  }
  const beats = [], phrases = [];
  for (let i = b0; i < b0 + bn; i++) { const o = i * 4; beats.push({ t: B[o] / 100, k: B[o + 1] / 255, tag: flags(B[o + 2], pk.tags), pitch: B[o + 3] / 127 - 1, i: i - b0 }); }
  for (let i = p0; i < p0 + pn; i++) { const o = i * 5; phrases.push({ t0: F[o] / 100, t1: F[o + 1] / 100, end: pk.punct[F[o + 2] & 7], wh: !!(F[o + 2] & 8), rise: F[o + 3] / 127 - 1, lv: F[o + 4] / 255, i: i - p0 }); }
  const M = i => (i >= 0 ? pk.moods[i] : null);
  return finish({ key, seed: hash(key), dur: dur / 100, segs, beats, phrases, hz: pk.hz, cur: pk.v.cur.subarray(c0 * 2, (c0 + cn) * 2), cn,
    ar, va, k, mood: M(mood), tint: M(tint), first: M(first), second: M(second), deliv: flags(deliv, pk.deliv), cues: flags(cues, pk.cues), event: pk.events[event] || '', conf, real: true });
}
function finish(t) {
  t.start = t.segs.length ? t.segs[0].t0 : 0; t.end = t.segs.length ? t.segs[t.segs.length - 1].t1 : t.dur;
  t.curves = null; return t;
}

// ------------------------------------------------------------------ curves
// Works out the mouth over the whole line. Each sound pulls toward its own shape, most strongly while it lasts and
// fading before and after; vowels and rounded sounds begin early, tongue sounds let their neighbours show through.
export function curves(t) {
  if (t.curves) return t.curves;
  const lead = 0.3, n = Math.ceil((t.dur + lead + 0.4) * HZ), out = new Float32Array(n * NC);
  const acc = new Float32Array(n * NV), wsum = new Float32Array(n), asum = new Float32Array(n), seal = new Float32Array(n), bite = new Float32Array(n), laugh = new Float32Array(n);
  const d = t.deliv, gain = (0.85 + 0.4 * t.ar) * (d.shout ? 1.3 : 1) * (d.whisper ? 0.72 : d.soft ? 0.88 : 1) * (d.strained ? 0.85 : 1) * T.speechGain;
  const segs = t.segs, shout = !!d.shout;
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i], ph = PH[g.p]; if (!ph) continue;
    let [dom, pre, post] = KIND[ph.k], amp = ph.a;
    const len = g.t1 - g.t0;
    if (ph.vowel) {
      const st = g.s === 3 ? 1.1 : g.s === 1 ? 1 : g.s === 2 ? 0.92 : 0.8;
      // brief and unstressed vowels fall short of their full shape
      amp *= gain * st * (0.7 + 0.35 * g.lv) * clamp(0.65 + len * 4, 0.78, 1);
      if (g.p === 'AH' && g.s === 0) { amp *= 0.85; dom *= 0.7; }
      if (g.s === 0) { pre *= 0.85; dom *= 0.85; }
      amp = Math.min(amp, T.speechMax);
    } else if (ph.k !== 'lip' && ph.k !== 'teeth') amp *= clamp(0.75 + 0.3 * gain, 0.8, 1.1);
    // out of silence the mouth shapes itself only just ahead; into silence it lets go
    const before = i ? g.t0 - segs[i - 1].t1 : 1, after = i + 1 < segs.length ? segs[i + 1].t0 - g.t1 : 1;
    if (before > 0.15) pre = Math.min(pre, 0.045); if (after > 0.15) post = Math.min(post, 0.05);
    // a shout drops the jaw under every vowel
    const m1 = ph.vowel && shout ? ph.wide ||= widen(ph.m) : ph.m, m2 = ph.m2 && shout ? ph.wide2 ||= widen(ph.m2) : ph.m2;
    const hold = ph.vowel && len > 0.22 ? g.t0 + 0.12 + (len - 0.12) * 0.5 : g.t1; // long vowels ease off
    const parts = m2 ? [[g.t0, g.t0 + len * 0.55, m1, amp, pre, 0.04], [g.t0 + len * 0.6, g.t1, m2, amp * 0.85, 0.04, post]] : [[g.t0, hold, m1, amp, pre, post + (g.t1 - hold) * 0.8]];
    for (const [a, b, m, am, pr, po] of parts) {
      const f0 = Math.max(0, Math.floor((a - pr * 3.5 + lead) * HZ)), f1 = Math.min(n - 1, Math.ceil((b + po * 3.5 + lead) * HZ));
      for (let f = f0; f <= f1; f++) {
        const x = f / HZ - lead, q = x < a ? (a - x) / pr : x > b ? (x - b) / po : 0, w = dom * (q ? Math.exp(-q * (0.6 + 0.4 * q)) : 1);
        wsum[f] += w; asum[f] += w * am;
        for (let j = 0; j < m.length; j += 2) acc[f * NV + m[j]] += w * m[j + 1];
      }
    }
    // lips meet fully on M, B and P, and the lower lip finds the teeth on F and V
    if (ph.k === 'lip' || ph.k === 'teeth') {
      const tgt = ph.k === 'lip' ? seal : bite, c = (g.t0 + g.t1) / 2, half = clamp(len / 2 - 0.01, T.sealHoldSec / 2, 0.06) * (ph.k === 'lip' ? 1 : 0.8);
      const same = o => o && PH[o.p]?.k === ph.k, pv = segs[i - 1], nx = segs[i + 1];
      const a = same(pv) && before < 0.05 ? g.t0 : c - half, b = same(nx) && after < 0.05 ? nx.t0 : c + half, r = T.sealRampSec, top = ph.k === 'lip' ? 1 : 0.85;
      for (let f = Math.max(0, Math.floor((a - r + lead) * HZ)); f <= Math.min(n - 1, Math.ceil((b + r + lead) * HZ)); f++) {
        const x = f / HZ - lead, v = top * (x < a ? smooth(1 - (a - x) / r) : x > b ? smooth(1 - (x - b) / r) : 1);
        if (v > tgt[f]) tgt[f] = v;
      }
    }
    if (g.p === 'LAUGH') for (let f = Math.floor((g.t0 + lead - 0.1) * HZ); f < Math.min(n, (g.t1 + lead + 0.3) * HZ); f++) laugh[Math.max(0, f)] = 1;
  }
  // how present speech is: on through a phrase, bridging short gaps
  const act = new Float32Array(n);
  for (let i = 0; i < segs.length; i++) {
    const g = segs[i], nx = segs[i + 1], b = nx && nx.t0 - g.t1 < 0.3 ? nx.t0 : g.t1;
    for (let f = Math.max(0, Math.floor((g.t0 + lead - 0.12) * HZ)); f < Math.min(n, (b + lead + 0.2) * HZ); f++) {
      const x = f / HZ - lead, v = x < g.t0 ? smooth(1 - (g.t0 - x) / 0.12) : x > b ? smooth(1 - (x - b) / 0.2) : 1;
      if (v > act[f]) act[f] = v;
    }
  }
  const rest = T.speechRest;
  for (let f = 0; f < n; f++) {
    const w = wsum[f], o = f * NC;
    if (w > 1e-4) {
      const k = asum[f] / (w * (w + rest));
      for (let v = 0; v < NV; v++) out[o + v] = acc[f * NV + v] * k;
    }
  }
  // the jaw has mass: soften the quickest flutter
  blur(out, n, NV, T.speechSmooth);
  for (let f = 0; f < n; f++) {
    const o = f * NC, s = seal[f], bt = bite[f] * (1 - s);
    if (s > 0 || bt > 0) {
      const keep = (1 - s) * (1 - bt * 0.8);
      for (let v = 0; v < NV; v++) out[o + v] *= keep;
      out[o + VI.PP] = Math.max(out[o + VI.PP], s); out[o + VI.FF] = Math.max(out[o + VI.FF], bt);
    } else { out[o + VI.PP] *= 0.5; }
    let op = 0, rd = 0, wd = 0;
    for (let v = 0; v < NV; v++) { const x = out[o + v]; op += x * OPEN[v]; rd += x * ROUND[v]; wd += x * WIDE[v]; }
    out[o + C_OPEN] = op; out[o + C_ROUND] = Math.min(1, rd); out[o + C_WIDE] = Math.min(1, wd); out[o + C_SEAL] = s; out[o + C_ACT] = act[f]; out[o + C_LAUGH] = laugh[f];
  }
  return (t.curves = { n, lead, d: out });
}

// Two passes of a centred box filter over the first `c` channels.
function blur(a, n, c, r) {
  if (r < 1) return;
  const tmp = new Float32Array(n);
  for (let v = 0; v < c; v++) for (let pass = 0; pass < 2; pass++) {
    let s = 0; const at = i => a[clamp(i, 0, n - 1) * NC + v];
    for (let i = -r; i <= r; i++) s += at(i);
    for (let i = 0; i < n; i++) { tmp[i] = s / (2 * r + 1); s += at(i + r + 1) - at(i - r); }
    for (let i = 0; i < n; i++) a[i * NC + v] = tmp[i];
  }
}

export const mouthFrame = () => new Float32Array(NC);
// The mouth at `time` seconds into the line.
export function sample(t, time, out) {
  const c = curves(t), x = (time + T.speechLeadSec + c.lead) * HZ;
  if (x < 0 || x >= c.n - 1) return out.fill(0);
  const i = Math.floor(x), u = x - i, a = i * NC;
  for (let k = 0; k < NC; k++) out[k] = c.d[a + k] + (c.d[a + NC + k] - c.d[a + k]) * u;
  return out;
}
// Effort (0..1) and pitch (-1..1) around `time`.
export function effort(t, time) { if (!t.cn) return 0; const x = clamp(time * t.hz - 0.5, 0, t.cn - 1), i = Math.floor(x), j = Math.min(t.cn - 1, i + 1); return (t.cur[i * 2] + (t.cur[j * 2] - t.cur[i * 2]) * (x - i)) / 255; }
export function pitch(t, time) { if (!t.cn) return 0; const x = clamp(time * t.hz - 0.5, 0, t.cn - 1), i = Math.floor(x), j = Math.min(t.cn - 1, i + 1); return (t.cur[i * 2 + 1] + (t.cur[j * 2 + 1] - t.cur[i * 2 + 1]) * (x - i)) / 127 - 1; }
// A pulse that rises ahead of each stressed beat and falls away after it.
export function beatAt(t, time, pre = 0.15, post = 0.4) {
  let v = 0;
  for (const b of t.beats) {
    const d = time - b.t; if (d < -pre) break; if (d > post) continue;
    const e = b.k * (d < 0 ? smooth(1 + d / pre) : smooth(1 - d / post)); if (e > v) v = e;
  }
  return v;
}
export function phraseAt(t, time) { let p = null; for (const q of t.phrases) { if (q.t0 - 0.15 <= time) p = q; else break; } return p; }

// ------------------------------------------------------------------ from text alone
// A rough track for a line with no recording to hand, spread over `dur`.
const G2 = { th: 'TH', sh: 'SH', ch: 'CH', ph: 'F', ck: 'K', ng: 'NG', ee: 'IY', ea: 'IY', oo: 'UW', ou: 'AW', ow: 'OW', ai: 'EY', ay: 'EY', oa: 'OW', oi: 'OY', oy: 'OY', er: 'ER', ir: 'ER', ur: 'ER', wh: 'W', qu: 'K W', kn: 'N', gh: '' };
const G1 = { a: 'AE', b: 'B', c: 'K', d: 'D', e: 'EH', f: 'F', g: 'G', h: 'HH', i: 'IH', j: 'JH', k: 'K', l: 'L', m: 'M', n: 'N', o: 'AA', p: 'P', q: 'K', r: 'R', s: 'S', t: 'T', u: 'AH', v: 'V', w: 'W', x: 'K S', y: 'IY', z: 'Z' };
const made = new Map();
export function textTrack(key, text, dur, mood) {
  const id = key + ':' + dur; let t = made.get(id); if (t) return t;
  const words = [...String(text || '').toLowerCase().matchAll(/([a-z']+)([^a-z]*)/g)];
  const segs = [], beats = [], phrases = []; let now = 0.05, p0 = now, lastBeat = -1;
  for (const [, w, pu] of words) {
    const ph = [];
    for (let i = 0; i < w.length; i++) {
      const two = G2[w.slice(i, i + 2)];
      if (two !== undefined) { if (two) ph.push(...two.split(' ')); i++; continue; }
      if (w[i] === w[i - 1] || (w[i] === 'e' && i === w.length - 1 && w.length > 3)) continue;
      if (G1[w[i]]) ph.push(...G1[w[i]].split(' '));
    }
    let firstV = true;
    for (const p of ph) {
      const v = PH[p].vowel, len = v ? (firstV ? 0.13 : 0.09) : 0.065, s = v && firstV && w.length > 3 ? 1 : 0;
      if (s && now - lastBeat > 0.8) { beats.push({ t: now + 0.04, k: 0.6, tag: {}, pitch: 0, i: beats.length }); lastBeat = now; }
      segs.push({ p, t0: now, t1: now + len, lv: 0.7, s }); now += len; if (v) firstV = false;
    }
    const end = /[.?!…]/.test(pu) ? (pu.includes('?') ? '?' : pu.includes('!') ? '!' : '.') : /[,;:]/.test(pu) ? ',' : '';
    if (end) { phrases.push({ t0: p0, t1: now, end, wh: false, rise: 0, lv: 0.6, i: phrases.length }); now += end === ',' ? 0.2 : 0.4; p0 = now; }
  }
  if (now > p0) phrases.push({ t0: p0, t1: now, end: '.', wh: false, rise: 0, lv: 0.6, i: phrases.length });
  const k = dur > 0 ? clamp((dur - 0.1) / now, 0.6, 1.6) : 1;
  for (const s of segs) { s.t0 *= k; s.t1 *= k; } for (const b of beats) b.t *= k; for (const p of phrases) { p.t0 *= k; p.t1 *= k; }
  const cn = Math.max(1, Math.ceil(dur * 10)), cur = new Uint8Array(cn * 2);
  for (let i = 0; i < cn; i++) { const x = i / 10; cur[i * 2] = phrases.some(p => x >= p.t0 && x <= p.t1) ? 150 : 20; cur[i * 2 + 1] = 127; }
  t = finish({ key, seed: hash(String(key)), dur, segs, beats, phrases, hz: 10, cur, cn, ar: 0.45, va: 0, k: 0.8, mood, tint: null, first: null, second: null, deliv: {}, cues: {}, event: '', conf: 0, real: false });
  made.set(id, t); if (made.size > 8) made.delete(made.keys().next().value);
  return t;
}
