// Shared surface shading: height fog, a baked ground light field, wet planar reflections.
import * as THREE from './three.js';
import { loadTex, texOpts, pool } from './assets.js';

const blank = (r, g, b, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
export const U = {
  uTime: { value: 0 },
  tNoise: { value: blank(128, 128, 128) },
  tCloud: { value: blank(128, 128, 128) },
  tField: { value: blank(0, 0, 0) },
  uField: { value: new THREE.Vector4(0, 0, 1, 1) }, // origin xz, 1/size xz
  uFieldP: { value: new THREE.Vector4(0, 8, 0, 0) }, // gain, falloff height, wetness, reflection on
  tRefl: { value: blank(0, 0, 0) },
  uReflM: { value: new THREE.Matrix4() },
  uFogSun: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
};

// Every built-in material gets radial height fog.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogV;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth = -mvPosition.z; vFogV = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogV;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
#endif`;
// fogNear carries density and fogFar the height falloff when we use our own curve.
export const FOG_GLSL = `
float fogAmt(vec3 v, float dens, float fall){
  float d = length(v); float h = v.y * fall;
  float k = abs(h) > 1e-3 ? (1.0 - exp(-h)) / h : 1.0;
  return 1.0 - exp(-dens * d * clamp(k, 0.05, 4.0));
}`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
#ifdef FOG_EXP2
float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
#else
float fogD = length(vFogV); float fogH = vFogV.y * fogFar;
float fogK = abs(fogH) > 1e-3 ? (1.0 - exp(-fogH)) / fogH : 1.0;
float fogFactor = min(0.985, 1.0 - exp(-fogNear * fogD * clamp(fogK, 0.05, 4.0)));
#endif
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;

const PARS_V = 'varying vec3 vW; varying vec3 vWN;\n';
const PARS_F = `varying vec3 vW; varying vec3 vWN;
uniform sampler2D tNoise, tCloud, tField, tRefl; uniform vec4 uField, uFieldP, uM; uniform mat4 uReflM; uniform float uTime; uniform vec3 uFogSun, uSunDir;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const FIELD = `{
  vec2 fuv = (vW.xz - uField.xy) * uField.zw;
  vec3 fl = texture2D(tField, fuv).rgb; fl *= fl;
  float fall = exp(-max(vW.y, 0.0) / uFieldP.y);
  irradiance += fl * uFieldP.x * fall * (0.55 + 0.45 * vWN.y + 0.3);
}`;

// Patch a standard material. kind: 'surf' | 'ground' | 'model' | 'actor' | 'facade' | 'leaf'
export function patch(m, kind = 'surf', o = {}) {
  const uM = { value: new THREE.Vector4(o.rough ?? 1, o.macro ?? 0.25, o.wet ?? 1, o.glow ?? 0) };
  const own = { uM, ...(o.u || {}) };
  m.userData.u = own;
  const prev = o.prev;
  m.onBeforeCompile = s => {
    prev?.(s);
    Object.assign(s.uniforms, U, own);
    let v = PARS_V + (o.vpars || '') + s.vertexShader, f = PARS_F + (o.fpars || '') + s.fragmentShader;
    if (o.vmain) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vmain);
    v = v.replace('#include <fog_vertex>', `#include <fog_vertex>
      vW = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
      vWN = inverseTransformDirection(transformedNormal, viewMatrix);`);
    if (kind === 'surf' || kind === 'ground' || kind === 'leaf') {
      f = f.replace('#include <map_fragment>', `${kind === 'ground' && m.map ? `{ vec4 t1 = texture2D(map, vMapUv); vec4 t2 = texture2D(map, mat2(.8, .6, -.6, .8) * vMapUv * .43 + .37);
          float bl = smoothstep(.35, .65, texture2D(tNoise, vW.xz * .05).r); diffuseColor *= mix(t1, t2, bl * .7); }` : '#include <map_fragment>'}
        vec3 nz = texture2D(tNoise, vW.xz * 0.021 + vW.y * 0.013).rgb;
        diffuseColor.rgb *= 1.0 + (nz.r - 0.5) * uM.y * 2.0;
        ${kind === 'surf' ? 'diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.1, 1.6, vW.y + step(0.7, abs(vWN.y)) * 9.0 + step(vW.y, -0.2) * 9.0));' : ''}`);
      if (m.normalMap) {
        f = f.replace('#include <roughnessmap_fragment>', 'vec3 nrm = texture2D(normalMap, vNormalMapUv).rgb; float roughnessFactor = clamp(nrm.b * uM.x, 0.05, 1.0);')
          .replace('#include <normal_fragment_maps>', `{ vec3 mapN; mapN.xy = (nrm.xy * 2.0 - 1.0) * normalScale; mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }`);
      } else f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * uM.x, 0.05, 1.0);');
    }
    if (kind === 'ground') {
      f = f.replace('#include <lights_physical_fragment>', `
        float wet = 0.0;
        if (uFieldP.z > 0.0 && vWN.y > 0.8) {
          float pn = texture2D(tCloud, vW.xz * 0.02).g * 0.6 + texture2D(tNoise, vW.xz * 0.11).r * 0.4;
          float wk = uFieldP.z * uM.z;
          wet = clamp(wk * (0.55 + smoothstep(0.38, 0.68, pn) * 0.6), 0.0, 1.0);
          diffuseColor.rgb *= mix(1.0, 0.55, wet);
          roughnessFactor = mix(roughnessFactor, mix(0.3, 0.1, smoothstep(0.5, 1.0, wet)), wet);
          normal = normalize(mix(normal, nonPerturbedNormal, wet * 0.8));
        }
        #include <lights_physical_fragment>`);
      f = f.replace('#include <lights_fragment_end>', `
        #if defined(RE_IndirectSpecular)
        if (uFieldP.w > 0.0 && wet > 0.01) {
          vec4 rc = uReflM * vec4(vW, 1.0); vec2 ruv = rc.xy / rc.w;
          vec2 dn = (texture2D(tNoise, vW.xz * vec2(0.9, 0.5)).rg - 0.5) * (0.003 + roughnessFactor * 0.05);
          ruv += dn;
          float sp = 0.006 + roughnessFactor * 0.12;
          vec3 rr = vec3(0.0);
          for (int i = -2; i <= 3; i++) rr += min(texture2D(tRefl, ruv + vec2(0.0, sp * float(i))).rgb, vec3(24.0)) * (1.0 - abs(float(i) - 0.5) / 4.0);
          rr /= 3.75;
          radiance = mix(radiance, rr * 1.5, wet * uFieldP.w);
        }
        #endif
        ${FIELD}
        #include <lights_fragment_end>`);
    } else f = f.replace('#include <lights_fragment_end>', FIELD + '\n#include <lights_fragment_end>');
    if (o.frag) for (const [a, b] of o.frag) f = f.replace(a, b);
    f = f.replace('#include <fog_fragment>', `#include <fog_fragment>
      #if defined(USE_FOG) && !defined(FOG_EXP2)
      gl_FragColor.rgb += uFogSun * pow(max(dot(normalize(vFogV), uSunDir), 0.0), 6.0) * fogFactor;
      #endif`);
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'sc-' + kind + (o.key || '');
  return m;
}

// ---------------------------------------------------------------- library
// name: [metres per tile, roughness scale, metalness, macro variation]
export const SURF = {
  asphalt: [6, 1, 0, 0.3], concrete: [3, 1, 0, 0.3], floor: [4, 1, 0, 0.3], paving: [3, 1, 0, 0.2], stucco: [3, 1, 0, 0.15], brick: [2.5, 1, 0, 0.2],
  block: [3, 1, 0, 0.25], corrugated: [3, 0.8, 0.5, 0.2], container: [3, 0.8, 0.3, 0.3], rust: [3, 1, 0.3, 0.3], plate: [2, 0.8, 0.7, 0.2], steel: [3, 0.8, 0.6, 0.2],
  shutter: [3, 0.9, 0.4, 0.2], grass: [4, 1, 0, 0.45], dirt: [5, 1, 0, 0.45], sand: [8, 1, 0, 0.3], rock: [8, 1, 0, 0.4], forest: [5, 1, 0, 0.4], bark: [1.5, 1, 0, 0.2],
  planks: [3, 1, 0, 0.25], wood: [3, 0.8, 0, 0.1], walnut: [1.5, 0.7, 0, 0.05], siding: [3, 1, 0, 0.1], roof: [4, 1, 0, 0.2], tiles: [4, 1, 0, 0.2], tatami: [1.8, 1, 0, 0.05],
  tile: [2, 0.6, 0, 0.1], marble: [3, 0.5, 0, 0.05], carpet: [2, 1, 0, 0.2], ceiling: [2.4, 1, 0, 0.05], fabric: [1, 1, 0, 0.1], mud: [6, 1, 0, 0.4], panel: [3, 0.8, 0, 0.1], hangar: [8, 1, 0, 0.3],
};
export const TEX = {};
const cache = new Map();

export async function loadCommon() {
  const [n, w, s, c] = await Promise.all([loadTex('mat/noise.webp', { srgb: false, max: 512 }), loadTex('mat/waves.webp', { srgb: false, max: 512 }), loadTex('mat/smoke.webp', { srgb: false, repeat: false, max: 512 }), loadTex('mat/clouds.webp', { srgb: false, max: 512 })]);
  U.tNoise.value = TEX.noise = n; TEX.waves = w; TEX.smoke = s; TEX.clouds = c; U.tCloud.value = c;
}
export function loadSurfs(names) {
  return pool([...new Set(names)].filter(n => SURF[n] && !TEX[n]).map(n => async () => {
    const [a, d] = await Promise.all([loadTex(`mat/${n}.webp`), texOpts.detail ? loadTex(`mat/${n}_n.webp`, { srgb: false, max: 512 }) : null]);
    TEX[n] = { a, d };
  }));
}

export function surf(name, ground = false) {
  const key = name + (ground ? ':g' : '');
  if (cache.has(key)) return cache.get(key);
  let m;
  const S = SURF[name], T = TEX[name];
  if (S && T) {
    m = new THREE.MeshStandardMaterial({ map: T.a, normalMap: T.d, metalness: S[2], roughness: 0.8, vertexColors: true });
    m.normalScale.set(1, -1);
    patch(m, ground ? 'ground' : 'surf', { rough: S[1], macro: S[3], wet: { grass: 0.15, dirt: 0.4, forest: 0.2, carpet: 0, tatami: 0, sand: 0.3, mud: 0.6 }[name] ?? 1 });
  } else {
    const P = PLAIN[name] || PLAIN.matte;
    m = new THREE.MeshStandardMaterial({ roughness: P[0], metalness: P[1], vertexColors: true });
    patch(m, ground ? 'ground' : 'surf', { macro: P[2] ?? 0.1, wet: P[3] ?? 1 });
  }
  m.userData.shared = true;
  cache.set(key, m); return m;
}
export const PLAIN = { matte: [0.85, 0, 0.12], satin: [0.45, 0, 0.06], gloss: [0.18, 0, 0.03], metal: [0.35, 1, 0.1], chrome: [0.12, 1, 0], glass: [0.08, 0.6, 0.05], mirror: [0.2, 0, 0.02, 1.3] };
export const tileOf = n => SURF[n]?.[0] || 2;

// Unlit emissive geometry with vertex colours scaled by `gain`.
export function glow(gain = 3) {
  const key = 'glow' + gain;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true }); m.color.setScalar(gain);
  m.userData.shared = true; cache.set(key, m); return m;
}

// Procedural building facade with lit windows.
export function facade(style = 0) {
  const key = 'fac' + style;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2, vertexColors: true });
  patch(m, 'facade', {
    key: String(style), u: { uNight: FACADE.uNight },
    fpars: 'uniform float uNight;\n',
    vpars: 'attribute vec2 fuv; varying vec2 vF;\n', vmain: 'vF = fuv;',
    frag: [
      ['uniform float uNight;', 'uniform float uNight; varying vec2 vF;'],
      ['#include <roughnessmap_fragment>', `
        vec2 cell = ${['vec2(3.2, 3.6)', 'vec2(1.8, 3.8)', 'vec2(4.0, 3.2)', 'vec2(6.0, 5.0)'][style]};
        vec2 g = vF / cell; vec2 id = floor(g); vec2 fr = fract(g);
        vec2 fw = fwidth(g);
        vec2 lo = ${['vec2(.22, .3)', 'vec2(.06, .12)', 'vec2(.1, .35)', 'vec2(.04, .1)'][style]};
        vec2 w2 = smoothstep(lo - fw, lo + fw, fr) * (1.0 - smoothstep(1.0 - lo - fw, 1.0 - lo + fw, fr));
        float far = smoothstep(0.25, 0.7, max(fw.x, fw.y));
        float win = mix(w2.x * w2.y, (1.0 - 2.0 * lo.x) * (1.0 - 2.0 * lo.y), far);
        float seed = floor(vF.x / 4096.0) * 0.137;
        float r = h21(id + seed * 91.0);
        float lit = step(${style === 3 ? '0.55' : '0.62'}, r) * (0.4 + 0.6 * h21(id * 1.7 + seed));
        lit = mix(lit, 0.28, far);
        vec3 wc = mix(vec3(1.0, 0.72, 0.42), vec3(0.6, 0.8, 1.0), step(0.6, h21(id + 7.0 + seed)));
        ${style === 3 ? 'wc = mix(wc, vColor * 1.4, 0.75); lit *= 0.6 + 0.4 * sin(uTime * 0.7 + id.y * 0.3 + seed * 9.0);' : ''}
        float blind = mix(0.55 + 0.45 * smoothstep(0.0, 0.8, fr.y), 0.8, far);
        vec3 wall = diffuseColor.rgb * (0.85 + 0.3 * texture2D(tNoise, vF * 0.05).r);
        ${style === 3 ? 'wall *= 0.08;' : ''}
        diffuseColor.rgb = mix(wall, vec3(0.03, 0.035, 0.04), win);
        float roughnessFactor = mix(0.8, 0.12, win);`],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = mix(0.0, 0.7, win);'],
      ['#include <emissivemap_fragment>', `totalEmissiveRadiance += wc * win * lit * blind * uNight * ${style === 3 ? '1.8' : '1.3'};`],
    ],
  });
  m.userData.shared = true; cache.set(key, m); return m;
}
export const FACADE = { uNight: { value: 1 } };

export function shared(key, make) { if (!cache.has(key)) { const m = make(); m.userData.shared = true; cache.set(key, m); } return cache.get(key); }
