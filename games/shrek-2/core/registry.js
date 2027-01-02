import core from './stages.js';
import * as arrival from '../acts/arrival/index.js';
import * as potion from '../acts/potion/index.js';
import * as ball from '../acts/ball/index.js';
import * as modes from '../play/modes.js';
const all = [arrival, potion, ball, modes];
export const STAGES = Object.assign({}, core, ...all.map(a => a.stages));
export const LOADERS = Object.assign({ trial: () => import('./trial.js') }, ...all.map(a => a.chapters));
// Shared model factories from acts: name -> () => Promise<(V, params) => Object3D>
export const ACT_MODELS = Object.assign({}, ...all.map(a => a.models || {}));
export async function loadChapter(id) { const l = LOADERS[id]; if (!l) throw new Error(`unknown chapter ${id}`); return (await l()).default; }
