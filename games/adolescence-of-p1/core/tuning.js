// Every feel number in one place. Units are in the names.
export const T = {
  stepSec: 1 / 60, maxSteps: 5,

  // on foot
  walkMps: 2.6, runMps: 4.4, sneakMps: 2.2, accelSec: 0.1, stopSec: 0.08, turnBoost: 2, turnRate: 14,
  bodyRadiusM: 0.32, reachM: 1.9, npcMps: 1.7, walkInMaxM: 22, stickDead: 0.18, stickCurve: 1.6,

  // stealth
  sightM: 7, sightDeg: 50, noticePerSec: 1.5, forgetPerSec: 0.6, patrolMps: 1.2, patrolPauseSec: 1.4, caughtSec: 0.9,

  // camera
  camDistM: 3.4, camHeightM: 1.5, camShoulderM: 0.4, camLag: 30, mouseRadPerPx: 0.004, keyLookRadS: 2.4,
  fovDeg: 55, fovLag: 5, talkCamLag: 3, revealSec: 3.5, shotMinSec: 2.2,

  // the spark inside core memory
  sparkMps: 10, sparkAccelSec: 0.1, sparkStopSec: 0.12, sparkHurtM: 0.45, pickM: 1.3, magnetM: 2.6,
  burstSec: 0.18, burstMul: 3.2, burstCoolSec: 0.55, burstSafeSec: 0.3, bufferMs: 160,
  sparkHp: 5, mercySec: 1.1, claimSec: 2, claimM: 2.4, claimDecay: 0.25, streakSec: 1.2,
  sweepWarnSec: 2.5, watchSeeM: 9, watchChaseMps: 6.5, watchPatrolMps: 3.5, watchWindSec: 0.6, watchLungeMps: 17, watchLungeSec: 0.35,
  hitStopMs: 70, bigStopMs: 130, slowMoScale: 0.35, slowMoSec: 0.6, traumaDecay: 1.6, shakeM: 0.25, shakeDeg: 1.5,

  // scuffles
  brawlHp: 100, brawlMps: 3.6, strikeSec: 0.32, strikeHitSec: 0.07, strikeReachM: 1.9, strikeGapM: 1.0, strikeDmg: 12, brawlMagnetM: 3, comboResetSec: 0.7,
  dodgeSec: 0.26, dodgeMps: 7, dodgeCoolSec: 0.5, dodgeSafeSec: 0.38, counterSec: 1.4, foeWindSec: 0.65, foeDmg: 14, foeCoolSec: 1.3, foeMps: 2.6,
  recoilRad: 0.4, recoilSec: 0.35, knockMps: 4.5, brawlMaxSec: 60, foeLullSec: 1.1,

  // puzzles
  tumblerWin: 0.2, tumblerPerfect: 0.06, tumblerSpeed: 2.2, tumblerEase: 0.25, tumblerLockSec: 0.35,
  traceMissSec: 0.5, traceLives: 5,
  netClaimSec: 1.6, netHeat: 9, netCool: 3.2, netPurgeEverySec: 9, netPurgeWarnSec: 4,
  consoleLives: 4, consoleGapSec: 2.3, consoleFallSec: 6.5,
  switchLives: 4, switchGapSec: 2.6, switchWarnSec: 2.6,
  latticeMps: 5, latticeTurn: 2.6,

  // flow
  textCps: 60, readCps: 16, autoDelaySec: 1.0, chooseGraceSec: 0.6, skipHoldSec: 0.5, hintAfterSec: 30, fadeSec: 0.4, endHoldSec: 1.3, cueSec: 0.6,
  assist: 0.6, adaptPerFail: 0.12, adaptMax: 0.36,

  // voices
  voiceGapSec: 0.4, voiceMinSec: 0.9, voiceLeadSec: 0.25, voiceWaitSec: 5, voiceFadeSec: 0.05, voiceGain: 1.15,
  duckMusic: 0.45, duckAmb: 0.55, duckSfx: 0.7, duckInSec: 0.12, duckOutSec: 0.8, duckHoldSec: 0.8, playGapSec: 1.5, playLeadSec: 1.5,
  jawOpenRad: 0.11, mouthOpen: 0.9,

  // live
  coopRate: 55, coopBotRate: 30, sendHz: 8, retryMs: 1000, retryMaxMs: 15000, surgeScore: 1.5,
};

// Switches for individual feel patterns.
export const FEEL = { buffer: true, hitStop: true, magnet: true, slowMo: true, adapt: true, mercy: true, lastSliver: true, tokens: true };
