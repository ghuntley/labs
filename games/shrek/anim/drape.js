// Guides skirts and braids while a body is held in ways their own simulation wasn't made for.
import * as THREE from '../vendor/three.module.min.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V(), A = V(), K = V(), F = V(), q = Q(), q2 = Q(), inv = new THREE.Matrix4();

// Lay each chain of a skirt along the legs, gathered in. pts in the hips' frame.
function alongLegs(sk, gather) {
  const L = sk.legs; if (L.length < 2) return;
  sk.hips.updateWorldMatrix(true, true); inv.copy(sk.hips.matrixWorld).invert();
  const mid = (o, n) => o.setFromMatrixPosition(L[0][n].matrixWorld).add(e.setFromMatrixPosition(L[1][n].matrixWorld)).multiplyScalar(0.5).applyMatrix4(inv);
  mid(A, 't'); mid(K, 'k'); mid(F, 'f');
  const l1 = A.distanceTo(K), l2 = K.distanceTo(F);
  const at = (o, s) => (s < l1 ? o.lerpVectors(A, K, s / l1) : o.lerpVectors(K, F, (s - l1) / l2));
  for (let i = 0; i < sk.n; i++) {
    const R = sk.rest[i], cur = sk.cur[i], ch = sk.chains[i]; let s = 0;
    cur[0].copy(R[0]);
    for (let j = 1; j <= sk.segs; j++) {
      s += sk.len[i][j - 1] * 0.95;
      // The panel's offset from the legs at rest, turned to follow them now.
      c.set(R[j].x, 0, R[j].z - L[0].t.position.z); const k = 1 + (gather - 1) * Math.min(1, j / 2); c.x *= k; c.z *= c.z > 0 ? k * 0.85 : k * 1.15;
      at(a, s); at(b, s + 0.05); d.subVectors(b, a).normalize();
      q.setFromUnitVectors(DOWN, d); c.applyQuaternion(q);
      cur[j].copy(a).add(c);
      d.subVectors(cur[j], cur[j - 1]).setLength(sk.len[i][j - 1]); cur[j].copy(cur[j - 1]).add(d);
      sk.vel[i][j].set(0, 0, 0);
    }
    q.identity();
    for (let j = 0; j < sk.segs; j++) {
      b.copy(ch.off[j]).normalize().applyQuaternion(q); d.subVectors(cur[j + 1], cur[j]).normalize();
      q2.setFromUnitVectors(b, d); ch.b[j].quaternion.copy(q).invert().multiply(q2).multiply(q); q.premultiply(q2);
    }
  }
  sk.init = false;
}
const DOWN = new THREE.Vector3(0, -1, 0);

// state: { on(), floor(), gather, braid: Vector3 | null } read each step.
export function guide(fig, state) {
  const M = fig.motion2; if (!M || M.guided) return M?.guided;
  M.guided = state;
  const sk = M.skirt;
  if (sk?.legs && sk.cur) {
    const st = sk.step.bind(sk);
    sk.step = (h, s, w, n, fl) => { if (state.gather && state.on()) alongLegs(sk, state.gather); else st(h, s, w, n, state.on() ? state.floor() : fl); };
  }
  for (const ch of M.chains || []) {
    if (!/^braid/.test(ch.def?.bones?.[0] || '')) continue;
    const st = ch.step.bind(ch);
    ch.step = (h, s, cols, w, n) => {
      if (!state.braid || !state.on()) return st(h, s, cols, w, n);
      // Fall over one shoulder, clear of the face.
      ch.b[0].parent.getWorldQuaternion(q);
      for (let i = 0; i < ch.b.length; i++) {
        a.copy(ch.off[i]).normalize().applyQuaternion(q);
        b.copy(state.braid); if (i) b.lerp(DOWN, Math.min(1, i * 0.3)).normalize();
        q2.setFromUnitVectors(a, b); ch.b[i].quaternion.copy(q).invert().multiply(q2).multiply(q); q.premultiply(q2);
      }
      ch.init = false;
    };
  }
  return state;
}

// Bodies posed far from where they were bound must not be culled by their bind bounds.
export function loosen(fig, on) {
  if (!!fig.loose === on) return; fig.loose = on;
  fig.root.traverse(o => {
    if (!o.isSkinnedMesh || !o.boundingSphere) return;
    if (on) { o.userData.bound = o.boundingSphere; o.boundingSphere = o.boundingSphere.clone(); o.boundingSphere.radius += (fig.height || 2) * 1.2; }
    else if (o.userData.bound) { o.boundingSphere = o.userData.bound; o.userData.bound = null; }
  });
}
