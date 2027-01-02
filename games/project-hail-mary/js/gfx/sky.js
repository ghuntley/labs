// The backdrop: a direction-based sky with sun, clouds, stars, an Orbital arc and
// distant ridgelines, or a plain gradient for boards floating in the dark.
import * as THREE from 'three';

const VS = `varying vec2 vUv; varying vec3 vDir; uniform mat4 uInv; uniform vec3 uEye;
void main(){ vUv = uv; vec4 w = uInv * vec4(position.xy, 1.0, 1.0); vDir = w.xyz / w.w - uEye; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;

const FS = `precision highp float; varying vec2 vUv; varying vec3 vDir;
uniform vec3 uTop, uBot, uGlow, uHor, uSunD, uSunC, uRidgeC, uArcN; uniform float uStars, uClouds, uTime, uAspect, uAurora, uMode, uSunK, uTwin, uRidge, uArc, uNeb, uSeed;
uniform vec2 uPan; uniform sampler2D tNoise;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n2(vec2 p){ return texture2D(tNoise, p).r; }
vec3 stars(vec3 d){
  vec3 c = vec3(0.0);
  for (int i = 0; i < 3; i++) { float s = 70.0 + float(i) * 75.0; vec3 q = d * s, id = floor(q); float r = h3(id + float(i) * 17.0);
    if (r > 0.93) { vec3 o = vec3(h3(id + 3.1), h3(id + 7.7), h3(id + 1.9)) * 0.5 + 0.25; float l = length(fract(q) - o);
      float tw = 0.75 + 0.25 * sin(uTime * (1.0 + r * 3.0) + r * 90.0);
      c += smoothstep(0.24, 0.0, l) * tw * mix(vec3(0.7, 0.8, 1.2), vec3(1.2, 0.9, 0.7), h3(id + 1.3)) * (1.6 - float(i) * 0.45) * (0.4 + 1.6 * pow(h3(id + 5.5), 4.0)); } }
  return c;
}
vec3 aurora(vec2 p, float y){
  float a = n2(vec2(p.x * 0.5 + uTime * 0.01, 0.3)); float yy = y - (a - 0.5) * 0.5;
  float band = smoothstep(0.0, 0.04, yy) * exp(-max(yy, 0.0) * 5.0);
  float rays = 0.35 + texture2D(tNoise, vec2(p.x * 4.0, uTime * 0.02)).g;
  return uAurora * band * rays * mix(vec3(0.1, 1.0, 0.5), vec3(0.5, 0.2, 0.9), clamp(yy * 3.0, 0.0, 1.0));
}
void main(){
  vec3 d = normalize(vDir); vec3 c;
  if (uMode < 0.5) {
    vec2 uv = vUv; vec2 p = (uv - 0.5) * vec2(uAspect, 1.0) + uPan;
    c = mix(uBot, uTop, smoothstep(-0.1, 1.1, uv.y));
    float n = n2(p * 0.35 + vec2(uTime * 0.004, 0.0)) * 0.65 + n2(p * 0.9 - vec2(uTime * 0.006, uTime * 0.002)) * 0.35;
    c = mix(c, c * (0.55 + 1.1 * n) + uGlow * smoothstep(0.45, 0.8, n), uClouds);
    if (uStars > 0.0) c += uStars * stars(d);
    if (uAurora > 0.0) c += aurora(p, uv.y - 0.5);
  } else if (uMode > 1.5) { // deep space
    vec2 q = vec2(atan(d.z, d.x) * 0.5, d.y);
    float band = exp(-pow(dot(d, normalize(vec3(0.5, 0.7, -0.4))) * 2.6, 2.0));
    float n = n2(q * 0.6 + uSeed) * 0.6 + texture2D(tNoise, q * 1.7).g * 0.4;
    float m = smoothstep(0.35, 0.85, n);
    c = uBot + uTop * (0.4 + band) + uGlow * uNeb * m * (0.3 + band) + vec3(0.05, 0.05, 0.08) * band * n;
    c += uStars * stars(d) * (0.7 + band);
  } else {
    // the sky is drawn compressed, so that a low camera still sees some of it
    float e = d.y; float az = atan(d.z, d.x);
    float t = clamp(e * 3.2, 0.0, 1.0);
    c = mix(uHor, uTop, pow(t, 0.6));
    float sd = max(dot(d, uSunD), 0.0);
    c += uSunC * uSunK * (pow(sd, 6.0) * 0.18 + pow(sd, 48.0) * 0.35);
    c += uGlow * exp(-max(e, 0.0) * 14.0) * (0.5 + 0.5 * n2(vec2(az * 0.6, 0.2)));
    if (uStars > 0.0) c += uStars * stars(d) * smoothstep(0.0, 0.12, e);
    if (uArc > 0.0) { // the far side of an Orbital
      float a = dot(d, uArcN); float w = 0.022;
      vec3 ax = normalize(cross(uArcN, vec3(0.0, 1.0, 0.0))), ay = cross(uArcN, ax);
      float u = atan(dot(d, ay), dot(d, ax));
      float body = smoothstep(w, w * 0.8, abs(a)); float plate = smoothstep(0.42, 0.5, abs(fract(u * 2.5) - 0.5));
      float land = n2(vec2(u * 3.0, a * 8.0));
      vec3 ac = mix(vec3(0.25, 0.4, 0.6), vec3(0.5, 0.55, 0.4), smoothstep(0.45, 0.6, land)) * (0.6 + 0.8 * n2(vec2(u * 9.0, a * 20.0)));
      ac = mix(ac, vec3(1.0, 0.95, 0.9), smoothstep(0.55, 0.75, texture2D(tNoise, vec2(u * 5.0, a * 12.0)).g) * 0.6);
      float lit = uStars > 0.3 ? 0.55 : 1.3;
      c = mix(c, ac * lit * (1.0 - plate * 0.8) + c * 0.3, body * uArc * smoothstep(-0.02, 0.1, e));
      c += vec3(0.3, 0.4, 0.6) * exp(-abs(a) * 30.0) * 0.12 * uArc * smoothstep(0.0, 0.1, e);
    }
    if (uAurora > 0.0) c += aurora(vec2(az * 1.5, 0.0), e - 0.05);
    float disc = uStars > 0.3 ? smoothstep(0.99975, 0.99982, sd) * 0.5 : smoothstep(0.9996, 0.99975, sd);
    if (uTwin > 0.0) { vec3 d2 = normalize(uSunD + vec3(0.07, 0.035, -0.05)); float s2 = max(dot(d, d2), 0.0); disc = max(disc, smoothstep(0.99965, 0.9998, s2)); c += uSunC * pow(s2, 90.0) * 0.25 * uSunK; }
    c += uSunC * disc * 6.0 * uSunK;
    if (uClouds > 0.0 && e > -0.05) {
      vec2 q = d.xz / (max(e, 0.0) + 0.12) * 0.11 + vec2(uTime * 0.002, uSeed);
      float n = n2(q) * 0.55 + texture2D(tNoise, q * 2.7 + 0.3).g * 0.3 + texture2D(tNoise, q * 7.0).b * 0.15;
      float cov = smoothstep(0.72 - uClouds * 0.45, 0.95 - uClouds * 0.4, n) * smoothstep(-0.02, 0.06, e);
      float sh = n2(q + uSunD.xz * 0.02);
      vec3 cc = mix(uTop * 0.9 + uHor * 0.3, uHor * 1.15 + uSunC * 0.25 * uSunK, clamp(0.5 + (n - sh) * 5.0, 0.0, 1.0));
      cc += uSunC * pow(sd, 8.0) * 0.5 * uSunK * (1.0 - cov * 0.6) + uGlow * 0.6 * (1.0 - t);
      c = mix(c, cc, cov * 0.85);
    }
    if (uRidge > 0.0) for (int i = 0; i < 3; i++) {
      float f = float(i);
      float r = (n2(vec2(az * (0.35 + f * 0.25) + f * 0.37 + uSeed, 0.1 + f * 0.3)) - 0.25) * 0.16 + (texture2D(tNoise, vec2(az * 2.5 + f, 0.6)).g - 0.5) * 0.015;
      r = r * uRidge * (1.0 - f * 0.28) - 0.005 - f * 0.012;
      float m = smoothstep(r + 0.002, r - 0.002, e);
      vec3 rc = mix(uHor, uRidgeC, 0.25 + f * 0.25);
      rc = mix(rc, uHor, smoothstep(r, r - 0.08, e) * 0.6);
      c = mix(c, rc, m);
    }
    c = mix(c, uHor, smoothstep(-0.02, -0.12, e));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export function makeSky(noise, time) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const C = () => ({ value: new THREE.Color() }), F = (v = 0) => ({ value: v }), V3 = (x = 0, y = 1, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fragmentShader: FS, vertexShader: VS,
    uniforms: { uTop: C(), uBot: C(), uGlow: C(), uHor: C(), uSunC: C(), uRidgeC: C(), uSunD: V3(), uArcN: V3(), uStars: F(), uClouds: F(), uTime: time, uAspect: F(1), uPan: { value: new THREE.Vector2() }, tNoise: { value: noise },
      uAurora: F(), uMode: F(), uSunK: F(), uTwin: F(), uRidge: F(), uArc: F(), uNeb: F(1), uSeed: F(), uInv: { value: new THREE.Matrix4() }, uEye: V3() } }));
  m.frustumCulled = false; m.renderOrder = -100;
  m.onBeforeRender = (r, s, cam) => { const u = m.material.uniforms; u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uEye.value.setFromMatrixPosition(cam.matrixWorld); };
  return m;
}
