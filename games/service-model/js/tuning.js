// Every number that shapes how Service Model feels. Units are in the names.

export const T = {
  stepHz: 60,

  // movement
  walkMps: 1.7, jogMps: 3.6, runMps: 6.0, carryMps: 3.0, indoorMps: 3.2,
  accelS: 0.12, stopS: 0.08, turnBoost: 2, turnRate: 14,
  bodyRadiusM: 0.35, stepUpM: 0.45, fallGravity: 22,
  stickDeadzone: 0.18, stickCurve: 1.5,

  // sidestep
  dodgeS: 0.28, dodgeM: 3.6, dodgeCooldownS: 0.45, dodgeSafeS: 0.34, bufferMs: 180, perfectDodgeMs: 160,

  // interaction
  reachM: 2.3, pickupM: 1.5, magnetM: 2.2, goalRadiusM: 2.5, faceConeRad: 1.4,
  scanRadiusM: 32, scanCooldownS: 1.2, scanRevealS: 8, scanStunS: 2.5, scanStunRadiusM: 9, stunCooldownS: 6,

  // chores: a needle sweeps a bar; press inside the band
  choreSweepS: 1.25, choreWindowMs: 260, chorePerfectMs: 90, choreAssist: 1.8, choreReps: 3, choreGapS: 0.25,

  // danger
  maxHp: 100, hurtRadiusK: 0.7, mercyS: 1.2, hitStopMs: 70, knockM: 1.2, knockS: 0.18,
  telegraphS: 0.8, firstMissN: 1, lastSliver: 0.15, attackTokens: 2, retryS: 0.9, regenPerS: 6, regenDelayS: 5,
  adaptPerFail: 0.08, adaptMax: 0.25, slowMoS: 0.5, slowMoScale: 0.35,
  chaserMps: 4.6, chaserHit: 20, chaserWindS: 0.55, chaserReachM: 1.5,
  // in an escape, pursuers keep on the valet's heels and take turns lunging across his path
  pursuitGapM: 4, pursuitSurgeK: 1.7, lungeFirstS: 2.5, lungeGapS: 4.5, lungeMps: 9, lungeWindS: 0.8, lungeLeapS: 0.16, lungeRadiusM: 1.7, fleeLeadK: 0.95,
  blastHit: 22, blastRadiusM: 2.2, blastWarnS: 1.1,

  // following and riding
  followWaitM: 11, followMps: 2.6, companionGapM: 2.2, companionWarpM: 40,
  rideMps: 11, rideSteerMps: 7, rideLaneM: 4,
  resistPerPress: 0.09, resistDrainPerS: 0.22,

  // story pacing
  charsPerS: 70, lineMinS: 1.2, linePerCharS: 0.055, barkMinS: 2.4, skipHoldS: 0.5, revealS: 2.6, hintAfterS: 60, hintAfterFails: 3,
  idleFidgetS: 8, talkRangeM: 60, noticeM: 6, voiceGapS: 0.35, voiceDuck: 0.4, autosaveS: 5,

  // scoring
  score: { step: 100, perfect: 50, good: 20, answer: 150, record: 200, job: 120, dodge: 40, noHit: 300, aid: 100, bonus: 250 },
  bonusChance: 0.1, streakResetS: 4, maxScore: 200000,

  // camera
  camDistM: 4.6, camIndoorM: 3.6, camHeightM: 1.55, camShoulderM: 0.45, camFollowK: 12, camHeightK: 6, camMinPitch: -0.35, camMaxPitch: 1.1,
  camFov: 0.95, camRunFov: 0.12, camMouseK: 0.0032, camKeyRate: 2.4, camAutoK: 1.2, camAutoDelayS: 1.5, camBlendS: 0.6, camCrampedM: 2.3, camPushK: 0.07,
  camLeadRad: 1.0, camLeadS: 1.2, // how far off the way ahead the camera may be when an escape or guided walk starts, and how long it takes to swing round
  dofPlayRangeM: 45, dofPlayIndoorM: 22, dofPlayPx: 2.5, // depth of field while playing: sharp depth, and blur in pixels at 1080p

  // feedback
  traumaPerHit: 0.45, traumaDecay: 1.6, shakeM: 0.18, shakeRad: 0.025, flashS: 0.08, hpLagS: 0.4, countUpS: 0.8,

  // network
  sendHz: 10, interpDelayMs: 120, retryMs: 1500, retryMaxMs: 20000,
};

// Switches for individual feel patterns.
export const F = { buffer: true, perfectDodge: true, slowMo: true, hitStop: true, shake: true, adapt: true, lastSliver: true, firstMiss: true, magnet: true, autoCam: true, bonus: true };
