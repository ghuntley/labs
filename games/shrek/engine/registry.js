import * as swamp from '../realms/swamp/index.js';
import * as duloc from '../realms/duloc/index.js';
import * as wilds from '../realms/wilds/index.js';
import * as extra from '../play/modes.js';
import * as nature from '../nature/sets.js';
import base from './sets.js';

const all = [nature, swamp, duloc, wilds, extra];
export const SETS = Object.assign({}, base, ...all.map(m => m.sets || {}));
export const LOADERS = Object.assign({}, ...all.map(m => m.chapters || {}));
// Shared model factories: name -> () => import(...).then(m => (view, params) => Object3D)
export const MODELS = Object.assign({}, ...all.map(m => m.models || {}));
export async function loadChapter(id) { if (!LOADERS[id]) throw new Error(`unknown chapter ${id}`); return (await LOADERS[id]()).default; }
