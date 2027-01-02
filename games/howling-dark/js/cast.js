// Who is who: display names, the figure each role wears and how they fight.
const C = (name, body, o = {}) => ({ name, body, ...o });
export const CAST = {
  narr: C('Hadrian Marlowe'),
  hadrian: C('Hadrian Marlowe', 'hadrian', { arm: 'highmatter' }),
  valka: C('Valka Onderra', 'valka', { arm: 'stunner', idle: 'crossed' }),
  lin: C('Bassander Lin', 'lin', { arm: 'highmatter' }),
  jinan: C('Jinan Azhar', 'jinan', { arm: 'ceramic' }),
  switch: C('Switch', 'switch', { arm: 'stunner', idle: 'idle2' }),
  ghen: C('Ghen', 'ghen', { arm: 'baton' }),
  pallino: C('Pallino', 'pallino', { arm: 'lance', idle: 'crossed' }),
  siran: C('Siran', 'siran', { arm: 'lance' }),
  elara: C('Elara', 'elara'),
  crim: C('Crim', 'crim', { arm: 'ceramic', idle: 'idle2' }),
  ilex: C('Ilex', 'ilex', { arm: 'stunner' }),
  corvo: C('Otavia Corvo', 'corvo', { idle: 'crossed' }),
  durand: C('Bastien Durand', 'durand'),
  okoyo: C('Doctor Okoyo', 'okoyo'),
  greenlaw: C('Lieutenant Greenlaw', 'greenlaw', { arm: 'stunner' }),
  smythe: C('Dame Raine Smythe', 'smythe', { arm: 'highmatter' }),
  crossflane: C('Sir William Crossflane', 'crossflane', { arm: 'highmatter' }),
  hauptmann: C('Titus Hauptmann', 'hauptmann'),
  emperor: C('Emperor William XXIII', 'emperor', { holo: 0xffb060 }),
  varro: C('Tor Varro', 'varro'),
  gibson: C('Tor Gibson', 'gibson'),
  alistair: C('Lord Alistair Marlowe', 'alistair', { holo: 0x9070ff }),
  cartier: C('Lieutenant Cartier', 'greenlaw', { tint: 0xe0e8ff, scale: 1.03 }),
  sciarra: C('Commander Sciarra', 'officer'),
  hanas: C('Lieutenant Hanas', 'jaddian', { scale: 1.04 }),
  brux: C('Brux', 'merc', { scale: 1.04, width: 1.12, tint: 0xc0c8e0 }),
  soldier: C('Legionnaire', 'legion', { arm: 'lance' }),
  pilot: C('Pilot'),
  samir: C('Samir', 'samir', { idle: 'nervous' }),
  painted: C('The Painted Man', 'painted', { idle: 'idle2' }),
  waitress: C('Waitress', 'civ2'),
  som: C('SOM', 'somguard'),
  cento: C('Yevgeni Cento', 'cento'),
  machine: C('Clinic announcer'),
  eva: C('Eva', 'lady'),
  brevon: C('Antonius Brevon', 'brevon', { width: 1.15 }),
  raven: C('Raven'),
  nazzareno: C('Nazzareno', 'cyborg'),
  jacopo: C('Jacopo', 'civ', { tint: 0xd0b090 }),
  marko: C('Marko', 'civ', { tint: 0xc09080, width: 1.1, idle: 'idle2' }),
  jari: C('Jari', 'jari'),
  irchtani: C('Irchtani', null, { model: 'irchtani' }),
  shara: C('Old Shara', 'beggar'),
  song: C('Baron Song', 'noble'),
  archibald: C('Archibald', 'noble3', { tint: 0xa0c0ff }),
  marquise: C('The Marquise', 'noble2', { tint: 0xffc0c0 }),
  duke: C('The Grand Duke', 'noble3'),
  merchant: C('Spice merchant', 'samir', { tint: 0xc0e0b0, scale: 1.05 }),
  countess: C('The Countess', 'noble2', { scale: 0.95 }),
  kharn: C('Kharn Sagara', 'kharn', { eyes: 6 }),
  yume: C('Yume', 'yume'),
  naia: C('Naia', 'lady', { tint: 0xffd8c8 }),
  calvert: C('Calvert', 'calvert', { rig: 'spider' }),
  calvertman: C('Calvert', 'calvert', { as: 'calvert', scale: 1.08 }),
  suzuha: C('Suzuha', 'suzuha', { idle: 'crossed' }),
  ren: C('Ren', 'ren'),
  brethren: C('Brethren', null, { rig: 'brethren' }),
  quiet: C('The Quiet'),
  tanaran: C('Tanaran', 'tanaran'),
  aranata: C('Prince Aranata', 'aranata', { arm: 'ceramic' }),
  oalicomn: C('Oalicomn', 'oalicomn', { arm: 'standard' }),
  nobuta: C('Nobuta', 'nobuta'),
  dorayaica: C('The silver-crowned lord', 'aranata', { holo: 0xc0d0ff }),
  captive: C('Captive', 'civ2', { tint: 0xb0a8a0, scale: 0.97, idle: 'nervous' }),
  other: C('The other Hadrian', 'hadrian_armour', { tint: 0x30303a, arm: 'highmatter' }),
  trooper: C('Trooper', 'merc', { arm: 'stunner' }),
  man: C('Stranger', 'civ', { tint: 0x90b890 }),
  woman: C('Stranger', 'civ2'),
  brute: C('Cielcin champion', 'oalicomn', { arm: 'ceramic', scale: 1.12, width: 1.15, tint: 0xc8b0b0 }),
  // bystanders
  civ: C('Passer-by', 'civ'), civ2: C('Passer-by', 'civ2'), merc: C('Trooper', 'merc', { arm: 'stunner' }), merc2: C('Trooper', 'merc2', { arm: 'stunner' }),
  officer: C('Officer', 'officer'), noble: C('Suppliant', 'noble3'), noble2: C('Suppliant', 'noble2'), legion: C('Legionnaire', 'legion', { arm: 'lance' }),
  jaddian: C('Jaddian trooper', 'jaddian', { arm: 'lance' }), warrior: C('Cielcin warrior', 'warrior', { arm: 'ceramic' }), guard: C('Guardian', 'somguard'),
  thrall: C('Thrall', 'som'), cyborg: C('Exalted', 'cyborg', { tint: 0xd0b8a0 }),
};
export const nameOf = id => CAST[id]?.name ?? (id ? id[0].toUpperCase() + id.slice(1) : '');
export const who = id => CAST[id]?.as || id;
export const visible = id => !!(CAST[id]?.body || CAST[id]?.model || CAST[id]?.rig);

// Appearances that belong to one moment of the story: holograms, memories, voices from elsewhere.
const OFF = { '1:okoyo': 1, '19:corvo': 1, '35:kharn': 'eyes', '47:brethren': 1, '75:brethren': 1, '76:kharn': 'eyes', '67:greenlaw': 1, '5:trooper': 1 };
const HOLO = { '13:smythe': 0x60a0ff, '49:smythe': 0x60a0ff, '56:oalicomn': 0x9080ff, '70:aranata': 0x9080ff, '70:smythe': 0x9080ff, '70:crossflane': 0x9080ff, '70:tanaran': 0x9080ff, '13:gibson': 0x90c0a0, '42:gibson': 0x90c0a0, '36:gibson': 0x90c0a0, '73:alistair': 0x9070ff };
export const GUISE = { off: { off: true }, holo: { holo: 0x60a0ff }, ghost: { holo: 0x90c0b0 } };
export function guise(id, ch, env) {
  const k = `${ch}:${id}`;
  if (k === '1:okoyo' && env !== 'vision') return {};
  if (k === '68:smythe' && env === 'demiurge_dark') return { off: true };
  if (id === 'brethren' && env !== 'sea') return { off: true };
  if (OFF[k] === 'eyes') return { eyesOnly: true };
  if (OFF[k]) return { off: true };
  if (ch === 70 && HOLO[k]) return env === 'booth' ? { holo: HOLO[k] } : {};
  if (HOLO[k]) return { holo: HOLO[k] };
  if (id === 'aranata' && ch >= 73) return { arm: 'highmatter' };
  return {};
}
export const heroBody = (id, ch) => (id === 'hadrian' && ch >= 72 && ch <= 73 ? 'hadrian_armour' : CAST[id].body);
// Companions who stand aside in a fight.
export const PACIFIST = new Set(['tanaran', 'nobuta', 'ren', 'suzuha', 'okoyo', 'varro', 'elara', 'gibson', 'captive', 'man', 'woman']);
// How each emotion is carried by the body.
export const BEARING = { angry: 'angry', shout: 'angry', command: 'angry', scorn: 'angry', fear: 'nervous', nervous: 'nervous', plead: 'nervous', dread: 'nervous', pain: 'dazed', grief: 'dazed',
  happy: 'talk2', joke: 'talk2', proud: 'talk2', cold: 'crossed', menace: 'crossed', doubt: 'crossed', mock: 'talk2', urgent: 'talk2', wry: 'talk2', sly: 'talk2' };

// What stands where something can be examined.
export const CLUES = Object.fromEntries('book letter holo console crate relic sword cup candle plant body mask stone terminal sketch'.split(' ').map(k => [k, 'c_' + k]));
// Held stances and passing gestures of the staging cues.
export const STANCE = { kneel: 'kneel', sit: 'sit', cheer: 'cheer', guard: 'guard', aim: 'aim' };
export const GESTURE = { shrug: 'shrug', nod: 'yes', shake: 'no', wave: 'wave', drink: 'drink', reach: 'interact', stagger: 'stagger' };
