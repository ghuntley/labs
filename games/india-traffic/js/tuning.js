// Every feel number lives here, with its unit in the name.
export const T = {
  // simulation
  stepSec: 1 / 60,
  maxCatchUpSec: 0.1,

  // switches for A/B comparison of feel patterns
  on: {
    nearMiss: true, hornClears: true, hitStop: true, slowMo: true, cornerAssist: true,
    attackMagnet: true, mercy: true, coyote: true, buffer: true, speedFov: true, shake: true,
    adaptive: true, lastStand: true, forgivingBumps: true,
  },

  // on foot
  runMps: 6.2,
  sprintMps: 9.4,
  walkMps: 2.2,
  footAccelSec: 0.09,
  footStopSec: 0.07,
  footTurnBoost: 2,
  footTurnPerSec: 16,
  footRadiusM: 0.38,
  airControlRatio: 0.7,
  jumpHeightM: 1.25,
  jumpRiseSec: 0.36,
  fallGravityRatio: 1.7,
  jumpCutRatio: 0.5,
  apexHangRatio: 0.55,
  coyoteTimeMs: 110,
  jumpBufferMs: 130,
  actionBufferMs: 220,
  rollMps: 13,
  rollSec: 0.32,
  rollCooldownSec: 0.45,
  footMaxHp: 100,
  mercySec: 0.8,
  regenDelaySec: 6,
  regenHpPerSec: 4,
  regenCapRatio: 0.5,

  // brawling
  swingSec: 0.4,
  swingActiveSec: 0.06,
  swingCancelSec: 0.27,
  swingReachM: 2.1,
  swingArcRad: 1.25,
  swingDamage: [18, 18, 34],
  magnetRangeM: 3.6,
  magnetConeRad: 1.0,
  knockMps: 7,
  throwMinM: 5,
  throwMaxM: 24,
  throwSpeedMps: 30,
  throwDamage: 24,
  throwCooldownSec: 0.55,
  hitStopLightMs: 50,
  hitStopHeavyMs: 110,

  // goons
  goonHp: 100,
  goonMps: 5.4,
  goonWindupSec: 0.5,
  goonRecoverSec: 0.5,
  goonDamage: 11,
  goonReachM: 1.9,
  throwerWindupSec: 0.8,
  throwerDamage: 10,
  bruteHp: 220,
  bruteWindupSec: 0.85,
  bruteDamage: 20,
  meleeTokens: 2,
  rangedTokens: 1,

  // driving
  gravityMps2: 17,
  enterRangeM: 3.4,
  exitMaxMps: 14,
  steerInPerSec: 5.5,
  steerOutPerSec: 8,
  driftGripRatio: 0.22,
  driftYawRatio: 1.35,
  boostAccelRatio: 1.9,
  boostTopRatio: 1.32,
  boostDrainPerSec: 0.3,
  boostMinStart: 0.12,
  boostRegenPerSec: 0.012,
  airYawPerSec: 1.6,
  wallBounce: 0.25,
  wallScrapeKeep: 0.82,
  crashMinMps: 5,
  crashDamagePerMps: 0.9,
  cornerAssistM: 0.7,
  playerMassRatio: 3,
  shoveKeepRatio: 0.9,
  shoveBelowMps: 9,
  jamClearSec: 1.2,
  carDamageRatio: 0.42,
  flipResetSec: 2.5,

  // style
  nearMissGapM: 1.7,
  nearMissMinMps: 10,
  nearMissPoints: 100,
  nearMissBoost: 0.09,
  comboWindowSec: 4,
  comboMax: 8,
  driftPointsPerSec: 60,
  airPointsPerSec: 250,
  wrongWayPointsPerSec: 40,
  rupeesPerPoint: 0.2,

  // horn
  hornRangeM: 34,
  hornConeRad: 0.6,
  hornYieldSec: 2.6,
  hornCooldownSec: 0.25,

  // traffic
  trafficCount: 110,
  trafficSpawnMinM: 55,
  trafficSpawnMaxM: 140,
  trafficSpawnSeenM: 105,
  trafficDropM: 165,
  trafficFocusAheadM: 40,
  trafficLookM: 30,
  trafficGapM: 1.3,
  trafficSideGapM: 0.28,
  trafficThinkSec: 0.3,
  trafficPatienceSec: 2.5,
  trafficJunctionCap: 6,
  trafficAbandonSec: 6,
  wrongWayChance: 0.06,
  ambientHonkPerSec: 0.035,

  // people and cows
  pedCount: 70,
  pedSpawnMaxM: 95,
  pedMps: 1.4,
  pedDodgeMps: 6,
  cowCount: 9,

  // heat
  heatPerStar: [0, 10, 30, 60, 100, 150],
  heatMax: 200,
  evadeSec: [0, 7, 10, 12, 14, 16],
  sightM: 95,
  bustSec: 2.2,
  bustRangeM: 5.5,
  bustMaxMps: 3,
  copUnits: [0, 1, 2, 3, 5, 6],
  copSpawnMinM: 55,
  copSpawnMaxM: 95,

  // camera
  fovDeg: 62,
  fovBoostDeg: 12,
  camFollowPerSec: 7,
  camDistRatio: 1.3,
  camDrivePitchRad: 0.16,
  camFootPitchRad: 0.2,
  camYawPerSec: 4.2,
  camFootDistM: 5.6,
  camFootHeightM: 1.9,
  camLookAheadM: 3,
  shakeDecayPerSec: 1.6,
  shakeMaxM: 0.45,
  shakeMaxRad: 0.03,
  orbitRadPerPx: 0.006,
  orbitReturnSec: 1.4,

  // input
  stickDeadRatio: 0.16,
  stickCurve: 1.5,
  stickRadiusPx: 56,

  // world
  dayLengthSec: 900,
  startHour: 16.6,

  // network
  sendSec: 0.1,
  peerDelayMs: 130,
  retryMs: 1500,
  retryMaxMs: 20000,
  menuLingerSec: 60,
};

export const jumpVel = () => (2 * T.jumpHeightM) / T.jumpRiseSec;
export const jumpGravity = () => (2 * T.jumpHeightM) / (T.jumpRiseSec * T.jumpRiseSec);

export const QUALITY = {
  low: { label: 'Low', dpr: 0.8, shadow: 0, traffic: 70, peds: 30, far: 260, post: false, detail: 0.5 },
  medium: { label: 'Medium', dpr: 1, shadow: 1024, traffic: 100, peds: 55, far: 340, post: true, detail: 0.75 },
  high: { label: 'High', dpr: 1.5, shadow: 2048, traffic: 125, peds: 85, far: 460, post: true, detail: 1 },
};
