import { THREE, load, take, lights, view, halo, pool, beam, aimBeam, backdrop, damp } from './kit.js';

export async function build(ctx) {
  const { root, def, q, V } = ctx, LY = def.layout;
  const M = await load(ctx, 'roofs');
  backdrop(ctx, 'night', { r0: 220, r1: 700, y: LY.ground, h0: 50, h1: 260, n: 160, cx: -20, cz: 100 });
  const glass = take(M, 'glass');
  const [wx, wy, wz] = LY.stair.win;
  // The lit window that draws Trinity across the chasm.
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.7), side: THREE.DoubleSide, fog: false }));
  glow.position.set(wx, wy, wz + 0.6); root.add(glow);
  const gh = halo(0xffb860, 9, 0.7, [wx, wy, wz - 0.5]); root.add(gh);
  const lamps = LY.obst.filter(o => o[5] === 'hut').map(([x, z, sx, , sz]) => { const r = LY.roofs.find(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]); return sx >= sz ? [x, r[4] + 2.4, z + sz / 2 + 0.3] : [x + sx / 2 + 0.3, r[4] + 2.4, z]; });
  for (const p of lamps) root.add(halo(0xffd8a0, 2.2, 0.7, p), pool(0xffc890, 7, 7, 0.3, [p[0], p[1] - 2.37, p[2]]));
  const alley = [-96.6, LY.ground + 6, 9];
  root.add(halo(0xffd8a0, 5, 0.8, alley), pool(0xffc890, 16, 16, 0.5, [-101, LY.ground + 0.05, 12]));
  // Glow rising out of the streets.
  if (q.detail > 0) for (const [x, z, w, d] of [[0, 159, 120, 30], [24, 100, 24, 300], [2, 201, 60, 16]]) root.add(pool(0xc89a60, w, d, 0.25, [x, LY.ground + 1, z]));
  const L = lights(ctx, [
    { pos: [3, 0.5, 213], color: 0xffc890, intensity: 14, range: 16 },
    { pos: [0, 6, 0], color: 0xffc890, intensity: 10, range: 12 },
    { pos: [-100, LY.ground + 6, 11], color: 0xffc890, intensity: 60, range: 25 },
    { pos: [wx, 0, 205], color: 0xffb860, intensity: 10, range: 14 },
    { pos: [wx, 1.5, 208.5], color: 0x60c0c0, intensity: 6, range: 12 },
  ]);
  const shaft = aimBeam(beam(0x60c0c0, 8, 0.9, 1.8, 0.18), [wx, wy, wz + 0.3], [2.5, -6, 213]); root.add(shaft);
  let k = 1;
  return view(ctx, { props: { glass },
    tick(dt, rdt, g, s, t) {
      const c = V.camera.position; let best = lamps[0], bd = 1e9;
      for (const p of lamps) { const d = (p[0] - c.x) ** 2 + (p[2] - c.z) ** 2; if (d < bd) { bd = d; best = p; } }
      L[1].move([best[0], best[1] + 0.3, best[2]]);
      const p = g.props.get('glass'), on = p && p.visible && !p.broken;
      k = damp(k, on ? (s.beacon ? 1.6 : 1) : 0, 6, rdt || 1); L[3].set(k); gh.material.opacity = 0.5 * k; glow.visible = gh.visible = on;
      shaft.visible = !on;
    } });
}
