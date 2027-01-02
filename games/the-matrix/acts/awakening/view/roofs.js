import { THREE, load, take, lights, view, halo, pool, beam, aimBeam, damp, glows, gain, lux, dome, gfxStub, rng, full } from './kit.js';
import { nightCity } from './city.js';

export async function build(ctx) {
  const { root, def, q, V, R } = ctx, LY = def.layout;
  const M = await load(ctx, 'roofs');
  if (gfxStub(R)) root.add(dome(0x020504, 0x1c2e2a, 0x050807));
  // Keep the playable strip and its neighbours clear; downtown rises ahead of both legs of the chase.
  const city = nightCity(ctx, { cx: -20, cz: 110, y: LY.ground - 0.5, r0: 60, r1: 1100, cell: 64, seed: 12, lit: 0.15, fog: 0.0013, glow: 1.3,
    skip: (x, z) => (x > -200 && x < 100 && z > -110 && z < 300), cores: [[260, 620, 260], [520, 60, 200], [-420, 420, 180]] });
  const glass = take(M, 'glass');
  const [wx, wy, wz] = LY.stair.win;
  // The lit window that draws Trinity across the chasm.
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.05, 0.5), side: THREE.DoubleSide, fog: false }));
  glow.position.set(wx, wy, wz + 0.6); root.add(glow);
  const gh = halo(0xffb860, 6, 0.5, [wx, wy, wz - 0.5]); root.add(gh);
  const yAt = (x, z) => LY.roofs.find(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3])[4];
  const lamps = LY.obst.filter(o => o[5] === 'hut').map(([x, z, sx, , sz]) => (sx >= sz ? [x, yAt(x, z) + 2.4, z + sz / 2 + 0.3] : [x + sx / 2 + 0.3, yAt(x, z) + 2.4, z]));
  // Coloured spill from signs and skylights, so each roof has its own accent.
  const ACC = [0xff4030, 0x40d8ff, 0x60ff90, 0xffb040];
  const accents = [...lamps.map(p => ({ p, c: 0xffc890, i: 9 })),
    ...LY.clutter.filter(o => o[5] === 'bill').map((o, i) => ({ p: [o[0], yAt(o[0], o[1]) + 2.4, o[1]], c: ACC[i % 4], i: 16 })),
    ...LY.clutter.filter((o, i) => o[5] === 'shed' && i % 3 < 2).map((o, i) => ({ p: [o[0], yAt(o[0], o[1]) + 3.6, o[1]], c: ACC[(i + 1) % 4], i: 8 })),
    ...LY.obst.filter(o => o[5] === 'sky' && (Math.trunc(o[0]) + Math.trunc(o[1])) % 2).map(o => ({ p: [o[0], yAt(o[0], o[1]) + 1.6, o[1]], c: 0xffb870, i: 5 }))];
  const r = rng(5), G = lamps.map(p => [...p, 1.1, 0xffd8a0, 0.8]);
  G.push([-96.6, LY.ground + 6, 9, 2.5, 0xffd8a0, 1]);
  for (const o of LY.clutter) if (o[5] === 'mast') G.push([o[0], yAt(o[0], o[1]) + 6.1, o[1], 0.7, 0xff2010, 1]);
  for (let j = 0; j < 30; j++) G.push([-120 + j * 9, LY.ground + 7, 159 + (j % 2 ? 5 : -5), 2.5, 0xffb060, 0.7]);
  for (let j = 0; j < 40; j++) G.push([24 + (j % 2 ? 3 : -3), LY.ground + 7, -60 + j * 8, 2.5, 0xffb060, 0.7]);
  for (let j = 0; j < 60; j++) G.push([-140 + r() * 260, LY.ground + 2 + r() * 6, r() < 0.5 ? 151 + r() * 16 : 197 + r() * 9, 1.5 + r() * 2, [0xffa850, 0x50e0d0, 0xff4030, 0xfff0e0][j % 4], 0.5]);
  const gl = glows(G); root.add(gl);
  root.add(pool(0xffc890, 16, 16, 0.4, [-101, LY.ground + 0.05, 12]));
  // Glow rising out of the streets.
  if (q.detail > 0) for (const [x, z, w, d] of [[0, 159, 160, 34], [24, 100, 26, 300], [2, 201, 80, 18], [-68, 12, 8, 40], [-42, 12, 8, 40], [-14, 12, 8, 40], [4, 55, 40, 10], [6, 85, 40, 12], [6, 116, 40, 14]]) root.add(pool(z === 159 ? 0x9aa080 : 0xc89a60, w, d, z === 159 ? 0.45 : 0.3, [x, LY.ground + 1, z]));
  const rich = full(R);
  const fixed = [
    { pos: [3, 0.5, 213], color: 0xffc890, intensity: 10, range: 16 },
    { pos: [-100, LY.ground + 6, 11], color: 0xffc890, intensity: 60, range: 25 },
    { pos: [wx, 0, 205], color: 0xffb860, intensity: 10, range: 14 },
    { pos: [wx, 1.5, 208.5], color: 0x60c0c0, intensity: 6, range: 12 },
  ];
  // Uplight on the two facades of the chasm and on the fire escape, lit only for those shots.
  const stage = [
    { pos: [2, -14, 160], target: [3, -8, 150], color: 0xe8d8b0, intensity: lux(R, 0.5, 11), range: 40, angle: 1.1, penumbra: 0.8, beam: false, volumetric: 0, only: 'world' },
    { pos: [4, -14, 158], target: [3, -10, 168], color: 0xd8dcc0, intensity: lux(R, 0.5, 11), range: 40, angle: 1.1, penumbra: 0.8, beam: false, volumetric: 0, only: 'world' },
    { pos: [-104, -14, 16], target: [-96, -4, 12], color: 0xa8c8c0, intensity: lux(R, 0.18, 13), range: 30, angle: 0.7, penumbra: 0.8, beam: false, volumetric: 0, only: 'world' },
  ];
  const SL = lights(ctx, stage); SL.forEach(l => l.set(0));
  const L = lights(ctx, [...fixed, ...(rich ? accents : accents.slice(0, 1)).map(a => ({ pos: a.p, color: a.c, intensity: a.i, range: 13 }))]);
  const shaft = aimBeam(beam(0x60c0c0, 8, 0.9, 1.8, 0.3), [wx, wy, wz + 0.3], [2.5, -6, 213]); root.add(shaft);
  let k = 1;
  return view(ctx, { props: { glass },
    tick(dt, rdt, g, s, t) {
      SL[0].set(s.chasm || 0); SL[1].set(s.chasm || 0); SL[2].set(s.escape || 0);
      city.userData.tick(t); gl.material.uniforms.k.value = gain(R);
      if (!rich && L[4]) { const c = V.camera.position; let best = accents[0], bd = 1e9; for (const a of accents) { const d = (a.p[0] - c.x) ** 2 + (a.p[2] - c.z) ** 2; if (d < bd) { bd = d; best = a; } } L[4].move(best.p); }
      const p = g.props.get('glass'), on = p && p.visible && !p.broken;
      k = damp(k, on ? (s.beacon ? 1.5 : 1) : 0, 6, rdt || 1); L[2].set(k); gh.material.opacity = 0.35 * k; glow.visible = gh.visible = on;
      shaft.visible = !on;
    } });
}
