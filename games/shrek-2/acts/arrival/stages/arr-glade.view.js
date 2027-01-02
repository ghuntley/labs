import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, placeAll, many } from '../art/stage.js';
import { terrain, sky, range, treeline } from '../art/land.js';
import { plant, scatter, leaves } from '../art/flora.js';
import { standIn, halos, motes, shaft, Decals } from '../art/dress.js';
import { terrain as H, TREES } from './arr-glade.js';
import { rectOut } from '../lib/geo.js';
import { smooth, fbm } from '../../../core/math.js';

export async function build(ctx) {
  const S = await setup(ctx, ['arr-glade', 'wilds']), W = S.kits[1], r = S.rand;
  placeAll(S.kit, S.root);
  await sky(S);
  const n2 = (x, z) => fbm(x / 5, z / 5, 2, 3) - 0.5;
  const dirt = (x, z) => Math.max(1 - smooth((Math.hypot(x, z - 59) - 7 + n2(x, z) * 4) / 3), 0.75 * (1 - smooth((Math.hypot(x, z + 59) - 3 + n2(x, z) * 8) / 5)));
  const wood = (x, z) => smooth(rectOut(x, z, -26, -32, 26, 32) / 8);
  await terrain(S, { bounds: [-500, -500, 500, 500], focus: [-70, -110, 70, 105], cell: 1.5, height: H,
    layers: [{ set: 'grass', color: '#6e9a3a', scale: 5 }, { set: 'dirt', color: '#8a6c4c', scale: 4 }, { set: 'forest_floor', color: '#6a6a40', scale: 5 }],
    splat: (x, z) => [dirt(x, z), wood(x, z) * (1 - dirt(x, z)) * (0.6 + n2(x, z))] });
  range(S, { r: 450, depth: 250, h: 130, color: '#5a7a70', base: '#4a6a40', sharp: 1.2 });
  treeline(S, { r: 170, h: 28, y: 8, color: '#34502a', top: '#5a7a38' });

  const oak = [], birch = [];
  TREES.slice(1).forEach(([x, z, rad], i) => (z < -35 && i % 4 === 0 ? birch : oak).push([x, H(x, z), z, 0.8 + rad * 0.9]));
  const inner = p => Math.abs(p[0]) < 40 && p[2] > -85 && p[2] < 80;
  await plant(S, 'oak', oak.filter(inner)); await plant(S, 'oak', oak.filter(p => !inner(p)), { lo: true, shadow: false }); await plant(S, 'birch', birch);
  await plant(S, 'oak', scatter(S, 120, [-160, -170, 160, 170], (x, z) => Math.abs(x) > 60 || z < -100 || z > 95, { s: [1.4, 2.2] }), { lo: true, shadow: false });
  await leaves(S, ({ L, V3, lin, canopy }) => {
    const blobs = [[V3(0, 13, -70), 5], [V3(0, 9.5, -62), 3], [V3(1, 9, -66), 3]];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 2; blobs.push([V3(Math.cos(a) * 6, 12.5 + (i % 2), -70 + Math.sin(a) * 6), 3.4]); }
    canopy(L, r, blobs, V3(0, 11, -68), lin('#6a9a3a'), S.n(16, 6), 'leaf', 8);
  });

  const open = (x, z) => dirt(x, z) < 0.3 && Math.hypot(x, z + 59) > 10;
  S.cover('daisies', [-30, -34, 30, 34], { density: 0.5, max: 2000, scale: 1.3, clump: 0.5, range: 45 });
  S.cover('grass', [-30, -34, 30, 34], { density: 0.6, max: 2500 });
  S.cover('flowers', [-30, -34, 30, 34], { count: 500 });
  await plant(S, 'flowers', scatter(S, 250, [-40, -40, 40, 40], (x, z) => rectOut(x, z, -40, -36, 40, 36) === 0, { s: [1, 1.8] }));
  S.cover('ferns', [-30, -90, 30, 85], { mask: (x, z) => Math.abs(z) > 38 && open(x, z), density: 0.3, max: 1000 });
  S.cover('grass', [-25, -85, 25, -40], { mask: open, density: 0.4, max: 1200 });
  await plant(S, 'fern', scatter(S, 250, [-35, -90, 35, 85], (x, z) => Math.abs(z) > 40 && open(x, z), { s: [1, 2] }));
  await plant(S, 'bush', scatter(S, 60, [-50, -95, 50, 90], (x, z) => rectOut(x, z, -24, -32, 24, 32) > 0 && Math.hypot(x, z - 60) > 12 && Math.hypot(x, z + 60) > 14 && Math.abs(x) > 6, { s: [1, 2] }), { lo: true });
  const at = (x, z, yaw = 0, s = 1) => [x, H(x, z) - 0.2, z, yaw, s];
  many(S, 'lib_mossrock', [at(-9, 52, 1, 1.5), at(10, 64, 2), at(-27, 10, 0, 2), at(28, -15, 1, 2.5), at(-26, -22, 3, 1.5), at(14, -72, 0, 2)], { kit: W });
  many(S, 'lib_log', [at(-8, 66, 0.6), at(13, -56, 1.4), at(-26, 0, 1.2, 1.3)], { kit: W });
  many(S, 'lib_shrooms', [at(-10, 60), at(9, 68), at(-13, -60), at(8, -73), at(-6, -74)], { kit: W });
  many(S, 'lib_cottage0', [at(-70, -60, 0.8, 1.2), at(75, 20, -1.4, 1.2)], { kit: W });

  // forge glow
  S.light([0, 1.2, 57.5], '#ff7a30', 25, 12, { flicker: 0.3, always: true });
  halos(S, [[0, 0.9, 56.6, 1.8, '#ff7a30'], [0, 3, 55, 1.2, '#ff7a30']], { k: 0.4, flicker: 0.2 });
  motes(S, { n: 60, center: [0, 3, 55.5], size: [2, 4, 2], color: '#ff8a30', px: 0.05, vel: [0.1, 1.5, 0], wobble: 0.4, k: 1.5 });
  for (const [x, z] of [[-5, -58], [5, -62], [0, -55], [-4, 62], [5, 60]]) shaft(S, [x + 8, 14, z + 6], [x, 0, z], 1, 2.5, '#fff0c0', 0.05);

  // rope from the limb to the net while it hangs
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#a08a60', roughness: 1 }));
  rope.userData.own = rope.userData.ownMat = true; rope.visible = false; S.add(rope);
  const top = new THREE.Vector3(0, 7.2, -64), d = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  S.tick((dt, t, g) => {
    const n = g.props.get('net'); rope.visible = !!n && n.pos[1] > 0.3; if (!rope.visible) return;
    rope.position.set(n.pos[0], n.pos[1] + 2.3, n.pos[2]); d.subVectors(top, rope.position); rope.scale.y = d.length(); rope.quaternion.setFromUnitVectors(Y, d.normalize());
  });
  const D = new Decals(); D.add('scorch', [0, 0.02, 57], 4, 4, 'up', 0, 0.6).add('shadow', [0, 0.02, 55], 5, 5, 'up', 0, 0.5).add('shadow', [0, 0.02, -70], 8, 8, 'up', 0, 0.5);
  for (let i = 0; i < 10; i++) D.add('leaves', [r.range(-10, 10), 0.02, r.range(-70, -50)], 3, 3, 'up', i, 0.6);
  await D.build(S);
  await standIn(S);
  return done(S, { cache: true });
}
