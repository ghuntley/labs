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

// Many candle flames in one draw call. list: flat [x, y, z, size, ...].
export function flames(list, k = 1) {
  const n = list.length / 4, P = new Float32Array(n * 12), C = new Float32Array(n * 12), I = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 4; j++) {
      const o = (i * 4 + j) * 3; P[o] = list[i * 4]; P[o + 1] = list[i * 4 + 1]; P[o + 2] = list[i * 4 + 2];
      C[o] = j & 1 ? 1 : -1; C[o + 1] = j & 2 ? 1 : -1; C[o + 2] = list[i * 4 + 3];
    }
    I.set([0, 1, 2, 2, 1, 3].map(v => v + i * 4), i * 6);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aF', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uK: { value: k }, uFl: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aF; uniform float uTime, uFl; varying vec3 vF; varying float vA;
    void main(){ float s = aF.z, ph = fract(sin(dot(position.xz, vec2(12.9898, 78.233)))*437.5453)*40.;
      float f = sin(uTime*9.+ph)*.5 + sin(uTime*13.7+ph*1.7)*.3 + sin(uTime*3.1+ph*.3)*.4;
      vec4 mv = modelViewMatrix*vec4(position + vec3(0., s*.45, 0.), 1.);
      // keep distant flames at least a couple of pixels wide, dimming them to match
      float r = s*2.2, px = -mv.z*.006, grow = max(1., px/r);
      mv.xy += aF.xy*r*grow; mv.x += f*s*.06*uFl*max(aF.y, 0.);
      vF = vec3(aF.xy*2.2, f*uFl); vA = 1./(grow*grow*.6+.4);
      gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uK; varying vec3 vF; varying float vA;
    void main(){ vec2 p = vF.xy; p.y = p.y/(1.+vF.z*.12);
      float y = p.y+.45; float w = .2*sin(clamp(y, 0., 1.)*3.14159)*(1.15-y*.6)+.001;
      float body = (1.-smoothstep(w*.4, w, abs(p.x)))*step(0., y)*step(y, 1.);
      float core = body*(1.-smoothstep(.1, .7, y));
      float d = length(p)/2.2, halo = pow(max(1.-d, 0.), 3.)*.35;
      vec3 c = vec3(1., .55, .18)*body*5. + vec3(1., .85, .6)*core*5. + vec3(1., .5, .15)*halo;
      gl_FragColor = vec4(c*uK*vA*(1.+vF.z*.15), 1.); }`,
  });
  const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 12; me.userData.own = me.userData.ownMat = true;
  return me;
}
