// The passages inside Rorschach: chambers joined by winding tubes, and the skin grown around them.
// Pure geometry, shared by simulation and scenery.
import { rng, hashStr, clamp, lerp, noise, fbm } from './util.js';

// Chambers: name -> [x, y, z, radius]. Tubes: [from, to, radius, bend].
export class Gut {
  constructor(id, nodes, links, o = {}) {
    this.id = id; this.r = rng(hashStr(id)); this.seed = hashStr(id) % 997; this.squash = o.squash ?? 0.85;
    this.nodes = {}; this.list = []; this.links = []; this.segs = [];
    for (const [k, [x, y, z, r]] of Object.entries(nodes)) { const n = { k, i: this.list.length, x, y, z, r, adj: [] }; this.nodes[k] = n; this.list.push(n); }
    for (const [a, b, r = 2.3, bend = 0, lift = 0] of links) this.link(this.nodes[a], this.nodes[b], r, bend, lift);
    const P = this.segs.flatMap(s => [s.a, s.b]).concat(this.list);
    const pad = 12;
    this.box = { x0: Math.min(...P.map(p => p.x)) - pad, x1: Math.max(...P.map(p => p.x)) + pad, y0: Math.min(...P.map(p => p.y)) - pad, y1: Math.max(...P.map(p => p.y)) + pad, z0: Math.min(...P.map(p => p.z)) - pad, z1: Math.max(...P.map(p => p.z)) + pad };
  }
  link(A, B, r, bend, lift) {
    const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, n = Math.max(2, Math.ceil(L / 3));
    const ph = this.r() * 6.28, pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, w = Math.sin(t * Math.PI), off = bend * w + Math.sin(t * 6.28 + ph) * 0.5 * w;
      pts.push({ x: A.x + dx * t + nx * off, y: lerp(A.y, B.y, t * t * (3 - 2 * t)) + lift * w, z: A.z + dz * t + nz * off });
    }
    const link = { a: A, b: B, r, pts, len: 0, segs: [] };
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      const s = { a, b, r, l, at: link.len, link, ex: b.x - a.x, ez: b.z - a.z };
      link.len += l; link.segs.push(s); this.segs.push(s);
    }
    this.links.push(link);
    A.adj.push({ to: B, link, pts }); B.adj.push({ to: A, link, pts: pts.slice().reverse() });
    return link;
  }
  // The point on the centre line nearest (x, z), with the room around it.
  near(x, z) {
    let best = null, bd = 1e9;
    for (const n of this.list) { const d = Math.hypot(x - n.x, z - n.z) - n.r; if (d < bd) { bd = d; best = { x: n.x, y: n.y, z: n.z, r: n.r, node: n, d }; } }
    for (const s of this.segs) {
      const t = clamp(((x - s.a.x) * s.ex + (z - s.a.z) * s.ez) / (s.l * s.l), 0, 1), cx = s.a.x + s.ex * t, cz = s.a.z + s.ez * t, d = Math.hypot(x - cx, z - cz) - s.r;
      if (d < bd) { bd = d; best = { x: cx, y: lerp(s.a.y, s.b.y, t), z: cz, r: s.r, seg: s, t, d }; }
    }
    return best;
  }
  // Height of the centre line, blended where passages meet.
  height(x, z) {
    let sum = 0, wsum = 0;
    const add = (d, y) => { const w = 1 / (0.5 + Math.max(0, d + 1) ** 2) ** 2; sum += y * w; wsum += w; };
    for (const n of this.list) add(Math.hypot(x - n.x, z - n.z) - n.r * 0.7, n.y);
    for (const s of this.segs) { const t = clamp(((x - s.a.x) * s.ex + (z - s.a.z) * s.ez) / (s.l * s.l), 0, 1); add(Math.hypot(x - s.a.x - s.ex * t, z - s.a.z - s.ez * t) - s.r * 0.3, lerp(s.a.y, s.b.y, t)); }
    return sum / wsum;
  }
  confine(p, rad) {
    const keep = Math.max(0.9, rad + 0.7); // bodies stay off the walls
    let bx = p.x, bz = p.z, bd = 1e9;
    const tryAt = (cx, cz, r) => {
      const m = Math.max(0.2, r - keep), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d <= m) { bd = 0; bx = p.x; bz = p.z; return; }
      const e = d - m; if (e < bd) { bd = e; bx = cx + dx / d * m; bz = cz + dz / d * m; }
    };
    for (const n of this.list) { tryAt(n.x, n.z, n.r); if (!bd) return p; }
    for (const s of this.segs) { const t = clamp(((p.x - s.a.x) * s.ex + (p.z - s.a.z) * s.ez) / (s.l * s.l), 0, 1); tryAt(s.a.x + s.ex * t, s.a.z + s.ez * t, s.r); if (!bd) return p; }
    p.x = bx; p.z = bz; return p;
  }
  // Drift from (x0, z0) to where p now is. Pressing against the lip of a passage slides the body into it.
  slide(p, x0, z0, rad) {
    const dx = p.x - x0, dz = p.z - z0, want = Math.hypot(dx, dz);
    this.confine(p, rad);
    if (want < 1e-5 || Math.hypot(p.x - x0, p.z - z0) > want * 0.6) return p;
    let best = null, bs = 0.3;
    for (const n of this.list) {
      if (Math.hypot(x0 - n.x, z0 - n.z) > n.r + 1.5) continue;
      for (const e of n.adj) {
        const q = e.pts.find(q => Math.hypot(q.x - n.x, q.z - n.z) > n.r + 0.5) || e.to;
        const qx = q.x - x0, qz = q.z - z0, l = Math.hypot(qx, qz) || 1;
        if (l > n.r + 3) continue;
        const s = (qx * dx + qz * dz) / (l * want);
        if (s > bs) { bs = s; best = [qx / l, qz / l]; }
      }
    }
    if (best) {
      const q = this.confine({ x: x0 + best[0] * want, z: z0 + best[1] * want }, rad);
      if (Math.hypot(q.x - x0, q.z - z0) > Math.hypot(p.x - x0, p.z - z0)) { p.x = q.x; p.z = q.z; }
    }
    return p;
  }
  inside(x, z, rad = 0.3) { const q = this.confine({ x, z }, rad); return Math.abs(q.x - x) + Math.abs(q.z - z) < 0.02; }
  clear(ax, az, bx, bz) { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6); for (let i = 1; i < n; i++) if (!this.inside(lerp(ax, bx, i / n), lerp(az, bz, i / n), 0.6)) return false; return true; }

  // Ways off a point onto the graph: [{ node, cost, pts }].
  exits(x, z) {
    const q = this.near(x, z);
    if (q.node) return [{ node: q.node, cost: Math.hypot(x - q.x, z - q.z), pts: [q.node] }];
    const L = q.seg.link, i = L.segs.indexOf(q.seg), along = q.seg.at + q.t * q.seg.l;
    return [{ node: L.a, cost: along, pts: L.pts.slice(0, i + 1).reverse() }, { node: L.b, cost: L.len - along, pts: L.pts.slice(i + 1) }];
  }
  route(ax, az, bx, bz) {
    if (this.clear(ax, az, bx, bz)) return [{ x: bx, z: bz }];
    const A = this.near(ax, az), B = this.near(bx, bz);
    let pts;
    if (A.seg && B.seg && A.seg.link === B.seg.link) {
      const L = A.seg.link, i = L.segs.indexOf(A.seg), j = L.segs.indexOf(B.seg);
      pts = i <= j ? L.pts.slice(i + 1, j + 1) : L.pts.slice(j + 1, i + 1).reverse();
    } else {
      const dist = new Map(), prev = new Map(), open = new Set();
      for (const e of this.exits(ax, az)) { dist.set(e.node, e.cost); prev.set(e.node, { pts: e.pts }); open.add(e.node); }
      const done = new Set();
      while (open.size) {
        let n = null; for (const o of open) if (!n || dist.get(o) < dist.get(n)) n = o;
        open.delete(n); done.add(n);
        for (const { to, link, pts: p } of n.adj) {
          const c = dist.get(n) + link.len;
          if (!done.has(to) && c < (dist.get(to) ?? 1e9)) { dist.set(to, c); prev.set(to, { from: n, pts: p }); open.add(to); }
        }
      }
      let best = null, bc = 1e9;
      for (const e of this.exits(bx, bz)) { const c = (dist.get(e.node) ?? 1e9) + e.cost; if (c < bc) { bc = c; best = e; } }
      if (!best) return [{ x: bx, z: bz }];
      pts = best.pts.slice().reverse();
      for (let n = best.node; n;) { const pr = prev.get(n); pts = pr.pts.concat(pts); n = pr.from; }
    }
    pts = pts.map(p => ({ x: p.x, z: p.z })); pts.push({ x: bx, z: bz });
    const out = []; let cx = ax, cz = az, i = 0;
    while (i < pts.length) {
      let j = i; while (j + 1 < pts.length && j - i < 12 && this.clear(cx, cz, pts[j + 1].x, pts[j + 1].z)) j++;
      out.push(pts[j]); cx = pts[j].x; cz = pts[j].z; i = j + 1;
    }
    return out;
  }
  length(ax, az, bx, bz) { let l = 0, x = ax, z = az; for (const p of this.route(ax, az, bx, bz)) { l += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; } return l; }
  // A point `f` of the way along the tube joining two chambers.
  along(a, b, f) {
    const e = this.nodes[a].adj.find(q => q.to.k === b), u = clamp(f, 0, 1) * (e.pts.length - 1), i = Math.min(e.pts.length - 2, Math.floor(u)), t = u - i, p = e.pts[i], q = e.pts[i + 1];
    return { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), z: lerp(p.z, q.z, t), yaw: Math.atan2(q.x - p.x, q.z - p.z), r: e.link.r };
  }

  // Signed distance to the wall: negative inside.
  sdf(x, y, z, rough = true) {
    const k = 1 / this.squash; let d = 1e9;
    const join = (a, b, s = 1.6) => { const h = clamp(0.5 + 0.5 * (b - a) / s, 0, 1); return lerp(b, a, h) - s * h * (1 - h); };
    for (const n of this.list) { const dx = x - n.x, dy = (y - n.y) * (n.r > 4 ? 1.35 : k), dz = z - n.z; if (Math.abs(dx) > n.r + 4 || Math.abs(dz) > n.r + 4) continue; d = join(d, Math.hypot(dx, dy, dz) - n.r); }
    for (const s of this.segs) {
      if (Math.abs(x - s.a.x) > s.r + s.l + 3 || Math.abs(z - s.a.z) > s.r + s.l + 3) continue;
      const ey = s.b.y - s.a.y, px = x - s.a.x, py = y - s.a.y, pz = z - s.a.z;
      const t = clamp((px * s.ex + py * ey + pz * s.ez) / (s.l * s.l + ey * ey), 0, 1);
      const along = s.at + t * s.l, rib = 0.16 * Math.sin(along * 1.7) + 0.12 * Math.sin(along * 0.43 + s.link.a.i);
      d = join(d, Math.hypot(px - s.ex * t, (py - ey * t) * k, pz - s.ez * t) - s.r - rib, 0.6);
    }
    if (rough && d < 3 && d > -3) d += (fbm(x * 0.35 + y * 0.21, z * 0.35 - y * 0.27, this.seed, 2) - 0.5) * 0.9 + (noise(x * 1.1 + y, z * 1.1, this.seed + 5) - 0.5) * 0.25;
    return d;
  }
  // Where a ray from inside meets the wall.
  wall(x, y, z, dx, dy, dz) {
    let t = 0; for (let i = 0; i < 60; i++) { const d = -this.sdf(x + dx * t, y + dy * t, z + dz * t); if (d < 0.03) break; t += Math.max(0.05, d * 0.8); if (t > 30) break; }
    return { x: x + dx * t, y: y + dy * t, z: z + dz * t, t };
  }
}

// Grows the skin over a Gut by surface nets. Returns plain arrays; faces look inward.
export function skin(G, cell = 0.5, tile = 3) {
  const key = `${G.id}:${cell}`;
  if (cache.has(key)) return cache.get(key);
  const B = G.box, nx = Math.ceil((B.x1 - B.x0) / cell) + 1, ny = Math.ceil((B.y1 - B.y0) / cell) + 1, nz = Math.ceil((B.z1 - B.z0) / cell) + 1;
  const F = new Float32Array(nx * ny * nz).fill(1e9), id = (i, j, k) => (k * ny + j) * nx + i;
  const k = 1 / G.squash;
  const join = (a, b, s) => { const h = clamp(0.5 + 0.5 * (b - a) / s, 0, 1); return lerp(b, a, h) - s * h * (1 - h); };
  const span = (lo, hi, o, n) => [Math.max(0, Math.floor((lo - o) / cell)), Math.min(n - 1, Math.ceil((hi - o) / cell))];
  const splat = (lo, hi, f, s) => {
    const [i0, i1] = span(lo[0] - 3, hi[0] + 3, B.x0, nx), [j0, j1] = span(lo[1] - 3, hi[1] + 3, B.y0, ny), [k0, k1] = span(lo[2] - 3, hi[2] + 3, B.z0, nz);
    for (let c = k0; c <= k1; c++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = id(i, j, c); F[q] = join(F[q], f(B.x0 + i * cell, B.y0 + j * cell, B.z0 + c * cell), s); }
  };
  for (const n of G.list) { const s = n.r > 4 ? 1.35 : k; splat([n.x - n.r, n.y - n.r, n.z - n.r], [n.x + n.r, n.y + n.r, n.z + n.r], (x, y, z) => Math.hypot(x - n.x, (y - n.y) * s, z - n.z) - n.r, 1.6); }
  for (const s of G.segs) {
    const ey = s.b.y - s.a.y, l2 = s.l * s.l + ey * ey;
    splat([Math.min(s.a.x, s.b.x) - s.r, Math.min(s.a.y, s.b.y) - s.r, Math.min(s.a.z, s.b.z) - s.r], [Math.max(s.a.x, s.b.x) + s.r, Math.max(s.a.y, s.b.y) + s.r, Math.max(s.a.z, s.b.z) + s.r], (x, y, z) => {
      const px = x - s.a.x, py = y - s.a.y, pz = z - s.a.z, t = clamp((px * s.ex + py * ey + pz * s.ez) / l2, 0, 1), along = s.at + t * s.l;
      return Math.hypot(px - s.ex * t, (py - ey * t) * k, pz - s.ez * t) - s.r - (0.16 * Math.sin(along * 1.7) + 0.12 * Math.sin(along * 0.43 + s.link.a.i));
    }, 0.6);
  }
  for (let c = 0; c < nz; c++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = id(i, j, c), d = F[q]; if (d > 3 || d < -3) continue;
    const x = B.x0 + i * cell, y = B.y0 + j * cell, z = B.z0 + c * cell;
    F[q] = d + (fbm(x * 0.35 + y * 0.21, z * 0.35 - y * 0.27, G.seed, 2) - 0.5) * 0.9 + (noise(x * 1.1 + y, z * 1.1, G.seed + 5) - 0.5) * 0.25;
  }
  const V = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [];
  const off = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const f8 = new Float32Array(8);
  for (let c = 0; c < nz - 1; c++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = id(i, j, c); let m = 0;
    for (let e = 0; e < 8; e++) { f8[e] = F[q + off[e]]; if (f8[e] < 0) m++; }
    if (m === 0 || m === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((f8[a] < 0) === (f8[b] < 0)) continue;
      const t = f8[a] / (f8[a] - f8[b]);
      sx += lerp(a & 1, b & 1, t); sy += lerp((a >> 1) & 1, (b >> 1) & 1, t); sz += lerp(a >> 2, b >> 2, t); n++;
    }
    V[q] = P.length / 3;
    P.push(B.x0 + (i + sx / n) * cell, B.y0 + (j + sy / n) * cell, B.z0 + (c + sz / n) * cell);
    const gx = f8[1] + f8[3] + f8[5] + f8[7] - f8[0] - f8[2] - f8[4] - f8[6], gy = f8[2] + f8[3] + f8[6] + f8[7] - f8[0] - f8[1] - f8[4] - f8[5], gz = f8[4] + f8[5] + f8[6] + f8[7] - f8[0] - f8[1] - f8[2] - f8[3];
    const l = Math.hypot(gx, gy, gz) || 1; N.push(-gx / l, -gy / l, -gz / l);
  }
  // Each quad is mapped along the axis it faces most; vertices are shared within one such mapping.
  const pos = [], nrm = [], uv = [], col = [], idx = [], seen = new Map();
  const vert = (v, ax) => {
    const key2 = v * 3 + ax; let o = seen.get(key2); if (o !== undefined) return o;
    o = pos.length / 3; seen.set(key2, o);
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    pos.push(x, y, z); nrm.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
    if (ax === 0) uv.push(z / tile, y / tile); else if (ax === 1) uv.push(x / tile, z / tile); else uv.push(x / tile, y / tile);
    const t = noise(x * 0.12 + y * 0.1, z * 0.12, G.seed + 9), u = 0.75 + 0.5 * noise(x * 0.5, z * 0.5 + y * 0.4, G.seed + 3);
    col.push(u * (0.9 + t * 0.3), u * (0.85 + (1 - t) * 0.15), u * 0.9, 0.7 + 0.3 * t);
    return o;
  };
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    let X = 0, Y = 0, Z = 0; for (const v of [a, b, c, d]) { X += N[v * 3]; Y += N[v * 3 + 1]; Z += N[v * 3 + 2]; }
    const ax = Math.abs(X) > Math.abs(Y) && Math.abs(X) > Math.abs(Z) ? 0 : Math.abs(Y) > Math.abs(Z) ? 1 : 2;
    const A = vert(a, ax), Bq = vert(b, ax), C = vert(c, ax), D = vert(d, ax);
    if (flip) idx.push(A, C, Bq, A, D, C); else idx.push(A, Bq, C, A, C, D);
  };
  const sy = nx, sz = nx * ny;
  for (let c = 1; c < nz - 1; c++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const q = id(i, j, c), s = F[q] < 0;
    if (s !== (F[q + 1] < 0)) quad(V[q - sy - sz], V[q - sz], V[q], V[q - sy], s);
    if (s !== (F[q + sy] < 0)) quad(V[q - 1 - sz], V[q - 1], V[q], V[q - sz], s);
    if (s !== (F[q + sz] < 0)) quad(V[q - 1 - sy], V[q - sy], V[q], V[q - 1], s);
  }
  const out = { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), uv: Float32Array.from(uv), col: Float32Array.from(col), idx: Uint32Array.from(idx) };
  cache.set(key, out);
  return out;
}
const cache = new Map();
