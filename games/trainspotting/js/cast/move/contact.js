// Where bodies meet the world and each other: p.touch, p.pair, p.react and seatY.
import * as THREE from '../../gfx/three.js';
import { M as U } from './tuning.js';
import { fk, at, bend, leg, palmTo, palmAt, shrug, armLen, frame, toBody, dirToBody, dirToWorld, worldAt, scaleOf } from './ik.js';
import { spot, near } from './body.js';
import { nearby, under } from './ground.js';
import { PAIRS, plan } from './pairs.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm = v => { v = sat(v); return v * v * (3 - 2 * v); };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const SIDES = ['L', 'R'];
const sgn = s => (s === 'L' ? 1 : -1);

export const hold = () => ({ p: V(), n: V(), f: V(), pole: V(), curl: 0.4, w: 0, on: false, hasF: false, hasPole: false, gap: 0 });

export function stateOf(f) {
  return (f.touching ||= { L: hold(), R: hold(), seat: 0, seatTo: 0, probe: null, pair: null, pairW: 0, plan: null, fresh: true, lean: [0, 0, 0], dip: 0, step: V(), box: propBox, onProp });
}

// Poses an act has built by hand are left alone.
export const handmade = f => !!(f.def?.full || f.person?.form || f.person?.rest || f.person?.shape);
const armsTaken = f => !!(f.person?.form || f.person?.arms || f.person?.shape);

export const posture = f => {
  const c = f.under || f.cur;
  if (f.loco || !c) return 'stand';
  if (c.floor) return 'lie';
  if (c.seat) return 'sit';
  if (c.low || /kneel|crouch/.test(c.name)) return 'low';
  return 'stand';
};

export const figureOf = (f, who) => (who && f.stage?.figs?.[who.id]?.f) || null;

// ------------------------------------------------------------------ before the clip is chosen
// Returns a clip name that a pairing asks this figure to play instead, or null.
export function prepare(f, dt) {
  const S = stateOf(f), who = f.person, P = who.paired;
  const other = P && PAIRS[P.kind] ? figureOf(f, P.with) : null;
  const live = !!other && (!P.with.animal || (P.kind === 'drag' && !P.lead)) && !P.with.hidden && Math.hypot(P.with.x - who.x, P.with.z - who.z) < (PAIRS[P.kind].far || U.pairFarM);
  if (live) {
    if (S.pair !== P) { if (S.pair && S.pair.kind !== P.kind) S.pairW = Math.min(S.pairW, 0.3); S.pair = P; S.other = other; S.plan = null; if (S.fresh || (P.t > 0.5 && S.pairW === 0)) S.pairW = 1; }
    S.pairW = Math.min(1, S.pairW + dt / (P.sec || U.pairSec));
  } else if (S.pair) {
    S.pairW = Math.max(0, S.pairW - dt / U.pairSec);
    if (S.pairW <= 0 || (!S.other?.root.parent && f.root.parent)) { S.pair = null; S.other = null; S.plan = null; S.pairW = 0; }
  }
  if (!S.pair) return null;
  S.plan = plan(f, S);
  return live ? S.plan.clip || null : null;
}

// ------------------------------------------------------------------ trunk
const fl = V(), fr = V(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();

// Moves the hips and keeps the feet where they were.
export function shiftHips(f, dx, dy, dz, keepFeet = 1) {
  if (!dx && !dy && !dz) return;
  if (keepFeet) { at(f, 'footL', fl); at(f, 'footR', fr); }
  const h = f.bones[0].position; h.x += dx; h.y += dy; h.z += dz;
  if (keepFeet) { leg(f, 'L', fl, keepFeet); leg(f, 'R', fr, keepFeet); }
}
// Shares a bend along the spine.
export function lean(f, pitch, yaw = 0, roll = 0) {
  if (!pitch && !yaw && !roll) return;
  bend(f, 'spine', pitch * 0.4, yaw * 0.3, roll * 0.4); bend(f, 'chest', pitch * 0.35, yaw * 0.4, roll * 0.35); bend(f, 'upperChest', pitch * 0.25, yaw * 0.3, roll * 0.25);
}

function seat(f, S, dt) {
  const who = f.person, pos = posture(f), c = f.under || f.cur;
  let want = 0;
  const k = scaleOf(f), hip = f.bones[0].position;
  if (!handmade(f) && !f.loco && (pos === 'sit' || pos === 'lie' || pos === 'low')) {
    const nominal = pos === 'sit' ? hip.y * k - U.seatUnderM * k : 0;
    if (who.seatY != null && Number.isFinite(who.seatY)) want = who.seatY - nominal;
    else if (U.autoSeat && f.stage?.sight && !f.extra && !who.tilt && !who.roll && !/bonnet|swim|climb|fall|getup|dive|tackle|roll|drive|crawl/.test(c.name) && (pos === 'sit' || pos === 'lie')) {
      const r = f.root.position, key = `${r.x.toFixed(2)},${r.y.toFixed(2)},${r.z.toFixed(2)},${pos}`;
      if (S.probe?.key !== key) {
        const w = worldAt(f, 'hips', t1), range = pos === 'sit' ? U.seatAutoM : U.lieAutoM, base = r.y + (pos === 'sit' ? 0.46 * k : 0);
        const tris = nearby(f.stage, w.x, base, w.z, 1);
        let y = under(tris, w.x, w.z, base, base - range, base + range);
        if (y !== null && pos === 'lie') { // a bed must run under the shoulders too
          const h = worldAt(f, 'upperChest', t2), y2 = under(tris, h.x, h.z, y, y - 0.12, y + 0.12);
          if (y2 === null) y = null;
        }
        S.probe = { key, y: y === null ? null : y - r.y, tris };
      }
      if (S.probe.y !== null) { want = S.probe.y - nominal; if (Math.abs(want) < U.seatDeadM) want = 0; want = clamp(want, -0.3, 0.3); }
    }
  }
  S.seatTo = want;
  S.seat = S.fresh ? want : damp(S.seat, want, 12, dt);
  if (Math.abs(S.seat) < 1e-4) { S.seat = 0; return; }
  const dy = S.seat / k;
  if (pos === 'sit') {
    at(f, 'footL', fl); at(f, 'footR', fr);
    hip.y += dy;
    // feet stay on the floor when the seat is low, and hang when it is high
    const up = Math.max(0, dy - 0.03);
    fl.y += up; fr.y += up; fl.z -= up * 0.4; fr.z -= up * 0.4;
    if (dy < 0) { fl.z += -dy * 0.5; fr.z += -dy * 0.5; }
    leg(f, 'L', fl); leg(f, 'R', fr);
  } else hip.y += dy;
}

// After the clip is on the bones and before the head turns.
export function trunk(f, dt) {
  const S = stateOf(f), who = f.person;
  if (S.jumped !== who.jumped) { S.jumped = who.jumped; S.fresh = true; }
  // a paired body steps into place as a whole
  const pw = S.plan && S.pairW > 0 && !handmade(f) ? sm(S.pairW) * (S.pair.k ?? 1) : 0;
  if (pw > 0 || S.moved) {
    S.moved = pw > 0;
    const P = S.plan, r = f.root, k = 1 / (r.scale.x || 1);
    if (S.moved) { rotY(f.body.position.set(P.shift.x * pw * k, 0, P.shift.z * pw * k), -r.rotation.y); f.body.rotation.y = P.yaw * pw; }
    else { f.body.position.set(0, 0, 0); f.body.rotation.y = 0; }
  }
  frame(f);
  seat(f, S, dt);
  const made = handmade(f);

  // reactions
  const R = f.perf?.R;
  if (R && !made && posture(f) !== 'lie') {
    const m = f.stage?.opts?.motion ?? 1, k = 0.5 + 0.5 * m;
    if (R.lean) lean(f, R.lean * k);
    if (R.lift) shrug(f, R.lift * k);
  }

  if (S.plan && S.pairW > 0) {
    const w = sm(S.pairW) * (S.pair.k ?? 1), P = S.plan;
    P.body?.(f, S.other, w, P);
  }

  // lean toward whatever is being reached for
  let lp = 0, ly = 0, lr = 0, dip = 0; t4.set(0, 0, 0);
  if (!made && posture(f) !== 'lie') {
    let n = 0;
    for (const s of SIDES) {
      const g = who.grips?.[s]; if (!g) continue;
      const H = S[s]; if (!target(f, s, g, H)) continue;
      const sh = at(f, 'upperArm' + s, t1), d = t2.subVectors(H.p, sh), L = d.length(), over = L - armLen(f, s) * 0.92;
      n++;
      if (over <= 0) continue;
      const k = (g.k ?? 1), flat = Math.hypot(d.x, d.z) || 1e-3, a = Math.min(U.reachLeanRad, over * 2.2) * k;
      lp += a * d.z / flat; lr -= a * d.x / flat * 0.6;
      ly += clamp(Math.atan2(d.x, d.z), -1, 1) * 0.3 * k - sgn(s) * Math.min(0.25, over) * k;
      if (posture(f) === 'stand' && !f.loco) {
        // the trunk gives the first stretch; beyond that the knees bend and the weight shifts
        const rest = Math.max(0, over - 0.12);
        if (d.y < -0.3) dip = Math.max(dip, Math.min(U.reachDipM, rest * 1.1) * k);
        const st = Math.min(U.reachStepM, rest * 0.8) * k; t4.x += d.x / flat * st; t4.z += d.z / flat * st;
      }
    }
    if (n > 1) { lp /= 1.5; lr /= 1.5; ly /= 2; t4.multiplyScalar(0.5); }
  }
  const e = S.fresh ? 1 : 1 - Math.exp(-8 * dt);
  S.lean[0] += (clamp(lp, -0.2, U.reachLeanRad) - S.lean[0]) * e; S.lean[1] += (clamp(ly, -U.reachTwistRad, U.reachTwistRad) - S.lean[1]) * e; S.lean[2] += (clamp(lr, -0.3, 0.3) - S.lean[2]) * e;
  S.dip += (dip - S.dip) * e; S.step.lerp(t4, e);
  if (Math.abs(S.lean[0]) + Math.abs(S.lean[1]) + Math.abs(S.lean[2]) > 1e-3) lean(f, S.lean[0], S.lean[1], S.lean[2]);
  if (S.dip > 1e-3 || S.step.lengthSq() > 1e-6) shiftHips(f, S.step.x, -S.dip - S.step.length() * 0.2, S.step.z);
}

// ------------------------------------------------------------------ targets
const hit = { point: V(), normal: V(), d: 0 }, wp = V(), wn = V(), box = new THREE.Box3(V(-0.05, 0, -0.05), V(0.05, 0.1, 0.05)), size = V(), mid = V();
const CURL = { shoulder: 0.45, back: 0.25, chest: 0.2, head: 0.4, face: 0.25, cheek: 0.3, neck: 0.5, arm: 0.95, hand: 0.8, waist: 0.3, knee: 0.5 };

export function propBox(f, P) {
  const id = P?.id || P, o = f.stage?.props?.[id], D = f.stage?.d?.props?.[id] || (typeof P === 'object' ? P : null);
  if (!D) return null;
  if (o?.m) {
    let b = o.m.userData.touchBox;
    if (!b) {
      b = new THREE.Box3();
      o.m.traverse(c => { if (c.geometry) { c.geometry.computeBoundingBox(); b.union(c.geometry.boundingBox); } });
      if (b.isEmpty()) b.set(V(-0.05, 0, -0.05), V(0.05, 0.1, 0.05));
      o.m.userData.touchBox = b;
    }
    return { D, b, s: D.s || 1 };
  }
  return { D, b: box, s: D.s || 1 };
}
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a), x = v.x; v.x = x * c + v.z * s; v.z = v.z * c - x * s; return v; };

// The nearest point on a prop's box to a world point, with the outward normal of that face.
export function onProp(pb, from, outP, outN, lift) {
  const { D, b, s } = pb;
  const l = t3.set(from.x - D.x, from.y - D.y, from.z - D.z); rotY(l, -(D.ry || 0)).divideScalar(s);
  b.getCenter(mid); b.getSize(size);
  const c = V(clamp(l.x, b.min.x, b.max.x), lift ?? clamp(l.y, b.min.y + size.y * 0.25, b.max.y - size.y * 0.2), clamp(l.z, b.min.z, b.max.z));
  const dx = (l.x - mid.x) / (size.x || 1), dz = (l.z - mid.z) / (size.z || 1);
  if (Math.abs(dx) > Math.abs(dz)) { c.x = dx > 0 ? b.max.x : b.min.x; outN.set(Math.sign(dx) || 1, 0, 0); c.z = clamp(c.z, b.min.z + size.z * 0.15, b.max.z - size.z * 0.15); }
  else { c.z = dz > 0 ? b.max.z : b.min.z; outN.set(0, 0, Math.sign(dz) || 1); c.x = clamp(c.x, b.min.x + size.x * 0.15, b.max.x - size.x * 0.15); }
  rotY(c.multiplyScalar(s), D.ry || 0); rotY(outN, D.ry || 0);
  outP.set(D.x + c.x, D.y + c.y, D.z + c.z);
  return outP;
}

// Fills H (in the body's frame) from a grip. Returns false when there is nothing to touch.
function target(f, s, g, H) {
  const sh = worldAt(f, 'upperArm' + s, V());
  let curl = 0.35; H.hasF = false; H.hasPole = false; H.both = false;
  const G = f.person.grips, twin = G.L && G.R && G.L !== G.R && same(G.L, G.R);
  if (g.on) {
    const o = figureOf(f, g.on);
    if (!o) return false;
    if (g.on.animal) { wp.set(g.on.x, g.on.y + (o.hipY || 0.4) * 1.2, g.on.z); wn.set(0, 1, 0); }
    else {
      let part = g.part;
      if (part && !/[LR]$/.test(part) && /^(shoulder|arm|hand|knee|cheek)$/.test(part)) part = nearer(o, part, sh);
      if (twin && part && /^(shoulder|arm|hand|knee|cheek)[LR]$/.test(part)) part = nearer(o, part.slice(0, -1), sh);
      if (part) spot(o, part, hit);
      else near(o, sh, ['torso', 'head', 'upperArmL', 'upperArmR'], hit);
      wp.copy(hit.point); wn.copy(hit.normal);
      if (twin && (!part || !/[LR]$/.test(part))) { // two hands side by side
        const side = dirToWorld(f, t1.set(sgn(s), 0, 0), t2); side.addScaledVector(wn, -side.dot(wn)).normalize();
        near(o, wp.addScaledVector(side, 0.11), part && /head|face/.test(part) ? 'head' : 'torso', hit); wp.copy(hit.point); wn.copy(hit.normal);
      }
      // a hand on a limb closes round the side facing the one who holds it
      if (part && /^(arm|hand)/.test(part)) {
        const seg = part.startsWith('arm') ? 'upperArm' + part.slice(-1) : 'hand' + part.slice(-1);
        if (part.startsWith('arm')) { const c = worldAt(o, seg, t2).lerp(worldAt(o, 'foreArm' + part.slice(-1), t3), 0.55); near(o, c.lerp(sh, 0.3), seg, hit); }
        else near(o, t1.copy(wp).lerp(sh, 0.5), seg, hit);
        wp.copy(hit.point); wn.copy(hit.normal);
      }
      curl = CURL[(part || 'chest').replace(/[LR]$/, '')] ?? 0.35;
      if (g.off) { rotY(t1.set(g.off[0], g.off[1], g.off[2]), o.root.rotation.y); wp.add(t1); }
    }
  } else if (g.prop) {
    const pb = propBox(f, g.prop); if (!pb) return false;
    const { D, b, s: k } = pb; b.getSize(size).multiplyScalar(k);
    if (g.off) { rotY(wp.set(g.off[0], g.off[1], g.off[2]), D.ry || 0); wp.x += D.x; wp.y += D.y; wp.z += D.z; wn.subVectors(sh, wp).setY(0).normalize(); }
    else if (size.y < 0.06 || Math.max(size.x, size.z) < 0.05) { b.getCenter(mid); rotY(wp.set(mid.x * k, b.max.y * k, mid.z * k), D.ry || 0); wp.x += D.x; wp.y += D.y; wp.z += D.z; wn.set(0, 1, 0); curl = 0.3; }
    else {
      const from = twin ? sh.clone().addScaledVector(dirToWorld(f, t1.set(sgn(s), 0, 0), t2), 0.3) : sh;
      onProp(pb, from, wp, wn, size.y < 0.3 ? (b.min.y + b.max.y) / 2 : undefined);
      curl = size.x < 0.12 ? 0.9 : 0.4;
    }
  } else if (g.at) {
    wp.set(g.at.x, g.at.y, g.at.z);
    // below the shoulder a hand rests from above; higher up it presses away
    if (wp.y < sh.y - 0.25) wn.set(0, 1, 0); else wn.subVectors(sh, wp).setY(0).normalize();
    if (twin) wp.addScaledVector(dirToWorld(f, t1.set(sgn(s), 0, 0), t2), 0.15);
  } else return false;
  if (wp.distanceTo(sh) > U.touchFarM) return false;
  toBody(f, wp, H.p);
  if (g.palm) { const p = g.palm; dirToBody(f, t1.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]), H.n); }
  else dirToBody(f, wn, H.n).negate();
  H.curl = g.curl ?? curl;
  return true;
}
const same = (a, b) => (a.on && a.on === b.on && a.part === b.part) || (a.prop && a.prop === b.prop) || (a.at && b.at && a.at.x === b.at.x && a.at.y === b.at.y && a.at.z === b.at.z);
function nearer(o, part, from) {
  const l = spot(o, part + 'L', hit).point.distanceToSquared(from), r = spot(o, part + 'R', hit).point.distanceToSquared(from);
  return part + (l < r ? 'L' : 'R');
}

// ------------------------------------------------------------------ hands
const sh = V(), fing = V(), pole = V(), cur = V(), curN = V(), aimP = V(), aimN = V();

// Lays one hand as H asks, blended by w.
export function place(f, s, H, w) {
  at(f, 'upperArm' + s, sh);
  const g = sgn(s);
  if (H.hasF) fing.copy(H.f);
  else {
    // fingers carry on from the forearm, tipped a little upward on upright surfaces
    fing.subVectors(H.p, sh).normalize();
    if (Math.abs(H.n.y) < 0.6) fing.y += 0.45; else fing.x -= g * 0.25;
  }
  if (H.hasPole) pole.copy(H.pole); else pole.set(g * 0.7, -1, -0.35);
  if (w >= 0.999) { palmTo(f, s, H.p, H.n, fing, pole, 1, H.curl); return; }
  // travel along a slight arc from where the clip has the hand
  palmAt(f, s, cur, curN);
  aimP.lerpVectors(cur, H.p, w); aimP.y += Math.sin(Math.PI * w) * 0.04;
  aimN.lerpVectors(curN, H.n, w); if (aimN.lengthSq() < 1e-4) aimN.copy(H.n);
  fk(f, 'hand' + s, t1, q2);
  t2.set(g, 0, 0).applyQuaternion(q2).lerp(fing.normalize(), w);
  palmTo(f, s, aimP, aimN, t2, pole, Math.min(1, w * 3), H.curl);
}

const REACT_ARMS = {
  shrug: g => ({ p: [g * 0.36, -0.2, 0.26], n: [0, 1, 0.1], f: [g * 0.5, 0.1, 1], curl: 0.25 }),
  guard: g => ({ p: [g * 0.2, 0.02, 0.32], n: [0, 0.1, 1], f: [g * 0.1, 1, 0.1], curl: 0.2 }),
};
const tmpH = hold();

export function limbs(f, dt) {
  const S = stateOf(f), who = f.person, used = { L: false, R: false };
  const busy = s => (s === 'R' && f.grip) || f.grip?.kind === 'both' || f.grip?.kind === 'rifle';

  for (const s of SIDES) {
    const g = who.grips?.[s], H = S[s];
    const on = !!g && target(f, s, g, H);
    if (on) { H.k = g.k ?? 1; H.sec = g.sec ?? U.touchSec; }
    const rate = dt / Math.max(0.01, H.sec ?? U.touchSec);
    H.w = S.fresh ? (on ? 1 : 0) : clamp(H.w + (on ? rate : -rate), 0, 1);
    if (H.w > 0) { place(f, s, H, sm(H.w) * (H.k ?? 1)); used[s] = true; H.gap = palmAt(f, s, t1).distanceTo(H.p) * scaleOf(f); }
  }

  if (S.plan?.hands && S.pairW > 0) {
    const w = sm(S.pairW) * (S.pair.k ?? 1);
    for (const s of SIDES) {
      if (used[s]) continue;
      const H = (S['p' + s] ||= hold()); H.hasF = H.hasPole = false; H.curl = 0.4; H.w = 0;
      if (S.plan.hands(f, S.other, s, H, S.plan) === false) continue;
      H.w = w * (H.k2 ?? 1); H.k2 = 1;
      place(f, s, H, H.w); used[s] = true; H.gap = palmAt(f, s, t1).distanceTo(H.p) * scaleOf(f);
    }
  } else { if (S.pL) S.pL.w = 0; if (S.pR) S.pR.w = 0; }

  const R = f.perf?.R;
  if (R?.arms && R.armK > 0.01 && !handmade(f) && !armsTaken(f) && !f.overOn && posture(f) !== 'lie') {
    fk(f, 'upperChest', t4, q1);
    for (const s of SIDES) {
      if (used[s] || busy(s)) continue;
      const A = REACT_ARMS[R.arms](sgn(s)), k = f.hip / 0.92;
      tmpH.p.set(A.p[0] * k, A.p[1] * k, A.p[2] * k).add(t4); tmpH.n.set(...A.n).normalize(); tmpH.f.set(...A.f); tmpH.hasF = true; tmpH.curl = A.curl;
      place(f, s, tmpH, R.armK);
    }
  }
  S.fresh = false;
}
