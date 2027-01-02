// Keeps two-handed loads, reading matter, shields and aimed items sensibly placed on a figure,
// whatever the hand socket happens to point at.
import * as THREE from '../vendor/three.module.min.js';

export const CARRY = {
  reachK: 0.55,        // hands further apart than this share of body height are not holding one thing
  readTiltRad: 0.75,   // how far a page leans back toward the reader's eyes
  readAheadK: 0.05,    // page sits this far ahead of the hand, as a share of height
  shieldOutRad: 0.35,  // shields turn a little outward
  aimDropRad: 0.12,
  blendRate: 10,
  release: /throw|slash|swing|overhead|punch|kick|roll|fall|trip|stumble|drink|toss|cheer/,
};

const _p = new THREE.Vector3(), _o = new THREE.Vector3(), _t = new THREE.Vector3(), _f = new THREE.Vector3(), _s = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _sc = new THREE.Vector3();
const _q = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), ID = new THREE.Quaternion();
// Authored upright (+Y up, +Z front) -> model space (+Z up, -Y front).
const UPRIGHT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

function owner(R, g) {
  let root = g; while (root.parent && !root.parent.isScene) root = root.parent;
  if (!root.parent) return null;
  if (R.figs) for (const [a, e] of R.figs) if (e.fig?.root === root) {
    let sock = null; for (const s in e.held || {}) if (e.held[s].obj === g) sock = s;
    return { a, fig: e.fig, root, sock: sock || (g.parent?.name || '').replace('socket:', '') };
  }
  return null;
}

// Orientation whose +Z points along f and whose +Y leans toward up.
function facing(out, f, ux = 0, uy = 1, uz = 0) {
  _z.copy(f).normalize(); _y.set(ux, uy, uz); _x.crossVectors(_y, _z);
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

export function carry(R, st, dt) {
  const { g, host } = st, kind = st.carry;
  let W = st.who;
  if (!W || W.parent !== g.parent || !W.root.parent) { W = st.who = owner(R, g); if (W) W.parent = g.parent; st.cw = undefined; }
  if (!W || !/^hand[LR]$/.test(W.sock)) { host.position.set(0, 0, 0); host.quaternion.identity(); return; }
  const { a, fig, root } = W, side = W.sock[4], other = side === 'L' ? 'R' : 'L', H = (a.height || fig.height || 1.8);
  const quad = a.body === 'quad' || a.body === 'dragon' || a.body === 'bird' || a.body === 'frog';
  if (quad) return;
  g.updateWorldMatrix(true, false); g.getWorldPosition(_p); root.getWorldQuaternion(_rq);
  _f.set(0, 0, 1).applyQuaternion(_rq); _s.set(1, 0, 0).applyQuaternion(_rq); // _s points to the figure's left
  let has = false;
  if (!a.held?.['hand' + other]) {
    let os = null; try { os = fig.socket?.('hand' + other); } catch { /* none */ }
    if (os?.isObject3D) { os.updateWorldMatrix(true, false); os.getWorldPosition(_o); has = _o.distanceTo(_p) < H * CARRY.reachK; }
  }
  _t.copy(_p);
  const sgn = side === 'L' ? 1 : -1;
  if (kind === 'two') {
    if (has) _t.lerp(_o, 0.5);
    facing(_q, _f).multiply(UPRIGHT);
  } else if (kind === 'read') {
    // face looks back and up at the reader
    _t.addScaledVector(_f, H * CARRY.readAheadK).addScaledVector(_s, -sgn * H * 0.04); _t.y += H * 0.03;
    const c = Math.cos(CARRY.readTiltRad), s = Math.sin(CARRY.readTiltRad);
    _z.set(-_f.x * c, s, -_f.z * c); facing(_q, _o.copy(_z)).multiply(UPRIGHT);
  } else if (kind === 'shield') {
    _o.copy(_f).applyAxisAngle(_y.set(0, 1, 0), sgn * CARRY.shieldOutRad); facing(_q, _o);
  } else if (kind === 'aim') {
    if (has) { _o.sub(_p); const l = _o.length(); if (l > H * 0.08 && _o.divideScalar(l).dot(_f) > 0.5) facing(_q, _o); else facing(_q, _o.copy(_f).setY(-CARRY.aimDropRad)); }
    else facing(_q, _o.copy(_f).setY(-CARRY.aimDropRad));
  } else if (kind === 'blow') {
    const act = a.act?.clip || a.base || '', up = /horn|play|shout|yell|sing|talk/.test(act);
    facing(_q, _o.copy(_f).setY(up ? 0.15 : -0.35));
  } else return;
  // into the socket's frame
  g.matrixWorld.decompose(_o, _pq, _sc);
  _inv.copy(g.matrixWorld).invert(); _t.applyMatrix4(_inv);
  _q.premultiply(_pq.invert());
  const clip = a.act?.clip || '', want = CARRY.release.test(clip) ? 0 : 1;
  st.cw = st.cw === undefined ? want : st.cw + (want - st.cw) * (1 - Math.exp(-CARRY.blendRate * dt));
  host.position.copy(_t).multiplyScalar(st.cw); host.quaternion.slerpQuaternions(ID, _q, st.cw);
}
