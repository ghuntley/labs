// Every feel and rules number in one place. Distances are in tiles (one
// counter is one tile wide), times in seconds unless the name says otherwise.

export const T = {
  stepSec: 1 / 60,

  // Movement
  runSpeed: 5.0,            // tiles per second
  accelSec: 0.07,           // standstill to full speed
  stopSec: 0.05,            // full speed to standstill
  turnMul: 2.2,             // reversing is this much snappier
  turnRate: 22,             // radians per second the body follows the stick
  bodyRadius: 0.3,
  cornerNudge: 0.22,        // slide around counter corners clipped by less than this
  chefPush: 0.5,            // share of overlap each chef gives way
  iceAccelSec: 0.45,
  iceStopSec: 0.7,
  walkwaySpeed: 1.6,

  // Dash
  dashSpeed: 11.5,
  dashSec: 0.17,
  dashCooldownSec: 0.55,
  dashCarryMul: 1.25,       // speed left over when the dash ends
  carryDecaySec: 0.25,
  bumpSpeed: 7,             // dashing into your partner shoves them
  bumpDecay: 9,

  // Input forgiveness
  inputBufferSec: 0.18,     // an early press waits this long for a target
  targetGraceSec: 0.12,     // a just-left target still counts
  reach: 1.05,              // centre of chef to edge of tile
  reachConeDeg: 62,
  touchConeDeg: 75,
  intentBias: 0.35,         // prefer the tile where the press would do something
  floorReach: 0.85,
  stickDeadZone: 0.2,
  stickCurve: 1.4,

  // Work
  chopSec: 1.5,
  chopBeatSec: 0.25,
  washSec: 1.4,
  workCancelTilt: 0.55,     // pushing the stick this far walks away from work
  workGraceSec: 0.15,       // ignore leftover stick input right after starting

  // Cooking
  burnSec: 13,              // from done to on fire
  warnAt: 0.45,             // share of burnSec before the alarm starts
  fireSpreadSec: 7,
  fireMax: 7,
  douseSec: 0.9,
  sprayRange: 2.6,
  sprayConeDeg: 40,
  sprayPush: 3,
  partialCookCap: 0.6,      // a half-filled soup pot simmers but never finishes

  // Throwing
  throwSpeed: 10,
  throwRange: 5.5,
  throwMinRange: 1.2,
  catchRadius: 0.75,
  throwAssistDeg: 16,
  throwCooldownSec: 0.25,
  maxLoose: 14,             // items lying on the floor
  maxItems: 60,

  // Orders and score
  countdownSec: 2.6,
  startOrders: 3,
  maxOrders: 5,
  orderGapSec: 22,
  refillSec: 1.5,
  topUpSec: 6,              // keep about three tickets on the rail
  failPenalty: 10,
  tipMax: 8,
  comboMax: 4,
  plateReturnSec: 6,
  rushSec: 30,              // final stretch
  maxScore: 99999,

  // Hazards
  carWarnSec: 1.3,
  carSpeed: 11,
  stunSec: 1.1,
  mercySec: 1.5,
  respawnSec: 3,
  edgeGraceSec: 0.25,       // time to step back when a bridge drops away
  portalCooldownSec: 0.8,
  beltStepSec: 1.4,
  gateWarnSec: 2,
  gustWarnSec: 1.6,
  gustSpeed: 2.6,

  // Teamwork
  assistTip: 4,             // bonus when both chefs worked on one dish
};

// Switch single feel patterns off to compare.
export const FEEL = {
  inputBuffer: true,
  targetGrace: true,
  intentBias: true,
  cornerNudge: true,
  throwAssist: true,
  autoWork: true,
  edgeGrace: true,
  bump: true,
};

// Presentation only. Never read by the simulation.
export const FX = {
  squashMax: 0.3,
  springK: 260,
  springDamp: 16,
  leanDeg: 8,
  shakeMax: 0.22,
  shakeDecay: 1.8,
  countUpSec: 1.1,
  duckDb: 5,
  duckSec: 0.35,
  idleSec: 6,
  quipGapSec: 7,
  hintAfterSec: 7,
  pitchJitter: 0.07,
  endHoldSec: 2.2,
};

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function rng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(a, b) {
  let h = Math.imul((a ^ 0x85ebca6b) >>> 0, 0xc2b2ae35) ^ Math.imul((b + 0x27d4eb2f) >>> 0, 0x165667b1);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}
