// Collects places, chapters and models from every act.
import shared from './shared.js';
import * as friday from '../story/friday/index.js';
import * as morning from '../story/morning/index.js';
import * as afternoon from '../story/afternoon/index.js';
import * as homecoming from '../story/homecoming/index.js';
import * as extra from '../play/modes.js';

const parts = [friday, morning, afternoon, homecoming, extra];

// An owner's additions to a shared place are merged over the common layout.
export function extend(base, add = {}) {
  const variants = { ...base.variants };
  for (const [k, v] of Object.entries(add.variants || {})) {
    const o = variants[k] || {};
    variants[k] = { ...o, ...v, marks: { ...o.marks, ...v.marks }, things: { ...o.things, ...v.things }, env: { ...o.env, ...v.env }, solids: [...(o.solids || []), ...(v.solids || [])] };
  }
  return { ...base, ...add, owner: base.owner, marks: { ...base.marks, ...add.marks }, things: { ...base.things, ...add.things }, env: { ...base.env, ...add.env }, solids: [...(add.onlySolids ? [] : base.solids || []), ...(add.solids || [])], variants };
}

export const TEST_YARD = {
  id: 'yard', look: 'neutral', amb: 'none', bounds: [-30, -5, -30, 30, 20, 30], floor: 0,
  solids: [{ box: [6, 1, -4, 2, 2, 2] }, { box: [-6, 0.5, -6, 3, 1, 3] }, { post: [0, 0, -14, 0.6, 5] }],
  marks: { start: [0, 0, 6, Math.PI], a: [-3, 0, -2, 0], b: [3, 0, -2, 0], c: [0, 0, -8, 0], d: [8, 0, 4, -Math.PI / 2] },
};

export const PLACES = { yard: TEST_YARD };
for (const [id, def] of Object.entries(shared)) PLACES[id] = { ...def, id };
export const LOADERS = { yard: () => import('./yard.js') };
export const MODELS = {};
for (const p of parts) {
  for (const [id, def] of Object.entries(p.places || {})) PLACES[id] = shared[id] ? { ...extend(PLACES[id], def), id } : { ...def, id };
  Object.assign(LOADERS, p.chapters); Object.assign(MODELS, p.models);
}
export async function loadChapter(id) {
  const l = LOADERS[id]; if (!l) throw new Error(`unknown chapter ${id}`);
  return (await l()).default;
}
