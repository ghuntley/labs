// Surfaces and shapes for the worlds of Three Body: their own masonry and alloy, layered land that answers the sky,
// and a small mesh builder for eroded rock and carved architecture.
import * as THREE from '../gfx/three.js';
import { loadTex, loadPack, texOpts } from '../gfx/assets.js';
import { patch, shared, SURF } from '../gfx/mats.js';
import { RELIEF, tier } from '../gfx/relief.js';
import { obb } from '../gfx/edges.js';
import { loadSkyMaps } from '../gfx/sky.js';
import { rng, clamp, smooth, damp } from '../util.js';

const PI = Math.PI;
export const TX = {};

// ---------------------------------------------------------------- loading
// name: [stand-in surface in the shared library, metres per tile, relief depth, roughness scale, metalness, macro]
const SKIN = {
  ashlar: ['block', 6, 0.07, 1, 0, 0.22],
  slabs: ['paving', 4, 0.03, 1.5, 0, 0.18],
  checker: ['marble', 4, 0.006, 1, 0, 0.05],
  frieze: ['brick', 4, 0.05, 1, 0, 0.12],
  glyphs: ['precast', 3, 0.03, 1, 0, 0.15],
  alloy: ['steel', 4, 0.03, 1, 0.55, 0.08],
  deck: ['floor', 5, 0.012, 1, 0.35, 0.1],
  machined: ['plate', 1.5, 0.002, 1, 0.6, 0.06],
  wheel: ['hangar', 8, 0.03, 1, 0, 0.05],
};
// Kit material name for one of our surfaces. Geometry is laid in the stand-in, so it is bevelled and carved like any other.
export const M = Object.fromEntries(Object.entries(SKIN).map(([n, s]) => [n, s[0]]));
const LAND = ['crust', 'dune', 'strata', 'scree'];
const CLOTH = new Set(['banners', 'ensigns']);
const DATA = new Set(['ranks', 'host', 'macro', 'moon', 'skyfx', 'smoke', 'flame']);

function fetchTex(f) {
  if (TX[f]) return null;
  const data = DATA.has(f) || f.endsWith('_n') || f.endsWith('_h');
  return loadTex(`trisolaris/${f}.webp`, { srgb: !data, max: data && !texOpts.detail ? 256 : CLOTH.has(f.replace('_n', '')) && texOpts.max > 256 ? 1536 : texOpts.max, repeat: f !== 'moon' && f !== 'smoke' }).then(t => { TX[f] = t; });
}
const filesOf = n => n === 'land' ? [...LAND.flatMap(l => [l, l + '_n']), 'macro'] : SKIN[n] ? [n, n + '_n', n + '_h'] : CLOTH.has(n) ? [n, n + '_n'] : [n];

// Prepare a set to use our surfaces. `names` lists what it needs.
export function skins(S, names, o = {}) {
  if (S.dry) return;
  const jobs = names.flatMap(filesOf).map(fetchTex).filter(Boolean);
  if (!S.inside) { jobs.push(loadSkyMaps(true)); S.air = true; }
  const finish = S.finish.bind(S);
  if (names.includes('land') && S.R?.q.look !== 0) jobs.push(loadBoulders());
  const ready = Promise.all(jobs);
  S.finish = async (...a) => { await ready; return finish(...a); };
  const swap = k => {
    const build = k.build.bind(k);
    k.build = (group, opt) => {
      const from = group ? group.children.length : 0, g = build(group, opt);
      for (const n of names) {
        const s = SKIN[n]; if (!s) continue;
        const scale = SURF[s[0]][0] / (s[1] * (o[n]?.scale || 1));
        for (const m of g.children.slice(from)) {
          if (m.name !== s[0] && m.name !== s[0] + ':g') continue;
          const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.array.length; i++) uv.array[i] *= scale;
          m.material = skinMat(n, m.name.endsWith(':g'), o[n]);
        }
      }
      return g;
    };
  };
  swap(S.k);
  const layer = S.layer.bind(S);
  S.layer = (n, f, opt) => { const fresh = !S.layers[n]; layer(n, f, opt); if (fresh) swap(S.layers[n].k); };
}
// Converts explicit texture coordinates for one of our surfaces into the stand-in's.
export const uvk = n => SKIN[n][1] / SURF[SKIN[n][0]][0];

function skinMat(n, ground, o = {}) {
  const [base, tile0, depth0, rough, metal, macro] = SKIN[n], glowC = o.glow, tile = tile0 * (o.scale || 1), depth = depth0 * (o.depth ?? 1);
  return shared(`tri:${n}:${ground}:${JSON.stringify(o)}`, () => {
    const m = new THREE.MeshStandardMaterial({ map: TX[n], normalMap: TX[n + '_n'], metalness: o.metal ?? metal, roughness: 0.8, vertexColors: true });
    m.normalScale.set(1, -1);
    const kind = RELIEF[base][1], frag = [];
    const u = { uRel: { value: new THREE.Vector4(depth, tile, 1, 1) }, uAge: { value: new THREE.Vector4(kind, 0.6, 1, 0) }, uPomK: { value: Math.min(3, Math.max(1, depth / 0.04)) }, tRelief: { value: TX[n + '_h'] } };
    if (glowC) {
      u.uSeam = { value: new THREE.Color(glowC).multiplyScalar(o.gain ?? 1.5) }; u.tSeam = { value: TX[n + '_h'] };
      frag.push(['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uSeam * texture2D(tSeam, vMapUv).b * (0.75 + 0.25 * sin(uTime * 0.8 + vW.y * 0.7 + vW.x * 0.3));']);
    }
    patch(m, ground ? 'ground' : 'surf', { rough: o.rough ?? rough, macro, laid: true, wet: o.wet ?? 0.6, surf: base, key: 'tri' + (glowC ? 'g' : ''), u, frag, fpars: glowC ? 'uniform vec3 uSeam; uniform sampler2D tSeam;\n' : '' });
    return m;
  });
}

// ---------------------------------------------------------------- noise
const PERM = new Uint8Array(512), VAL = new Float32Array(256);
{ const R = rng(1337); for (let i = 0; i < 256; i++) { PERM[i] = i; VAL[i] = R(); } for (let i = 255; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [PERM[i], PERM[j]] = [PERM[j], PERM[i]]; } for (let i = 0; i < 256; i++) PERM[i + 256] = PERM[i]; }
export function vn(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), I = i & 255, J = j & 255;
  const p = PERM[I], q = PERM[I + 1], n0 = VAL[PERM[p + J]], n1 = VAL[PERM[q + J]], n2 = VAL[PERM[p + J + 1]], n3 = VAL[PERM[q + J + 1]];
  return n0 + (n1 - n0) * a + (n2 - n0) * b + (n0 - n1 - n2 + n3) * a * b;
}
export function vn3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w), I = i & 255, J = j & 255, K = k & 255;
  const p = PERM[I] + J, q = PERM[I + 1] + J, p0 = PERM[p] + K, p1 = PERM[p + 1] + K, q0 = PERM[q] + K, q1 = PERM[q + 1] + K;
  const l = (s, t, f) => s + (t - s) * f;
  return l(l(l(VAL[PERM[p0]], VAL[PERM[q0]], a), l(VAL[PERM[p1]], VAL[PERM[q1]], a), b), l(l(VAL[PERM[p0 + 1]], VAL[PERM[q0 + 1]], a), l(VAL[PERM[p1 + 1]], VAL[PERM[q1 + 1]], a), b), c);
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * vn(x, y); t += a; const nx = x * 1.6 - y * 1.2 + 17.3; y = x * 1.2 + y * 1.6 + 9.1; x = nx; a *= 0.5; } return s / t; }
export function fbm3(x, y, z, o = 3) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * vn3(x, y, z); t += a; x = x * 2.03 + 11.1; y = y * 2.03 + 5.7; z = z * 2.03 + 3.3; a *= 0.5; } return s / t; }
// Ridged noise: sharp crests, 0..1.
export function ridge(x, y, o = 5) {
  let s = 0, a = 0.5, w = 1, t = 0;
  for (let i = 0; i < o; i++) { let n = 1 - Math.abs(vn(x, y) * 2 - 1); n *= n; s += n * a * w; t += a; w = clamp(n * 1.6, 0.2, 1); const nx = x * 1.6 - y * 1.2 + 31.7; y = x * 1.2 + y * 1.6 + 4.3; x = nx; a *= 0.5; }
  return s / t;
}
// Steps a height into cliffs and benches.
export function terrace(h, step, sharp = 0.6) { const f = h / step, i = Math.floor(f), t = f - i; return (i + t + (smooth(0.5 - (1 - sharp) * 0.5, 0.5 + (1 - sharp) * 0.5, t) - t) * 0.85) * step; }

// ---------------------------------------------------------------- mesh builder
const _c = new THREE.Color(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const colOf = c => (c?.isColor ? c : _c.set(c ?? 0xffffff));

// Collects triangles. With `k` they go into the set's merged geometry; otherwise `geometry()` returns them.
export class Geo {
  constructor(k = null, mat = 'matte', tile = 0) { this.k = k; this.mat = mat; this.tile = tile || (SURF[mat]?.[0] ?? 2); this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.M = null; this.col = new THREE.Color(1, 1, 1); }
  get count() { return this.p.length / 3; }
  color(c, f = 1) { this.col.copy(colOf(c)).multiplyScalar(f); return this; }
  at(x, y, z, ry = 0, fn, s = 1, rx = 0, rz = 0) {
    const prev = this.M, pn = this.N;
    _m4.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? _s.set(...s) : _s.setScalar(s));
    this.M = prev ? prev.clone().multiply(_m4) : _m4.clone(); this.N = new THREE.Matrix3().getNormalMatrix(this.M);
    fn(this); this.M = prev; this.N = pn; return this;
  }
  v(x, y, z, nx, ny, nz, u, v, sh = 1, c = this.col) {
    if (this.M) {
      const e = this.M.elements, n = this.N.elements;
      this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const ax = n[0] * nx + n[3] * ny + n[6] * nz, ay = n[1] * nx + n[4] * ny + n[7] * nz, az = n[2] * nx + n[5] * ny + n[8] * nz, l = Math.hypot(ax, ay, az) || 1;
      this.n.push(ax / l, ay / l, az / l);
    } else { this.p.push(x, y, z); this.n.push(nx, ny, nz); }
    this.u.push(u, v); this.c.push(c.r * sh, c.g * sh, c.b * sh);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  // Flat quad, counter-clockwise from the front. uv defaults to metres.
  quad(a, b, c, d, uv, sh) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]; let vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) { vx = c[0] - b[0]; vy = c[1] - b[1]; vz = c[2] - b[2]; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; l = Math.hypot(nx, ny, nz) || 1; }
    nx /= l; ny /= l; nz /= l;
    if (!uv) {
      const t = this.tile, w = Math.hypot(ux, uy, uz) / t, h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / t, o = (a[0] * 0.37 + a[2] * 0.11 + a[1] * 0.23) % 1;
      const w2 = Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]) / t, m = (w - w2) / 2;
      uv = [o, 0, o + w, 0, o + m + w2, -h, o + m, -h];
    }
    const P = [a, b, c, d], i = this.count;
    for (let j = 0; j < 4; j++) this.v(P[j][0], P[j][1], P[j][2], nx, ny, nz, uv[j * 2], uv[j * 2 + 1], sh ? (typeof sh === 'number' ? sh : sh[j]) : 1);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  // Box on its base centre, optionally tapered (tx, tz inset) and chamfered.
  box(x, y, z, w, h, d, { tx = 0, tz = tx, skip = 'b', sh = 1, ch = 0, ox = 0, oz = 0 } = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    const a0 = x0 + tx + ox, a1 = x1 - tx + ox, b0 = z0 + tz + oz, b1 = z1 - tz + oz, t = this.tile;
    const S4 = typeof sh === 'number' ? [sh, sh, sh, sh] : sh;
    if (ch > 0) { // chamfered upright edges
      const ring = (X0, X1, Z0, Z1, Y) => [[X0 + ch, Y, Z1], [X1 - ch, Y, Z1], [X1, Y, Z1 - ch], [X1, Y, Z0 + ch], [X1 - ch, Y, Z0], [X0 + ch, Y, Z0], [X0, Y, Z0 + ch], [X0, Y, Z1 - ch]];
      const A = ring(x0, x1, z0, z1, y), B = ring(a0, a1, b0, b1, y1);
      let s = (x * 0.13 + z * 0.29) % 1;
      for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, L = Math.hypot(A[j][0] - A[i][0], A[j][2] - A[i][2]) / t; this.quad(A[i], A[j], B[j], B[i], [s, -y / t, s + L, -y / t, s + L, -y1 / t, s, -y1 / t], S4); s += L; }
      const cap = (R, up) => { const i0 = this.count; for (const p of R) this.v(p[0], p[1], p[2], 0, up, 0, p[0] / t, p[2] / t, up > 0 ? S4[2] : S4[0] * 0.6); for (let i = 1; i < 7; i++) up > 0 ? this.tri(i0, i0 + i, i0 + i + 1) : this.tri(i0, i0 + i + 1, i0 + i); };
      if (!skip.includes('t')) cap(B, 1); if (!skip.includes('b')) cap(A, -1);
      return this;
    }
    const o = (x * 0.13 + z * 0.29) % 1, uv = L => [o, -y / t, o + L / t, -y / t, o + L / t, -y1 / t, o, -y1 / t];
    if (!skip.includes('f')) this.quad([x0, y, z1], [x1, y, z1], [a1, y1, b1], [a0, y1, b1], uv(w), S4);
    if (!skip.includes('k')) this.quad([x1, y, z0], [x0, y, z0], [a0, y1, b0], [a1, y1, b0], uv(w), S4);
    if (!skip.includes('r')) this.quad([x1, y, z1], [x1, y, z0], [a1, y1, b0], [a1, y1, b1], uv(d), S4);
    if (!skip.includes('l')) this.quad([x0, y, z0], [x0, y, z1], [a0, y1, b1], [a0, y1, b0], uv(d), S4);
    if (!skip.includes('t')) this.quad([a0, y1, b1], [a1, y1, b1], [a1, y1, b0], [a0, y1, b0], [a0 / t, b1 / t, a1 / t, b1 / t, a1 / t, b0 / t, a0 / t, b0 / t], S4[2]);
    if (!skip.includes('b')) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [x0 / t, z0 / t, x1 / t, z0 / t, x1 / t, z1 / t, x0 / t, z1 / t], S4[0] * 0.6);
    return this;
  }
  // Surface over a grid. f(u, v, out) fills out = [x, y, z, shade?, tu?, tv?]. Faces toward cross(du, dv).
  grid(nu, nv, f, { wrap = false, flat = false, flip = false, su = 1, sv = 1 } = {}) {
    const W = nu + 1, P = new Float32Array(W * (nv + 1) * 6), o = [0, 0, 0, 1, 0, 0];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { o[3] = 1; o[4] = i / nu * su; o[5] = -j / nv * sv; o[6] = null; f(i / nu, j / nv, o, i, j); P.set(o.slice(0, 6), (j * W + i) * 6); if (o[6]) (this._cc ||= [])[(j * W + i)] = o[6].clone(); }
    const C = this._cc; this._cc = null;
    const g = (i, j) => (j * W + i) * 6;
    const nrm = (a, b, c) => { const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
    if (flat) {
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const q = [g(i, j), g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)]; if (flip) q.reverse();
        let [nx, ny, nz] = nrm(q[0], q[1], q[2]); const n2 = nrm(q[0], q[2], q[3]); nx += n2[0]; ny += n2[1]; nz += n2[2]; const l = Math.hypot(nx, ny, nz) || 1;
        const b = this.count; for (const a of q) this.v(P[a], P[a + 1], P[a + 2], nx / l, ny / l, nz / l, P[a + 4], P[a + 5], P[a + 3], C?.[a / 6] || this.col);
        this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      return this;
    }
    const N = new Float32Array(W * (nv + 1) * 3);
    const acc = (a, b, c) => { const n = nrm(a * 6, b * 6, c * 6); for (const q of [a, b, c]) { N[q * 3] += n[0]; N[q * 3 + 1] += n[1]; N[q * 3 + 2] += n[2]; } };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; acc(a, a + 1, a + W + 1); acc(a, a + W + 1, a + W); }
    if (wrap) for (let j = 0; j <= nv; j++) { const a = j * W * 3, b = a + nu * 3; for (let c = 0; c < 3; c++) N[a + c] = N[b + c] = N[a + c] + N[b + c]; }
    const base = this.count, sg = flip ? -1 : 1;
    for (let q = 0; q < W * (nv + 1); q++) { const l = (Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]) || 1) * sg, a = q * 6; this.v(P[a], P[a + 1], P[a + 2], N[q * 3] / l, N[q * 3 + 1] / l, N[q * 3 + 2] / l, P[a + 4], P[a + 5], P[a + 3], C?.[q] || this.col); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * W + i; if (flip) this.i.push(a, a + W + 1, a + 1, a, a + W, a + W + 1); else this.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
    return this;
  }
  // Turned profile [[r, y, shade?], ...] about the y axis. `mod(a, r, y)` may reshape the radius.
  lathe(prof, n = 16, { x = 0, y = 0, z = 0, flat = false, a0 = 0, a1 = PI * 2, mod, hard = true } = {}) {
    const rMax = Math.max(...prof.map(p => p[0])), su = Math.max(1, Math.round(rMax * (a1 - a0) / this.tile));
    let len = [0]; for (let i = 1; i < prof.length; i++) len.push(len[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const run = (i0, i1) => this.grid(n, i1 - i0, (u, v, o, i, j) => {
      const [r0, h, sh = 1] = prof[i0 + j], a = a0 + (a1 - a0) * u, r = mod ? mod(a, r0, h) : r0;
      o[0] = x + Math.sin(a) * r; o[1] = y + h; o[2] = z + Math.cos(a) * r; o[3] = sh; o[4] = u * su; o[5] = -len[i0 + j] / this.tile;
    }, { wrap: a1 - a0 > 6.28, flat });
    if (!hard) return run(0, prof.length - 1);
    // split where the profile turns sharply
    let s = 0;
    for (let i = 1; i < prof.length; i++) {
      let cut = i === prof.length - 1;
      if (!cut) { const A = prof[i - 1], B = prof[i], C = prof[i + 1], d1 = Math.atan2(B[1] - A[1], B[0] - A[0]), d2 = Math.atan2(C[1] - B[1], C[0] - B[0]); let d = Math.abs(d1 - d2); if (d > PI) d = 2 * PI - d; cut = d > 0.7; }
      if (cut) { run(s, i); s = i; }
    }
    return this;
  }
  // Tube along a path of [x,y,z]. r: number or f(t).
  tube(path, r, n = 8, { cap = false, flat = false, sq = 1, sh } = {}) {
    const L = path.length, R = typeof r === 'function' ? r : () => r, fr = [];
    let up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), dist = [0];
    for (let i = 0; i < L; i++) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(L - 1, i + 1)]; t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i === 0) { if (Math.abs(t.y) > 0.9) up.set(1, 0, 0); u.crossVectors(t, up).normalize(); } else { u.addScaledVector(t, -u.dot(t)).normalize(); dist.push(dist[i - 1] + Math.hypot(path[i][0] - a[0], path[i][1] - a[1], path[i][2] - a[2])); }
      w.crossVectors(t, u); fr.push([u.x, u.y, u.z, w.x, w.y, w.z]);
    }
    const r0 = R(0), su = Math.max(0.25, r0 * 6.28 / this.tile);
    this.grid(n, L - 1, (s, v, o, i, j) => {
      const a = s * PI * 2 + (n === 4 ? PI / 4 : 0), c = Math.cos(a), d = Math.sin(a) * sq, rr = R(j / (L - 1)), F = fr[j], p = path[j];
      o[0] = p[0] + (F[0] * c + F[3] * d) * rr; o[1] = p[1] + (F[1] * c + F[4] * d) * rr; o[2] = p[2] + (F[2] * c + F[5] * d) * rr;
      o[3] = sh ? sh(j / (L - 1)) : 1; o[4] = s * su; o[5] = -dist[j] / this.tile;
    }, { wrap: true, flat });
    if (cap) for (const [j, sg] of [[0, -1], [L - 1, 1]]) {
      const F = fr[j], p = path[j], rr = R(j / (L - 1)), nx = (F[1] * F[5] - F[2] * F[4]) * sg, ny = (F[2] * F[3] - F[0] * F[5]) * sg, nz = (F[0] * F[4] - F[1] * F[3]) * sg;
      const c0 = this.v(p[0], p[1], p[2], nx, ny, nz, 0, 0);
      for (let i = 0; i <= n; i++) { const a = i / n * PI * 2 + (n === 4 ? PI / 4 : 0), c = Math.cos(a), d = Math.sin(a) * sq; this.v(p[0] + (F[0] * c + F[3] * d) * rr, p[1] + (F[1] * c + F[4] * d) * rr, p[2] + (F[2] * c + F[5] * d) * rr, nx, ny, nz, c * 0.2, d * 0.2); }
      for (let i = 0; i < n; i++) sg > 0 ? this.tri(c0, c0 + 1 + i, c0 + 2 + i) : this.tri(c0, c0 + 2 + i, c0 + 1 + i);
    }
    return this;
  }
  beam(a, b, r, n = 6, o) { return this.tube([a, b], r, n, o); }
  // Extrude an outline in the xy plane (counter-clockwise) from z0 to z1.
  prism(pts, z0, z1, { sh = 1, back = false, side = 1 } = {}) {
    let A = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1]; }
    if (A < 0) pts = pts.slice().reverse();
    const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []), t = this.tile;
    let b = this.count; for (const p of pts) this.v(p[0], p[1], z1, 0, 0, 1, p[0] / t, -p[1] / t, sh);
    for (const [i, j, k] of tris) this.tri(b + i, b + j, b + k);
    if (back) { b = this.count; for (const p of pts) this.v(p[0], p[1], z0, 0, 0, -1, -p[0] / t, -p[1] / t, sh); for (const [i, j, k] of tris) this.tri(b + i, b + k, b + j); }
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; this.quad([p[0], p[1], z1], [p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], null, side * sh); }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  // Hand everything to the kit.
  flush(round = 0) {
    const k = this.k; if (!k || k.dry || !this.i.length) return this;
    const b = k.begin(this.mat, this.p[0], this.p[2], 0xffffff), base = b.k;
    if (round) b.pad();
    for (let i = 0; i < this.p.length; i++) { b.p.push(this.p[i]); b.n.push(this.n[i]); b.c.push(this.c[i]); }
    for (let i = 0; i < this.u.length; i++) b.u.push(this.u[i]);
    for (let i = 0; i < this.i.length; i++) b.i.push(base + this.i[i]);
    if (round) for (let i = 0; i < this.count; i++) { b.e.push(4096, 4096, 4096, 4096); b.f.push(round * 0.25, round); }
    b.k += this.count; this.p = []; this.n = []; this.u = []; this.c = []; this.i = [];
    return this;
  }
}
// One builder per material for a set, flushed together.
export function geos(S) {
  const all = {}, get = m => all[m] ||= new Geo(S.k, m);
  get.done = () => { for (const m in all) all[m].flush(); };
  return get;
}
// Tell the light bake and the dressing that something stands here.
export function occupy(S, x, y, z, w, h, d, ry = 0, mat = 'block') {
  if (S.dry) return; _m4.makeRotationY(ry).setPosition(x, y, z);
  S.k.slabs.push(obb(_m4.elements, 0, h / 2, 0, w / 2, h / 2, d / 2, { mat }));
}
export const shade = (c, f) => new THREE.Color(c).multiplyScalar(f);

// ---------------------------------------------------------------- land
// Palettes: crust, dune, three bands of strata, dust on ledges.
export const PAL = {
  waste: { a: 0x6e6258, b: 0x8a7864, s: [0x45444a, 0x84563e, 0xa08e74, 0x5c5650], dust: 0x8a7c6c },
  zhao: { a: 0x7a6a58, b: 0x96826a, s: [0x544e4c, 0x8a6648, 0xa89478, 0x665a50], dust: 0x9a8a72 },
  frost: { a: 0x98a4b4, b: 0xc0c8d4, s: [0x3e4654, 0x5a6474, 0x8894a4, 0x4a5260], dust: 0xc8d0dc },
  burnt: { a: 0x3a3230, b: 0x4a3c34, s: [0x262222, 0x4a342a, 0x5a4a42, 0x302a28], dust: 0x54483f },
  moon: { a: 0x5e6068, b: 0x7a7a80, s: [0x363a44, 0x5e5864, 0x8a8890, 0x4a4c5e], dust: 0x7e7e86 },
  qin: { a: 0x76624a, b: 0x8e7656, s: [0x4c4846, 0x7c5a44, 0x9a866c, 0x5e544c], dust: 0x948068 },
};
const C3 = c => new THREE.Color(c);

// Shared state of the land in one set: frost, heat, lava.
export function climate(S, o = {}) {
  if (S.cli) return S.cli;
  const cli = S.cli = { u: { value: new THREE.Vector4(o.frost || 0, o.heat || 0, o.lava || 0, o.wet || 0) }, base: o };
  if (!S.dry && o.live !== false) S.tick((dt, t, cam, fx, g) => {
    const sky = g?.sky || S.L.sky, v = cli.u.value, k = t < 0.05 || dt === 0 ? 1e3 : 0.8;
    const frost = Math.max(o.frost || 0, o.react ? (sky === 'smallsun' ? 0.5 : sky === 'night' ? 0.35 : 0) : 0);
    const heat = Math.max(o.heat || 0, o.react ? (sky === 'giant' ? 1 : sky === 'inferno' || sky === 'trisolar' ? 1.5 : 0) : 0);
    const lava = Math.max(o.lava || 0, o.burn ? (sky === 'inferno' ? 1 : sky === 'ash' ? 0.35 : 0) : 0);
    v.x = damp(v.x, frost, k, dt || 1); v.y = damp(v.y, heat, k, dt || 1); v.z = damp(v.z, lava, k * 1.5, dt || 1);
  });
  return cli;
}

// Land and rock. Vertex colour tints; uv.x is how much loose sand lies here, uv.y how much bare rock.
export function landMat(S, pal, { scale = 1, band = 6, tilt = [0.05, 0.02], far = 1, lavaR = [30, 90], rock = false, key = '' } = {}) {
  const cli = climate(S), T = tier(), hi = T.steps >= 10, lo = T.steps === 0;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, normalMap: TX.strata_n });
  const u = {
    tA: { value: TX.crust }, tAn: { value: TX.crust_n }, tB: { value: TX.dune }, tBn: { value: TX.dune_n }, tR: { value: rock ? TX.scree : TX.strata }, tRn: { value: rock ? TX.scree_n : TX.strata_n }, tMac: { value: TX.macro },
    uCA: { value: C3(pal.a) }, uCB: { value: C3(pal.b) }, uS0: { value: C3(pal.s[0]) }, uS1: { value: C3(pal.s[1]) }, uS2: { value: C3(pal.s[2]) }, uS3: { value: C3(pal.s[3]) }, uDust: { value: C3(pal.dust) },
    uL: { value: new THREE.Vector4(scale, band, tilt[0], tilt[1]) }, uCli: cli.u, uLava: { value: new THREE.Vector3(lavaR[0], lavaR[1], far) },
  };
  const fpars = `uniform sampler2D tA, tAn, tB, tBn, tR, tRn, tMac; uniform vec3 uCA, uCB, uS0, uS1, uS2, uS3, uDust, uLava; uniform vec4 uL, uCli; varying vec2 vMix;
vec3 strataAt(float h){ float i = floor(h), f = fract(h); float a = h21(vec2(i, 3.1)), b = h21(vec2(i + 1.0, 3.1));
  #define PICK(q) (q < .3 ? uS0 : q < .55 ? uS1 : q < .78 ? uS2 : uS3)
  return mix(PICK(a), PICK(b), smoothstep(.75, 1.0, f)); }
`;
  const frag = [
    ['#include <map_fragment>', `
      vec3 gN = normalize(vWN); float gD = length(vW - cameraPosition);
      vec3 P = vW / uL.x;
      vec3 mac = texture2D(tMac, vW.xz * 0.0021 / uLava.z + 0.3).rgb, mac2 = texture2D(tMac, vW.xz * 0.017).rgb;
      float nearK = 1.0 - smoothstep(60.0, 260.0, gD);
      // bare rock where the ground steepens
      float steep = max(vMix.y, smoothstep(0.86, 0.66, gN.y + (mac2.r - 0.5) * 0.25));
      vec3 alb = vec3(0.0); vec3 wn = gN; float hgt = 0.5, rgh = 0.9;
      if (steep < 0.99) {
        vec2 ua = P.xz * 0.4, ub = mat2(0.8, 0.6, -0.6, 0.8) * P.xz * 0.16;
        ${lo ? 'vec3 na = vec3(.5, .5, .5), nb = na;' : 'vec3 na = texture2D(tAn, ua).rgb, nb = texture2D(tBn, ub).rgb;'}
        float sand = clamp(vMix.x + (mac.r - 0.5) * 1.6 + (mac2.r - 0.5) * 0.9, 0.0, 1.0);
        sand = smoothstep(0.35, 0.6, sand + (0.5 - na.b) * 0.5);
        vec3 ca = texture2D(tA, ua).rgb * uCA, cb = texture2D(tB, ub).rgb * uCB;
        ${hi ? 'vec3 wide = texture2D(tA, mat2(0.6, -0.8, 0.8, 0.6) * P.xz * 0.031).rgb; ca *= mix(vec3(1.0), wide * 3.0, 0.35 + 0.5 * (1.0 - nearK)); cb *= mix(vec3(1.0), texture2D(tB, P.zx * 0.017).rgb * 2.8, 0.5);' : ''}
        alb = mix(ca, cb, sand) * 2.6;
        hgt = mix(na.b, nb.b, sand);
        vec2 dn = mix(na.xy * 2.0 - 1.0, (nb.xy * 2.0 - 1.0) * mat2(0.8, 0.6, -0.6, 0.8), sand);
        ${lo || rock ? '' : `// drifts of gravel and exposed bedrock break up the floor
        float gv = smoothstep(0.6, 0.75, mac2.g * 0.6 + texture2D(tMac, vW.xz * 0.006 + 0.7).r * 0.5) * (1.0 - smoothstep(0.7, 0.95, vMix.x));
        if (gv > 0.01) { vec2 ug = mat2(0.28, 0.96, -0.96, 0.28) * P.xz * 0.45; vec3 ng = texture2D(tRn, ug).rgb, cg = texture2D(tR, ug).rgb;
          float gk = smoothstep(0.3, 0.6, gv + (ng.b - 0.5) * 0.8);
          alb = mix(alb, cg * mix(uCA, uS3, 0.5) * 2.5, gk * 0.8); hgt = mix(hgt, ng.b, gk * 0.6); dn = mix(dn, (ng.xy * 2.0 - 1.0) * mat2(0.28, 0.96, -0.96, 0.28) * 0.7, gk); }`}
        wn = normalize(gN + vec3(dn.x, 0.0, -dn.y) * mix(1.0, 0.35, sand) * (0.35 + 0.65 * nearK));
        rgh = mix(0.82, 0.95, sand);
      }
      if (steep > 0.01) {
        vec3 bw = pow(abs(gN), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
        float sc = ${rock ? '0.28' : '0.09'};
        vec2 ux = vec2(P.z, -P.y) * sc, uz = vec2(P.x, -P.y) * sc, uy = P.xz * sc;
        ${lo ? 'vec3 cr = texture2D(tR, bw.x > bw.z ? ux : uz).rgb; vec3 rn = vec3(0.0); float rh = .6;' : `
        vec3 cr = texture2D(tR, ux).rgb * bw.x + texture2D(tR, uz).rgb * bw.z + texture2D(tR, uy).rgb * bw.y;
        vec3 n1 = texture2D(tRn, ux).rgb, n2 = texture2D(tRn, uz).rgb, n3 = texture2D(tRn, uy).rgb;
        float rh = n1.b * bw.x + n2.b * bw.z + n3.b * bw.y;
        vec3 rn = vec3(0.0, n1.y * 2.0 - 1.0, n1.x * 2.0 - 1.0) * bw.x + vec3(n2.x * 2.0 - 1.0, n2.y * 2.0 - 1.0, 0.0) * bw.z + vec3(n3.x * 2.0 - 1.0, 0.0, 1.0 - n3.y * 2.0) * bw.y;
        ${hi ? `vec2 uf = (bw.x > bw.z ? ux : uz) * 0.13; float fk = smoothstep(80.0, 500.0, gD);
        if (fk > 0.0) { cr = mix(cr, cr * texture2D(tR, uf).rgb * 2.9, fk * 0.8); vec3 nf = texture2D(tRn, uf).rgb; rn += (bw.x > bw.z ? vec3(0.0, nf.y * 2.0 - 1.0, nf.x * 2.0 - 1.0) : vec3(nf.x * 2.0 - 1.0, nf.y * 2.0 - 1.0, 0.0)) * fk; rh = mix(rh, nf.b, fk * 0.6); }` : ''}`}
        float hb = (vW.y + vW.x * uL.z + vW.z * uL.w) / uL.y + (mac.r - 0.5) * 3.0 + (rh - 0.5) * 0.35;
        vec3 st = mix(strataAt(hb), strataAt(hb * 3.7 + 11.0), 0.3);
        vec3 rc = cr * 2.9 * st * (0.55 + 0.6 * rh);
        ${hi && !rock ? `// close grain and dark streaks washed down the face
        float ck = 1.0 - smoothstep(15.0, 60.0, gD);
        if (ck > 0.0) { vec2 uc = (bw.x > bw.z ? ux : uz) * 4.3; vec3 nc = texture2D(tRn, uc).rgb; rn += (bw.x > bw.z ? vec3(0.0, nc.y * 2.0 - 1.0, nc.x * 2.0 - 1.0) : vec3(nc.x * 2.0 - 1.0, nc.y * 2.0 - 1.0, 0.0)) * ck * 0.8; rc *= mix(1.0, 0.7 + 0.6 * nc.b, ck); }
        rc *= 1.0 - 0.3 * smoothstep(0.55, 0.8, texture2D(tMac, vec2((P.x + P.z) * 0.05, P.y * 0.006)).r);` : ''}
        float ledge = smoothstep(0.55, 0.9, gN.y + (rh - 0.5) * 0.5);
        rc = mix(rc, cr * 2.9 * uDust, ledge * 0.7);
        alb = mix(alb, rc, steep); wn = normalize(mix(wn, normalize(gN + rn * 1.2), steep)); hgt = mix(hgt, rh, steep); rgh = mix(rgh, 0.85, steep);
      }
      // broad shifts of tone and hue
      alb *= 0.78 + 0.44 * mac.r; alb = mix(alb, alb * vec3(1.08, 0.98, 0.9), smoothstep(0.4, 0.7, mac.g) * 0.6);
      // frost settles in hollows and on ledges; heat darkens and wets the ground
      float up = smoothstep(0.5, 0.9, gN.y);
      float frost = clamp(uCli.x * 1.6 - 0.3 + (mac2.r - 0.5) * 1.2 + (0.5 - hgt) * 0.8, 0.0, 1.0) * up;
      alb = mix(alb, vec3(0.62, 0.68, 0.76) * (0.8 + 0.3 * hgt), frost * 0.85); rgh = mix(rgh, 0.6, frost);
      float mud = clamp(uCli.y, 0.0, 1.0) * up * (1.0 - steep) * smoothstep(0.6, 0.3, mac2.r * 0.7 + hgt * 0.3);
      alb *= 1.0 - mud * 0.35; rgh = mix(rgh, 0.62, mud);
      diffuseColor.rgb = alb;`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;'],
    ['#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);'],
    ['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uCli.z + uCli.y > 0.01) {
        float r = length(vW.xz), reach = smoothstep(uLava.x, uLava.y, r);
        vec2 wq = vW.xz + (mac.rg - 0.5) * 60.0;
        float e1 = 1.0 - texture2D(tMac, wq * 0.0035).b, e2 = 1.0 - texture2D(tMac, wq * 0.019 + 0.5).b;
        float flow = texture2D(tNoise, vW.xz * 0.03 + uTime * 0.01).r;
        float net = smoothstep(0.55, 0.95, e1) * smoothstep(0.3, 0.6, mac.r + 0.1) + smoothstep(0.6, 1.0, e2) * 0.6 * smoothstep(0.45, 0.65, mac2.r);
        float glow = net * uCli.z * reach * (0.5 + flow * 1.4) * (1.0 - steep * 0.85);
        totalEmissiveRadiance += mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.55, 0.12), clamp(glow * flow * 1.5, 0.0, 1.0)) * glow * 3.0;
        totalEmissiveRadiance += vec3(0.5, 0.07, 0.01) * uCli.z * reach * (0.05 + 0.25 * e1) * up;
        totalEmissiveRadiance += vec3(1.0, 0.25, 0.04) * max(uCli.y - 0.6, 0.0) * smoothstep(0.35, 0.05, hgt) * up * (1.0 - steep) * 0.5 * (0.4 + flow);
      }`],
    ['#include <aomap_fragment>', '#include <aomap_fragment>\n{ float cv = mix(0.6, 1.0, smoothstep(0.0, 0.7, hgt)); reflectedLight.indirectDiffuse *= cv; reflectedLight.directDiffuse *= mix(1.0, cv, 0.5); }'],
  ];
  return patch(m, 'decal', { key: `triland${lo ? 0 : hi ? 2 : 1}${rock ? 'r' : ''}`, u, fpars, vpars: 'varying vec2 vMix;\n', vmain: 'vMix = uv;', frag });
}

// A heightfield over [x0,x1]x[z0,z1], dense around (cx,cz). mix(x,y,z,out) sets sand, rock and tint.
export function land(S, fn, pal, { cx = 0, cz = 0, size = 6000, sx = size, sz = size, n = 200, nz = n, warp = 2.4, core = 0, mix, mat, shadow = false, ao = 1, like = 'sand' } = {}) {
  if (S.dry) return;
  S.k.lands.push({ x: cx, z: cz, r: Math.max(sx, sz) / 2, fn, mat: like, col: new THREE.Color(pal.a) });
  const q = S.R.q.look === 0 ? 0.4 : S.k.lo ? 0.6 : 1, NX = Math.round(n * q), NZ = Math.round(nz * q);
  const at = (i, N, half) => { const u = i / N * 2 - 1, a = Math.abs(u); return Math.sign(u) * (core * a + (1 - core) * a ** warp) * half; };
  const W = NX + 1, H = new Float32Array(W * (NZ + 1)), X = [], Z = [];
  for (let i = 0; i <= NX; i++) X.push(cx + at(i, NX, sx / 2)); for (let j = 0; j <= NZ; j++) Z.push(cz + at(j, NZ, sz / 2));
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) H[j * W + i] = fn(X[i], Z[j]);
  const g = new Geo(), o = { sand: 0.4, rock: 0, c: new THREE.Color(1, 1, 1) };
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(NX, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(NZ, j + 1), h = H[j * W + i];
    const dx = (H[j * W + i1] - H[j * W + i0]) / (X[i1] - X[i0]), dz = (H[j1 * W + i] - H[j0 * W + i]) / (Z[j1] - Z[j0]), l = Math.hypot(dx, 1, dz);
    // hollows hold shadow
    const r = 4, a0 = Math.max(0, i - r), a1 = Math.min(NX, i + r), b0 = Math.max(0, j - r), b1 = Math.min(NZ, j + r);
    const avg = (H[j * W + a0] + H[j * W + a1] + H[b0 * W + i] + H[b1 * W + i]) / 4, span = (X[a1] - X[a0] + Z[b1] - Z[b0]) / 4;
    const occ = clamp(1 + (h - avg) / span * 1.6 * ao, 0.55, 1.15);
    o.sand = 0.4; o.rock = 0; o.c.setRGB(1, 1, 1); mix?.(X[i], h, Z[j], o);
    g.v(X[i], h, Z[j], -dx / l, 1 / l, -dz / l, o.sand, o.rock, occ, o.c);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * W + i; g.i.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  S.after(() => {
    const mesh = new THREE.Mesh(g.geometry(), landMat(S, pal, mat)); mesh.name = 'land'; mesh.receiveShadow = true; mesh.castShadow = shadow; mesh.layers.set(1); mesh.matrixAutoUpdate = false;
    S.group.add(mesh);
  });
  return g;
}

// ---------------------------------------------------------------- eroded rock
// A formation grown as stacked beds around an axis. kind: butte | spire | hoodoo | fin | crag | stone | arch-free shelf
const FORMS = {
  butte: t => t < 0.3 ? 1.5 - t * 1.7 : t < 0.92 ? 1 - (t - 0.3) * 0.25 : 0.85 * Math.sqrt(Math.max(0, 1 - ((t - 0.92) / 0.08) ** 2)),
  spire: t => (1.2 - t * 0.85) * (t < 0.22 ? 1.45 - t * 2 : 1) * (1 - smooth(0.6, 1, t) ** 1.5),
  hoodoo: t => t < 0.25 ? 1.4 - t * 2.4 : t < 0.74 ? 0.8 - t * 0.3 + Math.sin(t * 19) * 0.07 : t < 0.8 ? 0.58 + (t - 0.74) / 0.06 * 0.3 : t < 0.9 ? 0.88 : 0.88 * Math.sqrt(Math.max(0, 1 - ((t - 0.9) / 0.1) ** 2)),
  crag: t => (1.25 - t * 0.55) * Math.max(0, 1 - t ** 2.2) ** 0.6,
  stone: t => Math.sqrt(Math.max(0, 1 - (t * 1.15 - 0.15) ** 2)) * 1.05,
  shelf: t => (t < 0.15 ? 1.25 - t * 2 : t < 0.5 ? 0.95 - (t - 0.15) * 0.3 : t < 0.62 ? 0.85 + (t - 0.5) * 2.6 : 1.16 - (t - 0.62) * 0.5) * (t > 0.85 ? Math.sqrt(Math.max(0, 1 - ((t - 0.85) / 0.15) ** 2)) * 0.8 + 0.2 * (1 - t) / 0.15 : 1),
};
// Adds one formation to `g`. r radius, h height; sx/sz stretch; lean shifts the top.
export function formation(g, x, y, z, r, h, { kind = 'crag', seed = 1, sx = 1, sz = 1, ry = 0, lean = [0, 0], beds = 0, rough = 1, detail = 1, tint = 1, sink = 0.08 } = {}) {
  const R = rng(seed * 7919 + 13), F = FORMS[kind], o = R() * 100;
  const nb = beds || Math.max(3, Math.round(h / Math.max(0.8, r * 0.45)));
  const B = []; let acc = 0; for (let i = 0; i < nb; i++) { acc += R.range(0.5, 1.6); B.push([acc, R.range(-0.13, 0.13), R.range(0.8, 1.12)]); }
  const cuts = Array.from({ length: 7 }, (_, i) => [i * 0.9 + R() * 0.7, R.range(0.58, 0.92), R.range(-0.25, 0.3)]);
  // buttresses between vertical joints, each broken off at its own height
  const nj = kind === 'stone' ? 0 : Math.round(R.range(7, 12)), J = Array.from({ length: nj }, () => [R.range(-0.1, 0.14), R.range(0.72, 1.05), R()]);
  const nu = Math.max(7, Math.round((kind === 'stone' ? 12 : 34) * detail)), nv = Math.max(5, Math.round((kind === 'stone' ? 7 : Math.min(44, nb * 3 + 8)) * detail));
  const cs = Math.cos(ry), sn = Math.sin(ry), tiltA = R() * 6.28, tilt = R.range(0, 0.12);
  g.grid(nu, nv, (u, v, out) => {
    const a = u * PI * 2, ca = Math.sin(a), sa = Math.cos(a);
    const t = kind === 'stone' ? v : 1 - (1 - v) ** 1.15;
    // which bed, with a slight dip
    const tb = clamp(t * nb / nb + Math.cos(a - tiltA) * tilt * 0.3, 0, 0.999) * acc; let bi = 0; while (bi < nb - 1 && B[bi][0] < tb) bi++;
    const b0 = bi ? B[bi - 1][0] : 0, bf = (tb - b0) / (B[bi][0] - b0);
    let rad = F(t);
    const big = fbm3(ca * 1.1 + o, t * h / r * 0.5, sa * 1.1, 3) - 0.5;
    const gully = Math.abs(vn3(ca * 2.6 + o, t * 1.5, sa * 2.6) * 2 - 1);
    let k = 1 + big * 0.9 * rough - (1 - smooth(0, 0.35, gully)) * 0.16 * rough;
    if (kind !== 'stone') k *= 1 + (B[bi][1] + (0.5 - bf) * 0.06) * rough;
    for (const [c, d, s] of cuts) { const q = Math.cos(a - c); if (q > 0.1) k = Math.min(k, (d - s * t) / q * (1 + big * 0.25 + (kind === 'stone' ? 0 : B[bi][1])) + 0.12); }
    let seam = 1;
    if (nj) {
      const w = (u * nj + vn(t * 3, o) * 0.5) % nj, ji = Math.floor(w), jf = w - ji, [off, top, q] = J[ji];
      seam = smooth(0, 0.18, Math.min(jf, 1 - jf));
      const lift = smooth(0.12, 0.3, t) * (kind === 'shelf' ? 0.5 : 1);
      k *= 1 + (off + (vn(q * 50, bi * 1.7) - 0.5) * 0.16 - (1 - seam) * 0.1) * lift * rough - (kind === 'shelf' || kind === 'hoodoo' ? 0 : smooth(top, top + 0.08, t) * (kind === 'spire' ? 0.15 : 0.35));
    }
    k += (vn3(ca * 7 + o, t * h / r * 4, sa * 7) - 0.5) * 0.14 * rough + (vn3(ca * 15 + o, t * h / r * 9, sa * 15) - 0.5) * 0.06 * rough;
    rad *= k * r;
    const lx = ca * rad * sx, lz = sa * rad * sz;
    const yy = (t * (1 + sink) - sink) * h + (t > 0.8 ? big * h * 0.12 * rough : 0);
    out[0] = x + lx * cs + lz * sn + lean[0] * t * t; out[2] = z - lx * sn + lz * cs + lean[1] * t * t; out[1] = y + yy;
    out[3] = tint * (0.62 + 0.38 * smooth(0, 0.35, t)) * (0.8 + 0.2 * smooth(0, 0.4, gully)) * (0.78 + 0.22 * seam) * (kind === 'stone' ? 1 : B[bi][2]) * (0.9 + 0.2 * smooth(0.3, 0.7, big + 0.5));
    out[4] = 0; out[5] = 1;
  }, { wrap: true });
  return g;
}
// A natural arch spanning along local x.
export function arch(g, x, y, z, span, h, th, { ry = 0, seed = 3, detail = 1 } = {}) {
  const n = Math.round(48 * detail), m = Math.max(10, Math.round(20 * detail)), cs = Math.cos(ry), sn = Math.sin(ry);
  g.grid(m, n, (u, v, o) => {
    const a = v * PI, cx = -Math.cos(a) * span / 2, cy = Math.sin(a) ** 0.8 * h - th * 0.6;
    const nx = -Math.cos(a), ny = Math.sin(a), b = u * PI * 2, thick = th * (0.6 + 1.5 * Math.abs(Math.cos(a)) ** 3) * (0.8 + 0.4 * vn(v * 5, seed));
    const bed = Math.floor((cy + Math.cos(b) * thick) / (th * 0.45)), k = 1 + (fbm3(v * 7 + seed, Math.cos(b) * 1.3, Math.sin(b) * 1.3, 4) - 0.5) * 1.3 + (vn(bed * 3.7, seed) - 0.5) * 0.3;
    const lx = cx + nx * Math.cos(b) * thick * k, ly = cy + ny * Math.cos(b) * thick * k, lz = Math.sin(b) * thick * 1.1 * k;
    o[0] = x + lx * cs + lz * sn; o[1] = y + ly; o[2] = z - lx * sn + lz * cs; o[3] = 0.7 + 0.3 * smooth(0, h * 0.5, ly); o[4] = 0; o[5] = 1;
  }, { wrap: true });
  return g;
}
// Scanned boulders (tests/three-body-problem/art/trisolaris_scans.py).
let BOULDERS = null, boulderJob = null;
const BIG = ['crag', 'split', 'block', 'round', 'pale', 'long'], SMALL = ['chip', 'shard', 'round', 'block', 'long', 'pale'];
function loadBoulders() {
  return boulderJob ||= Promise.all([loadPack('trisolaris/boulders.bin', false), loadTex('trisolaris/boulders.webp', { repeat: false, max: texOpts.detail ? 2048 : 1024 }), loadTex('trisolaris/boulders_n.webp', { srgb: false, repeat: false, max: texOpts.detail ? 2048 : 1024 })]).then(([pk, map, nrm]) => {
    const rocks = {};
    for (const [n, r] of Object.entries(pk.meta.rocks)) rocks[n] = { h: r.h, lod: r.lod.map(l => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pk.i16(l.p), v => v / 8000), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(pk.i8(l.n), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(pk.u16(l.t), 2, true));
      g.setIndex(new THREE.BufferAttribute(pk.u16(l.i), 1)); g.computeBoundingSphere(); return g;
    }) };
    BOULDERS = { rocks, map, nrm };
  }).catch(() => { boulderJob = null; });
}
function boulderMat(S, pal) {
  const cli = climate(S), m = new THREE.MeshStandardMaterial({ map: BOULDERS.map, normalMap: BOULDERS.nrm, roughness: 0.88 });
  m.normalScale.set(1, -1);
  const u = { uTint: { value: C3(pal.s[3]).lerp(C3(pal.s[1]), 0.35).lerp(C3(pal.a), 0.3) }, uDust: { value: C3(pal.dust) }, uCli: cli.u, tMac: { value: TX.macro } };
  return patch(m, 'decal', { key: 'triboulder', u, fpars: 'uniform vec3 uTint, uDust; uniform vec4 uCli; uniform sampler2D tMac;\n', frag: [
    ['#include <map_fragment>', `vec3 sc = texture2D(map, vMapUv).rgb * 3.2; float occ = texture2D(normalMap, vNormalMapUv).b;
      vec3 gN = normalize(vWN); float mac = texture2D(tMac, vW.xz * 0.05 + vW.y * 0.03).r;
      float up = smoothstep(0.55, 0.95, gN.y + (mac - 0.5) * 0.5);
      diffuseColor.rgb = sc * mix(uTint, uDust, up * 0.55);
      float frost = clamp(uCli.x * 1.6 - 0.3 + (mac - 0.5) * 1.2, 0.0, 1.0) * up;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.76), frost * 0.85);`],
    ['#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= occ; reflectedLight.directDiffuse *= mix(1.0, occ, 0.4);'],
  ] });
}
function placeBoulders(S, pal, list) {
  const mat = boulderMat(S, pal), groups = new Map(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), C = new THREE.Color();
  // the largest rocks on screen get the finer mesh
  const fine = S.k.lo ? 0 : 40; list.slice().sort((a, b) => b.r - a.r).forEach((b, i) => { b.lod = i < fine && b.r > 0.6 ? 0 : 1; });
  for (const b of list) { const k = b.n + b.lod; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
  for (const g of groups.values()) {
    const R = BOULDERS.rocks[g[0].n], mesh = new THREE.InstancedMesh(R.lod[g[0].lod], mat, g.length);
    g.forEach((b, i) => {
      const sy = b.h ? b.h / (R.h * b.r) : b.sy;
      M4.compose(V.set(b.x, b.y - R.h * b.r * sy * b.sink, b.z), Q.setFromEuler(E.set(b.tx, b.ry, b.tz, 'YXZ')), Sc.set(b.r * b.sx, b.r * sy, b.r * b.sz));
      mesh.setMatrixAt(i, M4); mesh.setColorAt(i, C.setScalar(b.t));
    });
    mesh.computeBoundingSphere(); mesh.name = 'rocks'; mesh.castShadow = !!S.R.q.detail || g[0].r > 1; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; S.group.add(mesh);
  }
}

// Gathers rock for a set and adds it as one or two meshes.
export function rocks(S, pal, o = {}) {
  const near = new Geo(), far = new Geo(), small = new Geo(), scans = [], useScan = !S.dry && S.R.q.look !== 0;
  const det = S.dry ? 0 : S.R.q.look === 0 ? 0.35 : S.k.lo ? 0.38 : 1;
  const api = {
    near, far, small, det,
    // a scanned boulder; r is half its width
    scan(x, y, z, r, { h = 0, seed = 1, ry, sx = 1, sz = 1, sy = 1, sink = 0.18, kind, tilt = 0.12 } = {}) {
      if (S.dry) return api; const R = rng(seed * 131 + 7);
      scans.push({ n: kind || R.pick(r > 0.8 ? BIG : SMALL), x, y, z, r, h, ry: ry ?? R() * 6.28, sx, sz, sy, sink, tx: R.range(-tilt, tilt), tz: R.range(-tilt, tilt), t: R.range(0.85, 1.12) }); return api;
    },
    add(x, y, z, r, h, opt = {}) { if (S.dry) return api; if (useScan && !opt.far && (opt.kind === 'stone' || (opt.kind || 'crag') === 'crag' && r < 8)) return api.scan(x, y, z, r * 1.15, { ...opt, h: Math.min(h, r * 2.2), kind: undefined, sink: 0.12 }); formation(opt.far ? far : near, x, y, z, r, h, { ...opt, detail: (opt.detail || 1) * det * (opt.far ? 0.4 : 1) }); return api; },
    stone(x, y, z, r, opt = {}) { if (S.dry) return api; if (useScan) return r < (S.k.lo ? 0.4 : 0.1) ? api : api.scan(x, y, z, r, { ...opt, sy: (opt.sy || 0.8) * 1.1, sink: 0.25 }); formation(small, x, y, z, r, r * (opt.sy || 0.8), { kind: 'stone', beds: 2, rough: 1.1, sink: 0.25, ...opt, detail: det * (r > 1 ? 1.2 : 0.7) }); return api; },
    // a scatter of fallen stones around a point
    talus(x, z, r, n, s, ground = () => 0, seed = 1) { if (S.dry) return api; const R = rng(seed); for (let i = 0; i < n * S.dens; i++) { const a = R() * 6.28, d = r * (0.7 + R() * 0.8), q = s * (0.25 + R() ** 2); const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; api.stone(px, ground(px, pz), pz, q, { seed: i + seed, ry: R() * 6, sx: R.range(0.8, 1.4) }); } return api; },
    done() {
      if (S.dry) return;
      S.after(() => {
        const put = (g, mat, cast) => { if (!g.i.length) return; const m = new THREE.Mesh(g.geometry(), mat); m.name = 'rocks'; m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; S.group.add(m); };
        if (scans.length && BOULDERS) placeBoulders(S, pal, scans);
        else for (const b of scans) formation(small, b.x, b.y, b.z, b.r, b.h || b.r * 0.8, { kind: 'stone', beds: 2, detail: 0.6 });
        const big = landMat(S, pal, { band: 2.2, ...o });
        put(near, big, true); put(far, o.far ? landMat(S, pal, { band: 14, scale: 4, ...o.far }) : big, false);
        if (small.i.length) put(small, landMat(S, pal, { rock: true, band: 1.5, ...o }), !!S.R.q.detail);
      });
    },
  };
  return api;
}

// A ring of eroded ranges around the horizon.
export function ranges(x, z, { r0 = 300, r1 = 1400, amp = 300, f = 0.0022, seed = 0, step = 0, cx = 0, cz = 0 } = {}) {
  const d = Math.hypot(x - cx, z - cz), k = smooth(r0, r1, d); if (k <= 0) return 0;
  const wx = x * f + seed * 7.1, wz = z * f + seed * 3.3, w = fbm(wx * 0.7 + 5, wz * 0.7, 2) - 0.5;
  let h = (ridge(wx + w * 0.8, wz - w * 0.6, 5) * 1.05 + fbm(wx * 1.3, wz * 1.3, 4) * 0.45) * (0.4 + fbm(wx * 0.4 + 9, wz * 0.4, 2) * 1.2);
  h = h * amp * k;
  return step ? h + (terrace(h, step, 0.55) - h) * 0.7 : h;
}

// ---------------------------------------------------------------- pictures, cloth and glass
// A lit or glowing sheet carrying one of our painted textures.
export function artMat(name, { glow = 0, rough = 0.8, side = THREE.FrontSide, metal = 0 } = {}) {
  return shared(`triart:${name}:${glow}:${side}`, () => {
    const m = new THREE.MeshStandardMaterial({ map: TX[name], roughness: rough, metalness: metal, vertexColors: true, side });
    if (glow) { m.emissive = new THREE.Color(1, 1, 1); m.emissiveMap = TX[name]; m.emissiveIntensity = glow; m.color.setScalar(0.15); m.userData.noShadow = true; }
    return patch(m, 'decal', { key: 'triart' + (glow ? 'g' : ''), frag: glow ? [['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;']] : [] });
  });
}
// Builder whose output wears `make()` once textures are in.
export function artGeo(S, make, { shadow = false, parent } = {}) {
  const g = new Geo(null, 'art', 1);
  S.after(() => { if (!g.i.length) return; const m = new THREE.Mesh(g.geometry(), make()); m.name = 'art'; m.receiveShadow = true; m.castShadow = shadow; (parent ? S.layers[parent].group : S.group).add(m); });
  return g;
}
// A disc or rectangle of picture in the builder's xy plane, facing +z. rect: [u0, v0, u1, v1] with v down.
export function card(g, x, y, z, w, h, [u0, v0, u1, v1] = [0, 0, 1, 1]) { g.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], [u0, v1, u1, v1, u1, v0, u0, v0]); }
export function disc(g, x, y, z, r, [u0, v0, u1, v1] = [0, 0, 1, 1], n = 48) {
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, c = g.v(x, y, z, 0, 0, 1, cu, cv);
  for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, s = Math.sin(a), k = Math.cos(a); g.v(x + k * r, y + s * r, z, 0, 0, 1, cu + k * (u1 - u0) / 2, cv - s * (v1 - v0) / 2); if (i) g.tri(c, c + i, c + i + 1); }
}
