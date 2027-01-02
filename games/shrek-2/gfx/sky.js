// Sky dome with sun, moon, stars and ray-marched clouds, and the lighting environment built from it and an HDRI.
import * as THREE from '../vendor/three.module.min.js';
import { U, GLSL_COMMON, GLSL_FOG, FSQ_VERT } from './shared.js';
import { HDRI } from './hdridata.js';
import { rng } from '../core/math.js';
import { luma } from './look.js';

const u = value => ({ value });
const c3 = () => u(new THREE.Color());

export function fullscreen() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g); mesh.frustumCulled = false;
  const cam = new THREE.Camera();
  return (r, mat, target) => { mesh.material = mat; r.setRenderTarget(target); r.render(mesh, cam); };
}

// Tileable 3D noise: R billowy base shape, G finer erosion.
function noise3D(N = 48) {
  const R = rng(11), data = new Uint8Array(N * N * N * 4);
  const worley = cells => {
    const pts = Float32Array.from({ length: cells * cells * cells * 3 }, () => R()), out = new Float32Array(N * N * N);
    for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const fx = x / N * cells, fy = y / N * cells, fz = z / N * cells, cx = fx | 0, cy = fy | 0, cz = fz | 0; let best = 9;
      for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) {
        const a = cx + l, b = cy + j, c = cz + k, p = (((c + cells) % cells * cells + (b + cells) % cells) * cells + (a + cells) % cells) * 3;
        const dx = a + pts[p] - fx, dy = b + pts[p + 1] - fy, dz = c + pts[p + 2] - fz, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d;
      }
      out[i] = 1 - Math.min(1, Math.sqrt(best));
    }
    return out;
  };
  const value = cells => {
    const g = Float32Array.from({ length: cells ** 3 }, () => R()), out = new Float32Array(N ** 3), at = (x, y, z) => g[((z % cells) * cells + (y % cells)) * cells + (x % cells)];
    const s = t => t * t * (3 - 2 * t);
    for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const fx = x / N * cells, fy = y / N * cells, fz = z / N * cells, a = fx | 0, b = fy | 0, c = fz | 0, tx = s(fx - a), ty = s(fy - b), tz = s(fz - c);
      const L = (p, q, t) => p + (q - p) * t;
      out[i] = L(L(L(at(a, b, c), at(a + 1, b, c), tx), L(at(a, b + 1, c), at(a + 1, b + 1, c), tx), ty), L(L(at(a, b, c + 1), at(a + 1, b, c + 1), tx), L(at(a, b + 1, c + 1), at(a + 1, b + 1, c + 1), tx), ty), tz);
    }
    return out;
  };
  const w1 = worley(4), w2 = worley(8), w3 = worley(12), v1 = value(4), v2 = value(8), v3 = value(16);
  for (let i = 0; i < N ** 3; i++) {
    const w = w1[i] * 0.6 + w2[i] * 0.28 + w3[i] * 0.12, v = v1[i] * 0.55 + v2[i] * 0.3 + v3[i] * 0.15;
    data[i * 4] = Math.min(255, Math.max(0, ((w * 0.6 + v * 0.4 - 0.5) * 2.6 + 0.5) * 255));
    data[i * 4 + 1] = Math.min(255, Math.max(0, ((w2[i] * 0.5 + w3[i] * 0.5 - 0.48) * 2.2 + 0.5) * 255));
    data[i * 4 + 2] = v2[i] * 255; data[i * 4 + 3] = 255;
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

const SKY_PARS = /* glsl */`
uniform vec3 uTop, uMid, uHor, uGround, uGlowC, uDiscD, uDiscC, uMoonD, uCloudC, uCloudS;
uniform vec4 uP;   // disc, disc radius, glow, glow size
uniform vec4 uQ;   // stars, moon, moon radius, cover
uniform vec4 uC;   // cloud scale, cirrus, drift x, drift z
uniform vec4 uFog, uFogP; uniform vec3 uFogSun, uFogD;
uniform float uTime, uFlash;
uniform sampler2D tNoise;
${GLSL_COMMON}
${GLSL_FOG}
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(uHor, uMid, 1. - exp(-h * 9.));
  c = mix(c, uTop, smoothstep(.08, .7, h));
  vec3 L = uQ.y > 0. && uP.x <= 0. ? uMoonD : uDiscD;
  float s = max(dot(d, L), 0.), k = uP.w;
  // broad glow that hugs the horizon, and a tighter halo
  float band = exp(-h * 5. / k) * pow(max(dot(normalize(vec3(d.x, 0., d.z) + 1e-5), normalize(vec3(L.x, 0., L.z) + 1e-5)) * .5 + .5, 0.), 3.) * (1. - smoothstep(.1, .6, L.y));
  c += uGlowC * uP.z * (pow(s, 8. / k) * .18 + pow(s, 60. / k) * .4 + band * .25);
  return c;
}
vec3 skyFog(vec3 c, vec3 d){
  if (uFog.a <= 0.) return c;
  vec3 ro = vec3(0., uFogP.x + 2., 0.);
  float a = s2FogAmount(ro, d, 2500., uFog, uFogP) * exp(-max(d.y, 0.) * 9.);
  return mix(c, s2FogColor(d, uFog.rgb, uFogSun, uFogD), a);
}
// clouds live in an azimuth / elevation map with more texels near the horizon
vec2 domeUv(vec3 d){ return vec2(atan(d.z, d.x) / 6.2831853 + .5, sqrt(clamp(asin(clamp(d.y, 0., 1.)) / 1.5707963, 0., 1.))); }
vec3 domeDir(vec2 uv){ float a = (uv.x - .5) * 6.2831853, e = uv.y * uv.y * 1.5707963; return vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)); }
`;

const CLOUDS = steps => /* glsl */`
precision highp sampler3D;
varying vec2 vUv;
${SKY_PARS}
uniform sampler3D tN3;
const float R0 = 22., B0 = 1., B1 = 1.75;
float cover(vec2 p){
  vec2 q = p * .022 / uC.x + uC.zw;
  float n = textureLod(tNoise, q, 0.).r * .6 + textureLod(tNoise, q * 2.3 + .3, 0.).g * .4;
  n = s2Sat((n - .5) * 2.4 + .5);
  float k = uQ.w;
  return s2Sat((n - (1. - k) * .95 + .1) * 3. + max(k - .7, 0.) * 3.) * smoothstep(0., .1, k);
}
float dens(vec3 p, float h, int fine){
  if (h < 0. || h > 1.) return 0.;
  float cv = cover(p.xz);
  if (cv <= 0.) return 0.;
  float top = mix(.45, 1., cv);
  float prof = smoothstep(0., .12, h) * (1. - smoothstep(top * .2, top, h));
  vec3 q = p * .32 / uC.x + vec3(uC.z, .3, uC.w);
  float n = textureLod(tN3, q, 0.).r;
  float d = s2Sat((cv * prof * 1.25 - (1. - n) * .95) * 3.);
  if (fine > 0 && d > 0. && d < 1.) d = s2Sat((d - (1. - textureLod(tN3, q * 3.7, 0.).g) * .4) * 1.5);
  return d;
}
float shell(vec3 ro, vec3 rd, float r){ float b = dot(ro, rd), c = dot(ro, ro) - r * r; return -b + sqrt(max(b * b - c, 0.)); }
float hgt(vec3 p){ return (length(p) - R0 - B0) / (B1 - B0); }
void main(){
  vec3 d = domeDir(vUv);
  vec3 S = uQ.y > 0. && uP.x <= 0. ? uMoonD : uDiscD;
  vec3 L = normalize(vec3(S.x, max(S.y, .3), S.z));
  vec3 ro = vec3(0., R0, 0.);
  float t0 = shell(ro, d, R0 + B0), t1 = min(shell(ro, d, R0 + B1), t0 + 4.5);
  float st = (t1 - t0) / ${steps}.;
  float j = s2Ign(gl_FragCoord.xy);
  float T = 1., tHit = 0., wHit = 0.; vec3 acc = vec3(0.);
  float mu = max(dot(d, S), 0.);
  for (int i = 0; i < ${steps}; i++) {
    float t = t0 + (float(i) + j) * st;
    vec3 p = ro + d * t; float h = hgt(p);
    float dn = dens(p, h, ${steps > 16 ? 1 : 0});
    if (dn > .01) {
      float od = 0.;
      for (int k = 0; k < ${steps > 20 ? 5 : 3}; k++) { float s = ${steps > 20 ? '.05 * exp2(float(k))' : '.08 * exp2(float(k) * 1.5)'}; vec3 q = p + L * s; od += dens(q, hgt(q), 0) * s * ${steps > 20 ? '.7' : '1.'}; }
      float lit = max(exp(-od * 5.), exp(-od * 1.2) * .35);
      float amb = s2Sat(h * 1.6);
      vec3 c = mix(uCloudS * (.75 + .45 * amb), uCloudC * 1.1, s2Sat(lit * (.6 + .5 * amb) + amb * .12));
      c += uGlowC * uP.z * (pow(mu, 12.) * .6 * (1. - dn * .6) + pow(mu, 3.) * .1) * (.25 + lit);
      float a = 1. - exp(-dn * st * 14.);
      acc += T * a * c; tHit += T * a * t; wHit += T * a; T *= 1. - a;
      if (T < .03) break;
    }
  }
  float a = 1. - T;
  float dist = wHit > 0. ? tHit / wHit : t0;
  float haze = 1. - exp(-max(dist - 2., 0.) * .09);
  acc = mix(acc, skyBase(d) * a, haze * .75);
  gl_FragColor = vec4(acc, a) * smoothstep(.0, .05, d.y);
}`;

const DOME_VERT = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }';
const DOME = /* glsl */`
varying vec3 vDir;
${SKY_PARS}
uniform sampler2D tClouds;
vec3 stars(vec3 d){
  vec3 acc = vec3(0.);
  for (int i = 0; i < 2; i++) {
    float sc = i == 0 ? 90. : 190.;
    vec3 p = d * sc, id = floor(p), f = fract(p) - .5;
    vec3 h = s2Hash33(id + float(i) * 17.);
    if (h.x > (i == 0 ? .93 : .9)) {
      vec3 o = (s2Hash33(id + 5.1) - .5) * .6;
      float r = length(f - o);
      float tw = .7 + .3 * sin(uTime * (1. + h.y * 3.) + h.z * 40.);
      acc += mix(vec3(.7, .8, 1.), vec3(1., .9, .75), h.y) * smoothstep(.16, 0., r) * tw * (i == 0 ? 2.2 : .8) * (.3 + h.z);
    }
  }
  return acc;
}
void main(){
  vec3 d = normalize(vDir);
  vec3 c = skyBase(d);
  if (d.y > -.05) {
    float up = smoothstep(0., .2, d.y);
    if (uQ.x > 0.) {
      c += stars(d) * uQ.x * up;
      float mw = exp(-pow(abs(dot(d, normalize(vec3(.6, .3, .7)))) * 5., 2.)) * texture2D(tNoise, d.xz * .8 + d.y).r;
      c += vec3(.02, .025, .05) * mw * uQ.x * up;
    }
    if (uC.y > 0. && d.y > 0.) {
      vec2 p = mat2(.8, .6, -.6, .8) * (d.xz / (d.y + .3));
      float n = texture2D(tNoise, p * vec2(.18, .4) + uC.zw).r * .6 + texture2D(tNoise, p * vec2(.35, 1.1)).g * .4;
      c = mix(c, uCloudC, smoothstep(.55, .9, n) * uC.y * .35 * smoothstep(.08, .4, d.y));
    }
    // sun
    if (uP.x > 0.) {
      float a = acos(clamp(dot(d, uDiscD), -1., 1.)), r = uP.y;
      float disc = 1. - smoothstep(r * .92, r, a);
      float limb = 1. - .3 * smoothstep(0., r, a);
      float big = smoothstep(.04, .1, r);
      c += uDiscC * uP.x * exp(-max(a - r, 0.) / (r * .8 + .01)) * mix(.8, .5, big);
      c = mix(c, mix(uDiscC, vec3(1.2, 1.1, .8), .6 * big) * mix(16., 4., big) * limb * max(uP.x, .5), disc * smoothstep(-.02, .01, d.y));
    }
    // moon
    if (uQ.y > 0.) {
      float cs = dot(d, uMoonD), r = uQ.z;
      vec3 X = normalize(cross(vec3(0., 1., 0.), uMoonD) + 1e-5), Y = cross(uMoonD, X);
      vec2 m = vec2(dot(d, X), dot(d, Y)) / sin(r);
      float l = length(m);
      if (cs > 0.) {
        c += vec3(.35, .45, .8) * uQ.y * (exp(-max(l - 1., 0.) * 1.6) * .25 + exp(-max(l - 1., 0.) * .35) * .06);
        if (l < 1.05) {
          float z = sqrt(max(1. - l * l, 0.));
          vec2 q = m / (z + .6);
          float mare = smoothstep(.42, .62, texture2D(tNoise, q * .35 + .2).r);
          float cr = texture2D(tNoise, q * 1.3).g, fine = texture2D(tNoise, q * 2.1).b;
          float v = mix(1., .55, mare) * (.85 + .3 * cr) * (.92 + .16 * fine) * (.75 + .25 * z);
          vec3 mc = vec3(.72, .84, 1.1) * v * 1.25;
          c = mix(c, mc, (1. - smoothstep(.97, 1., l)) * uQ.y * smoothstep(-.02, .03, d.y));
        }
      }
    }
    #ifdef CLOUDS
    if (uQ.w > 0. && d.y > 0.) { vec4 cl = textureLod(tClouds, domeUv(d), 0.);
      // a storybook sun or moon is never hidden
      float hero = uQ.y > 0. ? uQ.z * step(.5, uQ.y) : uP.y * step(.5, uP.x);
      if (hero > .05) { float o = acos(clamp(dot(d, uQ.y > 0. ? uMoonD : uDiscD), -1., 1.)); cl *= mix(.15, 1., smoothstep(hero * .8, hero * 2.2, o)); }
      c = c * (1. - cl.a) + cl.rgb; }
    #else
    if (uQ.w > 0. && d.y > 0.) {
      vec2 p = d.xz / (d.y + .1) * .08 / uC.x + uC.zw;
      float n = texture2D(tNoise, p).r * .7 + texture2D(tNoise, p * 3.).g * .3;
      float a = smoothstep(1. - uQ.w * .8 - .1, 1.25 - uQ.w * .8, n + .1) * smoothstep(0., .15, d.y);
      c = mix(c, mix(uCloudS, uCloudC, .65), a * .9);
    }
    #endif
  }
  c = skyFog(c, d);
  c = mix(c, mix(uGround, c, .35), smoothstep(-.01, -.25, d.y));
  c += uFlash * vec3(.6, .7, 1.);
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The light that surrounds the scene, as an equirectangular map.
const ENV = /* glsl */`
varying vec2 vUv;
${SKY_PARS}
uniform sampler2D tHdri, tClouds;
uniform vec3 uAmb, uHdriK, uGroundL, uSkyK, uKey;
uniform vec4 uE; // rotation, hdri mix, interior, has hdri
void main(){
  float a = (vUv.x - .5) * 6.2831853, e = (vUv.y - .5) * 3.14159265;
  vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e));
  vec3 sky = skyBase(d);
  #ifdef CLOUDS
  if (uQ.w > 0. && d.y > 0.) { vec4 cl = textureLod(tClouds, domeUv(d), 0.); sky = sky * (1. - cl.a) + cl.rgb; }
  #endif
  sky = mix(sky * uSkyK, uGroundL, smoothstep(.02, -.15, d.y));
  vec3 c = sky;
  if (uE.w > 0.) {
    vec3 h = pow(texture2D(tHdri, vec2(vUv.x + uE.x, vUv.y)).rgb, vec3(2.2));
    h = min(h / max(1. - h, .04), vec3(16.));
    // keep the photograph's structure, in the colours of this light
    vec3 tinted = mix(h * uHdriK, s2Luma(h) * uAmb * 2., .7);
    c = mix(sky, tinted, uE.y);
    c = mix(c, mix(c, uGroundL, .6), smoothstep(0., -.3, d.y) * (1. - uE.z));
  }
  // a soft bright patch where the key comes from gives metals and eyes something to catch
  float s = max(dot(d, uFogD), 0.);
  c += uKey * (pow(s, 24.) * .5 + pow(s, 4.) * .08);
  gl_FragColor = vec4(c, 1.);
}`;

export class Sky {
  constructor(renderer, T, q, hdr) {
    this.r = renderer; this.T = T; this.hdr = hdr; this.draw = fullscreen();
    this.u = {
      uTop: c3(), uMid: c3(), uHor: c3(), uGround: c3(), uGlowC: c3(), uDiscD: u(new THREE.Vector3(0, 1, 0)), uDiscC: c3(), uMoonD: u(new THREE.Vector3(0, 1, 0)), uCloudC: c3(), uCloudS: c3(),
      uP: u(new THREE.Vector4()), uQ: u(new THREE.Vector4()), uC: u(new THREE.Vector4(1, 0, 0.13, 0.37)),
      uFog: u(new THREE.Vector4()), uFogP: u(new THREE.Vector4()), uFogSun: U.s2FogSun, uFogD: U.s2SunDir, uTime: U.s2Time, uFlash: u(0), tNoise: U.s2Noise, tClouds: u(null), tN3: u(null),
    };
    this.e = { ...this.u, tHdri: u(null), uAmb: c3(), uHdriK: c3(), uGroundL: c3(), uSkyK: c3(), uKey: c3(), uE: u(new THREE.Vector4()) };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial());
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10000; this.mesh.name = 'gfx:sky'; this.mesh.matrixAutoUpdate = false;
    this.probes = new Map();
    if (hdr) { this.pmrem = new THREE.PMREMGenerator(renderer); this.envSrc = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); this.envSrc.texture.mapping = THREE.EquirectangularReflectionMapping; }
    this.setTier(q);
  }

  setTier(q) {
    this.q = q;
    const steps = this.hdr ? q.clouds : 0, defines = steps ? { CLOUDS: 1 } : {};
    this.mesh.material.dispose(); this.cloudMat?.dispose(); this.envMat?.dispose(); this.cloudRT?.dispose(); this.cloudRT = null; this.cloudMat = null;
    this.mesh.material = new THREE.ShaderMaterial({ uniforms: this.u, defines, vertexShader: DOME_VERT, fragmentShader: DOME, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false });
    if (steps) {
      this.n3 ||= noise3D(); this.u.tN3.value = this.n3;
      const w = Math.round(q.sky * 2.5 / 64) * 64;
      this.cloudRT = new THREE.WebGLRenderTarget(w, w / 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, wrapS: THREE.RepeatWrapping });
      this.cloudMat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: FSQ_VERT, fragmentShader: CLOUDS(steps * 2), depthTest: false, depthWrite: false });
      this.u.tClouds.value = this.cloudRT.texture;
    }
    this.envMat = new THREE.ShaderMaterial({ uniforms: this.e, defines, vertexShader: FSQ_VERT, fragmentShader: ENV, depthTest: false, depthWrite: false });
    this.dirty = true;
  }

  probe(name) {
    if (!this.hdr || !HDRI[name]) return Promise.resolve(null);
    let p = this.probes.get(name);
    if (!p) {
      p = { tex: null };
      p.ready = this.T.load(`hdri/${name}.webp`, { max: 512 }).then(t => { t.wrapT = THREE.ClampToEdgeWrapping; p.tex = t; this.dirty = true; return t; }, () => null);
      this.probes.set(name, p);
    }
    this.T.touch(`hdri/${name}.webp`);
    return p.ready;
  }

  set(L) {
    const U_ = this.u, set = (k, v) => U_[k].value.setRGB(v[0], v[1], v[2]);
    this.L = L;
    set('uTop', L.top); set('uMid', L.mid); set('uHor', L.hor); set('uGround', L.ground); set('uGlowC', L.glowC); set('uDiscC', L.discC); set('uCloudC', L.cloudC); set('uCloudS', L.cloudS);
    U_.uDiscD.value.fromArray(L.discDir); U_.uMoonD.value.fromArray(L.moonDir);
    U_.uP.value.set(L.disc, L.discSize, L.glow, L.glowSize);
    U_.uQ.value.set(L.stars, L.moon, L.moonSize, L.clouds);
    U_.uC.value.x = L.cloudScale; U_.uC.value.y = L.cirrus;
    this.mesh.visible = !L.skyOff;
    // room haze stays in the room
    const out = 1 - (L.indoors || 0);
    U_.uFog.value.set(L.farC[0], L.farC[1], L.farC[2], L.fogD * out + Math.min(L.fogD, 0.002) * (1 - out));
    U_.uFogP.value.copy(U.s2FogP.value);
    this.probe(L.hdri);
    this.dirty = true;
  }

  // Repaints clouds and the lighting environment.
  bake() {
    const L = this.L; if (!L) return;
    this.dirty = false;
    const prev = this.r.getRenderTarget();
    if (this.cloudRT && L.clouds > 0) { this.draw(this.r, this.cloudMat, this.cloudRT); }
    if (this.pmrem) {
      const e = this.e, p = this.probes.get(L.hdri), info = HDRI[L.hdri];
      e.tHdri.value = p?.tex || null;
      e.uAmb.value.setRGB(...L.amb);
      e.uHdriK.value.setRGB(L.amb[0] / info.avg[0], L.amb[1] / info.avg[1], L.amb[2] / info.avg[2]);
      const skyAvg = [0, 1, 2].map(i => (L.top[i] + L.mid[i] * 2 + L.hor[i]) / 4 * (1 - L.clouds * 0.5) + (L.cloudC[i] + L.cloudS[i]) / 2 * L.clouds * 0.5);
      const k = luma(L.amb) * 1.25 / Math.max(luma(skyAvg), 1e-4);
      // pull the sky's own hue halfway to the chosen ambient colour
      e.uSkyK.value.setRGB(...[0, 1, 2].map(i => k * 0.5 + 0.5 * L.amb[i] * 1.25 / Math.max(skyAvg[i], 1e-4)));
      if (L.interior) e.uSkyK.value.setRGB(...[0, 1, 2].map(i => L.amb[i] / Math.max(skyAvg[i], 1e-4)));
      e.uGroundL.value.setRGB(...L.groundLit.map((v, i) => Math.min(v, L.amb[i] * 1.5 + 0.02)));
      e.uKey.value.setRGB(...L.sun.map(v => v * (L.interior ? 0.5 : 0.25)));
      const az = Math.atan2(L.dir[2], L.dir[0]) / (Math.PI * 2);
      e.uE.value.set(-az, L.hdriMix, L.interior ? 1 : 0, p?.tex ? 1 : 0);
      this.draw(this.r, this.envMat, this.envSrc);
      this.envRT = this.pmrem.fromEquirectangular(this.envSrc.texture, this.envRT || null);
    }
    this.r.setRenderTarget(prev);
  }

  get env() { return this.envRT?.texture || null; }
  reset() { this.envRT?.dispose(); this.envRT = null; this.pmrem?.dispose(); if (this.hdr) this.pmrem = new THREE.PMREMGenerator(this.r); this.dirty = true; }
}
