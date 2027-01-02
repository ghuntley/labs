// Every number that shapes dressing. Distances in metres, times in seconds.

// Per quality level (R.q.detail 0..4).
// density scales how much is placed; tris and decals cap a set; reachM is how far from play
// dressing extends; viewM is the draw distance of a one-metre item; tex is the scale of atlases;
// dtris caps decal triangles; pageMin drops an atlas that only a few decals would use.
export const LEVELS = [
  { on: false, density: 0, decalDensity: 0, tris: 0, decals: 0, dtris: 0, reachM: 0, viewM: 0, tex: 0.25, dataTex: 0.25, shadows: false, lod: 1, cells: 0, contact: false, runs: false },
  { on: true, density: 0.45, decalDensity: 0.6, tris: 14000, decals: 90, dtris: 2500, reachM: 14, viewM: 26, tex: 0.5, dataTex: 0.5, pageMin: 6, shadows: false, lod: 1, cells: 24000, contact: true, runs: false },
  { on: true, density: 0.8, decalDensity: 0.9, tris: 34000, decals: 220, dtris: 6000, reachM: 20, viewM: 38, tex: 0.75, dataTex: 0.5, pageMin: 4, shadows: true, lod: 0.5, cells: 40000, contact: true, runs: true },
  { on: true, density: 1, decalDensity: 1, tris: 80000, decals: 360, dtris: 14000, reachM: 26, viewM: 55, tex: 1, dataTex: 1, pageMin: 2, shadows: true, lod: 0, cells: 60000, contact: true, runs: true },
  { on: true, density: 1.15, decalDensity: 1.15, tris: 130000, decals: 500, dtris: 22000, reachM: 32, viewM: 75, tex: 1, dataTex: 1, shadows: true, lod: 0, cells: 80000, contact: true, runs: true },
];

export function levelFor(q = {}) {
  const d = clampI(q.detail ?? 2);
  const L = { ...LEVELS[d], detail: d };
  if (q.handheld && d > 0) {
    L.tex = Math.min(L.tex, d >= 3 ? 0.75 : 0.5); L.dataTex = 0.5;
    L.tris = Math.round(L.tris * 0.7); L.dtris = Math.round(L.dtris * 0.7); L.pageMin = Math.max(L.pageMin || 0, 6); L.decals = Math.round(L.decals * 0.75); L.viewM *= 0.8; L.lod = Math.max(L.lod, 0.75);
    L.cells = Math.round(L.cells * 0.7);
  }
  if (q.shadows === 0) L.shadows = false;
  return L;
}
const clampI = d => Math.max(0, Math.min(4, Math.round(+d || 0)));

export const TUNE = {
  // analysis
  cellM: 0.25,              // finest floor grid
  maxTris: 260000,          // triangles kept for analysis
  stepM: 0.32,              // largest step between neighbouring floor cells
  headroomM: 1.7,
  wallProbeM: [0.35, 1.1, 1.8],
  topRangeM: [0.38, 1.9],   // height of ledges and table tops above the floor
  doorWidthM: [0.6, 2.6],
  minWallM: 1.9,            // shorter obstacles are furniture or parapets

  // clearances
  crampedK: 0.7,            // margins shrink to this in small rooms
  coreClearM: 0.3,          // gap between a low item and the middle of a route
  lowM: 0.3,                // items below this height count as low
  walkClearM: 0.55,         // around recorded walking
  routeClearM: 0.6,         // around routes between anchors
  anchorClearM: 0.9,
  useClearM: 1.0,
  fightClearM: 1.1,
  arenaClearM: [1.5, 3],    // margin around the floor a fight was seen to cover, small to large fights
  arenaClearK: 0.3,         // margin per metre of the fight's radius
  arenaSnapM: 2.5,          // strips narrower than this between an arena and a wall are cleared too
  arenaRoomM2: 400,         // an enclosed space up to this size is cleared whole
  arenaRoomShare: 0.4,      // when the fight covers this share of it
  arenaProudM: 0.1,         // deepest wall fitting allowed beside an arena
  lieClearM: 0.6,
  doorClearM: 1.0,
  stairClearM: 0.7,
  coverClearM: 0.9,
  vaultClearM: 0.8,
  propClearM: 0.35,
  movingClearM: 0.6,
  crowdClearM: 0.6,         // around background people
  camClearM: 0.6,           // around a scripted camera
  sightClearM: 0.35,        // around its line of sight
  sightSpread: 0.12,        // extra clearance per metre along the sight line, capped
  sightSpreadMaxM: 0.7,
  flatM: 0.07,              // items this low may lie on routes
  gapM: 0.02,               // between an item and the wall behind it
  passageM: 1.3,            // free width that must remain beside an item
  repeatGapM: 7,            // between two copies of a distinctive item
  ceilClearM: 2.15,         // lowest point of anything hung from a ceiling

  // decals
  decalLiftM: 0.0015,
  decalDepthM: 0.12,        // half thickness of the projection box
  decalMinFacing: 0.55,
  pomSink: 0.4,             // share of relief depth a decal sinks into
  pomHardMaxM: 0.022,       // hard decals avoid deeper relief
  pomFadeM: [0, 7, 12, 22, 32],
  pomReachPerM: 900,
  contactOpacity: 0.75,
  decalMaxTris: 48,         // above this a nearly flat decal becomes one quad

  // runtime guard
  guardEveryS: 0.1,
  guardActorM: 0.28,
  guardCamM: 0.45,
  guardSightM: 0.2,
  fadeShare: 0.18,
  cullMoveM: 0.75,
  viewMinM: 9,
  viewMaxM: 160,
  shadowMinM: 0.45,

  // look
  grime: 0.3,
  wear: 0.6,
  aoStrength: 0.85,
  bump: 1.0,
  // restraint of automatically placed clutter and marks; hand placements keep their colours
  mute: 1,                  // default strength, 0..1 in thirds; a theme's `mute` overrides it
  muteChroma: [0.2, 0.62],  // share of colour taken from quiet and from loud hues
  muteSat: [0.45, 0.85],    // saturation over which a hue counts as loud
  muteKnee: 0.2,            // linear albedo above which brightness rolls off
  muteSlope: 0.5,           // share of the brightness kept above the knee
};
