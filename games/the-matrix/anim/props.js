// Precise contact between held props and the face: cups meet the lips, receivers span ear to mouth.
// Mixed into Animator. Runs after look-at, so contact holds in any posture and wherever the gaze goes.
import { clamp, lerp, smooth, qmul, qinvmul, qmulinv, qrot, qirot, qaxis, qslerp, qalign, qnorm, qbasis } from './math.js';
import { UCHEST, HEAD } from './skeleton.js';
import { TUNE as T } from './tuning.js';

// Landmarks of the reference head, relative to the head bone (metres).
export const REF_MOUTH = [0, 0.002, 0.118], REF_EAR = [0.084, 0.042, 0.003];

// Vessels, in metres: rim height above the grip, rim radius, how far the body sits off the grip and
// the turn of that offset from the palm toward the fingers. t0, t1: tilt toward the face in head space
// (radians) as the sip starts and ends. slant: how far the vessel leans along the fingers.
export const VESSELS = {
  glass_drink: { rim: 0.05, r: 0.036, off: 0.02, turn: 0, t0: 0.68, t1: 1.15, slant: 0.42 },
  mug: { rim: 0.05, r: 0.04, off: 0.09, turn: 0.8, t0: 0.65, t1: 1.1, slant: 0.3 },
  bottle: { rim: 0.205, r: 0.008, off: 0.02, turn: 0, t0: 1.2, t1: 1.5, slant: 0.42 },
};
// Telephone receiver: the cups sit `half` either side of the grip and `out` in front of it.
export const RECEIVER = { half: 0.087, out: 0.052 };

const GLASSES_MID = [0.06, 0, 0.02], IDENT = [0, 0, 0, 1];
const _q = new Float64Array(4), _q2 = new Float64Array(4), _q3 = new Float64Array(4), _h = new Float64Array(4);
const V3 = () => new Float64Array(3);
const _a = V3(), _b = V3(), _c = V3(), _u = V3(), _f = V3(), _g = V3(), _p = V3(), _e = V3();
const set = (v, x, y, z) => { v[0] = x; v[1] = y; v[2] = z; return v; };
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const cross = (o, a, b) => set(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
const perp = (v, n) => { const d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; return norm(set(v, v[0] - n[0] * d, v[1] - n[1] * d, v[2] - n[2] * d)); };
const PHONE = /phone/;

// Model frame whose +Y is `y` and whose +X leaves along `x`. Left-hand models are mirrored in X.
function frame(o, i, x, y) {
  const m = i ? 1 : -1; cross(_e, x, y);
  return qbasis(o, 0, x[0] * m, x[1] * m, x[2] * m, y[0], y[1], y[2], _e[0] * m, _e[1] * m, _e[2] * m);
}
// A receiver's handle crosses the palm on a slant, from the heel of the hand toward the index knuckle.
export const RECEIVER_SEAT = [1, -1].map((s, i) => { const y = norm([0.55 * s, 0, 0.835]), x = perp([0.2 * s, -1, 0], y); return frame(new Float64Array(4), i, x, y); });

// Mouth and left ear of this figure in head space.
export function faceMarks(fig, k, fit) {
  const mouth = [0, REF_MOUTH[1] * k + fit[0], REF_MOUTH[2] * k + fit[1]], ear = [REF_EAR[0] * k, REF_EAR[1] * k + fit[0], REF_EAR[2] * k];
  // cast figures carry measured landmarks in bind space; anchor them on the eye
  const F = fig.fit, E = fig.eyesB?.[0], eye = fig.rest?.eyeL;
  if (F?.mouth && F.ear && E && eye && fig.k > 0) {
    const at = v => [eye.x + (v.x - E.x) * fig.k, eye.y + (v.y - E.y) * fig.k, eye.z + (v.z - E.z) * fig.k];
    const m = at(F.mouth), e = at(F.ear);
    if (Math.abs(m[1] - mouth[1]) < 0.05 && Math.abs(m[2] - mouth[2]) < 0.05 && Math.abs(Math.abs(e[0]) - ear[0]) < 0.04) return { mouth: [0, m[1], m[2]], ear: [Math.abs(e[0]), e[1], e[2]] };
  }
  return { mouth, ear };
}

function unhook(st) { if (st.h && st.h.up === st.up) st.h.up = st.h.level; st.h = st.up = null; }

export const props = {
  // Bring the grip point of arm i to g with the hand turned to q and the elbow toward p.
  holdAt(P, i, g, q, w, p) {
    const sk = this.sk, L = sk.limbs[i], e = L.e * 3, u = L.u * 3, l = L.l * 3, G = i ? this.gripR : this.gripL;
    qslerp(_h, 0, sk.wq, L.e * 4, q, 0, w);
    qrot(_e, 0, _h, 0, G[0], G[1], G[2]);
    const mx = sk.wp[l] - sk.wp[u], my = sk.wp[l + 1] - sk.wp[u + 1], mz = sk.wp[l + 2] - sk.wp[u + 2], ml = Math.hypot(mx, my, mz) || 1, keep = (1 - w * 0.85) / ml;
    sk.ik(P, i, lerp(sk.wp[e], g[0] - _e[0], w), lerp(sk.wp[e + 1], g[1] - _e[1], w), lerp(sk.wp[e + 2], g[2] - _e[2], w), mx * keep + p[0] * w, my * keep + p[1] * w, mz * keep + p[2] * w, true, 1, 0.02);
    // share the roll with the forearm
    qnorm(qinvmul(_q3, 0, sk.wq, L.l * 4, _h, 0), 0);
    let tw = 2 * Math.atan2(_q3[0], _q3[3]); if (tw > Math.PI) tw -= 2 * Math.PI; else if (tw < -Math.PI) tw += 2 * Math.PI;
    qaxis(_q3, 0, 1, 0, 0, clamp(tw, -2.2, 2.2) * 0.6 * w); qmul(P.q, L.l * 4, P.q, L.l * 4, _q3, 0); sk.fkLimb(P, L);
    sk.setWorld(P, L.e, _h); sk.fkLimb(P, L);
  },

  fitProps(dt, a, P) {
    if (!T.fitProps || this.lod > 1 || this.gun || this.dead) { this.sipW = 0; this.recOn = 0; return; }
    const h = a.held, c = this.actClip, S = c?.m.sip;
    let tip = 0;
    if (S && this.layerW > 0.01) {
      const t = this.actT, i = this.actFlip ? 0 : 1, V = VESSELS[h?.[i ? 'handR' : 'handL']] || VESSELS.glass_drink;
      const w = smooth((t - S[0]) / (S[1] - S[0])) * (1 - smooth((t - S[2]) / (S[3] - S[2]))) * this.layerW;
      tip = smooth((t - S[0] + 0.2) / (S[1] - S[0] + 0.1)) * (1 - smooth((t - S[2] - 0.05) / (S[3] - S[2]))) * this.layerW;
      this.sipSide = i;
      if (tip > 0.001) this.sip(P, i, V, w, lerp(V.t0, V.t1, smooth((t - S[1]) / (S[2] - S[1]))));
    }
    // an interrupted sip lets the vessel settle back
    this.sipW = this.fresh || tip >= (this.sipW || 0) ? tip : Math.max(tip, this.sipW - dt / 0.2);

    const side = h?.handR === 'handset' ? 1 : h?.handL === 'handset' ? 0 : -1;
    if (side < 0) { this.recOn = 0; return; }
    const on = PHONE.test(this.baseName) || (this.seatOver && PHONE.test(this.seatOver.name)) || (c && PHONE.test(c.name)) || (this.upClip && this.upW > 0.01 && PHONE.test(this.upClip.name));
    this.recOn = this.fresh ? (on ? 1 : 0) : clamp((this.recOn || 0) + (on ? dt : -dt) / 0.25, 0, 1);
    if (this.recOn > 0) this.receiver(P, side, this.recOn);
  },

  sip(P, i, V, w, tilt) {
    const sk = this.sk, s = sk.limbs[i].s, M = this.marks.mouth, k = this.k, hq = HEAD * 4;
    // vessel axis in head space, leaning in a little from the drinking side
    norm(set(_u, -0.22 * s, Math.cos(tilt), -Math.sin(tilt)));
    // the lower edge of the rim rests on the lower lip
    perp(set(_c, 0, -1, -1), _u);
    for (let d = 0; d < 3; d++) _g[d] = M[d] - _c[d] * V.r - _u[d] * V.rim;
    sk.point(_g, 0, HEAD, _g[0], _g[1] - 0.006 * k, _g[2] + 0.008 * k);
    qrot(_u, 0, sk.wq, hq, _u[0], _u[1], _u[2]);
    // fingers carry on up and across from the forearm; the elbow rises as the vessel tips
    perp(qrot(_f, 0, sk.wq, hq, -0.5 * s, 0.85, 0.3), _u);
    const lift = smooth((tilt - 0.6) / 1.0);
    qrot(_p, 0, sk.wq, UCHEST * 4, (0.6 + 0.3 * lift) * s, -1 + 0.4 * lift, 0.1);
    // where the body of the vessel lies from the grip
    if (i) cross(_a, _u, _f); else cross(_a, _f, _u);
    if (V.turn) { const cs = Math.cos(V.turn), sn = Math.sin(V.turn); for (let d = 0; d < 3; d++) _a[d] = _a[d] * cs + _f[d] * sn; }
    for (let d = 0; d < 3; d++) _g[d] -= _a[d] * V.off;
    // the vessel's frame in the hand, so it keeps following the hand on the way up and down
    qalign(_q, 0, V.slant * s, 0, 1, s, 0, -V.slant, _u[0], _u[1], _u[2], _f[0], _f[1], _f[2]);
    qinvmul(this.sipSeat ||= new Float64Array(4), 0, _q, 0, frame(_q2, i, _a, _u), 0);
    if (w > 0.001) this.holdAt(P, i, _g, _q, w, _p);
  },

  receiver(P, i, on) {
    const sk = this.sk, L = sk.limbs[i], s = L.s, k = this.k, E = this.marks.ear, M = this.marks.mouth, G = i ? this.gripR : this.gripL, hq = HEAD * 4;
    // take over as the animated hand nears the ear
    sk.point(_a, 0, L.e, G[0], G[1], G[2]);
    sk.point(_b, 0, HEAD, E[0] * s * 1.25, E[1] - 0.05 * k, E[2] + 0.06 * k);
    const w = on * (1 - smooth((Math.hypot(_a[0] - _b[0], _a[1] - _b[1], _a[2] - _b[2]) / k - 0.07) / 0.16));
    if (w <= 0.001) return;
    // earpiece on the ear, mouthpiece beside the corner of the mouth
    set(_a, (E[0] + 0.006 * k) * s, E[1], E[2] + 0.004 * k);
    norm(set(_u, _a[0] - 0.05 * k * s, _a[1] - (M[1] - 0.012 * k), _a[2] - (M[2] + 0.02 * k)));
    perp(set(_c, -s, 0.1, -0.35), _u);
    for (let n = 0; n < 3; n++) _g[n] = _a[n] - _u[n] * RECEIVER.half - _c[n] * RECEIVER.out;
    sk.point(_g, 0, HEAD, _g[0], _g[1], _g[2]);
    qrot(_u, 0, sk.wq, hq, _u[0], _u[1], _u[2]); qrot(_c, 0, sk.wq, hq, _c[0], _c[1], _c[2]);
    qmulinv(_q, 0, frame(_q2, i, _c, _u), 0, RECEIVER_SEAT[i], 0);
    qrot(_p, 0, sk.wq, UCHEST * 4, 0.5 * s, -1, 0.4);
    this.holdAt(P, i, _g, _q, w, _p);
  },

  // Glasses carried to or from the face sit square between the hands.
  seatGlasses(st, obj, i) {
    const w = this.glassW || 0;
    if (w <= 0) { if (st.w > 0) { obj.position.set(0, 0, 0); obj.quaternion.set(0, 0, 0, 1); st.w = 0; } return; }
    st.w = w;
    const sk = this.sk, e = sk.limbs[i].e, sq = obj.parent.quaternion, sp = obj.parent.position, ip = obj.userData.inner.position, iq = obj.userData.inner.quaternion;
    // wanted frame of the model in the socket's frame
    _q[0] = sq.x; _q[1] = sq.y; _q[2] = sq.z; _q[3] = sq.w; qmul(_q2, 0, sk.wq, e * 4, _q, 0);
    qinvmul(_q3, 0, _q2, 0, sk.wq, HEAD * 4);
    sk.point(_a, 0, e, sp.x, sp.y, sp.z);
    const g = this.glassAt; qirot(_b, 0, _q2, 0, g[0] - _a[0], g[1] - _a[1], g[2] - _a[2]);
    // the model's bridge lies off its origin, mirrored in the left hand
    qrot(_c, 0, _q3, 0, GLASSES_MID[0] * (i ? 1 : -1), 0, GLASSES_MID[2]);
    _q[0] = iq.x; _q[1] = iq.y; _q[2] = iq.z; _q[3] = iq.w; qmulinv(_h, 0, _q3, 0, _q, 0);
    qrot(_f, 0, _h, 0, ip.x, ip.y, ip.z);
    qslerp(_q, 0, IDENT, 0, _h, 0, w);
    obj.quaternion.set(_q[0], _q[1], _q[2], _q[3]);
    obj.position.set((_b[0] - _c[0] - _f[0]) * w, (_b[1] - _c[1] - _f[1]) * w, (_b[2] - _c[2] - _f[2]) * w);
  },

  // Turn held models to suit these grips.
  seatProps() {
    const H = this.ctx.held; if (!H || !T.fitProps) return;
    for (let i = 0; i < 2; i++) {
      const e = H[i ? 'handR' : 'handL'], obj = e?.obj, ud = obj?.userData;
      if (!ud?.inner?.quaternion || !obj.parent?.quaternion) continue;
      const st = (this.seats ||= [{ q: new Float64Array(4), w: 0 }, { q: new Float64Array(4), w: 0 }])[i];
      const sq = obj.parent.quaternion;
      if (st.obj !== obj) {
        unhook(st); st.obj = obj; st.w = 0; st.hooked = false;
        if (e.id === 'handset' && ud.hold === 'fist') {
          const iq = ud.inner.quaternion;
          qinvmul(_q, 0, [sq.x, sq.y, sq.z, sq.w], 0, RECEIVER_SEAT[i], 0); qmulinv(_q, 0, _q, 0, [iq.x, iq.y, iq.z, iq.w], 0);
          obj.quaternion.set(_q[0], _q[1], _q[2], _q[3]);
        } else if (ud.hold === 'upright' && VESSELS[e.id]) st.hooked = this.hookVessel(obj, st);
      }
      if (e.id === 'glasses' && ud.hold === 'pinch') { this.seatGlasses(st, obj, i); continue; }
      if (!st.hooked) continue;
      st.w = this.sipSide === i && this.sipSeat ? this.sipW || 0 : 0;
      if (st.w > 0) { _q3[0] = sq.x; _q3[1] = sq.y; _q3[2] = sq.z; _q3[3] = sq.w; qinvmul(st.q, 0, _q3, 0, this.sipSeat, 0); }
    }
  },

  // Cast levels vessels every frame, after the animator has run; add the tilt of a sip behind that.
  hookVessel(obj, st) {
    const list = this.fig.held, h = Array.isArray(list) ? list.find(x => x?.obj === obj && typeof x.up === 'function') : null;
    if (!h) return false;
    const up = h.level || h.up, inner = obj.userData.inner, tmp = inner.quaternion.clone();
    h.level = up;
    st.h = h; st.up = h.up = () => { up(); if (st.w > 0 && st.obj === obj) inner.quaternion.slerp(tmp.set(st.q[0], st.q[1], st.q[2], st.q[3]), st.w); };
    return true;
  },
  unseatProps() { if (this.seats) for (const st of this.seats) { unhook(st); st.obj = null; } this.seats = null; },
};
