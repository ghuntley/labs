// Who and what each source in the story is. Pure data.
import { rng, hash } from './util.js';

const R = (body, skin, c1, hair, hc, o = {}) => ({ body, skin, outfit: 'robe', c1, c2: o.c2 || shade(c1, 0.7), c3: o.c3 || '#b08a50', hair, hc, ...o });
const S = (body, skin, c1, c2, hair, hc, o = {}) => ({ body, skin, outfit: 'suit', c1, c2, hair, hc, ...o });
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = s => Math.min(255, Math.round(((n >> s) & 255) * k)).toString(16).padStart(2, '0'); return '#' + f(16) + f(8) + f(0); }

const DARK = '#241812', BROWN = '#4a3020', GREY = '#9a968e', WHITE = '#c8c4bc', BLACK = '#151210', AUBURN = '#6a3420', SAND = '#8a6a40';
const PURPLE = '#5a3a78', EDHAR = '#4c5a6c', CIRCLE = '#7a3c3c', FAAN = '#5c6a48', VALE = '#8a2a24', ORITH = '#b8a888';

// key: [name, role, look]
export const CAST = {
  erasmas: ['Fraa Erasmas', 'You', R('youth', 's0', '#7d6a52', 'short2', BROWN)],
  orolo: ['Fraa Orolo', 'Cosmographer of the Edharians', R('elder', 's3', EDHAR, 'short1', '#5e5850', { beard: 'scruff' })],
  jesry: ['Fraa Jesry', 'Your sharpest rival', R('youth', 's1', '#6e6458', 'short3', BLACK, { scale: 1.05, idle: 'arms' })],
  lio: ['Fraa Lio', 'Student of Vale-lore', R('youth', 's2', '#8a6a48', null, BLACK, { scalp: 0.7, scale: 1.02 })],
  arsibalt: ['Fraa Arsibalt', 'Scholar of Middle Orth', R('stout', 's0', '#7a7458', 'short1', AUBURN, { beard: 'scruff' })],
  ala: ['Suur Ala', 'Organizer of everything', R('maid', 's7', '#6a4a44', 'tail', BLACK, { idle: 'arms' })],
  tulia: ['Suur Tulia', 'Friend of your crop', R('maid', 's6', '#6c6450', 'bob', SAND)],
  barb: ['Barb', "Quin's son", R('child', 's0', '#80705a', 'short2', SAND)],
  flec: ['Artisan Flec', 'From extramuros', S('stout', 's3', '#8a6a30', '#3a4050', 'short3', BROWN, { beard: 'scruff' })],
  quin: ['Artisan Quin', 'From extramuros', S('broad', 's10', '#3c5a70', '#3a3a40', 'short1', BLACK, { scale: 0.95 })],
  hierarch: ['Hierarch', 'Aide to the Primate', R('elder', 's10', PURPLE, null, BLACK, { c3: '#d0b060' })],
  corlandin: ['Fraa Corlandin', 'First Among Equals, New Circle', R('elder', 's3', CIRCLE, 'short2', GREY, { c3: '#c8a060' })],
  tamura: ['Grandsuur Tamura', 'Examiner', R('matron', 's11', '#5a5048', 'bob', GREY, { idle: 'arms' })],
  fid: ['Fraa Holbane', 'Of your crop', R('youth', 's0', '#857258', 'short3', AUBURN)],
  haligastreme: ['Fraa Haligastreme', 'Head of the Edharians', R('elder', 's5', EDHAR, null, GREY, { beard: 'beard', hc: GREY })],
  ita: ['An Ita', 'Keeper of machines', S('youth', 's1', '#1c1c20', '#1c1c20', null, BLACK, { extra: 'hat', c3: '#222' })],
  sammann: ['Sammann', 'Ita', S('youth', 's1', '#1c1c20', '#1c1c20', null, BLACK, { extra: 'hat' })],
  cord: ['Cord', 'Your sib, machinist', S('maid', 's6', '#6a5a40', '#343c48', 'short2', BROWN)],
  delrakhones: ['Fraa Delrakhones', 'Warden Fendant', R('broad', 's3', PURPLE, 'short3', GREY, { c3: '#d0b060', idle: 'arms' })],
  trestanas: ['Suur Trestanas', 'Warden Regulant', R('matron', 's6', PURPLE, 'bob', DARK, { c3: '#d0b060', idle: 'arms' })],
  gredick: ['Fraa Gredick', 'Master of the Keys', R('stout', 's10', PURPLE, null, BLACK, { c3: '#d0b060' })],
  sline: ['Sline', 'From extramuros', S('broad', 's3', '#a03030', '#2a2a30', 'short3', DARK, { beard: 'scruff' })],
  varax: ['Varax', 'Inquisitor', R('elder', 's10', '#4a2a60', null, BLACK, { c3: '#e0c070', extra: 'hood' })],
  dath: ['Dath', 'Your cousin', S('youth', 's0', '#4a7a50', '#4a4038', 'short1', BROWN)],
  dancers: ['Edharian dancer', 'The tensor dance', R('maid', 's8', EDHAR, 'afro', BLACK, { idle: 'dance' })],
  mayor: ['The mayor', 'Draped in an imitation chord', R('stout', 's3', '#a08848', 'short2', GREY, { c3: '#e8c040', beard: 'beard' })],
  spelikon: ['Fraa Spelikon', "The Regulant's examiner", R('elder', 's3', PURPLE, 'short3', GREY, { c3: '#d0b060' })],
  rotha: ['Rotha', 'Shorthand recorder', R('maid', 's7', '#6a4a80', 'bob', BLACK, { c3: '#d0b060' })],
  paphlagon: ['Fraa Paphlagon', 'Metatheorician', R('elder', 's4', '#44546a', 'short1', WHITE, { beard: 'beard' })],
  jad: ['Fraa Jad', 'Millenarian', R('elder', 's5', '#6a5c48', null, GREY, { beard: 'scruff', c2: '#4a3e30', c3: '#7a6a50', scalp: 0.1 })],
  ferman: ['Ferman Beller', 'Bazian volunteer', S('stout', 's3', '#6a7a8a', '#4a4438', 'short2', GREY)],
  crade: ['Ganelial Crade', 'Counter-Bazian of Samble', S('youth', 's0', '#6a4a30', '#3a4048', 'short1', AUBURN, { scale: 0.97, idle: 'arms' })],
  yul: ['Yulassetar Crade', 'Wilderness guide', S('broad', 's3', '#b0602a', '#4a4034', 'short2', SAND, { beard: 'beard', scale: 1.05 })],
  criscan: ['Fraa Criscan', 'Fellow peregrin', R('youth', 's10', '#5a6a60', 'short2', DARK)],
  estemard: ['Estemard', "Orolo's old teacher", S('elder', 's4', '#7a6a58', '#4a4038', 'short1', WHITE, { beard: 'beard' })],
  brajj: ['Brajj', 'Watchful passenger', S('youth', 's3', '#3a3e48', '#2a2c32', 'short3', DARK, { idle: 'arms' })],
  laro: ['Laro', 'Laborer', S('stout', 's10', '#8a5a2a', '#3a3a3a', 'short3', BLACK, { beard: 'scruff' })],
  sark: ['Sark', 'Kelx officiant', R('elder', 's10', '#5a6a78', null, BLACK, { c3: '#c0c0c0' })],
  alwash: ['Alwash', 'Kelx faithful', S('broad', 's5', '#5a6a50', '#3a3a40', null, BLACK, { beard: 'scruff' })],
  osa: ['Fraa Osa', 'Of the Ringing Vale', R('broad', 's10', VALE, null, BLACK, { scalp: 0.3, c3: '#2a2a2a', scale: 0.98 })],
  spry: ['Suur Spry', 'Keeper of Orithena', R('maid', 's7', ORITH, 'bob', BROWN)],
  landasher: ['Landasher', 'Orithenan', R('youth', 's2', ORITH, 'afro', BLACK)],
  soldier: ['Suited trooper', 'Saecular Power', S('broad', 's3', '#c8c8b8', '#a8a898', null, BLACK, { extra: 'veil', c2: '#a8a898', suitK: 0.6 })],
  maroa: ['Suur Maroa', 'Fifth Sconic', R('maid', 's8', '#4a6a6a', 'afro', BLACK)],
  matarrhite: ['Matarrhite', 'Veiled contingent', R('elder', 's3', '#3a3430', null, BLACK, { extra: 'veil', c3: '#6a5a48' })],
  choir: ['Cantor', 'Of the Convox', R('maid', 's6', '#8a7a40', 'tail', AUBURN)],
  lodoghir: ['Fraa Lodoghir', 'Procian of Muncoster', R('elder', 's4', '#8a2a34', 'short2', WHITE, { c3: '#e0b860', idle: 'arms' })],
  crowd: ['The Plenary', 'Thousands listening', R('stout', 's5', '#6a6048', 'short3', BLACK)],
  emman: ['Emman Beldo', 'Rocket engineer', S('youth', 's0', '#3a4458', '#2a2e38', 'short2', BROWN)],
  foral: ['Ignetha Foral', 'Madame Secretary', S('matron', 's9', '#2e3a50', '#2a2e38', 'bob', GREY)],
  magnath: ['Magnath Foral', 'Heritor of Elkhazg', R('elder', 's4', '#7a6a40', 'short1', WHITE, { c3: '#c8a040' })],
  moyra: ['Grandsuur Moyra', 'Lorite', R('matron', 's11', '#6a5a70', 'bob', WHITE)],
  zhvaern: ["Zh'vaern", 'Matarrhite', R('youth', 's0', '#3a3430', null, BROWN, { extra: 'veil', c3: '#6a5a48' })],
  jules: ['Jules Verne Durand', 'Linguist of Laterre', R('youth', 's0', '#4a4038', 'short1', BROWN, { beard: 'scruff' })],
  asquin: ['Suur Asquin', 'Doyn', R('maid', 's7', '#5a6a48', 'bob', BLACK)],
  odru: ['Gan Odru', 'Forty-third Gan of Urnud', R('elder', 's10', '#c8b890', null, BLACK, { c3: '#b08030', tint: '#e8d8c8', scalp: 0 })],
  sildanic: ['Fraa Sildanic', 'Physician of Rambalf', R('elder', 's5', '#a8a8a0', 'short3', GREY)],
  // opponents of the second tendency
  vell: ['Suur Vell', 'Procian', R('maid', 's6', '#8a2a34', 'tail', AUBURN, { c3: '#e0b860' })],
  ostrey: ['Fraa Ostrey', 'Procian', R('youth', 's2', '#8a2a34', 'short3', BLACK, { c3: '#e0b860' })],
  imre: ['Suur Imre', 'Halikaarnian', R('maid', 's8', '#2e4e80', 'afro', BLACK, { c3: '#a8c8f0' })],
  tavener: ['Fraa Tavener', 'Halikaarnian', R('youth', 's1', '#2e4e80', 'short1', BLACK, { c3: '#a8c8f0' })],
  // statues
  cnous: ['Cnoüs', 'The stonemason', R('elder', 's4', '#d8d0c4', null, GREY, { stone: 1, pose: 'stagger', poseT: 0.5 })],
  hylaea: ['Hylaea', "Cnoüs's daughter", R('maid', 's6', '#d8d0c4', null, GREY, { stone: 1, pose: 'cast', poseT: 0.25 })],
  thelenes: ['Thelenes', 'Of Ethras', R('broad', 's3', '#d8d0c4', null, GREY, { stone: 1, pose: 'talk', poseT: 1 })],
  amnectrus: ['Amnectrus', 'Warden Fendant of the Third Sack', R('broad', 's3', '#8a6a40', null, GREY, { stone: 1, suitK: 1, pose: 'arms', poseT: 1 })],
};

// Objects: [label, pieces]. A string is a kit piece; arrays stack pieces.
const on = (k, o = {}) => [{ k: 'stand' }, { k, y: 0.95, ...o }];
export const THINGS = {
  book: ['Book', [{ k: 'lectern' }]], scaffold: ['Scaffold', [{ k: 'scaffold', s: 0.6 }]], floor: ['Worn floor', [{ k: 'stone3', s: 0.7 }, { k: 'stele', s: 0.6 }]],
  ants: ['Ant war', [{ k: 'rock3', s: 0.6 }, { k: 'tuft', x: 0.6, s: 1.5 }]], herbs: ['Herb bed', [{ k: 'bush2', s: 0.8 }, { k: 'bloom', x: 0.7, s: 2 }, { k: 'bloom', x: -0.6, z: 0.3, s: 2 }]],
  wall: ['Wall', [{ k: 'lowwall', s: 0.7 }]], stairs: ['Stairs', [{ k: 'stairs', s: 0.6 }]], screen: ['Screen', [{ k: 'console' }]],
  meteorite: ['Meteorite', [{ k: 'plinth' }, { k: 'meteorite', y: 1.7, s: 0.3 }]], weights: ['Clock weights', [{ k: 'w_octa', y: 0.62, s: 0.6 }]],
  capstan: ['Capstan', [{ k: 'capstan', s: 0.4 }]], window: ['Window', [{ k: 'stele' }]], carrot: ['Kitchen table', on('pot', { s: 0.8 })],
  slate: ['Chalkboard', [{ k: 'chalkboard', s: 0.8 }]], wheel: ['Water-wheel', [{ k: 'waterwheel', y: 1.2, s: 0.4 }]],
  statue: ['Monument', [{ k: 'obelisk', s: 0.6 }]], weeds: ['Blithe', [{ k: 'bush3' }, { k: 'bloom', x: 0.8, s: 2.2, tint: 0x80ff90 }]],
  house: ['Shelter', [{ k: 'shack', s: 0.5 }]], letter: ['Letter', on('scroll', { s: 1.6 })], machine: ['Machine', [{ k: 'machine', s: 0.5 }]],
  curtain: ['Red curtain', [{ k: 'curtain', s: 0.35 }]], console: ['Console', [{ k: 'console' }]], part: ['Machined part', on('part', { s: 1.4 })],
  portcullis: ['Portcullis', [{ k: 'portcullis', s: 0.6 }]], gears: ['Clockwork', [{ k: 'gear', y: 1.2, s: 0.5 }]], tablet: ['Tablet', on('tablet', { s: 1.6 })],
  eye: ["Clesthyra's Eye", [{ k: 'eye' }]], vista: ['Vista', [{ k: 'stele' }]], wedge: ['The wedge', [{ k: 'wedge', s: 0.4 }]],
  fresco: ['Fresco', [{ k: 'frame' }]], cake: ['Cake', on('cake', { s: 1.3 })], ropes: ['Bell-ropes', [{ k: 'bell', y: 1.6, s: 0.5 }, { k: '#cyl', mat: 'cloth', x: 0.3, y: 0, z: 0, r: 0.03, h: 1.8, n: 5, tint: 0xc0a070 }, { k: 'stand', s: 0.6 }]],
  aerocraft: ['Aerocraft', [{ k: 'aerocraft', y: 2.2, s: 0.2 }]], cask: ['Cask', [{ k: 'barrel', s: 1.2 }]], tree: ['Tree', [{ k: 'tree3', s: 0.6 }]],
  frame: ['Drawing frame', [{ k: 'starframe' }]], well: ['The well', [{ k: 'well', s: 0.7 }]], telescope: ['Telescope', [{ k: 'telescope', s: 0.35 }]],
  mount: ['Vineyard mount', [{ k: 'trellis', s: 0.7 }, { k: 'dish', x: 1, z: 0.8, s: 0.5 }]], hive: ['Beehive', [{ k: 'hive', s: 1.2 }]],
  flowers: ['Wildflowers', [{ k: 'stand' }, { k: 'bucket', y: 0.95, s: 0.8 }, { k: 'bloom', y: 1.2, s: 0.8 }]], pinhole: ['Pinhole', [{ k: 'starframe' }]],
  chart: ['Chart', [{ k: 'starframe' }]], globe: ['Globe', [{ k: 'globe' }]], beam: ['Red beam', [{ k: 'stele' }, { k: '#cyl', mat: 'glow', x: 0, y: 1.4, z: 0, r: 0.05, h: 40, n: 6, tint: 0xff2010 }]],
  cartabla: ['Navigation set', [{ k: 'console' }]], proof: ['The proof', [{ k: 'frame' }]], candle: ['Candle', on('candle', { s: 1.6 })],
  graph: ['Diagram', [{ k: 'chalkboard', s: 0.8 }]], kiln: ['Kiln', [{ k: 'kiln', s: 0.6 }]], analemma: ['Analemma', [{ k: 'analemma', s: 0.3 }, { k: 'stele', s: 0.7 }]],
  suitsack: ['Suitsacks', [{ k: 'crate' }]], fossil: ['Fallen rock', [{ k: 'rock2', s: 0.6 }]], stove: ['Stove', [{ k: 'stove', s: 0.5 }]], ruins: ['Ruins', [{ k: 'gbroken' }]],
  ramp: ['Parking ramp', [{ k: 'bones', s: 0.3 }]], tower: ['Tower', [{ k: 'stele' }]], lumber: ['Shoring lumber', [{ k: 'lumber', s: 0.8 }]],
  sledge: ['Sledge', [{ k: 'sledge', s: 0.4 }]], convoy: ['Convoy', [{ k: 'drummon', s: 0.4 }]], bar: ['Ration bar', [{ k: 'crate' }]],
  crevasse: ['Crevasse', [{ k: 'icespire', s: 0.4 }]], sphere: ['Sphere', [{ k: '#ball', mat: 'glow', x: 0, y: 0.8, z: 0, r: 0.5, tint: 0x803020 }]],
  probe: ['Probe', [{ k: 'pod', y: 1, s: 0.7 }]], gate: ['Gate', [{ k: 'bigdoor', s: 0.7 }]], teglon: ['Teglon tiles', [{ k: 'stone3' }, { k: 'stele', s: 0.5 }]],
  contrail: ['Sky tracks', [{ k: 'starframe' }]], chute: ['Parachute', [{ k: 'tent', s: 0.7, tint: 0xffe0c0 }]], capsule: ['Capsule', [{ k: 'capsule', s: 0.5 }]],
  vials: ['Four vials', on('vials', { s: 2 })], ring: ['Ring', on('bowl', { s: 1 })], precipice: ['The Precipice', [{ k: 'stele' }]],
  flash: ['The flash', [{ k: 'starframe' }]], egg: ['Heavy pod', [{ k: 'pod', y: 0.9, s: 0.8 }]], gyro: ['Momentum wheels', [{ k: 'orrery', s: 0.8 }]],
  bowl: ['Copper bowl', on('bowl', { s: 1.6 })], badge: ['Badge', on('tablet', { s: 1 })], monyafeek: ['Monyafeek', [{ k: 'monyafeek', s: 0.7 }]],
  balloon: ['Balloon', [{ k: 'balloon', y: 1.4, s: 0.07 }]], reactor: ['Reactor', [{ k: 'reactor', s: 0.6 }]], blanket: ['Foil blanket', [{ k: 'pod', y: 0.8, s: 0.7 }]],
  decoy: ['Decoy', [{ k: 'monyafeek', s: 0.6 }]], tether: ['Tether', [{ k: 'solar', y: 0.6, s: 0.25 }]], orbstack: ['Orbstack', [{ k: 'orbstack', y: 1.2, s: 0.018 }]],
  valve: ['Valve', [{ k: 'valve', s: 0.4 }]], orb: ['Orb', [{ k: 'orbstack', y: 1.2, s: 0.018 }]], tea: ['Tea', on('bowl', { s: 1.2 })],
  keypad: ['Keypad', [{ k: 'console' }]], coffin: ['Coffin', [{ k: 'coffin' }]], barge: ['Barge', [{ k: 'stele' }]],
  vines: ['Vines', [{ k: 'trellis', s: 0.7 }]], stone: ['Cornerstone', [{ k: 'cornerstone', s: 0.5 }]], bottle: ['Bottle', on('bucket', { s: 0.8 })],
};
// Per-chapter substitutions where a generic key means something else.
const ALT = { '2:screen': ['Chancel screen', [{ k: 'screenwall', s: 0.25 }]], '42:screen': ["Thousanders' screen", [{ k: 'screenwall', s: 0.25 }]], '24:screen': ['Pinpricked leaf', [{ k: 'starframe' }]],
  '20:well': ['The chronochasm', [{ k: 'gear', y: 1.2, s: 0.5 }]], '30:wall': ["Orolo's wall", [{ k: 'starframe' }]], '43:analemma': ['Analemma', [{ k: 'analemma', s: 0.3 }, { k: 'stele', s: 0.7 }]],
  '39:tree': ['Family tree of thought', [{ k: 'tree3', s: 0.6 }]], '26:vista': ['The crag', [{ k: 'stele' }]] };

export const isPerson = k => !!CAST[k];
export const nameOf = (k, ch) => (CAST[k] || ALT[ch + ':' + k] || THINGS[k] || [k])[0];
export const shortName = k => nameOf(k).replace(/^(Grand)?(Fraa|Suur|Artisan) /, '').replace('Yulassetar Crade', 'Yul').replace('Ganelial Crade', 'Gnel').replace('Jules Verne Durand', 'Jules');
export const thing = (k, ch) => (ALT[ch + ':' + k] || THINGS[k] || THINGS.book)[1];

// Dress for the era: no bolts under open sky on the road, suits in orbit.
export function lookOf(k, ch = 0, L = null) {
  const base = { ...(CAST[k] || CAST.fid)[2] };
  if (base.stone) return base;
  const folk = L?.folk;
  if (folk === 'space' && k !== 'tulia') return { ...base, outfit: 'suit', c1: '#2a2c30', c2: '#222428', suitK: 0.7, extra: 'pack', idle: undefined };
  if (k === 'tulia' && ch === 51) return { ...base, ghost: 1 };
  if (k === 'erasmas' && ch === 2) Object.assign(base, { c1: '#a02020', c2: '#701818' });
  if (base.outfit === 'robe' && ch >= 27 && ch <= 37 && k !== 'osa' && k !== 'sark') {
    const warm = folk === 'arctic' || L?.id === 'wilds';
    return { ...base, outfit: 'suit', c1: warm ? '#9a5a30' : shade(base.c1, 1.1), c2: warm ? '#4a4038' : '#3a3a40', extra: 'pack' };
  }
  if (folk === 'arctic' && base.outfit === 'suit') base.extra = base.extra || 'pack';
  if (k === 'erasmas' && ch >= 16 && ch < 27) Object.assign(base, { c1: EDHAR, c2: shade(EDHAR, 0.7) });
  return base;
}
export function factionLook(look, f) {
  if (!f || look.stone) return look;
  const c1 = f === 1 ? '#8a2a34' : '#2e4e80';
  if (look.outfit === 'suit') return { ...look, c1: look.suitK ? (f === 1 ? '#6a3038' : '#30486a') : f === 1 ? '#8a3a40' : '#3a5888' };
  return { ...look, c1, c2: shade(c1, 0.7), c3: f === 1 ? '#e0b860' : '#a8c8f0' };
}

const MALE = ['youth', 'youth', 'stout', 'elder', 'broad'], FEM = ['maid', 'maid', 'matron'];
const SKIN = { youth: ['s0', 's1', 's2'], stout: ['s0', 's3', 's5', 's10'], elder: ['s3', 's4', 's5', 's10'], broad: ['s0', 's2', 's3', 's5'], maid: ['s6', 's7', 's8'], matron: ['s9', 's11', 's7'] };
export function folkLook(kind, seed) {
  const r = rng(hash(kind + seed)), fem = r() < 0.45, body = r.pick(fem ? FEM : MALE), skin = r.pick(SKIN[body]);
  const old = body === 'elder' || skin === 's9';
  const hc = old ? r.pick([GREY, WHITE]) : r.pick([DARK, BROWN, BLACK, BLACK, AUBURN, SAND]);
  const hair = fem ? r.pick(['bob', 'tail', 'short2', skin === 's8' || skin === 's11' ? 'afro' : 'bob']) : r.pick(['short1', 'short2', 'short3', null]);
  const o = { beard: !fem && r() < 0.3 ? r.pick(['beard', 'scruff']) : undefined, idle: r.pick(['idle', 'idle', 'arms', 'talk']) };
  let k = kind || 'avout'; if (k === 'mixed') k = r() < 0.5 ? 'avout' : 'folk';
  if (k === 'folk' || k === 'travel') return S(body, skin, r.pick(['#7a4a3a', '#3a5a7a', '#5a6a3a', '#8a7a5a', '#6a4a6a', '#a07a30']), r.pick(['#343c48', '#4a4038', '#2a2a30']), hair, hc, o);
  if (k === 'arctic') return S(body, skin, r.pick(['#c0602a', '#a03a2a', '#3a5a8a']), '#4a4038', hair, hc, { ...o, extra: 'pack' });
  if (k === 'space') return S(body, skin, '#2a2c30', '#222428', hair, hc, { ...o, suitK: 0.7, extra: 'pack', idle: undefined });
  if (k === 'convox') { const v = r(); if (v < 0.15) return R(body, skin, '#3a3430', null, hc, { extra: 'veil' }); return R(body, skin, r.pick([EDHAR, CIRCLE, FAAN, VALE, '#8a7a40', '#6a5a70', '#a8a8a0', '#3a6a6a']), hair, hc, o); }
  return R(body, skin, r.pick(['#7d6a52', '#6e6458', EDHAR, '#6c6450', '#7a4a44', FAAN]), hair, hc, o);
}

// Who races you for the sources. The chapter's interlocutor still faces you in Dialog.
const PEERS = [[0, ['jesry', 'lio', 'ala', 'arsibalt', 'tulia']], [15, ['arsibalt', 'lio', 'tulia', 'jesry', 'barb']], [27, ['lio', 'arsibalt', 'barb']], [31, ['crade', 'sammann', 'cord', 'yul']], [35, ['brajj', 'laro']],
  [37, ['sammann', 'crade']], [38, ['spry', 'landasher']], [41, ['jesry', 'lio', 'arsibalt', 'emman']], [43, ['vell', 'ostrey', 'imre']], [50, ['jesry', 'arsibalt', 'lio']], [55, ['jesry', 'vell', 'imre']], [58, ['arsibalt', 'lio']]];
export function racerFor(ch, f = 0) {
  if (ch.act === 'faction' || ch.id < 33 || ch.id >= 58) {
    if (!ch.src.some(s => s[0] === ch.rival) && ch.rival !== 'orolo' && ch.rival !== 'jad') return ch.rival;
  } else if (f) {
    // After the turn an echo of the other tendency contests every source.
    const pool = (f === 1 ? ['imre', 'tavener'] : ['vell', 'ostrey']).filter(k => !ch.src.some(s => s[0] === k));
    return pool[ch.id % pool.length];
  }
  if (!ch.src.some(s => s[0] === ch.rival) && ch.rival !== 'jad') return ch.rival;
  let pool = PEERS[0][1]; for (const [i, p] of PEERS) if (ch.id >= i) pool = p;
  const free = pool.filter(k => !ch.src.some(s => s[0] === k));
  return free.length ? free[ch.id % free.length] : 'fid';
}
