// Feel and cost settings for crowds. Distances are metres seen through a 50 degree lens.

export const TUNE = {
  // animation
  blendSec: 0.3,              // crossfade between clips
  gaitBlendSec: 0.25,
  startMoveMps: 0.35,         // speed at which a standing person starts walking
  stopMoveMps: 0.2,
  stopDelaySec: 0.25,         // how long someone must stand before the walk ends
  runMps: 2.6,                // above this an automatic gait becomes a run
  teleportM: 2.5,             // a jump longer than this in one step is a placement, not motion
  speedSmoothHz: 8,
  turnRateRad: 7,             // how fast drawn facing follows the requested facing
  turnInPlaceRad: 1.1,        // standing turns larger than this play a stepping turn
  turnSpeed: 1.5,
  idleSwapSec: [8, 20],       // time before an idle person picks another variation
  rateJitter: 0.08,
  gazeEaseHz: 5,
  gazeMaxYawRad: 1.25,
  gazeMaxPitchRad: 0.85,
  glanceM: 5,                 // distance at which passers-by glance at the player
  glanceChance: 0.35,
  carriage: 1,                // how far posture and swing differ between people
  wanderSec: 3.5,             // how often a walker's gaze may drift aside
  wanderChance: 0.4,
  turnLeanRad: 0.05,          // lean into a turn per rad/s at walking pace
  spaceM: 0.55,               // closest two drawn bodies come where crowds share the floor
  spaceMaxM: 0.6,
  spaceReachM: 30,
  spaceEaseHz: 7,
  swingHz: 1.6,               // pendulum of a carried bag
  swingDamp: 0.25,
  swingGain: 0.05,            // radians of swing per m/s of hand speed

  // bodies
  heightSpread: 0.085,        // furthest from average height, as a share
  buildSpread: 1,             // how far girth, shoulders and hips vary
  faceSpread: 1,              // how far skin tone, hair and face shape vary between people sharing a head
  lidRest: 0.12,              // how far the upper lids rest over the eyes
  blinkEverySec: 4,
  blinkSec: 0.16,
  saccadeSec: 1.3,
  moodEaseHz: 5,              // how quickly an expression follows a change of activity
  twinsM: 18,                 // within this distance, newcomers avoid faces already in view
  twinsN: 24,

  // level of detail
  fadeSec: 0.35,              // crossfade between levels
  hysteresis: 0.12,
  cullRadiusM: 1.3,
  lensM: 0.9,                 // people closer to the lens than this are hidden
  asideEaseHz: 6,             // how quickly hand-placed people step aside

  // behaviour
  walkMps: 1.35,
  fleeMps: 4.2,
  accelMps2: 2.2,
  radiusM: 0.3,
  avoidM: 1.6,                // look-ahead for other people
  avoidGain: 1.4,
  actorGapM: 1.0,             // room left around actors
  panicSec: 9,
  panicReactSec: [0.1, 0.9],
  cowerChance: 0.12,
  groupChance: 0.25,
  groupGapM: 0.65,
  pauseChance: 0.15,
  pauseSec: [3, 9],
};

/** Share of the way to cover in dt when easing at rate k per second. */
export const ease = (k, dt) => 1 - Math.exp(-k * dt);

// Per tier: min, low, medium, high, ultra. `handheld` overrides medium on phones.
// bodies, heads: distinct outfits and faces loaded per kind. tex: pixels across each one's texture. card: across hair cards.
// fill: how many extra people join the crowds of first-release sets.
// lod: distances where levels 1, 2 and impostors begin. max: most people drawn at levels 0, 1, 2.
const T = (o) => o;
export const TIERS = {
  min: T({ bodies: 3, heads: 4, tex: 192, card: 128, maps: 0, lod: [0, 0, 10], max: [0, 0, 14], far: 60, shadow: 0, casters: 0, density: 1, fill: 0, props: 0, fade: 0, poseHz: 15, blobs: 0, bones: 1 }),
  low: T({ bodies: 5, heads: 6, tex: 256, card: 192, maps: 1, lod: [0, 6, 18], max: [0, 5, 32], far: 90, shadow: 0, casters: 0, density: 1, fill: 0, props: 10, fade: 0, poseHz: 20, blobs: 1, bones: 2 }),
  handheld: T({ bodies: 6, heads: 8, tex: 320, card: 192, maps: 1, lod: [3.5, 8, 20], max: [2, 9, 40], far: 110, shadow: 12, casters: 14, density: 1, fill: 0, props: 14, fade: 0, poseHz: 20, blobs: 1, bones: 2 }),
  medium: T({ bodies: 8, heads: 12, tex: 512, card: 256, maps: 1, lod: [5, 12, 28], max: [4, 20, 80], far: 140, shadow: 18, casters: 36, density: 1.25, fill: 0.5, props: 22, fade: 1, poseHz: 30, blobs: 1, bones: 3 }),
  high: T({ bodies: 12, heads: 22, tex: 640, card: 384, maps: 2, lod: [8, 18, 40], max: [14, 60, 200], far: 200, shadow: 28, casters: 100, density: 1.6, fill: 1, props: 36, fade: 1, poseHz: 30, blobs: 1, bones: 4 }),
  ultra: T({ bodies: 16, heads: 30, tex: 768, card: 512, maps: 2, lod: [12, 26, 55], max: [22, 90, 280], far: 260, shadow: 40, casters: 200, density: 2, fill: 1.4, props: 56, fade: 1, poseHz: 60, blobs: 1, bones: 4 }),
};
const NAMES = ['min', 'low', 'medium', 'high', 'ultra'];
export function tierOf(q = {}) {
  const d = Math.max(0, Math.min(4, q.detail ?? 3));
  if (q.handheld && d >= 2) return { ...TIERS.handheld, name: 'handheld', detail: d };
  return { ...TIERS[NAMES[d]], name: NAMES[d], detail: d };
}
