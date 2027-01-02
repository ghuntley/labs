import { THREE, load, lights, view, halo, pool, haze, rain, fxStub, gfxStub, backdrop, crowd, rng, flashK, glows, gain, scatter, dome } from './kit.js';
import { garage } from './vehicles.js';
import { nightCity } from './city.js';

export async function build(ctx) {
  const { root, variant, def, V, q, R } = ctx, day = variant === 'day', laf = variant === 'lafayette';
  const [, , make] = await Promise.all([load(ctx, 'street'), load(ctx, day ? 'street_corp' : laf ? 'street_laf' : 'street_heart'), garage(ctx)]);
  let city = null;
  if (day) backdrop(ctx, 'day', { r0: 160, r1: 450, y: -5, h0: 40, h1: 140 });
  else { if (gfxStub(R)) root.add(dome(0x020504, 0x1c2e2a, 0x050807)); city = nightCity(ctx, { y: -2, r0: 170, r1: 600, cell: 80, seed: 8, lit: 0.12, fog: 0.003, cores: [[400, 100, 250], [-400, -100, 200]] }); }
  const props = {}, cars = [];
  for (const [id, p] of Object.entries(def.props)) {
    if (!p) continue;
    const c = props[id] = make(p.kind === 'car' ? p.data.type : p.kind, { lit: !day || p.kind === 'bike', beams: !day && p.kind === 'car' && id.startsWith('sedan'), shadow: !/cruiser[34]/.test(id) }); cars.push(c);
  }
  // Parked cars down the street, instanced.
  if (q.detail) {
    const r = rng(4), spots = { saloon: [], taxi: [], sedan: [] };
    for (let i = 0; i < 9; i++) { const x = (i % 2 ? 1 : -1) * (32 + (i >> 1) * 14 + r() * 5); spots[['saloon', 'taxi', 'sedan'][i % 3]].push([x, -0.12, i % 3 ? 4.8 : -4.8, i % 3 ? -Math.PI / 2 : Math.PI / 2]); }
    for (const k in spots) { const t = make.src.getObjectByName(k); if (t) for (const im of scatter(t, spots[k], root)) im.castShadow = false; }
  }
  let L = [], rn = null, hz = null, gl = null;
  if (!day) {
    const G = [];
    for (const x of [-36, -18, 18, 36]) for (const [px, pz] of [[x, 4.6], [x + 9, -4.6]]) { G.push([px, 6.2, pz, 1.5, 0xffcf90, 0.7]); root.add(pool(0xffc080, 12, 12, 0.2, [px, -0.08, pz])); }
    if (laf) {
      L = lights(ctx, [{ pos: [0, 3.5, 8], color: 0xffc890, intensity: 25, range: 16 }, { pos: [-12, 14, -4], target: [0, 22, 10], color: 0x80c0c8, intensity: 260, range: 60, angle: 0.6, beam: false, volumetric: 0 }, { pos: [10, 30, -6], target: [0, 38, 10], color: 0x80b0c0, intensity: 200, range: 60, angle: 0.6, beam: false, volumetric: 0 }]);
      G.push([0, 4.0, 8, 4, 0xffc890, 0.4]);
      if (fxStub(V)) { rn = rain(q.detail ? 2500 : 500); root.add(rn); }
    } else {
      L = lights(ctx, [
        { pos: [-3.4, 3.3, 8.6], color: 0x40e8e0, intensity: 12, range: 14 },
        { pos: [-6, 2.6, 4.4], color: 0xff2010, intensity: 16, range: 16 }, { pos: [10, 2.6, 3.5], color: 0x2050ff, intensity: 16, range: 16 },
        { pos: [0, 2.7, 9], color: 0xffd8a0, intensity: 6, range: 9 },
        { pos: [-2, 6, 2], target: [1, 1, 7.4], color: 0xbfe8d8, intensity: 40, range: 20, angle: 0.6, shadow: true, beam: false, volumetric: 0.3 },
        { pos: [3.5, 9, 7.5], color: 0xffd890, intensity: 12, range: 14 },
      ]);
      G.push([-3.4, 3.3, 9.5, 2.4, 0x40e8e0, 0.4], [5, 9, 8.6, 4.5, 0xffd890, 0.15], [2, 2.75, 9.6, 0.6, 0xffd890, 0.6], [-2, 2.75, 9.6, 0.6, 0xffd890, 0.6]);
      root.add(pool(0x40e8e0, 7, 6, 0.25, [-3.4, 0.03, 8]));
      if (gfxStub(R)) { hz = haze(q.detail ? 10 : 0, [-25, 1, -5, 25, 4, 6], 0x60807a, 0.3, 10); root.add(hz); }
    }
    gl = glows(G); root.add(gl);
  }
  // Keep the stretch in front of the entrance clear for the arrest.
  const peds = day ? crowd(ctx, 30, { kind: 'business', seed: 4, lanes: [{ a: [-45, 0, -8], b: [45, 0, -8], w: 2.4 }, { a: [-45, 0, 8.3], b: [-8, 0, 8.3], w: 2 }, { a: [8, 0, 8.3], b: [45, 0, 8.3], w: 2 }] }) : null;
  return view(ctx, { props,
    tick(dt, rdt, g, s, t) {
      for (const c of cars) c.userData.tick?.(t);
      if (gl) gl.material.uniforms.k.value = gain(R); city?.userData.tick(t);
      if (L[5]) { const u = (t * 1.4) % 1 < 0.5, k = flashK(ctx); L[1].set(0.6 + (u ? 0.6 : -0.5) * k); L[2].set(0.6 + (u ? -0.5 : 0.6) * k); }
      hz?.userData.tick(t); rn?.userData.tick(t, V.camera);
      peds?.update(dt);
    },
    dispose() { peds?.dispose?.(); },
  });
}
