// Marks laid over walls and floors. Cells of assets/kit/decals.webp, in the
// order tests/service-model/art/wear.py paints them.
import { Mesh, NEUTRAL } from './kit.js';

export const DECALS = ['crack', 'crack2', 'craze', 'leak', 'rustleak', 'stain', 'oil', 'scorch', 'moss', 'grime', 'contact', 'spall', 'manhole', 'drain', 'hazard', 'arrow',
  'keepclear', 'bay', 'noservice', 'poster', 'poster2', 'notices', 'litter', 'leaves', 'holes', 'tag', 'tag2', 'scuffs', 'tyre', 'patch', 'vent', 'damp'];
const COLS = 8, ROWS = 4, CELL = Object.fromEntries(DECALS.map((k, i) => [k, i]));

export class Decals {
  constructor() { this.chunks = new Map(); this.n = 0; }
  mesh(x, z) {
    const k = Math.floor(x / 48) * 4096 + Math.floor(z / 48);
    let m = this.chunks.get(k); if (!m) { m = new Mesh(256); m.layer = 3; this.chunks.set(k, m); }
    return m;
  }
  // A mark centred at c, `u` half its width and `v` half its height (u x v faces out).
  // `drape(x, z)` bends it over uneven ground.
  add(kind, c, u, v, { a = 1, tint = NEUTRAL, flip = false, drape = null, lift = 0.012 } = {}) {
    const i = CELL[kind]; if (i === undefined) throw new Error('no decal ' + kind);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
    const e = 0.004, s0 = (i % COLS) / COLS + e / 2, s1 = (i % COLS + 1) / COLS - e / 2, t0 = Math.floor(i / COLS) / ROWS + e, t1 = (Math.floor(i / COLS) + 1) / ROWS - e;
    const m = this.mesh(c[0], c[2]); m.set(tint, 0); m.bone = Math.round(Math.min(1, a) * 255);
    const N = drape ? Math.max(1, Math.min(4, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v))))) : 1, base = m.n;
    for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) {
      const p = k / N * 2 - 1, q = j / N * 2 - 1;
      const x = c[0] + u[0] * p + v[0] * q + n[0] * lift, z = c[2] + u[2] * p + v[2] * q + n[2] * lift;
      const y = drape ? drape(x, z) + lift : c[1] + u[1] * p + v[1] * q + n[1] * lift;
      const s = flip ? 1 - k / N : k / N;
      m.vt(x, y, z, n[0], n[1], n[2], s0 + (s1 - s0) * s, t1 + (t0 - t1) * j / N);
    }
    for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const b = base + j * (N + 1) + k; m.idx.push(b, b + 1, b + N + 2, b, b + N + 2, b + N + 1); }
    this.n++;
  }
  // lying on the ground, turned by `ry`
  floor(kind, x, y, z, w, h = w, ry = 0, o) {
    const c = Math.cos(ry), s = Math.sin(ry);
    this.add(kind, [x, y, z], [c * w / 2, 0, -s * w / 2], [-s * h / 2, 0, -c * h / 2], o);
  }
}
