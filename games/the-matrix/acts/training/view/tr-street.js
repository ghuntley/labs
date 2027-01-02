import { stage, THREE, TX, instances, cumulusSky } from './kit.js';
import { crowdView, castCrowd } from './crowd.js';
import { makeCrowd, stepCrowd, makeThrong, stepThrong, packThrong, inCorridor } from '../crowd.js';
import { TUNE } from '../tuning.js';
import { bake, surface, scatter, foliage, named } from './pbr.js';

// A spray of leaves for the canopy cards.
const leafTex = () => TX.once('leaves', () => TX.canvas(256, 256, (x, w) => {
  const r = TX.rng(8);
  for (let i = 0; i < 420; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * w * 0.42, px = w / 2 + Math.cos(a) * d, py = w / 2 + Math.sin(a) * d, l = 40 + r() * 60 - d * 0.1;
    x.save(); x.translate(px, py); x.rotate(r() * 6.28); x.fillStyle = `rgb(${l * 0.72 | 0},${l * 0.9 | 0},${l * 0.64 | 0})`;
    x.beginPath(); x.ellipse(0, 0, 9 + r() * 5, 4 + r() * 2, 0, 0, 7); x.fill(); x.restore();
  }
}));

// Water sheeting down the fountain wall: streaks of foam over darker, smoother runs.
const fallsMaps = () => TX.once('falls', () => {
  const N = 256, r = TX.rng(6), H = new Float32Array(N * N);
  for (let i = 0; i < 500; i++) {
    const k = r() * 0.5, px = r() * N | 0, py = r() * N | 0, l = 20 + r() * 80 | 0, w = 1 + r() * 3 | 0;
    for (let j = 0; j < l; j++) for (let q = 0; q < w; q++) { const o = ((py + j) % N) * N + ((px + q) % N), e = k * Math.sin(Math.PI * j / l) * 1.4; H[o] += (1 - H[o]) * e; }
  }
  const lin = v => (v / 255) ** 2.2;
  return bake(N, (u, v, k, o) => {
    const f = Math.min(1, H[k]);
    o[0] = lin(60 + 160 * f); o[1] = lin(76 + 164 * f); o[2] = lin(76 + 164 * f);
    o[3] = f; o[4] = 1; o[5] = 0.12 + f * 0.5; o[6] = 0;
  }, 2.5);
});

export async function build(ctx) {
  const F = fallsMaps(), ft = F.map;
  const S = await stage(ctx, 'tr-street', { casters: ['bark', 'leaf'], rt: {
    falls: () => named(new THREE.MeshStandardMaterial({ name: 'pbr_falls', map: ft, normalMap: F.nrm, roughnessMap: F.orm, emissive: 0x809898, emissiveMap: ft, emissiveIntensity: 0.25, roughness: 1 }), 'pbr_falls', false),
    pool: S => (S.fb ? new THREE.MeshStandardMaterial({ color: 0x1a2a2a, roughness: 0.05, metalness: 0 }) : S.R.material('water', { color: '#142424', reflect: 0 })),
    leaves: S => scatter(new THREE.MeshStandardMaterial({ name: 'leaves', map: leafTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 }), 0.4, { thin: 1, wear: 0, weather: 0, tint: 0xc0c8b0, gain: 0.6, detail: S.tier }),
    leaf: S => foliage(S, 0x363e30, 0.5),
    bark: S => surface('bark', { color: 0x4a3e34, rough: 0.9, tile: [0.8, 1.2], detail: S.tier, finish: { kind: 'ground', wear: 0, weather: 0.3 } }),
  } });
  S.ambient({ sky: 0xc0d4d0, ground: 0x4a4844, hemi: 1.2, env: 0.5, fog: [0x98a8a6, 0.0025], sun: { dir: [-0.3, 0.9, 0.4], color: 0xfff4e0, i: 2, r: 40 } });
  if (S.fb) cumulusSky(S, { gain: 1, sunDir: S.def.env.sun.dir });
  const r = TX.rng(3);
  const cars = instances(S, 'car', Array.from({ length: 16 }, (_, i) => ({ p: [i % 2 ? -24 : -32, -0.1, -150 + i * 20 + r() * 8], yaw: i % 2 ? 0 : Math.PI })));
  const body = cars.children.find(m => m.material.name === 'carpaint'); if (body) { const c = new THREE.Color(); for (let i = 0; i < 16; i++) body.setColorAt(i, c.set([0xffffff, 0x303030, 0xc8b070, 0x8090a0, 0x506050][i % 5])); }
  const tier = S.q.detail ?? 2, MAIN = Math.max(200, Math.ceil(TUNE.crowdCount * 1.1)), NX = Math.round(100 * (S.q.crowd ?? 1)), NS = 24;
  const NF = [40, 110, 170, 220, 260][tier] ?? 220, ALL = MAIN + NX + NS + NF;
  const reach = [34, 46, 60, 80, 90][tier] ?? 80, near = [10, 18, 24, 34, 50][tier] ?? 34, budget = [12, 32, 56, 90, 160][tier] ?? 100, mids = [0, 24, 60, 100, 140][tier] ?? 100;
  const seen = [], pool = Array.from({ length: ALL }, (_, i) => ({ i, p: null, d: 0, m: {} }));
  const cast = castCrowd(S, ALL), view = cast ? null : crowdView(S, 220);
  // extra background walkers outside the simulated band, and an idle crowd for previews
  const extra = makeCrowd(NX, 99, -70, 70), idle = makeCrowd(120, 5, -30, 30);
  for (const p of extra.list) { if (p.k > 0.8) p.x = -38 - r() * 4; }
  // Small groups chatting at the edges of the plaza.
  const still = [];
  for (let i = 0; i < NS / 3; i++) {
    const x = i % 2 ? 7.3 : -7.4, z = -62 + i * 17 + r() * 6;
    for (let j = 0; j < 3; j++) { const a = j * 2.1 + i; still.push({ x: x + Math.sin(a) * 0.5, z: z + Math.cos(a) * 0.5, face: a + Math.PI, ph: r() * 6, k: r(), clip: j ? 'talk' : 'idle', dir: 1 }); }
  }
  // Scenery walkers that fill the street out. They part around the cast and never touch the player.
  const throng = makeThrong(NF, 57, 22); let throngFor = null;
  const list = [], fwd = new THREE.Vector3(), avoid = [];
  S.on((dt, rdt, g, c) => {
    const C = c.crowd || idle, frozen = C.frozen, cz = g.player ? g.player.pos[2] : S.R.camera.position.z, cam = S.R.camera.position;
    if (!frozen) { for (const t of [ft, F.nrm, F.orm]) t.offset.y += dt * 1.8; if (C === idle) stepCrowd(idle, dt, [], cz); for (const p of still) p.ph += dt * 1.8; }
    if (!frozen || !extra.placed) { for (const p of extra.list) stepOne(p, frozen ? 0 : dt, cz); extra.placed = true; }
    if (cast && C !== idle && (!frozen || throngFor !== C)) {
      const snap = throngFor !== C; throngFor = C;
      if (frozen && c.open) packThrong(throng, C.list, c.open, (C.z0 + C.z1) / 2);
      else {
        avoid.length = 0;
        for (const a of g.actors.values()) if (a.visible && !a.data.extra) avoid.push([a.pos[0], 0, a.pos[2], a === g.player ? (g.cine ? 1.2 : TUNE.throngGapM) : 1.1]);
        if (snap) for (const p of throng.list) { p.off = false; p.dir = p.dir0; p.side = 0; }
        stepThrong(throng, frozen ? 0 : dt, avoid, cz, snap);
      }
    }
    list.length = 0;
    S.R.camera.getWorldDirection(fwd); const fl = Math.hypot(fwd.x, fwd.z) || 1, fx = fwd.x / fl, fz = fwd.z / fl;
    const mid = frozen ? (C.z0 + C.z1) / 2 : cz, band = frozen ? (C.z1 - C.z0) / 2 : 26;
    const cone = Math.tan(S.R.camera.fov * Math.PI / 360) * S.R.camera.aspect * 1.15 + (tier < 2 ? 0 : 0.3), zoom = Math.min(2, 50 / (g.cam.fov || S.R.camera.fov));
    // Keep the line from a scripted camera to its subject open.
    const sight = !c.clear && g.cam.mode !== 'follow' && cam.y < 3 && Math.hypot(g.cam.look[0] - cam.x, g.cam.look[2] - cam.z) < 9 ? [cam.x, cam.z, g.cam.look[0], g.cam.look[2], 0.55] : null;
    seen.length = 0;
    const put = (i, p) => {
      if (p && (c.clear || sight)) p = aside(p, pool[i].m, c.clear, sight);
      if (p) {
        const dx = p.x - cam.x, dz = p.z - cam.z, d = Math.hypot(dx, dz), ahead = dx * fx + dz * fz;
        // Skip walkers in the lens, far away, or well behind the camera (near ones still cast shadows into view).
        if ((cam.y < 2.5 && d < 1.1) || d > reach || (ahead < (tier < 2 ? -1.5 : -6) && fl > 0.5) || (fl > 0.5 && ahead > 0 && Math.abs(dx * fz - dz * fx) > ahead * cone + 2.5)) p = null;
        else if (cast) { const e = pool[i]; e.p = p; e.d = Math.hypot(d, cam.y - 1) / zoom; seen.push(e); return; }
      }
      if (cast) cast.put(i, null); else if (p) list.push(p);
    };
    for (let i = 0; i < MAIN; i++) put(i, C.list[i] || null);
    extra.list.forEach((p, i) => put(MAIN + i, p.x < -20 || Math.abs(p.z - mid) > band ? p : null));
    still.forEach((p, i) => put(MAIN + NX + i, p));
    if (cast) for (let i = 0; i < NF; i++) { const p = throng.list[i]; put(MAIN + NX + NS + i, C === idle || p.off ? null : p); }
    // The nearest walkers get the full skinned figure, up to the tier's budget; simpler ones stand behind them.
    if (cast) { seen.sort((a, b) => a.d - b.d); seen.forEach((e, n) => cast.put(e.i, e.p, n < budget && e.d <= near ? 0 : n < budget + mids && e.d < near * 1.8 ? 1 : 2)); cast.flush(); } else view.draw(list);
    // Lower tiers drop the extra detail of background passers-by, and the lowest their shadows too.
    if (tier < 3) for (const a of g.actors.values()) {
      if (!a.data.extra) continue; const f = S.V.figure(a); if (!f) continue;
      if (!f.root.userData.trLo) { f.root.userData.trLo = 1; f.setLod?.(2); if (tier < 2) f.root.traverse(o => { if (o.isMesh) o.castShadow = false; }); }
    }
    if (S.sun) { S.sun.target.position.set(0, 0, Math.round(cz / 10) * 10); S.sun.position.set(-40, 72, S.sun.target.position.z + 24); }
  });
  S.onReset(() => { extra.placed = false; throngFor = null; });
  return S.done();
}
// Stand a walker just outside a corridor kept free for a staged shot ([x0, z0, x1, z1, halfWidth]),
// so the crowd closes in around the frame instead of leaving a hole.
function aside(p, m, ...lanes) {
  let x = p.x, z = p.z, moved = false;
  for (const L of lanes) {
    if (!L || !inCorridor(L, x, z)) continue;
    const [x0, z0, x1, z1, w] = L, dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1;
    let nx = -dz / l, nz = dx / l; if (l === 1 && !dx && !dz) { nx = 1; nz = 0; }
    const o = (x - x0) * nx + (z - z0) * nz, s = (o || p.k - 0.5) >= 0 ? 1 : -1, to = s * (w + 0.1 + p.k * 0.7);
    x += nx * (to - o); z += nz * (to - o); moved = true;
  }
  return moved ? Object.assign(m, p, { x: Math.max(-7.6, Math.min(7.6, x)), z }) : p;
}
function stepOne(p, dt, cz) { p.z += p.dir * p.v * dt; p.ph += dt * p.v * 4; if (Math.abs(p.z - cz) > 70) p.z = cz - 70 + ((((p.z - cz + 70) % 140) + 140) % 140); }
