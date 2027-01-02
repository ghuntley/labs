// Feel and simulation tuning for characters. Times in seconds, distances in metres.
export const TUNING = {
  faceEase: 12,            // 1/s expression blend rate
  mouthEase: 28,           // 1/s viseme blend rate
  mouthGain: 1.15,
  blinkEvery: [2.2, 6],
  blinkDur: 0.16,
  dartEvery: [0.35, 2.6],
  dartAmp: 0.07,           // radians
  lodDist: [7, 18],        // camera distance for LOD 1 and 2
  faceDist: 14,            // beyond this faces stop animating
  clothDist: 22,
  clothStep: 1 / 60,
  clothMaxSteps: 3,
  clothIter: 4,
  gravity: 9.8,
  clothDrag: 1.6,          // 1/s air drag
  clothDamp: 0.6,
  clothInertia: 0.85,      // how much of the body's motion the cloth feels
  clothMaxSpeed: 14,
  teleportDist: 2.5,
  windDefault: 0,
  hairStiff: 60,
  hairDamp: 7,
  fxEase: 10,
};
