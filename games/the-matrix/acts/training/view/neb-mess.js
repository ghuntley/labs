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
  const S = await stage(ctx, 'neb-mess', { rt: { board: () => Object.assign(new THREE.MeshStandardMaterial({ name: 'noticeboard', map: boardTex(), color: 0x8a9494, roughness: 0.8 }), { userData: { finish: false } }) } });
  S.bind('bowl', 'bowl');
  S.ambient({ sky: 0x80b8c8, ground: 0x202a2c, hemi: 0.9, env: 0.4, bg: 0x05080c, fog: [0x0c1c22, 0.02] });
  S.tintGlow('messlamp', 0xd0e8f0); if (S.emis.galley) { S.emis.galley.userData.k *= 0.6; S.tintGlow('galley', 0xe8dcc8); }
  // Pools over the table; the walls fall away into teal shadow.
  const skin = { only: 'chars', volumetric: 0, bounce: 0, fxShare: 0, userData: { twin: true } }, quiet = { volumetric: 0.3, fxShare: 0.3 };
  S.light([-1.2, 2.35, 0], 0xcce2ea, 7, 6, { target: [-1.2, 0, 0], angle: 0.95, penumbra: 0.8, shadow: true, beam: false, ...quiet });
  S.light([1.2, 2.35, 0], 0xcce2ea, 7, 6, { target: [1.2, 0, 0], angle: 0.95, penumbra: 0.8, shadow: true, beam: false, ...quiet });
  S.light([0, 1.9, 2.3], 0xd8e8ec, 3, 6, skin);
  S.light([0, 1.9, -2.0], 0xd8e8ec, 3, 6, skin);
  S.light([-1.5, 1.95, -3.0], 0xd8dcd8, 2, 3, { priority: 0.7, volumetric: 0, bounce: 0, fxShare: 0 });
  S.light([0.6, 1.9, -2.4], 0x98c8d8, 7, 5, quiet);
  S.light([2.6, 1.9, -2.2], 0x88c0d4, 5, 4, quiet);
  S.light([3.6, 2.65, 0.5], 0x94c8dc, 9, 6, { target: [3.8, 0, 1.0], angle: 1.0, penumbra: 0.8, ...quiet });
  S.light([-3.6, 2.65, 0.6], 0x94c8dc, 7, 6, { target: [-4, 0, 0.6], angle: 1.0, penumbra: 0.8, ...quiet });
  S.light([-1.2, 1.9, 2.5], 0x80b8d0, 7, 5, quiet);
  S.light([1.8, 1.9, 2.6], 0x80b8d0, 6, 4.5, quiet);
  S.light([-3.1, 1.2, -1.9], 0x90c0c0, 1.2, 2.5, quiet);
  for (const x of [-1.8, 0.6]) S.beam([x, 1.65, 3.45], [x + 0.5, 0.3, 1.2], { r0: 0.3, radius: 0.6, color: 0x7ab8d8, intensity: 0.3, falloff: 1.4 });
  for (const x of [-1.2, 1.2]) S.beam([x, 2.42, 0], [x, 0.76, 0], { size: [1.6, 0.4], side: [1, 0, 0], spread: 1.7, color: 0xc4e0ea, intensity: 0.15 });
  S.shotLight({ key: 0.95, rim: 1, fill: 0.12, color: '#c8e4ec', rimColor: '#70c0d8', elevation: 32 });
  S.blob([0, 0, 0], 6, 3, 0.5);
  S.motes([0, 1.5, 0], [7, 2.5, 5], 100, 0xc0e0f0, 0.012, 0.4);
  return S.done();
}
