// Keeps riders and carried characters in contact with whatever holds them, also when a scene
// attaches them by a plain offset instead of a socket.
import * as THREE from '../../vendor/three.module.min.js';
import { C, SIDE, ARM, blendMask, arm, pole, wrist, grip } from './pose.js';
import { carryArms, carryOver } from './gait.js';
import { KIND } from '../build/geo.js';

const v = new THREE.Vector3(), w = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0), ray = new THREE.Raycaster();
const isActor = h => !!h && !!h.cast;
const figOf = (ctx, a) => { const f = ctx.V?.figs?.get(a)?.fig; return f?.rig && f.mesh ? f : null; };
const HOLDING = /^(carry|carry_walk|hold_baby|rock_baby)$/;
const LOOSE = /^(idle|idle_\w+|walk|run|listen|talk\w*|carry|carry_walk)$/;

// How a carried actor sits on its host, read from the offset the scene chose.
// 'front' in the arms, 'over' above the head, 'shoulder' over one shoulder, 'side' under one arm, 'free' left alone.
export function carryKind(a) {
  const m = a.mount, h = m?.on;
  if (!isActor(h) || a.base !== 'carried' || a.f?.state === 'held') return null;
  if (/quad|dragon|dronkey|frog|bird|tree/.test(h.body || '')) return 'free';
  if (m.socket) return m.socket === 'carry' ? 'front' : 'free';
  const [r, u, f] = m.off || [0, 0, 0], H = h.height || 1.8;
  if (h.data?.overhead || (u > H * 0.9 && Math.abs(r) < H * 0.1)) return 'over';
  if (u > H * 0.7) return Math.abs(r) > H * 0.12 && Math.abs(f) < H * 0.15 && (a.height || 1) > H * 0.5 ? 'shoulder' : 'free';
  if (Math.abs(r) > H * 0.3 && f < H * 0.15) return 'side';
  if (Math.abs(r) < H * 0.1 && f > H * 0.15) return 'front';
  return 'free';
}

// Height of a creature's back along its spine, measured once from the mesh.
function backAt(model, z) {
  let B = model._back;
  if (!B) {
    const s = model.sockets.seat.p, L = model.info.bodyLen || 1, n = 16, z0 = s[2] - L * 1.6, dz = L * 2.4 / n, top = new Float32Array(n).fill(-1e9), bone = new Int16Array(n).fill(model.sockets.seat.bone);
    const ok = model.bones.map(b => /^(hips|spine|chest|neck|tail)/.test(b.name)), half = (model.info.girth || 0.3) * 0.35;
    for (let i = 0, j = 0; i < model.pos.length; i += 3, j++) {
      if (Math.abs(model.pos[i]) > half || !ok[model.si[j * 4]]) continue;
      const mk = model.mats[model.surf[j * 4]]?.k; if (mk === KIND.horn || mk === KIND.hair) continue; // spikes and manes
      const k = Math.floor((model.pos[i + 2] - z0) / dz); if (k >= 0 && k < n && model.pos[i + 1] > top[k]) { top[k] = model.pos[i + 1]; bone[k] = model.si[j * 4]; }
    }
    B = model._back = { z0, dz, n, top, bone };
  }
  const k = Math.max(0, Math.min(B.n - 1, Math.floor((z - B.z0) / B.dz)));
  let y = B.top[k]; for (const j of [k - 1, k + 1]) if (j >= 0 && j < B.n) y = Math.max(y, B.top[j] - B.dz * 0.5);
  return y > -1e8 ? { y, bone: B.bone[k] } : null;
}

// Height above the origin at which a rider on a prop should sit (world metres).
export function seatLift(f, a, ctx) {
  const m = a.mount; if (a.data?.seat !== undefined) return a.data.seat;
  if (!m || m.socket || !m.on || isActor(m.on)) return 0;
  if (a.base === 'broom_ride') return m.off?.[1] < 0 ? -m.off[1] : 0; // hung below the handle: sit on it
  if (!/^ride/.test(a.base || '') || m.on.invisible) return 0;
  const S = f.mnt ||= {};
  if (S.m !== m) { S.m = m; S.lift = 0; S.tries = 0; }
  if (S.tries < 600 && (S.tries++ % 10 === 0)) { // find the saddle on the prop's own surface (models may load late)
    const obj = ctx.V?.props?.get(m.on.id)?.obj;
    if (obj) {
      const H = a.height || 1.8; obj.updateMatrixWorld(true);
      ray.set(v.set(a.pos[0], a.pos[1] + H * 0.45, a.pos[2]), down); ray.far = H * 0.45;
      const hit = ray.intersectObject(obj, true).find(h => h.object.visible && h.object.isMesh);
      if (hit) { S.lift = Math.max(0, hit.point.y - a.pos[1] - 0.03); S.tries = 1e9; }
    }
  }
  return S.lift;
}

// Move a rider or carried figure from its simulated offset onto the host's body.
export function settle(f, a, ctx) {
  const m = a.mount; f.carryKind = m ? carryKind(a) : null;
  if (!m || m.socket || !isActor(m.on) || !m.off) return;
  const H = figOf(ctx, m.on); if (!H) return;
  const [r, u, fw] = m.off, k = H.root.scale.x || 1;
  if (/^ride/.test(a.base || '') && H.rig.kind !== 'biped' && H.model.sockets.seat) {
    // extra passengers keep their spacing from whoever holds the seat
    let ref = null; for (const o of ctx.g?.actors?.values() || []) if (o !== a && o.mount?.on === m.on && o.mount.socket === 'seat') { ref = o.mount.off; break; }
    const s = H.model.sockets.seat.p, z = s[2] + (ref ? (fw - ref[2]) / k : fw / k), x = -(r - (ref ? ref[0] : 0)) / k;
    const b = backAt(H.model, z); if (!b) return;
    H.S.point(b.bone, v.set(x, b.y - (H.info.depth || 0.2) * 0.05, z), w); H.inner.localToWorld(w); f.root.position.copy(w);
    return;
  }
  const kind = f.carryKind;
  if (kind === 'front' && H.sockets.carry) {
    H.sockets.carry.getWorldPosition(w);
    // big loads sit a little further out so they clear the carrier's chest
    const big = (a.height || 1) > (m.on.height || 1.8) * 0.5, out = f.rig.kind === 'biped' ? (f.info.backD || 0.1) * 0.6 : (f.info.girth || 0.2) * 0.5;
    v.set(0, big ? -0.02 * H.info.height : 0, out * (f.root.scale.x || 1) / k).multiplyScalar(k).applyQuaternion(H.root.quaternion); f.root.position.copy(w).add(v);
  } else if (kind === 'over' && H.sockets.carry && H.rig.carryW > 0.5) {
    H.sockets.carry.getWorldPosition(w); if (w.distanceTo(f.root.position) < 0.4 * (m.on.height || 1.8)) f.root.position.copy(w);
  } else if (kind === 'shoulder' && H.rig.kind === 'biped') {
    const d = H.rig.side[r > 0 ? 'R' : 'L']; if (!d.arm.ok) return;
    w.copy(H.S.wp[d.arm.a]); w.x *= 0.85; w.y += H.info.height * 0.05; H.inner.localToWorld(w); f.root.position.copy(w);
  }
}

// Before solving: a carrier's arms go around whatever is attached to them.
export function bearLoad(f, P, a, ctx, dt, base) {
  const R = f.rig; if (R.kind !== 'biped' || !ctx.g?.actors) return;
  const L = f.load ||= { t: 0, front: null, over: null, L: null, R: null, w: 0, wL: 0, wR: 0 };
  if ((L.t -= dt) <= 0 || f.age < 0.05) {
    L.t = 0.15; const fr = L.front, ov = L.over; L.front = L.over = L.L = L.R = null;
    for (const o of ctx.g.actors.values()) {
      if (o.mount?.on !== a || o.visible === false) continue;
      const kind = carryKind(o);
      if (kind === 'front') L.front = o; else if (kind === 'over') L.over = o;
      else if (kind === 'shoulder' || kind === 'side') { const s = o.mount.off[0] > 0 ? 'R' : 'L'; L[s] = o; L['k' + s] = kind; }
    }
    if (L.front || L.over) L.mode = L.over ? 'over' : 'front'; else if (!(fr || ov) && L.w < 0.01) L.mode = null;
  }
  const k = 1 - Math.exp(-(f.age < 0.05 ? 100 : 10 * dt)), loose = LOOSE.test(base);
  L.w += ((loose && (L.front || L.over) ? 1 : 0) - L.w) * k;
  if (L.w > 0.01 && L.mode) {
    const T = f.loco; T.set(P);
    if (L.front) L.big = (L.front.height || 1) > (a.height || 1.8) * 0.5;
    if (L.mode === 'over') carryOver(T, R);
    else if (L.big) for (const s of ['L', 'R']) { const p = R.at(s, 'mid', 0.45, -0.62, 0.5 - R.wide * 0.2); arm(T, s, p[0], p[1], p[2]); T[SIDE[s].aw] = 1; pole(T, s, 0.6, -1, -0.3); grip(T, s, 0.6); wrist(T, s, 0, -1.2); }
    else if (!HOLDING.test(base)) carryArms(T, R);
    if (L.mode === 'over' || L.big || !HOLDING.test(base)) { blendMask(P, T, L.w, ARM.L); blendMask(P, T, L.w, ARM.R); }
  }
  for (const s of ['L', 'R']) {
    const key = 'w' + s; L[key] += ((loose && L[s] ? 1 : 0) - L[key]) * k;
    if (L[key] < 0.01) continue;
    const T = f.loco; T.set(P);
    if (L['k' + s] === 'shoulder') { arm(T, s, 0.05, -0.05, 0.45); pole(T, s, 0.6, -1, 0.2); wrist(T, s, 0.4, 0); }
    else { arm(T, s, 0.42, -0.62, 0.3); pole(T, s, 1, 0.2, -0.6); wrist(T, s, 0.5, 0); }
    grip(T, s, 0.6); T[SIDE[s].aw] = 1;
    blendMask(P, T, L[key], ARM[s]);
    P[C.sz] += (s === 'L' ? 1 : -1) * 0.05 * L[key];
  }
}
