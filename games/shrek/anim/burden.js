// Carrying one another. The carrier plans where each body it bears will lie and wraps its arms round that;
// the borne body then settles onto the carrier's real surface. Kinds of hold are chosen in body.js.
import * as THREE from '../vendor/three.module.min.js';
import { B, ARM, LEG, Pose, euler } from './pose.js';
import { guide, loosen } from './drape.js';
import { clamp, sm, mix } from './poser.js';
import { PUPPETS } from './contact.js';
import { measureHull, measureBarrel } from './shape.js';

export const BURDEN = {
  liftSec: 0.45, dropSec: 0.4, liftArc: 0.25,       // swinging up onto the hold and down again
  giveUpM: 4,                                       // fetched from further than this, bodies just appear
  // over a shoulder
  seatOut: 1.0,                                     // across the shoulder, in shares of the carrier's half shoulder width
  seatBack: -0.05, seatSink: 0.3,                    // hips behind and below the top of the shoulder, in the borne body's torso lengths and depths
  pelvisRad: 1.8, propRad: 1.15, slumpRad: 2.4,     // pitch of the pelvis, and of the chest when propped up or hanging
  splayRad: 0.2,                                   // the borne body angles inward across the carrier's back
  leanRad: 0.1, tiltRad: 0.07,                      // the carrier leans into the load and away from it
  jolt: 0.05, joltK: 90, joltDamp: 9,               // the load bounces with each step
  // overhead
  aloftReach: 0.82,
  // under an arm
  tuckDrop: 0.7, tuckPitchRad: -0.1, tuckSqueeze: 0.9,
};

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4();
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), pole = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = M4(), m2 = M4();
const S_ = Math.sin;
const spaceOf = p => p.bones[0].parent || p.fig.root;
const ease = (x, y, r, dt, snap) => (snap ? y : x + (y - x) * (1 - Math.exp(-r * dt)));
const keyOf = fig => (fig.def?.model ? `${fig.def.model}|${fig.meshes?.length}` : null);
const hullOf = p => (p.hull ||= measureHull(p.fig, p.S, keyOf(p)));
const sideName = s => (s > 0 ? 'L' : 'R');

// A point given in a skeleton's bind space, carried by bone i into its current pose.
const onBone = (out, S, i, x, y, z) => S.point(out, i, x - S.J[i].x, y - S.J[i].y, z - S.J[i].z);
const trunkBone = (S, y) => (y > S.J[B.chest2].y - S.torso * 0.05 ? B.chest2 : y > S.J[B.chest].y - S.torso * 0.1 ? B.chest : y > S.J[B.spine].y ? B.spine : 0);
// The front or back of a posed trunk at bind (x, y), pushed `pad` outward.
function skin(out, p, x, y, front, pad = 0) {
  const H = hullOf(p), S = p.S, yy = clamp(y, H.y0, H.top(x) - S.arm * 0.04), xx = clamp(x, -S.shoulder * 0.8, S.shoulder * 0.8);
  return onBone(out, S, trunkBone(S, yy), x, yy, front ? H.front(xx, yy) + pad : H.back(xx, yy) - pad);
}
// Lay a palm on a point. f and n in model space.
function palm(p, O, s, at, f, n, g = 0.4, e = [0.7, -1, -0.2], w = 1) {
  const P = p.poser.begin(O, p.c), d = s === 'L' ? 1 : -1; P.dirty = false;
  P.to(s, at, { f: [f[0] * d, f[1], f[2]], n: [n[0] * d, n[1], n[2]], g, e, w });
}
function legTo(S, O, s, at, knee, pitch = 0.6) {
  S.reach(O, 'leg' + s, at, knee); const ft = LEG[s][2];
  euler(O.q[ft], pitch, 0, 0); O.q[ft + 1].identity(); S.chain(O, ft, 2);
}

// ------------------------------------------------------------------ the carrier
const plans = new WeakMap();   // borne actor -> plan

// Which of the carrier's hands are taken.
export function handsTaken(a) {
  let m = 0;
  for (const b of a.borne || []) { const h = b.mount; if (!h || b.gone || !b.visible) continue; m |= h.hold === 'aloft' || h.hold === 'arms' ? 3 : h.side > 0 ? 1 : 2; }
  return m;
}

function barrelOf(fig, b) {
  const k = (fig.root.scale.x || 1);
  let M = fig.barrel; if (M === undefined && fig.bones?.hips) M = fig.barrel = measureBarrel(fig, keyOf(fig));
  M ||= { w: b.r * 0.55 / k, up: b.r * 0.4 / k, down: b.r * 0.7 / k, len: b.r * 1.3 / k };
  return { w: M.w * k, up: M.up * k, down: M.down * k, len: M.len * k };
}

// Bend the carrier under its loads and take hold of them. Runs late in the carrier's update.
export function bear(p, O, a, dt, ctx, scale, snap) {
  const list = a.borne; if (!list?.length) return;
  const S = p.S, F = BURDEN;
  for (const b of list) {
    const m = b.mount; if (!m || m.on !== a || b.gone || !b.visible) continue;
    let L = plans.get(b);
    if (!L || L.m !== m) {
      const far = Math.hypot(m.from[0] - a.pos[0], m.from[2] - a.pos[2]);
      L = { m, kind: m.hold, side: m.side, u: snap || far > F.giveUpM || (m.t || 0) > 0.5 ? 1 : 0, jolt: 0, jv: 0, lastY: null, hip: V(), rot: Q(), grip: [V(), V()], knee: [V(), V()], foot: [V(), V()], t: 0, fight: 0, up: 1, from: V().fromArray(m.from) };
      plans.set(b, L);
      if (L.u < 1) p.dipV -= 0.8;
    }
    L.t += dt; L.u = Math.min(1, L.u + dt / F.liftSec); L.by = p;
    const w = sm(0, 1, L.u), R = PUPPETS.get(b), fig = ctx.figure?.(b);
    if (b.info.rig === 'biped' && !R) { L.ok = false; continue; }
    if (b.info.rig !== 'biped' && !fig) { L.ok = false; continue; }
    L.ok = true;
    const r = (fig?.root.scale.x || 1) / scale;   // borne metres to carrier metres
    L.r = r;

    // The load lags each footfall.
    const y = S.P[B.chest2].y;
    if (L.lastY !== null && dt > 0) {
      const acc = clamp((y - L.lastY) / dt, -3, 3) - (L.vy || 0); L.vy = clamp((y - L.lastY) / dt, -3, 3);
      L.jv -= acc * 0.5;
      const n = Math.ceil(dt / 0.017), h = dt / n;
      for (let i = 0; i < n; i++) { L.jv += (-L.jolt * F.joltK - L.jv * F.joltDamp) * h; L.jolt += L.jv * h; }
      L.jolt = clamp(L.jolt, -F.jolt, F.jolt);
    }
    L.lastY = y;

    const clip = b.act?.clip || '', angry = /angry|shout|annoyed|effort/.test(b.face) || /shouting|furious|angry/.test(b.line?.mood || '');
    const fight = /struggle|held_back|tantrum/.test(clip) || /struggle/.test(b.stance) ? 1 : angry && b.line ? 0.55 : angry ? 0.25 : 0;
    L.fight = ease(L.fight, fight, 5, dt, snap || L.t < 0.05);
    const run = sm(3, 5.5, p.speed / S.stride);
    // Propped up to complain; hanging when hauled at a run or out cold.
    const out = b.up === false || /sleep|knocked_out/.test(b.stance) || b.face === 'sleep';
    L.up = ease(L.up, out ? 0 : b.line || fight > 0.6 ? 1 : mix(0.85, 0.5, run), 3, dt, snap || L.t < 0.05);

    if (L.kind === 'over') bearOver(p, O, L, R, w);
    else if (L.kind === 'aloft') bearAloft(p, O, L, R, fig, b, w, scale);
    else bearBeast(p, O, L, fig, b, w, scale);
  }
}

function bearOver(p, O, L, R, w) {
  const S = p.S, T = R.S, F = BURDEN, s = L.side, r = L.r, H = hullOf(p), hand = sideName(s);
  // Lean into the load, tip away from it and keep the head clear.
  const lean = F.leanRad * w, tilt = F.tiltRad * s * w;
  O.add(B.spine, lean * 0.5, 0, tilt * 0.5).add(B.chest, lean * 0.5, 0, tilt * 0.5);
  O.add(B.neck, 0, 0, tilt).add(B.head, -lean * 0.5, -s * 0.12 * w, tilt * 1.2);
  S.fk(O);

  const torso = T.torso * r, depth = T.front * r, half = Math.max(T.wide, T.shoulder) * r;
  const armY = S.J[B.armL].y, az = S.J[B.armL].z;
  const x = s * Math.max(S.shoulder * F.seatOut, S.headR + half * 0.6), top = Math.min(H.top(x), armY + S.armR * 1.2);
  const z = az - F.seatBack * torso;
  onBone(L.hip, S, B.chest2, x, top + depth * (1 - F.seatSink) + L.jolt * 0.3, z);
  // The frame the borne body lies in: facing back, angled in across the carrier's back.
  euler(q1, 0, Math.PI + s * F.splayRad * 0.5, 0);
  L.rot.copy(S.W[B.chest2]).slerp(q2.identity(), 0.35).multiply(q1);

  // Legs hang down the chest, knees just past its front.
  const leg = T.leg * r, l1 = T.thigh * r, l2 = T.shin * r, pad = (T.skirt ? 0.12 : 0.1) * leg;
  const t = L.t, kick = L.fight;
  for (let i = 0; i < 2; i++) {
    // i = 0 is the borne body's left leg, which lies on the carrier's right.
    const lx = (i ? 1 : -1) * T.stance * r * 0.9, ph = t * 11 + i * Math.PI;
    const kx = x * 0.95 + lx, hip = v1.set(L.hip.x + lx, L.hip.y, L.hip.z);
    // The knee comes to rest on the chest a thigh's length from the hip; the shin follows the belly down.
    let ky = top - leg * 0.2;
    for (let n = 0; n < 24; n++) { skin(L.knee[i], p, kx, ky, true, pad); if (L.knee[i].distanceTo(hip) > l1 * 0.97) break; ky -= leg * 0.04; }
    L.knee[i].sub(hip).setLength(l1).add(hip);
    const fy = ky - l2 * 0.95;
    skin(L.foot[i], p, kx + lx * 0.2, fy, true, pad * 1.1); L.foot[i].sub(L.knee[i]).setLength(l2 * 0.99).add(L.knee[i]);
    if (i === (s < 0 ? 1 : 0)) L.grip[0].lerpVectors(L.knee[i], L.foot[i], 0.3);
    const sw = (0.5 + 0.5 * S_(ph)) * kick * 0.25 * leg + S_(t * 2 + i) * 0.01 * leg + Math.max(0, L.jolt) * 2;
    L.foot[i].z += sw; L.foot[i].y += sw * 0.5;
  }
  // The carrier's forearm lies across the legs.
  L.grip[0].x += s * T.stance * r * 0.5; L.grip[0].z += (T.skirt ? 0.2 * leg : pad) + S.palm * 0.4;
  palm(p, O, hand, L.grip[0], [-s * 0.8, 0.5, 0.1], [s * 0.15, 0.1, -1], 0.45, [1, -0.7, 0.2], w);
  }

function bearAloft(p, O, L, R, fig, b, w, scale) {
  const S = p.S, F = BURDEN, t = L.t;
  O.add(B.spine, -0.06 * w).add(B.chest, -0.05 * w).add(B.head, -0.12 * w); S.fk(O);
  const cx = (S.P[B.armL].x + S.P[B.armR].x) / 2, cy = (S.P[B.armL].y + S.P[B.armR].y) / 2, cz = (S.P[B.armL].z + S.P[B.armR].z) / 2;
  const crown = (S.shape ? S.shape.top - S.J[B.head].y : S.headR * 1.6) + S.P[B.head].y;
  const half = Math.max(S.shoulder * 0.8, S.arm * 0.4);
  const y = Math.max(crown + S.palm * 0.6, cy + S.arm * F.aloftReach) + L.jolt + S_(t * 3) * 0.01 * S.arm;
  const z = cz + S.arm * 0.12;
  L.turn = L.m.yaw || Math.PI / 2;
  if (R) {
    const T = R.S, r = L.r, span = Math.min(half, T.torso * r * 0.6);
    // Lying across both palms, face up: one hand under the back, one under the seat.
    const dir = Math.sin(L.turn) >= 0 ? 1 : -1;   // which way the head points
    L.hip.set(cx - dir * span * 0.9, y + T.back * r * 0.9 + S.palm * 0.25, z);
    for (let i = 0; i < 2; i++) L.grip[i].set(cx + (i ? -1 : 1) * span, y + S.palm * 0.3, z);
  } else {
    const M = barrelOf(fig, b), k = 1 / scale;
    L.hip.set(cx, y + M.down * k + S.palm * 0.25, z);
    for (let i = 0; i < 2; i++) L.grip[i].set(cx + (i ? -1 : 1) * Math.min(half, M.len * k * 0.45), y + S.palm * 0.3, z);
  }
  for (let i = 0; i < 2; i++) palm(p, O, i ? 'R' : 'L', L.grip[i], [0, 0.1, 1], [0, 1, 0], 0.35, [1, -0.2, 0], w);
}

function bearBeast(p, O, L, fig, b, w, scale) {
  const S = p.S, F = BURDEN, k = 1 / scale, M = barrelOf(fig, b), bw = M.w * k, up = M.up * k, dn = M.down * k, len = M.len * k;
  const armY = S.J[B.armL].y, az = S.J[B.armL].z;
  if (L.kind === 'under') {
    const s = L.side, hand = sideName(s);
    O.add(B.spine, 0.03 * w, 0, s * 0.05 * w).add(B.chest, 0.03 * w, 0, s * 0.04 * w).add(B.head, 0, 0, s * 0.06 * w);
    O.add(ARM[hand][0], 0, 0, 0.12 * s * w); S.fk(O);
    const y = armY - S.arm * F.tuckDrop + up, [tw] = S.row(y);
    onBone(L.hip, S, B.chest, s * (Math.min(tw, S.shoulder * 1.15) + bw * F.tuckSqueeze), y, az + len * 0.25);
    L.hip.y += L.jolt;
    euler(L.rot, F.tuckPitchRad, s * 0.18, -s * 0.12);
    // The arm comes over the back and the hand grips the far flank.
    L.grip[0].set(s * bw * 0.95, up * 0.1, len * 0.15).applyQuaternion(L.rot).add(L.hip);
    palm(p, O, hand, L.grip[0], [s * 0.1, -0.9, 0.4], [-s, -0.2, 0], 0.5, [1, 0.6, -0.5], w);
  } else {
    O.add(B.spine, -0.08 * w).add(B.chest, -0.06 * w); S.fk(O);
    const y = armY - S.arm * 0.6, H = hullOf(p);
    onBone(L.hip, S, B.chest, 0, y, H.front(0, y) + bw * 0.8);
    L.hip.y += L.jolt; euler(L.rot, 0, L.m.yaw || -Math.PI / 2, 0);
    for (let i = 0; i < 2; i++) {
      const d = i ? -1 : 1;
      L.grip[i].set(L.hip.x + d * Math.min(len * 0.5, S.shoulder * 0.9), L.hip.y - dn * 0.8, L.hip.z);
      palm(p, O, i ? 'R' : 'L', L.grip[i], [-d * 0.2, 0.2, 1], [-d * 0.2, 1, 0], 0.4, [0.8, -1, -0.3], w);
    }
  }
}

// ------------------------------------------------------------------ the borne
export function planOf(a) {
  const L = a.mount?.hold && plans.get(a);
  return L && L.ok && L.m === a.mount && PUPPETS.get(a.mount.on) === L.by ? L : null;
}

const DEF = { over: { air: true, borne: true, fn() {} }, aloft: { air: true, nolook: true, borne: true, fn() {} } };
export const borneDef = L => DEF[L.kind];

// Set the borne figure's root where the plan wants it. Call before its update reads the root.
export function seat(p, a, L) {
  const C = L.by, cs = spaceOf(C), root = p.fig.root;
  cs.updateWorldMatrix(true, false);
  root.position.copy(L.hip).applyMatrix4(cs.matrixWorld); root.position.y -= p.S.J[0].y * (root.scale.x || 1);
  loosen(p.fig, true);
  root.rotation.set(0, a.mount.on.yaw + (L.kind === 'over' ? Math.PI : 0), 0, 'YXZ');
  root.updateMatrixWorld(true);
  const sp = spaceOf(p);
  // carrier space -> own space
  (L.to ||= M4()).copy(sp.matrixWorld).invert().multiply(cs.matrixWorld);
  L.to.decompose(v1, L.q ||= Q(), v2);
  hangSkirt(p, a, L);
}

// Skirts of borne bodies hang past their own origin and lie along the legs; braids fall aside.
function hangSkirt(p, a, L) {
  const G = guide(p.fig, { on: () => !!a.mount, floor: () => a.mount?.on.pos[1] ?? 0, gather: 0, braid: null }); if (!G) return;
  G.gather = L.kind === 'over' ? 0.85 : 0;
  if (L.kind === 'over') { G.braid = (G.dir ||= V()); const y = a.mount.on.yaw, o = L.side; G.braid.set(Math.cos(y) * o * 1.6 - Math.sin(y) * 0.5, -0.1, -Math.sin(y) * o * 1.6 - Math.cos(y) * 0.5).normalize(); } else G.braid = null;
}

const into = (out, L, v) => out.copy(v).applyMatrix4(L.to);
const dirInto = (out, L, x, y, z) => out.set(x, y, z).applyQuaternion(L.q);

// Pose the borne body into P. For 'over' the arms are left for later, so gestures can use one.
export function borne(p, P, a, L) {
  const S = p.S, C = L.by, F = BURDEN, t = L.t, s = L.side;
  P.reset(S);
  into(P.h, L, L.hip);
  if (L.kind === 'aloft') {
    // On the back across the carrier's hands, head toward L.turn.
    euler(P.q[0], -1.5 + 0.05 * S_(t * 7), L.turn + Math.PI, 0.08 * S_(t * 5));
    P.add(B.spine, -0.12).add(B.chest, -0.08).add(B.neck, 0.25).add(B.head, 0.3, 0.3 * S_(t * 4));
    S.fk(P);
    const pp = p.poser.begin(P, p.c);
    for (const [k, d] of [['L', 1], ['R', -1]]) {
      pp.arm(k, 0.75, 0.1 + 0.35 * S_(t * 11 + d * 2), 0.25 + 0.3 * Math.cos(t * 12 + d), { g: 0.2 });
      pp.leg(k, 0.12, -0.8 + 0.1 * S_(t * 12 + d * 2), 0.1 + 0.25 * Math.cos(t * 12 + d * 2), { p: 0.6 });
    }
    p.wantFace = 'fear'; p.wantFaceW = 1; p.wantMouth = 0.5;
    return P;
  }
  // Over the shoulder. In this frame +Z runs down the carrier's back and outward is -s.
  const out = -s, up = L.up, fight = L.fight;
  const wob = S_(t * 9) * fight, sway = S_(t * 1.3) * 0.04 + S_(t * 2.1 + 1) * 0.02;
  const pelvis = F.pelvisRad, chest = mix(F.slumpRad, F.propRad, up) - fight * 0.12 + L.jolt * 3 + sway;
  euler(q1, pelvis, -out * F.splayRad * 0.5, 0);
  P.q[0].copy(L.q).multiply(L.rot).multiply(q1);
  const bend = chest - pelvis, twist = wob * 0.25 + out * 0.3 * up;
  P.set(B.spine, bend * 0.15, twist * 0.3, 0).set(B.chest, bend * 0.45, twist * 0.35, 0).set(B.chest2, bend * 0.4, twist * 0.35, 0);
  const look = clamp(0.1 - chest, -1.2, 0.4) * mix(0.4, 1, up);
  P.set(B.neck, look * 0.45, 0, 0).set(B.head, look * 0.55, wob * 0.3, 0);
  S.fk(P);
  // Keep the chest off the carrier's back.
  for (let i = 0; i < 3; i++) {
    const gap = clearance(S, C, L, B.chest2, S.front * 0.8);
    if (gap >= 0) break;
    const k = clamp(-gap / S.torso, 0, 0.4) * 1.2;
    P.add(B.spine, -k * 0.5).add(B.chest, -k * 0.5); S.fk(P, 1);
  }
  // legs
  for (let i = 0; i < 2; i++) {
    const k = i ? 'R' : 'L';
    into(v3, L, L.foot[i]); into(pole, L, L.knee[i]).sub(S.P[LEG[k][0]]);
    legTo(S, P, k, v3, pole, 0.7);
  }
  // arms at rest, hanging
  const pp = p.poser.begin(P, p.c);
  for (const k of 'LR') pp.out(k, 0.15, -0.9, 0.1, { g: 0.3 });
  if (fight > 0.5) { p.wantFace = 'angry'; p.wantFaceW = 0.9; }
  return P;
}

// Distance between a borne joint and the carrier's back, less `pad`, in the borne body's metres.
function clearance(S, C, L, i, pad) {
  m1.copy(L.to).invert();
  const K = C.S, H = hullOf(C);
  v1.copy(S.P[i]).applyMatrix4(m1);
  // into the carrier's bind space through its chest
  v2.subVectors(v1, K.P[B.chest2]).applyQuaternion(q2.copy(K.W[B.chest2]).invert()).add(K.J[B.chest2]);
  const top = H.top(v2.x);
  if (Math.abs(v2.x) > H.x1) return 1;
  const back = H.back(v2.x, Math.min(v2.y, top - 0.02));
  const d = Math.max(back - v2.z, v2.y - top);
  return d / L.r - pad;
}

// Hands of someone slung over a shoulder: braced on the carrier's back, pounding it, or hanging.
export function brace(p, O, L, free) {
  if (L.kind !== 'over') return;
  const S = p.S, C = L.by, K = C.S, t = L.t, out = -L.side, up = L.up, fight = L.fight;
  m2.copy(L.to).invert();
  for (const k of 'LR') {
    const d = k === 'L' ? 1 : -1, outer = d === out, sh = S.P[ARM[k][1]];
    // Where on the back this hand rests: below and a little outside its shoulder.
    v4.copy(sh).applyMatrix4(m2);
    v2.subVectors(v4, K.P[B.chest2]).applyQuaternion(q2.copy(K.W[B.chest2]).invert()).add(K.J[B.chest2]);
    const bx = clamp(v2.x + L.side * (outer ? -0.3 : -0.1) * S.arm * L.r, -K.shoulder * 0.85, K.shoulder * 0.85);
    const by = Math.min(v2.y, K.J[B.armL].y + K.armR) - S.arm * L.r * mix(0.75, 0.45, up);
    const beat = Math.max(0, S_(t * 12 + d * 1.6)) * fight;
    skin(v3, C, bx, by, false, (S.palm * 0.4 + beat * S.arm * 0.35) * L.r);
    into(v3, L, v3);
    // Hanging limp, the arms dangle.
    v4.set(sh.x + d * S.arm * 0.1, sh.y - S.arm * 0.95, sh.z + S.arm * 0.15);
    v3.lerp(v4, 1 - sm(0.1, 0.5, up));
    const w = 1 - (free?.[k] || 0);
    if (w < 0.01) continue;
    // Fingers point down the back and inward; palms press on it.
    const f = dirInto(v1, L, -L.side * (outer ? 1.2 : -0.4), -0.8, 0).normalize().toArray(), n = dirInto(v2, L, 0, -0.2, 1).normalize().toArray();
    palm(p, O, k, v3, f, n, mix(0.35, 1, sm(0.2, 0.6, fight)), [1, -0.8, 0.1], w);
  }
}
// The hand free to gesture while slung over a shoulder.
export const freeHand = L => (L.side < 0 ? 'L' : 'R');

// ------------------------------------------------------------------ swinging up and down
const WAS = new Pose();
// Remember where a body stood, to swing it up from there.
export function remember(p, O) {
  const sp = spaceOf(p); sp.updateWorldMatrix(true, false);
  const W = p.stood ||= { at: V(), q: Q(), pose: new Pose() };
  W.at.copy(O.h).applyMatrix4(sp.matrixWorld); sp.getWorldQuaternion(W.q).multiply(O.q[0]); W.pose.copy(O); W.ok = true; W.gen = p.actor.g?.gen;
}
export function swingUp(p, O, L) {
  const W = p.stood; if (L.u >= 1 || !W?.ok) return;
  if (!L.was) { if (W.gen !== p.actor.g?.gen) { L.u = 1; return; } L.was = { at: W.at.clone(), q: W.q.clone(), pose: new Pose().copy(W.pose) }; }
  const sp = spaceOf(p), e = sm(0, 1, L.u);
  m1.copy(sp.matrixWorld).invert();
  const D = L.was; WAS.copy(D.pose); WAS.h.copy(D.at).applyMatrix4(m1);
  sp.getWorldQuaternion(q1).invert(); WAS.q[0].copy(q1).multiply(D.q);
  O.blend(WAS, 1 - e); O.h.y += Math.sin(e * Math.PI) * BURDEN.liftArc * p.S.leg;
  p.S.fk(O);
}
// After being set down, fall from where the body was held.
export function letGo(p, a, O, dt) {
  const W = p.stood; if (!W?.ok) return;
  if (p.wasSlung) { p.wasSlung = false; if (W.gen !== a.g?.gen) { loosen(p.fig, false); return; } p.fall = { u: 0, at: W.at.clone(), q: W.q.clone(), pose: new Pose().copy(W.pose) }; }
  const D = p.fall; if (!D) return;
  D.u += dt / BURDEN.dropSec;
  const sp = spaceOf(p); sp.updateWorldMatrix(true, false);
  v1.copy(O.h).applyMatrix4(sp.matrixWorld);
  if (D.u >= 1 || v1.distanceTo(D.at) > BURDEN.giveUpM || a.f) { p.fall = null; loosen(p.fig, false); return; }
  const e = D.u * D.u;
  m1.copy(sp.matrixWorld).invert();
  WAS.copy(D.pose); WAS.h.copy(D.at).applyMatrix4(m1); sp.getWorldQuaternion(q1).invert(); WAS.q[0].copy(q1).multiply(D.q);
  O.blend(WAS, 1 - sm(0, 1, D.u) * 0.5 - e * 0.5); O.h.y += Math.sin(D.u * Math.PI) * 0.15 * p.S.leg;
  p.S.fk(O);
}

// ------------------------------------------------------------------ borne creatures
// Creatures animate themselves; this chooses their pose and sets their barrel in the carrier's hold.
export function carryBeast(fig) {
  let view = null, seen = null; const mid = V(), off = V(), last = V(), start = V(), q0 = Q(); let had = false, fall = null, lastQ = Q(), L0 = null;
  return {
    update(dt, a, ctx) {
      const L = planOf(a), root = fig.root;
      if (!L) {
        if (had) { had = false; fall = { u: 0, at: last.clone(), q: lastQ.clone() }; }
        if (fall) {
          fall.u += dt / BURDEN.dropSec;
          if (fall.u >= 1 || a.mount || fall.at.distanceTo(root.position) > BURDEN.giveUpM * 1.5) fall = null;
          else { root.position.lerpVectors(fall.at, v1.copy(root.position), fall.u * fall.u); root.quaternion.slerpQuaternions(fall.q, q1.copy(root.quaternion), sm(0, 1, fall.u)); }
        }
        fig.animate(dt, a, ctx); last.copy(root.position); lastQ.copy(root.quaternion); seen = a; return;
      }
      if (L0 !== L) { L0 = L; start.copy(last); q0.copy(lastQ); if (!seen) L.u = 1; }
      had = true; fall = null;
      view ||= Object.create(a);
      view.stance = L.kind === 'aloft' || (L.by.speed > 4.5 * L.by.S.stride && L.kind === 'under') ? 'fall' : 'carried';
      const cs = spaceOf(L.by); cs.updateWorldMatrix(true, false);
      cs.getWorldQuaternion(q3).multiply(L.rot);
      root.quaternion.copy(q3); root.position.copy(L.hip).applyMatrix4(cs.matrixWorld);
      fig.animate(dt, view, ctx);
      const b = fig.bones;
      if (b?.hips && b?.chest) {
        root.updateMatrixWorld(true);
        b.hips.getWorldPosition(mid); b.chest.getWorldPosition(v1); mid.lerp(v1, 0.5);
        off.subVectors(root.position, mid); root.position.add(off);
      }
      if (L.u < 1) { const e = sm(0, 1, L.u); root.position.lerpVectors(start, v1.copy(root.position), e); root.position.y += Math.sin(e * Math.PI) * 0.3; root.quaternion.slerpQuaternions(q0, q1.copy(root.quaternion), e); }
      root.updateMatrixWorld(true);
      last.copy(root.position); lastQ.copy(root.quaternion);
    },
    reset() { seen = null; had = false; fall = null; },
  };
}
