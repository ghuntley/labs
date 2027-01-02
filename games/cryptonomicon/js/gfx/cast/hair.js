// Strand hair for the leads. Locks grown by tests/cryptonomicon/art/cast_hair.py become
// ribbons here, drawn in two passes: solid cores, then soft edges blended over them.
import * as THREE from '../three.js';
import { loadPack, loadImage } from '../assets.js';
import { patch, imageTex, quality } from '../materials.js';
import { light, rimK, glf } from '../lighting.js';
import { T } from '../../../core/tuning.js';

export const GROOMS = new Set('lawrence randy avi root oldroot amy doug glory alan rudy mary cantrell comstock julieta'.split(' '));
// share of the locks grown, and whether soft edges get a second pass
export const HAIR_BUDGET = [{ share: 0, soft: false }, { share: 0.35, soft: false }, { share: 0.8, soft: true }, { share: 1, soft: true }];
export const hairBudget = (q = quality()) => HAIR_BUDGET[q.lite ? 0 : q.fine ? 3 : q.detail > 1 ? 2 : 1];

const tStrands = { value: null };
let atlas;
const cache = new Map();

export function loadGroom(head) {
  const B = hairBudget(); if (!B.share || !GROOMS.has(head)) return Promise.resolve(null);
  atlas ||= loadImage('ext/cast/strands.webp', quality().tex <= 256 ? 512 : 0).then(im => { tStrands.value = imageTex(im, { srgb: false, repeat: false }); }).catch(e => { atlas = null; throw e; });
  if (!cache.has(head)) cache.set(head, Promise.all([loadPack(`ext/cast/hair_${head}.bin`), atlas]).then(([pk]) => ({ m: pk.meta, P: Float32Array.from(pk.i16(pk.meta.p), v => v / 32767 * 2), N: Float32Array.from(pk.i8(pk.meta.n), v => v / 127), M: pk.u8(pk.meta.m) })).catch(e => { cache.delete(head); console.warn(e); return null; }));
  return cache.get(head);
}

// Expand centre lines into ribbons in the figure's bind space.
export function ribbons(G, f, share = 1, hat = false) {
  const h = f.head, off = [0, 1, 2].map(k => f.J[15 + k] - h.m.at[k]);
  let nv = 0, ni = 0; const keep = [];
  { let c = 0, v = 0; for (const [n, K] of G.m.groups) { for (let i = 0; i < n; i++, c++, v += K) { const kind = G.M[c * 5 + 4]; if ((hat && !kind) || (G.M[c * 5 + 3] / 255) > share) continue; keep.push(c, v, K); nv += K * 2; ni += (K - 1) * 6; } } }
  if (!nv) return null;
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), Tg = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), A = new Float32Array(nv * 4), Mo = new Float32Array(nv).fill(-1);
  const I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  // beard locks ride on the skin beneath them
  let near = null;
  const skinAt = (x, y, z) => {
    if (!near) { near = []; for (let i = 0; i < h.n; i++) if (h.C[i] === 0 && h.M[i] >= 0) near.push(i); }
    let best = -1, bd = 1e9; for (const i of near) { const d = (h.P[i * 3] - x) ** 2 + (h.P[i * 3 + 1] - y) ** 2 + (h.P[i * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return best < 0 ? -1 : h.M[best];
  };
  const wide = 1 / Math.sqrt(share);
  let o = 0, q = 0;
  for (let k = 0; k < keep.length; k += 3) {
    const c = keep[k], v0 = keep[k + 1], K = keep[k + 2], M = G.M.subarray(c * 5, c * 5 + 5);
    const w = M[0] / 10000 * wide, tile = M[1], layer = M[2] / 255, rnd = M[3] / 255, kind = M[4];
    const mo = kind ? skinAt(G.P[v0 * 3], G.P[v0 * 3 + 1], G.P[v0 * 3 + 2]) : -1, base = o;
    for (let i = 0; i < K; i++) {
      const a = (v0 + i) * 3, b = (v0 + Math.max(0, i - 1)) * 3, d = (v0 + Math.min(K - 1, i + 1)) * 3, s = i / (K - 1);
      let tx = G.P[d] - G.P[b], ty = G.P[d + 1] - G.P[b + 1], tz = G.P[d + 2] - G.P[b + 2]; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const nx = G.N[a], ny = G.N[a + 1], nz = G.N[a + 2];
      let sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
      const hw = w * 0.5 * (0.7 + 0.3 * Math.sin(Math.min(1, s * 2) * 1.57)) * (1 - 0.45 * s);
      for (let e = 0; e < 2; e++, o++) {
        const g = e ? 1 : -1;
        P[o * 3] = G.P[a] + off[0] + sx * hw * g; P[o * 3 + 1] = G.P[a + 1] + off[1] + sy * hw * g; P[o * 3 + 2] = G.P[a + 2] + off[2] + sz * hw * g;
        N[o * 3] = nx + sx * g * 0.25; N[o * 3 + 1] = ny + sy * g * 0.25; N[o * 3 + 2] = nz + sz * g * 0.25;
        Tg[o * 3] = tx; Tg[o * 3 + 1] = ty; Tg[o * 3 + 2] = tz;
        UV[o * 2] = (tile + (e ? 0.97 : 0.03)) / 8; UV[o * 2 + 1] = 0.005 + s * 0.99;
        A[o * 4] = s; A[o * 4 + 1] = layer; A[o * 4 + 2] = rnd; A[o * 4 + 3] = kind; Mo[o] = mo;
      }
      if (i) { const p = base + (i - 1) * 2; I.set([p, p + 1, p + 2, p + 1, p + 3, p + 2], q); q += 6; }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [n, arr, s] of [['position', P, 3], ['normal', N, 3], ['aTan', Tg, 3], ['uv', UV, 2], ['aLock', A, 4], ['aMo', Mo, 1]]) g.setAttribute(n, new THREE.BufferAttribute(arr, s));
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, f.eye[1], 0), 0.5);
  return g;
}

const srgb = a => new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);

function material(u, soft) {
  const q = quality();
  const m = new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide, transparent: soft, depthWrite: !soft, alphaToCoverage: !soft && q.msaa > 0 && !u.soft });
  return patch(m, `groom${soft ? 1 : 0}${u.soft ? 1 : 0}`, sh => {
    Object.assign(sh.uniforms, u.u, { tStrands });
    sh.vertexShader = `attribute vec3 aTan; attribute vec4 aLock; attribute float aMo; varying vec2 vHUv; varying vec4 vLock; varying vec3 vTan;
uniform highp sampler2D tMorph; uniform vec2 uMorph[${u.max}]; uniform int uNM; uniform float uMorphN; uniform vec3 uSway, uEye, uAt;\n` + sh.vertexShader
      .replace('#include <begin_vertex>', `vec3 transformed = position; vHUv = uv; vLock = aLock;
if (aMo >= 0.0) for (int i = 0; i < ${u.max}; i++) { if (i >= uNM) break; int t = int(uMorph[i].x * uMorphN + aMo + 0.5); transformed += texelFetch(tMorph, ivec2(t & 1023, t >> 10), 0).xyz * uMorph[i].y; }
float loose = aLock.w > 0.5 ? 0.0 : aLock.x * aLock.x * (0.4 + smoothstep(0.0, 0.2, uEye.y - position.y) * 1.6);
transformed += uSway * loose - uAt;`)
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvTan = normalize(normalMatrix * aTan);');
    sh.fragmentShader = `uniform sampler2D tStrands; uniform vec3 uHairC, uBeardC, uKeyD, uKeyC, uAmb, uFlash, uRim; uniform float uCap, uWet;
varying vec2 vHUv; varying vec4 vLock; varying vec3 vTan;\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `vec3 st = texture2D(tStrands, vHUv).rgb;
vec2 tsz = vHUv * 1024.0; float mip = max(0.0, 0.5 * log2(max(max(dot(dFdx(tsz), dFdx(tsz)), dot(dFdy(tsz), dFdy(tsz))), 1e-8)));
float ha = min(1.0, st.b * (1.0 + mip * 0.15)) * (vLock.w > 0.5 ? 0.5 : 0.9) * smoothstep(0.0, 0.25, vLock.x);
float hi = st.r;
// even black hair returns some light, which lets its shape read
vec3 hc = (vLock.w > 0.5 ? uBeardC : uHairC) + vec3(0.008, 0.0065, 0.0055);
hc *= (0.6 + 0.8 * hi) * mix(0.7, 1.1, vLock.x) * mix(0.8, 1.08, vLock.y) * (0.92 + 0.16 * vLock.z) * (1.0 - 0.3 * uWet);
diffuseColor.rgb = hc;`)
      .replace('#include <alphatest_fragment>', soft ? 'if (ha >= 0.6 || ha < 0.03) discard; diffuseColor.a = ha / 0.6;'
        : u.soft ? 'if (ha < 0.6) discard; diffuseColor.a = 1.0;'
        : `#ifdef ALPHA_TO_COVERAGE
diffuseColor.a = saturate((ha - 0.35) / max(fwidth(ha), 0.05) + 0.5); if (diffuseColor.a < 0.03) discard;
#else
if (ha < 0.4 + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * 0.3) discard;
#endif`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float fr = 1.0 - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += uFlash * (0.4 + fr * fr) + uRim * fr * fr * fr; }');
    light(sh, {
      rim: true, cap: 'uCap',
      pars: `vec3 hT; float hShift, hK;
float lobe(vec3 t, vec3 h, float e) { float d = dot(t, h); return pow(sqrt(max(1.0 - d * d, 0.0)), e) * smoothstep(-1.0, 0.0, d); }`,
      // light off a fibre: a sharp white lobe shifted toward the root and a broad tinted one toward the tip
      direct: `{ vec3 H = normalize(l.direction + V); float vis = smoothstep(-0.3, 0.4, nl) * lxAO;
  o.directDiffuse += l.color * m.diffuseContribution * RECIPROCAL_PI * (pow(saturate(nl * 0.6 + 0.4), 2.0) * 1.2 - saturate(nl));
  float s1 = lobe(normalize(hT + N * (hShift - 0.08)), H, 120.0), s2 = lobe(normalize(hT + N * (hShift + 0.14)), H, 24.0);
  o.directSpecular += l.color * vis * hK * (vec3(s1 * 0.022) + s2 * 0.35 * (m.diffuseContribution + 0.012));
  o.directDiffuse += l.color * (m.diffuseContribution + 0.01) * pow(saturate(dot(V, -l.direction)), 5.0) * 0.25 * vLock.y; }`,
      mat: 'material.specularColor = vec3(0.0); material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;',
      pre: `hT = normalize(vTan); hShift = (hi - 0.5) * 0.35; hK = (0.5 + hi) * ${glf(T.hairSheenK)} * (vLock.w > 0.5 ? 0.35 : 1.0);
lxAO = mix(0.6, 1.0, vLock.x) * mix(0.75, 1.0, vLock.y); lxRim = ${glf(rimK(0.8))};`,
      maps: `irradiance *= uAmb; radiance = vec3(0.0);
      if (uKeyC.r + uKeyC.g + uKeyC.b > 0.0) { IncidentLight kl; kl.direction = normalize((viewMatrix * vec4(uKeyD, 0.0)).xyz); kl.color = uKeyC; kl.visible = true;
        RE_Direct(kl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`,
    });
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalDiffuse =', `{ float fr = 1.0 - abs(dot(geometryNormal, geometryViewDir));
      reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * fr * fr * 0.5 + irradiance * 0.004 * fr * lxAO; reflectedLight.indirectSpecular = vec3(0.0); }
      vec3 totalDiffuse =`);
  });
}

// -> a group to hang on the head bone, or null
export function groom(f, u, look, max) {
  const G = f.groom; if (!G) return null;
  const B = hairBudget(), key = `${B.share}${look.hat ? 'h' : ''}`;
  f.locks ||= {};
  if (!(key in f.locks)) f.locks[key] = ribbons(G, f, B.share, !!look.hat);
  const g = f.locks[key]; if (!g) return null;
  const tint = c => { const k = srgb(c); if (look.hair != null) { const d = new THREE.Color(look.hair); k.lerp(d.multiplyScalar(d.g > k.g * 1.6 ? 0.7 : 0.9), look.hairK ?? 1); } return k; };
  const U = { soft: B.soft, max, u: { tMorph: u.tMorph, uMorph: u.uMorph, uNM: u.uNM, uMorphN: u.uMorphN, uSway: u.uSway, uEye: u.uEye, uKeyD: u.uKeyD, uKeyC: u.uKeyC, uAmb: u.uAmb, uCap: u.uCap, uFlash: u.uFlash, uRim: u.uRim,
    uHairC: { value: tint(G.m.col) }, uBeardC: { value: tint(G.m.beard) }, uAt: { value: new THREE.Vector3(f.J[15], f.J[16], f.J[17]) } } };
  const grp = new THREE.Group(), core = new THREE.Mesh(g, material(U, false));
  core.castShadow = false; core.receiveShadow = true; core.frustumCulled = false; grp.add(core);
  if (B.soft) { const s = new THREE.Mesh(g, material(U, true)); s.receiveShadow = true; s.frustumCulled = false; s.renderOrder = 2; grp.add(s); }
  return grp;
}
