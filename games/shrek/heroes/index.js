// Characters. PLACEHOLDER: the heroes owner replaces this. See app/standin.js for the Figure interface.
import { standIn } from '../app/standin.js';

export async function createCast(R, cast) {
  return {
    async preload(ids) {},
    create: (id, o) => standIn(id, o),   // id is 'name' or 'name:costume'; o: { seed, hero }
    async ready() {},
    trim() {},
  };
}
