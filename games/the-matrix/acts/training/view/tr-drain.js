import { stage, THREE, TX, pool, fxFallback } from './kit.js';
import { pipePath } from '../sets/own.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-drain');
  S.ambient({ sky: 0x4a8898, ground: 0x101818, hemi: 1.0, env: 0.4, bg: 0x040c10, fog: [0x081a22, 0.028] });
  const follow = S.light([0, 60, 0], 0x60a0d0, 30, 25);
  const top = S.light([0, 15, 200], 0xcfe6ff, 250, 50, { target: [0, 0, 200], angle: 0.6 });
  S.light([6, 6, 204], 0x5088a8, 40, 30);
  const water = pool(S, { kind: 'water', pos: [0, 0, 200], w: 36, d: 36, seg: 48, color: 0x0c2028, glow: 0x02080c, opacity: 0.88, amp: 0.06, freq: 1.7, fxo: { opacity: 0.85, foam: 0.25, glow: [0.004, 0.02, 0.028], flow: [0.2, 0, 0.6], wave: { amp: 0.12, speed: 3, len: 1.2, decay: 1.5, width: 1.5 } } });
  let rip = 0;
  // torrent down the pipe floor and out of the mouth
  const flowTex = TX.once('flow', () => { const N = 256, f = TX.noise(8, N, 5, 8); return TX.canvas(N, N, x => { const d = x.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = f[(j >> 2) * N + i] * 0.6 + f[j * N + i] * 0.4, a = Math.max(0, v - 0.42) * 600; d.data.set([170, 215, 235, Math.min(255, 40 + a)], (j * N + i) * 4); } x.putImageData(d, 0, 0); }, { repeat: true }); });
  const fm = S.keep(new THREE.MeshBasicMaterial({ map: flowTex, color: 0x88b8d0, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= 80; i++) { const p = pipePath(i / 80); for (let j = 0; j <= 6; j++) { const a = (j / 6 - 0.5) * 2.2; pos.push(p[0] + Math.sin(a) * 3, p[1] - Math.cos(a) * 3 + 0.6 * (1 - Math.abs(a) / 1.1) * 0.5, p[2]); uv.push(j / 3, i * 0.5); if (i < 80 && j < 6) { const q = i * 7 + j; idx.push(q, q + 1, q + 7, q + 1, q + 8, q + 7); } } }
  const fg = S.keep(new THREE.BufferGeometry()); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fg.setIndex(idx);
  S.root.add(new THREE.Mesh(fg, fm));
  const fall = new THREE.PlaneGeometry(4, 10, 4, 10), fp = fall.attributes.position;
  for (let i = 0; i < fp.count; i++) { const v = 0.5 - fp.getY(i) / 10; fp.setXYZ(i, fp.getX(i) * (1 + v * 0.5), 7 - v * v * 7.5 - v, 186.5 + Math.sqrt(v) * 5); }
  const fallM = new THREE.Mesh(S.keep(fall), fm); S.root.add(fallM); fallM.visible = fxFallback(S.V);

  const belly = S.node('belly'), beams = [];
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { beams.push(S.shaft([x, 16.4, 200 + z], [x * 0.4, 0, 200 + z * 0.4], 0.8, 5, 0xbcd8ff, 0.18)); beams.push(S.sprite([x, 16.3, 200 + z], 0xcfe6ff, 5, 0.8)); }
  beams.push(S.shaft([0, 17, 200], [0, 0, 200], 4, 7, 0xd0e8ff, 0.12));
  const claw = new THREE.Group(), head = S.node('claw'), fin = S.node('finger'); head.removeFromParent(); fin.removeFromParent(); claw.add(head);
  const fingers = [0, 1, 2, 3].map(i => { const p = new THREE.Group(); p.rotation.y = i * Math.PI / 2 + 0.78; const f = fin.clone(true); f.position.set(0.3, 0.7, 0); p.add(f); claw.add(p); return f; });
  const line = new THREE.Mesh(S.keep(new THREE.CylinderGeometry(0.05, 0.05, 40, 6).translate(0, 21.6, 0)), new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.6, roughness: 0.4 })); claw.add(line);
  S.root.add(claw); S.props.claw = claw;
  const junk = S.node('junk'); junk.removeFromParent();
  const junks = Array.from({ length: 8 }, () => { const j = junk.clone(true); j.visible = false; S.root.add(j); return j; });
  const under = new THREE.Mesh(S.keep(new THREE.SphereGeometry(1, 12, 8)), S.keep(new THREE.MeshBasicMaterial({ color: 0x0a3a50, transparent: true, opacity: 0.5, side: THREE.BackSide, depthTest: false, depthWrite: false })));
  under.renderOrder = 999; under.frustumCulled = false; S.root.add(under);
  const bub = S.motes([0, -3, 200], [8, 6, 8], 300, 0xa0d0ff, 0.03, 0.7);
  S.haze([[0, 3, 195, 20], [5, 6, 205, 18]], 0x406070, 0.15);
  S.on((dt, rdt, g, c) => {
    flowTex.offset.y -= dt * 1.5; rip -= dt; if (rip <= 0) { rip = 0.4; water.ripple([(Math.random() - .5) * 4, 0, 191 + Math.random() * 2], 1); }
    const cam = S.R.camera.position; follow?.move(cam.x, cam.y + 1.5, cam.z + 4);
    const on = !!c.lights; belly.visible = on; for (const b of beams) b.visible = on; top?.set(on ? 1 : 0);
    const p = g.props.get('claw'); for (const f of fingers) f.rotation.z = (p?.state || 0) * 0.6 - 0.15;
    junks.forEach((j, i) => { const q = c.debris?.[i]; j.visible = !!q; if (q) { j.position.fromArray(q.pos); j.rotation.set(i, i * 2 + S.t, 0); } });
    under.visible = !!c.under || cam.y < 0; under.position.copy(cam); if (bub) bub.visible = under.visible;
  });
  return S.done();
}
