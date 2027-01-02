// Light thrown off moving water onto walls and ceilings.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH } from './env.js';

const PATTERN = /* glsl */`
uniform sampler2D fxDetail; uniform vec4 cP; uniform vec3 cCol; // cP: strength, time, scale, seed
float caust(vec2 p) {
  p = p * cP.z + cP.w;
  float a = texture2D(fxDetail, p + vec2(cP.y * 0.021, cP.y * 0.013)).r;
  float b = texture2D(fxDetail, vec2(-p.y, p.x) * 1.27 + vec2(-cP.y * 0.017, cP.y * 0.02)).r;
  float c = texture2D(fxNoise, p * 0.35 + cP.y * 0.01).r;
  return (min(a, b) * 2.4 + (a + b) * 0.15) * (0.4 + c * 1.2);
}`;

// Projected through a box onto whatever the depth buffer holds.
const VOL_VS = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const VOL_FS = /* glsl */`
${GLSL_DEPTH}
${PATTERN}
uniform mat4 cInv, cInvProj, cCam; varying vec3 vW;
void main() {
  if (fxGrab.w < 0.5) discard;
  vec2 uv = gl_FragCoord.xy * fxGrab.xy; float d = texture2D(fxDepth, uv).x;
  if (d >= 1.0) discard;
  vec4 v = cInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); v /= v.w;
  vec3 w = (cCam * v).xyz, l = (cInv * vec4(w, 1.0)).xyz;
  vec3 e = 1.0 - abs(l) * 2.0; if (min(e.x, min(e.y, e.z)) < 0.0) discard;
  vec3 n = abs(normalize(cross(dFdx(w), dFdy(w))));
  n = n * n * n; n /= n.x + n.y + n.z;
  float c = caust(w.xz) * n.y + caust(w.zy) * n.x + caust(w.xy) * n.z;
  float f = smoothstep(0.0, 0.5, e.x) * smoothstep(0.0, 0.5, e.z) * smoothstep(0.0, 0.6, e.y);
  gl_FragColor = vec4(cCol * c * f * cP.x * fxGlow, 1.0);
}`;
const FLAT_VS = `varying vec2 vQ; varying vec2 vM; uniform vec2 cSize;
void main(){ vQ = position.xy; vM = position.xy * cSize; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; /*FOG*/ }`;
const FLAT_FS = `${PATTERN}
${GLSL_DEPTH}
uniform float cVol; varying vec2 vQ; varying vec2 vM;
void main(){
  if (cVol > 0.5 && fxGrab.w > 0.5) discard;
  float f = smoothstep(1.0, 0.45, length(vQ * 0.85)) ;
  gl_FragColor = vec4(cCol * caust(vM) * f * cP.x * fxGlow, 1.0);
  /*OUT*/
}`;

export function caustics(fx, e) {
  const vol = fx.level >= 1 && !!e.boxed && e.h > 0.2;
  const U = value => ({ value });
  const u = { cP: U(new THREE.Vector4(0, 0, 0.45, e.seed * 10)), cCol: U(new THREE.Vector3()), cInv: U(new THREE.Matrix4()), cInvProj: U(new THREE.Matrix4()), cCam: U(new THREE.Matrix4()), cSize: U(new THREE.Vector2()), cVol: U(vol ? 1 : 0) };
  const obj = new THREE.Group(); obj.name = 'fxCaustics'; obj.userData.fx = true;
  const mats = [];
  const flatM = fx.env.material({ u, vs: FLAT_VS, fs: FLAT_FS, blend: 'add', side: THREE.DoubleSide, name: 'fxCaustics' });
  flatM.polygonOffset = true; flatM.polygonOffsetFactor = -2; flatM.polygonOffsetUnits = -4; mats.push(flatM);
  const flat = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flatM); flat.renderOrder = 12; flat.userData.fx = true; obj.add(flat);
  let box = null;
  if (vol) {
    const m = fx.env.material({ u, vs: VOL_VS, fs: VOL_FS, blend: 'add', side: THREE.BackSide, depthTest: false, fog: false, name: 'fxCausticsVol' }); mats.push(m);
    box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); box.renderOrder = 12; box.userData.fx = true; box.frustumCulled = false; obj.add(box);
    box.onBeforeRender = (r, s, cam) => { u.cInvProj.value.copy(cam.projectionMatrixInverse); u.cCam.value.copy(cam.matrixWorld); };
  }
  fx.root.add(obj);
  const Z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3();
  const api = {
    obj, needsDepth: vol,
    set() {
      const c = e.c || [0.55, 0.85, 0.8]; u.cCol.value.set(c[0], c[1], c[2]);
      u.cP.value.z = 1 / Math.max(0.2, e.o.cell || Math.min(3, Math.max(0.8, e.w * 0.5)));
      n.set(...(e.hasDir ? e.dir : [0, 1, 0]));
      const vert = Math.abs(n.y) < 0.7, h = vert ? (e.h > 0.2 ? e.h : e.w) : (e.boxed ? e.d : e.w);
      flat.scale.set(e.w / 2, h / 2, 1); u.cSize.value.set(e.w / 2, h / 2);
      flat.quaternion.setFromUnitVectors(Z, n); flat.position.copy(n).multiplyScalar(0.015);
      if (box) box.scale.set(e.w, e.h, e.d);
    },
    update(dt, vis) {
      obj.visible = vis && e.fade > 0; if (!obj.visible) return;
      obj.position.set(e.p[0], e.p[1], e.p[2]);
      u.cP.value.x = 0.5 * e.rate * e.fade; u.cP.value.y = e.t;
      if (box) { obj.updateMatrixWorld(true); u.cInv.value.copy(box.matrixWorld).invert(); }
    },
    dispose() { obj.removeFromParent(); flat.geometry.dispose(); box?.geometry.dispose(); for (const m of mats) { m.dispose(); fx.env.mats.delete(m); } },
  };
  api.set();
  return api;
}
