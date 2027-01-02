// Allocation-free collision queries against core/world.js colliders.

export class Collide {
  constructor() { this.world = null; this.hit = { nx: 0, ny: 1, nz: 0, d: 0, col: null, t: 0 }; this.list = []; this.stamp = 0; }

  set(world) { this.world = world || null; }
  get floor() { return this.world ? this.world.floor : 0; }
  get killY() { return this.world ? this.world.killY : -50; }

  // Colliders whose cells touch the box. Result is shared; copy if kept.
  query(x0, z0, x1, z1, out = this.list) {
    out.length = 0; const w = this.world; if (!w) return out;
    const st = ++this.stamp;
    for (const c of w.big) if (!c.off && c.shot) { c._fx = st; out.push(c); }
    const s = w.cell, i0 = Math.floor(x0 / s), i1 = Math.floor(x1 / s), j0 = Math.floor(z0 / s), j1 = Math.floor(z1 / s);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 64) { for (const c of w.cols) if (!c.off && c.shot && c._fx !== st) out.push(c); return out; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = w.grid.get(i * 73856093 ^ j * 19349663); if (!a) continue;
      for (let k = 0; k < a.length; k++) { const c = a[k]; if (c.off || !c.shot || c._fx === st) continue; c._fx = st; if (c.x + c.rad < x0 || c.x - c.rad > x1 || c.z + c.rad < z0 || c.z - c.rad > z1) continue; out.push(c); }
    }
    return out;
  }

  // Highest surface at or below y (with a little tolerance). -Infinity when none.
  ground(x, y, z, tol = 0.05) {
    const w = this.world; if (!w) return y >= -tol ? 0 : -Infinity;
    let best = w.floor !== null && w.floor <= y + tol ? w.floor : -Infinity;
    const L = this.query(x, z, x, z);
    for (let i = 0; i < L.length; i++) { const t = topOf(L[i], x, z); if (t <= y + tol && t > best) best = t; }
    return best;
  }
  groundMat(x, y, z) {
    const w = this.world; if (!w) return 'concrete';
    let best = w.floor ?? -Infinity, m = w.floorMat;
    for (const c of this.query(x, z, x, z)) { const t = topOf(c, x, z); if (t <= y + 0.1 && t >= best) { best = t; m = c.mat; } }
    return m;
  }
  // Topmost surface in the column (for rain).
  roof(x, z, below = Infinity) {
    const w = this.world; if (!w) return 0;
    let best = w.floor ?? -Infinity;
    for (const c of this.query(x, z, x, z)) { const t = topOf(c, x, z); if (t > best && t <= below) best = t; }
    return best;
  }
  ceiling(x, y, z) {
    let best = Infinity;
    for (const c of this.query(x, z, x, z)) if (c.type !== 'ramp' && c.y0 >= y && c.y0 < best && topOf(c, x, z) > -Infinity) best = c.y0;
    return best;
  }

  // Sphere penetration against one collider. Fills this.hit and returns true on contact.
  sphere(c, x, y, z, r) {
    if (y + r < c.y0 || y - r > c.y1) return false;
    const dx = x - c.x, dz = z - c.z; if (Math.abs(dx) > c.rad + r || Math.abs(dz) > c.rad + r) return false;
    const h = this.hit; h.col = c;
    if (c.type === 'cyl') {
      const l = Math.hypot(dx, dz), side = c.r + r - l; if (side <= 0) return false;
      const up = c.y1 + r - y, dn = y - (c.y0 - r);
      if (up < side && up <= dn) { h.nx = 0; h.ny = 1; h.nz = 0; h.d = up; }
      else if (dn < side) { h.nx = 0; h.ny = -1; h.nz = 0; h.d = dn; }
      else { h.nx = l > 1e-6 ? dx / l : 1; h.ny = 0; h.nz = l > 1e-6 ? dz / l : 0; h.d = side; }
      return true;
    }
    const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
    if (Math.abs(lx) > c.hx + r || Math.abs(lz) > c.hz + r) return false;
    let top = c.y1, slope = 0;
    if (c.type === 'ramp') { slope = (c.y1 - c.y0) / (2 * c.hz); top = c.y0 + slope * (Math.min(c.hz, Math.max(-c.hz, lz)) + c.hz); if (y - r > top) return false; }
    const qx = Math.min(c.hx, Math.max(-c.hx, lx)), qy = Math.min(top, Math.max(c.y0, y)), qz = Math.min(c.hz, Math.max(-c.hz, lz));
    let nx = lx - qx, ny = y - qy, nz = lz - qz; const l = Math.hypot(nx, ny, nz);
    if (l > 1e-6) { if (l >= r) return false; nx /= l; ny /= l; nz /= l; h.d = r - l; }
    else {
      const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz), pu = top - y, pd = y - c.y0, m = Math.min(px, pz, pu, pd);
      nx = ny = nz = 0; h.d = m + r;
      if (m === pu) ny = 1; else if (m === px) nx = lx < 0 ? -1 : 1; else if (m === pz) nz = lz < 0 ? -1 : 1; else ny = -1;
    }
    if (slope && ny > 0.5) { const k = 1 / Math.hypot(1, slope); nx = 0; ny = k; nz = -slope * k; }
    h.nx = nx * c.cos + nz * c.sin; h.ny = ny; h.nz = -nx * c.sin + nz * c.cos;
    return true;
  }

  // First contact of a sphere with the world (floor included).
  contact(x, y, z, r, list) {
    const f = this.floor;
    if (f !== null && y - r < f && y > f - 1) { const h = this.hit; h.nx = 0; h.ny = 1; h.nz = 0; h.d = f - (y - r); h.col = null; return h; }
    const L = list || this.query(x - r, z - r, x + r, z + r);
    for (let i = 0; i < L.length; i++) if (this.sphere(L[i], x, y, z, r)) return this.hit;
    return null;
  }

  ray(o, d, max = 100) { return this.world ? this.world.raycast(o, d, max, 'shot') : (d[1] < 0 && o[1] >= 0 && -o[1] / d[1] < max ? { t: -o[1] / d[1], pos: [o[0] - d[0] * o[1] / d[1], 0, o[2] - d[2] * o[1] / d[1]], normal: [0, 1, 0], mat: 'concrete', col: null } : null); }

  // Find the surface nearest a point: used when an impact arrives without a normal.
  probe(p, dir, reach = 0.35) {
    if (dir) {
      const o = [p[0] - dir[0] * reach, p[1] - dir[1] * reach, p[2] - dir[2] * reach];
      const h = this.ray(o, dir, reach * 2); if (h) return h;
    }
    const c = this.contact(p[0], p[1], p[2], reach);
    if (c) return { t: 0, pos: [p[0] + c.nx * (c.d - reach), p[1] + c.ny * (c.d - reach), p[2] + c.nz * (c.d - reach)], normal: [c.nx, c.ny, c.nz], mat: c.col ? c.col.mat : this.world?.floorMat || 'concrete', col: c.col };
    return null;
  }
}

export function topOf(c, x, z) {
  const dx = x - c.x, dz = z - c.z;
  if (c.type === 'cyl') return dx * dx + dz * dz <= c.r * c.r ? c.y1 : -Infinity;
  const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
  if (Math.abs(lx) > c.hx || Math.abs(lz) > c.hz) return -Infinity;
  return c.type === 'ramp' ? c.y0 + (c.y1 - c.y0) * (lz + c.hz) / (2 * c.hz) : c.y1;
}
