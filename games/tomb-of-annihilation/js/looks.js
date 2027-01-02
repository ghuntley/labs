// How everyone in Chult looks. People are dressed from the shared wardrobe; beasts have bodies of their own.
import * as THREE from './gfx/three.js';
import { Figure, loadBody, assemble } from './gfx/actors.js';
import { model, instance } from './gfx/kit.js';
import { CLASSES, ANCESTRY, LOOK, GODS } from './data.js';
import { rng, hashStr } from './util.js';

const GOLD = '#e0b050', STEEL = '#b8bcc4', BRONZE = '#b08048';
const SK = LOOK.skin;
// P(frame, outfit, hair, skin, hair colour, [a, b, c], extras, more)
const P = (f, wear, hair, skin, hc, [a, b, c], x = '', o = {}) => ({ f, wear, hair, skin: typeof skin === 'number' ? SK[skin] : skin, hc, a, b, c, x: x ? x.split(' ') : [], ...o });
const dwarf = { scale: 0.8, width: 1.22 }, small = { scale: 0.66, width: 1.12 };
const beast = (head, skin, wear, cols, x = '', o = {}) => P('fc', wear ? ['hidebody', wear] : 'hidebody', '', skin, '', cols, (head + ' ' + x).trim(), o);
const stone = (skin, x = '', o = {}) => P('fc', 'stonebody', '', skin, '', ['#777777', '#777777', '#777777'], x, o);
const B = (body, o = {}) => ({ body, ...o });
const undead = { idle: 'slump', walk: 'shamble', guard: 'slump' };

export const LOOKS = {
  tamsin: P('fa', 'plate', 'braid', 1, '#8a3a1c', ['#2e4a7a', '#5a2a2a', '#c8a050'], 'cape', { shape: { broad: 0.5 }, arm: ['sword', 'buckler'], guard: 'shield', scale: 1.04 }),
  dengo: P('fc', 'ranger', 'locs', 5, '#1c1410', ['#5a5a3a', '#b89a70', '#b0602a'], 'beard pack', { shape: { fine: 0.6 }, arm: ['bow'] }),
  sable: P('fb', 'leathers', 'side', '#a0606e', '#2a1a2e', ['#3a2e44', '#5a4a6a', '#a03a4a'], 'horns tail', { shape: { fine: 1, elf: 0.6 }, leather: '#2e2428', arm: ['dagger', 'dagger'] }),
  bram: P('fc', 'mail', 'swept', 2, '#7a4a24', ['#8a4a2a', '#4a3a2e', '#c8a050'], 'fullbeard', { ...dwarf, shape: { broad: 1 }, arm: ['hammer', 'buckler'], metal: '#a8a098' }),
  ione: P('fa', 'coat', 'waves', 3, '#d8c8a0', ['#2a5a78', '#3a3440', '#d8ccb0'], 'glasses', { shape: { elf: 1, fine: 0.6 }, arm: ['staff'], guard: 'reach', metal: GOLD }),

  syndra: P('fa', 'robe', '', 1, '#b8b8b8', ['#3a3a5a', '#4a3a5e', '#a8a8b8'], 'mask hoodup', { visor: '#c4c8d0', still: true }),
  syndraFree: P('fa', 'robe', 'bun', 1, '#b8b8b8', ['#3a3a5a', '#5a4a6a', '#a8a8b8'], 'circlet', { shape: { aged: 0.8 } }),
  wakanga: P('fc', 'noble', 'crop', 5, '#1c1410', ['#5a2a6a', '#c8a040', '#e0d0a0'], 'beard circlet', { metal: GOLD, arm: ['staff'] }),
  jobal: P('fc', 'jerkin', '', 5, '#1c1410', ['#8a5a2a', '#3a2e28', '#c8a050'], 'beard shortcape', { shape: { broad: 1 }, width: 1.1, idle: 'fold' }),
  kwayothe: P('fa', 'noble', 'bun', 5, '#1c1410', ['#6a1a1a', '#1e1a1a', '#c86a2a'], 'circlet', { metal: GOLD, shape: { fine: 1 } }),
  zhanthi: P('fa', 'noble', '', 5, '#c0c0c0', ['#1e4a6a', '#c8a040', '#d8b050'], 'headwrap', { metal: GOLD, shape: { aged: 1 } }),
  ekene: P('fa', 'mail', 'locs', 5, '#1c1410', ['#b0602a', '#4a3428', '#e0b050'], 'pauldrons', { metal: BRONZE, arm: ['spear', 'buckler'], scale: 1.06, width: 1.08, shape: { broad: 0.7 } }),
  zindar: beast('lizardhead', '#b8944a', 'vest', ['#7a2a2a', '#5a3a28', GOLD], 'tail cape', { scale: 1.1, width: 1.1 }),
  belym: P('fc', 'wrap', 'afro', 5, '#1c1410', ['#c88a3a', '#3a6a78', '#a83a2a'], ''),
  draza: P('fc', 'tunic', 'crop', 6, '#1c1410', ['#8a7a5a', '#4a3a2e', '#a08050'], 'beard', { shape: { broad: 0.8 } }),
  volo: P('fc', 'coat', 'tousled', 1, '#5a3a20', ['#3a6a5a', '#7a2a3a', '#e0d0a0'], 'cap beard', { arm: [null, 'tome'], bulk: 0.01 }),
  zitembe: P('fc', 'robe', '', 6, '#d0d0d0', ['#c8b898', '#3a5a8a', '#c8a050'], 'longbeard', { shape: { aged: 1 }, arm: ['staff'] }),
  azaka: P('fa', 'ranger', 'braid', 5, '#1c1410', ['#b06a2a', '#4a3a2a', '#e0c080'], 'feathers', { arm: ['spear'], shape: { broad: 0.4 } }),
  eku: P('fa', 'wrap', 'bun', 5, '#8a8a8a', ['#3a7a8a', '#c8a040', '#a84a6a'], '', { shape: { aged: 0.5 }, arm: ['staff'] }),
  river: beast('cathead', '#8a8478', 'vest', ['#3a5a6a', '#4a3a30', '#c0a060'], 'tail', { as: { 15: 11 }, f: 'fa' }),
  salida: P('fa', 'leathers', 'long', 3, '#1c1410', ['#3a5a3a', '#2e3a2e', '#a8a040'], '', { shape: { fine: 1 }, arm: ['scimitar'] }),
  faroul: P('fc', 'coat', 'swept', 0, '#c8a060', ['#a83a3a', '#3a3a5a', '#e8dcc0'], 'cap moustache', { arm: ['sword'] }),
  gondolo: P('fc', 'tunic', 'tousled', 2, '#6a4024', ['#6a7a3a', '#5a4a3a', '#c0a060'], 'cap', small),
  hew: P('fc', 'jerkin', 'shag', 1, '#a84a20', ['#6a5a4a', '#3a3430', '#a08050'], 'longbeard helm', { ...dwarf, arm: ['axe'], shape: { aged: 0.8, broad: 1 } }),
  niles: P('fc', 'plate', 'neat', 0, '#8a6a40', ['#c8c0a8', '#3a4a7a', GOLD], 'moustache cape', { shape: { full: 0.8 }, bulk: 0.012, arm: ['sword'] }),
  liara: P('fa', 'plate', 'tail', 1, '#2a1c14', ['#8a2a1a', '#2a2424', GOLD], 'cape', { shape: { fine: 0.8 }, arm: ['sword'] }),
  artus: P('fc', 'ranger', 'tousled', 1, '#5a4030', ['#4a5a6a', '#8a8070', '#a0c0d8'], 'beard shortcape', { arm: ['bow'], shape: { aged: 0.3 } }),
  dragonbait: beast('lizardhead', '#6a8a4a', 'vest', ['#7a3a2a', '#5a4030', GOLD], 'tail spines', { scale: 0.9, arm: ['sword', 'shield'] }),
  saja: B('naga', { scale: 1.1 }),
  asharra: beast('birdhead', '#8a7a6a', 'loincloth', ['#c8b890', '#6a5a48', '#e8e0d0'], 'wings', { as: { 15: 11 }, f: 'fa', arm: ['staff'] }),
  mwax: P('fa', 'noble', 'locs', 5, '#1c1410', ['#c8a040', '#7a2a3a', '#2a6a70'], 'crown', { metal: GOLD }),
  valindra: P('fa', 'robe', '', '#c8b8b0', '#000000', ['#8a1a1a', '#2a1a1a', GOLD], 'circlet', { shape: { elf: 1, fine: 1 }, metal: GOLD }),
  pupu: P('fa', 'rags', 'shag', '#6a7a58', '#a0a090', ['#5a5040', '#3e3a30', '#777777'], 'tatters', { shape: { aged: 1, long: 0.5 }, scale: 0.92 }),
  zalkore: P('fa', 'noble', '', '#a8a088', '#000000', ['#4a2a5a', '#2a4a3a', '#c8b8d0'], 'snakes veil crown', { metal: GOLD, arm: ['bow'] }),
  krrook: beast('froghead', '#a8483a', 'loincloth', ['#c8a040', '#5a3a28', GOLD], 'feathers', { ...small, as: { 15: 4 }, arm: ['staff'] }),
  laskilar: P('fc', 'coat', 'long', 2, '#1c1410', ['#2a4a6a', '#2a2424', '#e0d0b0'], 'tricorn moustache', { arm: ['scimitar'] }),
  drufi: P('fa', 'jerkin', 'braid', '#9ab0c8', '#e8e8f0', ['#6a7a8a', '#4a4a58', '#d0d8e0'], 'pauldrons cape', { scale: 2.1, width: 1.1, arm: ['greataxe'] }),
  xandala: P('fa', 'robe', 'long', 1, '#c8a060', ['#3a6a4a', '#5a3a2a', '#c8b070'], '', { shape: { elf: 0.6, fine: 0.8 } }),
  aremag: B('dragonturtle', { scale: 1.7 }),
  aarakocra: beast('birdhead', '#6a5040', 'loincloth', ['#3a7a8a', '#6a5a48', '#e0a030'], 'wings', { as: { 15: 11 } }),
  aarakocra2: beast('birdhead', '#b0a898', 'loincloth', ['#a84a3a', '#5a4a40', '#e8e0d0'], 'wings', { as: { 15: 11 }, f: 'fa' }),
  tinder: B('dragon', { scale: 0.85 }),
  grabstab: P('fa', 'rags', 'shag', '#7a8a48', '#3a2a20', ['#8a3a3a', '#5a4a30', GOLD], 'crown mask', { ...small, shape: { long: 1 }, metal: GOLD }),
  orvex: P('fc', 'coat', 'crop', 1, '#6a5040', ['#7a4a3a', '#3a3430', '#c8b8a0'], 'beard glasses', { arm: ['dagger'] }),
  zagmira: P('fa', 'robe', '', 1, '#000000', ['#9a1e1e', '#3a1a1a', '#1e1a1a'], '', { shape: { aged: 0.6 } }),
  bag: beast('cathead', '#7a7068', 'vest', ['#4a4034', '#3a3028', '#888888'], 'tail tatters', { as: { 15: 11 }, arm: ['bow'] }),
  rasnsi: P('fc', 'mail', '', 6, '#000000', ['#2a3a2a', '#3a2a20', GOLD], 'coils pauldrons crown', { over: { coils: '#3e5a3a' }, metal: GOLD, scale: 1.3, width: 1.15, arm: ['flameblade'], shape: { broad: 1, aged: 0.5 } }),
  fenthaza: beast('snakehead', '#4a6a48', 'vest', ['#3a1e3a', '#2a1a2a', GOLD], 'coils circlet', { f: 'fa', scale: 1.15, metal: GOLD, arm: ['staff'] }),
  withers: P('fc', 'robe', '', '#8a8478', '#000000', ['#3a3a34', '#2a2a28', BRONZE], 'mask', { arm: ['staff'], visor: BRONZE }),
  groat: P('fa', 'rags', 'long', '#6a6488', '#2a2a30', ['#3a3040', '#2a2430', '#777777'], 'horns2 tatters', { shape: { aged: 1, long: 0.7 }, scale: 1.1 }),
  acererak: P('fc', 'robe', '', '#000000', '#000000', ['#2e2238', '#1a1620', GOLD], 'skull crown tatters pauldrons', { metal: GOLD, scale: 1.2, arm: ['lichstaff'], aura: 0x50ff90, auraK: 0.035, noHands: true }),
  herald: P('fc', 'wrap', 'afro', 5, '#1c1410', ['#d8a030', '#a83a2a', '#2a6a70'], 'feathers'),
  qawasha: P('fc', 'monk', 'locs', 5, '#1c1410', ['#4a6a3a', '#5a4a30', '#a08050'], 'beard', { arm: ['staff'] }),
  jessamine: P('fa', 'leathers', 'bob', 4, '#1c1410', ['#1e1e24', '#2e2e34', '#6a2a4a'], '', { shape: { fine: 1 }, leather: '#1e1a1e' }),
  elok: P('fc', 'jerkin', 'shag', 2, '#3a2a20', ['#5a3a2a', '#2e2824', '#888888'], 'fullbeard tusks', { shape: { broad: 1 }, width: 1.2, scale: 1.08, arm: ['axe'] }),
  undril: P('fa', 'mail', 'tail', '#7c8a68', '#1c1410', ['#c8c0a8', '#4a4a5a', GOLD], 'tusks', { shape: { broad: 0.8 }, width: 1.08, arm: ['mace', 'shield'] }),
  lukanu: P('fa', 'plate', 'locs', 5, '#1c1410', ['#c8a040', '#2a6a70', GOLD], 'cape', { metal: GOLD, arm: ['scimitar', 'shield'] }),
  acolyte: P('fc', 'monk', 'crop', 5, '#1c1410', ['#c8b898', '#5a4a3a', '#888888'], ''),
  priestess: P('fa', 'wrap', 'waves', 4, '#3e2618', ['#c85a6a', '#e0c0a0', GOLD], 'circlet', { metal: GOLD }),
  hunter: P('fc', 'ranger', 'locs', 5, '#3a3a3a', ['#5a5a3a', '#6a5a40', '#888888'], 'fullbeard', { width: 1.12, arm: ['spear'] }),

  // foes on two legs
  zombie: P('fc', 'rags', 'shag', '#7a8470', '#3a3a30', ['#5a5444', '#4a4438', '#666666'], '', { ...undead, shape: { aged: 1 } }),
  skeleton: P('fc', 'bones', '', '#000000', '#000000', ['#777777', '#777777', '#777777'], 'skull', { arm: ['sword'] }),
  keyskull: P('fc', 'bones', '', '#000000', '#000000', ['#777777', '#777777', '#777777'], 'skull circlet', { scale: 1.1, aura: 0xffc040, auraK: 0.25, metal: GOLD }),
  minoskel: P('fc', 'bones', '', '#000000', '#000000', ['#777777', '#777777', '#777777'], 'skull horns2', { scale: 1.4, width: 1.2, arm: ['greataxe'] }),
  ghoul: P('fb', 'rags', '', '#8a8a90', '#000000', ['#4a4440', '#3a3430', '#666666'], '', { ...undead, shape: { long: 0.8, aged: 1 }, width: 0.92 }),
  ghast: P('fc', 'rags', 'shag', '#6e6a80', '#222222', ['#3a3440', '#2e2a30', '#666666'], 'tatters', { ...undead, shape: { long: 1, aged: 1 }, scale: 1.1 }),
  wight: P('fc', 'mail', 'long', '#8a9098', '#c0c0c0', ['#3a3a4a', '#2a2a30', '#888888'], 'tatters crown', { shape: { aged: 1 }, arm: ['sword'], taken: 1 }),
  mummy: P('fc', 'rags', '', '#b8a888', '#000000', ['#b0a080', '#a09070', GOLD], 'crown pauldrons', { ...undead, scale: 1.15, metal: GOLD, bulk: 0.015 }),
  bodak: P('fc', 'hidebody', '', '#4a4650', '#000000', ['#333333', '#333333', '#333333'], 'skull', { as: { 15: 16 }, scale: 1.15, aura: 0x8060ff, auraK: 0.2 }),
  tombdwarf: P('fc', 'jerkin', '', '#8a8478', '#888888', ['#5a4a3a', '#3a3430', '#888888'], 'mask longbeard', { ...dwarf, arm: ['hammer'] }),
  girallonz: beast('cathead', '#b8b0a0', '', ['#777777', '#777777', '#777777'], 'pauldrons', { as: { 15: 11 }, scale: 1.35, width: 1.35, bulk: 0.03, ...undead }),
  goblin: P('fb', 'rags', 'tousled', '#7a8a48', '#2a2018', ['#7a5a3a', '#4a3a2a', '#a04030'], 'mask feathers', { ...small, shape: { long: 1 }, arm: ['spear'] }),
  goblinboss: P('fc', 'jerkin', 'shag', '#6a7a40', '#2a2018', ['#8a3a2a', '#4a3a2a', GOLD], 'feathers pauldrons', { scale: 0.78, width: 1.15, shape: { long: 1 }, arm: ['axe', 'buckler'] }),
  grung: beast('froghead', '#6a8a48', 'loincloth', ['#8a6a3a', '#5a3a28', '#cc8800'], '', { ...small, as: { 15: 4 }, arm: ['spear'] }),
  grungelite: beast('froghead', '#d08a20', 'vest', ['#5a3a6a', '#6a4a2a', GOLD], 'feathers', { scale: 0.75, width: 1.12, as: { 15: 4 }, arm: ['spear'] }),
  grungchief: beast('froghead', '#d8b020', 'vest', ['#7a2a5a', '#6a4a2a', GOLD], 'crown cape', { scale: 0.85, width: 1.2, as: { 15: 4 }, metal: GOLD, arm: ['spear'] }),
  kobold: beast('lizardhead', '#a85a30', 'loincloth', ['#6a5a40', '#5a3a28', '#888888'], 'tail', { ...small, arm: ['spear'] }),
  koboldinv: beast('lizardhead', '#b07a30', 'vest', ['#5a5a6a', '#6a4a2a', '#cc8844'], 'tail pack', { ...small, arm: ['club'] }),
  koboldsorc: beast('lizardhead', '#b03a2a', 'vest', ['#8a2a5a', '#7a1a3a', GOLD], 'tail cape', { ...small, arm: ['staff'] }),
  vegepygmy: beast('froghead', '#6a7a48', 'loincloth', ['#4a5a2a', '#5a3a28', '#888888'], 'spines', { ...small, as: { 15: 16 }, arm: ['spear'] }),
  vegechief: beast('froghead', '#7a5a68', 'vest', ['#4a5a2a', '#5a4a2a', '#888888'], 'spines', { scale: 0.85, width: 1.2, as: { 15: 16 }, arm: ['club'] }),
  thorny: beast('lizardhead', '#5a6a38', '', ['#555555', '#555555', '#555555'], 'spines tail', { as: { 15: 16 }, scale: 0.9, width: 1.3, bulk: 0.02 }),
  firenewt: beast('lizardhead', '#a85a3a', 'vest', ['#3a2a28', '#4a3a30', GOLD], 'tail', { scale: 0.95, arm: ['scimitar'] }),
  firenewtlock: beast('lizardhead', '#e07a2a', 'vest', ['#5a1a1a', '#2a1a1a', GOLD], 'tail cape', { arm: ['staff'], aura: 0xff6020, auraK: 0.15 }),
  pterafolk: beast('lizardhead', '#6a7a6a', 'loincloth', ['#5a4a3a', '#5a3a28', '#888888'], 'batwings', { scale: 1.1, arm: ['spear'] }),
  nrak: beast('lizardhead', '#7a5a5a', 'vest', ['#6a2a2a', '#4a3a2a', '#888888'], 'batwings spines', { scale: 1.3, arm: ['spear'] }),
  thug: P('fc', 'jerkin', 'crop', 3, '#2a1c14', ['#5a4a40', '#3a3430', '#888888'], 'beard', { arm: ['club'], idle: 'fold' }),
  soldier: P('fc', 'mail', '', 2, '#3a2a20', ['#8a2a1a', '#3a3430', GOLD], 'helm', { arm: ['spear', 'shield'], guard: 'shield' }),
  pirate: P('fc', 'tunic', 'shag', 2, '#3a2a20', ['#a89878', '#5a2a2a', '#888888'], 'beard', { arm: ['scimitar'] }),
  gladiator: P('fc', 'leathers', '', 5, '#000000', ['#8a5a30', '#a83a2a', GOLD], 'greathelm pauldrons', { metal: BRONZE, width: 1.1, arm: ['spear', 'buckler'] }),
  redwizard: P('fc', 'robe', '', 1, '#000000', ['#9a1e1e', '#3a1a1a', '#1e1a1a'], '', { arm: ['staff'], guard: 'reach' }),
  pureblood: P('fb', 'leathers', 'long', '#9a9a70', '#1c1410', ['#2e4a3a', '#2a3028', GOLD], 'hoodup', { arm: ['scimitar'] }),
  malison: beast('snakehead', '#5a7a40', 'vest', ['#4a3a2a', '#5a4a30', GOLD], '', { scale: 1.1, arm: ['scimitar'] }),
  broodguard: beast('lizardhead', '#6a7058', 'loincloth', ['#4a4034', '#5a3a28', '#888888'], 'spines', { width: 1.2, scale: 1.1 }),
  champion: P('fc', 'plate', '', 4, '#000000', ['#2e5a3a', '#1e2a20', GOLD], 'greathelm cape', { metal: BRONZE, scale: 1.1, arm: ['scimitar', 'shield'] }),
  seahag: P('fa', 'rags', 'long', '#5a7a78', '#3a5a3a', ['#3a4a48', '#2a3a38', '#777777'], 'tatters', { shape: { aged: 1, long: 0.8 } }),
  fleshgolem: P('fc', 'rags', '', '#9a9488', '#000000', ['#5a5048', '#4a4038', '#777777'], 'pauldrons', { scale: 1.4, width: 1.3, bulk: 0.02, shape: { broad: 1, aged: 1 }, ...undead }),
  guardian: P('fc', 'plate', '', '#8a8478', '#000000', ['#4a3a30', '#2a2420', '#777777'], 'greathelm', { scale: 1.5, width: 1.25, metal: '#7a7068', arm: ['greataxe'] }),
  golem: stone('#9a9488', 'pauldrons greathelm', { scale: 1.6, width: 1.25, bulk: 0.03 }),
  vorn: stone('#7a5a3a', 'pauldrons greathelm', { scale: 1.4, width: 1.25, bulk: 0.03, metal: '#6a6a70', aura: 0x60c0ff, auraK: 0.08 }),
  claygolem: stone('#a86a48', '', { scale: 1.6, width: 1.3, bulk: 0.04 }),
  gladiatorclay: stone('#b06a48', 'greathelm', { metal: '#a06040', arm: ['spear', 'buckler'] }),
  terracotta: stone('#b8704a', 'helm pauldrons', { metal: '#a06040', arm: ['spear'] }),
  gargoyle: stone('#7a7a78', 'batwings horns', { as: { 16: 12 } }),
  biggargoyle: stone('#6a6a68', 'batwings horns2', { as: { 16: 12 }, scale: 1.7, width: 1.2 }),
  troll: P('fc', 'rags', 'shag', '#5a7a5a', '#2a3a2a', ['#4a4034', '#3a342c', '#777777'], 'tusks', { scale: 1.5, width: 1.15, shape: { long: 1, broad: 1 } }),
  minotaur: beast('cathead', '#5a3a28', 'loincloth', ['#6a2a2a', '#4a3a2a', '#888888'], 'horns2', { as: { 15: 11 }, scale: 1.4, width: 1.3, arm: ['greataxe'] }),
  salamander: beast('lizardhead', '#d8602a', 'vest', ['#3a2a20', '#4a3020', GOLD], 'coils spines', { scale: 1.2, arm: ['spear'], aura: 0xff5010, auraK: 0.3 }),
  slaad: beast('froghead', '#7a7a80', '', ['#555555', '#555555', '#555555'], 'spines', { as: { 15: 16 }, scale: 1.4, width: 1.35, bulk: 0.03 }),
  sumonster: beast('cathead', '#b0603a', '', ['#555555', '#555555', '#555555'], 'tail', { as: { 15: 11 }, scale: 0.8, ...undead }),
  shadowdemon: stone('#18161c', 'batwings horns', { scale: 1.3, aura: 0x6030c0, auraK: 0.35 }),
  devil: P('fc', 'leathers', '', '#a03a2a', '#3a1a1a', ['#3a2a28', '#2a2020', BRONZE], 'horns longbeard tail', { scale: 1.1, arm: ['spear'], shape: { broad: 1 } }),
  nycaloth: beast('lizardhead', '#5a7a50', 'vest', ['#3a3a30', '#4a4a40', '#888888'], 'batwings horns2 pauldrons', { scale: 1.6, width: 1.25, arm: ['greataxe'] }),

  // sculpted beasts
  raptor: B('raptor'), rex: B('rex', { scale: 0.8 }), zrex: B('rex', { scale: 0.8, tint: 0x8a90a0, aura: 0x3060ff, auraK: 0.06 }), kingfeathers: B('kingfeathers', { scale: 0.8 }),
  hadro: B('hadro', { scale: 0.8 }), axebeak: B('axebeak', { scale: 0.85 }), chick: B('axebeak', { scale: 0.35 }), strider: B('strider', { scale: 0.75 }), eblis: B('eblis', { scale: 0.9 }),
  wolf: B('wolf'), boar: B('boar', { scale: 1.2 }), kamadan: B('kamadan'), zorbo: B('zorbo', { scale: 1.2 }), croc: B('croc'), ankylo: B('ankylo', { scale: 0.9 }),
  turtle: B('turtle', { scale: 0.6 }), hydra: B('hydra', { scale: 0.7 }), froghemoth: B('froghemoth', { scale: 0.75 }),
  snake: B('snake', { scale: 1.3 }), jaculi: B('jaculi', { scale: 1.4 }), bonenaga: B('bonenaga', { scale: 1.2 }), couatl: B('couatl', { scale: 1.3 }),
  shark: B('shark'), aboleth: B('aboleth', { scale: 0.9 }), spider: B('spider'), aldani: B('crab'),
  beholder: B('beholder'), flameskull: B('flameskull', { aura: 0x40ff60, auraK: 0.5, fire: 0x40ff60 }), goldskull: B('goldskull'), quippers: B('quippers', { scale: 1.3 }), swarm: B('swarm', { scale: 2.5 }),
  flysword: B('flysword'), claw: B('claw', { scale: 1.6 }), wraith: B('wraith', { ghost: 0.6, aura: 0x5070c0 }), weird: B('weird'), mephit: B('mephit'),
  atropal: B('atropal', { scale: 0.6, breathe: 1 }), soulmonger: B('soulmonger', { scale: 0.6 }), juggernaut: B('juggernaut', { scale: 0.8 }), vine: B('vine', { scale: 1.2 }), chwinga: B('chwinga'),
};
Object.assign(LOOKS, { hag: LOOKS.pupu, hag2: LOOKS.groat, frostgiant: LOOKS.drufi, bagnails: LOOKS.bag, plant: LOOKS.vine });
const SPIRIT = { kubazan: ['froghemoth', 0.4], shagambi: ['kamadan', 1], moa: ['jaculi', 1.8], unkh: ['turtle', 0.3], ijin: ['zorbo', 1.3], papazotl: ['eblis', 1], obolaka: ['zorbo', 1.4] };
for (const [g, G] of Object.entries(GODS)) {
  const s = SPIRIT[g], o = { ghost: 0.75, aura: new THREE.Color(G.color).getHex() };
  LOOKS[g] = s ? B(s[0], { scale: s[1], ...o }) : { ...(g === 'wongo' ? LOOKS.sumonster : LOOKS.grungelite), scale: 1, idle: undefined, walk: undefined, ...o };
}

// Townsfolk drawn from a seed.
export function folk(seed) {
  const r = rng(hashStr(String(seed))), f = r.pick(['fa', 'fb', 'fc']), d = r.pick(LOOK.dye), d2 = r.pick(LOOK.dye);
  const skin = r.pick([3, 4, 5, 5, 6, 6, 1, 2]);
  if (r() < 0.12) return beast('cathead', r.pick(LOOK.odd.tabaxi), 'vest', d, 'tail', { as: { 15: 11 } });
  const wear = r.pick(['wrap', 'wrap', 'tunic', 'monk', 'jerkin']);
  return P(f, wear, r.pick(['crop', 'afro', 'locs', 'bun', 'braid', 'neat', '']), skin, LOOK.hc[r.int(0, 2)], [d[2], d2[0], d[0]], r() < 0.2 ? 'headwrap' : f === 'fc' && r() < 0.4 ? 'beard' : '', { scale: r.range(0.95, 1.05) });
}

export function heroLook(h) {
  const L = h.look, c = CLASSES[h.cls], a = ANCESTRY[h.race], odd = LOOK.odd[h.race];
  const skin = odd ? odd[L.skin % odd.length] : SK[L.skin % SK.length], dye = LOOK.dye[L.dye % LOOK.dye.length];
  const o = { scale: a.scale || 1, width: a.width || 1, arm: c.arm, guard: c.arm[0] === 'staff' ? 'reach' : c.arm[1] === 'shield' ? 'shield' : 'guard' };
  const extra = ['cape', 'shortcape', 'circlet'].includes(L.extra) ? L.extra : '';
  if (h.race === 'tabaxi') return beast('cathead', skin, 'vest', dye, 'tail ' + extra, { ...o, f: L.f, as: { 15: 11 } });
  if (h.race === 'dragonborn') return beast('lizardhead', skin, 'vest', dye, 'tail spines ' + extra, { ...o, f: L.f });
  const x = [L.beard, L.extra, h.race === 'orc' ? 'tusks' : '', h.race === 'tiefling' ? 'horns tail' : ''].filter(Boolean).join(' ');
  const shape = {}; if (L.shape) shape[L.shape] = 0.9; if (h.race === 'elf') shape.elf = 1; if (h.race === 'tiefling') shape.elf = 0.5;
  return P(L.f, c.wear, L.extra === 'hoodup' ? '' : L.hair, skin, LOOK.hc[L.hc % LOOK.hc.length], dye, x, { ...o, shape });
}

const SPEC = ['f', 'wear', 'hair', 'x', 'skin', 'hc', 'a', 'b', 'c', 'leather', 'metal', 'shape', 'bulk', 'as', 'over', 'noHands', 'visor'];
const OPTS = ['scale', 'width', 'tint', 'ghost', 'aura', 'auraK', 'idle', 'walk', 'guard', 'fly', 'spread', 'spin', 'flap', 'breathe', 'still'];
const pick = (o, ks) => { const r = {}; for (const k of ks) if (o[k] !== undefined && o[k] !== '') r[k] = o[k]; return r; };

// Seat a weapon in the hand. In the rest pose the arms reach out sideways, palms down.
function grip(f, obj, name, side) {
  const g = side === 'L' ? 1 : -1, m = new THREE.Matrix4();
  obj.userData.arm = name;
  if (name === 'shield' || name === 'buckler') {
    m.makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)); obj.quaternion.setFromRotationMatrix(m);
    obj.position.set(-0.16, 0.07, 0); if (name === 'buckler') obj.scale.setScalar(0.85); f.hold(obj, 'handL'); return;
  }
  // blade (+y) leaves the fist forward; edge (+z) runs along the arm
  const y = new THREE.Vector3(0, 0, 1), z = new THREE.Vector3(g, 0, 0), x = new THREE.Vector3().crossVectors(y, z);
  m.makeBasis(x, y, z); obj.quaternion.setFromRotationMatrix(m); obj.position.set(g * 0.08, -0.03, 0);
  obj.userData.rest = obj.quaternion.clone();
  if (/staff|spear|bow/.test(name)) obj.userData.upright = true;
  f.hold(obj, 'hand' + side);
}
const QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), EU = new THREE.Euler();
// Long arms are carried upright until they are swung.
export function carry(f) {
  for (const w of f.arms) {
    if (!w.userData.upright) continue;
    if (f.oneShot || f.state === 'dead' || f.state === 'lie' || f.state === 'soar') { w.quaternion.copy(w.userData.rest); continue; }
    w.parent.getWorldQuaternion(QA).invert();
    QB.setFromEuler(EU.set(w.userData.arm === 'bow' ? 0.5 : 0.12, f.root.rotation.y, 0, 'YXZ'));
    w.quaternion.copy(QA.multiply(QB));
  }
}

export const hasLook = id => !!LOOKS[id];
export async function warmLook(id) { const L = LOOKS[id]; if (L) await (L.body ? loadBody(L.body) : assemble(pick(L, SPEC))); }
export async function figure(id, o = {}) {
  const L = typeof id === 'string' ? LOOKS[id] || folk(id) : id;
  const def = L.body ? await loadBody(L.body) : await assemble(pick(L, SPEC));
  const opts = { ...pick(L, OPTS), ...o };
  if (o.k) opts.scale = (opts.scale || 1) * o.k;
  let arm = o.unarmed || L.ghost ? [] : L.arm || [];
  if (arm[0] === 'bow') arm = [null, 'bow'];
  if (arm.length) opts.grip = (arm[0] ? 'R' : '') + (arm[1] && !/shield|buckler/.test(arm[1]) ? 'L' : '');
  const f = new Figure(def, opts);
  if (L.taken) f.taken = L.taken;
  f.arms = [];
  await Promise.all(arm.map(async (n, i) => { if (!n) return; const w = instance(await model(n)); grip(f, w, n, i ? 'L' : 'R'); f.arms.push(w); }));
  if (f.arms.some(w => w.userData.upright)) { f.o.spare = arm[0] ? 'R' : 'L'; const up = f.update.bind(f); f.update = (dt, s) => { up(dt, s); carry(f); }; }
  f.look = L; f.armed = arm[0] || arm[1] || '';
  if (!def.g.boundingBox) def.g.computeBoundingBox();
  const s = def.g.boundingBox.getSize(new THREE.Vector3());
  f.radius = L.body ? Math.max(0.4, Math.min(s.x, s.z) * 0.5 * f.scale) : 0.4 * f.scale;
  return f;
}
