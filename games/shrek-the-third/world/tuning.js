// Tuning for the world kit. Pure data. Arrays indexed by tier run min, low, medium, high, ultra.

export const TERRAIN = {
  cellM: 1,                              // target spacing of mesh vertices when `res` is not given
  maxRes: [64, 128, 160, 220, 256],
  splatM: 0.35,                          // target metres per splat texel
  maxSplat: [128, 256, 384, 512, 768],
  texSize: [128, 256, 512, 512, 1024],
  maxLayers: 8,
  slopeSoftDeg: 6, heightSoftM: 1.5, edgeSoftM: 0.8,
  rockFromDeg: 30, rockFullDeg: 42,      // automatic rock on steep ground
  shoreM: 0.9,                           // automatic shore band above the water line
  wetM: 0.7,                             // damp band above the water line
  blendDepth: 0.3,                       // smaller gives crisper height blending
  farTileK: 0.23, farFromM: 12, farToM: 60,
  cavityK: 0.5,
};

export const GRASS = {
  perM2: 6,                              // clumps per square metre at density 1 on high
  maxClumps: [1000, 5000, 9000, 14000, 20000],
  chunkM: 12,
  fadeFromM: [8, 10, 13, 16, 20], fadeToM: [14, 20, 26, 32, 40],
  windK: 1,
  maxSlopeDeg: 42,
  refreshM: 3,
  nearK: 0.6,                            // share of the fade distance drawn with full clumps
};

export const DECAL = { liftM: 0.012, drapeCellM: 0.5, maxDrape: 10 };

export const BACKDROP = { radiusM: 450, segments: [64, 96, 128, 192, 256], trees: [80, 220, 400, 650, 900], houses: [40, 90, 150, 220, 300] };

export const CLUTTER = {
  perM2: 0.09,                           // groups per square metre at density 1
  maxGroups: [10, 40, 70, 110, 150],
  maxTris: [6000, 30000, 60000, 100000, 140000],
  keepOutM: 2,
  wallGapM: 0.06,
  flatM: 0.22,                           // anything lower than this may lie in the open
  maxStepM: 0.35,
  batchCellM: 32,
  neatGapM: 3.5,                         // spacing between pieces in tidy rooms
};

export const DRESS = {
  density: 0.5,
  markClearM: 1.8, pathClearM: 1.3, propClearM: 0.8,
  maxAreaM: 70,                          // half extent dressed around the marks
  scanCellM: 0.4, maxScan: 256,
  reachM: 6,                             // how far wild growth strays past invisible fences
  decalsPerM2: 0.025, maxDecals: 40,
  grassK: 0.7,
  wallDecalY: 1.6,
  amountK: 1.3,                          // scales the requested density
  maxGroups: [6, 16, 24, 32, 40], maxDecals: 24, trisK: 0.5,
  gapM: 1.6,                             // spacing between groups
  folkClearM: 1.3,                       // room left around crowd members
  frontM: 1.0,                           // open floor needed in front of a piece against a wall
};
