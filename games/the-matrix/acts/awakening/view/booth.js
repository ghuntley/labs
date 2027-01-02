import { THREE, load, take, lights, view, halo, pool, haze, backdrop } from './kit.js';
import { garage } from './vehicles.js';

export async function build(ctx) {
  const { root, def, q } = ctx, LY = def.layout, [bx, , bz] = LY.booth;
  const [M, make] = await Promise.all([load(ctx, 'booth'), garage(ctx)]);
  backdrop(ctx, 'night', { r0: 200, r1: 500, y: -5, cz: 80, h0: 40, h1: 150 });
  const truck = make('truck', { beams: true }), booth = take(M, 'booth');
  const bh = halo(0xd0ecff, 4, 0.6, [0, 2.3, 0]); const bp = pool(0xc0e0ff, 7, 7, 0.4, [bx, 0.06, bz]); root.add(bh, bp); bh.position.set(bx, 2.3, bz);
  for (const z of LY.lamps) root.add(halo(0xffcf90, 3, 0.5, [3.5, 6.2, z]), pool(0xffc080, 12, 12, 0.25, [3.5, -0.08, z]));
  root.add(pool(0xc8a070, 5, 5, 0.3, [9, 0.03, 0]));
  const hz = haze(q.detail ? 14 : 0, [-10, 1, 0, 8, 5, 120], 0x7090a0, 0.35, 12); root.add(hz);
  const L = lights(ctx, [
    { pos: [bx, 2.1, bz], color: 0xd0ecff, intensity: 8, range: 10 },
    { pos: [0, 1.5, 80], target: [0, 0, 60], color: 0xe8f0ff, intensity: 120, range: 60, angle: 0.45 },
    { pos: [3.5, 6, 38], color: 0xffc080, intensity: 30, range: 20 },
    { pos: [3.5, 6, 10], color: 0xffc080, intensity: 30, range: 20 },
    { pos: [0, 6, 54], color: 0x80a8c0, intensity: 25, range: 25 },
  ]);
  const spot = L[1].l;
  return view(ctx, { props: { truck, booth, wreck: take(M, 'wreck'), handset: take(M, 'handset') },
    tick(dt, rdt, g, s, t) {
      hz.userData.tick(t); truck.userData.tick(t); truck.userData.glare(s.glare || 0);
      const p = g.props.get('truck'), f = [Math.sin(p.rot[1]), Math.cos(p.rot[1])];
      L[1].move([p.pos[0] + f[0] * 4.8, 1.4, p.pos[2] + f[1] * 4.8]);
      if (spot?.target) { spot.target.position.set(p.pos[0] + f[0] * 20, 0.5, p.pos[2] + f[1] * 20); spot.target.updateMatrixWorld(); }
      const b = g.props.get('booth'), on = b.visible && !b.broken;
      L[0].set(on ? 1 : 0); bh.visible = bp.visible = on; bh.material.opacity = 0.5 + (s.ring ? 0.3 * (Math.sin(t * 20) > 0 && (t % 2.2) < 1 ? 1 : 0) : 0);
    } });
}
