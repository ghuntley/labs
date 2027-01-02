// Shared physically based (PBR) surfaces.
// Scanned sets carry albedo with occlusion, a packed normal + roughness map and a height map traced with
// silhouette parallax occlusion mapping. Every surface also takes imperfections, weathering, edge wear,
// rounded micro-bevels, bounce and rim light. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex } from '../app/assets.js';
import { ALBEDO } from './baked.js';

const V4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new THREE.Vector4(a, b, c, d) });
const C3 = (a = 0, b = 0, c = 0) => ({ value: new THREE.Color(a, b, c) });
export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: C3(1, 1, 1), uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: C3(1, 1, 1),
  uWear: { value: null }, uGrain: { value: null },
  uPom: V4(16, 30, 6, 1),      // march steps, reach in metres, shadow steps, silhouette cutting
  uEnv: V4(0, 1, 1, 0),        // ground height, how exposed to weather, age, how freshly kept
  uBounce: C3(), uRimC: C3(), uDust: C3(0.3, 0.27, 0.22),
};
// Light kept for faces: rim and fill from the look, and a soft key beside the camera while people talk.
export const look = { rim: C3(0.1, 0.1, 0.12), fill: C3(0.05, 0.05, 0.05), key: C3(), keyDir: { value: new THREE.Vector3(-0.55, 0.45, 0.7).normalize() } };
// detail: full shading; maps: normal maps; pom: 0 off .. 3 full
export const settings = { detail: true, maps: true, pom: 2, msaa: false };

// roughness scale, metalness, normal strength
const SURF = {
  marble: [0.5, 0, 0.6], tiles: [0.7, 0, 1], wood: [0.7, 0, 0.8], deck: [0.8, 0, 1], metal: [0.8, 0.7, 1], iron: [0.8, 0.6, 1], rust: [1, 0.3, 1],
  floor: [0.9, 0, 1], cobble: [0.9, 0, 1.2], flag: [0.9, 0, 1], snow: [0.9, 0, 0.6], mud: [0.7, 0, 1], leather: [0.85, 0, 0.9], slate: [0.85, 0, 1],
};
// Depth of relief as a share of one texture repeat. Surfaces not listed are smooth.
export const RELIEF = {
  sand: 0.006, gravel: 0.012, grass: 0.008, dirt: 0.01, mud: 0.01, ash: 0.01, rock: 0.03, cliff: 0.025, snow: 0.008, bark: 0.025, cobble: 0.014,
  blocks: 0.022, castle: 0.03, flag: 0.012, tiles: 0.003, brick: 0.016, adobe: 0.008, roof: 0.025, slate: 0.012, thatch: 0.02, planks: 0.005,
  deck: 0.006, concrete: 0.003, metal: 0.005, rust: 0.005, iron: 0.015, cracked: 0.01, pale: 0.01, old: 0.025,
};
export const hasRelief = n => settings.pom > 0 && n in RELIEF;
// Surfaces that are built up from measured geometry (edges, curvature).
export const measured = n => settings.maps && !['glow', 'leaf', 'sail', 'cloth2', 'glass', 'crystal'].includes(n);

export function noiseTexture() {
  if (U.uNoise.value) return U.uNoise.value;
  const N = 256, d = new Uint8Array(N * N * 4);
  let s = 12345; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, r); return (x, y) => {
    const fx = x / N * cells, fy = y / N * cells, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const at = (a, b) => g[((b % cells) * cells) + (a % cells)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }; };
  const chans = [0, 1, 2].map(c => [4, 8, 16, 32, 64].map(n => layer(c === 2 ? n * 2 : n)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    for (let c = 0; c < 3; c++) { let t = 0, a = 0.5, n = 0; for (const l of chans[c]) { t += l(x, y) * a; n += a; a *= 0.55; } d[(y * N + x) * 4 + c] = Math.max(0, Math.min(255, ((t / n - 0.5) * 1.8 + 0.5) * 255)); }
    d[(y * N + x) * 4 + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (U.uNoise.value = t);
}


let layers = null;
export function loadLayers() {
  return (layers ||= Promise.all([tex('gfx/tex/wear.webp', { srgb: false }), tex('gfx/tex/grain.webp', { srgb: false })])
    .then(([w, g]) => { U.uWear.value = w; U.uGrain.value = g; }).catch(e => { layers = null; throw e; }));
}

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC;\nuniform vec3 uBounce; uniform vec3 uRimC; uniform vec4 uPom; uniform vec4 uEnv;';

// Light that has bounced off the ground, and a rim that lifts forms off their background.
export const BOUNCE = `{
  vec3 bN = inverseTransformDirection(normal, viewMatrix);
  reflectedLight.indirectDiffuse += material.diffuseColor * uBounce * (.5 - .5 * bN.y);
}`;
const RIM = `{
  float rv = 1. - saturate(dot(nonPerturbedNormal, normalize(vViewPosition)));
  float upright = 1. - smoothstep(.5, .9, abs(inverseTransformDirection(nonPerturbedNormal, viewMatrix).y));
  reflectedLight.indirectSpecular += uRimC * upright * rv * rv * rv * rv * (.35 + .65 * saturate(dot(normal, uSunV) * .5 + .5)) * (.3 + diffuseColor.rgb);
}`;

// Subsurface scattering: light wraps past the terminator, tinted by what it travelled through, and shines through thin parts.
export const scatter = (tint, wrap, through) => `
float sssMask = 1.;
void RE_Direct_Scatter(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  vec3 w = vec3(${tint}) * ${wrap.toFixed(3)};
  vec3 wrapped = max(saturate((nl + w) / (1. + w)) - saturate(nl), 0.);
  float back = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * .35))), 4.) * ${through.toFixed(3)};
  reflectedLight.directDiffuse += directLight.color * material.diffuseColor * RECIPROCAL_PI * (wrapped + back * vec3(${tint})) * sssMask;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Scatter
`;

// March a view ray down through a height field. `go` is the travel in texture space over the full depth;
// `bend` lifts the ray back out as a curved surface falls away. Returns (uv, depth 0..1, hit).
export const MARCH = (steps, shade, height) => `
float pomH(vec2 p, vec2 dx, vec2 dy){ ${height} }
vec4 pomMarch(vec2 uv, vec2 go, float bend, float steps, vec2 dx, vec2 dy){
  float dt = 1. / steps, t = 0., prev = 0., gap = 1. - pomH(uv, dx, dy), before = gap;
  if (gap <= .002) return vec4(uv, 0., 1.);
  for (int i = 0; i < ${steps}; i++) {
    if (float(i) >= steps) break;
    prev = t; before = gap; t += dt;
    float z = t - bend * t * t;
    if (z < 0.) return vec4(uv + go * t, 0., 0.);
    gap = (1. - pomH(uv + go * t, dx, dy)) - z;
    if (gap <= 0.) {
      float a = prev, b = t, ga = before, gb = gap;
      #if ${steps} > 8
      for (int k = 0; k < ${steps > 12 ? 3 : 1}; k++) { float m = (a + b) * .5, g = (1. - pomH(uv + go * m, dx, dy)) - (m - bend * m * m); if (g > 0.) { a = m; ga = g; } else { b = m; gb = g; } }
      #endif
      t = mix(a, b, clamp(ga / max(ga - gb, 1e-5), 0., 1.));
      return vec4(uv + go * t, t - bend * t * t, 1.);
    }
  }
  return vec4(uv + go * t, t, bend > 1. ? 0. : 1.);
}
float pomShade(vec2 uv, float z, vec2 toLight, float n, vec2 dx, vec2 dy){
  float lit = 1.;
  #if ${shade} > 0
  if (z > .03 && n > 0.) for (int i = 1; i <= ${shade}; i++) {
    if (float(i) > n) break;
    float s = float(i) / n * z;
    float over = z - s - (1. - pomH(uv + toLight * s, dx, dy));
    lit = min(lit, 1. - saturate(over * 7.) * (1. - float(i) / (n + 2.)));
  }
  #endif
  return lit;
}`;
export const POM_TIERS = [null, { steps: 6, reach: 10, shade: 0, cut: 0 }, { steps: 10, reach: 18, shade: 3, cut: 1 }, { steps: 20, reach: 36, shade: 6, cut: 1 }];
// Relief deep enough to break the outline of what it covers.
export const carved = n => hasRelief(n) && !!POM_TIERS[settings.pom].cut && RELIEF[n] >= 0.015;
export function setRelief(tier) { settings.pom = tier; easeRelief(1); }
// `k` below 1 trims the cost of relief when frames run slow.
export function easeRelief(k) {
  const t = POM_TIERS[settings.pom];
  if (t) U.uPom.value.set(Math.max(4, Math.round(t.steps * k)), t.reach * k, k < 0.8 ? 0 : t.shade, t.cut); else U.uPom.value.set(0, 0, 0, 0);
}

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  noiseTexture();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        #endif
        vW = (modelMatrix * wp4).xyz;`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', (o.raw ? '' : '#include <color_fragment>') + '\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        ${o.ntap || 'nT = texture2D(normalMap, vNormalMapUv).xyz;'}
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.metal || ''))
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.emit || ''))
      .replace('#include <aomap_fragment>', `${o.bare ? '' : BOUNCE + RIM}
        ${o.bare ? '' : 'reflectedLight.indirectSpecular *= mix(1., .45, smoothstep(.6, .95, roughnessFactor) * (1. - metalnessFactor));'}
        reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    if (o.sss) f = f.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + o.sss);
    if (o.sun) f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= ${o.sun};`));
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;

// Surfaces are built for one quality; a change applies from the next scene on.
export const tierKey = () => `${+settings.detail}${+settings.maps}${settings.pom}`;
export function material(name) {
  const k = name + '|' + tierKey();
  if (!cache.has(k)) cache.set(k, make(name).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}

const WEATHER = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= 1. + (w1 - .5) * .44 * min(uEnv.z, 1.);
  diffuseColor.rgb *= .9 + .2*w2;
  diffuseColor.rgb *= 1. - uWet*.35;
}`;

// Layered surfaces (clear coat, sheen) cost more, so lighter settings keep the single layer.
const layered = (o, more) => (settings.detail ? new THREE.MeshPhysicalMaterial({ ...o, ...more }) : new THREE.MeshStandardMaterial(o));

// The full surface: relief, imperfections, weathering, worn and rounded edges, panel seams.
// s: { depth, wear, age, flaw, bevel, seam, grain, bump, metal, scan }
function surface(mat, key, s, hmap) {
  const tier = hmap ? POM_TIERS[settings.pom] : null, full = settings.detail;
  const defs = `${tier ? '#define POM' : ''}\n${tier?.cut && s.depth >= 0.015 ? '#define CUT' : ''}\n${full ? '#define FULL' : ''}\n${s.scan ? '#define SCAN' : ''}\n${s.seam ? '#define SEAM' : ''}\n`;
  mat.userData.relief = !!tier;
  return patch(mat, `${key}${tier ? settings.pom : 0}${tier?.cut && s.depth >= 0.015 ? 'c' : ''}${full ? 'f' : ''}`, {
    uniforms: { tH: { value: hmap || null }, uKept: { value: s.kept ? 1 : 0 }, uS: V4(s.depth || 0, s.wear, s.age, s.flaw), uS2: V4(s.bevel, s.seam || 1, s.grain || 1, s.bump || 0) },
    vhead: '\nattribute vec4 aEdge; attribute vec4 aSurf; varying vec4 vEdge; varying vec4 vSurf; varying vec3 vO; varying vec3 vON;',
    vbegin: 'vEdge = aEdge; vSurf = aSurf; vO = position; vON = normal;',
    fhead: `\n${defs}
      varying vec4 vEdge; varying vec4 vSurf; varying vec3 vO; varying vec3 vON;
      uniform sampler2D tH, uWear, uGrain; uniform vec4 uS, uS2; uniform vec3 uDust; uniform float uKept;
      ${tier ? MARCH(tier.steps, tier.shade, 'return textureGrad(tH, p, dx, dy).r;') : ''}`,
    map: `
      vec3 sP = -vViewPosition; float sDist = max(length(sP), 1e-4); vec3 sV = -sP / sDist; vec3 sN = normalize(vNormal);
      vec3 dpx = dFdx(sP), dpy = dFdy(sP); vec4 dex = dFdx(vEdge), dey = dFdy(vEdge);
      vec3 gN = cross(dpx, dpy); gN = dot(gN, gN) > 1e-30 ? normalize(gN) : sN; vec3 r1 = cross(dpy, gN), r2 = cross(gN, dpx);
      float gI = dot(dpx, r1); gI = abs(gI) > 1e-20 ? 1. / gI : 0.; r1 *= gI; r2 *= gI;
      float sEdge = min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w));
      vec3 an = abs(vON); vec2 oUv = an.x > an.y && an.x > an.z ? vO.zy : an.y > an.z ? vO.xz : vO.xy;
      float pomLit = 1., pomZ = 0.;
      #ifdef SCAN
      vec2 sUv = vMapUv, dux = dFdx(vMapUv), duy = dFdy(vMapUv);
      #ifdef POM
      {
        vec3 gu = r1 * dux.x + r2 * duy.x, gv = r1 * dux.y + r2 * duy.y;
        float perM = sqrt(length(gu) * length(gv));            // texture repeats per metre
        float cs = dot(sN, sV);
        float reach = uPom.y * clamp(.4 / max(perM, 1e-3), .6, 2.5);
        float D = min(uS.x / max(perM, 1e-4), vSurf.z) * (1. - smoothstep(reach * .6, reach, sDist));
        // how far the relief shifts across the screen, in pixels
        float shift = D * sqrt(max(1. - cs * cs, 0.)) / max(cs, .2) / max(min(length(dpx), length(dpy)), 1e-6);
        if (D > 1e-4 && cs > .02 && uPom.x > 0. && shift > .75) {
          vec3 o = -(sV - sN * cs) / max(cs, vSurf.x + vSurf.y > .01 ? .12 : .2) * D;        // travel over the full depth
          vec2 go = vec2(dot(gu, o), dot(gv, o));
          float ol = length(o), gl = length(go);
          float bend = 0.;
          if (gl > 1e-6) { vec2 q = go * go / (gl * gl); bend = .5 * (vSurf.x * q.x + vSurf.y * q.y) * ol * ol / D; }
          float leave = 9.;
          #ifdef CUT
          if (uPom.w > 0. && sEdge < ol) for (int i = 0; i < 4; i++) {
            float rate = dot(r1 * dex[i] + r2 * dey[i], o);
            if (rate < -1e-5) leave = min(leave, vEdge[i] / -rate);
          }
          #else
          bend = min(bend, .5);
          #endif
          float steps = clamp(floor(shift * .7), 4., max(3., floor(mix(uPom.x, uPom.x * .4, cs))));
          vec4 hit = pomMarch(sUv, go, bend, steps, dux, duy);
          #ifdef CUT
          if (uPom.w > 0. && (hit.w < .5 || hit.z > leave)) discard;
          #endif
          sUv = hit.xy; pomZ = hit.z;
          float ls = dot(sN, uSunV);
          if (ls > .05 && uPom.z > 0. && shift > 2.) {
            vec3 lo = (uSunV - sN * ls) / max(ls, .15) * D;
            pomLit = mix(.45, 1., pomShade(sUv, pomZ, vec2(dot(gu, lo), dot(gv, lo)), uPom.z, dux, duy));
          }
        }
      }
      #endif
      vec4 scanC = textureGrad(map, sUv, dux, duy);
      // kept places show less of the scan's own stains
      if (uEnv.w * uKept > 0.) { vec3 avg = textureLod(map, sUv, 12.).rgb; scanC.rgb = mix(avg, scanC.rgb, .55) * clamp(vec3(.42) / max(avg, vec3(.05)), 1., 2.4); }
      diffuseColor *= scanC;
      #endif
      vec2 wUv = oUv * .45 + vW.xz * .013;
      vec3 wearT = texture2D(uWear, wUv).rgb;
      float smudge = texture2D(uWear, oUv.yx * .17 + .31).r;
      vec3 grainT = texture2D(uGrain, oUv * uS2.z).rgb;
    `,
    ntap: 'nT = textureGrad(normalMap, sUv, dux, duy).xyz;',
    color: `${s.scan ? WEATHER : 'diffuseColor.rgb *= .96 + .08 * grainT.b;'}
      vec3 wN = inverseTransformDirection(sN, viewMatrix);
      float age = uS.z * uEnv.z, up = smoothstep(.6, .95, wN.y), side = 1. - smoothstep(.3, .7, abs(wN.y));
      // weathering: rain streaks down walls, grime rising from the ground, dust settling on top
      float streak = 0.;
      #ifdef FULL
      streak = texture2D(uWear, vec2((vW.x + vW.z) * .23, vW.y * .11)).b * side * age * uEnv.y;
      #endif
      float low = (1. - smoothstep(0., 1.1 + wearT.r, vW.y - uEnv.x)) * side * age;
      float grime = saturate((wearT.r - .4) * 1.2) * uS.w;
      float dust = up * age * smoothstep(.3, .9, smudge * .7 + wearT.r * .3 + .1 * uEnv.y) * .4;
      diffuseColor.rgb *= 1. - .22 * streak - .3 * low - .1 * grime;
      diffuseColor.rgb = mix(diffuseColor.rgb, uDust, dust * .35);
      // edge wear, broken up by noise
      float worn = 0.;
      if (sEdge < .5) {
        float ww = clamp(vSurf.w * .06, .012, .09);
        worn = smoothstep(ww, 0., sEdge + (grainT.b - .5) * ww * 1.6 + (wearT.r - .5) * ww) * uS.y;
        if (vSurf.w <= 0.) worn = uS.y * .6 * smoothstep(.3, .6, wearT.r);
      }
      float scr = wearT.g * uS.w * (1. - smoothstep(6., 18., sDist));
      ${s.metal ? 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .06, worn * .7) + scr * .05;'
        : s.chip ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32, .31, .3), worn * .8) + scr * .04;'
        : 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .025, worn * .6);'}
      // panel seams
      float seam = 0.; vec2 seamN = vec2(0.);
      #ifdef SEAM
      float px = max(length(fwidth(oUv)) * .7, 1e-4);
      if (vSurf.w > uS2.y * .8) {
        vec2 cell = vec2(uS2.y * 1.6, uS2.y); vec2 q = oUv / cell; q.x += floor(q.y) * .5;
        vec2 f = (fract(q) - .5) * cell, e = cell * .5 - abs(f);
        float d = min(e.x, e.y), w = max(.004 * uS2.y, px);
        float fade = (1. - smoothstep(.02, .08, px / uS2.y)) * smoothstep(.02, .1, sEdge);
        seam = (1. - smoothstep(w * .5, w * 1.5, d)) * fade;
        float lip = (1. - smoothstep(w, w * 3., d)) * fade;
        seamN = (e.x < e.y ? vec2(sign(f.x), 0.) : vec2(0., sign(f.y))) * lip;
        float id = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= (1. - .4 * seam) * mix(1., .97 + .06 * id, fade);
      }
      #endif
    `,
    rough: `roughnessFactor += ((smudge - .45) * .16 + (wearT.r - .45) * .08 + (grainT.b - .5) * .06) * uS.w + scr * .15 + dust * .25 + low * .1 - streak * .08;
      roughnessFactor = mix(roughnessFactor, ${s.metal || s.chip ? '.3' : 'min(1., roughnessFactor + .1)'}, worn);
      roughnessFactor = mix(roughnessFactor, .8, seam);`,
    metal: s.chip ? 'metalnessFactor = mix(metalnessFactor, .9, worn * .8);' : s.metal ? 'metalnessFactor *= 1. - dust * .6 - grime * .25;' : '',
    normal: `
      #ifdef USE_NORMALMAP
      vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
      normal = normalize(tbn * mapN);
      #endif
      {
        // micro relief and rounded edges, as slopes in view space
        vec3 ox = r1 * dFdx(oUv.x) + r2 * dFdy(oUv.x), oy = r1 * dFdx(oUv.y) + r2 * dFdy(oUv.y);
        ox /= max(length(ox), 1e-6); oy /= max(length(oy), 1e-6);
        vec2 g2 = (grainT.xy * 2. - 1.) * uS2.w / (1. + sDist * .15) + seamN * .5;
        normal = normalize(normal + ox * g2.x + oy * g2.y);
        float bw = min(uS2.x * clamp(vSurf.w * 2., .4, 3.), vSurf.w * .2);
        if (sEdge < bw) {
          vec3 tilt = vec3(0.);
          for (int i = 0; i < 4; i++) {
            float k = 1. - saturate(vEdge[i] / bw);
            if (k > 0.) { vec3 g = r1 * dex[i] + r2 * dey[i]; tilt -= g / max(length(g), 1e-6) * k * k; }
          }
          normal = normalize(normal + tilt * .9);
        }
      }`,
    sun: tier?.shade ? 'pomLit' : '',
    light: tier ? 'reflectedLight.indirectDiffuse *= 1. - pomZ * .25; reflectedLight.indirectSpecular *= 1. - pomZ * .4;' : '',
    sss: s.sss,
  });
}

async function make(name) {
  const base = { vertexColors: true };
  if (settings.maps) await loadLayers();
  if (isTex(name)) {
    const [r, m, n] = SURF[name] || [1, 0, 1];
    const [map, nmap, hmap] = await Promise.all([tex(`gfx/tex/${name}.webp`), settings.maps ? tex(`gfx/tex/${name}_n.webp`, { srgb: false }) : null, hasRelief(name) ? tex(`gfx/tex/${name}_h.webp`, { srgb: false }) : null]);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const a = ALBEDO[name], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1, k = Math.min(2.2, Math.max(0.8, Math.sqrt(0.22 / l)));
    const o = { ...base, map, normalMap: nmap, roughness: r * (nmap ? 1 : 0.8), metalness: m, normalScale: new THREE.Vector2(n, n) };
    const soft = name === 'cloth';
    const mat = soft ? layered(o, { sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.5, 0.5, 0.5) }) : new THREE.MeshStandardMaterial(o);
    mat.color.setScalar(k);
    if (!settings.maps) return patch(mat, 'surf0', { color: WEATHER });
    const smooth = !(name in RELIEF);
    return surface(mat, soft ? 'cloth' : m ? 'scanm' : name === 'marble' || name === 'snow' ? 'scans' : 'scan', {
      scan: true, kept: ['plaster', 'tiles', 'marble'].includes(name), depth: RELIEF[name] || 0, metal: m > 0, wear: soft ? 0 : m ? 0.8 : 0.6, age: soft ? 0.2 : smooth ? 0.4 : 0.8,
      flaw: smooth ? 0.8 : 0.45, bevel: soft ? 0 : 0.02, grain: 0.8, bump: smooth && !soft ? 0.025 : 0.1,
      sss: soft ? scatter('1.,.9,.8', 0.4, 0.3) : name === 'marble' || name === 'snow' ? scatter('1.,.8,.7', 0.25, 0.1) : undefined,
    }, hmap);
  }
  const hard = (mat, key, s) => (settings.maps ? surface(mat, key, { wear: 0.8, age: 0.6, flaw: 0.8, bevel: 0.015, grain: 1.2, bump: 0.08, ...s }) : patch(mat, key + '0'));
  switch (name) {
    case 'glow': {
      // lamps and lit panels: light leaves through the emissive channel
      return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.4, metalness: 0 }), 'glow', {
        bare: true, uniforms: { uGlow: U.uGlow }, fhead: '\nuniform float uGlow;',
        color: 'vec3 lamp = diffuseColor.rgb; diffuseColor.rgb = vec3(0.);',
        emit: 'totalEmissiveRadiance = lamp * 4. * uGlow;',
      });
    }
    case 'glass': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.6 });
    case 'gloss': return hard(layered({ ...base, roughness: settings.detail ? 0.34 : 0.28, metalness: 0.1 }, { clearcoat: 0.6, clearcoatRoughness: 0.14 }), 'gloss', { chip: true, wear: 0.5, age: 0.4, flaw: 0.6, seam: 2, bump: 0.02 });
    case 'steel': return hard(new THREE.MeshStandardMaterial({ ...base, roughness: 0.34, metalness: 1 }), 'steel', { metal: true, flaw: 0.8, seam: 1.5, bump: 0.03, grain: 2 });
    case 'chrome': return hard(new THREE.MeshStandardMaterial({ ...base, roughness: 0.16, metalness: 1, envMapIntensity: 1.5 }), 'chrome', { metal: true, wear: 0.3, age: 0.1, flaw: 0.5, bump: 0.015 });
    case 'crystal': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.15, metalness: 0.3 }), 'crystal', {
      out: `{ float fr = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 2.);
        float veins = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.3)*.02 + vec2(0., uTime*.01)).r;
        outgoingLight = outgoingLight*.6 + diffuseColor.rgb * (.08 + .9*fr + veins*veins*.9); }` });
    case 'leaf': {
      const [map, nmap] = await Promise.all([tex('gfx/tex/foliage.webp', { repeat: false }), settings.maps ? tex('gfx/tex/foliage_n.webp', { srgb: false, repeat: false }) : null]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7 });
      mat.shadowSide = THREE.DoubleSide;
      return patch(mat, 'leaf' + (nmap ? 'n' : ''), {
        uniforms: { uLeafTint: U.uLeafTint },
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.08, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.12*k + sin(uTime*4.1+ph*3.+position.z)*.025*k;
          transformed.z += cos(uTime*1.1+ph)*.08*k; }`,
        fhead: '\nuniform vec3 uLeafTint;',
        color: 'diffuseColor.rgb *= uLeafTint;',
        normal: `normal = normalize(vNormal);
          #ifdef USE_NORMALMAP
          normal = normalize(tbn * vec3((nT.xy * 2. - 1.) * .7, 1.));
          #endif`,
        light: 'reflectedLight.directSpecular *= .2; reflectedLight.indirectSpecular *= .25;',
        sss: scatter('.75,1.,.35', 0.5, 1.4),
      });
    }
    case 'cloth2': case 'sail': {
      const [map, nmap] = await Promise.all([tex('gfx/tex/cloth.webp'), settings.maps ? tex('gfx/tex/cloth_n.webp', { srgb: false }) : null]);
      return patch(layered({ ...base, map, normalMap: nmap, side: THREE.DoubleSide, roughness: nmap ? 1 : 0.9 }, { sheen: 0.5, sheenRoughness: 0.7, sheenColor: new THREE.Color(0.45, 0.45, 0.45) }), 'sail', {
        vbegin: 'transformed += normal * sin(uTime*2.3 + position.x*.8 + position.y*.6 + position.z*.5) * .04 * uWind;',
        light: 'reflectedLight.directSpecular *= .4;',
        sss: scatter('1.,.85,.7', 0.5, 0.8) });
    }
    default: return hard(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7, metalness: 0 }), 'plain', { wear: 0.6, age: 0.7, flaw: 0.7, bump: 0.15 });
  }
}
