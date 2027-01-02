// Every feel number in one place. Units are in the names.
export const T = {
  stepSec: 1 / 60, maxSteps: 5,

  // on foot
  walkMps: 2.0, indoorMps: 3.2, jogMps: 4.2, runMps: 5.6, accelSec: 0.12, stopSec: 0.09, turnBoost: 2, turnRate: 14,
  bodyRadiusM: 0.32, reachM: 2.3, lookReachM: 2.6, arriveM: 1.6,
  limpPace: 0.8, looseGraceSec: 0.4, chooseGraceSec: 0.6, followGapM: 2.0, followMps: 5.4, npcMps: 1.6,

  // camera
  camDistM: 3.6, camHeightM: 1.55, camShoulderM: 0.45, camLag: 14, camMinM: 0.6, mouseRadPerPx: 0.0026, stickLookRadS: 2.6,
  fovDeg: 58, runFovDeg: 64, fovLag: 4, talkCamLag: 3.5, talkFovDeg: 26, talkPush: 0.06, talkPushSec: 9, seatSwivelRad: 0.8, fightCamLag: 1.8, fightCamIdleSec: 1.5,
  camPadM: 0.2, camAsideM: 1.5, camLiftM: 0.25, camTightFovDeg: 6, camLeadM: 0.35, camLeadLag: 2.5, camThreatM: 0.9, camDriftRad: 0.12, camDriftSec: 14,

  // fighting
  hp: 100, mercySec: 0.8, bufferMs: 180, hitStopMs: 70, killStopMs: 140, slowMoScale: 0.3, slowMoSec: 0.6,
  strikeSec: 0.32, strikeHitSec: 0.07, strikeReachM: 2.0, strikeGapM: 0.95, strikeLeanM: 0.3, strikeDmg: 34, magnetM: 3.2, magnetDeg: 70, comboResetSec: 0.7,
  dashSec: 0.28, dashMps: 11, dashCoolSec: 0.45, dashSafeSec: 0.4, perfectDodgeSec: 0.25, counterSec: 1.5, counterDmg: 2,
  shotDmg: 26, shotCoolSec: 0.4, shotRangeM: 22, aimConeDeg: 14,
  knockMps: 5, knockDecay: 10, attackTokens: 2, offscreenGraceSec: 0.6, regenPerSec: 6, regenDelaySec: 4,
  recoilRad: 0.42, recoilSec: 0.35, hitFlash: 0.3, traumaDecay: 1.6, shakeM: 0.12, shakeDeg: 1.5,
  blowM: 0.34, blowSec: 0.14, fallSec: 0.5, muzzleLight: 14, muzzleSec: 0.09, strideM: 0.9, runStrideM: 1.5,

  // stealth and chases
  sightM: 11, sightDeg: 55, noticePerSec: 1.3, forgetPerSec: 0.5, cloakSec: 5, cloakRegen: 0.25,
  chaseMps: 4.6, chaseLoseM: 26, fleeMps: 4.5, fleeCatchM: 1.1,

  // courses
  courseSteer: 1.0, courseAccel: 7, courseBoost: 1.55, courseBrake: 0.6, boostDrain: 0.3, boostRegen: 0.12,
  courseHp: 100, courseHurt: 0.7, pickupScale: 1.6, fireCoolSec: 0.16, fireDmg: 20, fireRangeM: 160, lockDeg: 9,
  rollSec: 0.45, rollCoolSec: 0.8, gateDmg: 18, hazardDmg: 14, courseMercySec: 1.0, nearMissM: 2.5, courseScore: 0.25, wheelSpinRadPerSec: 16,

  // tasks
  taskWindow: 0.22, taskPerfect: 0.07, taskSpeed: 0.9, taskEase: 0.06,

  // flow
  textCps: 70, autoDelaySec: 1.6, skipHoldSec: 0.5, hintAfterSec: 40, noticeWaitSec: 20, clearTop: 0.4, clearBottom: 0.6, retrySec: 1.2, fadeSec: 0.35,
  assistDmg: 0.5, adaptPerFail: 0.1, adaptMax: 0.3,

  // voices
  voiceGapSec: 0.45, voiceMinSec: 1.1, voiceLeadSec: 0.5, voiceWaitSec: 4, voiceFadeSec: 0.06, voiceCueSec: 0.7, voiceDuckHoldSec: 0.9,
  voiceRunGapSec: 0.5, voiceRunLeadSec: 1.2, voiceRunStretch: 2, voiceRunMaxM: 2400, voiceGain: 1.15,
  voiceDuckMusic: 0.5, voiceDuckAmb: 0.6, voiceDuckSfx: 0.7, voiceDuckInSec: 0.12, voiceDuckOutSec: 0.7,
  voiceRunDuckMusic: 0.32, voiceRunDuckSfx: 0.4, voiceRunHoldSec: 8, voiceRunHoldPace: 0.35, phoneLiftSec: 0.35,
  lipLeadSec: 0.05, blinkSec: 0.16, blinkGapSec: 2, moodHoldSec: 2.5, fidgetGapSec: 10, gazeRangeM: 6, turnLeanRad: 0.12,

  // crowds
  crowdSpanM: 48, crowdBackM: 8, crowdLookM: 3, crowdTurnSec: 5, crowdNoticeM: 3.5, crowdFarM: 60, crowdShadowM: 8, crowdMirrorM: 16,

  // net
  surgeScore: 1.5, sendHz: 8, interpDelayMs: 120, retryMs: 1000, retryMaxMs: 15000,
};

// Switches for individual feel patterns.
export const FEEL = { buffer: true, hitStop: true, magnet: true, slowMo: true, tokens: true, adapt: true, mercy: true, firstMiss: true, lastSliver: true, regen: true, counter: true, fightCam: true, followCam: true, fidgets: true, hairSway: true };

export const FOES = {
  thug: { hp: 70, dmg: 10, wind: 0.6, reach: 1.9, speed: 3.6, cool: 1.2, look: 'graftee', moves: ['cross', 'hook'] },
  knifer: { hp: 55, dmg: 9, wind: 0.5, reach: 1.8, speed: 4.6, cool: 0.9, look: 'knifer', moves: ['slash', 'slash2'] },
  guard: { hp: 80, dmg: 11, wind: 0.65, reach: 2.0, speed: 3.6, cool: 1.2, look: 'guard', moves: ['cross', 'kick'] },
  gunner: { hp: 55, dmg: 10, wind: 0.9, reach: 14, speed: 3, cool: 1.8, look: 'gunner', ranged: true, keep: 7 },
  laser: { hp: 50, dmg: 14, wind: 1.1, reach: 18, speed: 2.6, cool: 2.2, look: 'knifer2', ranged: true, keep: 9, beam: true },
  heavy: { hp: 150, dmg: 18, wind: 0.85, reach: 2.3, speed: 2.8, cool: 1.4, look: 'heavy', moves: ['heavy', 'hook'] },
  phantom: { hp: 40, dmg: 8, wind: 0.7, reach: 2.0, speed: 4, cool: 1.1, look: 'phantom', moves: ['slash', 'hook'] },
  shade: { hp: 50, dmg: 10, wind: 0.9, reach: 14, speed: 3, cool: 1.6, look: 'phantom', ranged: true, keep: 7 },
};
