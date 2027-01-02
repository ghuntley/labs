// Turns the boxes, slabs and sheets of a level into one merged mesh per material.
import * as THREE from './three.js';
import { material, useMaterial, surfaced } from './materials.js';
import { RELIEF } from './relief.js';
import { shellOf, FAR } from '../shell.js';
import { TILES } from './baked.js';

const C = new THREE.Color();
const UNIT = new Set(['pane', 'canvas', 'win']);

class Buf {
  constructor(m) { this.m = m; this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.edge = []; this.shell = []; this.tile = m === 'facade' ? 4 : TILES[m] || 2; }
  v(x, y, z, nx, ny, nz, u, w, ao = 1, e, sh) {
    if (e) this.edge.push(...e); else this.edge.push(FAR, FAR, FAR, FAR);
    if (sh) this.shell.push(...sh); else this.shell.push(0, 0, 9, 0);
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, w); this.c.push(C.r, C.g, C.b, ao);
    return this.p.length / 3 - 1;
  }
  // Four corners counter-clockwise seen from outside.
  uvOf(q, n) { const t = this.tile; return Math.abs(n[1]) > 0.7 ? [q[0] / t, -q[2] / t] : Math.abs(n[0]) > 0.7 ? [-q[2] * Math.sign(n[0]) / t, q[1] / t] : [q[0] * (n[2] < 0 ? -1 : 1) / t, q[1] / t]; }
  face(a, b, c, d, n, ao0 = 1, ao1 = 1, unit = false, cut) {
    const t = this.tile, ax = Math.abs(n[0]), ay = Math.abs(n[1]);
    const uv = (q, k) => (unit ? [[0, 0], [1, 0], [1, 1], [0, 1]][k] : ay > 0.7 ? [q[0] / t, -q[2] / t] : ax > 0.7 ? [-q[2] * Math.sign(n[0]) / t, q[1] / t] : [q[0] * (n[2] < 0 ? -1 : 1) / t, q[1] / t]);
    const o = this.p.length / 3;
    const Q = [a, b, c, d], T = Q.map((q, k) => uv(q, k));
    let E = null;
    if (cut) {
      const us = T.map(t => t[0]), vs = T.map(t => t[1]), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
      // which sides of the texture rectangle are open edges of the solid
      const open = [0, 1, 2, 3].map(() => false);
      for (let k = 0; k < 4; k++) {
        if (!cut.open[k]) continue;
        const [s0, t0] = T[k], [s1, t1] = T[(k + 1) % 4], near = (m, o) => Math.abs(m - o) < 1e-5;
        if (near(s0, s1)) open[near(s0, u0) ? 0 : 2] = true; else open[near(t0, v0) ? 1 : 3] = true;
      }
      E = T.map(([u, w]) => [open[0] ? u - u0 : FAR, open[1] ? w - v0 : FAR, open[2] ? u1 - u : FAR, open[3] ? v1 - w : FAR]);
    }
    Q.forEach((q, k) => { const [u, w] = T[k]; this.v(q[0], q[1], q[2], n[0], n[1], n[2], u, w, k < 2 ? ao0 : ao1, E?.[k], cut && [cut.depth / t, 0, q[1] - cut.foot, cut.size]); });
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  box(A, B, g, solid) {
    const [x0, y0, z0] = A, [x1, y1, z1] = B, dim = [x1 - x0, y1 - y0, z1 - z0];
    const lo = g.ao ?? (y1 - y0 > 1.5 && y1 - y0 < 8 ? 0.72 : 1);
    const F = [
      [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], lo, 1],
      g.all && [[[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], lo, 1],
      [[[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], lo, 1],
      [[[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], lo, 1],
      [[[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], 1, 1],
      (y0 > -0.5 || g.all) && [[[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], 0.8, 0.8],
    ].filter(Boolean);
    if (!solid) { for (const [q, n, a0, a1] of F) this.face(...q, n, a0, a1); return; }
    const thin = Math.min(...dim), deep = (RELIEF[this.m] || 0) >= 0.02;
    // micro-bevels; deep relief keeps a sharp edge for parallax mapping to cut
    const bev = !deep && thin >= 0.04 && Math.max(...dim) < 400 ? Math.min(0.025, thin * 0.12) : 0;
    const near = solid.near(g);
    const ctr = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    const isOpen = (p, q, n) => {
      const ax = [0, 1, 2].find(i => !n[i] && Math.abs(p[i] - q[i]) < 1e-6); if (ax === undefined) return false;
      const out = Math.sign(p[ax] - ctr[ax]), al = [0, 1, 2].find(i => !n[i] && i !== ax), na = n.findIndex(v => v);
      for (const f of [0.15, 0.5, 0.85]) {
        const s = [0, 0, 0]; s[al] = p[al] + (q[al] - p[al]) * f; s[ax] = p[ax] + out * 0.02; s[na] = p[na] - n[na] * Math.min(0.02, dim[na] / 2);
        if (near.some(o => s[0] > o.a[0] && s[0] < o.b[0] && s[1] > o.a[1] && s[1] < o.b[1] && s[2] > o.a[2] && s[2] < o.b[2])) return false;
      }
      return true;
    };
    const inset = (p, n) => p.map((v, i) => (n[i] ? v : v + (v > ctr[i] ? -bev : bev)));
    const strips = new Set();
    for (const [q, n, a0, a1] of F) {
      const na = n.findIndex(v => v), sides = [0, 1, 2].filter(i => i !== na).map(i => dim[i]);
      const open = q.map((p, k) => isOpen(p, q[(k + 1) % 4], n));
      const cut = { open, depth: Math.min(dim[na] * 0.4, Math.min(...sides) * 0.3), foot: Math.max(y0, Math.min(0, y1)), size: Math.min(...sides) };
      if (!bev) { this.face(...q, n, a0, a1, false, cut); continue; }
      const r = q.map(p => inset(p, n));
      this.face(...r, n, a0, a1, false, cut);
      for (let k = 0; k < 4; k++) {
        const p0 = q[k], p1 = q[(k + 1) % 4], ax = [0, 1, 2].find(i => !n[i] && Math.abs(p0[i] - p1[i]) < 1e-6), sg = Math.sign(p0[ax] - ctr[ax]);
        const key = [na * 2 + (n[na] > 0 ? 1 : 0), ax * 2 + (sg > 0 ? 1 : 0)].sort().join(); if (strips.has(key)) continue; strips.add(key);
        const m = [0, 0, 0]; m[ax] = sg;
        const o0 = inset(p0, m), o1 = inset(p1, m), bn = n.map((v, i) => (v + m[i]) * Math.SQRT1_2);
        this.quad(o0, o1, r[(k + 1) % 4], r[k], bn, k === 0 ? a0 : (a0 + a1) / 2, [0, 0, (p0[1] + p1[1]) / 2 - cut.foot, -1]);
      }
    }
    if (bev) for (const sx of [0, 1]) for (const sy of [0, 1]) for (const sz of [0, 1]) {
      const c = [sx ? x1 : x0, sy ? y1 : y0, sz ? z1 : z0], d = [sx ? 1 : -1, sy ? 1 : -1, sz ? 1 : -1], bn = d.map(v => v / Math.sqrt(3));
      const P3 = [0, 1, 2].map(i => { const n = [0, 0, 0]; n[i] = d[i]; return inset(c, n); });
      this.tri(P3, bn, [0, 0, c[1] - y0, -1]);
    }
  }
  // Faces wound to agree with their normal.
  quad(a, b, c, d, n, ao, sh) {
    const o = this.p.length / 3;
    for (const q of [a, b, c, d]) { const [u, w] = this.uvOf(q, n); this.v(q[0], q[1], q[2], n[0], n[1], n[2], u, w, ao, null, sh); }
    if (facing(a, b, c, n)) this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); else this.i.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  tri([a, b, c], n, sh) {
    const o = this.p.length / 3;
    for (const q of [a, b, c]) { const [u, w] = this.uvOf(q, n); this.v(q[0], q[1], q[2], n[0], n[1], n[2], u, w, 1, null, sh); }
    if (facing(a, b, c, n)) this.i.push(o, o + 1, o + 2); else this.i.push(o, o + 2, o + 1);
  }
  // Curved and irregular shapes get their shell worked out from the mesh.
  shape(f, g) {
    const v0 = this.p.length / 3, i0 = this.i.length; f.call(this, g);
    if (!surfaced(this.m)) return;
    const { edge, shell } = shellOf(this.p.slice(v0 * 3), this.n.slice(v0 * 3), this.uv.slice(v0 * 2), this.i.slice(i0).map(i => i - v0));
    for (let i = 0; i < edge.length; i++) { this.edge[v0 * 4 + i] = edge[i]; this.shell[v0 * 4 + i] = shell[i]; }
    if (g.t === 'cyl') for (let i = v0; i < this.p.length / 3; i++) if (this.n[i * 3 + 1] > 0.99) this.shell[i * 4] = 0.002 / this.tile;
    if (g.t === 'rock') for (let i = v0; i < this.p.length / 3; i++) { this.shell[i * 4] = Math.max(this.shell[i * 4], 0.05); this.shell[i * 4 + 1] = Math.min(this.shell[i * 4 + 1], 0.25 * this.tile); this.shell[i * 4 + 2] = 9; }
  }
  cyl(g) {
    const n = g.n || 16, r2 = g.r2 ?? g.r, o = this.p.length / 3, t = this.tile, reps = Math.max(1, Math.round(2 * Math.PI * g.r / t));
    const sl = (g.r - r2) / g.h, l = Math.hypot(1, sl);
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      this.v(g.x + cx * g.r, g.y, g.z + cz * g.r, cx / l, sl / l, cz / l, i / n * reps, 0, 0.85);
      this.v(g.x + cx * r2, g.y + g.h, g.z + cz * r2, cx / l, sl / l, cz / l, i / n * reps, g.h / t);
      if (i < n) { const k = o + i * 2; this.i.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    }
    const c = this.v(g.x, g.y + g.h, g.z, 0, 1, 0, 0, 0);
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; this.v(g.x + Math.cos(a) * r2, g.y + g.h, g.z + Math.sin(a) * r2, 0, 1, 0, Math.cos(a) * r2 / t, Math.sin(a) * r2 / t); if (i < n) this.i.push(c, c + i + 2, c + i + 1); }
  }
  slab(g) {
    let pts = g.pts.map(p => new THREE.Vector2(p[0], p[1]));
    if (THREE.ShapeUtils.isClockWise(pts)) pts = pts.reverse();
    const tris = THREE.ShapeUtils.triangulateShape(pts, []), t = this.tile, z0 = Math.min(g.z0, g.z1), z1 = Math.max(g.z0, g.z1);
    const o = this.p.length / 3;
    for (const p of pts) this.v(p.x, p.y, z1, 0, 0, 1, p.x / t, p.y / t, g.ao ?? 1);
    for (const [a, b, c] of tris) this.i.push(o + a, o + b, o + c);
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy); if (l < 1e-5) continue;
      const nx = dy / l, ny = -dx / l, k = this.p.length / 3;
      this.v(a.x, a.y, z1, nx, ny, 0, run / t, z1 / t); this.v(a.x, a.y, z0, nx, ny, 0, run / t, z0 / t);
      this.v(b.x, b.y, z0, nx, ny, 0, (run + l) / t, z0 / t); this.v(b.x, b.y, z1, nx, ny, 0, (run + l) / t, z1 / t);
      this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); run += l;
    }
  }
  // A rough rock face: a grid over x and y pushed about in z.
  rock(g) {
    const nx = Math.ceil((g.x1 - g.x0) / (g.step || 1)), ny = Math.ceil((g.y1 - g.y0) / (g.step || 1)), t = this.tile, o = this.p.length / 3;
    const P = (i, j) => { const x = g.x0 + (g.x1 - g.x0) * i / nx, y = g.y0 + (g.y1 - g.y0) * j / ny; return g.f(x, y, i / nx, j / ny); };
    const G = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) G.push(P(i, j));
    const at = (i, j) => G[Math.max(0, Math.min(ny, j)) * (nx + 1) + Math.max(0, Math.min(nx, i))];
    const A = new THREE.Vector3(), B = new THREE.Vector3();
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const p = at(i, j), l = at(i - 1, j), r = at(i + 1, j), d = at(i, j - 1), u = at(i, j + 1);
      A.set(r[0] - l[0], r[1] - l[1], r[2] - l[2]); B.set(u[0] - d[0], u[1] - d[1], u[2] - d[2]); A.cross(B).normalize();
      this.v(p[0], p[1], p[2], A.x, A.y, A.z, (g.x0 + (g.x1 - g.x0) * i / nx + (g.uo || 0)) / t, (g.y0 + (g.y1 - g.y0) * j / ny) / t, p[3] ?? 1);
      if (i < nx && j < ny) { const k = o + j * (nx + 1) + i; this.i.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
    }
  }
}

const facing = (a, b, c, n) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] > 0; };
const NOCAST = new Set(['glow', 'lamp', 'glass', 'clear', 'pane', 'win', 'section']);

export async function buildGeo(list) {
  const bufs = new Map();
  const boxes = list.filter(g => g.t === 'box' && !NOCAST.has(g.m) || g.m === 'section');
  const solid = { near: g => boxes.filter(o => o !== g && o.a[0] < g.b[0] + 0.05 && o.b[0] > g.a[0] - 0.05 && o.a[1] < g.b[1] + 0.05 && o.b[1] > g.a[1] - 0.05 && o.a[2] < g.b[2] + 0.05 && o.b[2] > g.a[2] - 0.05) };
  for (const g of list) {
    const key = g.m + (g.nocast ? '!' : '');
    let b = bufs.get(key); if (!b) bufs.set(key, b = new Buf(g.m));
    C.set(g.c ?? 0xffffff); if (g.k) C.multiplyScalar(g.k);
    if (g.t === 'box') b.box(g.a, g.b, g, surfaced(g.m) ? solid : null);
    else if (g.t === 'quad') { const x0 = g.x - g.w / 2, x1 = g.x + g.w / 2; b.face([x0, g.y, g.z], [x1, g.y, g.z], [x1, g.y + g.h, g.z], [x0, g.y + g.h, g.z], [0, 0, 1], 1, 1, UNIT.has(g.m)); if (g.m === 'win') { const k = (g.shop ? 2 : 0) + 4 * (Math.abs(Math.round(g.x * 7.3 + g.y * 3.1)) % 16); for (let i = 8; i > 0; i -= 2) b.uv[b.uv.length - i] += k; } }
    else if (g.t === 'sheet') b.face([g.x0, g.y, g.z1], [g.x1, g.y, g.z1], [g.x1, g.y, g.z0], [g.x0, g.y, g.z0], [0, 1, 0], 1, 1, false, { open: [], depth: 0.05, foot: g.y, size: Math.min(g.x1 - g.x0, g.z1 - g.z0) });
    else if (g.t === 'cyl') b.shape(b.cyl, g);
    else if (g.t === 'slab') b.shape(b.slab, g);
    else if (g.t === 'cyl') for (let i = v0; i < this.p.length / 3; i++) if (this.n[i * 3 + 1] > 0.99) this.shell[i * 4] = 0.002 / this.tile;
    if (g.t === 'rock') b.shape(b.rock, g);
  }
  return Promise.all([...bufs].map(async ([key, b]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 4));
    if (surfaced(b.m)) { geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(b.edge, 4)); geo.setAttribute('aShell', new THREE.Float32BufferAttribute(b.shell, 4)); }
    geo.setIndex(b.i); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, useMaterial(await material(b.m)));
    mesh.castShadow = !NOCAST.has(b.m) && !key.endsWith('!'); mesh.receiveShadow = !NOCAST.has(b.m);
    mesh.matrixAutoUpdate = false; mesh.userData.own = true;
    return mesh;
  }));
}
