// Measures contact between animated bodies, in world metres.
import * as THREE from '../../../games/shrek-2/vendor/three.module.min.js';
import { Proxy, Other, bipedCaps, quadCaps, mkHit, segDist } from '../../../games/shrek-2/anim/proxy.js';
import { frameOf } from '../../../games/shrek-2/anim/contact.js';

const H = mkHit(), v = new THREE.Vector3();
export const proxyOf = D => (D.proxy ||= D.B ? new Proxy(D.fig, D.B.S, () => bipedCaps(D.B)) : new Proxy(D.fig, D.F.S, () => quadCaps(D.F, D.fig)));
const world = (D, p) => p.clone().applyMatrix4(D.fig.root.matrixWorld);
function seen(S, a, b) {
  const A = S.driver(a), B = S.driver(b); proxyOf(A).moved(); proxyOf(B).moved();
  A.fig.root.updateMatrixWorld(true); B.fig.root.updateMatrixWorld(true);
  const O = new Other().set(A, B); O.posed(); return { A, B, O };
}
// Palm centre of hand k (0 left, 1 right) in model space.
export function palm(B, k, out = new THREE.Vector3()) { const h = B.arms[k].c; return out.set((k ? -1 : 1) * B.palm, -Math.min(B.palm * 0.5, Math.max(B.palm * 0.15, Math.abs(B.grip.y) * 0.7)), 0).applyQuaternion(h.q).add(h.p); }
const lips = B => B.onHead(new THREE.Vector3(), B.mouth.x, B.mouth.y, B.mouth.z);

// Gap from a's palm to b's surface (negative: inside).
export function handGap(S, a, b, k, parts = ['torso', 'head', 'neck', 'arm']) {
  const { A, O } = seen(S, a, b); return O.near(palm(A.B, k, v), H, O.caps.filter(c => parts.includes(c.part))).d;
}
// Deepest overlap between parts of two bodies (negative: overlapping).
export function bodyGap(S, a, b, pa = ['torso'], pb = pa) {
  const { A, O } = seen(S, a, b); let m = Infinity;
  for (const x of A.proxy.posed()) if (pa.includes(x.part)) for (const y of O.caps) if (pb.includes(y.part)) m = Math.min(m, segDist(x.A, x.B, y.A, y.B) - (x.r + x.r2 + y.r + y.r2) / 2);
  return m;
}
export function lipGap(S, a, b) { const { A, B } = seen(S, a, b); return world(A, lips(A.B)).distanceTo(world(B, lips(B.B))); }
export function palmGap(S, a, ka, b, kb) { const { A, B } = seen(S, a, b); return world(A, palm(A.B, ka)).distanceTo(world(B, palm(B.B, kb))); }
// Gap from a's own palm to a's own body part.
export function selfGap(S, a, k, parts = ['leg']) { const A = S.driver(a), X = proxyOf(A); X.moved(); X.posed(); return X.near(palm(A.B, k, v), H, X.caps.filter(c => parts.includes(c.part))).d; }
// World position of a point given in the frame of the prop held in `socket`.
export function propPoint(S, a, local, socket = 'hand_r') { const o = S.figs.get(a).held[socket].obj; S.fig(a).root.updateMatrixWorld(true); return local.clone().applyMatrix4(o.matrixWorld); }
// World position of the lips and of a grip point.
export function lipsAt(S, a) { const D = S.driver(a); proxyOf(D).moved(); D.fig.root.updateMatrixWorld(true); return world(D, frameOf(D).lips); }
export function gripAt(S, a, k) { const D = S.driver(a); D.fig.root.updateMatrixWorld(true); return world(D, D.B.gripOf(new THREE.Vector3(), k)); }
// Gap between a rider's legs and the mount. The root of each thigh sits in the saddle, so it is judged from `from` along the thigh.
export function astrideGap(S, a, b, from = 0.4) {
  const { A, O } = seen(S, a, b); let m = Infinity;
  for (const x of A.proxy.posed()) {
    if (x.part !== 'leg') continue;
    const p = x.A.clone(), q = x.B.clone();
    if (/^thigh/.test(x.bone)) { const hip = A.B.S.j[x.bone].p; if (p.distanceTo(hip) < q.distanceTo(hip)) p.lerp(q, from); else q.lerp(p, from); }
    for (const y of O.caps) if (y.part === 'torso') m = Math.min(m, segDist(p, q, y.A, y.B) - (x.r + x.r2 + y.r + y.r2) / 2);
  }
  return m;
}
// Gap between whatever a strikes with and b's body. by: 'hand', 'foot', 'blade', 'head' or 'hoof'.
export function strikeGap(S, a, b, by = 'hand') {
  const { A, O } = seen(S, a, b), list = O.caps.filter(c => c.part !== 'skirt' && c.part !== 'tail'); let m = Infinity;
  if (by === 'head') return bodyGap(S, a, b, ['head'], ['torso', 'head', 'neck', 'leg']);
  if (by === 'hoof') { for (const g of A.F.legs) m = Math.min(m, O.near(g.j4.p, H, list).d); return m; }
  if (by === 'blade') {
    const inv = A.fig.root.matrixWorld.clone().invert(), g = propPoint(S, a, new THREE.Vector3()).applyMatrix4(inv), tip = propPoint(S, a, new THREE.Vector3(0, 0, A.c.shapes[1].max.z)).applyMatrix4(inv);
    for (const c of list) m = Math.min(m, segDist(g, tip, c.A, c.B) - (c.r + c.r2) / 2);
    return m;
  }
  for (const k of [0, 1]) m = Math.min(m, O.near(by === 'foot' ? A.B.legs[k].end : A.B.gripOf(v, k), H, list).d);
  return m;
}
