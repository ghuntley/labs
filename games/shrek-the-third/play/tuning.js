// Gameplay tuning. PLACEHOLDER values; keep the exported names.
export const TUNE = {
  opts: { holdToCombo: false, cinematic: true, hints: true, assist: 1 },
  mercyInvSec: 0.6, hitStopLightMs: 35, hitStopHeavyMs: 70,
};
const fight = (o = {}) => ({ hp: 100, moves: ['jab', 'jab2', 'hook'], heavy: 'hammer', special: 'special', label: 'Power', ...o });
export const KIT = {
  walk: { walk: true },
  explore: fight({ moves: ['jab', 'hook'], jumps: 2 }),
  brawler: fight(),
  sneak: { sneak: true },
  ogre: fight({ hp: 140, dmg: 1.3, reach: 1.8, moves: ['jab', 'hook', 'belly_bump'], heavy: 'ground_slam', special: 'roar', specialFx: 'roar', specialSfx: 'roar', label: 'Roar' }),
  fiona: fight({ hp: 110, moves: ['jab', 'kick', 'kick_high'], heavy: 'kick_spin', special: 'flurry', label: 'Flurry', jumps: 2 }),
  puss: fight({ hp: 90, speed: 1.3, jump: 1.3, jumps: 2, held: 'rapier', moves: ['slash', 'slash2', 'thrust'], heavy: 'twirl', label: 'Big eyes', specialSfx: 'meow' }),
  donkey: fight({ hp: 100, speed: 1.2, moves: ['bite', 'kick', 'buck'], heavy: 'buck', special: 'bray', specialSfx: 'bray', label: 'Bray' }),
  artie: fight({ hp: 100, moves: ['jab', 'kick', 'shove'], heavy: 'sweep', label: 'Trip', jumps: 2 }),
  queen: fight({ hp: 120, dmg: 1.3, heavy: 'headbutt', special: 'headbutt', label: 'Headbutt' }),
  princess: fight({ jumps: 2 }),
  snow: fight({ label: 'Song', special: 'roar', specialSfx: 'tweet', jumps: 2 }),
  cinderella: fight({ held: 'mop', moves: ['slash', 'slash2', 'thrust'], label: 'Slipper', jumps: 2 }),
  beauty: fight({ label: 'Nap', jumps: 2 }),
  doris: fight({ hp: 140, dmg: 1.3, label: 'Haymaker' }),
  tiny: fight({ hp: 80, reach: 1.2, speed: 1.2, jumps: 2, label: 'Fury' }),
  prince: fight({ held: 'sword', moves: ['slash', 'slash2', 'thrust'], heavy: 'overhead', label: 'Flourish' }),
};
export const KIT_OF = { shrek: 'ogre', fiona: 'fiona', puss: 'puss', donkey: 'donkey', artie: 'artie', lillian: 'queen', snow: 'snow', cinderella: 'cinderella', beauty: 'beauty', doris: 'doris', gingy: 'tiny', pinocchio: 'tiny', pig: 'tiny', mouse: 'tiny', charming: 'prince' };
export const FOE = {
  pirate: { hp: 45, cast: ['pirate:deckhand', 'pirate:pegleg', 'pirate:burly'], held: 'cutlass', move: 'slash' },
  brute: { hp: 110, cast: 'pirate:burly', held: 'club', dmg: 14, speed: 2.6, move: 'overhead' },
  knight: { hp: 70, cast: 'knight:evil', held: 'sword', dmg: 10, move: 'slash' },
  guard: { hp: 50, cast: 'knight:royal', held: 'halberd', move: 'thrust' },
  archer: { hp: 35, cast: 'knight:evil', held: 'crossbow', ranged: 'arrow', gap: 2.6, move: 'shoot' },
  witch: { hp: 40, cast: ['witch:hag', 'witch:crone'], held: 'broom', ranged: 'magic', gap: 2.4, move: 'cast_spell' },
  dwarf: { hp: 25, cast: 'dwarf:evil', dmg: 5, speed: 4.5, gap: 1.2 },
  tree: { hp: 160, cast: 'tree:plain', dmg: 16, speed: 2.2, gap: 2.4, move: 'overhead' },
  jock: { hp: 50, cast: 'student:jock' },
  dummy: { hp: 40, cast: 'actor:standin' },
  baby_swarm: { hp: 10, cast: ['baby:fergus', 'baby:farkle', 'baby:felicia'], dmg: 3, speed: 4 },
  boss_hook: { hp: 320, cast: 'hook', held: 'cutlass', dmg: 12, boss: true, move: 'slash' },
  boss_cyclops: { hp: 400, cast: 'cyclops', dmg: 16, boss: true, move: 'ground_slam', speed: 2.8 },
  boss_queen: { hp: 300, cast: 'evilqueen', ranged: 'magic', dmg: 12, boss: true, move: 'cast_spell' },
  boss_charming: { hp: 360, cast: 'charming:stage', held: 'sword', dmg: 12, boss: true, move: 'thrust' },
  boss_lancelot: { hp: 200, cast: 'lancelot', held: 'sword', dmg: 10, boss: true, move: 'slash' },
  ally: { hp: 400, cast: 'donkey' },
  bystander: { hp: 30, cast: 'townsman' },
};
