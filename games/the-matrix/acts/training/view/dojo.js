import { stage, THREE, TX } from './kit.js';
import { relief, surface, foliage, named } from './pbr.js';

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
// The normal map carries height in blue: each mat swells gently and sinks into its seams.
function mats(S) {
  const t = TX.once('mats', () => {
    const N = S.q.detail ? 1024 : 512, r = TX.rng(21), n = TX.noise(31, 256, 4, 4), A = new Uint8Array(N * N * 4), B = new Uint8Array(N * N * 4), C = new Uint8Array(N * N * 4), H = new Float32Array(N * N);
    const rowH = N / 3, strands = N / 4 | 0, tone = [1, 0.97, 1.02], jit = Array.from({ length: strands * 3 + 3 }, () => 0.93 + r() * 0.12);
    const DEPTH = 0.008, px = 3 / N;
    for (let j = 0; j < N; j++) {
      const row = Math.min(2, Math.floor(j / rowH)), v = (j - row * rowH) / rowH, e = Math.min(v, 1 - v), seam = e < 0.02, st = (v * 24) % 1, stitch = st < 0.12 ? 0.96 : 1;
      const swell = Math.min(1, Math.max(0, (e - 0.012) / 0.05)), crown = swell * swell * (3 - 2 * swell), bind = Math.sin(st * Math.PI);
      for (let i = 0; i < N; i++) {
        const k = (j * N + i) * 4, u = i / N * strands, si = Math.floor(u), f = u - si, nz = n[((j * 256 / N) | 0) * 256 + ((i * 256 / N) | 0)];
        if (seam) {
          const w = 0.9 + 0.2 * (((i >> 2) + (j >> 2)) & 1); A[k] = 52 * w; A[k + 1] = 42 * w; A[k + 2] = 30 * w; C[k] = 190; C[k + 1] = 235;
          H[j * N + i] = 0.25 * Math.min(1, e / 0.012) * 0.6 + crown * 0.3;
        } else {
          const reed = Math.sin(f * Math.PI), edge = Math.min(1, (e - 0.02) * 40);
          const c = jit[row * strands + si] * tone[row] * stitch * (0.9 + (nz - 0.5) * 0.35 + 0.12 * reed) * (0.9 + 0.1 * edge);
          A[k] = 178 * c; A[k + 1] = 170 * c; A[k + 2] = 136 * c;
          H[j * N + i] = 0.1 + crown * 0.6 + reed * 0.22 * crown + bind * 0.06 * crown;
          // The crowns of the reeds and the trodden patches are polished; the gaps and stitches stay matte.
          C[k] = 255 * (0.8 + 0.2 * reed) * (0.85 + 0.15 * edge);
          C[k + 1] = Math.min(255, 255 * (0.8 - 0.1 * reed + (nz - 0.5) * 0.4 + (jit[row * strands + si] - 0.99) * 0.6 + (stitch < 1 ? 0.08 : 0)));
        }
        A[k + 3] = B[k + 3] = C[k + 3] = 255;
      }
    }
    const g = DEPTH / px * 0.5;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4, dx = (H[j * N + (i + 1) % N] - H[j * N + (i + N - 1) % N]) * g, dy = (H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i]) * g, l = Math.hypot(dx, dy, 1);
      B[k] = 127.5 - dx / l * 127.5; B[k + 1] = 127.5 - dy / l * 127.5; B[k + 2] = H[j * N + i] * 255;
    }
    const mk = (d, srgb) => {
      const x = new THREE.DataTexture(d, N, N); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter;
      x.generateMipmaps = true; x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.needsUpdate = true; return x;
    };
    return { map: mk(A, true), nrm: mk(B, false), orm: mk(C, false) };
  });
  const m = new THREE.MeshStandardMaterial({ name: 'pbr_mats', map: t.map, color: 0xd8ccb8, normalMap: t.nrm, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: t.orm, aoMap: t.orm, roughness: 1 });
  m.userData.finish = { kind: 'fabric', imperfect: 0.4, weather: 0.3, wear: 0.3 };
  return relief(m, 0.008, { silhouette: false });
}

// Shoji paper. Daylight outside soaks through it, dimmer where the pulp is thick, and the sun
// behind the clerestory shines through toward whoever faces it. `emit` and `glow` follow the
// library's paper screen, so the room keeps the bounce light it was tuned with.
const shoji = (name, color, sky, emit, glow, gain) => S => {
  const c = new THREE.Color(color), e = new THREE.Color(sky).multiplyScalar(emit).add(c.clone().multiplyScalar(glow));
  return surface('paper', { name, color, rough: 0.85, tile: 1.5, detail: S.tier, side: THREE.DoubleSide, ao: 0, emissive: e, emissiveIntensity: 1.6,
    finish: { kind: 'fabric', sss: 0.8, thin: 1, imperfect: 0.3, weather: 0.2, wear: 0 }, through: 0xffe8cc, gain,
    hook: { key: 'shoji', uniforms: { uNz: { value: TX.noise4() } }, pars: 'uniform sampler2D uNz; float shPass=1.;',
      emit: `float thick=clamp((texture2D(map,vMapUv).g-.5)*6.,-1.,1.), cloud=texture2D(uNz,(pbP.xy+pbP.zy*vec2(1.,0.))*.23).r;
        shPass=(1.-thick*.2)*(.8+.4*cloud); totalEmissiveRadiance*=shPass/1.6; pbSSS=shPass;` } });
};

export async function build(ctx) {
  // Ground-floor paper stops direct sun; the clerestory above is built without shadows and lets it through.
  const S = await stage(ctx, 'dojo', { casters: ['shoji', 'shoji2', 'shoji3', 'leaf'], rt: { mats, scroll: () => named(new THREE.MeshStandardMaterial({ map: scroll(), roughness: 0.9 }), 'scroll', false), leaf: S => foliage(S, 0x3c5428),
    shoji: shoji('shoji', 0xf2e2c4, 0xffe6c0, 0.8, 0.45, 1.2), shoji2: shoji('shoji2', 0xc0b098, 0xf0dcc0, 0.14, 0.15, 0.8), shoji3: shoji('shoji3', 0xecdcc0, 0xffe2b8, 0.4, 0.3, 1.2) } });
  const dir = S.def.env.sun.dir;
  S.ambient({ sky: 0xffe6c4, ground: 0x4a3420, hemi: 1.3, env: 0.5, bg: 0x2a2018, fog: [0x3a2c1e, 0.012], sun: { dir, color: 0xffdcae, i: 2.6, r: 13 } });
  S.light([8.4, 2.6, 0], 0xffd4a8, 5, 6);
  // Soft spill from the lit screens, and a little bounce off the mats.
  for (const x of [-6, -1, 4]) S.light([x, 1.8, -6.2], 0xffe4c4, 7, 8, { target: [x, 0.8, 0], angle: 1.2, penumbra: 1, beam: false, volumetric: 0 });
  S.light([0, 3.5, 2.5], 0xffeedc, 7, 14, { volumetric: 0 });
  const d = new THREE.Vector3(...dir).normalize();
  // Shafts through the clerestory, the middle bays first so that lower tiers keep those.
  for (const i of [2, 3, 1, 4, 0]) {
    const a = [-9.5 + i * 3, 5.7, -4.9], l = 5.7 / d.y, b = [a[0] - d.x * l, 0, a[2] - d.z * l];
    if (!S.fb) S.beam(a, b, { size: [2.2, 1.6], color: 0xffecd2, intensity: 0.6, raw: true, soft: 0.6, falloff: 1.0, noise: 0.6, aniso: 0.5 });
    else if (S.q.detail) S.shaft(a, b, 1.6, 2.6, 0xffd8a0, 0.07);
  }
  // Softer spill through the ground-floor screens on the sun side.
  for (const x of [-2, 3.1, -7.2]) S.beam([x, 1.4, -6.9], [x + 0.8, 0.2, -3.5], { size: [2.2, 1.8], color: 0xffe4c4, intensity: 0.25, spread: 1.3 });
  S.sprite([9.5, 1.35, 0], 0xffb060, 0.5, 0.15);
  S.motes([0, 2.5, -1], [14, 5, 8], 400, 0xffe0b0, 0.014, 0.6);
  return S.done();
}
