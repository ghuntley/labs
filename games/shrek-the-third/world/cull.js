// Per-instance culling for scattered fields: the view draws what the camera sees, and shadow-only
// stand-ins draw what falls inside the sun's shadow box.
import * as THREE from '../vendor/three.module.min.js';

export const CULL = { minItems: 6, moveM: 1.5, turnRad: 0.07, padM: 2.5, padK: 0.1, cheapShadowBelow: 3 };

const _f = new THREE.Frustum(), _sf = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _d = new THREE.Vector3(), _p = new THREE.Vector3();

// Tracks the camera and the sun's shadow box, and says when culling must run again.
export function createCuller(R) {
  const at = new THREE.Vector3(1e9, 0, 0), dir = new THREE.Vector3(), sat = new THREE.Vector3(1e9, 0, 0);
  const C = { view: _f, shade: null, gen: 0, fov: 0, aspect: 0, eye: at };
  C.update = cam => {
    cam.updateMatrixWorld(); cam.getWorldDirection(_d); _p.setFromMatrixPosition(cam.matrixWorld);
    const sun = R.sun, lit = !!(sun?.castShadow && R.q.shadows > 0 && sun.shadow.intensity > 0);
    const moved = _p.distanceTo(at) > CULL.moveM || _d.angleTo(dir) > CULL.turnRad || cam.fov !== C.fov || cam.aspect !== C.aspect;
    const shifted = lit !== !!C.shade || (lit && sun.target.position.distanceTo(sat) > CULL.moveM * 2);
    if (!moved && !shifted) return C.gen;
    at.copy(_p); dir.copy(_d); C.fov = cam.fov; C.aspect = cam.aspect;
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    if (lit) {
      sat.copy(sun.target.position); sun.shadow.updateMatrices(sun);
      const sc = sun.shadow.camera; _sf.setFromProjectionMatrix(_m.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse));
      C.shade = _sf;
    } else C.shade = null;
    return ++C.gen;
  };
  return C;
}

const inside = (f, pad) => { const r = _s.radius; _s.radius = r + pad; const hit = f.intersectsSphere(_s); _s.radius = r; return hit; };

function write(list, items) {
  const n = items.length;
  for (const im of list) {
    const A = im.instanceMatrix.array, K = im.instanceColor?.array;
    for (let i = 0; i < n; i++) { const it = items[i]; A.set(it.m.elements, i * 16); if (K && it.c) { K[i * 3] = it.c.r; K[i * 3 + 1] = it.c.g; K[i * 3 + 2] = it.c.b; } }
    im.count = n; im.visible = n > 0;
    if (n) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n * 16); im.instanceMatrix.needsUpdate = true; if (K) im.instanceColor.needsUpdate = true; }
  }
}

// Takes over drawing of one set of instances. S: { its, lods: [[InstancedMesh]], center, radius }.
export function cullable(R, g, S) {
  if (S.its.length < CULL.minItems || !R.shadowOnly) return;
  const lvl = R.q.detail ?? 3, cheap = lvl < CULL.cheapShadowBelow && S.lods.length > 1 && S.leafy;
  S.cast = S.lods.map(L => L.map(im => im.castShadow));
  S.proxies = S.lods.map((L, li) => {
    if (cheap && li === 0) return [];
    return L.map((im, k) => {
      const casts = S.cast[li][k] || (cheap && S.cast[0].some(Boolean));
      if (!casts) return null;
      const px = new THREE.InstancedMesh(im.geometry, im.material, S.its.length);
      px.customDepthMaterial = im.customDepthMaterial; px.castShadow = true; px.frustumCulled = false; px.count = 0; px.visible = false;
      px.instanceMatrix.setUsage(THREE.DynamicDrawUsage); px.userData.s3skip = px.userData.noScan = true;
      g.add(px); R.shadowOnly(px); return px;
    }).filter(Boolean);
  });
  S.cheap = cheap; S.buf = [[], [], [], []];
}

export function cull(C, g, S) {
  if (!S.proxies) return;
  for (const L of S.lods) for (const im of L) { im.castShadow = false; im.frustumCulled = false; }
  const B = S.buf; for (const b of B) b.length = 0;
  const M = g.matrixWorld, k = M.getMaxScaleOnAxis();
  for (const it of S.its) {
    if (it.lod > 1) continue;
    _s.center.copy(S.center).applyMatrix4(it.m).applyMatrix4(M); _s.radius = S.radius * it.s * k;
    const d = _s.center.distanceTo(C.eye);
    if (inside(C.view, CULL.padM + d * CULL.padK)) B[it.lod].push(it);
    if (C.shade) { const li = S.cheap ? 1 : it.lod; if (S.proxies[li].length && inside(C.shade, CULL.moveM * 2)) B[2 + li].push(it); }
  }
  S.lods.forEach((L, li) => { write(L, B[li]); if (S.proxies[li].length) write(S.proxies[li], B[2 + li]); });
}
