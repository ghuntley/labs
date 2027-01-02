// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex, touch } from './assets.js';
import { ALBEDO } from './baked.js';
import * as S from './pom.js';

export const U = {
  uPom: { value: new THREE.Vector4(0, 0, 0, 0) }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uRimW: { value: new THREE.Color(0, 0, 0) }, uBounce: { value: new THREE.Color(0, 0, 0) }, uAge: { value: 1 },
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uSnow: { value: 0 }, uBake: { value: 1 }, uLoose: { value: new THREE.Color(0, 0, 0) }, uPit: { value: new THREE.Vector4(0, 0, 0, 0) }, uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlick: { value: 1 }, uBeat: { value: 0 }, uPane: { value: new THREE.Color(1, 1, 1) }, uNight: { value: 0 }, uAmb: { value: new THREE.Color(0.3, 0.3, 0.35) },
};
export const settings = { detail: true, maps: true, pom: false, cut: false };
// Relief quality follows the graphics level. Materials built without it stay flat.
export function setRelief(level) {
  const [n, reach, cut, sh] = S.TIERS[level] || S.TIERS.min;
  U.uPom.value.set(n, reach, cut, sh); settings.pom = n > 0; settings.cut = !!cut;
}

// roughness scale, metalness, normal strength
const SURF = {
  wood: [0.7, 0, 0.8], panel: [0.7, 0, 1], boards: [0.6, 0, 1], laminate: [0.6, 0, 0.8], metal: [0.8, 0.7, 1], iron: [0.8, 0.6, 1], shutter: [0.8, 0.4, 1], hullp: [1, 0.3, 1],
  floor: [0.8, 0, 1], terrazzo: [0.35, 0, 0.5], marble: [0.3, 0, 0.5], slab: [0.4, 0, 0.7], tile: [0.4, 0, 1], white: [0.35, 0, 1], granite: [0.3, 0, 0.6],
  paving: [0.8, 0, 1], snow: [0.9, 0, 0.8], drift: [0.9, 0, 1], mud: [0.7, 0, 1], leather: [0.7, 0, 1], plaster: [1, 0, 0.5], meat: [1, 0, 1.2], goods: [1, 0, 0.6],
};
// Clean, made surfaces that should not be weathered.
const CLEAN = new Set(['wool', 'fleece', 'leather', 'velvet', 'brocade', 'carpet', 'plaster', 'stucco', 'ceiling', 'terrazzo', 'marble', 'slab', 'tile', 'white', 'lino', 'rubber', 'granite', 'laminate', 'boards', 'wood', 'siding', 'wallpaper', 'hullp', 'meat', 'books', 'goods', 'panel']);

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

// A soft pool of shade where something meets the floor.
let shadeTex = null;
export function shadeMaterial(opacity = 0.5) {
  if (!shadeTex) {
    const n = 64, d = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = Math.max(0, 1 - Math.hypot(i - 31.5, j - 31.5) / 31.5); d[(j * n + i) * 4 + 3] = 255 * Math.min(1, a * a * (3 - 2 * a) * 1.3); }
    shadeTex = new THREE.DataTexture(d, n, n); shadeTex.magFilter = shadeTex.minFilter = THREE.LinearFilter; shadeTex.needsUpdate = true;
  }
  return new THREE.MeshBasicMaterial({ map: shadeTex, color: 0x000000, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
}

// Fine surface finish for moulded, brushed and painted parts, packed like the scanned maps:
// normal x, normal y, roughness. `brush` stretches the grain along one axis.
const finishes = {};
function finish(kind) {
  if (finishes[kind]) return finishes[kind];
  const N = 256, src = noiseTexture().image.data, H = new Float32Array(N * N), d = new Uint8Array(N * N * 4);
  const at = (x, y, c) => src[(((y % N) + N) % N * N + ((x % N) + N) % N) * 4 + c] / 255;
  const F = { mould: [0.5, 0.25, 0], matte: [1.4, 0.3, 0], brush: [0.8, 0.45, 1], lacquer: [0.25, 0.2, 0] }[kind];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = F[2] ? at(x >> 4, y * 2, 2) * 0.7 + at(x >> 3, y * 4, 1) * 0.3 : at(x * 2, y * 2, 2) * 0.6 + at(x * 4, y * 4, 1) * 0.4;
  const h = (x, y) => H[((y + N) % N) * N + ((x + N) % N)], b8 = v => Math.max(0, Math.min(255, 128 + v));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, wear = at(x, y, 0);
    d[i] = b8((h(x - 1, y) - h(x + 1, y)) * 400 * F[0]); d[i + 1] = b8((h(x, y - 1) - h(x, y + 1)) * 400 * F[0]);
    d[i + 2] = 255 * Math.min(1, Math.max(0.3, 1 - F[1] * (1 - (wear * 0.6 + h(x, y) * 0.4)) * 1.6)); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (finishes[kind] = t);
}
const fin = kind => (settings.maps ? { normalMap: finish(kind) } : {});
const FABRIC = new Set(['wool', 'fleece', 'velvet', 'brocade', 'carpet']);

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; varying vec3 vWN; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; varying vec3 vWN; uniform float uSnow; uniform float uBake; uniform vec3 uLoose; uniform float uFlick; uniform float uBeat; uniform vec3 uAmb; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC;';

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
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.baked ? 'attribute vec3 bake; varying vec3 vBake;' : '') + (o.vhead || '') + (o.pom ? '\n' + S.POM_VERT + '\n' : ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;' + (o.baked ? 'vBake = bake;' : '') + '\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || '') + (o.pom ? '\n' + S.POM_VBEGIN : ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vW = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.baked ? 'varying vec3 vBake;' : '') + (o.see ? 'uniform vec4 uSee;' : '') + (o.fhead || '') + (o.pom ? S.pomHead(o.pom.cut, o.pom.march) : ''))
      .replace('#include <map_fragment>', (o.see ? SEE : '') + (o.pom ? S.POM_MARCH + (o.map || (mat.map ? 'diffuseColor *= textureGrad(map, pUv, pGx, pGy);' : '')) : o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.pom ? S.WEAR_COLOR + o.pom.wear + '\n' : '') + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = ${o.pom ? 'textureGrad(normalMap, pUv, pGx, pGy)' : 'texture2D(normalMap, vNormalMapUv)'}.xyz;
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.pom ? S.WEAR_ROUGH : ''}
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <normal_fragment_maps>', (o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`) + (o.pom ? S.WEAR_NORMAL : ''))
      .replace('#include <aomap_fragment>', (o.baked ? `reflectedLight.indirectDiffuse = diffuseColor.rgb * vBake * uBake * uFlick;
        reflectedLight.indirectSpecular *= clamp(dot(vBake, vec3(.33)) * 1.5, 0., 1.5);` : `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);`) + `
        ${o.pom ? S.WEAR_LIGHT : ''}
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  mat.userData.maps = [mat.map, mat.normalMap, ...Object.values(o.uniforms || {}).map(u => u.value)].filter(t => t?.isTexture);
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;
export const useMaterial = m => { for (const t of m.userData.maps || []) touch(t); return m; };

export function material(name, baked = false) {
  const k = name + (baked ? '*' : '');
  if (!cache.has(k)) cache.set(k, make(name, baked).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}

const WEATHER = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= .8 + .4*w1;
  diffuseColor.rgb *= .9 + .2*w2;
  diffuseColor.rgb *= 1. - uWet*.35;
}`;
// Snow settles on anything that faces the sky.
const SNOW = `float snowK = 0.;
if (uSnow > 0.) {
  float sn = texture2D(uNoise, vW.xz*.35 + vW.y*.2).r*.6 + texture2D(uNoise, vW.xz*1.7+vW.y).b*.4;
  snowK = smoothstep(.0, .25, normalize(vWN).y - (1.05 - uSnow*.75) + (sn-.5)*.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82,.86,.92)*(.92+.12*sn), snowK);
}`;
const SNOWR = 'roughnessFactor = mix(roughnessFactor, .75, snowK);';
const NOSNOW = 'float snowK = 0.;';

const LOOSE = baked => (baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;');

// Self-lit surfaces.
function unlit(key, body) {
  noiseTexture();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, name: key });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vU; varying vec3 vN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.); vec3 wn = normal;
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vW = (modelMatrix * wp4).xyz; vU = uv; vN = normalize(mat3(modelMatrix) * wn);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vU; varying vec3 vN; uniform sampler2D uNoise; uniform float uTime; uniform float uGlow; uniform float uBeat; uniform vec3 uPane;')
      .replace('#include <color_fragment>', body);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// imperfections, edge wear, weathering, panel size
const MADE = { gloss: [1, 0.5, 0.5, 1.6, 'paint'], paint: [0.8, 0.5, 0.3, 0, 'paint'], plain: [0.5, 0.5, 0.6, 0, 'stone'], steel: [0.9, 0.7, 0.5, 1.5, 'metal'], chrome: [0.6, 0, 0.1, 0, 'metal'],
  concrete: [0.2, 0.9, 0.9, 3, 'stone'], stucco: [0.1, 0.7, 0.7, 0, 'stone'], plaster: [0.1, 0.5, 0.4, 0, 'stone'], hullp: [0.7, 0.6, 0.5, 0, 'paint'], metal: [0.8, 0.7, 0.6, 0, 'metal'], iron: [0.5, 0.5, 0.8, 0, 'metal'],
  shutter: [0.5, 0.6, 0.7, 0, 'paint'], siding: [0.2, 0.6, 0.6, 0, 'paint'], wood: [0.5, 0.6, 0.3, 0, 'stone'], laminate: [0.6, 0.4, 0.2, 0, 'stone'], leather: [0.5, 0.5, 0.2, 0, 'stone'], rubber: [0.4, 0.3, 0.3, 0, 'stone'] };
const SSS = { meat: [1, 0.25, 0.18, 1.2], snow: [0.7, 0.85, 1, 0.5], marble: [1, 0.9, 0.8, 0.25], wool: [1, 0.9, 0.85, 0.25], fleece: [1, 0.95, 0.9, 0.3], gloss: [1, 0.9, 0.85, 0.12], rubber: [1, 0.8, 0.8, 0.2] };
const KIND = { paint: S.WEAR_PAINT, stone: S.WEAR_STONE, metal: S.WEAR_METAL };
function wearOf(name, baked) {
  if (['leaf', 'vine', 'banner', 'cloth', 'art', 'pool', 'city', 'glass', 'clear', 'peak', ...UNLIT_NAMES].includes(name)) return null;
  let [imp, edge, age, panel, kind] = MADE[name] || (FABRIC.has(name) ? [0, 0, 0.2, 0, 'stone'] : /^(bark|scan|meat|books|goods|grass|snow|mud)/.test(name) ? [0, 0, 0, 0, 'stone']
    : /terrazzo|marble|slab|tile|white|granite|lino/.test(name) ? [0.8, 0.4, 0.3, 0, 'stone'] : [0.3, 0.7, CLEAN.has(name) ? 0.3 : 0.7, 0, 'stone']);
  if (baked) age *= 0.5;
  return { w: [imp, edge, age, panel], kind: KIND[kind], sss: SSS[name] };
}
const UNLIT_NAMES = ['glow', 'lit', 'pulse', 'floorfx', 'screen', 'monitor', 'pane', 'stars'];

async function make(name, baked) {
  const base = { vertexColors: true }, K = baked ? 'B' : '', snow = baked ? NOSNOW : SNOW;
  // Every lit surface carries relief, wear and weathering suited to what it is made of.
  const D = settings.pom ? S.depthOf(name) : 0, W = wearOf(name, baked);
  const grime = settings.pom && W ? await tex('tex/grime.webp', { srgb: false }) : null;
  const hmap = grime && D ? await tex(`tex/${name}_h.webp`, { srgb: false }) : null;
  const P = (m, key, o = {}) => {
    if (!grime || o.bare) return patch(m, key + K, { ...o, baked });
    const pom = { cut: settings.cut && !!hmap, march: !!hmap, wear: W.kind };
    const r = patch(m, key + K + (hmap ? (pom.cut ? 'C' : 'P') : 'W'), { ...o, baked, pom, uniforms: { ...o.uniforms, tGrime: { value: grime }, tHeight: { value: hmap }, uPomD: { value: D }, uWear: { value: new THREE.Vector4(...W.w) }, uSss: { value: new THREE.Vector4(...(W.sss || [0, 0, 0, 0])) } } });
    r.userData.depth = D || 0.01; return r;
  };
  if (name === 'peak') {
    // Far summits: dark rock with snow lying in the couloirs and on the gentler faces.
    const [map, nmap] = await Promise.all([tex('tex/cragface.webp'), tex('tex/cragface_n.webp', { srgb: false })]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, roughness: 0.9 });
    return P(mat, 'peak', {
      uniforms: { tCrag: { value: nmap } }, fhead: 'uniform sampler2D tCrag;',
      map: `vec3 iw = normalize(vWN); vec3 tw = pow(abs(iw), vec3(3.)); tw /= tw.x + tw.y + tw.z; float sc = .012;
        vec3 rc = texture2D(map, vW.zy * sc).rgb * tw.x + texture2D(map, vW.xz * sc).rgb * tw.y + texture2D(map, vW.xy * sc).rgb * tw.z;
        vec3 rx_ = texture2D(tCrag, vW.zy * sc).xyz, rz_ = texture2D(tCrag, vW.xy * sc).xyz;
        float rl = dot(rc, vec3(.33));
        float g = texture2D(uNoise, vW.xz * .004 + vW.y * .002).r;
        float sn = smoothstep(.62, .74, iw.y + (rl - .07) * 3. + (g - .5) * .35 + (1. - smoothstep(0., 60., vW.y)) * .1);
        diffuseColor.rgb = mix(rc * 1.6 * vColor.rgb, vec3(.8, .84, .9), sn);`,
      color: '',
      normal: `{ vec2 bx = (rx_.xy * 2. - 1.) * tw.x, bz = (rz_.xy * 2. - 1.) * tw.z;
        normal = normalize((viewMatrix * vec4(normalize(iw + (vec3(0., bx.y, bx.x) + vec3(bz.x, bz.y, 0.)) * 1.2), 0.)).xyz); }`,
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1, .16, .25) * sn;',
    });
  }
  if (isTex(name)) {
    const [r, m, n] = SURF[name] || [1, 0, 1];
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`), settings.maps ? tex(`tex/${name}_n.webp`, { srgb: false }) : null]);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const a = ALBEDO[name], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1;
    const white = name === 'snow' || name === 'drift', clean = CLEAN.has(name);
    const k = white ? 0.8 / l : clean ? 1 : Math.min(1.8, Math.max(0.8, Math.sqrt(0.22 / l)));
    const P0 = { ...base, map, normalMap: nmap, roughness: r * (nmap ? 1 : 0.8), metalness: m, normalScale: new THREE.Vector2(n, n) };
    // fabric takes a soft sheen
    const mat = FABRIC.has(name) && settings.detail ? new THREE.MeshPhysicalMaterial({ ...P0, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.5, 0.5, 0.5) }) : new THREE.MeshStandardMaterial(P0);
    mat.color.setScalar(k);
    const see = !baked && /^(scan|bark)/.test(name), loose = baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;';
    if (name === 'meat') return P(mat, 'meat', {
      // cultured tissue never quite holds still
      vbegin: 'transformed += normal * (sin(uTime * 1.6 + position.x * 1.3 + position.z * .9) * .012 + sin(uTime * 5. + position.y * 4.) * .003);',
      map: settings.pom ? 'vec2 mw = texture2D(uNoise, vW.xz * .05 + vW.y * .07).rg; diffuseColor *= mix(textureGrad(map, pUv, pGx, pGy), textureGrad(map, pUv.yx * .61 + .3 + mw * .3, pGx, pGy), .25 + .3 * smoothstep(.35, .65, mw.x));'
        : 'vec2 mw = texture2D(uNoise, vW.xz * .05 + vW.y * .07).rg; diffuseColor *= mix(texture2D(map, vMapUv + mw * .3), texture2D(map, vMapUv.yx * .61 + .3), smoothstep(.35, .65, mw.x));',
      color: 'diffuseColor.rgb *= .75 + .5 * texture2D(uNoise, vW.xz * .13 + vW.y * .2).r;',
      light: loose + 'reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * vec3(.35, .04, .03);' });
    if (clean) return P(mat, 'clean', { color: 'diffuseColor.rgb *= .95 + .1 * texture2D(uNoise, vW.xz * .21 + vW.y * .17).r;' + snow, rough: SNOWR, light: loose });
    return P(mat, white ? 'snowsurf' : see ? 'wild' : 'surf', white ? { color: NOSNOW, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1,.16,.25);' } : { see, color: WEATHER + snow, rough: SNOWR, light: loose });
  }
  switch (name) {
    case 'glow': return unlit('glow', 'diffuseColor.rgb = vColor.rgb * 4. * uGlow;');
    case 'lit': return unlit('lit', 'diffuseColor.rgb = vColor.rgb * 1.6 * uGlow;');
    case 'pulse': return unlit('pulse', `float ph = vW.x * .35 + vW.z * .27 + vW.y * .5;
      vec3 hue = .5 + .5 * cos(6.283 * (ph * .1 + uTime * .08 + vec3(0., .33, .67)));
      diffuseColor.rgb = mix(vColor.rgb, hue, .6) * (1.2 + 3. * uBeat + .8 * sin(ph * 2. - uTime * 4.)) * uGlow;`);
    case 'floorfx': return unlit('floorfx', `vec2 g = floor(vW.xz * 1.25), f = abs(fract(vW.xz * 1.25) - .5);
      float h = fract(sin(dot(g, vec2(12.9, 78.2)) + floor(uTime * 2.)) * 437.5);
      float ring = .5 + .5 * sin(length(vW.xz) * 1.2 - uTime * 5.);
      vec3 hue = .5 + .5 * cos(6.283 * (h * .3 + uTime * .05 + length(g) * .03 + vec3(0., .33, .67)));
      diffuseColor.rgb = hue * vColor.rgb * (step(.55, h) * ring * 1.6 + uBeat * .5 + .06) * smoothstep(.5, .44, max(f.x, f.y)) * uGlow;`);
    case 'screen': return unlit('screen', `// an animated display: drifting colour fields and bars, no words
      float sd = floor(dot(vColor.rgb, vec3(37., 91., 53.)));
      vec2 p = vU; float t = uTime * .5 + sd;
      float n = texture2D(uNoise, p * .35 + vec2(t * .05, sd * .1)).r;
      vec3 a = vColor.rgb, b = a.gbr;
      vec3 c = mix(a * .25, b, smoothstep(.3, .7, n + (p.y - .5) * .5));
      float kind = mod(sd, 4.);
      vec2 q = (p - .5) * vec2(1.6, 1.);
      if (kind < 1.) c += a * 1.5 * smoothstep(.03, 0., abs(length(q) - .25 - .05 * sin(t * 3.))) + vec3(1.) * smoothstep(.16, .14, length(q)) * .6;
      else if (kind < 2.) { float i = floor(p.x * 14.); c = mix(c * .4, a * 1.6, step(p.y, .2 + .6 * fract(sin(i * 7. + floor(t * 2.)) * 91.)) * step(.2, fract(p.x * 14.))); }
      else if (kind < 3.) { float row = floor(p.y * 8.); float w = fract(sin(row * 3.1 + sd) * 77.); c = mix(a * .2, vec3(1.), step(.3, fract(p.y * 8.)) * step(p.x, .15 + w * .7) * step(.08, p.x) * .8); c = mix(c, b * 1.4, step(.85, p.y)); }
      else { c = mix(vec3(.1, .3, .6), vec3(.9, .95, 1.), smoothstep(.45, .5, p.y + (n - .5) * .6 - .1)); c *= .6 + .6 * n; c += vec3(1., .8, .5) * smoothstep(.1, .08, length(q - vec2(.4, .25))); }
      c *= .9 + .1 * sin(p.y * 300.);
      diffuseColor.rgb = c * 1.5 * uGlow;`);
    case 'monitor': return unlit('monitor', `vec2 p = vU; float x = fract(p.x - uTime * .4);
      float b1 = (x - .5) * 40., b2 = (x - .55) * 40.; float y = .55 + .3 * exp(-b1 * b1) - .12 * exp(-b2 * b2);
      float l = smoothstep(.025, 0., abs(p.y - y)) * x;
      float bars = step(.1, p.y) * step(p.y, .25) * step(.5, fract(p.x * 6.)) * step(p.x, .6);
      diffuseColor.rgb = (vColor.rgb * (l * 3. + bars * .8) + vColor.rgb * .06) * uGlow;`);
    case 'pane': return unlit('pane', `// A window seen from inside: sky over the floating suburbs.
      vec3 vd = normalize(vW - cameraPosition); vec3 tg = normalize(vec3(-vN.z, 0., vN.x) + 1e-4);
      float h = dot(vd, tg) / max(abs(dot(vd, vN)), .25) + dot(vW, tg) * .05, el = vd.y;
      vec3 base = vColor.rgb * uPane;
      float lum = dot(base, vec3(.33));
      vec3 sky = base * mix(1.4, .7, smoothstep(-.1, .6, el));
      sky *= .8 + .4 * texture2D(uNoise, vec2(h * .3 + uTime * .004, el * .8)).r;
      vec3 c = sky;
      for (int i = 0; i < 3; i++) {
        float fi = float(i), sc = 5. - fi * 1.5;
        vec2 g = vec2(h * sc + fi * 3.7, el * sc * 1.6);
        vec2 id = floor(g), f = fract(g) - .5;
        float r = fract(sin(dot(id, vec2(12.9, 78.2)) + fi) * 437.5);
        float on = step(.55, r) * step(abs(el - .02), .28);
        vec2 o = f - (vec2(r, fract(r * 7.)) - .5) * .3;
        float pod = smoothstep(.02, 0., length(o * vec2(1., 1.3)) - .22) * step(-.05, o.y);
        float keel = step(abs(o.x), .22 + o.y * 1.2) * step(o.y, -.05);
        vec3 body = mix(base * vec3(.35, .4, .45), base * 1.1, pod * .5);
        c = mix(c, body, max(pod * .6, keel) * on * (.35 + fi * .25));
        c += vec3(1., .7, .4) * on * step(length(o - vec2(0., .02)), .05) * (1. - smoothstep(.15, .4, lum)) * 2.;
      }
      float ground = smoothstep(-.02, -.08, el + (texture2D(uNoise, vec2(h * .4, .3)).g - .5) * .12);
      c = mix(c, base * vec3(.3, .42, .25), ground * .85);
      diffuseColor.rgb = c * 1.8 * uGlow;`);
    case 'stars': return unlit('stars', `vec3 vd = normalize(vW - cameraPosition);
      vec3 g = floor(vd * 160.); float s = fract(sin(dot(g, vec3(12.9, 78.2, 37.7))) * 437.5);
      vec3 c = vec3(.004, .005, .012) + step(.992, s) * fract(s * 91.) * 2.;
      float hz = -.12 + (texture2D(uNoise, vec2(atan(vd.z, vd.x) * .8, .2)).r - .5) * .08;
      float m = texture2D(uNoise, vd.xz / (abs(vd.y) + .05) * .05).g;
      c = mix(c, vec3(.16, .16, .17) * (.5 + m), smoothstep(hz, hz - .005, vd.y));
      diffuseColor.rgb = c * vColor.rgb * 1.5;`);
    case 'city': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.5, metalness: 0.2 }), 'city', {
      // towers seen from the air: bands of windows, some lit
      fhead: 'uniform float uNight;',
      color: `vec3 cw = abs(normalize(vWN)); vec2 cp = vec2(cw.x > cw.z ? vW.z : vW.x, vW.y) / vec2(3., 3.6);
        vec2 ci = floor(cp), cf = fract(cp);
        float win = step(.15, cf.x) * step(cf.x, .85) * step(.25, cf.y) * step(cf.y, .8) * step(cw.y, .5);
        float ch = fract(sin(dot(ci, vec2(12.9, 78.2)) + floor(vW.x * .05 + vW.z * .03)) * 437.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .07, .1), win * .85);`,
      rough: 'roughnessFactor = mix(.7, .15, win);',
      light: 'reflectedLight.indirectDiffuse += win * step(.55, ch) * mix(vec3(1., .75, .45), vec3(.5, .8, 1.), step(.85, ch)) * (.08 + uNight * 1.6);' });
    case 'glass': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.8, envMapIntensity: 1.4 });
    case 'clear': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
    case 'gloss': return P(new THREE.MeshStandardMaterial({ ...base, ...fin('mould'), roughness: 0.32, metalness: 0 }), 'gloss', { color: snow, rough: SNOWR, light: LOOSE(baked) });
    // metallic flake under a clear lacquer
    case 'paint': return P(settings.detail ? new THREE.MeshPhysicalMaterial({ ...base, ...fin('lacquer'), roughness: 0.38, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3 }) : new THREE.MeshStandardMaterial({ ...base, ...fin('lacquer'), roughness: 0.24, metalness: 0.45, envMapIntensity: 1.3 }), 'paint', { light: LOOSE(baked) });
    case 'chrome': return P(new THREE.MeshStandardMaterial({ ...base, ...fin('lacquer'), roughness: 0.14, metalness: 1, envMapIntensity: 1.4 }), 'chrome');
    case 'steel': return P(new THREE.MeshStandardMaterial({ ...base, ...fin('brush'), roughness: 0.48, metalness: 1 }), 'steel', {
      color: snow, rough: "roughnessFactor += (texture2D(uNoise, vW.xy*1.7+vW.z).r-.5)*.2;" + SNOWR });
    case 'vine': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.9, side: THREE.DoubleSide }), 'vine', {
      // dead growth dragged upward by escaping air; uv.y runs from root to tip
      vhead: 'varying float vTip;', vbegin: `vTip = uv.y; float ph = position.x * 1.7 + position.z * 1.3;
        transformed.x += (sin(uTime * 3.1 + ph + uv.y * 4.) * .25 + sin(uTime * 7.3 + ph * 2.) * .08) * uv.y * uv.y;
        transformed.z += cos(uTime * 2.7 + ph * 1.3 + uv.y * 3.) * .25 * uv.y * uv.y;`,
      fhead: 'varying float vTip;', light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * (uAmb * .6 + .08) * (.5 + vTip);' });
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
        color: `float lf = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb *= uLeafTint;
          if (uSnow > 0.) { float sn = texture2D(uNoise, vW.xz*.9+vW.y*.7).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85,.88,.94)*(.7+lf), smoothstep(.68,.85, sn*.6 + vWN.y*.3 + uSnow*.35)); }`,
        normal: 'normal = normalize(vNormal);',
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * (back*.2 + .03); }`,
      });
    }
    case 'banner': {
      const mat = new THREE.MeshStandardMaterial({ ...base, side: THREE.DoubleSide, roughness: 0.6 });
      return P(mat, 'banner', { vbegin: 'transformed += normal * (sin(uTime*5.1 + position.x*1.3 + position.y*1.1 + position.z*.9) * .08 + sin(uTime*8.3+position.y*3.)*.03) * uWind;',
        light: 'reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * .12 * saturate(dot(-normal, uSunV));' });
    }
    case 'cloth': {
      const map = await tex('tex/wool.webp');
      return P(new THREE.MeshStandardMaterial({ ...base, map, normalMap: settings.maps ? await tex('tex/wool_n.webp', { srgb: false }) : null, side: THREE.DoubleSide, roughness: 0.95 }), 'cloth', { light: LOOSE(baked) });
    }
    case 'art': {
      const map = await tex('tex/art.webp', { repeat: false });
      return P(new THREE.MeshStandardMaterial({ ...base, map, roughness: 0.6 }), 'art', { light: LOOSE(baked) });
    }
    case 'pool': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.06, metalness: 0.1 }), 'pool', {
      color: `{ float c1 = texture2D(uNoise, vW.xz * .5 + uTime * .04).r, c2 = texture2D(uNoise, vW.xz * .7 - uTime * .05).g;
        diffuseColor.rgb *= .8 + 1.2 * pow(max(1. - abs(c1 - c2) * 2., 0.), 6.); }`,
      normal: '{ vec2 w = texture2D(uNoise, vW.xz*.8+uTime*.05).rg-.5; normal = normalize(normal+vec3(w*.2,0.)); }',
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * (.25 + uAmb * .5);' });
    default: return P(new THREE.MeshStandardMaterial({ ...base, ...fin('matte'), roughness: 0.8 }), 'plain', {
      color: 'diffuseColor.rgb *= .94 + .12*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' + snow, rough: SNOWR, light: LOOSE(baked) });
  }
}
