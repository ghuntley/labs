// Shared scenery helpers.
import { Mesh, MAT, mixc, scalec } from './mesh.js';
import { M4 } from './gl.js';

export class Chunks {
  constructor(size = 40, o = {}) { this.size = size; this.map = new Map(); this.o = o; }
  at(x, layer = 0) {
    const k = layer * 10000 + Math.floor(x / this.size);
    let m = this.map.get(k);
    if (!m) { m = new Mesh(2048); m.layer = layer; this.map.set(k, m); }
    return m;
  }
}

// mat4 from translation, z-rotation, y-rotation, x-rotation and scale. Order: T * Rz * Ry * Rx * S
export function mat(x, y, z, rz = 0, ry = 0, rx = 0, sx = 1, sy = sx, sz = sx, o = new Float32Array(16)) {
  const cz = Math.cos(rz), sz_ = Math.sin(rz), cy = Math.cos(ry), sy_ = Math.sin(ry), cx = Math.cos(rx), sx_ = Math.sin(rx);
  // Rz*Ry
  const a0 = cz * cy, a1 = sz_ * cy, a2 = -sy_;
  const b0 = cz * sy_ * sx_ - sz_ * cx, b1 = sz_ * sy_ * sx_ + cz * cx, b2 = cy * sx_;
  const c0 = cz * sy_ * cx + sz_ * sx_, c1 = sz_ * sy_ * cx - cz * sx_, c2 = cy * cx;
  o[0] = a0 * sx; o[1] = a1 * sx; o[2] = a2 * sx; o[3] = 0;
  o[4] = b0 * sy; o[5] = b1 * sy; o[6] = b2 * sy; o[7] = 0;
  o[8] = c0 * sz; o[9] = c1 * sz; o[10] = c2 * sz; o[11] = 0;
  o[12] = x; o[13] = y; o[14] = z; o[15] = 1;
  return o;
}
export { Mesh, MAT, mixc, scalec, M4 };

export const norm = v => { const l = Math.hypot(...v); return v.map(a => a / l); };

// Ground height lookup along x from the collision boxes (top of the highest static floor).
export function profile(L) {
  const fl = L.boxes.filter(b => b.grp === undefined && b.one === undefined && b.y0 < -20 && b.m !== 'edge');
  return x => { let y = null; for (const b of fl) if (x >= b.x0 && x <= b.x1 && (y === null || b.y1 > y)) y = b.y1; return y; };
}
