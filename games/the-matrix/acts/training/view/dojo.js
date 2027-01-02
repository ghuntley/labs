import { stage, THREE, TX } from './kit.js';

// Abstract brush marks for the hanging scrolls.
const scroll = () => TX.once('scroll', () => TX.canvas(256, 512, (x, w, h) => {
  x.fillStyle = '#d9cfb4'; x.fillRect(0, 0, w, h); const r = TX.rng(4);
  x.strokeStyle = '#1c1814'; x.lineCap = 'round';
  for (let c = 0; c < 2; c++) for (let i = 0; i < 4; i++) {
    const cx = 64 + c * 128, cy = 80 + i * 110;
    for (let s = 0; s < 6; s++) { x.lineWidth = 5 + r() * 9; x.beginPath(); const a = cx + (r() - .5) * 60, b = cy + (r() - .5) * 60; x.moveTo(a, b); x.quadraticCurveTo(cx + (r() - .5) * 50, cy + (r() - .5) * 50, cx + (r() - .5) * 70, cy + (r() - .5) * 70); x.stroke(); }
  }
  x.fillStyle = '#9a2a1a'; x.fillRect(90, 470, 18, 18); x.fillRect(218, 470, 18, 18);
}));

export async function build(ctx) {
  const S = await stage(ctx, 'dojo', { rt: { scroll: () => new THREE.MeshStandardMaterial({ map: scroll(), roughness: 0.9 }) } });
  const dir = [-0.35, 0.62, -0.7];
  S.ambient({ sky: 0xffe6c4, ground: 0x4a3420, hemi: 1.3, env: 0.5, bg: 0x2a2018, fog: [0x3a2c1e, 0.012], sun: { dir, color: 0xffdcae, i: 2.6, r: 13 } });
  // Let the sun through the clerestory: the lit paper casts no shadow.
  S.model.traverse(o => { if (o.isMesh && /paper_screen/.test(o.material.name || o.userData.src || '')) o.castShadow = false; });
  S.light([8.6, 2.2, 0], 0xffc080, 6, 6);
  S.light([-4, 5, 3], 0xffe0b8, 14, 16);
  S.light([3, 5, 2], 0xffe0b8, 14, 16);
  if (S.q.detail) for (let i = 0; i < 5; i++) { const x = -8 + i * 3.2; S.shaft([x, 6, -4.8], [x + 3.2, 0, 1.6], 1.6, 2.6, 0xffd8a0, 0.07); }
  S.sprite([9.6, 1.4, 0], 0xffb060, 1.2, 0.25);
  S.motes([0, 2.5, -1], [14, 5, 8], 400, 0xffe0b0, 0.014, 0.6);
  return S.done();
}
