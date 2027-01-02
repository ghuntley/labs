// Surface presets for clothing. Order and tile sizes (metres) match lib/fabric.py.
export const FABRICS = { cotton: 0.03, wool: 0.035, serge: 0.04, tweed: 0.06, twill: 0.03, knit: 0.06, jersey: 0.04, rib: 0.06, leather: 0.08,
  satin: 0.2, smooth: 0.1, worn: 0.07, linen: 0.06, stripe: 0.05, check: 0.12, felt: 0.08, metal: 0.1, canvas: 0.04, fleece: 0.08 };
export const LAYERS = Object.keys(FABRICS);

// How a surface ages. The numbers are read by shade.js.
const KIND = { cloth: 0, hide: 1, silk: 2, hard: 3, velvet: 4, metal: 5 };

// f fabric, r roughness, mt metalness, sh sheen, cc clearcoat, fs detail scale, k family, imp imperfections, wear weathering.
export const MATERIALS = {
  cotton: { f: 'cotton', r: 0.85, sh: 0.25 },
  shirt: { f: 'cotton', r: 0.75, sh: 0.2, fs: 0.8, imp: 0.6 },
  drill: { f: 'twill', r: 0.85, sh: 0.2, fs: 1.2 },
  gabardine: { f: 'twill', r: 0.72, sh: 0.25, fs: 0.9 },
  wool: { f: 'wool', r: 0.85, sh: 0.45 },
  serge: { f: 'serge', r: 0.85, sh: 0.45 },
  suiting: { f: 'wool', r: 0.72, sh: 0.35, fs: 0.9, imp: 0.7 },
  stripe: { f: 'stripe', r: 0.7, sh: 0.35, imp: 0.6 },
  check: { f: 'check', r: 0.8, sh: 0.4 },
  tweed: { f: 'tweed', r: 0.92, sh: 0.5 },
  heavywool: { f: 'serge', r: 0.92, sh: 0.6, fs: 1.6 },
  felt: { f: 'felt', r: 0.9, sh: 0.5 },
  canvas: { f: 'canvas', r: 0.9, sh: 0.2, wear: 0.15 },
  linen: { f: 'linen', r: 0.9, sh: 0.25 },
  knit: { f: 'knit', r: 0.95, sh: 0.6 },
  worn: { f: 'worn', r: 0.97, sh: 0.6, wear: 0.5 },
  rib: { f: 'rib', r: 0.95, sh: 0.5 },
  jersey: { f: 'jersey', r: 0.88, sh: 0.35 },
  stocking: { f: 'jersey', r: 0.6, sh: 0.4, fs: 0.5, imp: 0.3 },
  fleece: { f: 'fleece', r: 1, sh: 0.8 },
  leather: { f: 'leather', r: 0.48, cc: 0.15, k: 'hide', wear: 0.2 },
  matte: { f: 'leather', r: 0.62, cc: 0.05, k: 'hide', wear: 0.2 },
  polish: { f: 'leather', r: 0.3, cc: 0.6, k: 'hide', wear: 0.1, imp: 0.6 },
  satin: { f: 'satin', r: 0.4, sh: 0.8, k: 'silk', imp: 0.5 },
  silk: { f: 'satin', r: 0.45, sh: 0.7, k: 'silk', imp: 0.5 },
  velvet: { f: 'felt', r: 0.95, sh: 1.0, k: 'velvet', fs: 1.5 },
  horn: { f: 'smooth', r: 0.4, cc: 0.3, k: 'hard', imp: 0.5 },
  wood: { f: 'leather', r: 0.35, cc: 0.4, k: 'hard', fs: 0.4 },
  paint: { f: 'smooth', r: 0.6, k: 'hard', wear: 0.3 },
  ivory: { f: 'smooth', r: 0.4, cc: 0.2, k: 'hard' },
  metal: { f: 'metal', r: 0.32, mt: 1, c: '#b8bcc0', k: 'metal' },
  brass: { f: 'metal', r: 0.3, mt: 1, c: '#c8a050', k: 'metal', imp: 0.7 },
  gold: { f: 'metal', r: 0.4, mt: 0.8, c: '#c8a048', k: 'metal', imp: 0.6 },
};

const FOOTWEAR = /boot|shoe|oxford|brogue/;

/** 'wool:#554433' or { t, c, c2, ... } -> a full preset. */
export function material(m, garment = '', aged = 0) {
  if (typeof m === 'string') { const [t, c, c2] = m.split(':'); m = { t, c, c2 }; }
  const o = { ...(MATERIALS[m.t || 'cotton'] || MATERIALS.cotton) };
  for (const k in m) if (m[k] !== undefined) o[k] = m[k];
  o.c ||= '#444444'; o.c2 ||= o.c;
  const k = o.k || 'cloth', fine = k === 'silk';
  let wear = o.wear ?? (fine ? 0.03 : 0.08);
  if (FOOTWEAR.test(garment)) wear = Math.max(wear, 0.35);
  o.wear = Math.min(1, Math.max(wear, aged * (fine ? 0.4 : 1)));
  o.kind = KIND[k] ?? 0; o.imp = o.imp ?? 1;
  o.layer = Math.max(0, LAYERS.indexOf(o.f)); o.scale = 1 / ((FABRICS[o.f] || 0.05) * (o.fs || 1));
  return o;
}
