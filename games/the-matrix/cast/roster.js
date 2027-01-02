// Who wears what. Each entry: body and head from kit.bin, skin, hair and one outfit per costume.
// Outfit pieces are listed inside out as [garment, ...materials]; a material is 'preset:#colour[:#second]' or an object.

const flat = l => l.flatMap(p => (Array.isArray(p) && Array.isArray(p[0]) ? flat(p) : [p]));
const W = (...l) => flat(l).filter(Boolean).map(p => (typeof p === 'string' ? { g: p } : Array.isArray(p) ? { g: p[0], m: p.slice(1) } : p));
const pick = (r, l) => l[Math.floor(r() * l.length) % l.length];
const worn = (c, k = 0.7, t = 'worn') => ({ t, c, wear: k });

// ---------------------------------------------------------------- shared pieces
const BOOT = ['boots', 'leather:#141414', 'gunmetal'];
const SHOE = ['oxfords', 'patent:#0e0e0e', 'cotton:#151515'];
const shoe = (c = '#1a1614', g = 'shoes') => [g, 'leather:' + c, 'cotton:#1c1c1c'];
const fshoe = (c = '#141414') => ['f_shoes', 'patent:' + c, 'nylon:#2a2422'];
const fboot = (c = '#141414') => ['f_ankle', 'leather:' + c];
const WORKBOOT = ['boots', worn('#2e2620', 0.8, 'matte'), 'gunmetal'];
const FWORKBOOT = ['f_combat', worn('#2e2620', 0.8, 'matte'), 'gunmetal'];
const BELT = ['belt', 'leather:#151312', 'metal'];
const BTN = 'plastic:#151515';
const suit = (c, shirt = '#d8dcd4', tie = '#1c201e', g = 'suit', t = 'suiting') => [g, `${t}:${c}`, `suiting:${c}`, 'shirt:' + shirt, 'silk:' + tie, BTN];
const EAR = ['earpiece', 'plastic:#b8bcb8'];
const AGENT = { glasses: 'agent', wear: W(SHOE, suit('#2a302c'), EAR) };
const agent = (head, hair, hairColor, o = {}) => ({ aged: 0, body: 'm_avg', head, skin: { tex: 'm_fair' }, eyes: '#4a5a50', hairColor, hair, hairP: { rough: 0.35, shine: 1.2 }, groom: { brow: 3 }, ...o, wear: { suit: AGENT, ...(o.wear || {}) } });

const TRIN_SUIT = [['catsuit', 'vinyl:#0c0c0e', 'patent:#0a0a0a', 'metal'], ['f_boots', 'vinyl:#0c0c0e']];
const TRIN_LEGS = [['f_boots', 'vinyl:#0c0c0e'], ['f_tights', 'vinyl:#0c0c0e']];
const NEO_LEGS = [BOOT, ['trousers', 'suiting:#151517']];
const JACKS = [['jacks', 'gunmetal', 'rubber:#0a0a0a'], ['headjack', 'gunmetal', 'rubber:#0a0a0a']];
const TANK = W(WORKBOOT, ['shippants', worn('#3c3a34', 0.7, 'canvas')], ['rags_short', worn('#66625a', 0.8, 'jersey')], ['rags_vest', worn('#4e4a40', 0.8, 'canvas')]);

// ---------------------------------------------------------------- extras
// [head, skin, hair colours, eyes, tint]
const MEN = [['civ_m1', 'm_fair', ['#3b2a1c', '#5a4028', '#8a6a40'], '#4a5a48'], ['civ_m2', 'm_fair2', ['#2a1e16', '#6a4a2c'], '#3a4a5a'], ['civ_m3', 'm_dark', ['#100d0c'], '#24160e'],
  ['civ_m4', 'm_olive', ['#121010', '#1c1612'], '#2a1a10'], ['civ_m5', 'm_mid2', ['#2a2420', '#4a4440'], '#2e1e14'], ['civ_m6', 'm_fair', ['#7a5a34', '#5a3020', '#1e1814'], '#4a6070']];
const WOMEN = [['civ_f1', 'f_fair', ['#4a3020', '#a08050', '#6a3420'], '#4a6070'], ['civ_f2', 'f_olive', ['#121010', '#201814'], '#2a1a10'], ['civ_f3', 'f_dark', ['#100d0c', '#1e1410'], '#24160e'],
  ['civ_f4', 'f_tan', ['#1e1612', '#3a2618'], '#3a2414'], ['civ_f5', 'f_mid', ['#5a4030', '#8a7050', '#3a2a20'], '#4a5a48']];
const OLDM = [['old_m1', 'm_old', ['#a8a49c', '#c8c4bc', '#7a766e'], '#5a6a70'], ['old_m2', 'm_darkold', ['#9a968e', '#b8b4ac'], '#2a1a10'], ['old_m3', 'm_old', ['#8a8680', '#b0aca4'], '#2a1a10', '#f0e0cc']];
const OLDF = [['old_f1', 'f_old', ['#b0aca4', '#cfcac2', '#8a847c'], '#5a6a70'], ['old_f2', 'f_old', ['#9a968e', '#c0bcb4'], '#2a1a10', '#f0e0cc'], ['old_f1', 'f_darkold', ['#a8a49c'], '#2a1a10']];

const SUITC = ['#23262b', '#2e3238', '#222a3a', '#3c4044', '#55585a', '#3a332c', '#6a6252', '#1a1b1e', '#2f3530'];
const SHIRTC = ['#d4d8d8', '#b8c6d4', '#d8d2c4', '#c4ccd0'];
const TIEC = ['#5a1c1c', '#1e2a44', '#2e4034', '#6a5a34', '#3a3a40', '#4a2a3a'];
const CASUAL = ['#5a4a3a', '#34465e', '#6a2e2a', '#4a5a44', '#8a7c64', '#2a2c30', '#7a7a76', '#a8a294', '#5e4a62', '#9a6a3a'];
const PANTS = ['#2a3448', '#3a3630', '#1e2024', '#6a5e48', '#4a4c50', '#34445c'];
const EARTH = ['#5a5044', '#6e6454', '#4a4a40', '#7a6e5c', '#4e4038', '#8a8070', '#5a5e58'];
const CLUB = ['#0e0e10', '#16161a', '#3a0a10', '#101820', '#24102e', '#0c0c0c'];
const DYE = ['#0e0c0c', '#c8c0a8', '#7a1420', '#2a3a7a', '#15110e', '#5a2a6a'];

/** A fixed set of looks per costume, so that assemblies are shared between extras. */
function extras(n, make) {
  return (rand, costume, seed, most = n) => {
    const v = Math.floor(rand() * Math.min(n, most)) % n;
    let a = (v * 7919 + costume.length * 104729 + costume.charCodeAt(1) * 31) >>> 0;
    const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return { variant: v, ...make(r, costume, v, seed) };
  };
}
const person = (r, [head, tex, hairs, eyes, tint]) => ({ head, skin: tint ? { tex, tint } : { tex }, hairColor: pick(r, hairs), eyes });
const manHair = (r, p) => (p.skin.tex === 'm_dark' ? pick(r, ['h_coils', 'h_buzz', null]) : pick(r, ['h_crop', 'h_parted', 'h_slickback', 'h_buzz', 'h_agent2', 'h_shaggy']));
const womanHair = (r, p) => (p.skin.tex === 'f_dark' ? pick(r, ['h_afro', 'h_bun', 'h_curly', 'h_locks']) : pick(r, ['h_bob', 'h_glam', 'h_long', 'h_bob', 'h_wavy', 'h_pony', 'h_bun', 'h_bangs']));

const civilian = extras(8, (r, c, v) => {
  if (c === 'old') {
    const p = person(r, OLDM[v % 3]); p.skin.age = 0.8;
    const beard = v % 3 === 1 || r() < 0.5, hat = r() < 0.3;
    return { ...p, body: pick(r, ['m_avg', 'm_slight', 'm_heavy']), height: 1.68 + r() * 0.1, hair: hat ? null : pick(r, ['h_balding', 'h_receding', 'h_crop', null]), beard: beard ? 'h_beard' : null,
      groom: { brow: 6, beard: beard ? 0.8 : 0.3, tache: 0.6, ...(hat ? { scalp: 0.7 } : {}) }, glasses: { s: 'round', lens: '#0a0a0a', mirror: 0.3, alpha: 1, frame: ['#111111', 0.4, 0] }, glassesOn: false,
      wear: W(shoe('#2a2018'), ['woolpants', worn(pick(r, EARTH), 0.6, 'wool')], ['sweater', worn(pick(r, EARTH), 0.6)],
        r() < 0.6 ? ['overcoat', worn(pick(r, ['#3a3630', '#4a4034', '#2c2e30', '#5a5040']), 0.6, 'heavywool'), BTN] : ['m_cardigan', worn(pick(r, EARTH), 0.5, 'knit'), worn('#4a4038', 0.5, 'rib'), BTN],
        hat && ['beanie', worn('#3a3a36', 0.5, 'knit')]) };
  }
  const p = person(r, MEN[v % MEN.length]);
  const base = { ...p, body: pick(r, ['m_avg', 'm_avg', 'm_lean', 'm_slight', 'm_heavy']), height: 1.72 + r() * 0.14, hair: manHair(r, p), groom: { brow: pick(r, [0, 2, 3, 4]), beard: r() < 0.3 ? 0.35 : 0, tache: r() < 0.12 ? 0.8 : 0 } };
  if (!base.hair) base.groom.scalp = 0.3;
  const top = pick(r, CASUAL), legs = pick(r, PANTS);
  if (c === 'suit') {
    const col = SUITC[(v * 5 + 1) % SUITC.length];
    const o = v % 4 === 3 ? W(SHOE, ['trousers', 'suiting:' + col], ['dressshirt', 'shirt:' + pick(r, SHIRTC), 'plastic:#c8c8c8'], BELT, ['tie', 'silk:' + pick(r, TIEC)])
      : W(SHOE, suit(col, pick(r, SHIRTC), pick(r, TIEC), ['suit', 'suit2', 'suit3'][v % 3], v % 5 === 2 ? 'stripe' : 'suiting'));
    return { ...base, wear: o };
  }
  if (c === 'vendor') {
    const o = v % 2 ? W(WORKBOOT, ['overalls', worn(pick(r, ['#34465e', '#4a5040', '#5a4a3a']), 0.6, 'denim'), 'jersey:#b8b4a8'], ['cap', 'cotton:' + top, 'cotton:' + top])
      : W(shoe('#2a2018'), ['chinos', 'cotton:' + legs], ['flannel', 'plaid:' + top], ['apron', worn(pick(r, ['#b8b0a0', '#4a5a44', '#6a3a30', '#3a4458']), 0.5, 'canvas')]);
    return { ...base, hair: v % 2 ? null : base.hair, groom: { ...base.groom, ...(v % 2 ? { scalp: 0.7 } : {}) }, wear: o };
  }
  if (c === 'club') {
    const k = pick(r, CLUB), k2 = pick(r, CLUB);
    const topw = [['tank', 'vinyl:' + k], ['muscle', 'leather:' + k], ['longtee', 'jersey:' + k], ['inner', 'patent:' + k2]][v % 4];
    return { ...base, body: pick(r, ['m_lean', 'm_avg', 'm_bulk']), hair: pick(r, ['h_spikes', 'h_buzz', 'h_slickback', null, 'h_crop']), hairColor: pick(r, DYE), groom: { ...base.groom, scalp: 0.5, goatee: r() < 0.4 ? 0.8 : 0 },
      makeup: r() < 0.4 ? { eye: '#0a0808', eyeK: 0.7 } : undefined, glasses: r() < 0.3 ? 'wrap' : undefined,
      wear: W(BOOT, ['trousers', 'leather:' + k2], topw, v % 3 === 0 && ['bomber', 'leather:' + k], v % 3 === 1 && ['vest', 'vinyl:' + k2]) };
  }
  const topw = [[['tee', 'jersey:' + top]], [['inner', 'jersey:#8a8a84'], ['bomber', 'quilt:' + top]], [['flannel', 'plaid:' + top]], [['sweater2', 'knit:' + top]],
    [['hoodie', 'jersey:' + top]], [['polo', 'cotton:' + top]], [['casualjacket', 'canvas:' + top, 'cotton:#8a8478', 'cotton:#b0aca0']], [['inner', 'jersey:#b8b4a8'], ['blazer', 'wool:' + top, BTN, BTN]]][v % 8];
  return { ...base, wear: W(v % 2 ? shoe('#b8b4ac', 'sneakers') : shoe('#3a2a1e'), [v % 3 ? 'jeans' : 'chinos', (v % 3 ? 'denim:' : 'cotton:') + legs], topw) };
});

const civilianf = extras(8, (r, c, v) => {
  if (c === 'old') {
    const p = person(r, OLDF[v % 3]); p.skin.age = 0.8;
    const col = pick(r, ['#5a4a5a', '#4a5a50', '#6a5a48', '#3e4658', '#7a6a5a']);
    return { ...p, body: pick(r, ['f_avg', 'f_heavy']), height: 1.56 + r() * 0.08, hair: pick(r, ['h_perm', 'h_bun', 'h_curly']), groom: { brow: 7, browColor: '#6a645c' }, glasses: 'wire', glassesOn: r() < 0.5,
      wear: v % 2 ? W(['f_flats', 'leather:#3a2c24'], ['f_dress', `cotton:${col}:#a89c88`], ['f_cardigan', 'knit:' + pick(r, EARTH), 'rib:#6a6054'])
        : W(['f_flats', 'leather:#2a2420'], ['f_longskirt', 'wool:' + col], ['f_top', 'cotton:#b0a898'], ['f_cardigan', 'knit:' + pick(r, CASUAL), 'rib:#5a5048']) };
  }
  const p = person(r, WOMEN[v % WOMEN.length]);
  const base = { ...p, body: pick(r, ['f_avg', 'f_avg', 'f_lean', 'f_heavy']), height: 1.6 + r() * 0.14, hair: womanHair(r, p), groom: { brow: pick(r, [1, 4, 5]) }, makeup: { lip: pick(r, ['#8a3a3a', '#7a4a40', '#9a2a30']), lipK: 0.5, eye: '#1a1210', eyeK: 0.35 } };
  const top = pick(r, CASUAL), legs = pick(r, PANTS);
  if (c === 'suit') {
    const col = SUITC[(v * 3 + 2) % SUITC.length];
    return { ...base, wear: v % 3 === 0 ? W(fshoe(), ['f_suit', 'suiting:' + col, 'suiting:' + col, 'satin:' + pick(r, SHIRTC), BTN, BTN])
      : v % 3 === 1 ? W(fshoe(), ['f_suit2', 'suiting:' + col, 'suiting:' + col, 'shirt:' + pick(r, SHIRTC), BTN])
        : W(fshoe(), ['f_skirt', 'suiting:' + col], ['f_blouse', 'satin:' + pick(r, SHIRTC)]) };
  }
  if (c === 'vendor') return { ...base, hair: pick(r, ['h_bun', 'h_pony', 'h_bob']), wear: W(fboot('#3a2c24'), ['f_jeans', 'denim:' + legs], ['f_top', 'cotton:' + top], ['f_apron', worn(pick(r, ['#b8b0a0', '#4a5a44', '#6a3a30', '#3a4458']), 0.5, 'canvas')]) };
  if (c === 'club') {
    const k = pick(r, CLUB);
    const o = [[['f_clubdress', 'vinyl:' + k]], [['f_tights', 'vinyl:#0c0c0e'], ['f_corset', 'patent:' + k]], [['f_mini', 'leather:' + k], ['f_croptop', 'vinyl:' + k]], [['f_tights', 'leather:#141416'], ['f_cami', 'satin:' + k]]][v % 4];
    return { ...base, body: pick(r, ['f_lean', 'f_avg']), hair: pick(r, ['h_bangs', 'h_bob', 'h_spikes', 'h_pony', 'h_long']), hairColor: pick(r, DYE), makeup: { lip: pick(r, ['#5a0a14', '#1a0a10', '#8a0a14']), lipK: 0.9, eye: '#080606', eyeK: 0.9, shadow: '#1a1018', shadowK: 0.7 },
      wear: W(['f_boots', 'vinyl:#0c0c0e'], o, ['choker', 'leather:#0c0c0c']) };
  }
  const o = [[['f_jeans', 'denim:' + legs], ['f_tee', 'jersey:' + top]], [['f_trousers', 'wool:' + legs], ['f_sweater', 'knit:' + top]], [['f_dress', `cotton:${top}:#c8bca8`]],
    [['f_jeans', 'denim:' + legs], ['f_inner', 'jersey:#b8b4a8'], ['f_jacket', 'wool:' + top]], [['f_skirt', 'wool:' + legs], ['f_top', 'knit:' + top]], [['f_trousers', 'wool:' + legs], ['f_coat', 'heavywool:' + pick(r, ['#8a7458', '#3a3e44', '#5a4a3a', '#6a6a64']), BTN]],
    [['f_jeans', 'denim:' + legs], ['f_shell', 'cotton:' + top]], [['f_longskirt', 'linen:' + legs], ['f_inner', 'cotton:#a8a090'], ['f_cardigan', 'knit:' + top, 'rib:' + top]]][v % 8];
  return { ...base, wear: W(v % 2 ? fboot('#2a201a') : ['f_flats', 'leather:#1c1816'], o) };
});

const uniformed = (n, shift, costumes, make) => ({ body: 'm_avg', head: 'civ_m1', skin: { tex: 'm_fair' }, vary: extras(n, (r, c, v) => {
  const p = person(r, MEN[(v + shift) % MEN.length]);
  return { ...p, body: pick(r, ['m_avg', 'm_avg', 'm_bulk']), height: 1.78 + r() * 0.1, hair: null, groom: { brow: pick(r, [0, 2, 3]), scalp: 0.7, tache: r() < 0.25 ? 0.8 : 0, beard: r() < 0.2 ? 0.25 : 0 }, wear: W(make(r, c, v)) };
}), wear: Object.fromEntries(costumes.map(c => [c, {}])) });

const NAVY = '#161c2a';
const COPCAP = ['policecap', 'wool:' + NAVY, 'satin:#0c0e14', 'gloss:#08080a', 'gold'];
const DUTY = ['dutybelt', 'leather:#101010', 'metal', 'rubber:#101010'];
const copShirt = (g = 'unishirt') => [SHOE, ['trousers', 'suiting:' + NAVY], [g, `cotton:${NAVY}:#8a7a40`, 'gold', 'gold'], ['tie', 'wool:#0e121c']];
const kit = (c, vest, mark, hat) => [BOOT, ['bdupants', 'canvas:' + c, 'rubber:#141414'], ['bdu', 'canvas:' + c], ['armor', 'nylon:' + vest, `canvas:${c}:${mark}`, 'plastic:#101010'], ['webbing', 'nylon:' + vest, 'gunmetal'], ['gloves', 'leather:#121212'], hat];

const KIDS = {
  boy: [
    { head: 'boy', skin: { tex: 'c_tan', tint: '#c8a890' }, hairColor: '#1a1410', wear: W(['kid_robe', 'cotton:#8a6a48', 'cotton:#6a4a30']) },
    { head: 'boy', skin: { tex: 'c_tan', tint: '#b89880' }, hair: 'h_coils', hairColor: '#120e0c', wear: W(['kid_shoes', 'canvas:#3a4a6a', 'rubber:#c8c8c0'], ['kid_pants', 'denim:#34445c'], ['kid_tee', 'jersey:#8a3a30:#c8c0b0']) },
    { head: 'spoonboy', skin: { tex: 'c_fair' }, hair: 'h_shaggy', hairColor: '#6a4a2c', wear: W(['kid_shoes', 'canvas:#6a2a2a', 'rubber:#c8c8c0'], ['kid_pants', 'cotton:#6a5e48'], ['kid_sweater', 'knit:#3e5a48']) },
  ],
  girl: [
    { head: 'girl2', skin: { tex: 'c_tan' }, hair: 'h_bangs', hairColor: '#121010', wear: W(['kid_shoes', 'canvas:#5a4a6a', 'rubber:#c8c8c0'], ['kid_pants', 'denim:#3a4a64'], ['kid_tee', 'jersey:#c8c4b8:#7a8aa0']) },
    { head: 'girl', skin: { tex: 'c_fair' }, hair: 'h_wavy', hairColor: '#7a5a3a', eyes: '#4a5a48', wear: W(['kid_shoes', 'canvas:#8a4a5a', 'rubber:#c8c8c0'], ['kid_pants', 'jersey:#3a4050'], ['kid_dress', 'cotton:#5a6a8a:#c8c0b0']) },
    { head: 'girl', skin: { tex: 'c_fair' }, hair: 'h_long', hairColor: '#6a4a30', eyes: '#4a6070', wear: W(['kid_shoes', 'canvas:#4a5a4a', 'rubber:#c8c8c0'], ['kid_pants', 'denim:#34445c'], ['kid_sweater', 'knit:#a8a8a4']) },
  ],
};

// ---------------------------------------------------------------- the cast
export const ROSTER = {
  neo: { hero: 1, body: 'm_lean', head: 'neo', skin: { tex: 'm_fair', tint: '#f6eeea' }, eyes: '#4a2e1a', hairColor: '#15110e', hair: 'h_neo', groom: { brow: 0, browColor: '#1c1510' }, lashes: 1.1,
    wear: {
      coat: { glasses: 'neo', wear: W(NEO_LEGS, ['neo_top', 'jersey:#141416'], ['neo_coat', 'heavywool:#141416']) },
      casual: { hair: 'h_neo_loose', groom: { beard: 0.18 }, wear: W(shoe('#1c1a18', 'ankleboots'), ['jeans', 'denim:#1e2024'], ['longtee', 'jersey:#1c1d1f']) },
      office: { hair: 'h_neo_loose', wear: W(SHOE, suit('#34383a', '#d0d4d4', '#3a3e44')) },
      shirt: { hair: 'h_neo_loose', wear: W(SHOE, ['neo_shirt', 'shirt:#cfd3d2', 'suiting:#2e3234', 'leather:#151312', 'metal', 'plastic:#c8c8c8'], ['neo_tie', { t: 'silk', c: '#26292e', r: 0.5, sh: 0.4 }]) },
      black: { glasses: 'neo', wear: W(NEO_LEGS, ['neo_jacket', 'heavywool:#17171a']) },
      ship: { hair: 'h_buzz', groom: { scalp: 0.7, beard: 0.15 }, skin: { grime: 0.15 }, wear: W(WORKBOOT, ['shippants', worn('#4a463e', 0.8, 'canvas')], ['rags', worn('#6e6658', 0.8)]) },
      dojo: { wear: W(['gipants', 'canvas:#c8b48c'], ['gi', 'canvas:#c8b48c', 'cotton:#1a1a1c', 'canvas:#1a1a1c']) },
      pod: { hair: null, groom: { brow: 7, browK: 0.4, shave: 0.7 }, skin: { tint: '#f0e0e0', ftint: '#f4e6e6', oil: 0.25, flush: 0.4, muscle: 0.3 }, wear: W(['briefs', 'skinlike:#c8a898'], JACKS) },
      shirtless: { hair: 'h_neo_loose', wear: W(SHOE, ['trousers', 'suiting:#34383a'], BELT) },
    } },
  trinity: { hero: 1, body: 'f_lean', head: 'trinity', skin: { tex: 'f_fair', tint: '#f8ece6', muscle: 0.3 }, eyes: '#4c6070', hairColor: '#0e0c0c', hair: 'h_pixie', hairP: { rough: 0.3, shine: 1.4 }, groom: { brow: 1, browColor: '#1e1614' }, makeup: { lip: '#7a3030', lipK: 0.55, eye: '#120c0c', eyeK: 0.55, shadow: '#4a3430', shadowK: 0.3, blush: 0.25 }, lashes: 1.5,
    wear: {
      leather: { glasses: 'trinity', wear: W(TRIN_SUIT) },
      coat: { glasses: 'trinity', wear: W(TRIN_SUIT, ['trinity_coat', 'vinyl:#0c0c0e']) },
      ship: { hair: 'h_buzz', hairP: {}, groom: { scalp: 0.7 }, makeup: {}, skin: { grime: 0.12 }, wear: W(FWORKBOOT, ['f_cargo', worn('#44443c', 0.8, 'canvas')], ['f_rags', worn('#66645a', 0.8)]) },
      club: { wear: W(TRIN_LEGS, ['trinity_club', 'vinyl:#0c0c0e'], ['f_belt', 'patent:#0a0a0a', 'metal']) },
      // the square-necked dress of the visit to the Oracle and the sleeveless rooftop outfit
      dress: { glasses: 'trinity', wear: W(TRIN_LEGS, ['trinity_dress', 'vinyl:#0c0c0e', 'patent:#0a0a0a', 'metal']) },
      assault: { glasses: 'trinity', wear: W(TRIN_LEGS, ['trinity_assault', 'vinyl:#0c0c0e', 'patent:#0a0a0a', 'metal'], ['f_gloves', 'leather:#101010']) },
    } },
  morpheus: { hero: 1, body: 'm_bulk', head: 'morpheus', skin: { tex: 'm_dark2', muscle: 1 }, eyes: '#3a2414', lashes: 1.0, hairColor: '#120e0c', groom: { brow: 2 },
    wear: {
      coat: { glasses: 'morpheus', wear: W(BOOT, ['trousers', 'leather:#141816'], ['turtleneck', 'knit:#1a2420'], ['morph_coat', 'croc:#1c2a22']) },
      suit: { glasses: 'morpheus', wear: W(SHOE, suit('#26282a', '#1e2420', '#5a7a48', 'suit', 'stripe')) },
      ship: { skin: { grime: 0.12 }, wear: W(WORKBOOT, ['shippants', worn('#4a443a', 0.8, 'canvas')], ['rags_bulk', worn('#665e50', 0.8)], ['shawl', worn('#4a4236', 0.8)]) },
      dojo: { wear: W(['gipants', 'canvas:#1c1c1e'], ['gi_bulk', 'canvas:#1c1c1e', 'cotton:#c0a878', 'canvas:#1c1c1e']) },
      captive: { fx: { sweat: 0.7 }, wear: W(SHOE, ['trousers', 'suiting:#26282a'], BELT, ['electrodes', 'plastic:#c8c8c0', 'gunmetal'], ['headpads', 'metal', 'rubber:#151515']) },
    } },
  smith: agent('smith', 'h_agent', '#3a2a1e', { hero: 1, eyes: '#56645e', skin: { tex: 'm_fair', age: 0.25 }, lashes: 1.0, wear: { noglasses: { ...AGENT, glassesOn: false } } }),
  brown: agent('brown', 'h_agent2', '#6a5034', { skin: { tex: 'm_fair2' }, eyes: '#5a6a70' }),
  jones: agent('jones', 'h_slickback', '#1e1814', { skin: { tex: 'm_fair2' }, eyes: '#3a2a20' }),

  cypher: { body: 'm_avg', head: 'cypher', skin: { tex: 'm_mid' }, eyes: '#3a2a1c', hairColor: '#2a201a', beard: 'h_goatee', groom: { brow: 3, goatee: 0.45, tache: 0.45, beard: 0.12, beardColor: '#34281f' },
    wear: {
      ship: { skin: { grime: 0.15 }, wear: W(WORKBOOT, ['shippants', worn('#3e3a34', 0.8, 'canvas')], ['rags_vest', worn('#6a2e2c', 0.8, 'jersey')], ['wraps', worn('#a09888', 0.7, 'linen')]) },
      coat: { glasses: 'small', wear: W(BOOT, ['trousers', 'leather:#1a1a18'], ['turtleneck', 'knit:#3a3a2a'], ['cypher_coat', 'snake:#3a3a2c']) },
      dinner: { wear: W(SHOE, ['trousers', 'suiting:#1e1e1c'], ['turtleneck', 'rib:#4a4a3c'], ['dinnerjacket', 'suiting:#1e1e1c', BTN, BTN]) },
    } },
  tank: { body: 'm_avg', head: 'tank', skin: { tex: 'm_tan', grime: 0.12 }, eyes: '#2a1a10', hairColor: '#120e0c', hair: 'h_coils', groom: { brow: 4 },
    wear: { ship: { wear: TANK }, burned: { fx: { burn: 0.8 }, skin: { grime: 0.5 }, wear: TANK } } },
  dozer: { body: 'm_bulk', head: 'dozer', skin: { tex: 'm_dark', grime: 0.15, muscle: 1 }, eyes: '#24160e', hairColor: '#100d0c', groom: { brow: 2, scalp: 0.45, beard: 0.3 },
    wear: { ship: { wear: W(WORKBOOT, ['shippants', worn('#3a3a34', 0.8, 'canvas')], ['muscle', worn('#5c5c54', 0.8, 'rib')], ['wraps', worn('#4a4038', 0.7, 'matte')]) } } },
  mouse: { body: 'm_slight', head: 'mouse', skin: { tex: 'm_fair2', tint: '#f8eee8' }, eyes: '#4a5a60', hairColor: '#4a3424', hair: 'h_shaggy', groom: { brow: 4 },
    wear: {
      ship: { hair: null, groom: { scalp: 0.8 }, skin: { grime: 0.12 }, wear: W(WORKBOOT, ['shippants', worn('#4a4840', 0.8, 'canvas')], ['sweater3', worn('#6c665a', 0.8)], ['beanie', worn('#3a3e44', 0.6, 'knit'), worn('#3a3e44', 0.6, 'rib')]) },
      coat: { glasses: 'round', wear: W(BOOT, ['cargo', 'canvas:#1e201e'], ['inner', 'jersey:#2a2c2a'], ['mouse_coat', 'matte:#1c1e1c']) },
    } },
  apoc: { body: 'm_lean', head: 'apoc', skin: { tex: 'm_fair2' }, eyes: '#3a2a20', hairColor: '#15110e', hair: 'h_long', groom: { brow: 0, beard: 0.3 },
    wear: {
      coat: { glasses: 'wrap', wear: W(NEO_LEGS, ['apoc_coat', 'matte:#161618', BTN]) },
      ship: { hair: 'h_buzz', groom: { scalp: 0.7, beard: 0.4 }, skin: { grime: 0.12 }, wear: W(WORKBOOT, ['shippants', worn('#3c3a36', 0.8, 'canvas')], ['sweater', worn('#5e584e', 0.8)]) },
    } },
  switch: { body: 'f_lean', head: 'switch', skin: { tex: 'f_fair', tint: '#f8eee8' }, eyes: '#5a7080', hairColor: '#d8d0b8', hair: 'h_spikes', groom: { brow: 5, browColor: '#8a7a60' }, makeup: { lip: '#8a5a54', lipK: 0.4 },
    wear: {
      white: { glasses: 'switch', wear: W(fboot('#c8c6c0'), ['f_trousers', 'suiting:#cfcfc8'], ['switch_top', 'satin:#b8b4a8'], ['switch_coat', 'suiting:#d4d4cc']) },
      ship: { hair: 'h_buzz', groom: { scalp: 0.7 }, makeup: {}, skin: { grime: 0.12 }, wear: W(FWORKBOOT, ['f_cargo', worn('#4a463e', 0.8, 'canvas')], ['f_rags2', worn('#56605e', 0.8, 'jersey')]) },
    } },

  oracle: { body: 'f_heavy', head: 'oracle', skin: { tex: 'f_darkold', age: 0.5 }, eyes: '#24160e', hairColor: '#2a2624', hair: 'h_afro', hairP: { c2: '#6a6660', mix: 0.5, shine: 0.6 }, groom: { brow: 4, scalp: 0.5 }, makeup: { lip: '#6a2a24', lipK: 0.5 },
    wear: { home: { glasses: { s: 'clear', w: 0.027, h: 0.021 }, wear: W(['f_flats', 'leather:#3a2a20'], ['oracle_dress', 'cotton:#2c5a48:#a8a070', 'cotton:#6a4a30', 'knit:#2e5a4c', 'rib:#284c40'], ['necklace', 'gold', 'plastic:#c8b890'], ['earrings', 'gold']) } } },
  priestess: { body: 'f_lean', head: 'priestess', skin: { tex: 'f_tan' }, eyes: '#2a1a10', hairColor: '#120e0c', hair: 'h_locks', groom: { brow: 1 }, makeup: { lip: '#7a4a40', lipK: 0.4 },
    wear: { white: { wear: W(['f_flats', 'linen:#b8b0a0'], ['robe', 'linen:#c8c4b8', 'linen:#b4ac9c']) } } },
  spoonboy: { body: 'child', head: 'spoonboy', skin: { tex: 'c_fair', pores: 0.2, wrinkles: 0.3 }, eyes: '#5a6a70', hairColor: '#6a5a48', groom: { brow: 7, browK: 0.5 },
    wear: { robe: { wear: W(['kid_robe', 'cotton:#b4aa90', 'cotton:#a69a80']) } } },
  child: { body: 'child', head: 'girl', skin: { tex: 'c_fair', pores: 0.2, wrinkles: 0.3 },
    // seed 13 is the meditating novice in the Oracle's waiting room
    vary: (r, c, seed) => {
      const boy = c === 'boy', v = boy ? (seed === 13 ? 0 : 1 + (Math.abs(seed | 0) % 2)) : Math.abs(seed | 0) % 3, L = KIDS[boy ? 'boy' : 'girl'][v];
      return { variant: v, eyes: '#3a2414', groom: { brow: 7, browK: 0.7 }, ...L, skin: { pores: 0.2, wrinkles: 0.3, ...L.skin } };
    }, wear: { girl: {}, boy: {} } },

  choi: { body: 'm_slight', head: 'choi', skin: { tex: 'm_fair2' }, eyes: '#4a5a60', hairColor: '#7a5a3a', hair: 'h_crop', groom: { brow: 0, goatee: 0.9, tache: 0.7 },
    wear: { club: { wear: W(BOOT, ['trousers', 'leather:#141414'], ['inner', 'jersey:#1a1a1c'], ['bomber', 'leather:#1c1614']) } } },
  dujour: { body: 'f_avg', head: 'dujour', skin: { tex: 'f_fair', tint: '#faf4f4' }, eyes: '#4a6a50', hairColor: '#0c0a0c', hair: 'h_bangs', hairP: { rough: 0.3, shine: 1.3 }, groom: { brow: 5 }, makeup: { lip: '#8a0a14', lipK: 1, eye: '#080606', eyeK: 1, shadow: '#2a0a14', shadowK: 0.7 },
    wear: { club: { wear: W(['f_boots', 'vinyl:#0c0c0e'], ['f_mini', 'vinyl:#0c0c0e'], ['f_corset', 'vinyl:#0c0c0e'], ['choker', 'leather:#0c0c0c']) } } },
  rhineheart: { body: 'm_avg', head: 'rhineheart', skin: { tex: 'm_mid', age: 0.4 }, eyes: '#4a5a60', hairColor: '#4a4038', hair: 'h_receding', groom: { brow: 3 },
    wear: { suit: { wear: W(SHOE, suit('#23262c', '#d8dcdc', '#4a1e22', 'suit3')) } } },
  courier: { body: 'm_avg', head: 'courier', skin: { tex: 'm_olive' }, eyes: '#2e1e14', hairColor: '#1a1410', groom: { brow: 0, scalp: 0.8 },
    wear: { uniform: { wear: W(shoe('#151515'), ['workpants', 'canvas:#2a2440'], ['courier_shirt', 'cotton:#3a2e58', 'plastic:#c8c8c8'], BELT, ['cap', 'cotton:#2e2648', 'cotton:#b05a20']) } } },
  reddress: { body: 'f_lean', head: 'reddress', skin: { tex: 'f_fair', tint: '#f6e6da', muscle: 0.2, define: 0.75, bare: 1 }, eyes: '#4c6474', hairColor: '#8e6440', hair: 'h_reddress', hairP: { shine: 0.8, rough: 0.5 }, groom: { brow: 1, browColor: '#5a3e26' }, makeup: { lip: '#9a1018', lipK: 0.85, eye: '#1a100c', eyeK: 0.6, shadow: '#5a3c30', shadowK: 0.25, blush: 0.3 }, lashes: 1.6, express: 0.6,
    wear: { dress: { wear: W(['f_flats', 'patent:#8a0a10'], ['reddress', 'satin:#a01018'], ['earrings', 'gold']) } } },

  lieutenant: { body: 'm_heavy', head: 'lieutenant', skin: { tex: 'm_mid', age: 0.4, flush: 0.3 }, eyes: '#4a5a60', hairColor: '#5a5048', groom: { brow: 6, scalp: 0.7 },
    wear: { coat: { wear: W(copShirt(), ['blazer', 'wool:' + NAVY, 'gold', 'gold'], COPCAP) } } },
  cop: uniformed(6, 0, ['uniform', 'tactical'], (r, c, v) => (c === 'tactical'
    ? kit('#1a1e26', '#16181c', '#b8b8b0', ['helmet2', 'plastic:#1a1c20', 'nylon:#101010', 'gunmetal'])
    : [...copShirt(v % 3 === 2 ? 'unishirt_s' : 'unishirt'), DUTY, COPCAP])),
  bigcop: { body: 'm_bulk', head: 'bigcop', skin: { tex: 'm_fair2' }, eyes: '#4a5a60', hairColor: '#3a2a1c', groom: { brow: 2, scalp: 0.7, tache: 0.9 }, wear: { uniform: { wear: W(copShirt('unishirt_s'), DUTY, COPCAP) } } },
  guard: uniformed(4, 1, ['uniform'], (r, c, v) => [SHOE, ['trousers', 'suiting:#1c1e22'], [v % 2 ? 'unishirt_s' : 'unishirt', 'shirt:#c8ccc8:#2a3a5a', 'plastic:#c8c8c8', 'metal'], ['tie', 'wool:#15171c'], DUTY, ['policecap', 'wool:#1c1e22', 'satin:#0c0c0e', 'gloss:#08080a', 'metal']]),
  soldier: uniformed(6, 3, ['fatigues'], () => kit('#2e3228', '#262a22', '#2a2e24', ['helmet', 'matte:#2c3026', 'nylon:#1a1a16'])),
  pilot: { body: 'm_avg', head: 'pilot', skin: { tex: 'm_mid' }, eyes: '#3a2a20', hairColor: '#3a2e24', hair: null, groom: { brow: 0, tache: 0.8, scalp: 0.8 },
    wear: { flight: { wear: W(BOOT, ['flightsuit', 'canvas:#343a2e', 'nylon:#1a1a18'], ['helmet', 'gloss:#4a5048', 'nylon:#1a1a16'], ['headset', 'plastic:#1a1c1a', 'rubber:#22241f']) } } },

  civilian: { body: 'm_avg', head: 'civ_m1', skin: { tex: 'm_fair' }, vary: civilian, wear: { suit: {}, casual: {}, old: {}, vendor: {}, club: {} } },
  civilianf: { body: 'f_avg', head: 'civ_f1', skin: { tex: 'f_fair' }, vary: civilianf, wear: { suit: {}, casual: {}, old: {}, vendor: {}, club: {} } },
};

const AGED = { ship: 0.6, burned: 0.8, captive: 0.5, old: 0.4, vendor: 0.35, fatigues: 0.4, tactical: 0.25, casual: 0.15, flight: 0.2 };

export function resolve(id, costume, def, seed, rand, most) {
  const r = ROSTER[id] || (def[2] === 'f' ? ROSTER.civilianf : ROSTER.civilian);
  const w = r.wear[costume] || Object.values(r.wear)[0] || {};
  const base = typeof r.vary === 'function' ? { ...r, ...r.vary(rand, costume, seed, most) } : r;
  const out = { ...base, ...w, id, costume, height: w.height || base.height || def[1], lead: !r.vary || id === 'child' };
  if (w.groom) out.groom = { ...base.groom, ...w.groom };
  if (w.skin) out.skin = { ...base.skin, ...w.skin };
  if (!out.hair) out.hair = null;
  // how hard the whole outfit has been lived in; agents and evening wear stay immaculate
  out.aged = w.aged ?? base.aged ?? AGED[costume] ?? 0;
  out.key = id + ':' + costume + (base.variant !== undefined ? '#' + base.variant : '');
  return out;
}
