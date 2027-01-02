// The black cat: one seamless skinned body, sculpted from blended shapes, grown over with shells of fur
// and walked on planted feet.
// state 0 idle, 1 walk, 2 shiver.
import { THREE, mesh, once, glowTex, canvasTex, rich } from './core.js';
import { whenTrimmed } from './decals.js';
import { rng } from '../../../core/util.js';

let shared = null;
whenTrimmed(() => { shared = null; });

// ---------------------------------------------------------------- skeleton (rest pose, +Z forward, metres)
const TAIL = 9, TAIL_LEN = 0.028, TZ = -0.165;
const BONES = [   // name, parent, position
  ['hips', null, [0, 0.225, -0.1]], ['spine', 'hips', [0, 0.23, -0.01]], ['chest', 'spine', [0, 0.225, 0.07]],
  ['neck', 'chest', [0, 0.245, 0.125]], ['head', 'neck', [0, 0.29, 0.17]],
];
for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
  BONES.push(['ear' + k, 'head', [s * 0.03, 0.328, 0.195]]);
  BONES.push(['arm' + k, 'chest', [s * 0.034, 0.21, 0.1]], ['fore' + k, 'arm' + k, [s * 0.034, 0.136, 0.085]], ['paw' + k, 'fore' + k, [s * 0.032, 0.03, 0.098]]);
  BONES.push(['thigh' + k, 'hips', [s * 0.04, 0.215, -0.11]], ['shin' + k, 'thigh' + k, [s * 0.042, 0.149, -0.068]], ['hock' + k, 'shin' + k, [s * 0.038, 0.078, -0.138]], ['toe' + k, 'hock' + k, [s * 0.037, 0.016, -0.128]]);
}
for (let i = 0; i < TAIL; i++) BONES.push(['tail' + i, i ? 'tail' + (i - 1) : 'hips', [0, 0.25, TZ - i * TAIL_LEN]]);
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i])), BP = n => BONES[BI[n]][2];

// ---------------------------------------------------------------- sculpture
// Tapered capsules and ellipsoids, each blended into the rest with radius `k` and owned by a bone.
function shapes() {
  const S = [];
  const cap = (bone, a, b, r0, r1 = r0, o = {}) => S.push({ bone: BI[bone], a, b, r0, r1, k: o.k ?? 0.02, grp: o.grp || 0 });
  const ell = (bone, c, rx, ry, rz, o = {}) => S.push({ bone: BI[bone], c, r: [rx, ry, rz], rm: Math.min(rx, ry, rz), k: o.k ?? 0.02, grp: o.grp || 0 });
  // Torso: deep narrow chest, tucked waist, rounded haunch, a loose fold under the belly.
  ell('hips', [0, 0.234, -0.105], 0.045, 0.052, 0.07, { k: 0.04 });
  ell('spine', [0, 0.238, -0.02], 0.04, 0.046, 0.085, { k: 0.04 });
  ell('spine', [0, 0.208, -0.06], 0.026, 0.02, 0.05, { k: 0.03 });
  ell('chest', [0, 0.222, 0.07], 0.044, 0.058, 0.075, { k: 0.04 });
  ell('chest', [0, 0.215, 0.125], 0.036, 0.05, 0.04, { k: 0.03 });
  // Neck and head.
  cap('neck', [0, 0.24, 0.115], [0, 0.287, 0.172], 0.04, 0.032, { k: 0.03 });
  ell('head', [0, 0.306, 0.195], 0.045, 0.038, 0.047, { k: 0.02 });
  ell('head', [0, 0.293, 0.204], 0.05, 0.028, 0.036, { k: 0.015 });      // cheeks
  ell('head', [0, 0.288, 0.238], 0.019, 0.016, 0.019, { k: 0.016 });     // muzzle
  ell('head', [0, 0.302, 0.23], 0.013, 0.014, 0.02, { k: 0.014 });       // bridge
  ell('head', [0, 0.274, 0.232], 0.011, 0.009, 0.014, { k: 0.01 });      // chin
  for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
    ell('head', [s * 0.011, 0.285, 0.244], 0.012, 0.011, 0.012, { k: 0.006 });
    const g1 = s > 0 ? 1 : 2, g2 = s > 0 ? 3 : 4;
    ell('arm' + k, [s * 0.03, 0.232, 0.092], 0.022, 0.054, 0.036, { k: 0.025, grp: g1 });
    cap('arm' + k, BP('arm' + k), BP('fore' + k), 0.025, 0.017, { k: 0.02, grp: g1 });
    cap('fore' + k, BP('fore' + k), BP('paw' + k), 0.016, 0.012, { k: 0.012, grp: g1 });
    ell('paw' + k, [s * 0.032, 0.013, 0.107], 0.017, 0.013, 0.021, { k: 0.01, grp: g1 });
    ell('thigh' + k, [s * 0.034, 0.205, -0.1], 0.028, 0.062, 0.058, { k: 0.025, grp: g2 });
    cap('thigh' + k, BP('thigh' + k), BP('shin' + k), 0.033, 0.02, { k: 0.02, grp: g2 });
    cap('shin' + k, BP('shin' + k), BP('hock' + k), 0.019, 0.012, { k: 0.012, grp: g2 });
    cap('hock' + k, BP('hock' + k), BP('toe' + k), 0.0125, 0.012, { k: 0.008, grp: g2 });
    ell('toe' + k, [s * 0.037, 0.012, -0.117], 0.016, 0.012, 0.022, { k: 0.01, grp: g2 });
  }
  for (let i = 0; i < TAIL; i++) {
    const a = BP('tail' + i), r = t => 0.015 - 0.007 * (t / TAIL) ** 1.5;
    cap('tail' + i, i ? a : [0, 0.247, TZ + 0.02], [0, a[1], a[2] - TAIL_LEN], r(i), r(i + 1), { k: i ? 0.004 : 0.02, grp: 5 });
  }
  return S;
}
function sdf(s, x, y, z) {
  if (s.c) {
    const dx = (x - s.c[0]) / s.r[0], dy = (y - s.c[1]) / s.r[1], dz = (z - s.c[2]) / s.r[2];
    return (Math.sqrt(dx * dx + dy * dy + dz * dz) - 1) * s.rm;
  }
  const ax = x - s.a[0], ay = y - s.a[1], az = z - s.a[2], bx = s.b[0] - s.a[0], by = s.b[1] - s.a[1], bz = s.b[2] - s.a[2];
  const t = Math.min(1, Math.max(0, (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz)));
  const dx = ax - bx * t, dy = ay - by * t, dz = az - bz * t;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (s.r0 + (s.r1 - s.r0) * t);
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** Surface nets over the blended field. */
function sculpt(S, h) {
  const lo = [-0.095, -0.012, TZ - TAIL * TAIL_LEN - 0.03], hi = [0.095, 0.37, 0.28];
  const [nx, ny, nz] = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), F = new Float32Array(nx * ny * nz).fill(1);
  for (const s of S) {
    const m = s.k + h * 2, r = s.c ? s.r : [0, 1, 2].map(() => Math.max(s.r0, s.r1));
    const a = s.c || s.a, b = s.c || s.b;
    const i0 = [0, 1, 2].map(i => Math.max(0, Math.floor((Math.min(a[i], b[i]) - r[i] - m - lo[i]) / h)));
    const i1 = [nx, ny, nz].map((n, i) => Math.min(n - 1, Math.ceil((Math.max(a[i], b[i]) + r[i] + m - lo[i]) / h)));
    for (let k = i0[2]; k <= i1[2]; k++) for (let j = i0[1]; j <= i1[1]; j++) for (let i = i0[0]; i <= i1[0]; i++) {
      const o = i + nx * (j + ny * k); F[o] = smin(F[o], sdf(s, lo[0] + i * h, lo[1] + j * h, lo[2] + k * h), s.k);
    }
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + nx * (j + ny * k); let mask = 0;
    for (let c = 0; c < 8; c++) if (F[o + off[c]] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [p, q] of E) {
      const a = F[o + off[p]], b = F[o + off[q]]; if ((a < 0) === (b < 0)) continue;
      const t = a / (a - b); x += (p & 1) + ((q & 1) - (p & 1)) * t; y += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t; z += (p >> 2) + ((q >> 2) - (p >> 2)) * t; n++;
    }
    cell[o] = pos.length / 3; pos.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h);
    if (!i || !j || !k) continue;
    const in0 = mask & 1;
    for (const [c, u, v] of [[1, nx, nx * ny], [2, nx * ny, 1], [4, 1, nx]]) {
      if (((mask >> c) & 1) === in0) continue;
      const A = cell[o], B = cell[o - u], C = cell[o - u - v], D = cell[o - v];
      if (in0) idx.push(A, B, C, A, C, D); else idx.push(A, C, B, A, D, C);
    }
  }
  return { pos, idx };
}

function ear(pos, idx, skin, s, bone) {
  // A cupped, pointed ear.
  const base = pos.length / 3, R = 6, C = 8, o = BP(bone);
  for (const side of [1, -1]) for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) {
    const v = j / R, u = i / C * 2 - 1, w = 0.03 * (1 - v) ** 0.85 + 0.0015;
    const x = u * w, y = v * 0.064 - 0.014, z = 0.012 * u * u * (1 - v) - (side < 0 ? 0.012 * (1 - v * 0.7) * (1 - u * u * 0.8) : 0);
    // Lean outward and turn slightly out.
    const ca = Math.cos(0.32 * s), sa = Math.sin(0.32 * s), X = x * ca + y * sa, Y = y * ca - x * sa;
    const cb = Math.cos(0.55 * s), sb = Math.sin(0.55 * s);
    pos.push(o[0] + X * cb + z * sb, o[1] + Y, o[2] + z * cb - X * sb); skin.push(BI[bone]);
  }
  const n = (R + 1) * (C + 1);
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
    const a = base + j * (C + 1) + i, b = a + 1, c = a + C + 1, d = c + 1;
    idx.push(a, b, d, a, d, c, a + n, d + n, b + n, a + n, c + n, d + n);
  }
}

function body(h) {
  const S = shapes(), { pos, idx } = sculpt(S, h), nv = pos.length / 3, ears = [];
  ear(pos, idx, ears, 1, 'earL'); ear(pos, idx, ears, -1, 'earR');
  const N = pos.length / 3, si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), uv = new Float32Array(N * 2), coat = new Float32Array(N * 2);
  const acc = new Float32Array(BONES.length);
  for (let i = 0; i < N; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    uv[i * 2] = (z + x * 0.7) * 9; uv[i * 2 + 1] = (y + x * 0.5) * 9;
    coat[i * 2] = furAt(x, y, z, i >= nv); coat[i * 2 + 1] = i >= nv ? 0 : smooth(0.2, 0.27, y) * (1 - smooth(0.1, 0.17, z)) + (z < TZ ? 1 : 0);
    if (i >= nv) { si[i * 4] = ears[i - nv]; sw[i * 4] = 1; continue; }
    acc.fill(0);
    // Limbs on opposite sides never share a vertex.
    let near = null, nd = 1;
    const ds = S.map(s => { const d = sdf(s, x, y, z); if (d < nd) { nd = d; near = s; } return d; });
    S.forEach((s, k) => {
      if (s.grp && near.grp && s.grp !== near.grp) return;
      if (s.grp && s.grp < 5 && !near.grp && y > 0.275) return;
      const d = Math.max(0, ds[k] - nd), w = Math.exp(-d / (s.grp === 5 || near.grp === 5 ? 0.006 : 0.011));
      if (w > 0.01) acc[s.bone] = Math.max(acc[s.bone], w);
    });
    let tot = 0;
    for (let c = 0; c < 4; c++) { let b = 0; for (let k = 1; k < acc.length; k++) if (acc[k] > acc[b]) b = k; si[i * 4 + c] = b; sw[i * 4 + c] = acc[b]; tot += acc[b]; acc[b] = 0; }
    for (let c = 0; c < 4; c++) sw[i * 4 + c] /= tot || 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('coat', new THREE.BufferAttribute(coat, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Length of the coat in metres: short on the face and paws, long on the ruff, britches and tail. */
function furAt(x, y, z, ear) {
  if (ear) return 0.0025;
  if (z < TZ + 0.01) return 0.006;
  let l = 0.007;
  l += 0.003 * Math.exp(-(((z - 0.14) / 0.04) ** 2)) * (1 - smooth(0.27, 0.31, y));   // ruff
  l += 0.004 * Math.exp(-(((z + 0.15) / 0.04) ** 2)) * smooth(0.1, 0.18, y);          // britches
  l *= 0.35 + 0.65 * smooth(0.03, 0.16, y);
  l *= 1 - 0.65 * smooth(0.17, 0.22, z) * smooth(0.25, 0.28, y);
  for (const s of [-1, 1]) l *= smooth(0.008, 0.02, Math.hypot(x - s * 0.022, y - 0.306, z - 0.234));
  return l * smooth(0.006, 0.02, Math.hypot(x, y - 0.294, z - 0.253));
}

/** `n` copies of the body, each marked with its height in the coat. */
function shells(g, n) {
  const out = new THREE.BufferGeometry(), N = g.attributes.position.count;
  for (const [k, a] of Object.entries(g.attributes)) {
    const A = new a.array.constructor(a.array.length * n); for (let i = 0; i < n; i++) A.set(a.array, i * a.array.length);
    out.setAttribute(k, new THREE.BufferAttribute(A, a.itemSize));
  }
  const sh = new Float32Array(N * n); for (let i = 0; i < n; i++) sh.fill((i + 1) / n, i * N, (i + 1) * N);
  out.setAttribute('shell', new THREE.BufferAttribute(sh, 1));
  const src = g.index.array, I = new Uint32Array(src.length * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < src.length; j++) I[i * src.length + j] = src[j] + i * N;
  out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}

/** Strands: r height of each hair, g its tint, b broad clumps. */
function strandTex() {
  const N = 256, r = rng(19), d = new Uint8Array(N * N * 4), C = 16, cl = Float32Array.from({ length: C * C }, r);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * C, v = y / N * C, i = u | 0, j = v | 0, a = u - i, b = v - j, at = (p, q) => cl[(q % C) * C + (p % C)];
    const c = (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    const o = (y * N + x) * 4; d[o] = 255 * Math.min(1, (0.25 + 0.85 * r()) * (0.7 + 0.5 * c)); d[o + 1] = 255 * r(); d[o + 2] = 255 * c; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const FUR_V = /* glsl */`
attribute vec2 coat; attribute float shell; uniform vec4 furU;   // bristle, sway, time, length
varying vec3 vFurP; varying vec3 vFurN; varying float vShell;
`;
const FUR_MOVE = /* glsl */`
{
  vFurP = position; vFurN = normal; vShell = shell;
  float up = clamp(coat.y, 0.0, 1.0) * furU.x, L = coat.x * furU.w * (1.0 + up * 0.8);
  // Hair lies back along the body and down the legs, and stands on end in a fright.
  vec3 lie = position.y < 0.17 && position.z > -0.17 ? vec3(0.0, -1.0, -0.3) : vec3(0.0, -0.45, -1.0);
  lie -= normal * dot(lie, normal);
  vec3 dir = normalize(normal + lie * (0.9 - 0.8 * up) * shell);
  transformed += dir * L * shell;
  transformed.x += furU.y * L * shell * shell;
}`;
const FUR_F = /* glsl */`
uniform sampler2D furT; uniform vec4 furRim; varying vec3 vFurP; varying vec3 vFurN; varying float vShell;
`;
const FUR_CUT = /* glsl */`
vec3 fw = abs(vFurN); fw *= fw; fw /= fw.x + fw.y + fw.z;
vec3 fq = vFurP * vec3(7.0, 7.0, 4.0);
vec3 fs = texture2D(furT, fq.zy).rgb * fw.x + texture2D(furT, fq.xz).rgb * fw.y + texture2D(furT, fq.xy).rgb * fw.z;
// Blending three projections flattens the spread; open it up again.
float fh = clamp((fs.r - 0.5) * 1.8 + 0.55, 0.0, 1.0);
if (fh < vShell * 0.95) discard;
diffuseColor.rgb *= mix(0.45, 1.5, vShell) * (0.7 + 0.6 * fs.g) * (0.8 + 0.4 * fs.b);
`;
const FUR_RIM = /* glsl */`
{
  // Light caught in the guard hairs along the silhouette.
  float fr = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
  outgoingLight += furRim.rgb * furRim.a * fr * fr * fr * (0.3 + 0.7 * vShell) * (0.4 + 0.6 * smoothstep(-0.3, 0.8, vFurN.y));
}
`;
function furMat(tex, U) {
  const m = new THREE.MeshStandardMaterial({ color: 0x1c1a19, roughness: 0.75, metalness: 0 });
  m.name = 'catfur'; m.userData.character = false; m.userData.finish = false; m.userData.dither = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, { furT: { value: tex } });
    sh.vertexShader = FUR_V + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + FUR_MOVE);
    sh.fragmentShader = FUR_F + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + FUR_CUT).replace('#include <opaque_fragment>', FUR_RIM + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'btr-fur';
  return m;
}

function parts(detail, fine) {
  if (shared) return shared;
  const r = rng(7);
  const coat = canvasTex(128, 128, (c, w) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, w);
    for (let i = 0; i < 1800; i++) { const v = 90 + r() * 80 | 0, x = r() * w, y = r() * w; c.strokeStyle = `rgba(${v},${v},${v},0.5)`; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 7, y + 2 + r() * 2); c.stroke(); }
  }, { repeat: true });
  coat.colorSpace = THREE.NoColorSpace;
  const fur = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0b, roughness: 0.7, specularIntensity: 0.5, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x4a4c50), bumpMap: coat, bumpScale: 0.8 });
  fur.userData.character = false; fur.userData.finish = false;
  const eyeTex = canvasTex(64, 64, c => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, '#d8c860'); g.addColorStop(0.7, '#98a040'); g.addColorStop(1, '#303010');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#000'; c.beginPath(); c.ellipse(32, 32, 9, 23, 0, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(24, 22, 4, 0, 7); c.fill();
  });
  const eyeGeo = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
  { const p = eyeGeo.attributes.position, u = eyeGeo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * 0.5 + 0.5, p.getY(i) * 0.5 + 0.5); }
  const whisk = [];
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const P = t => [s * (0.016 + (0.06 + i * 0.004) * t), 0.287 - i * 0.002 + (0.012 - i * 0.008) * t - 0.008 * t * t, 0.249 + (0.006 - i * 0.01) * t - 0.01 * t * t];
    for (let k = 0; k < 3; k++) whisk.push(...P(k / 3), ...P((k + 1) / 3));
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(whisk, 3));
  shared = {
    fur, geo: body(detail > 0 ? 0.0065 : 0.01), eyeGeo, wg,
    eye: new THREE.MeshBasicMaterial({ map: eyeTex, color: 0x8a8a80 }),
    nose: new THREE.MeshStandardMaterial({ color: 0x1a1416, roughness: 0.35 }),
    hair: new THREE.LineBasicMaterial({ color: 0x3a3a3a, transparent: true, opacity: 0.2 }),
    shade: new THREE.MeshBasicMaterial({ map: glowTex(), color: 0, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    disc: new THREE.PlaneGeometry(0.26, 0.55).rotateX(-Math.PI / 2),
  };
  // Fur grows from a coarser copy of the body.
  if (detail > 0) { const n = fine ? 14 : detail > 1 ? 6 : 4; shared.coatGeo = shells(body(fine ? 0.009 : 0.013), n); shared.strands = strandTex(); }
  for (const [k, v] of Object.entries(shared)) once('cat:' + k, () => v);
  return shared;
}

// ---------------------------------------------------------------- gait
const STRIDE = 0.34, DUTY = 0.62;
const seg = (a, b) => { const p = BP(a), q = BP(b); return { len: Math.hypot(q[1] - p[1], q[2] - p[2]), ang: Math.atan2(q[2] - p[2], p[1] - q[1]) }; };
/** Two-bone solve in the YZ plane. Angles are measured from straight down toward +Z. Returns [upper, lower]. */
function solve(dy, dz, l1, l2, bend) {
  const d = Math.min((l1 + l2) * 0.999, Math.max(Math.abs(l1 - l2) + 1e-3, Math.hypot(dy, dz)));
  const base = Math.atan2(dz, -dy), a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const up = base + a * bend, ky = -Math.cos(up) * l1, kz = Math.sin(up) * l1;
  return [up, Math.atan2(Math.sin(base) * d - kz, Math.cos(base) * d + ky)];
}

export function cat(V) {
  const P = parts(V?.q?.detail ?? 2, rich(V?.q)), root = new THREE.Group();
  mesh(P.disc, P.shade, 0, 0.01, 0, root);   // contact shadow
  const B = {}, list = BONES.map(([n, p, at]) => { const b = new THREE.Bone(); b.name = n; const o = p ? BP(p) : [0, 0, 0]; b.position.set(at[0] - o[0], at[1] - o[1], at[2] - o[2]); if (p) B[p].add(b); B[n] = b; return b; });
  const skin = new THREE.SkinnedMesh(P.geo, P.fur); skin.add(B.hips); skin.updateMatrixWorld(true); skin.bind(new THREE.Skeleton(list));
  skin.castShadow = skin.receiveShadow = true; skin.frustumCulled = false; root.add(skin);
  const U = { furU: { value: new THREE.Vector4(0, 0, 0, 1) }, furRim: { value: new THREE.Vector4(1, 0.95, 0.85, 0.02) } };
  let coat = null;
  if (P.coatGeo) {
    coat = new THREE.SkinnedMesh(P.coatGeo, furMat(P.strands, U)); coat.bind(skin.skeleton, skin.bindMatrix);
    coat.frustumCulled = false; coat.receiveShadow = true; coat.userData.noGI = true; coat.userData.noReflect = true; root.add(coat);
  }
  const H = BP('head'), onHead = (o, x, y, z) => { o.position.set(x - H[0], y - H[1], z - H[2]); B.head.add(o); return o; };
  const eyes = [-1, 1].map(s => { const e = onHead(new THREE.Mesh(P.eyeGeo, P.eye), s * 0.021, 0.307, 0.2335); e.scale.set(0.0105, 0.008, 0.006); e.rotation.set(0, s * 0.4, s * 0.22, 'YXZ'); return e; });
  onHead(new THREE.Mesh(P.eyeGeo, P.nose), 0, 0.295, 0.2535).scale.set(0.0065, 0.0048, 0.004);
  onHead(new THREE.LineSegments(P.wg, P.hair), 0, 0, 0);

  const legs = [];
  for (const [k, o, s] of [['L', 0, 1], ['R', 0.5, -1]]) {
    // Lateral walk: hind left, fore left, hind right, fore right.
    legs.push({ up: B['arm' + k], low: B['fore' + k], end: B['paw' + k], a: seg('arm' + k, 'fore' + k), b: seg('fore' + k, 'paw' + k), top: BP('arm' + k), foot: BP('paw' + k), par: B.chest, ph: o + 0.75, bend: -1, s });
    legs.push({ up: B['thigh' + k], low: B['shin' + k], mid: B['hock' + k], end: B['toe' + k], a: seg('thigh' + k, 'shin' + k), b: seg('shin' + k, 'hock' + k), c: seg('hock' + k, 'toe' + k), top: BP('thigh' + k), foot: BP('toe' + k), par: B.hips, ph: o, bend: 1, s });
  }
  for (const l of legs) l.home = l.up.position.clone();
  const tail = Array.from({ length: TAIL }, (_, i) => B['tail' + i]), hip0 = B.hips.position.clone();
  const v = new THREE.Vector3(), prev = new THREE.Vector3();
  let time = 0, walk = 0, shake = 0, last = -1, phase = 0, seen = false, arch = 0, since = 0, look = 0;
  // Pitch of a bone chain in the body's frame (rotation about X; positive tips the nose down).
  const pitchOf = b => { let a = 0; for (; b && b.isBone; b = b.parent) a += b.rotation.x; return a; };

  root.userData.update = (dt, data, pr) => {
    const st = pr?.state ?? data?.state ?? 0;
    if (pr && !pr.visible) { seen = false; last = st; return; }
    let moved = seen ? Math.hypot(root.position.x - prev.x, root.position.z - prev.z) : 0;
    if (moved > 0.5) { moved = 0; seen = false; }
    prev.copy(root.position);
    if (st === 1 && (last === 0 || !seen)) { time = 0; phase = 0.1; walk = 1; shake = 0; arch = 0; look = 0; }   // identical gait on every pass
    if (st !== last) since = 0;
    seen = true; last = st; time += dt; since += dt;
    const k = Math.min(1, dt * 9); walk += ((st === 1 ? 1 : 0) - walk) * k;
    // The shiver runs from head to tail and dies away; the back stays up a moment longer.
    const burst = st === 2 ? smooth(0.04, 0.16, since) * (1 - smooth(0.45, 0.7, since)) : 0;
    shake += (burst - shake) * Math.min(1, dt * 20); arch += ((st === 2 ? 1 : 0) - arch) * Math.min(1, dt * (st === 2 ? 12 : 5));
    look += ((st === 1 ? 0.15 + 0.5 * smooth(0.5, 1.1, time) * (1 - smooth(1.3, 1.5, time)) : st === 2 ? 0.6 : 0.55) - look) * Math.min(1, dt * 6);
    if (st === 1) phase += (pr ? moved : dt * 0.8) / STRIDE;
    const ph = phase * Math.PI * 2, wave = lag => Math.sin(time * 52 - lag) * shake;

    // Body: the spine sways against the stride, the hips ride a little higher than the shoulders.
    B.hips.position.set(hip0.x + Math.sin(ph) * 0.006 * walk, hip0.y - 0.012 * walk + Math.cos(ph * 2) * 0.005 * walk + 0.006 * arch, hip0.z);
    B.hips.rotation.set(-0.06 * walk - 0.12 * arch + Math.sin(ph * 2) * 0.025 * walk, Math.sin(ph) * 0.08 * walk, Math.sin(ph) * 0.05 * walk + wave(2.4) * 0.14);
    B.spine.rotation.set(0.07 * walk + 0.14 * arch, -Math.sin(ph) * 0.1 * walk, -wave(1.4) * 0.16);
    B.chest.rotation.set(0.08 * walk + 0.04 * arch - Math.sin(ph * 2) * 0.025 * walk, -Math.sin(ph) * 0.07 * walk, wave(0.7) * 0.2);
    const cp = pitchOf(B.chest), cy = B.hips.rotation.y + B.spine.rotation.y + B.chest.rotation.y;
    // The head is carried low and level, steady while the shoulders work beneath it.
    B.neck.rotation.set(0.22 * walk - cp * 0.6 - 0.02 * arch, -cy * 0.6 + look * 0.4, 0, 'YXZ');
    B.head.rotation.set(-0.22 * walk - cp * 0.4 + 0.02 * arch + Math.cos(ph * 2) * 0.02 * walk, -cy * 0.4 + Math.sin(time * 0.8) * 0.35 * (1 - walk) * (1 - arch) + look * 0.6, wave(0) * 0.3, 'YXZ');
    const flick = Math.max(0, Math.sin(time * 5.3) - 0.93) * 8;
    B.earL.rotation.set(-0.1 * arch - 0.2 * flick, 0.3 * flick, -0.12 * arch); B.earR.rotation.set(-0.1 * arch, 0, 0.12 * arch);
    const blink = 1 - 0.85 * Math.max(0, 1 - Math.abs(((time + 0.6) % 2.7) - 1.2) / 0.08);
    for (const e of eyes) e.scale.y = 0.008 * blink * (1 - 0.6 * shake);

    // Legs reach for feet that stay planted through each stance.
    for (const l of legs) {
      const u = (((phase + l.ph) % 1) + 1) % 1;
      // Shoulder blades rise and fall over the back as each foreleg takes weight.
      l.up.position.y = l.home.y + (l.mid ? 0 : 0.012 * Math.max(0, Math.sin(Math.min(1, u / DUTY) * Math.PI)) * walk);
    }
    root.updateMatrixWorld(true);
    for (const l of legs) {
      const u = (((phase + l.ph) % 1) + 1) % 1, reach = STRIDE * DUTY;
      let fz, fy = 0, sw = 0, curl = 0;
      if (u < DUTY) fz = reach * (0.5 - u / DUTY);
      else {
        // Lift early, reach forward and set the paw down softly.
        const s = (u - DUTY) / (1 - DUTY); sw = Math.sin(Math.pow(s, 0.8) * Math.PI); curl = Math.sin(Math.min(1, s * 1.3) * Math.PI);
        fz = reach * (-0.5 + 1.06 * s * s * (3 - 2 * s) - 0.06 * smooth(0.75, 1, s)); fy = sw * (l.mid ? 0.035 : 0.05);
      }
      // Caught mid-stride in the shiver: one forepaw reaching, the opposite hind leg trailing.
      const held = (l.mid ? -0.035 - 0.05 * l.s : 0.035 + 0.055 * l.s) * arch;
      const tz = l.foot[2] + (fz + (l.mid ? 0.015 : 0.005)) * walk + held, ty = l.foot[1] + fy * walk;
      // Joint position in the root's frame.
      skin.worldToLocal(l.up.getWorldPosition(v));
      const pp = pitchOf(l.par);
      let ay = ty, az = tz, cAng = 0;
      if (l.mid) { cAng = l.c.ang - fz * 3.2 * walk - held * 4 - sw * 0.6 * walk; ay += Math.cos(cAng) * l.c.len; az -= Math.sin(cAng) * l.c.len; }
      const [a1, a2] = solve(ay - v.y, az - v.z, l.a.len, l.b.len, l.bend);
      // Rotation about X that carries a segment from its rest angle to `ang`.
      const r1 = -(a1 - l.a.ang), r2 = -(a2 - l.b.ang);
      // Paws are set down near one line beneath the body.
      l.up.rotation.set(r1 - pp, 0, -l.s * 0.07 * walk - (B.hips.rotation.z + (l.mid ? 0 : B.spine.rotation.z + B.chest.rotation.z)) * 0.8);
      l.low.rotation.x = r2 - r1;
      if (l.mid) { const r3 = -(cAng - l.c.ang); l.mid.rotation.x = r3 - r2; l.end.rotation.x = -r3 + curl * 0.6 * walk; }
      else l.end.rotation.x = -r2 + curl * 1.3 * walk;
    }

    // Tail: low and trailing on the move with the tip turned up, upright when idle, bristling low in the shiver.
    const hp = B.hips.rotation.x;
    tail.forEach((j, i) => {
      const t = i / (TAIL - 1);
      const idle = i === 0 ? 0.5 : i < 4 ? 0.3 : i > 6 ? -0.3 : 0.05;
      const go = i === 0 ? -0.55 : i < 3 ? -0.12 : i < 6 ? 0.16 : 0.3;
      const up = i === 0 ? -0.75 : i < 3 ? 0.0 : i < 6 ? 0.22 : 0.2;
      let x = idle + (go - idle) * walk; x += (up - x) * arch;
      const sway = Math.sin(ph - i * 0.7) * (0.03 + 0.1 * t) * walk + Math.sin(time * 2.6 - i * 0.6) * (0.04 + 0.07 * t) * (1 - walk * 0.6);
      j.rotation.set(x - (i === 0 ? hp : 0) + Math.sin(ph * 2 - i * 0.8) * 0.03 * walk * t, sway + wave(3 + i * 0.5) * 0.1, 0);
    });
    if (coat) {
      U.furU.value.set(arch, wave(1.5) * 0.8 + Math.sin(ph) * 0.15 * walk, time, 1);
      const ex = V?.R?.exposure || 1; U.furRim.value.w = 0.09 / ex;
    }
  };
  root.userData.dispose = () => { skin.skeleton.dispose(); coat?.material.dispose(); };
  root.userData.update(0, {}, null);
  return root;
}
