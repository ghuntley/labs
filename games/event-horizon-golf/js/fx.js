// Immediate-mode sprite and ribbon batch.
import { mesh } from './gl.js';

export const K = { glow: 0, disc: 1, ring: 2, ribbon: 3, spark: 4, smoke: 5, swirl: 6, hard: 7, beam: 8, bubble: 9, diamond: 10, soft: 11 };
const STRIDE = 11;

export class Batch {
  constructor(gl, maxQuads = 12000) {
    this.gl = gl; this.max = maxQuads;
    this.a = new Float32Array(maxQuads * 4 * STRIDE);
    const idx = new Uint32Array(maxQuads * 6);
    for (let i = 0; i < maxQuads; i++) { const v = i * 4; idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6); }
    this.m = mesh(gl, this.a, [[0, 3], [1, 2], [2, 4], [3, 2]], idx, true);
    this.n = 0;
    this.R = [1, 0, 0]; this.U = [0, 1, 0]; this.eye = [0, 0, 1000];
  }
  reset(cam) { this.n = 0; this.R = cam.right; this.U = cam.up; this.eye = cam.eye; }
  v(x, y, z, u, w, c, al, k, p) {
    const a = this.a, o = this.n++ * STRIDE;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = u; a[o + 4] = w;
    a[o + 5] = c[0]; a[o + 6] = c[1]; a[o + 7] = c[2]; a[o + 8] = al; a[o + 9] = k; a[o + 10] = p;
  }
  get full() { return this.n >= this.max * 4 - 4; }
  quad(x, y, z, ax, ay, az, bx, by, bz, c, al, k, p = 0) {
    if (this.full || al <= 0.002) return;
    this.v(x - ax - bx, y - ay - by, z - az - bz, -1, -1, c, al, k, p);
    this.v(x + ax - bx, y + ay - by, z + az - bz, 1, -1, c, al, k, p);
    this.v(x + ax + bx, y + ay + by, z + az + bz, 1, 1, c, al, k, p);
    this.v(x - ax + bx, y - ay + by, z - az + bz, -1, 1, c, al, k, p);
  }
  // camera-facing
  spr(x, y, z, r, c, al, k = 0, p = 0, rot = 0) {
    const R = this.R, U = this.U;
    if (rot) {
      const cs = Math.cos(rot) * r, sn = Math.sin(rot) * r;
      this.quad(x, y, z, R[0] * cs + U[0] * sn, R[1] * cs + U[1] * sn, R[2] * cs + U[2] * sn, U[0] * cs - R[0] * sn, U[1] * cs - R[1] * sn, U[2] * cs - R[2] * sn, c, al, k, p);
    } else this.quad(x, y, z, R[0] * r, R[1] * r, R[2] * r, U[0] * r, U[1] * r, U[2] * r, c, al, k, p);
  }
  // lying in the play plane
  flat(x, y, z, r, c, al, k = 0, p = 0, rot = 0) {
    const cs = Math.cos(rot) * r, sn = Math.sin(rot) * r;
    this.quad(x, y, z, cs, sn, 0, -sn, cs, 0, c, al, k, p);
  }
  ring(x, y, z, r, w, c, al) {
    // w in world units; shader ring sits at (1-p) with half width p
    const outer = r + w, p = Math.min(0.5, w / outer);
    this.flat(x, y, z, outer, c, al, 2, p);
  }
  // segment ribbon. flat=true lies in plane, else faces camera.
  seg(x0, y0, z0, x1, y1, z1, w0, w1, c, a0, a1 = a0, k = 3, p = 0, flat = false, u0 = 0, u1 = 1, c1 = c) {
    if (this.full) return;
    let dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    let sx, sy, sz;
    if (flat) { sx = -dy; sy = dx; sz = 0; }
    else {
      const ex = this.eye[0] - x0, ey = this.eye[1] - y0, ez = this.eye[2] - z0;
      sx = dy * ez - dz * ey; sy = dz * ex - dx * ez; sz = dx * ey - dy * ex;
    }
    const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
    this.v(x0 - sx * w0, y0 - sy * w0, z0 - sz * w0, u0, -1, c, a0, k, p);
    this.v(x1 - sx * w1, y1 - sy * w1, z1 - sz * w1, u1, -1, c1, a1, k, p);
    this.v(x1 + sx * w1, y1 + sy * w1, z1 + sz * w1, u1, 1, c1, a1, k, p);
    this.v(x0 + sx * w0, y0 + sy * w0, z0 + sz * w0, u0, 1, c, a0, k, p);
  }
  flush() {
    if (!this.n) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.m.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.a, 0, this.n * STRIDE);
    this.m.draw(gl.TRIANGLES, (this.n / 4) * 6);
    this.n = 0;
  }
}
