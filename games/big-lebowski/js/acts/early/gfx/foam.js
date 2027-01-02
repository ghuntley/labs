// Bath foam: one soft, billowing blanket over the tub, finely bubbled, with feathered wisps along its crests.
// It is shaded here so that it stays white and gentle under candlelight as well as under the ceiling bulb.
import * as THREE from '../../../gfx/three.js';
import { G } from '../../../gfx/materials.js';
import { rng } from './util.js';

const NL = 4;
const LIGHT = `
uniform vec3 uAmbC, uKeyD, uKeyC; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}];
vec3 foamLight(vec3 P, vec3 N){
  vec3 c = uAmbC * (0.8 + 0.2 * N.y) + uKeyC * pow(clamp(0.35 + 0.75 * dot(N, uKeyD), 0.0, 1.2), 1.5);
  for (int i = 0; i < ${NL}; i++) {
    vec3 d = uLP[i].xyz - P; float r2 = dot(d, d); vec3 L = d * inversesqrt(max(r2, 1e-4));
    float wrap = clamp(dot(N, L) * 0.6 + 0.4, 0.0, 1.0);
    c += uLC[i] * wrap * wrap / (r2 + uLP[i].w);
  }
  return c;
}`;
const CELLS = `
vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// xy: offset from the nearest bubble's middle, z: its radius, w: a random value
vec4 cell(vec2 p){
  vec2 i = floor(p), f = fract(p); float best = 9.0; vec4 o = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), h = h2(i + g); vec2 d = f - g - (0.2 + 0.6 * h); float r = 0.35 + 0.4 * fract(h.x * 7.3 + h.y);
    float k = length(d) / r; if (k < best) { best = k; o = vec4(d / r, r, h.y); }
  }
  return o;
}`;
const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

// r = [x0, z0, x1, z1] inside the tub; y = resting level; heap = [x, z] where it piles highest, over the bather's lap.
export function foam(v, { r: [x0, z0, x1, z1], y, heap }) {
  const R = rng(17), low = v.q.mat <= 1, W = x1 - x0, D = z1 - z0;
  const mounds = [];
  for (let i = 0; i < 60; i++) mounds.push([x0 + R() * W, z0 + R() * D, 0.08 + R() * 0.12, 0.03 + R() * 0.06]);
  for (let i = 0; i < 160; i++) mounds.push([x0 + R() * W, z0 + R() * D, 0.03 + R() * 0.04, 0.008 + R() * 0.014]);
  const height = (x, z) => {
    // a soft union of billows
    let s = 0, f = 0;
    for (const [mx, mz, mr, mh] of mounds) {
      const d = ((x - mx) ** 2 + (z - mz) ** 2) / (mr * mr); if (d > 5) continue;
      if (mr < 0.075) f += mh * Math.exp(-d * 1.5); else s += Math.exp(mh * Math.exp(-d) * 40) - 1;
    }
    const h = Math.log(1 + s) / 40;
    const dx = (x - heap[0]) / 0.42, dz = (z - heap[1]) / 0.4;
    const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    return y + Math.min(h, 0.11) + Math.min(f, 0.03) + 0.08 * Math.exp(-(dx * dx + dz * dz)) - 0.04 * Math.exp(-edge / 0.06);
  };

  const nx = low ? 72 : 128, nz = low ? 24 : 44, geo = new THREE.PlaneGeometry(W, D, nx, nz).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cav = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + (x0 + x1) / 2, z = pos.getZ(i) + (z0 + z1) / 2, h = height(x, z);
    const around = (height(x + 0.08, z) + height(x - 0.08, z) + height(x, z + 0.08) + height(x, z - 0.08)) / 4;
    cav[i] = Math.min(1.05, Math.max(0.6, 0.9 + (h - around) * 14));
    pos.setXYZ(i, x, h, z);
  }
  geo.setAttribute('cav', new THREE.BufferAttribute(cav, 1)); geo.computeVertexNormals();

  const U = { uTime: G.uTime, uNoise: G.uNoise, uChurn: { value: 0 }, uAmbC: { value: new THREE.Color() }, uKeyD: { value: new THREE.Vector3(-0.5, 0.65, -0.55).normalize() }, uKeyC: { value: new THREE.Color() },
    uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Color(0, 0, 0)) } };

  const mat = new THREE.ShaderMaterial({ uniforms: U,
    vertexShader: `attribute float cav; uniform float uTime, uChurn; varying vec3 vP, vN; varying float vC;
void main(){ vec3 p = position; p.y += sin(p.x * 9.0 + uTime * 8.0) * sin(p.z * 11.0 - uTime * 6.0) * 0.025 * uChurn;
  vP = p; vN = normal; vC = cav; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D uNoise; varying vec3 vP, vN; varying float vC;
${LIGHT}
${CELLS}
void main(){
  vec2 p = vP.xz; vec3 V = normalize(cameraPosition - vP); float dist = length(cameraPosition - vP);
  float near = 1.0 - smoothstep(1.5, 5.0, dist);
  vec2 w = texture2D(uNoise, p * 1.3).rg - 0.5, w2 = texture2D(uNoise, p * 4.1).gb - 0.5;
  vec3 N = normalize(vN + vec3(w.x + w2.x * 0.6, 0.0, w.y + w2.y * 0.6) * 0.7);
  vec4 a = cell(p * 70.0 + w * 2.0), b = cell(p * 170.0 + 3.7);
  float inA = 1.0 - smoothstep(0.85, 1.0, length(a.xy)), inB = 1.0 - smoothstep(0.8, 1.0, length(b.xy));
  float big = step(0.8, a.w) * inA;
  vec2 off = mix(b.xy * inB * 0.5, a.xy, big);
  vec3 Nb = normalize(N + vec3(off.x, 0.0, off.y) * 0.8 * near);
  vec3 L = foamLight(vP, N), Lb = foamLight(vP, Nb);
  vec3 col = mix(L, Lb, 0.6) * mix(vec3(0.93, 0.95, 1.0), vec3(1.0), smoothstep(0.6, 1.0, vC)) * vC;
  // the faint lace between bubbles and a few glassy ones
  float rim = smoothstep(0.6, 1.0, length(a.xy)) * inA;
  col *= 1.0 - near * (0.07 * (1.0 - inB) + 0.1 * rim * (1.0 - big));
  col = mix(col, col * vec3(0.82, 0.84, 0.88), big * near * 0.6);
  float glint = smoothstep(0.3, 0.1, length(a.xy - vec2(-0.35, -0.35))) * big + smoothstep(0.25, 0.05, length(b.xy - vec2(-0.3, -0.3))) * step(0.6, b.w) * 0.5;
  col += L * glint * 0.8 * near;
  col += L * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.15;
  gl_FragColor = vec4(col, 1.0);${OUT}
}` });
  const body = new THREE.Mesh(geo, mat), grp = new THREE.Group(); grp.add(body);

  // feathered wisps soften the outline of the crests
  const n = low ? 50 : 110, C = [], K = [], idx = [], corner = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + 0.05 + R() * (W - 0.1), z = z0 + 0.05 + R() * (D - 0.1), h = height(x, z), s = 0.035 + R() * 0.04, seed = R();
    for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { C.push(x, h - s * 0.1, z); corner.push(cx, cy); K.push(s, seed); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(C, 3)); wg.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2)); wg.setAttribute('k', new THREE.Float32BufferAttribute(K, 2)); wg.setIndex(idx);
  const wmat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 corner, k; uniform float uTime, uChurn; varying vec2 vQ; varying float vS; varying vec3 vL;
${LIGHT}
void main(){ vec3 p = position; p.y += sin(p.x * 9.0 + uTime * 8.0) * sin(p.z * 11.0 - uTime * 6.0) * 0.025 * uChurn;
  vQ = corner; vS = k.y; vL = foamLight(p, normalize(vec3(corner.x * 0.5, 0.6 + corner.y * 0.5, 0.0)));
  vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += corner * k.x * vec2(1.3, 0.8); mv.z += k.x * 0.3; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uNoise; varying vec2 vQ; varying float vS; varying vec3 vL;
void main(){ float n = texture2D(uNoise, vQ * 0.12 + vS * 7.0).r, m = texture2D(uNoise, vQ * 0.5 + vS * 3.0).g;
  float a = smoothstep(1.0, 0.15, length(vQ) + (n - 0.5) * 0.7) * (0.6 + 0.4 * m);
  gl_FragColor = vec4(vL * (0.95 + 0.1 * m), a * 0.45);${OUT}
}` });
  const wisps = new THREE.Mesh(wg, wmat); wisps.frustumCulled = false; wisps.renderOrder = 3; grp.add(wisps);

  const mid = new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2), [va, vb] = v.set?.vol?.sample(mid.x, y + 0.3, mid.z) || [0.2, 0.3];
  const c = new THREE.Color(), c2 = new THREE.Color(), grey = new THREE.Color();
  // Foam scatters light until much of its colour is lost.
  const whiten = (col, k) => { const l = col.r * 0.3 + col.g * 0.59 + col.b * 0.11; return col.lerp(grey.setRGB(l, l, l * 1.04), k); };
  let t = 0;
  grp.userData.update = (dt, churn = 0) => {
    t += dt; U.uChurn.value += (churn - U.uChurn.value) * Math.min(1, dt * 4);
    const I = v.ins || {}, e = c.copy(G.uBake.value).multiplyScalar(va).add(c2.copy(G.uBake2.value).multiplyScalar(vb)).multiplyScalar(0.42);
    const amb = (I.amb || 0.1) * 0.5; e.r += amb; e.g += amb; e.b += amb;
    whiten(e, 0.7);
    const l = Math.max(1e-3, e.r * 0.3 + e.g * 0.59 + e.b * 0.11), want = Math.min(0.66, Math.max(0.3, l * 1.5));
    e.multiplyScalar(want / l);
    U.uAmbC.value.copy(e).multiplyScalar(0.5); U.uKeyC.value.copy(e).multiplyScalar(0.7);
    const near = (v.set?.lights || []).concat(v.extraLights).filter(q => !q.off && (!q.gate || q.gate.visible) && (q.dyn || q.gate))
      .map(q => [q, Math.hypot(q.p[0] - mid.x, q.p[1] - mid.y, q.p[2] - mid.z)]).filter(([, d]) => d < 4).sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < NL; i++) {
      const q = near[i]?.[0];
      if (!q) { U.uLC.value[i].setRGB(0, 0, 0); continue; }
      const fl = q.k === 'candle' ? 0.93 + 0.07 * Math.sin(t * 9 + i * 3) : 1;
      U.uLP.value[i].set(q.p[0], q.p[1], q.p[2], 0.6);
      whiten(U.uLC.value[i].set(q.c), 0.45).multiplyScalar(q.i * fl * 0.45);
    }
  };
  grp.userData.update(1);
  grp.userData.dispose = () => { geo.dispose(); mat.dispose(); wg.dispose(); wmat.dispose(); };
  return grp;
}
