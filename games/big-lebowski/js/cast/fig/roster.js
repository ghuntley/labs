// Who wears what. Each person has a body and head from kit.bin, skin, hair and one outfit per costume.
// Outfit pieces are listed inside out as [garment, ...materials]; a material is 'preset:#colour[:#second]',
// 'preset/pattern:#c:#c2:#c3' or an object.

const flat = l => l.flatMap(p => (Array.isArray(p) && Array.isArray(p[0]) ? flat(p) : [p]));
const W = (...l) => flat(l).filter(Boolean).map(p => (typeof p === 'string' ? { g: p } : Array.isArray(p) ? { g: p[0], m: p.slice(1) } : p));
const BTN = 'plastic:#d8d0c0', DARKBTN = 'plastic:#1c1a18', BELT = ['leather:#3a2618', 'metal'];
const pants = (g, c) => [g, c, ...BELT];
const bowl = (a, b) => ['bowlshoes', `leather:${a}:${b}`, 'cotton:#c8c4b8'];

const PEOPLE = {
  dude: { hero: 1, body: 'm_dude', head: 'dude', height: 1.84, skin: { tex: 'm_mid', tint: '#f4e6d8', age: 0.2, muscle: 0.3 }, eyes: '#4a5a50', hairColor: '#6e5638', hair: 'h_dude', hairP: { rough: 0.55, shine: 0.7 },
    beard: 'h_fullbeard', groom: { brow: 2, beard: 0.9, tache: 0.9, beardColor: '#6a5a48', browColor: '#5a4632' }, lid: 0.06, rest: { weary: 0.2 }, aged: 0.35, lashes: 1.0,
    wear: { '': W(['sandals', { t: 'jelly', c: '#c8b898', ao: 0.4 }, { t: 'jelly', c: '#a89878', ao: 0.4 }], ['d_shorts', 'cotton/plaid:#7a6a58:#4a3a30:#a89880'], ['d_inner', 'jersey:#d6d2c8'], ['d_hoodie', 'fleece:#8e9084', 'rib:#80827a', 'cotton:#b8b4a8']) } },
  walter: { hero: 1, body: 'm_walter', head: 'walter', height: 1.88, skin: { tex: 'm_mid', age: 0.25, flush: 0.3, muscle: 0.4 }, eyes: '#4a3a28', hairColor: '#3a2c22', hair: 'h_crew', hairP: { rough: 0.6, shine: 0.5 },
    groom: { brow: 2, beard: 0.5, goatee: 0.7, tache: 0.7 }, glasses: 'aviator', aged: 0.3, lashes: 1.0,
    wear: { '': W(bowl('#6a4a30', '#b8a888'), ['w_shorts', 'canvas:#8a7c5c'], ['w_polo', 'jersey:#1e2e26', DARKBTN], ['w_vest', 'canvas:#a89870', 'canvas:#9a8a64', 'gunmetal']) } },
  donny: { hero: 1, body: 'm_slight', head: 'donny', height: 1.74, skin: { tex: 'm_fair2', age: 0.15 }, eyes: '#5a6a78', hairColor: '#5a3e2a', hair: 'h_feathered',
    groom: { brow: 4 }, rest: { browUp: 0.15 }, aged: 0.15, lashes: 1.1,
    wear: { '': W(bowl('#7a2a20', '#c8b8a0'), pants('n_slacks', 'cotton:#8a8478'), ['n_shirt', 'poly:#a84a30', 'plastic:#a84a30']) } },
};

// model id -> recipe
export const ROSTER = {};
for (const id in PEOPLE) {
  const { wear, ...base } = PEOPLE[id];
  for (const c in wear) {
    const w = Array.isArray(wear[c]) ? { wear: wear[c] } : wear[c], key = c ? `${id}_${c}` : id;
    const out = { ...base, ...w, id: key, role: base.role || id, costume: c || 'default', key, lead: !base.extra, aged: w.aged ?? base.aged ?? 0.15 };
    if (w.groom) out.groom = { ...base.groom, ...w.groom };
    if (w.skin) out.skin = { ...base.skin, ...w.skin };
    out.hair ||= null;
    ROSTER[key] = out;
  }
}
export const resolve = id => ROSTER[id];
