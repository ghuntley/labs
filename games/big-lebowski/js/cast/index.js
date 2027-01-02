// The cast as the stage sees it.
import * as A from './actor.js';
import { Animal, loadAnimal } from './animal.js';
import { BUILT } from './manifest.js';
import { ROLES, MODELS, ANIMALS } from '../core/roster.js';
import { ONCE, GAITS } from '../core/moves.js';
import { propMesh } from '../gfx/view.js';
import { moveFor, known, acts } from './anim/animator.js';
import { isLegacy } from './anim/legacy.js';
import { sitTalk } from './anim/moods.js';

export { sitTalk };
export const POSES = A.POSES;
export const loadRig = A.loadRig, trimActors = A.trimActors;
const built = new Set(BUILT);

// The body that plays a model. One added later borrows its role's, or an extra of the same sex.
export function fileOf(model) {
  if (built.has(model)) return model;
  const role = MODELS[model] || model;
  if (built.has(role)) return role;
  const L = ROLES[role]?.sex === 'f' ? ['woman', 'woman2', 'patron2'] : ['man', 'man2', 'patron'];
  let h = 0; for (const c of String(model)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return L[h % L.length];
}
export const load = async model => {
  const f = fileOf(model);
  if (!ANIMALS.includes(f)) return A.loadActor(f);
  await A.loadRig(); return loadAnimal(f, A.castKit().ctx);
};
export function make(asset, model) {
  const animal = ANIMALS.includes(asset.id), f = animal ? new Animal(asset, model) : new A.Actor(asset, model);
  f.animal = animal; f.model = model; return f;
}
// The name to play for a move. One a scene has yet to define keeps its own name: its fallback plays until then.
export function resolve(name) { return name && moveFor(name) ? name : 'idle'; }
export const isOnce = name => ONCE.has(name);
// The upper-body overlay for a gesture made while seated. A scene may give a seated variant as `name` + 'S'.
export const seated = name => (isLegacy(name + 'S') || (name && known(name + 'S')) ? name + 'S' : resolve(name));

// The move for someone in conversation. Moves the acting layer performs for keep their name; others fall to the stage.
export function acting(f, want) { return f.an && !f.animal && want && acts(f.an, want) ? want : null; }

export function grip(f, name) {
  if (f.animal || !f.carry) return null;
  return f.carry(name, name ? propMesh(name, { shadow: false }) : null);
}
export const gait = name => (GAITS.includes(name) ? name : 'walk');
