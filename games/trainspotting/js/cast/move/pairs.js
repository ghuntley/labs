// Two bodies together: p.pair(kind, other, { k, side }). The one who calls leads.
// Each kind says how far apart the pair stand and which way they face; bodies are drawn up to `pairShiftM`
// toward that from wherever the scene put them. Both figures work the arrangement out from the same facts.
import * as THREE from '../../gfx/three.js';
import { M as U } from './tuning.js';
import { B, at, bend, leg, shrug, frame, toBody, dirToBody, dirToWorld, worldAt, scaleOf } from './ik.js';
import { spot, around, girth } from './body.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const sgn = s => (s === 'L' ? 1 : -1), opp = s => (s === 'L' ? 'R' : 'L'), S_ = Math.sin;
const hit = { point: V(), normal: V(), d: 0 };
const a1 = V(), a2 = V(), a3 = V(), a4 = V(), f1 = V(), f2 = V(), q1 = new THREE.Quaternion();
const fwd = (ry, out = V()) => out.set(Math.sin(ry), 0, Math.cos(ry));

const DOWNED = /^(lie|sleep|sprawl|fall)/, SEATED = /^(sit|slump|recline|kneel|drive)/;
const down = p => DOWNED.test(p.anim) || p.once === 'fall';
const seated = p => SEATED.test(p.anim);

function lean(f, pitch, yaw = 0, roll = 0) {
  bend(f, 'spine', pitch * 0.4, yaw * 0.3, roll * 0.4); bend(f, 'chest', pitch * 0.35, yaw * 0.4, roll * 0.35); bend(f, 'upperChest', pitch * 0.25, yaw * 0.3, roll * 0.25);
}
function head(f, pitch, yaw = 0, roll = 0) { bend(f, 'neck', pitch * 0.4, yaw * 0.4, roll * 0.4); bend(f, 'head', pitch * 0.6, yaw * 0.6, roll * 0.6); }
function hips(f, dx, dy, dz) {
  at(f, 'footL', f1); at(f, 'footR', f2);
  const h = f.bones[0].position; h.x += dx; h.y += dy; h.z += dz;
  leg(f, 'L', f1); leg(f, 'R', f2);
}
// Sets a hand target from a world point and the outward normal of what it rests on.
function put(f, H, p, n, curl = 0.4, fingers, pole) {
  toBody(f, p, H.p); dirToBody(f, n, H.n).negate(); H.curl = curl;
  if (fingers) { if (fingers.isVector3) dirToBody(f, fingers, H.f); else H.f.set(...fingers); H.hasF = true; }
  if (pole) { H.pole.set(...pole); H.hasPole = true; }
  return true;
}
const on = (f, H, r, curl, fingers, pole) => put(f, H, r.point, r.normal, curl, fingers, pole);
// A point given in the lead's frame (x left, y up, z ahead), in the world.
const inLead = (C, x, y, z, out = V()) => { const s = Math.sin(C.ry), c = Math.cos(C.ry); return out.set(C.a.x + x * c + z * s, C.a.y + y, C.a.z + z * c - x * s); };
const dirLead = (C, x, y, z, out = V()) => { const s = Math.sin(C.ry), c = Math.cos(C.ry); return out.set(x * c + z * s, y, z * c - x * s).normalize(); };
// Which of `o`'s sides faces world point p.
const sideTo = (o, p) => (toBody(o, p, a4).x > 0 ? 'L' : 'R');

// How each kind arranges the pair. `gap` between origins; `face`: 'each' other, 'same' way, or 'keep'.
// `at` places the follower in the lead's frame instead: [left, ahead].
export const PAIRS = {
  // ---- a hug
  embrace: {
    gap: C => C.ga.front + C.gb.front + 0.04, face: 'each', look: 0,
    body(f, o, w, C) {
      if (C.seated) { const g = sgn(C.near); lean(f, 0.12 * w, g * 0.55 * w, -g * 0.12 * w); head(f, 0.1 * w, g * 0.3 * w, 0); return; }
      const sway = S_(C.t * 1.6) * 0.02 * (C.lead ? 1 : -1);
      lean(f, 0.06 * w, 0, sway * w); head(f, 0.12 * w, 0.55 * w, -0.12 * w);
      shrug(f, 0.3 * w);
    },
    hands(f, o, s, H, C) {
      if (C.seated) {
        const g = sgn(C.near);
        if (s === C.near) return on(f, H, around(o, 'chest', 'upperChest', 0.5, -sgn(C.theirs) * 0.5, 0, -1, 'torso', hit), 0.3, null, [g, -1, 0]);
        return on(f, H, spot(o, 'shoulder' + C.theirs, hit), 0.4, null, [-g, -1, 0]);
      }
      // one arm over the shoulder, one under the arm
      const high = (s === 'R') === C.lead, x = -sgn(s) * 0.8;
      const r = high ? around(o, 'upperChest', 'neck', 0.1, x, 0.2, -1, 'torso', hit) : around(o, 'spine', 'chest', 0.8, x, 0, -1, 'torso', hit);
      return on(f, H, r, 0.3, [-sgn(s), high ? -0.3 : 0.2, 0.2], [sgn(s), high ? 0.1 : -1, 0]);
    },
  },

  // ---- a slow dance; seated or lying, holding someone close
  hold: {
    gap: C => C.ga.front + C.gb.front + 0.1, face: 'each', look: 0,
    body(f, o, w, C) {
      if (C.seated || C.downB) { const g = sgn(C.near); lean(f, (C.lead ? 0.1 : 0.05) * w, g * 0.35 * w, -g * (C.lead ? 0.06 : 0.14) * w); head(f, 0.1 * w, g * 0.2 * w, -g * 0.15 * w); return; }
      const ph = C.t * 2.2 + C.seed, k = C.lead ? 1 : -1, sw = S_(ph) * k;
      hips(f, sw * 0.04 * w, -0.02 * w + Math.abs(Math.cos(ph)) * 0.012 * w, 0);
      lean(f, 0.05 * w, 0.08 * w, sw * 0.07 * w); head(f, 0.1 * w, 0.35 * w, 0.12 * w + sw * 0.04 * w);
    },
    hands(f, o, s, H, C) {
      if (C.seated || C.downB) {
        const g = sgn(C.near);
        if (s === C.near) return C.lead ? on(f, H, spot(o, 'shoulder' + opp(C.theirs), hit), 0.45, null, [g * 0.5, -0.3, -1]) : on(f, H, around(o, 'spine', 'chest', 0.6, -sgn(C.theirs) * 0.6, 0, -1, 'torso', hit), 0.3);
        return on(f, H, spot(o, C.lead ? 'arm' + C.theirs : 'chest', hit), 0.4);
      }
      const ph = C.t * 2.2 + C.seed, sw = S_(ph) * 0.04, bob = Math.abs(Math.cos(ph)) * 0.015;
      const clasp = C.lead ? s === 'L' : s === 'R';
      if (clasp) {
        inLead(C, 0.36 + sw, C.chestY - 0.02 + bob, C.gap * 0.5, a1);
        dirLead(C, 0, 0, C.lead ? 1 : -1, a2); a1.addScaledVector(a2, -0.012);
        return put(f, H, a1, a2.negate(), 0.8, dirLead(C, 0.5, 0.8, 0, a3), [sgn(s), -1, -0.2]);
      }
      if (C.lead) return on(f, H, around(o, 'chest', 'upperChest', 0.2, 1.2, 0, -1, 'torso', hit), 0.3, [1, 0.1, 0.3], [-1, -0.8, -0.1]);
      return on(f, H, spot(o, 'shoulderR', hit), 0.4, [0.3, 0, 1], [1, -0.8, 0]);
    },
  },

  // ---- holding someone back. From behind: round the chest. From the side: by the arm. Lying: pinned down.
  restrain: {
    face: 'keep', look: 0.3,
    arrange(C) {
      if (C.downB) {
        C.mode = 'pin';
        // kneel beside the chest
        const s = Math.sin(C.b.ry), c = Math.cos(C.b.ry), cx = C.b.x - s * 0.35, cz = C.b.z - c * 0.35, g = (C.a.x - cx) * c - (C.a.z - cz) * s > 0 ? 1 : -1;
        C.fixB(cx + c * g * 0.75, cz - s * g * 0.75, C.b.ry - g * Math.PI / 2); C.clipA = C.seated || C.b.y - C.a.y > 0.3 ? null : 'kneelUp'; return;
      }
      const rel = C.rel; // where the lead stands as the follower sees it: 0 in front
      const side = C.opt.side;
      C.mode = C.opt.mode || (side ? 'arm' : Math.abs(rel) > 2.3 ? 'behind' : Math.abs(rel) < 0.7 ? 'front' : 'arm');
      if (C.mode === 'behind') { C.want(C.gb.back + C.ga.front + 0.02, C.b.ry, C.b.ry, true); }
      else if (C.mode === 'front') { C.want(0.55, C.toward, C.toward + Math.PI); }
      else {
        const g = side === 'L' || side === 1 ? 1 : side === 'R' || side === -1 ? -1 : rel > 0 ? 1 : -1;
        C.held = g > 0 ? 'L' : 'R';
        C.beside(g * (C.ga.half + C.gb.half + 0.12), -0.12);
      }
    },
    body(f, o, w, C) {
      const j = S_(C.t * 9) * 0.5 + S_(C.t * 5.3) * 0.5, fight = (C.opt.fight ?? (C.mode === 'arm' ? 0.3 : 1)) * w;
      if (C.mode === 'pin') { if (C.lead) { if (C.clipA) { const h = f.bones[0]; at(f, 'shinL', f1); h.quaternion.premultiply(q1.setFromAxisAngle(a2.set(1, 0, 0), 0.8 * w)); h.position.sub(f1).applyQuaternion(q1).add(f1); bend(f, 'shinL', -0.8 * w); bend(f, 'shinR', -0.8 * w); } lean(f, 0.5 * w); head(f, -0.4 * w); } else lean(f, 0, j * 0.08 * fight); return; }
      if (C.mode === 'arm') { if (C.lead) lean(f, 0.03 * w, sgn(C.near) * 0.15 * w); else { lean(f, 0.05 * w, 0, sgn(C.held) * 0.04 * w); head(f, 0.1 * w); } return; }
      if (C.lead) { lean(f, (C.mode === 'behind' ? 0.22 : 0.15) * w, j * 0.05 * fight); head(f, 0, 0.3 * w); }
      else { lean(f, (C.mode === 'behind' ? 0.14 : 0.1) * w, j * 0.12 * fight, j * 0.04 * fight); head(f, -0.12 * w, j * 0.2 * fight); }
    },
    hands(f, o, s, H, C) {
      const g = sgn(s);
      if (C.mode === 'pin') {
        if (!C.lead) return false;
        // one hand on the near shoulder, one on the near arm
        const t = sideTo(o, f.body.getWorldPosition(a1)), upper = (t === 'L') === (s === 'R');
        return on(f, H, upper ? around(o, 'upperChest', 'neck', 0.2, sgn(t) * 0.5, 0, 1, 'torso', hit) : around(o, 'spine', 'chest', 0.8, sgn(t) * 0.5, 0, 1, 'torso', hit), 0.5);
      }
      if (C.mode === 'arm') {
        if (C.lead) {
          if (s === C.near) return on(f, H, around(o, 'upperArm' + C.held, 'foreArm' + C.held, 0.6, 0, 0.6, -1, null, hit), 1.0, [0, -0.2, 1]);
          return C.opt.fight ? on(f, H, around(o, 'foreArm' + C.held, 'hand' + C.held, 0.7, 0, 1, 0.3, null, hit), 1.0) : false;
        }
        if (s !== C.held) return false;
        // the held arm hangs a little out and back
        at(f, 'upperArm' + s, a1); H.p.set(a1.x + g * 0.1, a1.y - 0.5, a1.z - 0.06); H.n.set(-g, 0, 0); H.f.set(0, -1, 0.1); H.hasF = true; H.curl = 0.6; return true;
      }
      if (C.mode === 'front') return C.lead ? on(f, H, spot(o, 'arm' + opp(s), hit), 1.0) : on(f, H, spot(o, 'arm' + opp(s), hit), 0.9);
      if (C.lead) return on(f, H, around(o, 'chest', 'upperChest', 0.3, g * 1.6, 0, 0.7, 'torso', hit), 0.7, [-g * 0.5, 0, 1], [g, -0.5, 0]);
      at(f, 'upperArm' + s, a1); const j = S_(C.t * 8 + g) * 0.04 * (C.opt.fight ?? 1);
      H.p.set(a1.x + g * 0.05, a1.y - 0.25 + j, a1.z + 0.38); H.n.set(-g, -0.3, 0).normalize(); H.f.set(0, 0.2, 1); H.hasF = true; H.curl = 1.1; return true;
    },
  },

  // ---- hauling a limp body. By the end nearest the one hauling: under the arms, or by the ankles.
  // With `side: 'front'` or an animal leading, the follower is dragged face down, arms out ahead.
  drag: {
    face: 'keep', look: 0, far: 4,
    arrange(C) {
      if (C.beast || C.opt.mode === 'tow') { C.mode = 'tow'; C.clipB = 'lieFront'; C.yawB = wrap(C.toward + Math.PI - C.b.ry); return; }
      C.clipA = 'drag'; C.clipB = down(C.pb) ? null : 'lie';
      // in `lie` the head lies toward -Z of the body
      const toA = fwd(C.toward + Math.PI), feet = fwd(C.b.ry);
      C.mode = C.opt.mode || (toA.dot(feet) > 0.2 ? 'feet' : 'arms');
      const ryB = C.mode === 'feet' ? C.toward + Math.PI : C.toward;
      C.want(C.mode === 'feet' ? 1.25 : 0.98, C.toward, ryB);
    },
    body(f, o, w, C) {
      if (C.mode === 'tow') { if (!C.lead) { const j = S_(C.t * 9); lean(f, -0.1 * w, 0, j * 0.08 * w); head(f, -0.3 * w, j * 0.2 * w); } return; }
      if (C.lead) { lean(f, (C.mode === 'feet' ? 0.1 : 0.2) * w); return; }
      // lift the held end off the ground, pivoting on the other
      const lift = (C.mode === 'feet' ? 0.4 : 0.36) * w, h = f.bones[0];
      at(f, 'footL', f1); at(f, 'footR', f2);
      if (C.mode === 'feet') {
        const piv = at(f, 'upperChest', a1).clone();
        q1.setFromAxisAngle(a2.set(1, 0, 0), -lift * 0.6);
        h.position.sub(piv).applyQuaternion(q1).add(piv); h.quaternion.premultiply(q1);
        for (const s of ['L', 'R']) { at(f, 'foot' + s, a3); a3.x *= 0.6; a3.y += 0.12 * w; leg(f, s, a3); }
        head(f, 0.2 * w, 0.3 * w);
      } else {
        const piv = a1.copy(f1).lerp(f2, 0.5).clone();
        q1.setFromAxisAngle(a2.set(1, 0, 0), lift);
        h.position.sub(piv).applyQuaternion(q1).add(piv); h.quaternion.premultiply(q1);
        lean(f, 0.45 * w); head(f, 0.4 * w, 0.25 * w, 0.2 * w);
      }
    },
    hands(f, o, s, H, C) {
      const g = sgn(s);
      if (C.mode === 'tow') {
        if (C.lead) return false;
        at(f, 'upperArm' + s, a1); H.p.set(g * 0.08, a1.y + 0.05, a1.z + 0.6); H.n.set(-g, 0, 0); H.f.set(0, 0, 1); H.hasF = true; H.curl = 1.2; return true;
      }
      if (C.lead) {
        if (C.mode === 'feet') { const t = sideTo(o, worldAt(f, 'upperArm' + s, a1)); worldAt(o, 'foot' + t, a2); a2.y += 0.05; return put(f, H, a2, a3.set(0, 1, 0), 1.1); }
        // standing behind the head, the hauler's left is the body's left
        worldAt(o, 'upperArm' + s, a2).lerp(worldAt(o, 'chest', a3), 0.25);
        return put(f, H, a2, dirLead(C, g, -0.3, 0, a3), 1.0, dirLead(C, -g * 0.3, 0.3, 1, a1));
      }
      // limp arms
      at(f, 'upperArm' + s, a1);
      if (C.mode === 'feet') { H.p.set(a1.x + g * 0.2, 0.06, a1.z - 0.45); H.n.set(0, 1, 0); }
      else { H.p.set(a1.x + g * 0.12, Math.max(0.08, a1.y - 0.5), a1.z + 0.2); H.n.set(-g, 0, 0); }
      H.curl = 0.4; return true;
    },
  },

  // ---- carrying. A limp partner is borne in the arms; otherwise the two carry something between them
  // (`prop` names it, or whatever prop stands between them is taken).
  carry: {
    face: 'keep', look: 0.5, far: 3,
    arrange(C) {
      if (down(C.pb) || C.opt.mode === 'body') { C.mode = 'body'; C.clipB = 'lie'; C.place(-0.1, 0.32, C.a.ry - Math.PI / 2); return; }
      C.mode = 'load'; C.want(clamp(C.dist, 0.9, 1.5), C.toward, C.toward + Math.PI, false, 0.3);
      C.prop = C.opt.prop || between(C);
    },
    body(f, o, w, C) {
      if (C.mode === 'load') { lean(f, -0.03 * w); return; }
      if (C.lead) { lean(f, -0.04 * w); head(f, 0.2 * w); return; }
      // across the carrier's arms, head to the carrier's left
      const h = f.bones[0]; h.position.y += (C.chestY - 0.36) * w / scaleOf(f);
      h.quaternion.premultiply(q1.setFromAxisAngle(a2.set(1, 0, 0), 0.45 * w));
      lean(f, 0.2 * w); head(f, 0.3 * w, 0.3 * w, 0.2 * w);
      for (const s of ['L', 'R']) { at(f, 'thigh' + s, a1); a2.set(a1.x * 0.8, a1.y - 0.36, a1.z + 0.36); leg(f, s, a2, w, a3.set(0, 1, 0.2)); }
    },
    hands(f, o, s, H, C) {
      const g = sgn(s);
      if (C.mode === 'body') {
        if (C.lead) { worldAt(o, s === 'L' ? 'chest' : 'shinL', a1); if (s === 'R') a1.lerp(worldAt(o, 'thighL', a2), 0.55); else a1.lerp(worldAt(o, 'spine', a2), 0.6); a1.y -= 0.1; return put(f, H, a1, a3.set(0, -1, 0), 0.6, [0, 0.3, 1]); }
        return on(f, H, around(f, 'spine', 'chest', 0.5, g * 0.5, 0, 1, 'torso', hit), 0.4, [-g, -0.5, 0.5]);
      }
      const pb = C.prop && C.box?.(f, C.prop);
      if (pb) {
        worldAt(f, 'upperArm' + s, a1); a1.addScaledVector(dirToWorld(f, a2.set(g, 0, 0), a2), 0.25);
        C.onProp(pb, a1, a3, a2, pb.b.min.y + (pb.b.max.y - pb.b.min.y) * 0.3);
        return put(f, H, a3, a2, 0.6, [0, 0.4, 1]);
      }
      inLead(C, (C.lead ? g : -g) * 0.2, 1.05, C.gap / 2 + (C.lead ? -1 : 1) * Math.max(0.12, C.gap / 2 - 0.4), a1);
      return put(f, H, a1, a3.set(0, -1, 0), 0.6, [0, 0.2, 1]);
    },
  },

  handshake: {
    gap: () => 0.78, face: 'each', look: 1,
    body(f, o, w, C) { lean(f, 0.06 * w, 0.12 * w); },
    hands(f, o, s, H, C) {
      if (s !== 'R') return false;
      const pump = S_(C.t * 11) * 0.035 * Math.max(0, 1 - Math.max(0, C.t - 1.6));
      inLead(C, 0, (C.seated ? 0.85 : 1.08) + pump, C.gap / 2, a1);
      dirLead(C, C.lead ? 1 : -1, 0, 0, a2); a1.addScaledVector(a2, -0.014);
      return put(f, H, a1, a2.negate(), 0.9, dirLead(C, 0, -0.25, C.lead ? 1 : -1, a3), [-0.6, -1, -0.3]);
    },
  },

  // ---- the follower's head locked under the lead's arm
  headlock: {
    face: 'keep', look: 0,
    arrange(C) {
      const g = C.opt.side === 'L' || C.opt.side === 1 ? 1 : -1; C.arm = g > 0 ? 'L' : 'R';
      C.place(g * 0.4, -0.62, C.a.ry);
    },
    body(f, o, w, C) {
      const j = S_(C.t * 7) * w, g = sgn(C.arm);
      if (C.lead) { hips(f, 0, -0.1 * w, 0); lean(f, 0.3 * w, g * 0.25 * w, -g * 0.12 * w + j * 0.03); return; }
      hips(f, 0, -0.1 * w, -0.05 * w); lean(f, 1.35 * w, j * 0.08, 0); head(f, -0.35 * w, -g * 0.6 * w);
    },
    hands(f, o, s, H, C) {
      const g = sgn(s);
      if (C.lead) {
        if (s === C.arm) { worldAt(o, 'head', a1); a1.addScaledVector(dirLead(C, -g, 0, 0, a2), 0.1); a1.y -= 0.06; return put(f, H, a1, a2, 1.0, [-g * 0.5, 0.3, -0.6], [g, -0.6, 0.6]); }
        return on(f, H, spot(o, 'head', hit), 0.6);
      }
      if (s !== C.arm) return on(f, H, around(o, 'foreArm' + C.arm, 'hand' + C.arm, 0.5, 0, -1, 0.5, null, hit), 1.0);
      return on(f, H, spot(o, 'back', hit), 0.8);
    },
  },

  // ---- wrestling for the upper hand
  grapple: {
    gap: () => 0.58, face: 'each', look: 0.6,
    body(f, o, w, C) {
      const k = C.lead ? 1 : -1, a = S_(C.t * 3.1) * k, b = S_(C.t * 4.7 + 1) * k;
      hips(f, a * 0.04 * w, -0.08 * w, b * 0.04 * w); lean(f, (0.3 + b * 0.06) * w, a * 0.15 * w, a * 0.06 * w); head(f, -0.15 * w, 0.25 * w);
    },
    hands(f, o, s, H, C) {
      const g = sgn(s);
      if ((s === 'R') === C.lead) return on(f, H, spot(o, 'shoulder' + opp(s), hit), 0.9, null, [g, -0.6, 0]);
      return on(f, H, around(o, 'upperArm' + opp(s), 'foreArm' + opp(s), 0.7, 0, 0.5, 1, null, hit), 1.0, null, [g, -1, 0]);
    },
  },

  // ---- an arm round the shoulders of the one alongside
  armround: {
    face: 'keep', look: 1,
    arrange(C) { const g = C.sideOpt || (C.relB > 0 ? 1 : -1); C.place(g * (C.ga.half + C.gb.half + 0.02), 0.06, C.a.ry, C.a.ry); },
    body(f, o, w, C) { const g = sgn(C.near); lean(f, 0, g * 0.08 * w, -g * 0.05 * w); if (C.lead) shrug(f, 0.2 * w); },
    hands(f, o, s, H, C) {
      if (s !== C.near) return false;
      const g = sgn(s);
      if (C.lead) return on(f, H, around(o, 'upperArm' + opp(C.theirs), 'foreArm' + opp(C.theirs), 0.1, 0, 1, -0.6, null, hit), 0.5, [g * 0.4, -0.8, 0.4], [g * 0.2, 0.5, -1]);
      if (!C.opt.both) return false;
      return on(f, H, around(o, 'spine', 'chest', 0.9, -sgn(C.theirs) * 0.6, 0, -1, 'torso', hit), 0.35, [g, 0, 0.2], [g * 0.3, -0.5, -1]);
    },
  },

  // ---- the lead rests against the other, head toward their shoulder
  lean: {
    face: 'keep', look: 0.3,
    arrange(C) { const g = C.sideOpt || (C.relB > 0 ? 1 : -1); C.beside2(g * (C.ga.half + C.gb.half + 0.04)); },
    body(f, o, w, C) {
      const g = sgn(C.near);
      if (C.lead) { if (!C.seated) hips(f, g * 0.04 * w, -0.03 * w, 0); lean(f, 0.03 * w, g * 0.15 * w, -g * 0.16 * w); head(f, 0.08 * w, 0, -g * 0.3 * w); }
      else { lean(f, 0, 0, -g * 0.03 * w); head(f, 0.05 * w, g * 0.15 * w, -g * 0.1 * w); }
    },
    hands(f, o, s, H, C) {
      if (!C.lead || s !== C.near) return false;
      return on(f, H, around(o, 'upperArm' + C.theirs, 'foreArm' + C.theirs, 0.8, 0, 0, 1, null, hit), 0.8);
    },
  },

  // ---- a tug of war over something held between them
  tug: {
    gap: C => clamp(C.dist, 0.9, 1.6), face: 'each', look: 1,
    body(f, o, w, C) { const k = C.lead ? 1 : -1, a = S_(C.t * 2.6) * k; hips(f, 0, -0.08 * w, (-0.06 + a * 0.05) * w); lean(f, (-0.25 + a * 0.08) * w, 0, S_(C.t * 8) * 0.03 * w); head(f, 0.2 * w); },
    hands(f, o, s, H, C) {
      const g = sgn(s), a = S_(C.t * 2.6) * 0.06;
      inLead(C, (C.lead ? g : -g) * 0.1, 1.1, C.gap / 2 + a + (C.lead ? -0.25 : 0.25), a1);
      return put(f, H, a1, dirLead(C, C.lead ? g : -g, 0, 0, a2), 1.3, [0, 0, 1]);
    },
  },
};

function between(C) {
  const props = C.stage?.d?.props; if (!props) return null;
  const mx = (C.a.x + C.b.x) / 2, mz = (C.a.z + C.b.z) / 2; let best = null, bd = 0.6;
  for (const id in props) { const P = props[id]; if (P.hidden || P.y < C.a.y + 0.3) continue; const d = Math.hypot(P.x - mx, P.z - mz); if (d < bd) { bd = d; best = P; } }
  return best;
}

const rootOf = f => ({ x: f.root.position.x, y: f.root.position.y, z: f.root.position.z, ry: f.root.rotation.y });

// Works out this figure's share of a pairing.
export function plan(f, S) {
  const P = S.pair, K = PAIRS[P.kind], o = S.other, lead = !!P.lead;
  const A = lead ? f : o, Bf = lead ? o : f, pa = lead ? f.person : P.with, pb = lead ? P.with : f.person;
  frame(f); if (!P.with.animal) frame(o);
  const a = rootOf(A), b = rootOf(Bf), dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz);
  const C = { kind: P.kind, lead, opt: P, t: P.t || 0, a, b, pa, pb, dist, stage: f.stage, beast: !!(pa.animal || pb.animal), box: S.box, onProp: S.onProp };
  C.toward = dist > 0.01 ? Math.atan2(dx, dz) : a.ry;
  C.rel = wrap(C.toward + Math.PI - b.ry); C.relB = wrap(C.toward - a.ry);
  C.sideOpt = P.side === 'L' || P.side === 1 ? 1 : P.side === 'R' || P.side === -1 ? -1 : 0;
  C.ga = !pa.animal ? girth(A) : { front: 0.2, back: 0.2, half: 0.2 }; C.gb = !pb.animal ? girth(Bf) : C.ga;
  C.downB = down(pb); C.seated = seated(pa) || seated(pb);
  C.moving = (pa.b?.speed || 0) > 0.15 || (pb.b?.speed || 0) > 0.15;
  C.seed = ((pa.id || '').length * 1.7 + (pb.id || '').length) % 6;
  C.chestY = !pa.animal ? A.rest[B.upperChest].y * scaleOf(A) : 1.3;
  const fixed = C.seated || P.fixed || (pa.fixed && pb.fixed);
  const most = P.shift ?? U.pairShiftM;
  let ta = { ...a }, tb = { ...b };
  const share = pa.isMe && f.stage?.d?.roam ? 0 : pb.isMe && f.stage?.d?.roam ? 1 : 0.5;
  const cap2 = (x, z, m = most * 2) => { const l = Math.hypot(x, z), k = l > m ? m / l : 1; return [x * k, z * k]; };
  // bring the pair to `gap` apart along the line between them (or along `ryA` when `along`)
  C.want = (gap, ryA, ryB, along, cap) => {
    const dir = along ? ryA : C.toward, ux = Math.sin(dir), uz = Math.cos(dir);
    const [cx, cz] = cap2(b.x - (a.x + ux * gap), b.z - (a.z + uz * gap), cap);
    if (!fixed) { ta.x = a.x + cx * share; ta.z = a.z + cz * share; tb.x = b.x - cx * (1 - share); tb.z = b.z - cz * (1 - share); }
    ta.ry = ryA; tb.ry = ryB;
  };
  // the follower at (x, z) in the lead's frame
  C.place = (x, z, ryB, ryA = a.ry) => {
    const s = Math.sin(ryA), c = Math.cos(ryA), wx = a.x + x * c + z * s, wz = a.z + z * c - x * s;
    const [cx, cz] = cap2(b.x - wx, b.z - wz);
    if (!fixed) { ta.x = a.x + cx * share; ta.z = a.z + cz * share; tb.x = b.x - cx * (1 - share); tb.z = b.z - cz * (1 - share); }
    ta.ry = ryA; tb.ry = ryB;
  };
  // the lead at (x, z) in the follower's frame, both facing the follower's way
  C.beside = (x, z) => C.place(-x, -z, b.ry, b.ry);
  C.beside2 = x => C.place(x, 0, a.ry, a.ry);
  // only the lead moves
  C.fixB = (x, z, ryA) => { const [cx, cz] = cap2(x - a.x, z - a.z); if (!P.fixed) { ta.x = a.x + cx; ta.z = a.z + cz; } ta.ry = ryA; C.free = true; };

  if (K.arrange) K.arrange(C);
  else if (!C.seated && !C.downB) C.want(K.gap(C), C.toward, C.toward + Math.PI);
  if (fixed && !C.free) { ta.ry = a.ry; tb.ry = b.ry; }
  if (C.yawB !== undefined) tb.ry = b.ry + C.yawB;

  const me = lead ? ta : tb, was = lead ? a : b, them = lead ? tb : ta;
  C.shift = { x: me.x - was.x, y: 0, z: me.z - was.z };
  C.yaw = wrap(me.ry - was.ry);
  C.a = ta; C.b = tb; C.ry = ta.ry; C.gap = Math.hypot(tb.x - ta.x, tb.z - ta.z);
  const brg = Math.atan2(them.x - me.x, them.z - me.z);
  C.near = wrap(brg - me.ry) > 0 ? 'L' : 'R'; C.theirs = wrap(brg + Math.PI - them.ry) > 0 ? 'L' : 'R';
  C.clip = (lead ? C.clipA : C.clipB) || null;
  C.body = C.beast && lead ? null : K.body; C.hands = C.beast && (lead || C.mode !== 'tow') ? null : K.hands;
  C.look = K.look ?? 1;
  return C;
}
