// Blender-built hero models and simplified scanned props.
import * as THREE from './three.js';
import { loadPack, loadTex } from './assets.js';
import { U, LITE, NOISE, propMat } from './materials.js';
import { SU, SURF_PARS, loadSurface, sLight, sRim } from './surface.js';

export const MODELS = {}; export const CARDS = {}; export const PROP_MATS = {};
const SRGB = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
function undelta(a, n, k, signed) {
  const o = signed ? new Int16Array(n * k) : new Uint16Array(n * k);
  for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 0xffff; o[i * k + c] = v; } }
  return o;
}
const normals = (a, n) => { const o = new Float32Array(n * 3); for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) o[i * 3 + c] = a[c * n + i] / 127; return o; };

// How sharply the surface turns outward at each vertex, for worn edges.
function convexity(P, N, idx) {
  const n = P.length / 3, acc = new Float32Array(n), cnt = new Float32Array(n);
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k] * 3, b = idx[t + (k + 1) % 3] * 3;
    const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = Math.hypot(dx, dy, dz) || 1;
    const c = -(dx * N[a] + dy * N[a + 1] + dz * N[a + 2]) / l, d = (dx * N[b] + dy * N[b + 1] + dz * N[b + 2]) / l;
    acc[a / 3] += c; cnt[a / 3]++; acc[b / 3] += d; cnt[b / 3]++;
  }
  return acc.map((v, i) => Math.max(0, Math.min(1, v / (cnt[i] || 1) * 5)));
}
export function decodeHero(pk) {
  const out = {};
  for (const [k, m] of Object.entries(pk.meta.m)) {
    const n = m.n, P = Float32Array.from(undelta(pk.i16(m.p), n, 3, true), v => v / 32767 * m.sc), c = pk.u8(m.c), e = pk.u8(m.e);
    const C = new Float32Array(n * 3), M = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) C[i * 3 + j] = SRGB[c[j * n + i]]; M[i * 4] = e[i] / 20; M[i * 4 + 1] = e[n + i] / 255; M[i * 4 + 2] = e[2 * n + i] / 255; }
    const N = normals(pk.i8(m.nr), n), idx = undelta(pk.u16(m.i), m.i[1], 1), cv = convexity(P, N, idx);
    for (let i = 0; i < n; i++) M[i * 4 + 3] = cv[i];
    out[k] = { name: k, lo: m.lo, hi: m.hi, size: m.hi.map((v, i) => v - m.lo[i]), marks: m.k, parts: [{ key: 'hero', P, N, C, M, idx }] };
  }
  return out;
}
function decodeProps(pk) {
  for (const [k, m] of Object.entries(pk.meta.m)) {
    MODELS[k] = { name: k, size: m.size, marks: {}, parts: m.parts.map(p => {
      const n = p.n, e = pk.u8(p.e), M = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { M[i * 4] = e[i] / 20; M[i * 4 + 2] = e[n + i] / 255; }
      return { key: p.cut ? 'propCut' : 'prop', P: Float32Array.from(undelta(pk.i16(p.p), n, 3, true), v => v / 32767 * m.sc), N: normals(pk.i8(p.nr), n),
        UV: Float32Array.from(undelta(pk.u16(p.t), n, 2), v => v / 65535), M, idx: undelta(pk.u16(p.i), p.i[1], 1) };
    }) };
  }
  Object.assign(CARDS, pk.meta.cards);
}

// Vertex-coloured PBR with micro relief, scratches, grime and worn edges.
export function heroMat({ baked = true, tint = '#ffffff', glow = 1, wear = 1, scale = 1 } = {}) {
  const u = { uK: { value: new THREE.Vector4(glow, wear, scale, 0) }, uFlash: { value: new THREE.Vector4() }, uLoc: { value: new THREE.Vector3() } };
  if (LITE.on) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, color: tint });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u, { uAmb: LITE.amb, uBake: U.uBake });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; varying vec4 vMat; varying vec3 vBk; ${baked ? 'attribute vec3 aBake;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=aMat; vBk=${baked ? 'aBake' : 'vec3(0.0)'};`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMat; varying vec3 vBk; uniform vec3 uAmb, uLoc; uniform float uBake; uniform vec4 uK, uFlash;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uK.x + uFlash.rgb*uFlash.a;')
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += uAmb*3.0+vBk*uBake+uLoc;');
    };
    m.customProgramCacheKey = () => 'rc-herolite' + baked; m.userData.u = u; return m;
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: tint, roughness: 1, metalness: 1 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, SU, { uBake: U.uBake, uGlow: U.uGlow, uNoise: U.uNoise, uTime: U.uTime, uRim: U.uRim });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; varying vec4 vMat; varying vec3 vBk; varying vec3 vL; varying vec3 vLN; varying vec3 vHW; varying vec3 vHN; ${baked ? 'attribute vec3 aBake;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=aMat; vBk=${baked ? 'aBake' : 'vec3(0.0)'}; vL=position; vLN=normal; vHW=(modelMatrix*vec4(position,1.0)).xyz; vHN=normalize(mat3(modelMatrix)*normal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMat; varying vec3 vBk; varying vec3 vL; varying vec3 vLN; varying vec3 vHW; varying vec3 vHN; uniform vec3 uLoc; uniform float uBake, uGlow; uniform vec4 uK, uFlash; ${NOISE}${SURF_PARS}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.z; roughnessFactor = vMat.y; vec2 bump = vec2(0.0);
        { vec2 q = sProj(vL, vLN)*uK.z; float close = 1.0-smoothstep(4.0,14.0,length(vViewPosition));
          vec3 dm = texture2D(uDetail, q*1.3).rgb, sm = texture2D(uScratch, q*0.9).rgb;
          float w = uK.y*(1.0-step(0.01,vMat.x)), gloss = 1.0-smoothstep(0.1,0.7,vMat.y);
          diffuseColor.rgb *= mix(1.0, 0.86+0.28*dm.b, w*0.8);
          roughnessFactor = clamp(roughnessFactor + ((dm.b-0.5)*0.25 + sm.g*0.25 + sm.r*0.3)*(0.4+gloss)*w, 0.04, 1.0);
          bump = ((dm.rg*2.0-1.0)*(0.08+0.3*vMat.y) - sm.r*0.12)*w*close;
          // foliage and soft organic forms skip the grime
          float leafy = step(vMat.z, 0.01)*step(0.7, vMat.y)*smoothstep(0.0, 0.05, diffuseColor.g-diffuseColor.r);
          sAge(vHW, normalize(vHN), 0.6*w*(1.0-leafy), 0.0, diffuseColor.rgb, roughnessFactor, metalnessFactor);
          float wear = clamp(smoothstep(0.55, 0.8, vMat.w*0.75 + sm.b*0.35 + dm.b*0.25 - 0.1)*(0.25+uAge.x*0.7)*w*(1.0-leafy), 0.0, 1.0);
          float hard = step(0.15, vMat.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb*1.35+0.04, vec3(0.6,0.6,0.62), hard), wear*0.8);
          roughnessFactor = mix(roughnessFactor, 0.3, wear*0.7); metalnessFactor = mix(metalnessFactor, 1.0, wear*hard);
          leafyK = leafy; }`)
      .replace('void main() {', 'float leafyK = 0.0;\nvoid main() {')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(bump, 0.0));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uK.x*uGlow + uFlash.rgb*uFlash.a;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/(getDirectionalLightInfo[\s\S]*?)RE_Direct\(/, '$1reflectedLight.directDiffuse += leafyK*directLight.color*diffuseColor.rgb*(0.1+0.3*pow(clamp(dot(-geometryViewDir, directLight.direction),0.0,1.0),3.0));\nRE_Direct('))
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\nirradiance += vBk*uBake+uLoc; ${sLight('vHN')} radiance += (vBk*uBake+uLoc)*0.3*metalnessFactor;`)
      .replace('#include <opaque_fragment>', sRim(0.5) + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'rc-hero' + baked; m.userData.u = u; return m;
}

let job, built;
export async function loadModels() {
  const [a, n] = await (job ||= Promise.all([loadPack('models/hero.bin'), loadPack('models/props.bin'), loadTex('models/props.webp', { max: LITE.on ? 1024 : 4096 }), loadTex('models/props_n.webp', { srgb: false, max: LITE.on ? 512 : 2048 }), loadSurface()]).then(([h, p, a, n]) => {
    Object.assign(MODELS, decodeHero(h)); decodeProps(p); return [a, n];
  }).catch(e => { job = null; throw e; }));
  if (built === LITE.on) return; built = LITE.on;
  PROP_MATS.hero = heroMat(); PROP_MATS.prop = propMat(a, LITE.on ? null : n); PROP_MATS.propCut = propMat(a, LITE.on ? null : n, true);
}

const geos = new Map();
export function geometry(name) {
  if (geos.has(name)) return geos.get(name);
  const md = MODELS[name]; if (!md) return null;
  const gs = md.parts.map(p => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(p.C || new Float32Array(p.P.length).fill(1), 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(p.M, 4));
    if (p.UV) { g.setAttribute('uv', new THREE.BufferAttribute(p.UV, 2)); g.setAttribute('aBake', new THREE.BufferAttribute(new Float32Array(p.P.length).fill(0.3), 3)); }
    g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    return { g, key: p.key };
  });
  geos.set(name, gs); return gs;
}
// A movable instance.
export function instance(name, o = {}) {
  const gs = geometry(name), grp = new THREE.Group(); if (!gs) return grp;
  for (const { g, key } of gs) {
    const mat = o.mat || (key === 'hero' ? heroMat({ baked: false, ...o }) : PROP_MATS[key]);
    const m = new THREE.Mesh(g, mat); m.castShadow = o.shadow ?? true; m.receiveShadow = true; grp.add(m); grp.userData.mat = mat;
  }
  grp.userData.model = MODELS[name];
  return grp;
}
