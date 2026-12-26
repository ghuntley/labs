// Simulation uses seconds and chart pixels, independent of the glass size.
export const T = {
  stepSec: 1 / 120, maxFrameSec: 0.06, inputBufferMs: 165,
  radiusPx: 400, launchRadiusPx: 75, hullRadiusPx: 10, patrolRadiusPx: 16, wreckRadiusPx: 14,
  stickDeadZone: 0.16, stickPower: 1.6, cruisePxPerSec: 108,
  accelerateSec: 0.09, reverseSec: 0.055, driftSec: 0.38, turnRadPerSec: 12,
  boostPxPerSec: 440, boostSec: 0.19, boostCooldownMs: 2700, boostNoiseSec: 1.55,
  pingCooldownMs: 4200, pingSpeedPxPerSec: 510, pingNoiseSec: 2.9,
  echoSec: 3.1, ventEchoSec: 1.1, ventRadiusPx: 62, terrainEchoSec: 8,
  silentPxPerSec: 9, passiveRangePx: 205, passiveIntervalSec: 0.85, tickSec: 0.52,
  sweepPeriodSec: 6.8, sweepTrailRad: 1.15, scopeFadeSec: 0.72,
  fireCooldownMs: 1400, torpedoSpeedPxPerSec: 460, torpedoLifeSec: 1.38,
  fireNoiseSec: 1.85, lockConeDeg: 26, tapConeDeg: 10, leadFraction: 0.9,
  patrolSpeedPxPerSec: 39, patrolShotPxPerSec: 205, patrolRangePx: 330,
  patrolGraceSec: 4.5, patrolReloadSec: 4.8, patrolStaggerSec: 1.55,
  patrolWarningSec: 0.78, patrolPingSec: 9, firstPingSec: 2.3, pingStaggerSec: 1.7,
  patrolHearingPx: 180, patrolScanPx: 365, closeRangePx: 42, circleRangePx: 134, evadeRangePx: 115,
  patrolTurnPerSec: 5, patrolLeadFraction: 0.45, huntSec: 5.5, evadeSec: 0.72, respawnSec: 5, mercySec: 0.95,
  patrolDamage: 25, rivalDamage: 36, repairPoints: 10,
  pullRadiusPx: 44, pullSpeedPxPerSec: 220, pickupRadiusPx: 21,
  boxScore: 250, killScore: 100, chainSec: 5.5, maxChain: 5, maxScore: 20_000_000,
  hitstopMs: 50, killHitstopMs: 95, flashMs: 74, flashIntervalMs: 340,
  traumaDecayPerSec: 1.85, shakePx: 7, debrisSec: 0.55, debrisCount: 16,
  endHoldSec: 0.37, feedbackSec: 1.25, refusalSec: 0.24,
  sampleMs: 100, staleMs: 700,
};

export const TAU = 2 * Math.PI;
export const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
export const delta = a => Math.atan2(Math.sin(a), Math.cos(a));
export const bearing = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const cooldown = { ping: T.pingCooldownMs / 1000, fire: T.fireCooldownMs / 1000, boost: T.boostCooldownMs / 1000 };
