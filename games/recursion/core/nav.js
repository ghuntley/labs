// Walking, sliding and path finding over a layout.
export function inside(l, x, z, r = 0) {
  if (l.round && Math.hypot(x, z) > l.round - r) return false;
  for (const a of l.areas) if (x >= a[0] + r && x <= a[2] - r && z >= a[1] + r && z <= a[3] - r) return true;
  // seams between areas
  if (r > 0) {
    const raw = (px, pz) => l.areas.some(a => px >= a[0] && px <= a[2] && pz >= a[1] && pz <= a[3]);
    return raw(x - r, z) && raw(x + r, z) && raw(x, z - r) && raw(x, z + r);
  }
  return false;
}
export function blocked(l, x, z, r) {
  for (const b of l.blocks) {
    if (b.length === 3) { if (Math.hypot(x - b[0], z - b[1]) < b[2] + r) return b; }
    else if (x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) return b;
  }
  return null;
}
export const free = (l, x, z, r = 0.3) => inside(l, x, z, r) && !blocked(l, x, z, r);

// Slide along walls and around blockers.
export function moveBody(l, p, dx, dz, r = 0.3) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2)); dx /= n; dz /= n;
  for (let i = 0; i < n; i++) {
    if (free(l, p.x + dx, p.z + dz, r)) { p.x += dx; p.z += dz; continue; }
    if (!free(l, p.x, p.z, r)) { // started inside something: walk out freely
      if (inside(l, p.x + dx, p.z + dz, 0)) { p.x += dx; p.z += dz; } continue;
    }
    if (free(l, p.x + dx, p.z, r)) p.x += dx;
    else if (free(l, p.x, p.z + dz, r)) p.z += dz;
    else { // nudge around round blockers
      const b = blocked(l, p.x + dx, p.z + dz, r);
      if (b && b.length === 3) {
        let nx = p.x - b[0], nz = p.z - b[1]; const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d;
        let tx = -nz, tz = nx; if (tx * dx + tz * dz < 0) { tx = -tx; tz = -tz; }
        const s = Math.hypot(dx, dz); if (free(l, p.x + tx * s, p.z + tz * s, r)) { p.x += tx * s; p.z += tz * s; }
      }
    }
  }
}

// Coarse grid path for followers, chasers and the autopilot.
const grids = new Map();
function grid(l) {
  if (grids.has(l)) return grids.get(l);
  const x0 = Math.min(...l.areas.map(a => a[0])), z0 = Math.min(...l.areas.map(a => a[1])), x1 = Math.max(...l.areas.map(a => a[2])), z1 = Math.max(...l.areas.map(a => a[3]));
  const c = Math.max(0.4, Math.max(x1 - x0, z1 - z0) / 220), w = Math.ceil((x1 - x0) / c) + 1, h = Math.ceil((z1 - z0) / c) + 1, ok = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) ok[j * w + i] = free(l, x0 + i * c, z0 + j * c, 0.36) ? 1 : 0;
  const g = { x0, z0, c, w, h, ok }; grids.set(l, g); return g;
}
export function clearLine(l, ax, az, bx, bz, r = 0.33) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.3);
  for (let i = 1; i < n; i++) { const t = i / n; if (!free(l, ax + (bx - ax) * t, az + (bz - az) * t, r)) return false; }
  return true;
}
export function findPath(l, ax, az, bx, bz) {
  if (clearLine(l, ax, az, bx, bz)) return [[bx, bz]];
  const g = grid(l), cell = (x, z) => {
    let i = Math.max(0, Math.min(g.w - 1, Math.round((x - g.x0) / g.c))), j = Math.max(0, Math.min(g.h - 1, Math.round((z - g.z0) / g.c)));
    if (g.ok[j * g.w + i]) return j * g.w + i;
    for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < g.w && b < g.h && g.ok[b * g.w + a]) return b * g.w + a;
    }
    return j * g.w + i;
  };
  const s = cell(ax, az), t = cell(bx, bz), prev = new Int32Array(g.w * g.h).fill(-1), q = [s]; prev[s] = s;
  for (let k = 0; k < q.length; k++) {
    const u = q[k]; if (u === t) break; const i = u % g.w, j = (u / g.w) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.w || b >= g.h) continue; const v = b * g.w + a;
      if (prev[v] >= 0 || !g.ok[v]) continue; prev[v] = u; q.push(v);
    }
  }
  if (prev[t] < 0) return [[bx, bz]];
  const pts = []; for (let u = t; u !== s; u = prev[u]) pts.push([g.x0 + (u % g.w) * g.c, g.z0 + ((u / g.w) | 0) * g.c]);
  pts.reverse();
  const out = []; let cx = ax, cz = az, k = 0;
  while (k < pts.length) {
    let m = Math.min(pts.length - 1, k + 40); while (m > k && !clearLine(l, cx, cz, pts[m][0], pts[m][1])) m--;
    out.push(pts[m]); [cx, cz] = pts[m]; k = m + 1;
  }
  out.push([bx, bz]); return out;
}
