// Modelling helpers for interiors, working in the current frame of a batch.
import * as THREE from '../three.js';
import { plain, surf } from '../materials.js';
import { budget } from './budget.js';

export const PI = Math.PI, H = PI / 2;
export const P = (c, r = 0.6, m = 0) => plain(c, r, m);
export const G = (c, k = 2) => plain(c, 0.5, 0, k);
export const seg = (n, min = 4) => Math.max(min, Math.round(n * budget().seg));
export const fine = () => budget().fine;

// Shared finishes. Scanned where the library has a fitting scan.
export const M = {
  walnut: ['wood', { color: 0x8a5a38, desat: 0.6, alb: 0.09, rough: 0.7, grime: 0.02, macro: 0.08 }],
  oak: ['wood', { color: 0xb08860, desat: 0.6, alb: 0.17, rough: 0.75, grime: 0.02, macro: 0.08 }],
  ebony: ['wood', { color: 0x6a4a38, desat: 0.6, alb: 0.05, rough: 0.6, grime: 0.02, macro: 0.06 }],
  pine: ['pine', { desat: 0.4, alb: 0.16, grime: 0.05, macro: 0.1 }],
  marble: ['marble', { desat: 0.7, alb: 0.42, grime: 0.02, macro: 0.05 }],
  stone: ['stone', { desat: 0.6, alb: 0.18, grime: 0.08 }],
  brick: ['brick', { desat: 0.3, alb: 0.12, grime: 0.05 }],
  gilt: ['marble', { color: 0xffc060, desat: 1, alb: 0.75, metal: 0.9, rough: 0.6, grime: 0, macro: 0.1 }],
  steel: ['concrete', { color: 0x9aa0a8, desat: 1, alb: 0.22, metal: 0.6, rough: 0.6, macro: 0.08, grime: 0.05, seam: 0 }],
  conc: ['concrete', { color: 0xd8d4cc, desat: 1, alb: 0.2, macro: 0.15, grime: 0.08, seam: 0 }],
  leather: ['leather', { desat: 0.3, alb: 0.06 }],
};
export const cloth = (c, a = 0.25) => ['cloth', { color: c, desat: 1, alb: a, grime: 0, macro: 0.08, relief: 0.002 }];
export const paint = (c, a = 0.4) => ['plaster', { color: c, desat: 1, alb: a, grime: 0.01, macro: 0.03, bump: 0.2, relief: 0.001 }];
export const brass = () => P(0xb08a48, 0.35, 1), iron = () => P(0x2a2a2c, 0.5, 0.8), chrome = () => P(0xb8bcc0, 0.25, 1), black = () => P(0x161616, 0.5), cream = () => P(0xd8d0bc, 0.6);

// A box whose UVs run in its own frame, so grain follows the piece.
const cache = new Map();
export function geo(pos, idx, uv) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv || new Array(pos.length / 3 * 2).fill(0), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// Grid surface f(u, v) -> [x, y, z].
export function grid(b, mat, f, nu, nv, o = {}) {
  const pos = [], uv = [], idx = [], su = o.su || 1, sv = o.sv || 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    pos.push(...f(i / nu, j / nv)); uv.push(i / nu * su, j / nv * sv);
    if (i < nu && j < nv) { const k = j * (nu + 1) + i; o.back ? idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2) : idx.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  }
  b.add(geo(pos, idx, uv), mat, { uv: 'keep', relief: 0.3, ...o });
}
// Turned profile [[r, y], ...] around the y axis.
export function lathe(b, mat, prof, x = 0, y = 0, z = 0, o = {}) {
  const n = o.n || seg(20, 8), g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.0005), h)), n);
  if (o.sx || o.sz) g.scale(o.sx || 1, 1, o.sz || 1);
  if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); if (o.ry) g.rotateY(o.ry);
  g.translate(x, y, z); b.add(g, mat, { relief: 0.2, ...o });
}
export function ball(b, mat, r, x, y, z, o = {}) {
  const n = o.n || seg(14, 6), g = new THREE.SphereGeometry(r, n, Math.max(4, n >> 1));
  g.scale(o.sx || 1, o.sy || 1, o.sz || 1); if (o.ry) g.rotateY(o.ry); g.translate(x, y, z); b.add(g, mat, { relief: 0.2, ...o });
}
export function ring(b, mat, R, r, x, y, z, o = {}) {
  const g = new THREE.TorusGeometry(R, r, o.m || 6, o.n || seg(24, 10), o.arc || PI * 2);
  if (o.flat) g.rotateX(H); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); if (o.ry) g.rotateY(o.ry);
  g.translate(x, y, z); b.add(g, mat, { relief: 0, ...o });
}
// Disc or cylinder lying along z (or x), centred.
export function cylz(b, mat, r, len, x, y, z, o = {}) {
  const g = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.n || seg(16, 8), 1, !!o.open);
  o.ax === 'x' ? g.rotateZ(H) : g.rotateX(H); g.translate(x, y, z); b.add(g, mat, { relief: 0.2, ...o });
}
// Tube through points.
export function tube(b, mat, pts, r, o = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.tension ?? 0.5);
  b.add(new THREE.TubeGeometry(c, o.n || seg(Math.max(6, pts.length * 5), 4), r, o.m || (fine() > 1 ? 6 : 4), !!o.closed), mat, { relief: 0, ...o });
}
// Sagging cable.
export function cable(b, a, c, sag = 0.3, r = 0.012, mat = black(), n = 6) {
  const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * PI) * sag, a[2] + (c[2] - a[2]) * t]); }
  tube(b, mat, pts, r, { n: n * 2, m: 4 });
}
// Soft rounded box (cushions, mattresses, casings), base at y.
export function soft(b, mat, w, h, d, x = 0, y = 0, z = 0, o = {}) {
  const r = Math.min(o.r ?? Math.min(w, h, d) * 0.3, w / 2, h / 2, d / 2), n = o.n || (fine() > 1 ? 4 : fine() ? 3 : 1);
  if (n < 2) return b.box(mat, w, h, d, x, y, z, o);
  const key = `${n}`; let g = cache.get(key);
  if (!g) { g = new THREE.BoxGeometry(2, 2, 2, n, n, n); cache.set(key, g); }
  g = g.clone(); const A = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), half = [w / 2, h / 2, d / 2], puff = o.puff || 0;
  for (let i = 0; i < A.count; i++) {
    v.fromBufferAttribute(A, i); const q = [v.x, v.y, v.z];
    // pull the grid toward the edges so the rounding gets the vertices
    const s = q.map(t => Math.sign(t) * Math.pow(Math.abs(t), 0.6));
    const dir = new THREE.Vector3(...s.map(t => Math.sign(t) * Math.max(0, (Math.abs(t) - 0.4) / 0.6)));
    const L = dir.length() || 1; dir.divideScalar(L);
    const out = [0, 1, 2].map(k => { const inner = half[k] - r; const core = Math.max(-1, Math.min(1, s[k] / 0.4)) * inner; return core + dir.getComponent(k) * r; });
    if (puff) out[1] += Math.sign(q[1]) * puff * (1 - q[0] * q[0]) * (1 - q[2] * q[2]) * Math.abs(q[1]);
    A.setXYZ(i, ...out); N.setXYZ(i, dir.x, dir.y, dir.z);
  }
  if (o.rx || o.ry || o.rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')));
  g.translate(x, y + h / 2, z); b.add(g, mat, { relief: 0.2, ...o });
}
// Moulding: profile [[out, up], ...] swept along x from -len/2 to len/2, projecting toward +z.
export function mould(b, mat, prof, len, x = 0, y = 0, z = 0, o = {}) {
  const pts = prof.map(([a, c]) => [a, c]);
  b.prism(mat, pts, len, x, y, z, { ...o, ry: -H });
}
// Rectangular frame of moulding around an opening w x h centred at (x, y), facing +z.
export function frame(b, mat, w, h, t, d, x, y, z, o = {}) {
  const prof = o.prof || (fine() ? [[0, 0.3], [0.15, 0.7], [0.35, 0.6], [0.7, 1], [0.9, 0.9], [1, 0]] : [[0, 1], [1, 1], [1, 0]]);
  const pos = [], idx = [], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let s = 0; s < 4; s++) {
    const A = C[s], B = C[(s + 1) % 4];
    for (let i = 0; i < prof.length - 1; i++) {
      const k = pos.length / 3;
      for (const [c, [u, v]] of [[A, prof[i]], [B, prof[i]], [B, prof[i + 1]], [A, prof[i + 1]]]) pos.push(x + c[0] * (w / 2 + u * t), y + c[1] * (h / 2 + u * t), z + v * d);
      idx.push(k, k + 3, k + 2, k, k + 2, k + 1);
    }
  }
  b.add(geo(pos, idx), mat, { relief: 0, ...o });
}
// Arch outline: returns points of an opening w wide springing at y0.
export function archPts(w, rise, n = 12, kind = 'round') {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = t * 2 - 1; let y;
    if (kind === 'point') { const a = Math.abs(u); y = Math.sqrt(Math.max(0, 1 - ((a + 0.6) / 1.6) ** 2)) / Math.sqrt(1 - (0.6 / 1.6) ** 2); }
    else if (kind === 'ogee') { const a = Math.abs(u); y = Math.pow(Math.cos(a * H), 1.4) * 0.6 + Math.sqrt(Math.max(0, 1 - a * a)) * 0.4; }
    else y = Math.sqrt(Math.max(0, 1 - u * u));
    pts.push([u * w / 2, y * rise]);
  }
  return pts;
}
// Spandrel filling the space above an arch up to `top`.
export function spandrel(b, mat, w, rise, top, d, x, y, z, o = {}) {
  const a = archPts(w, rise, o.n || seg(16, 8), o.kind);
  b.prism(mat, [...a, [w / 2, top], [-w / 2, top]], d, x, y, z, o);
}
// Band following an arch.
export function archivolt(b, mat, w, rise, t, d, x, y, z, o = {}) {
  const n = o.n || seg(16, 8), a = archPts(w, rise, n, o.kind), c = archPts(w + 2 * t, rise + t, n, o.kind).reverse();
  b.prism(mat, [...a, ...c], d, x, y, z, o);
}
// Hanging cloth with irregular folds, gathered by `tie` (0..1) at height `tieAt`.
export function curtain(b, mat, w, h, x, y, z, o = {}) {
  const folds = o.folds || Math.max(3, Math.round(w / 0.22)), nu = fine() ? folds * (fine() > 1 ? 6 : 4) : folds * 2, nv = fine() > 1 ? 8 : 3, amp = o.amp ?? 0.06, ph = o.ph || x * 3.1 + z;
  const f = (u, v, side) => {
    let k = 1, off = 0;
    if (o.tie) { const g = Math.exp(-(((v - (o.tieAt ?? 0.35)) / 0.22) ** 2)); k = 1 - o.tie * g; off = (o.side || 1) * (1 - k) * w / 2; }
    const a = u * folds * PI * 2 + Math.sin(u * 7 + ph) * 0.8;
    const zz = (Math.sin(a) + 0.35 * Math.sin(a * 2.3 + ph)) * amp * (0.7 + 0.5 * (1 - v)) / Math.sqrt(k);
    return [x + off + (u - 0.5) * w * k, y + v * h + (o.scallop ? o.scallop * (1 - v) * Math.cos((u - 0.5) * PI) : 0), z + zz + side * 0.006];
  };
  grid(b, mat, (u, v) => f(u, v, 1), nu, nv, { su: w, sv: h, relief: 0, ...o.m });
  if (o.two) grid(b, mat, (u, v) => f(u, v, -1), nu, nv, { su: w, sv: h, relief: 0, back: true, ...o.m });
}
export const at = (b, x, y, z, ry, fn, s = 1) => b.at(x, y, z, ry, fn, s);
export { THREE, surf };
