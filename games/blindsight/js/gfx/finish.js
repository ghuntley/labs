// How each surface takes light, weather and wear. Pure data.
import { RELIEF, ALBEDO } from './baked.js';

// Families of surface.
// wear: edge wear. bare: colour exposed by wear ([r,g,b,metal]) or a multiplier ([r,g,b,-1]).
// imp: imperfections. bevel: width of the rounded arris in metres. sss: [r,g,b,wrap]. through, sheen, moss.
const KIND = {
  stone: { wear: 0.8, bare: [1.35, 1.32, 1.28, -1], imp: 0.4, bevel: 0.012 },
  rock: { wear: 0.5, bare: [1.3, 1.28, 1.25, -1], imp: 0.2, bevel: 0.02 },
  dressed: { wear: 0.7, bare: [1.25, 1.24, 1.22, -1], imp: 0.7, bevel: 0.01 },
  polish: { wear: 0.5, bare: [1.2, 1.2, 1.18, -1], imp: 1.0, bevel: 0.008 },
  timber: { wear: 0.9, bare: [1.5, 1.4, 1.25, -1], imp: 0.8, bevel: 0.006 },
  painted: { wear: 0.9, bare: [0.3, 0.2, 0.12, 0], imp: 0.7, bevel: 0.006 },
  plaster: { wear: 0.7, bare: [0.36, 0.33, 0.29, 0], imp: 0.35, bevel: 0.008 },
  metal: { wear: 1.0, bare: [0.62, 0.62, 0.64, 1], imp: 1.0, bevel: 0.005 },
  steel: { wear: 0.6, bare: [1.3, 1.3, 1.3, -1], imp: 1.0, bevel: 0.004 },
  enamel: { wear: 0.5, bare: [0.08, 0.08, 0.09, 0.6], imp: 1.0, bevel: 0.005 },
  glass: { wear: 0, bare: [1, 1, 1, -1], imp: 1.0, bevel: 0.003 },
  matte: { wear: 0.6, bare: [1.3, 1.28, 1.25, -1], imp: 0.7, bevel: 0.004 },
  cloth: { wear: 0.3, bare: [1.2, 1.2, 1.2, -1], imp: 0.2, bevel: 0, sss: [1, 0.95, 0.9, 0.4], sheen: 0.5 },
  earth: { wear: 0, bare: [1, 1, 1, -1], imp: 0.2, bevel: 0 },
  bark: { wear: 0.3, bare: [1.4, 1.3, 1.2, -1], imp: 0.1, bevel: 0.01 },
  grown: { wear: 0.4, bare: [1.4, 1.3, 1.3, -1], imp: 0.5, bevel: 0.01, sss: [1, 0.45, 0.4, 0.35], through: 0.15, sheen: 0.25 },
};

// roughness scale, metalness, normal strength, weathering, family, extras
const SURF = {
  marble: [0.6, 0, 0.5, 0.3, 'polish', { sss: [1, 0.92, 0.85, 0.35], through: 0.15 }],
  wood: [0.75, 0, 0.7, 0.3, 'timber'], darkwood: [0.6, 0, 0.7, 0.3, 'timber'], floor: [0.7, 0, 0.8, 0.4, 'timber'],
  metal: [0.8, 0.5, 0.8, 0.4, 'metal'], cladding: [0.9, 0.55, 1, 0.5, 'metal'], tread: [0.8, 0.7, 1, 0.6, 'metal'], rust: [1, 0.3, 1, 1, 'metal'],
  hull: [0.9, 0.35, 1, 0.45, 'metal'], shell: [0.9, 0.45, 1, 0.6, 'metal'], deck: [0.85, 0.6, 1, 0.6, 'metal'], greeble: [0.9, 0.5, 1, 0.6, 'metal'], bellows: [0.9, 0.5, 1, 0.5, 'metal'],
  padding: [1, 0, 1, 0.3, 'cloth', { cut: true, through: 0.3 }],
  plaster: [1, 0, 0.6, 0.4, 'plaster'],
  wallpanel: [1.1, 0, 1, 0.25, 'enamel', { imp: 0.5, wear: 0.35, bare: [0.5, 0.52, 0.55, 1] }],
  smooth: [0.5, 0, 0.5, 0.3, 'dressed'], terrazzo: [0.5, 0, 0.6, 0.3, 'polish'], rubber: [1, 0, 1, 0.5, 'matte'],
  concrete: [1, 0, 1, 1, 'dressed'], formwork: [1, 0, 1, 0.8, 'dressed'], slabs: [0.9, 0, 1, 0.6, 'dressed'], facade: [1, 0, 1, 1, 'dressed'], paving: [1, 0, 1, 1, 'dressed'],
  asphalt: [1, 0, 1, 1, 'earth', { imp: 0.6 }],
  linen: [1, 0, 1, 0.2, 'cloth', { through: 0.5 }], velvet: [1, 0, 1, 0.2, 'cloth', { sheen: 1.0 }], carpet: [1, 0, 1, 0.3, 'cloth', { sheen: 0.3 }],
  cloth2: [1, 0, 0.8, 0.2, 'cloth', { through: 0.7, cut: false, from: 'linen' }],
  leather: [0.7, 0, 1, 0.3, 'timber', { sss: [1, 0.6, 0.4, 0.2], imp: 0.8 }],
  brick: [1, 0, 1, 1, 'stone'], rock: [1, 0, 1, 1, 'rock'], cragrock: [1, 0, 1.0, 0.6, 'rock'],
  bark: [1, 0, 1, 1, 'bark'], soil: [1, 0, 1, 1, 'earth'],
  baklava: [0.9, 0.25, 1, 0.6, 'grown'], comb: [0.9, 0, 1, 0.5, 'grown', { sss: [1, 0.4, 0.35, 0.6], through: 0.4 }], gut: [0.9, 0.2, 1, 0.6, 'grown', { from: 'baklava', cut: false }], gut2: [0.9, 0, 1, 0.5, 'grown', { from: 'comb', cut: false, sss: [1, 0.4, 0.35, 0.6], through: 0.4 }],
  thorn: [0.8, 0.35, 1, 0.5, 'grown', { sss: [0.8, 0.3, 0.4, 0.2], sheen: 0.4 }], lattice: [0.9, 0.7, 1, 0.3, 'steel'], ice: [0.8, 0, 1, 0.4, 'rock', { sss: [0.6, 0.8, 1, 0.6], through: 0.5, moss: 0 }],
  screen: [1, 0.2, 1, 0.2, 'metal', { wear: 0.4, cut: false }], windows: [1, 0.2, 1, 0.6, 'dressed', { wear: 0.2 }],
  // untextured, given a fine grain
  plain: [0.85, 0, 0.5, 0.4, 'matte'], gloss: [0.38, 0.05, 0.25, 0.2, 'enamel'], steel: [0.42, 1, 0.4, 0.3, 'steel'],
  glass: [0.1, 0.8, 0.1, 0, 'glass'], mirror: [0.05, 1, 0.05, 0, 'glass', { imp: 0.5 }],
  wax: [0.5, 0, 0.3, 0, 'matte', { wear: 0, sss: [1, 0.6, 0.35, 0.8], through: 0.8 }],
  flesh: [0.6, 0, 0.6, 0.2, 'matte', { wear: 0, bevel: 0, sss: [1, 0.6, 0.5, 0.6], through: 0.4, sheen: 0.3 }],
};
const DOUBLE = new Set(['linen', 'velvet', 'cloth2']);
export const GRAIN = new Set(['plain', 'gloss', 'steel', 'glass', 'mirror', 'wax', 'flesh']);
const PATTERN = new Set(['screen', 'windows', 'cloth2', 'gut', 'gut2']);

export const hasFinish = n => n in ALBEDO || GRAIN.has(n) || PATTERN.has(n);

export function finish(name) {
  const [rough, metal, bump, age, kind, x = {}] = SURF[name] || (hasFinish(name) ? [1, 0, 1, 1, 'earth'] : SURF.plain);
  const K = { sss: [0, 0, 0, 0], through: 0, sheen: 0, moss: { stone: 1, rock: 1, bark: 1, earth: 0.6, timber: 0.5 }[kind] || 0, ...KIND[kind], ...x };
  const src = K.from || name, [depth, mean] = RELIEF[src] || [0, 0.5];
  const grain = GRAIN.has(name) || !hasFinish(name);
  return { ...K, name, src, rough, metal, bump, age, kind, depth, mean, grain, double: DOUBLE.has(name), cut: K.cut ?? (depth >= 0.008 && kind !== 'cloth') };
}

// Relief quality for each tier: march steps, shadow steps, fade-in size in pixels, outlines cut, shallowest relief loaded.
export const RELIEF_TIERS = [
  { steps: 0, shadow: 0, fadePx: 99, cut: 0, min: 1 },
  { steps: 8, shadow: 0, fadePx: 5, cut: 1, min: 0.016 },
  { steps: 14, shadow: 5, fadePx: 3, cut: 1, min: 0.008 },
  { steps: 28, shadow: 10, fadePx: 1.5, cut: 1, min: 0 },
  { steps: 44, shadow: 14, fadePx: 1, cut: 1, min: 0 },
];
// The frame-rate governor trims relief as it trims resolution.
export function reliefBudget(tier, dyn = 1) {
  const t = RELIEF_TIERS[tier] || RELIEF_TIERS[0];
  if (!t.steps) return [0, 0, 99, 0];
  const k = Math.min(1, Math.max(0, (dyn - 0.6) / 0.4));
  if (dyn <= 0.61) return [0, 0, 99, 0];
  return [Math.round(t.steps * (0.5 + 0.5 * k)), k > 0.5 ? t.shadow : 0, t.fadePx * (2 - k), t.cut];
}
