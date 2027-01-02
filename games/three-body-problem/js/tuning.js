// Every number that shapes how the game feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 8,

  // on foot
  walkMps: 2.3, runMps: 5.2, slowMps: 1.5,
  accelS: 0.12, stopS: 0.09, turnRate: 12,
  reachM: 2.1, arriveM: 1.6, npcWalkMps: 1.6, followGapM: 1.8, leadAheadM: 4.5,
  clickPickPx: 46,

  // conversation
  readCharsPerS: 15, lineMinS: 1.6, lineGapS: 0.35, skipGuardS: 0.25, choiceGraceS: 0.35,
  establishS: 2.6, skyBlendS: 2.4,

  // faces
  lipsHz: 25, lipsLeadS: 0.04, lipsK: 0.85, feelK: 0.85, feelPerS: 5, hearFeelK: 0.4, lingerFeelK: 0.5, lingerS: 6,
  blinkS: 0.17, blinkEveryS: 3.8, nodRad: 0.07, hearNodS: 5, faceFarM: 22,

  // quick actions
  qteWindowS: 2.2, qtePerfectS: 0.7, qteRetryS: 0.9, qteBufferS: 0.2, actAfterS: 0.9,
  holdDriftPerS: 0.55, holdPushPerS: 1.5, holdBand: 0.24, holdDrainPerS: 0.35, holdGraceS: 0.4,
  pressHoldS: 0.7, pressSolemnS: 1.6,
  blockedS: 4, blockedKeepM: 5,
  mercyS: 1.2, hpMax: 100, hitStopS: 0.07, killStopS: 0.14, strikeBufferS: 0.22,

  // aiming
  aimSpeed: 1.1, aimMinPx: 26, aimRadius: 0.16, aimAssist: 0.5, shootCooldownS: 0.35, catchRadius: 0.17, recallDriftPerS: 0.12,
  sketchS: 1.4, trackRadius: 0.2, trackDrainPerS: 0.25, trackGraceS: 0.5,

  // crossing a Chaotic Era
  trekMps: 4.6, trekColdPerS: 0.1, trekHotPerS: 0.11, trekHealPerS: 0.5, trekShelterM: 3.2, trekPhaseS: 9, trekWarnS: 2, trekSliver: 0.2,

  // instruments
  tuneSpeed: 0.55, tuneBand: 0.07, tuneLockS: 1.1, tuneDriftPerS: 0.03, tuneSnap: 3,
  poolAimRadPerS: 0.5, poolChargeS: 1.1, poolAssistRad: 0.05, poolFriction: 0.55, poolMaxMps: 4.2, poolSettleS: 6,
  zitherSweepPerS: 0.9, zitherBand: 0.16, zitherPerfect: 0.06,
  morseUnitS: 0.16,
  orbitWatchS: 6, orbitFitSpeed: 0.35, orbitFitBand: 0.05, orbitLockS: 0.8,

  // vehicles and flight
  driveMps: 30, driveLenM: 800, driveSteerMps: 11, driveHalfM: 6, driveHit: 25,
  flyMps: 34, flySteerMps: 26, flyHalfM: 30, flyCatchM: 7, flyGapM: 70,

  // camera
  camDistM: 3.1, camHeightM: 1.55, camShoulderM: 0.45, camFollowK: 18, camFovDeg: 52, cineFovDeg: 36, dofK: 0.8, playDofK: 0.3, playDofInM: 14, playDofOutM: 45,
  mouseRadPerPx: 0.004, touchRadPerPx: 0.006, stickRadPerS: 2.6, keyLookRadPerS: 2.2, stickDeadzone: 0.18, touchStickPx: 56,
  traumaDecayPerS: 1.4, shakeMaxM: 0.12, shakeMaxDeg: 1.6, slowMoS: 0.5, slowMoScale: 0.3,

  // failure and help
  retryS: 1.6, easePerFail: 0.12, easeMax: 0.45, hintAfterS: 25,

  // what standing is worth
  perkResolveK: 1.12, perkKindK: 1.25, perkCompanyK: 0.9, perkAnchorK: 1.25, fateMin: 0.8, fateMax: 1.6,

  // interface
  toastS: 3.6, cardS: 6, hintS: 8, sceneEndS: 0.9, voiceWaitMs: 4000, voiceHoldMs: 3500,

  // live
  sendHz: 8, interpS: 0.12, retryMs: 1000, retryMaxMs: 20000, signalCooldownS: 12, aidS: 8,
};

// Each pattern can be switched off.
export const FEEL = { shake: true, hitStop: true, slowMo: true, buffer: true, mercy: true, assist: true, adaptive: true, dof: true, establish: true, handheld: true };

export const DIFFICULTY = {
  story: { name: 'Stable Era', window: 1.6, pressure: 0.6, timer: 1.6, score: false },
  normal: { name: 'Standard', window: 1, pressure: 1, timer: 1, score: true },
  hard: { name: 'Chaotic Era', window: 0.8, pressure: 1.25, timer: 0.8, score: true },
};
