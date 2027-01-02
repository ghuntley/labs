// Building blocks for the Red Coast sets: loaded pictures, merged geometry and small fittings.
import * as THREE from '../gfx/three.js';
import { loadTex } from '../gfx/assets.js';
import { patch, shared } from '../gfx/mats.js';
import { ATLAS } from './redcoast_atlas.js';
import { rng } from '../util.js';

export const PI = Math.PI;
export const TX = {};
const LINEAR = /(_n|deck|data)$/;

// Pictures this set needs. They arrive before the set is finished.
export function need(S, ...names) {
  if (S.dry) return;
  if (!S.rcNeed) {
    S.rcNeed = new Set(); const fin = S.finish.bind(S);
    S.finish = async more => {
      const max = S.R.q.detail ? 2048 : S.R.q.look ? 1024 : 256;
      await Promise.all([...S.rcNeed].map(n => TX[n] || loadTex(`redcoast/${n}.webp`, { srgb: !LINEAR.test(n), repeat: !ATLAS[n], max: ATLAS[n] ? max : Math.min(max, 1024) }).then(t => { TX[n] = t; })));
      return fin(more);
    };
  }
  for (const n of names) S.rcNeed.add(n);
}

// ---------------------------------------------------------------- merged geometry
export class Geo {
  constructor(extra = {}) { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.x = {}; for (const k in extra) this.x[k] = { w: extra[k], a: [] }; this.k = 0; }
  v(x, y, z, nx = 0, ny = 1, nz = 0, u = 0, v = 0, c = WHITE) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); return this.k++; }
  e(k, ...a) { this.x[k].a.push(...a); }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build(normals = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    for (const k in this.x) g.setAttribute(k, new THREE.Float32BufferAttribute(this.x[k].a, this.x[k].w));
    g.setIndex(this.i); if (normals) g.computeVertexNormals();
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const WHITE = [1, 1, 1], _c = new THREE.Color();
export const rgb = (c, k = 1) => { _c.set(c); return [_c.r * k, _c.g * k, _c.b * k]; };

// ---------------------------------------------------------------- pictures from the atlases
const WHERE = {}; for (const a in ATLAS) for (const n in ATLAS[a].cells) WHERE[n] = a;
export const aspectOf = n => { const c = ATLAS[WHERE[n]].cells[n]; return c[2] / c[3]; };
function atlasMat(a, lit) {
  return shared(`rc:${a}:${lit ? 1 : 0}`, () => {
    if (lit) { const m = new THREE.MeshBasicMaterial({ map: TX[a], vertexColors: true }); m.color.setScalar(1.01); return m; }
    const m = new THREE.MeshStandardMaterial({ map: TX[a], vertexColors: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    return patch(m, 'decal', { key: 'rcatlas', fpars: 'uniform sampler2D tWear;\n', frag: [['#include <roughnessmap_fragment>', 'vec3 dw = texture2D(tWear, (vW.xy + vW.z * 0.7) * 1.1).rgb; float roughnessFactor = clamp(roughness + (dw.r - 0.5) * 0.4, 0.1, 1.0); diffuseColor.rgb *= 0.9 + dw.b * 0.16;']] });
  });
}
function sheet(S, a, lit) {
  if (!S.rcSheets) {
    S.rcSheets = {};
    S.after(() => { for (const key in S.rcSheets) { const [at, l] = key.split(':'), o = new THREE.Mesh(S.rcSheets[key].build(), atlasMat(at, l === '1')); o.name = 'rcpics'; o.receiveShadow = l !== '1'; S.group.add(o); } });
  }
  need(S, a); return S.rcSheets[`${a}:${lit ? 1 : 0}`] ||= new Geo();
}
function cell(n, sub) {
  const A = ATLAS[WHERE[n]], [x, y, w, h] = A.cells[n], e = 1.5, s = sub || [0, 0, 1, 1];
  return [(x + e + (w - 2 * e) * s[0]) / A.size, (y + e + (h - 2 * e) * s[1]) / A.size, (x + e + (w - 2 * e) * s[2]) / A.size, (y + e + (h - 2 * e) * s[3]) / A.size];
}
// A picture centred on (x,y,z) facing +z turned by `a`. tilt leans its top back. glow lights it from within.
export function sign(S, n, x, y, z, w, a = 0, { h = w / aspectOf(n), glow = 0, c = 0xffffff, tilt = 0, roll = 0, frame = null, depth = 0.04, sub, round = false } = {}) {
  if (S.dry) return;
  const G = sheet(S, WHERE[n], glow > 0), [u0, v0, u1, v1] = cell(n, sub), col = rgb(c, glow || 1);
  const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, a, roll, 'YXZ')), new THREE.Vector3(1, 1, 1));
  const N = new THREE.Vector3(0, 0, 1).transformDirection(M), P = new THREE.Vector3();
  let off = 0;
  if (frame !== null) { S.k.push(x, y, z, a, 1, -tilt, roll); S.k.box('satin', frame, 0, -h / 2 - 0.04, depth / 2, w + 0.08, h + 0.08, depth, { skip: '' }); S.k.pop(); off = depth + 0.004; }
  const put = (px, py, u, v) => { P.set(px, py, off).applyMatrix4(M); return G.v(P.x, P.y, P.z, N.x, N.y, N.z, u, v, col); };
  if (round) {
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, o = put(0, 0, cu, cv), K = 20;
    for (let i = 0; i <= K; i++) { const t = i / K * PI * 2, cs = Math.cos(t), sn = Math.sin(t); put(cs * w / 2, sn * h / 2, cu + cs * (u1 - u0) * 0.47, cv - sn * (v1 - v0) * 0.47); if (i) G.i.push(o, o + i, o + i + 1); }
    return;
  }
  G.q(put(-w / 2, -h / 2, u0, v1), put(w / 2, -h / 2, u1, v1), put(w / 2, h / 2, u1, v0), put(-w / 2, h / 2, u0, v0));
}
export const lie = (S, n, x, y, z, w, a = 0, o = {}) => sign(S, n, x, y + 0.004, z, w, a, { ...o, tilt: PI / 2 });
export function wallSign(S, r, s, at, y, n, w, o = {}) { const [x, z, a] = S.side(r, s, at, o.off ?? 0.012); sign(S, n, x, y, z, w, a, o); }

// A strip of paper following a path, `w` wide.
export function strip(S, n, pts, w, { side = [1, 0, 0], c = 0xffffff, len = 1 } = {}) {
  if (S.dry) return;
  const G = sheet(S, WHERE[n], false), [u0, v0, u1, v1] = cell(n), col = rgb(c), curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  const L = curve.getLength(), K = Math.max(4, Math.ceil(L / 0.08)), D = new THREE.Vector3(...side), per = Math.max(1, Math.round(len / 0.08));
  let prev = -1, run = 0;
  for (let i = 0; i <= K; i++) {
    const p = curve.getPointAt(i / K), t = curve.getTangentAt(i / K), d = D.clone().addScaledVector(t, -D.dot(t)).normalize(), N = new THREE.Vector3().crossVectors(d, t);
    const at = f => { const u = u0 + (u1 - u0) * f, b = G.k; for (const [s, v] of [[-1, v0], [1, v1]]) G.v(p.x + d.x * w / 2 * s, p.y + d.y * w / 2 * s, p.z + d.z * w / 2 * s, N.x, N.y, N.z, u, v, col); return b; };
    const b = at(run / per);
    if (prev >= 0) { G.q(prev, prev + 1, b + 1, b); G.q(prev, b, b + 1, prev + 1); }
    prev = b; if (++run > per) { run = 1; prev = at(0); }
  }
}

// ---------------------------------------------------------------- fittings
// A smooth tube through points.
export function tube(k, mat, c, pts, r, { n = 5, seg, sag = 0 } = {}) {
  if (k.dry) return;
  let P = pts.map(p => new THREE.Vector3(...p));
  if (sag && P.length === 2) { const [a, b] = P; P = [0, 0.25, 0.5, 0.75, 1].map(t => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t))); }
  const curve = new THREE.CatmullRomCurve3(P, false, 'centripetal'), L = curve.getLength();
  const g = new THREE.TubeGeometry(curve, seg || Math.max(2, Math.min(40, Math.ceil(L / Math.max(0.25, r * 12)))), r, k.lo ? Math.min(n, 4) : n, false);
  k.geo(mat, c, g, 0, 0, 0, { uvk: L });
}
export const CABLES = [0x151515, 0x1c1c1e, 0x2a2622, 0x5a1c14, 0x151515, 0x6a6458, 0x1e2c44];
// A bundle of cables along one path.
export function bundle(k, pts, n = 5, r = 0.018, spread = 0.08, seed = 1) {
  if (k.dry) return; const R = rng(seed), m = k.lo ? Math.min(n, 2) : n;
  for (let i = 0; i < m; i++) {
    const ox = R.range(-spread, spread), oy = R.range(-spread, spread) * 0.5, oz = R.range(-spread, spread);
    tube(k, 'matte', R.pick(CABLES), pts.map((p, j) => [p[0] + ox + R.range(-0.3, 0.3) * spread, p[1] + oy - (j % 2) * spread * 0.4, p[2] + oz]), r * R.range(0.6, 1.4) * (k.lo ? 1.8 : 1), { n: 4 });
  }
}
// Ladder tray carrying cables, hung from the ceiling.
export function tray(k, x0, z0, x1, z1, y, top, w = 0.45, seed = 2) {
  if (k.dry) return;
  const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0);
  k.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, () => {
    for (const s of [-1, 1]) k.box('metal', 0x6e7274, 0, 0, s * w / 2, L, 0.08, 0.02, { skip: '' });
    if (!k.lo) for (let t = -L / 2 + 0.15; t < L / 2; t += 0.3) k.box('metal', 0x5e6264, t, 0, 0, 0.03, 0.015, w, { raw: true, skip: '' });
    else k.box('matte', 0x1a1a1a, 0, 0.01, 0, L, 0.05, w * 0.8, { raw: true });
    for (let t = -L / 2 + 0.5; t < L / 2; t += 2) for (const s of [-1, 1]) k.rod('metal', 0x555555, [t, 0, s * (w / 2 + 0.02)], [t, top - y, s * (w / 2 + 0.02)], 0.008, 4);
    if (!k.lo) { const R = rng(seed); for (let i = 0; i < 7; i++) { const z = -w * 0.38 + i * w * 0.125, r = R.range(0.014, 0.03); tube(k, 'matte', R.pick(CABLES), [-L / 2, -L / 6, L / 6, L / 2].map(t => [t, 0.015 + r + (i % 3 === 2 ? 0.03 : 0), z + R.range(-0.03, 0.03)]), r, { n: 5, seg: 8 }); } }
  });
}
// Rectangular waveguide with flanges.
export function guide(k, pts, w = 0.22, h = 0.11, c = 0xb08a50) {
  if (k.dry) return;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]), d = b.clone().sub(a), L = d.length(), m = a.clone().lerp(b, 0.5);
    const vert = Math.abs(d.y) > L * 0.9, alongX = Math.abs(d.x) > Math.abs(d.z);
    const dim = (l, W, H) => (vert ? [W, l, H] : alongX ? [l, H, W] : [W, H, l]);
    const [X, Y, Z] = dim(L + (vert ? 0 : w), w, h); k.box('metal', c, m.x, m.y - Y / 2, m.z, X, Y, Z, { skip: '' });
    const n = Math.max(1, Math.round(L / 1.2));
    for (let j = 0; j <= n; j++) { const p = a.clone().lerp(b, (j + 0.5) / (n + 1)), [fx, fy, fz] = dim(0.035, w + 0.08, h + 0.08); k.box('metal', 0x8a7040, p.x, p.y - fy / 2, p.z, fx, fy, fz, { skip: '', raw: k.lo }); }
  }
}
// Enamelled industrial pendant.
export function pendant(S, x, y, z, c = 0xffd0a0, { drop = 0.7, r = 7, i = 1, p = 9, shade = 0x2e4a3c, on = true, s = 1 } = {}) {
  const k = S.k, b = y - drop;
  if (!S.dry) {
    k.rod('matte', 0x111111, [x, y, z], [x, b, z], 0.008, 4); k.cyl('satin', 0x222222, x, y - 0.04, z, 0.06, 0.04);
    k.cyl('satin', shade, x, b - 0.1 * s, z, 0.06 * s, 0.1 * s, { n: 10 });
    k.cyl('gloss', shade, x, b - 0.26 * s, z, 0.26 * s, 0.17 * s, { r2: 0.07 * s, n: 16, open: true });
    const g = new THREE.CylinderGeometry(0.065 * s, 0.25 * s, 0.165 * s, 16, 1, true); g.index.array.reverse();
    k.geo(on ? 0.9 : 'satin', on ? c : 0xbbbbbb, g, x, b - 0.178 * s, z);
    k.ball(on ? 5 : 'satin', on ? c : 0x999999, x, b - 0.24 * s, z, 0.055 * s);
  }
  if (!on) return null;
  S.lampsAt.push({ x, y: b - 0.25 * s, z, w: 0.5, d: 0.5, c });
  return S.light(x, b - 0.55 * s, z, c, r, i, { p });
}
// Twin fluorescent batten on chains.
export function batten(S, x, y, z, c = 0xe8f0e0, { drop = 0.5, r = 7, i = 1, p = 9, a = 0, on = true, gain = 3 } = {}) {
  const k = S.k, b = y - drop;
  if (!S.dry) k.at(x, b, z, a, () => {
    for (const s of [-0.45, 0.45]) k.rod('metal', 0x444444, [s, 0.05, 0], [s, drop, 0], 0.006, 4);
    k.box('satin', 0xc8c8bc, 0, 0, 0, 1.3, 0.06, 0.2, { skip: '' });
    for (const s of [-1, 1]) { k.box('satin', 0xb8b8ac, 0, -0.05, s * 0.13, 1.3, 0.1, 0.012, { rx: s * 0.6, skip: '' }); k.rod(on ? gain : 'satin', on ? c : 0x999999, [-0.6, -0.03, s * 0.05], [0.6, -0.03, s * 0.05], 0.018, 6); }
  });
  if (!on) return null;
  S.lampsAt.push({ x, y: b, z, w: 1.2, d: 0.3, c });
  return S.light(x, b - 0.45, z, c, r, i, { p });
}
// Caged bulkhead lamp on a wall.
export function cage(S, x, y, z, a, c = 0xffc080, { r = 5, i = 0.8, p = 5, light = true } = {}) {
  if (!S.dry) S.k.at(x, y, z, a, k => {
    k.box('satin', 0x2a2c2a, 0, -0.12, 0.02, 0.16, 0.24, 0.04, { skip: 'k' }); k.ball(3, c, 0, 0, 0.09, 0.06, { sy: 1.4 });
    for (const o of [-0.05, 0, 0.05]) k.rod('metal', 0x333333, [o, -0.11, 0.04], [o, 0, 0.17], 0.006, 3), k.rod('metal', 0x333333, [o, 0, 0.17], [o, 0.11, 0.04], 0.006, 3);
  });
  return light ? S.light(x + Math.sin(a) * 0.5, y, z + Math.cos(a) * 0.5, c, r, i, { p }) : null;
}
// Painted dado with a skirting and a capping line, as on every institutional wall of the time.
export function dado(S, r, { h = 1.25, c = 0x6f8f80, line = 0x3c5448, skirt = 0x3a3a36, gaps = {} } = {}) {
  if (S.dry) return; const k = S.k;
  for (const s of 'nswe') {
    const len = s === 'n' || s === 's' ? r.w : r.d; let t = 0;
    for (const [g0, g1] of [...(gaps[s] || []), [len, len]].sort((a, b) => a[0] - b[0])) {
      if (g0 - t > 0.05) {
        const [x, z, a] = S.side(r, s, (t + g0) / 2);
        k.at(x, 0, z, a, () => { k.panel('plaster', c, 0, 0, 0.006, g0 - t, h); k.panel('satin', line, 0, h, 0.008, g0 - t, 0.035); k.box('satin', skirt, 0, 0, 0.012, g0 - t, 0.12, 0.024, { skip: 'bk' }); });
        S.edge(x, 0, z, g0 - t, a);
      }
      t = Math.max(t, g1);
    }
  }
}
// Concrete frame: downstand beams on pilasters.
export function frameBays(S, r, xs, { c = 0x8a8a84, w = 0.36, d = 0.4, pil = 0.18, sides = 'ns', along = 'z' } = {}) {
  if (S.dry) return; const k = S.k;
  for (const t of xs) {
    if (along === 'z') {
      k.box('concrete', c, t, r.h - d, r.cz, w, d, r.d, { skip: 't' });
      for (const [s, z, f] of [['n', r.z0, 1], ['s', r.z1, -1]]) if (sides.includes(s)) { k.box('concrete', c, t, 0, z + f * pil / 2, w, r.h - d, pil, { skip: 'bt' }); k.box('concrete', c, t, r.h - d - 0.3, z + f * (pil + 0.1), w, 0.3, 0.2 + 0.001, { skip: '' }); }
    } else {
      k.box('concrete', c, r.cx, r.h - d, t, r.w, d, w, { skip: 't' });
      for (const [s, x, f] of [['w', r.x0, 1], ['e', r.x1, -1]]) if (sides.includes(s)) { k.box('concrete', c, x + f * pil / 2, 0, t, pil, r.h - d, w, { skip: 'bt' }); k.box('concrete', c, x + f * (pil + 0.1), r.h - d - 0.3, t, 0.2, 0.3, w, { skip: '' }); }
    }
  }
}
// Galvanised ventilation duct.
export function duct(k, x0, z0, x1, z1, y, w = 0.6, h = 0.36) {
  if (k.dry) return; const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0);
  k.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, () => {
    k.box('steel', 0x9a9c9c, 0, 0, 0, L, h, w, { skip: '' });
    for (let t = -L / 2 + 0.6; t < L / 2; t += 1.5) k.box('metal', 0x77797a, t, -0.02, 0, 0.04, h + 0.04, w + 0.04, { skip: '', raw: true });
    for (let t = -L / 2 + 1.4; t < L / 2 - 0.5; t += 3) { k.box('matte', 0x151515, t, -0.012, 0, 0.5, 0.012, w * 0.7, { skip: 't' }); if (!k.lo) for (let i = 0; i < 6; i++) k.box('metal', 0x888888, t - 0.21 + i * 0.084, -0.025, 0, 0.02, 0.02, w * 0.7, { raw: true, skip: 't' }); }
  });
}
// Cast-iron column radiator.
export function radiator(k, x, z, a, n = 14, c = 0xa8a8a0) {
  if (k.dry) return;
  k.at(x, 0, z, a, () => {
    const w = n * 0.075;
    if (k.lo) k.box('satin', c, 0, 0.12, 0, w, 0.6, 0.14); else for (let i = 0; i < n; i++) for (const s of [-0.04, 0.04]) k.box('satin', c, -w / 2 + i * 0.075, 0.12, s, 0.05, 0.62, 0.06, { skip: '' });
    for (const y of [0.17, 0.69]) k.rod('satin', c, [-w / 2 - 0.03, y, 0], [w / 2, y, 0], 0.03, 6);
    k.rod('metal', 0x777777, [w / 2, 0.69, 0], [w / 2 + 0.15, 0.69, 0], 0.018, 6); k.rod('metal', 0x777777, [w / 2 + 0.15, 0.7, 0], [w / 2 + 0.15, 0, 0], 0.018, 6);
    k.cyl('satin', 0x8a1a14, w / 2 + 0.08, 0.72, 0, 0.035, 0.015);
  });
}
// Loose sheets on a desk.
export function sheets(S, x, y, z, n = 5, spread = 0.3, seed = 1, kinds = ['pap1', 'pap2', 'pap4', 'pap0']) {
  if (S.dry) return; const R = rng(seed);
  for (let i = 0; i < n; i++) lie(S, R.pick(kinds), x + R.range(-spread, spread), y + i * 0.0015, z + R.range(-spread, spread) * 0.5, 0.21, R.range(-0.6, 0.6));
}
// A stack of folded printout or files.
export function stack(k, x, y, z, n = 6, { w = 0.36, d = 0.28, t = 0.03, c = [0xd8d4c4, 0xc8ccbc], a = 0, seed = 3 } = {}) {
  if (k.dry) return; const R = rng(seed);
  for (let i = 0; i < n; i++) k.box('matte', c[i % c.length], x + R.range(-0.01, 0.01), y + i * t, z + R.range(-0.01, 0.01), w, t * 0.94, d, { ry: a + R.range(-0.06, 0.06), raw: k.lo || i % 2 === 1 });
}
// Painted safety line on the floor.
export function floorLine(k, x0, z0, x1, z1, c = 0xb89020, w = 0.07) {
  if (k.dry) return; const L = Math.hypot(x1 - x0, z1 - z0);
  k.box('matte', c, (x0 + x1) / 2, 0.002, (z0 + z1) / 2, L, 0.003, w, { ry: Math.atan2(-(z1 - z0), x1 - x0), skip: 'bfklr' });
}
