// Cheap instanced crowds: low-poly people skinned on the GPU from baked motion cycles.
import * as THREE from '../vendor/three.module.min.js';
import { unpack } from './pack.js';
import { fixNormals } from './kit.js';
import { rng } from './figure.js';
import { marksLayer } from './textures.js';
import { finishLevel } from './surface.js';

const FR = 24; // frames per cycle
const CLIPS = ['idle', 'walk', 'run', 'dance', 'dance2', 'talk', 'walk2', 'walk3', 'walk4', 'walk5'];
const RATE = { idle: 0.25, walk: 0.95, run: 1.5, dance: 1.0, dance2: 0.55, talk: 0.3 };

const SKINS = ['#c9a08a', '#b88a6c', '#8a5c44', '#d4ae98', '#5e3c2a', '#c09878'];
const HAIRS = ['#15110e', '#2a1c12', '#5a3c22', '#b09060', '#9a968e', '#0e0c0c', '#7a4424', '#3a2c20'];
const SUITS = ['#1c1f24', '#2c3036', '#232c3e', '#3e4348', '#5a5e60', '#7c7e7a', '#4a4036', '#6e604c', '#8a7e68', '#34382e', '#16171a', '#46505e', '#20242a', '#30343a'];
const STYLES = {
  // A business crowd in muted tones. Red is kept out so that one red dress owns the street.
  business: { v: ['suit_m', 'suit_m', 'suit_tall', 'suit_bag', 'suit_bag2', 'suit_heavy', 'suit_open', 'suit_lean', 'suit_old', 'suit_hat', 'shirt_m', 'vest_m',
    'suit_f', 'suit_f2', 'suit_f3', 'suit_f4', 'blouse_f', 'dress_f3', 'dress_f4', 'knit_f', 'coat_m', 'coat_m2', 'coat_m3', 'coat_long', 'coat_f', 'coat_f2'], vary: 1,
    top: SUITS, coat: ['#8c7a5c', '#2a2c30', '#9a8c70', '#5e5a50', '#3c4450', '#6a5a44', '#23262a', '#6e6e68'],
    shirt: ['#c8ccc8', '#8ea4b8', '#b8ae94', '#98a8a0', '#a8a8b0', '#7e8c9c'],
    soft: ['#5a6470', '#7a6e5a', '#4a5a50', '#8a8478', '#3e4a5e', '#6a5a50', '#94886c'],
    legs: ['#1c1e22', '#2c3036', '#4a4a48', '#6a6050', '#232c3e', '#5a5650'], match: 0.8, acc: ['#d8dcd8', '#a8bccc', '#c8c0a8', '#b0b8b0'], tie: ['#1c2438', '#4a5a48', '#6a6a70', '#8a7a50', '#2a3a5a', '#3a3a3a'], anim: 'walk' },
  city: { v: ['suit_m', 'suit_f', 'suit_open', 'coat_m', 'coat_f', 'coat_long', 'casual_m', 'casual_m2', 'pack_m', 'casual_f', 'dress_f2', 'suit_bag', 'blouse_f', 'knit_f', 'coat_f2', 'suit_f4'],
    top: ['#2c3034', '#5a4a3a', '#6a6e64', '#7a3430', '#2e4460', '#9a8a6c', '#3c5a44', '#1e1e22', '#b0a898', '#6a5a78'], legs: ['#1c1e22', '#2a3a54', '#4a443a', '#6a6a64', '#8a7c64'], match: 0.6,
    acc: ['#d0d4d0', '#a89a80', '#7a8a9a', '#5a6a50'], tie: ['#6a2a2a', '#2a3a5a', '#8a7a50', '#3a3a3a', '#5a6a4a'], anim: 'walk' },
  market: { v: ['casual_m', 'casual_m2', 'casual_f', 'casual_f', 'pack_m', 'vendor_m', 'vendor_m', 'tank_m', 'tank_m2', 'dress_f2', 'coat_m'],
    top: ['#8a4a3a', '#5a7a4a', '#a08a5a', '#3a5a7a', '#b8b0a0', '#7a4a6a', '#4a6a6a', '#b07a3a', '#3a3a40'], legs: ['#2a3a54', '#4a443a', '#6a6048', '#22242a', '#8a8068'], match: 0,
    acc: ['#d8d4c8', '#8a3a2a', '#3a5a7a', '#5a6a40'], tie: ['#8a3a2a', '#2a4a6a', '#c0b090', '#3a3a3a', '#6a7a3a'], anim: 'walk' },
  club: { v: ['dress_f', 'dress_f', 'tank_m2', 'tank_m2', 'casual_m', 'casual_f', 'suit_f', 'shirt_m'], top: ['#0e0e10', '#1c1c22', '#4a0c14', '#141c24', '#5a5a60', '#2a1438', '#8a8a88'], legs: ['#0c0c0e', '#18181c', '#2a2424'], match: 0.3,
    acc: ['#141416', '#6a0a14', '#3a3a44', '#1a2a30'], tie: ['#6a0a14', '#8a8a90', '#2a1438'], hair: ['#0e0c0c', '#15110e', '#c8c0b0', '#7a1420', '#2a1c12', '#3a5a8a'], anim: 'dance', gloss: 1 },
};
const BAGS = ['#1a1410', '#3a2414', '#5a3a20', '#121214', '#6a5a44', '#2a3038'];
const ALIAS = { street: 'city', office: 'business', suit: 'business', dance: 'club', nightclub: 'club', casual: 'market', pedestrians: 'city' };

export async function loadCrowd(buf) {
  if (!buf) return null;
  const pk = await unpack(buf), out = { bones: pk.meta.bones, parents: pk.meta.parents, v: {} };
  for (const [n, d] of Object.entries(pk.meta.variants)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pk.f32(d.pos, 1 / 8000), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(pk.view(d.nrm), 3, true));
    g.setAttribute('aSkin', new THREE.BufferAttribute(pk.view(d.skin), 4));
    g.setAttribute('aShade', new THREE.BufferAttribute(pk.view(d.shade), 1, true));
    g.setIndex(new THREE.BufferAttribute(pk.view(d.tri), 1)); fixNormals(g);
    out.v[n] = { g, j: d.j, h: d.h, get anim() { return (this._anim ||= bake(d.j, pk.meta.parents)); } };
  }
  return out;
}

// ---- procedural cycles. Rotations are Euler XYZ in the T-pose frame.
const TAU = Math.PI * 2;
function pose(clip, u) {
  const p = u * TAU, s = Math.sin(p), c = Math.cos(p), R = {}, o = [0, 0, 0];
  const arms = (down, swL, swR, bL, bR, tw = 0) => {
    R[3] = [tw, -swL, -down, 'YZX']; R[5] = [tw, swR, down, 'YZX']; R[4] = [0, -bL, 0]; R[6] = [0, bR, 0];
  };
  const leg = (i, ph, amp, knee, lift = 0) => {
    const a = Math.sin(ph), k = Math.max(0, Math.sin(ph + 1.9));
    R[i] = [-a * amp - lift, 0, 0]; R[i + 1] = [0.08 + k * knee + lift * 1.2, 0, 0]; R[i + 2] = [a * amp * 0.4 - k * knee * 0.3, 0, 0];
  };
  if (clip === 'walk') { leg(7, p, 0.42, 0.75); leg(10, p + Math.PI, 0.42, 0.75); arms(1.35, -0.35 * s, 0.35 * s, 0.25 + 0.15 * Math.max(0, -s), 0.25 + 0.15 * Math.max(0, s)); R[0] = [0.03, 0.08 * s, 0.03 * c]; R[1] = [0.03, -0.16 * s, 0]; R[2] = [0, 0.08 * s, 0]; o[1] = -0.02 + 0.025 * Math.cos(2 * p); }
  else if (clip === 'walk2') { // brisk, long stride, bent arms
    leg(7, p, 0.52, 0.9); leg(10, p + Math.PI, 0.52, 0.9); arms(1.32, -0.5 * s, 0.5 * s, 0.6 + 0.3 * Math.max(0, -s), 0.6 + 0.3 * Math.max(0, s)); R[0] = [0.06, 0.12 * s, 0.03 * c]; R[1] = [0.06, -0.22 * s, 0]; R[2] = [-0.05, 0.1 * s, 0]; o[1] = -0.03 + 0.03 * Math.cos(2 * p); }
  else if (clip === 'walk3') { // unhurried, head down, hands low
    leg(7, p, 0.32, 0.6); leg(10, p + Math.PI, 0.32, 0.6); arms(1.38, -0.18 * s, 0.18 * s, 0.2, 0.2); R[0] = [0.02, 0.06 * s, 0.04 * c]; R[1] = [0.08, -0.1 * s, -0.03 * c]; R[2] = [0.28, 0.1 * s, 0]; o[0] = 0.015 * c; o[1] = -0.015 + 0.015 * Math.cos(2 * p); }
  else if (clip === 'walk4') { // carrying something in the right hand
    leg(7, p, 0.4, 0.72); leg(10, p + Math.PI, 0.4, 0.72); arms(1.33, -0.4 * s, 0.08 * s, 0.3 + 0.15 * Math.max(0, -s), 0.08); R[5] = [0, 0.08 * s, 1.25, 'YZX']; R[0] = [0.03, 0.08 * s, 0.03 * c]; R[1] = [0.03, -0.12 * s, 0.04]; R[2] = [0, 0.25, -0.03]; o[1] = -0.02 + 0.022 * Math.cos(2 * p); }
  else if (clip === 'walk5') { // on the phone
    leg(7, p, 0.38, 0.7); leg(10, p + Math.PI, 0.38, 0.7); arms(1.33, -0.3 * s, 0, 0.3, 0); R[5] = [0.9, 0.5, 1.1, 'YZX']; R[6] = [0, 2.5, 0]; R[0] = [0.03, 0.08 * s, 0.03 * c]; R[1] = [0.03, -0.12 * s, 0]; R[2] = [0.05, -0.15, 0.12]; o[1] = -0.02 + 0.022 * Math.cos(2 * p); }
  else if (clip === 'run') { leg(7, p, 0.8, 1.6, 0.25); leg(10, p + Math.PI, 0.8, 1.6, 0.25); arms(1.3, -0.8 * s, 0.8 * s, 1.5, 1.5); R[0] = [0.15, 0.12 * s, 0]; R[1] = [0.1, -0.3 * s, 0]; R[2] = [-0.2, 0.15 * s, 0]; o[1] = -0.06 + 0.05 * Math.abs(c); }
  else if (clip === 'dance') { const b = 0.5 + 0.5 * Math.sin(2 * p); leg(7, 0, 0, 0, 0.15 + 0.3 * b); leg(10, 0, 0, 0, 0.15 + 0.3 * b); R[9] = [-0.2 * b, 0, 0]; R[12] = [-0.2 * b, 0, 0];
    arms(0.9 + 0.3 * s, 0.6 + 0.5 * s, 0.6 - 0.5 * s, 1.4 + 0.4 * b, 1.4 + 0.4 * b); R[0] = [0.05, 0.25 * s, 0.06 * s]; R[1] = [0.1 * b, -0.3 * s, -0.08 * s]; R[2] = [0.2 * b - 0.05, 0.2 * s, 0]; o[0] = 0.05 * s; o[1] = -0.04 - 0.06 * b; }
  else if (clip === 'dance2') { const b = 0.5 + 0.5 * Math.sin(4 * p); leg(7, 0, 0, 0, 0.1 + 0.2 * b); leg(10, 0, 0, 0, 0.1 + 0.2 * b);
    arms(-0.9 + 0.25 * s, 0.3, 0.3, 0.5 + 0.4 * b, 0.5 + 0.4 * (1 - b)); R[0] = [0, 0.2 * s, 0.08 * s]; R[1] = [-0.05, -0.15 * s, -0.15 * s]; R[2] = [-0.15 + 0.1 * b, 0.3 * c, 0]; o[0] = 0.08 * s; o[1] = -0.03 - 0.04 * b; }
  else if (clip === 'talk') { leg(7, 0, 0, 0, 0.03); leg(10, 0, 0, 0, 0.08); arms(1.3, 0.1, 0.45 + 0.2 * s, 0.3, 1.3 + 0.3 * Math.sin(3 * p)); R[2] = [0.06 * Math.sin(4 * p), 0.2 * s, 0]; R[1] = [0, 0.08 * s, 0]; o[0] = 0.015 * s; }
  else { leg(7, 0, 0, 0, 0.02); leg(10, 0, 0, 0, 0.05); arms(1.36, 0.03 * s, 0.02, 0.18, 0.2); R[1] = [0.015 * s, 0, 0]; R[2] = [0, 0.35 * Math.sin(p) * Math.max(0, c), 0]; o[0] = 0.012 * s; }
  return { R, o };
}

function bake(J, par) {
  const nb = J.length, data = new Float32Array(nb * 3 * 4 * FR * CLIPS.length);
  const W = J.map(() => new THREE.Matrix4()), L = new THREE.Matrix4(), S = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), t = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  CLIPS.forEach((clip, ci) => {
    for (let f = 0; f < FR; f++) {
      const { R, o } = pose(clip, f / FR);
      for (let b = 0; b < nb; b++) {
        const r = R[b] || [0, 0, 0]; q.setFromEuler(e.set(r[0], r[1], r[2], r[3] || 'XYZ'));
        const p = par[b];
        if (p < 0) { t.set(J[b][0] + o[0], J[b][1] + o[1], J[b][2] + o[2]); W[b].compose(t, q, one); }
        else { t.set(J[b][0] - J[p][0], J[b][1] - J[p][1], J[b][2] - J[p][2]); W[b].multiplyMatrices(W[p], L.compose(t, q, one)); }
        const m = S.multiplyMatrices(W[b], L.makeTranslation(-J[b][0], -J[b][1], -J[b][2])).elements, at = ((ci * FR + f) * nb + b) * 12;
        for (let i = 0; i < 3; i++) { data[at + i * 4] = m[i]; data[at + i * 4 + 1] = m[4 + i]; data[at + i * 4 + 2] = m[8 + i]; data[at + i * 4 + 3] = m[12 + i]; }
      }
    }
  });
  const tex = new THREE.DataTexture(data, nb * 3, FR * CLIPS.length, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true; return tex;
}

const VERT = `
uniform highp sampler2D tAnim; attribute vec4 aSkin; attribute float aShade; attribute vec4 iAnim; attribute vec3 iTop; attribute vec3 iLegs; attribute vec4 iLook;
varying vec3 vCC; varying vec4 vCM; varying vec3 vCP; uniform vec4 uCloth;
uniform vec3 uSkin[6]; uniform vec3 uHair[8]; uniform vec3 uAcc[4]; uniform vec3 uTie[6]; uniform vec3 uBag[6]; uniform vec3 uSoft[8]; uniform vec2 uVary;
mat4 cBone(float b, float row){ int x = int(b) * 3, y = int(row);
  return mat4(texelFetch(tAnim, ivec2(x, y), 0), texelFetch(tAnim, ivec2(x + 1, y), 0), texelFetch(tAnim, ivec2(x + 2, y), 0), vec4(0., 0., 0., 1.)); }
vec3 cXf(mat4 m, vec4 p){ return vec3(dot(m[0], p), dot(m[1], p), dot(m[2], p)); }
`;
// aSkin.w: colour region in the low four bits, and above them which people wear this part
const SKINNING = `
int cw8 = int(aSkin.w + 0.5), rg = cw8 & 15, part = cw8 >> 4; int lk = int(iLook.z + 0.5), hs = (lk * 73 + 41) % 251;
bool worn = part == 0 || (part < 4 ? part == hs % 3 + 1 : part == 4 ? (hs / 3) % 3 == 0 : (hs / 9) % 3 != 0);
float cf = fract(iAnim.x) * ${FR}.0; float c0 = floor(cf), c1 = mod(c0 + 1.0, ${FR}.0), cw = cf - c0; float cr = iAnim.y * ${FR}.0;
mat4 mA = cBone(aSkin.x, cr + c0) * (1.0 - cw) + cBone(aSkin.x, cr + c1) * cw;
mat4 mB = cBone(aSkin.y, cr + c0) * (1.0 - cw) + cBone(aSkin.y, cr + c1) * cw;
float sw = aSkin.z / 255.0;
mat4 mS = mA * sw + mB * (1.0 - sw);
`;

// What each kind of figure is usually made of: roughness of the top and of the legs, and the chance that
// either is something smoother (leather, nylon, satin).
const CLOTH = [[/^coat/, [0.88, 0.72, 0.12, 0.05]], [/^suit/, [0.68, 0.7, 0.08, 0.05]], [/^(shirt|blouse|vest)/, [0.74, 0.7, 0.25, 0.1]], [/^dress/, [0.6, 0.6, 0.45, 0.45]],
  [/^knit/, [0.95, 0.8, 0, 0.1]], [/^(casual|pack|vendor|tank)/, [0.85, 0.88, 0.25, 0.08]]];
export const clothOf = v => (CLOTH.find(([re]) => re.test(v)) || [0, [0.8, 0.8, 0.15, 0.1]])[1];

// vCM: roughness, sheen of cloth, pattern, seed. Chosen per person from iLook.z, which every driver of the crowd keeps.
const SURFACE = `
float r1 = fract(float(hs) * 0.6180339), r2 = fract(float(hs) * 0.7548777 + 0.3), r3 = fract(float(lk) * 0.5698403 + 0.1);
bool slickT = r1 < uCloth.z, slickL = uVary.y > 0.0 ? slickT : r2 < uCloth.w;
bool tights = rg == 8 && uVary.x > 0.0 && (hs / 7) % 2 == 0;
vec4 cm;
if (rg == 0 || (rg == 8 && !tights)) cm = vec4(0.52 + 0.1 * r2, 0.15, 0.0, r3);
else if (tights) cm = vec4(0.45, 0.4, 0.0, r3);
else if (rg == 1) cm = vec4(slickT ? 0.44 + 0.12 * r3 : uCloth.x + (r3 - 0.5) * 0.16, slickT ? 0.2 : 1.0, slickT ? 0.0 : floor(r2 * 8.0), r3);
else if (rg == 2) cm = vec4(slickL ? 0.46 + 0.1 * r3 : uCloth.y + (r1 - 0.5) * 0.14, slickL ? 0.2 : 0.8, 0.0, r1);
else if (rg == 3) cm = vec4(0.42 + 0.2 * r1, 0.3, 9.0, r3);
else if (rg == 4) cm = vec4(0.28 + 0.25 * r2, 0.0, 0.0, r3);
else if (rg == 5 || rg == 9) cm = vec4(0.7 - 0.25 * step(0.7, r3), 0.6, 0.0, r3);
else if (rg == 6) cm = vec4(position.y > 1.55 ? 0.85 : 0.4, 0.5, 0.0, r3);
else cm = vec4(0.4 + 0.3 * r1, 0.1, 0.0, r3);
if (rg == 1 || rg == 2) { cm.x = mix(cm.x, 0.3, iLook.w); cm.y *= 1.0 - iLook.w; }
vCM = cm;`;

const FRAG_PARS = `varying vec3 vCC; varying vec4 vCM; varying vec3 vCP;
#if C_FIN > 0
uniform highp sampler2DArray tMarks;
#endif
`;
const FRAG_COL = `
vec3 cAlb = vCC; float cRg = vCM.x, cHt = 0.0;
#if C_FIN > 0
{
  vec2 cu = vec2(vCP.x + vCP.z * 0.7, vCP.y + vCP.z * 0.3) + vCM.w * 7.0;
  vec4 mk = texture(tMarks, vec3(cu * 1.7, 0.0));
  float near = 1.0 - smoothstep(0.003, 0.012, length(fwidth(vCP)));
  float cloth = step(0.5, vCM.y);
  cAlb *= 0.92 + 0.16 * mk.r;
  cRg += (mk.r - 0.5) * 0.14 + mk.g * 0.15 * (1.0 - cloth) * near;
  cHt = (mk.b * 0.6 + mk.r * 0.4) * (0.3 + 0.7 * cloth) * near;
  // a few people wear pinstripes or a check
  float pat = floor(vCM.z + 0.5);
  if (pat > 8.5) { float s = sin((vCP.x + vCP.z) * 260.0 + mk.r * 6.0); cAlb *= 1.0 + 0.12 * s * near; cHt += s * 0.3 * near; }
  else if (pat > 5.5) {
    float a = sin(vCP.x * 150.0 + vCP.z * 60.0), b = sin(vCP.y * 150.0);
    float p = pat > 6.5 ? smoothstep(0.1, 0.5, a) * 0.5 + smoothstep(0.1, 0.5, b) * 0.5 - 0.35 : smoothstep(0.8, 1.0, a) * 0.8;
    cAlb *= 1.0 + p * 0.16 * near;
  }
  // dust toward the ground
  cAlb = mix(cAlb, cAlb * vec3(0.85, 0.8, 0.74) + 0.01, cloth * mk.a * (1.0 - smoothstep(0.1, 0.6, vCP.y)) * 0.6);
}
#else
cAlb *= 0.93 + 0.07 * sin(vCP.y * 38.0 + sin(vCP.x * 23.0 + vCP.z * 17.0) * 2.0);
#endif
diffuseColor.rgb = cAlb;`;
const FRAG_NRM = `#include <normal_fragment_maps>
#if C_FIN > 1
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(cHt) * r1 + dFdy(cHt) * r2) / max(abs(det), 1e-10) * 0.0012;
  normal = normalize(normal - g / max(1.0, length(g) * 6.0));
}
#endif`;
// cloth brightens softly toward its silhouette
const FRAG_SHEEN = `#include <lights_fragment_end>
{
  float rim = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  reflectedLight.indirectDiffuse *= 1.0 + vCM.y * rim * rim * rim * 0.8;
}`;

function patch(mat, U, lit, fin = 0) {
  if (lit) { mat.defines = { ...(mat.defines || {}), C_FIN: fin }; mat.userData.finish = false; }
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    let v = VERT + sh.vertexShader;
    if (lit) v = v.replace('#include <beginnormal_vertex>', `${SKINNING}\nvec3 objectNormal = normalize(cXf(mS, vec4(normal, 0.0)));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif`);
    v = v.replace('#include <begin_vertex>', `${lit ? '' : SKINNING}\nvec3 transformed = worn ? cXf(mS, vec4(position, 1.0)) : vec3(0.0);
vCP = position; int bag = (lk / 24) % 6, pick8 = (hs / 2) % 8;
vec3 topC = iTop, legC = iLegs;
if (uVary.x > 0.0) {
  // a pale top over dark legs is the one pairing that repeats most; dress some of those people otherwise
  float lt = dot(topC, vec3(0.3, 0.6, 0.1)), ll = dot(legC, vec3(0.3, 0.6, 0.1));
  if (uVary.x > 1.5 && lt < 0.05 && (hs / 13) % 2 == 0) { topC = uSoft[pick8] * 0.8; legC = topC * 0.85; }
  else if (lt > 0.16 && ll < lt * 0.4) {
    int w = (hs / 5) % 4;
    if (w == 0) { topC = uSoft[pick8]; legC = topC * 0.9; }
    else if (w == 1) topC = uSoft[pick8];
    else if (w == 2) legC = uSoft[(pick8 + 3) % 8] * 0.8;
  }
}
if (uVary.y > 0.0) legC = topC;
vec3 skinC = uSkin[int(iLook.x)];
vCC = rg == 0 ? skinC : rg == 1 ? topC : rg == 2 ? legC : rg == 3 ? uHair[int(iLook.y)] : rg == 4 ? uBag[bag] * 0.5 : rg == 5 ? uAcc[lk % 4] : rg == 6 ? uTie[(lk / 4) % 6]
  : rg == 8 ? (uVary.x > 0.0 && (hs / 7) % 2 == 0 ? vec3(0.03, 0.028, 0.03) : skinC) : rg == 9 ? (uVary.x > 0.0 && (hs / 11) % 3 != 0 ? uSoft[(pick8 + 5) % 8] : uAcc[lk % 4]) : uBag[bag];
vCC *= aShade * mix(0.72, 1.0, smoothstep(0.0, 1.3, position.y));${lit ? SURFACE : 'vCM = vec4(0.0);'}`);
    sh.vertexShader = v;
    if (lit) sh.fragmentShader = FRAG_PARS + sh.fragmentShader.replace('#include <color_fragment>', FRAG_COL).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(cRg, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', FRAG_NRM).replace('#include <lights_fragment_end>', FRAG_SHEEN);
  };
  mat.customProgramCacheKey = () => 'cast-crowd' + (lit ? fin : 'd');
  return mat;
}

// walkers carrying a bag in one hand keep that arm still
const GAIT = { suit_bag: 8, suit_bag2: 8, shirt_m: 8, suit_lean: 8, coat_m2: 8, suit_old: 7 };
// Many copies of one business figure are spread over close relatives that walk the same way.
const KIN = {
  suit_m: ['suit_m', 'suit_tall', 'suit_m', 'suit_old', 'suit_tall'], suit_bag: ['suit_bag', 'suit_bag2', 'suit_lean'], suit_f: ['suit_f', 'dress_f3', 'suit_f3', 'suit_f'],
  suit_f2: ['suit_f2', 'suit_f4', 'knit_f'], blouse_f: ['blouse_f', 'dress_f4'], shirt_m: ['shirt_m', 'vest_m'], coat_m: ['coat_m', 'coat_m3'], coat_f: ['coat_f', 'coat_f2'],
};
const SOFT = ['#4a5462', '#6e6450', '#44544a', '#7a7468', '#36425a', '#5e5048', '#84785e', '#2e3438'];
// Deal from a shuffled deck so that neighbours rarely match.
function dealer(r, list) {
  let deck = [], last;
  return () => {
    if (!deck.length) { deck = list.slice(); for (let j = deck.length - 1; j > 0; j--) { const q = Math.floor(r() * (j + 1)); [deck[j], deck[q]] = [deck[q], deck[j]]; } if (deck.length > 1 && deck[deck.length - 1] === last) deck.unshift(deck.pop()); }
    return (last = deck.pop());
  };
}
const cols = (l, n) => Array.from({ length: n }, (_, i) => new THREE.Color(l[i % l.length]));

/**
 * o: {kind|style: 'city'|'business'|'market'|'club', anim: 'walk'|'idle'|'run'|'dance'|'dance2'|'talk', seed, colors, shadow, variants, exact}
 * Or let the crowd move itself: lanes: [{a:[x,y,z], b:[x,y,z], w}] or area: [x0,z0,x1,z1] (with y).
 */
export function makeCrowd(n, o = {}, C) {
  const D = C.crowdData; n = Math.max(0, n | 0);
  const root = new THREE.Group(); root.name = 'crowd'; root.userData.character = true;
  if (!D || !n) return { object: root, count: n, set() {}, update() {}, dispose() { root.removeFromParent(); } };
  const key = [o.style, o.kind, o.type].find(k => STYLES[k] || ALIAS[k]) || 'city', st = STYLES[key] || STYLES[ALIAS[key]];
  const r = rng((o.seed ?? 7) + n);
  let vars = (o.variants || st.v).filter(v => D.v[v]);
  if (o.variants && vars.length === 1 && n >= 8 && !o.exact && st.vary && KIN[vars[0]]) vars = KIN[vars[0]].filter(v => D.v[v]);
  // every silhouette is a draw call, so smaller crowds and lower tiers use fewer
  const most = Math.min([6, 10, 14, 99, 99][C.detail ?? 3] ?? 99, Math.max(6, Math.ceil(n / 3)));
  if (!o.variants && new Set(vars).size > most) { const d = dealer(r, [...new Set(vars)]), keep = new Set(Array.from({ length: most }, d)); vars = vars.filter(v => keep.has(v)); }
  const base = CLIPS.includes(o.anim) ? o.anim : st.anim;
  const people = [], groups = {}, deal = dealer(r, vars);
  for (let i = 0; i < n; i++) {
    const v = deal(), g = groups[v] ||= { v, list: [] };
    let clip = base; if (clip === 'dance' && r() < 0.35) clip = 'dance2';
    const p = { i, g, k: g.list.length, x: 0, y: -1000, z: 0, yaw: 0, s: 0.93 + r() * 0.12, w: 0.92 + r() * 0.16, ph: r(), gait: GAIT[v] ?? [1, 1, 6, 6, 7][Math.floor(r() * 5)], clip: CLIPS.indexOf(clip), rate: 0.85 + r() * 0.3, fixed: false, moved: 0, vis: true, auto: !o.anim && base === 'walk' };
    g.list.push(p); people.push(p);
  }
  const shared = { uSkin: { value: cols(SKINS, 6) }, uHair: { value: cols(st.hair || HAIRS, 8) }, uAcc: { value: cols(st.acc, 4) }, uTie: { value: cols(st.tie, 6) }, uBag: { value: cols(BAGS, 6) }, uSoft: { value: cols(SOFT, 8) } };
  const fin = C.tex ? finishLevel(C.detail ?? 3, !!C.q?.handheld) : 0;
  if (fin) shared.tMarks = marksLayer(C.tex, C.detail ?? 3);
  const c = new THREE.Color(), G = Object.values(groups), decks = new Map();
  const next = l => { if (!decks.has(l)) decks.set(l, dealer(r, l)); return decks.get(l)(); };
  for (const g of G) {
    const d = D.v[g.v], m = g.list.length, geo = new THREE.BufferGeometry();
    for (const a in d.g.attributes) geo.setAttribute(a, d.g.attributes[a]); geo.setIndex(d.g.index);
    g.anim = new THREE.InstancedBufferAttribute(new Float32Array(m * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const top = new Float32Array(m * 3), legs = new Float32Array(m * 3), look = new Float32Array(m * 4);
    for (let i = 0; i < m; i++) {
      const v = g.v, coat = v.startsWith('coat'), shirt = /^(shirt|blouse|vest)/.test(v), suited = v.startsWith('suit'), soft = /^(knit|dress|blouse)/.test(v);
      const t = next(o.colors || (coat && st.coat) || (soft && st.soft) || (shirt && st.shirt) || st.top); c.set(t).multiplyScalar(0.85 + r() * 0.3).toArray(top, i * 3);
      if (v.startsWith('dress') || (suited && r() < st.match)) c.multiplyScalar(0.9).toArray(legs, i * 3); else c.set(next(st.legs)).toArray(legs, i * 3);
      const sk = Math.floor(r() * 6); look.set([sk, sk === 4 || sk === 2 ? (r() < 0.8 ? 0 : 4) : Math.floor(r() * 8), Math.floor(r() * 144), st.gloss ? (r() < 0.6 ? 0.8 : 0.3) : r() * 0.15], i * 4);
    }
    geo.setAttribute('iAnim', g.anim); geo.setAttribute('iTop', new THREE.InstancedBufferAttribute(top, 3)); geo.setAttribute('iLegs', new THREE.InstancedBufferAttribute(legs, 3)); geo.setAttribute('iLook', new THREE.InstancedBufferAttribute(look, 4));
    d.users = (d.users || 0) + 1; const U = { ...shared, tAnim: { value: d.anim }, uVary: { value: new THREE.Vector2(st.vary && !o.exact && /_f/.test(g.v) ? (/^(dress|knit)/.test(g.v) ? 2 : 1) : 0, g.v.startsWith('dress') ? 1 : 0) } };
    if (g.v === 'vest_m') U.uAcc = { value: cols(['#23262b', '#2e3238', '#3a332c', '#222a3a'], 4) };
    U.uCloth = { value: new THREE.Vector4(...clothOf(g.v)) };
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), U, true, fin);
    const mesh = g.mesh = new THREE.InstancedMesh(geo, mat, m); mesh.frustumCulled = false;
    mesh.castShadow = o.shadow ?? (C.detail >= 2); mesh.receiveShadow = true;
    mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, false);
    mesh.userData.noAO = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
  }
  // optional self-driven placement
  const lanes = o.lanes, area = o.area;
  if (lanes?.length || area) for (const p of people) {
    p.y = o.y ?? 0;
    if (lanes?.length) {
      const L = lanes[p.i % lanes.length], dx = L.b[0] - L.a[0], dz = L.b[2] - L.a[2], len = Math.hypot(dx, dz) || 1;
      p.L = { L, len, ux: dx / len, uz: dz / len, s: r() * len, off: (r() - 0.5) * (L.w || 2), dir: r() < 0.5 ? 1 : -1, v: L.still ? 0 : (o.speed || 1.3) * (0.8 + r() * 0.4) };
      p.yaw = L.still ? (L.yaw ?? r() * TAU) : 0; place(p);
    } else { p.x = area[0] + r() * (area[2] - area[0]); p.z = area[1] + r() * (area[3] - area[1]); p.yaw = o.face ? Math.atan2(o.face[0] - p.x, o.face[o.face.length - 1] - p.z) + (r() - 0.5) : r() * TAU; }
  }
  function place(p) { const l = p.L, A = l.L.a, B = l.L.b, u = l.s / l.len; p.x = A[0] + l.ux * l.s - l.uz * l.off; p.z = A[2] + l.uz * l.s + l.ux * l.off; p.y = A[1] + (B[1] - A[1]) * u; if (l.v) p.yaw = Math.atan2(l.ux * l.dir, l.uz * l.dir); }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const write = p => {
    const s = p.vis ? p.s : 0; m4.compose(v3.set(p.x, p.y, p.z), q.setFromAxisAngle(Y, p.yaw), s3.set(s * p.w, s, s * p.w));
    p.g.mesh.setMatrixAt(p.k, m4); p.g.anim.setXY(p.k, p.ph - Math.floor(p.ph), p.clip === 1 ? p.gait : p.clip);
  };
  const flush = () => { for (const p of people) write(p); for (const g of G) { g.mesh.instanceMatrix.needsUpdate = true; g.anim.needsUpdate = true; } };
  flush();
  const api = {
    object: root, count: n, speed: 1, frozen: false,
    /** Place person i. phase (radians, one stride cycle per 2π) is optional; without it the cycle follows distance moved. */
    set(i, pos, yaw = 0, phase) {
      const p = people[i]; if (!p) return;
      const x = pos.x ?? pos[0], y = pos.y ?? pos[1], z = pos.z ?? pos[2];
      if (p.y > -999) { const d = Math.hypot(x - p.x, z - p.z); if (d < 2) p.moved += d; }
      p.x = x; p.y = y; p.z = z; p.yaw = yaw; p.L = null;
      if (phase !== undefined && phase !== null) { p.ph = phase / TAU; p.fixed = true; }
      if (!api.ticked) { write(p); p.g.mesh.instanceMatrix.needsUpdate = true; p.g.anim.needsUpdate = true; }
    },
    /** Change one person's (or everyone's, i < 0) cycle. */
    anim(i, clip) { const c = CLIPS.indexOf(clip); if (c < 0) return; for (const p of i < 0 ? people : [people[i]]) if (p) { p.clip = c; p.auto = false; p.forced = true; } },
    show(i, on = true) { const p = people[i]; if (p) { p.vis = on; write(p); p.g.mesh.instanceMatrix.needsUpdate = true; } },
    get(i) { const p = people[i]; return p && [p.x, p.y, p.z, p.yaw]; },
    update(dt = 0) {
      api.ticked = true;
      if (api.frozen) dt = 0;
      for (const p of people) {
        if (p.L && p.L.v && dt > 0) { const l = p.L, d = l.v * api.speed * dt; l.s += d * l.dir; if (l.s > l.len) l.s -= l.len; if (l.s < 0) l.s += l.len; place(p); p.moved += d; }
        if (dt > 0) {
          p.vel = (p.vel || 0) + (p.moved / dt - (p.vel || 0)) * Math.min(1, dt * 6);
          if (p.auto) p.clip = p.fixed ? 1 : p.vel > 3 ? 2 : p.vel > 0.25 ? 1 : 0;
          if (!p.fixed) {
            const name = CLIPS[p.clip];
            if ((name === 'walk' || name === 'run') && p.vel > 0.25) p.ph += p.moved / ((name === 'run' ? 2.6 : 1.45) * p.s);
            else p.ph += dt * (RATE[name] ?? RATE.walk) * p.rate;
          }
          p.moved = 0;
        }
      }
      flush();
    },
    dispose() { root.removeFromParent(); if (api.gone) return; api.gone = true; for (const g of G) { g.mesh.material.dispose(); g.mesh.customDepthMaterial.dispose(); g.mesh.dispose(); g.mesh.geometry.dispose(); const d = D.v[g.v]; if (--d.users <= 0 && d._anim) { d._anim.dispose(); d._anim = null; } } },
  };
  return api;
}
