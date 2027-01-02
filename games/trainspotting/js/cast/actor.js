// Skinned characters. Appearance lives in skin.js, movement in anim.js, expression in face.js and animals in beast.js.
import { loadRig, Actor } from './anim.js';
import { loadActor } from './skin.js';
export * from './anim.js';
export * from './beast.js';
export { actorQuality, actorLight, trimActors, loadActor, crowdDetail } from './skin.js';
export async function makeActor(id) { await loadRig(); return new Actor(await loadActor(id), id); }
