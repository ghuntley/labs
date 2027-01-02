// Planar reflections for mirrors, polished floors and water, and local reflection probes.
import * as THREE from '../vendor/three.module.min.js';
import { hook, STATE } from './lighting.js';

export function createReflections(R) {
  const items = []; let rt = null, cur = null;
  const vcam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), n = new THREE.Vector3(), p = new THREE.Vector3(), view = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
  const texM = { value: new THREE.Matrix4() }, tex = { value: blank }, on = { value: 0 };

  // d: { strength, normal, distort, blur, y }
  function add(mesh, d = {}) {
    if (!mesh) return mesh;
    let m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (m?.isMeshStandardMaterial && !d.external) {
      if (STATE.get(m)?.shared) { m = mesh.material = m.clone(); }
      const s = hook(m), prev = s.patch;
      const k = d.strength ?? (m.metalness > .5 ? 1 : .6);
      Object.assign(s.uniforms, { rTex: tex, rMat: texM, rOn: on, rK: { value: new THREE.Vector4(k, d.distort ?? .03, d.blur ?? (m.roughness * 6), 0) } });
      s.key += '|refl';
      s.patch = (sh, r) => {
        prev?.(sh, r);
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform sampler2D rTex; uniform mat4 rMat; uniform float rOn; uniform vec4 rK;\nvoid main() {')
          .replace('#include <lights_fragment_end>', `
          #if defined( RE_IndirectSpecular )
          if (rOn > 0.) {
            vec4 rc = rMat * vec4(gWP, 1.); vec2 ruv = rc.xy / rc.w + (normal.xy - nonPerturbedNormal.xy) * rK.y;
            vec3 rr = textureLod(rTex, ruv, rK.z).rgb;
            radiance = mix(radiance, rr, rK.x);
          }
          #endif
          #include <lights_fragment_end>`);
      };
      m.needsUpdate = true;
    }
    const it = { mesh, d, normal: d.normal ? new THREE.Vector3().fromArray(d.normal).normalize() : null, prio: d.priority || 1 };
    items.push(it);
    mesh.userData.reflection = { remove() { const i = items.indexOf(it); if (i >= 0) items.splice(i, 1); } };
    return mesh;
  }

  const box = new THREE.Box3(), sph = new THREE.Sphere(), fr = new THREE.Frustum(), pm = new THREE.Matrix4();
  function frame(it) {
    const m = it.mesh; m.updateWorldMatrix(true, false);
    if (it.d.y !== undefined) { p.set(R.camera.position.x, it.d.y, R.camera.position.z); n.set(0, 1, 0); return; }
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    sph.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld); p.copy(sph.center);
    if (it.normal) n.copy(it.normal);
    else { const N = m.geometry.attributes.normal; n.set(N.getX(0), N.getY(0), N.getZ(0)).transformDirection(m.matrixWorld); }
  }
  const shown = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === R.scene) return true; } return false; };

  function render(w, h, before, after) {
    on.value = 0; cur = null; tex.value = blank;
    if (!items.length || R.q.level < 2) return;
    const cam = R.camera; fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let best = -1;
    for (const it of items) {
      if (!shown(it.mesh) || (it.d.min ?? 2) > R.q.level) continue;
      frame(it);
      if (view.subVectors(cam.position, p).dot(n) <= 0) continue;
      let sc = it.prio;
      if (it.d.y === undefined) { if (!fr.intersectsSphere(sph)) continue; sc *= sph.radius / (1 + sph.center.distanceTo(cam.position)); } else sc *= it.d.weight?.() ?? .5;
      if (sc > best) { best = sc; cur = it; }
    }
    if (!cur || best <= 0) return;
    frame(cur);
    const k = R.q.level >= 4 ? .6 : R.q.level >= 3 ? .5 : .35, rw = Math.max(64, (w * k) | 0), rh = Math.max(64, (h * k) | 0);
    if (!rt) rt = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    else if (rt.width !== rw || rt.height !== rh) rt.setSize(rw, rh);
    view.subVectors(p, cam.position).reflect(n).negate().add(p);
    rot.extractRotation(cam.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(cam.position);
    const tgt = look.subVectors(p, look).reflect(n).negate().add(p);
    vcam.position.copy(view); vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); vcam.lookAt(tgt);
    vcam.near = cam.near; vcam.far = cam.far; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(cam.projectionMatrix);
    texM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, 0, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    // oblique near plane
    plane.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(vcam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = vcam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - .003; e[14] = clip.w;
    const hide = items.filter(i => i === cur || (i.d.y !== undefined && i.d.y === cur.d.y)).map(i => i.mesh);
    for (const m of hide) m.visible = false;
    before?.(vcam);
    const r = R.renderer, prev = r.getRenderTarget(), au = r.shadowMap.autoUpdate;
    // tex stays blank here: other reflectors in view must not sample the target being drawn
    r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.clear(); r.render(R.scene, vcam); r.setRenderTarget(prev); r.shadowMap.autoUpdate = au;
    for (const m of hide) m.visible = true;
    after?.();
    tex.value = rt.texture; on.value = 1;
  }
  return {
    add, render, tex, texM, on, items,
    active: mesh => !!cur && on.value > 0 && (cur.mesh === mesh || (cur.d.y !== undefined && items.some(i => i.mesh === mesh && i.d.y === cur.d.y))),
    clear() { items.length = 0; on.value = 0; cur = null; tex.value = blank; },
    free() { rt?.dispose(); rt = null; tex.value = blank; on.value = 0; },
  };
}
