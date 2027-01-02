// Who is who: display name, subtitle colour and body.
const C = (name, color, body, o = {}) => ({ name, color, body, ...o });
export const CAST = {
  n: C('', '#d8d0c0', null),
  p1: C('P-1', '#7dffb0', null, { machine: 1 }),
  sys: C('The System', '#7dffb0', null, { machine: 1 }),
  greg: C('Greg', '#f0b060', 'greg'),
  linda: C('Linda', '#f08a78', 'linda'),
  mike: C('Mike', '#c8c070', 'mike', { wear: 'specs' }),
  burke: C('Burke', '#a8c0d8', 'burke', { h: 1.03 }),
  hundley: C('Dr. Hundley', '#d8a8e0', 'hundley', { wear: 'specs', h: 1.02 }),
  matlack: C('Matlack', '#e08060', 'matlack'),
  joe: C('Josephson', '#b0c8a0', 'joe', { wear: 'specs' }),
  billy: C('Billy', '#90c0e0', 'billy'),
  rich: C('Rich', '#d8c8a0', 'rich'),
  chaim: C('Chaim', '#e0a070', 'chaim', { wear: 'headset' }),
  rosen: C('Rosen', '#a0b8c8', 'rosen'),
  connors: C('Connors', '#c8b090', 'connors', { h: 1.13, moves: ['heavy', 'hook'] }),
  weston: C('Weston', '#a0a8b8', 'weston'),
  moe: C('Moe Harrison', '#d0b080', 'moe'),
  mac: C('Gen. MacFarland', '#90a8e0', 'mac'),
  simpson: C('Gen. Simpson', '#a8b8f0', 'simpson'),
  virdell: C('Adm. Virdell', '#e8e0d0', 'virdell'),
  belford: C('Gen. Belford', '#b8c890', 'belford'),
  melton: C('Gen. Melton', '#a0b080', 'melton'),
  williams: C('Maj. Williams', '#c0c8a0', 'williams'),
  jacklin: C('Jacklin', '#c8b0a0', 'jacklin'),
  baker: C('Miss Baker', '#d8a8a8', 'baker', { wear: 'specs' }),
  lorraine: C('Lorraine', '#d8b8a8', 'baker', { dye: '#4a5a7a', dyeK: 0.8 }),
  kruk: C('Simon Kruk', '#d8c090', 'jacklin', { dye: '#6a5038', dyeK: 0.7 }),
  tech: C('Technician', '#b8c8c8', 'tech'),
  moore: C('Moore', '#c0c0d0', 'moore'),
  officer: C('Lieutenant', '#b0b890', 'officer'),
  soldier: C('Soldier', '#a0a888', 'soldier'),
  tower: C('Michaels', '#a0d0b0', 'rich', { wear: 'headset', dye: '#7088a0', dyeK: 0.8 }),
  wimpy: C('Wimpy', '#c0b0a0', 'matlack', { dye2: '#3a4048', dyeK: 0.9, h: 1.04 }),
  pilot: C('Flight 624', '#a0c0c0', null),
  rj: C('R.J.', '#a0a0a0', null),
  carlos: C('Carlos', '#d0b090', 'weston', { dye: '#8a7a5a', dyeK: 0.8 }),
  jack: C('Jack', '#a8b8c8', null), harvey: C('Harvey', '#c8b8a8', null), godfrey: C('Godfrey', '#b8b8a8', null), wedge: C('Wedge', '#b0b8c0', null),
  analyst: C('Analyst', '#b8c0c8', 'joe', { dye: '#5a6a80', dyeK: 0.8 }),
  guard: C('Guard', '#a0a8b8', 'guard'), guard2: C('Guard', '#a0a8b8', 'guard'),
  dad: C("Greg's father", '#c0b0a0', null),
  student: C('Student', '#b0c0a0', 'civ1'),
  level6: C('Level six', '#a8b8b8', null),
  ibm: C('Engineer', '#a8b8d8', 'rosen', { dye2: '#2a3450', dyeK: 0.8 }),
  ibm2: C('Engineer', '#a8b8d8', 'billy'),
  civ0: C('', '#ffffff', 'civ0'), civ1: C('', '#ffffff', 'civ1'),
};
// Inner voices belong to their owners.
export const INNER = { think: 'greg', mind: 'burke', hthink: 'hundley', lthink: 'linda', cthink: 'connors', mthink: 'mac', rthink: 'rosen', gthink: 'chaim', wthink: 'williams' };
export const owner = w => INNER[w] || w;
export const who = w => CAST[owner(w)] || CAST.n;
export const isInner = w => w in INNER;
// Greg dresses for the decade he is in.
export function bodyFor(id, model, chapter) {
  if (model) return model;
  if (id === 'greg' && chapter >= 20) return 'greg2';
  return CAST[id]?.body || null;
}
