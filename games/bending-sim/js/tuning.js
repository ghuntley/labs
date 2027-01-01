// Every tuning number in one place. Units are in the names:
// C = cells, S = seconds, Ms = milliseconds, Deg = degrees Celsius (or angle for the camera).

// Simulation rules. Shared with the hub, so changing these changes online play.
export const R = {
  W: 128, H: 80,          // cells across the diorama
  tickHz: 20,
  atmoDiv: 4,             // one air cell per 4x4 ground cells
  minH: 0.5, maxH: 26,

  // Water
  gravity: 22, waterDamp: 0.985, waterSub: 2, maxFlux: 30,
  feedPerS: 0.5, dryDepth: 0.004, soakPerS: 0.02, evapPerS: 0.0015, seepPerS: 0.012,
  erodeK: 0.010, erodeCap: 0.05, depositK: 0.08, minErodeSpeed: 2.2,

  // Heat (degrees)
  ambient: 18, relaxPerS: 0.10, conduct: 0.9, waterMass: 3,
  freezeDeg: 0, boilDeg: 100, igniteDeg: 240, bakeDeg: 330, glassDeg: 620, meltDeg: 900, lavaDeg: 1250, solidDeg: 640,
  freezePerS: 1.6, meltIcePerS: 0.012, boilPerS: 0.004, lavaCoolPerS: 20, quenchPerS: 2.5,

  // Lava
  lavaFlow: 0.3, lavaYield: 0.015,

  // Ground
  mudAt: 0.62, dryPerS: 0.022, wetPerS: 0.9,
  talusSoil: 1.5, talusSand: 0.75, talusMud: 0.55, talusRock: 5, slumpK: 0.12,

  // Fire
  burnPerS: 0.11, fireHeat: 520, spreadK: 95, windSpread: 0.9, uphillSpread: 0.6, wetResist: 1.6,
  regrowPerS: 0.02, emberPerS: 0.05, maxEmbers: 90, maxRocks: 28,

  // Air
  windRelaxPerS: 0.55, steamToCloudPerS: 0.45, cloudRainAt: 0.55, rainPerS: 0.5, smokeFadePerS: 0.16,
  cloudFadePerS: 0.03, chargeAt: 2.2, boltGapS: 3.5, steamYield: 6,
};

// Techniques. cost is chi per second while held; tap is the up-front cost.
export const TECH = [
  { id: 'surge', el: 0, name: 'Surge', r: 3.6, tap: 5, cost: 13 },
  { id: 'frost', el: 0, name: 'Frost', r: 4.2, tap: 5, cost: 12 },
  { id: 'raise', el: 1, name: 'Raise', r: 2.6, tap: 6, cost: 15 },
  { id: 'cleave', el: 1, name: 'Cleave', r: 2.8, tap: 6, cost: 14 },
  { id: 'blaze', el: 2, name: 'Blaze', r: 3.4, tap: 4, cost: 11 },
  { id: 'smelt', el: 2, name: 'Smelt', r: 2.8, tap: 12, cost: 26 },
  { id: 'gale', el: 3, name: 'Gale', r: 7, tap: 3, cost: 8 },
  { id: 'vortex', el: 3, name: 'Vortex', r: 6, tap: 18, cost: 8 },
];

export const B = {
  chiMax: 100, chiPerS: 9, chiDelayS: 0.5,
  surgeDepthPerS: 0.9, surgeCap: 0.6, surgePush: 30, surgeDraw: 1.5, surgeTap: 0.22, surgeReach: 30,
  frostDegPerS: 150, frostFloor: -70,
  raisePerS: 5.5, raiseMax: 6, cleavePerS: 5, cleaveMax: 5, earthPerC: 0.045, breachMul: 1.8,
  blazeDegPerS: 900, blazeCap: 560,
  smeltDegPerS: 3200, smeltLavaPerS: 0.5, smeltCap: 0.55,
  galeMax: 22,
  vortexLifeS: 5,
  minStrokeS: 0.25, bufferS: 0.25, // a press this early before chi is ready still fires
  bufferGrace: 3, // ...and may run this far into debt so it lasts
  // Harmony
  harmonyMax: 100, ascendS: 10, ascendPower: 1.5, ascendRadius: 1.35,
  comboWindowS: 4, comboMax: 8,
};

// Presentation and feel. Browser only.
export const F = {
  on: {
    shake: true, flash: true, hitStop: true, slowmo: true, particles: true, buffer: true,
    magnetism: true, ducking: true, haptics: true, streakPitch: true, countUp: true, hints: true,
    dynRes: true, squash: true,
  },
  maxFrameS: 0.1, maxStepsPerFrame: 4,
  touchDragThresholdPx: 10, touchCommitMs: 70, // grace for a second finger to land
  refuseGapMs: 350, tipS: 5,
  // Camera
  camFovDeg: 34, camPitchDeg: 52, camMinZoom: 1, camMaxZoom: 2.6, camK: 10, camZoomStep: 1.15,
  keyCursorPerS: 46,
  traumaDecayPerS: 1.6, shakeMaxC: 0.9, shakeRollDeg: 0.8,
  hitStopS: 0.06, slowmoScale: 0.3, slowmoS: 0.9,
  // Interface
  barLagS: 0.4, barDrainPerS: 0.8, countUpS: 0.8, toastS: 2.6, hintAfterS: 25, bannerS: 2.4,
  streakResetS: 1.2,
  maxParticles: 5000, touchSnapC: 3, endDelayS: 3.2,
};

// Invaders of the Iron Concord.
export const UNITS = {
  grunt:  { name: 'Legionary', hp: 40, speed: 4.2, mass: 1, dmg: 4, r: 0.7, score: 10, size: 1.25 },
  runner: { name: 'Outrider', hp: 24, speed: 7, mass: 0.7, dmg: 3, r: 0.6, score: 10, size: 1.2 },
  shield: { name: 'Bulwark', hp: 130, speed: 3.2, mass: 2.2, dmg: 8, r: 0.9, score: 25, size: 1.4, armor: 0.6, fireRes: 0.5 },
  brand:  { name: 'Cinder Adept', hp: 50, speed: 3.9, mass: 1, dmg: 5, r: 0.7, score: 20, size: 1.3, fireRes: 1, ignites: true },
  sapper: { name: 'Sapper', hp: 70, speed: 3.8, mass: 1.3, dmg: 6, r: 0.8, score: 20, size: 1.35, digs: 4 },
  kite:   { name: 'Kite Lancer', hp: 36, speed: 5.2, mass: 0.6, dmg: 5, r: 0.9, score: 20, size: 1.3, flies: 7 },
  golem:  { name: 'Iron Colossus', hp: 650, speed: 2.3, mass: 8, dmg: 30, r: 1.8, score: 200, size: 1.25, armor: 0.7, fireRes: 0.8, wades: 3, digs: 2 },
};
export const UNIT_IDS = Object.keys(UNITS);

export const G = {
  golemHit: 0.2, // share of dmg dealt each second at the gate
  maxUnits: 90, spawnGapS: 0.7, templeR: 5, forgeR: 4,
  // damage per second from the world
  burnDps: 16, lavaDps: 90, drownDps: 22, steamDps: 7, slideDps: 30, heatDps: 10,
  drownDepth: 0.8, sweepSpeed: 4, fallDmg: 2.2, safeFall: 11,
  // direct damage per second at the centre of a stroke
  blazeDps: 16, smeltDps: 30, frostChill: 1.5, surgeDps: 4, waveDps: 20, waveHit: 22,
  chillDecay: 0.25, frozenS: 4, shatterMul: 3, wetS: 6,
  // forges: damage per second at full exposure
  fFlood: 40, fCurrent: 10, fLava: 32, fFire: 36, fMud: 24, fSteam: 14, fIce: 8, fDirect: 6, fShock: 260, fQuake: 14, fImpact: 0.4,
  weakMul: 1.5, forgeShockGapS: 6, wardStartS: 20, retemperS: 22, resistMul: 0.5, reprisal: 0.6,
  // harmony & refunds
  chiPerKill: 2, chiPerRx: 2, harmonyPerRx: 4, harmonyPerKill: 0.5, harmonyRepeat: 0.2,
  navEveryS: 1.0,
  linkR: 8, linkWindowS: 1.5, linkGapS: 14, linkDmg: 45,
  // hurled boulders, magma and ice
  eruptHoldS: 1.2, eruptGapS: 1.0, lobReachC: 18, lobGapS: 0.5,
};
