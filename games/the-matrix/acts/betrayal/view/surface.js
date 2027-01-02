// What each surface of the act 3 texture pack is made of. Pure data, read by view/core.js and the tests.
// Maps come from tests/the-matrix/betrayal/build/textures.py: `<tex>.webp` colour, `<tex>_n.webp` normal
// and `<tex>_o.webp` occlusion, roughness and metalness.

/** Kind of each surface, as the shared finish system names them. */
export const KIND = {
  brick: 'brick', brick2: 'brick', brickold: 'brick', cinder: 'concrete', concrete: 'concrete', floorc: 'concrete', pave: 'stone', asphalt: 'ground',
  plaster: 'plaster', grime: 'plaster', peeling: 'plaster', floral: 'plaster',
  parquet: 'wood', boards: 'wood', oldboards: 'wood', wood: 'wood', planks: 'wood', lath: 'wood',
  carpet: 'fabric', carpet2: 'fabric', rug: 'fabric', fabric: 'fabric', brocade: 'fabric', shade: 'fabric', leather: 'leather',
  checker: 'tile', tileold: 'tile', tilegreen: 'tile', mosaic: 'tile', lino: 'plastic',
  rust: 'metal', paintmetal: 'painted', shutter: 'painted', corrugated: 'metal', tin: 'painted', grate: 'metal', relief: 'metal',
  noise: 'painted', leaf: 'organic', fac1: 'brick', fac2: 'concrete', fac3: 'glass', fac4: 'stone',
};

/** Relief in metres of the surfaces whose normal map carries height. */
export const RELIEF = {
  brick: 0.016, brick2: 0.018, brickold: 0.02, peeling: 0.008, pave: 0.01, asphalt: 0.006, boards: 0.005, oldboards: 0.006, planks: 0.008,
  parquet: 0.003, concrete: 0.006, floorc: 0.005, shutter: 0.015, corrugated: 0.02,
  checker: 0.003, tileold: 0.006, tilegreen: 0.003, mosaic: 0.004, cinder: 0.004, tin: 0.012, grate: 0.02, lath: 0.015, relief: 0.02,
};
// Thin overlays and framed panels keep their outline.
const UNCUT = new Set(['grate', 'relief', 'tilegreen', 'tin', 'shutter']);
// Gentler self-shadowing where joints are shallow or painted over.
const SOFT = { cinder: 0.3, concrete: 0.5, floorc: 0.5, asphalt: 0.6, checker: 0.5, parquet: 0.5, tilegreen: 0.5, mosaic: 0.6, boards: 0.6, tin: 0.6 };

/** Surfaces that ship a second finish as `<tex>_<class>_o`. */
export const FINISH2 = new Set(['plaster.g', 'floorc.p', 'floorc.g', 'leather.g', 'paintmetal.x', 'checker.s', 'noise.s', 'smudge.c', 'smudge.x', 'smudge.d']);
const METAL = new Set(['rust', 'paintmetal', 'shutter', 'corrugated', 'tin', 'grate', 'relief']);
const CLAMP = new Set(['rug', 'relief', 'marks', 'leaf']);
const BUMP = { checker: 0.5, cinder: 0.6, wood: 0.45, noise: 0.4, fabric: 0.7, smudge: 0.5, plaster: 0.45, floral: 0.5, lino: 0.6 };

// Adjustments of the shared finish, by surface, by surface and class, or by variant.
const FINISH = {
  'plaster.g': { kind: 'stone' }, 'paintmetal.x': { kind: 'metal' }, 'smudge.g': { kind: 'plastic' }, 'smudge.c': { kind: 'metal' }, 'smudge.x': { kind: 'metal' }, 'smudge.d': { kind: 'glass' },
  leaf: { sss: 0.7 }, shade: { sss: 0.8, weather: 0.1, wear: 0 }, curtain: { sss: 0.6 }, drape: { sss: 0.25 },
  // `noise` paints small props of every sort, so its edges scuff lightly.
  noise: { wear: 0.3, weather: 0.35 }, floral: { wear: 0.2 }, relief: { weather: 0.2, wear: 0.2 },
  // Distant facades are flat pictures of many materials.
  ...Object.fromEntries(['fac1', 'fac2', 'fac3', 'fac4'].map(f => [f, { imperfect: 0.2, wear: 0 }])),
};

/**
 * Resolve a built material name (`<tex>.<class>[.<sides>[.<variant>]]`) to its maps and settings.
 * Untextured gloss and metal borrow the `smudge` maps. Surfaces an area declares for itself carry their
 * description in the model (`own`, written by `surf` in build/mats.py).
 */
export function surface(name, own) {
  const [t, k, , variant] = name.replace(/!$/, '').split('.'), tex = t === 'none' ? 'smudge' : t, id = `${tex}.${k}`;
  if (own) {
    const d = typeof own === 'string' ? JSON.parse(own) : own;
    if (d.unlit) return { ...d, own: true, tex, repeat: !d.clamp, map: d.map || tex, normal: null, orm: null, pom: null, finish: { ...d.finish } };
    return { ...d, own: true, tex, repeat: !d.clamp, map: d.map || tex, normal: d.normal || tex + '_n', orm: d.orm || tex + '_o', metal: !!d.metal, ao: d.ao !== 0, bump: d.bump ?? 0.8, pom: d.pom || null, finish: { ...d.finish } };
  }
  const depth = RELIEF[tex];
  return {
    tex, repeat: !CLAMP.has(tex),
    map: t === 'none' ? null : tex, normal: tex + '_n', orm: (FINISH2.has(id) ? `${tex}_${k}` : tex) + '_o',
    metal: METAL.has(tex), ao: tex !== 'smudge', bump: BUMP[tex] ?? 0.8,
    pom: depth ? { depth, ...(UNCUT.has(tex) ? { silhouette: false } : {}), ...(SOFT[tex] ? { shadow: SOFT[tex] } : {}) } : null,
    finish: { kind: KIND[tex] || 'plastic', ...FINISH[tex], ...FINISH[id], ...FINISH[variant] },
  };
}

/**
 * Longest side kept for a texture on a tier. Phones and `low` hold roughness maps and faint normals at
 * 256 px and keep 512 px for the normals of deeper relief. 0 means the full size.
 */
export function texCap(name, q, s) {
  if (!q) return 0;
  const data = /_[no]$/.test(name), tex = name.replace(/_[no]$/, '');
  if (s?.own) {
    // Atlases hold many props, so they keep more pixels than a tiling surface.
    const cap = s.cap || 512, depth = s.pom?.depth || 0;
    if (q.detail < 2) return data ? (s.cap ? Math.min(512, cap / 2) : 256) : Math.min(q.texSize || 512, cap);
    if (q.handheld && q.detail < 3) return !data ? Math.min(cap, Math.max(q.texSize || 512, s.cap ? 1024 : 0)) : s.cap ? Math.min(512, cap / 2) : name.endsWith('_n') && depth >= 0.008 ? 512 : 256;
    return (data && q.handheld && q.dataSize) || q.texSize || 0;
  }
  if (tex === 'marks' && !data) return q.texSize || 0;
  if (q.detail < 2) return data ? 256 : q.texSize || 0;
  if (q.handheld && q.detail < 3) return !data ? Math.min(512, q.texSize || 512) : name.endsWith('_n') && RELIEF[tex] >= 0.008 ? 512 : 256;
  return (data && q.handheld && q.dataSize) || q.texSize || 0;
}
