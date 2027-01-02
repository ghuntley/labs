// Dressing for the long roads of the ride and the journey.
import * as THREE from '../../../vendor/three.module.min.js';
import { many, part, xf, instances } from './stage.js';
import { terrain, range, treeline, moon } from './land.js';
import { plant } from './flora.js';
import { put, halos, shaft } from './dress.js';
import { rng, smooth, fbm } from '../../../core/math.js';

// Helpers bound to one road. `clear` lists [z0, z1, side] stretches kept free of tall things for side-on cameras.
export function roadside(S, r, o = {}) {
  const H = r.terrain, R = rng(o.seed || 7), zA = r.z1 - 60, zB = r.z0 + 50, clear = o.clear || [];
  const free = (x, z) => !clear.some(([a, b, s]) => z > a && z < b && Math.sign(x - r.X(z)) === Math.sign(s) && Math.abs(x - r.X(z)) < Math.abs(s));
  // Points beside the road between `near` and `far` metres from its edge.
  const along = (n, near, far, s = [0.8, 1.2], q = {}) => {
    const out = []; n = S.n(n, 0);
    for (let i = 0; i < n * 4 && out.length < n; i++) {
      const z = R.range(q.z0 ?? zA, q.z1 ?? zB), side = q.side || (R() < 0.5 ? -1 : 1), off = r.half + near + (far - near) * (R() ** (q.bias || 1)), x = r.X(z) + side * off;
      if (!q.low && !free(x, z)) continue; if (q.ok && !q.ok(x, z, off)) continue;
      out.push([x, H(x, z) - (q.sink || 0), z, R.range(s[0], s[1]), q.yaw ? q.yaw(side, z) : R() * 6.283]);
    }
    return out;
  };
  const props = (name, list, q) => many(S, 'lib_' + name, list.map(([x, y, z, s, yaw]) => [x, y, z, yaw, s]), q);
  const path = (step = 6, a = zA, b = zB) => { const p = []; for (let z = b; z >= a; z -= step) p.push([r.X(z), z]); return p; };
  const edge = (x, z) => Math.abs(r.off(x, z)) - r.half;
  // Trees: detailed near the road, cheap further out.
  const woods = async (kind, n, near, far, s, q = {}) => {
    const mid = q.mid ?? near + 14;
    await plant(S, kind, along(Math.round(n * 0.35), near, mid, s, { sink: 0.3, ...q }), { tint: q.tint, variants: 3 });
    await plant(S, kind, along(Math.round(n * 0.65), mid, far, [s[0] * 1.1, s[1] * 1.3], { sink: 0.5, ...q }), { tint: q.tint, lo: true, shadow: false, variants: 2 });
  };
  const ground = (layers, q = {}) => terrain(S, { bounds: [-700, zA - 700, 700, zB + 500], focus: [-90, zA, 90, zB], cell: 2.5, height: H, layers, splatRes: 0.8,
    splat: (x, z, y, ny) => { const e = edge(x, z) + (fbm(x / 4, z / 4, 2, 5) - 0.5) * 2.5; return [q.road ? q.road(x, z, e) : 1 - smooth((e + 0.8) / 1.6), q.third ? q.third(x, z, y, ny, e) : smooth((0.82 - ny) * 5), 0.88 + 0.24 * fbm(x / 20, z / 20, 2, 1)]; }, ...q.more });
  const cover = (kind, q = {}) => S.cover(kind, [-45, zA + 40, 45, zB - 30], { height: H, mask: (x, z) => { const e = edge(x, z); return e > (q.from ?? 0.5) && e < (q.to ?? 22); }, range: 60, ...q });
  // A run of 6 m wall or fence pieces following the road.
  const run = (name, off, a, b, gap = 0) => {
    const list = [];
    for (let z = b; z > a; z -= 5.8) {
      if (gap && Math.floor(z / 30) % gap === 0) continue;
      const x0 = r.X(z) + off, x1 = r.X(z - 5.8) + off, y0 = H(x0, z), y1 = H(x1, z - 5.8);
      list.push(xf((x0 + x1) / 2, (y0 + y1) / 2, z - 2.9, Math.atan2(x0 - x1, 5.8), 1, Math.atan2(y1 - y0, 5.8)));
    }
    return list;
  };
  return { H, R, zA, zB, along, props, path, edge, woods, ground, cover, run, free };
}

export async function forestRoad(S, r, o) {
  const D = roadside(S, r, o);
  await D.ground([{ set: 'forest_floor', color: '#5a6a40', scale: 5 }, { set: 'dirt', color: '#6a6a58', scale: 5 }, { set: 'moss', color: '#4a7a48', scale: 6 }], { third: (x, z, y, ny, e) => (e > 2 ? fbm(x / 14, z / 14, 3, 7) * 1.5 - 0.2 : 0) });
  await D.woods('swamp', 180, 2.5, 70, [1, 1.7], { tint: '#90c0b0' });
  await D.woods('oak', 120, 4, 60, [1.3, 2.2], { tint: '#88b8a8' });
  await plant(S, 'fern', D.along(500, 0.5, 25, [1, 2.2], { low: 1 }), { tint: '#a8c8a8' });
  await plant(S, 'bush', D.along(80, 3, 30, [1, 2]), { lo: true, tint: '#90b0a0' });
  D.props('mossrock', D.along(30, 2, 25, [0.6, 1.8], { sink: 0.4 }));
  D.props('log', D.along(14, 4, 20, [0.8, 1.4]));
  D.props('stump', D.along(12, 2, 15, [0.8, 1.5]));
  D.props('shrooms', D.along(30, 0.8, 10, [1, 1.8], { low: 1 }));
  D.cover('ferns', { density: 0.4, max: 1500 }); D.cover('grass', { density: 0.3, max: 1200, color: '#5a8a60' });
  for (let z = 0; z > -260; z -= 32) { const x = r.X(z); shaft(S, [x + 16, 24, z - 12], [x, 0, z], 1.5, 4, '#c8f0ff', 0.06); }
  treeline(S, { r: 260, h: 40, center: [0, -130], color: '#2a4a48', top: '#3a6a68' });
}

export async function snowRoad(S, r, o) {
  const D = roadside(S, r, o);
  await D.ground([{ set: 'snow', color: '#e8eef8', scale: 6 }, { set: 'snow', color: '#c8ccd8', scale: 4 }, { set: 'rock', color: '#5e6270', scale: 10 }], { third: (x, z, y, ny, e) => (e > 3 ? smooth((0.86 - ny) * 5) : 0) });
  D.props('snowrock', D.along(50, 1.5, 30, [0.6, 2.2], { sink: 0.5 }));
  D.props('crag', D.along(26, 20, 70, [0.8, 2], { sink: 2 }), { shadow: false });
  if (o.ledge) {
    await plant(S, 'snowpine', D.along(160, 30, 90, [1.5, 2.5], { side: 1 }), { lo: true, shadow: false });
    await plant(S, 'dead', D.along(14, 2, 8, [0.7, 1.1], { side: -1 }));
    D.props('cairn', D.along(14, 0.6, 1, [0.8, 1.1], { side: 1 }));
    range(S, { r: 500, depth: 300, h: 320, y: -60, center: [0, -150], color: '#6a7488', base: '#8a94a8', snow: '#f0f4ff', snowAt: 0.35, sharp: 1.8 });
  } else {
    await D.woods('snowpine', 90, 6, 60, [0.8, 1.4]);
    await plant(S, 'dead', D.along(20, 2, 12, [0.8, 1.3]));
    range(S, { r: 450, depth: 300, h: 260, y: 0, center: [0, -130], color: '#6a7488', base: '#8a94a8', snow: '#f0f4ff', snowAt: 0.3, sharp: 1.8 });
  }
}

export async function desertRoad(S, r, o) {
  const D = roadside(S, r, o);
  await D.ground([{ set: 'sand', color: '#d8a060', scale: 8 }, { set: 'sand', color: '#c08850', scale: 5 }, { set: 'sandstone', color: '#b87040', scale: 10 }]);
  const west = (x, z) => x > r.X(z) || z < -260 || z > 60;
  D.props('mesa', D.along(14, 120, 320, [0.8, 2], { sink: 3, z0: -600, z1: 150, ok: west }), { shadow: false });
  D.props('cactus', D.along(40, 3, 50, [0.7, 1.5], { ok: west }));
  D.props('rock1', D.along(30, 2, 40, [0.5, 2], { sink: 0.4, ok: west }));
  D.props('bones', D.along(5, 3, 12, [0.8, 1.3], { ok: west }));
  await plant(S, 'dead', D.along(10, 4, 30, [0.6, 1], { ok: west }));
  D.cover('drygrass', { density: 0.08, max: 600, mask: (x, z) => x > r.X(z) + r.half });
  range(S, { r: 700, depth: 300, h: 120, y: -10, center: [0, -130], color: '#a06a50', base: '#c08a58', sharp: 1.2, a0: -2.4, a1: 2.4 });
  // A huge sun on the horizon that gives way to the moon.
  const sun = await moon(S, [0, 0, 0], 110, { sun: true, color: '#fff4d0', halo: 'rgba(255,200,110,0.7)' }), mn = await moon(S, [0, 0, 0], 90, { color: '#e0e8ff' });
  let t = 0; mn.material.opacity = 0;
  for (const d of [sun, mn]) d.onBeforeRender = (rr, sc, cam) => { d.position.set(cam.position.x - 600, cam.position.y + (d === sun ? 60 - t * 160 : -80 + t * 160), cam.position.z); d.updateMatrixWorld(); };
  S.tick((dt, _, g) => { t = g.lighting === 'night' ? Math.min(1, t + dt / 5) : 0; sun.material.opacity = 1 - t; mn.material.opacity = t; sun.visible = t < 1; mn.visible = t > 0; });
}

export async function countryRoad(S, r, o) {
  const D = roadside(S, r, o), { H } = D;
  await D.ground([{ set: 'grass', color: '#6e9a3c', scale: 6 }, { set: 'dirt', color: '#a88a60', scale: 5 }, { set: 'grass_dry', color: '#b0a050', scale: 8 }],
    { third: (x, z, y, ny, e) => (e > 8 ? smooth((fbm(x / 50, z / 50, 2, 21) - 0.55) * 6) : 0) });
  S.add(instances(S.kit, 'lib_wall', [...D.run('wall', -r.half - 2.2, -290, -20, 4), ...D.run('wall', r.half + 2.6, -160, -60)]));
  S.add(instances(S.kit, 'lib_fence', [...D.run('fence', r.half + 2.6, -50, 0), ...D.run('fence', r.half + 2.6, -300, -250)]));
  await D.woods('oak', 110, 9, 90, [1, 1.8], { ok: (x, z) => fbm(x / 40, z / 40, 2, 3) > 0.42 });
  await plant(S, 'birch', D.along(20, 6, 30, [0.9, 1.3]));
  await plant(S, 'bush', D.along(70, 3.5, 30, [0.8, 1.6]), { lo: true });
  const spot = (z, off, s = 1, yaw) => { const x = r.X(z) + off; return [x, H(x, z) - 0.2, z, s, yaw ?? (off > 0 ? -Math.PI / 2 + 0.5 : Math.PI / 2 - 0.5)]; };
  D.props('cottage0', [spot(-40, 24), spot(-120, -28), spot(-270, 26)]);
  D.props('cottage1', [spot(-75, -30), spot(-150, 30)]);
  D.props('barn', [spot(-95, 34, 1, -1), spot(-250, -34)]);
  D.props('well', [spot(-48, 15)]); D.props('cart', [spot(-128, -14, 1, 0.6), spot(-30, -13, 1, 2)]);
  D.props('hay', D.along(22, 6, 40, [0.8, 1.3], { sink: 0.2 }));
  D.props('rock0', D.along(16, 4, 30, [0.5, 1.2], { sink: 0.4 }));
  for (const [z, off] of [[-180, -60], [-60, 70], [-330, 40]]) {
    const [x, y] = spot(z, off), yaw = off > 0 ? -0.6 : 0.6;
    put(S, part(S.kit, 'lib_mill'), x, y, z, yaw, 1.4);
    const hub = put(S, new THREE.Group(), x + Math.sin(yaw) * 3.6, y + 14.5, z + Math.cos(yaw) * 3.6, yaw, 1.4), s = part(S.kit, 'lib_sails'); hub.add(s);
    S.tick(dt => { s.rotation.z += dt * 0.5; });
  }
  D.cover('grass', { density: 0.5, max: 2500 }); D.cover('flowers', { count: 900 }); D.cover('daisies', { count: 700 });
  S.cover('wheat', [-80, -280, 80, 0], { height: H, mask: (x, z) => D.edge(x, z) > 10 && fbm(x / 50, z / 50, 2, 21) > 0.6, density: 0.5, max: 1500, range: 80 });
  await plant(S, 'pine', D.along(160, 90, 160, [1.6, 2.4], { z0: -420 }), { lo: true, shadow: false });
  treeline(S, { r: 330, h: 30, y: 0, center: [0, -150], color: '#2e4a2a', top: '#4a6a34' });
  range(S, { r: 650, depth: 350, h: 300, y: -10, center: [0, -150], color: '#6a7488', base: '#4a6a50', snow: '#f4f6ff', snowAt: 0.45, sharp: 1.7, seed: 12 });
  put(S, part(S.kit, 'lib_farcastle'), -160, H(-160, -480) - 4, -480, 0.3, 1.5);
}

export async function rainRoad(S, r, o) {
  const D = roadside(S, r, o);
  await D.ground([{ set: 'dirt', color: '#5a5048', scale: 6 }, { set: 'mud', color: '#5a4a3c', scale: 5, rough: 0.4 }, { set: 'rock', color: '#5a5a64', scale: 10 }], { third: (x, z, y, ny, e) => (e > 2 ? 0.4 + smooth((0.95 - ny) * 6) : 0) });
  D.props('crag', D.along(30, 14, 50, [0.6, 1.4], { sink: 3, side: -1 }));
  D.props('rock2', D.along(60, 1.5, 25, [0.6, 2.4], { sink: 0.5 }));
  await D.woods('pine', 120, 5, 60, [0.9, 1.5], { tint: '#a0b0b0' });
  await plant(S, 'dead', D.along(16, 2, 10, [0.8, 1.2]));
  const lamps = []; for (let z = -10; z > -250; z -= 40) { const x = r.X(z) - r.half - 1.5; lamps.push([x, D.H(x, z), z, 1, 0]); }
  D.props('lamp', lamps); halos(S, lamps.map(([x, y, z]) => [x + 0.6, y + 2.6, z, 1.6]), { k: 0.5 });
  for (const [x, y, z] of lamps) S.light([x + 0.8, y + 2.6, z], '#ffb060', 25, 16, { flicker: 0.2 });
  D.cover('weeds', { density: 0.2, max: 500 });
  range(S, { r: 450, depth: 300, h: 280, y: 0, center: [0, -130], color: '#4a4c5a', base: '#3a3c48', sharp: 1.8 });
}
