import { stage, THREE, TX, instances, lightning, stormSky, drift, fxFallback, membrane } from './kit.js';
import { fieldPath } from '../sets/own.js';

const ground = (x, z) => Math.sin(x * 0.045) * 0.8 + Math.sin(z * 0.037 + x * 0.02) * 0.8 - 1.0;

export async function build(ctx) {
  const S = await stage(ctx, 'tr-fields', { rt: {
    sac: S => membrane(S, { color: 0xc06050, glow: 0xff5030, rim: 0xffa080, k: 0.55, opacity: 0.5, scale: 8 }),
    saclo: S => membrane(S, { color: 0x8a4038, glow: 0xe04830, rim: 0xc08070, k: 0.5, opacity: 1, scale: 4, veins: 0.6 }),
  } });
  S.ambient({ sky: 0x7a949c, ground: 0x2a1c1a, hemi: 1.0, env: 0.3, fog: [0x4a5c60, 0.017], sun: { dir: [-0.3, 0.7, 0.6], color: 0xb0c8d0, i: 1.0, shadow: false } });
  const sky = stormSky(S, { mid: 0x4a5c60, top: 0x1a2c30, lit: 0x6a8084, cover: 0.9, gap: 0.3 });
  const r = TX.rng(4), lo = [], hi = [], cols = [];
  const n = [300, 600, 900, 1300, 1600][S.q.detail ?? 2] ?? 2000;
  for (let i = 0; i < n; i++) {
    const u = r(), p = fieldPath(u), side = (r() - 0.5) * 2, x = p[0] + Math.sign(side) * Math.abs(side) ** 1.8 * 90, z = p[2] + (r() - .5) * 70;
    lo.push({ p: [x, ground(x, z) - 0.2, z], yaw: r() * 6.28, s: 0.9 + r() * 0.5 });
  }
  // Hero stalks line the flight path.
  const nh = [8, 16, 28, 40, 50][S.q.detail ?? 2] ?? 50;
  for (let i = 0; i < nh; i++) {
    const p = fieldPath(i / nh), x = p[0] + (i % 2 ? 1 : -1) * (3 + r() * 14), z = p[2] + r() * 4;
    hi.push({ p: [x, ground(x, z) - 0.3, z], yaw: r() * 6.28, s: 1.1 + r() * 0.6 });
  }
  for (let i = 0; i < 12; i++) { const p = fieldPath(0.05 + i / 12), x = p[0] + (i % 2 ? 1 : -1) * (20 + r() * 30); cols.push({ p: [x, ground(x, p[2]) - 1, p[2]], yaw: r() * 6, s: 0.8 + r() * 0.7 }); }
  instances(S, 'stalks', lo, { receive: false }); instances(S, 'stalk', hi); instances(S, 'column', cols);
  instances(S, 'spire', [[-150, 250], [160, 300], [20, 380], [-260, 80], [250, 120]].map(([x, z]) => ({ p: [x, 0, z], s: 0.8 + r() * 0.6 })));
  instances(S, 'shell', [0, 2.1, 4.2].map(yaw => ({ p: [0, 0, 0], yaw })));
  const harv = [];
  S.bind('harvester', 'harvester', (c, id) => { const w = new THREE.Group(); w.add(...c.children); c.add(w); harv.push(w); S.sprite([0, -0.8, 6.5], 0x90d8ff, 6, 0.5, w); });
  const warm = S.light([0, 6, 0], 0xff7050, 30, 30);
  const fl = S.light([0, 80, 100], 0xb0d0ff, 5000, 400, { fixed: true }); fl?.set(0);
  lightning(S, { sky, light: fl, where: (c, cam) => [c.boltX || 0, 160, 0, cam.z + 160, 1.2] });
  const gates = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(TX.once('gatering', () => new THREE.TorusGeometry(2.6, 0.04, 6, 48)), S.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2, 1.2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }))); m.visible = false; S.root.add(m); return m; });
  const fog = []; for (let i = 0; i < 22; i++) { const p = fieldPath(i / 21); fog.push([p[0] + (r() - .5) * 90, 4, p[2] + 30, 40 + r() * 40]); }
  S.haze(fog, 0x8098a0, 0.25);
  if (fxFallback(S.V)) drift(S, 300, 0xa0b0b0, 0.04, 30, [0.5, -0.3, 0]);
  S.on((dt, rdt, g, c) => {
    const cam = S.R.camera.position; warm?.move(cam.x, 5, cam.z + 10);
    harv.forEach((w, i) => { w.position.set(Math.sin(S.t * 0.1 + i) * 5, Math.sin(S.t * 0.7 + i * 2) * 0.8 + 3, Math.sin(S.t * 0.05 + i * 2) * 15); w.rotation.z = Math.sin(S.t * 0.5 + i) * 0.05; });
    let shown = 0;
    gates.forEach((m, i) => { const q = c.gates?.[i]; m.visible = !!q && !q.done && shown < 2; if (m.visible) { shown++; m.position.fromArray(q.pos); m.scale.setScalar(1 + Math.sin(S.t * 4) * 0.05); } });
  });
  return S.done();
}
