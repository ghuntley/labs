// Pool and fountain water: a refracting surface over a tiled floor laced with caustics, and arcing jets.
import * as THREE from '../../../gfx/three.js';
import { G, fogU } from '../../../gfx/materials.js';
import { META } from '../../../gfx/meta.js';

const CAUSTIC = `
float caustic(vec2 p, float t){
  vec2 q = p; float c = 0.0;
  for (int i = 0; i < 3; i++) { float f = float(i);
    q += vec2(sin(q.y * 1.7 + t * 0.9 + f), cos(q.x * 1.9 - t * 0.8 + f * 2.0)) * 0.45;
    c += pow(abs(sin(q.x * 2.3 + f) * sin(q.y * 2.1 - f)), 0.35); }
  c = 1.0 - c / 3.0; return pow(clamp(c * 1.6, 0.0, 1.0), 5.0);
}`;

export function skyOf(v) {
  const L = v.look, info = META.sky[L.sky], n = !!L.night;
  return {
    night: n ? 1 : 0,
    hor: new THREE.Color(...(n ? [0.03, 0.04, 0.06] : info.hor.map(c => c * L.skyI))),
    zen: new THREE.Color(...(n ? [0.008, 0.012, 0.025] : info.zen.map(c => c * L.skyI))),
    light: n ? new THREE.Color(0.05, 0.06, 0.08) : new THREE.Color(...L.sunCol).multiplyScalar(L.sunI * 0.22).add(new THREE.Color(0.25, 0.28, 0.32).multiplyScalar(L.env)),
  };
}

// A rectangular pool. r = [x0, z0, x1, z1]; d = depth at z0 and at z1.
export function pool(v, { r, y, d = [2, 1.2], deep = '#0a4a66', shallow = '#3aa8bc', glow = '#30c0e8' }) {
  const [x0, z0, x1, z1] = r, K = skyOf(v);
  const m = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...fogU, uTime: G.uTime, uNoise: G.uNoise, uSunDir: G.uSunDir, uSunCol: G.uSunCol,
      uR: { value: new THREE.Vector4(x0, z0, x1, z1) }, uD: { value: new THREE.Vector2(d[0] + y, d[1] + y) }, uY: { value: y },
      uDeep: { value: new THREE.Color(deep) }, uShal: { value: new THREE.Color(shallow) }, uHor: { value: K.hor }, uZen: { value: K.zen }, uLight: { value: K.light },
      uGlow: { value: new THREE.Color(glow).multiplyScalar(K.night ? 0.9 : 0) }, uRip: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: `#include <common>
#include <fog_pars_vertex>
varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `#include <common>
#include <fog_pars_fragment>
varying vec3 vW; uniform float uTime, uY; uniform vec4 uR, uRip; uniform vec2 uD; uniform vec3 uDeep, uShal, uHor, uZen, uLight, uGlow, uSunDir, uSunCol; uniform sampler2D uNoise;
${CAUSTIC}
void main(){
  vec2 p = vW.xz; float t = uTime;
  vec2 a = texture2D(uNoise, p * 0.21 + vec2(t * 0.021, t * 0.013)).rg - 0.5, b = texture2D(uNoise, p * 0.53 - vec2(t * 0.017, -t * 0.025)).gb - 0.5;
  vec2 g = a * 0.22 + b * 0.14 + vec2(sin(p.x * 3.1 + t * 1.3), sin(p.y * 2.7 - t * 1.1)) * 0.012;
  vec2 rd = p - uRip.xy; float rl = length(rd); g += rd / max(rl, 0.01) * sin(rl * 14.0 - t * 5.0) * 0.08 * uRip.z * exp(-rl * 0.7);
  vec3 N = normalize(vec3(g.x, 1.0, g.y)); vec3 V = normalize(cameraPosition - vW);
  float fr = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  vec3 sky = mix(uHor, uZen, pow(R.y, 0.6)); sky = mix(sky * vec3(0.35, 0.45, 0.3), sky, smoothstep(0.08, 0.4, R.y));
  // follow the refracted ray to the floor or a wall
  vec3 T = refract(-V, N, 0.75);
  float dep = mix(uD.x, uD.y, clamp((p.y - uR.y) / (uR.w - uR.y), 0.0, 1.0));
  float tf = dep / max(-T.y, 0.05);
  vec2 inv = 1.0 / (T.xz + 1e-5); vec2 tw = max((uR.xy - p) * inv, (uR.zw - p) * inv); float twall = min(tw.x, tw.y);
  float tt = min(tf, twall); vec3 H = vW + T * tt;
  vec2 uv = twall < tf ? (tw.x < tw.y ? H.zy : H.xy) : H.xz;
  vec2 tl = abs(fract(uv * 4.0) - 0.5); float grout = smoothstep(0.44, 0.5, max(tl.x, tl.y)) * (1.0 - smoothstep(4.0, 16.0, length(cameraPosition - vW)));
  vec3 tile = mix(uShal, uShal * 0.7, grout) * (twall < tf ? 0.72 : 1.0);
  float cs = caustic(H.xz * 1.9 + H.y * 0.5, t) * 1.0 + caustic(H.xz * 3.1 + 3.0, t * 1.2) * 0.5;
  vec3 lit = tile * (uLight * (0.8 + cs * 0.9) + uGlow * (0.4 + cs * 0.7));
  float fogw = 1.0 - exp(-tt * 0.42);
  vec3 body = mix(lit, uDeep * (uLight * 1.4 + uGlow), fogw);
  float sp = pow(max(dot(R, uSunDir), 0.0), 400.0) * 12.0 + pow(max(dot(R, uSunDir), 0.0), 40.0) * 0.15;
  vec3 col = mix(body, sky, fr) + uSunCol * sp;
  float edge = min(min(p.x - uR.x, uR.z - p.x), min(p.y - uR.y, uR.w - p.y));
  col = mix(col, uLight * 0.9 + uGlow, (1.0 - smoothstep(0.0, 0.06, edge)) * 0.35);
  gl_FragColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`,
  });
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, m); mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  return mesh;
}

// A round basin of water.
export function basin(v, x, y, z, r, color = '#1c3a44', glow = '#4a80d0') {
  const K = skyOf(v);
  const m = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...fogU, uTime: G.uTime, uNoise: G.uNoise, uC: { value: new THREE.Color(color) }, uHor: { value: K.hor }, uZen: { value: K.zen }, uLight: { value: K.light },
      uGlow: { value: new THREE.Color(glow).multiplyScalar(K.night ? 0.5 : 0) }, uR: { value: r } },
    vertexShader: `#include <common>
#include <fog_pars_vertex>
varying vec3 vW; varying vec2 vL; void main(){ vL = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `#include <common>
#include <fog_pars_fragment>
varying vec3 vW; varying vec2 vL; uniform float uTime, uR; uniform vec3 uC, uHor, uZen, uLight, uGlow; uniform sampler2D uNoise;
${CAUSTIC}
void main(){ float l = length(vL); vec2 a = texture2D(uNoise, vW.xz * 0.4 + uTime * 0.05).rg - 0.5;
  vec2 g = a * 0.3 + vL / max(l, 0.01) * sin(l * 9.0 - uTime * 6.0) * 0.06;
  vec3 N = normalize(vec3(g.x, 1.0, g.y)), V = normalize(cameraPosition - vW), R = reflect(-V, N); R.y = abs(R.y);
  float fr = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  float cs = caustic(vW.xz * 1.6, uTime * 1.5);
  vec3 body = uC * uLight * (1.2 + cs * 2.0) + uGlow * (0.4 + cs * 1.5) * (1.0 - l / uR * 0.6);
  float foam = smoothstep(0.55, 0.8, texture2D(uNoise, vW.xz * 0.9 + uTime * 0.1).b) * 0.25;
  gl_FragColor = vec4(mix(body, mix(uHor, uZen, R.y), fr) + (uLight + uGlow) * foam, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`,
  });
  const geo = new THREE.CircleGeometry(r, 40); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); return mesh;
}

// Jets of water as streaks of droplets. Each jet: { from: [x,y,z], vel: [x,y,z], life, n, spread }.
export function jets(v, list, { color = '#dfeaff', size = 0.09, k = 1 } = {}) {
  const K = skyOf(v), dens = v.q.fx;
  let total = 0; for (const j of list) total += Math.max(4, Math.round((j.n || 60) * dens));
  const P = new Float32Array(total * 3), Vv = new Float32Array(total * 3), S = new Float32Array(total * 2);
  let i = 0, seed = 7; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const j of list) {
    const n = Math.max(4, Math.round((j.n || 60) * dens)), sp = j.spread ?? 0.15;
    for (let q = 0; q < n; q++, i++) {
      P.set(j.from, i * 3); Vv.set([j.vel[0] + (R() - 0.5) * sp, j.vel[1] + (R() - 0.5) * sp, j.vel[2] + (R() - 0.5) * sp], i * 3); S.set([R(), j.life], i * 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aV', new THREE.BufferAttribute(Vv, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(S, 2));
  const c = new THREE.Color(color); if (K.night) c.multiplyScalar(0.5 * k); else c.multiply(K.light).multiplyScalar(1.6 * k);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: K.night ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime: G.uTime, uC: { value: c }, uS: { value: size * (v.H || 720) }, uA: { value: K.night ? 0.5 : 0.55 } },
    vertexShader: `attribute vec3 aV; attribute vec2 aS; uniform float uTime, uS; varying float vA;
      void main(){ float u = fract(aS.x + uTime / aS.y), t = u * aS.y; vec3 p = position + aV * t; p.y -= 4.9 * t * t;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uS * (0.6 + u) / -mv.z, 1.0, 40.0); vA = smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.8, 1.0, u)); }`,
    fragmentShader: `uniform vec3 uC; uniform float uA; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - r * r); gl_FragColor = vec4(uC, a * vA * uA);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const pts = new THREE.Points(geo, m); pts.frustumCulled = false; pts.renderOrder = 6; return pts;
}
