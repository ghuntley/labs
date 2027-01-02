// Nudges directed shots onto the faces that are really drawn. The director frames by expected
// proportions; bodies and poses vary, so the rendered camera takes up the difference.
// Only the rendered camera moves. The simulation never sees it.
import { viewFov } from '../../../core/layout.js';
import { room } from '../lib/director.js';

export function fit(V, g) {
  const T = V.THREE, cam = V.R.camera, A = new T.Vector3(), B = new T.Vector3(), look = new T.Vector3(), q = new T.Quaternion(), q0 = new T.Quaternion(), m = new T.Matrix4();
  let shot = null, cur = [0, 0, 0], want = [0, 0, 0], zoom = 1, age = 0, cuts = -1;

  const real = (a, fig) => {
    const b = fig.bones || {};
    if (b.eye_l && b.eye_r) { b.eye_l.getWorldPosition(A); b.eye_r.getWorldPosition(B); return A.lerp(B, 0.5); }
    if (!b.head) return null;
    b.head.getWorldPosition(A);
    if (fig.rig === 'biped') A.y += fig.height * 0.045 * fig.root.scale.y;
    return A;
  };

  return (dt, rdt) => {
    const c = g.cam, s = c.mode === 'shot' ? c.shotState : null;
    if (!s?.fit) { shot = null; return; }
    // Someone else is steering the lens.
    if (Math.abs(cam.position.x - c.pos[0]) > 0.5 || Math.abs(cam.position.z - c.pos[2]) > 0.5) return;
    const fresh = s !== shot || c.cuts !== cuts;
    if (fresh) { shot = s; cuts = c.cuts; age = 0; } else age += rdt;

    const d = [0, 0, 0]; let n = 0, z = 1, face = 0.4, loose = false;
    for (const f of s.fit) {
      const fig = !f.a.gone && f.a.visible && V.fig(f.a);
      if (!fig || fig.rig === 'custom') continue;
      fig.root.updateMatrixWorld(true);
      const p = real(f.a, fig); if (!p) continue;
      const e = f.at();
      d[0] += p.x - e[0]; d[1] += p.y - e[1]; d[2] += p.z - e[2]; n++;
      face = f.face; loose ||= f.loose;
      const fs = fig.body?.faceSize;
      if (fs && s.fit.length === 1) z = Math.min(1.5, Math.max(0.85, (fs * fig.root.scale.y) / f.face));
    }
    if (!n) return;
    for (let i = 0; i < 3; i++) d[i] /= n;
    const lim = Math.max(0.6, face * 3), len = Math.hypot(...d);
    if (len > lim) for (let i = 0; i < 3; i++) d[i] *= lim / len;
    // Standing bodies keep the composed frame unless they differ clearly; posed ones are followed.
    const dead = loose ? 0 : face * 0.22;
    if (len < dead) d[0] = d[1] = d[2] = 0;
    else if (!loose) { d[0] *= 0.6; d[2] *= 0.6; }
    if (Math.abs(z - 1) < 0.2) z = 1;
    if (fresh || age < 0.12) { cur = [...d]; want = [...d]; zoom = z; }
    else {
      if (Math.hypot(d[0] - want[0], d[1] - want[1], d[2] - want[2]) > face * 0.35) want = [...d];
      const k = 1 - Math.exp(-3 * rdt); for (let i = 0; i < 3; i++) cur[i] += (want[i] - cur[i]) * k;
    }
    if (zoom === 1 && Math.hypot(...cur) < 1e-3) return;

    // Keep the shake the view applied.
    look.set(c.look[0], c.look[1], c.look[2]);
    m.lookAt(A.set(c.pos[0], c.pos[1], c.pos[2]), look, cam.up); q0.setFromRotationMatrix(m).invert(); q.copy(cam.quaternion).premultiply(q0);
    const L = [c.look[0] + cur[0], c.look[1] + cur[1], c.look[2] + cur[2]];
    let P = [c.pos[0] + cur[0], c.pos[1] + cur[1], c.pos[2] + cur[2]];
    const gr = g.world.ground(P[0], L[1], P[2], 0.3); if (gr && P[1] < gr.y + 0.2 && c.pos[1] >= gr.y + 0.2) P[1] = gr.y + 0.2;
    const D = Math.hypot(P[0] - L[0], P[1] - L[1], P[2] - L[2]), free = room(g, L, P);
    if (free < D - 0.01 && room(g, c.look, c.pos) >= D - 0.01) { const k = Math.max(0.5, free / D); P = L.map((v, i) => v + (P[i] - v) * k); }
    cam.position.set(P[0], P[1], P[2]); cam.lookAt(look.set(L[0], L[1], L[2])); cam.quaternion.multiply(q);
    if (zoom !== 1) { const fov = viewFov(c.fov, cam.aspect); cam.fov = (Math.atan(Math.tan((fov * Math.PI) / 360) * zoom) * 360) / Math.PI; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  };
}
