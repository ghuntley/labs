// Every feel and balance number for Time Pilot. Distances are world units (u),
// angles radians, times seconds unless the name says otherwise.

export const T = {
  // Simulation
  stepHz: 120,
  maxCatchUpSteps: 12,
  serverStepHz: 30,

  // Flight
  cruiseSpeed: 215,
  turnRateRad: 8.2, // ~470 deg/s: a half loop in under 0.4 s
  turnEaseRad: 0.5, // slow the last part of a turn so aim settles cleanly
  turnMinRatio: 0.45,
  keyTurnRateRad: 5.2, // relative steering mode
  bankEasePerSec: 10,
  flipEasePerSec: 9,

  // Cannon
  fireIntervalSec: 0.115,
  shotSpeed: 820,
  shotLifeSec: 0.62,
  shotRadius: 7,
  shotBufferSec: 0.15,
  muzzleOffset: 24,
  overdriveSec: 6,
  overdriveIntervalSec: 0.1,
  overdriveSpreadRad: 0.13,
  overdriveWarnSec: 1.5,
  aimAssistConeRad: 0.11,
  aimAssistBendRad: 0.07,
  aimAssistRange: 480,

  // Barrel roll
  rollSec: 0.42,
  rollGraceSec: 0.12, // invulnerability lingers after the roll ends
  rollSpeedMul: 1.75,
  rollCarrySec: 0.35,
  rollCooldownSec: 2.4,
  rollBufferSec: 0.2,
  grazeRadius: 34,
  grazeRefundSec: 0.35,

  // Bodies
  pilotHurtRadius: 8,
  pilotBodyRadius: 20,
  enemyHitPad: 6,
  rescueRadius: 40,
  rescueMagnetRadius: 95,
  rescueMagnetSpeed: 420,

  // Lives
  startLives: 3,
  maxLives: 9,
  firstExtraLife: 10000,
  extraLifeEvery: 50000,
  respawnSec: 1.6,
  coopRespawnSec: 4,
  mercySec: 2.5,
  clearRadiusOnRespawn: 260,
  gameOverDelaySec: 1.8,

  // Scoring
  ptsFighter: 100,
  ptsSquadron: 2000,
  ptsHeavy: 1500,
  ptsOrdnance: 100,
  ptsRock: 100,
  ptsRescueStep: 1000,
  ptsRescueMax: 5000,
  ptsBoss: 5000,
  ptsWingSave: 2000,
  maxScore: 9999900,

  // Director
  introSec: 2.2,
  warningSec: 3,
  clearSec: 3.2,
  warpSec: 2.4,
  spawnRadius: 640,
  despawnRadius: 980,
  engageRadius: 400,
  engageDelaySec: 0.7,
  minFireRange: 130,
  telegraphSec: 0.4,
  bossTelegraphSec: 0.75,
  firstSquadronSec: 7,
  squadronEverySec: 13,
  squadronSize: 5,
  heavyEverySec: 16,
  firstRescueSec: 6,
  rescueEverySec: 15,
  rescueFallSpeed: 26,
  rescueLifeSec: 22,
  maxEnemies: 26,
  maxShots: 70,
  loopSpeedup: 0.12,
  loopFireup: 0.15,
  maxLoopScale: 4,
  coopQuotaPerPilot: 0.75,
  coopBossPerPilot: 0.7,
  coopSpawnPerPilot: 0.6,

  // Squadron play
  maxPilots: 4,
  tetherRadius: 330,
  tetherHardRadius: 470,
  tetherPull: 2.2,
  anchorFollowPerSec: 1.6,
  linkRadius: 150,
  linkFireMul: 0.75,
  downedDriftSpeed: 18,

  // Network
  sendHz: 10,
  interpDelayMs: 120,
  staleMs: 1500,
  retryMs: 1000,
  maxRetryMs: 16000,
  maxOpsPerPacket: 8,

  // View
  viewShortHalf: 320,
  viewShortHalfSmall: 270, // phones get a closer camera
  viewMinArea: 1280 * 720 * 0.8,
  viewMaxHalf: 720,

  // Impact
  hitFlashSec: 0.07,
  hitStopHeavySec: 0.06,
  hitStopDeathSec: 0.12,
  hitStopBossSec: 0.16,
  bossSlowMoScale: 0.3,
  bossSlowMoSec: 1.1,
  traumaDecayPerSec: 1.6,
  shakeMaxU: 14,
  shakeMaxRad: 0.018,
  traumaKill: 0.08,
  traumaHeavy: 0.4,
  traumaDeath: 0.75,
  traumaBoss: 1,
  recoilU: 3,
  maxParticles: 700,

  // Input
  stickDeadZone: 0.18,
  stickRadiusPx: 56,
  mouseDeadZonePx: 18,
};

// Switches for individual feel patterns.
export const F = {
  aimAssist: true,
  inputBuffer: true,
  rescueMagnet: true,
  grazeRefund: true,
  hitStop: true,
  slowMo: true,
  telegraph: true,
  attackTokens: true,
  recoil: true,
  overdrive: true,
  wingLink: true,
};

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrapAngle = a => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};
export const turnToward = (a, target, max) => a + clamp(wrapAngle(target - a), -max, max);
export const ease = (k, dt) => 1 - Math.exp(-k * dt);
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

export function rng(seed) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  next.sign = () => (next() < 0.5 ? -1 : 1);
  return next;
}
