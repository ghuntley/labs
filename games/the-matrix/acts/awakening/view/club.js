import { THREE, load, own, lights, view, pools, byTier, lean, beam, haze, damp, rng, flashK, lerp, glows, gain, full, shafts, lampCone, pool, crowd as castCrowd } from './kit.js';
import { people } from './crowd.js';

const segDist = (x, z, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

export async function build(ctx) {
  const { root, def, q, V, R } = ctx, LY = def.layout;
  const M = await load(ctx, 'club');
  const amber = own(M, /club_amber/), teal = own(M, /club_teal/), lens = own(M, /glow_lens/);
  const a0 = amber.emissiveIntensity, t0 = teal.emissiveIntensity, l0 = lens.emissiveIntensity;

  // A packed floor. Only the meeting corner and a narrow sight line to the watcher stay open;
  // everyone else steps aside for the player and the camera.
  const r = rng(8), all = [], [x0, z0, x1, z1] = LY.floor, [mx, mz] = LY.meet, [wx, wz] = LY.watch;
  const clear = [[mx, mz, mx, mz + 0.01, 1.75], [LY.pier[0], LY.pier[1], LY.pier[0], LY.pier[1] + 0.01, 0.75], [mx, mz, wx, wz, 0.55], [wx, wz, wx, wz + 0.01, 0.8], [-8.4, -2.6, -7.6, -1, 1.2], [-8.5, 1, -8.5, 1.01, 0.8], [-4.2, 6.2, -1.2, 6.2, 0.9]];
  const S = 0.78;
  for (let gx = x0; gx <= x1; gx += S) for (let gz = z0; gz <= z1; gz += S) {
    const x = gx + (r() - 0.5) * 0.4, z = gz + (r() - 0.5) * 0.4;
    if (LY.pillars.some(([a, b]) => Math.hypot(a - x, b - z) < 0.95) || LY.posts.some(([a, b]) => Math.hypot(a - x, b - z) < 0.7) || LY.cages.some(([a, b]) => Math.hypot(a - x, b - z) < 1.3)) continue;
    if (clear.some(l => segDist(x, z, l) < l[4])) continue;
    if (Math.abs(x) < 5.8 && z < -7.2) continue;
    // Thin out toward the edges.
    const edge = Math.max(Math.abs(x - 1) / 10, Math.abs(z) / 8); if (r() < edge * edge * 0.7 && Math.hypot(x - mx, z - mz) > 4) continue;
    all.push({ x, z, yaw: r() < 0.6 ? Math.PI + (r() - 0.5) * 2 : r() * 6.28, ox: 0, oz: 0, k: r() });
  }
  // The better figures go where the cameras travel.
  const near = p => Math.min(Math.hypot(p.x - mx, p.z - mz) * 0.8, segDist(p.x, p.z, [-1.6, 4, -1.2, -3]), segDist(p.x, p.z, [2.5, 1.5, mx, mz]), segDist(p.x, p.z, [-7, -1, 0, 1])) + p.k * 2;
  all.sort((a, b) => near(a) - near(b));
  // Detailed dancers stand where the cameras go; the rest of the floor is filled with cheaper figures.
  const share = q.crowd ?? 1, nHero = Math.min(all.length, byTier(q, [0, 44, 96, 170, 220])), nFill = byTier(q, [60, 90, 120, 120, 120]);
  const list = all.slice(0, nHero), fill = all.slice(nHero, nHero + nFill);
  let crowd = castCrowd(ctx, list.length / share, { kind: 'club', anim: 'dance', seed: 8, shadow: false, colors: ['#0a0a0c', '#141418', '#3a0a10', '#10161c', '#1e1028', '#26262a', '#0c0c0e'] });
  if (crowd) {
    fill.push(...list.splice(crowd.count));
    // Fewer arms in the air than the default mix, and a few people talking near the quiet corner.
    list.forEach((p, i) => crowd.anim?.(i, p.k < 0.3 && Math.hypot(p.x - mx, p.z - mz) < 4 ? 'talk' : p.k > 0.93 ? 'dance2' : 'dance'));
    crowd.put = (i, x, y, z, yaw) => crowd.set(i, [x, y, z], yaw); list.forEach((p, i) => crowd.put(i, p.x, 0, p.z, p.yaw)); crowd.tick = (t, e, dt) => crowd.update(dt * (0.5 + 0.5 * e));
  }
  else { fill.push(...list.splice(0)); crowd = { put() {}, tick() {}, dispose() {} }; }
  const fm = people(fill, { rim: 0x0c2420, rough: 0.6, cheap: lean(q) }); fm.userData.noGI = true; root.add(fm);
  const groups = [[list, crowd.put], [fill, fm.userData.put]];

  // A few moving heads over the stage end of the floor. Most of the room stays dark.
  const [gx, gz] = LY.pendants;
  const cols = [0x30e0b0, 0x40a0ff, 0xb0ffe0, 0x30e0b0], beams = [], G = [];
  const nb = byTier(q, [3, 4, 6, 8, 8]);
  for (let i = 0; i < nb; i++) {
    const b = beam(cols[i % 4], 6, 0.08, 0.7, 0.5); b.position.set(-5.5 + ((i * 5) % 6) * 2.4, 3.85, i % 3 === 2 ? 0 : -4); b.userData.i = i; root.add(b); beams.push(b);
    G.push([b.position.x, b.position.y, b.position.z, 0.4, cols[i % 4], 0.5]);
  }
  // Backlight raking over the crowd from the stage.
  const rakes = [];
  for (let i = 0; i < (q.detail ? 4 : 2); i++) { const b = beam(i % 2 ? 0x30e0b0 : 0x90ffd8, 12, 0.15, 1.8, 0.4); b.position.set(-3 + i * 2, 4.4, -7.5); b.userData.i = i; root.add(b); rakes.push(b); G.push([b.position.x, 4.4, -7.4, 0.8, 0x80ffd0, 0.7]); }
  root.add(pools([[gx, 0.03, gz, 7, 7, 0x30d8a8, 0.25], [0, 0.03, -6.5, 8, 5, 0x30d8a8, 0.2], [-8.4, 0.03, 0, 4, 10, 0xff9a50, 0.15]]));
  for (const z of [-3, -1, 1, 3]) G.push([-9.6, 2.35, z, 0.5, 0xffa860, 0.5]);
  for (let i = 0; i < 7; i++) { const a = i * Math.PI / 3, rr = i < 6 ? 0.75 : 0; G.push([gx + Math.cos(a) * rr, 3.0 + (i % 2) * 0.15 - (i === 6 ? 0.2 : 0), gz + Math.sin(a) * rr, 0.7, 0x60ffc8, 0.6]); }
  G.push([gx, 2.6, gz, 4, 0x20c090, 0.12]);
  // Scattered points far off that soften into bokeh behind the close-ups.
  for (let i = 0; i < 16; i++) G.push([lerp(-11, 11, r()), lerp(2.2, 4.2, r()), lerp(-8.5, -3, r()), 0.2 + r() * 0.25, [0x3070ff, 0x40ffc0, 0x3070ff, 0xffb070][i % 4], 0.6]);
  for (let i = 0; i < 12; i++) G.push([11.3, 1.4 + r() * 1.2, 4.5 + r() * 4, 0.06 + r() * 0.08, i % 4 ? 0x2860ff : 0x40e0c0, 0.8]);
  const gl = glows(G, { twinkle: 0.4 }); root.add(gl);
  // Lit haze hangs behind the dancers, so the ones in front read as silhouettes.
  const veil = [pool(0x40c8a0, 9, 5, 0.1, [gx, 2.2, gz - 2.5], [0, 0, 0]), pool(0x40b898, 14, 6, 0.05, [0, 2.6, -7.2], [0, 0, 0]),
    pool(0x3a8a90, 6, 4, 0.1, [11.4, 2.0, 6.2], [0, -Math.PI / 2, 0]), pool(0x3a9080, 6, 4, 0.1, [9.5, 2.0, 8.5], [0, Math.PI, 0]), pool(0x3a8a78, 12, 5, 0.05, [0, 2.2, -1], [0, 1.0, 0])];
  for (const v of veil) { v.userData.o = v.material.opacity; v.userData.noGI = true; root.add(v); }
  const hz = haze(byTier(q, [0, 4, 6, 10, 10]), [-7, 1.2, -7, 8, 3.6, 2], 0x2a9070, 0.2, 6); root.add(hz);
  for (const s of hz.children) { s.material.blending = THREE.AdditiveBlending; s.material.opacity *= 0.3; }

  const spot = (pos, target, color, intensity, range, angle, o = {}) => ({ pos, target, color, intensity, range, angle, penumbra: 0.8, beam: false, ...o });
  const L = lights(ctx, [
    spot([mx - 0.8, 3.4, mz - 0.6], [mx, 1.2, mz], 0xc0d8c8, 5, 7, 0.6, { specular: 0.3, volumetric: 0 }),
    spot([0, 4.4, -7.4], [0, 0.8, 0], 0x40e0b8, 50, 18, 0.6, { volumetric: 0.6, shadow: q.detail > 2 }),
    spot([-8.6, 3.0, 0], [-8.4, 0, 0], 0xffa860, 12, 9, 1.0, { volumetric: 0.2 }),
    spot([gx, 3.0, gz], [gx, 0, gz + 0.3], 0x50ffc8, 22, 9, 1.0, { volumetric: 0.5 }),
    spot([6, 4, -3], [4, 0.5, 1.5], 0x3070ff, 22, 12, 0.55, { volumetric: 0.3 }),
    spot([mx + 1.6, 3.0, mz + 1.2], [mx - 0.5, 1.2, mz - 0.4], 0x50c8b0, 6, 7, 0.6, { volumetric: 0 }),
    { pos: [0, 4.5, -2], color: 0xd8fff8, intensity: 0, range: 25, contact: false },
    { pos: [-2, 2.5, 11], color: 0xff5030, intensity: 4, range: 8 },
    spot([-1, 4.2, 5], [-1.5, 0.5, 3], 0x30c0a0, 8, 9, 0.6, { volumetric: 0.2 }),
    spot([8, 4, -5], [8.5, 0.5, -5], 0xff7a40, 14, 9, 0.6, { volumetric: 0.3 }),
    // A wash on the plaster pier behind Trinity.
    spot([7.8, 3.4, 5.0], [5.4, 1.8, 4.1], 0xb8c0a8, 11, 8, 0.3, { only: 'world', volumetric: 0 }),
    spot([-5, 4, -1], [-6, 0.5, 2], 0xff5a40, 12, 10, 0.5, { volumetric: 0.3 }),
    spot([9.5, 3.8, 5.5], [11.6, 1.6, 7.6], 0x50a8b0, 10, 8, 0.6, { only: 'world', volumetric: 0 }),
  ]);
  L[6].base = 30; L[6].set(0);
  const rich = full(R);
  // Light pouring through the mesh walls and down the entrance stair.
  const rays = shafts(ctx, [
    { type: 'blinds', pos: [0, 2.9, -8.6], target: [0, 0.4, -1.5], size: [3, 2.6], color: 0x30d8b0, intensity: 1.4, slats: 8, open: 0.6, panes: 6, soft: 0.6 },
    lampCone(gx, 3.0, gz, { r0: 0.8, radius: 2.4, color: 0x50ffc8, k: 0.35 }),
    { pos: [-2, 3.8, 15.6], target: [-2, 0.3, 9.5], size: [1.4, 2], color: 0xff5030, intensity: 1.2, soft: 0.7 },
    { type: 'blinds', pos: [11.8, 2.2, -6], target: [6, 0.3, -4.5], size: [1.6, 1.8], color: 0xff7a40, intensity: 1.0, slats: 8, open: 0.6, soft: 0.6 },
    { type: 'blinds', pos: [-4, 2.9, -8.6], target: [-5, 0.4, -2], size: [3, 2.6], color: 0x30d8b0, intensity: 1.0, slats: 8, open: 0.6, panes: 6, soft: 0.6 },
    ...[-3, -1, 1, 3].map(z => lampCone(-9.6, 2.35, z, { to: 1.1, r0: 0.15, radius: 0.6, color: 0xffa860, k: 0.3 })),
  ]);
  let e = 1; const tgt = new THREE.Vector3();
  return view(ctx, {
    tick(dt, rdt, g, s, t) {
      e = damp(e, s.energy ?? 1, 3, rdt || 1);
      const beat = t * 2.1, pulse = Math.exp(-(beat % 1) * 4), k = flashK(ctx), pk = 0.7 + 0.3 * pulse * k * e, E = gain(R) * (rich ? 1 : 0.6);
      amber.emissiveIntensity = a0 * pk * (0.5 + 0.5 * e); teal.emissiveIntensity = t0 * 0.6 * (0.7 + 0.3 * Math.exp(-((beat + 0.5) % 1) * 4) * k) * (0.5 + 0.5 * e); lens.emissiveIntensity = l0 * pk;
      L[1].set(pk * (0.5 + 0.5 * e)); L[3].set(0.85 + 0.15 * pk); L[4].set((0.6 + 0.4 * Math.sin(t * 1.3)) * (0.5 + 0.5 * e)); L[8].set((0.5 + 0.5 * Math.sin(t * 0.9)) * e); L[9].set(pk); L[11].set((0.6 + 0.4 * Math.sin(t * 1.7)) * e);
      const strobe = (t % 8) < 1.2 && e > 0.8 && (t * 3) % 1 < 0.25 ? k : 0; L[6].set(strobe + (s.kick || 0) * 0.3 * k);
      for (const b of beams) { const i = b.userData.i; tgt.set(b.position.x + Math.sin(t * 0.7 + i) * 3, 0, b.position.z + 1.5 + Math.cos(t * 0.5 + i * 2) * 2.5); b.lookAt(tgt); b.material.uniforms.opacity.value = E * (0.05 + 0.3 * e) * (0.6 + 0.4 * Math.sin(t * 2 + i)); }
      for (const b of rakes) { const i = b.userData.i; tgt.set(b.position.x * 2 + Math.sin(t * 0.4 + i) * 4, 1 + Math.sin(t * 0.6 + i * 2) * 1.5, 6); b.lookAt(tgt); b.material.uniforms.opacity.value = E * (0.05 + 0.18 * e) * pk; }
      for (const v of rays) v.set(0.6 + 0.4 * pk * e);
      gl.material.uniforms.k.value = E * (0.4 + 0.3 * e); gl.material.uniforms.t.value = t;
      hz.userData.tick(t); for (const v of veil) v.material.opacity = v.userData.o * E * (0.6 + 0.4 * e);
      // Part around the player, the camera and anyone walking through.
      const c = V.camera.position, push = [[c.x, c.z, g.cam.mode === 'follow' ? 1.1 : s.part ?? 1.5]];
      for (const a of g.actors.values()) if (a.visible && (a === g.player || a.id === 'trinity')) push.push([a.pos[0], a.pos[2], 0.95]);
      let moved = false;
      for (const [arr, put] of groups) arr.forEach((p, i) => {
        let ox = 0, oz = 0;
        for (const [ax, az, Rr] of push) { const dx = p.x - ax, dz = p.z - az; if (Math.abs(dx) > Rr || Math.abs(dz) > Rr) continue; const d = Math.hypot(dx, dz); if (d < Rr && d > 1e-3) { ox += dx / d * (Rr - d); oz += dz / d * (Rr - d); } }
        if (ox || oz || Math.abs(p.ox) + Math.abs(p.oz) > 1e-3) { p.ox = damp(p.ox, ox, 8, rdt || 1); p.oz = damp(p.oz, oz, 8, rdt || 1); put(i, p.x + p.ox, 0, p.z + p.oz, p.yaw); moved = true; }
      });
      if (moved) fm.userData.flush();
      crowd.tick(t, 0.4 + 0.6 * e, dt); fm.userData.tick(t, 0.4 + 0.6 * e);
    },
    dispose() { crowd.dispose(); fm.geometry.dispose(); fm.material.dispose(); },
  });
}
