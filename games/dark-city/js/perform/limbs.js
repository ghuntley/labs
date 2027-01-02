// Placing limbs: arms that share a turn of the wrist with the forearm, and feet that stay put while the hips move.
// Mixed into Figure. Everything is in body space.
import * as THREE from '../vendor/three.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const m4 = new THREE.Matrix4(), bx = V(), by = V(), bz = V();
const I = { qp: Q(), qu: Q(), qf: Q(), qh: Q(), qg: Q(), r: Q(), r2: Q(), a: V(), e: V(), t: V(), g: V(), d: V(), n: V(), x: V(), y: V(), z: V(), E: V(), T: V(), o: V(), p: V() };

// Orientation of a hand whose fingers run along `fwd` and whose palm faces `palm`.
export function handFrame(sd, fwd, palm, out) {
  bx.copy(fwd).normalize().multiplyScalar(sd === 'L' ? 1 : -1);
  bz.crossVectors(bx, by.copy(palm).negate());
  if (bz.lengthSq() < 1e-6) bz.set(0, 0, 1).cross(bx);
  bz.normalize(); by.crossVectors(bz, bx);
  return out.setFromRotationMatrix(m4.makeBasis(bx, by, bz));
}

// The part of rotation q about unit axis `ax`.
function twistOf(q, ax, out) {
  const d = q.x * ax.x + q.y * ax.y + q.z * ax.z;
  out.set(ax.x * d, ax.y * d, ax.z * d, q.w);
  const l = Math.hypot(out.x, out.y, out.z, out.w);
  if (l < 1e-6) return out.identity();
  out.x /= l; out.y /= l; out.z /= l; out.w /= l; return out;
}

export class Limbs {
  grip(sd) { return (this._grip ||= {})[sd] ||= this.gripPoint('hand' + sd, V()); }
  armLen(sd = 'L') { const B = this.B; return this._armLen ||= this.bones[B['foreArm' + sd]].position.length() + this.bones[B['hand' + sd]].position.length(); }
  legLen() { const B = this.B; return this._legLen ||= this.bones[B.shinL].position.length() + this.bones[B.footL].position.length(); }
  // Position of a joint in body space.
  joint(name, out) { return this.chain(this.B[name], I.r2, out), out; }
  palmAt(sd, out, q = I.r2) { this.chain(this.B['hand' + sd], q, out); return out.add(I.o.copy(this.grip(sd)).applyQuaternion(q)); }

  // Brings a palm to `target`. `hq` is the wanted hand orientation (or null to keep it); `pole` the way the elbow bends.
  // The blend happens in joint space, so a half-made reach swings through an arc.
  armTo(sd, target, w = 1, hq = null, pole = null, share = 0.6) {
    if (w <= 0.001) return;
    const B = this.B, bn = this.bones, u = B['upperArm' + sd], f = B['foreArm' + sd], h = B['hand' + sd], sg = sd === 'L' ? 1 : -1;
    this.chain(this.kit.parent[u], I.qp, I.a);
    I.a.add(I.d.copy(bn[u].position).applyQuaternion(I.qp)); I.qu.copy(I.qp).multiply(bn[u].quaternion);
    I.e.copy(bn[f].position).applyQuaternion(I.qu).add(I.a); I.qf.copy(I.qu).multiply(bn[f].quaternion);
    I.t.copy(bn[h].position).applyQuaternion(I.qf).add(I.e); I.qh.copy(I.qf).multiply(bn[h].quaternion);
    if (hq) I.qg.copy(hq); else I.qg.copy(I.qh);
    I.g.copy(this.grip(sd)).applyQuaternion(I.qg).negate().add(target);
    const l1 = bn[f].position.length(), l2 = bn[h].position.length();
    I.d.subVectors(I.g, I.a); let L = I.d.length() || 1e-4; I.d.divideScalar(L);
    // soften the last stretch so the elbow never snaps straight
    const max = (l1 + l2) * 0.995, soft = max * 0.93;
    if (L > soft) L = soft + (max - soft) * (1 - Math.exp(-(L - soft) / (max - soft)));
    L = Math.max(L, Math.abs(l1 - l2) + 0.06);
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    if (pole) I.n.copy(pole);
    else { I.n.subVectors(I.e, I.a); I.n.addScaledVector(I.d, -I.n.dot(I.d)); I.n.x += sg * 0.04; I.n.y -= 0.06; I.n.z -= 0.03; }
    I.n.addScaledVector(I.d, -I.n.dot(I.d));
    if (I.n.lengthSq() < 1e-8) I.n.set(sg, 0, 0).addScaledVector(I.d, -sg * I.d.x);
    I.n.normalize();
    I.E.copy(I.a).addScaledVector(I.d, x).addScaledVector(I.n, y); I.T.copy(I.a).addScaledVector(I.d, L);
    // upper arm: along the bone, with the elbow's hinge kept true
    I.x.subVectors(I.E, I.a).normalize(); I.y.subVectors(I.T, I.E).normalize();
    I.z.crossVectors(I.x, I.y);
    if (I.z.lengthSq() < 1e-4) I.z.crossVectors(I.d, I.n).negate();
    I.z.normalize();
    // in the T-pose the elbow folds forward: the hinge axis is -Y on the left and +Y on the right
    bx.copy(I.x).multiplyScalar(sg); by.copy(I.z).multiplyScalar(-sg); bz.crossVectors(bx, by).normalize(); by.crossVectors(bz, bx);
    I.qu.setFromRotationMatrix(m4.makeBasis(bx, by, bz));
    bx.copy(I.y).multiplyScalar(sg); by.copy(I.z).multiplyScalar(-sg); bz.crossVectors(bx, by).normalize(); by.crossVectors(bz, bx);
    I.qf.setFromRotationMatrix(m4.makeBasis(bx, by, bz));
    if (hq) {
      // the forearm takes most of the twist
      I.r.copy(I.qf).invert().multiply(I.qg); twistOf(I.r, I.p.set(1, 0, 0), I.r2);
      I.qf.multiply(I.r.identity().slerp(I.r2, share));
    } else I.qg.copy(I.qf).multiply(bn[h].quaternion);
    I.r.copy(I.qp).invert().multiply(I.qu); if (w >= 1) bn[u].quaternion.copy(I.r); else bn[u].quaternion.slerp(I.r, w);
    I.r.copy(I.qu).invert().multiply(I.qf); if (w >= 1) bn[f].quaternion.copy(I.r); else bn[f].quaternion.slerp(I.r, w);
    I.r.copy(I.qf).invert().multiply(I.qg); if (w >= 1) bn[h].quaternion.copy(I.r); else bn[h].quaternion.slerp(I.r, w);
  }

  // Remembers where the feet are; `feetBack` returns them there.
  feetKeep() {
    const K = this._feet ||= [{ p: V(), q: Q(), k: V() }, { p: V(), q: Q(), k: V() }], B = this.B;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 'R' : 'L', F = K[i];
      this.chain(B['foot' + sd], F.q, F.p);
      this.chain(B['thigh' + sd], I.r, I.a); this.chain(B['shin' + sd], I.r, I.e);
      F.k.lerpVectors(I.a, F.p, 0.5).negate().add(I.e); F.k.z += 0.03;
    }
    return K;
  }
  feetBack(w = 1) {
    const K = this._feet, B = this.B;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 'R' : 'L', F = K[i];
      if (w < 1) { this.chain(B['foot' + sd], I.qg, I.g); I.g.lerp(F.p, w); I.qg.slerp(F.q, w); this.legTo(sd, I.g, I.qg, F.k); }
      else this.legTo(sd, F.p, F.q, F.k);
    }
  }
  // Spreads a bend over the spine.
  bend(pitch, yaw = 0, roll = 0) {
    const B = this.B;
    this.rot(B.spine, pitch * 0.3, yaw * 0.3, roll * 0.3); this.rot(B.chest, pitch * 0.35, yaw * 0.35, roll * 0.35); this.rot(B.upperChest, pitch * 0.35, yaw * 0.35, roll * 0.35);
  }
  // Lifts and draws forward a shoulder.
  shrug(sd, lift, fwd = 0) { const sg = sd === 'L' ? 1 : -1; this.rot(this.B['shoulder' + sd], 0, -sg * fwd, sg * lift); }
}
