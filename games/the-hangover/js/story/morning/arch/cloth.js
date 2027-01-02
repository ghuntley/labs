// Loose cloth: crumpled towels, towels over a rail, rolled and folded stacks, ribbons of tissue.
import * as THREE from '../../../../vendor/three.js';
import { geo } from './kit.js';
import { fbm, normalTex, dataTex, noise2 } from './mats.js';

const TAU = Math.PI * 2;

// Terry towelling, tinted per vertex.
export function terry(k, color = '#e6e0d4') {
  const h = k.custom('terry', T => {
    const loops = (u, v) => fbm(u, v, 32, 2) * 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(u * TAU * 48) * Math.sin(v * TAU * 48));
    const map = dataTex('terryC', 128, (u, v) => { const n = 0.78 + loops(u, v) * 0.3; return [n, n, n]; }, { srgb: true, metres: 0.25 });
    const m = new T.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, side: T.DoubleSide });
    if (!k.lite) { m.normalMap = normalTex('terryN', 128, loops, 3, { metres: 0.25 }); m.normalScale.set(0.8, 0.8); }
    m.userData.avg = new T.Color(0.6, 0.58, 0.55);
    return m;
  }, { treat: { kind: 'cloth', scatter: 0.25, wear: 0, dirt: 0.25 }, vc: true });
  return k.tint(h, color);
}
const rgb = c => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };

// A sheet from fn(u, v) -> [x, y, z, shade]. `band(u, v)` returns a second colour or null.
function sheet(nu, nv, w, l, fn, band) {
  const col = [];
  const g = geo.gridG(nu, nv, (u, v) => { const p = fn(u, v), s = p[3] ?? 1, b = band?.(u, v) || [1, 1, 1]; col.push(b[0] * s, b[1] * s, b[2] * s); return p; }, w, l);
  g.c = new Float32Array(col); return g;
}
// Border stripes near both ends, as on hotel towels.
const border = (c, at = 0.1) => { const b = rgb(c); return (u, v) => { const e = Math.min(v, 1 - v); return (e > at && e < at + 0.07) || (e > at + 0.1 && e < at + 0.13) ? b : null; }; };

// A towel dropped in a heap. o: { w, l, heap, col, band, seed }
export function heap(k, x, y, z, ry = 0, o = {}) {
  const w = o.w || 0.7, l = o.l || 1.2, H = o.heap ?? 0.16, s = (o.seed ?? 1) * 7.31, n = k.lite ? 6 : k.lo ? 14 : 24;
  const g = geo.memo(`heap${w}${l}${H}${s}${n}${o.band}`, () => {
    const gather = o.gather ?? 0.62;
    return sheet(n, Math.round(n * 1.4), w, l, (u, v) => {
      const a = u - 0.5, b = v - 0.5, r = Math.min(1, Math.hypot(a * 2, b * 2));
      const n1 = noise2(u * 3 + s, v * 4 + s), n2 = noise2(u * 7 + s * 2, v * 9 - s);
      // long creases running across the cloth, plus a mound in the middle
      const ph = (v * 2.6 + u * 1.0 + n1 * 1.2) * TAU, crease = Math.pow(0.5 + 0.5 * Math.sin(ph), 1.8);
      const cross = Math.pow(0.5 + 0.5 * Math.sin((u * 1.8 - v * 0.9 + n2 * 0.6) * TAU), 2);
      const mound = Math.max(0, 1 - r * r) * (0.5 + n1);
      let h = H * (mound * 0.5 + crease * 0.5 * (0.4 + mound) + cross * 0.25 * (0.3 + mound));
      const edge = Math.min(u, 1 - u, v, 1 - v); h *= Math.min(1, 0.15 + edge * 6);
      const X = a * w * (gather + 0.25 * Math.sin(v * 5 + s)) + (n1 - 0.5) * 0.18 + Math.sin(ph) * 0.02;
      const Z = b * l * gather + (noise2(u * 2 - s, v * 3) - 0.5) * 0.2 + Math.cos(ph) * 0.025;
      return [X, 0.008 + h, Z, 0.7 + 0.3 * Math.min(1, h / (H * 0.7) + 0.3 * (1 - mound))];
    }, o.band ? border(o.band) : null);
  });
  k.put(terry(k, o.col), g, x, y, z, ry);
  if (!k.noAO && y < 0.05) k.ao(x, z, w * 0.55, l * 0.5, 0.35, ry);
}

// A towel hung over a rail running along X at height y, in the current frame.
export function overRail(k, x, y, z, w = 0.5, o = {}) {
  const front = o.front || 0.6, back = o.back || 0.45, r = o.r || 0.025, s = (o.seed ?? 1) * 3.1, L = front + back + r * Math.PI, n = k.lite ? 4 : k.lo ? 10 : 16;
  const g = geo.memo(`rail${w}${front}${back}${r}${s}${n}${o.band}`, () => sheet(n, n * 2, w, L, (u, v) => {
    const d = v * L, a = (u - 0.5) * w, fold = Math.sin(u * TAU * (o.folds || 2.5) + s) * 0.6 + Math.sin(u * TAU * 5.3 + s * 2) * 0.4;
    let Y, Z, f = 0, X = a;
    if (d < back) { f = 1 - d / back; Y = -back * f; Z = -r; }
    else if (d < back + r * Math.PI) { const t = (d - back) / r; Y = Math.sin(t) * r; Z = -Math.cos(t) * r; }
    else { f = (d - back - r * Math.PI) / front; Y = -front * f; Z = r; }
    const amp = (o.amp ?? 0.022) * Math.sqrt(f);
    Z += Math.sign(Z || 1) * (fold * amp + amp * 0.6); X *= 1 - f * 0.08; Y += f * f * (Math.sin(u * 4 + s) * (o.skew ?? 0.02));
    return [X, Y, Z, 0.78 + 0.22 * (fold * 0.5 + 0.5) * Math.min(1, f * 3 + 0.6)];
  }, o.band ? border(o.band) : null));
  k.put(terry(k, o.col), g, x, y, z, o.ry || 0);
}

// A rolled towel lying along X.
export function rolled(k, x, y, z, ry = 0, o = {}) {
  const r = o.r || 0.06, l = o.l || 0.3, m = terry(k, o.col);
  k.at(x, y + r, z, ry, () => {
    k.cyl(m, r, l, -l / 2, 0, 0, { rz: -Math.PI / 2, seg: 12 });
    if (o.band) k.cyl(terry(k, o.band), r * 1.02, 0.03, l * 0.2, 0, 0, { rz: -Math.PI / 2, seg: 12 });
    if (!k.lo) for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 18; i++) { const t = i / 18 * TAU * 2.2, q = r * (0.15 + 0.75 * i / 18); pts.push([s * (l / 2 + 0.002), Math.sin(t) * q, Math.cos(t) * q]); } k.tube(k.tint(m, o.col || '#e6e0d4', 0.6), pts, 0.004, { seg: 3 }); }
  });
}

// Neatly folded towels, one on another.
export function stack(k, x, y, z, n = 3, ry = 0, o = {}) {
  const w = o.w || 0.36, d = o.d || 0.28, t = o.t || 0.055, m = terry(k, o.col);
  k.at(x, y, z, ry, () => {
    for (let i = 0; i < n; i++) k.at(Math.sin(i * 2.3) * 0.012, i * t, Math.cos(i * 1.7) * 0.01, Math.sin(i * 4.1) * 0.06, () => {
      k.soft(m, w, t, d, 0, 0, 0, t * 0.45);
      k.box(k.tint(m, o.col || '#e6e0d4', 0.55), w * 0.9, 0.006, 0.004, 0, t * 0.45, d / 2, 0);
      if (o.band) k.box(terry(k, o.band), 0.03, t + 0.004, d + 0.004, w * 0.3, -0.002, 0, 0);
    });
  });
}

// A flat bath mat with a raised border.
export function bathMat(k, x, z, ry = 0, o = {}) {
  const w = o.w || 0.9, d = o.d || 0.55, m = terry(k, o.col || '#d8d0c2');
  k.at(x, 0, z, ry, () => { k.box(m, w, 0.014, d, 0, 0, 0, 0.006); k.box(k.tint(m, o.band || '#b8ae9c'), w - 0.1, 0.004, d - 0.1, 0, 0.013, 0, 0); k.box(m, w - 0.16, 0.004, d - 0.16, 0, 0.015, 0, 0); });
}

// A ribbon of tissue unrolled across the floor through [x, z] points.
export function ribbon(k, pts, w = 0.1, col = '#f2f0ea') {
  if (k.lite) return;
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))), L = c.getLength(), n = Math.max(8, Math.round(L * (k.lo ? 10 : 20)));
  const g = sheet(2, n, w, L, (u, v) => {
    const p = c.getPoint(v), t = c.getTangent(v), a = (u - 0.5) * w, lift = Math.max(0, Math.sin(v * L * 5) * 0.5 + Math.sin(v * L * 11 + 1) * 0.3) * 0.03;
    return [p.x - t.z * a, 0.006 + lift + (u - 0.5) * lift, p.z + t.x * a, 0.85 + lift * 5];
  });
  k.put(terry(k, col), g);
}
export function tissueRoll(k, x, y, z, ry = 0, lying = true) {
  k.at(x, y + (lying ? 0.055 : 0), z, ry, () => { k.cyl(terry(k, '#f2f0ea'), 0.055, 0.1, 0, lying ? -0.05 : 0, 0, { seg: 12 }); k.cyl(k.c('#8a6a48', 'matte'), 0.022, 0.102, 0, (lying ? -0.05 : 0) - 0.001, 0, { seg: 8 }); }, 1, 0, lying ? Math.PI / 2 : 0);
}
