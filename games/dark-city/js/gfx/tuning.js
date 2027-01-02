// Every number that shapes how the renderer feels and what each tier spends.
// R.tune is a live copy; change values at run time to compare.

export const TUNE = {
  // lights
  lightGain: 1,              // multiplies every local light
  lightDecay: 2,             // falloff exponent; 2 matches three.js units
  lightNearM: 0.4,           // radius over which a light's falloff softens near the bulb
  lightFadeS: 0.35,          // cross-fade when a light enters or leaves the live set
  lightHysteresis: 1.25,     // bonus that keeps a live light live
  defaultIntensity: 10, defaultSpotIntensity: 20, defaultRangeM: 10, defaultSpotRangeM: 15, defaultAngleRad: 0.6,
  flickerDepth: 0.35,        // how far a flickering lamp dips at flicker = 1
  flickerMaxHz: 3,           // hard ceiling on visible flicker
  flashLightMax: 400,
  autoFill: 1,               // lifts ambient light where a dark set has no lamps
  bounceGain: 0.6,           // baked bounce light
  bounceCap: 0.22,           // mean bounced light at which it is halved in night rooms
  pictureGain: 0.6,          // emission of self-lit pictures and signs
  fxAmbientMin: 0.05,        // least ambient radiance reported to effects
  hazeGain: 0.0016,          // glow of lamps in the air
  shaftGain: 0.08,           // shadowed spot lights seen in the air
  beamGain: 0.12,            // R.shaft beams
  // light on faces in staged shots
  rigKey: 1.25,              // exposed irradiance of a key of level 1
  rigAlien: 0.6,             // the Strangers' chalk skin takes less
  rigRim: 1.6,               // edge light against key
  rigKeepCap: 0.6,           // most of the room's light left on a face, per unit of keep, against the key
  rigEye: 0.12,              // light for the eyes alone, against key
  rigAdapt: 0.75,            // how far faces are held against the exposure meter
  rigLegacy: 0,              // share left of the acts' own camera-side fills while the rig works
  // shadows of lamps
  shadowSizeSpotM: 0.08, shadowSizeOmniM: 0.1, shadowSizeWindowM: 0.15, shadowSizeBodyM: 0.1, // radius of the source, which sets how fast shadows soften
  shadowMostUv: 0.025, shadowMostBodyUv: 0.05, // widest penumbra, as a share of the tile
  bodyShadow: 0.9,           // strength of the shadows people throw from lamps without a full shadow map
  bodyReachM: 28, bodyNearM: 1.3,
  // relief
  reliefShadow: 0.85,
  // reflections
  reflectStretch: 0.06,      // vertical smear of reflections on wet ground
  streakGain: 0.5,           // analytic streaks of lamps on wet ground
  // camera and post
  focusDampPerS: 8,
  dofScale: 1.2,             // circle of confusion per unit of aperture
  dofMaxPx: 9,               // at 1080p, half resolution
  bloomThreshold: 1.0,
  bloomGain: 0.6,            // scales the bloom of every look
  hazeCap: 0.1,              // exposed brightness at which gathered lamp haze is halved
  adaptPerS: 1.2,            // how fast exposure adapts
  adaptStrength: 0.45,       // share of the difference from the look's key that is corrected
  adaptMin: 0.5, adaptMax: 1.8,
  flashMax: 0.85,
  flashLimitPerS: 3,         // full-screen flashes allowed each second
  warpAmp: 0.018,            // uv displacement at warp = 1
  warpRingsPerScreen: 26,
  warpSpeedRadS: 7,
  aberrationMax: 0.012,
  letterboxAspect: 2.39,
  grainHz: 24,
  shakeMaxFrac: 0.012,       // only used by post.shake
  shakeMaxRad: 0.012,
  // temporal antialiasing
  taaFrames: 12,             // frames gathered while the picture is still
  taaFramesMoving: 4,        // and under fast motion
  taaClip: 1.25,             // width of the accepted colour range, in deviations
  taaReactive: 1.0,          // how readily effects shed their history
  taaSharpen: 0.6,           // 0..1 contrast-adaptive sharpening
  taaLodBias: -0.3,          // textures are sampled a little finer to make up for it
  taaSettle: 6,              // frames gathered for a still
  taaJumpM: 6, taaJumpCos: 0.8, // a camera that moves further in one frame has cut
  velocityDraws: 300, velocityInstances: 4096, velocityJumpM: 2.5,
  motionBlurShutter: 0.3,    // share of a sixtieth of a second
  motionBlurMaxPx: 24,       // at 1080p
  // switches, for comparing with and without
  on: { pom: true, reliefShadow: true, ao: true, contact: true, gi: true, vol: true, bloom: true, dof: true, reflect: true, grain: true, adapt: true, rim: true, bounce: true, weather: true, shadows: true, rig: true, taa: true, blur: true, trim: true, grade: true, bodies: true, soft: true },
};

// Per tier, indexed by R.q.level.
export const TIERS = [
  // min
  { tex: 0, ntex: 0, aniso: 1, steps: 0, reachM: 0, rshadow: 0, pomMinM: 1, live: 4, cell: 2, grid: 8, spots: 0, points: 0, spotMap: 0, pointMap: 0,
    ao: 0, aoDiv: 4, contact: 0, gi: false, vol: 0, volDiv: 4, volLights: 0, shafts: 0, dof: 0, bloom: 0, msaa: 0, fxaa: false, reflect: 0, probe: 0, env: 0, bake: 0, bevel: 0, weather: 0 },
  // low
  { tex: 512, ntex: 256, aniso: 2, steps: 8, reachM: 8, rshadow: 0, pomMinM: 0.015, live: 12, cell: 4, grid: 12, spots: 1, points: 0, spotMap: 512, pointMap: 0,
    ao: 0, aoDiv: 3, contact: 0, gi: false, vol: 0, volDiv: 4, volLights: 4, shafts: 2, dof: 8, bloom: 3, msaa: 0, fxaa: false, reflect: 0, probe: 0, env: 128, bake: 6000, bevel: 1, weather: 1 },
  // medium
  { tex: 1024, ntex: 512, aniso: 4, steps: 14, reachM: 14, rshadow: 5, pomMinM: 0.006, live: 24, cell: 6, grid: 16, spots: 1, points: 1, spotMap: 1024, pointMap: 512,
    ao: 8, aoDiv: 2, contact: 6, gi: false, vol: 10, volDiv: 4, volLights: 6, shafts: 3, dof: 12, bloom: 4, msaa: 0, fxaa: true, reflect: 0.35, probe: 64, env: 128, bake: 16000, bevel: 1, weather: 2 },
  // high
  { tex: 1024, ntex: 1024, aniso: 8, steps: 24, reachM: 24, rshadow: 10, pomMinM: 0.002, live: 48, cell: 8, grid: 16, spots: 2, points: 1, spotMap: 1024, pointMap: 512,
    ao: 12, aoDiv: 2, contact: 10, gi: true, vol: 18, volDiv: 3, volLights: 8, shafts: 4, dof: 20, bloom: 5, msaa: 4, fxaa: false, reflect: 0.5, probe: 128, env: 256, bake: 32000, bevel: 2, weather: 2 },
  // ultra
  { tex: 2048, ntex: 1024, aniso: 16, steps: 32, reachM: 36, rshadow: 14, pomMinM: 0.001, live: 64, cell: 12, grid: 16, spots: 2, points: 1, spotMap: 2048, pointMap: 1024,
    ao: 16, aoDiv: 2, contact: 14, gi: true, vol: 28, volDiv: 2, volLights: 12, shafts: 6, dof: 28, bloom: 6, msaa: 4, fxaa: false, reflect: 0.75, probe: 256, env: 256, bake: 48000, bevel: 2, weather: 2 },
];

// The shadow atlas of each tier: size, the tile for the face in close-up, [count, pixels] of spot tiles and
// of omni lamps (six faces each), of views that hold only the shadows of people (`body`), how many views may be redrawn in a frame, and filter taps.
const ATLAS = [null,
  { w: 512, h: 512, face: 0, big: [1, 512], budget: 1, taps: 4, cache: false },
  { w: 2048, h: 2048, face: 512, big: [1, 512], small: [3, 512], body: [3, 512], omni: [1, 256], omni2: [2, 256], budget: 8, taps: 6, search: 6, bodyCount: 4, perBody: 2, cache: true },
  { w: 4096, h: 4096, face: 1024, big: [3, 1024], small: [8, 512], body: [8, 512], omni: [2, 512], omni2: [6, 256], budget: 12, taps: 8, search: 8, bodyCount: 8, perBody: 3, cache: true },
  { w: 4096, h: 4096, face: 1024, big: [7, 1024], small: [8, 512], body: [8, 512], omni: [2, 512], omni2: [2, 256], budget: 18, taps: 12, search: 10, bodyCount: 12, perBody: 3, cache: true },
];
TIERS.forEach((t, i) => { t.atlas = ATLAS[i]; });
// Temporal antialiasing on desktops: internal scale and taps of motion blur.
[null, null, { scale: 1, blur: 6 }, { scale: 1, blur: 10 }, { scale: 1, blur: 14 }].forEach((c, i) => { TIERS[i].taa = c; });
// Phones and tablets at `medium` keep to what they drew before.
TIERS[2].atlasHandheld = { w: 2048, h: 1024, face: 512, big: [1, 512], omni: [1, 256], budget: 4, taps: 4, cache: true };
