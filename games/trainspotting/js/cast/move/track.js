// Timed sounds of each spoken line, and the shape of the mouth they make.
// Tracks come from assets/move/<chapter>.bin (tests/trainspotting/move/align.py), or are guessed from the text.
import { M as TUNE } from './tuning.js';

export const PHONES = 'sil AA AE AH AX EH IH IY AO UH UW ER P B M F V TH DH T D N L S Z SH ZH CH JH R W Y K G NG HH voice laugh breath'.split(' ');
const ID = Object.fromEntries(PHONES.map((p, i) => [p, i]));
export const FLAG = { whisper: 1, shout: 2, laugh: 4, sing: 8, cry: 16, soft: 32, strained: 64, rush: 128 };

// What each sound asks of the mouth: jaw, funnel, pucker, spread, upper lip, lower lip, tongue up, tongue out,
// then how firmly it holds the jaw and the lips against its neighbours.
const A = 10;
const SHAPE = {
  sil: [0, 0, 0, 0, 0, 0, 0, 0, 0.9, 0.6],
  AA: [0.4, 0.05, 0, 0.05, 0.15, 0.3, 0, 0, 1.4, 0.8],
  AE: [0.34, 0, 0, 0.4, 0.25, 0.35, 0, 0, 1.3, 1],
  AH: [0.3, 0, 0, 0.1, 0.12, 0.25, 0, 0, 1.2, 0.7],
  AX: [0.17, 0.05, 0, 0.05, 0.08, 0.15, 0, 0, 0.6, 0.25],
  EH: [0.27, 0, 0, 0.3, 0.2, 0.3, 0, 0, 1.2, 0.9],
  IH: [0.17, 0, 0, 0.35, 0.2, 0.3, 0, 0, 1, 0.8],
  IY: [0.13, 0, 0, 0.65, 0.3, 0.4, 0, 0, 1.2, 1.3],
  AO: [0.3, 0.7, 0.2, 0, 0.1, 0.15, 0, 0, 1.3, 1.5],
  UH: [0.16, 0.5, 0.4, 0, 0.05, 0.1, 0, 0, 1, 1.2],
  UW: [0.1, 0.45, 0.8, 0, 0.05, 0.1, 0, 0, 1.2, 1.7],
  ER: [0.18, 0.35, 0.25, 0, 0.1, 0.15, 0, 0, 1, 1],
  P: [0.08, 0, 0, 0, 0, 0, 0, 0, 1.2, 0.15],
  B: [0.08, 0, 0, 0, 0, 0, 0, 0, 1.2, 0.15],
  M: [0.08, 0, 0, 0, 0, 0, 0, 0, 1.2, 0.15],
  F: [0.07, 0, 0, 0.05, 0.25, 0, 0, 0, 1.3, 0.6],
  V: [0.07, 0, 0, 0.05, 0.2, 0, 0, 0, 1.2, 0.6],
  TH: [0.12, 0, 0, 0.1, 0.2, 0.25, 0.3, 0.7, 1, 0.2],
  DH: [0.12, 0, 0, 0.1, 0.15, 0.2, 0.3, 0.5, 0.8, 0.15],
  T: [0.1, 0, 0, 0.1, 0.15, 0.2, 0.9, 0, 0.7, 0.12],
  D: [0.11, 0, 0, 0.1, 0.15, 0.2, 0.9, 0, 0.7, 0.12],
  N: [0.12, 0, 0, 0.1, 0.12, 0.18, 0.9, 0, 0.6, 0.1],
  L: [0.17, 0, 0, 0.1, 0.15, 0.2, 1, 0, 0.7, 0.12],
  S: [0.07, 0, 0, 0.35, 0.3, 0.35, 0.4, 0, 1.3, 0.6],
  Z: [0.08, 0, 0, 0.3, 0.25, 0.3, 0.4, 0, 1.1, 0.5],
  SH: [0.09, 0.55, 0.3, 0, 0.3, 0.3, 0, 0, 1.2, 1.3],
  ZH: [0.09, 0.5, 0.3, 0, 0.25, 0.25, 0, 0, 1.1, 1.2],
  CH: [0.09, 0.5, 0.3, 0, 0.3, 0.3, 0.3, 0, 1.2, 1.2],
  JH: [0.1, 0.45, 0.25, 0, 0.25, 0.25, 0.3, 0, 1.1, 1.1],
  R: [0.13, 0.35, 0.3, 0, 0.1, 0.15, 0.3, 0, 0.8, 0.8],
  W: [0.08, 0.4, 0.85, 0, 0, 0.05, 0, 0, 1.1, 1.8],
  Y: [0.11, 0, 0, 0.45, 0.2, 0.3, 0.2, 0, 0.9, 0.8],
  K: [0.15, 0, 0, 0.1, 0.12, 0.18, 0, 0, 0.5, 0.08],
  G: [0.15, 0, 0, 0.1, 0.12, 0.18, 0, 0, 0.5, 0.08],
  NG: [0.15, 0, 0, 0.1, 0.1, 0.15, 0, 0, 0.5, 0.08],
  HH: [0.22, 0, 0, 0.05, 0.1, 0.15, 0, 0, 0.25, 0.03],
  voice: [0.26, 0.1, 0, 0.12, 0.15, 0.25, 0, 0, 1, 0.6],
  laugh: [0.32, 0, 0, 0.45, 0.35, 0.35, 0, 0, 1.2, 1],
  breath: [0.16, 0.15, 0, 0.1, 0.1, 0.2, 0, 0, 0.8, 0.5],
};
const TAB = new Float32Array(PHONES.length * A);
PHONES.forEach((p, i) => TAB.set(SHAPE[p], i * A));
const VOWEL = c => c >= 1 && c <= 12;
const SEAL = c => c >= ID.P && c <= ID.M;
const BITE = c => c === ID.F || c === ID.V;

// segs: [[phone, seconds, loud 0..1, stress 0..3, starts a word, ends a phrase]]
export function makeTrack(segs, o = {}) {
  const n = segs.length, T = { n, c: new Uint8Array(n), t0: new Float32Array(n), t1: new Float32Array(n), amp: new Float32Array(n), st: new Uint8Array(n), w: new Uint8Array(n),
    flags: 0, shade: '', aro: 0, val: 0, conf: 1, beats: [], phrases: [], words: 0, ...o };
  let t = 0, from = -1;
  segs.forEach(([p, len, amp = 0.7, st = 0, w0, end], i) => {
    const c = typeof p === 'number' ? p : ID[p] ?? ID.voice;
    T.c[i] = c; T.t0[i] = t; t += len; T.t1[i] = t; T.amp[i] = amp; T.st[i] = st; T.w[i] = (w0 ? 1 : 0) | (end ? 2 : 0);
    if (w0) T.words++;
    if (c && from < 0) from = T.t0[i];
    if (st >= 2) T.beats.push({ t: T.t0[i] + Math.min(0.06, len / 2), k: st === 3 ? 1 : 0.65, i: T.beats.length });
    if (end && from >= 0) { T.phrases.push({ t0: from, t1: t }); from = -1; }
    else if (!c && len > 0.25 && from >= 0) { T.phrases.push({ t0: from, t1: T.t0[i] }); from = -1; }
  });
  if (from >= 0) T.phrases.push({ t0: from, t1: t });
  T.dur = t;
  return T;
}

// ------------------------------------------------------------------ packs
const packs = new Map(), byKey = new Map();

export function addPack(ch, pk) {
  dropPack(ch);
  const map = pk.phones.map(p => ID[p] ?? ID.voice), keys = pk.keys ? pk.keys.split(' ') : [], P = { pk, map, at: new Map(), made: new Map() };
  keys.forEach((k, i) => { P.at.set(k, i); byKey.set(k, ch); });
  packs.set(ch, P);
}
export function dropPack(ch) {
  const P = packs.get(ch); if (!P) return;
  for (const k of P.at.keys()) if (byKey.get(k) === ch) byKey.delete(k);
  packs.delete(ch);
}
export const hasPack = ch => packs.has(ch);
export const packNames = () => [...packs.keys()];

export function trackFor(ch, key) {
  let P = packs.get(ch);
  if (!P?.at.has(key)) P = packs.get(byKey.get(key));
  if (!P) return null;
  let T = P.made.get(key);
  if (T) return T;
  const i = P.at.get(key), v = P.pk.v, a = v.at[i], n = v.n[i], I = v.info.subarray(i * 5, i * 5 + 5), segs = [];
  for (let k = a; k < a + n; k++) { const b = v.a[k]; segs.push([P.map[v.c[k]], v.l[k] / 100, (b & 15) / 15, (b >> 4) & 3, b & 64, b & 128]); }
  T = makeTrack(segs, { key, flags: I[0], shade: P.pk.shades?.[I[1]] || '', aro: (I[2] - 128) / 300, val: (I[3] - 128) / 300, conf: I[4] / 255 });
  if (P.made.size > 60) P.made.delete(P.made.keys().next().value);
  P.made.set(key, T);
  return T;
}

// ------------------------------------------------------------------ from text
const KNOWN = {};
for (const e of `the:DH AX|a:AX|i:AA IH|i'm:AA IH M|you:Y UW|to:T UW|of:AX V|one:W AH N|two:T UW|do:D UW|who:HH UW|what:W AH T|was:W AH Z|are:AA R|have:HH AE V|give:G IH V|come:K AH M|some:S AH M|done:D AH N|love:L AH V|said:S EH D|says:S EH Z|there:DH EH R|where:W EH R|here:HH IH R|were:W ER|they:DH EH IH|their:DH EH R|that:DH AE T|this:DH IH S|then:DH EH N|them:DH EH M|with:W IH DH|is:IH Z|his:HH IH Z|as:AE Z|has:HH AE Z|no:N AO UH|go:G AO UH|so:S AO UH|oh:AO UH|know:N AO UH|now:N AA UH|how:HH AA UH|down:D AA UH N|out:AA UH T|about:AX B AA UH T|your:Y AO R|you're:Y AO R|our:AA UH R|could:K UH D|would:W UH D|should:SH UH D|people:P IY P AX L|been:B IH N|friend:F R EH N D|money:M AH N IY|mother:M AH DH ER|brother:B R AH DH ER|other:AH DH ER|nothing:N AH TH IH NG|something:S AH M TH IH NG|aye:AA IH|wee:W IY|laugh:L AE F|enough:IH N AH F|through:TH R UW|though:DH AO UH|thought:TH AO T|my:M AA IH|by:B AA IH|why:W AA IH|try:T R AA IH|only:AO UH N L IY|any:EH N IY|many:M EH N IY|again:AX G EH N|great:G R EH IH T|put:P UH T|full:F UH L|want:W AA N T|water:W AO T ER|walk:W AO K|talk:T AO K|all:AO L|call:K AO L|half:HH AE F|once:W AH N S|woman:W UH M AX N|women:W IH M IH N|son:S AH N|move:M UW V|lose:L UW Z|sure:SH UH R|eye:AA IH|eyes:AA IH Z|eight:EH IH T|answer:AE N S ER|listen:L IH S AX N|mr:M IH S T ER|mrs:M IH S IH Z|hmm:M|mm:M|shh:SH|okay:AO UH K EH IH|ok:AO UH K EH IH`.split('|')) { const [w, p] = e.split(':'); KNOWN[w] = p.split(' '); }
const RULES = [['tion', 'SH AX N'], ['sion', 'ZH AX N'], ['ough', 'AO'], ['augh', 'AO'], ['eigh', 'EH IH'], ['tch', 'CH'], ['igh', 'AA IH'], ['ch', 'CH'], ['sh', 'SH'], ['th', 'TH'], ['ph', 'F'], ['wh', 'W'], ['ck', 'K'], ['ng', 'NG'], ['qu', 'K W'], ['gh', ''],
  ['ee', 'IY'], ['ea', 'IY'], ['oo', 'UW'], ['ou', 'AA UH'], ['ow', 'AO UH'], ['oa', 'AO UH'], ['ai', 'EH IH'], ['ay', 'EH IH'], ['oi', 'AO IH'], ['oy', 'AO IH'], ['au', 'AO'], ['aw', 'AO'], ['ie', 'IY'], ['ew', 'UW'], ['ue', 'UW'],
  ['ar', 'AA R'], ['er', 'ER'], ['ir', 'ER'], ['ur', 'ER'], ['or', 'AO R'], ['all', 'AO L']];
const ONE = { a: 'AE', b: 'B', c: 'K', d: 'D', e: 'EH', f: 'F', g: 'G', h: 'HH', i: 'IH', j: 'JH', k: 'K', l: 'L', m: 'M', n: 'N', o: 'AA', p: 'P', q: 'K', r: 'R', s: 'S', t: 'T', u: 'AH', v: 'V', w: 'W', x: 'K S', y: 'IY', z: 'Z' };
const LONG = { a: 'EH IH', e: 'IY', i: 'AA IH', o: 'AO UH', u: 'UW' };
const LIGHT = new Set('a an the of to in on at for and or but is am are was were be it i you he she we they me him her us them my your his that this with as'.split(' '));

export function spell(word) {
  let w = word.toLowerCase();
  if (KNOWN[w]) return KNOWN[w];
  w = w.replace(/'/g, '').replace(/(.)\1+/g, '$1').replace(/^(k|w)(?=[nr])/, '');
  const magic = w.length > 2 && /[aeiou][^aeiouy]e$/.test(w);
  if (magic) w = w.slice(0, -1);
  const out = [];
  for (let i = 0; i < w.length;) {
    const r = RULES.find(r => w.startsWith(r[0], i));
    if (r) { if (r[1]) out.push(...r[1].split(' ')); i += r[0].length; continue; }
    const c = w[i], nx = w[i + 1] || '';
    let p = ONE[c] || '';
    if (magic && i === w.length - 2) p = LONG[c];
    else if ((c === 'c' || c === 'g') && nx && 'eiy'.includes(nx)) p = c === 'c' ? 'S' : 'JH';
    else if (c === 'y' && i === 0) p = 'Y';
    else if (c === 'e' && !nx && i > 1) p = '';
    if (p) out.push(...p.split(' '));
    i++;
  }
  return out;
}

const MOOD_FLAGS = { whisper: 1, shout: 2, furious: 2, grief: 16, tender: 32, wistful: 32, dazed: 32, breathless: 64, pain: 64, panic: 64, desperate: 64, manic: 128 };

// A plausible track for a line with no recording, stretched to fill `dur`.
export function fromText(text, dur, mood) {
  const toks = String(text || '').replace(/’/g, "'").replace(/\d/g, ' seven ').match(/[A-Za-z']+|[.,!?;:…—]+/g) || [];
  const segs = [['sil', 0.08, 0]]; let since = 9, first = true;
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    if (!/[A-Za-z]/.test(w)) {
      const last = segs[segs.length - 1];
      if (last[0] !== 'sil') { last[5] = 1; last[1] *= 1.4; segs.push(['sil', /[,;:]/.test(w) ? TUNE.textPauseSec * 0.6 : TUNE.textPauseSec, 0]); since = 9; }
      continue;
    }
    const P = spell(w), light = LIGHT.has(w.toLowerCase()), unit = 1 / TUNE.textPhonesPerSec;
    let stressed = false;
    P.forEach((p, j) => {
      const v = VOWEL(ID[p]); let st = 0, len = v ? unit * 1.35 : unit * 0.8;
      if (v && !stressed && !light) {
        stressed = true; st = 1; len *= 1.25;
        if (since > 0.9) { st = first ? 3 : 2; first = false; since = 0; }
      }
      if (light) len *= 0.8;
      since += len; segs.push([p, len, v ? (st ? 0.9 : 0.6) : 0.5, st, j === 0 ? 1 : 0, 0]);
    });
  }
  const last = segs[segs.length - 1];
  if (last[0] !== 'sil') { last[5] = 1; segs.push(['sil', 0.1, 0]); }
  const total = segs.reduce((s, g) => s + g[1], 0);
  // speech keeps a natural pace; spare time goes into the pauses
  const k = dur ? Math.max(0.6, Math.min(1.25, dur / total)) : 1;
  for (const g of segs) g[1] *= k;
  const spare = dur ? dur - total * k : 0, gaps = segs.filter((g, i) => g[0] === 'sil' && i > 0);
  if (spare > 0 && gaps.length) for (const g of gaps) g[1] += spare / gaps.length;
  return makeTrack(segs, { flags: MOOD_FLAGS[mood] || 0, conf: 0, guessed: true });
}

// ------------------------------------------------------------------ the mouth
export const mouthState = () => ({ jaw: 0, funnel: 0, pucker: 0, spread: 0, upper: 0, lower: 0, tUp: 0, tOut: 0, seal: 0, bite: 0, press: 0, loud: 0, laugh: 0, live: 0, phone: 'sil' });
const acc = new Float32Array(8);
const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = v => { v = sat(v); return v * v * (3 - 2 * v); };

function find(T, t) {
  let lo = 0, hi = T.n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (T.t0[m] <= t) lo = m; else hi = m - 1; }
  return lo;
}

// How widely a delivery moves the jaw.
export function gainOf(T) {
  const f = T.flags;
  let g = TUNE.jawGain;
  if (f & FLAG.shout) g *= TUNE.jawShout; else if (f & FLAG.whisper) g *= TUNE.jawWhisper; else if (f & FLAG.soft) g *= TUNE.jawSoft;
  if (f & FLAG.rush) g *= TUNE.jawRush;
  if (f & FLAG.sing) g *= 1.15;
  return g * (1 + Math.max(-0.15, Math.min(0.2, T.aro)));
}

// The mouth at time t. Every nearby sound pulls on each part of the mouth with its own strength and reach,
// so that shapes run into one another; closures are then enforced.
export function mouthAt(T, t, out = mouthState(), gain = 1) {
  acc.fill(0);
  let wj = 0, wr = 0, ws = 0, wt = 0, seal = 0, bite = 0, press = 0, loud = 0, laugh = 0, live = 0;
  if (!T || !T.n) t = -9;
  const U = TUNE;
  if (t > -0.3 && t < T.dur + 0.3) {
    const i0 = find(T, t), G = gainOf(T) * gain;
    out.phone = t < 0 || t > T.dur ? 'sil' : PHONES[T.c[i0]];
    for (let i = Math.max(0, i0 - 8); i < T.n && T.t0[i] < t + 0.4; i++) {
      const a = T.t0[i], b = T.t1[i]; if (b < t - 0.3) continue;
      const c = T.c[i], o = c * A, before = t < a ? a - t : 0, after = t > b ? t - b : 0;
      const fall = (lead, lag) => (before ? Math.exp(-before / lead) : after ? Math.exp(-after / lag) : 1);
      const len = b - a, amp = T.amp[i], st = T.st[i];
      // brief sounds are not fully reached
      const reach = c ? 0.55 + 0.45 * sat(len / 0.09) : 0.4 + 1.6 * sat((len - 0.1) / 0.3);
      let k = 1;
      if (c) k = (0.62 + 0.45 * amp) * (st >= 2 ? 1.12 : st ? 1.04 : VOWEL(c) ? 0.9 : 1) * G;
      if (c === ID.laugh || c === ID.voice || c === ID.breath) k *= 0.55 + 0.45 * Math.sin(Math.PI * sat((t - a) / len));
      const kj = TAB[o + 8] * reach * fall(U.jawLeadSec, U.jawLagSec);
      acc[0] += TAB[o] * k * kj; wj += kj;
      const kr = TAB[o + 9] * reach * fall(U.roundLeadSec, U.roundLagSec), lk = c ? 0.8 + 0.3 * amp : 1;
      acc[1] += TAB[o + 1] * lk * kr; acc[2] += TAB[o + 2] * lk * kr; wr += kr;
      const ks = Math.max(TAB[o + 9], c ? 0.3 : 0) * reach * fall(U.shapeLeadSec, U.shapeLagSec);
      for (let q = 3; q < 6; q++) acc[q] += TAB[o + q] * lk * ks; ws += ks;
      const kt = reach * fall(0.03, 0.03); acc[6] += TAB[o + 6] * kt; acc[7] += TAB[o + 7] * kt; wt += kt;
      if (c) { const kl = fall(0.04, 0.08); loud = Math.max(loud, amp * kl); live = Math.max(live, fall(0.12, 0.2)); if (c === ID.laugh) laugh = Math.max(laugh, fall(0.1, 0.25)); }
      if (SEAL(c) || BITE(c)) {
        const s = SEAL(c), least = s ? U.sealMinSec : U.biteMinSec, pad = Math.max(0, least - len) / 2;
        const d = Math.max(a - pad - t, t - b - pad * 0.5, 0), e = 1 - smooth(d / U.sealEdgeSec);
        if (s) { seal = Math.max(seal, e); if (c !== ID.M) press = Math.max(press, e); } else bite = Math.max(bite, e);
      }
    }
  } else out.phone = 'sil';
  // silence beyond either end of the track
  const edge = !T || !T.n ? 1 : t < 0 ? 1 : t > T.dur ? 1 : 0.02 + 0.6 * Math.max(Math.exp(-t / 0.05), Math.exp(-(T.dur - t) / 0.05));
  wj += edge; wr += edge * 0.5; ws += edge; wt += edge;
  let jaw = Math.min(U.jawMax, acc[0] / wj);
  const free = 1 - seal;
  out.seal = seal; out.bite = bite * free; out.press = press;
  jaw += (Math.min(jaw, U.biteJaw) - jaw) * bite;
  out.jaw = jaw * free + Math.min(jaw, U.sealJaw) * seal;
  out.funnel = sat(acc[1] / wr) * (1 - 0.7 * seal) * (1 - 0.6 * bite);
  out.pucker = sat(acc[2] / wr) * (1 - 0.5 * seal) * (1 - 0.7 * bite);
  out.spread = sat(acc[3] / ws) * (1 - 0.6 * seal);
  out.upper = sat(acc[4] / ws) * free;
  out.lower = sat(acc[5] / ws) * free * (1 - bite);
  out.tUp = sat(acc[6] / wt); out.tOut = sat(acc[7] / wt);
  out.loud = loud; out.laugh = laugh; out.live = live;
  return out;
}

// The mouth from loudness alone ({ open, round, wide } as core/lips.js gives).
export function mouthFromLevel(L, out = mouthState(), gain = 1) {
  const o = sat(L.open || 0), r = sat(L.round || 0) * sat(o * 2), w = sat(L.wide || 0) * sat(o * 2) * (1 - r);
  out.jaw = Math.min(TUNE.jawMax, o * 0.36 * gain * (1 - 0.4 * r) * (1 - 0.3 * w));
  out.funnel = r * 0.7; out.pucker = r * 0.4; out.spread = w * 0.6; out.upper = o * 0.2; out.lower = o * 0.3;
  out.tUp = out.tOut = out.seal = out.bite = out.press = out.laugh = 0; out.loud = o; out.live = 1; out.phone = 'voice';
  return out;
}

// Strength of the nearest stressed beat at t, and which beat it is.
export function beatAt(T, t, out = {}) {
  out.k = 0; out.i = -1; out.dt = 9;
  if (!T) return out;
  for (const b of T.beats) {
    const d = t - b.t; if (d < -TUNE.beatLeadSec) break;
    if (d > TUNE.beatFallSec * 2) continue;
    const e = (d < 0 ? smooth(1 + d / TUNE.beatLeadSec) : Math.exp(-d / (TUNE.beatFallSec * 0.6))) * b.k;
    if (e > out.k) { out.k = e; out.i = b.i; out.dt = d; }
  }
  return out;
}

// The phrase under way at t, or the one just ended.
export function phraseAt(T, t) {
  let p = null;
  if (T) for (const q of T.phrases) { if (q.t0 - 0.15 > t) break; p = q; }
  return p;
}
