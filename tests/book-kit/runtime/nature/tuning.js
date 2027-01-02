// Tunable values for the nature module. Units are in the names.

export const TUNING = {
  // sky
  sunTopIrradiance: 4.6,          // sunlight above the atmosphere; about 3.8 reaches the ground at noon
  ambientGain: 1.5,               // art gain on sky irradiance over the physical value
  ambientFloor: 0.36,             // least ambient as a share of direct sunlight; stands in for bounce and keeps shade readable
  ambientSaturation: 0.7,         // 1 keeps the full colour of the sky in the shade
  ambientBounce: 0.25,            // share of sunlit ground bounce mixed into ambient
  moonIrradiance: 0.22,           // moonlight used for playability at night
  nightSkyRadiance: [0.006, 0.009, 0.016],
  sunDiscRadiance: 60,            // cap on the visible disc, in scene units
  exposureRefIrradiance: 3.6,     // scene irradiance that maps to exposure 1
  exposureAdapt: 0.72,            // 0 fixed exposure, 1 full adaptation
  exposureMin: 0.5, exposureMax: 6,
  skyRefreshDeg: 0.35,            // sun movement that triggers a relight
  skyRefreshMinS: 0.25,
  fogAerialGain: 1.0,
  cloudShadowStrength: 0.75,
  cloudShadowSpanM: 6000,

  // terrain
  terrainMorphStart: 0.72,        // fraction of a LOD ring where morphing begins
  terrainFarRadiusM: 9000,
  terrainFarBlendM: 400,
  terrainPomFadeM: 28,
  terrainMacroM: 90,
  terrainShadowRebakeDeg: 1.5,
  pathFeatherM: 0.8,
  shoreBandM: 1.6,

  // vegetation
  leafAlbedoGain: 1.3,            // stands in for light bounced between leaves
  canopyAlbedoGain: 1.15,         // the same for grown canopies
  leafSaturation: 0.9,
  windDefaultMps: 3,
  windGustM: 38,
  windGustSpeed: 1.4,
  treeSwayPerMps: 0.0035,         // trunk tip displacement per metre of height per m/s
  branchSwayPerMps: 0.012,
  leafFlutterM: 0.025,
  grassBendPerMps: 0.09,
  grassFadeFrac: 0.4,
  maxPushers: 8,
  lodHysteresis: 0.08,
  scatterResortM: 3,
  lodFadeS: 0.4,

  // water
  waterIor: 1.333,
  waveLoopS: 60,
  shoreFoamM: 0.9,
  rippleLifeS: 3,

  // weather
  wetUpS: 20, wetDownS: 120, snowUpS: 90, snowDownS: 240,
};

// Per-tier budgets.
export const TIERS = {
  min: {
    shadowRangeM: 40,
    skyLut: [32, 32], skySteps: 10, envW: 64, cloudMode: 0, cloudW: 512, cloudSteps: 0, cloudLight: 0,
    terrainGrid: 16, terrainCellM: 2, terrainRange: 1.6, terrainTex: 128, terrainLayers: 3, splatRes: 128, pom: 0, triplanar: 0, antiTile: 0, farShadow: 0,
    grassBlades: 0, grassRadiusM: 0, grassCards: 0, lodDist: [0, 12, 35], treeRangeM: 400, treeThinM: 100, density: 0.35, smallRangeM: 20, impostorRes: 64, foliageNormal: 0, treeShadow: 0, maxTrees: 800, treeTris: 60e3,
    waterGrid: 32, waterWaves: 4, waterReflect: 0, waterRefract: 0, caustics: 0, planetSeg: 32,
  },
  low: {
    shadowRangeM: 60,
    skyLut: [48, 48], skySteps: 14, envW: 128, cloudMode: 1, cloudW: 1024, cloudSteps: 20, cloudLight: 3,
    terrainGrid: 16, terrainCellM: 1, terrainRange: 1.8, terrainTex: 512, terrainLayers: 5, splatRes: 256, pom: 0, triplanar: 1, antiTile: 0, farShadow: 1,
    grassBlades: 16000, grassRadiusM: 28, grassCards: 1, lodDist: [12, 35, 70], treeRangeM: 900, treeThinM: 160, density: 0.6, smallRangeM: 32, impostorRes: 96, foliageNormal: 0, treeShadow: 1, maxTrees: 3000, treeTris: 110e3,
    waterGrid: 64, waterWaves: 8, waterReflect: 0, waterRefract: 0, caustics: 0, planetSeg: 48,
  },
  medium: {
    shadowRangeM: 100,
    skyLut: [64, 64], skySteps: 16, envW: 128, cloudMode: 1, cloudW: 1536, cloudSteps: 32, cloudLight: 4,
    terrainGrid: 24, terrainCellM: 1, terrainRange: 1.8, terrainTex: 512, terrainLayers: 6, splatRes: 512, pom: 8, triplanar: 1, antiTile: 1, farShadow: 1,
    grassBlades: 26000, grassRadiusM: 26, grassCards: 0, grassFar: 5000, lodDist: [20, 55, 110], treeRangeM: 1400, treeThinM: 220, density: 0.8, smallRangeM: 45, impostorRes: 128, foliageNormal: 1, treeShadow: 1, maxTrees: 6000, treeTris: 200e3,
    waterGrid: 96, waterWaves: 12, waterReflect: 1, waterRefract: 1, caustics: 1, planetSeg: 64,
  },
  high: {
    shadowRangeM: 160,
    skyLut: [96, 64], skySteps: 24, envW: 256, cloudMode: 1, cloudW: 3072, cloudSteps: 64, cloudLight: 6,
    terrainGrid: 32, terrainCellM: 0.5, terrainRange: 2.0, terrainTex: 1024, terrainLayers: 7, splatRes: 1024, pom: 16, triplanar: 1, antiTile: 1, farShadow: 1,
    grassBlades: 120000, grassRadiusM: 40, grassCards: 0, grassFar: 16000, lodDist: [40, 110, 220], treeRangeM: 2000, treeThinM: 320, density: 1, smallRangeM: 70, impostorRes: 128, foliageNormal: 1, treeShadow: 1, maxTrees: 16000, treeTris: 900e3,
    waterGrid: 160, waterWaves: 16, waterReflect: 1, waterRefract: 1, caustics: 1, planetSeg: 96,
  },
  ultra: {
    shadowRangeM: 240,
    skyLut: [128, 96], skySteps: 32, envW: 256, cloudMode: 1, cloudW: 4096, cloudSteps: 96, cloudLight: 6,
    terrainGrid: 32, terrainCellM: 0.5, terrainRange: 2.5, terrainTex: 1024, terrainLayers: 8, splatRes: 1024, pom: 24, triplanar: 1, antiTile: 1, farShadow: 1,
    grassBlades: 220000, grassRadiusM: 54, grassCards: 0, grassFar: 30000, lodDist: [60, 160, 320], treeRangeM: 2800, treeThinM: 450, density: 1.25, smallRangeM: 110, impostorRes: 128, foliageNormal: 1, treeShadow: 1, maxTrees: 28000, treeTris: 1800e3,
    waterGrid: 224, waterWaves: 24, waterReflect: 1, waterRefract: 1, caustics: 1, planetSeg: 128,
  },
};
export const tierFor = q => TIERS[q?.name] || TIERS.high;
