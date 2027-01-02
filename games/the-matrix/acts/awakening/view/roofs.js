import { THREE, load, take, node, lights, view, halo, pool, beam, aimBeam, damp, glows, gain, lux, dome, gfxStub, rng, full, lean, leanEnv, pools, meshes } from './kit.js';
import { nightCity } from './city.js';
import { canyonLight } from './canyon.js';

export async function build(ctx) {
  const { root, def, q, V, R } = ctx, LY = def.layout;
  const M = await load(ctx, 'roofs');
  // Phones: one shadow cascade, and no live reflection of streets 34 m below.
  leanEnv(ctx, { cascades: 1, reflections: false });
  if (lean(q)) for (const m of meshes(M)) if (/facade|brass|rubber|stains|decals|patch|corrugated|door/.test(m.material.name)) m.castShadow = false;
  if (gfxStub(R)) root.add(dome(0x020504, 0x1c2e2a, 0x050807));
  // Keep the playable strip and its neighbours clear; downtown rises ahead of both legs of the chase.
  const city = nightCity(ctx, { cx: -20, cz: 110, y: LY.ground - 0.5, r0: 60, r1: 1100, cell: 64, seed: 12, lit: 0.15, fog: 0.0013, glow: 1.3,
    skip: (x, z) => (x > -220 && x < 140 && z > -130 && z < 340), cores: [[260, 620, 260], [520, 60, 200], [-420, 420, 180]] });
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
  const E = LY.escape, K = LY.canyon, zc = (K.z0 + K.z1) / 2, kh = (K.z1 - K.z0) / 2 - K.walk;
  const onWall = (x, y, d) => [-96 - d, y, E.z + x];
  for (const [x, y] of E.lamps) G.push([...onWall(x, y, 0.7), 1.2, 0xffd8a0, 0.9]);
  G.push([...onWall(E.sign[0], E.sign[1], 2), 4, 0xff3020, 0.2]);
  for (const o of LY.clutter) if (o[5] === 'mast') G.push([o[0], yAt(o[0], o[1]) + 6.1, o[1], 0.7, 0xff2010, 1]);
  for (const [x, s] of K.lamps) G.push([x, LY.ground + K.lampH + 0.4, zc + s * (kh - 1.4), 1.6, 0xffb060, 0.8]);
  for (let j = 0; j < 40; j++) G.push([24 + (j % 2 ? 3 : -3), LY.ground + 7, -60 + j * 8, 2.5, 0xffb060, 0.7]);
  for (let j = 0; j < 30; j++) G.push([-140 + r() * 260, LY.ground + 2 + r() * 6, 197 + r() * 9, 1.5 + r() * 2, [0xffa850, 0x50e0d0, 0xff4030, 0xfff0e0][j % 4], 0.5]);
  const gl = glows(G); root.add(gl);
  // Glow rising out of the streets.
  root.add(pools([[-102, LY.ground + 0.2, 12, 10, 16, 0xc8d8c0, 0.12], ...(q.detail > 0 ? [[24, 40, 20, 200], [2, 201, 80, 18], [-68, 12, 8, 40], [-42, 12, 8, 40], [-14, 12, 8, 40], [4, 55, 40, 10], [6, 85, 40, 12], [6, 116, 40, 14]] : []).map(([x, z, w, d]) => [x, LY.ground + 1, z, w, d, 0xc89a60, 0.3])]));
  const rich = full(R);
  const fixed = [
    { pos: [3, 0.5, 213], color: 0xffc890, intensity: 10, range: 16 },
    { pos: [-101, LY.ground + 6, 11], color: 0xd0e0c8, intensity: 36, range: 25 },
    { pos: [wx, 0, 205], color: 0xffb860, intensity: 10, range: 14 },
    { pos: [wx, 1.5, 208.5], color: 0x60c0c0, intensity: 6, range: 12 },
  ];
  // The canyon and the fire escape are drawn only from nearby.
  const canyon = node(M, 'canyon'), esc = node(M, 'escape'), east = node(M, 'traffic_e'), west = node(M, 'traffic_w');
  const street = canyonLight(R, K, LY.ground); street.light(canyon, east, west);
  esc.traverse(o => { if (o.isMesh) o.castShadow = false; });
  // A thin veil low in the canyon, so the far end recedes.
  const veil = [];
  if (q.detail > 0) for (const [y, o] of [[5, 0.05], [11, 0.035]]) { const p = pool(0x8aa8a0, 260, 22, o, [-10, LY.ground + y, zc]); p.userData.o = o; root.add(p); veil.push(p); }
  // Light on the fire escape: a raking key from across the alley and the lamps on the wall.
  const stage = [
    { pos: onWall(9, -13, 9), target: onWall(-2, -3, 0), color: 0x90c8d8, intensity: lux(R, 0.8, 14), range: 30, angle: 0.6, penumbra: 0.7, beam: false, volumetric: 0, only: 'world', shadow: q.detail > 1, fxShare: 0.2 },
    ...E.lamps.slice(0, 2).map(([x, y]) => ({ pos: onWall(x, y - 0.2, 0.9), color: 0xffd8b0, intensity: lux(R, 0.55, 2), range: 7, volumetric: 0, fxShare: 0.2 })),
    { pos: onWall(E.sign[0] + 1, E.sign[1], 2.5), color: 0xff3020, intensity: lux(R, 0.5, 4), range: 12, volumetric: 0, fxShare: 0 },
  ];
  const SL = lights(ctx, stage); SL.forEach(l => l.set(0));
  const L = lights(ctx, [...fixed, ...(rich ? (lean(q) ? accents.filter((a, i) => i % 2 === 0) : accents) : accents.slice(0, 1)).map(a => ({ pos: a.p, color: a.c, intensity: a.i, range: 13 }))]);
  const shaft = aimBeam(beam(0x60c0c0, 8, 0.9, 1.8, 0.3), [wx, wy, wz + 0.3], [2.5, -6, 213]); root.add(shaft);
  let k = 1;
  return view(ctx, { props: { glass },
    tick(dt, rdt, g, s, t) {
      const cam = V.camera.position, nearC = Math.abs(cam.z - zc) < (q.detail > 2 ? 75 : 50), nearE = cam.x < (q.detail > 2 ? -55 : -70) && cam.z < 60;
      canyon.visible = east.visible = west.visible = nearC; esc.visible = nearE;
      if (nearC) {
        const run = (t * 9) % K.period; east.position.x = run; west.position.x = K.period - run;
        street.set(1.4, 0.8 + (s.chasm || 0) * 3.2);
      }
      for (const p of veil) { p.visible = nearC; p.material.opacity = p.userData.o * gain(R); }
      const up = s.escape || 0; for (const l of SL) l.set(up);
      if (esc.userData.cast !== !!up) { esc.userData.cast = !!up; esc.traverse(o => { if (o.isMesh && /esciron/.test(o.material.name)) o.castShadow = !!up; }); }
      city.userData.tick(t); gl.material.uniforms.k.value = gain(R);
      if (!rich && L[4]) { const c = V.camera.position; let best = accents[0], bd = 1e9; for (const a of accents) { const d = (a.p[0] - c.x) ** 2 + (a.p[2] - c.z) ** 2; if (d < bd) { bd = d; best = a; } } L[4].move(best.p); }
      const p = g.props.get('glass'), on = p && p.visible && !p.broken;
      k = damp(k, on ? (s.beacon ? 1.5 : 1) : 0, 6, rdt || 1); L[2].set(k); gh.material.opacity = 0.35 * k; glow.visible = gh.visible = on;
      shaft.visible = !on;
    },
    dispose() { street.dispose(); } });
}
