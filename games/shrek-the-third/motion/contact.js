// Contact between two characters: hugs, kisses, handshakes and high fives find their partner and close the gap.
import { C, SIDE, G, MT, newPose, resetPose, clamp, lerp, sm, mixG, usable } from './kit.js';
import { castOf } from './clips.js';
import { stand } from '../beasts/rt/clips/stances.js';
import { V, figOf, frameOf, toL, dirL, shapeOf, mouthAt, resolve, reachTo, orient, curl, touch, viewOf, clearArm } from './ik.js';

const PI = Math.PI, TAU = PI * 2;
const wrap = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
const KINDS = { hug: 1, kiss: 1, handshake: 1, high_five: 1 };
const YOUNG = /^(artie|lancelot|bohort|gwen|tiffany|gary|xavier|monitor|student|child|baby|redhood|pinocchio|cyclopskid)$/;
const OPEN = /^(idle|idle_\w+|listen|walk|cry|talk\w*)$/;
const SEATED = /^sit/;
const pairs = new Map(); // actor -> pair

const young = a => YOUNG.test(a.cast) || /^(kid|page|cherub|diaper|babyface|squire)$/.test(a.costume || '');
const free = a => a && a.visible !== false && !a.removed && !a.mount && Math.abs(a.pitch || 0) < 0.05 && a.data?.contact !== false;
// Scenes that place a standing body by hand have staged the contact themselves.
const staged = a => a.mode === 'fixed' && !SEATED.test(a.base || '');
const canStep = (a, f) => (a.mode || 'ground') === 'ground' && !SEATED.test(f.st.baseName || a.base || '') && a.grounded !== false;
const dist = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
const bearing = (a, b) => wrap(Math.atan2(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]) - (a.yaw || 0));
const heightOf = f => f.info.height * (f.root.scale.x || 1);

function find(fig, a, ctx) {
  const kind = a.act.clip, H = heightOf(fig); let best = null, bs = 1e9;
  for (const o of ctx.g.actors.values()) {
    if (o === a || !free(o) || staged(o)) continue;
    const d = dist(a, o); if (d > 4 || d < 0.05) continue;
    const f = figOf(ctx, o); if (!f || f.moOff) continue;
    const h = heightOf(f), avg = (H + h) / 2, same = o.act?.clip === kind;
    if (Math.abs(o.pos[1] - a.pos[1]) > avg * 0.4) continue;
    const pr = pairs.get(o); if (pr && pr.live && pr.A.a !== a && pr.B.a !== a) continue;
    const b1 = Math.abs(bearing(a, o)), b2 = Math.abs(bearing(o, a));
    let mode = 'face', sc;
    if (same) {
      if (d > avg * MT.pairRange) continue;
      if (kind === 'kiss' && (young(a) || young(o) || !usable(f))) continue;
      if (!usable(f) && kind !== 'hug') continue;
      if (!usable(f)) mode = 'beast';
      else if ((kind === 'handshake' || kind === 'high_five') && (b1 > 1.0 || b2 > 1.0) && (!canStep(a, fig) || !canStep(o, f))) mode = 'side';
      else if ((kind === 'hug' || kind === 'kiss') && (b1 > 1.6 || b2 > 1.6)) continue;
      sc = d / avg + (b1 + b2) * 0.3;
    } else {
      if (kind !== 'hug') continue;
      if (!usable(f)) { if (f.rig.kind !== 'quad' || d > avg * 2 || b1 > 0.8 || !/lick|hug|kiss|nuzzle/.test(o.act?.clip || '')) continue; mode = 'beast'; }
      else {
        if (d > avg * 0.95) continue;
        if (o.act || !OPEN.test(o.base || 'idle') || (o.speed || 0) > 0.5) continue;
        const facing = Math.abs(wrap((o.yaw || 0) - (a.yaw || 0)));
        if (b1 < 0.7 && b2 < 0.9) mode = 'face';
        else if (facing < 1.0 && b1 > 0.7 && b1 < 2.4) mode = 'side';
        else continue;
      }
      sc = 5 + d / avg;
    }
    if (sc < bs) { bs = sc; best = { o, f, mode, same }; }
  }
  return best;
}

function side(a, f) { return { a, f, sh: shapeOf(f), k: f.root.scale.x || 1, step: canStep(a, f), w: 0, hand: 'R', seq: a.act?.seq, off: V(), home: [a.pos[0], a.pos[2]], turn: 0, sol: null, seated: SEATED.test(f.st.baseName || a.base || '') }; }

function join(fig, a, ctx) {
  const m = find(fig, a, ctx); if (!m) return null;
  const pr = { kind: a.act.clip, A: side(a, fig), B: side(m.o, m.f), mode: m.mode, mutual: m.same, live: true, t: 0, M: V(), dir: V(), clock: 0 };
  // each performance pairs once
  castOf(fig).pair = pr; fig.mo.tried = a.act; if (usable(m.f)) { castOf(m.f).pair = pr; if (m.same) m.f.mo.tried = m.o.act; }
  pairs.set(a, pr); pairs.set(m.o, pr);
  plan(pr);
  return pr;
}
export function forget(fig) { const pr = fig.mo?.pair; if (pr) drop(pr); }
function drop(pr) { pr.live = false; pr.dead = true; for (const s of [pr.A, pr.B]) { if (pairs.get(s.a) === pr) pairs.delete(s.a); if (s.f.mo?.pair === pr) s.f.mo.pair = null; } }
export const clearPairs = () => { for (const pr of [...pairs.values()]) drop(pr); pairs.clear(); };
export const pairOf = a => pairs.get(a) || null;

// ------------------------------------------------------------------ planning
const W = (s, v) => v * s.k;
// Rest position of a model point in the world, from the actor's own placement.
function restW(s, x, y, z, out) { const c = Math.cos(s.a.yaw || 0), n = Math.sin(s.a.yaw || 0), p = s.a.pos; return out.set(p[0] + (x * c + z * n) * s.k, p[1] + y * s.k, p[2] + (-x * n + z * c) * s.k); }
const seatDrop = s => (s.seated ? ((s.a.data?.seat ?? Math.min(0.45, W(s, s.sh.H) * 0.26)) / s.k + s.sh.L * 0.11 - s.sh.hipY) : 0);

const probe = newPose(), pm = V();
// Solve a candidate pose on a figure without disturbing anything the runtime needs afterwards.
function tryPose(f, P) { const R = f.rig, ly = R.lookYaw, lp = R.lookPitch; R.lookYaw = R.lookPitch = 0; f.S.reset(); R.solve(P, {}); R.lookYaw = ly; R.lookPitch = lp; }

function neutral(s, P) {
  resetPose(P); const c = { ...s.f.ctx, R: s.f.rig, seed: 1, a: s.a, data: s.a.data || {} }; stand(P, 0, c);
  for (const k of G.arms) P[k] = DEF[k];
  P[C.hx] = P[C.hz] = P[C.hry] = P[C.hrz] = P[C.sy] = P[C.sz] = P[C.cy] = P[C.cz] = P[C.ny] = P[C.nz] = 0;
  for (const k of [C.hrx, C.sx, C.cx, C.nx]) P[k] *= 0.3;
  P[C.hy] = Math.max(P[C.hy], -0.03);
  P[C.fxL] = P[C.fxR] = 0.06; P[C.fzL] = 0.08; P[C.fzR] = -0.08; P[C.fyL] = P[C.fyR] = P[C.fpL] = P[C.fpR] = 0; P[C.fwL] = P[C.fwR] = 0.15;
  return P;
}
const DEF = newPose();

// Shape of a leaning body: lean forward by `lean`, lower the hips by `drop` (leg lengths, negative rises onto the toes).
function bend(P, base, lean, drop, nod = 0) {
  P.set(base);
  P[C.hy] = base[C.hy] - drop; P[C.hz] = -Math.max(0, lean) * 0.15;
  P[C.hrx] = base[C.hrx] + lean * 0.45; P[C.sx] = base[C.sx] + lean * 0.4; P[C.cx] = base[C.cx] + lean * 0.15;
  P[C.nx] = base[C.nx] - lean * 0.8 + nod;
  if (drop < 0) P[C.fpL] = P[C.fpR] = Math.min(0.7, -drop * 9);
  if (drop > 0.1) { P[C.knL] = P[C.knR] = 0.15 + drop * 0.8; }
  return P;
}
// How far forward the torso reaches in the solved pose.
function frontOf(f) {
  const sh = shapeOf(f); let z = -1e9;
  for (const p of sh.torso) { f.S.point(p.i, p.rest.a, pm); fz.copy(p.rest.w).applyQuaternion(f.S.wq[p.i]); z = Math.max(z, pm.z + Math.hypot(fz.z * p.rz, (1 - Math.abs(fz.z)) * p.cap * 0.5)); }
  return z > -1e8 ? z : sh.front;
}
const fz = V(), t0 = V(), t1 = V(), t2 = V(), t3 = V(), n0 = V(), n1 = V(), d0 = V(), p0 = V(), pole = V();

function plan(pr) {
  const { A, B } = pr;
  pr.dir.set(B.a.pos[0] - A.a.pos[0], 0, B.a.pos[2] - A.a.pos[2]); pr.D = pr.dir.length(); pr.dir.normalize();
  pr.H = (W(A, A.sh.H) + W(B, B.sh.H)) / 2;
  for (const [s, o] of [[A, B], [B, A]]) {
    s.bear = bearing(s.a, o.a); s.base = usable(s.f) ? neutral(s, newPose()) : null;
    if (s.base) { tryPose(s.f, s.base); s.m0 = mouthAt(s.f, V()); s.s0 = { L: s.f.S.wp[s.f.rig.side.L.arm.a].clone(), R: s.f.S.wp[s.f.rig.side.R.arm.a].clone() }; s.f0 = frontOf(s.f); }
  }
  if (pr.mode === 'beast') return planBeast(pr);
  if (pr.kind === 'kiss') return planKiss(pr);
  if (pr.kind === 'hug') return pr.mode === 'side' ? planSide(pr) : planHug(pr);
  return planHands(pr);
}

// Move each body along the line between them so that `gap` closes. share: A's portion.
function close(pr, gap, share = 0.5) {
  const { A, B } = pr;
  if (!A.step) share = 0; else if (!B.step) share = 1;
  const lim = s => W(s, s.sh.H) * MT.stepMax;
  const a = clamp(gap * share, -lim(A) * 0.5, lim(A)), b = clamp(gap * (1 - share), -lim(B) * 0.5, lim(B));
  A.off.copy(pr.dir).multiplyScalar(a); B.off.copy(pr.dir).multiplyScalar(-b);
  return a + b;
}

// Lowering for a kiss comes mostly from the waist and neck, so knees stay out of the partner's way.
function kissBend(P, base, lean, drop) {
  const bow = Math.max(0, drop) * 1.6;
  bend(P, base, lean, drop > 0 ? drop * 0.25 : drop, 0.05);
  P[C.hz] = Math.min(P[C.hz], -0.06);
  P[C.sx] += bow * 0.6; P[C.cx] += bow * 0.6; P[C.nx] += bow * 0.6; P[C.nz] = 0.25; P[C.fwdL] = P[C.fwdR] = 0.12;
  return P;
}
function kissPose(s, lean, drop) {
  kissBend(probe, s.base, lean, drop); tryPose(s.f, probe); mouthAt(s.f, t0);
  return { lean, drop, x: t0.x, y: t0.y, z: t0.z, front: frontOf(s.f) };
}
// The most upright pose that brings the mouth to height y (model units).
function fitMouth(s, y, lean) {
  let r = kissPose(s, lean, 0); const err = r.y - y;
  if (Math.abs(err) < s.sh.H * 0.003) return r;
  let drop = clamp(err / s.sh.L, -0.07, 0.5);
  for (let i = 0; i < 3; i++) { r = kissPose(s, lean, drop); drop = clamp(drop + (r.y - y) / s.sh.L, -0.07, 0.5); }
  return kissPose(s, lean, drop);
}

function planKiss(pr) {
  const { A, B } = pr, ya = A.a.pos[1] + W(A, A.m0.y), yb = B.a.pos[1] + W(B, B.m0.y);
  const lo = Math.min(ya, yb), hi = Math.max(ya, yb), small = ya < yb ? A : B;
  const y = lo + Math.min((hi - lo) * 0.5, W(small, small.sh.L) * 0.06);
  // lean in only as far as it takes for lips to meet before bellies do
  let la = 0.12, lb = 0.12;
  // a face carried well ahead of the body needs no lean
  const spare = W(A, A.m0.z - A.f0) + W(B, B.m0.z - B.f0);
  if (spare > 0) { la = lb = 0.04; }
  for (let i = 0; i < 10; i++) {
    A.sol = fitMouth(A, (y - A.a.pos[1]) / A.k, la); B.sol = fitMouth(B, (y - B.a.pos[1]) / B.k, lb);
    const over = W(A, A.sol.z - A.sol.front) + W(B, B.sol.z - B.sol.front);
    if (over > -pr.H * MT.kissSqueeze) break;
    la += ya >= yb ? 0.07 : 0.04; lb += yb > ya ? 0.07 : 0.04;
  }
  const air = castOf(A.f).K.odd >= 1 ? pr.H * 0.04 : 0; pr.air = air;
  const za = W(A, A.sol.z) + air, zb = W(B, B.sol.z) + air;
  close(pr, pr.D - za - zb);
  pr.M.set(A.a.pos[0], (A.a.pos[1] + W(A, A.sol.y) + B.a.pos[1] + W(B, B.sol.y)) / 2, A.a.pos[2]).addScaledVector(pr.dir, (pr.D + za - zb) / 2);
  for (const s of [A, B]) { s.turn = s.bear; s.tall = s === A ? ya >= yb : yb > ya; }
}

// Each body passes to its own right, so heads lean that way and turn outward.
const hugHead = (P, s) => { P[C.cz] = 0.06; P[C.ny] = -0.4; P[C.nz] = 0.12; P[C.nx] += s.tall ? 0.15 : -0.05; P[C.sy] = -0.08; };
function planHug(pr) {
  const { A, B } = pr, ha = W(A, A.sh.shY), hb = W(B, B.sh.shY), diff = Math.abs(ha - hb);
  for (const s of [A, B]) {
    const o = s === A ? B : A, dh = (W(s, s.sh.shY) - W(o, o.sh.shY)) / s.k;
    s.tall = dh > 0 || (dh === 0 && s === A);
    const lean = 0.08 + clamp(dh / s.sh.torsoLen, 0, 1) * 0.5, drop = clamp((dh - s.sh.torsoLen * 0.3) / s.sh.L, 0, 0.4) * 0.8;
    bend(probe, s.base, lean, drop); hugHead(probe, s); tryPose(s.f, probe);
    s.sol = { lean, drop, front: frontOf(s.f), head: s.f.S.point(s.f.S.i('head'), s.sh.headC, V()) }; s.turn = s.bear;
  }
  const want = (W(A, A.sol.front) + W(B, B.sol.front)) * MT.hugSqueeze;
  const moved = close(pr, pr.D - want, pr.mutual ? 0.5 : 0.85);
  // heads pass cheek to cheek
  const heads = (W(A, A.sh.headW) + W(B, B.sh.headW));
  let sep = diff < pr.H * 0.12 ? heads * 0.5 : heads * 0.3;
  const along = pr.D - moved - W(A, A.sol.head.z) - W(B, B.sol.head.z), up = Math.abs(A.a.pos[1] + W(A, A.sol.head.y) - B.a.pos[1] - W(B, B.sol.head.y));
  const need = (W(A, A.sh.headR) + W(B, B.sh.headR)) * 0.85, have = W(A, A.sol.head.x) + W(B, B.sol.head.x);
  sep = clamp(Math.sqrt(Math.max(0, need * need - along * along - up * up)) + have, heads * 0.15, heads * 1.1);
  if (diff < pr.H * 0.12) sep = Math.max(sep, heads * 0.4);
  t1.set(pr.dir.z, 0, -pr.dir.x); // A's left
  A.off.addScaledVector(t1, -sep * 0.5); B.off.addScaledVector(t1, sep * 0.5);
  pr.M.set((A.a.pos[0] + B.a.pos[0]) / 2, A.a.pos[1] + (ha + hb) / 2, (A.a.pos[2] + B.a.pos[2]) / 2);
}

function planSide(pr) {
  const { A, B } = pr;
  const want = (W(A, A.sh.chestHalf) + W(B, B.sh.chestHalf)) * 1.15;
  close(pr, Math.max(0, pr.D - want), 0.8);
  A.hand = A.bear > 0 ? 'L' : 'R'; B.hand = B.bear > 0 ? 'L' : 'R';
  A.turn = A.bear * 0.35; B.turn = B.bear * 0.3;
  // the one embracing stands a touch behind
  A.off.x -= Math.sin(A.a.yaw || 0) * W(A, A.sh.H) * 0.05; A.off.z -= Math.cos(A.a.yaw || 0) * W(A, A.sh.H) * 0.05;
  A.sol = { lean: 0.05, drop: 0 }; B.sol = { lean: 0.05, drop: 0 };
}

function planBeast(pr) {
  const { A, B } = pr, sh = B.sh;
  // meet the creature at the front of its chest
  const ch = sh.B?.part('chest') || sh.B?.part('neck');
  const z = ch ? Math.max(ch.rest.a.z, ch.rest.b.z) + ch.cap * 0.8 : sh.H * 0.4, y = ch ? (ch.rest.a.y + ch.rest.b.y) / 2 : sh.H * 0.6;
  restW(B, 0, y, z, pr.M);
  const reach = Math.hypot(pr.M.x - A.a.pos[0], pr.M.z - A.a.pos[2]) - W(A, A.sh.front + A.sh.A * 0.05);
  A.off.copy(pr.dir).multiplyScalar(clamp(reach, -0.2, W(A, A.sh.H) * 1.6)); A.turn = A.bear;
  const dh = (A.a.pos[1] + W(A, A.sh.shY) - pr.M.y) / A.k;
  pr.small = dh < 0;
  A.sol = { lean: dh < 0 ? 0.05 : 0.15 + clamp(dh / A.sh.torsoLen, 0, 1) * 0.5, drop: dh < 0 ? -0.08 : clamp(dh / A.sh.L - 0.3, 0, 0.4) };
}
// The creature lowers its head to whoever hugs it.
function beastPose(fig, P, a) {
  const pr = pairs.get(a); if (!pr || pr.dead || pr.B.f !== fig || !(pr.w > 0.001)) return;
  const w = pr.w * pr.w * (3 - 2 * pr.w);
  P[C.qNeck] = lerp(P[C.qNeck], pr.small ? 0.6 : 0.2, w); P[C.qHead] = lerp(P[C.qHead], pr.small ? -0.2 : 0.1, w) + Math.sin(pr.clock * 9) * 0.05 * w;
  P[C.qNeckY] = lerp(P[C.qNeckY], 0.55, w); P[C.qTilt] = lerp(P[C.qTilt], 0.2, w); P[C.qPawR] *= 1 - w; P[C.qPawL] *= 1 - w; P[C.shut] = Math.max(P[C.shut], 0.7 * w);
  fig.st.lookYaw *= 1 - w; fig.st.lookPitch *= 1 - w;
}

function shoulderW(s, hand, out) {
  if (!s.step) return restW(s, (hand === 'L' ? 1 : -1) * s.sh.shX, s.sh.shY + seatDrop(s), 0, out);
  const p = s.s0[hand], yaw = (s.a.yaw || 0) + s.turn, c = Math.cos(yaw), n = Math.sin(yaw);
  return out.set(s.a.pos[0] + (p.x * c + p.z * n) * s.k + s.off.x, s.a.pos[1] + p.y * s.k, s.a.pos[2] + (-p.x * n + p.z * c) * s.k + s.off.z);
}
// World point -> the model space of a body after it has stepped and turned.
function localOf(s, p, out) {
  const yaw = (s.a.yaw || 0) + s.turn, c = Math.cos(yaw), n = Math.sin(yaw), wx = (p.x - s.a.pos[0] - s.off.x) / s.k, wz = (p.z - s.a.pos[2] - s.off.z) / s.k;
  return out.set(wx * c - wz * n, (p.y - s.a.pos[1]) / s.k, wx * n + wz * c);
}
function worldOf(s, p, out) {
  const yaw = (s.a.yaw || 0) + s.turn, c = Math.cos(yaw), n = Math.sin(yaw);
  return out.set(s.a.pos[0] + (p.x * c + p.z * n) * s.k + s.off.x, s.a.pos[1] + p.y * s.k, s.a.pos[2] + (-p.x * n + p.z * c) * s.k + s.off.z);
}
const twist = (P, hand) => { const sg = hand === 'R' ? 1 : -1; P[C.sy] = 0.2 * sg; P[C.hry] = 0.1 * sg; P[C.ny] = -0.25 * sg; P[SIDE[hand].fwd] = 0.12; return P; };

function planHands(pr) {
  const { A, B } = pr, five = pr.kind === 'high_five';
  for (const s of [A, B]) {
    if (pr.mode === 'side' || !s.step) { s.hand = Math.abs(s.bear) > 0.6 ? (s.bear > 0 ? 'L' : 'R') : 'R'; s.turn = 0; }
    else { s.hand = 'R'; s.turn = s.bear; }
    s.sol = { lean: 0, drop: 0 }; s.r = W(s, s.sh.A + s.sh.palm);
    if (s.step) { twist(bend(probe, s.base, 0, 0), s.hand); tryPose(s.f, probe); s.s0[s.hand].copy(s.f.S.wp[s.f.rig.side[s.hand].arm.a]); }
  }
  const pa = shoulderW(A, A.hand, V()), pb = shoulderW(B, B.hand, V());
  const small = A.r < B.r ? A : B, big = small === A ? B : A, ps = small === A ? pa : pb, pg = small === A ? pb : pa;
  const ratio = big.r / small.r, odd = ratio > 1.5;
  const y = odd ? ps.y + small.r * (five ? 0.7 : 0.4) : five ? (pa.y + pb.y) / 2 + small.r * (pr.mode === 'side' ? 0.75 : 0.5) : (pa.y + pb.y) / 2 - small.r * 0.55;
  const use = five ? 0.85 : 0.9;
  const span = (r, dy) => Math.sqrt(Math.max((r * 0.35) ** 2, (r * use) ** 2 - dy * dy));
  // a much taller partner stoops
  let stoop = 0;
  if (odd && big.step) {
    let best = 1e9;
    for (let dr = 0; dr <= 0.62; dr += 0.1) for (let ln = 0; ln <= 1.21; ln += 0.15) {
      twist(bend(probe, big.base, ln, dr), big.hand); tryPose(big.f, probe);
      const p = big.f.S.wp[big.f.rig.side[big.hand].arm.a], h = big.a.pos[1] + p.y * big.k - y, cost = Math.max(0, h - big.r * 0.6) / big.r * 4 + dr + ln * 0.5;
      if (cost < best) { best = cost; big.sol = { lean: ln, drop: dr }; big.s0[big.hand].copy(p); }
    }
    stoop = 1; shoulderW(big, big.hand, pg);
  }
  const ss = span(small.r, Math.abs(ps.y - y)), sg = span(big.r, Math.abs(pg.y - y));
  const flat = Math.hypot(pa.x - pb.x, pa.z - pb.z), gap = flat - (ss + sg);
  const minD = (W(A, A.sh.front) + W(B, B.sh.front)) * 1.25;
  if (gap > 0 && pr.mode !== 'side') {
    // closing along the line shortens the diagonal between shoulders by a little less
    const along = Math.abs((pb.x - pa.x) * pr.dir.x + (pb.z - pa.z) * pr.dir.z), across = Math.sqrt(Math.max(0, flat * flat - along * along));
    const want = Math.sqrt(Math.max(0, (ss + sg) ** 2 - across * across));
    close(pr, Math.min(along - want, Math.max(0, pr.D - minD)), stoop ? (small === A ? 0.4 : 0.6) : 0.5);
    shoulderW(A, A.hand, pa); shoulderW(B, B.hand, pb);
  }
  pr.M.lerpVectors(ps, pg, ss / (ss + sg)); pr.M.y = y;
  if (pr.mode === 'side') { const yaw = A.a.yaw || 0, fwd = small.r * (A.step && B.step ? 0.3 : 0.12); pr.M.x += Math.sin(yaw) * fwd; pr.M.z += Math.cos(yaw) * fwd; for (const p of [pa, pb]) { const y0 = p.y; p.lerp(pr.M, 0.15); p.y = y0; } }
  // each body bends until the point is within reach
  for (const s of [A, B]) {
    if (!s.step) continue;
    const d = s.f.rig.side[s.hand], lim = (s.sh.A + s.sh.palm) * Math.min(0.95, use + 0.06); localOf(s, pr.M, t3);
    for (let i = 0; i < 12; i++) {
      twist(bend(probe, s.base, s.sol.lean, s.sol.drop), s.hand); tryPose(s.f, probe);
      const p = s.f.S.wp[d.arm.a]; s.s0[s.hand].copy(p); if (p.distanceTo(t3) <= lim) break;
      if (p.y - t3.y > s.sh.A * 0.8 && s.sol.drop < 0.6) s.sol.drop += 0.05;
      if (s.sol.lean < (stoop ? 1.2 : 0.45)) s.sol.lean += 0.05; else break;
    }
  }
  // settle on a point both can reach
  if (A.step) worldOf(A, A.s0[A.hand], pa); if (B.step) worldOf(B, B.s0[B.hand], pb);
  for (let i = 0; i < 12; i++) for (const [s, p] of [[big, pg], [small, ps]]) { const l = pr.M.distanceTo(p), m = s.r * 0.93; if (l > m) pr.M.lerpVectors(p, pr.M, m / l); }
}

// ------------------------------------------------------------------ per frame
function envelope(pr) {
  const act = pr.A.a.act; if (!act) return 0;
  const sp = act.speed || 1, t = act.t / sp, rem = act.hold ? 9 : (act.dur - act.t) / sp, u = act.t / act.dur;
  switch (pr.kind) {
    case 'high_five': return sm(0, 0.3, u) * (1 - sm(0.72, 1, u));
    case 'handshake': return sm(0, 0.3, t) * sm(0, 0.3, rem);
    default: return sm(0, pr.mode === 'beast' ? MT.closeSec * 0.7 : MT.closeSec, t) * sm(0, MT.releaseSec, rem);
  }
}
const stays = s => !staged(s.a) && Math.hypot(s.a.pos[0] - s.home[0], s.a.pos[2] - s.home[1]) < 0.4 * W(s, s.sh.H);
function advance(pr, fig, dt) {
  if (pr.by === fig || !pr.by || pr.by.disposed || !pr.by.mo || pr.by.mo.pair !== pr || (pr.stale = (pr.stale || 0) + 1) > 3) {
    pr.by = fig; pr.stale = 0;
    const { A, B } = pr;
    const on = A.a.act?.clip === pr.kind && A.a.act.seq === A.seq && free(A.a) && free(B.a) && stays(A) && stays(B) && !B.f.disposed && !A.f.disposed && (pr.mutual ? (B.a.act?.clip === pr.kind || pr.t < 0.3 || A.a.act.t > A.a.act.dur * 0.8) : (!B.a.act || pr.mode === 'beast'));
    if (!on) pr.live = false;
    pr.clock += dt; if (pr.live) { pr.t = A.a.act.t / (A.a.act.speed || 1); pr.u = A.a.act.t / A.a.act.dur; }
    const want = pr.live ? envelope(pr) : 0;
    pr.w = pr.live ? want : Math.max(0, (pr.w || 0) - dt / MT.releaseSec);
    if (!pr.live && pr.w <= 0) drop(pr);
  }
}

const Q = newPose();
const BODY = Int16Array.from([...G.core, ...G.legs, ...G.shrug]);

export function contactPose(fig, P, a, ctx, dt, fresh) {
  if (!MT.on.contact || !ctx.g?.actors || !ctx.V?.figs) return;
  if (!usable(fig)) { if (pairs.size) beastPose(fig, P, a); return; }
  const S = castOf(fig); let pr = S.pair;
  if (pr && (pr.dead || (pr.A.f !== fig && pr.B.f !== fig))) pr = S.pair = null;
  if (fresh && pr) { for (const s of [pr.A, pr.B]) if (s.f.mo) s.f.mo.tried = null; drop(pr); pr = null; }
  if (a.act && KINDS[a.act.clip] && (!pr || !pr.live) && S.tried !== a.act) {
    if (free(a) && !staged(a) && fig.curLod < 2) {
      if (pr) drop(pr);
      pr = join(fig, a, ctx);
      // partners may start a moment apart
      if (!pr && a.act.t > 0.25) S.tried = a.act;
    } else S.tried = a.act;
  }
  if (!pr) return;
  advance(pr, fig, dt);
  if (pr.dead) return;
  const me = pr.A.f === fig ? pr.A : pr.B, w = pr.w || 0;
  me.w = w; if (w <= 0.001) return;
  const R = fig.rig, k = me.k, e = w * w * (3 - 2 * w), sol = me.sol, t = pr.clock;

  // body
  if (me.step && sol) {
    if (pr.kind === 'kiss') kissBend(Q, me.base, sol.lean, sol.drop); else bend(Q, me.base, sol.lean, sol.drop);
    if (pr.kind === 'kiss') {
      Q[C.shut] = 1;
      Q[C.fzL] = -0.06; Q[C.fzR] = -0.22;
    } else if (pr.kind === 'hug') {
      const sw = Math.sin(t * 3.2) * 0.035 * (me === pr.A ? 1 : -1);
      if (pr.mode === 'side') { const sg = me.hand === 'L' ? 1 : -1; Q[C.sz] = -sg * 0.1; Q[C.nz] = -sg * 0.18; Q[C.ny] = sg * 0.25; Q[C.nx] += 0.08; }
      else if (pr.mode === 'beast') { Q[C.nz] = 0.2; Q[C.ny] = 0.5; Q[C.nx] -= 0.1; }
      else { Q[C.sz] = sw; hugHead(Q, me); }
    } else {
      twist(Q, me.hand);
      if (pr.kind === 'handshake') Q[C.nx] += Math.sin(t * 8) * 0.04;
      else { const u = pr.u || 0, hit = Math.exp(-(((u - 0.47) / 0.08) ** 2)); Q[C.sx] += -0.06 * sm(0.1, 0.3, u) * (1 - sm(0.3, 0.45, u)) + 0.08 * hit; }
    }
    const keep = pr.kind === 'handshake' || pr.kind === 'high_five' ? 0.1 : 0;
    mixG(P, Q, e * (1 - keep), BODY);
    if (pr.kind === 'kiss') P[C.shut] = Math.max(P[C.shut], e * 0.9);
    if (pr.kind === 'hug') P[C.shut] = Math.max(P[C.shut], e * 0.6);
    // travel
    const yaw = a.yaw || 0, c = Math.cos(yaw), n = Math.sin(yaw);
    const lx = (me.off.x * c - me.off.z * n) / k, lz = (me.off.x * n + me.off.z * c) / k;
    // gx, gz are applied after the body's own rotation
    P[C.gx] += (lx / R.L) * e; P[C.gz] += (lz / R.L) * e; P[C.spin] += me.turn * e;
    const far = Math.hypot(lx, lz) / R.L;
    if (far > 0.25 && e < 0.999) { // step across
      const steps = Math.max(1, Math.round(far / 0.6)), ph = e * steps * PI;
      P[C.fyL] += Math.max(0, Math.sin(ph)) * 0.12; P[C.fyR] += Math.max(0, -Math.sin(ph)) * 0.12; P[C.hy] += Math.abs(Math.sin(ph)) * 0.02;
    }
  } else if (!me.step) {
    // seated: twist and lean toward the partner
    const b = clamp(me.bear, -1.6, 1.6);
    P[C.sy] += b * 0.15 * e; P[C.cy] += b * 0.08 * e; P[C.sz] -= Math.sin(b) * 0.26 * e; P[C.hx] += Math.sin(b) * 0.1 * e; P[C.ny] = lerp(P[C.ny], b * 0.4, e);
  }
  if (pr.kind === 'hug' || pr.kind === 'kiss') { fig.st.lookYaw *= 1 - e; fig.st.lookPitch *= 1 - e; }

  // arms get ready; the solve hook places them exactly
  for (const s of 'LR') {
    const ch = SIDE[s], used = pr.kind === 'hug' ? (pr.mode !== 'side' || s === me.hand) : pr.kind === 'kiss' || s === me.hand;
    if (!used) { if (me === pr.A || pr.mutual) { P[ch.ax] = lerp(P[ch.ax], 0.2, e); P[ch.ay] = lerp(P[ch.ay], me.seated ? -0.75 : -0.9, e); P[ch.az] = lerp(P[ch.az], me.seated ? 0.4 : 0.1, e); P[ch.ex] = lerp(P[ch.ex], 0.4, e); P[ch.ey] = lerp(P[ch.ey], -0.2, e); P[ch.ez] = lerp(P[ch.ez], -1, e); P[ch.aw] *= 1 - e; P[ch.wt] *= 1 - e; P[ch.wb] *= 1 - e; P[ch.cu] = lerp(P[ch.cu], 0.35, e); } continue; }
    let x = 0.1, y = -0.4, z = 0.7;
    if (pr.kind === 'high_five') { const u = pr.u || 0, up = sm(0.28, 0.45, u); x = lerp(0.55, 0.1, up); y = lerp(0.5, 0.45, up); z = lerp(-0.05, 0.75, up); }
    else if (pr.kind === 'hug') { const o = sm(0.3, 1, w); x = lerp(0.7, 0.2, o); y = -0.1; z = lerp(0.5, 0.8, o); }
    else if (pr.kind === 'handshake') { x = -0.1; y = -0.5; z = 0.75; }
    P[ch.ax] = lerp(P[ch.ax], x, e); P[ch.ay] = lerp(P[ch.ay], y, e); P[ch.az] = lerp(P[ch.az], z, e); P[ch.aw] = lerp(P[ch.aw], 1, e);
    P[ch.ex] = lerp(P[ch.ex], 0.8, e); P[ch.ey] = lerp(P[ch.ey], -0.8, e); P[ch.ez] = lerp(P[ch.ez], -0.2, e);
    P[ch.wb] = lerp(P[ch.wb], 0, e); P[ch.wt] = lerp(P[ch.wt], 0, e); P[ch.wd] = lerp(P[ch.wd], 0, e); P[ch.pt] *= 1 - e;
    P[ch.cu] = lerp(P[ch.cu], pr.kind === 'high_five' ? 0.05 : 0.4, e);
  }
}

// The shared point where hands meet now.
function meet(pr, out) {
  out.copy(pr.M);
  if (pr.kind === 'handshake') { const u = pr.u || 0, k = sm(0.2, 0.3, u) * (1 - sm(0.75, 0.9, u)); out.y += Math.sin(pr.clock * 16) * 0.022 * pr.H * (pr.A.a.act?.hold ? 1 : k); }
  return out;
}

export function contactSolve(fig, P, a) {
  const pr = fig.mo?.pair; if (!pr || pr.dead || !MT.on.contact) return;
  const me = pr.A.f === fig ? pr.A : pr.B, ot = me === pr.A ? pr.B : pr.A, w = me.w; if (w <= 0.001) return;
  const e = w * w * (3 - 2 * w), R = fig.rig, S = fig.S, sh = me.sh, X = frameOf(fig);

  if (pr.kind === 'kiss' && me.step) {
    // settle the lips exactly on the meeting point
    t3.copy(pr.M).addScaledVector(pr.dir, (me === pr.A ? -1 : 1) * (pr.air || 0)); toL(X, t3, t1);
    for (let i = 0; i < 2; i++) {
      mouthAt(fig, t0); t2.subVectors(t1, t0).multiplyScalar(i ? 1 : e);
      const dy = clamp(t2.y, -sh.H * 0.08, sh.H * 0.05);
      P[C.gx] += (t2.x / R.L); P[C.gz] += (t2.z / R.L); P[C.hy] += dy / R.L;
      resolve(fig, P);
      if (i === 0 && e < 0.999) break;
    }
  }
  const v = viewOf(fig, ot.f); if (!v) return;
  const hw = pr.kind === 'high_five' ? sm(0.25, 0.45, pr.u || 0) * (1 - sm(0.62, 0.85, pr.u || 0)) * Math.min(1, w * 2) : sm(0.35, 1, w);
  if (hw <= 0.001) return;
  const busy = s => !!a.held?.['hand' + s] || fig.ikS[s].w > 0.1;

  if (pr.kind === 'handshake' || pr.kind === 'high_five') {
    const s = me.hand, d = R.side[s]; if (fig.ikS[s].w > 0.1) return;
    toL(X, meet(pr, t3), t1);
    const sp = S.wp[d.arm.a];
    // direction from this shoulder to the other's, through the meeting point
    dirL(X, pr.dir, d0); if (me === pr.B) d0.negate();
    pole.set(d.k * 0.6, -1, -0.2);
    if (pr.kind === 'handshake') {
      // palms face each other across the line, fingers forward
      n0.crossVectors(d0, UP).normalize(); // right of d0
      if (d.k < 0) n0.negate(); // right palm faces left
      t0.subVectors(t1, sp).normalize().lerp(d0, 0.5).normalize();
      p0.copy(t1).addScaledVector(n0, -sh.thick * 0.8).addScaledVector(t0, -sh.palm);
      reachTo(fig, s, p0, pole, hw); orient(fig, s, t0, n0, hw); curl(fig, s, 0.55, hw);
    } else {
      n0.copy(d0); t0.copy(UP).addScaledVector(d0, 0.15).normalize();
      p0.copy(t1).addScaledVector(n0, -sh.thick).addScaledVector(t0, -sh.palm);
      pole.set(d.k * 1, -0.8, 0);
      reachTo(fig, s, p0, pole, hw); orient(fig, s, t0, n0, hw); curl(fig, s, 0.05, hw);
    }
    return;
  }

  // partner's frame in this space
  const oc = v.centre('chest', t3) || v.centre('spine', t3); if (!oc) return;
  const of = n1.set(0, 0, 1).applyQuaternion(v.q);
  const ohalf = ot.sh.half * v.k, odepth = (ot.sh.front + ot.sh.back) * 0.5 * v.k;
  const top = v.bone('upperArmL', V()) || V().copy(oc), low = v.centre('hips', V()) || V().copy(oc);
  const F = V().copy(of), Cc = V().copy(oc), gapTo = (p, n) => v.dist(p, undefined, n);

  for (const s of 'LR') {
    const d = R.side[s], sp = V().copy(S.wp[d.arm.a]); if (busy(s)) continue;
    // which way round the partner this arm goes, in this space
    const out = V(d.k, 0, 0);
    let y = sp.y, ang;
    const lo = low.y, hi = top.y;
    if (pr.mode === 'beast') {
      if (s === 'L') { const nk = v.centre('neck', V()); if (nk && sp.y > Cc.y) Cc.lerp(nk, 0.6); } y = clamp(sp.y + sh.A * 0.5, Cc.y - odepth * 0.4, Cc.y + odepth); ang = 1.5;
    } else if (pr.mode === 'side') {
      if (s !== me.hand) continue;
      // over the far shoulder
      const far = v.bone(ot.hand === 'L' ? 'upperArmR' : 'upperArmL', V()) || Cc;
      const tgt = V(), lim = (sh.A + sh.palm) * 0.95, under = me === pr.B;
      for (let i = 0; i <= 6; i++) {
        // the one embraced reaches round the waist
        if (under) { tgt.copy(Cc); tgt.y = clamp(sp.y - sh.A * 0.45, lerp(lo, hi, 0.2), lerp(lo, hi, 0.6)); const an = 0.5 + i * 0.15; p0.copy(tgt).addScaledVector(F, -odepth * 2.5 * Math.cos(an)).addScaledVector(out, -odepth * 2.5 * Math.sin(an)); }
        else { tgt.copy(far).lerp(Cc, 0.15 + i * 0.14); tgt.y = lerp(far.y, Cc.y, 0.3 + i * 0.1); p0.copy(tgt).addScaledVector(F, -odepth * 2.5).addScaledVector(UP, odepth * 0.8); }
        v.surface(p0, tgt, t1, n0);
        if (t1.distanceTo(sp) < lim) break;
      }
      d0.subVectors(far, sp).normalize();
      pole.set(d.k * 0.3, under ? -1 : -0.5, -1);
      touch(fig, s, t1, n0, d0, pole, hw, 0.4); clearArm(fig, s, gapTo, hw);
      continue;
    } else if (pr.kind === 'kiss') {
      if (me.tall) { y = lerp(lo, hi, 0.55); ang = 1.9; } else { y = lerp(lo, hi, 0.95); ang = 1.25; }
    } else {
      // one arm over, one under
      const over = (s === 'L') === me.tall;
      y = clamp(sp.y + (over ? 0.05 : -0.25) * sh.A, lerp(lo, hi, 0.3), hi); ang = over ? 2.5 : 2.3;
      if (over) y = Math.max(y, lerp(lo, hi, 0.7));
    }
    // walk round the partner's torso from the near side until the arm runs out
    const axis = V(Cc.x, y, Cc.z), near = V(0, 0, -Cc.z).normalize();
    if (near.lengthSq() < 0.5) near.set(0, 0, -1);
    const reach = (sh.A + sh.palm) * 0.93, R0 = Math.max(ohalf, odepth) * 2.2;
    let found = false;
    for (let i = 0; i <= 8; i++) {
      const an = lerp(ang, 0.5, i / 8);
      d0.copy(near).multiplyScalar(Math.cos(an)).addScaledVector(out, Math.sin(an));
      p0.copy(axis).addScaledVector(d0, R0);
      v.surface(p0, axis, t1, n0);
      if (t1.distanceTo(sp) < reach) { found = true; break; }
    }
    if (!found) { t2.subVectors(t1, sp).setLength(reach); t1.addVectors(sp, t2); }
    // fingers continue round the body
    t2.crossVectors(UP, n0).multiplyScalar(-d.k).normalize();
    if (pr.kind === 'kiss' && !me.tall) t2.lerp(UP, 0.6).normalize();
    pole.set(d.k, pr.kind === 'kiss' ? -0.8 : -0.35, 0.1);
    touch(fig, s, t1, n0, t2, pole, hw, 0.3); clearArm(fig, s, gapTo, hw);
  }
}
const UP = V(0, 1, 0);

export function contactFace(fig, fs) {
  const pr = fig.mo?.pair; if (!pr || pr.dead || !(pr.w > 0.3) || fs.over) return;
  if (pr.kind === 'hug' && (fs.face === 'neutral' || !fs.face)) { fs.over = 'love'; fs.overW = 0.6 * pr.w; }
  if (pr.kind === 'kiss') { fs.over = 'kiss'; fs.overW = pr.w; fs.shut = Math.max(fs.shut, pr.w); }
}
