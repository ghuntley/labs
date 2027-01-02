// Secondary motion: position-based cloth on coarse particle grids that drive bones.
// Simulated in world space so that turning, running and slow motion all read correctly.
// Skirts and coat tails follow a drape guide (drape.js); ties, sashes and hair are free chains.
import * as THREE from '../../gfx/three.js';
import { TUNING as T } from './tuning.js';
import { Drape } from './drape.js';

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();

const JOINTS = ['hip', 'knee', 'ankle'];

export class Cloth {
  constructor(fig, defs, quality = 1) {
    this.fig = fig; this.quality = quality; this.acc = 0; this.fresh = true; this.t = (fig.seed || 1) * 1.37;
    const S = fig.S, nb = S.n, k = fig.k;
    this.skinM = S.list.slice(0, nb).map(() => new THREE.Matrix4());
    this.used = new Set();
    this.cols = fig.body.col.map(c => ({ b: c[0], name: fig.K.bones[c[0]], a: new THREE.Vector3(c[1] * k, c[2] * k, c[3] * k), e: new THREE.Vector3(c[4] * k, c[5] * k, c[6] * k), r: c[7] * k, A: new THREE.Vector3(), E: new THREE.Vector3(), rest: fig.S.jt[c[0]].clone().multiplyScalar(k) }));
    const col = n => this.cols.find(c => c.name === n);
    const bi = fig.K.bi;
    this.legB = ['L', 'R'].map(s => [bi['thigh' + s], bi['shin' + s], bi['foot' + s]]);
    const legsRest = ['L', 'R'].map((s, i) => ({ hip: this.bindPos(this.legB[i][0]), knee: this.bindPos(this.legB[i][1]), ankle: this.bindPos(this.legB[i][2]), r0: col('thigh' + s).r, r1: col('shin' + s).r }));
    this.legs = [0, 1].map(() => ({ hip: [0, 0, 0], knee: [0, 0, 0], ankle: [0, 0, 0] }));
    this.pieces = defs.map(d => {
      const n = d.rows * d.cols, p = { d, n, R: d.rows, C: d.cols, x: new Float32Array(n * 3), o: new Float32Array(n * 3), g: new Float32Array(n * 3), g0: new Float32Array(n * 3), rest: d.P, free: Float32Array.from(d.free, v => v / 255) };
      for (let i = 0; i < n * 4; i++) if (d.w[i]) this.used.add(d.j[i]);
      p.bones = []; for (let i = 0; i < n; i++) { const b = S.list[d.base + i]; b.matrixAutoUpdate = false; p.bones.push(b); S.skel.boneInverses[d.base + i].makeTranslation(-d.P[i * 3], -d.P[i * 3 + 1], -d.P[i * 3 + 2]); }
      const skirt = d.kind === 'skirt' || (!d.kind && !d.hair && d.cols >= 6 && d.collide?.includes('thigh'));
      if (skirt) { p.drape = new Drape(p, legsRest, fig.scale); this.used.add(bi.hips); }
      const L = [], at = (r, c) => r * d.cols + (d.closed ? (c + d.cols) % d.cols : c);
      const link = (i, j, k, comp = 1, rel = 0) => { const len = Math.hypot(d.P[i * 3] - d.P[j * 3], d.P[i * 3 + 1] - d.P[j * 3 + 1], d.P[i * 3 + 2] - d.P[j * 3 + 2]); L.push(i, j, len, k, comp, skirt ? rel : 0); };
      const hk = d.hk ?? (skirt ? 0.5 : 0.8), bend = d.bend ?? 0.12, shear = d.shear ?? 0.2;
      const cut = (r, c) => d.gaps && r >= (d.gapFrom || 0) && d.gaps.includes(((c % d.cols) + d.cols) % d.cols);
      for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) {
        const i = at(r, c), right = d.closed || c < d.cols - 1;
        if (r < d.rows - 1) link(i, at(r + 1, c), 1, 0.5);
        if (r < d.rows - 2 && bend) link(i, at(r + 2, c), bend, 1, 1);
        if (right && d.cols > 1 && hk > 0 && !cut(r, c)) {
          link(i, at(r, c + 1), hk, d.comp ?? 0.1, 1);
          if (r < d.rows - 1 && shear && !cut(r + 1, c)) { link(i, at(r + 1, c + 1), shear, 0.3, 1); link(at(r, c + 1), at(r + 1, c), shear, 0.3, 1); }
          if ((d.closed || c < d.cols - 2) && bend && !cut(r, c + 1)) link(i, at(r, c + 2), bend * 0.5, 0.4, 1);
        }
      }
      p.L = new Float32Array(L);
      p.tether = new Float32Array(n); p.rootI = new Int32Array(n); p.seg = new Float32Array(n);
      for (let c = 0; c < d.cols; c++) { let acc = 0, root = at(0, c); for (let r = 0; r < d.rows; r++) { const i = at(r, c); if (r > 0) p.seg[i] = Math.hypot(d.P[i * 3] - d.P[(i - d.cols) * 3], d.P[i * 3 + 1] - d.P[(i - d.cols) * 3 + 1], d.P[i * 3 + 2] - d.P[(i - d.cols) * 3 + 2]); if (p.free[i] === 0) { root = i; acc = 0; } else acc += p.seg[i]; p.tether[i] = acc; p.rootI[i] = root; } }
      p.rf = []; for (let i = 0; i < n; i++) p.rf.push(this.frame(p, d.P, i, new THREE.Quaternion()).invert());
      p.maxD = d.maxD ?? (skirt ? T.skirtSlack : 1.0);
      const names = d.collide; p.cols = this.cols.filter(c => !names || names.some(nm => c.name.startsWith(nm)));
      return p;
    });
    this.last = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.lean = [0, 0, 0]; this.used = [...this.used];
    this.hasDrape = this.pieces.some(p => p.drape);
    this.ease = -1; this.snap = true;
  }
  bindPos(b) { const e = _m.copy(this.fig.S.skel.boneInverses[b]).invert().elements; return [e[12], e[13], e[14]]; }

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

  reset() { this.fresh = true; this.snap = true; }

  skin(p, i, o, k = 0) {
    const { j, w } = p.d, P = p.rest; let x = 0, y = 0, z = 0; const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
    for (let a = 0; a < 4; a++) { const ww = w[i * 4 + a] / 255; if (!ww) continue; const e = this.skinM[j[i * 4 + a]].elements;
      x += ww * (e[0] * px + e[4] * py + e[8] * pz + e[12]); y += ww * (e[1] * px + e[5] * py + e[9] * pz + e[13]); z += ww * (e[2] * px + e[6] * py + e[10] * pz + e[14]); }
    o[k] = x; o[k + 1] = y; o[k + 2] = z;
  }

  targets() {
    const f = this.fig, S = f.S; f.root.updateMatrixWorld(true);
    for (const i of this.used) this.skinM[i].multiplyMatrices(S.list[i].matrixWorld, S.skel.boneInverses[i]);
    if (this.hasDrape) for (let g = 0; g < 2; g++) for (let i = 0; i < 3; i++) { const e = S.list[this.legB[g][i]].matrixWorld.elements, o = this.legs[g][JOINTS[i]]; o[0] = e[12]; o[1] = e[13]; o[2] = e[14]; }
    const open = f.fx.coatOpen || 0;
    for (const p of this.pieces) {
      p.g0.set(p.g);
      if (p.drape) {
        p.anchor ||= (i, o) => this.skin(p, i, o);
        const c = p.drape.ctl, cp = f.fx.coatPart || 0;
        c.force = Math.max(0, cp); c.hold = Math.max(0, -cp); c.floor = this.gy; c.base = this.last.y; c.dt = this.ease; c.speed = Math.hypot(this.vel.x, this.vel.z);
        p.drape.solve(this.skinM[f.K.bi.hips].elements, this.legs, p.anchor, p.g, this.lean, p.d.opens ? open : 0);
        this.settle(p);
      } else for (let i = 0; i < p.n; i++) this.skin(p, i, p.g, i * 3);
    }
    for (const c of this.cols) { const m = S.list[c.b].matrixWorld; c.A.copy(c.a).sub(c.rest).applyMatrix4(m); c.E.copy(c.e).sub(c.rest).applyMatrix4(m); }
  }

  /** Keep the guide above the floor, folding the excess outward. */
  settle(p) {
    const gy = this.gy + 0.02, g = p.g, { R, C } = p, F = p.drape.F;
    if (!(gy > -1e8)) return;
    for (let c = 0; c < C; c++) for (let r = p.drape.r0 + 1; r < R; r++) {
      const i = r * C + c, k = i * 3; if (g[k + 1] >= gy) continue;
      const q = k - C * 3; let dx = g[k] - F[0], dz = g[k + 2] - F[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      // excess cloth gathers in soft folds rather than spreading flat
      const dy = Math.max(0, g[q + 1] - gy), h = Math.sqrt(Math.max(0, p.seg[i] ** 2 - dy * dy)) * T.poolSpread;
      const ex = g[k] - g[q], ez = g[k + 2] - g[q + 2], el = Math.hypot(ex, ez);
      let ux = el > h * 0.5 && el > 1e-4 ? ex / el : dx, uz = el > h * 0.5 && el > 1e-4 ? ez / el : dz;
      const cw = p.drape.chair || 0;
      if (cw > 0) { ux += (F[9] - ux) * cw * 0.7; uz += (F[11] - uz) * cw * 0.7; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; }
      g[k] = g[q] + ux * h; g[k + 1] = gy; g[k + 2] = g[q + 2] + uz * h;
    }
  }

  update(dt, ctx, near) {
    const f = this.fig;
    f.root.updateMatrixWorld(true);
    const root = (this._root ||= new THREE.Vector3()).setFromMatrixPosition(f.root.matrixWorld);
    const jump = root.distanceTo(this.last), fresh = this.fresh || jump > T.teleportDist;
    this.ground(ctx, root);
    const mx = fresh ? 0 : root.x - this.last.x, my = fresh ? 0 : root.y - this.last.y, mz = fresh ? 0 : root.z - this.last.z; this.last.copy(root);
    if (fresh) this.vel.set(0, 0, 0);
    else if (dt > 0) { const e = 1 - Math.exp(-dt * T.trailEase); this.vel.x += (mx / dt - this.vel.x) * e; this.vel.y += (my / dt - this.vel.y) * e; this.vel.z += (mz / dt - this.vel.z) * e; }
    // air moving past the body leans hanging cloth
    const gust = 0.75 + 0.25 * Math.sin(this.t * 1.7) + 0.15 * Math.sin(this.t * 4.3);
    let ax = (f.wind.x * gust - this.vel.x) * T.trailGain, az = (f.wind.z * gust - this.vel.z) * T.trailGain; const al = Math.hypot(ax, az);
    if (al > T.trailMax) { ax *= T.trailMax / al; az *= T.trailMax / al; }
    this.lean[0] = ax; this.lean[2] = az;
    // parting eases in real time, so it keeps up with poses that are driven through slow motion
    const slow = Math.min(1, Math.max(0.05, ctx.g?.scale ?? 1));
    this.ease = this.snap || jump > T.teleportDist ? -1 : dt / slow; this.snap = false;
    this.targets();
    const sim = this.quality > 0 && near;
    if (!sim) { for (const p of this.pieces) p.x.set(p.g); this.fresh = true; this.write(); return; }
    if (fresh) {
      for (const p of this.pieces) { p.x.set(p.g); p.o.set(p.g); p.g0.set(p.g); }
      this.fresh = false; this.acc = 0;
      for (let i = 0; i < 10; i++) for (const p of this.pieces) this.step(p, T.clothStep, 1, 0.5);
    }
    const sp = Math.hypot(mx, my, mz) / Math.max(dt, 1e-4), carry = 1 - T.clothInertia * Math.min(1, T.clothMaxSpeed / Math.max(sp, 1e-3));
    if (dt > 0) for (const p of this.pieces) { const k = p.drape ? Math.max(carry, T.skirtCarry) : carry * (p.d.carry ?? 1); for (let i = 0; i < p.n * 3; i += 3) { p.x[i] += mx * k; p.x[i + 1] += my * k; p.x[i + 2] += mz * k; p.o[i] += mx * k; p.o[i + 1] += my * k; p.o[i + 2] += mz * k; } }
    if (!fresh) for (const p of this.pieces) {
      // parted cloth goes along with its guide, all the way when time has nearly stopped
      const pt = p.drape?.parter, on = pt ? Math.max(pt.on, pt.rec) : 0; if (on <= 0) continue;
      const k = on * (T.coatPartCarry + (1 - T.coatPartCarry) * Math.max(pt.rec, 1 - Math.min(1, slow * 2))), ck = dt > 0 ? Math.max(carry, T.skirtCarry) : 0;
      for (let i = 0; i < p.n * 3; i += 3) {
        const dx = (p.g[i] - p.g0[i] - mx * ck) * k, dy = (p.g[i + 1] - p.g0[i + 1] - my * ck) * k, dz = (p.g[i + 2] - p.g0[i + 2] - mz * ck) * k;
        p.x[i] += dx; p.x[i + 1] += dy; p.x[i + 2] += dz; p.o[i] += dx; p.o[i + 1] += dy; p.o[i + 2] += dz;
      }
    }
    this.acc = Math.min(this.acc + dt, T.clothStep * T.clothMaxSteps);
    let n = Math.floor(this.acc / T.clothStep + 1e-6), h = T.clothStep;
    if (n === 0 && dt > 0) { n = 1; h = this.acc; } // slow motion: take the short step directly
    else if (n > 0) h = this.acc / n;
    if (n > 0) this.acc = 0;
    for (let s = 0; s < n; s++) { this.t += h; for (const p of this.pieces) this.step(p, h, (s + 1) / n, 1); }
    if (n === 0) for (const p of this.pieces) for (let i = 0; i < p.n; i++) if (p.free[i] === 0) for (let a = 0; a < 3; a++) p.x[i * 3 + a] = p.o[i * 3 + a] = p.g[i * 3 + a];
    this.write();
  }
  ground(ctx, root) {
    let g;
    if (ctx.world?.ground) g = ctx.world.ground(root.x, root.y + 0.3, root.z)?.y ?? -1e9;
    else g = ctx.ground ? ctx.ground(root.x, root.y + 0.5, root.z) : root.y;
    if (!Number.isFinite(g)) g = -1e9; this.gy = Math.min(g, root.y + 0.3);
  }

  step(p, h, u, live) {
    const { x, o, g, g0, free, n, d } = p, f = this.fig, sk = !!p.drape;
    const pt = sk ? p.drape.parter : null, part = pt ? Math.max(pt.on, pt.rec) : 0;
    const tilt = sk ? (1 - Math.min(1, p.drape.upright / 0.8)) * (1 - part) : 0;
    const chair = sk ? Math.max(p.drape.chair || 0, part * (0.4 + 0.6 * (pt?.rec || 0))) : 0;
    const grav = -T.gravity * (d.grav ?? (sk ? 0.5 + 0.5 * tilt : 1)) * h * h, drag = Math.exp(-(d.drag ?? (sk ? T.skirtDrag : T.clothDrag)) * h), stiff = (d.stiff ?? (sk ? T.skirtStiff : 0.02)) * (1 - 0.7 * tilt) + chair * 0.2;
    const W = f.wind, ws = (d.wind ?? 1) * live, gust = 0.7 + 0.3 * Math.sin(this.t * 1.7) + 0.2 * Math.sin(this.t * 4.3);
    const open = f.fx.coatOpen || 0, windy = W.x !== 0 || W.z !== 0 || W.y !== 0;
    const air = sk ? Math.min(1, this.vel.length() / 5) : 0;
    for (let i = 0; i < n; i++) {
      const k = i * 3, fr = free[i];
      const tx = g0[k] + (g[k] - g0[k]) * u, ty = g0[k + 1] + (g[k + 1] - g0[k + 1]) * u, tz = g0[k + 2] + (g[k + 2] - g0[k + 2]) * u;
      if (fr === 0) { x[k] = o[k] = tx; x[k + 1] = o[k + 1] = ty; x[k + 2] = o[k + 2] = tz; continue; }
      let vx = (x[k] - o[k]) / h, vy = (x[k + 1] - o[k + 1]) / h, vz = (x[k + 2] - o[k + 2]) / h;
      let wx = 0, wy = 0, wz = 0;
      if (windy && ws) { const fl = (gust + 0.25 * Math.sin(this.t * 9 + i * 0.7)) * ws; wx = W.x * fl; wy = W.y * fl; wz = W.z * fl; }
      if (air > 0.05) { const c = i % p.C, r = (i / p.C) | 0, fl = Math.sin(this.t * 11 - r * 0.9 + c * 1.3) * air * fr * 1.2; wx += fl * Math.cos(c); wz += fl * Math.sin(c); wy += fl * 0.5; }
      vx = wx + (vx - wx) * drag; vy = wy + (vy - wy) * drag; vz = wz + (vz - wz) * drag;
      o[k] = x[k]; o[k + 1] = x[k + 1]; o[k + 2] = x[k + 2];
      x[k] += vx * h; x[k + 1] += vy * h + grav; x[k + 2] += vz * h;
      const s = 1 - Math.pow(1 - Math.min(0.99, stiff + (1 - fr) * (1 - fr) * 0.5), h * 60);
      x[k] += (tx - x[k]) * s; x[k + 1] += (ty - x[k + 1]) * s; x[k + 2] += (tz - x[k + 2]) * s;
    }
    const L = p.L, it = this.quality > 1 ? T.clothIter + 2 : T.clothIter;
    for (let iter = 0; iter < it; iter++) {
      for (let l = 0; l < L.length; l += 6) {
        const i = L[l], j = L[l + 1], a = i * 3, b = j * 3, wi = free[i] === 0 ? 0 : 1, wj = free[j] === 0 ? 0 : 1; if (!wi && !wj) continue;
        const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        // across a draped skirt the rest length follows the guide, so spreading over the legs does not crumple it
        const df = len - (L[l + 5] || chair > 0.5 || part > 0.3 ? Math.hypot(g[b] - g[a], g[b + 1] - g[a + 1], g[b + 2] - g[a + 2]) : L[l + 2]);
        const c = (df / len) * L[l + 3] * (df < 0 ? L[l + 4] : 1) / (wi + wj);
        x[a] += dx * c * wi; x[a + 1] += dy * c * wi; x[a + 2] += dz * c * wi; x[b] -= dx * c * wj; x[b + 1] -= dy * c * wj; x[b + 2] -= dz * c * wj;
      }
      if (iter === 1) this.limit(p);
      if (iter === it - 1 || iter === 1) this.collide(p);
    }
    if (open > 0 && d.opens && !sk) this.openFront(p, open, h);
  }

  limit(p) {
    const { x, g, free, n } = p, pt = p.drape?.parter, part = pt ? Math.max(pt.on, pt.rec) : 0;
    const maxD = p.maxD * this.fig.scale * (p.drape ? (1 + (1 - Math.min(1, p.drape.upright / 0.8)) * (1 - part)) * (1 - 0.75 * Math.max(p.drape.chair || 0, part * (0.4 + 0.6 * (pt?.rec || 0)))) : 1);
    for (let i = 0; i < n; i++) {
      const fr = free[i]; if (fr === 0) continue; const k = i * 3, r = p.rootI[i] * 3;
      let dx = x[k] - g[k], dy = x[k + 1] - g[k + 1], dz = x[k + 2] - g[k + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz); const md = maxD * fr + 0.01;
      if (len > md) { const c = md / len; x[k] = g[k] + dx * c; x[k + 1] = g[k + 1] + dy * c; x[k + 2] = g[k + 2] + dz * c; }
      dx = x[k] - x[r]; dy = x[k + 1] - x[r + 1]; dz = x[k + 2] - x[r + 2]; len = Math.sqrt(dx * dx + dy * dy + dz * dz); const tl = p.tether[i] * 1.03;
      if (len > tl) { const c = tl / len; x[k] = x[r] + dx * c; x[k + 1] = x[r + 1] + dy * c; x[k + 2] = x[r + 2] + dz * c; }
    }
  }

  openFront(p, amt, h) {
    const e = this.fig.root.matrixWorld.elements, { x, R, C } = p;
    for (let r = 1; r < R; r++) for (let c = 0; c < C; c++) {
      const i = r * C + c; if (!p.free[i]) continue; const side = p.rest[i * 3] > 0 ? 1 : -1, front = Math.max(0, p.rest[i * 3 + 2] + 0.05) * 6;
      const s = side * Math.min(1, front) * amt * 2.5 * h; x[i * 3] += e[0] * s - e[8] * Math.abs(s) * 0.5; x[i * 3 + 2] += e[2] * s - e[10] * Math.abs(s) * 0.5;
    }
  }

  collide(p) {
    const { x, g, n, free, d } = p, pad = (d.pad ?? 0.025) * this.fig.scale, sided = !!p.drape;
    if (!(sided && (p.drape.chair > 0.5 || p.drape.parter?.rec > 0.5))) for (const c of p.cols) {
      const ax = c.A.x, ay = c.A.y, az = c.A.z, bx = c.E.x - ax, by = c.E.y - ay, bz = c.E.z - az, bb = bx * bx + by * by + bz * bz || 1e-6, R = c.r + pad;
      for (let i = 0; i < n; i++) {
        if (free[i] === 0) continue; const k = i * 3;
        let t = ((x[k] - ax) * bx + (x[k + 1] - ay) * by + (x[k + 2] - az) * bz) / bb; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + bx * t, qy = ay + by * t, qz = az + bz * t;
        let dx = x[k] - qx, dy = x[k + 1] - qy, dz = x[k + 2] - qz; const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= R * R) continue;
        let l = Math.sqrt(d2);
        if (d.hair) { // hair modelled close to the body keeps that closeness
          const gx = g[k] - qx, gy = g[k + 1] - qy, gz = g[k + 2] - qz, rr = Math.min(R, Math.sqrt(gx * gx + gy * gy + gz * gz));
          if (l < rr && l > 1e-5) { const s = (rr - l) / l; x[k] += dx * s; x[k + 1] += dy * s; x[k + 2] += dz * s; }
          continue;
        }
        if (sided) { // leave on the side the guide is on
          const gx = g[k] - qx, gy = g[k + 1] - qy, gz = g[k + 2] - qz, gl = Math.sqrt(gx * gx + gy * gy + gz * gz);
          if (gl > 1e-4 && (l < 1e-4 || (gx * dx + gy * dy + gz * dz) / (gl * l) < 0.5)) {
            const w = l < 1e-4 ? 1 : 0.6; dx = dx / (l || 1) * (1 - w) + gx / gl * w; dy = dy / (l || 1) * (1 - w) + gy / gl * w; dz = dz / (l || 1) * (1 - w) + gz / gl * w;
            l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
            const rr = Math.min(R, Math.max(gl, c.r * 0.9));
            x[k] = qx + dx / l * rr; x[k + 1] = qy + dy / l * rr; x[k + 2] = qz + dz / l * rr; continue;
          }
        }
        if (l > 1e-5) { const s = (R - l) / l; x[k] += dx * s; x[k + 1] += dy * s; x[k + 2] += dz * s; }
      }
    }
    const gy = this.gy + 0.015;
    for (let i = 0; i < n; i++) if (free[i] > 0 && x[i * 3 + 1] < gy) { x[i * 3 + 1] = gy; p.o[i * 3] += (x[i * 3] - p.o[i * 3]) * 0.5; p.o[i * 3 + 2] += (x[i * 3 + 2] - p.o[i * 3 + 2]) * 0.5; }
  }

  write() {
    const f = this.fig; _inv.copy(f.dyn.matrixWorld).invert();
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
