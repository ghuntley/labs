// Physically based surface shading on three.js's GGX model: albedo, normal,
// roughness and metalness maps, height fog, a baked ground light field and wet
// planar reflections.
import * as THREE from './three.js';
import { loadTex, texOpts, pool } from './assets.js';
import { FRAME, POM_PARS, pom, WEAR, LEAN } from './relief.js';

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
  tGrime: { value: blank(128, 128, 128) },
  tFinish: { value: blank(128, 128, 128) },
  uPom: { value: new THREE.Vector4(0, 30, 0, 1) }, // steps, range, shadow steps, on
  uAge: { value: new THREE.Vector4(1, 0.5, 1, 0) }, // weathering, rust, edge wear
  uBounce: { value: new THREE.Vector3() },
  uRimC: { value: new THREE.Vector3() },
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
uniform sampler2D tNoise, tCloud, tField, tRefl, tGrime, tFinish; uniform vec4 uField, uFieldP, uM, uR, uPom, uAge; uniform mat4 uReflM; uniform float uTime; uniform vec3 uFogSun, uSunDir, uBounce, uRimC;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;
// Baked lamp light, plus sunlight thrown back up off the ground.
const FIELD = `{
  vec2 fuv = (vW.xz - uField.xy) * uField.zw;
  vec3 fl = texture2D(tField, fuv).rgb; fl *= fl;
  float fall = exp(-max(vW.y, 0.0) / uFieldP.y);
  irradiance += fl * uFieldP.x * fall * (0.55 + 0.45 * vWN.y + 0.3);
  irradiance += (uBounce + fl * uFieldP.x * .3) * (.5 - .5 * vWN.y) * exp(-max(vW.y, 0.) / 8.);
}`;

// Light that soaks in under the surface and comes out past the terminator,
// and light shining through thin things from behind.
const SCATTER = `
vec3 scSss = vec3(0.); float scThru = 0.;
void RE_Direct_SC(const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight out_) {
  RE_Direct_Physical(l, P, N, V, CN, M, out_);
  float nl = dot(N, l.direction);
  vec3 wrapd = max(clamp((nl + scSss) / (1. + scSss), 0., 1.) - max(nl, 0.), 0.);
  out_.directDiffuse += wrapd * l.color * M.diffuseContribution * RECIPROCAL_PI * .8;
  if (scThru > 0.) {
    float back = pow(clamp(dot(V, -normalize(l.direction + N * .4)), 0., 1.), 4.) + max(-nl, 0.) * .15;
    vec3 thru = back * scThru * l.color * M.diffuseContribution * (scSss + .3) * RECIPROCAL_PI;
    out_.directDiffuse += thru / (1. + max(thru.r, max(thru.g, thru.b))); // a lamp right behind stays soft
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_SC
`;

// What the current quality level affords. tier: 0 bare, 1 lean, 2 moderate, 3 full.
export const LOOK = { pom: 0, range: 0, shadow: 0, bevels: 0, tier: 1, dress: 0, level: '' };

// Patch a standard material. kind: 'surf' | 'ground' | 'model' | 'actor' | 'facade' | 'leaf' | 'lit' | 'decal'
export function patch(m, kind = 'surf', o = {}) {
  const uM = { value: new THREE.Vector4(o.rough ?? 1, o.macro ?? 0.25, o.wet ?? 1, o.glow ?? 0) };
  const own = { uM, uR: { value: new THREE.Vector4(...(o.r || [0, 0, 0, 0])) }, ...(o.u || {}) };
  m.userData.u = own;
  const prev = o.prev, tier = LOOK.tier;
  const built = kind === 'surf' || kind === 'ground';
  const deep = built && o.r ? o.r[0] : 0;
  const H = built && tier >= 1 && !!o.u?.tH;
  // cheaper tiers keep relief for the surfaces where it shows most
  const steps = H && deep >= [9, 0.03, 0.012, 0.001][tier] ? LOOK.pom : 0, shadow = steps && (tier > 2 || deep >= 0.03) ? LOOK.shadow : 0;
  const carve = !!steps && !!o.shaped && deep >= 0.02;
  const wear = built && !!o.r, shaped = kind === 'surf' && !!o.shaped && tier >= 1;
  const seams = shaped && tier >= 2 && o.r[3] > 0;
  const sss = o.sss && (tier >= 2 || (tier === 1 && kind !== 'surf' && kind !== 'ground')) ? o.sss : null;
  m.onBeforeCompile = s => {
    prev?.(s);
    Object.assign(s.uniforms, U, own);
    let v = PARS_V + (o.vpars || '') + s.vertexShader, f = PARS_F + (o.fpars || '') + s.fragmentShader;
    if (shaped) { v = 'attribute vec4 aEdge; attribute vec4 aRim; varying vec4 vEdge; varying vec4 vRim;\n' + v.replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vRim = aRim;'); f = 'varying vec4 vEdge; varying vec4 vRim;\n' + f; }
    if (built) f = f.replace('void main() {', (steps ? FRAME : '') + (H ? POM_PARS : '') + 'void main() {');
    if (sss) f = f.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SCATTER);
    else f = '#define scSss scNone3\n#define scThru scNone\nvec3 scNone3; float scNone;\n' + f;
    if (o.vmain) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vmain);
    v = v.replace('#include <fog_vertex>', `#include <fog_vertex>
      vW = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
      vWN = inverseTransformDirection(transformedNormal, viewMatrix);`);
    if (built) {
      const uvName = m.map ? 'vMapUv' : 'vNormalMapUv', hasUv = !!(m.map || m.normalMap);
      let pre = shaped ? `float pBits = floor(vRim.w + .5); float pBevel = step(15.5, pBits); pBits -= pBevel * 16.;
        vec4 pFree = vec4(mod(pBits, 2.), mod(floor(pBits / 2.), 2.), mod(floor(pBits / 4.), 2.), mod(floor(pBits / 8.), 2.));\n` : '';
      if (steps) pre += pom(carve, steps, shadow);
      else if (hasUv) pre += `vec2 puv = ${uvName};`;
      const S = (t, uv = 'puv') => (steps ? `textureGrad(${t}, ${uv}, pdx, pdy)` : `texture2D(${t}, ${uv})`);
      const ROT = 'mat2(.8, .6, -.6, .8)';
      const t2 = steps ? `textureGrad(map, ${ROT} * puv * .43 + .37, ${ROT} * pdx * .43, ${ROT} * pdy * .43)` : `texture2D(map, ${ROT} * puv * .43 + .37)`;
      const tex = !m.map ? '' : kind === 'ground' ? `{ vec4 t1 = ${S('map')}; vec4 t2 = ${t2};
          float bl = smoothstep(.35, .65, texture2D(tNoise, vW.xz * .05).r); diffuseColor *= mix(t1, t2, bl * ${steps ? '.4' : '.7'}); }` : `diffuseColor *= ${S('map')};`;
      f = f.replace('#include <map_fragment>', `${pre}
        ${tex}
        vec3 nz = texture2D(tNoise, vW.xz * 0.021 + vW.y * 0.013).rgb;
        diffuseColor.rgb *= 1.0 + (nz.r - 0.5) * uM.y * 2.0;
        ${kind === 'surf' ? 'diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.1, 1.6, vW.y + step(0.7, abs(vWN.y)) * 9.0 + step(vW.y, -0.2) * 9.0));' : ''}
        vec3 hm = ${H ? S('tH') + '.rgb' : 'vec3(1.)'};`);
      if (m.normalMap) {
        f = f.replace('#include <roughnessmap_fragment>', o.finish ? `vec3 nrm = ${S('normalMap')}.rgb; float roughnessFactor = clamp(roughness + (nrm.b - 0.5) * uM.x, 0.05, 1.0);`
          : `vec3 nrm = ${S('normalMap')}.rgb; float roughnessFactor = clamp(nrm.b * uM.x${tier >= 2 ? ' + (texture2D(tFinish, vW.xz * .23 + vW.y * .31).b - .5) * .16' : ' + (nz.g - .5) * .12'}, 0.05, 1.0);`)
          .replace('#include <normal_fragment_maps>', `{ vec3 mapN; mapN.xy = (nrm.xy * 2.0 - 1.0) * normalScale; mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }`);
      } else f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * uM.x + (nz.g - .5) * .1, 0.05, 1.0);');
      if (H) f = f.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * hm.b;');
      const W = !wear ? 'float wAO = 1.;' : tier >= 2 ? WEAR(shaped, !!o.finish, seams && m.normalMap) : LEAN(shaped);
      f = f.replace('#include <emissivemap_fragment>', W + `
        ${H ? 'wAO *= mix(1., hm.g, .85);' : ''}
        ${sss ? `scSss = vec3(${sss[0]}); scThru = ${sss[1]};` : ''}
        #include <emissivemap_fragment>`);
      if (H || seams) f = f.replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= wAO; reflectedLight.indirectSpecular *= mix(1., wAO, .7); reflectedLight.directDiffuse *= mix(1., wAO, .35)${shadow ? ' * pShade; reflectedLight.directSpecular *= pShade' : ''};`);
    } else if (kind === 'leaf') {
      f = f.replace('#include <map_fragment>', `#include <map_fragment>
        vec3 nz = texture2D(tNoise, vW.xz * 0.021 + vW.y * 0.013).rgb;
        diffuseColor.rgb *= 1.0 + (nz.r - 0.5) * uM.y * 2.0;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * uM.x, 0.05, 1.0);');
    }
    if (kind === 'ground') {
      f = f.replace('#include <lights_physical_fragment>', `
        float wet = 0.0;
        if (uFieldP.z > 0.0 && vWN.y > 0.8) {
          float pn = texture2D(tCloud, vW.xz * 0.02).g * 0.6 + texture2D(tNoise, vW.xz * 0.11).r * 0.4;
          float wk = uFieldP.z * uM.z;
          wet = clamp(wk * (0.55 + smoothstep(0.38, 0.68, pn) * 0.6)${H ? ' + (.5 - hm.r) * .5 * wk' : ''}, 0.0, 1.0);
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
  const key = `sc-${kind}${tier}${o.finish ? 'f' : ''}${shaped ? 's' : ''}${H ? 'h' : ''}${steps ? steps + '.' + shadow : ''}${carve ? 'c' : ''}${wear ? 'w' : ''}${seams ? 'j' : ''}${sss ? [].concat(sss).join() : ''}${o.key || ''}`;
  m.customProgramCacheKey = () => key;
  return m;
}

// ---------------------------------------------------------------- library
// name: [metres per tile, roughness scale, metalness, macro variation]
export const SURF = {
  asphalt: [6, 1, 0, 0.3], concrete: [3, 1, 0, 0.3], floor: [4, 1, 0, 0.3], paving: [3, 1, 0, 0.2], stucco: [3, 1, 0, 0.15], brick: [2.5, 1, 0, 0.2],
  block: [3, 1, 0, 0.25], corrugated: [3, 0.8, 0.5, 0.2], container: [3, 0.8, 0.3, 0.3], rust: [3, 1, 0.45, 0.3], plate: [2, 0.8, 0.9, 0.2], steel: [3, 0.8, 0.6, 0.2],
  shutter: [3, 0.9, 0.4, 0.2], grass: [4, 1, 0, 0.45], dirt: [5, 1, 0, 0.45], sand: [8, 1, 0, 0.3], rock: [8, 1, 0, 0.4], forest: [5, 1, 0, 0.4], bark: [1.5, 1, 0, 0.2],
  planks: [3, 1, 0, 0.25], wood: [3, 0.8, 0, 0.1], walnut: [1.5, 0.7, 0, 0.05], siding: [3, 1, 0, 0.1], roof: [4, 1, 0, 0.2], tiles: [4, 1, 0, 0.2], tatami: [1.8, 1, 0, 0.05],
  tile: [2, 0.6, 0, 0.1], marble: [3, 0.5, 0, 0.05], carpet: [2, 1, 0, 0.2], ceiling: [2.4, 1, 0, 0.05], fabric: [1, 1, 0, 0.1], mud: [6, 1, 0, 0.4], panel: [3, 0.8, 0, 0.1], hangar: [8, 1, 0, 0.3],
};
// name: [relief depth in metres, weathering, edge wear, panel seam spacing]
export const RELIEF = {
  asphalt: [0.025, 0.5, 0, 0], concrete: [0.012, 1, 0.8, 2.4], floor: [0.01, 0.7, 0.5, 0], paving: [0.03, 0.7, 0.6, 0], stucco: [0.012, 0.8, 0.7, 0], brick: [0.045, 0.8, 0.3, 0],
  block: [0.06, 0.9, 0.35, 0], corrugated: [0.035, 1, 0.6, 0], container: [0.06, 1, 0.8, 0], rust: [0.02, 0.8, 0.7, 1.5], plate: [0.012, 0.6, 0.8, 0], steel: [0.008, 0.8, 0.7, 1.5],
  shutter: [0.04, 0.8, 0.6, 0], grass: [0.05, 0.2, 0, 0], dirt: [0.07, 0.3, 0, 0], sand: [0.12, 0.1, 0, 0], rock: [0.35, 0.4, 0, 0], forest: [0.1, 0.2, 0, 0], bark: [0.06, 0.3, 0, 0],
  planks: [0.03, 0.7, 0.7, 0], wood: [0.008, 0.3, 0.7, 0], walnut: [0.003, 0.15, 0.6, 0.9], siding: [0.035, 0.6, 0.5, 0], roof: [0.06, 0.6, 0.3, 0], tiles: [0.1, 0.6, 0.3, 0], tatami: [0.008, 0.1, 0, 0],
  tile: [0.008, 0.4, 0.5, 0], marble: [0.004, 0.15, 0.4, 0], carpet: [0.006, 0.4, 0, 0], ceiling: [0.015, 0.3, 0, 0], fabric: [0.006, 0.3, 0.2, 0], mud: [0.08, 0.3, 0, 0], panel: [0.04, 0.3, 0.6, 0], hangar: [0.015, 0.8, 0.5, 0],
  matte: [0, 0.6, 0.7, 2], satin: [0, 0.5, 0.9, 1.6], gloss: [0, 0.15, 0.3, 2.5], metal: [0, 0.4, 0.6, 1.2], chrome: [0, 0.1, 0, 0], glass: [0, 0.08, 0, 0], mirror: [0, 0, 0, 0],
};
export const reliefOf = n => (SURF[n] ? RELIEF[n][0] : 0);
const SSS = { fabric: ['.4, .35, .3', '.35'], marble: ['.3, .25, .2', '0.'], carpet: ['.25, .25, .25', '0.'], grass: ['.3, .4, .15', '0.'] };

export const TEX = {};
export const HDRI = {};
const HDRIS = 'city night dusk day golden dawn overcast neon club warm cold dim bright'.split(' ');
const cache = new Map();

export async function loadCommon() {
  const lin = (n, max = 512) => loadTex(`mat/${n}.webp`, { srgb: false, max });
  const skies = Promise.all(HDRIS.map(async h => { const t = HDRI[h] = await loadTex(`hdri/${h}.webp`, { srgb: false, max: 512 }); t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 1; }));
  const [n, w, s, c, f, g, d] = await Promise.all([lin('noise'), lin('waves'), loadTex('mat/smoke.webp', { srgb: false, repeat: false, max: 512 }), lin('clouds'), lin('finish_n'), lin('grime'), loadTex('mat/decals.webp', { repeat: false, max: 1024 })]);
  await skies;
  U.tNoise.value = TEX.noise = n; TEX.waves = w; TEX.smoke = s; TEX.clouds = c; U.tCloud.value = c; U.tFinish.value = TEX.finish = f; U.tGrime.value = g; TEX.decals = d;
}
export function loadSurfs(names) {
  const max = texOpts.maps;
  return pool([...new Set(names)].filter(n => SURF[n] && (!TEX[n] || (max && !TEX[n].d))).map(n => async () => {
    const [a, d, h] = await Promise.all([loadTex(`mat/${n}.webp`), max ? loadTex(`mat/${n}_n.webp`, { srgb: false, max }) : null, max ? loadTex(`mat/${n}_h.webp`, { srgb: false, max }) : null]);
    TEX[n] = { a, d, h };
  }));
}

// shaped: the geometry carries edge and curvature data from the kit.
export function surf(name, ground = false, shaped = false) {
  const key = `${name}${ground ? ':g' : ''}${shaped ? ':s' : ''}:${LOOK.level}`;
  if (cache.has(key)) return cache.get(key);
  let m;
  const S = SURF[name], T = TEX[name], on = !!texOpts.maps;
  if (S && T) {
    m = new THREE.MeshStandardMaterial({ map: T.a, normalMap: on ? T.d : null, metalness: S[2], roughness: 0.8, vertexColors: true });
    m.normalScale.set(1, -1);
    patch(m, ground ? 'ground' : 'surf', { rough: S[1], macro: S[3], wet: { grass: 0.15, dirt: 0.4, forest: 0.2, carpet: 0, tatami: 0, sand: 0.3, mud: 0.6 }[name] ?? 1,
      r: RELIEF[name], shaped, sss: SSS[name], u: on && T.h ? { tH: { value: T.h } } : {} });
  } else {
    const nm = PLAIN[name] ? name : 'matte', P = PLAIN[nm], F = on && LOOK.tier >= 2 && TEX.finish ? FINISH[nm] : null;
    m = new THREE.MeshStandardMaterial({ roughness: P[0], metalness: P[1], normalMap: F ? TEX.finish : null, vertexColors: true });
    if (F) m.normalScale.set(F[0], -F[0]);
    patch(m, ground ? 'ground' : 'surf', { macro: P[2] ?? 0.1, wet: P[3] ?? 1, r: RELIEF[nm], shaped, ...(F ? { finish: true, rough: F[1] } : {}) });
  }
  m.userData.shared = true;
  cache.set(key, m); return m;
}
export const PLAIN = { matte: [0.85, 0, 0.12], satin: [0.45, 0, 0.06], metal: [0.35, 1, 0.1], gloss: [0.18, 0, 0.03], chrome: [0.12, 1, 0], glass: [0.08, 0.6, 0.05], mirror: [0.2, 0, 0.02, 1.3] };
// One of the library's surfaces on a standalone object.
export function skin(name, o = {}) {
  const S = SURF[name], T = TEX[name];
  if (!T) return new THREE.MeshStandardMaterial(o);
  const on = !!texOpts.maps && !!T.h;
  const m = new THREE.MeshStandardMaterial({ map: T.a, normalMap: on ? T.d : null, roughness: 0.8, ...o, metalness: S[2] });
  m.normalScale.set(1, -1);
  return patch(m, 'surf', { rough: S[1] * (o.roughness ? o.roughness / 0.7 : 1), macro: S[3], r: RELIEF[name], sss: SSS[name], u: on ? { tH: { value: T.h } } : {} });
}

// [relief, unevenness of roughness] for the plain finishes
const FINISH = { matte: [0.7, 0.3], satin: [0.35, 0.35], gloss: [0.12, 0.18], metal: [0.4, 0.4], chrome: [0.05, 0.12], glass: [0.03, 0.15], mirror: [0.03, 0.15] };
export const tileOf = n => SURF[n]?.[0] || 2;

// A light source with a body: a glossy diffuser that emits its vertex colour
// scaled by `gain` and still catches highlights.
export function glow(gain = 3) {
  const key = 'glow' + gain;
  if (cache.has(key)) return cache.get(key);
  const m = lit({ vertexColors: true }, { gain, body: 0.12, key: 'v' });
  m.userData.shared = true; cache.set(key, m); return m;
}

// Self-lit PBR surface. The colour (map x tint x vertex or instance colour)
// is emitted; `body` is the share of it that also reflects light.
export function lit(o = {}, { gain = 1, body = 0.3, rough = 0.35, metal = 0, key = '', frag = [], emit, ...rest } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, ...o });
  return patch(m, 'lit', { ...rest, key, rough: gain, macro: body, frag: [...frag,
    ['#include <emissivemap_fragment>', emit || 'totalEmissiveRadiance = diffuseColor.rgb * uM.x; diffuseColor.rgb = min(diffuseColor.rgb, vec3(1.0)) * uM.y;']] });
}

// Procedural building facade with lit windows.
export function facade(style = 0) {
  const key = 'fac' + style + ':' + LOOK.tier, rich = LOOK.tier >= 2;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2, vertexColors: true });
  patch(m, 'facade', {
    key: String(style), u: { uNight: FACADE.uNight },
    fpars: 'uniform float uNight;\n' + (rich ? FRAME : ''),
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
        ${rich ? `// windows sit back in the wall: follow the view ray into the recess
        Frame ff = frameOf(-vViewPosition, normalize(vNormal), dFdx(vF), dFdy(vF));
        vec3 vd = -normalize(vViewPosition);
        vec2 into = vec2(dot(vd, ff.T), dot(vd, ff.B)) / max(-dot(vd, ff.N), .15) * .35 / cell;
        vec2 fr2 = fr + into;
        vec2 w3 = smoothstep(lo - fw, lo + fw, fr2) * (1.0 - smoothstep(1.0 - lo - fw, 1.0 - lo + fw, fr2));
        float hole = w2.x * w2.y, reveal = hole * (1. - w3.x * w3.y) * (1. - far);` : 'float hole = w2.x * w2.y, reveal = hole * (1. - smoothstep(lo.y, lo.y + .12, fr.y)) * .6 * (1. - far);'}
        float win = mix(hole - reveal, (1.0 - 2.0 * lo.x) * (1.0 - 2.0 * lo.y), far);
        float seed = floor(vF.x / 4096.0) * 0.137;
        float r = h21(id + seed * 91.0);
        float lit = step(${style === 3 ? '0.55' : '0.62'}, r) * (0.4 + 0.6 * h21(id * 1.7 + seed));
        lit = mix(lit, 0.28, far);
        vec3 wc = mix(vec3(1.0, 0.72, 0.42), vec3(0.6, 0.8, 1.0), step(0.6, h21(id + 7.0 + seed)));
        ${style === 3 ? 'wc = mix(wc, vColor.rgb * 1.4, 0.75); lit *= 0.6 + 0.4 * sin(uTime * 0.7 + id.y * 0.3 + seed * 9.0);' : ''}
        float blind = mix(0.55 + 0.45 * smoothstep(0.0, 0.8, fr.y), 0.8, far);
        vec3 wall = diffuseColor.rgb * (0.85 + 0.3 * texture2D(tNoise, vF * 0.05).r);
        ${style === 3 ? 'wall *= 0.08;' : !rich ? 'wall *= 1. - .2 * step(fr.y, lo.y) * w2.x * (fr.y / lo.y) * (1. - far) * uAge.x;' : `vec3 fgr = texture2D(tGrime, vec2(vF.x, -vF.y) * .05).rgb;
        float under = step(fr.y, lo.y) * w2.x * (fr.y / lo.y);
        wall *= 1. - (.3 * smoothstep(.45, .95, fgr.g) + .2 * under * (1. - far) + .15 * smoothstep(.45, 1., fgr.r)) * uAge.x;`}
        wall *= 1. - reveal * .55;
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
