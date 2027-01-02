import { clamp, dist2 } from './util.js';

// Grid path search over a layout's walkable area.
export function findPath(L, from, to, cell = 0.75) {
  const b = L.path && !L.roomSize ? { x0: Math.min(from.x, to.x) - 30, x1: Math.max(from.x, to.x) + 30, z0: -L.path.len - 4, z1: 6 } : L.bounds;
  const W = Math.ceil((b.x1 - b.x0) / cell) + 1, H = Math.ceil((b.z1 - b.z0) / cell) + 1;
  const idx = (x, z) => clamp(Math.round((z - b.z0) / cell), 0, H - 1) * W + clamp(Math.round((x - b.x0) / cell), 0, W - 1);
  const pos = i => ({ x: b.x0 + (i % W) * cell, z: b.z0 + Math.floor(i / W) * cell });
  const free = new Int8Array(W * H);
  const ok = i => {
    if (!free[i]) { const q = pos(i), c = L.confine({ ...q }, 0.4); free[i] = Math.hypot(c.x - q.x, c.z - q.z) < 0.05 ? 1 : 2; }
    return free[i] === 1;
  };
  const s = idx(from.x, from.z), g = idx(to.x, to.z);
  const prev = new Int32Array(W * H).fill(-1); prev[s] = s;
  const queue = [s]; let best = s, bd = 1e9;
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h], q = pos(i), d = dist2(q, to);
    if (d < bd) { bd = d; best = i; }
    if (i === g || d < 1.2) { best = i; break; }
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (prev[j] >= 0 || !ok(j)) continue;
      if (dx && dy && (!ok(y * W + nx) || !ok(ny * W + x))) continue;
      prev[j] = i; queue.push(j);
    }
  }
  const out = [];
  for (let i = best; i !== s; i = prev[i]) out.push(pos(i));
  out.reverse(); out.push({ x: to.x, z: to.z });
  return out;
}

export function open(L, a, b, pad = 0.45) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
  for (let i = 1; i < n; i++) if (L.blocked(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, pad)) return false;
  return true;
}
