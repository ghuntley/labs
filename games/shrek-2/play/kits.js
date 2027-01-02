// Movesets for heroes and the roster of foes. Pure data.

// A strike: move, dur (s), hit (fraction of dur), dmg, knock (m/s), arc (rad), reach (m), lift, down, hits.
const S = (move, dur, dmg, o = {}) => ({ move, dur, dmg, hit: 0.3, knock: 3, arc: 1.4, reach: 1.5, snd: 'punch', ...o });
const H = (move, dur, dmg, o = {}) => S(move, dur, dmg, { heavy: true, knock: 9, down: true, hit: 0.4, snd: 'punch_heavy', ...o });

export const KITS = {
  ogre: {
    label: 'Roar', act: 'Bonk', special: 'roar', grab: true, weight: 1.4,
    chain: [S('punch', 0.34, 15), S('hook', 0.36, 16, { arc: 1.8 }), S('slap', 0.36, 16), H('hammer', 0.6, 30, { arc: 1.8, reach: 1.8 })],
    rush: H('belly_bump', 0.55, 22, { dash: 9, knock: 12, snd: 'thud' }),
    air: H('slam', 0.6, 26, { ring: 3.2, hit: 0.55, snd: 'thud' }),
    counter: H('uppercut', 0.5, 34, { lift: 8 }),
  },
  fiona: {
    label: 'Flying kick', act: 'Kick', special: 'flying', weight: 1,
    chain: [S('kick', 0.3, 12, { snd: 'kick' }), S('punch', 0.26, 10), S('kick_high', 0.36, 14, { snd: 'kick' }), S('sweep', 0.4, 12, { arc: 2.4, snd: 'kick' }), H('kick_spin', 0.6, 26, { arc: 3.2, reach: 1.9, snd: 'kick_heavy' })],
    rush: H('flying_kick', 0.6, 22, { dash: 11, snd: 'kick_heavy' }),
    air: S('kick', 0.35, 14, { snd: 'kick', hang: true }),
    counter: H('kick_high', 0.45, 32, { lift: 8, snd: 'kick_heavy' }),
  },
  donkey: {
    label: 'Buck wild', act: 'Kick', special: 'buckwild', weight: 1,
    chain: [S('headbutt', 0.36, 14, { snd: 'bonk' }), S('bite', 0.32, 12, { snd: 'bonk' }), H('buck', 0.6, 28, { knock: 13, snd: 'kick_heavy', arc: 3.2 })],
    rush: H('charge', 0.6, 22, { dash: 12, knock: 12, snd: 'thud' }),
    air: H('stomp', 0.5, 20, { ring: 2.6, hit: 0.55, snd: 'thud' }),
    counter: H('buck', 0.5, 32, { lift: 7, snd: 'kick_heavy' }),
  },
  puss: {
    label: 'Big eyes', act: 'Slash', special: 'plead', weight: 0.6, weapon: 'rapier',
    chain: [S('slash', 0.24, 10, { snd: 'sword_stab', reach: 2.2 }), S('slash2', 0.24, 10, { snd: 'sword_stab', reach: 2.2 }), S('thrust', 0.28, 12, { snd: 'sword_stab', reach: 2.6, arc: 0.8 }),
      S('claw', 0.28, 11, { snd: 'claw', reach: 2 }), H('spin_slash', 0.55, 24, { arc: 3.2, reach: 2.6, snd: 'sword_clash' })],
    rush: H('pounce', 0.55, 20, { dash: 12, snd: 'claw' }),
    air: S('slash3', 0.32, 13, { snd: 'sword_stab', reach: 2.2, hang: true }),
    counter: H('counter', 0.5, 32, { lift: 6, snd: 'sword_clash' }),
  },
  hero: {
    label: 'Whirlwind', act: 'Hit', special: 'whirl', weight: 1,
    chain: [S('punch', 0.3, 13), S('punch2', 0.3, 13), S('kick', 0.36, 15, { snd: 'kick' }), H('uppercut', 0.55, 28, { lift: 7 })],
    rush: H('shove', 0.5, 20, { dash: 10, knock: 11 }),
    air: S('kick', 0.35, 14, { snd: 'kick' }),
    counter: H('headbutt', 0.5, 32, { snd: 'bonk' }),
  },
  sword: {
    label: 'Whirlwind', act: 'Slash', special: 'whirl', weight: 1,
    chain: [S('slash', 0.32, 14, { snd: 'sword_stab', reach: 1.9 }), S('slash2', 0.32, 14, { snd: 'sword_stab', reach: 1.9 }), S('thrust', 0.36, 15, { snd: 'sword_stab', reach: 2.3, arc: 0.8 }), H('spin_slash', 0.6, 28, { arc: 3.2, reach: 2.2, snd: 'sword_clash' })],
    rush: H('lunge', 0.55, 22, { dash: 11, snd: 'sword_clash' }),
    air: H('overhead', 0.5, 22, { ring: 2.4, hit: 0.55, snd: 'sword_clash' }),
    counter: H('counter', 0.5, 32, { snd: 'sword_clash' }),
  },
  giant: {
    label: 'Roar', act: 'Swat', special: 'roar', grab: true, weight: 3,
    chain: [H('sweep', 0.8, 40, { arc: 2.2, reach: 1.6, snd: 'thud', knock: 14 }), H('hammer', 0.8, 45, { reach: 1.6, snd: 'crumble', knock: 12 }), H('stomp', 0.9, 50, { ring: 3, snd: 'rumble', knock: 14, lift: 8 })],
    rush: H('stomp', 0.8, 40, { ring: 3, snd: 'rumble' }),
    air: H('slam', 0.8, 50, { ring: 3.5, hit: 0.55, snd: 'rumble' }),
    counter: H('sweep', 0.7, 50, { snd: 'thud' }),
  },
};
export const BLADES = /sword|rapier|axe|club|spear|halberd|pitchfork|broom|hammer/;

// Foe attacks. shape: arc (in front), line (thrust or charge), ring (around), zone (at the target), shot.
const A = (o) => ({ shape: 'arc', move: 'swing_weapon', wind: 0.6, dmg: 10, reach: 1.6, range: 2.2, arc: 1.1, ...o });
const ATK = {
  jab: A({ move: 'thrust', reach: 2 }),
  swing: A({}),
  swat: A({ move: 'punch', dmg: 8 }),
  torch: A({ move: 'swing_weapon', dmg: 10, fx: 'sparks' }),
  thrust: A({ shape: 'line', move: 'thrust', wind: 0.75, reach: 3.6, range: 3.8, width: 1, dmg: 12 }),
  double: A({ move: 'slash', dmg: 8, wind: 0.5, again: 1 }),
  slam: A({ shape: 'ring', move: 'overhead', wind: 1, r: 3.2, range: 3, dmg: 18, heavy: true, ahead: 1.2 }),
  charge: A({ shape: 'line', move: 'charge', wind: 0.9, reach: 9, range: 9, min: 3.5, width: 1.6, dmg: 16, heavy: true, dash: true }),
  hop: A({ shape: 'zone', move: 'leap', wind: 0.8, r: 1.6, range: 7, min: 2, dmg: 10, leap: true }),
  arrow: A({ shape: 'shot', move: 'crossbow_fire', aim: 'crossbow_aim', wind: 0.9, range: 26, dmg: 8, shot: 'arrow' }),
  hex: A({ shape: 'shot', move: 'cast', wind: 0.9, range: 22, dmg: 9, shot: 'bolt', color: '#8cff6a' }),
  pie: A({ shape: 'shot', move: 'throw', wind: 0.8, range: 16, dmg: 7, shot: 'pie', arc: 2 }),
  // bosses
  pounce: A({ shape: 'zone', move: 'pounce', wind: 0.65, r: 2.2, range: 12, min: 3, dmg: 14, leap: true }),
  flurry: A({ move: 'slash', wind: 0.45, dmg: 8, again: 2, reach: 2.4, range: 2.8 }),
  carve: A({ shape: 'ring', move: 'spin_slash', wind: 0.8, r: 3, range: 3, dmg: 14, heavy: true }),
  lunge: A({ shape: 'line', move: 'lunge', wind: 0.7, reach: 8, range: 9, min: 3, width: 1.4, dmg: 14, heavy: true, dash: true }),
  starbolt: A({ shape: 'shot', move: 'cast', wind: 0.7, range: 30, dmg: 10, shot: 'star', color: '#ff8ae0' }),
  fan: A({ shape: 'shot', move: 'cast', wind: 0.9, range: 30, dmg: 9, shot: 'star', color: '#c890ff', n: 5, spread: 0.22 }),
  rain: A({ shape: 'zone', move: 'cast', wind: 1.1, r: 2.2, range: 30, dmg: 14, heavy: true, n: 3, fx: 'magic_burst' }),
  nova: A({ shape: 'ring', move: 'spin_attack', wind: 1.1, r: 5, range: 5, dmg: 16, heavy: true, fx: 'magic_burst' }),
};
export const ATTACKS = ATK;

// ai: brawler | brute | shooter | swarm | hopper | boss
const F = (ref, hp, weapon, ai, atks, o = {}) => ({ ref, hp, weapon, ai, atks, speed: 1, ...o });
export const FOE = {
  villager: F('villager', 45, 'pitchfork', 'brawler', ['jab']),
  villager_torch: F('villager', 45, 'torch', 'brawler', ['torch']),
  guard: F('guard', 65, 'sword', 'brawler', ['swing'], { block: 0.25 }),
  guard_heavy: F('guard:visor', 150, 'axe', 'brute', ['slam', 'swing'], { speed: 0.75, armor: true }),
  guard_spear: F('guard', 65, 'halberd', 'brawler', ['thrust'], { keep: 3 }),
  crossbow: F('guard', 45, 'crossbow', 'shooter', ['arrow'], { keep: 10 }),
  captain: F('guard:captain', 300, 'sword', 'boss', ['double', 'lunge', 'carve'], { phases: [['double', 'lunge'], ['double', 'lunge', 'carve'], ['flurry', 'lunge', 'carve']], block: 0.3, name: 'Captain' }),
  elf: F('elf', 30, null, 'swarm', ['swat', 'hop'], { speed: 1.4 }),
  elf_crossbow: F('elf', 30, 'crossbow', 'shooter', ['arrow'], { keep: 9, speed: 1.2 }),
  henchman: F('henchman', 130, null, 'brute', ['charge', 'swat', 'slam'], { armor: true, speed: 0.9 }),
  pirate: F('pirate', 65, 'sword', 'brawler', ['double']),
  witch: F('witch', 55, 'wand', 'shooter', ['hex'], { keep: 8, blink: true }),
  furniture: F('servant', 50, null, 'hopper', ['hop', 'swat'], { speed: 1.1 }),
  puss_boss: F('puss', 380, 'rapier', 'boss', ['flurry', 'pounce'], { phases: [['flurry', 'pounce'], ['flurry', 'pounce', 'carve'], ['pounce', 'flurry', 'carve', 'pounce']], speed: 1.5, evade: 0.3 }),
  charming_boss: F('charming', 480, 'sword', 'boss', ['double', 'lunge'], { phases: [['double', 'lunge'], ['flurry', 'lunge', 'carve'], ['flurry', 'lunge', 'carve', 'slam']], block: 0.35, taunt: 'hair_flip' }),
  godmother_boss: F('godmother:red', 520, 'wand', 'boss', ['starbolt', 'rain'], { phases: [['starbolt', 'rain'], ['fan', 'rain', 'nova'], ['fan', 'rain', 'nova', 'starbolt']], keep: 8, blink: true, hover: 1.2, speed: 1.2 }),
  ally: F('guard', 300, 'sword', 'brawler', ['swing']),
  ally_donkey: F('donkey', 300, null, 'brawler', ['swat']),
  ally_puss: F('puss', 300, 'rapier', 'brawler', ['double'], { speed: 1.4 }),
  ally_fiona: F('fiona', 300, null, 'brawler', ['double']),
  ally_shrek: F('shrek', 300, null, 'brawler', ['swat']),
  bystander: F('townsman', 30, null, 'none', []),
  chaser: F('guard', 999, 'sword', 'brawler', ['swing']),
};
// Allies borrowed from the cast fight in character.
export const ALLY_STYLE = { shrek: { atk: 'swat', move: 'hammer', dmg: 14 }, fiona: { atk: 'swat', move: 'kick_high', dmg: 12 }, donkey: { atk: 'swat', move: 'buck', dmg: 10 }, puss: { atk: 'double', move: 'slash', dmg: 8, weapon: 'rapier' } };
