// Coarse walk grid and A* for nestmates and the autopilot.
import { HALF, inside, inZone } from './layout.js';

const CELL = 4, N = Math.ceil((HALF * 2) / CELL);
const cache = new Map();
const toC = v => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL)));
const toW = c => -HALF + (c + 0.5) * CELL;

export function grid(L) {
  let g = cache.get(L.id);
  if (g) return g;
  const cost = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = toW(i), z = toW(j), b = L.base(x, z);
    let c = 1;
    for (const s of L.solids) {
      if (s.kind === 'sidewalk' || s.y1 <= b + 1.1 || s.y0 >= b + 2.5) continue;
      if (inside(s, x, z, 2.6)) { c = 0; break; }
    }
    if (c) {
      if (L.snares.some(q => inZone(q, x, z, 1))) c = 6;
      else if (L.water.some(q => inZone(q, x, z))) c = 2.5;
      else if (L.lanes.some(l => !l.push && Math.abs((l.axis === 'z' ? x : z) - l.at) < l.width / 2)) c = 1.6;
    }
    cost[j * N + i] = c;
  }
  g = { cost };
  cache.set(L.id, g);
  return g;
}

function nearestFree(g, i, j) {
  if (g.cost[j * N + i]) return j * N + i;
  for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
    const a = i + di, b = j + dj;
    if (a >= 0 && b >= 0 && a < N && b < N && g.cost[b * N + a]) return b * N + a;
  }
  return j * N + i;
}

export function walkable(L, x, z) { return grid(L).cost[toC(z) * N + toC(x)] > 0; }

export function lineClear(L, ax, az, bx, bz) {
  const g = grid(L), d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 2);
  for (let k = 1; k < n; k++) {
    const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
    const c = g.cost[toC(z) * N + toC(x)];
    if (!c || c >= 6) return false;
  }
  return true;
}

export function findPath(L, ax, az, bx, bz) {
  if (lineClear(L, ax, az, bx, bz)) return [{ x: bx, z: bz }];
  const g = grid(L);
  const s = nearestFree(g, toC(ax), toC(az)), e = nearestFree(g, toC(bx), toC(bz));
  const gs = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N);
  const ei = e % N, ej = (e / N) | 0;
  const heap = [[0, s]];
  gs[s] = 0;
  const push = (f, n) => { heap.push([f, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top[1]; };
  while (heap.length) {
    const n = pop();
    if (n === e) break;
    if (done[n]) continue;
    done[n] = 1;
    const i = n % N, j = (n / N) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= N || b >= N) continue;
      const k = b * N + a, c = g.cost[k];
      if (!c || done[k]) continue;
      if (di && dj && (!g.cost[j * N + a] || !g.cost[b * N + i])) continue;
      const v = gs[n] + c * (di && dj ? 1.414 : 1);
      if (v < gs[k]) { gs[k] = v; from[k] = n; push(v + Math.hypot(a - ei, b - ej), k); }
    }
  }
  if (s !== e && from[e] < 0) return [{ x: bx, z: bz }];
  const raw = [];
  for (let n = e; n !== s && n >= 0; n = from[n]) raw.push({ x: toW(n % N), z: toW((n / N) | 0) });
  raw.reverse();
  raw.push({ x: bx, z: bz });
  // String-pull.
  const out = [];
  let cx = ax, cz = az, k = 0;
  while (k < raw.length) {
    let far = k;
    for (let m = Math.min(raw.length - 1, k + 20); m > k; m--) if (lineClear(L, cx, cz, raw[m].x, raw[m].z)) { far = m; break; }
    out.push(raw[far]); cx = raw[far].x; cz = raw[far].z; k = far + 1;
  }
  return out;
}
