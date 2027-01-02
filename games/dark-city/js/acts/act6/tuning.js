// Every timing and motion value of the opening. Units are in the names.
export const T = {
  on: { coat: true, handheld: true, roll: true, shake: true, twinkle: true, vapour: true, loops: true },

  // length of each shot, in order
  starsSec: 7.0,            // stars that turn out to be the city
  descentSec: 7.0,          // down through cloud, past roofs and the railway
  riseSec: 5.2,             // Schreber straightens and takes out his watch
  watchSec: 3.0,            // the watch in his hand
  dialSec: 2.2,             // the seconds dial
  palmSec: 1.4,             // the watch once more
  glanceSec: 3.2,           // he looks about him
  doorsSec: 3.4,            // in through the iron doors
  spiralsSec: 5.0,
  hotelSec: 6.6,            // down the front of the hotel and in at the window

  // fades
  fadeInSec: 2.2,
  doorsFadeSec: 0.9,
  spiralsFadeSec: 0.6,
  hotelFadeInSec: 0.7,
  fadeOutSec: 0.8,

  // camera
  handheldM: 0.01,          // drift of a held camera
  handheldHz: 0.4,
  trainShake: 0.22,         // shake as the train goes by (the player's setting scales it)
  calmMotion: 0.35,         // share of roll and spin kept when motion is turned down

  // the city from above
  starsHighM: 900, starsLowM: 560,
  starsDriftM: 260,         // how far the view slides across the city
  twinkleHz: 0.7, twinkleDepth: 0.25,
  trafficMps: 14,

  // the descent
  trainMps: 17,
  cloudDriftMps: 1.5,
  steamRiseMps: 1.1,

  // Schreber
  stoopRad: 0.85,           // how far he is bent over at first
  approachM: 1.5,           // how far he comes toward the camera
  riseAtSec: 1.9, riseDurSec: 1.1,
  drawAtSec: 3.5, drawDurSec: 0.9,
  breathHz: 0.9, breathRad: 0.025,
  hurryMps: 2.3,
  doorsAjar: 0.75, doorsOpenSec: 0.8, doorsOpenRad: 1.05,
  lampSwayRad: 0.03, lampSwayHz: 0.4,

  // the watch
  watchStartSec: 50,        // seconds past 11:59 when the watch is first seen
  tickSec: 0.07,            // how long the hand takes to jump
  tickOvershoot: 0.18,
  handSwayRad: 0.02,
  watchKey: 1,              // strength of the lamp on the watch

  // spirals
  spiralRadPerSec: 0.7,
  spiralDrawSec: 1.3,       // time one spiral takes to be drawn
  spiralBoilHz: 6,          // how often the line wavers, as in hand-drawn animation

  // the hotel
  signFlickerDepth: 0.3, signFlickerHz: 1.5,

  // sound
  tickVol: 1.0, bigTickVol: 0.35,
  windVol: 0.5, steamVol: 0.35, clockVol: 0.5, trainVol: 0.35,
};
