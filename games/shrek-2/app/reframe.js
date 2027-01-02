// Settles framed shots onto the faces actually drawn. The simulation frames by rough proportions;
// real bodies and poses differ, so the rendered camera takes up the difference.
import * as THREE from '../vendor/three.module.min.js';
import { clamp } from '../core/math.js';
import { room } from '../core/director.js';

// How much of the correction each kind of shot takes, and the least frame height in face sizes.
const KIND = { ecu: [1, 0.95], close: [1, 1.45], medium: [0.85, 2.3], ots: [0.9, 2.2], low: [0.7, 2.2], high: [0.6, 0], two: [0.7, 0], full: [0.4, 0], wide: [0, 0], track: [0.7, 0] };
const RESTLESS = /jump|leap|flip|roll|twirl|spin|cartwheel|vault|dive|transform|pounce|zapped|tantrum|celebrat|cheer|rear|buck/;

// Bodies may still be leaving the pose they held at the cut.
const SETTLE = 0.8;

export function createReframe() {
  const cur = new THREE.Vector3(), want = new THREE.Vector3(), prev = new THREE.Vector3(), d = new THREE.Vector3(), look = new THREE.Vector3(), dir = new THREE.Vector3();
  let shot = null, age = 0, zoom = 1, from = 1, lens = 1, lensFrom = 1;

  const pan = createPan(), shoulder = createShoulder();
  return function reframe(V, g, rdt, cut) {
    const focus = settle(V, g, rdt, cut);
    shoulder(V, g, rdt, cut);
    pan(V, g, rdt, cut);
    return focus;
  };

  function settle(V, g, rdt, cut) {
    const c = g.cam, s = c.mode === 'shot' ? c.shotState : null, F = s && s.faces, cam = V.camera;
    const fresh = s !== shot;
    if (fresh) { prev.copy(cur); from = zoom; lensFrom = lens; shot = s; age = 0; } else age += rdt;
    let goalZoom = 1, goalLens = 1;
    d.set(0, 0, 0);
    if (F && F.list.length) {
      // A rider on something huge goes wherever its shoulder goes.
      const r0 = F.list[0].a, carried = F.list.length === 1 && r0.mount?.on?.height > r0.height * 5;
      const [share, need] = carried ? [1, 0] : F.fit ? [1, 0] : KIND[F.kind] || KIND.medium; let n = 0, H = 0, face = 0.4, loose = false;
      for (const f of F.list) {
        const a = f.a, e = V.figs.get(a), eyes = drawnEyes(e);
        if (!eyes || a.gone || !a.visible) continue;
        const x = f.at ? f.at() : F.live ? a.eye : carried && f.was ? f.was : [a.pos[0] + f.eye[0], a.pos[1] + f.eye[1], a.pos[2] + f.eye[2]];
        // Passing acrobatics shouldn't drag the camera about.
        const busy = a.move && !a.move.hold && RESTLESS.test(a.move.name);
        if (busy && !fresh && age > 0.1) { n = -1; break; }
        d.x += eyes[0] - x[0]; d.y += eyes[1] - x[1]; d.z += eyes[2] - x[2]; n++; H = Math.max(H, a.height);
        const real = (e.fig.body?.faceSize || 0) * e.fig.root.scale.x;
        if (F.fit) {
          face = f.face; loose ||= f.loose;
          if (real && F.list.length === 1 && e.an) { const z = clamp(real / f.face, 0.85, 1.5); goalLens = Math.abs(z - 1) < 0.2 ? 1 : z; }
        } else if (need && real && e.an && F.list.length === 1 && !a.data.frame) {
          const seen = 2 * c.focus * Math.tan((c.fov * Math.PI) / 360);
          goalZoom = clamp((real * need) / Math.max(seen, 1e-3), 1, 1.7);
        }
      }
      if (n > 0 && carried) { want.copy(d); cur.copy(d); zoom = lens = 1; }
      else if (n > 0 && F.fit) {
        d.multiplyScalar(1 / n);
        const len = d.length(); d.clampLength(0, Math.max(0.6, face * 3, H * 0.5));
        // Standing bodies keep the composed frame unless they differ clearly; posed ones are followed.
        if (!loose) { if (len < face * 0.22) d.set(0, 0, 0); else { d.x *= 0.6; d.z *= 0.6; } }
        if (fresh || age < SETTLE || d.distanceTo(want) > face * 0.35) want.copy(d);
      } else if (n > 0) {
        d.multiplyScalar(1 / n);
        if (F.kind === 'track' && c.focus > H * 4) d.set(0, 0, 0);
        d.clampLength(0, H * 1.1).multiplyScalar(share);
        // Small differences are left alone once the shot is running.
        if (fresh || age < 0.15 || d.distanceTo(want) > H * 0.04) want.copy(d);
      } else if (n === 0 || fresh) want.set(0, 0, 0);
      else goalLens = lens;
    } else want.set(0, 0, 0);
    if (fresh || cut || age < 0.15) { cur.copy(want); zoom = goalZoom; lens = goalLens; }
    else cur.lerp(want, 1 - Math.exp(-(age < SETTLE ? 12 : 2.5) * rdt));

    // Ease across blended cuts.
    const b = c.blendState, u = b ? clamp(b.t / b.dur) : 1, off = u < 1 ? d.lerpVectors(prev, cur, u) : d.copy(cur), z = u < 1 ? from + (zoom - from) * u : zoom, w = u < 1 ? lensFrom + (lens - lensFrom) * u : lens;
    if (off.lengthSq() < 1e-8 && Math.abs(z - 1) < 1e-3 && Math.abs(w - 1) < 1e-3) return c.focus;
    look.fromArray(c.look).add(off);
    if (F?.kind === 'ots' || F?.kind === 'track') cam.position.addScaledVector(off, F.kind === 'ots' ? 0.3 : 0.5); else cam.position.add(off);
    dir.subVectors(cam.position, look); let L = dir.length();
    const widen = k => { cam.fov = (Math.atan(Math.tan((cam.fov * Math.PI) / 360) * k) * 360) / Math.PI; cam.updateProjectionMatrix(); V.refov = true; };
    if (z > 1.001 && L > 1e-3) {
      dir.divideScalar(L);
      const hit = g.world.ray(look.toArray(), dir.toArray(), L * z + 0.2, 'cam'), L2 = hit ? Math.max(L, hit.t - 0.15) : L * z;
      cam.position.copy(look).addScaledVector(dir, L2);
      if (L2 < L * z * 0.98) widen((L * z) / L2);
      L = L2;
    } else if (F?.fit && L > 1e-3) {
      // Don't let the correction push the lens into a wall.
      const free = room(g, look.toArray(), cam.position.toArray());
      if (free < L - 0.01 && room(g, c.look, c.pos) >= L - 0.01) { L = Math.max(L * 0.5, free); cam.position.copy(look).addScaledVector(dir.normalize(), L); }
    }
    if (Math.abs(w - 1) >= 1e-3) widen(w);
    const gr = g.world.ground(cam.position.x, look.y, cam.position.z, 0.2);
    if (gr && cam.position.y < gr.y + 0.15 && c.pos[1] >= gr.y) cam.position.y = gr.y + 0.15;
    // Keep roll and shake.
    M.lookAt(P.fromArray(c.pos), T.fromArray(c.look), cam.up); Q1.copy(cam.quaternion).premultiply(Q0.setFromRotationMatrix(M).invert());
    cam.lookAt(look); cam.quaternion.multiply(Q1);
    cam.updateMatrixWorld();
    return c.focusAt ?? L;
  }
}

// Over-the-shoulder shots: slide the lens sideways until the drawn foreground head sits where it was composed,
// then turn so the speaker keeps their place in the frame.
function createShoulder() {
  let shot = null, age = 0, slide = 0, goal = 0, turn = 0;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  return (V, g, rdt, cut) => {
    const c = g.cam, s = c.mode === 'shot' ? c.shotState : null, O = s?.faces?.over, cam = V.camera;
    if (!O || c.blendState) { shot = null; return; }
    const fresh = s !== shot; if (fresh) { shot = s; age = 0; slide = goal = 0; } else age += rdt;
    const a = s.faces.list[0].a, e = drawnEyes(V.figs.get(a)), f = !O.a.gone && O.a.visible && drawnEyes(V.figs.get(O.a));
    if (!e || !f) return;
    const half = Math.tan((cam.fov * Math.PI) / 360) * cam.aspect, lead = Math.atan(O.lead * half);
    const hx = f[0] - Math.sin(O.a.yaw) * O.back, hz = f[2] - Math.cos(O.a.yaw) * O.back;
    const px = cam.position.x, pz = cam.position.z, v0 = Math.atan2(e[0] - px, e[2] - pz), rx = -Math.cos(v0), rz = Math.sin(v0);
    const edgeAt = k => {
      const x = px + rx * k, z = pz + rz * k, v = Math.atan2(e[0] - x, e[2] - z) + lead, dh = Math.max(0.1, Math.hypot(hx - x, hz - z));
      return Math.tan(clamp(-wrap(v - Math.atan2(hx - x, hz - z)) * O.s - Math.atan(O.r / dh), -1.3, 1.3)) / half;
    };
    if (fresh || age < SETTLE) {
      // Moving toward screen right shifts the foreground head left.
      const lim = O.r * 3; let lo = -lim, hi = lim;
      for (let n = 0; n < 12; n++) { const k = (lo + hi) / 2; if ((edgeAt(k) < O.want) === (O.s > 0)) lo = k; else hi = k; }
      goal = (lo + hi) / 2;
      const to = [px + rx * goal, cam.position.y, pz + rz * goal];
      if (room(g, e, to) < Math.hypot(to[0] - e[0], to[1] - e[1], to[2] - e[2]) - 0.02) goal = 0;
    }
    slide = fresh || cut || age < 0.15 ? goal : slide + (goal - slide) * (1 - Math.exp(-8 * rdt));
    cam.position.x += rx * slide; cam.position.z += rz * slide;
    cam.getWorldDirection(D2);
    const now = Math.atan2(D2.x, D2.z), want = Math.atan2(e[0] - cam.position.x, e[2] - cam.position.z) + lead;
    const t = clamp(wrap(want - now), -0.3, 0.3);
    turn = fresh || cut || age < 0.15 ? t : turn + (t - turn) * (1 - Math.exp(-(age < SETTLE ? 10 : 2) * rdt));
    cam.rotateOnWorldAxis(UP, turn); cam.updateMatrixWorld();
  };
}
const D2 = new THREE.Vector3();

// Authored shots are composed wide. On a tall screen, turn toward a speaker who would fall off the side.
function createPan() {
  let shot = null, cur = 0, goal = 0;
  return (V, g, rdt, cut) => {
    const c = g.cam, s = c.mode === 'shot' ? c.shotState : null, cam = V.camera;
    if (!s || cam.aspect >= 1 || s.faces?.fit || s.attach) { shot = null; cur = goal = 0; return; }
    const fresh = s !== shot; if (fresh) { shot = s; goal = 0; }
    const a = g.line?.body, e = a?.visible && !a.gone && drawnEyes(V.figs.get(a));
    if (e) {
      E2.fromArray(e).applyMatrix4(cam.matrixWorldInverse);
      const z = -E2.z, tan = Math.tan((cam.fov * Math.PI) / 360), half = tan * cam.aspect;
      if (z > 0.05 && Math.abs(E2.y / z) < tan) {
        // Only for speakers the wide frame would have held.
        const wide = (E2.x / z) / ((Math.tan((c.fov * Math.PI) / 360)) * (16 / 9));
        if (Math.abs(wide) < 1.05) {
          const at = Math.atan2(E2.x, z), lim = Math.atan(half) * 0.55, off = at - goal;
          if (Math.abs(off) > lim) goal += off - Math.sign(off) * lim;
        }
      }
    }
    cur = fresh || cut || s.t < 0.1 ? goal : cur + (goal - cur) * (1 - Math.exp(-4 * rdt));
    if (Math.abs(cur) > 1e-4) { cam.rotateOnWorldAxis(UP, -cur); cam.updateMatrixWorld(); }
  };
}
const E2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// Where a figure's eyes are drawn. Creatures that animate themselves are read from their eye bones.
export function drawnEyes(e) {
  if (!e) return null;
  if (e.an) return e.an.eyes;
  const b = e.fig.animate && e.fig.bones; if (!b?.eye_l || !b.eye_r) return null;
  b.eye_l.getWorldPosition(E0); b.eye_r.getWorldPosition(E1);
  const o = (e.eyes ||= [0, 0, 0]); return E0.add(E1).multiplyScalar(0.5).toArray(o);
}
const E0 = new THREE.Vector3(), E1 = new THREE.Vector3();
const M = new THREE.Matrix4(), P = new THREE.Vector3(), T = new THREE.Vector3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion();
