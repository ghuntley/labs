// Measurements of a biped and the pose that drives it.
import { CHARACTERS } from '../core/ids.js';
import { SOCKETS } from '../core/rig.js';
import { clamp, lerp } from '../core/math.js';
import { Skel, Limb, V, Q, X, Y, Z, euler, align } from './skel.js';

// ---------------------------------------------------------------- channels
const BODY = ['hx', 'hy', 'hz', 'pitch', 'yaw', 'roll', 'bend', 'twist', 'lean', 'nod', 'turn', 'tilt', 'shL', 'shR', 'fwdL', 'fwdR',
  'hipTwist', 'hipTilt', 'hipPitch', 'squash', 'jaw', 'look', 'plant', 'tail', 'tailUp', 'level'];
const ARM = ['x', 'y', 'z', 'px', 'py', 'pz', 'ow', 'fx', 'fy', 'fz', 'nx', 'ny', 'nz', 'curl', 'idx', 'thumb', 'flex', 'ww', 'wx', 'wy', 'wz', 'free', 'hw'];
const LEG = ['x', 'y', 'z', 'kx', 'ky', 'kz', 'pitch', 'yaw', 'roll', 'toe', 'free', 'air'];
export const C = {}; BODY.forEach((n, i) => (C[n] = i));
export const A = {}; ARM.forEach((n, i) => (A[n] = i));
export const G = {}; LEG.forEach((n, i) => (G[n] = i));
export const ARM0 = BODY.length, ARMN = ARM.length, LEG0 = ARM0 + 2 * ARMN, LEGN = LEG.length, SIZE = LEG0 + 2 * LEGN;
export const armAt = s => ARM0 + (s > 0 ? 0 : ARMN), legAt = s => LEG0 + (s > 0 ? 0 : LEGN);
// Channels that belong to the lower body.
export const LOWER = new Uint8Array(SIZE);
for (const n of ['hx', 'hy', 'hz', 'pitch', 'yaw', 'roll', 'hipTwist', 'hipTilt', 'hipPitch', 'plant', 'tail', 'tailUp']) LOWER[C[n]] = 1;
for (let i = LEG0; i < SIZE; i++) LOWER[i] = 1;

const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };

// out = a..b. With `shortest`, whole-body turns take the near way round.
export function mix(out, a, b, t, shortest = false) {
  if (t <= 0) { if (out !== a) out.set(a); return out; }
  if (t >= 1) { if (out !== b) out.set(b); return out; }
  // Orientation targets of an unoriented hand follow the other side, so they never sweep through zero.
  for (let k = 0; k < 2; k++) {
    const o = ARM0 + k * ARMN;
    for (const [w, f, n] of ORIENT) {
      const wa = a[o + w], wb = b[o + w];
      if (wa < 0.01 && wb >= 0.01) { for (let i = 0; i < n; i++) a[o + f + i] = b[o + f + i]; }
      else if (wb < 0.01 && wa >= 0.01) { for (let i = 0; i < n; i++) b[o + f + i] = a[o + f + i]; }
    }
    // Bring an ordinary hand into blade form before blending the two.
    if (a[o + A.ow] >= 0.01 && b[o + A.ow] >= 0.01 && (a[o + A.free] > 0.5) !== (b[o + A.free] > 0.5)) toEdge(a[o + A.free] > 0.5 ? b : a, o, k ? -1 : 1);
  }
  if (shortest) {
    for (const i of TURNS) { const d = wrap(b[i] - a[i]); a[i] = b[i] - d; }
  }
  else for (const i of TURNS) {
    // A finished full turn is the same as none.
    if (Math.abs(b[i] - a[i]) > 6 && Math.abs(wrap(b[i] - a[i])) < 0.3) a[i] = b[i] - wrap(b[i] - a[i]);
  }
  for (let i = 0; i < SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}
function toEdge(v, o, s) {
  const fx = v[o + A.fx], fy = v[o + A.fy], fz = v[o + A.fz], nx = v[o + A.nx], ny = v[o + A.ny], nz = v[o + A.nz];
  v[o + A.nx] = s * (ny * fz - nz * fy); v[o + A.ny] = s * (nz * fx - nx * fz); v[o + A.nz] = s * (nx * fy - ny * fx); v[o + A.free] = 1;
}
const ORIENT = [[A.ow, A.fx, 6], [A.ow, A.free, 1], [A.ww, A.wx, 3]], TURNS = [C.yaw, C.pitch, C.roll];

// Layer the upper body of b over a.
export function mixUpper(out, a, b, t, keep) {
  if (t <= 0) { if (out !== a) out.set(a); return out; }
  for (let k = 0; k < 2; k++) {
    const o = ARM0 + k * ARMN;
    for (const [w, f, n] of ORIENT) {
      const wa = a[o + w], wb = b[o + w];
      if (wa < 0.01 && wb >= 0.01) { for (let i = 0; i < n; i++) a[o + f + i] = b[o + f + i]; }
      else if (wb < 0.01 && wa >= 0.01) { for (let i = 0; i < n; i++) b[o + f + i] = a[o + f + i]; }
    }
    // Bring an ordinary hand into blade form before blending the two.
    if (a[o + A.ow] >= 0.01 && b[o + A.ow] >= 0.01 && (a[o + A.free] > 0.5) !== (b[o + A.free] > 0.5)) toEdge(a[o + A.free] > 0.5 ? b : a, o, k ? -1 : 1);
  }
  for (let i = 0; i < SIZE; i++) {
    if (LOWER[i] || (keep && keep[i])) { out[i] = a[i]; continue; }
    out[i] = a[i] + (b[i] - a[i]) * t;
  }
  return out;
}

// ---------------------------------------------------------------- body
const sock = (fig, n, k) => {
  const s = fig.def?.sockets?.[n]; if (s) return { bone: s.bone, p: V(...s.pos) };
  const node = fig.socket?.(n);
  if (node && node.parent && fig.bones[node.parent.name]) return { bone: node.parent.name, p: node.position.clone() };
  const d = SOCKETS.biped[n]; return { bone: d.bone, p: V(...d.pos).multiplyScalar(k) };
};

export class Body {
  constructor(fig) {
    const S = (this.S = new Skel(fig)), J = S.j, b = fig.body || {}, def = CHARACTERS[fig.id] || {};
    this.fig = fig; this.id = fig.id; this.look = fig.look; this.build = def.build || 'm';
    this.H = fig.height || 1.8; this.k = this.H / 1.8;
    this.arms = [new Limb(S, 'upperarm_l', 'forearm_l', 'hand_l', V(0, -1, 0)), new Limb(S, 'upperarm_r', 'forearm_r', 'hand_r', V(0, 1, 0))];
    this.legs = [new Limb(S, 'thigh_l', 'shin_l', 'foot_l', V(1, 0, 0)), new Limb(S, 'thigh_r', 'shin_r', 'foot_r', V(1, 0, 0))];
    this.arm = this.arms[0].len; this.leg = this.legs[0].len;
    this.hip = J.hips.rest.clone(); this.sh = J.upperarm_l.rest.clone(); this.chest = J.upperchest.rest.clone();
    this.thigh = J.thigh_l.rest.clone(); this.ankle = J.foot_l.rest.clone(); this.head = J.head.rest.clone();
    this.torso = this.sh.y - this.hip.y;
    this.armR = b.armR || this.arm * 0.09; this.legR = b.legR || this.leg * 0.1;
    // torso outline
    let rows = Array.isArray(b.girth) && b.girth.length ? b.girth : null;
    if (!rows) {
      const heavy = this.build === 'heavy' ? 1.45 : 1, w = this.sh.x * 0.85 * (heavy > 1 ? 1.3 : 1), d = this.k * 0.12 * heavy;
      rows = [[this.hip.y - 0.08 * this.k, w * 0.95, d, -d], [this.hip.y + this.torso * 0.4, w * (heavy > 1 ? 1.1 : 0.85), d * (heavy > 1 ? 1.4 : 1), -d], [this.sh.y - this.torso * 0.2, w, d * 1.05, -d]];
    }
    this.rows = rows;
    this.wide = Math.max(...rows.map(r => r[1])); this.front = Math.max(...rows.map(r => r[2])); this.back = -Math.min(...rows.map(r => r[3]));
    this.stout = clamp((this.front / this.torso - 0.25) / 0.45);   // 0 slim … 1 very round
    this.short = clamp((0.47 - this.leg / this.H) / 0.2);          // 0 long legs … 1 stubby
    // face
    const eye = J.eye_l ? J.eye_l.rest : V(0.03 * this.k, this.head.y + 0.08 * this.k, 0.08 * this.k);
    this.eye = V(0, b.eyeY || eye.y, eye.z);
    const m = sock(fig, 'mouth', this.k), top = sock(fig, 'head', this.k);
    this.mouth = (J[m.bone] || J.head).rest.clone().add(m.p);
    this.top = (J[top.bone] || J.head).rest.y + top.p.y;
    this.face = b.faceSize || this.H * 0.16;
    this.headR = clamp(Math.max(this.face * 0.3, (this.top - this.eye.y) * 0.8), this.H * 0.05, this.H * 0.25);
    const g = sock(fig, 'hand_l', this.k); this.grip = g.p.clone(); this.palm = Math.max(0.02 * this.k, Math.abs(g.p.x));
    this.thick = clamp(Math.abs(g.p.y) * 0.7, this.palm * 0.15, this.palm * 0.5);   // palm surface below the hand bone
    const c = sock(fig, 'carry', this.k); this.carry = (J[c.bone] || J.upperchest).rest.clone().add(c.p);
    // How far out the hanging hand rests.
    const down = ((b.armDown ?? 74) * Math.PI) / 180;
    this.hangOut = Math.max(Math.cos(down) * 0.9, (this.girth(this.sh.y - this.arm * 0.8)[0] + this.armR * 1.1 - this.sh.x) / this.arm);
    this.seatUp = Math.max(this.legR * 0.95, this.k * 0.07);       // hip joint above a seat
    this.lieUp = Math.max(this.back * 0.85, this.k * 0.08);
    this.toe = J.toe_l ? J.toe_l.off.clone() : V(0, -this.ankle.y * 0.7, 0.13 * this.k);
    this.spine = ['spine', 'chest', 'upperchest'].map(n => J[n]);
    this.fingers = ['_l', '_r'].map(s => ['index1', 'index2', 'fingers1', 'fingers2', 'thumb1', 'thumb2'].map(n => J[n + s] || null));
    this.tails = ['tail1', 'tail2', 'tail3'].map(n => J[n]).filter(Boolean);
    for (const n in J) if (/^(eye|ear|jaw)/.test(n)) J[n].skip = true;
    // Long skirts hide the legs and tear open on big strides.
    let skirt = 0; const hp = fig.def?.helpers; if (hp) for (const n in hp) if (hp[n]?.s === 'skirt') skirt++;
    this.skirt = !!fig.motion?.gown || skirt >= 8;
    this.hq = Q(); this.cq = Q(); this.hp = V(); this.cp = V();
    this.eyes = V(); this.edge = [V(), V()]; this.edgeW = [0, 0];
  }
  // [halfWidth, front, back] at rest height y.
  girth(y) {
    const R = this.rows;
    if (y <= R[0][0]) return [R[0][1], R[0][2], -R[0][3]];
    for (let i = 1; i < R.length; i++) if (y <= R[i][0]) { const a = R[i - 1], b = R[i], t = (y - a[0]) / (b[0] - a[0] || 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), -lerp(a[3], b[3], t)]; }
    const r = R[R.length - 1]; return [r[1], r[2], -r[3]];
  }
  frontAt(y) { return this.girth(y)[1]; }

  // ------------------------------------------------------------ solving
  // Spine and head only; fills this.hq/hp (hips) and this.cq/cp (chest).
  trunk(v) {
    const S = this.S, J = S.j, hips = J.hips;
    euler(this.rq ||= Q(), v[C.pitch], v[C.yaw], v[C.roll]);
    hips.p.set(this.hip.x + v[C.hx], this.hip.y + v[C.hy], this.hip.z + v[C.hz]);
    euler(q1, v[C.hipPitch], v[C.hipTwist], v[C.hipTilt]);
    S.set(hips, q2.multiplyQuaternions(this.rq, q1));
    this.hq.copy(hips.q); this.hp.copy(hips.p);
    // The spine undoes the pelvis and adds its own curve.
    const bend = v[C.bend] - v[C.hipPitch], tw = v[C.twist] - v[C.hipTwist], ln = v[C.lean] - v[C.hipTilt];
    for (let i = 0; i < 3; i++) { const j = this.spine[i], w = SPINE[i]; euler(j.l, bend * w, tw * w, ln * w); S.fk(j); }
    this.cq.copy(J.upperchest.q); this.cp.copy(J.upperchest.p);
  }
  skull(v, lookYaw = 0, lookPitch = 0) {
    const S = this.S, J = S.j;
    // Keep the gaze level against the spine's bend.
    const lv = v[C.level];
    const nod = v[C.nod] - v[C.bend] * 0.55 * lv + lookPitch, turn = v[C.turn] - v[C.twist] * 0.6 * lv + lookYaw, tilt = v[C.tilt] - v[C.lean] * 0.4 * lv;
    euler(J.neck.l, nod * 0.4, turn * 0.4, tilt * 0.4); S.fk(J.neck);
    euler(J.head.l, nod * 0.6, turn * 0.6, tilt * 0.6); S.fk(J.head);
    this.eyes.subVectors(this.eye, this.head).applyQuaternion(J.head.q).add(J.head.p);
  }
  // Model-space point for a rest-space point carried by the chest.
  onChest(out, x, y, z) { return out.set(x - this.chest.x, y - this.chest.y, z - this.chest.z).applyQuaternion(this.cq).add(this.cp); }
  onHips(out, x, y, z) { return out.set(x - this.hip.x, y - this.hip.y, z - this.hip.z).applyQuaternion(this.hq).add(this.hp); }
  onHead(out, x, y, z) { const h = this.S.j.head; return out.set(x - this.head.x, y - this.head.y, z - this.head.z).applyQuaternion(h.q).add(h.p); }

  solve(v, o = {}) {
    const S = this.S;
    this.floor = o.floor ?? null; this.floorW = o.floorW ?? 1;
    if (this.floor === null && this.floored) for (let k = 0; k < 2; k++) this.arms[k].swing = this.legs[k].swing = 0;
    this.floored = this.floor !== null;
    this.core(v, o);
    if (this.floor !== null) this.restOn(v, o);
    for (let k = 0; k < 2; k++) this.solveArm(k, k ? -1 : 1, v, ARM0 + k * ARMN, o.fingers !== false);
    for (let k = 0; k < 2; k++) this.solveLeg(k, k ? -1 : 1, v, LEG0 + k * LEGN);
    for (let i = 0; i < this.tails.length; i++) { const j = this.tails[i]; euler(j.l, v[C.tailUp] * 0.4, v[C.tail] * (0.5 + i * 0.3), 0); S.fk(j); }
    S.write();
  }
  // Lift the trunk until chest, shoulders and head rest on the floor.
  restOn(v, o) {
    const f = this.floor;
    t1.set(0, 0, 1).applyQuaternion(this.cq); t2.set(1, 0, 0).applyQuaternion(this.cq);
    const g = this.girth(this.sh.y - this.torso * 0.25);
    // Depth of the chest below its axis, whichever way it faces.
    const deep = Math.max(0, -t1.y) * g[1] * 0.8 + Math.max(0, t1.y) * g[2] * 0.85 + Math.abs(t2.y) * g[0] * 0.6;
    this.onChest(t3, 0, this.sh.y - this.torso * 0.2, 0);
    let need = Math.max(f + Math.min(deep, this.H * 0.2) - t3.y, f + this.armR * 0.8 - Math.min(this.arms[0].a.p.y, this.arms[1].a.p.y));
    this.onHead(t3, 0, this.eye.y, (this.eye.z + this.head.z) / 2);
    need = Math.max(need, f + this.headR * 0.85 - t3.y, f + this.legR * 0.7 - Math.min(this.legs[0].a.p.y, this.legs[1].a.p.y));
    need = Math.min(need, this.H * 0.2) * this.floorW;
    if (need > 1e-5) { v[C.hy] += need; this.core(v, o); v[C.hy] -= need; }
  }
  // Keep a limb's end and middle joint above the floor. `side` is the way out when the joint points straight down.
  above(L, T, pole, rEnd, rMid, side) {
    const f = this.floor, w = this.floorW, A = this.S.place(L.a);
    if (T.y < f + rEnd) T.y += (f + rEnd - T.y) * w;
    // A target straight below and too near would fold through the floor: slide it outward.
    const min = L.len * 0.3; t7.subVectors(T, A);
    if (t7.y < 0 && t7.lengthSq() < min * min) {
      const hz = Math.sqrt(Math.max(0, min * min - t7.y * t7.y)), now = Math.hypot(t7.x, t7.z);
      if (now < hz) { const ox = now > 1e-4 ? t7.x / now : side.x, oz = now > 1e-4 ? t7.z / now : side.z; T.x += ox * (hz - now) * w; T.z += oz * (hz - now) * w; }
    }
    L.solve(T, pole, 0.02);
    const low = f + rMid - L.mid.y;
    if (low <= 1e-5) { L.swing = 0; return; }
    // Turn the middle joint about the limb's axis just far enough to clear the floor.
    const d = L.dir, along = t7.subVectors(L.mid, A).dot(d);
    const cy = A.y + d.y * along; t7.addScaledVector(d, -along); const h = t7.length(); if (h < 1e-5) return;
    t7.divideScalar(h);
    t8.set(0, 1, 0).addScaledVector(d, -d.y); const uy = t8.length(); if (uy < 1e-3) return;
    t8.divideScalar(uy);
    t9.crossVectors(d, t8); if (t9.dot(side) < 0) t9.negate();
    // Stay on the side first taken until the joint clears again.
    const want = clamp((f + rMid - cy) / (h * uy), -1, 1), sg = (L.swing ||= t7.dot(t9) < -0.3 ? -1 : 1);
    pole.copy(t7).lerp(t8.multiplyScalar(want).addScaledVector(t9, sg * Math.sqrt(1 - want * want)), w);
  }
  // Everything but the limbs.
  core(v, o = {}) {
    const S = this.S, J = S.j;
    this.trunk(v);
    // Lower the hips when a planted foot is out of reach.
    const plant = v[C.plant];
    if (plant > 0.01) {
      let drop = 0;
      for (let k = 0; k < 2; k++) {
        const L = this.legs[k], g = LEG0 + k * LEGN; if (v[g + G.free] > 0.5) continue;
        const hold = 1 - clamp(v[g + G.air]); if (hold < 0.01) continue;
        this.onHips(t1, L.a.rest.x, L.a.rest.y, L.a.rest.z);
        const dx = v[g + G.x] - t1.x, dz = v[g + G.z] - t1.z, dy = t1.y - v[g + G.y], r = L.len * 0.985, hz = dx * dx + dz * dz;
        const reach = hz < r * r ? Math.sqrt(r * r - hz) : 0;
        if (dy > reach) drop = Math.max(drop, (dy - reach) * hold);
      }
      drop = Math.min(drop, this.leg * 0.4) * plant;
      if (drop > 1e-5) { v[C.hy] -= drop; this.trunk(v); v[C.hy] += drop; }
    }
    this.skull(v, o.lookYaw || 0, o.lookPitch || 0);

    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1, cl = J[k ? 'clavicle_r' : 'clavicle_l'], a = ARM0 + k * ARMN;
      // Shoulders rise with the arm.
      const lift = clamp((v[a + A.y] - this.sh.y) / this.arm + 0.3, 0, 1.2) * 0.22, reach = clamp((v[a + A.z] - this.sh.z) / this.arm - 0.4, 0, 0.6) * 0.25;
      const up = v[k ? C.shR : C.shL] + lift, fw = v[k ? C.fwdR : C.fwdL] + reach;
      cl.l.setFromAxisAngle(Z, up * s); q1.setFromAxisAngle(Y, -fw * s); cl.l.premultiply(q1); S.fk(cl);
      S.place(this.arms[k].a);
    }
    for (let k = 0; k < 2; k++) S.place(this.legs[k].a);
  }
  // Re-solve one arm onto a wrist target and hand rotation in model space.
  placeArm(k, target, pole, q, w = 1) {
    const L = this.arms[k], S = this.S;
    tT.copy(L.end).lerp(target, w); q4.copy(L.c.q).slerp(q, w);
    tP.subVectors(L.mid, L.a.p).normalize().lerp(t1.copy(pole).normalize(), w);
    L.solve(tT, tP, 0.01); L.twist(q4, 0.55); S.set(L.c, q4);
  }
  placeLeg(k, target, pole) {
    const L = this.legs[k], S = this.S, toe = S.j[k ? 'toe_r' : 'toe_l'];
    q4.copy(L.c.q); L.solve(tT.copy(target), pole, 0.01); S.set(L.c, q4); if (toe) S.fk(toe);
  }
  // Hand rotation for fingers along f and the palm facing n.
  handQ(out, k, f, n) { return align(out, k ? NX : X, NY, f, n); }
  // Centre of the palm's surface, in model space.
  palmOf(out, k) { const h = this.arms[k].c; return out.set((k ? -1 : 1) * this.palm, -this.thick, 0).applyQuaternion(h.q).add(h.p); }
  gripOf(out, k) { const h = this.arms[k].c; return out.set((k ? -1 : 1) * this.grip.x, this.grip.y, this.grip.z).applyQuaternion(h.q).add(h.p); }
  lips(out) { return this.onHead(out, this.mouth.x, this.mouth.y, this.mouth.z); }

  solveArm(k, s, v, a, fingers) {
    const L = this.arms[k], S = this.S;
    const T = this.onChest(tT, v[a + A.x], v[a + A.y], v[a + A.z]);
    const hw = v[a + A.hw], hq = S.j.head.q;
    if (hw > 0.001) T.lerp(this.onHead(t1, v[a + A.x], v[a + A.y], v[a + A.z]), Math.min(1, hw));
    const ww = v[a + A.ww];
    if (ww > 0.001) T.lerp(t1.set(v[a + A.wx], v[a + A.wy], v[a + A.wz]), Math.min(1, ww));
    const pole = tP.set(v[a + A.px], v[a + A.py], v[a + A.pz]).applyQuaternion(this.cq);
    if (this.floor != null) this.above(L, T, pole, this.armR * 0.7, this.armR * 0.8, tS.set(s, 0, 0).applyQuaternion(this.cq));
    L.solve(T, pole, 0.04);
    // hand
    const hand = L.c;
    q3.setFromAxisAngle(Z, -v[a + A.flex] * s); q4.multiplyQuaternions(L.b.q, q3);
    const ow = v[a + A.ow]; this.edgeW[k] = 0;
    if (ow > 0.001) {
      t2.set(v[a + A.fx], v[a + A.fy], v[a + A.fz]); t3.set(v[a + A.nx], v[a + A.ny], v[a + A.nz]);
      const edge = v[a + A.free] > 0.5, frame = edge ? this.rq : hw > 0.001 ? q8.copy(this.cq).slerp(hq, Math.min(1, hw)) : this.cq;
      t2.applyQuaternion(frame); t3.applyQuaternion(frame);
      if (t2.lengthSq() > 1e-6 && t3.lengthSq() > 1e-6) {
        t5.subVectors(L.end, L.mid).normalize();
        // Held blades keep their line; the knuckles stay near the forearm.
        if (edge) {
          // The wrist bends only so far; the grip takes up the rest.
          t6.copy(t2).normalize().lerp(t5, 0.7).normalize();
          const want = this.edge[k].copy(t3).normalize(), off = want.angleTo(t6), min = 0.75;
          if (off < min) { t3.addScaledVector(t6, -want.dot(t6)); if (t3.lengthSq() < 1e-4) t3.set(0, 1, 0).addScaledVector(t6, -t6.y); t3.normalize().multiplyScalar(Math.sin(min)).addScaledVector(t6, Math.cos(min)); }
          align(q5, s > 0 ? X : NX, Z, t6, t3); this.edgeW[k] = Math.min(1, ow);
        } else align(q5, s > 0 ? X : NX, NY, t2, t3);
        // Limit how far the wrist bends away from the forearm.
        t4.set(s, 0, 0).applyQuaternion(q5);
        const ang = t4.angleTo(t5), lim = 1.75;
        if (ang > lim) { q6.setFromUnitVectors(t4, t5); q7.identity().slerp(q6, (ang - lim) / ang); q5.premultiply(q7); }
        q4.slerp(q5, Math.min(1, ow));
      }
    }
    L.twist(q4, 0.55);
    S.set(hand, q4);
    if (fingers) this.curl(k, v[a + A.curl], v[a + A.idx], v[a + A.thumb]);
  }
  curl(k, c, i = c, th = c * 0.7) {
    const F = this.fingers[k], s = k ? -1 : 1;
    if (F[0]) F[0].l.setFromAxisAngle(Z, -i * 1.35 * s);
    if (F[1]) F[1].l.setFromAxisAngle(Z, -i * 1.5 * s);
    if (F[2]) F[2].l.setFromAxisAngle(Z, -c * 1.4 * s);
    if (F[3]) F[3].l.setFromAxisAngle(Z, -c * 1.55 * s);
    if (F[4]) { F[4].l.setFromAxisAngle(Y, th * 0.7 * s); q1.setFromAxisAngle(Z, -th * 0.5 * s); F[4].l.multiply(q1); }
    if (F[5]) F[5].l.setFromAxisAngle(Y, th * 0.8 * s);
  }

  solveLeg(k, s, v, g) {
    const L = this.legs[k], S = this.S, free = clamp(v[g + G.free]);
    const T = tT.set(v[g + G.x], v[g + G.y], v[g + G.z]), pole = tP.set(v[g + G.kx], v[g + G.ky], v[g + G.kz]);
    euler(q3, v[g + G.pitch], v[g + G.yaw], v[g + G.roll] * s);
    if (free > 0.001) {
      this.onHips(t1, T.x, T.y, T.z); T.lerp(t1, free);
      t2.copy(pole).applyQuaternion(this.hq); pole.lerp(t2, free);
      q4.multiplyQuaternions(this.hq, q3); q3.slerp(q4, free);
    }
    if (this.floor != null) {
      // Toes pointing down need the ankle higher.
      t7.copy(this.toe).applyQuaternion(q3);
      this.above(L, T, pole, Math.max(this.legR * 0.6, Math.min(this.ankle.y, -t7.y + this.ankle.y * 0.3)), this.legR * 0.75, tS.set(s, 0, 0).applyQuaternion(this.hq));
    }
    L.solve(T, pole, 0.015);
    S.set(L.c, q3);
    const toe = S.j[s > 0 ? 'toe_l' : 'toe_r'];
    if (toe) { toe.l.setFromAxisAngle(X, -v[g + G.toe]); }
  }
}
const SPINE = [0.3, 0.35, 0.35], NX = V(-1, 0, 0), NY = V(0, -1, 0);
const t7 = V(), t8 = V(), t9 = V(), tS = V(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), t6 = V(), tT = V(), tP = V(), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), q5 = Q(), q6 = Q(), q7 = Q(), q8 = Q();
