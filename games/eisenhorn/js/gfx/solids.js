// Finds the convex edges and curved shells of built solids, so that relief can be carved
// out of their outlines and wear can gather along them. Edges buried in a neighbouring
// solid, or resting on the ground, are left whole.
import * as THREE from './three.js';

export const OPEN = 1000; // no edge this way
const CELL = 6;

export class Solids {
  constructor() { this.cells = new Map(); this.big = []; this.edges = []; this.n = 0; }

  // Records an oriented box given in the frame M. Returns its id.
  add(M, x0, y0, z0, x1, y1, z1) {
    const e = M.elements, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? x1 : x0, y = i & 2 ? y1 : y0, z = i & 4 ? z1 : z0;
      const w = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], w[a]); hi[a] = Math.max(hi[a], w[a]); }
    }
    const s = { id: this.n++, inv: new THREE.Matrix4().copy(M).invert().elements, b: [x0, y0, z0, x1, y1, z1], lo, hi };
    const i0 = Math.floor(lo[0] / CELL), i1 = Math.floor(hi[0] / CELL), j0 = Math.floor(lo[2] / CELL), j1 = Math.floor(hi[2] / CELL);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 64) { this.big.push(s); return s.id; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 4096 + j; let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(s); }
    return s.id;
  }

  inside(x, y, z, skip) {
    const test = s => {
      if (s.id === skip || x < s.lo[0] || x > s.hi[0] || y < s.lo[1] || y > s.hi[1] || z < s.lo[2] || z > s.hi[2]) return false;
      const e = s.inv, b = s.b, lx = e[0] * x + e[4] * y + e[8] * z + e[12], ly = e[1] * x + e[5] * y + e[9] * z + e[13], lz = e[2] * x + e[6] * y + e[10] * z + e[14];
      return lx > b[0] && lx < b[3] && ly > b[1] && ly < b[4] && lz > b[2] && lz < b[5];
    };
    return (this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || []).some(test) || this.big.some(test);
  }

  // Notes edge `slot` of vertices [v0, v1) in buffer b, running from A to B (world) with outward direction O and face normal N.
  edge(b, v0, v1, slot, A, B, O, N, owner) { this.edges.push({ b, v0, v1, slot, A, B, O, N, owner }); }

  // Closes every edge that another solid or the ground covers.
  settle() {
    for (const { b, v0, v1, slot, A, B, O, N, owner } of this.edges) {
      let covered = 0;
      for (const t of [0.15, 0.5, 0.85]) {
        const x = A[0] + (B[0] - A[0]) * t + O[0] * 0.04 - N[0] * 0.03, y = A[1] + (B[1] - A[1]) * t + O[1] * 0.04 - N[1] * 0.03, z = A[2] + (B[2] - A[2]) * t + O[2] * 0.04 - N[2] * 0.03;
        if ((O[1] < -0.5 && y < 0.03 && y > -1.5) || this.inside(x, y, z, owner)) covered++;
      }
      if (covered >= 2) for (let v = v0; v < v1; v++) b.e[v * 4 + slot] = OPEN;
    }
    this.edges = [];
  }
}
