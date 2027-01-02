// Feel and simulation tuning for characters. Times in seconds, distances in metres.
export const TUNING = {
  faceEase: 12,            // 1/s expression blend rate
  mouthEase: 28,           // 1/s viseme blend rate
  mouthGain: 0.95,
  blinkEvery: [2.2, 6],
  blinkDur: 0.16,
  dartEvery: [0.35, 2.6],
  dartAmp: 0.07,           // radians
  lodDist: [7, 18],        // camera distance for LOD 1 and 2 (at a 50 degree lens)
  closeDist: 2.6,          // nearer than this, faces use full detail even on lower tiers
  faceDist: 14,            // beyond this faces stop animating
  clothDist: 22,
  clothStep: 1 / 60,
  clothMaxSteps: 3,
  clothIter: 4,
  gravity: 9.8,
  clothDrag: 1.6,          // 1/s air drag
  clothDamp: 0.6,
  clothInertia: 0.85,      // how much of the body's motion the cloth feels
  clothMaxSpeed: 14,
  teleportDist: 2.5,
  skirtStiff: 0.07,        // per-frame pull of coat tails toward their drape
  skirtSlack: 0.22,        // metres a hem may swing off its drape
  skirtDrag: 3.0,
  skirtCarry: 0.6,
  trailGain: 0.07,         // lean of hanging cloth per m/s of air
  trailMax: 0.45,
  trailEase: 5,
  poolSpread: 0.45,        // share of excess hem length that spreads over the floor
  // Open coats part around the legs in kicks, deep lunges and the reclined dodge (parting.js).
  coatPart: 1,             // 0..1 strength of the automatic parting
  coatKickFrom: 1.0,       // radians one thigh is raised where parting starts and is complete
  coatKickFull: 1.4,
  coatLungeFrom: 0.88,     // the same for the leading thigh in a long stride
  coatLungeFull: 1.15,
  coatPartMin: 1.1,        // radians from the front centre that a parted edge may reach
  coatPartMax: 2.2,
  coatPartFlare: 0.06,     // radians a parted panel stands off the body
  coatPartGait: 0.5,       // share of the parting given up at a run
  coatPartIn: 28,          // 1/s
  coatPartOut: 8,          // 1/s
  coatPartCarry: 0.5,      // share of the guide's motion the simulated cloth takes at once
  coatDodgeSpread: 1,      // width and depth of the drape in the reclined dodge
  coatDodgeSweep: 0.32,    // metres that drape is swept to one side
  windDefault: 0,
  hairStiff: 60,
  hairDamp: 7,
  fxEase: 10,
  // Exposure-relative compensation for hot lights. Scale these back when the renderer limits character light itself.
  lightShoulder: 1,        // 0..1 strength of the diffuse compression below
  specLimit: 1,            // strength of the specular limits; 0.5 doubles every limit
  limitShare: 0,           // share of the diffuse compression kept when the renderer limits character light itself
  specShare: 0.5,          // share of the specular limits kept in that case
  // limits in exposed units (1 = bright white on screen)
  skinSpecMax: 0.35,
  metalSpecMax: 6,
  // Skin keeps its colour in dark, strongly tinted scenes.
  skinGuard: 1,            // 0..1 strength of the two measures below
  skinKnee: 2,             // exposed skin brightness, in multiples of the scene's key, where compression starts
  skinCompress: 0.5,       // 0 none .. 1 flat
  skinBalance: 0.75,       // share of a strong colour cast taken out of the light on skin
  clothCompress: 0.3,      // the same, gentler, for pale clothing
  lightKnee: 1.3,          // irradiance on a character where compression starts
  lightCeiling: 2.6,
};
