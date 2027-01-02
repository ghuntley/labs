// Blender-built models for the things people hold and a few scripted effects.
import * as THREE from './three.js';
import { loadPack } from './assets.js';
import { U, LITE, NOISE } from './materials.js';

export const MODELS = {};
const SRGB = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
function undelta(a, n, k, signed) {
  const o = signed ? new Int16Array(n * k) : new Uint16Array(n * k);
  for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 0xffff; o[i * k + c] = v; } }
  return o;
}
const normals = (a, n) => { const o = new Float32Array(n * 3); for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) o[i * 3 + c] = a[c * n + i] / 127; return o; };

export function decodeHero(pk) {
  const out = {};
  for (const [k, m] of Object.entries(pk.meta.m)) {
    const n = m.n, P = Float32Array.from(undelta(pk.i16(m.p), n, 3, true), v => v / 32767 * m.sc), c = pk.u8(m.c), e = pk.u8(m.e);
    const C = new Float32Array(n * 3), M = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) C[i * 3 + j] = SRGB[c[j * n + i]]; M[i * 4] = e[i] / 20; M[i * 4 + 1] = e[n + i] / 255; M[i * 4 + 2] = e[2 * n + i] / 255; }
    out[k] = { name: k, lo: m.lo, hi: m.hi, size: m.hi.map((v, i) => v - m.lo[i]), marks: m.k, parts: [{ key: 'hero', P, N: normals(pk.i8(m.nr), n), C, M, idx: undelta(pk.u16(m.i), m.i[1], 1) }] };
  }
  return out;
}
// Vertex-coloured PBR with a little procedural wear so large hulls are not flat.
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
    m.customProgramCacheKey = () => 'nm-herolite' + baked; m.userData.u = u; return m;
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: tint, roughness: 1, metalness: 1 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uBake: U.uBake, uGlow: U.uGlow, uNoise: U.uNoise, uTime: U.uTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; varying vec4 vMat; varying vec3 vBk; varying vec3 vL; varying vec3 vLN; ${baked ? 'attribute vec3 aBake;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=aMat; vBk=${baked ? 'aBake' : 'vec3(0.0)'}; vL=position; vLN=normal;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMat; varying vec3 vBk; varying vec3 vL; varying vec3 vLN; uniform vec3 uLoc; uniform float uBake, uGlow; uniform vec4 uK, uFlash; ${NOISE}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.z; roughnessFactor = vMat.y;
        { vec3 an = abs(vLN); vec2 q = (an.x>an.y&&an.x>an.z ? vL.zy : an.y>an.z ? vL.xz : vL.xy)*uK.z;
          float g = nz(q*6.0), g2 = nz2(q*23.0);
          float w = uK.y*(1.0-step(0.01,vMat.x));
          diffuseColor.rgb *= mix(1.0, 0.8+0.4*g, w); roughnessFactor = clamp(roughnessFactor*(mix(1.0,0.75+0.5*g2,w)),0.04,1.0);
          if (uK.z < 0.5) { // panel seams on hulls
            vec2 cell = q*vec2(40.0,60.0); cell.x += floor(cell.y)*0.37; vec2 f = abs(fract(cell)-0.5);
            float seam = smoothstep(0.47,0.5,max(f.x,f.y)); float r = h21(floor(cell));
            diffuseColor.rgb *= mix(1.0,(0.85+0.3*r)*(1.0-seam*0.5),w); roughnessFactor = clamp(roughnessFactor+(r-0.5)*0.2*w,0.05,1.0); } }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uK.x*uGlow + uFlash.rgb*uFlash.a;')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += vBk*uBake+uLoc;');
  };
  m.customProgramCacheKey = () => 'nm-hero' + baked; m.userData.u = u; return m;
}

let job;
export function loadModels() {
  return job ||= loadPack('models/hero.bin').then(h => { Object.assign(MODELS, decodeHero(h)); }).catch(e => { job = null; throw e; });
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
    g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    return { g };
  });
  geos.set(name, gs); return gs;
}
// A movable instance.
export function instance(name, o = {}) {
  const gs = geometry(name), grp = new THREE.Group(); if (!gs) return grp;
  for (const { g } of gs) {
    const mat = o.mat || heroMat({ baked: false, ...o });
    const m = new THREE.Mesh(g, mat); m.castShadow = o.shadow ?? true; m.receiveShadow = true; grp.add(m); grp.userData.mat = mat;
  }
  grp.userData.model = MODELS[name];
  return grp;
}
