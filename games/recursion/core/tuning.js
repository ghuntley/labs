// Every number that shapes how Recursion feels. Units are in the names.
export const T = {
  stepSec: 1 / 60, maxSteps: 6,
  // walking
  walkMps: 2.8, outdoorMps: 3.8, runMps: 5.6, sneakMps: 3.4, accelSec: 0.12, stopSec: 0.09, turnRate: 13, bodyM: 0.3,
  npcMps: 1.8, followGapM: 1.8, gatherM: 4.5, talkGapM: 2, spaceM: 0.9, reachM: 2.3, goM: 1.7, bufferMs: 200, nudgeSec: 25,
  // echo sight
  echoFadeSec: 0.7,
  // dialogue
  voiceGapSec: 0.4, voiceWaitSec: 3, readCps: 16, readMinSec: 1.8, skipHoldSec: 0.6, choiceGuardSec: 0.45, cueGapSec: 0.3,
  voiceDuckMusic: 0.4, voiceDuckFx: 0.6, duckReleaseSec: 0.8, jawOpenRad: 0.085, phoneLiftSec: 0.35,
  // camera
  camDistM: 3.4, camHeightM: 1.55, camSideM: 0.45, camFollow: 14, camAuto: 1.4, camAutoIdleSec: 2, fovDeg: 58, runFovDeg: 64, talkCamLag: 3.5,
  mouseRadPerPx: 0.0045, touchRadPerPx: 0.007, keyLookRadS: 2.2,
  // deduce and sort
  wrongLockSec: 0.7, rightPauseSec: 0.9, sortSec: 10, sortFastSec: 8, hintAfter: 1, quickSec: 6,
  // memory mapping
  mapSpeed: 7.5, mapAccel: 5, mapRadius: 16, mapSparks: 6, mapLingerSec: 3.5, mapPick: 1.7, mapMagnet: 3, mapDrift: 0.7, mapPenalty: 12, mapStunSec: 0.7, mapFloor: 40,
  // runs
  runSteer: 9, hitSlow: 0.5, hitSec: 0.9, mercySec: 1.5, boostMul: 1.3, boostSec: 1.6, boostCoolSec: 5, hitShrink: 0.8, nearM: 0.9,
  // stealth
  sightM: 7, sightDeg: 64, noticeSec: 1.1, forgetSec: 2.5, guardMps: 1.6, guardPauseSec: 1.2, rewindSec: 1.3, easePerFail: 0.15, easeMax: 0.45,
  // holding
  holdPush: 2.4, holdFall: 2.0, holdDrag: 2.2, holdZone: 0.17, holdDrain: 0.25, holdWiden: 0.012, holdStretch: 1.8, beatSec: 1.0, beatWindow: 0.22, tapGain: 0.05, tapDecay: 0.06,
  // feel
  shakeM: 0.14, shakeDeg: 1.6, traumaDecay: 1.5, shiftSec: 1.8, fadeSec: 0.4,
  // score
  ptsClue: 100, ptsSee: 50, ptsRight: 150, ptsWrong: 50, ptsBit: 60, ptsPick: 10, ptsNear: 20, ptsClean: 300, ptsQuick: 50, ptsHit: 40,
  // network
  sendHz: 8, retryMs: 1500, retryMaxMs: 20000,
};

// Switches for individual feel patterns.
export const FEEL = { buffer: true, ease: true, autoCam: true, hints: true, magnet: true, mercy: true };
