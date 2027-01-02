// Geometry builder. 32-byte vertices: pos f32x3, normal+sway i8x4, uv f32x2, tint+ao u8x4, material u8x4.
import { MATS, carves, seamId } from './mats.js';
import { SHELL, FAR, FLAT_FACE, CURVED, CUTS, SOLID, BUILT, depthByte, flatDepth, roundDepth, roundCuts, analyse } from './shell.js';

export const FLAT = 255, ATLAS = 250, CUTOUT = 251, WATER = 252, GROUND = 240, PANE = 241, STONE = 242, FACADE = 243;
const cache = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = cache.get(c);
  if (!v) { const n = parseInt(c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1), 16); v = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; cache.set(c, v); }
  return v;
}

export class Mesh {
  constructor(cap = 1024) {
    this.alloc(cap); this.n = 0; this.idx = []; this.cut = [];
    this.M = null; this.stack = []; this.ao = 1; this.sw = 0; this.isCut = false;
    this.set(null);
  }
  alloc(cap) {
    const b = new ArrayBuffer(cap * 32);
    if (this.buf) new Uint8Array(b).set(new Uint8Array(this.buf));
    this.buf = b; this.cap = cap; this.f = new Float32Array(b); this.i8 = new Int8Array(b); this.u8 = new Uint8Array(b);
    if (this.shell) this.growShell();
  }
  // ---- what the surface shader knows of each face's edges and bend (see shell.js)
  // Record it from here on. wear: how used the place is. built: walls and floors rather than things.
  shaped(wear = 0.4, built = false) {
    this.wear = Math.round(wear * 255); this.built = built ? BUILT : 0; this.seam = 0;
    if (!this.shell) this.growShell();
    return this;
  }
  growShell() {
    const b = new ArrayBuffer(this.cap * SHELL), K = new Uint8Array(b), from = this.shell ? this.shell.byteLength : 0;
    if (this.shell) K.set(this.sk);
    for (let i = from; i < K.length; i += SHELL) { K[i + 17] = 255; K[i + 19] = this.wear; }
    this.shell = b; this.sf = new Float32Array(b); this.sk = K;
  }
  // The wear and seam pattern given to what follows.
  age(wear, seam) { this.wear = Math.round(Math.min(1, Math.max(0, wear)) * 255); this.seam = seam ? seamId(seam) : 0; return this; }
  get layer() { return this.mat === STONE || this.mat === FACADE ? this.rough : this.mat; }
  edge(v, a, b, c, d, mode, depth, r = this.seam) {
    const i = v * 5, j = v * SHELL + 16, S = this.sf, K = this.sk;
    S[i] = a; S[i + 1] = b; S[i + 2] = c; S[i + 3] = d; K[j] = mode | this.built; K[j + 1] = depthByte(depth); K[j + 2] = r; K[j + 3] = this.wear;
  }
  // Mark the vertices of a quad just made by quad() as a face with outer edges.
  // sides: bit 1 start of e1, 2 end of e1, 4 start of e2, 8 end of e2. thick: how deep the body behind it is.
  rim(base, l1, l2, sides, thick, s1 = 1, s2 = 1, cut = true) {
    if (!this.shell || !sides || (this.emis && this.mat !== FACADE)) return this;
    const sc = this.M ? Math.hypot(this.M[0], this.M[1], this.M[2]) : 1; l1 *= sc; l2 *= sc;
    const depth = flatDepth(thick * sc, Math.min(l1, l2));
    const mode = FLAT_FACE | (cut && depth > 0.006 && carves(this.layer) ? CUTS | SOLID : 0);
    for (let j = 0; j <= s2; j++) for (let i = 0; i <= s1; i++) {
      const a = l1 * i / s1, b = l2 * j / s2;
      this.edge(base + j * (s1 + 1) + i, sides & 1 ? a : FAR, sides & 2 ? l1 - a : FAR, sides & 4 ? b : FAR, sides & 8 ? l2 - b : FAR, mode, depth);
    }
    return this;
  }
  // The same for four corners given in turn around the face, starting at the origin of e1.
  rim4(base, l1, l2, sides, thick, cut = true) {
    if (!this.shell || !sides) return this;
    const depth = flatDepth(thick, Math.min(l1, l2)), mode = FLAT_FACE | (cut && depth > 0.006 && carves(this.layer) ? CUTS | SOLID : 0);
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([i, j], k) => this.edge(base + k, sides & 1 ? l1 * i : FAR, sides & 2 ? l1 * (1 - i) : FAR, sides & 4 ? l2 * j : FAR, sides & 8 ? l2 * (1 - j) : FAR, mode, depth));
    return this;
  }
  bend(v, ax, ay, az, k, share = 0, cut = true) {
    const M = this.M;
    if (M) { const sc = Math.hypot(M[0], M[1], M[2]) || 1; const x = M[0] * ax + M[4] * ay + M[8] * az, y = M[1] * ax + M[5] * ay + M[9] * az, z = M[2] * ax + M[6] * ay + M[10] * az; ax = x / sc; ay = y / sc; az = z / sc; k /= sc; }
    this.edge(v, ax, ay, az, k, CURVED | (cut && carves(this.layer) && roundCuts(k) ? CUTS | SOLID : 0), roundDepth(k), Math.round(share * 255));
  }
  // mat: name in MATS or null for flat colour. For textured materials tint multiplies (white = 1, up to ~1.4).
  set(mat, col, o = {}) {
    const m = mat ? MATS[mat] : null;
    if (mat && !m && typeof mat !== 'number') throw new Error('material ' + mat);
    this.mat = m ? m.id : typeof mat === 'number' ? mat : FLAT;
    this.scale = (o.scale ?? m?.scale ?? 1);
    const c = rgb(col ?? (this.mat === FLAT ? '#808080' : '#ffffff')), g = o.gain ?? 1;
    // stored as sqrt(v/2). Flat: shader halves it, so v = 2*lin. Textured: v multiplies, mid grey is neutral.
    const flat = this.mat === FLAT || this.mat === WATER;
    const enc = v => Math.min(255, Math.round(Math.sqrt(Math.max(0, (col || flat ? v * v * 2 : 1) * g) / 2) * 255));
    this.cr = enc(c[0]); this.cg = enc(c[1]); this.cb = enc(c[2]); this.base = null;
    this.rough = Math.round(255 * (m ? Math.min(1, (o.rough ?? m.rough ?? 1) / 1.6) : (o.rough ?? 0.7)));
    this.metal = Math.round(255 * (o.metal ?? m?.metal ?? 0));
    this.emis = Math.round(255 * Math.sqrt(Math.min(1, (o.emis ?? 0) / 24)));
    this.isCut = this.mat === CUTOUT;
    this.ao = o.ao ?? 1; this.sw = o.sway ?? 0;
    return this;
  }
  // Ground blending `a` into `b`; set this.emis (0..255) per vertex for the mix.
  ground(a, b, col, gain = 1) { this.set(a, col, { gain }); this.mat = GROUND; this.rough = MATS[a].id; this.metal = MATS[b || a].id; this.emis = 0; return this; }
  // Window glass. kind 0 country, 0.3 town, 0.7 a lit room, 0.8 a dark room, 1 stained.
  pane(k = 1, kind = 0) { this.set(null, '#ffffff'); this.mat = PANE; this.cr = this.cg = this.cb = Math.min(255, Math.round(Math.sqrt(k / 2) * 255)); this.metal = Math.round(kind * 255); return this; }
  paneQuad(x0, y0, x1, y1, z) { const a = this.v(x0, y0, z, 0, 0, 1, 0, 0), b = this.v(x1, y0, z, 0, 0, 1, 1, 0), c = this.v(x1, y1, z, 0, 0, 1, 1, 1), d = this.v(x0, y1, z, 0, 0, 1, 0, 1); this.quadI(a, b, c, d); return this; }
  // Stone of the vast places. Light baked per vertex with this.lit(r, g, b).
  stone(mat = 'ash', gloss = 0.2, scale) { this.set(mat, undefined, { scale }); this.mat = STONE; this.rough = MATS[mat].id; this.metal = Math.round(gloss * 255); this.emis = 0; return this.lit(0, 0, 0); }
  lit(r, g, b) { const e = v => Math.min(255, Math.sqrt(Math.max(0, v) / 4) * 255); this.cr = e(r); this.cg = e(g); this.cb = e(b); return this; }
  // A street front. style 0 plain, 1 shops, 2 old town, 3 old town with shops, 4 tower.
  facade(mat, col, style, seed, gain = 1) { this.set(mat, col, { gain }); this.mat = FACADE; this.rough = MATS[mat].id; this.metal = style; this.emis = seed & 255; return this; }
  // Multiply the current colour, for per-vertex shading.
  tone(r, g = r, b = r) { const c = this.base || (this.base = [this.cr, this.cg, this.cb]); this.cr = Math.min(255, c[0] * Math.sqrt(r)); this.cg = Math.min(255, c[1] * Math.sqrt(g)); this.cb = Math.min(255, c[2] * Math.sqrt(b)); return this; }
  // Any flat four-sided face, turned to look along n.
  face(a, b, c, d, n) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const flip = nx * n[0] + ny * n[1] + nz * n[2] < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const i = this.v(a[0], a[1], a[2], nx, ny, nz), j = this.v(b[0], b[1], b[2], nx, ny, nz), k = this.v(c[0], c[1], c[2], nx, ny, nz), q = this.v(d[0], d[1], d[2], nx, ny, nz);
    flip ? this.quadI(i, q, k, j) : this.quadI(i, j, k, q); return this;
  }
  face3(a, b, c, n) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const flip = nx * n[0] + ny * n[1] + nz * n[2] < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const i = this.v(a[0], a[1], a[2], nx, ny, nz), j = this.v(b[0], b[1], b[2], nx, ny, nz), k = this.v(c[0], c[1], c[2], nx, ny, nz);
    flip ? this.tri(i, k, j) : this.tri(i, j, k); return this;
  }
  // A grid surface. f(i, j) returns [x, y, z, nx, ny, nz, u, v] or null to leave a hole.
  grid(ni, nj, f) {
    const ids = new Int32Array((ni + 1) * (nj + 1)).fill(-1);
    for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) { const p = f(i, j); if (p) ids[j * (ni + 1) + i] = this.v(...p); }
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      const k = j * (ni + 1) + i, a = ids[k], b = ids[k + 1], c = ids[k + ni + 2], d = ids[k + ni + 1];
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      const F = this.f, A = a * 8, B = b * 8, C = c * 8, ux = F[B] - F[A], uy = F[B + 1] - F[A + 1], uz = F[B + 2] - F[A + 2], vx = F[C] - F[A], vy = F[C + 1] - F[A + 1], vz = F[C + 2] - F[A + 2], I = this.i8, o = a * 32 + 12;
      const s = (uy * vz - uz * vy) * I[o] + (uz * vx - ux * vz) * I[o + 1] + (ux * vy - uy * vx) * I[o + 2];
      s < 0 ? this.quadI(a, d, c, b) : this.quadI(a, b, c, d);
    }
    return this;
  }
  v(x, y, z, nx, ny, nz, u, w) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    if (u === undefined) {
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), s = 1 / this.scale;
      if (ay > ax && ay > az) { u = x * s; w = z * s; } else if (ax > az) { u = -z * Math.sign(nx) * s; w = -y * s; } else { u = x * Math.sign(nz) * s; w = -y * s; }
    }
    const M = this.M;
    if (M) {
      const X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Z = M[2] * x + M[6] * y + M[10] * z + M[14];
      const a = M[0] * nx + M[4] * ny + M[8] * nz, b = M[1] * nx + M[5] * ny + M[9] * nz, c = M[2] * nx + M[6] * ny + M[10] * nz;
      const l = Math.hypot(a, b, c) || 1; x = X; y = Y; z = Z; nx = a / l; ny = b / l; nz = c / l;
    }
    const i = this.n++, f = i * 8, b = i * 32;
    this.f[f] = x; this.f[f + 1] = y; this.f[f + 2] = z;
    this.i8[b + 12] = nx * 127; this.i8[b + 13] = ny * 127; this.i8[b + 14] = nz * 127; this.i8[b + 15] = this.sw * 127;
    this.f[f + 4] = u; this.f[f + 5] = w;
    const U = this.u8; U[b + 24] = this.cr; U[b + 25] = this.cg; U[b + 26] = this.cb; U[b + 27] = this.ao * 255;
    U[b + 28] = this.mat; U[b + 29] = this.rough; U[b + 30] = this.metal; U[b + 31] = this.emis;
    if (this.shell) { const j = i * SHELL + 16, K = this.sk; K[j] = this.built; K[j + 18] = this.seam; K[j + 19] = this.wear; }
    return i;
  }
  tri(a, b, c) { (this.isCut ? this.cut : this.idx).push(a, b, c); }
  quadI(a, b, c, d) { (this.isCut ? this.cut : this.idx).push(a, b, c, a, c, d); }
  // quad from origin o along edges e1, e2 (counter-clockwise seen from the front)
  quad(o, e1, e2, s1 = 1, s2 = 1, uv) {
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const base = this.n, ao = this.ao;
    for (let j = 0; j <= s2; j++) for (let i = 0; i <= s1; i++) {
      const a = i / s1, b = j / s2, x = o[0] + e1[0] * a + e2[0] * b, y = o[1] + e1[1] * a + e2[1] * b, z = o[2] + e1[2] * a + e2[2] * b;
      if (this.aoFn) this.ao = ao * this.aoFn(x, y, z, nx, ny, nz);
      if (uv) this.v(x, y, z, nx, ny, nz, uv[0] + (uv[2] - uv[0]) * a, uv[3] + (uv[1] - uv[3]) * b); else this.v(x, y, z, nx, ny, nz);
    }
    this.ao = ao;
    for (let j = 0; j < s2; j++) for (let i = 0; i < s1; i++) { const k = base + j * (s1 + 1) + i; this.quadI(k, k + 1, k + s1 + 2, k + s1 + 1); }
    return this;
  }
  // faces bitmask skip: 1 -x 2 +x 4 -y 8 +y 16 -z 32 +z
  box(x0, y0, z0, x1, y1, z1, skip = 4) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    if (this.shell) {
      // each face knows which of its sides turn a corner onto another face of the box.
      // Faces left out rest against a wall or the floor, so the outline may still be cut.
      const has = f => (skip & f ? 0 : 1);
      const side = (f, o, e1, e2, l1, l2, a, b, c, e, t) => { if (skip & f) return; const base = this.n; this.quad(o, e1, e2); this.rim(base, l1, l2, has(a) | has(b) << 1 | has(c) << 2 | has(e) << 3, t); };
      side(32, [x0, y0, z1], [w, 0, 0], [0, h, 0], w, h, 1, 2, 4, 8, d);
      side(16, [x1, y0, z0], [-w, 0, 0], [0, h, 0], w, h, 2, 1, 4, 8, d);
      side(2, [x1, y0, z1], [0, 0, -d], [0, h, 0], d, h, 32, 16, 4, 8, w);
      side(1, [x0, y0, z0], [0, 0, d], [0, h, 0], d, h, 16, 32, 4, 8, w);
      side(8, [x0, y1, z1], [w, 0, 0], [0, 0, -d], w, d, 1, 2, 32, 16, h);
      side(4, [x0, y0, z0], [w, 0, 0], [0, 0, d], w, d, 1, 2, 16, 32, h);
      return this;
    }
    if (!(skip & 32)) this.quad([x0, y0, z1], [w, 0, 0], [0, h, 0]);
    if (!(skip & 16)) this.quad([x1, y0, z0], [-w, 0, 0], [0, h, 0]);
    if (!(skip & 2)) this.quad([x1, y0, z1], [0, 0, -d], [0, h, 0]);
    if (!(skip & 1)) this.quad([x0, y0, z0], [0, 0, d], [0, h, 0]);
    if (!(skip & 8)) this.quad([x0, y1, z1], [w, 0, 0], [0, 0, -d]);
    if (!(skip & 4)) this.quad([x0, y0, z0], [w, 0, 0], [0, 0, d]);
    return this;
  }
  cyl(x, y, z, r0, r1, h, seg = 12, caps = 1) {
    const base = this.n, sl = (r0 - r1) / h, s = 1 / this.scale;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), l = Math.hypot(1, sl);
      this.v(x + c * r0, y, z + n * r0, c / l, sl / l, n / l, -a * r0 * s, -y * s);
      this.v(x + c * r1, y + h, z + n * r1, c / l, sl / l, n / l, -a * r0 * s, -(y + h) * s);
      if (this.shell && r0 > 0 && r1 > 0) { const k = 2 / (r0 + r1); this.bend(base + i * 2, 0, 1, 0, k); this.bend(base + i * 2 + 1, 0, 1, 0, k); }
    }
    for (let i = 0; i < seg; i++) { const k = base + i * 2; this.quadI(k, k + 1, k + 3, k + 2); }
    const cap = (yy, r, d) => { if (r <= 0) return; const c0 = this.v(x, yy, z, 0, d, 0); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; this.v(x + Math.cos(a) * r, yy, z + Math.sin(a) * r, 0, d, 0); } for (let i = 0; i < seg; i++) d > 0 ? this.tri(c0, c0 + 2 + i, c0 + 1 + i) : this.tri(c0, c0 + 1 + i, c0 + 2 + i); };
    if (caps & 1) cap(y + h, r1, 1); if (caps & 2) cap(y, r0, -1);
    return this;
  }
  // revolve a profile [[r,y],...] around y
  lathe(prof, seg = 16, x = 0, y = 0, z = 0, a0 = 0, a1 = Math.PI * 2) {
    const base = this.n, n = prof.length, s = 1 / this.scale; let acc = 0;
    for (let j = 0; j < n; j++) {
      const p = prof[j], pa = prof[Math.max(0, j - 1)], pb = prof[Math.min(n - 1, j + 1)];
      if (j) acc += Math.hypot(p[0] - pa[0], p[1] - pa[1]);
      let dr = pb[0] - pa[0], dy = pb[1] - pa[1]; const l = Math.hypot(dr, dy) || 1; dr /= l; dy /= l;
      for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, c = Math.cos(a), q = Math.sin(a); this.v(x + c * p[0], y + p[1], z + q * p[0], c * dy, -dr, q * dy, -a * Math.max(p[0], 0.2) * s, -acc * s); }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; this.quadI(k, k + seg + 1, k + seg + 2, k + 1); }
    return this;
  }
  sphere(x, y, z, r, seg = 10, sy = 1) {
    const base = this.n, rings = Math.max(4, seg >> 1);
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
      const t = j / rings * Math.PI, a = i / seg * Math.PI * 2, nx = Math.sin(t) * Math.cos(a), ny = -Math.cos(t), nz = Math.sin(t) * Math.sin(a);
      const v = this.v(x + nx * r, y + ny * r * sy, z + nz * r, nx, ny, nz, i / seg, 1 - j / rings);
      if (this.shell) this.bend(v, 0, 1, 0, 1 / r, 1);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; this.quadI(k, k + seg + 1, k + seg + 2, k + 1); }
    return this;
  }
  tube(pts, r, seg = 6) {
    const base = this.n; let up = [0, 1, 0];
    for (let j = 0; j < pts.length; j++) {
      const a = pts[Math.max(0, j - 1)], b = pts[Math.min(pts.length - 1, j + 1)];
      let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; let l = Math.hypot(...t) || 1; t = t.map(v => v / l);
      if (Math.abs(t[0] * up[0] + t[1] * up[1] + t[2] * up[2]) > 0.95) up = [1, 0, 0];
      let s = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; l = Math.hypot(...s); s = s.map(v => v / l);
      up = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
      const rr = Array.isArray(r) ? r[j] : r;
      for (let i = 0; i <= seg; i++) { const g = i / seg * Math.PI * 2, c = Math.cos(g), q = Math.sin(g), n = [s[0] * c + up[0] * q, s[1] * c + up[1] * q, s[2] * c + up[2] * q]; const v = this.v(pts[j][0] + n[0] * rr, pts[j][1] + n[1] * rr, pts[j][2] + n[2] * rr, n[0], n[1], n[2], i / seg, j * 0.3); if (this.shell) this.bend(v, t[0], t[1], t[2], 1 / rr); }
    }
    for (let j = 0; j < pts.length - 1; j++) for (let i = 0; i < seg; i++) { const k = base + j * (seg + 1) + i; this.quadI(k, k + 1, k + seg + 2, k + seg + 1); }
    return this;
  }
  push(m) {
    this.stack.push(this.M);
    if (this.M) { const a = this.M, o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * m[c * 4] + a[4 + r] * m[c * 4 + 1] + a[8 + r] * m[c * 4 + 2] + a[12 + r] * m[c * 4 + 3]; this.M = o; }
    else this.M = m;
    return this;
  }
  at(x, y, z, yaw = 0, s = 1, pitch = 0, roll = 0) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    return this.push([cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr, 0, -cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr, 0, sy * cp, -sp, cy * cp, 0, x, y, z, 1].map((v, i) => (i < 11 ? v * s : v)));
  }
  pop() { this.M = this.stack.pop() ?? null; return this; }

  // Append a packed prop (see props.js) under the current transform.
  add(p, tint, o = {}) {
    const M = this.M || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], base = this.n;
    while (this.n + p.n > this.cap) this.alloc(this.cap * 2);
    const t = tint ? rgb(tint).map(v => v * v * 2) : null, sc = Math.hypot(M[0], M[1], M[2]) || 1, ao = o.ao ?? 1, em = o.emis ?? 1;
    const F = this.f, I = this.i8, U = this.u8, P = p.f, PI = p.i8, PU = p.u8;
    for (let i = 0; i < p.n; i++) {
      const s = i * 8, d = (base + i) * 8, sb = i * 32, db = (base + i) * 32;
      const x = P[s], y = P[s + 1], z = P[s + 2];
      F[d] = M[0] * x + M[4] * y + M[8] * z + M[12]; F[d + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; F[d + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
      const a = PI[sb + 12] / sc, b = PI[sb + 13] / sc, c = PI[sb + 14] / sc;
      I[db + 12] = M[0] * a + M[4] * b + M[8] * c; I[db + 13] = M[1] * a + M[5] * b + M[9] * c; I[db + 14] = M[2] * a + M[6] * b + M[10] * c; I[db + 15] = PI[sb + 15];
      F[d + 4] = P[s + 4]; F[d + 5] = P[s + 5];
      const dyeable = t && (PU[sb + 27] || o.all);
      for (let k = 0; k < 3; k++) U[db + 24 + k] = dyeable ? Math.min(255, PU[sb + 24 + k] * Math.sqrt(t[k])) : PU[sb + 24 + k];
      U[db + 27] = p.ao[i] * ao;
      U[db + 28] = PU[sb + 28]; U[db + 29] = PU[sb + 29]; U[db + 30] = PU[sb + 30]; U[db + 31] = Math.min(255, PU[sb + 31] * Math.sqrt(em));
      if (o.unlit && PU[sb + 31]) { U[db + 24] = 34; U[db + 25] = 40; U[db + 26] = 46; U[db + 29] = 25; U[db + 30] = 80; U[db + 31] = 0; } // lamps off by day
    }
    this.n += p.n;
    if (this.shell) this.addShell(p, base, M, sc);
    for (let i = 0; i < p.idx.length; i++) this.idx.push(base + p.idx[i]);
    for (let i = 0; i < p.cut.length; i++) this.cut.push(base + p.cut[i]);
    return this;
  }
  addShell(p, base, M, sc) {
    if (p.shell === undefined) { const b = analyse(p.f, p.i8, p.u8, p.n, p.idx, { round: true }); p.shell = b && { f: new Float32Array(b), k: new Uint8Array(b) }; }
    const S = this.sf, K = this.sk, w = this.wear;
    if (!p.shell) { for (let i = 0; i < p.n; i++) K[(base + i) * SHELL + 19] = w; return; }
    const PF = p.shell.f, PK = p.shell.k;
    for (let i = 0; i < p.n; i++) {
      const s = i * 5, d = (base + i) * 5, sb = i * SHELL + 16, db = (base + i) * SHELL + 16, mode = PK[sb], kind = mode & 3;
      K[db + 3] = w; if (!mode) continue;
      K[db] = mode; K[db + 1] = Math.min(255, PK[sb + 1] * sc); K[db + 2] = PK[sb + 2];
      if (kind === CURVED) { const x = PF[s], y = PF[s + 1], z = PF[s + 2]; S[d] = (M[0] * x + M[4] * y + M[8] * z) / sc; S[d + 1] = (M[1] * x + M[5] * y + M[9] * z) / sc; S[d + 2] = (M[2] * x + M[6] * y + M[10] * z) / sc; S[d + 3] = PF[s + 3] / sc; }
      else for (let c = 0; c < 4; c++) S[d + c] = PF[s + c] >= FAR ? FAR : PF[s + c] * sc;
    }
  }
  bounds() {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < this.n; i++) for (let k = 0; k < 3; k++) { const v = this.f[i * 8 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    return { c: lo.map((v, k) => (v + hi[k]) / 2), r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, lo, hi };
  }
}
