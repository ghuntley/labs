// Lip sync. A track holds the timed mouth shapes, words, stressed beats and loudness of one line.
// Recorded lines get tracks aligned to their audio (tests/the-hangover/sound/voice/align.py);
// any other line gets one estimated from its text.
//
// While someone speaks, `actor.line.lips` is the state below, refreshed every drawn frame:
//   { t, aligned, vis, w, open, wide, round, shut, loud, stress, speaking, word, wordIndex, track }
//   w        weight 0..1 of each shape in VISEMES, blended for coarticulation; the weights sum to 1
//   vis      the heaviest shape
//   open     suggested jaw opening 0..1, from shape and loudness
//   wide     lips spread 0..1        round  lips rounded 0..1        shut  lips pressed together 0..1
//   loud     smoothed loudness 0..1  stress pulse 0..1 that peaks on stressed syllables
//   speaking inside a phrase (false in pauses)
//   word     the current word { t0, t1, text, stress } or null
// `sampleLips(track, t, out)` evaluates any moment, for looking ahead.

export const VISEMES = ['sil', 'PP', 'FF', 'TH', 'DD', 'kk', 'CH', 'SS', 'nn', 'RR', 'aa', 'E', 'I', 'O', 'U'];
export const LIPS_HZ = 25;
const V = Object.fromEntries(VISEMES.map((v, i) => [v, i]));
const CODE = '0123456789abcde';
const LEVEL = '0123456789abcdefghijklmnopqrstuvwxyz';
// Per shape: jaw opening, spread, rounding, closure, dominance.
const SHAPE = [
  [0, 0, 0, 0.2, 0.5],      // sil
  [0, 0, 0, 1, 4],          // PP  p b m
  [0.1, 0.1, 0, 0.3, 3],    // FF  f v
  [0.25, 0.15, 0, 0, 1.4],  // TH
  [0.25, 0.2, 0, 0, 0.8],   // DD  t d
  [0.3, 0.15, 0, 0, 0.5],   // kk  k g
  [0.2, 0, 0.6, 0, 1.8],    // CH  ch j sh
  [0.12, 0.5, 0, 0, 1.5],   // SS  s z
  [0.25, 0.15, 0, 0, 0.8],  // nn  n l
  [0.25, 0, 0.45, 0, 1.2],  // RR
  [1, 0.1, 0, 0, 1.6],      // aa
  [0.6, 0.5, 0, 0, 1.4],    // E
  [0.3, 0.9, 0, 0, 1.4],    // I
  [0.7, 0, 0.7, 0, 1.8],    // O
  [0.3, 0, 1, 0, 1.8],      // U
];
const vowel = i => i >= 10;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export const LIPS = {
  leadSec: 0.03,      // the mouth arrives a little before the sound
  beforeSec: 0.07,    // how early a shape starts to form
  afterSec: 0.08,     // how long it lingers
  stressRiseSec: 0.12, stressFallSec: 0.3,
  pauseSec: 0.28,
};

// ------------------------------------------------------------------ tracks
function finish(track) {
  const { segs, words } = track;
  track.phrases = [];
  let p = null;
  for (const s of segs) {
    if (!s.i) continue;
    if (p && s.t0 - p.t1 < LIPS.pauseSec) p.t1 = s.t1; else track.phrases.push(p = { t0: s.t0, t1: s.t1 });
  }
  track.beats = words.filter(w => w.stress > 0.45).map(w => ({ t: w.peak ?? w.t0 + (w.t1 - w.t0) * 0.35, k: w.stress, word: w.text }));
  return track;
}

// Splits text into the words a track counts. align.py splits the same way.
export const wordsOf = text => String(text || '').replace(/[—–…]/g, ' ').replace(/(\w)-(\w)/g, '$1 $2').split(/\s+/).filter(w => /[a-z0-9]/i.test(w));

// Decodes one entry written by align.py: { s: segments, e: loudness, w: words }.
//   s: per segment one shape code and a length in 20 ms steps (two base-36 digits)
//   e: loudness at 25 Hz, one base-36 digit each
//   w: per word start, length and stress in base 36
export function decodeTrack(d, text, sec) {
  const segs = []; let at = 0;
  for (let i = 0; i + 2 < d.s.length; i += 3) {
    const k = CODE.indexOf(d.s[i]), n = parseInt(d.s.slice(i + 1, i + 3), 36) * 0.02;
    segs.push({ t0: at, t1: at + n, i: k, v: VISEMES[k] }); at += n;
  }
  const env = Float32Array.from(d.e, c => LEVEL.indexOf(c) / 35);
  const names = wordsOf(text), words = [];
  for (let i = 0, j = 0; i + 5 < d.w.length; i += 6, j++) {
    const t0 = parseInt(d.w.slice(i, i + 3), 36) * 0.01, len = parseInt(d.w.slice(i + 3, i + 5), 36) * 0.02;
    words.push({ t0, t1: t0 + len, text: names[j] || '', stress: LEVEL.indexOf(d.w[i + 5]) / 35 });
  }
  return finish({ sec: sec || at, aligned: true, hz: LIPS_HZ, segs, words, env });
}

// Rough spelling-to-sound rules for lines without a recording.
const RULES = [
  ['ough', 'O'], ['igh', 'aa I'], ['tion', 'CH E nn'], ['tch', 'CH'], ['sch', 'SS kk'], ['ch', 'CH'], ['sh', 'CH'], ['th', 'TH'], ['ph', 'FF'], ['wh', 'U'],
  ['ck', 'kk'], ['ng', 'kk'], ['qu', 'kk U'], ['oo', 'U'], ['ee', 'I'], ['ea', 'I'], ['ou', 'aa U'], ['ow', 'O'], ['oa', 'O'], ['oi', 'O I'], ['oy', 'O I'],
  ['ai', 'E I'], ['ay', 'E I'], ['au', 'O'], ['aw', 'O'], ['ew', 'U'], ['ie', 'I'], ['ei', 'E I'], ['ar', 'aa RR'], ['er', 'RR'], ['ir', 'RR'], ['ur', 'RR'], ['or', 'O RR'],
];
const ONE = { a: 'aa', b: 'PP', c: 'kk', d: 'DD', e: 'E', f: 'FF', g: 'kk', h: '', i: 'I', j: 'CH', k: 'kk', l: 'nn', m: 'PP', n: 'nn', o: 'O', p: 'PP', q: 'kk', r: 'RR', s: 'SS', t: 'DD', u: 'aa', v: 'FF', w: 'U', x: 'kk SS', y: 'I', z: 'SS' };
const SAID = { i: 'aa I', "i'm": 'aa I PP', "i'll": 'aa I nn', "i've": 'aa I FF', "i'd": 'aa I DD', a: 'E', the: 'TH E', to: 'DD U', you: 'I U', your: 'I O RR', "you're": 'I O RR',
  we: 'U I', me: 'PP I', he: 'I', she: 'CH I', be: 'PP I', my: 'PP aa I', by: 'PP aa I', why: 'U aa I', no: 'nn O', so: 'SS O', go: 'kk O', do: 'DD U', who: 'U', what: 'U aa DD',
  was: 'U aa SS', of: 'aa FF', one: 'U aa nn', two: 'DD U', are: 'aa RR', is: 'I SS', oh: 'O', okay: 'O kk E I', ok: 'O kk E I', hey: 'E I', yeah: 'I E aa', know: 'nn O',
  have: 'aa FF', come: 'kk aa PP', some: 'SS aa PP', done: 'DD aa nn', love: 'nn aa FF', there: 'TH E RR', where: 'U E RR', here: 'I RR', they: 'TH E I', said: 'SS E DD',
  doug: 'DD aa kk', stu: 'SS DD U', "don't": 'DD O nn DD' };
const SMALL = new Set('a an the to of in on at and or but is it i you he she we my me be for as so do'.split(' '));
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

export function spell(word) {
  let w = word.toLowerCase().replace(/’/g, "'").replace(/\d/g, d => NUM[d]).replace(/[^a-z']/g, '');
  if (SAID[w]) return SAID[w].split(' ').map(v => V[v]);
  w = w.replace(/'/g, '');
  const out = [], put = s => { for (const v of s.split(' ')) if (v && out[out.length - 1] !== V[v]) out.push(V[v]); };
  const magic = w.length > 3 && /[^aeiou][aeiou][^aeiouwxy]e$/.test(w);
  if (w.length > 3 && /[^aeiou]e$/.test(w) && !/[^aeiou]le$/.test(w)) w = w.slice(0, -1);
  for (let i = 0; i < w.length;) {
    const r = RULES.find(([k]) => w.startsWith(k, i));
    if (r) { put(r[1]); i += r[0].length; continue; }
    const c = w[i], n = w[i + 1];
    if (magic && i === w.length - 2) put({ a: 'E I', e: 'I', i: 'aa I', o: 'O', u: 'U' }[c]);
    else if (c === 'c' && 'eiy'.includes(n)) put('SS');
    else if (c === 'y' && i === w.length - 1 && !out.some(vowel)) put('aa I');
    else if (c === 'u' && n && 'aeiou'.includes(w[i + 2] || '-')) put('U');
    else put(ONE[c] || '');
    i++;
  }
  return out;
}

export function estimateTrack(text, sec) {
  const names = wordsOf(text), raw = []; let len = 0;
  const add = (i, d, w) => { raw.push({ i, d, w }); len += d; };
  add(0, 0.6);
  names.forEach((name, j) => {
    const sh = spell(name);
    sh.forEach(i => add(i, vowel(i) ? 1.7 : i === V.PP ? 1.1 : 0.9, j));
    const end = name.replace(/["')]+$/, '').slice(-1);
    if (j < names.length - 1) { if ('.!?'.includes(end)) add(0, 5); else if (',;:'.includes(end)) add(0, 3); }
  });
  const span = Math.max(0.2, sec - Math.min(0.25, sec * 0.15)), k = span / (len || 1);
  const segs = [], words = names.map(t => ({ t0: -1, t1: 0, text: t, stress: 0 })); let at = 0;
  for (const r of raw) {
    const t0 = at; at += r.d * k;
    segs.push({ t0, t1: at, i: r.i, v: VISEMES[r.i] });
    if (r.w !== undefined) { const w = words[r.w]; if (w.t0 < 0) w.t0 = t0; w.t1 = at; }
  }
  let since = 9;
  words.forEach((w, j) => {
    if (w.t0 < 0) { w.t0 = w.t1 = words[j - 1]?.t1 || 0; }
    const bare = w.text.toLowerCase().replace(/[^a-z']/g, ''), caps = w.text.length > 2 && w.text === w.text.toUpperCase();
    w.stress = caps ? 1 : SMALL.has(bare) ? 0.15 : /!/.test(w.text) ? 0.9 : since >= 2 ? 0.7 : 0.35;
    since = w.stress > 0.45 ? 0 : since + 1;
  });
  segs.push({ t0: at, t1: Math.max(at, sec) + 0.1, i: 0, v: 'sil' });
  const env = new Float32Array(Math.ceil(sec * LIPS_HZ) + 1);
  let s = 0;
  for (let f = 0; f < env.length; f++) {
    const t = f / LIPS_HZ; while (s < segs.length - 1 && segs[s].t1 <= t) s++;
    const i = t >= at ? 0 : segs[s].i;
    env[f] = !i ? 0 : vowel(i) ? 0.75 : i === V.PP ? 0.15 : 0.45;
  }
  for (const w of words) for (let f = Math.floor(w.t0 * LIPS_HZ); f < Math.min(env.length, w.t1 * LIPS_HZ); f++) env[f] = clamp(env[f] * (0.8 + 0.35 * w.stress));
  return finish({ sec, aligned: false, hz: LIPS_HZ, segs, words, env });
}

// ------------------------------------------------------------------ sampling
export function lipsState(track) {
  const w = {}; for (const v of VISEMES) w[v] = 0; w.sil = 1;
  return { t: 0, aligned: !!track?.aligned, vis: 'sil', w, open: 0, wide: 0, round: 0, shut: 0, loud: 0, stress: 0, speaking: false, word: null, wordIndex: -1, track, acc: new Float32Array(VISEMES.length) };
}

function find(list, t) {
  let lo = 0, hi = list.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (list[m].t0 <= t) lo = m; else hi = m - 1; }
  return lo;
}
export function loudAt(track, t) {
  const e = track.env, x = t * track.hz, i = Math.floor(x);
  if (i < 0 || i >= e.length) return 0;
  const a = e[i], b = i + 1 < e.length ? e[i + 1] : 0;
  return a + (b - a) * (x - i);
}

export function sampleLips(track, t, out = lipsState(track)) {
  const { segs, words, beats, phrases } = track, acc = out.acc, P = LIPS;
  out.t = t; out.track = track; out.aligned = track.aligned;
  acc.fill(0);
  const tt = t + P.leadSec, c = find(segs, tt);
  let sum = 0;
  if (c >= 0) {
    let j = c; while (j > 0 && segs[j].t0 > tt - P.afterSec * 3) j--;
    for (; j < segs.length && segs[j].t0 < tt + P.beforeSec * 3; j++) {
      const s = segs[j];
      // Influence is flat across the middle of a segment and falls away on either side.
      const mid = (s.t0 + s.t1) / 2, half = Math.max(0, (s.t1 - s.t0) / 2 - 0.015);
      const d = tt < mid - half ? (mid - half - tt) / P.beforeSec : tt > mid + half ? (tt - mid - half) / P.afterSec : 0;
      if (d > 3) continue;
      const k = Math.exp(-d * d * 1.5) * SHAPE[s.i][4] * (s.i ? 1 : Math.min(1, 0.3 + (s.t1 - s.t0) * 4));
      acc[s.i] += k; sum += k;
    }
  }
  if (sum < 1e-4) { acc[0] = 1; sum = 1; }
  let open = 0, wide = 0, round = 0, shut = 0, top = 0;
  for (let i = 0; i < acc.length; i++) {
    const k = acc[i] / sum, S = SHAPE[i];
    out.w[VISEMES[i]] = k; open += S[0] * k; wide += S[1] * k; round += S[2] * k; shut += (i ? S[3] : 0) * k;
    if (acc[i] > acc[top]) top = i;
  }
  const loud = loudAt(track, tt);
  out.vis = VISEMES[top]; out.loud = loud;
  out.shut = clamp(shut * 1.25);
  out.open = clamp(open * (0.45 + 0.75 * loud) * (1 - out.shut));
  out.wide = clamp(wide * (0.6 + 0.5 * loud)); out.round = clamp(round * 1.1);
  let st = 0;
  for (const b of beats) {
    const d = t - b.t; if (d < -P.stressRiseSec) break;
    if (d > P.stressFallSec) continue;
    const u = d < 0 ? 1 + d / P.stressRiseSec : 1 - d / P.stressFallSec;
    st = Math.max(st, b.k * u * u * (3 - 2 * u));
  }
  out.stress = st;
  out.speaking = phrases.some(p => tt >= p.t0 - 0.05 && tt <= p.t1 + 0.05);
  const wi = find(words, tt), w = wi >= 0 ? words[wi] : null;
  out.wordIndex = w && tt >= w.t0 ? wi : -1;
  out.word = w && tt >= w.t0 && tt <= w.t1 + 0.08 ? w : null;
  return out;
}

// The coarser set older faces read: rest aa oo ee mm ff dd.
const COARSE = ['rest', 'mm', 'ff', 'dd', 'dd', 'dd', 'oo', 'ee', 'dd', 'oo', 'aa', 'ee', 'ee', 'oo', 'oo'];
export const coarse = vis => COARSE[V[vis]] || 'aa';

// Refreshes line.lips. `source` may offer lips(line) -> aligned track and heard(line) -> seconds.
export function speakLips(line, source) {
  let s = line.lips;
  // Aligned tracks may land after the line began.
  if (!s || (!s.aligned && source?.lips && (s.wait = (s.wait || 0) + 1) % 20 === 0)) {
    const tr = source?.lips?.(line) || (s ? null : estimateTrack(line.text, line.sec || 2));
    if (tr) s = line.lips = lipsState(tr);
  }
  return sampleLips(s.track, (s.aligned && source?.heard?.(line)) || line.t || 0, s);
}
