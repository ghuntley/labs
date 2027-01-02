// Bodies that meet other bodies: embraces, grapples, someone carried. Hands come to rest on the other's real surface.
// Mixed into Figure.
import * as THREE from '../vendor/three.js';
import { clamp, smooth, damp } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { handFrame } from './limbs.js';

const V = () => new THREE.Vector3();
const a3 = V(), b3 = V(), c3 = V(), p3 = V(), f3 = V(), n3 = V(), e3 = V(), w3 = V(), qh = new THREE.Quaternion();
const PAIRS = { embrace: 1.0, kiss: 0.9, grapple: 1.3, hug: 1.1, carryBody: 0.8, carried: 0.8 };

const proxyOf = o => { try { const P = o.proxy; if (P?.closest) { P.space = 'world'; return P; } } catch { /* an older cast */ } return null; };

// The point on another body nearest `p` (world), lifted `lift` off it. Fills `n` with the outward normal.
export function onSkin(o, p, only, lift, out, n) {
  const P = proxyOf(o); if (!P) return null;
  const h = P.closest(p, only); if (!h) return null;
  if (n) n.copy(h.normal);
  return out.copy(h.point).addScaledVector(h.normal, lift);
}

function nearest(f, max, ok) {
  let best = max, who = null; const me = f.root.position;
  for (const o of f.cast.live) {
    if (o === f || o.dead || o.root.parent !== f.root.parent || !o.root.visible || o.asset.shared) continue;
    const d = Math.hypot(o.root.position.x - me.x, o.root.position.z - me.z);
    if (d < best && Math.abs(o.root.position.y - me.y) < 1 && ok(o)) { best = d; who = o; }
  }
  return who;
}

export class Pair {
  // Before the limbs: a carried body lies across its carrier's arms.
  pairBody(dt, s, fresh) {
    const name = this.curName === 'carryBody' || this.gaitNow === 'carry' && !this.cur && this.moveW > 0.3 ? 'carryBody' : this.acting?.name === 'hug' ? 'hug' : this.curName;
    const max = PAIRS[name];
    if (!max || !T.autoFit || !this.cast.live || this.asset.shared || !this.directed) { if (this.pairK) { this.pairK = 0; this.mate = null; } return; }
    let o = null;
    if (name === 'carried') o = nearest(this, max, q => q.state?.pose === 'carryBody');
    else if (name === 'carryBody') o = nearest(this, max, q => q.state?.pose === 'carried');
    else o = nearest(this, max, q => (name === 'hug' || name === 'grapple' || q.state?.pose === name) && this.root.worldToLocal(q.root.getWorldPosition(a3)).z > 0.05);
    if (o) { this.mate = o; this.mateFor = name; }
    this.pairK = fresh ? (o ? 1 : 0) : damp(this.pairK || 0, o ? 1 : 0, 8, dt);
    if (!this.mate || this.mate.dead || this.pairK < 0.01) { this.mate = null; this.pairK = 0; return; }
    if (name === 'carried') {
      // rest the hips before the carrier's chest; the carrier's hands then come up under them
      const c = this.mate; c.bone('upperChest', a3); c.root.worldToLocal(a3); a3.y -= 0.2 * (c.height / 1.8); a3.z += 0.36 * (c.height / 1.8); c.root.localToWorld(a3);
      this.root.worldToLocal(a3).divideScalar(this.scale);
      const h = this.bones[0].position; b3.subVectors(a3, h).clampLength(0, 0.3 / this.scale);
      h.addScaledVector(b3, smooth(this.pairK));
    }
  }

  // After the limbs: hands on the other body.
  pairHands(dt, s) {
    const o = this.mate; if (!o || !(this.pairK > 0.01) || this.mateFor === 'carried') return;
    const name = this.mateFor, a = this.acting;
    const w = smooth(this.pairK) * (name === 'hug' ? (a ? smooth(a.w) : 0) : (name === 'carryBody' ? 1 : smooth(this.fade)) * (a && a.mask !== 'head' && !a.add ? 1 - a.w : 1));
    if (w < 0.01) return;
    const u = 1 / this.scale, k = o.height / 1.8, inv = (this._pinv ||= new THREE.Matrix4()).copy(this.root.matrixWorld).invert();
    const tall = this.height >= o.height;
    for (let i = 0; i < 2; i++) {
      const sd = i ? 'R' : 'L', sg = i ? -1 : 1, other = i ? 'L' : 'R';
      let only = 'torso';
      if (name === 'embrace' || name === 'hug') {
        // round the back: the taller over the shoulders, the other about the waist
        const y = (tall ? 0.08 : -0.16) + (i ? -0.1 : 0.04);
        this.onOther(o, 'upperChest', -sg * 0.07 * k, y * k, -0.16 * k, p3);
        f3.set(-sg, tall ? -0.1 : 0.3, 0.2); e3.set(sg, -0.5, 0.1);
      } else if (name === 'kiss') {
        this.onOther(o, 'spine', -sg * 0.17 * k, (tall ? -0.02 : 0.2) * k, 0, p3);
        f3.set(0, 0.2, 1); e3.set(sg * 0.8, -1, 0);
      } else if (name === 'grapple') {
        this.onOther(o, 'upperArm' + other, 0, -0.06 * k, 0.05, p3); only = ['upperArm' + other, 'chest'];
        p3.y += Math.sin(this.time * 5 + i * 2) * 0.03 * u;
        f3.set(-sg * 0.3, 0.6, 1); e3.set(sg, -0.8, 0);
      } else {
        // under the back and under the knees
        this.palmAt(sd, p3); this.toW(p3, w3);
        const back = o.bone('upperChest', a3), knee = o.bone('shinL', b3).lerp(o.bone('thighL', c3), 0.35);
        const useBack = back.distanceToSquared(w3) < knee.distanceToSquared(w3);
        w3.copy(useBack ? back : knee); w3.y -= 0.12 * k; only = useBack ? 'torso' : ['thighL', 'thighR'];
        p3.copy(w3).applyMatrix4(inv).divideScalar(this.scale);
        f3.set(0, 0.3, 1); e3.set(sg * 0.5, -1, -0.3);
      }
      this.toW(p3, w3);
      if (onSkin(o, w3, only, 0.012, c3, n3)) { p3.copy(c3).applyMatrix4(inv).divideScalar(this.scale); n3.transformDirection(inv).negate(); }
      else n3.set(0, name === 'carryBody' ? 1 : 0, name === 'carryBody' ? 0 : -1);
      f3.normalize(); f3.addScaledVector(n3, -f3.dot(n3)); if (f3.lengthSq() < 0.01) f3.set(0, 1, 0).addScaledVector(n3, -n3.y); f3.normalize();
      // nothing beyond a long reach
      this.joint('upperArm' + sd, a3); const far = clamp(1 - (a3.distanceTo(p3) - this.armLen() * 1.25) / (this.armLen() * 0.5), 0, 1);
      this.armTo(sd, p3, w * far, handFrame(sd, f3, n3, qh), e3);
    }
  }
  toW(p, out) { return out.copy(p).multiplyScalar(this.scale).applyMatrix4(this.root.matrixWorld); }
}
