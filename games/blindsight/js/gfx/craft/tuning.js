// Tunable numbers for ships, machines and space.
export const CT = {
  // surfaces
  emitGain: 1.0,
  wearGain: 0.8,
  grimeGain: 0.35,
  aoDirect: 0.45,          // share of baked occlusion that also darkens direct light
  reliefSteps: 10,
  reliefFadePx: 900,       // texels per pixel beyond which relief stops
  benFill: 0.9,            // irradiance thrown by Big Ben onto hulls
  skyFill: 0.12,
  rimGain: 0.35,
  // Theseus
  theseusRollRad: 0.03,
  theseusBobM: 0.6,
  driveGlow: 1.0,
  lampGain: 1.0,
  // sky
  starGain: 1.0,
  galaxyGain: 0.035,
  benGain: 1.0,
  benOblate: 0.9,          // polar radius over equatorial
  benSpinPerS: 0.0006,     // turns
  benFlash: 1.0,
  benLeanRad: 0.3,        // how far the pole leans toward the eye
  earthGain: 1.0,
};
