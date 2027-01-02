// Groomed hair: layered clumps of strands, a shell beneath them and single hairs turned to face the camera.
// Light follows the direction of the strands: a white primary lobe, a coloured secondary lobe and light through
// the edges. Per vertex: cSurf = (kind 0 clump | 1 shell | 2 strand, root-to-tip, random, opacity), uv1 = strand direction.
import * as THREE from '../../vendor/three.module.min.js';
import { patch, sharedUniforms, inject, FX, EMIT, OUT, FADE, NOISE } from './material.js';

const VERT_PARS = /* glsl */`
attribute vec4 cCol; attribute vec4 cSurf; attribute vec2 uv1;
varying vec4 vC; varying vec4 vH; varying vec3 vBind; varying vec2 vHUv; varying vec3 vTan; flat varying float vKind;
uniform vec4 uHair3;
vec3 hOct(vec2 e) { e = e * 2.0 - 1.0; vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); return normalize(v); }
`;
const VERT_MAIN = /* glsl */`
vC = vec4(pow(cCol.rgb, vec3(2.2)), cCol.a);
vKind = cSurf.x; vH = vec4(cSurf.yzw / 255.0, 1.0); vBind = position; vHUv = uv;
vec3 hT = hOct(uv1);
`;
const VERT_POST = /* glsl */`
#ifdef USE_SKINNING
hT = normalize(mat3(skinMatrix) * hT);
#endif
vTan = normalize(mat3(modelViewMatrix) * hT);
if (cSurf.x > 1.5) {
  // a single hair: widen across the view, never thinner than a pixel, fading instead
  vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz, wt = normalize(mat3(modelMatrix) * hT), toCam = cameraPosition - wp;
  float dist = length(toCam), w = abs(uv.x) * length(modelMatrix[0].xyz), px = dist / projectionMatrix[1][1] * uHair3.x;
  float ww = max(w, px); vH.w = w / ww;
  vec3 sd = cross(wt, toCam / dist); sd = sd / max(length(sd), 1e-4);
  transformed += (inverse(mat3(modelMatrix)) * (sd * sign(uv.x) * ww));
}
`;
const FRAG_PARS = /* glsl */`
uniform sampler2D uHairT; uniform vec4 uHair, uHair2, uHair3, uFx1, uFx2, uFx3, uBody; uniform vec3 uSheen; uniform float uTime, uGlow;
varying vec4 vC; varying vec4 vH; varying vec3 vBind; varying vec2 vHUv; varying vec3 vTan; flat varying float vKind;
vec3 hTan; float hShift, hAO, hSpec, hThru;
${NOISE}
`;
const DIRECT = /* glsl */`
void RE_Direct_Hair(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cN, const in PhysicalMaterial m, inout ReflectedLight o) {
  float nl = dot(N, L.direction);
  vec3 T = hTan, H = normalize(L.direction + V);
  float tl = dot(T, L.direction), kk = sqrt(max(0.0, 1.0 - tl * tl));
  float wrapd = saturate(nl * 0.65 + 0.35);
  float d = wrapd * wrapd * mix(1.0, kk * 1.15, 0.25);
  o.directDiffuse += d * L.color * m.diffuseColor * RECIPROCAL_PI * mix(0.35, 1.0, hAO);
  // light carried through the mass and out at its rim
  float back = pow(saturate(dot(V, -L.direction)), 3.0);
  o.directDiffuse += (back * 0.8 + 0.12 * saturate(-nl)) * hThru * L.color * m.diffuseColor * m.diffuseColor * 1.5 * RECIPROCAL_PI * hAO;
  vec3 T1 = normalize(T + N * (hShift - 0.1)), T2 = normalize(T + N * (hShift + 0.14));
  float a1 = dot(T1, H), a2 = dot(T2, H);
  float s1 = pow(sqrt(max(0.0, 1.0 - a1 * a1)), uHair.x), s2 = pow(sqrt(max(0.0, 1.0 - a2 * a2)), uHair.x * 0.3);
  float vis = smoothstep(-0.15, 0.45, nl) * hAO * hSpec;
  vec3 sp = (s1 * uHair.y * uSheen + s2 * uHair.z * (m.diffuseColor * 2.0 + 0.01)) * vis * L.color;
  o.directSpecular += sp / (1.0 + sp);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;
const SURF = /* glsl */`
int ci = 8, mode = 2; int kind = int(vKind + 0.5);
vec3 albedo = vC.rgb; float cAO = vC.a, cRough = 0.5, cMetal = 0.0, cSss = 0.0, cSheen = 0.0, cHair = 1.0; vec2 dn = vec2(0.0);
vec4 ht = vec4(0.5, 0.5, 0.5, 1.0); float ha = 1.0;
#ifdef H_MAP
vec2 huv = kind == 1 ? vec2(fract(vHUv.x) * 0.245 + 0.7525, fract(vHUv.y) * 0.98 + 0.01) : vHUv;
vec2 gx = dFdx(vHUv), gy = dFdy(vHUv); if (kind == 1) { gx *= vec2(0.245, 0.98); gy *= vec2(0.245, 0.98); }
#ifdef GFX
ht = textureGrad(uHairT, huv, gx * exp2(GFX_LODBIAS), gy * exp2(GFX_LODBIAS));
#else
ht = textureGrad(uHairT, huv, gx, gy);
#endif
vec2 tsz = vec2(textureSize(uHairT, 0));
float mip = max(0.0, 0.5 * log2(max(max(dot(gx * tsz, gx * tsz), dot(gy * tsz, gy * tsz)), 1e-8)));
if (kind == 0) ha = min(1.0, ht.a * (1.0 + mip * 0.2)) * vH.z;
if (kind == 1) ha = saturate(vH.z * 1.6 - (1.0 - ht.r) * 0.6 * (1.0 - vH.z));
#else
if (kind == 0) ha = vH.z;
#endif
if (kind == 2) { ht = vec4(0.6, vH.y, 0.8, 1.0); ha = vH.z * vH.w; }
#ifdef H_FRINGE
if (ha < 0.04) discard;
diffuseColor.a = saturate(ha * 1.3);
#elif defined(GFX) && defined(GFX_LODBIAS)
// coverage spread over frames; each clump has its own pattern so layers fill one another's gaps
vec2 hpx = gl_FragCoord.xy + floor(vH.y * 61.0) * vec2(7.0, 13.0);
if (kind == 2) { if (!gCoverage(saturate(ha * 1.3), uHair2.w, hpx)) discard; }
else if (!gSoftCut(ha, uHair2.w, 0.5, hpx)) discard;
#else
#ifdef H_A2C
float hcov = saturate((ha - uHair2.w) / clamp(fwidth(ha), 0.12, 0.5) + 0.5);
if (hcov < 0.1) discard;
diffuseColor.a = hcov;
#else
if (ha < uHair2.w) discard;
#endif
#endif
float along = vH.x;
albedo *= mix(1.0, 0.45 + 1.1 * ht.r, uHair2.y) * mix(uHair2.x, 1.08, smoothstep(0.0, 0.5, along));
albedo += vec3(0.006, 0.005, 0.0045);
hAO = cAO * mix(0.7, 1.0, ht.b);
hShift = (ht.r - 0.5) * 0.08 + (vH.y - 0.5) * 0.03;
hSpec = (0.75 + 0.5 * ht.r) * (kind == 1 ? 0.7 : kind == 2 ? 0.5 : 1.0);
hThru = uHair.w * (kind == 1 ? 0.3 : 0.5 + 0.5 * along);
`;
const NORMAL = /* glsl */`
vec3 hT0 = normalize(vTan); hTan = normalize(hT0 - normal * dot(hT0, normal) + 1e-5);
hSpec *= cHair;
`;
const PRE = /* glsl */`
#ifdef GFX
gOcc = 0.35 + 0.65 * hAO; gCharK = uHair3.y;
#endif
`;
const END = /* glsl */`
{
  reflectedLight.indirectDiffuse *= hAO * uHair2.z;
  float nv = saturate(dot(normal, geometryViewDir));
  // soft anisotropic sheen from the surroundings
  float tv = dot(hTan, geometryViewDir), rim = pow(1.0 - nv, 3.0);
  vec3 amb = reflectedLight.indirectDiffuse / max(albedo, vec3(0.02));
  reflectedLight.indirectSpecular = amb * (0.012 + albedo * 0.5) * uHair3.z * hAO * (1.0 - tv * tv) * (0.6 + rim);
  reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * rim * 0.8 * hThru;
}
`;

let ready = null; const tex = { value: null };
export function loadHair(R) {
  if (ready) return ready;
  if (typeof document === 'undefined' || !R?.assets?.texture || (R.q?.level ?? 3) === 0) return Promise.resolve(null);
  return (ready = R.assets.texture('assets/heroes/hair.webp', { srgb: false, flipY: false, aniso: 8 }).then(t => (tex.value = t)).catch(e => { console.warn('cast hair', e); return null; }));
}

// o: { gloss, spec, spec2, thru, sheen, root, contrast, ambient, cut, fill, env }
export function hairMaterial(R, U, o = {}, fringe = false) {
  // Under temporal antialiasing coverage is spread over frames. Elsewhere single hairs are blended.
  const lvl = R?.q?.level ?? 3, map = !!tex.value, temporal = !!R?.q?.taa;
  if (temporal) fringe = false;
  const a2c = !fringe && !temporal && lvl >= 3 && !!R?.renderer?.getContext?.().getContextAttributes?.()?.antialias;
  const h = R?.renderer?.domElement?.height || 800;
  const uni = { ...U, uTime: sharedUniforms.uTime, uHairT: tex,
    uHair: { value: new THREE.Vector4(o.gloss ?? 90, o.spec ?? 0.05, o.spec2 ?? 0.25, o.thru ?? 0.6) },
    uHair2: { value: new THREE.Vector4(o.root ?? 0.6, o.contrast ?? 0.8, o.ambient ?? 1, o.cut ?? 0.45) },
    uHair3: { value: new THREE.Vector4(1.0 / Math.max(h, 400), o.fill ?? 0.8, o.env ?? 1, 0) },
    uSheen: { value: new THREE.Color(o.sheen ?? '#fff4ea') } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, side: THREE.DoubleSide }); mat.name = 'cast_hair';
  if (fringe) Object.assign(mat, { transparent: true, depthWrite: false });
  if (a2c) mat.alphaToCoverage = true;
  const defs = (map ? '#define H_MAP\n' : '') + (fringe ? '#define H_FRINGE\n' : '') + (a2c ? '#define H_A2C\n' : '') + '#define cPatched 1\n';
  const out = patch(R, mat, `castHair3|${map ? 1 : 0}${fringe ? 1 : 0}${a2c ? 1 : 0}`, uni, sh => {
    sh.vertexShader = inject(inject(inject(sh.vertexShader, '#include <common>', VERT_PARS), '#include <begin_vertex>', VERT_MAIN), '#include <skinning_vertex>', VERT_POST);
    let f = sh.fragmentShader;
    f = inject(f, '#include <common>', FRAG_PARS);
    f = inject(f, '#include <lights_physical_pars_fragment>', DIRECT);
    f = inject(f, '#include <clipping_planes_fragment>', FADE);
    f = inject(f, '#include <color_fragment>', SURF + FX + 'diffuseColor.rgb = albedo;');
    f = inject(f, '#include <roughnessmap_fragment>', 'roughnessFactor = cRough;');
    f = inject(f, '#include <metalnessmap_fragment>', 'metalnessFactor = cMetal;');
    f = inject(f, '#include <normal_fragment_begin>', 'normal = normalize(vNormal); nonPerturbedNormal = normal;');
    f = inject(f, '#include <normal_fragment_maps>', NORMAL);
    f = inject(f, '#include <emissivemap_fragment>', 'float cIrid = 0.0, cFilm = 0.0, h = 0.0; vec4 cc = vec4(0.0), vS = vec4(0.0);' + EMIT);
    f = inject(f, '#include <lights_fragment_begin>', PRE, true);
    f = inject(f, '#include <aomap_fragment>', END);
    f = inject(f, '#include <opaque_fragment>', OUT, true);
    sh.fragmentShader = defs + f;
  });
  if (a2c) out.alphaToCoverage = true;
  if (fringe) { out.transparent = true; out.depthWrite = false; out.forceSinglePass = true; }
  out.userData.hair = uni; out.userData.reactive = false;
  return out;
}

// A smooth hull over the clumps, written to depth alone once the hair is drawn, so that screen-space occlusion
// sees one soft mass and not every gap between strands.
export function hairHull() {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true });
  m.name = 'cast_hair_hull'; return m;
}
