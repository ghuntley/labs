// The `pbr` material family for authored surfaces: standard maps plus broken-up tiling, broad variation,
// wear, dirt and wetness from the `mask` attribute, and silhouette parallax from a height map.
import * as THREE from '../three.js';
import { tex } from '../assets.js';
import { patch, loadShared, settings } from '../materials.js';
import { shape } from '../kit.js';
import { RELIEF_TIERS } from '../finish.js';
import { hub } from '../core/hub.js';
import * as S from '../surface.js';

const col = (c, d = [1, 1, 1]) => (c === undefined ? new THREE.Color(...d) : Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c));
const sub = (s, a, b) => { if (!s.includes(a)) throw new Error('pbr: missing ' + a); return s.replace(a, b); };

const PARS = `
uniform sampler2D tOrm; uniform vec4 uPbr;   // anti-tiling, macro variation, macro scale, uv scale
uniform vec4 uPbr2;                          // dirt, wetness, detail normal strength, detail scale
uniform vec3 uDirtC; uniform float uGlow;
#ifdef PBR_MASK
varying vec4 vMask;
#endif
#ifdef PBR_DETAIL
uniform sampler2D tDetail;
#endif
vec2 tA, tB; float tK;
// two shifted copies of the tile, chosen by slow noise, hide repetition
void tilePick(vec2 uv){
  tA = tB = vec2(0.); tK = 0.;
  #ifdef PBR_TILE
  float k = texture2D(uNoise, uv*.071).r*8.*uPbr.x, i = floor(k), f = fract(k);
  tA = sin(vec2(3.,7.)*i); tB = sin(vec2(3.,7.)*(i+1.)); tK = f;
  #endif
}
vec4 tile(sampler2D t, vec2 uv, vec2 dx, vec2 dy){
  #ifdef PBR_TILE
  return mix(textureGrad(t, uv+tA, dx, dy), textureGrad(t, uv+tB, dx, dy), tK);
  #else
  return textureGrad(t, uv, dx, dy);
  #endif
}`;

let MAP = S.SHAPE_MAP;
MAP = sub(MAP, 'sT = vTan.xyz - sN * dot(vTan.xyz, sN); sT = dot(sT, sT) > 1e-6 ? normalize(sT) : vec3(1., 0., 0.);\nsB = cross(sN, sT); if (dot(sB, vBit.xyz) < 0.) sB = -sB;\nsScale = max(vec2(vTan.w, vBit.w), vec2(1e-3));',
`vec2 pUv = vSUv*uPbr.w;
sT = vTan.xyz - sN * dot(vTan.xyz, sN); sT = dot(sT, sT) > 1e-6 ? normalize(sT) : vec3(1., 0., 0.);
sB = cross(sN, sT); if (dot(sB, vBit.xyz) < 0.) sB = -sB;
sScale = max(vec2(vTan.w, vBit.w), vec2(1e-3))/uPbr.w;
vec3 q0 = dFdx(sP), q1 = dFdy(sP); vec2 s0 = dFdx(pUv), s1 = dFdy(pUv);
if (!shaped) { // no measured frame: take one from the derivatives
  float dt0 = s0.x*s1.y - s1.x*s0.y;
  if (abs(dt0) > 1e-12) { vec3 T0 = (q0*s1.y - q1*s0.y)/dt0, B0 = (q1*s0.x - q0*s1.x)/dt0; float lt = length(T0), lb = length(B0);
    if (lt > 1e-6 && lb > 1e-6) { sT = normalize(T0 - sN*dot(T0,sN) + 1e-7); sB = cross(sN,sT); if (dot(sB,B0) < 0.) sB = -sB; sScale = vec2(lt,lb); shaped = true; } } }`);
MAP = sub(MAP, 'vec2 gx = dFdx(vSUv), gy = dFdy(vSUv);', 'vec2 gx = dFdx(pUv), gy = dFdy(pUv);');
MAP = sub(MAP, 'vec4 eOn = step(vEdge, vec4(4000.)) * (shaped ? 1. : 0.);', 'vec4 eOn = step(vEdge, vec4(4000.)) * (vTan.w > 0. ? 1. : 0.);');
MAP = sub(MAP, 'float D = min(uSurf.x * .5 * (sScale.x + sScale.y), vCurv.w);', 'float D = min(uSurf.x * .5 * (sScale.x + sScale.y), vTan.w > 0. ? vCurv.w : .05);');
MAP = sub(MAP, 'cut = uRelief.w > .5 && fade > .5;', 'cut = uRelief.w > .5 && fade > .5 && vTan.w > 0.;');
MAP = MAP.replaceAll('vSUv', 'pUv').replace('pUv = pUv*', 'pUv = vSUv*');
MAP = sub(MAP, '#ifdef USE_MAP\nvec4 sCol = textureGrad(map, sUv, gx, gy);\ndiffuseColor *= sCol;\n#endif', `tilePick(sUv);
#ifdef PBR_TILE
#ifdef USE_MAP
{ vec4 ca = textureGrad(map, sUv+tA, gx, gy), cb = textureGrad(map, sUv+tB, gx, gy); tK = smoothstep(.2, .8, tK - .1*dot(ca.rgb-cb.rgb, vec3(1.))); diffuseColor *= mix(ca, cb, tK); }
#endif
#elif defined(USE_MAP)
diffuseColor *= textureGrad(map, sUv, gx, gy);
#endif
vec3 sOrm = vec3(1.);
#ifdef PBR_ORM
sOrm = tile(tOrm, sUv, gx, gy).rgb;
#endif
#ifdef PBR_MASK
vec4 sMask = vMask;
#else
vec4 sMask = vec4(0.,0.,0.,1.);
#endif`);

const COLOR = `
vec3 wN = inverseTransformDirection(sN, viewMatrix);
float sUp = wN.y, sWall = 1. - smoothstep(.5, .85, abs(sUp));
vec2 wq = abs(wN.y) > .7 ? vW.xz : abs(wN.x) > abs(wN.z) ? vW.zy : vW.xy;
vec3 sImp = texture2D(tWear, wq * .83 + .17).rgb;
float w1 = texture2D(uNoise, (vW.xz + vW.y*.7) * uPbr.z).r, w2 = texture2D(uNoise, wq * uPbr.z * 3.1 + .4).g, w3 = texture2D(uNoise, wq * 1.9).b;
float age = uAge.x;
// broad drift in value and warmth
diffuseColor.rgb *= mix(vec3(1.), vec3(1.06,1.,.94)*(.78+.44*w1)*(.9+.2*w2) + vec3(-.06,0.,.06)*w2, uPbr.y);
float eMin = min(min(eD.x, eD.y), min(eD.z, eD.w));
float chip = (w3 - .5) * 1.6 + (sImp.r - .5) * 1.2 + sImp.g * .8;
float sEdge = 0.;
if (eMin < .2 && uAge.z > 0.) {
  float ww = max(clamp(.012 + vCurv.w * .25, .008, .05) * (.6 + uAge.z), sPx * 1.5);
  sEdge = (1. - smoothstep(ww * .3, ww, eMin + chip * ww * .7)) * saturate(uAge.z) * (1. - smoothstep(.02, .08, sPx));
}
sEdge = max(sEdge, smoothstep(.35, .65, sMask.r*uAge.z*1.2 + chip*.35 + (sRel.r-uSurf.y)*.5) * step(.01, sMask.r));
float cav = max(max(sRel.b*(uSurf.x > 0. ? 1. : 0.), 1.-sOrm.r), sMask.g);
float sDirt = saturate((smoothstep(.3, .95, cav + (w3-.5)*.3) * (.5 + sMask.g) + smoothstep(.6, 1., sImp.r) * .25 * age) * uPbr2.x * (.6+.8*w2));
float sDust = age * uWorld.w * smoothstep(.6, .95, sUp) * (.4 + .6 * sImp.r);
if (sEdge > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, uWorn.a < 0. ? diffuseColor.rgb * uWorn.rgb : uWorn.rgb * (.75 + .5 * w3), sEdge * .85);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*uDirtC, sDirt);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.32, .3, .27), sDust * .3);
float sWet = saturate(max(sMask.b*uPbr2.y, uWet*.7*smoothstep(.6,.95,sUp)) * (1.3 - sRel.r*.6 + (w2-.5)*.6));
diffuseColor.rgb *= 1. - sWet*.4;
diffuseColor.rgb *= 1. + (sImp.r-.5)*.08*uAge.y;
`;
const ROUGH = `
vec3 nT = vec3(.5,.5,1.);
#ifdef USE_NORMALMAP
nT = tile(normalMap, sUv, gx, gy).xyz;
#endif
float roughnessFactor = roughness*sOrm.g;
roughnessFactor += ((sImp.r - .5) * .2 + sImp.g * .12 + (w1-.5)*.12*uPbr.y) * uAge.y;
roughnessFactor = mix(roughnessFactor, uWorn.a > .5 ? .32 : uWorn.a < 0. ? roughnessFactor * .8 : .8, sEdge);
roughnessFactor = mix(roughnessFactor, .92, saturate(sDirt * .6 + sDust * .5));
roughnessFactor = clamp(mix(roughnessFactor, .08, sWet), .04, 1.);`;
const METAL = `float metalnessFactor = metalness*sOrm.b;
if (uWorn.a >= 0.) metalnessFactor = mix(metalnessFactor, uWorn.a, sEdge);
metalnessFactor *= 1. - saturate(sDirt * .7 + sDust * .5);`;
const NORMAL = `
#ifdef USE_NORMALMAP
if (shaped) {
  vec2 mn = (nT.xy * 2. - 1.) * normalScale;
  #ifdef PBR_DETAIL
  mn += (textureGrad(tDetail, sUv*uPbr2.w, gx*uPbr2.w, gy*uPbr2.w).xy*2.-1.)*uPbr2.z*(1.-smoothstep(2.,8.,sDist));
  #endif
  mn *= 1.-sWet*.7;
  normal = normalize(mat3(sT, sB, sN) * vec3(mn, sqrt(max(1. - dot(mn, mn), .05))));
}
#endif
` + S.SHAPE_NORMAL.slice(S.SHAPE_NORMAL.indexOf('// a sliver'));
const LIGHT = S.SHAPE_LIGHT + `
{ float o = sOrm.r*sMask.a, nv = saturate(dot(normal, geometryViewDir));
  reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion(o, material.diffuseContribution);
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv, o, material.roughness); }`;

export async function pbr(d) {
  const max = Math.min(d.max || 4096, hub.budget.tex), rep = d.repeat !== false, tier = settings.tier;
  const T = (f, srgb = true) => (f ? tex(f, { srgb, repeat: rep, max }) : null);
  const depth = d.heightMap ? d.depth ?? 0.015 : 0, deep = depth > 0 && tier > 0 && depth >= RELIEF_TIERS[tier].min;
  const [map, nrm, orm, hm, em, det] = await Promise.all([T(d.map), tier ? T(d.normalMap, false) : null, tier ? T(d.ormMap, false) : null, deep ? T(d.heightMap, false) : null, T(d.emissiveMap), tier > 1 ? T(d.detailMap, false) : null, loadShared()]);
  const m = new THREE.MeshStandardMaterial({ color: col(d.color), map, normalMap: nrm, roughness: d.roughness ?? (orm ? 1 : 0.6), metalness: d.metalness ?? (orm ? 1 : 0), vertexColors: !!d.vertexColors });
  if (nrm) m.normalScale.setScalar(d.normalScale ?? 1);
  if (em || d.emissive) { m.emissive.copy(col(d.emissive)); m.emissiveMap = em; m.emissiveIntensity = d.emissiveIntensity ?? 1; }
  if (d.doubleSide) m.side = THREE.DoubleSide;
  if (d.kind === 'cutout') m.alphaTest = d.alphaTest ?? 0.5;
  m.userData.desc = d; m.userData.kind = d.kind || 'opaque';
  if (!tier) return m;
  const v4 = a => ({ value: new THREE.Vector4(...a) }), lean = tier < 2, cut = deep && d.cut !== false && !d.doubleSide;
  const sc = d.scatter, mask = !!d.mask, tiled = !!d.antiTile && rep && !deep;
  const worn = d.worn ? [...col(d.worn.slice(0, 3)).toArray(), d.worn[3] ?? 1] : [1.3, 1.28, 1.25, -1];
  const defs = (deep ? '#define RELIEF\n' : '') + (cut ? '#define CUT\n' : '') + (lean ? '#define LEAN\n' : '') + (orm ? '#define PBR_ORM\n' : '') + (mask ? '#define PBR_MASK\n' : '') + (tiled ? '#define PBR_TILE\n' : '') + (det ? '#define PBR_DETAIL\n' : '');
  // the key keeps the prefix the render checks look for
  const key = `rich${lean ? 'l' : ''}${sc ? 's' : ''}${deep ? 'r' : ''}${cut ? 'c' : ''}|pbr${orm ? 'o' : ''}${mask ? 'm' : ''}${tiled ? 't' : ''}${det ? 'd' : ''}`;
  patch(m, key, {
    alpha: true, rim: d.rim ?? false, scatter: !!sc,
    uniforms: { tH: { value: hm }, tOrm: { value: orm }, tDetail: { value: det }, uSurf: v4([deep ? depth : 0, d.mean ?? 0.5, hm?.image.width || 512, deep ? Math.min(1, 0.35 + depth * 25) : 0]),
      uAge: v4([d.age ?? 0.3, d.imperfection ?? 0.5, d.wear ?? (mask ? 1 : 0.5), d.bevel ?? 0.004]), uWorn: v4(worn),
      uScatter: v4(sc ? [...(sc.color || [1, 1, 1]), sc.wrap ?? 0.4] : [0, 0, 0, 0]), uScatter2: { value: new THREE.Vector3(sc?.through ?? 0, d.sheen ?? 0, 0) },
      uPbr: v4([d.antiTile === true ? 1 : d.antiTile || 0, d.macro ?? (rep ? 0.5 : 0), 1 / (d.macroM || 12), d.uvScale ?? 1]),
      uPbr2: v4([d.dirt ?? 0.6, d.wet ?? 1, d.detail ?? 0.5, d.detailScale ?? 8]), uDirtC: { value: col(d.dirtColor, [0.55, 0.5, 0.45]) } },
    vhead: S.SHAPE_VPARS + (mask ? 'attribute vec4 mask; varying vec4 vMask;\n' : ''), vproj: S.SHAPE_VERT + (mask ? 'vMask = mask;' : ''),
    fhead: defs + S.SHAPE_FPARS + PARS, map: MAP, color: COLOR, roughAll: ROUGH, metal: METAL, begin: S.SHAPE_NORMAL_BEGIN, normal: NORMAL,
    emit: '#ifdef USE_EMISSIVEMAP\ntotalEmissiveRadiance *= textureGrad(emissiveMap, sUv, gx, gy).rgb;\n#endif\ntotalEmissiveRadiance *= uGlow;',
    pre: S.SHAPE_PRELIGHT + (deep ? '' : 'sCav = 1.; gMicro = 1.;'), light: LIGHT,
  });
  m.userData.pbr = { deep, cut, limit: d.limit };
  return m;
}

// Measures a mesh so that its pbr surface can carve outlines and wear corners. Returns a geometry of its own.
export function prepare(mesh) {
  const P = mesh.material?.userData?.pbr, g = mesh.geometry;
  if (!P || Array.isArray(mesh.material) || g.attributes.aTan || !g.attributes.uv || !g.index || (!P.deep && settings.tier < 2)) return;
  if (g.attributes.position.count > 60000) return;
  const o = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) {
    if (a.array instanceof Float32Array) { o.setAttribute(k, a); continue; }
    const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
    o.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
  }
  const r = g.drawRange; o.setIndex(new THREE.BufferAttribute(g.index.array.slice(r.start, Math.min(g.index.count, r.start + r.count)), 1));
  shape(o, { lite: !P.deep, eps: 1e-3, clip: P.cut, limit: P.limit });
  o.computeBoundingSphere(); o.computeBoundingBox(); mesh.geometry = o;
}
