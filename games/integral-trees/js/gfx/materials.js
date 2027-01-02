// Shared PBR surfaces: albedo, normal and roughness maps (plus occlusion and metalness on metals),
// lit by the sun and by image-based light from the sky. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { ALBEDO } from './baked.js';
import { POM_HEAD, RELIEF } from './pom.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uBounce: { value: new THREE.Color(0.1, 0.08, 0.05) }, uRimC: { value: new THREE.Color(0.2, 0.2, 0.2) }, tGrime: { value: null }, uLeafNear: { value: new THREE.Vector2(1.5, 5) },
};
export const settings = { detail: true, pom: 0 };
// Shared by every relief material: y steps, z fade distance in metres, w self-shadowing.
export const POM = { value: new THREE.Vector4(0, 0, 80, 0) };
export const pomUniform = (depth, reach = 1) => ({ get value() { return this.v.set(depth, POM.value.y, POM.value.z * reach, POM.value.w); }, v: new THREE.Vector4() });

// roughness scale, metalness, normal strength, weathering
const SURF = {
  wood: [0.8, 0, 0.8, 0.4], metal: [0.85, 1, 0.7, 0.4], hull: [0.9, 1, 1, 0.5], rust: [0.9, 1, 1, 0.5], linen: [1, 0, 1, 0.2], leather: [0.8, 0, 1, 0.3],
  hide: [1, 0, 1, 0.3], flesh: [0.9, 0, 1, 0.4], chitin: [1, 0.1, 1, 0.3], knit: [1, 0, 1, 0.2], grass: [1, 0, 1, 0.8],
};
const DOUBLE = new Set(['linen']);
const ORM = new Set(['metal', 'hull', 'rust']);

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

const VHEAD = '#include <common>\nattribute float edge; varying float vEdge; varying vec3 vO; varying vec3 vW; varying float vAO; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = '#include <common>\nvarying float vEdge; varying vec3 vO; uniform vec3 uBounce, uRimC; uniform sampler2D tGrime; varying vec3 vW; varying float vAO; uniform float uTime; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC;';

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
const relief = [];
export function patch(mat, key, o = {}) {
  noiseTexture();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge; vO = position;\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        #endif
        vW = (modelMatrix * wp4).xyz;`);
    const pom = o.pom && settings.pom > 0;
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (pom ? POM_HEAD : '') + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.map || (pom ? `pomSurface(vMapUv, -vViewPosition, normalize(vNormal), uSunV);
        diffuseColor *= textureGrad(map, pomUv, pomDx, pomDy);` : '#include <map_fragment>')));
    if (pom && !o.map) f = f.replace('#include <metalnessmap_fragment>', `#ifdef USE_METALNESSMAP
        float metalnessFactor = metalness*textureGrad(metalnessMap, pomUv, pomDx, pomDy).b;
        #else
        float metalnessFactor = metalness;
        #endif
        ${o.metal || ''}`);
    else if (o.metal) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + o.metal);
    f = f
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = ${pom ? 'textureGrad(normalMap, pomUv, pomDx, pomDy)' : 'texture2D(normalMap, vNormalMapUv)'}.xyz;
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        roughnessFactor = clamp(roughnessFactor, .04, 1.);`)
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);
        ${pom ? 'reflectedLight.directDiffuse *= pomShade*mix(1., pomCav, .4); reflectedLight.directSpecular *= pomShade*pomCav; reflectedLight.indirectDiffuse *= pomCav; reflectedLight.indirectSpecular *= pomCav;' : ''}
        { // light bounced off the surroundings, and a rim that lifts silhouettes off the sky
          float away = saturate(.5 - .5*dot(normal, uSunV));
          reflectedLight.indirectDiffuse += diffuseColor.rgb*uBounce*away*vAO;
          float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.);
          reflectedLight.indirectSpecular += uRimC*rim*vAO*(.3 + .7*saturate(dot(normal, uSunV)*.5 + .5))*.5;
        }
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key + (o.pom && settings.pom > 0 ? '+pom' : '');
  if (o.pom !== undefined) relief.push(mat);
  return mat;
}

const cache = new Map();
const later = [];
/** Recompile every relief material, including those not on screen. */
export const refreshRelief = () => relief.forEach(m => { m.needsUpdate = true; });
export const deferDetail = f => later.push(f);
/** Fetch the normal and height maps skipped at the lowest quality. */
export const upgrade = () => (settings.detail ? Promise.all(later.splice(0).map(f => f().catch(() => {}))) : null);
// Variants of a surface: [texture, relief depth, reach]. Crags are the deep-cut skins of drifting rock.
const ALIAS = { crag: ['rock', 0.11, 2], crag2: ['lichen', 0.11, 2], canopy: ['canopy', 0.12, 2], canopydry: ['canopydry', 0.12, 2] };
export const isTex = n => n in ALBEDO || n in ALIAS;

export function material(name, held = false) {
  held = held && isTex(name); const k = held ? name + ':held' : name;
  if (!cache.has(k)) cache.set(k, make(name, held).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}

const WEATHER = `
  vec2 gq = vO.xy*.37 + vO.z*vec2(.23, .31);
  vec3 grime = texture2D(tGrime, gq).rgb;
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  float streak = smoothstep(.55, .85, texture2D(uNoise, vec2((vO.x+vO.z)*.9, vO.y*.08)).b);
  // weathering: broad mottling, rain streaks and dirt settled in crevices
  diffuseColor.rgb *= mix(1., (.78 + .44*w1) * (.9 + .2*w2) * (1. - .18*streak), uWear);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.62, .55, .46), (1.-vAO)*uWear*.8 + grime.b*.12*uWear);
  // edge wear: paint and patina rubbed off convex edges
  float chip = texture2D(tGrime, gq*3.1+.5).r;
  float worn = smoothstep(.45, .7, vEdge*(.35 + .8*chip) + grime.g*.3*vEdge)*uSurf.x;
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb*1.35 + .03, vec3(.55, .54, .52), uSurf.y), worn*.7);
`;
const IMPERFECT = `roughnessFactor = roughnessFactor*(.82 + .36*grime.r) + grime.g*.25*uSurf.y + grime.b*.08 - streak*.1*uWear; roughnessFactor = mix(roughnessFactor, mix(.7, .28, uSurf.y), worn*.7);`;
const SCATTER = `if (uSurf.z > 0.) { // subsurface scattering: wrapped light past the terminator and light passing through
  vec3 Vd = normalize(vViewPosition); float nl = dot(normal, uSunV);
  float wrapS = saturate((nl + .5)/1.5) - saturate(nl);
  float thru = pow(saturate(dot(Vd, -normalize(uSunV + normal*.4))), 3.);
  reflectedLight.directDiffuse += diffuseColor.rgb*uSunC*vec3(1., .55, .4)*(wrapS*.5 + thru*.6)*uSurf.z*.3;
}`;
// What the player holds keeps its grain in place and takes a soft fill from over the shoulder.
const HELD = WEATHER.replace('vO.xy*.37 + vO.z*vec2(.23, .31)', 'vO.xy*3.7 + vO.z*vec2(2.3, 3.1)').replace('vW.xz*.043 + vW.y*.031', 'vO.xz*1.3 + vO.y').replace('vec2(vW.x+vW.z, vW.y*.25)*.21', 'vec2(vO.x+vO.z, vO.y)*4.');
const FILL = `{ float key = saturate(dot(normal, normalize(vec3(-.5, .8, .35)))*.6 + .4);
  vec3 fillC = mix(vec3(1.), uRimC*4., .4)*(.25 + .12*dot(uSunC, vec3(.33)));
  reflectedLight.indirectDiffuse += diffuseColor.rgb*fillC*key*vAO*.6; reflectedLight.indirectSpecular += fillC*key*.04*vAO; }`;
// edge wear, bareness of worn metal, scattering
const LOOK = { metal: [0.8, 1, 0], hull: [0.9, 1, 0], rust: [0.7, 0.8, 0], trunk: [0.2, 0, 0], wood: [0.5, 0, 0], planks: [0.5, 0, 0], bamboo: [0.3, 0, 0.1], leather: [0.6, 0, 0], rock: [0.4, 0, 0], lichen: [0.3, 0, 0],
  flesh: [0, 0, 0.8], hide: [0, 0, 0.5], chitin: [0.5, 0, 0.25], linen: [0, 0, 0.4], coral: [0.3, 0, 0.2], canopy: [0, 0, 0.5], canopydry: [0, 0, 0.2], bark: [0.2, 0, 0], bark2: [0.2, 0, 0] };
export const gainFor = n => { const a = ALBEDO[n]; if (!a) return 1; const l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1; return Math.min(1.8, Math.max(0.9, Math.sqrt(0.3 / l))); };

function unlit(key, frag, uniforms = {}, extra = {}) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, ...extra });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow, uTime; uniform sampler2D uNoise; varying vec3 vW;').replace('#include <color_fragment>', frag);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
export const glowMat = (c, k = 3) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });

async function make(id, held = false) {
  const base = { vertexColors: true };
  noiseTexture();
  const [name, depth, reach] = ALIAS[id] || [id, (RELIEF[id] || 0.02) * (held ? 0.4 : 1), id === 'trunk' ? 2 : 1];
  if (isTex(id)) {
    const [r, m, n, wear = 1] = SURF[name] || [1, 0, 1, 1];
    const [map, orm, grime] = await Promise.all([tex(`tex/${name}.webp`), ORM.has(name) ? tex(`tex/${name}_orm.webp`, { srgb: false }) : null, tex('tex/grime.webp', { srgb: false })]);
    U.tGrime.value = grime;
    const mat = new THREE.MeshStandardMaterial({ ...base, map, aoMap: orm, metalnessMap: orm, roughness: Math.min(1, 0.35 + r * 0.6), metalness: m, normalScale: new THREE.Vector2(n, n), side: DOUBLE.has(name) ? THREE.DoubleSide : THREE.FrontSide });
    mat.color.setScalar(gainFor(name));
    const o = { color: held ? HELD : WEATHER, rough: IMPERFECT, metal: 'metalnessFactor = mix(metalnessFactor, 1., worn*uSurf.y);', light: SCATTER + (held ? FILL : ''), fhead: 'uniform float uWear; uniform vec3 uSurf;', pom: false,
      uniforms: { uWear: { value: wear }, uSurf: { value: new THREE.Vector3(...(LOOK[name] || [0.2, 0, 0])) }, tHeight: { value: null }, uPom: pomUniform(depth, reach) } };
    const more = async () => {
      const [nmap, hmap] = await Promise.all([tex(`tex/${name}_n.webp`, { srgb: false }), tex(`tex/${name}_h.webp`, { srgb: false })]);
      mat.normalMap = nmap; mat.roughness = r; o.uniforms.tHeight.value = hmap; o.pom = true; mat.needsUpdate = true;
    };
    if (settings.detail) await more(); else later.push(more);
    if (held) mat.color.multiplyScalar(1.25);
    return patch(mat, held ? 'held' : 'surf', o);
  }
  switch (id) {
    case 'glow': case 'teamglow': return unlit('glow', 'diffuseColor.rgb *= vColor.rgb * 3. * uGlow;', {}, { side: THREE.DoubleSide });
    case 'glass': U.tGrime.value ||= await tex('tex/grime.webp', { srgb: false }); return patch(new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.06, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.6, envMapIntensity: 1.5 }), 'glass', { rough: '{ vec3 g = texture2D(tGrime, vO.zy*.6+vO.x*.4).rgb; roughnessFactor += g.r*.08 + g.g*.2; }' });
    case 'mirror': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.12, metalness: 1, envMapIntensity: 1.6, side: THREE.DoubleSide });
    case 'gloss': U.tGrime.value ||= await tex('tex/grime.webp', { srgb: false }); return patch(new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08 }), 'gloss', { rough: '{ vec3 g = texture2D(tGrime, vO.xy*.8+vO.z*.5).rgb; roughnessFactor = roughnessFactor*(.6+.8*g.r)+g.g*.3; }' });
    case 'steel': U.tGrime.value ||= await tex('tex/grime.webp', { srgb: false }); return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 1 }), 'steel', { rough: '{ vec3 g = texture2D(tGrime, vO.zy*2.+vO.x).rgb; roughnessFactor = roughnessFactor*(.7+.6*g.r)+g.g*.25; }' });
    case 'panel': {
      const [map, em] = await Promise.all([tex('tex/panel.webp'), tex('tex/panel_e.webp')]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 1.8, roughness: 0.55, metalness: 0.2 });
      return patch(mat, 'panel', { light: 'totalEmissiveRadiance *= .6 + .5*step(.45, texture2D(uNoise, floor(vW.xy*6.)*.013 + floor(uTime*2.)*.071).r);' });
    }
    case 'leaf': {
      const [map, nmap] = await Promise.all([tex('tex/foliage.webp', { repeat: false }), settings.detail ? tex('tex/foliage_n.webp', { srgb: false, repeat: false }) : null]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
      mat.shadowSide = THREE.DoubleSide; mat.color.setScalar(1.15);
      return patch(mat, 'leaf', {
        vbegin: `{ vec3 ip = (modelMatrix*vec4(0.,0.,0.,1.)).xyz;
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + ip.y*.1 + position.x*.7;
          transformed.x += sin(uTime*1.3+ph)*.06*uWind + sin(uTime*4.1+ph*3.+position.z)*.015*uWind;
          transformed.z += cos(uTime*1.1+ph)*.05*uWind; }`,
        fhead: 'uniform vec3 uLeafTint; uniform vec2 uLeafNear;',
        map: `{ vec4 tx = texture2D(map, vMapUv);
          vec2 dx = dFdx(vMapUv*2048.), dy = dFdy(vMapUv*2048.); float lod = max(0., .5*log2(max(dot(dx,dx), dot(dy,dy))));
          tx.a *= 1. + lod*.22;
          // cards dissolve close to the eye and when seen edge on
          vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); float ld = length(vViewPosition);
          float keep = smoothstep(uLeafNear.x, uLeafNear.y, ld) * smoothstep(.06, .3, abs(dot(fn, vViewPosition/ld)));
          float dith = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          tx.a *= keep*1.3 - dith*.3;
          diffuseColor *= tx; }`,
        color: `{ float lv = texture2D(uNoise, vW.xz*.05+vW.y*.03).r;
          diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11))), diffuseColor.rgb, .88) * uLeafTint * (.8 + .4*lv); }`,
        rough: 'roughnessFactor = .55 + .4*nT.b;',
        normal: `normal = normalize(vNormal);
          #ifdef USE_NORMALMAP
          normal = normalize(normal + (tbn[0]*(nT.x*2.-1.) + tbn[1]*(nT.y*2.-1.))*.9);
          #endif`,
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          float wrapL = saturate(dot(normal, uSunV)*.5+.5);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(1.,1.05,.75) * (back*.3 + .07*wrapL); }`,
      });
    }
    case 'cloth2': {
      const map = await tex('tex/linen.webp');
      return patch(new THREE.MeshPhysicalMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.9, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.5, 0.5, 0.5) }), 'cloth2', {
        vbegin: 'transformed += normal * sin(uTime*2.7 + position.x*3. + position.y*2. + position.z*2.) * .03;',
        light: 'reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * .12;' });
    }
    default: return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.8 }), 'plain', {
      color: 'diffuseColor.rgb *= .85 + .3*texture2D(uNoise, vW.xz*.07+vW.y*.06).r;' });
  }
}
