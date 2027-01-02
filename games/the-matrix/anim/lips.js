// Lip sync from timed phonemes. Every recorded line carries the sounds spoken in it (assets/anim/lips.mxl,
// built by tests/the-matrix/anim/lips); lines without a recording are sounded out from their spelling.
// The mouth at any moment is a blend of the sounds around it, each pulling with its own strength and reach,
// so lips round ahead of an "oo", ride through a "k" on the vowels beside it and always meet for "m", "b", "p".
import { clamp, smooth } from './math.js';
import { TUNE as T } from './tuning.js';

export const PHONES = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split(' ');
export const NV = 15, SIL = 255, SIGH = 200; // SIGH..SIGH+7: a breath, laugh or gasp outside the words, by loudness
export const isVowel = c => c < NV;
const CODE = Object.fromEntries(PHONES.map((p, i) => [p, i]));
export function textKey(s) { let h = 5381; s = String(s); for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h; }

// Shapes of the mouth, named as setMouth takes them, plus the jaw on its own.
export const SHAPES = ['A', 'E', 'I', 'O', 'U', 'M', 'F', 'L', 'S', 'C', 'jaw'];
export const NS = SHAPES.length;
const SI = Object.fromEntries(SHAPES.map((s, i) => [s, i]));
const M = SI.M, F = SI.F, U = SI.U, O = SI.O, JAW = SI.jaw;
// How far each shape opens the mouth, for figures that take a single viseme.
const OPEN = [1, 0.7, 0.55, 0.85, 0.5, 0, 0.2, 0.6, 0.35, 0.5, 1.6];

// recipe, pull, reach ahead (s), reach after (s)
const R = (mix, pull, pre = 0.06, post = 0.05) => { const w = new Float32Array(NS); for (const k in mix) w[SI[k]] = mix[k]; return { w, pull, pre, post }; };
const ROUND = (mix, pull = 1) => R(mix, pull, 0.13, 0.07);
const SHAPE = {
  AA: R({ A: 0.95, jaw: 0.22 }, 1.2), AE: R({ A: 0.7, E: 0.4, jaw: 0.1 }, 1.1), AH: R({ A: 0.6, E: 0.2, jaw: 0.08 }, 0.9), AH0: R({ E: 0.4, A: 0.3 }, 0.5),
  AO: ROUND({ O: 0.8, A: 0.3, jaw: 0.1 }, 1.2), EH: R({ E: 0.6, A: 0.4, jaw: 0.06 }, 1), ER: ROUND({ C: 0.55, O: 0.3, U: 0.15 }, 1),
  IH: R({ I: 0.5, E: 0.45, jaw: 0.04 }, 0.8), IY: R({ I: 0.9, E: 0.2, jaw: 0.06 }, 1), UH: ROUND({ U: 0.6, O: 0.35 }, 1), UW: ROUND({ U: 1 }, 1.3),
  // the two ends of each gliding vowel
  AW: R({ A: 0.9, jaw: 0.2 }, 1.2), AW2: ROUND({ U: 0.75, O: 0.3 }, 1), AY: R({ A: 0.9, jaw: 0.2 }, 1.2), AY2: R({ I: 0.7, E: 0.3 }, 0.9),
  EY: R({ E: 0.8, A: 0.2 }, 1), EY2: R({ I: 0.85, E: 0.15 }, 0.9), OW: ROUND({ O: 0.95, jaw: 0.08 }, 1.2), OW2: ROUND({ U: 0.8, O: 0.25 }, 1),
  OY: ROUND({ O: 0.95, jaw: 0.08 }, 1.2), OY2: R({ I: 0.7, E: 0.3 }, 0.9),
  // consonants made with the lips
  M: R({}, 0), B: R({}, 0), P: R({}, 0), F: R({}, 0), V: R({}, 0),
  W: ROUND({ U: 1 }, 1.5), R: ROUND({ C: 0.5, U: 0.4 }, 0.8),
  S: R({ S: 0.95 }, 0.9, 0.08, 0.06), Z: R({ S: 0.85 }, 0.8, 0.08, 0.06),
  SH: ROUND({ C: 1 }, 1.3), ZH: ROUND({ C: 0.9 }, 1.2), CH: ROUND({ C: 1 }, 1.3), JH: ROUND({ C: 0.9 }, 1.2),
  // consonants made with the tongue
  L: R({ L: 0.8 }, 0.6), TH: R({ L: 0.7, S: 0.3 }, 0.8), DH: R({ L: 0.5, S: 0.3 }, 0.5), Y: R({ I: 0.8 }, 0.4),
  T: R({ S: 0.5, L: 0.25 }, 0.35), D: R({ S: 0.45, L: 0.3 }, 0.35), N: R({ L: 0.45, E: 0.2 }, 0.3),
  K: R({ E: 0.4, L: 0.2 }, 0.3), G: R({ E: 0.4, L: 0.2 }, 0.3), NG: R({ E: 0.4 }, 0.25), HH: R({ E: 0.3, A: 0.2 }, 0.08),
  // lips at ease between phrases, and the breath before one
  rest: R({ E: 0.12, A: 0.08 }, 1, 0.12, 0.1), breath: R({ A: 0.22, E: 0.15 }, 1, 0.14, 0.08),
  sigh: R({ A: 0.55, E: 0.25, jaw: 0.12 }, 1, 0.08, 0.1),
};
const GLIDE = { AW: 1, AY: 1, EY: 1, OW: 1, OY: 1 };
const SHUT = { M: 1, B: 1, P: 1, F: 2, V: 2 };
// How far the jaw rises for consonants made with the tongue, whatever shape the lips keep.
const NARROW = { T: 0.45, D: 0.4, N: 0.35, K: 0.35, G: 0.3, NG: 0.25, L: 0.2, S: 0.3, Z: 0.3, TH: 0.3, DH: 0.3, CH: 0.25, JH: 0.25, SH: 0.15, Y: 0.2 };
const TABLE = PHONES.map(p => SHAPE[p]);

// ---------------------------------------------------------------- tracks
// Track: { dur, n, s[], e[], r[] (recipe), k[] (strength), shut[], beats:[{t,k}], phrases:[{a,b,ask,cry,rise,end,wh}], pitch:[{t,v}], voiced }
function make(dur, list, beats, phrases, voiced) {
  const seg = [];
  for (const [c, s, e, k, lex] of list) {
    if (c >= SIGH) { seg.push([SHAPE.sigh, s, e, k, 0, 2]); continue; }
    const p = PHONES[c];
    if (GLIDE[p] && e - s > 0.12) { const m = s + (e - s) * 0.62; seg.push([TABLE[c], s, m, k, 0, 1], [SHAPE[p + '2'], m, e, k * 0.9, 0, 1]); }
    else if (p === 'AH' && (lex === 0 || k < 0.45)) seg.push([SHAPE.AH0, s, e, Math.max(k, 0.5), 0, 1]);
    else seg.push([TABLE[c], s, e, k, SHUT[p] || 0, c < NV ? 1 : 0, NARROW[p] || 0]);
  }
  // the same closure twice over ("grab both") is one longer closure
  for (let i = 1; i < seg.length; i++) if (seg[i][4] && seg[i][4] === seg[i - 1][4] && seg[i][1] - seg[i - 1][2] < 0.05) { seg[i - 1][2] = seg[i][2]; seg.splice(i--, 1); }
  // pauses
  const all = [];
  for (let i = 0; i < seg.length; i++) {
    const g = i ? seg[i][1] - seg[i - 1][2] : 0;
    if (g > 0.12) {
      const a = seg[i - 1][2], b = seg[i][1];
      if (g < 0.55) all.push([SHAPE.rest, a + 0.04, b - 0.04, 0.8, 0, 0]);
      else {
        // a long pause closes the mouth, then opens it for breath
        all.push([null, a + 0.12, b - 0.32, 1, 0, 0]);
        all.push([SHAPE.breath, b - 0.26, b - 0.1, 1, 0, 0]);
      }
    }
    all.push(seg[i]);
  }
  const n = all.length;
  const tr = { dur, n, voiced, beats, phrases, s: new Float32Array(n), e: new Float32Array(n), k: new Float32Array(n), shut: new Uint8Array(n), vow: new Uint8Array(n), nar: new Float32Array(n), r: new Array(n), pitch: [] };
  all.forEach((q, i) => { tr.r[i] = q[0]; tr.s[i] = q[1]; tr.e[i] = q[2]; tr.k[i] = q[3]; tr.shut[i] = q[4]; tr.vow[i] = q[5]; tr.nar[i] = q[6] || 0; });
  // rounding reaches ahead through consonants but not across another vowel
  tr.lim = new Float32Array(n); let lastV = -1;
  for (let i = 0; i < n; i++) { tr.lim[i] = lastV; if (tr.vow[i] === 1) lastV = (tr.s[i] + tr.e[i]) / 2; }
  tr.start = seg.length ? seg[0][1] : 0; tr.end = seg.length ? seg[seg.length - 1][2] : 0;
  return tr;
}

export function readLips(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x314c584d) throw new Error('bad lip sync pack');
  const n = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + n))), b = u8.subarray(8 + n);
  const code = b.subarray(0, H.n), len = b.subarray(H.n, 2 * H.n), str = b.subarray(2 * H.n, 2 * H.n + H.v), pit = b.subarray(2 * H.n + H.v, 2 * H.n + 2 * H.v);
  const hz = 1 / H.hz, made = new Map();
  return {
    has: (ch, id) => !!H.ch[ch]?.[id],
    chapters: () => Object.keys(H.ch),
    ids: ch => Object.keys(H.ch[ch] || {}),
    // The track of a recorded line, or null when there is none for these words.
    get(ch, id, text) {
      const E = H.ch[ch]?.[id]; if (!E || (text !== undefined && E[1] !== textKey(text))) return null;
      let tr = made.get(E); if (tr) return tr;
      const list = [], pitch = []; let t = 0, v = E[4];
      for (let i = E[2]; i < E[2] + E[3]; i++) {
        const c = code[i], d = len[i] * hz;
        if (c !== SIL) {
          if (c >= SIGH) list.push([c, t, t + d, 0.3 + ((c - SIGH) / 7) * 0.7]);
          else if (c < NV) { list.push([c, t, t + d, str[v] / 255]); pitch.push({ t: t + d / 2, v: (pit[v] - 128) / 8 }); v++; }
          else list.push([c, t, t + d, 1]);
        }
        t += d;
      }
      const beats = [], phrases = [];
      for (let i = 0; i < E[5].length; i += 2) beats.push({ t: E[5][i] * hz, k: E[5][i + 1] });
      for (let i = 0; i < E[6].length; i += 3) { const f = E[6][i + 2]; phrases.push({ a: E[6][i] * hz, b: E[6][i + 1] * hz, ask: !!(f & 1), cry: !!(f & 2), rise: !!(f & 4), end: !!(f & 8), wh: !!(f & 16) }); }
      tr = make(E[0], list, beats, phrases, true); tr.pitch = pitch;
      if (made.size > 200) made.clear();
      made.set(E, tr); return tr;
    },
  };
}

// ---------------------------------------------------------------- spelling to sound, for lines without a recording
const COMMON = { the: 'DH AH', a: 'AH', to: 'T UW', of: 'AH V', you: 'Y UW', i: 'AY', is: 'IH Z', are: 'AA R', was: 'W AH Z', what: 'W AH T', one: 'W AH N',
  have: 'HH AE V', do: 'D UW', who: 'HH UW', know: 'N OW', no: 'N OW', me: 'M IY', we: 'W IY', he: 'HH IY', she: 'SH IY', be: 'B IY', my: 'M AY', your: 'Y AO R',
  there: 'DH EH R', they: 'DH EY', said: 'S EH D', come: 'K AH M', some: 'S AH M', here: 'HH IY R', where: 'W EH R', why: 'W AY', go: 'G OW', so: 'S OW',
  two: 'T UW', been: 'B IH N', were: 'W ER', could: 'K UH D', would: 'W UH D', should: 'SH UH D', people: 'P IY P AH L', want: 'W AA N T', any: 'EH N IY',
  does: 'D AH Z', done: 'D AH N', give: 'G IH V', live: 'L IH V', love: 'L AH V', move: 'M UW V', eye: 'AY', oh: 'OW', okay: 'OW K EY', through: 'TH R UW' };
const RULES = [['tion', 'SH AH N'], ['sion', 'ZH AH N'], ['ough', 'AO'], ['igh', 'AY'], ['tch', 'CH'], ['dge', 'JH'], ['sch', 'S K'], ['ch', 'CH'], ['sh', 'SH'], ['th', 'TH'], ['ph', 'F'],
  ['wh', 'W'], ['ck', 'K'], ['ng', 'NG'], ['qu', 'K W'], ['gh', ''], ['ee', 'IY'], ['ea', 'IY'], ['oo', 'UW'], ['ou', 'AW'], ['ow', 'OW'], ['oi', 'OY'], ['oy', 'OY'], ['ai', 'EY'], ['ay', 'EY'],
  ['oa', 'OW'], ['au', 'AO'], ['aw', 'AO'], ['ie', 'IY'], ['ei', 'EY'], ['ew', 'UW'], ['ue', 'UW'], ['ar', 'AA R'], ['or', 'AO R'], ['er', 'ER'], ['ir', 'ER'], ['ur', 'ER'],
  ['a', 'AE'], ['e', 'EH'], ['i', 'IH'], ['o', 'AA'], ['u', 'AH'], ['b', 'B'], ['c', 'K'], ['d', 'D'], ['f', 'F'], ['g', 'G'], ['h', 'HH'], ['j', 'JH'], ['k', 'K'], ['l', 'L'], ['m', 'M'],
  ['n', 'N'], ['p', 'P'], ['q', 'K'], ['r', 'R'], ['s', 'S'], ['t', 'T'], ['v', 'V'], ['w', 'W'], ['x', 'K S'], ['y', 'IY'], ['z', 'Z']];
const LONG = { a: 'EY', e: 'IY', i: 'AY', o: 'OW', u: 'UW' };
const said = new Map();
export function sound(word) {
  let r = said.get(word); if (r) return r;
  const w = word.replace(/'/g, ''); let out;
  if (COMMON[w]) out = COMMON[w].split(' ');
  else {
    out = [];
    const magic = /[aeiou][^aeiouwxy]e$/.test(w) && w.length > 3, body = magic || (/[^aeiou]e$/.test(w) && w.length > 3 && !/le$/.test(w)) ? w.slice(0, -1) : w;
    for (let i = 0; i < body.length;) {
      const c = body[i];
      if (magic && i === body.length - 2) { out.push(LONG[c]); i++; continue; }
      if (i === 0 && (body.startsWith('kn') || body.startsWith('wr'))) { i++; continue; }
      if (c === body[i - 1] && !'aeiou'.includes(c)) { i++; continue; }
      if (c === 'y' && i === 0) { out.push('Y'); i++; continue; }
      if (c === 'c' && 'eiy'.includes(body[i + 1] || '-')) { out.push('S'); i++; continue; }
      if (c === 'e' && i === body.length - 1 && body.length <= 3) { out.push('IY'); i++; continue; }
      if (c === 'y' && i === body.length - 1 && body.length <= 3) { out.push('AY'); i++; continue; }
      const q = RULES.find(x => body.startsWith(x[0], i));
      if (!q) { i++; continue; }
      if (q[1]) out.push(...q[1].split(' '));
      i += q[0].length;
    }
  }
  r = out.map(p => CODE[p]);
  if (said.size > 2000) said.clear();
  said.set(word, r); return r;
}
// Lay the sounds of a text over `dur` seconds.
export function spell(text, dur, beats = []) {
  text = String(text || '');
  const re = /[A-Za-z']+|[^A-Za-z'\s]+/g, items = []; let m, total = 0;
  while ((m = re.exec(text))) {
    if (/^[A-Za-z']/.test(m[0])) {
      const ph = sound(m[0].toLowerCase()); let first = true;
      for (const c of ph) { const v = c < NV, d = v ? (first ? 0.13 : 0.09) * (GLIDE[PHONES[c]] ? 1.3 : 1) : 0.07; items.push([c, d, v ? (first ? (ph.length > 3 ? 0.75 : 0.55) : 0.4) : 1, v && !first ? 0 : 1]); total += d; if (v) first = false; }
    } else if (items.length) { const d = /[.!?…]/.test(m[0]) ? 0.4 : /[,;:—–]/.test(m[0]) ? 0.22 : 0; if (d) { items.push([SIL, d]); total += d; } }
  }
  while (items.length && items[items.length - 1][0] === SIL) total -= items.pop()[1];
  const span = Math.max(0.2, dur - 0.2), k = total ? Math.min(1.6, span / total) : 1;
  const list = [], phrases = []; let t = 0.03, ph = null;
  for (const [c, d0, s, lex] of items) {
    const d = d0 * k;
    if (c === SIL) ph = null;
    else { if (!ph) phrases.push(ph = { a: t, b: t }); list.push([c, t, t + d, s, lex]); ph.b = t + d; }
    t += d;
  }
  if (ph) { ph.ask = /\?\s*["'”’)]?$/.test(text); ph.wh = /^\W*(?:(?:and|but|so|then|well|now)\W+)?(what|why|where|who|whom|whose|how|which|when)\b/i.test(text.replace(/[?.!\s"'”’)]+$/, '').split(/[.!?]/).pop()); ph.cry = /!\s*["'”’)]?$/.test(text); ph.end = true; }
  return make(dur, list, beats, phrases, false);
}

// ---------------------------------------------------------------- the mouth at a moment
const _acc = new Float32Array(NS);
const NARROWED = [1, 0.8, 0.5, 0.7, 0.2, 0, 0, 0.3, 0, 0.3, 1.6];
function find(tr, t) { let lo = 0, hi = tr.n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tr.s[m] <= t) lo = m; else hi = m - 1; } return lo; }

// Fill `out` (NS weights) with the mouth at t seconds. gain scales how widely it opens. Returns openness 0..1.
// `span` is the time one frame covers, so that no closure slips between two frames.
export function mouthAt(tr, t, out, gain = 1, span = 0) {
  out.fill(0);
  if (!tr.n || t < tr.start - 0.4 || t > tr.end + 0.5) return 0;
  const i0 = find(tr, t), reach = T.lipReach;
  let sum = 0, shut = 0, tuck = 0, near = 0, nar = 0, heavy = 0;
  _acc.fill(0);
  for (let i = Math.max(0, i0 - 7); i < tr.n && i <= i0 + 8; i++) {
    const s = tr.s[i], e = tr.e[i];
    if (s - t > 0.45) break;
    const d = t < s ? s - t : t > e ? t - e : 0, before = t < s;
    if (tr.shut[i]) {
      // closures hold through the sound and let go quickly
      // the lips travel inside the sound's own span, so a short vowel beside it still shows
      const len = Math.max(e - s, T.lipShutSec), mid = (s + e) / 2, core = len * 0.22, ramp = Math.max(0.05, len * 0.28 + 0.025);
      const dd = Math.abs(t - mid) - Math.max(core, Math.min(span * 0.5, 0.03)), c = dd <= 0 ? 1 : 1 - smooth(dd / (t < mid ? ramp : ramp * 0.9));
      if (tr.shut[i] === 1) shut = Math.max(shut, c); else tuck = Math.max(tuck, c);
      // the heavier jaw takes longer over it than the lips
      heavy = Math.max(heavy, (dd <= 0 ? 1 : 1 - smooth(dd / (ramp * 1.8))) * (tr.shut[i] === 1 ? 1 : 0.9));
      continue;
    }
    const r = tr.r[i];
    if (!r) { sum += 1.5 * (d <= 0 ? 1 : 1 - smooth(d / 0.12)); continue; }
    const len = e - s, vow = tr.vow[i] === 1;
    if (tr.nar[i]) { const c = d <= 0 ? 1 : 1 - smooth(d / 0.05); if (c > 0) nar = Math.max(nar, tr.nar[i] * c * (0.5 + 0.5 * smooth(len / 0.08))); }
    // a brief stressed vowel still claims its moment; an unstressed one falls short of its full shape
    const grow = vow && tr.k[i] > 0.5 ? Math.max(0, (0.09 - len) / 2) : 0;
    near = Math.max(near, 1 - smooth((d - 0.03) / (before ? 0.14 : 0.16)));
    const tau = (before ? r.pre : r.post) * reach, x = Math.max(0, d - grow) / tau;
    if (x > 3) continue;
    const wall = before && r.pre > 0.1 ? 1 - 0.85 * (1 - smooth((t - tr.lim[i]) / 0.06)) * smooth((d - 0.03) / 0.05) : 1;
    const k = vow ? tr.k[i] * (0.8 + 0.2 * smooth((len - 0.04) / 0.1)) : tr.k[i];
    const w = r.pull * (vow ? 0.7 + 1.3 * k : 1) * Math.exp(-x * x) * wall;
    const amp = tr.vow[i] === 1 ? (0.62 + 0.55 * k) * gain : tr.vow[i] === 2 ? k * gain : 0.6 + 0.4 * gain;
    sum += w;
    for (let j = 0; j < NS; j++) _acc[j] += w * amp * r.w[j];
  }
  sum += 0.12;
  let open = 0;
  for (let j = 0; j < NS; j++) {
    let v = (_acc[j] / sum) * near; // away from speech the mouth rests
    if (nar > 0) v *= 1 - nar * NARROWED[j];
    // rounding survives a closure
    v *= j === U ? 1 - heavy * 0.7 : j === O ? 1 - heavy * 0.9 : 1 - heavy;
    out[j] = v; open += v * OPEN[j];
  }
  out[M] = shut * T.lipShut; out[F] = tuck * (1 - shut) * 0.95;
  // one mouth holds only so much shape
  let all = 0; for (let j = 0; j < NS; j++) all += out[j];
  if (all > 1.15) { const k = 1.15 / all; for (let j = 0; j < NS; j++) out[j] *= k; }
  return Math.min(1, open);
}

// The single viseme that best stands for a mix.
export function leadShape(w) {
  if (w[M] > 0.5) return M;
  if (w[F] > 0.5) return F;
  let b = 0; for (let j = 1; j < JAW; j++) if (w[j] > w[b]) b = j;
  return b;
}

// Pitch of the voice at t, in semitones about the line's middle.
export function pitchAt(tr, t) {
  const P = tr.pitch; if (!P.length) return 0;
  let i = 0; while (i < P.length - 1 && P[i + 1].t < t) i++;
  const a = P[i], b = P[i + 1] || a, u = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
  const fade = 1 - smooth((Math.max(P[0].t - t, t - P[P.length - 1].t, 0)) / 0.4);
  return (a.v + (b.v - a.v) * u) * fade;
}

// ---------------------------------------------------------------- lines in play
const BOUND = new WeakMap();
// Attach the recorded track of a line being spoken. `g` is the game it is spoken in.
export function voiceLine(lib, L, g) {
  if (!L || typeof L !== 'object') return null;
  let V = BOUND.get(L);
  if (V !== undefined) return V;
  V = null;
  if (T.lipSync && lib?.lips && L.id) {
    const ch = L.chapter || (L.bark ? 'barks' : g?.chapter?.id);
    let tr = lib.lips.get(ch, L.id, L.text), at = ch;
    if (!tr && ch !== 'barks') { tr = lib.lips.get('barks', L.id, L.text); at = 'barks'; }
    // a line cut short for testing keeps its plain mouth
    if (tr && !(L.dur < tr.dur * 0.5)) V = { tr, ch: at, g, rate: 1, lag: 0, live: null, seen: -1, t: 0, hist: [], probe: { id: L.id, chapter: at, t: 0 }, wait: 0 };
    // without sound the simulation times lines by their length; stretch the track to fit
    if (V && Math.abs(L.dur - tr.dur) > 0.02) V.rate = tr.dur / L.dur;
  }
  if (lib?.lips || !T.lipSync) BOUND.set(L, V);
  return V;
}
export const voiced = L => (L && typeof L === 'object' ? BOUND.get(L) || null : null);

// Seconds into the recording. Sound may start a little after the line does, so the clock of the
// voice is read back from the loudness the audio system reports.
export function lineClock(L, dt) {
  const V = voiced(L); if (!V) return L.t || 0;
  const t = L.t || 0;
  if (typeof L.clock === 'number') return (V.t = L.clock);
  const ear = V.g?.env?.mouth;
  if (!ear || V.rate !== 1 || V.deaf || !T.lipFollowVoice) return (V.t = t * V.rate);
  if (V.seen === t) return V.t;
  V.seen = t;
  const ref = x => { V.probe.t = x; return ear(V.probe); };
  const vis = L.viseme, now = ear(L);
  if (now == null) return (V.t = t);
  if (V.live !== true && t > 0.02) {
    // does the reported loudness follow the line's own clock?
    const r0 = ref(t);
    if (r0 == null) { V.deaf = true; return (V.t = t); }
    if (Math.abs(r0 - now) > 1e-6) V.live = true;
    else if (V.live === null || (V.wait -= dt) <= 0) {
      V.wait = 0.25;
      const x = t > 0.3 ? t - 0.17 : t + 0.23, r1 = ref(x);
      if (Math.abs(r1 - r0) > 1e-3) { L.t = x; const m = ear(L); L.t = t; L.viseme = vis; V.live = Math.abs(m - now) < 1e-9; }
    }
  }
  if (!V.live) return (V.t = t);
  // find the offset at which the recent loudness best matches the recording
  const H = V.hist; H.push(t, now); if (H.length > 48) H.splice(0, 2);
  if ((V.seek = (V.seek || 0) - dt) <= 0 && H.length >= 8) {
    V.seek = 0.1;
    const err = lag => { let e = 0; for (let i = 0; i < H.length; i += 4) e += Math.abs(ref(H[i] - lag) - H[i + 1]); return e / (H.length / 4); };
    let best = V.lag, be = err(V.lag);
    if (be > 0.004) {
      for (let l = -0.15; l <= 0.45; l += 0.02) { const e = err(l) + Math.abs(l - V.lag) * 0.05; if (e < be) { be = e; best = l; } }
      for (const s of [0.01, 0.005]) for (const l of [best - s, best + s]) { const e = err(l); if (e < be) { be = e; best = l; } }
      V.lag = best;
    }
  }
  // the voice has finished
  if (now === 0 && !V.over && t - V.lag > V.tr.end - 0.4 && ref(t - V.lag - 0.05) > 0.08 && ref(t - V.lag) > 0.08) V.over = true;
  return (V.t = V.over ? Math.max(t, V.tr.dur + 1) : Math.max(0, t - V.lag));
}

// Emphasis around the stressed words at t: rises just ahead of each and dies away after it. -> 0..1
export function beatAt(list, t, lead = 0.14, fall = 0.45) {
  let v = 0;
  for (let i = 0; i < list.length; i++) {
    const d = t - list[i].t; if (d < -lead) break;
    if (d > fall) continue;
    const e = d < 0 ? smooth(1 + d / lead) : 1 - smooth(d / fall);
    v = Math.max(v, e * list[i].k);
  }
  return v;
}
export function beatIndex(list, t) { let i = -1; while (i + 1 < list.length && list[i + 1].t - 0.2 <= t) i++; return i; }
// The phrase being spoken at t, or the one just finished.
export function phraseAt(tr, t) { const P = tr.phrases; let i = 0; while (i + 1 < P.length && P[i + 1].a - 0.15 <= t) i++; return P[i] || null; }
