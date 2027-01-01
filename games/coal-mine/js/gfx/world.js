// Dresses the carved workings: timbers, rails, lamps, pipe, the pit bottom.
import * as THREE from 'three';
import * as M from '../mine.js';
import { rng } from '../coal.js';
import { Builder, L } from './build.js';
import { buildShell, column, carve, floorRelief } from './shell.js';
import { makeLight } from './light.js';
import * as Pr from './props.js';
import { common, lighting } from './shaders.js';

const PI = Math.PI, H = PI / 2;
const { WOOD, WOOD_D, IRON, IRON_D } = Pr;
const _c = {};
export const solid = (x, y, z) => carve(x, y, z, column(x, z, _c));
export const groundAt = (x, z) => { column(x, z, _c); return _c.y + floorRelief(x, z, _c); };
// march from a point until rock
export function probe(x, y, z, dx, dy, dz, max = 8) {
  let t = 0;
  while (t < max && solid(x + dx * t, y + dy * t, z + dz * t) < 0) t += 0.05;
  return t;
}
const WARM = 0xffc48e, OIL = 0xffa860, COLD = 0x9fc4ff, ELEC = 0xffe2c4;

export class World {
  constructor(engine) {
    this.e = engine;
    this.r = rng(4242);
    this.chunks = new Map();
    this.lamps = [];
    this.signs = [];
    this.workMeshes = [[], [], [], []];
    this.gates = [];
    this.drips = [];
    this.plan();
    engine.rig.bakeGrid();
    this.shell();
    this.timbers();
    this.rails();
    this.services();
    this.scatter();
    this.pitBottom();
    this.facesDress();
    this.crewWorks();
    this.buildGates();
    for (const [k, b] of this.chunks) if (b.count) {
      engine.addStatic(b.geometry(engine.bakeFn(1.2)), engine.propMaterial());
      if (k[0] === 'w') this.workMeshes[+k[1]].push(engine.statics[engine.statics.length - 1]);
    }
    this.water();
    this.setWorks(0);
  }
  // builder for static props near a point
  B(x, z, tag = '') {
    const k = tag + ':' + Math.floor(x / 10) + ',' + Math.floor(z / 10);
    let b = this.chunks.get(k);
    if (!b) this.chunks.set(k, (b = new Builder()));
    return b;
  }
  at(road, t, off = 0) {
    const r = typeof road === 'number' ? M.ROADS[road] : road;
    const x = r.A[0] + r.ux * r.len * t - r.uz * off, z = r.A[2] + r.uz * r.len * t + r.ux * off;
    return [x, M.floorAt(x, z), z];
  }
  road(a, b) { return M.ROADS.find((r) => r.a === a && r.b === b); }

  // ------------------------------------------------------------ lamps first, so they can be baked
  lamp(x, y, z, o = {}) {
    const kind = o.kind || 'bulb';
    const col = o.col || (kind === 'oil' ? OIL : WARM);
    const l = makeLight(x, y + (o.dy || 0), z, col, (o.power || (kind === 'oil' ? 5 : 9)) * 0.6, o.range || (kind === 'oil' ? 8 : 11), { flicker: kind === 'oil' ? 0.07 : 0.012, ...o.light });
    this.e.rig.add(l);
    const rec = { l, x, y, z, kind, ...o };
    this.lamps.push(rec);
    return rec;
  }
  plan() {
    const R = (a, b) => this.road(a, b);
    const hang = (a, b, t, off, o = {}) => {
      const r = R(a, b), [x, y, z] = this.at(r, t, off);
      const top = probe(x, y + 1, z, 0, 1, 0) + 1;
      const h = Math.min(o.h || 2.25, top - 0.3);
      return this.lamp(x, y + h, z, { cord: top - h - 0.15, ...o });
    };
    // pit bottom
    this.lamp(0.2, 3.1, 2.2, { power: 16, range: 13, shade: true, cord: 1.2, col: ELEC, light: { volK: 0.4, bakeK: 0.75 } });
    this.lamp(3.0, 2.6, 0.9, { power: 10, range: 9, shade: true, cord: 1.6, col: 0xffd0a0, light: { volK: 0.4, bakeK: 0.75 } });
    this.lamp(-3.9, 2.5, 1.3, { power: 8, range: 8, shade: true, cord: 1.8, light: { volK: 0.4, bakeK: 0.75 } });
    this.lamp(0, 9, 9.6, { kind: 'none', col: COLD, power: 60, range: 16, light: { outer: 0.72, inner: 0.93, dx: 0, dy: -0.92, dz: -0.39, volK: 0.7, flicker: 0, bakeK: 0.3 } });
    this.lamp(-3.2, 1.9, 4.9, { kind: 'oil', power: 3.5, range: 6 });
    // main drift and brow
    hang('mouth', 'brow1', 0.45, -0.6);
    hang('brow1', 'j1', 0.75, 0.5, { power: 8 });
    hang('brow2', 'brow3', 0.5, -0.7, { kind: 'oil', h: 1.9 });
    this.lamp(...this.lift('j2', 0.6, 0.4, 2.4), { power: 10, cord: 0.6, shade: true });
    this.lamp(...this.lift('j3', -0.5, 0.3, 2.4), { power: 10, cord: 0.6, shade: true, col: 0xffb070 });
    hang('l1', 'l2', 0.5, 0.8, { kind: 'oil', h: 1.9 });
    hang('j1', 't1', 0.8, 0.3, { kind: 'oil', h: 1.95, power: 6 });
    hang('w1', 'w2', 0.75, 0, { kind: 'bulb', col: 0xffb46a, power: 8 });
    hang('c1', 'c2', 0.15, 0.5, { kind: 'oil', h: 1.8 });
    hang('j3', 's1', 0.9, 1.0, { kind: 'oil', h: 1.05, power: 4 });
    hang('d1', 'd2', 0.5, -0.6, { col: 0xffc090, power: 8 });
    const d3 = M.NODES.d3;
    this.lamp(d3[0], d3[1] + 2.9, d3[2] + 0.5, { power: 16, range: 12, shade: true, cord: 0.8, col: 0xffd2a0, light: { volK: 0.6 } });
    // one working lamp beside every face
    M.FACES.forEach((f, i) => {
      if (f.district === 4 && i !== 7) return;
      const side = i % 2 ? 1 : -1, u = side * 1.6, out = 1.7;
      const x = f.x + f.rx * u + f.nx * out, z = f.z + f.rz * u + f.nz * out;
      const low = f.district === 3;
      this.lamp(x, f.y + (low ? 1.05 : 1.95), z, { kind: i === 0 || f.district >= 3 ? 'bulb' : 'oil', power: low ? 4.5 : 7, range: 8, cord: 0.5, face: i, col: f.district === 2 ? 0xffb878 : undefined });
    });
    // crew works stage 2: a string of lamps down both inclines
    for (const [a, b, t] of [['j1', 'brow2', 0.5], ['brow2', 'brow3', 0.05], ['brow3', 'j2', 0.2], ['j2', 'l1', 0.6], ['l2', 'j3', 0.3]])
      hang(a, b, t, 0.75, { power: 7, range: 9, col: 0xffd9a8, work: 2, light: { on: 0, noBake: true } });
  }
  lift(n, dx, dz, h) { const p = M.NODES[n]; return [p[0] + dx, p[1] + h, p[2] + dz]; }

  shell() {
    const bake = this.e.bakeFn(1);
    for (const c of buildShell(this.e.q.step, 10)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(c.nor, 3));
      g.setAttribute('aMat', new THREE.BufferAttribute(c.mat, 4));
      g.setAttribute('aExt', new THREE.BufferAttribute(c.ext, 4));
      g.setAttribute('aBake', new THREE.BufferAttribute(bake(c.pos, c.nor), 3));
      g.setIndex(new THREE.BufferAttribute(c.idx, 1));
      this.e.addStatic(g, this.e.shellMaterial());
    }
  }

  // Keep the lens out of the ventilation duct.
  inDuct(x, y, z) {
    const D = this.duct;
    if (!D || z > -3 || z < -37) return false;
    for (let i = 0; i < D.length - 1; i++) {
      const a = D[i], b = D[i + 1];
      if (Math.abs(a[2] - z) > 3) continue;
      const dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / l));
      if (Math.hypot(x - a[0] - dx * t, y - a[1] - (b[1] - a[1]) * t, z - a[2] - dz * t) < 0.5) return true;
    }
    return false;
  }
  nearFace(x, z, d = 2.6) { return M.FACES.some((f) => Math.hypot(f.x - x, f.z - z) < d); }
  nearGate(x, z) { return M.GATES.some((g) => Math.hypot(g.x - x, g.z - z) < 1.0); }

  // ------------------------------------------------------------ timber sets
  timbers() {
    const r = this.r;
    this.sets = [];
    for (const road of M.ROADS) {
      if (road.id === 0) continue;
      const steel = road.district === 4 || road.a === 'l2';
      const gap = road.district === 3 ? 1.7 : road.surf === 5 ? 2.2 : 1.9;
      const n = Math.floor(road.len / gap);
      let prev = null;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const [x, y, z] = this.at(road, t);
        const px = -road.uz, pz = road.ux;
        // skip junctions
        const yaw = Math.atan2(road.ux, road.uz);
        const hl = probe(x, y + 1, z, -px, 0, -pz, 5), hr = probe(x, y + 1, z, px, 0, pz, 5);
        if (hl > road.w + 0.7 || hr > road.w + 0.7 || this.nearFace(x, z, 2.4) || this.nearGate(x, z)) { prev = null; continue; }
        const top = probe(x, y + 0.8, z, 0, 1, 0) + 0.8;
        const b = this.B(x, z);
        const hgt = Math.min(top - 0.12, road.h - 0.05);
        const wl = Math.min(hl, road.w + 0.3) - 0.22, wr = Math.min(hr, road.w + 0.3) - 0.22;
        b.push(x, y, z, yaw);
        // local x = (cos yaw, -sin yaw) = (uz, -ux) = -(px,pz): so local +x is the `hl` side
        const L_ = wr, R_ = wl;
        const inset = 0.22;
        if (steel) {
          b.mat(L.iron, [0.5, 0.45, 0.42], 0.6, 0.5);
          const pts = [];
          const w = Math.min(L_, R_) + 0.05, hh = hgt + 0.05;
          for (let k = 0; k <= 12; k++) {
            const a = (k / 12) * PI, s = Math.sin(a), c = Math.cos(a);
            pts.push([-c * w * (k === 0 || k === 12 ? 1.02 : 1), k === 0 || k === 12 ? -0.1 : 0.9 + s * (hh - 0.9) + 0, 0]);
          }
          pts.splice(1, 0, [-w, 0.5, 0]); pts.splice(pts.length - 1, 0, [w, 0.5, 0]);
          b.tube(pts.filter((p, k) => k !== 2 && k !== pts.length - 3), 0.065, { n: 4, segs: 22, flat: 1.3 });
          b.mat(L.wood, WOOD_D, 0.9);
          if (prev !== null) for (let k = 2; k < 11; k += 1) { if (r() < 0.25) continue; const p = pts[k + 1] || pts[k]; b.box(0.16, 0.035, road.len / n, p[0] * 1.04, p[1] + 0.07, -road.len / n / 2, 0, road.grade * -1, Math.atan2(p[1] - 0.9, p[0]) - H); }
        } else {
          const tone = 0.75 + r() * 0.4, col = [WOOD[0] * tone, WOOD[1] * tone, WOOD[2] * tone];
          b.mat(L.wood, col, 0.9);
          const th = road.district === 3 ? 0.16 : 0.21;
          const round = r() < 0.5 ? 7 : 0;
          const lean = (r() - 0.5) * 0.06;
          for (const [s, w] of [[-1, L_], [1, R_]]) {
            b.strut([s * (w + 0.12), -0.15, 0], [s * (w - inset + 0.1), hgt - th * 0.4, lean], th, th, { round, segs: 3, jit: 0.012, taper: 0.08 });
          }
          b.mat(L.wood, [col[0] * 0.9, col[1] * 0.9, col[2] * 0.9], 0.9);
          b.strut([-L_ - 0.25, hgt, 0], [R_ + 0.25, hgt + (r() - 0.5) * 0.04, 0], th * 1.05, th, { segs: 3, jit: 0.01, ch: 0.12 });
          // wedges and lagging boards over the caps
          b.mat(L.wood, WOOD_D, 0.95);
          for (const s of [-1, 1]) if (r() < 0.7) b.box(0.16, 0.07, 0.3, s * ((s < 0 ? L_ : R_) - 0.15), hgt + th / 2 + 0.035, 0, 0.2 * s);
          if (prev !== null) {
            const span = road.len / n, boards = 4 + ((r() * 4) | 0);
            for (let k = 0; k < boards; k++) {
              if (r() < 0.2) continue;
              const u = -L_ + 0.2 + ((k + r() * 0.6) / boards) * (L_ + R_ - 0.4);
              b.box(0.14 + r() * 0.1, 0.04, span + 0.25, u, hgt + th / 2 + 0.03 - (road.grade * span) / 2, -span / 2, (r() - 0.5) * 0.08, -road.grade, 0);
            }
          }
        }
        b.pop();
        this.sets.push({ x, y, z, road, t, hgt, yaw });
        prev = t;
      }
    }
  }

  // ------------------------------------------------------------ track
  rails() {
    const ids = ['inset', 'mouth', 'brow1', 'j1', 'brow2', 'brow3'];
    const path = [];
    for (let i = 0; i < ids.length - 1; i++) {
      const r = this.road(ids[i], ids[i + 1]);
      for (let s = 0; s < r.len; s += 1) path.push(this.at(r, s / r.len, M.RAIL_OFFSET));
    }
    const last = this.road('brow2', 'brow3');
    path.push(this.at(last, 0.92, M.RAIL_OFFSET));
    // The track leaves the cage mouth and swings onto the right of the drift.
    const ctrl = [new THREE.Vector3(0.3, 0, 7.6), new THREE.Vector3(0.5, 0, 3), new THREE.Vector3(0.85, 0, -1.5), ...path.filter((p) => p[2] < -4.5).map((p) => new THREE.Vector3(p[0], 0, p[2]))];
    const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
    const len = curve.getLength(), n = Math.floor(len / 0.5);
    const S = curve.getSpacedPoints(n).map((p) => { p.y = M.floorAt(p.x, p.z); return p; });
    // relax heights
    for (let it = 0; it < 6; it++) for (let i = 1; i < n; i++) S[i].y = (S[i - 1].y + S[i].y * 2 + S[i + 1].y) / 4;
    this.track = S;
    const g = 0.33;
    const side = (i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(n, i + 1)]; const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); return [dz / l, -dx / l]; };
    for (let i = 0; i < n; i++) {
      const a = S[i], c = S[i + 1], [sx, sz] = side(i), [tx, tz] = side(i + 1);
      const b = this.B(a.x, a.z);
      const yaw = Math.atan2(c.x - a.x, c.z - a.z);
      b.mat(L.wood, [0.36 + this.r() * 0.12, 0.33, 0.3], 0.95);
      b.box(1.15 + this.r() * 0.1, 0.09, 0.17, a.x, a.y + 0.0, a.z, yaw + (this.r() - 0.5) * 0.08, 0, (this.r() - 0.5) * 0.04);
      b.mat(L.iron, [0.55, 0.5, 0.48], 0.55, 0.6);
      for (const s of [-g, g]) {
        const p = [a.x + sx * s, a.y + 0.04, a.z + sz * s], q = [c.x + tx * s, c.y + 0.04, c.z + tz * s];
        const o = (v, w, h) => [v[0] + (v === p ? sx : tx) * w, v[1] + h, v[2] + (v === p ? sz : tz) * w];
        // head and web as an open profile
        const pr = [[-0.035, 0], [-0.012, 0.015], [-0.012, 0.05], [-0.025, 0.055], [-0.025, 0.085], [0.025, 0.085], [0.025, 0.055], [0.012, 0.05], [0.012, 0.015], [0.035, 0]];
        for (let k = 0; k < pr.length - 1; k++) {
          if (k === 4) b.mat(L.iron, [0.9, 0.9, 0.95], 0.45, 0.8); else if (k === 5 || k === 0) b.mat(L.iron, [0.55, 0.5, 0.48], 0.6, 0.5);
          const A = o(p, ...pr[k]), Bq = o(p, ...pr[k + 1]), C = o(q, ...pr[k + 1]), D = o(q, ...pr[k]);
          b.quad(D, C, Bq, A, [i * 0.5, k * 0.05, i * 0.5 + 0.5, k * 0.05 + 0.05]);
        }
      }
    }
    // buffer stop
    const e = S[n], f = S[n - 2], yaw = Math.atan2(e.x - f.x, e.z - f.z);
    const b = this.B(e.x, e.z);
    b.push(e.x, e.y, e.z, yaw);
    b.mat(L.wood, WOOD_D, 0.9); b.box(1.2, 0.25, 0.25, 0, 0.45, 0);
    for (const s of [-0.4, 0.4]) { b.box(0.18, 0.6, 0.18, s, 0.25, 0.1); b.strut([s, 0, 0.8], [s, 0.5, 0.15], 0.14); }
    b.pop();
  }

  // ------------------------------------------------------------ pipes, cable, ventilation duct
  services() {
    for (const rec of this.lamps) {
      if (rec.kind === 'none') continue;
      const b = this.B(rec.x, rec.z, rec.work ? 'w' + rec.work : '');
      const top = probe(rec.x, rec.y, rec.z, 0, 1, 0, 4);
      Pr.lantern(b, rec.x, rec.y, rec.z, { kind: rec.kind, shade: rec.shade, cord: Math.max(0.05, top - (rec.kind === 'oil' ? 0.3 : 0.18) + 0.1), glow: rec.kind === 'oil' ? [1, 0.55, 0.2] : [1, 0.72, 0.42] });
    }
    // Follow the left rib of the main road with a pipe and a sagging cable.
    const run = (names, off, h, fn) => {
      const pts = [];
      for (let i = 0; i < names.length - 1; i++) {
        const r = this.road(names[i], names[i + 1]);
        const n = Math.ceil(r.len / 1.5);
        for (let k = i ? 1 : 0; k <= n; k++) {
          const [x, y, z] = this.at(r, k / n, 0);
          const px = -r.uz * Math.sign(off), pz = r.ux * Math.sign(off);
          const w = Math.min(probe(x, y + h, z, px, 0, pz, 4), r.w + 0.2) - Math.abs(off);
          pts.push([x + px * w, y + h, z + pz * w]);
        }
      }
      fn(pts);
    };
    const main = ['mouth', 'brow1', 'j1', 'brow2', 'brow3', 'j2', 'l1', 'l2', 'j3', 'd1', 'd2'];
    const seg = (pts, k, fn) => { for (let i = 0; i < pts.length - 1; i += k) fn(pts.slice(i, i + k + 1), i); };
    run(main, -0.3, 0.3, (pts) => seg(pts, 6, (s) => {
      const b = this.B(s[0][0], s[0][2]);
      b.mat(L.iron, [0.42, 0.36, 0.33], 0.7, 0.4);
      b.tube(s, 0.05, { n: 7, segs: s.length * 2 });
      for (let i = 1; i < s.length; i += 3) { b.ball(0.075, ...s[i], { n: 7 }); b.mat(L.wood, WOOD_D); b.box(0.16, 0.3, 0.16, s[i][0], s[i][1] - 0.2, s[i][2]); b.mat(L.iron, [0.42, 0.36, 0.33], 0.7, 0.4); }
    }));
    const cable = (names, off, h) => run(names, off, h, (pts) => seg(pts, 6, (s) => {
      const b = this.B(s[0][0], s[0][2]);
      b.mat(L.flat, [0.015, 0.015, 0.016], 0.45);
      const q = [];
      for (let i = 0; i < s.length - 1; i++) { const a = s[i], c = s[i + 1]; q.push(a, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - 0.13, (a[2] + c[2]) / 2]); }
      q.push(s[s.length - 1]);
      b.tube(q, 0.014, { n: 4, segs: q.length * 3 });
    }));
    cable(main, 0.22, 1.9);
    cable(['j1', 't1', 't2'], 0.22, 1.75);
    cable(['j2', 'w1', 'w2', 'w3'], -0.22, 1.75);
    // canvas ventilation duct
    run(['mouth', 'brow1', 'j1', 'brow2', 'brow3', 'j2'], -0.42, 2.3, (pts) => {
      this.duct = pts;
      const f0 = pts[0], fb = this.B(f0[0], f0[2]);
      fb.mat(L.iron, [0.3, 0.38, 0.34], 0.6, 0.4); fb.cyl(0.25, 0.7, f0[0], f0[1], f0[2] + 0.3, { rx: H, n: 16 });
      fb.mat(L.flat, [0.01, 0.01, 0.01], 0.9); fb.cyl(0.21, 0.02, f0[0], f0[1], f0[2] + 0.66, { rx: H, n: 16 });
      fb.mat(L.iron, IRON, 0.5, 0.5); for (let i = -2; i <= 2; i++) fb.box(0.42 - Math.abs(i) * 0.07, 0.015, 0.015, f0[0], f0[1] + i * 0.075, f0[2] + 0.68);
      for (const s of [-0.2, 0.2]) fb.box(0.02, 2.2, 0.02, f0[0] + s, f0[1] + 1.3, f0[2] + 0.3);
      return seg(pts, 5, (s, i0) => {
      const b = this.B(s[0][0], s[0][2]);
      b.mat(L.cloth, [0.3, 0.27, 0.2], 0.9);
      b.tube(s, (v) => 0.16 + 0.01 * Math.sin(v * 60 + i0), { n: 10, segs: s.length * 5, uvs: 1.5 });
    }); });
  }

  // ------------------------------------------------------------ loose rock, odds and ends
  scatter() {
    const r = this.r, dens = this.e.q.cheap ? 0.3 : this.e.q.maxL < 5 ? 0.6 : 1;
    for (const road of M.ROADS) {
      if (road.id === 0) continue;
      const n = Math.floor(road.len * 5 * dens);
      for (let i = 0; i < n; i++) {
        const t = r(), s = r() < 0.5 ? -1 : 1, edge = r() < 0.8;
        const rub = road.surf === M.SURF.rubble;
        const off = edge && !(rub && r() < 0.6) ? s * (road.w - 0.1 - r() * 0.6) : (r() - 0.5) * road.w * 1.6;
        const [x, , z] = this.at(road, t, off);
        if (M.sdf(x, z) > 0.1) continue;
        if (road.surf === 1 && Math.abs(off - M.RAIL_OFFSET) < 0.7) continue;
        const big = Math.abs(off) > road.w - 0.6;
        const size = big ? 0.08 + r() ** 2 * 0.3 : rub ? 0.04 + r() * 0.09 : 0.025 + r() * 0.05;
        const b = this.B(x, z);
        const coal = road.district > 0 ? r() < 0.65 : r() < 0.3;
        const tone = 0.5 + r() * 0.3;
        if (coal) b.mat(L.coal, [1, 1, 1], 0.55); else b.mat(L.rock, [tone, tone * 0.97, tone * 0.94], 0.95);
        b.rock(size, x, groundAt(x, z) + size * 0.15, z, { n: size > 0.15 ? 8 : 5, m: size > 0.15 ? 5 : 3, seed: i + road.id * 100, sy: 0.55 + r() * 0.4, sx: 1 + r() * 0.6 });
      }
    }
    // hand-placed clutter along the ribs
    const clutter = (a, b2, t, s, fn) => {
      const road = this.road(a, b2), [x, y, z] = this.at(road, t);
      const px = -road.uz * s, pz = road.ux * s, w = Math.min(probe(x, y + 0.5, z, px, 0, pz, 4), road.w + 0.3) - 0.5;
      const cx = x + px * w, cz = z + pz * w;
      const b = this.B(cx, cz);
      b.push(cx, groundAt(cx, cz) - 0.03, cz, Math.atan2(-px, -pz)); // local +z faces into the road
      fn(b, r);
      b.pop();
    };
    const stack = (b) => { b.mat(L.wood, WOOD, 0.9); for (let i = 0; i < 7; i++) { const row = i < 4 ? 0 : i < 6 ? 1 : 2, k = [i, i - 4 + 0.5, 1.5][row]; b.beam(0.17, 1.8, 0.17, (r() - 0.5) * 0.2, 0.09 + row * 0.16, -0.2 + k * 0.18 - row * 0.05 + (row === 2 ? 0 : 0), 0.05 * (r() - 0.5), 0, H, { round: 7, segs: 2, jit: 0.01 }); } };
    const tools = (b) => { Pr.shovel(b, 0, 0.02, 0.1, 0.3, -0.3, 0.1); b.push(0.5, 0.05, 0.15, 0.4, -0.28, 0); b.push(0, 0.1, 0); Pr.pickaxe(b); b.pop(); b.pop(); };
    const boxes = (b) => { Pr.crate(b, 0, 0, 0, 0.6, 0.1); Pr.crate(b, 0.65, 0, 0.05, 0.5, -0.2); Pr.crate(b, 0.1, 0.6, 0, 0.45, 0.5); };
    const drums = (b) => { Pr.barrel(b, 0, 0, 0, { drum: true }); Pr.barrel(b, 0.68, 0, -0.05, { drum: true, col: [0.3, 0.36, 0.4] }); };
    const sacks = (b) => { for (let i = 0; i < 5; i++) Pr.sack(b, (i % 3) * 0.55 - 0.5 + (i > 2 ? 0.3 : 0), i > 2 ? 0.22 : 0, 0, r() * 0.6 - 0.3); };
    clutter('mouth', 'brow1', 0.7, -1, stack);
    clutter('brow1', 'j1', 0.45, -1, boxes);
    clutter('j1', 't1', 0.5, 1, tools);
    clutter('j1', 'brow2', 0.6, -1, sacks);
    clutter('brow2', 'brow3', 0.3, -1, stack);
    clutter('brow3', 'j2', 0.5, 1, drums);
    clutter('j2', 'w1', 0.8, 1, (b) => Pr.barrel(b, 0, 0, 0, {}));
    clutter('w1', 'w2', 0.4, -1, sacks);
    clutter('j2', 'c1', 0.8, -1, tools);
    clutter('l1', 'l2', 0.25, 1, boxes);
    clutter('j3', 'd1', 0.8, 1, drums);
    clutter('d1', 'd2', 0.3, 1, stack);
    clutter('t1', 't3', 0.4, -1, tools);
    // an abandoned tub on its side
    { const n = M.NODES.d3, x = n[0] + 2.6, z = n[2] + 2.3; Pr.tub(this.B(x, z), x, n[1], z, 0.9, { fill: 0.8 }); }
  }

  // ------------------------------------------------------------ pit bottom
  pitBottom() {
    const b = this.B(0, 2, 'hall'), r = this.r;
    const S = M.STATIONS;
    // --- the shaft and cage, north wall of the inset (behind spawn, +z)
    b.push(0, 0, 7.9, PI); // local +z now faces the hall (-z world)
    b.mat(L.iron, IRON_D, 0.6, 0.5);
    for (const s of [-1, 1]) for (const d of [-1, 1]) b.box(0.16, 14, 0.16, s * 1.5, 7, d * 1.1 - 0.9);
    for (let y = 0.2; y < 12; y += 1.6) for (const s of [-1, 1]) { b.box(0.1, 0.12, 2.2, s * 1.5, y + 1.2, -0.9); b.strut([s * 1.5, y, -2.0], [s * 1.5, y + 1.2, 0.2], 0.06); }
    // brick shaft lining
    b.mat(L.brick, [0.55, 0.52, 0.5], 0.9);
    b.box(0.6, 16, 4.4, -2.1, 7.5, -1.3, 0, 0, 0, { uvs: 0.62, seg: 2 }); b.box(0.6, 16, 4.4, 2.1, 7.5, -1.3, 0, 0, 0, { uvs: 0.62, seg: 2 }); b.box(4.8, 16, 0.6, 0, 7.5, -2.6, 0, 0, 0, { uvs: 0.62, seg: 2 });
    b.box(4.8, 12.5, 0.6, 0, 9.35, 0.75, 0, 0, 0, { uvs: 0.62, seg: 2 });
    b.mat(L.iron, IRON_D, 0.6, 0.5); b.box(4.0, 0.3, 0.7, 0, 3.1, 0.75);
    b.mat(L.flat, [0.5, 0.65, 0.9], 1, 0, 1.5); b.box(3.6, 0.1, 2.8, 0, 15, -1);
    b.pop();
    // the cage itself is separate so it can rise
    const cb = new Builder();
    cb.mat(L.iron, [0.5, 0.5, 0.52], 0.55, 0.5);
    cb.box(2.5, 0.1, 1.9, 0, 0.05, 0); cb.box(2.6, 0.12, 2.0, 0, 2.6, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.box(0.09, 2.6, 0.09, sx * 1.22, 1.3, sz * 0.92);
    cb.mat(L.iron, [0.42, 0.36, 0.33], 0.7, 0.4);
    for (const sx of [-1, 1]) cb.box(0.04, 1.3, 1.84, sx * 1.22, 0.75, 0);
    cb.box(2.44, 2.5, 0.04, 0, 1.3, -0.93);
    cb.mat(L.iron, IRON, 0.5, 0.6);
    for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) cb.box(0.025, 1.2, 0.025, sx * 1.22, 2.0, -0.85 + i * 0.21);
    // folding gate, half drawn
    for (let i = 0; i < 8; i++) { const x = -1.15 + i * 0.075; cb.box(0.03, 2.3, 0.03, x, 1.3, 0.93); if (i < 7) for (let k = 0; k < 6; k++) cb.box(0.012, 0.4, 0.012, x + 0.037, 0.35 + k * 0.38, 0.95, 0, 0, (k % 2 ? 1 : -1) * 0.19); }
    cb.box(2.5, 0.08, 0.08, 0, 2.48, 0.93);
    for (const sx of [-1, 1]) cb.strut([sx * 1.1, 2.66, 0], [0, 3.8, 0], 0.05);
    cb.cyl(0.035, 12, 0, 9.8, 0, { n: 6, open: true });
    cb.mat(L.flat, [1, 0.7, 0.4], 0.4, 0, 6); cb.ball(0.05, 0.8, 2.45, 0.5);
    this.cage = this.dyn(cb, 0, 0, 8.8, PI);

    // signal bell and knocker wire by the gate
    b.mat(L.iron, [1.0, 0.75, 0.35], 0.35, 0.9);
    b.lathe([[0.11, 0], [0.1, 0.02], [0.06, 0.08], [0.04, 0.14], [0, 0.15]], 1.75, 1.9, 6.6, { n: 12 });
    b.mat(L.wood, WOOD_D); b.beam(0.16, 2.6, 0.16, 1.95, 1.3, 6.75); b.box(0.5, 0.08, 0.08, 1.8, 2.1, 6.65);

    // --- girders across the hall roof
    b.mat(L.iron, [0.4, 0.38, 0.37], 0.7, 0.4);
    for (let z = -1.5; z <= 6.6; z += 2.0) {
      const w = probe(0, 3.6, z, 1, 0, 0, 9) + 0.3, w2 = probe(0, 3.6, z, -1, 0, 0, 9) + 0.3;
      const cx = (w - w2) / 2, len = w + w2;
      b.box(len, 0.03, 0.2, cx, 3.72, z); b.box(len, 0.24, 0.03, cx, 3.85, z); b.box(len, 0.03, 0.2, cx, 3.98, z);
    }
    b.mat(L.wood, WOOD_D, 0.95);
    for (let x = -5.6; x <= 5.6; x += 0.45) { const z1 = Math.abs(x) > 2.2 ? 8 : 6.4; b.box(0.42, 0.05, z1 + 3, x, 4.03, (z1 - 3) / 2); }
    // columns
    for (const [x, z] of [[2.2, 6.3], [-2.3, 6.2]]) {
      b.mat(L.wood, WOOD, 0.9); b.beam(0.34, 3.9, 0.34, x, 1.9, z, 0.1, 0, 0, { segs: 4 });
      b.mat(L.iron, IRON_D, 0.6, 0.5); b.box(0.4, 0.3, 0.4, x, 0.15, z, 0.1); b.box(0.38, 0.08, 0.38, x, 2.6, z, 0.1);
      b.mat(L.wood, WOOD, 0.9); b.strut([x, 2.9, z], [x + Math.sign(x) * 0.9, 3.72, z], 0.2); b.strut([x, 2.9, z], [x - Math.sign(x) * 0.9, 3.72, z], 0.2);
    }

    // --- weighbridge
    const sx = S.scale.x, sz = S.scale.z;
    b.push(sx, 0, sz, 0);
    b.mat(L.iron, IRON_D, 0.6, 0.5); b.box(1.9, 0.06, 1.9, 0, 0.03, 0);
    b.mat(L.iron, [0.4, 0.39, 0.38], 0.75, 0.3); b.box(1.7, 0.07, 1.7, 0, 0.045, 0);
    b.mat(L.flat, [0.32, 0.22, 0.04], 0.8);
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { if (i % 2) continue; b.box(0.22, 0.012, 0.08, -0.84 + i * 0.24 + 0.1, 0.064, s * 0.9); b.box(0.08, 0.012, 0.22, s * 0.9, 0.064, -0.84 + i * 0.24 + 0.1); }
    b.pop();
    // dial column
    b.push(sx + 0.75, 0, sz - 1.3, -0.75);
    b.mat(L.iron, [0.22, 0.34, 0.3], 0.5, 0.3);
    b.box(0.5, 0.12, 0.4, 0, 0.06, 0); b.lathe([[0.16, 0.1], [0.1, 0.3], [0.08, 1.3], [0.14, 1.4]], 0, 0, 0, { n: 10 });
    b.push(0, 1.72, 0, 0, H, 0);
    b.lathe([[0, -0.1], [0.36, -0.1], [0.4, -0.06], [0.4, 0.08], [0.37, 0.1], [0.35, 0.06]], 0, 0, 0, { n: 28 });
    b.mat(L.iron, [1.1, 0.8, 0.4], 0.3, 0.9); b.lathe([[0.405, 0.06], [0.41, 0.1], [0.36, 0.115], [0.35, 0.07]], 0, 0, 0, { n: 28 });
    b.pop(); b.pop();
    this.dial = { x: sx + 0.75, y: 1.72, z: sz - 1.3, ry: -0.75 };
    // the receiving tub on a spur plate
    b.mat(L.iron, [0.3, 0.3, 0.3], 0.8, 0.3); b.box(1.5, 0.03, 3.2, 4.95, 0.015, 0.4);
    Pr.tub(b, 4.95, 0.03, 0.2, 0, { fill: 0.5 });
    // weighman's desk
    b.push(5.2, 0, -1.6, -0.9);
    b.mat(L.wood, WOOD, 0.8); b.box(1.0, 0.05, 0.55, 0, 1.0, 0, 0, 0.15); for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(0.06, 1.0, 0.06, i * 0.44, 0.5, j * 0.22);
    b.box(0.9, 0.04, 0.45, 0, 0.3, 0);
    b.mat(L.flat, [0.55, 0.5, 0.4], 0.9); b.box(0.42, 0.04, 0.3, -0.1, 1.045, 0, 0.1, 0.15);
    b.mat(L.cloth, [0.3, 0.08, 0.06], 0.8); b.box(0.46, 0.02, 0.33, -0.1, 1.03, 0, 0.1, 0.15);
    b.pop();

    // --- company store: a timber booth with a barred hatch, facing +x
    b.push(-5.3, 0, 1.2, H);
    b.mat(L.wood, [0.5, 0.52, 0.45], 0.85);
    for (let i = 0; i < 16; i++) {
      const x = -1.5 + i * 0.2 + 0.1, hatch = Math.abs(x) < 0.75;
      const hh = 2.7 + (r() - 0.5) * 0.03;
      if (hatch) { b.box(0.19, 1.0, 0.05, x, 0.5, 0.6); b.box(0.19, hh - 2.05, 0.05, x, 2.05 + (hh - 2.05) / 2, 0.6); }
      else b.box(0.19, hh, 0.05, x, hh / 2, 0.6);
    }
    for (const s of [-1, 1]) b.box(0.06, 2.7, 1.8, s * 1.6, 1.35, -0.3);
    b.mat(L.wood, WOOD_D, 0.9); b.box(3.5, 0.1, 2.2, 0, 2.75, -0.2, 0, 0.08); b.box(3.3, 0.14, 0.1, 0, 2.62, 0.63);
    for (const s of [-1, 1]) { b.box(0.12, 2.75, 0.12, s * 1.6, 1.37, 0.62); b.box(0.08, 1.1, 0.1, s * 0.82, 1.52, 0.62); }
    b.mat(L.wood, [0.8, 0.7, 0.6], 0.6); b.box(1.9, 0.06, 0.5, 0, 1.02, 0.72);
    b.mat(L.wood, WOOD_D); for (const s of [-1, 1]) b.strut([s * 0.7, 0.6, 0.62], [s * 0.7, 1.0, 0.92], 0.05);
    b.mat(L.iron, IRON, 0.5, 0.6); for (let i = -5; i <= 5; i++) b.box(0.018, 0.55, 0.018, i * 0.14, 1.78, 0.6); b.box(1.64, 0.03, 0.03, 0, 1.5, 0.6);
    // shelves of goods in the gloom behind
    b.mat(L.wood, WOOD_D); b.box(3.1, 2.7, 0.05, 0, 1.35, -1.1);
    for (let k = 0; k < 3; k++) {
      b.mat(L.wood, WOOD); b.box(3.0, 0.04, 0.4, 0, 0.9 + k * 0.5, -0.9);
      for (let i = 0; i < 9; i++) {
        const x = -1.3 + i * 0.32 + r() * 0.05, y = 0.92 + k * 0.5, t = r();
        if (t < 0.3) { b.mat(L.iron, [0.9, 0.7, 0.4], 0.4, 0.7); b.cyl(0.06, 0.2, x, y + 0.1, -0.9, { n: 8 }); }
        else if (t < 0.55) { b.mat(L.cloth, [0.5, 0.2 + r() * 0.2, 0.15], 1); b.box(0.24, 0.1 + r() * 0.1, 0.25, x, y + 0.08, -0.9); }
        else if (t < 0.8) { b.mat(L.flat, [0.5, 0.42, 0.08], 0.5); b.ball(0.12, x, y + 0.02, -0.88, { sy: 0.9 }); }
        else { b.mat(L.wood, WOOD); b.box(0.2, 0.25, 0.2, x, y + 0.125, -0.9); }
      }
    }
    b.mat(L.flat, [1, 0.7, 0.4], 0.5, 0, 8); b.ball(0.05, 0.3, 2.3, -0.2);
    b.mat(L.flat, [0.02, 0.02, 0.02]); b.cyl(0.006, 0.4, 0.3, 2.52, -0.2, { n: 3, open: true });
    // wares hung outside
    b.push(1.2, 1.0, 0.68, H, 0, 0.1); Pr.pickaxe(b, { tier: 2 }); b.pop();
    b.push(-1.2, 1.1, 0.68, H, 0, -0.12); Pr.pickaxe(b, { tier: 1 }); b.pop();
    b.pop();
    this.storeLight = makeLight(-5.4, 2.2, 1.4, 0xffa860, 3, 4, { noVol: true });
    this.e.rig.add(this.storeLight);

    // --- grindstone
    b.push(S.stone.x, 0, S.stone.z, 1.9);
    b.mat(L.wood, WOOD, 0.9);
    for (const s of [-1, 1]) { b.box(1.0, 0.09, 0.08, 0, 0.62, s * 0.17); for (const e of [-1, 1]) b.strut([e * 0.5, 0, s * 0.24], [e * 0.36, 0.62, s * 0.17], 0.08); b.strut([-0.44, 0.25, s * 0.21], [0.44, 0.25, s * 0.21], 0.05); }
    b.box(0.7, 0.16, 0.26, 0, 0.42, 0);
    b.mat(L.iron, IRON, 0.5, 0.6); b.cyl(0.02, 0.56, 0, 0.78, 0, { rx: H, n: 6 });
    for (const s of [-1, 1]) b.box(0.08, 0.14, 0.06, 0, 0.72, s * 0.17);
    b.pop();
    const gb = new Builder();
    gb.mat(L.rock, [1.1, 0.95, 0.8], 0.95);
    gb.lathe([[0, -0.07], [0.36, -0.07], [0.38, -0.05], [0.38, 0.05], [0.36, 0.07], [0, 0.07]], 0, 0, 0, { n: 24, rx: H });
    gb.mat(L.iron, IRON, 0.5, 0.6); gb.box(0.03, 0.2, 0.03, 0, -0.09, 0.29); gb.cyl(0.018, 0.14, 0, -0.18, 0.36, { rx: H, n: 6 });
    this.grind = this.dyn(gb, S.stone.x, 0.78, S.stone.z, 1.9);

    // --- water butt
    Pr.barrel(b, S.water.x, 0.25, S.water.z, { open: true, r: 0.36, h: 0.95 });
    b.mat(L.wood, WOOD_D); b.box(0.8, 0.25, 0.12, S.water.x, 0.125, S.water.z - 0.2); b.box(0.8, 0.25, 0.12, S.water.x, 0.125, S.water.z + 0.2);
    b.mat(L.iron, [1, 0.8, 0.45], 0.4, 0.8); b.cyl(0.02, 0.14, S.water.x - 0.38, 0.55, S.water.z - 0.12, { rz: H, n: 6 });
    b.mat(L.iron, [0.9, 0.9, 0.95], 0.4, 0.6); b.lathe([[0, 0], [0.04, 0], [0.045, 0.09], [0.04, 0.09], [0.036, 0.01], [0, 0.01]], S.water.x - 0.1, 1.2, S.water.z + 0.33, { n: 8 });

    // --- notice board
    b.push(S.board.x, 0, S.board.z, this.boardYaw = Math.atan2(S.board.use[0] - S.board.x, S.board.use[1] - S.board.z));
    b.mat(L.wood, WOOD_D, 0.9); for (const s of [-1, 1]) b.beam(0.1, 2.3, 0.1, s * 0.75, 1.15, 0);
    b.mat(L.wood, [0.4, 0.45, 0.38], 0.9); b.box(1.6, 1.05, 0.05, 0, 1.5, 0);
    b.mat(L.wood, WOOD); b.box(1.9, 0.05, 0.4, 0, 2.3, 0.08, 0, 0.2);
    b.pop();

    // --- lived-in corners
    b.push(-3.3, 0, 6.75, PI + 0.5);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.46;
      b.mat(L.iron, [0.3, 0.36, 0.36], 0.6, 0.3); b.box(0.44, 1.85, 0.45, x, 0.95, 0);
      b.mat(L.iron, [0.36, 0.43, 0.42], 0.55, 0.3); b.box(0.38, 1.7, 0.02, x + (i === 2 ? -0.1 : 0), 0.95, i === 2 ? 0.36 : 0.235, i === 2 ? 0.9 : 0);
      if (i === 2) { b.mat(L.flat, [0.01, 0.01, 0.01]); b.box(0.36, 1.68, 0.01, x, 0.95, 0.228); continue; }
      b.mat(L.flat, [0.01, 0.01, 0.01]); for (let k = 0; k < 4; k++) b.box(0.22, 0.015, 0.01, x, 1.55 + k * 0.04, 0.247);
      b.mat(L.iron, [1, 1, 1], 0.4, 0.8); b.box(0.02, 0.1, 0.03, x + 0.13, 1.0, 0.26);
    }
    b.pop();
    // bench with a bait tin and a folded jacket
    b.push(3.4, 0, 6.2, PI - 0.6);
    b.mat(L.wood, WOOD, 0.85); b.box(1.8, 0.06, 0.38, 0, 0.45, 0);
    b.mat(L.wood, WOOD_D); for (const s of [-0.7, 0.7]) b.box(0.07, 0.45, 0.32, s, 0.22, 0); b.box(1.4, 0.06, 0.04, 0, 0.2, 0);
    b.mat(L.iron, [1.1, 1.1, 1.1], 0.35, 0.8); b.box(0.2, 0.07, 0.13, 0.4, 0.515, 0, 0.3);
    b.mat(L.cloth, [0.2, 0.22, 0.26], 1); b.ball(0.2, -0.4, 0.52, 0, { sx: 1.3, sy: 0.35, sz: 0.9, bump: (u, v, a) => 0.1 * Math.sin(a * 4 + v * 5) });
    // coat pegs
    b.mat(L.wood, WOOD_D); b.box(1.8, 0.12, 0.04, 0, 1.75, -0.3);
    [[-0.55, [0.32, 0.26, 0.18]], [0.05, [0.16, 0.18, 0.22]], [0.6, [0.36, 0.3, 0.12]]].forEach(([x, c], i) => {
      b.mat(L.cloth, c, 1);
      b.lathe([[0.2, 0.85], [0.23, 1.0], [0.21, 1.3], [0.2, 1.55], [0.12, 1.68], [0.03, 1.74]], x, 0, -0.2, { n: 12, sz: 0.45, bump: (u, v, a) => 0.12 * Math.sin(a * 5 + i) * (1 - v) });
      if (i !== 1) { b.mat(L.flat, [0.45, 0.36, 0.2], 0.5); b.lathe([[0.16, 0], [0.16, 0.01], [0.11, 0.02], [0.1, 0.08], [0.05, 0.12], [0, 0.125]], x, 1.86, -0.18, { rx: 1.2, n: 12 }); }
    });
    b.pop();
    Pr.crate(b, 2.75, 0, -2.35, 0.7, 0.5); Pr.crate(b, 2.75, 0.7, -2.35, 0.5, 0.9); Pr.crate(b, 3.45, 0, -2.2, 0.5, 0.2);
    Pr.barrel(b, 5.75, 0, 2.6, { drum: true }); Pr.barrel(b, 5.6, 0, 4.3, { r: 0.28 });
    for (let i = 0; i < 5; i++) Pr.sack(b, -4.6 + (i % 3) * 0.25, i > 2 ? 0.24 : 0, -1.3 - (i % 3) * 0.42 + (i > 2 ? -0.2 : 0) + 0.3, 1.2 + r() * 0.3);
  }
  dyn(builder, x, y, z, ry = 0) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const d = this.e.addDynamic(g, { r: 2 });
    const m = new THREE.Mesh(builder.geometry(), d.mat()); g.add(m);
    d.mesh = m;
    return d;
  }
}

Object.assign(World.prototype, {
  facesDress() {
    const r = this.r;
    for (const f of M.FACES) {
      const b = this.B(f.x + f.nx, f.z + f.nz);
      // local frame: +x = face right, +z = out of the face
      const yaw = Math.atan2(f.nx, f.nz);
      b.push(f.x, f.y, f.z, yaw);
      const low = f.district === 3, hw = M.FACE_W / 2 + 0.2, top = f.h + 0.12;
      // a last timber set frames the face
      b.mat(L.wood, WOOD, 0.9);
      for (const s of [-1, 1]) b.strut([s * (hw + 0.02), -0.1, 0.55], [s * (hw - 0.08), top, 0.5], 0.17, 0.17, { round: 7, segs: 3, jit: 0.01 });
      b.strut([-hw - 0.3, top, 0.5], [hw + 0.3, top, 0.5], 0.18, 0.18, { segs: 3 });
      // broken coal shouldered up either side and along the foot
      b.mat(L.coal, [1, 1, 1], 0.55);
      for (let i = 0; i < 46; i++) {
        const side = r() < 0.5 ? -1 : 1, kind = r();
        let x, y, z, s;
        if (kind < 0.45) { x = side * (hw - 0.1 + r() * 0.25); y = r() * top; z = r() * 0.25; s = 0.14 + r() * 0.2; }
        else if (kind < 0.7) { x = (r() - 0.5) * hw * 2; y = top + 0.05 + r() * 0.1; z = r() * 0.2; s = 0.12 + r() * 0.16; }
        else { x = (r() - 0.5) * hw * 2.1; y = 0.02; z = 0.1 + r() ** 2 * 1.6; s = 0.03 + r() ** 2 * 0.1; if (Math.abs(x) > 1.2) s *= 1.8; }
        b.rock(s, x, y, z, { n: 6, m: 4, seed: f.id * 50 + i, sy: 0.8, sz: kind < 0.7 ? 0.7 : 1, rx: r() * 3 });
      }
      if (!low) {
        const s = f.id % 2 ? -1 : 1;
        Pr.shovel(b, s * (hw - 0.25), 0.0, 1.25, 0.5, 0, s * -0.25 + 0.0);
        b.mat(L.iron, [0.8, 0.8, 0.85], 0.45, 0.6);
        b.lathe([[0, 0], [0.11, 0], [0.14, 0.26], [0.13, 0.26], [0.1, 0.02], [0, 0.02]], -s * (hw - 0.3), 0, 2.1, { n: 12 });
      }
      b.pop();
    }
  },

  crewWorks() {
    // 1: duckboards down the wet roads
    for (const road of M.ROADS) {
      if (road.surf !== M.SURF.mud && road.surf !== M.SURF.water) continue;
      const yaw = Math.atan2(road.ux, road.uz);
      for (let s = 0.3; s < road.len; s += 0.24) {
        const [x, y, z] = this.at(road, s / road.len);
        if (this.nearFace(x, z, 1.8)) continue;
        const b = this.B(x, z, 'w1'), t = 0.5 + this.r() * 0.2;
        b.mat(L.wood, [t, t * 0.95, t * 0.9], 0.6);
        b.box(1.15, 0.04, 0.19, x, y + 0.07, z, yaw + (this.r() - 0.5) * 0.05);
        if (Math.round(s / 0.24) % 4 === 0) for (const o of [-0.4, 0.4]) { const [px, py, pz] = this.at(road, (s + 0.4) / road.len, o); b.box(0.08, 0.1, 1.0, px, py + 0.01, pz, yaw); }
      }
    }
    // 3: an endless haulage rope up the Ladder, on rollers, with a drive drum
    const a = this.road('j2', 'l1'), c = this.road('l1', 'l2');
    const pts = [];
    for (const [road, t0, t1] of [[a, 0.25, 1], [c, 0, 1]]) for (let i = 0; i <= 8; i++) { if (road === c && !i) continue; const p = this.at(road, t0 + ((t1 - t0) * i) / 8, -0.55); p[1] += 0.75; pts.push(p); }
    for (let i = 0; i < pts.length - 1; i++) {
      const b = this.B(pts[i][0], pts[i][2], 'w3');
      b.mat(L.iron, [0.9, 0.85, 0.8], 0.5, 0.7);
      b.strut(pts[i], pts[i + 1], 0.03, 0.03, { round: 5, segs: 1, jit: 0, caps: false });
      if (i % 3 === 1) {
        const [x, y, z] = pts[i];
        b.mat(L.iron, IRON_D, 0.6, 0.5); b.box(0.07, 0.85, 0.07, x - 0.12, y - 0.42, z);
        b.mat(L.iron, [0.9, 0.6, 0.2], 0.5, 0.5); b.cyl(0.09, 0.06, x, y - 0.1, z, { rz: H, n: 10 });
      }
    }
    for (const p of [pts[0], pts[pts.length - 1]]) {
      const b = this.B(p[0], p[2], 'w3');
      b.mat(L.iron, [0.3, 0.4, 0.33], 0.6, 0.4); b.box(0.7, 0.5, 0.7, p[0] - 0.2, p[1] - 0.55, p[2]);
      b.mat(L.iron, [1.0, 0.65, 0.2], 0.5, 0.5); Pr.wheel(b, 0.32, p[0] - 0.2, p[1], p[2], { rx: 0, n: 14 });
    }
  },
  setWorks(n) {
    this.works = n;
    for (let i = 1; i <= 3; i++) for (const s of this.workMeshes[i]) s.hidden = n < i;
    for (const rec of this.lamps) if (rec.work) rec.l.on = n >= rec.work ? 1 : 0;
  },

  buildGates() {
    for (const g of M.GATES) {
      const yaw = Math.atan2(-g.ux, -g.uz); // local +z faces the approaching miner
      const b = this.B(g.x, g.z), w = g.w + 0.1, h = Math.min(g.h, 2.3);
      b.push(g.x, g.y, g.z, yaw);
      b.mat(L.wood, WOOD_D, 0.9);
      for (const s of [-1, 1]) b.beam(0.24, h + 0.6, 0.24, s * (w - 0.25), h / 2, 0);
      b.beam(0.24, w * 2 + 0.6, 0.26, 0, h, 0, 0, 0, H);
      b.pop();
      const d = new Builder(), dw = (w - 0.37) * 2, dh = h - 0.25;
      d.mat(L.wood, [0.55, 0.5, 0.45], 0.9);
      const n = Math.round(dw / 0.2);
      for (let i = 0; i < n; i++) d.box(dw / n - 0.015, dh - (i % 3) * 0.02, 0.05, (i + 0.5) * (dw / n), dh / 2 + 0.08, 0);
      d.mat(L.wood, WOOD_D, 0.9);
      for (const y of [0.4, dh - 0.25]) d.box(dw, 0.14, 0.05, dw / 2, y, 0.05);
      d.strut([0.1, 0.45, 0.05], [dw - 0.1, dh - 0.3, 0.05], 0.12, 0.04);
      d.mat(L.iron, IRON_D, 0.6, 0.5);
      for (const y of [0.4, dh - 0.25]) d.box(0.7, 0.06, 0.02, 0.35, y, 0.085);
      const hinge = this.dyn(d, g.x, g.y, g.z, yaw);
      hinge.mesh.position.x = -dw / 2;
      const pivot = new THREE.Group(); pivot.position.x = -dw / 2; hinge.mesh.position.x = 0;
      hinge.obj.add(pivot); pivot.add(hinge.mesh);
      this.gates.push({ g, pivot, open: 0, w: dw, h: dh, dyn: hinge });
    }
  },

  water() {
    // One sheet per flooded road, following the lie of the floor.
    const b = { pos: [], idx: [], a: [] };
    const add = (cx, cz, ux, uz, len, wid, deepEnd) => {
      const nu = Math.ceil(wid / 0.5), nv = Math.ceil(len / 0.5), base = b.pos.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const a = (i / nu - 0.5) * wid, c = (j / nv) * len;
        const x = cx + ux * c - uz * a, z = cz + uz * c + ux * a;
        b.pos.push(x, M.floorAt(x, z) - 0.04, z);
        const ends = Math.min(c - 0.6, len - c - (deepEnd ? -9 : 0.6));
        b.a.push(Math.max(0, Math.min(1, ends / 1.8)) * Math.max(0, Math.min(1, -M.sdf(x, z) / 0.5 + 0.3)));
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i; b.idx.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); }
    };
    for (const r of M.ROADS) if (r.surf === M.SURF.water) {
      add(r.A[0] - r.ux * 1.5, r.A[2] - r.uz * 1.5, r.ux, r.uz, r.len + 3.5, r.w * 2 + 1.6, M.FACES.some((f) => f.node === r.b));
      for (let i = 0; i < 6; i++) { const p = this.at(r, this.r(), (this.r() - 0.5) * 2); this.drips.push(p); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(b.a, 1)); g.setIndex(b.idx);
    g.computeBoundingBox(); g.computeBoundingSphere();
    const u = { ...this.e.shared, ...this.e.rig.uniforms(), uRipple: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -99, 0)) } };
    this.ripples = u.uRipple.value; this.ripI = 0;
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, defines: this.e.defines, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `in float aA; out vec3 vP; out float vA; void main(){ vP = position; vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: WATER,
    });
    const mesh = this.e.addStatic(g, m); mesh.renderOrder = 2;
  },
  ripple(x, z, k = 1) { this.ripples[this.ripI++ % 4].set(x, z, this.e.time, k); },
});

const WATER = common + lighting + /* glsl */ `
uniform vec4 uRipple[4];
in vec3 vP; in float vA; out vec4 o;
void main(){
  vec2 q = vP.xz;
  vec2 g = vec2(0);
  g += (texture(uNoise, q * 0.35 + uTime * vec2(0.013, 0.02)).rg - 0.5) * 0.10;
  g += (texture(uNoise, q * 0.9 - uTime * vec2(0.03, 0.017)).gr - 0.5) * 0.07;
  for (int i = 0; i < 4; i++) {
    float age = uTime - uRipple[i].z; if (age > 3.0 || age < 0.0) continue;
    vec2 d = q - uRipple[i].xy; float r = length(d) + 1e-3;
    float w = r - age * 0.9;
    g += d / r * sin(w * 28.0) * exp(-w * w * 18.0) * (1.0 - age / 3.0) * 0.35 * uRipple[i].w;
  }
  vec3 N = normalize(vec3(g.x, 1.0, g.y));
  vec3 V = normalize(uCam - vP);
  vec3 dif = uAmb, spe = vec3(0);
  lights(vP, N, V, 0.07, 0.03, dif, spe);
  float fres = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
  vec3 R = reflect(-V, N);
  float env = texture(uNoise, R.xz / (abs(R.y) + 0.3) * 0.15).r;
  vec3 c = vec3(0.014, 0.011, 0.008) * min(dif, vec3(3.0)) + spe * 1.2 + (uAmb * vec3(1.6, 1.3, 1.0) + min(dif, vec3(2.0)) * 0.05) * (0.15 + env * env * 2.4) * (0.06 + fres);
  c = fogIt(c, vP);
#ifdef DIRECT
  c *= 1.6; c = pow(clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0), vec3(0.4545));
#endif
  float edgeN = texture(uNoise, q * 0.2).r;
  o = vec4(clamp(c, 0.0, 64.0), clamp(0.6 + fres, 0.0, 0.95) * smoothstep(0.1, 0.7, vA + (edgeN - 0.5) * 0.5 * (1.0 - vA)));
}`;
