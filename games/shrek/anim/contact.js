// Where a hand goes when it is laid on someone or something. See Actor.touch in engine/actor.js.
import * as THREE from '../vendor/three.module.min.js';
import { B, ARM } from './pose.js';

export const PUPPETS = new WeakMap();   // actor -> puppet

const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const a1 = V(), a2 = V(), a3 = V(), a4 = V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4();
const spaceOf = P => P.bones[0].parent || P.fig.root;

// [height from hips (0) to shoulders (1), angle round from the front]
const TRUNK = { chest: [0.72, 0.35], belly: [0.4, 0.3], waist: [0.3, 1.5], back: [0.7, 2.7], side: [0.55, 1.57] };

// A point on a biped in its own model space, with the outward normal. `from` is where the hand comes from.
function onBiped(P, part, from, side, out, n) {
  const S = P.S.fk(P.out), r = S.headR, d = side > 0 ? 1 : -1, k = d > 0 ? 'L' : 'R';
  const local = (i, x, y, z, nx, ny, nz) => { S.point(out, i, x, y, z); n.set(nx, ny, nz).normalize().applyQuaternion(S.W[i]); };
  const trunk = (h, ang) => {
    const y = S.hipY + (S.J[B.armL].y - S.hipY) * h, i = h < 0.3 ? 0 : h < 0.65 ? B.chest : B.chest2;
    const [w, f, b] = S.row(y), cz = (f + b) / 2, rz = (f - b) / 2, sx = Math.sin(ang) * d, sz = Math.cos(ang);
    local(i, sx * w - S.J[i].x, y - S.J[i].y, cz + sz * rz + S.J[0].z - S.J[i].z, sx, 0, sz);
  };
  const C = S.headC;
  switch (part) {
    case 'head': return local(B.head, d * r * 0.25, C.y + r * 0.95, C.z, d * 0.3, 1, 0);
    case 'brow': return local(B.head, d * r * 0.2, C.y + r * 0.45, C.z + r * 0.9, 0, 0.4, 1);
    case 'cheek': case 'face': case 'muzzle': return local(B.head, d * r * 0.85, C.y - r * 0.3, C.z + r * 0.35, d, -0.1, 0.4);
    case 'chin': return local(B.head, d * r * 0.15, S.mouth.y - r * 0.4, S.mouth.z - r * 0.1, 0, -0.6, 0.8);
    case 'neck': return local(B.neck, d * r * 0.45, 0, 0, d, 0, 0.2);
    case 'shoulder': return local(ARM[k][1], 0, S.armR * 1.1, 0, d * 0.4, 1, 0);
    case 'arm': case 'elbow': {
      const A = S.P[ARM[k][1]], E = S.P[ARM[k][2]]; out.lerpVectors(A, E, part === 'arm' ? 0.5 : 0.95);
      n.subVectors(from, out).normalize(); out.addScaledVector(n, S.armR); return;
    }
    case 'hand': case 'handL': case 'handR': {
      const s = part === 'hand' ? k : part[4], h = ARM[s][3];
      S.point(out, h, (s === 'L' ? 1 : -1) * S.palm, 0, 0); n.subVectors(from, out).normalize(); out.addScaledVector(n, S.palm * 0.4); return;
    }
    case 'hip': return trunk(0.1, 1.6);
  }
  if (TRUNK[part]) return trunk(...TRUNK[part]);
  // Whatever faces the hand.
  const c = a3.copy(from).sub(S.P[B.chest]).applyQuaternion(q1.copy(S.W[B.chest]).invert());
  const ang = Math.atan2(c.x * d, c.z);
  return trunk(Math.min(0.85, Math.max(0.2, (c.y + S.J[B.chest].y - S.hipY) / (S.J[B.armL].y - S.hipY))), ang);
}

// The same for a creature, in world space.
function onBeast(o, fig, part, from, side, out, n) {
  const hs = o.headSize, bones = fig?.bones || {}, has = s => fig && (fig.hasSocket ? fig.hasSocket(s) : true);
  const sock = (s, v) => (has(s) ? fig.socket(s).getWorldPosition(v) : null);
  const bone = (s, v) => (bones[s] ? bones[s].getWorldPosition(v) : null);
  const fwd = a1.set(Math.sin(o.yaw), 0, Math.cos(o.yaw)), left = a2.set(Math.cos(o.yaw), 0, -Math.sin(o.yaw));
  const skull = bone('head', V()) || V().fromArray(o.eye).addScaledVector(fwd, -hs * 0.4);
  const mouth = sock('mouth', V()) || V().fromArray(o.eye).addScaledVector(fwd, hs * 0.5);
  const top = sock('head', V()) || skull.clone().addScaledVector(UP, hs * 0.45);
  const back = sock('back', V()) || sock('seat', V()) || V().fromArray(o.at(0, (o.info.seat?.[0] || o.h * 0.65) * o.k, 0));
  const girth = Math.max(hs * 0.5, Math.min(o.r * 0.55, hs * 0.6));
  const flank = (c, rad, lift = 0) => { n.copy(left).multiplyScalar(side).addScaledVector(UP, lift).normalize(); out.copy(c).addScaledVector(n, rad); };
  switch (part) {
    case 'head': out.copy(top); n.copy(UP); out.addScaledVector(left, side * hs * 0.08); return;
    case 'muzzle': case 'nose': out.lerpVectors(skull, mouth, 0.8).addScaledVector(UP, hs * 0.18); n.copy(UP).addScaledVector(fwd, 0.5).normalize(); return;
    case 'chin': out.lerpVectors(skull, mouth, 0.7).addScaledVector(UP, -hs * 0.15); n.set(0, -1, 0); return;
    case 'cheek': case 'face': return flank(a3.lerpVectors(skull, mouth, 0.45), hs * 0.27);
    case 'neck': return flank(bone('neck2', a3) || a3.lerpVectors(back, skull, 0.5), hs * 0.25, 0.2);
    case 'back': case 'shoulder': out.copy(back).addScaledVector(left, side * girth * 0.3); n.copy(UP).addScaledVector(left, side * 0.3).normalize(); return;
    case 'tail': {
      let best = null, bd = Infinity;
      for (const b in bones) if (b.startsWith('tail')) { const p = bones[b].getWorldPosition(V()), dd = p.distanceTo(from); if (dd < bd) { bd = dd; best = p; } }
      out.copy(best || a3.copy(back).addScaledVector(fwd, -o.r)); n.subVectors(from, out).normalize(); out.addScaledVector(n, hs * 0.1); return;
    }
  }
  // side, chest, belly: the flank nearest the hand
  const c = bone('chest', a3) || a3.copy(back).addScaledVector(UP, -girth);
  if (part === 'chest') { n.copy(fwd); out.copy(c).addScaledVector(fwd, girth).addScaledVector(left, side * girth * 0.4); return; }
  if (part === 'belly') { out.copy(back).addScaledVector(UP, -girth * 2).addScaledVector(left, side * girth * 0.5); n.set(0, -1, 0); return; }
  return flank(c.lerp(back, 0.3).addScaledVector(fwd, -girth * 0.5), girth, 0.1);
}

// A point the figure's author marked: fig.spots[part + 'L' | 'R'] or fig.spots[part] = { bone, at, n } in that bone's space.
function marked(fig, part, side, out, n) {
  const M = fig?.spots; if (!M || !part) return false;
  const m = M[part + (side > 0 ? 'L' : 'R')] || M[part], b = m && fig.bones?.[m.bone]; if (!b) return false;
  b.updateWorldMatrix(true, false); out.fromArray(m.at).applyMatrix4(b.matrixWorld); n.fromArray(m.n || [0, 1, 0]).transformDirection(b.matrixWorld); return true;
}

// Resolve one reach goal for hand `s` of puppet `me`. Fills out (world point) and n (outward normal, zero when free).
// Returns false when there is nothing to touch.
export function contact(me, a, s, goal, ctx, out, n) {
  n.set(0, 0, 0);
  if (Array.isArray(goal)) { out.fromArray(goal); return true; }
  const o = goal.on; if (!o || o.gone) return false;
  const S = me.S, sp = spaceOf(me), d = s === 'L' ? 1 : -1;
  const sh = a4.copy(S.P[ARM[s][1]]).applyMatrix4(sp.matrixWorld).clone();
  const both = a.reach?.handL?.on === o && a.reach?.handR?.on === o;

  if (goal.part === 'clasp') {
    // Two hands meet between their owners.
    const Q = PUPPETS.get(o), other = goal.other || (s === 'L' ? 'R' : 'L');
    const osh = Q ? Q.S.J[ARM[other][1]].clone().applyMatrix4(spaceOf(Q).matrixWorld) : V().fromArray(o.chest);
    const msh = S.J[ARM[s][1]].clone().applyMatrix4(sp.matrixWorld);
    const arm = Math.min(S.arm * sp.matrixWorld.getMaxScaleOnAxis(), Q ? Q.S.arm * spaceOf(Q).matrixWorld.getMaxScaleOnAxis() : 1e9);
    const A1 = S.arm * sp.matrixWorld.getMaxScaleOnAxis(), A2 = Q ? Q.S.arm * spaceOf(Q).matrixWorld.getMaxScaleOnAxis() : A1;
    out.lerpVectors(msh, osh, A1 / (A1 + A2)); out.y = Math.min(msh.y, osh.y) - arm * (goal.low ?? 0.6);
    n.subVectors(msh, osh).setY(0).normalize(); out.addScaledVector(n, arm * 0.04);
    return true;
  }
  if (o.info) {
    const Q = PUPPETS.get(o);
    if (Q) {
      const os = spaceOf(Q); os.updateWorldMatrix(true, false); m1.copy(os.matrixWorld).invert();
      const from = sh.clone().applyMatrix4(m1), body = sp.localToWorld(V()).applyMatrix4(m1);
      // One hand takes the nearer side; two hands take one each.
      let side = Math.sign(both ? from.x - body.x : from.x) || 1;
      if (both && Math.abs(from.x - body.x) < 0.02) side = d;
      if (goal.side) side = goal.side === 'L' ? 1 : -1;
      if (!marked(Q.fig, goal.part, side, out, n)) { onBiped(Q, goal.part, from, side, out, n); out.applyMatrix4(os.matrixWorld); n.transformDirection(os.matrixWorld); }
    } else {
      const fig = ctx.figure?.(o); fig?.root.updateMatrixWorld(true);
      const lx = Math.cos(o.yaw), lz = -Math.sin(o.yaw), ref = both ? sh.clone().sub(sp.localToWorld(V())) : sh.clone().sub(V().fromArray(o.pos));
      let side = Math.sign(ref.x * lx + ref.z * lz) || 1; if (goal.side) side = goal.side === 'L' ? 1 : -1;
      if (!marked(fig, goal.part, side, out, n)) onBeast(o, fig, goal.part, sh, side, out, n);
    }
  } else {
    // A prop: its middle, its top, or the side facing the hand.
    const k = o.scale || 1, [w, h, dp] = (o.size || [0.3, 0.3, 0.3]).map(v => v * k);
    out.set(o.pos[0], o.pos[1] + h / 2, o.pos[2]);
    if (goal.part === 'top') { out.y = o.pos[1] + h; n.copy(UP); }
    else {
      n.subVectors(sh, out).setY(0); if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize();
      if (both) n.applyAxisAngle(UP, -d * 1.2);
      out.addScaledVector(n, Math.min(w, dp) / 2);
    }
  }
  if (goal.at) { const y = o.yaw || 0, [r, u, f] = goal.at; out.x += -Math.cos(y) * r + Math.sin(y) * f; out.y += u; out.z += Math.sin(y) * r + Math.cos(y) * f; }
  return true;
}
