// Support for strand and card hair: coverage that temporal antialiasing resolves, strands held
// at a pixel wide, soft self-shadowing and light through the edges. See README "Skin and hair in close-up".
import * as THREE from '../vendor/three.module.min.js';
import { COMMON } from './shaders.js';

// Vertex stage. Needs projectionMatrix.
export const HAIR_VERT = /* glsl */`
#ifndef MX_HAIR_V
#define MX_HAIR_V
// Metres one pixel covers at view depth z.
float mxPixelM(float z){ return 2.0 * max(z, 1e-3) / (projectionMatrix[1][1] * max(MX_VIEW.y, 1.0)); }
// A strand thinner than a pixel is drawn a pixel wide and covers that share of it.
// width: full width in metres. Returns (width to draw, coverage).
vec2 mxStrand(float width, float z){
  float least = mxPixelM(z) * max(MX_VIEW.z, 0.5);
  float w = max(width, least);
  return vec2(w, clamp(width / max(w, 1e-7), 0.0, 1.0));
}
// Offset from the centre line to one edge of a camera-facing ribbon, in view space.
// side -1..1. Returns the offset; coverage in w.
vec4 mxStrandEdge(vec3 p, vec3 t, float side, float width){
  vec2 s = mxStrand(width, -p.z);
  vec3 n = cross(t, normalize(-p)); float l = dot(n, n);
  n = l > 1e-10 ? n * inversesqrt(l) : vec3(1.0, 0.0, 0.0);
  return vec4(n * (side * 0.5 * s.x), s.y);
}
#endif
`;

// Fragment stage.
export const HAIR_FRAG = /* glsl */`
#ifndef MX_HAIR_F
#define MX_HAIR_F
// Noise for one strand or card. Each has its own, so layers in front of one another add up to
// the right coverage instead of all passing or failing together.
float mxHairNoise(vec2 px, float id){
  float o = fract(id * 0.61803398875 + 0.137);
  return fract(mxIgn(px + floor(o * 61.0) * vec2(7.0, 13.0)) + o + MX_TAA.y);
}
// True when this fragment of coverage a is drawn. Without temporal antialiasing, a cut at cut.
bool mxHairCover(float a, float id, float cut){
  #ifdef MX_CLOSEUP
  mxCoverA = a;
  #endif
  if (MX_TAA.z > 0.5) return a > mxHairNoise(gl_FragCoord.xy, id) * 0.98 + 0.01;
  return a >= cut;
}
// Coverage across a ribbon: x runs -1..1 from edge to edge.
float mxStrandProfile(float x){ return 1.0 - smoothstep(0.55, 1.0, abs(x)); }
// Keeps the coverage of card textures whose mips have thinned them out.
float mxHairMip(float a, vec2 uv, vec2 texels){
  vec2 dx = dFdx(uv * texels), dy = dFdy(uv * texels);
  float mip = max(0.0, 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-8)));
  return min(1.0, a * (1.0 + mip * 0.25));
}

// ---- shading of fibres after Karis 2016. T runs along the strand toward the tip.
float mxLobe(float b, float th){ return exp(-0.5 * th * th / (b * b)) / (2.5066283 * b); }
float mxHairF(float c){ float m = clamp(1.0 - c, 0.0, 1.0), m2 = m * m; return 0.0465 + 0.9535 * m2 * m2 * m; }
// Returns specular in spec and the light scattered many times inside the hair as the result.
// shift moves the lobes along the strand; back scales light coming through from behind.
vec3 mxHairShade(vec3 base, float rough, vec3 L, vec3 V, vec3 T, vec3 N, float shift, float back, float ao, out vec3 spec){
  float vl = dot(V, L), sl = clamp(dot(T, L), -1.0, 1.0), sv = clamp(dot(T, V), -1.0, 1.0);
  float cd = max(cos(0.5 * abs(asin(sv) - asin(sl))), 0.2);
  vec3 Lp = L - sl * T, Vp = V - sv * T;
  float cp = dot(Lp, Vp) * inversesqrt(dot(Lp, Lp) * dot(Vp, Vp) + 1e-4), ch = sqrt(clamp(0.5 + 0.5 * cp, 0.0, 1.0));
  float n = 1.19 / cd + 0.36 * cd, B = clamp(rough, 0.08, 1.0); B *= B;
  float s = sl + sv;
  // R: off the surface
  float a1 = -0.07 + shift;
  spec = vec3(mxLobe(B * 1.4142 * max(ch, 0.2), s - a1) * 0.25 * ch * mxHairF(sqrt(clamp(0.5 + 0.5 * vl, 0.0, 1.0))));
  // TT: straight through
  float a2 = 0.035 + shift * 0.5, h = ch * (1.0 + (1.0 / n) * (0.6 - 0.8 * cp)) ;
  float f = mxHairF(cd * sqrt(clamp(1.0 - h * h, 0.0, 1.0))); f = (1.0 - f) * (1.0 - f);
  spec += pow(max(base, vec3(0.002)), vec3(0.5 * sqrt(clamp(1.0 - (h / n) * (h / n), 0.0, 1.0)) / cd)) * (mxLobe(B * 0.5, s - a2) * exp(-3.65 * cp - 3.98) * f * back);
  // TRT: once around inside
  float a3 = 0.14 + shift * 2.0, f3 = mxHairF(cd * 0.5);
  spec += pow(max(base, vec3(0.002)), vec3(0.8 / cd)) * (mxLobe(B * 2.0, s - a3) * exp(17.0 * cp - 16.78) * (1.0 - f3) * (1.0 - f3) * f3);
  spec = min(max(spec, 0.0), vec3(4.0));
  // multiple scattering
  vec3 fn = V - T * sv + N * 0.5; fn = dot(fn, fn) > 1e-8 ? normalize(fn) : N;
  float wrap = clamp((dot(fn, L) + 1.0) / 4.0, 0.0, 1.0), kk = clamp(1.0 - abs(sl), 0.0, 1.0);
  float l = max(dot(base, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  float sc = 0.3183 * mix(wrap, kk, 0.33);
  return sqrt(max(base, 0.0)) * mix(vec3(1.0), pow(max(base / l, 0.0), vec3(1.0 - ao)), 0.5) * sc * 0.6 + base * sc;
}
#endif
`;

// For the depth material of hair: strands cast in proportion to their coverage.
export const HAIR_DEPTH = /* glsl */`
#ifndef MX_HAIR_D
#define MX_HAIR_D
bool mxHairCast(float a, float id){
  vec3 p = fract(vec3(floor(gl_FragCoord.xy), id * 17.0) * 0.1031); p += dot(p, p.zyx + 31.32);
  return a > fract((p.x + p.y) * p.z) * 0.9 + 0.05;
}
#endif
`;

/** Adds the hair helpers to a shader in onBeforeCompile. */
export function useHair(sh) {
  if (!sh.vertexShader.includes('#define MX_HAIR_V')) sh.vertexShader = COMMON + HAIR_VERT + sh.vertexShader;
  if (!sh.fragmentShader.includes('#define MX_HAIR_F')) sh.fragmentShader = COMMON + HAIR_FRAG + sh.fragmentShader;
  return sh;
}
// Whether a shader calls for them.
export const wantsHair = sh => /\bmx(Hair(Noise|Cover|Mip|Shade)|Strand(Edge|Profile)?|PixelM)\s*\(/.test(sh.fragmentShader) || /\bmx(Strand(Edge)?|PixelM)\s*\(/.test(sh.vertexShader);

const STRAND_ATTR = /* glsl */`
attribute vec3 aTangent; // along the strand, toward the tip
attribute vec4 aStrand;  // side -1..1, width in metres, root 0 .. tip 1, random 0..1
`;
const strandVert = o => /* glsl */`
${o.pars || ''}
${STRAND_ATTR}
uniform vec4 uStrand; // width scale, least coverage, light from behind, occlusion at the root
vec3 mxStrandPos(vec3 p, out vec3 t){
  t = aTangent;
  ${o.move || ''}
  return p;
}
`;

/**
 * A material for real strands drawn as ribbons: two vertices per point on the centre line, with
 * attributes aTangent and aStrand. o: {color, tip, roughness, width, back, ao, minCover, move, pars, uniforms, key}
 * `move` is GLSL that may change `p` and `t` (object space) for motion.
 */
export function strandMaterial(o = {}) {
  const U = {
    ...(o.uniforms || {}),
    uStrand: { value: new THREE.Vector4(o.width ?? 1, o.minCover ?? 0.02, o.back ?? 1, o.ao ?? 0.35) },
    uRoot: { value: new THREE.Color(o.color ?? '#2a1c14') }, uTip: { value: new THREE.Color(o.tip ?? o.color ?? '#3a281c') },
  };
  const m = new THREE.MeshStandardMaterial({ roughness: o.roughness ?? 0.38, metalness: 0, side: THREE.DoubleSide });
  m.userData.strands = true; m.userData.character = true; m.userData.finish = false; m.userData.u = U; m.userData.strand = { move: o.move, pars: o.pars, key: o.key };
  const key = 'mxstrand:' + (o.key || (o.move || '') + (o.pars || ''));
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    useHair(sh);
    sh.vertexShader = strandVert(o) + 'varying vec4 vStrand; varying vec3 vStrandT;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', 'vec3 mxT; vec3 transformed = mxStrandPos(position, mxT);')
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  #ifdef USE_SKINNING
  mxT = mat3(skinMatrix) * mxT;
  #endif
  vStrandT = normalize(mat3(modelViewMatrix) * mxT + vec3(0.0, 1e-6, 0.0));
  vec4 e = mxStrandEdge(mvPosition.xyz, vStrandT, aStrand.x, aStrand.y * uStrand.x);
  mvPosition.xyz += e.xyz; gl_Position = projectionMatrix * mvPosition;
  vStrand = vec4(aStrand.x, e.w, aStrand.z, aStrand.w);
}`);
    let fs = ('varying vec4 vStrand; varying vec3 vStrandT; uniform vec4 uStrand; uniform vec3 uRoot, uTip;\nfloat mxHAo = 1.0;\n' + sh.fragmentShader)
      .replace('#include <color_fragment>', `if (vStrand.y < uStrand.y || !mxHairCover(vStrand.y * mix(1.0, mxStrandProfile(vStrand.x), smoothstep(0.8, 1.0, vStrand.y)), vStrand.w * 97.0, 0.35)) discard;
diffuseColor.rgb = mix(uRoot, uTip, vStrand.z) * (0.8 + 0.4 * vStrand.w);
mxHAo = mix(uStrand.w, 1.0, vStrand.z);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_pars_fragment>', () => THREE.ShaderChunk.lights_physical_pars_fragment + `
void mxStrandDirect(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight){
  vec3 sp; vec3 d = mxHairShade(material.diffuseColor, material.roughness, directLight.direction, geometryViewDir, normalize(vStrandT), geometryNormal, (vStrand.w - 0.5) * 0.08, uStrand.z, mxHAo, sp);
  reflectedLight.directDiffuse += directLight.color * d * mix(0.5, 1.0, mxHAo);
  reflectedLight.directSpecular += directLight.color * sp * mxHAo;
}
#undef RE_Direct
#define RE_Direct mxStrandDirect`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= mxHAo; reflectedLight.indirectSpecular *= 0.15 * mxHAo;');
    sh.fragmentShader = fs;
  };
  return m;
}

/** Depth material to go with strandMaterial: mesh.customDepthMaterial = strandDepth(material). */
export function strandDepth(m, o = {}) {
  o = { ...(m.userData.strand || {}), ...o };
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  d.userData.strands = true;
  const U = m.userData.u;
  d.customProgramCacheKey = () => 'mxstranddepth:' + (o.key || (o.move || '') + (o.pars || ''));
  d.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = strandVert(o) + 'varying float vStrandR;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', 'vec3 mxT; vec3 transformed = mxStrandPos(position, mxT); vStrandR = aStrand.w;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  #ifdef USE_SKINNING
  mxT = mat3(skinMatrix) * mxT;
  #endif
  vec3 tv = mat3(modelViewMatrix) * mxT, n = cross(tv, vec3(0.0, 0.0, 1.0));
  mvPosition.xyz += n / max(length(n), 1e-5) * aStrand.x * max(aStrand.y * uStrand.x, ${(o.least ?? 0.0008).toFixed(5)}) * 0.5;
  gl_Position = projectionMatrix * mvPosition;
}`);
    // motion vectors are drawn from the same code and want every strand
    sh.fragmentShader = HAIR_DEPTH + 'varying float vStrandR;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n#ifndef MX_VELOCITY\nif (!mxHairCast(${(o.opacity ?? 0.7).toFixed(2)}, vStrandR)) discard;\n#endif`);
  };
  return d;
}

/** Builds ribbon geometry from polylines: [{points: [[x,y,z],...], width, tip, normal}]. For tools and tests. */
export function strandGeometry(strands, centre = [0, 0, 0]) {
  let nv = 0, ni = 0; for (const s of strands) { nv += s.points.length * 2; ni += (s.points.length - 1) * 6; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), T = new Float32Array(nv * 3), A = new Float32Array(nv * 4), I = new Uint32Array(ni);
  let v = 0, k = 0, seed = 1;
  const t = new THREE.Vector3(), n = new THREE.Vector3();
  for (const s of strands) {
    seed = (seed * 16807) % 2147483647; const r = seed / 2147483647, L = s.points.length, w = s.width ?? 0.0001, tip = s.tip ?? 0.3;
    for (let i = 0; i < L; i++) {
      const p = s.points[i], a = s.points[Math.max(0, i - 1)], b = s.points[Math.min(L - 1, i + 1)], u = i / (L - 1);
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (s.normal) n.fromArray(s.normal); else n.set(p[0] - centre[0], p[1] - centre[1], p[2] - centre[2]).normalize();
      for (const side of [-1, 1]) {
        P.set(p, v * 3); n.toArray(N, v * 3); t.toArray(T, v * 3); A.set([side, w * (1 + (tip - 1) * u), u, r], v * 4); v++;
      }
      if (i < L - 1) { const q = v - 2; I.set([q, q + 1, q + 2, q + 1, q + 3, q + 2], k); k += 6; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('aTangent', new THREE.BufferAttribute(T, 3)); g.setAttribute('aStrand', new THREE.BufferAttribute(A, 4));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}
