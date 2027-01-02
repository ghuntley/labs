// Secondary motion: position-based cloth on coarse particle grids that drive bones.
// Simulated in world space so that turning, running and slow motion all read correctly.
import * as THREE from '../vendor/three.module.min.js';
import { TUNING as T } from './tuning.js';

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();

export class Cloth {
  constructor(fig, defs, quality = 1) {
    this.fig = fig; this.quality = quality; this.acc = 0; this.fresh = true; this.t = Math.random() * 10;
    const S = fig.S, nb = S.n;
    this.skinM = S.list.slice(0, nb).map(() => new THREE.Matrix4());
    this.used = new Set();
    this.pieces = defs.map(d => {
      const n = d.rows * d.cols, p = { d, n, R: d.rows, C: d.cols, x: new Float32Array(n * 3), o: new Float32Array(n * 3), g: new Float32Array(n * 3), g0: new Float32Array(n * 3), rest: d.P, free: Float32Array.from(d.free, v => v / 255) };
      for (let i = 0; i < n * 4; i++) if (d.w[i]) this.used.add(d.j[i]);
      p.bones = []; for (let i = 0; i < n; i++) { const b = S.list[d.base + i]; b.matrixAutoUpdate = false; p.bones.push(b); S.skel.boneInverses[d.base + i].makeTranslation(-d.P[i * 3], -d.P[i * 3 + 1], -d.P[i * 3 + 2]); }
      // constraints
      const L = [], at = (r, c) => r * d.cols + (d.closed ? (c + d.cols) % d.cols : c);
      const link = (i, j, k, comp = 1) => { const len = Math.hypot(d.P[i * 3] - d.P[j * 3], d.P[i * 3 + 1] - d.P[j * 3 + 1], d.P[i * 3 + 2] - d.P[j * 3 + 2]); L.push(i, j, len, k, comp); };
      const hk = d.hk ?? 0.8, bend = d.bend ?? 0.15, shear = d.shear ?? 0.3;
      for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) {
        const i = at(r, c), right = d.closed || c < d.cols - 1;
        if (r < d.rows - 1) link(i, at(r + 1, c), 1, 0.6);
        if (r < d.rows - 2 && bend) link(i, at(r + 2, c), bend, 1);
        if (right && d.cols > 1 && hk > 0 && !(d.gaps && d.gaps.includes(c) && r >= (d.gapFrom || 0))) {
          link(i, at(r, c + 1), hk, d.comp ?? 0.15);
          if (r < d.rows - 1 && shear) { link(i, at(r + 1, c + 1), shear, 0.3); link(at(r, c + 1), at(r + 1, c), shear, 0.3); }
          if ((d.closed || c < d.cols - 2) && bend && !(d.gaps && (d.gaps.includes((c + 1) % d.cols)) && r >= (d.gapFrom || 0))) link(i, at(r, c + 2), bend * 0.5, 0.5);
        }
      }
      p.L = new Float32Array(L);
      // tether length to the pinned root of each column
      p.tether = new Float32Array(n); p.rootI = new Int32Array(n);
      for (let c = 0; c < d.cols; c++) { let acc = 0, root = at(0, c); for (let r = 0; r < d.rows; r++) { const i = at(r, c); if (p.free[i] === 0) { root = i; acc = 0; } else acc += Math.hypot(d.P[i * 3] - d.P[(i - d.cols) * 3], d.P[i * 3 + 1] - d.P[(i - d.cols) * 3 + 1], d.P[i * 3 + 2] - d.P[(i - d.cols) * 3 + 2]); p.tether[i] = acc; p.rootI[i] = root; } }
      // rest frames
      p.rf = []; for (let i = 0; i < n; i++) p.rf.push(this.frame(p, d.P, i, new THREE.Quaternion()).invert());
      p.maxD = d.maxD ?? 1.0;
      return p;
    });
    const k = fig.k;
    this.cols = fig.body.col.map(c => ({ b: c[0], a: new THREE.Vector3(c[1] * k, c[2] * k, c[3] * k), e: new THREE.Vector3(c[4] * k, c[5] * k, c[6] * k), r: c[7] * k, A: new THREE.Vector3(), E: new THREE.Vector3(), rest: fig.S.jt[c[0]].clone().multiplyScalar(k) }));
    for (const p of this.pieces) { const names = p.d.collide; p.cols = this.cols.filter((c, i) => !names || names.some(n => fig.K.bones[c.b].startsWith(n))); }
    this.last = new THREE.Vector3(); this.used = [...this.used];
  }

  frame(p, X, i, out) {
    const { R, C } = p, r = (i / C) | 0, c = i % C, g = (rr, cc, v) => v.fromArray(X, (rr * C + cc) * 3);
    g(Math.max(r - 1, 0), c, _a); g(Math.min(r + 1, R - 1), c, _b); _y.subVectors(_a, _b).normalize();
    if (C > 1) {
      const c0 = p.d.closed ? (c - 1 + C) % C : Math.max(c - 1, 0), c1 = p.d.closed ? (c + 1) % C : Math.min(c + 1, C - 1);
      g(r, c0, _a); g(r, c1, _b); _x.subVectors(_b, _a);
    } else { _x.set(1, 0, 0); if (X !== p.rest && this.refX) _x.copy(this.refX); }
    _z.crossVectors(_x, _y); if (_z.lengthSq() < 1e-10) _z.set(0, 0, 1); _z.normalize(); _x.crossVectors(_y, _z);
    return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  }

  reset() { this.fresh = true; }

  targets() {
    const f = this.fig, S = f.S; f.root.updateMatrixWorld(true);
    for (const i of this.used) this.skinM[i].multiplyMatrices(S.list[i].matrixWorld, S.skel.boneInverses[i]);
    for (const p of this.pieces) {
      const { j, w } = p.d, P = p.rest; p.g0.set(p.g);
      for (let i = 0; i < p.n; i++) {
        let x = 0, y = 0, z = 0; const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
        for (let a = 0; a < 4; a++) { const ww = w[i * 4 + a] / 255; if (!ww) continue; const e = this.skinM[j[i * 4 + a]].elements;
          x += ww * (e[0] * px + e[4] * py + e[8] * pz + e[12]); y += ww * (e[1] * px + e[5] * py + e[9] * pz + e[13]); z += ww * (e[2] * px + e[6] * py + e[10] * pz + e[14]); }
        p.g[i * 3] = x; p.g[i * 3 + 1] = y; p.g[i * 3 + 2] = z;
      }
    }
    for (const c of this.cols) { const m = S.list[c.b].matrixWorld; c.A.copy(c.a).sub(c.rest).applyMatrix4(m); c.E.copy(c.e).sub(c.rest).applyMatrix4(m); }
  }

  update(dt, ctx, near) {
    const f = this.fig; this.targets();
    const root = _c.setFromMatrixPosition(f.root.matrixWorld);
    const jump = root.distanceTo(this.last);
    const sim = this.quality > 0 && near;
    if (!sim) { for (const p of this.pieces) p.x.set(p.g); this.fresh = true; this.write(); this.last.copy(root); return; }
    if (this.fresh || jump > T.teleportDist) {
      for (const p of this.pieces) { p.x.set(p.g); p.o.set(p.g); p.g0.set(p.g); }
      this.fresh = false; this.last.copy(root); this.acc = 0;
      this.ground(ctx, root);
      for (let i = 0; i < 12; i++) for (const p of this.pieces) this.step(p, T.clothStep, 1, 0.5);
    }
    // carry part of the body's translation so fast motion stays stable
    const mx = root.x - this.last.x, my = root.y - this.last.y, mz = root.z - this.last.z; this.last.copy(root);
    const sp = Math.hypot(mx, my, mz) / Math.max(dt, 1e-4), carry = 1 - T.clothInertia * Math.min(1, T.clothMaxSpeed / Math.max(sp, 1e-3));
    if (dt > 0) for (const p of this.pieces) { const k = carry * (p.d.carry ?? 1); for (let i = 0; i < p.n * 3; i += 3) { p.x[i] += mx * k; p.x[i + 1] += my * k; p.x[i + 2] += mz * k; p.o[i] += mx * k; p.o[i + 1] += my * k; p.o[i + 2] += mz * k; } }
    this.ground(ctx, root);
    this.acc = Math.min(this.acc + dt, T.clothStep * T.clothMaxSteps);
    let n = Math.floor(this.acc / T.clothStep + 1e-6);
    let h = T.clothStep;
    if (n === 0 && dt > 0 && dt < T.clothStep) { n = 1; h = this.acc; } // slow motion: take the short step directly
    if (n > 0) { if (h === T.clothStep) { h = this.acc / n; } this.acc = 0; }
    for (let s = 0; s < n; s++) { this.t += h; for (const p of this.pieces) this.step(p, h, (s + 1) / n, 1); }
    if (n === 0) for (const p of this.pieces) for (let i = 0; i < p.n; i++) if (p.free[i] === 0) for (let a = 0; a < 3; a++) p.x[i * 3 + a] = p.o[i * 3 + a] = p.g[i * 3 + a];
    this.write();
  }
  ground(ctx, root) { let g = ctx.ground ? ctx.ground(root.x, root.y + 0.5, root.z) : root.y; if (!Number.isFinite(g)) g = -1e9; this.gy = Math.min(g, root.y + 0.3); }

  step(p, h, u, live) {
    const { x, o, g, g0, free, n, d } = p, f = this.fig;
    const grav = -T.gravity * (d.grav ?? 1) * h * h, drag = Math.exp(-(d.drag ?? T.clothDrag) * h), stiff = d.stiff ?? 0.02;
    const W = f.wind, ws = (d.wind ?? 1) * live, gust = 0.7 + 0.3 * Math.sin(this.t * 1.7) + 0.2 * Math.sin(this.t * 4.3);
    const open = f.fx.coat || f.fx.coatOpen || 0;
    for (let i = 0; i < n; i++) {
      const k = i * 3, fr = free[i];
      const tx = g0[k] + (g[k] - g0[k]) * u, ty = g0[k + 1] + (g[k + 1] - g0[k + 1]) * u, tz = g0[k + 2] + (g[k + 2] - g0[k + 2]) * u;
      if (fr === 0) { x[k] = o[k] = tx; x[k + 1] = o[k + 1] = ty; x[k + 2] = o[k + 2] = tz; continue; }
      let vx = (x[k] - o[k]) / h, vy = (x[k + 1] - o[k + 1]) / h, vz = (x[k + 2] - o[k + 2]) / h;
      const fl = ws ? (gust + 0.25 * Math.sin(this.t * 9 + i * 0.7)) * ws : 0;
      const wx = W.x * fl, wy = W.y * fl, wz = W.z * fl;
      vx = wx + (vx - wx) * drag; vy = wy + (vy - wy) * drag; vz = wz + (vz - wz) * drag;
      o[k] = x[k]; o[k + 1] = x[k + 1]; o[k + 2] = x[k + 2];
      x[k] += vx * h; x[k + 1] += vy * h + grav; x[k + 2] += vz * h;
      // shape memory, stronger near the anchors
      const s = 1 - Math.pow(1 - Math.min(0.99, stiff + (1 - fr) * (1 - fr) * 0.5), h * 60);
      x[k] += (tx - x[k]) * s; x[k + 1] += (ty - x[k + 1]) * s; x[k + 2] += (tz - x[k + 2]) * s;
    }
    const L = p.L, it = this.quality > 1 ? T.clothIter + 2 : T.clothIter;
    for (let iter = 0; iter < it; iter++) {
      for (let l = 0; l < L.length; l += 5) {
        const i = L[l], j = L[l + 1], a = i * 3, b = j * 3, wi = free[i] === 0 ? 0 : 1, wj = free[j] === 0 ? 0 : 1; if (!wi && !wj) continue;
        const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, df = len - L[l + 2];
        const c = (df / len) * L[l + 3] * (df < 0 ? L[l + 4] : 1) / (wi + wj);
        x[a] += dx * c * wi; x[a + 1] += dy * c * wi; x[a + 2] += dz * c * wi; x[b] -= dx * c * wj; x[b + 1] -= dy * c * wj; x[b + 2] -= dz * c * wj;
      }
      if (iter === it - 1 || iter === 1) this.collide(p);
    }
    const maxD = p.maxD * f.scale;
    for (let i = 0; i < n; i++) {
      const fr = free[i]; if (fr === 0) continue; const k = i * 3, r = p.rootI[i] * 3;
      let dx = x[k] - x[r], dy = x[k + 1] - x[r + 1], dz = x[k + 2] - x[r + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz); const tl = p.tether[i] * 1.03;
      if (len > tl) { const c = tl / len; x[k] = x[r] + dx * c; x[k + 1] = x[r + 1] + dy * c; x[k + 2] = x[r + 2] + dz * c; }
      dx = x[k] - g[k]; dy = x[k + 1] - g[k + 1]; dz = x[k + 2] - g[k + 2]; len = Math.sqrt(dx * dx + dy * dy + dz * dz); const md = maxD * fr + 0.01;
      if (len > md) { const c = md / len; x[k] = g[k] + dx * c; x[k + 1] = g[k + 1] + dy * c; x[k + 2] = g[k + 2] + dz * c; }
    }
    if (open > 0 && d.opens) this.openFront(p, open, h);
  }

  openFront(p, amt, h) { // sweep the front panels aside
    const e = this.fig.root.matrixWorld.elements, { x, R, C } = p;
    for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) {
      const i = r * C + c; if (!p.free[i]) continue; const side = p.rest[i * 3] > 0 ? 1 : -1, front = Math.max(0, p.rest[i * 3 + 2] + 0.05) * 6;
      const s = side * Math.min(1, front) * amt * 2.5 * h; x[i * 3] += e[0] * s - e[8] * Math.abs(s) * 0.5; x[i * 3 + 2] += e[2] * s - e[10] * Math.abs(s) * 0.5;
    }
  }

  collide(p) {
    const { x, n, free, d } = p, pad = (d.pad ?? 0.025) * this.fig.scale;
    for (const c of p.cols) {
      const ax = c.A.x, ay = c.A.y, az = c.A.z, bx = c.E.x - ax, by = c.E.y - ay, bz = c.E.z - az, bb = bx * bx + by * by + bz * bz || 1e-6, R = c.r + pad;
      for (let i = 0; i < n; i++) {
        if (free[i] === 0) continue; const k = i * 3;
        let t = ((x[k] - ax) * bx + (x[k + 1] - ay) * by + (x[k + 2] - az) * bz) / bb; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x[k] - ax - bx * t, dy = x[k + 1] - ay - by * t, dz = x[k + 2] - az - bz * t, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < R * R && d2 > 1e-10) { const l = Math.sqrt(d2), s = (R - l) / l; x[k] += dx * s; x[k + 1] += dy * s; x[k + 2] += dz * s; }
      }
    }
    const gy = this.gy + 0.015;
    for (let i = 0; i < n; i++) if (free[i] > 0 && x[i * 3 + 1] < gy) { x[i * 3 + 1] = gy; p.o[i * 3] += (x[i * 3] - p.o[i * 3]) * 0.5; p.o[i * 3 + 2] += (x[i * 3 + 2] - p.o[i * 3 + 2]) * 0.5; }
  }

  write() {
    const f = this.fig; _inv.copy(f.dyn.matrixWorld).invert();
    const rq = f.root.getWorldQuaternion(this._rq ||= new THREE.Quaternion());
    for (const p of this.pieces) {
      if (p.C === 1) { const e = this.skinM[p.d.j[0]].elements; this.refX = (this._rx ||= new THREE.Vector3()).set(e[0], e[1], e[2]).normalize(); }
      for (let i = 0; i < p.n; i++) {
        this.frame(p, p.x, i, _q); _q.multiply(p.rf[i]);
        _m.compose(_a.fromArray(p.x, i * 3), _q, _s);
        const b = p.bones[i]; b.matrix.multiplyMatrices(_inv, _m); b.matrixWorld.copy(_m); b.matrixWorldNeedsUpdate = false;
      }
    }
  }
}
