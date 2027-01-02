// Visible background: the procedural sky of core/hdri.js evaluated per pixel, or a panorama.
import * as THREE from '../../three.gl.js';
import { COMMON } from './glsl.js';

const VERT = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.999999; }`;
const FRAG = COMMON + `
varying vec3 vDir;
uniform vec3 uZ, uH, uG, uSunD, uSunC, uTint;
uniform vec4 uP;   // gain, cover, glow, stars
uniform vec4 uP2;  // mode, rotation, disc, disc sharpness
uniform vec4 uFogC;
uniform sampler2D tPano;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5, t = 0.0; for (int i = 0; i < OCT; i++) { s += a * vn(p); t += a; p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s / t; }
void main(){
  vec3 d = normalize(vDir); vec3 c; float cloud = 0.0;
  float mu = dot(d, uSunD);
  if (uP2.x > 0.5) {
    float cs = cos(uP2.y), sn = sin(uP2.y); vec3 r = vec3(cs * d.x - sn * d.z, d.y, sn * d.x + cs * d.z);
    vec2 uv = vec2(atan(r.z, r.x + 1e-7) * 0.15915494 + 0.5, asin(clamp(r.y, -1.0, 1.0)) * 0.31830989 + 0.5);
    c = textureLod(tPano, uv, 0.0).rgb * uP.x * uTint;
  } else {
    float low = 1.0 - smoothstep(0.05, 0.6, uSunD.y);
    float toward = dot(d.xz, uSunD.xz) / max(length(d.xz) * length(uSunD.xz), 1e-4) * 0.5 + 0.5;
    float h = max(d.y, 0.0), t = 1.0 - pow(1.0 - h, 4.0);
    float warm = mix(1.0, 0.35 + 0.9 * toward * toward, low * 0.8);
    float m = max(mu, 0.0), g = uP.z * (0.05 * pow(m, 6.0) + 0.25 * pow(m, 48.0)) * (1.0 + low);
    float avg = (uH.r + uH.g + uH.b) / 3.0;
    vec3 hz = mix(mix(uH, avg * vec3(0.8, 1.05, 1.3), low * (1.0 - toward) * 0.6), uH, toward) * warm;
    c = mix(hz, uZ, t) + uSunC * g * 0.25;
    if (uP.w > 0.0 && d.y > 0.0) {
      vec3 q = d * 220.0, id = floor(q); float s = h31(id);
      if (s > 0.985) c += vec3(0.8, 0.9, 1.0) * uP.w * smoothstep(0.35, 0.0, length(fract(q) - 0.5)) * (s - 0.985) * 60.0 * smoothstep(0.0, 0.2, d.y);
    }
    if (uP.y > 0.0 && d.y > 0.01) {
      vec2 p = d.xz / (d.y + 0.12) * 1.3 + vec2(3.1, 7.7) + kitWind().xz * kitTime() * 0.004;
      float n = fbm(p), th = mix(0.72, 0.25, uP.y);
      cloud = smoothstep(th, th + 0.22, n) * smoothstep(0.01, 0.18, d.y);
      if (cloud > 0.0) {
        float n2 = fbm(p + uSunD.xz * 0.12), lit = clamp(0.55 + (n - n2) * 5.0, 0.0, 1.0);
        vec3 amb = mix(uH, uZ, 0.4) * 0.9 + avg * 0.24;
        vec3 cl = uP.y > 0.85 ? mix(uH, uZ, t) * (0.8 + 0.4 * n) : amb + uSunC * (0.06 + 0.2 * lit + pow(m, 8.0) * 0.6) * (1.0 - uP.y * 0.5);
        c = mix(c, cl, cloud * 0.9);
      }
    }
    if (d.y < 0.0) c = mix(c, uG, smoothstep(0.0, 0.08, -d.y));
    c *= uP.x;
  }
  if (uP2.z > 0.0) {
    float r = uP2.w, ang = acos(clamp(mu, -1.0, 1.0));
    float disc = smoothstep(r * 1.15, r * 0.85, ang);
    c += uSunC * disc * uP2.z * (1.0 - cloud) * smoothstep(-0.02, 0.01, d.y);
  }
  c = mix(c, uFogC.rgb, uFogC.a * (1.0 - smoothstep(-0.05, 0.25, d.y)));
  gl_FragColor = vec4(min(c, vec3(256.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSky(ctx) {
  const u = { kitG: ctx.U.kitG, kitData: ctx.U.kitData, uZ: { value: new THREE.Vector3() }, uH: { value: new THREE.Vector3() }, uG: { value: new THREE.Vector3() }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Vector3() },
    uTint: { value: new THREE.Vector3(1, 1, 1) }, uP: { value: new THREE.Vector4(1, 0, 1, 0) }, uP2: { value: new THREE.Vector4() }, uFogC: { value: new THREE.Vector4() }, tPano: { value: ctx.blank.black } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, defines: { OCT: ctx.features.q >= 2 ? 6 : 3 }, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat);
  mesh.name = 'kit:sky'; mesh.frustumCulled = false; mesh.renderOrder = 1e6; mesh.userData.kitInternal = true; mesh.userData.kit = { noGI: true };
  mesh.matrixAutoUpdate = false;
  return { mesh, u, mat, dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); mat.dispose(); } };
}
