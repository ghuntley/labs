// Normalises attire recipes into one shape and enforces the rules for figures under 18. See README.md.
import { CATALOG, MINOR_SWAP, MINOR_OUTFIT_SWAP } from './catalog.js';
import { FABRICS, HAIR_COLORS } from './fabrics.js';

export const STATES = ['wear', 'dirt', 'fray', 'wet', 'snow', 'damage'];

export const toLinear = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function hexToLinear(h) {
  if (typeof h === 'number') h = '#' + h.toString(16).padStart(6, '0');
  h = String(h).replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&');
  return [0, 2, 4].map(i => toLinear((parseInt(h.slice(i, i + 2), 16) || 0) / 255));
}
// Accepts a linear [r,g,b], a '#rrggbb' string, a 0xrrggbb number or a named hair colour.
export function colorOf(c, fallback = null) {
  if (c == null) return fallback;
  if (Array.isArray(c) || ArrayBuffer.isView(c)) return [c[0], c[1], c[2]];
  if (typeof c === 'string' && HAIR_COLORS[c]) return hexToLinear(HAIR_COLORS[c]);
  if (c.isColor) return [c.r, c.g, c.b];
  return hexToLinear(c);
}
const pick = (o, k = 'color', h = 'hex') => colorOf(o?.[k] ?? o?.[h]);
const unit = v => Math.min(1, Math.max(0, +v || 0));

// ---------------------------------------------------------------- minors
export const MODEST_BASE = 'base_modest';
export const MODEST_LIMITS = { wear: 0.5, dirt: 0.6, fray: 0.3, damage: 0.25 };
const MODEST_OPTS = new Set(['hood', 'variant', 'pattern', 'emblem', 'insignia', 'decals', 'outgrown', 'up']);
const MODEST_FALLBACK = ['#3d4a5c', '#5a4a3c', '#44523f', '#5c3b3b'];

/** True when a figure (or its meta) is under 18. */
export function isMinor(f) {
  const m = f?.meta || f || {};
  return m.minor === true || f?.minor === true || (m.age != null && +m.age < 18) || (f?.age != null && +f.age < 18);
}
export const sheer = id => !!FABRICS[id]?.sheer;
export const modestFabric = id => (FABRICS[id] && !FABRICS[id].sheer && !['patent', 'glass', 'visor'].includes(id) ? id : 'cotton');

/** Keeps cloth on a minor away from skin tones, so it always reads as clothing. */
export function modestColor(c, skin, seed = 0) {
  if (!c) return c;
  const s = c.map(v => Math.pow(Math.max(v, 0), 1 / 2.2)), [r, g, b] = s, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let near = false;
  if (skin) { const k = skin.map(v => Math.pow(Math.max(v, 0), 1 / 2.2)); near = Math.hypot(r - k[0], g - k[1], b - k[2]) < 0.16; }
  if (!near && d > 0.04 && r >= g && g >= b) {
    const hue = 60 * ((g - b) / d), sat = d / mx;
    near = hue > 8 && hue < 38 && sat > 0.18 && sat < 0.62 && mx > 0.3;
  }
  return near ? hexToLinear(MODEST_FALLBACK[Math.abs(seed | 0) % MODEST_FALLBACK.length]) : c;
}
const COVERS = new Set(['top', 'bottom', 'full', 'outer', 'base', 'armour']);
const slotOf = id => CATALOG[id]?.slot;
export const coversBody = id => COVERS.has(CATALOG[id]?.slot) || !CATALOG[id];

// ---------------------------------------------------------------- normalising
function item(e, base) {
  if (typeof e === 'string') e = { id: e };
  const colors = {};
  for (const [k, v] of Object.entries(e.colors || {})) colors[k] = colorOf(v);
  const main = pick(e); if (main) colors.main = main;
  const trim = pick(e, 'trim', 'trimHex'); if (trim) colors.trim = trim;
  const accent = pick(e, 'accent', 'accentHex'); if (accent) colors.accent = accent;
  const fabrics = { ...(e.fabrics || {}) }; if (e.fabric) fabrics.main = e.fabric;
  const state = {};
  for (const s of STATES) { const v = e[s] ?? base[s]; if (v != null) state[s] = unit(v); }
  const opts = { ...(e.opts || {}) };
  const pattern = e.pattern ?? opts.pattern ?? null;
  const decals = [].concat(e.decals || opts.decals || [], e.decal || [], opts.emblem || e.emblem || [], opts.insignia || []).filter(Boolean);
  return { id: e.id, colors, fabrics, state, opts, pattern, decals };
}

// On minors the only changes of cut allowed are a slight shortening of long sleeves and hems and raised goggles.
function modestPattern(p, skin, seed) {
  if (!p || typeof p !== 'object') return p;
  p = { ...p };
  for (const k of ['color', 'hex', 'color2', 'hex2']) if (p[k] != null) p[k] = modestColor(colorOf(p[k]), skin, seed);
  if (p.colors) p.colors = p.colors.map(c => modestColor(colorOf(c), skin, seed));
  return p;
}
function modestOpts(o) {
  const out = Object.fromEntries(Object.entries(o).filter(([k]) => MODEST_OPTS.has(k)));
  if ('outgrown' in out) out.outgrown = unit(out.outgrown === true ? 1 : out.outgrown);
  if ('up' in out) out.up = !!out.up;
  return out;
}

function groom(e, fallback) {
  if (!e) return null;
  if (typeof e === 'string') e = { style: e };
  const style = e.style || e.id; if (!style || style === 'none' || style === 'bald') return null;
  const color = pick(e) || fallback?.color || hexToLinear(HAIR_COLORS.brown);
  return { ...e, style, color, dyed: !!pick(e), split: pick(e, 'split', 'splitHex'), tip: pick(e, 'tip', 'tipHex'), root: pick(e, 'root', 'rootHex'), streak: pick(e, 'streak', 'streakHex'),
    grey: unit(e.grey ?? fallback?.grey ?? 0), shine: e.shine ?? 1, opts: e.opts || {} };
}

/**
 * recipe: 'outfit_id' | [items] | { outfit, items, remove, hair, beard, colors, wear, dirt, ..., seed }
 * who: { minor, skin, hair } of the wearer.
 */
export function normalize(recipe, who = {}) {
  if (!recipe) recipe = {};
  if (typeof recipe === 'string') recipe = { outfit: recipe };
  if (Array.isArray(recipe)) recipe = { items: recipe };
  const minor = !!who.minor, refused = [];
  const base = {};
  for (const s of STATES) { const v = recipe[s] ?? recipe.state?.[s]; if (typeof v === 'number') base[s] = unit(v); }
  let outfit = recipe.outfit || null, list = [];
  if (minor && outfit && !CATALOG[outfit]?.minor && MINOR_OUTFIT_SWAP[outfit]) { refused.push(outfit); outfit = MINOR_OUTFIT_SWAP[outfit]; }
  if (outfit) { const o = CATALOG[outfit]; list = o?.items ? [...o.items] : [outfit]; }
  const drop = new Set(recipe.remove || []);
  list = list.filter(id => !drop.has(id)).map(id => item(id, base));
  for (const e of recipe.items || []) {
    const it = item(e, base), i = list.findIndex(x => x.id === it.id);
    if (i >= 0) list[i] = it; else list.push(it);
  }
  // opts.hood: 'up' | 'down' | 'none' on any item chooses the hood of the look
  const hood = list.map(i => i.opts.hood).find(h => h != null);
  if (hood != null) {
    const want = hood === true || hood === 'up' ? 'hood_up' : hood === 'down' ? 'hood_down' : null, at = list.findIndex(i => i.id === 'hood_up' || i.id === 'hood_down');
    const src = list.find(i => i.opts.hood != null);
    if (at >= 0) { if (want) list[at] = { ...list[at], id: want }; else list.splice(at, 1); }
    else if (want && CATALOG[want]) list.push(item(want, base));
  }
  // a hood is cut from the cloth of the robe or coat it is worn with
  const isHood = i => i.id === 'hood_up' || i.id === 'hood_down';
  const under = list.find(i => i.opts.hood != null && !isHood(i)) || list.find(i => slotOf(i.id) === 'outer' && !isHood(i)) || list.find(i => slotOf(i.id) === 'full');
  if (under) for (const h of list) if (isHood(h)) {
    if (!h.colors.main && !h.fabrics.main) {
      if (under.colors.main) h.colors = { ...h.colors, main: under.colors.main };
      if (under.fabrics.main) h.fabrics = { ...h.fabrics, main: under.fabrics.main };
      h.pattern ??= under.pattern;
    }
  }
  const palette = {};
  for (const [k, v] of Object.entries(recipe.colors || {})) palette[k] = colorOf(v);
  const natural = who.hair ? { color: colorOf(who.hair) } : null;
  let hair = groom(recipe.hair, natural), beard = groom(recipe.beard, hair || natural);
  const seed = recipe.seed ?? 1;
  if (minor) {
    const out = [], skin = who.skin ? colorOf(who.skin) : null;
    for (const s in MODEST_LIMITS) if (base[s] != null) base[s] = Math.min(base[s], MODEST_LIMITS[s]);
    for (const k in palette) palette[k] = modestColor(palette[k], skin, seed);
    for (const it of list) {
      let id = it.id;
      if (!CATALOG[id]?.minor || CATALOG[id].kind !== 'wear') {
        refused.push(id); id = MINOR_SWAP[id];
        if (!id) continue;
        it.colors = {}; it.fabrics = {};
      }
      if (id === MODEST_BASE || out.some(o => o.id === id)) continue;
      it.id = id;
      for (const k in it.fabrics) it.fabrics[k] = modestFabric(it.fabrics[k]);
      if (coversBody(id)) for (const k in it.colors) if (k !== 'metal' && k !== 'thread') it.colors[k] = modestColor(it.colors[k], skin, seed);
      for (const s in MODEST_LIMITS) if (it.state[s] != null) it.state[s] = Math.min(it.state[s], MODEST_LIMITS[s]);
      it.opts = modestOpts(it.opts);
      if (coversBody(id)) it.pattern = modestPattern(it.pattern, skin, seed);
      out.push(it);
    }
    // The modest base layer is always worn underneath and is locked on.
    const under = item(MODEST_BASE, {}); under.locked = true;
    under.colors.main = hexToLinear(MODEST_FALLBACK[Math.abs(seed | 0) % MODEST_FALLBACK.length]);
    list = [under, ...out];
    if (beard) { refused.push(beard.style); beard = null; }
    if (hair && !CATALOG[hair.style]?.minor) { refused.push(hair.style); hair = { ...hair, style: 'crop' }; }
  }
  return { outfit, items: list, palette, state: base, hair, beard, seed, vary: recipe.vary ?? 0.04, minor, refused, decals: [].concat(recipe.decals || []), pattern: (minor ? modestPattern(recipe.pattern, who.skin ? colorOf(who.skin) : null, seed) : recipe.pattern) || null };
}

export const fabricOf = id => FABRICS[id] || FABRICS.cotton;
