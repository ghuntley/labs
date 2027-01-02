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
  scatter: 1.0, through: 0.35, poreK: 0.4, poreTile: 30, relief: 0.85, wrinkle: 1.0, blood: 0.6,
  skinF0: 0.028, lobe2: 0.18, aoK: 0.75, aoDirect: 0.25, fuzzSheen: 0.12, rim: 0.6,
  // eyes
  irisR: 0.43, irisMute: 0.5, pupil: 0.36, white: 0.8, glint: 1.0, lidCover: 0.24, gazeMaxRad: 0.5, lookRad: 0.35, eyeSinkM: 0.0015,
  // mouth
  mouthLight: 0.85, mouthDirect: 0.5, partAt: 0.22, // jaw opening at which the lips have fully left the teeth
  // hair
  fibreM: 1.8, fibreHeads: 2, fibreShare: 1, fibreCover: 1.4, // single strands nearer than this, on the nearest few; share grown; gain on their coverage
  hairCut: 0.42, hairCore: 0.8, hairDither: 0.8, hairShine: 1.0, hairStiff: 70, hairDamp: 8, hairSwayM: 0.03,
  lidRest: 0.06,               // how much of the droop performers hold at rest (0.1 in move/tuning.js) is taken back out
  // older mixed expressions, as this rig shows them
  legacyJaw: 0.8,
};
