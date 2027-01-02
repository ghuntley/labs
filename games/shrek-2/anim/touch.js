// What touches what in each move. Each entry: { w(u, c), with(c), fn(K, phase, c) } run by contact.js.
import { clamp, lerp, smooth, damp } from '../core/math.js';
import { MOVES } from '../core/ids.js';
import { HANDLE, idleHold, idleBody, dine } from './handle.js';
import { V } from './skel.js';
import { mkHit, segDist } from './proxy.js';
import { UP, DOWN } from './contact.js';
import { ease, seg, sin } from './pose.js';
import { ANIM as T } from './tuning.js';

const L = 0, R = 1, side = k => (k ? -1 : 1);
const d1 = V(), d2 = V(), m1 = V(), m2 = V(), p1 = V(), p2 = V(), n1 = V(), f1 = V(), e1 = V(), e2 = V(), H = mkHit();

const span = (a, b, c0 = 0.8, c1 = 0.95) => (u, c) => ease(seg(u, a, b)) * (c.mv?.hold || c.mv?.loop ? 1 : 1 - ease(seg(u, c0, c1)));
const partner = c => (c.pair && c.me.reg.get(c.pair.o)) || null;
const toward = (p, out) => out.set(p.ux, 0, p.uz);
// Direction across the line between partners, toward my left.
const across = (p, out) => out.set(p.uz, 0, -p.ux);
const clock = c => (c.g?.time ?? c.t);

// A point both partners compute identically: between their chests.
function between(K, p, out, y, x = 0, f = 0.5) {
  const a = K.me, b = K.them;
  out.lerpVectors(p1.lerpVectors(a.lo, a.hi, 0.6), p2.lerpVectors(b.lo, b.hi, 0.6), f);
  out.y = y; return out.addScaledVector(across(p, e1), x);
}
// How far apart two trunks may stand for their hands to meet in the middle.
function span2(K, drop) {
  const A = K.B, B = K.them.B, k = K.them.k, arm = Math.min(A.arm, B.arm * k), side2 = Math.max(A.sh.x, B.sh.x * k);
  const r = arm * 0.92, f = Math.sqrt(Math.max(r * r * 0.15, r * r - (drop * arm) ** 2 - (side2 * 0.8) ** 2));
  return Math.max(0.05 * A.H, 2 * f - A.front - B.front * k);
}
// Shared height for joined hands.
const handY = (K, drop) => Math.min(K.me.hi.y, K.them.hi.y) - drop * (K.B.arm + K.them.B.arm * K.them.k) / 2;

// Rest a palm on top of the partner's shoulder on my side k.
function onShoulder(K, k, w, inward = 0.25, o) {
  const th = K.them, s = side(k);
  // Their shoulder opposite my left is their right.
  const b = s > 0 ? 'upperarm_r' : 'upperarm_l';
  th.joint(m1, b).lerp(th.hi, inward);
  th.X.near(m1.addScaledVector(th.up, th.B.armR * th.k * 3), H, th.torso);
  if (!H.c) return false;
  m2.copy(H.p); n1.copy(H.n).lerp(th.up, 0.4).normalize();
  if (K.reachOf(k, m2) > 0.95) return K.wrap(k, th, 0.8, s * 0.75, w, { f: th.up });
  f1.copy(th.fwd).negate().addScaledVector(th.left, s * 0.3);
  return K.palm(k, m2, n1, f1, w, o);
}

const hugHands = (K, c, w) => {
  const p = c.pair, th = K.them, dy = K.B.sh.y - (p.O.sh + p.y), tall = Math.abs(dy) > 0.03 * K.B.H ? dy > 0 : p.lead;
  // The taller goes over the shoulders, the other under the arms.
  const hi = tall ? 0.82 : 0.5;
  for (const k of [L, R]) {
    const s = side(k);
    e2.set(s, tall ? -0.1 : -0.8, 0).applyQuaternion(K.B.cq);
    K.wrap(k, th, hi + (k ? 0.08 : -0.04), s * 2.5, w, { pole: e2, rise: tall ? -0.1 : 0.35 });
  }
};

// Where two mouths meet.
function kissPoint(K, c, out) {
  const p = c.pair; K.theirLips(m2);
  if (!p.mutual) return out.copy(m2);
  out.lerpVectors(K.rawLips, m2, 0.5);
  // The taller partner gives more of the height.
  const lo = Math.min(K.rawLips.y, m2.y), hi = Math.max(K.rawLips.y, m2.y);
  out.y = lerp(lo, hi, 0.35);
  return out;
}

// Lips meet; noses need a little room.
const kissGap = K => T.kissGap * K.B.H + (K.me.nose + K.them.nose) * 0.2;

export const TOUCH = {
  hug: { w: span(0.2, 0.38, 0.78, 0.92), with: partner, fn(K, ph, c) {
    const p = c.pair;
    if (ph === 'body') { K.close(toward(p, d1), -T.hugPress * K.B.H, p.share, p.max); K.part(p, 0.5); return; }
    hugHands(K, c, 1);
  } },

  kiss: { w: span(0.15, 0.38, 0.78, 0.93), with: partner, fn(K, ph, c) {
    const p = c.pair, th = K.them;
    if (ph === 'body') {
      kissPoint(K, c, d2); toward(p, d1);
      d2.addScaledVector(d1, -kissGap(K) * (p.mutual ? 0.5 : 1));
      K.seek(d2, d1, { max: p.max, stiff: 0.05 });
      return;
    }
    if (p.lead) { K.wrap(L, th, 0.45, 1.9, 1, { rise: 0.2 }); if (!K.cup(R, th, 0.9, -0.35, 0.1, 1, { f: f1.copy(th.up).addScaledVector(th.fwd, -0.6) })) K.wrap(R, th, 0.6, -1.9); }
    else for (const k of [L, R]) onShoulder(K, k, 1, 0.3);
  } },

  dip_kiss: { w: span(0.06, 0.14, 0.8, 0.93), with: partner, fn(K, ph, c) {
    const p = c.pair, B = K.B, th = K.them, u = c.u, deep = ease(seg(u, 0.25, 0.42));
    if (ph === 'body') {
      if (deep < 0.01) { K.close(toward(p, d1), 0, p.share, p.max); return; }
      if (c.follow) {
        // The follower holds the agreed place, giving a little when the leader cannot reach.
        d2.subVectors(th.lips, K.rawLips); const miss = d2.length(), give = clamp((miss - kissGap(K)) * 0.5, 0, B.H * 0.06);
        if (miss > 1e-4) K.want.addScaledVector(d2, (give / miss) * deep);
        K.want.y = Math.min(0, K.want.y); K.rate = 5;
        return;
      }
      K.theirLips(d2); toward(p, d1); d2.addScaledVector(d1, -kissGap(K));
      K.seek(d2, d1, { max: B.H * 0.35, press: 0.03 * B.H, lat: 0.15, full: true, sink: 0.45 });
      K.want.multiplyScalar(deep); K.wantDrop *= deep; K.wantBend[0] *= deep; K.wantBend[1] *= deep;
      return;
    }
    if (deep < 0.5) { hugHands(K, c, 1 - deep * 2); return; }
    const w = deep * 2 - 1;
    if (c.follow) {
      if (!onShoulder(K, L, w, 0.35)) K.wrap(L, th, 0.8, 1.2, w);
      // The other hand holds on to the supporting arm.
      d2.copy(th.fwd).addScaledVector(UP, 0.5).normalize();
      th.limb('upperarm_l', 'forearm_l', 0.6, d2, th.B.armR, H);
      if (K.reachOf(R, H.p) < 1) K.palm(R, m2.copy(H.p), n1.copy(H.n), f1.copy(th.fwd).negate(), w);
      return;
    }
    // One arm cradles the back, the other holds the waist.
    e2.set(-1, -0.6, 0).applyQuaternion(B.cq);
    K.wrap(R, th, 0.7, 2.6, w, { abs: true, pole: e2, lim: 1.05 });
    K.wrap(L, th, 0.3, -1.9, w, { abs: true, lim: 1.05 });
  } },

  handshake: { w: span(0.1, 0.28, 0.72, 0.9), with: partner, fn(K, ph, c) {
    const p = c.pair;
    if (ph === 'body') { K.close(toward(p, d1), Math.min((K.B.arm + K.them.B.arm * K.them.k) * 0.4, span2(K, 0.45)), p.share, p.max); return; }
    const pump = sin(clock(c) * 14) * 0.02 * K.B.H;
    between(K, p, m1, handY(K, 0.45) + pump);
    // Right palms face each other across the line.
    across(p, n1); toward(p, f1); f1.y = -0.15;
    K.clasp(R, m1, n1, f1, 1);
  } },

  hold_hands: { with: partner, fn(K, ph, c) { hands(K, ph, c); } },
  hover: { with: c => (c.pair?.kind === 'hands' ? partner(c) : null), fn(K, ph, c) { hands(K, ph, c); } },

  dance_slow: { with: partner, fn(K, ph, c) {
    const p = c.pair, th = K.them;
    if (ph === 'body') { K.close(toward(p, d1), T.slowGap * (K.B.H + th.B.H * th.k) / 2, p.share, p.max); return; }
    for (const k of [L, R]) {
      if (p.lead) K.wrap(k, th, 0.4, side(k) * 2.0, 1, { rise: 0.1 });
      else onShoulder(K, k, 1, 0.35);
    }
  } },

  dance_ball: { with: partner, fn(K, ph, c) {
    const p = c.pair, th = K.them, B = K.B, out = p.lead ? L : R, inn = 1 - out, s = side(out);
    if (ph === 'body') { K.close(toward(p, d1), (B.arm + th.B.arm * th.k) * T.ballGap * (1 - Math.max(B.stout, th.B.stout) * 0.7), p.share, p.max, B.H * 0.06); return; }
    const arm = (B.arm + th.B.arm * th.k) / 2, wide = Math.max(B.sh.x, th.B.sh.x * th.k) + arm * 0.62;
    const y = (K.me.hi.y + th.hi.y) / 2 + sin(c.beat * Math.PI * 0.5) * arm * 0.04;
    between(K, p, m1, y, s * wide);
    toward(p, n1); f1.copy(UP).addScaledVector(across(p, e2), s * 0.5);
    e1.set(s * 0.8, -0.8, -0.2).applyQuaternion(B.cq);
    K.clasp(out, m1, n1, f1, 1, { pole: e1 });
    e2.set(-s, -0.3, 0).applyQuaternion(B.cq);
    if (p.lead) K.wrap(inn, th, 0.68, -s * 2.1, 1, { pole: e2, rise: 0.3 });
    else {
      // The follower's hand rests on the leader's upper arm.
      across(p, d2).multiplyScalar(-s).addScaledVector(UP, 0.8).normalize();
      th.limb('upperarm_r', 'forearm_r', 0.3, d2, th.B.armR, H);
      f1.copy(th.fwd).negate();
      if (K.reachOf(inn, H.p) > 0.95) { th.limb('upperarm_r', 'forearm_r', 0.8, d2, th.B.armR * 0.9, H); }
      if (K.reachOf(inn, H.p) > 0.95) K.wrap(inn, th, 0.75, -s * 0.8, 1, { f: th.up });
      else K.palm(inn, m2.copy(H.p), n1.copy(H.n), f1, 1, { pole: e2 });
    }
  } },

  // With something held between them, such as a roast, the authored reach stands.
  tug: { with: c => (c.pair?.kind === 'tug' && !thingNear(c.me.touch, c, (c.pair.d / c.B.H) * 0.8, 0.2, 0.9, 0.3) ? partner(c) : null), fn(K, ph, c) {
    if (ph === 'body') return;
    const p = c.pair, arm = (K.B.arm + K.them.B.arm * K.them.k) / 2;
    // Both pull on the same rhythm, one gaining as the other gives.
    const pull = sin(clock(c) * 6.4) * arm * 0.12 * (p.lead ? 1 : -1);
    for (const k of [L, R]) {
      const s = side(k);
      m1.fromArray(p.hands[k]).addScaledVector(toward(p, d1), -pull).addScaledVector(d1, (p.lead ? -1 : 1) * arm * 0.1);
      across(p, n1).multiplyScalar(-s); f1.copy(d1);
      K.clasp(k, m1, n1, f1, 1, { grip: true });
    }
  } },
};

function hands(K, ph, c) {
  const p = c.pair, B = K.B, th = K.them, arm = (B.arm + th.B.arm * th.k) / 2;
  if (p.beside) {
    // Walking side by side: only the inner hands join.
    if (ph === 'body') return;
    const k = p.ux > 0 ? L : R, s = side(k);
    m1.lerpVectors(K.me.lo, th.lo, 0.5); m1.y = Math.min(K.me.hi.y, th.hi.y) - arm * 0.85;
    n1.set(p.ux, 0, p.uz); f1.set(0, -1, 0.3);
    K.clasp(k, m1, n1, f1, 1, { pole: e1.set(s * 0.3, 0, -1) });
    return;
  }
  if (ph === 'body') { K.close(toward(p, d1), Math.min(Math.min(B.arm, th.B.arm * th.k) * 0.85, span2(K, 0.5) * 1.3), p.share, p.max); return; }
  const w = Math.min(B.sh.x, th.B.sh.x * th.k) * 0.95, y = handY(K, 0.5) + sin(clock(c) * 1.6) * arm * 0.02;
  for (const k of [L, R]) {
    const s = side(k);
    between(K, p, m1, y, s * w);
    // The leader's palms face up under the follower's.
    n1.set(0, p.lead ? 1 : -1, 0).addScaledVector(across(p, e2), -s * 0.5).normalize();
    toward(p, f1).addScaledVector(e2, -s * 0.3);
    K.clasp(k, m1, n1, f1, 1);
  }
}

// ---------------------------------------------------------------- handing over and patting
// Whoever stands in front within arm's reach.
function ahead(c, range, test) {
  const a = c.a, g = c.g; if (!g?.actors) return null;
  let best = null, bd = range * a.height;
  for (const o of g.actors.values()) {
    if (o === a || !o.visible || o.gone || o.mount || Math.abs(o.pos[1] - a.pos[1]) > a.height * 0.6) continue;
    const dx = o.pos[0] - a.pos[0], dz = o.pos[2] - a.pos[2], d = Math.hypot(dx, dz);
    if (d > bd || d < 1e-3 || (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / d < 0.6 || !test(o)) continue;
    const D = c.me.reg.get(o); if (D) { bd = d; best = D; }
  }
  return best;
}
const handOf = c => (!c.prop && c.propL ? L : R);
function pass(K, ph, c) {
  if (ph === 'body') return;
  const th = K.them, B = K.B, k = handOf(c), s = side(k);
  d1.subVectors(th.lo, K.me.lo); d1.y = 0; d1.normalize();
  // Meet halfway, on the giver's right.
  const giver = K.entry === TOUCH.give;
  m1.lerpVectors(K.me.hi, th.hi, 0.5); m1.y = handY(K, 0.4);
  m1.x += -d1.z * (giver ? 1 : -1) * B.sh.x * 0.3; m1.z += d1.x * (giver ? 1 : -1) * B.sh.x * 0.3;
  m1.y += (giver ? -1 : 1) * B.thick;
  K.within(k, m1, 1);
  n1.set(0, giver ? -1 : 1, 0);
  K.palm(k, m1, n1, f1.copy(d1), 1, { pole: e1.set(s * 0.5, -1, -0.2), grip: busy(c, k) });
}
const other = (name) => c => ahead(c, 1.1, o => o.rig === 'biped' && o.move?.name === name);
Object.assign(TOUCH, {
  give: { w: span(0.15, 0.4, 0.65, 0.9), with: other('take'), fn: pass },
  take: { w: span(0.15, 0.4, 0.55, 0.8), with: other('give'), fn: pass },
  pat: { w: span(0.1, 0.25, 0.75, 0.95), with: c => ahead(c, 0.9, o => o.height < c.a.height * 1.3), fn(K, ph, c) {
    const O = K.O, B = K.B, k = c.prop && !c.propL ? L : R;
    O.posed(); const list = O.D.F ? O.core : O.torso;
    const S0 = B.arms[k].a.p;
    // The top of whatever is nearest in front.
    O.near(m1.copy(S0).add(d1.set(0, -B.arm * 0.5, B.arm * 0.8)), H, list); if (!H.c) return;
    m1.lerpVectors(H.c.A, H.c.B, 0.5);
    O.exit(m1, d2.set(0, 1, -0.4).normalize(), B.H * 2, H, list); if (!H.c) return;
    if (ph === 'body') { const need = H.p.distanceTo(S0) - B.arm * 0.9; if (need > 0 && !c.upper) { K.wantBend[1] = clamp(need / B.torso, 0, 0.4); } return; }
    if (K.reachOf(k, H.p) > 1.2) return;
    m2.copy(H.p).addScaledVector(H.n, Math.abs(sin(c.u * (c.dur || 1) * 9)) * B.arm * 0.15);
    K.palm(k, m2, n1.copy(H.n), f1.set(0, -0.2, 1), 1, { curl: 0.15 });
  } },
});

// ---------------------------------------------------------------- carrying
const loadOf = c => { const D = c.loadOf && c.me.reg.get(c.loadOf); return D?.B ? D : null; };
const mountOf = c => { const on = c.a.mount?.on; return (on?.char && c.me.reg.get(on)) || null; };
const PARCEL = { sack: [0.3, 0.25], crate: [0.31, 0.28], suitcase: [0.35, 0.22], gift: [0.26, 0.22], cake: [0.3, 0.12], barrel: [0.3, 0.32], log: [0.3, 0.25] };

// Lowest surface of a body above a point, for hands that hold it up.
function under(who, at, out, list = who.torso) {
  who.X.exit(at, DOWN, who.B.H * who.k, out, list);
  if (!out.c) who.X.near(u1.copy(at).setY(at.y - who.B.H * 0.3 * who.k), out, list);
  return out;
}
const u1 = V();

function carry(K, ph, c) {
  if (ph === 'body') return;
  const B = K.B;
  if (!K.with) {
    if (c.load) { // something small cupped in both hands
      for (const k of [L, R]) { const s = side(k); m1.set(c.load[0] + s * B.palm * 0.7, c.load[1], c.load[2]); K.palm(k, m1, DOWN, f1.set(-s * 0.4, 0, 1), 1); }
      return;
    }
    // A parcel from a carrying challenge, or a stage prop held out in front.
    const pc = parcelOf(c); let w, h, d, y0;
    if (pc) {
      const P0 = PARCEL[pc.look] || PARCEL.sack, k0 = clamp(c.a.k || 1, 0.35, 6) / (c.life.sc || 1);
      c.life.local(pc.pos, loc); w = P0[0] * k0; h = P0[1] * 2 * k0; d = w; y0 = loc[1] - 0.25 * k0;
    } else {
      const th = thingNear(K, c, 0.45, 0.25, 0.85); if (!th) return;
      const k0 = (th.scale || 1) / (c.life.sc || 1); c.life.local(th.pos, loc);
      w = th.size3[0] * k0 / 2; h = th.size3[1] * k0; d = th.size3[2] * k0 / 2; y0 = loc[1];
    }
    const flat = h < w * 0.8;
    for (const k of [L, R]) {
      const s = side(k);
      if (flat) { m1.set(loc[0] + s * Math.min(w * 0.7, B.sh.x), y0, loc[2] - d * 0.2); n1.copy(DOWN); f1.set(-s * 0.2, 0, 1); }
      else { m1.set(loc[0] + s * w, y0 + h * 0.4, loc[2] - d * 0.3); n1.set(s, -0.3, 0).normalize(); f1.set(0, 0.2, 1); }
      if (K.reachOf(k, m1) > 1.25) continue;
      K.palm(k, K.within(k, m1, 1), n1, f1, 1, { pole: e1.set(s * 0.6, -1, -0.3) });
    }
    return;
  }
  const th = K.them, big = th.B.H * th.k > B.H * 0.55;
  if (big && Math.abs(th.up.y) < 0.8) {
    // Across the arms: one hand behind the back, one under the knees.
    const hk = th.up.x > 0 ? L : R, lk = 1 - hk;
    m1.lerpVectors(th.lo, th.hi, 0.6); under(th, m1, H);
    m2.copy(H.p); n1.copy(H.n).lerp(DOWN, 0.5).normalize();
    K.palm(hk, m2, n1, f1.set(0, 0.3, 1), 1, { pole: e1.set(side(hk) * 0.5, -1, -0.4) });
    // Under the nearer thigh, as close to the knee as the arm reaches.
    th.joint(p1, 'shin_l'); th.joint(p2, 'shin_r');
    const sfx = p1.z < p2.z ? '_l' : '_r';
    th.joint(p1, 'shin' + sfx); th.joint(e2, 'thigh' + sfx);
    for (let u = 0.8; u > -0.01; u -= 0.1) {
      th.limb('thigh' + sfx, 'shin' + sfx, u, DOWN, th.B.legR, H);
      // A hand sinks a little into what it holds up.
      m1.copy(H.p).addScaledVector(H.n, -H.r * 0.15);
      if (K.reachOf(lk, m1) < 0.92) break;
    }
    K.palm(lk, m1, DOWN, f1.set(side(lk) * -0.3, 0.2, 1), 1, { pole: e1.set(side(lk) * 0.5, -1, -0.4) });
    return;
  }
  // Held upright against the chest: hands round the sides and underneath.
  for (const k of [L, R]) {
    const s = side(k);
    m1.lerpVectors(th.lo, th.hi, 0.25); d1.set(s, -0.5, 0.3).normalize();
    th.X.exit(m1, d1, th.B.H * th.k, H, th.torso);
    if (!H.c) continue;
    K.palm(k, m2.copy(H.p), n1.copy(H.n), f1.set(-s * 0.5, 0.2, 1), 1, { pole: e1.set(s * 0.7, -1, -0.2) });
  }
}
const loc = [0, 0, 0];
// A loose stage prop in front of the body, between `lo` and `hi` of its height. Looked up a few times a second.
function thingNear(K, c, ahead, lo, hi, spread = 0.25) {
  const P = c.g?.props; if (!P?.size) return null;
  const st = (K.thing ||= { t: -9, th: null }), a = c.a;
  if (c.t - st.t > 0.3 || c.t < st.t || (st.th && !st.th.visible)) {
    st.t = c.t; st.th = null; let best = 0;
    for (const th of P.values()) {
      if (!th.temp || !th.visible || th.solid || !th.size3) continue;
      const sc = th.scale || 1, w = th.size3[0] * sc; if (w > a.height * 1.2 || w < a.height * 0.1) continue;
      c.life.local(th.pos, loc); const H0 = K.B.H;
      if (Math.abs(loc[0]) > H0 * spread || loc[1] < H0 * lo || loc[1] > H0 * hi || loc[2] < H0 * 0.08 || loc[2] > H0 * ahead) continue;
      if (w > best) { best = w; st.th = th; }
    }
  }
  return st.th;
}
function parcelOf(c) {
  const g = c.g, P = g?.play; if (!P?.carrying || c.a !== g.player) return null;
  for (const q of P.parcels || []) if (Math.hypot(q.pos[0] - c.a.pos[0], q.pos[2] - c.a.pos[2]) < 1.5 * (c.a.k || 1) && q.pos[1] > c.a.pos[1] + c.a.height * 0.3) return q;
  return null;
}

// ---------------------------------------------------------------- riding
function ride(K, ph, c) {
  const B = K.B, O = K.O, M = K.with, F = M.F;
  if (!F) return;
  if (ph === 'body') return;
  O.posed();
  // The barrel under the rider, from every capsule of the mount's volume that reaches this far along it.
  const z0 = B.legs[0].a.p.z, span = B.legs[0].l1 * 0.4;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, near = null, nd = Infinity;
  for (const q of O.torso) {
    const r = Math.max(q.r, q.r2), lo = Math.min(q.A.z, q.B.z) - r, hi = Math.max(q.A.z, q.B.z) + r;
    const d = Math.max(lo - (z0 + span), z0 - hi, 0);
    if (d < nd) { nd = d; near = q; }
    if (d > 0) continue;
    // Only the part of a long capsule that lies under the rider.
    for (let i = 0; i <= 4; i++) {
      const u = i / 4, z = lerp(q.A.z, q.B.z, u), rr = lerp(q.r, q.r2, u), off = Math.max(z0 - z, z - z0 - span, 0);
      if (off >= rr) continue;
      const w = Math.sqrt(rr * rr - off * off), x = lerp(q.A.x, q.B.x, u), y = lerp(q.A.y, q.B.y, u);
      x0 = Math.min(x0, x - w); x1 = Math.max(x1, x + w); y0 = Math.min(y0, y - w); y1 = Math.max(y1, y + w);
    }
  }
  if (!near) return;
  if (x0 > x1) { const r = (near.r + near.r2) / 2; m1.lerpVectors(near.A, near.B, 0.5); x0 = m1.x - r; x1 = m1.x + r; y0 = m1.y - r; y1 = m1.y + r; }
  const g = (x1 - x0) / 2, gh = (y1 - y0) / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const X = K.D.proxy; X.posed();
  // Legs drape round it: the knee just outside the flank, the shin hanging below.
  for (const k of [L, R]) {
    const s = side(k), Lg = B.legs[k], hip = Lg.a.p, fz = Lg.l1 * 0.4, l1 = Math.sqrt(Lg.l1 * Lg.l1 - fz * fz), len = Lg.l2 * 0.97;
    const th = X.on[Lg.a.n]?.[0], sh = X.on[Lg.b.n]?.[0];
    const rt = th ? (th.r + th.r2) / 2 : B.legR * 0.875, rs = sh ? (sh.r + sh.r2) / 2 : B.legR * 0.61;
    const pad = Math.max(rt, B.legR * 0.85), press = B.legR * 0.3;
    const gap = (a, b, r) => { let m = Infinity; for (const q of O.torso) m = Math.min(m, segDist(a, b, q.A, q.B) - r - (q.r + q.r2) / 2); return m; };
    let a = 0.4;
    for (; a < 1.6; a += 0.05) if (Math.hypot(cx + s * Math.sin(a) * (g + pad) - hip.x, cy + Math.cos(a) * (gh + pad) - hip.y) >= l1) break;
    // Angle of the thigh out from straight down.
    const base = Math.atan2(Math.max(0.01, (cx + s * Math.sin(a) * (g + pad) - hip.x) * s), hip.y - (cy + Math.cos(a) * (gh + pad)));
    const drape = ang => {
      p1.set(hip.x + s * Math.sin(ang) * l1, hip.y - Math.cos(ang) * l1, hip.z + fz);
      // Shin: down and slightly back, clear of the flank.
      p2.set(cx + s * Math.max(Math.abs(p1.x - cx) * 0.95, (g + pad) * 0.92), p1.y - len, p1.z - Lg.l2 * 0.12);
      p2.sub(p1).setLength(len).add(p1);
    };
    // Open the hip further while the thigh still sinks into the barrel. Its root always sits in the saddle.
    let open = 0;
    for (; open < 0.6; open += 0.05) { drape(base + open); if (gap(m1.lerpVectors(hip, p1, 0.4), p1, rt) > -press) break; }
    const st = (K.splay ||= [0, 0]);
    st[k] = K.fresh || K.w < 0.05 ? open : damp(st[k], open, 8, K.dt);
    drape(base + st[k]);
    for (let i = 0; i < 6 && gap(p1, p2, rs) < -press; i++) { p2.x += s * B.legR * 0.3; p2.sub(p1).setLength(len).add(p1); }
    e1.subVectors(p2, hip).normalize(); d2.subVectors(p1, hip); e1.multiplyScalar(d2.dot(e1)); e1.subVectors(d2, e1).normalize();
    K.leg(k, p2, e1);
  }
  // Hands: on the withers, or round the rider in front.
  const front = c.a.mount.seat === 'saddle2' ? frontRider(c) : null;
  if (front && !front.life.fresh) {
    K.O2 ||= new K.O.constructor(); K.them2 ||= new K.them.constructor();
    const th = K.them2.other(K.O2.set(K.D, front));
    for (const k of [L, R]) if (!busy(c, k)) K.wrap(k, th, 0.35, side(k) * 2.2, 1, { rise: 0 });
    return;
  }
  for (const k of [L, R]) {
    if (busy(c, k)) continue;
    const s = side(k), gal = c.pose === 'ride_gallop' ? 1 : 0;
    // Reins held just above the withers, following the mount's stride.
    const nk = F.S.j.neck; O.to(m1, nk.p);
    const S0 = B.arms[k].a.p;
    m1.set(cx + s * Math.min(g * 0.4, B.sh.x * 0.6), Math.max(cy + gh, m1.y) + B.armR * 1.6, Math.min(m1.z - g * 0.2, S0.z + B.arm * (0.55 + gal * 0.15)));
    m1.y = Math.max(m1.y, S0.y - B.arm * 0.62);
    d1.subVectors(m1, S0); const far = d1.length(), max = B.arm * 0.88;
    if (far > max) m1.copy(S0).addScaledVector(d1, max / far);
    K.palm(k, m1, n1.set(s, 0.3, 0).normalize(), f1.set(-s * 0.2, -0.2, 1), free(K, c, k), { grip: true, pole: e1.set(s * 0.5, -0.6, -0.6) });
  }
}
const busy = (c, k) => !!(k ? c.prop : c.propL);
function frontRider(c) {
  for (const o of c.g?.actors?.values() || []) if (o !== c.a && o.mount?.on === c.a.mount.on && o.mount.seat === 'saddle') { const D = c.me.reg.get(o); return D?.B ? D : null; }
  return null;
}

// ---------------------------------------------------------------- sitting
// Palms on the thighs.
function lap(K, c, k, u = 0.6, w = 1, out = 0.5) {
  const B = K.B, sfx = k ? '_r' : '_l', s = side(k);
  const t0 = 'thigh' + sfx, t1 = 'shin' + sfx, X = K.D.proxy; X.posed();
  K.me.joint(p1, t0); K.me.joint(p2, t1);
  f1.subVectors(p2, p1).normalize();
  // A round belly covers the upper lap.
  u = Math.min(0.9, u + B.stout * 0.25);
  d1.set(s * (0.25 + B.stout * 0.2), 1, 0).normalize();
  K.me.limb(t0, t1, u, d1, B.legR * lerp(1, 0.75, u), H, X.legs);
  // Short arms rest nearer the hip.
  for (let i = 0; i < 5 && K.reachOf(k, H.p) > 0.95; i++) { u -= 0.1; K.me.limb(t0, t1, u, d1, B.legR * lerp(1, 0.75, u), H, X.legs); }
  m1.copy(H.p); n1.copy(H.n);
  // Cloth lies over the lap, far closer than a skirt stands off a standing leg.
  let cloth = B.skirt ? B.legR * 0.15 : 0;
  if (X.skirts.length) {
    X.exit(m2.copy(m1).addScaledVector(d1, -H.r), d1, B.leg * 1.5, H, X.skirts);
    if (H.c) cloth = clamp((H.d - m1.distanceTo(m2)) * 0.25, 0, B.H * T.lapCloth);
  }
  f1.x -= s * 0.25;
  return K.palm(k, m1, n1, f1, w * free(K, c, k), { pole: e1.set(s * out, -0.3, -1), lift: cloth });
}
// How free a hand is of gestures.
const free = (K, c, k) => (busy(c, k) ? 0 : (1 - clamp(K.D.act.took[k] * 1.6)) * (1 - (K.over || 0)));

// A table top in front of a seated body, if the scenery has one.
function tableOf(K, c) {
  const W = c.ctx?.world, B = K.B; if (!W?.ground) return null;
  const st = (K.table ||= { t: -9, y: null, z: 0 });
  if (c.t - st.t > 1 || c.t < st.t) {
    st.t = c.t; st.y = null;
    const r = K.D.fig.root.position, sc = c.life.sc || 1, yaw = c.a.yaw;
    for (let f = 0.1; f < 1.3; f += 0.1) {
      const z = B.front + B.arm * f, x = r.x + Math.sin(yaw) * z * sc, wz = r.z + Math.cos(yaw) * z * sc, top = r.y + (K.me.hi.y) * sc;
      const gr = W.ground(x, top, wz, 0.05); if (!gr?.solid) continue;
      const y = (gr.y - r.y) / sc;
      // Rest the palms a little way in from the edge.
      if (y > c.seat + B.torso * 0.25 && y < K.me.hi.y - B.torso * 0.1) { st.y = y; st.z = Math.max(z + B.palm * 1.3, B.front + B.arm * 0.35); break; }
    }
  }
  return st.y === null ? null : st;
}

Object.assign(TOUCH, {
  carry_person: { with: loadOf, any: true, keep: true, fn: carry },
  carry: { with: loadOf, any: true, fn: carry },
  _lift: { with: c => { const D = c.g?.play?.held && c.me.reg.get(c.g.play.held); return D?.B ? D : null; }, fn(K, ph) {
    if (ph === 'body') return;
    const th = K.them;
    for (const k of [L, R]) {
      const s = side(k); m1.lerpVectors(th.lo, th.hi, 0.5);
      m2.lerpVectors(th.lo, th.hi, clamp(0.5 + ((K.B.sh.x * s * 1.1 - m1.x) * th.up.x) / Math.max(0.1, th.lo.distanceTo(th.hi)), -0.2, 1.1));
      under(th, m2, H); if (!H.c) continue;
      K.palm(k, p1.copy(H.p), n1.copy(H.n).lerp(DOWN, 0.6).normalize(), f1.set(0, 0, 1), 1, { pole: e1.set(s, 0, 0) });
    }
  } },
  carried: { with: c => { const D = mountOf(c); return D?.B ? D : null; }, fn(K, ph, c) {
    if (ph === 'body') return;
    const th = K.them, B = K.B; if (th.B.H * th.k > B.H * 1.8) return;
    // The inner arm goes round the carrier's shoulders, the outer rests in the lap.
    const inner = B.arms[R].a.p.z < B.arms[L].a.p.z ? R : L, sh = K.me.up.x > 0 ? 'upperarm_l' : 'upperarm_r';
    // Beside the carrier's neck, or failing that on their chest.
    th.joint(m1, sh).lerp(th.hi, 0.5).addScaledVector(th.up, th.B.armR * th.k * 1.5).addScaledVector(th.fwd, th.B.armR * th.k);
    th.X.near(m1, H, th.torso);
    if (H.c && K.reachOf(inner, H.p) > 0.95) { m1.copy(B.arms[inner].a.p).lerp(th.hi, 0.6); th.X.near(m1, H, th.torso); }
    if (H.c && K.reachOf(inner, H.p) < 1.05) K.palm(inner, m2.copy(H.p), n1.copy(H.n), f1.copy(th.fwd).negate().addScaledVector(th.up, 0.5), 1, { pole: e1.set(0, -1, 0) });
    else lap(K, c, inner, 0.4);
    lap(K, c, 1 - inner, 0.45);
  } },
  ride: { with: c => { const D = mountOf(c); return D?.F ? D : null; }, keep: true, fn: ride },
  ride_shoulder: { with: c => { const D = mountOf(c); return D?.B && /shoulder/.test(c.a.mount.seat) && D.a.height < c.a.height * 5 ? D : null; }, fn(K, ph, c) {
    if (ph === 'body') return;
    const th = K.them, inner = c.a.mount.seat === 'shoulder_r' ? L : R;
    if (!K.cup(inner, th, inner ? 0.8 : -0.8, 0.6, -0.2, free(K, c, inner), { f: UP, lim: 1.2 })) lap(K, c, inner);
    lap(K, c, 1 - inner);
  } },
  sit: { fn(K, ph, c) { if (ph === 'hands') { lap(K, c, L); lap(K, c, R, 0.55); } } },
  sit_table: { fn(K, ph, c) {
    if (ph === 'body') return;
    const t = tableOf(K, c); if (!t) return;
    for (const k of [L, R]) { const s = side(k); K.within(k, m1.set(s * K.B.sh.x * 0.9, t.y, t.z), 1); K.palm(k, m1, UP, f1.set(-s * 0.3, 0, 1), free(K, c, k), { pole: e1.set(s * 0.7, -0.6, -0.2) }); }
  } },
  sit_floor: { fn(K, ph, c) {
    if (ph === 'body') return;
    const B = K.B;
    if (B.stout > 0.4 || c.st.lead === 0) { lap(K, c, L, 0.8); lap(K, c, R, 0.8); return; }
    for (const k of [L, R]) { const s = side(k); B.palmOf(m1, k); m1.y = (c.mounted ? 0 : c.seat); if (K.reachOf(k, m1) < 1.05) K.palm(k, m1, UP, f1.set(s * 0.4, 0, -1), free(K, c, k), { pole: e1.set(s * 0.3, 0, -1) }); }
  } },
  kneel: { fn(K, ph, c) { if (ph === 'hands') lap(K, c, L, 0.8, 1, 0.5); } },
});
TOUCH.ride_gallop = TOUCH.ride;
TOUCH.sit_eat = { fn(K, ph, c) { if (ph === 'hands') { const t = tableOf(K, c); if (t) K.palm(L, m1.set(K.B.sh.x * 0.9, t.y, t.z), UP, f1.set(-0.3, 0, 1), free(K, c, L)); if ((K.over || 0) < 0.5) dine(K, c, t); } } };

// ---------------------------------------------------------------- choosing
for (const n in HANDLE) { HANDLE[n].info = MOVES[n]; TOUCH[n] = HANDLE[n]; }
const run = (K, ph) => K.entry.fn(K, ph, K.D.c);
const usable = (E, c) => (E && (!E.ok || E.ok(c)) ? E : null);
// Pick the contact for this frame.
export function choose(D, base, M, mv, load) {
  const K = D.touch, c = D.c;
  let E = null, u = 0.5, fromMove = false, over = 0;
  const mine = M && usable(TOUCH[M.name], c), under = usable(TOUCH[base.name], c);
  if (load === 2) E = TOUCH._lift;
  else if (mine) { E = mine; u = c.u; fromMove = true; }
  else if (load === 1) E = TOUCH.carry_person;
  else if (under && (!M || under.keep || M.soft || HEADONLY.has(M.name))) { E = under; if (M && !HEADONLY.has(M.name)) over = 1; }
  else if (!M || HEADONLY.has(M.name)) E = idleHold(c, base) || idleBody(c, base);
  K.over = D.life.fresh ? over : damp(K.over || 0, over, over ? 20 : 8, c.dt);
  K.fid = D.fidget ? ease(D.fu / 0.25) * (1 - ease((D.fu - 0.7) / 0.3)) * D.fidgetW : 0;
  K.release = M?.strike ? 45 : 12;
  if (!E) return K.begin(null, 0, null);
  let who = null;
  if (E.with) {
    who = E.with(c);
    if (who?.life.fresh || (!who && !E.any)) return K.begin(null, 0, null);
  }
  const w = (E.w ? E.w(u, c) : 1) * (fromMove ? 1 : smooth(D.bfade));
  if (E !== K.entry) { K.sought = null; K.table = null; K.thing = null; }
  K.entry = E;
  if (w <= 0.001) return K.begin(null, 0, null);
  K.begin(run, w, who);
}
const HEADONLY = new Set(['nod', 'shake_head', 'look_around', 'sniff', 'sigh']);
