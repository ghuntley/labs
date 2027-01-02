// Surface finish: what a surface is made of and how it ages. Pure functions.
import { parse, clamp } from './config.js';

// imperfect, weather, wear: default amounts.
// smudge, scratch, grain: how imperfections show.  grime, dust, streak, damp, rust, porous: how weather shows.
// style: what wear exposes (0 lighter scuff, 1 bare metal, 2 chipped stone, 3 bare wood, 4 rubbed cloth or leather,
// 5 polished metal, 6 brick under paint).
const K = (imperfect, weather, wear, o) => ({ imperfect, weather, wear, smudge: 0.5, scratch: 0.3, grain: 0.5, grime: 1, dust: 0.6, streak: 0.6, damp: 0.5, rust: 0, porous: 0.6, style: 0, sss: 0, thin: 0, ...o });
export const KINDS = {
  stone: K(0.5, 0.5, 0.5, { smudge: 0.6, scratch: 0.25, grain: 0.5, streak: 0.8, damp: 0.8, porous: 0.6, style: 2 }),
  concrete: K(0.5, 0.6, 0.5, { smudge: 0.3, scratch: 0.1, grain: 0.7, streak: 1, damp: 1, porous: 1, style: 2 }),
  brick: K(0.4, 0.6, 0.4, { smudge: 0.1, scratch: 0, grain: 0.6, streak: 1, damp: 1, porous: 1, style: 2 }),
  plaster: K(0.5, 0.5, 0.5, { smudge: 0.4, scratch: 0.2, grain: 0.6, streak: 0.7, damp: 0.7, porous: 0.8, style: 2 }),
  wood: K(0.6, 0.4, 0.6, { smudge: 0.6, scratch: 0.7, grain: 0.6, streak: 0.3, damp: 0.4, porous: 0.5, style: 3 }),
  metal: K(0.7, 0.5, 0.5, { smudge: 1, scratch: 1, grain: 0.6, streak: 0.6, damp: 0.2, rust: 0.4, porous: 0.1, style: 5 }),
  painted: K(0.6, 0.5, 0.6, { smudge: 0.7, scratch: 0.7, grain: 0.5, streak: 0.6, damp: 0.3, rust: 0.2, porous: 0.2, style: 1 }),
  tile: K(0.6, 0.5, 0.3, { smudge: 0.9, scratch: 0.3, grain: 0.5, streak: 0.5, damp: 0.4, porous: 0.2, style: 2 }),
  fabric: K(0.3, 0.35, 0.35, { smudge: 0, scratch: 0, grain: 0.4, grime: 0.8, dust: 0.5, streak: 0, damp: 0.3, porous: 0.8, style: 4 }),
  leather: K(0.6, 0.3, 0.6, { smudge: 0.6, scratch: 0.5, grain: 0.8, grime: 0.7, dust: 0.4, streak: 0, damp: 0, porous: 0.2, style: 4 }),
  plastic: K(0.6, 0.4, 0.4, { smudge: 0.9, scratch: 0.8, grain: 0.5, grime: 0.8, streak: 0.3, damp: 0.1, porous: 0.1, style: 0 }),
  glass: K(0.6, 0.3, 0, { smudge: 1, scratch: 0.3, grain: 0.3, grime: 0.6, dust: 0.6, streak: 0.6, damp: 0, porous: 0, style: 0 }),
  ground: K(0.4, 0.5, 0.2, { smudge: 0.2, scratch: 0, grain: 0.8, grime: 0.8, dust: 0.5, streak: 0.3, damp: 0.8, porous: 1, style: 2 }),
  organic: K(0.3, 0.15, 0, { smudge: 0.2, scratch: 0, grain: 0.6, grime: 0.5, dust: 0.3, streak: 0, damp: 0.3, porous: 0.5, style: 0 }),
};

// Names, most specific first.
const WORDS = [
  ['glass', /glass|glaz|window|lens|bottle|\bjar|crystal|perspex|acrylic/],
  ['organic', /leaf|leaves|foliage|plant|grass|ivy|hedge|fern|parsley|flower|petal|moss|flesh|skin(?!_)|meat|steak|food|fruit|veg|bread|cheese|wax|candle|organic|membrane|vein|chitin|fetus|gunk|gruel|potato|sleeper/],
  ['leather', /leather|hide\b|vinyl|suede|upholster/],
  ['fabric', /fabric|fab\b|cloth|curtain|drape|carpet|rug\b|runner|textile|linen|cotton|wool|velvet|velour|canvas|awning|tent\b|blanket|pillow|cushion|sheet|quilt|shirt|coat\b|towel|mattress|bedding|sofa|couch|felt|brocade|tatami|banner|flag|sack|tarp|blind/],
  ['brick', /brick|masonry/],
  ['tile', /tile|ceramic|porcelain|china|mosaic|checker|chequer|lino|terrazzo|enamel|glazed/],
  ['wood', /wood|timber|plank|board|parquet|oak|pine|walnut|mahogany|ply|veneer|lath|bark|crate|pallet|parquet|lumber|beam_w|deck_w|cabinet|shelf|table|desk|door|trim|bench|bark/],
  ['ground', /asphalt|tarmac|road|dirt|soil|mud|sand|gravel|earth|ground|rubble|debris|scorch|roof_?tar|\btar\b|terrain|ballast/],
  ['stone', /stone|rock|marble|granite|slate|cobble|cave|cavern|cliff|boulder|limestone|sandstone|pebble|slab|flagstone/],
  ['concrete', /conc|cement|cinder|block|pave|kerb|curb|sidewalk|shaft|bunker|stucco|render\b|floorc|roof/],
  ['plaster', /plaster|drywall|stucco|peel|wallpaper|wall_?paper|damask|floral|ceiling|grime|gypsum/],
  ['painted', /paint|lacquer|enamel|carpaint|car_?body|coated|powder|locker|dumpster|mailbox|hydrant|railing|shutter|hull|skin__paint/],
  ['metal', /metal|steel|iron|rust|chrome|alumin|brass|copper|bronze|gold|silver|zinc|galv|tin\b|corr|grate|grating|tread|louv|brushed|pipe|duct|vent|girder|ibeam|rebar|chain|fence|radiator|scrap|plate|rail|bolt|girder|machine|dull/],
  ['plastic', /plastic|rubber|vinyl|bakelite|cable|hose|wire|tyre|tire|pvc|nylon|gloss|keyboard|bin\b|bucket|phone|casing/],
];
const SKIP = /(^|[^a-z])(scr|screen|monitor|display|lcd|led|neon|glow|emis|emissive|light_?box|lamp_?glow|bulb|sky|skydome|skyline|backdrop|sprawl|cloud|decal|decals|sticker|poster|graffiti|sign|signs|signage|label|logo|text|mirror|water|puddle|liquid|blood|shadow|blob|halo|beam|flare|fog|smoke|void|crowd|people|char|character|body|face|eye|hair|head|wine|jus|fx|ui|hud|holo|code|photo|picture|painting|artwork|art\d*|map_ui|cover|bookcover|cashface|notice|calendar)([^a-z]|$)|dossier|atlas_ui|^d_|^scr_|^glow|screen|decal|neon|^fin-fx|fx:|crowd|people|skyline|backdrop/;
const THIN = /leaf|leaves|foliage|plant|ivy|fern|parsley|petal|flower|curtain|drape|sheer|blind|awning|tent\b|banner|flag|paper|lampshade|shade\b|shoji|canvas|tarp|umbrella|parasol|cloth_?thin|veil|gauze|sheet/;
const SOFT = /wax|candle|flesh|skin\b|meat|steak|membrane|soap|jade|alabaster|grape|jelly|gel\b|fruit|cheese|fetus|sleeper|vein|ear\b/;

export const LIB_KIND = {
  concrete: 'concrete', concrete_dark: 'concrete', concrete_rough: 'concrete', asphalt: 'ground', asphalt_wet: 'ground', pavement: 'concrete',
  brick: 'brick', brick_dark: 'brick', brick_painted: 'brick', plaster: 'plaster', plaster_peeling: 'plaster', plaster_dirty: 'plaster',
  wallpaper: 'plaster', wallpaper_old: 'plaster', ceiling_tile: 'plaster', carpet: 'fabric', carpet_dirty: 'fabric',
  wood_floor: 'wood', wood_dark: 'wood', wood_light: 'wood', wood_worn: 'wood', tatami: 'fabric', paper_screen: 'fabric',
  marble: 'stone', marble_dark: 'stone', granite: 'stone', granite_dark: 'stone', stone_tile: 'stone', tile_white: 'tile', tile_green: 'tile', tile_dirty: 'tile', tile_check: 'tile',
  terrazzo: 'stone', linoleum: 'tile', metal_brushed: 'metal', metal_dark: 'metal', metal_rust: 'metal', metal_painted: 'painted', metal_grate: 'metal', metal_diamond: 'metal',
  chrome: 'metal', brass: 'metal', copper: 'metal', gold: 'metal', corrugated: 'metal', roof_tar: 'ground', roof_gravel: 'ground',
  leather_red: 'leather', leather_black: 'leather', fabric: 'fabric', fabric_dark: 'fabric', fabric_office: 'fabric', curtain: 'fabric',
  plastic: 'plastic', plastic_beige: 'plastic', rubber: 'plastic', cardboard: 'fabric', rock: 'stone', dirt: 'ground', scorched: 'ground',
  organic: 'metal', flesh_pod: 'organic', foliage: 'organic', paint: 'painted',
};
// Per library material adjustments: [imperfect, weather, wear] multipliers and overrides.
const LIB_TWEAK = {
  chrome: { k: [0.6, 0.3, 0.3], rust: 0 }, gold: { k: [0.5, 0.2, 0.3], rust: 0 }, brass: { k: [0.8, 0.6, 0.6], rust: 0 }, copper: { k: [0.8, 0.6, 0.6], rust: 0 },
  metal_brushed: { rust: 0.1 }, metal_rust: { k: [0.6, 0.8, 0.6], rust: 0.3 }, organic: { k: [0.5, 0.4, 0.5], rust: 0 },
  marble: { k: [1, 0.5, 0.5], porous: 0.2, smudge: 1, damp: 0.2 }, marble_dark: { k: [1, 0.5, 0.5], porous: 0.2, smudge: 1, damp: 0.2 },
  granite: { k: [1, 0.6, 0.5], porous: 0.3, smudge: 0.9, damp: 0.3 }, granite_dark: { k: [1, 0.5, 0.5], porous: 0.2, smudge: 1, damp: 0.2 }, terrazzo: { k: [1, 0.6, 0.5], smudge: 0.9, porous: 0.3 },
  paper_screen: { k: [0.5, 0.3, 0], sss: 0.6, thin: 1 }, curtain: { sss: 0.45, thin: 1 }, foliage: { sss: 0.6, thin: 1 }, flesh_pod: { sss: 0.7, thin: 0 },
  tatami: { k: [0.6, 0.5, 0.6] }, paint: { style: 2, rust: 0, porous: 0.4 }, brick_painted: { style: 6 }, ceiling_tile: { k: [0.6, 0.6, 0.3], streak: 0 },
  wallpaper: { k: [0.6, 0.7, 0.5] }, linoleum: { style: 0 }, rubber: { k: [0.6, 0.8, 0.6], smudge: 0.3, scratch: 0.3 }, cardboard: { style: 0 },
  metal_grate: { k: [0.6, 0.8, 0] }, wood_worn: { k: [0.6, 1.2, 1] }, plaster_dirty: { k: [0.8, 1, 0.8] }, asphalt_wet: { k: [0.6, 0.6, 0] },
};

const clean = s => String(s || '').toLowerCase().replace(/^(tx_|lib_|mat_|m_|tex_|pbr_)/, '');
export function words(s) { return String(s || '').replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase(); }

export function kindFromName(name) {
  const n = clean(words(name)); if (!n) return null;
  if (/skin__paint|carpaint|paintmetal|painted|metal_?paint/.test(n)) return /paintmetal/.test(n) ? null : 'painted';
  if (/^skin/.test(n) && /paint|heli|hull/.test(n)) return 'painted';
  if (/galv/.test(n)) return 'metal';
  if (/^fac(ade)?\d|facade/.test(n)) return 'facade';
  if (/^pal_|^pal\d*$|^none|^noise/.test(n)) return /cloth/.test(n) ? 'fabric' : /chrome/.test(n) ? 'metal' : null;
  if (/paper|cardboard|carton/.test(n) && !/wallpaper/.test(n)) return 'paper';
  if (/(^|_)corr($|_|\d)/.test(n)) return 'metal';
  if (/(^|_)panel/.test(n)) return null;
  for (const [k, re] of WORDS) if (re.test(n)) return k;
  return null;
}
export function kindFromValues({ rough = 0.6, metal = 0, color = [0.5, 0.5, 0.5], mapped = false, palette = false } = {}) {
  if (mapped) return 'mixed';
  if (metal > 0.7) return 'metal';
  if (metal > 0.3) return 'painted';
  const [r, g, b] = color, mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx > 0 ? (mx - mn) / mx : 0;
  if (palette) return rough < 0.3 ? 'plastic' : 'generic';
  if (rough < 0.12) return 'glass';
  if (rough < 0.3) return 'plastic';
  if (g > r * 1.25 && g > b * 1.25 && rough > 0.5) return 'organic';
  if (r > g * 1.3 && g > b * 1.2 && rough > 0.35 && rough < 0.8 && mx < 0.5) return 'wood';
  if (rough >= 0.92) return sat < 0.2 ? 'plaster' : 'fabric';
  if (rough >= 0.75) return sat < 0.25 ? 'plaster' : 'generic';
  return 'generic';
}
export const skipName = name => SKIP.test(words(name));

const num = (v, d) => (v === undefined || v === null || v === '' || typeof v === 'boolean' || !Number.isFinite(+v) ? d : +v);

// Generic profile for palettes whose metalness varies per texel.
KINDS.mixed = K(0.55, 0.45, 0.4, { smudge: 0.8, scratch: 0.7, grain: 0.5, streak: 0.5, damp: 0.3, rust: 0.2, porous: 0.3, style: 1 });
KINDS.facade = K(0.2, 0.5, 0, { smudge: 0.2, scratch: 0, grain: 0.3, grime: 0.7, dust: 0.3, streak: 0.8, damp: 0.3, porous: 0.5, style: 2 });
KINDS.generic = K(0.55, 0.45, 0.45, { smudge: 0.7, scratch: 0.5, grain: 0.5, streak: 0.4, damp: 0.3, porous: 0.3, style: 0 });
KINDS.paper = K(0.3, 0.35, 0.3, { smudge: 0.1, scratch: 0, grain: 0.4, grime: 0.8, streak: 0.3, damp: 0.5, porous: 0.8, style: 0 });
export const KIND_NAMES = Object.keys(KINDS).filter(k => !['mixed', 'paper', 'facade', 'generic'].includes(k));

/**
 * Resolve finish for one material.
 * d: { lib, name, hint, rough, metal, color, mapped, textured, double, raw }
 * Returns null when the surface takes no finish.
 */
export function finishOf(d) {
  let raw = parse(d.raw);
  if (typeof d.raw === 'string' && raw === undefined && KINDS[d.raw]) raw = { kind: d.raw };
  if (raw === false || raw === 0 || raw === null) return null;
  if (typeof raw === 'number') raw = { imperfect: raw, weather: raw, wear: raw };
  const o = raw && typeof raw === 'object' ? raw : {};
  const asked = raw !== undefined && raw !== true;
  let kind = KINDS[o.kind] ? o.kind : null, tw = {};
  const name = words(d.name), hint = words(d.hint);
  if (d.lib) { kind ||= LIB_KIND[d.lib] || kindFromName(d.lib) || 'concrete'; tw = LIB_TWEAK[d.lib] || {}; if (o.kind && o.kind !== LIB_KIND[d.lib]) tw = {}; }
  else {
    if (!asked && (skipName(name) || (!name && skipName(hint)))) return null;
    if (!kind) {
      kind = kindFromName(d.tex) || kindFromName(name) || kindFromName(hint);
      // a wooden-sounding name on bare metal is metal
      if (kind && !d.mapped && d.metal > 0.7 && !['metal', 'glass'].includes(kind)) kind = 'metal';
      if (kind === 'metal' && !d.mapped && d.metal < 0.2 && !/rust/.test(name)) kind = 'painted';
      if (kind === 'glass' && d.rough > 0.5 && !d.mapped) kind = null;
      kind ||= kindFromValues(d);
    }
  }
  const base = { ...KINDS[kind], ...tw };
  const k = tw.k || [1, 1, 1];
  // Surfaces that already carry their own maps need less added breakup.
  const own = d.textured && !d.lib ? 0.75 : 1;
  let sss = base.sss, thin = base.thin;
  if (!d.lib) {
    const all = name + ' ' + words(d.tex) + ' ' + hint;
    if (!/skin__|hull/.test(all)) {
      if (THIN.test(all) && (kind === 'fabric' || kind === 'organic' || kind === 'paper')) { sss = kind === 'organic' ? 0.55 : 0.4; thin = 1; }
      else if (SOFT.test(all) && kind !== 'metal' && kind !== 'painted') { sss = 0.5; thin = 0; }
      else if (kind === 'organic' && d.double) { sss = 0.5; thin = 1; }
      else if ((kind === 'fabric' || kind === 'paper') && d.double) { sss = 0.25; thin = 1; }
    }
  }
  if (d.sss > 0) { sss = Math.max(sss, d.sss); if (d.lib && !thin && (kind === 'fabric' || d.double)) thin = 1; }
  if (o.sss !== undefined) {
    sss = num(o.sss, o.sss ? 0.5 : 0);
    const all = name + ' ' + words(d.tex) + ' ' + hint;
    if (!thin) thin = kind === 'fabric' || kind === 'paper' || THIN.test(all) || /membrane/.test(all) || (kind === 'organic' && !SOFT.test(all)) || d.double ? 1 : 0;
  }
  if (o.thin !== undefined) thin = clamp(num(o.thin, o.thin ? 1 : 0));
  const out = {
    ...base, kind, asked, askedSSS: o.sss !== undefined && sss > 0,
    imperfect: clamp(num(o.imperfect, base.imperfect * k[0] * own)),
    weather: clamp(num(o.weather, base.weather * k[1])),
    wear: clamp(num(o.wear, base.wear * k[2])),
    sss: clamp(sss), thin,
  };
  const called = name + ' ' + words(d.tex);
  if (/lacquer|varnish|panell?ing|wainscot|skirting|trim|dado/.test(called) && !d.lib && kind === 'painted') { out.style = 3; out.rust = 0; }
  // One palette shared by props of every sort: its edges scuff, since few of them are painted steel.
  else if (!d.lib && kind === 'painted' && /(^|\s)(noise|none|pal|pal_satin|pal_matte|palette|atlas|props?)([.\s_]|$)/.test(called) && !/paint|metal/.test(called)) { out.style = 0; out.rust = 0.05; }
  if (/rust/.test(called) && !d.lib) { out.rust = 0.6; out.smudge *= 0.4; }
  if (/chrome|gold|brass|silver|copper|bronze|galv|brushed|alumin/.test(called) || (!d.lib && (!d.mapped || d.rough < 0.6) && d.metal > 0.7 && d.rough < 0.25)) out.rust = 0;
  if (/marble|granite/.test(called) && !d.lib) { out.smudge = 1; out.porous = 0.25; out.weather *= o.weather === undefined ? 0.6 : 1; }
  delete out.k;
  if (!(out.imperfect > 0 || out.weather > 0 || out.wear > 0 || out.sss > 0)) return null;
  return out;
}

// ---------------------------------------------------------------- per set
// [imperfect, weather, wear, damp, dust, outdoor grime]
const P = (imperfect, weather, wear, damp = 0.3, dust = 0.5) => ({ imperfect, weather, wear, damp, dust });
const LOOKS = {
  construct: P(0, 0, 0, 0, 0), code: P(0, 0, 0, 0, 0),
  interrogation: P(0.6, 0.25, 0.35, 0, 0.2), office: P(0.8, 0.4, 0.5, 0, 0.3), lobby: P(0.9, 0.45, 0.5, 0.1, 0.3),
  dojo: P(0.7, 0.35, 0.6, 0, 0.3), 'warm-interior': P(0.8, 0.5, 0.6, 0, 0.4), oracle: P(0.9, 0.7, 0.8, 0.1, 0.6),
  'matrix-interior': P(1, 1, 1, 0.3, 0.6), 'matrix-noir': P(1, 1.15, 1.1, 0.4, 0.7), club: P(1, 1, 1, 0.4, 0.4),
  'real-world': P(1.1, 1.35, 1.35, 0.6, 0.6), alarm: P(1.1, 1.35, 1.35, 0.6, 0.6), pod: P(0.8, 0.8, 0.7, 0.8, 0.2),
  subway: P(1.1, 1.4, 1.3, 0.7, 0.7), wasteland: P(1, 1.4, 1.3, 0.3, 1),
  'matrix-day': P(1, 1, 1, 0.4, 0.6), 'matrix-night': P(1, 1.1, 1, 0.7, 0.5), 'matrix-rain': P(1, 1.1, 1, 1, 0.3), rooftop: P(1, 1.1, 1.1, 0.5, 0.8),
  neutral: P(1, 1, 1, 0.3, 0.5),
};
const SETS = [
  [/^construct|^awk-code/, P(0, 0, 0, 0, 0)],
  [/interrogation/, P(0.6, 0.2, 0.3, 0, 0.15)],
  [/infirmary/, P(0.9, 0.8, 1, 0.3, 0.4)],
  [/alley/, P(1.1, 1.5, 1.3, 0.9, 0.6)],
  [/sewer|drain/, P(1, 1.5, 1.2, 1, 0.3)],
  [/btr-(eighth|walls|stairs)|tenement/, P(1.1, 1.4, 1.3, 0.6, 1)],
  [/lafayette/, P(1, 1.25, 1.2, 0.4, 0.9)],
  [/^hotel/, P(1, 1.2, 1.2, 0.4, 0.7)],
  [/apartment/, P(1, 1, 1.1, 0.2, 0.8)],
  [/gov-shaft/, P(1, 1.3, 1.2, 0.5, 0.9)],
  [/gov-office/, P(0.8, 0.35, 0.45, 0, 0.25)],
  [/restaurant/, P(0.8, 0.4, 0.6, 0, 0.3)],
  [/roofs/, P(1, 1.25, 1.2, 0.8, 0.6)],
  [/tvshop/, P(1, 0.9, 1, 0.2, 0.7)],
];
export function setFinish(id = '', look = 'neutral', variant = '', raw) {
  let b = { ...((SETS.find(([re]) => re.test(id)) || [])[1] || LOOKS[look] || LOOKS.neutral) };
  if (look === 'construct' || look === 'code') b = { ...LOOKS.construct };
  if (/wreck|ruin|after/.test(variant)) { b.weather *= 1.4; b.wear *= 1.3; b.dust = 1; }
  const o = parse(raw);
  if (o === false || o === 0) return { ...b, imperfect: 0, weather: 0, wear: 0, off: true };
  // An authored value takes the place of the built-in scale for that set.
  if (typeof o === 'number') { b.imperfect = b.weather = b.wear = o; }
  else if (o && typeof o === 'object') {
    for (const k of ['imperfect', 'weather', 'wear']) if (o[k] !== undefined) b[k] = Math.max(0, num(o[k], b[k]));
    for (const k of ['damp', 'dust']) if (o[k] !== undefined) b[k] = clamp(num(o[k], b[k]));
  }
  for (const k of ['imperfect', 'weather', 'wear']) b[k] = clamp(b[k], 0, 3);
  b.off = !(b.imperfect > 0 || b.weather > 0 || b.wear > 0);
  return b;
}

// True when the source of a shader hook swaps out a stock surface chunk instead of adding to it.
export function bespoke(src) {
  for (const c of ['map_fragment', 'roughnessmap_fragment', 'metalnessmap_fragment']) {
    const tag = `#include <${c}>`, n = src.split(tag).length - 1;
    if (n === 1 && !src.includes('ShaderChunk.' + c) && !src.includes(`ShaderChunk['${c}']`)) return true;
  }
  return false;
}
