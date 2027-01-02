import { stage, THREE, TX } from './kit.js';

// Duty roster and pinned notes beside the hatch.
const boardTex = () => TX.once('messboard', () => TX.canvas(512, 320, (x, w, h) => {
  const r = TX.rng(17); x.fillStyle = '#4a4034'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,230,200'},.08)`; x.fillRect(r() * w, r() * h, 2, 2); }
  const note = (px, py, nw, nh, col, rot) => {
    x.save(); x.translate(px, py); x.rotate(rot); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(3, 4, nw, nh); x.fillStyle = col; x.fillRect(0, 0, nw, nh);
    x.fillStyle = 'rgba(30,40,50,.55)'; for (let j = 16; j < nh - 8; j += 11) x.fillRect(8, j, (nw - 16) * (0.4 + r() * 0.6), 3);
    x.fillStyle = '#b03020'; x.beginPath(); x.arc(nw / 2, 6, 4, 0, 7); x.fill(); x.restore();
  };
  // roster grid
  x.fillStyle = '#c8ccc0'; x.fillRect(20, 20, 250, 180); x.fillStyle = '#1e2a30'; x.font = 'bold 20px monospace'; x.fillText('WATCH ROTA', 32, 46);
  x.strokeStyle = '#3a4a50'; for (let i = 0; i <= 7; i++) { x.beginPath(); x.moveTo(30 + i * 33, 58); x.lineTo(30 + i * 33, 190); x.stroke(); }
  for (let j = 0; j <= 6; j++) { x.beginPath(); x.moveTo(30, 58 + j * 22); x.lineTo(261, 58 + j * 22); x.stroke(); }
  for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) if (r() < 0.4) { x.fillStyle = ['#3a6a8a', '#8a6a2a', '#4a7a4a'][(i + j) % 3]; x.fillRect(34 + i * 33, 62 + j * 22, 25, 14); }
  // hand-drawn map of the tunnels
  x.fillStyle = '#1c3440'; x.fillRect(290, 24, 200, 150); x.strokeStyle = '#8ac0d0'; x.lineWidth = 2;
  for (let i = 0; i < 9; i++) { x.beginPath(); let a = 300 + r() * 180, b = 34 + r() * 130; x.moveTo(a, b); for (let j = 0; j < 4; j++) { a = Math.max(298, Math.min(482, a + (r() - .5) * 90)); b = Math.max(32, Math.min(166, b + (r() - .5) * 70)); x.lineTo(a, b); } x.stroke(); }
  x.strokeStyle = '#e0b040'; x.beginPath(); x.arc(400, 110, 12, 0, 7); x.stroke();
  for (let i = 0; i < 7; i++) note(20 + i * 70 + r() * 10, 195 + (i < 4 ? 20 : 0) + r() * 15, 56 + r() * 14, 60 + r() * 20, ['#d8d0b0', '#c8d4d8', '#d8c080', '#b8c8b0'][i % 4], (r() - .5) * 0.2);
}));

export async function build(ctx) {
  const S = await stage(ctx, 'neb-mess', { rt: { board: () => Object.assign(new THREE.MeshStandardMaterial({ name: 'noticeboard', map: boardTex(), roughness: 0.8 }), { userData: { finish: false } }) } });
  S.bind('bowl', 'bowl');
  S.ambient({ sky: 0x80b8c8, ground: 0x202a2c, hemi: 0.9, env: 0.4, bg: 0x05080c, fog: [0x0c1c22, 0.02] });
  S.tintGlow('messlamp', 0xd0e8f0); if (S.emis.galley) { S.emis.galley.userData.k *= 0.6; S.tintGlow('galley', 0xffcc9c); }
  // Cool pools over the table, darker walls around it and two small warm accents.
  const accent = { priority: 0.7, volumetric: 0, bounce: 0 }, skin = { only: 'chars', volumetric: 0, bounce: 0, fxShare: 0 };
  S.light([-1.2, 2.35, 0], 0xcce2ea, 8, 8, { target: [-1.2, 0, 0], angle: 1.15, penumbra: 0.8, shadow: true, beam: false });
  S.light([1.2, 2.35, 0], 0xcce2ea, 8, 8, { target: [1.2, 0, 0], angle: 1.15, penumbra: 0.8, beam: false });
  S.light([0, 1.9, 2.3], 0xe8ecec, 4, 6, skin);
  S.light([0, 1.9, -2.0], 0xe8ecec, 3.5, 6, skin);
  S.light([0, 1.9, 2.5], 0x98cce0, 3.5, 6);
  S.light([0, 2.0, -2.0], 0xa8d0e0, 3, 6);
  S.light([-1.5, 1.95, -3.1], 0xffd0a4, 1.4, 2.4, accent);
  S.light([0.6, 1.45, -3.2], 0xa8d4e4, 2, 3.5);
  S.light([3.6, 2.6, 0.5], 0x94c8dc, 7, 6.5);
  S.light([-3.6, 2.6, 0.6], 0x94c8dc, 7, 6.5);
  S.light([4.4, 2.2, 1.2], 0xffc898, 0.8, 2, accent);
  S.light([2.4, 2.3, 2.2], 0xc0dce6, 3.5, 5);
  S.light([-3.1, 1.2, -1.9], 0xb0d0b0, 1.2, 2.5);
  for (const x of [-1.2, 1.2]) S.sprite([x, 2.4, 0], 0xd0e8f0, 2.0, 0.12);
  // Cold light in through the portholes and soft cones over the table.
  for (const x of [-1.8, 0.6]) S.beam([x, 1.65, 3.45], [x + 0.5, 0.3, 1.2], { r0: 0.3, radius: 0.6, color: 0x7ab8d8, intensity: 0.6, falloff: 1.4 });
  for (const x of [-1.2, 1.2]) S.beam([x, 2.42, 0], [x, 0.76, 0], { size: [1.6, 0.4], side: [1, 0, 0], spread: 1.7, color: 0xc4e0ea, intensity: 0.25 });
  for (const [x, z] of [[3.6, 0.5], [-3.6, 0.6]]) S.beam([x, 2.72, z], [x, 0, z], { r0: 0.4, radius: 1.1, color: 0x80c4dc, intensity: 0.25 });
  S.blob([0, 0, 0], 6, 3, 0.5);
  S.motes([0, 1.5, 0], [7, 2.5, 5], 100, 0xc0e0f0, 0.012, 0.4);
  return S.done();
}
