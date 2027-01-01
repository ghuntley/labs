// Every feel and pacing number for Orbital Joyride. Units are in the names.
// `rules` is shared with the realtime hub, so keep it deterministic.
export const rules = {
  tickMs: 100,
  maxMachines: 140,
  maxBelts: 900,
  maxLayoutChars: 2500,
  maxPathCells: 80,
  stockCap: 9999,
  // Belt motion in 1/1000 of a cell per tick; items keep this spacing.
  beltUnitsPerTick: 160,
  expressUnitsPerTick: 280,
  itemSpacingUnits: 480,
  drillTicks: 10,
  turboDrillTicks: 7,
  turboSmeltPct: 140,
  inputBufferCrafts: 2,
  outputBuffer: 4,
  hubPowerKw: 400,
  generatorKw: 600,
  generatorBurnTicks: 60,
  generatorFuelKw: 900,
  solarKw: 200,
  gridTuningPct: 75,
  overclockPct: 130,
  overdriveTicks: 120,
  overdriveCooldownTicks: 600,
  overdrivePct: 200,
  reliefTicks: 20,
  reliefFloor: 40,
  launchTicks: 320,
  startStock: { plate: 70 },
};

export const feel = {
  // Switches for A/B comparison of each pattern.
  on: {
    squash: true, dust: true, sparks: true, shake: true, flash: true, snapAssist: true,
    autoFace: true, streakPitch: true, countUp: true, flyToHud: true, inertia: true,
    reveal: true, haptics: true, hints: true,
  },
  maxFrameSec: 0.1,
  maxCatchUpTicks: 8,

  // Camera
  camMinDist: 9,
  camMaxDist: 62,
  camStartDist: 30,
  camPitchNearDeg: 42,
  camPitchFarDeg: 58,
  camFovDeg: 38,
  camFollowK: 14,
  camZoomK: 12,
  camRotateK: 10,
  camKeyPanPerSec: 1.1,
  camKeyAccelSec: 0.08,
  camKeyStopSec: 0.06,
  camInertiaDecayK: 5,
  camInertiaMax: 60,
  wheelZoomStep: 1.14, // per 100 px of wheel travel
  twistDeadzoneDeg: 12,
  camRotateStepDeg: 90,
  revealSec: 2.6,

  // Input
  dragThresholdPx: 7,
  touchDragThresholdPx: 11,
  snapRadiusCells: 2.2,
  touchSnapRadiusCells: 3,
  refuseCooldownMs: 250,
  longPressMs: 450,

  // Placement and removal
  placeDropSec: 0.32,
  placeSquash: 0.22,
  placeStaggerSec: 0.018,
  placeStaggerMaxSec: 0.5,
  removeSec: 0.2,
  dustCount: 10,
  dustLifeSec: 0.55,
  sparkCount: 10,
  sparkLifeSec: 0.4,
  ghostFollowK: 30,
  flashSec: 0.08,

  // Shake
  traumaDecayPerSec: 1.4,
  traumaPlace: 0.08,
  traumaPhase: 0.35,
  traumaIgnition: 0.75,
  shakeMaxDeg: 1.2,

  // Rewards and HUD
  countUpSec: 0.5,
  flyToHudSec: 0.55,
  flyToHudMaxPerSec: 6,
  toastSec: 2.6,
  bannerSec: 3.6,
  stageDropSec: 1.1,
  hintAfterSec: 45,
  hintAfterRefusals: 3,

  // Audio
  streakResetSec: 0.8,
  streakMaxSteps: 10,
  pitchJitter: 0.06,
  duckDb: 5,
  duckSec: 0.4,
  maxVoices: 18,

  // Haptics
  hapticTapMs: 12,
  hapticBigMs: 120,

  // Persistence and network
  autosaveSec: 20,
  sendSec: 0.2,
  resendSec: 1,
  retryMs: 1500,
  retryLimitMs: 20000,
  peerFollowK: 10,
  maxPendingOps: 60,
  warmupTicks: 300,
  joinWarmupTicks: 150,
  workingGraceTicks: 50,
};
