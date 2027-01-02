import core from './sets.js';
import * as awakening from '../acts/awakening/index.js';
import * as training from '../acts/training/index.js';
import * as betrayal from '../acts/betrayal/index.js';
import * as rescue from '../acts/rescue/index.js';
import * as finale from '../acts/finale/index.js';
import * as extra from '../combat/modes.js';

const acts = [awakening, training, betrayal, rescue, finale, extra];
export const SETS = Object.assign({}, core, ...acts.map(a => a.sets));
export const LOADERS = Object.assign({ range: () => import('./range.js') }, ...acts.map(a => a.chapters));
export async function loadChapter(id) {
  const l = LOADERS[id]; if (!l) throw new Error(`unknown chapter ${id}`);
  const m = await l(); return m.default;
}
// Shared model factories: name -> async () => (V, params) => Object3D | Promise<Object3D>
export const MODELS = Object.assign({}, ...acts.map(a => a.models || {}));
