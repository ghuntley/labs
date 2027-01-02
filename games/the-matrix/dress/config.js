// Resolves the dressing of one set from the table, env.dress and calls made during build. Pure.
import { THEMES, STYLES } from './themes.js';
import { SETS, guessTheme } from './sets.js';
import { parseMix } from './catalog.js';

export const THEME_NAMES = Object.keys(THEMES);
export const STYLE_NAMES = Object.keys(STYLES);
const ALIAS = { city: 'street', road: 'street', backalley: 'alley', work: 'office', apartment: 'home', house: 'home', domestic: 'home', corridor: 'hotel', factory: 'industrial', warehouse: 'industrial', spaceship: 'ship', neb: 'ship', scifi: 'ship', metro: 'subway', station: 'subway', rooftop: 'roof', ruins: 'ruin', destroyed: 'ruin', wasteland: 'waste', none: false, off: false };

export const LAYERS = ['base', 'corner', 'litter', 'open', 'kerb', 'kerbLitter', 'top', 'wall', 'ceil', 'runs'];
export const DECAL_LAYERS = ['floor', 'road', 'fixtures', 'kerb', 'lines', 'edge', 'base', 'upper', 'mid', 'wallFix', 'ceil', 'path'];
const LISTS = ['keepOut', 'place', 'avoid', 'zones', 'skip', 'dynamic', 'static', 'seeds', 'lanes', 'arenas', 'sources'];

export function themeName(n) {
  if (n === false || n == null) return n;
  const k = String(n).toLowerCase();
  return THEMES[k] || STYLES[k] ? k : ALIAS[k] ?? null;
}
export function themeOf(n) {
  const k = themeName(n); if (!k) return null;
  return { ...(THEMES[k] || STYLES[k]), name: k, family: STYLES[k]?.family || k };
}

const norm = c => (c === undefined || c === null ? undefined : c === false ? false : c === true ? {} : typeof c === 'string' ? { theme: c } : typeof c === 'number' ? { density: c } : typeof c === 'object' ? c : undefined);
const arr = v => (v == null ? [] : Array.isArray(v) && !(v.length && typeof v[0] === 'number') ? v : [v]);

// Later layers win; lists add up.
export function merge(a, b) {
  b = norm(b);
  if (b === undefined) return a;
  if (b === false) return false;
  if (b.replace || !a) { const { replace, ...rest } = b; return { ...rest }; }
  const o = { ...a, ...b };
  for (const k of LISTS) if (a[k] && b[k]) o[k] = [...arr(a[k]), ...arr(b[k])];
  for (const k of ['layers', 'add', 'tune', 'look']) if (a[k] && b[k]) o[k] = { ...a[k], ...b[k] };
  // a new theme drops the table's own exclusions unless they are restated
  if (b.theme && themeName(b.theme) !== themeName(a.theme)) for (const k of ['avoid', 'add', 'layers', 'zones']) if (!(k in b)) delete o[k];
  return o;
}

// Merge one layer of an author's settings over another, remembering that the table was replaced.
const over = (a, b) => { const m = merge(a, b); return m && (a?.replace || norm(b)?.replace) ? { ...m, replace: true } : m; };

function amount(v, d = 1) { return v === false ? 0 : v === true || v == null ? d : typeof v === 'number' ? Math.max(0, v) : typeof v === 'object' ? (v.density ?? d) : d; }

// Apply per-layer edits to a recipe.
//   layers: { litter: 0.5, wall: false, 'decals.mid': 2, base: {mix, rate} }
//   add:    { litter: 'can1_down*2', 'decals.floor': 'oil' }
export function editTheme(t, c) {
  if (!t) return null;
  const T = { ...t, decals: { ...(t.decals || {}) } };
  if (typeof c.theme === 'object' && c.theme) { const { from, ...rest } = c.theme; if (typeof rest.base === 'string') delete rest.base; Object.assign(T, rest, { decals: { ...T.decals, ...(c.theme.decals || {}) } }); }
  const slot = k => (k.startsWith('decals.') ? [T.decals, k.slice(7)] : [T, k]);
  for (const [k, v] of Object.entries(c.layers || {})) {
    const [o, n] = slot(k), cur = o[n];
    if (v === false || v === 0 || v === null) o[n] = null;
    else if (typeof v === 'number') { if (cur) o[n] = { ...cur, rate: cur.rate * v }; }
    else if (typeof v === 'string') o[n] = { rate: 1, ...(cur || {}), mix: v, list: undefined };
    else if (typeof v === 'object') o[n] = { rate: 1, ...(cur || {}), ...(v.mix ? { list: undefined } : {}), ...v };
  }
  for (const [k, v] of Object.entries(c.add || {})) {
    const [o, n] = slot(k), cur = o[n] || { rate: 1, mix: '' };
    if (cur.list) o[n] = { ...cur, list: [...cur.list, ...parseMix(v).map(e => [e.name, e.w, 1.3, 1.8])] };
    else o[n] = { ...cur, mix: [...parseMix(cur.mix), ...parseMix(v)] };
  }
  return T;
}

// -> null when nothing is to be done, else a resolved config.
export function resolve(def = {}, variant = '', calls = [], o = {}) {
  const id = def.id;
  let table = Object.prototype.hasOwnProperty.call(SETS, id) ? SETS[id] : undefined;
  if (table && table.variants) { const { variants, ...rest } = table; table = variant && variant in variants ? merge(rest, variants[variant]) : rest; }
  // env on the merged definition already carries the variant's value; merge both so a variant
  // can adjust a single field.
  const baseEnv = o.baseEnv !== undefined ? o.baseEnv : def.env?.dress;
  const varEnv = variant ? def.variants?.[variant]?.env?.dress : undefined;
  let user = norm(baseEnv);
  if (varEnv !== undefined && varEnv !== baseEnv) {
    const v = norm(varEnv);
    // a variant that redresses the set in another theme replaces the keep-outs and layer edits it restates
    if (user && v && v.theme && user.theme && themeName(v.theme) !== themeName(user.theme)) {
      user = { ...user };
      for (const k of ['keepOut', 'arenas', 'layers', 'avoid', 'add', 'zones']) if (k in v) delete user[k];
    }
    user = user === undefined ? v : over(user, v);
  }
  for (const c of calls) user = user === undefined ? norm(c) : over(user, c);
  if (user === false) return null;
  let cfg;
  if (table === undefined) {
    const g = guessTheme(def);
    cfg = merge(g ? { theme: g, guessed: true } : {}, user || {});
  } else if (table === false) cfg = user ? merge(false, user) : null;
  else {
    cfg = merge(table, user);
    // an author's own density or theme replaces the table's balance
    if (user && (user.density !== undefined || (user.theme && themeName(user.theme) !== themeName(table.theme)))) for (const k of ['clutter', 'decals']) if (!(k in user)) delete cfg[k];
    if (user?.theme && themeName(user.theme) !== themeName(table.theme)) for (const k of ['outside', 'aftermath', 'sources']) if (!(k in user)) delete cfg[k];
  }
  if (!cfg) return null;
  const tn = typeof cfg.theme === 'object' && cfg.theme ? cfg.theme.from || (typeof cfg.theme.base === 'string' ? cfg.theme.base : 'street') : cfg.theme;
  const auto = cfg.auto !== false && tn !== undefined && tn !== null && themeName(tn) !== false;
  const theme = auto ? editTheme(themeOf(tn) || (typeof cfg.theme === 'object' ? { name: 'custom', decals: {} } : null), cfg) : null;
  const density = amount(cfg.density, 1);
  const zones = arr(cfg.zones).map(z => {
    const zt = editTheme(typeof z.theme === 'object' && z.theme ? themeOf(z.theme.from || z.theme.base) || { name: 'custom', decals: {} } : themeOf(z.theme) || theme, z); if (!zt) return null;
    const d = amount(z.density, density);
    return { ...z, recipe: zt, k: { clutter: d * amount(z.clutter, amount(cfg.clutter)), decals: d * amount(z.decals, amount(cfg.decals)) } };
  }).filter(Boolean);
  const place = [...arr(cfg.place)];
  if (Array.isArray(cfg.decals)) for (const d of cfg.decals) place.push({ ...d, decal: d.decal || d.name || d.id || d.kind });
  if (Array.isArray(cfg.props)) for (const d of cfg.props) place.push({ ...d, prop: d.prop || d.name || d.id || d.kind });
  if (Array.isArray(cfg.items)) place.push(...cfg.items);
  for (const s of arr(cfg.scatter)) place.push({ scatter: s });
  return {
    ...cfg, id, variant, recipe: theme, zones, place,
    keepOut: [...arr(cfg.keepOut), ...arr(cfg.keepout), ...arr(cfg.exclude), ...arr(cfg.clear)],
    k: { clutter: theme ? density * amount(cfg.clutter) : 0, decals: theme ? density * amount(cfg.decals) : 0 },
    seed: cfg.seed ?? `${id}`,
  };
}
