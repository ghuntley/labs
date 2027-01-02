// Lead characters. PLACEHOLDER: the cast owner replaces it, keeping this interface.
import { standIn } from '../app/standin.js';
export async function createCast(R) {
  return {
    async preload(refs) {},          // ['shrek', 'fiona:human']
    create(ref, o = {}) { return standIn(ref, o); },   // synchronous; o: { seed, hero }
    async ready() {}, trim() {},
  };
}
