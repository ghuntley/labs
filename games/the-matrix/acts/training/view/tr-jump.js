import { stage, THREE, TX, instances, cumulusSky, fxFallback } from './kit.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-jump');
  S.ambient({ sky: 0xd8e8e4, ground: 0x50584e, hemi: 1.5, env: 0.6, fog: [0xc0ccc6, 0.0018], sun: { dir: [-0.4, 0.8, 0.5], color: 0xfff4e0, i: 1.8, r: 30, at: [0, 0, 10] } });
  cumulusSky(S, { sunDir: S.def.env.sun.dir, gain: S.fb ? 1 : 1.25 });
  const r = TX.rng(2), cars = []; for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1; cars.push({ p: [s * (45 + r() * 200), -120, 20 + (r() < .5 ? -5 : 5)], yaw: Math.PI / 2 }); }
  for (let i = 0; i < 14; i++) cars.push({ p: [(i % 2 ? 1 : -1) * (34 + (i >> 1) * 7 + r() * 2), -120, i % 2 ? 9.4 : 30.6], yaw: i % 2 ? Math.PI / 2 : -Math.PI / 2 });
  const fleet = instances(S, 'car', cars), body = fleet.children.find(m => m.material.name === 'carpaint');
  if (body) { const c = new THREE.Color(); cars.forEach((_, i) => body.setColorAt(i, c.set([0xffffff, 0x606060, 0xffd890, 0xc0d0ff, 0x90a890][i % 5]))); }

  // Elastic street. The simulation drives `dent`; the surface follows it so Neo stays on the asphalt.
  let rub = null;
  if (!fxFallback(S.V)) try { rub = S.V.fx.rubber({ pos: [0, -120, 20], w: 24, h: 60, yaw: Math.PI / 2, parent: S.root, persist: true, radius: 3.2, edge: 2, laneWidth: 4, color: [0.075, 0.08, 0.085], lanes: 1 }); } catch (e) { console.warn('fx rubber', e); }
  if (rub?.press) {
    S.keep(rub); let on = false;
    S.onReset(() => { rub.press(null, 0); on = false; });
    S.on((dt, rdt, g, c) => {
      const d = c.dent || 0, [x, z] = c.dentAt || [0, 20];
      if (d && !on) { on = true; rub.ripple([x, -120, z], { amp: 0.35, speed: 9, len: 4, decay: 0.9, width: 3, delay: 0.1 }); }
      if (!d) on = false;
      rub.press([x, -120, z], d, 3.2);
    });
    return S.done();
  }
  const geo = S.keep(new THREE.PlaneGeometry(60, 24, 120, 48).rotateX(-Math.PI / 2));
  const mat = S.fb ? TX.fallbackMaterial('asphalt', { tint: '#5a5e5e', scale: 2 }) : S.R.material('asphalt');
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 24);
  const road = new THREE.Mesh(geo, mat); road.position.set(0, -120, 20); road.receiveShadow = true; road.frustumCulled = false; S.root.add(road);
  const P = geo.attributes.position; let last = 0;
  S.on((dt, rdt, g, c) => {
    const d = c.dent || 0; if (d === last) return; last = d;
    const [cx, cz] = c.dentAt || [0, 20];
    for (let i = 0; i < P.count; i++) { const q = Math.hypot(P.getX(i) - cx, P.getZ(i) + 20 - cz); P.setY(i, d ? -d * Math.exp(-q * q / 6) - d * 0.25 * Math.exp(-q / 5) * Math.cos(q * 1.5) : 0); }
    P.needsUpdate = true; geo.computeVertexNormals();
  });
  return S.done();
}
