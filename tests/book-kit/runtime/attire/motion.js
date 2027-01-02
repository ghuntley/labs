// Secondary motion: position-based cloth on coarse particle grids that drive bones.
// Simulated in world space. Skirts and coat tails follow a drape guide (drape.js); capes, sleeves,
// cords and hair are free sheets and chains. Fixed substeps keep it stable at any frame rate.
import * as THREE from '../three.js';
import { BONE } from '../core/rig.js';
import { Drape } from './drape.js';

const _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _root = new THREE.Vector3();
const JOINTS = ['hip', 'knee', 'ankle'];

export class Motion {
  /** defs: sims from the asset. bones, inv: the part's skeleton arrays, extended here. map(x,y,z,out) refits bind positions. */
  constructor(api, look, defs, colliders, bones, inv, map, radius) {
    const fig = this.fig = look.figure, T = this.T = api.tuning;
    this.api = api; this.look = look; this.bones = bones; this.inv = inv;
    this.scale = (fig.height || 1.8) / 1.8;
    this.acc = 0; this.fresh = true; this.snap = true; this.ease = -1; this.t = ((+look.recipe?.seed || 1) * 1.37) % 10;
    this.skinM = bones.map(() => new THREE.Matrix4()); this.used = new Set();
    this.cols = (colliders || []).map(c => {
      const b = BONE[c[0]], fit = (x, y, z) => (map ? map(x, y, z, [0, 0, 0], c[0]) : [x, y, z]), k = radius ? radius(c[0]) : 1; this.used.add(b);
      return { b, name: c[0], a: new THREE.Vector3(...fit(c[1], c[2], c[3])), e: new THREE.Vector3(...fit(c[4], c[5], c[6])), r: c[7] * k, r2: (c[8] ?? c[7]) * k, A: new THREE.Vector3(), E: new THREE.Vector3() };
    });
    const col = n => this.cols.find(c => c.name === n) || { r: 0.08 * this.scale };
    this.legB = ['L', 'R'].map(s => [BONE['th' + s], BONE['sh' + s], BONE['ft' + s]]);
    const jp = i => [fig.joints[i * 3], fig.joints[i * 3 + 1], fig.joints[i * 3 + 2]];
    const legsRest = ['L', 'R'].map((s, i) => ({ hip: jp(this.legB[i][0]), knee: jp(this.legB[i][1]), ankle: jp(this.legB[i][2]), r0: col('th' + s).r, r1: col('sh' + s).r }));
    this.legs = [0, 1].map(() => ({ hip: [0, 0, 0], knee: [0, 0, 0], ankle: [0, 0, 0] }));
    this.count = 0;
    this.pieces = defs.map(d => {
      const n = d.rows * d.cols, P = Float32Array.from(d.P);
      if (map) { const o = [0, 0, 0]; for (let i = 0; i < n; i++) { map(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], o, d, i); P.set(o, i * 3); } }
      const p = { d, n, R: d.rows, C: d.cols, x: new Float32Array(n * 3), o: new Float32Array(n * 3), g: new Float32Array(n * 3), g0: new Float32Array(n * 3), rest: P, free: Float32Array.from(d.free) };
      for (let i = 0; i < n * 4; i++) if (d.w[i]) this.used.add(d.j[i]);
      p.bones = [];
      for (let i = 0; i < n; i++) {
        const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; b.name = `sim${d.base + i}`;
        bones[d.base + i] = b; inv[d.base + i] = new THREE.Matrix4().makeTranslation(-P[i * 3], -P[i * 3 + 1], -P[i * 3 + 2]); p.bones.push(b);
      }
      this.count += n;
      const guided = !!d.guide && d.cols >= 3;
      if (guided) { p.drape = new Drape(p, legsRest, this.scale); this.used.add(BONE.hips); }
      const L = [], at = (r, c) => r * d.cols + (d.closed ? (c + d.cols) % d.cols : c);
      const dist = (i, j) => Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]);
      const link = (i, j, k, comp = 1, rel = 0) => L.push(i, j, dist(i, j), k, comp, guided ? rel : 0);
      const hk = d.hk ?? (guided ? 0.5 : d.kind === 'hair' ? 0.3 : 0.8), bend = d.bend ?? 0.12, shear = d.shear ?? 0.2;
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
      for (let c = 0; c < d.cols; c++) {
        let acc = 0, root = at(0, c);
        for (let r = 0; r < d.rows; r++) { const i = at(r, c); if (r > 0) p.seg[i] = dist(i, i - d.cols); if (p.free[i] === 0) { root = i; acc = 0; } else acc += p.seg[i]; p.tether[i] = acc; p.rootI[i] = root; }
      }
      p.rf = []; for (let i = 0; i < n; i++) p.rf.push(this.frame(p, P, i, new THREE.Quaternion()).invert());
      p.maxD = d.slack ?? (guided ? 0.25 : 1.0);
      const names = d.collide; p.cols = this.cols.filter(c => !names || names.some(nm => c.name === nm || c.name === nm + 'L' || c.name === nm + 'R' || (nm === 'chest' && c.name === 'chest2')));
      // a node that rests inside a capsule keeps its own clearance, so rest poses are not pushed about
      p.clr = p.cols.map(c => {
        const out = new Float32Array(n), ab = _a.subVectors(c.e, c.a), bb = ab.lengthSq() || 1e-6;
        for (let i = 0; i < n; i++) {
          _b.fromArray(P, i * 3).sub(c.a); const t = Math.min(1, Math.max(0, _b.dot(ab) / bb));
          const R = c.r + (c.r2 - c.r) * t + (d.pad ?? T.collidePadM) * this.scale, l = _b.addScaledVector(ab, -t).length();
          out[i] = guided ? 1 : Math.min(1, Math.max(0.3, (l * 0.97) / R));
        }
        return out;
      });
      return p;
    });
    for (const p of this.pieces) if (p.d.ride != null) this.ride(p, this.pieces.find(q => q.d.base === p.d.ride));
    this.used = [...this.used];
    this.last = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.wind = new THREE.Vector3(); this.grav = new THREE.Vector3(0, -1, 0);
    this.lean = [0, 0, 0]; this.gy = -1e9; this.cut = fig.cut;
    this.hasDrape = this.pieces.some(p => p.drape);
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

  /** Lets loose cords ride on a skirt of another part of the same look. */
  adopt(others) {
    for (const p of this.pieces) {
      if (p.host || !p.d.rides) continue;
      for (const o of others) { const h = o !== this && o.pieces.find(q => q.drape && q.d.closed); if (h) { this.ride(p, h); p.hostM = o; break; } }
    }
  }

  /** Ties a cord or panel to the cloth under it: its targets move with the nearest nodes of `host`. */
  ride(p, host) {
    if (!host) return;
    const P = p.rest, H = host.rest, idx = new Int32Array(p.n * 4), wt = new Float32Array(p.n * 4);
    for (let i = 0; i < p.n; i++) {
      const best = [];
      for (let j = 0; j < host.n; j++) {
        const d = Math.hypot(P[i * 3] - H[j * 3], P[i * 3 + 1] - H[j * 3 + 1], P[i * 3 + 2] - H[j * 3 + 2]);
        if (best.length < 4 || d < best[3][0]) { best.push([d, j]); best.sort((a, b) => a[0] - b[0]); best.length = Math.min(4, best.length); }
      }
      let sum = 0;
      best.forEach(([d, j], k) => { idx[i * 4 + k] = j; wt[i * 4 + k] = 1 / (d * d + 1e-4); sum += wt[i * 4 + k]; });
      for (let k = 0; k < 4; k++) wt[i * 4 + k] /= sum || 1;
    }
    p.host = host; p.hi = idx; p.hw = wt; p.hn = new Float32Array(p.n * 3);
    host.sk ||= new Float32Array(host.n * 3);
  }

  follow(p) {
    const h = p.host, g = p.g, { R, C } = h, G = h.g, sk = h.sk, live = !this.fresh && this.ease >= 0;
    const M = p.hostM || this;
    if (h.skT !== M.tick) { h.skT = M.tick; for (let j = 0; j < h.n; j++) M.skin(h, j, sk, j * 3); }
    for (let i = 0; i < p.n; i++) {
      const k = i * 3; let dx = 0, dy = 0, dz = 0;
      for (let a = 0; a < 4; a++) {
        const j = p.hi[i * 4 + a] * 3, w = p.hw[i * 4 + a]; dx += (G[j] - sk[j]) * w; dy += (G[j + 1] - sk[j + 1]) * w; dz += (G[j + 2] - sk[j + 2]) * w;
        if (live) { dx += (h.x[j] - h.g0[j]) * w; dy += (h.x[j + 1] - h.g0[j + 1]) * w; dz += (h.x[j + 2] - h.g0[j + 2]) * w; }
      }
      g[k] += dx; g[k + 1] += dy; g[k + 2] += dz;
      // outward direction of the host there
      const j = p.hi[i * 4], r = (j / C) | 0, c = j % C;
      const c0 = h.d.closed ? (c - 1 + C) % C : Math.max(c - 1, 0), c1 = h.d.closed ? (c + 1) % C : Math.min(c + 1, C - 1);
      const A = (r * C + c0) * 3, B = (r * C + c1) * 3, U = (Math.max(r - 1, 0) * C + c) * 3, D = (Math.min(r + 1, R - 1) * C + c) * 3;
      const ux = G[B] - G[A], uy = G[B + 1] - G[A + 1], uz = G[B + 2] - G[A + 2], vx = G[D] - G[U], vy = G[D + 1] - G[U + 1], vz = G[D + 2] - G[U + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const F = h.drape?.F, ox = F ? G[j * 3] - F[0] : 0, oz = F ? G[j * 3 + 2] - F[2] : 1;
      if (nx * ox + nz * oz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      p.hn[k] = nx; p.hn[k + 1] = ny; p.hn[k + 2] = nz;
    }
  }

  reset() { this.fresh = true; this.snap = true; }
  dispose() { this.pieces = []; }

  skin(p, i, o, k = 0) {
    const { j, w } = p.d, P = p.rest; let x = 0, y = 0, z = 0; const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
    for (let a = 0; a < 4; a++) {
      const ww = w[i * 4 + a] / 255; if (!ww) continue; const e = this.skinM[j[i * 4 + a]].elements;
      x += ww * (e[0] * px + e[4] * py + e[8] * pz + e[12]); y += ww * (e[1] * px + e[5] * py + e[9] * pz + e[13]); z += ww * (e[2] * px + e[6] * py + e[10] * pz + e[14]);
    }
    o[k] = x; o[k + 1] = y; o[k + 2] = z;
  }

  targets() {
    for (const i of this.used) this.skinM[i].multiplyMatrices(this.bones[i].matrixWorld, this.inv[i]);
    if (this.hasDrape) for (let g = 0; g < 2; g++) for (let i = 0; i < 3; i++) { const e = this.bones[this.legB[g][i]].matrixWorld.elements, o = this.legs[g][JOINTS[i]]; o[0] = e[12]; o[1] = e[13]; o[2] = e[14]; }
    this.tick = (this.tick || 0) + 1;
    for (const p of this.pieces) {
      p.g0.set(p.g);
      if (p.drape) {
        p.anchor ||= (i, o) => this.skin(p, i, o);
        const c = p.drape.ctl;
        c.floor = this.gy; c.base = this.last.y; c.dt = this.ease; c.speed = Math.hypot(this.vel.x, this.vel.z);
        p.drape.solve(this.skinM[BONE.hips].elements, this.legs, p.anchor, p.g, this.lean, p.d.closed ? 0 : this.look.open || 0);
        this.settle(p);
      } else { for (let i = 0; i < p.n; i++) this.skin(p, i, p.g, i * 3); if (p.host && (!p.hostM || p.hostM.tick)) this.follow(p); }
    }
    for (const c of this.cols) { c.A.copy(c.a).applyMatrix4(this.skinM[c.b]); c.E.copy(c.e).applyMatrix4(this.skinM[c.b]); }
  }

  /** Keep the guide above the floor, folding the excess outward. */
  settle(p) {
    const gy = this.gy + 0.02, g = p.g, { R, C } = p, F = p.drape.F;
    if (!(gy > -1e8)) return;
    for (let c = 0; c < C; c++) for (let r = p.drape.r0 + 1; r < R; r++) {
      const i = r * C + c, k = i * 3; if (g[k + 1] >= gy) continue;
      const q = k - C * 3; let dx = g[k] - F[0], dz = g[k + 2] - F[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const dy = Math.max(0, g[q + 1] - gy), h = Math.sqrt(Math.max(0, p.seg[i] ** 2 - dy * dy)) * this.T.poolSpread;
      const ex = g[k] - g[q], ez = g[k + 2] - g[q + 2], el = Math.hypot(ex, ez);
      let ux = el > h * 0.5 && el > 1e-4 ? ex / el : dx, uz = el > h * 0.5 && el > 1e-4 ? ez / el : dz;
      const cw = p.drape.chair || 0;
      if (cw > 0) { ux += (F[9] - ux) * cw * 0.7; uz += (F[11] - uz) * cw * 0.7; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; }
      g[k] = g[q] + ux * h; g[k + 1] = gy; g[k + 2] = g[q + 2] + uz * h;
    }
  }

  env(root) {
    const { api, look, T } = this, env = api.engine.env || {};
    const w = look.wind || api.wind || env.wind; if (w) this.wind.copy(w).multiplyScalar(T.windGain); else this.wind.set(0, 0, 0);
    const g = look.gravity ?? api.gravity ?? env.gravity ?? 1;
    if (typeof g === 'number') this.grav.set(0, -g, 0); else this.grav.set(g.x ?? g[0], g.y ?? g[1], g.z ?? g[2]);
    this.weight = Math.min(1, this.grav.length());
    const fl = look.floor ?? api.floor;
    let gy = typeof fl === 'function' ? fl(root.x, root.y, root.z) : typeof fl === 'number' ? fl : fl === null || this.weight < 0.3 || look.carrier ? -1e9 : root.y;
    if (!Number.isFinite(gy)) gy = -1e9;
    this.gy = Math.min(gy, root.y + 0.3);
  }

  update(dt) {
    if (!this.pieces.length) return;
    const f = this.fig, T = this.T;
    f.root.updateMatrixWorld(true);
    const root = _root.setFromMatrixPosition(f.root.matrixWorld);
    const jump = root.distanceTo(this.last);
    const fresh = this.fresh || this.cut !== f.cut || jump > T.teleportM + this.vel.length() * dt * 2;
    this.cut = f.cut;
    this.env(root);
    const mx = fresh ? 0 : root.x - this.last.x, my = fresh ? 0 : root.y - this.last.y, mz = fresh ? 0 : root.z - this.last.z; this.last.copy(root);
    if (fresh) this.vel.set(0, 0, 0);
    else if (dt > 0) { const e = 1 - Math.exp(-dt * T.trailEasePerS); this.vel.x += (mx / dt - this.vel.x) * e; this.vel.y += (my / dt - this.vel.y) * e; this.vel.z += (mz / dt - this.vel.z) * e; }
    const ph = this.t * T.gustHz * 6.283, gust = 0.75 + 0.25 * Math.sin(ph) + 0.15 * Math.sin(ph * 2.5);
    let ax = (this.wind.x * gust - this.vel.x) * T.trailPerMps, az = (this.wind.z * gust - this.vel.z) * T.trailPerMps; const al = Math.hypot(ax, az);
    if (al > T.trailMax) { ax *= T.trailMax / al; az *= T.trailMax / al; }
    this.lean[0] = ax; this.lean[2] = az;
    this.ease = this.snap || fresh ? -1 : dt; this.snap = false;
    this.targets();
    this.quality = this.api.tier().sim;
    const cam = this.api.engine.camera, near = !cam || cam.position.distanceToSquared(root) < T.simRangeM * T.simRangeM;
    if (!(this.quality > 0 && near) || this.look.still) { for (const p of this.pieces) p.x.set(p.g); this.fresh = true; this.write(); return; }
    if (fresh) {
      for (const p of this.pieces) { p.x.set(p.g); p.o.set(p.g); p.g0.set(p.g); }
      this.fresh = false; this.acc = 0; this.carryV = [0, 0, 0];
      for (let i = 0; i < T.settleSteps; i++) for (const p of this.pieces) this.step(p, T.simStepS, 1, 0.5);
    }
    const sp = Math.hypot(mx, my, mz) / Math.max(dt, 1e-4);
    const inertia = this.look.inertia ?? (this.look.carrier ? T.carrierInertia : T.inertia);
    const carry = 1 - inertia * Math.min(1, T.maxSpeedMps / Math.max(sp, 1e-3));
    this.carryV = dt > 0 ? [mx / dt * carry, my / dt * carry, mz / dt * carry] : [0, 0, 0];
    if (dt > 0 && !fresh) for (const p of this.pieces) {
      const k = p.drape || p.host ? Math.max(carry, T.skirtCarry) : carry;
      for (let i = 0; i < p.n * 3; i += 3) { p.x[i] += mx * k; p.x[i + 1] += my * k; p.x[i + 2] += mz * k; p.o[i] += mx * k; p.o[i + 1] += my * k; p.o[i + 2] += mz * k; }
      const pt = p.drape?.parter, on = pt ? Math.max(pt.on, pt.rec) : 0;
      if (on > 0) for (let i = 0; i < p.n * 3; i += 3) {
        const c = on * T.coatPartCarry, dx = (p.g[i] - p.g0[i] - mx * k) * c, dy = (p.g[i + 1] - p.g0[i + 1] - my * k) * c, dz = (p.g[i + 2] - p.g0[i + 2] - mz * k) * c;
        p.x[i] += dx; p.x[i + 1] += dy; p.x[i + 2] += dz; p.o[i] += dx; p.o[i + 1] += dy; p.o[i + 2] += dz;
      }
    }
    this.acc = Math.min(this.acc + Math.max(dt, 0), T.simStepS * T.simMaxSteps);
    let n = Math.floor(this.acc / T.simStepS + 1e-6), h = T.simStepS;
    if (n === 0 && this.acc > 0) { n = 1; h = this.acc; } else if (n > 0) h = this.acc / n;
    if (n > 0) this.acc = 0;
    for (let s = 0; s < n; s++) { this.t += h; for (const p of this.pieces) this.step(p, h, (s + 1) / n, 1); }
    if (n === 0) for (const p of this.pieces) for (let i = 0; i < p.n; i++) if (p.free[i] === 0) for (let a = 0; a < 3; a++) p.x[i * 3 + a] = p.o[i * 3 + a] = p.g[i * 3 + a];
    this.write();
  }

  step(p, h, u, live) {
    const { x, o, g, g0, free, n, d } = p, T = this.T, sk = !!p.drape;
    const pt = sk ? p.drape.parter : null, part = pt ? Math.max(pt.on, pt.rec) : 0;
    const tilt = sk ? (1 - Math.min(1, p.drape.upright / 0.8)) * (1 - part) : 0;
    const chair = sk ? Math.max(p.drape.chair || 0, part * 0.4) : 0;
    const float = 1 - this.weight;
    const gk = T.gravityMps2 * (d.grav ?? 1) * (sk ? 0.5 + 0.5 * tilt : 1) * h * h;
    const gx = this.grav.x * gk, gy = this.grav.y * gk, gz = this.grav.z * gk;
    const drag = Math.exp(-(d.drag ?? 3) * (1 - 0.6 * float) * h);
    const stiff = (d.stiff ?? 0.03) * (1 - 0.7 * tilt) * (1 - 0.85 * float) + chair * 0.2;
    const W = this.wind, ws = (d.wind ?? 1) * live, ph = this.t * T.gustHz * 6.283, gust = 0.7 + 0.3 * Math.sin(ph) + 0.2 * Math.sin(ph * 2.5);
    const windy = ws && (W.x !== 0 || W.z !== 0 || W.y !== 0);
    const speed = Math.hypot(this.vel.x - W.x, this.vel.y - W.y, this.vel.z - W.z), air = Math.min(1.5, speed / 6) * live;
    // air carried along with the body: the share of travel the cloth did not feel still streams past it
    const cv = this.carryV, ck = sk ? 0 : Math.min(1, T.maxSpeedMps / Math.max(speed, 1e-3)) * 0.5;
    for (let i = 0; i < n; i++) {
      const k = i * 3, fr = free[i];
      const tx = g0[k] + (g[k] - g0[k]) * u, ty = g0[k + 1] + (g[k + 1] - g0[k + 1]) * u, tz = g0[k + 2] + (g[k + 2] - g0[k + 2]) * u;
      if (fr === 0) { x[k] = o[k] = tx; x[k + 1] = o[k + 1] = ty; x[k + 2] = o[k + 2] = tz; continue; }
      let vx = (x[k] - o[k]) / h, vy = (x[k + 1] - o[k + 1]) / h, vz = (x[k + 2] - o[k + 2]) / h;
      const vmax = 25, v2 = vx * vx + vy * vy + vz * vz; if (v2 > vmax * vmax) { const c = vmax / Math.sqrt(v2); vx *= c; vy *= c; vz *= c; }
      let wx = -cv[0] * ck, wy = -cv[1] * ck, wz = -cv[2] * ck;
      const c = i % p.C, r = (i / p.C) | 0;
      if (windy) { const fl = gust * ws; wx += W.x * fl; wy += W.y * fl; wz += W.z * fl; }
      if (air > 0.05) { const fl = Math.sin(this.t * 11 - r * 0.9 + c * 1.3) * air * fr * T.flutterMps; wx += fl * Math.cos(c); wz += fl * Math.sin(c); wy += fl * 0.5; }
      if (float > 0.05) { const fl = float * fr * T.floatDriftMps; wx += Math.sin(this.t * 0.9 + c * 0.8) * fl; wy += (0.6 + Math.sin(this.t * 0.7 + c)) * fl; wz += Math.cos(this.t * 0.8 + c * 1.1) * fl; }
      vx = wx + (vx - wx) * drag; vy = wy + (vy - wy) * drag; vz = wz + (vz - wz) * drag;
      o[k] = x[k]; o[k + 1] = x[k + 1]; o[k + 2] = x[k + 2];
      x[k] += vx * h + gx; x[k + 1] += vy * h + gy; x[k + 2] += vz * h + gz;
      const s = 1 - Math.pow(1 - Math.min(0.99, stiff + (1 - fr) * (1 - fr) * 0.5), h * 60);
      x[k] += (tx - x[k]) * s; x[k + 1] += (ty - x[k + 1]) * s; x[k + 2] += (tz - x[k + 2]) * s;
    }
    const L = p.L, it = this.quality > 1 ? T.simIterations + 2 : T.simIterations;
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
  }

  limit(p) {
    const { x, g, free, n } = p, pt = p.drape?.parter, part = pt ? Math.max(pt.on, pt.rec) : 0;
    const maxD = p.maxD * this.scale * (1 + (this.T.floatSlack - 1) * (1 - this.weight)) * (p.drape ? (1 + (1 - Math.min(1, p.drape.upright / 0.8)) * (1 - part)) * (1 - 0.75 * Math.max(p.drape.chair || 0, part * 0.4)) : 1);
    for (let i = 0; i < n; i++) {
      const fr = free[i]; if (fr === 0) continue; const k = i * 3, r = p.rootI[i] * 3;
      let dx = x[k] - g[k], dy = x[k + 1] - g[k + 1], dz = x[k + 2] - g[k + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz); const md = maxD * fr + 0.01;
      if (len > md) { const c = md / len; x[k] = g[k] + dx * c; x[k + 1] = g[k + 1] + dy * c; x[k + 2] = g[k + 2] + dz * c; }
      dx = x[k] - x[r]; dy = x[k + 1] - x[r + 1]; dz = x[k + 2] - x[r + 2]; len = Math.sqrt(dx * dx + dy * dy + dz * dz); const tl = p.tether[i] * 1.03;
      if (len > tl) { const c = tl / len; x[k] = x[r] + dx * c; x[k + 1] = x[r + 1] + dy * c; x[k + 2] = x[r + 2] + dz * c; }
    }
  }

  collide(p) {
    const { x, g, n, free, d } = p, pad = (d.pad ?? this.T.collidePadM) * this.scale, sided = !!p.drape;
    if (!(sided && p.drape.chair > 0.5)) for (let ci = 0; ci < p.cols.length; ci++) {
      const c = p.cols[ci], clr = p.clr[ci];
      const ax = c.A.x, ay = c.A.y, az = c.A.z, bx = c.E.x - ax, by = c.E.y - ay, bz = c.E.z - az, bb = bx * bx + by * by + bz * bz || 1e-6;
      for (let i = 0; i < n; i++) {
        if (free[i] === 0) continue; const k = i * 3;
        let t = ((x[k] - ax) * bx + (x[k + 1] - ay) * by + (x[k + 2] - az) * bz) / bb; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + bx * t, qy = ay + by * t, qz = az + bz * t, cr = c.r + (c.r2 - c.r) * t, R = (cr + pad) * clr[i];
        let dx = x[k] - qx, dy = x[k + 1] - qy, dz = x[k + 2] - qz; const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= R * R) continue;
        let l = Math.sqrt(d2);
        // leave on the side the rest shape is on
        const gx = g[k] - qx, gy = g[k + 1] - qy, gz = g[k + 2] - qz, gl = Math.sqrt(gx * gx + gy * gy + gz * gz);
        if (gl > 1e-4 && (l < 1e-4 || (gx * dx + gy * dy + gz * dz) / (gl * l) < 0.5)) {
          const w = l < 1e-4 ? 1 : 0.6; dx = dx / (l || 1) * (1 - w) + gx / gl * w; dy = dy / (l || 1) * (1 - w) + gy / gl * w; dz = dz / (l || 1) * (1 - w) + gz / gl * w;
          l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
          const rr = sided ? Math.min(R, Math.max(gl, cr * 0.9)) : R;
          x[k] = qx + dx / l * rr; x[k + 1] = qy + dy / l * rr; x[k + 2] = qz + dz / l * rr; continue;
        }
        if (l > 1e-5) { const s = (R - l) / l; x[k] += dx * s; x[k + 1] += dy * s; x[k + 2] += dz * s; }
      }
    }
    if (p.host) for (let i = 0; i < n; i++) {
      // never sink into the cloth it rides on
      const k = i * 3, N = p.hn, d0 = (x[k] - g[k]) * N[k] + (x[k + 1] - g[k + 1]) * N[k + 1] + (x[k + 2] - g[k + 2]) * N[k + 2];
      if (d0 < 0) { x[k] -= N[k] * d0; x[k + 1] -= N[k + 1] * d0; x[k + 2] -= N[k + 2] * d0; }
    }
    const gy = this.gy + 0.015;
    for (let i = 0; i < n; i++) if (free[i] > 0 && x[i * 3 + 1] < gy) { x[i * 3 + 1] = gy; p.o[i * 3] += (x[i * 3] - p.o[i * 3]) * 0.5; p.o[i * 3 + 2] += (x[i * 3 + 2] - p.o[i * 3 + 2]) * 0.5; }
  }

  write() {
    const e0 = this.fig.root.matrixWorld.elements; _s.setScalar(Math.hypot(e0[0], e0[1], e0[2]) || 1);
    for (const p of this.pieces) {
      if (p.C === 1) { const e = this.skinM[p.d.j[0]].elements; this.refX = (this._rx ||= new THREE.Vector3()).set(e[0], e[1], e[2]).normalize(); }
      for (let i = 0; i < p.n; i++) {
        this.frame(p, p.x, i, _q); _q.multiply(p.rf[i]);
        p.bones[i].matrixWorld.compose(_a.fromArray(p.x, i * 3), _q, _s);
      }
    }
  }
}
