// Tracks made in the browser when a line has none: from text, from decoded audio, or live from an analyser.
import { makeTrack, PHONE, DELIVERY, isVowel } from './track.js';
import { A, makeFrame, phoneInfo } from './speech.js';
import { rng, clamp, damp } from '../core/util.js';

// ------------------------------------------------------------------ text
const COMMON = { the: 'DH AX', a: 'AX', i: 'AA IH', you: 'Y UW', to: 'T UW', of: 'AH V', and: 'AE N D', is: 'IH Z', was: 'W AH Z', are: 'AA R', one: 'W AH N', two: 'T UW',
  what: 'W AH T', who: 'HH UW', do: 'D UW', no: 'N AO UH', go: 'G AO UH', so: 'S AO UH', oh: 'AO UH', me: 'M IY', we: 'W IY', he: 'HH IY', she: 'SH IY', be: 'B IY', my: 'M AA IH',
  have: 'HH AE V', said: 'S EH D', know: 'N AO UH', now: 'N AA UH', how: 'HH AA UH', there: 'DH EH R', where: 'W EH R', were: 'W ER', they: 'DH EH IY', come: 'K AH M', some: 'S AH M',
  could: 'K UH D', would: 'W UH D', should: 'SH UH D', your: 'Y AO R', our: 'AA UH R', eye: 'AA IH', people: 'P IY P AX L', been: 'B IH N', does: 'D AH Z', done: 'D AH N',
  "don't": 'D AO UH N T', "i'm": 'AA IH M', "can't": 'K AE N T', "won't": 'W AO UH N T', yes: 'Y EH S', okay: 'AO UH K EH IY', hello: 'HH AX L AO UH', why: 'W AA IH', by: 'B AA IH' };
const RULES = [['tion', 'SH AX N'], ['ough', 'AO'], ['igh', 'AA IH'], ['tch', 'CH'], ['ch', 'CH'], ['sh', 'SH'], ['th', 'TH'], ['ph', 'F'], ['wh', 'W'], ['ck', 'K'], ['ng', 'NG'], ['qu', 'K W'],
  ['ee', 'IY'], ['ea', 'IY'], ['ie', 'IY'], ['oo', 'UW'], ['ou', 'AA UH'], ['ow', 'AO UH'], ['oa', 'AO UH'], ['ai', 'EH IY'], ['ay', 'EH IY'], ['oi', 'AO IH'], ['oy', 'AO IH'], ['au', 'AO'], ['aw', 'AO'], ['ew', 'UW'],
  ['er', 'ER'], ['ir', 'ER'], ['ur', 'ER'], ['ar', 'AA R'], ['or', 'AO R']];
const ONE = { a: 'AE', e: 'EH', i: 'IH', o: 'AA', u: 'AH', y: 'IH', b: 'B', c: 'K', d: 'D', f: 'F', g: 'G', h: 'HH', j: 'JH', k: 'K', l: 'L', m: 'M', n: 'N', p: 'P', q: 'K', r: 'R', s: 'S', t: 'T', v: 'V', w: 'W', x: 'K S', z: 'Z' };
const LONG = { a: 'EH IY', e: 'IY', i: 'AA IH', o: 'AO UH', u: 'UW', y: 'AA IH' };
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const FUNC = new Set('a an the of to in on at by for with and or but is am are was be it i you he she we they my your his her me him us them that this as'.split(' '));

export function pronounce(word) {
  let w = word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (COMMON[w]) return COMMON[w].split(' ');
  w = w.replace(/[^a-z]/g, ''); if (!w) return ['T', 'AH'];
  if (/^(kn|wr)/.test(w)) w = w.slice(1);
  const out = [], magic = w.match(/[aeiou][^aeiouwxy]e$/);
  for (let i = 0; i < w.length;) {
    const c = w[i], r = w.slice(i);
    if (i > 0 && c === w[i - 1] && !'eo'.includes(c)) { i++; continue; }
    if (r === 'e' && out.some(p => isVowel(PHONE[p]))) break;
    if (r === 'y' && i > 0) { out.push(...(out.some(p => isVowel(PHONE[p])) ? ['IY'] : ['AA', 'IH'])); break; }
    const rule = RULES.find(([k]) => r.startsWith(k));
    if (rule && !(/r$/.test(rule[0]) && /[aeiou]/.test(r[2] || ''))) { out.push(...rule[1].split(' ')); i += rule[0].length; continue; }
    if (magic && i === magic.index) out.push(...LONG[c].split(' '));
    else if (c === 'c' && /[eiy]/.test(r[1] || '')) out.push('S');
    else if (c === 'y' && /[aeiou]/.test(r[1] || '')) out.push('Y');
    else if (ONE[c]) out.push(...ONE[c].split(' '));
    i++;
  }
  return out;
}

export function fromText(text, { dur, id = '', expr = 'neutral', k = 0, flags = 0, rate = 1, arousal = 0.45, valence = 0 } = {}) {
  const src = String(text || '').replace(/\[[^\]]*\]|\{[^}]*\}|<[^>]*>/g, ' ').replace(/’/g, "'").replace(/\d/g, d => ' ' + DIGITS[d] + ' ');
  const toks = src.match(/[\p{L}']+|[.,;:!?…—]+/gu) || [];
  const r = rng(src), segs = [], events = []; let t = 0.06, ph = t, lastBeat = -1, first = null;
  const end = (q, hard) => {
    if (t <= ph) return;
    events.push({ t: ph, kind: 'phrase', v: clamp((t - ph) / 4) }, { t, kind: 'end', v: hard ? 1 : 0.5 });
    if (q) events.push({ t: Math.max(ph, t - 0.5), kind: 'question', v: /^(wh|how)/.test(first || '') ? 0.4 : 1 });
    if (first === 'no' || first === 'never') events.push({ t: ph, kind: 'shake', v: 0.6 }); else if (first === 'yes' || first === 'yeah') events.push({ t: ph, kind: 'nod', v: 0.6 });
  };
  for (const tok of toks) {
    if (/^[.,;:!?…—]/.test(tok)) { const hard = /[.!?…]/.test(tok); end(tok.includes('?'), hard); t += (hard ? 0.36 : 0.18) / rate; ph = t; first = null; continue; }
    const w = tok.toLowerCase(), fn = FUNC.has(w); first ??= w; let stressed = false, lead = true;
    for (const c of pronounce(w)) {
      const v = isVowel(PHONE[c]), st = v && !stressed && !fn && c !== 'AX'; if (st) stressed = true;
      const d = (v ? (st ? 0.12 : 0.075) : 0.062) / rate * (0.9 + 0.2 * r());
      let stress = st ? 1 : 0;
      if (st && t - lastBeat > 0.9 && (w.length > 3 || r() < 0.4)) { stress = 2; lastBeat = t; events.push({ t: t + 0.04, kind: 'beat', v: 0.5 + 0.3 * r() }); }
      segs.push({ c, t0: t, t1: t + d, amp: v ? (st ? 0.8 : 0.55) : 0.45, stress, word: lead }); lead = false; t += d;
    }
  }
  end(false, true); t += 0.1;
  if (dur > 0) { const s = dur / t; for (const g of segs) { g.t0 *= s; g.t1 *= s; } for (const e of events) e.t *= s; t = dur; }
  events.sort((a, b) => a.t - b.t);
  return makeTrack({ id, dur: t, expr, k, arousal, valence, flags: flags | DELIVERY.fallback, conf: 0, segs, events });
}

// ------------------------------------------------------------------ audio analysis
// Band energies per 10 ms from a small FFT.
function fftMag(re, n) {
  const im = new Float32Array(n);
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
        im[q] = im[p] - xi; re[q] = re[p] - xr; im[p] += xi; re[p] += xr; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
  const m = new Float32Array(n / 2); for (let i = 0; i < n / 2; i++) m[i] = re[i] * re[i] + im[i] * im[i]; return m;
}
const BANDS = [[100, 400], [400, 1100], [1500, 3200], [3500, 7500]];
const dB = x => 10 * Math.log10(x + 1e-12);
function bands(mag, binHz, out) {
  for (let b = 0; b < 4; b++) { let s = 0; const i0 = Math.max(1, Math.floor(BANDS[b][0] / binHz)), i1 = Math.min(mag.length, Math.ceil(BANDS[b][1] / binHz)); for (let i = i0; i < i1; i++) s += mag[i]; out[b] = dB(s); }
  return out;
}
const vowelFor = (o, f) => o > 3 ? (f > -3 ? 'AA' : 'AO') : f > 4 ? (o < -3 ? 'IY' : 'EH') : f < -5 ? (o < -2 ? 'UW' : 'AO') : o > -2 ? 'AH' : 'AX';

function pcmOf(a) {
  if (a.getChannelData) return { pcm: a.getChannelData(0), sr: a.sampleRate };
  return { pcm: a.pcm || a.data || a, sr: a.sampleRate || a.sr || 16000 };
}

/** Track from decoded audio: an AudioBuffer or { pcm: Float32Array, sampleRate }. With `text`, its sounds are laid over the voiced parts. */
export function fromAudio(audio, o = {}) {
  const { pcm, sr } = pcmOf(audio), dur = pcm.length / sr, n = Math.max(1, Math.floor(dur * 100));
  const N = sr > 30000 ? 1024 : 512, win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const B = new Float32Array(n * 4), E = new Float32Array(n), buf = new Float32Array(N), tmp = [0, 0, 0, 0];
  for (let f = 0; f < n; f++) {
    const s0 = Math.floor(f * sr / 100) - N / 2;
    for (let i = 0; i < N; i++) buf[i] = (pcm[s0 + i] || 0) * win[i];
    bands(fftMag(buf, N), sr / N, tmp); B.set(tmp, f * 4); E[f] = dB(10 ** (tmp[1] / 10) + 10 ** (tmp[2] / 10));
  }
  const sorted = Float32Array.from(E).sort(), top = sorted[Math.floor(n * 0.95)], his = []; for (let f = 0; f < n; f++) his.push(B[f * 4 + 3]);
  const htop = his.sort((a, b) => a - b)[Math.floor(n * 0.97)];
  const L = new Float32Array(n); for (let f = 0; f < n; f++) L[f] = clamp((E[f] - (top - 26)) / 26);
  const S = new Float32Array(n); for (let f = 0; f < n; f++) { let s = 0, c = 0; for (let j = -3; j <= 3; j++) if (L[f + j] !== undefined) { s += L[f + j]; c++; } S[f] = s / c; }
  let ro = 0, rf = 0, rc = 0; for (let f = 0; f < n; f++) if (L[f] > 0.5) { ro += B[f * 4 + 1] - B[f * 4]; rf += B[f * 4 + 2] - B[f * 4]; rc++; }
  ro /= rc || 1; rf /= rc || 1;
  const loud = (a, b) => { let m = 0; for (let f = Math.max(0, Math.floor(a * 100)); f < Math.min(n, Math.ceil(b * 100)); f++) m = Math.max(m, S[f]); return m; };

  if (o.text) {
    const lay = fromText(o.text, o), cum = new Float32Array(n + 1);
    for (let f = 0; f < n; f++) cum[f + 1] = cum[f] + (S[f] > 0.12 ? 1 : 0);
    if (cum[n] > 10 && lay.n) {
      let tot = 0; for (let i = 0; i < lay.n; i++) tot += lay.t1[i] - lay.t0[i];
      const at = u => { const want = u * cum[n]; let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < want) lo = m + 1; else hi = m; } return lo / 100; };
      const segs = [], map = []; let c = 0;
      for (let i = 0; i < lay.n; i++) { const d = lay.t1[i] - lay.t0[i], t0 = at((c + 1e-4) / tot), t1 = Math.max(t0 + 0.02, at((c + d) / tot)); map.push([lay.t0[i], t0]); c += d;
        segs.push({ c: lay.cls[i], t0, t1: Math.min(t1, t0 + d * 3), amp: loud(t0, t1), stress: lay.stress[i], word: lay.word[i] }); }
      for (let i = 1; i < segs.length; i++) { const g = segs[i].t0 - segs[i - 1].t1; if (g < 0.12) segs[i - 1].t1 = segs[i].t0; }
      const remap = t => { let j = 0; while (j < map.length - 1 && map[j + 1][0] <= t) j++; return map[j][1] + Math.min(0.3, Math.max(0, t - map[j][0])); };
      return makeTrack({ ...lay, dur, segs, events: lay.events.map(e => ({ ...e, t: Math.min(dur, remap(e.t)) })) });
    }
  }
  const segs = [], events = []; let lastBeat = -1, k = 0;
  for (let f = 0; f < n;) {
    if (S[f] < 0.12) { f++; continue; }
    let g = f; while (g < n && (S[g] >= 0.12 || S.subarray(g, g + 8).some(v => v >= 0.15))) g++;
    if (g - f >= 6) {
      const pk = [];
      for (let i = f + 1; i < g - 1; i++) if (S[i] >= S[i - 1] && S[i] > S[i + 1] && S[i] > 0.3) { if (pk.length && i - pk.at(-1) < 10) { if (S[i] > S[pk.at(-1)]) pk[pk.length - 1] = i; } else pk.push(i); }
      if (!pk.length) pk.push((f + g) >> 1);
      const cut = [f]; for (let i = 1; i < pk.length; i++) { let m = pk[i - 1]; for (let j = m; j < pk[i]; j++) if (S[j] < S[m]) m = j; cut.push(m); } cut.push(g);
      pk.forEach((p, i) => {
        const c0 = cut[i], c1 = cut[i + 1]; let v0 = Math.max(c0, p - 7); const v1 = Math.min(c1, p + 10);
        if (v0 - c0 >= 3) { const q = (c0 + v0) >> 1, sib = B[q * 4 + 3] > B[q * 4 + 1] && B[q * 4 + 3] > htop - 20; segs.push({ c: sib ? 'S' : (i > 0 && S[c0] < S[p] - 0.5 && k % 3 === 1) ? 'B' : 'D', t0: c0 / 100, t1: v0 / 100, amp: 0.4 }); } else v0 = c0;
        let stress = 1; if (S[p] > 0.75 && p / 100 - lastBeat > 0.8) { stress = 2; lastBeat = p / 100; events.push({ t: p / 100, kind: 'beat', v: S[p] * 0.8 }); }
        segs.push({ c: vowelFor(B[p * 4 + 1] - B[p * 4] - ro, B[p * 4 + 2] - B[p * 4] - rf), t0: v0 / 100, t1: (c1 - v1 > 5 ? v1 : c1) / 100, amp: S[p], stress, word: 1 }); k++;
      });
      events.push({ t: f / 100, kind: 'phrase', v: clamp((g - f) / 400) }, { t: g / 100, kind: 'end', v: 0.6 });
    }
    f = g;
  }
  events.sort((a, b) => a.t - b.t);
  return makeTrack({ ...o, dur, flags: (o.flags || 0) | DELIVERY.fallback, conf: 0, segs, events });
}

// ------------------------------------------------------------------ live input
/** Wraps an AnalyserNode, any AudioNode, or a function returning a level 0..1 or { level, spectrum }. */
export function liveInput(src) {
  if (src?.live) return src;
  let read;
  if (typeof src === 'function') read = src;
  else if (src && (src.getFloatFrequencyData || src.connect)) {
    let an = src; if (!an.getFloatFrequencyData) { an = src.context.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0.3; src.connect(an); }
    const fb = new Float32Array(an.frequencyBinCount), mag = new Float32Array(fb.length), bin = an.context.sampleRate / an.fftSize;
    read = () => { an.getFloatFrequencyData(fb); for (let i = 0; i < fb.length; i++) mag[i] = fb[i] > -160 ? 10 ** (fb[i] / 10) : 0; return { mag, binHz: bin }; };
  } else read = () => 0;
  return new Live(read);
}

class Live {
  constructor(read) { this.live = true; this.read = read; this.fr = makeFrame(); this.peak = -30; this.ro = -4; this.rf = -14; this.b = [0, 0, 0, 0]; this.t = 0; this.slow = 0; this.sinceBeat = 1; this.beat = 0; this.r = rng(7); this.cyc = 0; this.shape = [0, 0.2]; this.hold = 0; }
  update(dt) {
    const v = this.read(), fr = this.fr; let lvl = 0, round = 0, spread = 0.15, sib = 0, open = 0.6;
    this.t += dt; this.sinceBeat += dt; this.beat = 0;
    let mag = v?.mag, bin = v?.binHz;
    if (!mag && v?.spectrum) { mag = v.spectrum; bin = v.binHz || (v.sampleRate || 48000) / 2 / mag.length; if (mag instanceof Uint8Array) mag = Float32Array.from(mag, x => 10 ** ((x / 255 * 70 - 100) / 10)); }
    if (mag) {
      const b = bands(mag, bin, this.b), e = dB(10 ** (b[1] / 10) + 10 ** (b[2] / 10));
      this.peak = Math.max(e, this.peak - 3 * dt, -70);
      lvl = e < -75 ? 0 : clamp((e - (this.peak - 28)) / 28);
      sib = clamp((b[3] - b[1] + 3) / 10) * (b[3] > this.peak - 30 ? 1 : 0);
      if (lvl > 0.3) { const o = b[1] - b[0], f = b[2] - b[0]; this.ro = damp(this.ro, o, 0.5, dt); this.rf = damp(this.rf, f, 0.5, dt);
        open = clamp(0.55 + (o - this.ro) / 14); spread = clamp(0.15 + (f - this.rf) / 14); round = clamp((this.rf - f - 1) / 10); }
    } else {
      lvl = clamp(+(typeof v === 'number' ? v : v?.level) || 0);
      // level only: vary the shape at syllable rate
      this.cyc -= dt; if (this.cyc <= 0 && lvl > 0.1) { this.cyc = 0.12 + this.r() * 0.12; const p = phoneInfo(PHONE[['AA', 'EH', 'IY', 'AO', 'AH', 'UW', 'AE'][Math.floor(this.r() * 7)]]).v; this.shape = [p[1], p[2], 0.5 + p[0] * 1.8]; }
      [round, spread, open = 0.7] = this.shape;
    }
    const on = lvl > 0.08 || sib > 0.3; this.hold = on ? 0.25 : this.hold - dt;
    const go = (c, x, up = 30, dn = 18) => { fr[c] = damp(fr[c], x, x > fr[c] ? up : dn, dt); };
    go(A.act, this.hold > 0 ? 1 : 0, 20, 8);
    go(A.jaw, (0.06 + 0.3 * open) * lvl * (1 - 0.7 * sib) + (this.hold > 0 ? 0.03 : 0));
    if (lvl > 0.2) { go(A.round, round * 0.8, 14, 12); go(A.spread, spread * 0.6, 14, 12); } else if (this.hold <= 0) { go(A.round, 0, 8, 8); go(A.spread, 0, 8, 8); }
    go(A.upper, 0.3 * Math.max(lvl, sib)); go(A.lower, 0.28 * Math.max(lvl, sib)); go(A.loud, lvl, 15, 8);
    if (lvl - this.slow > 0.35 && this.sinceBeat > 0.7) { this.beat = lvl; this.sinceBeat = 0; }
    this.slow = damp(this.slow, lvl, 3, dt);
    return fr;
  }
}

export const isBuffer = a => !!a && (typeof a.getChannelData === 'function' || !!a.pcm);
