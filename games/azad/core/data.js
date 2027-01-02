// The pieces, ground, elements and cards of Azad. The novel names most of these;
// every number and exact rule here is invented for this game.

// ---------------------------------------------------------------- ground
export const PLAIN = 0, FOREST = 1, MARSH = 2, WATER = 3, ASH = 4, WALL = 5, GRID = 6, BLOOM = 7, FIRE = 8;
export const TERRAIN = [
  { id: 'plain', name: 'Plain', cost: 1, cover: 0, worth: 1, text: 'Open ground.' },
  { id: 'forest', name: 'Forest', cost: 2, cover: 1, worth: 1, text: 'Costs 2 to enter. +1 defence. Hides ghost-pieces.' },
  { id: 'marsh', name: 'Marsh', cost: 3, cover: -1, worth: 1, text: 'Costs 3 to enter. −1 defence.' },
  { id: 'water', name: 'Water', cost: 99, cover: 0, worth: 0, text: 'Only fliers and swimmers cross.' },
  { id: 'ash', name: 'Ash', cost: 1, cover: 0, worth: 0, text: 'Scorched ground. Worth nothing and cannot be held.' },
  { id: 'wall', name: 'Rampart', cost: 2, cover: 2, worth: 1, text: 'Costs 2 to enter. +2 defence.' },
  { id: 'grid', name: 'Grid-way', cost: 1, cover: 0, worth: 1, text: 'Machines move 1 further from a grid-way.' },
  { id: 'bloom', name: 'Bloom', cost: 1, cover: 0, worth: 2, text: 'Living ground, worth double. Biotechs heal here.' },
  { id: 'fire', name: 'Burning', cost: 2, cover: -1, worth: 0, text: 'Burns any piece that ends a round here. Becomes ash.' },
];

// ---------------------------------------------------------------- elements
export const BLADE = 0, CLOTH = 1, EARTH = 2, WATER_E = 3, FIRE_E = 4, AIR = 5, LIFE = 6;
export const ELEMENTS = [
  { id: 'blade', name: 'Blade', color: '#c9d3e0' },
  { id: 'cloth', name: 'Cloth', color: '#d9a441' },
  { id: 'earth', name: 'Earth', color: '#a8744a' },
  { id: 'water', name: 'Water', color: '#3f8fe0' },
  { id: 'fire', name: 'Fire', color: '#ef5a2a' },
  { id: 'air', name: 'Air', color: '#a9e4dc' },
  { id: 'life', name: 'Life', color: '#6fcf5a' },
];
// [winner, loser, saying]. The first five are the novel's; the rest are invented.
export const BEATS = [
  [BLADE, CLOTH, 'Blade cuts cloth'], [CLOTH, EARTH, 'Cloth wraps stone'], [EARTH, WATER_E, 'Stone dams water'],
  [WATER_E, FIRE_E, 'Water quenches fire'], [FIRE_E, BLADE, 'Fire melts blade'],
  [AIR, FIRE_E, 'Air scatters fire'], [AIR, WATER_E, 'Air dries water'], [CLOTH, AIR, 'Cloth catches air'], [EARTH, AIR, 'Earth walls out air'],
  [LIFE, EARTH, 'Life splits earth'], [LIFE, AIR, 'Life breathes air'], [FIRE_E, LIFE, 'Fire consumes life'], [BLADE, LIFE, 'Blade reaps life'],
];
export const EDGE = new Int8Array(49);
for (const [a, b] of BEATS) { EDGE[a * 7 + b] = 1; EDGE[b * 7 + a] = -1; }
export const edge = (a, b) => (a < 0 || b < 0 ? 0 : EDGE[a * 7 + b]);

// ---------------------------------------------------------------- pieces
// mv move, atk, def, mor (potential morale), val points.
// curve: strength in the early, middle and late thirds of a board.
// harm: skill harmonics, strength by terrain.
// claim: 0 own cell, 1 neighbouring free cells too, 2 takes enemy cells around it.
const P = (id, name, o) => ({ id, name, mv: 2, atk: 2, def: 2, mor: 5, val: 100, curve: [0, 0, 0], harm: {}, claim: 1, el: EARTH, ...o });
export const KINDS = [
  P('troop', 'Troop', { mv: 3, atk: 2, def: 2, mor: 6, val: 100, claim: 2, el: EARTH, harm: { [WALL]: 1 },
    text: 'Holds ground. Claims every free or unguarded cell around it. Three troops side by side can merge into a Composite.' }),
  P('lancer', 'Light-attacker', { mv: 4, atk: 3, def: 1, mor: 5, val: 150, curve: [1, 0, -1], el: BLADE, harm: { [PLAIN]: 1, [GRID]: 1, [FOREST]: -1, [MARSH]: -1 }, charge: 1,
    text: 'Momentum: +1 attack for every two cells moved this turn, up to +2. Strong early, fades late.' }),
  P('breaker', 'Attack-piece', { mv: 3, atk: 4, def: 3, mor: 8, val: 300, curve: [-1, 0, 1], el: FIRE_E, harm: { [WALL]: 1, [ASH]: 1 }, siege: 1,
    text: 'Heavy striker. Ignores cover. Weak early, strongest late.' }),
  P('snare', 'Trip-piece', { mv: 3, atk: 2, def: 3, mor: 6, val: 150, el: CLOTH, harm: { [FOREST]: 1, [MARSH]: 1 }, snare: 1,
    text: 'Ties up enemies beside it: they stop on entering its reach and strike at −1. +2 against light-attackers and fliers.' }),
  P('watcher', 'Observer', { mv: 4, atk: 1, def: 1, mor: 5, val: 150, el: AIR, harm: {}, sight: 3, claim: 0,
    text: 'Reveals traps, ghosts and disguises within 3 (further from high ground). Friends attacking within 2 gain +1. Can disguise itself as a Troop.' }),
  P('ghost', 'Ghost-piece', { mv: 4, atk: 3, def: 1, mor: 5, val: 200, el: WATER_E, harm: { [FOREST]: 1 }, ghost: 1, claim: 0,
    text: 'Unseen in forest. +2 attack when striking from hiding.' }),
  P('source', 'Power-source', { mv: 2, atk: 0, def: 3, mor: 7, val: 200, el: EARTH, source: 1, claim: 2, harm: { [GRID]: 1 },
    text: 'Restores 1 morale each round to friends within 2. A crux-point within 2 pays half again. Cannot attack.' }),
  P('host', 'Composite', { mv: 3, atk: 4, def: 4, mor: 13, val: 300, el: WATER_E, host: 1, claim: 2,
    text: 'Three troops in one body. Can fragment back into troops.' }),
  P('premise', 'Premise', { mv: 2, atk: 1, def: 3, mor: 9, val: 500, el: CLOTH, premise: 1, claim: 1,
    text: 'Your first principle. Earns points every round and draws a card every third round. Lose it and your pieces lose heart.' }),
  // biotechs
  P('seed', 'Biotech seed', { bio: 1, mv: 3, atk: 1, def: 2, mor: 6, val: 150, el: LIFE, claim: 1,
    text: 'An unread living piece. It blooms after two rounds into a form set by its hidden strain and the ground it stands on.' }),
  P('fodder', 'Fodder', { bio: 1, mv: 3, atk: 2, def: 1, mor: 4, val: 50, el: LIFE, life: 6, claim: 2, spawn: 1,
    text: 'Short-lived and cheap. Claims ground like a Troop and buds a copy every third round.' }),
  P('leviathan', 'Leviathan', { bio: 1, mv: 3, atk: 5, def: 4, mor: 11, val: 400, curve: [0, 1, 1], el: WATER_E, swim: 1, harm: { [WATER]: 1, [MARSH]: 1 },
    text: 'A living battleship. Swims, and thrives in water and marsh.' }),
  P('prowler', 'Prowler', { bio: 1, mv: 5, atk: 4, def: 2, mor: 7, val: 300, el: LIFE, ghost: 1, harm: { [FOREST]: 1, [BLOOM]: 1 }, life: 9,
    text: 'Fast hunter, unseen in forest. +2 from hiding.' }),
  P('kite', 'Kite', { bio: 1, mv: 5, atk: 3, def: 2, mor: 6, val: 250, el: AIR, fly: 1, life: 8, charge: 1,
    text: 'Flies over any ground and any piece. Gains momentum like a light-attacker.' }),
  P('oracle', 'Oracle', { bio: 1, mv: 2, atk: 1, def: 3, mor: 7, val: 300, el: LIFE, premise: 1, claim: 2,
    text: 'A living premise. Earns points and draws cards.' }),
  P('seer', 'Seer', { bio: 1, mv: 4, atk: 2, def: 2, mor: 6, val: 250, el: AIR, sight: 4,
    text: 'A far-seeing observer. Reveals within 4 and lends +1 to friends attacking within 2.' }),
  P('bastion', 'Bastion', { bio: 1, mv: 2, atk: 2, def: 5, mor: 10, val: 300, el: EARTH, snare: 1, source: 1, claim: 2,
    text: 'A rooted guardian. Ties up enemies beside it and restores friends within 2.' }),
];
export const K = Object.fromEntries(KINDS.map((k, i) => [k.id, i]));

// Hidden strains of biotech. Each sense splits the four strains a different way.
export const STRAINS = [
  { id: 'thorn', name: 'Thorn', hue: 0, heft: 0, scent: 0 },
  { id: 'tide', name: 'Tide', hue: 1, heft: 0, scent: 1 },
  { id: 'gale', name: 'Gale', hue: 0, heft: 1, scent: 1 },
  { id: 'sage', name: 'Sage', hue: 1, heft: 1, scent: 0 },
];
export const SENSES = [
  { id: 'hue', name: 'Colour', v: ['amber', 'violet'] },
  { id: 'heft', name: 'Heft', v: ['dense', 'light'] },
  { id: 'scent', name: 'Scent', v: ['resinous', 'sweet'] },
];
// Where a seed blooms: 'high' (level 1+), 'wild' (forest, marsh, water, bloom), 'home' (own half, low open ground), 'far' (elsewhere).
export const GROUNDS = { high: 'High ground', wild: 'Forest or wet ground', home: 'Open ground, your half', far: 'Open ground, far half' };
export const BLOOMS = [
  { high: 'fodder', wild: 'prowler', home: 'bastion', far: 'fodder' },
  { high: 'fodder', wild: 'leviathan', home: 'fodder', far: 'leviathan' },
  { high: 'kite', wild: 'fodder', home: 'fodder', far: 'kite' },
  { high: 'seer', wild: 'seer', home: 'oracle', far: 'fodder' },
];

// ---------------------------------------------------------------- cards
// trap: deposited face down with the Adjudicator. open: played at once. el: element card.
export const CARDS = [
  { id: 'ruin', name: 'Ruin', kind: 'trap', suit: 0, n: 1, text: 'Deals 5 damage to the enemy that springs it.' },
  { id: 'dismay', name: 'Dismay', kind: 'trap', suit: 1, n: 2, text: 'Every enemy within 1 loses 2 morale.' },
  { id: 'blind', name: 'Blind', kind: 'trap', suit: 2, n: 2, text: 'Enemies within 1 are thrown to random cells nearby and lose their next action.' },
  { id: 'sap', name: 'Sap', kind: 'trap', suit: 3, n: 2, text: 'Enemies within 1 fight at −2 for two rounds.' },
  { id: 'turn', name: 'Turncoat', kind: 'trap', suit: 1, n: 1, text: 'The enemy that springs it joins you, unless it is a premise or worth over 300.' },
  { id: 'rally', name: 'Rally', kind: 'open', suit: 1, n: 2, at: 'own', text: 'Your pieces within 1 of the target regain 3 morale.' },
  { id: 'march', name: 'Forced march', kind: 'open', suit: 0, n: 2, at: 'none', text: 'Gain one extra order this turn.' },
  { id: 'muster', name: 'Muster', kind: 'open', suit: 3, n: 2, at: 'home', text: 'Raise a fresh Troop on a free cell you hold.' },
  { id: 'survey', name: 'Survey', kind: 'open', suit: 2, n: 1, at: 'any', text: 'Expose every trap, ghost and disguise within 3.' },
  { id: 'feint', name: 'Feint', kind: 'open', suit: 2, n: 2, at: 'own', text: 'One of your pieces may act again this turn and strikes at +1.' },
  { id: 'scorch', name: 'Scorch', kind: 'open', suit: 0, n: 1, at: 'any', text: 'Burn the target and its neighbours to ash. Pieces there lose 1 morale.' },
  { id: 'bulwark', name: 'Bulwark', kind: 'open', suit: 3, n: 1, at: 'home', text: 'Raise a rampart on the target and up to two neighbours you hold.' },
  // element cards
  { id: 'e-fire', name: 'Fire', kind: 'el', el: FIRE_E, n: 3, at: 'any', text: 'Sets the area alight: 2 damage to pieces there, forest burns. On water it makes steam and blinds. On Life it reaps.' },
  { id: 'e-water', name: 'Water', kind: 'el', el: WATER_E, n: 3, at: 'any', text: 'Floods low ground and quenches fire. On Earth it makes marsh. Washes 1 morale from enemies.' },
  { id: 'e-earth', name: 'Earth', kind: 'el', el: EARTH, n: 2, at: 'any', text: 'Raises the ground one level. On water it makes marsh; on marsh, firm plain.' },
  { id: 'e-air', name: 'Air', kind: 'el', el: AIR, n: 2, at: 'any', text: 'A gale drives enemies within 1 outward and fans any fire onward.' },
  { id: 'e-life', name: 'Life', kind: 'el', el: LIFE, n: 2, at: 'any', text: 'The ghost element. Ground blooms, friends heal 3, seeds ripen, and a shaken enemy may turn to you.' },
];
export const C = Object.fromEntries(CARDS.map((c, i) => [c.id, i]));
export const SUITS = ['Force', 'Will', 'Guile', 'Order'];

// ---------------------------------------------------------------- boards
export const BOARDS = [
  { id: 'origin', name: 'Board of Origin', short: 'Origin', dice: 1, def: 0, crux: 40, land: 6, deploy: 2,
    text: 'The board of beginnings. Open country, reserves still to deploy, and ground for the taking. Clashes are settled by die-matching.' },
  { id: 'form', name: 'Board of Form', short: 'Form', dice: 1, def: 1, crux: 50, land: 6, deploy: 1,
    text: 'The board of structure. Ramparts and enclaves, +1 to every defender, and slow attrition. Clashes are settled by die-matching.' },
  { id: 'becoming', name: 'Board of Becoming', short: 'Becoming', dice: 0, def: 0, crux: 50, land: 6, deploy: 1,
    text: 'The board of change. Elements replace the dice, element cards reshape the land, and linked pieces lend each other strength.' },
];

// ---------------------------------------------------------------- premises (doctrines)
export const PREMISES = [
  { id: 'dominion', name: 'Dominion', creed: 'Strength is the only proof of worth.', text: '+1 attack. Razing pays half again and restores 1 morale to the victor. Your pieces never accept surrender.', atk: 1, raze: 1.5, noSpare: 1 },
  { id: 'concord', name: 'Concord', creed: 'Minds joined freely outlast any throne.', text: 'One extra point of support when attacking or defending beside friends. You may accept two surrenders a turn.', link: 1, mercy: 1 },
  { id: 'order', name: 'Order', creed: 'Each thing in its place, and the whole endures.', text: '+1 defence on ground you hold. Crux-points pay a quarter more.', hold: 1, crux: 1.25 },
  { id: 'flux', name: 'Flux', creed: 'Nothing is fixed; advantage belongs to the quick.', text: 'Every piece moves 1 further. One extra card.', mv: 1, cards: 1 },
  { id: 'cunning', name: 'Cunning', creed: 'What is believed matters more than what is true.', text: 'Two extra cards. Traps may be laid within 3 of your pieces, and strikes from flank or rear gain +1.', cards: 2, reach: 3, guile: 1 },
  { id: 'growth', name: 'Growth', creed: 'Tend what lives and it will provide.', text: 'Start with an extra seed. You read two signs on every seed, seeds bloom a round sooner, and grown biotechs fight at +1 and heal 1 each round.', grow: 1 },
];

export const COLORS = ['#2fb7c9', '#e0483e', '#e8b23a', '#9b6be0', '#58b85c', '#f07fb0', '#f08a3c', '#e8e4d8', '#4f7cf0', '#a3b83a'];
export const SIGILS = ['◆', '▲', '●', '■', '✚', '★', '▼', '⬢', '☾', '✖'];
