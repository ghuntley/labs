// Feel of the cast. Units are in the names. Movement and faces are tuned in ../perform/tuning.js.
import { TUNE as MOVE } from '../perform/tuning.js';

export const TUNE = {
  ...MOVE,
  // cloth
  clothStiff: 70, clothDamp: 9, clothDragPerMps: 0.07, clothMaxRad: 0.55, clothWind: 0.35, hairStiff: 90, hairDamp: 8, hairMaxRad: 0.3, seatDrape: 1, lapSettleM: 0.07,
  // light
  rim: 0.22, fill: 0.05, tuneGlow: 0.45, eyeGlint: 1.2, sunShadowLiftM: 0.25,
  // skin and eyes of the scanned heads
  skinCurveMm: [5, 1.1], skinScatter: 1, skinThrough: 0.8, skinSpec: 0.8, skinMicro: 0.2, skinRelief: 0.85, skinRim: 0.8, skinFill: 1, creaseGain: 1,
  irisGain: 2.1, eyeWhite: 0.8, mouthLight: 0.6, teethGain: 0.9, lensGlint: 0.6,
  // hair
  hairFloor: 0.02, hairGlint: 0.8, hairSheen: 0.16, hairThrough: 0.3, strandWidth: 1, strandMinPx: 1.2, strandM: 2.2, strandSegM: 0.011, strandUnder: 0.75, strands: [0, 0, 0, 10000, 18000], strandMax: [0, 0, 0, 2, 3],
  // distance
  lodM: 14, lensDeg: 50, lensMin: 0.2, lensMax: 1, // through a longer lens than lensDeg, distances shrink as the picture grows
  farM: 45, shadowM: 30,
  // per tier (min low medium high ultra): how far full detail reaches, how many besides the hero may have it, and the reach within which anyone does
  lodScale: [0.5, 0.55, 0.85, 1, 1.3], lodBudget: [99, 3, 99, 99, 99], lodKeepM: 2.2,
};
