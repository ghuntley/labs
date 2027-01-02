// Settles framed shots onto the faces actually drawn. The simulation frames by rough proportions;
// real bodies and poses differ, so the rendered camera takes up the difference.
import * as THREE from '../vendor/three.module.min.js';
import { clamp } from '../core/math.js';

// How much of the correction each kind of shot takes, and the least frame height in face sizes.
const KIND = { ecu: [1, 0.95], close: [1, 1.45], medium: [0.85, 2.3], ots: [0.9, 2.2], low: [0.7, 2.2], high: [0.6, 0], two: [0.7, 0], full: [0.4, 0], wide: [0, 0], track: [0.7, 0] };
const RESTLESS = /jump|leap|flip|roll|twirl|spin|cartwheel|vault|dive|transform|pounce|zapped|tantrum|celebrat|cheer|rear|buck/;

export function createReframe() {
  const cur = new THREE.Vector3(), want = new THREE.Vector3(), prev = new THREE.Vector3(), d = new THREE.Vector3(), look = new THREE.Vector3(), dir = new THREE.Vector3();
  let shot = null, age = 0, zoom = 1, from = 1;

  return function reframe(V, g, rdt, cut) {
    const c = g.cam, s = c.mode === 'shot' ? c.shotState : null, F = s && !s.fit && s.faces, cam = V.camera;
    const fresh = s !== shot;
    if (fresh) { prev.copy(cur); from = zoom; shot = s; age = 0; } else age += rdt;
    let goalZoom = 1;
    d.set(0, 0, 0);
    if (F && F.list.length) {
      const [share, room] = KIND[F.kind] || KIND.medium; let n = 0, H = 0;
      for (const f of F.list) {
        const a = f.a, e = V.figs.get(a), eyes = e?.an?.eyes;
        if (!eyes || a.gone || !a.visible) continue;
        const x = F.live ? a.eye : [a.pos[0] + f.eye[0], a.pos[1] + f.eye[1], a.pos[2] + f.eye[2]];
        // Passing acrobatics shouldn't drag the camera about.
        const busy = a.move && !a.move.hold && RESTLESS.test(a.move.name);
        if (busy && !fresh && age > 0.1) { n = -1; break; }
        d.x += eyes[0] - x[0]; d.y += eyes[1] - x[1]; d.z += eyes[2] - x[2]; n++; H = Math.max(H, a.height);
        const face = (e.fig.body?.faceSize || 0) * e.fig.root.scale.x;
        if (room && face && F.list.length === 1 && !a.data.frame) {
          const seen = 2 * c.focus * Math.tan((c.fov * Math.PI) / 360);
          goalZoom = clamp((face * room) / Math.max(seen, 1e-3), 1, 1.7);
        }
      }
      if (n > 0) {
        d.multiplyScalar(1 / n);
        if (F.kind === 'track' && c.focus > H * 4) d.set(0, 0, 0);
        d.clampLength(0, H * 1.1).multiplyScalar(share);
        // Small differences are left alone once the shot is running.
        if (fresh || age < 0.15 || d.distanceTo(want) > H * 0.04) want.copy(d);
      } else if (n === 0 || fresh) want.set(0, 0, 0);
    } else want.set(0, 0, 0);
    if (fresh || cut || age < 0.15) { cur.copy(want); zoom = goalZoom; }
    else cur.lerp(want, 1 - Math.exp(-2.5 * rdt));

    // Ease across blended cuts.
    const b = c.blendState, u = b ? clamp(b.t / b.dur) : 1, off = u < 1 ? d.lerpVectors(prev, cur, u) : d.copy(cur), z = u < 1 ? from + (zoom - from) * u : zoom;
    if (off.lengthSq() < 1e-8 && Math.abs(z - 1) < 1e-3) return c.focus;
    look.fromArray(c.look).add(off);
    if (F?.kind === 'ots' || F?.kind === 'track') cam.position.addScaledVector(off, F.kind === 'ots' ? 0.3 : 0.5); else cam.position.add(off);
    dir.subVectors(cam.position, look); let L = dir.length();
    if (z > 1.001 && L > 1e-3) {
      dir.divideScalar(L);
      const hit = g.world.ray(look.toArray(), dir.toArray(), L * z + 0.2, 'cam'), L2 = hit ? Math.max(L, hit.t - 0.15) : L * z;
      cam.position.copy(look).addScaledVector(dir, L2);
      if (L2 < L * z * 0.98) { cam.fov = (Math.atan((Math.tan((cam.fov * Math.PI) / 360) * L * z) / L2) * 360) / Math.PI; cam.updateProjectionMatrix(); V.refov = true; }
      L = L2;
    }
    const gr = g.world.ground(cam.position.x, look.y, cam.position.z, 0.2);
    if (gr && cam.position.y < gr.y + 0.15 && c.pos[1] >= gr.y) cam.position.y = gr.y + 0.15;
    // Keep roll and shake.
    M.lookAt(P.fromArray(c.pos), T.fromArray(c.look), cam.up); Q1.copy(cam.quaternion).premultiply(Q0.setFromRotationMatrix(M).invert());
    cam.lookAt(look); cam.quaternion.multiply(Q1);
    cam.updateMatrixWorld();
    return c.focusAt ?? L;
  };
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), T = new THREE.Vector3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion();
