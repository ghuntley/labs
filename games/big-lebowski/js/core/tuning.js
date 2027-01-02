// Every feel value in one place. Units are in the names.
export const T = {
  stepHz: 60,

  // walking
  walkMps: 1.9, indoorWalkMps: 1.6, runMps: 4.4, npcWalkMps: 1.5, npcRunMps: 3.8,
  accelSec: 0.12, decelSec: 0.1, turnAccelMul: 2, turnRateRadPerSec: 11,
  bodyRadiusM: 0.3, stepUpM: 0.5, groundSnapPerSec: 18, leanPerRadPerSec: 0.03, maxLeanRad: 0.1,
  stickDeadZone: 0.18, stickCurve: 1.6, touchWalkGain: 1.8, followGapM: 1.8,

  // interaction
  reachM: 1.9, reachOutdoorM: 2.8, arriveM: 1.4, inputBufferMs: 200, hintAfterSec: 40,

  // conversation and comic timing
  lineGapSec: 0.28, quickGapSec: 0.08, sameSpeakerGapSec: 0.35, dialogueMinMs: 250,
  readCharsPerSec: 15, readMinSec: 1.1, overlapSec: 0.45, beatDefaultSec: 1.0,
  // a cued line: the ring closes over cueLeadSec and lands on the beat
  cueLeadSec: 1.1, cuePerfectMs: 110, cueGoodMs: 260, cueEarlyMs: 450, cueLateMs: 900,
  // cutting in: the window opens this far through the line being interrupted
  cutFrom: 0.45, cutSweet: 0.7, cutPerfectMs: 160, cutGoodMs: 380,
  assistWindowMul: 1.8, choiceGuardMs: 300,

  // keeping mellow (0..1)
  mellowStart: 0.7, mellowPerfect: 0.12, mellowGood: 0.06, mellowMiss: 0.1, mellowEarly: 0.06,
  mellowDriftPerSec: 0.01, abidePerSec: 0.25, abideCooldownSec: 6, mellowLow: 0.3,
  rattleWindowMul: 0.85, calmWindowMul: 1.15,

  // camera
  camDistM: 3.6, camDistIndoorM: 2.5, camHeightM: 1.55, camShoulderM: 0.4, camFollowPerSec: 10, camCollideInPerSec: 30, camCollideOutPerSec: 4,
  camAutoFollowPerSec: 0.8, lookRadPerPx: 0.0042, touchLookRadPerPx: 0.006, pitchMinRad: -0.5, pitchMaxRad: 1.1,
  fovDeg: 55, fovIndoorDeg: 62, fovRunAddDeg: 5, fovBlendPerSec: 4, lookAheadM: 0.6, portraitFovAddDeg: 14,
  actCamDistM: 3.0, lensClearM: 1.2, punchInFov: 0.82,
  lensCreepPerSec: 0.004, lensLeadRoom: 0.13,
  // reframing of scripted conversation shots (operator.js); eyelines run 0 top .. 1 bottom
  eyeLineWide: 0.3, eyeLineClose: 0.38, reframeMaxM: 2.3, reframeGroupMaxM: 2.8, reframeMaxPitch: 0.45, reframeIntimate: 0.88, reframeBroadM: 1.05,
  reframeLeadRoom: 0.08, reframeGroupM: 0.85, reframeGroupSpan: 0.56, reframeEaseSec: 0.8,
  shakeDecayPerSec: 1.6, shakeMaxM: 0.12, shakeMaxRad: 0.025, hitStopMs: 70, slowMoScale: 0.35, slowMoSec: 0.8,

  // driving
  carAccelMps2: 7, carBrakeMps2: 12, carMaxMps: 26, carReverseMps: 6, carDragPerSec: 0.25, carSteerRadPerSec: 1.7, carSteerAtSpeed: 0.45,
  carOffroadMul: 0.5, carRadiusM: 1.1, carCamDistM: 6.8, carCamHeightM: 2.5, carFovAddDeg: 10, carAssistPerSec: 0.8, checkpointM: 12,

  // small games
  beatWindowMs: 220, beatPerfectMs: 80, beatPeriodMs: 1000, holdFillSec: 1.3,
  balanceDriftPerSec: 0.8, balancePushPerSec: 2.6, balanceZone: 0.35,
  dodgeWarnSec: 0.9, dodgeMoveSec: 0.18, mercySec: 1.0, rhythmLeadSec: 1.4,

  // assist
  assistEasePerFail: 0.15, assistMax: 0.45, retryDelayMs: 800,

  // scoring
  scoreStep: 100, scorePerfect: 60, scoreGood: 30, scoreFind: 50, scoreChapter: 250,

  // light
  nightFill: 0.18, contactShadow: 0.55, playDof: 0.5, playDofAheadM: 8, playDofDead: 0.5,

  // faces
  faceGain: 1, faceBlendPerSec: 6, faceLingerSec: 6, jawOpen: 0.85, lipRound: 0.8, lipWide: 0.7,
  lidRest: 0.12, blinkSec: 0.16, blinkEverySec: 3.6, glanceEverySec: 1.6, glanceRad: 0.06, gazeMaxRad: 0.22, nodRad: 0.06, browLift: 0.45,

  // audio
  pitchJitter: 0.05, musicFadeSec: 1.5, duckDb: 8, impactDuckDb: 4, voiceWaitSec: 6, musicGain: 0.8, sfxGain: 0.9, ambGain: 1,

  autosaveSec: 5,

  // network
  sendHz: 8, interpSec: 0.15, retryMs: 1000, retryMaxMs: 15000, aidCooldownSec: 12,
};
