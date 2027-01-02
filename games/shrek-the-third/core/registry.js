import core from './sets.js';
import * as crown from '../story/crown/index.js';
import * as quest from '../story/quest/index.js';
import * as extra from '../play/modes.js';

export const PARTS = { crown, quest, play: extra };
const parts = Object.values(PARTS);
export const SETS = Object.assign({}, core, ...parts.map(a => a.sets || {}));
export const LOADERS = Object.assign({ meadow: () => import('./meadow.js') }, ...parts.map(a => a.chapters || {}));
export async function loadChapter(id) { const l = LOADERS[id]; if (!l) throw new Error(`unknown chapter ${id}`); return (await l()).default; }
// Shared model factories: name -> async () => (V, params) => Object3D
export const MODELS = Object.assign({}, ...parts.map(a => a.models || {}));
