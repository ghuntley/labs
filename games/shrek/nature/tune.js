// Tuning for wind, ground cover, water and level of detail.
export const TUNE = {
  on: { wind: true, bend: true, grass: true, seeThrough: true, ripples: true, reflect: true, backdrop: true, clutter: true, decals: true, impostors: true, ambience: true },
  windSwayM: 0.22, windHz: 0.35, flutterM: 0.035, flutterHz: 2.6, gustScale: 0.03,
  bendRadiusM: 0.9, bendPushM: 0.45, maxBenders: 6,
  grassRangeM: [0, 18, 30, 36, 44], grassPerM2: [0, 4, 5, 6, 8], grassNear: 0.35, grassChunkM: 6, grassHeightM: 0.42,
  treeLodM: [0, 10, 13, 18, 26], treeFarM: [0, 30, 42, 60, 85], plantLodM: [5, 8, 10, 14, 20], plantCullM: [20, 35, 50, 65, 85],
  // models up to this many triangles are merged into shared meshes, within a total budget
  mergeTris: 420, mergeBudget: [40e3, 80e3, 120e3, 180e3, 260e3],
  shadowTreeM: [0, 30, 50, 60, 80], shadowPlantM: [0, 10, 14, 20, 28],
  // triangles allowed in the nearest two detail levels of trees, and of everything else
  treeBudget: [0, 30e3, 60e3, 110e3, 220e3], plantBudget: [15e3, 30e3, 55e3, 100e3, 200e3], cullMarginM: 3, shadowReachM: 22,
  lodHysteresis: 0.1, lodEverySec: 0.2,
  seeThroughRadiusM: 1.1,
  beltFromM: 16, beltDepthM: 34,   // where woodland thickens around the walked ground
  rippleLifeSec: 2.6, rippleEveryM: 0.7, rippleIdleSec: 1.8, maxRipples: 16,
  terrainPomM: 14,
};
