// Normalises attire recipes into one shape. See README.md.
import { CATALOG } from './catalog.js';
import { FABRICS, HAIR_COLORS } from './fabrics.js';

export const STATES = ['wear', 'dirt', 'fray', 'wet', 'snow', 'damage'];

export const toLinear = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function hexToLinear(h) {
  if (typeof h === 'number') h = '#' + h.toString(16).padStart(6, '0');
  h = String(h).replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&');
  return [0, 2, 4].map(i => toLinear(parseInt(h.slice(i, i + 2), 16) / 255));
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

function item(e, base) {
  if (typeof e === 'string') e = { id: e };
  const colors = {};
  for (const [k, v] of Object.entries(e.colors || {})) colors[k] = colorOf(v);
  const main = pick(e); if (main) colors.main = main;
  const trim = pick(e, 'trim', 'trimHex'); if (trim) colors.trim = trim;
  const accent = pick(e, 'accent', 'accentHex'); if (accent) colors.accent = accent;
  const fabrics = { ...(e.fabrics || {}) }; if (e.fabric) fabrics.main = e.fabric;
  const state = {};
  for (const s of STATES) { const v = e[s] ?? base[s]; if (v != null) state[s] = v; }
  return { id: e.id, colors, fabrics, state, opts: e.opts || {} };
}

function groom(e, fallback) {
  if (!e) return null;
  if (typeof e === 'string') e = { style: e };
  const style = e.style || e.id; if (!style || style === 'none' || style === 'bald') return null;
  const color = pick(e) || fallback?.color || hexToLinear(HAIR_COLORS.brown);
  return { style, color, tip: pick(e, 'tip', 'tipHex'), root: pick(e, 'root', 'rootHex'), streak: pick(e, 'streak', 'streakHex'),
    grey: e.grey ?? fallback?.grey ?? 0, shine: e.shine ?? 1, opts: e.opts || {} };
}

/** recipe: 'outfit_id' | [items] | { outfit, items, remove, hair, beard, brows, colors, wear, dirt, ..., seed } */
export function normalize(recipe) {
  if (!recipe) recipe = {};
  if (typeof recipe === 'string') recipe = { outfit: recipe };
  if (Array.isArray(recipe)) recipe = { items: recipe };
  const base = { ...(recipe.state || {}) };
  for (const s of STATES) if (typeof recipe[s] === 'number') base[s] = recipe[s];
  let list = [];
  if (recipe.outfit) {
    const o = CATALOG[recipe.outfit];
    list = o?.items ? [...o.items] : [recipe.outfit];
  }
  const drop = new Set(recipe.remove || []);
  list = list.filter(id => !drop.has(id)).map(id => item(id, base));
  for (const e of recipe.items || []) {
    const it = item(e, base), i = list.findIndex(x => x.id === it.id);
    if (i >= 0) list[i] = it; else list.push(it);
  }
  const palette = {};
  for (const [k, v] of Object.entries(recipe.colors || {})) palette[k] = colorOf(v);
  const hair = groom(recipe.hair);
  return { outfit: recipe.outfit || null, items: list, palette, state: base, hair, beard: groom(recipe.beard, hair), brows: groom(recipe.brows, hair),
    seed: recipe.seed ?? 1, vary: recipe.vary ?? 0.04, fitted: recipe.fitted || null };
}

export const fabricOf = id => FABRICS[id] || FABRICS.cotton;
