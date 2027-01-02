// What each texture in assets/finale/tex is made of. Pure data, read by texMaterial in kit.js.
// depth: full relief in metres for parallax occlusion mapping (only textures packed with height use it).
// kind, sss, wear, weather, imperfect: passed on as material.userData.finish for the shared surface finish.
// shadow, silhouette: optional relief settings.
const S = (kind, depth = 0, o = {}) => ({ kind, depth, ...o });
const whole = { silhouette: false };
// Cut-out cards have no edges to wear. Facades mix wall and window in one texture, so they age gently.
const cutout = { wear: 0, weather: 0.25 }, facade = { ...whole, imperfect: 0.2, weather: 0.5, wear: 0 };

export const SURFACE = {
  brick: S('brick', 0.018), brick2: S('brick', 0.016), block: S('concrete', 0.016), ashlar: S('stone', 0.012),
  cobble: S('stone', 0.03), pave: S('concrete', 0.012), asphalt: S('ground', 0.008, { shadow: 0.6 }), gravel: S('ground', 0.025),
  floor: S('concrete', 0.006, { shadow: 0.5 }), conc: S('concrete', 0.008, { shadow: 0.6 }), slab: S('tile', 0.005, { shadow: 0.5 }), tile: S('tile', 0.004, { shadow: 0.3 }),
  plaster: S('plaster', 0.005, { shadow: 0.5 }), peel: S('plaster', 0.012), paper: S('plaster', 0.004, { shadow: 0.4, ...whole }), paint: S('plaster'),
  board: S('wood', 0.012), timber: S('wood', 0.008), wood: S('wood', 0.005, { shadow: 0.5 }), ply: S('wood'), bark: S('organic', 0.02),
  corr: S('metal', 0.02), shutter: S('painted', 0.014), plate: S('metal', 0.005, { shadow: 0.6 }), rust: S('metal', 0.004, { shadow: 0.5, ...whole }),
  grate: S('metal', 0, cutout), fence: S('metal', 0, cutout),
  hull: S('metal', 0.06), skin: S('metal', 0.012, { shadow: 0.6 }), tent: S('metal', 0.02, { shadow: 0.6, ...whole }),
  cavern: S('concrete', 0.25), rock: S('stone', 0.3),
  fac1: S('stone', 0.25, facade), fac2: S('glass', 0.12, facade), fac3: S('concrete', 0.25, facade), fac4: S('brick', 0.2, facade),
  roof: S('concrete'), roofs: S('concrete'),
  carpet: S('fabric'), lino: S('plastic'), cloth: S('fabric'),
  // thin things light passes through
  leaves: S('organic', 0, { sss: 0.7, wear: 0 }), awning: S('fabric', 0, { sss: 0.35 }), net: S('fabric', 0, { sss: 0.4 }), dcanvas: S('fabric', 0, { sss: 0.5 }),
  // neutral detail under vertex colours
  dmatte: S('concrete'), dpaint: S('painted'), dgloss: S('plastic'), dsack: S('plastic', 0, { wear: 0 }), dmetal: S('metal'), diron: S('metal'),
  dgrain: S('wood'), dcard: S('fabric', 0, { wear: 0.2 }), dsheet: S('metal', 0.008, { shadow: 0.6 }),
};

// Mean linear value of the neutral detail textures (tex_detail.py), and metres per repeat of each.
export const DETAIL = 0.8;
export const TILE = { dmatte: 1.6, dpaint: 1.4, dgloss: 1.2, dsack: 0.9, dmetal: 1.0, diron: 1.2, dgrain: 1.0, dcard: 0.6, dsheet: 2.4, dcanvas: 0.8 };
export const isDetail = name => name in TILE;

// Relief shallower than this is left out on each tier (q.detail 0..4). Phones skip a little more.
const MIN_DEPTH = [Infinity, 0.008, 0.005, 0.003, 0];
export const reliefOn = (depth, q) => depth >= (MIN_DEPTH[q.detail] ?? 0) * (q.handheld ? 1.2 : 1);

// Settings for one material. ex may carry `relief` (metres, 0 for none), `whole: 1` (edges stay uncut), `sss`, `kind`, `wear`, `weather` from the model.
// Returns { pom, march, finish }. `pom` is always set for packed maps, since it also tells the renderer to unpack them.
export function surfaceOf(name, ex, q, packed) {
  const s = SURFACE[name]; if (!s) return null;
  const { depth: d0, shadow, silhouette, ...finish } = s;
  if (ex.kind) finish.kind = ex.kind;
  if (ex.sss !== undefined) finish.sss = ex.sss;
  if (ex.wear !== undefined) finish.wear = ex.wear;
  if (ex.weather !== undefined) finish.weather = ex.weather;
  if (!packed) return { pom: null, march: false, finish };
  const depth = ex.relief ?? d0;
  const pom = { depth: depth || 0.001 };
  if (shadow !== undefined) pom.shadow = shadow;
  if (silhouette === false || depth < 0.008 || ex.whole) pom.silhouette = false;
  return { pom, march: depth > 0 && reliefOn(depth, q), finish };
}
