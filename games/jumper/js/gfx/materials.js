// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
// Rooms cut open for the camera are lit by zones: inside one, daylight gives way to the room's own lamps.
import * as THREE from './three.js';
import { tex, touch } from './assets.js';
import { ALBEDO, TILES } from './baked.js';
import { RELIEF } from './relief.js';
import { POM_FHEAD, POM_MAP, POM_LIGHT, SHELL_VHEAD, SHELL_VBEGIN, WEAR_FHEAD, wearColor, WEAR_ROUGH, WEAR_METAL, WEAR_NORMAL, WEAR_LIGHT } from './pom.js';

export const ZONES = 10;
export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uSnow: { value: 0 }, uBake: { value: 1 }, uLoose: { value: new THREE.Color(0, 0, 0) }, uPit: { value: new THREE.Vector4(0, 0, 0, 0) }, uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlick: { value: 1 }, uAmb: { value: new THREE.Color(0.3, 0.3, 0.35) },
  uNight: { value: 0 }, uPom: { value: new THREE.Vector4(0, 0, 1, 0) }, uBounce: { value: new THREE.Color() }, uRimW: { value: new THREE.Color() }, uPaneSky: { value: new THREE.Color(0.4, 0.6, 1) }, uPaneLow: { value: new THREE.Color(0.8, 0.8, 0.8) }, uPane: { value: new THREE.Vector4(0, 0, 0, 1) },
};
export const settings = { detail: true, wear: undefined };

// roughness scale, metalness, normal strength
const SURF = {
  wood: [0.7, 0, 0.8], oak: [0.7, 0, 0.8], panel: [0.7, 0, 1], floor: [0.75, 0, 0.8], parquet: [0.6, 0, 0.8], boards: [0.8, 0, 1], metal: [0.8, 0.7, 1], iron: [0.8, 0.6, 1],
  shutter: [0.8, 0.4, 1], marble: [0.4, 0, 0.6], tile: [0.5, 0, 0.8], walltile: [0.4, 0, 1], terrazzo: [0.5, 0, 0.6], lino: [0.7, 0, 0.6], leather: [0.8, 0, 1], deck: [0.8, 0, 1],
};
// How each kind of surface ages: imperfections, weathering, edge wear, panel size; kind; translucency.
const KINDS = {
  stone: [[0.5, 1, 0.8, 0], 0, 0], masonry: [[0.4, 1, 0.6, 0], 0, 0], cast: [[0.6, 1, 0.8, 2.4], 0, 0], earth: [[0.3, 0.3, 0, 0], 0, 0],
  wood: [[0.8, 0.6, 0.8, 0], 3, 0], paint: [[0.7, 0.8, 0.7, 0], 1, 0], metal: [[1, 0.8, 0.8, 0], 2, 0], sheet: [[1, 0.8, 0.8, 1.6], 2, 0],
  polished: [[1, 0.3, 0.3, 0], 1, 0], enamel: [[1, 0.5, 0.7, 2.0], 1, 0], soft: [[0.3, 0.3, 0, 0], 4, 0.6], snow: [[0.2, 0, 0, 0], 4, 1], marble: [[0.8, 0.4, 0.4, 0], 0, 0.5], scan: [[0.4, 0.2, 0, 0], 4, 0],
};
const KIND = {};
for (const [k, names] of Object.entries({ masonry: 'brick brick2 stone sandstone rubble cobble block siding roof clay', cast: 'concrete slab tarmac', earth: 'asphalt cliff rock strata desert gravel badland sand grass lawn stubble meadow dirt bark palm',
  wood: 'wood oak panel ply planks deck raw floor boards parquet', paint: 'plaster stucco paper peel ceiling', metal: 'metal iron shutter', polished: 'lino tile walltile terrazzo', soft: 'cloth wool velvet carpet rug leather', snow: 'snow', marble: 'marble' }))
  for (const n of names.split(' ')) KIND[n] = k;
const UNSURFACED = new Set(['glow', 'lamp', 'pane', 'win', 'section', 'advert', 'facade', 'clear', 'glass', 'leaf', 'banner', 'tent', 'canvas', 'pool', 'crag']);
// Surfaces that carry edge and shell data for relief and wear.
export const surfaced = n => !!settings.wear && !UNSURFACED.has(n);

// Surfaces authored as neutral so a tint gives the colour asked for.
const NEUTRAL = new Set(['plaster', 'stucco', 'siding', 'cloth', 'wool', 'velvet', 'leather', 'carpet', 'ceiling', 'shutter', 'concrete']);

// Each zone: box min/max in xy, lamp position and reach, lamp colour, fill colour and how much daylight gets in.
export const zoneU = {
  uZn: { value: 0 }, uZb: { value: Array.from({ length: ZONES }, () => new THREE.Vector4()) },
  uZl: { value: Array.from({ length: ZONES }, () => new THREE.Vector4()) },
  uZc: { value: Array.from({ length: ZONES }, () => new THREE.Vector4()) },
  uZf: { value: Array.from({ length: ZONES }, () => new THREE.Vector4()) },
};
export const ZONE_GLSL = `
uniform int uZn; uniform vec4 uZb[${ZONES}]; uniform vec4 uZl[${ZONES}]; uniform vec4 uZc[${ZONES}]; uniform vec4 uZf[${ZONES}];
// Returns the light a surface at w with normal n receives from its zone; day is the share of daylight left.
vec3 zoneLight(vec3 w, vec3 n, out float day, out float inside) {
  day = 1.; inside = 0.;
  for (int i = 0; i < ${ZONES}; i++) {
    if (i >= uZn) break;
    vec4 b = uZb[i];
    if (w.x < b.x || w.x > b.z || w.y < b.y || w.y > b.w) continue;
    vec4 l = uZl[i];
    // lamps repeat along a long room
    float span = uZc[i].w;
    float lx = span > 0. ? l.x + floor((w.x - l.x) / span + .5) * span : l.x;
    lx = clamp(lx, b.x + .3, b.z - .3);
    vec3 d = vec3(lx, l.y, l.z) - w; float dist = length(d); d /= max(dist, .01);
    float fall = 1. / (1. + dist * dist / (l.w * l.w));
    float lam = clamp(dot(n, d) * .75 + .25, 0., 1.);
    vec2 e = min(w.xy - b.xy, b.zw - w.xy);
    float edge = mix(.55, 1., smoothstep(0., 1.1, min(e.x, e.y) + (abs(n.z) > .7 ? 0. : .6)));
    day = uZf[i].w; inside = 1.;
    // lamplight thrown back up off the floor, warmed by it
    float up = clamp((w.y - b.y) / max(b.w - b.y, 1.), 0., 1.);
    vec3 bounce = uZc[i].rgb * vec3(1., .82, .66) * .16 * clamp(.6 - n.y * .6, 0., 1.) * (1. - up * .6);
    return (uZf[i].rgb * (.75 + .25 * n.y) + uZc[i].rgb * fall * lam + bounce) * edge;
  }
  return vec3(0.);
}
`;
export function setZones(list) {
  zoneU.uZn.value = Math.min(ZONES, list.length);
  list.slice(0, ZONES).forEach((z, i) => {
    zoneU.uZb.value[i].set(z.x0, z.y0, z.x1, z.y1);
    zoneU.uZl.value[i].set(z.lx, z.ly, z.lz, z.reach);
    zoneU.uZc.value[i].set(z.c.r, z.c.g, z.c.b, z.span || 0);
    zoneU.uZf.value[i].set(z.f.r, z.f.g, z.f.b, z.day);
  });
}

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
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; varying vec3 vWN; uniform float uSnow; uniform float uBake; uniform vec3 uLoose; uniform float uFlick; uniform vec3 uAmb; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC;';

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
    Object.assign(sh.uniforms, U, zoneU, o.uniforms || {});
    const W = !!o.wear, pom = W && !!o.pom;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (W ? SHELL_VHEAD : '') + (o.baked ? 'attribute vec3 bake; varying vec3 vBake;' : '') + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;' + (o.baked ? 'vBake = bake;' : '') + '\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (W ? SHELL_VBEGIN : '') + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vW = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.noZone ? '' : ZONE_GLSL) + (W ? WEAR_FHEAD : '') + (pom ? POM_FHEAD : '') + (o.baked ? 'varying vec3 vBake;' : '') + (o.see ? 'uniform vec4 uSee;' : '') + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.see ? SEE : '') + (pom ? POM_MAP : o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (W ? wearColor(pom ? 'pomUv' : 'vMapUv', ZONES) : '') + (o.color || ''))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (W ? WEAR_METAL : ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = ${pom ? 'textureGrad(normalMap, pomUv, pomDx, pomDy)' : 'texture2D(normalMap, vNormalMapUv)'}.xyz;
        #endif
        float roughnessFactor = roughness * nT.b;
        ${W ? WEAR_ROUGH : ''}
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, ${o.noZone ? '.62' : '.3'}, uWet * ${o.noZone ? '.5' : '.6'} * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif` + (W ? WEAR_NORMAL : ''))
      .replace('#include <aomap_fragment>', (pom ? POM_LIGHT : '') + (W ? WEAR_LIGHT : '') + (o.noZone ? '' : `{ float zDay, zIn; vec3 zN = inverseTransformDirection(normal, viewMatrix);
        vec3 zL = zoneLight(vW + normalize(vWN) * .04, zN, zDay, zIn);
        if (zIn > 0.) {
          reflectedLight.directDiffuse *= zDay; reflectedLight.directSpecular *= zDay;
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * zDay + diffuseColor.rgb * zL;
          reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * zDay + zL * material.specularColor * (1. - roughnessFactor) * 1.5;
          #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect *= zDay; clearcoatSpecularIndirect = clearcoatSpecularIndirect * zDay + zL * .04;
          #endif
        } }`) + (o.baked ? `reflectedLight.indirectDiffuse = diffuseColor.rgb * vBake * uBake * mix(1., uFlick, smoothstep(.0, .5, vBake.r - vBake.b));
        reflectedLight.indirectSpecular *= clamp(dot(vBake, vec3(.33)) * 1.5, 0., 1.5);` : `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);`) + `
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key + (o.wear ? 'W' : '') + (o.pom ? 'P' : '');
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
  diffuseColor.rgb *= .9 + .2*w1;
  diffuseColor.rgb *= .95 + .1*w2;
  diffuseColor.rgb *= 1. - uWet*.35;
}`;
// Snow settles on anything that faces the sky, outside rooms.
const SNOW = `float snowK = 0.;
if (uSnow > 0.) {
  float sn = texture2D(uNoise, vW.xz*.35 + vW.y*.2).r*.6 + texture2D(uNoise, vW.xz*1.7+vW.y).b*.4;
  snowK = smoothstep(.0, .25, normalize(vWN).y - (1.05 - uSnow*.75) + (sn-.5)*.5);
  for (int i = 0; i < ${ZONES}; i++) { if (i >= uZn) break; vec4 b = uZb[i]; if (vW.x > b.x && vW.x < b.z && vW.y > b.y - .1 && vW.y < b.w) snowK = 0.; }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82,.86,.92)*(.92+.12*sn), snowK);
}`;
const SNOWR = 'roughnessFactor = mix(roughnessFactor, .75, snowK);';
const NOSNOW = 'float snowK = 0.;';

// A blank map, so that untextured surfaces still carry texture coordinates for wear.
let blank;
const white1 = () => { if (!blank) { blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true; } return blank; };
async function worn(name, kind, o = {}) {
  if (!surfaced(name)) return o;
  const [w, k, sss] = KINDS[kind], tile = TILES[name] || 2, depth = RELIEF[name] || 0;
  const [tWear, tH] = await Promise.all([tex('tex/wear.webp', { srgb: false }), depth ? tex(`tex/${name}_h.webp`, { srgb: false }) : null]);
  return { ...o, wear: true, pom: !!tH, uniforms: { ...o.uniforms, tWear: { value: tWear }, uWear: { value: new THREE.Vector4(...w) }, uWear2: { value: new THREE.Vector4(tile, k, sss, 0) },
    ...(tH && { tH: { value: tH }, uRelief: { value: new THREE.Vector2(depth / tile, tH.image.width) } }) } };
}

async function make(name, baked) {
  const base = { vertexColors: true }, K = baked ? 'B' : '', snow = baked ? NOSNOW : SNOW;
  const P = (m, key, o = {}) => patch(m, key + K, { ...o, baked });
  const S = async (m, key, kind, o) => { if (surfaced(name) && !m.map) m.map = white1(); return P(m, key, await worn(name, kind, o)); };
  if (name === 'crag') {
    // Far mesas and ranges: layered desert rock.
    const [map, nmap] = await Promise.all([tex('tex/cliff.webp'), tex('tex/cliff_n.webp', { srgb: false })]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, roughness: 0.9 });
    return P(mat, 'crag', {
      noZone: true, uniforms: { tCrag: { value: nmap } }, fhead: 'uniform sampler2D tCrag;',
      map: `vec3 iw = normalize(vWN); vec3 tw = pow(abs(iw), vec3(3.)); tw /= tw.x + tw.y + tw.z; float sc = .02;
        vec3 rc = texture2D(map, vW.zy * sc).rgb * tw.x + texture2D(map, vW.xz * sc).rgb * tw.y + texture2D(map, vW.xy * sc).rgb * tw.z;
        vec3 rx_ = texture2D(tCrag, vW.zy * sc).xyz, rz_ = texture2D(tCrag, vW.xy * sc).xyz;
        float g = texture2D(uNoise, vW.xz * .004 + vW.y * .002).r;
        float band = .85 + .3 * texture2D(uNoise, vec2(vW.y * .01 + g * .2, .3)).g;
        diffuseColor.rgb = rc * 1.8 * band;`,
      normal: `{ vec2 bx = (rx_.xy * 2. - 1.) * tw.x, bz = (rz_.xy * 2. - 1.) * tw.z;
        normal = normalize((viewMatrix * vec4(normalize(iw + (vec3(0., bx.y, bx.x) + vec3(bz.x, bz.y, 0.)) * 1.2), 0.)).xyz); }`,
    });
  }
  if (isTex(name)) {
    const [r, m, n] = SURF[name] || [1, 0, 1];
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`), settings.detail || settings.wear ? tex(`tex/${name}_n.webp`, { srgb: false }) : null]);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const a = ALBEDO[name], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1;
    const white = name === 'snow', scan = name.startsWith('scan');
    const k = white ? 0.8 / l : scan ? 1.25 : NEUTRAL.has(name) ? 0.62 / l : Math.min(2.6, Math.max(0.8, Math.sqrt(0.2 / l)));
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: r * (nmap ? 1 : 0.8), metalness: m, normalScale: new THREE.Vector2(n, n) });
    mat.color.setScalar(k);
    const see = name === 'bark' || name === 'palm';
    return S(mat, white ? 'snowsurf' : see ? 'wild' : scan ? 'scan' : 'surf', scan ? 'scan' : KIND[name] || 'stone', white ? { color: NOSNOW, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1,.16,.25);' }
      : { see, color: (scan ? '' : WEATHER) + snow, rough: SNOWR, light: baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;' });
  }
  switch (name) {
    case 'glow': {
      const mat = new THREE.MeshBasicMaterial({ ...base, name });
      mat.onBeforeCompile = sh => { sh.uniforms.uGlow = U.uGlow; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 4. * uGlow;'); };
      mat.customProgramCacheKey = () => 'glow';
      return mat;
    }
    case 'lamp': {
      // Softer emitters: screens, lit windows, signs. Brightness follows the tint.
      const mat = new THREE.MeshBasicMaterial({ ...base, name });
      mat.onBeforeCompile = sh => { sh.uniforms.uGlow = U.uGlow; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 1.6 * uGlow;'); };
      mat.customProgramCacheKey = () => 'lamp';
      return mat;
    }
    case 'pane': {
      // A window seen from inside. uv runs 0..1 across the opening; the tint picks the view: r seed, g kind.
      noiseTexture();
      const mat = new THREE.MeshBasicMaterial({ ...base, side: THREE.DoubleSide });
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vU;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz; vU = uv;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vU; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uPaneSky, uPaneLow; uniform vec4 uPane;')
          .replace('#include <color_fragment>', `
            vec3 vd = normalize(vW - cameraPosition);
            float h = vd.x / max(abs(vd.z), .25) * .6 + vW.x * .04 + uPane.y * uTime, el = vd.y * 1.4 + (vU.y - .5) * .25 + .12;
            float kind = uPane.x, night = uPane.z;
            vec3 sky = mix(uPaneLow, uPaneSky, smoothstep(-.05, .5, el));
            sky *= .85 + .3 * texture2D(uNoise, vec2(h * .3 + uTime * .004, el * .8)).r;
            vec3 c = sky;
            float ridge = .04 + (texture2D(uNoise, vec2(h * .25, .3)).g - .5) * .4;
            if (kind < .5) { // town
              c = mix(c, uPaneLow * .6, smoothstep(.01, -.01, el - ridge) * .6);
              float cell = floor(h * 7.); float roof = -.02 + fract(sin(cell * 91.7) * 437.5) * .3;
              vec3 town = mix(uPaneLow * .35, vec3(.02, .02, .03), night) * (.7 + .6 * fract(sin(cell * 7.1) * 91.3));
              vec2 lit = vec2(h * 50., el * 50.); float win = step(.7, fract(sin(dot(floor(lit), vec2(12.9, 78.2))) * 437.5)) * step(.35, fract(lit.x)) * step(.35, fract(lit.y));
              town += vec3(1., .6, .25) * win * night * 1.2;
              c = mix(c, town, smoothstep(.004, -.004, el - roof));
            } else if (kind < 1.5) { // trees and fields
              float tr = .08 + (texture2D(uNoise, vec2(h * .8, .6)).r - .4) * .7 + (texture2D(uNoise, vec2(h * 5., .2)).b - .5) * .08;
              vec3 g = uPaneLow * vec3(.22, .3, .16) * (.6 + .8 * texture2D(uNoise, vec2(h, el) * 3.).g);
              c = mix(c, g, smoothstep(.01, -.01, el - tr));
            } else if (kind < 2.5) { // desert
              float mesa = min(.16, max(.0, (texture2D(uNoise, vec2(h * .4, .8)).r - .42) * 1.6));
              c = mix(c, uPaneLow * vec3(.6, .38, .25) * (.8 + .3 * sin(el * 120.)), smoothstep(.005, -.005, el - mesa));
              c = mix(c, uPaneLow * vec3(.5, .35, .22), smoothstep(.0, -.01, el));
            } else if (kind < 3.5) { // sea
              c = mix(c, uPaneSky * vec3(.3, .5, .6) * (.8 + .5 * texture2D(uNoise, vec2(h * 2., el * 20. + uTime * .05)).g), smoothstep(.004, -.004, el));
            } else { // airfield
              c = mix(c, uPaneLow * .4, smoothstep(.005, -.005, el - ridge * .4));
              c = mix(c, uPaneLow * .45 + vec3(.3, .5, 1.) * night * step(.9, fract(h * 30.)) * smoothstep(.01, 0., abs(el + .03)) * 3., smoothstep(.0, -.01, el));
            }
            vec2 e2 = min(vU, 1. - vU);
            c *= .75 + .25 * smoothstep(0., .12, min(e2.x, e2.y));
            diffuseColor.rgb = c * uPane.w;`);
      };
      mat.customProgramCacheKey = () => 'pane';
      return mat;
    }
    case 'win': {
      // A window seen from the street, with a shallow room behind the glass. A dark tint is an unlit room;
      // u shifted by 2 marks a shopfront, which stays lit by day; each further 4 picks another room.
      const mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.12, metalness: 0.2, side: THREE.DoubleSide });
      return P(mat, 'win', {
        noZone: true, vhead: 'varying vec2 vWU;', vbegin: 'vWU = uv;',
        fhead: 'varying vec2 vWU; uniform float uNight; uniform vec3 uPaneSky; uniform vec3 uPaneLow; float wh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
        color: `float cell = floor((vWU.x + .5) / 2.); float shop = mod(cell, 2.); vec2 q = vec2(vWU.x - cell * 2., vWU.y);
          float sd = wh(vec2(cell, floor(vW.z * .2))); vec3 vd = normalize(vW - cameraPosition);
          vec3 wn_ = normalize(vWN); vec3 tg = normalize(cross(vec3(0., 1., 0.), wn_) + 1e-5);
          vec2 par = vec2(dot(vd, tg), vd.y) / max(abs(dot(vd, wn_)), .3);
          float lit = step(.05, dot(vColor.rgb, vec3(.33)));
          vec3 lampC = mix(vec3(.5, .45, .4), vColor.rgb * 1.6, lit);
          // back wall, floor and ceiling of the room behind
          vec2 b = (q - .5) * 1.5 + par * vec2(mix(.5, .18, shop), .4) + .5;
          vec3 room = lampC * (.55 + .45 * smoothstep(1.2, .2, length(b - vec2(.5, .8))));
          float fl = step(b.y, 0.), ce = step(1., b.y), sw = max(step(b.x, 0.), step(1., b.x));
          room *= mix(1., .45, fl) * mix(1., 1.15, ce) * mix(1., .7, sw);
          if (shop > .5) {
            vec2 g = vec2(b.x * 16., b.y * 3.); float shelf = smoothstep(.0, .12, fract(g.y));
            float id = wh(floor(g) + sd), item = step(.3, id) * step(fract(g.y), .45 + .35 * wh(floor(g) * 1.7)) * step(.2, fract(g.x)) * step(fract(g.x), .85);
            vec3 ic = .6 + .3 * cos(6.283 * (wh(floor(g) + 3.) * .5 + sd + vec3(0., .2, .4)));
            room *= .35 + .65 * smoothstep(0., 1., b.y);
            room = mix(room, room * ic * 1.3, item * shelf * (1. - fl) * (1. - ce) * (1. - sw));
            room *= .6 + .4 * shelf;
            vec2 f2 = q + par * vec2(.04, .1); float col = floor(f2.x * 7.);
            float disp = step(f2.y, .12 + .25 * wh(vec2(col, sd))) * step(.15, fract(f2.x * 7.));
            room = mix(room, room * .2, disp * .85);
            room += lampC * .8 * step(.6, fract(b.x * 4.)) * step(.95, b.y) * step(b.y, 1.1);
                    } else {
            room *= mix(.4, 1., step(.28 + .2 * sd, b.y + step(.6, fract(b.x + sd)) ));
            float cur = step(min(q.x, 1. - q.x), .1 + .2 * fract(sd * 7.));
            float blind = step(1. - fract(sd * 13.) * .5, q.y) * step(.5, fract(sd * 3.));
            room = mix(room, lampC * (.5 + .15 * sin(q.x * 60.)), cur * .85);
            room = mix(room, lampC * (.6 + .2 * step(.5, fract(q.y * 24.))), blind);
          }
          float on = mix(lit * smoothstep(.15, .7, uNight), .3 + .8 * uNight, shop);
          vec3 glowIn = room * (on * 1.5 + .12 * (1. - uNight) * dot(uPaneLow, vec3(.33)));
          diffuseColor.rgb = vec3(.02, .025, .03);`,
        light: `vec3 rf = reflect(vd, wn_); float fr = .12 + .6 * pow(1. - abs(dot(vd, wn_)), 4.);
          vec3 skyR = mix(uPaneLow, uPaneSky, smoothstep(-.1, .5, rf.y + q.y * .3));
          reflectedLight.indirectDiffuse += glowIn + skyR * fr * (.7 + .5 * texture2D(uNoise, vW.xy * .15).r) * (1. - uNight * .7);`,
      });
    }
    case 'section': {
      // Earth cut through in front of an opened building, fading to black below.
      const [map, nmap] = await Promise.all([tex('tex/dirt.webp'), settings.detail || settings.wear ? tex('tex/dirt_n.webp', { srgb: false }) : null]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: 1 });
      return P(mat, 'section', { noZone: true, fhead: 'uniform vec4 uPane;',
        light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uPane.w * .9; reflectedLight.directDiffuse *= .3; reflectedLight.directSpecular *= .3;',
        out: 'outgoingLight *= (.15 + 1.4 * exp(min(vW.y, 0.) * .45)) * mix(.3, 1., smoothstep(-.1, -.14, vW.y));' });
    }
    case 'advert': {
      // A lit hoarding: drifting bands of colour around a glowing disc.
      noiseTexture();
      const mat = new THREE.MeshBasicMaterial({ ...base, side: THREE.DoubleSide });
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;').replace('#include <project_vertex>', '#include <project_vertex>\nvU = uv;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; uniform float uTime; uniform sampler2D uNoise; uniform float uNight;')
          .replace('#include <color_fragment>', `vec3 c = vColor.rgb; float sd = fract(c.r * 7.1 + c.g * 3.3 + c.b * 5.7);
            vec2 p = (vU - .5) * vec2(1.5, 1.); float t = uTime * (.2 + sd * .3);
            vec3 o = c.gbr * .8 + .05;
            vec3 col = mix(c * .25, c, vU.y);
            float k = floor(sd * 3.);
            if (k < 1.) { float r = length(p - vec2(.3, 0.)); col = mix(col, vec3(1., .9, .7), smoothstep(.3, .28, r)); col += o * .5 * step(.5, fract(r * 6. - t)); }
            else if (k < 2.) { col = mix(c * .3, o, step(.5, fract((p.x + p.y) * 3. + t))); col = mix(col, vec3(1.), step(abs(p.y), .12) * step(.3, fract(p.x * 8.))); }
            else { float n = texture2D(uNoise, vU * .4 + vec2(t * .1, sd)).r; col = mix(c * .2, mix(c, vec3(1.), .5), smoothstep(.35, .7, n)); }
            col *= .85 + .15 * step(.5, fract(vU.y * 60.));
            diffuseColor.rgb = col * (.5 + 1.1 * uNight);`);
      };
      mat.customProgramCacheKey = () => 'advert';
      return mat;
    }
    case 'facade': {
      // Distant towers: a grid of windows, some lit after dark. uv in metres / 4.
      noiseTexture();
      const mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.6 });
      return P(mat, 'facade', {
        noZone: true, vhead: 'varying vec2 vFU;', vbegin: 'vFU = uv;', fhead: 'varying vec2 vFU; uniform float uNight;',
        color: `vec2 g = vFU * vec2(1.6, 1.15); vec2 id = floor(g); vec2 q = fract(g);
          float seed = fract(sin(dot(id + floor(vW.xz * .05), vec2(12.9898, 78.233))) * 43758.5453);
          float win = step(.18, q.x) * step(q.x, .82) * step(.25, q.y) * step(q.y, .8) * step(abs(vWN.y), .5);
          float aa = clamp(fwidth(g.x) * 1.5, 0., 1.); win = mix(win, .35 * step(abs(vWN.y), .5), aa);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05, .06, .08), win);`,
        rough: 'roughnessFactor = mix(.8, .15, win);',
        light: `float on = step(.62, seed) * (.4 + seed); on = mix(on, .28, aa);
          vec3 wc = mix(vec3(1., .62, .3), vec3(.7, .8, 1.), step(.9, fract(seed * 7.)));
          reflectedLight.indirectDiffuse += wc * on * win * uNight * 1.6;`,
      });
    }
    case 'clear': return new THREE.MeshStandardMaterial({ ...base, color: 0xffffff, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.22, depthWrite: false });
    case 'glass': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.8, envMapIntensity: 1.4 });
    case 'gloss': return S(settings.detail ? new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.38, metalness: 0.1, clearcoat: 0.7, clearcoatRoughness: 0.12 }) : new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 0.1 }), 'gloss', 'enamel', { color: snow, rough: SNOWR });
    case 'steel': return S(new THREE.MeshStandardMaterial({ ...base, roughness: 0.36, metalness: 1 }), 'steel', 'sheet', {
      color: snow, rough: "roughnessFactor += (texture2D(uNoise, vW.xy*1.7+vW.z).r-.5)*.3;" + SNOWR });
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
          float thru = saturate(-dot(normal, uSunV) * .6 + .4);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1, 1.15, .7) * uSunC * (back*.35 + thru*.08 + .03); }`,
      });
    }
    case 'banner': case 'tent': {
      const map = await tex('tex/wool.webp');
      const mat = new THREE.MeshStandardMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.9 });
      mat.color.setScalar(2.2);
      return P(mat, name, name === 'banner' ? {
        vbegin: 'transformed += normal * (sin(uTime*3.1 + position.x*1.3 + position.y*1.1 + position.z*.9) * .07 + sin(uTime*5.3+position.y*3.)*.02) * uWind;',
        light: 'reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * (.3 * saturate(dot(-normal, uSunV)) + .2 * pow(saturate(dot(-normalize(vViewPosition), uSunV)), 4.));',
      } : { light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * .4; reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * .25 * saturate(dot(-normal, uSunV));' });
    }
    case 'canvas': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.6 }), 'canvas', {
      // an impressionist landscape in dabs of colour
      vhead: 'varying vec2 vPU;', vbegin: 'vPU = uv;', fhead: 'varying vec2 vPU;',
      color: `vec2 p = vPU; float sd = fract(vColor.r*7.31 + vColor.g*3.17 + vColor.b*1.3);
        vec2 dab = floor(p * vec2(46., 60.) + texture2D(uNoise, p).rg * 3.);
        float j = fract(sin(dot(dab, vec2(12.9, 78.2))) * 437.5);
        vec2 q = p + (j - .5) * .03;
        vec3 sky = mix(vec3(.75,.6,.45), vec3(.25,.4,.7), smoothstep(.4, 1., q.y));
        vec3 c = sky;
        float hill = .5 + (texture2D(uNoise, vec2(q.x*.4+sd, sd)).r - .5) * .6;
        c = mix(c, mix(vec3(.2,.3,.12), vec3(.45,.4,.15), sd), step(q.y, hill));
        float tree = texture2D(uNoise, vec2(q.x*.9+sd*3., .4)).g;
        c = mix(c, vec3(.08,.16,.08), step(q.y, hill + max(0., tree-.5)*1.4) * step(hill-.05, q.y));
        float water = step(q.y, .28 + sd*.1) * step(.4, sd);
        c = mix(c, sky * vec3(.6,.7,.8), water);
        c = mix(c, vec3(.8,.5,.2), step(.93, j) * .6);
        c *= .8 + .4 * j;
        diffuseColor.rgb = c * mix(vec3(1.), vColor.rgb * 1.6, .35);` });
    case 'pool': return P(new THREE.MeshStandardMaterial({ ...base, color: 0x020508, roughness: 0.12 }), 'pool', {
      normal: '{ vec2 w = texture2D(uNoise, vW.xz*.8+uTime*.05).rg-.5; normal = normalize(normal+vec3(w*.25,0.)); }',
      light: 'reflectedLight.indirectSpecular *= .25; reflectedLight.directSpecular *= .5;' });
    default: return S(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', 'paint', {
      color: 'diffuseColor.rgb *= .88 + .24*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' + snow, rough: SNOWR });
  }
}
