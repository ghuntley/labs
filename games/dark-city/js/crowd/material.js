// The surface and the skeleton of everyone in a crowd: bones read from a texture, one atlas for all,
// lit by the renderer's own lamps.
import * as THREE from '../vendor/three.js';
import { TUNE as T } from './tuning.js';

const f = v => (+v).toFixed(4);
export function patch(src, inc, code, mode = 'after') {
  const tag = `#include <${inc}>`;
  if (!src.includes(tag)) return src;
  return src.replace(tag, mode === 'after' ? `${tag}\n${code}\n` : mode === 'before' ? `${code}\n${tag}` : code);
}

// What a mode decides for each instance.
const INST = `
struct CrI { vec3 pos; float yaw; vec2 scl; int f0; int f1; float ft; int g0; int g1; float gt; float gw; bool still; vec2 look; vec3 pivot; vec2 sway; float grow; };
`;

function vertPars(P, mode, infl, blend, pull) {
  return `
${pull ? `uniform highp sampler2D tVerts; uniform vec2 uPull[${P.figs.length}];
vec3 crPos, crNor; vec2 crUv; vec4 aJ, aW, aC;
vec4 crV(int i, int k) { return texelFetch(tVerts, ivec2((i & 255) * 4 + k, i >> 8), 0); }` : `attribute vec4 aJ; attribute vec4 aW; attribute vec4 aC;
#define crPos position
#define crNor normal`}
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD;
uniform highp sampler2D tBones;
varying vec4 vCrC; varying vec4 vCrI; varying vec3 vCrL;
${INST}
ivec2 crAt(int fr, int b) { return ivec2(((fr % ${P.per}) * ${P.nb} + b) * 3, fr / ${P.per}); }
void crBone(int fr, int b, float w, inout vec4 r0, inout vec4 r1, inout vec4 r2) {
  ivec2 a = crAt(fr, b);
  r0 += texelFetch(tBones, a, 0) * w; r1 += texelFetch(tBones, a + ivec2(1, 0), 0) * w; r2 += texelFetch(tBones, a + ivec2(2, 0), 0) * w;
}
void crFrame(int f0, int f1, float t, int b, float w, inout vec4 r0, inout vec4 r1, inout vec4 r2) {
  crBone(f0, b, w * (1.0 - t), r0, r1, r2);
  if (t > 0.004) crBone(f1, b, w * t, r0, r1, r2);
}
mat3 crTurn(float yaw, float pitch) {
  float cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
  return mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
}
${mode.vpars}
// Where this vertex stands, in the space of the crowd.
void crPlace(CrI I, out vec3 P, out vec3 N) {
  vec3 p = crPos, n = crNor;
  if (aC.w > 0.0) {
    mat3 H = crTurn(I.look.x * aC.w, I.look.y * aC.w); p = H * ((p - I.pivot) * mix(1.0, I.grow, aC.w)) + I.pivot; n = H * n;
  }
  if (!I.still) {
    vec4 r0 = vec4(0.0), r1 = vec4(0.0), r2 = vec4(0.0);
    vec4 W = aW;
    ${infl < 4 ? `${infl < 3 ? 'W.z = 0.0;' : ''} W.w = 0.0; W /= max(W.x + W.y + W.z, 1e-3);` : ''}
    for (int k = 0; k < ${infl}; k++) {
      float w = W[k]; if (w <= 0.0) break;
      int b = int(aJ[k] + 0.5);
      ${blend ? `crFrame(I.f0, I.f1, I.ft, b, w * (1.0 - I.gw), r0, r1, r2); if (I.gw > 0.004) crFrame(I.g0, I.g1, I.gt, b, w * I.gw, r0, r1, r2);` : 'crFrame(I.f0, I.f1, I.ft, b, w, r0, r1, r2);'}
    }
    vec4 q = vec4(p, 1.0);
    p = vec3(dot(r0, q), dot(r1, q), dot(r2, q)); n = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n));
  }
  float h = max(p.y, 0.0); p.xz += I.sway * h * h * 0.3;
  p *= vec3(I.scl.x, I.scl.y, I.scl.x);
  float c = cos(I.yaw), s = sin(I.yaw); mat2 R = mat2(c, -s, s, c);
  p.xz = R * p.xz; n.xz = R * n.xz;
  P = p + I.pos; N = n;
}
`;
}

const ARGS = 'const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight o';

// o: { key, mode, infl, blend, fade, cheap, alien, rim, fill, uniforms, shadow }
export function crowdMaterial(R, P, o) {
  const mode = o.mode, infl = o.infl || 4, lvl = R.q?.level ?? 2;
  const m = new THREE.MeshStandardMaterial({ map: P.maps.c, normalMap: o.cheap ? null : P.maps.n, roughness: 0.7, metalness: 0 });
  m.normalScale.set(1, -1);
  const U = { ...(o.pull ? { tVerts: { value: o.pull.tex }, uPull: { value: o.pull.start.map((s, i) => new THREE.Vector2(s, o.pull.count[i])) } } : {}), tBones: { value: P.bones3 }, tCrN: { value: P.maps.n }, tCrM: { value: P.maps.m }, ...o.uniforms };
  const third = P.third || 'sheen';
  const scatter = o.alien ? 'vec3(0.16, 0.17, 0.2)' : 'vec3(0.34, 0.18, 0.12)';
  const extra = `
void crExtra(const in IncidentLight l, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight o) {
  float nl = dot(N, l.direction);
  if (cSkin > 0.01) {
    vec3 w = ${scatter};
    vec3 sc = max((vec3(nl) + w) / ((1.0 + w) * (1.0 + w)), 0.0) - max(nl, 0.0);
    o.directDiffuse += l.color * max(sc, 0.0) * m.diffuseColor * RECIPROCAL_PI * cSkin * cAO;
  }
  if (cSheen > 0.01) {
    float fr = 1.0 - saturate(dot(N, V)); fr = fr * fr * fr;
    o.directDiffuse += l.color * fr * cSheen * saturate(nl * 0.6 + 0.4) * (m.diffuseColor * 1.6 + 0.025) * RECIPROCAL_PI;
  }
  ${mode.extra || ''}
}`;
  const apply = s => {
    Object.assign(s.uniforms, U);
    const host = s.fragmentShader.includes('void gDirect(') && s.fragmentShader.includes('gRimK');
    const pull = o.pull;
    let v = patch(s.vertexShader, 'common', vertPars(P, mode, pull ? 2 : infl, !!o.blend, !!pull));
    const fetch = pull ? `{ vec2 pr = uPull[int(${mode.fig} + 0.5)]; int ci = int(position.x + 0.5); int vi = int(pr.x + 0.5) + (ci < int(pr.y + 0.5) ? ci : 0);
      vec4 a = crV(vi, 0), b = crV(vi, 1), c = crV(vi, 2), d = crV(vi, 3);
      crPos = a.xyz; crNor = b.xyz; crUv = vec2(a.w, b.w); aJ = vec4(c.xy, 0.0, 0.0); aW = vec4(c.z, 1.0 - c.z, 0.0, 0.0); aC = vec4(d.xyz, c.w); }
      #ifdef USE_MAP
      vMapUv = crUv;
      #endif
      #ifdef USE_NORMALMAP
      vNormalMapUv = crUv;
      #endif` : '';
    v = patch(v, 'beginnormal_vertex', `${fetch}
      CrI crI; crInstance(crI); vec3 crP; crPlace(crI, crP, objectNormal);
      vCrC = vec4(aC.xyz, iB.z); vCrL = crPos; vCrI = vec4(0.0); ${mode.vary || ''}`);
    v = patch(v, 'begin_vertex', 'transformed = crP;');
    if (mode.shadow) v = patch(v, 'shadowmap_vertex', mode.shadow);
    s.vertexShader = v;
    if (s.shadowPass) return;

    let fr = patch(s.fragmentShader, 'common', `
uniform sampler2D tCrN; uniform sampler2D tCrM;
varying vec4 vCrC; varying vec4 vCrI; varying vec3 vCrL;
float cSkin = 0.0, cEye = 0.0, cHair = 0.0, cSheen = 0.0, cAO = 1.0;
${s.fragmentShader.includes('G_TAA') ? '' : `#define G_LODBIAS 0.0
float gDither(vec2 px) { return fract(52.9829189 * fract(dot(floor(px), vec2(0.06711056, 0.00583715)))); }`}
${mode.fpars || ''}`);
    if (o.fade) fr = patch(fr, 'clipping_planes_fragment', `{ float d = gDither(gl_FragCoord.xy); if (vCrC.w > 0.0 ? d >= vCrC.w : d < -vCrC.w) discard; }`);
    fr = patch(fr, 'map_fragment', `
diffuseColor *= texture(map, vMapUv, G_LODBIAS);
vec3 crN = texture(tCrN, vMapUv, G_LODBIAS).xyz; vec3 crM = texture(tCrM, vMapUv).xyz;
cAO = crM.r; cSkin = crM.g; cHair = vCrC.z; cSheen = ${third === 'sheen' ? 'crM.b' : 'vCrC.x'} * 1.5;
float crRough = crN.z;
${mode.color || ''}`);
    fr = fr.replace('#include <map_fragment>\n', '');
    fr = patch(fr, 'roughnessmap_fragment', 'float roughnessFactor = clamp(crRough, 0.08, 1.0);', 'replace');
    fr = patch(fr, 'metalnessmap_fragment', 'float metalnessFactor = vCrC.y;', 'replace');
    if (!o.cheap) fr = patch(fr, 'normal_fragment_maps', `{ vec3 mapN; mapN.xy = (crN.xy * 2.0 - 1.0) * normalScale * ${f(o.bump ?? 1)};
      mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }`, 'replace');
    fr = patch(fr, 'lights_physical_fragment', `material.specularColor = mix(material.specularColor, vec3(${f(o.spec ?? 0.03)}), cSkin);
      material.specularF90 = mix(material.specularF90, 0.5, max(saturate(cSheen), cHair)); material.specularColor *= 1.0 - 0.6 * cHair;`);
    if (host) {
      fr = patch(fr, 'transmission_pars_fragment', `${extra}
void crDirect(${ARGS}) { IncidentLight L = l; ${mode.light || ''} gDirect(L, P, N, V, CN, m, o); ${o.cheap && lvl < 2 ? '' : 'crExtra(L, N, V, m, o);'} }
#define gDirect crDirect`, 'before');
      fr = patch(fr, 'lights_fragment_begin', `gAO = cAO; gRimK = ${f(o.rim ?? 1)} * mix(0.3, 1.0, cAO) * (1.0 - 0.6 * cHair); gFill = ${f(o.fill ?? 1)} * cAO; ${mode.pre || ''}`, 'before');
      fr = patch(fr, 'aomap_fragment', `reflectedLight.directSpecular *= mix(0.4, 1.0, cAO);\n${mode.post || ''}`);
    } else {
      fr = patch(fr, 'lights_physical_pars_fragment', `${extra}
void crDirect(${ARGS}) { IncidentLight L = l; ${mode.light || ''} RE_Direct_Physical(L, P, N, V, CN, m, o); crExtra(L, N, V, m, o); }
#undef RE_Direct
#define RE_Direct crDirect`);
      fr = patch(fr, 'aomap_fragment', `reflectedLight.indirectDiffuse *= cAO; reflectedLight.indirectSpecular *= cAO;\n${mode.post || ''}`);
    }
    s.fragmentShader = fr;
  };
  m.userData.noBatch = true; m.userData.dither = false;
  const key = `crowd-${o.key}-${infl}${o.blend ? 'b' : ''}${o.fade ? 'f' : ''}${o.cheap ? 'c' : ''}${o.pull ? 'p' : ''}`;
  m.name = key;
  if (R.extend) return R.extend(m, key, apply, { shadow: !!o.shadow, actor: true, kind: 'none' }) || m;
  m.onBeforeCompile = apply; m.customProgramCacheKey = () => key;
  return m;
}

// Soft dark patches beneath many feet, in one draw.
export function contactShadows(max) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  g.index = q.index; g.setAttribute('position', q.attributes.position);
  const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec4 iA; attribute vec4 iB; varying vec2 vU; varying float vK;
      void main() { vU = position.xz * 2.0; vK = iB.z; vec2 p = position.xz * iB.xy; float c = cos(iA.w), s = sin(iA.w);
        p = mat2(c, -s, s, c) * p; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(iA.xyz + vec3(p.x, ${f(T.contactLiftM)}, p.y), 1.0); }`,
    fragmentShader: 'varying vec2 vU; varying float vK; void main() { float a = 1.0 - smoothstep(0.0, 1.0, length(vU)); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * (3.0 - 2.0 * a) * vK); }',
  });
  m.userData.gfx = false;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = 'crowd-contact'; mesh.visible = false;
  Object.assign(mesh.userData, { noBake: true, noContact: true, noShadow: true, reactive: false, velocity: false, dynamic: true });
  let n = 0;
  return {
    mesh,
    begin() { n = 0; },
    add(x, y, z, yaw, w, l, k) { if (n >= max) return; const i = n++ * 4; a.array[i] = x; a.array[i + 1] = y; a.array[i + 2] = z; a.array[i + 3] = yaw; b.array[i] = w; b.array[i + 1] = l; b.array[i + 2] = k; },
    end() { g.instanceCount = n; mesh.visible = n > 0; if (n) for (const t of [a, b]) { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = true; } },
    dispose() { mesh.removeFromParent(); g.dispose(); m.dispose(); },
  };
}
