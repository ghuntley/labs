// The volume of a body as capsules riding its bones, for contact between bodies.
// Uses fig.proxy when the figure supplies one, otherwise builds the same shape from fig.body.
import { clamp, lerp } from '../core/math.js';
import { V, Q, euler } from './skel.js';

const t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q();
const vec = a => (a.isVector3 ? a.clone() : V(a[0], a[1], a[2]));

export class Proxy {
  constructor(fig, S, build) {
    this.fig = fig; this.S = S; this.build = build; this.src = undefined; this.caps = this.core = this.torso = this.heads = this.legs = this.skirts = []; this.on = {}; this.stamp = -1; this.n = 0;
  }
  load() {
    const given = Array.isArray(this.fig.proxy) && this.fig.proxy.length ? this.fig.proxy : null;
    if (given === this.src) return;
    this.src = given; this.given = !!given;
    const H = this.fig.height || 1.8;
    const make = (c, own) => {
      const j = c && this.S.j[c.bone]; if (!j || !c.a || !(c.r > 0)) return null;
      const a = vec(c.a), b = vec(c.b || c.a), r2 = c.r2 ?? c.r;
      if (!own && !(Number.isFinite(a.x + a.y + a.z + b.x + b.y + b.z + r2) && r2 > 0 && Math.max(c.r, r2) < H && a.length() < H * 1.5 && b.length() < H * 1.5)) return null;
      return { name: c.name || c.bone, part: c.part || 'torso', bone: c.bone, j, a, b, r: c.r, r2, A: V(), B: V(), ra: V().addVectors(j.rest, a), rb: V().addVectors(j.rest, b) };
    };
    this.caps = given ? given.map(c => make(c, false)).filter(Boolean) : [];
    // Parts a supplied proxy leaves out come from the built-in one.
    const have = new Set(this.caps.map(c => c.part));
    if (!given || !have.has('torso') || !have.has('head') || !have.has('leg') || (this.S.j.hand_l && !have.has('arm'))) {
      for (const c of this.build()) if (!have.has(c.part)) { const m = make(c, true); if (m) this.caps.push(m); }
    }
    if (given) for (const s of ['_l', '_r']) mendKnee(this.caps, this.S, s);
    this.core = this.caps.filter(c => c.part === 'torso' || c.part === 'head' || c.part === 'neck');
    this.torso = this.caps.filter(c => c.part === 'torso'); this.heads = this.caps.filter(c => c.part === 'head');
    this.legs = this.caps.filter(c => c.part === 'leg'); this.skirts = this.caps.filter(c => c.part === 'skirt');
    this.on = {};
    for (const c of this.caps) if (c.part === 'leg' || c.part === 'arm') (this.on[c.bone] ||= []).push(c);
    this.stamp = -1;
  }
  // Mark the skeleton as changed.
  moved() { this.n++; }
  // Capsules in this body's model space for the solved pose.
  posed() {
    if (this.src === undefined || (this.fig.proxy !== this.src && Array.isArray(this.fig.proxy) && this.fig.proxy.length)) this.load();
    if (this.stamp !== this.n) {
      this.stamp = this.n;
      for (const c of this.caps) { c.A.copy(c.a).applyQuaternion(c.j.q).add(c.j.p); c.B.copy(c.b).applyQuaternion(c.j.q).add(c.j.p); }
    }
    return this.caps;
  }
  // Nearest surface to p. Fills out { d, p, n, c }; d < 0 inside.
  near(p, out, list = this.caps, rest = false) {
    if (!rest) this.posed();
    out.d = Infinity; out.c = null;
    for (const c of list) {
      const d = capDist(p, rest ? c.ra : c.A, rest ? c.rb : c.B, c.r, c.r2, hit);
      if (d < out.d) { out.d = d; out.c = c; out.p.copy(hit.p); out.n.copy(hit.n); }
    }
    return out;
  }
  // Where a ray from inside the body leaves it: the outermost surface along dir within `max`.
  exit(o, dir, max, out, list = this.torso, rest = false) {
    if (!rest) this.posed();
    let best = -1;
    for (const c of list) {
      const A = rest ? c.ra : c.A, B = rest ? c.rb : c.B;
      const t = rayExit(o, dir, A, B, c.r, c.r2);
      if (t > best && t <= max) { best = t; out.c = c; }
    }
    if (best < 0) { out.d = Infinity; out.c = null; return out; }
    out.p.copy(o).addScaledVector(dir, best); out.d = best;
    const c = out.c; capDist(out.p, rest ? c.ra : c.A, rest ? c.rb : c.B, c.r, c.r2, hit); out.n.copy(hit.n);
    return out;
  }
  // Deepest overlap between two sets of capsules, the second given in this one's space.
  static overlap(A, B) {
    let worst = Infinity;
    for (const a of A) for (const b of B) { const d = segDist(a.A, a.B, b.A, b.B) - (a.r + a.r2 + b.r + b.r2) / 2; if (d < worst) worst = d; }
    return worst;
  }
}

// A tunic hem fitted as part of the thigh leaves the knee far thicker than the shin below it.
// Taper such a thigh down to meet its shin.
function mendKnee(caps, S, s) {
  const th = caps.filter(c => c.part === 'leg' && c.bone === 'thigh' + s), sh = caps.find(c => c.part === 'leg' && c.bone === 'shin' + s);
  if (th.length !== 1 || !sh) return;
  const c = th[0], knee = S.j['shin' + s].rest;
  if (c.rb.distanceTo(knee) > c.ra.distanceTo(knee) || c.r2 <= sh.r * 1.55) return;
  c.r2 = sh.r * 1.15; c.r = Math.min(c.r, c.r2 * 1.35);
  c.rb.lerp(knee, 0.8); c.b.subVectors(c.rb, c.j.rest); c.mended = true;
}

export const mkHit = () => ({ d: Infinity, p: V(), n: V(), c: null });
const hit = mkHit();

export function capDist(p, A, B, r, r2, out) {
  t1.subVectors(B, A); const L = t1.lengthSq();
  const u = L > 1e-12 ? clamp(t2.subVectors(p, A).dot(t1) / L) : 0;
  t3.copy(A).addScaledVector(t1, u);
  out.n.subVectors(p, t3); const l = out.n.length(), R = lerp(r, r2, u);
  if (l > 1e-9) out.n.divideScalar(l); else out.n.set(0, 0, 1);
  out.p.copy(t3).addScaledVector(out.n, R);
  return (out.d = l - R);
}
// Distance along the ray at which it leaves the capsule, or -1.
// Sampled by spheres along the axis, then refined about the best of them.
function rayExit(o, d, A, B, r, r2) {
  t1.subVectors(B, A); const len = t1.length(), n = Math.min(8, Math.ceil(len / Math.max(1e-4, Math.min(r, r2) * 0.5)));
  let best = -1, at = 0;
  for (let i = 0; i <= n; i++) { const t = ballExit(o, d, A, n ? i / n : 0, r, r2); if (t > best) { best = t; at = i; } }
  if (n && best >= 0) {
    let lo = Math.max(0, (at - 1) / n), hi = Math.min(1, (at + 1) / n);
    for (let i = 0; i < 8; i++) {
      const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3, a = ballExit(o, d, A, m1, r, r2), b = ballExit(o, d, A, m2, r, r2);
      if (a > best) best = a; if (b > best) best = b;
      if (a < b) lo = m1; else hi = m2;
    }
  }
  return best;
}
function ballExit(o, d, A, u, r, r2) {
  const R = lerp(r, r2, u); t2.copy(A).addScaledVector(t1, u).sub(o);
  const s = t2.dot(d), q = R * R - (t2.lengthSq() - s * s);
  return q > 0 ? s + Math.sqrt(q) : -1;
}
// Closest distance between segments.
export function segDist(p1, q1, p2, q2) {
  const d1 = t1.subVectors(q1, p1), d2 = t2.subVectors(q2, p2), r = t3.subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r); let s = 0, t = 0;
  if (a <= 1e-12 && e <= 1e-12) return r.length();
  if (a <= 1e-12) t = clamp(f / e);
  else {
    const c = d1.dot(r);
    if (e <= 1e-12) s = clamp(-c / a);
    else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den > 1e-12 ? clamp((b * f - c * e) / den) : 0; t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    }
  }
  return t4.copy(p1).addScaledVector(d1, s).sub(p2).addScaledVector(d2, -t).length();
}

// ---------------------------------------------------------------- fallback shapes
function maker(S) {
  const out = [];
  const add = (name, part, bone, a, b, r, r2 = r) => { const j = S.j[bone]; if (!j) return; out.push({ name, part, bone, a: [a[0] - j.rest.x, a[1] - j.rest.y, a[2] - j.rest.z], b: [b[0] - j.rest.x, b[1] - j.rest.y, b[2] - j.rest.z], r, r2 }); };
  return { out, add };
}
const P3 = v => [v.x, v.y, v.z];

// Head centre and radius of a biped in rest space.
export function skullOf(B) {
  if (B.skullM) return B.skullM;
  const fit = fitSkull(B); if (fit) return (B.skullM = fit);
  const top = Math.min(B.top, B.eye.y + B.face * 0.5), chin = B.mouth.y - (B.eye.y - B.mouth.y) * 0.6;
  const r = clamp(Math.max((top - chin) * 0.5, B.face * 0.36), B.H * 0.05, B.H * 0.25);
  const front = lerp(B.eye.z, B.mouth.z, 0.4);
  return { c: V(0, (top + chin) / 2, front - r * 0.95), r, lip: 0, nose: r * 0.25 };
}
// Measure the head from the face mesh, when the figure has one in bind pose.
function fitSkull(B) {
  let mesh = null; B.fig.root?.traverse?.(o => { if (!mesh && o.isSkinnedMesh && o.name === 'face') mesh = o; });
  const P = mesh?.geometry?.attributes?.position; if (!P || P.count < 200) return null;
  const m = B.mouth, e = B.eye, span = Math.max(1e-3, e.y - m.y), step = Math.max(1, P.count >> 12);
  let lip = -Infinity, nose = -Infinity, w = 0, back = Infinity, top = -Infinity, chin = Infinity;
  for (let i = 0; i < P.count; i += step) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ax = Math.abs(x);
    if (ax < span * 0.25) {
      if (Math.abs(y - m.y) < span * 0.15 && z > lip) lip = z;
      if (y > m.y && y < e.y && z > nose) nose = z;
      if (z > m.z - span && y < chin && y > m.y - span * 2) chin = y;
    }
    if (Math.abs(y - e.y) < span * 0.3 && ax > w && ax < span * 3) w = ax;
    if (ax < span && y > m.y && z < back) back = z;
    if (ax < span && y > top) top = y;
  }
  if (!Number.isFinite(lip) || !Number.isFinite(nose) || w <= 0 || Math.abs(lip - m.z) > span) return null;
  top = Math.min(top, e.y + span * 2.2); if (!Number.isFinite(chin)) chin = m.y - span * 0.7;
  const r = clamp(Math.min(w, (top - chin) * 0.55, B.face * 0.36), span * 0.8, B.H * 0.25), front = lerp(e.z, lip, 0.5);
  const depth = clamp(front - back, r * 1.6, r * 2.6);
  return { c: V(0, (top + chin) / 2, front - depth / 2), r: (r + depth / 2) / 2, lip: clamp(lip - m.z, -span * 0.3, span * 0.3), nose: clamp(nose - lip, 0, span) };
}

export function bipedCaps(B) {
  const S = B.S, J = S.j, { out, add } = maker(S);
  // Torso: slices of the outline, each a row of capsules across the width.
  const y0 = B.rows[0][0], y1 = Math.max(B.rows[B.rows.length - 1][0], B.sh.y - B.armR);
  const bones = ['hips', 'spine', 'chest', 'upperchest'].map(n => J[n]);
  const boneAt = y => { let b = bones[0]; for (const j of bones) if (j.rest.y <= y + B.torso * 0.08) b = j; return b.n; };
  const N = 5;
  for (let i = 0; i < N; i++) {
    const y = lerp(y0 + (y1 - y0) * 0.1, y1 - (y1 - y0) * 0.08, i / (N - 1));
    let [w, f, b] = B.girth(y);
    if (y > B.rows[B.rows.length - 1][0]) { const k = clamp((y - B.rows[B.rows.length - 1][0]) / (B.torso * 0.3)); w *= 1 - k * 0.25; f *= 1 - k * 0.3; b *= 1 - k * 0.2; }
    const cz = (f - b) / 2, d = Math.max(1e-3, (f + b) / 2), r = Math.min(d, w), half = Math.max(0, w - r), bone = boneAt(y);
    const seg = (y1 - y0) / N * 0.25;
    if (half > r * 0.15) add(`torso${i}`, 'torso', bone, [-half, y, cz], [half, y, cz], r);
    else add(`torso${i}`, 'torso', bone, [0, y - seg, cz], [0, y + seg, cz], r);
  }
  const H = skullOf(B);
  add('head', 'head', 'head', [0, H.c.y - H.r * 0.15, H.c.z], [0, H.c.y + H.r * 0.15, H.c.z], H.r * 0.95);
  if (J.neck) add('neck', 'neck', 'neck', P3(J.neck.rest), P3(J.head.rest), Math.max(B.armR, H.r * 0.45));
  for (const [s, k] of [['_l', 1], ['_r', -1]]) {
    const ua = J['upperarm' + s].rest, fa = J['forearm' + s].rest, ha = J['hand' + s].rest, th = J['thigh' + s].rest, sh = J['shin' + s].rest, ft = J['foot' + s].rest;
    add('upperarm' + s, 'arm', 'upperarm' + s, P3(ua), P3(fa), B.armR, B.armR * 0.85);
    add('forearm' + s, 'arm', 'forearm' + s, P3(fa), P3(ha), B.armR * 0.85, B.armR * 0.65);
    add('hand' + s, 'hand', 'hand' + s, [ha.x + k * B.palm * 0.5, ha.y, ha.z], [ha.x + k * B.palm * 1.5, ha.y, ha.z], B.armR * 0.6);
    add('thigh' + s, 'leg', 'thigh' + s, P3(th), P3(sh), B.legR, B.legR * 0.75);
    add('shin' + s, 'leg', 'shin' + s, P3(sh), P3(ft), B.legR * 0.72, B.legR * 0.5);
    add('foot' + s, 'foot', 'foot' + s, P3(ft), [ft.x, ft.y + B.toe.y, ft.z + B.toe.z], Math.max(B.legR * 0.5, ft.y * 0.8));
    if (B.skirt) add('skirt' + s, 'skirt', 'thigh' + s, P3(th), [ft.x * 1.3, lerp(th.y, ft.y, 0.8), ft.z], B.legR * 1.3, B.legR * 2.6);
  }
  return out;
}

export function quadCaps(F, fig) {
  const S = F.S, J = S.j, { out, add } = maker(S), g = F.girth, b = fig.body || {};
  const top = b.backY || F.hip.y + g * 0.7, y = top - g;
  const z0 = F.hip.z - g * 0.3, z1 = F.chest.z + g * 0.1;
  add('rump', 'torso', 'hips', [0, y, z0], [0, y, lerp(z0, z1, 0.33)], g);
  add('barrel', 'torso', 'spine', [0, y, lerp(z0, z1, 0.33)], [0, y, lerp(z0, z1, 0.66)], g);
  add('chest', 'torso', 'upperchest', [0, y, lerp(z0, z1, 0.66)], [0, y + g * 0.1, z1], g * 0.95);
  if (J.neck) add('neck', 'neck', 'neck', P3(J.neck.rest), P3(J.head.rest), g * 0.6, g * 0.42);
  const hc = V(0, F.eye.y - g * 0.2, F.eye.z - g * 0.1), m = F.mouth.clone().lerp(hc, 0.25);
  add('head', 'head', 'head', P3(hc), P3(m), g * 0.55, g * 0.35);
  for (const L of F.legs) {
    add(L.j1.n, 'leg', L.j1.n, P3(L.j1.rest), P3(L.j2.rest), g * 0.45, g * 0.32);
    add(L.j2.n, 'leg', L.j2.n, P3(L.j2.rest), P3(L.j3.rest), g * 0.3, g * 0.2);
    add(L.j3.n, 'leg', L.j3.n, P3(L.j3.rest), P3(L.j4.rest), g * 0.18);
  }
  return out;
}

// ---------------------------------------------------------------- another body, seen from this one
// Maps points between the model spaces of two drivers, using where each root is now.
export class Other {
  constructor() { this.q = Q(); this.qi = Q(); this.o = V(); this.k = 1; this.caps = []; this.core = []; this.torso = []; this.heads = []; this.legs = []; this.skirts = []; this.on = {}; this.D = null; this.stamp = -1; }
  set(me, D) {
    const a = me.fig.root, b = D.fig.root;
    this.D = D; this.X = D.proxy; this.S = D.B ? D.B.S : D.F.S;
    // For bodies the game moves directly, trust the actor over a root that may not have been placed yet.
    const pa = rootPos(me, t1), pb = rootPos(D, t2), qa = rootRot(me, qa_), qb = rootRot(D, qb_);
    // Someone riding on me will be drawn at my socket as it is now.
    const seat = me.a && D.a?.mount?.on === me.a && typeof D.a.mount.seat === 'string' ? D.a.mount.seat : null;
    const sk = seat && me.fig.def?.sockets?.[seat], sj = sk && (me.B || me.F).S.j[sk.bone];
    if (sj) { pb.set(sk.pos[0], sk.pos[1], sk.pos[2]).applyQuaternion(sj.q).add(sj.p).multiplyScalar(a.scale.x || 1).applyQuaternion(qa).add(pa); pb.y += D.a.data?.lift || 0; }
    this.k = (b.scale.x || 1) / (a.scale.x || 1);
    q1.copy(qa).invert();
    this.q.multiplyQuaternions(q1, qb); this.qi.copy(this.q).invert();
    this.o.subVectors(pb, pa).applyQuaternion(q1).divideScalar(a.scale.x || 1);
    this.stamp = -1; this.me = me;
    return this;
  }
  // Their model space → mine, and back.
  to(out, p) { return out.copy(p).multiplyScalar(this.k).applyQuaternion(this.q).add(this.o); }
  from(out, p) { return out.subVectors(p, this.o).applyQuaternion(this.qi).divideScalar(this.k); }
  dir(out, d) { return out.copy(d).applyQuaternion(this.q); }
  // A joint of theirs, or a rest-space point carried by it, in my space.
  at(out, bone, x = 0, y = 0, z = 0) { const j = this.S.j[bone]; t4.set(x, y, z).applyQuaternion(j.q).add(j.p); return this.to(out, t4); }
  rest(out, bone, p) { const j = this.S.j[bone]; t4.subVectors(p, j.rest).applyQuaternion(j.q).add(j.p); return this.to(out, t4); }
  posed() {
    const src = this.X.posed();
    if (this.stamp === this.X.stamp && this.caps.length === src.length) return this.caps;
    this.stamp = this.X.stamp;
    if (this.caps.length !== src.length || this.capsOf !== src) {
      this.capsOf = src; this.caps = src.map(c => ({ name: c.name, part: c.part, bone: c.bone, src: c, A: V(), B: V(), r: 0, r2: 0 }));
      this.core = this.caps.filter(c => c.part === 'torso' || c.part === 'head' || c.part === 'neck');
      this.torso = this.caps.filter(c => c.part === 'torso'); this.heads = this.caps.filter(c => c.part === 'head');
      this.legs = this.caps.filter(c => c.part === 'leg'); this.skirts = this.caps.filter(c => c.part === 'skirt');
      this.on = {};
      for (const c of this.caps) if (c.part === 'leg' || c.part === 'arm') (this.on[c.bone] ||= []).push(c);
    }
    for (const c of this.caps) { this.to(c.A, c.src.A); this.to(c.B, c.src.B); c.r = c.src.r * this.k; c.r2 = c.src.r2 * this.k; }
    return this.caps;
  }
  near(p, out, list) { this.posed(); return Proxy.prototype.near.call(NO, p, out, list || this.caps); }
  exit(o, dir, max, out, list) { this.posed(); return Proxy.prototype.exit.call(NO, o, dir, max, out, list || this.torso); }
}
const NO = { posed() {} }, qa_ = Q(), qb_ = Q();
function rootPos(D, out) { const a = D.a; return a && !a.mount && a.pos ? out.set(a.pos[0], a.pos[1], a.pos[2]) : out.copy(D.fig.root.position); }
function rootRot(D, out) { const a = D.a; return a && !a.mount && a.pos ? euler(out, a.pitch || 0, a.yaw || 0, -(a.roll || 0)) : out.copy(D.fig.root.quaternion); }
