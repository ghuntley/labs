// Lookup over the generated decal and prop manifests. Pure.
import { PAGES, DECALS } from './decalmanifest.js';
import { PROPS } from './kitmanifest.js';
import { KIT, CELLS } from './kitcells.js';

export { PAGES, DECALS, PROPS, KIT, CELLS };

// Strength and tone of automatically placed marks, by group or id: [opacity, tint, repeat gap in metres].
const TONE = {
  stain: [0.65], grime: [0.6], spill: [0.7], leak: [0.7], drip: [0.65], damp: [0.75], edge: [0.8], scuff: [0.5], mould: [0.65], soot: [0.7], salt: [0.6, '#c8c4b8'],
  crack: [0.9], impact: [0.9, null, 8], moss: [0.75, '#d8d8c8'], rust: [0.7], corrode: [0.8], oil: [0.8], tyre: [0.7], gum: [0.85],
  peel: [0.95, '#d8d4cc', 3], exposed: [1, '#c8c0b8', 8], spall: [0.95, '#d0ccc4', 3],
  scraps: [0.85, '#9a968e', 5], grit: [0.8, '#c8c8c8'], leaves: [0.95, '#d8d0c8'],
  tag: [0.75, '#c8c8c8', 10], tag3: [0.6, '#b0b0b0', 12], scrawl: [0.7, '#c0c0c0', 30], graffiti: [0.85, '#c0c0c0', 20], stencil: [0.8, null, 20], buff: [0.6, null, 12],
  poster: [1, '#d0ccc4', 8], bills: [1, '#d0ccc4', 12], torn: [0.85, '#a8a49c', 6], flyer: [1, '#d4d0c8', 4], notice: [1, '#d4d0c8', 8], memo: [1, '#dcdcd8', 5],
  stencil_ind: [0.8, '#c8c8c8', 12], stencil_ship: [0.75, '#c0c0c0', 8], sign: [1, '#c8c8c8', 10], plate: [1, '#c8c8c8', 5],
  manhole: [1, null, 10], cover: [1, null, 8], drain: [1, null, 6], grate: [1, null, 5], vent: [1, null, 4], hatch: [1, null, 5], access: [1, null, 5],
  pothole: [1, null, 6], spraymark: [0.7, null, 15], roadbox: [0.85, null, 15], hazard: [0.85, null, 6], tape_line: [0.8],
};
export const DECAL_GROUPS = {};
for (const [id, d] of Object.entries(DECALS)) {
  d.id = id; (DECAL_GROUPS[d.group] ||= []).push(id);
  const t = TONE[id] || TONE[d.group];
  if (t) { d.auto = t[0]; if (t[1]) d.tone = t[1]; if (t[2]) d.gap = t[2]; }
}

// Per-prop adjustments for automatic placement.
//   shade  multiplies its colours      not  wall or floor kinds it is never put against or on
//   real   needs a full-height wall behind it
const PROP_RULES = {
  radiator: { shade: [0.72, 0.7, 0.66], real: 1, not: 'tile glass metal' },
  picture: { not: 'tile metal concrete brick painted', shade: [0.85, 0.85, 0.85] }, frame_lean: { not: 'tile', real: 1, shade: [0.85, 0.85, 0.85] },
  shelf: { not: 'tile metal' }, corkboard: { not: 'tile metal' }, whiteboard: { not: 'tile metal', shade: [0.85, 0.85, 0.85] }, coat_hooks: { not: 'tile metal' },
  wall_clock: { not: 'tile' }, socket: { not: 'tile metal brick', shade: [0.85, 0.85, 0.82] },
  suitcase: { not: 'tile' }, folding_chair: { not: 'tile', real: 1 }, filing_cabinet: { real: 1 }, umbrella_stand: { not: 'tile' },
  mattress: { real: 1 }, ladder: { real: 1 }, broom: { real: 1 }, pallet_lean: { real: 1 }, planks_lean: { real: 1 }, cardboard_lean: { real: 1 },
  plaster_debris: { shade: [0.7, 0.68, 0.64] }, ceiling_tile: { shade: [0.75, 0.75, 0.72] },
  ac_wall: { shade: [0.8, 0.8, 0.78] }, ac_unit: { shade: [0.82, 0.82, 0.8] }, ibc_tank: { shade: [0.8, 0.8, 0.78] },
  archive_box: { shade: [0.85, 0.85, 0.85] }, archive_stack: { shade: [0.85, 0.85, 0.85] },
  toolbox: { shade: [0.8, 0.75, 0.75] }, jerrycan: { shade: [0.8, 0.8, 0.8] }, wet_floor: { shade: [0.8, 0.8, 0.8] },
  sheet: { shade: [0.85, 0.85, 0.82] }, sheets: { shade: [0.85, 0.85, 0.82] }, paper_ball: { shade: [0.85, 0.85, 0.82] },
};
export const PROP_TAGS = {};
for (const [id, p] of Object.entries(PROPS)) {
  p.id = id; p.tagList = (p.tags || '').split(' ').filter(Boolean);
  const rule = PROP_RULES[id]; if (rule) { p.shade = rule.shade; p.real = !!rule.real; p.not = rule.not ? rule.not.split(' ') : null; }
  p.size = [p.b[3] - p.b[0], p.b[4] - p.b[1], p.b[5] - p.b[2]];
  for (const t of p.tagList) (PROP_TAGS[t] ||= []).push(id);
  if (p.group) (PROP_TAGS[p.group] ||= []).push(id);
}

const DECAL_ALIAS = {
  cracks: 'crack', stains: 'stain', dirt: 'grime', leaks: 'leak', leak_run: 'leak', peeling: 'peel', paint: 'peel', peeling_paint: 'peel',
  scuffs: 'scuff', tyre_marks: 'tyre', tire: 'tyre', tires: 'tyre', skid: 'tyre', manholes: 'manhole', drains: 'drain', vents: 'vent',
  grates: 'grate', road: 'line', marking: 'line', markings: 'line', road_marking: 'line', poster_single: 'poster',
  graf: 'graffiti', tags: 'tag', rust_run: 'rust', rust_runs: 'rust', corrosion: 'corrode', burn: 'soot', scorch: 'soot',
  seams: 'seam', hatches: 'hatch', panels: 'panel', signs: 'sign', mold: 'mould', water: 'puddle', wet: 'puddle', shadow: 'contact',
  trash: 'litter', damage: 'spall', hole: 'impact', zebra: 'crosswalk', poster_wall: 'posters',
};
const PROP_ALIAS = {
  can: 'can1', cans: 'can1_down', trash: 'trash_bag', garbage: 'trash_bag', bag: 'trash_bag', bin: 'trash_can', trashcan: 'trash_can',
  box: 'box_m', boxes: 'box_stack', cardboard: 'box_m', barrel: 'drum', barrels: 'drum', tire: 'tyre', tires: 'tyres',
  rubble: 'rubble_m', debris: 'rubble_s', paper: 'sheet', papers: 'sheets', news: 'newspaper', plant: 'plant_small', tree: 'plant_tall',
  lamp: 'table_lamp', chair: 'folding_chair', tv: 'tv_old', computer: 'monitor', pc: 'pc_tower', phone: 'desk_phone',
  ac: 'ac_unit', aircon: 'ac_unit', air_conditioner: 'ac_unit', vent: 'wall_vent', vents: 'roof_vent', junction: 'junction_box',
  conduit: 'conduit_run', cables: 'cable_bundle', cable: 'cable_coil', pipes: 'wall_pipes', pipe: 'pipe_valve', greeble: 'greeble1',
  greebles: 'greeble1', case: 'cargo_case', cases: 'cargo_cases', clock: 'wall_clock', frame: 'picture',
  painting: 'picture', luggage: 'suitcase', leaf: 'leaves', book: 'books', dishes: 'plates', cylinder: 'gas_cylinder', generator: 'power_unit',
  spool: 'cable_spool', hatch: 'ship_hatch', camera: 'cctv', outlet: 'socket', basket: 'wastebasket', cabinet: 'filing_cabinet',
};

const clean = s => String(s ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');

// All decal ids a name stands for: an exact id, a group, an alias or a prefix such as 'poster*'.
export function decalIds(name) {
  if (Array.isArray(name)) return name.flatMap(decalIds);
  const k = clean(name);
  if (DECALS[k]) return [k];
  if (DECAL_GROUPS[k]) return DECAL_GROUPS[k];
  const a = DECAL_ALIAS[k]; if (a) return DECALS[a] ? [a] : DECAL_GROUPS[a] || [];
  if (k.endsWith('*')) { const p = k.slice(0, -1); return Object.keys(DECALS).filter(i => i.startsWith(p)); }
  return [];
}
export function propIds(name) {
  if (Array.isArray(name)) return name.flatMap(propIds);
  const k = clean(name);
  if (PROPS[k]) return [k];
  if (k[0] === '#') return PROP_TAGS[k.slice(1)] || [];
  if (PROP_ALIAS[k]) return [PROP_ALIAS[k]];
  if (PROP_TAGS[k]) return PROP_TAGS[k];
  if (k.endsWith('*')) { const p = k.slice(0, -1); return Object.keys(PROPS).filter(i => i.startsWith(p)); }
  return [];
}
export function pickDecal(name, r) { const l = decalIds(name); return l.length ? DECALS[l[r ? Math.floor(r() * l.length) : 0]] : null; }
export function pickProp(name, r) { const l = propIds(name); return l.length ? PROPS[l[r ? Math.floor(r() * l.length) : 0]] : null; }

// 'can1_down*3 cup newspaper' or ['a', 'b'] or {a: 2} -> [{name, w}]
export function parseMix(mix) {
  if (!mix) return [];
  if (typeof mix === 'string') return mix.split(/[\s,]+/).filter(Boolean).map(t => { const m = /^(.+?)[*x:](\d*\.?\d+)$/.exec(t); return m && !t.endsWith('*') ? { name: m[1], w: +m[2] } : { name: t, w: 1 }; });
  if (Array.isArray(mix)) return mix.map(e => (typeof e === 'string' ? parseMix(e)[0] : Array.isArray(e) ? { name: e[0], w: e[1] ?? 1 } : { w: 1, ...e })).filter(Boolean);
  return Object.entries(mix).map(([name, w]) => (typeof w === 'number' ? { name, w } : { name, w: 1, ...w }));
}

// Surface cells of the kit atlas, with defaults for geometry made at runtime.
export const SURF_DEF = {
  plain: [0.5, 0, 0.2], paint: [0.5, 0, 0.8], steel: [0.5, 1, 0.5], brushed: [0.35, 1, 0.2], rust: [0.85, 0, 0.2], galv: [0.45, 1, 0.3],
  card: [0.9, 0, 0.3], wood: [0.85, 0, 0.4], ply: [0.75, 0, 0.3], veneer: [0.45, 0, 0.3], concrete: [0.9, 0, 0.3], plaster: [0.9, 0, 0.2],
  fabric: [0.95, 0, 0], leather: [0.5, 0, 0.3], film: [0.35, 0, 0], paper: [0.85, 0, 0], clay: [0.9, 0, 0.3], rubber: [0.8, 0, 0.1],
  ribs: [0.5, 0, 0.3], mesh: [0.5, 1, 0.2], tread: [0.5, 1, 0.4], worn: [0.6, 0, 0.6], leafy: [0.7, 0, 0], dirt: [0.95, 0, 0],
};
const SURF_ALIAS = { metal: 'steel', metal_dark: 'steel', metal_brushed: 'brushed', metal_rust: 'rust', metal_painted: 'paint', chrome: 'brushed', plastic: 'plain', cardboard: 'card', corrugated: 'ribs', metal_grate: 'mesh', metal_diamond: 'tread', foliage: 'leafy', cloth: 'fabric', cable: 'rubber' };
export function surfCell(name) {
  let k = SURF_ALIAS[name] || name;
  if (!SURF_DEF[k]) k = Object.keys(SURF_DEF).find(s => CELLS[s][2] === name) || (/wood/.test(name) ? 'wood' : /concrete|stone/.test(name) ? 'concrete' : /metal/.test(name) ? 'steel' : /fabric/.test(name) ? 'fabric' : 'plain');
  const [rough, metal, wear] = SURF_DEF[k];
  return { name: k, cell: CELLS[k][0], size: CELLS[k][1], lib: CELLS[k][2], rough, metal, wear };
}
