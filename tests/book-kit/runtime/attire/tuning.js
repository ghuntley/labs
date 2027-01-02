// Tunable values for attire. Units are in the names.
export const TUNING = {
  // secondary motion
  simStepS: 1 / 60,
  simMaxSteps: 3,
  simIterations: 4,
  gravityMps2: 9.81,
  teleportM: 2.5,
  simRangeM: 22,
  inertia: 0.8,            // share of the body's travel the cloth feels
  maxSpeedMps: 12,         // travel faster than this is carried rigidly
  carrierInertia: 0.15,    // inertia while riding a carrier (look.setCarrier)
  skirtCarry: 0.6,
  settleSteps: 12,
  windGain: 1.0,
  gustHz: 0.27,
  flutterMps: 1.2,
  trailPerMps: 0.07,       // lean of hanging cloth per m/s of air
  trailMax: 0.45,
  trailEasePerS: 5,
  poolSpread: 0.45,        // share of excess hem length that spreads over the floor
  collidePadM: 0.02,
  floatSlack: 2.5,         // extra freedom without gravity
  floatDriftMps: 0.25,
  // open coats part around the legs in kicks and deep lunges (parting.js)
  coatPart: 1,
  coatKickFrom: 1.0, coatKickFull: 1.4,     // radians
  coatLungeFrom: 0.88, coatLungeFull: 1.15, // radians
  coatPartMin: 1.1, coatPartMax: 2.2,       // radians from the front centre
  coatPartFlare: 0.06, coatPartGait: 0.5,
  coatPartIn: 28, coatPartOut: 8,           // 1/s
  coatPartCarry: 0.5,
  coatRecline: 0, coatReclineSpread: 1, coatReclineSweep: 0.1,
  coverPadM: 0.004,        // extra ease over a minor's loose fixed clothing
  // level of detail, camera distance at a 50 degree lens
  lod1M: 9,
  lod2M: 22,
  // shading
  clothDetail: 1.0,
  hairShine: 1.0,
  flashGain: 1.0,
  glowGain: 1.0,
};

// Per tier: texture cap, weave size, base LOD, hair card share, simulation quality.
export const TIERS = {
  min: { tex: 256, weave: 0, lod: 2, hair: 0.25, hairTex: 256, sim: 0, fringe: false },
  low: { tex: 512, weave: 256, lod: 1, hair: 0.45, hairTex: 512, sim: 1, fringe: false },
  medium: { tex: 1024, weave: 256, lod: 0, hair: 0.7, hairTex: 1024, sim: 1, fringe: true },
  high: { tex: 2048, weave: 512, lod: 0, hair: 1, hairTex: 2048, sim: 2, fringe: true },
  ultra: { tex: 2048, weave: 512, lod: 0, hair: 1, hairTex: 2048, sim: 2, fringe: true },
};
