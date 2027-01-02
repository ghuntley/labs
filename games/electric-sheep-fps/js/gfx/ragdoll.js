// A body struck down in a fight. It goes down along one of a handful of authored falls, chosen and turned
// to suit the blow and the floor around it. Where it meets a wall, furniture or broken ground it is let go,
// and points joined by sticks carry it the rest of the way under gravity.
// No rendering here. Poses are { q, h } as in actors.js; points live in world metres.
import { T } from '../../core/tuning.js';
import { clamp, sat, smooth, rng, wrap } from '../../core/util.js';

// ------------------------------------------------------------ quaternions in flat arrays
function qmul(o, i, a, ai, b, bi) {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
function qnorm(o, i) { const l = Math.hypot(o[i], o[i + 1], o[i + 2], o[i + 3]) || 1; o[i] /= l; o[i + 1] /= l; o[i + 2] /= l; o[i + 3] /= l; }
function qinv(o, i, a, ai) { o[i] = -a[ai]; o[i + 1] = -a[ai + 1]; o[i + 2] = -a[ai + 2]; o[i + 3] = a[ai + 3]; }
function qrot(o, i, q, qi, x, y, z) {
  const qx = q[qi], qy = q[qi + 1], qz = q[qi + 2], qw = q[qi + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[i] = x + qw * tx + qy * tz - qz * ty; o[i + 1] = y + qw * ty + qz * tx - qx * tz; o[i + 2] = z + qw * tz + qx * ty - qy * tx;
}
function qnlerp(o, i, a, ai, b, bi, t) {
  const s = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3] < 0 ? -1 : 1;
  for (let k = 0; k < 4; k++) o[i + k] = a[ai + k] + (b[bi + k] * s - a[ai + k]) * t;
  qnorm(o, i);
}
// Shortest turn from one direction to another.
function qfromto(o, ax, ay, az, bx, by, bz) {
  const la = Math.hypot(ax, ay, az) || 1, lb = Math.hypot(bx, by, bz) || 1; ax /= la; ay /= la; az /= la; bx /= lb; by /= lb; bz /= lb;
  const d = ax * bx + ay * by + az * bz;
  if (d < -0.9999) { if (Math.abs(ax) < 0.9) { o[0] = 0; o[1] = -az; o[2] = ay; } else { o[0] = az; o[1] = 0; o[2] = -ax; } o[3] = 0; }
  else { o[0] = ay * bz - az * by; o[1] = az * bx - ax * bz; o[2] = ax * by - ay * bx; o[3] = 1 + d; }
  qnorm(o, 0);
}
// The rotation that carries the bind axes onto a frame whose x axis is `x` and whose y axis lies toward `y`.
function qframe(o, i, xx, xy, xz, yx, yy, yz) {
  let l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  let zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx; l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  yx = zy * xz - zz * xy; yy = zz * xx - zx * xz; yz = zx * xy - zy * xx;
  const tr = xx + yy + zz;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); o[i + 3] = 0.25 / s; o[i] = (yz - zy) * s; o[i + 1] = (zx - xz) * s; o[i + 2] = (xy - yx) * s; }
  else if (xx > yy && xx > zz) { const s = 2 * Math.sqrt(1 + xx - yy - zz); o[i + 3] = (yz - zy) / s; o[i] = 0.25 * s; o[i + 1] = (yx + xy) / s; o[i + 2] = (zx + xz) / s; }
  else if (yy > zz) { const s = 2 * Math.sqrt(1 + yy - xx - zz); o[i + 3] = (zx - xz) / s; o[i] = (yx + xy) / s; o[i + 1] = 0.25 * s; o[i + 2] = (zy + yz) / s; }
  else { const s = 2 * Math.sqrt(1 + zz - xx - yy); o[i + 3] = (xy - yx) / s; o[i] = (zx + xz) / s; o[i + 1] = (zy + yz) / s; o[i + 2] = 0.25 * s; }
  qnorm(o, i);
}

// ------------------------------------------------------------ the points
const JOINTS = ['hips', 'chest2', 'neck', 'head', null, 'uaL', 'faL', 'handL', 'uaR', 'faR', 'handR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR', null, null];
export const P_ = { PEL: 0, CHE: 1, NEC: 2, HED: 3, TOP: 4, SL: 5, EL: 6, HL: 7, SR: 8, ER: 9, HR: 10, TL: 11, KL: 12, FL: 13, TR: 14, KR: 15, FR: 16 };
const { PEL, CHE, NEC, HED, TOP, SL, EL, HL, SR, ER, HR, TL, KL, FL, TR, KR, FR } = P_;
// BEL and BRV float in front of the pelvis and the chest. They give each a facing and touch nothing.
const BEL = 17, BRV = 18, SOLID = 17, N = JOINTS.length;
const RAD = [0.11, 0.12, 0.08, 0.1, 0.09, 0.07, 0.05, 0.04, 0.07, 0.05, 0.04, 0.1, 0.065, 0.075, 0.1, 0.065, 0.075, 0, 0];
const MASS = [3, 3, 1.2, 1, 0.8, 1.2, 0.7, 0.5, 1.2, 0.7, 0.5, 2, 1.2, 0.8, 2, 1.2, 0.8, 1, 1];
const INV = MASS.map(m => 1 / m);
const H = 1 / 120;
const _a = new Float64Array(4), _b = new Float64Array(4), _c = new Float64Array(4), _v = new Float64Array(3), _w = new Float64Array(3), ID = Float64Array.of(0, 0, 0, 1);
const CORE = [PEL, CHE, TOP]; // parts that hand the body to physics when they strike something

// ------------------------------------------------------------ authored falls
export const FALLS = { list: [], by: {} };
// Each fall is kept as authored and mirrored. `lib` holds { bones, clips, q, h } decoded from falls.bin.
export function setFalls({ bones, clips, q, h }) {
  const nb = bones.length, S = nb * 4, swap = bones.map(b => { const o = /L$/.test(b) ? b.slice(0, -1) + 'R' : /R$/.test(b) ? b.slice(0, -1) + 'L' : b; return bones.indexOf(o); });
  FALLS.list = []; FALLS.by = {}; FALLS.nb = nb;
  FALLS.arm = Uint8Array.from(bones, b => (/^(clav|ua|fa|hand|fing)/.test(b) ? 1 : 0));
  for (const [name, c] of Object.entries(clips)) for (const m of [0, 1]) {
    const Q = Float32Array.from(q.subarray(c.o * S, (c.o + c.n) * S)), Hh = Float32Array.from(h.subarray(c.o * 3, (c.o + c.n) * 3));
    if (m) for (let f = 0; f < c.n; f++) {
      for (let b = 0; b < nb; b++) { const a = c.o * S + f * S + swap[b] * 4, d = f * S + b * 4; Q[d] = q[a]; Q[d + 1] = -q[a + 1]; Q[d + 2] = -q[a + 2]; Q[d + 3] = q[a + 3]; }
      Hh[f * 3] = -Hh[f * 3];
    }
    const F = { name, kind: c.kind, mirror: !!m, n: c.n, d: c.d, thud: c.thud, dir: m ? -c.dir : c.dir, cover: c.cover.map((v, i) => (m && i % 2 === 0 ? -v : v)),
      path: c.path.map((v, i) => (m && (i % 5 === 1 || i % 5 === 3) ? -v : v)), q: Q, h: Hh };
    FALLS.list.push(F); (FALLS.by[name] ||= []).push(F);
  }
}
function sampleFall(F, t, out) {
  const S = FALLS.nb * 4, x = sat(t / F.d) * (F.n - 1), i = Math.min(F.n - 2, x | 0), f = x - i, a = i * S, Q = F.q;
  for (let k = 0; k < S; k++) out.q[k] = Q[a + k] + (Q[a + S + k] - Q[a + k]) * f;
  for (let k = 0; k < S; k += 4) qnorm(out.q, k);
  for (let k = 0; k < 3; k++) out.h[k] = F.h[i * 3 + k] + (F.h[i * 3 + 3 + k] - F.h[i * 3 + k]) * f;
  return out;
}

// ------------------------------------------------------------ choosing a fall
// Whether a body can lie at x,z. Low things count here, unlike for walking.
function clearAt(L, x, z, r, y) {
  if (!L.inside(x, z)) return false;
  for (const s of L.near(x, z)) {
    if (s.open || s.y1 <= y + 0.08 || s.y0 >= y + 1.2) continue;
    const dx = x - clamp(x, s.x0, s.x1), dz = z - clamp(z, s.z0, s.z1);
    if (dx * dx + dz * dz < r * r) return false;
  }
  return true;
}
function clearLine(L, ax, az, bx, bz, r, y) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
  for (let i = 1; i <= n; i++) if (!clearAt(L, ax + (bx - ax) * i / n, az + (bz - az) * i / n, r, y)) return false;
  return true;
}
// How far into its turn a fall is, `u` of the way to landing. Wide turns are made early.
const turned = (turn, u) => turn * smooth(u * (1 + Math.abs(turn) * 1.5));
// How well a fall fits the floor: the number of its parts that would end inside something, and the ground's slope.
function fit(L, F, x, z, yaw, turn, s, y0, dx, dz) {
  const a = yaw + turn, c = Math.cos(a), n = Math.sin(a), C = F.cover, W = i => [x + (C[i * 2] * c + C[i * 2 + 1] * n) * s + dx, z + (C[i * 2 + 1] * c - C[i * 2] * n) * s + dz];
  const hip = W(0), top = W(1); let bad = 0;
  for (let i = 0; i < F.path.length; i += 5) {
    const u = F.path[i], b = yaw + turned(turn, u), cb = Math.cos(b), nb = Math.sin(b), e = 1 - (1 - u) ** 2;
    for (let j = 1; j < 5; j += 2) { const px = F.path[i + j] * s, pz = F.path[i + j + 1] * s; if (!clearAt(L, x + px * cb + pz * nb + dx * e, z + pz * cb - px * nb + dz * e, 0.16, y0)) { bad += 3; i = 99; break; } }
  }
  if (!clearLine(L, x, z, hip[0], hip[1], 0.2, y0)) bad += 3;
  if (!clearLine(L, hip[0], hip[1], top[0], top[1], 0.16, y0)) bad += 3;
  const pts = [hip, top];
  for (let i = 2; i < 6; i++) { const p = W(i); pts.push(p); if (!clearLine(L, hip[0], hip[1], p[0], p[1], 0.08, y0)) bad += i < 4 ? 1.5 : 0.5; }
  // slope of the ground under the body, and how far it strays from a plane
  let gx = 0, gz = 0, rough = 0;
  if (bad < 3) {
    const Y = pts.map(p => (L.inside(p[0], p[1]) ? L.floorAt(p[0], p[1]) : y0));
    let sxx = 0, sxz = 0, szz = 0, sxy = 0, szy = 0;
    for (let i = 1; i < 6; i++) { const u = pts[i][0] - hip[0], v = pts[i][1] - hip[1], w = Y[i] - Y[0]; sxx += u * u; sxz += u * v; szz += v * v; sxy += u * w; szy += v * w; }
    const det = sxx * szz - sxz * sxz;
    if (det > 1e-4) { gx = (sxy * szz - szy * sxz) / det; gz = (szy * sxx - sxy * sxz) / det; }
    for (let i = 1; i < 6; i++) rough = Math.max(rough, Math.abs(Y[i] - Y[0] - gx * (pts[i][0] - hip[0]) - gz * (pts[i][1] - hip[1])));
    if (Math.abs(Y[0] - y0) > 0.6 || Math.hypot(gx, gz) > 0.6) rough = 1;
  }
  return { bad, gx, gz, rough, hip };
}
// How much each kind of fall suits the blow. `rel` is the way the blow travels, seen from the body (0 = from behind).
function liking(kind, rel, o, any) {
  const front = Math.cos(rel) < -0.3, push = o.push ?? 1;
  if (any) return kind === 'knock' ? 0 : 0.5;
  switch (kind) {
    case 'back': return front ? 1 : 0.1;
    case 'twist': return front ? T.fallTwistWeight : 0.2;
    case 'front': return front ? (o.running ? 1.6 : 0) : 1.2;
    case 'knock': return push >= T.fallKnockPush ? 3 : 0;
    case 'knees': return o.boss ? 2 : front && !o.heavy ? 0.5 : 0;
    case 'crumple': return 0.4;
  }
  return 0.5;
}
// Choose how and where a body falls. `dx,dz` is the way the blow travels, `yaw` the way the body faces.
// o: { k, seed, push, boss, heavy, running, kneeling, vx, vz } or, to insist, { style, mirror, turn }
export function fallPlan(L, x, z, yaw, dx, dz, o = {}) {
  if (!FALLS.list.length) return null;
  if (o.kneeling && FALLS.by.knees) o = { ...o, style: 'knees' };
  const k = o.k || 1, s = 0.9 * k, r = rng((o.seed || 1) * 7919 + 13);
  const a0 = Math.atan2(dx, dz), rel = wrap(a0 - yaw), y0 = L.floorAt(x, z);
  // momentum carries the body a little further
  const carry = T.fallCarrySec, mx = (o.vx || 0) * carry, mz = (o.vz || 0) * carry;
  let best = null, bs = -1e9;
  const turns = o.turn !== undefined ? [o.turn] : [0, 0.3, -0.3, T.fallTurnRad, -T.fallTurnRad, 1.1, -1.1, 1.6, -1.6];
  const whim = {};
  // boxed in, any way down will do
  for (const any of [false, true]) for (const F of FALLS.list) {
    if (any && (o.style || (best && best.bad < 1.5))) break;
    if (o.style && F.name !== o.style) continue;
    if (o.mirror !== undefined && F.mirror !== !!o.mirror) continue;
    const like = o.style ? 1 : liking(F.kind, rel, o, any); if (like <= 0) continue;
    const bias = (whim[F.name] ??= r() * 1.2) + r() * 0.1;
    for (let i = 0; i < turns.length; i++) {
      const turn = turns[i]; if (i > 4 && best && best.bad < 1.5) break;
      const a = yaw + turn, way = a + F.dir, off = Math.abs(wrap(way - a0));
      // falling away from the blow is best; falling across it reads well too
      const pre = like + bias - Math.max(0, off - (F.kind === 'twist' ? 1 : 0.4)) * (F.kind === 'knees' || F.kind === 'crumple' ? 0.1 : 0.8) - Math.abs(turn) * 0.7;
      if (pre <= bs) continue;
      const f = fit(L, F, x, z, yaw, turn, s, y0, mx, mz), sc = pre - f.bad * 1.5 - (f.rough > 0.12 ? 0.8 : 0);
      if (sc > bs) { bs = sc; best = { F, turn, way, ...f }; }
    }
  }
  if (!best) return null;
  const { F, turn, way } = best;
  return { fall: F, style: F.name, mirror: F.mirror, turn, dx: Math.sin(way), dz: Math.cos(way), from: o.kneeling ? F.thud * 0.5 : 0,
    back: Math.hypot(best.hip[0] - x, best.hip[1] - z), mx, mz, gx: best.gx, gz: best.gz, rough: best.rough > 0.12, seed: o.seed || 1 };
}

export class Ragdoll {
  // rig: { bones, par, J } with J the bind joints. at: { x, y, z, yaw, s } places the figure in the world.
  // o: a plan from fallPlan, with { L, heavy, rate }
  constructor(rig, pose, at, o) {
    const { par, J } = rig, B = this.B = Object.fromEntries(rig.bones.map((b, i) => [b, i])), nb = this.nb = par.length;
    this.par = par; this.J = J; this.at = { ...at }; this.k = at.s || 1; this.L = o.L || null;
    this.leg = J[1]; this.thick = o.heavy ? 1.35 : 1;
    this.u = this.k * (this.leg / 0.9); // one body metre
    this.cs = Math.cos(at.yaw); this.sn = Math.sin(at.yaw);
    this.rootQ = Float64Array.of(0, Math.sin(at.yaw / 2), 0, Math.cos(at.yaw / 2)); this.rootI = Float64Array.of(0, -this.rootQ[1], 0, this.rootQ[3]);
    this.l0 = new Float64Array(nb * 4); this.q0 = new Float64Array(nb * 4); this.wq = new Float64Array(nb * 4); this.wp = new Float64Array(nb * 3);
    this.x = new Float64Array(N * 3); this.o = new Float64Array(N * 3); this.v = new Float64Array(N * 3); this.d0 = new Float64Array(N * 3);
    this.g = new Float64Array(N); this.touch = new Uint8Array(N); this.f0 = new Float64Array(8);
    this.joints = Int8Array.from(JOINTS, j => (j ? B[j] : -1));

    const r = rng((o.seed || 1) * 104729 + 7), F = this.F = o.fall;
    this.style = F.name; this.turn = o.turn || 0; this.dx = o.dx ?? -this.sn; this.dz = o.dz ?? -this.cs;
    this.rate = o.rate || (o.heavy ? 0.9 : 1) * r.range(0.95, 1.08);
    this.from = o.from || 0; // a body already on its knees joins the fall partway
    this.blend = T.fallBlendSec * (this.from ? 1.8 : 1);
    this.dur = (F.thud - this.from) / this.rate; this.end = (F.d - this.from) / this.rate;
    this.rough = !!o.rough;
    this.ground0 = this.floor(at.x, at.z);
    // into the figure's own frame, in hip heights
    const inv = 1 / (this.leg * this.k), loc = (x, z) => [x * this.cs - z * this.sn, x * this.sn + z * this.cs];
    const m = loc(o.mx || 0, o.mz || 0); this.mx = m[0] * inv; this.mz = m[1] * inv;
    const g = this.rough ? [0, 0] : loc(o.gx || 0, o.gz || 0); this.gx = g[0]; this.gz = g[1];
    this.lift = o.heavy ? 0.05 : 0;

    // what separates the pose it was struck in from the start of the fall fades out as it goes
    this.ref = { q: new Float64Array(nb * 4), h: new Float64Array(3) };
    this.err = new Float64Array(nb * 4); this.errH = new Float64Array(3);
    sampleFall(F, this.from, this.ref);
    for (let b = 0; b < nb * 4; b += 4) { _c.set(pose.q.subarray(b, b + 4)); qnorm(_c, 0); qinv(_b, 0, this.ref.q, b); qmul(this.err, b, _c, 0, _b, 0); }
    for (let i = 0; i < 3; i++) this.errH[i] = pose.h[i] - this.ref.h[i];

    this.t = 0; this.now = 0; this.free = -1; this.still = 0; this.asleep = false; this.landed = -1;
    this.follow(0); this.o.set(this.x);
    this.home = [this.x[0], this.x[1], this.x[2]];
    for (let i = 0; i < N; i++) this.g[i] = this.floor(this.x[i * 3], this.x[i * 3 + 2]);
    // parts already touching something when struck do not count
    this.held0 = new Uint8Array(N); for (const i of CORE) this.held0[i] = this.hits(i) ? 1 : 0;
  }
  // The authored pose at time t, in the figure's frame.
  pose(t) {
    const P = sampleFall(this.F, this.from + t * this.rate, this.ref), q = P.q, h = P.h;
    const wb = 1 - smooth(t / this.blend), wa = 1 - smooth(t / (this.blend * 1.5));
    if (wa > 0) {
      for (let b = 0; b < this.nb; b++) { const w = FALLS.arm[b] ? wa : wb; if (w > 0) { qnlerp(_a, 0, ID, 0, this.err, b * 4, w); qmul(q, b * 4, _a, 0, q, b * 4); } }
      h[1] += this.errH[1] * wb;
    }
    h[0] += this.errH[0]; h[2] += this.errH[2];
    const go = smooth(t / this.dur), a = turned(this.turn, t / this.dur);
    if (a) {
      const c = Math.cos(a), n = Math.sin(a), x = h[0], z = h[2];
      h[0] = x * c + z * n; h[2] = z * c - x * n;
      _a[0] = 0; _a[1] = Math.sin(a / 2); _a[2] = 0; _a[3] = Math.cos(a / 2); qmul(q, 0, _a, 0, q, 0);
    }
    const e = 1 - (1 - sat(t / this.dur)) ** 2; h[0] += this.mx * e; h[2] += this.mz * e;
    if (this.gx || this.gz) { // lie along the slope
      h[1] += this.gx * h[0] + this.gz * h[2];
      qfromto(_a, 0, 1, 0, -this.gx * go, 1, -this.gz * go); qmul(q, 0, _a, 0, q, 0);
    }
    h[1] += this.lift * go + (this.ground0 - this.at.y) / (this.leg * this.k) * go;
    return P;
  }
  follow(t) {
    const P = this.pose(t); this.l0.set(P.q); this.fk(P); this.gather(this.x);
  }
  gather(X) {
    const B = this.B, k = this.u;
    for (let i = 0; i < N; i++) { const b = this.joints[i] * 3; if (b >= 0) { X[i * 3] = this.wp[b]; X[i * 3 + 1] = this.wp[b + 1]; X[i * 3 + 2] = this.wp[b + 2]; } }
    const ahead = (i, from, bone, x, y, z) => { qrot(_v, 0, this.q0, bone * 4, x * k, y * k, z * k); for (let d = 0; d < 3; d++) X[i * 3 + d] = X[from * 3 + d] + _v[d]; };
    ahead(TOP, HED, B.head, 0, 0.17, 0.02); ahead(BEL, PEL, 0, 0, 0, 0.2); ahead(BRV, CHE, B.chest2, 0, 0, 0.22);
  }
  floor(x, z) {
    if (!this.L) return this.at.y;
    if (!this.L.inside(x, z)) return this.ground0 ?? this.at.y;
    return this.L.floorAt(x, z);
  }
  dist(a, b) { const X = this.x; return Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]); }
  // Forward kinematics of the pose in l0, in the world.
  fk(pose) {
    const { par, J, q0: W, wp: P, at, k, cs, sn } = this;
    for (let b = 0; b < this.nb; b++) {
      const p = par[b];
      if (p < 0) {
        qmul(W, 0, this.rootQ, 0, this.l0, 0);
        const x = pose.h[0] * this.leg * k, z = (pose.h[2] * this.leg + J[2]) * k;
        P[0] = at.x + x * cs + z * sn; P[1] = at.y + pose.h[1] * this.leg * k; P[2] = at.z + z * cs - x * sn;
      } else { qmul(W, b * 4, W, p * 4, this.l0, b * 4); this.place(W, b); }
    }
  }
  place(W, b) {
    const p = this.par[b], j = b * 3, J = this.J, P = this.wp, k = this.k;
    qrot(P, j, W, p * 4, (J[j] - J[p * 3]) * k, (J[j + 1] - J[p * 3 + 1]) * k, (J[j + 2] - J[p * 3 + 2]) * k);
    P[j] += P[p * 3]; P[j + 1] += P[p * 3 + 1]; P[j + 2] += P[p * 3 + 2];
  }
  frame(o, i, chest) {
    const X = this.x, a = (chest ? SL : TL) * 3, b = (chest ? SR : TR) * 3, c = (chest ? CHE : PEL) * 3, f = (chest ? BRV : BEL) * 3;
    const lx = X[a] - X[b], ly = X[a + 1] - X[b + 1], lz = X[a + 2] - X[b + 2], fx = X[f] - X[c], fy = X[f + 1] - X[c + 1], fz = X[f + 2] - X[c + 2];
    qframe(o, i, lx, ly, lz, fy * lz - fz * ly, fz * lx - fx * lz, fx * ly - fy * lx); // up = fwd x left
  }
  face(o, chest) { const X = this.x, c = (chest ? CHE : PEL) * 3, f = (chest ? BRV : BEL) * 3; const x = X[f] - X[c], y = X[f + 1] - X[c + 1], z = X[f + 2] - X[c + 2], l = Math.hypot(x, y, z) || 1; o[0] = x / l; o[1] = y / l; o[2] = z / l; return o; }
  kneeOut(t, kn, f) {
    const X = this.x, F = this.face(_w, false);
    return ((X[kn * 3] - (X[t * 3] + X[f * 3]) / 2) * F[0] + (X[kn * 3 + 1] - (X[t * 3 + 1] + X[f * 3 + 1]) / 2) * F[1] + (X[kn * 3 + 2] - (X[t * 3 + 2] + X[f * 3 + 2]) / 2) * F[2]);
  }
  hits(i) {
    const L = this.L; if (!L) return false;
    const X = this.x, x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2], r = RAD[i] * this.u * 0.8;
    if (!L.inside(x, z)) return true;
    for (const s of L.near(x, z)) {
      if (s.open || y + r < s.y0 || y - r > (s.edge ? s.top : s.y1)) continue;
      const dx = x - clamp(x, s.x0, s.x1), dz = z - clamp(z, s.z0, s.z1);
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  // ------------------------------------------------------------ motion
  advance(to) {
    this.now = Math.max(this.now, to);
    if (this.asleep) return;
    let n = 0;
    while (this.t + H <= to + 1e-6 && n++ < 600 && !this.asleep) this.free < 0 ? this.track() : this.step();
    if (n >= 600) { this.t = to; this.asleep = true; }
  }
  // Carry the points along the authored fall until something gets in the way.
  track() {
    const X = this.x, O = this.o, V = this.v;
    O.set(X); this.t += H; this.follow(this.t);
    for (let i = 0; i < N * 3; i++) V[i] = (X[i] - O[i]) / H;
    let go = this.rough && this.t > this.dur * 0.6;
    if (!go && this.L && this.t > 0.04) for (const i of CORE) { const hit = this.hits(i); if (!hit) this.held0[i] = 0; else if (!this.held0[i] || this.t > this.dur * 0.5) { go = true; break; } }
    if (go) { X.set(O); this.t -= H; this.follow(this.t); this.release(); return; }
    for (let i = 0; i < N; i++) this.g[i] = this.floor(X[i * 3], X[i * 3 + 2]);
    if (this.landed < 0 && this.t >= this.dur) this.landed = this.t;
    if (this.t >= this.end) { this.asleep = true; V.fill(0); }
  }
  // Let go of the authored fall and leave the body to physics.
  release() {
    const X = this.x, k = this.u, C = this.cons = [], D = (a, b) => this.dist(a, b);
    this.free = this.t; this.d0.set(X);
    this.frame(this.f0, 0, false); this.frame(this.f0, 4, true);
    const add = (a, b, lo, hi, s = 1) => { const d = D(a, b); C.push([a, b, Math.min(lo, d), Math.max(hi, d), s]); };
    const rod = (a, b) => { const d = D(a, b); C.push([a, b, d, d, 1]); };
    const give = (a, b, lo, hi, s) => { const d = D(a, b); C.push([a, b, d * lo, d * hi, s]); };
    for (const [a, b] of [[PEL, TL], [PEL, TR], [TL, TR], [BEL, PEL], [BEL, TL], [BEL, TR], [CHE, NEC], [CHE, SL], [CHE, SR], [SL, SR], [NEC, SL], [NEC, SR], [BRV, CHE], [BRV, NEC], [BRV, SL], [BRV, SR],
      [SL, EL], [EL, HL], [SR, ER], [ER, HR], [TL, KL], [KL, FL], [TR, KR], [KR, FR], [NEC, HED], [HED, TOP]]) rod(a, b);
    // the waist bends and twists a little
    give(PEL, CHE, 0.95, 1.02, 1); give(TL, CHE, 0.9, 1.08, 0.8); give(TR, CHE, 0.9, 1.08, 0.8);
    give(TL, SL, 0.86, 1.1, 0.6); give(TR, SR, 0.86, 1.1, 0.6); give(TL, SR, 0.92, 1.08, 0.5); give(TR, SL, 0.92, 1.08, 0.5);
    give(BEL, BRV, 0.72, 1.16, 0.6); give(BEL, CHE, 0.82, 1.12, 0.6); give(BRV, PEL, 0.85, 1.12, 0.6); give(BEL, SL, 0.85, 1.12, 0.4); give(BEL, SR, 0.85, 1.12, 0.4);
    give(PEL, NEC, 0.9, 1.04, 0.6);
    // neck
    give(NEC, TOP, 0.94, 1.03, 0.8); give(CHE, TOP, 0.92, 1.05, 0.8); give(BRV, TOP, 0.8, 1.14, 0.8); give(SL, TOP, 0.9, 1.1, 0.7); give(SR, TOP, 0.9, 1.1, 0.7); give(BRV, HED, 0.9, 1.1, 0.6); give(CHE, HED, 0.96, 1.04, 0.8);
    // limbs
    const arm = D(SL, EL) + D(EL, HL), leg = D(TL, KL) + D(KL, FL);
    for (const [s, e, h, t, kn, f, os, ot] of [[SL, EL, HL, TL, KL, FL, SR, TR], [SR, ER, HR, TR, KR, FR, SL, TL]]) {
      add(s, h, arm * 0.4, arm * 0.995, 0.8); add(t, f, leg * 0.5, leg * 0.995, 0.8);
      add(h, CHE, 0.2 * k, 9, 0.5); add(h, PEL, 0.2 * k, 9, 0.5); add(e, PEL, 0.22 * k, 9, 0.5); add(e, CHE, 0.2 * k, 9, 0.5); add(h, HED, 0.16 * k, 9, 0.5); add(e, HED, 0.15 * k, 9, 0.5);
      add(e, os, 0.42 * k, 9, 0.5); add(h, os, 0.3 * k, 9, 0.5); add(e, ot, 0.3 * k, 9, 0.5);
      add(kn, CHE, 0.42 * k, 9, 0.6); add(kn, s, 0.45 * k, 9, 0.6); add(f, PEL, 0.32 * k, 9, 0.6); add(kn, ot, 0.3 * k, 9, 0.6); add(f, CHE, 0.55 * k, 9, 0.6);
      add(h, t, 0.14 * k, 9, 0.5);
    }
    add(KL, KR, 0.15 * k, 0.55 * k, 0.6); add(FL, FR, 0.14 * k, 0.8 * k, 0.6); add(FL, KR, 0.2 * k, 9, 0.5); add(FR, KL, 0.2 * k, 9, 0.5);
    this.hinge0 = [this.kneeOut(TL, KL, FL), this.kneeOut(TR, KR, FR)];
    // a body let go while still upright is tipped on its way
    const up = sat((X[1] - this.floor(X[0], X[2])) / (0.9 * k) - 0.3), g0 = this.floor(X[0], X[2]);
    for (let i = 0; i < N; i++) {
      const j = i * 3, sp = Math.hypot(this.v[j], this.v[j + 1], this.v[j + 2]), c = sp > 5 ? 5 / sp : 1, hgt = sat((X[j + 1] - g0) / (1.5 * k)) * up * T.fallTipMps;
      this.v[j] = this.v[j] * c + this.dx * hgt; this.v[j + 1] *= c; this.v[j + 2] = this.v[j + 2] * c + this.dz * hgt;
      this.g[i] = this.floor(X[j], X[j + 2]);
    }
    this.home = [X[0], X[1], X[2]];
  }
  step() {
    const X = this.x, O = this.o, V = this.v, k = this.u, th = this.thick;
    this.t += H;
    const since = this.t - this.free, calm = T.fallDampPerSec + clamp((since - 0.8) * 3, 0, 6), dm = Math.exp(-calm * H), grav = T.fallGravityMps2 * H;
    let e0 = 0, e1 = 0, energy = 0;
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      V[j] *= dm; V[j + 1] = V[j + 1] * dm - grav; V[j + 2] *= dm;
      e0 += (V[j] * V[j] + V[j + 1] * V[j + 1] + V[j + 2] * V[j + 2]) * MASS[i];
      O[j] = X[j]; O[j + 1] = X[j + 1]; O[j + 2] = X[j + 2];
      X[j] += V[j] * H; X[j + 1] += V[j + 1] * H; X[j + 2] += V[j + 2] * H;
      const g = this.floor(X[j], X[j + 2]);
      this.g[i] = g > this.g[i] + 0.25 ? this.g[i] + 2 * H : g;
      this.touch[i] = 0;
    }
    const C = this.cons;
    for (let it = 0; it < 6; it++) {
      for (let c = 0; c < C.length; c++) {
        const q = C[c], a = q[0], b = q[1], A = a * 3, Bi = b * 3;
        const dx = X[Bi] - X[A], dy = X[Bi + 1] - X[A + 1], dz = X[Bi + 2] - X[A + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const tgt = d < q[2] ? q[2] : d > q[3] ? q[3] : d; if (tgt === d) continue;
        const wa = INV[a], wb = INV[b], f = (d - tgt) / d * q[4] / (wa + wb);
        X[A] += dx * f * wa; X[A + 1] += dy * f * wa; X[A + 2] += dz * f * wa;
        X[Bi] -= dx * f * wb; X[Bi + 1] -= dy * f * wb; X[Bi + 2] -= dz * f * wb;
      }
      if (it % 2 === 0) { this.knee(TL, KL, FL, 0); this.knee(TR, KR, FR, 1); this.limits(); }
      for (let i = 0; i < SOLID; i++) { const g = this.g[i] + RAD[i] * k * th; if (X[i * 3 + 1] < g) { X[i * 3 + 1] = Math.min(g, X[i * 3 + 1] + 0.02); this.touch[i] = 1; } }
    }
    if (this.L) this.walls();
    const fr = Math.exp(-T.fallFrictionPerSec * H);
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      let vx = (X[j] - O[j]) / H, vy = (X[j + 1] - O[j + 1]) / H, vz = (X[j + 2] - O[j + 2]) / H;
      if (this.touch[i]) { vx *= fr; vz *= fr; vy = clamp(vy, 0, Math.max(0, V[j + 1]) + 0.3); }
      const was = Math.sqrt(V[j] * V[j] + V[j + 1] * V[j + 1] + V[j + 2] * V[j + 2]) + 2, now = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (now > was) { const f = was / now; vx *= f; vy *= f; vz *= f; }
      V[j] = vx; V[j + 1] = vy; V[j + 2] = vz; e1 += (vx * vx + vy * vy + vz * vz) * MASS[i]; energy += Math.min(now, 10);
    }
    if (e1 > e0 + 1e-9) { const f = Math.sqrt(e0 / e1); for (let i = 0; i < N * 3; i++) V[i] *= f; energy *= f; }
    if (this.landed < 0 && this.touch[CHE]) this.landed = this.t;
    // never wander far
    const hx = X[0] - this.home[0], hz = X[2] - this.home[2], hd = Math.hypot(hx, hz), max = 1.4 * k;
    if (hd > max) { const f = (hd - max) / hd; for (let i = 0; i < N; i++) { X[i * 3] -= hx * f; X[i * 3 + 2] -= hz * f; } }
    if (since > 0.5 && energy / N < 0.12) { this.still += H; if (this.still > 0.3) this.asleep = true; } else this.still = 0;
    if (since > T.fallRestSec) this.asleep = true;
  }
  // Knees bend one way only.
  knee(t, kn, f, n) {
    const X = this.x, F = this.face(_w, false), k = this.u;
    const d = this.kneeOut(t, kn, f) - Math.min(0.03 * k, this.hinge0[n] + (this.t - this.free) * 0.3);
    if (d >= 0) return;
    if (F[1] < -0.3 && X[kn * 3 + 1] < this.g[kn] + RAD[kn] * k * this.thick + 0.04) return;
    const c = Math.min(-d, 0.04) * 0.5, b = c * 0.5 * MASS[kn] / ((MASS[t] + MASS[f]) / 2);
    for (let i = 0; i < 3; i++) { X[kn * 3 + i] += F[i] * c; X[t * 3 + i] -= F[i] * b; X[f * 3 + i] -= F[i] * b; }
  }
  // Thighs do not swing far behind the hips, and elbows stay mostly in front of the back.
  limits() {
    const X = this.x, k = this.u;
    const keep = (i, from, F, lim) => {
      const j = i * 3, o = from * 3, d = (X[j] - X[o]) * F[0] + (X[j + 1] - X[o + 1]) * F[1] + (X[j + 2] - X[o + 2]) * F[2] - lim;
      if (d < 0) { const c = Math.min(-d, 0.03) * 0.3; for (let a = 0; a < 3; a++) X[j + a] += F[a] * c; }
    };
    let F = this.face(_w, false); keep(KL, TL, F, -0.16 * k); keep(KR, TR, F, -0.16 * k);
    F = this.face(_w, true); keep(EL, SL, F, -0.18 * k); keep(ER, SR, F, -0.18 * k); keep(HL, SL, F, -0.25 * k); keep(HR, SR, F, -0.25 * k);
  }
  // Walls and furniture push points aside; low things can be lain across.
  walls() {
    const X = this.x, L = this.L, k = this.u;
    for (let i = 0; i < SOLID; i++) {
      const j = i * 3, r = Math.max(0.06, RAD[i] * k * this.thick);
      for (const s of L.near(X[j], X[j + 2])) {
        if (s.open) continue;
        const top = s.edge ? s.top : s.y1;
        if (X[j + 1] + r < s.y0 || X[j + 1] - r > top) continue;
        const cx = clamp(X[j], s.x0, s.x1), cz = clamp(X[j + 2], s.z0, s.z1), dx = X[j] - cx, dz = X[j + 2] - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (s.kind !== 'wall' && this.o[j + 1] > top - 0.05) { if (d2 < 1e-10) { X[j + 1] = top + r; this.touch[i] = 1; } continue; }
        if (d2 > 1e-10) { const d = Math.sqrt(d2); X[j] += dx / d * (r - d); X[j + 2] += dz / d * (r - d); }
        else {
          const l = X[j] - s.x0, rr = s.x1 - X[j], t = X[j + 2] - s.z0, b = s.z1 - X[j + 2], m = Math.min(l, rr, t, b);
          if (m === l) X[j] = s.x0 - r; else if (m === rr) X[j] = s.x1 + r; else if (m === t) X[j + 2] = s.z0 - r; else X[j + 2] = s.z1 + r;
        }
      }
      if (!L.inside(X[j], X[j + 2])) { X[j] = this.o[j]; X[j + 2] = this.o[j + 2]; }
    }
  }

  // ------------------------------------------------------------ bones
  write(pose) {
    if (this.free < 0) { const P = this.pose(Math.min(this.now, this.end)); pose.q.set(P.q); pose.h.set(P.h); return pose; }
    const X = this.x, W = this.wq, P = this.wp, D = this.d0, B = this.B, par = this.par, Q0 = this.q0;
    const turn = (b, chest) => { this.frame(_a, 0, chest); qinv(_b, 0, this.f0, chest ? 4 : 0); qmul(_a, 0, _a, 0, _b, 0); qmul(W, b * 4, _a, 0, Q0, b * 4); };
    turn(0, false); turn(B.chest2, true);
    // the waist shares out whatever bend has been added since the body was let go
    const bendBy = (b, s) => { qinv(_b, 0, Q0, 0); qmul(_a, 0, W, 0, _b, 0); qinv(_b, 0, Q0, B.chest2 * 4); qmul(_c, 0, W, B.chest2 * 4, _b, 0); qnlerp(_a, 0, _a, 0, _c, 0, s); qmul(W, b * 4, _a, 0, Q0, b * 4); };
    bendBy(B.spine, 0.4); bendBy(B.chest, 0.75);
    P[0] = X[0]; P[1] = X[1]; P[2] = X[2];
    const follow = b => qmul(W, b * 4, W, par[b] * 4, this.l0, b * 4);
    const swing = (b, a, c) => {
      const j = b * 3; follow(b);
      qinv(_b, 0, Q0, b * 4); qmul(_c, 0, W, b * 4, _b, 0);
      qrot(_v, 0, _c, 0, D[c * 3] - D[a * 3], D[c * 3 + 1] - D[a * 3 + 1], D[c * 3 + 2] - D[a * 3 + 2]);
      qfromto(_a, _v[0], _v[1], _v[2], X[c * 3] - P[j], X[c * 3 + 1] - P[j + 1], X[c * 3 + 2] - P[j + 2]); qmul(W, b * 4, _a, 0, W, b * 4);
    };
    // lay the spine along the simulated trunk
    this.place(W, B.spine); this.place(W, B.chest); this.place(W, B.chest2);
    const c = B.chest2 * 3;
    qfromto(_a, P[c] - P[0], P[c + 1] - P[1], P[c + 2] - P[2], X[3] - X[0], X[4] - X[1], X[5] - X[2]);
    qnlerp(_b, 0, ID, 0, _a, 0, 0.5); qmul(W, 0, _b, 0, W, 0);
    qmul(W, B.spine * 4, _a, 0, W, B.spine * 4); qmul(W, B.chest * 4, _a, 0, W, B.chest * 4);
    this.place(W, B.spine); this.place(W, B.chest); this.place(W, B.chest2);
    this.place(W, B.neck); swing(B.neck, NEC, TOP); qmul(_c, 0, W, B.chest2 * 4, this.l0, B.neck * 4); qnlerp(W, B.neck * 4, _c, 0, W, B.neck * 4, 0.6);
    this.place(W, B.head); swing(B.head, HED, TOP);
    const loose = smooth((this.t - this.free) / 0.4);
    for (const [s, S, Tt] of [['L', SL, TL], ['R', SR, TR]]) {
      const cl = B['clav' + s], ua = B['ua' + s], fa = B['fa' + s], hd = B['hand' + s], th = B['th' + s], sh = B['sh' + s], ft = B['ft' + s];
      this.place(W, cl); follow(cl); this.place(W, ua); swing(ua, S, S + 1); this.place(W, fa); swing(fa, S + 1, S + 2);
      follow(hd); follow(B['fing' + s]); follow(B['fing2' + s]);
      this.place(W, th); this.thigh(th, Tt, loose); this.place(W, sh); swing(sh, Tt + 1, Tt + 2);
      this.place(W, ft); follow(ft); follow(B['toe' + s]);
    }
    qmul(pose.q, 0, this.rootI, 0, W, 0);
    for (let b = 1; b < this.nb; b++) { qinv(_b, 0, W, par[b] * 4); qmul(pose.q, b * 4, _b, 0, W, b * 4); }
    const x = (X[0] - this.at.x) / this.k, z = (X[2] - this.at.z) / this.k;
    pose.h[0] = (x * this.cs - z * this.sn) / this.leg; pose.h[1] = (X[1] - this.at.y) / this.k / this.leg; pose.h[2] = (x * this.sn + z * this.cs - this.J[2]) / this.leg;
    return pose;
  }
  // Roll the thigh so that the kneecap faces the way the knee bends.
  thigh(b, t, w) {
    const X = this.x, W = this.wq, P = this.wp, D = this.d0, j = b * 3, A = t * 3, K = A + 3, F = A + 6;
    qmul(W, b * 4, W, 0, this.l0, b * 4);
    qinv(_b, 0, this.q0, b * 4); qmul(_c, 0, W, b * 4, _b, 0);
    qrot(_v, 0, _c, 0, D[K] - D[A], D[K + 1] - D[A + 1], D[K + 2] - D[A + 2]);
    let ax = X[K] - P[j], ay = X[K + 1] - P[j + 1], az = X[K + 2] - P[j + 2];
    qfromto(_a, _v[0], _v[1], _v[2], ax, ay, az); qmul(W, b * 4, _a, 0, W, b * 4);
    if (w <= 0) return;
    let l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
    // the hinge axis: across the bend, or across the hips while the leg is straight
    let bx = X[F] - X[K], by = X[F + 1] - X[K + 1], bz = X[F + 2] - X[K + 2]; l = Math.hypot(bx, by, bz) || 1; bx /= l; by /= l; bz /= l;
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; // bind: down x back = +x
    qrot(_v, 0, W, b * 4, 1, 0, 0);
    nx += _v[0] * 0.25; ny += _v[1] * 0.25; nz += _v[2] * 0.25;
    let d = nx * ax + ny * ay + nz * az; nx -= ax * d; ny -= ay * d; nz -= az * d; l = Math.hypot(nx, ny, nz); if (l < 1e-4) return; nx /= l; ny /= l; nz /= l;
    qframe(_c, 0, nx, ny, nz, -ax, -ay, -az);
    qnlerp(W, b * 4, W, b * 4, _c, 0, w);
  }
  get hipX() { return this.x[0]; }
  get hipZ() { return this.x[2]; }
  get height() { return this.x[1] - this.g[PEL]; }
  // Whether the body is still whole and near where it was struck.
  get sound() { return this.x.every(Number.isFinite) && Math.hypot(this.x[0] - this.at.x, this.x[2] - this.at.z) < 5 * this.u && Math.abs(this.x[1] - this.at.y) < 4 * this.u; }
}
