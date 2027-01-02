// Sky dome and the image-based light baked from it.
import * as THREE from '../vendor/three.module.min.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, FOG_GLSL } from './shared.js';

export const HDRIS = ['meadow', 'clear', 'field', 'forest', 'pines', 'swamp', 'woods', 'golden', 'sunset', 'dawn', 'dusk', 'night', 'overcast', 'storm', 'fire', 'cottage', 'cellar', 'hall', 'cathedral', 'cave', 'attic', 'forge', 'studio', 'clouds'];

const SKY = /* glsl */`
uniform vec3 uZen, uHor, uGlow, uLit, uShade, uGround, uSunC, uSunD;
uniform vec4 uCl;   // cover, cirrus, time, cloud sea
uniform vec4 uSt;   // stars, moon, disc, moon size
uniform sampler2D uClouds;

vec3 skyBase(vec3 d){
  float h = max(d.y, 0.);
  float sd = max(dot(d, uSunD), 0.);
  // Rayleigh-like gradient, thicker toward the horizon
  vec3 c = mix(uHor, uZen, 1. - exp(-h * 3.6));
  // the horizon warms toward the sun and the glow spreads along it
  vec2 az = normalize(d.xz + 1e-5), sz = normalize(uSunD.xz + 1e-5);
  float toward = dot(az, sz) * .5 + .5;
  float low = 1. - smoothstep(.0, .6, uSunD.y);
  c = mix(c, uGlow, pow(toward, 3.) * exp(-h * 5.) * (.25 + .6 * low));
  // Mie forward scattering
  c += uGlow * (pow(sd, 6.) * .18 + pow(sd, 48.) * .35 + pow(sd, 400.) * .8) * (.4 + .6 * max(uSt.z, uSt.y * .5));
  return c;
}
float cloudD(vec2 p, float cov, float lod){
  float a = textureLod(uClouds, p, lod).r;
  float b = textureLod(uClouds, p * 2.3 + .37, lod + 1.).r;
  float e = textureLod(uClouds, p * 3.1 + uCl.z * .002, lod + 1.5).b;
  float d = a * .75 + b * .25;
  float th = mix(.74, .2, cov);
  return clamp((d - th + (e - .5) * .12) * 3.2, 0., 1.);
}
vec4 clouds(vec3 d, int steps){
  float cov = uCl.x; if (cov < .01 || d.y < .005) return vec4(0.);
  vec2 wind = vec2(uCl.z * .0012, uCl.z * .0005);
  float h = d.y + .1;
  vec2 p = d.xz / h * .22 + wind;
  float lod = clamp(log2(.22 * 512. / (h * h) / 700.), 0., 5.);
  float sd = max(dot(d, uSunD), 0.);
  vec2 toSun = (uSunD.xz / (max(uSunD.y, .05) + .1) - d.xz / h); toSun = toSun / (length(toSun) + .5) * .03;
  // a slab of cloud: march a few slices upward through one density field that thins with height
  float base = cloudD(p, cov, lod);
  float acc = 0., thick = base;
  for (int i = 1; i < 6; i++) {
    if (i >= steps) break;
    float fi = float(i) / float(steps);
    thick = max(thick, cloudD(p + d.xz / h * .012 * fi, cov, lod) - fi * .5);
  }
  acc = smoothstep(0., .55, thick);
  if (acc < .002) return vec4(0.);
  float sh = cloudD(p + toSun, cov, lod + .5) * .6 + cloudD(p + toSun * 2.5, cov, lod + 1.) * .6 + (steps > 2 ? cloudD(p + toSun * 5., cov, lod + 2.) * .5 : .3);
  float l = exp(-sh * 1.3) * .85 + .25 * (1. - base) + .1;
  vec3 col = mix(uShade, uLit, clamp(l, 0., 1.));
  col += uGlow * pow(sd, 8.) * (1. - acc * .7) * .8;   // silver lining
  float fade = smoothstep(.0, .25, d.y);
  col = mix(skyBase(d), col, .3 + .7 * fade);
  return vec4(col, acc * .96 * smoothstep(.0, .1, d.y));
}
vec3 skyFull(vec3 d, int steps, bool detail){
  vec3 c = skyBase(d);
  float sd = dot(d, uSunD);
  if (detail && d.y > -.05) {
    if (uSt.x > 0.) {
      vec3 q = d * 160.; vec3 id = floor(q); vec3 r = gHash33(id);
      vec3 f = fract(q) - .5 - (r - .5) * .5;
      float s = step(.93, r.x) * smoothstep(.22, .0, length(f)) * (.4 + 2.5 * pow(r.y, 6.));
      s *= .75 + .25 * sin(uCl.z * (1. + r.z * 3.) + r.y * 40.);
      vec3 q2 = d * 60.; vec3 r2 = gHash33(floor(q2) + 7.);
      s += step(.975, r2.x) * smoothstep(.12, .0, length(fract(q2) - .5)) * 3.;
      c += mix(vec3(.7, .8, 1.), vec3(1., .9, .75), r.z) * s * uSt.x * smoothstep(0., .25, d.y);
      // faint milky band
      float bd = dot(d, normalize(vec3(.5, .3, .8))) * 4.; float band = exp(-bd * bd);
      c += vec3(.02, .03, .05) * band * textureLod(uClouds, d.xz * .8 + d.y, 0.).g * uSt.x;
    }
    if (uSt.z > 0.) c += uSunC * smoothstep(.99955, .99975, sd) * 30. * uSt.z;
    if (uSt.y > 0.) {
      float R = .045 * uSt.w;
      vec3 t = normalize(cross(uSunD, vec3(0., 1., 0.))), b = cross(t, uSunD);
      vec2 m = vec2(dot(d, t), dot(d, b)) / R; float r = length(m);
      if (sd > 0.) {
        float disc = smoothstep(1., .96, r);
        float mare = textureLod(uClouds, m * .18 + .3, 0.).r, cr = textureLod(uClouds, m * .4, 0.).b;
        vec3 mc = vec3(.62, .82, 1.) * (.75 + .5 * smoothstep(.3, .7, mare)) * (.9 + .2 * cr) * (1. - .25 * r * r);
        c = mix(c, mc * 2.2, disc * uSt.y);
        c += vec3(.25, .45, .7) * exp(-max(r - 1., 0.) * .9) * .35 * uSt.y * (1. - disc);
      }
    }
  }
  if (uCl.y > 0. && d.y > 0.) {
    vec2 p = d.xz / (d.y + .2);
    float w = textureLod(uClouds, p * vec2(.18, .4) + uCl.z * .0008, 0.).g;
    w = smoothstep(.55, .95, w) * uCl.y * smoothstep(0., .3, d.y);
    c = mix(c, mix(uLit, uGlow, .5) * (.8 + .8 * pow(max(sd, 0.), 4.)), w * .45);
  }
  vec4 cl = clouds(d, steps);
  c = mix(c, cl.rgb, cl.a);
  if (d.y < 0.) {
    vec3 g = mix(uHor, uGround, smoothstep(0., .25, -d.y));
    if (uCl.w > 0.) {
      vec2 p = d.xz / (-d.y + .08) * .25 + uCl.z * .004;
      float lod = clamp(2. - (-d.y) * 6., 0., 4.); float den = cloudD(p, .7, lod), sh = cloudD(p + normalize(uSunD.xz + 1e-4) * .04, .7, lod + 1.);
      vec3 sea = mix(uHor, mix(uShade, uLit, clamp(1. - sh * .8 + den * .3, 0., 1.)), smoothstep(0., .3, -d.y));
      g = mix(g, sea, uCl.w * (.5 + .5 * den));
    }
    c = g;
  }
  return c;
}
`;

export function createSky(R) {
  const c3 = () => ({ value: new THREE.Color() }), v4 = () => ({ value: new THREE.Vector4() });
  const S = { uZen: c3(), uHor: c3(), uGlow: c3(), uLit: c3(), uShade: c3(), uGround: c3(), uSunC: c3(), uSunD: { value: new THREE.Vector3(0, 1, 0) }, uCl: v4(), uSt: v4(), uClouds: { value: U.gNoise.value } };
  const loaded = R.assets.texture('assets/gfx/clouds.webp', { repeat: true }).then(t => { S.uClouds.value = t; dirty = true; }).catch(() => {});

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
    uniforms: { ...U, ...S }, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
    defines: { STEPS: 4 },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `${NOISE_GLSL}${UNIFORMS_GLSL}${FOG_GLSL}${SKY}
      varying vec3 vD;
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyFull(d, STEPS, true);
        vec4 f = gFogAt(cameraPosition, cameraPosition + d * 1500.);
        c = mix(c, f.rgb, f.a * (1. - smoothstep(.0, .35, d.y) * .85));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = 1000; dome.name = 'sky'; dome.userData.noGi = true; dome.matrixAutoUpdate = false;

  // ---- environment capture
  const blank = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255]), 1, 1); blank.needsUpdate = true;
  const E = { uA: { value: blank }, uB: { value: blank }, uMix: v4(), uTintS: c3(), uTintG: c3(), uEnv: v4() };
  const envMat = new THREE.ShaderMaterial({
    uniforms: { ...S, ...E }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `${NOISE_GLSL}${SKY}
      uniform sampler2D uA, uB; uniform vec4 uMix, uEnv; uniform vec3 uTintS, uTintG; varying vec2 vUv;
      vec3 dec(sampler2D t, vec2 uv){ return (exp2(texture2D(t, uv).rgb * 8.) - 1.) / 4.; }
      void main(){
        float ph = (vUv.x - .5) * 6.2831853, th = (vUv.y - .5) * 3.14159265;
        vec3 d = vec3(cos(th) * cos(ph), sin(th), cos(th) * sin(ph));
        vec3 sky = skyFull(d, 2, false) * uEnv.x;
        vec2 hu = vec2(vUv.x - uMix.z, vUv.y);
        vec3 h = mix(dec(uA, hu), dec(uB, hu), uMix.y);
        // keep the photograph's structure, pull its colour toward the mood
        vec3 tint = mix(uTintG, uTintS, smoothstep(-.3, .4, d.y));
        vec3 hl = mix(h * gLuma(tint), tint * gLuma(h), uEnv.y);
        vec3 c = mix(sky, hl, uMix.x);
        gl_FragColor = vec4(min(c, vec3(40.)), 1.);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), envMat); quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad); const qCam = new THREE.Camera();
  const target = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false });
  target.texture.mapping = THREE.EquirectangularReflectionMapping;
  let pmrem = new THREE.PMREMGenerator(R.renderer), envRT = null, dirty = true;
  const cache = new Map();
  const hdri = name => {
    if (!HDRIS.includes(name) && !/\//.test(name || '')) name = 'meadow';
    let e = cache.get(name);
    if (!e) {
      e = { tex: null }; cache.set(name, e);
      const path = /\//.test(name) ? name : `assets/gfx/hdri/${name}.webp`;
      e.p = R.assets.texture(path, { repeat: true }).then(t => { t.wrapT = THREE.ClampToEdgeWrapping; e.tex = t; dirty = true; return t; }).catch(() => null);
    }
    return e;
  };

  const set = (u, c, k = 1) => u.value.setRGB(c[0] * k, c[1] * k, c[2] * k);
  const lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
  let look = null;

  const api = {
    dome, uniforms: S, glsl: SKY,
    get dirty() { return dirty; },
    load: L => Promise.all([loaded, hdri(L.hdri).p]),
    setQuality(level) { const s = [1, 2, 3, 4, 6][level]; if (dome.material.defines.STEPS !== s) { dome.material.defines.STEPS = s; dome.material.needsUpdate = true; } },
    apply(L, amb) {
      look = L; const k = L.skyI;
      set(S.uZen, L.zenith, k); set(S.uHor, L.horizon, k); set(S.uGlow, L.glowC, k); set(S.uLit, L.cloudLit, k); set(S.uShade, L.cloudShade, k);
      set(S.uGround, amb.ground); set(S.uSunC, L.sunCol, 1); S.uSunD.value.fromArray(L.dir);
      S.uCl.value.set(L.cover, L.cirrus, S.uCl.value.z, L.cloudSea); S.uSt.value.set(L.stars, L.moon, L.disc, L.moonSize);
      set(E.uTintS, amb.sky); set(E.uTintG, amb.ground);
      const skyL = Math.max(1e-3, lum(L.zenith) * .6 * k + lum(L.horizon) * .4 * k);
      E.uEnv.value.set(lum(amb.sky) / skyL, .55 + .3 * L.interior, 0, 0);
      dirty = true;
    },
    tick(t) { S.uCl.value.z = t; },
    bake() {
      if (!look) return;
      const a = hdri(look.mixFrom || look.hdri).tex, b = hdri(look.mixTo || look.hdri).tex;
      E.uA.value = a || b || blank; E.uB.value = b || a || blank;
      const az = Math.atan2(look.dir[2], look.dir[0]) / (Math.PI * 2);
      E.uMix.value.set(a || b ? look.hdriMix : 0, look.mixT ?? 1, az + look.hdriRot, 0);
      const r = R.renderer, prev = r.getRenderTarget();
      r.setRenderTarget(target); r.render(qScene, qCam); r.setRenderTarget(prev);
      const old = envRT; envRT = pmrem.fromEquirectangular(target.texture);
      R.scene.environment = envRT.texture; old?.dispose();
      dirty = false;
    },
    restore() { pmrem = new THREE.PMREMGenerator(R.renderer); envRT = null; dirty = true; },
    get texture() { return target.texture; },
  };
  return api;
}
