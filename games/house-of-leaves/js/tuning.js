// Every feel and balance number. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 5,

  // movement
  runMps: 5.2, sprintMps: 7.4, rideMps: 11, crawlMps: 2.2, floatMps: 5,
  accelSec: 0.09, stopSec: 0.06, turnAccelMul: 2, turnRate: 16, bodyRadiusM: 0.32, wadeMps: 1.5, hurtRadiusM: 0.24,
  stickDeadzone: 0.18, stickCurve: 1.5,

  // strike
  bufferMs: 220, comboResetMs: 650,
  combo: [
    { leadMs: 70, activeMs: 60, recoverMs: 170, cancelMs: 150, dmg: 12, reachM: 2.3, arcDeg: 130, lungeM: 0.7, pushMps: 3, stopMs: 50 },
    { leadMs: 70, activeMs: 60, recoverMs: 180, cancelMs: 160, dmg: 14, reachM: 2.3, arcDeg: 130, lungeM: 0.7, pushMps: 3, stopMs: 55 },
    { leadMs: 110, activeMs: 80, recoverMs: 300, cancelMs: 240, dmg: 26, reachM: 2.7, arcDeg: 200, lungeM: 1.3, pushMps: 9, stopMs: 100 },
  ],
  // a strike out of a dodge, and the answer to a perfect one
  dashStrike: { leadMs: 60, activeMs: 70, recoverMs: 220, cancelMs: 160, dmg: 20, reachM: 2.5, arcDeg: 140, lungeM: 2.6, pushMps: 6, stopMs: 70 },
  riposte: { leadMs: 60, activeMs: 80, recoverMs: 260, cancelMs: 180, dmg: 40, reachM: 3.2, arcDeg: 360, lungeM: 1.5, pushMps: 10, stopMs: 130 },
  dashStrikeWindowMs: 350, riposteWindowMs: 1400, riposteHeal: 6, finisherMul: 1.5,
  magnetM: 3.6, magnetDeg: 75, killStopMs: 110, hitFlashMs: 80, pushDecay: 10,

  // dodge
  dodgeMs: 280, dodgeMps: 13, dodgeIFramesMs: 320, dodgeCooldownMs: 380, perfectWindowMs: 200, perfectSlowMs: 500, perfectSlowScale: 0.35, perfectCharge: 25,

  // flash
  chargeMax: 100, chargeRegenPerSec: 4, chargePerHit: 3, flashCost: 50, flashLeadMs: 60, flashRecoverMs: 260,
  flashReachM: 9, flashArcDeg: 80, flashDmg: 10, flashStunSec: 1.2, exposedMul: 1.5, exposedSec: 4,

  // call
  callCooldownSec: 5, callRadiusM: 34, callSpeedMps: 26, callStunSec: 1.0, callStunRadiusM: 6, callRecoverMs: 350, revealSec: 12,

  // flare
  flaresStart: 2, flaresMax: 4, flareThrowM: 6, flareFlightSec: 0.5, flareLifeSec: 14, flareRadiusM: 5, flareDps: 8, flareHealPerSec: 3,

  // health
  hpMax: 100, mercyMs: 800, hurtMs: 220, lastStandFrac: 0.2, lastStandMul: 0.6, regenDelaySec: 6, regenPerSec: 3, regenCapFrac: 0.5,
  downSec: 12, reviveSec: 1.2, reviveRadiusM: 2.4, soloDownSec: 2.2,

  // world
  useRadiusM: 2.4, pickRadiusM: 1.5, goRadiusM: 2.6, magnetPickM: 3,
  hintAfterSec: 40,

  // set pieces
  carryMps: 3.6, sneakMps: 2.8,
  beatPeriodSec: 0.85, beatGoodMs: 230, beatPerfectMs: 85, beatMissGain: 0.34, beatGoodGain: 1, beatAutoGain: 0.5, beatMissGapSec: 0.3,
  frameSec: 1.1, frameReachM: 11,
  measureReachM: 1.6,
  seekPulseSec: 1.7, seekNearM: 4, seekFarM: 30, seekGiveUpSec: 30,
  leadMps: 2.7, leadFastMps: 5.2, leadWaitM: 9, leadDoneM: 7,
  sceneReachM: 5, sceneMaxSec: 60,
  watchSeeM: 11, watchSeeDeg: 80, watchHearM: 3, watchFillPerSec: 1.3, watchDrainPerSec: 0.5, watchMps: 2.2, watchPauseSec: 1.6, watchGraceSec: 1.5,

  // hazards: the floor gives way
  hazardEverySec: 5, hazardWarnSec: 1.3, hazardRadiusM: 2.4, hazardDmg: 12,

  // enemies
  circleM: 4.5, circleSpeedMul: 0.45, offscreenGraceSec: 1.2,
  meleeTokens: 2, rangedTokens: 2, aggroM: 16, onScreenGraceSec: 0.5, poiseSec: 1.6, spawnSec: 0.8,
  adaptPerDeath: 0.08, adaptMax: 0.24,
  // Foes grow with part of the strength gifts give, so a late fight still lasts and gifts still help.
  giftPower: { edge: 0.2, ember: 0.25, riposte: 0.06, thread: 0.05, cell: 0.04, magnesium: 0.04 },
  foeGiftShare: 0.4, bossGiftShare: 0.7,
  bossGapSec: 0.1, bossReliefAt: [0.7, 0.45, 0.2], bossReliefM: 4,

  // camera
  camDistM: 4.6, camHeightM: 1.65, camShoulderM: 0.55, camFollow: 14, camFovDeg: 58, camFovBoostDeg: 8, camSens: 0.0026, camAutoTurn: 1.6,
  camCombatPullM: 1.2, traumaDecay: 1.6, traumaMaxM: 0.25,
  // depth of field: strength, and how many metres behind and before the subject stay sharp
  dofPlay: 0.3, dofPlayDeepM: 14, dofPlayNearM: 3.2, dofFight: 0.15, dofTalk: 1.5, dofTalkDeepM: 0.8, dofTalkNearM: 0.7, dofPhoto: 1.1, dofPullRate: 6,

  // feedback
  countUpMs: 800, barDelayMs: 400, barDrainPerSec: 0.8, lineBaseSec: 1.6, linePerCharSec: 0.045, lineMaxSec: 7,
  voiceGapSec: 0.35, voiceTurnGapSec: 0.25, fightWaitSec: 7, backlogMax: 16, listenAhead: 4, barkGapSec: 14, barkChance: 0.6, musicGain: 1.25, voiceDuck: 0.4, voiceDuckSec: 0.25, voiceFadeSec: 0.06, voiceWaitSec: 6,

  // score
  score: { kill: 50, boss: 1000, step: 100, page: 150, perfect: 25, beat: 15, unseen: 100, chapter: 500, noDeath: 300 },
  maxScore: 9_999_999,

  // net
  autosaveSec: 30,
  sendHz: 10, interpDelayMs: 120, retryMs: 1000, retryMaxMs: 15000, beaconBoonSec: 15, boonMul: 1.5,
};

// hp, speed m/s, reach m, wind-up s, recovery s, damage
export const FOES = {
  shade: { name: 'Shade', hp: 70, speed: 4.2, reach: 2.2, wind: 0.6, rec: 0.7, dmg: 12, mode: 'melee', r: 0.4, body: 'shade', rim: [0.45, 0.55, 0.9] },
  stalker: { name: 'Stalker', hp: 45, speed: 6.2, reach: 7, wind: 0.65, rec: 0.9, dmg: 13, mode: 'lunge', r: 0.45, body: 'stalker', scale: 1.5, low: true, rim: [0.9, 0.5, 0.3], dash: 16 },
  echo: { name: 'Echo', hp: 45, speed: 2.8, reach: 13, keep: 7, wind: 0.85, rec: 1.5, dmg: 12, mode: 'cast', r: 0.4, body: 'echo', rim: [0.4, 0.9, 0.8], veiled: true },
  wisp: { name: 'Wisp', hp: 16, speed: 4.8, reach: 1.6, wind: 0.5, rec: 1.0, dmg: 7, mode: 'melee', r: 0.35, body: null, rim: [0.7, 0.5, 1] },
  keeper: { name: 'Keeper', hp: 170, speed: 2.8, reach: 3.4, wind: 1.0, rec: 1.2, dmg: 22, mode: 'slam', r: 0.7, body: 'keeper', scale: 1.3, rim: [1, 0.35, 0.25], armor: 0.35 },
  hunter: { name: 'The Hunter', hp: 140, speed: 3.4, reach: 16, keep: 8, wind: 1.0, rec: 1.3, dmg: 18, mode: 'shoot', r: 0.45, body: 'holloway', rim: [1, 0.25, 0.2] },
  brawler: { name: 'Brawler', hp: 60, speed: 4.0, reach: 2.0, wind: 0.6, rec: 0.7, dmg: 10, mode: 'melee', r: 0.4, body: 'man', human: true, rim: [1, 0.6, 0.3] },
  lurker: { name: 'Lurker', hp: 60, speed: 4.6, reach: 2.4, wind: 0.7, rec: 0.9, dmg: 14, mode: 'melee', r: 0.4, body: 'lurker', rim: [0.75, 0.4, 1], blink: 5 },
  maw: { name: 'Maw', hp: 80, speed: 2.2, reach: 12, keep: 8, wind: 1.0, rec: 2.2, dmg: 14, mode: 'rain', r: 0.6, body: 'maw', rim: [0.5, 1, 0.4], drops: 2 },
  beast: { name: 'The Growl', hp: 1e9, speed: 4.3, reach: 2.6, wind: 0.7, rec: 1.2, dmg: 22, mode: 'melee', r: 0.9, body: 'growl', scale: 1.5, rim: [1, 0.15, 0.1], immortal: true },
  boss: { name: 'Minotaur', hp: 2400, speed: 4.0, reach: 4.2, wind: 0.95, rec: 1.0, dmg: 22, mode: 'boss', r: 1.1, body: 'minotaur', scale: 1.8, rim: [1, 0.2, 0.15], boss: true, dash: 17 },
};

// Each great foe fights its own way. near/far: the moves it cycles through; later: added below half health.
// wave: a ring that rolls outward, dodge through it. cross: lanes across the floor. volley: a fan of bolts.
// blink: vanishes and reappears beside you. pull: drags you in, then slams.
export const BOSSES = {
  minotaur: { near: ['melee', 'slam', 'melee', 'lunge'], far: ['lunge', 'lunge', 'wave'], later: ['wave', 'lunge'], chain: 2, minions: 'stalker shade' },
  lurker: { body: 'lurker', scale: 1.5, speed: 4.6, rim: [0.6, 0.5, 1], near: ['melee', 'blink', 'melee', 'cross'], far: ['blink', 'volley'], later: ['cross', 'rain'], minions: 'wisp wisp shade' },
  colossus: { body: 'colossus', scale: 2.1, speed: 2.8, reach: 5, wind: 1.15, rec: 1.3, dmg: 22, r: 1.4, hp: 2500, rim: [0.4, 0.6, 1], near: ['slam', 'wave', 'rain'], far: ['rain', 'cross', 'volley'], later: ['wave', 'cross'], minions: 'maw wisp' },
  hero: { body: 'wax', scale: 1.25, speed: 5, reach: 2.8, wind: 0.7, rec: 0.7, dmg: 16, r: 0.6, hp: 2200, rim: [1, 0.7, 0.3], near: ['melee', 'melee', 'slam', 'lunge'], far: ['lunge', 'volley'], later: ['melee', 'slam'], chain: 3, minions: '' },
  growl: { body: 'growl', scale: 1.9, speed: 4.4, hp: 2600, dmg: 19, rim: [1, 0.5, 0.25], near: ['pull', 'melee', 'wave', 'melee'], far: ['lunge', 'pull', 'rain'], later: ['cross', 'volley'], minions: 'lurker shade' },
  room: { body: 'colossus', scale: 2.0, speed: 3.2, reach: 4.6, wind: 1.05, rim: [0.5, 0.7, 1], near: ['cross', 'slam', 'pull'], far: ['cross', 'volley', 'blink'], later: ['wave', 'cross'], minions: 'echo wisp wisp' },
  panther: { body: 'panther', scale: 2.6, low: true, speed: 6, reach: 3.2, wind: 0.75, rec: 0.8, dmg: 18, r: 1.0, dash: 21, rim: [0.8, 0.8, 1], near: ['melee', 'lunge', 'melee'], far: ['lunge', 'blink', 'lunge'], later: ['lunge', 'wave'], chain: 3, minions: 'stalker stalker' },
};

// Pick one of three at the end of each chapter. Ranks stack to `max`.
export const PERKS = [
  { id: 'edge', name: 'Honed edge', text: 'Strikes deal 20% more damage.', max: 5 },
  { id: 'grit', name: 'Grit', text: '+20 maximum resolve.', max: 5 },
  { id: 'cell', name: 'Spare cells', text: 'Charge returns 40% faster.', max: 3 },
  { id: 'strobe', name: 'Metz strobe', text: 'Flash reaches 30% farther and chains to one more foe.', max: 2 },
  { id: 'voice', name: 'Carrying voice', text: 'Calling out damages nearby foes and recharges faster.', max: 3 },
  { id: 'magnesium', name: 'Magnesium', text: 'Carry one more flare. Flares burn hotter and wider.', max: 3 },
  { id: 'thread', name: 'Red thread', text: 'A perfect dodge releases a stunning burst of light.', max: 1 },
  { id: 'ember', name: 'Ember', text: 'The third strike of a combo looses a wave of light.', max: 2 },
  { id: 'hearth', name: 'Hearth', text: 'Each banished foe restores 5 resolve.', max: 3 },
  { id: 'stride', name: 'Long stride', text: 'Move 8% faster. Dodge recovers sooner.', max: 3 },
  { id: 'ward', name: 'Ward', text: 'Once per scene, a killing blow leaves you standing.', max: 1 },
  { id: 'riposte', name: 'Steady hand', text: 'The answer to a perfect dodge hits 40% harder and restores more.', max: 2 },
  { id: 'kindle', name: 'Kindling', text: 'Exposed foes burst when banished, hurting those nearby.', max: 2 },
];
