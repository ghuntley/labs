// Views of the shared models. Each factory returns { root, update?(dt, prop, V), dispose?() }.
import * as THREE from '../gfx/three.js';
import { models as M } from './index.js';
import { make as stub } from './stub.js';
import { loadModel } from './rig.js';
import { loadPack } from './surf.js';
import * as craft from './craft.js';

const lazy = (f, id) => async (V, p) => (await f())[id](V, p);
const maid = () => import('./maid.js');
const worlds = () => import('./planets.js');
const world = id => async (V, p) => (await worlds()).planet(id, V, p);

const MAKE = { eagle5: craft.eagle5, spaceball1: craft.spaceball1, mercedes: craft.mercedes, megamaid: lazy(maid, 'megamaid'), maidHead: lazy(maid, 'maidHead'),
  druidia: world('druidia'), vega: world('vega'), spaceballWorld: world('spaceballWorld') };
const FILES = { eagle5: ['eagle5'], spaceball1: ['spaceball1'], mercedes: ['mercedes'], megamaid: ['megamaid'], maidHead: ['maidHead'] };

export function preload(id) {
  if (['druidia', 'vega', 'spaceballWorld'].includes(id)) return worlds().then(w => w.loadWorld(id)).catch(e => console.warn(e.message));
  if (!FILES[id]) return null;
  return Promise.all([loadPack(), ...FILES[id].map(f => loadModel('fleet/' + f))]).catch(e => console.warn(e.message));
}

const fallback = id => async () => { const root = new THREE.Group(); const update = stub[id](root); return { root, update }; };
export const models = Object.fromEntries(Object.keys(M).map(id => [id, MAKE[id] || fallback(id)]));
