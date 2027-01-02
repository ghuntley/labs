// Geometry helpers. Every result carries UVs in metres, so library surfaces map onto it directly.
//   R.geo.box(w, h, d, bevel) · cyl · lathe · extrude · moulding · trim · panel · slab · tube · stairs · arch · column · merge · place · at
import * as THREE from '../../vendor/three.js';

const done = g => { g.userData.metres = true; return g; };

// Collects flat-shaded or smooth quads into one geometry.
export class Builder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.color = null; }
  get count() { return this.p.length / 3; }
  vert(p, n, u, v, c = this.color) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(u, v); if (c) this.c.push(c[0], c[1], c[2]); return this.count - 1; }
  // a b c d counter-clockwise seen from the front
  quad(a, b, c, d, uvs) {
    const n = norm(cross(sub(b, a), sub(d, a))), len = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
    const w = len(a, b), h = len(a, d), t = uvs || [[0, 0], [w, 0], [w, h], [0, h]];
    const k = this.vert(a, n, ...t[0]); this.vert(b, n, ...t[1]); this.vert(c, n, ...t[2]); this.vert(d, n, ...t[3]);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return this;
  }
  tri(a, b, c, uvs = [[0, 0], [1, 0], [0, 1]]) { const n = norm(cross(sub(b, a), sub(c, a))), k = this.vert(a, n, ...uvs[0]); this.vert(b, n, ...uvs[1]); this.vert(c, n, ...uvs[2]); this.i.push(k, k + 1, k + 2); return this; }
  // Appends another geometry, transformed by a Matrix4.
  add(g, m, c = this.color) {
    const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, C = g.attributes.color, base = this.count;
    const v = new THREE.Vector3(), nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      if (N) { v.fromBufferAttribute(N, i); if (nm) v.applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); } else this.n.push(0, 1, 0);
      this.uv.push(T ? T.getX(i) : 0, T ? T.getY(i) : 0);
      if (c || C || this.c.length) { while (this.c.length < (base + i) * 3) this.c.push(1, 1, 1); const k = c || [1, 1, 1]; this.c.push(k[0] * (C ? C.getX(i) : 1), k[1] * (C ? C.getY(i) : 1), k[2] * (C ? C.getZ(i) : 1)); }
    }
    const flip = m && m.determinant() < 0, I = g.index ? g.index.array : null, n = I ? I.length : P.count;
    for (let i = 0; i < n; i += 3) { const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, d = I ? I[i + 2] : i + 2; flip ? this.i.push(base + a, base + d, base + b) : this.i.push(base + a, base + b, base + d); }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c.length) { while (this.c.length < this.p.length) this.c.push(1, 1, 1); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); }
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return done(g);
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Box-projected metre UVs.
export function metreUV(g, k = 1, off = [0, 0, 0]) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) + off[0], y = P.getY(i) + off[1], z = P.getZ(i) + off[2], nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    let u, v; if (ay >= ax && ay >= az) { u = x; v = ny > 0 ? -z : z; } else if (ax >= az) { u = nx > 0 ? -z : z; v = y; } else { u = nz > 0 ? x : -x; v = y; }
    uv[i * 2] = u * k; uv[i * 2 + 1] = v * k;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return done(g);
}

// A box centred on the origin with rounded edges. bevel 0 gives sharp edges (best for clipped relief).
// o: { seg, base: true puts the origin at the bottom }
export function box(w, h, d, bevel = 0.01, o = {}) {
  const r = Math.min(bevel, Math.min(w, h, d) * 0.45);
  let g;
  if (r <= 1e-4) g = new THREE.BoxGeometry(w, h, d);
  else {
    const seg = o.seg ?? (r > 0.03 ? 3 : r > 0.008 ? 2 : 1), half = [w / 2, h / 2, d / 2], B = new Builder();
    // sample positions along each axis: the rounded band at both ends
    const ticks = a => { const t = []; for (let i = 0; i <= seg; i++) t.push(-half[a] + r - r * Math.tan((1 - i / seg) * Math.PI / 4)); return [...t, ...t.map(v => -v).reverse()]; };
    const T = [ticks(0), ticks(1), ticks(2)];
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
      const ua = (a + 1) % 3, va = (a + 2) % 3, base = B.count, nu = T[ua].length, nv = T[va].length;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const p = [0, 0, 0]; p[a] = s * half[a]; p[ua] = T[ua][i]; p[va] = T[va][j];
        const c = p.map((v, k) => Math.max(-half[k] + r, Math.min(half[k] - r, v))), n = norm(sub(p, c));
        B.vert([c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], n, 0, 0);
      }
      for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const q = base + j * nu + i; if (s > 0) B.i.push(q, q + 1, q + nu + 1, q, q + nu + 1, q + nu); else B.i.push(q, q + nu + 1, q + 1, q, q + nu, q + nu + 1); }
    }
    g = B.build();
    // UVs follow the face, not the bent normal, so that they stay continuous over the bevel
    const P = g.attributes.position, uv = g.attributes.uv; let k = 0; const per = T.map(t => t.length);
    for (let a = 0; a < 3; a++) for (const s of [1, -1]) for (let i = 0; i < per[(a + 1) % 3] * per[(a + 2) % 3]; i++, k++) {
      const x = P.getX(k), y = P.getY(k), z = P.getZ(k);
      if (a === 0) uv.setXY(k, -z * s, y); else if (a === 1) uv.setXY(k, x, -z * s); else uv.setXY(k, x * s, y);
    }
  }
  if (r <= 1e-4) metreUV(g);
  if (o.base) g.translate(0, h / 2, 0);
  return done(g);
}

// Surface of revolution about Y from [[radius, y], ...], bottom to top.
export function lathe(profile, seg = 24, o = {}) {
  const pts = profile.map(p => new THREE.Vector2(Math.max(0, p[0]), p[1]));
  const g = new THREE.LatheGeometry(pts, seg, o.start || 0, o.arc || Math.PI * 2);
  const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const R = Math.max(...pts.map(p => p.x)), uv = g.attributes.uv, n = pts.length;
  for (let i = 0; i <= seg; i++) for (let j = 0; j < n; j++) uv.setXY(i * n + j, (i / seg) * (o.arc || Math.PI * 2) * R, len[j]);
  return done(g);
}
// Upright cylinder standing on y = 0, with softened rims.
export function cyl(r, h, o = {}) {
  const r2 = o.top ?? r, b = Math.min(o.bevel ?? Math.min(0.01, r * 0.2, h * 0.2), h / 2), seg = o.seg || Math.max(8, Math.min(48, Math.round(r * 60)));
  const pr = o.open ? [[r, 0], [r2, h]] : b > 0 ? [[0, 0], [r - b, 0], [r, b], [r2, h - b], [Math.max(0, r2 - b), h], [0, h]] : [[0, 0], [r, 0], [r, 0], [r2, h], [r2, h], [0, h]];
  const g = lathe(pr, seg); if (o.center) g.translate(0, -h / 2, 0); return g;
}
export function sphere(r, seg = 16, o = {}) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1)), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r, uv.getY(i) * Math.PI * r);
  if (o.scale) g.scale(...o.scale); return done(g);
}
export function torus(r, t, seg = 24, o = {}) {
  const g = new THREE.TorusGeometry(r, t, o.sides || 8, seg, o.arc || Math.PI * 2), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r, uv.getY(i) * Math.PI * 2 * t);
  return done(g);
}
// Flat rectangle in XY facing +Z (or lying flat facing +Y with { flat: true }).
export function plane(w, h, o = {}) {
  const g = new THREE.PlaneGeometry(w, h, o.sx || 1, o.sy || 1), uv = g.attributes.uv;
  if (!o.fit) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  if (o.flat) g.rotateX(-Math.PI / 2);
  return o.fit ? g : done(g);
}

// Extrudes an outline [[x, y], ...] along +Z by `depth`.
export function extrude(outline, depth, o = {}) {
  const shape = Array.isArray(outline) ? new THREE.Shape(outline.map(p => new THREE.Vector2(p[0], p[1]))) : outline;
  for (const hole of o.holes || []) shape.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(p[0], p[1]))));
  const b = o.bevel ?? 0;
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-4, depth - 2 * b), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: o.seg || 2, curveSegments: o.curve || 12 });
  g.translate(0, 0, b + (o.center ? -depth / 2 : 0));
  return done(g); // ExtrudeGeometry UVs are already in shape units
}
export function roundRect(w, h, r, n = 4) {
  const pts = [], c = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]];
  for (const [x, y, q] of c) for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return pts;
}

// Moulding profiles as [out, up] in a unit square, running from the wall at the bottom round to the wall at the top.
const arc = (cx, cy, r, a0, a1, n = 5) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
export const PROFILES = {
  flat: [[0, 0], [1, 0], [1, 1], [0, 1]],
  chamfer: [[0, 0], [0.8, 0], [1, 0.1], [1, 0.9], [0.8, 1], [0, 1]],
  base: [[0, 0], [1, 0], [1, 0.7], [0.8, 0.78], [0.75, 0.86], [0.5, 0.9], [0.4, 1], [0, 1]],
  crown: [[0, 0], [0.15, 0], [0.15, 0.1], [0.25, 0.15], [0.3, 0.3], [0.42, 0.5], [0.6, 0.65], [0.8, 0.75], [0.85, 0.85], [1, 0.88], [1, 1], [0, 1]],
  ogee: [[0, 0], [0.3, 0], [0.35, 0.1], [0.6, 0.2], [0.7, 0.35], [0.72, 0.5], [0.85, 0.65], [1, 0.75], [1, 0.9], [0.9, 1], [0, 1]],
  round: [[0, 0], ...arc(0, 0.5, 0.5, -90, 90, 8).map(([x, y]) => [x * 2, y]), [0, 1]],
  bead: [[0, 0], [0.5, 0], ...arc(0.5, 0.5, 0.5, -90, 90, 8).slice(1, -1), [0.5, 1], [0, 1]],
  rail: [[0, 0], [0.4, 0.05], [0.6, 0.25], [1, 0.4], [1, 0.65], [0.7, 0.8], [0.6, 1], [0, 1]],
  casing: [[0, 0], [0.6, 0], [0.7, 0.1], [0.7, 0.6], [0.85, 0.7], [1, 0.85], [1, 1], [0, 1]],
  step: [[0, 0], [0.4, 0], [0.4, 0.33], [0.7, 0.33], [0.7, 0.66], [1, 0.66], [1, 1], [0, 1]],
  cornice: [[0, 0], [0.2, 0], [0.2, 0.15], [0.35, 0.2], [0.4, 0.4], [0.55, 0.55], [0.9, 0.6], [0.9, 0.8], [1, 0.85], [1, 1], [0, 1]],
};

// Sweeps a profile along a path of [x, y, z] points. The profile projects to the right of the direction of travel
// (walking toward +X it projects toward +Z); `flip` swaps sides.
// o: { w (projection), h (height), closed, up, flip, profile }
export function moulding(path, profile = 'crown', o = {}) {
  const pr = (typeof profile === 'string' ? PROFILES[profile] || PROFILES.flat : profile).map(([a, b]) => [a * (o.w ?? 0.1) * (o.flip ? -1 : 1), b * (o.h ?? 0.15)]);
  const up = new THREE.Vector3(...(o.up || [0, 1, 0])), P = path.map(p => new THREE.Vector3(p[0], p[1] ?? 0, p[2] ?? 0));
  if (o.closed) P.push(P[0].clone());
  const n = P.length, B = new Builder();
  const dirs = []; for (let i = 0; i < n - 1; i++) dirs.push(P[i + 1].clone().sub(P[i]).normalize());
  const side = d => new THREE.Vector3().crossVectors(d, up).normalize();
  const frames = P.map((p, i) => {
    const a = dirs[i - 1] || (o.closed ? dirs[n - 2] : dirs[0]), b = dirs[i] || (o.closed ? dirs[0] : dirs[n - 2]);
    const s = side(a).add(side(b)).normalize(), m = 1 / Math.max(0.3, s.dot(side(a)));
    return { s, m, u: new THREE.Vector3().crossVectors(s, b).normalize() };
  });
  const run = [0]; for (let i = 1; i < n; i++) run.push(run[i - 1] + P[i].distanceTo(P[i - 1]));
  const pl = [0]; for (let i = 1; i < pr.length; i++) pl.push(pl[i - 1] + Math.hypot(pr[i][0] - pr[i - 1][0], pr[i][1] - pr[i - 1][1]));
  const at = (i, k) => { const f = frames[i], [a, b] = pr[k]; return [P[i].x + f.s.x * a * f.m + f.u.x * b, P[i].y + f.s.y * a * f.m + f.u.y * b, P[i].z + f.s.z * a * f.m + f.u.z * b]; };
  const sg = o.flip ? -1 : 1;
  // 2D normals per profile segment, smoothed across gentle corners
  const sn = []; for (let k = 0; k < pr.length - 1; k++) { const dx = pr[k + 1][0] - pr[k][0], dy = pr[k + 1][1] - pr[k][1], l = Math.hypot(dx, dy) || 1; sn.push([dy / l * sg, -dx / l * sg]); }
  const vn = (k, j) => { const a = sn[k], b = sn[j]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.75) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  for (let i = 0; i < n - 1; i++) {
    const s = side(dirs[i]), u = new THREE.Vector3().crossVectors(s, dirs[i]).normalize();
    const N3 = q => [s.x * q[0] + u.x * q[1], s.y * q[0] + u.y * q[1], s.z * q[0] + u.z * q[1]];
    for (let k = 0; k < pr.length - 1; k++) {
      if (pl[k + 1] - pl[k] < 1e-6) continue;
      const n0 = N3(vn(k, k - 1)), n1 = N3(vn(k, k + 1));
      const a = B.vert(at(i, k), n0, run[i], pl[k]); B.vert(at(i + 1, k), n0, run[i + 1], pl[k]); B.vert(at(i + 1, k + 1), n1, run[i + 1], pl[k + 1]); B.vert(at(i, k + 1), n1, run[i], pl[k + 1]);
      // choose winding from the normal
      const g = cross(sub(at(i + 1, k), at(i, k)), sub(at(i, k + 1), at(i, k)));
      if (g[0] * n0[0] + g[1] * n0[1] + g[2] * n0[2] >= 0) B.i.push(a, a + 1, a + 2, a, a + 2, a + 3); else B.i.push(a, a + 2, a + 1, a, a + 3, a + 2);
    }
  }
  if (!o.closed && o.caps !== false) {
    const tris = THREE.ShapeUtils.triangulateShape(pr.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const [i, d] of [[0, dirs[0].clone().negate()], [n - 1, dirs[n - 2]]]) for (const t of tris) {
      const q = t.map(k => at(i, k)), g = cross(sub(q[1], q[0]), sub(q[2], q[0])), nn = [d.x, d.y, d.z];
      const a = B.vert(q[0], nn, pr[t[0]][0], pr[t[0]][1]); B.vert(q[1], nn, pr[t[1]][0], pr[t[1]][1]); B.vert(q[2], nn, pr[t[2]][0], pr[t[2]][1]);
      if (g[0] * d.x + g[1] * d.y + g[2] * d.z >= 0) B.i.push(a, a + 1, a + 2); else B.i.push(a, a + 2, a + 1);
    }
  }
  return B.build();
}
// A straight run of trim along X, centred, standing against a wall at z = 0 and projecting toward +Z.
export function trim(len, profile = 'base', o = {}) { return moulding([[-len / 2, 0, 0], [len / 2, 0, 0]], profile, o); }
// A rectangular frame of moulding in the XY plane, projecting toward +Z (picture frames, door casings, wall panels).
export function frame(w, h, profile = 'casing', o = {}) {
  const t = o.t ?? 0.06, x = w / 2 - t, y = h / 2 - t;
  const path = o.open ? [[-x, -h / 2, 0], [-x, y, 0], [x, y, 0], [x, -h / 2, 0]] : [[-x, -y, 0], [-x, y, 0], [x, y, 0], [x, -y, 0]];
  return moulding(path, profile, { w: t, h: o.d ?? t * 0.4, closed: !o.open, up: [0, 0, 1], flip: true });
}

// A wall panel in XY facing +Z: a backing slab with a grid of raised or recessed fields and real seams.
// o: { cols, rows, gap, depth, raise, style: 'raised'|'flat'|'slats'|'frame', margin }
export function panel(w, h, o = {}) {
  const B = new Builder(), d = o.depth ?? 0.03, gap = o.gap ?? 0.012, style = o.style || 'raised', m = o.margin ?? (style === 'flat' || style === 'slats' ? 0 : 0.08);
  const cols = o.cols || (style === 'slats' ? Math.max(1, Math.round(w / 0.1)) : Math.max(1, Math.round(w / 0.8))), rows = o.rows || 1, raise = o.raise ?? 0.015;
  const put = (g, x, y, z) => B.add(g, new THREE.Matrix4().makeTranslation(x, y, z));
  if (o.back !== false) put(box(w, h, d, 0.004), 0, 0, d / 2);
  const cw = (w - 2 * m - gap * (cols - 1)) / cols, ch = (h - 2 * m - gap * (rows - 1)) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + m + cw / 2 + i * (cw + gap), y = -h / 2 + m + ch / 2 + j * (ch + gap);
    if (style === 'frame' || style === 'raised') put(frame(cw, ch, 'ogee', { t: Math.min(0.05, cw * 0.15), d: raise }), x, y, d);
    if (style === 'raised') put(box(cw * 0.72, ch - cw * 0.28, raise * 1.4, Math.min(raise, 0.02), { seg: 1 }), x, y, d + raise * 0.5);
    if (style === 'flat' || style === 'slats') put(box(cw, ch, raise, Math.min(0.006, raise / 2)), x, y, d + raise / 2);
  }
  return metreUV(B.build());
}

// A floor or wall slab split into tiles with grooves between them. Lies in XZ with its top at y = 0.
export function slab(w, d, o = {}) {
  const t = o.tile ?? 1, [tw, td] = Array.isArray(t) ? t : [t, t], gap = o.gap ?? 0.01, th = o.thick ?? 0.05, B = new Builder();
  const nx = Math.max(1, Math.round(w / tw)), nz = Math.max(1, Math.round(d / td)), cw = w / nx, cd = d / nz;
  const g = box(cw - gap, th, cd - gap, o.bevel ?? Math.min(0.008, gap));
  let s = o.seed || 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const k = 1 - (o.vary ?? 0.08) * rnd(), start = B.count;
    B.add(g, new THREE.Matrix4().makeTranslation(-w / 2 + (i + 0.5) * cw, -th / 2 - (o.jitter || 0) * rnd(), -d / 2 + (j + 0.5) * cd), o.vary === 0 ? null : [k, k, k]);
    const ou = rnd() * 3, ov = rnd() * 3; for (let v = start; v < B.count; v++) { B.uv[v * 2] += ou; B.uv[v * 2 + 1] += ov; }
  }
  return B.build();
}

export function tube(points, r, o = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.tension ?? 0.5), len = curve.getLength();
  const g = new THREE.TubeGeometry(curve, o.seg || Math.max(4, Math.ceil(len / (o.step || Math.max(0.05, r * 3)))), r, o.sides || 8, !!o.closed), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * Math.PI * 2 * r);
  return done(g);
}

// Steps rising toward -Z from the origin.
export function stairs(w, rise, run, n = Math.max(1, Math.round(rise / 0.17))) {
  const B = new Builder(), sh = rise / n, sd = run / n;
  for (let i = 0; i < n; i++) { B.add(box(w, sh * (i + 1), sd, 0.005), new THREE.Matrix4().makeTranslation(0, sh * (i + 1) / 2, -sd * (i + 0.5))); B.add(box(w + 0.01, 0.03, sd + 0.03, 0.01), new THREE.Matrix4().makeTranslation(0, sh * (i + 1) - 0.015, -sd * (i + 0.5) + 0.015)); }
  return metreUV(B.build());
}
// A wall in XY (base at y = 0) pierced by an arched opening.
export function arch(w, h, depth, ow = w * 0.6, oh = h * 0.8, o = {}) {
  const r = ow / 2, spring = oh - r, s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(-r, 0); s.lineTo(-r, spring); s.absarc(0, spring, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  return extrude(s, depth, { bevel: o.bevel ?? 0.01, center: true, curve: 16 });
}
// A classical column standing on y = 0.
export function column(r, h, o = {}) {
  const B = new Builder(), b = r * 1.35;
  B.add(box(b * 2, r * 0.4, b * 2, 0.01), new THREE.Matrix4().makeTranslation(0, r * 0.2, 0));
  B.add(lathe([[r * 1.3, r * 0.4], [r * 1.32, r * 0.5], [r * 1.2, r * 0.62], [r * 1.08, r * 0.66], [r * 1.12, r * 0.75], [r, r * 0.85], [r, h * 0.4], [r * 0.88, h - r * 0.9], [r * 0.95, h - r * 0.85], [r * 0.9, h - r * 0.78], [r * 1.05, h - r * 0.6], [r * 1.3, h - r * 0.35]], o.seg || 32));
  B.add(box(b * 2, r * 0.35, b * 2, 0.01), new THREE.Matrix4().makeTranslation(0, h - r * 0.175, 0));
  return B.build();
}
// Hanging cloth with folds, in XY, top edge at y = 0.
export function drape(w, h, o = {}) {
  const folds = o.folds || Math.max(3, Math.round(w / 0.18)), g = new THREE.PlaneGeometry(w, h, folds * 6, 8), P = g.attributes.position, uv = g.attributes.uv, amp = o.amp ?? 0.05;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), t = 0.5 - y / h; P.setZ(i, Math.sin((x / w) * folds * Math.PI * 2 + Math.sin(x * 7) * 0.8) * amp * (0.6 + 0.4 * t)); P.setY(i, y - h / 2); uv.setXY(i, uv.getX(i) * w * 1.3, uv.getY(i) * h); }
  g.computeVertexNormals(); return done(g);
}

// Transform helpers. place(g, [x,y,z], ry | [rx,ry,rz], scale) edits g in place and returns it.
export function matrix(pos = [0, 0, 0], rot = 0, s = 1) {
  const e = typeof rot === 'number' ? new THREE.Euler(0, rot, 0) : new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ');
  return new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(e), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
}
export function place(g, pos, rot = 0, s = 1) { g.applyMatrix4(matrix(pos, rot, s)); return g; }
export function paint(g, c) {
  const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
export function merge(list) { const B = new Builder(); for (const g of list) if (g) Array.isArray(g) ? B.add(g[0], g[1]?.isMatrix4 ? g[1] : matrix(...(g[1] || [])), g[2]) : B.add(g); return B.build(); }

// Gathers static pieces per material and emits one mesh each.
//   const k = R.geo.kit(); k.add(geo, material, [x,y,z], rotY); root.add(k.build());
export function kit() {
  const bins = new Map(); let stack = [new THREE.Matrix4()];
  const K = {
    add(g, mat, pos, rot = 0, s = 1, c) { if (!bins.has(mat)) bins.set(mat, new Builder()); const m = stack[stack.length - 1].clone().multiply(pos?.isMatrix4 ? pos : matrix(pos, rot, s)); bins.get(mat).add(g, m, c ? (k => [k.r, k.g, k.b])(new THREE.Color(c)) : null); return K; },
    box(mat, w, h, d, x, y, z, o = {}) { return K.add(box(w, h, d, o.bevel ?? 0.01), mat, [x, o.center ? y : y + h / 2, z], o.rot || 0); },
    push(pos, rot = 0, s = 1) { stack.push(stack[stack.length - 1].clone().multiply(matrix(pos, rot, s))); return K; },
    pop() { if (stack.length > 1) stack.pop(); return K; },
    build(o = {}) {
      const grp = new THREE.Group();
      for (const [mat, B] of bins) { const m = new THREE.Mesh(B.build(), mat); m.castShadow = o.shadow ?? !mat.userData?.noShadow; m.receiveShadow = true; grp.add(m); }
      bins.clear(); return grp;
    },
  };
  return K;
}
