// Skinned people on a shared 26-bone rig, driven by motion capture.
// Model space: +y up, facing +z, left hand at +x.
import * as THREE from 'three';
import { env, BOUNCE } from './relief.js';
import { loadPack, loadTex, useTex } from './assets.js';
import { atmos, shared, FINITE_GLSL } from './atmos.js';
import { lib } from './materials.js';
import { KIT } from './kit.js';
import { beardGeometry, strandTex, BEARD_GLSL } from './beard.js';
import { PATTERN_GLSL } from './beast.js';
import { clamp, lerp, damp, smooth } from '../../core/util.js';

export const LIB = { clips: null, B: {}, bones: [], par: [], bodies: {} };
let NB = 26, UPPER, ARMR, ARML, TMP, TMP2;

export async function loadClips() {
  if (LIB.clips) return;
  const pk = await loadPack('anim.bin'), { bones, par, clips } = pk.meta;
  NB = bones.length; LIB.bones = bones; LIB.par = par; LIB.B = Object.fromEntries(bones.map((b, i) => [b, i]));
  LIB.q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767); LIB.h = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
  UPPER = Float32Array.from(bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.6 : 1));
  ARMR = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)R$/.test(b) ? 1 : 0));
  ARML = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)L$/.test(b) ? 1 : 0));
  TMP = newPose(); TMP2 = newPose();
  LIB.clips = clips;
}

export async function loadBody(name) {
  if (LIB.bodies[name]) { for (const s of ['', '_n', '_m']) useTex(`cast/${name}${s}.webp`); return LIB.bodies[name]; }
  const [, pk, map, nrm, mask] = await Promise.all([loadClips(), loadPack(`cast/${name}.bin`), loadTex(`cast/${name}.webp`, { srgb: true }), loadTex(`cast/${name}_n.webp`), loadTex(`cast/${name}_m.webp`)]);
  if (LIB.bodies[name]) return LIB.bodies[name];
  const m = pk.meta, raw = pk.u8(m.v), n = m.n, dv = new DataView(raw.buffer);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), J = new Uint8Array(n * 4), W = new Float32Array(n * 4), part = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = i * 24;
    for (let a = 0; a < 3; a++) { P[i * 3 + a] = dv.getInt16(o + a * 2, true) / 32767 * m.sc; N[i * 3 + a] = dv.getInt8(o + 8 + a) / 127; }
    part[i * 3] = dv.getInt16(o + 6, true); part[i * 3 + 1] = dv.getInt8(o + 11) / 127; part[i * 3 + 2] = -1;
    UV[i * 2] = dv.getUint16(o + 12, true) / 65535; UV[i * 2 + 1] = dv.getUint16(o + 14, true) / 65535;
    for (let a = 0; a < 4; a++) { J[i * 4 + a] = raw[o + 16 + a]; W[i * 4 + a] = raw[o + 20 + a] / 255; }
  }
  // Facial shapes live in a small float texture, one row per shape.
  const mv = pk.u16(m.mv), K = pk.i8(m.k), ns = m.shapes.length, fw = Math.max(1, mv.length);
  const fd = new Float32Array(fw * ns * 4);
  for (let s = 0; s < ns; s++) for (let i = 0; i < mv.length; i++) for (let a = 0; a < 3; a++) fd[(s * fw + i) * 4 + a] = K[(s * mv.length + i) * 3 + a] / 127 * m.ks;
  mv.forEach((v, i) => { part[v * 3 + 2] = i; });
  const face = new THREE.DataTexture(fd, fw, ns, THREE.RGBAFormat, THREE.FloatType); face.needsUpdate = true;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); g.setAttribute('aPart', new THREE.BufferAttribute(part, 3));
  g.setIndex(new THREE.BufferAttribute(pk.u16(m.i), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2);
  const Jm = m.J; let top = 0; for (let i = 1; i < n * 3; i += 3) top = Math.max(top, P[i]);
  return LIB.bodies[name] = { name, g, map, nrm, mask, face, shapes: m.shapes, fit: m.fit, J: Jm, leg: Jm[1], female: !!m.f, eye: m.eye, mouth: m.mouth, top, P, cut: m.cut, gear: {} };
}

// ---------------------------------------------------------------- dressing shader
// slots: 0 top, 1 legs, 2 boots, 3 forearms, 4 hands, 5 hair, 6 upper arms, 7 skin
// pattern: 0 cloth, 1 plate, 2 scales, 3 leather bands, 4 mail, 5 lamellar, 6 tech lines, 7 wraps, 8 hide/scales skin
const LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  `reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  if (gSkin > 0.01) { float nl = dot(geometryNormal, directLight.direction); float wrap = saturate((nl + 0.45) / 1.45);
    float thru = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * 0.3))), 4.0);
    reflectedLight.directDiffuse += (max(vec3(wrap * wrap) - dotNL, 0.0) * 0.55 + thru * 0.12) * vec3(1.0, 0.42, 0.22) * directLight.color * material.diffuseColor * gSkin; }`);
const FINISH = BOUNCE + `{
  float fr = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
  vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
  float side = saturate(dot(wn, uRimDir) * 0.6 + 0.5);
  reflectedLight.indirectDiffuse += uRim * (fr * fr * fr) * side * (0.3 + diffuseColor.rgb * 1.4);
  reflectedLight.indirectDiffuse += uKey * material.diffuseColor * saturate(dot(geometryNormal, normalize(vec3(-0.5, 0.6, 0.65))) * 0.7 + 0.3);
  reflectedLight.directDiffuse += uFlash.rgb * uFlash.a * (0.25 + fr * 1.5);
  reflectedLight.directDiffuse += uAura.rgb * uAura.a * (fr * fr * 1.6);
}`;
const COMMON = `uniform vec3 uRim, uRimDir, uKey; uniform vec4 uFlash, uAura; uniform float uFade, uTime; float gSkin = 0.0; uniform vec3 uBounce, uBounceDir;
${FINITE_GLSL}
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
const SAFE = `float faceDirection = gl_FrontFacing ? 1.0 : -1.0; vec3 normal = dot(vNormal, vNormal) > 1e-10 ? normalize(vNormal) : vec3(0.0, 0.0, 1.0);
#ifdef DOUBLE_SIDED
normal *= faceDirection;
#endif
vec3 nonPerturbedNormal = normal;`;

function actorUniforms() { return { uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uAura: { value: new THREE.Vector4() }, uFade: { value: 0 }, uShape: { value: new Float32Array(12) } }; }

const NSHAPE = 12;
// Whole-body coverings painted over the scanned mesh: look.hide = [kind, colourA, colourB]
const HIDES = { hero: 1, droid: 2, flesh: 3, fur: 4, stone: 5, scales: 6 };
const HIDE_GLSL = `uniform vec4 uHideA, uHideB; uniform float uHideS;
${PATTERN_GLSL}
// returns colour; sets roughness, metalness, glow and bump through the globals below
float hR = 0.6, hM = 0.0, hH = 0.5, hE = 0.0;
vec3 hide(vec3 o, bool limb, bool head) {
  int k = int(uHideA.w + 0.5); vec3 A = uHideA.rgb, B = uHideB.rgb; float ax = abs(o.x), sh = uArm.w / (uBody.x / 0.9);
  vec2 q = limb ? vec2(atan(o.y - sh, o.z) * 0.07, ax) : vec2(atan(o.x, o.z) * 0.17, o.y);
  float n = texture2D(tNoise, (o.xy + o.z) * 2.3).r;
  if (k == 1) { // a giant of light: silver, swept with red
    float m;
    if (head) m = 0.0;
    else if (limb) m = step(0.1, sin((ax - 0.2) * 11.0 + (o.y - sh) * 25.0)) * step(ax, 0.66) * step(0.22, ax);
    else if (o.y < 0.92) { float lx = ax - uBody.z / (uBody.x / 0.9); m = step(-0.01 + 0.035 * sin(o.y * 8.0), lx) * step(0.1, o.y); }
    else { float w = 0.03 + 0.07 * smoothstep(0.95, 1.4, o.y); m = step(w, ax) * step(o.y, sh + 0.1) + step(abs(ax - w * 0.5), 0.014) * step(1.0, o.y) * step(o.y, 1.25); }
    hR = 0.35; hM = mix(0.5, 0.2, min(m, 1.0)); hH = 0.5 + min(m, 1.0) * 0.3;
    return mix(A, B, min(m, 1.0));
  }
  if (k == 2) { // plated android
    vec4 p = pattern(2, q * 9.0); float band = limb ? step(0.5, ax) * step(ax, 0.7) : step(abs(ax), 0.07 + 0.05 * sin(o.y * 5.0)) * step(0.95, o.y);
    float joint = limb ? smoothstep(0.03, 0.02, abs(ax - 0.5)) : smoothstep(0.03, 0.02, abs(o.y - 0.52)) + smoothstep(0.05, 0.04, abs(o.y - 1.08));
    hR = 0.3 + p.z; hM = 0.8; hH = p.x - joint; hE = smoothstep(0.006, 0.002, abs(o.y - 1.08)) * (limb ? 0.0 : 1.0);
    return mix(mix(A, B, band) * p.y, vec3(0.03), clamp(joint, 0.0, 1.0));
  }
  if (k == 3) { // rough hide over a loincloth
    vec4 p = pattern(7, q * 5.0); float cloth = limb ? 0.0 : step(0.72 + 0.05 * n, o.y) * step(o.y, 1.02);
    float strap = limb ? 0.0 : step(abs(o.x * 0.8 + (o.y - 1.25)), 0.035) * step(1.0, o.y);
    float wrap = limb ? step(0.6, ax) * step(ax, 0.72) : step(o.y, 0.3) * step(0.1, o.y);
    float c = max(max(cloth, strap), wrap); vec4 f = pattern(6, q * 6.0);
    hR = mix(0.6 + p.z, 0.85, c); hH = mix(p.x, f.x + 0.5, c);
    return mix(A * p.y * (0.75 + 0.5 * n), B * f.y, c);
  }
  if (k == 4) { // fur
    vec4 p = pattern(3, q * 4.0); float cloth = limb ? 0.0 : step(0.7 + 0.05 * n, o.y) * step(o.y, 1.0);
    hR = 0.9; hH = p.x; return mix(A * p.y * (0.8 + 0.4 * n), B * (0.7 + 0.5 * n), cloth);
  }
  if (k == 5) { // living stone with glowing seams
    vec3 c = cells(q * 9.0 + n); float seam = smoothstep(0.05, 0.0, c.y); float g = texture2D(tNoise, q * 7.0).g;
    hR = 0.9; hH = smoothstep(0.0, 0.2, c.y) + g * 0.5; hE = seam * smoothstep(0.45, 0.6, n) * 0.8;
    return A * (0.6 + 0.5 * c.z + 0.4 * (g - 0.5)) * (1.0 - seam * 0.6);
  }
  vec4 p = pattern(1, q * 7.0); float cloth = limb ? 0.0 : step(0.6, o.y) * step(o.y, 1.0); // scales
  hR = mix(0.45 + p.z, 0.8, cloth); hH = p.x; return mix(A * p.y, B * (0.7 + 0.5 * n), cloth);
}`;
function bodyMaterial(b, look, U) {
  const mat = new THREE.MeshStandardMaterial({ map: b.map, normalMap: b.nrm, roughness: 1, alphaTest: 0.45, side: THREE.DoubleSide });
  const hide = look.hide && HIDES[look.hide[0]];
  const col = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)), prm = Array.from({ length: 8 }, () => new THREE.Vector4(0.7, 0, 0, 0));
  const names = ['top', 'legs', 'boots', 'arms', 'hands', 'hair', 'sleeves', 'skin'];
  names.forEach((k, i) => {
    const d = look.dress?.[k]; if (!d) return;
    const [c, pat = 0, rough = pat === 1 ? 0.3 : pat === 2 || pat === 4 ? 0.4 : pat === 5 ? 0.35 : 0.75, metal = [1, 2, 4].includes(pat) ? 0.9 : 0, amt = 1] = Array.isArray(d) ? d : [d];
    const cc = new THREE.Color(c); col[i].set(cc.r, cc.g, cc.b, amt); prm[i].set(rough, metal, pat, look.glow && (pat === 6 || pat === 5) ? 1 : 0);
  });
  const g = new THREE.Color(look.glow || '#000000'), J = b.J, trim = new THREE.Color(look.trim || '#000000');
  const u = {
    ...U, uCol: { value: col }, uPrm: { value: prm }, uGlowC: { value: g }, uTrim: { value: new THREE.Vector4(trim.r, trim.g, trim.b, look.trim ? 1 : 0) },
    uMark: { value: new THREE.Vector4(b.eye[0], b.eye[1], b.eye[2], look.mark ? 1 : 0) }, uCover: { value: look.cover || 0 },
    uArm: { value: new THREE.Vector4(J[7 * 3], J[8 * 3], J[9 * 3], J[7 * 3 + 1]) }, uBody: { value: new THREE.Vector4(b.leg, J[7 * 3 + 2], J[18 * 3], J[4 * 3 + 1]) },
    uBeard: { value: (() => { const c = new THREE.Color(look.beard || '#000'); return new THREE.Vector4(c.r, c.g, c.b, look.beard ? 1 : 0); })() }, uMouth: { value: new THREE.Vector3(b.mouth[1], b.mouth[2], b.eye[0] / 0.032) },
    ...(hide ? { uHideA: { value: new THREE.Vector4(...new THREE.Color(look.hide[1]).toArray(), hide) }, uHideB: { value: new THREE.Vector4(...new THREE.Color(look.hide[2]).toArray(), look.mask ? 1 : 0) }, uBulk: { value: look.bulk || 0 }, uHideS: { value: look.h || 1 } } : {}),
    tMask: { value: b.mask }, uEmblem: { value: { star: 1, invader: 2 }[look.emblem] || 0 }, tFace: { value: b.face },
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, shared, atmos, env, { tNoise: { value: lib.noise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aPart; varying vec2 vPart; varying vec3 vObj; uniform highp sampler2D tFace; uniform float uShape[${NSHAPE}];${hide ? `\nuniform float uBulk; const float uArmX = ${J[9 * 3].toFixed(4)};` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vPart = aPart.xy; vObj = position;
${hide ? 'if (aPart.x < 0.5) transformed += objectNormal * uBulk * (aPart.y > 0.5 ? 1.0 - smoothstep(uArmX - 0.12, uArmX, abs(position.x)) : smoothstep(0.05, 0.3, position.y));' : ''}
if (aPart.z >= 0.0) for (int i = 0; i < ${NSHAPE}; i++) if (uShape[i] != 0.0) transformed += texelFetch(tFace, ivec2(int(aPart.z + 0.5), i), 0).xyz * uShape[i];`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}
varying vec2 vPart; varying vec3 vObj; uniform vec4 uCol[8], uPrm[8], uMark, uArm, uBody, uTrim, uBeard; uniform vec3 uGlowC, uMouth; uniform float uCover, uEmblem; uniform sampler2D tNoise, tMask;
float hsh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }${BEARD_GLSL}${hide ? HIDE_GLSL : ''}`)
      .replace('#include <lights_physical_pars_fragment>', LIGHT)
      .replace('#include <map_fragment>', `#include <map_fragment>
if (uFade > 0.0 && ign(gl_FragCoord.xy) < uFade) discard;
vec3 base = diffuseColor.rgb; vec3 mk = texture2D(tMask, vMapUv).rgb;
float kb = uBody.x / 0.9; vec3 o = vObj / kb; float det = (mk.b - 0.5) * 2.0;
int part = int(vPart.x + 0.5); int sl = 0; float skinW = mk.r, hairW = 0.0; bool limb = false;
if (part == 2) { hairW = mk.g; skinW = 0.0; }
else if (part == 1) hairW = mk.g;
else if (vPart.y > 0.5) { limb = true; float ax = abs(vObj.x); sl = ax > uArm.z - 0.005 ? 4 : ax > uArm.y ? 3 : 6; }
else sl = mk.g > 0.5 ? (o.y < 0.36 ? 2 : 1) : 0;
float clothW = part > 0 ? 0.0 : clamp(1.0 - skinW - hairW, 0.0, 1.0);
vec4 dc = uCol[sl], dp = uPrm[sl];
float amt = dc.a * (clothW + (part == 0 ? skinW * uCover : 0.0));
float covered = part == 0 ? skinW * uCover * dc.a : 0.0;
gSkin = max(skinW - covered, 0.0);
float gR = -1.0, gM = 0.0, gFlat = 0.0; vec3 gE = vec3(0.0); vec3 outc = base;
if (amt > 0.001) {
  float shade = mix(1.0 + det * 0.9, 1.0, covered * 0.8);
  vec3 c = dc.rgb * shade; int pat = int(dp.z + 0.5); gR = dp.x; gM = dp.y;
  vec2 q;
  if (limb) q = vec2(atan(vObj.y - uArm.w, vObj.z - uBody.y) * 0.06, abs(o.x));
  else if (o.y < 0.85 && sl != 0) q = vec2(atan(abs(vObj.x) - uBody.z, vObj.z) * 0.08, o.y);
  else q = vec2(atan(vObj.x, vObj.z - uBody.y) * 0.16, o.y);
  float nz = texture2D(tNoise, q * 3.0).g, fine = texture2D(tNoise, q * 23.0).g;
  float fold = 0.75 + 0.25 * shade;
  if (pat == 1) { float seam = smoothstep(0.0, 0.08, abs(fract(q.y * 9.0) - 0.5) * 2.0); c = dc.rgb * (0.8 + 0.3 * nz) * mix(0.4, 1.0, seam) * fold; gR += (nz - 0.5) * 0.2; gFlat = max(gFlat, 0.6); }
  else if (pat == 2 || pat == 8) { vec2 s = q * (pat == 2 ? 46.0 : 60.0); s.x += 0.5 * mod(floor(s.y), 2.0); vec2 f = fract(s) - vec2(0.5, 0.0); float sc = smoothstep(0.8, 0.4, length(f * vec2(1.3, 0.8)));
    c = dc.rgb * (0.45 + 0.65 * sc) * (0.88 + 0.24 * hsh(floor(s))) * fold; gR += (1.0 - sc) * 0.25; gFlat = max(gFlat, 0.4); }
  else if (pat == 3) { float band = smoothstep(0.0, 0.1, fract(q.y * 14.0)) * smoothstep(1.0, 0.94, fract(q.y * 14.0)); vec2 st = fract(q * vec2(14.0, 14.0)) - 0.5; float stud = smoothstep(0.12, 0.08, length(st));
    c = dc.rgb * (0.6 + 0.45 * band) * (0.85 + 0.3 * nz) * (0.9 + 0.2 * fine) * fold; c = mix(c, vec3(0.5, 0.38, 0.22), stud * 0.8); gM = max(gM, stud * 0.8); gR = mix(0.55, 0.35, stud); }
  else if (pat == 4) { vec2 s = q * 150.0; s.x += 0.5 * mod(floor(s.y), 2.0); float ring = smoothstep(0.25, 0.05, abs(length(fract(s) - 0.5) - 0.3)); c = dc.rgb * (0.35 + 0.8 * ring) * fold; }
  else if (pat == 5) { vec2 s = q * vec2(40.0, 18.0); float row = fract(s.y), lace = smoothstep(0.75, 0.85, fract(s.x)) * step(0.5, row); c = dc.rgb * (0.55 + 0.55 * smoothstep(0.0, 0.35, row)); c = mix(c, uGlowC, lace * 0.6); }
  else if (pat == 6) { float seam = smoothstep(0.02, 0.07, abs(fract(q.y * 7.0 + step(0.0, q.x) * 0.3) - 0.5)); float line = smoothstep(0.008, 0.003, abs(abs(o.x) - 0.11)) * step(0.0, vObj.z);
    if (limb) line = smoothstep(0.008, 0.003, abs(vObj.z - uBody.y)) * step(uArm.w, vObj.y); else if (o.y < 0.85) line = smoothstep(0.008, 0.003, abs(vObj.z)) * step(uBody.z, abs(vObj.x));
    c = dc.rgb * (0.8 + 0.3 * nz) * (0.92 + 0.16 * fine) * mix(0.55, 1.0, seam) * fold; gE = uGlowC * line * 2.2 * dp.w * amt; gR = min(gR, 0.5); }
  else if (pat == 7) { float w = fract(q.y * 22.0 + q.x * 6.0 + nz); c = dc.rgb * (0.6 + 0.5 * smoothstep(0.0, 0.4, w)) * (0.75 + 0.45 * nz); }
  else if (pat == 9) { vec2 f = fract(q * 14.0); float chk = step(0.5, f.x) + step(0.5, f.y); float ln = step(abs(f.x - 0.25), 0.04) + step(abs(f.y - 0.25), 0.04); c = (dc.rgb * (1.0 - 0.28 * chk) + vec3(0.05, 0.06, 0.03) * min(ln, 1.0)) * shade; }
  else if (pat == 10) { float tw = texture2D(tNoise, q * 40.0).g; c = dc.rgb * (0.8 + 0.4 * tw) * shade; }
  else c *= 0.94 + 0.12 * fine;
  if (uTrim.a > 0.0 && part == 0) { // piping at cuffs, collar and down the front
    float ax = abs(vObj.x); float tr = limb ? step(abs(ax - (uArm.z - 0.03)), 0.012) : step(abs(o.x), 0.012) * step(0.0, vObj.z - uBody.y) * step(0.95, o.y) + step(abs(o.y - 0.36), 0.012);
    c = mix(c, uTrim.rgb * fold, min(tr, 1.0)); }
  if (uEmblem > 0.5 && sl == 0 && vObj.z > uBody.y) { // printed on the chest
    vec2 e = (o.xy - vec2(0.0, (uArm.w / kb) - 0.1)) / 0.055;
    if (uEmblem < 1.5) { float r = length(e), a = atan(e.x, e.y); float k5 = abs(mod(a, 1.2566) - 0.6283) / 0.6283;
      float star = step(r, mix(0.36, 0.85, k5 * k5)) + step(abs(r - 0.95), 0.07); c = mix(c, vec3(0.45, 0.05, 0.04) * fold * (0.7 + 0.5 * fine), min(star, 1.0) * 0.9); }
    else { vec2 g = floor(e * vec2(5.5, 5.5) + vec2(5.5, 4.0)); if (g.x >= 0.0 && g.x < 11.0 && g.y >= 0.0 && g.y < 8.0) {
      int row = int(g.y); int bits = row == 7 ? 0x104 : row == 6 ? 0x88 : row == 5 ? 0x1fc : row == 4 ? 0x376 : row == 3 ? 0x7ff : row == 2 ? 0x5fd : row == 1 ? 0x505 : 0xd8;
      if (((bits >> int(g.x)) & 1) == 1) c = vec3(0.6) * fold; } }
  }
  outc = mix(base, c, amt);
  gR = mix(0.7, gR, amt); gM *= amt; gFlat *= amt;
}
vec4 sk = uCol[7];
if (sk.a > 0.0 && gSkin > 0.001) { vec3 c = sk.rgb * (1.0 + det * 1.1); outc = mix(outc, c, sk.a * gSkin); }
vec4 hc = uCol[5];
if (hc.a > 0.0 && hairW > 0.001) { vec3 c = hc.rgb * clamp(1.0 + det * 1.3, 0.25, 2.2); outc = mix(outc, c, hc.a * hairW); }
if (uMark.w > 0.5 && part == 1) { // port-wine stain over most of the left side of the face
  vec3 e = vObj - uMark.xyz; vec2 uv = vec2(e.x - e.z * 0.6, e.y);
  float n = texture2D(tNoise, uv * 3.1 + 0.3).r, n2 = texture2D(tNoise, uv * 11.0).g, n3 = texture2D(tNoise, uv * 29.0).b;
  float d = length((e.xy - vec2(0.01, -0.016)) * vec2(1.15, 0.82)) + (n - 0.5) * 0.07 + (n2 - 0.5) * 0.03 + (n3 - 0.5) * 0.012;
  float edge = smoothstep(-0.03, -0.018, e.x + e.y * 0.12 + (n - 0.5) * 0.04 + (n2 - 0.5) * 0.016);
  float m = smoothstep(0.086, 0.072, d) * smoothstep(-0.1, -0.07, e.z) * edge * skinW;
  outc = mix(outc, outc * vec3(0.74, 0.38, 0.5), m * clamp(0.78 + 0.6 * (n2 - 0.5) + 0.3 * (n3 - 0.5), 0.0, 1.0)); }
if (uBeard.a > 0.0 && part == 1) { // beard grown on the skin so it moves with the jaw
  float k = uMouth.z; vec3 e = vec3(vObj.x, vObj.y - uMouth.x, vObj.z - uMark.z) / k;
  float az = atan(abs(e.x), e.z + 0.09), s = az * 0.11;
  float st = texture2D(tNoise, vec2(s * 70.0 + sign(e.x) * 0.3, e.y * 9.0)).g, st2 = texture2D(tNoise, vec2(s * 160.0, e.y * 22.0)).r, cl = texture2D(tNoise, vec2(s * 14.0, e.y * 12.0)).b;
  float top = beardTop(az), bot = beardBot(az);
  float j = (st - 0.5) * 0.014 + (cl - 0.5) * 0.01;
  float m = smoothstep(top + 0.005, top - 0.01, e.y + j) * smoothstep(bot - 0.01, bot + 0.012, e.y + j) * smoothstep(1.36, 1.22, az);
  m *= smoothstep(0.85, 1.25, length(vec2(e.x / 0.025, (e.y + 0.001) / 0.0085)) + (st2 - 0.5) * 0.3);
  m *= clamp(skinW + hairW, 0.0, 1.0);
  vec3 c = uBeard.rgb * (0.4 + 0.5 * st + 0.4 * (st2 - 0.5)) * clamp(1.0 + det * 0.6, 0.6, 1.4);
  outc = mix(outc, c, m * 0.93); gSkin *= 1.0 - m; if (m > 0.3) gR = 0.85; }
${hide ? `if (part == 2 || (part == 1 && uHideB.w > 0.5)) discard;
outc = hide(o, limb, part == 1) * clamp(1.0 + det * 0.2, 0.8, 1.2); gR = hR; gM = hM; gE = uGlowC * hE * 2.5; gSkin = uHideA.w == 3.0 ? 0.8 : uHideA.w == 6.0 || uHideA.w == 4.0 ? 0.35 : 0.0; gFlat = 1.0; diffuseColor.a = 1.0;` : ''}
diffuseColor.rgb = outc;`)
      .replace('#include <roughnessmap_fragment>', 'vec3 nt = texture2D(normalMap, vNormalMapUv).xyz; float roughnessFactor = gR < 0.0 ? clamp(nt.b, 0.3, 0.95) : clamp(gR, 0.1, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace('#include <normal_fragment_begin>', SAFE + '\nmat3 tbn = getTangentFrame(-vViewPosition, normal, vNormalMapUv); tbn[0] *= -1.0; tbn[1] *= -1.0;')
      .replace('#include <normal_fragment_maps>', `{ vec3 mn = vec3((nt.xy * 2.0 - 1.0) * 0.8 * (1.0 - gFlat), 1.0); vec3 pn = tbn * mn; if (dot(pn, pn) > 1e-8) normal = normalize(pn); }
${hide ? `{ vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition); float h = hH * 0.004 * uHideS; vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx); float dt_ = dot(dpdx, r1);
  vec3 gr = sign(dt_) * (dFdx(h) * r1 + dFdy(h) * r2); vec3 pn = abs(dt_) * normal - gr; if (dot(pn, pn) > 1e-30) normal = normalize(pn); }` : ''}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = gE;')
      .replace('#include <aomap_fragment>', FINISH)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, diffuseColor.rgb * 0.3);');
  };
  mat.customProgramCacheKey = () => (hide ? 'rpo-hide' + b.name : 'rpo-body');
  return mat;
}

function beardMaterial(b, look, U) {
  const mat = new THREE.MeshStandardMaterial({ map: strandTex(), color: new THREE.Color(look.beard), vertexColors: true, roughness: 0.8, alphaTest: 0.4, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, shared, atmos, env, { tFace: { value: b.face } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float aFace; uniform highp sampler2D tFace; uniform float uShape[${NSHAPE}];`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nif (aFace >= 0.0) for (int i = 0; i < 10; i++) if (i != 4 && uShape[i] != 0.0) transformed += texelFetch(tFace, ivec2(int(aFace + 0.5), i), 0).xyz * uShape[i];`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <lights_physical_pars_fragment>', LIGHT)
      .replace('#include <map_fragment>', `#include <map_fragment>
if (uFade > 0.0 && ign(gl_FragCoord.xy) < uFade) discard;
{ vec2 tx = vMapUv * 256.0; vec2 dx = dFdx(tx), dy = dFdy(tx); diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)))) * 0.3; }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <aomap_fragment>', FINISH)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, diffuseColor.rgb * 0.3);');
  };
  mat.customProgramCacheKey = () => 'rpo-beard';
  return mat;
}

function gearMaterial(U) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, shared, atmos, env, { tNoise: { value: lib.noise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aPrm; attribute float aKind; varying vec4 vPrm; varying vec3 vObj; varying float vKind;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPrm = aPrm; vObj = position; vKind = aKind;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\nvarying vec4 vPrm; varying vec3 vObj; varying float vKind; uniform sampler2D tNoise;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (uFade > 0.0 && ign(gl_FragCoord.xy) < uFade) discard;
vec2 gq = vObj.xy + vObj.z * vec2(0.7, 0.4);
float nz = texture2D(tNoise, gq * 4.0).g; float kd = floor(vKind + 0.5); float gr = 1.0;
if (kd == 1.0) { // hair strands
  float a = vObj.x + vObj.z * 0.8; float st = texture2D(tNoise, vec2(a * 70.0, vObj.y * 6.0)).g, st2 = texture2D(tNoise, vec2(a * 160.0, vObj.y * 14.0)).r;
  diffuseColor.rgb *= 0.55 + 0.6 * st + 0.5 * (st2 - 0.5); nz = st;
} else if (kd == 2.0) { // woven cloth
  float wv = texture2D(tNoise, gq * 45.0).g; diffuseColor.rgb *= (0.86 + nz * 0.28) * (0.9 + 0.2 * wv);
} else if (kd == 3.0) { // overlapping scales
  vec2 s = vec2(atan(vObj.x, vObj.z) * 0.16, vObj.y) * 46.0; s.x += 0.5 * mod(floor(s.y), 2.0); vec2 f = fract(s) - vec2(0.5, 0.0);
  float sc = smoothstep(0.8, 0.4, length(f * vec2(1.3, 0.8))); diffuseColor.rgb *= 0.45 + 0.7 * sc; gr = 1.0 + (1.0 - sc) * 0.7;
} else if (kd == 4.0) { // plaid
  vec2 s = vec2(atan(vObj.x, vObj.z) * 0.2, vObj.y) * 14.0; vec2 f = fract(s); float c1 = step(0.5, f.x) + step(0.5, f.y), c2 = step(abs(f.x - 0.25), 0.04) + step(abs(f.y - 0.25), 0.04);
  diffuseColor.rgb = diffuseColor.rgb * (1.0 - 0.28 * c1) + vec3(0.05, 0.06, 0.03) * min(c2, 1.0); diffuseColor.rgb *= 0.9 + 0.2 * texture2D(tNoise, gq * 45.0).g;
} else diffuseColor.rgb *= 0.88 + nz * 0.24;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vPrm.x * (0.8 + nz * 0.4) * gr, 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPrm.y;')
      .replace('#include <normal_fragment_begin>', SAFE)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vPrm.z * 6.0;')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vPrm.w; reflectedLight.indirectSpecular *= mix(vPrm.w, 1.0, 0.3); reflectedLight.directDiffuse *= mix(1.0, vPrm.w, 0.5);` + FINISH)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, diffuseColor.rgb * 0.3);');
  };
  mat.customProgramCacheKey = () => 'rpo-gear';
  return mat;
}

// Cross-section lookup in a fit table of rows [t, c1, c2, r1, r2], sampled by fraction along the table.
function section(T, u, out) {
  const n = T.length / 5, x = clamp(u, 0, 1) * (n - 1), i = Math.min(n - 2, x | 0), f = x - i;
  for (let k = 0; k < 5; k++) out[k] = T[i * 5 + k] + (T[i * 5 + 5 + k] - T[i * 5 + k]) * f;
  return out;
}
const _s0 = [0, 0, 0, 0, 0], _s1 = [0, 0, 0, 0, 0];
// Inside the body scale with it; outside keep the clearance.
const wrap = (d, r0, r1, k) => { const a = Math.abs(d), s = d < 0 ? -1 : 1; return s * (a <= r0 ? a / r0 * r1 : r1 + (a - r0) * k); };
function fitAxis(A, B, t, p, q, k, out) {
  const n = A.length, a0 = A[0], a1 = A[n - 5], b0 = B[0], b1 = B[n - 5], u = (t - a0) / (a1 - a0);
  section(A, u, _s0); section(B, u, _s1);
  out[0] = u < 0 ? b0 + (t - a0) * k : u > 1 ? b1 + (t - a1) * k : b0 + u * (b1 - b0);
  out[1] = _s1[1] + wrap(p - _s0[1], _s0[3], _s1[3], k); out[2] = _s1[2] + wrap(q - _s0[2], _s0[4], _s1[4], k);
  return out;
}
const _f = [0, 0, 0];

/** Fit gear modelled on the reference body onto this one and merge it. */
function gearGeometry(b, list, tint) {
  const key = list.join() + JSON.stringify(tint || {});
  if (b.gear[key]) return b.gear[key];
  const R = KIT.__ref, ref = R?.J || b.J, defs = list.map(n => KIT[n]).filter(Boolean);
  const nv = defs.reduce((s, d) => s + d.P.length / 3, 0), ni = defs.reduce((s, d) => s + d.I.length, 0);
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), Q = new Float32Array(nv * 4), J = new Uint8Array(nv * 4), W = new Float32Array(nv * 4), I = new Uint32Array(ni), K = new Float32Array(nv);
  const k = b.leg / ref[1], cols = {}; for (const s in tint || {}) cols[s] = new THREE.Color(tint[s]);
  const hk = R ? b.eye[0] / R.eye[0] : 1;
  let ov = 0, oi = 0;
  for (const d of defs) {
    const n = d.P.length / 3, head = d.head;
    for (let i = 0; i < n; i++) {
      const px = d.P[i * 3], py = d.P[i * 3 + 1], pz = d.P[i * 3 + 2];
      let x = 0, y = 0, z = 0, wt = 0, wa = 0, wl = 0;
      for (let a = 0; a < 4; a++) {
        const j = d.sj[i * 4 + a], w = d.sw[i * 4 + a] / 255; J[(ov + i) * 4 + a] = j; W[(ov + i) * 4 + a] = w; if (!w) continue;
        if (head || !R?.fit) {
          if (head) { x += w * px * hk; y += w * (b.eye[1] + (py - R.eye[1]) * hk); z += w * (b.eye[2] + (pz - R.eye[2]) * hk); }
          else { x += w * (b.J[j * 3] + (px - ref[j * 3]) * k); y += w * (b.J[j * 3 + 1] + (py - ref[j * 3 + 1]) * k); z += w * (b.J[j * 3 + 2] + (pz - ref[j * 3 + 2]) * k); }
          continue;
        }
        const arm = (j >= 7 && j <= 8) || (j >= 13 && j <= 14), leg = j === 18 || j === 19 || j === 22 || j === 23, mode = d.X[i] & 3;
        if (mode === 2 || j === 5 || (j >= 9 && j <= 11) || (j >= 15 && j <= 17) || j === 20 || j === 21 || j >= 24) {
          x += w * (b.J[j * 3] + (px - ref[j * 3]) * k); y += w * (b.J[j * 3 + 1] + (py - ref[j * 3 + 1]) * k); z += w * (b.J[j * 3 + 2] + (pz - ref[j * 3 + 2]) * k);
        } else if (arm) wa += w; else if (leg && mode !== 1) wl += w; else wt += w;
      }
      const sg = px < 0 ? -1 : 1;
      if (wt) { fitAxis(R.fit.t, b.fit.t, py, px, pz, k, _f); x += wt * _f[1]; y += wt * _f[0]; z += wt * _f[2]; }
      if (wa) { fitAxis(R.fit.a, b.fit.a, Math.abs(px), py, pz, k, _f); x += wa * _f[0] * sg; y += wa * _f[1]; z += wa * _f[2]; }
      if (wl) { fitAxis(R.fit.l, b.fit.l, py, Math.abs(px), pz, k, _f); x += wl * _f[1] * sg; y += wl * _f[0]; z += wl * _f[2]; }
      P[(ov + i) * 3] = x; P[(ov + i) * 3 + 1] = y; P[(ov + i) * 3 + 2] = z;
      const c = cols[d.slot[i]];
      if (c) { const t = d.C[i * 3] * 2; C[(ov + i) * 3] = c.r * t; C[(ov + i) * 3 + 1] = c.g * t; C[(ov + i) * 3 + 2] = c.b * t; } else C.set(d.C.subarray(i * 3, i * 3 + 3), (ov + i) * 3);
    }
    N.set(d.N, ov * 3); Q.set(d.Q, ov * 4);
    for (let i = 0; i < n; i++) K[ov + i] = d.X[i] >> 2;
    for (let i = 0; i < d.I.length; i++) I[oi + i] = d.I[i] + ov;
    ov += n; oi += d.I.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('aPrm', new THREE.BufferAttribute(Q, 4)); g.setAttribute('aKind', new THREE.BufferAttribute(K, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.5);
  return b.gear[key] = g;
}

// ---------------------------------------------------------------- poses
const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
const copyPose = (d, s) => { d.q.set(s.q); d.h.set(s.h); };
function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1), x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
function rot(P, b, ax, ay, az, ang) {
  if (!ang) return;
  const s = Math.sin(ang / 2), q = P.q, o = LIB.B[b] * 4, bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx; q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, b, 1, 0, 0, a), ry = (P, b, a) => rot(P, b, 0, 1, 0, a), rz = (P, b, a) => rot(P, b, 0, 0, 1, a);
function setq(P, b, x, y, z) { _e.set(x, y, z, 'YXZ'); _q.setFromEuler(_e); _q.toArray(P.q, LIB.B[b] * 4); }
const _e = new THREE.Euler(), _q = new THREE.Quaternion();
// arm helpers: out (0 hanging, 1.57 level, 3 overhead), fwd (negative swings forward), bend elbow, twist about vertical (+ inward)
const _q2 = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
function arm(P, s, out, fwd, bend, twist = 0) {
  const g = s === 'L' ? 1 : -1;
  _q.setFromAxisAngle(AZ, (out - 1.5708) * g); _q.premultiply(_q2.setFromAxisAngle(AX, fwd)); _q.premultiply(_q2.setFromAxisAngle(AY, -twist * g));
  _q.toArray(P.q, LIB.B['ua' + s] * 4);
  setq(P, 'fa' + s, 0, -bend * g, 0); setq(P, 'hand' + s, 0, 0, 0);
}
const fist = (P, s, k = 1) => { const g = s === 'L' ? -1 : 1; setq(P, 'fing' + s, 0, 0, 1.3 * g * k); setq(P, 'fing2' + s, 0, 0, 1.4 * g * k); };

// procedural poses layered over capture
const POSES = {
  dance(P, t, v) {
    const b = t * 8.4, s = Math.sin(b / 2), c = Math.abs(Math.sin(b / 2));
    P.h[1] -= 0.06 * c; P.h[0] += 0.06 * s; ry(P, 'chest', 0.35 * s); rz(P, 'spine', 0.1 * s); rx(P, 'head', 0.15 * c);
    const m = v % 3;
    if (m === 0) { arm(P, 'L', 0.5 + 0.4 * c, -0.5, 1.6, 0.3); arm(P, 'R', 0.5 + 0.4 * (1 - c), -0.5, 1.6, 0.3); }
    else if (m === 1) { arm(P, 'R', 0.6 + 1.9 * (s * 0.5 + 0.5), -0.4, 0.2); arm(P, 'L', 0.8, 0, 1.8, 0.6); }
    else { arm(P, 'L', 2.4 + 0.3 * s, -0.2, 0.4); arm(P, 'R', 2.4 - 0.3 * s, -0.2, 0.4); }
  },
  cheer(P, t) { const c = Math.sin(t * 9); arm(P, 'L', 2.6 + 0.15 * c, -0.2, 0.3); arm(P, 'R', 2.6 - 0.15 * c, -0.2, 0.3); P.h[1] += 0.03 * Math.abs(c); },
  wave(P, t) { setq(P, 'uaR', 0, 0.2, 0.2); setq(P, 'faR', 0, 0, 1.3 + 0.4 * Math.sin(t * 10)); },
  bow(P, t) { const k = smooth(Math.min(1, t * 3)); rx(P, 'spine', 0.35 * k); rx(P, 'chest', 0.3 * k); rx(P, 'head', 0.2 * k); },
  kneel(P) { P.h[1] = 0.58; setq(P, 'thL', -1.5, 0, 0); setq(P, 'shL', 1.5, 0, 0); setq(P, 'ftL', 0, 0, 0); setq(P, 'thR', 0.1, 0, 0); setq(P, 'shR', 1.5, 0, 0); setq(P, 'ftR', 0.6, 0, 0); setq(P, 'hips', 0, 0, 0); rx(P, 'spine', 0.2); rx(P, 'head', 0.3); },
  seiza(P) { P.h[1] = 0.42; setq(P, 'hips', 0, 0, 0); for (const s of 'LR') { setq(P, 'th' + s, -1.25, 0, 0); setq(P, 'sh' + s, 2.7, 0, 0); setq(P, 'ft' + s, 0.8, 0, 0); arm(P, s, 0.15, -0.5, 0.7); } },
  hold(P) { arm(P, 'L', 0.25, -0.5, 1.3, 0.4); arm(P, 'R', 0.25, -0.5, 1.3, 0.4); },
  lift(P) { arm(P, 'R', 2.9, -0.2, 0.1); fist(P, 'R'); },
  boombox(P) { arm(P, 'L', 2.5, -0.2, 0.3, 0.3); arm(P, 'R', 2.5, -0.2, 0.3, 0.3); },
  beam(P) { setq(P, 'uaR', -1.57, 1.25, 0); setq(P, 'faR', 0, 1.57, 0); setq(P, 'uaL', 0, -1.0, -0.15); setq(P, 'faL', 0, -1.9, 0); },
  play(P, t) { arm(P, 'L', 0.2, -0.5, 1.2 + 0.05 * Math.sin(t * 13), 0.3); arm(P, 'R', 0.2, -0.5, 1.2 + 0.08 * Math.sin(t * 17), 0.3); rx(P, 'spine', 0.1); },
  guitar(P, t) { arm(P, 'L', 0.8, -0.5, 1.2); arm(P, 'R', 0.4, -0.4, 1.4 + 0.15 * Math.sin(t * 16), 0.6); rx(P, 'head', 0.2 * Math.sin(t * 6)); },
  ride(P, t, v, s) { const g = clamp((s?.speed || 0) / 12, 0, 1); setq(P, 'hips', 0, 0, 0); P.h[0] = 0; P.h[2] = 0; P.h[1] = 1;
    for (const [L, k] of [['L', 1], ['R', -1]]) { setq(P, 'th' + L, -0.95, 0, 0.62 * k); setq(P, 'sh' + L, 1.05, 0, -0.3 * k); setq(P, 'ft' + L, -0.1, 0, 0); arm(P, L, 0.25, -0.55 - g * 0.2, 1.15, 0.35); fist(P, L, 0.8); }
    rx(P, 'spine', 0.08 + g * 0.2); rx(P, 'chest', g * 0.1); rx(P, 'head', -g * 0.2); },
  zombie(P, t) { arm(P, 'L', 0.2, -1.5 + 0.1 * Math.sin(t * 2), 0.2); arm(P, 'R', 0.2, -1.4 - 0.1 * Math.sin(t * 2), 0.3); rz(P, 'head', 0.25); },
  hug(P, t) { setq(P, 'hips', 0, 0, 0); P.h[0] = 0; P.h[2] = 0; rx(P, 'spine', 0.06); rz(P, 'spine', 0.015 * Math.sin(t * 1.5)); ry(P, 'head', 0.35); rz(P, 'head', -0.15); rx(P, 'head', 0.1); fist(P, 'L', 0.25); fist(P, 'R', 0.25); },
  shake(P) { setq(P, 'hips', 0, 0, 0); P.h[0] = 0; P.h[2] = 0; ry(P, 'chest', 0.15); rx(P, 'spine', 0.06); fist(P, 'R', 0.5); },
  hands(P, t) { setq(P, 'hips', 0, 0, 0); P.h[0] = 0; P.h[2] = 0; rz(P, 'spine', 0.01 * Math.sin(t * 1.2)); fist(P, 'L', 0.4); fist(P, 'R', 0.4); },
  point(P) { arm(P, 'R', 0.2, -1.6, 0.05); },
  think(P) { arm(P, 'R', 0.3, -0.7, 2.4, 0.5); rx(P, 'head', 0.15); },
  slow(P, t) { arm(P, 'L', 1.2, 0, 0.9, 0.7); arm(P, 'R', 0.9, -0.5, 1.2, 0.5); rz(P, 'spine', 0.06 * Math.sin(t * 2)); },
  fly(P) { arm(P, 'R', 3.0, -0.1, 0); fist(P, 'R'); },
  pedal(P, t) { for (const [s, o] of [['L', 0], ['R', 3.14]]) { const a = t * 8 + o; setq(P, 'th' + s, -1.0 + 0.4 * Math.sin(a), 0, 0); setq(P, 'sh' + s, 1.2 + 0.5 * Math.cos(a), 0, 0); } rx(P, 'spine', 0.3); arm(P, 'L', 0.2, -0.9, 0.3); arm(P, 'R', 0.2, -0.9, 0.3); },
};

// Two-bone reach. Bind pose: arms along x, palms down, elbows folding toward +z.
const _S = new THREE.Vector3(), _T = new THREE.Vector3(), _D = new THREE.Vector3(), _N = new THREE.Vector3(), _E = new THREE.Vector3(), _F = new THREE.Vector3(), _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _w = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _o = new THREE.Quaternion();
/** Orient a bone so its bind axis runs along `dir` and its bind +z leans toward `fwd` (both in mesh space). */
function aim(bone, g, dir, fwd, w) {
  _X.copy(dir).multiplyScalar(g); _Z.copy(fwd).addScaledVector(_X, -fwd.dot(_X)).normalize(); _Y.crossVectors(_Z, _X);
  _w.setFromRotationMatrix(_m.makeBasis(_X, _Y, _Z));
  _pq.identity(); for (let b = bone.parent; b.isBone; b = b.parent) _pq.premultiply(b.quaternion);
  _o.copy(_pq).invert().multiply(_w); bone.quaternion.slerp(_o, w); bone.updateMatrixWorld(true);
}
const _H = new THREE.Vector3(), _P = new THREE.Vector3();
/** r: {s, at (world wrist target), pole (elbow side), dir, palm (optional hand direction and palm facing)}, the last three in body space. */
function reach(A, r, w) {
  const { s, at: target, pole } = r, g = s === 'L' ? 1 : -1, ua = A.bone('ua' + s), fa = A.bone('fa' + s), hand = A.bone('hand' + s), M = A.mesh;
  M.worldToLocal(ua.getWorldPosition(_S)); M.worldToLocal(_T.copy(target));
  const a = fa.position.length(), b = hand.position.length();
  _D.subVectors(_T, _S); const d = clamp(_D.length(), 0.1, (a + b) * 0.995); _D.normalize();
  _N.copy(pole).addScaledVector(_D, -pole.dot(_D)).normalize();
  const along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
  _E.copy(_D).multiplyScalar(along).addScaledVector(_N, out);
  _F.copy(_D).multiplyScalar(d).sub(_E).normalize(); _E.normalize();
  aim(ua, g, _E, _F, w); aim(fa, g, _F, _N.negate(), w);
  if (r.dir) { // bind +z = cross(bind x, palm)
    _H.copy(r.dir).normalize(); _P.copy(r.palm).cross(_H).multiplyScalar(g);
    aim(hand, g, _H, _P, w);
  }
}

// grip: prop +y (blade) leaves the fist on the thumb side (+z in bind space)
const GRIP_R = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)).setPosition(-0.085, -0.03, 0);
const GUN_R = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)).setPosition(-0.08, -0.03, 0);
const GUN_L = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)).setPosition(0.08, -0.03, 0);
const GRIP_L = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)).setPosition(0.085, -0.03, 0);

const GRIPQ = new THREE.Quaternion().setFromRotationMatrix(GRIP_R);

// Facial shapes, in the order tests/ready-player-one/art/rb_extract.py bakes them.
const SH = { open: 0, round: 1, wide: 2, press: 3, blink: 4, smile: 5, frown: 6, anger: 7, raise: 8, smirk: 9, lookL: 10, lookU: 11 };
/** Expressions: weights of smile, frown, anger, raise, smirk. */
export const MOODS = {
  calm: [0.1, 0, 0, 0, 0], happy: [1.2, 0, 0, 0.2, 0], joy: [1.7, 0, 0, 0.5, 0], warm: [0.75, 0, 0, 0.1, 0], wry: [0.2, 0, 0, 0, 1.5],
  sad: [0, 1.0, 0, 0, 0], grief: [0, 1.4, 0.2, 0, 0], angry: [0, 0.3, 1.5, 0, 0], stern: [0, 0.3, 0.8, 0, 0], cold: [0, 0.2, 0.5, 0, 0.3],
  wow: [0.3, 0, 0, 1.3, 0], fear: [0, 0.9, 0, 1.1, 0], tense: [0, 0.5, 0.5, 0.3, 0], smug: [0.35, 0, 0.3, 0, 1.6], sneer: [0, 0.3, 0.9, 0, 1.2],
};
const hash1 = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class Actor {
  constructor(look, seed = 0) {
    const b = this.b = LIB.bodies[look.body]; this.look = look; this.seed = seed;
    this.U = actorUniforms();
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    this.mat = bodyMaterial(b, look, this.U);
    this.mesh = new THREE.SkinnedMesh(b.g, this.mat); this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.2);
    this.inner.add(this.mesh);
    this.bones = LIB.bones.map((n, i) => { const o = new THREE.Bone(); o.name = n; return o; });
    this.bones.forEach((o, i) => { const p = LIB.par[i], J = b.J; if (p < 0) { o.position.set(J[0], J[1], J[2]); this.mesh.add(o); } else { o.position.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]); this.bones[p].add(o); } });
    this.bone = n => this.bones[LIB.B[n]];
    this.mesh.updateMatrixWorld(true);
    this.skel = new THREE.Skeleton(this.bones); this.mesh.bind(this.skel, new THREE.Matrix4());
    if (look.gear?.length) {
      this.gmat = gearMaterial(this.U);
      const gm = this.gmesh = new THREE.SkinnedMesh(gearGeometry(b, look.gear, look.tint), this.gmat);
      gm.castShadow = true; gm.receiveShadow = true; gm.boundingSphere = this.mesh.boundingSphere; this.inner.add(gm); gm.bind(this.skel, new THREE.Matrix4());
    }
    if (look.beard) {
      this.bmat = beardMaterial(b, look, this.U);
      const bm = new THREE.SkinnedMesh(beardGeometry(b, look.beardLen ?? 0.03), this.bmat);
      bm.receiveShadow = true; bm.boundingSphere = this.mesh.boundingSphere; this.inner.add(bm); bm.bind(this.skel, new THREE.Matrix4());
    }
    if (look.hideBody) this.mesh.visible = false;
    this.size = look.h || 1; this.inner.scale.set(this.size * (look.w || 1), this.size, this.size * (look.w || 1));
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.t = seed * 1.37; this.phase = seed * 0.3; this.state = ''; this.fade = 1; this.fadeT = 0.15; this.init = false;
    this.sp = 0; this.move = 0; this.guard = 0; this.air = 0; this.airT = 0; this.landT = 9; this.flinch = 0; this.lookA = 0; this.lean = 0; this.n = 0; this.held = [];
    this.mood = new Float32Array(5); this.blinkAt = 1 + hash1(seed) * 3; this.blinkT = 9; this.gaze = [0, 0, 0, 0]; this.gazeAt = 0; this.jaw = 0; this.vis = 0;
  }
  /** Face: blinking, glances, expression and speech. lvl drives the jaw; tone (-1 round .. 1 wide) shapes the lips. */
  face(dt, s, st) {
    const F = this.U.uShape.value, t = this.t, sd = this.seed * 7.3;
    const want = MOODS[s.mood] || MOODS[st === 'hurt' || st === 'stun' ? 'grief' : st === 'strike' || st === 'heavy' || st === 'act' || st === 'wind' ? 'angry' : s.combat ? 'stern' : this.look.mood] || MOODS.calm;
    for (let i = 0; i < 5; i++) { this.mood[i] = damp(this.mood[i], want[i], 6, dt); F[5 + i] = this.mood[i] < 0.01 ? 0 : this.mood[i]; }
    if (t > this.blinkAt) { this.blinkT = 0; this.blinkAt = t + 2 + hash1(t + sd) * 4; }
    this.blinkT += dt;
    F[SH.blink] = st === 'dead' ? 1 : this.blinkT < 0.18 ? Math.sin(this.blinkT / 0.18 * Math.PI) : 0;
    if (t > this.gazeAt) { this.gazeAt = t + 0.8 + hash1(t * 3 + sd) * 2.5; const c = s.talk || s.attend ? 0.25 : 0.7; this.gaze[2] = (hash1(t + sd * 2) - 0.5) * c; this.gaze[3] = (hash1(t * 5 + sd) - 0.5) * c * 0.6; }
    this.gaze[0] = damp(this.gaze[0], this.gaze[2] + clamp((s.look || 0) - this.lookA, -0.5, 0.5), 25, dt); this.gaze[1] = damp(this.gaze[1], this.gaze[3], 25, dt);
    F[SH.lookL] = this.gaze[0]; F[SH.lookU] = this.gaze[1];
    const lvl = s.talk || 0;
    this.jaw = damp(this.jaw, lvl, lvl > this.jaw ? 30 : 22, dt);
    const tone = s.tone ?? Math.sin(t * 5.3 + sd) * 0.8;
    this.vis = damp(this.vis, tone, 16, dt);
    const j = this.jaw < 0.02 ? 0 : this.jaw, r = clamp(-this.vis, 0, 1), w = clamp(this.vis, 0, 1);
    F[SH.open] = j * (0.5 - 0.25 * r - 0.15 * w); F[SH.round] = j * r * 1.1; F[SH.wide] = j * w * 1.3;
    F[SH.press] = s.speaking && j < 0.12 ? 0.5 : 0;
    if (j) F[SH.raise] += j * 0.25 * (0.5 + 0.5 * Math.sin(t * 1.7 + sd));
  }
  hold(obj, where = 'R', kind = 'blade') {
    const k = this.b.leg / 0.9, m = new THREE.Group(); m.add(obj);
    if (where === 'back') { m.position.set(0.05, 0.05, -0.17 * k); m.rotation.set(0, Math.PI / 2, 2.5); this.bone('chest2').add(m); }
    else if (where === 'shield') { m.position.set(-0.1 * k, 0.07, 0); m.rotation.set(-Math.PI / 2, 0, 0); this.bone('handL').add(m); }
    else if (where === 'chest') { m.position.set(0, -0.1, 0.3); this.bone('chest2').add(m); }
    else if (where === 'over') { m.position.set(0, 0.45, 0.05); this.bone('head').add(m); }
    else { (where === 'R' ? (kind === 'gun' ? GUN_R : GRIP_R) : (kind === 'gun' ? GUN_L : GRIP_L)).decompose(m.position, m.quaternion, m.scale); m.position.multiplyScalar(k); if (kind === 'blade') m.rotateX(-0.35); this.bone('hand' + where).add(m); }
    this.held.push(m); if (where === 'R') this.armed = kind; if (where === 'L') this.armedL = true; if (where === 'shield') this.shield = true;
    return m;
  }
  drop() { for (const h of this.held) h.removeFromParent(); this.held = []; this.armed = null; this.pole = 0; this.armedL = this.shield = false; }
  flash(a, c = [1, 1, 1]) { this.U.uFlash.value.set(c[0], c[1], c[2], a); }
  aura(a, c = [1, 1, 1]) { this.U.uAura.value.set(c[0], c[1], c[2], a); }
  set opacity(a) { this.U.uFade.value = 1 - a; this.root.visible = a > 0.01; }
  hit() { this.flinch = 1; }

  loco(P, dt, s) {
    const L = this.look, F = this.b.female, C = LIB.clips, sp = Math.abs(s.speed || 0);
    this.sp = this.init ? damp(this.sp, sp, 14, dt) : sp;
    const v = this.sp / (this.b.leg * this.size * (s.scale || 1));
    const walk = C[L.walk || (F ? 'walkF' : 'walk')], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'], spr = C.sprint;
    let a = walk, b = jog, k;
    if (v > run.v) { a = run; b = spr; k = clamp((v - run.v) / (spr.v - run.v), 0, 0.7); }
    else if (v > jog.v) { a = jog; b = run; k = (v - jog.v) / (run.v - jog.v); }
    else k = clamp((v - walk.v * 1.25) / (jog.v * 0.85 - walk.v * 1.25), 0, 1);
    this.phase += dt * Math.min(v, 12) / lerp(a.v * a.d, b.v * b.d, k);
    const rest = C[L.idle || (F ? 'idleF' : 'idle')];
    sample(rest, this.t, P);
    // ease into conversation gestures; a hand that holds something keeps still and the chin stays up
    if (s.idle) this.gest = C[s.idle];
    const gw = s.idle ? 1 : 0; this.gw = this.init ? damp(this.gw || 0, gw, 5, dt) : gw;
    if (this.gest && this.gw > 0.01) {
      sample(this.gest, this.t, TMP);
      if (this.armed && !this.sheathed) blend(TMP, P, 1, ARMR);
      if (this.armedL || this.shield) blend(TMP, P, 1, ARML);
      if (this.gest === C.talk) { rx(TMP, 'neck', -0.07); rx(TMP, 'head', -0.07); }
      blend(P, TMP, this.gw);
    }
    const g = s.combat ? 1 : 0; this.guard = this.init ? damp(this.guard, g, 8, dt) : g;
    if (this.guard > 0.01) blend(P, sample(C[this.armed === 'gun' ? 'gun' : this.shield ? 'shield' : L.guard || 'guard'], this.t, TMP), this.guard);
    const mv = clamp((sp - 0.15) / 0.7, 0, 1); this.move = this.init ? damp(this.move, mv, 16, dt) : mv;
    if (this.move > 0.01) { sample(a, this.phase * a.d, TMP); if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k); blend(P, TMP, this.move); }
  }

  /** s: {speed, air, vy, st, stT, act, wind, combat, look, pose, idle, scale, clip} */
  update(dt, s) {
    const C = LIB.clips, P = this.tgt, L = this.look; this.t += dt;
    const st = s.st || 'move', T = s.stT || 0;
    const entered = st !== this.lastSt || T < (this.lastT ?? 0) - 1e-4 || s.act !== this.lastAct;
    if (entered) this.n++;
    this.lastSt = st; this.lastT = T; this.lastAct = s.act;
    const moves = L.moves || (this.armed === 'blade' ? ['slash', 'slash2', 'heavy'] : this.armed === 'gun' ? ['shoot'] : ['cross', 'hook', 'kick']);
    const mv = C[moves[(s.act || 0) % moves.length]];
    let key = 'loco', fade = 0.14;
    const play = (n, t) => sample(typeof n === 'string' ? C[n] : n, t, P);
    const blow = (c, t, lead = 0.08, rate = 1.6) => { const h = c.h ?? 0.1, t0 = Math.max(0, h - 0.18); return play(c, t < lead ? lerp(t0, h, t / lead) : h + (t - lead) * rate); };
    if (s.air) this.airT += dt; else { if (this.airT > 0.3) this.landT = 0; this.airT = 0; }
    this.landT += dt; this.air = this.init ? damp(this.air, s.air ? 1 : 0, 18, dt) : +!!s.air;
    let upper = false;
    switch (st) {
      case 'strike': key = 's' + this.n; fade = 0.05; blow(mv, T, 0.09, 1.7); upper = true; break;
      case 'heavy': key = 'h' + this.n; fade = 0.06; blow(C[this.armed === 'gun' ? 'shoot' : L.moves ? 'kick2' : 'heavy'], T, 0.14, 1.4); break;
      case 'shoot': key = 'g' + this.n; fade = 0.05; play('shoot', T * 1.5); upper = true; break;
      case 'cast': key = 'c' + this.n; fade = 0.06; blow(C.cast, T, 0.08, 1.2); upper = true; break;
      case 'nova': key = 'n' + this.n; fade = 0.06; blow(C.raise, T, 0.15, 1.5); break;
      case 'throw': key = 't' + this.n; fade = 0.05; blow(C.throw, T, 0.08, 1.8); upper = true; break;
      case 'channel': key = 'ch'; play('castHold', this.t); break;
      case 'dash': key = 'dash'; fade = 0.05; play('dash', T * 1.6); break;
      case 'dodge': key = 'd'; fade = 0.05; play('roll', 0.12 + T * 2.6); break;
      case 'hurt': key = 'u' + this.n; fade = 0.04; play(this.n % 2 ? 'hit' : 'hit2', T * 1.2); break;
      case 'stun': key = 'stun'; play('stun', this.t * 1.4); rx(P, 'spine', 0.25); break;
      case 'dead': key = 'dead'; fade = 0.08; play(L.slowFall ? 'die' : 'knock', T * 1.2); break;
      case 'use': key = 'use'; fade = 0.2; play('work', this.t * 1.3); break;
      case 'reach': key = 'r' + this.n; play('reach', 0.2 + T * 1.6); break;
      case 'wind': {
        key = 'w' + this.n; fade = 0.1; const p = clamp(T / (s.wind || 0.6), 0, 1);
        if (s.mode === 'shoot') play('aim', 0);
        else if (s.mode === 'cast') { play('castHold', this.t); rz(P, 'uaL', 0.5 * p); rz(P, 'uaR', -0.5 * p); }
        else { const h = mv.h ?? 0.2, hold = Math.max(0.02, h - 0.14); play(mv, p < 0.8 ? lerp(0, hold, smooth(p / 0.6)) : lerp(hold, h, (p - 0.8) / 0.2)); ry(P, 'chest', -0.3 * smooth(p / 0.6)); }
        break;
      }
      case 'act': key = 'a' + this.n; fade = 0.04;
        if (s.mode === 'shoot') play('shoot', T); else if (s.mode === 'cast') play('cast', 0.1 + T); else play(mv, (mv.h ?? 0.2) + T * 1.2); break;
      case 'float': key = 'float'; fade = 0.3; play('float', this.t * 0.8); break;
      case 'sit': key = 'sit'; fade = 0.25; play('sit', this.t); break;
      case 'clip': key = 'k' + s.clip; play(s.clip, s.clipT ?? T); break;
      default:
        this.loco(P, dt, s);
        if (this.landT < 0.35) blend(P, sample(C.land, 0.08 + this.landT * 1.3, TMP), 0.7 * (1 - smooth(this.landT / 0.35)) * (1 - this.move * 0.6));
        if (this.air > 0.01) blend(P, (s.vy || 0) > 0 && this.airT < 0.6 ? sample(C.jump, 0.08 + this.airT * 1.1, TMP) : sample(C.fall, this.t, TMP), this.air);
    }
    if (upper && (s.speed || 0) > 1.5) { copyPose(this.up ||= newPose(), P); this.loco(P, dt, s); blend(P, this.up, 1, UPPER); }
    const pose = s.pose || (st === 'move' ? L.pose : null);
    if (pose !== this.lastPose) { this.poseT = 0; this.lastPose = pose; }
    if (pose && POSES[pose]) { this.poseT += dt; if (s.reach) fade = 0.4; POSES[pose](P, pose === 'bow' ? this.poseT : this.t, this.seed | 0, s); key += pose; }
    if (this.armed && !this.sheathed && !s.reach) fist(P, 'R'); if (this.armedL || this.shield) fist(P, 'L');
    if (this.flinch > 0.01) { rx(P, 'chest', -0.25 * this.flinch); rx(P, 'head', -0.25 * this.flinch); this.flinch = damp(this.flinch, 0, 10, dt); }
    this.lean = damp(this.lean, key === 'loco' ? clamp(this.sp * 0.012, 0, 0.12) + (s.lean || 0) : 0, 8, dt); rx(P, 'spine', this.lean);
    if (s.bank) rz(P, 'hips', s.bank);
    this.talk = damp(this.talk || 0, s.talk || 0, 5, dt);
    if (this.talk > 0.02) { rx(P, 'head', 0.06 * this.talk * Math.sin(this.t * 3.1) + 0.02 * this.talk); rz(P, 'head', 0.05 * this.talk * Math.sin(this.t * 1.9)); ry(P, 'head', 0.06 * this.talk * Math.sin(this.t * 1.3)); rx(P, 'chest', 0.03 * this.talk); }
    if (s.near !== false && !L.hideBody && !L.hide) this.face(dt, s, st);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 6, dt);
    if (Math.abs(this.lookA) > 0.01) { ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); }
    if (key !== this.state) { if (this.init) { copyPose(this.from, this.cur); this.fade = 0; this.fadeT = fade; } this.state = key; }
    if (!this.init) { copyPose(this.cur, P); this.fade = 1; this.init = true; }
    else { this.fade = Math.min(1, this.fade + dt / this.fadeT); copyPose(this.cur, P); if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade)); }
    const q = this.cur.q, h = this.cur.h, leg = this.b.leg;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.fromArray(q, i * 4).normalize();
    this.bones[0].position.set(h[0] * leg, h[1] * leg, h[2] * leg + this.b.J[2]);
    this.inner.rotation.x = s.pitch || 0;
    if (this.pole) this.carry(dt, key === 'loco' && !s.reach && !this.sheathed && !s.air);
    if (s.reach) {
      this.root.updateMatrixWorld(true); const w = smooth(this.poseT / 0.5);
      for (const r of s.reach) reach(this, r, w);
    }
  }
  /** Out of a fight a staff or spear stands upright beside its bearer. */
  carry(dt, on) {
    const want = on ? (1 - this.guard) * (1 - clamp((this.sp - 2.5) / 1.5, 0, 1)) : 0;
    this.up0 = this.up0 === undefined ? want : damp(this.up0, want, on ? 8 : 20, dt);
    const w = smooth(clamp(this.up0, 0, 1)), m = this.held[0];
    m.quaternion.copy(GRIPQ); m.rotateX(-0.35 * (1 - w));
    if (w < 0.01) return;
    const k = this.b.leg / 0.9, r = this.carryR ||= { s: 'R', at: new THREE.Vector3(), pole: new THREE.Vector3(-0.5, -1, -0.6), dir: new THREE.Vector3(0.15, -0.1, 1), palm: new THREE.Vector3(1, 0, -0.15) };
    this.root.updateMatrixWorld(true);
    const sway = Math.sin(this.phase * 6.283) * 0.05 * this.move;
    this.mesh.localToWorld(r.at.set(-0.3 * k, Math.max(0.95 * k, this.pole / this.size + 0.03), 0.2 * k + sway));
    reach(this, r, w);
  }
  at(n, out = new THREE.Vector3()) { this.root.updateMatrixWorld(true); return this.bone(n).getWorldPosition(out); }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.gmat?.dispose(); this.bmat?.dispose(); this.skel.dispose(); }
}
