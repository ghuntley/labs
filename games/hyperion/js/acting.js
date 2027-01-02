// How each directed feeling shows on a face and in the body. Pure logic; gfx/actors.js applies it.
import { MOODS } from './moods.js';
import { T } from './tuning.js';

// emotion: [facial shapes, speaking gesture, listening pose, head pitch (+ down)]
const E = (face, say = 'say', hear = 'listen', pitch = 0) => ({ face, say, hear, pitch });
export const FEELINGS = {
  warm: E({ smile: 0.55 }, 'sayCalm'), joy: E({ smile: 1 }, 'sayExcited', 'listen', -0.04), excite: E({ smile: 0.7, wide: 0.5 }, 'sayExcited'),
  triumph: E({ smile: 0.7, frown: 0.2 }, 'sayProud', 'listen', -0.08), joke: E({ smile: 0.75, smirk: 0.3 }, 'say2'), wry: E({ smirk: 0.9 }, 'sayProud'),
  smug: E({ smirk: 1, smile: 0.2 }, 'sayProud', 'listen', -0.08), sly: E({ smirk: 0.8, frown: 0.35 }, 'sayCalm'),
  hope: E({ smile: 0.4, sad: 0.25 }, 'sayCalm', 'listen', -0.04), relief: E({ smile: 0.45, sad: 0.2, blink: 0.2 }, 'sayCalm'),
  awe: E({ wide: 0.8, smile: 0.2 }, 'sayCalm', 'listen', -0.08), surprise: E({ wide: 1 }, 'sayExcited', 'fret', -0.05), curious: E({ wide: 0.4, smirk: 0.2 }, 'say'),
  think: E({ frown: 0.25 }, 'sayCalm', 'think', 0.04), confuse: E({ frown: 0.35, sad: 0.4, smirk: 0.2 }, 'sayNervous'),
  anger: E({ frown: 1, sneer: 0.4 }, 'sayAngry', 'seethe', 0.06), annoy: E({ frown: 0.7, sneer: 0.2 }, 'sayAngry', 'seethe'),
  disgust: E({ sneer: 1 }, 'sayAngry', 'seethe', -0.05), bitter: E({ frown: 0.5, sneer: 0.4, sad: 0.3 }, 'saySad', 'seethe'),
  menace: E({ frown: 0.8, smirk: 0.4 }, 'sayProud', 'seethe', 0.08), command: E({ frown: 0.6 }, 'sayProud', 'listen', -0.03),
  resolve: E({ frown: 0.45 }, 'sayProud'), cold: E({ frown: 0.3, blink: 0.15 }, 'sayCalm'), solemn: E({ frown: 0.25, sad: 0.3 }, 'sayCalm', 'listen', 0.03),
  tense: E({ frown: 0.45, wide: 0.3 }, 'sayNervous', 'fret'), dread: E({ wide: 0.5, sad: 0.5 }, 'sayCalm', 'fret'),
  nervous: E({ sad: 0.5, wide: 0.4 }, 'sayNervous', 'fret'), fear: E({ wide: 1, sad: 0.6 }, 'sayNervous', 'fret', -0.04),
  urgent: E({ wide: 0.5, frown: 0.5 }, 'sayExcited', 'fret'), plead: E({ sad: 0.9, wide: 0.3 }, 'saySad', 'mourn'),
  pain: E({ frown: 0.7, sad: 0.7, sneer: 0.4, blink: 0.4 }, 'saySad', 'mourn', 0.08), sad: E({ sad: 1 }, 'saySad', 'mourn', 0.08),
  grief: E({ sad: 1, frown: 0.35, blink: 0.25 }, 'saySad', 'mourn', 0.12), guilt: E({ sad: 0.8, frown: 0.2 }, 'saySad', 'mourn', 0.12),
  weary: E({ sad: 0.5, blink: 0.3 }, 'saySad', 'mourn', 0.06), tender: E({ smile: 0.35, sad: 0.3 }, 'sayCalm'),
  calm: E({}, 'sayCalm'), flat: E({}, 'stand', 'stand'),
};
export const SHAPES = ['smile', 'smirk', 'frown', 'sad', 'wide', 'sneer', 'blink'];
const SCALE = [0, 0.6, 0.9, 1.15];
const cache = new Map();

export function parseMood(tag) {
  if (!tag) return null;
  let m = cache.get(tag);
  if (!m) {
    const [, emo, k, how] = /^([a-z]+)([123])([qlh]?)$/.exec(tag) || [];
    if (!FEELINGS[emo]) return null;
    m = { ...FEELINGS[emo], emo, k: SCALE[k], open: how === 'q' ? 0.7 : how === 'l' ? 1.3 : 1 };
    if (how === 'h') m.face = { ...m.face, smile: 1 };
    cache.set(tag, m);
  }
  return m;
}
// The feeling directed for clip `id`, `t` seconds in.
export function moodAt(id, t = 0) {
  const m = MOODS[id];
  if (!Array.isArray(m)) return parseMood(m);
  let tag = m[0][1]; for (const [at, x] of m) if (t >= at - 0.05) tag = x;
  return parseMood(tag);
}

// The colour of the sound over a clip, for shaping the lips: per frame [round, wide, hiss] in 0..1.
// Energy in three bands tells an "oo" from an "ee" from an "s". Brightness is judged against the clip's own
// range, so that a deep voice is not taken for one long "oo".
export function toneTrack(buf) {
  if (buf.tone || !buf.getChannelData) return buf.tone || null;
  const x = buf.getChannelData(0), sr = buf.sampleRate, n = Math.max(1, Math.round(sr / T.mouthHz)), m = Math.ceil(x.length / n);
  const a1 = 1 - Math.exp(-2 * Math.PI * 700 / sr), a2 = 1 - Math.exp(-2 * Math.PI * 2800 / sr);
  const out = new Float32Array(m * 3), bright = new Float32Array(m), hiss = new Float32Array(m), e = new Float32Array(m); let l1 = 0, l2 = 0;
  for (let i = 0; i < m; i++) {
    let lo = 0, mid = 0, hi = 0;
    for (let j = i * n, end = Math.min(x.length, j + n); j < end; j++) {
      const v = x[j]; l1 += (v - l1) * a1; l2 += (v - l2) * a2;
      const b = l2 - l1, c = v - l2; lo += l1 * l1; mid += b * b; hi += c * c;
    }
    e[i] = lo + mid + hi; bright[i] = Math.log((mid + 1e-9) / (lo + 1e-9)); hiss[i] = hi / (e[i] + 1e-9);
  }
  const top = Float32Array.from(e).sort()[Math.floor(m * 0.95)] || 1;
  const voiced = Array.from(bright).filter((_, i) => e[i] > top * 0.03 && hiss[i] < 0.3).sort((p, q) => p - q);
  const mid = voiced.length ? voiced[voiced.length >> 1] : -2.5;
  const spread = Math.min(1.2, Math.max(0.5, voiced.length ? (voiced[Math.floor(voiced.length * 0.85)] - voiced[Math.floor(voiced.length * 0.15)]) / 2 : 1));
  for (let i = 0; i < m; i++) {
    if (e[i] < top * 0.005) continue;
    const z = (bright[i] - mid) / spread, h = clamp01((hiss[i] - 0.15) / 0.35);
    out[i * 3] = clamp01((-z - 0.3) / 1.2) * (1 - h);
    out[i * 3 + 1] = clamp01((z - 0.3) / 1.2) * (1 - h);
    out[i * 3 + 2] = h;
  }
  return (buf.tone = out);
}
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export function toneAt(track, t, out = [0, 0, 0]) {
  const i = Math.floor((t + T.mouthLeadS) * T.mouthHz) * 3;
  if (!track || i < 0 || i + 2 >= track.length) { out[0] = out[1] = out[2] = 0; return out; }
  out[0] = track[i]; out[1] = track[i + 1]; out[2] = track[i + 2]; return out;
}

// Lip shapes for an openness and a tone.
export function visemes(open, tone, out = {}) {
  const [round, wide, hiss] = tone || [0, 0, 0];
  out.aa = open * Math.max(0.3, 1 - round * 0.45 - wide * 0.35 - hiss * 0.5);
  out.oo = open * round * 0.8; out.ee = open * wide * 0.8; out.ff = Math.max(open, hiss * 0.4) * hiss * 0.7;
  return out;
}
