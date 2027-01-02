import { TREES, BUSHES, POSTS, TENTS, COVER } from './arena.js';
export async function build({ root, world, R, fx, variant }) {
  const h = (x, z) => { const d = Math.hypot(x, z); return d < 34 ? 0 : Math.min(30, (d - 34) * 0.25) * (0.6 + 0.4 * Math.sin(x * 0.05) * Math.cos(z * 0.04)); };
  root.add(world.terrain({ bounds: [-200, -200, 200, 200], height: h, res: 96, mat: 'meadow' }));
  const kinds = ['oak', 'oak', 'pine', 'birch'];
  kinds.forEach((k, i) => { if (i !== 1) root.add(world.scatter(k, TREES.filter((_, j) => kinds[j % 4] === k).map(([x, z, r, s]) => [x, h(x, z) - 0.2, z, r, s * 1.2]))); });
  root.add(world.scatter('bush', BUSHES.filter((_, i) => i % 2).map(([x, z, r, s]) => [x, 0, z, r, s])));
  root.add(world.scatter('flowers', BUSHES.filter((_, i) => !(i % 2)).map(([x, z, r, s]) => [x, 0, z, r, s * 1.5])));
  root.add(world.grass({ bounds: [-40, -40, 40, 40], height: h, kind: 'meadow', density: 0.8, mask: (x, z) => (Math.hypot(x, z) < 12 ? 0.35 : 1) }));
  root.add(world.backdrop({ kind: 'hills', radius: 400 }));
  const put = (k, x, z, yaw = 0, o) => { const p = world.prop(k, o); p.position.set(x, 0, z); p.rotation.y = yaw; root.add(p); return p; };
  const fence = []; for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2; if (i % 11 === 0) continue; fence.push([Math.sin(a) * 23.5, 0, Math.cos(a) * 23.5, a, 1.1]); }
  root.add(world.scatter('fence', fence));
  POSTS.forEach(([x, , z, yaw], i) => {
    if (i % 2) { put('brazier', x, z); fx.emit('torch', { pos: [x, 1.35, z], scale: 1.4 }); if (i % 4 === 1) R.addLight({ pos: [x, 2.5, z], color: '#ffb060', intensity: variant === 'night' ? 30 : 12, range: 16, flicker: 0.3 }); }
    else put('flag', x, z, yaw, { tint: i % 4 ? '#3f7a2a' : '#a02a3a' });
  });
  TENTS.forEach(([x, z, yaw], i) => put('tent', x, z, yaw, { tint: ['#a02a3a', '#2a4a90', '#c89a2a', '#3f7a2a'][i], scale: 1.3 }));
  for (const [x, z, k] of COVER) put(k, x, z);
  put('castle_far', 60, 330, Math.PI);
  return {};
}
