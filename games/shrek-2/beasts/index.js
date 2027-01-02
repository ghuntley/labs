// Fairy-tale friends, creatures and hand props. PLACEHOLDER: the beasts owner replaces it.
import { standIn, standInProp } from '../app/standin.js';
import { HAND_PROPS } from '../core/ids.js';
export async function createBeasts(R) {
  return {
    async preload(refs) {},
    create(ref, o = {}) { return standIn(ref, o); },
    // o (optional): { char, look, height, socket } of the holder.
    prop(id, o = {}) { return HAND_PROPS.includes(id) ? standInProp(id) : null; },
    async ready() {}, trim() {},
  };
}
