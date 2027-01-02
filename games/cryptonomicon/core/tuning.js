// Every feel and balance number in one place. Units are in the names.
export const T = {
  stepS: 1 / 60, maxCatchUpSteps: 5,

  // walking
  indoorMps: 3.4, runMps: 4.6, sprintMps: 6.4, sneakMps: 2.6, swimMps: 3.6,
  accelS: 0.1, stopS: 0.08, turnPerS: 12, bodyRadiusM: 0.35,
  stickDeadZone: 0.15, stickCurve: 1.5,

  // camera
  camDistM: 4.4, camCombatDistM: 3.6, camHeightM: 1.55, camShoulderM: 0.55, camFollowPerS: 12, camOrbitRadPerPx: 0.005,
  camPitchMin: -0.25, camPitchMax: 1.1, camAutoPerS: 1.6, camAutoDelayS: 1.5, fovDeg: 55, sprintFovDeg: 6, talkBlendS: 0.7, talkShiftX: 0.38, talkShiftY: 0.5,
  talkFovDeg: 34, talkCloseM: 0.6, talkMidM: 0.85, talkWideM: 1.25,

  // picture
  reliefScale: 1, reliefMaxM: 0.12, bevelM: 0.012, wearM: 0.04, weatherK: 1, imperfK: 1,
  bounceK: 0.3, giK: 0.5, rimK: 0.5, sssK: 1, contactK: 0.75, contactM: 0.35, volK: 0.7, lampVolK: 0.6, bloomK: 0.65,
  fogK: 0.7, fogIndoorK: 0.5, sharpenK: 0.12, meterK: 0.45, meterStops: 0.8, meterPerS: 1.5,
  dofPlayK: 0.35, dofTalkK: 0.8, dofPerS: 4, dofCombatK: 0.15,

  // light
  fieldFloorK: 0.25, fieldIndoorK: 0.9, fieldContrast: 1.25, fieldOutdoorMinK: 0.3, fieldMixK: 0.9,
  lampDownK: 1, lampGainK: 0.7, lampReachK: 0.2, lampShadowK: 0.85, keyShadowK: 0.8, probeK: 1.5,
  cutGlowK: 2.2, cutTiltK: 0.07,
  tracerMps: 240, bodyFallS: 0.55, blastFxK: 0.85,

  // rooms
  artGlowK: 1.6, artAlbedoK: 0.85, surfScuffK: 0.6,

  // land
  coverK: 1, windowDayK: 0.2, windowLitK: 0.6, signGlowK: 0.9, heroLampK: 1.5,

  // cast
  skinScatterK: 1, poreK: 1, skinSpecK: 1, irisM: 0.0058, eyeGlintK: 3, hairSheenK: 1, hairRangeM: 9,
  actBlendS: 0.5, actOpenS: 0.4, actSettleS: 0.8, actHoldS: 0.6, actAnswerK: 0.45, actFidgetS: 14, actFaceK: 0.6, actCarryK: 1,
  stageOpenK: 0.35, seatTwistRad: 0.6, seatHipM: 0.1, talkGapM: 1.7,
  walkAccelMps2: 2.2, walkBrakeMps2: 2.5, walkTurnPerS: 6, crowdWalkMps: 1.25, crowdFarM: 22, crowdShadowM: 16,

  // faces
  lipLeadS: 0.04, lipGain: 1.0, exprGain: 1, moodHoldS: 2.5, blinkS: 0.16, blinkGapS: 1.6, faceRangeM: 14, faceKeyK: 1,

  // exploring
  reachM: 2.6, reachGraceM: 0.6, noteMagnetM: 2.6, noteFlyS: 0.3, guideMps: 5.5, revealS: 2.2, textCharsPerS: 90, bannerS: 3.2, briefBannerS: 6,

  // voices
  voiceGain: 1.25, voiceDuck: 0.4, voiceAmbDuck: 0.5, voiceGapS: 0.18, voiceTurnS: 0.32, voiceLeadS: 0.25, listenPauseS: 1.1, listenChapterS: 6, barkGapS: 9, barkChance: 0.45, subHoldS: 0.6, voiceStallS: 4,

  // combat
  hp: 100, mercyS: 0.6, lastStandFrac: 0.15, lastStandMul: 0.5, regenDelayS: 4, regenPerS: 6,
  bufferS: 0.2, rollS: 0.32, rollMps: 10, rollCooldownS: 0.6, rollSafeS: 0.3,
  fireGapS: 0.16, magSize: 24, reloadS: 1.1, shotDamage: 26, shotRangeM: 45, aimConeDeg: 14, aimAssistDeg: 22,
  strikeGapS: 0.28, strikeDamage: 22, strikeReachM: 2.1, magnetM: 3.2, magnetDeg: 60, comboWindowS: 0.7, knockM: 0.8,
  grenadeGapS: 5, grenadeRadiusM: 5, grenadeDamage: 120, grenadeFuseS: 0.7,
  hitStopS: 0.05, killStopS: 0.1, slowMoS: 0.6, slowMoScale: 0.3,
  traumaPerHit: 0.25, traumaPerBlast: 0.6, traumaDrainPerS: 1.6, shakeMaxDeg: 1.6,

  // enemies
  foeHp: 90, foeMps: 3.2, foeRangeM: 24, foeWindupS: 0.65, foeGapS: 1.8, foeDamage: 9, foeAccuracy: 0.6, foeGraceShots: 2,
  attackTokens: 2, meleeWindupS: 0.5, meleeDamage: 12, meleeReachM: 1.9, onScreenGraceS: 0.5,
  sightM: 11, sightDeg: 70, hearM: 3.5, alertPerS: 0.7, calmPerS: 0.4, sneakSightMul: 0.6, strikes: 3,
  blastWarnS: 1.3, blastRadiusM: 3.2, blastDamage: 25, useS: 1.2,

  // searching
  findM: 2.4, senseM: 30, digS: 1.0, shovelStrokeS: 0.9, revealM: 4, compassAfterS: 25, stencilReadM: 9,

  // driving
  driveMps: 22, driveBoost: 1.45, laneHalfM: 6, steerMps: 11, steerAccelPerS: 9, driveLenS: 40, driveHits: 5, driveMercyS: 1.2, nearMissM: 1.2,

  // desk games
  hintAfterS: 60, hintAfterFails: 3, beatWindowS: 0.2, perfectWindowS: 0.07, safeTolTicks: 1,

  // rewards
  ptsBeat: 20, ptsNote: 15, ptsQuiz: 100, ptsMission: 500, ptsKill: 40, ptsChapter: 300,

  // network
  sendHz: 8, interpDelayS: 0.15, retryMs: 1000, retryMaxMs: 20000, pingGapS: 0.8,
};

// Switches for individual feel patterns.
export const FEEL = { buffer: true, mercy: true, lastStand: true, graceShots: true, tokens: true, aimAssist: true, magnet: true, hitStop: true, slowMo: true, regen: true, adaptive: true,
  relief: true, bevel: true, weather: true, decals: true, clutter: true, bounce: true, rim: true, sss: true, contact: true, volumetric: true, dof: true, taa: true, meter: true, field: true, keyShadow: true, probe: true };
