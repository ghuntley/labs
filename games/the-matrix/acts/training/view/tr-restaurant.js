import { stage, THREE, TX, instances } from './kit.js';
import { foliage, named } from './pbr.js';

const night = () => TX.once('rnight', () => TX.canvas(1024, 512, (x, w, h) => {
  const r = TX.rng(8), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#040a0c'); g.addColorStop(0.7, '#0c2420'); g.addColorStop(1, '#06100e'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const bw = 30 + r() * 60, bh = 120 + r() * 300, bx = r() * w; x.fillStyle = `rgb(${6 + r() * 8},${14 + r() * 12},${14 + r() * 10})`; x.fillRect(bx, h - bh, bw, bh);
    for (let j = 8; j < bh; j += 9) for (let q = 4; q < bw - 4; q += 7) if (r() < 0.3) { x.fillStyle = r() < 0.6 ? 'rgba(255,210,150,.7)' : 'rgba(160,255,220,.6)'; x.fillRect(bx + q, h - bh + j, 3, 4); }
  }
  for (let i = 0; i < 90; i++) { const c = ['255,220,160', '160,255,210', '255,255,240'][i % 3], px = r() * w, py = 200 + r() * 300, s = 4 + r() * 14, q = x.createRadialGradient(px, py, 0, px, py, s); q.addColorStop(0, `rgba(${c},.7)`); q.addColorStop(1, `rgba(${c},0)`); x.fillStyle = q; x.fillRect(px - s, py - s, s * 2, s * 2); }
}, { repeat: true }));
const art = () => TX.once('rart', () => TX.canvas(256, 160, (x, w, h) => { const r = TX.rng(12); for (let i = 0; i < 2; i++) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, i ? '#3a4a3a' : '#5a4a30'); g.addColorStop(1, '#14180f'); x.fillStyle = g; x.fillRect(i * 128, 0, 128, h); for (let j = 0; j < 80; j++) { x.fillStyle = `hsla(${30 + r() * 80},25%,${15 + r() * 30}%,.35)`; x.beginPath(); x.ellipse(i * 128 + r() * 128, r() * h, 10 + r() * 25, 4 + r() * 10, r() * 3, 0, 7); x.fill(); } } }));

export async function build(ctx) {
  const S = await stage(ctx, 'tr-restaurant', { rt: { night: () => new THREE.MeshBasicMaterial({ map: night() }), art: () => named(new THREE.MeshStandardMaterial({ map: art(), roughness: 0.6 }), 'painting', false), leaf: S => foliage(S, 0x2e4a28) } });
  S.ambient({ sky: 0x5a7a6a, ground: 0x2a1c12, hemi: 0.55, env: 0.3, bg: 0x0a0c0a, fog: [0x0c120e, 0.03] });
  const A = S.def.anchors, tables = [], chairs = [{ p: [0, 0, -1.05], yaw: 0 }, { p: [0, 0, 1.05], yaw: Math.PI }, { p: A.harp.slice(0, 3), yaw: A.harp[3] }];
  for (const d of ['d1', 'd2', 'd3', 'd4', 'd5']) { const [x, , z] = A[d]; tables.push({ p: [x, 0, z], yaw: Math.PI / 2 }); for (const s of [-1, 1]) chairs.push({ p: [x + s, 0, z], yaw: -s * Math.PI / 2 }); }
  for (const [x, z] of [[-7, -6.5], [0, 6.5], [1.5, -6.5], [-7.5, -1.5]]) { tables.push({ p: [x, 0, z], yaw: 0 }); chairs.push({ p: [x, 0, z - 1], yaw: 0 }, { p: [x, 0, z + 1], yaw: Math.PI }); }
  instances(S, 'table', tables); instances(S, 'chair', chairs, { shadow: true });
  // A soft pool over the table, and one key from the same side for each diner, so faces keep their shape.
  S.light([0.6, 3.4, -0.4], 0xffe0c0, 6, 8, { target: [0, 0.8, 0], angle: 0.5, shadow: true, only: 'world' });
  S.light([1.5, 2.0, -0.4], 0xffe2c4, 6, 5, { target: [0, 1.2, -1.05], angle: 0.4, only: 'chars', bounce: 0, volumetric: 0 });
  S.light([1.5, 2.0, 0.4], 0xffe2c4, 6, 5, { target: [0, 1.2, 1.05], angle: 0.4, only: 'chars', bounce: 0, volumetric: 0 });
  S.light([0, 1.25, 0.1], 0xffc890, 0.5, 3, { only: 'chars' });
  S.light([-5, 3, 4], 0xffd0a0, 13, 9); S.light([5, 3, 2], 0xffd0a0, 13, 9); S.light([-6, 3, -5], 0x80c0a0, 12, 10); S.light([7, 2.5, -3], 0xffc088, 11, 8);
  for (const t of [{ p: [0, 0, 0] }, ...tables]) { S.sprite([t.p[0], 1.0, t.p[2] + (t.p[0] || t.p[2] ? 0 : 0.12)], 0xffc080, 0.8, 0.3); S.blob(t.p, 2.4, 2.4, 0.6); }
  for (const [x, z] of [[-5, 0], [5, 0], [0, 5], [0, -5]]) S.sprite([x, 3.9, z], 0xffc080, 2.2, 0.2);
  // City glow slanting in through the tall windows, and soft cones under the chandeliers.
  for (const z of [-4.5, 1.5, -1.5, 4.5]) S.beam([-9.9, 2.9, z], [-5.5, 0.2, z + 1.2], { size: [1.8, 2.6], color: 0x70b0a0, intensity: 0.45, spread: 1.3 });
  for (const [x, z] of [[-5, 0], [5, 0], [0, 5], [0, -5]]) S.beam([x, 3.8, z], [x, 0.5, z], { r0: 0.5, radius: 1.6, color: 0xffc890, intensity: 0.3 });
  return S.done();
}
