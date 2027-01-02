import core from './stages.js';
import * as arrival from '../acts/arrival/index.js';
import * as potion from '../acts/potion/index.js';
import * as ball from '../acts/ball/index.js';
import * as modes from '../play/modes.js';
const all = [arrival, potion, ball, modes];
export const STAGES = Object.assign({}, core, ...all.map(a => a.stages));
export const LOADERS = Object.assign({ trial: () => import('./trial.js'), rumble: async () => ({ default: new (await import('./rumble.js')).Rumble().chapter() }) }, ...all.map(a => a.chapters));
// Shared model factories from acts: name -> () => Promise<(V, params) => Object3D>
export const ACT_MODELS = Object.assign({}, ...all.map(a => a.models || {}));
// Automated tests swap every story chapter for the fixed course.
export const fixture = { on: false };
export async function loadChapter(id) {
  if (fixture.on && !['trial', 'rumble'].includes(id) && LOADERS[id]) return { ...(await import('./trial.js')).default, id, mode: false };
  const l = LOADERS[id]; if (!l) throw new Error(`unknown chapter ${id}`); return (await l()).default; }
