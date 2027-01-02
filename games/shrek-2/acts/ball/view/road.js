// The back road from the crooked woods to the city.
import { setup, done, instances, halos, THREE, smooth } from './base.js';
import { roadX, roadY, openness, terrain, TREES, SITES, FIELDS, field } from '../stages/road.js';

export async function build(ctx) {
  const S = await setup(ctx, 'road'), { R, rand } = S, dens = 0.5 + 0.5 * (ctx.q.density ?? 1);
  const line = (z0, z1, step = 8) => { const o = []; for (let z = z0; z >= z1; z -= step) o.push([roadX(z), z]); return o; };
  const off = (x, z) => Math.abs(x - roadX(z));
  const wob = (x, z) => 0.8 * Math.sin(z * 0.31 + x * 0.2) + 0.5 * Math.sin(z * 0.83);
  S.add(R.terrain({ bounds: [-110, -310, 110, 300], height: terrain, cell: 3, extend: 500,
    outer: (x, z, d) => (z < -300 ? Math.min(terrain(x, -300), roadY(-300)) - 6 + Math.max(0, -z - 300) * 0.1 : terrain(x, z) + Math.min(70, d * 0.2)),
    layers: [{ material: 'grass', tint: '#6a7a38', scale: 1.5 },
      { material: 'forest_floor', tint: '#5a5040', mask: (x, z) => 1 - smooth((openness(z) - 0.2 + 0.15 * Math.sin(x * 0.2)) / 0.5) },
      { material: 'grass_dry', tint: '#b09a50', mask: (x, z) => (field(x, z) ? 1 : 0), soft: 2 },
      { material: 'dirt', tint: '#8a7058', mask: (x, z) => 1 - smooth((off(x, z) - (z < -148 ? 8 : 4.2) + wob(x, z) * 0.7) / 1.5) }] }));

  // cobbles on the outskirts, laid as a ribbon over the dirt
  const pos = [], uv = [], idx = [], N = 75;
  for (let i = 0; i <= N; i++) {
    const z = -150 - i * 2, w = i < 4 ? 2 + i * 1.25 : 7;
    for (const s of [-1, 1]) { pos.push(roadX(z) + s * w, roadY(z) + 0.04, z); uv.push(s * w, -z); }
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
  }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); cg.setIndex(idx); cg.computeVertexNormals(); cg.userData.s2Metric = true;
  const cob = S.add(new THREE.Mesh(cg, R.material('cobble', { tint: '#9a9088' }))); cob.receiveShadow = true; cob.userData.keepUv = true; S.cleanups.push(() => cg.dispose());

  // instanced dressing, chunked along the road so that what lies behind is culled
  const sets = {};
  const put = (k, x, z, yaw = rand() * 6.28, s = 1, y = terrain(x, z)) => { const c = k + ':' + Math.floor((z + 400) / 80); (sets[c] ||= []).push([x, y, z, yaw, s]); };
  const clear = (x, z, r = 9) => !SITES.some(q => Math.hypot(q.x - x, q.z - z) < r) && !field(x, z);
  TREES.forEach(([x, z, s, kind], i) => {
    const side = Math.sign(x - roadX(z)), near = off(x, z) < 17;
    if (kind === 'dead') { if (near && i % 2) put('arch', x, z, side > 0 ? Math.PI + rand.range(-0.4, 0.4) : rand.range(-0.4, 0.4), s, terrain(x, z) - 0.2); else put(off(x, z) > 26 ? 'gnarl3' : i % 3 ? 'gnarl2' : 'gnarl', x, z, undefined, s * 1.1, terrain(x, z) - 0.2); }
    else put(i % 3 ? 'oak' : 'oak2', x, z, undefined, s, terrain(x, z) - 0.3);
  });
  for (let i = 0; i < 200 * dens; i++) {
    const z = rand.range(-280, 310), s = i % 2 ? 1 : -1, x = roadX(z) + s * rand.range(40, 115);
    if (!clear(x, z, 12)) continue;
    if (openness(z) < 0.4) put('gnarl3', x, z, undefined, rand.range(1.1, 1.9), terrain(x, z) - 0.4); else put('far', x, z, undefined, rand.range(0.8, 1.6), terrain(x, z) - 0.5);
  }
  for (let i = 0; i < 220 * dens; i++) {
    const z = rand.range(-150, 280), s = i % 2 ? 1 : -1, x = roadX(z) + s * rand.range(7, 30), r = rand();
    if (!clear(x, z)) continue;
    if (openness(z) < 0.4) put(r < 0.5 ? 'thorn' : r < 0.72 ? 'boulder' : r < 0.85 ? 'log' : 'shrooms', x, z, undefined, rand.range(0.6, 1.4), terrain(x, z) - 0.1);
    else if (off(x, z) > 10.5) put(r < 0.6 ? 'shrub' : r < 0.75 ? 'boulder' : r < 0.87 ? 'hay' : 'bale', x, z, undefined, r < 0.75 ? rand.range(0.6, 1.3) : 1, terrain(x, z) - 0.1);
  }
  for (let z = 40; z > -150; z -= 14) for (const s of [-1, 1]) { const x = roadX(z) + s * 12.5; if (clear(x, z, 11) && rand() < 0.5) put('poplar', x, z, undefined, rand.range(0.8, 1.1)); }
  const H = [];
  for (let z = -158; z > -285; z -= 18) for (const s of [-1, 1]) { const x = roadX(z) + s * 8, y = roadY(z); put('lamp', x, z, 0, 1, y); H.push([x, y + 3.9, z, 1.4, '#ffb060']); if (s > 0) S.light([x, y + 4, z], '#ffb060', 14, 14); }
  S.add(halos(R, H, { k: 0.3 }));

  let sails = null;
  for (const q of SITES) {
    put(q.kind, q.x, q.z, q.yaw, 1, q.y);
    if (q.kind === 'mill') { sails = S.part('sails'); const g = S.add(new THREE.Group()); g.position.set(q.x, q.y + 13.5, q.z); g.rotation.y = q.yaw; sails.position.set(0, 0, 3.8); g.add(sails); }
  }
  if (sails) S.tick((dt, t) => { sails.rotation.z = t * 0.5; });
  const used = new Set(), chunks = [], small = /shrub|thorn|boulder|log|shrooms|hay|bale/;
  for (const c in sets) {
    const [k, i] = c.split(':'); used.add(k);
    const o = S.add(instances(S.part(k), sets[c], k === 'far' || k === 'gnarl3' || k === 'shrooms' || k === 'thorn' ? { shadow: false } : {}));
    chunks.push([o, i * 80 - 360, small.test(k) ? 130 : k === 'far' || /house|mill|barn|cottage/.test(k) ? 400 : 260]);
  }
  const sky = S.part('skyline');
  S.tick((dt, t, g) => { const z = R.camera.position.z; for (const [o, cz, r] of chunks) o.visible = Math.abs(cz - z) < r; sky.visible = z < 130; });
  for (const k of ['gnarl', 'gnarl2', 'gnarl3', 'arch', 'oak', 'oak2', 'poplar', 'shrub', 'thorn', 'boulder', 'log', 'shrooms', 'hay', 'bale', 'lamp', 'far', ...used]) S.parts[k]?.removeFromParent();

  // ground cover in a band beside the road
  const band = (z0, z1, w = 50) => ({ path: line(z0, z1, 20), width: w });
  S.cover('ferns', band(270, 60, 44), { density: 0.25, max: 2000, range: 55, scale: [1, 1.8], on: ['forest_floor'], colors: ['#6a7a38', '#7a7438'] });
  S.cover('weeds', band(270, 60, 30), { density: 0.3, max: 2500, range: 50, scale: [1.2, 2], on: ['forest_floor'] });
  S.cover('grass', band(70, -150, 60), { density: 0.3, max: 8000, range: 60, scale: [1.2, 2.2] });
  S.cover('flowers', band(60, -150, 40), { density: 0.15, max: 2000, range: 50, scale: 1.5 });
  for (const [s, a, b] of FIELDS) {
    const xs = [a, (a + b) / 2, b].map(roadX), x0 = s > 0 ? Math.min(...xs) + 11 : Math.min(...xs) - 45, x1 = s > 0 ? Math.max(...xs) + 45 : Math.max(...xs) - 11;
    S.cover('wheat', [x0, a, x1, b], { mask: (x, z) => (field(x, z) ? 1 : 0), on: ['grass_dry'], density: 0.5, max: 3500, range: 70, scale: 1.3 });
  }
  const D = [];
  for (let z = 240; z > -140; z -= 30) { const zz = z + rand.range(-3, 3); D.push({ kind: rand() < 0.5 ? 'hooves' : openness(zz) < 0.5 ? 'leaves' : 'stain', pos: [roadX(zz) + rand.range(-3, 3), roadY(zz), zz], size: rand.range(2, 4), opacity: 0.6 }); }
  S.decals(D);
  return done(S);
}
