// The PBR library (R.material), the batched kit material and R.shade for custom materials.
import * as THREE from '../vendor/three.module.min.js';
import { TEX as BAKED } from './baked.js';
import { LIB, KINDS, SHADE, resolveId, carves } from './library.js';
import { Q, patch, depthFor, FLATN, SEE, AUTUMN } from './shade.js';
import { POM } from './glsl.js';
import { texture, touch, track, solid, image, pixels } from './tex.js';
import { rgb } from './looks.js';
import { hash } from '../core/math.js';

const U = v => ({ value: v });
// A few scans came out glossier than the surface they stand for.
const MATTER = { grass: 0.85, meadow: 0.85, gravel: 0.85, moss: 0.9, ash: 0.9, canvas: 0.85, linen: 0.85, thatch: 0.9, bark: 0.85, terracotta: 0.75, stone_trim: 0.7, timber: 0.7, rope: 0.85 };
export const TEX = Object.fromEntries(Object.entries(BAKED).map(([k, t]) => [k, MATTER[k] > t[7] ? [...t.slice(0, 4), t[4] + MATTER[k] - t[7], t[5], t[6], MATTER[k]] : t]));
const col = c => { const [r, g, b] = rgb(c); return new THREE.Color(r, g, b); };
const num = (v, d) => (v === undefined || v === null || v === '' ? d : typeof v === 'boolean' ? +v : Number.isFinite(+v) ? +v : d);
const texPath = (id, n) => `assets/gfx/tex/${id}${n ? '_n' : ''}.webp`;

// ------------------------------------------------------------------ shared surface code
// Inputs set by the caller before SURFACE runs:
//   sUV (metres or uv units), sK (uv -> texture scale), sMean, sRough (a,b,c,offset), sP (depth, normal, metal, wear)
//   sA (grime, wet, moss, kind), sT (tint rgb, amount), sM (keep, gild, macro, glow), sF (sss, sheen, coat, carve)
const SURF_HEAD = kit => /* glsl */`
${kit ? 'uniform highp sampler2DArray tKA, tKN; float sL;' : 'uniform sampler2D tA, tN;'}
vec2 sGx, sGy; float sLod, sK;
vec4 sAlb(vec2 p){ return ${kit ? 'textureGrad(tKA, vec3(p, sL), sGx, sGy)' : 'textureGrad(tA, p, sGx, sGy)'}; }
vec4 sNrm(vec2 p){ return ${kit ? 'textureGrad(tKN, vec3(p, sL), sGx, sGy)' : 'textureGrad(tN, p, sGx, sGy)'}; }
float pomH(vec2 p){ return ${kit ? 'textureLod(tKN, vec3(p, sL), sLod).b' : 'textureLod(tN, p, sLod).b'}; }
float sTexW(){ return float(${kit ? 'textureSize(tKN, 0).x' : 'textureSize(tN, 0).x'}); }
${POM}
varying vec2 vT; varying vec4 vE; varying vec4 vS; varying vec3 vO; varying vec3 vON;
`;

// Surface evaluation. Writes diffuseColor, gRough, gMetal, gN, gEm.
const SURFACE = /* glsl */`
  vec3 toP = vW - cameraPosition; float dist = length(toP); vec3 rd = toP / max(dist, 1e-4);
  vec3 dp1 = dFdx(vW), dp2 = dFdy(vW);
  vec3 gn = cross(dp1, dp2); gn = dot(gn, gn) > 1e-20 ? normalize(gn) : gWN;
  vec3 c1 = cross(dp2, gn), c2 = cross(gn, dp1);
  float inv = 1. / max(dot(dp1, c1), 1e-14);
  vec2 q0 = vT, dq1 = dFdx(vT), dq2 = dFdy(vT);
  vec3 gU = (c1 * dq1.x + c2 * dq2.x) * inv, gV = (c1 * dq1.y + c2 * dq2.y) * inv;
  float dens = max(length(gU), length(gV));
  vec3 o1 = dFdx(vO), o2 = dFdy(vO); vec4 de1 = dFdx(vE), de2 = dFdy(vE);
  // UVs that are missing or plainly not in metres fall back to box projection in the object's frame
  if (sProj > 1.5 || (sProj > .5 && (dens < .2 || dens > 5.))) {
    vec3 an = abs(vON); vec3 ax, ay;
    if (an.y > an.x && an.y > an.z) { ax = vec3(1, 0, 0); ay = vec3(0, 0, -1); }
    else if (an.x > an.z) { ax = vec3(0, 0, -sign(vON.x)); ay = vec3(0, 1, 0); }
    else { ax = vec3(sign(vON.z), 0, 0); ay = vec3(0, 1, 0); }
    q0 = vec2(dot(vO, ax), dot(vO, ay)); dq1 = vec2(dot(o1, ax), dot(o1, ay)); dq2 = vec2(dot(o2, ax), dot(o2, ay));
    gU = (c1 * dq1.x + c2 * dq2.x) * inv; gV = (c1 * dq1.y + c2 * dq2.y) * inv;
  }
  // textures are stored top row first
  vec2 tc = vec2(q0.x, -q0.y) * sK; vec2 flip = vec2(sK, -sK);
  sGx = dq1 * flip; sGy = dq2 * flip;
  float foot = max(length(dp1), length(dp2)), footMin = max(min(length(dp1), length(dp2)), 1e-5);
  sLod = max(0., log2(mix(footMin, foot, .35) * max(length(gU), 1e-4) * sK * sTexW()));
  int kind = int(sA.w + .5);

  // edges of the face
  float rim = 1e3; vec4 eA = vec4(0.); bool edged = vS.w > .5;
  if (edged) {
    eA = (de1 * dot(c1, rd) + de2 * dot(c2, rd)) * inv;
    rim = max(min(min(vE.x, vE.y), min(vE.z, vE.w)), 0.);
  }
  float D = sP.x, hit = 0., pK = 0.;
  #if POM_MAX > 1
  if (D > 0. && uPom.x > .5) {
    float curv = vS.x;
    if (curv > 0.) D = min(D, .1 / curv);
    if (edged) { float span = min(min(vE.x + vE.y, vE.x + vE.z), min(vE.y + vE.w, vE.z + vE.w)); if (vS.w < 1.5) D = min(D, max(span, .05) * .06); }
    pK = (1. - smoothstep(uPom.y * .6, uPom.y, dist)) * smoothstep(.7, 2.5, D / footMin);
    if (pK > .01) {
      bool carve = sF.w > .5;
      float Dm = D * pK, c = -dot(rd, gWN); vec3 rt = rd + gWN * c; bool open = false;
      float bend = carve && curv > .05 ? .5 * curv * dot(rt, rt) : 0.;
      float cc = bend > 1e-3 ? max(c, .03) : max(c, .15);
      float tEnd = pomSpan(cc, bend, Dm, open);
      if (carve && edged && vS.w < 1.5) for (int i = 0; i < 4; i++) if (vE[i] < 500. && eA[i] < -1e-4) {
        float te = max(vE[i], 0.) / -eA[i];
        if (te < tEnd) {
          // carve only where the neighbouring face turns away from the eye; otherwise carry on across the shared edge
          vec3 inward = (c1 * de1[i] + c2 * de2[i]) * inv; float il = length(inward);
          if (il > 1e-6 && dot(inward / il, rd) < -.05) { tEnd = te; open = true; }
        }
      }
      vec2 duv = vec2(dot(gU, rt), dot(gV, rt)) * flip;
      float steps = pomSteps(cc, tEnd / foot);
      if (open) steps = max(steps, min(uPom.x, 12.));
      float t = pomMarch(tc, duv, cc, bend, Dm, tEnd, open, steps, hit);
      if (t < 0.) { if (pK > .5) discard; t = tEnd; }
      tc += duv * t;
      float lc = dot(uSunD, gWN);
      if (lc > 0.) { vec3 lt = uSunD - gWN * lc; gSun = mix(1., pomShadow(tc, vec2(dot(gU, lt), dot(gV, lt)) * flip, lc, Dm, hit), pK); }
    }
  }
  #endif

  vec3 a = sAlb(tc).rgb;
  #if S3Q > 0
  vec3 nm = sNrm(tc).rgb;
  #else
  vec3 nm = vec3(.5, .5, .7);
  #endif
  float h = nm.b; vec2 nn = (nm.xy * 2. - 1.) * sP.y;
  float l0 = luma(a);
  float rgh = sR.x + sR.y * h + sR.z * l0 + sR.w;
  float met = sP.z;
  // gilded threads
  float gild = sM.y > 0. ? smoothstep(.25, .5, (a.g - a.b) / max(a.r, .01)) * smoothstep(.3, .5, a.g / max(a.r, .01)) * sM.y : 0.;
  if (sT.a > 0.) {
    float det = clamp(l0 / max(luma(sMean), .004), 0., 3.);
    // recolour around the mean, keeping some of the original hue variation
    vec3 ratio = clamp(a / max(sMean, vec3(.004)), 0., 3.);
    vec3 tinted = sM.x > .99 ? a * sT.rgb : sT.rgb * mix(vec3(det), ratio, .25 + sM.x * .75);
    a = mix(a, tinted, sT.a * (1. - gild));
  }
  met = max(met, gild * .8); rgh = mix(rgh, .35, gild);
  if (kind == 7) a *= uLeaf;
  gAO = 1. - vS.z;

  #if S3Q > 0
  {
    vec2 wp2 = abs(gWN.y) > .7 ? vW.xz : vec2(vW.x + vW.z, vW.y);
    vec3 n1 = texture2D(tNoise, wp2 * .23 + 3.1).rgb;
    vec3 n2 = texture2D(tNoise, wp2 * 1.3 + 7.7).rgb;
    vec3 wr = texture2D(tWear, q0 * .9 + .37).rgb;
    float mac = texture2D(tNoise, vW.xz * .031 + vW.y * .02).r;
    bool hard = kind == 0 || kind == 1 || kind == 2 || kind == 6 || kind == 9;
    bool soft = kind == 3 || kind == 8;
    a *= mix(1., .84 + .32 * mac, sM.z * (kind == 4 ? 1.6 : 1.)) * mix(1., .93 + .14 * n1.g, sM.z);
    // imperfections: smudges, hairline scratches, fine grain
    float imp = kind == 4 || kind == 7 ? .3 : 1.;
    rgh += ((wr.r - .5) * .16 + (wr.b - .5) * .06) * imp + wr.g * (hard || kind == 5 ? .14 : 0.);
    if (hard) a *= 1. + wr.g * .06 - (wr.r - .5) * .06;
    float age = sA.x, wall = 1. - smoothstep(.5, .85, abs(gWN.y));
    float hollow = (1. - h) * (1. - h);
    float cav = vS.z;
    if (kind != 5 && kind != 8) {
      gAO *= 1. - hollow * (kind == 6 ? .1 : .35);
      // grime in hollows and creases, streaks down walls, damp at the foot
      float grime = hollow * .5 + cav * 1.2;
      if (hard && kind != 6) {
        float streak = texture2D(tNoise, vec2((vW.x + vW.z) * .8, vW.y * .06)).g * texture2D(tNoise, vec2((vW.x - vW.z) * .21, vW.y * .04 + .4)).r;
        float gy = vW.y - uEnvK.y;
        grime += smoothstep(.28, .55, streak) * wall * .35 + (1. - smoothstep(0., .9 + n1.r, gy)) * step(-.3, gy) * wall * .6 * sGround;
      }
      grime = sat(grime * age * (.6 + .8 * n1.r));
      a = mix(a, a * vec3(.55, .5, .44), grime * .75);
      rgh = mix(rgh, max(rgh, .85), grime * .6);
      if (kind == 1) { float ox = sat(grime * smoothstep(.4, .7, n2.g + n1.r * .3) * 1.5) * step(a.r, a.b * 1.6 + .2);
        a = mix(a, vec3(.2, .08, .03) * (.6 + n2.r), ox * .6); met *= 1. - ox * .8; rgh = mix(rgh, .85, ox); }
      if (kind == 2) a = mix(a, vec3(luma(a)) * 1.1, sat(age - .5) * n1.g * .5);
      // worn edges
      float wear = sP.w;
      if (wear > 0. && hard) {
        float chip = n2.g * .6 + wr.b * .4;
        float e = max(vS.y, edged ? 1. - smoothstep(0., .015 + .06 * chip, rim) : 0.);
        e = max(e, smoothstep(.82, 1., h) * .35 * step(.015, sP.x));
        e = sat(e * smoothstep(.25, .6, chip + wear * .2) * wear * 1.3);
        if (kind == 1) { a = mix(a, min(a * 1.5 + .12, vec3(1.)), e * .8); met = mix(met, 1., e); rgh = mix(rgh, .25, e); }
        else if (kind == 9) { a = mix(a, sP.x > .013 && sP.w > 1.1 ? vec3(.22, .13, .07) * (.7 + h * .6) : a * .75 + .04, e * .85); rgh = mix(rgh, .8, e); }
        else if (kind == 2) { a = mix(a, a * 1.6 + vec3(.04, .025, .012), e * .7); rgh = mix(rgh, .4, e * .6); }
        else { a = mix(a, a * 1.3 + .02, e * .6); rgh = mix(rgh, rgh * .85, e); }
      }
      // moss
      float mossK = sA.z * .8;
      if (mossK > 0. && kind != 1 && kind != 6 && kind != 7 && !soft) {
        float m = smoothstep(.62 - mossK * .35, .8 - mossK * .3, n1.r * .65 + hollow * .35 + cav * .4 + max(gWN.y, 0.) * .22 + (n2.r - .5) * .3) * sat(mossK * 2.);
        vec3 mc = mix(vec3(.05, .09, .015), vec3(.13, .19, .03), n2.g) * (.7 + .6 * wr.b);
        a = mix(a, mc, m * .9); rgh = mix(rgh, .95, m); nn = mix(nn, (wr.bg - .5) * .8 + nn * .4, m * .6);
      }
      if (hard) {
        float dust = sat(uAge.z * smoothstep(.6, .95, gWN.y) * (.4 + .8 * n1.r));
        a = mix(a, mix(a, vec3(.3, .25, .19), .6), dust * .5); rgh = mix(rgh, .9, dust); met *= 1. - dust * .6;
        float soot = uAge.w * smoothstep(.35, .8, n1.g + hollow * .3 + cav * .4);
        a *= 1. - soot * .6; rgh = mix(rgh, .95, soot * .6);
      }
    }
    // wetness
    float wet = max(sA.y, uWet * (kind == 5 ? 0. : .4 + .6 * smoothstep(.3, .9, gWN.y)) * sGround);
    if (wet > .01 && kind != 5) {
      float pud = kind == 4 || kind == 0 ? smoothstep(.5, .62, mac * .5 + n1.r * .4 + (1. - h) * .3) * smoothstep(.8, .95, gWN.y) * wet : 0.;
      a *= mix(1., .6, wet * (1. - met)); rgh = mix(rgh, mix(.3, .05, pud), sat(wet)); nn *= 1. - pud;
    }
  }
  #endif
  gRough = clamp(rgh, .04, 1.); gMetal = clamp(met, 0., 1.);
  // tangent frame from the uv gradients
  {
    vec3 T = gU - gWN * dot(gWN, gU), B = gV - gWN * dot(gWN, gV);
    T *= inversesqrt(max(dot(T, T), 1e-20)); B *= inversesqrt(max(dot(B, B), 1e-20));
    gN = normalize(gWN + T * nn.x + B * nn.y);
    #if S3Q > 0
    if (edged && rim < .02 && vS.w < 1.5) { // a hint of rounding along sharp rims
      vec3 o = vec3(0.);
      for (int i = 0; i < 4; i++) if (vE[i] < .02) o -= normalize(c1 * de1[i] + c2 * de2[i] + 1e-12) * (1. - vE[i] / .02);
      gN = normalize(gN + o * .5);
    }
    #endif
  }
  gSss = sF.x; gSheen = sF.y; gCoat = sF.z;
  if (kind == 7) { gSssC = vec3(1.05, 1.15, .55); gThin = .6; }
  else if (kind == 3) { gSssC = vec3(1., .95, .9); gThin = .5; }
  else gSssC = vec3(1., .7, .45);
  gRim = kind == 4 ? .05 : kind == 5 ? .1 : .22;
  diffuseColor.rgb *= a;
  gEm = a * sM.w;
`;

const V_HEAD = 'attribute vec4 s3e; attribute vec4 s3s; varying vec2 vT; varying vec4 vE; varying vec4 vS; varying vec3 vO; varying vec3 vON;';
const V_MAIN = `vT = uv; vE = s3e; vS = s3s; vON = objectNormal;
  { float sc = length(modelMatrix[0].xyz);
    #ifdef USE_INSTANCING
    sc *= length(instanceMatrix[0].xyz);
    #endif
    vO = position * sc; }`;
const OUT = {
  fRough: 'float roughnessFactor = gRough;', fMetal: 'float metalnessFactor = gMetal;',
  fNormal: 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);',
  fEmit: 'totalEmissiveRadiance += gEm;',
};
const DECL = 'float gRough = .8, gMetal = 0.; vec3 gN = gWN, gEm = vec3(0.);';

// ------------------------------------------------------------------ library materials
const cache = new Map(), holders = new Map();
function maps(id) {
  let h = holders.get(id);
  if (h) { touch(h.a.value); touch(h.n.value); if (!Q.lite && !h.np) loadN(id, h); return h; }
  const t = TEX[id], enc = v => Math.round(255 * Math.min(1, v) ** (1 / 2.2));
  h = { a: { value: solid(enc(t[1]), enc(t[2]), enc(t[3]), 255, true), shared: true }, n: { value: FLATN, shared: true } };
  h.ap = track(texture(texPath(id), { srgb: true }).then(x => { h.a.value = x; }));
  if (!Q.lite) loadN(id, h);
  holders.set(id, h); return h;
}
function loadN(id, h) { h.np = track(texture(texPath(id, 1)).then(x => { h.n.value = x; })); }
export const materialMaps = id => { const r = resolveId(id); return r ? maps(r) : null; };
export function loadMaterials(ids = []) { return Promise.all(ids.map(resolveId).filter(Boolean).map(id => { const h = maps(id); return Promise.all([h.ap, h.np]); })); }
export function touchAll() { for (const [id, h] of holders) if (!Q.lite && !h.np) loadN(id, h); }

const OPTS = ['tint', 'color', 'mul', 'rough', 'metal', 'scale', 'wear', 'grime', 'wet', 'moss', 'pom', 'sss', 'sheen', 'emit', 'emitK', 'double', 'opacity', 'uv', 'carve', 'normal', 'wind', 'rim', 'coat', 'side', 'vcol'];

// o: {tint, rough, metal, scale, wear, grime, wet, moss, pom, sss, emit, emitK, double, opacity, unique, ...}
export function material(id, o = {}) {
  o = o || {};
  const rid = resolveId(id);
  const clean = {}; for (const k of OPTS) if (o[k] !== undefined && o[k] !== null) clean[k] = o[k];
  const key = (rid || '?' + id) + JSON.stringify(clean);
  if (!o.unique && cache.has(key)) { if (rid) maps(rid); return cache.get(key); }
  const mid = rid || 'plaster', L = LIB[mid], t = TEX[mid];
  let tint = clean.tint ?? clean.color;
  if (!rid && tint === undefined) tint = '#' + new THREE.Color().setHSL((hash(String(id)) % 100) / 100, 0.25, 0.5).getHexString();
  if (mid === 'emissive' && tint === undefined) tint = clean.emit && clean.emit !== true && typeof clean.emit !== 'number' ? clean.emit : '#ffd890';
  const h = maps(mid);
  const sc = num(clean.scale, 1) || 1;
  // pom: true/false, or a depth in metres
  let depth = clean.pom === undefined ? L.d : clean.pom === true ? (L.d || 0.03) : clean.pom === false ? 0 : num(clean.pom, L.d);
  if (clean.pom === undefined) depth *= Math.min(2, Math.max(0.5, Math.sqrt(sc)));
  const carve = clean.carve !== undefined ? +!!clean.carve : carves(L) || (typeof clean.pom === 'number' && depth >= 0.02) ? 1 : 0;
  const opacity = num(clean.opacity, L.opacity ?? 1);
  const tc = tint !== undefined ? col(tint) : new THREE.Color(1, 1, 1);
  const glow = L.glow ? L.glow * num(clean.emitK, 1) * (clean.emit === false || clean.emit === 0 ? 0 : 1) : 0;
  const kind = KINDS[L.k];
  const age = clean.grime !== undefined ? num(clean.grime, 0.5) : -1;
  const uni = {
    tA: h.a, tN: h.n,
    uMean: U(new THREE.Vector4(t[1], t[2], t[3], 1 / (t[0] * sc))),
    uR: U(new THREE.Vector4(t[4], t[5], t[6], clean.rough !== undefined ? num(clean.rough, t[7]) - t[7] : 0)),
    uP: U(new THREE.Vector4(depth, L.n * num(clean.normal, 1), num(clean.metal, L.m), clean.wear !== undefined ? num(clean.wear, 1) * 1.2 : L.w * 0.6)),
    uA: U(new THREE.Vector4(age, num(clean.wet, 0), clean.moss !== undefined ? num(clean.moss, 0) : -1, kind)),
    uT: U(new THREE.Vector4(tc.r, tc.g, tc.b, tint !== undefined ? 1 : 0)),
    uM: U(new THREE.Vector4(L.keep, L.gild, L.macro, glow)),
    uF: U(new THREE.Vector4(num(clean.sss, L.sss), num(clean.sheen, L.sheen), num(clean.coat, L.coat), carve)),
    uX: U(new THREE.Vector4(clean.uv === 'box' || clean.uv === 'world' ? 2 : clean.uv === 'mesh' ? 0 : 1, num(clean.wind, 0), num(clean.rim, -1), L.lamp ? 1 : 0)),
  };
  const dbl = clean.double || clean.side === 'double' || mid === 'sail';
  const mat = new THREE.MeshStandardMaterial({ roughness: t[7], metalness: L.m, side: dbl ? THREE.DoubleSide : THREE.FrontSide, transparent: opacity < 1, opacity });
  if (clean.mul !== undefined) mat.color.copy(col(clean.mul));
  if (clean.vcol) mat.vertexColors = true;
  if (clean.emit && !L.glow) { mat.emissive.copy(clean.emit === true || typeof clean.emit === 'number' ? (tint !== undefined ? tc : new THREE.Color(t[1], t[2], t[3])) : col(clean.emit)); mat.emissiveIntensity = num(clean.emitK, typeof clean.emit === 'number' && clean.emit < 20 ? clean.emit : 2); }
  else if (clean.emit && L.glow && typeof clean.emit !== 'number' && clean.emit !== true) { const e = col(clean.emit); uni.uT.value.set(e.r, e.g, e.b, 1); }
  const glass = mid === 'glass' || (opacity < 1 && !L.water), water = !!L.water, wind = uni.uX.value.y > 0;
  if (glass || water) { mat.depthWrite = false; }
  const ageK = L.k === 'polish' ? 0.3 : L.k === 'cloth' ? 0.5 : L.k === 'ground' || L.k === 'foliage' ? 0.3 : 0.8;
  patch(mat, {
    key: 'lib' + (glass ? 'g' : '') + (water ? 'w' : '') + (wind ? 'v' : '') + (clean.emit && !L.glow ? 'e' : ''), uniforms: uni,
    vHead: V_HEAD + 'uniform vec4 uX;',
    vWorld: V_MAIN + (wind ? 's3w.xyz += windAt(s3w.xyz, uX.y);' : ''),
    fHead: SURF_HEAD(false) + 'uniform vec4 uMean, uR, uP, uA, uT, uM, uF, uX;',
    fMap: `${DECL}
    {
      sK = uMean.w; vec3 sMean = uMean.rgb; vec4 sR = uR, sP = uP, sA = uA, sT = uT, sM = uM, sF = uF; float sProj = uX.x, sGround = 1.;
      if (sA.x < 0.) sA.x = uAge.x * ${ageK.toFixed(2)};
      if (sA.z < 0.) sA.z = uAge.y * ${L.k === 'ground' || L.k === 'paint' ? '.4' : '.8'};
      ${SURFACE.replace('vec2 q0 = vT,', water ? 'vec2 q0 = vT + vec2(uTime * .05, uTime * .03),' : 'vec2 q0 = vT,')}
      if (uX.z >= 0.) gRim = uX.z;
      if (uX.w > 0.) gEm *= mix(.15, 1.5, uEnvK.w);
      ${water ? `{ vec2 w2 = texture2D(tN, tc * 1.7 - uTime * .02).xy * 2. - 1.; gN = normalize(gN + vec3(w2.x, 0., w2.y) * .5); }` : ''}
      ${glass ? `{ float fr = pow(1. - sat(dot(gWN, -rd)), 4.); diffuseColor.a = mix(diffuseColor.a, 1., fr * .8); }` : ''}
    }`,
    ...OUT,
    fEmit: clean.emit && !L.glow ? 'totalEmissiveRadiance = totalEmissiveRadiance * (.4 + diffuseColor.rgb * 1.5) + gEm;' : OUT.fEmit,
  });
  mat.name = id; mat.userData.lib = mid; mat.userData.relief = depth; mat.userData.opts = clean;
  if (!o.unique) cache.set(key, mat);
  return mat;
}

// ------------------------------------------------------------------ kit: many library materials in one draw
// Vertex layout: uv (metres), s3c (sRGB tint, a = amount), s3m (material index, emission/8, wind/2, flags), s3s, s3e.
// Untextured kit surfaces: [kind, roughness, metal, sss, coat, glow, wear]
export const KIT_FLAT = { matte: ['paint', 0.85, 0, 0, 0, 0, 0.5], satin: ['soft', 0.5, 0, 0.25, 0, 0, 0], gloss: ['polish', 0.22, 0, 0, 0.6, 0, 0], chrome: ['metal', 0.25, 1, 0, 0, 0, 0.5],
  glow: ['soft', 0.6, 0, 0, 0, 0, 0], flesh: ['soft', 0.42, 0, 0.7, 0.25, 0, 0], gem: ['glass', 0.06, 0.3, 0, 1, 0.35, 0], rubber: ['soft', 0.3, 0, 0.4, 0.5, 0, 0], gilt: ['metal', 0.28, 0.55, 0, 0.8, 0, 0] };
export const KIT_IDS = [...Object.keys(LIB), ...Object.keys(KIT_FLAT)];
const KIT_INDEX = Object.fromEntries(KIT_IDS.map((k, i) => [k, i]));
export const kitIndex = id => KIT_INDEX[id] ?? KIT_INDEX[resolveId(id) || 'plaster'];
const NK = 96;
let kit = null;

function makeKit(size, slots) {
  const mk = srgb => { const t = new THREE.DataArrayTexture(new Uint8Array(size * size * 4 * slots), size, size, slots);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, Q.level * 2 || 1); t.needsUpdate = true; return t; };
  const table = new Float32Array(NK * 4 * 6);
  const tt = new THREE.DataTexture(table, NK, 6, THREE.RGBAFormat, THREE.FloatType); tt.needsUpdate = true;
  const K = { size, slots, A: mk(true), N: mk(false), table, tt, slot: new Map(), used: new Map(), free: [...Array(slots).keys()], epoch: 0, uA: { value: null, shared: true }, uN: { value: null, shared: true }, uTab: { value: tt, shared: true } };
  K.uA.value = K.A; K.uN.value = K.N;
  KIT_IDS.forEach((id, i) => writeRow(K, i, id, -1));
  return K;
}
function writeRow(K, i, id, slot) {
  const row = (r, a, b, c, d) => K.table.set([a, b, c, d], (r * NK + i) * 4);
  const F = KIT_FLAT[id];
  if (F) { row(0, 0.6, 0.6, 0.6, 1); row(1, F[1], 0, 0, -1); row(2, 0, 0, F[2], F[6]); row(3, 0, 0, 0.3, F[5]); row(4, F[3], 0, F[4], 0); row(5, KINDS[F[0]], 0.4, 0, F[1]); K.tt.needsUpdate = true; return; }
  const L = LIB[id], t = TEX[id];
  row(0, t[1], t[2], t[3], 1 / t[0]);
  row(1, t[4], t[5], t[6], slot);
  row(2, L.d, L.n, L.m, L.w * 0.7);
  row(3, L.keep, L.gild, L.macro * 0.6, L.glow);
  row(4, L.sss, L.sheen, L.coat, carves(L) ? 1 : 0);
  row(5, KINDS[L.k], L.k === 'polish' ? 0.3 : L.k === 'cloth' ? 0.5 : L.k === 'ground' || L.k === 'foliage' ? 0.3 : 0.8, L.lamp ? 1 : 0, t[7]);
  K.tt.needsUpdate = true;
}
function fill(K, arr, slot, px) {
  const n = K.size * K.size * 4; arr.image.data.set(px, slot * n);
  if (arr.addLayerUpdate) arr.addLayerUpdate(slot);
  K.dirty = true;
}
let flushQ = false;
function flushKit() {
  if (flushQ) return; flushQ = true;
  queueMicrotask(() => { flushQ = false; if (kit?.dirty) { kit.A.needsUpdate = true; kit.N.needsUpdate = true; kit.dirty = false; } });
}
// Makes sure these materials have a slot in the kit array.
export function kitUse(ids) {
  const K = kit; if (!K) return Promise.resolve();
  const jobs = [];
  for (const raw of ids) {
    const id = typeof raw === 'number' ? KIT_IDS[raw] : KIT_FLAT[raw] ? raw : resolveId(raw) || 'plaster';
    if (!id || KIT_FLAT[id]) continue;
    K.used.set(id, K.epoch);
    if (K.slot.has(id)) { jobs.push(K.slot.get(id).p); continue; }
    let s = K.free.shift();
    if (s === undefined) { // evict the least recently used
      let old = null; for (const [k, e] of K.slot) if (K.used.get(k) < K.epoch && (!old || K.used.get(k) < K.used.get(old))) old = k;
      if (!old) continue; // stays flat coloured
      s = K.slot.get(old).s; K.slot.delete(old); writeRow(K, KIT_INDEX[old], old, -1);
    }
    const e = { s };
    e.p = track(Promise.all([image(texPath(id), K.size), Q.lite ? null : image(texPath(id, 1), K.size)]).then(([a, n]) => {
      if (kit !== K || K.slot.get(id) !== e) return;
      fill(K, K.A, s, pixels(a, K.size)); a.close?.();
      if (n) { fill(K, K.N, s, pixels(n, K.size)); n.close?.(); }
      writeRow(K, KIT_INDEX[id], id, s); flushKit();
    }));
    K.slot.set(id, e); jobs.push(e.p);
  }
  return Promise.all(jobs);
}
export function kitTrim() { if (kit) kit.epoch++; }

const kitMats = new Map();
export function setupKit(q) {
  const [size, slots] = q.kit;
  if (kit && kit.size === size && kit.slots === slots) return;
  const old = kit ? [...kit.slot.keys()] : [];
  if (kit) { kit.A.dispose(); kit.N.dispose(); }
  const prev = kit; kit = makeKit(size, slots);
  if (prev) { prev.uA.value = kit.A; prev.uN.value = kit.N; prev.uTab.value = kit.tt; kit.uA = prev.uA; kit.uN = prev.uN; kit.uTab = prev.uTab; prev.tt.dispose(); }
  if (old.length) kitUse(old);
}

const KIT_V = `
  attribute vec4 s3c; attribute vec4 s3m; varying vec4 vC; flat varying float vId; varying vec2 vMF; uniform vec4 uKT;`;
const KIT_WIND = `float kw = s3m.z * 2.; if (kw > 0.) s3w.xyz += windAt(s3w.xyz, kw);`;
let kitDepth;
// o: { double, tint (recolours parts flagged tintable), glow, unique, see, held (clean, with character fill) }
// An InstancedMesh with instanceColor recolours tintable parts per instance.
export function kitMaterial(o = {}) {
  const key = JSON.stringify([!!o.double, o.tint ?? null, o.glow ?? 1, !!o.see, o.moss ?? -1, o.grime ?? -1, o.wet ?? 0, !!o.held, !!o.autumn]);
  if (!o.unique && kitMats.has(key)) return kitMats.get(key);
  const tc = o.tint !== undefined && o.tint !== null ? col(o.tint) : new THREE.Color(1, 1, 1);
  const uni = { tKA: kit.uA, tKN: kit.uN, tTab: kit.uTab, uKT: U(new THREE.Vector4(tc.r, tc.g, tc.b, o.autumn ? 2 : o.tint != null ? 1 : 0)), uKG: U(new THREE.Vector4(o.glow ?? 1, o.moss ?? -1, o.grime ?? -1, o.wet ?? 0)), uKHit: U(new THREE.Vector4()) };
  const mat = new THREE.MeshStandardMaterial({ side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  patch(mat, {
    key: 'kit' + (o.see ? 's' : '') + (o.held ? 'h' : ''), uniforms: uni,
    vHead: V_HEAD + KIT_V + AUTUMN,
    vWorld: V_MAIN + `vC = vec4(pow(s3c.rgb, vec3(2.2)), s3c.a); vId = floor(s3m.x * 255. + .5); vMF = vec2(s3m.y * 8., floor(s3m.w * 255. + .5));
      if (mod(vMF.y, 2.) > .5) {
        if (vId == ${KIT_INDEX.leaves}. && vMF.y < 31.5) { float hs = treeHash(); vC = vec4(mix(vC.rgb, autumnOf(hs) * .6, uKT.a > 1.5 ? 1. : autumnK(hs)), 1.); }
        if (uKT.a > 0. && uKT.a < 1.5) vC = vec4(uKT.rgb, 1.);
        #ifdef USE_INSTANCING_COLOR
        vC = vec4(instanceColor, 1.);
        #endif
      }` + KIT_WIND,
    fColor: '',
    fHead: SURF_HEAD(true) + 'uniform float uAutumn; uniform highp sampler2D tTab; uniform vec4 uKG, uKHit; varying vec4 vC; flat varying float vId; varying vec2 vMF;',
    fMap: `${o.see ? SEE : ''}${DECL}
    {
      int id = int(vId + .5);
      vec4 r0 = texelFetch(tTab, ivec2(id, 0), 0), r1 = texelFetch(tTab, ivec2(id, 1), 0), sP = texelFetch(tTab, ivec2(id, 2), 0);
      vec4 sM = texelFetch(tTab, ivec2(id, 3), 0), sF = texelFetch(tTab, ivec2(id, 4), 0), r5 = texelFetch(tTab, ivec2(id, 5), 0);
      int fl = int(vMF.y + .5);
      sK = r0.w; sL = max(r1.w, 0.); vec3 sMean = r0.rgb; vec4 sR = vec4(r1.xyz, 0.);
      vec4 sT = vC;
      if ((fl & 2) != 0) sR.w = -.3;   // glossy
      if ((fl & 4) != 0) sR.w = .25;   // matte
      if ((fl & 8) != 0) sF.w = 0.;    // never carve
      vec4 sA = vec4((uKG.z >= 0. ? uKG.z : uAge.x) * r5.y, uKG.w, uKG.y >= 0. ? uKG.y : uAge.y * .7, r5.x);
      float sProj = 0., sGround = ${o.held ? '0.' : '.5'};
      ${o.held ? 'sA.x *= .4; sA.z = 0.; sF.w = 0.; sP.x = min(sP.x, .004);' : ''}
      if (r1.w < 0.) sP.x = 0.;
      sM.w *= uKG.x * (r5.z > .5 || (fl & 16) != 0 ? mix(.12, 1.6, uEnvK.w) : 1.);
      ${SURFACE.replace('if (kind == 7) a *= uLeaf;', 'if (kind == 7 && uAutumn <= 0.) a *= uLeaf;').replace('vec3 a = sAlb(tc).rgb;', 'vec3 a = r1.w < 0. ? sMean : sAlb(tc).rgb;').replace('vec3 nm = sNrm(tc).rgb;', 'vec3 nm = r1.w < 0. ? vec3(.5, .5, .7) : sNrm(tc).rgb;')}
      if ((fl & 16) != 0) gEm += a * vMF.x * uKG.x * mix(.1, 1.4, uEnvK.w); else gEm += a * vMF.x * uKG.x;
      if (r5.x == 5. && sP.z < .2 && sM.w <= 0.) { gRough = .08; diffuseColor.rgb *= .5; gCoat = 1.; }
      // panes read as dark glass by day
      if (r5.z > .5) { diffuseColor.rgb *= mix(vec3(.16, .2, .26), vec3(.6), uEnvK.w); gCoat = .8; gRough = .12; }
      else if ((fl & 16) != 0) diffuseColor.rgb *= mix(.3, 1., uEnvK.w);
      ${o.held ? 'gFill = .7; gRim = .6;' : ''}
    }`,
    ...OUT,
    fLight: 'if (uKHit.a > 0.) totalEmissiveRadiance += uKHit.rgb * uKHit.a;',
  });
  mat.name = 'kit'; mat.userData.kit = true;
  if (!o.unique) kitMats.set(key, mat);
  return mat;
}
export function kitDepthMaterial() { return (kitDepth ||= depthKit()); }
function depthKit() { return depthFor('kit', { vHead: 'attribute vec4 s3m;', vWorld: KIT_WIND }); }

// ------------------------------------------------------------------ R.shade
const SHADE_F = 'uniform vec4 uSh, uSh2, uSh3, uHit; uniform vec3 uSssC;';
// Brings a custom standard or physical material into the shared lighting.
export function shade(mat, p = {}) {
  if (!mat || !(mat.isMeshStandardMaterial)) return mat;
  p = { ...(mat.userData || {}), ...(p || {}) };
  if (mat.userData.s3 && mat.u?.uSh) { setShade(mat, p); return mat; }
  if (mat.userData.s3) return mat;
  const uni = { uSh: U(new THREE.Vector4()), uSh2: U(new THREE.Vector4()), uSh3: U(new THREE.Vector4()), uSssC: U(new THREE.Color()), uHit: U(new THREE.Vector4()), uShW: U(new THREE.Vector4()) };
  mat.u = uni; const d = setShade(mat, p);
  const pom = num(p.pom, 0), hasPom = pom > 0 && !!mat.normalMap, wind = uni.uShW.value.x > 0, aged = d.aged, leaf = p.kind === 'foliage';
  const flipN = leaf || p.softNormals;
  let fMap, fNormal;
  if (hasPom) {
    // height rides in the blue channel of the normal map
    const shift = ['vMapUv', 'vNormalMapUv', 'vRoughnessMapUv', 'vMetalnessMapUv', 'vAoMapUv', 'vEmissiveMapUv', 'vAlphaMapUv'];
    const defs = ['USE_MAP', 'USE_NORMALMAP', 'USE_ROUGHNESSMAP', 'USE_METALNESSMAP', 'USE_AOMAP', 'USE_EMISSIVEMAP', 'USE_ALPHAMAP'];
    fMap = `
      vec2 sOff = vec2(0.);
      {
        vec3 toP = vW - cameraPosition; float dist = length(toP); vec3 rd = toP / dist;
        vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 d1 = dFdx(vNormalMapUv), d2 = dFdy(vNormalMapUv);
        sGx = d1; sGy = d2;
        vec3 gn = normalize(cross(dp1, dp2)); vec3 c1 = cross(dp2, gn), c2 = cross(gn, dp1); float inv = 1. / max(dot(dp1, c1), 1e-14);
        vec3 gU = (c1 * d1.x + c2 * d2.x) * inv, gV = (c1 * d1.y + c2 * d2.y) * inv;
        float foot = max(length(dp1), length(dp2)), footMin = max(min(length(dp1), length(dp2)), 1e-5);
        sLod = max(0., log2(mix(length(d1), length(d2), .5) * float(textureSize(normalMap, 0).x) + 1e-6));
        #if POM_MAX > 1
        float D = uSh3.x; float pK = (1. - smoothstep(uPom.y * .6, uPom.y, dist)) * smoothstep(.7, 2.5, D / footMin);
        vec3 dn1 = dFdx(gWN); float curv = uSh3.y > .5 ? clamp(dot(dn1, dp1) / max(dot(dp1, dp1), 1e-10), 0., 20.) : 0.;
        if (pK > .01) {
          if (curv > .05) D = min(D, .14 / curv);
          float Dm = D * pK, c = -dot(rd, gWN); vec3 rt = rd + gWN * c; bool open = false;
          float bend = curv > .05 ? .5 * curv * dot(rt, rt) : 0.; float cc = bend > 1e-3 ? max(c, .03) : max(c, .15);
          float tEnd = pomSpan(cc, bend, Dm, open), hit; vec2 duv = vec2(dot(gU, rt), dot(gV, rt));
          float t = pomMarch(vNormalMapUv, duv, cc, bend, Dm, tEnd, open, pomSteps(cc, tEnd / foot), hit);
          if (t < 0.) { if (pK > .5) discard; t = tEnd; }
          sOff = duv * t;
          float lc = dot(uSunD, gWN);
          if (lc > 0.) { vec3 lt = uSunD - gWN * lc; gSun = mix(1., pomShadow(vNormalMapUv + sOff, vec2(dot(gU, lt), dot(gV, lt)), lc, Dm, hit), pK); }
          gAO *= 1. - hit * hit * .3 * pK;
        }
        #endif
      }
      ${shift.map((v, i) => `#ifdef ${defs[i]}\nvec2 ${v}_ = ${v} + sOff;\n#define ${v} ${v}_\n#endif`).join('\n')}
      #include <map_fragment>`;
    fNormal = `#ifdef USE_NORMALMAP_TANGENTSPACE
      vec3 sN = textureGrad(normalMap, vNormalMapUv, sGx, sGy).xyz; vec2 sxy = (sN.xy * 2. - 1.) * normalScale;
      normal = normalize(tbn * vec3(sxy, sqrt(max(1. - dot(sxy, sxy), .05))));
      #endif`;
  }
  const surf = `
    gRim = uSh.x; gSss = uSh.y; gSheen = uSh.z; gFill = uSh.w; gSssC = uSssC; gSkin = uSh2.w; gThin = uSh3.z; gCoat = uSh3.w;
    float sRgh = 0., sWet = uSh2.z;
    ${leaf ? 'diffuseColor.rgb *= uLeaf;' : ''}
    ${aged ? `#if S3Q > 0
    { vec2 q = vSP;
      vec3 n1 = texture2D(tNoise, q * .7).rgb, wr = texture2D(tWear, q * 1.3).rgb;
      sRgh = (wr.r - .5) * .18 + wr.g * .12;
      float grime = sat(uSh2.y * smoothstep(.35, .8, n1.r * .7 + n1.g * .5));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.6, .55, .48), grime * .7); sRgh += grime * .15;
      // wear gathers where the surface bends tightly
      float bendK = sat(length(fwidth(gWN)) / max(length(fwidth(vW)), 1e-5) * .03 - .3);
      float e = sat(uSh2.x * bendK * smoothstep(.3, .6, wr.b + n1.g * .4) * 1.5);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + .05, e * .7); sRgh -= e * .12;
      float moss = sat(uSh3.y * 2.) * smoothstep(.6 - uSh3.y * .3, .8 - uSh3.y * .3, n1.r * .7 + max(gWN.y, 0.) * .3);
      ${hasPom ? '' : 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.08, .13, .02) * (.6 + wr.b), moss * .85);'}
    }
    #endif` : ''}
    diffuseColor.rgb *= 1. - sWet * .35;`;
  const spec = {
    chain: true, key: 'sh' + (hasPom ? 'p' : '') + (wind ? 'w' : '') + (aged ? 'a' : '') + (leaf ? 'l' : '') + (flipN ? 'f' : '') + (p.hair || d.hair ? 'h' : ''), uniforms: uni,
    vHead: 'uniform vec4 uShW;' + (aged ? 'varying vec2 vSP;' : ''),
    vWorld: (aged ? '{ vec3 an = abs(normal); vSP = an.y > max(an.x, an.z) ? position.xz : an.x > an.z ? position.zy : position.xy; }' : '') + (wind ? 's3w.xyz += windAt(s3w.xyz, uShW.x * (uShW.y > 0. ? clamp(position.y / uShW.y, 0., 1.5) : 1.));' : ''),
    fHead: SHADE_F + (aged ? 'varying vec2 vSP;' : '') + (hasPom ? 'vec2 sGx, sGy; float sLod;' : ''),
    fMap, fSurf: surf,
    fRough: '#include <roughnessmap_fragment>\nroughnessFactor = clamp(mix(roughnessFactor + sRgh, .15, sWet * .8), .04, 1.);',
    fNormal,
    fNormalPost: flipN ? '#ifndef FLAT_SHADED\n#ifdef DOUBLE_SIDED\nif (!gl_FrontFacing) normal = -normal;\n#endif\n#endif' : '',
    fLight: (d.hair ? `{ // soft anisotropic band along the strands
      vec3 L = (viewMatrix * vec4(uSunD, 0.)).xyz; vec3 T = normalize(cross(normal, vec3(1., 0., .2)) + 1e-4); vec3 H = normalize(L + geometryViewDir);
      float th = dot(T, H); reflectedLight.directSpecular += uSunC * (material.diffuseColor + .08) * pow(sqrt(max(1. - th * th, 0.)), 60.) * .25 * gShadow * sat(dot(normal, L) + .3); }` : '') +
      `if (uHit.a > 0.) totalEmissiveRadiance += uHit.rgb * uHit.a * (.3 + 1.2 * pow(1. - sat(dot(normal, geometryViewDir)), 2.));
       else if (uHit.a < 0.) totalEmissiveRadiance += uHit.rgb * -uHit.a * (.04 + 2. * pow(1. - sat(dot(normal, geometryViewDir)), 2.5));`,
  };
  if (hasPom) spec.fPomHead = `float pomH(vec2 p){ return textureLod(normalMap, p, sLod).b; }\n${POM}`;
  return patch(mat, spec);
}

// Character fill and the stronger rim apply once a material is seen on a figure, so set dressing stays calm.
export function asCharacter(mat) { const s = mat.userData.s3shade; if (s && !s.fig) { s.fig = true; setShade(mat, s.p); } }

function setShade(mat, p) {
  const st = (mat.userData.s3shade ||= { fig: false }); st.p = p;
  const fig = p.character ?? (st.fig || p.kind === 'character' || p.kind === 'fur' || p.kind === 'hair' || p.kind === 'eye');
  const d = SHADE[p.kind] || SHADE.default, u = mat.u;
  const pom = num(p.pom, 0);
  u.uSh.value.set(num(p.rim, fig ? Math.max(d.rim, 0.6) : Math.min(d.rim, 0.3)), num(p.sss, d.sss), num(p.sheen, d.sheen), num(p.fill, fig ? Math.max(d.fill, d.k === 1 ? 0.3 : 0.8) : 0));
  const wear = num(p.wear, d.wear || 0), grime = num(p.grime, d.grime || 0), moss = num(p.moss, 0);
  u.uSh2.value.set(wear, grime, num(p.wet, 0), d.skin || 0);
  const thin = p.kind === 'foliage' ? 0.8 : p.kind === 'cloth' ? (fig ? 0.3 : 0.1) : d.skin ? 0.25 : 0.2;
  u.uSh3.value.set(pom, pom > 0 ? (p.carve === false ? 0 : 1) : moss, num(p.thin, thin), num(p.coat, 0));
  if (p.sssColor !== undefined) u.uSssC.value.copy(col(p.sssColor)); else u.uSssC.value.setRGB(...(d.sssC || [1, 0.7, 0.5]));
  const w = p.wind === undefined ? 0 : num(p.wind, 1);
  u.uShW.value.set(w, num(p.windHeight, 0), 0, 0);
  return { ...d, aged: wear > 0 || grime > 0 || (moss > 0 && !pom) };
}
