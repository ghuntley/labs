// Every feel and balance number in one place. Units are in the names.
export const T = {
  stepSec: 1 / 60, maxCatchUpSteps: 5,
  // movement
  runSpeed: 6.2, walkSpeed: 2.4, sprintSpeed: 9, sneakSpeed: 3.2, carrySpeed: 4.2,
  accelSec: 0.09, stopSec: 0.07, turnBoost: 2, turnRate: 14, bodyRadius: 0.4, hurtRadius: 0.32,
  stickDeadzone: 0.18, stickCurve: 1.6,
  // dodge
  dodgeSpeed: 15, dodgeSec: 0.32, dodgeIFramesSec: 0.36, dodgeCooldownSec: 0.45, dodgeCarry: 0.4, perfectDodgeSec: 0.18, perfectDodgeLight: 12,
  // flight
  flySpeed: 17, flyBoost: 26, flyAccelSec: 0.35, flyHeight: 9, flyClimb: 8, flyRingRadius: 4.5, flyCleanM: 1.6,
  // melee
  bufferSec: 0.22, comboResetSec: 0.7, magnetRange: 4.2, magnetConeDeg: 70, lungeSpeed: 14,
  foeHp: 3.2, foeDmg: 1.8, duelHp: 1300, bossHp: 1800, travelMul: 1.5, cleaveFalloff: 0.6, poiseSec: 1.6,
  lightWindupSec: 0.08, lightActiveSec: 0.08, lightRecoverSec: 0.26, lightDamage: 10, lightRange: 2.6, lightArcDeg: 120,
  heavyWindupSec: 0.26, heavyActiveSec: 0.1, heavyRecoverSec: 0.36, heavyDamage: 24, heavyRange: 3.1, heavyArcDeg: 160,
  finisherMult: 1.5, knockback: 5, heavyKnockback: 11, knockDecay: 9,
  // defence
  blockReduction: 0.7, parrySec: 0.22, parryStaggerSec: 1.4, parryLight: 15, riposteSec: 1.6, riposteMult: 1.8, mercySec: 0.6, lastSliverFrac: 0.15, lastSliverMult: 0.5,
  tonicHeal: 0.5, tonicCooldownSec: 1, maxTonics: 5,
  // stormlight
  lightMax: 100, lightRegen: 2.5, lightPerHit: 4, lightHealPerSec: 4, lightHealCost: 4, lightHealDelaySec: 2.5, sphereLight: 35, pickupRadius: 2.2, magnetPickup: 5,
  // impact
  hitStopLightSec: 0.05, hitStopHeavySec: 0.1, hitStopKillSec: 0.14, slowMoScale: 0.3, slowMoSec: 0.7,
  traumaHit: 0.18, traumaHeavy: 0.35, traumaHurt: 0.4, traumaDecay: 1.6, shakeMaxM: 0.25, shakeMaxDeg: 1.5, flashSec: 0.08,
  // foes
  meleeTokens: 2, rangedTokens: 2, foeAggroDelaySec: 0.9, foeCircleSpeed: 2.2, foeRecoverSec: 0.6, telegraphMinSec: 0.45,
  offscreenGraceSec: 0.5, eliteCdMult: 0.75, eliteCombo: 0.35, furyAt: 0.5, furyCdMult: 0.75, reinforceAt: 0.45, adaptStep: 0.08, adaptMax: 0.25, levelScale: 0.06,
  // travel
  routeMinSec: 7, routeMaxSec: 16, routeLegM: 30, waypointM: 4, guideSpeed: 5.4, guideWaitM: 9, helpSpeedMult: 0.75, haulSpeed: 3.6,
  // objectives
  interactRange: 3, reachRange: 3.2, searchRevealRange: 14, surviveSec: 16, hazardEverySec: 0.9, hazardWarnSec: 1.1, hazardRadius: 2.4, hazardDamage: 14,
  defendWaves: 3, defendHp: 300, defendHoldSec: 36, wardMend: 0.25, stealthSight: 8, stealthConeDeg: 64, stealthNoticeSec: 1.8, stealthDecay: 0.5, stealthGraceSec: 1.5, stealthPatrol: 1.8, stealthPauseSec: 2.2, stealthChances: 1, lureRangeM: 16, lureSec: 5, lureCooldownSec: 8,
  chaseSpeed: 7.4, chaseCatch: 2.6, chaseMinSec: 9, chaseMaxSec: 14, escortSpeed: 3.6, escapeFoes: 3, escapeSec: 13, escapeSpeed: 8, flankEverySec: 5, flankM: 3.6, lungeEverySec: 2.2, lungeWarnSec: 0.95, lungeDamage: 12, bridgeLegs: 1, volleyEverySec: 3.2, volleyWarnSec: 1.3, braceReduction: 0.85,
  commandSquads: 3, resolveHoldSec: 0.9, oathHoldSec: 1.6,
  // minigames
  timingWindow: 0.16, timingPerfect: 0.05, timingSpeed: 0.9, holdTargetSec: 1.1, holdWindowSec: 0.25, seqLen: 4,
  // camera
  camDist: 5.2, camHeight: 1.6, camMinDist: 2.5, camMaxDist: 11, camFollow: 12, camTurn: 10, camFov: 55, camFovBoost: 10, camSens: 0.0028, camAutoFollow: 1.2,
  // flow
  hintAfterSec: 45, tallySec: 1.6, retryDelaySec: 1.2, textCharsPerSec: 70, bannerSec: 3,
  // voice
  voiceGapSec: 0.45, owedMax: 6, owedMinSec: 1.2, voiceFadeSec: 0.06, voiceWaitSec: 4, voiceDuckMusic: 0.45, voiceDuckSfx: 0.7, voiceGain: 1.5, voiceNodRad: 0.07,
  faceRangeM: 9, faceGain: 1, lipGain: 0.85, listenerGain: 0.35, mimeCharsPerSec: 18,
  talkDistM: 2.05, gestureFadeSec: 0.45, gestureHoldSec: 0.5, dockEase: 5, talkFill: 0.6,
  // depth of field: blur strength, sharp depth around the subject, and how fast focus pulls
  dofTalk: 1.1, dofTalkRangeM: 0.6, dofPlay: 0.35, dofPlayRangeM: 30, dofPullRate: 6,
  // rewards
  xpBeat: 20, xpChapter: 60, xpKill: 6, xpDetail: 5, xpPerfect: 5, spheresChapter: 25, spheresKill: 3,
};

// Switches for each feel pattern, so any one can be turned off while tuning.
export const F = { buffer: true, magnet: true, hitStop: true, slowMo: true, mercy: true, lastSliver: true, tokens: true, adapt: true, perfectDodge: true, coyote: true, fovKick: true, autoCam: true, faces: true, guests: true, dof: true, gestures: true, routes: true, riposte: true, fury: true };

export const DIFFICULTY = [
  { id: 'story', name: 'Story', taken: 0.4, dealt: 1.5, tokens: 1 },
  { id: 'squire', name: 'Squire', taken: 1, dealt: 1, tokens: 2 },
  { id: 'radiant', name: 'Radiant', taken: 1.6, dealt: 0.85, tokens: 3 },
];
