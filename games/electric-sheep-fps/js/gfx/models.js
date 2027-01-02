// Blender-built hero models and simplified scanned props.
import * as THREE from './three.js';
import { loadPack, loadTex } from './assets.js';
import { U, LITE, NOISE, TORCH, AGE, POM, CLEAN, propMat } from './materials.js';

export const MODELS = {}; export const CARDS = {}; export const PROP_MATS = {};
const SRGB = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
function undelta(a, n, k, signed) {
  const o = signed ? new Int16Array(n * k) : new Uint16Array(n * k);
  for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 0xffff; o[i * k + c] = v; } }
  return o;
}
// Normals lost when a scan was simplified are rebuilt from the faces around them; a zero normal would poison the lighting.
function normals(a, n, P, idx) {
  const o = new Float32Array(n * 3); for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) o[i * 3 + c] = a[c * n + i] / 127;
  let lost = null;
  for (let i = 0; i < n; i++) if (Math.hypot(o[i * 3], o[i * 3 + 1], o[i * 3 + 2]) < 0.5) { (lost ||= new Uint8Array(n))[i] = 1; o[i * 3] = o[i * 3 + 1] = o[i * 3 + 2] = 0; }
  if (!lost) return o;
  for (let t = 0; t < idx.length; t += 3) {
    const A = idx[t], B = idx[t + 1], C = idx[t + 2]; if (!lost[A] && !lost[B] && !lost[C]) continue;
    const ux = P[B * 3] - P[A * 3], uy = P[B * 3 + 1] - P[A * 3 + 1], uz = P[B * 3 + 2] - P[A * 3 + 2], vx = P[C * 3] - P[A * 3], vy = P[C * 3 + 1] - P[A * 3 + 1], vz = P[C * 3 + 2] - P[A * 3 + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [A, B, C]) if (lost[i]) { o[i * 3] += x; o[i * 3 + 1] += y; o[i * 3 + 2] += z; }
  }
  for (let i = 0; i < n; i++) if (lost[i]) { const l = Math.hypot(o[i * 3], o[i * 3 + 1], o[i * 3 + 2]); if (l > 1e-12) { o[i * 3] /= l; o[i * 3 + 1] /= l; o[i * 3 + 2] /= l; } else { o[i * 3] = o[i * 3 + 2] = 0; o[i * 3 + 1] = 1; } }
  return o;
}

export function decodeHero(pk) {
  const out = {};
  for (const [k, m] of Object.entries(pk.meta.m)) {
    const n = m.n, P = Float32Array.from(undelta(pk.i16(m.p), n, 3, true), v => v / 32767 * m.sc), c = pk.u8(m.c), e = pk.u8(m.e);
    const C = new Float32Array(n * 3), M = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) C[i * 3 + j] = SRGB[c[j * n + i]]; M[i * 4] = e[i] / 20; M[i * 4 + 1] = e[n + i] / 255; M[i * 4 + 2] = e[2 * n + i] / 255; M[i * 4 + 3] = e[3 * n + i] / 255; }
    const idx = undelta(pk.u16(m.i), m.i[1], 1);
    out[k] = { name: k, lo: m.lo, hi: m.hi, size: m.hi.map((v, i) => v - m.lo[i]), marks: m.k, parts: [{ key: 'hero', P, N: normals(pk.i8(m.nr), n, P, idx), C, M, idx }] };
  }
  return out;
}
function decodeProps(pk) {
  for (const [k, m] of Object.entries(pk.meta.m)) {
    MODELS[k] = { name: k, size: m.size, marks: {}, parts: m.parts.map(p => {
      const n = p.n, e = pk.u8(p.e), M = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { M[i * 4] = e[i] / 20; M[i * 4 + 2] = e[n + i] / 255; }
      const P = Float32Array.from(undelta(pk.i16(p.p), n, 3, true), v => v / 32767 * m.sc), idx = undelta(pk.u16(p.i), p.i[1], 1);
      return { key: p.cut ? 'propCut' : 'prop', P, N: normals(pk.i8(p.nr), n, P, idx),
        UV: Float32Array.from(undelta(pk.u16(p.t), n, 2), v => v / 65535), M, idx };
    }) };
  }
  Object.assign(CARDS, pk.meta.cards);
}

// Vertex-coloured PBR with procedural wear, chipped edges, settled dust and fur.
// aMat: emission, roughness, metal, and either edge wear (up to 0.2) or fur (0.3 to 1).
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
  const rich = POM.rich;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: tint, roughness: 1, metalness: 1 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uBake: U.uBake, uGlow: U.uGlow, uNoise: U.uNoise, uTime: U.uTime, uTorch: U.uTorch, uTorchD: U.uTorchD, uAge: U.uAge, uDustC: U.uDustC, uRim: U.uRim, uSunD: U.uSunD, uSunC: U.uSunC });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; varying vec4 vMat; varying vec3 vBk; varying vec3 vL; varying vec3 vLN; varying vec3 vW; varying vec3 vWN; ${baked ? 'attribute vec3 aBake;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=aMat; vBk=${baked ? 'aBake' : 'vec3(0.0)'}; vL=position; vLN=normal; vWN=normalize(mat3(modelMatrix)*normal);`).replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMat; varying vec3 vBk; varying vec3 vL; varying vec3 vLN; varying vec3 vW; varying vec3 vWN; uniform vec4 uTorch, uRim; uniform vec3 uTorchD; uniform vec3 uLoc; uniform float uBake, uGlow; uniform vec4 uK, uFlash; ${NOISE} ${AGE}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.z; roughnessFactor = vMat.y;
        float fur = clamp((vMat.w-0.3)/0.7,0.0,1.0); fur = vMat.w > 0.28 ? max(fur,0.05) : 0.0; float edge = vMat.w < 0.28 ? clamp(vMat.w*5.0,0.0,1.0) : 0.0; float bump = 0.0;
        { vec2 q = proj(vL, vLN)*uK.z;
          float g = nz(q*6.0), g2 = nz2(q*23.0);
          float w = uK.y*(1.0-step(0.01,vMat.x))*(1.0-step(0.01,fur));
          if (fur > 0.0) { vec2 fq = vec2(vL.x*1.3+vL.y*0.7, vL.z*0.8+vL.y)*uK.z; float f1 = nz2(fq*vec2(40.0,14.0)), f2 = nz(fq*vec2(90.0,30.0));
            diffuseColor.rgb *= mix(1.0, 0.62+0.5*f1+0.3*f2, fur); bump = (f1*0.6+f2*0.4)*fur*2.0; }
          diffuseColor.rgb *= mix(1.0, 0.8+0.4*g, w); roughnessFactor = clamp(roughnessFactor*(mix(1.0,0.7+0.6*g2,w)),0.04,1.0);
          bump += (g2-0.5)*0.5*w;
          ${rich ? `// scratches
          float scr = smoothstep(0.74,0.8,texture2D(uNoise, vec2(q.x*0.7+q.y*0.7, q.y*0.7-q.x*0.7)*vec2(0.4,9.0)).g)*w*smoothstep(0.4,0.7,g);
          roughnessFactor = clamp(roughnessFactor+scr*0.2,0.04,1.0); diffuseColor.rgb += scr*0.015;` : ''}
          // chipped edges
          if (edge > 0.01) { float chip = smoothstep(0.5,0.68,nz2(q*70.0)+g*0.3-0.15)*edge*w; diffuseColor.rgb = mix(diffuseColor.rgb, metalnessFactor > 0.5 ? vec3(0.42,0.41,0.4) : diffuseColor.rgb*1.3+0.015, chip*0.5); roughnessFactor = mix(roughnessFactor, 0.35, chip*step(0.5,metalnessFactor)); }
          // settled dust and grime
          float age = uAge.x*w*${baked ? '1.0' : '(uK.z > 2.0 ? 0.15 : 0.5)'};
          float dust = smoothstep(0.6,0.95,normalize(vWN).y)*smoothstep(0.3,0.7,g)*age*0.6;
          diffuseColor.rgb = mix(diffuseColor.rgb, uDustC*(0.8+0.4*g2), dust); roughnessFactor = mix(roughnessFactor,0.95,dust); metalnessFactor *= 1.0-dust;
          diffuseColor.rgb *= 1.0-age*0.25*smoothstep(0.55,0.8,nz(vec2(q.x*9.0,q.y*1.2)));
          ${baked ? `if (metalnessFactor > 0.25 && metalnessFactor < 0.75) { // panel seams on machinery
            vec2 cell = q*vec2(1.6,2.4); cell.x += floor(cell.y)*0.37; vec2 f = abs(fract(cell)-0.5);
            float seam = smoothstep(0.485,0.497,max(f.x,f.y))*w; float r = h21(floor(cell));
            diffuseColor.rgb *= mix(1.0,(0.92+0.16*r)*(1.0-seam*0.5),w); bump -= seam*2.0; roughnessFactor = clamp(roughnessFactor+(r-0.5)*0.15*w,0.05,1.0); }` : ''} }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${rich ? 'normal = bumpN(-vViewPosition, normal, bump, 0.0015/max(uK.z*0.5,1.0));' : ''}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uK.x*uGlow + uFlash.rgb*uFlash.a;')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += vBk*uBake+uLoc;' + TORCH)
      .replace('#include <opaque_fragment>', `{ vec3 V = normalize(vViewPosition); float fr = pow(1.0-clamp(dot(normal, V),0.0,1.0),2.5);
        if (fur > 0.0) { outgoingLight += (diffuseColor.rgb*0.6+0.04)*(irradiance*0.5+0.08)*fr*fur;
          vec3 L = (viewMatrix*vec4(uSunD.xyz,0.0)).xyz; outgoingLight += through(normal, V, L, diffuseColor.rgb*vec3(1.2,0.8,0.6))*(uSunD.w > 0.0 ? uSunC : uLoc*0.4)*fur*0.5; }
        ${baked ? '' : 'outgoingLight += uRim.rgb*uRim.a*fr*fr*0.5*(0.3+diffuseColor.rgb*2.0);'} }
      ${CLEAN}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'es-hero' + baked + rich; m.userData.u = u; return m;
}

let job, built;
export async function loadModels() {
  const [a, n] = await (job ||= Promise.all([loadPack('models/hero.bin'), loadPack('models/props.bin'), loadTex('models/props.webp', { max: LITE.on ? 1024 : 4096 }), loadTex('models/props_n.webp', { srgb: false, max: LITE.on ? 512 : 2048 })]).then(([h, p, a, n]) => {
    Object.assign(MODELS, decodeHero(h)); decodeProps(p); return [a, n];
  }).catch(e => { job = null; throw e; }));
  const key = LITE.on + ':' + POM.rich; if (built === key) return; built = key;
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
