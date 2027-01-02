// Draws the mountain in section: layered rock carved by the workings, lamplight inside
// them, water and molten gold in the hollows, and the country behind.
import * as THREE from '../three.js';
import { U, quality, track, patch, terrainMat, plain } from '../materials.js';
import { loadImage, pixels } from '../assets.js';
import { light, glf } from '../lighting.js';
import { Batch, dispose } from '../build.js';
import { grove, water, density } from '../nature.js';
import { CELL } from '../../../core/games/tunnel.js';
import { T, FEEL } from '../../../core/tuning.js';
import { rng, clamp, smooth, lerp } from '../../../core/util.js';
import { Section, K, FRONT, DEEP, HALF, wet, worked, faceGrid, carve } from './section.js';

// ---------------------------------------------------------------- scanned strata
let strata = null, strataKey = 0;
function array(data, n, depth, srgb) {
  const t = new THREE.DataArrayTexture(data, n, n, depth);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = data.length > 64 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = data.length > 64;
  t.anisotropy = quality().aniso || 1; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
const SU = {
  tStrata: { value: array(new Uint8Array([150, 112, 82, 255, 137, 133, 126, 255, 60, 63, 72, 255, 134, 123, 111, 255]), 1, 4, true) },
  tStrataN: { value: array(new Uint8Array([128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255]), 1, 4, false) },
};
export function loadStrata() {
  const q = quality(), px = q.lite ? 640 : q.tex <= 256 ? 1280 : 0;
  if (strata && strataKey === px) return strata;
  strataKey = px;
  return strata = track(Promise.all([loadImage('ext/light/strata.webp', px), loadImage('ext/light/strata_n.webp', px)]).then(([a, b]) => {
    const A = pixels(a), B = pixels(b);
    SU.tStrata.value = array(new Uint8Array(A.data.buffer), A.width, 4, true); SU.tStrataN.value = array(new Uint8Array(B.data.buffer), B.width, 4, false);
  }));
}

const dataTex = (w, h, d = new Uint8Array(w * h * 4)) => { const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

const CAUSTIC = `float caustic(vec2 p, float t) {
  vec2 a = p * 0.45 + vec2(t * 0.03, t * 0.02), b = p * 0.6 - vec2(t * 0.025, -t * 0.035);
  float n1 = texture2D(uNoise, a).g, n2 = texture2D(uNoise, b + n1 * 0.15).g;
  float c = 1.0 - abs(n1 - n2) * 5.0; c = clamp(c, 0.0, 1.0); return c * c * c;
}
`;

// ---------------------------------------------------------------- the cut face
function faceMat(uni) {
  const q = quality(), lite = !!q.lite, steps = lite || !FEEL.relief ? 0 : q.detail > 1 ? 10 : 5;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  return patch(m, `cutaway${steps}${lite}`, sh => {
    Object.assign(sh.uniforms, SU, uni);
    sh.vertexShader = 'attribute vec4 sec; varying vec4 vSec; varying vec3 vSP; varying vec3 vSN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSec = sec; vSP = position; vSN = normal;');
    sh.fragmentShader = `precision highp sampler2DArray;
uniform sampler2DArray tStrata, tStrataN; uniform sampler2D tCells, tGlow, tMask, uNoise; uniform float uTime; uniform vec4 uBox, uMBox; uniform vec4 uSoil;
varying vec4 vSec; varying vec3 vSP; varying vec3 vSN;
${CAUSTIC}
vec3 sW; vec2 sGx, sGy;
#define SC0 0.42
#define SC1 0.24
#define SC2 0.36
#define SC3 0.55
float sH(vec2 uv, float mip) { return sW.x > 0.5 ? textureLod(tStrataN, vec3(uv * SC0, 0.0), mip).b : sW.z > 0.5 ? textureLod(tStrataN, vec3(uv * SC2, 2.0), mip).b : textureLod(tStrataN, vec3(uv * SC1, 1.0), mip).b; }
` + sh.fragmentShader
      .replace('#include <map_fragment>', `
      vec3 N = normalize(vSN); vec2 p = vSP.xy; float under = vSec.x, cav = clamp(vSec.y, 0.0, 1.0), outd = vSec.z;
      vec3 nz = texture2D(uNoise, p * 0.11).rgb, nf = texture2D(uNoise, p * 0.53 + 0.3).rgb;
      vec2 warp = (nf.rg - 0.5) * 0.16;
      vec2 cuv = (p + warp - uBox.xy) * uBox.zw;
      vec4 C = texture2D(tCells, cuv);
      // beyond the surveyed ground the beds carry on
      float bed = p.y + p.x * 0.12 + (texture2D(uNoise, p * vec2(0.02, 0.05)).r - 0.5) * 6.0;
      float oSoil = 1.0 - smoothstep(uSoil.x - 0.4, uSoil.x + 0.4, under + (nz.r - 0.5) * 1.2);
      float oHard = smoothstep(0.6, 0.75, texture2D(uNoise, vec2(p.x * 0.015, bed * 0.12)).r * 0.8 + smoothstep(3.0, 16.0, under) * 0.3);
      float ok = smoothstep(0.0, 1.5, outd + (nz.g - 0.5));
      float wS = mix(C.r, oSoil, ok), wH = mix(C.g, oHard * (1.0 - oSoil), ok), hid = mix(C.b, uSoil.z, ok);
      vec2 uv = vec2(p.x, p.y) + vec2(vSP.z * 0.8, vSP.z * 0.3) * cav;
      // two readings of the limestone, traded off in patches, hide its repeat
      vec2 uvB = vec2(-uv.x, uv.y) * 0.83 + 0.37; float mixB = smoothstep(0.42, 0.58, texture2D(uNoise, p * 0.045 + 0.2).g);
      sGx = dFdx(uv); sGy = dFdy(uv);
      float h0 = textureGrad(tStrataN, vec3(uv * SC0, 0.0), sGx * SC0, sGy * SC0).b, h1 = textureGrad(tStrataN, vec3(uv * SC1, 1.0), sGx * SC1, sGy * SC1).b, h2 = textureGrad(tStrataN, vec3(uv * SC2, 2.0), sGx * SC2, sGy * SC2).b;
      wS = clamp((wS - 0.5) * 3.0 + 0.5 + (h0 - h1) * 0.8 * (1.0 - abs(wS * 2.0 - 1.0)), 0.0, 1.0);
      wH = clamp((wH - 0.5) * mix(3.0, 1.5, ok) + 0.5 + (h2 - h1) * 0.6 * (1.0 - abs(wH * 2.0 - 1.0)), 0.0, 1.0) * (1.0 - wS);
      sW = vec3(wS, (1.0 - wS) * (1.0 - wH), wH);
      float lit = 1.0;
      ${steps ? `if (cav < 0.3) {
        vec3 V = normalize(cameraPosition - vSP); float D = 0.07; vec2 st = -V.xy / max(V.z, 0.35) * D / ${glf(steps)};
        float mip = max(0.0, log2(max(length(sGx), length(sGy)) * 200.0)), z = 0.0;
        for (int i = 0; i < ${steps}; i++) { if (1.0 - sH(uv, mip) <= z) break; uv += st; z += ${glf(1 / steps)}; }
        #ifdef USE_FOG
        vec2 ls = uSunDir.xy / max(uSunDir.z, 0.3) * D / 4.0; float sh = 0.0;
        for (int i = 1; i < 5; i++) sh = max(sh, (z - float(i) * 0.2) - (1.0 - sH(uv + ls * float(i), mip)));
        lit = 1.0 - clamp(sh * 2.5, 0.0, 0.6);
        #endif
      }` : ''}
      vec3 c0 = textureGrad(tStrata, vec3(uv * SC0, 0.0), sGx * SC0, sGy * SC0).rgb, c1 = mix(textureGrad(tStrata, vec3(uv * SC1, 1.0), sGx * SC1, sGy * SC1).rgb, textureGrad(tStrata, vec3(uvB * SC1, 1.0), sGx * SC1, sGy * SC1).rgb, mixB), c2 = textureGrad(tStrata, vec3(uv * SC2, 2.0), sGx * SC2, sGy * SC2).rgb * (1.0 + ok * 1.2);
      vec3 n0 = textureGrad(tStrataN, vec3(uv * SC0, 0.0), sGx * SC0, sGy * SC0).rgb, n1 = mix(textureGrad(tStrataN, vec3(uv * SC1, 1.0), sGx * SC1, sGy * SC1).rgb, textureGrad(tStrataN, vec3(uvB * SC1, 1.0), sGx * SC1, sGy * SC1).rgb * vec3(-1.0, 1.0, 1.0) + vec3(1.0, 0.0, 0.0), mixB), n2 = textureGrad(tStrataN, vec3(uv * SC2, 2.0), sGx * SC2, sGy * SC2).rgb;
      // bedding in the limestone
      float band = texture2D(uNoise, vec2(p.x * 0.04, bed * 0.35)).r, band2 = texture2D(uNoise, vec2(p.x * 0.1 + 0.4, bed * 1.3)).g;
      c1 *= mix(vec3(0.72, 0.75, 0.8), vec3(1.2, 1.1, 0.95), band) * (0.8 + 0.4 * band2);
      c0 *= mix(vec3(0.95, 1.0, 1.1), vec3(0.5, 0.5, 0.55), 1.0 - smoothstep(0.2, 1.1, under + (nf.g - 0.5) * 0.5)) * (0.75 + 0.45 * band);
      vec3 col = c0 * sW.x + c1 * sW.y + c2 * sW.z; vec3 nd = n0 * sW.x + n1 * sW.y + n2 * sW.z;
      col *= (0.85 + 0.3 * nz.r) * (0.8 + 0.4 * texture2D(uNoise, p * vec2(0.025, 0.06) + 0.5).r);
      // turf and roots along the skyline
      float dryL = smoothstep(uSoil.w, uSoil.w + 0.5, p.y + under); float turf = (1.0 - smoothstep(0.08, 0.3, under + (nf.b - 0.5) * 0.35 + (nz.g - 0.5) * 0.2)) * uSoil.y * dryL;
      float root = (1.0 - smoothstep(0.0, 0.025, abs(texture2D(uNoise, vec2(p.x * 0.9, p.y * 0.25)).g - 0.5))) * (1.0 - smoothstep(0.3, 1.6, under)) * uSoil.y * dryL;
      col = mix(col, col * vec3(0.55, 0.45, 0.38), root * 0.7);
      col = mix(col, vec3(0.07, 0.1, 0.03) * (0.5 + nf.b + n0.b * 0.6), turf);
      // ground nobody has probed
      float hk = smoothstep(0.35, 0.65, hid + (nf.g - 0.5) * 0.3);
      col = mix(col, vec3(0.075, 0.066, 0.058) * (0.5 + 1.0 * n1.b) * (0.7 + 0.6 * band), hk * (1.0 - turf));
      // damp around water
      float damp = smoothstep(0.05, 0.6, C.a + (nf.g - 0.5) * 0.2) * (1.0 - ok);
      col *= 1.0 - 0.45 * damp;
      float rgh = mix(mix(0.85, 0.95, sW.x), 0.5, sW.z); rgh = mix(rgh, 0.35, damp);
      // inside the workings
      vec4 G = texture2D(tGlow, (p - uBox.xy) * uBox.zw) * (1.0 - smoothstep(0.0, 3.0, outd));
      float inside = smoothstep(0.15, 0.6, cav);
      vec2 iuv = vec2(p.x + vSP.z * 0.9, p.y + vSP.z * 0.5) * SC3;
      vec3 c3 = textureGrad(tStrata, vec3(iuv, 3.0), sGx * SC3, sGy * SC3).rgb, n3 = textureGrad(tStrataN, vec3(iuv, 3.0), sGx * SC3, sGy * SC3).rgb;
      c3 = mix(vec3(dot(c3, vec3(0.33))) * 1.1, c3, 0.5); c3 = mix(c3, c0 * 0.8, sW.x * 0.7);
      col = mix(col, c3 * 1.3, inside); nd = mix(nd, n3, inside);
      // the lip of each hollow is chipped pale
      float lip = smoothstep(0.0, 0.08, cav) * (1.0 - smoothstep(0.1, 0.3, cav));
      col *= 1.0 + lip * 0.35;
      // ground outside the survey falls into shade
      float shade = 1.0 - 0.75 * smoothstep(0.0, 9.0, outd + (nz.r - 0.3) * 3.0 * smoothstep(0.0, 2.0, outd));
      diffuseColor.rgb = col * shade;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rgh + (nd.b - 0.5) * 0.2, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', `{ vec2 t = (nd.rg * 2.0 - 1.0) * (1.2 - hk * 0.6);
        vec3 wn = normalize(N + vec3(t.x, t.y, 0.0) * (0.4 + 0.6 * abs(N.z))); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 g = G.rgb * 4.0; float flick = 0.94 + 0.06 * sin(uTime * 7.0 + p.x * 1.3) * sin(uTime * 3.1 + p.y);
        float form = (0.45 + 0.9 * nd.b + 0.6 * (nd.g - 0.5)) * (0.75 + 0.45 * N.y) * mix(0.55, 1.0, smoothstep(0.3, 0.95, cav));
        vec3 e = c3 * 1.3 * min(g, vec3(2.0)) * form * flick * ${glf(T.cutGlowK)};
        e += g * caustic(p, uTime) * G.a * 0.2;
        totalEmissiveRadiance += e * inside;
        // heat from molten gold soaks into the rock around it
        float hot = smoothstep(0.7, 0.0, (texture2D(tMask, (p - uMBox.xy) * uMBox.zw).g - 0.5) * 1.6); totalEmissiveRadiance += vec3(1.0, 0.3, 0.05) * hot * hot * (1.0 - inside) * 0.5 * (1.3 - nd.b); }`);
    light(sh, { lean: lite, noField: true, matte: '0.6', pre: `lxSun = lit * (1.0 - 0.9 * inside) * mix(1.0, shade, 0.7); lxAO = (1.0 - 0.85 * inside) * (0.6 + 0.4 * nd.b);` });
  });
}

// ---------------------------------------------------------------- water and molten gold in the hollows
const FVS = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
function fluidMat(uni) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uni, uNoise: U.uNoise, uTime: U.uTime }, vertexShader: FVS, transparent: true, depthWrite: false, premultipliedAlpha: true,
    fragmentShader: `uniform sampler2D tMask, tGlow, uNoise; uniform float uTime; uniform vec4 uBox, uMBox; uniform vec3 uAmb; uniform float uClear; varying vec3 vP;
${CAUSTIC}
void main(){
  vec2 p = vP.xy; vec4 M = texture2D(tMask, (p - uMBox.xy) * uMBox.zw);
  float w = (M.r - 0.5) * 1.6, g = (M.g - 0.5) * 1.6;
  if (w > 0.05 && g > 0.05) discard;
  vec3 G = texture2D(tGlow, (p - uBox.xy) * uBox.zw).rgb * 4.0;
  if (g < w) {
    vec2 q = p * vec2(0.3, 0.22); float a = texture2D(uNoise, q + vec2(0.0, uTime * 0.12)).r, b = texture2D(uNoise, q * 2.1 + a * 0.5 + vec2(uTime * 0.05, uTime * 0.2)).g;
    float core = smoothstep(0.0, -0.35, g), vein = 1.0 - abs(b * 2.0 - 1.0), heat = clamp(core * 0.55 + (vein - 0.6) * 0.9 + (a - 0.5) * 0.7, 0.0, 1.0);
    vec3 c = mix(vec3(0.5, 0.06, 0.01), vec3(2.0, 0.6, 0.06), smoothstep(0.1, 0.55, heat)); c = mix(c, vec3(3.6, 1.9, 0.45), smoothstep(0.55, 1.0, heat));
    float al = smoothstep(0.04, -0.04, g);
    gl_FragColor = vec4(c * al, al);
  } else {
    float al = smoothstep(0.03, -0.06, w), deep = smoothstep(0.0, -0.4, w), surf = M.a;
    float c = caustic(p, uTime), c2 = caustic(p * 1.7 + 3.0, uTime * 1.3);
    vec3 body = mix(vec3(0.04, 0.26, 0.7), vec3(0.015, 0.1, 0.36), deep);
    vec3 L = uAmb + G * 0.6;
    vec3 col = body * L * (0.8 + 0.6 * c + 0.3 * c2) + vec3(0.3, 0.6, 0.9) * c * 0.06 * L;
    // a bright skin where water meets air
    float skin = smoothstep(0.12, 0.0, surf * 2.0 + (texture2D(uNoise, vec2(p.x * 0.8 + uTime * 0.1, 0.3)).g - 0.5) * 0.06);
    col += vec3(0.5, 0.75, 1.0) * skin * L * 0.5;
    // bubbles
    vec2 bq = p * 7.0 + vec2(sin(p.y * 3.0 + uTime) * 0.3, -uTime * 2.0); vec2 id = floor(bq); float hsh = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
    float bub = hsh > 0.93 ? smoothstep(0.08, 0.0, abs(length(fract(bq) - 0.5) - 0.16)) : 0.0;
    col += vec3(0.6, 0.8, 1.0) * bub * 0.25 * L * deep;
    float a = al * mix(0.6, 0.8, deep) * uClear;
    gl_FragColor = vec4(col * a, a);
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
}

// the lake seen end on
function lakeMat(uni) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uni, uNoise: U.uNoise, uTime: U.uTime }, vertexShader: 'attribute float dep; varying vec3 vP; varying float vD; void main(){ vP = position; vD = dep; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; uniform vec3 uAmb; uniform vec3 uLake; uniform float uLevel; varying vec3 vP; varying float vD;
${CAUSTIC}
void main(){
  vec2 p = vP.xy; float d = max(uLevel - p.y, 0.0);
  float shaft = texture2D(uNoise, vec2(p.x * 0.12 + d * 0.05 + uTime * 0.01, 0.2 + uTime * 0.01)).r; shaft = smoothstep(0.5, 0.85, shaft) * exp(-d * 0.7);
  float c = caustic(p * 0.8, uTime) * exp(-d * 0.6);
  vec3 col = mix(uLake * 1.2, uLake * 0.25, smoothstep(0.0, 3.5, d)) * uAmb;
  col += uLake * uAmb * (shaft * 0.5 + c * 0.4);
  col += uAmb * vec3(0.7, 0.9, 1.0) * smoothstep(0.06, 0.0, d) * 0.35;
  col *= 1.0 - 0.7 * smoothstep(8.0, 16.0, abs(p.x));
  float a = mix(0.72, 0.95, smoothstep(0.0, 3.0, d)) * smoothstep(-0.3, 0.05, vD);
  gl_FragColor = vec4(col * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
}

// ---------------------------------------------------------------- marks laid over the cut
// kind 0: corner brackets on ground that can be dug. 1: a target. 2: a ring. 3: the cursor. 4: a soft glow.
function markMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uK: { value: quality().lite ? 0.6 : 1 } }, transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true,
    vertexShader: `attribute vec4 mk; varying vec2 vQ; varying vec4 vM; varying float vS;
void main(){ vQ = position.xy; vM = mk; vS = instanceMatrix[3].x * 1.7 + instanceMatrix[3].y; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uK; varying vec2 vQ; varying vec4 vM; varying float vS;
float seg(float d, float w){ return 1.0 - smoothstep(w, w + 0.025, abs(d)); }
void main(){
  vec2 p = vQ * 2.0, q = abs(p); float k = vM.w, a = 0.0, halo = 0.0, pulse = 0.5 + 0.5 * sin(uTime * 3.0 + vS);
  if (k < 0.5) { float e = max(q.x, q.y), l = min(q.x, q.y); float on = smoothstep(0.42, 0.46, l) * step(e, 0.97);
    a = seg(e - 0.84, 0.045) * on; halo = (1.0 - smoothstep(0.03, 0.16, abs(e - 0.84))) * on; }
  else if (k < 1.5) { float d = q.x + q.y, s = 0.5 + 0.04 * pulse;
    a = seg(d - s, 0.05) + (1.0 - smoothstep(0.2, 0.24, d)); halo = exp(-abs(d - s) * 7.0) * 0.8 + (1.0 - smoothstep(0.2, 0.4, d)) * 0.5;
    float r = fract(uTime * 0.6 + vS); a += seg(d - (s + r * 0.45), 0.02) * (1.0 - r) * 0.7; }
  else if (k < 2.5) { float r = length(p), an = atan(p.y, p.x); float dash = step(0.35, fract(an / 6.2832 * 8.0 + uTime * 0.1));
    a = seg(r - 0.7, 0.04) * dash + seg(r - 0.3, 0.04) + (1.0 - smoothstep(0.1, 0.13, r)); halo = exp(-abs(r - 0.7) * 8.0) * 0.6; }
  else if (k < 3.5) { float e = max(q.x, q.y); a = seg(e - 0.9, 0.04); halo = exp(-abs(e - 0.9) * 10.0) * 0.7; }
  else { float r = length(p); gl_FragColor = vec4(vM.rgb * pow(max(1.0 - r, 0.0), 2.0) * uK, 0.0); return; }
  a = clamp(a, 0.0, 1.0) * step(max(q.x, q.y), 0.999);
  float sh = clamp(halo, 0.0, 1.0) * 0.55 * (1.0 - smoothstep(0.9, 1.0, max(q.x, q.y)) * step(0.5, k));
  gl_FragColor = vec4(vM.rgb * a * uK, max(a, sh));
  #include <colorspace_fragment>
}` });
}

// ---------------------------------------------------------------- boulders
function boulder(seed, seg = 3) {
  const g = new THREE.IcosahedronGeometry(1, seg), P = g.attributes.position, r = rng(seed), v = new THREE.Vector3();
  const cuts = Array.from({ length: 9 }, () => [new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), r.range(0.7, 1.0)]);
  const ph = r() * 10;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    // squarish, so that a stack fills its column
    const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)); v.multiplyScalar(lerp(1, 1 / m, 0.45));
    for (const [n, d] of cuts) { const o = v.dot(n) - d; if (o > 0) v.addScaledVector(n, -o * 0.95); }
    v.multiplyScalar(1 + 0.08 * Math.sin(v.x * 5 + ph) * Math.sin(v.y * 4 + ph * 2) * Math.sin(v.z * 6) + 0.03 * Math.sin(v.x * 13 + v.y * 11 + ph));
    P.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  // weld for smooth normals with creases kept by the cuts
  const key = i => `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`, map = new Map(), pos = [], idx = [];
  for (let i = 0; i < P.count; i++) { const k = key(i); if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(P.getX(i), P.getY(i), P.getZ(i)); } idx.push(map.get(k)); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals();
  return o;
}

const isGold = k => k === K.GOLD;

export class Cutaway {
  constructor(m) {
    this.m = m; const S = this.S = new Section(m), q = quality(), W = m.W, H = m.H;
    this.root = new THREE.Group(); this.falls = [];
    loadStrata();
    const per = this.per = q.lite ? 4 : q.detail > 1 ? 10 : 6;
    this.cp = q.lite ? 3 : 6; this.cells = dataTex(W * this.cp, H * this.cp); this.glowT = dataTex(W, H);
    const mp = this.mp = q.lite ? 4 : 8; this.mask = dataTex((W + 2) * mp, (H + 2) * mp); this.mask.image.data.fill(255);
    const box = new THREE.Vector4(-W / 2, -H / 2, 1 / W, 1 / H);
    this.uni = { tCells: { value: this.cells }, tGlow: { value: this.glowT }, tMask: { value: this.mask }, uBox: { value: box }, uMBox: { value: new THREE.Vector4(-W / 2 - 1, -H / 2 - 1, 1 / (W + 2), 1 / (H + 2)) },
      uSoil: { value: new THREE.Vector4(m.mode === 'dam' || m.mode === 'escape' ? 0.4 : 2, 1, m.mode === 'survey' ? 1 : 0, S.lake ?? (m.mode === 'dam' ? S.top[7] + 1.5 : -999)) }, uAmb: { value: new THREE.Color(1, 1, 1) }, uLake: { value: new THREE.Color(0.03, 0.17, 0.22) }, uLevel: { value: S.lake ?? 0 }, uClear: { value: m.mode === 'escape' ? 0.5 : 1 } };
    // face
    const G = this.G = carve(S, faceGrid(S, per)), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(G.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(G.N, 3)); g.setAttribute('sec', new THREE.BufferAttribute(G.A, 4)); g.setIndex(G.I);
    this.face = new THREE.Mesh(g, faceMat(this.uni)); this.face.receiveShadow = true; this.face.castShadow = !q.lite; this.face.frustumCulled = false; this.add(this.face);
    this.buildLand();
    // fluids
    const fg = new THREE.PlaneGeometry(W + 2, H + 2).translate(0, 0, FRONT - 0.12);
    this.fluid = new THREE.Mesh(fg, fluidMat(this.uni)); this.fluid.renderOrder = 3; this.add(this.fluid);
    if (S.lake !== null) this.buildLake();
    if (m.mode === 'dam') this.buildDam();
    // marks
    const mg = new THREE.PlaneGeometry(1, 1); this.mk = new THREE.InstancedBufferAttribute(new Float32Array(W * H * 4), 4); mg.setAttribute('mk', this.mk);
    this.marks = new THREE.InstancedMesh(mg, markMat(), W * H); this.marks.count = 0; this.marks.frustumCulled = false; this.marks.renderOrder = 20; this.add(this.marks);
    this.dress(); this.paint();
  }
  add(o) { o.userData.own = true; this.root.add(o); return o; }

  buildLand() {
    const S = this.S, G = this.G, q = quality(), m = this.m;
    // share the skyline's samples near the middle, thin them further out
    const xs = G.X.a.filter((x, i) => i % (q.lite ? 4 : 2) === 0 || Math.abs(x) > S.W / 2); xs.unshift(-400); xs.push(400);
    const zs = [FRONT]; let s = q.lite ? 0.8 : 0.35; while (zs[zs.length - 1] > -420) { zs.push(zs[zs.length - 1] - s); s *= q.lite ? 1.3 : 1.16; }
    const nx = xs.length, nz = zs.length, P = new Float32Array(nx * nz * 3), Sp = new Float32Array(nx * nz * 2), C = new Float32Array(nx * nz * 3), I = [];
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const z = zs[j], x = j ? xs[i] * (1 + Math.max(0, -z) / 80) : xs[i], o = j * nx + i;
      const h = j ? S.land(x, z) : S.ground(x);
      P.set([x, h, j ? z : S.face(x, h) - 0.02], o * 3);
      const slope = Math.abs(S.land(x + 1, z) - S.land(x - 1, z)) * 0.5 + Math.abs(S.land(x, z + 1) - S.land(x, z - 1)) * 0.5;
      const under = S.lake !== null ? 1 - smooth((h - S.lake) / 0.8) : m.mode === 'dam' ? 1 - smooth((Math.abs(x) - 3) / 3) : 0;
      Sp.set([smooth((S.n(x * 0.2, z * 0.2) - 0.45) * 3) * 0.8 + under, Math.max(smooth((slope - 0.7) / 0.6), m.mode === 'dam' ? 0.7 * (1 - smooth((Math.abs(x) - 6) / 6)) : 0)], o * 2);
      const k = 0.75 + 0.35 * S.n(x * 0.05 + 9, z * 0.05); C.set([k, k, k], o * 3);
      if (i < nx - 1 && j < nz - 1) I.push(o, o + 1, o + nx, o + 1, o + nx + 1, o + nx);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('splat', new THREE.BufferAttribute(Sp, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    const land = new THREE.Mesh(g, terrainMat('grass', 'forest', 'mossrock', 0.3, [1, 1, 1], { grass: [0.07, 0.1, 0.035], forest: [0.07, 0.065, 0.04] })); land.receiveShadow = true; this.add(land);
    // jungle
    const r = rng(5), L = { grass: [], fern: [], bush: [], under: [], jungle: [], palm: [], banana: [], far: [] };
    const dry = (x, z, h) => (S.lake === null || h > S.lake + 0.3) && !(m.mode === 'dam' && (Math.abs(x) < 4.5 || h < S.top[7] + 5) && z > -150);
    const clear = x => (m.rigs || []).some(i => Math.abs(S.cx(i) - x) < 1.3);
    const put = (k, x, z, s) => { const h = S.land(x, z); if (dry(x, z, h)) L[k].push({ x, y: h - 0.05 * s * 2, z, s, ry: r() * 6.28 }); };
    for (let i = 0; i < density(260); i++) put('grass', r.range(-30, 30), r.range(-8, 0.6), r.range(0.7, 1.3));
    for (let i = 0; i < density(70); i++) { const x = r.range(-28, 28); if (!clear(x)) put('fern', x, r.range(-10, 0.3), r.range(0.5, 0.9)); }
    for (let i = 0; i < density(60); i++) { const x = r.range(-34, 34), z = r.range(-22, -1.5); if (!clear(x)) put(r() < 0.25 ? 'banana' : 'bush', x, z, r.range(0.35, 0.7)); }
    for (let i = 0; i < density(50); i++) { const x = r.range(-45, 45), z = r.range(-45, -6); if (!clear(x) || z < -4) put(r() < 0.3 ? 'palm' : 'under', x, z, r.range(0.3, 0.5)); }
    for (let i = 0; i < density(40); i++) { const x = r.range(-70, 70), z = r.range(-80, -14); put('jungle', x, z, r.range(0.3, 0.55) * (1 + -z / 80)); }
    for (let i = 0; i < density(260); i++) { const z = r.range(-300, -50), x = r.range(-1, 1) * (60 - z * 1.1); put('far', x, z, r.range(0.5, 0.9) * (1 + -z / 200)); }
    for (const k in L) this.root.add(grove(k, L[k], { shadow: k !== 'far' && k !== 'grass' && !q.lite, variants: 2, near: (x, z) => Math.max(0, -z - 10) }));
  }

  buildLake() {
    const S = this.S, lv = S.lake - 0.08; this.uni.uLevel.value = lv;
    const P = [], D = [], I = []; let n = 0, x0 = 1e9, x1 = -1e9;
    for (let x = -60; x <= 60; x += 0.25) {
      const g = S.ground(x); if (g > lv + 0.4) { n = -1; continue; }
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      const o = P.length / 3; P.push(x, lv, FRONT + 0.02, x, Math.min(g, lv) - 0.5, FRONT + 0.02); D.push(lv - g, -0.5);
      if (n >= 0 && o > 0) I.push(o - 2, o - 1, o, o, o - 1, o + 1); n = o;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('dep', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I);
    const f = new THREE.Mesh(g, lakeMat(this.uni)); f.renderOrder = 3; this.add(f);
    const cx = (x0 + x1) / 2, w = x1 - x0;
    this.root.add(water({ w, d: 90, x: cx, z: FRONT - 45, y: lv, amp: 0, color: 0x082630, shallow: 0x1a5458, depthAt: (x, z) => (lv - S.land(x, z)) * 2.5, seg: 64, opacity: 0.95, chop: 0.6, rough: 0.2 }));
  }

  buildDam() {
    const S = this.S, q = quality(); this.floor = S.top[7]; this.stones = new Map(); this.falls = [];
    const r = rng(8); this.bgeo = [0, 1, 2, 3].map(i => boulder(i * 31 + 7, q.lite ? 1 : 3));
    this.bmat = ['cliff', { alb: 0.3, desat: 0.5, macro: 0.4, color: 0xfff0dc }];
    // each load is one great stone wedged in with smaller ones
    this.bmeshes = this.bgeo.map((g, i) => { const b = new Batch({ ground: () => -0.6 }), R = rng(i + 40);
      const stone = (x, y, z, sx, sy, sz, k) => { b.push(x, y, z, R() * 6, R.range(-0.4, 0.4), R.range(-0.4, 0.4), [sx, sy, sz]); b.add(this.bgeo[R.int(0, 3)].clone(), this.bmat, { scale: 1.6, k }); b.pop(); };
      stone(R.range(-0.06, 0.06), 0, 0.05, 0.64, 0.6, 0.62, R.range(0.9, 1.25));
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (R() < 0.7) stone(sx * 0.4, sy * 0.4, R.range(-0.1, 0.3), 0.26, 0.22, 0.26, R.range(0.6, 0.95));
      b.add(new THREE.BoxGeometry(1.02, 1.02, 0.6).translate(0, 0, -0.5), this.bmat, { scale: 1.6, k: 0.35 }); stone(0, 0, -1.1, 0.6, 0.6, 0.55, 0.7);
      const me = b.build().children[0]; me.geometry.computeBoundingSphere(); return me; });
    // rubble along the gorge and on its shoulders
    const b = new Batch();
    for (let i = 0; i < density(40); i++) { const x = r.range(-26, 26), z = r.range(-14, 0.2); if (Math.abs(x) < 3.5 && z > -3) continue; const s = r.range(0.3, 1.1); b.push(x, S.land(x, z) + s * 0.1, z, r() * 6, r(), 0, s); b.add(this.bgeo[i % 4].clone(), this.bmat, { scale: 2.5, k: r.range(0.7, 1) }); b.pop(); }
    // a timber gantry over the gorge
    const wood = ['wood', { alb: 0.16, color: 0xc8a888 }], y = S.top[2] + 2.2;
    for (const z of [-0.4, -2.2]) { b.box(wood, 15, 0.25, 0.25, 0, y, z); for (const x of [-7, -5.5, 5.5, 7]) { const g0 = S.land(x, z) - 0.3; b.box(wood, 0.22, y - g0, 0.22, x, g0, z); } for (const s of [-1, 1]) b.rod(wood, [s * 7, y - 2, z], [s * 5.5, y, z], 0.08); }
    for (let x = -7; x <= 7; x += 1.75) b.box(wood, 0.18, 0.18, 2.1, x, y + 0.22, -1.3);
    b.box(['planks', { alb: 0.14 }], 15, 0.08, 2.2, 0, y + 0.4, -1.3);
    this.root.add(b.build());
    // the reservoir behind
    const g = new THREE.PlaneGeometry(20, 8, 1, 1).translate(0, -4 + 0.0, 0); g.setAttribute('dep', new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
    this.damU = { ...this.uni, uLevel: { value: this.floor }, uLake: { value: new THREE.Color(0.06, 0.3, 0.4) } };
    this.pool = new THREE.Mesh(g, lakeMat(this.damU)); this.pool.renderOrder = 2; this.add(this.pool);
    this.poolTop = water({ w: 90, d: 160, x: 0, z: -81.8, y: this.floor, amp: 0, color: 0x0a3a50, shallow: 0x1a6070, opacity: 1, chop: 0.8, rough: 0.2 }); this.root.add(this.poolTop);
  }
  syncDam(instant) {
    const m = this.m, S = this.S;
    for (let i = 0; i < m.g.length; i++) {
      const has = m.g[i] === CELL.DAM, o = this.stones.get(i);
      if (has && !o) {
        const src = this.bmeshes[(i * 7) % 4], s = new THREE.Mesh(src.geometry, src.material); s.castShadow = s.receiveShadow = true; s.userData.shared = true;
        const r = rng(i * 13 + 1); s.rotation.set(0, r.range(-0.15, 0.15), r.int(0, 3) * Math.PI / 2 + r.range(-0.1, 0.1));
        const y = S.cy(i); s.position.set(S.cx(i) + r.range(-0.05, 0.05), instant ? y : y + 5, 0.1 + r.range(-0.1, 0.1)); s.userData.to = y; s.userData.v = 0;
        this.root.add(s); this.stones.set(i, s); if (!instant) this.falls.push(s);
      } else if (!has && o) { o.removeFromParent(); this.stones.delete(i); this.falls = this.falls.filter(f => f !== o); }
    }
  }

  // Timbers, rails, ladders, lamps and gold inside the workings.
  dress() {
    const S = this.S, m = this.m, W = m.W, b = new Batch({ ground: () => -50 }), q = quality();
    if (this.kit) dispose(this.kit);
    // the hoard changes rarely, so it is built apart
    const rooms = [...S.kind.keys()].filter(i => S.kind[i] === K.ROOM), rk = rooms.join();
    if (rk !== this.rk) {
      this.rk = rk; if (this.hoard) dispose(this.hoard); this.hoard = null;
      if (rooms.length) {
        const g = new Batch({ ground: () => -50 });
        for (const i of rooms) { if (S.kind[i + W] === K.ROOM) continue; const x = S.cx(i), y = S.cy(i) - 0.42, R = rng(i * 97 + 5);
          g.put('goldstack', x - 0.22, y, 0.25, R.range(-0.3, 0.3), 0.75); g.put('goldstack', x + 0.24, y, 0.1, R.range(1.2, 1.8), 0.75);
          if (S.kind[i - W] === K.ROOM && R() < 0.7) g.put('goldstack', x, y + 0.36, 0.12, R(), 0.7); }
        this.hoard = g.build({ shadow: false }); this.root.add(this.hoard);
      }
    }
    const wood = plain(0x6e4c30, 0.85), dark = plain(0x4a3322, 0.9), iron = plain(0x55585c, 0.5, 0.8), red = plain(0x8a2a1c, 0.8), o = { cls: 2, age: 0.5 };
    const lamps = new Set(S.lamps()), zf = FRONT - 0.35, zb = FRONT - DEEP + 0.3;
    const LAMP = { [K.DRIFT]: 0xffb060, [K.ROOM]: 0xffc070, [K.PLAN]: 0xff3020, [K.SECRET]: 0x60ff90 };
    let any = false;
    for (let i = 0; i < S.kind.length; i++) {
      const k = S.kind[i]; if (!k) continue;
      const c = i % W, r = (i / W) | 0, x = S.cx(i), y = S.cy(i), R = rng(i * 97 + 5);
      const up = S.k(c, r - 1), dn = S.k(c, r + 1), lf = S.k(c - 1, r), rt = S.k(c + 1, r);
      const roof = !up && !S.open(c, r - 1), floor = !dn;
      if (k === K.DRIFT || k === K.PLAN || k === K.SECRET) {
        any = true; const h = k === K.SECRET ? 0.4 : HALF + 0.02, mat = k === K.SECRET ? dark : k === K.PLAN ? red : wood;
        if (roof && (lf || rt || !dn)) {
          b.box(mat, 1.04, 0.08, 0.09, x, y + h - 0.1, zf, { ...o, rz: R.range(-0.03, 0.03) });
          b.box(mat, 0.08, 0.08, zf - zb, x - 0.4, y + h - 0.1, (zf + zb) / 2, o);
          if (!q.lite) for (let j = 0; j < 3; j++) b.box(dark, 0.9, 0.03, 0.16, x, y + h - 0.02, zf - 0.15 - j * 0.24, o);
        }
        if (floor && roof) {
          b.box(mat, 0.08, h * 2 - 0.06, 0.09, x - 0.42, y - h - 0.04, zf, { ...o, rz: R.range(-0.04, 0.02) });
          b.box(mat, 0.08, h * 2 - 0.06, 0.09, x - 0.42, y - h - 0.04, zb + 0.1, o);
          if (!rt && !S.open(c + 1, r)) b.box(mat, 0.08, h * 2 - 0.06, 0.09, x + 0.4, y - h - 0.04, zf, o);
        }
        if (floor && (lf || rt) && k !== K.SECRET) { // track
          for (const z of [0.05, 0.3]) b.box(iron, 1, 0.03, 0.03, x, y - h + 0.02, z);
          if (!q.lite) for (let j = 0; j < 4; j++) b.box(dark, 0.07, 0.04, 0.42, x - 0.375 + j * 0.25, y - h - 0.02, 0.17, o);
          if (k === K.DRIFT && (i * 5) % 11 === 3 && lf && rt) b.put('minecart', x, y - h + 0.04, 0.17, Math.PI / 2, 0.3);
        }
        if ((up || dn) && k !== K.SECRET || (dn && up)) { // ladder
          const lx = x + (lf && !rt ? 0.18 : -0.18);
          for (const s of [-0.1, 0.1]) b.box(mat, 0.03, 1.02, 0.03, lx + s, y - 0.5, 0.05, o);
          for (let j = 0; j < 5; j++) b.box(mat, 0.2, 0.025, 0.025, lx, y - 0.4 + j * 0.2, 0.05, o);
        }
        if (floor && !q.lite) for (let j = 0; j < 3; j++) b.add(new THREE.DodecahedronGeometry(R.range(0.04, 0.09)).translate(x + R.range(-0.4, 0.4), y - h + 0.02, R.range(zb + 0.1, zf)), plain(0x6a625a, 0.95), { cls: 5 });
      }
      if (k === K.ROOM) {
        any = true; const conc = plain(0x8a847a, 0.9);
        if (roof) b.box(conc, 1.02, 0.1, 0.9, x, y + 0.42, 0.15, { cls: 5 });
        if (floor) b.box(conc, 1.02, 0.1, 0.9, x, y - 0.52, 0.15, { cls: 5 });
        if (lf !== K.ROOM) b.box(conc, 0.1, 1, 0.9, x - 0.48, y - 0.5, 0.15, { cls: 5 });
        if (rt !== K.ROOM) b.box(conc, 0.1, 1, 0.9, x + 0.48, y - 0.5, 0.15, { cls: 5 });
      }
      if (k === K.BORE) { // casing and drill string
        any = true; const steel = plain(0x8a8f96, 0.4, 0.9), z = 0.1;
        const ends = [[rt, 0.5, 0], [lf, -0.5, 0], [up || (S.open(c, r - 1) ? 1 : 0), 0, 0.5], [dn, 0, -0.5]].filter(e => e[0]);
        for (const [, ex, ey] of ends) b.rod(steel, [x, y, z], [x + ex, y + ey, z], 0.07, { n: 8 });
        b.add(new THREE.SphereGeometry(0.1, 8, 6).translate(x, y, z), steel);
        for (const [, ex, ey] of ends) b.add(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 8).rotateZ(ex ? Math.PI / 2 : 0).translate(x + ex * 0.8, y + ey * 0.8, z), plain(0xc08a20, 0.5, 0.5));
      }
      if (lamps.has(i) && LAMP[k]) {
        const ly = y + (k === K.ROOM ? 0.3 : 0.26);
        b.rod(iron, [x, ly + 0.2, 0.2], [x, ly + 0.05, 0.2], 0.008);
        b.add(new THREE.SphereGeometry(0.055, 8, 6).translate(x, ly, 0.2), plain(0xffffff, 0.5), { cls: 6, color: LAMP[k] });
        b.add(new THREE.ConeGeometry(0.1, 0.07, 8).translate(x, ly + 0.07, 0.2), iron);
      }
    }
    this.kit = any ? b.build({ shadow: false }) : null; if (this.kit) this.root.add(this.kit);
    this.lampAt = [...lamps].map(i => ({ x: S.cx(i), y: S.cy(i) + 0.25, c: LAMP[S.kind[i]] }));
  }

  // Surface works: rigs over the bores, a headframe, survey pegs.
  works() {
    const S = this.S, m = this.m, b = new Batch({ ground: (x) => S.ground(x) }), r = rng(3);
    if (m.rigs) for (const i of m.rigs) {
      const x = S.cx(i), y = S.ground(x) - 0.05, steel = plain(0xc8c8c0, 0.5, 0.6), red = plain(0xb03a20, 0.5, 0.3), yel = plain(0xd0a020, 0.5, 0.3), H = 3.2;
      b.box(plain(0x55585c, 0.6, 0.6), 1.8, 0.15, 1.6, x, y - 0.05, -0.3);
      const leg = (sx, sz, t) => [x + sx * lerp(0.6, 0.15, t), y + t * H, -0.1 + sz * lerp(0.6, 0.15, t)];
      const C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      C4.forEach(([sx, sz], j) => { b.rod(steel, leg(sx, sz, 0), leg(sx, sz, 1), 0.04); const [tx, tz] = C4[(j + 1) % 4];
        for (let s = 0; s < 5; s++) { b.rod(s % 2 ? red : steel, leg(sx, sz, (s + 1) / 5), leg(tx, tz, (s + 1) / 5), 0.025); b.rod(steel, leg(sx, sz, s / 5), leg(tx, tz, (s + 1) / 5), 0.02); } });
      b.box(red, 0.45, 0.25, 0.45, x, y + H, -0.1); b.box(yel, 0.3, 0.4, 0.3, x, y + 1.2, -0.1); b.rod(plain(0x888888, 0.4, 1), [x, y - 0.5, -0.1], [x, y + H, -0.1], 0.05);
      b.put('generator', x + 1.3, S.ground(x + 1.3) - 0.05, -0.8, 0.4, 0.8); b.box(yel, 0.5, 0.5, 0.6, x - 1.2, S.ground(x - 1.2) - 0.05, -0.9);
    }
    if (m.mode === 'survey') for (const i of m.sites) { const x = S.cx(i), y = S.ground(x); b.put('tripod', x + 0.5, S.ground(x + 0.5) - 0.05, -0.6, 0.5, 0.7); b.rod(plain(0xdddddd, 0.6), [x, y - 0.1, 0.3], [x, y + 1, 0.3], 0.025); b.box(plain(0xe8a020, 0.8), 0.3, 0.2, 0.02, x + 0.15, y + 0.8, 0.3, { cls: 4 }); }
    if (m.mode === 'traps' || m.mode === 'secret') { // the adit mouth on the left
      const i = S.base.findIndex((v, j) => j % m.W === 0 && (v === CELL.DUG || v === CELL.PLAN));
      if (i >= 0) { const x = -m.W / 2 - 1.5, y = S.ground(x); b.put('tent', x - 4, S.land(x - 4, -4) - 0.1, -4, 0.3, 0.5); b.put('mcrate', x - 1, y - 0.05, -0.5, 0.3); b.put('wbarrel', x - 0.2, S.ground(x - 0.2) - 0.05, -1, 0, 0.7); }
    }
    if (m.mode === 'dig') { const x = S.cx(6), y = S.ground(x); b.put('tower', x + 3, S.land(x + 3, -5) - 0.2, -5, 0.4, 0.45); b.put('tent', x + 6, S.land(x + 6, -7) - 0.1, -7, -0.4, 0.45); b.put('compressor', x + 0.5, S.ground(x + 0.5) - 0.05, -1.2, 1.2, 0.6); }
    for (let i = 0; i < density(14); i++) { const x = r.range(-30, 30), z = r.range(-12, -0.5), h = S.land(x, z); if ((m.rigs || []).some(j => Math.abs(S.cx(j) - x) < 2)) continue; b.put('rock', x, h - 0.15, z, r() * 6, r.range(0.3, 0.8)); }
    this.root.add(b.build());
  }

  paint() {
    const S = this.S, m = this.m, W = m.W, H = m.H, Gd = this.glowT.image.data;
    const G = S.glow(); this.cells.image.data.set(S.weights(this.cp));
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const i = r * W + c, o = ((H - 1 - r) * W + c) * 4;
      for (let j = 0; j < 3; j++) Gd[o + j] = clamp(G[i * 3 + j] / 4, 0, 1) * 255;
      Gd[o + 3] = wet(S.kind[i]) ? 255 : 0;
    }
    this.cells.needsUpdate = this.glowT.needsUpdate = true;
    this.uni.uSoil.value.z = m.mode === 'survey' && !m.over ? 1 : 0;
    // fine masks for the fluids
    const mp = this.mp, mw = (W + 2) * mp, mh = (H + 2) * mp, M = this.mask.image.data, enc = d => clamp(d / 1.6 + 0.5, 0, 1) * 255;
    const anyW = S.kind.some(wet), anyG = S.kind.some(isGold);
    this.fluid.visible = anyW || anyG;
    if (!this.fluid.visible) return;
    const near = (c, r, f) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (f(S.k(c + a, r + b))) return true; return false; };
    const NW = new Uint8Array((W + 2) * (H + 2)), NG = new Uint8Array((W + 2) * (H + 2));
    for (let r = -1; r <= H; r++) for (let c = -1; c <= W; c++) { const o = (r + 1) * (W + 2) + c + 1; NW[o] = anyW && near(c, r, wet) ? 1 : 0; NG[o] = anyG && near(c, r, isGold) ? 1 : 0; }
    for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) {
      const o = (j * mw + i) * 4, bc = (i / mp) | 0, br = H + 1 - ((j / mp) | 0), bo = br * (W + 2) + bc;
      M[o] = 255; M[o + 1] = 255; M[o + 2] = 255; M[o + 3] = 255;
      if (!NW[bo] && !NG[bo]) continue;
      const x = -W / 2 - 1 + (i + 0.5) / mp, y = -H / 2 - 1 + (j + 0.5) / mp;
      if (NW[bo]) {
        let d = S.dist(x, y, wet) - 0.1, free = 2;
        // water stands a little below the roof of a pocket and laps into air chambers
        const c = clamp(Math.floor(x + W / 2), 0, W - 1), r = Math.floor(H / 2 - y), k = S.k(c, r), up = S.k(c, r - 1), top = H / 2 - r;
        if (k === K.POOL && !wet(up)) { free = (top - 0.2) - y; d = Math.max(d, -free); }
        else if (!k && S.k(c, r + 1) === K.POOL) d = Math.max(d, 0.2);
        else if (k === K.POCKET && wet(S.k(c, r + 1))) { free = (top - 0.8) - y; d = Math.max(S.dist(x, y) - 0.1, -free); }
        else if (k === K.FLOOD && up === K.POCKET) { free = top - y + 0.2; d = S.dist(x, y) - 0.1; }
        if (S.lake !== null && y > S.ground(x)) d = Math.max(d, y - S.ground(x) - 0.1);
        M[o] = enc(d); M[o + 3] = clamp(free / 2, 0, 1) * 255;
      }
      if (NG[bo]) M[o + 1] = enc(Math.max(S.dist(x, y, isGold), y - S.ground(x) + 0.1));
    }
    this.mask.needsUpdate = true;
  }

  sync(instant = false) {
    if (this.m.mode === 'dam') { this.syncDam(instant); return; }
    if (!this.S.sync()) return;
    const g = this.face.geometry; carve(this.S, this.G);
    for (const k of ['position', 'normal', 'sec']) g.attributes[k].needsUpdate = true;
    this.dress(); this.paint();
  }
  // list of [x, y, r, g, b, kind, size]
  mark(list) {
    const M = this._m ||= new THREE.Matrix4(); let n = 0;
    for (const [x, y, r, g, b, k, s = 1] of list) { if (n >= this.mk.count) break; M.makeScale(s, s, 1).setPosition(x, y, FRONT + 0.1); this.marks.setMatrixAt(n, M); this.mk.setXYZW(n++, r, g, b, k); }
    this.marks.count = n; this.marks.instanceMatrix.needsUpdate = true; this.mk.needsUpdate = true;
  }
  // a glow that follows something moving
  halo(x, y, c) {
    if (!this.haloM) { const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('mk', new THREE.InstancedBufferAttribute(new Float32Array([...c, 4]), 4)); this.haloM = new THREE.InstancedMesh(g, this.marks.material, 1); this.haloM.frustumCulled = false; this.haloM.renderOrder = 19; this.root.add(this.haloM); }
    this.haloM.setMatrixAt(0, (this._m ||= new THREE.Matrix4()).makeScale(2.2, 2.2, 1).setPosition(x, y, FRONT + 0.1)); this.haloM.instanceMatrix.needsUpdate = true;
  }
  tick(dt, onLand) {
    for (const s of this.falls) { s.userData.v += 30 * dt; s.position.y -= s.userData.v * dt; if (s.position.y <= s.userData.to) { s.position.y = s.userData.to; s.userData.done = true; onLand?.(s.position); } }
    if (this.falls.length) this.falls = this.falls.filter(s => !s.userData.done);
    if (this.pool) {
      const want = this.floor + Math.max(0.15, this.m.water); this.lv = this.lv === undefined ? want : lerp(this.lv, want, 1 - Math.exp(-4 * dt));
      this.damU.uLevel.value = this.lv; this.pool.position.set(0, this.lv, -1.8); this.poolTop.position.y = this.lv;
    }
  }
  dispose() {
    for (const t of [this.cells, this.glowT, this.mask]) t.dispose();
    for (const b of this.bmeshes || []) b.geometry.dispose();
  }
}
