// One planar reflection per frame, rendered from a mirrored camera with an oblique near plane.
import * as THREE from '../../three.gl.js';
import { G } from './glsl.js';
import { target, targetBytes } from './pass.js';

export function createReflections(renderer, ctx) {
  const R = { list: [], rt: null, active: null };
  const cam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), up = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), rot = new THREE.Matrix4(), box = new THREE.Box3(), size = new THREE.Vector3();
  const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  function place(r) {
    if (!r.mesh || r.fixed) return;
    box.setFromObject(r.mesh); if (box.isEmpty()) return;
    box.getCenter(p); box.getSize(size);
    const ax = size.x < size.y && size.x < size.z ? 0 : size.z < size.y ? 2 : 1;
    r.normal = [0, 0, 0]; r.normal[ax] = 1; r.pos = p.toArray(); if (ax === 1) r.pos[1] = box.max.y;
    r.extent = Math.max(size.x, size.y, size.z);
  }
  Object.assign(R, {
    add(d, owner) { const r = { ...d, owner, enabled: true, remove() { const i = R.list.indexOf(r); if (i >= 0) R.list.splice(i, 1); } }; r.dispose = r.remove; place(r); R.list.push(r); return r; },
    clear(owner) { R.list = owner === undefined ? [] : R.list.filter(r => r.owner !== owner); },
    off() { R.active = null; ctx.set(G.REFL1, 0, 0, 0, 0); },
    render(camera, w, h, scale, draw) {
      R.off();
      if (!scale || !R.list.length || !camera.isPerspectiveCamera) return;
      camera.getWorldPosition(eye);
      let best = null, bs = -1e9;
      for (const r of R.list) {
        if (!r.enabled || r.strength <= 0 || (r.mesh && !r.mesh.parent)) continue;
        place(r); n.fromArray(r.normal); p.fromArray(r.pos);
        let d = n.dot(eye) - n.dot(p); r.flip = 1;
        if (d < 0 && r.mesh && !r.fixed && r.normal[1] === 0) { r.flip = -1; d = -d; }
        if (d <= 0.01) continue;
        const s = r.priority * 100 - (r.mesh || r.size ? eye.distanceTo(p) : d);
        if (s > bs) { bs = s; best = r; }
      }
      if (!best) return;
      const rw = Math.max(16, Math.round(w * scale)), rh = Math.max(16, Math.round(h * scale));
      if (!R.rt) R.rt = target(rw, rh, { depth: true, mips: true, name: 'planar' }); else if (R.rt.width !== rw || R.rt.height !== rh) R.rt.setSize(rw, rh);
      n.fromArray(best.normal).multiplyScalar(best.flip); p.fromArray(best.pos);
      const mirror = v => v.addScaledVector(n, -2 * (n.dot(v) - n.dot(p)));
      rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(eye); mirror(look);
      up.set(0, 1, 0).applyMatrix4(rot).reflect(n);
      cam.position.copy(mirror(eye.clone())); cam.up.copy(up); cam.lookAt(look);
      cam.near = camera.near; cam.far = camera.far; cam.layers.mask = camera.layers.mask; cam.updateMatrixWorld();
      cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrix.elements[8] *= -1; // off-centre projections mirror too
      ctx.U.kitReflMat.value.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      plane.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(cam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = cam.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      ctx.U.kitReflTex.value = ctx.blank.black;
      const vis = best.mesh?.visible; if (best.mesh) best.mesh.visible = false;
      try { draw(cam, R.rt); } finally { if (best.mesh) best.mesh.visible = vis; }
      ctx.U.kitReflTex.value = R.rt.texture; R.active = best;
      ctx.set(G.REFL0, n.x, n.y, n.z, -n.dot(p)); ctx.set(G.REFL2, best.stretch ?? 1, best.blur ?? 1);
      ctx.set(G.REFL1, best.strength, best.tolerance, best.distortion, Math.log2(Math.max(rw, rh)));
    },
    bytes: () => targetBytes(R.rt),
    reset() { R.rt = null; },
    dispose() { R.rt?.dispose(); R.rt = null; },
  });
  return R;
}
