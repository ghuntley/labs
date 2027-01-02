// Material families for the act's geometry. Each family maps onto one shared library material of the
// renderer; vertex colours carry tint and baked occlusion, so a whole stage needs few draw calls.
import * as THREE from '../../../vendor/three.module.min.js';

const DIR = 'assets/arrival/tex/';
// family: [library id, metres per UV unit in the baked files, gain, params]
// `gain` scales vertex colours to the albedo the colours were authored for.
export const FAM = {
  ashlar: ['stone_castle', 3, 0.72, { grime: 0.2 }], lime: ['tile_floor', 3, 0.8, { rough: 0.75, pom: 0.008, grime: 0.15, wear: 0.2, scale: 1.6 }], pave: ['cobble', 3, 0.7, { scale: 0.8, macro: 0.4, grime: 0.2 }], rubble: ['stone_wall', 2.6, 0.68], castle: ['stone_dark', 3, 0.68, { scale: 1.1 }],
  sandstone: ['sandstone', 3, 0.72], mossy: ['stone_mossy', 2.2, 0.7],
  brick: ['brick', 2, 0.68], cobble: ['cobble', 3, 0.68, { scale: 1.2 }], flag: ['flagstone', 3, 0.68], tile: ['tile_floor', 2.4, 0.72],
  plaster: ['plaster', 3, 0.8, { grime: 0.2, wear: 0.25 }], stucco: ['stucco', 2.5, 0.76], daub: ['plaster_rough', 2.5, 0.72],
  roof: ['roof_tile', 2.5, 0.68], slate: ['roof_slate', 2.5, 0.68], shingle: ['roof_shingle', 2.5, 0.68], thatch: ['thatch', 2, 0.68],
  planks: ['wood_floor', 2.4, 0.68], boards: ['wood_worn', 2.4, 0.68], rough: ['wood_rough', 1.5, 0.68], wood: ['wood_light', 1.2, 0.72, { grime: 0.2, rough: 0.5 }],
  parquet: ['wood_parquet', 2.5, 0.72], bark: ['bark', 2, 0.66, { moss: 0.15 }], palebark: ['bark_pale', 1.6, 0.75], wicker: ['wicker', 0.6, 0.7],
  grass: ['grass', 3, 0.66], dirt: ['dirt', 3, 0.68], mud: ['mud', 3, 0.66], sand: ['sand', 3, 0.74], snow: ['snow', 4, 0.85], moss: ['moss', 2, 0.68],
  hay: ['hay', 1.5, 0.7], gravel: ['gravel', 2, 0.68], scorched: ['scorched', 3, 0.68],
  rock: ['rock', 4, 0.68], cliff: ['rock', 8, 0.68, { scale: 2 }], basalt: ['rock_volcanic', 4, 0.7], mossrock: ['rock_mossy', 4, 0.7],
  marble: ['marble', 2.5, 0.85, { seam: 0 }], ice: ['ice', 3, 0.8],
  cloth: ['velvet', 0.8, 0.74], brocade: ['curtain', 1, 0.74, { accent: '#ffffff', accentMix: 0.6 }], fabric: ['linen', 0.5, 0.8, { scale: 1.4 }], wool: ['fabric', 0.5, 0.74],
  carpet: ['carpet', 1.2, 0.72], leather: ['leather', 0.6, 0.72], rope: ['rope', 0.3, 0.7],
  metal: ['iron', 1, 1.1, { rough: 0.45, metal: 0.8 }], rust: ['iron_rust', 1.2, 0.75], gold: ['gold', 1, 1.05, { rough: 0.3, wear: 0.3 }], steel: ['steel', 1, 1], copper: ['copper', 1, 1],
  paint: ['paint', 2, 0.9, { wear: 0.25, grime: 0.12, rough: 0.55 }], gloss: ['ceramic', 2, 0.9, { rough: 0.22 }], icing: ['icing', 1, 0.9], cake: ['gingerbread', 1, 0.7],
  petal: ['paint', 2, 0.92, { wear: 0, grime: 0, rough: 0.5, sss: 0.5, normal: 0.15, macro: 0, pom: 0 }], candy: ['candy', 0.5, 0.9], wax: ['wax', 0.5, 0.9], bone: ['bone', 0.6, 0.85],
  damask: ['wallpaper', 1.2, 0.72, { accent: '#ffffff', accentMix: 0.6 }], leaf: ['foliage', 1.5, 0.7], paper: ['parchment', 1, 0.9, { grime: 0.05 }],
  stained: ['glass_stained', 2, 1], lava: ['lava', 4, 1],
  trim: ['plaster', 3, 0.8, { grime: 0.1, wear: 0.15, normal: 0.5, macro: 0.25 }], silk: ['silk', 0.8, 0.8], darkwood: ['wood_dark', 1.2, 0.75, { grime: 0.15 }],
  painted: ['wood_painted', 1.2, 0.78, { wear: 0.3 }], brass: ['brass', 1, 1.05], silver: ['silver', 1, 1],
  food: ['icing', 0.5, 0.9, { rough: 0.38, sss: 0.6, wear: 0, grime: 0 }],
  glaze: ['candy', 0.5, 0.9, { rough: 0.28, sss: 0.5, macro: 0.5, scale: 0.3 }], crust: ['gingerbread', 0.4, 0.8, { rough: 0.6, sss: 0.4, pom: 0.004, wear: 0, grime: 0 }],
  pewter: ['steel', 1, 1.05, { rough: 0.38, metal: 0.85, grime: 0.2 }], iron: ['iron', 1, 1.1, { rough: 0.6, metal: 0.7, grime: 0.5 }],
  honed: ['marble', 2.5, 0.85, { seam: 0, rough: 0.55, normal: 0.8, grime: 0.15, wear: 0.15 }],
  soot: ['brick', 2, 0.6, { grime: 0.8 }], ash: ['scorched', 2, 0.7], earth: ['plaster_rough', 2, 0.7, { grime: 0.4, moss: 0.12 }], loam: ['forest_floor', 3, 0.7],
  weave: ['fabric', 1, 0.74, { scale: 3, normal: 1.6, sss: 0.15 }], plush: ['velvet', 1, 0.8, { scale: 1.5, normal: 1.5 }], fur: ['carpet', 0.5, 0.8, { pom: 0, sss: 0.3 }],
  hide: ['leather', 0.6, 0.78, { scale: 2.2, normal: 1.8, rough: 0.55 }], satin: ['silk', 0.8, 0.8, { rough: 0.45 }],
};
// Families painted for this act: [kind, pom, roughness, metres per repeat for runtime geometry, gain, hints]
const OWN = { rug: ['cloth', 0.004, 1], check: ['stone', 0.004, 1],
  masonry: ['stone', 0.012, 1, 4, 1.0, { grime: 0.1, wear: 0.1, macro: 0.25 }], setts: ['stone', 0.02, 1, 3.6, 1.05, { grime: 0.1, wear: 0.05, macro: 0.4 }],
  slabs: ['stone', 0.01, 1, 4, 1.05, { grime: 0.08, wear: 0.05, macro: 0.25 }], scales: ['stone', 0.03, 1, 3, 1.15, { grime: 0.1, wear: 0.1, macro: 0.4 }],
  walnut: ['wood', 0, 1, 1.6, 1.3, { grime: 0.05, wear: 0.15, macro: 0.15, coat: 0.3 }],
  fieldstone: ['stone', 0.04, 1, 2.6, 1.15, { grime: 0.4, wear: 0.2, macro: 0.5, clip: false }], flags: ['stone', 0.025, 1, 3, 1.15, { grime: 0.3, wear: 0.1, macro: 0.5, clip: false }],
  panels: ['wood', 0.012, 1, 1.8, 1.3, { grime: 0.1, wear: 0.1, macro: 0.2, clip: false }], jacquard: ['cloth', 0, 1, 1.6, 1.2, { sheen: 0.6, sss: 0, grime: 0.05, wear: 0 }],
  papered: ['plaster', 0, 1, 1, 1.15, { grime: 0.05, wear: 0, macro: 0.1 }], inlay: ['stone', 0.003, 1, 1.6, 1.0, { grime: 0.05, wear: 0.05, macro: 0.15 }],
  carpets: ['cloth', 0.004, 1, 1, 1.15, { sss: 0, sheen: 0.4, grime: 0, wear: 0, macro: 0.1 }], patchwork: ['cloth', 0.006, 1, 1.6, 1.1, { sss: 0.1, grime: 0.05, wear: 0 }] };
const SPECIAL = new Set(['glow', 'glass', 'window', 'water', 'art', 'mirror', 'lamp', 'pane', 'cards', 'deco', 'atlas', 'prints', 'ember']);
// Families registered by other modules: name -> async () => material.
export const custom = {};
const LAZY = { cards: () => import('./flora.js') };

let R_ = null;
const cache = new Map(), texCache = new Map();
export const shared = { time: { value: 0 }, wind: { value: new THREE.Vector2(0.6, 0.2) }, glow: { value: 1 }, lit: { value: 0 } };

export function bind(R) { if (R_ !== R) { R_ = R; cache.clear(); } return R; }
export const renderer = () => R_;
// The full renderer exposes its hooks; the stand-in used before integration does not.
export const realGfx = () => !!R_?.extend;

export function tex(name, srgb = false, repeat = true) {
  const k = name + srgb + repeat;
  if (!texCache.has(k)) texCache.set(k, R_.assets.texture(DIR + name + '.webp', { srgb, repeat, flipY: false, aniso: R_.q.level >= 2 ? 8 : 2 }));
  return texCache.get(k);
}

// Library families want UVs in metres with V pointing up.
export const isLib = name => !OWN[name] && !SPECIAL.has(name);
export const tileOf = name => FAM[name]?.[1] || 1;
export const ownTile = name => OWN[name]?.[3] || 2;

export function shade(m, hints = {}) { Object.assign(m.userData, hints); try { return R_.shade(m, hints) || m; } catch (e) { console.warn('shade', e); return m; } }

// Chain an extra shader patch after whatever the renderer installed.
export function patch(m, key, fn) {
  const prev = m.onBeforeCompile, base = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); fn(sh); };
  m.customProgramCacheKey = () => base + '|' + key; return m;
}
// Add GLSL to a material through the renderer's hooks (plainly on the stand-in).
let serial = 0;
export function extend(m, code, uniforms = {}, hints = { lite: true }) {
  if (realGfx()) { if (!m.s2) R_.shade(m, hints); return R_.extend(m, code, uniforms); }
  return patch(m, 'x' + serial++, sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = (code.vpars || '') + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (code.vbegin || ''));
    sh.fragmentShader = (code.fpars || '') + '\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + (code.color || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (code.normal || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (code.emit || ''));
  });
}

function glowMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x000000, emissive: 0xffffff, roughness: 1 });
  m.userData.noshade = true;
  return patch(m, 'arrglow', sh => { sh.uniforms.uGlow = shared.glow; sh.fragmentShader = 'uniform float uGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb * 2.2 * uGlow;'); });
}

// Embers, lamp shades and lit glass: a soft glow that breathes, brighter face on.
function emberMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x000000, emissive: 0xffffff, roughness: 0.6 });
  m.userData.noshade = true;
  return patch(m, 'arrember', sh => {
    sh.uniforms.uGlow = shared.glow; sh.uniforms.uT = shared.time;
    sh.vertexShader = 'varying vec3 vEm;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEm = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = 'uniform float uGlow, uT; varying vec3 vEm;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float f = abs(dot(normalize(vNormal), normalize(vViewPosition))); float w = sin(uT * 7. + vEm.x * 9. + vEm.z * 5.) * sin(uT * 4.3 + vEm.y * 7.) * .5 + .5;
        float n = sin(vEm.x * 61. + sin(vEm.z * 47.) * 2.) * sin(vEm.y * 53. + vEm.z * 31.) * .5 + .5;
        totalEmissiveRadiance *= vColor.rgb * uGlow * (0.55 + 1.5 * f * f) * (0.82 + 0.3 * w) * (0.8 + 0.4 * n); }`);
  });
}

// Window panes and lamp glass that light up after dark. k 0 = daylight glass, 1 = lit. Each stage makes its own.
export function lampMat(k = 1, gain = 1.6) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.3 });
  const u = { value: new THREE.Vector2(k, gain) };
  extend(m, { fpars: 'uniform vec2 uLamp;', color: 'vec3 lampC = diffuseColor.rgb; diffuseColor.rgb = mix(vec3(0.05, 0.07, 0.1) + lampC * 0.06, lampC * 0.3, uLamp.x);', emit: realGfx() ? '{ float ln = texture2D(s2Noise, vS2W.xy * 0.21 + vS2W.z * 0.13).r; totalEmissiveRadiance += lampC * uLamp.x * uLamp.y * (0.45 + 1.1 * ln); }' : 'totalEmissiveRadiance += lampC * uLamp.x * uLamp.y;' }, { uLamp: u });
  m.userData.lamp = u; return m;
}

// Glazing with a room behind it. Each pane's UVs span its opening; vertex colour holds the room, the aspect and whether it is lit.
export async function paneMat(k = 0, gain = 1.4) {
  const map = await tex('rooms', true, false);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0 });
  m.name = 'arr_pane';
  const u = { value: new THREE.Vector2(k, gain) };
  if (!realGfx()) { m.color.set(0x403830); m.vertexColors = false; m.userData.lamp = u; return m; }
  extend(m, {
    vpars: 'varying vec2 vPane; varying vec3 vPaneN;',
    vbegin: `vPane = uv;
#ifdef USE_INSTANCING
vPaneN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#else
vPaneN = normalize(mat3(modelMatrix) * objectNormal);
#endif`,
    fpars: 'uniform sampler2D tRooms; uniform vec2 uPane; varying vec2 vPane; varying vec3 vPaneN;',
    color: `vec3 paneC; float paneLit;
    {
      float cell = floor(vColor.r * 16.); float asp = exp2(vColor.g * 4. - 2.); float b = vColor.b * 2.;
      paneLit = step(1., b); float seed = fract(b);
      vec3 N = normalize(vPaneN), T = normalize(cross(vec3(0., 1., 0.), N) + 1e-5), Bt = cross(N, T);
      vec3 V = normalize(vS2W - cameraPosition);
      vec3 d = vec3(dot(V, T), dot(V, Bt), max(-dot(V, N), 0.05));
      // The opening covers part of the room's front, which is a square.
      vec2 span = asp > 1. ? vec2(1., 1. / asp) : vec2(mix(asp, 1., 0.35), 1.); span *= cell > 9.5 ? 0.8 : 0.92;
      vec2 q = vec2(vPane.x, 1. - vPane.y) - 0.5;
      if (seed > 0.5) { q.x = -q.x; d.x = -d.x; }
      vec2 o = q * span * 2. + vec2(0., -0.12 * (1. - span.y));
      vec3 ro = vec3(o, 0.), rd = vec3(d.xy, d.z);
      vec3 inv = 1. / (rd + vec3(1e-5));
      vec3 tb = (vec3(sign(rd.xy), 2.) - ro) * inv;
      float t = min(min(tb.x, tb.y), tb.z);
      vec3 h = ro + rd * t;
      vec2 pr = h.xy / (1. + h.z * 0.5);
      vec2 cc = vec2(mod(cell, 4.), floor(cell / 4.));
      vec2 tuv = (cc + clamp(vec2(pr.x, -pr.y) * 0.5 + 0.5, 0.01, 0.99)) / 4.;
      vec2 gx = dFdx(vPane) * span * 0.25, gy = dFdy(vPane) * span * 0.25;
      paneC = textureGrad(tRooms, tuv, gx, gy).rgb * (0.8 + 0.4 * fract(seed * 7.3));
      diffuseColor.rgb = vec3(0.012, 0.014, 0.018);
    }`,
    rough: 'roughnessFactor = 0.06 + 0.1 * texture2D(s2Noise, vS2W.xy * 0.7 + vS2W.z * 0.7).g;',
    emit: `{
      float day = 1. - uPane.x; vec3 amb = s2Ambient * 1.1 + s2SunColor * 0.06;
      float on = uPane.x * mix(0.12, 1., paneLit);
      float shop = step(floor(vColor.r * 16.), 9.5);
      vec3 seen = paneC * (amb * mix(0.4, 0.6, shop) * day + vec3(1.0, 0.82, 0.62) * (mix(0.03, 0.12, shop) * day * paneLit + on * uPane.y) + 0.01);
      float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.);
      totalEmissiveRadiance += seen * (1. - fr * 0.8);
      s2RimK = 0.3;
    }`,
  }, { tRooms: { value: map }, uPane: u }, { lite: true, weather: false });
  m.userData.lamp = u; return m;
}

const hex = k => '#' + new THREE.Color(k, k, k).getHexString();

function libMat(name) {
  const [id, , gain, p = {}] = FAM[name] || [R_.hasMaterial?.(name) ? name : 'paint', 1, 0.75];
  if (!realGfx()) { const m = R_.material(id, { ...p, tint: hex(Math.min(1, gain)) }).clone(); m.vertexColors = true; return m; }
  const natural = id === 'glass_stained' || id === 'lava';
  let m = R_.material(id, { vertexColors: true, ...(natural ? {} : { tint: hex(Math.min(1, gain)) }), ...p });
  if (gain > 1) { m = R_.clone(m); m.color.multiplyScalar(gain); }
  return m;
}

export function family(name) {
  if (cache.has(name)) return cache.get(name);
  const p = (async () => {
    const low = R_.q.level === 0;
    if (name === 'glow') return glowMat();
    if (name === 'ember') return emberMat();
    if (name === 'prints') { const m = new THREE.MeshStandardMaterial({ map: await tex('prints', true, false), vertexColors: true, roughness: 0.7, color: new THREE.Color(0.85, 0.85, 0.85) }); m.name = 'arr_prints'; return shade(m, { grime: 0.05, wear: 0, macro: 0.1, noEdges: true }); }
    if (name === 'atlas') {
      const [map, nor, orm] = await Promise.all([tex('atlas_c', true, false), low ? null : tex('atlas_n', false, false), low ? null : tex('atlas_r', false, false)]);
      const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: nor ? 1 : 0.6, side: THREE.DoubleSide }); m.name = 'arr_atlas';
      if (nor) { m.normalMap = nor; m.roughnessMap = orm; m.metalnessMap = orm; m.metalness = 0.85; m.aoMap = orm; m.aoMapIntensity = 0.7; }
      return shade(m, { grime: 0.05, wear: 0, macro: 0, noEdges: true });
    }
    if (name === 'lamp') return lampMat(1);
    if (name === 'pane') return paneMat(0);
    if (name === 'glass') return new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.3, depthWrite: false });
    if (name === 'window') return shade(new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(2, 2.2, 2.6), roughness: 0.12, metalness: 0.6 }), { lite: true });
    if (name === 'mirror') return new THREE.MeshStandardMaterial({ color: 0xe4e8ea, roughness: 0.04, metalness: 1 });
    if (name === 'water') return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.85 });
    if (name === 'art') return shade(new THREE.MeshStandardMaterial({ map: await tex('art_c', true, false), vertexColors: true, roughness: 0.6 }), { lite: true });
    if (name === 'deco') {
      const m = new THREE.MeshStandardMaterial({ map: await tex('deco', true, false), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8, color: new THREE.Color(0.8, 0.8, 0.8) }); m.name = 'arr_deco';
      return extend(m, { vpars: 'uniform float uT; uniform vec2 uW;', vbegin: '{ float ph = position.x*0.7+position.y*0.8+position.z*0.6; transformed.xz += uW*sin(uT*1.8+ph)*0.05; }' }, { uT: shared.time, uW: shared.wind }, { lite: true, sss: 0.3, sheen: 0.5 });
    }
    if (OWN[name]) {
      const [kind, pom, rough, , gain = 1.2, hints] = OWN[name];
      const [map, nor, orm] = await Promise.all([tex(name + '_c', true), low ? null : tex(name + '_n'), low ? null : tex(name + '_r')]);
      const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, color: new THREE.Color(gain, gain, gain), roughness: rough });
      m.name = 'arr_' + name;
      if (nor && realGfx()) { m.normalMap = nor; m.roughnessMap = orm; m.aoMap = orm; m.aoMapIntensity = 0.8; }
      return shade(m, { kind, pom, grime: 0.1, wear: 0.1, ...hints });
    }
    if (LAZY[name] && !custom[name]) await LAZY[name]();
    if (custom[name]) return custom[name]();
    return libMat(name);
  })();
  cache.set(name, p); return p;
}

// A one-off standard material routed through the renderer's shading.
export function std(color, o = {}) {
  const { hints, ...rest } = o; const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...rest });
  return shade(m, hints || { lite: true });
}
export const glow = (color, k = 2, o = {}) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: k, roughness: 1, ...o });

// Library material of a fixed colour, for runtime geometry with metric UVs.
export function surface(name, color, o = {}) {
  return R_.material(FAM[name]?.[0] || name, { ...(color !== undefined && color !== null ? { tint: color } : {}), ...o });
}
