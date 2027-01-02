// The city around the jump program's two towers, generated as plain vertex arrays.
// Pure JS: view/city.js turns the result into meshes and shades it. Heights are world y; the street is at GROUND.

export const GROUND = -120;
// Surface kinds understood by the shader in view/city.js.
export const K = { trim: 0, grid: 1, glass: 2, piers: 3, punched: 4, ribbon: 5, balcony: 6, roof: 7, louvre: 8, fans: 9, skylight: 10, street: 11, pave: 12, leaf: 13, pad: 14, wood: 15, metal: 16, car: 17, solar: 18, court: 19, far: 20, green: 21, shop: 22 };
// Footprints of the two towers the player stands on: [x0, z0, x1, z1].
export const HEROES = [[-15, -30, 15, 0], [-15, 40, 15, 70]];
export const AVENUE = [0, 40];
const SPIRE = [110, 380];
// Area covered by the baked shadow map.
export const MAP = { x0: -640, z0: -620, size: 1280 };
export const NEAR = { x0: -200, z0: -190, size: 400 };

export function rng(s = 1) { return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

class Mesh {
  constructor(cap = 4096) { this.n = 0; this.ni = 0; this.room = 0; this.grow(cap); this.c = [128, 128, 128]; this.ao = 255; this.k = 0; this.seed = 0; this.p1 = 0; this.p2 = 0; }
  grow(cap) {
    const re = (T, a, m) => { const b = new T(cap * m); if (a) b.set(a); return b; };
    this.pos = re(Float32Array, this.pos, 3); this.nrm = re(Int8Array, this.nrm, 4); this.col = re(Uint8Array, this.col, 4);
    this.face = re(Float32Array, this.face, 4); this.info = re(Uint8Array, this.info, 4); this.idx = re(Uint32Array, this.idx, 3); this.room = cap;
  }
  set(c, k = 0, seed = this.seed, p1 = 0, p2 = 0) { this.c = c; this.k = k; this.seed = seed; this.p1 = p1; this.p2 = p2; return this; }
  v(x, y, z, nx, ny, nz, u, w, W, H, ao = this.ao) {
    if (this.n >= this.room) this.grow(this.room * 2);
    const i = this.n++, a = i * 3, b = i * 4;
    this.pos[a] = x; this.pos[a + 1] = y; this.pos[a + 2] = z;
    this.nrm[b] = Math.round(nx * 127); this.nrm[b + 1] = Math.round(ny * 127); this.nrm[b + 2] = Math.round(nz * 127);
    this.col[b] = this.c[0]; this.col[b + 1] = this.c[1]; this.col[b + 2] = this.c[2]; this.col[b + 3] = ao;
    this.face[b] = u; this.face[b + 1] = w; this.face[b + 2] = W; this.face[b + 3] = H;
    this.info[b] = this.k; this.info[b + 1] = this.seed; this.info[b + 2] = this.p1; this.info[b + 3] = this.p2;
    return i;
  }
  q(a, b, c, d) { const I = this.idx; let j = this.ni; I[j++] = a; I[j++] = b; I[j++] = c; I[j++] = a; I[j++] = c; I[j++] = d; this.ni = j; }
  // Vertical wall from (ax, az) to (bx, bz); faces outward when the outline runs counter-clockwise seen from above... see `prism`.
  wall(ax, az, bx, bz, y0, y1, u0 = 0, W = 0, v0 = 0, H = 0, ao0 = this.ao) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 1e-4 || y1 - y0 < 1e-4) return;
    const nx = -dz / l, nz = dx / l, h = y1 - y0; W ||= l; H ||= h;
    this.q(this.v(ax, y0, az, nx, 0, nz, u0, v0, W, H, ao0), this.v(bx, y0, bz, nx, 0, nz, u0 + l, v0, W, H, ao0), this.v(bx, y1, bz, nx, 0, nz, u0 + l, v0 + h, W, H), this.v(ax, y1, az, nx, 0, nz, u0, v0 + h, W, H));
  }
  // Horizontal rectangle facing up (or down).
  flat(x0, z0, x1, z1, y, down = false) {
    const W = x1 - x0, H = z1 - z0, s = down ? -1 : 1;
    const a = this.v(x0, y, z1, 0, s, 0, 0, 0, W, H), b = this.v(x1, y, z1, 0, s, 0, W, 0, W, H), c = this.v(x1, y, z0, 0, s, 0, W, H, W, H), d = this.v(x0, y, z0, 0, s, 0, 0, H, W, H);
    down ? this.q(a, d, c, b) : this.q(a, b, c, d);
  }
  // Any four points, counter-clockwise seen from the front.
  quad(p, W = 1, H = 1) {
    const [a, b, c, d] = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.q(this.v(...a, nx, ny, nz, 0, 0, W, H), this.v(...b, nx, ny, nz, W, 0, W, H), this.v(...c, nx, ny, nz, W, H, W, H), this.v(...d, nx, ny, nz, 0, H, W, H));
  }
  sides(x0, z0, x1, z1, y0, y1, ao0) { this.wall(x0, z1, x1, z1, y0, y1, 0, 0, 0, 0, ao0); this.wall(x1, z1, x1, z0, y0, y1, 0, 0, 0, 0, ao0); this.wall(x1, z0, x0, z0, y0, y1, 0, 0, 0, 0, ao0); this.wall(x0, z0, x0, z1, y0, y1, 0, 0, 0, 0, ao0); }
  box(x0, y0, z0, x1, y1, z1, under = false) { this.sides(x0, z0, x1, z1, y0, y1); this.flat(x0, z0, x1, z1, y1); if (under) this.flat(x0, z0, x1, z1, y0, true); }
  // Box given by centre and size, standing on y.
  blk(x, y, z, w, h, d, under) { this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, under); }
  // Extrude a convex outline [[x, z], ...].
  prism(P, y0, y1, cap = true, run = false, ao0 = this.ao) {
    let tot = 0; if (run) for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; tot += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    let u = 0;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; this.wall(a[0], a[1], b[0], b[1], y0, y1, run ? u : 0, tot, 0, 0, ao0); u += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    if (cap) this.cap(P, y1);
  }
  cap(P, y) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const o = this.n; for (const [x, z] of P) this.v(x, y, z, 0, 1, 0, x - x0, z1 - z, x1 - x0, z1 - z0);
    for (let i = 1; i + 1 < P.length; i += 2) this.q(o, o + i, o + i + 1, o + Math.min(i + 2, P.length - 1));
  }
  // Smooth cylinder or cone frustum.
  cyl(x, y, z, r, h, n = 10, r2 = r, cap = true) {
    const o = this.n, W = Math.PI * 2 * r, sl = (r - r2) / h, il = 1 / Math.hypot(1, sl);
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); this.v(x + s * r, y, z + c * r, s * il, sl * il, c * il, i / n * W, 0, W, h); this.v(x + s * r2, y + h, z + c * r2, s * il, sl * il, c * il, i / n * W, h, W, h); }
    for (let i = 0; i < n; i++) this.q(o + i * 2, o + i * 2 + 2, o + i * 2 + 3, o + i * 2 + 1);
    if (cap && r2 > 0.01) this.cap(ngon(x, z, r2, n), y + h);
  }
  // Hip or pyramid roof over an outline, rising to a smaller outline.
  hip(P, Q, y0, y1) {
    for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, l = Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]); this.quad([[P[i][0], y0, P[i][1]], [P[j][0], y0, P[j][1]], [Q[j][0], y1, Q[j][1]], [Q[i][0], y1, Q[i][1]]], l, Math.hypot(y1 - y0, Math.hypot(Q[i][0] - P[i][0], Q[i][1] - P[i][1]))); }
  }
  out() { return { n: this.n, tris: this.ni / 3, pos: this.pos.slice(0, this.n * 3), nrm: this.nrm.slice(0, this.n * 4), col: this.col.slice(0, this.n * 4), face: this.face.slice(0, this.n * 4), info: this.info.slice(0, this.n * 4), idx: this.n > 65535 ? this.idx.slice(0, this.ni) : Uint16Array.from(this.idx.subarray(0, this.ni)) }; }
}
// Outlines run from +Z toward +X, so that `wall` faces outward.
const ngon = (x, z, r, n, a0 = 0, rz = r) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * Math.PI * 2; return [x + Math.sin(a) * r, z + Math.cos(a) * rz]; });
const rect = (x0, z0, x1, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
const chamfer = (x0, z0, x1, z1, c) => [[x0 + c, z1], [x1 - c, z1], [x1, z1 - c], [x1, z0 + c], [x1 - c, z0], [x0 + c, z0], [x0, z0 + c], [x0, z1 - c]];
const inset = (P, d) => { let cx = 0, cz = 0; for (const p of P) { cx += p[0] / P.length; cz += p[1] / P.length; } return P.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz) || 1, k = Math.max(0.02, (l - d) / l); return [cx + (x - cx) * k, cz + (z - cz) * k]; }); };
const shrink = (P, k) => { let cx = 0, cz = 0; for (const p of P) { cx += p[0] / P.length; cz += p[1] / P.length; } return P.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k]); };

// A frame on one wall: u along it, d out of it.
function frame(a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), tx = dx / l, tz = dz / l;
  return { l, tx, tz, nx: -tz, nz: tx, x: a[0], z: a[1], at: (u, d) => [a[0] + tx * u - tz * d, a[1] + tz * u + tx * d] };
}
// Box standing proud of a wall, without its back.
function proud(m, F, u0, u1, y0, y1, d, o = {}) {
  const A = F.at(u0, 0), B = F.at(u1, 0), C = F.at(u1, d), D = F.at(u0, d);
  m.wall(D[0], D[1], C[0], C[1], y0, y1, o.u ?? 0, o.W ?? 0, o.v ?? 0, o.H ?? 0);
  const k = m.k; if (o.side !== undefined) m.k = o.side;
  if (!o.noEnds) { m.wall(A[0], A[1], D[0], D[1], y0, y1); m.wall(C[0], C[1], B[0], B[1], y0, y1); }
  m.k = K.trim;
  const w = u1 - u0;
  if (o.top !== false) m.quad([[D[0], y1, D[1]], [C[0], y1, C[1]], [B[0], y1, B[1]], [A[0], y1, A[1]]], w, d);
  if (o.under !== false) m.quad([[A[0], y0, A[1]], [B[0], y0, B[1]], [C[0], y0, C[1]], [D[0], y0, D[1]]], w, d);
  m.k = k;
}

const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255];
const mul = (c, k) => c.map(v => Math.max(0, Math.min(255, v * k)));
const PAL = {
  [K.grid]: [0xb4b0a4, 0x9c9e98, 0xc2b8a4, 0x8c8e8a, 0xa89c8c, 0xc8c6bc].map(hex),
  [K.glass]: [0x5c7a80, 0x6a7c88, 0x4e6a68, 0x7a7468, 0x58708a, 0x3e4c54].map(hex),
  [K.piers]: [0xc0b49c, 0xa89a84, 0xb8b4a8, 0x9a8c7c, 0xc8bca8].map(hex),
  [K.punched]: [0x8a5a48, 0x9c7458, 0x7a5044, 0xb0a088, 0x8c8070, 0xa86c50, 0x6e6a64].map(hex),
  [K.ribbon]: [0xc8c8c0, 0xa8aca8, 0x8a8c8c, 0xb8ac98, 0x6c7074].map(hex),
  [K.balcony]: [0xc4bcae, 0xa8a49a, 0xb89c84, 0x9aa0a0].map(hex),
};
const ROOFS = [0x3e4040, 0x55534f, 0x7c7a74, 0xb4b2aa, 0xd0cec6, 0x6a5c50, 0x8a8478, 0x34363a, 0x9a9890, 0x7a6454, 0x4c5458, 0x6a6e70].map(hex);
const CARS = [0xc8c8c4, 0x2a2c30, 0x8a8e90, 0x8a2a24, 0x2c4468, 0xd0a830, 0x5a5e60, 0xd8d8d0].map(hex);
const METAL = hex(0x9a9e9c), DARK = hex(0x3a3e40), WHITE = hex(0xc8c8c0), CONC = hex(0x9a9890), WOOD = hex(0x6e5440), LEAF = hex(0x46543a), COPPER = hex(0x6a7c74);

// Facade grid that fits a whole number of bays on a wall.
const BAY = { [K.grid]: [3.2, 3.7], [K.glass]: [1.8, 3.9], [K.piers]: [2.6, 3.8], [K.punched]: [3.0, 3.4], [K.ribbon]: [4.5, 3.7], [K.balcony]: [4.2, 3.2] };

// ---------------------------------------------------------------- layout
// Returns blocks [{x0, z0, x1, z1}] and street segments [{x0, z0, x1, z1, alongX}].
export function layout(R = 900) {
  const r = rng(77), blocks = [], streets = [];
  const rows = [[-34, 0], [40, 74]];
  for (const s of [-1, 1]) {
    let z = s < 0 ? -34 : 74;
    while (Math.abs(z - 20) < R) {
      const st = 11 + Math.floor(r() * 6), d = 44 + Math.floor(r() * 30), a = z + s * st, b = a + s * d;
      streets.push({ x0: -R, x1: R, z0: Math.min(z, a), z1: Math.max(z, a), alongX: true });
      rows.push([Math.min(a, b), Math.max(a, b)]); z = b;
    }
  }
  // Avenues along Z, shared by every row so they run straight through.
  const cols = [[-19, 19]];
  for (const s of [-1, 1]) {
    let x = s * 19, i = 0;
    while (Math.abs(x) < R) { const st = i === 0 ? 12 : 11 + Math.floor(r() * 7), w = i < 2 ? 40 + Math.floor(r() * 14) : 50 + Math.floor(r() * 40), a = x + s * st, b = a + s * w; cols.push([Math.min(a, b), Math.max(a, b), st, s]); x = b; i++; }
  }
  for (const [z0, z1] of rows) for (const [x0, x1, st, s] of cols) {
    if (Math.hypot((x0 + x1) / 2, (z0 + z1) / 2 - 20) > R) continue;
    blocks.push({ x0, z0, x1, z1, hero: x0 === -19 && (z1 === 0 || z0 === 40) });
    if (st) streets.push({ x0: s < 0 ? x1 : x0 - st, x1: s < 0 ? x1 + st : x0, z0, z1, alongX: false });
  }
  return { blocks, streets };
}

// Clusters of tall towers on the skyline: [x, z, radius, height].
const CLUSTERS = [[-130, -280, 140, 220], [150, -260, 130, 200], [10, -380, 120, 200], [-20, -520, 180, 230], [60, 300, 110, 190], [-230, 260, 140, 200], [330, 120, 140, 200], [-360, -60, 140, 190], [380, -200, 150, 180], [300, 420, 150, 180]];
export function heightAt(x, z, r) {
  const d = Math.hypot(x, z - 10);
  let c = 0; for (const [cx, cz, cr, ch] of CLUSTERS) { const q = Math.hypot(x - cx, z - cz) / cr; c = Math.max(c, ch * Math.exp(-q * q)); }
  const base = 22 + r() * 40;
  let h = Math.max(base, c * (0.55 + r() * 0.6));
  if (r() < 0.06) h = Math.max(h, 90 + r() * 60);
  // Keep the blocks around the two towers well below their roofs, so the drop opens onto a patchwork.
  const lim = d < 120 ? 28 + d * 0.5 : 88 + (d - 120) * 0.9;
  return Math.min(h, lim * (0.8 + r() * 0.25));
}

// ---------------------------------------------------------------- buildings
export function makeCity({ detail = 2, radius = 900 } = {}) {
  const r = rng(1999), R = (a, b) => a + r() * (b - a), pick = a => a[Math.floor(r() * a.length)];
  const chunks = new Map(), solids = [], towers = [];
  const chunk = (x, z) => {
    const d = Math.hypot(x, z - 20), key = d < 170 ? 'near' : 's' + (Math.floor((Math.atan2(z - 20, x) + Math.PI) / (Math.PI / 4)) % 8) + (d > 480 ? 'f' : 'm');
    if (!chunks.has(key)) chunks.set(key, new Mesh(8192));
    return chunks.get(key);
  };
  const solid = (x0, z0, x1, z1, top) => solids.push([x0, z0, x1, z1, top - GROUND]);
  const lodAt = (x, z) => { const d = Math.hypot(x, z - 10); return detail === 0 ? (d < 150 ? 1 : 0) : d < (detail > 1 ? 180 : 110) ? 3 : d < (detail > 1 ? 320 : 200) ? 2 : d < (detail > 1 ? 560 : 380) ? 1 : 0; };

  // ---- rooftop furniture
  const plant = (m, x, y, z, w, d, h, lod, c) => {
    m.set(c, K.louvre); m.sides(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, y + h, 150);
    m.set(mul(c, 0.8), K.roof); m.flat(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + h);
    if (lod > 1) { m.set(mul(c, 1.1)); m.blk(x, y + h - 0.1, z, w + 0.4, 0.35, d + 0.4, true); }
    solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + h);
  };
  const unit = (m, x, y, z, w, d, h, lod) => {
    m.set(mul(METAL, R(0.8, 1.15)), lod > 1 ? K.louvre : K.metal); m.sides(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, y + h, 140);
    m.set(mul(METAL, 1.1), K.fans); m.flat(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + h);
    if (w * d > 4) solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + h);
  };
  const tank = (m, x, y, z, lod) => {
    const rad = R(1.8, 2.6), leg = R(2.5, 4), n = lod > 2 ? 12 : 8;
    m.set(DARK, K.metal); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.blk(x + a * rad * 0.6, y, z + b * rad * 0.6, 0.25, leg, 0.25);
    if (lod > 1) m.blk(x, y + leg - 0.2, z, rad * 2, 0.2, rad * 2, true);
    m.set(mul(WOOD, R(0.8, 1.3)), K.wood); m.cyl(x, y + leg, z, rad, rad * 1.7, n, rad * 0.95, false);
    m.set(DARK, K.metal); m.cyl(x, y + leg + rad * 1.7, z, rad * 1.05, rad * 0.8, n, 0.1, false);
    solid(x - rad, z - rad, x + rad, z + rad, y + leg + rad * 2);
  };
  const mast = (m, x, y, z, h, lod) => {
    m.set(hex(0x8a8a88), K.metal); m.cyl(x, y, z, 0.5, h, 5, 0.12, false);
    if (lod > 0) for (let i = 1; i < 4; i++) { m.set(i % 2 ? hex(0xa83a2a) : WHITE, K.metal); m.blk(x, y + h * i / 4.5, z, 2.6 - i * 0.5, 0.3, 0.3, true); }
  };
  const skylight = (m, x, y, z, w, d) => {
    m.set(CONC); m.sides(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, y + 0.5, 150);
    m.set(hex(0x58707a), K.skylight); m.hip(rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2), rect(x - w / 2 + 1, z - 0.1, x + w / 2 - 1, z + 0.1), y + 0.5, y + 0.5 + d * 0.3);
  };
  const tree = (m, x, y, z, s, lod) => {
    if (lod > 2) { m.set(WOOD); m.blk(x, y, z, 0.4, 2.5 * s, 0.4); }
    m.set(mul(LEAF, R(0.75, 1.2)), K.leaf);
    const P = ngon(x, z, 2.4 * s, 6, r() * 3), top = y + 2 * s;
    m.hip(shrink(P, 0.5), P, top, top + 1.6 * s); m.hip(P, shrink(P, 0.55), top + 1.6 * s, top + 3.4 * s); m.cap(shrink(P, 0.55), top + 3.4 * s);
  };
  // Dress a rectangular roof.
  const dress = (m, x0, z0, x1, z1, y, lod, style, c) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (w < 6 || d < 6) return;
    const kind = r();
    const taken = [];
    const spot = (sw, sd) => { for (let i = 0; i < 8; i++) { if (w - sw < 3 || d - sd < 3) return null; const x = R(x0 + 1.5 + sw / 2, x1 - 1.5 - sw / 2), z = R(z0 + 1.5 + sd / 2, z1 - 1.5 - sd / 2); if (taken.some(t => Math.abs(t[0] - x) < (t[2] + sw) / 2 + 0.8 && Math.abs(t[1] - z) < (t[3] + sd) / 2 + 0.8)) continue; taken.push([x, z, sw, sd]); return [x, z]; } return null; };
    if (kind < 0.1 && w > 20 && d > 20 && y > GROUND + 70) {
      const s = Math.min(w, d) * 0.36;
      m.set(DARK, K.metal); m.prism(ngon(cx, cz, s, 8, Math.PI / 8), y, y + 1.2, false);
      m.set(hex(0x4a4e4c), K.pad); m.cap(ngon(cx, cz, s, 8, Math.PI / 8), y + 1.2);
      if (lod > 1) { m.set(hex(0xc8a030)); for (const [px, pz] of ngon(cx, cz, s, 8, Math.PI / 8)) m.blk(px, y + 1.2, pz, 0.4, 0.4, 0.4); }
      taken.push([cx, cz, s * 2, s * 2]);
    } else if (kind < 0.14 && lod > 0) {
      m.set(mul(LEAF, R(0.8, 1.1)), K.green); m.flat(x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, y + 0.08);
      if (lod > 1) for (let i = 0; i < 5; i++) { const p = spot(4, 4); if (p) tree(m, p[0], y, p[1], R(0.6, 0.9), lod); }
    } else if (kind < 0.22 && lod > 1) {
      const n = Math.floor((d - 6) / 4);
      for (let i = 0; i < Math.min(n, 5); i++) { const z = z0 + 3 + i * 4, a = x0 + 3, b = x0 + 3 + (w - 6) * 0.6; m.set(hex(0x24344a), K.solar); m.quad([[a, y + 0.4, z + 2.6], [b, y + 0.4, z + 2.6], [b, y + 1.4, z], [a, y + 1.4, z]], b - a, 2.8); }
      taken.push([x0 + 3 + (w - 6) * 0.3, z0 + 3 + Math.min(n, 5) * 2, (w - 6) * 0.6, Math.min(n, 5) * 4]);
    } else if (kind < 0.34 && lod > 1 && w > 16) { const p = spot(Math.min(14, w - 6), 6); if (p) skylight(m, p[0], y, p[1], Math.min(14, w - 6), 6); }
    // plant room or stair head
    const pw = Math.min(w * 0.4, R(5, 12)), pd = Math.min(d * 0.4, R(4, 10)), ph = R(3, 6);
    let p = spot(pw, pd); if (p) {
      plant(m, p[0], y, p[1], pw, pd, ph, lod, r() < 0.5 ? mul(c, 0.85) : mul(CONC, R(0.7, 1.1)));
      if (lod > 1 && r() < 0.6) unit(m, p[0], y + ph + 0.25, p[1], pw * 0.5, pd * 0.5, 1.4, lod);
      if (lod > 0 && (style === K.glass || style === K.grid) && r() < 0.3) mast(m, p[0], y + ph, p[1], R(12, 30), lod);
    }
    if (lod === 0) return;
    if ((style === K.punched || style === K.piers || style === K.balcony) && r() < 0.55) { p = spot(5.5, 5.5); if (p) tank(m, p[0], y, p[1], lod); }
    // banks of condensers
    const banks = lod > 2 ? 2 + Math.floor(r() * 3) : lod > 1 ? 2 : 1;
    for (let b = 0; b < banks; b++) {
      const n = 2 + Math.floor(r() * 4), along = r() < 0.5, L = n * 3.2;
      p = along ? spot(L, 3) : spot(3, L); if (!p) continue;
      if (lod > 2) for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 3.2; unit(m, p[0] + (along ? o : 0), y, p[1] + (along ? 0 : o), 2.6, 2.6, 1.6, lod); }
      else unit(m, p[0], y, p[1], along ? L : 2.6, along ? 2.6 : L, 1.6, lod);
      if (lod > 2) { m.set(mul(METAL, 0.9), K.metal); along ? m.blk(p[0], y + 0.3, p[1] + 2.2, L, 0.8, 0.8) : m.blk(p[0] + 2.2, y + 0.3, p[1], 0.8, 0.8, L); }
    }
    if (lod > 1) {
      if (r() < 0.4) { p = spot(6, 6); if (p) { m.set(mul(CONC, 1.1), K.metal); m.cyl(p[0], y, p[1], 2.6, 3.5, 10, 2.2, false); m.set(DARK, K.fans); m.cap(ngon(p[0], p[1], 2.2, 10), y + 3.4); solid(p[0] - 2.4, p[1] - 2.4, p[0] + 2.4, p[1] + 2.4, y + 3.5); } }
      p = spot(3.5, 4.5); if (p) { m.set(mul(c, 0.9)); m.blk(p[0], y, p[1], 3.2, 3, 4.2); m.set(DARK); m.blk(p[0], y + 3, p[1], 3.5, 0.25, 4.5); solid(p[0] - 1.6, p[1] - 2.1, p[0] + 1.6, p[1] + 2.1, y + 3); }
    }
    if (lod > 2) {
      for (let i = 0; i < 10; i++) { p = spot(1.2, 1.2); if (!p) break; m.set(r() < 0.5 ? METAL : DARK, K.metal); if (i % 2) { m.cyl(p[0], y, p[1], 0.35, 1.2, 6, 0.35, false); m.cyl(p[0], y + 1.2, p[1], 0.6, 0.4, 6, 0.15, false); } else { m.blk(p[0], y, p[1], 1.1, 0.6, 1.1); } solid(p[0] - 0.5, p[1] - 0.5, p[0] + 0.5, p[1] + 0.5, y + 1); }
      // a duct run and a walkway
      if (r() < 0.6) { m.set(mul(METAL, 0.85), K.metal); const z = R(z0 + 2, z1 - 2); m.box(x0 + 2, y + 0.2, z, x0 + w * 0.6, y + 0.8, z + 0.7); solid(x0 + 2, z, x0 + w * 0.6, z + 0.7, y + 0.8); }
      if (r() < 0.5) { m.set(mul(CONC, 1.15), K.pave); const x = R(x0 + 3, x1 - 4); m.flat(x, z0 + 1, x + 1.2, z1 - 1, y + 0.05); }
    }
  };
  const parapet = (m, x0, z0, x1, z1, y, c, lod, h = 1.1) => {
    const t = 0.45; m.set(c);
    m.sides(x0, z0, x1, z1, y, y + h);
    if (lod < 1) return;
    m.ao = 170; const a = x0 + t, b = z0 + t, e = x1 - t, f = z1 - t;
    m.wall(e, f, a, f, y, y + h); m.wall(e, b, e, f, y, y + h); m.wall(a, b, e, b, y, y + h); m.wall(a, f, a, b, y, y + h); m.ao = 255;
    if (lod > 2) { solid(x0, z0, x1, b, y + h); solid(x0, f, x1, z1, y + h); solid(x0, b, a, f, y + h); solid(e, b, x1, f, y + h); }
    m.set(mul(c, 0.95));
    m.flat(x0, f, x1, z1, y + h); m.flat(x0, z0, x1, b, y + h); m.flat(x0, b, a, f, y + h); m.flat(e, b, x1, f, y + h);
  };
  const facade = (m, S, F, y0, y1) => {
    const [bw, bh] = BAY[S.k], n = Math.max(1, Math.round(F.l / (bw * S.bk))), rows = Math.max(1, Math.round((y1 - y0) / bh));
    m.set(S.c, S.k, S.seed, Math.min(255, Math.round(F.l / n * 32)), Math.min(255, Math.round((y1 - y0) / rows * 32)));
    return { n, w: F.l / n, rows, h: (y1 - y0) / rows };
  };
  // One storeyed mass on a rectangular footprint, with relief on the faces that can be seen.
  const mass = (m, S, x0, z0, x1, z1, y0, y1, lod, o = {}) => {
    const P = rect(x0, z0, x1, z1), trim = S.trim;
    for (let i = 0; i < 4; i++) {
      const a = P[i], b = P[(i + 1) % 4], F = frame(a, b), g = facade(m, S, F, y0, y1);
      m.wall(a[0], a[1], b[0], b[1], y0, y1);
      // Relief only where the cameras can see it.
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, facing = (F.nx * -mx + F.nz * (15 - mz)) / (Math.hypot(mx, 15 - mz) || 1);
      const L = o.all ? lod : facing < -0.35 ? 0 : lod;
      if (L < 1 || F.l < 5) continue;
      relief(m, S, F, g, y0, y1, L, trim);
    }
    solid(x0, z0, x1, z1, y1);
    if (o.cornice !== false && lod > 0 && S.k !== K.glass) { const e = S.k === K.punched || S.k === K.piers ? 0.7 : 0.35; m.set(trim); m.box(x0 - e, y1 - 0.9, z0 - e, x1 + e, y1 + 0.02, z1 + e, true); }
    m.set(S.roof, K.roof, S.seed); m.flat(x0, z0, x1, z1, y1 + 0.05);
    if (o.top !== false) { parapet(m, x0, z0, x1, z1, y1, S.k === K.glass ? mul(S.c, 0.8) : mul(trim, 0.85), lod, S.k === K.glass ? 1.6 : 1.1); dress(m, x0, z0, x1, z1, y1 + 0.05, lod, S.k, S.c); }
  };
  const relief = (m, S, F, g, y0, y1, L, trim) => {
    const lo = L > 2 ? y0 : Math.max(y0, y1 - (L > 1 ? 70 : 40));
    const v0 = y0 + Math.ceil((lo - y0) / g.h - 0.01) * g.h;
    const step = L > 2 ? 1 : 2;
    m.set(trim);
    switch (S.k) {
      case K.grid: case K.piers: {
        const every = S.k === K.piers ? (L > 2 ? 1 : 2) : (L > 2 ? S.every : S.every * 2), fw = S.k === K.piers ? 0.7 : 0.5, fd = S.k === K.piers ? 0.8 : 0.7;
        if (L > 1 || S.k === K.piers) for (let i = every; i < g.n; i += every) proud(m, F, i * g.w - fw / 2, i * g.w + fw / 2, v0, y1, fd, { top: v0 > y0, under: false });
        if (L > 1) for (let j = S.band; j < g.rows; j += S.band) { const y = y0 + j * g.h; if (y > v0) proud(m, F, -0.3, F.l + 0.3, y - 0.35, y + 0.35, 0.9); }
        if (L > 1) for (const u of [0, F.l]) proud(m, F, u ? u - 1.1 : -0.4, u ? u + 0.4 : 1.1, v0, y1, 0.45, { top: false, under: false });
        break;
      }
      case K.glass: {
        m.set(mul(S.c, 1.5), K.metal);
        if (L > 1) for (let i = 3 * step; i < g.n - 1; i += 3 * step) proud(m, F, i * g.w - 0.15, i * g.w + 0.15, v0, y1, 0.6, { top: false, under: false });
        m.set(mul(DARK, 1.3), K.louvre);
        for (let j = S.band * 2; j < g.rows - 1; j += S.band * 2) { const y = y0 + j * g.h; if (y >= v0) proud(m, F, -0.2, F.l + 0.2, y, y + g.h, 0.5, { side: K.louvre }); }
        break;
      }
      case K.ribbon: {
        if (L > 1) for (let j = step; j < g.rows; j += step) { const y = y0 + j * g.h; if (y > v0) proud(m, F, -0.5, F.l + 0.5, y - 0.2, y + 0.25, 0.9); }
        else for (let j = 4; j < g.rows; j += 4) { const y = y0 + j * g.h; if (y > v0) proud(m, F, -0.5, F.l + 0.5, y - 0.3, y + 0.4, 1); }
        break;
      }
      case K.punched: {
        if (L > 1) for (let j = S.band; j < g.rows; j += S.band) { const y = y0 + j * g.h; if (y > v0) proud(m, F, -0.2, F.l + 0.2, y - 0.2, y + 0.25, 0.4); }
        // projecting bay windows
        if (L > 1 && g.n >= 5 && g.rows > 4) for (let i = 1; i < g.n - 1; i += 3) {
          const a = Math.max(v0, y0 + g.h), b = y1 - g.h; if (b - a < g.h) continue;
          facade(m, S, F, y0, y1); proud(m, F, i * g.w, (i + 1) * g.w, a, b, 1.0, { u: i * g.w, W: F.l, v: a - y0, H: y1 - y0, side: K.trim });
          m.set(trim); proud(m, F, i * g.w - 0.15, (i + 1) * g.w + 0.15, b, b + 0.4, 1.2);
        }
        // fire escape
        if (L > 2 && S.seed % 3 === 0 && g.n >= 4) {
          m.set(DARK, K.metal); const u = g.w * 2;
          for (let j = 1; j < g.rows; j++) { const y = y0 + j * g.h; proud(m, F, u, u + g.w * 1.6, y, y + 0.12, 1.6); proud(m, F, u, u + g.w * 1.6, y + 0.9, y + 1.0, 1.6, { top: false, under: false }); }
        }
        break;
      }
      case K.balcony: {
        if (L > 1) for (let j = 1; j < g.rows; j += step) {
          const y = y0 + j * g.h; if (y < v0) continue;
          for (let i = S.seed % 2; i < g.n; i += S.every + 1) {
            m.set(trim); proud(m, F, i * g.w + 0.3, (i + 1) * g.w - 0.3, y - 0.1, y + 0.15, 1.5);
            if (L > 2) { m.set(mul(S.c, 0.75), K.metal); const A = F.at(i * g.w + 0.3, 1.5), B = F.at((i + 1) * g.w - 0.3, 1.5); m.wall(A[0], A[1], B[0], B[1], y + 0.15, y + 1.1); m.wall(B[0], B[1], A[0], A[1], y + 0.15, y + 1.1); }
          }
        }
        break;
      }
    }
  };
  const styleFor = (h, k) => {
    k ??= h > 110 ? pick([K.glass, K.glass, K.grid, K.piers, K.ribbon, K.grid]) : h > 55 ? pick([K.grid, K.glass, K.piers, K.ribbon, K.balcony, K.punched]) : pick([K.punched, K.punched, K.balcony, K.ribbon, K.grid, K.piers]);
    const c = mul(pick(PAL[k]), R(0.9, 1.08));
    return { k, c, trim: k === K.punched ? hex(0xb8b0a0) : k === K.glass ? mul(c, 0.7) : mul(c, r() < 0.5 ? 1.12 : 0.82), roof: mul(pick(ROOFS), R(0.9, 1.1)), seed: Math.floor(r() * 256), bk: R(0.85, 1.2), every: 1 + Math.floor(r() * 3), band: 3 + Math.floor(r() * 6) };
  };
  // Round or chamfered tower.
  const shaped = (m, S, P, y0, y1, lod, cx, cz, rad) => {
    const [bw, bh] = BAY[S.k]; let tot = 0; for (let i = 0; i < P.length; i++) tot += Math.hypot(P[(i + 1) % P.length][0] - P[i][0], P[(i + 1) % P.length][1] - P[i][1]);
    const rows = Math.max(1, Math.round((y1 - y0) / bh)), n = Math.max(1, Math.round(tot / bw));
    m.set(S.c, S.k, S.seed, Math.round(tot / n * 32), Math.round((y1 - y0) / rows * 32)); m.prism(P, y0, y1, false, true);
    if (lod > 0) {
      m.set(S.k === K.glass ? mul(S.c, 1.4) : S.trim, S.k === K.glass ? K.metal : K.trim);
      const Q = inset(P, -0.7), sh = (y1 - y0) / rows;
      for (let j = S.band; j < rows; j += S.band * (lod > 1 ? 1 : 2)) { m.prism(Q, y0 + j * sh - 0.4, y0 + j * sh + 0.4, false); m.hip(P, Q, y0 + j * sh - 0.6, y0 + j * sh - 0.4); m.hip(Q, P, y0 + j * sh + 0.4, y0 + j * sh + 0.6); }
      if (lod > 1) for (const [x, z] of P) m.blk(x, y0, z, 0.7, y1 - y0, 0.7);
    }
    m.set(S.roof, K.roof, S.seed); m.cap(P, y1);
    solid(cx - rad * 0.85, cz - rad * 0.85, cx + rad * 0.85, cz + rad * 0.85, y1);
  };
  const crown = (m, S, x0, z0, x1, z1, y, lod) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, t = r(), s = Math.min(w, d);
    if (t < 0.25) { // pyramid and spire
      const P = rect(x0, z0, x1, z1), Q = shrink(P, 0.15), h = s * R(0.5, 0.9);
      m.set(S.k === K.glass ? mul(S.c, 1.2) : r() < 0.5 ? COPPER : mul(S.trim, 0.8), S.k === K.glass ? K.skylight : K.metal); m.hip(P, Q, y, y + h); m.cap(Q, y + h);
      m.set(METAL, K.metal); m.cyl(cx, y + h, cz, 0.8, h * 0.9, 5, 0.1, false);
      solid(cx - w / 4, cz - d / 4, cx + w / 4, cz + d / 4, y + h * 0.6);
    } else if (t < 0.5) { // slanted top
      const h = s * R(0.4, 0.8), P = rect(x0, z0, x1, z1), Q = [[x0, z1], [x1, z1], [x1, z1 - 1.5], [x0, z1 - 1.5]];
      m.set(S.k === K.glass ? S.c : mul(S.c, 0.8), K.skylight); m.hip(P, Q, y, y + h); m.cap(Q, y + h);
      solid(x0, cz, x1, z1, y + h * 0.6);
    } else if (t < 0.82) { // open frame
      const h = R(6, 12); m.set(S.k === K.glass ? mul(S.c, 1.5) : S.trim, K.metal);
      const n = lod > 0 ? 5 : 2;
      for (let i = 0; i <= n; i++) { const x = x0 + 0.5 + (w - 1) * i / n, z = z0 + 0.5 + (d - 1) * i / n; for (const zz of [z0 + 0.5, z1 - 0.5]) m.blk(x, y, zz, 0.8, h, 0.8); if (i && i < n) for (const xx of [x0 + 0.5, x1 - 0.5]) m.blk(xx, y, z, 0.8, h, 0.8); }
      for (const zz of [z0 + 0.5, z1 - 0.5]) m.blk(cx, y + h, zz, w, 1.2, 1, true); for (const xx of [x0 + 0.5, x1 - 0.5]) m.blk(xx, y + h, cz, 1, 1.2, d, true);
      plant(m, cx, y, cz, w * 0.5, d * 0.5, h * 0.7, lod, mul(S.c, 0.7));
    } else { // dome-like lantern
      const rad = s * 0.4; m.set(S.trim, K.louvre); m.cyl(cx, y, cz, rad, 5, 12, rad, false);
      m.set(r() < 0.5 ? COPPER : METAL, K.metal); m.cyl(cx, y + 5, cz, rad, rad * 0.5, 12, rad * 0.7, false); m.cyl(cx, y + 5 + rad * 0.5, cz, rad * 0.7, rad * 0.35, 12, 0.6, false); m.cyl(cx, y + 5 + rad * 0.85, cz, 0.6, rad, 5, 0.1, false);
      solid(cx - rad * 0.8, cz - rad * 0.8, cx + rad * 0.8, cz + rad * 0.8, y + 5 + rad * 0.5);
    }
  };

  const building = (x0, z0, x1, z1, h, force) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, lod = lodAt(cx, cz), m = chunk(cx, cz), S = styleFor(h, force), G = GROUND, top = G + h;
    towers.push({ x0, z0, x1, z1, top, k: S.k });
    const t = r();
    if (lod === 0 && detail < 2 || (lod === 0 && r() < 0.5)) { mass(m, S, x0, z0, x1, z1, G, top, 0, { top: false }); if (h > 100) { const e = Math.min(w, d) * 0.2; mass(m, S, x0 + e, z0 + e, x1 - e, z1 - e, top, top + h * 0.12, 0, { top: false }); } return; }
    // street-level base
    let y = G;
    if (lod > 1) { m.set(mul(S.trim, 0.8), K.shop, S.seed); m.sides(x0, z0, x1, z1, G, G + 5); y = G + 5; m.set(S.trim); m.box(x0 - 0.4, y - 0.3, z0 - 0.4, x1 + 0.4, y + 0.3, z1 + 0.4, true); }
    if (h > 80 && w > 22 && d > 22) {
      if (t < 0.3 || S.k === K.piers) { // wedding cake
        const n = 2 + Math.floor(r() * 2); let a = x0, b = z0, c = x1, e = z1, yy = y;
        for (let i = 0; i < n; i++) {
          const ny = i === n - 1 ? top : yy + (top - yy) * R(0.5, 0.7), last = i === n - 1, cap = last && r() < 0.6;
          mass(m, S, a, b, c, e, yy, ny, lod, { top: last && !cap });
          if (cap) crown(m, S, a, b, c, e, ny, lod);
          const k = Math.min(c - a, e - b) * R(0.1, 0.18); a += k; c -= k; b += k; e -= k; yy = ny;
        }
      } else if (t < 0.5) { // podium and tower
        const ph = R(12, 24), P = styleFor(20, pick([K.grid, K.ribbon, K.punched]));
        mass(m, P, x0, z0, x1, z1, y, G + ph, lod, { top: false }); parapet(m, x0, z0, x1, z1, G + ph, P.trim, lod);
        const ex = w * R(0.12, 0.22), ez = d * R(0.12, 0.22), cap = r() < 0.5;
        if (lod > 1 && r() < 0.3) { m.set(LEAF, K.green); m.flat(x0 + 1, z0 + 1, x1 - 1, z1 - 1, G + ph + 0.1); }
        mass(m, S, x0 + ex, z0 + ez, x1 - ex, z1 - ez, G + ph, top, lod, { top: !cap });
        if (cap) crown(m, S, x0 + ex, z0 + ez, x1 - ex, z1 - ez, top, lod);
      } else if (t < 0.68) { // chamfered or round
        const rad = Math.min(w, d) / 2, round = r() < 0.4, P = round ? ngon(cx, cz, rad, lod > 1 ? 16 : 10) : chamfer(x0, z0, x1, z1, rad * 0.45);
        const mid = G + h * R(0.75, 0.9); shaped(m, S, P, y, mid, lod, cx, cz, rad);
        const Q = shrink(P, 0.72); shaped(m, S, Q, mid, top, lod, cx, cz, rad * 0.72);
        if (r() < 0.6) { m.set(S.k === K.glass ? mul(S.c, 1.3) : S.trim, K.metal); m.hip(Q, shrink(Q, 0.1), top, top + rad * 0.9); m.cyl(cx, top + rad * 0.8, cz, 0.7, rad, 5, 0.1, false); }
        else plant(m, cx, top, cz, rad * 0.6, rad * 0.6, 5, lod, mul(S.c, 0.8));
      } else if (t < 0.84) { // twin slabs at different heights
        const alongX = w > d, cut = R(0.4, 0.6), h2 = G + h * R(0.6, 0.85);
        if (alongX) { const xm = x0 + w * cut; mass(m, S, x0, z0, xm, z1, y, top, lod); mass(m, S, xm, z0 + 2, x1, z1 - 2, y, h2, lod); }
        else { const zm = z0 + d * cut; mass(m, S, x0, z0, x1, zm, y, top, lod); mass(m, S, x0 + 2, zm, x1 - 2, z1, y, h2, lod); }
      } else { // slab with a service core
        const cap = r() < 0.45; mass(m, S, x0, z0, x1, z1, y, top, lod, { top: !cap });
        if (cap) crown(m, S, x0, z0, x1, z1, top, lod);
        m.set(mul(S.c, 0.75), K.trim); m.blk(x1 + 1, G, cz, 3, h + 6, d * 0.3); solid(x1, cz - d * 0.15, x1 + 2.5, cz + d * 0.15, top + 6);
      }
      return;
    }
    if (t < 0.22 && w > 24 && d > 24) { // L plan
      const xm = x0 + w * R(0.45, 0.6), zm = z0 + d * R(0.4, 0.55);
      mass(m, S, x0, z0, x1, zm, y, top, lod); mass(m, S, x0, zm, xm, z1, y, top - R(0, 8), lod);
      m.set(r() < 0.5 ? LEAF : hex(0x6a6a66), r() < 0.5 ? K.green : K.court, S.seed); m.flat(xm, zm, x1, z1, G + 0.25);
      if (lod > 2) for (let i = 0; i < 3; i++) tree(m, R(xm + 3, x1 - 3), G, R(zm + 3, z1 - 3), 1, lod);
    } else if (t < 0.36 && w > 26 && d > 26) { // courtyard
      const e = Math.min(w, d) * 0.3;
      mass(m, S, x0, z0, x1, z0 + e, y, top, lod, { top: false }); mass(m, S, x0, z1 - e, x1, z1, y, top, lod, { top: false });
      mass(m, S, x0, z0 + e, x0 + e, z1 - e, y, top, lod, { top: false }); mass(m, S, x1 - e, z0 + e, x1, z1 - e, y, top, lod, { top: false });
      parapet(m, x0, z0, x1, z1, top, S.trim, lod);
      m.set(LEAF, K.green); m.flat(x0 + e, z0 + e, x1 - e, z1 - e, G + 0.25);
      if (lod > 1) { unit(m, cx, top, z0 + e / 2, 6, 3, 1.8, lod); plant(m, x0 + e / 2, top, cz, 4, 5, 3, lod, mul(S.c, 0.85)); if (lod > 2) tree(m, cx, G, cz, 1.3, lod); }
    } else if (t < 0.55 && w > 16 && d > 16) { // setback penthouse
      mass(m, S, x0, z0, x1, z1, y, top, lod, { top: false }); parapet(m, x0, z0, x1, z1, top, S.trim, lod);
      const e = R(3, 5); mass(m, S, x0 + e, z0 + e, x1 - e - R(0, w * 0.2), z1 - e, top, top + R(6, 14), lod);
      if (lod > 1) { if (r() < 0.3) { m.set(LEAF, K.green); m.flat(x1 - e, z0 + 1, x1 - 1, z1 - 1, top + 0.12); } else for (let z = z0 + 3; z < z1 - 3; z += 5) unit(m, x1 - e / 2, top, z, 1.8, 2.4, 1.3, lod); }
    } else if (t < 0.63 && S.k === K.punched) { // mansard
      mass(m, S, x0, z0, x1, z1, y, top, lod, { top: false });
      const P = rect(x0, z0, x1, z1), Q = rect(x0 + 2.5, z0 + 2.5, x1 - 2.5, z1 - 2.5);
      m.set(pick([hex(0x4a5058), COPPER, hex(0x6a4a40)]), K.metal); m.hip(P, Q, top, top + 4); m.set(S.roof, K.roof, S.seed); m.cap(Q, top + 4);
      if (lod > 0) dress(m, x0 + 2.5, z0 + 2.5, x1 - 2.5, z1 - 2.5, top + 4, lod - 1, S.k, S.c);
    } else mass(m, S, x0, z0, x1, z1, y, top, lod);
  };

  // ---- the two towers underfoot
  HEROES.forEach(([x0, z0, x1, z1], i) => {
    const m = chunk(0, 20), S = i ? { k: K.glass, c: hex(0x5a7478), trim: hex(0xa8aca8), roof: ROOFS[0], seed: 41, bk: 1, every: 1, band: 4 } : { k: K.grid, c: hex(0x8e8e86), trim: hex(0x9a988e), roof: ROOFS[0], seed: 17, bk: 0.94, every: 1, band: 5 };
    const P = rect(x0, z0, x1, z1), lod = detail ? 3 : 1;
    m.set(mul(S.trim, 0.8), K.shop, S.seed); m.sides(x0, z0, x1, z1, GROUND, GROUND + 6);
    m.set(S.trim); m.box(x0 - 0.5, GROUND + 5.7, z0 - 0.5, x1 + 0.5, GROUND + 6.3, z1 + 0.5, true);
    for (let f = 0; f < 4; f++) {
      const a = P[f], b = P[(f + 1) % 4], F = frame(a, b), y0 = GROUND + 6, y1 = -1.2, g = facade(m, S, F, y0, y1);
      m.wall(a[0], a[1], b[0], b[1], y0, y1);
      relief(m, S, F, g, y0, y1, lod, S.trim);
      if (detail) {
        // floor edges all the way down the faces that line the canyon
        m.set(i ? mul(DARK, 1.6) : mul(S.trim, 0.85), i ? K.metal : K.trim);
        if (f === (i ? 2 : 0)) for (let j = 1; j < g.rows; j++) { const y = y0 + j * g.h; proud(m, F, 0, F.l, y - 0.15, y + 0.2, 0.35, { noEnds: true }); }
        if (i) for (let j = 1; j < g.n; j++) if (j % 3) proud(m, F, j * g.w - 0.08, j * g.w + 0.08, y0, y1, 0.25, { top: false, under: false });
      }
    }
    solid(x0, z0, x1, z1, 0);
  });

  // ---- fill the blocks
  const { blocks, streets } = layout(radius);
  const car = (m, x, z, alongX, lod) => {
    const c = pick(CARS), bus = r() < 0.06, L = bus ? 11 : 4.3, W = bus ? 2.5 : 1.8, H = bus ? 3 : 1.0, [sx, sz] = alongX ? [L, W] : [W, L];
    m.set(bus ? hex(0xc8b060) : c, K.car); m.blk(x, GROUND + 0.25, z, sx, H, sz);
    if (!bus && lod > 1) { m.set(mul(c, 0.8), K.car, 1); m.blk(x, GROUND + 1.25, z, alongX ? 2.2 : 1.5, 0.5, alongX ? 1.5 : 2.2); }
  };
  for (const b of blocks) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, lod = lodAt(cx, cz), m = chunk(cx, cz), dist = Math.hypot(cx, cz - 10);
    m.set(hex(0x8e8a82), K.pave, Math.floor(r() * 256));
    if (lod > 1) m.sides(b.x0, b.z0, b.x1, b.z1, GROUND - 0.1, GROUND + 0.15);
    m.flat(b.x0, b.z0, b.x1, b.z1, GROUND + 0.15);
    if (b.hero) continue;
    if (b.x1 > SPIRE[0] - 30 && b.x0 < SPIRE[0] + 30 && b.z1 > SPIRE[1] - 30 && b.z0 < SPIRE[1] + 30) continue;
    const e = 2.5, X0 = b.x0 + e, X1 = b.x1 - e, Z0 = b.z0 + e, Z1 = b.z1 - e, w = X1 - X0, d = Z1 - Z0;
    if (dist > 150 && r() < 0.04) { // park
      m.set(LEAF, K.green); m.flat(X0, Z0, X1, Z1, GROUND + 0.25);
      if (lod > 0) for (let i = 0; i < 14; i++) tree(m, R(X0 + 3, X1 - 3), GROUND, R(Z0 + 3, Z1 - 3), R(1, 1.6), lod);
      continue;
    }
    const h = heightAt(cx, cz, r);
    if (h > 90 || (w < 40 && d < 40 && r() < 0.5)) {
      const s = Math.min(w, d, R(28, 44)), sw = Math.min(w, s * R(0.9, 1.3)), ox = (w - sw) * r(), oz = (d - s) * r();
      building(X0 + ox, Z0 + oz, X0 + ox + sw, Z0 + oz + s, h);
      // low neighbours on what is left of the block
      if (w - sw > 16) { const left = ox > w - sw - ox; building(left ? X0 : X0 + ox + sw + 3, Z0, left ? X0 + ox - 3 : X1, Z1, R(12, 40)); }
      else if (d - s > 16) { const up = oz > d - s - oz; building(X0, up ? Z0 : Z0 + oz + s + 3, X1, up ? Z0 + oz - 3 : Z1, R(12, 40)); }
      continue;
    }
    // subdivide into lots
    const lots = [[X0, Z0, X1, Z1]], min = lod > 1 ? 16 : lod ? 22 : 30;
    for (let i = 0; i < lots.length && lots.length < 8; i++) {
      const [a, c, f, g] = lots[i], lw = f - a, ld = g - c;
      if (Math.max(lw, ld) < min * 2 || (Math.max(lw, ld) < min * 3 && r() < 0.3)) continue;
      const k = R(0.38, 0.62), gap = r() < 0.4 ? R(2, 5) : 0.3;
      if (lw > ld) { const s = a + lw * k; lots.splice(i, 1, [a, c, s - gap / 2, g], [s + gap / 2, c, f, g]); } else { const s = c + ld * k; lots.splice(i, 1, [a, c, f, s - gap / 2], [a, s + gap / 2, f, g]); }
      i--;
    }
    for (const [a, c, f, g] of lots) building(a, c, f, g, Math.max(10, Math.min(heightAt((a + f) / 2, (c + g) / 2, r) * R(0.6, 1.15), Math.max(f - a, g - c) * 4)));
    if (lod > 2) for (let x = b.x0 + 6; x < b.x1 - 4; x += 11) if (r() < 0.5) tree(m, x, GROUND, b.z1 - 1.2, 0.8, 2);
  }
  // ---- streets
  for (const s of streets) {
    const len = s.alongX ? s.x1 - s.x0 : s.z1 - s.z0, wid = s.alongX ? s.z1 - s.z0 : s.x1 - s.x0, segs = s.alongX ? Math.ceil(len / 150) : 1;
    for (let i = 0; i < segs; i++) {
      const a = i / segs * len, b = (i + 1) / segs * len;
      const x0 = s.alongX ? s.x0 + a : s.x0, x1 = s.alongX ? s.x0 + b : s.x1, z0 = s.alongX ? s.z0 : s.z0, z1 = s.z1;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (Math.hypot(cx, cz - 20) > radius) continue;
      const m = chunk(cx, cz), lod = lodAt(cx, cz), y = GROUND - 0.05;
      m.set(hex(0x44484a), K.street, s.alongX ? 0 : 1);
      // u runs along the street, v across it
      if (s.alongX) m.q(m.v(x0, y, z1, 0, 1, 0, a, 0, len, wid), m.v(x1, y, z1, 0, 1, 0, b, 0, len, wid), m.v(x1, y, z0, 0, 1, 0, b, wid, len, wid), m.v(x0, y, z0, 0, 1, 0, a, wid, len, wid));
      else m.q(m.v(x0, y, z1, 0, 1, 0, len, 0, len, wid), m.v(x1, y, z1, 0, 1, 0, len, wid, len, wid), m.v(x1, y, z0, 0, 1, 0, 0, wid, len, wid), m.v(x0, y, z0, 0, 1, 0, 0, 0, len, wid));
      if (lod > 1) for (let t = a + 8; t < b - 8; t += R(7, 22)) {
        const side = r() < 0.5 ? -1 : 1, o = side * (r() < 0.5 ? wid / 2 - 1.6 : 2.2);
        s.alongX ? car(m, s.x0 + t, cz + o, true, lod) : car(m, cx + o, s.z0 + t, false, lod);
      }
    }
  }
  // traffic on the avenue, clear of the stretch where Neo lands
  for (let x = -420; x < 420; x += R(6, 20)) {
    if (Math.abs(x) < 40) continue;
    const lane = pick([9.6, 14, 18, 22, 26, 30.4]); car(chunk(x, 20), x, lane, true, lodAt(x, 20));
  }
  // the avenue beyond the built stretch, and open ground to the horizon
  const far = new Mesh(256);
  far.set(hex(0x44484a), K.street, 0);
  for (const [a, b] of [[-1400, -300], [300, 1400]]) far.q(far.v(a, GROUND - 0.02, 40, 0, 1, 0, 0, 0, b - a, 40), far.v(b, GROUND - 0.02, 40, 0, 1, 0, b - a, 0, b - a, 40), far.v(b, GROUND - 0.02, 0, 0, 1, 0, b - a, 40, b - a, 40), far.v(a, GROUND - 0.02, 0, 0, 1, 0, 0, 40, b - a, 40));
  far.set(hex(0x6a6c68), K.far);
  const E = 1900, y = GROUND - 0.4;
  far.flat(-E, -E, E, 0, y); far.flat(-E, 40, E, E, y); far.flat(-E, 0, -300, 40, y); far.flat(300, 0, E, 40, y);
  chunks.set('ground', far);

  // ---- landmark: a stepped spire behind the far roof
  {
    const [x, z] = SPIRE, m = chunk(x, z), S = { k: K.piers, c: hex(0x9a9080), trim: hex(0xa8a090), roof: ROOFS[1], seed: 9, bk: 1.3, every: 1, band: 6 };
    let yy = GROUND;
    for (const [s, h] of [[24, 100], [19, 145], [14, 178], [10, 200], [6, 214]]) { mass(m, S, x - s, z - s, x + s, z + s, yy, GROUND + h, detail ? 2 : 0, { top: false }); yy = GROUND + h; }
    m.set(COPPER, K.metal); m.cyl(x, yy, z, 7, 18, 8, 2, false); m.set(METAL, K.metal); m.cyl(x, yy + 18, z, 1.2, 30, 6, 0.15, false);
    towers.push({ x0: x - 26, z0: z - 26, x1: x + 26, z1: z + 26, top: yy + 48, k: K.piers });
  }
  const out = [...chunks].map(([id, m]) => ({ id, ...m.out() }));
  return { chunks: out, solids, towers, tris: out.reduce((s, c) => s + c.tris, 0) };
}

// ---------------------------------------------------------------- baked light
// For every column of the map: the height below which it lies in shadow, for each sun direction,
// and the mean height of its surroundings for occlusion. Heights are metres above GROUND.
export function bakeLight(solids, suns, N = 512, M = MAP, blur = true) {
  const cell = M.size / N, H = new Float32Array(N * N);
  for (const [x0, z0, x1, z1, h] of solids) {
    const i0 = Math.max(0, Math.round((x0 - M.x0) / cell)), i1 = Math.min(N, Math.round((x1 - M.x0) / cell)), j0 = Math.max(0, Math.round((z0 - M.z0) / cell)), j1 = Math.min(N, Math.round((z1 - M.z0) / cell));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (H[j * N + i] < h) H[j * N + i] = h;
  }
  const shade = suns.map(([sx, sy, sz]) => {
    const S = new Float32Array(N * N), alongX = Math.abs(sx) >= Math.abs(sz), a = alongX ? sx : sz, b = alongX ? sz : sx;
    const dir = a > 0 ? -1 : 1, slope = b / Math.abs(a), drop = sy / Math.abs(a) * cell;
    const at = (p, q) => (alongX ? q * N + p : p * N + q);
    for (let n = 1; n < N; n++) {
      const p = dir > 0 ? n : N - 1 - n, pp = p - dir;
      for (let q = 0; q < N; q++) {
        const f = q + slope, q0 = Math.floor(f), t = f - q0;
        if (q0 < 0 || q0 >= N - 1) continue;
        const k0 = at(pp, q0), k1 = at(pp, q0 + 1);
        const v = (Math.max(H[k0], S[k0]) * (1 - t) + Math.max(H[k1], S[k1]) * t) - drop;
        S[at(p, q)] = v > 0 ? v : 0;
      }
    }
    return S;
  });
  // box blur, twice
  if (!blur) return { N, H, shade };
  let A = H.slice(); const B = new Float32Array(N * N), rad = Math.max(1, Math.round(14 / cell));
  for (let pass = 0; pass < 2; pass++) for (const horiz of [true, false]) {
    for (let q = 0; q < N; q++) {
      const at = p => (horiz ? q * N + p : p * N + q); let acc = 0;
      for (let p = -rad; p <= rad; p++) acc += A[at(Math.min(N - 1, Math.max(0, p)))];
      for (let p = 0; p < N; p++) { B[at(p)] = acc / (2 * rad + 1); acc += A[at(Math.min(N - 1, p + rad + 1))] - A[at(Math.max(0, p - rad))]; }
    }
    A = B.slice();
  }
  return { N, H, shade, mean: A };
}
