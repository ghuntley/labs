// Free-standing models that belong to the rebuilt sets.
import { model, instance } from '../gfx/kit.js';
// Outside the set that carries it, the first version stands in.
export const or = (id, make) => async (V, p) => (await make(V, p)) || { root: instance(await model(id)) };
