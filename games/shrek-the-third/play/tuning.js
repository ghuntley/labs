// Gameplay tuning. Units in names: Sec, Ms, M (metres), Mps, Rad, Frac, Mul, K (damping per second).
export const TUNE = {
  opts: { holdToCombo: false, cinematic: true, hints: true, assist: 1 },
  on: { coyote: true, buffer: true, magnet: true, hitStop: true, tokens: true, mercy: true, lastSliver: true, adaptive: true, ledge: true },

  // movement
  jogMps: 4.8, runMps: 7.4, walkMps: 2.4, sneakMps: 2.6, carryMps: 3.6,
  accelSec: 0.09, decelSec: 0.07, turnMul: 2, airControlFrac: 0.75, overspeedDecaySec: 0.6,
  turnRadPerSec: 15, leanRad: 0.1,
  jumpHeightM: 1.5, jumpApexSec: 0.38, fallGravityMul: 1.7, apexHangMul: 0.55, apexBandFrac: 0.15, jumpCutFrac: 0.6, maxFallMps: 28, airJumpFrac: 0.85,
  coyoteMs: 110, jumpBufferMs: 130, ledgeCatchM: 0.5, hardLandMps: 16, idleFidgetSec: 7,
  squeezeSec: 0.6, squeezeFrac: 0.08,
  surfaceGrip: { mud: 0.55, sand: 0.8, water: 0.7 },

  // fighting
  actionBufferMs: 220, comboResetSec: 0.7, comboDropSec: 3,
  magnetRangeM: 4.2, magnetConeRad: 1.1, lungeMaxM: 3, cancelAfterSec: 0.08, heavyRecoverSec: 0.42, juggleLimit: 6,
  hitStopLightMs: 40, hitStopHeavyMs: 85, hitStopKoMs: 120, flashSec: 0.08, flashK: 0.55, hitFxScale: 0.7,
  knockDecayK: 9, mercyInvSec: 0.9, hurtStunSec: 0.28, hurtboxFrac: 0.8,
  dodgeSec: 0.34, dodgeMps: 11, dodgeInvSec: 0.4, dodgeCoolSec: 0.25, perfectDodgeSec: 0.2, perfectSlowFrac: 0.35, perfectSlowSec: 0.6,
  finalSlowFrac: 0.3, finalSlowSec: 0.7,
  powerPerHit: 0.045, powerPerHurt: 0.06, powerPerDodge: 0.2, specialCost: 0.5, powerStart: 0.5,
  grabRangeM: 2.2, grabHoldSec: 2.5, throwMps: 15, throwDmg: 26, throwSplashDmg: 18,
  chargeSec: 0.6, chargeMul: 1.7,
  lastSliverFrac: 0.2, lastSliverMul: 0.6, heartChance: 0.18, heartHeal: 25,
  diffTaken: [0.5, 1, 1.35], diffWindup: [1.35, 1, 0.85], diffTokens: [1, 2, 3], adaptiveMaxFrac: 0.2,

  // foes
  foeHpMul: 1.5, foeDmgMul: 1.3, foeGapMul: 0.7, bossTakenMul: 0.6, bossSpecialMul: 0.7, diffHp: [0.8, 1, 1.2],
  rangedTokens: 1, circleM: 4.2, offscreenGraceSec: 0.6, firstShotGraceSec: 1.2, staggerSec: 0.38, downSec: 1.1, corpseSec: 6,
  allyDmgMul: 0.5, maxActive: 7, spawnGapSec: 0.35, waveGapSec: 1.2,
};

// Moves. dmg, knock (m/s), arc (half angle rad, 3.2 = all round), reach (extra m), launch (up m/s), down, speed (clip rate), lunge (m).
const M = (clip, dmg, o = {}) => ({ clip, dmg, knock: 3, arc: 1.2, reach: 0, ...o });
const H = (clip, dmg, o = {}) => M(clip, dmg, { heavy: true, knock: 9, down: true, ...o });
export const MOVES = {
  jab: M('jab', 9), jab2: M('jab2', 10), hook: M('hook', 13, { knock: 5 }), uppercut: H('uppercut', 18, { launch: 8, knock: 3 }),
  hammer: H('hammer', 26, { arc: 1.4, reach: 0.4 }), belly: H('belly_bump', 20, { knock: 13, lunge: 2.5 }), slam: H('ground_slam', 26, { arc: 3.2, reach: 2.2, launch: 6, fx: 'shockwave' }),
  spin: H('spin_attack', 14, { arc: 3.2, reach: 0.8, knock: 7 }),
  kick: M('kick', 11, { reach: 0.3 }), kickHigh: M('kick_high', 13, { reach: 0.3, knock: 5 }), kickSpin: H('kick_spin', 22, { arc: 3.2, reach: 0.8 }),
  flyKick: H('flying_kick', 22, { lunge: 4, speed: 1.3 }), sweep: H('sweep', 14, { arc: 1.8, knock: 2 }),
  slash: M('slash', 10, { reach: 0.5, blade: true }), slash2: M('slash2', 11, { reach: 0.5, blade: true }), thrust: M('thrust', 14, { reach: 0.9, arc: 0.6, lunge: 1.5, blade: true }),
  overhead: H('overhead', 24, { reach: 0.6, blade: true }), twirl: H('twirl', 12, { arc: 3.2, reach: 0.8, blade: true, knock: 6 }),
  bite: M('bite', 10), claw: M('claw', 8, { speed: 1.2 }), buck: H('buck', 22, { knock: 14, arc: 3.2 }),
  shove: M('shove', 10, { knock: 8, speed: 1.3 }), slap: M('slap', 10, { speed: 1.3, sfx: 'slap' }), headbutt: H('headbutt', 26, { lunge: 1.5, knock: 11 }),
  stomp: H('stomp', 18, { arc: 3.2, reach: 1.2, speed: 1.3, fx: 'shockwave' }), air: M('kick', 12, { knock: 5, speed: 1.2 }),
};

// Specials. kind: burst (all around), cone, dash, volley, charm, sleep, flurry, rally.
const SP = (kind, label, clip, o = {}) => ({ kind, label, clip, dmg: 35, r: 6, fx: 'shockwave', sfx: 'whoosh_heavy', ...o });
const fight = (o = {}) => ({ hp: 100, moves: ['jab', 'jab2', 'hook', 'uppercut'], heavy: 'hammer', air: 'air', reach: 1.3, dmg: 1, jumps: 1, grab: true, special: SP('burst', 'Whirl', 'spin_attack'), ...o });
export const KIT = {
  walk: { walk: true },
  sneak: { sneak: true, jumps: 1 },
  explore: fight({ moves: ['jab', 'jab2', 'hook'], jumps: 2 }),
  brawler: fight(),
  ogre: fight({ hp: 150, dmg: 1.25, reach: 1.6, speed: 0.95, moves: ['jab', 'hook', 'jab2', 'belly'], heavy: 'slam', dodge: 'roll', special: SP('cone', 'Roar', 'roar', { r: 9, dmg: 40, fx: 'roar', sfx: 'roar', stun: 1.5 }) }),
  fiona: fight({ hp: 115, speed: 1.08, jumps: 2, moves: ['jab', 'kick', 'jab2', 'kickHigh', 'uppercut'], heavy: 'kickSpin', air: 'flyKick', special: SP('flurry', 'Flurry', 'flurry', { r: 7, dmg: 16, n: 5, fx: 'hit_heavy', sfx: 'whoosh' }) }),
  puss: fight({ hp: 95, dmg: 1.2, speed: 1.25, jump: 1.25, jumps: 2, held: 'rapier', reach: 1.5, moves: ['slash', 'slash2', 'thrust', 'twirl'], heavy: 'overhead', grab: false, special: SP('charm', 'Big eyes', 'plead', { r: 8, dmg: 10, stun: 4, fx: 'hearts', sfx: 'meow' }) }),
  donkey: fight({ hp: 110, dmg: 1.2, speed: 1.2, moves: ['bite', 'kick', 'headbutt'], heavy: 'buck', grab: false, special: SP('dash', 'Stampede', 'bray', { r: 10, dmg: 35, fx: 'dust', sfx: 'bray' }) }),
  artie: fight({ hp: 105, dmg: 1.2, jumps: 2, speed: 1.08, moves: ['jab', 'shove', 'kick', 'sweep'], heavy: 'sweep', special: SP('rally', 'Pep talk', 'fist_pump', { r: 8, dmg: 20, heal: 30, stun: 2, fx: 'sparkle', sfx: 'cheer' }) }),
  queen: fight({ hp: 130, dmg: 1.3, moves: ['slap', 'jab', 'hook', 'uppercut'], heavy: 'headbutt', special: SP('dash', 'Headbutt', 'headbutt', { r: 8, dmg: 50, fx: 'shockwave', sfx: 'wall_crash' }) }),
  princess: fight({ jumps: 2, moves: ['slap', 'kick', 'kickHigh'], heavy: 'kickSpin' }),
  snow: fight({ jumps: 2, moves: ['slap', 'kick', 'slap', 'kickHigh'], heavy: 'spin', grab: false, special: SP('burst', 'War cry', 'roar', { r: 10, dmg: 40, fx: 'birds_burst', sfx: 'tweet', stun: 1.5 }) }),
  cinderella: fight({ jumps: 2, held: 'mop', reach: 1.6, moves: ['slash', 'slash2', 'thrust'], heavy: 'twirl', grab: false, special: SP('volley', 'Slippers', 'throw', { r: 14, dmg: 28, n: 5, shot: 'slipper', sfx: 'throw' }) }),
  beauty: fight({ jumps: 2, dmg: 1.2, moves: ['slap', 'shove', 'slap'], heavy: 'spin', grab: false, special: SP('sleep', 'Lullaby', 'yawn', { r: 9, dmg: 12, stun: 5, fx: 'zzz', sfx: 'harp' }) }),
  doris: fight({ hp: 150, dmg: 1.35, reach: 1.5, moves: ['jab', 'hook', 'uppercut'], heavy: 'hammer', special: SP('burst', 'Haymaker', 'ground_slam', { r: 7, dmg: 55, fx: 'ground_crack', sfx: 'explosion' }) }),
  tiny: fight({ hp: 90, dmg: 1.25, reach: 1.3, speed: 1.2, jumps: 2, jump: 1.2, moves: ['jab', 'kick', 'bite', 'uppercut'], heavy: 'spin', grab: false, special: SP('flurry', 'Fury', 'flurry', { r: 6, dmg: 14, n: 5, fx: 'crumbs', sfx: 'roar_small' }) }),
  prince: fight({ hp: 110, held: 'sword', reach: 1.5, moves: ['slash', 'slash2', 'thrust'], heavy: 'overhead', special: SP('burst', 'Flourish', 'twirl', { r: 6, dmg: 40, fx: 'petals', sfx: 'tada' }) }),
};
for (const k of Object.values(KIT)) if (k.special) k.label = k.special.label;
export const KIT_OF = { shrek: 'ogre', fiona: 'fiona', puss: 'puss', donkey: 'donkey', artie: 'artie', lillian: 'queen', snow: 'snow', cinderella: 'cinderella', beauty: 'beauty', rapunzel: 'princess', doris: 'doris', mabel: 'doris', gingy: 'tiny', pinocchio: 'tiny', pig: 'tiny', mouse: 'tiny', baby: 'tiny', dwarf: 'tiny', rumple: 'tiny', charming: 'prince', lancelot: 'prince', knight: 'prince' };

// Foe attacks. shape: arc | line | ring | shot | lob | charge | leap | summon. wind = telegraph seconds.
const A = (clip, o = {}) => ({ clip, shape: 'arc', wind: 0.55, dmg: 8, range: 1.6, arc: 1.0, rec: 0.7, ...o });
const F = (o) => ({ hp: 45, speed: 3.6, gap: 1.6, weight: 1, atk: [A('hook')], ...o });
export const FOE = {
  pirate: F({ cast: ['pirate:deckhand', 'pirate:pegleg', 'pirate:burly'], held: 'cutlass', atk: [A('slash', { blade: true }), A('thrust', { shape: 'line', range: 3.2, wind: 0.65, dmg: 10, w: 0.5 })] }),
  brute: F({ hp: 120, cast: 'pirate:burly', scale: 1.15, held: 'club', speed: 2.7, gap: 2.2, weight: 2.5, armor: true, atk: [A('overhead', { wind: 0.85, dmg: 16, range: 2.2, heavy: true, rec: 1.1 }), A('ground_slam', { shape: 'ring', r: 3.5, wind: 0.95, dmg: 14, heavy: true, rec: 1.2 })] }),
  knight: F({ hp: 75, cast: 'knight:evil', held: 'sword', offhand: 'shield', guard: 0.6, speed: 3.2, weight: 1.5, atk: [A('slash', { dmg: 10, blade: true }), A('shove', { dmg: 8, wind: 0.5, knock: 9 })] }),
  guard: F({ hp: 50, cast: 'knight:royal', held: 'halberd', atk: [A('thrust', { shape: 'line', range: 3.4, wind: 0.65, dmg: 9 }), A('sweep', { dmg: 7, arc: 1.6, range: 2.2, w: 0.5 })] }),
  archer: F({ hp: 35, cast: 'knight:evil', held: 'crossbow', keep: 10, gap: 2.6, atk: [A('shoot', { shape: 'shot', shot: 'arrow', range: 22, wind: 0.8, dmg: 8, speed: 20 })] }),
  witch: F({ hp: 40, cast: ['witch:hag', 'witch:crone'], held: 'broom', keep: 8, gap: 2.6, blink: true, atk: [A('cast_spell', { shape: 'lob', shot: 'magic', range: 18, r: 2.2, wind: 0.8, dmg: 10 }), A('cast_spell', { shape: 'shot', shot: 'magic', range: 18, wind: 0.7, dmg: 7, speed: 13 })] }),
  dwarf: F({ hp: 30, cast: 'dwarf:evil', speed: 5, gap: 1.1, weight: 0.6, atk: [A('headbutt', { shape: 'leap', range: 5, r: 1.4, wind: 0.55, dmg: 8 })] }),
  tree: F({ hp: 170, cast: 'tree:plain', speed: 2.2, gap: 2.4, weight: 5, armor: true, atk: [A('sweep', { wind: 0.9, dmg: 14, range: 3.6, arc: 1.6, heavy: true, rec: 1.2 }), A('ground_slam', { shape: 'line', range: 9, width: 1.6, wind: 1, dmg: 14, heavy: true, rec: 1.2, fx: 'ground_crack' })] }),
  jock: F({ hp: 50, cast: 'student:jock', atk: [A('shove', { dmg: 7, knock: 9 }), A('charge_run', { shape: 'charge', range: 8, wind: 0.75, dmg: 10, speed: 11, w: 0.6 })] }),
  dummy: F({ hp: 40, cast: 'actor:standin', speed: 0, atk: [] }),
  baby_swarm: F({ hp: 8, cast: ['baby:fergus', 'baby:farkle', 'baby:felicia'], speed: 4.2, gap: 1.4, weight: 0.3, gentle: true, atk: [A('leap', { shape: 'leap', range: 3, r: 1, wind: 0.6, dmg: 3 })] }),
  boss_hook: F({ hp: 340, cast: 'hook', held: 'cutlass', boss: true, speed: 4, gap: 1.1, weight: 3, armor: true, atk: [A('slash', { dmg: 10, blade: true, range: 2, chain: 2 }), A('thrust', { shape: 'charge', range: 10, wind: 0.8, dmg: 14, speed: 14, rec: 1.2 }), A('twirl', { shape: 'ring', r: 3.6, wind: 0.8, dmg: 12, rec: 1 }), A('taunt', { shape: 'summon', add: 'pirate', n: 2, wind: 0.8, phase: 1, once: true })] }),
  boss_cyclops: F({ hp: 420, cast: 'cyclops', boss: true, speed: 3, gap: 1.3, weight: 6, armor: true, atk: [A('ground_slam', { shape: 'ring', r: 5, wind: 1, dmg: 16, heavy: true, rec: 1.4, fx: 'ground_crack' }), A('hammer', { wind: 0.8, dmg: 14, range: 2.8, heavy: true }), A('charge_run', { shape: 'charge', range: 13, wind: 0.95, dmg: 16, speed: 13, rec: 1.8, dizzy: true }), A('throw', { shape: 'lob', shot: 'rock', range: 20, r: 2.6, wind: 0.8, dmg: 12, n: 3, phase: 1 })] }),
  boss_queen: F({ hp: 320, cast: 'evilqueen', boss: true, keep: 8, speed: 3.4, gap: 1.2, weight: 3, armor: true, blink: true, atk: [A('cast_spell', { shape: 'shot', shot: 'magic', range: 22, wind: 0.7, dmg: 9, speed: 14, n: 3 }), A('cast_spell', { shape: 'lob', shot: 'fire', range: 22, r: 2.5, wind: 0.9, dmg: 12, n: 3 }), A('special', { shape: 'ring', r: 5, wind: 1, dmg: 12, rec: 1.4 }), A('taunt', { shape: 'summon', add: 'knight', n: 2, wind: 0.8, phase: 1, once: true })] }),
  boss_charming: F({ hp: 400, cast: 'charming:stage', held: 'sword', boss: true, speed: 4.4, gap: 1, weight: 3, armor: true, guard: 0.35, atk: [A('slash', { dmg: 10, blade: true, range: 2.1, chain: 3 }), A('thrust', { shape: 'charge', range: 11, wind: 0.75, dmg: 14, speed: 16, rec: 1.2 }), A('flying_kick', { shape: 'leap', range: 9, r: 2.6, wind: 0.85, dmg: 14, rec: 1.2 }), A('roar', { shape: 'ring', r: 6, wind: 1.1, dmg: 12, rec: 1.3, phase: 1, fx: 'music_notes', sfx: 'glass_break' })] }),
  boss_lancelot: F({ hp: 200, cast: 'lancelot', held: 'sword', boss: true, speed: 3.8, gap: 1.3, weight: 3, armor: true, atk: [A('slash', { dmg: 9, blade: true, range: 2, chain: 2 }), A('charge_run', { shape: 'charge', range: 10, wind: 0.85, dmg: 12, speed: 12, rec: 1.6, dizzy: true }), A('overhead', { wind: 0.8, dmg: 13, range: 2.2, heavy: true, rec: 1.1 })] }),
  ally: F({ hp: 400, cast: 'donkey', speed: 5, gap: 1.3, atk: [A('hook', { wind: 0.25, dmg: 8, rec: 0.4 })] }),
  bystander: F({ hp: 30, cast: 'townsman', atk: [], flee: true }),
};

// Presentation of warnings, markers and course furniture (view.js, marks.js, course.js).
export const SHOW = {
  markLiftM: 0.05, markEdgeM: 0.045, markFill: 0.2, markGlow: 1.15, markInSec: 0.12, markOutSec: 0.22,
  light: '#ffb030', heavy: '#ff4a24', magic: '#c070ff', zone: '#58b8ff', safe: '#70d890', sight: '#ffd070',
  courseNearM: 90, courseGates: 5, courseFarM: 220, courseBackM: 8, courseGrowM: 12, clothCount: 2, narrowCourseM: 1.8,
  gateOutSec: 0.4, coinOutSec: 0.25, dustEveryM: 1.6, stepEveryM: 1.5, stepMinMps: 4.5,
  lobScale: { fire: 1.8, magic: 2 },
};
