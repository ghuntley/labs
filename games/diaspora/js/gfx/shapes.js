// Geometry made at run time: bevelled blocks, rounded drums and the soft shadows beneath things.
import * as THREE from './three.js';
import { faceRects } from './edges.js';
import { wears } from './materials.js';

export const toColor = t => (t === undefined || t === null ? null : t.isColor ? t.clone() : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t));

export function paint(g, tint, ao) {
  const c = toColor(tint) || new THREE.Color(1, 1, 1), p = g.attributes.position, n = p.count, col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = ao ? ao(p.getX(i), p.getY(i), p.getZ(i)) : 1; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  if (!g.index) g.setIndex([...Array(n).keys()]);
  return g;
}
// Give a mesh the face extents that edge wear needs.
export function finish(g, mat) {
  if (wears(mat) && !g.attributes.rect) g.setAttribute('rect', new THREE.BufferAttribute(faceRects(g.attributes.position.array, g.attributes.normal.array, g.attributes.uv.array, g.index.array), 4));
  return g;
}
export function flipInside(g) {
  const idx = g.index.array, n = g.attributes.normal;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  g.clearGroups();
  return g;
}

// A box whose edges are rounded off, so that every edge catches a line of light.
export function bevelBox(w, h, d, b = Math.min(0.04, Math.min(w, h, d) * 0.12), tile = 3, o = [0, 0, 0]) {
  const half = [w / 2, h / 2, d / 2], P = [], N = [], T = [], I = [];
  b = Math.max(0, Math.min(b, ...half.map(v => v * 0.5)));
  const inner = half.map(v => v - b);
  // samples across one face: the rounded rim on each side and the flat middle
  const cuts = ax => (b > 0.001 ? [-half[ax], -inner[ax] - b * 0.42, -inner[ax], inner[ax], inner[ax] + b * 0.42, half[ax]] : [-half[ax], half[ax]]);
  for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, cu = cuts(u), cv = cuts(v), base = P.length / 3, n = cu.length;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = [0, 0, 0]; q[ax] = s * half[ax]; q[u] = cu[i]; q[v] = cv[j];
      const c = q.map((x, k) => Math.max(-inner[k], Math.min(inner[k], x)));
      let nr = q.map((x, k) => x - c[k]); const l = Math.hypot(...nr);
      if (l < 1e-6) { nr = [0, 0, 0]; nr[ax] = s; } else nr = nr.map(x => x / l);
      const p = b > 0.001 ? c.map((x, k) => x + nr[k] * b) : q;
      P.push(...p); N.push(...nr);
      const W = [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
      if (ax === 0) T.push(-s * W[2] / tile, W[1] / tile); else if (ax === 1) T.push(W[0] / tile, -s * W[2] / tile); else T.push(s * W[0] / tile, W[1] / tile);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = base + j * n + i, e = a + 1, f = a + n, g = f + 1;
      if (s > 0) I.push(a, e, g, a, g, f); else I.push(a, g, e, a, f, g);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  g.setIndex(I);
  return g;
}

// A drum with chamfered rims.
export function bevelCyl(r, r2, h, n = 32, tile = 3) {
  const b = Math.min(0.04, h * 0.15, Math.min(r, r2 || r) * 0.15), y = h / 2;
  const prof = [[0, -y], [r - b, -y], [r, -y + b], [r2, y - b], [Math.max(0, r2 - b), y], [0, y]].map(([a, c]) => new THREE.Vector2(a, c));
  const g = new THREE.LatheGeometry(prof, n), uv = g.attributes.uv, p = g.attributes.position, nr = g.attributes.normal, circ = Math.max(1, Math.round(Math.PI * 2 * r / tile));
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(nr.getY(i)) > 0.9) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, p.getY(i) / tile);
  }
  return g;
}

export function primGeometry(it) {
  let g; const tile = it.tile || 3;
  if (it.prim === 'box') {
    g = bevelBox(it.w, it.h, it.d, undefined, tile, [it.x, it.y, it.z]);
    paint(g, it.tint, it.h > 1.5 ? (x, y) => 0.7 + 0.3 * Math.min(1, (y + it.h / 2) / 1.2) : null);
  } else if (it.prim === 'cyl') {
    if (it.open || it.arc) {
      g = new THREE.CylinderGeometry(it.r2, it.r, it.h, it.n, 1, !!it.open, 0, it.arc || Math.PI * 2);
      const uv = g.attributes.uv, circ = Math.max(1, Math.round(Math.PI * 2 * it.r / tile));
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * it.h / tile);
      if (it.open) flipInside(g);
    } else g = bevelCyl(it.r, it.r2, it.h, it.n, tile);
    paint(g, it.tint);
  } else {
    g = new THREE.SphereGeometry(it.r, 40, 20, 0, Math.PI * 2, 0, it.half ? Math.PI / 2 : Math.PI);
    g.scale(it.sx, it.sy, it.sz);
    const uv = g.attributes.uv, k = Math.max(1, Math.round(it.r * 6.28 / tile));
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k * 0.5);
    if (it.inside) flipInside(g);
    paint(g, it.tint);
  }
  return finish(g, it.m);
}

// Join several painted geometries into one.
export function merge(list) {
  let nv = 0, ni = 0;
  for (const g of list) { if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); nv += g.attributes.position.count; ni += g.index.count; }
  const out = new THREE.BufferGeometry(), rect = list.some(g => g.attributes.rect);
  const A = { position: [3], normal: [3], uv: [2], color: [4], ...(rect ? { rect: [4] } : {}) };
  for (const k in A) A[k].push(new Float32Array(nv * A[k][0]));
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let ov = 0, oi = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    for (const k in A) { const a = g.attributes[k]; if (a) A[k][1].set(a.array, ov * A[k][0]); else if (k === 'color') A[k][1].fill(1, ov * 4, (ov + n) * 4); }
    for (let i = 0; i < g.index.count; i++) I[oi + i] = g.index.array[i] + ov;
    ov += n; oi += g.index.count; g.dispose();
  }
  for (const k in A) out.setAttribute(k, new THREE.BufferAttribute(A[k][1], A[k][0]));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}
// A rod between two points, for frames and wires.
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0);
export function rod(a, b, r, tint, n = 6) {
  _a.set(...a); _b.set(...b); const len = _a.distanceTo(_b);
  const g = paint(new THREE.CylinderGeometry(r, r, len, n, 1, true), tint);
  _q.setFromUnitVectors(_up, _b.clone().sub(_a).normalize());
  g.applyQuaternion(_q); g.translate((_a.x + _b.x) / 2, (_a.y + _b.y) / 2, (_a.z + _b.z) / 2);
  return g;
}
export const ball = (p, r, tint, n = 12) => paint(new THREE.SphereGeometry(r, n, Math.max(4, n >> 1)), tint).translate(...p);
