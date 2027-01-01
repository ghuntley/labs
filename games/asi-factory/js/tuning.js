// Every balance and feel number lives here. Times are seconds unless the name says otherwise.

export const R = {
  tickHz: 20,
  mapSize: 64,
  maxCatchUpTicks: 400,

  // logistics
  beltTilesPerSec: 2.5,
  beltGapTiles: 0.5,
  expressBeltMul: 1.6,
  maxBelts: 1400,
  maxBuildings: 320,
  maxPathTiles: 120,
  inputBufferCrafts: 3,
  outputBufferCrafts: 2,
  grabEveryTicks: 3,
  baseReachTiles: 1,
  gateItemsPerSec: 1,
  gateKeepFrac: 0.1,

  // economy
  stockCap: 9999,
  limits: { raw: 300, part: 400, data: 150, ship: 9999, plate: 800, wire: 800, frame: 400, chip: 300, lattice: 150, star: 300 },
  startStock: { plate: 200, wire: 80 },
  salvageEverySec: 2, // the Core trickles plates while the stock is nearly empty
  salvageFloor: 40,
  handMineItems: 2,
  handMineCooldownSec: 0.25,

  // power (kW)
  coreKw: 500,
  coreCoverTiles: 11,
  pylonCoverTiles: 5,
  genCoverTiles: 4,
  linkTiles: 11,
  burnerKw: 800,
  burnerKjPerCarbon: 4000,
  solarKw: 300,
  fusionKw: 6000,
  idleDrawFrac: 0.1,
  minSatisfaction: 0.15,

  // research
  coreResearchPerSec: 0.5,
  labResearchPerSec: 1,
  labLinkBonus: 0.1,
  labLinkMax: 3,

  // production multipliers
  drillMul: 1.5,
  overclockMul: 1.4,
  clusterMul: 1.5,
  recursiveMul: 1.25,
  wellBaseMul: 1,
  wellPerSystem: 0.15,

  // overdrive: a short burst of excess power
  surgeSec: 10,
  surgeCooldownSec: 90,
  surgeMul: 2,

  // conquest
  fleetCap: 4000, // in fleet strength
  awakeGift: { swarm: 40, plate: 300, frame: 80, circuit: 60, chip: 40 },
  travelSec: 4,
  battleTickSec: 0.5,
  counterMul: 1.8,
  weakMul: 0.6,
  garrisonRegenPerSec: 0.01,
  lanceCooldownSec: 20,
  lanceDamage: 300,
  reprisalEverySec: 150,
  reprisalWarnSec: 40,
  reprisalScale: 0.55,
  suppressSec: 60,
  maxFleets: 4,
};

// Feel. `on` switches individual patterns off for comparison.
export const F = {
  on: { shake: true, particles: true, springs: true, glide: true, autoPylons: true, autoFace: true, streaks: true, hints: true, glow: true },
  maxFrameSec: 0.1,
  // camera
  tilePx: 40,
  zoomMin: 0.35,
  zoomMax: 2.4,
  zoomStart: 1, // multiplier on the fitted desktop zoom
  zoomPhone: 0.62,
  zoomSmoothing: 14,
  panSmoothing: 12,
  keyPanPxPerSec: 900,
  keyPanAccelPerSec: 14,
  glideDecayPerSec: 5,
  glideMaxPxPerSec: 2600,
  wheelZoomStep: 1.0016,
  // input
  dragStartPx: 8,
  touchDragStartPx: 12,
  snapTiles: 1,
  // feedback
  placeSpringHz: 4.2,
  placeSpringDamp: 0.34,
  placePop: 0.28,
  refuseShakeMs: 260,
  refuseGapMs: 180,
  streakResetSec: 0.7,
  streakMaxSteps: 14,
  traumaDecayPerSec: 1.4,
  shakeMaxFrac: 0.012,
  shakeResearch: 0.15,
  shakeAwaken: 1,
  shakeCapture: 0.4,
  shakeLance: 0.7,
  countUpSec: 0.6,
  shortageAfterSec: 8,
  starveAfterSec: 8,
  toastSec: 3.6,
  bannerSec: 3.2,
  awakenSec: 7,
  awakenClimaxSec: 3, // the Core transforms here
  hintIdleSec: 50,
  autosaveSec: 20,
  undoDepth: 40,
  maxParticles: 500,
  // net
  sendEverySec: 0.5,
  retryMs: 1500,
  maxRetryMs: 30000,
};
