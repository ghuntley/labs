// Tuning of how characters look. Distances in metres, times in seconds, angles in radians.
export const LOOK = {
  // Levels of detail of a head, by material tier (min, low, medium, high): the finest allowed, and where coarser ones take over.
  finest: [2, 1, 1, 0],
  midM: [0, 0, 0, 4.5],
  coarseM: [0, 6, 9, 12],
  fuzzM: [0, 2.5, 4, 7],       // lashes and brows are drawn nearer than this
  mouthM: [0, 6, 9, 14],
  hairShare: [0, 0.3, 0.5, 1], // share of hair cards drawn
  hairFarShare: 0.4,           // and of those beyond midM
  faceStep: 0.004,             // smallest change of a weight that redraws a face
  // skin
  scatter: 1.0, through: 0.9, poreK: 0.3, poreTile: 30, relief: 0.8, wrinkle: 1.0,
  skinF0: 0.028, lobe2: 0.15, aoK: 0.85, aoDirect: 0.35, fuzzSheen: 0.25, rim: 0.7,
  // eyes
  irisR: 0.41, irisMute: 0.45, pupil: 0.36, white: 1.05, glint: 1.0, gazeMaxRad: 0.5, lookRad: 0.35, eyeSinkM: 0.0015,
  // mouth
  mouthLight: 0.9, mouthDirect: 0.6, partAt: 0.2, // jaw opening at which the lips have fully left the teeth
  // hair
  fibreM: 1.8, fibreHeads: 2, fibreShare: 1, fibreCover: 1.4, // single strands nearer than this, on the nearest few; share grown; gain on their coverage
  hairCut: 0.42, hairCore: 0.8, hairDither: 0.8, hairShine: 1.0, hairStiff: 70, hairDamp: 8, hairSwayM: 0.03,
  lidRest: 0.1,                // the share of a blink performers hold at rest (move/tuning.js)
  // older mixed expressions, as this rig shows them
  legacyJaw: 0.8,
};
