// How each kind of surface ages and responds.
// wear dirt dust imperfect macro: default amounts.  porous: how much water darkens it.  mossy: how readily moss grows.
// style: 0 chip (hard-edged flakes exposing `under`), 1 rub (soft polish / lightening), 2 crumble (eroded, lighter core).
// streak: share of dirt that runs down under ledges (0.6 when unset).
// flank: how far steep flanks of the relief are unrolled to hide stretching.
// under: [r,g,b,rough,metal] or null to derive from the albedo.  sheen, scatter: cloth sheen and subsurface wrap.
const K = (wear, dirt, dust, imperfect, macro, porous, mossy, style, o = {}) => ({ wear, dirt, dust, imperfect, macro, porous, mossy, style, under: null, sheen: 0, scatter: 0, chip: 0, ...o });

export const KINDS = {
  brick:    K(0.3, 0.3, 0.15, 0.2, 0.5, 0.9, 0.8, 2, { chip: 0.2, flank: 0.9 }),
  stone:    K(0.3, 0.3, 0.15, 0.2, 0.5, 0.8, 1.0, 2, { chip: 0.6, flank: 0.9 }),
  concrete: K(0.3, 0.3, 0.15, 0.3, 0.6, 0.9, 0.7, 2, { chip: 0.4 }),
  plaster:  K(0.2, 0.2, 0.1, 0.25, 0.35, 0.8, 0.5, 0, { under: [0.36, 0.33, 0.29, 0.9, 0], chip: 0.2 }),
  marble:   K(0.1, 0.12, 0.1, 0.5, 0.15, 0.15, 0.3, 1, { scatter: 0.25 }),
  tile:     K(0.15, 0.2, 0.1, 0.4, 0.25, 0.2, 0.4, 0, { under: [0.4, 0.33, 0.27, 0.85, 0] }),
  wood:     K(0.3, 0.25, 0.15, 0.4, 0.35, 0.7, 0.6, 1),
  fabric:   K(0.15, 0.2, 0.1, 0.1, 0.3, 1.0, 0.2, 1, { sheen: 0.5, scatter: 0.2 }),
  leather:  K(0.35, 0.2, 0.1, 0.4, 0.25, 0.4, 0, 1),
  asphalt:  K(0.1, 0.2, 0.15, 0.3, 0.7, 0.8, 0.3, 2),
  ground:   K(0, 0, 0, 0.1, 0.8, 1.0, 0.6, 1),
  sand:     K(0, 0, 0, 0, 0.6, 1.0, 0, 1),
  grass:    K(0, 0, 0, 0, 0.9, 0.5, 0, 1, { scatter: 0.2 }),
  snow:     K(0, 0, 0, 0, 0.3, 0.2, 0, 1, { scatter: 0.6 }),
  ice:      K(0.1, 0, 0, 0.5, 0.4, 0, 0, 1, { scatter: 0.5 }),
  rock:     K(0.15, 0.15, 0.1, 0.1, 0.7, 0.8, 1.0, 2, { chip: 0.5, flank: 0.8 }),
  bark:     K(0, 0.1, 0, 0, 0.5, 0.9, 1.0, 2, { flank: 0.7 }),
  metal:    K(0.3, 0.25, 0.15, 0.6, 0.25, 0, 0.1, 1),
  painted:  K(0.35, 0.25, 0.15, 0.5, 0.35, 0.05, 0.2, 0, { under: [0.45, 0.45, 0.44, 0.42, 1], rust: 0.85, streak: 0.4 }),
  rust:     K(0.3, 0.25, 0.15, 0.2, 0.5, 0.6, 0.3, 0, { under: [0.3, 0.29, 0.28, 0.4, 1], rust: 1 }),
  panel:    K(0.25, 0.2, 0.12, 0.45, 0.25, 0.05, 0.1, 0, { under: [0.5, 0.51, 0.52, 0.32, 1], rust: 0.15, streak: 0.2 }),
  rubber:   K(0.15, 0.2, 0.2, 0.3, 0.2, 0.1, 0, 1),
  plastic:  K(0.15, 0.2, 0.15, 0.5, 0.15, 0, 0.1, 1),
  ceramic:  K(0.1, 0.15, 0.1, 0.4, 0.1, 0, 0.1, 1, { scatter: 0.15 }),
  paper:    K(0.15, 0.2, 0.1, 0.2, 0.2, 1.0, 0, 1, { scatter: 0.2 }),
  organic:  K(0, 0.1, 0, 0.2, 0.5, 0.3, 0.3, 1, { scatter: 0.5 }),
};
export const kindOf = k => KINDS[k] || KINDS.concrete;

// Surfaces drawn without library textures.
export const SPECIAL = {
  glass_clear:   { family: 'glass', avg: [0.9, 0.95, 0.95], rough: 0.04, p: { opacity: 0.12 } },
  glass_dirty:   { family: 'glass', avg: [0.8, 0.82, 0.8], rough: 0.1, p: { opacity: 0.18, dirt: 0.6 } },
  glass_frosted: { family: 'glass', avg: [0.85, 0.9, 0.9], rough: 0.5, p: { opacity: 0.5, frost: 0.8 } },
  glass_tinted:  { family: 'glass', avg: [0.25, 0.3, 0.32], rough: 0.05, p: { opacity: 0.55 } },
  window_home:   { family: 'glass', avg: [0.2, 0.18, 0.15], rough: 0.05, p: { interior: { room: 'home', lit: 0.5 } } },
  window_office: { family: 'glass', avg: [0.15, 0.18, 0.2], rough: 0.05, p: { interior: { room: 'office', lit: 0.4 } } },
  window_shop:   { family: 'glass', avg: [0.25, 0.22, 0.18], rough: 0.05, p: { interior: { room: 'shop', lit: 0.9 } } },
  window_dark:   { family: 'glass', avg: [0.05, 0.06, 0.07], rough: 0.05, p: { interior: { room: 'home', lit: 0 } } },
  emit_panel:    { family: 'emissive', avg: [1, 0.95, 0.88], rough: 0.4, p: { kind: 'panel', intensity: 4 } },
  emit_strip:    { family: 'emissive', avg: [0.9, 0.95, 1], rough: 0.4, p: { kind: 'strip', intensity: 6 } },
  emit_screen:   { family: 'emissive', avg: [0.5, 0.7, 1], rough: 0.15, p: { kind: 'screen', intensity: 2 } },
  emit_neon:     { family: 'emissive', avg: [1, 0.3, 0.5], rough: 0.3, p: { kind: 'neon', intensity: 8 } },
};
for (const [id, s] of Object.entries(SPECIAL)) Object.assign(s, { id, group: s.family, kind: s.family, impact: 'glass', sizeM: 1, metal: 0, depthM: 0, tags: [s.family, ...id.split('_')], tile: 'none', ready: true });
