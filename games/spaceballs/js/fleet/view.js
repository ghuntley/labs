// Views of the shared models. Each factory returns { root, update?(dt, prop, V), dispose?() }.
import { loadModel } from './rig.js';
import { loadPack } from './surf.js';
import * as craft from './craft.js';
import * as props from './props.js';

const lazy = (f, id) => async (V, p) => (await f())[id](V, p);
const maid = () => import('./maid.js');
const worlds = () => import('./planets.js');
const beasts = () => import('./beasts.js');
const world = id => async (V, p) => (await worlds()).planet(id, V, p);
const WORLDS = ['druidia', 'vega', 'spaceballWorld'];

export const models = {
  eagle5: craft.eagle5, spaceball1: craft.spaceball1, mercedes: craft.mercedes, cruiser: craft.cruiser, pod: craft.pod, fighter: craft.fighter,
  megamaid: lazy(maid, 'megamaid'), maidHead: lazy(maid, 'maidHead'),
  comb: props.comb, luggage: props.luggage, trunk: props.trunk, cart: props.cart, merch: props.merch,
  statue: lazy(beasts, 'statue'), horse: lazy(beasts, 'horse'),
  ...Object.fromEntries(WORLDS.map(id => [id, world(id)])),
};

export function preload(id) {
  if (WORLDS.includes(id)) return worlds().then(w => w.loadWorld(id)).catch(e => console.warn(e.message));
  if (!models[id]) return null;
  return Promise.all([loadPack(), loadModel('fleet/' + id)]).catch(e => console.warn(e.message));
}
