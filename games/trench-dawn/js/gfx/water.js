// Flood water on the trench floor, mirroring the scene through a planar reflection.
import * as THREE from 'three';
import { COMMON } from './shade.js';
import { RIPPLE } from './world.js';

export const MAXR = 8;
export function buildWater(U, scene) {
  const u = { ...U, uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uRain: { value: 1 },
    uRings: { value: Array.from({ length: MAXR }, () => new THREE.Vector4(0, 0, -10, 0)) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${COMMON}
${RIPPLE}
uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflOn, uRain; uniform vec4 uRings[${MAXR}];
varying vec3 vW;
void main(){
  vec3 v = normalize(cameraPosition - vW);
  vec2 uv = vW.xz;
  vec2 sw = (texture2D(uNoise, uv*0.23 + vec2(uTime*0.02, uTime*0.013)).gb - 0.5) * 0.16
          + (texture2D(uNoise, uv*0.71 - vec2(uTime*0.03, -uTime*0.02)).ba - 0.5) * 0.10;
  vec2 d = sw + ripples(uv*1.3, uTime) * 0.22 * uRain + ripples(uv*2.1+3.0, uTime*1.2) * 0.12 * uRain;
  for (int i = 0; i < ${MAXR}; i++) {
    vec4 R = uRings[i]; float age = uTime - R.z;
    if (age < 0.0 || age > 2.5) continue;
    vec2 o = uv - R.xy; float l = length(o) + 1e-3;
    float front = age * 0.9;
    float wv = sin((l - front) * 22.0) * exp(-abs(l - front + 0.25) * 4.0) * (1.0 - age / 2.5) * R.w;
    d += o / l * wv * 0.5;
  }
  vec3 n = normalize(vec3(d.x, 1.0, d.y));
  float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  fres = mix(fres, 1.0, 0.06);
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  vec3 refl = uFogCol * 1.5 + uSky + uGlowCol * pow(max(dot(r, uGlowDir), 0.0), 4.0);
  if (uReflOn > 0.5) {
    vec4 rc = uReflMat * vec4(vW, 1.0);
    vec2 ruv = rc.xy / rc.w + d * 0.06;
    refl = texture2D(uRefl, clamp(ruv, 0.002, 0.998)).rgb;
  }
  float silt = texture2D(uNoise, uv*0.15 + uTime*0.005).r;
  vec3 body = mix(vec3(0.035, 0.026, 0.017), vec3(0.075, 0.056, 0.036), silt);
  // Scum and floating debris specks
  float scum = smoothstep(0.62, 0.8, texture2D(uNoise, uv*0.5 + uTime*0.004).g) * 0.5;
  vec3 lit = lightSurface(vW, n, v, body + scum*0.03, 0.75, 0.8, 0.3);
  vec3 col = mix(lit, refl*0.8 + lit*0.3, fres*(1.0-scum));
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}`,
  });
  const g = new THREE.PlaneGeometry(27, 8); g.rotateX(-Math.PI / 2); g.translate(0, 0, 2);
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.userData.noShadow = true;
  scene.add(mesh);
  let ri = 0;
  return { mesh, u, ring(x, z, s = 1) { u.uRings.value[ri] = new THREE.Vector4(x, z, U.uTime.value, s); ri = (ri + 1) % MAXR; } };
}
