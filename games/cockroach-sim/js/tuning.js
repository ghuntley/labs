// Every feel and balance number for Underfoot. World units are centimetres
// (cm), times are seconds (Sec) or milliseconds (Ms), angles radians (Rad).

export const T = {
  // Simulation
  stepHz: 60,
  maxCatchUpSteps: 8,
  serverStepHz: 20,

  // Body
  bodyRadiusCm: 1.3,
  bodyHeightCm: 1.4,
  hurtRadiusCm: 0.9, // ~70% of the drawn body

  // Ground movement
  runSpeedCmS: 30,
  accelSec: 0.09, // time to full speed
  stopSec: 0.07,
  turnAccelMul: 2,
  faceRateRadS: 16,
  airControl: 0.7,
  carryDecaySec: 0.9, // extra speed above the cap bleeds off over this
  stepUpCm: 1.1,
  groundSnapCm: 1.2,

  // Sprint and dash (one button: tap to burst, hold to sprint)
  sprintMul: 1.45,
  sprintDrainPerSec: 0.16,
  dashSpeedCmS: 88,
  dashSec: 0.17,
  dashCost: 0.22,
  dashCooldownSec: 0.45,
  dashGraceSec: 0.12,
  dashBufferSec: 0.18,
  staminaRegenPerSec: 0.3,
  staminaDelaySec: 0.5,

  // Leap and glide
  leapHeightCm: 7,
  leapApexSec: 0.3,
  leapCutMul: 0.5,
  minHopSec: 0.06,
  fallGravityMul: 1.5,
  apexGravityMul: 0.55,
  apexBandRatio: 0.18,
  maxFallCmS: 70,
  coyoteMs: 110,
  leapBufferMs: 130,
  glideFallCmS: 7,
  glideSpeedMul: 1.25,
  glideDrainPerSec: 0.2,
  glideLiftCmS: 16, // flutter kick when wings first open
  glideDelaySec: 0.16,

  // Climbing
  climbSpeedCmS: 20,
  climbPushDot: 0.55,
  climbDelaySec: 0.08,
  mantleBoostCmS: 14,

  // Surfaces
  waterSpeedMul: 0.62,
  waterAccelMul: 0.6,
  snareSpeedMul: 0.35,
  slickAccelMul: 0.18,
  slickStopMul: 0.12,
  swimGravityMul: 0.45,
  swimSpeedMul: 0.9,

  // Foraging
  pickupRadiusCm: 4.2,
  magnetRadiusCm: 7,
  carryCap: 12,
  carrySlowPerItem: 0.008,
  nestRadiusCm: 9,
  exitRadiusCm: 11,
  actRadiusCm: 6.5,
  crumbRespawnSec: 16,
  activeCrumbs: 40,
  feastValue: 16,
  feastRadiusCm: 3.2,
  haulSoloMul: 0.62,
  haulPairMul: 0.95,
  haulTrioMul: 1.15,
  haulLeashCm: 5,
  haulBreakCm: 16,
  feastRespawnSec: 14,

  // Body needs
  shellMax: 4,
  gritStart: 3,
  gritMax: 5,
  mercySec: 1.4,
  knockbackCmS: 40,
  fullnessDrainSec: 150, // full to empty
  crumbFood: 0.07,
  starveEverySec: 6,
  nestHealEverySec: 1.2,
  breathSec: 55,
  breathRefillPerSec: 0.6,
  drownEverySec: 4,
  dropRespawnSec: 12,

  // Downed
  downedSec: 9,
  reviveSec: 0.9,
  reviveRadiusCm: 6,
  struggleSec: 0.8,
  rebornSec: 6,
  botRescuesPerStage: 1, // free rescues from AI nestmates in each habitat

  // Hiss
  hissRadiusCm: 26,
  hissCooldownSec: 7,
  hissFleeSec: 3,

  // Colony
  swarmRadiusCm: 16,
  swarmSpeedMul: 1.12,
  swarmRegenMul: 1.8,
  frenzyGoal: 30, // food banked in quick succession by the colony
  frenzyWindowSec: 25,
  frenzySec: 10,
  frenzySpeedMul: 1.3,

  // Round flow
  quietSec: 150,
  overrunSec: 45,
  migrateSec: 14,
  moltSec: 14,
  wonSec: 12,
  goalBase: [60, 75, 80, 80],
  goalPerExtraSeat: 0.45,
  botCount: 2,
  botCarry: 4,
  botSpeedMul: 0.62,
  botRestSec: 7,

  // Hazards
  slamWarnSec: 1.15,
  slamHoldSec: 0.5,
  slamEverySec: [5.5, 3.4, 3.6, 4.2],
  slamRadiusCm: [9, 10, 8, 9],
  slamDamage: 2,
  slamAimJitterCm: 7,
  firstSlamDelaySec: 14,
  nearMissCm: 5,
  perfectDodgeSec: 0.35,
  sweepWarnSec: 1.6,
  hunterSightCm: 42,
  hunterLoseCm: 70,
  hunterPatrolCmS: 9,
  hunterChaseCmS: 19,
  hunterWindSec: 0.75,
  hunterLungeSec: 0.28,
  hunterLungeCm: 20,
  hunterReachCm: 16,
  hunterHitCm: 3.6,
  hunterRestSec: 1.8,
  hunterDamage: 1,
  hunterNoticeSec: 0.6,
  coverBreakSec: 1.2,
  maxAttackers: 1,

  // Score
  ptsCrumb: 10,
  ptsBank: 20,
  ptsFeast: 400,
  ptsFeastAssist: 250,
  ptsNearMiss: 50,
  ptsPerfect: 150,
  ptsRevive: 200,
  ptsClear: 1000,
  ptsPerSecLeft: 10,
  ptsExit: 300,
  ptsSecret: 500,
  comboWindowSec: 2.2,
  comboMax: 5,
  maxScore: 9_999_999,

  // Camera
  camDistCm: 12.5,
  camHeightCm: 4.6,
  camLookAheadCm: 6,
  camLookUpCm: 2.4,
  camFovDeg: 58,
  camFovBoostDeg: 10,
  camFollowPerSec: 9,
  camYawPerSec: 2.6,
  camVertPerSec: 4,
  camHighDistCm: 30,
  camHighHeightCm: 24,
  camOrbitRadPerPx: 0.006,
  camManualHoldSec: 1.6,

  // Impact
  traumaDecayPerSec: 1.6,
  shakeMaxCm: 0.5,
  shakeMaxRad: 0.025,
  hitStopSec: 0.07,
  downStopSec: 0.14,
  slowMoScale: 0.35,
  slowMoSec: 0.5,

  // Input
  stickDeadZone: 0.15,
  stickCurve: 1.5,
  stickRadiusPx: 56,

  // Network
  maxSeats: 6,
  sendHz: 10,
  maxOpsPerPacket: 8,
  staleMs: 1500,
  retryMs: 1000,
  maxRetryMs: 15000,
};

// Switches for individual feel patterns.
export const F = {
  coyote: true,
  leapBuffer: true,
  variableLeap: true,
  apexHang: true,
  carrySpeed: true,
  magnet: true,
  mercy: true,
  firstMiss: true,
  lastStand: true, // one hit cannot drop a roach above half shell
  hitStop: true,
  slowMo: true,
  fovKick: true,
  lookAhead: true,
};

// Molt adaptations. Each changes how the roach plays.
export const MOLTS = [
  { id: 'wings', name: 'Sail Wings', part: 'wings', text: 'Glide twice as long and leap again in mid-air.' },
  { id: 'iron', name: 'Iron Chitin', part: 'shell', text: '+2 shell. Slams hurt half as much.' },
  { id: 'hiss', name: 'War Hiss', part: 'spiracles', text: 'Hissing stuns hunters, recharges twice as fast and shields nearby nestmates.' },
  { id: 'hauler', name: 'Titan Grip', part: 'jaws', text: 'Carry 8 more and haul feasts alone at full speed.' },
  { id: 'sprinter', name: 'Hair-Trigger Cerci', part: 'cerci', text: 'Dash costs half. Near misses refill stamina and heal.' },
  { id: 'scent', name: 'Royal Scent', part: 'antennae', text: 'Crumbs fly to you from afar. Your swarm aura is twice as wide.' },
  { id: 'spring', name: 'Spring Tarsi', part: 'legs', text: 'Leap 50% higher, climb faster, and ignore sticky ground.' },
  { id: 'gut', name: 'Furnace Gut', part: 'gut', text: 'Every 10 crumbs heal a shell. Hunger and breath last twice as long.' },
];

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (k, dt) => 1 - Math.exp(-k * dt);
export const wrap = a => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(...n) {
  let h = 2166136261;
  for (const v of n) {
    h ^= v | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

export const gravity = () => (2 * T.leapHeightCm) / (T.leapApexSec * T.leapApexSec);
export const leapSpeed = () => (2 * T.leapHeightCm) / T.leapApexSec;
