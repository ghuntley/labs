// Every number that shapes how the game feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 8,

  // on foot
  walkMps: 2.3, runMps: 5.2, sneakMps: 3, slowMps: 1.5, swimMps: 2.6, giantMps: 38,
  accelS: 0.12, stopS: 0.09, turnRate: 12,
  reachM: 2.1, arriveM: 1.6, npcWalkMps: 1.6, followGapM: 1.8, leadAheadM: 4.5,
  clickPickPx: 46,

  // conversation
  readCharsPerS: 15, lineMinS: 1.6, lineGapS: 0.35, skipGuardS: 0.25, choiceGraceS: 0.35,
  wipeS: 2.2, establishS: 2.6,

  // memory
  factLifeS: 40, factFadeS: 14, doseS: 30, doseHoldS: 0.6, notesPerScene: 2, edgeConeRad: 0.32, edgeNearM: 2.4,

  // quick actions
  qteWindowS: 2.2, qtePerfectS: 0.7, qteRetryS: 0.9, qteBufferS: 0.2, actAfterS: 0.9,
  holdDriftPerS: 0.55, holdPushPerS: 1.5, holdBand: 0.24, holdDrainPerS: 0.35, holdGraceS: 0.4,
  eyesHoldS: 1.2,

  // chases and stealth
  chaserStartM: 7, chaserMps: 4.3, chaserCatchM: 0.9, chaserRubber: 0.12, mercyS: 1.2,
  sneakCalmS: 4.5, sneakWarnS: 1.4, sneakWatchS: 2.4, sneakFillPerS: 0.9, sneakDrainPerS: 0.5, sneakGraceS: 0.25,
  glareEveryS: 5, glareWarnS: 1.2, glareS: 1.8, glareFillPerS: 0.8,
  blockedS: 5, blockedKeepM: 4,

  // fighting
  strikeS: 0.36, strikeHitS: 0.12, strikeReachM: 2.2, strikeBufferS: 0.22, foeWindS: 0.85, foeRestS: 1.1,
  dodgeS: 0.4, dodgeMps: 7, hpMax: 100, foeHit: 22, hitStopS: 0.07, killStopS: 0.14,

  // aiming
  aimSpeed: 1.1, aimMinPx: 26, aimRadius: 0.16, aimAssist: 0.5, shootCooldownS: 0.35, catchRadius: 0.17, recallDriftPerS: 0.12,
  sketchS: 2.6, strainPerS: 0.5, strainCoolPerS: 0.45,

  // vehicles and flight
  rideMps: 3.2, rideLenM: 60, rideTipPerS: 0.9, rideSteerPerS: 2.2,
  driveMps: 30, driveLenM: 900, driveSteerMps: 11, driveHalfM: 6, driveHit: 25,
  flyMps: 34, flySteerMps: 26, flyHalfM: 30, flyCatchM: 7, flyGapM: 70,

  // rhythm
  rhythmGoodS: 0.2, rhythmPerfectS: 0.08, rhythmLeadS: 1.6,

  // camera
  camDistM: 3.1, camHeightM: 1.55, camShoulderM: 0.45, camFollowK: 18, camFovDeg: 52, cineFovDeg: 36, dofK: 0.8, playDofK: 0.3, playDofInM: 14, playDofOutM: 45,
  mouseRadPerPx: 0.004, touchRadPerPx: 0.006, stickRadPerS: 2.6, keyLookRadPerS: 2.2, stickDeadzone: 0.18, touchStickPx: 56,
  traumaDecayPerS: 1.4, shakeMaxM: 0.12, shakeMaxDeg: 1.6, slowMoS: 0.5, slowMoScale: 0.3,

  // failure and help
  retryS: 1.6, easePerFail: 0.12, easeMax: 0.45, hintAfterS: 25,

  // what standing is worth
  perkTrustK: 1.35, perkWaryK: 0.8, perkFundedK: 1.4, perkAnchorK: 1.3, perkResolveK: 1.12, perkKindK: 1.25, perkCompanyK: 0.9, fateMin: 0.8, fateMax: 1.6,

  // interface
  toastS: 3.6, cardS: 6, hintS: 8, sceneEndS: 0.9, voiceWaitMs: 4000, voiceHoldMs: 3500,

  // live
  sendHz: 8, interpS: 0.12, retryMs: 1000, retryMaxMs: 20000, remindCooldownS: 12, aidS: 8,
};

// Each pattern can be switched off.
export const FEEL = { shake: true, hitStop: true, slowMo: true, buffer: true, mercy: true, assist: true, adaptive: true, dof: true, establish: true, handheld: true };

export const DIFFICULTY = {
  story: { name: 'Story', window: 1.6, pressure: 0.6, timer: 1.6, score: false },
  normal: { name: 'Standard', window: 1, pressure: 1, timer: 1, score: true },
  hard: { name: 'Unforgiving', window: 0.8, pressure: 1.25, timer: 0.8, score: true },
};
