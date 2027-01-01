// Every feel and balance number in Raise Your Human. Distances are in room
// units (the wide room is 960 across), times in seconds unless named Ms.
export const T = {
  // Simulation
  stepSec: 1 / 120,
  maxCatchUpSteps: 12,

  // Room
    floorY: 540,
  wallPad: 34,
  iconY: 352, // underside of the hanging buttons
  iconH: 70,
  ceilY: 250,

  // Body
  petW: 58,
  petH: 60,
  hurtScale: 0.7,
  pickupScale: 1.6,

  // Running
  runSpeed: 390,
  runAccelSec: 0.07,
  runStopSec: 0.05,
  turnBoost: 2,
  airControl: 0.85,
  carryDecaySec: 0.8,

  // Jumping: gravity and launch speed derive from height and time (see ROOMS in sim.js).
  jumpHeight: 168,
  jumpApexSec: 0.34,
  fallGravityMul: 1.65,
  fallCap: 1250,
  jumpCutMul: 0.45,
  minHopSec: 0.07,
  hangBand: 0.14,
  hangGravityMul: 0.55,
  coyoteMs: 100,
  jumpBufferMs: 120,
  actionBufferMs: 180,
  bonkAssist: 14, // sideways snap toward a button you nearly hit
  bonkRebound: 260,
  airJumps: 0,

  // Kick: a short burst that boots whatever it meets
  kickSpeed: 860,
  kickSec: 0.13,
  kickCooldownSec: 0.34,
  kickCarry: 0.45,
  kickReach: 46,
  kickMagnet: 70,
  airKicks: 1,

  // Beep
  beepCooldownSec: 0.32,
  beepRadius: 150,
  beepStunSec: 1.3,

  // Poop
  digestPerMeal: 0.5,
  digestPerCake: 0.34,
  poopUrgeSec: 5,
  poopMin: 0.5,
  poopStinkPerSec: 0.55,
  poopHatchSec: 13,
  maxPoops: 6,

  // Needs
  maxHearts: 5,
  tummyStart: 70,
  funStart: 75,
  tummyDrainPerSec: 1.5,
  funDrainPerSec: 1.6,
  starveEverySec: 6,
  mercySec: 1.4,
  hurtKnock: 420,
  lowNeed: 35,

  mealTummy: 24,
  mealsPerPress: 2,
  cakeTummy: 8,
  cakeFun: 20,
  rushSec: 4,
  rushSpeedMul: 1.3,
  crumbTummy: 6,
  foodLifeSec: 14,
  snackFall: 210,

  // Zaps power the buttons when nobody is holding the toy
  maxZaps: 3,
  zapRegenSec: 16,
  zapPerStyle: 6,

  // Owner
  beepsToCall: 2,
  attentionHoldSec: 4,
  attentionDecayPerSec: 0.25,
  arriveSec: 0.7,
  fuseSec: 3.2,
  fuseExtendSec: 1.2,
  maxExtends: 2,
  stubbornSec: 1.3,
  pressSec: 0.45,
  watchSec: 2.6,
  leaveSec: 0.6,
  ownerRestSec: 1.5,
  learnStep: 0.34,
  baseWisdom: 0.2,

  // Props
  propGravity: 1500,
  ballGravity: 900,
  ballBounce: 0.72,
  ballLifeSec: 13,
  ballKick: 700,
  juggleFun: 7,
  poopKick: 820,
  waveWarnSec: 0.75,
  waveSpeed: 760,
  waveH: 54,
  waveW: 90,
  sweptFun: 8,
  needleWarnSec: 0.95,
  needleW: 54,
  medsFun: 10,

  // Pests
  germSpeed: 70,
  germHatchSec: 0.9,
  germW: 46,
  flySpeed: 120,
  zapWarnSec: 1.0,
  glitchW: 80,

  // Chapter hazards
  lookWarnSec: 1.3,
  lookSec: 2.6,
  bustedSec: 5,
  pokeWarnSec: 1.1,
  pokeW: 120,
  shakeWarnSec: 1.0,
  shakeSec: 2.6,
  shakePull: 900,
  dropWarnSec: 1.15,

  // Scoring
  comboSec: 4,
  comboPerStep: 4,
  maxMult: 5,
  zoomiesSec: 8,
  zoomiesNeed: 26,

  showScoreMul: 0.6,

  // Feel
  hitStopLightSec: 0.035,
  hitStopMedSec: 0.07,
  hitStopHeavySec: 0.13,
  traumaDecayPerSec: 1.6,
  shakeMaxFrac: 0.014,
  shakeMaxDeg: 1.2,
  flashSec: 0.07,
  squash: 0.26,
  springK: 260,
  springDamp: 16,
  slowMoScale: 0.35,
  slowMoSec: 0.5,
  duckDb: 5,
  ballMaxHits: 9,

  // Switches, so each trick can be compared on and off
  on: {
    coyote: true, jumpBuffer: true, actionBuffer: true, variableJump: true, apexHang: true,
    bonkAssist: true, hitStop: true, slowMo: true, squash: true, magnetism: true,
  },
};

