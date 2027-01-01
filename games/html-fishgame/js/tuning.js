// Every feel number in one place. Units are in the names.
// Feeling: a lazy, sunny cast that can turn into a loud, silly gunfight at any second.

export const STEP_S = 1 / 60;

// On/off switches for individual feel patterns.
export const F = {
  coyote: true, jumpBuffer: true, actionBuffer: true, mercy: true, hitStop: true, slowMo: true,
  lastSliver: true, firstShotMisses: true, attackTokens: true, offscreenHold: true, pityBag: true,
  adaptive: true, autoDraw: true, magnetCoins: true, knockback: true, perfectDodge: true,
};

export const T = {
  maxCatchUpSteps: 15,

  // body
  eyeM: 1.62, radiusM: 0.38, hurtRadiusM: 0.3,
  runMps: 6.2, aimMoveK: 0.6, fishMoveK: 0.35, wadeMoveK: 0.72,
  accelS: 0.08, stopS: 0.06, turnK: 2, airControlK: 0.7, carryDecayS: 0.8,
  jumpHeightM: 1.25, jumpApexS: 0.36, fallK: 1.7, jumpCutK: 0.5, maxFallMps: 30,
  coyoteMs: 110, jumpBufferMs: 120, actionBufferMs: 200, stepUpM: 0.5, maxWadeM: 0.75,

  // dodge
  dashMps: 19, dashS: 0.18, dashIframeS: 0.3, dashCooldownS: 0.9, dashCarryK: 0.45,
  perfectDodgeS: 0.28, perfectDodgeSlowK: 0.35, perfectDodgeSlowS: 0.55,

  // look
  lookRadPerPx: 0.0023, touchLookRadPerPx: 0.0058, keyTurnRadPerS: 2.6, padTurnRadPerS: 3.2,
  stickDeadK: 0.18, stickCurve: 1.6, stickRadiusPx: 56, maxPitchDeg: 85,
  fovDeg: 72, aimFovK: 0.78, dashFovDeg: 7, bobM: 0.035, bobHz: 1.9, landDipM: 0.12,

  // casting
  castMinM: 5, castChargeS: 0.95, castTapS: 0.14, castTapK: 0.8, castPerfectK: 0.93,
  castFlightBaseS: 0.55, castFlightPerMS: 0.014, castCooldownS: 0.25,

  // waiting and hooking
  biteMinS: 1.6, biteMaxS: 3.8, nibbleMin: 0, nibbleMax: 2,
  hookWindowS: 1.05, hookPerfectS: 0.3, hookEarlyGraceS: 0.08, missesBeforeEscape: 2,

  // reeling
  reelBaseS: 4.2, reelPerMS: 0.05, tensionRisePerS: 0.2, tensionSurgePerS: 0.85, tensionFallPerS: 0.75,
  tensionLeanK: 0.45, leanReelK: 1.35, surgeWarnS: 0.55, surgeMinS: 0.7, surgeMaxS: 1.3,
  calmMinS: 1.1, calmMaxS: 2.2, escapePerS: 0.07, snapGraceS: 0.45, overloadK: 0.6,

  // landing
  yankS: 0.85, yankArcM: 4.5, landAheadM: 5.2, flopS: 0.9, flopJitterS: 0.7, twitchS: 0.75, riseS: 0.8,
  hostileK: 0.45, maxCalmStreak: 3, maxFightStreak: 2,

  // combat
  swapS: 0.16, mercyS: 0.6, regenDelayS: 6, regenPerS: 5, sliverK: 0.15, sliverArmorK: 0.55,
  critK: 1.6, hitboxK: 1.2, assistConeDeg: 7, assistBendDeg: 4, assistSlowK: 0.55, mouseBendDeg: 0.8,
  maxMeleeTokens: 2, maxRangedTokens: 2, offscreenGraceS: 0.5, foeLeashM: 60,
  hitStopMs: 35, killStopMs: 80, heavyStopMs: 130, killSlowK: 0.3, killSlowS: 0.45,
  hitFlashMs: 70, knockDecay: 9,
  downS: 1.6, downCoopS: 8, reviveS: 1.4, reviveRangeM: 3, respawnShieldS: 2.5, dropK: 0.15, dropMax: 400,
  healDropK: 0.22, healDropAmt: 20, closeKillM: 5,

  // frenzy overdrive
  frenzyMax: 100, frenzyPerKill: 18, frenzyPerCatch: 6, frenzyPerPerfect: 6, frenzyS: 10, frenzyWarnS: 2, frenzyRateK: 1.5, frenzyDmgK: 1.5,

  // pickups
  coinMagnetM: 30, coinDelayS: 0.45, coinFlyS: 0.5, pickupM: 1.6, countUpS: 0.6,

  // camera and effects
  traumaDecayPerS: 1.6, shakeDeg: 1.8, shakeM: 0.08, maxFlashesPerS: 3,
  barLagS: 0.4, barDrainS: 0.3,

  // net
  sendHz: 8, interpMs: 130, retryMs: 1500, retryMaxMs: 20000,
};

export const gravity = () => (2 * T.jumpHeightM) / (T.jumpApexS * T.jumpApexS);
export const jumpSpeed = () => (2 * T.jumpHeightM) / T.jumpApexS;
