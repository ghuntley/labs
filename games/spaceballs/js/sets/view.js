// Views of the shared sets. Each is async (B, def) => ({ update?(dt, g), hooks?, props?, dispose?() }) or nothing.
import { sets as grey } from './grey.js';

// Each set's view loads on demand.
const lazy = f => async (B, def) => (await f()).default(B, def);

export const sets = {
  ...grey,
  desert: lazy(() => import('./desert.js')),
  space: lazy(() => import('./space.js')),
  rv: lazy(() => import('./rv.js')),
  bridge: lazy(() => import('./bridge.js')),
};
