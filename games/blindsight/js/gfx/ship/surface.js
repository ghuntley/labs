// The ship's surface: one shader for every opaque thing. Each vertex names a tiling layer and carries tint, roughness,
// metalness and wear; light comes from the baked light runtime bound over it.
import * as THREE from '../three.js';
import { image, tex, cfg } from '../assets.js';
import { U } from '../materials.js';
import { hub } from '../core/hub.js';
import { LAYERS, PHOTO } from './layers.js';
import { TUNE } from './tuning.js';

export const CHANNELS = 24;
export const SU = {
  tSA: { value: null }, tSB: { value: null }, tSC: { value: null }, tAtlas: { value: null }, tGrime: { value: null },
  uLay: { value: LAYERS.map(([d, m]) => new THREE.Vector2(d, m)) },
  uCh: { value: Array.from({ length: CHANNELS }, () => new THREE.Vector3(1, 1, 1)) },
  uSK: { value: new THREE.Vector4(1, 1, 1, 1) },    // wear, grime, emission, screens
  uSK2: { value: new THREE.Vector4(0, 0, 1, 0.7) }, // frost, alarm, animation, occlusion
  uSK3: { value: new THREE.Vector4(1, 1, 0, 0) },   // normal strength, light through cloth
  uSTime: U.uTime, uSRelief: U.uRelief,
};

async function layers(file, size, count = LAYERS.length, srgb = false) {
  const im = await image(file), cols = 4, rows = Math.ceil(count / cols), W = cols * size;
  const c = document.createElement('canvas'); c.width = W; c.height = rows * size;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
  const src = new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer), out = new Uint32Array(size * size * count);
  for (let l = 0; l < count; l++) {
    const cx = (l % cols) * size, cy = Math.floor(l / cols) * size;
    for (let y = 0; y < size; y++) { const o = (cy + size - 1 - y) * W + cx; out.set(src.subarray(o, o + size), (l * size + y) * size); }
  }
  const t = new THREE.DataArrayTexture(new Uint8Array(out.buffer), size, size, count);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = cfg.aniso; t.needsUpdate = true;
  return t;
}
let shared = null;
export function loadShared() {
  return shared ||= (async () => {
    const size = hub.level >= 2 ? 512 : 256;
    const [a, b, at, g, c] = await Promise.all([layers('ship/surf_a.webp', size), layers('ship/surf_b.webp', size),
      tex('ship/atlas.webp', { repeat: false, max: hub.level >= 2 ? 2048 : 1024 }), tex('ship/grime.webp', { srgb: false }), layers('ship/surf_c.webp', size, LAYERS.length - PHOTO, true)]);
    SU.tSC.value = c;
    SU.tSA.value = a; SU.tSB.value = b; SU.tAtlas.value = at; SU.tGrime.value = g;
  })().catch(e => { shared = null; throw e; });
}

const VHEAD = `
attribute vec4 color; attribute vec4 mask;
varying vec4 vSCol; flat varying vec4 vSMat; varying vec2 vSUv; varying vec3 vSW;
`;
const VBODY = `
vSCol = color; vSMat = mask; vSUv = uv;
{ vec4 w = vec4(transformed, 1.);
#ifdef USE_INSTANCING
w = instanceMatrix*w;
#endif
#ifdef USE_INSTANCING_COLOR
if (mask.x < .25 || mask.x > .74) vSCol.rgb *= instanceColor;
#endif
vSW = (modelMatrix*w).xyz; }
`;
const FHEAD = `
uniform highp sampler2DArray tSA, tSB, tSC; uniform sampler2D tAtlas, tGrime;
uniform vec2 uLay[${LAYERS.length}]; uniform vec3 uCh[${CHANNELS}]; uniform vec4 uSK, uSK2, uSK3, uSRelief; uniform float uSTime;
varying vec4 vSCol; flat varying vec4 vSMat; varying vec2 vSUv; varying vec3 vSW;
float sHash(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float sAnim(int a, vec3 p){
  if (a == 0) return 1.;
  float h = sHash(floor(p*1.7)+3.), k = uSK2.z, t = uSTime;
  if (a == 1) return mix(1., .15+.85*step(.5, fract(t*.7+h)), k);                       // blink
  if (a == 2) return mix(1., .6+.4*sin(t*1.6+h*6.3), k);                                // breathe
  if (a == 3) return mix(1., .35+.9*pow(.5+.5*sin(dot(p, vec3(.7,.9,1.8))-t*2.5), 4.), k); // travel
  if (a == 4) return mix(1., .2+.8*step(.75, fract(t*.31+h*7.)), k);                    // rare blink
  if (a == 5) return mix(1., .75+.25*sHash(vec3(floor(t*2.5), h, 1.)), k);              // shimmer
  if (a == 6) return mix(1., .88+.12*sin(p.y*60.-t*3.), k);                             // scan
  return 1.;
}
`;

const SURF = `
int sCode = int(vSMat.x*255.+.5), sMode = sCode >> 6, sLay = sCode & 63;
vec2 gx = dFdx(vSUv), gy = dFdy(vSUv);
vec3 sN0 = normalize(vNormal);
#ifdef DOUBLE_SIDED
sN0 *= gl_FrontFacing ? 1. : -1.;
#endif
vec3 sP = -vViewPosition, sV = normalize(vViewPosition);
vec3 q0 = dFdx(sP), q1 = dFdy(sP);
vec3 sNg = cross(q0, q1); float sNl = length(sNg); sNg = sNl > 1e-16 ? sNg/sNl : sN0;
vec3 q1p = cross(q1, sN0), q0p = cross(sN0, q0);
vec3 sT = q1p*gx.x + q0p*gy.x, sB = q1p*gx.y + q0p*gy.y;
float sDet = max(dot(sT,sT), dot(sB,sB)), sSc = sDet > 0. ? inversesqrt(sDet) : 0.;
mat3 sTBN = mat3(sT*sSc, sB*sSc, sN0);
vec3 sAlb = vSCol.rgb, sEmit = vec3(0.), sMapN = vec3(0.,0.,1.);
float sRgh = vSMat.y, sMet = vSMat.z, sCav = 1., sThru = 0., sAO = mix(1., vSCol.a, uSK2.w);
vec3 wN = inverseTransformDirection(sN0, viewMatrix);
vec2 wq = abs(wN.y) > .7 ? vSW.xz : abs(wN.x) > abs(wN.z) ? vSW.zy : vSW.xy;
#if defined(SHIP_DECAL)
  vec4 sTx = textureGrad(tAtlas, vSUv, gx, gy);
  sAlb *= sTx.rgb; diffuseColor.a = sTx.a*vSMat.w; sMet = 0.;
  if (diffuseColor.a < .01) discard;
#elif defined(SHIP_GLASS)
  sMet = 0.; diffuseColor.a = vSMat.w;
#else
vec3 gr = texture(tGrime, wq*.37).rgb, gr2 = texture(tGrime, wq*1.9+.31).rgb;
if (sMode == 1) {
  int ch = min(int(vSMat.z*255.+.5), ${CHANNELS - 1});
  sEmit = sAlb*uCh[ch]*(exp2(vSMat.y*6.)-1.)*sAnim(int(vSMat.w*255.+.5), vSW)*uSK.z;
  if (sLay > 0) sEmit *= textureGrad(tSA, vec3(vSUv, float(sLay)), gx, gy).r*2.;
  sAlb = vec3(.04); sRgh = .35; sMet = 0.;
} else if (sMode == 2) {
  vec4 sTx = textureGrad(tAtlas, vSUv, gx, gy);
  float e = exp2(vSMat.y*6.)-1.; vec3 gc = uCh[min(sLay, ${CHANNELS - 1})];
  sEmit = sTx.rgb*sAlb*e*gc*sAnim(int(vSMat.w*255.+.5), vSW)*uSK.w;
  sAlb = e > 0. ? sTx.rgb*.1 + .008 : sTx.rgb*sAlb; sRgh = vSMat.z; sMet = 0.;
} else {
  vec2 uvS = vSUv; vec2 L = uLay[min(sLay, ${LAYERS.length - 1})]; float fl = float(sLay);
  #if SHIP_POM > 0
  if (L.x > 0. && uSRelief.x > 0.) {
    float fade = 1.-smoothstep(${(TUNE.reliefFadeM * 0.5).toFixed(1)}, ${TUNE.reliefFadeM.toFixed(1)}, length(vViewPosition));
    if (fade > 0.) {
      vec3 vt = vec3(dot(sV, sTBN[0]), dot(sV, sTBN[1]), max(dot(sV, sN0), 0.));
      float n = max(floor(float(SHIP_POM)*mix(1., .4, vt.z)), 4.), st = 1./n, d = 0.;
      vec2 duv = -vt.xy/max(vt.z, .3)*L.x*fade*st;
      float h = 1.-textureGrad(tSA, vec3(uvS, fl), gx, gy).b, ph = h;
      for (int i = 0; i < SHIP_POM; i++) { if (d >= h) break; ph = h; uvS += duv; d += st; h = 1.-textureGrad(tSA, vec3(uvS, fl), gx, gy).b; }
      if (d > 0.) { float a = h-d, b = ph-(d-st); uvS -= duv*clamp(a/min(a-b, -1e-4), 0., 1.); }
    }
  }
  #endif
  vec3 A = textureGrad(tSA, vec3(uvS, fl), gx, gy).rgb, B = textureGrad(tSB, vec3(uvS, fl), gx, gy).rgb;
  if (sLay >= ${PHOTO}) sAlb *= 2.*textureGrad(tSC, vec3(uvS, fl-${PHOTO}.), gx, gy).rgb;
  sAlb *= A.r*2.; sRgh += A.g-.5; if (L.x > 0.) sCav = mix(.6, 1., A.b);
  sMapN.xy = (B.xy*2.-1.)*uSK3.x; sMapN.z = sqrt(max(1.-dot(sMapN.xy,sMapN.xy), .05));
  if (L.y > .5) sMet = max(sMet, B.z*.9);
  float g = uSK.y;
  sAlb *= 1. + (gr.r-.5)*.26*g;
  sRgh += ((gr.r-.5)*.14 + (gr2.g-.5)*.1)*g;
  if (sMode == 3) sThru = vSMat.w;
  else {
    float dirt = clamp((1.-vSCol.a)*1.5, 0., 1.)*smoothstep(.3,.7,gr.r+.15)*g + smoothstep(.65,.95,gr.g)*.2*g*(1.-abs(wN.y));
    sAlb = mix(sAlb, sAlb*vec3(.64,.6,.55), clamp(dirt,0.,1.)*.55); sRgh += dirt*.12;
    // paint chips off bevelled edges
    float dev = 1.-abs(dot(sNg, sN0)), bev = smoothstep(.04, .2, dev)*(1.-smoothstep(.45,.65,dev));
    float w = vSMat.w*uSK.x;
    float chip = smoothstep(.66, .74, gr2.b*.7 + bev*.5*w + (w-.5)*.25)*step(.01, w)*(1.-sMet*.7);
    sAlb = mix(sAlb, vec3(.45,.45,.47), chip*.8); sMet = mix(sMet, 1., chip*.8); sRgh = mix(sRgh, .35, chip);
  }
  if (uSK2.x > 0.) {
    float fz = smoothstep(.6, .85, gr.r*.6+gr2.b*.5+(1.-vSCol.a)*.5+max(wN.y,0.)*.1)*uSK2.x;
    sAlb = mix(sAlb, vec3(.7,.76,.82), fz*.65); sRgh = mix(sRgh, .6, fz); sMet *= 1.-fz;
  }
}
#endif
diffuseColor.rgb = sAlb;
`;
const POST = `
{ float nv = saturate(dot(normal, geometryViewDir));
  reflectedLight.indirectDiffuse *= sAO*mix(1., sCav, .4);
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv, sAO, material.roughness);
  if (sThru > 0.) {
    vec3 amb = reflectedLight.indirectDiffuse/max(material.diffuseContribution, vec3(.02));
    reflectedLight.indirectDiffuse += amb*sAlb*sAlb*sThru*uSK3.y*1.5 + amb*sAlb*pow(1.-nv, 3.)*.25;
  }
  totalEmissiveRadiance = sEmit; }
`;
const OUT = `
#ifdef SHIP_GLASS
{ float f = .04+.96*pow(1.-saturate(dot(normal, geometryViewDir)), 5.);
  vec3 sp = reflectedLight.indirectSpecular + reflectedLight.directSpecular;
  float a = clamp(diffuseColor.a + f*.5, .03, 1.);
  outgoingLight = min((sp + (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse)*diffuseColor.a)/a, vec3(12.));
  diffuseColor.a = a; }
#endif
outgoingLight = clamp(outgoingLight, 0., 60.);
`;

const cache = new Map();
// kind: 'o' opaque, 'c' two-sided, 'd' decal, 'g' glass
export function surface(kind) {
  const pom = kind === 'o' ? TUNE.reliefSteps[hub.level] || 0 : 0, key = kind + pom;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const defs = `#define SHIP_POM ${pom}\n` + ({ d: '#define SHIP_DECAL\n', g: '#define SHIP_GLASS\n' }[kind] || '');
  if (kind === 'd') Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  if (kind === 'g') Object.assign(m, { transparent: true, depthWrite: false });
  if (kind === 'c') m.side = THREE.DoubleSide;
  m.name = 'ship-' + kind; m.userData.ship = kind;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, SU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VHEAD).replace('#include <project_vertex>', '#include <project_vertex>\n' + VBODY);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + defs + FHEAD)
      .replace('#include <map_fragment>', SURF)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(sRgh, .06, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(sMet, 0., 1.);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(sTBN*sMapN + sN0*1e-3);')
      .replace('#include <aomap_fragment>', POST)
      .replace('#include <opaque_fragment>', OUT + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'ship' + key;
  cache.set(key, m);
  return m;
}

export async function family(d) {
  await loadShared();
  return surface(d.kind === 'decal' ? 'd' : d.kind === 'glass' ? 'g' : d.doubleSide ? 'c' : 'o');
}
