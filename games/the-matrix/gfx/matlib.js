// Material definitions. Pure data, importable in node.
// tex: texture set in assets/gfx/tex. color: default mean albedo (sRGB). rough/metal: overrides.
// surf: SURFACES class. macro: large-scale variation. anti: stochastic anti-tiling (0 none, 1 offset, 2 offset+rotate).
// grime, wear, wet: defaults 0..1. porous: how much wetness darkens. refl: planar reflection candidate.
// kind: special shading path.

const D = (tex, surf, o = {}) => ({ tex, surf, macro: 0.5, anti: 0, grime: 0.15, wear: 0, wet: 0, porous: 1, ...o });
const SOFT = { macro: 0.15, grime: 0, porous: 0.8 };
const METAL = { macro: 0.25, grime: 0.1, porous: 0.1, wear: 0.3 };

export const MATLIB = {
  concrete: D('concrete', 'concrete', { macro: 0.7, anti: 1, grime: 0.3, wear: 0.2 }),
  concrete_dark: D('concrete_dark', 'concrete', { macro: 0.7, anti: 2, grime: 0.3, wear: 0.2 }),
  concrete_rough: D('concrete_rough', 'concrete', { macro: 0.7, anti: 2, grime: 0.35, wear: 0.2 }),
  asphalt: D('asphalt', 'concrete', { macro: 0.8, anti: 2, grime: 0.2 }),
  asphalt_wet: D('asphalt', 'concrete', { macro: 0.8, anti: 2, grime: 0.1, wet: 1, refl: 1 }),
  pavement: D('pavement', 'concrete', { macro: 0.7, grime: 0.3 }),
  brick: D('brick', 'brick', { macro: 0.6, grime: 0.3 }),
  brick_dark: D('brick_dark', 'brick', { macro: 0.6, grime: 0.3 }),
  brick_painted: D('brick_painted', 'brick', { macro: 0.5, grime: 0.25, wear: 0.3, wearColor: '#6e4a3c' }),
  plaster: D('plaster', 'plaster', { macro: 0.35, anti: 2, grime: 0.15, wear: 0.15 }),
  plaster_peeling: D('plaster_peeling', 'plaster', { macro: 0.6, anti: 1, grime: 0.35 }),
  plaster_dirty: D('plaster_dirty', 'plaster', { macro: 0.6, anti: 1, grime: 0.35 }),
  wallpaper: D('wallpaper', 'paper', { macro: 0.2, grime: 0.1 }),
  wallpaper_old: D('wallpaper_old', 'paper', { macro: 0.5, grime: 0.3 }),
  ceiling_tile: D('ceiling_tile', 'plaster', { macro: 0.2, grime: 0.05 }),
  carpet: D('carpet', 'carpet', { macro: 0.3, anti: 2, grime: 0.1, sheen: 0.3 }),
  carpet_dirty: D('carpet_dirty', 'carpet', { macro: 0.5, anti: 2, grime: 0.25, sheen: 0.2 }),
  wood_floor: D('wood_floor', 'wood', { macro: 0.35, grime: 0.1, porous: 0.5, refl: 0.6 }),
  wood_dark: D('wood_dark', 'wood', { macro: 0.2, grime: 0.05, porous: 0.4, wear: 0.2 }),
  wood_light: D('wood_light', 'wood', { macro: 0.2, grime: 0.05, porous: 0.5, wear: 0.15 }),
  wood_worn: D('wood_worn', 'wood', { macro: 0.5, grime: 0.25, wear: 0.2 }),
  tatami: D('tatami', 'fabric', { macro: 0.2, grime: 0.03 }),
  paper_screen: D('paper_screen', 'paper', { macro: 0.1, grime: 0, glow: 0.35, double: true }),
  marble: D('marble', 'stone', { macro: 0.15, grime: 0.03, porous: 0.2, refl: 1 }),
  marble_dark: D('marble_dark', 'stone', { macro: 0.15, grime: 0.03, porous: 0.2, refl: 1 }),
  granite: D('granite', 'stone', { macro: 0.2, grime: 0.05, porous: 0.3, refl: 1 }),
  stone_tile: D('stone_tile', 'stone', { macro: 0.4, grime: 0.2, porous: 0.7 }),
  tile_white: D('tile_white', 'tile', { macro: 0.15, grime: 0.1, porous: 0.15 }),
  tile_green: D('tile_green', 'tile', { macro: 0.25, grime: 0.15, porous: 0.15 }),
  tile_dirty: D('tile_dirty', 'tile', { macro: 0.4, grime: 0.3, porous: 0.3 }),
  terrazzo: D('terrazzo', 'stone', { macro: 0.2, anti: 2, grime: 0.08, porous: 0.3, refl: 0.8 }),
  linoleum: D('linoleum', 'tile', { macro: 0.25, grime: 0.12, porous: 0.2 }),
  metal_brushed: D('metal_brushed', 'metal', { ...METAL, grime: 0.05, wear: 0 }),
  metal_dark: D('metal_dark', 'metal', { ...METAL, macro: 0.4, grime: 0.2 }),
  metal_rust: D('metal_rust', 'metal', { macro: 0.5, anti: 1, grime: 0.2, porous: 0.7 }),
  metal_painted: D('metal_painted', 'metal', { macro: 0.3, anti: 1, grime: 0.15, porous: 0.15, wear: 0.5, wearColor: '#8a8c8e', wearMetal: 1 }),
  metal_grate: D('metal_grate', 'metal', { ...METAL, cutout: true, double: true }),
  metal_diamond: D('metal_diamond', 'metal', { ...METAL, grime: 0.2 }),
  chrome: D('polished', 'metal', { color: '#e8eaec', rough: 0.06, rvar: 0.08, macro: 0, grime: 0, porous: 0, bump: 0.3 }),
  brass: D('polished', 'metal', { color: '#d6b46a', rough: 0.28, rvar: 0.3, macro: 0.2, grime: 0.05, porous: 0 }),
  copper: D('polished', 'metal', { color: '#d08a68', rough: 0.3, rvar: 0.3, macro: 0.2, grime: 0.05, porous: 0 }),
  corrugated: D('corrugated', 'metal', { ...METAL, macro: 0.5, grime: 0.25 }),
  roof_tar: D('roof_tar', 'concrete', { macro: 0.7, grime: 0.2, porous: 0.6 }),
  roof_gravel: D('roof_gravel', 'dirt', { macro: 0.7, anti: 2, grime: 0.15 }),
  leather_red: D('leather', 'fabric', { ...SOFT, color: '#5e1414', rough: 0.4, porous: 0.2, wear: 0.15 }),
  leather_black: D('leather', 'fabric', { ...SOFT, color: '#1c1b1b', rough: 0.36, porous: 0.2, wear: 0.1 }),
  fabric: D('fabric', 'fabric', { ...SOFT, color: '#8a8478', sheen: 0.5 }),
  fabric_dark: D('fabric', 'fabric', { ...SOFT, color: '#2a2b2c', sheen: 0.5 }),
  fabric_office: D('fabric_office', 'fabric', { ...SOFT, color: '#56605f', sheen: 0.3 }),
  curtain: D('curtain', 'fabric', { ...SOFT, color: '#5a3a30', sheen: 0.7, glow: 0.08, double: true }),
  plastic: D('plastic', 'tile', { ...SOFT, color: '#9a9c9c', porous: 0.1 }),
  plastic_beige: D('plastic', 'tile', { ...SOFT, color: '#c4b896', rough: 0.45, porous: 0.1 }),
  rubber: D('rubber', 'fabric', { ...SOFT, porous: 0.2 }),
  cardboard: D('cardboard', 'paper', { ...SOFT, macro: 0.25, grime: 0.1 }),
  glass: D('glass_dirt', 'glass', { kind: 'glass', color: '#c8d8d4', rough: 0.05, opacity: 0.12, dirt: 0.08, macro: 0, grime: 0 }),
  glass_dirty: D('glass_dirt', 'glass', { kind: 'glass', color: '#b8c0b4', rough: 0.12, opacity: 0.3, dirt: 0.8, macro: 0, grime: 0 }),
  mirror: D('polished', 'glass', { kind: 'mirror', color: '#f0f2f2', rough: 0.03, rvar: 0.02, macro: 0, grime: 0, bump: 0, refl: 1 }),
  facade_office: D('concrete', 'concrete', { kind: 'facade', style: 0, color: '#a8a69c', macro: 0.5 }),
  facade_glass: D('metal_brushed', 'glass', { kind: 'facade', style: 1, color: '#5a6668', macro: 0.2 }),
  facade_brick: D('brick', 'brick', { kind: 'facade', style: 2, macro: 0.5 }),
  facade_old: D('stone_tile', 'stone', { kind: 'facade', style: 3, color: '#8c8474', macro: 0.5 }),
  rock: D('rock', 'stone', { macro: 0.8, anti: 2, grime: 0.2 }),
  dirt: D('dirt', 'dirt', { macro: 0.8, anti: 2, grime: 0.1 }),
  scorched: D('scorched', 'dirt', { macro: 0.8, anti: 2, grime: 0.1 }),
  organic: D('organic', 'metal', { macro: 0.5, anti: 1, grime: 0, porous: 0.3, wet: 0.3 }),
  flesh_pod: D('flesh_pod', 'flesh', { macro: 0.3, anti: 2, grime: 0, porous: 0, glow: 0.12, sss: 0.6 }),
  foliage: D('foliage', 'dirt', { macro: 0.7, anti: 2, grime: 0, sss: 0.4, porous: 0.6 }),
  emissive: D(null, 'glass', { kind: 'emissive', color: '#ffffff', emitK: 4, macro: 0, grime: 0 }),
  screen: D('screen', 'glass', { kind: 'screen', color: '#7dffb0', emitK: 2.5, rough: 0.15, macro: 0, grime: 0 }),

  // Documented extras.
  tile_check: D('tile_check', 'tile', { macro: 0.25, grime: 0.15, porous: 0.2 }),
  granite_dark: D('granite', 'stone', { color: '#3a403e', rough: 0.14, macro: 0.2, grime: 0.03, porous: 0.2, refl: 1 }),
  water: D('water', 'water', { kind: 'water', color: '#0c1416', rough: 0.04, macro: 0, grime: 0, refl: 1 }),
  puddle: D('water', 'water', { kind: 'water', color: '#0c1012', rough: 0.03, macro: 0, grime: 0, refl: 1, bump: 0.15 }),
  gold: D('polished', 'metal', { color: '#e8c070', rough: 0.22, rvar: 0.2, macro: 0, grime: 0, porous: 0 }),
  paint: D('plaster', 'plaster', { color: '#b0b0aa', rough: 0.5, macro: 0.15, anti: 2, grime: 0.08, bump: 0.4, porous: 0.2 }),
  void_floor: D(null, 'tile', { kind: 'void', color: '#ffffff', macro: 0, grime: 0 }),
  window: D('glass_dirt', 'glass', { kind: 'facade', style: 4, color: '#404444', macro: 0 }),
};

// SURFACES classes and loose names map onto library ids.
export const ALIASES = {
  stone: 'stone_tile', wood: 'wood_floor', metal: 'metal_dark', tile: 'tile_white', flesh: 'flesh_pod', paper: 'paper_screen',
  white: 'void_floor', steel: 'metal_brushed', rust: 'metal_rust', grass: 'foliage', ground: 'dirt', road: 'asphalt', wall: 'plaster',
  ceiling: 'ceiling_tile', leather: 'leather_black', cloth: 'fabric', default: 'concrete',
};

export function resolveMaterial(id) {
  let k = String(id ?? 'concrete');
  if (MATLIB[k]) return k;
  if (k.startsWith('floor_')) k = k.slice(6);
  if (k.startsWith('lib_')) k = k.slice(4).split(/__|\./)[0];
  if (MATLIB[k]) return k;
  if (ALIASES[k]) return ALIASES[k];
  return null;
}
