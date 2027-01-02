// Materials for vegetation: wind, bending around characters, translucency and soft light.
import * as THREE from '../vendor/three.module.min.js';
import { U, UNIFORMS_GLSL, DAPPLE_GLSL } from '../gfx/shared.js';
import { TUNE } from './tune.js';

export const F = {
  fBend: { value: Array.from({ length: TUNE.maxBenders }, () => new THREE.Vector4(0, -1e4, 0, 0)) },
  fSee: { value: new THREE.Vector4(0, 0, 0, 0) },     // xyz focus (the player), w radius
  fWindK: { value: new THREE.Vector4(TUNE.windSwayM, TUNE.windHz * 6.283, TUNE.flutterM, TUNE.flutterHz * 6.283) },
  fTint: { value: new THREE.Color(1, 1, 1) },
};

// fK: x sway scale (m at full weight), y bend response, z fade-out distance, w flutter scale.
// Scattered plants carry it per instance (iK); merged batches also carry each plant's root (aRoot).
const WIND = /* glsl */`
attribute vec4 aWind;
uniform vec4 fWindK; uniform vec4 fBend[${TUNE.maxBenders}];
#if defined(F_INST) || defined(F_MERGED)
attribute vec4 iK;
#define fK iK
#else
uniform vec4 fK;
#endif
#ifdef F_MERGED
attribute vec3 aRoot;
#endif
varying vec4 vWind; varying vec3 vFW;
vec3 fMove(vec3 w, vec3 root){
  float t = gSun.w, str = gWind.z; vec2 wd = gWind.xy;
  float gust = textureLod(gNoise, root.xz * ${TUNE.gustScale.toFixed(3)} - wd * t * .02, 0.).r;
  float ph = dot(root.xz, vec2(.13, .17)) + aWind.z * 2.;
  float s = aWind.x * aWind.x * fK.x * str;
  float osc = sin(t * fWindK.y + ph) * .6 + sin(t * fWindK.y * 2.3 + ph * 1.7) * .25;
  w.xz += wd * s * (.5 + gust * 1.2 + osc * .6);
  w.xz += vec2(-wd.y, wd.x) * s * sin(t * fWindK.y * 1.3 + ph * 2.1) * .3;
  float fl = aWind.y * fWindK.z * fK.w * (.4 + str) * (.5 + gust);
  float fp = t * fWindK.w * (.7 + aWind.z * .6) + dot(w, vec3(1.7, 2.3, 1.3));
  w += vec3(sin(fp), sin(fp * 1.31 + 1.), cos(fp * .87)) * fl;
  if (fK.y > 0.) for (int i = 0; i < ${TUNE.maxBenders}; i++) {
    vec4 b = fBend[i]; if (b.w <= 0.) break;
    vec2 d = w.xz - b.xz; float l = length(d), R = b.w;
    if (l < R && abs(w.y - b.y) < 2.5) {
      float k = (1. - l / R); k = k * k * (3. - 2. * k) * aWind.x * fK.y;
      w.xz += d / max(l, 1e-3) * k * ${TUNE.bendPushM.toFixed(2)} * (.6 + R * .5);
      w.y -= k * .25 * min(1., max(w.y - root.y, 0.) * 2.);
    }
  }
  return w;
}
`;
const PROJECT = /* glsl */`
vec4 fW = vec4(transformed, 1.);
#if defined(F_MERGED)
vec3 fRoot = (modelMatrix * vec4(aRoot, 1.)).xyz;
#elif defined(USE_INSTANCING)
fW = instanceMatrix * fW; vec3 fRoot = (modelMatrix * instanceMatrix[3]).xyz;
#else
vec3 fRoot = modelMatrix[3].xyz;
#endif
fW = modelMatrix * fW;
#ifdef F_WIND
if (fK.x + fK.w > 0.) fW.xyz = fMove(fW.xyz, fRoot);
#endif
if (fK.z > 0.) { float fd = distance(fRoot, cameraPosition); fW.xyz = mix(fW.xyz, fRoot - vec3(0., .2, 0.), smoothstep(fK.z * .75, fK.z, fd)); }
vWind = aWind; vFW = fW.xyz;
vec4 mvPosition = viewMatrix * fW;
gl_Position = projectionMatrix * mvPosition;
`;

function patchVertex(sh, extra = '') {
  sh.vertexShader = sh.vertexShader.replace('void main() {', WIND + extra + '\nvoid main() {').replace('#include <project_vertex>', PROJECT)
    .replace('#include <worldpos_vertex>', THREE.ShaderChunk.worldpos_vertex.replace(/worldPosition = modelMatrix \* worldPosition;/, 'worldPosition = fW;'));
}

const PRESET = { tree: [1.6, 0, 0, 1], plant: [.16, 1, 1, .8], crop: [.22, 1, 1, .6], hang: [.5, .6, 1, .6], still: [0, 0, 1, 0], bush: [.12, .5, 1, .8] };

export function createFoliage(R) {
  const cache = new Map();
  let atlas = null, atlasN = null;
  const load = async () => {
    if (atlas) return;
    const [a, n] = await Promise.all([R.assets.texture('assets/nature/foliage.webp', { srgb: true, flipY: false, aniso: 4 }), R.assets.texture('assets/nature/foliage_n.webp', { flipY: false })]);
    atlas = a; atlasN = n;
  };
  const windOn = () => TUNE.on.wind && R.q.level >= 1;
  // kind: 'tree' | 'plant' | 'hang' | 'still'
  const kOf = (kind, cull) => { const p = PRESET[kind] || PRESET.plant; return [p[0], TUNE.on.bend ? p[1] : 0, p[2] ? cull || 0 : 0, p[3]]; };
  const modeDef = mode => ({ F_INST: mode === 'inst', F_MERGED: mode === 'merged' });

  // o.mode: 'inst' or 'merged' share one material across kinds; otherwise the material is for a single plant.
  function leaf(kind, o = {}) {
    const solid = !!o.solid, lvl = R.q.level, mode = o.mode || '', k = kOf(solid ? 'still' : kind, o.cull);
    const key = mode ? `leaf|${mode}|${solid ? 1 : 0}` : `leaf|${kind}|${o.cull || 0}|${o.tint || ''}|${solid ? 1 : 0}`;
    if (cache.has(key)) return { ...cache.get(key), k };
    const m = new THREE.MeshStandardMaterial({ map: solid ? null : atlas, vertexColors: true, roughness: solid ? .55 : .8, metalness: 0, side: solid ? THREE.FrontSide : THREE.DoubleSide, alphaTest: solid ? 0 : .42 });
    if (o.tint && !mode) m.color.set(o.tint);
    m.shadowSide = THREE.DoubleSide; m.userData.albedo = 0x4a6a26;
    if (!solid && lvl >= 3 && !R.q.taa) m.alphaToCoverage = true;
    m.userData.dither = .4;
    const fK = { value: new THREE.Vector4(...k) };
    const see = TUNE.on.seeThrough && lvl >= 1 && !solid, wind = windOn() && !solid;
    const pre = mode && !solid ? 'varying float vTree;\n' : '';
    R.shade(m, 'leaf' + (solid ? 's' : ''), sh => {
      patchVertex(sh, pre);
      if (pre) sh.vertexShader = sh.vertexShader.replace('vWind = aWind;', 'vWind = aWind; vTree = step(1., fK.x);');
      let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vWind; varying vec3 vFW; uniform sampler2D fN; uniform vec4 fSee; uniform vec3 fTint;' + (pre ? 'varying float vTree;' : `const float vTree = ${kind === 'tree' ? '1.' : '0.'};`));
      if (!solid) f = f.replace('#include <map_fragment>', `
        vec4 sampledDiffuseColor = texture(map, vMapUv, GFX_LODBIAS);
        // keep coverage in the distance as mips average alpha away
        vec2 tdx = dFdx(vMapUv * vec2(4096., 2560.)), tdy = dFdy(vMapUv * vec2(4096., 2560.));
        float lod = max(0., .5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
        sampledDiffuseColor.a *= 1. + min(lod, 4.) * .16;
        diffuseColor *= sampledDiffuseColor;`);
      f = f.replace('#include <alphatest_fragment>', `
        ${see ? `{
          float cd = length(vViewPosition);
          float fade = smoothstep(mix(.25, .6, vTree), mix(.7, 1.8, vTree), cd);
          if (fSee.w > 0.) { vec3 pa = fSee.xyz - cameraPosition; float L = length(pa); pa /= L; float t = dot(vFW - cameraPosition, pa);
            if (t > 0. && t < L - .6) { float r = length(vFW - cameraPosition - pa * t); fade *= mix(.15, 1., smoothstep(fSee.w * .5, fSee.w * 1.3, r)); } }
          if (fade < 1.) { if (fade <= gDither(gl_FragCoord.xy)) discard; }
        }` : ''}
        #include <alphatest_fragment>
        diffuseColor.rgb *= fTint;`);
      f = f.replace('#include <normal_fragment_maps>', `
        normal = normalize(vNormal);
        float fTr = .5;
        ${!solid && lvl >= 2 ? `{ vec3 fn = texture(fN, vMapUv, GFX_LODBIAS).xyz; fTr = fn.z; vec3 nn = vec3(fn.xy * 2. - 1., 0.); normal = normalize(normal + (viewMatrix * vec4(nn.x, -nn.y, nn.x * .5, 0.)).xyz * .45); }` : ''}
        gSss = ${solid ? '.25' : '(.3 + fTr * .6)'}; gSssCol = vec3(1.05, 1.15, .5); gTrans = ${solid ? '.1' : 'mix(.35, .45, vTree)'}; gWrap = ${solid ? '.3' : '.35'}; gOcc = mix(.3, 1., vWind.w); gSelf = mix(.4, 1., vWind.w);`);
      sh.fragmentShader = f;
    }, { fK, fN: { value: atlasN }, fSee: F.fSee, fWindK: F.fWindK, fBend: F.fBend, fTint: F.fTint }, { F_WIND: wind, ...modeDef(mode) });
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: solid ? 0 : .5, side: THREE.DoubleSide });
    const defs = (wind ? '#define F_WIND\n' : '') + (mode === 'inst' ? '#define F_INST\n' : mode === 'merged' ? '#define F_MERGED\n' : '');
    d.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, { fK: { value: new THREE.Vector4(k[0], 0, 0, k[3]) }, fWindK: F.fWindK, fBend: F.fBend });
      sh.vertexShader = defs + sh.vertexShader.replace('#include <common>', '#include <common>\n' + UNIFORMS_GLSL); patchVertex(sh, 'varying float vGap;\n');
      sh.vertexShader = sh.vertexShader.replace('if (fK.z > 0.)', 'vGap = step(1., fK.x); if (false)');
      if (!solid) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}${DAPPLE_GLSL}varying vec3 vFW; varying float vGap;`)
        .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        // gaps in the crowns let pools of sun reach the floor; trunks and bodies inside them still cast
        if (gLeaf.x > 0. && vGap > .5) {
          vec2 gp = gAcross(vFW); float fine = textureLod(gNoise, gp * .09, 0.).g;
          if (gOpenAt(gp, gLeaf.y) * gLeaf.x + (fine - .5) * .9 > .5) discard;
        }`);
    };
    d.customProgramCacheKey = () => 'leafdepth' + defs;
    const e = { mat: m, depth: d }; cache.set(key, e); return { ...e, k };
  }

  function bark(id, kind, o = {}) {
    const mode = o.mode || '', tree = kind === 'tree', k = tree ? [PRESET.tree[0], 0, 0, 0] : [0, 0, 0, 0];
    const tint = mode ? '' : o.tint || '';
    const key = `bark|${id}|${tree ? 'tree' : 'still'}|${o.moss || 0}|${tint}|${o.crag ? 'c' : ''}`;
    if (cache.has(key)) return { ...cache.get(key), k };
    const m = R.material(id, { vertexColors: true, ...(o.moss ? { moss: o.moss } : {}), ...(tint ? { color: tint } : {}), ...(o.crag ? { strata: 1, ember: 1, carve: false } : {}), _bark: key });
    const fK = { value: new THREE.Vector4(...k) };
    // One program serves trunks and rocks. On rocks aWind.x marks exposed crests.
    R.shade(m, 'bark', sh => {
      patchVertex(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vWind; varying vec3 vFW; uniform vec4 fK;')
        .replace('#include <lights_fragment_begin>', `gOcc *= vWind.w;
        if (fK.x > 0.) gSelf *= mix(.5, 1., vWind.w); else gEdgeK = max(gEdgeK * .8, vWind.x * vWind.x * (.45 + .6 * gEdgeK));
        #include <lights_fragment_begin>`);
    }, { fK, fWindK: F.fWindK, fBend: F.fBend }, { F_WIND: windOn() });
    const e = { mat: m, depth: null }; cache.set(key, e); return { ...e, k };
  }
  return { load, leaf, bark, get atlas() { return atlas; }, clear() { for (const e of cache.values()) { e.mat.dispose(); e.depth?.dispose(); } cache.clear(); } };
}
export { WIND, PROJECT };
