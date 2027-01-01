// Heroes, abilities, talents, items and units.
import { R } from './rules.js';

export const TEAMS = [
  { key: 'ivory', name: 'Ivory Court', short: 'Ivory' },
  { key: 'onyx', name: 'Onyx Court', short: 'Onyx' },
];

// aim: 'dir' fires along a direction, 'point' lands on a spot, 'self' needs no aim,
// 'axis' snaps to the piece's own lines.
// Values given as [base, perRank].
// Cooldowns are authored for a long match and scaled to blitz pace here.
const ab = (id, name, aim, o) => {
  const a = { id, name, aim, range: 0, radius: 0, cd: [8, 0], mana: [50, 5], dmg: [0, 0], ...o };
  const k = a.cd[0] >= 40 ? R.ultCdMult : R.cdMult;
  a.cd = a.cd.map(c => Math.round(c * k * 10) / 10);
  return a;
};
export const val = (v, rank) => (Array.isArray(v) ? v[0] + v[1] * (Math.max(1, rank) - 1) : v);

export const HEROES = [
  {
    key: 'knight', name: 'Knight', title: 'Vesper, the Forkmaster', role: 'Assassin', move: 'knight', color: '#ff9d2e',
    blurb: 'Leaps over walls and armies. Lands between two foes to fork them both.',
    hp: 830, hpL: 112, mana: 300, manaL: 32, regen: 2.4, mregen: 2.4, atk: 73, atkL: 8, armor: 5, armorL: 0.5,
    range: 1.15, bat: 1.0, speed: 3.55, melee: true, diff: 2,
    stats: [3, 1, 3, 1],
    passive: { name: 'Ambush', text: 'After each leap your next attack within 3s strikes for 60% more.' },
    gambit: { name: 'Knight’s Leap', text: 'Leap in an L, or a double L, over walls and pieces and crash down. Catch two heroes at once to Fork and stun them.', dmg: [70, 16], charges: 3 },
    abilities: [
      ab('joust', 'Joust', 'dir', { range: 4.2, width: 0.8, cd: [6, -0.5], mana: [45, 5], dmg: [110, 60], text: 'Thrust a spectral lance through every foe in a line.' }),
      ab('fork', 'Royal Fork', 'self', { radius: 3.6, cd: [10, -0.7], mana: [60, 5], dmg: [80, 45], text: 'Hurl blades at the two nearest foes, heroes first. If both land, each takes 40% more and is slowed.' }),
      ab('outpost', 'Outpost', 'self', { cd: [14, -1], mana: [50, 5], dmg: [110, 60], dur: 4, text: 'Gain a shield and 25% speed for 4s. Both are 50% stronger on the enemy half of the board.' }),
      ab('nightrider', 'Nightrider', 'point', { range: 6.5, radius: 3.5, cd: [60, -12], mana: [120, 30], dmg: [120, 80], text: 'Vanish into a storm of five leaps among nearby foes, untargetable, then crash down and stun.' }),
    ],
    talents: [
      [{ id: 'k1', name: 'Sharpened Lance', text: 'Joust deals 30% more damage.' }, { id: 'k2', name: 'Long Fork', text: 'Royal Fork strikes a third foe.' }],
      [{ id: 'k3', name: 'Saddle Up', text: '+1 leap charge and 25% faster recharge.' }, { id: 'k4', name: 'Smothered Mate', text: 'Nightrider leaps three more times.' }],
    ],
    build: [0, 1, 0, 2, 0, 1, 0, 1, 1, 2, 2, 2], lane: 1,
    items: ['boots', 'blade', 'fang', 'sabre', 'aegisplate', 'vorpal'],
  },
  {
    key: 'bishop', name: 'Bishop', title: 'Aurel of the Long Diagonal', role: 'Mystic', move: 'bishop', color: '#3cc4ff',
    blurb: 'A long-range mystic who skewers lines, pins runners and mends allies.',
    hp: 560, hpL: 80, mana: 380, manaL: 45, regen: 1.6, mregen: 3.2, atk: 46, atkL: 4, armor: 1.5, armorL: 0.35,
    range: 4.6, bat: 1.25, speed: 3.3, melee: false, diff: 2,
    stats: [2, 1, 2, 3],
    passive: { name: 'Fianchetto', text: 'Your spells deal up to 30% more damage the farther away they land.' },
    gambit: { name: 'Diagonal Glide', text: 'Glide up to 5 squares along a diagonal, searing foes you pass and leaving a trail of light.', dmg: [60, 14], charges: 2 },
    abilities: [
      ab('skewer', 'Skewer', 'dir', { range: 7.5, width: 0.7, cd: [6, -0.4], mana: [55, 6], dmg: [80, 48], text: 'Fire a piercing beam. The last foe it passes through takes 50% more.' }),
      ab('pin', 'Absolute Pin', 'point', { range: 6.5, radius: 1.7, delay: 0.55, cd: [12, -1], mana: [70, 6], dmg: [60, 40], dur: [1.3, 0.2], text: 'After a moment, pin every foe in the area in place.' }),
      ab('blessing', 'Benediction', 'self', { radius: 6, cd: [12, -0.8], mana: [70, 8], dmg: [100, 60], text: 'Heal yourself and the most wounded ally nearby, and quicken you both.' }),
      ab('greekgift', 'Greek Gift', 'point', { range: 8, radius: 5, width: 1.1, delay: 0.9, cd: [60, -12], mana: [130, 30], dmg: [260, 170], text: 'Call down a vast X of holy fire along both diagonals. Survivors burn and are slowed.' }),
    ],
    talents: [
      [{ id: 'b1', name: 'Twin Bishops', text: 'Skewer fires a second, parallel beam.' }, { id: 'b2', name: 'Devotion', text: 'Benediction heals 40% more.' }],
      [{ id: 'b3', name: 'Zealotry', text: 'Absolute Pin is 40% wider.' }, { id: 'b4', name: 'Cathedral', text: 'Greek Gift also burns along the rank and file.' }],
    ],
    build: [0, 1, 0, 2, 0, 1, 0, 2, 1, 1, 2, 2], lane: 0,
    items: ['tome', 'boots', 'chalice', 'scepter', 'hourglass', 'orrery'],
  },
  {
    key: 'rook', name: 'Rook', title: 'Torvald the Castellan', role: 'Vanguard', move: 'rook', color: '#ff5a36',
    blurb: 'A walking fortress. Rams down open files and castles in to save allies.',
    hp: 760, hpL: 106, mana: 280, manaL: 28, regen: 3, mregen: 2.2, atk: 54, atkL: 5.5, armor: 5, armorL: 0.7,
    range: 1.25, bat: 1.3, speed: 3.25, melee: true, diff: 1,
    stats: [2, 3, 2, 3],
    passive: { name: 'Bulwark', text: 'Take 12% less damage from every source.' },
    gambit: { name: 'Battering Ram', text: 'Charge up to 5 squares along a rank or file. The first hero struck is carried along and stunned.', dmg: [70, 16], charges: 2 },
    abilities: [
      ab('quake', 'Tremor', 'self', { radius: 2.6, cd: [8, -0.6], mana: [50, 5], dmg: [80, 50], text: 'Slam the ground, damaging and slowing every foe around you.' }),
      ab('castle', 'Castling', 'point', { range: 7, radius: 2.5, cd: [15, -1], mana: [60, 5], dmg: [120, 70], text: 'Rush to an ally near the target and shield you both. With no ally there, fortify yourself for 50% more.' }),
      ab('openfile', 'Open File', 'self', { radius: 6, width: 0.9, delay: 0.35, cd: [10, -0.7], mana: [60, 6], dmg: [90, 55], text: 'Send shockwaves down your rank and file in all four directions, stunning briefly.' }),
      ab('seventh', 'Seventh Rank', 'point', { range: 6, radius: 3.4, delay: 0.8, cd: [65, -12], mana: [120, 30], dmg: [240, 160], text: 'Drop a colossal rook on the target area, stunning foes for 1.6s. Allied pawns nearby are empowered.' }),
    ],
    talents: [
      [{ id: 'r1', name: 'Aftershock', text: 'Tremor is 35% wider and slows harder.' }, { id: 'r2', name: 'Iron Gates', text: 'Castling shields are 50% stronger.' }],
      [{ id: 'r3', name: 'Doubled Rooks', text: 'Open File strikes twice.' }, { id: 'r4', name: 'Siegebreaker', text: 'Deal 60% more damage to towers and kings.' }],
    ],
    build: [0, 2, 0, 1, 0, 2, 0, 2, 2, 1, 1, 1], lane: 2,
    items: ['mail', 'boots', 'heart', 'thorns', 'aegisplate', 'colossus'],
  },
  {
    key: 'queen', name: 'Queen', title: 'Seraphine, Eightfold Crown', role: 'Carry', move: 'queen', color: '#c060ff',
    blurb: 'Moves in every direction. Fragile early, unstoppable once crowned in gold.',
    hp: 560, hpL: 80, mana: 320, manaL: 36, regen: 1.7, mregen: 2.6, atk: 52, atkL: 6.5, armor: 2, armorL: 0.4,
    range: 4.3, bat: 1.1, speed: 3.35, melee: false, diff: 2,
    stats: [3, 1, 3, 1],
    passive: { name: 'Majesty', text: 'Every fourth attack looses a crown bolt that splashes nearby foes.' },
    gambit: { name: 'Sovereign Step', text: 'Sweep up to 4 squares in any of the eight directions, cutting through foes.', dmg: [55, 13], charges: 2 },
    abilities: [
      ab('lance', 'Crown Lance', 'dir', { range: 7.5, width: 0.7, cd: [5, -0.4], mana: [40, 5], dmg: [70, 42], text: 'Loose a lance of light that bursts on the first hero it meets.' }),
      ab('dominion', 'Dominion', 'point', { range: 6.5, radius: 2.4, cd: [12, -1], mana: [65, 6], dmg: [32, 18], dur: 3.5, text: 'Claim an area for 3.5s. Foes inside are slowed and take damage every half second.' }),
      ab('decree', 'Royal Decree', 'self', { cd: [14, -1], mana: [50, 5], dmg: [0.45, 0.12], dur: 5, text: 'Gain a surge of attack speed for 5s.' }),
      ab('star', 'Eightfold Star', 'self', { radius: 8, width: 0.85, delay: 0.5, cd: [55, -10], mana: [120, 30], dmg: [250, 160], text: 'Unleash beams along all eight ranks, files and diagonals at once.' }),
    ],
    talents: [
      [{ id: 'q1', name: 'Piercing Crown', text: 'Crown Lance pierces every foe.' }, { id: 'q2', name: 'Wide Realm', text: 'Dominion is 35% larger.' }],
      [{ id: 'q3', name: 'Eternal Reign', text: 'Royal Decree lasts 3s longer.' }, { id: 'q4', name: 'Supernova', text: 'Eightfold Star fires a second volley.' }],
    ],
    build: [0, 2, 0, 1, 0, 2, 0, 2, 2, 1, 1, 1], lane: 0,
    items: ['blade', 'boots', 'gloves', 'sabre', 'vorpal', 'regalia'],
  },
  {
    key: 'pawn', name: 'Pawn', title: 'Pip, Who Would Be Queen', role: 'Brawler', move: 'pawn', color: '#5fe060',
    blurb: 'Small, stubborn and never alone. Grows bolder with every rank advanced.',
    hp: 780, hpL: 108, mana: 300, manaL: 30, regen: 2.6, mregen: 2.4, atk: 60, atkL: 7, armor: 4.5, armorL: 0.55,
    range: 1.15, bat: 1.1, speed: 3.4, melee: true, diff: 1,
    stats: [2, 2, 2, 2],
    passive: { name: 'Passed Pawn', text: 'Deal up to 25% more damage the deeper you push into enemy ground.' },
    gambit: { name: 'Advance', text: 'March up to three squares straight, or strike up to two diagonally. Diagonal captures refund the charge.', dmg: [75, 17], charges: 3 },
    abilities: [
      ab('passant', 'En Passant', 'dir', { range: 4.5, width: 0.9, cd: [8, -0.6], mana: [45, 5], dmg: [85, 50], text: 'Slip past the first foe in your path and strike from behind, slowing them.' }),
      ab('chain', 'Pawn Chain', 'self', { cd: [16, -1], mana: [70, 8], dmg: [22, 9], dur: 14, text: 'Summon two loyal pawns to fight beside you for 14s.' }),
      ab('sacrifice', 'Desperado', 'self', { radius: 2.4, cd: [11, -0.8], mana: [30, 4], dmg: [90, 55], text: 'Offer 8% of your health to blast nearby foes. Heal for every foe hit.' }),
      ab('promote', 'Promotion', 'self', { radius: 3, cd: [60, -10], mana: [100, 20], dmg: [150, 100], dur: 12, text: 'Ascend! For 12s you tower over the board with queen movement, bonus health and crushing blows.' }),
    ],
    talents: [
      [{ id: 'p1', name: 'Phalanx', text: 'Pawn Chain summons a third pawn.' }, { id: 'p2', name: 'Poisoned Pawn', text: 'Desperado heals twice as much.' }],
      [{ id: 'p3', name: 'Zugzwang', text: 'En Passant stuns for 1s.' }, { id: 'p4', name: 'Coronation', text: 'Promotion lasts 6s longer.' }],
    ],
    build: [1, 0, 0, 2, 1, 0, 0, 1, 1, 2, 2, 2], lane: 2,
    items: ['mail', 'boots', 'fang', 'heart', 'sabre', 'colossus'],
  },
];
export const HERO_INDEX = Object.fromEntries(HEROES.map((h, i) => [h.key, i]));

// Items. `fx` holds passive stats; `active` adds a usable power.
export const ITEMS = [
  { id: 'salve', name: 'Healing Draught', cost: 90, tier: 0, consumable: true, text: 'Restores 320 health over 6s.', active: { cd: 1, name: 'Drink' } },
  { id: 'boots', name: 'Blitz Boots', cost: 450, tier: 1, fx: { speed: 0.14 }, text: '+14% move speed.' },
  { id: 'blade', name: 'Squire’s Blade', cost: 500, tier: 1, fx: { atk: 18 }, text: '+18 attack.' },
  { id: 'mail', name: 'Chain Hauberk', cost: 500, tier: 1, fx: { armor: 5, hp: 120 }, text: '+5 armour, +120 health.' },
  { id: 'tome', name: 'Opening Tome', cost: 500, tier: 1, fx: { power: 0.12, mregen: 2.5 }, text: '+12% spell power, +2.5 mana regen.' },
  { id: 'gloves', name: 'Quickhand Gloves', cost: 650, tier: 1, fx: { as: 0.3 }, text: '+30% attack speed.' },
  { id: 'fang', name: 'Leech Fang', cost: 900, tier: 2, fx: { atk: 14, steal: 0.16 }, text: '+14 attack, 16% lifesteal.' },
  { id: 'heart', name: 'Heartwood Core', cost: 1100, tier: 2, fx: { hp: 380, regen: 6 }, text: '+380 health, +6 regen.' },
  { id: 'chalice', name: 'Chalice of Plenty', cost: 1000, tier: 2, fx: { mana: 200, mregen: 4, power: 0.1 }, text: '+200 mana, +4 mana regen, +10% spell power. Use: restore 250 health and mana to nearby allies.', active: { cd: 25, name: 'Toast' } },
  { id: 'thorns', name: 'Thornmail', cost: 1200, tier: 2, fx: { armor: 8, thorns: 0.25 }, text: '+8 armour. Reflects 25% of attack damage.' },
  { id: 'hourglass', name: 'Chess Clock', cost: 1300, tier: 2, fx: { cdr: 0.2, gambit: 0.25, mana: 150, time: 0.5 }, text: '20% shorter cooldowns, 25% faster gambit recharge, +150 mana. Your moves and captures earn 50% more clock time.' },
  { id: 'cloak', name: 'Zwischenzug Cloak', cost: 1300, tier: 2, fx: { speed: 0.08, atk: 15 }, text: '+15 attack, +8% speed. Use: vanish for 3s and move 30% faster.', active: { cd: 20, name: 'Vanish' } },
  { id: 'sabre', name: 'Duelist’s Sabre', cost: 1700, tier: 3, fx: { atk: 40, crit: 0.25 }, text: '+40 attack. 25% chance to crit for 180%.' },
  { id: 'scepter', name: 'Sceptre of Zugzwang', cost: 1700, tier: 3, fx: { power: 0.25, mana: 200 }, text: '+25% spell power, +200 mana. Spells slow foes by 20%.', slow: true },
  { id: 'aegisplate', name: 'Stalemate Aegis', cost: 1800, tier: 3, fx: { hp: 300, armor: 6 }, text: '+300 health, +6 armour. Use: become immune to stuns and slows and take 40% less damage for 4s.', active: { cd: 30, name: 'Stalemate' } },
  { id: 'vorpal', name: 'Vorpal Edge', cost: 2600, tier: 3, fx: { atk: 65, as: 0.25, cleave: 0.4 }, text: '+65 attack, +25% attack speed. Attacks cleave for 40%.' },
  { id: 'orrery', name: 'Grandmaster’s Orrery', cost: 2600, tier: 3, fx: { power: 0.45, cdr: 0.15, mregen: 6 }, text: '+45% spell power, 15% shorter cooldowns, +6 mana regen.' },
  { id: 'colossus', name: 'Colossus Crown', cost: 2600, tier: 3, fx: { hp: 800, regen: 14, armor: 6 }, text: '+800 health, +14 regen, +6 armour.' },
  { id: 'regalia', name: 'Regalia of Ruin', cost: 2800, tier: 3, fx: { atk: 55, power: 0.25, steal: 0.15, crit: 0.15 }, text: '+55 attack, +25% spell power, 15% lifesteal, 15% crit.' },
];
export const ITEM = Object.fromEntries(ITEMS.map((it, i) => [it.id, Object.assign(it, { i, fx: it.fx || {} })]));

// Non-hero units. Index is the wire type.
export const UNITS = [
  { key: 'footman', name: 'Footman', hp: 330, atk: 20, bat: 1.1, range: 0.9, speed: 2.5, armor: 2, gold: 30, xp: 40, r: 0.3 },
  { key: 'archer', name: 'Lancer', hp: 210, atk: 24, bat: 1.3, range: 3.8, speed: 2.5, armor: 0, gold: 36, xp: 48, r: 0.28, shot: 12 },
  { key: 'siege', name: 'Siege Engine', hp: 620, atk: 38, bat: 2.4, range: 4.6, speed: 2.3, armor: 4, gold: 70, xp: 80, r: 0.45, shot: 9, siege: 2.2 },
  { key: 'squire', name: 'Loyal Pawn', hp: 260, atk: 20, bat: 1.0, range: 0.9, speed: 3.6, armor: 2, gold: 10, xp: 10, r: 0.26 },
  { key: 'imp', name: 'Bramble Imp', hp: 380, atk: 22, bat: 1.3, range: 1.0, speed: 3, armor: 1, gold: 45, xp: 60, r: 0.35 },
  { key: 'golem', name: 'Marble Golem', hp: 900, atk: 42, bat: 1.6, range: 1.2, speed: 2.6, armor: 4, gold: 95, xp: 120, r: 0.5 },
  { key: 'wisp', name: 'Gilded Wisp', hp: 300, atk: 26, bat: 1.4, range: 3.5, speed: 3, armor: 0, gold: 50, xp: 65, r: 0.3, shot: 10 },
  { key: 'boss', name: 'The Automaton', hp: 4200, atk: 100, bat: 1.5, range: 2.2, speed: 2.6, armor: 8, gold: 200, xp: 400, r: 1.1 },
  { key: 'tower', name: 'Tower', hp: 1300, atk: 95, bat: 1.0, range: 5.2, speed: 0, armor: 8, gold: 0, xp: 0, r: 0.75, shot: 13 },
  { key: 'king', name: 'King', hp: 3600, atk: 100, bat: 1.1, range: 5, speed: 0, armor: 8, gold: 0, xp: 0, r: 0.6, shot: 13 },
];
export const U = Object.fromEntries(UNITS.map((u, i) => [u.key, i]));

export const RUNES = [
  { key: 'haste', name: 'Haste Rune', text: '+40% speed', color: '#ff5a5a' },
  { key: 'fury', name: 'Fury Rune', text: '+50% damage', color: '#5aa8ff' },
  { key: 'renew', name: 'Renewal Rune', text: 'Rapid regeneration', color: '#6dffa0' },
  { key: 'bounty', name: 'Bounty Rune', text: 'Gold for your court', color: '#ffd34d' },
  { key: 'tempo', name: 'Tempo Rune', text: 'Triple clock time', color: '#d08cff' },
];

export const BOT_NAMES = ['Caissa', 'Morrow', 'Tamsin', 'Odile', 'Fenwick', 'Lucan', 'Briar', 'Corvo', 'Ysolde', 'Hale', 'Mirela', 'Quill', 'Sorrel', 'Varga', 'Wystan', 'Elowen', 'Bramble'];
export const PINGS = ['Attack here', 'Group up', 'Fall back', 'On my way'];
