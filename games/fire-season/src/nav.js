import { T } from './tuning.js';
import { G, W, H, N, idx, inside } from './map.js';
import { DIRS } from './fire.js';

export function moveCost(map, i) {
  switch (map.ground[i]) {
    case G.ROAD: return T.costRoad;
    case G.TRAIL: {
      const c = map.trails[map.trailOf[i]].cond;
      return c === 2 ? T.costGraded : c === 1 ? T.costRough : Infinity;
    }
    case G.BREAK: return T.costBreak;
    case G.FIELD: return T.costBreak;
    case G.TOWN: return T.costTown;
    case G.GRASS: return T.costGrass;
    case G.SCRUB: return T.costScrub;
    default: return Infinity;
  }
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const { k, v } = this;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this;
    const top = v[0], key = k.pop(), val = v.pop();
    const n = k.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= key) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = key; v[i] = val;
    }
    return top;
  }
}

// Travel cost field from one cell.
export function flood(map, from, limit = Infinity) {
  const dist = new Float32Array(N).fill(Infinity);
  const prev = new Int16Array(N).fill(-1);
  const cost = map.cost || (map.cost = new Float32Array(N).map((_, i) => moveCost(map, i)));
  const heap = new Heap();
  dist[from] = 0;
  heap.push(0, from);
  const done = new Uint8Array(N);
  while (heap.size) {
    const i = heap.pop();
    if (done[i]) continue;
    done[i] = 1;
    const x = i % W, y = (i / W) | 0;
    for (let d = 0; d < 8; d++) {
      const dx = DIRS[d][0], dy = DIRS[d][1], nx = x + dx, ny = y + dy;
      if (!inside(nx, ny)) continue;
      const t = ny * W + nx;
      const c = cost[t];
      if (c === Infinity) continue;
      if (dx && dy && (cost[y * W + nx] === Infinity || cost[ny * W + x] === Infinity)) continue;
      const nd = dist[i] + ((c + Math.min(cost[i], 9)) / 2) * (dx && dy ? 1.414 : 1);
      if (nd < dist[t] && nd <= limit) { dist[t] = nd; prev[t] = i; heap.push(nd, t); }
    }
  }
  return { dist, prev, from };
}

export function pathTo(field, to) {
  if (field.dist[to] === Infinity) return null;
  const out = [];
  for (let i = to; i !== field.from && i >= 0; i = field.prev[i]) out.push(i);
  return out.reverse();
}

export function nearestDrivable(map, x, y, maxR = 6) {
  const cx = Math.floor(x), cy = Math.floor(y);
  let best = -1, bd = Infinity;
  for (let j = -maxR; j <= maxR; j++) for (let i = -maxR; i <= maxR; i++) {
    const nx = cx + i, ny = cy + j;
    if (!inside(nx, ny) || moveCost(map, idx(nx, ny)) === Infinity) continue;
    const d = Math.hypot(nx + 0.5 - x, ny + 0.5 - y);
    if (d < bd) { bd = d; best = idx(nx, ny); }
  }
  return best;
}

export const refreshCost = map => { map.cost = null; };
