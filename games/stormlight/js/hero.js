// Hero heads: each adult lead has a head of their own, fitted to portraits and streamed when they appear.
// Built by tests/stormlight/art/hero. Until it arrives, and on distant or minimal figures, the kit's head stands in.
import * as THREE from './three.js';
import { fetchOk, parsePack } from './assets.js';
import { LIGHT, LIGHT_PARS, litShader, BOUNCE, KEY, rim } from './light.js';
import { HEROES } from '../core/heroes.js';
import { EYE2, CAST_PARS, CAST_LIGHT2 } from './cast.js';

export const HERO_TUNING = {
  keepIdle: 2,          // heads kept in memory after their last wearer left
  lowSize: 1024,        // largest map on the low tier
  reliefK: 1.0,         // strength of the normal map
  warpUnit: 3000,
};

const U = v => ({ value: v });
let host = null, shared = null, sharedNow = null, pinned = false;
const store = new Map(); // name -> { p, a, users, left }

/** chars.js hands over what it shares with hero heads. */
export function hostHeroes(h) { host = h; }

// Loaded outside the shared cache, so that a head can be let go.
const loadPack = async n => parsePack(await (await fetchOk(`assets/hero/${n}.slk`)).arrayBuffer());
async function loadTex(n, srgb, max = 4096) {
  const b = await (await fetchOk(`assets/hero/${n}.webp`)).blob();
  let img = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  if (img.width > max) { const s = await createImageBitmap(img, { resizeWidth: max, resizeHeight: Math.round((img.height * max) / img.width), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); img.close(); img = s; }
  const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
const dropTex = t => { t.dispose(); t.image?.close?.(); };

function loadShared() {
  return (shared ||= Promise.all([loadPack('kit'), loadTex('lash', false), loadTex('regions', false), loadTex('eye', false), loadTex('marks', false)]).then(([K, lash, regions, eye, marks]) => {
    const V = K.v, n = V.src.length, uv = new Float32Array(n * 2); for (let i = 0; i < uv.length; i++) uv[i] = V.uv[i] / 65535;
    // one triangle list over the welded vertices, for normals
    const wt = new Uint16Array(V.idx.length); for (let i = 0; i < wt.length; i++) wt[i] = V.src[V.idx[i]];
    return (sharedNow = { K, V, lash, regions, eye, marks, uv, wt, n });
  }, e => { shared = null; throw e; }));
}

function normals(P, T, out = new Float32Array(P.length)) {
  out.fill(0);
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[a] += x; out[a + 1] += y; out[a + 2] += z; out[b] += x; out[b + 1] += y; out[b + 2] += z; out[c] += x; out[c + 1] += y; out[c + 2] += z;
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  return out;
}

// ------------------------------------------------------------------ eyes
const RINGS = [0, 0.1, 0.2, 0.28, 0.34, 0.38, 0.42, 0.48, 0.56, 0.66, 0.8, 0.95, 1.1, 1.3, 1.55, 1.8], SEG = 32;
const EYE_N = RINGS.length * SEG;
const curve = (a, t) => { const f = Math.min(Math.max(t, 0), 1) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(f)); return a[i] + (a[i + 1] - a[i]) * (f - i); };

/** Two eyeballs. uv: direction from the centre. lid: where each point lies in the opening (x inner to outer, y lower to upper lid). */
function eyeballs(H, R) {
  const pos = new Float32Array(EYE_N * 6), nor = new Float32Array(EYE_N * 6), uv = new Float32Array(EYE_N * 4), lid = new Float32Array(EYE_N * 4), idx = [];
  H.eyes.forEach((c, e) => {
    const sg = e ? -1 : 1, O = H.open[e], cx = (O.x[0] + O.x[1]) / 2 * 0.5, f0 = (cx - O.x[0]) / (O.x[1] - O.x[0]);
    // the upper lid rests over the top of the iris
    const top = curve(O.top, f0), bot = curve(O.bot, f0), gy = Math.max(bot + 0.3, Math.min(top - 0.27, (top + bot) / 2 + 0.04));
    for (let r = 0; r < RINGS.length; r++) for (let s = 0; s < SEG; s++) {
      const a = RINGS[r], t = (s / SEG) * Math.PI * 2, i = e * EYE_N + r * SEG + s;
      const x = Math.sin(a) * Math.cos(t), y = Math.sin(a) * Math.sin(t), z = Math.cos(a);
      const bulge = 1 + 0.05 * Math.max(0, 1 - (a / 0.45) ** 2);
      pos.set([c[0] + x * R * bulge, c[1] + y * R * bulge, c[2] + z * R * bulge], i * 3); nor.set([x, y, z], i * 3);
      uv.set([x - cx * sg, y - gy], i * 2);
      const f = (x * sg - O.x[0]) / (O.x[1] - O.x[0]), top = curve(O.top, f), bot = curve(O.bot, f);
      lid.set([f, (y - bot) / Math.max(top - bot, 0.12)], i * 2);
      if (r < RINGS.length - 1) { const j = e * EYE_N + r * SEG + ((s + 1) % SEG); idx.push(i, i + SEG, j + SEG, i, j + SEG, j); }
    }
  });
  return { pos, nor, uv, lid, idx };
}

function prepare(name, S, H, maps) {
  const { K, V, n } = S, B = K.bodies[H.body], R = K.eyeR * B.s, total = n + EYE_N * 2;
  const P = new Float32Array(K.n * 3); for (let i = 0; i < P.length; i++) P[i] = H.c[i % 3] + H.v.pos[i] / 1e5;
  const N = normals(P, S.wt), E = eyeballs(H, R);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), col = new Float32Array(total * 3), aux = new Float32Array(total * 4);
  const si = new Uint16Array(total * 4), sw = new Float32Array(total * 4), J = V[H.body + '.j'], W = V[H.body + '.w'];
  for (let i = 0; i < n; i++) {
    const s = V.src[i] * 3;
    for (let k = 0; k < 3; k++) { pos[i * 3 + k] = P[s + k]; nor[i * 3 + k] = N[s + k]; }
    for (let k = 0; k < 4; k++) { si[i * 4 + k] = J[i * 4 + k]; sw[i * 4 + k] = W[i * 4 + k] / 255; }
    if (i < K.nskin) { aux[i * 4 + 1] = V.thin[i] / 255; col.fill(1, i * 3, i * 3 + 3); }
    else { aux[i * 4] = 1; for (let k = 0; k < 3; k++) col[i * 3 + k] = (V.col[(i - K.nskin) * 3 + k] / 255) ** 2.2; }
  }
  uv.set(S.uv); pos.set(E.pos, n * 3); nor.set(E.nor, n * 3); uv.set(E.uv, n * 2);
  for (let i = 0; i < EYE_N * 2; i++) { const d = n + i; si[d * 4] = 5; sw[d * 4] = 1; aux.set([2, E.lid[i * 2], E.lid[i * 2 + 1], i < EYE_N ? 1 : -1], d * 4); }
  const idx = new Uint16Array(V.idx.length + E.idx.length); idx.set(V.idx); for (let i = 0; i < E.idx.length; i++) idx[V.idx.length + i] = E.idx[i] + n;
  const attr = (a, k) => new THREE.BufferAttribute(a, k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 3)); g.setAttribute('uv', attr(uv, 2)); g.setAttribute('color', attr(col, 3));
  g.setAttribute('aux', attr(aux, 4)); g.setAttribute('skinIndex', attr(si, 4)); g.setAttribute('skinWeight', attr(sw, 4)); g.setIndex(attr(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.8);
  // lashes
  const ln = H.v.lpos.length / 3, lp = new Float32Array(ln * 3), lu = new Float32Array(ln * 2), lnr = new Float32Array(ln * 3), lsi = new Uint16Array(ln * 4), lsw = new Float32Array(ln * 4);
  for (let i = 0; i < ln; i++) { for (let k = 0; k < 3; k++) lp[i * 3 + k] = H.c[k] + H.v.lpos[i * 3 + k] / 1e5; lu[i * 2] = V.luv[i * 2] / 65535; lu[i * 2 + 1] = V.luv[i * 2 + 1] / 65535; lnr[i * 3 + 2] = 1; lsi[i * 4] = 5; lsw[i * 4] = 1; }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', attr(lp, 3)); lg.setAttribute('normal', attr(lnr, 3)); lg.setAttribute('uv', attr(lu, 2)); lg.setAttribute('skinIndex', attr(lsi, 4)); lg.setAttribute('skinWeight', attr(lsw, 4)); lg.setIndex(attr(new Uint16Array(V.lidx), 1));
  lg.boundingSphere = g.boundingSphere;
  return { name, H, B, maps, g, lg, P, N, geos: new Map() };
}

function load(name) {
  let e = store.get(name);
  if (e) return e;
  const max = host.kit.low ? HERO_TUNING.lowSize : 4096;
  e = { users: 0, a: null, left: 0 };
  e.p = Promise.all([loadShared(), loadPack(name), loadTex(name, true, max), loadTex(name + '_n', false, max), loadTex(name + '_m', false)])
    .then(([S, H, ...maps]) => (e.a = prepare(name, S, H, maps)), err => { console.warn('hero head', name, err); e.failed = true; return null; });
  store.set(name, e);
  return e;
}

function release(name) {
  const e = store.get(name); if (!e) return;
  e.users--; e.left = performance.now();
  if (pinned) return;
  const idle = [...store].filter(([, q]) => q.users <= 0 && q.a).sort((p, q) => q[1].left - p[1].left);
  for (const [k, q] of idle.slice(HERO_TUNING.keepIdle)) {
    q.a.maps.forEach(dropTex); q.a.g.dispose(); q.a.lg.dispose(); for (const g of q.a.geos.values()) { g.body?.dispose(); g.hair?.dispose(); }
    store.delete(k);
  }
}

/** Loads every hero head up front, so that captures never catch one on its way. */
export async function preloadHeroes() {
  if (!host || host.kit.coarse) return;
  pinned = true; await Promise.all(Object.values(HEROES).map(n => load(n).p));
}
/** Resolves once every head asked for has arrived. */
export const heroesReady = () => Promise.all([...store.values()].map(e => e.p));
export const heroesHeld = () => [...store].filter(([, e]) => e.a).map(([k]) => k);

// ------------------------------------------------------------------ shading
const PARS = `
uniform sampler2D tHN, tHM, tHR, tHK; uniform vec4 uHero, uHero2; uniform vec3 uIris; varying vec4 vAux; 
`;

function headMaterial(A, u, look) {
  const mat = new THREE.MeshStandardMaterial({ map: A.maps[0], vertexColors: true, side: THREE.DoubleSide, roughness: 0.5, metalness: 0 });
  const names = look.parts.map(p => (typeof p === 'string' ? p : p[0]));
  const own = { tHN: U(A.maps[1]), tHM: U(A.maps[2]), tHR: U(sharedNow.regions), tEye: U(sharedNow.eye), tHK: U(sharedNow.marks), uHero2: U(new THREE.Vector4(A.H.marks && A.H.marks === look.tex ? 1 : 0, 0, 0, 0)), uIris: U(new THREE.Color(look.eye || '#6a4a30')),
    uHero: U(new THREE.Vector4(HERO_TUNING.reliefK, names.some(n => n.startsWith('hair_')) ? 1 : 0, look.grime || 0, names.some(n => /beard|scruff/.test(n)) ? 0.8 : 0)) };
  const low = host.kit.low;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, u, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aux; varying vec4 vAux; uniform vec3 uSunW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAux = aux;')
      .replace('#include <shadowmap_vertex>', host.SHADOW_V);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tWear; uniform vec3 uGlow, uFlash, uHairC, uKeyC; uniform float uClock, uFade, uEyeGlow; uniform vec4 uGaze; uniform mat3 uHeadInv;
${LIGHT_PARS}${PARS}${CAST_PARS}${EYE2}float gArm = 0.0, gCoat = 0.0;`)
      .replace('#include <map_fragment>', `
bool isEye = vAux.x > 1.5, isSkin = vAux.x < 0.5; float inIris = 0.0, occ = 1.0, rgh = 0.5, fuzz = 0.0, scar = 0.0;
vec3 base = vColor.rgb, sn = vec3(0.5, 0.5, 1.0);
vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv);
if (isSkin) {
  base = textureGrad(map, vMapUv, gx, gy).rgb; sn = textureGrad(tHN, vMapUv, gx, gy).rgb; vec3 hm = textureGrad(tHM, vMapUv, gx, gy).rgb;
  occ = hm.r; rgh = hm.g; fuzz = hm.b; gCav = sn.b;
  if (uHero2.x > 0.0) { vec2 mk = textureGrad(tHK, vMapUv, gx, gy).rg; base *= (1.0 - mk.y * vec3(0.04, 0.14, 0.14)) * (1.0 - mk.x * vec3(0.16, 0.32, 0.32)); rgh = mix(rgh, 0.4, mk.x); scar = mk.x; }
  vec3 rg = textureGrad(tHR, vMapUv, gx, gy).rgb * uHero.ywz;
  base *= mix(vec3(1.0), vec3(0.62, 0.55, 0.5), rg.z);
  base = mix(base, mix(base * vec3(0.55, 0.56, 0.6), uHairC * 1.1, 0.3 + 0.5 * rg.y), rg.y * 0.9);
  base = mix(base, mix(base * 0.5 + uHairC * 0.4, uHairC, smoothstep(0.2, 0.9, rg.x)), rg.x);
  fuzz = max(fuzz, max(rg.x, rg.y)); rgh = mix(rgh, 0.75, max(rg.x, rg.y)); gThin = vAux.y * (1.0 - fuzz); gSkin = 1.0;
  gScatter = vec3(0.3, 0.11, 0.06) * (1.0 - fuzz * 0.7) * (0.8 + 0.6 * gThin); gThrough = 0.08 * (1.0 - fuzz);
} else if (isEye) {
  base = eyeColor2(vMapUv - uGaze.xy, uIris, normalize(uHeadInv * normalize(vViewPosition)), vAux.w, vAux.yz, length(gx) + length(gy)); occ = gOcc; inIris = gIris;
} else { gMouth = 1.0; rgh = 0.3; occ = 0.9; }
diffuseColor.rgb = base;
if (uFade < 1.0 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > uFade) discard;`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;')
      .replace('#include <normal_fragment_maps>', `
vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 dh = vec2(dFdx(scar), dFdy(scar)) * 0.0006;
if (isSkin) {
  // raised scar tissue
  if (uHero2.x > 0.0) { vec3 r1 = cross(q1, normal), r2 = cross(normal, q0); float det = dot(q0, r1); normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }
  vec2 mn = (sn.xy * 2.0 - 1.0) * uHero.x;
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * gx.x + q0p * gy.x, B = q1p * gx.y + q0p * gy.y; float dt2 = max(dot(T, T), dot(B, B)); float sc = dt2 == 0.0 ? 0.0 : inversesqrt(dt2);
  vec3 bend = T * sc * mn.x - B * sc * mn.y;
  gSoft = normalize(normal + bend * 0.3); normal = normalize(normal + bend);
}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
if (isSkin) { material.specularColor = vec3(0.028); material.specularF90 = 0.7; }
else if (isEye) material.specularColor = vec3(0.03);
else { material.specularColor = vec3(0.03); material.specularF90 = 0.3; }
material.specularColorBlended = material.specularColor;`)
      .replace('#include <emissivemap_fragment>', `
float fr = pow(1.0 - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
if (!isEye) totalEmissiveRadiance += uGlow * (0.02 + fr * 1.5) * 0.3;
totalEmissiveRadiance += uFlash * (0.12 + fr * fr * (3.0 - 2.0 * fr) * 2.4) * (0.6 + min(base, vec3(0.5)) * 1.5);
if (isEye) totalEmissiveRadiance += uIris * inIris * uEyeGlow * 3.0;`);
    sh.fragmentShader = host.softShadow(litShader(sh.fragmentShader, true))
      .replace(/void main\s*\(\s*\)\s*\{/, m => CAST_LIGHT2 + m)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
vec3 wP = cameraPosition + (-vViewPosition)*mat3(viewMatrix), wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); vec3 irr0 = irradiance; ${BOUNCE} irradiance = mix(irr0, irradiance*uBodyK, mix(0.3, 1.0, gProbe));`)
      .replace('#include <aomap_fragment>', `float foot = length(fwidth(normal)) * 2.0;
if (isSkin) {
  float form = 0.82 + 0.18 * clamp(wN.y * 0.8 + 0.6, 0.0, 1.0);
  reflectedLight.indirectDiffuse *= pow(vec3(occ) * form, vec3(0.85, 1.1, 1.2)) * 1.05; reflectedLight.indirectSpecular *= occ * occ * 0.55 * gCav;
  vec3 lit0 = reflectedLight.directDiffuse; reflectedLight.directDiffuse = vec3(0.0);
  ${KEY}
  vec3 key = reflectedLight.directDiffuse * (0.6 + 0.4 * occ);
  reflectedLight.directDiffuse = vec3(0.0);
  ${rim(0.5)}
  vec3 edgeL = reflectedLight.directDiffuse * (material.diffuseContribution * 1.6 + 0.02) / (0.25 + material.diffuseContribution * 1.5);
  reflectedLight.directDiffuse = lit0 + key * 0.95 + min(edgeL, vec3(0.25)) * 0.6 * occ;
} else if (isEye) {
  ${KEY}
  vec3 here = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(material.diffuseContribution, vec3(0.02));
  reflectedLight.directSpecular = eyeSheen(normal, normalize(vViewPosition), min(here, vec3(2.0)), gGlint, foot); reflectedLight.indirectSpecular = vec3(0.0);
} else {
  reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= 0.3; reflectedLight.directSpecular *= 0.5;
  vec3 lit0 = reflectedLight.directDiffuse; ${KEY} reflectedLight.directDiffuse = mix(lit0, reflectedLight.directDiffuse, 0.6);
}`);
  };
  mat.customProgramCacheKey = () => 'hero' + low;
  return mat;
}

function lashMaterial(A) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x0c0806, map: A.lash, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: A.H.lash > 1 ? 0.95 : 0.7 });
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= texture2D(map, vMapUv).r;'); };
  mat.customProgramCacheKey = () => 'lash';
  return mat;
}

// ------------------------------------------------------------------ fitting shared hair and headwear
/** Offset at a point of the body that carries kit hair onto this head. */
function warpAt(A, x, y, z, out) {
  const G = sharedNow.K.grid, { lo, hi } = A.B, W = A.H.v.warp;
  const f = (v, i) => Math.min(G - 1.001, Math.max(0, ((v - lo[i]) / (hi[i] - lo[i])) * (G - 1)));
  const a = f(x, 0), b = f(y, 1), c = f(z, 2), i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k;
  out[0] = out[1] = out[2] = 0;
  for (let q = 0; q < 8; q++) {
    const di = q & 1, dj = (q >> 1) & 1, dk = q >> 2, s = ((di ? u : 1 - u) * (dj ? v : 1 - v) * (dk ? w : 1 - w)) / HERO_TUNING.warpUnit, o = (((i + di) * G + j + dj) * G + k + dk) * 3;
    out[0] += W[o] * s; out[1] += W[o + 1] * s; out[2] += W[o + 2] * s;
  }
  return out;
}
const WORN = /^(hair_|beard|scruff|longbeard|longbrows|spikes|crown|cap|hat|fez)/;

// ------------------------------------------------------------------ moving faces
function own(src, names) {
  const g = new THREE.BufferGeometry();
  for (const k in src.attributes) g.setAttribute(k, names.includes(k) ? new THREE.BufferAttribute(src.attributes[k].array.slice(), 3).setUsage(THREE.DynamicDrawUsage) : src.attributes[k]);
  g.setIndex(src.index); g.boundingSphere = src.boundingSphere; return g;
}
function add(P, I, D, s, k) {
  const b = s * I.length * 3;
  for (let i = 0; i < I.length; i++) { const d = I[i] * 3, q = b + i * 3; P[d] += D[q] * k; P[d + 1] += D[q + 1] * k; P[d + 2] += D[q + 2] * k; }
}

function rig(A) {
  const { K, V, n } = sharedNow, g = own(A.g, ['position', 'normal']), lg = own(A.lg, ['position']);
  const P = A.P.slice(), N = A.N.slice(), pos = g.attributes.position, nor = g.attributes.normal, lp = lg.attributes.position;
  const k0 = A.B.s / K.unit, k1 = 1 / K.unit;
  return { g, lg, apply(w) {
    P.set(A.P); lp.array.set(A.lg.attributes.position.array);
    for (let s = 0; s < w.length; s++) {
      if (!w[s]) continue;
      if (s === 3) { add(P, A.H.v['b.i'], A.H.v['b.d'], 0, w[s] * k1); add(lp.array, A.H.v['lb.i'], A.H.v['lb.d'], 0, w[s] * k1); }
      else { add(P, V['m.i'], V['m.d'], s, w[s] * k0); add(lp.array, V['l.i'], V['l.d'], s, w[s] * k0 * A.H.lash); }
    }
    normals(P, sharedNow.wt, N);
    const pa = pos.array, na = nor.array;
    for (let i = 0; i < n; i++) { const s = V.src[i] * 3, d = i * 3; pa[d] = P[s]; pa[d + 1] = P[s + 1]; pa[d + 2] = P[s + 2]; na[d] = N[s]; na[d + 1] = N[s + 1]; na[d + 2] = N[s + 2]; }
    pos.needsUpdate = nor.needsUpdate = lp.needsUpdate = true;
  } };
}

// ------------------------------------------------------------------ wearing a head
function wear(fig, A) {
  const look = fig.look, key = JSON.stringify(look);
  let G = A.geos.get(key);
  if (!G) {
    const o = [0, 0, 0];
    G = host.build(look, false, { skip: n => n === 'head' || n === 'lashes', fit: (n, pos, from, cnt) => {
      if (!WORN.test(n)) return;
      for (let i = from * 3; i < (from + cnt) * 3; i += 3) { warpAt(A, pos[i], pos[i + 1], pos[i + 2], o); pos[i] += o[0]; pos[i + 1] += o[1]; pos[i + 2] += o[2]; }
    } });
    A.geos.set(key, G);
  }
  const u = fig.u, skel = fig.mesh.skeleton, bind = fig.mesh.bindMatrix;
  const head = new THREE.SkinnedMesh(A.g, headMaterial(A, u, look)); head.castShadow = true; head.receiveShadow = fig.mesh.receiveShadow;
  const lash = new THREE.SkinnedMesh(A.lg, lashMaterial({ ...A, lash: sharedNow.lash })); lash.renderOrder = 1;
  fig.pivot.add(head, lash); head.bind(skel, bind); lash.bind(skel, bind);
  head.onBeforeRender = (r, s, cam) => { fig.mesh.onBeforeRender(r, s, cam); lash.visible = u.uFade.value > 0.5; };
  const h = fig.hero; Object.assign(h, { A, head, lash, G });
  fig.face?.rigs.forEach(r => r.g.dispose());
  fig.mesh.geometry = G.body;
  if (fig.hair) { if (G.hair) { fig.hair.geometry = G.hair; if (fig.fringe) fig.fringe.geometry = G.hair; } else fig.hair.removeFromParent(); }
  if (fig.face) { fig.face.rigs = wakeHero(fig); fig.face.rigs.forEach(r => r.apply(fig.face.w)); }
}

/** Gives a figure the moving face of its hero head, or null when it wears none. */
export function wakeHero(fig) {
  const h = fig.hero; if (!h?.A) return null;
  const r = rig(h.A); h.head.geometry = r.g; h.lash.geometry = r.lg;
  const rigs = [r, { g: r.lg, apply() {} }];
  const k = h.G.hair && host.faceRig(h.G.hair, fig.look.body || 'm', false);
  if (k && fig.hair) { fig.hair.geometry = k.g; if (fig.fringe) fig.fringe.geometry = k.g; rigs.push(k); }
  return rigs;
}

/** Asks for this figure's own head, if it has one. */
export function heroFor(fig, low) {
  const name = fig.look.hero;
  if (!name || low || !host || host.kit.coarse || !fig.look.parts.includes('head')) return;
  const e = load(name); e.users++; const h = fig.hero = { name };
  if (e.a) wear(fig, e.a); else e.p.then(A => { if (A && fig.hero === h) wear(fig, A); });
}

export function dropHero(fig) {
  const h = fig.hero; if (!h) return;
  fig.hero = null;
  if (h.head) { h.head.material.dispose(); h.lash.material.dispose(); }
  release(h.name);
}
