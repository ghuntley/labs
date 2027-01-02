import { PI, ghostPath, ramp, set, slab, toward } from '../../swamp/kit/build.js';
import gen from '../gen/passage.js';

// The way down from the tower: a landing, a long stair, an open bridge over lava, a torchlit gallery and a steep chute.
// Heights step down toward -Z.
const route = [[0, 24, 62], [0, 24, 52], [0, 16, 32], [0, 16, 20], [0, 16, -12], [0, 16, -40], [0, 4, -72], [0, 4, -86]];
const W = 5;
const cols = [];
for (let i = 1; i < route.length; i++) {
  const [x0, y0, z0] = route[i - 1], [x1, y1, z1] = route[i];
  if (y0 !== y1) cols.push(ramp(x0, y0, z0, x1, y1, z1, W + 1));
  else { const l = Math.hypot(x1 - x0, z1 - z0); cols.push(slab((x0 + x1) / 2, y0, (z0 + z1) / 2, W + 1, l, { yaw: Math.atan2(x1 - x0, z1 - z0), t: 1 })); }
}
// ghost rails follow the route
const side = k => route.map((p, i) => { const a = route[Math.max(0, i - 1)], b = route[Math.min(route.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz); return [p[0] - dz / l * W / 2 * k, p[2] + dx / l * W / 2 * k]; });
const A = side(1), B = side(-1);
cols.push(...ghostPath(A, { y: 0 }), ...ghostPath(B, { y: 0 }), ...ghostPath([A[0], B[0]], { y: 0 }), ...ghostPath([A.at(-1), B.at(-1)], { y: 0 }));
const m = {}; route.forEach((p, i) => { const a = route[Math.min(i, route.length - 2)], b = route[Math.min(i + 1, route.length - 1)]; m['p' + i] = [...p, toward(a[0], a[2], b[0], b[2])]; });
export default set('wilds-passage', {
  light: 'keep_dark', amb: 'keep', bounds: [-30, -20, -100, 30, 60, 70], floor: null, killY: -30, surface: 'stone', gen, layout: { route, W, lava: -12 },
  colliders: cols, water: [{ kind: 'lava', y: -12, area: [-60, -130, 60, 100] }],
  nature: { theme: 'dungeon', clutter: false },
  marks: { start: [0, 24, 58, PI], ...m, secret: [1.8, 16, -30] },
  emitters: [{ fx: 'embers', pos: [0, 10, 4], size: [20, 20, 24] }, { fx: 'dust_motes', pos: [0, 19, -28], size: [5, 5, 20] }],
  env: { interior: true, reverb: 'hall', under: { color: '#ff5a18', intensity: 1.4, height: 34, y: -12 }, floor: 0, fog: { density: 0.006 }, ambient: { sky: '#8090c8', ground: '#a05030', intensity: 1.3 }, exposure: 1.4, key: 0.11 },
  look: { glb: ['assets/wilds/passage.glb'] },
});
