// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
// Scanned materials are ray marched through their height maps (parallax occlusion mapping) with
// self-shadowing and clipped silhouettes, then weathered, smudged and worn along their edges.
import * as THREE from './three.js';
import { tex, touch } from './assets.js';
import { ALBEDO } from './baked.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uSlice: { value: new THREE.Vector4() }, uDet: { value: null }, uBake: { value: 1 }, uLoose: { value: new THREE.Color(0, 0, 0) }, uPit: { value: new THREE.Vector4(0, 0, 0, 0) }, uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlick: { value: 1 }, uAmb: { value: new THREE.Color(0.3, 0.3, 0.35) },
  uPulse: { value: 0 }, uBounce: { value: new THREE.Color(0, 0, 0) }, uRimC: { value: new THREE.Color(0, 0, 0) }, uAge: { value: 1 },
};
export const settings = { detail: true, pom: 16 };
// Relief depth in metres for parallax occlusion mapping, and how readily edges wear.
const RELIEF = { flag: [0.05, 1], pale: [0.035, 1], tiles: [0.012, 0.6], marble: [0.004, 0.4], quartz: [0.05, 0.5], rock: [0.12, 1], cliff: [0.25, 1], basalt: [0.08, 0], moss: [0.08, 0.6],
  bark: [0.05, 0], palm: [0.04, 0], planks: [0.025, 1], boards: [0.012, 0.8], timber: [0.025, 1], wood: [0.006, 1], roof: [0.06, 0.8], debris: [0.07, 1], concrete: [0.015, 1], plaster: [0.008, 0.8],
  floor: [0.006, 0.6], metal: [0.015, 1.4], plate: [0.02, 1.4], rust: [0.02, 1], cloth: [0.004, 0], gravel: [0.06, 0], cracked: [0.04, 0], regolith: [0.08, 0], dust: [0.04, 0], sand: [0.04, 0], soil: [0.05, 0], forest: [0.05, 0], grass: [0.04, 0], dry: [0.04, 0], ash: [0.04, 0] };
export const reliefOf = n => RELIEF[n] || (n.startsWith('scan') ? [0.03, 0] : [0.02, 0.5]);
export const detail = () => tex('tex/detail.webp', { srgb: false }).then(t => (U.uDet.value = t));

// roughness scale, metalness, normal strength
const SURF = {
  wood: [0.7, 0, 0.8], boards: [0.8, 0, 1], metal: [0.8, 0.7, 1], plate: [0.8, 0.6, 1], rust: [0.9, 0.4, 1],
  floor: [0.7, 0, 0.8], flag: [0.8, 0, 1], tiles: [0.6, 0, 0.8], marble: [0.35, 0, 0.5], quartz: [0.5, 0, 1],
};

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

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; varying vec3 vWN; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; varying vec3 vWN; uniform float uBake; uniform vec3 uLoose; uniform float uFlick; uniform vec3 uAmb; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC; uniform vec3 uBounce; uniform vec3 uRimC; uniform float uAge;';

// Parallax occlusion mapping. `Ju` and `Jv` turn a step in view space into a step in texture space,
// so the relief keeps its true depth in metres whatever the texture scale.
export const pomGlsl = steps => `
#define POM_STEPS ${steps}
float pomH(sampler2D t, vec2 uv, vec2 gx, vec2 gy){ return textureGrad(t, uv, gx, gy).r; }
// Marches the view ray down through the relief. Returns the texture offset; hit.x is depth 0..1, hit.y is 0 when the ray escapes.
vec2 pomMarch(sampler2D t, vec2 uv, vec2 gx, vec2 gy, vec3 R, vec3 N, vec3 Ju, vec3 Jv, float depth, float curv, out vec2 hit){
  float c = max(dot(-R, N), .08);
  vec3 Rt = R + N * dot(-R, N); float tl = length(Rt);
  vec2 dir = vec2(dot(Ju, Rt), dot(Jv, Rt)) / c; // texture travel per metre of descent
  float run = tl / c;                           // metres across per metre of descent
  float n = mix(float(POM_STEPS), float(POM_STEPS) * .35, c);
  float st = 1. / n, j = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
  // on a curved body the surface falls away beneath the ray
  float bend = min(.5 * curv * run * run * depth, 1.6);
  float prev = 0., prevGap = 1. - pomH(t, uv, gx, gy), d = st * (.5 + j * .5);
  hit = vec2(0., 1.);
  if (prevGap <= .001) return vec2(0.);
  for (int i = 0; i <= POM_STEPS; i++) {
    float z = d - bend * d * d;
    if (z < 0.) { hit = vec2(0.); return vec2(0.); }
    float gap = (1. - pomH(t, uv + dir * d * depth, gx, gy)) - z;
    if (gap <= 0. || i == POM_STEPS) {
      float a = prev, b = d, ga = prevGap, gb = gap;
      for (int k = 0; k < 4; k++) { // secant refinement
        float m = mix(a, b, clamp(ga / max(ga - gb, 1e-4), .1, .9));
        float g = (1. - pomH(t, uv + dir * m * depth, gx, gy)) - (m - bend * m * m);
        if (g > 0.) { a = m; ga = g; } else { b = m; gb = g; }
      }
      float f = mix(a, b, clamp(ga / max(ga - gb, 1e-4), 0., 1.));
      hit = vec2(clamp(f - bend * f * f, 0., 1.), 1.);
      return dir * f * depth;
    }
    prev = d; prevGap = gap; d += st;
  }
  return vec2(0.);
}
// Soft shadow cast by the relief on itself.
float pomShadow(sampler2D t, vec2 uv, vec2 gx, vec2 gy, vec3 L, vec3 N, vec3 Ju, vec3 Jv, float depth, float z){
  float c = dot(L, N); if (c <= .02 || z < .05) return 1.;
  vec3 Lt = L - N * c; vec2 dir = vec2(dot(Ju, Lt), dot(Jv, Lt)) / max(c, .15) * depth;
  float occ = 0.;
  for (int i = 1; i <= 6; i++) { float s = z * float(i) / 6.; float h = (1. - pomH(t, uv + dir * s, gx, gy)); occ = max(occ, ((z - s) - h) * (1. - float(i) / 8.)); }
  return 1. - clamp(occ * 5., 0., .85);
}
`;
// Smudges, fine scratches and grime that keep any surface from looking freshly made.
const GRIME = `
float gHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 gPlane(vec3 p, vec3 n){ vec3 a = abs(n); return a.y > .6 ? p.xz : a.x > a.z ? p.zy : p.xy; }
`;

// Rocks and foliage between the lens and the player dissolve away.
const SEE = `if (uSee.w > 0.) {
  vec3 ax = uSee.xyz - cameraPosition; float al = length(ax); ax /= al;
  vec3 rel = vW - cameraPosition; float along = dot(rel, ax);
  if (along < al - .7) {
    float rad = length(rel - ax * along) / max(along, .4) * al;
    float k = max((1. - smoothstep(.7, 1.5, rad)) * (1. - smoothstep(al - 1.6, al - .7, along)), 1. - smoothstep(.5, 1.1, along)) * uSee.w;
    if (k > fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))) discard;
  }
}
`;

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  noiseTexture();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    const wear = o.wear !== undefined;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.baked ? 'attribute vec3 bake; varying vec3 vBake;' : '') + (wear ? 'attribute vec4 rect; varying vec4 vRect; varying vec2 vRuv;' : '') + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;' + (o.baked ? 'vBake = bake;' : '') + (wear ? 'vRect = rect; vRuv = uv;' : '') + '\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vW = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);`);
    const pom = o.pom && settings.pom > 0;
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.baked ? 'varying vec3 vBake;' : '') + (o.see ? 'uniform vec4 uSee;' : '') + GRIME +
      (wear ? 'varying vec4 vRect; varying vec2 vRuv; uniform vec4 uSurf;' : '') + (pom ? 'uniform sampler2D tH;' + pomGlsl(settings.pom) : '') + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.see ? SEE : '') + `vec2 pUv = vec2(0.), pGx = vec2(0.), pGy = vec2(0.); float pZ = 0., pSh = 1., pEdge = 0., pGrime = 0., pSmudge = .5;
      vec2 gP = gPlane(vW, normalize(vWN));
      ` + (wear ? `{
        vec3 gN = normalize(vNormal), gE = -vViewPosition; float gD = length(gE); vec3 gR = gE / gD;
        vec3 q0 = dFdx(gE), q1 = dFdy(gE); vec2 s0 = dFdx(vRuv), s1 = dFdy(vRuv);
        vec3 a0 = cross(q1, gN), a1 = cross(gN, q0); float det = dot(q0, a0); det = abs(det) < 1e-12 ? 1e-12 : det;
        vec3 Ju = (a0 * s0.x + a1 * s1.x) / det, Jv = (a0 * s0.y + a1 * s1.y) / det;
        float uvm = max(length(Ju), 1e-4); // texture units per metre
        bool boxed = vRect.z > vRect.x;
        vec2 off = vec2(0.);
        ${pom ? `float fade = 1. - smoothstep(uSurf.w * .5, uSurf.w, gD);
        if (fade > .01) {
          float depth = uSurf.x * fade;
          if (boxed) depth = min(depth, min(vRect.z - vRect.x, vRect.w - vRect.y) / uvm * .12);
          // curvature of the surface along the ray, for clipping curved silhouettes
          vec3 dn0 = dFdx(gN), dn1 = dFdy(gN);
          float curv = boxed ? 0. : clamp(max(dot(dn0, q0) / max(dot(q0, q0), 1e-10), dot(dn1, q1) / max(dot(q1, q1), 1e-10)), 0., 8.);
          vec2 hit; off = pomMarch(tH, vRuv, s0, s1, gR, gN, Ju, Jv, depth, curv, hit);
          if (hit.y < .5 && curv > .05) discard;
          pZ = hit.x * fade;
          if (boxed && uSurf.z > 0. && abs(vWN.y) < .7 && max(vRect.z - vRect.x, vRect.w - vRect.y) / uvm < 6.) { vec2 e = vRuv + off * .6; if (any(lessThan(e, vRect.xy)) || any(greaterThan(e, vRect.zw))) discard; }
          #if POM_STEPS >= 16
          pSh = mix(1., pomShadow(tH, vRuv + off, s0, s1, uSunV, gN, Ju, Jv, depth, hit.x), fade);
          #endif
        }` : ''}
        pUv = vRuv + off; pGx = s0; pGy = s1;
        if (boxed) { // distance in from the rim of the face
          vec2 e2 = min(vRuv - vRect.xy, vRect.zw - vRuv) / uvm; float ed = min(e2.x, e2.y);
          float chip = texture2D(uNoise, gP * 1.7).b * .6 + texture2D(uNoise, gP * 6.1).g * .4;
          float size = min(vRect.z - vRect.x, vRect.w - vRect.y) / uvm;
          pEdge = (1. - smoothstep(0., min(.07, size * .2), ed + (chip - .5) * .08)) * uSurf.y * step(size, 14.);
        }
        ${pom ? 'diffuseColor *= textureGrad(map, pUv, s0, s1);' : ''}
      }
      ` + (pom ? '' : (o.map || '#include <map_fragment>')) : (o.map || '#include <map_fragment>')))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || '') + (wear ? `{
        // weathering: streaks down walls, dust on ledges, grime in hollows
        vec3 wN = normalize(vWN);
        float streak = texture2D(uNoise, vec2(gP.x * .9, gP.y * .08)).g;
        pSmudge = texture2D(uNoise, gP * .45 + 3.1).r * .65 + texture2D(uNoise, gP * 2.3).b * .35;
        float wall = 1. - abs(wN.y);
        pGrime = clamp((smoothstep(.55, .85, streak) * wall * .6 + (1. - vAO) * .8 + pZ * .35) * uAge, 0., 1.);
        diffuseColor.rgb *= 1. - pGrime * .3;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .7 + vec3(.06, .055, .05), smoothstep(.6, 1., wN.y) * smoothstep(.45, .8, pSmudge) * .35 * uAge);
        // worn edges show the paler, fresher stuff beneath
        float w = clamp(pEdge * uAge, 0., 1.);
        diffuseColor.rgb = mix(diffuseColor.rgb, metalness > .3 ? vec3(.62, .6, .58) : diffuseColor.rgb * 1.35 + .03, w * .7);
      }` : ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = ${pom ? 'textureGrad(normalMap, pUv, pGx, pGy)' : 'texture2D(normalMap, vNormalMapUv)'}.xyz;
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        ${wear ? `// fingerprints, scuffs and hairline scratches break up every highlight
        { vec2 sq = mat2(.8, .6, -.6, .8) * gP; float scr = smoothstep(.93, 1., texture2D(uNoise, vec2(sq.x * .3, sq.y * 9.)).b) * smoothstep(.4, .7, pSmudge);
          roughnessFactor += (pSmudge - .5) * .22 + scr * .15 + pGrime * .12 - pEdge * .15; }` : ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, normalize(vWN).y)), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + (wear ? '\nif (metalness > .3) metalnessFactor = mix(metalnessFactor * (1. - pGrime * .5), 1., clamp(pEdge, 0., 1.));' : ''))
      .replace('#include <normal_fragment_maps>', (o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`) + (wear && !o.normal && settings.detail ? `
{ vec2 mb = texture2D(uNoise, gP * 3.7).rg - .5; normal = normalize(normal + vec3(mb * .06, 0.)); }` : ''))
      .replace('#include <aomap_fragment>', (o.baked ? `reflectedLight.indirectDiffuse = diffuseColor.rgb * vBake * uBake * mix(1., uFlick, smoothstep(.0, .5, vBake.r - vBake.b));
        reflectedLight.indirectSpecular *= clamp(dot(vBake, vec3(.33)) * 1.5, 0., 1.5);` : `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);`) + `
        reflectedLight.directDiffuse *= pSh; reflectedLight.directSpecular *= pSh;
        reflectedLight.indirectDiffuse *= 1. - pZ * .4;
        ${o.noFill ? '' : `{ // light bounced up off the ground, and a rim that lifts forms off the background
          vec3 bN = inverseTransformDirection(normal, viewMatrix);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * saturate(.6 - bN.y * .6) * vAO;
          float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.);
          reflectedLight.indirectSpecular += uRimC * rim * saturate(dot(normal, uSunV) * .5 + .6) * vAO * (1. - roughnessFactor * .6); }`}
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key + (o.pom ? settings.pom : '') + (settings.detail ? 'd' : '');
  mat.userData.maps = [mat.map, mat.normalMap, ...Object.values(o.uniforms || {}).map(u => u.value)].filter(t => t?.isTexture);
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;
const UNWORN = new Set(['glow', 'pulse', 'lava', 'crystal', 'gem', 'holo', 'glass', 'clear', 'chrome', 'leaf', 'frond', 'banner', 'sail', 'pool', 'flesh', 'crag', 'asteroid']);
// Whether a surface shows worn edges and so wants the extent of each flat face.
export const wears = n => !UNWORN.has(n) && (!isTex(n) || reliefOf(n)[1] > 0);
export const useMaterial = m => { for (const t of m.userData.maps || []) touch(t); return m; };

export function material(name, baked = false) {
  const k = name + (baked ? '*' : '') + settings.pom + (settings.detail ? 'd' : '');
  if (!cache.has(k)) cache.set(k, make(name, baked).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}

// Subsurface scattering: light wraps past the terminator and glows through thin parts seen against the sun.
const SSS = (tint, k) => `{ vec3 sv = normalize(vViewPosition); float nl = dot(normal, uSunV);
  float wrapL = saturate((nl + .5) / 1.5) - saturate(nl);
  float thru = pow(saturate(dot(sv, -normalize(uSunV + normal * .4))), 3.);
  reflectedLight.directDiffuse += diffuseColor.rgb * ${tint} * uSunC * (wrapL * .35 + thru * .3 + saturate(-nl) * .06) * ${k} * vAO; }
`;

const WEATHER = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= .8 + .4*w1;
  diffuseColor.rgb *= .9 + .2*w2;
  diffuseColor.rgb *= 1. - uWet*.35;
}`;

async function make(name, baked) {
  const base = { vertexColors: true }, K = baked ? 'B' : '';
  const P = (m, key, o = {}) => patch(m, key + K, { ...o, baked });
  if (name === 'crag' || name === 'asteroid') {
    // Triplanar rock for cliffs, islands and drifting stone.
    const src = name === 'crag' ? 'cragface' : 'rock';
    const [map, nmap, hmap] = await Promise.all([tex(`tex/${src}.webp`), tex(`tex/${src}_n.webp`, { srgb: false }), tex(`tex/${src}_h.webp`, { srgb: false })]);
    const steps = settings.pom;
    const a = ALBEDO[src], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1;
    return P(new THREE.MeshStandardMaterial({ ...base, map, roughness: 0.92 }), name + steps, {
      uniforms: { tCrag: { value: nmap }, tCH: { value: hmap }, uCrag: { value: new THREE.Vector2(name === 'crag' ? 0.04 : 0.12, 0.16 / l) } },
      vhead: 'varying vec3 vO; varying vec3 vON; varying vec3 vOC;',
      vbegin: `{ vO = position; vON = normal; mat4 mm = modelMatrix;
        #ifdef USE_INSTANCING
        mm = modelMatrix * instanceMatrix;
        #endif
        vOC = (inverse(mm) * vec4(cameraPosition, 1.)).xyz; }`,
      fhead: 'uniform sampler2D tCrag; uniform sampler2D tCH; uniform vec2 uCrag; varying vec3 vO; varying vec3 vON; varying vec3 vOC;' + (steps ? pomGlsl(steps) : ''),
      map: `vec3 iw = normalize(vON); vec3 tw = pow(abs(iw), vec3(3.)); tw /= tw.x + tw.y + tw.z; float sc = uCrag.x; vec3 cO = vO;
        ${steps ? `{ // relief marched in the dominant projection, clipping the outline of rounded stone
          vec3 R = normalize(vO - vOC); float dist = length(vViewPosition); float fade = 1. - smoothstep(60., 160., dist);
          vec3 a = abs(iw); vec3 Ju, Jv;
          if (a.x > a.y && a.x > a.z) { Ju = vec3(0., 0., sc); Jv = vec3(0., sc, 0.); } else if (a.y > a.z) { Ju = vec3(sc, 0., 0.); Jv = vec3(0., 0., sc); } else { Ju = vec3(sc, 0., 0.); Jv = vec3(0., sc, 0.); }
          vec2 uv0 = vec2(dot(Ju, vO), dot(Jv, vO)), gx = dFdx(uv0), gy = dFdy(uv0);
          vec3 q0 = dFdx(vO); float curv = clamp(dot(dFdx(iw), q0) / max(dot(q0, q0), 1e-8), 0., 2.);
          if (fade > .01) { float depth = .025 / sc * fade; vec2 hit; vec2 off = pomMarch(tCH, uv0, gx, gy, R, iw, Ju, Jv, depth, curv, hit);
            if (hit.y < .5 && curv > .01) discard;
            pZ = hit.x * fade; cO += (Ju * off.x + Jv * off.y) / (sc * sc); }
        }` : ''}
        vec3 rc = texture2D(map, cO.zy * sc).rgb * tw.x + texture2D(map, cO.xz * sc).rgb * tw.y + texture2D(map, cO.xy * sc).rgb * tw.z;
        vec3 rc2 = texture2D(map, vO.zy * sc * 5.3).rgb * tw.x + texture2D(map, vO.xz * sc * 5.3).rgb * tw.y + texture2D(map, vO.xy * sc * 5.3).rgb * tw.z;
        vec2 rx_ = texture2D(tCrag, cO.zy * sc * 2.).xy * 2. - 1., ry_ = texture2D(tCrag, cO.xz * sc * 2.).xy * 2. - 1., rz_ = texture2D(tCrag, cO.xy * sc * 2.).xy * 2. - 1.;
        vec3 rcc = (rc * .6 + rc2 * .4) * uCrag.y; diffuseColor.rgb = ${name === 'asteroid' ? 'mix(vec3(dot(rcc, vec3(.33))), rcc, .25)' : 'rcc'};`,
      normal: `{ vec3 pw = vec3(0., rx_.y, rx_.x) * tw.x + vec3(ry_.x, 0., ry_.y) * tw.y + vec3(rz_.x, rz_.y, 0.) * tw.z;
        normal = normalize(normal + (viewMatrix * vec4(pw, 0.)).xyz * .9); }`,
    });
  }
  if (isTex(name)) {
    const [r, m, n] = SURF[name] || [1, 0, 1];
    const [map, nmap, hmap] = await Promise.all([tex(`tex/${name}.webp`), settings.detail || settings.pom ? tex(`tex/${name}_n.webp`, { srgb: false }) : null, settings.pom ? tex(`tex/${name}_h.webp`, { srgb: false }) : null]);
    const [depth, worn] = reliefOf(name);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const a = ALBEDO[name], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1;
    const k = name === 'basalt' ? 12 : name === 'scanA' ? 3.5 : name.startsWith('scan') ? 1.5 : Math.min(2.4, Math.max(0.8, Math.sqrt(0.22 / l)));
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: r * (nmap ? 1 : 0.8), metalness: m, normalScale: new THREE.Vector2(n, n) });
    mat.color.setScalar(k);
    const see = !baked && /^(scan|bark|palm|basalt)/.test(name);
    const scan = name.startsWith('scan');
    return P(mat, see ? 'wild' : 'surf', { see, color: WEATHER, wear: worn, pom: !!hmap,
      uniforms: { tH: { value: hmap }, uSurf: { value: new THREE.Vector4(depth, worn, depth >= 0.02 && !scan ? 1 : 0, settings.pom >= 16 ? 40 : 18) } },
      light: baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;' });
  }
  switch (name) {
    case 'glow': case 'pulse': {
      const mat = new THREE.MeshBasicMaterial({ ...base, name });
      mat.onBeforeCompile = sh => {
        sh.uniforms.uGlow = U.uGlow; sh.uniforms.uTime = U.uTime;
        if (name === 'pulse') sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 g4 = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\ng4 = instanceMatrix * g4;\n#endif\nvG = (modelMatrix * g4).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; uniform float uTime;' + (name === 'pulse' ? 'varying vec3 vG;' : ''))
          .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 4. * uGlow;' + (name === 'pulse' ? 'diffuseColor.rgb *= .35 + 1.6 * pow(.5 + .5 * sin(dot(vG, vec3(.21, .33, .17)) - uTime * 2.5), 6.);' : ''));
      };
      mat.customProgramCacheKey = () => name;
      return mat;
    }
    case 'lava': {
      noiseTexture(); const det = await detail();
      const mat = new THREE.MeshBasicMaterial({ ...base });
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U, { uDet: { value: det } });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 g4 = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\ng4 = instanceMatrix * g4;\n#endif\nvW = (modelMatrix*g4).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uNoise; uniform sampler2D uDet; uniform float uTime; uniform float uGlow;')
          .replace('#include <color_fragment>', `vec2 q = vW.xz*.03 + vec2(uTime*.004, uTime*.006);
            float w = texture2D(uDet, q*.7).r;
            vec3 n = texture2D(uDet, q + w*.15).rgb; float f = texture2D(uNoise, q*4.-uTime*.01).g;
            float hot = clamp((1.-smoothstep(0.,.35,n.b))*.8 + n.g*.6 + smoothstep(.5,.8,w)*.5 + (f-.5)*.4, 0., 1.5);
            diffuseColor.rgb = (vec3(.25,.02,.0) + vec3(5.,1.3,.2)*hot*hot + vec3(3.,2.,1.)*smoothstep(.9,1.4,hot)) * vColor.rgb * uGlow;`);
      };
      mat.customProgramCacheKey = () => 'lava';
      return mat;
    }
    case 'crystal': case 'gem': {
      // Faceted crystal lit from within.
      const det = await detail();
      return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.12, metalness: 0.2, flatShading: true, envMapIntensity: 1.6 }), name, {
        uniforms: { uDet: { value: det } }, fhead: 'uniform sampler2D uDet;',
        color: `vec3 vd = normalize(cameraPosition - vW); vec3 rp = refract(-vd, normalize(vWN), .7);
          vec2 cq = vW.xy + vW.z * .7;
          vec3 inner = texture2D(uDet, (cq + rp.xy * 2.) * .21).rgb;
          ${name === 'crystal' ? `// fractures and veils deep inside large stones, and growth lines across each face
          float deep = texture2D(uNoise, (cq + rp.xy * 12.) * .013).r, deep2 = texture2D(uNoise, (cq.yx + rp.zy * 30.) * .031).g;
          float frac_ = 1. - smoothstep(0., .025, abs(deep2 - .5));
          float grow = .5 + .5 * sin(vW.y * 1.3 + deep * 14.);
          inner.g = max(inner.g, frac_ * .8); inner.r = inner.r * .5 + deep;
          diffuseColor.rgb *= (.45 + .7 * deep) * (.97 + .03 * grow);` : ''}`,
        light: `{ float fr = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 3.);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * (${name === 'gem' ? '.5 + inner.g * 2.2 + inner.r * .6' : '.06 + inner.g * .5 + inner.r * .12'}) * vAO;
          reflectedLight.indirectSpecular += (diffuseColor.rgb * .6 + uAmb) * fr * ${name === 'gem' ? '1.5' : '.6'}; }` + SSS('vec3(.8,.9,1.)', '.8'),
      });
    }
    case 'holo': {
      const mat = new THREE.MeshBasicMaterial({ ...base, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      mat.onBeforeCompile = sh => {
        sh.uniforms.uGlow = U.uGlow; sh.uniforms.uTime = U.uTime;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; varying float vF;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 g4 = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\ng4 = instanceMatrix * g4;\n#endif\nvG = (modelMatrix * g4).xyz; vF = abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz)));');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; uniform float uTime; varying vec3 vG; varying float vF;')
          .replace('#include <color_fragment>', 'float sc = .7 + .3 * sin(vG.y * 60. - uTime * 3.); diffuseColor.rgb = vColor.rgb * (.12 + 1.4 * pow(1. - vF, 2.5)) * sc * uGlow;');
      };
      mat.customProgramCacheKey = () => 'holo';
      return mat;
    }
    case 'glass': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.8, envMapIntensity: 1.4 }), 'glass', { noFill: true, rough: 'roughnessFactor += smoothstep(.5,.9,texture2D(uNoise, gP*.8).r)*.15;' });
    case 'clear': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 });
    case 'chrome': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.12, metalness: 1, envMapIntensity: 1.5 }), 'chrome', { noFill: true, rough: 'roughnessFactor += smoothstep(.45,.9,texture2D(uNoise, gP*1.3).g)*.18;' });
    case 'gloss': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 0.1 }), 'gloss', { wear: 0.6, uniforms: { uSurf: { value: new THREE.Vector4(0, 0.6, 0, 0) } },  rough: 'roughnessFactor += (texture2D(uNoise, vW.xy*.9+vW.z*.7).r-.5)*.15;' });
    case 'shell': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.45, metalness: 0 }), 'shell', { wear: 0.3, uniforms: { uSurf: { value: new THREE.Vector4(0, 0.3, 0, 0) } }, 
      // the living walls of Atlanta: faint growth rings under a satin skin
      color: `float g1 = texture2D(uNoise, vW.xz*.08 + vW.y*.05).r; float ring = sin((vW.y + g1*3.)*9.)*.5+.5;
        diffuseColor.rgb *= (.82 + .3*g1) * (.95 + .07*ring);`,
      normal: 'normal = normalize(normal + vec3(0., (ring-.5)*.08, 0.));',
      light: SSS('vec3(1.,.8,.7)', '.5') + 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * .25 * pow(1.-saturate(dot(normal, normalize(vViewPosition))), 2.);' });
    case 'steel': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.36, metalness: 1 }), 'steel', { wear: 1.2, uniforms: { uSurf: { value: new THREE.Vector4(0, 1.2, 0, 0) } },  rough: 'roughnessFactor += (texture2D(uNoise, vW.xy*1.7+vW.z).r-.5)*.3;' });
    case 'hull': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.4, metalness: 0.6, envMapIntensity: 1.3 }), 'hull', { wear: 1.2, uniforms: { uSurf: { value: new THREE.Vector4(0, 1.2, 0, 0) } }, 
      // panel seams sunk into the plating, each plate a little different
      color: `vec2 hp = gP; vec2 hg = hp * vec2(.5, .8); hg.x += floor(hg.y) * .37; vec2 hf = fract(hg) - .5;
        float hid = gHash(floor(hg)); vec2 he = (.5 - abs(hf)) / vec2(.5, .8); float hseam = min(he.x, he.y);
        float hgroove = 1. - smoothstep(.004, .02, hseam);
        vec2 rv = abs(fract(hp * 4.) - .5); float rivet = (1. - smoothstep(.04, .07, length(rv))) * step(hseam, .1) * step(.05, hseam);
        diffuseColor.rgb *= (.8 + .3 * hid) * (1. - hgroove * .6) * (1. + rivet * .3);
        diffuseColor.rgb *= .8 + .4 * texture2D(uNoise, hp * .07).r;
        pEdge = max(pEdge, (1. - smoothstep(.02, .06, hseam + (texture2D(uNoise, hp * 2.).b - .5) * .06)) * (1. - hgroove) * .6);`,
      rough: 'roughnessFactor += (texture2D(uNoise, vW.xy*.3+vW.z*.2).r-.5)*.3 + (hid - .5) * .15 + hgroove * .3;',
      normal: '{ float hb = smoothstep(0., .03, hseam) + rivet * .5; normal = normalize(normal - vec3(dFdx(hb), dFdy(hb), 0.) * 1.5); }' });
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
      mat.shadowSide = THREE.DoubleSide;
      return P(mat, 'leaf', {
        see: !baked, vhead: '', fhead: 'uniform vec3 uLeafTint;',
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.08, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.1*k + sin(uTime*4.1+ph*3.+position.z)*.02*k;
          transformed.z += cos(uTime*1.1+ph)*.07*k; }`,
        color: 'diffuseColor.rgb *= uLeafTint;',
        normal: 'normal = normalize(vNormal);',
        light: SSS('vec3(.9,1.,.5)', '1.'),
      });
    }
    case 'frond': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.5, side: THREE.DoubleSide }), 'frond', {
      // alien foliage, lit through from below
      vbegin: 'transformed.x += sin(uTime*1.1 + position.y*.8 + position.z)*.04*uWind*clamp(position.y*.3,0.,1.);',
      see: !baked,
      color: `float vein = smoothstep(.06, 0., abs(texture2D(uNoise, gP * .8).g - .5)); float mottle = texture2D(uNoise, gP * .35).r;
        float rib = smoothstep(.35, .5, abs(fract((vW.y + vW.x * .7 + vW.z * .5) * 3. + mottle * 2.) - .5));
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.33))), diffuseColor.rgb, .7) * (.45 + .6 * mottle) * (1. - vein * .3 - rib * .15);`,
      normal: 'normal = normalize(normal + vec3(clamp(vec2(dFdx(rib), dFdy(rib)), -.3, .3) * .5, 0.));',
      light: SSS('vec3(1.,.9,.8)', '1.') + 'reflectedLight.indirectDiffuse += diffuseColor.rgb * (uAmb * .5 + vec3(.25,.08,.02) * (1.-smoothstep(0.,6.,vW.y)));' });
    case 'banner': case 'sail': {
      const map = await tex('tex/cloth.webp');
      const mat = new THREE.MeshStandardMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.9 });
      mat.color.setScalar(1.6);
      return P(mat, name, {
        vbegin: name === 'banner' ? 'transformed += normal * (sin(uTime*3.1 + position.x*1.3 + position.y*1.1 + position.z*.9) * .07 + sin(uTime*5.3+position.y*3.)*.02) * uWind;' : '',
        light: SSS('vec3(1.)', '.8') + 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * .3;',
      });
    }
    case 'pool': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.1 }), 'pool', {
      // clear water over dark marble, with light netting across the floor
      color: `vec2 pw = vW.xz; float ca1 = texture2D(uNoise, pw * .35 + uTime * .03).r, ca2 = texture2D(uNoise, pw * .5 - uTime * .025).g;
        float caustic = 1. - smoothstep(0., .12, abs(ca1 - ca2));
        diffuseColor.rgb = vec3(.03, .16, .2) * (.7 + .6 * ca1) + vec3(.25, .4, .4) * caustic * .12;`,
      normal: '{ vec2 w = (texture2D(uNoise, vW.xz*.6+uTime*.04).rg-.5) + (texture2D(uNoise, vW.zx*1.3-uTime*.05).gr-.5)*.6; normal = normalize(normal+vec3(w*.25,0.)); }',
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * 1.2;' });
    case 'flesh': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.38 }), 'flesh', {
      color: 'float fl = texture2D(uNoise, vW.xy*3.+vW.z*2.).g; diffuseColor.rgb *= .75+.5*fl;',
      rough: 'roughnessFactor += (fl - .5) * .3;',
      normal: 'normal = normalize(normal + vec3(clamp(vec2(dFdx(fl), dFdy(fl)) * 6., -.3, .3), 0.));',
      light: SSS('vec3(1.,.45,.35)', '1.2') + `{ float nv = 1.-saturate(dot(normal, normalize(vViewPosition)));
        reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse + diffuseColor.rgb*uAmb) * vec3(1.,.6,.5) * (.2 + nv*.8); }` });
    default: return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', { wear: 0.7, uniforms: { uSurf: { value: new THREE.Vector4(0, 0.7, 0, 0) } }, 
      color: 'diffuseColor.rgb *= .88 + .24*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' });
  }
}
