// Cinematic cameras for the title screen and trailer capture.
import * as THREE from './gfx/three.js';

const A = new THREE.Vector3(), B = new THREE.Vector3();
// Where the subject is and which way it faces (unit x, z).
function subject(V) {
  const g = V.g, v = V.v;
  if (g.track) { const p = v.me.root.position, h = g.track.at(g.me.s).h; return { x: p.x, y: p.y, z: p.z, fx: Math.sin(h), fz: -Math.cos(h), size: Math.max(g.kind === 'skate' ? 0.75 : 0.9, g.me.hl / 2.2) }; }
  if (g.me) { let x = g.me.x, z = g.me.z; if (g.mode === 'duel' && g.tgt) { x = (x + g.tgt.x) / 2; z = (z + g.tgt.z) / 2; } return { x, y: 0, z, fx: Math.sin(g.me.a), fz: Math.cos(g.me.a), size: 0.8 }; }
  const m = v.mid || A.set(0, 0, 0); return { x: m.x, y: 0, z: m.z, fx: 0, fz: -1, size: 0.8 };
}

const SHOTS = { drift: { a0: 2.2, spin: 0.07, d: 9, h: 1.8, look: 1, fov: 48, swing: 1.4 }, orbit: { a0: 0.6, spin: 0.3, d: 7, h: 1.8, look: 1.1, fov: 45 }, low: { a0: 2.6, spin: 0.08, d: 6, h: 0.5, look: 1, fov: 50 }, chase: { a0: 0.25, spin: 0, d: 6, h: 1.6, look: 1.2, fov: 60 }, crane: { a0: 0.4, spin: 0.1, d: 10, h: 2, rise: 2.5, look: 1, fov: 50 }, pass: { ahead: 60, side: 6, h: 1, look: 1, fov: 40 } };
// o: a0 angle (0 = behind, PI = in front), spin rad/s, d distance, h height, look height, fov, push m/s, rise m/s, side offset
export function shot(kind, o = {}) {
  let t = 0, fixed = null, yaw = null;
  const P = { ...SHOTS.orbit, ...SHOTS[kind], ...o };
  return (V, dt) => {
    t += dt; const s = subject(V), g = V.g, k = P.abs ? 1 : s.size;
    if (kind === 'fixed') { V.camPos.set(...P.from); if (P.to) V.camPos.lerp(B.set(...P.to), Math.min(1, t / (P.dur || 4))); if (P.at) { V.camLook.set(...P.at); if (P.at2) V.camLook.lerp(B.set(...P.at2), Math.min(1, t / (P.dur || 4))); } else V.camLook.set(s.x, s.y + (P.look ?? 1), s.z); V.fov = P.fov || 45; return; }
    if (kind === 'pass' && g.track) {
      if (!fixed) { const q = g.track.at(g.me.s + P.ahead, g.me.x + P.side); fixed = new THREE.Vector3(q.x, P.h + (g.kind === 'fly' ? g.me.y : 0), q.z); }
      V.camPos.copy(fixed); V.camLook.set(s.x, s.y + P.look * k, s.z); V.fov = P.fov; return;
    }
    const face = Math.atan2(s.fx, s.fz);
    if (yaw === null || g.track) yaw = face; else if (!P.lock) { let d = face - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * 1.5); }
    const a = yaw + Math.PI + (P.swing ? P.a0 + Math.sin(t * P.spin) * P.swing : P.a0 + t * P.spin);
    const d = Math.max(1, (P.d - (P.push || 0) * t) * k), h = (P.h + (P.rise || 0) * t) * (P.abs ? 1 : Math.sqrt(k));
    V.camPos.set(s.x + Math.sin(a) * d, s.y + h, s.z + Math.cos(a) * d);
    V.camLook.set(s.x + s.fx * (P.lead || 0), s.y + P.look * k, s.z + s.fz * (P.lead || 0));
    if (P.shift) { // slide the subject off centre
      B.subVectors(V.camLook, V.camPos).cross(A.set(0, 1, 0)).normalize().multiplyScalar(P.shift * d); V.camLook.add(B);
    }
    if (kind === 'drift') { const wide = V.R.cam.aspect > 1; if (wide) { B.subVectors(V.camLook, V.camPos).cross(A.set(0, 1, 0)).normalize().multiplyScalar(-0.28 * d); V.camLook.add(B); } else V.camLook.y -= d * 0.3; }
    V.v.clampCam?.(V.camPos);
    V.fov = P.fov; V.roll = P.roll || 0;
  };
}
