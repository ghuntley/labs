// The surface of a body, for hands to find. Uses the measured `f.shape` when the figure has one,
// and a plain stand-in built from the skeleton otherwise. All results are in world space.
import * as THREE from '../../gfx/three.js';
import { B, fk, frame, toWorld, dirToWorld, scaleOf } from './ik.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const res = () => ({ point: V(), normal: V(), d: 0, part: '', bone: '' });

// A stand-in with the same calls as f.shape.
class Plain {
  constructor(f) {
    this.f = f; const R = n => f.rest[B[n]], eye = V(0, R('head').y + f.eye[1], R('head').z + f.eye[2]);
    const mid = (a, b, t = 0.5) => R(a).clone().lerp(R(b), t);
    this.A = {};
    const put = (part, bone, from, dir, r) => { const n = dir.normalize(); this.A[part] = { bone, point: from.clone().addScaledVector(n, r).sub(R(bone)), normal: n }; };
    put('chest', 'chest', mid('chest', 'upperChest', 0.6), V(0, 0, 1), 0.13); put('back', 'chest', mid('chest', 'upperChest', 0.8), V(0, 0, -1), 0.12);
    put('waist', 'spine', mid('spine', 'chest', 0.3), V(0, 0, 1), 0.13); put('neck', 'neck', mid('neck', 'head', 0.4), V(0, 0, -1), 0.06);
    put('head', 'head', V(0, eye.y, eye.z - 0.08), V(0, 1, 0), 0.12); put('face', 'head', V(0, eye.y - 0.03, eye.z - 0.08), V(0, 0, 1), 0.1);
    const seg = (part, bone, a, b, r, groups) => ({ part, bone, groups: groups.split(' '), a: a.clone().sub(R(bone)), b: b.clone().sub(R(bone)), r });
    this.S = [seg('pelvis', 'hips', R('hips').clone().add(V(0, -0.04, 0)), R('spine'), 0.14, 'torso'), seg('belly', 'spine', R('spine'), R('chest'), 0.14, 'torso'),
      seg('ribs', 'chest', R('chest'), R('upperChest'), 0.14, 'torso'), seg('shoulders', 'upperChest', R('upperChest'), mid('upperChest', 'neck', 0.6), 0.13, 'torso'),
      seg('neck', 'neck', R('neck'), R('head'), 0.06, 'head'), seg('head', 'head', V(0, eye.y - 0.04, eye.z - 0.08), V(0, eye.y + 0.03, eye.z - 0.08), 0.095, 'head')];
    for (const [s, g] of [['L', 1], ['R', -1]]) {
      put('cheek' + s, 'head', V(0, eye.y - 0.045, eye.z - 0.06), V(g * 0.7, 0, 0.7), 0.08);
      put('shoulder' + s, 'shoulder' + s, mid('neck', 'upperArm' + s, 0.75).setY(R('upperArm' + s).y - 0.02), V(g * 0.15, 1, 0), 0.07);
      put('arm' + s, 'upperArm' + s, mid('upperArm' + s, 'foreArm' + s), V(0, 1, 0), 0.05);
      put('hand' + s, 'hand' + s, mid('hand' + s, 'fingers' + s, 0.6), V(0, 1, 0), 0.015);
      put('knee' + s, 'shin' + s, R('shin' + s), V(0, 0, 1), 0.06);
      const A = `arms arm${s}`, L = `legs leg${s}`;
      this.S.push(seg('upperArm' + s, 'upperArm' + s, R('upperArm' + s), R('foreArm' + s), 0.05, A), seg('foreArm' + s, 'foreArm' + s, R('foreArm' + s), R('hand' + s), 0.04, A),
        seg('hand' + s, 'hand' + s, R('hand' + s), R('hand' + s).clone().add(V(g * 0.15, 0, 0)), 0.025, A),
        seg('thigh' + s, 'thigh' + s, R('thigh' + s), R('shin' + s), 0.08, L), seg('shin' + s, 'shin' + s, R('shin' + s), R('foot' + s), 0.055, L),
        seg('foot' + s, 'foot' + s, R('foot' + s), R('toe' + s), 0.045, L));
    }
    this.C = this.S.map(s => ({ part: s.part, bone: s.bone, groups: s.groups, a: V(), b: V(), r: 0 }));
  }
  local(part) { const A = this.A[part]; return A ? { bone: A.bone, index: B[A.bone], point: A.point.clone(), normal: A.normal.clone() } : null; }
  at(part, out = res()) {
    const A = this.A[part]; if (!A) return null;
    onBone(this.f, A.bone, A.point, A.normal, out); out.part = part; out.bone = A.bone; out.d = 0; return out;
  }
  get capsules() {
    const k = scaleOf(this.f);
    this.S.forEach((s, i) => { const C = this.C[i]; fk(this.f, s.bone, p, q); toWorld(this.f, C.a.copy(s.a).applyQuaternion(q).add(p), C.a); toWorld(this.f, C.b.copy(s.b).applyQuaternion(q).add(p), C.b); C.r = s.r * k; });
    return this.C;
  }
  closest(pt, only, out = res()) {
    let best = Infinity;
    for (const C of this.capsules) {
      if (only && !(Array.isArray(only) ? only : [only]).some(o => o === C.part || o === C.bone || C.groups.includes(o))) continue;
      p.subVectors(C.b, C.a); const t = Math.max(0, Math.min(1, n.subVectors(pt, C.a).dot(p) / (p.lengthSq() || 1)));
      p.multiplyScalar(t).add(C.a); n.subVectors(pt, p); const L = n.length(), d = L - C.r;
      if (d < best) { best = d; if (L < 1e-6) n.set(0, 0, 1); else n.divideScalar(L); out.point.copy(p).addScaledVector(n, C.r); out.normal.copy(n); out.d = d; out.part = C.part; out.bone = C.bone; }
    }
    return best < Infinity ? out : null;
  }
  distance(pt, only) { return this.closest(pt, only, this.o ||= res())?.d ?? Infinity; }
}

const p = V(), n = V(), q = new THREE.Quaternion();
function onBone(f, bone, lp, ln, out) {
  fk(f, bone, p, q);
  toWorld(f, out.point.copy(lp).applyQuaternion(q).add(p), out.point);
  dirToWorld(f, out.normal.copy(ln).applyQuaternion(q), out.normal);
  return out;
}

export function surface(f) {
  if (f.shape?.at) return f.shape;
  return (f.plainShape ||= new Plain(f));
}

// A named place on a body. `out` is filled and returned.
export function spot(f, part, out = res()) {
  frame(f);
  const S = surface(f);
  return S.at(part, out) || S.at('chest', out);
}

// The point on `only` (a segment or group) nearest `from`, pushed out from the body's axis toward `from`.
export function near(f, from, only, out = res()) {
  frame(f);
  const S = surface(f), r = S.closest(from, only, out);
  return r || S.closest(from, null, out);
}

// A point on the surface around a bone: `along` 0..1 of the way to bone `to`, leaving the axis along
// (x, y, z) given in the bone's own frame. Found once per model, then carried by the bone.
const o1 = res(), c1 = V(), base = V();
export function around(f, bone, to, along, x, y, z, only, out = res()) {
  const memo = ((f.asset || f).aroundMemo ||= new Map()), key = `${bone}${to}${along}${x}${y}${z}`;
  let m = memo.get(key);
  frame(f);
  if (!m) {
    const off = to ? f.rest[B[to]].clone().sub(f.rest[B[bone]]).multiplyScalar(along) : V(), ld = V(x, y, z).normalize();
    fk(f, bone, p, q);
    toWorld(f, base.copy(off).applyQuaternion(q).add(p), c1);
    const wd = dirToWorld(f, ld.clone().applyQuaternion(q));
    const r = surface(f).closest(c1.clone().addScaledVector(wd, 0.6), only || bone, o1);
    const dist = r ? Math.max(0.015, Math.min(0.3, r.point.sub(c1).dot(wd) / scaleOf(f))) : 0.08;
    memo.set(key, (m = { point: off.addScaledVector(ld, dist), normal: ld }));
  }
  onBone(f, bone, m.point, m.normal, out); out.part = only || bone; out.bone = bone; out.d = 0;
  return out;
}

// How thick the trunk is in front of and behind the chest, in metres.
export function girth(f) {
  if (f.girthM) return f.girthM;
  const S = surface(f), a = S.local?.('chest'), b = S.local?.('back');
  return (f.girthM = { front: a ? Math.max(0.08, a.point.z) : 0.13, back: b ? Math.max(0.08, -b.point.z) : 0.12, half: Math.abs(f.rest[B.upperArmL].x) });
}
