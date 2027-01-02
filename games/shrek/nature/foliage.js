// Materials for vegetation: wind, bending around characters, translucency and soft light.
import * as THREE from '../vendor/three.module.min.js';
import { U, UNIFORMS_GLSL } from '../gfx/shared.js';
import { TUNE } from './tune.js';

export const F = {
  fBend: { value: Array.from({ length: TUNE.maxBenders }, () => new THREE.Vector4(0, -1e4, 0, 0)) },
  fSee: { value: new THREE.Vector4(0, 0, 0, 0) },     // xyz focus (the player), w radius
  fWindK: { value: new THREE.Vector4(TUNE.windSwayM, TUNE.windHz * 6.283, TUNE.flutterM, TUNE.flutterHz * 6.283) },
  fTint: { value: new THREE.Color(1, 1, 1) },
};

// fK: x sway scale (m at full weight), y bend response, z fade-out distance, w flutter scale
const WIND = /* glsl */`
attribute vec4 aWind;
uniform vec4 fK, fWindK; uniform vec4 fBend[${TUNE.maxBenders}];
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
#ifdef USE_INSTANCING
fW = instanceMatrix * fW; vec3 fRoot = (modelMatrix * instanceMatrix[3]).xyz;
#else
vec3 fRoot = modelMatrix[3].xyz;
#endif
fW = modelMatrix * fW;
#ifdef F_WIND
fW.xyz = fMove(fW.xyz, fRoot);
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
  const PRESET = { tree: [1.6, 0, 0, 1], plant: [.16, 1, 1, .8], crop: [.22, 1, 1, .6], hang: [.5, .6, 1, .6], still: [0, 0, 1, 0], bush: [.12, .5, 1, .8] };
  const kOf = (kind, cull) => { const p = PRESET[kind] || PRESET.plant; return new THREE.Vector4(p[0], TUNE.on.bend ? p[1] : 0, p[2] ? cull || 0 : 0, p[3]); };

  function leaf(kind, o = {}) {
    const key = `leaf|${kind}|${o.cull || 0}|${o.tint || ''}|${o.solid ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);
    const solid = !!o.solid, lvl = R.q.level;
    const m = new THREE.MeshStandardMaterial({ map: solid ? null : atlas, vertexColors: true, roughness: solid ? .55 : .8, metalness: 0, side: solid ? THREE.FrontSide : THREE.DoubleSide, alphaTest: solid ? 0 : .42 });
    if (o.tint) m.color.set(o.tint);
    m.shadowSide = THREE.DoubleSide;
    if (!solid && lvl >= 3) m.alphaToCoverage = true;
    const fK = { value: kOf(kind, o.cull) }, tree = kind === 'tree';
    const see = TUNE.on.seeThrough && lvl >= 1 && !solid;
    R.shade(m, 'leaf' + (solid ? 's' : '') + (tree ? 't' : ''), sh => {
      patchVertex(sh);
      let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vWind; varying vec3 vFW; uniform sampler2D fN; uniform vec4 fSee; uniform vec3 fTint;');
      if (!solid) f = f.replace('#include <map_fragment>', `
        vec4 sampledDiffuseColor = texture2D(map, vMapUv);
        // keep coverage in the distance as mips average alpha away
        vec2 tdx = dFdx(vMapUv * vec2(4096., 2048.)), tdy = dFdy(vMapUv * vec2(4096., 2048.));
        float lod = max(0., .5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
        sampledDiffuseColor.a *= 1. + min(lod, 4.) * .16;
        diffuseColor *= sampledDiffuseColor;`);
      f = f.replace('#include <alphatest_fragment>', `
        ${see ? `{
          float cd = length(vViewPosition);
          float fade = smoothstep(${tree ? '.6, 1.8' : '.25, .7'}, cd);
          if (fSee.w > 0.) { vec3 pa = fSee.xyz - cameraPosition; float L = length(pa); pa /= L; float t = dot(vFW - cameraPosition, pa);
            if (t > 0. && t < L - .6) { float r = length(vFW - cameraPosition - pa * t); fade *= mix(.15, 1., smoothstep(fSee.w * .5, fSee.w * 1.3, r)); } }
          if (fade < 1.) { if (fade <= gIgn(gl_FragCoord.xy)) discard; }
        }` : ''}
        #include <alphatest_fragment>
        diffuseColor.rgb *= fTint;`);
      f = f.replace('#include <normal_fragment_maps>', `
        normal = normalize(vNormal);
        float fTr = .5;
        ${!solid && lvl >= 2 ? `{ vec3 fn = texture2D(fN, vMapUv).xyz; fTr = fn.z; vec3 nn = vec3(fn.xy * 2. - 1., 0.); normal = normalize(normal + (viewMatrix * vec4(nn.x, -nn.y, nn.x * .5, 0.)).xyz * .45); }` : ''}
        gSss = ${solid ? '.25' : '(.3 + fTr * .6)'}; gSssCol = vec3(1.05, 1.15, .5); gTrans = ${solid ? '.1' : tree ? '.45' : '.35'}; gWrap = ${solid ? '.3' : '.35'}; gOcc = mix(.3, 1., vWind.w); gSelf = mix(.4, 1., vWind.w);`);
      sh.fragmentShader = f;
    }, { fK, fN: { value: atlasN }, fSee: F.fSee, fWindK: F.fWindK, fBend: F.fBend, fTint: F.fTint }, { F_WIND: windOn() && kind !== 'still' });
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: solid ? 0 : .5, side: THREE.DoubleSide });
    d.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { fK: { value: new THREE.Vector4(fK.value.x, 0, 0, fK.value.w) }, fWindK: F.fWindK, fBend: F.fBend }); sh.vertexShader = (windOn() && kind !== 'still' ? '#define F_WIND\n' : '') + sh.vertexShader.replace('#include <common>', '#include <common>\n' + UNIFORMS_GLSL); patchVertex(sh); };
    const dw = windOn() && kind !== 'still'; d.customProgramCacheKey = () => 'leafdepth' + dw;
    const e = { mat: m, depth: d }; cache.set(key, e); return e;
  }

  function bark(id, kind, o = {}) {
    const key = `bark|${id}|${kind}|${o.moss || 0}|${o.tint || ''}`;
    if (cache.has(key)) return cache.get(key);
    const m = R.material(id, { vertexColors: true, ...(o.moss ? { moss: o.moss } : {}), ...(o.tint ? { color: o.tint } : {}), _bark: key });
    const fK = { value: kOf(kind, 0) }; fK.value.y = 0; fK.value.w = 0;
    if (kind === 'tree') {
      R.shade(m, 'barkwind', sh => {
        patchVertex(sh);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vWind; varying vec3 vFW;').replace('#include <lights_fragment_begin>', 'gOcc = vWind.w; gSelf *= mix(.5, 1., vWind.w);\n#include <lights_fragment_begin>');
      }, { fK, fWindK: F.fWindK, fBend: F.fBend }, { F_WIND: windOn() });
    } else {
      R.shade(m, 'barkocc', sh => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWind; varying float vOcc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOcc = aWind.w;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOcc;').replace('#include <lights_fragment_begin>', 'gOcc = vOcc;\n#include <lights_fragment_begin>');
      });
    }
    const e = { mat: m, depth: null }; cache.set(key, e); return e;
  }
  return { load, leaf, bark, get atlas() { return atlas; }, clear() { for (const e of cache.values()) { e.mat.dispose(); e.depth?.dispose(); } cache.clear(); } };
}
export { WIND, PROJECT };
