// The surface sets built by tests/the-matrix/rescue/art/tex.py. Pure data.
// Every set has colour, normal and occlusion/roughness/metal maps unless `m` says otherwise.
//   rough, metal   averages, used alone on the minimal tier
//   pom            relief in metres; these sets carry height in the blue channel of the normal map
//   finish         what the surface is, for the shared weathering and wear
const S = (rough, kind, o = {}) => ({ m: 'cno', rough, metal: 0, kind, ...o });

export const SURFACES = {
  granite: S(0.18, 'stone', { pom: { depth: 0.003, shadow: 0.5, silhouette: false }, finish: { weather: 0.2 } }),
  marble: S(0.12, 'stone', { bump: 0.6, finish: { weather: 0.2, wear: 0.2 } }),
  rubble: S(0.9, 'concrete', { pom: { depth: 0.03, shadow: 0.9 } }),
  panel: S(0.58, 'plaster', { bump: 0.8, pom: { depth: 0.003, shadow: 0.4, silhouette: false }, finish: { weather: 0.3 } }),
  carpet: S(0.95, 'fabric'),
  leather: S(0.46, 'leather', { bump: 0.7 }),
  wood: S(0.4, 'wood', { bump: 0.7 }),
  concrete: S(0.85, 'concrete', { pom: { depth: 0.012, shadow: 0.8 } }),
  shaft: S(0.87, 'concrete', { pom: { depth: 0.02, shadow: 0.8 }, finish: { weather: 0.8 } }),
  pavers: S(0.73, 'concrete', { pom: { depth: 0.015, shadow: 0.9 } }),
  brushed: S(0.32, 'metal', { metal: 1, bump: 0.6 }),
  tread: S(0.56, 'metal', { metal: 0.9, pom: { depth: 0.005, shadow: 0.7 } }),
  grime: S(0.56, 'painted'),
  galv: S(0.52, 'metal'),   // weathered, oxidised zinc
  skin: S(0.32, 'painted', { metal: 0.2, bump: 0.8, pom: { depth: 0.004, shadow: 0.5, silhouette: false } }),
  quilt: S(0.85, 'fabric', { pom: { depth: 0.012, shadow: 0.6 }, finish: { sss: 0.15 } }),
  louvre: S(0.54, 'painted', { pom: { depth: 0.03, shadow: 0.9, silhouette: false } }),
  fabric: S(0.92, 'fabric', { finish: { sss: 0.25 } }),
  rope: S(0.5, 'metal', { metal: 1, bump: 0.5 }),
  clad: S(0.5, 'concrete'),   // detail read by the facade shaders
  decals: S(0.9, null, { decal: true }),
  ruin: S(0.9, null, { decal: true }),
  marks: S(0.8, null, { decal: true }),
  livery: { m: 'c', rough: 0.4, decal: true },
  signs: { m: '', rough: 0.5, cut: 0.4, emit: 0.6 },
  screens: { m: '', unlit: true },
  racks: { m: 'c', rough: 0.5, clamp: true },   // pictures of whole armoury bays
  rush: { m: 'c', rough: 0.5 },   // the same bays smeared along the row
  billow: { m: 'c', rough: 1, clamp: true },   // light and density of dust clouds
};

// Flat palette colours: [roughness, metalness, shared breakup maps, normal strength, kind].
export const PALETTE = {
  matte: [0.85, 0, 'coat', 0.5, 'plastic'], satin: [0.5, 0, 'coat', 0.4, 'painted'], gloss: [0.2, 0, 'coat', 0.15, 'plastic'],
  metal: [0.36, 1, 'steel', 0.5, 'metal'], chrome: [0.1, 1, 'steel', 0.1, 'metal'], rough: [0.55, 0.75, 'steel', 0.9, 'metal'],
  cloth: [1, 0, 'fabric', 0.8, 'fabric'],
};
// Mean roughness stored in those breakup maps.
export const BREAKUP = { coat: 0.82, steel: 0.82, fabric: 0.92 };

// Cells of the `marks` decal atlas.
export const MARK = { rust: 0, leak: 1, drain: 2, hatch: 3, vent: 4, scuff: 5, hazard: 6, warning: 7, moss: 8, tar: 9, grit: 10, crack: 11, skid: 12, paper: 13, damp: 14, stencil: 15 };
