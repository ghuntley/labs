import { THREE, load, lights, view, halo, pool, haze, rain, fxStub, backdrop, crowd, rng, flashK, state } from './kit.js';
import { garage } from './vehicles.js';

export async function build(ctx) {
  const { root, variant, def, V, q } = ctx, day = variant === 'day', laf = variant === 'lafayette';
  const [, , make] = await Promise.all([load(ctx, 'street'), load(ctx, day ? 'street_corp' : laf ? 'street_laf' : 'street_heart'), garage(ctx)]);
  backdrop(ctx, day ? 'day' : 'night', { r0: 160, r1: 450, y: -5, h0: 40, h1: 140 });
  const props = {}, cars = [];
  for (const [id, p] of Object.entries(def.props)) {
    if (!p) continue;
    const c = props[id] = make(p.kind === 'car' ? p.data.type : p.kind, { lit: !day || p.kind === 'bike', beams: !day && p.kind === 'car' && id.startsWith('sedan') }); cars.push(c);
  }
  const r = rng(4);
  for (let i = 0; i < 8; i++) { const x = -90 + i * 24 + r() * 6; if (Math.abs(x) < 30) continue; const c = make(['saloon', 'taxi', 'sedan'][i % 3], { lit: false }); c.position.set(x, -0.12, i % 2 ? 4.8 : -4.8); c.rotation.y = i % 2 ? -Math.PI / 2 : Math.PI / 2; root.add(c); }
  let L = [], rn = null, hz = null;
  if (!day) {
    for (const x of [-36, -18, 18, 36]) for (const [px, pz] of [[x, 4.6], [x + 9, -4.6]]) { root.add(halo(0xffcf90, 3, 0.5, [px, 6.2, pz]), pool(0xffc080, 12, 12, 0.22, [px, -0.08, pz])); }
    if (laf) {
      L = lights(ctx, [{ pos: [0, 3.5, 8], color: 0xffc890, intensity: 25, range: 16 }, { pos: [-10, 8, 0], color: 0x80b0c0, intensity: 40, range: 40 }]);
      root.add(halo(0xffc890, 8, 0.35, [0, 4.2, 8]));
      if (fxStub(V)) { rn = rain(q.detail ? 2500 : 500); root.add(rn); }
    } else {
      L = lights(ctx, [
        { pos: [-3.4, 3.3, 8.6], color: 0x40e8e0, intensity: 16, range: 14 },
        { pos: [-6, 2.6, 4.4], color: 0xff2010, intensity: 18, range: 16 }, { pos: [10, 2.6, 3.5], color: 0x2050ff, intensity: 18, range: 16 },
        { pos: [0, 2.7, 9], color: 0xffd8a0, intensity: 8, range: 9 },
        { pos: [3, 6, 2], target: [-0.5, 1, 6.8], color: 0xbfe8d8, intensity: 40, range: 20, angle: 0.7, shadow: true },
        { pos: [5, 9, 7.5], color: 0xffd890, intensity: 12, range: 14 },
      ]);
      root.add(halo(0x40e8e0, 5, 0.45, [-3.4, 3.3, 9.5]), pool(0x40e8e0, 7, 6, 0.3, [-3.4, 0.03, 8]), halo(0xffd890, 9, 0.2, [5, 9, 8.6]));
      hz = haze(q.detail ? 10 : 0, [-25, 1, -5, 25, 4, 6], 0x60807a, 0.3, 10); root.add(hz);
    }
  }
  let peds = null; const P = [];
  if (day) { peds = crowd(ctx, 26, { kind: 'city', style: 'business' }); if (peds) for (let i = 0; i < peds.count; i++) P.push({ x: -40 + r() * 80, z: (i % 3 ? 7 + r() * 2.4 : -7 - r() * 2.4), v: (r() < 0.5 ? -1 : 1) * (1 + r() * 0.6), ph: r() * 6 }); }
  return view(ctx, { props,
    tick(dt, rdt, g, s, t) {
      for (const c of cars) c.userData.tick?.(t);
      if (L[5]) { const u = (t * 1.6) % 1 < 0.5, k = flashK(ctx); L[1].set(0.6 + (u ? 0.6 : -0.5) * k); L[2].set(0.6 + (u ? -0.5 : 0.6) * k); }
      hz?.userData.tick(t); rn?.userData.tick(t, V.camera);
      if (peds) { P.forEach((p, i) => { p.x += p.v * dt; if (p.x > 45) p.x = -45; if (p.x < -45) p.x = 45; const z = Math.abs(p.x) < 4 && p.z > 0 ? Math.min(p.z, 9.5) : p.z; peds.set(i, [p.x, 0, z], p.v > 0 ? Math.PI / 2 : -Math.PI / 2, t * 5 + p.ph); }); peds.update?.(dt); }
    },
    dispose() { peds?.dispose?.(); },
  });
}
