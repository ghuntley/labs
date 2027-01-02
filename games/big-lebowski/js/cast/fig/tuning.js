// Feel and simulation tuning for characters. Times in seconds, distances in metres.
export const TUNING = {
  faceEase: 9,             // 1/s rate at which an expression comes on
  faceFall: 5,             // 1/s rate at which it lets go
  mouthEase: 40,           // 1/s viseme blend rate
  closeEase: 60,           // 1/s the same when the lips meet
  mouthGain: 1.0,
  mouthMost: 1.15,         // most the visemes may add up to
  jawMost: 0.45,           // most that expressions together may open the jaw
  narrowMost: 0.3,         // most that expressions together may narrow the eyes (eyeball radii)
  talkYield: 0.6,          // share of an open-mouthed expression given up while speaking
  beatLift: 1.0,           // strength of the brow movement on stressed beats
  actEase: 14,             // 1/s blend rate of the small actions laid over an expression
  lookEase: 22,            // 1/s speed of a glance away and back
  blinkGap: 1.2,           // least time between a blink and one asked for by the performance
  // Performance of a line (perform.js).
  speechGain: 1.35,        // scale on every viseme
  speechLife: 1,           // 0..1 how much cheeks, brows and eyes join in speech
  moodOnset: 0.35,         // seconds for the mood of a line to arrive
  moodSettle: 0.75,        // share of it held through the middle of a line
  moodPeak: 1.1,           // and at its start
  avertChance: 0.6,        // chance the eyes leave the listener as a phrase begins
  avertRad: 0.16,          // how far they go
  listenGain: 1.4,         // strength of a listener's reaction
  listenDelay: 0.45,       // seconds before it shows
  blinkEvery: [2.2, 6],
  blinkDur: 0.16,
  dartEvery: [0.35, 2.6],
  dartAmp: 0.05,           // radians
  gazeSide: 0.32, gazeUp: 0.1, gazeDown: 0.2, // radians the eyes may turn, eased toward
  lodDist: [2.6, 11],      // camera distance for LOD 1 and 2 (at a 50 degree lens); the fullest mesh is kept for near views
  crowdFree: 5,            // people on stage before detail is drawn in
  crowdFloor: 0.55,        // the most a crowd shortens those distances
  closeDist: 2.6,          // nearer than this, faces use full detail even on lower tiers
  sharpDist: 2.2,          // nearer than this, the closest faces take their full-size maps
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
  // Light taken from the game's renderer (host.js).
  expScale: 1.6,           // the tone curve doubles scene light; this maps it onto the units used below
  bakeGain: 1.0,           // scale on the baked room light characters receive
  fillFloor: 0.25,         // least light (exposed irradiance) the fill and rim are reckoned from
  hostRim: 1.2,            // strength of the rim on skin
  clothRim: 1.0,           // strength of the rim on cloth and hair
  clothFill: 1.0,
  clothLift: 1.3,          // gain on the ambient light cloth and hair receive, so figures read against busy rooms
  // Exposure-relative compensation for hot lights. Scale these back when the renderer limits character light itself.
  lightShoulder: 1,        // 0..1 strength of the diffuse compression below
  specLimit: 1,            // strength of the specular limits; 0.5 doubles every limit
  limitShare: 0,           // share of the diffuse compression kept when the renderer limits character light itself
  specShare: 0.5,          // share of the specular limits kept in that case
  // limits in exposed units (1 = bright white on screen)
  skinSpecMax: 0.45,
  metalSpecMax: 6,
  // Skin keeps its form and colour in flat, dark and strongly tinted scenes (skinlight.js).
  skinGuard: 1,            // 0..1 strength of the exposure and colour measures below
  skinTarget: 0.2,         // exposed brightness fair skin is drawn toward in a scene keyed at 0.1
  skinFollow: 0.6,         // how closely that follows the scene's key (0 fixed, 1 proportional)
  skinCompress: 0.6,       // 0 none .. 1 full: how firmly brighter faces are brought down
  skinLift: 0.55,          // the same for lifting dimmer faces
  skinLiftMax: 2.2,        // most a dim face may be brightened
  skinLamp: 9,             // irradiance from one lamp, in multiples of the target, where that lamp is eased
  skinEven: 0.35,          // share of the gap between dark and fair skin made up with light
  skinBalance: 0.5,        // share of a strong colour cast taken out of the light on skin
  skinCool: 0.8,           // the same for cold and green casts, which turn skin grey
  skinSatMax: 0.86,        // most saturated lit skin may get (linear RGB)
  skinGrade: 0.6,          // share of the grade's tint on skin that is taken back
  skinShape: 1.0,          // 0..1 modelling given to faces lit mostly by ambient light
  skinShapeLit: 0.2,       // share of that modelling kept under directional light
  skinShapeDir: 0.3,       // how much of it also applies to direct light
  skinContrast: 0.85,      // depth of the soft key's shadows
  skinSheen: 0.12,         // sheen the soft key leaves on skin
  skinSpec: 1.0,           // strength of the highlights on faces with maps of their own
  skinSheenOwn: 0.2,       // sheen the soft key leaves on those faces
  skinGrazing: 0.5,        // room light they mirror at grazing angles
  skinFill: 0.25,          // share of the renderer's character key kept on skin
  skinRim: 1.0,            // and of its rim light
  skinScatter: 1.0,        // how far light spreads under the skin past the edge of a shadow
  skinBleed: 0.05,         // warmth along that edge
  skinThrough: 0.8,        // light from behind shining through ears, nostrils and fingers
  hairFollow: 0.45,        // how far hair follows the exposure gain of the face
  mouthLight: 0.6,         // share of the light on the face that reaches the teeth
  eyeGlint: 1.6,           // brightness of the catchlight in the eyes
  eyeCaustic: 0.6,         // light the cornea gathers on the far side of the iris
  eyeMirror: 1.0,          // strength of the surroundings mirrored in the eye
  // Strand grooms (strands.js, hairlight.js).
  hairCut: 0.75,           // coverage above which strands are drawn opaque; the rest is blended over
  hairCutHard: 0.4,        // cut-off when there is no blended pass
  hairEdge: 0.35,          // opacity left in a card seen edge on
  hairDiffuse: 1.15,       // gain on diffuse light
  hairAmbient: 1.25,       // gain on ambient light
  hairSpec: 0.42,          // white highlight off the surface of the fibres
  hairSpec2: 0.35,         // tinted highlight from inside them
  hairSpecMax: 0.6,
  hairThrough: 0.5,        // light shining through from behind
  hairSheen: 1.0,          // sheen under ambient light
  hairFuzz: 0.5,           // light caught by fibres at the outline
  strandFollow: 0.8,       // how far strand grooms follow the exposure gain of the face
  hairSatMax: 0.82,        // most saturated lit hair may get (linear RGB)
  cardMost: [0, 10000, 24000, 0, 0], // most triangles in the finest cards of one head of hair by tier (half that for a beard); 0 for all
  fibreDist: 1.5,          // nearer than this to the head (at a 50 degree lens) single hairs replace cards on desktop
  fibreFull: 0.9,          // nearer than this every fibre is drawn
  fibreMinPx: 1.0,         // least width a fibre is drawn at, in pixels
  fibreShare: 1,           // share of the fibres grown
  fibreMost: 2,            // people showing single hairs at once
  fineEdge: 0.004,         // triangles of the head with a longer edge than this are split
  fineLift: 0.6,           // how far the finer head mesh of desktop close-ups is rounded (0 leaves it unsplit)
  eyeLate: 0.6,            // share of light added by a scene's own relighting that reaches the eyes
  irisMute: 0.2,           // share of saturation taken out of iris colours
  // Sunglasses (lens.js).
  lensDark: 0.06,           // share of the surroundings a dark lens mirrors
  lensMirror: 0.3,         // the same for a fully mirrored lens
  lensRoom: 0.6,           // 0..1 structure lent to reflections of featureless surroundings
  // Finish of clothing and props (surface.js).
  clothDetail: 1.15,       // strength of the weave and grain in the normals
  clothMarks: 1.0,         // everyday smudges, creases and uneven sheen
  clothWear: 1.2,          // weathering and edge wear
  propWear: 1.0,           // smudges, scratches and rubbed edges on hand props and glasses frames
  propBevel: 0.0012,       // metres, the most a hard edge of a prop is rounded by
  clothCompress: 0.3,      // gentler compression for pale clothing
  lightKnee: 1.3,          // irradiance on a character where compression starts
  lightCeiling: 2.6,
};
