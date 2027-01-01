// Flow field toward the temple over a half-resolution grid.
import { W, H, M } from './sim.js';

export const NW = W / 2, NH = H / 2, NN = NW * NH;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

export class Nav {
  constructor(sim, tx, ty) {
    this.sim = sim; this.tx = tx; this.ty = ty;
    this.cost = new Float32Array(NN); this.dist = new Float32Array(NN); this.hgt = new Float32Array(NN);
    this.dir = new Int8Array(NN).fill(-1);
    this.heap = new Int32Array(NN * 8); this.hk = new Float32Array(NN * 8);
    this.build();
  }
  build() {
    const s = this.sim, { cost, hgt, dist, dir } = this;
    for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++) {
      let c = 0, hh = 0, lo = 1e9, hi = -1e9;
      for (let q = 0; q < 4; q++) {
        const i = (y * 2 + (q >> 1)) * W + x * 2 + (q & 1);
        const f = s.h[i] + s.ice[i] + s.lava[i], d = s.w[i];
        hh += f; if (f < lo) lo = f; if (f > hi) hi = f;
        let k = 1;
        if (d > 0.45) k += d > 0.9 ? 8 + d * 8 : d * 2;
        if (s.lava[i] > 0.03) k += 40;
        if (s.fire[i] > 0) k += 5;
        else if (s.t[i] > 250) k += 1.5;
        if (s.moist[i] > 0.62 && (s.mat[i] === M.SOIL || s.mat[i] === M.ASH) && d < 0.3) k += 1.5;
        if (s.veg[i] > 0.55) k += 0.6; if (s.road[i] && d < 0.6) k -= 0.4;
        c += k;
      }
      const n = y * NW + x;
      hgt[n] = hh / 4; cost[n] = c / 4 + Math.max(0, hi - lo - 1.6) * 3;
    }
    dist.fill(Infinity);
    const heap = this.heap, hk = this.hk; let n = 0;
    const push = (i, k) => {
      if (n >= heap.length) return;
      let c = n++;
      while (c > 0) { const p = (c - 1) >> 1; if (hk[p] <= k) break; heap[c] = heap[p]; hk[c] = hk[p]; c = p; }
      heap[c] = i; hk[c] = k;
    };
    const goal = ((this.ty / 2) | 0) * NW + ((this.tx / 2) | 0);
    dist[goal] = 0; push(goal, 0);
    while (n > 0) {
      const i = heap[0], k = hk[0];
      const li = heap[--n], lk = hk[n];
      let c = 0;
      for (;;) { let m = c * 2 + 1; if (m >= n) break; if (m + 1 < n && hk[m + 1] < hk[m]) m++; if (hk[m] >= lk) break; heap[c] = heap[m]; hk[c] = hk[m]; c = m; }
      heap[c] = li; hk[c] = lk;
      if (k > dist[i]) continue;
      const x = i % NW, y = (i / NW) | 0;
      for (let q = 0; q < 8; q++) {
        const nx = x + DX[q], ny = y + DY[q];
        if (nx < 0 || ny < 0 || nx >= NW || ny >= NH) continue;
        const j = ny * NW + nx;
        // travelling j -> i
        const up = hgt[i] - hgt[j];
        let step = (cost[i] + cost[j]) * 0.5;
        if (up > 1.3) step += (up - 1.3) * 14 + (up > 2.6 ? 30 : 0); else if (up > 0) step += up * 0.8;
        if (up < -3) step += (-up - 3) * 4;
        if (q >= 4) step *= 1.414;
        const nd = k + step;
        if (nd < dist[j]) { dist[j] = nd; push(j, nd); }
      }
    }
    for (let i = 0; i < NN; i++) {
      const x = i % NW, y = (i / NW) | 0; let best = dist[i], bq = -1;
      for (let q = 0; q < 8; q++) {
        const nx = x + DX[q], ny = y + DY[q];
        if (nx < 0 || ny < 0 || nx >= NW || ny >= NH) continue;
        const d = dist[ny * NW + nx];
        if (d < best) { best = d; bq = q; }
      }
      dir[i] = bq;
    }
  }
  cell(x, y) { const cx = Math.min(NW - 1, Math.max(0, (x / 2) | 0)), cy = Math.min(NH - 1, Math.max(0, (y / 2) | 0)); return cy * NW + cx; }
  // Heading from a point, blended over neighbouring cells for smooth paths.
  heading(x, y, out) {
    const fx = x / 2 - 0.5, fy = y / 2 - 0.5, ix = Math.floor(fx), iy = Math.floor(fy);
    let hx = 0, hy = 0;
    for (let q = 0; q < 4; q++) {
      const cx = Math.min(NW - 1, Math.max(0, ix + (q & 1))), cy = Math.min(NH - 1, Math.max(0, iy + (q >> 1)));
      const d = this.dir[cy * NW + cx]; if (d < 0) continue;
      const wgt = ((q & 1) ? fx - ix : 1 - (fx - ix)) * ((q >> 1) ? fy - iy : 1 - (fy - iy)) + 0.05;
      const l = d >= 4 ? 0.7071 : 1;
      hx += DX[d] * l * wgt; hy += DY[d] * l * wgt;
    }
    let l = Math.sqrt(hx * hx + hy * hy);
    if (l < 0.05) { hx = this.tx - x; hy = this.ty - y; l = Math.sqrt(hx * hx + hy * hy) || 1; }
    out[0] = hx / l; out[1] = hy / l;
    return out;
  }
  // Trace the likely route for previews.
  route(x, y, max = 200) {
    const pts = [[x, y]]; let c = this.cell(x, y);
    for (let n = 0; n < max; n++) {
      const d = this.dir[c]; if (d < 0) break;
      c += DX[d] + DY[d] * NW;
      if (n % 2) pts.push([(c % NW) * 2 + 1, ((c / NW) | 0) * 2 + 1]);
    }
    pts.push([this.tx, this.ty]);
    return pts;
  }
}
