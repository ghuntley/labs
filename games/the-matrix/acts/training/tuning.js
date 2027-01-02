// Feel tuning for the training act's bespoke mechanics. Units are in the names.
export const TUNE = {
  on: { reframe: true, assist: true, buffer: true, lateHint: true, teachSlow: true, shake: true },
  // forgiveness
  inputBufferSec: 0.15,
  assistPerMiss: 0.15,        // windows widen by this fraction after each miss
  assistMax: 0.6,
  lateHintSec: 12, promptSec: 6,   // control prompts dim after this long
  dragGain: 2.2, dragMouseGain: 1.4, // steering per radian of look input (touch and pad, mouse)
  dragGraceSec: 0.4,               // ignore a settling mouse when a set piece opens
  dragHoldSec: 0.25,               // how much bursty drag input is carried over
  easyMul: 1.5, hardMul: 0.8, // window scale by difficulty
  quickScale: 0.15,           // duration scale in automated quick runs
  // camera
  blurMax: 0.3,               // post blur that reads as fully out of focus
  tightCam: { dist: 2.3, shoulder: 0.35, height: 1.5 },
  deckCam: { dist: 2.8, shoulder: 0.4 },
  // portrait reframing (framing.js)
  tallFrom: 1.2, tallFull: 0.75,   // aspect ratios over which reframing fades in
  tallBodyM: 0.3, tallFill: 0.85, // half width kept around a head, share of the frame used
  tallWiden: 1.25, tallMaxFov: 92, tallPullM: 3, tallSwingRad: 1.0, tallFollowK: 3,
  tallClose: 0.85, tallDrop: 0.3, tallLift: 0.18,  // close coverage: lens scale and how far above centre the eyes sit
  scopeFill: 0.79,            // share of the frame height left between the letterbox bars
  leadRoom: 0.28,             // how far off centre a single sits, as a share of the half width
  lensClearM: 0.6,            // figures nearer the follow camera than this are not drawn
  // struggle (membrane, cables)
  struggleLead: 0.5,          // how far the ring may fill ahead of a line spoken over it
  strugglePerPress: 0.09, struggleDecayPerSec: 0.12, struggleHoldPerSec: 0.45,
  // steady (keep a marker inside a drifting band)
  steadyFillSec: 4, steadyDrainPerSec: 0.15, steadyPushPerSec: 1.1, steadyFallPerSec: 0.7, steadyBand: 0.26, steadyDriftHz: 0.18,
  // timing (press inside a window)
  timingSweepSec: 1.3, timingWindow: 0.2, timingPerfect: 0.06,
  // look around
  lookRateRadPerSec: 1.8, lookDwellSec: 0.7, lookConeRad: 0.22,
  // glide / steer
  steerRate: 2.4,
  // pipe slide
  pipeSpeedMps: 16, pipeLengthM: 150, pipeHitSlow: 0.5,
  // swim
  swimStrokeM: 0.55, swimSinkMps: 0.5, swimDepthM: 4,
  // dojo lessons
  lessonMaxSec: 60, drillMaxSec: 45, lessonMinSec: 8, lessonHits: 16, lessonHeavy: 4, lessonBlocks: 5, lessonDodges: 4, lessonCounters: 4, lessonBreaks: 2, lessonPressure: 36, lessonFinal: 6,
  lessonEasyMul: 0.7, lessonNudgeSec: 10, lessonEaseSec: 25, drillEverySec: 1.7, grabEverySec: 2.5, teachSlowScale: 0.45,
  ringBox: [-5.5, 5, 3.9],    // x0, x1, half depth of the sparring area
  // jump
  runAccelMps2: 5, runMaxMps: 11, jumpCoyoteSec: 0.12, jumpBufferSec: 0.15, jumpWindowM: 4, fallGravity: 14, hangScale: 0.25,
  dentDepthM: 3.4, dentRadiusM: 3, // how the elastic street gives under Neo
  // crowd
  crowdCount: 150, crowdSpeedMps: 1.5, crowdBumpM: 0.5, crowdSpanM: 26, crowdLagM: 9, guideMps: 1.35, bumpCooldownSec: 0.8, bumpSlowSec: 0.6, bumpSlowMul: 0.45,
  throngGapM: 2.2,            // room the scenery walkers leave around the player
  // landing
  landDriftMps2: 2.5, landThrustMps2: 7, landDescendMps: 2.6, landRadiusM: 6,
  // silence
  stillDriftPerSec: 0.5, stillFixPerSec: 1.3, stillNoisePerSec: 0.35, stillCalmPerSec: 0.25,
  // code reading
  readRounds: 3, readSpeed: 0.35,
  readRepeatSec: 0.14, readFirstSec: 0.3, // stick stepping: a flick moves one column, holding runs on
  readDragRad: 0.16,          // drag per column (about 25 px of finger travel)
  // staging
  jackReachM: 0.66,           // how far ahead `pull_plug` grips
  jackPullSec: 0.85,
  biteSec: 1.2, sipSec: 1.9,  // until the hand has left the mouth again
  // safety timeouts so nobody is ever stuck
  activityMaxSec: 90, struggleMaxSec: 40, gaugeMaxSec: 60,
};
