import { MEADOW_TREES } from '../core/sets.js';
export async function build({ root, world }) {
  root.add(world.terrain({ bounds: [-150, -150, 150, 150], res: 8, mat: 'grass' }));
  root.add(world.scatter('oak', MEADOW_TREES.map(([x, z, r, s]) => [x, 0, z, r, s])));
  const put = (k, x, z, o) => { const p = world.prop(k, o); p.position.set(x, 0, z); root.add(p); };
  put('log', 9, 6); put('boulder', -9, 8); put('castle_far', 30, 260);
  return {};
}
