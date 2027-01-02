// Every feel and balance number in one place. Units are in the names.
export const T = {
  stepS: 1 / 60, maxCatchUpSteps: 5,

  // On foot
  walkMps: 2.6, runMps: 5.2, indoorWalkMps: 2.2, indoorRunMps: 3.6, hurtMps: 1.9, carryMps: 2.4,
  accelS: 0.14, stopS: 0.12, turnBoost: 1.8, turnPerS: 11,
  hopHeightM: 0.75, hopRiseS: 0.42, hopCut: 0.5, fallGravityMul: 1.15, airControl: 0.5, maxFallMps: 14,
  coyoteMs: 110, jumpBufferMs: 130, actBufferMs: 220, bodyRadiusM: 0.35,
  reachM: 2.6, indoorReachM: 1.7, reachGraceM: 0.6, pickupM: 2.2,
  workS: { look: 0, go: 0, find: 0.35, haul: 0.5, work: 1.6, sweep: 2.0, dig: 2.2, fix: 2.2, plant: 1.4, cut: 1.8, brace: 1, talk: 0 },
  workDecayPerS: 0.6, o2Scale: 1.0, o2WarnFrac: 0.25, findSpreadM: 7,
  gustEveryS: 5.5, gustWarnS: 1.1, gustS: 1.4, gustPushMps: 5, gustCostS: 6, mercyS: 1.5,

  // Rover
  roverMps: 15, roverBoostMps: 21, roverReverseMps: 5, roverAccel: 7, roverBrake: 14, roverDrag: 2.2,
  roverTurnRad: 1.15, roverRadiusM: 1.9, towLenM: 7.4, slopeDrag: 1.6, crawlMps: 7,
  gateM: 16, batteryReserve: 1.8, crashLossMps: 0.55, crashCost: 0.02,
  swapS: 1.2, stuckS: 4, gravity: 3.71,

  // Camera
  camDistM: 4.6, camIndoorDistM: 3.0, camHeightM: 1.55, camFollowPerS: 12, camOrbitPerS: 2.4, camAutoPerS: 1.6, camAutoDelayS: 1.2,
  mouseRadPerPx: 0.0042, touchRadPerPx: 0.0065, pitchMin: -0.25, pitchMax: 1.2,
  chaseDistM: 11, chaseHeightM: 3.6, chaseFollowPerS: 5, fovDeg: 55, fovBoostDeg: 9, 
  shakeMaxM: 0.35, shakeMaxRad: 0.03, traumaDecayPerS: 1.4, revealS: 2.2,

  // Lens: depth of field strength per kind of shot
  dofClose: 0.6, dofWide: 0.3, dofCine: 0.4, dofStaged: 0.45, dofPanel: 0.25, dofPlay: 0.16, dofFast: 0.1, focusPerS: 6,

  // Input
  stickDead: 0.18, stickCurve: 1.6, stickRadiusPx: 60, tapMaxMs: 250, tapMaxPx: 12, repeatDelayMs: 350, repeatEveryMs: 70,

  // Process control
  procDurScale: 0.7, bandHalf: 0.16, bandDriftPerS: 0.5, ctlRisePerS: 0.75, ctlFallPerS: 0.55, ctlLagPerS: 5,
  drainPerS: 0.03, heatPerS: 0.16, coolPerS: 0.12, graceS: 4, dangerPerS: 0.16,
  pulsePeriodS: 1.5, pulseWindow: 0.16, pulsePerfect: 0.055, pulseLockS: 0.25,

  // Flight
  ascendS: 26, ascendPush: 0.75, ascendCtl: 2.6, ascendDamp: 1.8, ascendLimit: 1.1, ascendHurtPerS: 0.16,
  dockStartM: 61, dockThrust: 0.9, dockMaxClose: 1.5, dockTolM: 1.1, dockLimitS: 120,
  evaThrust: 3.2, evaStartM: 70, evaGrabM: 5, evaGrabMps: 5, evaFuelS: 40, evaLimitS: 75, crawlPoints: 7, crawlLimitS: 70,

  // Puzzles
  scanTol: 0.07, hintAfterMisses: 3, hintAfterS: 60, morseMax: 5, hexMax: 3,

  // Scoring per beat
  beatPoints: 100, perfectBonus: 50, missCost: 15, failCost: 30, minPoints: 20,

  // Presentation
  toastS: 5, risePerS: 0.45, typeCps: 70, fadeS: 0.35, subChars: 100, framePerS: 5,

  // Voices
  voiceGapS: 0.3, voiceNoteGapS: 0.7, voiceCardDelayS: 0.45, voiceAdvanceS: 0.65, voiceWaitS: 4, voiceQueueMax: 2,
  voiceFadeS: 0.06, voiceDuckMusic: 0.5, voiceDuckSfx: 0.6, voiceDuckInS: 0.12, voiceDuckOutS: 0.7, voiceGain: 1.15,
  voiceReadCps: 16, voiceSubTailS: 0.5, voiceJawRad: 0.09, voiceEndHoldS: 2.5, voiceHeardFrac: 0.5, voiceCarryMax: 3, voiceCacheClips: 24, voiceAheadClips: 3,

  // Network
  sendHz: 8, interpDelayMs: 140, retryMs: 1500, retryMaxMs: 20000, aidCooldownS: 20, aidO2S: 30, aidBattery: 0.25, aidPoints: 25,
};

// Switches for individual feel patterns.
export const FEEL = { coyote: true, buffer: true, shake: true, fovKick: true, autoCam: true, hints: true, mercy: true, reveal: true, voiceDuck: true };

export const DIFF = {
  story: { label: 'Story', o2: 2.2, band: 1.5, push: 0.6, fuel: 1.8, window: 1.5, ranked: false },
  normal: { label: 'Engineer', o2: 1, band: 1, push: 1, fuel: 1, window: 1, ranked: true },
  hard: { label: 'Ares', o2: 0.75, band: 0.8, push: 1.3, fuel: 0.8, window: 0.8, ranked: true },
};
