// Light thrown off moving water onto walls and ceilings.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH } from './env.js';

const PATTERN = /* glsl */`
uniform sampler2D fxDetail; uniform vec4 cP; uniform vec3 cCol; // cP: strength, time, scale, seed
float caust(vec2 p) {
  p = p * cP.z + cP.w;
  vec2 w = (texture2D(fxNoise, p * 0.3 + cP.y * 0.02).rg - 0.5) * 0.12;
  float a = texture2D(fxDetail, p + w + vec2(cP.y * 0.021, cP.y * 0.013)).r;
  float b = texture2D(fxDetail, vec2(-p.y, p.x) * 1.23 - w + vec2(-cP.y * 0.017, cP.y * 0.02)).r;
  float c = texture2D(fxNoise, p * 0.35 + cP.y * 0.01).r;
  return (min(a, b) * 1.8 + (a + b) * 0.22) * (0.35 + c * 1.3);
}`;

// Projected through a box onto whatever the depth buffer holds.
const VOL_VS = `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const VOL_FS = /* glsl */`
${GLSL_DEPTH}
${PATTERN}
uniform mat4 cInv, cInvProj, cCam; uniform vec4 cSrc; varying vec3 vW; // cSrc: height of the water, reach upward, on, 0
void main() {
  if (fxGrab.w < 0.5) discard;
  vec2 uv = gl_FragCoord.xy * fxGrab.xy; float d = texture2D(fxDepth, uv).x;
  if (d >= 1.0) discard;
  vec4 v = cInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); v /= v.w;
  vec3 w = (cCam * v).xyz, l = (cInv * vec4(w, 1.0)).xyz;
  vec3 e = 1.0 - abs(l) * 2.0; if (min(e.x, min(e.y, e.z)) < 0.0) discard;
  vec3 sn = normalize(cross(dFdx(w), dFdy(w)));
  vec3 n = abs(sn);
  n = n * n * n; n /= n.x + n.y + n.z;
  float c = caust(w.xz) * n.y + caust(w.zy) * n.x + caust(w.xy) * n.z;
  float f = smoothstep(0.0, 0.6, e.x) * smoothstep(0.0, 0.6, e.z) * smoothstep(0.0, 0.5, e.y);
  if (cSrc.z > 0.5) { // thrown up off a pool: strongest low on the walls and on undersides
    float up = w.y - cSrc.x;
    if (dot(sn, cameraPosition - w) < 0.0) sn = -sn;
    f *= smoothstep(0.0, 0.4, up) * mix(1.0, 0.35, smoothstep(0.0, cSrc.y, up)) * (1.0 - 0.8 * smoothstep(0.5, 0.9, sn.y));
  }
  // light shows on what is already somewhat lit and takes its colour
  vec3 bg = fxGrab.z > 0.5 ? texture2D(fxScene, uv).rgb : vec3(0.2);
  vec3 k = cCol * c * f * cP.x;
  gl_FragColor = vec4(k * fxGlow * 0.1 + min(bg, vec3(1.0)) * k * 1.3, 1.0);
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
  // Given a direction or a flat box it lies on one surface; otherwise it fills a volume of the room.
  const auto = !e.boxed && !e.hasDir;
  const vol = fx.level >= 1 && (auto || (!!e.boxed && e.h > 0.2));
  const U = value => ({ value });
  const u = { cP: U(new THREE.Vector4(0, 0, 0.45, e.seed * 10)), cCol: U(new THREE.Vector3()), cInv: U(new THREE.Matrix4()), cInvProj: U(new THREE.Matrix4()), cCam: U(new THREE.Matrix4()), cSize: U(new THREE.Vector2()), cVol: U(vol ? 1 : 0), cSrc: U(new THREE.Vector4()) };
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
  let fitted = false;
  // Fit the volume to the room and find the water that throws the light.
  const fit = () => {
    fitted = true;
    const [x, y, z] = e.p, B = fx.R.set?.bounds, w = fx.waterAt(x, z), g = fx.groundAt(x, z, y);
    const lo = w ? w.y : g > -1e5 && y - g < 20 ? g : y - e.w * 0.3;
    const hi = B && B[4] > y && B[4] - lo < 30 ? B[4] + 0.5 : Math.max(y + 1, lo + Math.min(8, e.w * 0.6));
    const spread = w ? Math.max(e.w, Math.max(w.w.w, w.w.d)) * 2.2 : e.w * 1.3;
    let sx = Math.min(spread, 60), sz = sx, cx = x, cz = z;
    if (B && fx.env.interior) { const x0 = Math.max(B[0] - 0.5, x - sx / 2), x1 = Math.min(B[3] + 0.5, x + sx / 2), z0 = Math.max(B[2] - 0.5, z - sz / 2), z1 = Math.min(B[5] + 0.5, z + sz / 2); if (x1 > x0 && z1 > z0) { sx = x1 - x0; sz = z1 - z0; cx = (x0 + x1) / 2; cz = (z0 + z1) / 2; } }
    const y0 = w ? lo - 0.5 : lo - Math.max(1, (hi - lo) * 0.4), y1 = hi + Math.max(1, (hi - lo) * 0.4);
    if (box) { box.scale.set(sx * 1.3, y1 - y0, sz * 1.3); box.position.set(cx - x, (y0 + y1) / 2 - y, cz - z); }
    u.cSrc.value.set(lo, Math.max(2, hi - lo), w ? 1 : 0, 0);
    // without depth, lay it on the ceiling when one is near, else hide it
    if (B && fx.env.interior && Math.abs(B[4] - y) < 1.5) flat.position.y = B[4] - 0.03 - y; else flat.visible = Math.abs(y - lo) < 0.2;
  };
  const api = {
    obj, needsDepth: vol,
    set() {
      const c = e.c || [0.55, 0.85, 0.8]; u.cCol.value.set(c[0], c[1], c[2]);
      u.cP.value.z = 1 / Math.max(0.2, e.o.cell || Math.min(4, Math.max(1.2, e.w * 0.4)));
      n.set(...(e.hasDir ? e.dir : [0, 1, 0]));
      const vert = Math.abs(n.y) < 0.7, h = vert ? (e.h > 0.2 ? e.h : e.w) : (e.boxed ? e.d : e.w);
      flat.scale.set(e.w / 2, h / 2, 1); u.cSize.value.set(e.w / 2, h / 2);
      flat.quaternion.setFromUnitVectors(Z, n); flat.position.copy(n).multiplyScalar(0.015);
      if (box && !auto) box.scale.set(e.w, e.h, e.d);
      fitted = false;
    },
    update(dt, vis) {
      obj.visible = vis && e.fade > 0; if (!obj.visible) return;
      if (auto && !fitted) fit();
      obj.position.set(e.p[0], e.p[1], e.p[2]);
      u.cP.value.x = (auto ? 0.35 : 0.45) * e.rate * e.fade; u.cP.value.y = e.t;
      if (box) { obj.updateMatrixWorld(true); u.cInv.value.copy(box.matrixWorld).invert(); }
    },
    dispose() { obj.removeFromParent(); flat.geometry.dispose(); box?.geometry.dispose(); for (const m of mats) { m.dispose(); fx.env.mats.delete(m); } },
  };
  api.set();
  return api;
}
