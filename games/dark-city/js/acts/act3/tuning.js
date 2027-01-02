// Every feel and motion value of act 3. Units are in the names.
export const T = {
  // switches
  on: { handheld: true, roll: true, faceLight: true, tremor: true, flicker: true, drift: true },

  // camera
  pushSec: 6,               // usual length of a slow push
  pushFrac: 0.12,           // share of the distance a push covers
  rollRad: 0.09,            // a mild dutch tilt
  rollHardRad: 0.18,
  handheldM: 0.012,         // drift of a held camera
  handheldHz: 0.35,
  camPadM: 0.22,            // clearance kept from walls
  carSwayM: 0.006,          // sway of a camera riding in a car
  apClose: 0.7, apMid: 0.45, apWide: 0.12,
  closeM: 1.15, midM: 2.1, wideM: 4.2,

  // light that keeps faces readable in conversation
  faceLightK: 1.6,          // intensity at one metre, scaled with distance squared
  faceLightM: 1.5,          // distance from the face
  faceLightFadePerSec: 5,
  rimLightK: 2.2,
  guestLightK: 0.7,         // share of that used on sets dressed by others

  // machinery
  tremorM: 0.03,            // shudder of moving masonry
  tremorHz: 23,
  settleSec: 0.6,
  gearRadPerM: 1.4,         // how far gears turn for each metre travelled
  dustEverySec: 0.35,
  sparkEverySec: 0.5,
  staggerFrac: 0.5,         // share of a transformation spent starting its parts

  // light
  flickerMaxHz: 2.5,
  flickerDepth: 0.35,
  chaseHz: 1.2,
  neonBuzzDepth: 0.12,
  haloK: 0.22,

  // water and air
  fishMps: 0.35,
  fishWagHz: 3,
  weedSwayM: 0.08,
  weedSwayHz: 0.35,
  bubbleMps: 0.6,
  causticHz: 0.5,
  clothSwayM: 0.06,
  clothSwayHz: 0.5,
  beadSwayRad: 0.05,
  smokeDriftMps: 0.4,
  gullMps: 7,
  sailMps: 0.8,
  shellRadPerSec: 0.8,

  // the slide show
  slideBlinkSec: 0.25,      // the dark between two slides

  // the stair that grows
  stairRunM: 16,            // length of the flight at rest
  stairGrowM: 64,           // how much longer it can become
  stairPitch: 0.5,          // rise over run
  stairLeadM: 14,           // how far ahead of the climber the top keeps
  stairGrowPerSec: 0.12,    // share of its full growth gained each second while chased
  stairWaveM: 0.07,         // ripple running through the treads as they move
  stairWaveHz: 1.6,

  // trains
  trainRumbleM: 0.006,
  expressMps: 26,
};

// The player's comfort settings, 0..1.
export const comfort = R => ({
  shake: R.settings?.shake ?? 1,
  flash: R.settings?.flash ?? 1,
  motion: R.settings?.motion ?? 1,
});
