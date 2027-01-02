// Helpers for placing limbs on the solved skeleton. Points are in the figure's model space unless named otherwise.
import * as THREE from '../vendor/three.module.min.js';
import { align } from '../beasts/rt/skel.js';
import { bodyOf } from './body.js';
import { shellOf, shellDist } from './shell.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m1 = new THREE.Matrix4();

export const figOf = (ctx, a) => { const f = a && ctx.V?.figs?.get(a)?.fig; return f?.rig && f.mesh && f.S && !f.disposed ? f : null; };

// Refresh and cache the transforms between a figure's model space and the world.
export function frameOf(fig) {
  const X = fig._xf ||= { m: new THREE.Matrix4(), inv: new THREE.Matrix4(), q: new THREE.Quaternion(), qi: new THREE.Quaternion(), k: 1 };
  fig.inner.updateWorldMatrix(true, false); X.m.copy(fig.inner.matrixWorld); X.inv.copy(X.m).invert();
  fig.inner.getWorldQuaternion(X.q); X.qi.copy(X.q).invert(); X.k = fig.root.scale.x || 1;
  return X;
}
export const toW = (X, p, out) => out.copy(p).applyMatrix4(X.m);
export const toL = (X, p, out) => out.copy(p).applyMatrix4(X.inv);
export const dirW = (X, d, out) => out.copy(d).applyQuaternion(X.q);
export const dirL = (X, d, out) => out.copy(d).applyQuaternion(X.qi);

// Measurements of a body in model units, taken once.
export function shapeOf(fig) {
  if (fig._shape && fig._shape.model === fig.model) return fig._shape;
  const R = fig.rig, I = fig.info, B = bodyOf(fig), S = fig.S, H = I.height;
  const sh = fig._shape = { model: fig.model, H, B, biped: R.kind === 'biped' };
  const ms = fig.model.sockets?.mouth;
  sh.mouthB = ms ? ms.bone : S.i('head'); sh.mouth = ms ? V(...ms.p) : V(...(I.faceC || [0, H * 0.85, H * 0.08]));
  const mid = p => V().addVectors(p.rest.a, p.rest.b).multiplyScalar(0.5);
  let front = -1e9, back = 1e9, half = 0, lo = 1e9, hi = -1e9;
  sh.torso = [];
  for (const n of ['hips', 'spine', 'chest']) {
    const p = B?.part(n); if (!p) continue; const c = mid(p); sh.torso.push(p);
    if (sh.biped) { front = Math.max(front, c.z + p.rz); back = Math.min(back, c.z - p.rz); half = Math.max(half, p.rx); lo = Math.min(lo, p.rest.a.y - p.cap); hi = Math.max(hi, p.rest.b.y + p.cap); }
    else half = Math.max(half, p.rx);
  }
  if (front < -1e8) { front = I.depth || H * 0.08; back = -(I.backD || H * 0.07); half = I.girth || H * 0.1; lo = H * 0.45; hi = H * 0.8; }
  sh.front = front; sh.back = -back; sh.half = half; sh.lo = lo; sh.hi = hi;
  const hp = B?.part('head');
  sh.headC = hp ? mid(hp) : V(...(I.faceC || [0, H * 0.9, 0])); sh.headR = hp ? Math.max(hp.rx, hp.rz * 0.9) : (I.headR || H * 0.08);
  sh.headW = hp ? hp.rx : sh.headR;
  if (sh.biped) {
    sh.A = R.side.L.arm.len || R.A; sh.L = R.L; sh.shY = R.sh.y; sh.shX = R.sh.x; sh.hipY = R.hipRest.y;
    sh.hand = I.handLen || R.A * 0.33; sh.palm = sh.hand * 0.42;
    const hd = B?.part('handL'); sh.thick = Math.min(hd ? Math.min(hd.rx, hd.rz) : 1, sh.hand * 0.16);
    sh.armR = B?.radius.foreArmL || sh.hand * 0.28; sh.legR = B?.radius.thighL || R.L * 0.1;
    const ch = B?.part('chest'); sh.chestFront = ch ? mid(ch).z + ch.rz : front; sh.chestHalf = ch ? ch.rx : half;
    sh.torsoLen = Math.max(0.05, R.sh.y - R.hipRest.y);
  }
  return sh;
}

export const mouthAt = (fig, out) => { const s = shapeOf(fig); return fig.S.point(s.mouthB, s.mouth, out); };

// Re-run the solver after editing the pose.
export function resolve(fig, P) { fig.S.reset(); fig.rig.solve(P, fig.solveO || {}); }

// Put the wrist of side s at `p`, keeping the current bend direction unless `pole` is given.
export function reachTo(fig, s, p, pole, w = 1, soft = 0.01) {
  const d = fig.rig.side[s], S = fig.S; if (!d.arm.ok || w <= 0) return 0;
  S.fk(d.arm.a);
  if (pole) t2.copy(pole); else { t3.addVectors(S.wp[d.arm.a], S.wp[d.arm.c]).multiplyScalar(0.5); t2.subVectors(S.wp[d.arm.b], t3); if (t2.lengthSq() < 1e-8) t2.set(d.k * 0.5, -1, -0.3); }
  t1.copy(S.wp[d.arm.c]).lerp(p, w);
  q1.copy(S.q[d.arm.a]); q2.copy(S.q[d.arm.b]);
  const r = d.arm.solve(t1, t2, soft);
  if (pole && w < 1) { S.q[d.arm.a].copy(q1.slerp(S.q[d.arm.a], Math.min(1, w * 1.5))); S.q[d.arm.b].copy(q2.slerp(S.q[d.arm.b], Math.min(1, w * 1.5))); S.fk(d.arm.a); S.fk(d.arm.b); S.fk(d.arm.c); }
  return r;
}
export function stepTo(fig, s, p, pole, w = 1) {
  const d = fig.rig.side[s], S = fig.S; if (!d.leg.ok || w <= 0) return 0;
  q1.copy(S.wq[d.foot]);
  if (pole) t2.copy(pole); else { t3.addVectors(S.wp[d.leg.a], S.wp[d.leg.c]).multiplyScalar(0.5); t2.subVectors(S.wp[d.leg.b], t3); if (t2.lengthSq() < 1e-8) t2.set(0, 0, 1); }
  t1.copy(S.wp[d.leg.c]).lerp(p, w);
  const r = d.leg.solve(t1, t2, 0.01); S.setW(d.foot, q1); return r;
}

// Turn the hand so the fingers point along `dir` and the palm faces `palm`.
const hq = new THREE.Quaternion(), hq2 = new THREE.Quaternion(), hd = V(), hn = V(), ha = V(), hb = V();
export function orient(fig, s, dir, palm, w = 1) {
  const d = fig.rig.side[s], S = fig.S; if (!d.arm.ok || w <= 0) return;
  hd.copy(dir).normalize(); hn.copy(palm).negate(); hn.addScaledVector(hd, -hn.dot(hd)); if (hn.lengthSq() < 1e-8) return; hn.normalize();
  // limit the bend at the wrist
  ha.subVectors(S.wp[d.arm.c], S.wp[d.arm.b]).normalize();
  const c = ha.dot(hd); if (c < 0.1) { hd.lerp(ha, Math.min(1, (0.1 - c) * 1.2)).normalize(); hn.addScaledVector(hd, -hn.dot(hd)).normalize(); }
  align(hq, d.dir, d.back, hd, hn);
  // share the twist with the forearm
  hb.copy(d.back).applyQuaternion(S.wq[d.arm.b]); hb.addScaledVector(ha, -hb.dot(ha));
  t4.copy(hn).addScaledVector(ha, -hn.dot(ha));
  if (hb.lengthSq() > 1e-6 && t4.lengthSq() > 1e-6) {
    hb.normalize(); t4.normalize(); const ang = Math.atan2(t3.crossVectors(hb, t4).dot(ha), hb.dot(t4));
    hq2.setFromAxisAngle(ha, ang * 0.5 * w).multiply(S.wq[d.arm.b]); S.setW(d.arm.b, hq2);
  }
  S.fk(d.hand);
  if (w < 1) hq.slerpQuaternions(hq2.copy(S.wq[d.hand]), hq, w);
  S.setW(d.hand, hq);
}
export function curl(fig, s, cu, w = 1) {
  const d = fig.rig.side[s], S = fig.S;
  const set = (i, ax, a) => { if (i >= 0) S.q[i].slerp(q1.setFromAxisAngle(ax, a), w); };
  set(d.fing, d.curl, cu * 1.35); set(d.fing2, d.curl, cu * 1.5); set(d.index, d.curl, cu * 1.4); set(d.thumb, d.thumbAx, cu * 0.7);
}
// Lay the palm on a surface point: `n` is the surface normal, `dir` the way the fingers run.
const gp = V(), gd = V(), gn = V(), gc = V(), gw = V(), gq = new THREE.Quaternion();
export function touch(fig, s, p, n, dir, pole, w = 1, cu = 0.3) {
  const sh = shapeOf(fig), S = fig.S, d = fig.rig.side[s]; if (!d.arm.ok || w <= 0) return 0;
  gn.copy(n).normalize(); gd.copy(dir).addScaledVector(gn, -dir.dot(gn)); if (gd.lengthSq() < 1e-8) gd.set(0, 1, 0).addScaledVector(gn, -gn.y); gd.normalize();
  gc.copy(p).addScaledVector(gn, sh.thick * 0.9); gp.copy(gc).addScaledVector(gd, -sh.palm);
  gw.copy(S.wp[d.arm.c]);
  const r = reachTo(fig, s, gp, pole, w);
  orient(fig, s, gd, t4.copy(gn).negate(), w); curl(fig, s, cu, w);
  // the wrist may not bend all the way: settle the palm itself
  gq.copy(S.wq[d.hand]); palmAt(fig, s, gp).sub(S.wp[d.hand]); gp.subVectors(gc, gp).lerp(gw, 1 - w);
  reachTo(fig, s, gp, pole, 1, 0.005); S.setW(d.hand, gq);
  return r;
}
// Swing the elbow out until the forearm clears a surface. `dist(p, nrm)` gives signed distance.
const e0 = V(), e1 = V(), e2 = V(), e3 = V(), en = V(), eq = new THREE.Quaternion();
export function clearArm(fig, s, dist, w = 1) {
  const d = fig.rig.side[s], S = fig.S, sh = shapeOf(fig); if (!d.arm.ok || w <= 0) return;
  eq.copy(S.wq[d.hand]); e0.copy(S.wp[d.arm.c]);
  for (let i = 0; i < 3; i++) {
    const el = S.wp[d.arm.b]; let gap = dist(e1.lerpVectors(el, e0, 0.5), en) - sh.armR;
    if (gap > 0) { gap = dist(el, en) - sh.armR; if (gap > 0) break; }
    e2.addVectors(S.wp[d.arm.a], e0).multiplyScalar(0.5); e3.subVectors(el, e2).addScaledVector(en, Math.max(-gap, sh.A * 0.15) * 2 * w);
    reachTo(fig, s, e0, e3, 1, 0.005); S.setW(d.hand, eq);
  }
}
// Where the palm of a solved hand is.
export const palmAt = (fig, s, out) => { const d = fig.rig.side[s], sh = shapeOf(fig); return out.copy(d.dir).applyQuaternion(fig.S.wq[d.hand]).multiplyScalar(sh.palm).add(fig.S.wp[d.hand]); };

// ---- surfaces of another body, seen from this one
const TORSO = /^(hips|spine|chest|neck|neck2)$/;
export const isTorso = p => TORSO.test(p.name);
// A view of `other`'s body in `fig`'s model space.
export function viewOf(fig, other) {
  const B = bodyOf(other); if (!B) return null;
  const A = frameOf(fig), O = frameOf(other);
  const v = { B, fig: other, to: new THREE.Matrix4().multiplyMatrices(A.inv, O.m), k: O.k / A.k };
  v.from = new THREE.Matrix4().copy(v.to).invert(); v.q = new THREE.Quaternion().setFromRotationMatrix(m1.extractRotation(v.to)); v.qi = v.q.clone().invert();
  B.update();
  const shell = shellOf(other);
  v.pt = (p, out) => out.copy(p).applyMatrix4(v.to);          // other -> this
  v.back = (p, out) => out.copy(p).applyMatrix4(v.from);      // this -> other
  v.bone = (n, out) => { const i = typeof n === 'number' ? n : other.S.i(n); return i < 0 ? null : v.pt(other.S.wp[i], out); };
  v.centre = (n, out, u = 0.5) => { const p = B.part(n); return p ? v.pt(out.lerpVectors(p.a, p.b, u), out) : null; };
  v.dist = (p, filter = isTorso, nrm) => {
    v.back(p, vv); let best = Infinity, bp = null;
    if (shell && filter === isTorso) { const d = shellDist(other, shell, vv, nrm); if (d !== null) { if (nrm) nrm.applyQuaternion(v.q); v.last = B.parts.find(q => q.i === shellDist.bone) || B.parts[0]; return d * v.k; } }
    for (const q of B.parts) if (filter(q)) { const d = B.dist(q, vv); if (d < best) { best = d; bp = q; } }
    if (nrm && bp) { B.dist(bp, vv, nrm); nrm.applyQuaternion(v.q); }
    v.last = bp; return best * v.k;
  };
  // The surface point met going from `from` toward `to` (a point inside), or the nearest surface to `from`.
  v.surface = (from, to, out, nrm, filter = isTorso) => {
    vd.subVectors(to, from); const len = vd.length() || 1e-6; vd.divideScalar(len);
    let t = 0, d = 0; out.copy(from);
    for (let i = 0; i < 24; i++) { d = v.dist(out, filter); if (d < 0.002 || t >= len) break; t = Math.min(len, t + Math.max(d * 0.9, 0.004)); out.copy(from).addScaledVector(vd, t); }
    d = v.dist(out, filter, nrm);
    if (d > 0.01 || d < -0.01) out.addScaledVector(nrm, -d);
    return out;
  };
  return v;
}
const vv = V(), vd = V();

// Move the whole solved body.
export function shiftBody(fig, x, y, z) { const S = fig.S; for (let i = 0; i < S.n; i++) if (S.par[i] < 0) { S.p[i].x += x; S.p[i].y += y; S.p[i].z += z; } S.fkAll(); }
