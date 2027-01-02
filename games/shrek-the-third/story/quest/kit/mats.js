// Surfaces known to the quest modelling kit. Pure data.
// Each entry names a material of the shared library (gfx). [mean sRGB, kind, carves outlines, metres per tile]
const LIB = {
  cobble: ['#ad9d84', 'stone', 1, 2.6], flagstone: ['#a69782', 'stone', 1, 3], castle_stone: ['#bdad93', 'stone', 1, 1.8], castle_stone_mossy: ['#86836b', 'stone', 1, 3],
  stone_rough: ['#918472', 'stone', 1, 2.6], marble: ['#e7ddcc', 'polish', 0, 2], marble_check: ['#bdaa8f', 'polish', 0, 2.4], brick: ['#9c5643', 'stone', 1, 2.4],
  plaster: ['#e8dcc4', 'paint', 0, 3], stucco: ['#e2c9a0', 'paint', 0, 2.5], plaster_cracked: ['#c7b597', 'stone', 1, 3], timber: ['#714c2f', 'wood', 1, 1.2],
  planks: ['#8d603b', 'wood', 1, 2], planks_worn: ['#7d6753', 'wood', 1, 2], deck: ['#8d6545', 'wood', 0, 2.4], parquet: ['#a9713c', 'wood', 0, 2.6],
  wood_carved: ['#55341f', 'wood', 1, 1.2], wood_painted: ['#d9d3c7', 'paint', 0, 2], bark: ['#6c5442', 'wood', 1, 1.6], thatch: ['#b48e52', 'ground', 1, 2],
  roof_tile: ['#b95d3e', 'stone', 1, 3], roof_slate: ['#5e647e', 'stone', 1, 3], shingles: ['#7f6047', 'wood', 1, 3], grass: ['#60812f', 'ground', 0, 2.5],
  meadow: ['#7a9045', 'ground', 0, 3], dirt: ['#8b6b49', 'ground', 0, 3], mud: ['#5e432a', 'ground', 0, 2.5], forest_floor: ['#816141', 'ground', 0, 2.5],
  sand: ['#d2b088', 'ground', 0, 3], sand_wet: ['#9c7e5d', 'ground', 0, 3], gravel: ['#a4947d', 'ground', 0, 2.5], rock: ['#8e7e6e', 'stone', 1, 3.5],
  cliff: ['#a4856c', 'stone', 1, 6], moss: ['#5d7d2c', 'ground', 1, 1.5], leaves: ['#476520', 'foliage', 1, 1.5], hay: ['#98783c', 'ground', 1, 1.2],
  iron: ['#5a5a5e', 'metal', 0, 1], steel: ['#b4b8bc', 'metal', 0, 1], gold: ['#f2c46a', 'metal', 0, 1], brass: ['#c8a050', 'metal', 0, 1],
  copper: ['#c87850', 'metal', 0, 1], chainmail: ['#b5b7ba', 'metal', 0, 0.3], linen: ['#d8ccb4', 'cloth', 0, 0.5], velvet: ['#7c2430', 'cloth', 0, 0.6],
  brocade: ['#904e30', 'cloth', 0, 0.6], carpet_royal: ['#824f3d', 'cloth', 0, 1.6], tapestry: ['#6f5e4f', 'cloth', 0, 2.5], canvas: ['#b9a181', 'cloth', 0, 0.6],
  sail: ['#d1c6ac', 'cloth', 0, 4], rope: ['#bd9e6b', 'cloth', 0, 0.25], leather: ['#6b4129', 'wood', 0, 0.6], wicker: ['#b58752', 'wood', 0, 0.5],
  parchment: ['#dac396', 'soft', 0, 1], wallpaper: ['#586392', 'paint', 0, 1.2], gingerbread: ['#a55c25', 'soft', 0, 0.5], icing: ['#f4ede4', 'soft', 0, 0.5],
  wax: ['#e9dab9', 'soft', 0, 0.3], ceramic: ['#ede7dc', 'polish', 0, 0.5], glass: ['#cadeda', 'glass', 0, 1], stained_glass: ['#ae7762', 'glass', 0, 2],
  mirror: ['#e5e9eb', 'glass', 0, 1], water: ['#246b7c', 'glass', 0, 4], emissive: ['#f3f3f3', 'soft', 0, 1], wood_fine: ['#7d4c2f', 'wood', 0, 1.2],
  wood_light: ['#ba8b5b', 'wood', 0, 1.2], wood_panel: ['#6d4731', 'wood', 1, 2.4], bark_birch: ['#c8c3b9', 'wood', 0, 1.2], autumn_leaves: ['#9d5c2b', 'ground', 0, 2.5],
  stone_trim: ['#d1c4aa', 'stone', 1, 2], terracotta: ['#a3593a', 'stone', 0, 2.4], gingham: ['#f9a1a1', 'cloth', 0, 0.5], books: ['#533e37', 'wood', 1, 1],
  window: ['#d3bb8b', 'glass', 0, 1], ash: ['#51463f', 'ground', 0, 3], snow: ['#e8ecf2', 'ground', 0, 3],
};
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
// Grain direction of the library texture: 'u' runs along U, 'v' along V.
const GRAIN = { timber: 'v', wood_fine: 'u', wood_light: 'u', rope: 'v' };
export const MATS = {}, IDS = Object.keys(LIB);
IDS.forEach((id, i) => {
  const [mean, kind, carve, tile] = LIB[id];
  const hard = kind === 'stone' || kind === 'wood' || kind === 'metal' || kind === 'paint' || kind === 'polish';
  MATS[id] = { id, i, mean: hex(mean), kind, carve: !!carve, tile, grain: GRAIN[id], bev: !hard ? 0.012 : kind === 'metal' ? 0.012 : kind === 'stone' ? 0.04 : 0.02, vary: kind === 'wood' ? 0.07 : kind === 'stone' ? 0.04 : 0, flags: 0, glow: 0, layer: kind === 'cloth' ? 'two' : 'solid' };
});
const A = (name, id, o = {}) => { MATS[name] = { ...MATS[id], ...o, col: o.col ? hex(o.col) : undefined }; };
// Friendly names and presets.
A('stone', 'castle_stone', { scale: 1.3 }); A('rubble', 'stone_rough'); A('mossy', 'castle_stone_mossy'); A('trim', 'stone_trim', { vary: 0.05 }); A('flag', 'flagstone');
A('wood', 'timber'); A('fine', 'wood_fine'); A('light', 'wood_light'); A('plank', 'planks'); A('worn', 'planks_worn'); A('panel', 'wood_panel'); A('carved', 'wood_carved');
A('paint', 'wood_painted', { col: '#b8402e', vary: 0.03 }); A('slate', 'roof_slate'); A('tile', 'roof_tile'); A('shingle', 'shingles');
A('cloth', 'linen'); A('cloth1', 'linen', { layer: 'solid' }); A('silk', 'velvet', { col: '#e8d8f0' }); A('paper', 'parchment', { layer: 'two' });
A('plain', 'plaster', { col: '#c8c0b0', bev: 0.015, scale: 0.5 }); A('gloss', 'ceramic', { col: '#c8c0b0', bev: 0.012 }); A('soft', 'icing', { col: '#e0d0c0' });
A('matte', 'plaster', { col: '#808080', flags: 4, bev: 0.01 }); A('dark', 'plaster', { col: '#0c0906', flags: 4, bev: 0 });
A('leaf', 'leaves'); A('litter', 'autumn_leaves'); A('birch', 'bark_birch'); A('clay', 'terracotta', { scale: 0.3 }); A('carpet', 'carpet_royal');
A('glow', 'emissive', { col: '#ffc070', bev: 0, layer: 'glow' });
A('lamp', 'plaster', { col: '#ffb860', glow: 3, flags: 16, bev: 0, layer: 'glow' });
A('ember', 'plaster', { col: '#ff7020', glow: 2.5, bev: 0, layer: 'glow' });
A('pane', 'window', { bev: 0 }); A('stained', 'stained_glass', { bev: 0 });
A('clear', 'glass', { layer: 'glass', bev: 0 });
A('black', 'iron', { col: '#2a2a2e' });
A('sailcloth', 'sail', { layer: 'two' });
export const matOf = n => MATS[n];
