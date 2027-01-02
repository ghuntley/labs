import { THREE, load, take, node, lights, view, halo, pool, beam, aimBeam, damp, glows, gain, lux, dome, gfxStub, rng, full, lean, leanEnv, pools, meshes, shaft as volume, shafts, lampCone } from './kit.js';
import { nightCity } from './city.js';
import { canyonLight } from './canyon.js';

export async function build(ctx) {
  const { root, def, q, V, R } = ctx, LY = def.layout;
  const M = await load(ctx, 'roofs');
  // Phones: one shadow cascade, and no live reflection of streets 34 m below.
  leanEnv(ctx, { cascades: 1, reflections: false });
  if (lean(q)) for (const m of meshes(M)) if (/facade|brass|rubber|decals|patch|corrugated|door|puddle|roof_|asphalt/.test(m.material.name)) m.castShadow = false;
  if (gfxStub(R)) root.add(dome(0x020504, 0x1c2e2a, 0x050807));
  // Keep the playable strip and its neighbours clear; downtown rises ahead of both legs of the chase.
  const city = nightCity(ctx, { cx: -20, cz: 110, y: LY.ground - 0.5, r0: 60, r1: 1300, cell: 56, leanCell: 1.2, leanReach: 0.85, seed: 12, lit: 0.17, fog: 0.0011, glow: 1.8, moon: [0.5, 0.5, 0.6], fogColor: 0x142420,
    // Mid-rise blocks fill in right up to the modelled neighbours, kept low so the skyline shows over them.
    skip: (x, z) => (x > -195 && x < 95 && z > -115 && z < 295), height: (x, z, h) => (x > -260 && x < 180 && z > -170 && z < 380 ? Math.min(h, 18 + ((x * 7 + z * 3) % 22 + 22) % 22) : h),
    cores: [[260, 620, 260], [520, 60, 200], [-420, 420, 180], [300, -300, 160]] });
  const glass = take(M, 'glass');
  const [wx, wy, wz] = LY.stair.win;
  // The lit window that draws Trinity across the chasm.
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.05, 0.5), side: THREE.DoubleSide, fog: false }));
  glow.position.set(wx, wy, wz + 0.6); root.add(glow);
  const gh = halo(0xffb860, 6, 0.5, [wx, wy, wz - 0.5]); root.add(gh);
  const yAt = (x, z) => LY.roofs.find(r => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3])[4];
  const lamps = LY.obst.filter(o => o[5] === 'hut').map(([x, z, sx, , sz]) => (sx >= sz ? [x, yAt(x, z) + 2.4, z + sz / 2 + 0.3] : [x + sx / 2 + 0.3, yAt(x, z) + 2.4, z]));
  // Coloured spill from signs and skylights, so each roof has its own accent.
  const ACC = [0xff4030, 0x40d8ff, 0x60ff90, 0xffa040];
  const accents = [...lamps.map(p => ({ p, c: 0xffb070, i: 14, down: 1 })),
    ...LY.clutter.filter(o => o[5] === 'bill').map((o, i) => ({ p: [o[0], yAt(o[0], o[1]) + 2.4, o[1]], c: ACC[i % 4], i: 24 })),
    ...LY.clutter.filter((o, i) => o[5] === 'shed' && i % 3 < 2).map((o, i) => ({ p: [o[0], yAt(o[0], o[1]) + 3.6, o[1]], c: ACC[(i + 1) % 4], i: 12 })),
    ...LY.obst.filter(o => o[5] === 'sky' && (Math.trunc(o[0]) + Math.trunc(o[1])) % 2).map(o => ({ p: [o[0], yAt(o[0], o[1]) + 1.6, o[1]], c: 0xffb060, i: 8 }))];
  const r = rng(5), G = lamps.map(p => [...p, 1.1, 0xffd8a0, 0.8]);
  const E = LY.escape, K = LY.canyon, zc = (K.z0 + K.z1) / 2, kh = (K.z1 - K.z0) / 2 - K.walk;
  const onWall = (x, y, d) => [-96 - d, y, E.z + x];
  for (const [x, y] of E.lamps) G.push([...onWall(x, y, 0.7), 1.2, 0xffc890, 0.8]);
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
    { pos: [3.6, 0.9, 210.5], target: [2.4, -6, 214], color: 0xffc890, intensity: 40, range: 16, angle: 0.75, penumbra: 0.8 },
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
    { pos: onWall(9, -13, 9), target: onWall(-2, -3, 0), color: 0x70c8c0, intensity: lux(R, 0.7, 14), range: 30, angle: 0.45, penumbra: 0.7, beam: false, volumetric: 0, only: 'world', shadow: q.detail > 1, fxShare: 0.2 },
    ...E.lamps.slice(0, 2).map(([x, y]) => ({ pos: onWall(x, y - 0.2, 0.9), color: 0xd8e0c8, intensity: lux(R, 0.4, 2), range: 6, volumetric: 0, fxShare: 0.2 })),
    { pos: onWall(E.sign[0] + 1, E.sign[1], 2.5), color: 0xff3020, intensity: lux(R, 0.5, 4), range: 12, volumetric: 0, fxShare: 0 },
  ];
  const SL = lights(ctx, stage); SL.forEach(l => l.set(0));
  const L = lights(ctx, [...fixed, ...(rich ? (lean(q) ? accents.filter((a, i) => i % 2 === 0) : accents) : accents.slice(0, 1)).map(a => (a.down && rich ? { pos: a.p, target: [a.p[0], a.p[1] - 3, a.p[2]], angle: 1.15, penumbra: 0.8, color: a.c, intensity: a.i * 1.6, range: 12 } : { pos: a.p, color: a.c, intensity: a.i, range: 14 }))]);
  let shaft;
  if (rich && q.detail > 0) shaft = volume(ctx, { pos: [wx + 0.2, wy + 0.2, wz + 0.3], target: [4.6, -6, 213.5], size: [1.8, 1.8], color: 0x60c0c0, intensity: 0.55, soft: 0.7, spread: 1.3, falloff: 1.2 });
  else { const m = aimBeam(beam(0x60c0c0, 8, 0.9, 1.8, 0.3), [wx, wy, wz + 0.3], [2.5, -6, 213]); root.add(m); shaft = { set: k => { m.visible = k > 0; } }; }
  // Light in the air over lit skylights, under hut lamps, off billboards and up out of the alleys. A few volumes
  // travel to whichever sources lie nearest the camera.
  const cone = (pos, target, r0, radius, intensity, o = {}) => ({ type: 'cone', pos, target, r0, radius, color: 0xffc890, intensity, soft: 0.85, falloff: 1.4, noise: 0.4, density: 0.35, ...o });
  const facing = (x, z) => { let best = [0, 1], bd = 1e9; for (let i = 1; i < LY.route.length; i++) { const a = LY.route[i - 1], c = LY.route[i], dx = c[0] - a[0], dz = c[2] - a[2], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz))), px = a[0] + dx * u - x, pz = a[2] + dz * u - z, d = Math.hypot(px, pz); if (d < bd) { bd = d; best = [px / d, pz / d]; } } return best; };
  const glades = [
    ...LY.obst.filter(o => o[5] === 'sky' && (Math.trunc(o[0]) + Math.trunc(o[1])) % 2).map(o => { const y = yAt(o[0], o[1]); return cone([o[0], y + 0.5, o[1]], [o[0] + 0.3, y + 5.5, o[1] + 0.2], 1.1, 2.6, 4.5, { color: 0xffb870, soft: 1, falloff: 2 }); }),
    ...LY.obst.filter(o => o[5] === 'hut').map(([x, z, sx, , sz]) => { const y = yAt(x, z), [dx, dz] = sx >= sz ? [0, 1] : [1, 0], e = (dx ? sx : sz) / 2 + 0.15; return cone([x + dx * e, y + 2.4, z + dz * e], [x + dx * (e + 0.8), y, z + dz * (e + 0.8)], 0.12, 1.6, 8, { falloff: 1.2 }); }),
    ...LY.clutter.filter(o => o[5] === 'bill').map(([x, z, sx, sy, sz]) => { const y = yAt(x, z), [tx, tz] = facing(x, z), [dx, dz] = sx >= sz ? [0, tz > 0 ? 1 : -1] : [tx > 0 ? 1 : -1, 0]; return cone([x + dx * 1.3, y + sy - 2.2, z + dz * 1.3], [x - dx * 0.2, y + sy + 2.2, z - dz * 0.2], 0.5, 2.6, 5, { color: 0xffe0b0, falloff: 1.1 }); }),
    // Street light rising through the gaps between roofs.
    ...[[-68.2, 0.8, 12], [-42, 0.3, 11], [-14, 0, 12], [0.5, -0.5, 28], [1, -0.2, 54.7], [6, 0, 85.5], [4.5, -0.2, 116]].map(([x, y, z]) => cone([x, y - 10, z], [x + 0.8, y + 4, z + 0.6], 2.4, 5.5, 7, { color: 0xe0a868, soft: 1, falloff: 1.5, density: 0.15 })),
  ];
  const rovers = shafts(ctx, glades.slice(0, 4)).map((r, i) => ({ r, at: glades[i] }));
  const rove = cam => {
    const near = glades.map(d => [Math.hypot(d.pos[0] - cam.x, d.pos[2] - cam.z), d]).filter(e => e[0] < 45).sort((a, b) => a[0] - b[0]).slice(0, rovers.length);
    const fresh = near.filter(e => !rovers.some(v => v.at === e[1]));
    for (const v of rovers) {
      let e = near.find(n => n[1] === v.at);
      if (!e) { if (!fresh.length) { v.r.set(0); continue; } e = fresh.pop(); v.at = e[1]; v.r.v.set(v.at); }
      // Fade with distance so that nothing pops in.
      v.r.v.intensity = v.at.intensity * Math.min(1, (45 - e[0]) / 12);
    }
  };
  const escRays = shafts(ctx, E.lamps.slice(0, 2).map(([x, y]) => { const p = onWall(x, y - 0.1, 0.7); return lampCone(p[0], p[1], p[2], { to: p[1] - 3.5, r0: 0.1, radius: 1.5, color: 0xffd8b0, k: 0.5 }); }));
  let k = 1;
  return view(ctx, { props: { glass },
    tick(dt, rdt, g, s, t) {
      const cam = V.camera.position, nearC = Math.abs(cam.z - zc) < (q.detail > 2 ? 75 : 50), nearE = cam.x < (q.detail > 2 ? -55 : -70) && cam.z < 60;
      canyon.visible = east.visible = west.visible = nearC; esc.visible = nearE;
      if (nearC) {
        const run = (t * 9) % K.period; east.position.x = run; west.position.x = K.period - run;
        street.set(1.6, 0.8 + (s.chasm || 0) * 2.6);
      }
      for (const p of veil) { p.visible = nearC; p.material.opacity = p.userData.o * gain(R); }
      const lit = s.escape || 0; for (const l of SL) l.set(lit); for (const r of escRays) r.set(lit);
      if (rovers.length) rove(cam);
      if (esc.userData.cast !== !!lit) { esc.userData.cast = !!lit; esc.traverse(o => { if (o.isMesh && /esciron/.test(o.material.name)) o.castShadow = !!lit; }); }
      city.userData.tick(t); gl.material.uniforms.k.value = gain(R);
      if (!rich && L[4]) { const c = V.camera.position; let best = accents[0], bd = 1e9; for (const a of accents) { const d = (a.p[0] - c.x) ** 2 + (a.p[2] - c.z) ** 2; if (d < bd) { bd = d; best = a; } } L[4].move(best.p); }
      const p = g.props.get('glass'), on = p && p.visible && !p.broken;
      k = damp(k, on ? (s.beacon ? 1.5 : 1) : 0, 6, rdt || 1); L[2].set(k); gh.material.opacity = 0.35 * k; glow.visible = gh.visible = on;
      shaft.set(on ? 0 : 1);
    },
    dispose() { street.dispose(); } });
}
