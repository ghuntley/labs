// How each creature and character appears: model, scale, gear, weapon and voice. Pure data.
const B = (model, s, o = {}) => ({ model, s, anim: 'biped', style: 'fist', voice: 'gob', ...o });
const Q = (model, s, o = {}) => ({ model, s, anim: 'quad', voice: 'wolf', ...o });
const H = (model, o = {}) => ({ model, s: 1, anim: 'human', style: 'fist', voice: 'brute', ...o });
const X = (model, anim, s, o = {}) => ({ model, s, anim, voice: 'spider', ...o });

export const LOOKS = {
  carl: H('carl'),
  donut: Q('donut', 0.5, { calm: 1, voice: 'cat' }),
  mongo: X('mongo', 'raptor', 0.5, { voice: 'chirp' }),

  goblin: B('goblin', 0.85, { style: 'club', R: 'club', vary: 1 }),
  engineer: B('goblin', 0.95, { gear: ['pot'], style: 'club', R: 'hammer', ws: 0.8 }),
  bard: B('goblin', 0.95, { gear: ['helm', 'bombs'], style: 'club', R: 'dynamite', ws: 1.6 }),
  shamanka: B('goblin', 1.0, { gear: ['robe'], style: 'staff', R: 'staff', ws: 0.85 }),
  clurichaun: B('clurichaun', 0.8, { style: 'club', R: 'cudgel', vary: 1 }),
  kobold: B('kobold', 0.7, { style: 'club', R: 'spear', ws: 0.8 }),
  thug: B('thug', 0.85, { voice: 'wolf', vary: 1 }),
  pygmy: B('trog', 0.8, { hunch: 0.25, tint: [1.1, 1.05, 0.8] }),
  basher: B('trog', 1.45, { style: 'club', R: 'spikedclub', wide: 0.15, voice: 'ogre', tint: [0.85, 0.9, 0.85] }),
  virtuoso: B('trog', 1.1, { tint: [0.8, 0.9, 1.3], voice: 'brute' }),
  tuskling: B('tuskling', 1.1, { gear: ['tux'], style: 'sword', R: 'sword', voice: 'oink', wide: 0.15 }),
  dame: B('tuskling', 1.05, { gear: ['gown'], voice: 'oink', wide: 0.15, stride: 0.7 }),
  fairy: B('fairy', 0.6, { style: 'caster', hover: 0.9, voice: 'gob' }),
  laminak: B('fairy', 0.85, { style: 'caster', tint2: [1.5, 0.6, 1.3], voice: 'gob' }),

  mordecai: B('mordecai', 1.0, { style: 'calm' }),
  bugaboo: B('bugaboo', 1.0, { style: 'calm', wide: 0.2 }),
  bopca: B('bopca', 0.9, { style: 'calm', wide: 0.1 }),
  zev: B('zev', 0.85, { style: 'calm', wide: 0.1, stride: 0.6 }),
  maestro: B('maestro', 1.15, { style: 'calm', wide: 0.15 }),
  odette: X('odette', 'crawler', 1.0, { gear: ['mask'] }),
  mexx: { prop: 'mexx', s: 1.4, hover: 1.5, h: 0.4 },

  llama: Q('llama', 1.0, { voice: 'ogre' }),
  rat: Q('rat', 0.5, { voice: 'squeak' }),
  dingo: Q('dingo', 0.95),
  ralph: Q('ralph', 1.25),
  scatterer: X('roach', 'spider', 0.45),
  guardian: X('roach', 'spider', 1.15, { tint: [1.3, 0.7, 0.6] }),
  slime: X('slime', 'blob', 1.0, { voice: 'goo' }),
  blob: X('slime', 'blob', 0.6, { voice: 'goo', swap: 1, all: [1, 0.8, 0.7], hop: 0, breath: 0.1 }),
  sticker: X('sticker', 'blob', 0.75, { voice: 'goo', stride: 1.4 }),
  pupa: X('pupa', 'blob', 1.0, { voice: 'goo', hop: 0, rate: 2, breath: 0.03, wobble: 1, glow: 2 }),
  grub: X('grub', 'worm', 0.5, { voice: 'goo' }),
  horror: X('horror', 'octo', 0.9, { hang: 1, lift: -0.6, voice: 'psi' }),
  vespa: X('vespa', 'fly', 0.95, { lift: -0.5, voice: 'buzz' }),
  tentacle: X('tentacle', 'tentacle', 1.4, { voice: 'goo' }),

  hoarder: B('hoarder', 2.1, { wide: 0.3, deep: 0.25, voice: 'ogre', jaw: 0.35, lie: 0.35 }),
  juicer: B('juicer', 2.2, { wide: 0.35, deep: 0.2, voice: 'ogre', jaw: 0.35, lie: 0.35 }),
  swineball: X('swineball', 'ball', 2.5, { voice: 'oink' }),
  krakaren: X('krakaren', 'octo', 2.0, { voice: 'ogre' }),
  elemental: X('elemental', 'crawler', 1.7, { voice: 'ogre', glow: 4 }),
  dozer: { prop: 'dozer', s: 0.9, h: 4, crew: ['goblin', 'engineer'] },

  brandon: H('brandon', { style: 'weapon', R: 'hammer', ws: 0.85 }),
  chris: H('chris', { style: 'weapon', R: 'spear' }),
  imani: H('imani', { style: 'weapon', R: 'sword', ws: 1.2 }),
  yolanda: H('yolanda', { style: 'gun', L: 'bow' }),
  frank: H('frank', { style: 'gun', R: 'pistol' }),
  maggie: H('maggie', { style: 'weapon', R: 'dagger', ws: 1.3 }),
  agatha: H('agatha', { cart: 1 }),
  elle: H('elle'), elder: H('elder'), elder2: H('elder2'),
  lexis: H('lexis'), lijun: H('lijun'), zhang: H('zhang'), parsons: H('parsons'),
  crawler: H('crawler', { style: 'weapon', R: 'sword' }),
  crawler2: H('crawler2', { style: 'weapon', R: 'axe' }),
};
export const lookOf = n => LOOKS[n] || LOOKS.crawler;
export const PEER_WEAPONS = ['sword', 'axe', 'hammer', 'spear', 'spikedclub', 'staff'];

/** Carl's visible parts for the gear he wears. */
export function carlParts(s, ch) {
  const g = s.gear, p = ['body', 'armR'];
  p.push(g.chest === 'trollskin' ? 'shirt' : 'chest');
  if (!s.flags.includes('nosleeve')) p.push('sleeveR');
  p.push(g.under === 'bigboi' ? 'boxers2' : 'boxers');
  if (g.hands) p.push('gloveL', g.hands === 'gauntlet' ? 'gauntlet' : 'gloveR');
  if (g.legs === 'kneepads') p.push('pads');
  if (g.back === 'cloak') p.push('hood');
  if (ch === 1) p.push('crocs');
  return p;
}
export const donutParts = s => ['body', ...['crown', 'charm', 'crupper'].filter(k => Object.values(s.gear).includes(k))];
