// The mountain wall around open zones: ridged, gullied peaks with baked shadow and occlusion.
import * as THREE from 'three';
import { lib, surface, setOf, mat } from './materials.js';
import { MATS } from './manifest.js';
import { rng, clamp, lerp, smoothstep } from '../../core/util.js';

export const hasRange = L => !!L.terrain && (L.terrain.edge || 0) >= 30;

// Gradient noise with its slope, for crests that do not follow the grid.
const PERM = (() => { const r = rng(1234), p = new Uint8Array(512), a = r.shuffle(Array.from({ length: 256 }, (_, i) => i)); for (let i = 0; i < 512; i++) p[i] = a[i & 255]; return p; })();
const GX = Float32Array.from({ length: 16 }, (_, i) => Math.cos(i / 16 * 6.2832)), GZ = Float32Array.from({ length: 16 }, (_, i) => Math.sin(i / 16 * 6.2832));
let DX = 0, DZ = 0;
function gn(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, I = i & 255, J = j & 255;
  const a = PERM[PERM[I] + J] & 15, b = PERM[PERM[I + 1] + J] & 15, c = PERM[PERM[I] + J + 1] & 15, d = PERM[PERM[I + 1] + J + 1] & 15;
  const va = GX[a] * fx + GZ[a] * fz, vb = GX[b] * (fx - 1) + GZ[b] * fz, vc = GX[c] * fx + GZ[c] * (fz - 1), vd = GX[d] * (fx - 1) + GZ[d] * (fz - 1);
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const du = 30 * fx * fx * (fx * (fx - 2) + 1), dv = 30 * fz * fz * (fz * (fz - 2) + 1), k = va - vb - vc + vd;
  DX = GX[a] + u * (GX[b] - GX[a]) + v * (GX[c] - GX[a]) + u * v * (GX[a] - GX[b] - GX[c] + GX[d]) + du * (vb - va + v * k);
  DZ = GZ[a] + u * (GZ[b] - GZ[a]) + v * (GZ[c] - GZ[a]) + u * v * (GZ[a] - GZ[b] - GZ[c] + GZ[d]) + dv * (vc - va + u * k);
  return va + u * (vb - va) + v * (vc - va) + u * v * k;
}
/** Ridged crests; fine detail gathers on the high ground and thins on steep faces, as erosion leaves it. */
function crag(x, z, oct, sharp) {
  let sum = 0, amp = 0.5, w = 1, tot = 0, ax = 0, az = 0;
  for (let i = 0; i < oct; i++) {
    const n = gn(x, z); ax += DX; az += DZ;
    const r = 1 - Math.min(1, Math.abs(n) * 1.5), soft = n * 0.8 + 0.5;
    let v = lerp(soft, r * r * w, sharp); w = clamp(r * r * 1.8, 0.25, 1);
    v /= 1 + 0.35 * (ax * ax + az * az) * (i ? 1 : 0);
    sum += v * amp; tot += amp; amp *= 0.48;
    const nx = (x * 0.8 - z * 0.6) * 2.03 + 3.1; z = (x * 0.6 + z * 0.8) * 2.03 + 1.7; x = nx;
  }
  return sum / tot;
}

// Per-zone character: peak height, breadth, sharpness, treeline, snowline, haze.
const STYLE = {
  oregon: { peak: 460, wide: 560, sharp: 0.9, tree: 170, snow: 290 },
  gygax: { peak: 330, wide: 560, sharp: 0.8, tree: 110, snow: 300 },
  chthonia: { peak: 560, wide: 1200, sharp: 0.9, haze: 0.6 },
  syrinx: { peak: 300, wide: 600, sharp: 0.9, from: 2.6 },
  dream: { peak: 200, wide: 400, sharp: 1, from: 6.5 },
  ludus: { peak: 230, wide: 520, sharp: 0.7, tree: 90, snow: 210 },
  middletown: { peak: 110, wide: 500, sharp: 0.3, tree: 400, leaf: [0.16, 0.07, 0.02] },
  forest: { peak: 200, wide: 500, sharp: 0.6, tree: 140 },
  frobozz: { peak: 220, wide: 450, sharp: 0.8, tree: 110 },
  grail: { peak: 120, wide: 400, sharp: 0.4, tree: 300 },
  falco: { peak: 90, wide: 260, sharp: 0.9 },
  holodeck: { peak: 90, wide: 260, sharp: 0.8 },
};

const cache = new Map();

/** Height field of the range, shared by the mesh and whatever stands on it. */
export function rangeOf(L, q) {
  const key = L.id + (q.detail ? 1 : 0); if (cache.has(key)) return cache.get(key);
  const t = L.terrain, R = L.r, S = { peak: t.edge * 2.5, wide: 450, sharp: 0.7, tree: t.grass ? 100 : 0, snow: 1e5, from: 1.3, haze: 0.6, ...STYLE[L.id] };
  const rnd = rng((t.seed || 1) + 400), ox = rnd() * 50, oz = rnd() * 50;
  const A = q.detail ? 480 : 240, N = q.detail ? 80 : 40;
  const r0 = R * 1.12, from = R * S.from, r1 = Math.min(L.giant ? 4200 : 2800, Math.max(from + S.wide * 2.6, R * 5));
  const span = r1 - from;
  // clearings for landmarks that stand out in the hills
  const holes = [];
  for (const it of L.items) {
    const rad = { academy: 55, megadon: 75 * (it.s || 1), anorak: 90, turret: 30 }[it.k];
    if (!rad || Math.hypot(it.x, it.z) < R) continue;
    const o = holes.find(o => Math.hypot(o.x - it.x, o.z - it.z) < 60);
    if (o) o.r = Math.max(o.r, Math.hypot(o.x - it.x, o.z - it.z) + 25); else holes.push({ x: it.x, z: it.z, y: it.y + (it.k === 'turret' ? 8 : it.k === 'academy' ? 3 : 0), r: rad });
  }
  const mass = Array.from({ length: 11 }, (_, i) => { const a = (i + rnd() * 0.8) / 11 * 6.283, d = from + span * rnd.range(0.25, 0.6); return [Math.sin(a) * d, Math.cos(a) * d, S.wide * rnd.range(0.45, 0.8), rnd.range(0.5, 1)]; });
  const oct = q.detail ? 6 : 4;
  const shape = (x, z) => {
    const d = Math.hypot(x, z), u = (d - from) / span;
    const foot = L.height(x, z);
    // foothills roll gently; the true range stands behind them
    const near = Math.min(foot, 8 + (d - R) * 0.22 + t.amp * 0.3);
    let px = x / S.wide + ox, pz = z / S.wide + oz;
    const wx = gn(px * 0.7 + 5, pz * 0.7), wz = gn(px * 0.7, pz * 0.7 + 9); px += wx * 0.6; pz += wz * 0.6;
    let m = 0;
    for (const [mx, mz, mr, mh] of mass) { const e = ((x - mx) ** 2 + (z - mz) ** 2) / (mr * mr); if (e < 8) m += mh * Math.exp(-e); }
    m = 0.45 + 0.65 * Math.min(1, m);
    const c = crag(px, pz, oct, S.sharp);
    const rise = smoothstep(-0.1, 0.45, u);
    const hills = crag(x / (S.wide * 0.35) + oz, z / (S.wide * 0.35) + ox, 3, 0.6) * Math.min(70, S.peak * 0.2) * smoothstep(R * 1.05, R * 1.6, d);
    let h = Math.min(near, 60) * (1 - rise * 0.5) + hills + S.peak * m * rise * (0.1 + 1.5 * c ** 1.3);
    for (const o of holes) { const e = Math.hypot(x - o.x, z - o.z); if (e < o.r * 3) h = lerp(o.y, h, smoothstep(o.r, o.r * 3, e)); }
    return lerp(foot, h, smoothstep(R * 1.04, R * 1.3, d));
  };
  const K = 1.4, rad = j => r0 + (r1 - r0) * (j / N) ** K;
  const H = new Float32Array((N + 1) * A), X = new Float32Array((N + 1) * A), Z = new Float32Array((N + 1) * A);
  for (let j = 0; j <= N; j++) for (let i = 0; i < A; i++) {
    const d = rad(j), a = i / A * Math.PI * 2, k = j * A + i;
    X[k] = Math.sin(a) * d; Z[k] = Math.cos(a) * d; H[k] = shape(X[k], Z[k]);
  }
  const at = (x, z) => {
    const d = Math.hypot(x, z); if (d <= r0) return -1e4;
    const fj = Math.min(N - 1e-3, ((d - r0) / (r1 - r0)) ** (1 / K) * N), j = fj | 0, v = fj - j;
    let fa = Math.atan2(x, z) / (Math.PI * 2) * A; if (fa < 0) fa += A;
    const i = (fa | 0) % A, i2 = (i + 1) % A, w = fa - (fa | 0), k = j * A;
    return lerp(lerp(H[k + i], H[k + i2], w), lerp(H[k + A + i], H[k + A + i2], w), v);
  };
  /** Ground height anywhere, for the inner mesh and for scenery. */
  const ground = (x, z) => { const d = Math.hypot(x, z); return d <= R * 1.04 ? L.height(x, z) : d <= r0 ? shape(x, z) : at(x, z); };
  const out = { A, N, r0, r1, S, peak: S.peak, H, X, Z, at, ground };
  if (cache.size > 3) cache.delete(cache.keys().next().value);
  cache.set(key, out); return out;
}

export function buildRange(L, q, look) {
  const t = L.terrain, G = rangeOf(L, q), { A, N, H, X, Z, at, peak, S } = G;
  const P = new Float32Array(H.length * 3), Nn = new Float32Array(H.length * 3), B = new Float32Array(H.length * 4), I = [];
  const sun = look.dir, sl = Math.hypot(sun.x, sun.z) || 1, sx = sun.x / sl, sz = sun.z / sl, slope = sun.y / sl;
  const h = (i, j) => H[clamp(j, 0, N) * A + ((i + A) % A)];
  for (let j = 0; j <= N; j++) for (let i = 0; i < A; i++) {
    const k = j * A + i, x = X[k], y = H[k], z = Z[k];
    const a = (j * A + (i + 1) % A), b = (j * A + (i + A - 1) % A), c = Math.min(N, j + 1) * A + i, e = Math.max(0, j - 1) * A + i;
    const ux = X[a] - X[b], uy = H[a] - H[b], uz = Z[a] - Z[b], vx = X[c] - X[e], vy = H[c] - H[e], vz = Z[c] - Z[e];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * (ny < 0 ? -1 : 1);
    P[k * 3] = x; P[k * 3 + 1] = j ? y : y - 1.5; P[k * 3 + 2] = z; Nn[k * 3] = nx / l; Nn[k * 3 + 1] = ny / l; Nn[k * 3 + 2] = nz / l;
    // cavity: how far below its neighbours this point lies
    const cell = Math.hypot(ux, uz) * 0.5;
    const cav = ((h(i - 1, j) + h(i + 1, j) + h(i, j - 1) + h(i, j + 1)) / 4 - y) / cell;
    const wide = ((h(i - 5, j) + h(i + 5, j) + h(i, j - 4) + h(i, j + 4) + h(i - 4, j - 3) + h(i + 4, j + 3) + h(i - 4, j + 3) + h(i + 4, j - 3)) / 8 - y) / (cell * 5);
    let sh = 1;
    for (let s = cell * 1.5; s < peak * 3; s *= 1.35) { const o = at(x + sx * s, z + sz * s) - (y + s * slope + cell * 0.3); if (o > 0) { sh = Math.min(sh, 1 - o / (s * 0.12 + 2)); if (sh <= 0) { sh = 0; break; } } }
    B[k * 4] = clamp(1 - wide * 1.6 - cav * 1.2, 0.35, 1.25); B[k * 4 + 1] = sh; B[k * 4 + 2] = clamp(0.5 + wide * 2 + cav * 1.5, 0, 1); B[k * 4 + 3] = j / N;
    if (j < N) { const n2 = j * A + (i + 1) % A; I.push(k, k + A, n2, n2, k + A, n2 + A); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('aB', new THREE.BufferAttribute(B, 4)); g.setIndex(I);
  g.computeBoundingSphere();
  const albedo = nm => { const c = mat(nm).color, m = MATS[setOf(nm)]?.[1] || [1, 1, 1], tn = t.tint || [1, 1, 1]; return new THREE.Vector3(c.r * m[0] * tn[0], c.g * m[1] * tn[1], c.b * m[2] * tn[2]); };
  const rockSet = setOf(t.rock), green = !!t.grass, ground = albedo(t.ground).lerp(albedo(t.alt), 0.5), rock = albedo(t.rock);
  const leaf = S.leaf ? new THREE.Vector3(...S.leaf) : new THREE.Vector3(0.03, 0.055, 0.02);
  const U = { tC: { value: lib.tex[rockSet].c }, uMean: { value: new THREE.Vector3(...MATS[rockSet][1]) }, uRock: { value: rock }, uLow: { value: ground }, uLeaf: { value: leaf },
    uP: { value: new THREE.Vector4(S.snow, S.tree, S.wide / 450, green ? 1 : 0) }, uQ: { value: new THREE.Vector4(G.r0, L.r * 0.5, S.haze, 0) } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  const det = !!q.detail;
  surface(m, 'range' + det, sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aB; varying vec4 vB; varying vec3 vWP; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = aB; vWP = position; vWN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vB; varying vec3 vWP; varying vec3 vWN; uniform sampler2D tC; uniform vec3 uMean, uRock, uLow, uLeaf; uniform vec4 uP, uQ;`)
      .replace('#include <map_fragment>', `
vec3 gn = normalize(vWN); vec3 wp = vWP / uP.z;
vec3 bw = abs(gn); bw = bw * bw; bw = bw * bw; bw /= bw.x + bw.y + bw.z;
vec2 ux = wp.zy / 140.0, uz = wp.xy / 140.0, uy = wp.xz / 140.0;
vec3 tx = texture2D(tC, ux).rgb * bw.x + texture2D(tC, uy).rgb * bw.y + texture2D(tC, uz).rgb * bw.z;
vec3 rel = clamp(tx / uMean, 0.3, 2.2);
vec2 side = bw.x > bw.z ? wp.zy : wp.xy;
vec4 n1 = texture2D(tNoise, wp.xz / 900.0);
vec4 n2 = texture2D(tNoise, side / vec2(160.0, 260.0));
vec4 n3 = texture2D(tNoise, wp.xz / 110.0);
float lum = dot(rel, vec3(0.333));
// relief from the texture itself
float e = 0.004;
${det ? `float hx = dot(texture2D(tC, ux + vec2(e, 0.0)).rgb, vec3(0.333)) / dot(uMean, vec3(0.333)), hy = dot(texture2D(tC, ux + vec2(0.0, e)).rgb, vec3(0.333)) / dot(uMean, vec3(0.333));
float h0x = dot(texture2D(tC, ux).rgb, vec3(0.333)) / dot(uMean, vec3(0.333));
float h0z = dot(texture2D(tC, uz).rgb, vec3(0.333)) / dot(uMean, vec3(0.333));
float gx = dot(texture2D(tC, uz + vec2(e, 0.0)).rgb, vec3(0.333)) / dot(uMean, vec3(0.333)), gy = dot(texture2D(tC, uz + vec2(0.0, e)).rgb, vec3(0.333)) / dot(uMean, vec3(0.333));
vec3 bump = vec3(0.0, h0x - hy, h0x - hx) * bw.x + vec3(h0z - gx, h0z - gy, 0.0) * bw.z;
bump += vec3(n3.g - 0.5, 0.0, n3.b - 0.5) * 1.2 * bw.y;` : 'vec3 bump = vec3(n3.g - 0.5, n2.g - 0.5, n3.b - 0.5);'}
vec3 dn = normalize(gn + clamp(bump, -1.0, 1.0) * 0.9);
float strata = sin(wp.y * 0.09 + n1.r * 9.0 + n2.g * 2.0) * 0.5 + 0.5;
vec3 rc = uRock * mix(vec3(lum), rel, 0.5) * (0.88 + 0.2 * strata) * (0.75 + 0.5 * n1.g) * (0.8 + 0.4 * n2.g);
float steep = 1.0 - dn.y;
float foot = smoothstep(uQ.x + uQ.y, uQ.x, length(vWP.xz));
float low = smoothstep(0.5, 0.36, steep + (n2.g - 0.5) * 0.3 + (n3.g - 0.5) * 0.2 - (vB.z - 0.5) * 0.2);
vec3 lc = uLow * (0.75 + 0.5 * n1.r) * (0.8 + 0.4 * n3.g);
if (uP.w > 0.5) {
  low *= smoothstep(uP.y * 1.25, uP.y * 0.85, vWP.y + (n1.r - 0.5) * 160.0 + (n3.g - 0.5) * 60.0 + (vB.z - 0.5) * 60.0);
  float wood = smoothstep(0.36, 0.5, n1.g * 0.6 + n2.r * 0.4 + (vB.z - 0.5) * 0.3) * (1.0 - foot * 0.6);
  float crown = texture2D(tNoise, wp.xz / 45.0).g;
  lc = mix(lc * vec3(0.85, 0.9, 0.8), uLeaf * (0.45 + 1.1 * crown) * (0.7 + 0.6 * n3.g), wood);
} else { lc *= 0.7 + 0.3 * lum; low *= 0.8; }
low = max(low, foot * smoothstep(0.45, 0.25, 1.0 - gn.y));
vec3 tc = mix(rc, lc, low);
float sh_ = vWP.y - uP.x + (n1.r - 0.5) * 200.0 + (n2.g - 0.5) * 120.0 + (vB.z - 0.5) * 90.0;
float snow = smoothstep(-20.0, 40.0, sh_) * smoothstep(0.62, 0.48, steep - clamp(sh_ / 400.0, 0.0, 0.25) - (vB.z - 0.5) * 0.35 + (n3.g - 0.5) * 0.3 + (lum - 1.0) * 0.15);
tc = mix(tc, vec3(0.78, 0.82, 0.9), snow);
diffuseColor.rgb = tc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, 0.6, snow);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(mix(dn, gn, snow * 0.6 + low * 0.3)), 0.0)).xyz);')
      .replace('#include <aomap_fragment>', `{ float ao = vB.x; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; reflectedLight.directDiffuse *= vB.y * mix(1.0, ao, 0.6); reflectedLight.directSpecular *= vB.y; }`)
      .replace('#include <fog_fragment>', `{ vec4 fg = atmosFog(vFogW, cameraPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb, fg.a * mix(uQ.z, 1.0, foot)); }`);
  });
  const mesh = new THREE.Mesh(g, m); mesh.userData.own = true; mesh.matrixAutoUpdate = false;
  return mesh;
}
