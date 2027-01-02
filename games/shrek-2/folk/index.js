// Supporting characters, creatures, crowds and hand props. PLACEHOLDER: the folk owner replaces it.
import { standIn, standInProp, standInCrowd } from '../app/standin.js';
import { HAND_PROPS } from '../core/ids.js';
export async function createFolk(R) {
  return {
    async preload(refs) {},
    create(ref, o = {}) { return standIn(ref, o); },
    prop(id) { return HAND_PROPS.includes(id) ? standInProp(id) : null; },
    // o: { kind:'town'|'gala'|'mob'|'elves'|'guards'|'tavern', area:[x0,z0,x1,z1], y, mood, face }
    crowd(n, o = {}) { return standInCrowd(n, o); },
    async ready() {}, trim() {},
  };
}
