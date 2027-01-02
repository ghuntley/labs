// Every number that shapes surfaces. Lengths in metres (M), sizes in pixels (Px).

// Per tier.
// texPx, dataPx: largest albedo and data edge.  steps: bounds of the view march.  refine: search steps in the last interval.
// reachM: where relief has faded out.  minDepthM: shallower relief is not marched.  fadePx: projected shift below which it fades.
// shadowSteps, lamps: self-shadowing.  cutM, cutDepthM: silhouettes within cutM for relief at least cutDepthM deep.
// offsetM: reach of written parallax depth.  ageM: reach of fine ageing.  prepTris: geometry analysed automatically.
export const TIERS = {
  min:    { level: 0, texPx: 256, dataPx: 0, steps: null, aniso: 1, prepTris: 0 },
  low:    { level: 1, texPx: 512, dataPx: 512, aniso: 4, steps: [4, 10], refine: 1, pxPerStep: 3, reachM: 8, minDepthM: 0.008, fadePx: 1.5, lodBias: 0.5,
            shadowSteps: 0, lamps: 0, cutM: 4, cutDepthM: 0.018, offsetM: 0, stochastic: 0, ageM: 14, ripples: 0, prepTris: 30000, detailPx: 256 },
  medium: { level: 2, texPx: 1024, dataPx: 512, aniso: 4, steps: [6, 16], refine: 2, pxPerStep: 2.2, reachM: 14, minDepthM: 0.004, fadePx: 1.0, lodBias: 0.25,
            shadowSteps: 6, lamps: 0, cutM: 8, cutDepthM: 0.012, offsetM: 0, stochastic: 1, ageM: 24, ripples: 1, prepTris: 80000, detailPx: 512 },
  high:   { level: 3, texPx: 2048, dataPx: 2048, aniso: 8, steps: [8, 32], refine: 4, pxPerStep: 1.4, reachM: 24, minDepthM: 0.002, fadePx: 0.6, lodBias: 0,
            shadowSteps: 10, lamps: 1, cutM: 16, cutDepthM: 0.008, offsetM: 8, stochastic: 2, ageM: 40, ripples: 2, prepTris: 200000, detailPx: 1024 },
  ultra:  { level: 4, texPx: 2048, dataPx: 2048, aniso: 16, steps: [12, 48], refine: 5, pxPerStep: 1.1, reachM: 36, minDepthM: 0.0015, fadePx: 0.5, lodBias: -0.25,
            shadowSteps: 14, lamps: 2, cutM: 24, cutDepthM: 0.006, offsetM: 16, stochastic: 2, ageM: 60, ripples: 3, prepTris: 300000, detailPx: 1024 },
};

export const TUNE = {
  fadeShare: 0.4,          // share of reachM over which relief fades
  reachPerDepth: 1100,     // metres of reach per metre of depth, capped by the tier
  minReachM: 6,
  deepM: 0.05,             // deeper relief reaches up to deepReach times further
  deepReach: 3,
  maxSlope: 8,             // longest sideways travel per unit sunk
  maxDepthM: 0.5,
  depthPerWidth: 0.12,     // relief stays below this share of a face's width
  depthPerRadius: 0.2,     // and of a curve's radius
  stepTexels: 1.5,         // log2 texels one step may span before the height is blurred
  shadow: 0.85,
  shadowSoft: 7,
  shadowMaxSlope: 6,
  shadowFade: 0.65,
  cutFade: 0.3,
  scaleFollow: [0.6, 1.6], // how far depth follows texture scale
  jitter: 0.5,             // share of a step dithered per pixel under temporal AA

  detailM: 1.6,            // one tile of shared/detail
  macroM: 11.3,            // one tile of shared/noise at its broad reading
  midM: 2.9,
  hexCells: 1.7,           // stochastic cells per tile edge
  wearShare: 0.08, wearMinM: 0.008, wearMaxM: 0.035,
  bevelM: 0.004,           // shading bevel on sharp convex edges
  riseM: 0.7,              // height dirt climbs from the ground
  streakM: 1.6,            // length of streaks under a ledge
  cornerM: 0.25,           // reach of dirt out of inner corners

  dirtColor: [0.05, 0.042, 0.034],
  dustColor: [0.32, 0.29, 0.25],
  mossColor: [0.055, 0.075, 0.02],
  rustDark: [0.055, 0.028, 0.018], rustColor: [0.125, 0.058, 0.03], rustBright: [0.2, 0.095, 0.045],
  snowColor: [0.82, 0.85, 0.9],
  waterRough: 0.03,
  puddleM: 9.0,            // one tile of the noise that places puddles
  wetRough: 0.28,
  rippleM: 0.35, rippleHz: 1.1,

  prepFrameMs: 4,
  scanEveryS: 1,
};
