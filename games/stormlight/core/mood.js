// What a face shows while a line is spoken. Voice packs carry the director's
// mood for each line; lines without one are read from their words.
import { clamp, hash } from './util.js';

// [smile, frown, sorrow, raise] for each mood, in the order packs number them.
export const MOODS = [
  ['calm', 0, 0, 0, 0],
  ['smile', 0.75, 0, 0, 0.1],
  ['smirk', 0.45, 0.25, 0, 0.15],
  ['anger', 0, 1, 0, 0],
  ['stern', 0, 0.55, 0, 0],
  ['sorrow', 0, 0, 0.9, 0],
  ['worry', 0, 0.15, 0.6, 0.25],
  ['wonder', 0.25, 0, 0, 0.85],
  ['curious', 0.1, 0, 0, 0.5],
  ['fear', 0, 0, 0.6, 0.7],
  ['surprise', 0, 0, 0.1, 1],
  ['warm', 0.45, 0, 0.1, 0.1],
  ['pain', 0, 0.7, 0.6, 0],
  ['puzzled', 0, 0.3, 0.2, 0.4],
  ['weary', 0, 0.1, 0.4, 0],
];
const NAMES = ['smile', 'frown', 'sorrow', 'raise'];
/** Packs store mood * 4 + intensity (1 to 3), plus 128 for a thought that is heard but not spoken. */
export const moodCode = (name, k = 2, thought = false) => (Math.max(0, MOODS.findIndex(m => m[0] === name)) * 4 + clamp(k, 1, 3)) | (thought ? 128 : 0);
export const isThought = code => !!(code & 128);

export function expression(code, gain = 1) {
  code &= 127;
  const M = MOODS[code >> 2] || MOODS[0], s = [0, 0.55, 0.85, 1.1][code & 3] * gain, e = {};
  NAMES.forEach((n, i) => { if (M[i + 1]) e[n] = Math.min(1, M[i + 1] * s); });
  return e;
}

const WORDS = [
  ['sorrow', /\b(sorry|died|dead|death|lost|mourn|grief|forgive|miss (him|her|them)|failed)\b/i],
  ['anger', /\b(damn|traitor|kill you|how dare|liar|coward|bastard|storms take)\b/i],
  ['fear', /\b(run|help|hurry|look out|flee)\b.*!/i],
  ['smile', /\b(thank|welcome|glad|wonderful|friend|beautiful|delight|ha)\b/i],
  ['worry', /\b(afraid|worried|danger|careful|what if)\b/i],
];
/** A guess for lines that carry no direction. */
export function guessMood(text = '') {
  for (const [n, r] of WORDS) if (r.test(text)) return moodCode(n, /!/.test(text) ? 2 : 1);
  if (/!\s*$/.test(text)) return moodCode('stern', 2);
  if (/\?\s*$/.test(text)) return moodCode('curious', 1);
  return 0;
}

/** Mouth shape for a moment of speech. `level` is loudness and `tone` brightness, both 0 to 1. */
export function lips(level, tone, gain = 1, out = [0, 0, 0]) {
  const l = clamp(level * gain, 0, 1), t = clamp(tone, 0, 1);
  out[0] = l * (0.95 - t * 0.35); out[1] = l * (1 - t) * 0.6; out[2] = l * t * 0.6;
  return out;
}
/** Mouth movement for unspoken text. */
export function mime(t) { const s = Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3 + 1) * 0.35 + Math.sin(t * 2.1) * 0.3; return clamp(s, 0, 0.8); }

export const ENV_RATE = 50;
/** Loudness and brightness of a clip, fifty times a second, scaled to the clip's own level. */
export function envelope(d, sr) {
  const hop = Math.max(1, Math.floor(sr / ENV_RATE)), n = Math.ceil(d.length / hop), lv = new Float32Array(n), tn = new Float32Array(n), k = Math.max(1, Math.round(sr / 12000));
  for (let f = 0; f < n; f++) {
    let s = 0, z = 0, c = 0; const a = f * hop, e = Math.min(d.length, a + hop);
    for (let i = a; i < e; i += k) { s += d[i] * d[i]; c++; if (i >= k && (d[i] > 0) !== (d[i - k] > 0)) z++; }
    lv[f] = c ? Math.sqrt(s / c) : 0; tn[f] = c ? clamp((z / c - 0.05) / 0.2, 0, 1) : 0.5;
  }
  const top = Math.max(0.02, Float32Array.from(lv).sort()[Math.floor(n * 0.92)] || 0);
  for (let f = 0; f < n; f++) lv[f] = clamp((lv[f] / top - 0.12) / 0.9, 0, 1);
  return { lv, tn };
}

// How the body carries each mood: [quiet lines, strong lines].
const GESTURES = {
  calm: [['explain', 'quiet', 'reason', 'explain'], ['reason', 'explain', 'present']],
  smile: [['explain', 'reason', 'present'], ['talk', 'present', 'reason']],
  smirk: [['shrug', 'folded', 'explain'], ['shrug', 'present', 'folded']],
  anger: [['urge', 'folded', 'point'], ['urge', 'point', 'talk']],
  stern: [['command', 'explain', 'folded'], ['urge', 'command', 'point']],
  sorrow: [['quiet', 'grieve', 'heart'], ['grieve', 'plead', 'heart']],
  worry: [['reason', 'quiet', 'explain'], ['plead', 'reason', 'urge']],
  wonder: [['wonder', 'explain'], ['wonder', 'present']],
  curious: [['explain', 'muse', 'quiet'], ['reason', 'explain']],
  fear: [['recoil', 'quiet'], ['recoil', 'plead']],
  surprise: [['recoil', 'shrug'], ['recoil', 'wonder']],
  warm: [['heart', 'explain', 'quiet'], ['heart', 'reason', 'present']],
  pain: [['grieve', 'heart'], ['grieve', 'plead']],
  puzzled: [['muse', 'shrug'], ['shrug', 'muse']],
  weary: [['quiet', 'grieve', 'explain'], ['grieve', 'quiet']],
};
// The way someone stands while listening, and how they speak from that stance.
const STANCES = { stand: 'explain', clasp: 'quiet', behind: 'command', fold: 'folded', hip: 'explain', akimbo: 'reason', ponder: 'muse' };
const BEARING = {
  stern: ['behind', 'fold', 'behind', 'akimbo'], gentle: ['clasp', 'stand', 'clasp', 'ponder'], easy: ['hip', 'stand', 'akimbo', 'fold'], any: ['stand', 'clasp', 'fold', 'behind', 'hip', 'stand'],
};
export const POSES = [...new Set([...Object.keys(STANCES), ...Object.values(STANCES), ...Object.values(GESTURES).flat(2), 'bowed', 'drift'])];

/** The stance a person habitually takes. `bearing` is stern, gentle, easy or any. */
export function stance(name = '', bearing = 'any') { const L = BEARING[bearing] || BEARING.any; return L[hash('stance:' + name) % L.length]; }

/** The gesture that goes with a spoken line. The same line is always carried the same way. */
export function gesture(code, line = '', rest = 'stand') {
  code &= 127; const k = code & 3, G = GESTURES[(MOODS[code >> 2] || MOODS[0])[0]], h = hash(line);
  const own = STANCES[rest] || 'explain';
  if (line.length < 18 && k < 3) return own;
  if (k < 2 && h % 3 === 0) return own;
  const L = G[k >= 3 || (k === 2 && h % 2) ? 1 : 0]; return L[(h >>> 3) % L.length];
}
