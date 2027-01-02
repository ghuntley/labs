// Numbers that shape how effects feel. Units are in the names.
export const FXT = {
  // pools at fx quality 1
  glowMax: 4000, softMax: 1400, iconMax: 500, ribbonMax: 6000, debrisMax: 260, scarMax: 40, volumeMax: 48,

  gravityMps2: 9.8,
  sparkBounceK: 0.4, debrisBounceK: 0.35, debrisFrictionK: 0.6,

  // one-shots
  laserSpeedMps: 70, laserMinS: 0.09, laserMaxS: 0.2, laserBoltM: 1.8, laserWidthM: 0.04, laserHoldS: 0.3, laserSegmentS: 0.07,
  zapS: 0.45, zapWidthM: 0.06, zapRegenS: 0.05,
  beamS: 1.3, appearS: 1.4,
  explodeS: 1.2, explodeRadiusM: 1.8, bigExplodeK: 3, smokeLingerS: 4,
  scarS: 30, scarFadeS: 4,
  comicS: 1.6, bonkS: 0.45, starsS: 2.2,
  shockS: 0.7, shockRadiusM: 6,
  warpJumpS: 0.7,

  // emitters
  fadeInS: 0.35, fadeOutS: 0.5, cullM: 90,
  fireLightI: 16, fireLightRangeM: 11, bladeLightI: 3, bladeLightRangeM: 5,
  warpFadeS: 0.6, plaidGrowS: 1.3, warpHueAfterS: 4,

  // screen response, scaled by the player's flash and motion settings
  flashMaxK: 0.35, flashGapS: 0.34, shockDistortK: 0.02, aberrK: 0.03,
};

// Switches for individual touches.
export const FXON = { lights: true, scars: true, debris: true, distort: true, bladeLight: true, bodyFx: true, heldFx: true, plaidWash: true, adoptTunnels: true };

// Effects draw from their own stream, leaving Math.random to the rest of the page.
let seed = 0x2545f491;
export const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const reseed = s => { seed = s >>> 0; };
export const rr = (a, b) => a + (b - a) * rand();
export const rs = (a = 1) => (rand() * 2 - 1) * a;
export const pick = l => l[(rand() * l.length) | 0];
