// Feel values for brawling and the shared minigames.
export const BRAWL = {
  heroHp: 100, takenMul: [0.45, 1, 1.45], regenDelaySec: 4, regenPerSec: 4,
  bufferMs: 220, magnetM: 4.5, magnetConeRad: 1.3, lungeMps: 14,
  lightStopMs: 55, heavyStopMs: 110, koStopMs: 140, knockDecay: 7,
  mercyMs: 700, comboResetSec: 2.5,
  dodgeMps: 11, dodgeSec: 0.32, dodgeCoolSec: 0.45, dodgeSafeSec: 0.4,
  roarCoolSec: 7, roarRadiusM: 6, roarStunSec: 2.2, roarDmg: 8,
  grabRangeM: 2.6, hurlMps: 15, hurlDmg: 35, hurlSplashM: 2.2,
  tokens: [1, 2, 3], windupSec: 0.65, windupMul: [1.35, 1, 0.85], gapSec: [1.6, 0.8, 0.5],
  foeHpMul: [0.9, 1.35, 1.6], foeDmgMul: [1, 1.25, 1.3],
  commitFrac: 0.55,               // past this share of a windup only a heavy blow interrupts
  poiseHits: 4, poiseSec: 1.6,    // after this many light blows in a row a foe shrugs off the next and hits back
  cleaveMax: 2, cleaveMul: 0.6,   // bystanders caught by a heavy blow
  circleM: 3.6, lastKoSlow: 0.35, lastKoSec: 0.7,
  spiritPerHit: 0.06, specialDmg: 40, specialRadiusM: 5,
  perfectDodgeSpirit: 0.2, perfectDodgeSlow: 0.4, perfectDodgeSec: 0.35,
  lastStandFrac: 0.35,            // a single blow from above this leaves 1 hp
  offscreenWaitSec: 1.2, hurtTokenFrac: 0.3,
  easePerFall: 0.12, easeMax: 0.36, // gentler blows after repeated falls in one scene
  ledgeDropM: 1.5,
  // staging: waiting foes keep to the side of the hero the camera sees
  stageArcRad: 1.5, stagePace: 0.8, tauntEverySec: [4, 9],
  koFlyM: 3.2, koFlyUpM: 1.1, koFlySec: 0.6,   // a heavy knockout sends the foe sailing
  counterSec: 1.2, counterMul: 1.5,            // the blow after a perfect dodge
  swingSec: 0.15, foeStepMps: 6, foeStepFrac: 0.55,   // a foe's blow lands this long after its windup, stepping in to meet its mark
  flash: 0.35, flashHeavy: 0.55, impactScale: 0.6,
};
export const MOVES = {
  // `more` holds further chains of the same length, used in turn; `heavies` alternate with `heavy`; `dash` opens from a run.
  ogre: { chain: [['punch', 12, 3], ['punch2', 12, 3], ['haymaker', 22, 9]], more: [[['punch2', 12, 3], ['shove', 12, 4], ['headbutt', 22, 9]], [['punch', 12, 3], ['kick', 12, 3], ['clothesline', 22, 10]]],
    heavy: ['belly_bump', 26, 12], heavies: [['clothesline', 26, 12], ['uppercut', 26, 8]], dash: ['clothesline', 18, 9], reach: 1.9, rate: 1.25, special: 'ground_pound', roar: 'roar', sound: 'roar', label: 'Roar' },
  kungfu: { chain: [['chop', 10, 2], ['kick', 12, 3], ['kick_high', 14, 4], ['spin_kick', 22, 9]], more: [[['chop', 10, 2], ['chop', 11, 2], ['kick', 14, 4], ['axe_kick', 22, 8]], [['kick', 10, 2], ['chop', 12, 3], ['uppercut', 14, 4], ['sweep', 22, 7]]],
    heavy: ['flip_kick', 26, 10], heavies: [['sweep', 26, 8], ['spin_kick', 26, 10]], dash: ['kick_high', 18, 8], reach: 1.8, rate: 1.4, special: 'flurry', roar: 'taunt', sound: 'whoosh_big', label: 'Kiai' },
  folk: { chain: [['punch', 10, 3], ['punch2', 10, 3], ['kick', 16, 8]], heavy: ['shove', 22, 10], reach: 1.7, rate: 1.25, special: 'ground_pound', roar: 'taunt', sound: 'cheer', label: 'Taunt' },
  hooves: { chain: [['headbutt', 13, 4], ['buck', 20, 9]], more: [[['kick', 13, 4], ['buck', 20, 9]]], heavy: ['buck', 26, 12], heavies: [['belly_bump', 26, 12]], dash: ['belly_bump', 18, 9], reach: 1.7, rate: 1.35, special: 'rear', roar: 'bray', sound: 'bray', label: 'Bray' },
};
export const HAZARD = { directChance: [0.15, 0.3, 0.5], sideMin: 0.7, sideMax: 1.3, mercySec: 1.5, easePerFall: 1 };
export const COURSE = { maxBlockFrac: 0.5, minGapSec: 0.75, bodyFrac: 0.5 };

// hp, speed, dmg, reach, moves, body, weight (knockback divisor)
export const FOE = {
  knight: { hp: 55, mps: 3.6, dmg: 9, reach: 1.9, moves: ['swing_prop', 'thrust'], who: 'knight', held: 'sword', weight: 1.2 },
  brute: { hp: 130, mps: 2.8, dmg: 16, reach: 2.3, moves: ['smash_prop', 'haymaker'], who: 'knight:brute', held: 'axe', weight: 2.5, armor: true },
  lancer: { hp: 50, mps: 4, dmg: 12, reach: 2.6, moves: ['thrust'], who: 'knight:lean', held: 'spear', weight: 1, charge: true },
  guard: { hp: 45, mps: 3.8, dmg: 8, reach: 2.2, moves: ['thrust', 'swing_prop'], who: 'guard', held: 'spear', weight: 1 },
  brawler: { hp: 50, mps: 4, dmg: 8, reach: 1.7, moves: ['punch', 'haymaker'], who: 'knight:lean', weight: 1 },
  merryman: { hp: 40, mps: 4.4, dmg: 7, reach: 1.7, moves: ['punch', 'kick', 'swing_prop'], who: 'merryman', weight: 0.9 },
  acrobat: { hp: 40, mps: 5.2, dmg: 8, reach: 1.9, moves: ['flip_kick', 'spin_kick'], who: 'merryman', weight: 0.8, charge: true },
  archer: { hp: 30, mps: 3.6, dmg: 8, reach: 16, moves: ['thrust'], who: 'merryman:archer', held: 'bow', weight: 0.8, ranged: true },
  villager: { hp: 30, mps: 3.6, dmg: 6, reach: 2, moves: ['thrust'], who: 'villager', held: 'pitchfork', weight: 0.9 },
  chaser: { hp: 999, mps: 5, dmg: 10, reach: 1.6, moves: ['grab'], who: 'guard', weight: 5 },
  dummy: { hp: 40, mps: 0, dmg: 0, reach: 0, moves: [], who: 'knight', weight: 1 },
  ally: { hp: 400, mps: 5, dmg: 8, reach: 1.7, moves: ['buck', 'headbutt'], who: 'donkey', weight: 2 },
};
