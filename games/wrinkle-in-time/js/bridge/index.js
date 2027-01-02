// The one way from game code to rendering. Game code imports this module and nothing under gfx/.
// seams.js lists what each part must offer.
import * as THREE from '../gfx/three.js';
import { LegacyRenderer, QUALITY, LEVELS, rgb } from './renderer.js';
import { LegacyActors } from './actors.js';
import { LegacyEffects } from './effects.js';
import { LegacyScenery } from './scenery.js';
import { materials } from './materials.js';

export { THREE, QUALITY, LEVELS, rgb };
export { Speech } from './seams.js';

const BACKENDS = {
  legacy: {
    name: 'legacy', materials,
    prepare: async () => {},
    renderer: (canvas, level) => new LegacyRenderer(canvas, level),
    actors: R => new LegacyActors(R),
    effects: R => new LegacyEffects(R),
    scenery: (R, fx) => new LegacyScenery(R, fx),
  },
};
let active = BACKENDS.legacy;

// Anything slow that must happen before a renderer exists. o: { backend, level, fixed, comfort }
export async function prepare(canvas, o = {}) {
  active = BACKENDS[o.backend] || BACKENDS.legacy;
  await active.prepare(canvas, o);
  return active.name;
}

// Builds the parts for one canvas. Call after prepare().
export function createGraphics(canvas, level) {
  const R = active.renderer(canvas, level), fx = active.effects(R);
  return { R, fx, sc: active.scenery(R, fx), actors: active.actors(R), materials: active.materials };
}
