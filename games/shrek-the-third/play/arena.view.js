import { TREES, BUSHES, POSTS, TENTS, COVER, LANES, EDGE, ground } from './arena.js';
import { rng, noise2 } from '../core/math.js';

const HUES = ['#a02a3a', '#2a4a90', '#c89a2a', '#3f7a2a'];
const at = (a, r) => [Math.sin(a) * r, 0, Math.cos(a) * r];

export async function build({ root, world, cast, variant, q }) {
  const r = rng(21), quiet = variant === 'title';
  const worn = (x, z) => { const d = Math.hypot(x, z) + noise2(x * 0.15, z * 0.15, 3) * 3; return quiet ? 0 : Math.max(0, Math.min(1, (9 - d) / 5)); };
  const track = (x, z) => { const d = Math.abs(Math.hypot(x, z) - 17) + noise2(x * 0.2, z * 0.2, 8) * 0.8; return variant === 'day' ? Math.max(0, Math.min(1, (2.6 - d) / 1.2)) : 0; };
  const t = world.terrain({ bounds: [-220, -220, 220, 220], height: ground, res: 128, seed: 4, layers: [
    'grass', { mat: 'meadow', noise: 0.5, noiseScale: 18, amount: 0.85 }, { mat: 'dirt', noise: 0.08, noiseScale: 9, amount: 0.6 },
    { mat: 'dirt', mask: (x, z) => Math.max(worn(x, z), track(x, z)), amount: 0.9 }, { mat: 'rock', slope: [34, 90], scale: 1.6 },
  ], paths: LANES.map(path => ({ path, width: 3.5 })) });
  root.add(t);
  if (quiet) {
    root.add(world.grass({ on: t, center: [0, 0, 0], radius: 16, kind: 'lawn', density: 1, flowers: 0.04 }));
    root.add(world.grass({ on: t, bounds: [-48, -48, 48, 48], kind: 'meadow', density: 0.7, mask: (x, z) => (Math.hypot(x, z) < 14 ? 0 : 1) }));
  } else root.add(world.grass({ on: t, bounds: [-48, -48, 48, 48], kind: 'grass', density: 0.8, mask: (x, z) => (Math.hypot(x, z) < EDGE ? 0.6 : 1) * (1 - Math.max(worn(x, z), track(x, z))) }));
  root.add(world.backdrop({ kind: 'village', radius: 420, castle: Math.PI + 0.08, seed: 6 }));

  const kinds = ['oak', 'oak', 'pine', 'birch', 'apple_tree'];
  for (const k of new Set(kinds)) root.add(world.scatter(k, TREES.filter((_, j) => kinds[j % 5] === k).map(([x, z, yaw, s]) => [x, ground(x, z) - 0.3, z, yaw, s * 1.25])));
  root.add(world.scatter('bush', BUSHES.filter((_, i) => i % 2), { height: ground }));
  root.add(world.scatter('flowers', BUSHES.filter((_, i) => !(i % 2)).map(([x, z, yaw, s]) => [x, ground(x, z), z, yaw, s * 1.6])));
  root.add(world.scatter('fern', TREES.slice(0, 50).map(([x, z, yaw, s]) => [x + 2, ground(x + 2, z + 1), z + 1, yaw, s * 1.5])));

  // Fence with four gateways.
  const fence = [], n = 48;
  for (let i = 0; i < n; i++) { if (i % 12 === 0) continue; const a = i / n * Math.PI * 2; fence.push([...at(a, EDGE), a, 1]); }
  root.add(world.scatter('fence', fence, { variant: 'rail' }));
  const put = (k, pos, yaw = 0, o) => { const p = world.prop(k, o); p.position.set(...pos); p.rotation.y = yaw; root.add(p); return p; };
  const dark = variant === 'dusk' || variant === 'night';
  POSTS.forEach(([x, , z, yaw], i) => {
    if (i % 2) put('brazier', [x * 0.97, 0, z * 0.97], yaw, { lit: dark || i % 4 === 1, light: dark ? 1 : 0.5 });
    else put('flag', [x * 1.02, 0, z * 1.02], yaw, { tint: HUES[(i / 2) % 4] });
  });
  TENTS.forEach(([x, z, yaw], i) => put('tent', [x, 0, z], yaw, { tint: HUES[i % 4], scale: 1.25 }));

  // Fair stalls and tournament clutter behind the fence.
  const bits = [];
  const add = (kind, a, d, o = {}) => bits.push({ kind, pos: at(a, d), yaw: a + Math.PI + (o.turn || 0), ...o });
  [0.8, 2.35, 3.92, 5.5].forEach((a, i) => {
    add('stall', a, 28.5, { variant: ['fruit', 'bread', 'pottery', 'cloth'][i] });
    add('c_crates', a + 0.1, 29.5); add('c_kegs', a - 0.1, 29); add('weapon_rack', a + 0.16, 27);
  });
  [0.25, 1.35, 1.8, 2.9, 3.4, 4.45, 4.95, 6.05].forEach((a, i) => {
    add(['dummy', 'target', 'haybale', 'wagon', 'c_sacks', 'bench', 'c_produce', 'cart'][i], a, 29.5, { turn: r.range(-0.5, 0.5) });
    add('c_straw', a + 0.05, 26.5); add('balloons', a - 0.06, 27.5);
  });
  for (const [x, z, k, v] of COVER) add(k, 0, 0, { pos: [x, 0, z], yaw: 0, variant: v, scale: k === 'boulder' ? 0.7 : 1 });
  for (let i = 0; i < 14; i++) { const a = r.range(0, 6.28), d = r.range(40, 70), [x, , z] = at(a, d); bits.push({ kind: i % 2 ? 'boulder' : 'rocks', pos: [x, ground(x, z) - 0.2, z], yaw: a, scale: r.range(0.8, 1.8) }); }
  root.add(world.batch(bits));
  const decals = [];
  for (let i = 0; i < (quiet ? 0 : 16); i++) decals.push({ kind: ['scuff', 'straw', 'dirt', 'footprints', 'petals'][i % 5], pos: at(r.range(0, 6.28), r.range(2, 19)), size: r.range(1.5, 3.5), rot: r.range(0, 6.28), opacity: 0.7 });
  if (decals.length) root.add(world.decals(decals));

  // Spectators along the fence cheer whenever someone is knocked flat.
  let crowd = null, cheer = 0, kos = 0;
  if (!quiet && (q.crowd ?? 1) > 0.25) {
    const spots = [];
    for (let i = 0; i < 70; i++) { const a = r.range(0, 6.28); if (Math.abs(Math.sin(a * 2)) < 0.2) continue; spots.push([...at(a, EDGE + r.range(1.2, 3.6)), a + Math.PI]); }
    crowd = cast.crowd(spots.length, { kind: 'townsfolk', anim: 'idle', spots, seed: 7 });
    if (crowd) root.add(crowd.object);
  }
  return {
    update(dt, rdt, g) {
      if (!crowd) return;
      if (g.stats.kos > kos || g.ui.activity) { if (cheer <= 0) crowd.play('cheer'); cheer = 2.5; }
      kos = g.stats.kos;
      if (cheer > 0 && (cheer -= dt) <= 0) crowd.play('idle');
      crowd.update(dt);
    },
    dispose() { crowd?.dispose(); },
  };
}
