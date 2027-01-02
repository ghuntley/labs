import { THREE, load, take, lights, view, halo, pool, haze, dome, gfxStub, glows, gain, damp, shafts, lampCone } from './kit.js';
import { garage } from './vehicles.js';
import { nightCity } from './city.js';

export async function build(ctx) {
  const { root, def, q, R } = ctx, LY = def.layout, [bx, , bz] = LY.booth;
  const [M, make] = await Promise.all([load(ctx, 'booth'), garage(ctx)]);
  if (gfxStub(R)) root.add(dome(0x020504, 0x1c2e2a, 0x050807));
  const city = nightCity(ctx, { cx: 0, cz: 80, y: -1, r0: 180, r1: 700, cell: 80, seed: 4, lit: 0.12, fog: 0.003, cores: [[0, 500, 250]] });
  const truck = make('truck', { beams: true, beamK: 0.12, shadow: 'all' }), booth = take(M, 'booth');
  const bh = halo(0xd0ecff, 3.5, 0.5, [bx, 2.3, bz]), bp = pool(0xc0e0ff, 7, 7, 0.35, [bx, 0.06, bz]); root.add(bh, bp);
  const G = [...LY.lamps.map(z => [3.5, 6.2, z, 1.5, 0xffcf90, 0.7]), ...[42, 62, 74].map(z => [8.5, 4.4, z, 1.2, 0xffd8a0, 0.7]), [10.7, 3.3, 0, 1, 0x90d8c0, 0.5],
    ...[-8, -3, 2].map(x => [x, 8.8, 84, 3, 0x80e0e0, 0.5]), ...LY.obst.filter(o => o[5] === 'barrier').map(o => [o[0] + o[2] * 0.4, 1.1, o[1], 0.6, 0xffa020, 1])];
  const gl = glows(G); root.add(gl);
  for (const z of LY.lamps) root.add(pool(0xffc080, 12, 12, 0.2, [3.5, -0.08, z]));
  root.add(pool(0x80c8b0, 5, 5, 0.2, [9, 0.03, 0]), pool(0x60c0c0, 20, 14, 0.25, [-3, -0.08, 84]));
  const hz = gfxStub(R) ? haze(q.detail ? 10 : 0, [-10, 1, 0, 8, 5, 120], 0x7090a0, 0.25, 12) : null; if (hz) root.add(hz);
  const L = lights(ctx, [
    { pos: [bx, 2.1, bz], color: 0xd0ecff, intensity: 8, range: 10 },
    { pos: [0, 1.5, 80], target: [0, 0, 60], color: 0xc8f0ff, intensity: 60, range: 60, angle: 0.4, beam: false, volumetric: 0, fxShare: 0.3 },
    { pos: [3.5, 6, 38], target: [4.5, 0, 38], angle: 1.0, penumbra: 0.8, color: 0xffc080, intensity: 45, range: 20 },
    { pos: [3.5, 6, 10], target: [4.5, 0, 10], angle: 1.0, penumbra: 0.8, color: 0xe8d0b0, intensity: 32, range: 20 },
    { pos: [-3, 8, 84], color: 0x70d8e0, intensity: 80, range: 34, fxShare: 0.4 },
    { pos: [8, 4.2, 62], target: [7, 0, 62], angle: 1.0, penumbra: 0.8, color: 0xffd8a0, intensity: 14, range: 12 },
    { pos: [8, 4.2, 42], color: 0xffd8a0, intensity: 10, range: 12 },
    { pos: [10.5, 3, 0], color: 0x90d8c0, intensity: 4, range: 8 },
    { pos: [3.5, 6, 66], color: 0xffc080, intensity: 24, range: 20, fxShare: 0.4 },
    // Cold backlight from behind the truck for the Agents at the wreck.
    { pos: [-1.5, 3.5, 73], target: [3, 1.2, 60], color: 0x80d8f0, intensity: 160, range: 30, angle: 0.3, penumbra: 0.7, beam: false, volumetric: 0, fxShare: 0.2 },
  ]);
  // Light in the damp air under each lamp and through the viaduct.
  const rays = shafts(ctx, [lampCone(bx, 2.15, bz, { r0: 0.4, radius: 1.3, color: 0xd0ecff, k: 0.15 }), lampCone(3.5, 6.2, 66, { k: 0.3 }), { pos: [-3, 9, 84], target: [-3, 0, 82], size: [10, 2], color: 0x70d8e0, intensity: 1.5, soft: 1, spread: 1.3 },
    lampCone(3.5, 6.2, 38, { k: 0.3 }), lampCone(3.5, 6.2, 10, { k: 0.3 }),
    ...[62, 42, 74].map(z => lampCone(8.5, 4.4, z, { radius: 1.8, k: 0.3 }))]);
  let head = 1;
  return view(ctx, { props: { truck, booth, wreck: take(M, 'wreck'), handset: take(M, 'handset') },
    tick(dt, rdt, g, s, t) {
      hz?.userData.tick(t); city.userData.tick(t); gl.material.uniforms.k.value = gain(R);
      truck.userData.tick(t); truck.userData.glare(s.glare || 0); truck.userData.beamK((s.beams ?? 1) * gain(R));
      const p = g.props.get('truck'), f = [Math.sin(p.rot[1]), Math.cos(p.rot[1])];
      L[1].move([p.pos[0] + f[0] * 4.8, 1.4, p.pos[2] + f[1] * 4.8]); L[1].aim([p.pos[0] + f[0] * 20, 0.5, p.pos[2] + f[1] * 20]);
      head = damp(head, s.head ?? 1, 5, rdt || 1); L[1].set(head); L[9].set(s.backlight || 0); const w = s.backlight ? 1 : 0; L[8].set(w ? 0.05 : 1); L[5].set(w ? 0.15 : 1); L[4].set(w ? 0.5 : 1); rays[1]?.set(w ? 0.1 : 1); rays[2]?.set(w ? 0.5 : 1); rays[5]?.set(w ? 0.3 : 1);
      const b = g.props.get('booth'), on = b.visible && !b.broken;
      L[0].set(on ? 1 : 0); rays[0]?.set(on ? 1 : 0); bh.visible = bp.visible = on; bh.material.opacity = 0.45 + (s.ring && (t % 2.2) < 1 ? 0.25 * (0.5 + 0.5 * Math.sin(t * 12)) : 0);
    } });
}
