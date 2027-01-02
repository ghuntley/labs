import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/set.js';
import { texMaterial } from '../view/kit.js';
import { crowd } from '../view/crowd.js';
import { cityPlan, PITCH, ROAD, WALK, N, HERO } from '../lib/city-plan.js';
import { rng } from '../../../core/util.js';

const SCALE = { fac1: 14, fac2: 24, fac3: 14, fac4: 12, roof: 40, asphalt: 8, pave: 6, plant: 6, trim: 8 };

// Accumulates boxes into one geometry per material.
function batch() {
  const B = {};
  const get = m => (B[m] ||= { p: [], n: [], u: [], c: [], i: [] });
  const quad = (m, v, n, uv, t, t0 = t) => { const b = get(m), o = b.p.length / 3, s = SCALE[m] || 10; for (let k = 0; k < 4; k++) { const q = k < 2 ? t0 : t; b.p.push(...v[k]); b.n.push(...n); b.u.push(uv[k][0] / s, -uv[k][1] / s); b.c.push(q, q * 0.97, q * 0.92); } b.i.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  return {
    B,
    top(m, x0, z0, x1, z1, y, t = 1) { quad(m, [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], t); },
    box(m, [x0, y0, z0, x1, y1, z1], t, cap = 'roof', t0 = t) {
      const w = x1 - x0, d = z1 - z0, o = Math.abs(x0 * 7.3 + z0 * 3.1) % 50;
      quad(m, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [[o, y0], [o + w, y0], [o + w, y1], [o, y1]], t, t0);
      quad(m, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], [[o, y0], [o + w, y0], [o + w, y1], [o, y1]], t, t0);
      quad(m, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], [[o, y0], [o + d, y0], [o + d, y1], [o, y1]], t, t0);
      quad(m, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [[o, y0], [o + d, y0], [o + d, y1], [o, y1]], t, t0);
      if (cap) this.top(cap, x0, z0, x1, z1, y1, cap === 'roof' ? 0.45 + ((Math.abs(x0 * 3.7 + z0 * 1.3) * 7.13) % 1) * 0.9 : t);
    },
    // cornice and parapet around a roof
    rim([x0, , z0, x1, y, z1], t) {
      const e = 0.5, k = 0.5;
      this.box('trim', [x0 - e, y - 1.2, z0 - e, x1 + e, y, z1 + e], t, null);
      this.box('trim', [x0, y, z0, x1, y + 1.1, z0 + k], t, 'trim'); this.box('trim', [x0, y, z1 - k, x1, y + 1.1, z1], t, 'trim');
      this.box('trim', [x0, y, z0 + k, x0 + k, y + 1.1, z1 - k], t, 'trim'); this.box('trim', [x1 - k, y, z0 + k, x1, y + 1.1, z1 - k], t, 'trim');
    },
  };
}

export async function build(ctx) {
  const { R, root, q, variant } = ctx, sun = [0.7, 0.55, 0.45];
  const S = await stage(ctx, 'city', {
    env: { env: 0.45, hemi: 1.3, sky: 0xd0dce0, ground: 0x504a40, fog: [0xb8bcb4, 0.0009], sun: { dir: sun, color: 0xfff0d8, intensity: 3, at: [0, 0, 0], r: 90 } },
    sky: { top: 0x6c88a4, hor: 0xd0d0c4, low: 0x8a8880, sun, cloud: 0.6 },
  });
  const E = PITCH * N, G = batch(), r = rng(5);
  for (const { b, mat, tone, top, far, deco } of cityPlan()) {
    if (deco) { if (q.detail > 0) G.box(mat, b, tone, 'plant'); continue; }
    G.box(mat, b, tone, 'roof', top ? tone : tone * 0.55);
    if (!far && q.detail > 0) { G.rim(b, tone * 0.9); if (!top) G.box('trim', [b[0] - 0.3, 0, b[2] - 0.3, b[3] + 0.3, 5, b[5] + 0.3], tone * 0.5, null); }
  }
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
    G.box(r.pick(['fac1', 'fac2', 'fac3', 'fac4']), [x - s / 2, 0, z - s / 2, x + s / 2, r() < 0.05 ? r.range(70, 140) : r.range(12, 45), z + s / 2], r.range(0.7, 1));
  }
  await Promise.all(Object.entries(G.B).map(async ([m, b]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i);
    const mat = m === 'plant' ? await texMaterial(R, 'conc', { color: '#b0aca4' }, true) : m === 'trim' ? await texMaterial(R, 'conc', { color: '#c8c0b0' }, true) : await texMaterial(R, m, m === 'roof' ? { rough: 0.9, color: '#e0d4c0' } : m === 'fac2' ? { color: '#c8c4b8', metal: 0.2 } : {}, true);
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = (m.startsWith('fac') || m === 'plant') && q.detail > 1; mesh.receiveShadow = true; root.add(mesh);
  }));

  // moving traffic on the avenues
  const cars = [], n = Math.round(140 * Math.max(0.3, q.crowd ?? 1)), cols = [0x5a6064, 0x6a2a24, 0x2a3a4a, 0x8a8478, 0xc8a020, 0x202224, 0xb0b0a8];
  for (let i = 0; i < n; i++) {
    const ax = r() < 0.5, st = (r.int(1, 5) * (r() < 0.5 ? -1 : 1)) * PITCH, dir = r() < 0.5 ? 1 : -1;
    cars.push({ ax, st: st + dir * r.pick([2.5, 6.5]), dir, s: r.range(-E, E), v: r.range(8, 15) });
  }
  const prism = (pts, w) => { const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))); const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0); return g; };
  const body = prism([[-2.3, 0.25], [2.3, 0.25], [2.3, 0.75], [2.0, 0.95], [-2.1, 1.0], [-2.3, 0.8]], 1.8), cab = prism([[-1.5, 0.98], [1.1, 0.95], [0.5, 1.45], [-1.0, 1.45]], 1.5);
  const fleet = [new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 }), n), new THREE.InstancedMesh(cab, new THREE.MeshStandardMaterial({ color: 0x1a2024, roughness: 0.2 }), n)];
  cars.forEach((_, i) => fleet[0].setColorAt(i, new THREE.Color(cols[i % cols.length])));
  for (const f of fleet) { f.frustumCulled = false; root.add(f); }
  const m4 = new THREE.Matrix4();

  const Y = 0.15, o = 12;
  const C = variant === 'roof' ? null : crowd([
    { a: [o, Y, 18], b: [o, Y, 75], w: 3.5, n: 26 }, { a: [18, Y, o + 2], b: [75, Y, o + 2], w: 2.5, n: 22 },
    { a: [10.5, Y, 10.5], b: [10.5, Y, 40], w: 1.5, n: 10 }, { a: [10.5, Y, 10.5], b: [40, Y, 10.5], w: 1.5, n: 10 }, { a: [16, Y, 24], b: [16, Y, 70], w: 2, n: 12 }, { a: [24, Y, 16.5], b: [70, Y, 16.5], w: 2, n: 12 },
    { a: [-o, Y, 12], b: [-o, Y, 75], w: 3, n: 18 }, { a: [-24, Y, o], b: [-75, Y, o], w: 3, n: 14 },
    { a: [o, Y, -12], b: [o, Y, -75], w: 3, n: 16 }, { a: [-o, Y, -12], b: [-o, Y, -75], w: 3, n: 16 },
    { a: [12, Y, -o], b: [75, Y, -o], w: 3, n: 16 }, { a: [-12, Y, -o], b: [-75, Y, -o], w: 3, n: 16 },
    { a: [21, Y, 26], b: [21, Y, 70], w: 2, n: 10 }, { a: [26, Y, 21], b: [70, Y, 21], w: 2, n: 10 },
    { a: [-9, 0.02, 12], b: [9, 0.02, 12], w: 3, n: 16 }, { a: [12, 0.02, -9], b: [12, 0.02, 9], w: 3, n: 16 }, { a: [-9, 0.02, -12], b: [9, 0.02, -12], w: 3, n: 10 }, { a: [-12, 0.02, -9], b: [-12, 0.02, 9], w: 3, n: 10 },
  ], { cast: ctx.V.cast, kind: 'business', density: Math.max(0.3, q.crowd ?? 1), bags: 0.2, shadow: q.detail > 2, coats: [0x24282c, 0x3a3c40, 0x2e3440, 0x4a443c, 0x1c1c20, 0x6a6458, 0x5a2e2a] });
  if (C) root.add(C.object);

  const sd = new THREE.Vector3(...sun).normalize(), tgt = new THREE.Vector3();
  return S.view({
    dispose() { C?.dispose(); },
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
