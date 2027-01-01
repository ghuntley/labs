// Every feel and balance number for the game. World distances are in pixels
// of the cutaway (u), clock values in game minutes (Min), real time in seconds (Sec).
export const T = {
  stepSec: 1 / 60,
  maxCatchUpSteps: 8,

  // Clock
  dayMin: 480, // 9:00 to 17:00
  days: 10,
  walkMinPerSec: 3.2,
  workMinPerSec: 8,
  meetMinPerSec: 8,
  busyMinPerSec: 12,
  waitMinPerSec: 30,

  // Movement
  walkSpeed: 430, // u/s
  accelSec: 0.07,
  stopSec: 0.05,
  turnBoost: 2.2,
  dashSpeed: 1150,
  dashSec: 0.2,
  dashCooldownSec: 0.55,
  dashCarrySec: 0.25,
  dashBufferSec: 0.18,
  dashEnergy: 3,
  actBufferSec: 0.2,
  settleSec: 0.45,
  reachU: 78,
  reachGraceU: 26,
  stairsSec: 0.42,
  liftSpeedFloorsPerSec: 5.5,
  liftDoorSec: 0.16,
  liftCallMaxSec: 0.5,
  npcSpeed: 190,
  npcLiftSec: 1.6,
  tiredSpeedMult: 0.72,

  // Energy
  energyMax: 100,
  workEnergyPerMin: 0.16,
  meetEnergyPerMin: 0.07,
  coffeeEnergy: 40,
  coffeeCap: 2,
  lunchEnergy: 45,

  // Work
  sweepSec: 1.25,
  zoneWidth: 0.26,
  perfectWidth: 0.09,
  hitWorkMin: 7,
  perfectWorkMin: 12,
  comboStep: 0.15,
  comboMax: 6,
  missLockSec: 0.35,
  flowCombo: 6,
  flowSec: 8,
  flowMult: 1.8,
  autoHitEverySec: 1.6,

  // Tasks
  maxTasks: 2,
  taskSizes: [
    { work: 50, impact: 30, dueMin: 480, silos: 1 },
    { work: 85, impact: 55, dueMin: 720, silos: 1 },
    { work: 130, impact: 95, dueMin: 1000, silos: 2 },
  ],
  earlyBonus: 0.2,
  lateMult: 0.5,
  expireMin: 300,
  docGoodChance: 0.36,
  docWrongChance: 0.36,
  // chance a page with n red flags is actually right
  trustByFlags: [0.93, 0.5, 0.1],
  crossCheckMin: 25,
  wrongSiloMin: 10,
  archiveMin: 40,
  fixDocImpact: 8,
  fixDocMin: 10,

  // Silos
  askAffinity: 50,
  ticketMin: 150,
  ticketRejectChance: 0.25,
  sneakMin: 15,
  sneakBaseRisk: 0.1,
  sneakRiskPerWatcher: 0.1,
  sneakPenalty: 14,
  rankPullVisibility: 12,
  passDays: 1,

  // Meetings
  meetShare: 0.5,
  meetWarnMin: 20,
  meetGraceMin: 12,
  meetAttendShare: 0.5,
  missStanding: 9,
  missAffinity: 8,
  declineStanding: 4,
  surpriseChancePerDay: 0.9,
  speakVisPerMin: 0.12,
  speakEnergyPerMin: 0.22,
  multiWorkMult: 0.55,
  networkAffPerMin: 0.16,
  nodEnergyPerMin: 0.3,
  attendVisPerMin: 0.03,
  promptEverySec: 2.2,
  promptWindowSec: 1.7,
  promptVis: 2.5,
  glareWarnSec: 0.9,
  glarePenalty: 5,

  // People
  chatMin: 8,
  chatAff: 9,
  chatRepeatMult: 0.35,
  breakChatMult: 1.5,
  coffeeAff: 14,
  favorAff: 22,
  helpMin: 20,
  friendAt: 50,
  allyAt: 80,
  newHireMult: 2,
  ambushWindupSec: 0.9,
  ambushMin: 15,
  ambushEverySec: 38,
  mercySec: 6,

  // SaaS
  vendorChancePerDay: 0.65,
  vendorFuseMin: 110,
  boltChancePerDay: 0.25,
  salvagePages: 6,
  salvageShare: 0.6,
  salvageLifeMin: 90,
  noticeDelaySec: 1.1,
  bakeoffMin: 25,

  // Career
  standingStart: 70,
  standingMax: 100,
  deliverStanding: 6,
  lateStanding: 8,
  expireStanding: 14,
  pipDays: 2,
  pipRecover: 35,
  carryOver: 0.5,
  // cost of reaching rank i: impact, visibility, backers
  ladder: [
    null,
    { impact: 40, vis: 12, backers: 0 },
    { impact: 95, vis: 40, backers: 1 },
    { impact: 135, vis: 75, backers: 2 },
    { impact: 175, vis: 105, backers: 3 },
    { impact: 215, vis: 135, backers: 4 },
  ],
  promoScore: 1000,
  winScore: 3000,
  dayLeftScore: 400,

  // Feel
  shakeDecayPerSec: 1.6,
  shakeMaxU: 14,
  hitStopSec: 0.06,
  camLerp: 6,
  camLookAheadU: 110,
  bannerSec: 2.6,
  toastSec: 4.2,
  hintAfterSec: 25,
};

// Switches for individual feel patterns.
export const FEEL = { hitStop: true, shake: true, lookAhead: true, squash: true, particles: true, buffer: true };
