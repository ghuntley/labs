import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { CH, CUP, digitFK, fkBuf, segPoint, newPose } from './rig.js';

const D2R = Math.PI / 180;
// Joint limits in radians: [spread, twist, c0, c1, c2]
export const LIMITS = [
  [[-35, 45], [-50, 50], [-30, 55], [-10, 65], [-15, 80]],
  [[-22, 22], [-12, 12], [-25, 95], [0, 110], [-5, 85]],
  [[-18, 18], [-10, 10], [-25, 95], [0, 110], [-5, 85]],
  [[-18, 22], [-10, 10], [-25, 95], [0, 110], [-5, 85]],
  [[-20, 28], [-12, 12], [-25, 95], [0, 110], [-5, 85]],
].map(d => d.map(([a, b]) => [a * D2R, b * D2R]));

const fk = fkBuf();
const _p = new THREE.Vector3(), _n = new THREE.Vector3();

/** Collision samples along a digit: [segment, x, y, z, radius] in segment space. */
function samples(def, di) {
  def._samples ??= def.digits.map((dig, i) => {
    const out = [];
    dig.segs.forEach((s, j) => {
      if (i === 0 && j === 0) return;
      const r = Math.min(s.rx, s.ry) * 0.92;
      const ts = j === 0 ? [0.55, 0.9] : j === 1 ? [0.3, 0.75] : [0.25, 0.6, 0.8];
      for (const t of ts) out.push([j, s.cx, s.cy, -s.len * t, j === 2 && t > 0.7 ? r * 0.8 : r]);
    });
    return out;
  });
  return def._samples[di];
}

/** Pad contact point of a digit (segment-local) — where the fingertip presses. */
export function padLocal(def, di, along = 0.62) {
  const s = def.digits[di].segs[2];
  return [s.cx, s.cy - s.ry * 0.85, -s.len * along];
}

/**
 * A field in hand space. `sdf(x,y,z)` is in object space; `handM` maps hand -> object.
 */
export function fieldFor(sdf, handM) {
  const e = handM.elements.slice();
  return (x, y, z) => sdf(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
}

function clearance(def, di, p, field, from = 0) {
  digitFK(def, di, p, fk.pos, fk.quat);
  let best = 1, hit = -1;
  const per = [1, 1, 1];
  for (const [j, x, y, z, r] of samples(def, di)) {
    if (j < from) continue;
    segPoint(_p, fk, j, x, y, z);
    const c = field(_p.x, _p.y, _p.z) - r;
    if (c < per[j]) per[j] = c;
    if (c < best) { best = c; hit = j; }
  }
  return { best, hit, per };
}
export function digitClearance(def, di, p, field) { return clearance(def, di, p, field).best; }

/**
 * Close a finger from its current curl until it wraps the surface.
 * Joints proximal to a contact stop; distal joints keep closing.
 */
export function conform(def, di, p, field, { max = [85, 100, 70], rate = [1, 1.15, 0.8], squeeze = 0.0012, step = 2 } = {}) {
  const o = di * CH + 2, lim = max.map(v => v * D2R), st = step * D2R;
  let from = 0;
  // back off if already penetrating
  for (let i = 0; i < 40 && clearance(def, di, p, field).best < -squeeze; i++) {
    if (p[o] <= LIMITS[di][2][0]) break;
    p[o] -= st;
  }
  for (let it = 0; it < 200 && from < 3; it++) {
    const prev = [p[o], p[o + 1], p[o + 2]];
    let moved = false;
    for (let j = from; j < 3; j++) {
      const nv = Math.min(lim[j], p[o + j] + st * rate[j]);
      if (nv > p[o + j]) { p[o + j] = nv; moved = true; }
    }
    if (!moved) break;
    const c = clearance(def, di, p, field, from);
    if (c.best < -squeeze) {
      for (let j = 0; j < 3; j++) p[o + j] = prev[j];
      // the most distal... lock up to the first touching joint
      let lock = from;
      for (let j = from; j < 3; j++) if (c.per[j] < 0.0015) { lock = j; break; }
      from = lock + 1;
    }
  }
  return p;
}

/**
 * Numeric IK: bring the fingertip pad to `target` (hand space).
 * opts.normal: desired direction the pad faces (hand space).
 * opts.field: optional collision field to avoid with the proximal segments.
 */
export function reach(def, di, p, target, { normal = null, nw = 0.012, field = null, rest = null, rw = 0.0015, iters = 30, along = 0.62, free = null, couple = di > 0 ? 0.012 : 0.0005 } = {}) {
  const o = di * CH, L = LIMITS[di];
  const loc = padLocal(def, di, along);
  const ref = rest ? Array.from(rest.slice(o, o + CH)) : Array.from(p.slice(o, o + CH));
  const dofs = free ?? (di === 0 ? [0, 1, 2, 3, 4] : [0, 2, 3, 4]);
  const smp = samples(def, di);
  const cost = () => {
    digitFK(def, di, p, fk.pos, fk.quat);
    segPoint(_p, fk, 2, loc[0], loc[1], loc[2]);
    let c = _p.distanceToSquared(target);
    if (normal) { _n.set(0, -1, -0.25).normalize().applyQuaternion(fk.quat[2]); c += (1 - _n.dot(normal)) * nw * nw * 4; }
    for (let k = 0; k < CH; k++) { const d = p[o + k] - ref[k]; c += d * d * rw * rw; }
    if (couple) { const d = p[o + 4] - p[o + 3] * (di ? 0.66 : 0.8); c += d * d * couple * couple; }
    if (field) for (const [j, x, y, z, r] of smp) {
      if (j === 2) continue;
      segPoint(_p, fk, j, x, y, z);
      const pen = r - field(_p.x, _p.y, _p.z);
      if (pen > 0) c += pen * pen * 4;
    }
    return c;
  };
  let best = cost(), step = 0.12;
  for (let it = 0; it < iters * 4 && step > 0.002; it++) {
    let improved = false;
    for (const k of dofs) {
      const v0 = p[o + k];
      for (const s of [1, -1]) {
        p[o + k] = Math.min(L[k][1], Math.max(L[k][0], v0 + s * step));
        const c = cost();
        if (c < best - 1e-12) { best = c; improved = true; break; }
        p[o + k] = v0;
      }
    }
    // coupled moves help escape plateaus
    if (!improved) {
      for (const [a, b, sa] of [[2, 3, 1], [2, 3, -1], [0, 2, 1], [0, 2, -1]]) {
        if (!dofs.includes(a) || !dofs.includes(b)) continue;
        const va = p[o + a], vb = p[o + b];
        for (const s of [1, -1]) {
          p[o + a] = Math.min(L[a][1], Math.max(L[a][0], va + s * step));
          p[o + b] = Math.min(L[b][1], Math.max(L[b][0], vb + s * sa * step));
          const c = cost();
          if (c < best - 1e-12) { best = c; improved = true; break; }
          p[o + a] = va; p[o + b] = vb;
        }
      }
    }
    if (!improved) step *= 0.5;
  }
  digitFK(def, di, p, fk.pos, fk.quat);
  return segPoint(_p, fk, 2, loc[0], loc[1], loc[2]).distanceTo(target);
}

/** Multi-start reach for authoring-time solves. */
export function reachBest(def, di, p, target, opts = {}) {
  const o = di * CH, rest = opts.rest ?? p.slice();
  opts = di === 0 ? { rw: 0.004, couple: 0.004, nw: 0.008, ...opts } : { rw: 0.003, nw: 0.006, ...opts };
  const starts = [Array.from(p.slice(o, o + CH))];
  if (di === 0) for (const a of [-20, 10, 30]) for (const b of [-30, 0, 30]) for (const c of [-10, 20, 40]) starts.push([a * D2R, b * D2R, c * D2R, 15 * D2R, 15 * D2R]);
  else for (const c of [10, 40, 70]) starts.push([p[o], 0, c * D2R, 50 * D2R, 30 * D2R]);
  let bestErr = 1e9, bestV = null;
  for (const s of starts) {
    for (let k = 0; k < CH; k++) p[o + k] = s[k];
    let err = reach(def, di, p, target, { ...opts, rest, iters: 40 });
    for (let k = 0; k < CH; k++) err += Math.abs(p[o + k] - rest[o + k]) * (di ? 0.0004 : 0.0015);
    if (opts.score) err += opts.score(p);
    if (err < bestErr) { bestErr = err; bestV = Array.from(p.slice(o, o + CH)); }
  }
  for (let k = 0; k < CH; k++) p[o + k] = bestV[k];
  return reach(def, di, p, target, { ...opts, rest, iters: 10 });
}

export function padPoint(def, di, p, out = new THREE.Vector3(), along = 0.62) {
  const loc = padLocal(def, di, along);
  digitFK(def, di, p, fk.pos, fk.quat);
  return segPoint(out, fk, 2, loc[0], loc[1], loc[2]);
}

/** Hand transform from a wrist position, finger direction and back-of-hand direction. */
export function handFrame(pos, fwd, up) {
  const z = new THREE.Vector3(...fwd).normalize().negate();
  const x = new THREE.Vector3().crossVectors(new THREE.Vector3(...up), z).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return { pos: new THREE.Vector3(...pos), quat: q };
}
/** Place the hand so that hand-space point `anchor` lands on `at`. */
export function anchored(anchor, at, fwd, up) {
  const f = handFrame([0, 0, 0], fwd, up);
  f.pos.set(...anchor).applyQuaternion(f.quat).negate().add(new THREE.Vector3(...at));
  return f;
}
export const frameMatrix = f => new THREE.Matrix4().compose(f.pos, f.quat, new THREE.Vector3(1, 1, 1));

/** Helper bundling a hand placement on an object with its collision field. */
export class Grasp {
  constructor(def, sdf, frame, start) {
    this.def = def; this.frame = frame; this.sdf = sdf;
    this.m = frameMatrix(frame); this.inv = this.m.clone().invert();
    this.field = fieldFor(sdf, this.m);
    this.pose = start ? start.slice() : newPose();
    this.qi = frame.quat.clone().invert();
  }
  toHand(v) { return new THREE.Vector3(...(v.isVector3 ? v.toArray() : v)).applyMatrix4(this.inv); }
  dirToHand(v) { return new THREE.Vector3(...v).applyQuaternion(this.qi).normalize(); }
  wrap(di, opts) { conform(this.def, di, this.pose, this.field, opts); return this; }
  touch(di, at, normal, opts = {}) {
    const err = reachBest(this.def, di, this.pose, this.toHand(at), { normal: normal && this.dirToHand(normal), field: this.field, ...opts });
    (this.err ??= {})[di] = err;
    return this;
  }
  follow(di, at, normal, opts = {}) {
    return reach(this.def, di, this.pose, this.toHand(at), { normal: normal && this.dirToHand(normal), ...opts });
  }
}
export { CUP };

/** Frame from [x,y,z,yaw,pitch,roll]; zero rotation = fingers toward -z, back of hand up. */
export function eulerFrame(q, anchor = [0, -0.01, -0.06]) {
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(q[4], q[3], q[5], 'YXZ'));
  const pos = new THREE.Vector3(...anchor).applyQuaternion(quat).negate().add(new THREE.Vector3(q[0], q[1], q[2]));
  return { pos, quat };
}
