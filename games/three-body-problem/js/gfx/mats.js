// Physically based surfaces: scanned albedo, normal, roughness, height and occlusion maps, metalness, image-based light,
// plus height fog, a baked field of bounce light and contact occlusion, and wet planar reflections.
import * as THREE from './three.js';
import { loadTex, texOpts, pool } from './assets.js';
import { loadDetail, tDetail } from './detail.js';
import { RELIEF, FORM_V, LOOK, tier, surface, directChunk } from './relief.js';
import { SUN, SUN_PARS, sunChunk } from './light-sun.js';
import { RIG, LU, keyChunk, rigKey, rigPars as pars0, rigDirect as direct0, FACE_UNIFORMS, FACE_MASK, rigIndirect as indirect0, rigFace as face0 } from './light-rig.js';
// The light rig's uniforms take a prefix in the shader, so that no material's own uniforms can clash with them.
const LU_RE = new RegExp(`\\b(${Object.keys(LU).join('|')})\\b`, 'g'), apart = g => g.replace(LU_RE, 'rig_$1');
const LU_G = Object.fromEntries(Object.entries(LU).map(([k, v]) => ['rig_' + k, v]));
const rigPars = (...a) => apart(pars0(...a)), rigDirect = (...a) => apart(direct0(...a)), rigIndirect = (...a) => apart(indirect0(...a)), rigFace = (...a) => apart(face0(...a));
export { reliefOf, LOOK } from './relief.js';

const blank = (r, g, b, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
export const U = {
  uTime: { value: 0 },
  uFieldY: { value: 0 },
  tNoise: { value: blank(128, 128, 128) },
  tCloud: { value: blank(128, 128, 128) },
  tField: { value: blank(0, 0, 0) },
  uField: { value: new THREE.Vector4(0, 0, 1, 1) }, // origin xz, 1/size xz
  uFieldP: { value: new THREE.Vector4(0, 8, 0, 0) }, // gain, falloff height, wetness, reflection on
  tRefl: { value: blank(0, 0, 0) },
  uReflM: { value: new THREE.Matrix4() },
  uFogSun: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  tWear: { value: blank(128, 0, 128) },
  tOcc: { value: blank(0, 0, 0, 255) }, // bounce light, openness
  uOcc: { value: new THREE.Vector4(0, 0, 1, 1) }, // origin xz, 1/size xz
  uOccP: { value: new THREE.Vector4(0, 0, 0, 1) }, // bounce gain, occlusion strength, floor height, scale
  uBounce: { value: new THREE.Vector3() }, // sunlight thrown back up off the ground
  uPom: { value: new THREE.Vector4(20, 1, 0, 0) }, // range, depth scale
  uAgeW: { value: new THREE.Vector4(0.3, 0, 0, 0) }, // weathering, moss, outdoors
  uRimW: { value: new THREE.Vector4(0, 0, 0, 0) }, // rim colour and strength for props
  uKey: { value: new THREE.Vector3(0, 1, 0) },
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
uniform sampler2D tNoise, tCloud, tField, tRefl; uniform vec4 uField, uFieldP, uM; uniform mat4 uReflM; uniform float uTime, uFieldY; uniform vec3 uFogSun, uSunDir;
uniform sampler2D tOcc; uniform vec4 uOcc, uOccP, uPom, uAgeW, uRimW; uniform vec3 uBounce, uKey;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
const FIELD = `{
  vec2 fuv = (vW.xz - uField.xy) * uField.zw;
  vec3 fl = texture2D(tField, fuv).rgb; fl *= fl;
  float fall = exp(-max(vW.y - uFieldY, 0.0) / uFieldP.y);
  irradiance += fl * uFieldP.x * fall * (0.6 + 0.3 * vWN.y + 0.3);
}
// light bounced off floors and walls arrives mostly from below and the side
float gOpen = 1.0;
{
  float hy = max(vW.y - uOccP.z, 0.0) / uOccP.w;
  float under = 0.55 - 0.45 * vWN.y;
  irradiance += uBounce * under * exp(-hy / 12.0);
  if (uOccP.x + uOccP.y > 0.0) {
    vec2 ouv = (vW.xz + vWN.xz * 0.12 * uOccP.w - uOcc.xy) * uOcc.zw;
    vec4 oc = texture2D(tOcc, ouv);
    irradiance += oc.rgb * oc.rgb * uOccP.x * (0.35 + under) * exp(-hy / 5.0);
    gOpen = mix(oc.a, 1.0, smoothstep(0.0, OPEN_H * uOccP.w, hy * uOccP.w));
    gOpen = mix(1.0, gOpen, uOccP.y);
  }
}`;
// Indoors the traced volume carries bounce and broad occlusion; only the tight contact at the foot of things remains.
const FIELD_RIG = `float gOpen = 1.0;
if (uOccP.y > 0.0) {
  float hy = max(vW.y - uOccP.z, 0.0) / uOccP.w;
  vec2 ouv = (vW.xz + vWN.xz * 0.12 * uOccP.w - uOcc.xy) * uOcc.zw;
  gOpen = mix(texture2D(tOcc, ouv).a, 1.0, smoothstep(0.0, OPEN_H * uOccP.w, hy * uOccP.w));
  gOpen = mix(1.0, gOpen, uOccP.y);
}`;
const FACE_PARS = apart(FACE_UNIFORMS + '\n');
const OPEN = { ground: '1e4', surf: '0.9', model: '0.35', actor: '0.5', decal: '0.9', leaf: '1.2', facade: '2.0' };

// Patch a standard material. kind: 'surf' | 'ground' | 'model' | 'actor' | 'facade' | 'leaf' | 'decal'
export function patch(m, kind = 'surf', o = {}) {
  const uM = { value: new THREE.Vector4(o.rough ?? 1, o.macro ?? 0.25, o.wet ?? 1, o.glow ?? 0) };
  const own = { uM, ...(o.u || {}) };
  m.userData.u = own; m.userData.kind = kind;
  const prev = o.prev;
  const build = () => (o.surf ? surface({ name: o.surf, ground: kind === 'ground', mapped: !!(m.map && m.normalMap), mixed: kind === 'ground' && !!m.map && !o.laid, masked: !!o.masked }) : null);
  const field = FIELD.replaceAll('OPEN_H', OPEN[kind] || '1.0');
  m.onBeforeCompile = s => {
    prev?.(s);
    Object.assign(s.uniforms, U, LU_G, own);
    const S = build(), sss = !!(o.sss || S?.sss), rig = RIG.on, body = kind === 'actor' && (o.key === 'crowd' || !!o.prev), eyes = body && /kEye/.test(o.fpars || '');
    let v = PARS_V + (S ? FORM_V : '') + (o.vpars || '') + s.vertexShader, f = PARS_F + (S ? S.pars : '') + (o.fpars || '') + s.fragmentShader;
    const fieldK = rig ? FIELD_RIG.replaceAll('OPEN_H', OPEN[kind] || '1.0') : field;
    if (o.vmain || S) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (S ? 'vEdge = aEdge; vForm = aForm;\n' : '') + (o.vmain || ''));
    v = v.replace('#include <fog_vertex>', `#include <fog_vertex>
      vW = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
      vWN = inverseTransformDirection(transformedNormal, viewMatrix);`);
    const split = SUN.split && !rig;
    if (split) f = f.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + SUN_PARS);
    if (sss || S?.shade) f = f.replace('#include <lights_physical_pars_fragment>', directChunk(THREE.ShaderChunk.lights_physical_pars_fragment, { sss, shade: S?.shade }) + (o.direct || ''));
    if (rig) f = f.replace('#include <lights_physical_pars_fragment>', rigPars(body ? 'actor' : 'surf') + '#include <lights_physical_pars_fragment>').replace('float gShade = 1.0;\n', rigPars(body ? 'actor' : 'surf') + 'float gShade = 1.0;\n');
    if (rig && !S?.shade && sss) f = f.replace('vec4 gSss = vec4(0.0);', rigPars(body ? 'actor' : 'surf') + 'vec4 gSss = vec4(0.0);');
    if (!rig && body) f = f.replace(sss ? 'vec4 gSss = vec4(0.0);' : '#include <lights_physical_pars_fragment>', FACE_PARS + '$&');
    if (S?.shade || rig || body || split) {
      let L = split ? sunChunk(THREE.ShaderChunk.lights_fragment_begin) : THREE.ShaderChunk.lights_fragment_begin;
      if (S?.shade) L = L.replace(/(#if \( NUM_POINT_LIGHTS > 0 \) && defined\( RE_Direct \))/, 'float keepShade = gShade; gShade = 1.0;\n$1').replace(/(#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \))/, 'gShade = keepShade;\n$1');
      if (rig) {
        L = keyChunk(L);
        L = L.replace('IncidentLight directLight;', 'IncidentLight directLight;\n' + (S?.shade ? 'float rigShade = gShade; gShade = 1.0;\n' : '') + rigDirect(body ? 'actor' : 'surf', sss, eyes) + (S?.shade ? '\ngShade = rigShade;' : ''));
        L = L.replace(/(getDirectionalLightInfo\( directionalLight, directLight \);)/, '$1 directLight.color *= mix(1.0, rig_uVolB.z, rIn);');
      } else if (body) L = L.replace('IncidentLight directLight;', 'IncidentLight directLight;\n' + apart(FACE_MASK) + rigFace(true, false, eyes));
      f = f.replace('#include <lights_fragment_begin>', L);
      if (rig) f = f.replace('#include <lights_fragment_maps>', rigIndirect(body ? 'actor' : 'surf', eyes));
    }
    if (S) {
      f = f.replace('#include <map_fragment>', S.pre).replace('#include <color_fragment>', '#include <color_fragment>\n' + S.post)
        .replace('#include <roughnessmap_fragment>', S.rough).replace('#include <metalnessmap_fragment>', S.metal)
        .replace('#include <normal_fragment_maps>', S.normal + (S.sss ? '\ngSss = vec4(0.5, 0.4, 0.35, 0.6); gSssN = nonPerturbedNormal; gThru = 0.3;' : ''))
        .replace('#include <aomap_fragment>', !S.cav ? '#include <aomap_fragment>' : 'reflectedLight.indirectDiffuse *= gCav; reflectedLight.indirectSpecular *= gCav; reflectedLight.directDiffuse *= mix(1.0, gCav, 0.4);\n#include <aomap_fragment>');
    } else if (kind === 'surf' || kind === 'ground' || kind === 'leaf') {
      const mixed = kind === 'ground' && m.map && !o.laid;
      f = f.replace('#include <map_fragment>', `${mixed ? `mat2 rot = mat2(.8, .6, -.6, .8); vec2 uv2 = rot * vMapUv * .43 + .37;
          float bl = smoothstep(.35, .65, texture2D(tNoise, vW.xz * .05).r) * .7;
          diffuseColor *= mix(texture2D(map, vMapUv), texture2D(map, uv2), bl);` : '#include <map_fragment>'}
        vec3 nz = texture2D(tNoise, vW.xz * 0.021 + vW.y * 0.013).rgb;
        diffuseColor.rgb *= 1.0 + (nz.r - 0.5) * uM.y * 2.0;
        ${kind === 'surf' ? 'diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.1, 1.6, vW.y + step(0.7, abs(vWN.y)) * 9.0 + step(vW.y, -0.2) * 9.0));' : ''}`);
      f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * uM.x, 0.05, 1.0);');
    }
    if (kind === 'ground') {
      f = f.replace('#include <lights_physical_fragment>', `
        float wet = 0.0;
        if (uFieldP.z > 0.0 && vWN.y > 0.8) {
          float pn = texture2D(tCloud, vW.xz * 0.02).g * 0.6 + texture2D(tNoise, vW.xz * 0.11).r * 0.4;
          float wk = uFieldP.z * uM.z;
          wet = clamp(wk * (0.55 + smoothstep(0.38, 0.68, pn) * 0.6)${S ? ' + (0.6 - gH) * 0.25 * wk' : ''}, 0.0, 1.0);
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
        ${fieldK}
        #include <lights_fragment_end>`);
    } else f = f.replace('#include <lights_fragment_end>', fieldK + '\n#include <lights_fragment_end>');
    f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= gOpen; reflectedLight.indirectSpecular *= gOpen * gOpen;
      reflectedLight.directDiffuse *= mix(1.0, gOpen, 0.45); reflectedLight.directSpecular *= mix(1.0, gOpen, 0.6);`);
    if (o.frag) for (const [a, b] of o.frag) f = f.replace(a, b);
    f = f.replace('#include <fog_fragment>', `#include <fog_fragment>
      #if defined(USE_FOG) && !defined(FOG_EXP2)
      gl_FragColor.rgb += uFogSun * pow(max(dot(normalize(vFogV), uSunDir), 0.0), 6.0) * fogFactor;
      #endif`);
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'am-' + rigKey() + (SUN.split ? 'c' : '') + kind + (o.key || '') + (o.surf ? build().key : '') + (o.tiered ? LOOK.tier : '');
  return m;
}

// ---------------------------------------------------------------- library
// name: [metres per tile, roughness scale, metalness, macro variation]
export const SURF = {
  asphalt: [6, 1, 0, 0.3], concrete: [3, 1, 0, 0.3], precast: [4, 1, 0, 0.25], floor: [4, 1, 0, 0.3], epoxy: [4, 0.6, 0, 0.15], hangar: [8, 1, 0, 0.3], paving: [3, 1, 0, 0.2],
  plaster: [3, 1, 0, 0.12], oldplaster: [3, 1, 0, 0.15], wallpaper: [2.5, 1, 0, 0.2], brick: [2.5, 1.4, 0, 0.2], block: [3, 1, 0, 0.25],
  corrugated: [3, 0.8, 0.5, 0.2], rust: [3, 1, 0.3, 0.3], plate: [1, 0.9, 0.6, 0.2], steel: [3, 0.7, 0.6, 0.2],
  grass: [4, 1, 0, 0.45], drygrass: [4, 1, 0, 0.45], dirt: [5, 1, 0, 0.45], path: [3, 1, 0, 0.35], sand: [6, 1, 0, 0.3], rock: [8, 1, 0, 0.4], basalt: [6, 0.9, 0, 0.35],
  carved: [3, 0.85, 0, 0.4], cliff: [20, 1, 0, 0.4], forest: [4, 1, 0, 0.4], needles: [4, 1, 0, 0.4], bark: [1.5, 1, 0, 0.2], gravel: [3, 1.5, 0, 0.3],
  planks: [3, 1, 0, 0.25], wood: [3, 0.75, 0, 0.1], parquet: [3, 3.6, 0, 0.1], walnut: [1.5, 0.7, 0, 0.05], panel: [3, 0.8, 0, 0.1], siding: [3, 1, 0, 0.15], roof: [4, 1, 0, 0.2], thatch: [3, 1, 0, 0.2],
  tile: [2, 0.6, 0, 0.1], floortile: [2.5, 0.7, 0, 0.12], lino: [3, 0.8, 0, 0.15], terrazzo: [3, 0.6, 0, 0.1], marble: [3, 0.5, 0, 0.05], carpet: [2, 1, 0, 0.2], hex: [4, 1, 0, 0.1],
  ceiling: [2.4, 1, 0, 0.05], fabric: [1, 1, 0, 0.1],
};
// Laid floors keep their pattern square: no rotated second sample.
const LAID = new Set('parquet wood planks floortile tile plate hex paving steel marble carved'.split(' '));
// Surfaces that fill the screen load at full size on the upper presets.
const HERO = new Set('oldplaster concrete floor plaster brick block paving dirt gravel needles bark planks parquet terrazzo rock sand drygrass roof steel tile floortile marble ceiling wood'.split(' '));
export const TEX = {};
const cache = new Map();

export async function loadCommon() {
  const [n, w, s, c, f, , wear] = await Promise.all([loadTex('mat/noise.webp', { srgb: false, max: 512 }), loadTex('mat/waves.webp', { srgb: false, max: 512 }), loadTex('mat/smoke.webp', { srgb: false, repeat: false, max: 512 }), loadTex('mat/clouds.webp', { srgb: false, max: 512 }), loadTex('mat/foliage.webp', { repeat: false, max: 2048 }), loadDetail(), loadTex('mat/wear.webp', { srgb: false, max: 512 })]); TEX.foliage = f;
  U.tNoise.value = TEX.noise = n; TEX.waves = w; TEX.smoke = s; TEX.clouds = c; U.tCloud.value = c; U.tWear.value = TEX.wear = wear;
}
export function loadSurfs(names) {
  return pool([...new Set(names)].filter(n => SURF[n] && !TEX[n]).map(n => async () => {
    const hero = texOpts.hero && HERO.has(n);
    const [a, d, h] = await Promise.all([loadTex(`mat/${n}.webp`, hero ? { max: texOpts.hero } : {}), texOpts.max > 256 ? loadTex(`mat/${n}_n.webp`, { srgb: false, max: hero ? 1024 : texOpts.detail ? 512 : 256 }) : null,
      texOpts.max > 256 ? loadTex(`mat/${n}_h.webp`, { srgb: false, max: texOpts.detail ? 512 : 256 }) : null]);
    TEX[n] = { a, d, h };
  }));
}

const MASKED = new Set(['corrugated', 'rust', 'plate']);
// per kind of stuff: [imperfection, edge wear]
const AGE = [[0.5, 0.9], [0.7, 0.9], [0.7, 0.8], [0.7, 0.9], [0.2, 0], [0.3, 0], [0.8, 0.5]];
function reliefU(name, tile) {
  const [depth, kind, su = 0, sv = 0, layer = -1] = RELIEF[name] || RELIEF.matte, [imp, wear] = AGE[kind];
  const clean = name === 'mirror' || name === 'chrome' || name === 'glass';
  return { uRel: { value: new THREE.Vector4(depth, tile, su || 1, sv || 1) }, uAge: { value: new THREE.Vector4(kind, clean ? 0.25 : imp, clean ? 0 : wear, Math.max(layer, 0)) }, uPomK: { value: Math.min(3, Math.max(1, depth / 0.04)) } };
}

export function surf(name, ground = false) {
  const key = name + (ground ? ':g' : '');
  if (cache.has(key)) return cache.get(key);
  let m;
  const S = SURF[name], T = TEX[name];
  if (S && T) {
    m = new THREE.MeshStandardMaterial({ map: T.a, normalMap: T.d, metalness: S[2], roughness: 0.8, vertexColors: true });
    m.normalScale.set(1, -1);
    const wet = { grass: 0.15, drygrass: 0.1, dirt: 0.4, forest: 0.25, needles: 0.2, path: 0.5, carpet: 0, hex: 0, wood: 0.3, planks: 0.3, parquet: 0.3, epoxy: 0.5, floor: 0.6, fabric: 0, sand: 0.3, gravel: 0.4 }[name] ?? 1;
    if (T.d && T.h) patch(m, ground ? 'ground' : 'surf', { rough: S[1], macro: S[3], laid: LAID.has(name), wet, surf: name, masked: MASKED.has(name), key: MASKED.has(name) ? 'k' : '', u: { ...reliefU(name, S[0]), tRelief: { value: T.h } } });
    else patch(m, ground ? 'ground' : 'surf', { rough: S[1], macro: S[3], laid: LAID.has(name), key: LAID.has(name) ? 'l' : '', wet });
  } else {
    const P = PLAIN[name] || PLAIN.matte, n = PLAIN[name] ? name : 'matte';
    m = new THREE.MeshStandardMaterial({ roughness: P[0], metalness: P[1], vertexColors: true });
    patch(m, ground ? 'ground' : 'surf', { macro: P[2] ?? 0.1, wet: P[3] ?? 1, key: 'p', surf: n, u: { ...reliefU(n, 2), tDetail } });
  }
  m.userData.shared = true;
  cache.set(key, m); return m;
}
// Relief settings follow the quality preset.
export function setLook(t) { LOOK.tier = t; U.uPom.value.x = tier().range || 1; }
export const PLAIN = { matte: [0.85, 0, 0.12], satin: [0.45, 0, 0.06], gloss: [0.18, 0, 0.03], metal: [0.35, 1, 0.1], chrome: [0.12, 1, 0], glass: [0.08, 0.6, 0.05], mirror: [0.12, 0.8, 0.02, 1.3] };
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
        ${style === 3 ? 'wc = mix(wc, vColor.rgb * 1.4, 0.75); lit *= 0.6 + 0.4 * sin(uTime * 0.7 + id.y * 0.3 + seed * 9.0);' : ''}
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

export function refreshShared() { for (const m of cache.values()) m.needsUpdate = true; }
export function shared(key, make) { if (!cache.has(key)) { const m = make(); m.userData.shared = true; cache.set(key, m); } return cache.get(key); }
