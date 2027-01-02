// Holds focus on the eyes of whoever a staged shot is aimed at. Cameras focus on where an actor
// is reckoned to stand; the drawn face may lean out of that plane, and a fixed focus drifts off
// during a push in. A band around the eyes stays sharp, so that nose and ears hold together.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// How far a focus at `focus` belongs to a face whose eyes are drawn at depth `z` and reckoned at `e`.
// 1 = it was meant for this face.
export function belongs(focus, z, e = z) {
  const d = Math.min(Math.abs(focus - z), Math.abs(focus - e)), reach = TUNE.focusReachM + focus * TUNE.focusReachK;
  return 1 - smooth(reach, reach * 1.8, d);
}

// faces: [{z, e, span, w}]. Returns {focus, near, far}: the plane to use and the metres kept
// sharp in front of and behind it.
export function pullFocus(focus, faces, out = {}) {
  out.focus = focus; out.near = out.far = 0; out.on = null;
  let best = null, bs = 0;
  for (const f of faces) {
    const k = belongs(focus, f.z, f.e) * (1 - smooth(TUNE.focusSpanM * 0.7, TUNE.focusSpanM, f.span));
    f.k = k;
    const s = k * (f.w ?? 1) / (0.1 + Math.abs(focus - f.z));
    if (k > 0 && s > bs) { bs = s; best = f; }
  }
  if (!best) return out;
  const k = best.k;
  out.focus = focus + (best.z - focus) * k; out.on = best;
  let lo = best.z - TUNE.focusFrontM, hi = best.z + TUNE.focusBackM;
  // others the same plane was holding stay inside it
  for (const f of faces) if (f !== best && f.k > 0.5 && Math.abs(f.z - best.z) < TUNE.focusGroupM) { lo = Math.min(lo, f.z - TUNE.focusFrontM); hi = Math.max(hi, f.z + TUNE.focusBackM); }
  out.near = Math.max(0, out.focus - lo) * k; out.far = Math.max(0, hi - out.focus) * k;
  return out;
}

export function createFocus(R) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), fwd = new THREE.Vector3(), to = new THREE.Vector3();
  const faces = [], pool = [], out = { focus: 5, near: 0, far: 0, on: null };
  let off = 0, near = 0, far = 0, held = false;
  let M = null;
  const zOf = (x, y, z) => -(M[2] * x + M[6] * y + M[10] * z + M[14]);

  // f: {focus, aperture, g, figs, cut, rdt, camera, subject}
  return f => {
    const C = f.g?.cam, cam = f.camera;
    if (!(f.aperture > 0.02) || !C || C.mode === 'follow' || !f.figs || typeof f.figs[Symbol.iterator] !== 'function' || R.debug?.nofocus || !TUNE.focusOnEyes || f.off) { held = false; out.focus = f.focus; out.near = out.far = 0; out.on = null; return out; }
    M = cam.matrixWorldInverse.elements;
    const e = cam.projectionMatrix.elements, named = C.subject || C.s?.track || C.custom?.cine?.a || null;
    faces.length = 0;
    for (const [act, ent] of f.figs) {
      const fig = ent?.fig || ent, B = fig?.bones;
      if (!B?.head || !fig.root?.visible || !fig.root.parent || fig.disposed || act?.visible === false) continue;
      if (B.eyeL && B.eyeR) { B.eyeL.getWorldPosition(a); B.eyeR.getWorldPosition(b); a.lerp(b, 0.5); }
      else { B.head.getWorldPosition(a); a.y += 0.08; }
      const z = zOf(a.x, a.y, a.z); if (z < 0.15) continue;
      const span = (2 * z) / e[5]; if (span > TUNE.focusSpanM) continue;
      const ez = act?.eye ? zOf(act.eye[0], act.eye[1], act.eye[2]) : z;
      if (belongs(f.focus, z, ez) <= 0) continue;
      b.copy(a).project(cam); if (Math.abs(b.x) > 1.05 || Math.abs(b.y) > 1.1) continue;
      fwd.set(0, 0, 1).transformDirection(B.head.matrixWorld);
      const facing = fwd.dot(to.subVectors(cam.position, a).normalize());
      const d = act?.data || {};
      let w = 1;
      if (act && act === named) w *= 4;
      if (act && act === f.subject) w *= 2;
      if (act?.speaking) w *= 1.5;
      if (facing < -0.3) w *= 0.3;
      if (d.extra || d.ped || d.lod !== undefined) w *= 0.4;
      const o = pool[faces.length] ||= {};
      o.z = z; o.e = ez; o.span = span; o.w = w; o.act = act; faces.push(o);
    }
    pullFocus(f.focus, faces, out);
    const want = out.focus - f.focus;
    if (f.cut || !held) { off = want; near = out.near; far = out.far; }
    else if (f.rdt > 0) { const k = 1 - Math.exp(-f.rdt * TUNE.focusFollowPerSec); off += (want - off) * k; near += (out.near - near) * k; far += (out.far - far) * k; }
    held = true;
    out.focus = Math.max(0.1, f.focus + off); out.near = near; out.far = far;
    return out;
  };
}
