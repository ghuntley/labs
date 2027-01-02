// Who wears what. Each entry: body and head from kit.bin, skin, hair and one outfit per costume.
// Outfit pieces are [garment, ...materials]; a material is 'preset:#colour[:#second]' or an object.

const W = (...l) => l.filter(Boolean).map(p => (typeof p === 'string' ? { g: p } : { g: p[0], m: p.slice(1) }));
const BLACK = '#121214', INK = '#17181b', BOOT = 'leather:#141414', SHOE = ['oxfords', 'patent:#0e0e0e', 'cotton:#151515'];

export const ROSTER = {
  neo: { hero: 1, body: 'm_lean', head: 'neo', skin: { tex: 'm_fair' }, eyes: '#3a2414', hairColor: '#15110e', hair: 'h_neo', groom: { brow: 0, scalp: 0.8 },
    wear: {
      coat: { glasses: 'neo', wear: W(['boots', BOOT, 'gunmetal'], ['trousers', 'suiting:#151517'], ['shirt', 'shirt:#18181a', 'plastic:#0c0c0c'], ['neo_coat', 'heavywool:#141416']) },
    } },
  trinity: { hero: 1, body: 'f_lean', head: 'trinity', skin: { tex: 'f_fair' }, eyes: '#3c5a6a', hairColor: '#0e0c0c', hair: 'h_slick', hairP: { rough: 0.25, shine: 1.6 }, groom: { brow: 1, scalp: 0.9 }, makeup: { lip: '#7a2a2a', lipK: 0.6, eye: '#120c0c', eyeK: 0.5 },
    wear: {
      leather: { glasses: 'trinity', wear: W(['catsuit', 'vinyl:#0c0c0e', 'patent:#0a0a0a', 'metal'], ['f_boots', 'vinyl:#0c0c0e']) },
    } },
  morpheus: { hero: 1, body: 'm_bulk', head: 'morpheus', skin: { tex: 'm_dark2' }, eyes: '#2a1a10', hairColor: '#120e0c', groom: { brow: 2 },
    wear: {
      coat: { glasses: 'morpheus', wear: W(['boots', BOOT, 'gunmetal'], ['trousers', 'leather:#141816'], ['shirt', 'shirt:#1a2420', 'plastic:#111111'], ['morph_coat', 'croc:#1c2a22']) },
    } },
  smith: { hero: 1, body: 'm_avg', head: 'smith', skin: { tex: 'm_fair' }, eyes: '#4a5a50', hairColor: '#3a2a1e', hair: 'h_agent', hairP: { rough: 0.35, shine: 1.2 }, groom: { brow: 0, scalp: 0.8, recede: 0.3 },
    wear: {
      suit: { glasses: 'agent', wear: W(['suit', 'suiting:#2a302c', 'suiting:#2a302c', 'shirt:#d8dcd4', 'silk:#1c201e', 'plastic:#151515'], SHOE) },
    } },
  civilian: { body: 'm_avg', head: 'civ_m1', skin: { tex: 'm_fair' }, eyes: '#4a3020', hairColor: '#3b2a1c', hair: 'h_crop', groom: { brow: 0, scalp: 0.8 },
    wear: {
      suit: { wear: W(['suit', 'suiting:#3a3c40', 'suiting:#3a3c40', 'shirt:#c8ccd0', 'silk:#5a1c1c', 'plastic:#151515'], SHOE) },
    } },
};

export function resolve(id, costume, def, seed, rand) {
  const r = ROSTER[id] || (def[2] === 'f' ? ROSTER.civilianf || ROSTER.trinity : ROSTER.civilian);
  let w = r.wear[costume] || Object.values(r.wear)[0] || {};
  const base = typeof r.vary === 'function' ? { ...r, ...r.vary(rand, costume, seed) } : r;
  if (typeof w === 'function') w = w(rand, base);
  const out = { ...base, ...w, id, costume, height: (w.height || base.height || def[1]) };
  if (w.groom) out.groom = { ...base.groom, ...w.groom };
  if (w.skin) out.skin = { ...base.skin, ...w.skin };
  if (out.hair === null || out.hair === undefined) out.hair = null;
  out.key = id + ':' + costume + (base.variant !== undefined ? '#' + base.variant : '');
  return out;
}
