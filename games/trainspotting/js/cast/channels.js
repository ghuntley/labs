// The movements a face can make. face.js weighs them each frame; skin.js shows them on whatever head is worn.
// Names follow the common ARKit set, with L (the character's own left, +X) and R. Weights run 0..1.
//
// Calibration at weight 1:
//   jawOpen      a wide yawn, incisors about 35-40 mm apart. Speech uses 0.1-0.4, shouts reach 0.6.
//   eyeBlink     fully closed, over any other eye shape.
//   mouthClose   seals the lips in proportion to jawOpen, and is only sent with it (M, B, P).
//   mouthFunnel  an open O.  mouthPucker  a tight forward purse.  mouthRollLower  lower lip under the upper teeth (F, V).
//   tongueUp     tip to the ridge behind the teeth (L, T, D, N).  tongueOut  tip between the teeth (TH).
//   eyeLookUp, eyeLookDown  lids following 0.35 rad of gaze. The eyeballs themselves turn with `f.gaze`.
//   Everything else is a strong but natural maximum. Lips touch at rest.

const L = s => s.trim().split(/\s+/);
const both = s => L(s).flatMap(n => [n + 'L', n + 'R']);

// Every head that speaks has these.
export const CORE = [
  ...L('jawOpen mouthClose mouthFunnel mouthPucker mouthRollLower browInnerUp'),
  ...both('eyeBlink eyeWide eyeSquint browDown browOuterUp cheekSquint noseSneer mouthSmile mouthFrown mouthStretch mouthPress mouthUpperUp mouthLowerDown'),
];
// Leading heads have these as well.
export const EXTRA = [
  ...L('jawForward jawLeft jawRight mouthLeft mouthRight mouthRollUpper mouthShrugUpper mouthShrugLower cheekPuff tongueUp tongueOut nostrilDilate'),
  ...both('mouthDimple eyeLookUp eyeLookDown'),
];
export const CHANNELS = [...CORE, ...EXTRA];

// The older, mixed shapes, and roughly what they are made of. `f.gaze` is [yaw, pitch] in radians:
// +yaw turns toward the character's left, +pitch looks down.
export const LEGACY = {
  talk: { jawOpen: 0.5, mouthUpperUp: 0.2 },
  oo: { jawOpen: 0.15, mouthFunnel: 0.8, mouthPucker: 0.4 },
  ee: { jawOpen: 0.15, mouthStretch: 0.6, mouthUpperUp: 0.2, mouthLowerDown: 0.3 },
  blink: { eyeBlink: 1 },
  smile: { mouthSmile: 0.9, cheekSquint: 0.7, eyeSquint: 0.4 },
  sad: { browInnerUp: 0.8, mouthFrown: 0.7, mouthShrugLower: 0.3, eyeBlink: 0.15 },
  angry: { browDown: 1, eyeSquint: 0.6, mouthFrown: 0.4, noseSneer: 0.3, mouthPress: 0.3 },
  fear: { eyeWide: 0.9, browInnerUp: 0.6, browOuterUp: 0.6, mouthStretch: 0.5 },
  brow: { browOuterUp: 0.8, browInnerUp: 0.5, eyeWide: 0.4 },
};

const side = (W, n) => (W[n] ?? ((W[n + 'L'] || 0) + (W[n + 'R'] || 0)) / 2);

// Older shapes into channels. Adds into `out`.
export function expand(W, out = {}) {
  for (const k in LEGACY) {
    const w = W[k]; if (!w) continue; const mix = LEGACY[k];
    for (const n in mix) {
      const v = mix[n] * w;
      if (CORE.includes(n) || EXTRA.includes(n)) out[n] = Math.min(1, (out[n] || 0) + v);
      else for (const s of 'LR') out[n + s] = Math.min(1, (out[n + s] || 0) + v);
    }
  }
  return out;
}

// Channels back into the older shapes, for heads that have only those.
export function reduce(W, out = {}) {
  const jaw = side(W, 'jawOpen'), seal = side(W, 'mouthClose'), round = Math.max(side(W, 'mouthFunnel'), side(W, 'mouthPucker'));
  const wide = side(W, 'mouthStretch'), eyes = side(W, 'eyeWide'), down = side(W, 'browDown'), inner = side(W, 'browInnerUp'), outer = side(W, 'browOuterUp');
  const open = Math.max(0, jaw - seal * jaw);
  out.oo = Math.min(1, round * 1.1);
  out.ee = Math.min(1, wide * 1.2 * Math.min(1, open * 8) * (1 - eyes));
  out.talk = Math.min(1, open * 2 * (1 - 0.5 * out.oo) * (1 - 0.4 * out.ee));
  out.blink = side(W, 'eyeBlink');
  out.smile = Math.min(1.1, side(W, 'mouthSmile') * 1.1);
  out.angry = Math.min(1.1, down);
  out.sad = Math.min(1.1, Math.max(side(W, 'mouthFrown') * 1.2 - down * 0.5, inner - outer - eyes) );
  out.fear = Math.min(1.1, Math.max(0, eyes * 1.1 - outer * 0.4 - down * 0.5));
  out.brow = Math.min(1.1, outer * 1.2);
  return out;
}
