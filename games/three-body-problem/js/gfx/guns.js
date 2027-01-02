// Guns held in both hands. The gun is placed in the holder's own space and both hands close on it.
// Gun space: +z along the barrel, +y up, +x to the holder's left.
import * as THREE from './three.js';
import { grip, turn, arm, setRot } from './actors.js';
import { clamp, damp, lerp } from '../util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V(), _f = V(), _p = V(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

// Each hand: where the palm closes, the way the fingers point and the way the palm faces.
export const GUNS = {
  pistol: {
    scale: 1.1, muzzle: [0, 0.077, 0.16],
    R: { at: [0.004, 0.012, 0.012], f: [0.1, -0.28, 1], p: [1, 0, -0.1], k: 1.2 },
    L: { at: [0.004, -0.012, 0.018], f: [-0.3, -0.5, 0.85], p: [-1, 0.3, -0.1], k: 1.1 },
  },
  raygun: {
    scale: 0.56, muzzle: [0, 0.06, 1.15], long: true,
    R: { at: [0.006, -0.07, -0.04], f: [0.1, -0.28, 1], p: [1, 0, -0.1], k: 1.2 },
    L: { at: [0.01, 0.0, 0.27], f: [-0.85, 0.1, 0.5], p: [-0.2, 1, 0], k: 0.8 },
  },
};

export function mountGun(a, w, m) {
  const G = GUNS[w]; m.scale.setScalar(G.scale); m.rotation.set(0, 0, 0); m.position.set(0, 0, 0);
  a.inner.add(m);
  a.gun = { G, m, up: 0, w: 0, kick: 0, pitch: 0, yaw: 0, pitchT: 0, yawT: 0, aim: false, fresh: true, at: V(), q: new THREE.Quaternion() };
  a.mod = stance;
}
export function dropGun(a) {
  if (!a.gun) return;
  a.gun.m.removeFromParent(); a.gun = null; a.ik = null; if (a.mod === stance) a.mod = null;
}

// Shoulders square to the target; a long gun turns the left shoulder forward.
function stance(P, A) {
  const g = A.gun; if (!g || g.w < 0.01) return;
  const k = g.w, up = g.up;
  if (g.G.long) {
    const tw = lerp(-0.3, -0.4, up) * k;
    turn(P, 'chest', 0, 1, 0, tw * 0.5, true); turn(P, 'upper', 0, 1, 0, tw * 0.5, true);
    turn(P, 'neck', 0, 1, 0, -tw * 0.5, true); turn(P, 'head', 0, 1, 0, -tw * 0.5, true);
    turn(P, 'chest', 1, 0, 0, 0.08 * up * k, true); turn(P, 'head', 1, 0, 0, 0.1 * up * k);
  } else if (up > 0.01) {
    const tw = g.yaw * 0.7 * up * k;
    turn(P, 'spine', 0, 1, 0, tw * 0.4, true); turn(P, 'chest', 0, 1, 0, tw * 0.6, true);
    turn(P, 'chest', 1, 0, 0, 0.06 * up * k, true); turn(P, 'neck', 1, 0, 0, -0.04 * up * k);
  }
  if (k > 0.5) {
    // a sensible starting bend for the reach to refine
    arm(P, 'R', 1.0, 0.7, 1.2); arm(P, 'L', 1.0, 0.7, 1.2);
    if (g.G.long) setRot(P, 'clavL', 0, -0.2);
    grip(P, 'R', g.G.R.k); grip(P, 'L', g.G.L.k);
  }
}

function hand(a, s, H, g, pole) {
  const G = g.G;
  _c.set(...H.at).multiplyScalar(G.scale).applyQuaternion(g.q).add(g.at);
  _f.set(...H.f).applyQuaternion(g.q); _p.set(...H.p).applyQuaternion(g.q);
  const t = a.grasp(s, _c, _f, _p, pole); t.w = g.w; a.reach(s, t);
}

// Call after the body has been posed. `on` false lets the arms go back to whatever else they are doing.
export function holdGun(a, dt, on = true) {
  const g = a.gun; if (!g) return;
  const G = g.G;
  if (g.fresh) { g.up = g.aim ? 1 : 0; g.w = on ? 1 : 0; g.pitch = g.pitchT; g.yaw = g.yawT; }
  g.up = damp(g.up, g.aim ? 1 : 0, 10, dt); g.w = damp(g.w, on ? 1 : 0, 12, dt); g.kick = damp(g.kick, 0, 14, dt);
  g.pitch = damp(g.pitch, g.pitchT, 8, dt); g.yaw = damp(g.yaw, g.yawT, 8, dt);
  g.m.visible = g.w > 0.3;
  if (g.w < 0.01) { if (a.ik) a.ik = null; return; }
  if (!a.mod) a.mod = stance;
  if (g.fresh) { g.fresh = false; a.update(0); }
  a.root.updateMatrixWorld(true);
  const R = a.inner.worldToLocal(a.bone('uaR').getWorldPosition(_a)), L = a.inner.worldToLocal(a.bone('uaL').getWorldPosition(_b));
  const reach = a.bone('faR').position.length() + a.bone('handR').position.length();
  const mid = V().addVectors(R, L).multiplyScalar(0.5), br = Math.sin(a.t * 1.6) * 0.004;
  const up = g.up * g.up * (3 - 2 * g.up), kick = g.kick;
  let pitch, yaw, roll = 0;
  if (G.long) {
    // aimed: stock at the right shoulder. carried: across the body, muzzle down and to the left
    const hi = V(R.x + 0.08, R.y - 0.06, R.z + 0.28 - kick * 0.05), lo = V(mid.x - 0.07, mid.y - 0.34, mid.z + 0.21);
    g.at.lerpVectors(lo, hi, up);
    pitch = lerp(-0.55, g.pitch + kick * 0.12, up); yaw = lerp(0.8, g.yaw + 0.06, up); roll = lerp(-0.35, 0, up);
  } else {
    const d = reach * 0.95 - kick * 0.05, cp = Math.cos(g.pitch);
    const hi = V(mid.x - 0.03 + Math.sin(g.yaw) * d * cp, mid.y - 0.05 + Math.sin(g.pitch) * d + kick * 0.02, mid.z + Math.cos(g.yaw) * d * cp);
    const lo = V(mid.x - 0.03, mid.y - 0.36, mid.z + 0.34);
    g.at.lerpVectors(lo, hi, up);
    pitch = lerp(-0.7, g.pitch + kick * 0.35, up); yaw = lerp(0.05, g.yaw, up);
  }
  g.at.y += br;
  g.q.setFromEuler(_e.set(-pitch, yaw, roll, 'YXZ'));
  g.m.position.copy(g.at); g.m.quaternion.copy(g.q);
  hand(a, 'R', G.R, g, G.long ? [-1, -0.8, -0.3] : [-0.6, -1, -0.2]);
  hand(a, 'L', G.L, g, G.long ? [0.3, -1, 0] : [0.6, -1, -0.2]);
}

// World position of the muzzle, or null.
export function muzzle(a, out = V()) {
  const g = a?.gun; if (!g || !g.m.visible) return null;
  g.m.updateWorldMatrix(true, false);
  return g.m.localToWorld(out.set(...g.G.muzzle));
}

// Point the barrel at a world position.
export function aimGun(a, x, y, z) {
  const g = a.gun; if (!g) return;
  a.root.updateMatrixWorld(true);
  const t = a.inner.worldToLocal(_c.set(x, y, z)), h = a.def.leg * 1.5;
  const lim = g.G.long ? 0.5 : 1.3; g.yawT = clamp(Math.atan2(t.x, t.z), -lim, lim); g.pitchT = clamp(Math.atan2(t.y - h, Math.hypot(t.x, t.z)), -0.6, 0.7);
}
