// Every number that shapes how the set pieces feel. Units are in the names:
// S seconds, M metres, Mps metres per second, PerS rate per second, K a multiplier, Ndc screen units (-1..1).
// Edit live from the console: (await import('./js/play/tuning.js')).FEEL.fly.steerK = 2

export const FEEL = {
  // shared
  bufferS: 0.2,            // an early press is remembered this long
  mercyS: 0.9,             // no further damage for this long after a hit
  lastSliverK: 0.25,       // below this share of health...
  lastSliverHurtK: 0.6,    // ...damage is scaled down
  assistHurtK: 0.55,
  assistWindowK: 1.45,
  retryEaseK: 0.15,        // each retake of the same scene eases damage by this
  retryEaseMaxK: 0.45,
  secondWindK: 0.4,        // health restored when a soft failure would have ended the take
  outroS: 1.1,             // hold on the final gag before handing back
  blooperS: 0.9,           // hold on the mishap before the director calls cut
  refuseGapS: 0.35,
  toastGapS: 2.5,
  crowdGapS: 7,
  barkGapS: 6,
  hintAfterMisses: 3,
  idleHintS: 9,
  stopLightS: 0.045, stopMidS: 0.08, stopHeavyS: 0.14,
  shakeLightK: 0.15, shakeMidK: 0.3, shakeHeavyK: 0.5,
  slowK: 0.35, slowS: 0.7,
  knockM: 0.7, knockS: 0.18,
  streakMaxSteps: 9,

  fly: {
    speedMps: 60, lenM: 1500, boxW: 14, boxH: 8,
    steerK: 1.45,          // top sideways speed, in half-box widths per second
    climbK: 0.8,
    accelS: 0.12, stopS: 0.1, turnK: 1.8,
    stickCurve: 1.25,
    dragK: 8,              // stick deflection per radian of mouse or touch drag
    bankRad: 0.6, bankPerS: 7, yawRad: 0.16, pitchRad: 0.16,
    rollS: 0.55, rollCoolS: 0.35, rollShiftK: 0.45,
    boostK: 1.4, boostDrainPerS: 0.55, boostFillPerS: 0.12, boostPerRingK: 0.25, surgeS: 0.6, surgeK: 1.15,
    ringRM: 4.5, ringCatchK: 1.2, ringPerfectK: 0.42, ringMagnetK: 0.5,
    rockRM: 3, hurtRM: 1.3, nearMissM: 2.6, rockDmg: 25, boltDmg: 12,
    fireGapS: 0.22, foeHp: 4, foeRM: 4, lockRM: 7.5, lockRangeS: 4.5, boltMps: 420,
    foeHoldS: 1.7, foeStayS: 6, foeWindS: 0.75, foeGapS: 1.8, foeBoltS: 1.1, foeBoltRM: 2.2,
    seeS: 7, minGapS: 0.9,
    camBackM: 21, camUpM: 6.5, camAheadM: 40, camFollowK: 0.7, camLagPerS: 8, fovDeg: 60, fovBoostDeg: 11, camRollRad: 0.05,
    chaseGapS: 1.3, chaseNearK: 0.55, chaseGainPerS: 0.06, chaseLosePerS: 0.06,
    escortHp: 100, escortDmg: 12,
  },

  aim: {
    stickNdcPerS: 1.7, stickCurve: 1.6, pointerPerS: 60,
    assistNdc: 0.16, touchAssistK: 1.7, padAssistK: 1.35, frictionK: 0.55, magnetPerS: 5,
    gapS: 0.3, repeatS: 0.45,
    nearNdc: 0.5, sweetNdc: 0.3, oopsNdc: 0.11,
    lockS: 0.9, lockDecayPerS: 0.8,
    travelS: 0.12, lobS: 0.55,
    kickDeg: 1.2, kickPerS: 10,
    fitMarginNdc: 0.78,
  },

  shoot: {
    gapS: 0.3, dmg: 15, rangeM: 40, boltMps: 70,
    foeHp: 75, foeDmg: 12, foeBoltMps: 19, foeGapS: 1.6, foeWindS: 0.7, foeKeepM: 13, foeMps: 3.6,
    tokens: 2, freeMisses: 1, seenS: 0.5, spreadM: 0.45, hitRM: 0.65,
    rollS: 0.42, rollM: 3.6, rollCoolS: 0.3, perfectDodgeS: 0.3,
    reflectRM: 2.4, reflectHoldS: 0.5, reflectPerfectS: 0.22,
    rampageGapS: 0.12, rampageDmg: 15, rampageHurtK: 0.4,
    healHp: 25, healEvery: 3, pickupRM: 1.6,
    waveGapS: 0.9, stunS: 0.3,
    camDistM: 5.6, camPitchRad: 0.3, camTurnPerS: 1.6, camFovDeg: 55,
    allyGapS: 1.7, allyDmg: 8,
    stuckFoeS: 6,
  },

  brawl: {
    swingS: 0.38, hitAtS: 0.09, dmg: 10, finishK: 1.5, reachM: 2.3, magnetM: 4.2, coneRad: 1.3,
    foeHp: 55, foeDmg: 10, foeWindS: 0.7, foeMps: 3, foeGapS: 1.6, circleM: 3.2,
    dodgeS: 0.4, dodgeM: 2.6, dodgeCoolS: 0.25, counterS: 1.2, stunS: 0.45,
    specialNeed: 6, specialRM: 4,
  },

  duel: {
    swingS: 0.34, hitAtS: 0.08, reachM: 2.3, lungeM: 5, gapM: 1.7,
    chipDmg: 3, openDmg: 6, finishK: 1.5, guardHits: 6,
    parryS: 0.36, parryPerfectS: 0.16, parryCoolS: 0.2, parryLateS: 0.08,
    dodgeS: 0.42, dodgeM: 2.2, dodgeCoolS: 0.3,
    openS: 1.5, windS: 0.7, heavyWindS: 1.0, zapWindS: 0.9, chargeWindS: 0.85, chainWindS: 0.55,
    gapMinS: 1.0, gapMaxS: 1.8, foeDmg: 12, heavyDmg: 18, foeMps: 3.4,
    lockAtK: 0.5, lockS: 4, lockPerPress: 0.075, lockPushPerS: 0.16, lockDmg: 15,
    camDistM: 5.2, camSideRad: 1.05, camUpM: 1.9, camPerS: 2.6, fovDeg: 48,
  },

  dodge: {
    n: 8, everyS: 1.3, rM: 1.6, windS: 1.05, dmg: 22, diveS: 0.42, diveM: 3.2, diveCoolS: 0.3,
    perfectM: 0.9, hurtK: 0.8,
  },

  rhythm: {
    bpm: 100, leadS: 1.5, countInBeats: 4,
    perfectS: 0.085, goodS: 0.16, okS: 0.24, touchLateS: 0.03,
    holdGraceS: 0.2, tailS: 0.9, stepM: 0.7, comboEvery: 8,
  },

  focus: {
    durS: 7, rNdc: 0.32, stickPerS: 1.9, driftPerS: 0.55, pushPerS: 0.4, decayPerS: 0.05,
    sweetK: 0.45, sweetGainK: 1.15, edgeGainK: 0.9, graceS: 0.25, stages: 3,
    surgeEveryS: 3.6, surgeWarnS: 0.8, surgeK: 1.8, touchDragK: 1.6, magnetPerS: 1.5,
  },

  balance: {
    durS: 12, speedMps: 1.8, gustK: 0.9, tipK: 0.85, leanK: 3.4, dragPerS: 1.7,
    gustMinS: 1.0, gustMaxS: 2.0, warnS: 0.6, steadyS: 1.2, steadyCoolS: 4, edgeK: 0.75, graceS: 0.35,
  },

  sneak: {
    speedK: 0.8, rangeM: 9, fovRad: 1.1, bumpM: 1.1, fillPerS: 1.0, drainPerS: 0.45, graceS: 0.35,
    freezeS: 3.5, freezeFillPerS: 0.5, distractS: 3, distractCoolS: 5, goalRM: 1.8, botPatienceS: 5,
  },

  search: {
    rM: 2, scanRM: 25, glintEveryS: 4, hintAfterS: 25, pingCoolS: 3,
  },

  run: {
    speedMps: 6.5, widthM: 2, steerMps: 6.5, accelS: 0.08,
    jumpM: 1.25, jumpUpS: 0.32, fallK: 1.5, cutK: 0.55, coyoteS: 0.1, bufferS: 0.15,
    slideS: 0.65, hitHalfM: 0.75, pickHalfM: 1.2, slowS: 0.7, slowK: 0.55, boostS: 1.2, boostK: 1.3,
    camBackM: 5.2, camUpM: 2.7, fovDeg: 60,
  },

  scrub: { ratePerS: 0.3, fastK: 1.8, rampS: 1.2, tolK: 0.04, magnetPerS: 3 },
  keypad: { repeatDelayS: 0.25, repeatS: 0.11 },
  steps: { holdS: 0.9, mashN: 6, mashDecayPerS: 0.3, tapS: 1.3, rM: 2, gapS: 0.25 },

  tug: { perPress: 0.05, holdPerS: 0.36, pushPerS: 0.2, maxGainPerS: 0.36, surgeEveryS: 3, surgeWarnS: 0.8, surgeK: 1.8, maxS: 14, startK: 0.4 },
  stash: { timeS: 30, rM: 1.7, carry: 2, throwM: 7, peekEveryS: 9, peekWarnS: 1.5, peekS: 2 },
  herd: { fleeM: 3.6, fleeMps: 3.4, wanderMps: 0.8, penRM: 3, callRM: 9, callS: 4, callCoolS: 4, timeS: 75 },
  scan: { lockS: 1.0, rNdc: 0.16, stickPerS: 1.4, decayPerS: 0.7, pingCoolS: 2.5 },
  mash: { perPress: 0.07, decayPerS: 0.22, holdPerS: 0.5 },
};

// Switches for individual patterns.
export const SWITCH = {
  hitStop: true, slowmo: true, mercy: true, lastSliver: true, adaptive: true, outro: true, blooper: true,
  crowd: true, toasts: true, foeBarks: true, aimAssist: true, magnetism: true, tokens: true, firstMiss: true,
  lensKick: true, pratfalls: true, pickups: true, hints: true, bladeLock: true, roles: true,
};
