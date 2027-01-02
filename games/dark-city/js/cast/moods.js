// Faces for every mood in MOODS, mixed from the shapes of the shared head.
// Shorthands: smile, browUp (both sides). Extra keys read by the figure: nod, tilt, turn (head carriage, radians),
// gaze (how steadily the eyes hold; <1 wanders), down (eyes lowered), still (fewer blinks), open (resting jaw).
const M = (o) => {
  const r = { ...o };
  if (r.smile) { r.smileL = (r.smileL || 0) + r.smile; r.smileR = (r.smileR || 0) + r.smile; delete r.smile; }
  if (r.browUp) { r.browUpL = (r.browUpL || 0) + r.browUp; r.browUpR = (r.browUpR || 0) + r.browUp; delete r.browUp; }
  return r;
};

export const MOODS = {
  calm: M({ smile: 0.06 }),
  flat: M({ blink: 0.12, press: 0.15, still: 0.6 }),
  curious: M({ browUpL: 0.6, browUpR: 0.25, wide: 0.2, smile: 0.1, tilt: 0.1, aa: 0.06 }),
  earnest: M({ browIn: 0.45, browUp: 0.15, wide: 0.15, nod: 0.04 }),
  warm: M({ smile: 0.45, browIn: 0.15, squint: 0.15, tilt: 0.05 }),
  hopeful: M({ smile: 0.3, browUp: 0.35, browIn: 0.3, wide: 0.2, nod: -0.05 }),
  relieved: M({ smile: 0.35, browIn: 0.4, blink: 0.25, aa: 0.12, nod: -0.06 }),
  smile: M({ smile: 0.8, squint: 0.25, browUp: 0.1 }),
  amused: M({ smile: 0.6, smileL: 0.15, browUp: 0.25, squint: 0.25, aa: 0.08 }),
  playful: M({ smile: 0.55, smileR: 0.25, browUpR: 0.6, tilt: 0.12, squint: 0.1 }),
  wry: M({ smileL: 0.6, smileR: 0.1, browUpL: 0.55, browDown: 0.15, squint: 0.2, press: 0.15 }),
  smug: M({ smileR: 0.6, smileL: 0.25, blink: 0.25, browUpR: 0.35, nod: -0.1 }),
  joy: M({ smile: 1, squint: 0.35, browUp: 0.35, aa: 0.25, ee: 0.3 }),
  tender: M({ smile: 0.3, browIn: 0.4, blink: 0.18, tilt: 0.1 }),
  whisper: M({ browIn: 0.25, browDown: 0.15, oo: 0.15, nod: 0.08, squint: 0.15 }),
  wistful: M({ smile: 0.18, browIn: 0.55, blink: 0.15, tilt: 0.08, gaze: 0.5, turn: 0.12 }),
  sad: M({ frown: 0.6, browIn: 0.85, blink: 0.2, nod: 0.12, down: 0.5 }),
  weary: M({ frown: 0.25, browIn: 0.35, blink: 0.38, nod: 0.1, aa: 0.05 }),
  guilty: M({ frown: 0.4, browIn: 0.7, press: 0.35, nod: 0.14, down: 0.7, gaze: 0.4 }),
  pleading: M({ browIn: 1, browUp: 0.3, frown: 0.45, wide: 0.3, aa: 0.12, nod: 0.05 }),
  grief: M({ frown: 0.9, browIn: 1, squint: 0.55, stretch: 0.4, sneer: 0.15, aa: 0.15, nod: 0.15 }),
  pain: M({ squint: 0.85, browDown: 0.6, browIn: 0.5, sneer: 0.5, stretch: 0.7, aa: 0.2 }),
  firm: M({ browDown: 0.4, press: 0.5, squint: 0.15, still: 0.5 }),
  stern: M({ browDown: 0.65, frown: 0.4, press: 0.5, squint: 0.25, nod: 0.06 }),
  cold: M({ blink: 0.2, frown: 0.2, press: 0.3, browDown: 0.15, still: 1, nod: -0.03 }),
  menace: M({ browDown: 0.7, squint: 0.3, smileL: 0.3, sneerL: 0.25, nod: 0.12, still: 1 }),
  defiant: M({ browDown: 0.55, press: 0.5, wide: 0.2, frown: 0.2, nod: -0.1 }),
  irritated: M({ browDown: 0.55, squint: 0.3, press: 0.4, sneerL: 0.25, frown: 0.2 }),
  angry: M({ browDown: 1, squint: 0.35, sneer: 0.45, frown: 0.5, stretch: 0.3, wide: 0.2, nod: 0.08 }),
  furious: M({ browDown: 1, wide: 0.5, sneer: 0.7, stretch: 0.55, frown: 0.4, aa: 0.35, squint: 0.2, nod: 0.1 }),
  contempt: M({ sneerL: 0.7, smileL: 0.2, frown: 0.3, blink: 0.25, browDown: 0.25, nod: -0.1, turn: 0.1 }),
  bitter: M({ frown: 0.6, sneerL: 0.4, browDown: 0.4, press: 0.4, squint: 0.3 }),
  anxious: M({ browIn: 0.7, wide: 0.3, press: 0.3, stretch: 0.2, gaze: 0.3 }),
  tense: M({ browDown: 0.35, browIn: 0.35, press: 0.6, wide: 0.25, stretch: 0.15 }),
  urgent: M({ browUp: 0.4, browIn: 0.5, wide: 0.5, aa: 0.15, nod: 0.05 }),
  fear: M({ browIn: 0.9, browUp: 0.45, wide: 0.85, stretch: 0.55, aa: 0.2, nod: -0.04 }),
  panic: M({ browIn: 1, browUp: 0.8, wide: 1, stretch: 0.9, jaw: 0.6, gaze: 0.2 }),
  surprise: M({ browUp: 1, wide: 0.75, jaw: 0.4, oh: 0.25 }),
  awe: M({ browUp: 0.7, browIn: 0.25, wide: 0.5, jaw: 0.35, smile: 0.12, nod: -0.1, still: 0.7 }),
  proud: M({ smile: 0.35, browUp: 0.2, press: 0.2, blink: 0.1, nod: -0.12 }),
  solemn: M({ frown: 0.25, browIn: 0.25, browDown: 0.15, press: 0.35, blink: 0.12, nod: 0.06, still: 0.6 }),
  confused: M({ browUpL: 0.7, browDown: 0.4, browIn: 0.3, squint: 0.2, frown: 0.2, aa: 0.1, tilt: 0.14 }),
  eerie: M({ wide: 0.7, smile: 0.35, smileL: 0.2, still: 1, tilt: 0.16, browUp: 0.1 }),
  manic: M({ smile: 0.3, smileL: 0.2, wide: 0.9, browUpL: 0.4, browUpR: 0.5, browIn: 0.9, stretch: 0.6, aa: 0.3, sneer: 0.2, gaze: 0.3, tilt: -0.1 }),
  // not in the shared list, used by poses
  asleep: M({ blink: 1, aa: 0.08, still: 1 }),
  strain: M({ browDown: 0.9, squint: 0.6, sneer: 0.5, stretch: 0.7, press: 0.3 }),
};
// How far each shape is carried in a mood: smiles read faintly on these faces, and wide eyes soon stare.
export const GAIN = { smileL: 1.3, smileR: 1.3, wide: 0.7, browDown: 1.1, browIn: 1.1, stretch: 0.85 };
export const CARRIAGE = ['nod', 'tilt', 'turn', 'gaze', 'down', 'still'];
