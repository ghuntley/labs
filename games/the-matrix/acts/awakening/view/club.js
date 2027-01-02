import { THREE, load, own, lights, view, halo, pool, beam, haze, damp, rng, flashK, lerp, crowd as castCrowd } from './kit.js';
import { people } from './crowd.js';

const segDist = (x, z, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

export async function build(ctx) {
  const { root, def, q, V } = ctx, LY = def.layout;
  const M = await load(ctx, 'club');
  const amber = own(M, /club_amber/), teal = own(M, /club_teal/), lens = own(M, /glow_lens/);
  const a0 = amber.emissiveIntensity, t0 = teal.emissiveIntensity, l0 = lens.emissiveIntensity;

  // Dancers keep clear of the camera paths and the sight line to the watcher.
  const r = rng(8), list = [], want = Math.round(150 * (q.crowd ?? 1)), [x0, z0, x1, z1] = LY.floor;
  const lanes = [[-6, 6, -2, 3, 0.8], [-2, 3, 2, 0, 0.8], [2, 0, 4, -2, 0.8], [6, -1, 12, 1, 0.8], [7, 0.4, 12, 2.2, 0.7], [2.5, 3.1, 13.6, 1, 1.0], [-2, 9, -2, 6.5, 1]];
  for (let i = 0; i < 3000 && list.length < want; i++) {
    const x = lerp(x0, x1, r()), z = lerp(z0, z1, r());
    if (LY.pillars.some(([a, b]) => Math.hypot(a - x, b - z) < 0.8) || LY.cages.some(([a, b]) => Math.hypot(a - x, b - z) < 1.4)) continue;
    if (lanes.some(l => segDist(x, z, l) < l[4]) || list.some(p => Math.hypot(p.x - x, p.z - z) < 0.75)) continue;
    list.push({ x, z, yaw: Math.PI + (r() - 0.5) * 2.5 });
  }
  let crowd = castCrowd(ctx, list.length / (q.crowd ?? 1), { kind: 'club', anim: 'dance', seed: 8, shadow: false });
  if (crowd) { list.length = Math.min(list.length, crowd.count); for (const p of list) p.ox = p.oz = 0; crowd.put = (i, x, y, z, yaw) => crowd.set(i, [x, y, z], yaw); list.forEach((p, i) => crowd.put(i, p.x, 0, p.z, p.yaw)); crowd.tick = (t, e, dt) => crowd.update(dt * (0.5 + 0.5 * e)); }
  else { const m = people(list, { rim: 0x40281a, rough: 0.35 }); root.add(m); crowd = { put: m.userData.put, tick: (t, e) => { m.userData.tick(t, e); m.userData.flush(); }, dispose: () => { m.geometry.dispose(); m.material.dispose(); } }; }

  // Moving heads.
  const cols = [0xff8a3a, 0x30c8b0, 0xffe0c0, 0x30c8b0, 0xff5a2a, 0x60d0ff], beams = [];
  const nb = q.detail ? 12 : 4;
  for (let i = 0; i < nb; i++) {
    const b = beam(cols[i % 6], 6.5, 0.1, 0.9, 0.35); b.position.set(-5.5 + (i % 6) * 2.4, 3.85, i < 6 ? -4 : 0); b.userData.i = i; root.add(b); beams.push(b);
    if (q.detail) root.add(halo(cols[i % 6], 1.1, 0.6, b.position.toArray()));
  }
  for (let i = 0; i < 5; i++) root.add(pool(i % 2 ? 0x30c8b0 : 0xff8a3a, 6, 6, 0.3, [-8 + i * 4, 0.03, -6.5]));
  root.add(pool(0xff9a50, 4, 10, 0.25, [-8.4, 0.03, 0]));
  for (const z of [-3, -1, 1, 3]) root.add(halo(0xffa860, 1.2, 0.5, [-9.6, 2.35, z]));
  const hz = haze(q.detail ? 10 : 0, [-8, 1.5, -7, 10, 4, 6], 0x806050, 0.2, 7); root.add(hz);
  const hz2 = haze(q.detail ? 6 : 0, [-8, 1, -7, 10, 3.5, 6], 0x307068, 0.18, 7, 9); root.add(hz2);

  const L = lights(ctx, [
    { pos: [12.6, 2.6, 2.2], color: 0xbfe0d8, intensity: 5, range: 6 },
    { pos: [0, 3.6, -5], color: 0xff8a3a, intensity: 30, range: 18 },
    { pos: [-8.4, 2.6, 0], color: 0xffa860, intensity: 10, range: 10 },
    { pos: [6, 3.4, 3], color: 0x30c8b0, intensity: 22, range: 16 },
    { pos: [-4, 3.4, 4], color: 0xff6a3a, intensity: 16, range: 14 },
    { pos: [12.4, 1.8, -0.2], color: 0xff8a3a, intensity: 2.5, range: 4 },
    { pos: [0, 4.5, 0], color: 0xffffff, intensity: 0, range: 25 },
    { pos: [-2, 2.5, 11], color: 0xff5030, intensity: 5, range: 8 },
  ]);
  L[6].base = 60; L[6].set(0);
  let e = 1; const tgt = new THREE.Vector3();
  return view(ctx, {
    tick(dt, rdt, g, s, t) {
      e = damp(e, s.energy ?? 1, 3, rdt || 1);
      const beat = t * 2.1, pulse = Math.exp(-(beat % 1) * 4), k = flashK(ctx), pk = 0.7 + 0.3 * pulse * k * e;
      amber.emissiveIntensity = a0 * pk * (0.5 + 0.5 * e); teal.emissiveIntensity = t0 * (0.7 + 0.3 * Math.exp(-((beat + 0.5) % 1) * 4) * k) * (0.5 + 0.5 * e); lens.emissiveIntensity = l0 * pk;
      L[1].set(pk * (0.4 + 0.6 * e)); L[3].set((0.6 + 0.4 * Math.sin(t * 1.3)) * (0.4 + 0.6 * e)); L[4].set(pk);
      const strobe = (t % 8) < 1.2 && e > 0.8 && (t * 3) % 1 < 0.25 ? k : 0; L[6].set(strobe);
      for (const b of beams) { const i = b.userData.i; tgt.set(b.position.x + Math.sin(t * 0.7 + i) * 3, 0, b.position.z + 2 + Math.cos(t * 0.5 + i * 2) * 2.5); b.lookAt(tgt); b.material.uniforms.opacity.value = (0.12 + 0.3 * e) * (0.6 + 0.4 * Math.sin(t * 2 + i)); }
      hz.userData.tick(t); hz2.userData.tick(t);
      // Part around the player and the camera.
      const pl = g.player?.pos, c = V.camera.position;
      list.forEach((p, i) => {
        let ox = 0, oz = 0;
        for (const [ax, az, R] of [[pl?.[0] ?? 1e3, pl?.[2] ?? 0, 1.0], [c.x, c.z, 1.1]]) { const dx = p.x - ax, dz = p.z - az, d = Math.hypot(dx, dz); if (d < R && d > 1e-3) { ox += dx / d * (R - d); oz += dz / d * (R - d); } }
        if (ox || oz || Math.abs(p.ox) + Math.abs(p.oz) > 1e-3) { p.ox = damp(p.ox, ox, 8, rdt || 1); p.oz = damp(p.oz, oz, 8, rdt || 1); crowd.put(i, p.x + p.ox, 0, p.z + p.oz, p.yaw); }
      });
      crowd.tick(t, 0.4 + 0.6 * e, dt);
    },
    dispose() { crowd.dispose(); },
  });
}
