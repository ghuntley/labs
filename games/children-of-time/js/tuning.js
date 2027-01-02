// Every feel number lives here. Distances are in world units (u), times in seconds (S) or milliseconds (Ms).
export const T = {
  stepS: 1 / 60, maxSteps: 5,

  // movement
  runSpeed: 6.2, humanRunSpeed: 5.6, sneakSpeed: 2.6, armorSpeed: 3.8,
  accelPerS: 14, decelPerS: 18, airControl: 0.7, turnPerS: 14,
  jumpHeightU: 1.3, jumpTimeS: 0.32, fallGravityMul: 1.5, coyoteMs: 110, jumpBufferMs: 120,
  dashSpeedMul: 3.2, dashS: 0.18, dashCdS: 0.7, dashIframesS: 0.3, perfectDodgeS: 0.25,
  stickDeadzone: 0.15, stickCurve: 1.6,

  // player combat
  playerHp: 100, hurtboxMul: 0.7, mercyS: 0.8, lastStandFrac: 0.15, lastStandMul: 0.5,
  biteDmg: 20, biteRangeU: 1.9, biteArcDeg: 130, biteCdS: 0.4, biteLungeU: 1.2, magnetU: 3.2, comboWindowS: 0.8, comboMul: 1.6,
  bufferMs: 180, pounceDmg: 34, pounceRangeU: 8, pounceS: 0.32, pounceCdS: 1.6, pounceRadiusU: 2.2,
  aimAssistDeg: 28, burstCount: 5, burstCdS: 3, knockU: 5, rallyFrac: 0.5, rallyS: 4,
  regenDelayS: 5, regenPerS: 4,

  // enemies
  foeHpMul: 2.2, bossHpMul: 3.2, minFoes: 8, foeDmgMul: 1.3, maxAlive: 6, attackTokens: 2, tokensHurt: 1, spawnGapS: 1.4, spawnDistU: 11, firstShotsMiss: 1, enemyCdS: 1.3,
  enemyShotSpeed: 13, lobS: 1.2, lobRadiusU: 2.4, allyDmg: 6, allyCdS: 1.4, allySpeed: 5.5,
  adaptPerDeath: 0.1, adaptMax: 0.3,

  // impact
  hitStopMs: 55, heavyStopMs: 110, killStopMs: 80, flashMs: 80, traumaHit: 0.18, traumaHurt: 0.4, traumaKill: 0.28, traumaDecay: 1.6,
  shakeU: 0.25, slowMoScale: 0.3, slowMoS: 0.7,

  // exploration and stealth
  interactU: 2.6, pickupU: 1.6, moteMagnetU: 4, motesPerScene: 8, hintAfterS: 12,
  lureCount: 4, lureWindowS: 0.22, lurePerfectS: 0.07, lurePeriodS: 1.3, strikeU: 7,
  sightU: 9, sightDeg: 110, noticePerS: 1.3, calmPerS: 0.5, sneakNoticeMul: 0.35, armorNoticeMul: 0.4, bluffCdS: 6, bluffS: 3,

  // traversal
  runLenU: 140, runShortU: 70, gateGapU: 30, barrierGapU: 22, barrierH: 0.6, hazardEveryS: 1.5, hazardWarnS: 1.0, hazardRadiusU: 1.7, hazardDmg: 12, chaseSpeedMul: 0.93,

  // flight
  flySpeed: 38, flyBoostMul: 1.6, flyStrafe: 26, flyBoxX: 22, flyBoxY: 13, flyLenU: 1200, flyGateGapU: 150, flyGateR: 7,
  flyHazardEveryS: 1.1, flyWarnS: 1.3, flyDmg: 14, flyHp: 100, flyFireCdS: 0.18, flyTargetHp: 1100,

  // camera
  camDistU: 7.5, camHeightU: 1.2, camPitch: 0.36, camFollowPerS: 10, camLookU: 1.2, camTurnPerS: 2.4, mouseSens: 0.004, fovDeg: 55, fovKickDeg: 6,

  // scoring
  scoreKill: 60, scoreMote: 10, scoreTask: 150, scorePerfect: 50, scoreGate: 60, scoreBeat: 300, scoreTalk: 100, scoreChoice: 50, mistakeCost: 40, streakS: 4,

  // flow
  textCharsPerS: 70, autoAdvanceS: 2.5, cardS: 2.6, endDelayS: 1.4,

  // resuming a saved scene
  autosaveS: 4, resumeHpFrac: 0.6, resumeGraceS: 2,

  // voices
  voiceGain: 1.1, voiceFadeS: 0.06, voiceWaitS: 4, voiceGapS: 0.45, voiceBarkGapS: 0.25, voiceCardTailS: 0.8, voiceHoldEndS: 6,
  voiceDuckMusic: 0.4, voiceDuckSfx: 0.6, voiceDuckInS: 0.12, voiceDuckOutS: 0.5,

  // network
  sendHz: 8, interpMs: 130, retryMs: 1000, retryMaxMs: 15000, assistDmg: 12, boonMul: 1.5,
};

export const FEEL = { hitStop: true, shake: true, slowMo: true, coyote: true, buffer: true, mercy: true, magnet: true, assist: true, tokens: true, lastStand: true, rally: true, adapt: true, firstMiss: true };

export const DIFFICULTY = {
  story: { label: 'Story', dmg: 0.5, hp: 0.75, wind: 1.3, tokens: -1 },
  normal: { label: 'Voyager', dmg: 1, hp: 1, wind: 1, tokens: 0 },
  hard: { label: 'Survivor', dmg: 1.4, hp: 1.25, wind: 0.85, tokens: 1 },
};
