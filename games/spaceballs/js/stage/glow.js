// Small live effects that belong to sets: energy bars, halos and light cones.
import * as THREE from '../gfx/three.js';
import { U, noiseTexture } from '../gfx/materials.js';

const VS = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){ vUv = uv; vP = position; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`;

// A column of glowing energy, drawn on an open cylinder.
export function energy(color, k = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, tN: { value: noiseTexture() }, uC: { value: new THREE.Color(color) }, uK: { value: k } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: VS,
    fragmentShader: `uniform float uTime, uK; uniform sampler2D tN; uniform vec3 uC; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){ float f = abs(dot(normalize(vN), normalize(vV)));
      float n = texture2D(tN, vec2(vUv.x + vP.x*.37, vP.y*.35 - uTime*.6)).r, m = texture2D(tN, vec2(vP.x*.11, vP.y*1.3 + uTime*.25)).g;
      float core = pow(f, 3.), body = pow(f, 1.2);
      vec3 c = uC*(body*(.75 + .5*n) + core*.8*(.7 + .6*m)) + uC*pow(f, 8.)*.3;
      gl_FragColor = vec4(c*uK, 1.); }`,
  });
}

// Merge open cylinders [(x, y0, y1, z, r)] into one geometry.
export function columns(list, n = 12) {
  const P = [], N = [], T = [], I = [];
  for (const [x, y0, y1, z, r] of list) {
    const o = P.length / 3;
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      P.push(x + c * r, y0, z + s * r, x + c * r, y1, z + s * r); N.push(c, 0, s, c, 0, s); T.push(i / n, 0, i / n, 1);
      if (i < n) { const b = o + i * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  return g;
}

// A soft round glow that always faces the camera.
export function halo(color, size = 1, k = 1) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: k }, uS: { value: size } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'uniform float uS; varying vec2 vUv; void main(){ vUv = uv*2.-1.; vec4 mv = modelViewMatrix*vec4(0.,0.,0.,1.); mv.xy += position.xy*uS; gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uC; uniform float uK; varying vec2 vUv; void main(){ float d = max(1.-length(vUv), 0.); gl_FragColor = vec4(uC*(d*d*d*.8 + d*d*.2)*uK, 1.); }',
  });
  const me = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); me.frustumCulled = false; me.renderOrder = 12; me.userData.own = me.userData.ownMat = true;
  return me;
}
