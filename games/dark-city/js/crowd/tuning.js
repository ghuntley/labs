// Feel and cost of crowds. Units are in the names. Lists run over the tiers min, low, medium, high, ultra.
export const TUNE = {
  // level of detail
  lensDeg: 50, lensMin: 0.2, lensMax: 1.2,   // distances are judged as seen through this lens
  lodStick: 0.08, lodFadeSec: 0.35, cutM: 2.5, cullPadM: 0.4,
  texMax: [0, 1024, 2048, 4096, 4096],
  contactLiftM: 0.02,

  ranks: {
    sets: ['chamber', 'works'],              // sets whose assembly is loaded ahead
    keep: [0, 0.7, 1, 1, 1],                 // share of the given places filled
    kinds: [0, 2, 4, 4, 4],
    // where each level of detail ends, how many may use it, and the triangles all may spend
    lodM: [[], [0, 6, 14], [7, 13, 22], [11, 20, 34], [15, 26, 44]],
    lodMax: [[], [0, 4, 40], [4, 16, 90], [14, 70, 260], [30, 140, 500]],
    tris: [0, 75e3, 125e3, 480e3, 850e3],
    pullFrom: 2,                             // from this level on, all kinds share one draw
    jitterM: 0.16, jitterSide: 0.16, driftSide: 0.1, jitterRad: 0.2, heightVar: 0.06, girthVar: 0.07,   // side play is a share of the gap to the next
    lookRad: 0.3, lookDownMax: 0.3, lookEverySec: 9, lookTurnSec: 1.6, lookShiftRad: 0.22,
    swayRad: 0.012, swayHz: 0.13,
    bowSpread: 0.22,                         // share of the bow over which the ranks join in
    // light carried by `glow`
    upK: 1.0, topK: 1.0, upFallM: 1.6, gloss: 0.55, vary: 0.6, patchM: 16, roomK: 0.6, leatherRough: 0.34,
    crowdShade: 0.6, rim: 0.4, fill: 0.5,
    farHead: 0.18, farHeadM: [14, 40],
    contact: [0, 0, 0.5, 0.55, 0.55], contactM: 30,
  },
};
