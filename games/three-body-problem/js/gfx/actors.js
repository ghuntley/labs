// Skinned people driven by retargeted motion. Model space: +y up, facing +z.
import * as THREE from './three.js';
import { clamp, lerp, damp, smooth, wrap } from '../util.js';
import { loadPack, loadBitmap, bitmapTexture, texOpts } from './assets.js';
import { patch } from './mats.js';
import { microTex, kinds, SKIN_V, SKIN_VMAIN, SKIN_F, SKIN_DIRECT, SKIN_MAP } from './skin.js';
import { Face } from '../acting.js';
import { T } from '../tuning.js';

export const LIB = { clips: null, bodies: new Map(), jobs: new Map(), B: {}, NB: 27, PAR: [] };

export function setClips(pk) {
  const { bones, par, clips } = pk.meta;
  LIB.NB = bones.length; LIB.PAR = par; LIB.names = bones;
  LIB.B = Object.fromEntries(bones.map((b, i) => [b, i]));
  LIB.q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767);
  LIB.h = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
  LIB.clips = clips; for (const k in clips) clips[k].name = k;
  LIB.upper = Float32Array.from(bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.5 : 1));
  LIB.armR = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)R$/.test(b) ? 1 : 0));
  LIB.armL = Float32Array.from(bones, b => (/^(clav|ua|fa|hand|fing2?)L$/.test(b) ? 1 : 0));
}
export const loadClips = () => LIB.job ||= loadPack('anim.bin', false).then(setClips).catch(e => { LIB.job = null; throw e; });

export function decodeBody(pk) {
  const m = pk.meta, n = m.nv;
  const P = pk.i16(m.p), N = pk.i8(m.n), J = pk.u8(m.j), W = pk.u8(m.w), I = pk.u16(m.i);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), ji = new Uint16Array(n * 4), jw = new Float32Array(n * 4);
  for (let k = 0; k < 5; k++) {
    let a = 0; const o = k * n;
    for (let i = 0; i < n; i++) {
      a += P[o + i];
      if (k < 3) pos[i * 3 + k] = m.lo[k] + a / 4095 * (m.hi[k] - m.lo[k]); else uv[i * 2 + k - 3] = a / 4095;
    }
  }
  for (let k = 0; k < 3; k++) { let a = 0; for (let i = 0; i < n; i++) { a += N[k * n + i]; nor[i * 3 + k] = a / 63; } }
  for (let i = 0; i < n; i++) {
    let t = 0;
    for (let k = 0; k < 4; k++) { ji[i * 4 + k] = J[k * n + i]; const w = k < 3 ? W[k * n + i] : 63 - t; t += w; jw[i * 4 + k] = w / 63; }
  }
  const idx = new Uint16Array(I.length); let hi = 0;
  for (let i = 0; i < I.length; i++) { const v = hi + 1 - I[i]; idx[i] = v; if (v > hi) hi = v; }
  return { pos, nor, uv, ji, jw, idx };
}

export function loadBody(name) {
  if (LIB.jobs.has(name)) return LIB.jobs.get(name);
  const job = Promise.all([loadClips(), loadPack(`cast/${name}.bin`, false), loadBitmap(`cast/${name}.webp`, texOpts.max * 2),
    texOpts.max > 256 ? loadBitmap(`cast/${name}_n.webp`, texOpts.detail ? texOpts.max : 512) : null]).then(([, pk, img, nimg]) => {
    const d = decodeBody(pk), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(d.ji, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(d.jw, 4));
    g.setIndex(new THREE.BufferAttribute(d.idx, 1));
    // where skin can show: face, neck, hands, forearms
    const bare = new Float32Array(d.pos.length / 3), where = LIB.names.map(b => (/^(head|jaw|neck|hand|fing)/.test(b) ? 1 : /^fa/.test(b) ? 0.8 : /^(ua|sh)/.test(b) ? 0.5 : 0));
    const E = pk.meta.eye, head = LIB.B.head;
    for (let i = 0; i < bare.length; i++) {
      for (let k = 0; k < 4; k++) bare[i] += where[d.ji[i * 4 + k]] * d.jw[i * 4 + k];
      // hair covers the crown and the back of the head
      if (E && d.ji[i * 4] === head) bare[i] *= (1 - smooth(E[1] + 0.03, E[1] + 0.07, d.pos[i * 3 + 1])) * smooth(E[2] - 0.13, E[2] - 0.08, d.pos[i * 3 + 2]);
    }
    g.setAttribute('aBare', new THREE.BufferAttribute(bare, 1));
    if (pk.meta.k) g.setAttribute('aKind', new THREE.BufferAttribute(kinds(pk.u8(pk.meta.k), bare.length), 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6);
    const map = bitmapTexture(img, { repeat: false });
    const nmap = nimg && bitmapTexture(nimg, { srgb: false, repeat: false });
    const face = pk.meta.shapes && texOpts.max > 256 ? faceShapes(pk, g) : null;
    const def = { name, g, map, nmap, face, body: !!(pk.meta.k && nmap), iris: new THREE.Vector4(...(pk.meta.iris || [0, 0, 1, 1])), skin: skinTone(img, d), J: pk.meta.J, leg: pk.meta.J[1], female: !!pk.meta.f, eye: pk.meta.eye, top: pk.meta.top };
    LIB.bodies.set(name, def); return def;
  });
  job.catch(() => LIB.jobs.delete(name));
  LIB.jobs.set(name, job);
  return job;
}
// Facial shapes in a small table: one texel per shape for each moving vertex, several vertices to a row.
const PER_ROW = 8;
function faceShapes(pk, g) {
  const m = pk.meta, si = pk.u16(m.si), sd = pk.i8(m.sd), n = si.length, K = m.shapes.length, rows = Math.ceil(n / PER_ROW);
  const data = new Uint8Array(rows * PER_ROW * K * 4), row = new Float32Array(m.nv);
  for (let i = 0, v = 0; i < n; i++) {
    v += si[i]; row[v] = i + 1;
    for (let k = 0; k < K; k++) for (let c = 0; c < 3; c++) data[(i * K + k) * 4 + c] = sd[(k * 3 + c) * n + i] + 128;
  }
  const tex = new THREE.DataTexture(data, K * PER_ROW, rows); tex.needsUpdate = true;
  g.setAttribute('aFace', new THREE.BufferAttribute(row, 1));
  return { tex, K, names: m.shapes };
}
// The chroma of this person's skin, read off the backs of the hands.
function skinTone(img, d) {
  const tone = new THREE.Vector3(0.45, 0.31, 0.24);
  try {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, S, S);
    const px = x.getImageData?.(0, 0, S, S)?.data; if (!px) return tone;
    const hands = new Set(['handL', 'handR', 'fingL', 'fingR'].map(b => LIB.B[b])); let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.uv.length / 2; i++) {
      if (!hands.has(d.ji[i * 4])) continue;
      const o = (Math.min(S - 1, Math.floor(d.uv[i * 2 + 1] * S)) * S + Math.min(S - 1, Math.floor(d.uv[i * 2] * S))) * 4;
      r += px[o]; g += px[o + 1]; b += px[o + 2];
    }
    const t = r + g + b; if (t > 0 && r > g && g >= b * 0.9 && r / t > 0.36) tone.set(r / t, g / t, b / t);
  } catch { /* keep the usual tone */ }
  return tone;
}
export function trimBodies(keep, max = 14) {
  if (LIB.bodies.size <= max) return;
  for (const [n, d] of LIB.bodies) {
    if (LIB.bodies.size <= max) break;
    if (keep.has(n)) continue;
    d.g.dispose(); d.map.dispose(); d.map.image.close?.(); d.nmap?.dispose(); d.nmap?.image.close?.(); d.face?.tex.dispose();
    LIB.bodies.delete(n); LIB.jobs.delete(n);
  }
}

// Shared look controls for every figure in the scene.
export const actorLook = { uRim: { value: new THREE.Color(0.1, 0.12, 0.16) }, uTime: { value: 0 }, uFill: { value: 0.0 } };

const FX_MAP = `diffuseColor.rgb *= uTint;
        if (uFx.x > 0.0) { float l = dot(diffuseColor.rgb, vec3(.3,.59,.11)); vec3 c = floor(vObj * 90.0);
          float n = fract(sin(dot(c, vec3(12.9,78.2,37.7)) + floor(uTime*10.0)) * 43758.5);
          l = clamp((l * 1.6 + 0.04) * (0.75 + 0.5*n), 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l), uFx.x); }`;
const FX_GLOW = `
          if (uFx.x > 0.0) totalEmissiveRadiance += diffuseColor.rgb * 0.35 * uFx.x;
          if (uFx.y > 0.0) { diffuseColor.a = clamp((1.0 - uFx.y) * (0.75 + fr), 0.0, 1.0); totalEmissiveRadiance += vec3(0.3,0.42,0.5) * fr * uFx.y; }
          if (uFx.z > 0.0) { float l = dot(diffuseColor.rgb, vec3(.3,.59,.11)); totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * (0.5 + l * 2.5 + fr * 4.0) * uFx.z; diffuseColor.rgb *= 1.0 - min(uFx.z, 1.0); } }`;

// People, whose every vertex says what it is made of.
function personFrag(soft) {
  return [
    ['#include <map_fragment>', `${SKIN_MAP}
        vec3 nT = texture2D(normalMap, vNormalMapUv).xyz;
        float isGlow = step(nT.b, .05), isMet = step(.07, nT.b) * step(nT.b, .225);
        float plain = (1.0 - isMet) * (1.0 - isGlow); kSkin *= plain; kHair *= plain;
        ${FX_MAP}`],
    ...(soft ? [['#include <alphatest_fragment>', `{ float aw = max(fwidth(diffuseColor.a), 1e-3); diffuseColor.a = clamp((diffuseColor.a - 0.42) / aw + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.02) discard; }`]] : []),
    ['#include <roughnessmap_fragment>', `float roughnessFactor = mix(clamp((nT.b - .25) / .75, .15, 1.), clamp((nT.b - .1) * 10., .12, .8), isMet);
        kCloth = plain * (1.0 - kSkin - kHair) * (1.0 - kEye) * (1.0 - kMouth) * smoothstep(0.6, 0.8, roughnessFactor);`],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = isMet * .85;'],
    ['#include <normal_fragment_maps>', `{ vec3 mapN; mapN.xy = nT.xy * 2.0 - 1.0; mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy)));
        mapN.xy *= normalScale; vec3 pn = tbn * mapN; float pl = dot(pn, pn); if (pl > 1e-8 && pl < 1e8) normal = pn * inversesqrt(pl);
        // pores and weave, seen only up close
        vec3 an = abs(vObjN); vec2 muv = an.z > an.x && an.z > an.y ? vObj.xy : an.x > an.y ? vObj.zy : vObj.xz;
        float near = 1.0 - smoothstep(0.8, 2.6, length(vViewPosition));
        vec4 mp = texture2D(tMicro, muv * 38.0), mw = texture2D(tMicro, muv * 22.0);
        kShift = (texture2D(tMicro, vec2(vObj.x * 14.0 + vObj.z * 11.0, vObj.y * 1.5)).a - 0.8) * 0.25;
        vec2 tilt = (mp.xy - 0.5) * 0.35 * kSkin * near + (vec2(mw.b, texture2D(tMicro, muv * 22.0 + 0.004).b) - 0.6) * 0.25 * kCloth * near;
        vec3 mn = normal - (tbn[0] * tilt.x + tbn[1] * tilt.y); float ml = dot(mn, mn); if (ml > 1e-8 && ml < 1e8) normal = mn * inversesqrt(ml);
        kCav = mix(1.0, 0.75 + 0.28 * mp.a, near * kSkin);
        roughnessFactor = clamp(roughnessFactor + (0.8 - mp.a) * 0.25 * near * kSkin, 0.1, 1.0);
        diffuseColor.rgb *= 1.0 + (mw.b - 0.6) * 0.12 * kCloth * near;
        vec3 fl = vFlow - nonPerturbedNormal * dot(vFlow, nonPerturbedNormal); float fll = dot(fl, fl); kT = fll > 1e-6 ? fl * inversesqrt(fll) : vec3(0.0, 1.0, 0.0);
        if (kEye > 0.5) { normal = nonPerturbedNormal; roughnessFactor = 0.08; }
        if (kMouth > 0.5) kOcc = 0.55; }`],
    ['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 3.0 * isGlow;
        gSss = vec4(0.5, 0.25, 0.17, kSkin * 0.7); gSssN = normalize(mix(nonPerturbedNormal, normal, 0.3)); gThru = 0.12;
        { float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          vec3 V = normalize(vViewPosition), kv = mat3(viewMatrix) * uKey;
          float sideK = kv.x < 0.0 ? -1.0 : 1.0;
          vec3 k1 = normalize(vec3(0.8 * sideK, 0.55, -0.45)), k2 = normalize(vec3(-0.8 * sideK, 0.3, -0.5));
          float kick = clamp(dot(nonPerturbedNormal, k1), 0.0, 1.0) * 1.5 + clamp(dot(nonPerturbedNormal, k2), 0.0, 1.0) * 0.7;
          float back = clamp(-dot(kv, V), 0.0, 1.0) * clamp(dot(nonPerturbedNormal, kv) + 0.3, 0.0, 1.0);
          float edge = pow(1.0 - clamp(dot(normalize(mix(nonPerturbedNormal, normal, 0.5)), V), 0.0, 1.0), 2.5);
          totalEmissiveRadiance += uRim * edge * (0.35 + kick + back) * (0.25 + diffuseColor.rgb * 2.0) * (1.0 - 0.6 * kSkin) * kOcc + uFlash * (0.35 + fr) + diffuseColor.rgb * uFill * kOcc;${FX_GLOW}`],
    ['#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor = mix(material.specularColor, vec3(0.028), kSkin); material.specularColorBlended = mix(material.specularColorBlended, vec3(0.028), kSkin);
        material.specularF90 = mix(material.specularF90, 0.35, max(kHair, kCloth));`],
    ['#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= kOcc * kCav; reflectedLight.indirectSpecular *= kOcc * kCav * mix(1.0, 0.5, kHair);
        reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.04, 0.99, 0.97), kSkin);
        #include <aomap_fragment>`],
  ];
}

function bodyMaterial(def, o) {
  const u = { uFx: { value: new THREE.Vector4(o.bw ? 1 : 0, o.ghost || 0, o.light || 0, o.glitch || 0) }, uFlash: { value: new THREE.Color(0, 0, 0) }, uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) }, uSkin: { value: def.skin } };
  const m = new THREE.MeshStandardMaterial({ map: def.map, normalMap: def.nmap, roughness: def.nmap ? 1 : 0.72, metalness: def.nmap ? 1 : 0, alphaTest: 0.5 });
  m.normalScale.set(1, -1);
  if (o.ghost) { m.transparent = true; m.depthWrite = false; }
  const K = def.face && !o.still ? def.face.K : 0;
  if (K) { u.tFace = { value: def.face.tex }; u.uFace = { value: new Float32Array(K) }; }
  const body = def.body, soft = body && !!texOpts.msaa && !o.ghost;
  if (body) { u.tMicro = { value: microTex() }; u.uIris = { value: def.iris }; }
  if (soft) m.alphaToCoverage = true;
  m.userData.u = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, actorLook);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uFx; uniform float uTime; varying vec3 vObj; attribute float aBare; varying float vBare;' + (K ? `\nattribute float aFace; uniform sampler2D tFace; uniform float uFace[${K}];` : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj = position; vBare = aBare;
        ${K ? `if (aFace > 0.5) { int r = int(aFace) - 1; ivec2 at = ivec2((r % ${PER_ROW}) * ${K}, r / ${PER_ROW});
          for (int k = 0; k < ${K}; k++) if (uFace[k] != 0.0) transformed += (texelFetch(tFace, at + ivec2(k, 0), 0).xyz * 255.0 - 128.0) * (uFace[k] * ${(0.04 / 127).toFixed(8)}); }` : ''}
        if (uFx.w > 0.0) { float b = floor(position.y * 14.0 + floor(uTime * 12.0) * 3.1); float h = fract(sin(b * 91.7) * 437.5);
          transformed.x += (h - 0.5) * uFx.w * step(0.6, h) * 0.8; transformed.z += (fract(h * 7.3) - 0.5) * uFx.w * 0.3; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uFx; uniform vec3 uFlash, uTint, uRim, uSkin; uniform float uFill; varying vec3 vObj; varying float vBare;');
    if (body) return;
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 nT = ${def.nmap ? 'texture2D(normalMap, vNormalMapUv).xyz' : 'vec3(.5, .5, .79)'};
        float isGlow = step(nT.b, .05), isMet = step(.07, nT.b) * step(nT.b, .225);
        vec3 sk = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545)); sk /= sk.r + sk.g + sk.b + 1e-3;
        float skin = (1.0 - isMet) * (1.0 - isGlow) * vBare * (1.0 - smoothstep(0.04, 0.1, dot(abs(sk - uSkin), vec3(1.0)))) * smoothstep(0.004, 0.02, diffuseColor.r) * (1.0 - uFx.x);
        ${FX_MAP}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp((nT.b - .25) / .75, .15, 1.), clamp((nT.b - .1) * 10., .12, .8), isMet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = isMet * .85;')
      .replace('#include <normal_fragment_maps>', def.nmap ? `{ vec3 mapN; mapN.xy = nT.xy * 2.0 - 1.0; mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy)));
        mapN.xy *= normalScale; vec3 pn = tbn * mapN; float pl = dot(pn, pn); if (pl > 1e-8 && pl < 1e8) normal = pn * inversesqrt(pl); }` : '')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 3.0 * isGlow;
        gSss = vec4(0.5, 0.25, 0.17, skin * 0.7); gSssN = normalize(mix(nonPerturbedNormal, normal, 0.35)); gThru = 0.12;
        roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor, 0.38, 0.6), skin);
        { float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          // rim light: a kicker from behind each shoulder, strongest against the key
          vec3 V = normalize(vViewPosition), kv = mat3(viewMatrix) * uKey;
          float sideK = kv.x < 0.0 ? -1.0 : 1.0;
          vec3 k1 = normalize(vec3(0.8 * sideK, 0.55, -0.45)), k2 = normalize(vec3(-0.8 * sideK, 0.3, -0.5));
          float kick = clamp(dot(nonPerturbedNormal, k1), 0.0, 1.0) * 1.5 + clamp(dot(nonPerturbedNormal, k2), 0.0, 1.0) * 0.7;
          float back = clamp(-dot(kv, V), 0.0, 1.0) * clamp(dot(nonPerturbedNormal, kv) + 0.3, 0.0, 1.0);
          float edge = pow(1.0 - clamp(dot(normalize(mix(nonPerturbedNormal, normal, 0.5)), V), 0.0, 1.0), 2.5);
          totalEmissiveRadiance += uRim * edge * (0.35 + kick + back) * (0.25 + diffuseColor.rgb * 2.0) + uFlash * (0.35 + fr) + diffuseColor.rgb * uFill;${FX_GLOW}`);
  };
  const key = (def.nmap ? '1' : '0') + K;
  if (!body) return patch(m, 'actor', { prev: m.onBeforeCompile, u, sss: true, key });
  return patch(m, 'actor', { prev: m.onBeforeCompile, u, sss: true, key: key + 'b' + (soft ? 's' : ''), vpars: SKIN_V, vmain: SKIN_VMAIN, fpars: SKIN_F, direct: SKIN_DIRECT, frag: personFrag(soft) });
}

// ---------------------------------------------------------------- pose maths
const newPose = () => ({ q: new Float32Array(LIB.NB * 4), h: new Float32Array(3) });
export function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i, N4 = LIB.NB * 4;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * N4, b = a + N4, o = out.q;
  for (let k = 0; k < N4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < LIB.NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
function qmul(o, oo, ax, ay, az, aw, bx, by, bz, bw) {
  o[oo] = aw * bx + ax * bw + ay * bz - az * by; o[oo + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oo + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oo + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
// Rotate a bone about an axis in its own frame (post) or its parent's (pre).
export function turn(P, b, x, y, z, ang, pre = false) {
  if (!ang) return;
  const s = Math.sin(ang / 2), w = Math.cos(ang / 2), q = P.q, o = (typeof b === 'number' ? b : LIB.B[b]) * 4;
  if (pre) qmul(q, o, x * s, y * s, z * s, w, q[o], q[o + 1], q[o + 2], q[o + 3]);
  else qmul(q, o, q[o], q[o + 1], q[o + 2], q[o + 3], x * s, y * s, z * s, w);
}
export function setRot(P, b, x = 0, y = 0, z = 0) {
  const q = P.q, o = LIB.B[b] * 4; q[o] = q[o + 1] = q[o + 2] = 0; q[o + 3] = 1;
  turn(P, b, 0, 1, 0, y); turn(P, b, 1, 0, 0, x); turn(P, b, 0, 0, 1, z);
}
export function rest(P) { P.q.fill(0); for (let i = 0; i < LIB.NB; i++) P.q[i * 4 + 3] = 1; P.h[0] = 0; P.h[1] = 1; P.h[2] = 0; return P; }

// Procedural full-body poses for things no clip covers.
// Arm: left arm points +x in rest. rz<0 lowers the left arm, ry<0 swings it forward.
export function arm(P, s, down, fwd, elbow, twist = 0) {
  const g = s === 'L' ? 1 : -1;
  setRot(P, 'clav' + s);
  setRot(P, 'ua' + s, 0, -g * fwd, 0); turn(P, 'ua' + s, 0, 0, 1, -g * down); turn(P, 'ua' + s, 1, 0, 0, twist);
  setRot(P, 'fa' + s, 0, -g * elbow, 0); setRot(P, 'hand' + s);
}
export function leg(P, s, fwd, knee, out = 0, foot = 0) {
  const g = s === 'L' ? 1 : -1;
  setRot(P, 'th' + s, 0, 0, 0); turn(P, 'th' + s, 0, 0, 1, g * out); turn(P, 'th' + s, 1, 0, 0, -fwd);
  setRot(P, 'sh' + s, knee); setRot(P, 'ft' + s, fwd - knee + foot); setRot(P, 'toe' + s);
}
export function grip(P, s, k = 1) {
  const g = s === 'L' ? 1 : -1;
  setRot(P, 'fing' + s, 0, 0, -g * 1.3 * k); setRot(P, 'fing2' + s, 0, 0, -g * 1.4 * k);
}

export const POSES = {
  ride(P, a) {
    rest(P);
    const lean = a.lean || 0, f = a.fwd ?? 0.45, ph = a.ph || 0;
    P.h[1] = 1;
    setRot(P, 'hips', 0.2); setRot(P, 'spine', f * 0.4, 0, -lean * 0.1); setRot(P, 'chest', f * 0.3); setRot(P, 'upper', f * 0.2);
    setRot(P, 'neck', -f * 0.5); setRot(P, 'head', -f * 0.5 - 0.1);
    leg(P, 'L', 0.95 + Math.sin(ph) * 0.35, 1.1 + Math.cos(ph) * 0.5, 0.12); leg(P, 'R', 0.95 - Math.sin(ph) * 0.35, 1.1 - Math.cos(ph) * 0.5, 0.12);
    arm(P, 'L', 0.6, 1.2, 0.4, 0); arm(P, 'R', 0.6, 1.2, 0.4, 0);
    grip(P, 'L'); grip(P, 'R');
  },
  // Held up like a marionette.
  puppet(P, a) {
    rest(P); const t = a.t || 0, w = Math.sin(t * 2.1), v = Math.sin(t * 3.3 + 1);
    setRot(P, 'hips', -0.12, w * 0.12, 0.08 + v * 0.05); setRot(P, 'spine', -0.16); setRot(P, 'chest', -0.14, 0, w * 0.08);
    setRot(P, 'neck', 0.3); setRot(P, 'head', 0.25 + v * 0.1, w * 0.2, 0.25 + w * 0.15);
    // limbs hang loose and sway
    arm(P, 'L', 0.85 + w * 0.2, 0.35, 0.45 + v * 0.2); arm(P, 'R', 0.6 - v * 0.2, 0.45, 0.6 + w * 0.2);
    leg(P, 'L', 0.4 + w * 0.15, 0.75, 0.1, 0.7); leg(P, 'R', 0.05 - v * 0.15, 0.4, 0.1, 0.7);
  },
  swim(P, a) {
    rest(P); const ph = a.ph ?? (a.t || 0) * 4;
    setRot(P, 'hips', 1.35, 0, 0); turn(P, 'hips', 0, 1, 0, Math.sin(ph) * 0.35);
    setRot(P, 'neck', -0.5); setRot(P, 'head', -0.5);
    for (const [s, o] of [['L', 0], ['R', Math.PI]]) {
      const q = ph + o; arm(P, s, -1.2 + Math.sin(q) * 0.2, 0, 0.3); turn(P, 'ua' + s, s === 'L' ? 1 : -1, 0, 0, 0);
      arm(P, s, Math.cos(q) * 1.3, 0.5 + Math.sin(q) * 0.6, 0.4 + Math.max(0, Math.sin(q)) * 0.6);
    }
    leg(P, 'L', Math.sin(ph * 3) * 0.25, 0.2, 0.05, 0.8); leg(P, 'R', -Math.sin(ph * 3) * 0.25, 0.2, 0.05, 0.8);
  },
  fly(P, a) {
    rest(P); const t = a.t || 0, w = Math.sin(t * 1.3), b = a.burst || 0;
    setRot(P, 'hips', 0.9 - b * 0.6); setRot(P, 'spine', -0.15); setRot(P, 'chest', -0.15); setRot(P, 'neck', -0.3); setRot(P, 'head', -0.35 + b * 0.3);
    arm(P, 'L', 0.9 - b * 1.2 + w * 0.08, -0.4 + b * 0.6, 0.25); arm(P, 'R', 0.9 - b * 1.2 - w * 0.08, -0.4 + b * 0.6, 0.25);
    leg(P, 'L', 0.15 + w * 0.1, 0.45, 0.06, 0.7); leg(P, 'R', -0.05, 0.15, 0.06, 0.7);
  },
  lie(P, a) { sample(LIB.clips.death, 9, P); },
  hang(P, a) {
    rest(P); const t = a.t || 0;
    arm(P, 'L', -1.35, 0.3, 0.2); arm(P, 'R', -1.35, 0.3, 0.2); grip(P, 'L'); grip(P, 'R');
    leg(P, 'L', 0.3 + Math.sin(t * 3) * 0.2, 0.6, 0.1); leg(P, 'R', 0.1 - Math.sin(t * 3) * 0.2, 0.4, 0.1);
  },
  stand(P, a) { sample(LIB.clips[a.clip || 'idle'], a.t, P); },
};

let TMP, TMP2;
const _v = new THREE.Vector3();
const [_t, _a, _b, _c, _d, _pl, _nb, _u, _w] = Array.from({ length: 9 }, () => new THREE.Vector3());
const _mx = new THREE.Matrix4(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
function aim(bone, from, to) {
  _q1.setFromUnitVectors(from, to);
  bone.getWorldQuaternion(_q2); bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3.multiply(_q1.multiply(_q2)));
  bone.updateMatrixWorld(true);
}

export class Actor {
  constructor(name, o = {}) {
    const def = this.def = LIB.bodies.get(name);
    if (!def) throw new Error('body not loaded: ' + name);
    TMP ||= newPose(); TMP2 ||= newPose();
    this.o = o; this.name = name;
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    this.mat = bodyMaterial(def, o); this.u = this.mat.userData.u;
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, this.mat);
    mesh.castShadow = !o.ghost && o.shadow !== false; mesh.receiveShadow = true;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.8);
    const J = def.J; this.bones = [];
    for (let i = 0; i < LIB.NB; i++) {
      const b = new THREE.Bone(), p = LIB.PAR[i]; b.name = LIB.names[i];
      if (p < 0) { b.position.set(J[0], J[1], J[2]); mesh.add(b); }
      else { b.position.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]); this.bones[p].add(b); }
      this.bones.push(b);
    }
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones));
    this.inner.add(mesh);
    if (o.scale) this.inner.scale.setScalar(o.scale);
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.t = o.seed ?? Math.random() * 5; this.phase = (o.seed ?? 0) % 1;
    this.base = o.idle || (def.female ? 'idleF' : 'idle'); this.state = ''; this.fade = 1; this.fadeT = 0.2;
    this.act = null; this.speed = 0; this.sp = 0; this.move = 0; this.look = 0; this.lookT = 0; this.talk = 0; this.talkT = 0; this.jaw = -1; this.pitch = 0; this.pitchT = 0; this.tilt = 0; this.tiltT = 0; this.emo = 0;
    this.pose = null; this.pa = {}; this.flash = 0; this.lean = 0; this.held = {}; this.over = null; this.overW = 0;
    this.rate = 1; this.acc = 0; this.skip = 0;
    this.face = this.u.uFace ? new Face(this.t) : null; this.speech = null; this.nodT = 0;
    this.update(0);
  }
  bone(n) { return this.bones[LIB.B[n]]; }
  showFace(W) { const A = this.u.uFace.value, N = this.def.face.names; for (let i = 0; i < N.length; i++) { const v = W[N[i]] || 0; A[i] = Math.abs(v) < 0.01 ? 0 : v; } }
  // Fix an expression, for previews.
  holdFace(W) { if (this.face) { this.far = true; this.showFace(W); } }
  nod() { if (this.nodT <= 0) this.nodT = 0.9; }
  clip(n) { return LIB.clips[n] || LIB.clips.idle; }

  // Switch the looping base clip.
  set(n, fade = 0.25) { if (n && n !== this.base) { this.base = n; this.cross(fade); } }
  cross(t = 0.15) { this.from.q.set(this.cur.q); this.from.h.set(this.cur.h); this.fade = t > 0 ? 0 : 1; this.fadeT = t; }
  // One-shot. `hit` rescales so contact lands after `hit` seconds.
  play(n, { dur, hit, fade = 0.08, hold = false, upper = false, next = null, from = 0, speed = 1 } = {}) {
    const c = this.clip(n);
    let rate = speed, t = from;
    if (hit && c.hit) { rate = clamp(c.hit / hit, 0.6, 3); t = Math.max(0, c.hit - hit * rate); }
    else if (dur) rate = (c.d - from) / dur;
    this.cross(fade);
    this.act = { c, t, rate, hold, upper, next, w: 1 };
    return this.act;
  }
  stop(fade = 0.2) { if (this.act) { this.act = null; this.cross(fade); } }
  setPose(n, fade = 0.2) { if (n !== this.pose) { this.pose = n; this.cross(fade); } }

  hold(obj, s = 'R', { pos, rot } = {}) {
    this.drop(s); if (!obj) return null;
    const g = new THREE.Group(), k = s === 'L' ? 1 : -1, sc = this.def.leg / 0.9;
    // Held props are modelled with the grip at the origin and the business end along +y.
    g.position.set(k * 0.085 * sc, -0.035 * sc, 0);
    if (pos) g.position.add(_v.set(...pos));
    g.rotation.set(Math.PI / 2, 0, 0);
    if (rot) obj.rotation.set(...rot);
    g.add(obj); this.bone('hand' + s).add(g); this.held[s] = g; return g;
  }
  drop(s) { const g = this.held[s]; if (g) { g.removeFromParent(); delete this.held[s]; } }
  attach(obj, bone, pos = [0, 0, 0], rot = [0, 0, 0]) { obj.position.set(...pos); obj.rotation.set(...rot); this.bone(bone).add(obj); return obj; }

  loco(P, dt) {
    const C = LIB.clips, F = this.def.female;
    sample(this.clip(this.base), this.t, P);
    this.sp = damp(this.sp, Math.abs(this.speed), 12, dt);
    this.move = damp(this.move, smooth(0.15, 0.9, Math.abs(this.speed)), 14, dt);
    if (this.move < 0.01) return;
    const v = this.sp / (this.def.leg * (this.o.scale || 1));
    let a = C[F ? 'walkF' : 'walk'], b = C[F ? 'jogF' : 'jog'], k = 0;
    const run = C[F ? 'runF' : 'run'];
    if (this.gait) { a = b = C[this.gait]; }
    else if (v > run.v) { a = run; b = C.sprint; k = clamp((v - run.v) / (C.sprint.v - run.v), 0, 0.7); }
    else if (v > b.v) { a = b; b = run; k = (v - a.v) / (run.v - a.v); }
    else k = clamp((v - a.v * 1.3) / (b.v * 0.9 - a.v * 1.3), 0, 1);
    const stride = lerp(a.v * a.d, b.v * b.d, k);
    this.phase += (this.speed < 0 ? -1 : 1) * dt * Math.min(v, 12) / stride;
    sample(a, this.phase * a.d, TMP);
    if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
    blend(P, TMP, this.move);
  }

  update(dt) {
    this.t += dt * this.rate;
    const P = this.tgt;
    if (this.pose) { this.pa.t = this.t; POSES[this.pose](P, this.pa); }
    else this.loco(P, dt);
    if (this.over) { this.overW = damp(this.overW, 1, 12, dt); blend(P, sample(this.clip(this.over), this.t, TMP), this.overW, LIB.upper); }
    const A = this.act;
    if (A) {
      A.t += dt * A.rate;
      if (A.t >= A.c.d) {
        if (A.next) { const n = A.next; this.act = null; this.play(n, { fade: 0.05 }); }
        else if (!A.hold) { this.act = null; this.cross(0.18); }
      }
      if (this.act) blend(P, sample(this.act.c, this.act.t, TMP), 1, this.act.upper ? LIB.upper : null);
    }
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeT);
      this.cur.q.set(this.from.q); this.cur.h.set(this.from.h);
      blend(this.cur, P, this.fade * this.fade * (3 - 2 * this.fade));
    } else { this.cur.q.set(P.q); this.cur.h.set(P.h); }
    const Q = this.cur;
    // additive layers on a scratch copy
    const O = TMP; O.q.set(Q.q); O.h.set(Q.h);
    this.look = damp(this.look, clamp(wrap(this.lookT), -1.2, 1.2), 6, dt);
    if (Math.abs(this.look) > 0.01) { turn(O, 'chest', 0, 1, 0, this.look * 0.2, true); turn(O, 'neck', 0, 1, 0, this.look * 0.35, true); turn(O, 'head', 0, 1, 0, this.look * 0.45, true); }
    this.pitch = damp(this.pitch, this.pitchT, 5, dt); this.tilt = damp(this.tilt, this.tiltT, 4, dt);
    if (Math.abs(this.pitch) > 0.005) { turn(O, 'neck', 1, 0, 0, this.pitch * 0.45); turn(O, 'head', 1, 0, 0, this.pitch * 0.55); }
    if (Math.abs(this.tilt) > 0.005) turn(O, 'head', 0, 0, 1, this.tilt);
    this.talk = damp(this.talk, this.talkT, 10, dt);
    this.jawS = damp(this.jawS || 0, Math.max(0, this.jaw), 28, dt);
    const Fc = this.face;
    if (Fc) {
      Fc.talking = this.talkT > 0; Fc.level = this.jaw; Fc.lead = clamp((clamp(wrap(this.lookT), -1.2, 1.2) - this.look) * 3, -0.8, 0.8);
      if (!this.far) { this.showFace(Fc.update(dt)); }
      const mv = (Fc.mood ? Fc.mood.move : 1) * this.talk;
      if (this.talk > 0.02) {
        turn(O, 'head', 1, 0, 0, Math.sin(this.t * 3.1) * 0.02 * mv + Fc.nod * T.nodRad);
        turn(O, 'head', 0, 1, 0, Math.sin(this.t * 1.7) * 0.035 * mv + Fc.gx * 0.05 * mv);
        turn(O, 'head', 0, 0, 1, Math.sin(this.t * 1.1 + 2) * 0.015 * mv);
      }
      if (this.nodT > 0) { this.nodT = Math.max(0, this.nodT - dt); turn(O, 'head', 1, 0, 0, Math.max(0, Math.sin(this.nodT / 0.9 * Math.PI * 4)) * 0.07 * Math.min(1, this.nodT * 3)); }
    } else if (this.talk > 0.02) {
      const j = this.jaw >= 0 ? this.jawS * 1.2 : Math.max(0, Math.sin(this.t * 13) * 0.6 + Math.sin(this.t * 7.3 + 1) * 0.5);
      turn(O, 'jaw', 1, 0, 0, Math.min(1, j) * 0.085 * this.talk);
      turn(O, 'head', 1, 0, 0, (Math.sin(this.t * 3.1) * 0.03 + j * 0.015) * this.talk);
      turn(O, 'head', 0, 1, 0, Math.sin(this.t * 1.7) * 0.04 * this.talk);
    }
    if (this.lean) turn(O, 'spine', 1, 0, 0, this.lean);
    if (!this.pose) for (const s in this.held) grip(O, s, 0.95);
    if (this.mod) this.mod(O, this);
    const q = O.q;
    for (let i = 0; i < LIB.NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    const L = this.def.leg; this.bones[0].position.set(O.h[0] * L, O.h[1] * L, O.h[2] * L);
    if (this.ik) for (const s in this.ik) { const t = this.ik[s]; if (t && t.w > 0.01) this.reach(s, t); }
    if (this.flash > 0) { this.flash = Math.max(0, this.flash - dt * 6); this.u.uFlash.value.setScalar(this.flash * (this.flashK ?? 0.6)); }
  }
  // Two-bone reach toward a point given in the actor's root space (or a world-space Object3D).
  reach(s, t) {
    const limb = s[0] === 'f', side = s[s.length - 1];
    const A = this.bone((limb ? 'th' : 'ua') + side), B = this.bone((limb ? 'sh' : 'fa') + side), C = this.bone((limb ? 'ft' : 'hand') + side);
    this.root.updateMatrixWorld(true);
    const target = t.obj ? t.obj.getWorldPosition(_t) : this.inner.localToWorld(_t.copy(t.p));
    const a = A.getWorldPosition(_a), b = B.getWorldPosition(_b), c = C.getWorldPosition(_c);
    target.lerp(c, 1 - t.w);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
    const dir = _d.subVectors(target, a); let d = dir.length(); dir.divideScalar(d || 1); d = clamp(d, 0.05, (l1 + l2) * 0.999);
    const pole = _pl.set(...(t.pole || (limb ? [0, 0, 1] : [side === 'L' ? 0.6 : -0.6, -1, -0.3]))).transformDirection(this.inner.matrixWorld);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const nb = _nb.copy(a).addScaledVector(dir, x).addScaledVector(pole, h);
    aim(A, _u.subVectors(b, a).normalize(), _w.subVectors(nb, a).normalize());
    B.getWorldPosition(b); C.getWorldPosition(c);
    aim(B, _u.subVectors(c, b).normalize(), _w.copy(a).addScaledVector(dir, d).sub(b).normalize());
    if (t.q) { this.inner.getWorldQuaternion(_q2).multiply(t.q); C.quaternion.copy(B.getWorldQuaternion(_q3).invert().multiply(_q2)); C.updateMatrixWorld(true); }
  }
  // Reach so that the palm closes on `at`, fingers along `fing` and the palm facing `palm`.
  grasp(s, at, fing, palm, pole) {
    const f = _u.copy(fing).normalize(), y = _w.copy(palm).negate(); y.addScaledVector(f, -y.dot(f)).normalize();
    const x = s === 'L' ? f : f.negate(), z = _pl.crossVectors(x, y);
    const t = this.ikTo(s, 0, 0, 0, 1, pole), k = this.def.leg / 0.9;
    (t.q ||= new THREE.Quaternion()).setFromRotationMatrix(_mx.makeBasis(x, y, z));
    t.p.copy(at).addScaledVector(x, (s === 'L' ? -0.085 : 0.085) * k).addScaledVector(y, 0.035 * k);
    return t;
  }
  ikTo(s, x, y, z, w = 1, pole) { this.ik ||= {}; const t = this.ik[s] ||= { p: new THREE.Vector3(), w: 0 }; t.p.set(x, y, z); t.w = w; t.obj = null; t.pole = pole; return t; }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
