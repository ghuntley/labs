// Feel and comfort values for drawing. Units are in the names.
export const R = {
  // screen treatments
  feverBeatHz: 1.1, feverBeatRiseHz: 0.7,

  // staged light
  clubBpm: 124, clubPulse: 0.35, clubSpot: 5, clubWash: 0.3, clubFlecks: 3, clubGuest: 0.55,
  floodGain: 1.0, floodPlayers: 0.4, floodKey: 1.0, floodBands: 0.12, floodShadow: 0.42,
  seaCaustics: 2.5, seaWeb: 1.1, seaShafts: 0.09,
  rideSweep: 1.6, rideGuest: 0.5, rideSweepMps: 9,
  stretchReach: 4, stretchFromM: 1.5,

  // light set for each shot
  // strengths are irradiance at unit exposure; angles in radians off the lens axis and off the face
  keyIndoor: 2.2, keyNight: 1.8, keyDay: 1.3, keyAngle: 1.05, keyAngleMin: 0.7, keyAngleMax: 1.6, keyOffFace: 0.8, keyLift: 0.45, keyNeutral: 0.45,
  keyFill: 0.28, keyFall: 0.4, keyLamps: 0.45, keySun: 0.6, keyComp: 0.7, keyMost: 7, keyFloor: 0.6, dayFill: 0.6, keyRim: 0.75, keySpill: 0.12, lampGain: 1.8, figAmbient: 0.45,
  poolDepth: 0.4, poolReachM: 3.2, poolLift: 0.15,

  // overall calibration toward low-key 35 mm: exposure indoors and out, contrast, lamp warmth held back, haze
  expIndoor: 0.72, expOutdoor: 0.85, conIndoor: 1.1, conPivot: 0.32, satIndoor: 0.92, lampCalm: 0.5, shapeGain: 1.5, shapeMid: 0.6, airGain: 0.6, bakeGain: 0.85, outGain: 1.1,

  // effects
  cardOverMean: 5, beamGain: 5.5, beamOnAir: 3, moteGain: 1.4, rainGain: 0.35, glowGain: 0.8, puffGain: 1.3, debrisLingerSec: 3, clubBeam: 1.3,

  // outdoors: how far hidden sky darkens a place and how much brighter it is overhead
  skyShade: 1.0, skyDome: 1.0, skyReachM: 4, streetEveryM: 25, streetEverySec: 8,

  drinkGlow: 1.0, // how much of the room's light gathers in a drink

  fineCars: 6, fineCarM: 45, // how many cars wear their close-up model, and how far off

  // print stock: strength of its colour, depth of toe, halation fringe, diffusion
  filmIn: [1, 0.25, 0.2, 0.15], filmOut: [0.7, 0.18, 0.1, 0.1], filmShade: [0.86, 1.04, 1.02], filmHigh: [1.02, 1.0, 0.95],

  // camera
  bokehGain: 2.6, shutter: 0.4, playShutter: 0.5, settleFrames: 4,
};
