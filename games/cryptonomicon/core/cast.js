// How everyone in the book looks: a body, a face, dyed garments and hair, a hat.
import { hash, rng } from './util.js';

const KHAKI = 0x8a7a55, OLIVE = 0x5c5a3c, NAVY = 0x1e2433, IJA = 0x7d6c45, GREY = 0x4a4d52, BLACK = 0x232326, WHITE = 0xcfcabb;
const L = (body, top, bot, o = {}) => ({ body, top, bot, ...o });
const U = (body, c, o) => L(body, c, c, o);

export const TYPES = {
  marine: U('marine', OLIVE, { hat: 'helmet' }),
  raider: U('marine', 0x56603c, { hat: 'bushhat' }),
  soldier: U('marine', 0x6b6040, { hat: 'helmet' }),
  tommy: U('marine', 0x6e5c3c, { hat: 'brodie' }),
  german: U('marine', 0x555a58, { hat: 'helmet' }),
  jsoldier: U('goto', IJA, { hat: 'fieldcap' }),
  jofficer: U('goto', 0x6e6040, { hat: 'peaked' }),
  sailor: L('khaki', 0x4a5a78, 0x2c3650, { hat: 'sailorcap' }),
  officer: U('khaki', KHAKI, { hat: 'peaked' }),
  navy: L('navy'),
  huk: L('civ', 0x6a6448, 0x4a4434, { hat: 'bushhat' }),
  porter: L('worker', 0x4a5468, 0x3a3e48, { hat: 'salakot' }),
  worker: L('worker', 0x8a8070, 0x5a5044),
  builder: L('worker', 0xc07a28, 0x3a4250, { hat: 'hardhat' }),
  local: L('civ', 0xc8c0a8, 0x6a6050),
  local90: L('civ', 0x6a8aa0, 0x3a3a40),
  filipina: U('glory', 0xb8a888),
  civ40: U('suit', 0x4c463e, { hat: 'fedora' }),
  woman40: U('mary', 0x6a4a50, { hair: 0x3a2818 }),
  wren: L('wren', 0xb8c0cc, NAVY),
  nurse: U('nurse', 0xd8d8d0),
  student: L('knit', 0x5a5048, 0x4a4a48),
  hacker: L('civ', 0x3a3a40, 0x34405a),
  suit: L('suit'),
  woman90: L('woman'),
  priest: U('suit', BLACK),
  rival: U('marine', 0x3a3a36, { hat: 'bushhat' }),
};
const VARY = [0x7a4a3a, 0x4a5a6a, 0x6a6a50, 0x8a8070, 0x5a4a5a, 0x3e5a50, 0x9a8a6a, 0x50505a];

const NAMED = {
  'Bobby Shaftoe': U('marine', OLIVE, { h: 1.02, w: 1.06 }),
  'Lawrence Waterhouse': U('khaki', KHAKI, { h: 1.03, w: 0.96 }),
  'Enoch Root': U('root', 0x6a5440, { hair: 0x6a3420, hairK: 0.75 }),
  'Goto Dengo': U('goto', IJA, { hat: 'fieldcap' }),
  'Alan Turing': L('knit', 0x6a6458, 0x4a4a4a, { h: 1.0 }),
  'Rudy von Hacklheber': L('shirt', 0xb8b4a8, 0x3a3a40, { hair: 0x6a5030, hairK: 0.7, h: 1.06 }),
  'Günter Bischoff': L('navy', null, null, { h: 1.02 }),
  'Oberleutnant Beck': L('shirt', 0x6a6e70, 0x2a2e36, { hair: 0x8a7048 }),
  'Otto': L('old', 0x4a4a3a, 0x3a3630, { w: 1.12 }),
  'Julieta Kivistik': U('mary', 0x4a5a6a),
  'Glory': U('glory', 0xc8b8a0),
  'Mary Smith': U('mary', 0x5a7a6a, { hair: 0x6a3420, hairK: 0.755, h: 0.95 }), 'Mary cCmndhd': U('mary', 0x5a7a6a, { hair: 0x6a3420, hairK: 0.755, h: 0.95 }),
  'Mrs. McTeague': U('mary', 0x5a5060, { hair: 0x8a8a8a, w: 1.1 }),
  'Earl Comstock': U('khaki', KHAKI, { w: 1.08, hat: 'peaked', mood: 'smug' }),
  'General MacArthur': U('khaki', 0x9a8a62, { hat: 'peaked', h: 1.05, mood: 'proud' }),
  'Colonel Chattan': U('khaki', 0x7a6848, { hat: 'peaked', h: 1.04 }),
  'Commander Schoen': U('old', 0x5e3a38, { hair: 0x8a8a8a }),
  'Reichsmarschall Göring': U('navy', 0x7a8698, { w: 1.3 }),
  'Lt. Ronald Reagan': U('khaki', KHAKI, { hair: 0x1e1814, h: 1.04 }),
  'Abraham Sinkov': U('khaki', KHAKI),
  'Captain Noda': TYPES.jofficer, 'Lt. Mori': U('goto', 0x74663f, { hat: 'peaked', w: 0.95 }), 'Lt. Ninomiya': TYPES.jofficer,
  'Wing': L('worker', 0x7a7468, 0x5a564c, { h: 1.03 }),
  'Uncle Jack': U('old', 0xc8bca0),
  'Lord Woadmire': U('old', 0x3a3a44), 'Ghnxh': U('old', BLACK, { hair: 0xb0b0b0 }),
  'Sergeant Frick': U('marine', KHAKI, { w: 1.12, h: 1.03 }),
  'Rod': U('marine', 0x8a7a50, { hat: 'bushhat', hair: 0x6a3420, hairK: 0.75, w: 1.08 }),
  'Avi': L('suit', 0x2a2c34, 0x2a2c34, { h: 1.04 }),
  'Amy Shaftoe': L('amy', null, null, { hair: 0x3e2a1c }),
  'Doug Shaftoe': L('marine', 0x7a7458, 0x5a5440, { hair: 0x8a8680, hairK: 0.7, w: 1.08, h: 1.04 }),
  'John Cantrell': L('randy', 0x4a4a50, 0x34405a),
  'Tom Howard': L('civ', 0x6a6a58, 0x4a4a40, { w: 1.1 }),
  'Eberhard Föhr': L('scholar', 0x3a4a5a, 0x3a3a40, { hair: 0x8a6a40, hairK: 0.7, h: 1.05 }),
  'Beryl Hagen': L('woman', 0x5a3a4a, 0x3a3a40),
  'Dr. Kepler': U('suit', 0x3a3c44, { hair: 0x9a9a9a }),
  'Goto Furudenendu': U('suit', 0x30343c),
  'Chester': L('randy', 0x6e3a34, 0x34405a, { w: 1.2, hair: 0x4a3424 }),
  'Andrew Loeb': L('root', 0x6a5a40, 0x4a4034, { w: 0.92, mood: 'cold' }),
  'Charlene': L('woman', 0x2e2e34, 0x2e2e34),
  'Dr. Kivistik': L('old', 0x5a5040, 0x4a443a),
  'The Sultan': U('suit', 0xb8a070, { w: 1.08 }),
  'Harvard Li': U('suit', 0x3a3a44, { w: 1.1 }),
  'Dr. Pragasu': L('suit', 0x4a4a50, 0x4a4a50, {}),
  'Mary Ann Carson': U('glory', 0x8a78a8),
  'Grandma Waterhouse': U('mary', 0x6a7a8a, { hair: 0xc0c0c0, h: 0.93 }),
  'Robin Shaftoe': U('marine', 0x4a5060, { h: 0.94, w: 0.92 }), 'Marcus Aurelius Shaftoe': U('marine', 0x5a5a44, { w: 1.08 }),
  'Devorah': L('woman', 0x7a6a5a, 0x3a3a44, { hair: 0x2a1e18 }),
  'Pekka': L('scholar', 0x2a2a2e, 0x2a2e3a),
  'Steve': L('civ', 0xc07a28, 0x3a4250, { hat: 'hardhat' }), 'German Engineer': L('shirt', 0xb0b8c0, 0x4a4a50, { hat: 'hardhat' }),
  'Fidel': L('civ', 0x8a8068, 0x5a5040, { h: 0.93, w: 0.92 }),
  'Nun': U('glory', 0xc8c8c0, { hat: 'veil' }), 'Margaret': U('mary', 0x4a4a50, { hair: 0x5a3a24 }),
  'Harriett Qrtt': U('mary', 0x6a5a48, { hair: 0x6a5a50, w: 1.1 }), 'Wren': TYPES.wren,
  'Villager': L('civ', 0x7a6a50, 0x5a4a38, { skin: 0xa88a78 }),
  'Angelo': L('shirt', 0x8a8478, 0x3a3a3a, { hair: 0x1a1410 }),
  'The General': U('goto', 0x6a5c3c, { hat: 'peaked', w: 1.05 }),
  'Uncle Red': L('old', 0x6a5a48, 0x4a4a50), 'Aunt Nina': U('mary', 0x7a5a6a, { hair: 0x9a9a9a }),
  'Aurora Taal': U('glory', 0x7a3440), 'Mrs. Pascual': U('glory', 0x5a5a6a, { hair: 0x5a5a5a }),
  'Gate Attendant': U('glory', 0x2a3a5a),
  'Mr. Gu': L('civ', 0xa8a090, 0x4a4a48), 'Mr. Calagua': L('civ', 0xc8c0b0, 0x6a6458),
  'Attorney Alejandro': U('suit', 0x4a4a50, { w: 1.08 }), 'Jackie Woo': L('civ', 0x8a8a70, 0x4a4a40),
  'Doctor': L('old', WHITE, GREY), 'Oral surgeon': L('shirt', 0x6a9aa0, 0x6a9aa0),
  'The Organist': U('old', BLACK), 'Mr. Drkh': U('old', 0x4a4038), 'The Don': L('vest', 0x5a5040, 0x4a4a48), 'The Main Guy': U('old', 0x2a2a30, { w: 1.12 }),
  'Harry Packard': L('tie', null, 0x4a4a50), 'Mr. Shales': L('argyle', 0x4a4a44, 0x3a3a3a), 'Elmer': U('suit', 0x5a5048, { w: 1.1 }),
  'Bellman': U('khaki', 0x6a2c2c), 'Harvey': TYPES.sailor, 'Bandsman': L('officer'), 'Navy Examiner': L('navy'),
  'British Pilot': U('khaki', 0x4a5668), 'RAF Guard': U('marine', 0x4a5668), 'Pilot': U('goto', 0x5a4a38, { hat: 'fieldcap' }),
  'Royal Marine': TYPES.tommy, 'Home Guard': TYPES.tommy, 'Dispatch Rider': TYPES.tommy, 'Australian Guard': U('marine', 0x8a7a50, { hat: 'bushhat' }),
  'Admiral Yamamoto': U('navy', 0x2a3038, { hat: 'navycap' }),
  'Commander Eden': L('navy'), 'Naval Officer': L('officer'), 'Naval Lieutenant': TYPES.jofficer,
};

const RULES = [
  [/Raider/, 'raider'], [/Private|Corporal Benjamin/, 'marine'], [/Japanese Officer/, 'jofficer'], [/Kulu|Okinawan|Tokyo Soldier|Motorcycle Driver|^Sergeant$|^Corporal$/, 'jsoldier'],
  [/^Lt\.|Major|Colonel/, 'officer'], [/Sergeant Graves|Airman|Army escort/, 'soldier'], [/Father|Padre|Rev\./, 'priest'],
  [/Rodolfo|Juan|Bong$|Pedro|Boatman|Calesa|Pascual/, 'local'], [/Ernesto|Bong-Bong/, 'local90'], [/Customs|Immigration/, 'suit'],
];

// One face for each person, kept through every change of costume.
const FACES = {
  'Bobby Shaftoe': 'bobby', 'Lawrence Waterhouse': 'lawrence', 'Randy Waterhouse': 'randy', 'Enoch Root': 'root', 'Goto Dengo': 'goto', 'Alan Turing': 'alan',
  'Rudy von Hacklheber': 'rudy', 'Günter Bischoff': 'bischoff', 'Oberleutnant Beck': 'beck', 'Otto': 'otto', 'Julieta Kivistik': 'julieta', 'Glory': 'glory',
  'Mary Smith': 'mary', 'Mary cCmndhd': 'mary', 'Mrs. McTeague': 'aunt', 'Earl Comstock': 'comstock', 'General MacArthur': 'macarthur', 'Colonel Chattan': 'chattan',
  'Commander Schoen': 'kepler', 'Reichsmarschall Göring': 'chester', 'Lt. Ronald Reagan': 'young', 'Abraham Sinkov': 'loeb', 'Admiral Yamamoto': 'furu',
  'Captain Noda': 'noda', 'Lt. Mori': 'macarthur', 'Lt. Ninomiya': 'furu', 'The General': 'furu', 'Naval Lieutenant': 'macarthur', 'Japanese Officer': 'wing', 'Wing': 'wing',
  'Uncle Jack': 'old', 'Lord Woadmire': 'kepler', 'Ghnxh': 'bald', 'Sergeant Frick': 'tom', 'Rod': 'cantrell',
  'Lt. Robson': 'gi', 'Lt. Ethridge': 'gi2', 'Lt. Monkberg': 'beck', 'Corporal Benjamin': 'eb', 'Private Flanagan': 'pekka', 'Private Mikulski': 'young', 'Private Wiley': 'gi',
  'Avi': 'avi', 'Amy Shaftoe': 'amy', 'Doug Shaftoe': 'doug', 'John Cantrell': 'cantrell', 'Tom Howard': 'tom', 'Eberhard Föhr': 'eb', 'Beryl Hagen': 'beryl',
  'Dr. Kepler': 'kepler', 'Goto Furudenendu': 'furu', 'Chester': 'chester', 'Andrew Loeb': 'loeb', 'Charlene': 'charlene', 'Dr. Kivistik': 'old', 'Jon': 'young',
  'The Sultan': 'sultan', 'Harvard Li': 'noda', 'Dr. Pragasu': 'pragasu', 'Mary Ann Carson': 'lady5', 'Grandma Waterhouse': 'aunt', 'Robin Shaftoe': 'gi2',
  'Marcus Aurelius Shaftoe': 'gi', 'Devorah': 'lady7', 'Pekka': 'pekka', 'Steve': 'beck', 'German Engineer': 'bald', 'Fidel': 'wing', 'Nun': 'lady2', 'Margaret': 'lady4',
  'Harriett Qrtt': 'aunt', 'Wren': 'lady', 'Villager': 'manu', 'Angelo': 'doc', 'Uncle Red': 'kepler', 'Aunt Nina': 'lady4', 'Aurora Taal': 'lady3', 'Mrs. Pascual': 'lady2',
  'Mr. Pascual': 'furu', 'Gate Attendant': 'filipina', 'Mr. Gu': 'noda', 'Mr. Calagua': 'doc', 'Attorney Alejandro': 'pragasu', 'Jackie Woo': 'macarthur',
  'The Padre': 'bald', 'Father Ferdinand': 'otto', 'Bong-Bong Gad': 'manu', 'Rodolfo': 'manu', 'Juan': 'doc', 'Bong': 'noda', 'Pedro': 'furu', 'Boatman': 'pragasu',
  'Doctor': 'old', 'Oral surgeon': 'doc', 'The Organist': 'otto', 'Mr. Drkh': 'tom', 'The Don': 'kepler', 'The Main Guy': 'bald', 'Harry Packard': 'chester',
  'Mr. Shales': 'bald', 'Elmer': 'otto', 'Commander Eden': 'bischoff', 'Naval Officer': 'officer', 'Navy Examiner': 'bischoff', 'Bandsman': 'officer', 'Harvey': 'eb',
  'Radio Platoon Sergeant': 'noda', 'Rev. Dr. Mnrh': 'old', 'Bruce': 'chester', 'Ernesto': 'doc', 'Engineer': 'furu',
};
// Faces for everyone else, by the part they play.
const WEST = ['gi', 'gi2', 'young', 'eb', 'beck', 'pekka', 'chattan'], OLDER = ['old', 'kepler', 'bald', 'otto', 'tom', 'comstock'];
const EAST = ['noda', 'macarthur', 'wing', 'furu'], ISLES = ['manu', 'doc', 'wing', 'furu', 'noda', 'pragasu'];
const WOMEN = ['lady', 'lady4', 'lady5', 'lady6', 'lady7', 'lady8', 'beryl'], ISLANDERS = ['filipina', 'lady2', 'lady3', 'lady7'];
const POOL = {
  marine: WEST, raider: WEST, soldier: WEST, tommy: WEST, german: WEST, sailor: WEST, officer: ['chattan', 'comstock', 'gi2', 'tom', 'beck'], navy: ['bischoff', 'officer'],
  jsoldier: EAST, jofficer: EAST, huk: ISLES, porter: EAST, worker: EAST, builder: [...ISLES, 'gi'], local: ISLES, local90: ISLES, filipina: ISLANDERS,
  civ40: [...OLDER, 'young', 'eb'], woman40: WOMEN, wren: WOMEN, nurse: ['lady2', 'lady8', 'lady4'], student: WEST, hacker: [...WEST, 'noda', 'pragasu', 'doc'],
  suit: [...WEST, ...OLDER, 'noda', 'pragasu'], woman90: [...WOMEN, 'charlene', 'lady3'], priest: OLDER, rival: [...WEST, 'doc', 'manu'],
};
const HAIR = [0x2a1e16, 0x3e2a1c, 0x5a3e26, 0x1c1816, 0x7a5a36];
const TAN = 0xe0c4ac;

export function lookFor(name, era = 40, ch = 0) {
  const r = rng(hash(name));
  let l = NAMED[name], type = l && Object.keys(TYPES).find(k => TYPES[k] === l);
  if (name === 'Enoch Root' && era === 90) l = U('root', 0x5a4a3c, { head: 'oldroot', hair: 0xa8a49c, hairK: 0.85 });
  if (name === 'Goto Dengo' && era === 90) l = U('suit', 0x34363c, { head: 'oldgoto', hair: 0xb0aca4, hairK: 0.9, h: 0.95, w: 0.95 });
  if (name === 'Goto Dengo' && ch >= 42 && ch <= 62 && era === 40) l = U('goto', 0x6a6048);
  if (name === 'Rudy von Hacklheber' && ch >= 55) l = L('shirt', 0x6a6458, 0x3a3834, { hair: 0x6a5030, hairK: 0.7, h: 1.06 });
  if (name === 'Lawrence Waterhouse' && ch < 5) l = L('vest', 0x5a6070, 0x4a4a48, { h: 1.03, w: 0.96 });
  if (name === 'Bobby Shaftoe' && ch >= 52 && ch <= 60) l = L('marine', 0x5a5048, 0x3e3a36, { h: 1.02, w: 1.06 });
  if (!l) { const hit = RULES.find(([re]) => re.test(name)); if (hit) { type = hit[1]; l = TYPES[type]; } }
  if (!l) l = era === 90 ? L(r.pick(['civ', 'shirt', 'suit', 'scholar']), r.pick(VARY), 0x34363c) : L(r.pick(['civ', 'tie', 'knit', 'suit', 'vest', 'argyle']), r.pick([0xa8a090, 0x6a6458, 0x4a4e58, 0x8a7a60]), 0x3e3a36);
  const out = { h: r.range(0.97, 1.03), idle: r.pick(['idle', 'idle2', 'idle3']), ...l };
  out.head ||= FACES[name] || r.pick(POOL[type] || POOL.civ40);
  if (!out.skin && (type === 'local' || type === 'local90' || /^(Rodolfo|Juan|Bong|Pedro|Boatman|Fidel|Mr. Calagua|Mr. Pascual|Mrs. Pascual|Attorney Alejandro)$/.test(name)) && out.head !== 'manu') out.skin = TAN;
  return out;
}

export function heroLook(pov, ch) {
  switch (pov) {
    case 'randy': return ch >= 84 && ch <= 90 ? L('randy', 0x8a8478, 0x5a5650, { head: 'randy', w: 1.06 }) : L('randy', null, null, { head: 'randy', w: 1.06 });
    case 'shaftoe': return ch < 9 ? U('marine', KHAKI, { head: 'bobby', h: 1.02, w: 1.06 }) : lookFor('Bobby Shaftoe', 40, ch);
    case 'lawrence': return lookFor('Lawrence Waterhouse', 40, ch);
    case 'goto': return lookFor('Goto Dengo', 40, ch);
    case 'comstock': return lookFor('Earl Comstock', 40, ch);
    case 'bischoff': return lookFor('Günter Bischoff', 40, ch);
    case 'enoch': return lookFor('Enoch Root', 90, ch);
    case 'yamamoto': return lookFor('Admiral Yamamoto', 40, ch);
    default: return { ...TYPES.jsoldier, head: 'noda' };
  }
}

export function extraLook(type, i, era) {
  if (type === 'worker' && era === 90) type = 'builder';
  const r = rng(hash(type) + i * 7919), base = TYPES[type] || TYPES.civ40, l = { ...base, h: r.range(0.95, 1.05), w: r.range(0.96, 1.06), idle: r.pick(['idle', 'idle2', 'idle3']), extra: true };
  const pool = POOL[type] || POOL.civ40;
  // neighbours in a crowd never share a face
  l.head = pool[(i + (hash(type) % pool.length)) % pool.length];
  if (['civ40', 'woman40', 'student', 'hacker', 'woman90', 'local', 'local90', 'filipina', 'porter'].includes(type)) {
    l.top = r.pick(VARY); if (['woman40', 'filipina'].includes(type)) l.bot = l.top;
    if (type === 'student') l.body = r.pick(['knit', 'argyle', 'vest', 'tie']);
    if (type === 'hacker') { l.body = r.pick(['civ', 'scholar', 'randy', 'woman']); if (l.body === 'woman') l.head = r.pick(WOMEN); }
    if (type === 'woman90') l.body = r.pick(['woman', 'glory']);
    if (type === 'civ40' && r.chance(0.4)) { l.body = r.pick(['vest', 'tie', 'old']); if (r.chance(0.5)) delete l.hat; }
    if (type === 'woman40') l.body = r.pick(['mary', 'glory']);
  }
  if (type === 'suit' && r.chance(0.6)) l.top = l.bot = r.pick([0x2e323c, 0x4a4a50, 0x3a3430, 0x5a5650]);
  if ((pool === WEST || pool === WOMEN) && r.chance(0.5)) { l.hair = r.pick(HAIR); l.hairK = 0.7; }
  if ((pool === ISLES || pool === ISLANDERS) && l.head !== 'manu') l.skin = TAN;
  return l;
}
