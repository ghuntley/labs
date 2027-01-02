// Blender-built hero models and simplified scanned props.
import * as THREE from './three.js';
import { loadPack, loadTex } from './assets.js';
import { U, LITE, NOISE, propMat, decalMat, loadWear, LIT_MAPS, LIT_END, RIM, KEY } from './materials.js';
import { G, BUDGET, COMMON } from './relief.js';

export const MODELS = {}; export const CARDS = {}; export const PROP_MATS = {};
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
    for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) C[i * 3 + j] = SRGB[c[j * n + i]]; M[i * 4] = e[i] / 20; M[i * 4 + 1] = e[n + i] / 255; M[i * 4 + 2] = e[2 * n + i] / 255; M[i * 4 + 3] = e[3 * n + i]; }
    const F = Float32Array.from(undelta(pk.u16(m.f), n, 4), v => v / 1000);
    out[k] = { name: k, lo: m.lo, hi: m.hi, size: m.hi.map((v, i) => v - m.lo[i]), marks: m.k, parts: [{ key: 'hero', P, N: normals(pk.i8(m.nr), n), C, M, F, idx: undelta(pk.u16(m.i), m.i[1], 1) }] };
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
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of MODELS[k].parts) for (let i = 0; i < p.P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p.P[i]); hi[i % 3] = Math.max(hi[i % 3], p.P[i]); }
    Object.assign(MODELS[k], { lo, hi });
  }
  Object.assign(CARDS, pk.meta.cards);
}

// Vertex-coloured PBR for the modelled machines and furniture. Each flat face knows its own rectangle,
// so edges wear, panels get seams and screws, and every kind of stuff gets its own grain.
// vMat.w: 0 paint, 1 wood, 2 cloth, 3 plain, 4 leaf or thin cloth, 5 seamed casing.
export function heroMat({ baked = true, tint = '#ffffff', glow = 1, wear = 1, scale = 1 } = {}) {
  const u = { uK: { value: new THREE.Vector4(glow, wear, scale, 0) }, uFlash: { value: new THREE.Vector4() }, uLoc: { value: new THREE.Vector3() }, uLocK: { value: new THREE.Vector3() } };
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
  const V = 'varying vec4 vMat; varying vec3 vBake; varying vec3 vKey; varying vec3 vL; varying vec3 vLN; varying vec3 vW; varying vec3 vWN; varying vec4 vF; varying vec2 vH;';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, G, { uBake: U.uBake, uGlow: U.uGlow, uNoise: U.uNoise, uTime: U.uTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; attribute vec4 aEdge; ${V} uniform vec3 uLocK; ${baked ? 'attribute vec3 aBake; attribute vec3 aKey;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=aMat; vBake=${baked ? 'aBake' : 'vec3(0.0)'}; vKey=${baked ? 'aKey' : 'uLocK'}; vL=position; vLN=normal; vF=aEdge; vH=${baked ? 'uv' : 'vec2(position.y+0.5, 0.37)'};
        { mat4 pm = modelMatrix;
        #ifdef USE_INSTANCING
          pm = modelMatrix*instanceMatrix;
        #endif
          vW = (pm*vec4(position,1.0)).xyz; vWN = normalize(mat3(pm)*normal); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${V} uniform vec3 uLoc; uniform float uBake, uGlow; uniform vec4 uK, uFlash; ${NOISE} ${COMMON}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.z; roughnessFactor = vMat.y;
        float cav = 1.0, selfSh = 1.0, sss = 0.0; vec2 bend = vec2(0.0); vec2 fb = vec2(0.0);
        vec3 N0 = normalize(vWN); vec3 an = abs(vLN);
        vec2 q = (an.x>an.y&&an.x>an.z ? vL.zy : an.y>an.z ? vL.xz : vL.xy)*uK.z + vH.y*7.0;
        float foot = length(fwidth(vL)); float near_ = 1.0 - smoothstep(0.004, 0.02, foot);
        // frame of the face, for bending normals along it
        vec3 fdx = dFdx(-vViewPosition), fdy = dFdy(-vViewPosition); vec2 fux = dFdx(vF.xy), fuy = dFdy(vF.xy);
        { float kind = floor(vMat.w + 0.5); float w = uK.y*(1.0-step(0.01,vMat.x));
          bool framed = vF.z > 0.0; vec2 ext = vF.zw; vec2 fp = vF.xy; vec2 fe = min(fp, ext - fp); float e = framed ? min(fe.x, fe.y) : 1.0;
          vec3 wr = texture2D(uWear, q*1.3).rgb; vec3 w2 = texture2D(uWear2, q*2.1).rgb; vec3 gr = texture2D(uGrain, q*0.8).rgb;
          float g = nz(q*6.0);
          if (kind == 1.0) { // wood
            vec2 wq = framed && ext.y > ext.x ? q.yx : q; float wd = texture2D(uGrain, wq*vec2(0.5, 0.9)).r;
            diffuseColor.rgb *= mix(1.0, 0.65 + 0.7*wd, w); roughnessFactor += (wd - 0.5)*0.2*w; bend = vec2(0.0, (wd - 0.5)*0.15);
          } else if (kind == 2.0) { // cloth and leather
            float cl = texture2D(uGrain, q*2.5).g;
            diffuseColor.rgb *= mix(1.0, (0.8 + 0.4*g)*(0.85 + 0.3*cl*near_ + 0.15*(1.0-near_)), w); bend = (w2.rg - 0.5)*0.5 + (cl - 0.5)*0.3*near_; sss = 0.15;
          } else if (kind == 4.0) { sss = 0.8; diffuseColor.rgb *= 0.85 + 0.3*g; bend = (w2.rg - 0.5)*0.6; }
          else if (kind != 3.0) {
            diffuseColor.rgb *= mix(1.0, 0.9+0.2*g, w);
            roughnessFactor += ((wr.r - 0.5)*0.3 + wr.g*0.3)*w; bend = (w2.rg - 0.5)*0.22*w;
            diffuseColor.rgb += wr.g*0.03*w*near_;
          }
          if (kind == 5.0 && framed && min(ext.x, ext.y) > 0.45) { // casing: an inset panel, joints and corner screws
            vec2 n = max(floor(ext/vec2(0.9, 1.1) + 0.5), 1.0); vec2 cell = ext/n; vec2 c = mod(fp, cell); vec2 ce = min(c, cell - c) - 0.035;
            float sd = min(ce.x, ce.y); float aa = max(foot, 0.0015);
            float sm = (1.0 - smoothstep(0.002, 0.004 + aa, abs(sd)))*near_;
            diffuseColor.rgb *= 1.0 - sm*0.6; cav *= 1.0 - sm*0.5;
            vec2 dir = ce.x < ce.y ? vec2(sign(c.x - cell.x*0.5), 0.0) : vec2(0.0, sign(c.y - cell.y*0.5));
            fb += dir*sign(sd)*(1.0 - smoothstep(0.0, 0.008, abs(sd)))*0.6*near_;
            vec2 sc = ce - 0.025; float sr = length(sc); float screw = (1.0 - smoothstep(0.006, 0.007 + aa, sr))*near_;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5), screw); metalnessFactor = mix(metalnessFactor, 1.0, screw); roughnessFactor = mix(roughnessFactor, 0.35, screw);
            fb += sc/0.007*screw*sign(cell*0.5 - c)*0.5;
            e = min(e, abs(sd) + 0.01);
          }
          if (kind != 3.0 && kind != 4.0) {
            // grime low down and in streaks, dust on top
            float grime = uAge.x*w; float wall = 1.0 - abs(N0.y);
            float dirt = clamp(((1.0 - smoothstep(0.0, 0.4, vH.x + (gr.b - 0.5)*0.4))*0.7 + smoothstep(0.6, 0.95, w2.b)*wall*(0.08 + 0.4*uAge.z) + smoothstep(0.65, 0.95, gr.b)*0.25)*grime, 0.0, 1.0);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.55, 0.5, 0.45), dirt); roughnessFactor = mix(roughnessFactor, 0.85, dirt*0.6);
            float dust = uAge.w*w*smoothstep(0.7, 0.95, N0.y)*(0.3 + 0.7*wr.r);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.38, 0.35), dust*0.3); roughnessFactor = mix(roughnessFactor, 0.9, dust*0.5);
            // chipped and rubbed edges
            float chip = texture2D(uWear, q*3.7).b;
            float reach = min(0.004 + 0.014*smoothstep(0.4, 1.0, wr.r), min(ext.x, ext.y)*0.12 + 0.003)*min(uAge.y*w*1.2, 1.2);
            float worn = framed ? smoothstep(0.55, 0.7, (1.0 - e/max(reach, 1e-4))*0.75 + chip*0.6)*step(0.0005, reach) : 0.0;
            worn *= mix(0.3, 1.0, near_);
            if (kind == 1.0 || kind == 2.0) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.4 + 0.02, worn*0.5); }
            else { diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(0.55, 0.55, 0.57), 0.8), worn*0.7); metalnessFactor = mix(metalnessFactor, 0.9, worn*0.7); roughnessFactor = mix(roughnessFactor, 0.4, worn); }
          }
          if (framed && ext.x > 0.01) { vec2 b = (1.0 - smoothstep(0.0, max(0.008, foot), fe))*sign(fp - ext*0.5); fb += b*0.5; }
          roughnessFactor = clamp(roughnessFactor, 0.04, 1.0); bend *= w; }`)
      .replace('#include <normal_fragment_maps>', `{ vec3 T = normalize(cross(abs(normal.y) < 0.99 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0), normal)); vec3 B = cross(normal, T);
        vec3 off = T*bend.x + B*bend.y;
        float det = fux.x*fuy.y - fuy.x*fux.y;
        if (abs(det) > 1e-12) { vec3 fu = (fdx*fuy.y - fdy*fux.y)/det, fv = (fdy*fux.x - fdx*fuy.x)/det; off += normalize(fu + 1e-7)*fb.x + normalize(fv + 1e-7)*fb.y; }
        normal = normalize(normal + off); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uK.x*uGlow + uFlash.rgb*uFlash.a;')
      .replace('#include <lights_fragment_begin>', `${KEY}\n#include <lights_fragment_begin>`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${LIT_MAPS}\nirradiance += uLoc*keyed(normal, nonPerturbedNormal, keyV, keyL);`)
      .replace('#include <aomap_fragment>', `{ float occ = cav*${baked ? 'contact(vW, N0)' : '1.0'}; ${LIT_END} }`)
      .replace('#include <opaque_fragment>', `{ float rimK = 1.0; ${RIM} }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'p1-hero' + baked; m.userData.u = u; return m;
}

let job, built;
export async function loadModels() {
  const [a, n, d] = await (job ||= Promise.all([loadPack('models/hero.bin'), loadPack('models/props.bin'), loadTex('models/props.webp', { max: LITE.on ? 1024 : 4096 }), loadTex('models/props_n.webp', { srgb: false, max: LITE.on ? 512 : 2048 }), loadTex('mat/decals.webp', { max: LITE.on ? 64 : 1024 })]).then(([h, p, a, n, d]) => {
    Object.assign(MODELS, decodeHero(h)); decodeProps(p); return [a, n, d];
  }).catch(e => { job = null; throw e; }));
  await loadWear();
  const now = LITE.on + ':' + BUDGET.rich; if (built === now) return; built = now;
  PROP_MATS.hero = heroMat(); PROP_MATS.prop = propMat(a, LITE.on ? null : n); PROP_MATS.propCut = propMat(a, LITE.on ? null : n, true); PROP_MATS.decal = decalMat(d);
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
    if (p.F) g.setAttribute('aEdge', new THREE.BufferAttribute(p.F, 4));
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
