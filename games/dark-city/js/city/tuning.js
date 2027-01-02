// Every number that shapes how the city looks and moves. Units are in the names.
export const TUNE = {
  // switches
  on: { telescope: true, slide: true, wobble: true, tremor: true, sprout: true, grind: true, dust: true, glow: true, cityLight: true, reflections: true, flicker: true },

  // layout
  rebuildWidthRatio: 0.28, // width change that triggers a fresh bay layout
  spareStoreys: 6,

  // distance levels, metres at q.city = 1
  nearM: 70,
  midM: 170,
  lodHysteresis: 0.12,
  maxNear: [0, 4, 7, 12, 16],
  maxMid: [6, 18, 30, 48, 64],
  maxLive: [0, 5, 8, 14, 20], // buildings drawn storey by storey while they move

  // transformation
  energyRiseHz: 5,
  energyFallHz: 1.6,
  telescopeDepthM: 0.55, // how far an emerging storey sits inside the one above
  telescopeSpanStoreys: 1.6,
  telescopeOvershoot: 0.12,
  slideM: 0.9, // travel of sliding facade panels
  slideHz: 0.7,
  rippleM: 0.18, // breathing of storeys while moving
  rippleHz: 1.3,
  twistStep: 0.35, // 0 smooth helix .. 1 each storey turns as a block
  twistLeadRad: 0.05,
  wobbleHz: 1.1,
  wobbleDamp: 0.28,
  wobblePerAccel: 0.03,
  wobbleMaxM: 0.9,
  tremorM: 0.035,
  tremorHz: 17,
  sproutS: 2.6,
  sproutStagger: 0.55,
  sproutOvershoot: 1.5,
  morphBandM: 5, // depth of the zone where one style consumes another
  morphSwellM: 0.35,
  restyleS: 3,
  grindGapM: 0.6,
  grindBiteM: 0.15, // fresh overlap at which two masses begin to grind
  grindEveryS: 0.22,

  // dust
  dustEveryS: 0.35,
  dustMaxPerS: 14,
  dustRangeM: 140,
  ownDust: 220,
  fxDustK: 4, // scale handed to fx.burst('dust')

  // light
  windowK: 1.7,
  shopK: 2.2,
  signK: 3.2,
  glowK: 1.0,
  glowColor: [1.0, 0.68, 0.30],
  strainColor: [1.0, 0.48, 0.18],
  glowPulseHz: 0.45,
  flickerMaxHz: 3, // no light in the city flashes faster
  streetGlowK: 0.5, // warm light thrown up the walls from the street
  streetGlowM: 9,
  skyFillK: 0.12,
  floodK: 0.35,
  lampK: 60, // three.js units for one street lamp
  lampRangeM: 22,
  maxLamps: [0, 8, 14, 24, 32],
  poolK: 0.5, // light one lamp leaves in the ground map
  glintK: 6,
  headK: 120,
  cabinK: 1.2, // faint fill inside a car so that faces read
  ferryK: 500,
  mapK: 1,
  modelMapK: 0.8, // share of that light falling on cars and furniture
  propLightK: 1, // scale on the lights carried by street props

  // skyline
  churnRate: 1,
  skylineFog: 1,

  // the world seen from outside
  orbitTiltRad: 0.22,
  sunBearing: -2.75, // yaw toward the star; 0 is +Z
  sunSwing: -1.0, // how far round from the visible star its light seems to come
  orbitLean: -1.3, // how far round from the star the face of the world leans
  sunLowRad: -0.1,
  sunHighRad: 0.08,

  // streets and traffic
  kerbM: 0.1,
  walkM: 3.2,
  lampSpacingM: 34,
  trafficPerKm: 14,
  trafficMax: [3, 6, 10, 16, 22],
  trafficSpeed: 10, // m/s
  trafficAccel: 2.2,
  trafficBrake: 5,
  trafficTurnSpeed: 4.5, // m/s
  trafficRangeM: 130, // cars are kept within this of the camera
  trafficNearM: [0, 18, 28, 45, 60], // full detail inside this
  trafficBeams: [0, 0, 1, 3, 4], // real headlamps
  beamK: 0.5, // pool of headlamp light on the road
  stopLineM: 4.6, // from the edge of a crossing
  signalShare: 0.5, // share of junctions with signals
  signalGreenS: 8,
  signalAmberS: 2,
  signalClearS: 1,
  parkMinRoadM: 11.5,
  // traffic around a car driven by the story
  escortAheadM: 34,   // gap kept by cars in front of it
  escortBehindM: 12,  // extra gap kept by cars following it
  escortClearM: 70,   // how far ahead cross traffic waits for it
  escortShare: 0.75,  // share of cars placed on its road
  propNearM: [0, 22, 32, 50, 65],
  propFarM: [90, 140, 200, 280, 340],
  propDensity: [0.3, 0.6, 0.8, 1, 1.2],
  freezeS: 1.2,
  wetDefault: 0.75,
};
