// Tuning for wind, ground cover, water and level of detail.
export const TUNE = {
  on: { wind: true, bend: true, grass: true, seeThrough: true, ripples: true, reflect: true, backdrop: true, clutter: true, decals: true, impostors: true, ambience: true },
  windSwayM: 0.22, windHz: 0.35, flutterM: 0.035, flutterHz: 2.6, gustScale: 0.03,
  bendRadiusM: 0.9, bendPushM: 0.45, maxBenders: 6,
  grassRangeM: [0, 14, 20, 28, 36], grassPerM2: [0, 4, 5, 6, 8], grassChunkM: 6, grassHeightM: 0.42,
  treeLodM: [0, 10, 14, 20, 28], treeFarM: [0, 32, 45, 65, 90], plantLodM: [5, 8, 11, 15, 20], plantCullM: [20, 35, 50, 65, 85],
  // triangles allowed in the nearest two detail levels of trees, and of everything else
  treeBudget: [0, 40e3, 80e3, 150e3, 260e3], plantBudget: [20e3, 40e3, 80e3, 140e3, 240e3], cullMarginM: 3, shadowReachM: 22,
  lodHysteresis: 0.1, lodEverySec: 0.2,
  seeThroughRadiusM: 1.1,
  rippleLifeSec: 2.6, rippleEveryM: 0.7, rippleIdleSec: 1.8, maxRipples: 16,
  terrainPomM: 14,
};
