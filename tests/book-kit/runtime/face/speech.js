// Turns a track of phonetic segments into coarticulated articulator curves.
// Each articulator is a dominance-weighted blend of nearby segments (after Cohen and Massaro): rounding reaches
// ahead through consonants, the jaw glides, and lip closures are enforced exactly. Curves are built once per
// track at a fixed rate and sampled by time, so seeking is free and playback is deterministic.
import { PHONES, DELIVERY, segAt } from './track.js';
import { VISEMES } from '../core/rig.js';
import { T } from './tuning.js';

// Articulators. The first seven follow the columns of the table below.
export const ART = ['jaw', 'round', 'spread', 'upper', 'lower', 'tongue', 'tongueOut', 'close', 'bite', 'act', 'loud', 'laugh'];
export const A = Object.fromEntries(ART.map((n, i) => [n, i]));
const NA = ART.length;
export const NV = VISEMES.length;   // viseme weights follow the articulators in a frame
export const FRAME = NA + NV;

//            jaw   round spread upper lower tongue tOut | dJaw dShape dLip | viseme
const P = {
  AA: [0.45, 0.00, 0.10, 0.30, 0.25, 0, 0, 1.0, 1.0, 1.0, 'aa'],
  AE: [0.36, 0.00, 0.40, 0.35, 0.28, 0, 0, 1.0, 1.0, 1.0, 'aa'],
  AH: [0.31, 0.00, 0.12, 0.25, 0.22, 0, 0, 0.9, 0.7, 0.9, 'aa'],
  AX: [0.20, 0.00, 0.08, 0.20, 0.18, 0, 0, 0.80, 0.25, 0.6, 'E'],
  EH: [0.29, 0.00, 0.42, 0.30, 0.26, 0, 0, 1.0, 1.0, 1.0, 'E'],
  IH: [0.23, 0.00, 0.35, 0.26, 0.24, 0, 0, 0.9, 0.8, 0.9, 'I'],
  IY: [0.23, 0.00, 0.65, 0.30, 0.26, 0, 0, 1.0, 1.1, 1.0, 'I'],
  AO: [0.24, 1.00, 0.00, 0.05, 0.00, 0, 0, 1.0, 1.50, 1.0, 'O'],
  UH: [0.13, 0.90, 0.00, 0.00, 0.00, 0, 0, 0.9, 1.40, 1.0, 'U'],
  UW: [0.12, 1.00, 0.00, 0.00, 0.00, 0, 0, 1.0, 1.60, 1.0, 'U'],
  ER: [0.19, 0.60, 0.00, 0.06, 0.03, 0, 0, 0.9, 1.20, 1.0, 'RR'],
  P: [0.05, 0, 0, 0, 0, 0, 0, 0.5, 0.02, 0.05, 'PP'],
  B: [0.05, 0, 0, 0, 0, 0, 0, 0.5, 0.02, 0.05, 'PP'],
  M: [0.04, 0, 0, 0, 0, 0, 0, 0.5, 0.02, 0.05, 'PP'],
  F: [0.08, 0, 0.05, 0.40, 0, 0, 0, 1.2, 0.5, 1.2, 'FF'],
  V: [0.08, 0, 0.05, 0.35, 0, 0, 0, 1.1, 0.5, 1.1, 'FF'],
  TH: [0.12, 0, 0.15, 0.34, 0.30, 0.3, 0.8, 0.90, 0.1, 0.6, 'TH'],
  DH: [0.10, 0, 0.12, 0.30, 0.26, 0.3, 0.6, 0.80, 0.08, 0.5, 'TH'],
  T: [0.08, 0, 0.20, 0.20, 0.20, 0.8, 0, 0.90, 0.06, 0.5, 'DD'],
  D: [0.08, 0, 0.20, 0.20, 0.20, 0.8, 0, 0.90, 0.06, 0.5, 'DD'],
  N: [0.09, 0, 0.12, 0.18, 0.18, 0.8, 0, 0.80, 0.05, 0.4, 'nn'],
  L: [0.13, 0, 0.15, 0.22, 0.20, 1.0, 0, 0.70, 0.06, 0.5, 'nn'],
  S: [0.05, 0, 0.20, 0.32, 0.34, 0.3, 0, 1.3, 0.35, 1.0, 'SS'],
  Z: [0.05, 0, 0.20, 0.30, 0.32, 0.3, 0, 1.2, 0.35, 1.0, 'SS'],
  SH: [0.08, 0.62, 0, 0.36, 0.32, 0, 0, 1.1, 1.2, 1.1, 'CH'],
  ZH: [0.08, 0.60, 0, 0.34, 0.30, 0, 0, 1.1, 1.2, 1.1, 'CH'],
  CH: [0.08, 0.58, 0, 0.34, 0.30, 0.2, 0, 1.1, 1.1, 1.1, 'CH'],
  JH: [0.08, 0.55, 0, 0.32, 0.30, 0.2, 0, 1.1, 1.1, 1.1, 'CH'],
  R: [0.10, 0.70, 0, 0.08, 0.05, 0.2, 0, 0.80, 1.10, 0.8, 'RR'],
  W: [0.07, 1.00, 0, 0.00, 0.00, 0, 0, 1.3, 1.80, 1.0, 'U'],
  Y: [0.08, 0, 0.45, 0.30, 0.28, 0.3, 0, 0.90, 0.8, 0.8, 'I'],
  K: [0.11, 0, 0.15, 0.20, 0.20, 0, 0, 0.60, 0.04, 0.35, 'kk'],
  G: [0.11, 0, 0.15, 0.20, 0.20, 0, 0, 0.60, 0.04, 0.35, 'kk'],
  NG: [0.11, 0, 0.12, 0.20, 0.20, 0, 0, 0.60, 0.04, 0.35, 'kk'],
  HH: [0.14, 0, 0.10, 0.22, 0.20, 0, 0, 0.1, 0.02, 0.15, 'E'],
  voice: [0.24, 0.05, 0.15, 0.25, 0.22, 0, 0, 0.8, 0.5, 0.8, 'aa'],
  laugh: [0.30, 0, 0.55, 0.40, 0.30, 0, 0, 1.2, 1.2, 1.2, 'aa'],
  breath: [0.07, 0, 0.05, 0.12, 0.10, 0, 0, 0.6, 0.3, 0.6, 'E'],
  sigh: [0.13, 0.15, 0.05, 0.15, 0.15, 0, 0, 0.8, 0.6, 0.8, 'aa'],
  gasp: [0.24, 0.35, 0, 0.15, 0.15, 0, 0, 1.2, 1.0, 1.0, 'O'],
  sob: [0.20, 0, 0.45, 0.35, 0.35, 0, 0, 1.0, 1.0, 1.0, 'E'],
  other: [0.14, 0.05, 0.12, 0.22, 0.20, 0, 0, 0.8, 0.5, 0.8, 'E'],
};
const VI = Object.fromEntries(VISEMES.map((v, i) => [v, i]));
// jaw share of each viseme, used to scale visemes in viseme mode
export const VISEME_JAW = { aa: 0.43, O: 0.21, E: 0.17, kk: 0.16, nn: 0.14, DD: 0.12, TH: 0.11, I: 0.1, RR: 0.1, CH: 0.08, U: 0.08, FF: 0.05, SS: 0.04, PP: 0 };

const TAB = PHONES.map(n => {
  const p = P[n]; if (!p) return null;
  return { v: Float32Array.from(p.slice(0, 7)), dJ: p[7], dS: p[8], dL: p[9], vis: VI[p[10]], vowel: /^(AA|AE|AH|AX|EH|IH|IY|AO|UH|UW|ER|voice|laugh|sob|gasp)$/.test(n),
    close: /^[PBM]$/.test(n), bite: /^[FV]$/.test(n), name: n };
});
export const phoneInfo = c => TAB[c];

// time constants (s): [anticipation, carry-over] per group
const JAW_T = [0.04, 0.035], SHAPE_T = [0.09, 0.055], LIP_T = [0.04, 0.035], TONGUE_T = [0.035, 0.03];
const GROUP = [0, 1, 1, 2, 2, 3, 3], GT = [JAW_T, SHAPE_T, LIP_T, TONGUE_T];

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const softLimit = (x, knee, max) => (x <= knee ? x : knee + (max - knee) * (1 - Math.exp(-(x - knee) / (max - knee))));

// Delivery scales: [jaw, lips]
function delivery(flags) {
  let j = 1, l = 1;
  if (flags & DELIVERY.whisper) { j *= 0.7; l *= 1.05; }
  if (flags & DELIVERY.soft) { j *= 0.85; l *= 0.92; }
  if (flags & DELIVERY.shout) { j *= 1.4; l *= 1.2; }
  if (flags & DELIVERY.sing) { j *= 1.2; }
  if (flags & DELIVERY.strained) { j *= 0.7; l *= 1.15; }
  if (flags & DELIVERY.cry) { j *= 0.9; }
  return [j, l];
}

function blur(buf, n, stride, ch, sigma) {
  if (sigma < 0.3) return;
  const r = Math.ceil(sigma * 2.5), k = new Float32Array(2 * r + 1); let s = 0;
  for (let i = -r; i <= r; i++) s += k[i + r] = Math.exp(-0.5 * i * i / (sigma * sigma));
  const tmp = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0; for (let j = -r; j <= r; j++) { const q = i + j < 0 ? 0 : i + j >= n ? n - 1 : i + j; a += buf[q * stride + ch] * k[j + r]; } tmp[i] = a / s; }
  for (let i = 0; i < n; i++) buf[i * stride + ch] = tmp[i];
}

const PAD = 0.3;

/** Build curves for a track. Returns { hz, n, t0, data: Float32Array(n*FRAME) }. */
export function buildCurves(tr, { hz = T.curveHz, visemes = false } = {}) {
  const n = Math.ceil((tr.dur + 2 * PAD) * hz) + 1, data = new Float32Array(n * FRAME);
  const [dj, dl] = delivery(tr.flags);
  const aro = 0.9 + 0.22 * (tr.arousal ?? 0.4);
  // collect sounding segments with their gains
  const S = [];
  for (let i = 0; i < tr.n; i++) {
    const p = TAB[tr.cls[i]]; if (!p) continue;
    const amp = tr.amp[i], st = T.stressGain[tr.stress[i]] ?? 1, d = tr.t1[i] - tr.t0[i];
    let g = p.vowel ? (T.loudFloor + (1.15 - T.loudFloor) * amp * amp * (1.5 - 0.5 * amp)) * st : 0.8 + 0.3 * amp;
    if (p.vowel && d < 0.06) g *= 0.75 + 0.25 * d / 0.06;           // brief vowels undershoot
    if (p.name === 'laugh' || p.name === 'sob') g = 0.5 + 0.8 * amp;
    S.push({ p, t0: tr.t0[i], t1: tr.t1[i], g, amp, lg: p.vowel ? 0.7 + 0.4 * amp * st : 1 });
  }
  // each syllable has an arch: the jaw peaks inside the nucleus and eases off toward its edges
  for (let i = 0; i < S.length;) {
    let j = i + 1;
    const burst = S[i].p.name === 'laugh' || S[i].p.name === 'sob';
    if (S[i].p.vowel && !burst) while (j < S.length && S[j].p.vowel && S[j].t0 - S[j - 1].t1 < 0.01 && (S[j].p === S[i].p || j === i + 1) && S[j].p.name !== 'laugh' && S[j].p.name !== 'sob' && S[j].t1 - S[i].t0 < 0.6) j++;
    if (S[i].p.vowel) for (let k = i; k < j; k++) { S[k].a0 = S[i].t0; S[k].a1 = S[j - 1].t1; S[k].arch = burst ? 0.75 : T.syllableArch; }
    i = j;
  }
  // phrases: runs of segments without a long gap
  const runs = [];
  for (const s of S) { const r = runs[runs.length - 1]; if (r && s.t0 - r[1] < T.shortPauseSec) r[1] = s.t1; else runs.push([s.t0, s.t1]); }

  const acc = new Float32Array(7), wsum = new Float32Array(4), vacc = new Float32Array(NV);
  let lo = 0, ri = 0;
  for (let f = 0; f < n; f++) {
    const t = f / hz - PAD, o = f * FRAME;
    while (lo < S.length && S[lo].t1 < t - 0.4) lo++;
    while (ri < runs.length - 1 && runs[ri][1] + 0.3 < t) ri++;
    let act = 0;
    for (let r = Math.max(0, ri - 1); r < Math.min(runs.length, ri + 2); r++) act = Math.max(act, sstep(runs[r][0] - 0.14, runs[r][0], t) * (1 - sstep(runs[r][1] - 0.05, runs[r][1] + 0.24, t)));
    if (act <= 0) continue;
    acc.fill(0); wsum.fill(0); if (visemes) vacc.fill(0);
    let loud = 0, lw = 0, laugh = 0, near = 0;
    for (let i = lo; i < S.length; i++) {
      const s = S[i]; if (s.t0 > t + 0.5) break;
      const p = s.p, before = s.t0 - t, after = t - s.t1, dist = before > 0 ? before : after > 0 ? after : 0;
      const dom = [p.dJ * (p.vowel ? 0.6 + 0.6 * s.g : 1), p.dS, p.dL, 1];
      let wj = 0, arch = 1;
      if (s.arch) { const u = (t - s.a0) / (s.a1 - s.a0), q = u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * Math.pow(u, 0.8)); arch = 1 + s.arch * (q * 1.4 - 0.9); }
      for (let gI = 0; gI < 4; gI++) {
        const tau = before > 0 ? GT[gI][0] : GT[gI][1];
        const x = dist / tau; if (x > 5) continue;
        const w = dom[gI] * Math.exp(-x * (1 + 0.25 * x));
        wsum[gI] += w; if (gI === 0) wj = w;
        for (let c = 0; c < 7; c++) if (GROUP[c] === gI) acc[c] += w * p.v[c] * (c === 0 ? s.g * arch : c < 5 ? s.lg * (c > 2 ? 0.5 + 0.5 * arch : 1) : 1);
      }
      if (visemes && !p.close) {
        const tau = before > 0 ? 0.07 : 0.05, x = dist / tau;
        if (x < 5) vacc[p.vis] += Math.max(p.dS, p.dJ * 0.6) * Math.exp(-x * (1 + 0.25 * x)) * (p.vowel ? s.g * arch : 0.9);
      }
      if (p.vowel || p.name === 'other') { loud += wj * s.amp; lw += wj; }
      if (p.name === 'laugh') laugh = Math.max(laugh, 1 - sstep(0, 0.15, dist));
      near = Math.max(near, 1 - sstep(0.02, 0.12, dist));
    }
    for (let c = 0; c < 7; c++) { const w = wsum[GROUP[c]]; data[o + c] = w > 1e-6 ? acc[c] / w : 0; }
    // between words inside a phrase the jaw relaxes toward a loose rest
    const jaw = data[o] * dj * aro;
    data[o + A.jaw] = (T.restOpen + (jaw - T.restOpen) * near) * act;
    for (let c = 1; c < 7; c++) data[o + c] *= act * (c < 5 ? dl * (0.6 + 0.4 * near) : near);
    data[o + A.act] = act; data[o + A.loud] = (lw > 1e-6 ? loud / lw : 0) * near * act; data[o + A.laugh] = laugh;
    if (visemes) {
      let sum = 0; for (let v = 1; v < NV; v++) sum += vacc[v];
      const k = sum > 1e-6 ? act * (0.35 + 0.65 * near) / sum : 0;
      // magnitude follows the blended gain
      let mag = 0, mw = 0;
      for (let i = lo; i < S.length && S[i].t0 < t + 0.3; i++) { const s = S[i]; if (s.p.close) continue; const d = Math.max(0, s.t0 - t, t - s.t1), w = Math.exp(-d / 0.06); mag += w * (s.p.vowel ? s.g * (s.arch > 0.5 ? 1 - s.arch * 0.6 + s.arch * 0.8 * Math.max(0, Math.sin(Math.PI * (t - s.a0) / (s.a1 - s.a0))) : 1) : 0.9); mw += w; }
      mag = (mw > 1e-6 ? mag / mw : 0) * Math.sqrt(dj) * aro;
      for (let v = 1; v < NV; v++) data[o + NA + v] = vacc[v] * k * mag;
    }
  }
  // zero-phase smoothing removes chatter
  blur(data, n, FRAME, A.jaw, 0.02 * hz);
  for (const c of [A.round, A.spread]) blur(data, n, FRAME, c, 0.025 * hz);
  for (const c of [A.upper, A.lower, A.tongue, A.tongueOut]) blur(data, n, FRAME, c, 0.018 * hz);
  blur(data, n, FRAME, A.loud, 0.05 * hz); blur(data, n, FRAME, A.laugh, 0.08 * hz);
  if (visemes) for (let v = 1; v < NV; v++) blur(data, n, FRAME, NA + v, 0.02 * hz);

  // strongly rounded sounds reach their shape even when brief or surrounded by spread ones
  for (const s of S) {
    const want = s.p.v[1]; if (want < 0.8) continue;
    const floor = want * T.roundFloor, mid = (s.t0 + s.t1) / 2, half = Math.max(0.03, (s.t1 - s.t0) / 2);
    for (let f = Math.max(0, Math.floor((mid - half - 0.1 + PAD) * hz)); f <= Math.min(n - 1, Math.ceil((mid + half + 0.07 + PAD) * hz)); f++) {
      const t = f / hz - PAD, o = f * FRAME + A.round, w = floor * data[f * FRAME + A.act] * (t < mid ? sstep(mid - half - 0.1, mid - half * 0.5, t) : 1 - sstep(mid + half * 0.5, mid + half + 0.07, t));
      if (w > data[o]) data[o] = w;
    }
  }
  for (let f = 0; f < n; f++) { const o = f * FRAME, r = data[o + A.round]; if (r > 0.3) { data[o + A.spread] *= 1 - 0.8 * sstep(0.3, 0.8, r); const k = 1 - 0.6 * sstep(0.65, 0.95, r); data[o + A.upper] *= k; data[o + A.lower] *= k; } }

  // closures last, so nothing softens them
  for (let i = 0; i < S.length; i++) {
    const s = S[i]; if (!s.p.close && !s.p.bite) continue;
    let a = s.t0, b = s.t1;
    const ch = s.p.close ? A.close : A.bite;
    if (s.p.close) {
      // the lips meet through the hold and part at the release
      if (s.p.name !== 'M') b -= Math.min(0.015, (b - a) * 0.2);
      // long enough to be seen at 30 frames a second; extra time is taken mostly before the sound
      const min = T.closureMinSec; if (b - a < min) { const x = min - (b - a); a -= x * 0.65; b += x * 0.35; }
      if (b - a > 0.5 && s.p.name !== 'M') a = b - 0.5;
    }
    const fi = T.closureInSec, fo = T.closureOutSec, peak = s.p.close ? 1 : 0.85;
    for (let f = Math.max(0, Math.floor((a - fi + PAD) * hz)); f <= Math.min(n - 1, Math.ceil((b + fo + PAD) * hz)); f++) {
      const t = f / hz - PAD, w = peak * (t < a ? sstep(a - fi, a, t) : t > b ? 1 - sstep(b, b + fo, t) : 1);
      if (w > data[f * FRAME + ch]) data[f * FRAME + ch] = w;
    }
    // guarantee one full sample even at low rates
    if (s.p.close) { const f = Math.round(((a + b) / 2 + PAD) * hz); if (f >= 0 && f < n) data[f * FRAME + ch] = 1; }
  }
  if (visemes) for (let f = 0; f < n; f++) {
    const o = f * FRAME, c = data[o + A.close], b = data[o + A.bite];
    if (c > 0 || b > 0) { for (let v = 1; v < NV; v++) data[o + NA + v] *= (1 - c) * (1 - 0.8 * b); data[o + NA + VI.PP] = c; data[o + NA + VI.FF] = Math.max(data[o + NA + VI.FF], b * (1 - c)); }
  }
  return { hz, n, data, visemes, tr, arc: buildArc(tr, S) };
}

// How strongly the feeling shows over the course of a line, as a multiplier around 1.
// Each stretch in one mood builds toward its strongest accent and releases after it; phrases swell and pauses ease off.
// `early` is the same for feelings that strike at once.
const ARC_HZ = 25;
function buildArc(tr, S) {
  const n = Math.ceil(tr.dur * ARC_HZ) + 2, late = new Float32Array(n).fill(1), early = new Float32Array(n).fill(1);
  const sp = S.filter(s => s.p.name !== 'breath'); if (!sp.length) return { late, early };
  const cuts = [sp[0].t0]; for (const e of tr.events) if (e.kind === 'mood' && e.t > cuts[cuts.length - 1] + 0.5 && e.t < sp[sp.length - 1].t1 - 0.5) cuts.push(e.t);
  cuts.push(sp[sp.length - 1].t1);
  const beats = tr.events.filter(e => e.kind === 'beat');
  // phrase-level swell from loudness and stress
  const sw = new Float32Array(n);
  for (const s of sp) if (s.p.vowel) for (let f = Math.max(0, Math.floor(s.t0 * ARC_HZ)); f <= Math.min(n - 1, Math.ceil(s.t1 * ARC_HZ)); f++) sw[f] = Math.max(sw[f], 0.4 + 0.6 * s.amp * Math.min(1.3, s.g));
  blur(sw, n, 1, 0, 0.22 * ARC_HZ);
  let top = 1e-3; for (let f = 0; f < n; f++) top = Math.max(top, sw[f]);
  for (let c = 0; c < cuts.length - 1; c++) {
    const a = cuts[c], b = cuts[c + 1], len = Math.max(0.3, b - a);
    let peak = a + len * 0.6, best = -1;
    for (const e of beats) if (e.t >= a && e.t <= b) { const u = (e.t - a) / len, sc = e.v * (1 - 0.5 * Math.abs(u - 0.62)) + (u < 0.15 ? -0.3 : 0); if (sc > best) { best = sc; peak = e.t; } }
    peak = Math.min(Math.max(peak, a + Math.min(0.5, len * 0.4)), Math.max(a + len * 0.4, b - 0.25));
    const depth = Math.min(1, len / 2.5) * T.arcDepth;
    const f0 = c === 0 ? 0 : Math.floor(a * ARC_HZ), f1 = c === cuts.length - 2 ? n : Math.floor(b * ARC_HZ);
    for (let f = f0; f < f1; f++) {
      const t = f / ARC_HZ;
      const up = t < peak ? sstep(a - 0.1, peak, t) : 1 - 0.75 * sstep(peak, Math.max(b + 0.3, peak + 0.8), t);
      const hit = t < a + 0.25 ? 0.6 + 0.4 * sstep(a - 0.2, a + 0.25, t) : 1 - 0.8 * sstep(a + 0.25, Math.max(b, a + 1.5), t);
      let acc = 0; for (const e of beats) { const d = t - e.t; if (d > -0.4 && d < 0.9) acc = Math.max(acc, e.v * (d < 0 ? sstep(-0.4, 0, d) : 1 - sstep(0, 0.9, d))); }
      const local = (sw[f] / top - 0.6) * 0.25 + acc * 0.15;
      late[f] = 1 + depth * (up * 0.5 - 0.33) + local * 0.7 * T.arcDepth;
      early[f] = 1 + depth * (hit * 0.5 - 0.32) + local * 0.6 * T.arcDepth;
    }
  }
  blur(late, n, 1, 0, 0.12 * ARC_HZ); blur(early, n, 1, 0, 0.08 * ARC_HZ);
  return { late, early };
}
export function arcAt(cv, t, early = false) {
  const a = cv.arc && (early ? cv.arc.early : cv.arc.late); if (!a) return 1;
  const x = Math.min(a.length - 1.001, Math.max(0, t * ARC_HZ)), i = Math.floor(x); return a[i] + (a[i + 1] - a[i]) * (x - i);
}

export const makeFrame = () => new Float32Array(FRAME);

export function sampleCurves(cv, t, out) {
  const x = (t + PAD) * cv.hz;
  if (x <= 0 || x >= cv.n - 1) { out.fill(0); return out; }
  const i = Math.floor(x), u = x - i, a = i * FRAME, b = a + FRAME, d = cv.data, m = cv.visemes ? FRAME : NA;
  for (let c = 0; c < m; c++) out[c] = d[a + c] + (d[b + c] - d[a + c]) * u;
  // keep closures whole between samples
  const c0 = d[a + A.close], c1 = d[b + A.close];
  if ((c0 === 1 && (u < 0.5 || cv.hz < 80)) || (c1 === 1 && (u >= 0.5 || cv.hz < 80))) { out[A.close] = 1; if (cv.visemes) { out.fill(0, NA); out[NA + VI.PP] = 1; } }
  return out;
}

// Time of a full closure inside (a, b], if the end of that span is not itself closed.
export function closureBetween(cv, a, b) {
  const i0 = Math.max(0, Math.floor((a + PAD) * cv.hz)), i1 = Math.min(cv.n - 1, Math.floor((b + PAD) * cv.hz));
  if (i1 <= i0 || cv.data[i1 * FRAME + A.close] >= 0.99 || cv.data[i0 * FRAME + A.close] >= 0.99) return null;
  for (let i = i0 + 1; i < i1; i++) if (cv.data[i * FRAME + A.close] >= 0.99) return i / cv.hz - PAD;
  return null;
}

export function phoneAt(tr, t) { const i = segAt(tr, t); return i < 0 || t > tr.t1[i] || t < 0 ? 'sil' : PHONES[tr.cls[i]] || 'sil'; }

/**
 * Articulators -> ARKit weights, added into `w` (an object of channel weights).
 * style: { jaw, lips } multipliers from the current expression and the performer.
 */
export function toShapes(fr, w, jawK = 1, lipK = 1, roundK = 1, smileK = 1) {
  const close = fr[A.close], bite = fr[A.bite], open = 1 - close;
  // rounding is protected: neither a quiet style nor an expression takes it below its floor
  const round = Math.min(1.1, Math.max(fr[A.round] * lipK * roundK, fr[A.round] * T.roundKeep)), spread = Math.min(1.1, fr[A.spread] * lipK);
  let jaw = softLimit(fr[A.jaw] * jawK * T.jawGain, T.jawKnee, T.jawMax);
  jaw *= 1 - 0.15 * bite;
  // rounding is mostly a pucker, which draws the corners in; a funnel joins as the jaw drops and opens the lips itself
  const fun = sstep(0.08, 0.26, jaw);
  jaw *= 1 - T.roundJaw * Math.min(1, round);
  // on a closure the jaw comes up and the lips seal
  const held = jaw * (1 - close);
  const up = fr[A.upper] * lipK * open, low = fr[A.lower] * lipK * open * (1 - bite);
  const add = (k, v) => { if (v > 0.0005) w[k] = (w[k] || 0) + v; };
  const both = (k, v) => { add(k + 'L', v); add(k + 'R', v); };
  add('jawOpen', held);
  add('mouthClose', held * close);
  const rr = Math.min(1, round * T.roundGain);
  add('mouthFunnel', rr * (0.2 + 0.25 * fun) * open * (1 - bite));
  add('mouthPucker', rr * (1.0 - 0.22 * fun) * (1 - 0.7 * close) * (1 - 0.6 * bite));
  add('lipTighten', rr * T.roundTighten * open * (1 - bite));
  both('mouthStretch', spread * 0.6 * (1 - 0.5 * close));
  both('mouthSmile', spread * 0.25 * smileK * (1 - 0.5 * close));
  both('mouthDimple', spread * 0.12);
  both('mouthUpperUp', up);
  both('mouthLowerDown', low);
  both('mouthPress', close * 0.6);
  add('mouthRollLower', close * 0.15 + bite * 0.75);
  add('mouthRollUpper', close * 0.12);
  add('mouthShrugLower', close * 0.12 + bite * 0.25);
  add('tongueUp', fr[A.tongue] * open);
  add('tongueOut', fr[A.tongueOut] * open);
  return held;
}

// Fills viseme weights from articulators, for live input that has no segments.
export function deriveVisemes(fr) {
  fr.fill(0, NA);
  const act = fr[A.act], r = Math.min(1, fr[A.round]), s = Math.min(1, fr[A.spread] * 1.3), j = Math.min(1, fr[A.jaw] / 0.4), rest = Math.max(0, 1 - r - s);
  fr[NA + VI.O] = r * j * act; fr[NA + VI.U] = r * (1 - j) * act; fr[NA + VI.E] = s * (1 - r) * j * act; fr[NA + VI.I] = s * (1 - r) * (1 - j) * act;
  fr[NA + VI.aa] = rest * j * act; fr[NA + VI.DD] = rest * (1 - j) * 0.7 * act;
  return fr;
}

export function toVisemes(fr, w, k = 1) {
  let jaw = 0;
  for (let v = 1; v < NV; v++) {
    const name = VISEMES[v]; let x = fr[NA + v]; if (x < 0.002) continue;
    if (name !== 'PP' && name !== 'FF') x = Math.min(1.15, x * k * T.visemeGain);
    w[name] = (w[name] || 0) + x; jaw += x * (VISEME_JAW[name] || 0);
  }
  return jaw;
}
