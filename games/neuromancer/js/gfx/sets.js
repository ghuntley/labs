// Builds the set for a scene from its baked world.
import { loadModels } from './models.js';
import { hasWorld } from './world/world.js';
import { buildWorldSet } from './world/set.js';

export async function buildSet(id, variant, R) {
  await loadModels();
  return buildWorldSet(R, id, hasWorld(id, variant) ? variant : '');
}
