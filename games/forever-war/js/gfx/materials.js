// Physically based materials with shared atmosphere: height fog with sun
// in-scattering, wetness, settled snow, wind and the suit's camouflage.
import * as THREE from './three.js';
import { RELIEF, KIT_RELIEF, KIT_VPARS, KIT_WORLD, kitPars, kitMarch, SOLID_VPARS, SOLID_WORLD, solidPars, solidMarch, SOLID_SHADE } from './relief.js';
import { surfaceOf } from './solids.js';

const U = v => ({ value: v });
export const G = {
  uTime: U(0),
  uFogA: U(new THREE.Vector4(0, 0.05, 0, 1)), // base height, falloff, height density, max opacity
  uFogSun: U(new THREE.Vector3(0, 1, 0)),
  uFogSunCol: U(new THREE.Color(0, 0, 0)),
  uWet: U(0),
  uSnow: U(0),
  uSnowCol: U(new THREE.Color(0.8, 0.85, 0.9)),
  uWind: U(new THREE.Vector2(1, 0.3)),
  tNoise: U(null),
  uRim: U(new THREE.Color(0, 0, 0)),
  uCloth: U(0), // holds back pale cloth in scenes exposed for night
  uFill: U(new THREE.Color(0, 0, 0)), // soft key light on faces in close shots
  uBounce: U(new THREE.Color(0, 0, 0)), // sunlight thrown back up off the ground
  uKey: U(new THREE.Vector3(0, 1, 0)), // direction toward the key light
  tGrime: U(null),
  uRelief: U(new THREE.Vector4(1, 1, 1, 0)), // share of the built range and steps, self-shadowing; follows a change of tier
};
// Detail chosen by the graphics tier when a material is made.
export const look = { relief: RELIEF.medium, fine: true, built: RELIEF.medium };

// Materials keep the relief they were built with. A lower tier chosen later
// shortens their march at once; the next scene is built for that tier.
export function setRelief(q, build = false) {
  look.relief = q;
  if (build) look.built = q;
  const b = look.built || q || RELIEF.low;
  if (q) G.uRelief.value.set(Math.min(1, q[2] / b[2]), Math.min(1, q[0] / b[0]), q[1] ? 1 : 0, 0); else G.uRelief.value.set(0, 0, 0, 0);
}

// Tileable value noise used for macro variation, camouflage and effects.
export function noiseTexture() {
  if (G.tNoise.value) return G.tNoise.value;
  const S = 256, d = new Uint8Array(S * S * 4);
  let seed = 1337; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let c = 0; c < 4; c++) {
    const acc = new Float32Array(S * S); let amp = 0.5;
    for (let o = c === 3 ? 3 : 0; o < 6; o++) {
      const n = 4 << o, L = Float32Array.from({ length: n * n }, rnd);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const fx = x / S * n, fy = y / S * n, ix = fx | 0, iy = fy | 0; let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const a = L[iy * n + ix], b = L[iy * n + (ix + 1) % n], e = L[((iy + 1) % n) * n + ix], f = L[((iy + 1) % n) * n + (ix + 1) % n];
        acc[y * S + x] += amp * (a + (b - a) * tx + (e - a) * ty + (a - b - e + f) * tx * ty);
      }
      amp *= 0.55;
    }
    let lo = 9, hi = -9; for (const v of acc) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < S * S; i++) d[i * 4 + c] = c === 3 ? rnd() * 255 : (acc[i] - lo) / (hi - lo) * 255;

  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  G.tNoise.value = t;
  return t;
}

export const FOG_GLSL = `
uniform vec4 uFogA; uniform vec3 uFogSun; uniform vec3 uFogSunCol;
vec3 fwFog(vec3 col, vec3 wp, vec3 fc, float dens){
  vec3 rd = wp - cameraPosition; float d = length(rd); rd /= max(d, 1e-4);
  float f1 = 1.0 - exp(-d * dens);
  float k = uFogA.y; float h0 = cameraPosition.y - uFogA.x; float dy = rd.y * d;
  float integ = abs(dy * k) > 1e-3 ? (1.0 - exp(-dy * k)) / (dy * k) : 1.0;
  float f2 = 1.0 - exp(-uFogA.z * exp(clamp(-h0 * k, -20.0, 8.0)) * d * integ);
  float f = min(1.0 - (1.0 - f1) * (1.0 - f2), uFogA.w);
  float s = max(dot(rd, uFogSun), 0.0);
  vec3 c = fc + uFogSunCol * (pow(s, 6.0) * 0.22 + pow(s, 40.0) * 0.4);
  return mix(col, c, f);
}`;

const VPARS = `varying vec3 vWp; varying vec3 vWn; uniform float uTime; uniform vec2 uWind;\n`;
const FPARS = `varying vec3 vWp; varying vec3 vWn; uniform float uTime; uniform float uWet; uniform float uSnow; uniform vec3 uSnowCol; uniform sampler2D tNoise; uniform sampler2D tGrime; uniform vec3 uRim; uniform vec3 uBounce; uniform vec3 uKey; uniform vec4 uRelief;\n${FOG_GLSL}\n`;
// Light bounced off sunlit ground reaches undersides and the lower half of walls.
const BOUNCE = `{ float up = dot(normal, viewMatrix[1].xyz); reflectedLight.indirectDiffuse += uBounce * material.diffuseColor * saturate(0.55 - up * 0.6); }`;

// spec: { key, uniforms, vpars, fpars, vert, world, pre, map, color, rough, normal, emissive, phys, sun, direct, light, out }
//   pre runs before the albedo is read; sun names a function(L) scaling the key light;
//   direct is the body of a hook run for every light after the standard response.
export function patch(mat, spec = {}) {
  noiseTexture();
  const uni = { ...G, ...(spec.uniforms || {}) };
  mat.userData.u = uni;
  const op = spec.local ? 'varying vec3 vOp;\n' : ''; // object-space position, only where it is read
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = VPARS + op + (spec.vpars || '') + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${op ? 'vOp = position;' : ''}\n${spec.vert || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp4 = vec4(transformed, 1.0); vec3 wn3 = objectNormal;
          #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4; wn3 = mat3(instanceMatrix) * wn3;
          #endif
          vWp = (modelMatrix * wp4).xyz; vWn = normalize(mat3(modelMatrix) * wn3);
          ${spec.world || ''} }`);
    let f = FPARS + op + (spec.fpars || '') + sh.fragmentShader;
    if (spec.late) f = f.replace('void main() {', `${spec.late}\nvoid main() {`);
    if (spec.swap) for (const c of ['roughnessmap_fragment', 'metalnessmap_fragment', 'aomap_fragment', 'normal_fragment_maps']) {
      let t = THREE.ShaderChunk[c]; for (const [a, b] of spec.swap) t = t.replace(a, b);
      f = c === 'normal_fragment_maps' || c === 'aomap_fragment' ? f : f.replace(`#include <${c}>`, t);
      if (c === 'normal_fragment_maps') spec.normal ||= t;
      if (c === 'aomap_fragment') f = f.replace('#include <aomap_fragment>', t + '\n#include <fw_after_ao>');
    }
    if (spec.pre) f = f.replace('#include <map_fragment>', `${spec.pre}\n${spec.map ?? '#include <map_fragment>'}`);
    if (spec.sun || spec.direct) {
      let L = THREE.ShaderChunk.lights_fragment_begin; const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
      if (spec.sun) { const i = L.indexOf('NUM_DIR_LIGHTS > 0'); L = L.slice(0, i) + L.slice(i).replace(call, `if (directLight.color.r + directLight.color.g > 0.0) directLight.color *= ${spec.sun}(directLight.direction);\n${call}`); }
      if (spec.direct) {
        L = L.replaceAll(call, `${call}\nfwDirect(directLight, geometryNormal, geometryViewDir, material, reflectedLight);`);
        f = f.replace('void main() {', `void fwDirect(IncidentLight li, vec3 N, vec3 V, PhysicalMaterial material, inout ReflectedLight reflectedLight){ ${spec.direct} }\nvoid main() {`);
      }
      f = f.replace('#include <lights_fragment_begin>', L);
    }
    if (spec.phys) f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${spec.phys}`);
    f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${spec.color || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${spec.rough || ''}`)
      .replace('#include <normal_fragment_maps>', `${spec.normal || '#include <normal_fragment_maps>'}`)
      .replace('#include <emissivemap_fragment>', `${spec.emissive || '#include <emissivemap_fragment>'}`)
      .replace(/#include <(aomap_fragment|fw_after_ao)>/, (_, c) => `${c === 'aomap_fragment' ? '#include <aomap_fragment>' : ''}\n${spec.bounce === false ? '' : BOUNCE}\n${spec.light || ''}`)
      .replace('#include <opaque_fragment>', `${spec.out || ''}\n#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
        #ifdef FOG_EXP2
        gl_FragColor.rgb = fwFog(gl_FragColor.rgb, vWp, fogColor, fogDensity);
        #endif
        #endif`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'fw:' + (spec.key || 'base');
  return mat;
}

const WEATHER_C = `
  float fwN = texture2D(tNoise, vWp.xz * 0.11 + vWp.y * 0.07).r;
  float fwSnow = uSnow * smoothstep(0.45, 0.8, normalize(vWn).y + (fwN - 0.5) * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, uSnowCol, fwSnow);
  diffuseColor.rgb *= 1.0 - uWet * 0.35;`;
const WEATHER_R = `roughnessFactor = mix(roughnessFactor, 0.7, fwSnow); roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.35, uWet); metalnessFactor *= 1.0 - fwSnow;`;

// A rim of light around figures, strongest on the side the key light comes from.
const RIM = `{ vec3 rv = normalize(vViewPosition); float fr = pow(1.0 - saturate(dot(normal, rv)), 3.0);
  vec3 kl = normalize((viewMatrix * vec4(uKey, 0.0)).xyz); float side = saturate(dot(normal, kl) * 0.6 + 0.5), back = saturate(0.5 - dot(rv, kl) * 0.5);
  reflectedLight.indirectDiffuse += uRim * fr * (diffuseColor.rgb * 2.0 + 0.04) * (0.55 + 0.9 * side * back); }`;

// Light that travels under the surface: it wraps past the terminator, tinted,
// and glows through thin parts seen against the light. `amt` and `tint` are GLSL.
export const scatter = (amt, tint, wrap = 0.5) => `if (${amt} > 0.01) {
  float nl = dot(N, li.direction), w = ${wrap.toFixed(2)};
  float wrapped = saturate((nl + w) / (1.0 + w)), extra = max(wrapped * wrapped * (1.0 + w * 0.5) - saturate(nl), 0.0);
  vec3 th = normalize(li.direction + N * 0.4); float thru = pow(saturate(dot(V, -th)), 4.0) * 0.5;
  reflectedLight.directDiffuse += li.color * ${tint} * material.diffuseColor * RECIPROCAL_PI * (extra * 1.6 + thru) * ${amt};
}`;

// Material for a baked model kit.
export function kitMaterial(kit, o = {}) {
  if (!o.own && !o.camo && kit.mat && kit.matFor === look.relief) return kit.mat;
  const m = new THREE.MeshStandardMaterial({ map: kit.map, normalMap: kit.nrm, roughnessMap: kit.orm, metalnessMap: kit.orm, aoMap: kit.orm, roughness: 1, metalness: 1, aoMapIntensity: 1 });
  m.normalScale.set(1, -1);
  if (o.color) m.color.set(o.color);
  const uni = { tX: U(kit.x), uGlow: U(o.glow ?? 4), uFlash: U(new THREE.Color(0, 0, 0)), uCamoA: U(new THREE.Color(1, 1, 1)), uCamoB: U(new THREE.Color(1, 1, 1)), uCamoC: U(new THREE.Color(1, 1, 1)), uCamoK: U(0) };
  const x = !!kit.x, camo = !!o.camo, actor = !!o.actor, hull = o.hull || 0;
  const K = kit.h && kit.nrm && look.relief?.[1] ? KIT_RELIEF[kit.name] : null, kp = K && kitPars(look.relief, K, kit.h.image.width || 1024), cut = !!K?.round;
  if (K) uni.tKH = U(kit.h);
  const uv = K ? 'kUv' : 'vMapUv', S = (t, c) => (K ? `textureGrad(${t}, kUv, kDx, kDy)` : `texture2D(${t}, ${c})`);
  const sss = K && SCATTERS.has(kit.name);
  patch(m, {
    key: `kit${+x}${+camo}${+actor}${hull}${K ? kit.name + look.relief[0] : ''}`, uniforms: uni, local: camo,
    fpars: 'uniform sampler2D tX; uniform float uGlow; uniform vec3 uFlash; uniform vec3 uCamoA, uCamoB, uCamoC; uniform float uCamoK; vec4 fwX;\n',
    ...(K ? {
      vpars: KIT_VPARS, world: KIT_WORLD, late: kp.glsl, pre: kitMarch(cut), map: 'diffuseColor *= textureGrad(map, kUv, kDx, kDy);',
      swap: [['texture2D( roughnessMap, vRoughnessMapUv )', S('roughnessMap')], ['texture2D( metalnessMap, vMetalnessMapUv )', S('metalnessMap')], ['texture2D( aoMap, vAoMapUv )', S('aoMap')], ['texture2D( normalMap, vNormalMapUv )', S('normalMap')]],
      sun: kp.shade ? 'fwSun' : '', out: cut ? 'if (kMiss) discard;' : '', direct: sss ? scatter('kSss', 'vec3(1.0, 0.55, 0.4)') : '',
    } : {}),
    color: (x ? `fwX = ${S('tX', uv)};\n` : "fwX = vec4(0.0);\n") + (camo ? `{
        vec2 cp = vOp.xy * 1.7 + vOp.z * 1.3;
        float a = texture2D(tNoise, cp).g, b = texture2D(tNoise, cp * 1.6 + 0.37).b;
        vec3 cc = mix(uCamoA, uCamoB, smoothstep(0.48, 0.52, a) * uCamoK);
        cc = mix(cc, uCamoC, smoothstep(0.6, 0.63, b) * uCamoK);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * cc * 1.9, fwX.g);
      }` : '') + (actor ? '' : WEATHER_C) + (hull ? `diffuseColor.rgb = diffuseColor.rgb * ${hull.toFixed(2)} + 0.012;` : ''),
    rough: (actor ? '' : WEATHER_R) + (hull ? 'metalnessFactor *= 0.55; roughnessFactor = max(roughnessFactor, 0.4);' : ''),
    emissive: (x ? 'totalEmissiveRadiance += diffuseColor.rgb * fwX.r * uGlow;\n' : 'totalEmissiveRadiance += emissive * 0.0;\n') + (actor ? 'totalEmissiveRadiance += uFlash * (0.35 + pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0));' : ''),
    light: (actor || hull ? RIM : '') + (K && K.depth > 3 ? 'reflectedLight.indirectDiffuse *= 1.0 - kT * 0.3 * kK;' : ''),
  });
  if (!o.own && !o.camo) { kit.mat = m; kit.matFor = look.relief; }
  return m;
}
const SCATTERS = new Set(['tauran', 'grazer', 'shark', 'alien']);

// Built scenery from a SolidBatch. `s` is a scanned surface, or null for plain
// painted or bare stock. UVs are in metres / tile.
// o: { cut, rough, metal, color, vc, weather, bounce, room, grime, bump, seams }
export function solidMaterial(s, o = {}) {
  const P = surfaceOf(s ? s.name : 'plain'), tex = !!s, nrm = !!s?.nrm, height = !!(s?.h && nrm && look.relief), cut = height && !!o.cut;
  const q = height ? look.relief : null, shade = !!q?.[1], fine = look.fine && !!G.tGrime.value;
  const metal = o.metal ?? (P.metal && s?.h ? P.metal : 0), metalMap = o.metal === undefined && metal > 0;
  const m = new THREE.MeshStandardMaterial({ map: s?.map || null, normalMap: s?.nrm || null, roughness: o.rough ?? (tex ? 1 : 0.6), metalness: metal, color: o.color ?? 0xffffff, vertexColors: o.vc !== false });
  const ns = o.bump ?? 1; m.normalScale.set(ns, -ns); m.defines = { ...m.defines, USE_UV: '' };
  const weather = o.weather !== false, seam = o.seams === false ? 0 : P.seam, mode = { height, cut };
  const bare = !tex && metal > 0.4;
  const uni = { uSurf: U(new THREE.Vector4(P.wear, P.dirt, P.gloss, P.chip)), uSurf2: U(new THREE.Vector4(seam, metalMap ? 1 : 0, s?.h?.image?.width || 256, o.grime ?? 1)) };
  if (height) uni.tH = U(s.h);
  if (o.room) uni.uRoom = U(o.room);
  const pre = solidMarch(mode) + `
  vec3 sNm = vec3(0.5, 0.5, 0.8); float sWear = 0.0, sDirt = 0.0, sSeam = 0.0, sSmudge = 0.5, sScr = 0.0, sMet = 1.0; vec2 sTilt = vec2(0.0);
  vec2 sM = sUv / max(sScale, vec2(1e-4)); // metres across the face
  float sPx = max(length(sDx / max(sScale, vec2(1e-4))), 1e-5); // metres per pixel
  ${nrm ? 'sNm = textureGrad(normalMap, sUv, sDx, sDy).rgb;' : ''}
  ${height && metalMap ? 'sMet = textureLod(tH, sUv, sLod).g;' : ''}`;
  return patch(m, {
    key: `solid${+tex}${+nrm}${+height}${+cut}${q ? q.join('_') : ''}${+metalMap}${+weather}${+fine}${seam}${+bare}${o.bounce || 0}${o.room ? 1 : 0}`,
    uniforms: uni, vpars: SOLID_VPARS, world: SOLID_WORLD, pre,
    map: tex ? 'diffuseColor *= textureGrad(map, sUv, sDx, sDy);' : '',
    late: solidPars(q, mode) + (shade ? SOLID_SHADE : '') + (o.room ? 'uniform vec4 uRoom;\n' : '') + '\n',
    sun: shade ? 'fwSun' : '',
    color: `{ float mv = texture2D(tNoise, vWp.xz * 0.031 + vWp.y * 0.05).g; diffuseColor.rgb *= ${tex ? '0.82 + 0.36 * mv' : '0.94 + 0.12 * mv'}; }
    ${fine ? `{
      bool wallish = abs(sN.y) < 0.6; float dirtK = uSurf.y * uSurf2.w;
      vec3 g1 = texture2D(tGrime, sM * 0.37).rgb, g2 = texture2D(tGrime, sM * 0.11 + 0.37).rgb;
      float closeK = 1.0 - smoothstep(0.004, 0.02, sPx);
      sSmudge = g1.r * 0.6 + g2.r * 0.4; sScr = g1.g * closeK;
      // weathering: grime climbs from the ground and rain draws streaks down walls
      float foot = (1.0 - smoothstep(0.0, 0.5 + g2.r * 0.9, vF.w)) * float(wallish);
      float streak = wallish ? texture2D(tGrime, vec2(sM.x * 0.23, sM.y * 0.09)).b * ${weather ? '0.8' : '0.3'} : 0.0;
      float blot = smoothstep(0.55, 0.95, g2.r) * (wallish ? 0.45 : 0.25);
      sDirt = clamp((foot * 0.75 + streak * 0.6 + blot) * dirtK, 0.0, 1.0);
      ${height ? 'sDirt = clamp(sDirt + (1.0 - smoothstep(0.1, 0.6, sHit)) * 0.2 * dirtK * sK, 0.0, 1.0);' : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.52, 0.47, 0.41), sDirt * 0.8);
      ${seam ? `if (vF.x < 0.5 && vF.z < 0.5) { // cladding panels, each a touch different
        vec2 size = vec2(vE.x + vE.y, vE.z + vE.w), cnt = floor(size / vec2(uSurf2.x, uSurf2.x * 0.75) + 0.5);
        if (cnt.x * cnt.y > 1.5 || max(cnt.x, cnt.y) > 1.5) {
          cnt = max(cnt, 1.0); vec2 cell = size / cnt, pc = sEdge.xz / cell, id = floor(pc), f = (fract(pc) - 0.5) * cell;
          vec2 gap = cell * 0.5 - abs(f); gap += ((1.0 - step(0.5, id)) * step(f, vec2(0.0)) + step(cnt - 1.5, id) * step(vec2(0.0), f)) * 9.0;
          float gd = min(gap.x, gap.y), w = 0.006 + sPx;
          sSeam = (1.0 - smoothstep(0.004, w + 0.004, gd)) * clamp(0.012 / w, 0.25, 1.0);
          float lip = (1.0 - smoothstep(0.0, 0.02 + sPx, gd)) * closeK;
          sTilt += (gap.x < gap.y ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y))) * lip * 0.7;
          float hs = sHash(id + floor(vWp.xz * 0.05));
          diffuseColor.rgb *= (0.93 + 0.14 * hs) * (1.0 - sSeam * 0.75); sSmudge = mix(sSmudge, hs, 0.35);
          sNear = min(sNear, gd * 4.0 + 0.02);
        }
      }` : ''}
      // edge wear along free edges
      if (vF.x < 1.5) {
        float chipN = texture2D(tNoise, sM * 1.7).b * 0.6 + texture2D(tNoise, sM * 5.3).g * 0.4;
        float reach = (0.006 + 0.022 * uSurf.x) * smoothstep(0.3, 0.75, chipN) * 1.8;
        sWear = (1.0 - smoothstep(reach * 0.4, reach + sPx, sNear)) * uSurf.x * clamp(0.08 / (sPx * 6.0 + 0.04), 0.0, 1.0);
        if (vF.x < 0.5 && vF.z > 0.5) sWear = max(sWear, uSurf.x * smoothstep(0.45, 0.75, chipN) * 0.75);
        ${P.metal || bare ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.45, 0.46), sWear * 0.7);'
    : seam ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.26, 0.27), smoothstep(0.4, 0.75, sWear) * 0.6);'
    : 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.03, sWear * 0.7);'}
        // a rounded lip on edges too fine to chamfer
        if (vF.x < 0.5 && vF.z < 0.5 && sRound < 0.5) {
          vec4 lip = (1.0 - smoothstep(vec4(0.0), vec4(0.015 + sPx), vE)) * sFree;
          sTilt += vec2(lip.y - lip.x, lip.w - lip.z) * 0.8;
        }
      }
      diffuseColor.rgb *= 1.0 + sScr * ${P.metal || bare || seam ? '0.25' : '0.06'} * uSurf.z;
    }` : ''}
    ${weather ? WEATHER_C : ''}`,
    rough: `${nrm ? 'roughnessFactor = clamp(roughnessFactor * sNm.b, 0.05, 1.0);' : tex ? 'roughnessFactor *= 0.8;' : ''}
    metalnessFactor *= sMet;
    ${fine ? `// smudges and handling marks break up every reflection
    roughnessFactor = clamp(roughnessFactor + ((sSmudge - 0.5) * 0.22 + sScr * 0.15) * uSurf.z * (1.2 - roughnessFactor * 0.7), 0.05, 1.0);
    roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.85), sDirt * 0.7);
    metalnessFactor *= 1.0 - sDirt * 0.6;
    ${P.metal || bare ? 'roughnessFactor = mix(roughnessFactor, 0.3, sWear * 0.8); metalnessFactor = mix(metalnessFactor, 1.0, sWear * 0.8);'
    : seam ? '{ float w = smoothstep(0.4, 0.75, sWear) * 0.7; roughnessFactor = mix(roughnessFactor, 0.4, w); metalnessFactor = mix(metalnessFactor, 0.8, w); }'
    : 'roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.85, sWear);'}` : ''}
    ${weather ? WEATHER_R : ''}`,
    normal: `{ vec2 mn = ${nrm ? '(sNm.xy * 2.0 - 1.0) * normalScale' : 'vec2(0.0)'};
      ${fine && !tex ? 'mn += (texture2D(tNoise, sM * 0.9).rg - 0.5) * 0.06 * uSurf.z;' : ''}
      mn += sTilt;
      vec3 wn = normalize(sN + sT * mn.x + sB * mn.y);
      normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`,
    light: (height ? `{ float cav = mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.7, sHit), sK * clamp(sDepth * 40.0, 0.3, 1.0)); reflectedLight.indirectDiffuse *= cav; reflectedLight.indirectSpecular *= cav; reflectedLight.directDiffuse *= mix(1.0, cav, 0.4); }` : '')
      + (o.bounce ? `reflectedLight.indirectDiffuse += diffuseColor.rgb * ${o.bounce.toFixed(3)};` : '') + (o.room ? `
      { // light gathers less in the corners of a room
        vec3 rn = abs(normalize(vWn)); vec3 rd = vec3(uRoom.x - abs(vWp.x), min(vWp.y, uRoom.y - vWp.y), uRoom.z - abs(vWp.z));
        rd = max(rd, 0.0) + rn * 100.0;
        float ao = 1.0 - uRoom.w * (exp(-rd.x * 1.3) + exp(-rd.y * 1.3) + exp(-rd.z * 1.3)) * 0.6;
        ao = clamp(ao, 0.35, 1.0);
        reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao; reflectedLight.directDiffuse *= mix(1.0, ao, 0.5);
      }` : ''),
    out: cut ? 'if (sMiss) discard;' : '',
  });
}

export function plainMaterial(color, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, ...o.extra });
  if (o.emissive) { m.emissive.set(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
  return patch(m, { key: 'plain' });
}

// Wrapped fill from beside the camera, falling off with distance, with a warmer terminator for skin.
const FILL = `{ vec3 fv = normalize(vViewPosition); vec3 fd = normalize(vec3(0.45, 0.35, 0.82)); float fl = dot(normal, fd); float fw = saturate(fl * 0.6 + 0.4); float ff = 1.0 - smoothstep(2.5, 7.0, length(vViewPosition));
  reflectedLight.indirectDiffuse += uFill * diffuseColor.rgb * mix(vec3(1.0, 0.72, 0.6), vec3(1.0), fw) * fw * ff;
  float gl = pow(saturate(dot(normal, normalize(fd + fv))), mix(90.0, 8.0, roughnessFactor));
  reflectedLight.indirectSpecular += uFill * gl * (1.0 - roughnessFactor) * (1.0 - roughnessFactor) * 1.6 * ff; }`;

// People. The detail map holds normal x, y and roughness; skin is told from
// cloth by its roughness and warmth, and scatters light beneath the surface.
export function skinMaterial(map, nrm, hair) {
  const det = !hair && !!nrm;
  const m = new THREE.MeshStandardMaterial({ map, normalMap: hair ? null : nrm, roughness: hair ? 0.7 : 0.62, metalness: 0 });
  m.normalScale.set(0.6, -0.6);
  if (hair) { m.alphaTest = 0.35; m.side = THREE.DoubleSide; m.alphaToCoverage = true; }
  return patch(m, {
    key: 'skin' + +hair + +det, uniforms: { uFlash: U(new THREE.Color(0, 0, 0)), uDye: U(new THREE.Vector4(1, 1, 1, 0)) },
    fpars: 'uniform vec3 uFlash; uniform vec4 uDye; uniform vec3 uFill; uniform float uCloth; vec3 kNm; float kSkin;\n',
    // hair cards keep one outward normal on both sides
    normal: hair ? 'normal = normalize(vNormal);' : det ? '{ vec3 mapN; mapN.xy = (kNm.xy * 2.0 - 1.0) * normalScale; mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }' : '',
    color: `{ vec3 c0 = diffuseColor.rgb; float warm = saturate((c0.r - c0.b) / max(c0.r, 0.02) * 2.2 - 0.3) * step(c0.g, c0.r * 1.02);
      ${det ? 'kNm = texture2D(normalMap, vNormalMapUv).rgb; kSkin = warm * (1.0 - smoothstep(0.66, 0.76, kNm.b)) * smoothstep(0.2, 0.35, kNm.b);' : hair ? 'kSkin = 0.0;' : 'kSkin = warm * 0.6;'} }
      diffuseColor.rgb *= uDye.rgb; { float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb *= 1.0 - uCloth * smoothstep(0.14, 0.32, l); }`,
    rough: det ? 'roughnessFactor = kNm.b;' : '',
    // cloth reflects less sharply than skin
    phys: det ? '{ float sp = mix(1.0, 0.45, smoothstep(0.68, 0.85, kNm.b)); material.specularColor *= sp; material.specularF90 *= mix(1.0, 0.5, 1.0 - sp); }' : '',
    direct: hair ? scatter('0.5', 'vec3(1.0, 0.85, 0.7)', 0.6) : scatter('kSkin', 'vec3(1.0, 0.42, 0.28)', 0.55),
    emissive: 'totalEmissiveRadiance += uFlash * (0.35 + pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0));',
    light: RIM + FILL,
  });
}
