// The rules content: classes, companions, abilities, monsters, treasures and places.

export const SKILLS = {
  ath: ['Athletics', 'str'], acr: ['Acrobatics', 'dex'], sli: ['Sleight of hand', 'dex'], ste: ['Stealth', 'dex'], con: ['Endurance', 'con'],
  arc: ['Arcana', 'int'], inv: ['Investigation', 'int'], ani: ['Animal handling', 'wis'], ins: ['Insight', 'wis'], med: ['Medicine', 'wis'],
  per: ['Perception', 'wis'], sur: ['Survival', 'wis'], dec: ['Deception', 'cha'], itm: ['Intimidation', 'cha'], prs: ['Persuasion', 'cha'],
};

// Abilities. k: kind. r: range in cells (1 = melee). p: power. cd: rounds before reuse. a: blast radius.
// st: status applied. b: bonus action. fx: look of the effect.
const A = (name, k, r, p, o = {}) => ({ name, k, r, p, cd: 0, ...o });
export const ABIL = {
  // martial
  slash: A('Strike', 'hit', 1, 1, { fx: 'steel', anim: 'slash', d: 'A weapon strike.' }),
  cleave: A('Cleave', 'hit', 1, 0.8, { cd: 3, sweep: 1, fx: 'steel', anim: 'heavy', d: 'Strike every foe beside you.' }),
  bash: A('Shield bash', 'hit', 1, 0.6, { cd: 3, st: 'stun', push: 1, fx: 'steel', anim: 'bash', d: 'Knock a foe back and stun it.' }),
  wind: A('Second wind', 'heal', 0, 1.6, { cd: 99, b: 1, fx: 'heal', d: 'Bonus: catch your breath. Once per fight.' }),
  smite: A('Radiant smite', 'hit', 1, 1.7, { cd: 3, fx: 'holy', anim: 'heavy', holy: 1, d: 'A blazing blow. Deadly to the undead.' }),
  hands: A('Lay on hands', 'heal', 1, 1.8, { cd: 4, fx: 'heal', d: 'Mend an ally beside you.' }),
  oath: A('Oath of shelter', 'buff', 0, 0, { cd: 4, a: 2, st: 'ward', b: 1, fx: 'holy', d: 'Bonus: shield nearby allies.' }),
  rage: A('Fury', 'buff', 0, 0, { cd: 99, st: 'fury', b: 1, fx: 'fire', d: 'Bonus: hit harder and shrug off blows.' }),
  leap: A('Reckless leap', 'hit', 4, 1.3, { cd: 3, leap: 1, fx: 'steel', anim: 'heavy', d: 'Leap at a distant foe.' }),
  chop: A('Hew', 'hit', 1, 1.15, { fx: 'steel', anim: 'slash2', d: 'A heavy axe blow.' }),
  // skirmish
  shoot: A('Loose arrow', 'hit', 6, 0.95, { fx: 'arrow', anim: 'shoot', d: 'A long shot.' }),
  mark: A("Hunter's mark", 'hex', 6, 0, { cd: 3, st: 'mark', b: 1, fx: 'mark', d: 'Bonus: marked foes take more damage.' }),
  volley: A('Volley', 'blast', 6, 0.85, { cd: 3, a: 1, fx: 'arrow', anim: 'shoot', d: 'Rain arrows on an area.' }),
  snare: A('Snare', 'hit', 5, 0.7, { cd: 3, st: 'root', fx: 'vine', anim: 'throw', d: 'Root a foe in place.' }),
  stab: A('Stab', 'hit', 1, 1, { sneak: 1, fx: 'steel', anim: 'slash3', d: 'Hits much harder on a flanked or hindered foe.' }),
  knife: A('Throwing knife', 'hit', 4, 0.75, { sneak: 1, fx: 'arrow', anim: 'throw', d: 'A thrown blade.' }),
  step: A('Shadow step', 'blink', 4, 0, { cd: 3, b: 1, fx: 'shadow', d: 'Bonus: slip to any open space nearby.' }),
  venom: A('Venom edge', 'hit', 1, 1.1, { cd: 3, st: 'poison', sneak: 1, fx: 'poison', anim: 'slash2', d: 'A poisoned cut.' }),
  // divine
  mace: A('Hammer blow', 'hit', 1, 0.9, { fx: 'steel', anim: 'slash', d: 'A smith’s swing.' }),
  flame: A('Sacred flame', 'hit', 5, 0.85, { fx: 'holy', anim: 'cast', holy: 1, sure: 1, d: 'Radiance that never misses.' }),
  mend: A('Healing word', 'heal', 5, 1.5, { cd: 2, fx: 'heal', d: 'Heal an ally, or raise a fallen one.' }),
  bless: A('Bless', 'buff', 0, 0, { cd: 5, a: 9, st: 'bless', b: 1, fx: 'holy', d: 'Bonus: the whole party strikes truer.' }),
  dawn: A('Forge dawn', 'blast', 0, 1.1, { cd: 4, a: 2, fx: 'holy', holy: 1, anim: 'cast', d: 'Burn every foe around you.' }),
  // arcane
  bolt: A('Fire bolt', 'hit', 6, 1, { fx: 'fire', anim: 'cast', d: 'A dart of flame.' }),
  missiles: A('Magic missiles', 'hit', 6, 1.3, { cd: 2, sure: 1, fx: 'arcane', anim: 'cast', d: 'Darts that always find their mark.' }),
  fireball: A('Fireball', 'blast', 6, 1.5, { cd: 4, a: 1, st: 'burn', fx: 'fire', anim: 'cast', d: 'A roaring blast. Allies are spared.' }),
  frost: A('Frost nova', 'blast', 0, 0.9, { cd: 3, a: 1, st: 'root', fx: 'frost', anim: 'cast', d: 'Freeze the foes around you.' }),
  eldritch: A('Eldritch blast', 'hit', 6, 1.05, { push: 1, fx: 'shadow', anim: 'cast', d: 'A crackling beam that shoves.' }),
  hex: A('Hex', 'hex', 6, 0, { cd: 3, st: 'mark', b: 1, fx: 'shadow', d: 'Bonus: curse a foe to suffer more.' }),
  dread: A('Arms of dread', 'blast', 0, 1.1, { cd: 3, a: 2, st: 'weak', fx: 'shadow', anim: 'cast', d: 'Weaken every foe nearby.' }),
  drain: A('Soul siphon', 'hit', 4, 1.3, { cd: 3, drain: 1, fx: 'shadow', anim: 'cast', d: 'Steal life from a foe.' }),
  quip: A('Cutting quip', 'hit', 5, 0.8, { sure: 1, st: 'weak', fx: 'song', anim: 'cast', d: 'An insult that weakens.' }),
  inspire: A('Inspire', 'buff', 5, 0, { cd: 2, st: 'fury', b: 1, fx: 'song', d: 'Bonus: fill an ally with courage.' }),
  ballad: A('Mending ballad', 'heal', 5, 1.5, { cd: 3, fx: 'song', d: 'A song that closes wounds.' }),
  thunder: A('Thunder chord', 'blast', 4, 1.2, { cd: 4, a: 1, st: 'stun', fx: 'storm', anim: 'cast', d: 'A stunning crash of sound.' }),
  thorn: A('Thorn whip', 'hit', 3, 1, { pull: 1, fx: 'vine', anim: 'cast', d: 'Lash a foe and drag it closer.' }),
  entangle: A('Entangle', 'blast', 5, 0.6, { cd: 3, a: 1, st: 'root', fx: 'vine', anim: 'cast', d: 'Vines seize an area.' }),
  bloom: A('Regrowth', 'heal', 4, 1.2, { cd: 4, a: 1, fx: 'heal', d: 'Heal a cluster of allies.' }),
  storm: A('Call lightning', 'hit', 6, 1.9, { cd: 3, fx: 'storm', anim: 'cast', d: 'Lightning from a clear sky.' }),
  // shared
  guard: A('Guard', 'guard', 0, 0, { fx: 'ward', d: 'Raise your guard until your next turn.' }),
  dash: A('Dash', 'dash', 0, 0, { fx: 'ward', d: 'Spend your action to move again.' }),
  potion: A('Potion', 'potion', 1, 0, { b: 1, fx: 'heal', d: 'Bonus: drink or pass a healing potion.' }),
  // treasures and gods
  fear: A('Wand of fear', 'hex', 5, 0, { cd: 99, st: 'stun', fx: 'shadow', anim: 'cast', d: 'Once per fight: freeze a foe with terror.' }),
  winter: A('Winter’s grasp', 'blast', 5, 1.2, { cd: 3, a: 1, st: 'root', fx: 'frost', anim: 'cast', d: 'The Ring of Winter bites.' }),
  wrath: A('Wrath of the Nine', 'blast', 6, 2, { cd: 4, a: 1, fx: 'holy', anim: 'cast', d: 'The trickster gods strike through you.' }),
  rally: A('Rally', 'buff', 0, 0, { cd: 99, a: 9, st: 'fury', b: 1, fx: 'song', d: 'Bonus: a devoted friend’s courage fills the party.' }),
  // monsters
  bite: A('Bite', 'hit', 1, 1, { fx: 'claw', anim: 'claw' }),
  claw: A('Claw', 'hit', 1, 1, { fx: 'claw', anim: 'claw' }),
  maul: A('Maul', 'hit', 1, 1.4, { cd: 3, push: 1, fx: 'claw', anim: 'heavy', d: 'A crushing blow that knocks a foe back.' }),
  pounce: A('Pounce', 'hit', 4, 1.1, { cd: 3, leap: 1, fx: 'claw', anim: 'claw' }),
  gore: A('Charge', 'hit', 5, 1.3, { cd: 3, leap: 1, st: 'stun', fx: 'claw', anim: 'heavy' }),
  sting: A('Venom bite', 'hit', 1, 0.9, { cd: 2, st: 'poison', fx: 'poison', anim: 'claw' }),
  web: A('Web', 'hex', 4, 0, { cd: 3, st: 'root', fx: 'web', anim: 'throw' }),
  grasp: A('Paralysing touch', 'hit', 1, 0.8, { cd: 3, st: 'stun', fx: 'shadow', anim: 'claw' }),
  wither: A('Life drain', 'hit', 1, 1.1, { cd: 2, drain: 1, fx: 'shadow', anim: 'claw' }),
  chill: A('Chill touch', 'hit', 5, 0.95, { fx: 'shadow', anim: 'cast' }),
  spear: A('Javelin', 'hit', 4, 0.85, { fx: 'arrow', anim: 'throw' }),
  dart: A('Poison dart', 'hit', 5, 0.7, { cd: 2, st: 'poison', fx: 'poison', anim: 'shoot' }),
  ember: A('Ember', 'hit', 5, 0.95, { fx: 'fire', anim: 'cast' }),
  lash: A('Lash', 'hit', 2, 1, { fx: 'vine', anim: 'claw' }),
  gaze: A('Petrifying gaze', 'hex', 5, 0, { cd: 3, st: 'stun', fx: 'gaze', anim: 'cast' }),
  curse: A('Curse', 'hex', 5, 0, { cd: 3, st: 'weak', fx: 'shadow', anim: 'cast' }),
  ray: A('Eye ray', 'hit', 6, 1.1, { fx: 'arcane', anim: 'cast' }),
  // telegraphed: marked on the ground a turn ahead
  breath: A('Fire breath', 'doom', 5, 2, { cd: 3, a: 1, fx: 'fire', anim: 'cast' }),
  steam: A('Scalding steam', 'doom', 5, 1.8, { cd: 3, a: 1, fx: 'frost', anim: 'cast' }),
  quake: A('Ground slam', 'doom', 0, 1.8, { cd: 3, a: 1, fx: 'quake', anim: 'heavy' }),
  inferno: A('Inferno', 'doom', 6, 1.8, { cd: 3, a: 1, fx: 'fire', anim: 'cast' }),
  wail: A('Wail', 'doom', 0, 1.5, { cd: 3, a: 2, fx: 'shadow', anim: 'cast' }),
  annihilate: A('Sphere of annihilation', 'doom', 7, 2.4, { cd: 2, a: 1, fx: 'void', anim: 'cast' }),
  swarmcall: A('Swarm', 'doom', 5, 1.4, { cd: 3, a: 1, fx: 'poison', anim: 'cast' }),
  flood: A('Flood', 'doom', 5, 1.6, { cd: 3, a: 1, fx: 'frost', anim: 'cast' }),
  avalanche: A('Avalanche', 'doom', 5, 1.8, { cd: 3, a: 1, fx: 'frost', anim: 'throw' }),
  deathray: A('Death ray', 'doom', 7, 2.2, { cd: 3, a: 1, fx: 'void', anim: 'cast' }),
  rampage: A('Rampage', 'doom', 5, 1.8, { cd: 3, a: 1, fx: 'quake', anim: 'heavy' }),
  feed: A('Devour souls', 'mend', 9, 1.2, { cd: 1, fx: 'shadow' }),
  idle: A('Churn', 'wait', 0, 0, {}),
};

export const STATUS = {
  stun: ['Stunned', 1, 'Loses a turn', '✦'], root: ['Rooted', 2, 'Cannot move', '⚓'], poison: ['Poisoned', 3, 'Hurt each turn', '☠'], burn: ['Burning', 2, 'Hurt each turn', '♨'],
  mark: ['Marked', 3, 'Takes 30% more damage', '◎'], weak: ['Weakened', 2, 'Deals 30% less damage', '↓'], ward: ['Warded', 2, 'Takes 35% less damage', '⛨'],
  fury: ['Inspired', 3, 'Deals 30% more damage', '↑'], bless: ['Blessed', 3, '+2 to hit', '✚'], guard: ['Guarding', 1, '+3 armour', '▣'],
};

// hp and dmg are multipliers. mods: str dex con int wis cha. kit unlocks by level: [1, 1, 2, 4, 6].
const C = (name, role, hp, ac, mv, mods, skills, kit, wear, arm, d) => ({ name, role, hp, ac, mv, mods, skills: skills.split(' '), kit: kit.split(' '), wear, arm, d });
export const CLASSES = {
  fighter: C('Fighter', 'Vanguard', 1.3, 16, 4, [3, 1, 2, 0, 1, 0], 'ath itm per', 'slash bash wind cleave leap', 'plate', ['sword', 'shield'], 'Steel, discipline and a shield between danger and your friends.'),
  paladin: C('Paladin', 'Vanguard', 1.25, 16, 4, [3, 0, 2, 0, 1, 2], 'ath prs ins', 'slash smite hands oath cleave', 'plate', ['sword', 'shield'], 'An oath made radiant. Heals friends and burns the dead.'),
  barbarian: C('Barbarian', 'Bruiser', 1.45, 13, 5, [3, 2, 3, -1, 1, 0], 'ath sur ani', 'chop rage maul leap cleave', 'jerkin', ['greataxe'], 'Unarmoured fury that crosses the field in a bound.'),
  ranger: C('Ranger', 'Marksman', 1.05, 14, 5, [1, 3, 1, 0, 2, 0], 'sur per ani ste', 'shoot mark snare volley knife', 'ranger', ['bow'], 'Knows every trail and never wastes an arrow.'),
  rogue: C('Rogue', 'Skirmisher', 1, 14, 5, [0, 3, 1, 1, 1, 1], 'ste sli acr dec', 'stab knife step venom', 'leathers', ['dagger', 'dagger'], 'Strikes from the flank and is gone before the answer.'),
  cleric: C('Cleric', 'Healer', 1.15, 15, 4, [1, 0, 2, 0, 3, 1], 'med ins prs', 'flame mend mace bless dawn', 'mail', ['hammer', 'buckler'], 'Keeps the company standing when nothing else will.'),
  wizard: C('Wizard', 'Artillery', 0.85, 12, 4, [-1, 2, 1, 3, 1, 0], 'arc inv ins', 'bolt missiles frost fireball', 'robe', ['staff'], 'Fragile, brilliant and fond of very large explosions.'),
  warlock: C('Warlock', 'Artillery', 0.95, 13, 4, [0, 1, 2, 1, 0, 3], 'arc dec itm', 'eldritch hex drain dread', 'coat', ['staff'], 'Borrowed power, repaid in curses.'),
  bard: C('Bard', 'Support', 1, 13, 4, [0, 2, 1, 1, 0, 3], 'prs dec per sli', 'quip inspire ballad thunder', 'coat', ['scimitar'], 'Words that wound, heal and open every door.'),
  druid: C('Druid', 'Support', 1.05, 13, 4, [0, 1, 2, 1, 3, 0], 'ani sur med per', 'thorn entangle bloom storm', 'monk', ['staff'], 'The jungle answers when you call.'),
};
export const KIT_LEVEL = [1, 1, 2, 3, 5];

export const ANCESTRY = {
  human: { name: 'Human', d: '+1 to every check.', check: 1 },
  elf: { name: 'Elf', d: '+2 Perception, +1 movement.', sk: { per: 2 }, mv: 1 },
  dwarf: { name: 'Dwarf', d: '+15% health, +2 Endurance.', hp: 0.15, sk: { con: 2 }, scale: 0.8, width: 1.22 },
  halfling: { name: 'Halfling', d: '+2 Stealth, rerolls a natural 1.', sk: { ste: 2 }, luck: 1, scale: 0.68, width: 1.1 },
  orc: { name: 'Half-orc', d: '+10% damage, +2 Intimidation.', dmg: 0.1, sk: { itm: 2 }, scale: 1.05, width: 1.1 },
  tiefling: { name: 'Tiefling', d: '+2 Deception, +5% damage.', sk: { dec: 2 }, dmg: 0.05 },
  tabaxi: { name: 'Tabaxi', d: '+1 movement, +2 Acrobatics.', mv: 1, sk: { acr: 2 } },
  dragonborn: { name: 'Dragonborn', d: '+1 armour, +2 Athletics.', ac: 1, sk: { ath: 2 }, scale: 1.08, width: 1.12 },
};

export const GENDERS = { woman: ['Woman', 'she/her'], man: ['Man', 'he/him'], nonbinary: ['Nonbinary', 'they/them'], fluid: ['Genderfluid', 'they/them'], agender: ['Agender', 'they/them'] };
export const PRONOUNS = ['she/her', 'he/him', 'they/them', 'she/they', 'he/they', 'xe/xem', 'any'];

// loves: genders this companion is drawn to. null means anyone.
export const COMPANIONS = {
  tamsin: { name: 'Tamsin', full: 'Tamsin Vale', pr: 'she/her', cls: 'paladin', race: 'human', color: '#e0a458', loves: ['woman', 'nonbinary', 'fluid'], who: 'Lesbian · former knight',
    bio: 'A disgraced knight raised by two mothers. Dry, dutiful and fiercely protective.', likes: ['kind', 'honest', 'bold'], hates: ['cruel', 'greedy'], gifts: ['whetstone', 'bread'], fav: 'train',
    perk: 'Shield wall: +1 armour for the party' },
  dengo: { name: 'Dengo', full: 'Dengo Natombe', pr: 'he/him', cls: 'ranger', race: 'human', color: '#6fc28a', loves: ['man', 'nonbinary', 'fluid'], who: 'Gay · Chultan cartographer',
    bio: 'A mapmaker coming home after seven years away. Warm, quick and a little guilty.', likes: ['free', 'kind', 'wise'], hates: ['cruel'], gifts: ['tej', 'compass'], fav: 'meal',
    perk: 'Home ground: the party is rarely lost' },
  sable: { name: 'Sable', full: 'Sable', pr: 'they/them', cls: 'rogue', race: 'tiefling', color: '#c58be0', loves: null, who: 'Nonbinary, pansexual · ex-smuggler',
    bio: 'A sharp-tongued smuggler who found a line they would not cross.', likes: ['clever', 'free', 'greedy'], hates: [], gifts: ['locket', 'dice'], fav: 'stars',
    perk: 'Light fingers: 20% more gold' },
  bram: { name: 'Bram', full: 'Bram Hollowell', pr: 'he/him', cls: 'cleric', race: 'dwarf', color: '#e07a5f', loves: null, who: 'Trans man, bisexual · smith and healer',
    bio: 'A dwarven smith who forged his own name and now mends people.', likes: ['kind', 'wise', 'honest'], hates: ['cruel', 'greedy'], gifts: ['ingot', 'tej'], fav: 'meal',
    perk: 'Field repairs: potions heal more' },
  ione: { name: 'Ione', full: 'Ione Marrow', pr: 'she/her', cls: 'wizard', race: 'elf', color: '#7fb4f0', loves: null, who: 'Asexual, biromantic · archaeologist',
    bio: 'An elven scholar who has waited a century for a blank space on the map.', likes: ['wise', 'clever', 'honest'], hates: ['cruel'], gifts: ['rubbing', 'ink'], fav: 'stars',
    perk: 'Scholarship: +2 to Arcana and Investigation' },
};
export const PARTY = Object.keys(COMPANIONS);
export const TRAITS = { kind: 'Kind', bold: 'Bold', clever: 'Clever', wise: 'Wise', honest: 'Honest', free: 'Free', greedy: 'Greedy', cruel: 'Cruel' };
export const GIFTS = {
  tej: ['Flask of tej', 15], whetstone: ['Fine whetstone', 20], bread: ['Honey bread', 10], compass: ['Brass compass', 25], locket: ['Silver locket', 30],
  dice: ['Bone dice', 15], ingot: ['Star-iron ingot', 30], rubbing: ['Charcoal rubbing', 15], ink: ['Squid ink and quill', 20],
};
export const PAIRS = { td: ['tamsin', 'dengo'], sb: ['sable', 'bram'], is: ['ione', 'sable'], sd: ['sable', 'dengo'], ti: ['tamsin', 'ione'], db: ['dengo', 'bram'] };

export const GUIDES = {
  azaka: { name: 'Azaka Stormfang', d: '+2 Survival. Fights beside you.', sk: { sur: 2 }, ally: 'azaka' },
  eku: { name: 'Eku', d: 'Never lost. Heals the party each day.', safe: 1, regen: 0.15 },
  faroul: { name: 'Faroul and Gondolo', d: 'Free, cheerful and often lost. +10% gold.', lost: 0.15, gold: 0.1 },
  hew: { name: 'Hew Hackinstone', d: 'Fights beside you with an axe.', ally: 'hew' },
  river: { name: 'River Mist', d: '+2 Stealth. Fewer ambushes.', sk: { ste: 2 }, calm: 0.15 },
  salida: { name: 'Salida', d: 'Travel is a day faster per leg.', fast: 1 },
  qawasha: { name: 'Qawasha', d: 'Forages extra supplies each day.', forage: 1 },
};

// Passive boons. hp, dmg, ac, check, mv, sk.
export const CHARMS = {
  azaka: { name: 'Tiger’s grace', d: '+1 movement', mv: 1 }, beloved: { name: 'Beloved', d: '+1 to every check', check: 1 }, heroism: { name: 'Heroism', d: '+10% damage', dmg: 0.1 },
  insight: { name: 'Insight', d: '+2 Investigation and Insight', sk: { inv: 2, ins: 2 } }, path: { name: 'Pathfinder', d: '+2 Survival, fewer lost days', sk: { sur: 2 }, calm: 0.1 },
  rage: { name: 'Tyrant’s rage', d: '+10% damage', dmg: 0.1 }, restore: { name: 'Restoration', d: '+5% health', hp: 0.05 }, saja: { name: 'Guardian’s blessing', d: '+1 armour', ac: 1 },
  stoneskin: { name: 'Stoneskin', d: '+1 armour', ac: 1 }, sune: { name: 'Sune’s blessing', d: '+2 Persuasion, +5% health', sk: { prs: 2 }, hp: 0.05 }, vigor: { name: 'Vigour', d: '+10% health', hp: 0.1 },
};
export const ITEMS = {
  adamantine: { name: 'Adamantine arms', d: '+10% damage', dmg: 0.1 }, alchemyjug: { name: 'Alchemy jug', d: 'One extra supply each day', forage: 1 },
  arrows: { name: 'Arrows of slaying', d: '+5% damage', dmg: 0.05 }, beastmask: { name: 'Mask of the beast', d: '+3 Animal handling', sk: { ani: 3 } },
  belshield: { name: 'Beholder shield', d: '+1 armour', ac: 1 }, bob: { name: 'Bob, the talking axe', d: '+10% damage. Bob has opinions.', dmg: 0.1 },
  chalice: { name: 'Skull Chalice of Ch’gakare', d: 'Heirloom of Omu’s royal line', hp: 0.05 }, crown: { name: 'Black Opal Crown', d: '+15% damage, −5% health', dmg: 0.15, hp: -0.05 },
  eye: { name: 'Golden eye pendant', d: 'A golden eye that tugs toward hidden doors' }, fearwand: { name: 'Wand of fear', d: 'Grants your hero a stunning spell', abil: 'fear' },
  gauntlet: { name: 'Moradin’s Gauntlet', d: '+1 armour', ac: 1 }, giantaxe: { name: 'Giant slayer', d: '+5% damage', dmg: 0.05 },
  helm: { name: 'Gilded helm', d: '+5% health', hp: 0.05 }, jumpring: { name: 'Ring of jumping', d: '+2 Acrobatics and Athletics', sk: { acr: 2, ath: 2 } },
  lantern: { name: 'Ghost lantern', d: '+2 Perception', sk: { per: 2 } }, navel: { name: 'Navel of the Moon', d: '+10% health. It points home.', hp: 0.1 },
  orchid: { name: 'Black orchid', d: 'Needed for the Dance of the Seven Winds' }, repellent: { name: 'Insect salve', d: 'Keeps the swarms away', price: 20 },
  scepter: { name: 'Scepter of Napaka', d: '+5% damage', dmg: 0.05 }, serpentblade: { name: 'Serpent blade', d: '+10% damage', dmg: 0.1 },
  starlever: { name: 'Star lever', d: 'Turns the hidden cog' }, vornamulet: { name: 'Vorn’s amulet', d: 'Wakes the shield guardian' },
  zaltec: { name: 'Eye of Zaltec', d: '+10% damage', dmg: 0.1 },
  // bought
  canoe: { name: 'Dugout canoe', d: 'Long journeys take a day less', fast: 1, price: 60 },
  steel: { name: 'Tempered steel', d: '+8% damage', dmg: 0.08, price: 150 }, mailkit: { name: 'Reinforced armour', d: '+1 armour', ac: 1, price: 200 },
  cloak: { name: 'Cloak of protection', d: '+1 armour', ac: 1, price: 300, arcane: 1 }, wand: { name: 'Wand of the war mage', d: '+10% damage', dmg: 0.1, price: 300, arcane: 1 },
  amulet: { name: 'Amulet of health', d: '+12% health', hp: 0.12, price: 250, arcane: 1 }, boots: { name: 'Boots of striding', d: '+1 movement', mv: 1, price: 250, arcane: 1 },
  tome: { name: 'Tome of clear thought', d: '+1 to every check', check: 1, price: 350, arcane: 1 },
};

export const GODS = {
  kubazan: { name: 'Kubazan', beast: 'Froghemoth', creed: 'Walk without fear', rival: 'papazotl', idol: 'idol_frog', color: '#e8a040', d: '+8% damage', dmg: 0.08 },
  shagambi: { name: 'Shagambi', beast: 'Kamadan', creed: 'Face evil with honour', rival: 'nangnang', idol: 'idol_cat', color: '#e0c060', d: '+1 armour', ac: 1 },
  moa: { name: 'Moa', beast: 'Jaculi', creed: 'Truth above all', rival: 'wongo', idol: 'idol_serpent', color: '#60c080', d: '+2 Insight', sk: { ins: 2 } },
  unkh: { name: 'Unkh', beast: 'Flail snail', creed: 'Weigh every choice', rival: null, idol: 'idol_snail', color: '#e090c0', d: '+10% health', hp: 0.1 },
  ijin: { name: 'I’jin', beast: 'Almiraj', creed: 'Take the unexpected path', rival: 'obolaka', idol: 'idol_hare', color: '#f0e0a0', d: '+1 movement', mv: 1 },
  wongo: { name: 'Wongo', beast: 'Su-monster', creed: 'Better friend than foe', rival: 'moa', idol: 'idol_monkey', color: '#e05040', d: '+10% damage', dmg: 0.1 },
  papazotl: { name: 'Papazotl', beast: 'Eblis', creed: 'Kneel to no one', rival: 'kubazan', idol: 'idol_bird', color: '#90a0c0', d: '+2 Intimidation, +4% damage', sk: { itm: 2 }, dmg: 0.04 },
  nangnang: { name: 'Nangnang', beast: 'Grung', creed: 'Look after yourself', rival: 'shagambi', idol: 'idol_frog', color: '#70d050', d: '+2 Stealth, +20% gold', sk: { ste: 2 }, gold: 0.2 },
  obolaka: { name: 'Obo’laka', beast: 'Zorbo', creed: 'Tread carefully', rival: 'ijin', idol: 'idol_bear', color: '#a0a0ff', d: '+2 Perception, +5% health', sk: { per: 2 }, hp: 0.05 },
};
// Pairs that must face each other across the tomb door.
export const RIVALS = [['kubazan', 'papazotl'], ['shagambi', 'nangnang'], ['moa', 'wongo'], ['ijin', 'obolaka']];

// Monsters. w: share of an encounter's strength. The rest shapes how that strength is spent.
const M = (name, w, kit, o = {}) => ({ name, w, kit: kit.split(' '), hp: 1, dmg: 1, ac: 13, mv: 4, ...o });
const U = { undead: 1 };
export const FOES = {
  zombie: M('Zombie', 1, 'claw', { ...U, hp: 1.2, dmg: 0.8, ac: 10, mv: 3 }), skeleton: M('Skeleton', 0.9, 'slash shoot', { ...U, hp: 0.95, ac: 13 }),
  ghoul: M('Ghoul', 1.1, 'claw grasp', { ...U, mv: 5 }), ghast: M('Ghast', 1.4, 'claw grasp', { ...U, mv: 5, ac: 14 }),
  wight: M('Wight', 1.2, 'slash wither', { ...U, ac: 14 }), mummy: M('Mummy', 3, 'maul claw curse wail', { ...U, mv: 3, hp: 1.2, boss: 1 }),
  wraith: M('Wraith', 1.5, 'wither claw', { ...U, mv: 5, hp: 0.9 }), bodak: M('Bodak', 1.6, 'claw gaze wail', { ...U }),
  keyskull: M('Skeleton key', 1.6, 'claw pounce', { ...U, mv: 6, ac: 14 }), minoskel: M('Minotaur skeleton', 1.6, 'chop pounce', { ...U, hp: 1.2 }),
  tombdwarf: M('Tomb dwarf', 1, 'mace', { ...U, ac: 14, mv: 3 }), claw: M('Crawling claw', 0.7, 'claw', { ...U, hp: 0.7 }),
  flameskull: M('Flameskull', 1.8, 'ember inferno', { ...U, hp: 0.8, dmg: 1.2 }), zrex: M('Zombie tyrannosaurus', 4, 'bite rampage maul', { ...U, boss: 1, big: 1, hp: 1.2 }),
  girallonz: M('Girallon zombie', 1.6, 'claw maul', { ...U, hp: 1.2 }), withers: M('Withers', 2.4, 'chill drain annihilate', { ...U, boss: 1, hp: 0.9 }),
  acererak: M('Acererak', 5, 'chill annihilate drain wail curse', { ...U, boss: 1, acts: 2, ac: 16, hp: 1, dmg: 0.8 }),
  atropal: M('The Atropal', 3.4, 'chill wail wither', { ...U, boss: 1, big: 1, acts: 2, mv: 3, dmg: 0.95 }), soulmonger: M('The Soulmonger', 1.6, 'feed idle', { big: 1, mv: 0, hp: 1.4, ac: 12, still: 1 }),
  raptor: M('Velociraptor', 0.9, 'bite pounce', { mv: 6, hp: 0.8 }), axebeak: M('Axe beak', 1, 'bite', { mv: 5 }), ankylo: M('Ankylosaurus', 3.2, 'maul bite quake', { hp: 1.3, ac: 15, dmg: 0.8, big: 1, boss: 1 }),
  rex: M('Tyrannosaurus', 4, 'bite maul rampage', { boss: 1, big: 1, mv: 5 }), kingfeathers: M('King of Feathers', 4.5, 'bite rampage pounce swarmcall', { boss: 1, big: 1, acts: 2 }),
  croc: M('Crocodile', 1.1, 'bite maul', { ac: 13 }), boar: M('Giant boar', 1.2, 'bite gore', {}), wolf: M('Winter wolf', 1.2, 'bite pounce', { mv: 6 }),
  kamadan: M('Kamadan', 1.6, 'claw pounce steam', { mv: 5 }), zorbo: M('Zorbo', 1, 'claw', { mv: 5, hp: 0.8, dmg: 1.2 }), eblis: M('Eblis', 1, 'bite', { mv: 5 }),
  snake: M('Giant snake', 1, 'sting bite', {}), jaculi: M('Jaculi', 1, 'bite pounce', { mv: 5 }), spider: M('Giant spider', 1.3, 'sting bite web', { mv: 5 }),
  swarm: M('Swarm', 1, 'bite', { hp: 1.2, dmg: 0.8, mv: 5 }), quippers: M('Quipper swarm', 1.2, 'bite', { dmg: 1.2, hp: 0.9 }), shark: M('Hunter shark', 1.2, 'bite', { mv: 5 }),
  aldani: M('Aldani warrior', 1.2, 'claw spear', { ac: 15 }), vine: M('Assassin vine', 1.3, 'lash web', { mv: 0, hp: 1.3 }), thorny: M('Thorny', 1.2, 'claw', { ac: 14 }),
  strider: M('Giant strider', 1.3, 'bite ember', { mv: 6 }), turtle: M('King Toba', 4, 'bite steam quake', { boss: 1, big: 1, ac: 16, mv: 3 }),
  froghemoth: M('Froghemoth', 4, 'bite lash maul quake', { boss: 1, big: 1, hp: 1.2 }), hydra: M('Hydra', 4, 'bite lash flood', { boss: 1, big: 1, acts: 2 }),
  tinder: M('Tinder', 4.5, 'bite breath claw', { boss: 1, big: 1, acts: 2, ac: 15 }),
  goblin: M('Batiri goblin', 0.8, 'slash spear', { hp: 0.8 }), goblinboss: M('Goblin boss', 1.4, 'slash cleave', { ac: 15 }),
  grung: M('Grung', 0.9, 'stab dart', { hp: 0.8, mv: 5 }), grungelite: M('Grung elite', 1.4, 'venom stab dart', { mv: 5 }),
  kobold: M('Kobold', 0.7, 'stab spear', { hp: 0.7 }), koboldinv: M('Kobold inventor', 1.1, 'spear swarmcall', {}), koboldsorc: M('Kobold sorcerer', 1.3, 'ember inferno', { hp: 0.8 }),
  vegepygmy: M('Vegepygmy', 0.9, 'claw spear', {}), vegechief: M('Vegepygmy chief', 1.5, 'claw swarmcall', {}),
  firenewt: M('Firenewt warrior', 1.1, 'slash ember', { ac: 15 }), firenewtlock: M('Firenewt warlock', 1.5, 'ember inferno', { hp: 0.8 }),
  pterafolk: M('Pterafolk', 1.1, 'claw pounce', { mv: 6 }), nrak: M('Nrak', 1.8, 'claw maul pounce', { mv: 6, boss: 1 }),
  thug: M('Thug', 1, 'slash', {}), soldier: M('Flaming Fist soldier', 1, 'slash spear', { ac: 15 }), pirate: M('Pirate', 1, 'slash knife', {}),
  gladiator: M('Gladiator', 1.6, 'slash bash spear', { ac: 15 }), laskilar: M('Captain Laskilar', 1.8, 'slash knife leap', { boss: 1, dmg: 0.8 }), elok: M('Elok Jaharwon', 2, 'maul bite pounce', { boss: 1, hp: 1.1, dmg: 0.9 }),
  redwizard: M('Red Wizard', 1.6, 'ember inferno curse', { hp: 0.8, dmg: 1.2 }), xandala: M('Xandala', 3.2, 'ember inferno drain', { boss: 1, dmg: 1.1 }),
  bagnails: M('Bag of Nails', 3.2, 'shoot pounce venom volley', { boss: 1, mv: 6, acts: 2, dmg: 0.8 }),
  pureblood: M('Yuan-ti pureblood', 1, 'slash shoot', {}), malison: M('Yuan-ti malison', 1.5, 'slash sting', {}), broodguard: M('Broodguard', 1.1, 'claw', { hp: 1.2 }),
  champion: M('Sekelok, champion', 1.6, 'slash cleave leap', { ac: 15 }), rasnsi: M('Ras Nsi', 3, 'slash inferno maul', { boss: 1, acts: 2, ac: 15 }),
  fenthaza: M('Fenthaza', 2.4, 'chill curse wail', { boss: 1 }), bonenaga: M('Bone naga', 1.8, 'chill bite', { ...U }),
  hag: M('Nanny Pu’pu', 1.8, 'claw curse chill', { boss: 1, dmg: 0.85 }), hag2: M('Sewn Sister', 1.4, 'claw chill curse', {}), seahag: M('Sea hag', 1.1, 'claw curse', {}),
  fleshgolem: M('Flesh golem', 2, 'maul claw', { hp: 1.4, ac: 11 }), guardian: M('Tomb guardian', 2, 'maul claw quake', { hp: 1.3, ac: 15 }),
  golem: M('Stone guardian', 3.2, 'maul claw quake', { boss: 1, ac: 16, mv: 3 }), claygolem: M('Clay golem', 3.4, 'maul claw quake', { boss: 1, hp: 1.2 }),
  gladiatorclay: M('Clay gladiator', 1.1, 'slash spear', { ac: 14 }), terracotta: M('Terracotta warrior', 1.1, 'slash', { ac: 14 }),
  juggernaut: M('Stone juggernaut', 3.6, 'maul rampage quake', { boss: 1, big: 1, ac: 16 }),
  gargoyle: M('Gargoyle', 1.1, 'claw', { ac: 15, mv: 5 }), biggargoyle: M('Giant gargoyle', 2.2, 'maul claw quake', { ac: 15, boss: 1 }),
  frostgiant: M('Drufi', 2.8, 'chop maul avalanche', { boss: 1, big: 1, hp: 1.2 }), troll: M('Troll', 1.7, 'claw maul', { hp: 1.4 }), minotaur: M('Minotaur', 1.5, 'chop pounce', {}),
  zalkore: M('Queen Zalkore', 2.2, 'shoot gaze sting', { boss: 1 }),
  mephit: M('Mephit', 0.9, 'ember claw', { hp: 0.8, mv: 5 }), salamander: M('Salamander', 1.6, 'slash ember', {}), weird: M('Wine weird', 1.1, 'lash', {}),
  flysword: M('Flying sword', 0.9, 'slash', { ac: 15, hp: 0.7, mv: 6 }), slaad: M('Gray slaad', 3.2, 'claw inferno maul', { boss: 1 }),
  sumonster: M('Su-monster', 1.1, 'claw pounce', { mv: 5 }), shadowdemon: M('Shadow demon', 3, 'claw pounce wail', { boss: 1, mv: 6 }),
  devil: M('Bearded devil', 1.3, 'slash sting', { ac: 14 }), nycaloth: M('Nycaloth', 3.4, 'chop cleave leap', { boss: 1, mv: 5, dmg: 0.85 }),
  beholder: M('Belchorzh the Unseen', 4.2, 'ray deathray curse', { boss: 1, big: 1, acts: 2, dmg: 0.85 }), aboleth: M('Aboleth', 3.8, 'lash flood curse', { boss: 1, big: 1, acts: 2 }),
};
export const ALLIES = {
  artus: M('Artus Cimber', 1, 'shoot winter', { mv: 5 }), vorn: M('Vorn', 1, 'maul claw', { hp: 1.5, ac: 16 }), orvex: M('Orvex', 1, 'knife slash', { hp: 0.8, dmg: 0.8 }),
  lukanu: M('Lukanu', 1, 'slash smite', { ac: 16 }), azaka: M('Azaka', 1, 'slash spear', { mv: 5, dmg: 0.8 }), hew: M('Hew', 1, 'chop', { dmg: 0.8, hp: 1.2 }),
};

// Errands and promises kept in the journal: [title, taken, fulfilled, what remains, how it ended].
export const LEADS = [
  ['The pirate bounty', 'bounty', 'pirates|freed', 'Find the pirates’ cove on the western coast.', 'The pirates of Jahaka have been dealt with.'],
  ['Orders for the front', 'undril', 'done:vengeance.niles', 'Escort Undril Silvertusk to Camp Vengeance.', 'Undril delivered her dispatches to Commander Breakbone.'],
  ['A daughter’s search', 'xandala|xanbeaten', 'xanbeaten', 'Find Artus Cimber somewhere in the jungle.', 'Xandala’s story came apart in the ruins of Mezro.'],
  ['Wisdom at Orolunga', 'done:market.eshek', 'saja', 'Seek the wise guardian beyond Mbala.', 'Saja N’baza named the forbidden city.'],
  ['The sleeping guardian', 'waards|has:vornamulet', 'done:vorn.wake', 'Recover Vorn’s amulet and wake the shield guardian.', 'Vorn walks again.'],
  ['Zitembe’s vision', 'vision', 'seen:omu', 'A jungle city ringed by cliffs, far to the south.', 'The city of the vision was Omu.'],
  ['Proof against the Fist', 'zhanthi|proof', 'done:temple.zhanthi', 'Find proof of Liara Portyr’s dealings and bring it to Zhanthi.', 'Zhanthi has her proof, and paid discreetly.'],
  ['Jessamine’s wager', 'jessdeal', 'cured', 'A hundred gold when the curse is ended.', 'Jessamine paid her hundred gold.'],
  ['The dyer’s pardon', 'omalasaved', 'omalasaved', '', 'Omala sailed out of Kwayothé’s reach.'],
  ['Azaka’s mask', 'guide=azaka|maskfound', 'done:firefinger.top', 'Climb Firefinger and take back the mask.', 'The tiger mask left the pinnacle of Firefinger.'],
  ['Hew’s vengeance', 'guide=hew|tinderdead', 'tinderdead', 'Face Tinder in Wyrmheart Mine.', 'Tinder the red dragon is dead.'],
  ['Giant tracks', 'giants', 'charterpaid', 'Investigate the tracks south of Fort Beluarian and report back.', 'Liara Portyr paid for word of the frost giants.'],
  ['The black orchid', 'needorchid|meetmwax', 'wings', 'Bring a black orchid from Nangalore to Kir Sabal.', 'The Dance of the Seven Winds gave you wings.'],
  ['The Skull Chalice', 'chalicequest', 'has:chalice', 'Recover the Skull Chalice of Ch’gakare from Omu.', 'The heirloom of Omu’s royal line is recovered.'],
  ['The Yellow Banner', 'banner', 'devlin', 'Learn what became of the company that entered the tomb.', 'Devlin’s journal told how the Yellow Banner fell.'],
  ['The Navel of the Moon', 'navelquest', 'has:navel', 'Find the stone that is said to lead home.', 'The Navel of the Moon is in your keeping.'],
  ['Truce with Thay', 'truce|redbeaten', 'redbeaten', 'Hold the truce with Zagmira until the Fane is dealt with.', 'The Red Wizards of Omu are beaten.'],
  ['A crown of black opal', 'crownknown|knowcoup', 'has:crown', 'Fenthaza dreamed of a crown hidden in the tomb.', 'The Black Opal Crown left the Maze of Death.'],
  ['The way out', 'dolls|hagdeal|foxhint', 'done:nursery.out', 'A pool of black lies beyond the bones.', 'You stepped through the black pool together.'],
];

// What earlier choices are worth when a fight begins: [condition, foe, status, rounds, note].
export const FOREWARNED = [
  ['unseen', 'beholder', 'mark', 3, 'The lodestone holds Belchorzh in view'],
  ['mongerfirst', 'soulmonger', 'mark', 4, 'The struts are marked'],
  ['knowatropal', 'atropal', 'mark', 4, 'Forewarned of the atropal'],
  ['lichvision|lichknown', 'acererak', 'mark', 4, 'You were ready for a lich'],
  ['graffiti', 'kingfeathers', 'mark', 4, 'The chalked warning served you well'],
  ['knowweak', 'rasnsi', 'mark', 3, 'You know where the curse gnaws at him'],
  ['knowcoup', 'fenthaza', 'mark', 4, 'Azi Mas warned you of her treachery'],
  ['valindra', 'redwizard', 'weak', 3, 'Valindra’s name gives the Red Wizards pause'],
  ['disguised', 'tinder', 'mark', 4, 'The stolen robes let you strike first'],
  ['salidaspied', 'malison', 'weak', 2, 'You expected Salida’s betrayal'],
];

// Experience needed for each level.
export const XP = [0, 0, 300, 900, 1900, 3200, 4800, 6800, 9200, 12000, 15500, 19500];
export const MAX_LEVEL = 11;

// Character creation.
export const LOOK = {
  frames: { fa: 'Slender', fb: 'Balanced', fc: 'Broad' },
  skin: ['#f0c8b0', '#dcae90', '#c08a68', '#a06c4c', '#7e5036', '#5e3a28', '#432a1e'],
  odd: { orc: ['#7c8a68', '#6a7a5a', '#8a8a70', '#5e6e58'], tiefling: ['#a8505a', '#8a4a78', '#6a5aa0', '#b06a50'], tabaxi: ['#c88a40', '#8a8078', '#d8c0a0', '#4a4040'], dragonborn: ['#a04030', '#b08a40', '#3a6a8a', '#4a7a50'] },
  hair: { crop: 'Cropped', neat: 'Neat', swept: 'Swept', tousled: 'Tousled', side: 'Side part', shag: 'Shag', afro: 'Afro', locs: 'Locs', bob: 'Bob', waves: 'Waves', long: 'Long', tail: 'Ponytail', braid: 'Braid', bun: 'Bun', '': 'Shaved' },
  hc: ['#1c1410', '#3e2618', '#6a4024', '#a8743c', '#d8c090', '#8a2e18', '#b8b8b8', '#3a6a8a', '#8a4a8a'],
  dye: [['#7a2a2a', '#3a3030', '#c8a050'], ['#2e4a7a', '#34343c', '#c0c0c8'], ['#3a6a48', '#4a3a2a', '#c8a860'], ['#5a3a78', '#2e2a34', '#d0b070'], ['#b07a2a', '#4a3428', '#7a2a2a'], ['#2a6a70', '#3a3430', '#e0d0b0'], ['#c8bca0', '#5a4a3a', '#8a3a3a'], ['#34343a', '#5a2a2a', '#b0a090']],
  shape: { '': 'Even', broad: 'Strong', fine: 'Fine', full: 'Round', aged: 'Weathered' },
  beard: { '': 'None', beard: 'Short beard', fullbeard: 'Full beard', longbeard: 'Long beard', moustache: 'Moustache' },
  extra: { '': 'None', circlet: 'Circlet', glasses: 'Spectacles', feathers: 'Feathers', cape: 'Cape', shortcape: 'Mantle', hoodup: 'Hood' },
};
