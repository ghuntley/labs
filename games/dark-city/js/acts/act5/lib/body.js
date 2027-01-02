// Fitting figures to the set: where their eyes really are, hands laid on surfaces, upper bodies bent into a pose.
// Works on top of the cast's own posing and does nothing for figures without a skeleton.
import * as THREE from '../../../vendor/three.js';
import { clamp, damp, smooth, approach } from '../../../core/util.js';
import { T } from './tuning.js';

const V = () => new THREE.Vector3();
const _p = V(), _n = V(), _u = V(), _e = V(), _q = new THREE.Quaternion(), _e3 = new THREE.Euler(0, 0, 0, 'YXZ'), _inv = new THREE.Quaternion();
const rigged = f => !!(f && f.reachTo && f.bones && f.B && f.apply && f.chain && f.palm);

// Lets cameras ask where eyes are (g.eyes) and gives staged touches and bends effect.
export function bodies(S) {
  const g = S.g, st = S.stage; if (!st?.figs) return;
  const hooked = new Map();
  g.motionK = S.motion;
  g.eyes = a => {
    const r = st.figs.get(a.id), f = r?.fig;
    if (!f?.bone || !a.show || r.model !== a.model) return null;
    if (!rigged(f)) return null;
    hook(a, f);
    // just set down, or newly posed: let the figure catch up before it is measured
    if (r.warped !== a.warped || !f.root.visible || (a.pose && r.s.pose !== a.pose && a.speed < 0.2)) st.syncActor?.(a, 1 / 60);
    if (!f.root.visible) return null;
    f.bone('eyes', _p);
    const out = [_p.x - f.root.position.x + a.p[0], _p.y - f.root.position.y + a.p[1], _p.z - f.root.position.z + a.p[2]];
    f.chain(f.B.head, _q, _e); _n.set(0, 0, 1).applyQuaternion(_q);
    out.yaw = a.yaw + Math.atan2(_n.x, _n.z);
    return out;
  };
  const hook = (a, f) => {
    if (hooked.has(f)) { hooked.get(f).a = a; return; }
    const H = { a, b: [0, 0, 0], apply: f.apply };
    hooked.set(f, H);
    f.apply = function (dt, s, fresh) { H.apply.call(this, dt, s, fresh); fit(this, H, dt, fresh); };
  };
  S.on(() => {
    g.aspect = Math.max(1.3, S.R.camera?.aspect || 16 / 9);
    for (const a of g.actors.values()) {
      if (!a.hands && !a.bend) continue;
      const f = st.figs.get(a.id)?.fig; if (rigged(f)) hook(a, f);
    }
  });
  g.aspect = Math.max(1.3, S.R.camera?.aspect || 16 / 9);
  S.end(() => { for (const [f] of hooked) delete f.apply; hooked.clear(); g.eyes = null; });

  function fit(f, H, dt, fresh) {
    const a = H.a, B = f.B, bn = f.bones;
    // upper body
    const want = a.bend || [0, 0, 0];
    for (let i = 0; i < 3; i++) H.b[i] = fresh ? want[i] || 0 : damp(H.b[i], want[i] || 0, T.bendPerSec, dt);
    const [fw, tw, sd] = H.b;
    if (Math.abs(fw) + Math.abs(tw) + Math.abs(sd) > 1e-3) {
      for (const [b, k] of [['spine', 0.25], ['chest', 0.35], ['upperChest', 0.4]]) bn[B[b]].quaternion.multiply(_q.setFromEuler(_e3.set(fw * k, tw * k, sd * k)));
      // eyes that hold a mark stay on it
      const keep = (f.lookW || 0) * 0.9;
      if (keep > 0.01) { bn[B.neck].quaternion.multiply(_q.setFromEuler(_e3.set(-fw * keep * 0.4, -tw * keep * 0.4, -sd * keep * 0.4))); bn[B.head].quaternion.multiply(_q.setFromEuler(_e3.set(-fw * keep * 0.6, -tw * keep * 0.6, -sd * keep * 0.6))); }
      if (f.ride?.wheel && f.curName === 'sitDrive') f.steer?.();
    }
    if (!a.hands) return;
    f.root.updateWorldMatrix(true, false); f.root.getWorldQuaternion(_inv).invert();
    for (const hand in a.hands) {
      const c = a.hands[hand], age = g.time - c.t0;
      c.w = c.off ? approach(c.w, 0, dt / Math.max(0.01, c.out)) : fresh && c.in <= 0.05 ? 1 : approach(c.w, 1, dt / Math.max(0.01, c.in));
      if (c.off && c.w <= 0) { delete a.hands[hand]; continue; }
      const w = smooth(c.w), sg = hand === 'L' ? 1 : -1;
      _p.set(c.at[0], c.at[1], c.at[2]);
      if (c.to) _p.lerp(_e.set(c.to[0], c.to[1], c.to[2]), smooth(age / c.over));
      _n.set(c.n[0], c.n[1], c.n[2]).normalize();
      let lift = 0.012;
      if (c.tap) { const ph = Math.max(0, age - c.in) * T.tapHz; if (ph < c.tap) lift += Math.abs(Math.sin(ph * Math.PI)) * T.tapM; }
      _p.addScaledVector(_n, lift);
      f.root.worldToLocal(_p).divideScalar(f.scale);
      _n.applyQuaternion(_inv).negate();
      _u.set(c.up[0], c.up[1], c.up[2]).applyQuaternion(_inv).normalize();
      _e.set(sg * 0.7, -1, -0.2).normalize();
      f.reachTo(hand, _p, w, _u, _n, _e);
      // fingers open against the surface
      const k = clamp(c.curl, 0, 1), set = (b, x, y, z) => { const o = bn[B[b + hand]]; if (o) o.quaternion.slerp(_q.setFromEuler(_e3.set(x, y, z, 'XYZ')), w); _e3.order = 'YXZ'; };
      set('index', 0, -sg * 0.06, -sg * k * 1.35); set('index2', 0, 0, -sg * k * 1.6); set('fingers', 0, sg * 0.05, -sg * k * 1.4); set('fingers2', 0, 0, -sg * k * 1.6);
      set('thumb', k * 0.4, sg * (k * 0.4 - 0.1), -sg * k * 0.4);
    }
  }
}
