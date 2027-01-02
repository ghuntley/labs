// Feel and simulation tuning for characters. Times in seconds, distances in metres.
export const TUNING = {
  faceEase: 12,            // 1/s expression blend rate
  mouthEase: 28,           // 1/s viseme blend rate
  mouthGain: 0.95,
  faceAsym: 0.14,          // how much weaker one side of a face plays each expression
  speechLife: 1.0,         // how far speech carries into brows, cheeks and lids; 0 leaves them still
  wrinkles: 0.6,           // depth of the folds expressions raise
  blinkEvery: [2.2, 6],
  blinkDur: 0.16,
  dartEvery: [0.35, 2.6],
  dartAmp: 0.05,           // radians
  gazeSide: 0.32, gazeUp: 0.1, gazeDown: 0.2, // radians the eyes may turn, eased toward
  lodDist: [7, 18],        // camera distance for LOD 1 and 2 (at a 50 degree lens)
  lidFollow: 2.0,          // how far the upper lid follows a downward glance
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
  skinSpecMax: 0.45,
  metalSpecMax: 6,
  // Skin keeps its form and colour in flat, dark and strongly tinted scenes (cast/skinlight.js).
  skinGuard: 1,            // 0..1 strength of the exposure and colour measures below
  skinTarget: 0.15,        // exposed brightness fair skin is drawn toward in a scene keyed at 0.1
  skinFollow: 0.75,         // how closely that follows the scene's key (0 fixed, 1 proportional)
  skinCompress: 0.55,       // 0 none .. 1 full: how firmly brighter faces are brought down
  skinLift: 0.4,           // the same for lifting dimmer faces
  skinLiftMax: 1.9,        // most a dim face may be brightened
  skinLamp: 9,             // irradiance from one lamp, in multiples of the target, where that lamp is eased
  skinEven: 0.28,          // share of the gap between dark and fair skin made up with light
  skinBalance: 0.68,       // share of a strong colour cast taken out of the light on skin
  skinSatMax: 0.86,        // most saturated lit skin may get (linear RGB)
  skinGrade: 0.55,         // share of the grade's tint on skin that is taken back
  skinShape: 1.0,          // 0..1 modelling given to faces lit mostly by ambient light
  skinShapeLit: 0.15,       // share of that modelling kept under directional light
  skinShapeDir: 0.35,       // how much of it also applies to direct light
  skinContrast: 1.0,       // depth of the soft key's shadows
  skinSheen: 0.16,         // sheen the soft key leaves on skin
  skinFill: 0.3,           // share of the renderer's character key kept on skin
  skinRim: 1.0,            // and of its rim light
  skinSpec: 1.25,          // strength of the two specular lobes of skin
  skinLampSpec: 0.6,       // share of a lamp's highlight given back to skin where a set has dimmed it
  skinMicro: 0.45,         // strength of the fine pores laid over photographed faces
  skinSat: 1.06,           // richness of the colour of photographed skin
  skinFuzz: 0.05,          // light caught by the fine hair over skin
  skinScatter: 1.0,        // how far light spreads under the skin past the edge of a shadow
  skinBleed: 0.05,         // warmth along that edge
  skinThrough: 1.3,        // light from behind shining through ears, nostrils and fingers
  hairFollow: 0.6,         // how far hair follows the exposure gain of the face
  mouthLight: 0.7,          // share of the light on the face that reaches the teeth
  eyeGlint: 1.6,           // brightness of the catchlight in the eyes
  eyeMirror: 1.8,          // strength of the surroundings mirrored in the wet eye
  eyeCaustic: 0.6,         // light the cornea gathers on the far side of the iris
  eyeLate: 1.0,            // share of light added by a scene's own relighting that reaches the eyes
  irisMute: 0.15,          // share of saturation taken out of iris colours
  // Sunglasses (cast/lens.js).
  lensDark: 0.07,          // share of the surroundings a dark lens mirrors
  lensMirror: 0.3,         // the same for a fully mirrored lens
  lensRoom: 0.6,           // 0..1 structure lent to reflections of featureless surroundings
  // Finish of clothing and props (cast/surface.js).
  clothDetail: 1.15,       // strength of the weave and grain in the normals
  clothMarks: 1.0,         // everyday smudges, creases and uneven sheen
  clothWear: 1.2,          // weathering and edge wear
  propWear: 1.0,           // smudges, scratches and rubbed edges on hand props and glasses frames
  propBevel: 0.0012,       // metres, the most a hard edge of a prop is rounded by
  clothCompress: 0.3,      // gentler compression for pale clothing
  lightKnee: 1.3,          // irradiance on a character where compression starts
  lightCeiling: 2.6,
};
