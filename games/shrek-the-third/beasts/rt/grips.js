// How each held item is carried. Held items have their origin at the grip and +Z along the handle or blade.
// Upright items (cups, trays, poles) have +Z up and -Y toward the front.
import * as THREE from '../../vendor/three.module.min.js';
import { C, SIDE, ARM, blendMask, arm, pole, wrist, grip } from './pose.js';

const o = s => (s === 'L' ? 'R' : 'L');
const reach = (P, R, s, w, x, y, z) => { const a = R.at(s, w, x, y, z); arm(P, s, a[0], a[1], a[2]); P[SIDE[s].aw] = 1; };
// Hand at a point in front of the body, measured in the figure's own frame whatever way the chest is twisted.
// x is toward side s, y from the shoulders, z ahead of the chest; all in arm lengths.
const ahead = (P, R, s, x, y, z) => {
  const k = s === 'L' ? 1 : -1, yaw = P[C.hry] + P[C.sy] + P[C.cy], lean = P[C.hrx] + P[C.sx] + P[C.cx];
  let X = x * k * R.A, Y = y * R.A, Z = R.depth + z * R.A;
  const cy = Math.cos(yaw), sy = Math.sin(yaw); [X, Z] = [X * cy - Z * sy, X * sy + Z * cy];
  const cl = Math.cos(lean), sl = Math.sin(lean); [Y, Z] = [Y * cl + Z * sl, Z * cl - Y * sl];
  const a = R.toArm(s, X, R.sh.y + Y, Z); arm(P, s, a[0], a[1], a[2]); P[SIDE[s].aw] = 1;
};
const both = (x, y, z, cu = 0.4, tw = -1.2, px = 0.6) => (P, s, R) => { for (const k of ['L', 'R']) { reach(P, R, k, 'mid', x, y, z); pole(P, k, px, -1, -0.4); wrist(P, k, 0, tw); grip(P, k, cu); } };
const one = (x, y, z, wd = 0.3, wt = 0) => (P, s) => { arm(P, s, x, y, z); pole(P, s, 0.4, -0.6, -1); wrist(P, s, 0, wt, wd); };

// aim / guard: direction of +Z (x outward, y up, z forward) while standing and while fighting.
// off: where the other hand holds the handle, in metres along +Z.
const G = {
  blade: { pose: one(0.22, -0.72, 0.38, 0.5, 0.2), w: 0.85, aim: [0.15, 0.25, 1], aimW: 0.7, fight: one(0.2, -0.5, 0.5, 0.3, 0.2), guard: [-0.1, 0.75, 0.65], weapon: 1 },
  fence: { pose: one(0.22, -0.72, 0.38, 0.5, 0.2), w: 0.85, aim: [0.15, 0.25, 1], aimW: 0.7, fight: (P, s, R) => { ahead(P, R, s, 0.25, -0.4, 0.6); pole(P, s, 0.5, -1, 0); wrist(P, s, 0, 0.3, 0.6); }, guard: [-0.05, 0.3, 1], weapon: 1 },
  heavy: { two: true, weapon: 1, off: -0.15, pose: (P, s, R) => { ahead(P, R, s, 0.02, -0.42, 0.38 - R.wide * 0.12); pole(P, s, 0.7, -1, -0.2); wrist(P, s, 0, 0, 0.3); }, aim: [0.05, 1, 0.4], fight: (P, s, R) => { ahead(P, R, s, 0.08, -0.45, 0.38 - R.wide * 0.12); pole(P, s, 0.7, -1, -0.2); }, guard: [0.1, 0.8, 0.6] },
  pole: { upright: 0.9, pose: one(0.3, -0.5, 0.42, 0), fight: (P, s, R) => { ahead(P, R, s, 0.3, -0.62, 0.2); pole(P, s, 0.6, -0.5, -1); }, guard: [-0.3, 0.35, 1], guardOff: 0.3, weapon: 1 },
  staff: { upright: 0.9, pose: one(0.3, -0.5, 0.42, 0), weapon: 1 },
  sweep: { upright: 0.9, flip: 1, pose: one(0.3, -0.5, 0.42, 0), fight: (P, s, R) => { ahead(P, R, s, 0.3, -0.62, 0.2); pole(P, s, 0.6, -0.5, -1); }, guard: [-0.3, 0.35, 1], guardOff: 0.3, weapon: 1 },
  lance: { upright: 0.95, pose: one(0.3, -0.5, 0.42, 0), ride: 1, weapon: 1 },
  torch: { upright: 0.85, pose: (P, s) => { arm(P, s, 0.28, -0.3, 0.55); pole(P, s, 0.5, -1, -0.3); } },
  cup: { upright: 1, curl: 0.7, pose: (P, s) => { arm(P, s, 0.05, -0.48, 0.55); pole(P, s, 0.4, -1, -0.5); } },
  hang: { upright: 1, pose: (P, s) => { arm(P, s, 0.3, -0.85, 0.15); } },
  small: { curl: 0.65, pose: (P, s) => { arm(P, s, 0.08, -0.55, 0.5); pole(P, s, 0.4, -1, -0.5); wrist(P, s, 0, -0.6); } },
  food: { curl: 0.6, upright: 0.6, pose: (P, s) => { arm(P, s, 0.05, -0.45, 0.55); pole(P, s, 0.4, -1, -0.5); } },
  read: { curl: 0.5, pose: (P, s, R) => { reach(P, R, s, 'mid', 0.18, -0.42, 0.6); pole(P, s, 0.5, -1, -0.4); wrist(P, s, -0.2, -1.0); } },
  tray: { two: true, upright: 1, curl: 0.3, pose: both(0.36, -0.55, 0.55, 0.3, -1.4, 0.5) },
  crown: { two: true, upright: 1, curl: 0.5, pose: both(0.24, -0.5, 0.5, 0.5, -0.6, 0.6) },
  load: { two: true, upright: 1, curl: 0.5, pose: both(0.45, -0.6, 0.55, 0.5, -0.3, 0.7) },
  shield: { pose: (P, s) => { arm(P, s, 0.15, -0.45, 0.55); pole(P, s, 1, -0.6, -0.3); wrist(P, s, 0, 0.3); }, fight: (P, s, R) => { ahead(P, R, s, 0.3, -0.35, 0.5); pole(P, s, 1, -0.6, -0.3); }, weapon: 1 },
  aim: { two: true, weapon: 1, off: 0.24, keep: /^shoot|windup/, pose: (P, s, R) => { ahead(P, R, s, 0.2, -0.5, 0.22); pole(P, s, 0.8, -1, -0.4); }, aim: [-0.25, -0.2, 1],
    fight: (P, s, R) => { ahead(P, R, s, 0.15, -0.3, 0.25); pole(P, s, 0.8, -1, -0.4); }, guard: [-0.05, -0.05, 1],
    act: (P, s, R) => { ahead(P, R, s, 0.12, -0.15, 0.3); pole(P, s, 1, -0.6, -0.3); }, actAim: [0, 0, 1] },
  wand: { pose: (P, s) => { arm(P, s, 0.25, -0.4, 0.55); pole(P, s, 0.5, -1, -0.4); wrist(P, s, -0.2, 0, 0.2); } },
  mic: { upright: 0.7, pose: (P, s, R) => { reach(P, R, s, 'chin', 0.3, -0.5, 0.9); pole(P, s, 0.5, -1, -0.2); } },
  mega: { pose: (P, s, R, f) => { if (f.lastA?.speaking) reach(P, R, s, 'mouth', 0.05, -0.9, 1.0); else reach(P, R, s, 'mid', 0.3, -0.5, 0.45); pole(P, s, 0.6, -1, -0.2); } },
  horn: { pose: (P, s, R) => { reach(P, R, s, 'mid', 0.15, -0.4, 0.5); pole(P, s, 0.6, -1, -0.3); } },
  drum: { two: true, upright: 1, pose: both(0.3, -0.6, 0.5, 0.6, 0.5, 0.7) },
  tuba: { two: true, upright: 1, over: /^play_horn$/, pose: both(0.28, -0.55, 0.4, 0.6, 0, 0.8), act: (P, s, R, f) => { both(0.28, -0.62 + Math.sin(f.t * Math.PI) * 0.02, 0.4, 0.6, 0, 0.8)(P, s, R); P[C.axL] += 0.15; P[C.axR] -= 0.15; } },
  sign: { upright: 1, pose: (P, s) => { arm(P, s, 0.3, -0.1, 0.45); pole(P, s, 0.6, -1, 0); } },
  pom: { curl: 0.8, w: 0.5, pose: (P, s) => { arm(P, s, 0.4, -0.6, 0.3); } },
};
const MAP = {
  blade: 'sword cutlass axe club hammer stick slipper', fence: 'rapier', heavy: 'greatsword', pole: 'halberd spear', staff: 'staff', sweep: 'broom mop paddle', lance: 'lance', torch: 'torch scepter',
  cup: 'mug goblet tankard bottle champagne cocktail teacup gourd', hang: 'lantern bucket chain coinpurse net rope', small: 'key quill ticket rattle pacifier duck_call coconuts diaper mirror telescope',
  food: 'drumstick skewer apple onion lollipop tomato flowers gift', read: 'book scroll newspaper poster letter script', tray: 'tray cake pie', crown: 'crown', load: 'crate barrel chest chair log baby_bundle',
  shield: 'shield', aim: 'crossbow', wand: 'wand baton paintbrush', mic: 'microphone', mega: 'megaphone', horn: 'horn flute', drum: 'drum', tuba: 'tuba', sign: 'sign hobbyhorse', pom: 'pompom',
};
const BY = {}; for (const k in MAP) for (const id of MAP[k].split(' ')) BY[id] = G[k];
export const GRIPS = G;
export function gripFor(id) { return BY[id] || (/sword|blade|knife|dagger/.test(id) ? G.blade : /staff|spear|pole/.test(id) ? G.pole : /cup|glass|mug/.test(id) ? G.cup : G.small); }

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const UPRIGHT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); // +Z -> +Y
const FLIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));
const tq = new THREE.Quaternion(), wq = new THREE.Quaternion(), M4 = new THREE.Matrix4();
const vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), vp = new THREE.Vector3(), vt = new THREE.Vector3(), vq = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);
const basis = (out, d, k, flip) => { vz.set(d[0] * k, d[1], d[2]).normalize(); vx.crossVectors(Math.abs(vz.y) > 0.95 ? FWD : UP, vz).normalize(); vy.crossVectors(vz, vx); out.setFromRotationMatrix(M4.makeBasis(vx, vy, vz)); if (flip) out.multiply(FLIP); return out; };
const FIGHT = /^(fight_idle|guard)$/;
const RELEASE = /drink|throw|slash|swing|overhead|pour|thrust|sweep|twirl|knight|draw|sheathe/;

// Before solving: shape the arms around what they hold.
export function holdPose(f, P, a, dt, base, busy) {
  const held = a.held; f.grips ||= {};
  const snap = f.age < 0.05;
  for (const s of ['R', 'L']) {
    const id = held?.['hand' + s], g = f.grips[s] ||= { w: 0, id: null, q: new THREE.Quaternion() };
    if (id) g.id = id; g.w = damp(g.w, id ? 1 : 0, 12, snap ? 1 : dt);
    g.on = false; if (g.w < 0.01 || !g.id) continue;
    const R = f.rig, Gd = g.G = gripFor(g.id);
    if (R.kind !== 'biped') { P[SIDE[s].cu] = 0.8; continue; }
    const clip = a.act?.clip || '', fighting = FIGHT.test(base), riding = !!Gd.ride && /^ride/.test(base), broom = g.id === 'broom' && base === 'broom_ride';
    const kept = !!(Gd.keep && Gd.keep.test(clip)), over = !!(Gd.over && Gd.over.test(base));
    g.kept = kept; g.fighting = fighting; g.riding = riding; g.broom = broom; g.two = !!held && !held['hand' + o(s)];
    g.free = !busy || riding || over;
    const T = f.loco; T.set(P);
    if (riding) { arm(T, s, 0.15, -0.6, base === 'ride_gallop' ? 0.35 : 0.45); pole(T, s, 0.5, -0.5, -1); }
    else ((kept || over) && Gd.act ? Gd.act : fighting && Gd.fight ? Gd.fight : Gd.pose)(T, s, R, f);
    const w = g.w * (g.free || kept ? 1 : 0);
    if (w > 0) {
      blendMask(P, T, w * (fighting ? 1 : Gd.w ?? 1), ARM[s]);
      if (Gd.two && g.two) { if (Gd.off) { const O = o(s); ahead(T, R, O, -0.1, -0.55, 0.5); pole(T, O, 0.7, -1, -0.3); grip(T, O, 0.8); } blendMask(P, T, w, ARM[o(s)]); }
      else if (fighting && Gd.guardOff && g.two) { const O = o(s); ahead(T, R, O, 0, -0.45, 0.6); pole(T, O, 0.7, -1, -0.3); grip(T, O, 0.8); blendMask(P, T, w, ARM[O]); }
    }
    g.on = !!id;
    P[SIDE[s].cu] += ((Gd.curl ?? 0.8) - P[SIDE[s].cu]) * g.w; P[SIDE[s].th] = 0.7; P[SIDE[s].pt] *= 1 - g.w;
  }
}

// After the one-shot layer: aimed weapons stay on target through their wind-up and shot.
export function keepHeld(f, P, a) {
  if (!f.grips || !a.act || f.rig.kind !== 'biped') return;
  for (const s of ['R', 'L']) {
    const g = f.grips[s]; if (!g?.on || !g.kept) continue;
    const T = f.loco; T.set(P); g.G.act(T, s, f.rig, f); grip(T, s, 0.8);
    if (a.act.clip === 'shoot') { const kick = Math.max(0, 1 - Math.abs(a.act.t - (a.act.hits?.[0] ?? 0.3) - 0.04) / 0.1); T[SIDE[s].az] -= kick * 0.1; T[SIDE[s].ay] += kick * 0.06; }
    const w = Math.min(1, (f.st.actLive ?? 1) * 1.5); blendMask(P, T, w, ARM[s]);
  }
}

// Blade paths for strikes: [wind-up, contact, follow-through] directions, so the edge crosses the target on the contact frame.
const ARCS = {
  slash: [[0.5, 0.7, -0.5], [-0.15, 0, 1], [-0.95, -0.2, 0.1]],
  slash2: [[-0.6, 0.6, -0.4], [0.15, 0, 1], [0.95, -0.1, 0.1]],
  overhead: [[0, 0.6, -0.8], [0, -0.25, 1], [0, -0.6, 0.8]],
  thrust: [[0.05, 0.1, 1], [0, 0, 1], [0, 0, 1]],
  sweep: [[0.8, -0.3, -0.5], [0, -0.35, 1], [-0.9, -0.3, 0.2]],
};
const arcD = [0, 0, 0];
function arc(act) {
  const A = ARCS[act.clip], hit = act.hits?.[0]; if (!A || !hit) return null;
  const t = act.t, w0 = hit * 0.55, end = hit + (act.dur - hit) * 0.55;
  let i = 0, u = 0; if (t > w0 && t <= hit) u = ((t - w0) / (hit - w0)) ** 2; else if (t > hit) { i = 1; u = 1 - (1 - Math.min(1, (t - hit) / (end - hit))) ** 2; }
  for (let j = 0; j < 3; j++) arcD[j] = A[i][j] + (A[i + 1][j] - A[i][j]) * u;
  return arcD;
}

// After solving: orient the item and bring the other hand onto it.
export function adjustHeld(f, a) {
  if (!f.grips) return;
  const R = f.rig, S = f.S, dt = f.dt || 1, base = f.st.baseName || '';
  for (const s of ['R', 'L']) {
    const g = f.grips[s], sock = f.sockets['hand' + s]; if (!g?.G || !sock?.userData.rest || !a.held?.['hand' + s]) continue;
    const Gd = g.G; sock.quaternion.copy(sock.userData.rest); sock.position.copy(sock.userData.restP);
    if (R.kind !== 'biped') continue;
    const d = R.side[s], hb = d.hand, k = d.k, clip = a.act?.clip || ''; S.fk(hb);
    if (g.broom) { // ridden: the handle runs forward under the rider
      vp.set(0, S.wp[R.hips].y - (R.I.seatOff ?? R.L * 0.11) + 0.01 * R.H, S.wp[R.hips].z + 0.25 * R.H);
      basis(wq, [0, 0.08, 1], 1);
      tq.copy(S.wq[hb]).invert(); sock.position.copy(vp).sub(S.wp[hb]).applyQuaternion(tq); sock.quaternion.copy(tq).multiply(wq); g.up = 0; continue;
    }
    let want = 0, flip = 0, path = null;
    if (Gd.weapon && (Gd.guard || Gd.aim) && !Gd.keep && !g.riding && a.act && s === 'R') path = arc(a.act);
    if (path) { basis(wq, path, k, Gd.flip); g.q.copy(wq); want = Math.min(1, (f.st.actLive ?? 1) * 1.2) * 0.85; g.up = damp(g.up || 0, want, 30, dt); }
    else if (Gd.weapon && base === 'hammer_work' && !clip) { const u = f.st.baseT % 1, h = u < 0.7 ? 1 - (1 - u / 0.7) ** 3 : 1 - Math.min(1, (u - 0.7) / 0.15) ** 3; arcD[0] = 0; arcD[1] = -0.1 + h * 1.1; arcD[2] = 1 - h * 1.3; basis(wq, arcD, k); g.q.copy(wq); path = arcD; want = 1; g.up = 1; }
    else if (g.riding) { want = 1; if (base === 'ride_gallop') basis(wq, [-0.12, 0.06, 1], k); else wq.copy(UPRIGHT); }
    else if (g.kept && Gd.actAim) { want = 1; basis(wq, Gd.actAim, k); }
    else if (g.fighting && Gd.guard && !clip) { want = 1; basis(wq, Gd.guard, k, Gd.flip); }
    else if (Gd.upright) { want = RELEASE.test(clip) ? 0 : Gd.upright; wq.copy(UPRIGHT); }
    else if (Gd.aim && g.free && !clip) { want = Gd.aimW ?? 1; basis(wq, Gd.aim, k); }
    else if (Gd.flip && clip && /twirl|windup/.test(clip)) flip = 1;
    if (want && !path) { if (!g.up) g.q.copy(wq); else g.q.slerp(wq, 1 - Math.exp(-12 * dt)); }
    if (!path) g.up = damp(g.up ?? want, want, want ? 10 : 18, f.age < 0.1 ? 1 : dt);
    if (Gd.flip) { g.flip = damp(g.flip ?? flip, flip, 20, dt); if (g.flip > 0.01) sock.quaternion.slerp(tq.copy(sock.userData.rest).multiply(FLIP), g.flip); }
    if (g.up > 0.01) { tq.copy(S.wq[hb]).invert().multiply(g.q); sock.quaternion.slerp(tq, g.up); }

    // the other hand on the handle
    const off = Gd.off ?? (g.fighting && !clip ? Gd.guardOff : undefined);
    const ow = off !== undefined && g.two && (g.free || g.kept) && !(clip && !g.kept && /throw|hurl|toss|roll|ko|knock|launched|thrown|faint|draw|sheathe|knight/.test(clip)) && !f.ikS[o(s)].w ? 1 : 0;
    if (off !== undefined) g.off = off;
    g.ow = damp(g.ow ?? ow, ow, 14, f.age < 0.1 ? 1 : dt);
    const od = R.side[o(s)];
    if (g.ow > 0.01 && od.arm.ok && g.off !== undefined) {
      wq.copy(S.wq[hb]).multiply(sock.quaternion);
      vp.copy(sock.position).applyQuaternion(S.wq[hb]).add(S.wp[hb]);
      vt.set(0, 0, g.off * (f.info.heldK || 1) * (Gd.flip ? -1 : 1)).applyQuaternion(wq).add(vp);
      // wrist sits a little short of the grip
      S.fk(od.arm.a); vq.subVectors(S.wp[od.arm.a], vt).normalize(); vt.addScaledVector(vq, (f.info.handLen || 0.15) * 0.4);
      vt.lerp(S.wp[od.hand], 1 - g.ow);
      vq.set(od.k * 0.7, -1, -0.2); od.arm.solve(vt, vq, 0.03);
      if (od.fing >= 0) { S.q[od.fing].setFromAxisAngle(od.curl, 1.1); if (od.fing2 >= 0) S.q[od.fing2].setFromAxisAngle(od.curl, 1.2); }
      if (od.index >= 0) S.q[od.index].setFromAxisAngle(od.curl, 1.2);
    }
  }
}
