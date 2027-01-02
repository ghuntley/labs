// Who wears what. Each look combines parts built on one shared base (see looks.js).
//   parts  always worn            pick   slots of alternatives, combined per seed
//   folk   complexion palette     dye    fixed colours per slot
//   pal    matching colour sets   vary   independent colours per slot
//   face   resting expression     moods  resting expressions to choose from

export const EYES = {
  brown: { iris: '#5a3018', iris2: '#8a5426' }, dark: { iris: '#3a2010', iris2: '#6a4020' }, hazel: { iris: '#6a5a28', iris2: '#a08040' },
  green: { iris: '#4a6a3a', iris2: '#8a9a50' }, blue: { iris: '#4a78a8', iris2: '#8aa8b8' }, grey: { iris: '#5a6a78', iris2: '#98a4a8' },
};

// [skin, hair, eyes]
const fair = '#dcae94', light = '#d4a084', warm = '#c89070', tan = '#b47c5c', olive = '#a87454', brown = '#8c5a3e', deep = '#6e4430';
export const PEOPLE = {
  any: [[light, '#4a2e1c', 'brown'], [tan, '#2a1c14', 'dark'], [fair, '#a87c40', 'blue'], [brown, '#1e1612', 'dark'], [warm, '#6a4024', 'hazel'], [fair, '#8a3c1c', 'green'],
    [olive, '#2e2018', 'brown'], [deep, '#1a1412', 'dark'], [light, '#7a5430', 'grey'], [warm, '#3a261a', 'brown']],
  old: [[light, '#a8a49e', 'grey'], [tan, '#8a847e', 'brown'], [brown, '#b0aca6', 'dark'], [fair, '#c4c0ba', 'blue']],
  dwarves: [['#c88e70', '#8a3c1c', 'brown'], ['#d09a7c', '#4a2e1c', 'blue'], ['#b47c5c', '#2a1e18', 'dark'], ['#cc9478', '#a8a49e', 'grey'], ['#c08868', '#a8743a', 'green']],
  elves: [['#dcae94', '#4a2e1c', 'green'], ['#d4a084', '#8a6a40', 'blue'], ['#b47c5c', '#2a1c14', 'hazel'], ['#e0b49c', '#a85a2a', 'green'], ['#8c5a3e', '#1e1612', 'dark']],
  rustic: [[warm, '#4a3020', 'brown'], [tan, '#3a2818', 'dark'], ['#c48a6c', '#7a4a28', 'hazel'], [brown, '#201814', 'dark'], ['#cc9478', '#8a4a24', 'green'], [olive, '#5a5048', 'brown']],
};

const P = (pack, ...names) => names.map(n => (n === null ? null : Array.isArray(n) ? n.map(x => (x.includes('/') ? x : `${pack}/${x}`)) : n.includes('/') ? n : `${pack}/${n}`));
const MAN = ['men/yoke', 'men/hands'], WOMAN = ['women/yoke', 'women/hands'], DWARF = ['dwarves/yoke', 'dwarves/hands'], SMALL = ['elves/yoke', 'elves/hands'], STOUT = ['stout/yoke', 'stout/hands'];
const who_ = (skin, hair) => ({ skin, hair });
const MEN = P('men', 'plain', 'square', 'long', 'round', 'sharp', 'broad');
const MEN_HAIR = P('men', 'crop', 'slick', 'part', 'bob', 'bowl', 'curls');
const WOMEN = P('women', 'plain', 'round', 'long', 'heart', 'full');
const both = (n, v) => ({ [n + 'L']: v, [n + 'R']: v });
const MOODS = [both('smile', 0.2), {}, { ...both('smile', 0.35) }, { smileL: 0.3, browUpR: 0.2 }, { ...both('browDn', 0.2) }, { ...both('browUp', 0.2) }];
const STERN = [{ ...both('browDn', 0.35) }, { ...both('frown', 0.2) }, {}, { smileL: 0.25, browDnR: 0.3 }];

const JEWEL = [
  { a: '#7a1e34', b: '#d8c8a8', c: '#d0c4a8' }, { a: '#24407a', b: '#c8b890', c: '#c8bca0' }, { a: '#2a5e44', b: '#d8c8a0', c: '#4a3a2a' }, { a: '#5a2a6e', b: '#c8b8c8', c: '#cfc4b4' },
  { a: '#a8782a', b: '#e0d4b8', c: '#5a3a24' }, { a: '#1e6470', b: '#d0c8b8', c: '#c8c0b0' }, { a: '#9a3a5a', b: '#e0c8c0', c: '#d8c8b0' }, { a: '#3a3448', b: '#b8a888', c: '#6a6070' },
];
const NOBLE = [
  { a: '#8a6a3a', b: '#d4c8ac', c: '#5a4a34' }, { a: '#4a6a5a', b: '#d0c8b0', c: '#3e4a3a' }, { a: '#7a4a5a', b: '#d8c8b8', c: '#4a3a40' }, { a: '#4a5a80', b: '#c8c4b8', c: '#3a3e50' },
  { a: '#a08048', b: '#e0d4bc', c: '#6a5030' }, { a: '#6a7a48', b: '#d4ccb0', c: '#4e4a30' }, { a: '#8a4a3a', b: '#d8c8a8', c: '#4a3428' },
];
const EARTH = [
  { a: '#6e6a48', b: '#5a4a36', c: '#5a4e3e' }, { a: '#7a6448', b: '#4e4a36', c: '#4a4036' }, { a: '#5e6448', b: '#6a5038', c: '#5e5444' }, { a: '#84765a', b: '#5a3e30', c: '#46443a' }, { a: '#6a5a50', b: '#56583e', c: '#54483a' },
];
const COMMON = [
  { a: '#6a7a50', b: '#cfc4a8', c: '#6a4a38' }, { a: '#8a5a40', b: '#c8bca0', c: '#4e4a3a' }, { a: '#5a6a80', b: '#d0c8b4', c: '#5a4a3a' }, { a: '#9a7a48', b: '#d4c8ac', c: '#5a5a40' },
  { a: '#7a5a70', b: '#cfc4b0', c: '#4a4038' }, { a: '#4e6e6a', b: '#c8bca4', c: '#6a5040' },
];

export const RECIPES = {
  // ---- guards
  'guard:armor': { base: 'man', parts: P('guards', 'plate', 'helm'), pick: [P('guards', 'g1', 'g2', 'g3', 'g4')], folk: 'any', moods: STERN },
  'guard:visor': { base: 'man', parts: P('guards', 'plate', 'closed') },
  'guard:captain': { base: 'man', parts: P('guards', 'captain', 'crest', 'cap'), dye: { skin: warm, hair: '#5a5048' }, eyes: 'grey', face: { rest: both('browDn', 0.4) } },
  'guard:traffic': { base: 'man', parts: [...P('guards', 'plate', 'helm', 'g3'), 'gents/traffic'], dye: { skin: '#c89070', hair: '#3a261a' }, eyes: 'brown', face: { rest: both('browDn', 0.3) } },

  // ---- palace and town
  'servant:servant': { base: 'man', parts: [...MAN, 'town/livery', 'town/cap'], pick: [P('men', 'plain', 'long', 'round', 'sharp', 'broad')], folk: 'any', moods: MOODS },
  'townsman:noble': { base: 'man', parts: [...MAN, 'town/noble'], pick: [MEN, P('men', 'slick', 'part', 'bob', 'town/beret', 'curls')], folk: 'any', pal: NOBLE, moods: MOODS },
  'townsman:gala': { base: 'man', parts: [...MAN, 'town/gala'], pick: [MEN, P('men', 'slick', 'town/beret', 'bob', 'part', 'curls')], folk: 'any', pal: JEWEL, moods: MOODS },
  'townsman:commoner': { base: 'man', parts: [...MAN, 'town/commoner'], pick: [[...MEN, 'men/old'], P('men', 'crop', 'shag', 'bowl', 'curls', 'part')], folk: 'any', pal: COMMON, moods: MOODS },
  'townsman:musician': { base: 'man', parts: [...MAN, 'town/musician', 'town/bandcap'], pick: [P('men', 'broad', 'plain', 'round', 'long', 'square')], folk: 'any', moods: MOODS },
  'townswoman:noble': { base: 'woman', parts: [...WOMAN, 'gowns/noble'], pick: [WOMEN, P('women', 'bun', 'lowbun', 'waves', 'bob', 'pony')], folk: 'any', pal: NOBLE, moods: MOODS },
  'townswoman:gala': { base: 'woman', parts: WOMAN, pick: [WOMEN, P('gowns', 'gala', 'gala2'), P('women', ['updo'], ['bun', 'gowns/circlet'], ['waves', 'gowns/circlet'], ['lowbun'])], variants: 10, folk: 'any', pal: JEWEL, moods: MOODS },
  'townswoman:commoner': { base: 'woman', parts: WOMAN, pick: [[...WOMEN, 'women/old'], P('gowns', 'commoner', 'commoner2'), P('women', 'plait', 'gowns/coif', 'lowbun', 'pony', 'bob')], folk: 'any', pal: COMMON, moods: MOODS },

  // ---- heralds and the mob
  'herald:herald': { base: 'man', parts: [...MAN, ...P('heralds', 'herald', 'rich', 'plumed')], dye: who_(warm, '#2e2018'), eyes: 'brown', face: { rest: { smileL: 0.3, browUpR: 0.3 } } },
  'herald:announcer': { base: 'man', parts: [...MAN, ...P('heralds', 'announcer', 'announce', 'bluecap')], dye: who_(light, '#5a5048'), eyes: 'grey', face: { rest: { smileL: 0.25, browUpR: 0.25 } } },
  'herald:trumpeter': { base: 'man', parts: [...MAN, ...P('heralds', 'livery', 'cap')], pick: [P('men', 'round', 'plain', 'square', 'broad', 'long')], folk: 'any', moods: MOODS },
  'villager:mob': { base: 'man', parts: MAN, pick: [P('heralds', 'lout', 'yokel', 'men/square', 'men/broad', 'men/old'), P('heralds', 'mob', 'mob2'), P('men', 'shag', 'heralds/cowl', 'bowl', 'crop')], folk: 'rustic', pal: EARTH, moods: [{ ...both('browDn', 0.6), ...both('frown', 0.4) }, { ...both('browDn', 0.5), sneer: 0.3 }] },
  'villager:farmer': { base: 'man', parts: [...MAN, 'heralds/mob2', 'heralds/straw'], pick: [P('heralds', 'yokel', 'men/round', 'men/plain')], folk: 'rustic', pal: EARTH, moods: MOODS },

  // ---- dwarves
  'dwarf:driver': { base: 'dwarf', parts: [...DWARF, ...P('dwarves', 'coach', 'driver', 'cap')], dye: who_('#cc9478', '#3a261a'), eyes: 'brown', face: { rest: both('smile', 0.25) } },
  'dwarf:smith': { base: 'dwarf', parts: ['dwarves/yoke', 'dwarves/smith'], pick: [P('dwarves', ['smith1', 'shag'], ['smith2', 'fringe'], ['smith3', 'kerchief'], ['smith1', 'kerchief'])], folk: 'dwarves', pal: EARTH, moods: MOODS },
  'dwarf:miner': { base: 'dwarf', parts: [...DWARF, 'dwarves/miner', 'dwarves/lamp'], pick: [P('dwarves', 'smith1', 'smith2', 'smith3')], folk: 'dwarves', pal: EARTH, moods: MOODS },

  // ---- factory elves
  'elf:hazmat': { base: 'small', parts: P('elves', 'hazmat', 'hood') },
  'elf:worker': { base: 'small', parts: [...SMALL, ...P('elves', 'worker', 'cap')], pick: [P('elves', 'elf1', 'elf2', 'elf3')], folk: 'elves', vary: { a: ['#4e5e7c', '#56607a', '#46586a', '#5a5e74'] }, moods: MOODS },
  'jerome:clerk': { base: 'small', parts: [...SMALL, ...P('elves', 'jerome', 'clerk', 'clerkcap')], dye: who_(fair, '#6a4a30'), eyes: 'grey', face: { rest: { ...both('frown', 0.2), browUpL: 0.2 } } },

  // ---- named women
  'reporter:gala': { base: 'woman', parts: [...WOMAN, ...P('ladies', 'reporter', 'gown', 'updo')], dye: who_(light, '#c8a060'), eyes: 'green', face: { rest: both('smile', 0.45) } },
  'maiden:jill': { base: 'woman', parts: [...WOMAN, ...P('ladies', 'jill', 'dress1', 'crownbraid')], dye: who_(fair, '#b08a48'), eyes: 'blue', face: { rest: both('smile', 0.3) } },
  'maiden:maiden': { base: 'woman', parts: [...WOMAN, ...P('ladies', 'molly', 'dress2', 'wimple')], dye: who_(light, '#6a4428'), eyes: 'hazel', face: { rest: both('smile', 0.25) } },
  'maiden:maiden2': { base: 'woman', parts: [...WOMAN, 'women/heart', ...P('ladies', 'dress3', 'loose')], dye: who_(warm, '#3a2418'), eyes: 'brown', face: { rest: both('smile', 0.25) } },
  'priscilla:uniform': { base: 'woman', parts: [...WOMAN, ...P('ladies2', 'priscilla', 'uniform', 'cap')], dye: who_(fair, '#a85a2a'), eyes: 'green', face: { rest: both('smile', 0.4) } },
  'beauty:gown': { base: 'woman', parts: [...WOMAN, 'women/plain', ...P('ladies2', 'royal', 'tiara')], dye: who_(fair, '#c8a458'), eyes: 'blue' },
  'witch:witch': { base: 'woman', parts: [...WOMAN, ...P('ladies2', 'witch', 'robe', 'hat')], eyes: 'hazel', pal: [{ skin: '#a8a880', hair: '#2a2624', a: '#3a3040' }, { skin: '#b8a48c', hair: '#8a8680', a: '#3a4030' }, { skin: '#b0a488', hair: '#6a2a1a', a: '#4a2e30' }], face: { rest: { smileL: 0.4, browDnR: 0.3 } } },

  // ---- children and tiny guests
  'redhood:hood': { base: 'small', parts: [...SMALL, ...P('kids', 'girl', 'redhood', 'hood')], dye: who_(fair, '#7a4a28'), eyes: 'brown', face: { rest: both('smile', 0.3) } },
  'kid:hansel': { base: 'small', parts: [...SMALL, ...P('kids', 'boy', 'hansel', 'hat')], dye: who_(fair, '#b08a48'), eyes: 'blue', face: { rest: both('smile', 0.3) } },
  'kid:gretel': { base: 'small', parts: [...SMALL, ...P('kids', 'girl', 'gretel', 'braids')], dye: who_(fair, '#b08a48'), eyes: 'blue', face: { rest: both('smile', 0.3) } },
  'tiny:tom': { base: 'man', parts: [...MAN, 'men/round', 'town/gala', 'town/beret'], dye: { ...who_(light, '#6a4024'), a: '#2e7a4a', b: '#e0c060', c: '#d8ccb0' }, eyes: 'green' },
  'tiny:thumbelina': { base: 'woman', parts: [...WOMAN, 'women/heart', 'gowns/gala', 'women/bun', 'gowns/circlet'], dye: { ...who_(fair, '#d0aa60'), a: '#d87aa0', b: '#f0d8e0' }, eyes: 'blue', face: { rest: both('smile', 0.4) } },

  // ---- broad folk
  'doris:barmaid': { base: 'stout', parts: [...STOUT, ...P('stout', 'doris', 'barmaid', 'updo')], dye: who_('#c89070', '#5a3420'), eyes: 'brown', face: { rest: { smileL: 0.3, browUpR: 0.25 } } },
  'muffinman:baker': { base: 'stout', parts: [...STOUT, ...P('stout', 'baker', 'bakercoat', 'toque')], dye: who_('#d49a80', '#5a3a24'), eyes: 'brown', face: { rest: both('smile', 0.45) } },
  'chef:chef': { base: 'stout', parts: [...STOUT, ...P('stout', 'chef', 'chefcoat', 'toque2')], dye: who_('#c48a6c', '#2e2018'), eyes: 'dark', face: { rest: both('browDn', 0.3) } },
  'henchman:suit': { base: 'stout', parts: [...STOUT, 'stout2/suit'], pick: [P('stout2', ['thug1', 'crop'], ['thug2'])], folk: 'any', face: { rest: both('frown', 0.3) } },
  'lord:finery': { base: 'stout', parts: [...STOUT, ...P('stout2', 'lord', 'finery', 'quiff')], dye: who_('#d8a088', '#b8b4ac'), eyes: 'blue' },
  'lord:undies': { base: 'stout', parts: [...STOUT, ...P('stout2', 'lord', 'undies', 'quiff')], dye: who_('#d8a088', '#b8b4ac'), eyes: 'blue', face: { rest: { ...both('browIn', 0.5), ...both('frown', 0.3) } } },
  'cyclops:doorman': { base: 'stout', parts: P('stout2', 'cyclops', 'doorman'), eyes: 'hazel', face: { rest: { ...both('frown', 0.3), browDnL: 0.3 } } },

  // ---- named men and rogues
  'kyle:chauffeur': { base: 'man', parts: ['men/yoke', ...P('gents', 'kyle', 'chauffeur', 'slick')], dye: who_(warm, '#241a14'), eyes: 'brown', face: { rest: both('smile', 0.3) } },
  'cedric:servant': { base: 'man', parts: [...MAN, ...P('gents', 'cedric', 'livery', 'cap')], dye: who_(light, '#7a4a28'), eyes: 'hazel' },
  'heir:finery': { base: 'man', parts: [...MAN, ...P('gents', 'heir', 'finery'), 'men/bob'], dye: who_(light, '#6a4428'), eyes: 'blue' },
  'heir:undies': { base: 'man', parts: [...MAN, ...P('gents', 'heir', 'undies'), 'men/bob'], dye: who_(light, '#6a4428'), eyes: 'blue', face: { rest: { ...both('browIn', 0.5), ...both('frown', 0.3) } } },
  'hook:captain': { base: 'man', parts: ['men/yoke', ...P('rogues', 'hook', 'captain', 'tricorn')], dye: who_(light, '#1e1816'), eyes: 'brown', face: { rest: { smileL: 0.4, browUpR: 0.3 } } },
  'pirate:pirate': { base: 'man', parts: [...MAN, 'rogues/pirate'], pick: [P('rogues', ['salt', 'bandana'], ['salt2', 'tricorn2'], ['salt', 'tricorn2'], ['salt2', 'bandana'])], folk: 'rustic',
    pal: [{ a: '#4a3a30', b: '#7a2a2a', c: '#8a2a2a' }, { a: '#3a3a44', b: '#2e3e6a', c: '#6a5a2a' }, { a: '#5a3a2a', b: '#3a5a4a', c: '#3a5a4a' }], moods: STERN },
  'horseman:horseman': { base: 'man', parts: ['rogues/horseman'], top: 0.8 },
};
