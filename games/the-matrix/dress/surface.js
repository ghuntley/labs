// What kind of surface a material is, judged from its library id, its name and its settings. Pure.
import { F } from './soup.js';

// kind: concrete asphalt paving brick plaster paper wood tile stone polished metal painted grate
//       carpet cloth plastic ground roof facade glass glow mark none generic
const LIB = {
  concrete: 'concrete', concrete_dark: 'concrete', concrete_rough: 'concrete', asphalt: 'asphalt', asphalt_wet: 'asphalt', pavement: 'paving',
  brick: 'brick', brick_dark: 'brick', brick_painted: 'brick', plaster: 'plaster', plaster_peeling: 'plaster', plaster_dirty: 'plaster', paint: 'plaster',
  wallpaper: 'paper', wallpaper_old: 'paper', ceiling_tile: 'ceiling', carpet: 'carpet', carpet_dirty: 'carpet',
  wood_floor: 'wood', wood_dark: 'wood', wood_light: 'wood', wood_worn: 'wood', tatami: 'carpet', paper_screen: 'cloth',
  marble: 'polished', marble_dark: 'polished', granite: 'polished', granite_dark: 'polished', terrazzo: 'polished', stone_tile: 'stone',
  tile_white: 'tile', tile_green: 'tile', tile_dirty: 'tile', tile_check: 'tile', linoleum: 'lino',
  metal_brushed: 'metal', metal_dark: 'metal', metal_rust: 'metal', metal_painted: 'painted', metal_grate: 'grate', metal_diamond: 'metal', corrugated: 'metal',
  chrome: 'trim', brass: 'trim', copper: 'trim', gold: 'trim', roof_tar: 'roof', roof_gravel: 'ground',
  leather_red: 'cloth', leather_black: 'cloth', fabric: 'cloth', fabric_dark: 'cloth', fabric_office: 'cloth', curtain: 'cloth',
  plastic: 'plastic', plastic_beige: 'plastic', rubber: 'plastic', cardboard: 'plastic',
  rock: 'rock', dirt: 'ground', scorched: 'ground', organic: 'none', flesh_pod: 'none', foliage: 'cloth',
};

const NAMES = [
  [/decal|stains|graffiti|poster|signage|atlas|(^|_)(stain|signs?|label|logo|markings?|art\d*|picture|painting|notice|plaque|calendar|drawing)(_|\d|$)/, 'mark'],
  [/^d_/, 'mark'],
  [/glow|neon|emiss|lamp|bulb|screen|^scr_|^fx_|frost|ember|^sky|skyw|void|flame|candle|(^|_)(lcd|led|light|lights|tube|oven|lit)(_|\d|$)/, 'glow'],
  [/glass|window|mirror|water|puddle|(^|_)(win\d*|pane|dimwin)(_|$)/, 'glass'],
  [/facade|(^|_)fac\d|city|skyline|sprawl|backdrop/, 'facade'],
  [/grate|grating|fence|chainlink|lattice|louvre|louver|(^|_)(mesh|grid|net|wire)(_|$)/, 'grate'],
  [/asphalt|tarmac|road|street/, 'asphalt'],
  [/pave|paver|paving|sidewalk|kerb|curb|cobble/, 'paving'],
  [/roof|bitumen|(^|_)tar(_|$)/, 'roof'],
  [/brick/, 'brick'],
  [/cinder|block|conc|cement|slab|floorc|shaft|bunker/, 'concrete'],
  [/plaster|peel|stucco|drywall|render|grime|relief/, 'plaster'],
  [/wallpaper|damask|floral|paper/, 'paper'],
  [/carpet|rug|runner|mat$/, 'carpet'],
  [/wood|plank|board|timber|parquet|lath|veneer|bark|(^|_)(ply|oak)(_|$)/, 'wood'],
  [/marble|granite|terrazzo|polish/, 'polished'],
  [/tile|mosaic|checker|check/, 'tile'],
  [/lino|vinyl/, 'lino'],
  [/stone|rock|cavern|rubble/, 'stone'],
  [/gravel|soil|ground|earth|(^|_)(dirt|mud|sand|ash)(_|$)/, 'ground'],
  [/grass|leaf|leaves|foliage|plant|hedge|ivy/, 'cloth'],
  [/fabric|cloth|fab$|leather|curtain|drape|blanket|pillow|shirt|awning|quilt|brocade|velvet|towel|cushion|sheer|(^|_)(sheet|coat|canvas|rug)(_|$)/, 'cloth'],
  [/chrome|brass|copper|gold|silver|bronze/, 'trim'],
  [/paintmetal|painted|shutter|corrug|^corr$|hull|(^|_)skin/, 'painted'],
  [/metal|steel|iron|rust|alumin|brushed|galv|tread|(^|_)(tin|plate)(_|$)/, 'metal'],
  [/panel|paint/, 'plaster'],
  [/plastic|rubber|cable|enamel|china|ceramic|bakelite|lacquer/, 'plastic'],
];

const BY_SURF = { concrete: 'concrete', brick: 'brick', plaster: 'plaster', stone: 'stone', wood: 'wood', metal: 'metal', tile: 'tile', carpet: 'carpet', fabric: 'cloth', paper: 'paper', dirt: 'ground', glass: 'glass', water: 'glass', flesh: 'none' };
const BY_FINISH = { stone: 'stone', concrete: 'concrete', brick: 'brick', plaster: 'plaster', wood: 'wood', metal: 'metal', painted: 'painted', tile: 'tile', fabric: 'cloth', leather: 'cloth', plastic: 'plastic', glass: 'glass', ground: 'ground', organic: 'cloth' };

// A finish kind is coarse. Where the material's name says something finer within it, use that.
const FINER = { stone: 'polished paving rock facade', concrete: 'paving roof asphalt polished facade', ground: 'asphalt paving roof', plaster: 'paper facade',
  cloth: 'carpet grate', plastic: 'lino', metal: 'grate trim', painted: 'grate', brick: 'facade', tile: 'polished', glass: 'facade', wood: 'facade' };
function refine(coarse, named) {
  if (!coarse) return named;
  return named && FINER[coarse]?.split(' ').includes(named) ? named : coarse;
}

// Relief depth in millimetres of library materials, used when the relief module cannot say.
const RELIEF = { concrete: 4, concrete_dark: 5, concrete_rough: 8, asphalt: 7, asphalt_wet: 7, pavement: 12, brick: 16, brick_dark: 20, brick_painted: 14, plaster: 3, plaster_peeling: 10, plaster_dirty: 4, wallpaper_old: 4, ceiling_tile: 10, carpet: 4, carpet_dirty: 4, wood_floor: 5, wood_worn: 10, tatami: 8, stone_tile: 10, tile_white: 5, tile_green: 5, tile_dirty: 5, tile_check: 4, metal_dark: 6, metal_rust: 5, metal_grate: 12, metal_diamond: 3, corrugated: 18, roof_tar: 12, roof_gravel: 20, curtain: 25, rock: 45, dirt: 25, scorched: 20, organic: 30, flesh_pod: 10, foliage: 25 };

let reliefLib = null;
let reliefMin = 0;
// Shallowest library relief drawn per tier.
const RELIEF_MIN = [1, 0.008, 0.004, 0.002, 0.0015];
export function useRelief(mod, detail = 4) { reliefLib = mod && typeof mod.libPom === 'function' ? mod : null; reliefMin = RELIEF_MIN[detail] ?? 0; }

const parse = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return /^(off|no|none)$/i.test(v) ? false : /^(on|yes)$/i.test(v) ? true : undefined; } };

// Depth in metres of the parallax relief on a material.
export function reliefDepth(m) {
  const u = m.userData || {}, c = u.mx;
  if (c) {
    if (c.kind && c.kind !== 'std') return 0;
    const saved = c.relief || {}, raw = parse(u.pom !== undefined ? u.pom : saved.pom);
    if (reliefLib) { try { const p = reliefLib.libPom(c.id, raw, saved.scale ?? 1); return p && (p.asked || p.depth >= reliefMin) ? p.depth || 0 : 0; } catch { /* fall back */ } }
    if (raw === false || raw === 0 || raw === null) return 0;
    const base = (RELIEF[c.id] || 0) / 1000;
    if (typeof raw === 'number') return Math.min(0.5, raw);
    if (raw && typeof raw === 'object') return Math.min(0.5, +raw.depth || base || 0.02);
    return raw === true ? base || 0.02 : base;
  }
  const raw = parse(u.pom);
  if (!raw || !m.normalMap) return 0;
  if (typeof raw === 'number') return Math.min(0.5, Math.max(0, raw));
  return Math.min(0.5, Math.max(0, +(raw.depth ?? 0.02) || 0));
}

export function kindByName(name) {
  const n = String(name || '').toLowerCase().replace(/^(tx_|lib_|mat_|m_)/, '').split(/__|\./)[0];
  if (!n || /^(mesh|material|default|pal|none|noise|standard|basic)/.test(n) && !/metal|glass|glow|chrome|cloth|wood/.test(n)) return null;
  for (const [re, k] of NAMES) if (re.test(n)) return k;
  return null;
}

// m: a three.js material or anything shaped like one. -> {kind, flags, albedo, rough, metal, relief}
export function classify(m, o = {}) {
  const u = m.userData || {}, c = u.mx, name = String(m.name || '');
  const r = { name, kind: 'generic', flags: F.SOLID | F.DECAL, albedo: [0.25, 0.25, 0.25], rough: m.roughness ?? 0.7, metal: m.metalness ?? 0, relief: 0, lib: null };
  if (m.visible === false || m.colorWrite === false) return { ...r, kind: 'none', flags: 0 };
  const side = m.side === 2 ? F.DOUBLE : 0;
  if (m.isShaderMaterial || m.isRawShaderMaterial) return { ...r, kind: 'none', flags: 0 };
  const forced = u.dress && typeof u.dress === 'object' ? u.dress : typeof u.dress === 'string' ? { kind: u.dress } : null;
  if (c) {
    r.lib = c.id; r.albedo = (c.avg || r.albedo).slice(); r.rough = c.rough ?? r.rough; r.metal = c.metal ?? r.metal;
    if (c.kind === 'glass' || c.kind === 'mirror' || c.kind === 'water' || (c.kind === 'facade' && c.style === 4)) r.kind = 'glass';
    else if (c.kind === 'facade') r.kind = 'facade';
    else if (c.kind === 'emissive' || c.kind === 'screen') r.kind = 'glow';
    else if (c.kind === 'void') r.kind = 'none';
    else r.kind = LIB[c.id] || BY_SURF[c.surf] || 'generic';
    if (c.kind === 'water') r.water = true;
  } else {
    const col = m.color || { r: 0.5, g: 0.5, b: 0.5 }, k = m.map ? 0.4 : 1;
    r.albedo = o.albedo || [Math.min(0.9, col.r * k), Math.min(0.9, col.g * k), Math.min(0.9, col.b * k)];
    if (m.metalnessMap) r.metal = Math.min(r.metal, 0.3);
    const fin = parse(u.finish);
    let kind = (u.kind === 'd' ? 'mark' : null) || (u.kind === 'glass' || u.kind === 'glassd' || u.kind === 'mirror' || u.kind === 'water' || u.kind === 'puddle' ? 'glass' : null)
      || (u.kind === 'e' || u.kind === 'void' || u.glow === true ? 'glow' : null)
      || refine(fin && BY_FINISH[fin.kind], kindByName(u.tex || name)) || BY_SURF[u.surface] || null;
    if (u.kind === 'water' || u.kind === 'puddle' || /puddle|water/.test(name)) r.water = true;
    const e = m.emissive, ei = (m.emissiveIntensity ?? 1) * (e ? e.r + e.g + e.b : 0);
    if (m.isMeshBasicMaterial) kind = kind === 'mark' ? 'mark' : 'glow';
    else if (ei > 0.6 && kind !== 'mark' && kind !== 'facade') kind = 'glow';
    if (!kind) kind = r.metal > 0.5 && !m.metalnessMap ? (r.rough < 0.2 ? 'trim' : 'metal') : 'generic';
    // generic palette materials with a very glossy finish read as glass or lacquer
    if (kind === 'generic' && r.rough < 0.25) kind = 'plastic';
    r.kind = kind;
  }
  if (forced?.kind) r.kind = forced.kind;
  const see = m.transparent && (m.depthWrite === false || (m.opacity ?? 1) < 0.7) || m.transmission > 0.3;
  if (see && !forced?.kind) {
    if (m.blending !== undefined && m.blending !== 1 && !c) return { ...r, kind: 'none', flags: 0 }; // additive and friends
    if (r.kind === 'glow' || (m.isMeshBasicMaterial)) return { ...r, kind: 'none', flags: 0 };
    if (r.water || m.polygonOffset || r.kind === 'mark') r.kind = 'mark';
    else r.kind = 'glass';
  }
  if (m.alphaTest > 0 && !see && r.kind !== 'mark' && !forced?.kind) r.kind = r.kind === 'cloth' ? 'cloth' : 'grate';
  switch (r.kind) {
    case 'none': r.flags = 0; break;
    case 'mark': r.flags = F.MARK; break;
    case 'glass': r.flags = r.water ? F.MARK : F.SOLID | F.GLASS | F.NOSTAND; break;
    case 'glow': r.flags = F.SOLID | F.GLOW | F.NOSTAND; break;
    case 'facade': r.flags = F.SOLID | F.NOSTAND; break;
    case 'grate': r.flags = F.SOLID; break;
    case 'cloth': r.flags = F.SOLID | F.SOFT | F.NOSTAND; break;
    case 'trim': case 'plastic': r.flags = F.SOLID; break;
    default: r.flags = F.SOLID | F.DECAL;
  }
  if (r.flags & F.SOLID) r.flags |= side;
  if (u.dress === false || u.noDress) r.flags = (r.flags & F.SOLID) | F.NOSTAND;
  if (forced?.decal === false) r.flags &= ~F.DECAL;
  if (forced?.decal === true) r.flags |= F.DECAL;
  r.relief = reliefDepth(m);
  r.worn = /old|dirty|peel|worn|rust|grime|rough|damage/.test(r.lib || name);
  return r;
}

// Which decal groups suit which surfaces.
const MASONRY = 'concrete brick plaster stone paving';
const SUITS = {
  crack: 'concrete plaster stone paving asphalt tile generic roof paper',
  impact: 'concrete plaster stone brick generic',
  peel: 'plaster paper generic painted', exposed: 'plaster generic', spall: 'concrete plaster stone generic',
  mould: 'plaster paper concrete tile generic ceiling wood',
  salt: 'concrete brick stone', moss: 'concrete brick stone paving asphalt ground roof generic wood',
  rust: 'concrete brick plaster stone metal painted generic paving tile', corrode: 'metal painted',
  scratches: 'metal painted wood', scuff: '*',
  oil: 'concrete asphalt paving metal generic stone roof', tyre: 'concrete asphalt paving',
  gum: 'concrete asphalt paving stone tile lino generic',
  manhole: 'asphalt concrete paving', cover: 'concrete paving asphalt generic', drain: 'concrete asphalt paving tile stone roof generic',
  grate: 'concrete paving metal stone generic asphalt',
  patch: 'asphalt roof', pothole: 'asphalt concrete', line: 'asphalt concrete', crossing: 'asphalt', arrow: 'asphalt concrete', roadtext: 'asphalt', roadbox: 'asphalt concrete', spraymark: 'asphalt concrete paving',
  poster: MASONRY + ' wood generic painted metal tile', bills: MASONRY + ' wood generic painted metal tile', torn: MASONRY + ' wood generic painted metal',
  flyer: '*', notice: '*', memo: '*',
  tag: MASONRY + ' generic painted metal tile wood', graffiti: MASONRY + ' generic painted metal tile wood', stencil: MASONRY + ' generic painted metal wood', buff: 'concrete plaster brick generic painted',
  vent: 'concrete plaster brick generic metal painted wood tile stone', diffuser: 'ceiling plaster concrete generic wood',
  hatch: 'concrete plaster metal painted generic brick wood', access: 'plaster generic ceiling painted concrete wood',
  seam: 'concrete metal painted generic plaster', panel: 'concrete metal painted generic plaster wood',
  stencil_ind: 'concrete metal painted generic brick', stencil_ship: 'metal painted generic concrete', hazard: '*', tape_line: 'concrete metal painted generic asphalt lino',
  sign: '*', plate: '*', tape: '*',
  puddle: 'concrete asphalt paving stone tile roof generic ground metal',
  leaves: '*', litter: '*', dust: '*',
};
const SUIT = Object.fromEntries(Object.entries(SUITS).map(([k, v]) => [k, v === '*' ? null : new Set(v.split(' '))]));
const POLISHED_OK = new Set(['scuff', 'stain', 'spill', 'contact', 'edge', 'grime', 'litter', 'leaves', 'dust', 'soot']);
const SOFT_OK = new Set(['stain', 'spill', 'grime', 'contact', 'edge', 'litter', 'leaves', 'dust', 'soot', 'scuff']);
const DAMAGE = new Set(['crack', 'impact', 'spall']);
export function suits(group, kind, damage) {
  if (group === 'contact') return true;
  if (damage && DAMAGE.has(group) && (kind === 'polished' || kind === 'tile' || kind === 'brick')) return true;
  if (kind === 'polished') return POLISHED_OK.has(group);
  if (kind === 'carpet') return SOFT_OK.has(group);
  if (kind === 'ground' || kind === 'rock') return SOFT_OK.has(group) || group === 'moss' || group === 'puddle' || (kind === 'rock' && group === 'crack');
  if (kind === 'wood' && (group === 'damp' || group === 'leak' || group === 'drip')) return true;
  const s = SUIT[group];
  return !s || s.has(kind);
}
