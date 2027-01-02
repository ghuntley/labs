// Mouth shapes for speech. Words become a run of visemes, laid over the times found for each
// word by tests/project-hail-mary/voice/align.py, or spread across the voiced part of the clip.
import { pack } from './assets.js';

export const LIP = { leadS: 0.04, blendS: 0.07, hz: 50 };
export const SHAPES = ['aa', 'ee', 'oh', 'oo', 'mm', 'ff', 'ss', 'ch', 'dd', 'jaw'];
// viseme -> [weights, length, vowel?]
const V = {
  a: [{ aa: 0.75, jaw: 0.25 }, 1.6, 1], e: [{ ee: 0.8, aa: 0.2 }, 1.4, 1], i: [{ ee: 0.7, ss: 0.3 }, 1.2, 1], o: [{ oh: 0.85, jaw: 0.1 }, 1.6, 1], u: [{ oo: 0.9 }, 1.4, 1],
  m: [{ mm: 1 }, 0.9, 0], f: [{ ff: 0.9 }, 0.9, 0], s: [{ ss: 0.85 }, 0.9, 0], c: [{ ch: 0.85 }, 1, 0], d: [{ dd: 0.7, aa: 0.15 }, 0.7, 0], w: [{ oo: 0.8 }, 0.8, 0], r: [{ ch: 0.45, oo: 0.3 }, 0.8, 0],
};
const RULES = [['tion', 'cn'], ['ough', 'o'], ['augh', 'a'], ['igh', 'ai'], ['eigh', 'ei'], ['tch', 'c'], ['sch', 's'], ['sh', 'c'], ['ch', 'c'], ['th', 'd'], ['ph', 'f'], ['wh', 'w'], ['ck', 'd'], ['ng', 'd'], ['qu', 'dw'], ['kn', 'd'], ['wr', 'r'],
  ['oo', 'u'], ['ou', 'au'], ['ow', 'o'], ['oa', 'o'], ['oi', 'oi'], ['oy', 'oi'], ['ee', 'i'], ['ea', 'i'], ['ie', 'i'], ['ei', 'ei'], ['ai', 'ei'], ['ay', 'ei'], ['ey', 'ei'], ['au', 'o'], ['aw', 'o'], ['ew', 'u'], ['ue', 'u'], ['er', 'er'], ['ir', 'er'], ['ur', 'er'], ['ar', 'ar'], ['or', 'or']];
const ONE = { a: 'a', e: 'e', i: 'i', o: 'o', u: 'a', y: 'i', m: 'm', b: 'm', p: 'm', f: 'f', v: 'f', s: 's', z: 's', x: 's', j: 'c', w: 'w', r: 'r', t: 'd', d: 'd', n: 'd', l: 'd', k: 'd', g: 'd', h: '', c: 'd', q: 'd' };
const COMMON = { the: 'de', a: 'a', i: 'ai', you: 'iu', to: 'du', do: 'du', of: 'af', one: 'wad', two: 'du', are: 'ar', was: 'was', what: 'wad', who: 'u', no: 'nou', go: 'dou', so: 'sou', me: 'mi', we: 'wi', he: 'i', she: 'ci', be: 'mi', my: 'mai', by: 'mai', why: 'wai', is: 'is', have: 'af', said: 'sed', know: 'dou', now: 'dau', how: 'au', oh: 'ou', okay: 'oudei', yes: 'ies', eye: 'ai', people: 'mimed', does: 'das', done: 'dad', come: 'dam', some: 'sam', love: 'daf', good: 'dud', could: 'dud', would: 'wud', should: 'cud', there: 'der', where: 'wer', they: 'dei', were: 'wer', your: 'ior', our: 'aur', out: 'aud', about: 'amaud' };
const DIGIT = ['siro', 'wad', 'du', 'dri', 'for', 'faif', 'sids', 'sefed', 'eid', 'daid'];

const memo = new Map();
/** The visemes of one word, as a string of keys into V. */
export function visemes(word) {
  let w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (memo.has(w)) return memo.get(w);
  let out = COMMON[w];
  if (!out) {
    out = '';
    if (/\d/.test(w)) for (const ch of w) if (ch >= '0' && ch <= '9') out += DIGIT[ch];
    const src = w.replace(/\d/g, '');
    const s = src.length > 3 && /[^aeiou]e$/.test(src) && !/le$/.test(src) ? src.slice(0, -1) : src;
    outer: for (let i = 0; i < s.length;) {
      for (const [g, v] of RULES) if (s.startsWith(g, i) && !(g === 'kn' && i) && !(g === 'wr' && i)) { out += v; i += g.length; continue outer; }
      const ch = s[i], nx = s[i + 1];
      if (ch === 'c') out += 'eiy'.includes(nx || '-') ? 's' : 'd';
      else if (ch === 'g' && 'eiy'.includes(nx || '-') && i) out += 'c';
      else if (ch === 'u' && s.length < src.length) out += 'u';
      else out += ONE[ch] || '';
      i += ch === nx ? 2 : 1;
    }
    if (s.length < src.length) out = out.replace(/a([^aeiou])$/, 'ei$1').replace(/i([^aeiou])$/, 'ai$1').replace(/o([^aeiou])$/, 'ou$1');
  }
  out = [...out].filter(c => V[c]).join('') || 'e';
  memo.set(w, out); return out;
}

export const wordsOf = text => text.split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w));

let LIPS = null;
export const loadLips = () => pack('cast/lips.bin').then(p => { LIPS = p; }, () => {});
const HINTS = ['', 'laugh', 'sigh', 'whisper', 'shout', 'silent', 'gasp'];
export function lipInfo(key) {
  const e = key && LIPS?.lines[key]; if (!e) return null;
  const t = []; for (let i = 0; i < e[1]; i++) { const a = LIPS.v.w[(e[0] + i) * 2] / 50; t.push([a, a + LIPS.v.w[(e[0] + i) * 2 + 1] / 50]); }
  return { times: t, hint: HINTS[e[2]] || '' };
}

/** Spread words over the voiced stretches of an envelope, or evenly. */
function spread(words, dur, env) {
  const wt = words.map(w => [...visemes(w)].reduce((s, c) => s + V[c][1], 0) + (/[.,!?;:—]$/.test(w) ? 2 : 0.3)), total = wt.reduce((a, b) => a + b, 0) || 1;
  let map = u => u * dur;
  if (env?.length) {
    const on = []; for (let i = 0; i < env.length; i++) if (env[i] > 0.12) on.push(i);
    if (on.length > 3) map = u => on[Math.min(on.length - 1, Math.floor(u * on.length))] / 30;
  }
  let acc = 0;
  return words.map((w, i) => { const a = map(acc / total); acc += wt[i]; const b = map(Math.min(0.999, (acc - (/[.,!?;:—]$/.test(w) ? 2 : 0.3)) / total)); return [a, Math.max(a + 0.06, b)]; });
}

/** A track of visemes for a line: [{ t0, t1, v }]. */
export function track(text, dur, voice) {
  const words = wordsOf(text), info = lipInfo(voice?.key);
  const times = info && info.times.length === words.length ? info.times : spread(words, dur, voice?.env?.());
  const segs = [];
  words.forEach((w, i) => {
    const [a, b] = times[i], vs = [...visemes(w)], tot = vs.reduce((s, c) => s + V[c][1], 0); let t = a;
    for (const c of vs) { const d = (b - a) * V[c][1] / tot; segs.push({ t0: t, t1: t + d, v: c }); t += d; }
  });
  return { segs, i: 0, hint: info?.hint || '', aligned: !!info, times };
}

/** Fill `out` with shape weights at time t. Returns how open the mouth is. */
export function mouth(tr, t, level, out) {
  for (const s of SHAPES) out[s] = 0;
  if (tr.hint === 'silent') return 0;
  t += LIP.leadS;
  const S = tr.segs, B = LIP.blendS, gain = tr.hint === 'shout' ? 1.25 : tr.hint === 'whisper' ? 0.6 : 1;
  let i = tr.i; if (i >= S.length || (i > 0 && S[i - 1].t1 > t - B)) i = 0;
  while (i < S.length && S[i].t1 < t - B) i++;
  tr.i = i;
  let sum = 0, open = 0;
  for (let j = i; j < S.length && S[j].t0 < t + B; j++) {
    const s = S[j], [w, , vowel] = V[s.v];
    // each shape eases in before its moment and lingers after, so neighbours overlap
    const k = Math.max(0, Math.min(1, (t - s.t0 + B) / (2 * B), (s.t1 + B - t) / (2 * B)));
    if (k <= 0) continue;
    const shut = s.v === 'm' || s.v === 'f', a = shut ? 1.2 : vowel ? (0.3 + 0.8 * level) * gain : (0.55 + 0.4 * level) * gain;
    for (const n in w) out[n] += w[n] * k * a;
    sum += k; if (vowel) open += k * level;
  }
  if (sum > 1) for (const s of SHAPES) out[s] /= sum;
  if (out.mm > 0.25) { const c = 1 - Math.min(1, out.mm); for (const s of ['aa', 'ee', 'oh', 'oo', 'jaw']) out[s] *= c; }
  // sound with no word under it: a laugh, a gasp
  if (sum < 0.1 && level > 0.3) { out.aa = level * 0.5; out.jaw = level * 0.2; open = level; }
  return Math.min(1, open);
}
