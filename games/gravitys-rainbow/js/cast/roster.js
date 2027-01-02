// Who wears what. Garment slots: main, legs, shirt, tie, buttons, belt, trim, accessory.
// Hats: cloth, band, peak, badge. Faces come from tests/gravitys-rainbow/art/cast/looks.py.

const W = (g, ...m) => ({ g, m: m.map(x => x || m[0]) });
const shoes = (g, c, sock = '#2a2622', t = 'leather') => W(g, `${t}:${c}`, `jersey:${sock}`);
const specs = (g = 'specs', c = 'horn:#2a1a10') => ({ g, m: [c, c], lens: 1 });
const BRASS = 'brass', HORN = 'horn:#2a2018', BONE = 'horn:#cfc6b0';

const KHAKI = '#6e5f40', KHAKI_SHIRT = 'shirt:#a8946c', KHAKI_TIE = 'wool:#6a5a3a';
const ukDress = (g, c = KHAKI) => W(g, `serge:${c}`, `serge:${c}`, KHAKI_SHIRT, KHAKI_TIE, BRASS, 'polish:#5a2e18', null, 'stripe:#7a2a30');
const usDress = (g, c = '#4f4630') => W(g, `serge:${c}`, 'wool:#8a7868', 'shirt:#a89878', 'wool:#8c7c5c', BRASS, null, null, 'stripe:#3a4a7a');

export const ROSTER = {
  tantivy: { height: 1.80, age: 25, body: 'm_avg', hair: 'officer', hairColor: '#a8844e', hairP: { rough: 0.42, shine: 1.0 }, eyes: '#5a7a90', rest: ['warm', 0.35], style: 'upright',
    wear: [ukDress('uk_dress', '#74643f'), shoes('oxfords', '#4a2a16', '#5a4e34')] },
  bloat: { height: 1.76, age: 31, body: 'm_heavy', hair: 'slickpart', hairColor: '#6e4e30', hairP: { rough: 0.3, shine: 1.3 }, beard: 'tache', eyes: '#6a6448', rest: ['smug', 0.4],
    style: { posture: 'heavy', chest: 0.06, head: -0.04 }, skin: { rough: -0.03 },
    wear: [ukDress('uk_dress_h', '#6a5c3e'), shoes('oxfords', '#3e2214', '#5a4e34', 'polish'), W('satchel', 'leather:#5c3a20', BRASS), W('pipe', 'wood:#4a2412', 'horn:#141210')] },
  osbie: { height: 1.79, age: 26, body: 'm_slight', hair: 'wispy', hairColor: '#8a4424', eyes: '#6a8090', rest: ['curious', 0.3], style: { posture: 'slouch', energy: 0.7 },
    wear: [W('gown', { t: 'velvet', c: '#5a1c24', c2: '#8a6a34' }, 'wool:#4a4640', 'shirt:#cfc8b8', null, BONE, null, 'satin:#2a1c30', 'canvas:#6a2a24'), shoes('brogues', '#3a2618')] },
  jessica: { height: 1.66, age: 24, sex: 'f', body: 'f_avg', hair: 'pageboy', hairColor: '#3e2618', hairP: { rough: 0.38, shine: 1.1 }, eyes: '#6a5a3a', rest: ['warm', 0.25], lashes: 1.6,
    wear: [W('ats', 'serge:#6c5e42', 'serge:#6c5e42', KHAKI_SHIRT, KHAKI_TIE, BRASS, null, 'stocking:#8a7460'), shoes('f_shoes', '#3e2416', '#8a7460')] },
  pointsman: { height: 1.82, age: 52, body: 'm_slight', hair: 'receding', hairColor: '#5e544a', eyes: '#6c7c84', rest: ['cold', 0.35], style: { posture: 'tense', lean: 0.04 },
    wear: [W('labcoat', 'drill:#c8c6bc', 'wool:#3c3a38', 'shirt:#d4d0c4', 'silk:#3a2a30', BONE, null, null, 'tweed:#5a5244'), shoes('oxfords', '#1e1a18')] },
  eventyr: { height: 1.78, age: 55, body: 'm_slight', hair: 'swept', hairColor: '#2e2824', eyes: '#4a3a2a', rest: ['tired', 0.3], style: { posture: 'tired', energy: 0.3 }, blink: 0.7,
    wear: [W('suit', 'suiting:#26262a', 'suiting:#26262a', 'shirt:#c8c4ba', 'silk:#1c1c20', 'horn:#141414'), shoes('oxfords', '#161414')] },
  dodson: { height: 1.72, age: 70, body: 'm_avg', hair: 'silver', hairColor: '#b8b4ac', eyes: '#70808a', rest: ['thinking', 0.3], style: { posture: 'old', lean: 0.14, slouch: 0.26 },
    wear: [W('navy', { t: 'serge', c: '#1c2232', c2: '#b8963e', r2: 0.4 }, 'serge:#1c2232', 'shirt:#d8d6d0', 'silk:#141414', BRASS, null, null, 'stripe:#2a4a7a'), shoes('oxfords', '#141212', '#141414', 'polish'), specs('wire', 'gold:#b0a080')] },
  saure: { height: 1.68, age: 76, body: 'm_slight', hair: 'silver', hairColor: '#c0bab0', eyes: '#6a6a58', rest: ['amused', 0.4], aged: 0.5, style: { posture: 'old', energy: 0.6 },
    wear: [W('cardigan', 'worn:#5e5240', 'wool:#3e3a34', 'shirt:#b4ac98', null, HORN, null, 'rib:#54483a'), shoes('boots', '#2e241c')] },
  schnorp: { height: 1.82, age: 42, body: 'm_heavy', hair: 'crop', hairColor: '#3a2c22', eyes: '#5a4a34', rest: ['amused', 0.35], aged: 0.3, style: { posture: 'heavy', energy: 0.65 },
    wear: [W('flight', { t: 'leather', c: '#4e3020', c2: '#3a2c22', r2: 0.95, wear: 0.5 }, 'drill:#5a5444', null, null, 'metal:#8a8a88', null, 'fleece:#b8a888'), shoes('boots', '#3a2618')] },
  glimpf: { height: 1.62, age: 74, body: 'm_slight', hair: 'balding', hairColor: '#b0aca4', eyes: '#6a7478', rest: ['worried', 0.25], style: { posture: 'old', lean: 0.06 },
    wear: [W('suit_bow', 'tweed:#5c5448', 'wool:#4a4640', 'shirt:#d0ccc0', 'silk:#5a2024', HORN, null, null, 'wool:#6a5a40'), shoes('oxfords', '#2a1e16'), specs('wire', 'gold:#b8a070')] },
  tchitch: { height: 1.84, age: 38, body: 'm_avg', hair: 'underhat', hairColor: '#4a3a2c', eyes: '#6a7a80', rest: ['cold', 0.4], steel: 1, aged: 0.25, style: { posture: 'upright', stance: 0.04 },
    wear: [W('greatcoat', 'heavywool:#5e5a52', 'wool:#3a3c44', 'drill:#5e5a40', 'wool:#5e5a40', BRASS, 'leather:#4a2c18', 'heavywool:#56524a'), shoes('tallboots', '#161412', '#161412', 'polish'),
      W('peaked', 'wool:#56523e', 'wool:#7a1e1c', 'polish:#141210', BRASS)] },
  waxwing: { height: 1.80, age: 36, body: 'm_avg', hair: 'underhat', hairColor: '#1e1814', eyes: '#3e2c1e', rest: ['sly', 0.35], style: { posture: 'proud', chest: 0.05, lean: -0.02 },
    wear: [W('suit_db', 'stripe:#3a3e48', 'stripe:#3a3e48', 'shirt:#dcd8d0', 'silk:#8a2a24', 'horn:#1a1a1c'), shoes('oxfords', '#1a1412', '#222', 'polish'), W('fedora', 'felt:#4a4a4c', 'satin:#1c1c1e')] },
  squali: { height: 1.76, age: 38, body: 'm_avg', hair: 'swept', hairColor: '#1c1612', hairP: { rough: 0.32, shine: 1.2 }, eyes: '#3a281a', rest: ['determined', 0.35], aged: 0.2, style: { posture: 'tense' },
    wear: [W('overcoat', 'heavywool:#3e3a36', 'wool:#2e2c2a', null, null, HORN, null, null, 'knit:#7a3a2a'), shoes('oxfords', '#1c1612')] },
  gustav: { height: 1.83, age: 46, body: 'm_slight', hair: 'receding', hairColor: '#2e2620', eyes: '#5a5e58', rest: ['contempt', 0.3], aged: 0.25, style: { posture: 'slouch', energy: 0.3 },
    wear: [W('suit', 'suiting:#34302c', 'suiting:#34302c', 'shirt:#bcb6a8', 'silk:#2c3038', 'horn:#181614'), shoes('brogues', '#1e1814')] },
  warden: { height: 1.74, age: 56, body: 'm_avg', hair: 'underhat', hairColor: '#5a524a', eyes: '#5e6a70', rest: ['tired', 0.3], aged: 0.45,
    wear: [W('arp', 'serge:#262c3a', 'serge:#262c3a', null, null, 'horn:#1a1a1a', null, 'canvas:#6e6650', 'cotton:#b8a878'), shoes('boots', '#181614'),
      W('tinhat', { t: 'paint', c: '#2a2c2e', c2: '#d8d6cc' }, 'canvas:#6a6048')] },
  zhlubb: { height: 1.75, age: 58, body: 'm_heavy', hair: 'thin', hairColor: '#3a322c', eyes: '#4e4034', rest: ['smug', 0.3], style: 'heavy', skin: { rough: -0.04 },
    wear: [W('loud', { t: 'check', c: '#8a6a2e', c2: '#4a2a1a' }, { t: 'check', c: '#8a6a2e', c2: '#4a2a1a' }, 'shirt:#c8b890', 'silk:#7a3a1a', 'horn:#3a2414'), shoes('oxfords', '#5a3420', '#4a3a2a', 'polish')] },
  watcher: { height: 1.80, age: 40, body: 'm_avg', hair: 'underhat', hairColor: '#2a221c', eyes: '#5a6064', rest: ['cold', 0.4], style: { posture: 'upright', energy: 0.3 },
    wear: [W('trench', 'gabardine:#2e2e30', 'wool:#242426', 'shirt:#b8b6b0', 'silk:#1a1a1c', 'horn:#141414'), shoes('oxfords', '#141212'), W('fedora', 'felt:#26262a', 'satin:#141416')] },
  guard: { height: 1.79, age: 24, body: 'm_avg', hair: 'underhat', hairColor: '#2a2018', eyes: '#4a3a28', rest: ['stern', 0.3], aged: 0.35, style: 'upright',
    wear: [W('sentry', 'serge:#565a48', 'serge:#565a48', null, null, 'metal:#7a7a74', 'canvas:#7a7058', 'canvas:#6e6650'), shoes('boots', '#2a2018'), W('helmet', 'paint:#4e5444', 'canvas:#6a6048')] },
  agent: { height: 1.78, age: 30, body: 'm_avg', hair: 'underhat', hairColor: '#1e1814', eyes: '#3a281a',
    wear: [W('trench', 'gabardine:#6a604e', 'wool:#3a3834', 'shirt:#c8c4b8', { t: 'silk', c: '#5a2a2a', tint: true }, HORN), shoes('oxfords', '#2a1e16'), W('fedora', { t: 'felt', c: '#4a443a', tint: true }, 'satin:#1e1a16')] },
  slothrop: { height: 1.86, age: 28, body: 'm_slight', hair: 'tousle', hairColor: '#5a3e28', eyes: '#6a7a80', rest: ['worried', 0.2], aged: 0.2, style: { posture: 'slouch' },
    wear: [usDress('us_dress'), shoes('oxfords', '#5a3420', '#5a5040')] },
  rocketman: { height: 1.86, age: 28, body: 'm_slight', face: 'slothrop', hair: 'underhat', hairColor: '#5a3e28', eyes: '#6a7a80', rest: ['determined', 0.3], style: 'proud',
    wear: [usDress('us_dress'), shoes('tallboots', '#2a1c14'), W('cape', 'velvet:#1e4a2a', 'gold'), W('horned', 'metal:#a8acb0', 'gold', 'ivory:#d8ccb0')] },
  pirate: { height: 1.83, age: 35, body: 'm_avg', hair: 'officer', hairColor: '#3a2a1e', eyes: '#5e6e74', rest: ['determined', 0.2], style: 'upright',
    wear: [ukDress('uk_dress', '#685a3c'), shoes('oxfords', '#3e2214', '#5a4e34', 'polish')] },
  roger: { height: 1.78, age: 30, body: 'm_avg', hair: 'curly', hairColor: '#2e221a', eyes: '#4a3a2a', rest: ['thinking', 0.3], aged: 0.15, style: { posture: 'slouch', slouch: 0.1 },
    wear: [W('tweed', 'tweed:#6a5a44', 'wool:#4e4a44', 'shirt:#c4c0b4', 'knit:#3a4a34', HORN, null, null, 'knit:#6a4a30'), shoes('brogues', '#3e2818'), specs()] },
  major: { height: 1.82, age: 44, body: 'm_heavy', hair: 'underhat', hairColor: '#8a6a48', eyes: '#6a8090', rest: ['stern', 0.35], style: { posture: 'heavy', chest: 0.08 },
    wear: [usDress('us_dress_h'), shoes('oxfords', '#5a3420', '#5a5040', 'polish'), W('crusher', 'serge:#4f4630', 'wool:#3e3626', 'polish:#4a2a16', BRASS)] },
};

// Other looks for the people met more than once.
const VARY = {
  watcher: [
    {},
    { face: 'gustav', height: 1.84, body: 'm_slight', wear: [W('overcoat', 'heavywool:#2a2a2c', 'wool:#242426', null, null, HORN, null, null, 'knit:#3a3a3c'), shoes('oxfords', '#141212'), W('homburg', 'felt:#222224', 'satin:#121214')] },
    { face: 'waxwing', height: 1.75, wear: [W('trench', 'gabardine:#3a3630', 'wool:#2a2826', 'shirt:#b0aca4', 'silk:#2a2020', HORN), shoes('oxfords', '#1a1412'), W('fedora', 'felt:#34302c', 'satin:#181614')] },
  ],
  guard: [
    {},
    { face: 'tchitch', height: 1.83, wear: [W('sentry', 'serge:#5c5844', 'serge:#5c5844', null, null, 'metal:#7a7a74', 'leather:#3a2a1c', 'canvas:#6e6650'), shoes('boots', '#221a14'), W('helmet', 'paint:#52564a', 'leather:#3a2a1c')] },
    { face: 'pirate', height: 1.74, hairColor: '#3a2a1e', wear: [W('sentry', 'serge:#50544a', 'serge:#50544a', null, null, 'metal:#7a7a74', 'canvas:#7a7058', 'canvas:#6e6650'), shoes('boots', '#2a2018'), W('sidecap', 'serge:#50544a', 'metal:#8a8a84')] },
  ],
  agent: [{}, { face: 'squali', height: 1.75 }, { face: 'pirate', height: 1.82, hairColor: '#3a2a1e' }],
};

const made = new Map();
export const variants = id => (VARY[id] ? VARY[id].length : 1);

/** The recipe for a character, or null. */
export function recipe(id, seed = 0) {
  const r = Object.prototype.hasOwnProperty.call(ROSTER, id) ? ROSTER[id] : null;
  if (!r) return null;
  const n = variants(id), v = n > 1 ? Math.abs(Math.floor(+seed || 0)) % n : 0, key = v ? `${id}#${v}` : id;
  if (!made.has(key)) made.set(key, { face: id, sex: 'm', ...r, ...(VARY[id]?.[v] || {}), id, key });
  return made.get(key);
}
