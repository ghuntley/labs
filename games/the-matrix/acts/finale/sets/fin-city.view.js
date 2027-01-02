import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/set.js';
import { texMaterial } from '../view/kit.js';
import { crowd } from '../view/crowd.js';
import { cityPlan, PITCH, ROAD, WALK, N, HERO } from '../lib/city-plan.js';
import { rng } from '../../../core/util.js';

const SCALE = { fac1: 14, fac2: 24, fac3: 14, fac4: 12, roof: 30, asphalt: 8, pave: 6 };

// Accumulates boxes into one geometry per material.
function batch() {
  const B = {};
  const get = m => (B[m] ||= { p: [], n: [], u: [], c: [], i: [] });
  const quad = (m, v, n, uv, t) => { const b = get(m), o = b.p.length / 3, s = SCALE[m] || 10; for (let k = 0; k < 4; k++) { b.p.push(...v[k]); b.n.push(...n); b.u.push(uv[k][0] / s, -uv[k][1] / s); b.c.push(t, t * 0.96, t * 0.9); } b.i.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  return {
    B,
    top(m, x0, z0, x1, z1, y, t = 1) { quad(m, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], t); },
    box(m, [x0, y0, z0, x1, y1, z1], t, cap = 'roof') {
      const w = x1 - x0, d = z1 - z0, o = (x0 * 7.3 + z0 * 3.1) % 50;
      quad(m, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [[o, y0], [o + w, y0], [o + w, y1], [o, y1]], t);
      quad(m, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], [[o, y0], [o + w, y0], [o + w, y1], [o, y1]], t);
      quad(m, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], [[o, y0], [o + d, y0], [o + d, y1], [o, y1]], t);
      quad(m, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [[o, y0], [o + d, y0], [o + d, y1], [o, y1]], t);
      this.top(cap, x0, z0, x1, z1, y1, t);
    },
  };
}

export async function build(ctx) {
  const { R, root, q, variant } = ctx, sun = [0.55, 0.62, 0.4];
  const S = await stage(ctx, 'city', {
    env: { env: 0.45, hemi: 1.3, sky: 0xd0dce0, ground: 0x504a40, fog: [0xb8bcb4, 0.0009], sun: { dir: sun, color: 0xfff0d8, intensity: 3, at: [0, 0, 0], r: 90 } },
    sky: { top: 0x6c88a4, hor: 0xd0d0c4, low: 0x8a8880, sun, cloud: 0.6 },
  });
  const E = PITCH * N, G = batch(), r = rng(5);
  for (const { b, mat, tone } of cityPlan()) G.box(mat, b, tone);
  G.top('asphalt', -2400, -2400, 2400, 2400, -0.05, 0.9);
  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    if (i >= -HERO && i < HERO && j >= -HERO && j < HERO) continue;
    G.top('pave', i * PITCH + ROAD, j * PITCH + ROAD, (i + 1) * PITCH - ROAD, (j + 1) * PITCH - ROAD, 0.1, 0.9);
  }
  // outer sprawl so the horizon is never empty
  const far = q.detail > 1 ? 420 : 160;
  for (let i = 0; i < far; i++) {
    const a = r() * 6.283, d = r.range(E + 80, 1900), s = r.range(25, 60), x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x) < E + 20 && Math.abs(z) < E + 20) continue;
    G.box(r.pick(['fac1', 'fac2', 'fac3', 'fac4']), [x - s / 2, 0, z - s / 2, x + s / 2, r() < 0.1 ? r.range(80, 180) : r.range(12, 50), z + s / 2], r.range(0.7, 1));
  }
  await Promise.all(Object.entries(G.B).map(async ([m, b]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i);
    const mesh = new THREE.Mesh(g, await texMaterial(R, m, m === 'roof' ? { rough: 0.9 } : m === 'fac2' ? { color: '#c8c4b8', metal: 0.2 } : {}, true));
    mesh.castShadow = m.startsWith('fac') && q.detail > 1; mesh.receiveShadow = true; root.add(mesh);
  }));

  // moving traffic on the avenues
  const cars = [], n = Math.round(140 * Math.max(0.3, q.crowd ?? 1)), cols = [0x5a6064, 0x6a2a24, 0x2a3a4a, 0x8a8478, 0xc8a020, 0x202224, 0xb0b0a8];
  for (let i = 0; i < n; i++) {
    const ax = r() < 0.5, st = (r.int(1, 5) * (r() < 0.5 ? -1 : 1)) * PITCH, dir = r() < 0.5 ? 1 : -1;
    cars.push({ ax, st: st + dir * r.pick([2.5, 6.5]), dir, s: r.range(-E, E), v: r.range(8, 15) });
  }
  const body = new THREE.BoxGeometry(1.8, 0.8, 4.5).translate(0, 0.65, 0), cab = new THREE.BoxGeometry(1.5, 0.55, 2.3).translate(0, 1.3, -0.2);
  const fleet = [new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 }), n), new THREE.InstancedMesh(cab, new THREE.MeshStandardMaterial({ color: 0x1a2024, roughness: 0.2 }), n)];
  cars.forEach((_, i) => fleet[0].setColorAt(i, new THREE.Color(cols[i % cols.length])));
  for (const f of fleet) { f.frustumCulled = false; root.add(f); }
  const m4 = new THREE.Matrix4();

  const Y = 0.15, o = 12;
  const C = variant === 'roof' ? null : crowd([
    { a: [o, Y, 24], b: [o, Y, 75], w: 3, n: 16 }, { a: [24, Y, o], b: [75, Y, o], w: 3, n: 16 },
    { a: [-o, Y, 12], b: [-o, Y, 75], w: 3, n: 18 }, { a: [-24, Y, o], b: [-75, Y, o], w: 3, n: 14 },
    { a: [o, Y, -12], b: [o, Y, -75], w: 3, n: 16 }, { a: [-o, Y, -12], b: [-o, Y, -75], w: 3, n: 16 },
    { a: [12, Y, -o], b: [75, Y, -o], w: 3, n: 16 }, { a: [-12, Y, -o], b: [-75, Y, -o], w: 3, n: 16 },
    { a: [21, Y, 26], b: [21, Y, 70], w: 2, n: 10 }, { a: [26, Y, 21], b: [70, Y, 21], w: 2, n: 10 },
    { a: [-8, 0, 12], b: [8, 0, 12], w: 3, n: 8 }, { a: [12, 0, -8], b: [12, 0, 8], w: 3, n: 8 },
  ], { density: Math.max(0.3, q.crowd ?? 1), bags: 0.2, shadow: q.detail > 2, coats: [0x24282c, 0x3a3c40, 0x2e3440, 0x4a443c, 0x1c1c20, 0x6a6458, 0x5a2e2a] });
  if (C) root.add(C.object);

  const sd = new THREE.Vector3(...sun).normalize(), tgt = new THREE.Vector3();
  return S.view({
    update(dt, rdt, g, F) {
      cars.forEach((c, i) => {
        c.s += c.v * c.dir * dt; if (c.s > E) c.s = -E; if (c.s < -E) c.s = E;
        if (c.ax) m4.makeRotationY(c.dir * Math.PI / 2).setPosition(c.s, 0, c.st); else m4.makeRotationY(c.dir > 0 ? 0 : Math.PI).setPosition(c.st, 0, c.s);
        for (const f of fleet) f.setMatrixAt(i, m4);
      });
      for (const f of fleet) f.instanceMatrix.needsUpdate = true;
      const cam = R.camera.position;
      if (C) { C.gaze = F.gawk || null; C.object.visible = cam.y < 160; if (C.object.visible) C.update(dt, g.player ? [g.player.pos] : null); }
      // keep the stand-in sun's shadow frustum around the action
      const s = S.env?.sun;
      if (s) {
        const rad = cam.y > 60 ? 260 : 90;
        if (s.shadow.camera.right !== rad) { Object.assign(s.shadow.camera, { left: -rad, right: rad, top: rad, bottom: -rad, far: rad * 6 }); s.shadow.camera.updateProjectionMatrix(); }
        tgt.set(Math.round(cam.x / 4) * 4, 0, Math.round(cam.z / 4) * 4); s.target.position.copy(tgt); s.position.copy(tgt).addScaledVector(sd, rad * 3);
      }
    },
  });
}
