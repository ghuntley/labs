// Loads chapters and set layouts on demand.
import { CHAPTERS } from './chapters.js';
import { script } from './lines.js';
import { Director } from './director.js';
import { MODELS, ANIMALS } from './roster.js';
import { bowl } from '../bowl/index.js';
import { hasProp } from './ext.js';

Director.bowl = bowl;
const cache = new Map();

// Turns a chapter module into something the director can run.
export function prepare(meta, mod) {
  const def = mod.default || mod;
  const blocks = typeof def.lines === 'string' ? script(def.lines, meta.id) : def.lines || {};
  const scenes = def.scenes.map((s, i) => ({ id: `${meta.id}-${i + 1}`, title: meta.title, ...s }));
  return { ...meta, ...def, id: meta.id, n: meta.n, i: meta.i, title: def.title || meta.title, blocks, scenes };
}
export function loadChapter(i) {
  const meta = CHAPTERS[i];
  if (!cache.has(i)) cache.set(i, import(`../acts/${meta.by}/${meta.id}.js`).then(m => prepare(meta, m)).catch(e => { cache.delete(i); throw e; }));
  return cache.get(i);
}
// For tests: plays `mod` in place of chapter i.
export function override(i, mod) { cache.set(i, Promise.resolve(prepare(CHAPTERS[i], mod))); }
export const loadLayout = async set => (await import(`../sets/${set}.js`)).default;

// Bodies and props a scene may call for.
export function needs(sc) {
  const models = new Set(sc.models || []), props = new Set(sc.need || []);
  const me = sc.me === undefined ? ['dude'] : sc.me;
  if (me) { models.add(typeof me === 'string' ? 'dude' : me[0]); if (me[3]?.hold) props.add(me[3].hold); }
  for (const id in sc.cast || {}) { const c = sc.cast[id], o = (Array.isArray(c) && c[2]) || {}; models.add(o.model || id); if (o.hold) props.add(o.hold); }
  for (const id in sc.props || {}) props.add(sc.props[id][0]);
  // props and bodies named only inside the script
  const src = String(sc.run || '');
  for (const m of src.matchAll(/(?:\.prop\(\s*[^,]+,|\.hold\()\s*'([a-z0-9_]+)'/g)) if (hasProp(m[1])) props.add(m[1]);
  for (const m of src.matchAll(/(?:\.wear\(|model:)\s*'([a-z0-9_]+)'/g)) if (knownModel(m[1])) models.add(m[1]);
  return { models: [...models], props: [...props].filter(p => typeof p === 'string' && p[0] !== '@') };
}
export const knownModel = m => !!MODELS[m] || ANIMALS.includes(m);
