import { stage, THREE, TX, instances, lightning, stormSky, drift, fxFallback, membrane } from './kit.js';
import { fieldPath } from '../sets/own.js';

const ground = (x, z) => Math.sin(x * 0.045) * 0.8 + Math.sin(z * 0.037 + x * 0.02) * 0.8 - 1.0;

export async function build(ctx) {
  const S = await stage(ctx, 'tr-fields', { rt: {
    sac: S => membrane(S, { color: 0x8a3a30, glow: 0xc04a30, rim: 0x7090a0, k: 0.4, opacity: 0.55, scale: 8, core: [0.2, 1.8, 0, 1.6], stretch: [1, 1, 1] }),
    saclo: S => membrane(S, { color: 0x5a2a26, glow: 0xc04834, rim: 0x608090, k: 0.42, opacity: 1, scale: 4, veins: 0.6, core: [0, 2, 0, 6], stretch: [1, 1, 1], bump: 0.4 }),
  } });
  S.ambient({ sky: 0x7a949c, ground: 0x2a1c1a, hemi: 1.0, env: 0.3, fog: [0x4a5c60, 0.017], sun: { dir: [-0.3, 0.7, 0.6], color: 0xb0c8d0, i: 1.0, shadow: false } });
  const sky = stormSky(S, { dir: [-0.2, 0.22, 1], gap: [0.5, 0.12], horizon: 0x18262c, glowK: 0.45, glow: 0x80b0c8, cover: 0.68 });
  const r = TX.rng(4), lo = [], hi = [], cols = [];
  const tier = S.q.detail ?? 2, n = [300, 600, 900, 1300, 1600][tier] ?? 1600;
  for (let i = 0; i < n; i++) {
    const u = r(), p = fieldPath(u), side = (r() - 0.5) * 2, x = p[0] + Math.sign(side) * Math.abs(side) ** 1.8 * 90, z = p[2] + (r() - .5) * 70;
    lo.push({ p: [x, ground(x, z) - 0.2, z], yaw: r() * 6.28, s: 0.9 + r() * 0.5 });
  }
  // Hero stalks line the flight path.
  const nh = [6, 14, 24, 40, 50][tier] ?? 50;
  for (let i = 0; i < nh; i++) {
    const p = fieldPath(i / nh), x = p[0] + (i % 2 ? 1 : -1) * (9 + r() * 8), z = p[2] + r() * 4;
    hi.push({ p: [x, ground(x, z) - 0.3, z], yaw: r() * 6.28, s: 1.1 + r() * 0.6 });
  }
  for (let i = 0; i < 12; i++) { const p = fieldPath(0.05 + i / 12), x = p[0] + (i % 2 ? 1 : -1) * (20 + r() * 30); cols.push({ p: [x, ground(x, p[2]) - 1, p[2]], yaw: r() * 6, s: 0.8 + r() * 0.7 }); }
  // Instances are split into bands along the flight so only those ahead of the camera and inside the fog are drawn.
  const bands = [];
  const banded = (proto, list, len, far, o) => {
    const node = S.node(proto); if (!node) return;
    const by = new Map(); for (const t of list) { const k = Math.floor(t.p[2] / len); (by.get(k) || by.set(k, []).get(k)).push(t); }
    for (const [k, l] of by) bands.push({ g: instances(S, node, l, o), z0: k * len, z1: (k + 1) * len, far });
  };
  banded('stalks', lo, 40, [70, 100, 140, 200, 240][tier] ?? 200, { receive: false });
  banded('stalk', hi, 30, [30, 45, 60, 90, 110][tier] ?? 90);
  banded('column', cols, 80, [120, 160, 220, 300, 300][tier] ?? 300);
  instances(S, 'spire', [[-170, 260], [170, 300], [-280, 80], [270, 120]].map(([x, z]) => ({ p: [x, -10, z], s: 0.6 + r() * 0.4 })));
  instances(S, 'shell', [1.9, -1.9].map(yaw => ({ p: [0, -40, 0], yaw })));
  const harv = [];
  S.bind('harvester', 'harvester', (c, id) => { const w = new THREE.Group(); w.add(...c.children); c.add(w); harv.push(w); S.sprite([0, -0.8, 6.5], 0x90d8ff, 6, 0.5, w); });
  const warm = S.light([0, 6, 0], 0xff7050, 20, 30, { bounce: 0 });
  const fl = S.fb ? S.light([0, 80, 100], 0xb0d0ff, 5000, 400, { fixed: true }) : null; fl?.set(0);
  lightning(S, { sky, light: fl, where: (c, cam) => [c.boltX || 0, 160, 0, cam.z + 160, 1.2] });
  const gates = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(TX.once('gatering', () => new THREE.TorusGeometry(2.6, 0.04, 6, 48)), S.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 0.55), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }))); m.visible = false; S.root.add(m); return m; });
  const fog = []; for (let i = 0; i < 22; i++) { const p = fieldPath(i / 21); fog.push([p[0] + (r() - .5) * 90, 4, p[2] + 30, 40 + r() * 40]); }
  S.haze(fog.filter((_, i) => i % 2).map(([x, , z, s]) => [x, 1, z, s]), 0x2a3c44, 0.22);
  if (fxFallback(S.V)) drift(S, 300, 0xa0b0b0, 0.04, 30, [0.5, -0.3, 0]);
  S.on((dt, rdt, g, c) => {
    const cam = S.R.camera.position; warm?.move(cam.x, 5, cam.z + 10);
    for (const b of bands) b.g.visible = b.z1 > cam.z - 15 && b.z0 < cam.z + b.far;
    harv.forEach((w, i) => { w.position.set(Math.sin(S.t * 0.1 + i) * 5, Math.sin(S.t * 0.7 + i * 2) * 0.8 + 3, Math.sin(S.t * 0.05 + i * 2) * 15); w.rotation.z = Math.sin(S.t * 0.5 + i) * 0.05; });
    let shown = 0;
    gates.forEach((m, i) => { const q = c.gates?.[i]; m.visible = !!q && !q.done && shown < 2; if (m.visible) { shown++; m.position.fromArray(q.pos); m.scale.setScalar(1 + Math.sin(S.t * 4) * 0.05); } });
  });
  return S.done();
}
