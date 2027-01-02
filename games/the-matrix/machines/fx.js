// Light effects that belong to machines: halos, the cutting laser and its sparks.
import * as THREE from '../vendor/three.module.min.js';
import { ENV } from './material.js';
import { TUNE } from './tuning.js';
import { rng } from './chain.js';

export const FOG = { value: 0 };

/** Camera-facing additive glows in one draw. list: [[x, y, z, size, r, g, b, dx, dy, dz]] (d optional facing). */
export function halos(list, o = {}) {
  const n = list.length, P = new Float32Array(n * 12), C = new Float32Array(n * 16), D = new Float32Array(n * 16), Q = new Float32Array(n * 8), I = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  list.forEach((h, i) => {
    for (let c = 0; c < 4; c++) {
      const v = i * 4 + c; P.set([h[0], h[1], h[2]], v * 3); C.set([h[4], h[5], h[6], h[3]], v * 4); D.set([h[7] || 0, h[8] || 0, h[9] || 0, (i * 0.618) % 1], v * 4); Q.set(corners[c], v * 2);
    }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('hc', new THREE.BufferAttribute(C, 4)); g.setAttribute('hd', new THREE.BufferAttribute(D, 4)); g.setAttribute('hq', new THREE.BufferAttribute(Q, 2)); g.setIndex(I);
  g.computeBoundingSphere(); g.boundingSphere.radius += 10;
  const m = new THREE.ShaderMaterial({
    uniforms: { uK: { value: o.k ?? 1 }, uT: { value: 0 }, uExpo: ENV.uExpo, uFog: FOG, uMin: { value: o.min ?? 0.004 } },
    vertexShader: /* glsl */`
      attribute vec4 hc; attribute vec4 hd; attribute vec2 hq; uniform float uK, uT, uExpo, uFog, uMin; varying vec3 vC; varying vec2 vQ;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float s = length(modelMatrix[0].xyz), dist = max(-mv.z, 0.1);
        float face = 1.0;
        if (dot(hd.xyz, hd.xyz) > 0.1) face = smoothstep(-0.25, 0.6, dot(normalize(mat3(modelViewMatrix) * hd.xyz), normalize(-mv.xyz)));
        float size = max(hc.w * s, uMin * dist);
        float keep = min(1.0, hc.w * s / size * 1.5);
        mv.xyz += normalize(-mv.xyz) * min(size * 0.3, dist * 0.5);
        mv.xy += hq * size;
        vQ = hq; vC = hc.rgb * uK * uExpo * face * keep * exp(-uFog * dist) * (0.9 + 0.1 * sin(uT * 5.0 + hd.w * 30.0));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC; varying vec2 vQ;
      void main() { float r = length(vQ); float a = exp(-r * r * 5.0) * 0.5 + exp(-r * r * 22.0) * 0.5; a *= smoothstep(1.0, 0.7, r); gl_FragColor = vec4(vC * a, 1.0); }`,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
  m.userData.atmosphere = false;
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5; mesh.userData.noAO = true; mesh.userData.noGI = true; mesh.name = 'halos';
  return mesh;
}

// ------------------------------------------------------------------ cutting laser
// One mesh holds the beam (a camera-facing ribbon), the flare at the emitter, the bloom where it
// bites, a glowing scar and a shower of sparks. Everything is placed in the vertex shader.
export function laser(R, sparks = 48, color = [1, 0.06, 0.32]) {
  const quads = []; // kind, a, b, c
  quads.push([0, 0, 0, 0], [1, 0, 0, 0], [2, 0, 0, 0], [3, 0, 0, 0], [5, 0, 0, 0]);
  const r = rng(7); for (let i = 0; i < sparks; i++) quads.push([4, r(), r(), r()]);
  const n = quads.length, A = new Float32Array(n * 16), Q = new Float32Array(n * 8), I = [];
  quads.forEach((q, i) => { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((c, j) => { A.set(q, (i * 4 + j) * 4); Q.set(c, (i * 4 + j) * 2); }); I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3));
  g.setAttribute('la', new THREE.BufferAttribute(A, 4)); g.setAttribute('lq', new THREE.BufferAttribute(Q, 2)); g.setIndex(I);
  const U = { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(0, -1, 0) }, uN: { value: new THREE.Vector3(0, 1, 0) }, uT: { value: 0 }, uK: { value: 0 }, uS: { value: 1 },
    uCol: { value: new THREE.Color(...color) }, uExpo: ENV.uExpo, uW: { value: TUNE.laserWidthM }, uG: { value: TUNE.laserGain } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 la; attribute vec2 lq; uniform vec3 uA, uB, uN; uniform float uT, uK, uS, uW;
      varying vec2 vQ; varying float vKind; varying float vI; varying float vLife;
      vec3 h3(float n) { return fract(sin(vec3(n, n + 1.7, n + 3.1)) * vec3(43758.5453, 22578.1459, 19642.3490)); }
      void main() {
        float kind = la.x; vKind = kind; vQ = lq; vI = uK; vLife = 0.0;
        vec3 A = (viewMatrix * vec4(uA, 1.0)).xyz, B = (viewMatrix * vec4(uB, 1.0)).xyz;
        float fl = 0.85 + 0.15 * sin(uT * 71.0) * sin(uT * 37.0);
        vec3 p;
        if (kind < 0.5 || kind > 4.5) {
          float t = lq.y * 0.5 + 0.5; vec3 c = mix(A, B, t); vec3 ax = normalize(B - A); vec3 sd = normalize(cross(ax, normalize(c)));
          float w = (kind < 0.5 ? uW * 4.0 : uW * 16.0) * uS; w = max(w, -c.z * 0.002);
          p = c + sd * lq.x * w; vI *= fl;
        } else if (kind < 2.5) {
          vec3 c = kind < 1.5 ? A : B; float s = (kind < 1.5 ? 0.3 : 1.0) * uS * fl;
          p = c + vec3(lq * s, 0.0) + normalize(-c) * 0.3 * uS;
        } else if (kind < 3.5) {
          // molten pool lying on the surface
          vec3 t1 = normalize(cross(uN, abs(uN.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0))), t2 = cross(uN, t1);
          p = (viewMatrix * vec4(uB + uN * 0.03 + (t1 * lq.x + t2 * lq.y) * 1.0 * uS, 1.0)).xyz;
        } else {
          float life = ${TUNE.sparkLifeSec.toFixed(2)} * (0.5 + la.y);
          float ph = uT / life + la.z * 7.0; float cyc = floor(ph); float age = fract(ph) * life;
          vec3 rnd = h3(cyc * 1.37 + la.w * 91.0) * 2.0 - 1.0;
          vec3 dir = normalize(uN * 0.8 + rnd * 1.1);
          vec3 v0 = dir * ${TUNE.sparkMps.toFixed(1)} * (0.4 + la.y) * uS;
          vec3 gr = vec3(0.0, -9.0, 0.0);
          vec3 w0 = uB + v0 * age + 0.5 * gr * age * age, w1 = w0 - (v0 + gr * age) * 0.035;
          vec3 a = (viewMatrix * vec4(w0, 1.0)).xyz, b = (viewMatrix * vec4(w1, 1.0)).xyz;
          vec3 ax = a - b; float L = length(ax); ax = L > 1e-5 ? ax / L : vec3(0, 1, 0);
          vec3 sd = normalize(cross(ax, normalize(a)));
          float w = max(0.016 * uS, -a.z * 0.0015);
          p = mix(b, a, lq.y * 0.5 + 0.5) + sd * lq.x * w; vLife = age / life;
        }
        gl_Position = projectionMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; uniform float uT, uExpo, uG; varying vec2 vQ; varying float vKind; varying float vI; varying float vLife;
      void main() {
        vec3 c; float r = length(vQ);
        if (vKind < 0.5) {
          float x = abs(vQ.x); float core = exp(-x * x * 14.0); float halo = exp(-x * x * 3.5) * 0.8 * (1.0 - x);
          float pulse = 0.8 + 0.2 * sin(vQ.y * 30.0 - uT * 60.0);
          c = (mix(uCol, vec3(1.0, 0.8, 0.9), 0.35) * core * 1.2 + uCol * halo * 0.6) * uG * pulse;
        } else if (vKind > 4.5) {
          float x = abs(vQ.x); c = uCol * exp(-x * x * 5.0) * 0.03 * uG * (0.6 + 0.4 * sin(vQ.y * 9.0 + uT * 13.0));
        } else if (vKind < 1.5) {
          c = mix(uCol, vec3(1.0), exp(-r * r * 30.0)) * exp(-r * r * 6.0) * uG * 0.5;
        } else if (vKind < 2.5) {
          float star = exp(-abs(vQ.y) * 40.0) * exp(-abs(vQ.x) * 3.0) * 0.5;
          c = (mix(uCol, vec3(1.0, 0.9, 0.85), exp(-r * r * 12.0)) * (exp(-r * r * 6.0) * 0.12 + exp(-r * r * 40.0) * 1.2) + uCol * star) * uG * 0.5 * smoothstep(1.0, 0.8, r);
        } else if (vKind < 3.5) {
          float n = 0.7 + 0.3 * sin(vQ.x * 17.0 + uT * 9.0) * sin(vQ.y * 13.0 - uT * 7.0);
          c = mix(mix(uCol, vec3(1.0, 0.3, 0.1), 0.4), vec3(1.0, 0.85, 0.8), exp(-r * r * 8.0)) * exp(-r * r * 5.0) * n * uG * 0.4 * smoothstep(1.0, 0.7, r);
        } else {
          float a = (1.0 - vLife) * (1.0 - abs(vQ.x));
          c = mix(vec3(1.0, 0.85, 0.6), vec3(1.0, 0.3, 0.08), vLife) * a * uG;
        }
        gl_FragColor = vec4(c * vI * uExpo, 1.0);
      }`,
  });
  m.userData.atmosphere = false;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; mesh.name = 'laser'; mesh.userData.noAO = true; mesh.userData.noGI = true;
  let light = null;
  return {
    mesh, U,
    set(on, a, b, nrm, t, k, s) {
      mesh.visible = on;
      if (on) { U.uA.value.copy(a); U.uB.value.copy(b); U.uN.value.copy(nrm); U.uT.value = t; U.uK.value = k; U.uS.value = s; }
      if (on && !light && sparks && R.fxAddLight) light = R.fxAddLight({ pos: [b.x, b.y, b.z], color: new THREE.Color(1, 0.25, 0.4), intensity: 0, range: 9 * s, volumetric: 0.15 });
      if (light) { light.visible = on; if (on) { light.position.copy(b).addScaledVector(nrm, 0.5 * s); light.intensity = 8 * k * s * s * (0.8 + 0.2 * Math.sin(t * 50)); } }
    },
    dispose() { g.dispose(); m.dispose(); light?.remove?.(); light = null; mesh.removeFromParent(); },
  };
}
