// Physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
// Each scanned surface packs normal (rg), roughness (b) and height (a) beside its albedo.
// The shader adds silhouette parallax occlusion mapping with self-shadowing, imperfections,
// weathering, edge wear, panel seams, bounce light, rim light and subsurface scattering.
import * as THREE from './three.js';
import { tex, dataTex } from './assets.js';
import { ALBEDO } from './baked.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uLamp: { value: 1 }, uRain: { value: 0 }, uPulse: { value: 0 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uGrime: { value: null }, uWearT: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uBounce: { value: new THREE.Color(0.1, 0.08, 0.05) }, uRimC: { value: new THREE.Color(0.1, 0.1, 0.1) },
  uAge: { value: new THREE.Vector4(0.5, 0.5, 0, 1) }, // grime, moss, floor height, edge wear
  uMoss: { value: new THREE.Color(0.08, 0.12, 0.03) },
};
// pom: parallax steps (0 off). detail: normal maps and the richer surface layers.
export const settings = { detail: true, pom: 16, shadow: true };

// roughness scale, metalness, normal strength, weathering, relief depth in metres, subsurface
const SURF = {
  marble: [0.55, 0, 0.5, 0.4, 0.004, 0.5], wood: [0.8, 0, 0.7, 0.5, 0.004], darkwood: [0.8, 0, 0.9, 0.6, 0.012], floor: [0.8, 0, 0.8, 0.6, 0.01], planks: [1, 0, 1, 0.8, 0.025],
  metal: [0.7, 0.8, 0.8, 0.6, 0.006], rust: [0.9, 0.5, 1, 0.8, 0.008], bronze: [1, 0.85, 1, 0.5, 0.03], coins: [1, 0.9, 1, 0.1, 0.03],
  plaster: [1, 0, 0.8, 0.8, 0.012], oldplaster: [1, 0, 1, 1, 0.02], clay: [1, 0, 1, 0.8, 0.02], bamboo: [0.9, 0, 1, 0.6, 0.03], roof: [0.9, 0, 1, 0.8, 0.06], thatch: [1, 0, 1.2, 0.7, 0.05],
  cobble: [0.95, 0, 1.1, 1, 0.07], mossy: [1, 0, 1.1, 1, 0.08], stone: [1, 0, 1.1, 1, 0.07], blocks: [1, 0, 1, 1, 0.05], temple: [1, 0, 1.1, 1, 0.06], tiles: [0.9, 0, 1, 1, 0.04],
  slabs: [0.9, 0, 1, 0.9, 0.03], terra: [0.8, 0, 1, 0.7, 0.015], carved: [1, 0, 1, 0.9, 0.05],
  bark: [1, 0, 1.2, 0.8, 0.06], palmbark: [1, 0, 1.1, 0.6, 0.04], rock: [1, 0, 1.1, 1, 0.1], cragrock: [1, 0, 1.1, 1, 0.12], cliff: [1, 0, 1.1, 1, 0.1], coral: [1, 0, 1.1, 0.6, 0.05],
  linen: [1, 0, 1, 0.3, 0, 0.6], velvet: [1, 0, 1, 0.3, 0, 0.3], knit: [1, 0, 1, 0.3, 0, 0.4], leather: [0.7, 0, 1, 0.5, 0.004],
  leaves: [1, 0, 1, 0.6, 0.05], grass: [1, 0, 1, 0.6, 0.03], mud: [0.8, 0, 1, 0.6, 0.05], soil: [1, 0, 1, 0.6, 0.04], sand: [1, 0, 1, 0.5, 0.03], ash: [1, 0, 1, 0.6, 0.04],
};
const DOUBLE = new Set(['linen', 'velvet', 'knit']);
const SEAMED = new Set(['blocks', 'marble', 'plaster', 'slabs', 'metal', 'wood', 'darkwood', 'clay']);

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
  noiseTexture();
  U.uGrime.value ||= U.uNoise.value; U.uWearT.value ||= U.uNoise.value;
  return (layers ||= Promise.all([tex('tex/grime.webp', { srgb: false }), tex('tex/wear.webp', { srgb: false })]).then(([g, w]) => { U.uGrime.value = g; U.uWearT.value = w; }));
}

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = `#include <common>
varying vec3 vW; varying float vAO; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC;
uniform vec3 uBounce; uniform vec3 uRimC; uniform vec4 uAge; uniform vec3 uMoss; uniform sampler2D uGrime; uniform sampler2D uWearT;
float gShadow = 1.; float gSunShadow = 1.; float gSSS = 0.; float gRim = 1.; vec3 gSSSCol = vec3(1.); vec3 gScatter = vec3(0.); vec3 gGeoN = vec3(0.,0.,1.);
`;

// Every direct light also scatters through thin or waxy matter and rims silhouettes.
const DIRECT = `
void RE_Direct_Surface(const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight o) {
  IncidentLight k = l; k.color *= gShadow;
  RE_Direct_Physical(k, P, N, V, CN, m, o);
  float nl = dot(N, l.direction);
  if (gSSS > 0.) {
    float wrapd = saturate((nl + .6) / 1.6) - saturate(nl) * .85;
    float thru = pow(saturate(dot(V, -normalize(l.direction + N * .35))), 4.);
    gScatter += l.color * m.diffuseColor * gSSSCol * gSSS * (max(wrapd, 0.) * .5 + thru * .6) * RECIPROCAL_PI * 2.;
  }
  float fr = pow(1. - saturate(dot(gGeoN, V)), 4.);
  gScatter += l.color * fr * saturate(.6 - dot(V, l.direction) * .6) * saturate(dot(gGeoN, l.direction) + .5) * .12 * gRim;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Surface
`;
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin
  .replace(/(getDirectionalLightInfo\( directionalLight, directLight \);)/, '$1 gShadow = gSunShadow;')
  .replace(/(#if defined\( RE_IndirectDiffuse \))/, 'gShadow = 1.;\n$1');

// Shared indirect terms: light bounced up off the ground and softly off nearby lamps, plus an ambient rim.
export const INDIRECT = `{
  vec3 upV = viewMatrix[1].xyz;
  float down = saturate(.55 - .55 * dot(normal, upV));
  vec3 bnc = uBounce * down;
  #if NUM_POINT_LIGHTS > 0
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    vec3 lv = pointLights[i].position - geometryPosition; float ld = length(lv);
    float att = getDistanceAttenuation(ld, pointLights[i].distance * 1.3, 1.2);
    bnc += pointLights[i].color * att * (.35 + .65 * down) * .05;
  }
  #endif
  reflectedLight.indirectDiffuse += bnc * material.diffuseColor;
  reflectedLight.directDiffuse += gScatter;
  float rimF = pow(1. - saturate(dot(gGeoN, geometryViewDir)), 4.);
  reflectedLight.indirectDiffuse += uRimC * rimF * (.3 + .7 * saturate(dot(gGeoN, upV) * .5 + .5)) * (material.diffuseColor + .05) * gRim;
}`;
export { FHEAD, DIRECT, LIGHTS };

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  loadLayers().catch(() => {});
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
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', FHEAD + (o.fhead || ''))
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + DIRECT)
      .replace('#include <map_fragment>', (o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        ${o.nmap || 'nT = texture2D(normalMap, vNormalMapUv).xyz;'}
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.metal || ''))
      .replace('#include <normal_fragment_maps>', (o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`) + '\ngGeoN = nonPerturbedNormal;')
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);
        ${o.light || ''}
        ${INDIRECT}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', (o.out || '') + '\nif (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb * .2;\noutgoingLight = min(outgoingLight, vec3(200.));\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;
export const reliefOf = n => (settings.detail && settings.pom ? (SURF[n] || [0, 0, 0, 0, 0.03])[4] || 0 : 0);

// `faced` geometry carries `edge`: metres to each exposed edge of its face (left, right, bottom, top).
export function material(name, faced = false) {
  const f = faced && isTex(name) && settings.detail, k = f ? name + '+' : name;
  if (!cache.has(k)) cache.set(k, make(name, f).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}

export const gainFor = n => { const a = ALBEDO[n]; if (!a) return 1; const l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1; return Math.min(1.8, Math.max(0.9, Math.sqrt(0.3 / l))); };

function unlit(key, frag, uniforms, extra = {}) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, ...extra });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vQ;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz; vQ = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow, uLamp, uTime, uRain; uniform sampler2D uNoise; varying vec3 vW; varying vec2 vQ;').replace('#include <color_fragment>', frag);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const surfHead = (faced, steps, seamed) => `
uniform vec4 uSurf; // relief depth, weathering, subsurface, panel size
#define STEPS ${steps}
${faced ? '#define FACED\nvarying vec4 vEdge;' : ''}
${seamed ? '#define SEAMED' : ''}
#define H(uv, dx, dy) saturate(textureGrad(normalMap, uv, dx, dy).a * 2. - 1.)
`;

// Silhouette parallax occlusion mapping. The view ray is marched down through the height field.
// On a flat face the ray may leave through an exposed edge; on a curved one the surface falls away
// beneath it. Either way a ray that escapes without a hit is cut from the silhouette.
const POM = `
vec3 gN = normalize(vNormal);
#ifdef DOUBLE_SIDED
gN *= gl_FrontFacing ? 1. : -1.;
#endif
vec3 gP = -vViewPosition; vec3 gV = normalize(vViewPosition);
vec2 gdx = dFdx(vMapUv), gdy = dFdy(vMapUv); vec3 pdx = dFdx(gP), pdy = dFdy(gP);
vec2 suv = vMapUv; float relief = 1.; float pomK = 0.;
#ifdef FACED
vec4 ed = vEdge;
#endif
#if STEPS > 0
{
  float camD = length(vViewPosition);
  pomK = (1. - smoothstep(18., 32., camD)) * step(.001, uSurf.x);
  vec3 r1 = cross(pdy, gN), r2 = cross(gN, pdx); float det = dot(pdx, r1);
  if (pomK > .01 && abs(det) > 1e-12) {
    // solve for how uv moves per metre travelled across the surface
    vec3 gu = (r1 * gdx.x + r2 * gdy.x) / det, gv = (r1 * gdx.y + r2 * gdy.y) / det;
    float depth = uSurf.x * pomK;
    float nv = max(dot(gN, gV), .12);
    vec3 across = -(gV - gN * dot(gN, gV)) / nv; // metres sideways per metre down
    vec2 duv = vec2(dot(gu, across), dot(gv, across)) * depth;
    #ifdef FACED
    vec4 edx = dFdx(vEdge), edy = dFdy(vEdge);
    vec4 dedge = ((edx * dot(across, r1) + edy * dot(across, r2)) / det) * depth;
    #else
    // curvature of the mesh around this point
    float curv = clamp(length(dFdx(gN) + dFdy(gN)) / max(length(pdx + pdy), 1e-5), 0., 8.);
    float side = length(across);
    #endif
    float n = mix(float(STEPS), float(STEPS) * .4, saturate(nv));
    float stp = 1. / n; float t = 0.; float h = 1. - H(suv, gdx, gdy); float prev = h;
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    bool hit = h <= .001;
    #ifndef FACED
    float bend = .5 * curv * side * side * depth; // extra fall of a curved shell, in depths per depth squared
    #endif
    for (int i = 0; i < STEPS; i++) {
      if (hit || float(i) >= n) break;
      prev = h - t; t += stp * (i == 0 ? .5 + jit : 1.);
      h = 1. - H(vMapUv + duv * t, gdx, gdy);
      #ifdef FACED
      if (min(min(vEdge.x + dedge.x * t, vEdge.y + dedge.y * t), min(vEdge.z + dedge.z * t, vEdge.w + dedge.w * t)) < 0. && t < h) discard;
      hit = t >= h;
      #else
      float tt = t - bend * t * t;
      if (bend * t > .5 && tt < h && nv < .5) discard;
      hit = tt >= h;
      #endif
    }
    #ifdef FACED
    float now = t - h; float back = hit ? stp * now / max(now + prev, 1e-4) : 0.;
    t = max(t - back, 0.);
    ed = vEdge + dedge * t;
    #else
    t = max(t - stp * .5, 0.);
    #endif
    suv = vMapUv + duv * t;
    relief = H(suv, gdx, gdy);
    #ifdef SELFS
    // march back up toward the sun
    float nl = dot(gN, uSunV);
    if (nl > .05 && relief < .97) {
      vec3 la = (uSunV - gN * nl) / max(nl, .2);
      vec2 luv = vec2(dot(gu, la), dot(gv, la)) * depth;
      float occ = 0.;
      for (int i = 1; i <= 6; i++) {
        float s = float(i) / 6. * (1. - relief);
        occ = max(occ, (H(suv + luv * s, gdx, gdy) - (relief + s)) * (1. - float(i) / 8.));
      }
      gSunShadow = 1. - saturate(occ * 5.) * .75 * pomK;
    }
    #endif
  } else relief = H(suv, gdx, gdy);
}
#else
relief = H(suv, gdx, gdy);
#endif
vec4 nT4 = textureGrad(normalMap, suv, gdx, gdy);
diffuseColor *= textureGrad(map, suv, gdx, gdy);
`;

const LAYERS = `
vec3 wN = inverseTransformDirection(gN, viewMatrix);
vec3 an = abs(wN);
vec2 wq = an.y > .7 ? vW.xz : an.x > an.z ? vW.zy : vW.xy;
float wear = uSurf.y;
vec3 gr = texture2D(uGrime, wq * .45).rgb;          // smudges, scratches, pits
vec3 wr = texture2D(uWearT, wq * vec2(.22, .16)).rgb; // streaks, moss, chips
float broad = texture2D(uNoise, vW.xz * .043 + vW.y * .031).r;
float cav = 1. - relief;
// weathering: broad tonal drift, rain streaks down walls, dirt in crevices and rising damp
float wall = 1. - smoothstep(.5, .8, an.y);
float age = wear * uAge.x;
diffuseColor.rgb *= mix(1., .8 + .4 * broad, wear);
float streak = smoothstep(.5, .85, wr.r) * wall * age;
float damp = (1. - smoothstep(0., 1.1 + broad, vW.y - uAge.z)) * wall * age;
float dirt = saturate(streak * .5 + damp * .7 + cav * .35 * age + smoothstep(.55, .9, gr.r) * .35 * wear);
diffuseColor.rgb *= mix(vec3(1.), vec3(.55, .5, .44), dirt);
// moss settles on upward faces and in the joints
float moss = smoothstep(.62, .8, wr.g * .75 + max(wN.y, 0.) * .18 + cav * .2 + damp * .15 + (uAge.y - .5) * .5) * step(.45, wear) * saturate(uAge.y * 2.);
diffuseColor.rgb = mix(diffuseColor.rgb, uMoss * (.6 + .8 * gr.b + .4 * relief), moss * .85);
// edge wear
float edgeW = 0.; float seam = 0.;
#ifdef FACED
float e = min(min(ed.x, ed.y), min(ed.z, ed.w));
edgeW = (1. - smoothstep(0., .05 + .1 * wr.b, e)) * smoothstep(.25, .6, wr.b + gr.b * .3) * uAge.w;
#ifdef SEAMED
vec2 pc = wq / uSurf.w; pc.x += floor(pc.y) * .5;
vec2 pf = abs(fract(pc) - .5); float sd = (.5 - max(pf.x, pf.y)) * uSurf.w;
float aa = max(fwidth(sd), .002);
seam = 1. - smoothstep(.006, .006 + aa * 1.5 + .004, sd);
edgeW = max(edgeW, (1. - smoothstep(.01, .05, sd)) * smoothstep(.4, .7, wr.b) * .6 * uAge.w);
diffuseColor.rgb *= .93 + .14 * fract(sin(dot(floor(pc), vec2(12.9898, 78.233))) * 43758.5453);
#endif
#else
edgeW = smoothstep(.93, 1., vAO) * smoothstep(.55, .8, wr.b) * .35 * uAge.w;
#endif
edgeW *= 1. - moss;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .03, edgeW * .7);
diffuseColor.rgb *= 1. - seam * .6;
// imperfections
diffuseColor.rgb *= 1. - gr.b * .12 * wear + gr.g * .06;
diffuseColor.rgb *= mix(1., .7 + .3 * relief, pomK);
diffuseColor.rgb *= 1. - uWet * .35;
gSSS = uSurf.z; gSSSCol = vec3(1., .8, .65);
`;

async function surface(name, faced) {
  const [r, m, n, wear = 1, depth = 0.03, sss = 0] = SURF[name] || [1, 0, 1, 1];
  const det = settings.detail;
  const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`), det ? dataTex(`tex/${name}_n.webp`) : null]);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nmap, roughness: nmap ? r : Math.min(1, 0.35 + r * 0.6), metalness: m, normalScale: new THREE.Vector2(n, n), side: DOUBLE.has(name) ? THREE.DoubleSide : THREE.FrontSide });
  mat.color.setScalar(gainFor(name));
  if (!det) return patch(mat, 'surf0', { color: 'diffuseColor.rgb *= (.82 + .36*texture2D(uNoise, vW.xz*.043 + vW.y*.031).r) * (1. - uWet*.35);' });
  const steps = depth > 0.006 ? settings.pom : 0, seamed = faced && SEAMED.has(name);
  return patch(mat, `surf${steps}${faced ? 'f' : ''}${seamed ? 's' : ''}${settings.shadow ? 'h' : ''}`, {
    uniforms: { uSurf: { value: new THREE.Vector4(depth, wear, sss, name === 'metal' || name.includes('wood') ? 0.6 : 1.6) } },
    vhead: faced ? 'attribute vec4 edge; varying vec4 vEdge;' : '', vbegin: faced ? 'vEdge = edge;' : '',
    fhead: (settings.shadow ? '#define SELFS\n' : '') + surfHead(faced, steps, seamed),
    map: POM, color: LAYERS, nmap: 'nT = nT4.xyz;',
    rough: `roughnessFactor += (gr.r - .5) * .3 + gr.g * .15 + gr.b * .1 + dirt * .1 - edgeW * .18;
      roughnessFactor = mix(roughnessFactor, .95, moss);`,
    metal: 'metalnessFactor = saturate(metalnessFactor * (1. - dirt * .6) + edgeW * step(.1, metalness) * .3) * (1. - moss);',
    normal: `vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.);
      mapN.xy += (vec2(gr.b, gr.g) - vec2(.3, 0.)) * .12;
      mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
      normal = normalize(tbn * mapN);`,
    light: 'reflectedLight.indirectDiffuse *= mix(1., .55 + .45 * relief, pomK); reflectedLight.indirectSpecular *= mix(1., .5 + .5 * relief, pomK);',
  });
}

// Imperfections for untextured matter.
const PLAIN = (k = 1) => `vec3 wN = inverseTransformDirection(normalize(vNormal), viewMatrix); vec3 an = abs(wN);
  vec2 wq = an.y > .7 ? vW.xz : an.x > an.z ? vW.zy : vW.xy; vec3 gr = texture2D(uGrime, wq * 1.3).rgb;
  diffuseColor.rgb *= 1. + ((gr.r - .5) * .25 - gr.b * .1) * ${k.toFixed(2)};`;

async function make(name, faced) {
  const base = { vertexColors: true };
  noiseTexture();
  if (isTex(name)) return surface(name, faced);
  if (name.startsWith('scan')) { // scanned objects sharing an atlas
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`, { repeat: false }), settings.detail ? tex(`tex/${name}_n.webp`, { srgb: false, repeat: false }) : null]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: nmap ? 1 : 0.75, metalness: 0, side: THREE.DoubleSide });
    mat.color.setScalar(1.15);
    return patch(mat, 'scan', { color: PLAIN(0.6) + 'diffuseColor.rgb *= 1. - uWet*.35;', rough: 'roughnessFactor += (gr.r - .5) * .25 + gr.g * .1;' });
  }
  switch (name) {
    case 'glow': return unlit('glow', 'diffuseColor.rgb *= vColor.rgb * 3. * uGlow;');
    case 'lamp': return unlit('lamp', 'diffuseColor.rgb *= vColor.rgb * (.3 + 1.5*uLamp) * (.92 + .08*sin(uTime*9.+vW.x*3.)*sin(uTime*5.3+vW.z));');
    case 'lava': return unlit('lava', `{ vec2 q = vW.xz*.12 + vW.y*.1; float t = uTime*.02;
      float a = texture2D(uNoise, q + vec2(t, t*.6)).r, b = texture2D(uNoise, q*2.3 - vec2(t*1.3, -t)).g, c = texture2D(uNoise, q*5.+a).b;
      float heat = smoothstep(.42, .8, a*.6 + b*.5 + c*.2);
      diffuseColor.rgb = mix(vec3(.12,.015,.0), mix(vec3(1.6,.25,.02), vec3(3.2,1.1,.15), smoothstep(.5,1.,heat)), heat) * vColor.rgb; }`, {}, { side: THREE.DoubleSide });
    case 'glass': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.8, envMapIntensity: 1.5 });
    case 'mirror': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.06, metalness: 1, envMapIntensity: 1.4 }), 'mirror', { color: PLAIN(0.3), rough: 'roughnessFactor += gr.r*.12 + gr.g*.2;' });
    case 'crystal': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.12, metalness: 0.3 }), 'crystal', {
      color: PLAIN(0.3) + 'gSSS = 1.; gSSSCol = vec3(1.);', rough: 'roughnessFactor += gr.g*.2;',
      light: 'totalEmissiveRadiance += diffuseColor.rgb * (.25 + .9*pow(1.-saturate(dot(normal, geometryViewDir)), 2.)) * uGlow;', fhead: 'uniform float uGlow;' });
    case 'gloss': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 0.05 }), 'gloss', { color: PLAIN(0.6), rough: 'roughnessFactor += (gr.r-.5)*.25 + gr.g*.2;' });
    case 'wax': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.45 }), 'wax', { color: PLAIN(0.4) + 'gSSS = 1.2; gSSSCol = vec3(1.,.7,.45);' });
    case 'bone': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.6 }), 'bone', { color: PLAIN(1.4) + 'gSSS = .4; gSSSCol = vec3(1.,.85,.7); diffuseColor.rgb *= mix(vec3(.4,.32,.24), vec3(.72,.66,.56), vAO) * (.75+.4*gr.g);', rough: 'roughnessFactor += (gr.r-.5)*.3;' });
    case 'steel': case 'gold': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: name === 'gold' ? 0.28 : 0.36, metalness: 1 }), 'steel', {
      color: PLAIN(0.8) + 'float ew = smoothstep(.9, 1., vAO); diffuseColor.rgb *= .75 + .35*ew;', rough: 'roughnessFactor += (gr.r-.5)*.3 + gr.g*.25 + (1.-vAO)*.4;' });
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6 });
      mat.shadowSide = THREE.DoubleSide; mat.color.setScalar(1.25);
      return patch(mat, 'leaf', {
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.1 + .15, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.12*k + sin(uTime*4.1+ph*3.+position.z)*.025*k;
          transformed.z += cos(uTime*1.1+ph)*.08*k; }`,
        fhead: 'uniform vec3 uLeafTint;',
        map: `{ vec4 tx = texture2D(map, vMapUv);
          vec2 dx = dFdx(vMapUv*2048.), dy = dFdy(vMapUv*2048.); float lod = max(0., .5*log2(max(dot(dx,dx), dot(dy,dy))));
          tx.a *= 1. + lod*.22; // keep distant crowns full
          diffuseColor *= tx; }`,
        color: 'diffuseColor.rgb *= uLeafTint * (.85 + .3*texture2D(uNoise, vW.xz*.05+vW.y*.03).r); gSSS = 1.3; gSSSCol = vec3(1.1, 1.2, .6); gRim = .3;',
        normal: 'normal = normalize(vNormal);',
      });
    }
    case 'cloth2': case 'weave': {
      const [map, nmap] = await Promise.all([tex(name === 'weave' ? 'tex/weave.webp' : 'tex/linen.webp'), settings.detail ? dataTex('tex/linen_n.webp') : null]);
      return patch(new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, side: THREE.DoubleSide, roughness: 0.95 }), 'cloth2', {
        vbegin: 'transformed += normal * sin(uTime*1.7 + position.x*3. + position.y*2. + position.z*2.) * .02 * uWind;',
        color: PLAIN(0.8) + 'gSSS = .8; gSSSCol = vec3(1.,.9,.8);' });
    }
    case 'decal': case 'rune': {
      const map = await tex('tex/decals.webp', { repeat: false });
      const o = { ...base, map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
      if (name === 'rune') return unlit('rune', 'diffuseColor = vec4(vColor.rgb * 1.5 * uGlow * (.75+.25*sin(uTime*2.+vW.x*.4+vW.z*.3)) * (.55+.7*texture2D(uNoise, vW.xz*.35+vW.y*.3).g), texture2D(map, vMapUv).a);', {}, { ...o, blending: THREE.AdditiveBlending });
      return patch(new THREE.MeshStandardMaterial({ ...o, roughness: 0.85 }), 'decal', { color: 'gRim = 0.; diffuseColor.a *= .75 + .5*texture2D(uNoise, vW.xz*.9+vW.y*.7).g;' });
    }
    default: return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', {
      color: PLAIN(1.2), rough: 'roughnessFactor += (gr.r-.5)*.3 + gr.b*.1;' });
  }
}
