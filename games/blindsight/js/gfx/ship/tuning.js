// Tuning for the inside of Theseus.
export const TUNE = {
  aoK: 0.7,               // share of the fine self-occlusion laid over the baked light
  wearK: 1.0,
  grimeK: 1.0,
  emitGain: 1.0,
  screenGain: 1.0,
  normalK: 1.0,
  throughK: 1.0,          // light carried through cloth
  reliefSteps: [0, 0, 8, 14, 20],
  reliefFadeM: 12,
  hoopRadPerS: 0.06,
  domeOpenS: 2.6,
  domeSwingRad: 1.75,
  swayRad: 0.05,
  swayHz: 0.35,
  armRad: 0.08,
  armHz: 0.12,
  chunkM: 14,
};
