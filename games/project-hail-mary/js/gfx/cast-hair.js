// Strand hair. Guide strands grown ahead of time (tests/project-hail-mary/art/cast/groom.py) are
// fanned out into clumps of finer strands, each drawn as a ribbon that turns to face the camera
// and never thins below a pixel. Beard strands ride on the skin they grow from.
import * as THREE from 'three';
import { castPack } from './assets.js';
import { patch, pars } from './atmos.js';
import { HAIR_GLSL } from './flesh.js';
import { rng } from '../util.js';

let GROOM = null;
export const loadGrooms = () => castPack('cast/groom.bin').then(g => { GROOM = g; }, e => console.warn(e));
export const HAIR = { perGuide: 6, perBeard: 3, beardSegs: 3, spreadM: 0.007, beardSpreadM: 0.003, widthM: 0.00042, beardWidthM: 0.0002, swayM: 0.004, swayPerS: 6, fullM: 1.6, thinM: 5, thin: 0.3, goneM: 8 };

const SRGB = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

/** Build the strands for one head. Returns null when it has no groom. */
export function growHair(d, density = 1) {
  const id = d.m.head || d.id, e = GROOM?.grooms[id]; if (!e) return null;
  if (d.hair) return d.hair;
  const K = GROOM.k, { g, c, a } = GROOM, R = rng(e.off + 17), eye = d.m.eyes[0], E = [0, eye[1], eye[2]], skull = [0, eye[1] + 0.02, eye[2] - 0.09];
  const n = Math.floor(e.n * Math.min(1, density)), per = i => (a[e.off + i] ? HAIR.perBeard : HAIR.perGuide);
  const segs = i => (a[e.off + i] ? HAIR.beardSegs : K - 1);
  let nv = 0, ni = 0; for (let i = 0; i < n; i++) { nv += per(i) * (segs(i) + 1) * 2; ni += per(i) * segs(i) * 6; }
  const pos = new Float32Array(nv * 3), tan = new Int8Array(nv * 4), col = new Uint8Array(nv * 4), info = new Uint16Array(nv * 2);
  const idx = new Uint32Array(ni), anchors = [], amap = new Map(), calm = e.k ?? 1;
  let v = 0, q = 0; const P = new Float32Array(K * 3);
  for (let i = 0; i < n; i++) {
    const gi = e.off + i, beard = a[gi] > 0, cnt = per(i), M = segs(i) + 1, spread = beard ? HAIR.beardSpreadM : HAIR.spreadM;
    let slot = 0;
    if (beard) { const an = a[gi] - 1; slot = amap.get(an); if (slot === undefined) { amap.set(an, slot = anchors.length + 1); anchors.push(an); } }
    const g0 = gi * K * 3, rx = g[g0] / 20000 + E[0] - skull[0], ry = g[g0 + 1] / 20000 + E[1] - skull[1], rz = g[g0 + 2] / 20000 + E[2] - skull[2], rl = Math.hypot(rx, ry, rz) || 1;
    const nx = rx / rl, ny = ry / rl, nz = rz / rl;
    const clump = 1 + (R() - 0.5) * 0.3 * calm;
    for (let s = 0; s < cnt; s++) {
      // offset across the scalp, gathering toward the tip
      let ox = R() - 0.5, oy = R() - 0.5, oz = R() - 0.5; const dn = ox * nx + oy * ny + oz * nz; ox -= nx * dn; oy -= ny * dn; oz -= nz * dn;
      const ol = (Math.hypot(ox, oy, oz) || 1) / (spread * Math.sqrt(R())); ox /= ol; oy /= ol; oz /= ol;
      const lift = (R() - 0.3) * spread * 0.6 * calm, gather = beard ? 0.3 : 0.4 + R() * 0.5, len = 0.65 + R() * 0.35, fly = !beard && R() < 0.05 * calm * calm ? 0.01 : 0, ph = R() * 6.28, fr = (R() - 0.5) * spread * 0.5 * calm;
      for (let k = 0; k < M; k++) {
        const t = k / (M - 1), f = t * len * (K - 1), k0 = Math.min(K - 2, Math.floor(f)), w = f - k0, o = g0 + k0 * 3;
        const sp = 1 - gather * t, up = (lift + fly * t) * Math.sin(Math.min(1, t * 1.5) * 1.57), wob = Math.sin(ph + t * 9) * fr * t;
        P[k * 3] = (g[o] + (g[o + 3] - g[o]) * w) / 20000 + E[0] + ox * sp + nx * up + wob;
        P[k * 3 + 1] = (g[o + 1] + (g[o + 4] - g[o + 1]) * w) / 20000 + E[1] + oy * sp + ny * up;
        P[k * 3 + 2] = (g[o + 2] + (g[o + 5] - g[o + 2]) * w) / 20000 + E[2] + oz * sp + nz * up - wob;
      }
      const tone = clump * (1 + (R() - 0.5) * 0.4 * (beard ? 1 : calm)) * (R() < 0.04 * calm ? 1.3 : 1), seed = R() * 255;
      for (let k = 0; k < M; k++) {
        const k0 = Math.max(0, k - 1) * 3, k1 = Math.min(M - 1, k + 1) * 3; let tx = P[k1] - P[k0], ty = P[k1 + 1] - P[k0 + 1], tz = P[k1 + 2] - P[k0 + 2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        for (let sd = 0; sd < 2; sd++, v++) {
          pos[v * 3] = P[k * 3]; pos[v * 3 + 1] = P[k * 3 + 1]; pos[v * 3 + 2] = P[k * 3 + 2];
          tan[v * 4] = tx * 127; tan[v * 4 + 1] = ty * 127; tan[v * 4 + 2] = tz * 127; tan[v * 4 + 3] = (sd ? 1 : -1) * (Math.round(k / (M - 1) * 100) + 1);
          for (let ch = 0; ch < 3; ch++) col[v * 4 + ch] = Math.min(255, Math.sqrt(SRGB[c[gi * 3 + ch]] * tone) * 255);
          col[v * 4 + 3] = seed; info[v * 2] = slot; info[v * 2 + 1] = beard ? 1 : 0;
        }
        if (k) { const b = v - 4; idx[q++] = b; idx[q++] = b + 1; idx[q++] = b + 2; idx[q++] = b + 1; idx[q++] = b + 3; idx[q++] = b + 2; }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aT', new THREE.BufferAttribute(tan, 4, true));
  geo.setAttribute('aC', new THREE.BufferAttribute(col, 4, true)); geo.setAttribute('aI', new THREE.BufferAttribute(info, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(...skull), 0.4);
  return (d.hair = { geo, anchors, calm, skull: new THREE.Vector3(...skull) });
}

/** A head of hair for one person. `mount` rides on the head bone with its origin at the rest position of that bone. */
export class Hair {
  constructor(h, person, mount, rest) {
    this.h = h; this.p = person;
    const n = Math.max(1, h.anchors.length + 1); this.W = 256; const rows = Math.ceil(n / this.W);
    this.off = new Float32Array(this.W * rows * 4); this.tex = new THREE.DataTexture(this.off, this.W, rows, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    const U = this.U = { tOff: { value: this.tex }, uSkull: { value: h.skull }, uHair: { value: new THREE.Vector4(HAIR.widthM, HAIR.beardWidthM, 0.001, 1) }, uCalm: { value: h.calm }, uSway: { value: new THREE.Vector3() } };
    const base = new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide, transparent: true, depthWrite: true }); base.forceSinglePass = true;
    const mat = patch(base, 'strands', sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute vec4 aT; attribute vec4 aC; attribute vec2 aI; uniform sampler2D tOff; uniform vec3 uSkull, uSway; uniform vec4 uHair; uniform float uCalm; varying vec4 vC; varying vec3 vT, vO; varying float vA;\n' +
        sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(position - uSkull);')
          .replace('#include <begin_vertex>', `vec3 transformed = position; float along = (abs(aT.w) * 127.0 - 1.0) / 100.0; float beard = aI.y;
if (beard > 0.5) { int s = int(aI.x); transformed += texelFetch(tOff, ivec2(s % 256, s / 256), 0).xyz; }
else transformed += uSway * along * along * (0.6 + 0.8 * aC.a);
float calm = mix(uCalm, 1.0, beard);
vC = vec4(aC.rgb * aC.rgb * mix(mix(mix(1.0, 0.55, calm), 0.85, beard), mix(1.0, 1.1, calm), smoothstep(0.0, 0.7, along)), aC.a); vO = normalize(normalMatrix * objectNormal);`)
          .replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
vT = normalize(mat3(modelViewMatrix) * aT.xyz);
vec3 sideV = normalize(cross(vT, normalize(-mvPosition.xyz)) + 1e-5);
float wTrue = mix(uHair.x, uHair.y, beard) * (1.0 - along * 0.7), px = -mvPosition.z * uHair.z, wDraw = max(wTrue, px * 0.6);
vA = clamp(wTrue / wDraw * mix(1.6, 1.2, beard), 0.0, 1.0) * uHair.w * calm * (1.0 - smoothstep(0.75, 1.0, along) * 0.6) * mix(0.5, 1.0, smoothstep(0.0, 0.15, along));
mvPosition.xyz += sideV * sign(aT.w) * wDraw;
gl_Position = projectionMatrix * mvPosition;`);
      pars(sh, 'varying vec4 vC; varying vec3 vT, vO; varying float vA;\n' + HAIR_GLSL);
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor = vec4(vC.rgb, vA); if (vA < 0.04) discard;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vO); gT = normalize(vT); gJ = (vC.a - 0.5) * 0.25;');
    }, { custom: true });
    this.mesh = new THREE.Mesh(h.geo, mat); this.mesh.position.copy(rest).negate(); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    const count = h.geo.index.count;
    // fewer, wider strands as the head recedes; the guides are shuffled so any prefix thins evenly
    this.mesh.onBeforeRender = (r, s, cam) => {
      const H = r.getDrawingBufferSize(_s).y, px = 2 / (cam.projectionMatrix.elements[5] * H);
      const far = _w.copy(h.skull).applyMatrix4(this.mesh.matrixWorld).distanceTo(cam.getWorldPosition(_o));
      const keep = 1 - (1 - HAIR.thin) * THREE.MathUtils.smoothstep(far, HAIR.fullM, HAIR.thinM), wide = 1 / Math.sqrt(keep);
      h.geo.setDrawRange(0, Math.floor(count * keep / 6) * 6);
      U.uHair.value.set(HAIR.widthM * wide, HAIR.beardWidthM * wide, px, 1 - THREE.MathUtils.smoothstep(far, HAIR.thinM, HAIR.goneM));
      mat.uniformsNeedUpdate = true;
    };
    mount.add(this.mesh);
    this.last = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.sw = new THREE.Vector3(); this.init = false;
  }
  /** Carry the beard along with the face. */
  follow() {
    const A = this.h.anchors; if (!A.length) return;
    const P = this.p.pos, R = this.p.d.pos;
    for (let i = 0; i < A.length; i++) { const v = A[i] * 3, o = (i + 1) * 4; this.off[o] = P[v] - R[v]; this.off[o + 1] = P[v + 1] - R[v + 1]; this.off[o + 2] = P[v + 2] - R[v + 2]; }
    this.tex.needsUpdate = true;
  }
  /** Let the ends lag behind the head. */
  update(dt, at, q) {
    if (dt <= 0) return;
    if (!this.init || dt > 0.2) { this.last.copy(at); this.init = true; this.sw.set(0, 0, 0); return; }
    _w.subVectors(this.last, at); this.last.copy(at);
    this.sw.addScaledVector(_w, 0.5).clampLength(0, HAIR.swayM); this.sw.multiplyScalar(Math.exp(-HAIR.swayPerS * dt));
    this.U.uSway.value.copy(this.sw).applyQuaternion(_q.copy(q).invert());
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose(); this.tex.dispose(); }
}
const _s = new THREE.Vector2(), _w = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion();
