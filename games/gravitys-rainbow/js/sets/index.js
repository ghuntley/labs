// Registry of sets. `data` is written by art/pipe/build.py; `hook` is optional hand-written behaviour.
import { LAYOUTS, SETS } from '../core/layouts.js';
export { SETS };
export const BUILT = Object.fromEntries([...SETS, 'demo'].map(id => [id, { data: () => import(`./data/${id}.js`), hook: () => import(`./hooks/${id}.js`) }]));
export async function setData(id) { try { return (await BUILT[id]?.data())?.default || null; } catch (e) { console.error(e); return null; } }
export function layoutOf(id, meta) {
  const L = LAYOUTS[id] || { walk: [[-5, -5, 5, 5]], block: [], marks: { start: [0, 0, 0, 0] } }, o = meta?.layout || {};
  return { ...L, ...o, marks: { ...L.marks, ...(o.marks || {}) } };
}
