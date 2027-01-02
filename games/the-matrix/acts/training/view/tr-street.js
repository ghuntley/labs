import { stage, THREE, TX, instances, daySky } from './kit.js';
import { crowdView, castCrowd } from './crowd.js';
import { makeCrowd, stepCrowd } from '../crowd.js';

export async function build(ctx) {
  const ft = TX.once('falls', () => TX.canvas(256, 256, (x, w, h) => { const r = TX.rng(6); x.fillStyle = '#3c4c4c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(220,240,240,${r() * 0.5})`; const px = r() * w, py = r() * h, l = 20 + r() * 80; x.fillRect(px, py, 1 + r() * 3, l); x.fillRect(px, py - h, 2, l); } }, { repeat: true }));
  const S = await stage(ctx, 'tr-street', { rt: {
    falls: () => new THREE.MeshStandardMaterial({ map: ft, emissive: 0x809898, emissiveMap: ft, emissiveIntensity: 0.5, roughness: 0.2 }),
    pool: () => new THREE.MeshStandardMaterial({ color: 0x1a2a2a, roughness: 0.05, metalness: 0.6 }),
  } });
  S.ambient({ sky: 0xd0e4e0, ground: 0x5a5650, hemi: 1.5, env: 0.5, fog: [0xb8c8c4, 0.007], sun: { dir: [-0.5, 0.9, 0.3], color: 0xfff4e0, i: 1.3, r: 40 } });
  if (S.fb) daySky(S);
  const r = TX.rng(3); instances(S, 'car', Array.from({ length: 16 }, (_, i) => ({ p: [i % 2 ? -24 : -32, -0.1, -150 + i * 20 + r() * 8], yaw: i % 2 ? 0 : Math.PI })));
  const MAIN = 200, NX = Math.round(140 * (S.q.crowd ?? 1));
  const cast = castCrowd(S, MAIN + NX), view = cast ? null : crowdView(S, 220);
  // extra background walkers outside the simulated band, and an idle crowd for previews
  const extra = makeCrowd(NX, 99, -70, 70), idle = makeCrowd(120, 5, -30, 30);
  for (const p of extra.list) { if (p.k > 0.8) p.x = -38 - r() * 4; }
  const list = [];
  S.on((dt, rdt, g, c) => {
    const C = c.crowd || idle, frozen = C.frozen, cz = g.player ? g.player.pos[2] : S.R.camera.position.z, cam = S.R.camera.position;
    if (!frozen) { ft.offset.y += dt * 1.8; if (C === idle) stepCrowd(idle, dt, [], cz); }
    if (!frozen || !extra.placed) { for (const p of extra.list) stepOne(p, frozen ? 0 : dt, cz); extra.placed = true; }
    list.length = 0;
    const mid = frozen ? (C.z0 + C.z1) / 2 : cz, band = frozen ? (C.z1 - C.z0) / 2 : 26;
    const put = (i, p) => { if (p && cam.y < 2.5 && Math.abs(p.x - cam.x) < 0.9 && Math.abs(p.z - cam.z) < 0.9) p = null; if (cast) cast.put(i, p); else if (p) list.push(p); };
    for (let i = 0; i < MAIN; i++) put(i, C.list[i] || null);
    extra.list.forEach((p, i) => put(MAIN + i, p.x < -20 || Math.abs(p.z - mid) > band ? p : null));
    if (cast) cast.flush(); else view.draw(list);
    if (S.sun) { S.sun.target.position.set(0, 0, Math.round(cz / 10) * 10); S.sun.position.set(-40, 72, S.sun.target.position.z + 24); }
  });
  S.onReset(() => { extra.placed = false; });
  return S.done();
}
function stepOne(p, dt, cz) { p.z += p.dir * p.v * dt; p.ph += dt * p.v * 4; if (Math.abs(p.z - cz) > 70) p.z = cz - 70 + ((((p.z - cz + 70) % 140) + 140) % 140); }
