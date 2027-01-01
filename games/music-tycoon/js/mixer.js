// Renders a composed score to stereo PCM, either as one mix or as three stems.
import * as S from './synth.js';
import { compose } from './compose.js';

const DRUM_MIX = { kick: [1, 0], kickSoft: [0.9, 0], kick808: [0.85, 0], kick909: [1, 0], kickHard: [0.85, 0], snare: [0.75, 0.05], snareTight: [0.6, 0.05], snareBig: [0.75, 0], snareGated: [0.7, 0], snare808: [0.6, 0],
  clap: [0.6, -0.05], snap: [0.5, 0.2], rim: [0.5, 0.1], hat: [0.55, 0.3], hatOpen: [0.42, 0.3], hatLoose: [0.45, 0.3], ride: [0.16, -0.35], crash: [0.42, -0.3], tomLo: [0.7, 0.35], tomMid: [0.65, 0], tomHi: [0.6, -0.35],
  shaker: [0.4, -0.4], tamb: [0.42, 0.45], cowbell: [0.3, -0.2], conga: [0.5, 0.5], congaLo: [0.5, -0.5], brush: [0.5, 0.1], stomp: [0.9, 0], scratch: [0.4, -0.2] };
// Target loudness of each part in dB relative to the lead. Every rendered part is
// measured and levelled to its target, so any combination of instruments balances.
const LEVEL = { lead: -1, lead2: -1, drums: -2.5, bass: -5, chords: -5.5, chords2: -5, double: -10, second: -9, pad: -10.5, horns: -7.5, color: -12.5, harm: -7.5, fuzz: -11 };
const REF = { lead: 1.08, lead2: 1.05, drums: 1.05, bass: 1, chords: 0.8, chords2: 0.75, double: 0.6, second: 0.62, pad: 0.55, horns: 0.6, color: 0.42, harm: 0.5, fuzz: 0.4 };
const GENRE_TRIM = { metal: { chords: 3, chords2: 3, double: 3, drums: 1 }, punk: { chords: 3, double: 3, drums: 1 }, rock: { chords: 1.5, double: 2 }, hiphop: { drums: 2, bass: 1.5 }, house: { drums: 2.5, bass: 1, chords: 1 },
  disco: { drums: 1.5, bass: 1.5 }, funk: { drums: 1.5, bass: 2.5 }, reggae: { bass: 2.5 }, jazz: { drums: -5, bass: 1 }, folk: { drums: -5, chords: 1 }, country: { drums: -2 } };

// Gated, roughly K-weighted loudness in dB.
export function loudness(x, y = x) {
  const w = Math.floor(S.SR * 0.3), k = 1 - Math.exp(-2 * Math.PI * 120 / S.SR), blocks = [];
  let lx = 0, ly = 0;
  for (let i = 0; i + w <= x.length; i += w) {
    let e = 0;
    for (let j = i; j < i + w; j++) { lx += (x[j] - lx) * k; ly += (y[j] - ly) * k; const a = x[j] - lx * 0.7, b = y[j] - ly * 0.7; e += a * a + b * b; }
    blocks.push(e / w);
  }
  const top = Math.max(1e-12, ...blocks), act = blocks.filter(v => v > top * 0.03);
  return 10 * Math.log10(act.reduce((a, b) => a + b, 0) / Math.max(1, act.length) + 1e-12);
}
function levelFor(t, gid, measured) {
  const want = -14 + (LEVEL[t.name] ?? -10) + (GENRE_TRIM[gid]?.[t.name] ?? 0) + 20 * Math.log10(t.gain / (REF[t.name] ?? t.gain));
  return Math.min(30, 10 ** ((want - measured) / 20));
}

function reverb(inp, size, damp) {
  const sr = S.SR, n = inp.length, sc = sr / 44100;
  const out = [new Float32Array(n), new Float32Array(n)];
  const combs = [1116, 1188, 1277, 1356, 1422, 1491], aps = [556, 441, 341];
  for (let ch = 0; ch < 2; ch++) {
    const o = out[ch];
    for (const c of combs) {
      const len = Math.floor((c + ch * 23) * sc * 1.3), b = new Float32Array(len); let i = 0, f = 0;
      for (let k = 0; k < n; k++) { const y = b[i]; f = y * (1 - damp) + f * damp; b[i] = inp[k] + f * size; o[k] += y; if (++i >= len) i = 0; }
    }
    for (const a of aps) {
      const len = Math.floor((a + ch * 23) * sc), b = new Float32Array(len); let i = 0;
      for (let k = 0; k < n; k++) { const y = b[i], x = o[k]; b[i] = x + y * 0.5; o[k] = y - x; if (++i >= len) i = 0; }
    }
  }
  return out;
}

function renderTrack(t, n, score) {
  const sr = S.SR;
  if (t.lead) return S.leadLine(t.inst, t.notes, n / sr, score.tonic + 3);
  const out = new Float32Array(n), def = S.INSTRUMENTS[t.inst];
  const rel = Math.floor(def.rel * sr);
  const detune = score.mix.slop > 0.3 ? 1 + score.mix.slop * 0.012 * (t.name.length % 2 ? 1 : -1) : 1;
  for (const no of t.notes) {
    const smp = S.sample(t.inst, no.m), o = Math.floor(no.t * sr), hold = Math.floor(no.d * sr);
    const len = Math.min(Math.floor(smp.length / detune) - 1, hold + rel, n - o), g = no.v * no.v * 1.2;
    if (detune === 1) {
      const a = Math.min(len, hold);
      for (let i = 0; i < a; i++) out[o + i] += smp[i] * g;
      for (let i = a; i < len; i++) { const e = 1 - (i - hold) / rel; out[o + i] += smp[i] * g * e * e; }
    } else for (let i = 0; i < len; i++) { const e = i < hold ? 1 : (1 - (i - hold) / rel) ** 2; out[o + i] += smp[(i * detune) | 0] * g * e; }
  }
  return out;
}

export function renderScore(score, { stems = false, loop = true, sr, solo, raw } = {}) {
  if (sr) S.setRate(sr);
  const R = S.SR, mx = score.mix;
  const body = Math.floor(score.dur * R), tail = Math.floor(2.2 * R), n = body + tail;
  const groups = stems ? 3 : 1;
  const bus = Array.from({ length: groups }, () => ({ L: new Float32Array(n), R: new Float32Array(n), rev: new Float32Array(n), del: new Float32Array(n) }));

  // Sidechain envelope from the kick.
  let duck = null;
  if (mx.pump) {
    duck = new Float32Array(n).fill(1);
    const dr = score.tracks.find(t => t.name === 'drums');
    const len = Math.floor(0.32 * R);
    for (const k of dr?.notes ?? []) if (k.m.startsWith('kick')) { const o = Math.floor(k.t * R); for (let i = 0; i < len && o + i < n; i++) { const u = i / len; duck[o + i] = Math.min(duck[o + i], 1 - mx.pump * (1 - u) ** 2); } }
  }

  for (const t of score.tracks) {
    if (solo && !solo.includes(t.name)) continue;
    const B = bus[stems ? t.stem : 0];
    if (t.inst === 'kit') {
      const D = { L: new Float32Array(n), R: new Float32Array(n), rev: new Float32Array(n) };
      for (const no of t.notes) {
        const [g0, pan] = DRUM_MIX[no.m] ?? [0.5, 0], smp = S.sample(no.m), o = Math.floor(no.t * R);
        const g = g0 * no.v * 0.62, p = pan * mx.width, gl = g * Math.cos((p + 1) * Math.PI / 4) * 1.41, gr = g * Math.sin((p + 1) * Math.PI / 4) * 1.41;
        let len = Math.min(smp.length, n - o);
        if (no.m === 'hatOpen') len = Math.min(len, Math.floor(score.stepSec * 2 * R));
        const send = no.m.startsWith('snare') || no.m === 'clap' ? 0.25 + mx.reverb * 0.3 : no.m.startsWith('tom') ? 0.2 : 0.03;
        for (let i = 0; i < len; i++) { const v = smp[i]; D.L[o + i] += v * gl; D.R[o + i] += v * gr; D.rev[o + i] += v * g * send; }
      }
      const k = levelFor(t, mx.gid, loudness(D.L, D.R));
      // Round off drum transients so they don't pump the master limiter.
      for (let i = 0; i < n; i++) { B.L[i] += Math.tanh(D.L[i] * k * 1.6) / 1.6; B.R[i] += Math.tanh(D.R[i] * k * 1.6) / 1.6; B.rev[i] += D.rev[i] * k; }
      continue;
    }
    const x = renderTrack(t, n, score);
    if (t.name !== 'bass') S.filt(x, 'hp', t.lead ? 140 : 160, 0.7);
    else S.filt(x, 'hp', 32, 0.7);
    if (t.lead) { S.filt(x, 'peak', 2800, 0.8, 2.5); S.filt(x, 'peak', 600, 1, -2); }
    if (!t.lead && t.name !== 'bass') S.filt(x, 'peak', 2500, 0.9, -2.5); // room for the lead
    const g = levelFor(t, mx.gid, loudness(x));
    const p = Math.max(-1, Math.min(1, t.pan * mx.width));
    const gl = g * Math.cos((p + 1) * Math.PI / 4) * 1.41, gr = g * Math.sin((p + 1) * Math.PI / 4) * 1.41;
    const rs = g * t.rev * (0.6 + mx.reverb), ds = g * t.del * mx.echo;
    const useDuck = duck && !t.lead;
    const haas = !t.lead && t.name !== 'bass' && mx.width >= 1 && (t.wide || t.name !== 'double') ? Math.floor((t.wide ? 0.017 : 0.009) * R) : 0;
    for (let i = 0; i < n; i++) {
      let v = x[i]; if (useDuck) v *= duck[i];
      B.L[i] += v * gl;
      B.R[i] += (haas && i >= haas ? x[i - haas] * (useDuck ? duck[i] : 1) : v) * gr;
      B.rev[i] += v * rs; if (ds) B.del[i] += v * ds;
    }
  }

  const dl = Math.floor(score.stepSec * 3 * R);
  for (const B of bus) {
    // ping-pong echo
    const fbL = new Float32Array(n), fbR = new Float32Array(n); let lp = 0, lp2 = 0;
    for (let i = dl; i < n; i++) {
      lp += ((B.del[i - dl] + fbR[i - dl] * 0.4) - lp) * 0.35; fbL[i] = lp;
      lp2 += (fbL[i - dl] * 0.8 - lp2) * 0.5; fbR[i] = lp2;
      B.L[i] += lp * 0.8; B.R[i] += lp2 * 0.8; B.rev[i] += lp * 0.2;
    }
    S.filt(B.rev, 'hp', 250, 0.7);
    const [rl, rr] = reverb(B.rev, 0.8 + Math.min(0.1, mx.reverb * 0.1), 0.35);
    for (let i = 0; i < n; i++) { B.L[i] += rl[i] * 0.11; B.R[i] += rr[i] * 0.11; }
  }

  if (raw) return { sr: R, stems: bus.map(B => [B.L, B.R]), length: n };
  if (mx.vinyl || mx.lofi) {
    const B = bus[stems ? 1 : 0], r = S.noiseGen(77); let h = 0;
    for (let i = 0; i < body; i++) { h += (r() - h) * 0.2; let v = h * 0.006; if (r() > 0.9996) v += r() * 0.12; B.L[i] += v; B.R[i] += v; }
  }

  // Shared mastering gain measured on the full sum.
  const sumL = new Float32Array(n), sumR = new Float32Array(n);
  for (const B of bus) {
    for (const ch of [B.L, B.R]) {
      S.filt(ch, 'hp', 35, 0.7);
      S.filt(ch, 'hs', 5000, 0.7, mx.era === 0 ? 0.5 : 3);
      if (mx.era >= 4) S.filt(ch, 'ls', 90, 0.7, 2);
      if (mx.lofi) S.filt(ch, 'lp', 9000, 0.7);
      if (mx.slop > 0.2) { S.filt(ch, 'lp', 9000 - mx.slop * 5500, 0.7); S.filt(ch, 'peak', 400, 1, 4 * mx.slop); }
      if (mx.loud) S.filt(ch, 'hs', 8000, 0.7, 2);
    }
    for (let i = 0; i < n; i++) { sumL[i] += B.L[i]; sumR[i] += B.R[i]; }
  }
  let e = 0; for (let i = 0; i < body; i++) e += sumL[i] * sumL[i] + sumR[i] * sumR[i];
  const rms = Math.sqrt(e / (2 * body)) || 1;
  const target = 0.16 + (mx.loud ? 0.03 : 0) + mx.era * 0.004;
  const pre = target / rms;
  // Gentle bus compression as a gain curve, applied equally to every stem.
  const curve = new Float32Array(n); let envv = 0;
  const att = 1 - Math.exp(-1 / (0.01 * R)), rels = 1 - Math.exp(-1 / (0.15 * R)), thr = 0.2;
  for (let i = 0; i < n; i++) {
    const lv = Math.max(Math.abs(sumL[i]), Math.abs(sumR[i])) * pre;
    envv += (lv - envv) * (lv > envv ? att : rels);
    curve[i] = pre * (envv > thr ? (thr + (envv - thr) / 3) / envv : 1) * 1.4;
  }
  const outLen = loop ? body : n;
  const res = bus.map(B => [B.L, B.R].map(ch => {
    const o = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) o[i] = ch[i] * curve[i];
    if (loop) for (let i = body; i < n; i++) o[(i - body) % body] += ch[i] * curve[i];
    else { const f = Math.floor(0.5 * R); for (let i = 0; i < f; i++) o[outLen - 1 - i] *= i / f; }
    return o;
  }));
  // Peak safety on the sum.
  const lim = new Float32Array(outLen).fill(1); let gcur = 1; const relL = 1 - Math.exp(-1 / (0.08 * R));
  const pk = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) { let l = 0, r = 0; for (const [L, Rr] of res) { l += L[i]; r += Rr[i]; } pk[i] = Math.max(Math.abs(l), Math.abs(r)); }
  const pre2 = 1 - 1 / (0.004 * R); // short look-ahead ramp
  for (let i = outLen - 1, hold = 0; i >= 0; i--) { hold = Math.max(pk[i], hold * pre2); pk[i] = hold; }
  for (let i = 0; i < outLen; i++) { const want = pk[i] > 0.95 ? 0.95 / pk[i] : 1; gcur = want < gcur ? want : gcur + (want - gcur) * relL; lim[i] = gcur; }
  for (const pair of res) for (const ch of pair) for (let i = 0; i < outLen; i++) ch[i] *= lim[i];
  return { sr: R, stems: res, length: outLen };
}

// Compact beat map for animating the band in time with the music.
export function beatMap(score) {
  const pick = (f, lim = 600) => { const out = []; for (const t of score.tracks) for (const n of t.notes) if (f(t, n)) out.push(Math.round(n.t * 1000)); return [...new Set(out)].sort((a, b) => a - b).slice(0, lim); };
  const ch = score.sections.find(s => s.sec === 'c');
  return { bpm: score.bpm, dur: score.dur, key: score.key, tonic: score.tonic, minor: score.scale[2] === 3, chorus: ch ? ch.bar * 16 * score.stepSec : 0,
    kick: pick((t, n) => t.inst === 'kit' && /kick|stomp/.test(n.m)), snare: pick((t, n) => t.inst === 'kit' && /snare|clap|rim/.test(n.m)),
    lead: pick(t => t.lead), comp: pick(t => t.name === 'chords' || t.name === 'chords2'), bass: pick(t => t.name === 'bass') };
}

export function renderSong(desc, opts = {}) {
  const score = compose(desc, opts);
  return { ...renderScore(score, opts), map: beatMap(score) };
}
