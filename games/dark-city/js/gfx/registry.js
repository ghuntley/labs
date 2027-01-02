// Surfaces brought in by other packages. Free of three.js, so that a set may register its surfaces
// as soon as its module loads. See "Surfaces of your own" in README.md.
import { SURFACES, ALIASES, KINDS, KIND_ALIAS } from './surfaces.js';
import { META } from './meta.js';

const STOCK = new Set(Object.keys(SURFACES));
const INHERIT = ['m', 'kind', 'depth', 'clip', 'pool', 'sss', 'trans', 'sheen', 'coat', 'rust', 'worn'];
const OWN = ['path', 'tex', 'avg', 'mean', 'like', 'from', 'ext', 'maps', 'hero', 'max', 'atlas', 'size', 'metres'];
const listeners = new Set(), unmeasured = new Set(), sigs = new Map();

export const stockId = id => (typeof id === 'string' && (Object.hasOwn(SURFACES, id) ? id : Object.hasOwn(ALIASES, id) ? ALIASES[id] : null));
export const hasSurface = id => !!stockId(id);
export const onSurface = fn => { listeners.add(fn); return () => listeners.delete(fn); };

// Resolves '.' and '..' in a path under assets/.
function tidy(p) {
  const out = [];
  for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') { if (!out.length) return null; out.pop(); } else out.push(s); }
  return out.join('/');
}

// The three files of a surface's maps, relative to assets/. `tex` is a name under gfx/tex/ (which may
// climb out of it with ../..) unless the surface was registered with files of its own.
export function surfaceFiles(tex, S = {}) {
  if (S.files) return S.files;
  const base = tidy(`gfx/tex/${tex}`) ?? `gfx/tex/${tex}`;
  return { color: `${base}.webp`, normal: `${base}_n.webp`, height: `${base}_h.webp` };
}

const isAvg = a => Array.isArray(a) && a.length >= 3 && a.slice(0, 3).every(Number.isFinite);

// Adds a surface to the library. Returns the id to ask R.material for: `id`, or the stand-in when
// the description cannot be used.
export function registerSurface(id, def = {}) {
  if (typeof def === 'string') def = { path: def };
  const likeId = stockId(def.like ?? def.from), like = likeId ? SURFACES[likeId] : null;
  const fail = why => { console.warn(`gfx: surface "${id}" ${why}`); return likeId || 'matte'; };
  if (typeof id !== 'string' || !id) return fail('needs a name');
  if (STOCK.has(id) || Object.hasOwn(ALIASES, id)) return fail('is taken by the library; use another name and env.surfaces to swap it in a set');

  let ext = def.ext ? String(def.ext).replace(/^\./, '') : 'webp', path = def.path ?? def.tex;
  let files;
  if (path) {
    path = String(path).replace(/^\/?(games\/dark-city\/)?assets\//, '');
    const e = /\.(webp|png|jpe?g)$/i.exec(path); if (e) { ext = def.ext ? ext : e[1]; path = path.slice(0, e.index); }
    path = tidy(path); if (!path) return fail('has a path outside assets/');
    files = { color: `${path}.${ext}`, normal: `${path}_n.${ext}`, height: `${path}_h.${ext}` };
  } else if (def.maps?.color) { path = tidy(def.maps.color); files = { color: path, normal: null, height: null }; }
  else if (like) path = null;
  else return fail('needs a path');
  if (files && def.maps) for (const [k, alt] of [['color', 'colour'], ['normal', 'n'], ['height', 'h']]) {
    const v = def.maps[k] ?? def.maps[alt];
    if (v !== undefined) files[k] = v ? tidy(v) : null;
  }
  if (files && !files.color) return fail('needs a colour map');

  const S = { m: 2, kind: 'stone', depth: 0, bump: 1 };
  if (like) {
    if (files) { for (const k of INHERIT) if (like[k] !== undefined) S[k] = like[k]; }
    else Object.assign(S, like, { tex: like.tex || likeId }); // a variant of a library surface
  }
  for (const k in def) if (!OWN.includes(k) && def[k] !== undefined) S[k] = def[k];
  S.m = def.m ?? def.metres ?? def.size ?? S.m;
  if (!KINDS[S.kind]) S.kind = KINDS[KIND_ALIAS[S.kind]] ? KIND_ALIAS[S.kind] : like?.kind || 'chalk';
  if (files) {
    S.tex = `@${files.color}`; S.files = files;
    if (!files.height) { S.depth = 0; S.metalMap = 0; }
    const avg = def.avg ?? def.mean;
    if (isAvg(avg)) { META.tex[S.tex] = [avg[0], avg[1], avg[2], avg[3] ?? 0.7]; unmeasured.delete(S.tex); }
    else if (!META.tex[S.tex] || unmeasured.has(S.tex)) { META.tex[S.tex] ||= (like && META.tex[like.tex || likeId]?.slice()) || [0.2, 0.2, 0.2, 0.7]; unmeasured.add(S.tex); S.measure = true; }
  }
  if (likeId) S.like = likeId;
  if (def.hero) S.hero = true;
  if (def.max) S.max = def.max;
  if (def.atlas) { S.atlas = true; S.clip = 0; }
  S.own = true;

  const was = SURFACES[id], sig = JSON.stringify([S, isAvg(def.avg ?? def.mean) ? def.avg ?? def.mean : 0]);
  if (was && sigs.get(id) === sig) return id;
  sigs.set(id, sig); SURFACES[id] = S;
  if (was) for (const fn of listeners) fn(id, was, S);
  return id;
}

// Registers many at once. `shared` holds fields common to all; its `path` is a folder and its `prefix`
// goes before every id. An entry may be just the mean [r, g, b, rough].
export function registerSurfaces(table, shared = {}) {
  const out = {}, { prefix = '', ...rest } = shared; shared = rest;
  for (const id in table) {
    let d = table[id];
    if (Array.isArray(d)) d = { avg: d }; else if (typeof d === 'string') d = { path: d };
    d = { ...shared, ...d };
    if (shared.path && !table[id]?.path && !d.maps?.color) d.path = `${shared.path.replace(/\/$/, '')}/${id.split(/[/:]/).pop()}`;
    out[id] = registerSurface(prefix + id, d);
  }
  return out;
}

// Records the mean of maps that came without one.
export function measured(tex, avg) { META.tex[tex] = avg; unmeasured.delete(tex); }
export const needsMeasure = tex => unmeasured.has(tex);

// Mean linear colour of RGBA bytes in sRGB.
export function meanColour(px) {
  let r = 0, g = 0, b = 0; const n = px.length / 4;
  for (let i = 0; i < px.length; i += 4) { r += (px[i] / 255) ** 2.2; g += (px[i + 1] / 255) ** 2.2; b += (px[i + 2] / 255) ** 2.2; }
  return [r / n, g / n, b / n];
}
