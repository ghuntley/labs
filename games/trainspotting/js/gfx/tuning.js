// Feel and comfort values for drawing. Units are in the names.
export const R = {
  // faces
  jawScale: 0.78, jawMax: 0.8, mouthLight: 0.8,

  // screen treatments
  feverBeatHz: 1.1, feverBeatRiseHz: 0.7,

  // staged light
  clubBpm: 124, clubPulse: 0.35, clubSpot: 5, clubWash: 0.3, clubFlecks: 3, clubGuest: 0.55,
  floodGain: 1.0, floodPlayers: 0.4, floodKey: 1.0, floodBands: 0.12, floodShadow: 0.42,
  seaCaustics: 2.5, seaWeb: 1.1, seaShafts: 0.09,
  rideSweep: 1.6, rideGuest: 0.5, rideSweepMps: 9,
  stretchReach: 4, stretchFromM: 1.5,

  // crowds, per material tier (min, low, medium, high)
  crowdDetail: true, crowdFull: [0, 6, 10, 16], crowdNearM: [0, 3.5, 5, 7], crowdFarM: [0, 14, 20, 30], crowdBuildMs: 2,
};
