// Skinned characters assembled from the Blender-built kit, and their animator.
import * as THREE from './three.js';
import { pack, image } from './assets.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE, KEY, rim } from './light.js';
import { ARMOUR_CELLS, MARBLE, ARMOUR_PARS, ARMOUR, ARMOUR_N, outfit, armourTint } from './armour.js';
import { hostHeroes, heroFor, wakeHero, dropHero } from './hero.js';
export { preloadHeroes, heroesReady } from './hero.js';
import { EYE, CAST_PARS, CAST_LIGHT, TAILOR_PARS, TAILOR, RELIEF, reliefOf, skinTint, castUniforms, dressUniforms } from './cast.js';

const SLOTS = ['skin', 'main', 'second', 'trim', 'leather', 'metal', 'hair', 'glow', 'under', 'eye', 'shell', 'dark', 'accent'];
// layer -> [roughness, metalness, detail cell, detail scale]
const LAYERS = [[0.55, 0, -1, 0], [0.9, 0, 0, 7], [0.6, 0, 1, 5], [0.36, 0.85, 2, 3], [0.48, 0.05, 3, 5], [0.4, 0, -1, 0], [0.08, 0, -1, 0], [0.6, 0, 4, 8], [0.72, 0.0, 5, 5], [0.95, 0, 6, 6], [0.5, 0, -1, 0]];
const isClothLayer = l => l === 1 || l === 8 || l === 9;
const DEFAULT = { skin: '#e0b090', main: '#27406e', second: '#c8bca0', trim: '#c9a24a', leather: '#4a3020', metal: '#8a9098', hair: '#1c1410', glow: '#60c0ff', under: '#3a3430', eye: '#6a4a30', shell: '#a8452a', dark: '#15151a', accent: '#7a2a24' };
export const SKINS = ['skin_m', 'skin_f', 'skin_m2', 'skin_f2', 'skin_f3', 'skin_k', 'skin_o', 'skin_o2', 'skin_of', 'skin_c', 'skin_m3', 'skin_f4'];
const RELIEFS = ['skin_no', 'skin_nf', 'skin_nof'];

export const kit = { bodies: {}, skins: {}, anims: null, ready: false };

function tex(img, srgb = true) {
  const t = new THREE.Texture(img); t.flipY = false; t.needsUpdate = true; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4; return t;
}
function canvasOf(img, k = 1) {
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height); return [c, g];
}
const pixels = img => canvasOf(img)[1].getImageData(0, 0, img.width, img.height).data;
/** Phones keep skin at half size. */
const skinTex = (img, srgb = true) => tex(kit.texK < 1 ? canvasOf(img, kit.texK)[0] : img, srgb);

/** On phones, skins beyond the first two arrive when someone first wears them; so do the extra ones everywhere. */
function wearSkin(mat, name) {
  const s = kit.skins[name];
  if (s?.isTexture) { mat.map = s; return; }
  mat.map = kit.skins[/f/.test(name.slice(5)) || name === 'skin_c' ? 'skin_f' : 'skin_m'];
  if (!SKINS.includes(name)) return;
  (kit.skins[name] ||= image('tex/' + name).then(img => (kit.skins[name] = skinTex(img)))).then(t => { mat.map = t; }, () => { delete kit.skins[name]; });
}

export async function loadKit(low = false, coarse = low) {
  const names = low ? SKINS.slice(0, 2) : SKINS.slice(0, 10);
  const [m, f, c, anims, faces, hair, detail, nrm, rel, tailor, fuzz, fuzz2, wear, armour, ...skins] = await Promise.all([pack('body_m'), pack('body_f'), pack('body_c'), pack('anims'), pack('faces').catch(() => null), image('tex/hair'), image('tex/detail'),
    image('tex/skin_n'), low ? [] : Promise.all(RELIEFS.map(n => image('tex/' + n))), coarse ? null : image('tex/tailor'), image('tex/skin_h'), image('tex/skin_h2'), image('tex/wear'), coarse ? null : image('tex/armour'), ...names.map(n => image('tex/' + n))]);
  kit.bodies = { m, f, c }; kit.anims = anims; kit.faces = faces; kit.low = low; kit.coarse = coarse; kit.texK = low ? 0.5 : 1;
  anims.q = new Float32Array(anims.v.rot.length); for (let i = 0; i < anims.q.length; i++) anims.q[i] = anims.v.rot[i] / 32767;
  names.forEach((n, i) => { kit.skins[n] = skinTex(skins[i]); });
  kit.skinN = skinTex(nrm, false); kit.relief = { skin_n: kit.skinN }; rel.forEach((img, i) => { kit.relief[RELIEFS[i]] = skinTex(img, false); }); kit.fuzz = tex(fuzz, false); kit.fuzz2 = tex(fuzz2, false);
  kit.tailor = tailor ? tex(tailor, false) : null; kit.wear = tex(wear, false); kit.wear.wrapS = kit.wear.wrapT = THREE.RepeatWrapping;
  for (const k in kit.bodies) kit.bodies[k].wear = convexity(kit.bodies[k]);
  const px = pixels(detail), C = 256, NC = 11 + (armour ? ARMOUR_CELLS : 0), arr = new Uint8Array(C * C * 4 * NC), ap = armour && pixels(armour);
  for (let i = 0; i < NC; i++) for (let y = 0; y < C; y++) {
    const j = i < 11 ? i : i - 11, src = i < 11 ? px : ap, s = (((j >> 2) * C + y) * C * 4 + (j & 3) * C) * 4; arr.set(src.subarray(s, s + C * 4), (i * C + y) * C * 4);
  }
  const dt = new THREE.DataArrayTexture(arr, C, C, NC); dt.wrapS = dt.wrapT = THREE.RepeatWrapping; dt.magFilter = THREE.LinearFilter; dt.minFilter = THREE.LinearMipmapLinearFilter; dt.generateMipmaps = true; dt.needsUpdate = true;
  kit.detail = dt;
  kit.hairTex = skinTex(hair, false);
  hostHeroes({ kit, build, faceRig, SHADOW_V, softShadow });
  kit.ready = true;
}

/** How sharply each vertex of a body juts out, for wear along edges and folds. */
function convexity(B) {
  const V = B.v, n = V.pos.length / 3, acc = new Float32Array(n), cnt = new Float32Array(n), out = new Float32Array(n);
  for (const P of Object.values(B.parts)) {
    if (P[4]) continue; const v0 = P[0];
    for (let i = P[2]; i < P[2] + P[3]; i += 3) for (let k = 0; k < 3; k++) {
      const a = (v0 + V.idx[i + k]) * 3, b = (v0 + V.idx[i + (k + 1) % 3]) * 3;
      const ex = (V.pos[b] - V.pos[a]) / 8000, ey = (V.pos[b + 1] - V.pos[a + 1]) / 8000, ez = (V.pos[b + 2] - V.pos[a + 2]) / 8000, l2 = ex * ex + ey * ey + ez * ez; if (l2 < 1e-9) continue;
      const c = ((V.nrm[b] - V.nrm[a]) * ex + (V.nrm[b + 1] - V.nrm[a + 1]) * ey + (V.nrm[b + 2] - V.nrm[a + 2]) * ez) / 127 / l2;
      acc[a / 3] += c; cnt[a / 3]++; acc[b / 3] += c; cnt[b / 3]++;
    }
  }
  for (let i = 0; i < n; i++) out[i] = Math.min(1, Math.max(0, (acc[i] / (cnt[i] || 1) - 25) / 60));
  return out;
}


// The shadow map is too coarse for a face to shadow itself cleanly, so bodies look
// up their shadow a little toward the sun: they darken under cover and nothing more.
const SHADOW_V = THREE.ShaderChunk.shadowmap_vertex.replace('shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );', 'shadowWorldPosition = worldPosition + vec4( uSunW * 0.45 + shadowWorldNormal * 0.05, 0 );');
const softShadow = fs => fs.replace('getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;',
  'mix(0.25, 1.0, getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )) : 1.0;');

const CLOCK = { value: 0 };
/** Keeps the light on every body drifting in step. */
export const tickKit = t => { CLOCK.value = t; };

function bodyMaterial(skin) {
  const mat = new THREE.MeshStandardMaterial({ map: kit.skins.skin_m, vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 1 });
  wearSkin(mat, skin);
  const U = v => ({ value: v });
  const u = mat.userData.u = { uDetail: U(kit.detail), uSkinN: U(kit.relief[reliefOf(skin)] || kit.skinN), tFuzz: U(kit.fuzz), tFuzz2: U(kit.fuzz2), uFuzz2: U(new THREE.Vector3()), uGlow: U(new THREE.Color(0, 0, 0)), uFlash: U(new THREE.Color(0, 0, 0)), uMarble: U(0), uFade: U(1), tWear: U(kit.wear), uDirt: U(1),
    uFuzz: U(new THREE.Vector4()), uHairC: U(new THREE.Color()), uGaze: U(new THREE.Vector4()), uHeadInv: U(new THREE.Matrix3()), uEyeGlow: U(0), uBrow: U(1.6), uWeave: U(0), uClock: CLOCK, tTailor: U(kit.tailor), ...castUniforms() };
  // Figure builds its geometry just before asking for the material.
  dressUniforms(u, lastLook, kit.bodies[lastLook?.body || 'm']);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 surf; attribute vec4 fin; varying vec4 vSurf; varying vec2 vFin; varying vec2 vCut; varying vec3 vRest; varying vec3 vRestN; varying vec3 vPX; varying vec3 vPY; uniform vec3 uSunW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vFin = fin.xy; vCut = fin.zw; vRest = position; vRestN = normal;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvPX = mat3(modelViewMatrix) * mat3(skinMatrix) * vec3(1.0, 0.0, 0.0); vPY = mat3(modelViewMatrix) * mat3(skinMatrix) * vec3(0.0, 1.0, 0.0);')
      .replace('#include <shadowmap_vertex>', SHADOW_V);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray uDetail; uniform sampler2D uSkinN; uniform sampler2D tWear; uniform sampler2D tFuzz, tFuzz2; uniform vec3 uFuzz2; uniform vec3 uGlow, uFlash, uHairC; uniform vec3 uKeyC; uniform float uWeave, uClock, uMarble, uFade, uDirt, uEyeGlow, uBrow;
uniform vec4 uFuzz, uGaze; uniform mat3 uHeadInv;
varying vec4 vSurf; varying vec2 vFin;${LIGHT_PARS} varying vec3 vRest; varying vec3 vRestN; varying vec3 vPX; varying vec3 vPY;${CAST_PARS}${EYE}${MARBLE}${kit.coarse ? '' : TAILOR_PARS + ARMOUR_PARS}`)
      .replace('#include <map_fragment>', `
float lay = floor(vSurf.z + 0.5); vec3 tx = texture2D(map, vMapUv).rgb; vec3 dn = vec3(0.0); float isSkin = lay < 0.5 ? 1.0 : 0.0; float rgh = vSurf.x;
bool isEye = lay > 5.5 && lay < 6.5; float fuzz = 0.0, inIris = 0.0; vec3 sn = vec3(0.5, 0.5, 0.55);
vec3 base = vColor.rgb; float det = 0.5;
if (lay < 0.5) {
  base *= tx * 1.05;
  sn = texture2D(uSkinN, vMapUv).rgb; rgh = sn.b;
  vec3 fm = texture2D(tFuzz2, vMapUv).rgb; gThin = fm.g * uFace.z;
  if (uMarble > 0.0) {
    // marbled singer skin: flowing bands mirrored about the midline
    bool hide = vCut.x > 24.5;
    if (hide) { sn = vec3(0.5, 0.5, 0.5); rgh = 0.5; gThin = 0.0; }
    float l = hide ? 0.75 : clamp(dot(tx, vec3(0.33)) * 2.5, 0.55, 1.15);
    base = marbleColor(marble(vRest, uMarble), uMarble, l);
  } else {
    // brows, the hair under the hair and the shadow of a beard
    vec3 fz = texture2D(tFuzz, vMapUv).rgb * uFuzz.xyz, fz2 = fm * uFuzz2;
    ${kit.coarse ? '' : `// each complexion has its own drift of blood and pigment
    vec3 drift = texture2D(tWear, vMapUv * 1.3 + uFace.x * 7.0).rgb - 0.5;
    base *= 1.0 + uFace.z * (drift.r * vec3(0.03, 0.08, 0.08) + drift.b * vec3(0.03, 0.05, 0.06));`}
    fuzz = clamp(max(max(fz.r, fz.g), fz.b), 0.0, 1.0); float stub = clamp(max(fz2.r, fz2.g), 0.0, 1.0);
    base *= mix(vec3(1.0), vec3(0.62, 0.55, 0.5), fz2.b);
    base = mix(base, mix(base * vec3(0.55, 0.56, 0.6), uHairC * 1.1, 0.3 + 0.5 * stub), stub * 0.92);
    // thin hair lets the skin beneath show through
    base = mix(base, mix(base * 0.45 + uHairC * 0.4, uHairC * (0.7 + 0.6 * vFin.x), smoothstep(0.2, 0.9, fuzz)), fuzz);
    rgh = mix(rgh, 0.75, max(fuzz, max(stub, fz2.b)));
  }
} else if (isEye) { base = eyeColor(vMapUv * 2.0 - 1.0, vColor.rgb, normalize(uHeadInv * normalize(vViewPosition)), -sign(vRest.x), inIris) * vFin.x; }
else if (lay > 9.5) gMouth = 1.0;
${kit.coarse ? '' : kit.low ? `else if (vSurf.w > 0.0) {
  vec3 an = abs(vRestN), p = vRest * mod(vSurf.w, 16.0); float cell = floor(vSurf.w / 16.0);
  bool sx = an.x > an.y && an.x > an.z, sy = !sx && an.y > an.z;
  vec3 a = texture(uDetail, vec3(sx ? p.zy : sy ? p.xz : p.xy, cell)).rgb;
  det = a.b; base *= 0.5 + a.b; rgh = clamp(rgh + (a.b - 0.5) * 0.4, 0.08, 1.0); a.xy -= 0.5;
  dn = sx ? vec3(0.0, a.y, a.x) : sy ? vec3(a.x, 0.0, a.y) : vec3(a.x, a.y, 0.0);
}` : `else if (vSurf.w > 0.0) {
  vec3 bw = pow(abs(normalize(vRestN)), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
  float cell = floor(vSurf.w / 16.0); vec3 p = vRest * mod(vSurf.w, 16.0);
  vec3 a = texture(uDetail, vec3(p.zy, cell)).rgb, b = texture(uDetail, vec3(p.xz, cell)).rgb, c = texture(uDetail, vec3(p.xy, cell)).rgb;
  float d = dot(vec3(a.b, b.b, c.b), bw);
  det = d; base *= 0.5 + d; rgh = clamp(rgh + (d - 0.5) * 0.4, 0.08, 1.0);
  a.xy -= 0.5; b.xy -= 0.5; c.xy -= 0.5;
  dn = vec3(0.0, -a.y, a.x) * bw.x + vec3(b.x, 0.0, -b.y) * bw.y + vec3(c.x, -c.y, 0.0) * bw.z;
}`}
bool isMetal = lay > 2.5 && lay < 3.5, isHide = lay > 1.5 && lay < 2.5, isShell = lay > 3.5 && lay < 4.5, isCloth = (lay > 0.5 && lay < 1.5) || (lay > 7.5 && lay < 9.5);
${kit.coarse ? '' : `if (isCloth || isHide) {
  // folds at the scale of the garment: creases where it fits close, long folds where it hangs
  float hang = vMapUv.x, hem = vMapUv.y, loose = smoothstep(0.0, 0.25, hang);
  vec3 an = abs(vRestN); float wx = smoothstep(0.35, 0.65, an.x / max(an.x + an.z, 1e-3));
  bool arm = abs(vRest.x) > uBrow * 0.14 && vRest.y > uBrow * 0.7 && hang <= 0.0;
  vec2 f1 = arm ? vRest.yx : vRest.xy, f2 = vRest.zy; float sc = loose > 0.3 ? 1.3 : 2.2, fc = loose > 0.3 ? 9.0 : 8.0;
  vec3 fa = texture(uDetail, vec3(f1 * sc, fc)).rgb - 0.5, fb = texture(uDetail, vec3(f2 * sc + 0.37, fc)).rgb - 0.5;
  float amt = (isHide ? 0.5 : lay > 8.5 ? 1.15 : lay > 7.5 ? 0.8 : 1.0) * (1.0 - smoothstep(0.6, 0.9, an.y)) * (loose > 0.0 ? 0.3 + loose * 0.5 : vCut.x > 0.5 ? 0.25 : 0.6);
  float fh = mix(fa.z, fb.z, wx);
  dn += mix(arm ? vec3(-fa.y, fa.x, 0.0) : vec3(fa.x, -fa.y, 0.0), vec3(0.0, -fb.y, fb.x), wx) * amt;
  base *= 1.0 + fh * 0.7 * amt;
  // uneven dye, and a turned hem with a line of stitching
  base *= 1.0 + (texture(uDetail, vec3(vRest.xy * 1.3 + vRest.z, 10.0)).b - 0.5) * 0.5;
  if (hem > 0.0) {
    float e = (1.0 - hem) * 0.2, w = max(fwidth(e), 0.0008);
    float seam = 1.0 - smoothstep(0.0008, 0.0008 + w * 1.5, abs(e - 0.028));
    base *= (1.0 - 0.35 * seam) * (e < 0.028 ? 0.9 : 1.0);
  }
}${TAILOR}${ARMOUR}`}
float worn = 0.0, dirt = 0.0;
if (${kit.coarse ? '' : 'gArm < 0.5 && '}(isSkin > 0.5 || isMetal || isHide || isShell || isCloth)) {
  vec3 an = abs(vRestN); vec2 wq = an.x > an.z ? vRest.zy : vRest.xy; wq += vRest.y*an.y;
  vec3 wm = texture2D(tWear, wq*1.7).rgb;
  // oil on skin, scuffs on leather and plate
  rgh = clamp(rgh + (wm.r - 0.5)*(isSkin > 0.5 ? 0.12 : 0.25) + (isMetal || isHide ? wm.g*0.25 : 0.0), 0.08, 1.0);
  if (isSkin < 0.5) {
    worn = smoothstep(0.25, 0.8, vFin.y + (wm.b - 0.5)*0.7)*(isCloth ? 0.45 : 0.9);
    base = mix(base, isMetal ? min(base*1.5 + 0.08, vec3(1.0)) : base*1.45 + 0.015, worn);
    rgh = mix(rgh, isMetal ? 0.2 : rgh*0.8, worn);
    // dust and mud climb from the boots; grime settles in creases
    float low = 1.0 - smoothstep(0.05, 0.35 + wm.r*0.45, vRest.y);
    dirt = clamp((low*0.8 + (1.0 - vFin.x)*0.7 + (0.5 - det)*0.6)*uAge.x*uAge.w*uDirt*1.5, 0.0, 0.7);
    base = mix(base, base*uGrimeC*1.8 + uGrimeC*0.12, dirt);
    rgh = mix(rgh, 0.95, dirt*0.8);
  } else { gScatter = vec3(0.36, 0.14, 0.08) * (1.0 - fuzz * 0.7); gThrough = 0.08 * (1.0 - fuzz);
    ${kit.coarse ? '' : 'gSkin = 1.0; gScatter = vec3(0.3, 0.11, 0.06) * (1.0 - fuzz * 0.7) * (0.8 + 0.6 * gThin); gThin *= 1.0 - fuzz;'} }
  if (isShell) gScatter = vec3(0.3, 0.12, 0.06);
  if (isCloth) { gScatter = vec3(0.2); }
}
diffuseColor.rgb = base;
if (uFade < 1.0 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > uFade) discard;`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y*(1.0 - dirt*0.8);' + (kit.coarse ? '' : ' if (gMetal >= 0.0) metalnessFactor = gMetal;'))
      .replace('#include <normal_fragment_maps>', kit.coarse ? '' : `
mat3 posed = mat3(normalize(vPX), normalize(vPY), normalize(cross(vPX, vPY)));
if (isSkin > 0.5) {
  vec2 mn = (sn.xy * 2.0 - 1.0) * 0.6 * uFace.w;
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float dt2 = max(dot(T, T), dot(B, B)); float sc = dt2 == 0.0 ? 0.0 : inversesqrt(dt2);
  ${kit.low ? '' : `// pores, close up
  float near = 1.0 - smoothstep(1.0, 3.5, vViewPosition.z);
  if (near > 0.0) { vec3 an = abs(vRestN); vec2 pq = an.x > an.z ? vRest.zy : vRest.xy; vec3 pr = texture(uDetail, vec3(pq * 22.0, 7.0)).rgb;
    vec3 pd = an.x > an.z ? vec3(0.0, pr.y - 0.5, pr.x - 0.5) : vec3(pr.x - 0.5, pr.y - 0.5, 0.0); dn = pd * near * 0.06 * (1.0 - fuzz) * uFace.w;
    gCav = 1.0 - clamp((0.5 - pr.b) * 1.5, 0.0, 0.25) * near; }`}
  gSoft = normalize(normal + (T * sc * mn.x - B * sc * mn.y) * 0.3);
  normal = normalize(T * sc * mn.x - B * sc * mn.y + normal + posed * dn);
} else if (isEye) {
  // the cornea bulges over the iris
  vec2 cq = (vMapUv * 2.0 - 1.0 - uGaze.xy) / 0.4; float bulge = (1.0 - smoothstep(0.6, 1.3, length(cq))) * 0.45;
  normal = normalize(normal + posed * vec3(cq * bulge, 0.0));
}
${kit.coarse ? '' : ARMOUR_N}${RELIEF}
if (isSkin < 0.5 && !isEye) normal = normalize(normal + (posed * dn) * 0.9);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
if (isSkin > 0.5) { material.specularColor = vec3(0.028); material.specularF90 = 0.7; }
if (isEye) material.specularColor = vec3(0.03);
${kit.coarse ? '' : 'if (gArm > 0.5) material.specularColor = vec3(0.04);'}
if (gMouth > 0.5) { material.specularColor = vec3(0.03); material.specularF90 = 0.3; }
if (isCloth) { material.specularColor = vec3(0.02); material.specularF90 = 0.4; ${kit.coarse ? '' : 'if (gilt > 0.0) { material.specularColor = mix(material.specularColor, diffuseColor.rgb * 0.8 + 0.05, gilt); material.specularF90 = mix(0.4, 1.0, gilt); material.roughness = mix(material.roughness, 0.45, gilt); }'} }
material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);`)
      .replace('#include <emissivemap_fragment>', `
float fr = pow(1.0 - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
// Stormlight gathers at the edges and drifts upward in fine threads, sparing the face; a blow lights the outline.
float fr2 = fr * fr * (3.0 - 2.0 * fr);
if (uGlow.r + uGlow.g + uGlow.b > 0.0 && !isEye) {
  float th = texture2D(tWear, vec2((vRest.x + vRest.z) * 5.0, vRest.y * 0.6 - uClock * 0.4)).r;
  float face = smoothstep(uBrow - 0.3, uBrow - 0.12, vRest.y) * (1.0 - smoothstep(0.1, 0.2, abs(vRest.x)));
  float keep = (1.0 - face * 0.6) * (isSkin > 0.5 ? 0.75 : 1.0);
  totalEmissiveRadiance += uGlow * (0.02 + fr * 1.5 + smoothstep(0.6, 0.9, th) * (0.05 + fr * 0.9) * (1.0 - face)) * keep;
  // woven light: the body shows through a shimmer of its maker's colour
  if (uWeave > 0.0) totalEmissiveRadiance += uGlow * uWeave * (0.25 + 0.5 * smoothstep(0.4, 0.8, th)) * (0.4 + dot(base, vec3(0.33)) * 2.0);
}
totalEmissiveRadiance += uFlash * (0.12 + fr2 * 2.4) * (0.6 + min(base, vec3(0.5)) * 1.5);
${kit.coarse ? 'if (lay > 4.5 && lay < 5.5) totalEmissiveRadiance += vColor.rgb * (vCut.x > 15.5 ? 1.5 : 4.0);' : 'if (gArm > 0.5) totalEmissiveRadiance += gEmit; else if (lay > 4.5 && lay < 5.5) totalEmissiveRadiance += vColor.rgb * 4.0;'}
if (isEye) {
  // a catchlight keeps eyes alive in any light
  vec3 rv = reflect(-normalize(vViewPosition), normal);
  vec3 cd = rv - normalize(vec3(-0.4, 0.42, 0.8));
  float cl = (1.0 - smoothstep(0.03, 0.075, length(cd.xy * vec2(1.0, 1.3)))) * step(0.0, rv.z);
  float sky = smoothstep(-0.1, 0.6, rv.y) * 0.05;
  vec3 amb = uRimC + uKeyC * 1.5;
  totalEmissiveRadiance += (amb * 1.0 + 0.04) * (cl + sky) * smoothstep(0.2, 0.8, vFin.x) + vColor.rgb * inIris * uEyeGlow * 3.0;
}`);
    sh.fragmentShader = softShadow(litShader(sh.fragmentShader, true))
      .replace(/void main\s*\(\s*\)\s*\{/, m => (kit.coarse ? '' : CAST_LIGHT) + m)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
vec3 wP = cameraPosition + (-vViewPosition)*mat3(viewMatrix), wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); vec3 irr0 = irradiance; ${BOUNCE} irradiance = mix(irr0, irradiance*uBodyK, mix(0.3, 1.0, gProbe));`)
      .replace('#include <aomap_fragment>', `if (gSkin > 0.5) {
  // light that reaches a crease in skin has bounced off skin, so it comes back redder
  float occ = clamp((vFin.x - 0.55) / 0.45, 0.0, 1.0), form = 0.82 + 0.18 * clamp(wN.y * 0.8 + 0.6, 0.0, 1.0);
  vec3 ao = pow(vec3(0.55 + 0.45 * occ) * form, vec3(0.85, 1.1, 1.2));
  reflectedLight.indirectDiffuse *= ao * 1.05; reflectedLight.indirectSpecular *= occ * occ * 0.55 * gCav;
} else {
  reflectedLight.indirectDiffuse *= vFin.x; reflectedLight.indirectSpecular *= isEye ? vFin.x * vFin.x : vFin.x;
  if (isSkin > 0.5) reflectedLight.indirectSpecular *= 0.7;
}
if (isEye) { reflectedLight.directSpecular *= vFin.x; reflectedLight.directDiffuse *= 0.8; }
if (gMouth > 0.5) { reflectedLight.indirectSpecular *= 0.4; }
// the soft sheen of fibres seen edge on
if (isCloth) { float sh = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5); vec3 tint = 0.6 + 0.8 * material.diffuseContribution / max(max(material.diffuseContribution.r, max(material.diffuseContribution.g, material.diffuseContribution.b)), 0.02); reflectedLight.directDiffuse += (reflectedLight.directDiffuse * 0.5 + reflectedLight.indirectDiffuse * 0.3) * sh * tint; }
if (gSkin > 0.5) {
  // the same key and rim as everything else, held to what skin can take
  vec3 lit0 = reflectedLight.directDiffuse; reflectedLight.directDiffuse = vec3(0.0);
  ${KEY}
  vec3 key = reflectedLight.directDiffuse * (0.6 + 0.4 * vFin.x);
  reflectedLight.directDiffuse = vec3(0.0);
  ${rim(0.5)}
  vec3 edgeL = reflectedLight.directDiffuse * (material.diffuseContribution * 1.6 + 0.02) / (0.25 + material.diffuseContribution * 1.5);
  reflectedLight.directDiffuse = lit0 + key * 0.95 + min(edgeL, vec3(0.25)) * 0.6 * vFin.x;
} else if (gMouth > 0.5) { vec3 lit0 = reflectedLight.directDiffuse; ${KEY} reflectedLight.directDiffuse = mix(lit0, reflectedLight.directDiffuse, 0.8); }
else if (!isEye) { ${KEY} ${rim(0.5)} }`);
  };
  mat.customProgramCacheKey = () => 'body' + kit.low + kit.coarse;
  return mat;
}

// Hair: wrapped diffuse and two highlights stretched across the strands.
const HAIR_LIGHT = `
vec3 gT = vec3(0.0, 1.0, 0.0); float gShift = 0.0; float gOcc = 1.0; float gGlint = 1.0;
float strand(vec3 T, vec3 H, float e) { float th = dot(T, H); return pow(sqrt(max(1.0 - th * th, 0.0)), e) * smoothstep(-1.0, 0.0, th); }
void RE_Direct_Hair(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight out_) {
  float nl = dot(N, L.direction), d = clamp(nl * 0.75 + 0.25, 0.0, 1.0);
  vec3 c = L.color * RECIPROCAL_PI, alb = m.diffuseContribution;
  // light bouncing between strands deepens their colour
  vec3 deep = alb * (0.6 + 0.8 * alb / max(max(alb.r, max(alb.g, alb.b)), 0.01));
  out_.directDiffuse += c * mix(deep * 0.8, alb, d) * d * d * (3.0 - 2.0 * d) * gOcc;
  vec3 H = normalize(L.direction + V); float vis = smoothstep(-0.1, 0.5, nl) * gOcc * gGlint;
  out_.directSpecular += c * vis * (strand(normalize(gT + N * (gShift - 0.1)), H, 120.0) * 0.05 + strand(normalize(gT + N * (gShift + 0.14)), H, 24.0) * (min(deep, vec3(0.25)) * 0.7 + 0.004));
  out_.directDiffuse += c * (deep + 0.004) * pow(clamp(dot(V, -L.direction), 0.0, 1.0), 3.0) * 0.9 * gOcc;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;

/** Hair is drawn solid where it is dense; on better tiers a second, blended pass softens its edges. */
function hairMaterial(color, u, fringe = false, soft = false) {
  const mat = new THREE.MeshStandardMaterial({ map: kit.hairTex, color, alphaTest: fringe ? 0.04 : soft ? 0.6 : 0.4, side: THREE.DoubleSide, roughness: 0.6, metalness: 0, transparent: fringe, depthWrite: !fringe });
  mat.userData.u = u;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 tan; attribute vec4 fin; varying vec3 vTan; varying vec4 vFin; uniform vec3 uSunW; uniform vec4 uSway;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin = fin; transformed += uSway.xyz * fin.z * fin.z;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvTan = normalize(mat3(modelViewMatrix) * (skinMatrix * vec4(tan, 0.0)).xyz);')
      .replace('#include <shadowmap_vertex>', SHADOW_V);
    sh.fragmentShader = softShadow(litShader(sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTan; varying vec4 vFin; uniform vec3 uGlow, uKeyC;\n' + LIGHT_PARS)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + HAIR_LIGHT), false))
      .replace('#include <map_fragment>', `vec4 hx = texture2D(map, vMapUv);
// keep thin strands from vanishing in the smaller mips
vec2 tq = vMapUv * vec2(2240.0, 1344.0), tdx = dFdx(tq), tdy = dFdy(tq); float mip = max(0.0, 0.5 * log2(max(max(dot(tdx, tdx), dot(tdy, tdy)), 1e-6)));
diffuseColor.a = clamp(hx.a * (1.0 + mip * 0.2) * vFin.w, 0.0, 1.0);
diffuseColor.rgb *= (0.4 + 1.2 * hx.r) * vFin.y * mix(vec3(0.92, 0.97, 1.04), vec3(1.08, 1.02, 0.95), hx.g);`)
      .replace('#include <alphatest_fragment>', fringe ? 'if (diffuseColor.a < alphaTest || diffuseColor.a >= 0.6) discard; diffuseColor.a = min(diffuseColor.a / 0.6, 1.0) * 0.9;' : '#include <alphatest_fragment>')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal; gT = normalize(vTan); gShift = (hx.g - 0.5) * 0.6; gGlint = 0.3 + 1.4 * hx.r * hx.r; gOcc = vFin.x;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
vec3 wP = cameraPosition + (-vViewPosition)*mat3(viewMatrix), wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); vec3 irr0 = irradiance; ${BOUNCE} irradiance = mix(irr0, irradiance*uBodyK, mix(0.3, 1.0, gProbe));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= vFin.x * 0.85; reflectedLight.indirectSpecular *= 0.08 * vFin.x;
{ float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); totalEmissiveRadiance += uGlow * (0.03 + fr * 1.2); }
${KEY.replace('reflectedLight.directDiffuse +=', 'reflectedLight.directDiffuse += vFin.x *')}
{ vec3 lit0 = reflectedLight.directDiffuse; ${rim(0.5)}
  reflectedLight.directDiffuse = lit0 + (reflectedLight.directDiffuse - lit0) * vFin.x * (material.diffuseContribution * 2.5 + 0.06) / (0.25 + material.diffuseContribution * 1.5); }`);
  };
  mat.customProgramCacheKey = () => 'hair' + fringe;
  return mat;
}

const geoCache = new Map();
const col = new THREE.Color();
const SKIN_BASE = new THREE.Color('#e0b090');
const nameOf = p => (typeof p === 'string' ? p : p[0]);

/** Hair albedo from the colour a look names: never pure black, never chalk white. */
export function hairColor(c, out = new THREE.Color()) {
  out.set(c || DEFAULT.hair); const l = (out.r + out.g + out.b) / 3, k = c => { c = Math.max(0, l + (c - l) * 0.85); return 0.55 * c / (1 + 0.5 * c); }; return out.setRGB(0.011 + k(out.r), 0.009 + k(out.g), 0.0078 + k(out.b));
}

/** Dyed cloth is never as pure or as bright as the swatch that names it. */
function dye(c, trim) {
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, s = trim ? 0.75 : 0.6, k = 0.8 / (1 + 0.7 * l);
  return c.setRGB((l + (c.r - l) * s) * k + 0.004, (l + (c.g - l) * s) * k + 0.004, (l + (c.b - l) * s) * k + 0.004);
}

/** Bends a part's vertices toward one person's face. */
function shape(key, part, face, pos, nor, o) {
  const S = kit.faces?.people?.[key]?.[part]; if (!S || !face) return;
  const I = kit.faces.v[`${key}.${part}.pi`], D = kit.faces.v[`${key}.${part}.pd`], N = kit.faces.v[`${key}.${part}.pn`], n = I.length * 3;
  face.forEach((w, s) => {
    if (!w || s >= S) return; const k = w / kit.faces.punit, b = s * n;
    for (let i = 0; i < I.length; i++) {
      const d = (o + I[i]) * 3, q = b + i * 3; pos[d] += D[q] * k; pos[d + 1] += D[q + 1] * k; pos[d + 2] += D[q + 2] * k;
      if (N) { const f = w / 127; nor[d] += N[q] * f; nor[d + 1] += N[q + 1] * f; nor[d + 2] += N[q + 2] * f; }
    }
  });
}

let lastLook = null;
function build(look, low, hero) {
  lastLook = look;
  const key = JSON.stringify(look) + low;
  if (!hero && geoCache.has(key)) return geoCache.get(key);
  const bk = look.body || 'm', B = kit.bodies[bk], V = B.v;
  const pal = SLOTS.map(s => new THREE.Color(look[s] || DEFAULT[s]));
  if (look.kind || look.lurk) pal[0].setRGB(pal[0].r / SKIN_BASE.r, pal[0].g / SKIN_BASE.g, pal[0].b / SKIN_BASE.b); else skinTint(pal[0], SKIN_BASE);
  const names = look.parts.map(nameOf), worn = outfit(look.parts), list = names.includes('brows') && !low ? [...worn, 'lashes'] : worn, mailed = names.includes('plate');
  const make = card => {
    const parts = list.map(p => (typeof p === 'string' ? [p] : p)).filter(([n]) => B.parts[n] && !!B.parts[n][4] === card && !hero?.skip(n));
    if (!parts.length) return null;
    const I = low ? 5 : 2; let nv = 0, ni = 0; for (const [n] of parts) { nv += B.parts[n][1]; ni += B.parts[n][I + 1]; }
    if (!ni) return null;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
    const fin = new Float32Array(nv * 4), c = new Float32Array(nv * 3), surf = card ? null : new Float32Array(nv * 4), idx = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
    let o = 0, io = 0; const moving = [], chin = B.eye ? B.eye[1] - 0.11 * B.height / 1.8 : 1.5;
    for (const [n, over, overLayer] of parts) {
      const P = B.parts[n], v0 = P[0], cnt = P[1], i0 = P[I], icnt = P[I + 1]; const first = V.m[v0 * 4];
      if (kit.faces?.bodies[bk]?.[n]) moving.push([n, o]);
      const oc = over ? new THREE.Color(DEFAULT[over] && !look[over] ? DEFAULT[over] : look[over] || over) : null;
      for (let i = 0; i < cnt; i++) {
        const s = v0 + i, d = o + i;
        for (let k = 0; k < 3; k++) { pos[d * 3 + k] = V.pos[s * 3 + k] / 8000; nor[d * 3 + k] = V.nrm[s * 3 + k] / 127; }
        uv[d * 2] = V.uv[s * 2] / 65535; uv[d * 2 + 1] = V.uv[s * 2 + 1] / 65535;
        for (let k = 0; k < 4; k++) { si[d * 4 + k] = V.j[s * 4 + k]; sw[d * 4 + k] = V.w[s * 4 + k] / 255; }
        const slot = V.m[s * 4]; let layer = V.m[s * 4 + 1]; const ao = V.m[s * 4 + 2] / 255, shade = V.m[s * 4 + 3] / 127.5;
        if (card) {
          for (let k = 0; k < 3; k++) c[d * 3 + k] = V.tan[s * 3 + k] / 127;
          fin[d * 4] = ao; fin[d * 4 + 1] = shade; fin[d * 4 + 3] = slot / 204; fin[d * 4 + 2] = n.startsWith('hair_') ? Math.min(1, Math.max(0, (chin + 0.06 - pos[d * 3 + 1]) / 0.3)) : 0;
          continue;
        }
        col.copy(pal[slot]);
        if (oc && slot === first) { col.copy(oc); if (overLayer !== undefined) layer = overLayer; }
        if (isClothLayer(layer) && !look.kind) dye(col, slot === 3);
        if (look.kind === 'spren' && layer !== 6) col.multiplyScalar(look.scale > 0.5 ? 0.5 : 0.8);
        const lit = layer !== 5 && layer !== 6, f = (lit ? (layer === 0 ? 0.7 + 0.3 * ao : 0.4 + 0.6 * ao) : 1) * shade; fin[d * 4] = lit ? 0.55 + 0.45 * ao : layer === 6 ? ao : 1; fin[d * 4 + 1] = B.wear[s]; fin[d * 4 + 2] = V.cut && !look.kind ? V.cut[s] : 0;
        let kind = fin[d * 4 + 2];
        // mail shows in the gaps of Shardplate
        if (n === 'suit' && mailed) { kind = fin[d * 4 + 2] = 24; layer = 2; }
        if (kind > 15.5) {
          const [r, mt] = armourTint(col, kind, slot), g = kind === 25 ? (0.7 + 0.3 * ao) * shade : f;
          c[d * 3] = col.r * g; c[d * 3 + 1] = col.g * g; c[d * 3 + 2] = col.b * g; surf[d * 4 + 2] = layer;
          if (kit.coarse || kind === 25) { surf[d * 4] = r; surf[d * 4 + 1] = mt; }
          else { surf[d * 4] = V.tan[s * 3] / 127 * 1.2; surf[d * 4 + 1] = V.tan[s * 3 + 1] / 127 * 1.2; fin[d * 4 + 3] = V.tan[s * 3 + 2] / 127; }
          continue;
        }
        c[d * 3] = col.r * f; c[d * 3 + 1] = col.g * f; c[d * 3 + 2] = col.b * f;
        const L = LAYERS[layer]; surf[d * 4] = L[0]; surf[d * 4 + 1] = L[1]; surf[d * 4 + 2] = layer; surf[d * 4 + 3] = L[2] < 0 ? 0 : L[2] * 16 + L[3];
      }
      if (hero) hero.fit(n, pos, o, cnt); else shape(bk, n, look.face, pos, nor, o);
      for (let i = 0; i < icnt; i++) idx[io + i] = V.idx[i0 + i] + o;
      o += cnt; io += icnt;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (card) { g.setAttribute('tan', new THREE.BufferAttribute(c, 3)); g.setAttribute('fin', new THREE.BufferAttribute(fin, 4)); }
    else { g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('surf', new THREE.BufferAttribute(surf, 4)); g.setAttribute('fin', new THREE.BufferAttribute(fin, 4)); }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.8); g.userData.moving = moving;
    return g;
  };
  const r = { body: make(false), hair: make(true) };
  if (hero) return r;
  geoCache.set(key, r);
  // Disposing only frees GPU memory; a figure still using it uploads again.
  if (geoCache.size > 60) { const [k, o] = geoCache.entries().next().value; geoCache.delete(k); o.body?.dispose(); o.hair?.dispose(); }
  return r;
}

// ------------------------------------------------------------ faces
export const FACE = ['open', 'round', 'wide', 'blink', 'smile', 'frown', 'sorrow', 'raise'];
/** A copy of a shared geometry whose face can move. Other attributes stay shared. */
function faceRig(src, key, teeth, face) {
  const F = kit.faces, V = F.v, parts = [...src.userData.moving]; if (!parts.length) return null;
  const n0 = src.attributes.position.count, tp = teeth && V[`${key}.teeth.pos`], n = n0 + (tp ? tp.length / 3 : 0), g = new THREE.BufferGeometry();
  const grow = (name, fill) => { const a = src.attributes[name]; if (!tp) return a; const arr = new a.array.constructor(n * a.itemSize); arr.set(a.array); fill(arr, n0 * a.itemSize); return new THREE.BufferAttribute(arr, a.itemSize); };
  const pos = new Float32Array(n * 3); pos.set(src.attributes.position.array);
  if (tp) {
    for (let i = 0; i < tp.length; i++) pos[n0 * 3 + i] = tp[i] / 8000;
    shape(key, 'teeth', face, pos, null, n0);
    const tn = V[`${key}.teeth.nrm`], tc = V[`${key}.teeth.col`], ti = V[`${key}.teeth.idx`], each = f => (a, o) => { for (let i = 0; i < tp.length / 3; i++) f(a, o, i); };
    g.setAttribute('normal', grow('normal', each((a, o, i) => { for (let k = 0; k < 3; k++) a[o + i * 3 + k] = tn[i * 3 + k] / 127; })));
    g.setAttribute('uv', grow('uv', () => {}));
    g.setAttribute('skinIndex', grow('skinIndex', each((a, o, i) => { a[o + i * 4] = 5; })));
    g.setAttribute('skinWeight', grow('skinWeight', each((a, o, i) => { a[o + i * 4] = 1; })));
    g.setAttribute('color', grow('color', each((a, o, i) => { for (let k = 0; k < 3; k++) a[o + i * 3 + k] = (tc[i * 3 + k] / 255) ** 2.2; })));
    g.setAttribute('surf', grow('surf', each((a, o, i) => { a[o + i * 4] = 0.3; a[o + i * 4 + 2] = 10; })));
    g.setAttribute('fin', grow('fin', each((a, o, i) => { a[o + i * 4] = 0.9; })));
    const idx = new Uint32Array(src.index.count + ti.length); idx.set(src.index.array); for (let i = 0; i < ti.length; i++) idx[src.index.count + i] = ti[i] + n0;
    g.setIndex(new THREE.BufferAttribute(idx, 1)); parts.push(['teeth', n0]);
  } else { for (const k in src.attributes) if (k !== 'position') g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); }
  const attr = new THREE.BufferAttribute(pos, 3); attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', attr); g.boundingSphere = src.boundingSphere;
  let lo = n, hi = 0; const sets = parts.map(([name, o]) => { const I = V[`${key}.${name}.i`]; for (const i of I) { lo = Math.min(lo, o + i); hi = Math.max(hi, o + i); } return { I, D: V[`${key}.${name}.d`], o }; });
  const rest = pos.slice();
  return { g, apply(w) {
    pos.set(rest.subarray(lo * 3, hi * 3 + 3), lo * 3);
    for (const { I, D, o } of sets) for (let s = 0; s < w.length; s++) {
      const k = w[s] / F.unit; if (k === 0) continue; const b = s * I.length * 3;
      for (let i = 0; i < I.length; i++) { const d = (o + I[i]) * 3, q = b + i * 3; pos[d] += D[q] * k; pos[d + 1] += D[q + 1] * k; pos[d + 2] += D[q + 2] * k; }
    }
    attr.clearUpdateRanges(); attr.addUpdateRange(lo * 3, (hi - lo + 1) * 3); attr.needsUpdate = true;
  } };
}

import { leave, settle, layer, keepStep } from './anim.js';
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20, 0, 0, 0, 0, 3, 26, 22, 23, 24, 25, 9, 32, 9, 34, 13, 36, 13, 38];
// Bones after the animated 22 carry cloth: front left and right, back left and right, cape and its tail, then the hems below the knee.
const ANIMATED = 22, CLOTH = 22, CAPE = 26, HEM = 28, FINGER = 32;
// How far the fingers curl: [index knuckle, index joint, other knuckles, other joints] in degrees.
const HANDS = { rest: [16, 22, 26, 32], open: [5, 8, 10, 14], grip: [70, 80, 70, 80], fist: [75, 90, 80, 95], point: [4, 4, 78, 90], loose: [30, 38, 40, 48], cup: [22, 26, 28, 32] };
// What each clip does with empty hands: [left, right].
const CLIP_HANDS = { talk: ['open', 'open'], explain: ['rest', 'open'], reason: ['open', 'open'], urge: ['fist', 'fist'], point: ['rest', 'point'], heart: ['rest', 'open'], plead: ['open', 'open'], shrug: ['open', 'open'],
  recoil: ['open', 'open'], wonder: ['open', 'open'], muse: ['cup', 'cup'], ponder: ['cup', 'cup'], present: ['rest', 'open'], oath: ['open', 'open'], flail: ['open', 'open'], channel: ['open', 'open'], cast: ['open', 'open'], claw: ['cup', 'cup'],
  punch: ['fist', 'fist'], hook: ['fist', 'fist'], thrust: ['grip', 'grip'], thrust2: ['grip', 'grip'], sweep: ['grip', 'grip'], drive: ['grip', 'grip'], spearGuard: ['grip', 'grip'], trot: ['loose', 'loose'], jab: ['fist', 'fist'], guard: ['fist', 'fist'], run: ['loose', 'loose'], jog: ['loose', 'loose'], shoulder: ['grip', 'grip'], carry: ['grip', 'grip'], akimbo: ['cup', 'cup'], hip: ['cup', 'rest'],
  clasp: ['cup', 'cup'], quiet: ['cup', 'cup'], bowed: ['cup', 'cup'], behind: ['cup', 'cup'], command: ['cup', 'cup'], grieve: ['cup', 'cup'], fold: ['cup', 'cup'], folded: ['cup', 'cup'], drift: ['open', 'open'] };
export const BONE = { hips: 0, spine: 1, chest: 2, upperChest: 3, neck: 4, head: 5, handL: 9, handR: 13, foreArmL: 8 };
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), eul = new THREE.Euler(), m4 = new THREE.Matrix4(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
const ZAXIS = new THREE.Vector3(0, 0, 1), LEG = new Float32Array(8), clampN = (v, a, b) => Math.max(a, Math.min(b, v));
/** How far forward and outward a direction points from straight down. */
const fwdOf = v => Math.atan2(v.z, -v.y), outOf = v => Math.atan2(v.x, Math.hypot(v.y, v.z));
const swing = (b, fwd, out) => b.quaternion.setFromEuler(eul.set(-fwd, 0, out, 'ZXY'));

export class Figure {
  constructor(look, low = false) {
    this.look = look; const B = kit.bodies[look.body || 'm']; this.J = B.joints; this.height = B.height * (look.scale || 1);
    this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.root.add(this.pivot);
    this.bones = B.joints.map(() => new THREE.Bone());
    this.bones.forEach((b, i) => {
      const p = PARENT[i], j = B.joints[i], o = p < 0 ? [0, 0, 0] : B.joints[p];
      b.position.set(j[0] - o[0], j[1] - o[1], j[2] - o[2]); (p < 0 ? this.pivot : this.bones[p]).add(b);
    });
    this.pivot.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(this.bones); const g = build(look, !!(low || kit.coarse));
    const bk = look.body || 'm', names = look.parts.map(nameOf), has = re => names.some(n => re.test(n));
    this.mat = bodyMaterial(look.tex || { m: 'skin_m', f: 'skin_f', c: 'skin_c' }[bk]);
    const u = this.mat.userData.u; u.uMarble.value = look.marble || 0; u.uWeave.value = look.ghostly ? 1 : 0; u.uBrow.value = B.eye?.[1] || 1.6; u.uEyeGlow.value = look.eyeGlow || 0;
    const hc = hairColor(look.hair), brow = has(/^brows$/) ? (look.brow ?? (bk === 'c' ? 0.6 : 0.9)) : 0, heavy = bk === 'm' ? 1 : bk === 'c' ? 0.4 : 0;
    u.uHairC.value.copy(hc).multiplyScalar(0.8);
    u.uFuzz.value.set(brow * heavy, brow * (1 - heavy), has(/^hair_/) ? 0.95 : look.fuzz || 0, 0);
    u.uFuzz2.value.set(bk === 'm' ? look.stubble ?? (has(/beard|scruff/) ? 0.85 : 0.25) : 0, 0, look.grime || 0);
    this.mesh = new THREE.SkinnedMesh(g.body, this.mat); this.mesh.castShadow = true; this.mesh.receiveShadow = !kit.low;
    this.pivot.add(this.mesh); this.mesh.bind(skel);
    if (g.hair) {
      const hu = { uSway: { value: new THREE.Vector4() }, uGlow: u.uGlow }, soft = !(low || kit.low);
      this.hair = new THREE.SkinnedMesh(g.hair, hairMaterial(hc, hu, false, soft)); this.hair.castShadow = soft; this.hair.receiveShadow = !kit.low; this.pivot.add(this.hair); this.hair.bind(skel, this.mesh.bindMatrix);
      if (soft) { this.fringe = new THREE.SkinnedMesh(g.hair, hairMaterial(hc, hu, true)); this.fringe.receiveShadow = true; this.fringe.renderOrder = 2; this.hair.add(this.fringe); this.fringe.bind(skel, this.mesh.bindMatrix); }
      this.sway = { p: new THREE.Vector3(), v: new THREE.Vector3(), last: null };
    }
    this.gaze = { x: 0, y: 0, tx: 0, ty: 0, t: Math.random() * 2, at: null };
    // the eye shader needs the view direction in the head's frame
    this.mesh.onBeforeRender = (r, s, cam) => { u.uHeadInv.value.setFromMatrix4(m4.multiplyMatrices(cam.matrixWorldInverse, this.bones[5].matrixWorld)).invert(); };
    const s = look.scale || 1, w = look.bulk || 1; this.pivot.scale.set(s * w, s, s * w);
    // breadth belongs to the body; the head keeps its proportions
    const g5 = has(/^plate$/) ? 1.12 : 1; if (g5 !== 1 || w !== 1) { const q = g5 / Math.sqrt(w); this.bones[5].scale.set(q, g5, q); }
    this.cur = null; this.prev = null; this.fade = 1; this.fadeDur = 0.2; this.lean = 0; this.lookYaw = 0; this.pitch = 0;
    this.play('idle', 0); this.cur.t = Math.random() * 2;
    heroFor(this, low);
  }
  get u() { return this.mat.userData.u; }
  attach(obj, bone = 'handR') {
    // Weapons are modelled along +Y; in the bind pose the grip axis is +Z.
    const h = new THREE.Group(); const i = BONE[bone]; const k = this.height / 1.8 / (this.look.scale || 1);
    if (bone === 'handR' || bone === 'handL') { h.position.set((bone === 'handR' ? -0.085 : 0.085) * k, -0.03 * k, 0); h.rotation.set(Math.PI / 2 + 0.25, 0, 0); h.rotateY(bone === 'handR' ? -Math.PI / 2 : Math.PI / 2); }
    h.add(obj); this.bones[i].add(h);
    if (bone === 'handR' || bone === 'handL') (this.hands ||= [0, 1].map(() => ({ a: null })))[bone === 'handR' ? 1 : 0].held = h;
    return h;
  }
  play(name, fade = 0.2, { speed = 1, restart = false, from = 0, hold = false } = {}) {
    const c = kit.anims.clips[name] || kit.anims.clips.idle;
    if (this.cur && this.cur.c === c && !restart) { this.cur.speed = speed; return; }
    if (this.cur && fade > 0 && this.posed && this.anim?.live) { leave(this); this.fade = 0; this.fadeDur = fade; }
    else if (this.cur && fade > 0 && this.posed) { this.snap = this.snap || this.bones.map(() => new THREE.Quaternion()); this.bones.forEach((b, i) => this.snap[i].copy(b.quaternion)); this.snapY = this.bones[0].position.clone(); this.fade = 0; this.fadeDur = fade; }
    else this.fade = 1;
    this.cur = { c, name, t: from, speed, hold };
  }
  get done() { const a = this.cur; return !a.c.loop && a.t >= (a.c.frames - 1) / a.c.fps; }
  update(dt) {
    this.posed = true; if (this.face) { this.moveFace(dt); this.moveEyes(dt); }
    const a = this.cur, c = a.c, A = kit.anims, n = 22; if (c.speed && !this.anim && !kit.coarse) keepStep(this, A, dt); a.t += dt * a.speed;
    const dur = (c.loop ? c.frames : c.frames - 1) / c.fps;
    let f = (c.loop ? ((a.t % dur) + dur) % dur : Math.min(Math.max(a.t, 0), dur)) * c.fps;
    const f0 = Math.min(Math.floor(f), c.frames - 1), f1 = c.loop ? (f0 + 1) % c.frames : Math.min(f0 + 1, c.frames - 1), w = f - f0;
    const i0 = (c.start + f0), i1 = (c.start + f1);
    this.fade = Math.min(1, this.fade + dt / this.fadeDur); const k = this.fade * this.fade * (3 - 2 * this.fade);
    for (let b = 0; b < n; b++) {
      qa.fromArray(A.q, (i0 * n + b) * 4); qb.fromArray(A.q, (i1 * n + b) * 4); qa.slerp(qb, w);
      if (k < 1 && !this.anim?.live) this.bones[b].quaternion.slerpQuaternions(this.snap[b], qa, k); else this.bones[b].quaternion.copy(qa);
    }
    const R = A.v.root, h = this.J[0][1] / 8000, L = j => (R[i0 * 3 + j] * (1 - w) + R[i1 * 3 + j] * w) * h;
    const p = this.bones[0].position; p.set(L(0), L(1), L(2) + 0.09 * this.J[0][1]);
    if (this.anim) { if (this.anim.live) settle(this, k); else { this.anim.live = true; this.fade = 1; settle(this, 1); } layer(this, dt); }
    else if (k < 1) p.lerpVectors(this.snapY, p, k);
    if (this.lean) this.bones[1].quaternion.multiply(qa.setFromEuler(eul.set(this.lean, 0, this.roll || 0)));
    if (this.nod) this.bones[5].quaternion.multiply(qa.setFromEuler(eul.set(this.nod, 0, 0)));
    if (this.lookYaw) { qa.setFromEuler(eul.set(0, this.lookYaw * 0.5, 0)); this.bones[4].quaternion.premultiply(qa); this.bones[5].quaternion.premultiply(qa); }
    if (this.bones.length > ANIMATED) this.moveCloth(dt);
    if (this.bones.length > FINGER) this.moveFingers(dt);
    if (this.sway && dt > 0 && !kit.low) this.moveHair(dt);
  }
  /** Empty hands hang loose; a hand that holds something closes on it. */
  moveFingers(dt) {
    const H = this.hands ||= [0, 1].map(() => ({ a: null }));
    const want = CLIP_HANDS[this.cur.name], k = 1 - Math.exp(-12 * dt);
    for (let i = 0; i < 2; i++) {
      const h = H[i], sg = i ? -1 : 1, to = HANDS[h.held?.visible ? 'grip' : this.anim?.hands[i].pose || (want ? want[i] : 'rest')];
      if (!h.a) h.a = [...to];
      else if (h.to === to && h.done) continue;
      let left = 0; for (let j = 0; j < 4; j++) { h.a[j] += (to[j] - h.a[j]) * k; left += Math.abs(to[j] - h.a[j]); }
      h.to = to; h.done = left < 0.5;
      for (let j = 0; j < 4; j++) this.bones[FINGER + i * 4 + j].quaternion.setFromAxisAngle(ZAXIS, -sg * h.a[j] * 0.01745);
    }
  }
  /** Skirts part around the legs, capes hang and trail, and both lag behind on a spring. */
  moveCloth(dt) {
    const B = this.bones, J = this.J;
    let c = this.cloth;
    if (!c) {
      c = this.cloth = { p: new THREE.Vector3(), v: new THREE.Vector3(), last: null, o: new THREE.Vector3(), rest: [0, 1].map(i => { va.fromArray(J[15 + i * 4]).sub(vb.fromArray(J[14 + i * 4])); return [fwdOf(va), outOf(va)]; }) };
    }
    // lag behind the body's motion, in the body's own frame
    if (dt > 0 && !kit.coarse) {
      B[0].updateWorldMatrix(true, false); va.setFromMatrixPosition(B[0].matrixWorld);
      if (!c.last || c.last.distanceToSquared(va) > 9) { c.last = (c.last || new THREE.Vector3()).copy(va); c.p.set(0, 0, 0); c.v.set(0, 0, 0); }
      const k = Math.min(dt, 0.05); vb.subVectors(va, c.last).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 14); c.last.copy(va);
      c.v.addScaledVector(vb.sub(c.p), 40 * k).multiplyScalar(Math.exp(-7 * k)); c.p.addScaledVector(c.v, k);
      c.o.copy(c.p).applyQuaternion(this.pivot.getWorldQuaternion(qa).invert());
    }
    const drag = clampN(c.o.z * 0.035, -0.3, 0.5), slip = clampN(-c.o.x * 0.03, -0.25, 0.25);
    // straight down, seen from the hips
    const down = clampN(fwdOf(va.set(0, -1, 0).applyQuaternion(qc.copy(B[0].quaternion).invert())), -0.5, 0.5) * clampN(-va.y * 2, 0, 1);
    for (let i = 0; i < 2; i++) {
      const t = 14 + i * 4, o = i * 4;
      va.fromArray(J[t + 1]).sub(vc.fromArray(J[t])).applyQuaternion(B[t].quaternion);
      vb.fromArray(J[t + 2]).sub(vc.fromArray(J[t + 1])).applyQuaternion(qc.multiplyQuaternions(B[t].quaternion, B[t + 1].quaternion));
      const knee = fwdOf(va) - c.rest[i][0], shin = fwdOf(vb) - c.rest[i][0];
      LEG[o] = Math.max(down, knee); LEG[o + 1] = Math.min(down, knee); LEG[o + 2] = outOf(va) - c.rest[i][1]; LEG[o + 3] = shin;
    }
    for (let i = 0; i < 2; i++) {
      const o = i * 4, n = 4 - o, sg = i ? -1 : 1;
      // cloth between the legs is carried part way by whichever leads
      const f = clampN(Math.max(LEG[o], down + (LEG[n] - down) * 0.6) - drag * 0.2, -0.4, 1.5), b = clampN(Math.min(LEG[o + 1], down + (LEG[n + 1] - down) * 0.35) - drag * 0.4, -0.9, 0.4);
      const out = sg * Math.max(-0.1, LEG[o + 2] * sg) * 0.8 + slip;
      swing(B[CLOTH + i], f, out); swing(B[CLOTH + 2 + i], b, out);
      // below the knee it falls again, unless a shin holds it out
      const hf = Math.max(down - drag * 0.6, Math.min(f, LEG[o + 3] + 0.1)), hb = Math.min(down - drag * 0.6, down + (LEG[o + 3] - down) * 0.6);
      swing(B[HEM + i], clampN((hf - f) * 0.8, -1.6, 0.3), 0); swing(B[HEM + 2 + i], clampN((hb - b) * 0.8, -0.8, 0.8), 0);
    }
    // the cape falls plumb however the chest leans, but never through the back
    qc.copy(B[0].quaternion).multiply(B[1].quaternion).multiply(B[2].quaternion).multiply(B[3].quaternion).invert();
    const plumb = clampN(fwdOf(va.set(0, -1, 0).applyQuaternion(qc)) - 0.2, -0.6, 1.2) * clampN(0.6 - va.y * 2, 0, 1);
    // how far back the trailing heel reaches
    const heel = Math.max(0, down - Math.min(LEG[3], LEG[7])) * 0.35;
    const hang = clampN(plumb * 0.6 - heel * 0.6 - drag * 1.3, -0.9, 0.6);
    swing(B[CAPE], hang, slip * 1.5); swing(B[CAPE + 1], clampN(plumb * 0.2 - heel * 0.6 - drag * 0.4, -0.6, 0.4), 0);
  }
  /** Loose hair trails behind the head and settles on a spring. */
  moveHair(dt) {
    const s = this.sway, h = this.bones[5]; h.updateWorldMatrix(true, false); va.setFromMatrixPosition(h.matrixWorld);
    if (!s.last || s.last.distanceToSquared(va) > 4) { s.last = va.clone(); s.p.set(0, 0, 0); s.v.set(0, 0, 0); return; }
    const k = Math.min(dt, 0.05); vb.subVectors(va, s.last).divideScalar(Math.max(dt, 1e-3)); s.last.copy(va);
    vb.multiplyScalar(-0.006).clampLength(0, 0.05); this.swayT = (this.swayT ?? Math.random() * 9) + dt;
    vb.x += Math.sin(this.swayT * 1.3) * 0.004; vb.z += Math.sin(this.swayT * 0.9 + 1) * 0.004;
    s.v.addScaledVector(vb.sub(s.p), 60 * k).multiplyScalar(Math.exp(-9 * k)); s.p.addScaledVector(s.v, k);
    va.copy(s.p).applyQuaternion(this.pivot.getWorldQuaternion(qa).invert()); this.hair.material.userData.u.uSway.value.set(va.x, va.y, va.z, 0);
  }
  /** Eyes hold on `gaze.at` (a world point) and dart a little now and then. */
  moveEyes(dt) {
    const g = this.gaze; g.t -= dt;
    if (g.t < 0) { g.t = 0.6 + Math.random() * 2.4; const a = g.at ? 0.03 : 0.12; g.sx = (Math.random() - 0.5) * 2 * a; g.sy = (Math.random() - 0.5) * a; }
    let x = g.sx || 0, y = g.sy || 0;
    if (g.at) { va.copy(g.at); this.bones[5].worldToLocal(va); va.y -= 0.045; va.z -= 0.08; va.normalize(); if (va.z > 0.3) { x += va.x; y += va.y; } }
    x = Math.max(-0.32, Math.min(0.32, x)); y = Math.max(-0.16, Math.min(0.14, y));
    const k = 1 - Math.exp(-30 * dt); g.x += (x - g.x) * k; g.y += (y - g.y) * k; this.u.uGaze.value.set(g.x, g.y, 0, 0);
  }
  /** Gives this figure a moving face. Returns false when it has none. */
  wake() {
    if (this.face !== undefined) return !!this.face;
    const own = wakeHero(this); if (own) { this.face = { rigs: own, w: new Float32Array(FACE.length), want: new Float32Array(FACE.length), blink: 1 + Math.random() * 3, dirty: false }; return true; }
    const key = this.look.body || 'm', has = this.mesh.geometry.userData.moving?.some(p => p[0] === 'head');
    if (!kit.faces || !has) return (this.face = null), false;
    const rigs = [faceRig(this.mesh.geometry, key, true, this.look.face)]; this.mesh.geometry = rigs[0].g;
    const h = this.hair && faceRig(this.hair.geometry, key, false); if (h) { this.hair.geometry = h.g; if (this.fringe) this.fringe.geometry = h.g; rigs.push(h); }
    this.face = { rigs, w: new Float32Array(FACE.length), want: new Float32Array(FACE.length), blink: 1 + Math.random() * 3, dirty: false }; return true;
  }
  /** Sets the expression this face eases toward, e.g. { smile: 0.6 }. */
  express(e = {}) { if (!this.wake()) return; FACE.forEach((n, i) => { if (i >= 4) this.face.want[i] = e[n] || 0; }); }
  mouth(open, round = 0, wide = 0) { if (!this.wake()) return; const w = this.face.want; w[0] = open; w[1] = round; w[2] = wide; }
  moveFace(dt) {
    const f = this.face; f.blink -= dt; if (f.blink < -0.16) f.blink = 2 + Math.random() * 4;
    f.want[3] = f.blink < 0 ? 1 : 0; let moved = false;
    for (let i = 0; i < f.w.length; i++) {
      const r = i === 3 ? 40 : i < 3 ? (this.speech ? 45 : 22) : this.speech ? 7 : 5, d = f.want[i] - f.w[i];
      if (Math.abs(d) > 0.004) { f.w[i] += d * (1 - Math.exp(-r * dt)); moved = true; } else if (d) { f.w[i] = f.want[i]; moved = true; }
    }
    if (moved) for (const r of f.rigs) r.apply(f.w);
  }
  setFade(v) { this.u.uFade.value = v; if (this.hair) this.hair.visible = v > 0.5; }
  dispose() { dropHero(this); this.face?.rigs.forEach(r => r.g.dispose()); this.root.removeFromParent(); this.mat.dispose(); this.hair?.material.dispose(); this.fringe?.material.dispose(); this.mesh.skeleton.dispose(); }
}
