// Every number that shapes surface relief. Distances are metres, angles are cosines.

// Per quality tier.
// steps, refine, pxPerStep: bounds of the view march and the search inside its last step.
// fadeM: where relief has faded out. fadePx: projected shift in pixels below which it fades.
// shadowSteps, lamps: bounds of self-shadowing.
// minDepthM: library relief shallower than this is skipped.
// cutM, cutDepthM: silhouettes are cut within cutM of the camera, for relief at least cutDepthM deep.
// cutTris: largest mesh that takes the clipping program.
// finishM: reach of imperfections and weathering.
// heightPx, detailPx: largest texture edge kept.
// geoTris, loadMs, frameMs: geometry analysis budget per set, up front and per frame afterwards.
export const TIERS = {
  min: { on: false },
  low: { on: true, level: 1, steps: [4, 10], refine: 1, pxPerStep: 3, fadeM: 7, fadePx: 1.5, shadowSteps: 0, lamps: 0, minDepthM: 0.008, lodBias: 0.5,
    cutM: 3, cutDepthM: 0.02, cutTris: 4000, finishM: 14, heightPx: 256, detailPx: 512, geoTris: 40000, meshTris: 12000, loadMs: 40, frameMs: 2 },
  medium: { on: true, level: 2, steps: [5, 16], refine: 2, pxPerStep: 2.2, fadeM: 12, fadePx: 1.0, shadowSteps: 5, lamps: 1, minDepthM: 0.004, lodBias: 0.25,
    cutM: 6, cutDepthM: 0.012, cutTris: 20000, finishM: 24, heightPx: 512, detailPx: 512, geoTris: 90000, meshTris: 30000, loadMs: 80, frameMs: 3 },
  high: { on: true, level: 3, steps: [6, 28], refine: 4, pxPerStep: 1.5, fadeM: 22, fadePx: 0.6, shadowSteps: 8, lamps: 2, minDepthM: 0.002, lodBias: 0,
    cutM: 14, cutDepthM: 0.008, cutTris: 80000, finishM: 40, heightPx: 1024, detailPx: 1024, geoTris: 220000, meshTris: 80000, loadMs: 150, frameMs: 4 },
  ultra: { on: true, level: 4, steps: [8, 40], refine: 5, pxPerStep: 1.2, fadeM: 32, fadePx: 0.5, shadowSteps: 12, lamps: 3, minDepthM: 0.0015, lodBias: 0,
    cutM: 20, cutDepthM: 0.006, cutTris: 120000, finishM: 60, heightPx: 1024, detailPx: 1024, geoTris: 300000, meshTris: 120000, loadMs: 200, frameMs: 5 },
};

export const TUNE = {
  fadeShare: 0.4,          // share of fadeM over which relief fades out
  depthReach: 900,         // fade distance per metre of depth, capped by the tier's fadeM
  minReachM: 5,
  deepM: 0.05,             // relief deeper than this (facades, caverns) reaches further than fadeM
  deepReach: 4,            // by at most this factor
  maxSlope: 7,             // longest sideways travel per unit of depth on flat surfaces
  maxDepthM: 0.5,
  defaultDepthM: 0.02,
  defaultShadow: 0.8,
  shadowSoft: 6,           // higher is harder
  shadowMaxSlope: 6,
  shadowFade: 0.6,         // share of the fade distance over which self-shadowing runs
  scaleFollow: [0.6, 1.6], // how far library depth follows a material's texture scale
  cavity: 0.25,            // extra occlusion in deep recesses of custom materials without an aoMap
  puddleFill: [0.07, 0.05], // how far outside and inside a puddle's rim water rises from the joints over the tops
  stepTexels: 1.5,         // log2 of the texels one march step may span before the height is blurred
  ripplePx: [5, 11],       // pixels per period of fine ripple between which it is filtered out
  rippleShift: [0.12, 0.3], // shift of that ripple, as a share of its period, at which filtering sets in
  depthPerWidth: 0.12,     // relief is held below this share of a face's width
  depthPerRadius: 0.2,     // and below this share of a curved surface's radius
  cutFade: 0.3,            // share of cutM over which cutting eases out
  bevelCut: 1.6,           // bevels up to this many relief depths wide are cut as one sharp edge
  maxContactTests: 2500,  // contact tests per mesh; edges beyond stay uncut

  detailM: 1.6,            // size of one tile of the detail texture
  macroM: 9.7,             // size of its broad second reading
  wearShare: 0.09,         // width of edge wear as a share of face width
  wearMinM: 0.007,
  wearMaxM: 0.032,
  wearPatchM: 2.6,         // size of the tile whose noise gathers wear into stretches
  wearThreshold: 1.62,     // noise level wear starts at; higher leaves more of an edge intact
  wearGain: 0.95,          // how far that level drops per unit of wear

  sssWrap: 1.3,            // light carried past the terminator
  sssThrough: 0.45,        // light passing through thin surfaces
  sssForward: 0.6,         // forward scattering when looking toward the light

  keepGrime: [0.35, 0.8],  // share of the library's own grime kept under this layer: default, authored
  keepWear: [0.3, 1],      // the same for its wear, which vanishes when merely halved

  heightWaitMs: 4000,      // longest a set waits for its height maps
};
