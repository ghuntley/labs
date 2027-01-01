// Every feel and rules number for Bannerbreak. Units are in the names.
// T is live: with ?debug it is reachable as BB.T from the console.

// On/off switches for individual feel patterns.
export const F = {
  coyote: true, jumpBuffer: true, actionBuffer: true, lunge: true, hitStop: true,
  stepUp: true, tokens: true, firstMiss: true, lastStand: true, parry: true,
  aimAssist: true, fovKick: true, newestWins: true, bleed: true, slowMo: true,
};

export const T = {
  // ---- simulation
  simHz: 20,
  stepHz: 60,
  maxCatchUpSteps: 6,
  teamSize: 48,          // soldiers per side, humans included
  squadSize: 6,

  // ---- match
  tickets: 500,
  quickTickets: 30,
  quickLimitS: 34,
  deathTicketCost: 1,
  bleedPerPointPerS: 0.55, // tickets lost per second per point of majority
  matchLimitS: 900,
  intermissionS: 14,
  captureS: 9,           // one soldier, neutral to owned
  captureMaxStack: 4,
  captureStackBonus: 0.45,
  respawnS: 4,
  botRespawnS: 7,
  botRespawnJitterS: 5,
  spawnShieldS: 2.5,
  musterAdvanceM: 36,    // how far the vanguard has marched when a battle opens
  squadSpawnSafeM: 22,

  // ---- on foot
  walkMps: 5.6,
  sprintMps: 8.2,
  crouchMps: 3.0,
  aimMoveMul: 0.6,
  backMoveMul: 0.85,
  accelS: 0.09,
  stopS: 0.07,
  turnAccelMul: 2,
  airControl: 0.45,
  carryDecayS: 0.8,
  jumpHeightM: 1.05,
  jumpApexS: 0.34,
  fallGravityMul: 1.45,
  maxFallMps: 30,
  coyoteMs: 110,
  jumpBufferMs: 120,
  actionBufferMs: 220,
  stepUpM: 0.55,
  mantleM: 1.5,
  bodyRadiusM: 0.36,
  bodyHeightM: 1.8,
  eyeM: 1.62,
  crouchEyeM: 1.08,
  eyeDampK: 16,
  stepDampK: 14,
  waterSlowMul: 0.62,
  staminaMax: 100,
  sprintDrainPerS: 9,
  staminaRegenPerS: 16,
  staminaDelayS: 0.8,

  // ---- look
  mouseRadPerPx: 0.0022,
  touchRadPerPx: 0.0058,
  keyTurnRadPerS: 2.4,
  padTurnRadPerS: 3.2,
  stickDeadzone: 0.16,
  stickCurve: 1.6,
  fovDeg: 78,
  sprintFovDeg: 7,
  fovDampK: 9,
  adsDampK: 16,
  assistConeDeg: 7,
  assistSlowMul: 0.6,
  assistBendDeg: 2.5,
  bobM: 0.035,
  landDipM: 0.12,

  // ---- melee
  lungeRangeM: 5.5,
  lungeConeDeg: 40,
  lungeMps: 15,
  lungeStopM: 1.9,
  meleeHitPadM: 0.35,
  parryMs: 220,
  parryStaggerS: 1.1,
  blockArcDeg: 75,
  blockChipMul: 0.15,
  guardBreakStaggerS: 0.8,
  comboResetS: 1.1,
  knockDecayK: 9,
  chargeMps: 17,
  chargeS: 0.42,
  chargeHitM: 2.3,

  // ---- health
  bleedThreshold: 34,
  bleedPerS: 2.5,
  bleedFloor: 10,
  bandageS: 1.3,
  bandageHeal: 50,
  bandages: 3,
  regenDelayS: 7,
  regenPerS: 4,
  regenCapFrac: 0.6,
  downS: 25,
  botDownS: 14,
  botDownChance: 0.45,
  overkill: 90,          // damage beyond zero that skips the downed state
  reviveS: 3.2,
  surgeonReviveS: 1.1,
  reviveRangeM: 2.8,
  reviveHpFrac: 0.5,
  giveUpHoldS: 0.8,
  lastStandFrac: 0.6,    // a hit from above this share of health leaves 1 hp (bots only)
  interactRangeM: 4.5,

  // ---- impact
  hitStopLightMs: 45,
  hitStopHeavyMs: 85,
  hitStopKillMs: 110,
  hitFlashMs: 90,
  traumaDecayPerS: 1.6,
  traumaMaxDeg: 1.8,
  traumaHit: 0.22,
  traumaHurt: 0.3,
  traumaBlast: 0.7,
  kickRecoverK: 12,
  slowMoScale: 0.3,
  slowMoS: 0.9,
  hpLagDelayS: 0.4,
  hpLagPerS: 0.9,
  corpseMax: 40,
  corpseS: 14,

  // ---- bots
  botWalkMps: 5.0,
  botRunMps: 6.6,
  botSightM: 62,
  botScanS: 0.45,
  botReactS: 0.45,
  botWindupS: 0.5,
  botMeleeRecoverS: 0.9,
  botMeleeMul: 0.7,
  botRangedMul: 0.62,
  botVsHumanMul: 0.75,
  botSpreadDeg: 3.2,
  botMeleeTokens: 2,
  botRangedTokens: 3,
  botFireGapS: 0.9,
  botThinkS: 4,
  botReviveRangeM: 16,
  navRebuildS: 3,

  // ---- squads
  renownMax: 100,
  renownKill: 8,
  renownCapture: 25,
  renownRevive: 10,
  renownOrderMul: 1.5,
  barrageDelayS: 2.2,
  barrageShots: 9,
  barrageRadiusM: 13,
  barrageRangeM: 160,

  // ---- gadgets
  satchelS: 14, satchelRadiusM: 6, satchelHealPerS: 14,
  supplyS: 30, supplyRadiusM: 5, supplyEveryS: 4,
  kegFuseS: 3.5,
  skyBombMinM: 10, skyBombMaxM: 75,
  markS: 12, markRadiusM: 70,
  spotS: 6,
  smokeS: 12, smokeRadiusM: 6,
  fireS: 5, fireRadiusM: 3.5, firePerS: 16,
  maxGadgets: 24,

  // ---- score
  maxScore: 200000,

  // ---- net
  sendHz: 10,
  interpDelayMs: 130,
  retryMs: 1500,
  retryMaxMs: 20000,
};

export const gravity = () => (2 * T.jumpHeightM) / (T.jumpApexS * T.jumpApexS);
export const jumpSpeed = () => (2 * T.jumpHeightM) / T.jumpApexS;
