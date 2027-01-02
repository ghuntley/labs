// Every number that shapes how Hyperion feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 12, touchStickPx: 56, stickDeadzone: 0.15, keyLookRadPerS: 2.2,

  // on foot
  walkMps: 2.6, runMps: 5.6, sprintMps: 7.6, accelS: 0.09, stopS: 0.07, turnBoost: 2, turnPerS: 14, bodyRadiusM: 0.35,
  rollMps: 11, rollS: 0.36, rollIFramesS: 0.32, rollCooldownS: 0.25, rollCarry: 0.45,
  bufferMs: 180, interactM: 3.0, pickupM: 1.6, magnetM: 4,

  // camera
  camDistM: 4.2, camLiftFrac: 0.09, camFightDistM: 5.6, camShoulderM: 0.55, camFollowPerS: 14, camAutoPerS: 1.6, camAutoDelayS: 1.2,
  shotCloseM: 1.55, shotMidM: 2.3, dofTalkK: 0.7, dofWideK: 0.3, dofPlayK: 0.16, dofPlayFromM: 28, dofRhythmK: 0.35,
  mouseRadPerPx: 0.0026, stickRadPerS: 2.8, touchRadPerPx: 0.006, fovDeg: 55, sprintFovDeg: 6, shakeM: 0.25, shakeDeg: 1.5, traumaPerS: 1.6,

  // fighting
  playerHp: 100, mercyS: 0.8, lastStandFrac: 0.35, regenDelayS: 5, regenPerS: 6,
  comboDamage: [14, 16, 26], comboS: [0.3, 0.32, 0.5], strikeLeadS: 0.08, cancelFrac: 0.6, reachM: 2.3, reachPadM: 0.5, magnetRangeM: 4.2, magnetDeg: 70,
  heavyDamage: 38, heavyS: 0.65, heavyLeadS: 0.16, heavyCooldownS: 1.2,
  hitStopMs: 55, heavyStopMs: 100, killStopMs: 120, knockMps: 5, slowMoScale: 0.3, slowMoS: 0.9,
  perfectDodgeS: 0.22, perfectHeal: 8, perfectSlowS: 1.2,
  shotDamage: 9, shotEveryS: 0.16, shotRangeM: 45, heatPerShot: 0.085, coolPerS: 0.4, overheatS: 1.3, aimAssistDeg: 9, burstDamage: 40, burstRadiusM: 5, burstCooldownS: 6,
  shiftS: 4, shiftScale: 0.25, shiftCooldownS: 7,
  meleeTokens: 2, rangedTokens: 2, windS: 0.6, heavyWindS: 0.95, foeRecoverS: 0.8, foeHp: 85, foeDamage: 10, foeMps: 3.6, foeReachM: 2.1,
  gunWindS: 0.75, boltMps: 24, boltDamage: 8, gunnerHp: 80, firstMisses: 2, bossHp: 800, bossDamage: 16,
  allyDamage: 6, allyEveryS: 1.3,

  // journeys on foot
  hazardWarnS: 1.1, hazardRadiusM: 2.6, hazardDamage: 18, hazardEveryS: 1.5, gustEveryS: 6, gustWarnS: 1.3, gustS: 1.6, gustMps: 5,
  heatPerS: 8, shadeCoolPerS: 40, chaseGapM: 14, chaseMaxM: 42, chaseMps: 6.2,
  sneakNearM: 7, sneakFarM: 30, spotPerS: 0.9, calmPerS: 0.35, glanceEveryS: 7, glanceWarnS: 1.3, glanceS: 2.2, tailMps: 3.3, flightMinS: 24, flightPerLineS: 4.2, flightMaxS: 55,

  // flight
  steerAccel: 5, steerDamp: 4, boostK: 1.6, brakeK: 0.6, boostDrainPerS: 0.3, boostFillPerS: 0.15, ringK: 1.25,
  hullDamage: 14, flightHurtK: 0.6, pursuerEveryS: 2.4, pursuerWarnS: 1.0, evadeS: 0.45,

  // rhythm
  beatS: 0.62, leadS: 1.8, hitWindowS: 0.2, perfectWindowS: 0.07, passFrac: 0.4,

  // story
  autosaveS: 3, barkMinS: 3.2, barkPerCharS: 0.055, hintAfterS: 40, retryS: 0.8,

  // voices
  voiceLeadS: 0.12, voiceOpenS: 1.1, voiceVisitS: 0.35, voiceRightS: 0.6, voiceGapS: 0.55, voiceEndGapS: 0.9, voiceBarkGapS: 0.5, voiceBarkLeadS: 0.8,
  voiceFadeS: 0.06, voiceWaitS: 6, voiceGraceS: 1.5, voiceCacheClips: 16, voiceGain: 1.15, voiceDuckMusic: 0.4, voiceDuckSfx: 0.6, voiceDuckAmb: 0.5,
  voiceFlightMaxS: 80, voiceTrekMinK: 0.6, voiceLoreS: 2.5, voiceLingerS: 12, voiceGuardS: 0.8,
  mouthHz: 50, mouthLeadS: 0.04, mouthK: 0.68, blinkS: 0.16, blinkEveryS: 4, nodRad: 0.05,
  feelK: 0.85, feelPerS: 5, hearFeelK: 0.35, clothTrail: 0.03, faceKeyK: 0.5, bodiesKept: 14, bodiesKeptLow: 9, faceFarM: 25,

  // scoring
  scoreStop: 100, scoreLore: 50, scoreKill: 100, scoreRing: 50, scorePerfect: 75, scoreNote: 40, scoreQuiz: 150, scoreClear: 500, scoreFlawless: 250, maxScore: 20000,

  // network
  sendHz: 8, interpS: 0.15, retryMs: 1500, retryMaxMs: 20000, rallyHeal: 25, rallyCooldownS: 12,
};

// Switch individual patterns off while tuning.
export const FEEL = { hitStop: true, slowMo: true, magnetism: true, aimAssist: true, lastStand: true, firstMiss: true, regen: true, adaptive: true, buffer: true };

export const DIFFICULTY = {
  story: { name: 'Story', hurt: 0.4, hp: 0.7, wind: 1.3 },
  normal: { name: 'Pilgrim', hurt: 1, hp: 1, wind: 1 },
  hard: { name: 'Penitent', hurt: 1.5, hp: 1.3, wind: 0.85 },
};
