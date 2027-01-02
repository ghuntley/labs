import { stage, THREE, TX, instances, lightning, stormSky, drift, fxFallback } from './kit.js';
import { fieldPath } from '../sets/own.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-fields', { rt: { sac: () => new THREE.MeshStandardMaterial({ color: 0xff8070, emissive: 0x801810, roughness: 0.1, transparent: true, opacity: 0.45, depthWrite: false }) } });
  S.ambient({ sky: 0x8098a0, ground: 0x201818, hemi: 1.0, env: 0.3, fog: [0x46524f, 0.016], sun: { dir: [-0.3, 0.7, 0.6], color: 0xb0c8d0, i: 1.2, shadow: false } });
  const sky = stormSky(S, { mid: 0x46524f });
  const r = TX.rng(4), lo = [], hi = [];
  const n = [400, 900, 1500, 2200, 2800][S.q.detail ?? 2] ?? 2000;
  for (let i = 0; i < n; i++) {
    const u = r(), p = fieldPath(u), side = (r() - 0.5) * 2, x = p[0] + Math.sign(side) * Math.abs(side) ** 1.5 * 110, z = p[2] + (r() - .5) * 60;
    lo.push({ p: [x, -1.2, z], yaw: r() * 6.28, s: 1 + r() * 0.5 });
  }
  for (let i = 0; i < (S.q.detail ? 30 : 10); i++) { const u = 0.25 + r() * 0.5, p = fieldPath(u); hi.push({ p: [p[0] + (r() - .5) * 30, -1.0, p[2]], yaw: r() * 6.28, s: 1.3 + r() * 0.6 }); }
  instances(S, 'stalks', lo, { receive: false }); instances(S, 'stalk', hi);
  instances(S, 'spire', [[-150, 250], [160, 300], [20, 380], [-260, 80], [250, 120]].map(([x, z]) => ({ p: [x, 0, z], s: 1 + r() })));
  const harv = [];
  S.bind('harvester', 'harvester', (c, id) => { const w = new THREE.Group(); w.add(...c.children); c.add(w); harv.push(w); S.sprite([0, -0.8, 6.5], 0x90d8ff, 6, 0.5, w); });
  S.light([0, 20, 0], 0xff8070, 60, 60);
  const fl = S.light([0, 80, 100], 0xb0d0ff, 5000, 400, { fixed: true }); fl?.set(0);
  lightning(S, { sky, light: fl, where: (c, cam) => [c.boltX || 0, 160, 0, cam.z + 200, 1.2] });
  const gates = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(TX.once('gatering', () => new THREE.TorusGeometry(3.2, 0.06, 6, 48)), S.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2, 1.2), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }))); m.visible = false; S.root.add(m); return m; });
  const fog = []; for (let i = 0; i < 16; i++) { const p = fieldPath(i / 15); fog.push([p[0] + (r() - .5) * 80, 3, p[2] + 30, 50 + r() * 40]); }
  S.haze(fog, 0x8090a0, 0.22);
  if (fxFallback(S.V)) drift(S, 300, 0xa0b0b0, 0.04, 30, [0.5, -0.3, 0]);
  S.on((dt, rdt, g, c) => {
    harv.forEach((w, i) => { w.position.set(Math.sin(S.t * 0.1 + i) * 8, Math.sin(S.t * 0.7 + i * 2) * 0.8 + 4, Math.sin(S.t * 0.05 + i * 2) * 25); w.rotation.z = Math.sin(S.t * 0.5 + i) * 0.05; });
    let shown = 0;
    gates.forEach((m, i) => { const q = c.gates?.[i]; m.visible = !!q && !q.done && shown < 2; if (m.visible) { shown++; m.position.fromArray(q.pos); m.scale.setScalar(1 + Math.sin(S.t * 4) * 0.05); } });
  });
  return S.done();
}
