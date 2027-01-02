// Models built in Blender (tests/player-of-games/art) and scanned props.
import * as THREE from 'three';
import { pack, tex, pixels } from './assets.js';
export { pixels };
import { patch, pars, atmos } from './atmos.js';
import { pomGLSL } from './pom.js';
import { finish, loadFinish, FINISH_GLSL } from './finish.js';
import { modelShape } from './shape.js';

const LIB = {};
let DETAIL = null, FOLIAGE = null, foliageMat = null, makeLeaf = null;
const leafMats = new Map();
const leafMat = c => { if (!c) return foliageMat; if (!leafMats.has(c)) leafMats.set(c, makeLeaf(c)); return leafMats.get(c); };
export const modelLight = { uEmit: { value: 1 }, uWind: { value: 1 } };

let shared = null;
function loadShared() {
  return shared ||= (async () => {
    const [d, f] = await Promise.all([pixels('detail.webp'), tex('foliage.webp', { flip: false, repeat: false }), loadFinish()]);
    const n = d.width, layers = d.height / n, a = new Uint8Array(n * n * layers);
    for (let i = 0; i < a.length; i++) a[i] = d.data[i * 4];
    DETAIL = new THREE.DataArrayTexture(a, n, n, layers);
    DETAIL.format = THREE.RedFormat; DETAIL.type = THREE.UnsignedByteType;
    DETAIL.wrapS = DETAIL.wrapT = THREE.RepeatWrapping; DETAIL.minFilter = THREE.LinearMipmapLinearFilter; DETAIL.magFilter = THREE.LinearFilter;
    DETAIL.generateMipmaps = true; DETAIL.needsUpdate = true;
    FOLIAGE = f;
    makeLeaf = c => patch(new THREE.MeshStandardMaterial({ map: f, color: c, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.8 }), 'foliage', sh => {
      sh.uniforms.uWind = modelLight.uWind;
      sh.vertexShader = 'uniform float uTime, uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp0 = modelMatrix * vec4(position, 1.0);
        #ifdef USE_INSTANCING
        wp0 = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #endif
        float sw = sin(uTime * 1.7 + wp0.x * 0.7 + wp0.z * 0.5) * 0.5 + sin(uTime * 3.1 + wp0.y * 2.0 + wp0.x) * 0.25;
        transformed.x += sw * 0.04 * uWind * clamp(position.y, 0.0, 3.0) * 0.5; transformed.z += sw * 0.02 * uWind * clamp(position.y, 0.0, 3.0) * 0.5;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
normal = normalize(vNormal);
#if LOOK_TIER > 0
{ // each leaf tilts its own way, read from the brightness of the atlas
  vec2 ts = vec2(1.5 / 1024.0, 1.5 / 768.0);
  float l0 = dot(texture2D(map, vMapUv + vec2(ts.x, 0.0)).rgb - texture2D(map, vMapUv - vec2(ts.x, 0.0)).rgb, vec3(0.33));
  float l1 = dot(texture2D(map, vMapUv + vec2(0.0, ts.y)).rgb - texture2D(map, vMapUv - vec2(0.0, ts.y)).rgb, vec3(0.33));
  normal = normalize(normal + vec3(-l0, l1, 0.0) * 1.6);
}
#endif
gSSS = vec3(0.35, 0.5, 0.15); gThin = 0.9; gRim = 0.25;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef USE_COLOR
if (vColor.r > 1.99 && vColor.g > 1.99) diffuseColor.rgb = vec3(0.75, 0.8, 0.88) * (0.6 + diffuseColor.g);
#endif
diffuseColor.rgb *= (1.0 - uAge.y * 0.25) * (1.0 - uAge.w * 0.5);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.4, uAge.y);')
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * 0.06;\n#include <opaque_fragment>');
    }, { sss: true, rim: true });
    foliageMat = makeLeaf(0xffffff);
  })();
}

const loaded = {};
/** Load model packs: 'pieces', 'world', 'craft', 'props'. */
export function loadModels(...names) {
  return Promise.all(names.map(n => loaded[n] ||= (n === 'props' ? loadProps() : loadAuthored(n)).catch(e => { delete loaded[n]; throw e; })));
}
export const has = n => !!LIB[n];
export const info = n => LIB[n];

async function loadAuthored(name) {
  const [pk] = await Promise.all([pack(name + '.bin'), loadShared()]);
  const v = pk.v;
  for (const k in pk.models) {
    const m = pk.models[k], e = { ...m, name: k, parts: [] };
    const P = v[k + '.p'];
    if (P) {
      const nv = P.length / 3, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 4), mat = new Float32Array(nv * 4), ao = new Float32Array(nv);
      const N = new Int8Array(v[k + '.n'].buffer, v[k + '.n'].byteOffset, nv * 4), Nu = v[k + '.n'], C = v[k + '.c'], M = v[k + '.m'];
      for (let i = 0; i < nv; i++) {
        for (let j = 0; j < 3; j++) { pos[i * 3 + j] = P[i * 3 + j] / 32767 * m.e + m.c[j]; nrm[i * 3 + j] = N[i * 4 + j] / 127; col[i * 4 + j] = SRGB[C[i * 4 + j]]; }
        col[i * 4 + 3] = C[i * 4 + 3] / 255; ao[i] = Nu[i * 4 + 3] / 255;
        mat[i * 4] = M[i * 4] / 255; mat[i * 4 + 1] = M[i * 4 + 1] / 255; mat[i * 4 + 2] = M[i * 4 + 2] / 255 * 8; mat[i * 4 + 3] = M[i * 4 + 3];
      }
      const attrs = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nrm, 3), aCol: new THREE.BufferAttribute(col, 4), aMat: new THREE.BufferAttribute(mat, 4), aAO: new THREE.BufferAttribute(ao, 1), aShape: new THREE.BufferAttribute(modelShape(pos, nrm, v[k + '.i'], nv, m.e), 2) };
      const idx = new THREE.BufferAttribute(v[k + '.i'], 1);
      const whole = new THREE.BufferGeometry();
      for (const a in attrs) whole.setAttribute(a, attrs[a]);
      whole.setIndex(idx); whole.computeBoundingSphere(); whole.computeBoundingBox();
      e.geo = whole;
      for (const g of m.g) {
        const geo = new THREE.BufferGeometry();
        for (const a in attrs) geo.setAttribute(a, attrs[a]);
        geo.setIndex(idx); geo.setDrawRange(g.s, g.n); geo.boundingSphere = whole.boundingSphere; geo.boundingBox = whole.boundingBox;
        e.parts.push({ id: g.id, pivot: new THREE.Vector3(...g.p), geo });
      }
    }
    const F = v[k + '.fp'];
    if (F) {
      const nc = F.length / 12, pos = new Float32Array(nc * 12), nrm = new Float32Array(nc * 12), uv = new Float32Array(nc * 8), col = new Float32Array(nc * 12), idx = new Uint32Array(nc * 6);
      const N = v[k + '.fn'], C = v[k + '.fc'], FV = v[k + '.fv'];
      for (let i = 0; i < nc * 4; i++) {
        for (let j = 0; j < 3; j++) { pos[i * 3 + j] = F[i * 3 + j] / 32767 * m.e + m.c[j]; nrm[i * 3 + j] = N[i * 3 + j] / 127; col[i * 3 + j] = C[(i >> 2) * 4 + 1 + j] / 127; }
        const cell = C[(i >> 2) * 4], q = i & 3;
        uv[i * 2] = ((cell % 4) + (q === 1 || q === 2 ? 0.99 : 0.01)) / 4; const fv = FV ? 1 - FV[(i >> 2) * 2 + (q >= 2 ? 1 : 0)] / 255 : q >= 2 ? 0 : 1;
        uv[i * 2 + 1] = ((cell >> 2) + 0.01 + fv * 0.98) / 3;
      }
      for (let i = 0; i < nc; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      const g = e.leaves = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
    }
    LIB[k] = e;
  }
}
const SRGB = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

// ------------------------------------------------------------------ scanned props
let propMat = null;
async function loadProps() {
  const [pk, a, n, mt] = await Promise.all([pack('props.bin'), tex('props_a.webp', { flip: false, repeat: false }), tex('props_n.webp', { flip: false, repeat: false, srgb: false }), tex('props_m.webp', { flip: false, repeat: false, srgb: false }), loadFinish()]);
  // props_m holds metalness, height and how deep the relief of that prop runs
  propMat = patch(new THREE.MeshStandardMaterial({ map: a, normalMap: n, roughnessMap: n, metalnessMap: mt, metalness: 0.85, side: THREE.DoubleSide, alphaTest: 0.4 }), 'prop', (sh, r, tier) => {
    Object.assign(sh.uniforms, finish);
    sh.vertexShader = 'attribute vec2 aShape; varying vec2 vShape;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
float pS = length(modelMatrix[0].xyz);
#ifdef USE_INSTANCING
pS *= length(instanceMatrix[0].xyz);
#endif
vShape = vec2(aShape.x / pS, aShape.y);`);
    pars(sh, `vec3 unpackN(vec2 t){ vec2 n = t * 2.0 - 1.0; return vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))); }
varying vec2 vShape; float gLod = 0.0;
` + FINISH_GLSL + pomGLSL('float pomH(vec2 uv) { return textureLod(metalnessMap, uv, gLod).g; }', tier));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', () => `
vec3 pP = -vViewPosition, pR = normalize(pP), pN = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
vec2 pdu1 = dFdx(vMapUv), pdu2 = dFdy(vMapUv); vec3 pgu, pgv; float ppx;
pomFrame(dFdx(pP), dFdy(pP), pdu1, pdu2, pgu, pgv, ppx);
gLod = max(log2(max((length(pdu1) + length(pdu2)) * 512.0, 1e-6)), 0.0);
float pDeep = textureLod(metalnessMap, vMapUv, gLod).b, pCurv = max(vShape.x, 0.0);
// never wander more than a few texels, or the march would cross into a neighbouring chart
float pD = min(pDeep * 0.035, 0.004 / max(length(pgu), 1e-4) * 1.5);
if (pCurv > 0.01) pD = min(pD, 0.15 / pCurv);
Pom pp = pomMarch(vMapUv, pR, pN, pgu, pgv, pD, ppx, pDeep > 0.7 ? pCurv * 1.2 : 0.0, 1e9);
if (pp.miss > 0.5) discard;
vec4 sampledDiffuseColor = textureGrad(map, pp.uv, pdu1, pdu2);
diffuseColor *= sampledDiffuseColor;
vec3 pnr = textureGrad(normalMap, pp.uv, pdu1, pdu2).xyz;
Surf ps = Surf(diffuseColor.rgb, roughness * pnr.b, metalness * textureGrad(metalnessMap, pp.uv, pdu1, pdu2).r);
#if LOOK_TIER > 0
float ph = pp.on > 0.0 ? 1.0 - pp.z / pp.D : 0.75;
ageSurf(ps, worldAt(), toWorld(pN), ph, vShape.y > 0.1 ? (1.0 - vShape.y) * 0.06 * uAge2.w : 1e4, vec4(0.6, ps.m, 0.6, pDeep > 0.85 ? 0.5 : 0.0), ppx);
#endif
diffuseColor.rgb = ps.c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ps.r;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = ps.m;')
      .replace('#include <normal_fragment_maps>', `vec3 mapN = unpackN(pnr.xy); mapN.xy *= normalScale * (1.0 - gPool);
normal = normalize(tbn * mapN);
if (pp.on > 0.0) { gSunVis = pomShadow(pp, toView(uSunDir), pN, pgu, pgv); gOcc = mix(1.0, 0.75 + 0.25 * smoothstep(0.0, 0.8, 1.0 - pp.z / pp.D), pp.on); }
gRim = 0.3;`);
  }, { rim: true });
  const v = pk.v;
  for (const k in pk.models) {
    const m = pk.models[k], P = v[k + '.p'], nv = P.length / 3, pos = new Float32Array(nv * 3);
    for (let i = 0; i < nv * 3; i++) pos[i] = P[i] / 32767 * m.e + m.c[i % 3];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(v[k + '.n'], 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(v[k + '.uv'], 2, true));
    const N = v[k + '.n'], nrm = new Float32Array(nv * 3); for (let i = 0; i < nv * 3; i++) nrm[i] = N[i] / 127;
    g.setAttribute('aShape', new THREE.BufferAttribute(modelShape(pos, nrm, v[k + '.i'], nv, m.e), 2));
    g.setIndex(new THREE.BufferAttribute(v[k + '.i'], 1)); g.computeBoundingSphere();
    LIB[k] = { ...m, name: k, geo: g, parts: [{ id: 0, pivot: new THREE.Vector3(), geo: g }], prop: true };
  }
}

// ------------------------------------------------------------------ material
// Per detail layer: relief depth (share of a repeat), normal strength, ageing, scattering.
//            none  stone  wood  metal  bark  leaf  cloth  skin  panel  rock  brick  stripe
const MDEPTH = [0, 0.006, 0.008, 0.002, 0.06, 0.07, 0.012, 0.012, 0.006, 0.07, 0.04, 0.015];
const MBUMP = [0.25, 0.6, 0.6, 0.35, 1.0, 1.0, 0.6, 0.5, 0.4, 1.0, 1.0, 0.6];
const MAGE = [0.5, 0.8, 0.7, 0.6, 0.3, 0.1, 0.4, 0.1, 0.3, 0.5, 0.9, 0.1];
const arr12 = (n, a) => `const float ${n}[12] = float[12](${a.map(v => v.toFixed(3)).join(', ')});`;

const MODEL_GLSL = `
${arr12('MDEPTH', MDEPTH)}
${arr12('MBUMP', MBUMP)}
${arr12('MAGE', MAGE)}
float gLod = 0.0, gLay = 0.0;
float pomH(vec2 uv) { return textureLod(tRelief, vec3(uv, gLay), gLod).b; }
mat3 frameOf(vec3 a, vec3 b) { vec3 x = normalize(a), z = normalize(cross(a, b)); return mat3(x, cross(z, x), z); }
mat3 basisMap(vec3 a1, vec3 a2, vec3 b1, vec3 b2) {
  if (dot(cross(a1, a2), cross(a1, a2)) < 1e-30 || dot(cross(b1, b2), cross(b1, b2)) < 1e-30) return mat3(1.0);
  return frameOf(b1, b2) * transpose(frameOf(a1, a2));
}
`;

/** Material for authored models. o: { tint, glow, flash, scale, rim, age } */
export function modelMat(o = {}) {
  const U = { tDetail: { value: DETAIL }, uTintC: { value: new THREE.Color(o.tint ?? 0xffffff) }, uFx: { value: new THREE.Vector4(0, 0, 0, 0) },
    uGlow: { value: o.glow ?? 1 }, uDScale: { value: o.scale ?? 1.5 }, uDim: { value: 1 }, uEmit: modelLight.uEmit, uAll: { value: new THREE.Color(o.all ?? 0xffffff) },
    uLook: { value: new THREE.Vector4(o.rim ?? 0.35, o.age ?? 1, o.relief ?? 1, 0) } };
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), 'model', (sh, r, tier) => {
    Object.assign(sh.uniforms, U, finish);
    sh.vertexShader = 'attribute vec4 aCol, aMat; attribute float aAO; attribute vec2 aShape; varying vec4 vCol, vMat; varying vec3 vAOS; varying vec3 vOP, vON; flat varying float vD;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vCol = aCol; vMat = aMat; vAOS = vec3(aAO, aShape); vOP = position; vON = normal; vD = aMat.w;
`);
    pars(sh, 'uniform highp sampler2DArray tDetail; uniform vec3 uTintC, uAll; uniform vec4 uFx, uLook; uniform float uGlow, uDScale, uDim, uEmit;\nvarying vec4 vCol, vMat; varying vec3 vAOS; varying vec3 vOP, vON; flat varying float vD;\n' + FINISH_GLSL + pomGLSL(MODEL_GLSL, tier));
    sh.fragmentShader = sh.fragmentShader
        .replace('#include <color_fragment>', () => `
          float vAO = vAOS.x; int lay = clamp(int(vD + 0.5), 0, 11);
          vec3 oN = normalize(vON);
          vec3 bw = pow(abs(oN), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
          float dsc = uDScale; if (vD > 10.5) { dsc *= 0.8; bw = vec3(0.0, 1.0, 0.0); }
          vec3 tp = vOP * dsc;
          vec3 odp1 = dFdx(tp), odp2 = dFdy(tp);
          float opx = sqrt(max(min(dot(odp1, odp1), dot(odp2, odp2)), 1e-14)); // repeats per pixel
          gLod = max(log2(max((length(odp1) + length(odp2)) * 128.0, 1e-6)), 0.0);
          float metalK = smoothstep(0.15, 0.4, vMat.y), glowK = step(0.05, vMat.z);
          // plain finishes still carry a faint grain
          gLay = lay == 0 ? (vMat.y > 0.5 ? 13.0 : vMat.x < 0.3 ? 15.0 : 12.0) : vD;
          // rotation from object to view space, read off how both change across the pixel
          vec3 vdp1 = dFdx(-vViewPosition), vdp2 = dFdy(-vViewPosition);
          mat3 O2V = basisMap(odp1, odp2, vdp1, vdp2);
          // the dominant projection carries the relief
          vec3 ax = vec3(1.0, 0.0, 0.0), ay = vec3(0.0, 0.0, 1.0);
          if (bw.x > bw.y && bw.x > bw.z) { ax = vec3(0.0, 0.0, 1.0); ay = vec3(0.0, 1.0, 0.0); }
          else if (bw.z > bw.y) { ax = vec3(1.0, 0.0, 0.0); ay = vec3(0.0, 1.0, 0.0); }
          float curv = max(vAOS.y, 0.0) / dsc; // per repeat
          float mD = MDEPTH[lay] * uLook.z * (1.0 - glowK) * mix(1.0, lay == 8 ? 1.0 : 0.3, metalK);
          if (lay == 1 || lay == 7) mD *= smoothstep(0.3, 0.6, vMat.x);
          if (curv > 0.01) mD = min(mD, 0.18 / curv);
          bool organic = lay == 4 || lay == 5 || lay == 9;
          vec3 oR = normalize(-vViewPosition) * O2V;
          Pom mp = pomMarch(vec2(dot(tp, ax), dot(tp, ay)), oR, oN, ax, ay, mD, opx, organic ? curv * 1.3 : 0.0, 1e9);
          if (mp.miss > 0.5) discard;
          if (mp.on > 0.0) { vec3 T = oR - oN * dot(oR, oN); tp += T * mp.t; }
          float mh = mp.on > 0.0 ? 1.0 - mp.z / mp.D : 0.75;

          vec3 gx = odp1, gy = odp2;
          float dt = 0.0; vec3 dn = vec3(0.0); float rl = 0.0;
          float bump = MBUMP[lay] * (lay == 8 ? 1.0 : mix(1.0, 0.4, metalK)) * (1.0 - glowK);
          #if LOOK_TIER == 0
          dt = textureGrad(tDetail, vec3(tp.zy, vD), gx.zy, gy.zy).r * bw.x + textureGrad(tDetail, vec3(tp.xz, vD), gx.xz, gy.xz).r * bw.y + textureGrad(tDetail, vec3(tp.xy, vD), gx.xy, gy.xy).r * bw.z;
          #else
          bw *= step(0.02, bw); bw /= bw.x + bw.y + bw.z;
          if (bw.x > 0.0) { vec3 s = textureGrad(tRelief, vec3(tp.zy, gLay), gx.zy, gy.zy).xyz; vec2 n = s.xy * 2.0 - 1.0; dn += vec3(0.0, n.y, n.x) * bw.x; rl += s.z * bw.x; if (lay > 0) dt += textureGrad(tDetail, vec3(tp.zy, vD), gx.zy, gy.zy).r * bw.x; }
          if (bw.y > 0.0) { vec3 s = textureGrad(tRelief, vec3(tp.xz, gLay), gx.xz, gy.xz).xyz; vec2 n = s.xy * 2.0 - 1.0; dn += vec3(n.x, 0.0, n.y) * bw.y; rl += s.z * bw.y; if (lay > 0) dt += textureGrad(tDetail, vec3(tp.xz, vD), gx.xz, gy.xz).r * bw.y; }
          if (bw.z > 0.0) { vec3 s = textureGrad(tRelief, vec3(tp.xy, gLay), gx.xy, gy.xy).xyz; vec2 n = s.xy * 2.0 - 1.0; dn += vec3(n.x, n.y, 0.0) * bw.z; rl += s.z * bw.z; if (lay > 0) dt += textureGrad(tDetail, vec3(tp.xy, vD), gx.xy, gy.xy).r * bw.z; }
          if (lay == 0) dt = 0.5 + (rl - 0.5) * 0.15 * (1.0 - glowK);
          if (lay == 4 || lay == 9 || lay == 10) dt = mix(dt, rl * 0.6 + 0.2, 0.6); // follow the scanned relief
          #endif
          vec3 base = mix(vCol.rgb * uAll, vCol.rgb * uTintC, vCol.a);
          Surf ms = Surf(base * (vD > 10.5 ? 0.06 + 1.2 * smoothstep(0.3, 0.6, dt) : 1.0 + (dt - 0.5) * mix(1.1, 0.6, metalK)), clamp(vMat.x + (dt - 0.5) * 0.25, 0.05, 1.0), vMat.y);
          #if LOOK_TIER > 0
          if (glowK < 0.5) {
            vec3 wN = toWorld(normalize(vNormal));
            float soft = (lay == 5 || lay == 7 || lay == 11) ? 1.0 : 0.0;
            float wearE = mix(1.0, 0.0, vAOS.z * (1.0 - soft)) * 0.08 * uAge2.w;
            // grime gathers where the baked occlusion is deep
            float hollow = min(mp.on > 0.0 ? mh : 0.8, 0.35 + vAO * 0.75);
            // wear is laid out in the model's own space so that it travels with moving parts
            float ws = 1.5 / max(uDScale, 0.2) * uAge2.w * 0.6 + 0.4 * uAge2.w;
            float worked = lay == 3 || lay == 8 ? 0.7 : lay == 0 && vMat.x < 0.6 ? 0.4 : 0.0;
            ageSurf(ms, vOP * ws + vec3(0.0, uAge2.z, 0.0), wN, hollow, vAOS.z > 0.05 ? wearE : 1e4,
              vec4(MAGE[lay] * uLook.y, worked, mix(0.4, 0.7, metalK) * (1.0 - soft * 0.7), soft), opx / dsc * ws);
          }
          #endif
          diffuseColor.rgb = ms.c * mix(0.45, 1.0, vAO) * uDim;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(ms.r, 0.05, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = ms.m;')
        .replace('#include <normal_fragment_maps>', `#if LOOK_TIER > 0
          dn -= oN * dot(dn, oN);
          normal = normalize(normal + O2V * dn * bump * (1.0 - gPool));
          if (mp.on > 0.0) { gSunVis = pomShadow(mp, toView(uSunDir) * O2V, oN, ax, ay); gOcc = mix(1.0, 0.7 + 0.3 * smoothstep(0.0, 0.8, mh), mp.on); }
          #endif
          if (lay == 7 || lay == 11) { gSSS = vec3(0.5, 0.22, 0.14); gThin = 0.25; }
          else if (lay == 5) { gSSS = vec3(0.3, 0.45, 0.15); gThin = 0.6; }
          else if (lay == 6) { gSSS = vec3(0.3, 0.28, 0.26); gThin = 0.35; }
          else if (lay == 1 && vMat.x < 0.5) gSSS = vec3(0.35, 0.28, 0.2); // ivory and marble
          gSSS *= 1.0 - glowK; gThin *= 1.0 - glowK;
          gRim = uLook.x;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = base * vMat.z * uGlow * uEmit * uDim;')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= mix(0.3, 1.0, vAO);\n#include <aomap_fragment>')
        .replace('#include <opaque_fragment>', `{ float fr = 1.0 - saturate(dot(normal, normalize(vViewPosition))); outgoingLight += uFx.rgb * (uFx.a * (0.25 + fr * fr * 1.5)); }\n#include <opaque_fragment>`);
  }, { sss: true, rim: true });
  m.userData.U = U;
  return m;
}

const matCache = new Map();
function sharedMat(e, o) {
  const scale = o.scale ?? (e.e > 6 ? 0.25 : e.e > 2 ? 0.6 : 1.5);
  const key = `${o.tint ?? ''}|${o.all ?? ''}|${scale}|${o.glow ?? 1}|${o.rim ?? ''}|${o.age ?? ''}`;
  if (!matCache.has(key)) matCache.set(key, modelMat({ ...o, scale }));
  return matCache.get(key);
}

/**
 * Instance of a model. o: { tint, all, own (private material for effects), shadow=true, glow, scale }
 * Returns a Group; `group.userData.parts[id]` are pivoted sub-groups, `userData.U` the uniforms when owned.
 */
export function model(name, o = {}) {
  const e = LIB[name], root = new THREE.Group();
  root.userData.parts = {};
  if (!e) { console.warn('missing model', name); return root; }
  const mat = e.prop ? propMat : o.own ? modelMat({ ...o, scale: o.scale ?? (e.e > 6 ? 0.25 : e.e > 2 ? 0.6 : 1.5) }) : sharedMat(e, o);
  root.userData.U = mat.userData.U; root.userData.mat = mat; root.userData.info = e;
  for (const p of e.parts) {
    const mesh = new THREE.Mesh(p.geo, mat); mesh.castShadow = o.shadow !== false; mesh.receiveShadow = true;
    if (p.id === 0) { root.add(mesh); root.userData.parts[0] = mesh; continue; }
    const g = new THREE.Group(); g.position.copy(p.pivot); mesh.position.copy(p.pivot).negate(); g.add(mesh); root.add(g); root.userData.parts[p.id] = g;
  }
  if (e.leaves) { const l = new THREE.Mesh(e.leaves, leafMat(o.leaf)); l.castShadow = o.shadow !== false; l.receiveShadow = true; root.add(l); }
  return root;
}

/** Many copies of one model. list: [{x,y,z,ry,s}] */
export function scatter(name, list, o = {}) {
  const e = LIB[name], root = new THREE.Group();
  if (!e || !list.length) return root;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  const mk = (geo, mat) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((t, i) => { q.setFromAxisAngle(up, t.ry || 0); const k = t.s || 1; im.setMatrixAt(i, M.compose(p.set(t.x, t.y || 0, t.z), q, s.set(k, k * (t.sy || 1), k))); });
    im.castShadow = o.shadow !== false; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im);
  };
  if (e.geo) mk(e.geo, e.prop ? propMat : sharedMat(e, o));
  if (e.leaves) mk(e.leaves, leafMat(o.leaf));
  return root;
}
export { atmos };
