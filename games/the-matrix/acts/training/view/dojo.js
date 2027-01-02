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

// Woven mats in long rows: one 3 m tile holds three rows, each edged by a single narrow cloth seam.
function mats(S) {
  const t = TX.once('mats', () => {
    const N = S.q.detail ? 1024 : 512, r = TX.rng(21), n = TX.noise(31, 256, 4, 4), A = new Uint8ClampedArray(N * N * 4), B = new Uint8ClampedArray(N * N * 4);
    const rowH = N / 3, strands = 300, tone = [1, 0.97, 1.02], jit = Array.from({ length: strands * 3 }, () => 0.93 + r() * 0.12);
    for (let j = 0; j < N; j++) {
      const row = Math.min(2, Math.floor(j / rowH)), v = (j - row * rowH) / rowH, e = Math.min(v, 1 - v), seam = e < 0.02, stitch = (v * 24) % 1 < 0.12 ? 0.96 : 1;
      for (let i = 0; i < N; i++) {
        const k = (j * N + i) * 4, u = i / N * strands, si = Math.floor(u), f = u - si, nz = n[((j * 256 / N) | 0) * 256 + ((i * 256 / N) | 0)];
        if (seam) { const w = 0.9 + 0.2 * (((i >> 2) + (j >> 2)) & 1); A[k] = 52 * w; A[k + 1] = 42 * w; A[k + 2] = 30 * w; B[k] = 128; B[k + 1] = 128; B[k + 2] = 255; }
        else {
          const c = jit[row * strands + si] * tone[row] * stitch * (0.9 + (nz - 0.5) * 0.35 + 0.12 * Math.sin(f * Math.PI)) * (0.9 + 0.1 * Math.min(1, (e - 0.02) * 40));
          A[k] = 178 * c; A[k + 1] = 170 * c; A[k + 2] = 136 * c;
          B[k] = 128 + Math.cos(f * Math.PI) * -50; B[k + 1] = 128; B[k + 2] = 245;
        }
        A[k + 3] = B[k + 3] = 255;
      }
    }
    const mk = (d, srgb) => { const x = TX.canvas(N, N, c => c.putImageData(new ImageData(d, N, N), 0, 0), { repeat: true, srgb }); x.anisotropy = 8; return x; };
    return { map: mk(A, true), nrm: mk(B, false) };
  });
  return new THREE.MeshStandardMaterial({ map: t.map, color: 0xd8ccb8, normalMap: t.nrm, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.72 });
}

export async function build(ctx) {
  const S = await stage(ctx, 'dojo', { rt: { mats, scroll: () => new THREE.MeshStandardMaterial({ map: scroll(), roughness: 0.9 }) } });
  const dir = S.def.env.sun.dir;
  S.ambient({ sky: 0xffe6c4, ground: 0x4a3420, hemi: 1.3, env: 0.5, bg: 0x2a2018, fog: [0x3a2c1e, 0.012], sun: { dir, color: 0xffdcae, i: 2.6, r: 13 } });
  // Let the sun through the clerestory: the lit paper casts no shadow.
  S.model.traverse(o => { if (o.isMesh && /paper_screen/.test((o.material.name || '') + (o.material.userData.lib || ''))) o.castShadow = false; });
  S.light([8.4, 2.6, 0], 0xffd4a8, 5, 6);
  // Soft spill from the lit screens, and a little bounce off the mats.
  for (const x of [-6, -1, 4]) S.light([x, 1.8, -6.2], 0xffe4c4, 7, 8, { target: [x, 0.8, 0], angle: 1.2, penumbra: 1, beam: false, volumetric: 0 });
  S.light([0, 3.5, 2.5], 0xffeedc, 7, 14, { volumetric: 0 });
  const d = new THREE.Vector3(...dir).normalize();
  for (let i = 0; i < 5; i++) {
    const a = [-9.5 + i * 3, 5.7, -4.9], l = 5.7 / d.y, b = [a[0] - d.x * l, 0, a[2] - d.z * l];
    if (!S.fb) S.R.addVolume({ type: 'shaft', pos: a, target: b, size: [2.2, 1.6], color: 0xffecd2, intensity: 0.6, soft: 0.6, falloff: 1.0, noise: 0.6 });
    else if (S.q.detail) S.shaft(a, b, 1.6, 2.6, 0xffd8a0, 0.07);
  }
  S.sprite([9.5, 1.35, 0], 0xffb060, 0.5, 0.15);
  S.motes([0, 2.5, -1], [14, 5, 8], 400, 0xffe0b0, 0.014, 0.6);
  return S.done();
}
