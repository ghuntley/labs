// Where hands go when they hold something or rest on something. Solved with IK on the posed skeleton.
import * as THREE from '../three.js';
import { K } from './skel.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const t = V(), p = V(), a = V(), n = V(), c = V();

// Measurements of one body, from cast's colliders and sockets where present.
export function measure(S, meta = {}) {
  const k = S.k, col = b => meta.colliders?.find(q => q.bone === b);
  const sock = (n, b, d) => (meta.sockets?.[n] ? V(...meta.sockets[n].pos).sub(S.bind[K[b]]) : d);
  const hip = col('hips'), ch = col('chest2'), th = col('thL'), ua = col('uaL');
  const front = sock('chest', 'chest2', V(0, 0.03, 0.14 * k)), back = sock('back', 'chest2', V(0, 0, -0.1 * k));
  const palm = S.J('fingL').distanceTo(S.bind[K.handL]) || 0.09;
  const eye = S.eyeOff;
  return {
    k, palm, front: front.z, back: -back.z, chestY: front.y,
    waist: (hip ? Math.abs(hip.a[0]) + hip.r : 0.16 * k), depth: hip ? hip.r : 0.12 * k,
    chestW: ch ? Math.abs(ch.a[0]) + ch.r : 0.16 * k, thigh: th ? Math.min(th.r, 0.13) : 0.09 * k, armR: ua ? ua.r : 0.05 * k,
    seat: hip ? Math.min(0.13, Math.max(0.08, (S.bindMid.y - (hip.a[1] - hip.r)) * 0.85)) : 0.1 * k,
    mouth: meta.marks?.mouth ? V(...meta.marks.mouth).sub(S.bind[K.head]) : V(0, eye.y - 0.07, eye.z + 0.035),
    chin: meta.marks?.chin ? V(...meta.marks.chin).sub(S.bind[K.head]) : V(0, eye.y - 0.11, eye.z + 0.03),
    grip: [sock('handL', 'handL', V(palm * 0.8, -0.025, 0)), sock('handR', 'handR', V(-palm * 0.8, -0.025, 0))],
    suit: !!meta.suit || !!meta.sockets?.lamp,
    // fingertip of the middle finger, from the wrist
    tip: ['L', 'R'].map(s => { const a = S.J('fing2' + s), b = S.J('fing3' + s); return b.clone().addScaledVector(b.clone().sub(a), 0.9).sub(S.bind[K['hand' + s]]); }),
    // the filter end of a built-in cigarette, from the wrist
    filter: (() => { const a = S.J('idxR').lerp(S.J('idx2R'), 0.6), b = S.J('fingR').lerp(S.J('fing2R'), 0.6); return a.add(b).multiplyScalar(0.5).add(V(0.15, 1, -0.1).normalize().multiplyScalar(0.03)).sub(S.bind[K.handR]); })(),
  };
}

// Put the grip point of a hand at `at`.
export function place(S, M, s, at, along, palm, pole, w, off) {
  if (w <= 0.001) return;
  const i = s === 'L' ? 0 : 1, L = S.limbs['arm' + s];
  // wrist = grip target minus the grip offset in the wanted hand frame
  const ku = _qu.copy(S.lq[L.u]), kl = _ql.copy(S.lq[L.l]), kh = _qh.copy(S.lq[L.e]);
  S.hand(s, along, palm, 1); _want.copy(S.wq[L.e]);
  _w.copy(off || M.grip[i]).applyQuaternion(_want); _w.subVectors(at, _w);
  S.reach('arm' + s, _w, pole, 1, false);
  // share the roll of the wrist with the forearm
  _f.subVectors(S.wp[L.e], S.wp[L.l]).normalize();
  _c.set(0, -1, 0).applyQuaternion(S.wq[L.l]); _c.addScaledVector(_f, -_c.dot(_f)).normalize();
  _d.set(0, -1, 0).applyQuaternion(_want); _d.addScaledVector(_f, -_d.dot(_f)).normalize();
  const ang = Math.atan2(_x.crossVectors(_c, _d).dot(_f), _c.dot(_d));
  S.turn(L.l, _f, ang * 0.6);
  S.setWorld(L.e, _want);
  if (w < 0.999) { S.lq[L.u].copy(ku.slerp(S.lq[L.u], w)); S.lq[L.l].copy(kl.slerp(S.lq[L.l], w)); S.lq[L.e].copy(kh.slerp(S.lq[L.e], w)); S.fk(L.u); }
}
const _qu = new THREE.Quaternion(), _ql = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _want = new THREE.Quaternion();
const _w = V(), _f = V(), _c = V(), _d = V(), _x = V();

const inC = (S, x, y, z, o) => S.at(K.chest2, x, y, z, o);
const dC = (S, x, y, z, o) => S.dir(K.chest2, x, y, z, o);
const set = (curl, i, v, w) => { for (let j = 0; j < 5; j++) curl[i][j] += (v[j] - curl[i][j]) * w; };

// Held postures. Each returns through `curl` and `spread`.
export const HOLDS = {
  // fingertips together in front of the chest
  steeple(S, M, w, o) {
    const y = M.chestY + (o.sit ? -0.02 : -0.1) * M.k, z = M.front + 0.2 * M.k;
    for (const [s, g, i] of SIDES) {
      inC(S, g * 0.006, y, z, t);
      place(S, M, s, t, dC(S, -g * 0.5, 0.72, 0.48, a), dC(S, -g * 0.85, -0.45, -0.2, n), dC(S, g * 0.8, -1, -0.4, p), w, M.tip[i]);
      set(o.curl, i, [0.0, 0.06, 0.05, 0.06, 0.08], w); o.spread[i] = 0.7 * w;
    }
  },
  behind(S, M, w, o) {
    for (const [s, g, i] of SIDES) {
      S.at(K.hips, g * 0.035, 0.1 * M.k + i * 0.02, -(Math.max(M.depth, M.back) + 0.06 + i * 0.035), t);
      place(S, M, s, t, S.dir(K.hips, -g, -0.35, -0.05, a), S.dir(K.hips, 0, 0.1, -1, n), S.dir(K.hips, g, 0.2, -0.5, p), w);
      set(o.curl, i, [0.4, 0.5, 0.55, 0.6, 0.6], w);
    }
  },
  clasp(S, M, w, o) {
    for (const [s, g, i] of SIDES) {
      S.at(K.spine, g * 0.025, -0.02 * M.k + i * 0.015, M.depth + 0.07 + i * 0.02, t);
      place(S, M, s, t, S.dir(K.spine, -g, -0.5, 0.2, a), S.dir(K.spine, 0, 0.2, -1, n), S.dir(K.spine, g, -0.3, -0.5, p), w);
      set(o.curl, i, [0.3, 0.45, 0.5, 0.55, 0.6], w);
    }
  },
  hips(S, M, w, o) { // one hand on the hip
    const s = 'L', g = 1;
    S.at(K.spine, g * (M.waist + 0.015), 0.03, 0.0, t);
    place(S, M, s, t, S.dir(K.spine, -0.2, -0.6, 0.8, a), S.dir(K.spine, -1, -0.2, 0, n), S.dir(K.spine, 1, 0.1, -0.5, p), w);
    set(o.curl, 0, [0.2, 0.25, 0.3, 0.35, 0.4], w);
  },
  self(S, M, w, o) { // arms wrapped around the body
    for (const [s, g, i] of SIDES) {
      inC(S, -g * (M.chestW * 0.85), M.chestY - 0.08 * M.k + i * 0.06, M.front * 0.55 + 0.02 + i * 0.035, t);
      place(S, M, s, t, dC(S, -g * 0.6, 0.3, -0.75, a), dC(S, g * 0.8, 0, -0.6, n), dC(S, g * 0.3, -1, 0.6, p), w);
      set(o.curl, i, [0.4, 0.5, 0.55, 0.6, 0.65], w);
    }
  },
  fold(S, M, w, o) {
    for (const [s, g, i] of SIDES) {
      inC(S, -g * M.chestW * 0.7, M.chestY - 0.13 * M.k + i * 0.04, M.front + 0.03 + i * 0.05, t);
      place(S, M, s, t, dC(S, -g, 0.1, -0.4, a), dC(S, g * 0.3, 0.3, -1, n), dC(S, g, -0.6, 0.3, p), w);
      set(o.curl, i, [0.4, 0.5, 0.55, 0.6, 0.6], w);
    }
  },
};
const SIDES = [['L', 1, 0], ['R', -1, 1]];
export const SEATED_HOLDS = new Set(['steeple', 'self', 'fold']);

// Rest a hand on a surface point with the palm down.
export function rest(S, M, s, at, w, fwd) {
  const g = s === 'L' ? 1 : -1;
  a.copy(fwd); a.x -= g * 0.25; a.normalize();
  place(S, M, s, t.copy(at), a, n.set(0, -1, 0), p.set(g * 0.7, -0.6, -0.5), w);
}

// Hands on the thighs of a seated body.
export function lap(S, M, s, w, along = 0.6) {
  const L = S.limbs['leg' + s];
  c.lerpVectors(S.wp[L.u], S.wp[L.l], along); c.y += M.thigh * 0.85 + 0.01;
  _fw.subVectors(S.wp[L.l], S.wp[L.u]); _fw.y = 0; _fw.normalize();
  rest(S, M, s, c, w, _fw);
}
const _fw = V();

// Keep forearms and hands out of the trunk.
export function clear(S, M) {
  const inv = _inv.copy(S.wq[K.chest2]).invert();
  for (const [s] of SIDES) {
    const L = S.limbs['arm' + s];
    for (const [j, r] of [[L.e, 0.035], [L.l, M.armR * 0.8]]) {
      c.subVectors(S.wp[j], S.wp[K.chest2]).applyQuaternion(inv);
      if (c.y > 0.15 * M.k || c.y < -0.5 * M.k) continue;
      const rx = M.chestW + r, rz = (c.z > 0 ? M.front : M.back) + r, e = (c.x / rx) ** 2 + (c.z / rz) ** 2;
      if (e >= 1 || e < 1e-6) continue;
      const k = 1 / Math.sqrt(e); _x.set(c.x * (k - 1), 0, c.z * (k - 1)).applyQuaternion(S.wq[K.chest2]);
      if (j === L.l) _x.multiplyScalar(1.3);
      t.copy(S.wp[L.e]).add(_x); S.reach('arm' + s, t, null, 1, true);
    }
  }
}
const _inv = new THREE.Quaternion();

// Arms wrapped around the knees.
export function hug(S, M, w, o) {
  for (const [s, g, i] of SIDES) {
    const L = S.limbs['leg' + s], O = S.limbs['leg' + (s === 'L' ? 'R' : 'L')];
    _fw.subVectors(S.wp[L.e], S.wp[L.l]).normalize();
    _out.subVectors(S.wp[L.l], S.getMid(c)); _out.addScaledVector(_fw, -_out.dot(_fw)).normalize();
    c.lerpVectors(S.wp[L.l], S.wp[O.l], 0.55 + i * 0.2).addScaledVector(_fw, 0.07 * M.k + i * 0.06).addScaledVector(_out, M.thigh * 0.75 + 0.03 + i * 0.02);
    a.subVectors(S.wp[O.l], S.wp[L.l]).normalize(); n.copy(_out).negate();
    p.subVectors(S.wp[L.l], S.wp[O.l]).normalize().addScaledVector(_fw, 0.6);
    place(S, M, s, c, a, n, p, w);
    set(o.curl, i, [0.4, 0.45, 0.5, 0.55, 0.6], w);
  }
}
const _out = V();

// Limbs of a body on the floor come to rest on it.
export function settle(S, M, floor, w) {
  if (w <= 0.01) return;
  for (const [s] of SIDES) {
    for (const [kind, r] of [['arm', 0.04], ['leg', S.ankle * 0.8]]) {
      const L = S.limbs[kind + s], end = S.wp[L.e], mid = S.wp[L.l];
      const lift = end.y - floor - r;
      if (kind === 'leg' && Math.abs(lift) < 0.01) continue;
      if (kind === 'leg') { c.copy(end); c.y = floor + r; _fw.subVectors(mid, S.wp[L.u]); _fw.y = Math.max(_fw.y, 0.1); _fw.normalize(); S.reach('leg' + s, c, _fw, w, true); continue; }
      c.copy(end); c.y = floor + r;
      // keep the reach by sliding outward
      _out.subVectors(c, S.wp[L.u]); const len = end.distanceTo(S.wp[L.u]); _out.y = 0;
      const h = Math.sqrt(Math.max(0.01, len * len - (c.y - S.wp[L.u].y) ** 2)); _out.setLength(Math.max(h, 0.2)); c.x = S.wp[L.u].x + _out.x; c.z = S.wp[L.u].z + _out.z;
      _fw.subVectors(mid, S.wp[L.u]); _fw.y = 0.05; _fw.normalize();
      S.reach(kind + s, c, _fw, w, kind === 'leg');
      if (kind === 'arm') { S.lq[L.e].slerp(_id, w); S.fk(L.e); }
    }
  }
}
const _id = new THREE.Quaternion();

// How far a lying body must drop for its lowest parts to touch the floor.
export function sink(S, M) {
  return Math.min(S.getMid(c).y - M.depth * 0.8, S.wp[K.chest2].y - Math.max(M.back, 0.08) * 0.95);
}
