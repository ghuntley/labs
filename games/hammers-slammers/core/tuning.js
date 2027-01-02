// Every number that shapes how the game feels. Units are in the names.
export const T = {
  stepSec: 1 / 60,
  maxCatchUpSteps: 5,

  // Driving
  turnInPlaceFactor: 1.25,      // extra yaw authority at low speed
  reverseFactor: 0.5,
  gripPerSec: 2.6,              // how fast sideways drift bleeds away
  waterGripFactor: 0.6,
  slopeSlowFactor: 0.9,
  boundsMarginM: 30,

  // Jink: a sideways burst from the fans
  jinkSpeedMps: 34,
  jinkSec: 0.32,
  jinkCooldownSec: 2.6,
  jinkEvadeSec: 0.55,           // telegraphed shots fired in this window miss
  jinkBufferSec: 0.2,
  perfectDodgeSec: 0.35,        // jinking this close to an enemy shot refunds the cooldown

  // Guns
  fireBufferSec: 0.25,
  aimAssistDeg: 2.2,
  touchAssistDeg: 7,
  hitboxFactor: 1.2,            // enemy hit volume relative to the model
  hurtboxFactor: 0.8,
  heatCoolDelaySec: 0.5,
  overheatLockSec: 2.4,
  frontArmorFactor: 0.6,
  sideArmorFactor: 1.0,
  rearArmorFactor: 1.5,
  armorWearPerHit: 0.04,        // each heavy hit strips armor on that facing
  armorWearMax: 0.4,
  hullDownFactor: 0.55,
  lastStandFrac: 0.15,          // below this the hull soaks extra damage
  lastStandFactor: 0.6,
  mercySec: 0.35,               // after a heavy hit, further heavy hits are softened
  repairDelaySec: 6,
  repairPerSec: 0.025,
  repairCapFrac: 0.6,

  // Defence systems
  adsCharges: 3,
  adsRechargeSec: 9,
  adsRangeM: 26,
  adsCloseM: 45,                // launches from inside this often slip through
  adsChance: 0.6,
  adsCloseChance: 0.3,
  airDefRangeM: 320,
  airDefIntervalSec: 0.45,
  airDefResumeSec: 0.4,         // delay after manual tribarrel fire

  // Sensor sweep and support
  sweepRadiusM: 420,
  sweepFindM: 280,
  sweepCooldownSec: 6,
  sweepRevealSec: 14,
  sweepSpeedMps: 500,
  markBonus: 1.25,              // damage bonus against swept targets
  artyCooldownSec: 28,
  artyDelaySec: 2.6,
  artyShells: 7,
  artyRadiusM: 26,
  artyDamage: 130,
  artyMaxRangeM: 520,
  mineNetLengthM: 90,

  // Enemies
  enemyWakeM: 340,
  engageFactor: 0.8,            // scales how far off enemies stand and shoot
  longShotM: 260,               // beyond this the main gun loses bite
  telegraphSec: 1.0,
  maxTelegraphs: 3,             // heavy guns allowed to aim at the player at once
  firstShotGraceSec: 1.5,
  offscreenDelaySec: 0.8,
  enemySpreadDeg: 1.6,
  surrenderChance: 0.18,

  // Objectives
  reachRadiusM: 38,
  takeSec: 4,
  takeRadiusM: 34,
  phaseGapSec: 2.5,
  stuckHintSec: 45,
  convoyPatienceSec: 25,        // longest a convoy waits under fire before pushing on
  stragglerSec: 18,             // an attacker lost among city blocks rejoins by the street
  respawnSec: 2.2,

  // Feedback
  hitStopSec: 0.05,
  killStopSec: 0.11,
  slowMoScale: 0.3,
  slowMoSec: 0.9,
  shakeDecayPerSec: 1.6,
  shakeMaxM: 0.7,
  shakeFire: 0.35,
  shakeHurt: 0.5,
  shakeKill: 0.3,
  recoilM: 0.9,
  camDistM: 19,
  camHeightM: 7.5,
  camFollowPerSec: 9,
  camFovDeg: 54,
  camFovBoostDeg: 8,
  streakWindowSec: 6,

  // Difficulty scales damage taken and enemy aggression
  difficulty: {
    recruit: { taken: 0.55, rate: 0.75, tele: 1.3 },
    regular: { taken: 1, rate: 1, tele: 1 },
    veteran: { taken: 1.45, rate: 1.25, tele: 0.85 },
  },

  // Switches for individual feel patterns
  on: { hitStop: true, slowMo: true, aimAssist: true, mercy: true, lastStand: true, buffer: true, tokens: true, grace: true },

  // Story and voice
  readBaseSec: 1.2,
  readCharsPerSec: 17,
  voiceMinSec: 1.0,
  voiceGapSec: 0.45,
  voiceWaitSec: 4,
  choiceGuardSec: 0.5,          // choices ignore presses this soon after appearing
  radioGapSec: 0.5,
  radioHoldSec: 14,             // longest a finished phase waits for its dialogue
  barkGapSec: 9,
  easePerDeath: 0.1,
  stickDeadZone: 0.15,
  stickCurve: 1.5,
  lookRadPerPx: 0.0026,
  surgeDamage: 1.4,
  surgeRate: 0.6,

  // Network
  sendHz: 8,
  retryMs: 1500,
  retryMaxMs: 30000,
};
