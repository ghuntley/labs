// How each feeling shows on a face and in the body.
// emotion: [facial shapes, speaking gesture, listening pose, head pitch (+ down)]
const E = (face, say = 'say', hear = 'listen', pitch = 0) => ({ face, say, hear, pitch });
export const FEELINGS = {
  warm: E({ smile: 0.55 }, 'sayCalm'), joy: E({ smile: 1 }, 'sayExcited', 'listen', -0.04), excite: E({ smile: 0.7, wide: 0.5 }, 'sayExcited'),
  triumph: E({ smile: 0.7, frown: 0.2 }, 'sayProud', 'listen', -0.08), jokey: E({ smile: 0.75, smirk: 0.3 }, 'say2'), wry: E({ smirk: 0.9 }, 'sayProud'),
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
  calm: E({}, 'sayCalm'), dry: E({ blink: 0.2, smirk: 0.15 }, 'sayCalm'),
  pompous: E({ smirk: 0.6, blink: 0.2 }, 'sayProud', 'listen', -0.1), outrage: E({ frown: 1, wide: 0.7, sneer: 0.3 }, 'sayAngry', 'seethe', -0.04),
  whine: E({ sad: 0.9, frown: 0.3 }, 'saySad', 'fret'), panic: E({ wide: 1, sad: 0.6 }, 'sayExcited', 'fret'),
  sleepy: E({ blink: 0.6 }, 'sayCalm', 'listen', 0.08), flirt: E({ smile: 0.6, smirk: 0.5, blink: 0.2 }, 'sayCalm'),
  sneaky: E({ smirk: 0.6, frown: 0.4 }, 'sayCalm', 'listen', 0.06), manic: E({ smile: 1, wide: 0.9 }, 'sayExcited'),
};
export const SHAPES = ['smile', 'smirk', 'frown', 'sad', 'wide', 'sneer', 'blink'];
const SCALE = [0, 0.6, 0.95, 1.25], cache = new Map();
export function feeling(m) {
  if (!m || !FEELINGS[m.mood]) return null;
  const key = m.mood + m.k; let f = cache.get(key);
  if (!f) cache.set(key, f = { ...FEELINGS[m.mood], emo: m.mood, k: SCALE[m.k] || 1, open: m.k >= 3 ? 1.25 : m.k === 1 ? 0.8 : 1 });
  return f;
}
// Lip shapes for an openness and a tone.
export function visemes(open, tone, out = {}) {
  const [round, wide, hiss] = tone || [0, 0, 0];
  out.aa = open * Math.max(0.3, 1 - round * 0.45 - wide * 0.35 - hiss * 0.5);
  out.oo = open * round * 0.8; out.ee = open * wide * 0.8; out.ff = Math.max(open, hiss * 0.4) * hiss * 0.7;
  return out;
}
