// Supporting humanoid characters and crowds. PLACEHOLDER: the folk owner replaces it.
import { standIn, standInCrowd } from '../app/standin.js';
export async function createFolk(R) {
  return {
    async preload(refs) {},
    create(ref, o = {}) { return standIn(ref, o); },
    // o: { kind:'town'|'gala'|'mob'|'elves'|'guards'|'tavern', area:[x0,z0,x1,z1], y, mood, face }
    crowd(n, o = {}) { return standInCrowd(n, o); },
    async ready() {}, trim() {},
  };
}
