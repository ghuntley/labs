// Planar reflections. One plane is live per frame; every glossy surface lying on it samples the
// mirrored render inside its own BRDF, so puddles, polish and normal maps all apply.
import * as THREE from '../vendor/three.module.min.js';
import { G } from './shaders.js';
import { hdrStandIn } from './hook.js';

const _n = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Vector3(), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _l = new THREE.Vector3();
const _rot = new THREE.Matrix4(), _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4(), _s = new THREE.Sphere();

// Dominant plane of a mesh: area-weighted normal of its largest facing group.
export function meshPlane(mesh, prefer) {
  const g = mesh.geometry, pos = g.attributes.position, idx = g.index; if (!pos) return null;
  mesh.updateMatrixWorld(true);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  const count = idx ? idx.count : pos.count, step = Math.max(1, Math.floor(count / 3 / 4000)) * 3;
  const bins = new Map();
  for (let i = 0; i + 2 < count; i += step) {
    a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(mesh.matrixWorld);
    n.subVectors(c, b).cross(e.subVectors(a, b)); const area = n.length() / 2; if (area < 1e-8) continue; n.normalize();
    if (prefer && n.dot(prefer) < 0.95) continue;
    const d = n.dot(a), key = `${Math.round(n.x * 10)},${Math.round(n.y * 10)},${Math.round(n.z * 10)},${Math.round(d * 10)}`;
    let bin = bins.get(key); if (!bin) bins.set(key, (bin = { n: new THREE.Vector3(), p: new THREE.Vector3(), area: 0, box: new THREE.Box3() }));
    bin.n.addScaledVector(n, area); bin.p.addScaledVector(a, area); bin.area += area; bin.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
  }
  let best = null; for (const v of bins.values()) if (!best || v.area > best.area) best = v;
  if (!best) return null;
  best.n.normalize(); best.p.divideScalar(best.area); best.area *= step / 3;
  return best;
}

// Objects their owners keep out of planar reflections, with everything below them.
export const optedOut = o => { const u = o.userData; return !!u && (u.noReflect ? true : !!u.norefl && u.noReflect !== false); };
export function findOptedOut(o, out = []) {
  const c = o.children;
  for (let i = 0; i < c.length; i++) {
    const n = c[i]; if (!n.visible) continue;
    if (optedOut(n)) out.push(n); else if (n.children.length) findOptedOut(n, out);
  }
  return out;
}

export function createReflections(R, globals) {
  const cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = true; cam.userData.fxSkip = true;
  const dummy = hdrStandIn(R.hdr !== false);
  globals.U.mxRefl.value = dummy;
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  let rt = null;
  const out = [];

  const F = {
    list: [], active: null, cam, gain: 1,
    // mesh: Object3D, or a descriptor {y} / {pos, normal, size}
    add(mesh, o = {}) {
      if (mesh && !mesh.isObject3D) { o = mesh; mesh = null; }
      const r = { mesh, o, n: new THREE.Vector3(0, 1, 0), p: new THREE.Vector3(), sphere: new THREE.Sphere(new THREE.Vector3(), 1e4), strength: o.strength ?? 1, tol: o.tolerance ?? 0.08, distort: o.distort ?? 0.6, priority: o.priority ?? (o.auto ? 0 : 1), area: o.area ?? 100, enabled: true };
      if (o.normal) r.n.fromArray(o.normal).normalize();
      if (o.pos) r.p.fromArray(o.pos); else if (o.y !== undefined) r.p.set(0, o.y, 0);
      if (o.size) { const s = Array.isArray(o.size) ? Math.max(...o.size) : o.size; r.sphere.set(r.p.clone(), s * 0.75); r.area = s * s; }
      r.fixedPlane = !!(o.normal || o.pos || o.y !== undefined) && !mesh || !!o.plane;
      if (o.plane) { r.n.copy(o.plane.n); r.p.copy(o.plane.p); r.area = o.plane.area; o.plane.box.getBoundingSphere(r.sphere); }
      r.update = () => {
        if (!mesh || r.fixedPlane) return;
        let target = mesh; if (!target.isMesh) target = null, mesh.traverse(c => { if (!target && c.isMesh) target = c; });
        if (!target) return;
        const pl = meshPlane(target, o.normal ? new THREE.Vector3().fromArray(o.normal) : null); if (!pl) return;
        // a thin box has two equal faces; remember both and choose at render time
        r.n.copy(pl.n); r.p.copy(pl.p); r.area = pl.area; pl.box.getBoundingSphere(r.sphere);
        const back = meshPlane(target, pl.n.clone().negate());
        r.back = back && back.area > pl.area * 0.7 && !o.normal ? back : null; r.front = pl;
        r.mat = target.matrixWorld.clone(); r.target = target;
      };
      r.remove = () => { r.dead = true; const i = F.list.indexOf(r); if (i >= 0) F.list.splice(i, 1); };
      r.update();
      if (mesh && o.material !== false && !o.auto) R.makeReflective?.(mesh, o);
      F.list.push(r); return r;
    },
    stash() { const l = F.list; F.list = []; F.clear(); return l; },
    unstash(l) { F.list = l.filter(r => !r.dead); },
    clear() { F.list.length = 0; F.active = F.last = null; globals.set(G.REFL1, 0, 0, 0, 0); },
    setSize(w, h) {
      const k = R.q.refl; if (!k) { rt?.dispose(); rt = null; globals.U.mxRefl.value = dummy; return; }
      const fit = v => (R.software ? THREE.MathUtils.floorPowerOfTwo(Math.max(64, v)) : Math.max(64, Math.round(v)));
      const W = fit(w * k), H = fit(h * k);
      if (rt && rt.width === W && rt.height === H) return;
      rt?.dispose();
      rt = new THREE.WebGLRenderTarget(W, H, { type: R.hdr === false ? THREE.UnsignedByteType : THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
      R.renderer.initRenderTarget(rt);
      globals.U.mxRefl.value = rt.texture;
    },
    disable() { globals.get(G.REFL1)[0] = 0; },
    render(camera) {
      globals.get(G.REFL1)[0] = 0; F.active = null;
      if (!rt || !F.list.length || F.gain <= 0) return false;
      pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
      _c.setFromMatrixPosition(camera.matrixWorld);
      let best = null, bs = 0;
      for (const r of F.list) {
        if (!r.enabled) continue;
        if (r.mesh) { let vis = true, inScene = false; for (let p = r.mesh; p; p = p.parent) { if (!p.visible) vis = false; if (p === R.scene) inScene = true; } if (!vis || !inScene) continue; if (r.target && !r.mat.equals(r.target.matrixWorld)) r.update(); }
        if (r.back) { const useBack = _v.subVectors(_c, r.front.p).dot(r.front.n) < 0; const s = useBack ? r.back : r.front; r.n.copy(s.n); r.p.copy(s.p); }
        else if (r.mesh && !r.o.normal && r.target && [].concat(r.target.material)[0]?.side === THREE.DoubleSide && _v.subVectors(_c, r.p).dot(r.n) < 0) r.n.negate();
        const dist = _v.subVectors(_c, r.p).dot(r.n); if (dist <= 0.01) continue;
        if (r.sphere.radius < 1e3 && !frustum.intersectsSphere(r.sphere)) continue;
        const d = Math.max(1, _c.distanceTo(r.sphere.center) - r.sphere.radius);
        const score = (r.priority * 1e6) + Math.min(r.area, 400) / (d * d + 4) * (r === F.last ? 1.5 : 1);
        if (score > bs) { bs = score; best = r; }
      }
      F.last = best; if (!best) return false;
      _n.copy(best.n); _p.copy(best.p);
      _v.subVectors(_p, _c).reflect(_n).negate().add(_p);
      _rot.extractRotation(camera.matrixWorld);
      _l.set(0, 0, -1).applyMatrix4(_rot).add(_c);
      _t.subVectors(_p, _l).reflect(_n).negate().add(_p);
      cam.position.copy(_v); cam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n); cam.lookAt(_t);
      cam.near = camera.near; cam.far = camera.far; cam.aspect = camera.aspect; cam.fov = camera.fov;
      cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
      const M = globals.U.mxReflMat.value;
      M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // oblique near plane
      _plane.setFromNormalAndCoplanarPoint(_n, _p).applyMatrix4(cam.matrixWorldInverse);
      _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
      const e = cam.projectionMatrix.elements;
      _q.set((Math.sign(_clip.x) + e[8]) / e[0], (Math.sign(_clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      _clip.multiplyScalar(2 / _clip.dot(_q));
      e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z + 1 - 0.003; e[14] = _clip.w;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

      const r3 = R.renderer, prev = r3.getRenderTarget(), sm = r3.shadowMap.autoUpdate;
      findOptedOut(R.scene, out);
      for (const o of out) o.visible = false;
      const lean = !!F.figures?.on;
      const hide = best.mesh && (best.o.hide ?? !best.o.auto);
      if (hide) best.mesh.visible = false;
      r3.shadowMap.autoUpdate = false;
      globals.U.mxRefl.value = dummy;
      F.drawing = out.length > 0 || lean;
      try {
        if (lean) F.figures.mirror(cam, !!best.o.mirror || Math.abs(_n.y) < 0.7 || (best.o.auto && best.distort === 0));
        R.auxRender(cam, rt, 0);
      } finally {
        F.drawing = false;
        if (lean) F.figures.end();
        for (const o of out) o.visible = true;
        out.length = 0;
      }
      globals.U.mxRefl.value = rt.texture;
      r3.setRenderTarget(prev); r3.shadowMap.autoUpdate = sm;
      if (hide) best.mesh.visible = true;
      globals.set(G.REFL0, _n.x, _n.y, _n.z, -_n.dot(_p));
      globals.set(G.REFL1, Math.min(1, best.strength * F.gain), best.tol, best.distort * 0.1, Math.log2(Math.max(rt.width, rt.height)) - 3);
      F.active = best; return true;
    },
    // Lift what the mirrored pass changed, for shadow maps drawn inside it. Returns how to put it back.
    suspend() {
      if (!F.drawing) return null;
      for (const o of out) o.visible = true;
      const back = F.figures?.suspend();
      return () => { back?.(); for (const o of out) o.visible = false; };
    },
    reset() { rt = null; globals.U.mxRefl.value = dummy; },
    dispose() { rt?.dispose(); rt = null; dummy.dispose(); },
  };
  return F;
}
