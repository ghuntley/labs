// Tunable values for attire. Units are in the names.
export const TUNING = {
  // secondary motion
  simStepS: 1 / 60,
  simMaxSteps: 4,
  simIterations: 4,
  gravityMps2: 9.81,
  teleportM: 1.5,
  simRangeM: 22,
  inertia: 0.8,            // share of the body's travel the cloth feels
  maxSpeedMps: 12,
  settleSteps: 20,
  windGain: 1.0,
  gustHz: 0.27,
  trailPerMps: 0.06,       // lean of hanging cloth per m/s of air
  trailMax: 0.5,
  collidePadM: 0.02,
  // level of detail, camera distance at a 50 degree lens
  lod1M: 9,
  lod2M: 22,
  // shading
  clothDetail: 1.0,
  hairShine: 1.0,
  flashGain: 0.6,
};

// Per tier: texture cap, weave size, base LOD, hair card share, simulation quality.
export const TIERS = {
  min: { tex: 256, weave: 0, lod: 2, hair: 0.25, sim: 0, fringe: false },
  low: { tex: 512, weave: 256, lod: 1, hair: 0.45, sim: 1, fringe: false },
  medium: { tex: 1024, weave: 256, lod: 0, hair: 0.7, sim: 1, fringe: true },
  high: { tex: 2048, weave: 512, lod: 0, hair: 1, sim: 2, fringe: true },
  ultra: { tex: 2048, weave: 512, lod: 0, hair: 1, sim: 2, fringe: true },
};
