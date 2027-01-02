// Self-lit backdrops and surfaces: a morning seen through a door, glows, veils of mist.
import { THREE, own, noise2 } from './build.js';

// Tileable noise in four channels.
export function noiseTex(c) {
  const k = c.kit || c; noiseTex.c ||= new WeakMap();
  if (noiseTex.c.has(k)) return noiseTex.c.get(k);
  const N = 256, d = new Uint8Array(N * N * 4), n = noise2(31);
  const tile = (x, y, s, o) => { // blend four shifted copies so that it wraps
    const u = x / N, v = y / N, f = (a, b) => n.fbm(a * s / N + o, b * s / N + o, 4);
    return (f(x, y) * (1 - u) + f(x - N, y) * u) * (1 - v) + (f(x, y - N) * (1 - u) + f(x - N, y - N) * u) * v;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let q = 0; q < 4; q++) d[(y * N + x) * 4 + q] = Math.max(0, Math.min(255, (tile(x, y, [4, 8, 16, 6][q], q * 50) - 0.5) * 2.2 * 255 + 128));
  const t = own(c, new THREE.DataTexture(d, N, N)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  noiseTex.c.set(k, t); c.stage?.later?.(() => noiseTex.c.delete(k));
  return t;
}

const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const shader = (c, o) => own(c, new THREE.ShaderMaterial({ fog: false, ...o, fragmentShader: o.fragmentShader.replace(/}\s*$/, OUT + '}') }));
const U = v => ({ value: v });
const V3 = a => new THREE.Vector3(...a);

// Sky and open sea painted on a dome, independent of the light indoors. uDay 0..1 brings the morning.
export function seascape(c, o = {}) {
  const u = { tN: U(noiseTex(c)), uT: U(0), uDay: U(0), uGain: U(o.gain ?? 1), uLevel: U(o.level ?? -3), uSun: U(V3(o.sun || [0.5, 0.35, -0.8]).normalize()) };
  const m = shader(c, { uniforms: u, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tN; uniform float uT, uDay, uGain, uLevel; uniform vec3 uSun; varying vec3 vW;
    vec3 sky(vec3 d){
      float h = max(d.y, 0.0);
      vec3 c = mix(vec3(0.55, 0.75, 1.0), vec3(0.06, 0.26, 0.9), pow(clamp(h * 1.6, 0.0, 1.0), 0.5));
      float s = max(dot(d, uSun), 0.0);
      c += vec3(1.0, 0.8, 0.55) * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.8);
      vec2 p = d.xz / (h + 0.15) * 0.16 + uT * 0.002;
      float n = texture2D(tN, p).r * 0.6 + texture2D(tN, p * 2.3).g * 0.4;
      float cl = smoothstep(0.5, 0.64, n) * smoothstep(0.0, 0.05, h);
      float lit = texture2D(tN, p + uSun.xz * 0.02).r;
      c = mix(c, mix(vec3(1.25, 1.05, 0.9), vec3(0.6, 0.62, 0.72), smoothstep(0.4, 0.8, lit)), cl * 0.9);
      return c;
    }
    void main(){
      vec3 d = normalize(vW - cameraPosition); vec3 c;
      if (d.y > -0.002) c = sky(d);
      else {
        float t = (uLevel - cameraPosition.y) / d.y; vec2 p = cameraPosition.xz + d.xz * t;
        float far = clamp(t / 400.0, 0.0, 1.0);
        vec2 a = texture2D(tN, p * 0.05 + vec2(uT * 0.01, uT * 0.006)).rg - 0.5, b = texture2D(tN, p * 0.17 - vec2(uT * 0.02, -uT * 0.013)).gb - 0.5;
        vec3 n = normalize(vec3(a.x + b.x * 0.7, 2.2 + far * 6.0, a.y + b.y * 0.7));
        vec3 r = reflect(d, n); r.y = abs(r.y);
        float f = 0.03 + 0.97 * pow(1.0 - max(dot(-d, n), 0.0), 5.0);
        vec3 deep = mix(vec3(0.0, 0.3, 0.42), vec3(0.01, 0.14, 0.5), sqrt(far));
        c = mix(deep * (0.9 + a.x * 1.5 + b.y), sky(r), f * 0.45);
        float s = max(dot(r, uSun), 0.0); c += vec3(1.0, 0.9, 0.7) * pow(s, 120.0) * 4.0;
        c = mix(c, sky(vec3(d.x, 0.0, d.z)), smoothstep(0.7, 1.0, far) * 0.4);
      }
      vec3 night = mix(vec3(0.012, 0.02, 0.032), vec3(0.002, 0.004, 0.008), clamp(abs(d.y) * 3.0, 0.0, 1.0)) * (0.6 + 0.8 * dot(c, vec3(0.33)));
      gl_FragColor = vec4(mix(night, c * uGain, uDay), 1.0);
    }` });
  const me = new THREE.Mesh(new THREE.SphereGeometry(o.r || 900, 32, 16), m);
  me.userData.own = true; me.renderOrder = 1001; me.frustumCulled = false; (o.parent || c.root).add(me);
  return { mesh: me, u };
}

// A soft column or pool of light drawn additively on any geometry, fading along v.
export function beamMat(c, col, k = 1, o = {}) {
  const u = { uC: U(new THREE.Color(col)), uK: U(k), uT: U(0), tN: U(noiseTex(c)) };
  return shader(c, { uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uK, uT; uniform sampler2D tN; varying vec2 vU; varying float vF;
    void main(){ float n = texture2D(tN, vec2(vU.x * 2.0, vU.y * 0.5 - uT * ${o.speed ?? '0.1'})).r;
      float a = pow(vF, ${o.edge ?? '2.0'}) * smoothstep(0.0, ${o.in ?? '0.1'}, vU.y) * (1.0 - smoothstep(${o.out ?? '0.3'}, 1.0, vU.y));
      gl_FragColor = vec4(uC * uK * a * (0.5 + n), 1.0); }` });
}

// Drifting sheets of mist lying flat.
export function mistMat(c, col, k = 0.3, o = {}) {
  const u = { uC: U(new THREE.Color(col)), uK: U(k), uT: U(0), tN: U(noiseTex(c)), uS: U(o.scale ?? 0.02) };
  return shader(c, { uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uC; uniform float uK, uT, uS; uniform sampler2D tN; varying vec2 vU; varying vec3 vW;
    void main(){ vec2 p = vW.xz * uS + vW.y * 0.13; float n = texture2D(tN, p + uT * vec2(0.004, 0.002)).r * 0.6 + texture2D(tN, p * 2.7 - uT * 0.006).g * 0.5;
      vec2 e = abs(vU - 0.5) * 2.0; float edge = 1.0 - smoothstep(0.5, 1.0, max(e.x, e.y));
      vec3 v = vW - cameraPosition; float d = length(v); float graze = smoothstep(0.0, 0.12, abs(v.y) / d);
      gl_FragColor = vec4(uC, uK * smoothstep(0.3, 0.8, n) * edge * graze * smoothstep(1.0, 8.0, d)); }` });
}

// A flat glow with radial falloff, for windows of light and far fires.
export function glowMat(c, col, k = 1) {
  const u = { uC: U(new THREE.Color(col)), uK: U(k) };
  return shader(c, { uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform float uK; varying vec2 vU; void main(){ float r = max(1.0 - length(vU), 0.0); gl_FragColor = vec4(uC * uK * r * r, 1.0); }' });
}

// A wheeling storm over the city, lit from beneath.
export function storm(c, o = {}) {
  const u = { tN: U(noiseTex(c)), uT: U(0), uK: U(o.k ?? 1), uFlash: U(0), uDark: U(new THREE.Color(...(o.dark || [0.004, 0.007, 0.01]))), uLit: U(new THREE.Color(...(o.lit || [0.05, 0.08, 0.1]))), uCore: U(new THREE.Color(...(o.core || [0.1, 0.25, 0.4]))), uGlow: U(o.glow ?? 1) };
  const m = shader(c, { uniforms: u, side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D tN; uniform float uT, uK, uFlash, uGlow; uniform vec3 uDark, uLit, uCore; varying vec3 vW;
    void main(){
      vec3 d = normalize(vW - cameraPosition); float h = max(d.y, 0.0);
      vec2 p = d.xz / (h + 0.12); float r = length(p), a = atan(p.y, p.x) + uT * 0.02 + 1.5 / (r + 0.6);
      vec2 q = vec2(cos(a), sin(a)) * r * 0.12;
      float n = texture2D(tN, q).r * 0.55 + texture2D(tN, q * 2.6 + uT * 0.004).g * 0.3 + texture2D(tN, q * 6.0).b * 0.15;
      float l = texture2D(tN, q * 0.97).r - texture2D(tN, q).r;
      float cover = smoothstep(0.3, 0.65, n);
      vec3 c = mix(uDark, uLit, clamp(n * 1.2 - 0.2 + l * 6.0, 0.0, 1.0));
      c += uCore * uGlow * exp(-r * 1.2) * (0.4 + n);
      c += uLit * uFlash * (0.5 + n * 2.0);
      gl_FragColor = vec4(c, uK * mix(0.55, 1.0, cover) * smoothstep(-0.02, 0.1, d.y));
    }` });
  const me = new THREE.Mesh(new THREE.SphereGeometry(o.r || 1500, 32, 16), m);
  me.userData.own = true; me.renderOrder = -5; me.frustumCulled = false; c.root.add(me);
  return { mesh: me, u };
}
