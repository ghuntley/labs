// Tuning for the cast. Times in seconds, distances in metres, angles in radians.

export const FACE = {
  shapeMax: 1.2, jawKnee: 0.8, jawMax: 1.05, sealJaw: 0.85,
  gazeYawMaxRad: 0.61, gazePitchMaxRad: 0.44, gazeVergenceRad: 0.02, lidFollowRad: 0.35,
  // wide glances are eased toward these, so the eyes never roll to show their whites
  gazeSideRad: 0.36, gazeUpRad: 0.16, gazeDownRad: 0.24,
  morphEpsilon: 0.004,
  wrinkles: 0.9,
  pupilRest: 0.34, pupilRange: 0.12,
};

export const ACT = {
  fadeSec: 0.3,
  teleportM: 2.0,            // a jump further than this in one frame snaps the pose
  walkMps: 1.35, runMps: 3.6, // speeds used when walk or run is played in place
  seatM: 0.45,
  moodHoldSec: 2.5,          // how long a mood set before a line lingers after it
  moodIdleHoldSec: 8,        // and how long one set on its own lasts
  cameraLookM: 0.35,         // a look target this near the camera follows the camera
  listenM: 0.6,              // a look target this near another head follows that head
  cutM: 1.5,                 // a camera jump this long is a cut, and heads turn to it at once
  gestureGapSec: 2.5,        // pause before a gesture repeats under a long line
};

export const LOD = {
  distM: [7, 18],            // camera distance for LOD 1 and 2 at a 50 degree lens
  hysteresis: 1.1,
  closeM: 3.2,               // nearer than this faces keep full detail
  faceM: 16,                 // beyond this faces stop animating
  clothM: 22,
  keepCostumes: 3,           // unused costumes kept ready between scenes
};

export const CLOTH = {
  stepSec: 1 / 60, maxSteps: 3, iterations: 4,
  gravityMps2: 9.8, dragPerSec: 1.6, inertia: 0.85, maxSpeedMps: 14, teleportM: 2.5,
  skirtStiff: 0.07,          // per-frame pull of coat tails toward their drape
  skirtSlackM: 0.22,         // how far a hem may swing off its drape
  skirtDragPerSec: 3.0, skirtCarry: 0.6,
  trailPerMps: 0.07, trailMax: 0.45, trailEasePerSec: 5,
  poolSpread: 0.45,
  breezeMps: 0.6,            // air moving over cloth outdoors
};

export const LOOK = {
  // skin
  relief: 1.0, pores: 0.55, poreTiles: 26, rough: -0.04,
  scatter: 1.0, bleed: 0.05, through: 1.2, spec: 1.15, fuzz: 0.07,
  // light on faces
  shape: 0.85,               // modelling given to faces lit mostly by ambient light
  shapeLit: 0.2,             // share of that kept under directional light
  contrast: 1.0,
  sheen: 0.1,                // sheen the soft key leaves on skin
  fill: 0.9,                 // share of the renderer's fill kept on skin
  rim: 0.8,
  meterTarget: 0.32,         // irradiance / pi on a face that exposure correction leans toward
  meterLift: 0.35, meterPress: 0.4, meterMax: 1.7, meterMin: 0.6,
  balance: 0.35,             // share of a colour cast taken out of the light on skin
  satMax: 0.86,
  // eyes, mouth, hair
  glint: 1.0, irisMute: 0.3, mouthLight: 0.6, hairShine: 1.0, hairFollow: 0.6,
  // cloth
  clothDetail: 1.2, clothRelief: 1.3, clothMarks: 1.0, clothWear: 1.1, clothSheen: 1.0,
};

// Per tier. lod: finest body LOD; head: finest face LOD up close; tex: caps in pixels; skin and cloth: shader cost.
export const TIERS = {
  min:    { lod: 2, head: 2, face: 256,  hair: 256,  wear: 128,  layers: 8,  skin: 0, cloth: 0, lashes: false, softHair: false, sim: 0, crowd: 12, crowdTris: 1 },
  low:    { lod: 1, head: 0, face: 512,  hair: 640,  wear: 512,  layers: 12, skin: 1, cloth: 1, lashes: false, softHair: false, sim: 1, crowd: 30, crowdTris: 1 },
  medium: { lod: 0, head: 0, face: 1024, hair: 1280, wear: 512,  layers: 16, skin: 2, cloth: 1, lashes: true,  softHair: true,  sim: 1, crowd: 60, crowdTris: 0 },
  high:   { lod: 0, head: 0, face: 1536, hair: 1280, wear: 1024, layers: 12, skin: 3, cloth: 2, lashes: true,  softHair: true,  sim: 1, crowd: 120, crowdTris: 0 },
  ultra:  { lod: 0, head: 0, face: 1536, hair: 1280, wear: 1024, layers: 16, skin: 3, cloth: 2, lashes: true,  softHair: true,  sim: 2, crowd: 160, crowdTris: 0 },
};

export const CROWD = {
  walkMps: [0.9, 1.45],
  standShare: 0.3,           // share of an area crowd that stands about
  nearM: 12,                 // nearer than this crowds use their finer meshes
  turnPerSec: 4,
  spacingM: 0.7,
  saturation: 0.75,          // of clothing colours
};
