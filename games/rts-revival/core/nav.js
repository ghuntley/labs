// Grid navigation: weighted A*, clearance-aware smoothing, region labels.
import { N, DEEP, FLAT, ROCK } from './map.js';

const SIZE = N * N;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

export class Nav {
  constructor(map) {
    this.map = map;
    this.block = new Uint8Array(SIZE); // static + buildings + deep
    this.occ = new Uint8Array(SIZE); // building occupancy count
    this.road = new Uint8Array(SIZE); // raised causeway count
    this.clear = new Uint8Array(SIZE); // distance to nearest blocked cell, capped
    this.region = new Int32Array(SIZE);
    this.cost = new Float32Array(SIZE);
    this.g = new Float32Array(SIZE);
    this.from = new Int32Array(SIZE);
    this.seen = new Uint32Array(SIZE);
    this.closed = new Uint32Array(SIZE);
    this.stamp = 0;
    this.heap = new Int32Array(SIZE * 2);
    this.f = new Float32Array(SIZE);
    this.flooded = false;
    this.version = 0;
    this.rebuild();
  }
  rebuild() {
    const k = this.map.kind;
    for (let i = 0; i < SIZE; i++) {
      this.block[i] = (k[i] === ROCK || this.occ[i] || (k[i] === DEEP && !this.road[i])) ? 1 : 0;
    }
    // clearance via two-pass chamfer
    const c = this.clear;
    for (let i = 0; i < SIZE; i++) c[i] = this.block[i] ? 0 : 6;
    for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) {
      const i = z * N + x; if (c[i]) c[i] = Math.min(c[i], c[i - 1] + 1, c[i - N] + 1, c[i - N - 1] + 1, c[i - N + 1] + 1);
    }
    for (let z = N - 2; z > 0; z--) for (let x = N - 2; x > 0; x--) {
      const i = z * N + x; if (c[i]) c[i] = Math.min(c[i], c[i + 1] + 1, c[i + N] + 1, c[i + N + 1] + 1, c[i + N - 1] + 1);
    }
    // regions
    this.region.fill(0);
    let r = 0; const stack = [];
    for (let i = 0; i < SIZE; i++) {
      if (this.block[i] || this.region[i]) continue;
      this.region[i] = ++r; stack.push(i);
      while (stack.length) {
        const j = stack.pop();
        for (let d = 0; d < 4; d++) {
          const n = j + DIRS[d][0] + DIRS[d][1] * N;
          if (n >= 0 && n < SIZE && !this.block[n] && !this.region[n]) { this.region[n] = r; stack.push(n); }
        }
      }
    }
    this.recost();
  }
  recost() {
    const k = this.map.kind;
    for (let i = 0; i < SIZE; i++) {
      let c = 1;
      if (this.road[i]) c = 0.8;
      else if (k[i] === FLAT) c = this.flooded ? 2.2 : 1.05;
      if (this.clear[i] === 1) c += 0.6; else if (this.clear[i] === 2) c += 0.15;
      this.cost[i] = c;
    }
    this.version++;
  }
  setFlooded(f) { if (f !== this.flooded) { this.flooded = f; this.recost(); } }
  stampCircle(arr, x, z, r, d) {
    for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(N - 1, Math.ceil(z + r)); j++)
      for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(N - 1, Math.ceil(x + r)); i++)
        if (Math.hypot(i + 0.5 - x, j + 0.5 - z) <= r) arr[j * N + i] = Math.max(0, arr[j * N + i] + d);
  }
  cell(x, z) {
    const i = x < 0 ? 0 : x >= N ? N - 1 : x | 0, j = z < 0 ? 0 : z >= N ? N - 1 : z | 0;
    return j * N + i;
  }
  free(x, z) { return x >= 0 && z >= 0 && x < N && z < N && !this.block[(z | 0) * N + (x | 0)]; }
  wet(x, z) { const i = this.cell(x, z); return this.flooded && this.map.kind[i] === FLAT && !this.road[i]; }
  regionAt(x, z) { return this.region[this.cell(x, z)]; }

  // Nearest free cell centre to (x,z), optionally restricted to a region.
  nearest(x, z, region = 0, maxR = 40) {
    x = Math.min(N - 1.5, Math.max(1.5, x)); z = Math.min(N - 1.5, Math.max(1.5, z));
    const c0 = this.cell(x, z);
    if (!this.block[c0] && (!region || this.region[c0] === region)) return { x, z };
    const ci = c0 % N, cj = (c0 / N) | 0;
    let best = -1, bd = 1e9;
    for (let r = 1; r <= maxR; r++) {
      for (let j = cj - r; j <= cj + r; j++) {
        if (j < 0 || j >= N) continue;
        const edge = j === cj - r || j === cj + r;
        for (let i = ci - r; i <= ci + r; i += edge ? 1 : 2 * r) {
          if (i < 0 || i >= N) continue;
          const n = j * N + i;
          if (this.block[n] || (region && this.region[n] !== region)) continue;
          const d = (i + 0.5 - x) ** 2 + (j + 0.5 - z) ** 2;
          if (d < bd) { bd = d; best = n; }
        }
      }
      if (best >= 0 && r * r > bd) break;
    }
    return best < 0 ? null : { x: (best % N) + 0.5, z: ((best / N) | 0) + 0.5 };
  }

  // Is the straight segment walkable with some clearance?
  line(ax, az, bx, bz, minClear = 1, avoidWet = false) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    const steps = Math.ceil(d / 0.4);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, i = this.cell(ax + dx * t, az + dz * t);
      if (this.block[i]) return false;
      if (this.clear[i] < minClear && s > 2 && s < steps - 2) return false;
      if (avoidWet && this.map.kind[i] === FLAT && !this.road[i]) return false;
    }
    return true;
  }

  // Returns an array of [x,z,...] waypoints or null.
  path(ax, az, bx, bz, wide = false) {
    let s = this.cell(ax, az);
    if (this.block[s]) { const p = this.nearest(ax, az); if (!p) return null; s = this.cell(p.x, p.z); }
    const goal = this.nearest(bx, bz, this.region[s]);
    if (!goal) return null;
    const e = this.cell(goal.x, goal.z);
    if (s === e) return [goal.x, goal.z];
    const avoidWet = this.flooded && !this.wet(ax, az) && !this.wet(goal.x, goal.z);
    if (this.line(ax, az, goal.x, goal.z, 2, avoidWet)) return [goal.x, goal.z];

    const { g, f, from, seen, closed, heap, cost, block, clear } = this;
    const st = ++this.stamp;
    const ex = e % N, ez = (e / N) | 0;
    let hn = 0;
    const push = (n) => {
      let i = hn++;
      while (i > 0) { const p = (i - 1) >> 1; if (f[heap[p]] <= f[n]) break; heap[i] = heap[p]; i = p; }
      heap[i] = n;
    };
    const pop = () => {
      const top = heap[0], last = heap[--hn];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= hn) break;
        if (c + 1 < hn && f[heap[c + 1]] < f[heap[c]]) c++;
        if (f[heap[c]] >= f[last]) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = last;
      return top;
    };
    g[s] = 0; f[s] = 0; seen[s] = st; from[s] = -1; push(s);
    let found = false, iter = 0;
    while (hn > 0 && iter++ < SIZE) {
      const n = pop();
      if (closed[n] === st) continue;
      closed[n] = st;
      if (n === e) { found = true; break; }
      const x = n % N, z = (n / N) | 0;
      for (let d = 0; d < 8; d++) {
        const D = DIRS[d], m = n + D[0] + D[1] * N;
        if (block[m] || closed[m] === st) continue;
        if (d >= 4 && (block[n + D[0]] || block[n + D[1] * N])) continue;
        let c = cost[m];
        if (wide && clear[m] < 2) c += 1.5;
        const ng = g[n] + c * D[2];
        if (seen[m] !== st || ng < g[m]) {
          seen[m] = st; g[m] = ng; from[m] = n;
          const hx = Math.abs(x + D[0] - ex), hz = Math.abs(z + D[1] - ez);
          f[m] = ng + (hx > hz ? hx + 0.414 * hz : hz + 0.414 * hx) * 1.05;
          if (hn < heap.length) push(m);
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let n = e; n !== s && n >= 0; n = from[n]) cells.push(n);
    cells.reverse();
    // string pulling
    const out = [];
    let cx = ax, cz = az, i = 0;
    const px = k => k === cells.length - 1 ? goal.x : (cells[k] % N) + 0.5;
    const pz = k => k === cells.length - 1 ? goal.z : ((cells[k] / N) | 0) + 0.5;
    while (i < cells.length) {
      let j = i;
      const wetHere = this.flooded && this.map.kind[cells[i]] === FLAT;
      const lim = Math.min(cells.length - 1, i + 40);
      // gallop forward then refine
      let step = 8;
      while (j + step <= lim && this.line(cx, cz, px(j + step), pz(j + step), 2, this.flooded && !wetHere)) j += step;
      for (step = 4; step >= 1; step >>= 1) if (j + step <= lim && this.line(cx, cz, px(j + step), pz(j + step), 2, this.flooded && !wetHere)) j += step;
      cx = px(j); cz = pz(j);
      out.push(cx, cz);
      i = j + 1;
    }
    return out;
  }
}
