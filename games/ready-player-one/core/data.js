// Cast, foes, gear and abilities.
const T3 = (a, b = a, c = '#40c0ff', hair = a) => ({ 1: a, 2: b, 3: c, 4: hair });
const suit = (c, pat = 0, o = {}) => ({ top: [c, pat], legs: [c, pat], sleeves: [c, pat], arms: [c, pat], boots: ['#1a1a1a'], ...o });
const casual = (top, legs, o = {}) => ({ top, legs, sleeves: top, ...o });

// ---------------------------------------------------------------- the hero's wardrobe
export const OUTFITS = {
  wade: { body: 'parzival', dress: casual(['#5c544a', 10], '#6e5236', { arms: ['#5c544a', 10], boots: '#3a3028' }), cover: 1, gear: ['coat'], tint: T3('#4e4a40', '#34302a') },
  wade0: { body: 'parzival', dress: casual('#5a5048', '#6a5038', { arms: '#5a5048' }), cover: 1 },
  indent: { body: 'parzival', dress: suit('#6a6e74'), cover: 1 },
  bryce: { body: 'parzival', dress: casual('#2a3a5a', '#20242c', { arms: '#2a3a5a' }), cover: 1, gear: ['coat'], tint: T3('#1c1c22') },
  noob: { body: 'parzival', dress: casual('#1c1c1e', '#34466a', { boots: '#2a2018' }), gear: ['harness'], tint: T3('#6a4426') },
  tee: { body: 'parzival' },
  plate: { body: 'parzival', dress: suit('#70767e', 4), cover: 1, gear: ['plate'], tint: T3('#c8d0da', '#b08a40') },
  hale: { body: 'parzival', dress: suit('#2a3038', 6), cover: 1, glow: '#40c0ff', gear: ['power'], tint: T3('#5a6676', '#22282f', '#40c0ff') },
  barbarian: { body: 'parzival', dress: { top: ['#5a3a20', 3], legs: ['#4a3020', 3], boots: '#2a1a10', arms: ['#5a3a20', 3] }, gear: ['horns', 'harness'], tint: T3('#8a8a90', '#c0a040') },
  knight: { body: 'parzival', dress: suit('#808890', 4), cover: 1, gear: ['plate', 'tabard', 'crown'], tint: T3('#b8bcc4', '#c8a040') },
  anorak: { body: 'parzival', dress: suit('#101014'), cover: 1, gear: ['robe'], tint: T3('#121216', '#b0b8c8') },
  banzai: { body: 'parzival', dress: casual('#8a8c90', '#8a8c90', { arms: '#8a8c90', boots: '#e8e8e8' }), cover: 1, gear: ['bowtie', 'belt'], tint: T3('#202020', '#c0c0c0') },
  lightman: { body: 'parzival', dress: casual('#6a7a8a', '#34486a') },
  paper: { body: 'parzival', dress: suit('#d8d4c8'), cover: 1, gear: ['plate'], tint: T3('#e8e4d8', '#c8c0b0') },
};


// Looks other players can pick.
export const SKINS = [
  { name: 'Parzival', ...OUTFITS.hale },
  { name: 'Chrome Knight', body: 'civm5', dress: suit('#70767e', 4), cover: 1, gear: ['plate', 'cape'], tint: T3('#c0c8d0', '#802020') },
  { name: 'Ronin', body: 'daito', dress: suit('#202020'), cover: 1, gear: ['samurai', 'kabuto'], tint: T3('#1c3a6a', '#d0a040') },
  { name: 'Ranger', body: 'civf4', dress: suit('#2a3a2a', 3), cover: 1, gear: ['vest', 'hood', 'cape'], tint: T3('#2e4a2e', '#a08040') },
  { name: 'Archmage', body: 'teacher', dress: suit('#301850'), cover: 1, gear: ['robe', 'wizardhat'], beardLen: 0.16, beard: '#a0a0a0', tint: T3('#3a1c6a', '#d0b050') },
  { name: 'Netrunner', body: 'civf5', dress: suit('#181820', 6), cover: 1, glow: '#ff30c0', gear: ['visor', 'power'], tint: T3('#ff30c0', '#181820', '#30e0ff') },
  { name: 'Half-Orc', body: 'rick', w: 1.15, h: 1.08, dress: { skin: '#5a7a40', top: ['#4a3020', 3], legs: ['#3a2a20', 3], boots: '#201810' }, gear: ['tusks', 'harness'], tint: T3('#4a3020') },
  { name: 'Android', body: 'parzival', hide: ['droid', '#c8ccd4', '#c02020'], mask: 1, glow: '#40c0ff', gear: ['android'], tint: T3('#c8ccd4', '#c02020') },
];

// ---------------------------------------------------------------- cast
const C = (name, color, look) => ({ name, color, look });
export const CAST = {
  me: C('Parzival', '#7fd0ff'),
  wade: C('Wade', '#e0c8a0'),
  narr: C('', '#c8c8c8'),
  sys: C('OASIS', '#ffd060'),
  aech: C('Aech', '#ffb060', { body: 'aech', h: 1.06, w: 1.1, mood: 'happy', dress: casual('#7a2c22', '#2e2e34', { arms: '#2e2a28', boots: '#2a201a' }), cover: 1, gear: ['harness'], tint: T3('#4a3424'), hold: 'axe' }),
  helen: C('Helen', '#ffb060', { body: 'helen', w: 1.14, mood: 'happy', dress: { top: '#1c1c1e', sleeves: '#1c1c1e', boots: '#2a2a2a' }, emblem: 'star' }),
  art3mis: C('Art3mis', '#ff80b0', { body: 'art3mis', w: 1.08, mood: 'wry', dress: { top: ['#46587a', 2], sleeves: ['#46587a', 2], arms: ['#2c3444', 2], legs: ['#262a32', 0, 0.6], boots: ['#17171c', 0, 0.45], hands: ['#17171c', 0, 0.6], hair: '#16161c' }, cover: 1, gear: ['vest'], tint: T3('#56688a', '#b0b8c8'), hold: 'blaster', holdL: 'blaster' }),
  sam: C('Samantha', '#ff80b0', { body: 'art3mis', w: 1.08, mark: 1, mood: 'warm', dress: casual(['#6a7a9a', 10], '#2c3448', { hair: '#1c1816', arms: ['#6a7a9a', 10], boots: '#3a2a22' }), cover: 1 }),
  daito: C('Daito', '#ff7060', { body: 'daito', h: 1.05, mood: 'stern', dress: suit('#1e1e24'), cover: 1, gear: ['samurai'], tint: T3('#26262e', '#a82020'), hold: 'katana' }),
  shoto: C('Shoto', '#ffd070', { body: 'daito', h: 0.88, w: 0.95, mood: 'warm', dress: suit('#1e2434'), cover: 1, gear: ['samurai'], tint: T3('#2a3c66', '#c8a040'), hold: 'katana' }),
  shoto2: C('Shoto', '#ffd070', { body: 'daito', h: 0.9, w: 0.95, mood: 'sad', dress: suit('#d8d8d4'), cover: 1, gear: ['robe2'], tint: T3('#ccccc8', '#303034') }),
  irok: C('I-r0k', '#a0e060', { body: 'civm', h: 1.1, w: 1.15, dress: suit('#3a4a2a', 6), cover: 1, gear: ['power', 'mohawk'], tint: T3('#6a7a40', '#2a2a20', '#60ff60'), hold: 'plasmarifle' }),
  anorak: C('Anorak', '#c0c8ff', { body: 'halliday', h: 1.06, dress: suit('#141418'), cover: 1, gear: ['robe'], tint: T3('#18181e', '#b8b8c8'), hold: 'staff' }),
  halliday: C('James Halliday', '#c0c8ff', { body: 'halliday', w: 0.94, mood: 'wry', dress: casual('#222226', '#5a6e90', { arms: '#222226' }), gear: ['glasses'], emblem: 'invader' }),
  jim: C('Young Jim', '#c0c8ff', { body: 'kid', mood: 'happy', dress: casual('#b04a38', '#7a5634', { arms: '#b04a38' }) }),
  og: C('Ogden Morrow', '#90e0a0', { body: 'og', w: 1.1, mood: 'happy', dress: casual('#34405a', '#3a4a6a', { hair: '#a8a49e' }), gear: ['specs'], beard: '#8c8882' }),
  ogw: C('The Great and Powerful Og', '#90e0a0', { body: 'og', w: 1.1, mood: 'happy', dress: suit('#e4e4ec', 0, { hair: '#c0c0c0' }), cover: 1, gear: ['robe'], beard: '#a4a4a4', tint: T3('#d8d8e0', '#c0a048'), hold: 'staff' }),
  ogr: C('Ogden Morrow', '#90e0a0', { body: 'og', w: 1.1, mood: 'happy', dress: suit('#7a2e2e', 9, { hair: '#a8a49e', boots: '#f0d0dc' }), cover: 1, gear: ['bathrobe', 'specs'], beard: '#8c8882', tint: T3('#8a3434', '#3a5a3a') }),
  sorrento: C('Nolan Sorrento', '#ff5040', { body: 'sorrento', mood: 'smug', dress: suit('#1a2a56', 0, { boots: '#101018' }), cover: 1, trim: '#2c4080', gear: ['epaulettes'] }),
  sorrento2: C('Nolan Sorrento', '#ff5040', { body: 'sorrento' }),
  acererak: C('Acererak', '#ff4030', { body: 'parzival', h: 1.15, hideBody: 1, gear: ['lich', 'robe', 'crown'], tint: T3('#2a1030', '#c0a040') }),
  gilmore: C('Mrs. Gilmore', '#f0c0e0', { body: 'gilmore', mood: 'warm', dress: { hair: ['#c4c0bc', 0, 0.7, 0, 0.85] }, gear: ['specs'] }),
  alice: C('Aunt Alice', '#c09080', { body: 'civf5', mood: 'angry', dress: casual('#6e5a6e', '#3e4250') }),
  rick: C('Rick', '#c09080', { body: 'rick', w: 1.12, mood: 'stern', dress: casual('#c8c6bc', '#3e3e34') }),
  miller: C('Mr. Miller', '#c0b090', { body: 'elder', dress: casual(['#6a4a3a', 9], '#3e4048', { arms: ['#6a4a3a', 9] }), cover: 1, gear: ['cap'], tint: T3('#7a2a20') }),
  loretta: C('Loretta', '#f0d0a0', { body: 'civf' }),
  todd: C('Todd13', '#e0e060', { body: 'civm5', mood: 'smug', dress: suit('#b8962a', 6), cover: 1, glow: '#ffe040', gear: ['power', 'shades'], tint: T3('#c8a030', '#202020', '#ffe040') }),
  avenovich: C('Mr. Avenovich', '#d0b080', { body: 'gardener', w: 1.12, mood: 'happy', dress: casual(['#7a6448', 10], '#4a443c', { arms: ['#7a6448', 10] }), cover: 1, gear: ['specs'] }),
  ciders: C('Mr. Ciders', '#d0b080', { body: 'teacher' }),
  rank: C('Ms. Rank', '#d0b080', { body: 'rank', mood: 'stern', gear: ['specs'] }),
  max: C('Max', '#60e0ff', { body: 'civm4', mood: 'smug', dress: suit('#141414', 0, { hair: '#d8d8d8' }), cover: 1, gear: ['shades'], holo: 1 }),
  kira: C('Kira Morrow', '#e0a0ff', { body: 'civf3', dress: casual('#4a2a6a', '#2a2a30') }),
  leucosia: C('Leucosia', '#e0a0ff', { body: 'civf3', dress: suit('#4a2a7a'), cover: 1, gear: ['robe', 'ears'], tint: T3('#5a3a8a', '#d0d0e0') }),
  news: C('Newsfeed', '#ffffff', { body: 'suit' }),
  nash: C('Edgar Nash', '#c0c0c0', { body: 'civm3', mood: 'smug', gear: ['glasses'] }),
  howie: C('Howie', '#c0e080', { body: 'kid', h: 1.15 }),
  jennifer: C('Jennifer', '#c0e080', { body: 'civf2' }),
  teacher: C('Biology teacher', '#c0e080', { body: 'gardener' }),
  falken: C('Professor Falken', '#c0e080', { body: 'elder', gear: ['specs'] }),
  wopr: C('WOPR', '#60ff90'),
  sixer: C('Sixer', '#ff6050', { body: 'sixer', h: 1.08, w: 1.12, dress: suit('#16244a', 6), cover: 1, glow: '#ff3020', gear: ['power', 'visor'], tint: T3('#1c2c5a', '#101830', '#ff3020'), hold: 'rifle' }),
  recruiter: C('Clan recruiter', '#c0c0c0', { body: 'civm3', mood: 'happy', dress: suit('#5a2020', 4), cover: 1, gear: ['plate', 'tabard'], tint: T3('#909090', '#a02020') }),
  sponsor: C('Sponsor rep', '#c0c0c0', { body: 'civf3', mood: 'happy', dress: casual('#6a1e4e', '#1c1c24', { arms: '#6a1e4e' }), cover: 1 }),
  recept: C('Receptionist', '#a0b0d0', { body: 'suitf', mood: 'happy', dress: suit('#1a2a56') }),
  nancy: C('Nancy', '#a0b0d0', { body: 'civf', dress: casual('#1a2a56', '#1a2a56') }),
  johnny: C('Orientation host', '#a0b0d0', { body: 'suit' }),
  trevor: C('Impatient barbarian', '#c0c0c0', { body: 'civm5', mood: 'angry', dress: { top: ['#5a3a20', 3], legs: ['#4a3020', 3] }, gear: ['horns'], tint: T3('#888') }),
  caller: C('IOI customer', '#c0c0c0'),
  cop: C('IOI credit officer', '#ff6050', { body: 'sixer', dress: suit('#202428', 6), cover: 1, gear: ['power', 'helm'], tint: T3('#2a2e34', '#ff3020') }),
  clerk: C('Clerk', '#ff60c0', { body: 'civm4', dress: { hair: '#e02878' }, gear: ['mohawk'], tint: T3('#e02878') }),
  doorman: C('Doorman', '#c0c0c0', { body: 'parzival', h: 1.2, w: 1.2, hide: ['droid', '#808890', '#202020'], mask: 1, bulk: 0.015, glow: '#40c0ff', gear: ['android'], tint: T3('#808890', '#202020') }),
  klingon: C('Klingon bartender', '#c0c0c0', { body: 'civf4', w: 1.08, h: 1.05, mood: 'stern', dress: { ...suit('#3e342c', 4), skin: ['#7a5040', 0, 0.6, 0, 0.6], hair: '#1a1410' }, cover: 1, gear: ['longhair', 'vest'], tint: T3('#4a4038', '#a08a60', 0, '#1a1410') }),
  sage: C('Wise man', '#e0d0a0', { body: 'elder', dress: suit('#6a5a40', 0, { hair: '#d0d0d0' }), cover: 1, gear: ['robe2'], beardLen: 0.16, beard: '#a8a8a8', tint: T3('#8a7a60', '#d0d0d0') }),
  patsy: C('Patsy', '#d0c0a0', { body: 'civm2', h: 0.92, dress: suit('#6a5a48', 7), cover: 1, gear: ['pack', 'hood'], tint: T3('#6a5a40') }),
  guard: C('Castle guard', '#d0c0a0', { body: 'civm', dress: suit('#707070', 4), cover: 1, gear: ['helm', 'tabard'], tint: T3('#808890', '#a02020'), hold: 'spear' }),
  ni: C('Knight of Ni', '#d0c0a0', { body: 'civm', h: 1.6, dress: suit('#303030', 4), cover: 1, gear: ['plate', 'horns'], tint: T3('#404448', '#6a5a40') }),
  cook: C('Pizza cook', '#c0c0c0', { body: 'civm4', mood: 'happy', dress: casual('#e0e0e0', '#303030'), gear: ['cap'], tint: T3('#c02020') }),
  neighbour: C('Neighbour', '#c0c0c0', { body: 'teacher', mood: 'happy', hold: 'rake' }),
  lawyer: C('Lawyer', '#c0c0c0', { body: 'suit' }),
  wizard: C('Sage Morden', '#c0a0ff', { body: 'elder', dress: suit('#203060', 0, { hair: '#d8d8d8' }), cover: 1, gear: ['robe', 'wizardhat'], beardLen: 0.16, beard: '#a8a8a8', tint: T3('#203870', '#d0b050'), hold: 'staff' }),
  herald: C('Gunter Herald', '#ffd060', { body: 'civf4', mood: 'warm', dress: suit('#5a4020', 3), cover: 1, gear: ['tabard', 'cape'], tint: T3('#7a1c1c', '#e0b050') }),
  merchant: C('Quartermaster', '#ffd060', { body: 'gardener', mood: 'wry', dress: casual('#5e4426', '#3a3028', { hair: '#8a4a28' }), gear: ['harness'], tint: T3('#5a3a20') }),
  young_og: C('Young Og', '#90e0a0', { body: 'civm3', w: 1.15, mood: 'happy', gear: ['specs'], beard: '#3a2a20', beardLen: 0.012 }),
  young_jim: C('Young Halliday', '#c0c8ff', { body: 'halliday', h: 0.95, gear: ['glasses'] }),
};

// Ambient crowds: a handful of fixed variants each, so geometry is shared.
const PAL = ['#7a2a2a', '#2a4a7a', '#3a6a3a', '#6a5a2a', '#4a2a6a', '#555a60', '#8a5a30', '#2a6a6a'];
const BOD = ['civm', 'civf', 'civm3', 'civf3', 'civm4', 'civf4', 'civm5', 'civf5'];
const mk = (n, f) => Array.from({ length: n }, (_, i) => f(i, BOD[i % BOD.length], PAL[i % 8], PAL[(i * 3 + 1) % 8]));
export const CROWDS = {
  civ: mk(6, (i, b, c) => ({ body: b, dress: i % 2 ? { top: c, sleeves: c } : {} })),
  teen: mk(6, (i, b, c) => ({ body: b, h: 0.95, dress: { top: c, sleeves: c, legs: '#34486a' } })),
  student: mk(8, (i, b, c, d) => ({ body: b, h: 0.96, dress: { top: c, sleeves: c, legs: '#2a3040', ...(i % 3 === 0 ? { hair: ['#c04080', '#4080c0', '#e0c060'][i % 3] } : {}) }, gear: i % 4 === 1 ? ['ears'] : i % 4 === 2 ? ['cap'] : [], tint: T3(d) })),
  poor: mk(6, (i, b) => ({ body: b, dress: casual(['#4a443c', '#3c4044', '#54483c'][i % 3], '#33302c', { arms: '#44403a' }), cover: 1, gear: i % 2 ? ['beanie'] : ['coat'], tint: T3(['#3a3630', '#5a3028', '#2c3440'][i % 3]) })),
  adventurer: [...SKINS.slice(1), ...mk(5, (i, b, c, d) => ({ body: b, dress: suit(d, [4, 3, 0, 6, 2][i]), cover: 1, gear: [['plate'], ['harness', 'hood'], ['robe', 'hood'], ['power'], ['vest', 'cape']][i], tint: T3(c, '#b0a080', '#40ff80'), glow: '#40ff80' }))],
  punk: mk(6, (i, b, c) => ({ body: b, dress: suit('#1a1a22', i % 2 ? 6 : 3, { hair: ['#ff3080', '#30e0ff', '#a0ff30'][i % 3] }), cover: 1, glow: ['#ff3080', '#30e0ff', '#a0ff30'][i % 3], gear: [['mohawk'], ['visor'], ['shades', 'coat']][i % 3], tint: T3(['#ff3080', '#30e0ff', '#602080'][i % 3]) })),
  sixer: [CAST.sixer.look],
  indent: mk(4, (i, b) => ({ body: b, dress: suit('#6a6e74'), cover: 1 })),
  peasant: mk(4, (i, b) => ({ body: b, dress: suit(['#5a4a38', '#4a4436'][i % 2], 7), cover: 1, gear: i % 2 ? ['hood'] : [], tint: T3('#4a4030') })),
  raker: mk(2, (i, b, c) => ({ body: b, dress: { top: c, sleeves: c } })),
  suitf: [CAST.recept.look],
  cat: [{ model: 'cat', tint: T3('#c08040', '#e0c0a0', '#60ff60'), s: 1.2 }, { model: 'cat', tint: T3('#303030', '#505050', '#ffd040'), s: 1.2 }, { model: 'cat', tint: T3('#d0d0d0', '#ffffff', '#40a0ff'), s: 1.2 }],
};

// ---------------------------------------------------------------- foes
// hp and dmg are multiples of the baseline for the player's level. ai: melee, brute, ranged, caster, swarm, boss
const F = (name, ai, hp, dmg, look, o = {}) => ({ name, ai, hp, dmg, look, speed: 5, r: 0.5, ...o });
const M = (model, a, b, c, s = 1, o = {}) => ({ model, tint: Object.fromEntries([[1, a], [2, b], [3, c]].filter(t => t[1])), s, ...o });
const skin = (c, pat = 0) => ({ skin: [c, pat], top: [c, pat], sleeves: [c, pat], arms: [c, pat], hands: [c, pat] });
export const FOES = {
  kobold: F('Kobold', 'swarm', 0.6, 0.6, { body: 'parzival', h: 0.7, hide: ['scales', '#a04a28', '#4a3020'], mask: 1, gear: ['snout', 'tail'], tint: T3('#a04a28'), hold: 'dagger' }, { speed: 6 }),
  orc: F('Orc', 'melee', 1.2, 1, { body: 'rick', h: 1.08, w: 1.2, dress: { ...skin('#56703a'), top: ['#4a3020', 3], legs: ['#3a2a20', 3] }, cover: 1, gear: ['tusks', 'harness'], tint: T3('#4a3020'), hold: 'axe' }),
  shaman: F('Orc shaman', 'caster', 0.8, 1, { body: 'civm', dress: { ...suit('#4a2a4a'), skin: '#56703a' }, cover: 1, gear: ['tusks', 'robe2', 'horns'], tint: T3('#4a2a4a', '#c0b090'), hold: 'staff' }, { col: 'venom' }),
  wolf: F('Dire wolf', 'swarm', 0.7, 0.8, M('wolf', '#5a5650', '#8a847a', '#ffc040', 1.3), { speed: 8, r: 0.7 }),
  skeleton: F('Skeleton', 'melee', 0.9, 0.9, { body: 'parzival', hideBody: 1, gear: ['skeleton'], hold: 'sword' }),
  zombie: F('Zombie', 'melee', 1.3, 1, { body: 'civm', dress: { skin: '#7a8a6a', top: ['#4a4438', 7], legs: ['#3a3830', 7] }, pose: 'zombie' }, { speed: 3 }),
  mummy: F('Mummy', 'brute', 2, 1.3, { body: 'civm', dress: { ...suit('#b0a080', 7), skin: ['#b0a080', 7], hands: ['#b0a080', 7] }, cover: 1, pose: 'zombie' }, { speed: 3.2 }),
  gargoyle: F('Gargoyle', 'brute', 2.2, 1.2, { body: 'parzival', h: 1.2, hide: ['stone', '#5a5a60', '#5a5a60'], mask: 1, bulk: 0.02, glow: '#ff6020', gear: ['golem', 'wings', 'bullhorns'], tint: T3('#5a5a60', '#5a5a60', '#ff6020') }),
  asp: F('Giant asp', 'swarm', 0.6, 0.9, M('snake', '#5a6a2a', '#b0a060', '#ffd020', 1.5), { speed: 6 }),
  spider: F('Giant spider', 'swarm', 0.8, 0.8, M('spider', '#2a2428', '#3a3034', '#ff3030', 0.9), { speed: 7, r: 0.9 }),
  troll: F('Troll', 'brute', 3, 1.5, { body: 'parzival', h: 1.6, w: 1.25, hide: ['flesh', '#5a6a50', '#4a3424'], mask: 1, bulk: 0.05, gear: ['brute', 'kilt'], tint: T3('#5a6a50', '#4a3424'), hold: 'club' }, { speed: 4.5, r: 0.9 }),
  golem: F('Stone golem', 'brute', 3.5, 1.5, { body: 'parzival', h: 1.6, w: 1.15, hide: ['stone', '#6a645a', '#6a645a'], mask: 1, bulk: 0.03, glow: '#40c0ff', gear: ['golem'], tint: T3('#7a746a') }, { speed: 3.5, r: 0.9 }),
  cyclops: F('Cyclops', 'boss', 12, 1.6, { body: 'parzival', h: 2.4, w: 1.2, hide: ['flesh', '#a07a5c', '#5a3a24'], mask: 1, bulk: 0.04, gear: ['cyclops', 'kilt'], tint: T3('#a07a5c', '#5a3a24'), hold: 'club' }, { speed: 5, r: 1.4, moves: ['slam', 'charge', 'quake'] }),
  minotaur: F('Minotaur', 'brute', 2.6, 1.4, { body: 'parzival', h: 1.4, w: 1.25, hide: ['fur', '#4a3020', '#3a2618'], mask: 1, bulk: 0.03, gear: ['minotaur', 'kilt'], tint: T3('#4a3020', '#6a1c14'), hold: 'axe' }, { r: 0.8 }),
  ninja: F('Shadow ninja', 'swarm', 0.8, 1, { body: 'daito', dress: suit('#15151a', 7, { hands: '#15151a' }), cover: 1, gear: ['hood', 'visor'], tint: T3('#15151a'), hold: 'katana' }, { speed: 8 }),
  blob: F('Slime', 'swarm', 0.6, 0.7, M('blob', '#40c060', 0, 0, 0.9), { speed: 4, r: 0.7 }),
  wraith: F('Wraith', 'caster', 1, 1.1, M('wraith', '#1c2030', 0, '#60c0ff', 1.1, { hover: 0.4 }), { col: 'frost' }),
  grue: F('Grue', 'boss', 11, 1.5, M('grue', '#2a2630', 0, '#ff3020', 1.7, { hover: 0.2 }), { r: 1.6, col: 'shadow', moves: ['nova', 'rain', 'summon'], adds: 'wraith' }),
  bat: F('Cave bat', 'swarm', 0.5, 0.6, M('bat', '#4a3636', '#5a3a3a', '#ff3020', 1.2, { hover: 1.6 }), { speed: 8 }),
  thief: F('Thief', 'melee', 1, 1.1, { body: 'civm2', dress: suit('#2a2a2a', 3), cover: 1, gear: ['hood', 'cape'], tint: T3('#2a2a2e'), hold: 'dagger' }, { speed: 7 }),
  masterthief: F('The Thief', 'boss', 10, 1.4, { body: 'civm2', h: 1.1, dress: suit('#2a1a2a', 3), cover: 1, gear: ['hood', 'cape'], tint: T3('#3a1a3a'), hold: 'sword' }, { speed: 8, moves: ['charge', 'volley', 'summon'], adds: 'thief', col: 'shadow' }),
  thug: F('Fratelli thug', 'melee', 1, 0.9, { body: 'civm', w: 1.15, dress: casual('#5a5a5a', '#2a2a2a') }),
  ganker: F('Player killer', 'melee', 1.2, 1.1, { body: 'civm', dress: suit('#301818', 3), cover: 1, gear: ['plate', 'horns'], tint: T3('#3a3a3a', '#a01818'), hold: 'sword' }, { speed: 6 }),
  ganger: F('Street ganger', 'ranged', 0.9, 0.9, { body: 'civm2', dress: suit('#202028', 6), cover: 1, glow: '#ff30c0', gear: ['mohawk', 'visor'], tint: T3('#ff30c0'), hold: 'blaster' }, { col: 'neon' }),
  drone: F('Security drone', 'ranged', 0.9, 0.8, M('drone', 0, 0, '#ff3020', 1.3, { hover: 2 }), { col: 'rage', speed: 6 }),
  guard: F('Tyrell guard', 'ranged', 1.4, 1, { body: 'sixer', dress: suit('#2a2622', 6), cover: 1, gear: ['power', 'helm'], tint: T3('#4a4038', '#c08030'), hold: 'rifle' }, { col: 'fire' }),
  sixer: F('Sixer', 'ranged', 1.1, 1, CAST.sixer.look, { col: 'storm' }),
  sixerb: F('Sixer vanguard', 'melee', 1.5, 1.2, { ...CAST.sixer.look, hold: 'sword', h: 1.15 }, { speed: 6 }),
  sixerm: F('Sixer mage', 'caster', 1, 1.2, { body: 'sixer', dress: suit('#16244a'), cover: 1, gear: ['robe', 'hood'], tint: T3('#16244a', '#c0c0c0'), hold: 'staff' }, { col: 'storm' }),
  sixerc: F('Sixer commander', 'boss', 8, 1.4, { ...CAST.sixer.look, h: 1.3, w: 1.3, gear: ['power', 'visor', 'cape'], tint: T3('#2a3a7a', '#c0a040', '#ff3020'), hold: 'plasmarifle' }, { r: 0.8, col: 'storm', moves: ['volley', 'rain', 'charge', 'summon'], adds: 'sixer' }),
  raider: F('Sixer raider', 'ranged', 1, 1, { ...CAST.sixer.look, gear: ['power', 'visor', 'jetpack'] }, { col: 'storm' }),
  snowdog: F('Snow dog', 'swarm', 0.9, 1, M('wolf', '#d8dce4', '#ffffff', '#40c0ff', 1.4), { speed: 8, r: 0.8 }),
  priest: F('Priest of Syrinx', 'caster', 1.1, 1.1, { body: 'civm', dress: suit('#5a1010'), cover: 1, gear: ['robe', 'hood'], tint: T3('#6a1010', '#d0b050'), hold: 'staff' }, { col: 'rage' }),
  lich: F('Acererak', 'boss', 8, 1.4, CAST.acererak.look, { col: 'rage', moves: ['nova', 'rain', 'volley', 'summon'], adds: 'skeleton' }),
  evileye: F('Watcher', 'caster', 1.4, 1.1, M('eye', '#6a3a5a', 0, '#ff40ff', 1, { hover: 2 }), { col: 'shadow', r: 0.9 }),
  redDragon: F('Red Dragon of Greyhawk', 'boss', 14, 1.6, M('dragon', '#8a1c10', '#c08040', '#ffb020', 1.4), { r: 4.5, speed: 6, col: 'fire', moves: ['breath', 'slam', 'rain', 'quake'] }),
  blackDragon: F('The Black Dragon', 'boss', 18, 1.5, M('dragon', '#2c2a36', '#6a3a80', '#c060ff', 1.5), { r: 5, speed: 6, col: 'shadow', moves: ['breath', 'rain', 'nova', 'quake'] }),
  bytor: F('By-Tor', 'boss', 12, 1.5, M('bytor', '#3a2a4a', '#5a3a6a', '#ff3020', 9, { hover: 6 }), { r: 4, speed: 7, col: 'shadow', moves: ['volley', 'rain', 'charge', 'summon'], adds: 'bat' }),
  overseer: F('Neonoir Overseer', 'boss', 12, 1.5, M('mech3', '#2a2a34', '#c02070', '#30e0ff', 0.8), { r: 3, speed: 5, col: 'neon', moves: ['volley', 'rain', 'beam', 'summon'], adds: 'drone' }),
  // giants: sizes are absolute metres
  kaiju_s: F('Lesser kaiju', 'brute', 3, 1.2, M('kaiju', '#4a5a3a', '#8a7a50', '#80ff40', 1.5), { r: 8, speed: 14, giant: 1 }),
  kaiju: F('Kaiju', 'boss', 15, 1.0, M('kaiju', '#5a3a4a', '#a08060', '#80ff40', 2.8), { r: 14, speed: 16, giant: 1, col: 'venom', moves: ['slam', 'beam', 'quake', 'charge'] }),
  sixer_g: F('Sixer war mech', 'brute', 3, 1.2, M('mech3', '#1c2c5a', '#808890', '#ff3020', 3), { r: 7, speed: 18, giant: 1 }),
  sixer_s: F('Sixer gun mech', 'ranged', 2, 1, M('mech2', '#1c2c5a', '#c0c0c0', '#ff3020', 3), { r: 7, speed: 18, giant: 1, col: 'storm' }),
  titan: F("Sorrento's Iron Colossus", 'boss', 36, 1.15, M('titan', 0, 0, 0, 4.4), { r: 22, speed: 14, giant: 1, col: 'fire', moves: ['beam', 'rain', 'quake', 'charge', 'volley'] }),
  dread: F('IOI Dreadnought Walker', 'boss', 14, 1.5, M('mech3', '#3a3a40', '#a08030', '#ff6020', 5), { r: 12, speed: 16, giant: 1, col: 'fire', moves: ['volley', 'rain', 'slam', 'beam'] }),
  shade: F('Nightmare shade', 'swarm', 0.6, 0.6, M('wraith', '#200808', 0, '#ff4020', 1, { hover: 0.4 }), { speed: 5 }),
};
export const ALLIES = {
  aech: { look: CAST.aech.look, ai: 'melee' }, art3mis: { look: CAST.art3mis.look, ai: 'ranged', col: 'cyan' }, shoto: { look: CAST.shoto.look, ai: 'melee' }, daito: { look: CAST.daito.look, ai: 'melee' },
  ogw: { look: CAST.ogw.look, ai: 'ranged', col: 'rage' },
  gunter: { look: SKINS[1], ai: 'melee' }, gunter2: { look: SKINS[5], ai: 'ranged', col: 'neon' },
  g_aech: { name: 'Aech', look: M('mech2', '#e8e8f0', '#2050c0', '#ffe040', 3), ai: 'ranged', col: 'gold', r: 7 },
  g_art3mis: { name: 'Art3mis', look: M('mech2', '#c8a0c0', '#a02060', '#40c0ff', 3), ai: 'melee', r: 7 },
  g_shoto: { name: 'Shoto', look: M('mech4', '#c02020', '#2040a0', '#ffd040', 3), ai: 'ranged', col: 'gold', r: 7 },
  g_daito: { name: 'Daito', look: M('mech', '#e0e0e8', '#a01818', '#40c0ff', 2.4), ai: 'melee', r: 6 },
};
export const FORMS = {
  mech: { name: 'Leopardon', look: M('mech', '#c81c1c', '#e0b020', '#60c0ff', 3.2), r: 7 },
  mech_s: { name: 'Giant Robo', look: M('mech3', '#3a4a8a', '#c0a040', '#ffd040', 2.4), r: 6 },
  ultra: { name: 'Ultraman', look: { body: 'parzival', h: 20, hide: ['hero', '#c4c8d0', '#b01818'], mask: 1, bulk: 0.008, gear: ['ultra', 'timer'], moves: ['cross', 'hook', 'kick'] }, r: 6 },
};

// ---------------------------------------------------------------- gear
export const WEAPONS = [
  { id: 'shortsword', name: 'Iron Shortsword', m: 'shortsword', dmg: 1, col: 'white', lvl: 1 },
  { id: 'flamesword', name: '+1 Flaming Sword', m: 'flamesword', dmg: 1.15, col: 'fire', lvl: 8, price: 4000 },
  { id: 'elfsword', name: 'Elvish Sword', m: 'elfsword', dmg: 1.25, col: 'frost', lvl: 20, price: 15000 },
  { id: 'katana', name: 'Katana of the Dawn', m: 'katana', dmg: 1.35, col: 'gold', lvl: 40, price: 40000 },
  { id: 'vorpal', name: '+5 Vorpal Bastard Sword', m: 'vorpal', dmg: 1.5, col: 'storm', lvl: 70, price: 90000 },
  { id: 'baheer', name: 'Sword of the Ba\'Heer', m: 'baheer', dmg: 1.8, col: 'crystal', lvl: 99 },
];
export const ARMOR = [
  { id: 'leather', name: 'Banded Leather', outfit: 'noob', def: 0, lvl: 1 },
  { id: 'plate', name: '+3 Full Plate', outfit: 'plate', def: 0.12, lvl: 8, price: 5000 },
  { id: 'hale', name: '+10 Hale Mail', outfit: 'hale', def: 0.22, lvl: 60, price: 60000 },
  { id: 'robes', name: "Anorak's Robes", outfit: 'anorak', def: 0.5, lvl: 99 },
];
export const TRINKETS = [
  { id: 'ring', name: '+1 Ring of Protection', desc: 'Take 5% less damage.', price: 3000, icon: 'ring' },
  { id: 'gem', name: 'Gem of Seeing', desc: '+8% critical chance.', price: 6000, icon: 'gem' },
  { id: 'gauntlets', name: 'Gauntlets of Giant Strength', desc: '+12% melee damage.', price: 25000, icon: 'trophy' },
  { id: 'amulet', name: 'Amulet of Protection', desc: '+15% maximum health.', price: 25000, icon: 'orb' },
  { id: 'boots', name: 'Boots of Speed', desc: 'Move 12% faster.', price: 30000, icon: 'potion' },
  { id: 'jet', name: 'Antigravity Boots', desc: 'Hold jump in the air to fly.', price: 20000, icon: 'orb' },
  { id: 'mount', name: 'Spectral Steed', desc: 'Summon a fast mount outdoors.', price: 8000, icon: 'card' },
  { id: 'bag', name: 'Bag of Holding', desc: '+25% credits from foes.', price: 10000, icon: 'bag' },
];
// Chosen at milestones.
export const PERKS = [
  { id: 'edge', name: 'Keen Edge', desc: '+10% damage with everything.' },
  { id: 'vigor', name: 'Vigor', desc: '+12% maximum health.' },
  { id: 'flow', name: 'Arcane Flow', desc: 'Abilities recharge 12% faster.' },
  { id: 'vamp', name: 'Lifedrinker', desc: 'Heal for 4% of damage dealt.' },
  { id: 'luck', name: 'Lucky Quarter', desc: '+6% critical chance.' },
  { id: 'medic', name: 'Field Medic', desc: 'One more healing charge.' },
  { id: 'swift', name: 'Fleet Foot', desc: 'Dodging costs 30% less energy.' },
  { id: 'focus', name: 'Focus', desc: 'Energy returns 25% faster.' },
];

export const ABILITIES = [
  { id: 'whirl', name: 'Whirlwind', key: '1', lvl: 1, cd: 6, cost: 20, kind: 'nova', r: 4.5, dmg: 2.2, col: 'white', anim: 'heavy', icon: '🌀', desc: 'Spin through every foe around you.' },
  { id: 'fireball', name: 'Fireball', key: '2', lvl: 10, cd: 5, cost: 20, kind: 'blast', r: 5, dmg: 3, col: 'fire', anim: 'cast', icon: '🔥', desc: 'Hurl an exploding ball of fire.' },
  { id: 'charge', name: 'Charge', key: '3', lvl: 20, cd: 8, cost: 15, kind: 'dash', r: 3, dmg: 2.4, col: 'gold', anim: 'heavy', icon: '⚡', desc: 'Rush forward and stun what you hit.' },
  { id: 'storm', name: 'Chain Lightning', key: '4', lvl: 40, cd: 10, cost: 30, kind: 'chain', r: 14, dmg: 2.6, col: 'storm', anim: 'cast', icon: '🌩', desc: 'Lightning leaps between up to six foes.' },
  { id: 'meteor', name: 'Meteor Storm', key: '5', lvl: 70, cd: 24, cost: 40, kind: 'rain', r: 10, dmg: 1.2, col: 'fire', anim: 'nova', icon: '☄', desc: 'Call down a rain of meteors.' },
];
export const GIANT_ABILITIES = [
  { id: 'arc', name: 'Arc Turn', key: '1', lvl: 1, cd: 5, cost: 15, kind: 'nova', r: 5, dmg: 2.6, col: 'gold', anim: 'heavy', icon: '🌀', desc: 'A sweeping blade strike.' },
  { id: 'missiles', name: 'Missile Barrage', key: '2', lvl: 1, cd: 7, cost: 20, kind: 'rain', r: 8, dmg: 1.3, col: 'fire', anim: 'cast', icon: '🚀', desc: 'Saturate the target area.' },
  { id: 'charge', name: 'Rocket Charge', key: '3', lvl: 1, cd: 8, cost: 15, kind: 'dash', r: 3.5, dmg: 2.6, col: 'gold', anim: 'heavy', icon: '⚡', desc: 'Boost through the enemy line.' },
  { id: 'beam', name: 'Specium Ray', key: '4', lvl: 1, cd: 12, cost: 35, kind: 'beam', r: 3, dmg: 7, col: 'crystal', anim: 'channel', icon: '✴', desc: 'A devastating beam of light.' },
];

// Keepsakes shown in the inventory.
export const RELICS = {
  copper: ['The Copper Key', 'key_copper', 'Won from Acererak in the Tomb of Horrors.'],
  jade: ['The Jade Key', 'key_jade', 'Found inside a foil wrapper on Frobozz.'],
  crystal: ['The Crystal Key', 'key_crystal', 'Revealed by a song on Syrinx.'],
  quarter: ['1981 Quarter', 'quarter', 'Welded to a Pac-Man cabinet. Cannot be dropped. Nobody knows what it does.'],
  capsule: ['Beta Capsule', 'capsule', "Daito's gift. Become a giant of light for three minutes a day."],
  robot: ['Leopardon', 'figure', 'A twelve-inch toy that grows to a hundred metres.'],
  whistle: ['Toy Whistle', 'whistle', 'From a box of cereal. Silent until the trophies are gathered.'],
  card: ['Art3mis\'s contact card', 'card', '52nd Level Warrior/Mage (Vehicle Sold Separately).'],
  diary: ['Grail Diary', 'book', 'Every clue, theory and dead end of the Hunt.'],
  almanac: ["Anorak's Almanac", 'book', "Over a thousand pages of Halliday's obsessions."],
  drive: ['Evidence drive', 'drive', 'Ten zettabytes of IOI secrets.'],
  egg: ["Halliday's Easter Egg", 'egg', 'The prize at the end of the Hunt.'],
  unicorn: ['Foil unicorn', 'unicorn', 'The wrapper folded itself.'],
  lunchbox: ['Star Trek lunchbox', 'lunchbox', 'Holds a console, gloves and a visor.'],
  guitar: ['1974 Les Paul', 'guitar', 'Pulled from a stone behind a waterfall.'],
};
