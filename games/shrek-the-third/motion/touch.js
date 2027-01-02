// Contact with whatever holds a body or is held by it: carriers, mounts, seats, beds, walls, captives and loads.
import * as THREE from '../vendor/three.module.min.js';
import { C, SIDE, MT, clamp, lerp, sm, damp, usable } from './kit.js';
import { castOf } from './clips.js';
import { carryKind } from '../beasts/rt/mounts.js';
import { bodyOf } from './body.js';
import { around, cast } from './probe.js';
import { V, figOf, frameOf, toW, toL, dirW, dirL, shapeOf, reachTo, stepTo, orient, curl, touch, viewOf, shiftBody } from './ik.js';

const UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const a0 = V(), a1 = V(), a2 = V(), a3 = V(), n0 = V(), d0 = V(), pl = V(), q0 = new THREE.Quaternion();
const st = S => S.tc ||= { lift: 0, wall: null, scan: 0, cap: null, capW: 0, holdW: 0, gripW: 0, box: null };
const busy = (fig, a, s) => !!a.held?.['hand' + s] || fig.ikS[s].w > 0.1;
const ease = (T, k, on, dt, fresh, rate = 8) => (T[k] = fresh ? (on ? 1 : 0) : damp(T[k] || 0, on ? 1 : 0, rate, dt));
const CORE = p => /^(hips|spine|chest)$/.test(p.name);
const TRUNK = p => /^(hips|spine|chest|thigh|upperArm)/.test(p.name);

// ------------------------------------------------------------------ carrying
function styleOf(host, load, lf) {
  const kind = carryKind(load); if (!kind || kind === 'free' || kind === 'side') return null;
  if (!lf || !usable(lf)) return null;
  if (kind !== 'front') return kind;
  const yaw = load.mount.yaw || 0, big = (load.height || 1) > (host.height || 1.8) * 0.5;
  if (lf.info.height < 0.8 && !big || load.data?.cradle) return /baby/.test(host.base || '') ? 'cradle' : 'lap';
  if (Math.abs(Math.sin(yaw)) > 0.7 || load.face === 'sleep') return 'across';
  if (Math.abs(Math.cos(yaw) + 1) < 0.3) return 'hug';
  return 'lap';
}

// Where the load's origin rests, in the carrier's model space.
function anchorFor(fig, T, out) {
  const R = fig.rig, S = fig.S, sh = shapeOf(fig), L = T.load, ls = shapeOf(L.f), k = (L.f.root.scale.x || 1) / (fig.root.scale.x || 1);
  const depth = (ls.front + ls.back) * k, A = sh.A;
  let y, z;
  switch (L.style) {
    case 'over': { // above the head, but never beyond the arms' reach
      z = A * 0.2; const across = Math.max(0, Math.abs(R.sh.x) - ls.half * k * 0.7);
      y = Math.min(Math.max(sh.shY + A * 0.85, sh.H + A * 0.2), sh.shY + Math.sqrt(Math.max(A * A * 0.25, A * A * 1.15 - across * across - z * z))); break;
    }
    case 'shoulder': { const d = R.side[L.side]; out.copy(S.wp[d.arm.a]); out.x += d.k * sh.armR * 0.2; out.y += sh.armR * 0.8; out.z += ls.L * k * 0.05; return out; }
    case 'across': y = sh.shY - A * 0.62; z = sh.front + depth * 0.5 + A * 0.02; break;
    case 'hug': y = sh.shY - Math.min(A * 0.75, (ls.shY - ls.hipY) * k * 1.1); z = sh.front + ls.front * k * 0.95; break;
    case 'cradle': y = sh.shY - A * 0.6; z = sh.front + ls.half * k * 0.75 + A * 0.04; break;
    default: y = sh.shY - A * 0.68; z = sh.front + ls.back * k + A * 0.08;
  }
  out.set(0, y, z);
  if (L.style === 'cradle') out.x = A * 0.05;
  // follow the chest, but stay upright
  S.point(R.chest, out, a3); out.lerp(a3, L.style === 'over' ? 0.5 : 0.85);
  return out;
}

function findLoad(fig, a, ctx, T, dt, fresh) {
  if ((T.scan -= dt) > 0 && !fresh) return;
  T.scan = 0.2; let found = null;
  if (ctx.g?.actors && fig.load && (fig.load.front || fig.load.over || fig.load.L || fig.load.R)) {
    for (const o of [fig.load.over, fig.load.front, fig.load.L, fig.load.R]) {
      if (!o || o.mount?.on !== a) continue; const f = figOf(ctx, o), style = styleOf(a, o, f);
      if (style) { found = { a: o, f, style, side: o === fig.load.L ? 'L' : o === fig.load.R ? 'R' : null }; break; }
    }
  }
  T.load = found;
}

function carrierPose(fig, S, T, P, a, ctx, dt, fresh) {
  findLoad(fig, a, ctx, T, dt, fresh);
  const L = T.load, ok = L && L.a.mount?.on === a && !L.f.disposed && (L.style === 'shoulder' ? fig.load['w' + L.side] > 0.5 : fig.load.w > 0.5 || /baby/.test(fig.st.baseName));
  const w = ease(T, 'holdW', !!ok && !(a.act && !a.act.upper), dt, fresh);
  if (ok) T.held = L;
  if (w < 0.01 || !T.held) { T.held = null; return; }
  const style = T.held.style, heavy = clamp((T.held.a.height || 1) / (a.height || 1.8));
  if (style === 'over') { P[C.sx] = lerp(P[C.sx], -0.04, w); P[C.hy] -= 0.06 * w; P[C.nx] += 0.05 * w; P[C.fxL] += 0.08 * w; P[C.fxR] += 0.08 * w; }
  else if (style === 'shoulder') { const sg = T.held.side === 'L' ? 1 : -1; P[C.sz] += sg * 0.08 * w; P[C.nz] += sg * 0.2 * w; P[C.ny] -= sg * 0.2 * w; }
  else { P[C.sx] -= 0.1 * heavy * w; P[C.hz] += 0.04 * heavy * w; if (style === 'hug') P[C.ny] += 0.35 * w; }
}

function loadPose(fig, S, T, P, a, ctx, dt, fresh) {
  T.riding = null;
  const host = a.mount?.on; if (!host?.cast || a.base !== 'carried') return;
  const hf = figOf(ctx, host), H = hf?.mo?.tc; if (!H?.held || H.held.a !== a || H.holdW < 0.01) return;
  const style = H.held.style, R = fig.rig, sh = shapeOf(fig), w = H.holdW, t = fig.t;
  T.riding = { hf, style, w };
  const X = frameOf(hf); toW(X, anchorFor(hf, { load: H.held }, a0), a1);
  fig.root.position.lerp(a1, w); fig.root.updateMatrixWorld(true);
  const b = Math.sin(t * 3);
  if (style === 'over') {
    if (a.act) return;
    // held up under the thighs, legs dangling
    for (const s of 'LR') { const c = SIDE[s], k = s === 'L' ? 1 : -1; P[c.fx] = 0.2; P[c.fy] = 0.5; P[c.fz] = 0.45 + b * k * 0.05; P[c.kn] = 0.6; }
    P[C.sx] = 0.1;
  } else if (style === 'shoulder') {
    // folded over the shoulder: legs hang down the carrier's front, torso down the back
    P[C.gx] = 0; P[C.gz] = 0; P[C.gy] = (sh.front * 0.8 - R.hipRest.y) / R.L; P[C.grx] = 1.6; P[C.gry] = Math.PI - (a.mount.yaw || 0); P[C.grz] = 0;
    P[C.hx] = P[C.hy] = P[C.hz] = P[C.hrx] = P[C.hry] = P[C.hrz] = 0; P[C.air] = 1; P[C.plant] = 0;
    P[C.sx] = 0.7; P[C.cx] = 0.3; P[C.sy] = P[C.sz] = P[C.cy] = P[C.cz] = P[C.nz] = 0; P[C.nx] = -0.45; P[C.ny] = 0.4;
  } else if (style === 'across') {
    P[C.grx] = lerp(P[C.grx], -1.25, w); P[C.sx] = lerp(P[C.sx], 0.35, w);
    for (const s of 'LR') { const c = SIDE[s]; P[c.fy] = lerp(P[c.fy], 0.3, w); P[c.fz] = lerp(P[c.fz], 0.35, w); }
  } else if (style === 'hug') {
    for (const s of 'LR') { const c = SIDE[s]; P[c.fx] = 0.45; P[c.fy] = 0.35; P[c.fz] = 0.45; P[c.kn] = 1.2; }
    P[C.ny] = 0.4; P[C.sx] = 0.1;
  }
}

function carrierSolve(fig, S, T, P, a) {
  const L = T.held, w = T.holdW; if (!L || w < 0.01 || L.f.disposed || !L.f.S || L.f.mo?.tc?.riding?.hf !== fig) return;
  const v = viewOf(fig, L.f); if (!v) return;
  const R = fig.rig, K = fig.S, sh = shapeOf(fig);
  const chest = v.centre('chest', V()) || v.centre('spine', V()), hips = v.centre('hips', V()) || v.centre('spine', V()); if (!chest || !hips) return;
  const under = (pt, out, nrm, filt = TRUNK) => v.surface(a2.set(pt.x, pt.y - sh.A, pt.z + sh.A * 0.25), pt, out, nrm, filt);
  const reach = sh.A + sh.palm * 0.5;
  const put = (s, p, n, dir, pole, cu = 0.4) => {
    if (busy(fig, a, s)) return; const sp = K.wp[R.side[s].arm.a];
    if (p.distanceTo(sp) > reach * 1.05) p.sub(sp).setLength(reach * 1.05).add(sp);
    touch(fig, s, p, n, dir, pole, w, cu);
  };
  if (L.style === 'shoulder') {
    const s = L.side, d = R.side[s];
    const th = v.centre('thighL', V(), 0.6), th2 = v.centre('thighR', V(), 0.6); if (!th || !th2) return;
    const c = th.lerp(th2, 0.5); v.surface(a2.set(c.x + d.k * 0.1, c.y, c.z + sh.A), c, a0, n0, p => /^thigh/.test(p.name));
    put(s, a0, n0, d0.set(-d.k, 0.3, 0), pl.set(d.k * 0.5, -1, 0.2)); return;
  }
  // which hand takes which end
  const leftFirst = chest.x > hips.x;
  for (const s of 'LR') {
    const d = R.side[s], head = (s === 'L') === leftFirst; pl.set(d.k * 0.6, -1, -0.3);
    switch (L.style) {
      case 'across': {
        const c = head ? V().copy(chest).lerp(hips, 0.15) : (v.centre('thighL', V(), 0.55) || V().copy(hips)).lerp(hips, 0.15);
        under(c, a0, n0); put(s, a0, n0, d0.set(-d.k * 0.3, 0.5, 1), pl);
        break;
      }
      case 'over': {
        const l = v.centre('thighL', V(), 0.35), r = v.centre('thighR', V(), 0.35); if (!l || !r) break;
        const c = (l.x > r.x) === (s === 'L') ? l : r;
        v.surface(a2.set(c.x + d.k * sh.A * 0.6, c.y - sh.A, c.z), c, a0, n0, TRUNK); n0.lerp(DOWN, 0.5).normalize();
        put(s, a0, n0, d0.set(-d.k * 0.5, 0.3, 0.8), pl.set(d.k, -0.2, -0.2), 0.5); break;
      }
      case 'cradle': {
        const c = head ? a1.copy(chest) : a1.copy(hips);
        v.surface(a2.set(c.x + d.k * sh.A * 0.3, c.y - sh.A * 0.6, c.z + sh.A * 0.5), c, a0, n0, CORE);
        put(s, a0, n0, d0.set(-d.k, 0.2, 0.3), pl, 0.35); break;
      }
      case 'hug': {
        const c = s === 'L' ? a1.copy(chest) : a1.copy(hips).lerp(chest, 0.3);
        v.surface(a2.set(c.x + d.k * sh.A * 0.5, c.y - (s === 'R' ? sh.A * 0.4 : 0), c.z + sh.A), c, a0, n0, CORE);
        put(s, a0, n0, d0.set(-d.k, 0.2, 0.4), pl); break;
      }
      default: { // on the lap of the forearms, hands at the sides
        const c = a1.copy(hips).lerp(chest, 0.35);
        v.surface(a2.set(c.x + d.k * sh.A, c.y - sh.A * 0.35, c.z + sh.A * 0.2), c, a0, n0, CORE);
        put(s, a0, n0, d0.set(-d.k * 0.2, 0.1, 1), pl);
      }
    }
  }
}

function loadSolve(fig, S, T, P, a) {
  const r = T.riding; if (!r || r.hf.disposed) return;
  const R = fig.rig, K = fig.S, sh = shapeOf(fig);
  if (r.style === 'shoulder') {
    const v = viewOf(fig, r.hf); if (!v) return;
    const fw = V(0, 0, 1).applyQuaternion(v.q), t = fig.t;
    for (const s of 'LR') {
      const d = R.side[s], hip = K.wp[d.leg.a], len = d.leg.len, sw = Math.sin(t * 3 + d.k) * len * 0.05;
      // legs down the carrier's chest
      a0.copy(hip).addScaledVector(fw, len * 0.3 + sw); a0.y -= len * 0.9;
      const dd = v.dist(a0, CORE, n0); if (dd < sh.legR) a0.addScaledVector(n0, sh.legR - dd);
      pl.copy(fw).addScaledVector(UP, 0.5); stepTo(fig, s, a0, pl, r.w);
      // arms hang down the back
      const sp = K.wp[d.arm.a]; a0.copy(sp).addScaledVector(fw, -sh.A * 0.1 + sw); a0.y -= sh.A * 0.92;
      const da = v.dist(a0, CORE, n0); if (da < sh.armR) a0.addScaledVector(n0, sh.armR - da);
      pl.copy(fw).negate(); reachTo(fig, s, a0, pl, r.w);
    }
  }
  if (r.style === 'hug') {
    const v = viewOf(fig, r.hf); if (!v) return;
    for (const s of 'LR') {
      const d = R.side[s], o = v.bone(s === 'L' ? 'upperArmR' : 'upperArmL', a1); if (!o) continue;
      const c = v.centre('chest', a3); a1.lerp(c, 0.3);
      v.surface(a2.set(a1.x, a1.y + sh.A * 0.5, a1.z + sh.A), a1, a0, n0, CORE);
      const sp = K.wp[d.arm.a]; if (a0.distanceTo(sp) > sh.A * 1.3) { a0.sub(sp).setLength(sh.A).add(sp); }
      touch(fig, s, a0, n0, d0.set(-d.k * 0.5, 0.3, 1), pl.set(d.k, -0.5, 0), r.w);
    }
  }
}

// The carry socket marks where the load rests.
function carrierPost(fig, T) {
  const L = T.held, cs = fig.sockets.carry; if (!L || !cs?.userData.restP || L.style === 'shoulder' || T.holdW < 0.01 || fig.info.fixedCarry) return;
  const R = fig.rig, K = fig.S; if (fig.model.sockets.carry?.bone !== R.chest) return;
  anchorFor(fig, { load: L }, a0); q0.copy(K.wq[R.chest]).invert(); a0.sub(K.wp[R.chest]).applyQuaternion(q0);
  cs.position.lerp(a0, T.holdW);
}

// ------------------------------------------------------------------ riding
// Half width of a mount's barrel, tack included, at depths below its seat.
function barrel(hf) {
  const m = hf.model; if (m._barrel) return m._barrel;
  const g = hf.info.girth || shapeOf(hf).half, deep = hf.info.depth || g, n = 8, seat = m.sockets?.seat?.p, w = new Float32Array(n);
  if (m.pos && seat) {
    const ok = m.bones.map(b => !/wing|Upper|Lower|Foot|tail|head|neck/i.test(b.name)), span = (hf.info.bodyLen || g * 4) * 0.25;
    for (let i = 0, j = 0; i < m.pos.length; i += 3, j++) {
      if (!ok[m.si[j * 4]] || Math.abs(m.pos[i + 2] - seat[2] - span * 0.5) > span) continue;
      const k = Math.floor(((seat[1] - m.pos[i + 1]) / (deep * 2)) * n); if (k >= 0 && k < n) w[k] = Math.max(w[k], Math.min(g * 1.15, Math.abs(m.pos[i])));
    }
  }
  for (let k = 0; k < n; k++) { const u = ((k + 0.5) / n) * 2 - 1; w[k] = Math.max(w[k], g * Math.sqrt(Math.max(0.2, 1 - u * u))); }
  return (m._barrel = { w, deep, n });
}
function rideSolve(fig, S, T, P, a, ctx, dt, fresh) {
  const host = a.mount?.on, base = fig.st.baseName;
  const on = !!host?.cast && /^ride/.test(base) && a.data?.spread === undefined;
  const hf = on && figOf(ctx, host); const w = ease(T, 'rideW', !!hf && hf.rig.kind !== 'biped', dt, fresh);
  if (!hf || w < 0.01 || hf.rig.kind === 'biped') return;
  const v = viewOf(fig, hf); if (!v) return;
  const R = fig.rig, K = fig.S, sh = shapeOf(fig), I = hf.info, hs = shapeOf(hf);
  const bar = barrel(hf), half = (I.girth || hs.half) * v.k, deep = bar.deep * v.k;
  if (half > sh.L * 1.1) return; // too broad to straddle
  const gallop = base === 'ride_gallop';
  // half width of the barrel at a depth below the seat
  const flank = y => { const u = (-y / (deep * 2)) * bar.n; return u >= bar.n ? bar.w[bar.n - 1] * 0.8 * v.k : bar.w[Math.max(0, Math.floor(u))] * v.k; };
  for (const s of 'LR') {
    const d = R.side[s], hip = K.wp[d.leg.a], l0 = d.leg.l0, l1 = d.leg.l1, clear = sh.legR * 0.7;
    // the knee rests against the flank, ahead of and below the hip
    const ky = hip.y - l0 * (gallop ? 0.5 : 0.62), kx = Math.max(Math.abs(hip.x), flank(ky) + clear);
    const out = Math.min(l0 * 0.7, kx - Math.abs(hip.x)), rest = Math.sqrt(l0 * l0 - out * out), dn = Math.min(rest * 0.95, hip.y - ky);
    a1.set(hip.x + d.k * out, hip.y - dn, hip.z + Math.sqrt(Math.max(0, rest * rest - dn * dn)));
    // the heel hangs under the knee
    const fy = a1.y - l1 * 0.95, fx = Math.min(Math.abs(a1.x) + l1 * 0.15, Math.max(Math.abs(a1.x) * 0.97, flank(fy) + clear * 0.8));
    a0.set(d.k * fx - a1.x, fy - a1.y, -l1 * (gallop ? 0.3 : 0.15)).setLength(l1 * 0.98); a3.addVectors(a1, a0);
    pl.addVectors(hip, a3).multiplyScalar(0.5); pl.subVectors(a1, pl);
    stepTo(fig, s, a3, pl, w);
  }
  // reins held together over the withers
  if (a.act && !/nod|shake|laugh|gasp/.test(a.act.clip)) return;
  const nk = v.centre('neck', V(), 0.2); if (!nk) return;
  const bob = gallop ? Math.sin(fig.t * 10.5) * 0.04 * sh.A : 0;
  for (const s of 'LR') {
    if (busy(fig, a, s)) continue; const d = R.side[s], sp = K.wp[d.arm.a];
    a0.set(d.k * sh.A * 0.22, Math.max(nk.y + sh.A * 0.25, sp.y - sh.A * 0.75), clamp(nk.z - sh.A * 0.2, sp.z + sh.A * 0.4, sp.z + sh.A * (gallop ? 0.8 : 0.65)) + bob);
    a0.y = Math.min(a0.y, sp.y - sh.A * 0.3);
    reachTo(fig, s, a0, pl.set(d.k * 0.6, -0.8, -0.6), w); orient(fig, s, d0.set(-d.k * 0.3, -0.2, 1), n0.set(-d.k, -0.3, 0), w); curl(fig, s, 0.9, w);
  }
}

// ------------------------------------------------------------------ seats and beds
const seatY = (fig, a, dflt) => { const k = fig.root.scale.x || 1; return (a.data?.seat ?? dflt ?? Math.min(0.45, fig.rig.H * k * 0.26)) / k; };

function sitSolve(fig, S, T, P, a, ctx, dt, fresh) {
  const base = fig.st.baseName, floor = base === 'sit_floor', on = (base === 'sit' || base === 'sit_talk' || floor) && S.K.odd < 1;
  const w = ease(T, 'sitW', on && !a.act, dt, fresh, 6), tw = ease(T, 'lapW', on && !a.act && !a.speaking && (fig.st.talkW || 0) < 0.3 && base !== 'sit_talk', dt, fresh, 5);
  if (w < 0.01 && tw < 0.01) return;
  const R = fig.rig, K = fig.S, sh = shapeOf(fig), B = bodyOf(fig); if (!B) return;
  const fl = on ? floor : T.floor; T.floor = fl;
  if (w > 0.01 && !fl && !a.mount && seatY(fig, a) > sh.L * 0.25) {
    // a foot hovering just above the floor settles onto it
    const ank = R.I.ankY || sh.L * 0.1;
    for (const s of 'LR') {
      const d = R.side[s], hip = K.wp[d.leg.a], cur = K.wp[d.leg.c], gap = cur.y - ank;
      if (Math.abs(gap) < 1e-3 || gap > d.leg.l1 * 0.3) continue;
      a0.set(cur.x, ank, cur.z); a1.subVectors(a0, hip);
      const lim = d.leg.len * 0.97, dy = hip.y - ank; if (dy > lim) continue;
      if (a1.length() > lim) { const h = Math.hypot(a1.x, a1.z) || 1, m = Math.sqrt(lim * lim - dy * dy); a0.x = hip.x + (a1.x / h) * m; a0.z = hip.z + (a1.z / h) * m; }
      stepTo(fig, s, a0, null, w * (1 - sm(d.leg.l1 * 0.2, d.leg.l1 * 0.3, gap)));
    }
  }
  if (tw < 0.01) return;
  B.update();
  for (const s of 'LR') {
    if (busy(fig, a, s)) continue;
    const d = R.side[s], th = B.part('thigh' + s); if (!th) continue;
    const u = fl ? 0.85 : Math.min(0.95, 0.55 + (s === 'L' ? S.r : S.r2) * 0.2 + R.wide * 0.3);
    a1.lerpVectors(th.a, th.b, u);
    const r = Math.hypot(th.u.y * th.rx, th.w.y * th.rz);
    a0.copy(a1); a0.y += r * 0.95; a0.x += d.k * r * 0.2;
    const sp = K.wp[d.arm.a], far = a0.distanceTo(sp) / (sh.A + sh.palm);
    const k = tw * (1 - sm(1.05, 1.4, far)); if (k < 0.01) continue;
    d0.subVectors(th.b, th.a).normalize(); d0.x -= d.k * 0.25;
    n0.set(d.k * 0.25, 1, 0.1);
    touch(fig, s, a0, n0, d0, pl.set(d.k * 0.6, -0.3, -1), k, 0.3);
  }
}

function lieSolve(fig, S, T, P, a, ctx, dt, fresh) {
  const base = fig.st.baseName, on = /^(lie|lie_front|down|swoon)$/.test(base) && !a.act && P[C.air] > 0.9 && !a.mount;
  const w = ease(T, 'lieW', on, dt, fresh, 8);
  if (!on) { T.lift = damp(T.lift, 0, 10, dt); if (Math.abs(T.lift) > 1e-3 && !fresh) shiftBody(fig, 0, T.lift, 0); else T.lift = 0; return; }
  const B = bodyOf(fig); if (!B) return; B.update();
  const R = fig.rig, K = fig.S, sh = shapeOf(fig);
  const y = base === 'down' ? 0 : base === 'swoon' ? (a.data?.seat ? seatY(fig, a) : 0) : seatY(fig, a, 0.5);
  // rest on the middle of the torso's underside; skirts and hair don't hold a body up
  const lows = []; for (const n of ['spine', 'chest', 'head']) { const p = B.part(n); if (p) lows.push(Math.min(p.a.y, p.b.y) - Math.hypot(p.u.y * p.rx, p.w.y * p.rz)); }
  if (!lows.length) return; lows.sort((m, n) => m - n);
  const lo = lows[Math.min(1, lows.length - 1)] * 0.5 + lows[0] * 0.5;
  const want = clamp(y - lo - sh.H * 0.012, -sh.H * 0.04, sh.H * 0.06);
  T.lift = fresh ? want : damp(T.lift, want, 8, dt);
  shiftBody(fig, 0, T.lift, 0);
  // limbs settle onto the surface
  for (const s of 'LR') {
    const d = R.side[s], f = K.wp[d.leg.c], fr = (B.radius['shin' + s] || sh.legR * 0.7);
    if (f.y < y + fr || (base === 'lie' && f.y < y + sh.L * 0.5)) { a0.copy(f); a0.y = y + fr * 1.3; stepTo(fig, s, a0, pl.set(d.k * 0.3, 1, 0), w); }
    const h = K.wp[d.hand];
    if (h.y < y + sh.armR) { a0.copy(h); a0.y = y + sh.armR; reachTo(fig, s, a0, pl.set(d.k, 0.5, 0), w); }
  }
  if (base === 'lie') {
    B.update(); const sp = B.part('spine') || B.part('chest'); if (!sp) return;
    for (const s of 'LR') { if (busy(fig, a, s)) continue; const d = R.side[s];
      a1.lerpVectors(sp.a, sp.b, 0.5); const r = Math.hypot(sp.u.y * sp.rx, sp.w.y * sp.rz);
      a0.set(a1.x + d.k * sh.hand * 0.35, a1.y + r + (s === 'R' ? sh.thick : 0), a1.z + (s === 'R' ? -1 : 1) * sh.hand * 0.2);
      touch(fig, s, a0, UP, d0.set(-d.k, 0, s === 'R' ? 0.4 : -0.4), pl.set(d.k, -0.6, 0), w, 0.25); }
  }
}

// ------------------------------------------------------------------ walls
// A surface finder around an actor: the visible set where there is one, colliders otherwise.
function finder(a, ctx, H) {
  const root = ctx.V?.root;
  if (root?.isObject3D && root.children.length) {
    const c = around(root, a.pos, H, H * 1.3);
    if (c.T.length) return (o, d, max) => cast(c, o, d, max);
  }
  const W = ctx.world || ctx.g?.world; if (!W?.raycast) return null;
  return (o, d, max) => { const h = W.raycast(o, d, max, 'walk'); return h?.col && !h.col.src?.clip && h.col.type !== 'cyl' ? { t: h.t, n: h.normal, p: h.pos } : null; };
}
// The wall in direction `ang` from the actor's facing, sampled across the width of the body.
function wallNear(fig, a, ray, ang, max, kind) {
  const yaw = (a.yaw || 0) + ang, d = [Math.sin(yaw), 0, Math.cos(yaw)], H = a.height || fig.height, sx = d[2], sz = -d[0];
  const at = (side, up) => ray([a.pos[0] + sx * side, a.pos[1] + up, a.pos[2] + sz * side], d, max);
  const mid = at(0, H * (kind === 'lean' ? 0.5 : 0.65)); if (!mid || Math.abs(mid.n[1]) > 0.5) return null;
  const hits = [mid, at(H * 0.12, H * 0.6), at(-H * 0.12, H * 0.6), at(0, H * 0.45), at(0, H * 0.85)].filter(h => h && Math.abs(h.n[1]) < 0.5);
  let top = H * 1.3, slide = 0;
  if (kind === 'lean') {
    const topAt = side => { const o = [mid.p[0] + d[0] * 0.08 + sx * side, a.pos[1] + H * 1.25, mid.p[2] + d[2] * 0.08 + sz * side], down = ray(o, [0, -1, 0], H * 1.25); return down ? o[1] - down.t - a.pos[1] : at(side, H * 1.1) ? H * 1.3 : H * 0.8; };
    // the top of a rail under both hands; step aside from a post
    const span = side => { const l = topAt(side + H * 0.13), r = topAt(side - H * 0.13), m = topAt(side); return Math.max(l, r, m); };
    top = span(0);
    for (const side of [0.2, -0.2, 0.35, -0.35]) { const t2 = span(side * H); if (t2 < top - H * 0.08 && t2 > H * 0.35 && at(side * H, H * 0.5)) { top = t2; slide = side * H; } }
  }
  // pushing contact is for broad, tall faces such as doors; cranks and capstans keep their own motion
  if (kind === 'push' && (hits.length < 5 || Math.max(...hits.map(h => h.t)) - Math.min(...hits.map(h => h.t)) > 0.15)) return null;
  const near = kind === 'lean' ? mid : hits.reduce((m, h) => (h.t < m.t ? h : m));
  // a flat face keeps its own normal; a broken one is taken square on
  const flat = hits.length >= 3 && hits.every(h => h.n[0] * mid.n[0] + h.n[2] * mid.n[2] > 0.95);
  const n = flat ? mid.n : [-d[0], 0, -d[2]];
  if (-(n[0] * d[0] + n[2] * d[2]) < 0.7) return null;
  return { t: near.t * -(n[0] * d[0] + n[2] * d[2]), n, p: near.p, top, ang, ray, slide };
}

function wallPose(fig, S, T, P, a, ctx, dt, fresh) {
  const base = fig.st.baseName, kind = a.mount ? null : base === 'sneak_wall' ? 'back' : base === 'lean' ? 'lean' : base === 'push' && fig.st.moveW < 0.3 ? 'push' : null;
  const moved = !T.wallAt || Math.hypot(T.wallAt[0] - a.pos[0], T.wallAt[2] - a.pos[2]) > 0.05 || Math.abs(T.wallAt[3] - (a.yaw || 0)) > 0.05;
  if (kind && (T.wallK !== kind || fresh || ((T.wallT -= dt) <= 0 && (moved || (!T.wallOn && T.wallN < 4))))) {
    T.wallN = T.wallK === kind && !moved ? T.wallN + 1 : 0; T.wallK = kind; T.wallT = 0.6; T.wallAt = [a.pos[0], a.pos[1], a.pos[2], a.yaw || 0];
    const H = a.height || fig.height, ray = finder(a, ctx, H); let hit = null;
    if (ray) {
      if (kind === 'back') hit = wallNear(fig, a, ray, Math.PI, H * 0.75, kind);
      else if (kind === 'push') hit = wallNear(fig, a, ray, 0, H * 0.7, kind);
      else for (const g of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) { const h = wallNear(fig, a, ray, g, H * 0.8, kind); if (h && (!hit || h.t < hit.t - 0.2)) hit = h; }
    }
    if (hit) T.wall = { ...hit, kind };
    T.wallOn = !!hit;
  } else if (!kind) { T.wallOn = false; T.wallK = null; }
  const w = ease(T, 'wallW', !!T.wallOn && !a.act, dt, fresh, 6); if (w < 0.01 || !T.wall) return;
  const R = fig.rig, sh = shapeOf(fig), k = fig.root.scale.x || 1, Wl = T.wall, t = Wl.t / k;
  if (Wl.kind === 'back') {
    const back = clamp(t - sh.back * 1.05, -0.1 * sh.H, sh.H * 0.5);
    P[C.gz] -= (back / R.L) * w; P[C.hz] *= 1 - w; P[C.sx] = lerp(P[C.sx], -0.03, w); P[C.cx] = lerp(P[C.cx], 0, w);
    P[C.fzL] += 0.12 * w; P[C.fzR] += 0.12 * w;
  } else if (Wl.kind === 'push') {
    const go = clamp(t - (sh.front + sh.A * 0.75), -0.1 * sh.H, sh.H * 0.3); P[C.gz] += (go / R.L) * w;
  } else {
    const g = Wl.ang, side = Math.abs(Math.sin(g)) > 0.7;
    if (side) { const sg = Math.sign(Math.sin(g)), go = clamp(t - (sh.shX + sh.armR * 2.2 + sh.H * 0.06), 0, sh.H * 0.4);
      P[C.gx] += ((sg * go) / R.L) * w; P[C.hrz] = lerp(P[C.hrz], -sg * 0.08, w); P[C.sz] = lerp(P[C.sz], -sg * 0.14, w); P[C.hx] = lerp(P[C.hx], -sg * 0.06, w); P[C.nz] = lerp(P[C.nz], sg * 0.12, w);
    } else if (Math.cos(g) < 0) { const go = clamp(t - sh.back - sh.H * 0.03, 0, sh.H * 0.4); P[C.gz] -= (go / R.L) * w; P[C.hrz] *= 1 - w; P[C.sz] *= 1 - w; P[C.hx] *= 1 - w; P[C.sx] -= 0.1 * w; P[C.fzL] += 0.25 * w; P[C.fzR] += 0.2 * w; }
    else if (Wl.top / k < sh.shY * 1.05 && Wl.top / k > sh.hipY * 0.8) { // forearms on a rail
      // square up to the rail
      const turn = Math.atan2(Math.sin(Math.atan2(-Wl.n[0], -Wl.n[2]) - (a.yaw || 0)), Math.cos(Math.atan2(-Wl.n[0], -Wl.n[2]) - (a.yaw || 0)));
      const go = clamp(t - (sh.front + sh.A * 0.4), 0, sh.H * 0.55), sl = Wl.slide / k;
      P[C.spin] += turn * w; P[C.gx] += ((Math.sin(turn) * go + sl) / R.L) * w; P[C.gz] += ((Math.cos(turn) * go) / R.L) * w;
      P[C.hrz] *= 1 - w; P[C.sz] *= 1 - w; P[C.hx] *= 1 - w; P[C.hrx] += 0.15 * w; P[C.sx] += 0.3 * w; P[C.nx] -= 0.3 * w; P[C.fzL] -= 0.1 * w; P[C.fzR] -= 0.15 * w; Wl.rail = true;
    }
  }
}

function wallSolve(fig, S, T, P, a) {
  const w = T.wallW, Wl = T.wall; if (!(w > 0.01) || !Wl) return;
  const R = fig.rig, K = fig.S, sh = shapeOf(fig), X = frameOf(fig), k = X.k;
  const n = dirL(X, a3.set(Wl.n[0], 0, Wl.n[2]), V()).normalize(), p = toL(X, a3.set(Wl.p[0], Wl.p[1], Wl.p[2]), V());
  const spot = Wl.spot ||= {};
  const onWall = (q, out, s) => {
    out.copy(q).addScaledVector(n, -a3.subVectors(q, p).dot(n));
    // each hand finds its own depth on an uneven wall
    if (spot[s] === undefined && w > 0.9) {
      toW(X, a3.copy(out).addScaledVector(n, 0.3 / k), a3); dirW(X, d0.copy(n).negate(), d0);
      const h = Wl.ray([a3.x, a3.y, a3.z], [d0.x, d0.y, d0.z], 0.7);
      spot[s] = h && Math.abs(h.n[1]) < 0.6 ? (h.t - 0.3) / k : 0;
    }
    return out.addScaledVector(n, -(spot[s] || 0));
  };
  for (const s of 'LR') {
    if (busy(fig, a, s)) continue; const d = R.side[s], sp = K.wp[d.arm.a];
    if (Wl.kind === 'back') { onWall(a1.set(sp.x + d.k * sh.A * 0.45, sp.y - sh.A * 0.7, sp.z), a0, s); touch(fig, s, a0, n, d0.set(d.k * 0.5, -1, 0), pl.set(d.k, 0, 0.3), w, 0.1); }
    else if (Wl.kind === 'push') { onWall(a1.set(sp.x * 0.9, sp.y - sh.A * 0.1, sp.z), a0, s); if (a0.distanceTo(sp) > sh.A * 1.3) continue; touch(fig, s, a0, n, d0.set(-d.k * 0.2, 1, 0), pl.set(d.k * 0.7, -1, 0), w, 0.1); }
    else if (Wl.rail) { a1.set(sp.x, p.y, sp.z); a0.copy(a1).addScaledVector(n, -a3.subVectors(a1, p).dot(n)); a0.y = Wl.top / k; a0.addScaledVector(n, -sh.hand * 0.3); touch(fig, s, a0, UP, d0.set(-d.k * 0.6, 0, 1), pl.set(d.k, -0.6, 0), w, 0.3); }
  }
}

// ------------------------------------------------------------------ captives
function captorPose(fig, S, T, P, a, ctx, dt, fresh) {
  const on = fig.st.baseName === 'tug' && ctx.g?.actors && !a.mount;
  if (on && (fresh || (T.capT = (T.capT ?? 0) - dt) <= 0)) {
    T.capT = 0.4; let best = null, bd = (a.height || fig.height) * 0.75;
    for (const o of ctx.g.actors.values()) { if (o === a || o.visible === false || !/^(struggle|bound|chained)$/.test(o.base || '')) continue;
      const d = Math.hypot(o.pos[0] - a.pos[0], o.pos[2] - a.pos[2]); if (d < bd && Math.abs(o.pos[1] - a.pos[1]) < 0.5 && figOf(ctx, o) && usable(figOf(ctx, o))) { bd = d; best = o; } }
    if (best && best !== T.cap) { T.cap = best; T.grip = null; T.pull = 0; T.reach = 0; } T.capOn = !!best;
  } else if (!on) { T.capOn = false; T.capT = 0; }
  const w = ease(T, 'capW', !!T.capOn && !a.act, dt, fresh, 6); if (w < 0.01 || !T.cap) return;
  const o = T.cap, R = fig.rig, k = fig.root.scale.x || 1, sh = shapeOf(fig), of = figOf(ctx, o); if (!of) return;
  const os = shapeOf(of), ok = of.root.scale.x || 1;
  let yaw = Math.atan2(o.pos[0] - a.pos[0], o.pos[2] - a.pos[2]) - (a.yaw || 0); yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const d = Math.hypot(o.pos[0] - a.pos[0], o.pos[2] - a.pos[2]), want = (sh.front + sh.A * 0.55) * k + os.half * ok;
  T.room = Math.max(0, (d - ((sh.front + sh.A * 0.35) * k + os.half * ok)) / k - clamp(d - want, -0.3 * k, 0.6 * k) / k);
  const go = (clamp(d - want, -0.3 * k, 0.6 * k) / k + Math.min(T.pull || 0, T.room)) / R.L;
  P[C.spin] += yaw * w; P[C.gx] += Math.sin(yaw) * go * w; P[C.gz] += Math.cos(yaw) * go * w;
  const tug = Math.sin(fig.t * 5.2);
  P[C.hz] = lerp(P[C.hz], -0.04 - tug * 0.03, w); P[C.hy] = lerp(P[C.hy], -0.12, w); P[C.hrx] = lerp(P[C.hrx], 0.1, w); P[C.hry] *= 1 - w; P[C.sx] = lerp(P[C.sx], 0.25 + (T.reach || 0) * 0.3 - tug * 0.05, w); P[C.sy] *= 1 - w; P[C.nx] = lerp(P[C.nx], 0, w); P[C.ny] *= 1 - w;
  S.noPlant = true;
}
function captorSolve(fig, S, T, P, a, ctx, dt, fresh) {
  const w = T.capW; if (!(w > 0.01) || !T.cap) return;
  const of = figOf(ctx, T.cap); if (!of || !usable(of)) return;
  const v = viewOf(fig, of); if (!v) return;
  const R = fig.rig, K = fig.S, sh = shapeOf(fig);
  // choose a hold once: both upper arms from behind, or one arm from the side
  if (!T.grip) {
    const l = v.centre('upperArmL', V()), r = v.centre('upperArmR', V()); if (!l || !r) return;
    const c = V().addVectors(K.wp[R.side.L.arm.a], K.wp[R.side.R.arm.a]).multiplyScalar(0.5);
    const near = l.distanceTo(c) < r.distanceTo(c) ? 'L' : 'R';
    const up = ['upperArm' + near, 0.7], lo = ['foreArm' + near, 0.25];
    T.grip = Math.abs(l.z - r.z) < sh.A * 0.45 ? { L: ['upperArm' + (l.x > r.x ? 'L' : 'R'), 0.7], R: ['upperArm' + (l.x > r.x ? 'R' : 'L'), 0.7] } : { L: up, R: lo };
  }
  let far = -9;
  for (const s of 'LR') {
    if (busy(fig, a, s)) continue; const d = R.side[s], [part, u] = T.grip[s];
    if (!v.centre(part, a1, u)) continue;
    const sp = K.wp[d.arm.a];
    v.surface(a2.copy(sp), a1, a0, n0, p => p.name === part);
    const over = a0.distanceTo(sp) - (sh.A + sh.palm * 0.5) * 0.9; far = Math.max(far, over);
    if (a0.distanceTo(sp) > sh.A * 1.3) a0.sub(sp).setLength(sh.A * 1.2).add(sp);
    touch(fig, s, a0, n0, d0.set(-d.k * 0.6, 0.2, 1), pl.set(d.k * 0.7, -1, -0.3), w, 0.7);
  }
  // step in when the captive pulls away
  if (far > -9) { const want = clamp((T.pull || 0) + (far > 0 ? far : Math.min(0, far + sh.A * 0.3)), -sh.A * 0.3, sh.A * 0.8); T.pull = fresh || w < 0.05 ? want : damp(T.pull || 0, want, 5, dt);
    const lean = clamp((T.reach || 0) + far / sh.A); T.reach = fresh ? lean : damp(T.reach || 0, lean, 4, dt); }
}

// ------------------------------------------------------------------ two-handed loads
const box = new THREE.Box3(), inv = new THREE.Matrix4(), mm = new THREE.Matrix4(), bb = new THREE.Box3();
// Half extents of a held load in its own frame (+Z up, -Y front). Only loads that world/carry.js centres between the hands qualify.
function measure(obj) {
  const host = obj.children.length === 1 && obj.children[0].isGroup ? obj.children[0] : null;
  if (!host || Math.abs(host.scale.x - 1) > 1e-3) return null;
  host.updateWorldMatrix(true, true); inv.copy(host.matrixWorld).invert(); box.makeEmpty();
  host.traverse(m => { if (m.isMesh && m.geometry) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bb.copy(m.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, m.matrixWorld)); box.union(bb); } });
  if (box.isEmpty()) return null;
  const sc = host.getWorldScale(a3).x;
  return { w: ((box.max.x - box.min.x) / 2) * sc, d: ((box.max.y - box.min.y) / 2) * sc, h: ((box.max.z - box.min.z) / 2) * sc, lo: box.min.z * sc, cz: (-(box.max.y + box.min.y) / 2) * sc };
}

const gq = new THREE.Quaternion(), gw = V(), gt0 = V();
// Put a hand's grip point on `p`.
function gripAt(fig, s, p, dir, palm, pole, w, cu) {
  const K = fig.S, d = fig.rig.side[s], sock = fig.sockets['hand' + s]; if (!sock) return;
  gt0.copy(p); gw.copy(gt0).addScaledVector(dir, -sock.position.length());
  reachTo(fig, s, gw, pole, w, 0.005); orient(fig, s, dir, palm, w); curl(fig, s, cu, w);
  gq.copy(K.wq[d.hand]); gw.copy(sock.position).applyQuaternion(gq); gw.subVectors(gt0, gw);
  reachTo(fig, s, gw, pole, w, 0.005); K.setW(d.hand, gq);
}

function gripSolve(fig, S, T, P, a, ctx, dt, fresh) {
  let g = null, s0 = null;
  for (const s of ['R', 'L']) { const q = fig.grips?.[s]; if (q?.on && q.G?.two && q.G.off === undefined && q.two) { g = q; s0 = s; } }
  const obj = g && ctx.held?.['hand' + s0]?.obj;
  if (g && obj !== T.obj) { T.obj = obj; T.box = null; T.tries = 0; T.gid = g.id; }
  if (obj && !T.box && T.tries++ % 15 === 0 && T.tries < 300) T.box = measure(obj);
  const on = !!(g && T.box && g.free && !g.G.over && !a.act && !fig.ikS.L.w && !fig.ikS.R.w);
  const w = ease(T, 'gripW', on, dt, fresh, 10); if (w < 0.01 || !T.box) return;
  const R = fig.rig, K = fig.S, sh = shapeOf(fig), k = fig.root.scale.x || 1, b = T.box;
  const hw = b.w / k, hd = b.d / k, hh = b.h / k;
  const flat = hh < hw * 0.5 || /tray|cake|pie/.test(T.gid) || hw > sh.A * 0.9;
  if (hw < sh.hand * 0.3 || hd > sh.A * 0.8) return;
  const L = K.wp[R.side.L.arm.a], Rt = K.wp[R.side.R.arm.a];
  a1.addVectors(K.wp[R.side.L.hand], K.wp[R.side.R.hand]).multiplyScalar(0.5);
  const cx = (L.x + Rt.x) / 2, sy = (L.y + Rt.y) / 2, sz = (L.z + Rt.z) / 2, sx = Math.abs(L.x - Rt.x) / 2;
  const x = flat ? Math.min(hw * 0.75, Math.max(sx * 0.8, sh.A * 0.4)) : hw + sh.thick * 0.4;
  let y = clamp(a1.y, sy - sh.A * 0.7, sy - sh.A * 0.35);
  // clear of the belly over the height of the load
  const B = bodyOf(fig); let front = sh.front;
  if (B) { B.update(); front = 0; for (const p of sh.torso) { const r = Math.abs(p.w.z) * p.rz + Math.abs(p.u.z) * p.rx; if (Math.max(p.a.y, p.b.y) + p.cap > y + b.lo / k - hh * 0.3) front = Math.max(front, Math.max(p.a.z, p.b.z) + r); } if (!front) front = sh.front; }
  const near = front + hd - b.cz / k + sh.A * 0.03;
  let z = Math.max(near, Math.min(a1.z, sz + sh.A * 0.65));
  // within reach of both arms
  const len = (fig.sockets.handR?.position.length() || sh.palm) * 0.8, dx = Math.abs(x - sx), room = Math.sqrt(Math.max((sh.A * 0.3) ** 2, (sh.A * 0.95 + len) ** 2 - dx * dx));
  const dy = y - sy, dz = z - sz, l = Math.hypot(dy, dz);
  if (l > room) { z = Math.min(z, Math.max(near - hd * 0.25, sz + (dz / l) * room)); const q = z - sz; y = sy - Math.sqrt(Math.max((sh.A * 0.15) ** 2, room * room - q * q)); }
  for (const s of 'LR') {
    const d = R.side[s];
    a0.set(cx + d.k * x, y, z);
    if (flat) { d0.set(-d.k * 0.5, 0.1, 1).normalize(); n0.set(-d.k * 0.3, 1, 0); } else { d0.set(-d.k * 0.1, 0.15, 1).normalize(); n0.set(-d.k, 0, 0); }
    gripAt(fig, s, a0, d0, n0, pl.set(d.k * 0.8, -1, -0.4), w, flat ? 0.3 : 0.45);
  }
}

// Both hands on one handle: bring the handle within reach of the second hand and close that hand on it.
const hq = new THREE.Quaternion(), iq = new THREE.Quaternion(), sq = new THREE.Quaternion(), gp = V(), gt = V(), go = V();
function handlePost(fig, a) {
  if (!fig.grips) return;
  for (const s of ['R', 'L']) {
    const g = fig.grips[s]; if (!g?.on || !(g.ow > 0.01) || g.off === undefined || g.broom) continue;
    const o = s === 'L' ? 'R' : 'L', R = fig.rig, K = fig.S, d = R.side[s], e = R.side[o], sock = fig.sockets['hand' + s], os = fig.sockets['hand' + o];
    if (!sock || !os || !e.arm.ok || fig.ikS[o].w > 0.1) continue;
    const sh = shapeOf(fig), w = g.ow, along = g.off * (fig.info.heldK || 1) * (g.G.flip ? -1 : 1);
    K.fk(d.hand); hq.copy(K.wq[d.hand]); iq.multiplyQuaternions(hq, sock.quaternion);
    gp.copy(sock.position).applyQuaternion(hq).add(K.wp[d.hand]);
    gt.set(0, 0, along).applyQuaternion(iq).add(gp);
    const offLen = os.position.length(), sp = K.wp[e.arm.a], lim = e.arm.len * 0.96 + offLen * 0.6;
    const far = gt.distanceTo(sp) - lim;
    if (far > 0 && fig.ikS[s].w < 0.1) {
      // draw the handle in, keeping its direction
      const pull = Math.min(far, sh.A * 0.6) * w;
      go.subVectors(sp, gt).normalize().multiplyScalar(pull);
      a0.copy(K.wp[d.hand]).add(go); reachTo(fig, s, a0, null, 1); K.setW(d.hand, hq);
      gp.copy(sock.position).applyQuaternion(hq).add(K.wp[d.hand]); gt.set(0, 0, along).applyQuaternion(iq).add(gp);
    }
    // fingers wrap across the handle
    const ax = a1.set(0, 0, 1).applyQuaternion(iq);
    d0.subVectors(gt, sp).normalize(); d0.addScaledVector(ax, -d0.dot(ax)); if (d0.lengthSq() < 1e-4) d0.set(0, 0, 1); d0.normalize();
    n0.crossVectors(ax, d0).multiplyScalar(e.k).normalize();
    if (n0.x * e.k > 0.3) n0.negate();
    a2.copy(gt).addScaledVector(d0, -offLen);
    reachTo(fig, o, a2, pl.set(e.k * 0.7, -1, -0.2), w, 0.005);
    orient(fig, o, d0, n0, w);
    // settle the grip point itself on the handle
    go.copy(os.position).applyQuaternion(K.wq[e.hand]); sq.copy(K.wq[e.hand]);
    a2.copy(gt).sub(go); reachTo(fig, o, a2, null, w, 0.005); K.setW(e.hand, sq);
  }
}

// ------------------------------------------------------------------ hooks
export function touchPose(fig, P, a, ctx, dt, fresh) {
  if (!MT.on.contact || !usable(fig) || fig.curLod > 1 || a.data?.contact === false) return;
  const S = castOf(fig), T = st(S);
  if (ctx.g) { carrierPose(fig, S, T, P, a, ctx, dt, fresh); loadPose(fig, S, T, P, a, ctx, dt, fresh); captorPose(fig, S, T, P, a, ctx, dt, fresh); }
  wallPose(fig, S, T, P, a, ctx, dt, fresh);
}
export function touchSolve(fig, P, a, ctx, dt, fresh) {
  const S = fig.mo, T = S?.tc; if (!T || !MT.on.contact || fig.curLod > 1 || a.data?.contact === false) return;
  if (T.held) carrierSolve(fig, S, T, P, a);
  if (T.riding) loadSolve(fig, S, T, P, a);
  if (a.mount || T.rideW > 0.01) rideSolve(fig, S, T, P, a, ctx, dt, fresh);
  sitSolve(fig, S, T, P, a, ctx, dt, fresh);
  lieSolve(fig, S, T, P, a, ctx, dt, fresh);
  wallSolve(fig, S, T, P, a);
  captorSolve(fig, S, T, P, a, ctx, dt, fresh);
  if (fig.grips && (a.held?.handR || a.held?.handL || T.gripW > 0.01)) gripSolve(fig, S, T, P, a, ctx, dt, fresh);
}
export function touchPost(fig, P, a) { const T = fig.mo?.tc; if (!T || !MT.on.contact || fig.curLod > 1 || a.data?.contact === false) return; if (T.held) carrierPost(fig, T); if (a.held?.handR || a.held?.handL) handlePost(fig, a); }
