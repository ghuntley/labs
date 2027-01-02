// Every number that shapes the effects. Units are in the names.
export const VFX = {
  // budgets per tier (low, medium, high, ultra)
  sparksMax: [700, 1400, 2600, 3600],
  puffsMax: [160, 320, 600, 800],
  debrisMax: [40, 90, 180, 260],
  ribbonSegsMax: [600, 1200, 2400, 3200],
  density: [0.45, 0.7, 1, 1.25],
  atlasMaxPx: [1024, 2048, 2048, 2048],

  // light
  ambientGain: 1.0,
  lampGain: 1.0,
  torchGain: 0.55,
  lightCellM: 0.75,
  lightRefreshS: 0.5,
  minAmbient: 0.02,
  flashGapS: 0.34,          // at most three flashes a second
  flashFloor: 0.15,         // share of a flash left when comfort flash is 0
  exposureRef: 1.3,         // emissive effects are tuned at this exposure
  exposureFollow: 0.6,

  // sparks
  sparkShutterS: 0.035,
  sparkMinPx: 1.1,
  sparkBounce: 0.42,
  sparkFriction: 0.7,
  sparkDragPerS: 1.6,
  sparkSplitChance: 0.12,

  // vapour
  puffFadeInS: 0.12,
  puffNearFadeM: 0.4,
  puffTurbulence: 0.35,
  steamPerS: 9,
  steamLifeS: 2.6,
  steamRiseMps: 1.3,
  steamAlpha: 0.2,
  cryoPerS: 2.2,
  cryoLifeS: 6,
  cryoDriftMps: 0.28,
  cryoAlpha: 0.3,
  mistPerS: 1.5,
  mistLifeS: 8,
  mistAlpha: 0.1,
  smokePerS: 3,
  smokeLifeS: 7,
  firePerS: 7,
  sparksPerS: 1.1,
  emitterRangeM: 70,

  // explosions
  blastLifeS: 2.2,
  blastRadiusM: 3.6,
  blastGain: 5,
  blastSoot: 0.16,
  blastLobes: 5,
  blastSparks: 40,
  blastDebris: 14,

  // beams and arcs
  beamHaloScale: 5,
  beamMinPx: 1.2,
  arcRestrikeS: 0.05,
  arcLevels: 5,
  arcBranches: 4,

  // debris
  debrisLifeS: 3.5,
  debrisBounce: 0.35,
  scorchLifeS: 8,

  // holograms
  holoGain: 1.25,
  holoLinePx: 1.25,
  holoBuildS: 0.7,
  holoSpinRadPerS: 0.12,
  holoLightI: 3,
  holoLightRangeM: 5,
  screenGain: 1.0,
  screenBobM: 0.012,

  // weather
  moteBoxM: 14,
  moteMinPx: 1.0,

  // firefall
  firefallGrid: [22, 30, 40, 46],
  firefallPeriodS: 9,
  firefallInS: 2.2,
};

export const tier = (arr, level) => arr[Math.max(0, Math.min(arr.length - 1, level - 1))];

// Limits sudden bright events to three a second.
export class FlashGate {
  constructor(gap = VFX.flashGapS) { this.gap = gap; this.last = -1e9; this.t = 0; }
  step(dt) { this.t += dt; }
  take() { if (this.t - this.last < this.gap) return false; this.last = this.t; return true; }
}
