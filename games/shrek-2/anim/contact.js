// Brings hands, mouths and bodies onto the surfaces they are meant to touch.
// Moves describe what should touch (see touch.js); this runs once the pose is final.
import { clamp, lerp, damp } from '../core/math.js';
import { C, G, A, ARM0, ARMN, LEG0, LEGN, SIZE } from './body.js';
import { V, Q, align, X, Z } from './skel.js';
import { Other, mkHit, skullOf, segDist, capDist } from './proxy.js';

const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), a6 = V(), a7 = V(), a8 = V(), H1 = mkHit(), H2 = mkHit();
const UP = V(0, 1, 0), DOWN = V(0, -1, 0);

// ---------------------------------------------------------------- frames on a torso
// Axis and facing of a biped's torso in its own model space.
export function frameOf(D) {
  const B = D.B, F = (D.tframe ||= { lo: V(), hi: V(), up: V(), fwd: V(), left: V(), head: V(), hr: 0, hq: Q(), lips: V(), face: V(), n: -1 });
  if (F.n === D.proxy.n) return F;
  F.n = D.proxy.n;
  const g0 = B.girth(B.hip.y), g1 = B.girth(B.sh.y - B.torso * 0.2);
  B.onHips(F.lo, 0, B.hip.y, (g0[1] - g0[2]) / 2);
  B.onChest(F.hi, 0, B.sh.y, (g1[1] - g1[2]) / 2);
  F.up.subVectors(F.hi, F.lo).normalize();
  F.fwd.set(0, 0, 1).applyQuaternion(B.cq); F.left.set(1, 0, 0).applyQuaternion(B.cq);
  D.proxy.posed();
  const sk = skullOf(B), h = B.S.j.head;
  B.onHead(F.head, sk.c.x, sk.c.y, sk.c.z); F.hr = sk.r; F.hq.copy(h.q); F.nose = sk.nose;
  // The volume two heads keep apart: the supplied capsules, hair and all, when there are any.
  F.crown ||= V(); F.cr = sk.r; F.crown.copy(F.head);
  if (D.proxy.given && D.proxy.heads.length) {
    let r = 0; F.crown.set(0, 0, 0);
    for (const c of D.proxy.heads) { F.crown.add(c.A).add(c.B); r += (c.r + c.r2) / 2 + c.A.distanceTo(c.B) * 0.25; }
    F.crown.divideScalar(D.proxy.heads.length * 2); F.cr = Math.max(sk.r, r / D.proxy.heads.length);
  }
  B.onHead(F.lips, B.mouth.x, B.mouth.y, B.mouth.z + sk.lip); F.face.set(0, 0, 1).applyQuaternion(h.q);
  return F;
}

// A view of one body in the space of the body being solved.
class Seen {
  constructor() { this.lo = V(); this.hi = V(); this.up = V(); this.fwd = V(); this.left = V(); this.head = V(); this.lips = V(); this.face = V(); this.hr = 0; this.k = 1; this.O = null; this.X = null; }
  self(D) {
    const F = frameOf(D); this.D = D; this.B = D.B; this.O = null; this.X = D.proxy; this.k = 1;
    for (const n of KEYS) this[n].copy(F[n]); this.hr = F.hr; this.nose = F.nose; return this;
  }
  other(O) {
    const F = frameOf(O.D); this.D = O.D; this.B = O.D.B; this.O = O; this.X = O; this.k = O.k;
    O.to(this.lo, F.lo); O.to(this.hi, F.hi); O.to(this.head, F.head); O.to(this.lips, F.lips);
    O.dir(this.up, F.up); O.dir(this.fwd, F.fwd); O.dir(this.left, F.left); O.dir(this.face, F.face); this.hr = F.hr * O.k; this.nose = F.nose * O.k; return this;
  }
  get torso() { this.X.posed(); return this.X.torso; }
  get core() { this.X.posed(); return this.X.core; }
  get caps() { return this.X.posed(); }
  joint(out, bone) { const j = this.B.S.j[bone]; return this.O ? this.O.to(out, j.p) : out.copy(j.p); }
  // Direction around the torso: 0 ahead, +π/2 to its left, π behind.
  around(out, ang) { return out.copy(this.fwd).multiplyScalar(Math.cos(ang)).addScaledVector(this.left, Math.sin(ang)).normalize(); }
  // Surface of the torso at height u (0 hips, 1 shoulders) and angle.
  spot(u, ang, out) {
    const o = s1.lerpVectors(this.lo, this.hi, u), d = this.around(s2, ang), max = this.B.H * this.k;
    this.X.exit(o, d, max, out, this.torso);
    if (!out.c) { this.X.near(s3.copy(o).addScaledVector(d, this.B.wide * this.k), out, this.torso); if (!out.c) { out.p.copy(s3); out.n.copy(d); out.d = 0; } }
    // Round off the seams between capsules.
    out.n.lerp(d, 0.5).normalize();
    return out;
  }
  // Surface of the head in a direction given in the head's frame (x left, y up, z ahead).
  skull(x, y, z, out) {
    const q = this.B.S.j.head.q; s2.set(x, y, z).normalize().applyQuaternion(q); if (this.O) s2.applyQuaternion(this.O.q);
    if (this.D.proxy.given) { this.X.posed(); this.X.exit(this.head, s2, this.hr * 3, out, this.X.heads); if (out.c) return out; }
    out.p.copy(this.head).addScaledVector(s2, this.hr); out.n.copy(s2); out.d = 0; out.c = null; return out;
  }
  // Surface of a limb between two joints, on the side facing `dir`.
  // Follows the limb's own capsules, or those in `list`; `r` serves when it has none.
  limb(b0, b1, u, dir, r, out, list) {
    this.joint(s4, b0); this.joint(s3, b1); s1.lerpVectors(s4, s3, u); s3.sub(s4).normalize();
    s2.copy(dir).addScaledVector(s3, -dir.dot(s3)).normalize();
    this.X.posed(); const own = this.X.on[b0];
    if (own) {
      // Start on the capsule's axis, which may sit off the bone.
      const c = own[0]; s5.subVectors(c.B, c.A); const L = s5.dot(s3);
      if (Math.abs(L) > 1e-5) { const t = clamp(s6.subVectors(s1, c.A).dot(s3) / L); s1.copy(c.A).addScaledVector(s5, t); }
      this.X.exit(s1, s2, r * this.k * 4, out, list || own);
      if (!out.c && list) this.X.exit(s1, s2, r * this.k * 4, out, own);
      if (out.c) { out.r = out.d; out.n.lerp(s2, 0.6).normalize(); out.d = 0; return out; }
    }
    out.p.copy(s1).addScaledVector(s2, r * this.k); out.n.copy(s2); out.d = 0; out.c = null; out.r = r * this.k; return out;
  }
}
const KEYS = ['lo', 'hi', 'up', 'fwd', 'left', 'head', 'lips', 'face'], s1 = V(), s2 = V(), s3 = V(), s4 = V(), s5 = V(), s6 = V(), s7 = V();

// ---------------------------------------------------------------- the solver
export class Contact {
  constructor(D) {
    this.D = D; this.B = D.B; this.O = new Other(); this.me = new Seen(); this.them = new Seen();
    this.raw = []; this.rawLips = V(); this.rawHead = V(); this.hasRaw = false;
    this.shift = V(); this.want = V(); this.drop = 0; this.wantDrop = 0;
    this.hands = [0, 1].map(() => ({ w: 0, p: V(), n: V(), f: V(), pole: V(), on: false, gap: 0, grip: false, q: Q(), fixed: false, last: 0, lp: V(), lq: Q(), lpole: V() }));
    this.legs = [0, 1].map(() => ({ on: false, p: V(), pole: V() }));
    this.trial = new Float32Array(SIZE); this.bend = [0, 0, 0]; this.wantBend = [0, 0, 0];
    this.pin = [0, 1].map(() => ({ w: 0, p: V(), q: Q(), off: V(), last: 0 }));
    this.reset();
  }
  reset() { this.fn = null; this.w = 0; this.shift.set(0, 0, 0); this.drop = 0; this.bend.fill(0); this.hasRaw = false; for (const h of this.hands) { h.on = false; h.w = 0; h.last = 0; } for (const p of this.pin) { p.w = p.last = 0; } this.sought = null; this.table = null; this.thing = null; }

  // Called each frame before solving. fn(K, phase) runs twice: 'body' then 'hands'.
  begin(fn, w, partner) { this.fn = fn; this.w = w; this.with = partner && partner.proxy && !partner.life.fresh && partner.a?.visible !== false ? partner : null; }

  get active() { return !!this.fn || this.shift.lengthSq() > 1e-8 || Math.abs(this.drop) > 1e-5 || Math.abs(this.bend[0]) + Math.abs(this.bend[1]) + Math.abs(this.bend[2]) > 1e-4 || this.hands[0].last > 0.01 || this.hands[1].last > 0.01; }

  // Solve the pose with contacts applied.
  solve(v, o, dt, fresh) {
    const B = this.B, D = this.D;
    this.v = v; this.o = o; this.dt = dt; this.fresh = fresh;
    this.want.set(0, 0, 0); this.wantDrop = 0; this.wantBend.fill(0); this.rate = 14;
    for (const h of this.hands) h.on = false;
    for (const l of this.legs) l.on = false;
    for (const p of this.pin) p.w = 0;
    const P = this.with;
    if (P) { this.O.set(D, P); if (P.B) this.them.other(this.O); }
    if (this.fn) {
      B.core(v, o); D.proxy.moved(); this.record();
      this.me.self(D); this.phase = 'body'; this.fn(this, 'body');
    } else { this.hasRaw = false; if (this.sought && this.shift.lengthSq() < 1e-6) this.sought = null; }
    const k = fresh ? 1 : 1 - Math.exp(-(this.fn ? this.rate : 8) * dt);
    this.want.multiplyScalar(this.w); this.wantDrop *= this.w;
    for (let i = 0; i < 3; i++) { this.bend[i] = lerp(this.bend[i], this.wantBend[i] * this.w, k); v[BEND[i]] += this.bend[i]; }
    this.shift.lerp(this.want, k); this.drop = lerp(this.drop, this.wantDrop, k);
    if (!this.fn && this.shift.lengthSq() < 1e-7) { this.shift.set(0, 0, 0); this.drop = 0; if (Math.abs(this.bend[0]) + Math.abs(this.bend[1]) + Math.abs(this.bend[2]) < 1e-3) this.bend.fill(0); }
    if (this.shift.lengthSq() > 1e-10 || this.drop) {
      v[C.hx] += this.shift.x; v[C.hy] += this.shift.y - this.drop; v[C.hz] += this.shift.z;
      for (let i = 0; i < 2; i++) { const g = LEG0 + i * LEGN; if (v[g + G.free] < 0.5) { v[g] += this.shift.x; v[g + 2] += this.shift.z; v[g + 1] += Math.max(0, this.shift.y); } }
    }
    B.solve(v, o); D.proxy.moved();
    if (this.fn) {
      if (P) { this.O.set(D, P); if (P.B) this.them.other(this.O); }
      this.me.self(D); this.phase = 'hands'; this.fn(this, 'hands');
    }
    let any = false;
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i];
      if (h.on) { h.last = h.w; h.lp.copy(h.p); h.lq.copy(h.q); h.lpole.copy(h.pole); }
      else if (h.last > 0.01) { h.last = fresh ? 0 : damp(h.last, 0, this.release || 12, dt); }
      if (h.last > 0.01) {
        B.placeArm(i, h.lp, h.lpole, h.lq, Math.min(1, h.last)); any = true;
        if (h.curl >= 0 && o.fingers !== false) { const a = ARM0 + i * ARMN, w = Math.min(1, h.last); B.curl(i, lerp(v[a + A.curl], h.curl, w), lerp(v[a + A.idx], h.idx, w), lerp(v[a + A.thumb], h.curl * 0.7, w)); }
      }
      const l = this.legs[i]; if (l.on) { B.placeLeg(i, l.p, l.pole); any = true; }
    }
    if (any) { B.S.write(); D.proxy.moved(); }
    // A placed prop stays with its hand, and eases back into the ordinary grip.
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i], P = this.pin[i];
      if (P.w > 0) { P.off.subVectors(P.p, h.at); P.last = P.w; } else P.w = P.last = fresh ? 0 : Math.min(h.last, damp(P.last, 0, 12, dt));
      if (P.w > 0.01) P.p.copy(B.gripOf(a1, i)).add(P.off); else P.w = P.last = 0;
    }
    for (let i = 0; i < 2; i++) { const h = this.hands[i]; if (h.on) h.gap = (h.grip ? B.gripOf(a1, i) : B.palmOf(a1, i)).distanceTo(h.at); }
  }

  // Remember the trunk as posed before any correction, so partners agree without chasing each other.
  record() {
    const X = this.D.proxy, F = frameOf(this.D); X.posed();
    if (this.raw.length !== X.torso.length) this.raw = X.torso.map(() => ({ A: V(), B: V(), r: 0 }));
    X.torso.forEach((c, i) => { const r = this.raw[i]; r.A.copy(c.A); r.B.copy(c.B); r.r = (c.r + c.r2) / 2; });
    this.rawLips.copy(F.lips); this.rawHead.copy(F.crown); this.hasRaw = true;
  }
  // The partner's uncorrected trunk in my space.
  theirRaw() {
    const P = this.with, K = P.touch, O = this.O, out = (this.traw ||= []);
    const src = K && K.hasRaw ? K.raw : (O.X.posed(), O.X.torso);
    while (out.length < src.length) out.push({ A: V(), B: V(), r: 0 });
    out.length = src.length;
    src.forEach((c, i) => { O.to(out[i].A, c.A); O.to(out[i].B, c.B); out[i].r = (c.r2 === undefined ? c.r : (c.r + c.r2) / 2) * O.k; });
    return out;
  }
  theirLips(out) { const K = this.with.touch; return K && K.hasRaw ? this.O.to(out, K.rawLips) : out.copy(this.them.lips); }

  // ------------------------------------------------------------ body
  // Slide along `dir` (horizontal, toward the partner) until the trunks are `gap` apart.
  close(dir, gap, share = 0.5, max = this.B.H * 0.3, back = this.B.H * 0.2) {
    const R = this.theirRaw(); if (!R.length || !this.raw.length) return 0;
    const at = s => { let m = Infinity; for (const a of this.raw) { a1.copy(a.A).addScaledVector(dir, s); a2.copy(a.B).addScaledVector(dir, s); for (const b of R) m = Math.min(m, segDist(a1, a2, b.A, b.B) - a.r - b.r); } return m; };
    let s = 0;
    for (let i = 0; i < 4; i++) { const e = at(s) - gap; if (Math.abs(e) < 1e-3) break; s = clamp(s + e, -back * 2, max * 2); }
    s = clamp(s * share, -back, max);
    this.want.addScaledVector(dir, s);
    return s;
  }
  // Search leans and offsets for the one that brings the lips to `p` without sinking into the partner.
  // `dir` points at the partner. Runs a few candidates per frame around the last answer.
  seek(p, dir, o = {}) {
    const B = this.B, v = this.v, t = this.trial, R = this.theirRaw(), X = this.D.proxy, S = (this.sought ||= { x: [0, 0, 0], n: 0 });
    const sx = dir.z, sz = -dir.x, lim = o.max ?? B.H * 0.35, press = o.press ?? 0.01 * B.H, rise = B.leg * (o.rise ?? 0.06), sink = B.leg * (o.sink ?? 0.35);
    const cost = x => {
      t.set(v); t[C.pitch] += x[0]; t[C.bend] += x[1]; t[C.hx] += sx * x[2]; t[C.hz] += sz * x[2];
      B.trunk(t); B.skull(t);
      const F = lipsNow(B, a3), ex = p.x - F.x, ez = p.z - F.z, ey = p.y - F.y, dy = clamp(ey, -sink, rise);
      const f = clamp(ex * dir.x + ez * dir.z, -lim, lim), mx = dir.x * f, mz = dir.z * f;
      let pen = 0;
      for (const c of X.torso) {
        a1.copy(c.a).applyQuaternion(c.j.q).add(c.j.p); a2.copy(c.b).applyQuaternion(c.j.q).add(c.j.p);
        a1.x += mx; a1.z += mz; a1.y += dy; a2.x += mx; a2.z += mz; a2.y += dy;
        for (const b of R) pen = Math.max(pen, (c.r + c.r2) / 2 + b.r - segDist(a1, a2, b.A, b.B));
      }
      S.f = f; S.dy = dy;
      return (Math.hypot(ex - mx, ey - dy, ez - mz) * 6 + Math.max(0, pen - press) * 2) / B.H + (Math.max(0, x[0]) * 2 + Math.abs(x[0]) + Math.abs(x[1])) * (o.stiff ?? 0.012) + Math.abs(dy) / B.leg * 0.04 + Math.abs(x[2]) / B.H * 0.05;
    };
    const lat = B.H * (o.lat ?? 0.03), lo = [-0.5, -0.4, -lat], hi = [0.6, 0.6, lat], st = [0.3, 0.3, lat * 0.6];
    const x = S.x; let best = cost(x);
    const full = this.fresh || S.n < (o.full ? 14 : 4) || this.dt > 0.08, rounds = full ? 5 : 1; S.n++;
    for (let r = 0; r < rounds; r++) {
      const g = full ? 1 / (1 + r * 1.5) : [0.4, 0.2, 0.08][S.n % 3];
      for (let i = 0; i < 3; i++) for (const sg of [1, -1]) {
        const old = x[i]; x[i] = clamp(old + sg * st[i] * g, lo[i], hi[i]);
        const k = cost(x); if (k < best - 1e-6) { best = k; break; } x[i] = old;
      }
    }
    cost(x);
    this.wantBend[0] += x[0]; this.wantBend[1] += x[1];
    if (S.dy < 0) this.wantDrop -= S.dy; else this.want.y += S.dy;
    this.want.x += dir.x * S.f + sx * x[2]; this.want.z += dir.z * S.f + sz * x[2];
    B.core(v, this.o); this.D.proxy.moved(); this.me.self(this.D);
  }

  // Lean aside so two heads pass rather than meet.
  part(p, share) {
    const K = this.with.touch; if (!K?.hasRaw) return;
    const F = frameOf(this.D), G = frameOf(this.with);
    this.O.to(a1, K.rawHead); a2.copy(F.crown);
    const need = (F.cr + G.cr * this.O.k) * 0.95, sx = p.uz, sz = -p.ux;
    a2.x += this.want.x / share; a2.z += this.want.z / share;
    const dx = a2.x - a1.x, dy = a2.y - a1.y, dz = a2.z - a1.z, lat = dx * sx + dz * sz, along = dx * p.ux + dz * p.uz;
    const rest = need * need - dy * dy - along * along; if (rest <= 0) return;
    const more = Math.max(0, Math.sqrt(rest) - lat) * share;
    this.wantBend[2] += clamp(more / Math.max(0.1, this.B.torso * 1.3), 0, 0.3);
  }

  // ------------------------------------------------------------ hands
  reachOf(k, p) { return this.B.arms[k].a.p.distanceTo(p) / (this.B.arm + this.B.palm * 0.6); }

  // Lay palm k on surface point p with outward normal n. f hints the finger direction.
  palm(k, p, n, f, w = 1, o = NONE) {
    const B = this.B, h = this.hands[k], s = k ? -1 : 1, L = B.arms[k];
    w *= this.w * (o.w ?? 1); if (w <= 0.01) return false;
    const nn = a1.copy(n).normalize();
    // Fingers continue the line of the arm unless told otherwise.
    const ff = a2.copy(f || a3.subVectors(p, L.a.p));
    ff.addScaledVector(nn, -ff.dot(nn)); if (ff.lengthSq() < 1e-6) ff.set(0, 1, 0).addScaledVector(nn, -nn.y); if (ff.lengthSq() < 1e-6) ff.set(1, 0, 0);
    ff.normalize();
    const at = (h.at ||= V()).copy(p).addScaledVector(nn, o.lift || 0);
    h.grip = !!o.grip;
    B.handQ(h.q, k, ff, a3.copy(nn).negate());
    if (h.grip) a4.set(s * B.grip.x, B.grip.y, B.grip.z); else a4.set(s * B.palm, -B.thick, 0);
    h.p.copy(at).sub(a4.applyQuaternion(h.q));
    this.elbow(k, h, o);
    h.on = true; h.w = w; h.n.copy(nn);
    h.curl = o.curl ?? -1; h.idx = o.idx ?? h.curl;
    return true;
  }
  // Put the grip point of hand k at p with an explicit hand rotation.
  hold(k, p, q, w = 1, o = NONE) {
    const B = this.B, h = this.hands[k], s = k ? -1 : 1;
    w *= this.w; if (w <= 0.01) return false;
    (h.at ||= V()).copy(p); h.grip = true; h.q.copy(q);
    h.p.copy(p).sub(a4.set(s * B.grip.x, B.grip.y, B.grip.z).applyQuaternion(q));
    this.elbow(k, h, o); h.on = true; h.w = w;
    h.curl = o.curl ?? -1; h.idx = o.idx ?? h.curl;
    return true;
  }
  // Choose where the elbow goes, swinging it clear of whatever the arm wraps around.
  elbow(k, h, o) {
    const B = this.B, L = B.arms[k], s = k ? -1 : 1, S = L.a.p;
    const pole = h.pole;
    if (o.pole) pole.copy(o.pole); else pole.set(s * 0.7, -0.7, -0.1).applyQuaternion(B.cq);
    const avoid = o.avoid; if (!avoid || !avoid.length) return;
    const d = a5.subVectors(h.p, S); let len = d.length(); if (len < 1e-5) return; d.divideScalar(len); len = Math.min(len, L.len * 0.999);
    const along = (L.l1 * L.l1 - L.l2 * L.l2 + len * len) / (2 * len), r = Math.sqrt(Math.max(0, L.l1 * L.l1 - along * along));
    const base = a6.copy(pole).addScaledVector(d, -pole.dot(d)); if (base.lengthSq() < 1e-6) base.set(s, 0, 0); base.normalize();
    let best = -Infinity, pick = 0;
    for (let i = -4; i <= 4; i++) {
      const ang = i * 0.35; a7.copy(base).applyAxisAngle(d, ang);
      a8.copy(S).addScaledVector(d, along).addScaledVector(a7, r);
      let clear = Infinity;
      for (const c of avoid) {
        const R = (c.r + c.r2) / 2;
        clear = Math.min(clear, segDist(a8, h.p, c.A, c.B) - R - B.armR * 0.6 + B.armR * 0.5, capDist(a8, c.A, c.B, c.r, c.r2, H2) - B.armR * 0.8);
      }
      const score = Math.min(clear, B.armR * 0.5) * 4 / B.arm - Math.abs(ang) * 0.12;
      if (score > best) { best = score; pick = ang; }
    }
    // Ease between choices so elbows never snap.
    h.ang = this.fresh || h.last < 0.05 || h.ang === undefined ? pick : damp(h.ang, pick, 10, this.dt);
    pole.copy(base).applyAxisAngle(d, h.ang);
  }

  // Palm on another's torso, sliding round toward the near side until it is within reach.
  wrap(k, who, u, ang, w = 1, o = NONE) {
    const s = k ? -1 : 1, lim = o.lim ?? 0.93;
    // `ang` is measured from the side facing me, positive toward my left.
    const toMe = a1.subVectors(this.me.lo, who.lo); toMe.addScaledVector(who.up, -toMe.dot(who.up)).normalize();
    const face = o.abs ? 0 : Math.atan2(toMe.dot(who.left), toMe.dot(who.fwd));
    // Turning toward my left goes round their right.
    const sgn = o.abs ? 1 : -1;
    let A = Math.abs(ang); const dirn = Math.sign(ang) || s;
    const target = (A, u) => who.spot(u, face + sgn * dirn * A, H1);
    let U = u; target(A, U);
    for (let i = 0; i < 14 && this.reachOf(k, H1.p) > lim; i++) {
      if (!o.abs && A > 0.5) A -= 0.18; else if (o.slide !== false) U = clamp(U + (this.B.arms[k].a.p.y > H1.p.y ? 0.06 : -0.06), 0.05, 1.05); else break;
      target(A, U);
    }
    if (this.reachOf(k, H1.p) > lim + 0.05) {
      // Still out of reach: settle for the nearest part of them.
      const S = this.B.arms[k].a.p; a1.subVectors(H1.p, S).setLength(this.B.arm * 0.8).add(S);
      who.X.near(a1, H1, who.torso);
      // Among overlapping capsules the nearest surface may lie buried in another.
      if (H1.c && H1.d < 0) { a2.subVectors(a1, s7.lerpVectors(who.lo, who.hi, U)); if (a2.lengthSq() > 1e-8) { who.X.exit(s7, a2.normalize(), who.B.H * who.k, H2, who.torso); if (H2.c) { H1.p.copy(H2.p); H1.n.copy(H2.n); } } }
      if (this.reachOf(k, H1.p) > lim + 0.12) return false;
    }
    const p = (this._p ||= V()).copy(H1.p), n = (this._n ||= V()).copy(H1.n);
    // Fingers carry on around the body.
    const f = (this._f ||= V());
    if (o.f) f.copy(o.f); else { f.crossVectors(who.up, n).multiplyScalar(sgn * dirn); f.addScaledVector(who.up, o.rise ?? 0.15); }
    return this.palm(k, p, n, f, w, { avoid: who.torso, pole: o.pole, lift: o.lift });
  }
  // Palm on another's head.
  cup(k, who, x, y, z, w = 1, o = NONE) {
    who.skull(x, y, z, H1);
    if (this.reachOf(k, H1.p) > (o.lim ?? 1.05)) return false;
    return this.palm(k, (this._p ||= V()).copy(H1.p), (this._n ||= V()).copy(H1.n), o.f || who.up, w, o);
  }
  // Palm on the nearest surface of a set of capsules.
  onto(k, who, near, w = 1, o = NONE) {
    who.X.near(near, H1, o.list || who.torso); if (!H1.c) return false;
    return this.palm(k, (this._p ||= V()).copy(H1.p), (this._n ||= V()).copy(H1.n), o.f, w, o);
  }
  // Both partners' palms meet at a shared point. n points from my palm toward theirs.
  clasp(k, p, n, f, w = 1, o = NONE) { return this.palm(k, p, a3n.copy(n).negate(), f, w, o); }
  // Close hand k round a shaft running along `axis` (toward the thumb), knuckles toward f.
  shaft(k, p, axis, f, w = 1, o = NONE) {
    const hq = (this._hq ||= Q());
    a2.copy(f).addScaledVector(axis, -f.dot(axis)); if (a2.lengthSq() < 1e-6) a2.subVectors(p, this.B.arms[k].a.p);
    align(hq, k ? NX : X, Z, a2, axis);
    return this.hold(k, p, hq, w, o.curl === undefined ? { pole: o.pole, curl: 0.85 } : o);
  }
  // Hold the prop in hand k with its origin at p and rotation q. o.at is where on the prop the grip sits.
  // With o.axis the fist closes round that axis; otherwise f and n orient the hand.
  prop(k, p, q, f, n, w = 1, o = NONE) {
    const g = (this._g ||= V()); if (o.at) g.copy(o.at).applyQuaternion(q).add(p); else g.copy(p);
    let ok;
    if (o.axis) ok = this.shaft(k, g, o.axis, f, w, o);
    else { const hq = (this._hq ||= Q()); this.B.handQ(hq, k, f, n); ok = this.hold(k, g, hq, w, o); }
    if (!ok) return false;
    const P = this.pin[k]; P.p.copy(p); P.q.copy(q); P.w = Math.min(1, w * this.w); return true;
  }
  // Pull a grip target back within reach of arm k.
  within(k, p, lim = 0.95) { const S = this.B.arms[k].a.p, max = (this.B.arm + this.B.palm * 0.6) * lim, d = S.distanceTo(p); if (d > max) p.lerp(S, 1 - max / d); return p; }
  leg(k, p, pole) { const l = this.legs[k]; l.on = true; l.p.copy(this.B.legs[k].end).lerp(p, this.w); l.pole.copy(pole); }
}
const NONE = {}, a3n = V(), NX = V(-1, 0, 0), BEND = [C.pitch, C.bend, C.lean];
const lipsNow = (B, out) => B.onHead(out, B.mouth.x, B.mouth.y, B.mouth.z + skullOf(B).lip);
export { UP, DOWN };
