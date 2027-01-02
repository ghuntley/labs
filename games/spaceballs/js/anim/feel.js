// How each feeling shows on a face and in the body.
// E(facial shapes, speaking clip, listening clip, head pitch (+ down), body language)
// body: lean (forward), side (tilt), roll (head tilt), sh (shoulders up), g (gesture family), e (energy),
//       dart (restless eyes), blink (rate), wag (tail), ears (+ up, - down), shake, bob, away (looks aside)
const E = (face, say = 'say', hear = 'listen', pitch = 0, b = {}) => ({ face, say, hear, pitch, b });
export const FEELINGS = {
  calm: E({ smile: 0.08 }, 'sayCalm', 'hearCalm', 0, { g: 'calm', e: 0.5 }),
  dry: E({ blink: 0.28, smirk: 0.18, squint: 0.25 }, 'sayCool', 'hearCalm', 0.02, { g: 'dry', e: 0.3, blink: 0.5 }),
  wry: E({ smirk: 1, squint: 0.2 }, 'sayCool', 'listen', -0.02, { g: 'wry', e: 0.6, roll: 0.08 }),
  jokey: E({ smile: 0.8, grin: 0.35, smirk: 0.3, brow: 0.4 }, 'say2', 'hearGlad', -0.03, { g: 'joke', e: 0.9, roll: 0.08, wag: 0.6 }),
  warm: E({ smile: 0.65, brow: 0.15 }, 'sayCalm', 'hearCalm', 0.02, { g: 'warm', e: 0.6, roll: 0.1, lean: 0.05, wag: 0.5 }),
  tender: E({ smile: 0.4, sad: 0.35, blink: 0.15 }, 'sayCalm', 'hearCalm', 0.04, { g: 'warm', e: 0.35, roll: 0.14, lean: 0.06, wag: 0.3 }),
  joy: E({ smile: 1, grin: 0.5, brow: 0.5 }, 'sayExcited', 'hearGlad', -0.06, { g: 'joy', e: 1, lean: -0.05, bob: 0.4, wag: 1, ears: 1 }),
  excite: E({ smile: 0.8, wide: 0.7, grin: 0.4, brow: 0.6 }, 'sayExcited', 'hearGlad', -0.04, { g: 'joy', e: 1.2, lean: 0.08, bob: 1, wag: 1, ears: 1 }),
  triumph: E({ smile: 0.8, grin: 0.5, frown: 0.2, brow: 0.3 }, 'sayProud', 'hearGlad', -0.12, { g: 'triumph', e: 1, lean: -0.1, wag: 1, ears: 1 }),
  smug: E({ smirk: 1, smile: 0.25, blink: 0.25 }, 'sayProud', 'hearProud', -0.12, { g: 'smug', e: 0.5, lean: -0.08, roll: 0.06 }),
  sly: E({ smirk: 0.9, frown: 0.4, squint: 0.5 }, 'sayCool', 'listen', 0.08, { g: 'sly', e: 0.5, lean: 0.1, dart: 1.5, ears: -0.3 }),
  pompous: E({ smirk: 0.5, blink: 0.35, brow: 0.6, pout: 0.15 }, 'sayProud', 'hearProud', -0.18, { g: 'pomp', e: 0.8, lean: -0.14 }),
  menace: E({ frown: 0.9, smirk: 0.45, squint: 0.4, sneer: 0.2 }, 'sayProud', 'seethe', 0.14, { g: 'menace', e: 0.5, lean: 0.12, blink: 0.4, ears: -0.6 }),
  command: E({ frown: 0.7, wide: 0.2 }, 'sayProud', 'listen', -0.05, { g: 'command', e: 1, lean: 0.04, ears: 0.5 }),
  resolve: E({ frown: 0.55, squint: 0.3, mm: 0.4 }, 'sayProud', 'listen', 0.02, { g: 'resolve', e: 0.6, lean: 0.05, blink: 0.6 }),
  annoy: E({ frown: 0.75, sneer: 0.25, squint: 0.4, blink: 0.15 }, 'sayAngry', 'seethe', 0.03, { g: 'annoy', e: 0.7, roll: -0.08, ears: -0.5 }),
  anger: E({ frown: 1, sneer: 0.35, grin: 0.35, wide: 0.25 }, 'sayAngry', 'seethe', 0.05, { g: 'anger', e: 1.2, lean: 0.14, sh: 0.1, ears: -0.8 }),
  outrage: E({ frown: 1, wide: 0.9, sneer: 0.4, jaw: 0.2 }, 'sayAngry', 'seethe', -0.06, { g: 'outrage', e: 1.3, lean: -0.08, sh: 0.15, ears: 0.6 }),
  disgust: E({ sneer: 1, frown: 0.4, squint: 0.4 }, 'sayAngry', 'seethe', -0.08, { g: 'disgust', e: 0.7, lean: -0.14, roll: -0.1, ears: -0.6 }),
  whine: E({ sad: 1, frown: 0.35, pout: 0.3 }, 'saySad', 'fret', -0.06, { g: 'whine', e: 0.9, roll: 0.14, sh: 0.12, bob: 0.5, ears: -1 }),
  panic: E({ wide: 1, sad: 0.6, grin: 0.4, jaw: 0.25 }, 'sayExcited', 'fret', -0.04, { g: 'panic', e: 1.4, sh: 0.2, dart: 3, shake: 0.6, ears: -0.8 }),
  fear: E({ wide: 1, sad: 0.7, ee: 0.3 }, 'sayNervous', 'fret', -0.02, { g: 'fear', e: 0.8, lean: -0.12, sh: 0.2, dart: 2, shake: 0.5, ears: -1 }),
  nervous: E({ sad: 0.55, wide: 0.4, grin: 0.3 }, 'sayNervous', 'fret', 0.04, { g: 'nervous', e: 0.8, sh: 0.1, dart: 2.5, blink: 2, ears: -0.5 }),
  plead: E({ sad: 1, wide: 0.45, pout: 0.2 }, 'saySad', 'hearSad', -0.06, { g: 'plead', e: 0.8, lean: 0.12, roll: 0.12, ears: -0.8 }),
  surprise: E({ wide: 1, brow: 0.8, jaw: 0.35, oo: 0.3 }, 'sayExcited', 'hearGlad', -0.08, { g: 'surprise', e: 1, lean: -0.1, sh: 0.12, ears: 1 }),
  confuse: E({ frown: 0.35, sad: 0.4, smirk: 0.5, squint: 0.2 }, 'sayNervous', 'listen', 0.02, { g: 'confuse', e: 0.6, roll: 0.2 }),
  awe: E({ wide: 0.9, smile: 0.3, brow: 0.6, jaw: 0.25 }, 'sayCalm', 'hearGlad', -0.14, { g: 'awe', e: 0.4, lean: -0.06, blink: 0.4, ears: 0.8 }),
  curious: E({ wide: 0.4, brow: 0.6, smirk: 0.25 }, 'say', 'listen', 0.02, { g: 'curious', e: 0.6, lean: 0.12, roll: 0.18, ears: 1 }),
  think: E({ frown: 0.3, smirk: 0.3, squint: 0.3, pout: 0.2 }, 'sayCalm', 'think', 0.04, { g: 'think', e: 0.4, roll: 0.1, up: 0.6 }),
  relief: E({ smile: 0.5, sad: 0.3, blink: 0.35 }, 'sayCalm', 'hearCalm', -0.08, { g: 'relief', e: 0.4, sh: -0.06, wag: 0.4 }),
  sad: E({ sad: 1, blink: 0.15 }, 'saySad', 'hearSad', 0.14, { g: 'sad', e: 0.3, lean: 0.1, sh: -0.05, ears: -1 }),
  weary: E({ sad: 0.5, blink: 0.4 }, 'saySad', 'mourn', 0.1, { g: 'weary', e: 0.25, lean: 0.12, sh: -0.08, blink: 0.6, ears: -0.7 }),
  sleepy: E({ blink: 0.7, sad: 0.2 }, 'sayCalm', 'mourn', 0.16, { g: 'sleepy', e: 0.2, lean: 0.08, roll: 0.15, nod: 1, ears: -0.8 }),
  pain: E({ frown: 0.8, sad: 0.7, sneer: 0.5, squint: 0.8, grin: 0.5 }, 'saySad', 'mourn', 0.1, { g: 'pain', e: 0.7, lean: 0.18, sh: 0.15, ears: -1 }),
  flirt: E({ smile: 0.6, smirk: 0.6, blink: 0.25, pout: 0.15 }, 'sayCool', 'hearCalm', 0.06, { g: 'flirt', e: 0.6, roll: 0.16, side: 0.06, blink: 1.6 }),
  solemn: E({ frown: 0.3, sad: 0.35 }, 'sayCalm', 'listen', 0.04, { g: 'solemn', e: 0.3, blink: 0.6 }),
  sneaky: E({ smirk: 0.7, frown: 0.4, squint: 0.4 }, 'sayCalm', 'fret', 0.1, { g: 'sly', e: 0.5, lean: 0.14, sh: 0.12, dart: 2.5 }),
  manic: E({ smile: 1, wide: 1, grin: 0.7, brow: 0.5 }, 'sayExcited', 'hearGlad', -0.04, { g: 'manic', e: 1.5, lean: 0.12, shake: 0.4, bob: 1, blink: 0.3, wag: 1, ears: 1 }),
  hope: E({ smile: 0.45, sad: 0.3, brow: 0.4 }, 'sayCalm', 'listen', -0.06, { g: 'warm', e: 0.5, lean: 0.05, wag: 0.4, ears: 0.6 }),
};
// Older names some callers may still use.
const ALIAS = { bitter: 'annoy', cold: 'dry', tense: 'nervous', dread: 'fear', urgent: 'panic', grief: 'sad', guilt: 'sad' };
for (const [a, b] of Object.entries(ALIAS)) FEELINGS[a] = FEELINGS[b];

export const SHAPES = ['smile', 'smirk', 'frown', 'sad', 'wide', 'sneer', 'blink', 'brow', 'squint', 'grin', 'pout', 'jaw', 'puff'];
const SCALE = [0, 0.65, 1, 1.3], cache = new Map();
export function feeling(m) {
  if (!m || !FEELINGS[m.mood]) return null;
  const key = m.mood + m.k; let f = cache.get(key);
  if (!f) cache.set(key, f = { ...FEELINGS[m.mood], emo: m.mood, k: SCALE[m.k] || 1, open: m.k >= 3 ? 1.25 : m.k === 1 ? 0.8 : 1 });
  return f;
}
// How a listener takes what is said.
const ECHO = { anger: 'nervous', outrage: 'surprise', menace: 'fear', command: 'resolve', disgust: 'annoy', annoy: 'dry', smug: 'annoy', pompous: 'dry', sly: 'think', sneaky: 'think',
  flirt: 'warm', manic: 'confuse', whine: 'weary', plead: 'tender', pain: 'sad', sleepy: 'calm', panic: 'nervous', jokey: 'joy', dry: 'calm', triumph: 'awe', confuse: 'confuse' };
export const echo = m => ECHO[m] || m;

// Lip shapes for an openness and a tone [round, wide, hiss].
export function visemes(open, tone, out = {}, close = 0) {
  const [round, wide, hiss] = tone || [0, 0, 0];
  out.aa = open * Math.max(0.25, 1 - round * 0.55 - wide * 0.4 - hiss * 0.7);
  out.oo = open * round * 0.95; out.ee = open * wide * 0.9;
  out.ff = Math.max(open, hiss * 0.4) * hiss * 0.35; out.ch = Math.max(open, hiss * 0.5) * hiss * 0.7;
  out.mm = close * (1 - Math.min(1, open * 4));
  out.jaw = Math.max(0, open - 0.75) * 1.2 * (1 - round * 0.5);
  return out;
}

// Without a recording, lips follow the letters of the line.
const VOW = { a: [1, 0, 0.1, 0], e: [0.6, 0, 0.8, 0], i: [0.5, 0, 1, 0], o: [0.8, 1, 0, 0], u: [0.6, 1, 0, 0], y: [0.5, 0, 0.8, 0], w: [0.35, 1, 0, 0],
  m: [0, 0, 0, 0], b: [0, 0, 0, 0], p: [0, 0, 0, 0], f: [0.2, 0, 0, 1], v: [0.2, 0, 0, 1], s: [0.25, 0, 0.4, 1], z: [0.25, 0, 0.4, 1], c: [0.3, 0, 0.3, 0.6], j: [0.3, 0.4, 0, 0.8] };
const FILL = 'well now that is quite something to behold my friend ';
export function readLips(text, t, dur, out) {
  let s = text || FILL, u;
  if (!text || dur > 600) u = (t * 14) % s.length; else u = Math.min(s.length - 0.001, (t / Math.max(0.2, dur * 0.95)) * s.length);
  const i = Math.floor(u), ch = s[i].toLowerCase(), nx = (s[i + 1] || ' ').toLowerCase();
  const gap = c => !/[a-z0-9]/.test(c);
  if (gap(ch)) { out.open = ch === ' ' ? 0.15 : 0; out.close = 0; return out; }
  const v = VOW[ch] || (VOW[nx] && VOW[nx][0] > 0.4 ? [0.4, VOW[nx][1] * 0.6, VOW[nx][2] * 0.6, 0] : [0.35, 0, 0.3, 0]);
  out.open = v[0] * (0.75 + 0.25 * Math.sin(t * 3.1)); out.tone[0] = v[1]; out.tone[1] = v[2]; out.tone[2] = v[3]; out.close = v[0] === 0 ? 1 : 0;
  return out;
}
