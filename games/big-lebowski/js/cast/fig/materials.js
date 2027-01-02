// Surface presets for clothing. f: fabric detail, r: roughness, mt: metalness, sh: sheen, cc: clearcoat, fs: detail scale.
// k: how the surface ages (see KINDS), imp: 0..1 everyday imperfections, wear: 0..1 weathering and edge wear.
export const FABRICS = { cotton: 0.03, wool: 0.035, denim: 0.03, knit: 0.06, jersey: 0.04, rib: 0.06, leather: 0.08, vinyl: 0.25, croc: 0.12, snake: 0.08,
  nylon: 0.05, satin: 0.2, smooth: 0.1, worn: 0.07, linen: 0.06, stripe: 0.05, plaid: 0.12, print: 0.16, quilt: 0.2, metal: 0.1, canvas: 0.04 };

// Repeating prints (pattern/*.webp) and the size of one tile in metres. Use as 'cotton/plaid:#c:#c2:#c3' or { pat, ps, pr, pk, c3 }.
export const PATTERNS = { plaid: 0.12, madras: 0.14, check: 0.02, buffalo: 0.08, window: 0.08, stripe: 0.04, vstripe: 0.04, awning: 0.12, diag: 0.05, dots: 0.08, floral: 0.2, aloha: 0.36, surf: 0.3, swirl: 0.25, camo: 0.4, leopard: 0.2, argyle: 0.16, tweed: 0.06, zigzag: 0.12, motif: 0.08, batik: 0.4, heather: 0.15, spatter: 0.4, sequin: 0.1 };

// Coarse fabrics whose detail map holds height instead of roughness, so that their hollows take shade.
export const RELIEF = new Set(['knit', 'rib', 'worn', 'croc', 'snake', 'quilt']);

// Families of surface. The order is read by surface.js.
export const KINDS = ['cloth', 'hide', 'gloss', 'silk', 'hard', 'metal', 'none'];

export const MATERIALS = {
  cotton: { f: 'cotton', r: 0.85, sh: 0.25 },
  shirt: { f: 'cotton', r: 0.7, sh: 0.2, fs: 0.7, imp: 0.5 },
  jersey: { f: 'jersey', r: 0.88, sh: 0.35 },
  wool: { f: 'wool', r: 0.82, sh: 0.45 },
  suiting: { f: 'wool', r: 0.68, sh: 0.35, fs: 0.8, imp: 0.6 },
  stripe: { f: 'stripe', r: 0.68, sh: 0.35, imp: 0.6 },
  heavywool: { f: 'wool', r: 0.9, sh: 0.6, fs: 1.8 },
  denim: { f: 'denim', r: 0.85, sh: 0.2, wear: 0.3 },
  canvas: { f: 'canvas', r: 0.9, sh: 0.2, wear: 0.12 },
  linen: { f: 'linen', r: 0.9, sh: 0.25 },
  knit: { f: 'knit', r: 0.95, sh: 0.6 },
  worn: { f: 'worn', r: 0.97, sh: 0.6, wear: 0.6 },
  rib: { f: 'rib', r: 0.95, sh: 0.5 },
  leather: { f: 'leather', r: 0.5, cc: 0.15, k: 'hide', wear: 0.18 },
  matte: { f: 'leather', r: 0.6, cc: 0.05, k: 'hide', wear: 0.18 },
  patent: { f: 'vinyl', r: 0.28, cc: 0.7, k: 'gloss', imp: 0.6 },
  vinyl: { f: 'vinyl', r: 0.3, cc: 0.6, k: 'gloss', imp: 0.7 },
  croc: { f: 'croc', r: 0.5, cc: 0.2, k: 'hide', wear: 0.1 },
  snake: { f: 'snake', r: 0.5, cc: 0.2, k: 'hide', wear: 0.1 },
  nylon: { f: 'nylon', r: 0.55, sh: 0.3 },
  satin: { f: 'satin', r: 0.38, sh: 0.8, k: 'silk', imp: 0.5 },
  silk: { f: 'satin', r: 0.32, sh: 0.7, k: 'silk', imp: 0.5 },
  velvet: { f: 'satin', r: 0.9, sh: 1.0 },
  plaid: { f: 'plaid', r: 0.9, sh: 0.3 },
  print: { f: 'print', r: 0.85, sh: 0.3 },
  quilt: { f: 'quilt', r: 0.6, sh: 0.3 },
  rubber: { f: 'smooth', r: 0.6, k: 'hard' },
  plastic: { f: 'smooth', r: 0.35, cc: 0.3, k: 'hard' },
  gloss: { f: 'smooth', r: 0.15, cc: 1.0, k: 'hard', imp: 0.5 },
  metal: { f: 'metal', r: 0.3, mt: 1, c: '#b8bcc0', k: 'metal' },
  gold: { f: 'metal', r: 0.28, mt: 1, c: '#d4a850', k: 'metal', imp: 0.6 },
  gunmetal: { f: 'metal', r: 0.4, mt: 1, c: '#3a3d40', k: 'metal' },
  terry: { f: 'worn', r: 0.97, sh: 0.7, fs: 0.6 },
  fleece: { f: 'jersey', r: 0.95, sh: 0.6, fs: 1.6 },
  chunky: { f: 'knit', r: 0.97, sh: 0.7, fs: 1.7 },
  suede: { f: 'worn', r: 0.9, sh: 0.7, fs: 0.5, k: 'hide', wear: 0.15 },
  felt: { f: 'wool', r: 0.92, sh: 0.5, fs: 1.4 },
  poly: { f: 'jersey', r: 0.6, sh: 0.4 },
  lycra: { f: 'satin', r: 0.45, sh: 0.5, k: 'silk', imp: 0.4 },
  straw: { f: 'canvas', r: 0.8, sh: 0.2, fs: 2.5 },
  jelly: { f: 'smooth', r: 0.4, cc: 0.3, k: 'hard', imp: 0.5 },
  skinlike: { f: 'smooth', r: 0.5, k: 'none', imp: 0 },
};

const FOOTWEAR = /boot|shoe|oxford|combat|ankle|sneaker|flats|sandal|loafer/;

/**
 * The finish of one material on one garment: {kind, imp, wear}.
 * `aged` is the share of wear the whole outfit carries.
 */
export function finishOf(m, garment = '', aged = 0) {
  const k = m.k || 'cloth', kind = Math.max(0, KINDS.indexOf(k));
  if (k === 'none') return { kind, imp: 0, wear: 0 };
  const fine = k === 'gloss' || k === 'silk';
  let wear = m.wear ?? (fine ? 0.03 : 0.06);
  // footwear picks up more scuffing than the same material elsewhere
  if (FOOTWEAR.test(garment)) wear = Math.max(wear, fine ? 0.15 : 0.35);
  wear = Math.max(wear, aged * (fine ? 0.4 : 1));
  return { kind, imp: m.imp ?? 1, wear: Math.min(1, wear) };
}
