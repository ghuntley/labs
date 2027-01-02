// The shared lighting every surface goes through: sun with soft shadows, pooled local lights,
// image-based ambient, ground bounce, rim, character fill, subsurface scattering, sheen and height fog.
import * as THREE from '../vendor/three.module.min.js';
import { COMMON, FOG } from './glsl.js';
import { solid } from './tex.js';
import { RIG_U, RIG_VHEAD, RIG_VMAIN, rigHead, RIG_BEGIN, RIG_SUN, RIG_LAMP, RIG_DIRECT, RIG_INDIRECT, RIG_FILL, RIG_AFTER } from './rig.js';

const U = v => ({ value: v });
export const MAX_LIGHTS = 16;
const v4s = n => Array.from({ length: n }, () => new THREE.Vector4());

export const GREY = solid(128, 128, 128), FLATN = solid(128, 128, 255), WHITE = solid(255, 255, 255), NOW = solid(128, 0, 128);

// Uniforms shared by every patched material.
export const G = {
  uTime: U(0), uWind: U(new THREE.Vector4(0.8, 0.6, 1, 0)), uSunD: U(new THREE.Vector3(0, 1, 0)), uSunC: U(new THREE.Color(1, 1, 1)),
  uFogC: U(new THREE.Color()), uFogS: U(new THREE.Color()), uFogP: U(new THREE.Vector4(0.002, 0.01, 0, 0.95)), uFogStart: U(0),
  uMist: U(new THREE.Vector3(1, 1, 1)), // fitted strength and brightness of mist banks, and of backdrop haze
  uAmb: U(new THREE.Color(0.3, 0.3, 0.35)), uAmbG: U(new THREE.Color(0.1, 0.1, 0.1)), uBounce: U(new THREE.Color()), uRimC: U(new THREE.Color()), uFill: U(new THREE.Color()),
  uEnvK: U(new THREE.Vector4(1, 0, 0, 0)), // x: ibl diffuse share, y: ground height, z: cloud shadow, w: window glow
  uAge: U(new THREE.Vector4(0.5, 0, 0, 0)), // weathering, moss, dust, soot
  uWet: U(0), uAutumn: U(0), uLeaf: U(new THREE.Color(1, 1, 1)), uPom: U(new THREE.Vector4(16, 24, 6, 0.8)),
  uPush: U(new THREE.Vector4(0, -100, 0, 0)), // player position and push radius for foliage
  uSee: U(new THREE.Vector4(0, 0, 0, 0)), // keep foliage between camera and this point see-through
  tNoise: U(GREY), tWear: U(NOW),
  uTaa: U(new THREE.Vector4()), // x: noise offset, y: dither phase, z: 1 while frames are gathered over time, w: texture lod bias
  uLN: U(0), uLP: U(v4s(MAX_LIGHTS)), uLC: U(v4s(MAX_LIGHTS)), uLD: U(v4s(MAX_LIGHTS)),
};

export const Q = { level: 3, pom: 24, pomSh: 8, lights: 10, lite: false, rig: false, faceShadow: false, taa: false, key: '' };
export function setShadeQuality(q) {
  Q.level = q.detail; Q.pom = q.pom[0]; Q.pomSh = q.pom[2]; Q.lights = Math.max(1, q.lights); Q.lite = q.detail === 0;
  Q.rig = !!q.rig; Q.faceShadow = !!q.faceShadow; Q.taa = !!q.taa;
  G.uPom.value.set(...q.pom); Q.key = `${Q.level}.${Q.pom}.${Q.pomSh}.${Q.lights}.${+Q.rig}${+Q.faceShadow}${+Q.taa}`;
}

// Per-tree autumn colour, picked from where the tree stands.
export const AUTUMN = /* glsl */`
uniform float uAutumn;
vec3 autumnOf(float h){ vec3 a = vec3(.36, .11, .035), b = vec3(.46, .2, .045), c = vec3(.46, .31, .07), d = vec3(.25, .08, .04);
  return h < .35 ? mix(a, b, h / .35) : h < .65 ? mix(b, c, (h - .35) / .3) : h < .85 ? mix(c, b, (h - .65) / .2) : mix(b, d, (h - .85) / .15); }
float treeHash(){ vec3 org = modelMatrix[3].xyz;
  #ifdef USE_INSTANCING
  org = (modelMatrix * instanceMatrix)[3].xyz;
  #endif
  return fract(sin(dot(floor(org.xz * 2.), vec2(12.9898, 78.233))) * 43758.5453); }
float autumnK(float h){ return clamp(uAutumn * 1.4 - fract(h * 3.7) * .4, 0., 1.); }
`;

// Wind shared by vertex and shadow shaders. Returns a world-space offset.
export const WIND = /* glsl */`
uniform float uTime; uniform vec4 uWind; uniform vec4 uPush;
vec3 windAt(vec3 wp, float w){
  float ph = dot(wp.xz, vec2(.21, .17));
  float gust = sin(uTime * .9 - dot(wp.xz, uWind.xy) * .12) * .5 + .5;
  float s = (sin(uTime * 1.7 + ph) * .5 + .6 + gust * .8) * uWind.z * w;
  float fl = sin(uTime * 6.3 + wp.x * 2.1 + wp.y * 1.7 + wp.z * 2.9) * .18 * uWind.z * w;
  vec3 o = vec3(uWind.x * s + fl, fl * .6, uWind.y * s + fl * .7) * .12;
  if (uPush.w > 0.) { vec2 d = wp.xz - uPush.xz; float l = length(d); float k = (1. - smoothstep(0., uPush.w, l)) * step(abs(wp.y - uPush.y - .5), 1.5);
    o.xz += d / max(l, .05) * k * min(w, 1.) * .45; o.y -= k * min(w, 1.) * .15; }
  return o;
}
`;

// Noise that changes every frame while frames are gathered over time, and dithered coverage.
const DITHER = () => /* glsl */`
uniform vec4 uTaa;
float gDither = 0.;
${Q.taa ? `#define S3_TAA
float s3Ign(vec2 p){ return ign(p + uTaa.x); }
#define ign s3Ign` : ''}
float s3Dither(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uTaa.y); }
// Keeps a share a of the fragments. Without temporal gathering it is a plain cut at one half.
// Layers stacked over one pixel need different thresholds; seed (any number per strand or card) tells them apart.
void s3Cover(float a, float seed){
  ${Q.taa ? `if (uTaa.z > .5) { if (a < .98) { if (a <= fract(s3Dither() + fract(seed * .618034 + .137))) discard; gDither = 1.; } return; }` : ''}
  if (a < .5) discard;
}
void s3Cover(float a){ s3Cover(a, floor(log2(max(1. / gl_FragCoord.w, .01)) * 160.)); }
// A cut-out whose edge is softened over about a pixel.
void s3Cut(float a, float cut){
  ${Q.taa ? `float w = clamp(fwidth(a), .02, .5), k = clamp((a - cut) / w + .5, 0., 1.);
  if (uTaa.z > .5) { if (k < .98) { if (k <= s3Dither()) discard; gDither = max(gDither, .5); } } else if (a < cut) discard;` : 'if (a < cut) discard;'}
}
`;

const HEAD_F = () => /* glsl */`
${COMMON}
${DITHER()}
${FOG}
#define S3Q ${Q.level}
#define S3L ${Q.lights}
#define POM_MAX ${Math.max(1, Q.pom)}
#define POM_SH ${Q.pomSh}
varying vec3 vW;
uniform float uTime, uWet; uniform vec4 uWind, uEnvK, uAge, uPom, uSee;
uniform vec3 uSunC, uAmb, uAmbG, uBounce, uRimC, uFill, uLeaf;
uniform sampler2D tNoise, tWear;
uniform int uLN; uniform vec4 uLP[S3L]; uniform vec4 uLC[S3L]; uniform vec4 uLD[S3L];
float gAO = 1., gSun = 1., gRim = .2, gSheen = 0., gFill = 0., gSss = 0., gSkin = 0., gThin = 0., gShadow = 1., gCoat = 0., gFog = 1., gBounce = 1.;
vec3 gSssC = vec3(1., .6, .45); vec3 gWN = vec3(0., 1., 0.); vec3 gAdd = vec3(0.);
`;

// Extra lobes evaluated for every light.
const LOBES = /* glsl */`
void s3Direct(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight r){
  RE_Direct_Physical(L, P, N, V, CN, m, r);
  #if S3Q > 0
  if (gSss > 0.) {
    float nl = dot(N, L.direction);
    vec3 w = mix(vec3(.5), vec3(.75, .45, .35) * (.6 + gSssC * .8), gSkin);
    vec3 wrapL = max(sat3((vec3(nl) + w) / (1. + w)) - sat(nl), 0.);
    vec3 th = normalize(L.direction + N * .35);
    float tr = pow(sat(dot(V, -th)), 4.) * (.4 + gThin) + gThin * sat(-nl) * .45;
    r.directDiffuse += L.color * m.diffuseColor * gSssC * (wrapL * 1.3 + tr * .7) * gSss * RECIPROCAL_PI;
  }
  if (gSheen > 0.) {
    float nl = dot(N, L.direction), nv = sat(dot(N, V));
    float f = pow(1. - nv, 3.5) * sat(nl * .6 + .4);
    r.directSpecular += L.color * (mix(m.diffuseColor, vec3(luma(m.diffuseColor)), .4) * 1.2 + .03) * f * gSheen * .22;
  }
  #endif
}
#undef RE_Direct
#define RE_Direct s3Direct
`;

// Softer, rotated sun shadow filter over hardware-filtered comparisons.
const SOFT_SHADOW = /* glsl */`
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
float s3Shadow(highp sampler2DShadow sm, vec2 size, float inten, float bias, vec4 sc){
  sc.xyz /= sc.w; sc.z += bias;
  if (sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1. || sc.z > 1.) return 1.;
  vec2 tx = 1. / size; float a = ign(gl_FragCoord.xy) * 6.2832; float s = 0.;
  const int NS = S3Q >= 3 ? 12 : 6;
  for (int i = 0; i < NS; i++) {
    float r = sqrt((float(i) + .5) / float(NS)) * 2., t = float(i) * 2.4 + a;
    s += texture(sm, vec3(sc.xy + vec2(cos(t), sin(t)) * r * tx, sc.z - r * .00008));
  }
  s /= float(NS);
  vec2 e = min(sc.xy, 1. - sc.xy); s = mix(1., s, smoothstep(0., .08, min(e.x, e.y)));
  return mix(1., s, inten);
}
#endif
`;

function lightsChunk(fig) {
  let c = THREE.ShaderChunk.lights_fragment_begin;
  const at = c.indexOf('getDirectionalLightInfo( directionalLight, directLight );');
  const head = c.slice(0, at); let tail = c.slice(at);
  tail = tail.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \], directionalLightShadow\.shadowIntensity[^;]*;|directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/,
    m => `gShadow = receiveShadow ? ${Q.level >= 2 ? 's3Shadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, vDirectionalShadowCoord[ i ] )' : m.slice(m.indexOf('getShadow'), m.indexOf(': 1.0'))} : 1.0;`);
  if (fig) tail = RIG_BEGIN + '\n' + tail;
  tail = tail.replace('RE_Direct( directLight,', `
    #if S3Q > 0
    if (uEnvK.z > 0.) gSun *= 1. - uEnvK.z * smoothstep(.45, .75, texture2D(tNoise, vW.xz * .004 + uWind.xy * uTime * .01).r);
    if (gThin > 0.) { // thin leaves still glow when their own canopy shades them
      vec3 th = normalize(directLight.direction + geometryNormal * .35);
      reflectedLight.directDiffuse += directLight.color * material.diffuseColor * gSssC * (pow(sat(dot(geometryViewDir, -th)), 3.) * .5 + .12) * gThin * gSss * (1. - gShadow) * .5 * gAO * RECIPROCAL_PI;
    }
    #endif
    ${fig ? RIG_SUN : ''}
    directLight.color *= gShadow * gSun;
    RE_Direct( directLight,`);
  const local = /* glsl */`
  for (int i = 0; i < S3L; i++) {
    if (i >= uLN) break;
    vec3 lv = uLP[i].xyz - vW; float d2 = dot(lv, lv), rg = uLP[i].w;
    if (d2 > rg * rg) continue;
    float d = sqrt(d2); vec3 l = lv / max(d, 1e-4);
    float win = sat(1. - pow4(d / rg)); float att = win * win / max(pow(max(d, .05), uLC[i].w), .08);
    if (uLD[i].w > -1.5) att *= smoothstep(uLD[i].w, mix(uLD[i].w, 1., .45), dot(-l, uLD[i].xyz));
    ${fig ? RIG_LAMP : ''}
    if (att <= 0.) continue;
    directLight.direction = (viewMatrix * vec4(l, 0.)).xyz; directLight.color = uLC[i].rgb * att; directLight.visible = true;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  `;
  const k = tail.indexOf('#if defined( RE_IndirectDiffuse )');
  return head + tail.slice(0, k) + local + (fig ? RIG_DIRECT + '\n' : '') + tail.slice(k);
}

const INDIRECT = /* glsl */`
{
  vec3 wn = transformDirectionByInverseViewMatrix(normal, viewMatrix);
  iblIrradiance *= uEnvK.x;
  irradiance += mix(uAmbG, uAmb, wn.y * .5 + .5);
  // sunlight thrown back up off the ground, strongest low down and on the side away from the sun
  float low = mix(1., .5, smoothstep(0., 10., vW.y - uEnvK.y));
  irradiance += uBounce * sat(.55 - wn.y * .55) * (.6 + .4 * sat(.5 - dot(wn, uSunD))) * low * gBounce;
}
`;

const FINISH = /* glsl */`
{
  vec3 V = geometryViewDir; vec3 N = normal; vec3 wn = transformDirectionByInverseViewMatrix(N, viewMatrix);
  reflectedLight.indirectDiffuse *= gAO;
  reflectedLight.indirectSpecular *= mix(gAO, 1., .2 * (1. - material.roughness));
  reflectedLight.directDiffuse *= mix(1., gAO, .4); reflectedLight.directSpecular *= mix(1., gAO, .5);
  float nv = sat(dot(nonPerturbedNormal, V));
  if (gFill > 0.) { // soft key from beside the camera keeps faces readable in every mood
    vec3 K = normalize(vec3(-.45, .55, .7));
    float key = sat(dot(N, K) * .6 + .4);
    reflectedLight.indirectDiffuse += material.diffuseColor * uFill * (.2 + key * key) * gFill * gAO;
  }
  if (gRim > 0.) {
    float fr = pow(1. - nv, 3.2);
    float side = .35 + .65 * sat(dot(wn, uSunD) * .6 + .5);
    float up = sat(wn.y * .8 + .75);
    reflectedLight.indirectSpecular += uRimC * fr * side * up * gRim * gAO * mix(vec3(1.), material.diffuseColor * 2.5 + .25, .45);
  }
  #if S3Q > 0
  if (gSheen > 0.) reflectedLight.indirectSpecular += (mix(material.diffuseColor, vec3(luma(material.diffuseColor)), .4) * 1.2 + .02) * (uAmb * .5 + uFill * gFill) * pow(1. - sat(dot(N, V)), 3.) * gSheen * .3 * gAO;
  if (gSss > 0.) reflectedLight.indirectDiffuse += material.diffuseColor * gSssC * uAmb * .12 * gSss * gAO;
  if (gCoat > 0.) {
    float fc = .04 + .96 * pow(1. - sat(dot(N, V)), 5.);
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
    reflectedLight.indirectSpecular += getIBLRadiance(V, N, .08) * fc * gCoat * gAO;
    #endif
    vec3 sv = (viewMatrix * vec4(uSunD, 0.)).xyz; float sp = pow(sat(dot(reflect(-V, N), sv)), 180.);
    reflectedLight.directSpecular += uSunC * sp * 2. * gCoat * gShadow;
  }
  #endif
  reflectedLight.indirectDiffuse += gAdd;
}
`;

// Foliage and props between the lens and the player dissolve.
export const SEE = /* glsl */`
if (uSee.w > 0.) {
  vec3 ax = uSee.xyz - cameraPosition; float al = length(ax); ax /= max(al, 1e-3);
  vec3 rel = vW - cameraPosition; float along = dot(rel, ax);
  if (along < al - .8) {
    float rad = length(rel - ax * along);
    float k = max((1. - smoothstep(.6, 1.4, rad)) * (1. - smoothstep(al - 2., al - .8, along)), 1. - smoothstep(.4, 1., along)) * uSee.w;
    if (k > ign(gl_FragCoord.xy)) discard;
    if (k > .02) gDither = 1.;
  }
}`;

const FINISH_FIG = FINISH.slice(0, FINISH.indexOf('  if (gFill > 0.)')) + RIG_FILL + '\n' + FINISH.slice(FINISH.indexOf('  #if S3Q > 0'));

const patched = new Set();
export function refreshAll() { for (const m of patched) m.needsUpdate = true; }
const specs = new WeakMap();
export const specOf = mat => specs.get(mat);
// Marks a patched material as worn by a figure, so the character light reaches it.
export function asFigure(mat) {
  const s = specs.get(mat); if (!s || s.fig) return;
  specs.set(mat, Object.assign(s, { fig: true })); mat.needsUpdate = true;
}

// spec: { key, uniforms, vHead, vBegin, vWorld, vNormal, fHead, fMap (replaces map_fragment), fSurf (after color), fRough, fMetal,
//         fNormal (replaces normal maps) | fNormalPost, fEmit, fLight, fEnd, before }
export function patch(mat, s) {
  const prev = s.chain ? mat.onBeforeCompile : null, prevKey = s.chain ? mat.customProgramCacheKey() : '';
  const hadPrev = prev && prev !== THREE.Material.prototype.onBeforeCompile;
  mat.onBeforeCompile = function (sh, r) {
    if (hadPrev) prev.call(this, sh, r);
    Object.assign(sh.uniforms, G, s.uniforms || {});
    const fig = Q.rig && !!s.fig;
    if (fig) Object.assign(sh.uniforms, RIG_U);
    let v = sh.vertexShader, f = sh.fragmentShader;
    const rv = (a, b) => { v = v.replace(a, () => b); }, rf = (a, b) => { f = f.replace(a, () => b); };
    rv('#include <common>', `#include <common>\nvarying vec3 vW;\n${WIND}\n${fig ? RIG_VHEAD : ''}\n${s.vHead || ''}\n`);
    if (s.vNormal) rv('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${s.vNormal}\n`);
    if (s.vBegin) rv('#include <begin_vertex>', `#include <begin_vertex>\n${s.vBegin}\n`);
    rv('#include <project_vertex>', `
      vec4 s3w = vec4(transformed, 1.);
      #ifdef USE_BATCHING
      s3w = batchingMatrix * s3w;
      #endif
      #ifdef USE_INSTANCING
      s3w = instanceMatrix * s3w;
      #endif
      s3w = modelMatrix * s3w;
      ${s.vWorld || ''}
      vW = s3w.xyz;
      ${fig ? RIG_VMAIN : ''}
      vec4 mvPosition = viewMatrix * s3w;
      gl_Position = projectionMatrix * mvPosition;
    `);
    rf('#include <common>', `#include <common>\n${HEAD_F()}\n${fig ? rigHead(Q.faceShadow) : ''}\n${s.fHead || ''}\n`);
    rf('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LOBES}`);
    if (s.fPomHead) rf('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${s.fPomHead}`);
    if (Q.level >= 2) rf('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SOFT_SHADOW}`);
    const pre = `
      #ifdef FLAT_SHADED
      gWN = normalize(cross(dFdx(vW), dFdy(vW)));
      #else
      gWN = transformDirectionByInverseViewMatrix(normalize(vNormal), viewMatrix);
      #ifdef DOUBLE_SIDED
      gWN *= gl_FrontFacing ? 1. : -1.;
      #endif
      #endif
    `;
    rf('#include <map_fragment>', pre + (s.fMap ?? '#include <map_fragment>') + '\n');
    if (s.fColor !== undefined) rf('#include <color_fragment>', s.fColor + '\n');
    if (s.fSurf) rf('#include <alphamap_fragment>', `${s.fSurf}\n#include <alphamap_fragment>`);
    if (Q.taa) {
      rf('#include <alphatest_fragment>', '#ifdef USE_ALPHATEST\ns3Cut(diffuseColor.a, alphaTest);\n#endif');
      rf('#include <alphahash_fragment>', '#ifdef USE_ALPHAHASH\ns3Cover(diffuseColor.a);\n#endif');
    }
    if (s.fRough) rf('#include <roughnessmap_fragment>', s.fRough + '\n');
    if (s.fMetal) rf('#include <metalnessmap_fragment>', s.fMetal + '\n');
    if (s.fNormal) rf('#include <normal_fragment_maps>', s.fNormal + '\n');
    if (s.fNormalPost) rf('#include <clearcoat_normal_fragment_begin>', `${s.fNormalPost}\n#include <clearcoat_normal_fragment_begin>`);
    if (s.fEmit) rf('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${s.fEmit}\n`);
    rf('#include <lights_fragment_begin>', lightsChunk(fig));
    rf('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${INDIRECT}${fig ? RIG_INDIRECT : ''}`);
    rf('#include <aomap_fragment>', `${fig ? RIG_AFTER : ''}\n#include <aomap_fragment>\n${s.fPre || ''}\n${fig ? FINISH_FIG : FINISH}\n${s.fLight || ''}`);
    rf('#include <opaque_fragment>', `${s.fEnd || ''}\n#include <opaque_fragment>`);
    rf('#include <fog_fragment>', (mat.blending === THREE.AdditiveBlending ? 'gl_FragColor.rgb *= 1. - fogAmt(vW) * gFog;' : 'gl_FragColor.rgb = mix(gl_FragColor.rgb, applyFog(gl_FragColor.rgb, vW), gFog);') + (Q.taa ? '\n#if defined(OPAQUE) || defined(ALPHA_TO_COVERAGE)\ngl_FragColor.a = gDither > .75 ? .5 : gDither > .25 ? .25 : 1.;\n#endif\n' : ''));
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = function () { const d = this.userData?.dither ?? s.dither; return `s3|${s.key}|${Q.key}|${s.fig ? 'F' : ''}${d === undefined ? '' : d ? 'D' : 'd'}|${prevKey}`; };
  specs.set(mat, s);
  mat.userData.s3 = true;
  if (!mat.defines) mat.defines = {};
  patched.add(mat);
  mat.addEventListener('dispose', () => patched.delete(mat));
  // clones keep their shading
  const clone = mat.clone;
  mat.clone = function () { const c = clone.call(this); const u = {}; for (const k in s.uniforms || {}) { const val = s.uniforms[k].value; u[k] = s.uniforms[k].shared || val?.isTexture ? s.uniforms[k] : { value: val?.clone ? val.clone() : val }; } c.userData = { ...this.userData }; if (hadPrev) { c.onBeforeCompile = prev; c.customProgramCacheKey = () => prevKey; } patch(c, { ...s, uniforms: u }); c.u = u; return c; };
  mat.u = s.uniforms || {};
  mat.needsUpdate = true;
  return mat;
}

// A depth material that follows the same vertex motion, for shadows of swaying things.
export function depthFor(key, s) {
  const m = new THREE.MeshDepthMaterial({ ...(s.params || {}) });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, s.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', () => `#include <common>\n${WIND}\n${s.vHead || ''}`)
      .replace('#include <begin_vertex>', () => `#include <begin_vertex>\n${s.vBegin || ''}`)
      .replace('#include <project_vertex>', () => `vec4 s3w = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
      s3w = instanceMatrix * s3w;
      #endif
      s3w = modelMatrix * s3w; ${s.vWorld || ''}
      vec4 mvPosition = viewMatrix * s3w; gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 's3d|' + key;
  return m;
}

// Dither written out by hand in shaders chained after ours follows the frame too. That is mostly
// see-through fading, which wants less history than hair does.
const HAND_DITHER = /fract\(\s*52\.9829189\s*\*\s*fract\(\s*dot\(\s*(gl_FragCoord\.xy|\w+)\s*,\s*vec2\(\s*0?\.06711056\s*,\s*0?\.00583715\s*\)\s*\)\s*\)\s*\)/g;
export const followDither = fs => fs.replace(HAND_DITHER, (m, at, i) => {
  if (at === 'gl_FragCoord.xy') return '(gDither = max(gDither, .5), s3Dither())';
  // noise someone else already moves with the frame only needs marking
  return new RegExp(`\\b${at}\\s*=\\s*gl_FragCoord`).test(fs) && !/return\s*$/.test(fs.slice(Math.max(0, i - 12), i)) ? `(gDither = 1., ${m})` : m;
});

// Textures are read a little finer, to make up for what gathering over time softens.
const BIAS = `uniform vec4 uTaa;
vec4 s3Tex(sampler2D t, vec2 p){ return texture(t, p, uTaa.w); }
vec4 s3Tex(sampler2D t, vec2 p, float b){ return texture(t, p, b + uTaa.w); }
vec4 s3Tex(highp sampler2DArray t, vec3 p){ return texture(t, p, uTaa.w); }
vec4 s3Tex(highp sampler2DArray t, vec3 p, float b){ return texture(t, p, b + uTaa.w); }
vec4 s3TexG(sampler2D t, vec2 p, vec2 x, vec2 y){ float k = exp2(uTaa.w); return textureGrad(t, p, x * k, y * k); }
vec4 s3TexG(highp sampler2DArray t, vec3 p, vec2 x, vec2 y){ float k = exp2(uTaa.w); return textureGrad(t, p, x * k, y * k); }
#undef texture2D
#define texture2D s3Tex
`;
// Cut-out coverage and lookup tables keep their own level of detail.
const UNBIASED = /^(tLeaf|uStrands?|tTab|uClass|tRig\w)$|lut|table|ramp/i;
export function biasTextures(fs) {
  if (!fs.includes('uniform vec4 uTaa;')) return fs;
  const ok = new Set(['map', 'normalMap', 'alphaMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']);
  for (const d of fs.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?sampler2D(?:Array)?\s+([\w\s,]+);/g)) for (const n of d[1].split(',')) ok.add(n.trim());
  // names declared as something else, or as a parameter, are left alone
  for (const d of fs.matchAll(/\b(?:[iu]sampler\w+|sampler(?:Cube|3D|2DShadow|2DArrayShadow)\w*)\s+(\w+)/g)) ok.delete(d[1]);
  for (const d of fs.matchAll(/[(,]\s*(?:in\s+)?(?:(?:highp|mediump|lowp)\s+)?sampler2D(?:Array)?\s+(\w+)/g)) ok.delete(d[1]);
  fs = fs.replace(/\b(texture2D|texture|textureGrad)\s*\(\s*(\w+)\s*,/g, (m, fn, n) => {
    if (UNBIASED.test(n)) return fn === 'texture2D' ? `texture(${n},` : m;
    return fn !== 'texture2D' && ok.has(n) ? `${fn === 'textureGrad' ? 's3TexG' : 's3Tex'}(${n},` : m;
  });
  return BIAS + fs.replace('uniform vec4 uTaa;', '');
}
// Fur and strand hair are too fine for one frame to resolve, however they are cut out.
const fine = (m, f) => {
  const d = m.defines || {}, own = m.userData.dither ?? specs.get(m)?.dither;
  if (own !== undefined) return !!own;
  return ('CAST_FUR' in d) || ('CAST_STRAND' in d && !('CAST_SOFT' in d)) || /^#define CAST_FUR\b/m.test(f);
};
const LATE = Symbol('s3late');
export function lateHook(mat) {
  if (mat[LATE] === mat.onBeforeCompile || !specs.has(mat)) return;
  const prev = mat.onBeforeCompile;
  mat[LATE] = mat.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    // someone who wraps onBeforeCompile after we did runs us twice
    if (!Q.taa || !sh.fragmentShader.includes('#define S3_TAA') || sh.fragmentShader.includes('#define texture2D s3Tex')) return;
    let f = biasTextures(followDither(sh.fragmentShader));
    if (fine(this, f)) f = f.replace('float gDither = 0.;', 'float gDither = 1.;');
    sh.fragmentShader = f;
  };
}
