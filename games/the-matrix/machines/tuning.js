// Feel and budget of the machines. Distances in metres, times in seconds, rates per second.

// What each quality level spends. `level` 0 is the full model, 1 the reduced one, 2 the swarm shell.
export const BUDGET = {
  min:      { level: 2, tex: 256,  arms: 10, nodes: 10, sides: 4, rings: 1, heroes: 0, swarm: 30,  lod: [0, 8, 30], impostor: 0,  shadow: false, sparks: 0,  arcs: 0,  lights: 0, detail: false },
  low:      { level: 1, tex: 512,  arms: 10, nodes: 12, sides: 5, rings: 1, heroes: 1, swarm: 60,  lod: [3, 14, 60], impostor: 60, shadow: false, sparks: 16, arcs: 4,  lights: 1, detail: false },
  handheld: { level: 1, tex: 1024, arms: 12, nodes: 12, sides: 5, rings: 1, heroes: 1, swarm: 90,  lod: [3, 16, 90], impostor: 120, shadow: false, sparks: 24, arcs: 6, lights: 1, detail: false },
  medium:   { level: 1, tex: 1024, arms: 14, nodes: 14, sides: 6, rings: 2, heroes: 2, swarm: 160, lod: [8, 40, 160], impostor: 200, shadow: true, sparks: 40, arcs: 8, lights: 2, detail: true },
  high:     { level: 0, tex: 2048, arms: 16, nodes: 20, sides: 10, rings: 3, heroes: 3, swarm: 260, lod: [14, 70, 260], impostor: 300, shadow: true, sparks: 64, arcs: 12, lights: 3, detail: true },
  ultra:    { level: 0, tex: 2048, arms: 16, nodes: 22, sides: 10, rings: 3, heroes: 4, swarm: 400, lod: [24, 110, 400], impostor: 500, shadow: true, sparks: 96, arcs: 16, lights: 4, detail: true },
};

export function budgetFor(q = {}) {
  const d = q.detail ?? 2;
  if (d <= 0) return BUDGET.min;
  if (d === 1) return BUDGET.low;
  if (q.handheld) return d >= 3 ? BUDGET.medium : BUDGET.handheld;
  return d === 2 ? BUDGET.medium : d === 3 ? BUDGET.high : BUDGET.ultra;
}

export const TUNE = {
  // chain simulation
  stepSec: 1 / 60,          // fixed simulation step
  maxSteps: 6,              // steps per frame before time is dropped
  teleportM: 12,            // a jump further than this in one frame resets the chains
  settleSec: 1.2,           // pre-roll so a new machine starts in motion
  dragPerSec: 3.2,
  inherit: 0.82,            // share of the body's motion the chains take along at once
  maxLagMps: 30,            // body speed beyond this adds no more lag

  // pose blending
  blendPerSec: 2.6,
  blendDeadPerSec: 3.5,
  staggerSec: 0.35,         // spread of start times between arms

  // tentacles
  lengthM: 8,
  radiusM: 0.19,
  linkPitch: 0.95,          // length of one link in radii
  indoorLength: 0.55,       // share of the length used inside the ship, where space is tight
  camKeepM: 2.6,            // arms bend away from the camera inside this
  waveHz: 0.55,
  waveLen: 1.15,            // waves along one arm

  // grabbers
  armSpringHz: 2.2,
  armDamping: 0.55,
  lashPeriodSec: 1.5,
  lashWindup: 0.55,         // share of the period spent drawing back

  // body
  bobM: 0.07,
  crawlLevel: 0.75,         // share of the pitch a crawler takes out of its body
  leanRad: 0.12,
  eyesPerSec: 8,
  eyesDiePerSec: 3,

  // searching outside a window
  scanTurnRad: 0.7,         // how far the head turns off the line to the viewer
  scanPerSec: 1.5,
  scanFill: 0.42,           // share of the frame height the head is drawn up to
  scanNearM: 5,           // never drawn nearer the viewer than this
  scanLight: 5,             // strength of its own key light, in exposed units
  indoorLight: 3,           // the same inside the ship, so targets read
  murkColor: [0.035, 0.1, 0.12],
  murkGain: 1,
  windowRed: 0.06,          // share kept of the set's red tracking lamp
  windowRim: 0.25,          // and of its rim lamp
  windowBeam: 0.3,          // and of a searchlight it carries

  // look
  eyeGain: 2.0,            // brighter than this only pales in the tone curve
  tentGain: 1.6,
  haloGain: 0.3,
  rimGain: 1.0,
  glintGain: 1.0,

  // laser
  laserWidthM: 0.07,
  laserScale: 1.1,
  laserGain: 7,
  sparkLifeSec: 0.7,
  sparkMps: 5,

  // ship
  padGain: 3.2,
  padVolumeGain: 0.5,
  padArcGain: 6,
  padBoltGain: 6,           // long bolts between pads
  padLight: 60,             // light each group of pads throws on the hull
  wakeFromMps: 8,           // speed at which discharge starts trailing astern
  wakeFullMps: 13,
  wakePerSec: 3,
  powerPerSec: 3,
  chargePerSec: 4,

  // swarm
  swarmMin: 4,              // scripted Sentinels that call up a swarm
  swarmSpacingM: 6.5,
  swarmAccel: 40,
  swarmMaxMps: 70,
  swarmSnapM: 60,
  swarmClearM: 14,
  swarmSightM: 32,          // a detailed machine nearer than this gets a clear sightline
  swarmGravity: 14,
  empMps: 60,
  empDelaySec: 0.3,
  lodNearM: 35,
  lodMidM: 90,
  lodFarM: 240,
};
