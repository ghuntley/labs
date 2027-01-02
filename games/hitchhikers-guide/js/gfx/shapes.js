// Geometry for the plain shapes a layout is built from: bevelled boxes, drums, domes and tubes.
import * as THREE from './three.js';
import { hasEdges, reliefOf } from './materials.js';
import { faceEdges, FAR, JOINED } from '../edges.js';
import { fbm } from '../util.js';

export const toColor = t => (t === undefined ? null : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t));
const FLAT = new Set(['pane', 'screen', 'rug', 'chalk', 'globe']);

export function paint(g, tint, ao) {
  const c = toColor(tint) || new THREE.Color(1, 1, 1), p = g.attributes.position, n = p.count, col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = ao ? ao(p.getX(i), p.getY(i), p.getZ(i)) : 1; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}
export function edges(g, mat, o) {
  if (!hasEdges(mat)) return g;
  const a = g.attributes;
  g.setAttribute('aEdge', new THREE.BufferAttribute(o === false ? new Float32Array(a.position.count * 4).fill(FAR + JOINED) : faceEdges(a.position.array, a.normal.array, a.uv.array, g.index.array, o), 4));
  return g;
}
export function flipInside(g) {
  const idx = g.index.array, n = g.attributes.normal;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  g.clearGroups();
  return g;
}
function build(P, N, T, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  return g;
}

// A box whose twelve edges are chamfered, with normals that roll smoothly over each chamfer.
export function bevelBox(w, h, d, b, rows = 1, uvOf) {
  const H = [w / 2, h / 2, d / 2], P = [], N = [], T = [], I = [];
  const vert = (p, n, ax) => { P.push(...p); N.push(...n); T.push(...uvOf(p, ax)); return P.length / 3 - 1; };
  const quad = (a, c, e, f, out) => {
    const A = a * 3, C = c * 3, E = e * 3;
    const ux = P[C] - P[A], uy = P[C + 1] - P[A + 1], uz = P[C + 2] - P[A + 2], vx = P[E] - P[A], vy = P[E + 1] - P[A + 1], vz = P[E + 2] - P[A + 2];
    const dot = (uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2];
    if (f === undefined) { if (dot > 0) I.push(a, c, e); else I.push(a, e, c); return; }
    if (dot > 0) I.push(a, c, e, a, e, f); else I.push(a, e, c, a, f, e);
  };
  const unit = (ax, s) => { const n = [0, 0, 0]; n[ax] = s; return n; };
  const corner = (sg, ax) => sg.map((s, k) => s * (k === ax ? H[k] : H[k] - b));
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, n = unit(ax, s), R = v === 1 ? rows : 1, C = u === 1 ? rows : 1, grid = [];
    for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) {
      const p = [0, 0, 0]; p[ax] = s * H[ax]; p[u] = (i / C * 2 - 1) * (H[u] - b); p[v] = (j / R * 2 - 1) * (H[v] - b); grid.push(vert(p, n, ax));
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const k = j * (C + 1) + i; quad(grid[k], grid[k + 1], grid[k + C + 2], grid[k + C + 1], n); }
  }
  if (b > 0) {
    for (let ax = 0; ax < 3; ax++) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, at = e => { const sg = [0, 0, 0]; sg[ax] = e; sg[u] = s1; sg[v] = s2; return sg; };
      const out = [0, 0, 0]; out[u] = s1; out[v] = s2;
      quad(vert(corner(at(-1), u), unit(u, s1), u), vert(corner(at(1), u), unit(u, s1), u), vert(corner(at(1), v), unit(v, s2), u), vert(corner(at(-1), v), unit(v, s2), u), out);
    }
    for (let k = 0; k < 8; k++) {
      const sg = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
      quad(...[0, 1, 2].map(ax => vert(corner(sg, ax), unit(ax, sg[ax]), 0)), undefined, sg);
    }
  }
  return build(P, N, T, I);
}

export function primGeometry(it, fine = true) {
  let g; const tile = it.tile || 3, flat = FLAT.has(it.m), deep = reliefOf(it.m) >= 0.015;
  if (it.prim === 'box') {
    const tall = it.h > 1.5 && !it.rx && !it.rz, small = Math.min(it.w, it.h, it.d);
    const cut = !it.shell && deep;
    const b = it.bevel ?? (!fine || flat || cut || small < 0.03 || it.m === 'glow' ? 0 : Math.min(it.shell ? 0.012 : 0.025, small * 0.2));
    const ox = it.ry ? 0 : it.x, oz = it.ry ? 0 : it.z;
    const uvOf = flat ? (p, ax) => (ax === 0 ? [p[2] / it.d + 0.5, p[1] / it.h + 0.5] : ax === 1 ? [p[0] / it.w + 0.5, p[2] / it.d + 0.5] : [p[0] / it.w + 0.5, p[1] / it.h + 0.5])
      : (p, ax) => (ax === 0 ? [(p[2] + oz) / tile, (p[1] + it.y) / tile] : ax === 1 ? [(p[0] + ox) / tile, (p[2] + oz) / tile] : [(p[0] + ox) / tile, (p[1] + it.y) / tile]);
    g = bevelBox(it.w, it.h, it.d, b, tall ? 4 : 1, uvOf);
    edges(g, it.m, { cut, floor: 0.05 - it.y });
    return paint(g, it.tint, tall ? (x, y) => { const u = (y + it.h / 2) / it.h; return 0.62 + 0.38 * Math.min(1, u * 4) - (u > 0.99 ? 0.25 : 0); } : null);
  }
  if (it.prim === 'cyl') {
    const n = fine ? it.n : Math.max(6, Math.round(it.n * 0.6));
    if (!it.open && !it.arc && fine && it.r > 0.05 && it.h > 0.05 && !deep && it.m !== 'glow' && it.r2 > 0.05) {
      // turned drum with softened rims
      const b = Math.min(0.03, it.h * 0.2, it.r * 0.15), y0 = -it.h / 2, y1 = it.h / 2;
      g = new THREE.LatheGeometry([[0, y0], [it.r - b, y0], [it.r, y0 + b], [it.r2, y1 - b], [it.r2 - b, y1], [0, y1]].map(([r, y]) => new THREE.Vector2(r, y)), n);
      const uv = g.attributes.uv, p = g.attributes.position, circ = Math.max(1, Math.round(Math.PI * 2 * it.r / tile));
      for (let i = 0; i < uv.count; i++) { const k = i % 6; if (k === 0 || k === 5) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, (p.getY(i) - y0) / tile); }
    } else {
      g = new THREE.CylinderGeometry(it.r2, it.r, it.h, n, 1, !!it.open, it.from || 0, it.arc || Math.PI * 2);
      const uv = g.attributes.uv, p = g.attributes.position, nn = g.attributes.normal, circ = Math.max(1, Math.round((it.arc || Math.PI * 2) * it.r / tile));
      for (let i = 0; i < uv.count; i++) { if (Math.abs(nn.getY(i)) > 0.9) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * it.h / tile); }
      if (it.open) flipInside(g);
    }
    edges(g, it.m, false);
    return paint(g, it.tint);
  }
  if (it.prim === 'ring') {
    g = new THREE.TorusGeometry(it.r, it.t, fine ? 8 : 5, fine ? 64 : 32, it.arc || Math.PI * 2);
    if (!it.up) g.rotateX(Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(it.r * 6 / tile)), uv.getY(i) * 0.5);
    edges(g, it.m, false);
    return paint(g, it.tint);
  }
  const seg = it.seg || (it.r < 0.3 ? 12 : it.r > 20 ? 64 : 32), s2 = fine ? seg : Math.max(8, seg >> 1);
  g = new THREE.SphereGeometry(it.r, s2, Math.max(6, s2 >> 1), 0, Math.PI * 2, 0, it.half ? Math.PI / 2 : Math.PI);
  if (it.bump) {
    const p = g.attributes.position, f = 2.2 / it.r;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (fbm(x * f + y * f * 0.7, z * f - y * f * 0.4, 11, 3) - 0.5) * it.bump; p.setXYZ(i, x * k, y * k, z * k); }
    g.computeVertexNormals();
  }
  g.scale(it.sx, it.sy, it.sz);
  const uv = g.attributes.uv, rep = Math.max(1, Math.round(it.r * 6.28 / tile));
  if (!flat) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rep, uv.getY(i) * Math.max(1, Math.round(rep * (it.half ? 0.25 : 0.5) * it.sy)));
  if (it.inside) flipInside(g);
  edges(g, it.m, false);
  return paint(g, it.tint);
}

// A tube swept along a list of points, seen from inside or out.
export function tube(pts, r, { n = 24, mat, tint, tile = 4, inside = true, arc = Math.PI * 2, from = 0, squash = 1, bump = 0, ao } = {}) {
  const P = [], N = [], T = [], I = [], circ = Math.max(1, Math.round((r[0] ?? r) * arc / tile)), sg = inside ? -1 : 1;
  let len = 0;
  pts.forEach((c, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    if (i) len += Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const f = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const side = new THREE.Vector3().crossVectors(f, Math.abs(f.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, f);
    const R = typeof r === 'number' ? r : r[i];
    for (let j = 0; j <= n; j++) {
      const an = from + j / n * arc, cs = Math.cos(an), sn = Math.sin(an);
      const k = bump ? 1 + (fbm(len * 0.15 + cs * 1.5, sn * 1.5 + len * 0.05, 5, 3) - 0.5) * bump : 1;
      const dx = side.x * cs + up.x * sn, dy = side.y * cs + up.y * sn, dz = side.z * cs + up.z * sn;
      P.push(c[0] + (side.x * cs + up.x * sn * squash) * R * k, c[1] + (side.y * cs + up.y * sn * squash) * R * k, c[2] + (side.z * cs + up.z * sn * squash) * R * k);
      N.push(dx * sg, dy * sg, dz * sg); T.push(j / n * circ, len / tile);
    }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * (n + 1) + j, b = a + 1, c = a + n + 1, d = c + 1;
    if (inside) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
  }
  const g = build(P, N, T, I);
  if (bump) g.computeVertexNormals();
  edges(g, mat, false);
  return paint(g, tint, ao);
}
