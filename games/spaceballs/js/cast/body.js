// Skinned bodies and their shading: skin, hair, fur, cloth, lacquer and metal, and the effects laid over them.
// Model space: +y up, facing +z.
import * as THREE from '../gfx/three.js';
import { adopt } from '../gfx/seams.js';
import { pack, tex, forget } from '../app/assets.js';
import { interleave } from '../core/pack.js';
import * as gfx from '../gfx/materials.js';
import { SKIN_PARS, SKIN_DIRECT, SKIN_SETUP, SKIN_FINISH } from './skin.js';
import { K as TUNE } from './tune.js';
import { measure } from '../anim/shape.js';

const { U, settings, noiseTexture } = gfx;
export const look = { ...gfx.look, weave: { value: null }, detail: true };
export const loadWeave = async () => { look.weave.value ||= await tex('cast/weave.webp', { srgb: false }); };

// Surface classes, as numbered in tests/spaceballs/cast/cast.py.
// [metal, specular, sheen, scatter, weave channel (0 wool, 1 leather, 2 cord, 3 none), weave strength, studio reflection, kind]
const TABLE = [
  [0, 1, 0, 0, 3, 0, 0, 0],          // 0 plain
  [0, 0.4, 0.6, 0, 0, 0.6, 0, 1],    // 1 cloth
  [0, 1, 0, 0, 1, 0.6, 0, 2],        // 2 leather
  [0, 0.4, 1.2, 0.4, 1, 1, 0, 3],    // 3 fur
  [0.95, 1, 0, 0, 1, 0.15, 0.5, 4],  // 4 metal
  [0, 1, 0.8, 0, 3, 0, 0.1, 5],      // 5 silk
  [0, 0.75, 0, 1, 3, 0, 0, 6],       // 6 skin
  [0, 0.35, 0.25, 0.4, 3, 0, 0, 7],  // 7 hair
  [0, 1, 0, 0, 3, 0, 0, 8],          // 8 eye
  [0, 0.4, 0.6, 0, 2, 0.8, 0, 1],    // 9 cord
  [0, 1, 0, 0, 3, 0, 0.6, 8],        // 10 glass
  [0, 0.75, 0, 1, 3, 0, 0, 6],       // 11 dyed
  [0, 0.75, 0, 1, 3, 0, 0, 6],       // 12 collar
  [0, 1, 0, 0, 3, 0, 1, 9],          // 13 lacquer
  [0.12, 1, 0.2, 0, 1, 0.12, 0.7, 10], // 14 vinyl
  [0, 1, 0, 0, 3, 0, 0.3, 11],       // 15 lamp
  [0, 1, 0, 0, 3, 0, 0.3, 12],       // 16 lamp2
  [0, 0.25, 1.0, 0, 0, 0.3, 0, 13],  // 17 velvet
  [0.6, 1, 0.4, 0, 1, 0.5, 0.5, 14], // 18 sparkle
  [0, 1, 0, 0.8, 3, 0, 0.5, 15],     // 19 wet
  [0, 1, 0, 0, 3, 0, 0, 16],         // 20 glow
  [0, 1, 0, 0, 3, 0, 0.3, 17],       // 21 screen
  [0, 0.8, 0, 1.4, 3, 0, 0, 18],     // 22 flesh
  [0, 0.8, 0.1, 0, 1, 0.3, 0, 0],    // 23 rubber
  [0, 1, 0, 0, 3, 0, 0, 19],         // 24 mouth
  [1, 1, 0, 0, 1, 0.06, 1, 4],       // 25 gold
  [0.45, 1, 0.5, 0, 1, 0.8, 0.6, 20], // 26 lame
];
let table = null;
function classes() {
  if (table) return table;
  const d = new Float32Array(32 * 2 * 4);
  TABLE.forEach((r, i) => { d.set(r.slice(0, 4), i * 4); d.set(r.slice(4), (32 + i) * 4); });
  table = new THREE.DataTexture(d, 32, 2, THREE.RGBAFormat, THREE.FloatType); table.needsUpdate = true;
  return table;
}

const bodies = new Map(), held = new Map();
let gen = 0;
// Let go of figures that have not been needed for a while. Returns their names.
export function trimBodies(keep, max) {
  gen++; const out = [];
  for (const n of keep) { const h = held.get(n); if (h) h.gen = gen; }
  for (const [n, h] of [...held].sort((a, b) => a[1].gen - b[1].gen)) {
    if (held.size <= max || h.gen === gen) break;
    const d = h.def; if (d.users > 0) continue;
    d.gone = true; d.g.dispose(); d.lo?.dispose(); d.cut?.g.dispose(); d.cut?.lo?.dispose(); d.coatG?.dispose(); d.face?.tex.dispose();
    forget(`${n}.bin`, `${n}.webp`, `${n}_n.webp`);
    held.delete(n); bodies.delete(n); out.push(n);
  }
  return out;
}

export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      await loadWeave();
      const pk = await pack(`${name}.bin`), m = pk.meta;
      const [map, nmap] = await Promise.all([tex(`${name}.webp`, { repeat: false }), tex(`${name}_n.webp`, { srgb: false, repeat: false })]);
      const g = new THREE.BufferGeometry();
      const un = (r, ch, T) => unzig(pk.u8(r), ch, T), unit = m.sc / 8191;
      const p = un(m.p, 3), pos = new Float32Array(p.length);
      for (let i = 0; i < p.length; i++) pos[i] = p[i] * unit;
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(interleave(pk.i8(m.nr), 3), 3, true));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(interleave(pk.u8(m.j), 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(interleave(pk.u8(m.w), 4), 4, true));
      g.setAttribute('uv', new THREE.BufferAttribute(un(m.uv, 2, Uint16Array).map(v => v * 8), 2, true));
      const mt = interleave(pk.u8(m.mt), 4); // roughness, surface class, sway, occlusion
      g.setAttribute('mt', new THREE.BufferAttribute(mt, 4, false));
      let sways = false; for (let i = 2; i < mt.length; i += 4) if (mt[i]) { sways = true; break; }
      const vc = m.c ? interleave(pk.u8(m.c), 4) : null;
      if (vc) g.setAttribute('vc', new THREE.BufferAttribute(vc, 4, true));
      const face = m.shapes ? faceShapes(pk, m, g, un) : null;
      const idx = un(m.i, 1, Uint16Array);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.addGroup(0, m.op, 0);
      if (idx.length > m.op) g.addGroup(m.op, idx.length - m.op, 1);
      let lo = null;
      if (m.lod) {
        const li = un(m.lod, 1, Uint16Array), all = new Uint16Array(li.length + idx.length - m.op);
        all.set(li); all.set(idx.subarray(m.op), li.length);
        lo = new THREE.BufferGeometry();
        for (const k in g.attributes) lo.setAttribute(k, g.attributes[k]);
        lo.setIndex(new THREE.BufferAttribute(all, 1)); lo.addGroup(0, li.length, 0);
        if (all.length > li.length) lo.addGroup(li.length, all.length - li.length, 1);
      }
      const def = { name, g, lo, map, nmap, face, sways, vc: !!vc, dyed: !!m.dyed, extra: m.extra || [], J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, s: m.s || 1,
        h: m.h || m.eye[1] + 0.12, sock: m.sock || {}, coat: m.coat || null, meta: m, bare: false, hair: idx.length > m.op, users: 0, coatG: null };
      def.shape = measure(def, pos, g.attributes.skinIndex.array, g.attributes.skinWeight.array, mt, idx.subarray(0, m.op));
      if (def.coat && vc) def.coatG = coatGeometry(g, idx.subarray(0, m.op), vc);
      held.set(name, { def, gen });
      return def;
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name).then(def => { const h = held.get(name); if (h) h.gen = gen; return def; });
}

// Zigzag-coded differences, channel-major, with all low bytes stored ahead of the high bytes.
function unzig(a, ch, T = Int16Array) {
  const n = a.length / 2, per = n / ch, out = new T(n);
  for (let c = 0; c < ch; c++) { let v = 0; for (let i = 0; i < per; i++) { const j = c * per + i, z = a[j] | (a[n + j] << 8); v = (v + ((z >>> 1) ^ -(z & 1))) << 16 >> 16; out[i * ch + c] = v; } }
  return out;
}

// Facial shapes live in a small table: a run of texels per moving vertex, one texel per shape.
function faceShapes(pk, m, g, un) {
  const si = un(m.si, 1, Uint16Array), sd = pk.i8(m.sd), n = si.length, K = m.shapes.length;
  const per = Math.max(1, Math.floor(1024 / K)), W = per * K, H = Math.ceil(n / per);
  const data = new Uint8Array(W * H * 4).fill(128), row = new Float32Array(m.n);
  for (let i = 0; i < n; i++) {
    row[si[i]] = i + 1;
    for (let k = 0; k < K; k++) for (let c = 0; c < 3; c++) data[(i * K + k) * 4 + c] = sd[(k * 3 + c) * n + i] + 128;
  }
  const t = new THREE.DataTexture(data, W, H); t.needsUpdate = true;
  g.setAttribute('frow', new THREE.BufferAttribute(row, 1));
  const range = Float32Array.from({ length: K }, (_, k) => (m.sr ? m.sr[k] : 0.04) / 127);
  return { tex: t, K, per, range, names: m.shapes, at: Object.fromEntries(m.shapes.map((s, i) => [s, i])) };
}

// Fur is a stack of shells over the coat, each cut to thinner strands.
let strandTex = null;
function strands() {
  if (strandTex) return strandTex;
  const N = 128, d = new Uint8Array(N * N * 4); let s = 99; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const C = 32, cell = Float32Array.from({ length: C * C * 3 }, r);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x / N * C, fy = y / N * C; let best = 0, tint = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = Math.floor(fx) + i, cy = Math.floor(fy) + j, k = (((cy + C) % C) * C + ((cx + C) % C)) * 3;
      const dist = Math.hypot(fx - cx - cell[k], fy - cy - cell[k + 1]), h = (0.45 + 0.55 * cell[k + 2]) * Math.max(0, 1 - dist * dist * 0.9);
      if (h > best) { best = h; tint = cell[k + 2]; }
    }
    d.set([best * 255, tint * 255, 0, 255], (y * N + x) * 4);
  }
  const t = strandTex = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
function coatGeometry(g, solid, vc) {
  const shells = settings.detail ? 10 : 4, map = new Map(), tri = [];
  for (let i = 0; i < solid.length; i += 3) {
    const a = solid[i], b = solid[i + 1], c = solid[i + 2];
    if (Math.max(vc[a * 4 + 3], vc[b * 4 + 3], vc[c * 4 + 3]) < 12) continue;
    for (const k of [a, b, c]) { let j = map.get(k); if (j === undefined) map.set(k, j = map.size); tri.push(j); }
  }
  if (!tri.length) return null;
  const n = map.size, out = new THREE.BufferGeometry(), src = [...map.keys()];
  for (const [name, at] of Object.entries(g.attributes)) {
    const w = at.itemSize, arr = new at.array.constructor(n * w * shells);
    src.forEach((k, j) => arr.set(at.array.subarray(k * w, k * w + w), j * w));
    for (let l = 1; l < shells; l++) arr.copyWithin(l * n * w, 0, n * w);
    out.setAttribute(name, new THREE.BufferAttribute(arr, w, at.normalized));
  }
  const sh = new Float32Array(n * shells), idx = new Uint32Array(tri.length * shells);
  for (let l = 0; l < shells; l++) {
    sh.fill((l + 1) / shells, l * n, (l + 1) * n);
    for (let i = 0; i < tri.length; i++) idx[l * tri.length + i] = tri[i] + l * n;
  }
  out.setAttribute('shell', new THREE.BufferAttribute(sh, 1)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

const V4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
// Per-body uniforms.
//   uFx   flash, chrome, holo, time        uFx2  dissolve, ghost, gold, soot
//   uFx3  frozen, glow, singe, talk        uLamp / uLamp2  rgb light of the lamp channels, w strength
//   uScr  screen mode, level, scan, flash comfort  uFlat flattened foot (x sign, amount)
//   uDrape  how far a skirt falls in on the legs, how far it sags, hip half width, hip depth
export function uniforms(def) {
  const u = { uDye: V4(1, 1, 1, 0), uFx: V4(), uFx2: V4(), uFx3: V4(), uLamp: V4(1, 1, 1, 0), uLamp2: V4(1, 0.1, 0.05, 0), uScr: V4(), uFlat: V4(), uGlowC: { value: new THREE.Color(1, 0.75, 0.3) },
    uTint: { value: new THREE.Color(0xffffff) }, uSway: V4(), uHead: V4(def.eye[0], def.eye[1], def.eye[2], def.meta.hs || 1), uBody: V4(def.h, def.J[1], 0, 0), uDrape: V4(0, 0, def.J[18 * 3], def.J[2]) };
  if (def.face) u.uFace = { value: new Float32Array(def.face.K) };
  return u;
}

const SCATTER = `
vec3 sssC = vec3(0.); float sssT = 0.;
void RE_Direct_Cast(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  vec3 wrapped = max(saturate((nl + sssC) / (1. + sssC)) - saturate(nl), 0.);
  float back = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * .35))), 4.) * sssT;
  reflectedLight.directDiffuse += directLight.color * material.diffuseContribution * RECIPROCAL_PI * (wrapped + back * sssC);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cast
`;

const SCATTER_CUT = `${SKIN_DIRECT}
void RE_Direct_Bare(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  if (hSSS > .5) { hSkin(directLight.direction, directLight.color, geometryNormal, geometryViewDir, material, reflectedLight); return; }
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  vec3 wrapped = max(saturate((nl + sssC) / (1. + sssC)) - saturate(nl), 0.);
  float back = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * .35))), 4.) * sssT;
  reflectedLight.directDiffuse += directLight.color * material.diffuseContribution * RECIPROCAL_PI * (wrapped + back * sssC);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Bare
`;

// mode: '' solid, 'hair' cut-out cards, 'coat' fur shells
// cut: the old head is left off for a principal head (head.js), and the skin left is coloured and lit like that head's.
export function skinMaterial(def, u, hair, cheap = false, cut = false) {
  const coat = hair === 'coat', cards = !!hair && !coat;
  const rich = settings.maps && !cheap, fine = settings.detail && !hair && !cheap; noiseTexture();
  const mat = new THREE.MeshStandardMaterial({ map: def.map, normalMap: rich && !hair ? def.nmap : null, roughness: 1, metalness: 1 });
  if (cards) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; mat.alphaToCoverage = !!settings.msaa; }
  const bare = cut && rich && !hair;
  const K = cheap || cut ? 0 : def.face?.K || 0, sway = def.sways && !coat, vc = def.vc, scr = def.meta.scr;
  const f = v => (+v).toFixed(4);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: look.rim, uFill: look.fill, uKey: look.key, uKeyD: look.keyDir, uBounce: U.uBounce, uSunV: U.uSunV, uNoise: U.uNoise, tWeave: look.weave, tAux: { value: def.nmap }, tCls: { value: classes() } });
    if (K) Object.assign(sh.uniforms, { tFace: { value: def.face.tex }, uRange: { value: def.face.range } });
    if (coat) Object.assign(sh.uniforms, { uCoat: { value: new THREE.Vector3(...def.coat) }, tStrand: { value: strands() } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 mt; varying vec4 vM; varying vec3 vBind; varying vec3 vBN; varying vec3 vC;
      uniform vec4 uSway; uniform vec4 uFlat; uniform vec4 uFx3; uniform vec4 uHead; uniform vec4 uBody; uniform vec4 uFx; uniform vec4 uDrape;
      ${vc ? 'attribute vec4 vc;' : ''}${cut ? 'attribute float cut; varying float vCut;' : ''}
      ${coat ? 'attribute float shell; uniform vec3 uCoat; varying vec2 vShell; uniform sampler2D uNoise;' : ''}
      ${K ? `attribute float frow; uniform sampler2D tFace; uniform float uFace[${K}]; uniform float uRange[${K}];` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vM = vec4(mt.x / 255., mt.y, mt.z / 255., mt.w / 255.); vBind = position; vBN = normal;${cut ? ' vCut = cut;' : ''}
      ${vc ? 'vC = vc.rgb * vc.rgb;' : 'vC = vec3(1.);'}
      ${K ? `if (frow > .5) { int r = int(frow) - 1; ivec2 o = ivec2((r % ${def.face.per}) * ${K}, r / ${def.face.per});
        for (int k = 0; k < ${K}; k++) if (uFace[k] != 0.) transformed += (texelFetch(tFace, o + ivec2(k, 0), 0).xyz * 255. - 128.) * (uFace[k] * uRange[k]); }` : ''}
      if (uFlat.y > 0.) { // a foot pressed flat as a pancake
        float side = step(0., position.x * uFlat.x) * (1. - smoothstep(uFlat.z * .9, uFlat.z * 2.2, position.y)) * uFlat.y;
        vec2 c = vec2(uFlat.x * uFlat.w, .04);
        transformed.xz = mix(transformed.xz, c + (position.xz - c) * vec2(3.4, 2.1), side);
        transformed.y = mix(transformed.y, position.y * .22, side);
      }
      ${sway && !cards ? `float skirt = 0.;
      if (uDrape.x > 0. && vM.z > 0. && position.y < uBody.y) { // a full skirt falls in around the legs
        vec4 onLeg = step(vec4(17.5), skinIndex) * step(skinIndex, vec4(25.5));
        skirt = step(.01, dot(onLeg, skinWeight)) * smoothstep(uBody.y, uBody.y * .45, position.y) * uDrape.x;
        vec2 r = position.xz - vec2(0., uDrape.w), core = vec2(clamp(r.x, -uDrape.z, uDrape.z), 0.);
        transformed.xz += (core + (r - core) * .45 - r) * skirt;
      }` : ''}
      ${cards ? `if (uFx3.z > 0.) { vec3 d = position - uHead.xyz + vec3(0., 0., .08); float n = sin(position.x * 90.) * sin(position.y * 70. + position.z * 80.);
        transformed += normalize(d) * (.012 + .02 * n) * uFx3.z * uHead.w; }` : ''}
      ${coat ? `vShell = vec2(shell, vc.a);
        float cl = uCoat.x * vc.a * shell * (.7 + .6 * texture2D(uNoise, position.xy * 3. + position.z * 2.).g);
        transformed += normal * cl; transformed.y -= cl * shell * uCoat.z;
        transformed.x += sin(uFx.w * 1.7 + position.y * 9.) * cl * shell * .1;` : ''}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
      ${sway ? `if (vM.z > 0.) { // loose cloth trails behind and stirs in the air
        float ph = uSway.w * 2.3 + position.x * 9. + position.z * 7.;
        vec3 air = vec3(sin(ph), 0., cos(ph * 1.3 + position.y * 5.)) * (.012 + length(uSway.xz) * .25);
        transformed += (uSway.xyz + air) * vM.z;
        ${cards ? '' : 'transformed.y -= skirt * uDrape.y;'}
      }` : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vM; varying vec3 vBind; varying vec3 vBN; varying vec3 vC;
      uniform vec4 uDye; uniform vec4 uFx; uniform vec4 uFx2; uniform vec4 uFx3; uniform vec4 uLamp; uniform vec4 uLamp2; uniform vec4 uScr; uniform vec4 uHead; uniform vec4 uBody;
      uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uBounce; uniform vec3 uSunV; uniform vec3 uKey; uniform vec3 uKeyD; uniform vec3 uGlowC;
      uniform sampler2D uNoise; uniform sampler2D tWeave; uniform sampler2D tAux; uniform highp sampler2D tCls;
      ${coat ? 'uniform vec3 uCoat; uniform sampler2D tStrand; varying vec2 vShell;' : ''}
      ${fine ? '#define FINE' : ''}${cut ? '\nvarying float vCut; uniform vec3 uSkinT; uniform vec4 uNeck; uniform float uNeckS;' : ''}${bare ? SKIN_PARS : ''}
      float isK(float k, float v) { return 1. - step(.5, abs(k - v)); }
      // soft boxes of a film stage, so that polished things read in any room
      vec3 stage(vec3 r, float rough) {
        float s = .04 + rough * .6;
        float top = smoothstep(.55 - s, .75 + s, r.y) * .9;
        float a = atan(r.x, r.z);
        float strips = smoothstep(.5 - s, .62 + s, abs(sin(a * 1.5 + .6))) * smoothstep(-.3 - s, .1, r.y) * (1. - smoothstep(.5, .8 + s, r.y));
        float hor = exp(-abs(r.y + .05) * (10. - rough * 8.)) * .35;
        return vec3(.05 + .1 * (r.y * .5 + .5)) + vec3(1., .97, .92) * (top + strips * .8) * (1. - rough * .7) + vec3(.8, .85, 1.) * hor;
      }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${cut ? 'if (vCut > 0.) discard;' : ''}
        float nz = texture2D(uNoise, vBind.xy * 2.3 + vBind.z * 1.3).r;
        float burn = 0.;
        if (uFx2.x > 0.) { // dissolving, from the feet up through a crackle of noise
          float e = nz * .55 + (vBind.y / uBody.x) * .45 - (uFx2.x * 1.15 - .08);
          if (e < 0.) discard; burn = 1. - smoothstep(0., .07, e);
        }
        ${coat ? `vec3 an = abs(vBN); vec2 q = (an.x > an.z && an.x > an.y ? vBind.zy : an.y > an.z ? vBind.xz : vBind.xy) * uCoat.y / 32.;
          vec2 st = texture2D(tStrand, q).rg; float clump = texture2D(uNoise, q * .21).g;
          float px = length(fwidth(q)) * 32.;
          float hgt = mix(st.r * (.75 + .5 * clump), .75, smoothstep(1.5, 5., px) * .7);
          if (hgt < vShell.x * .95 || vShell.y < .08) discard;
          diffuseColor.rgb *= mix(.78, 1.12, vShell.x) * (.9 + .2 * st.g) * (.92 + .16 * clump);` : ''}
        vec3 aux = texture2D(tAux, vMapUv).xyz;
        int ci = int(vM.y + .5);
        vec4 A = texelFetch(tCls, ivec2(ci, 0), 0), Bq = texelFetch(tCls, ivec2(ci, 1), 0);
        float kind = Bq.w;
        // at the neck, cloth covers skin by a mask per texel
        float isDyed = ci == 11 ? 1. : 0., neck = ci == 11 || ci == 12 ? 1. : 0., cover = neck * smoothstep(.04, .96, aux.b);
        float rough0 = mix(vM.x, mix(.52, .88, cover), neck);
        float onHead = ${def.meta.dyeAll ? '0.' : 'step(vMapUv.x, .5) * step(.3334, vMapUv.y)'};
        float dyeM = ${def.dyed ? '(1. - onHead)' : '0.'};
        float gloss = mix(mix(aux.b, .4, dyeM), mix(vM.x, .3, cover), neck);
        float isSkin = isK(kind, 6.) * (1. - cover), isHair = isK(kind, 7.), isEye = isK(kind, 8.), isCloth = isK(kind, 1.) + cover, isFur = isK(kind, 3.), isMetal = step(.5, A.x);
        float chrome = uFx.y;
        float metal = mix(A.x, 1., chrome), spec = mix(A.y, .4, cover), sheen = mix(A.z, .6, cover), scat = A.w * (1. - cover) * (1. - chrome);
        diffuseColor.rgb *= vC;${cut ? `
        // near the join the skin is exactly the head's; further off it keeps its own detail in the head's tone
        float joinK = smoothstep(-.6, -.04, vCut);
        { vec3 own = diffuseColor.rgb * uSkinT; float l0 = dot(own, vec3(.2126, .7152, .0722)), l1 = max(dot(uNeck.rgb, vec3(.2126, .7152, .0722)), 1e-3);
          vec3 even = uNeck.rgb * clamp(1. + (l0 / l1 - 1.) * .5, .8, 1.15);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(own, even, uNeck.w), uNeck.rgb, joinK), isSkin); }` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uDye.rgb, max(aux.b * dyeM, isDyed * cover) * uDye.a) * uTint;
        ${def.coat && !coat ? 'if (isFur > .5) diffuseColor.rgb *= .85;' : ''}
        float wv = .5, woven = 0., nearK = 1. - smoothstep(2.5, 9., length(vViewPosition));
        #ifdef FINE
        float wch = mix(Bq.x, 0., cover), wstr = mix(Bq.y, .6, cover);
        if (wstr > 0. && nearK > 0.) {
          vec3 bw = pow(abs(normalize(vBN)), vec3(4.)); bw /= bw.x + bw.y + bw.z;
          float wsc = wch < .5 ? 14. : wch < 1.5 ? 8. : 6.;
          vec3 w3 = texture2D(tWeave, vBind.zy * wsc).rgb * bw.x + texture2D(tWeave, vBind.xz * wsc).rgb * bw.y + texture2D(tWeave, vBind.xy * wsc).rgb * bw.z;
          wv = wch < .5 ? w3.r : wch < 1.5 ? w3.g : w3.b;
          woven = wstr * nearK;
          diffuseColor.rgb *= 1. + (wv - .5) * woven * .45;
        }
        // dust gathers toward the feet
        float dust = (1. - smoothstep(.05, .5, vBind.y)) * (isCloth + isK(kind, 2.)) * smoothstep(.3, .7, nz);
        diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(.2, .17, .13), diffuseColor.rgb * 2.5 + .02), dust * .25);
        #endif
        if (uFx2.w > 0.) { // soot, heaviest on the face and front
          float s = smoothstep(.25, .7, nz * .7 + texture2D(uNoise, vBind.zy * 7.).g * .5) * uFx2.w;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .016, .015), clamp(s * 1.3 + uFx2.w * .35, 0., .93) * (1. - isEye));
          metal *= 1. - uFx2.w * .8; rough0 = mix(rough0, .95, uFx2.w);
        }
        if (uFx3.z > 0.) { // singed hair
          vec3 hd = (vBind - uHead.xyz) / uHead.w;
          float zone = isHair + ${cards ? '1.' : '0.'} + (1. - isHair) * smoothstep(.0, .06, hd.y + (nz - .5) * .08) * step(hd.y, .4) * (1. - isSkin * .7);
          float s = clamp(zone, 0., 1.) * uFx3.z * (.65 + .5 * nz);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .025, .022) + vec3(.12, .1, .09) * step(.72, texture2D(uNoise, vBind.xy * 30.).b), clamp(s, 0., .95));
        }
        if (uFx3.x > 0.) { // frozen stiff
          float fr = smoothstep(.35, .65, nz + .25 * normalize(vBN).y);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.45, .65, .85), vec3(.85, .93, 1.), fr), uFx3.x * (.55 + .4 * fr));
          rough0 = mix(rough0, mix(.15, .7, fr), uFx3.x); metal *= 1. - uFx3.x * .7;
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .82, .86), chrome);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(mix(rough0 + (.45 - gloss) * mix(.25, .4, isSkin) * (1. - step(8.5, kind) * .6) + (wv - .5) * .25 * (isK(kind, 2.) + isMetal * .5), .16, chrome), .05, 1.);
        ${rich ? 'if (kind > 8.5 && kind < 10.5 || ci == 25) roughnessFactor = clamp(roughnessFactor + (nz - .5) * .1, .05, 1.);' : ''}
        ${bare ? `roughnessFactor = mix(roughnessFactor, ${f(TUNE.neckRough)}, isSkin * (1. - chrome) * (1. - uFx2.w) * (1. - uFx3.x));` : ''}`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_begin>', cards ? '#include <normal_fragment_begin>\nnormal *= faceDirection; nonPerturbedNormal = normal;' : '#include <normal_fragment_begin>' + (sway ? `
      { // cloth pulled taut between the legs is lit as it now lies, not as it hung
        vec3 gn = cross(dFdx(vViewPosition), dFdy(vViewPosition)); float gl2 = dot(gn, gn);
        if (vM.z > 0. && gl2 > 0.) { gn *= inversesqrt(gl2); if (dot(gn, vViewPosition) < 0.) gn = -gn;
          normal = normalize(mix(normal, gn, smoothstep(.85, .5, dot(normal, gn)) * smoothstep(0., .1, vM.z))); nonPerturbedNormal = normal; }
      }` : ''))
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP
        vec3 mapN = vec3(aux.xy*2.-1., 0.); ${bare ? 'mapN.xy *= 1. - isSkin * max(joinK, uNeck.w * .6);' : ''} mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif
        #ifdef FINE
        { // relief of the weave, from its slope across the screen
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float hx = dFdx(wv), hy = dFdy(wv);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 grad = sign(det) * (hx * r1 + hy * r2);
          if (woven > 0.) normal = normalize(abs(det) * normal - grad * woven * .0006);
        }
        #endif
        ${rich ? `sssC = (isSkin > 0. ? vec3(1., .32, .18) * .55 : kind == 18. || kind == 15. ? vec3(1., .55, .3) * .5 : vec3(1., .85, .7) * .5) * min(scat, 1.4);
        sssT = (isSkin > 0. ? .3 : .45) * scat${coat ? ' * (.5 + vShell.x)' : ''};` : ''}
        ${bare ? 'hNg = nonPerturbedNormal; if (isSkin > .5 && chrome < .5) { hSSS = 1. - uFx3.x * .9; hAO = vM.w; hSpec = smoothstep(.3, .8, hAO) * uNeckS; hLobe = 1.; }' : ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        ${bare ? `if (hSSS > .5) { ${SKIN_SETUP} } else` : ''}
        { // cloth and hair throw back little sharp light
          float sp = mix(spec, 1., chrome);
          material.specularColor *= sp; material.specularColorBlended *= sp; material.specularF90 *= mix(clamp(sp * 1.6 - .35, .2, 1.), 1., chrome);
        }`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + (bare ? SCATTER.replace(/#undef RE_Direct\n#define RE_Direct RE_Direct_Cast/, '') + SCATTER_CUT : rich ? SCATTER : ''))
      .replace('#include <aomap_fragment>', `${bare ? `if (hSSS > .5) ${SKIN_FINISH} else {` : ''}${rich ? '{ vec3 bN = inverseTransformDirection(normal, viewMatrix); reflectedLight.indirectDiffuse += material.diffuseContribution * uBounce * (.5 - .5 * bN.y); }' : ''}
        { float occ = vM.w;
          float stg = max(Bq.z, chrome);
          if (stg > 0.) {
            vec3 rv = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
            float amb = clamp(dot(uFill + uRim, vec3(.33)) * 2.2 + .25, .3, 1.3);
            vec3 f0 = mix(vec3(.05), diffuseColor.rgb, metalnessFactor);
            float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 5.);
            vec3 env = stage(rv, roughnessFactor) * amb;
            reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * (1. - .35 * stg) + env * mix(f0, vec3(1.), fr * (1. - roughnessFactor)) * stg * (ci == 13 ? 1.5 : ci == 14 ? 1.0 : 1.1);
          }
          reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ * occ;
          reflectedLight.directDiffuse *= mix(1., occ, .5); reflectedLight.directSpecular *= mix(1., occ, .6);
          ${rich ? 'reflectedLight.indirectDiffuse *= mix(vec3(1.), mix(vec3(1.2, .95, .9), vec3(1.), occ), isSkin);' : ''}
          float sv = 1. - saturate(dot(normalize(normal + nonPerturbedNormal), normalize(vViewPosition)));
          vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          // the soft sheen of fibres at grazing angles, fainter on dark cloth
          vec3 fibre = mix(vec3(1.), min(material.diffuseContribution * 3. + .25, vec3(1.)), max(isCloth, isK(kind, 13.)));
          float lobe = kind == 13. ? sv * sv * sv * 1.4 : sv * sv * sv;
          reflectedLight.indirectDiffuse += (lit * 1.4 + uFill * .5 * fibre) * lobe * sheen * (1. - chrome) * (kind == 13. ? fibre : vec3(1.));
          if (kind == 13.) reflectedLight.directDiffuse *= .8 + .5 * sv;
        }${bare ? '}' : ''}`)
      .replace('#include <opaque_fragment>', `{
        vec3 V = normalize(vViewPosition);
        float nv = saturate(dot(normal, V)), occ = vM.w, t = uFx.w;
        ${bare ? 'if (hSSS < .5) {' : ''}
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor) * occ;
        float kl = saturate(dot(normal, uKeyD) * .65 + .35);
        outgoingLight += diffuseColor.rgb * uKey * kl * kl * (1. - metalnessFactor * .6) * occ * mix(vec3(1.), vec3(1.06, .98, .94), isSkin);
        float glint = pow(saturate(dot(reflect(-uKeyD, normal), V)), 60.);
        outgoingLight += uKey * isEye * 6. * glint;
        outgoingLight += uKey * (isK(kind, 9.) + isK(kind, 15.) + isK(kind, 10.) * .5 + isMetal * .6) * (glint * 2. + pow(saturate(dot(reflect(-uKeyD, normal), V)), 12.) * .15);
        float edgeL = pow(1. - saturate(dot(nonPerturbedNormal, V)), 3.) * (1. - isHair * .6) * occ;
        ${coat ? 'edgeL *= .4 + vShell.x * 1.3;' : ''}
        outgoingLight += uRim * edgeL * (.5 + .5*normal.y) * .8;
        ${rich ? 'outgoingLight += uRim * edgeL * saturate(dot(normal, uSunV) + .3) * (.3 + diffuseColor.rgb);' : ''}
        ${bare ? '}' : ''}
        if (kind == 14.) { // sequins catching the light
          vec3 cell = floor(vBind * 260.); float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float tw = pow(max(0., sin(h * 90. + dot(V, vec3(9., 7., 5.)) + t * .7)), 24.);
          outgoingLight += (diffuseColor.rgb + .2) * tw * 2.5 * (1. - smoothstep(6., 14., length(vViewPosition)));
        }
        if (kind == 20.) { // glitter in crinkled metallic cloth, fading to an even sheen with distance
          vec3 cell = floor(vBind * 150.); float h = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float tw = pow(max(0., sin(h * 90. + dot(V, vec3(11., 8., 6.)) + t * .5)), 10.);
          float near = 1. - smoothstep(3., 12., length(vViewPosition));
          outgoingLight *= mix(1., .55 + .9 * h, near);
          outgoingLight += (diffuseColor.rgb * 1.5 + .05) * mix(.12, tw * 2.2, near) * occ;
        }
        if (kind == 11.) outgoingLight = outgoingLight * .5 + uLamp.rgb * uLamp.w * (.6 + .6 * nv);
        if (kind == 12.) outgoingLight = outgoingLight * .5 + uLamp2.rgb * uLamp2.w * (.6 + .6 * nv);
        if (kind == 16.) outgoingLight = diffuseColor.rgb * (2.2 + uFx3.y * 3.) * (.75 + .5 * nv);
        if (kind == 19.) outgoingLight = outgoingLight * .4 + uLamp.rgb * (.15 + uFx3.w * 3.) * max(uLamp.w, .3);
        ${scr ? `if (kind == 17.) { // a little display: a voice trace, a sweeping scan, or alarm bars
          vec2 s = (vBind.xy - vec2(${f(scr[0])}, ${f(scr[1])})) / vec2(${f(scr[2])}, ${f(scr[3])});
          vec2 cellq = floor(s * vec2(16., 6.));
          float bar = abs(cellq.y + .5) / 6.;
          float amp = .12 + uScr.y * (.5 + .5 * sin(cellq.x * 1.7 + t * 23.) * sin(cellq.x * .6 - t * 11.));
          float on = step(bar, amp * (1. - abs(s.x) * .6));
          vec3 c = vec3(1., .62, .2) * on * (.5 + uScr.y * 2.);
          if (uScr.x > .5 && uScr.x < 1.5) c = vec3(1., .08, .04) * (mix(1.5, step(.5, fract(s.x * 2. + t * 3.)) * 3., uScr.w) + .6);
          if (uScr.x > 1.5 && uScr.x < 2.5) c = vec3(.3, .5, 1.) * step(bar, .1) * (.3 + .3 * sin(t * 1.5)) * step(abs(s.x), .5);
          if (uScr.x > 2.5) c = vec3(.2, 1., .5) * (exp(-abs(s.x - sin(t * 5.)) * 6.) * 3. + .25 * step(.8, fract(s.y * 4. + t)));
          vec2 gq = abs(fract(s * vec2(16., 6.)) - .5);
          outgoingLight = outgoingLight * .3 + c * (1. - smoothstep(.35, .5, max(gq.x, gq.y)) * .7);
        }` : ''}
        outgoingLight += vec3(1.,.85,.7) * uFx.x * (.4 + 1.2 * (1. - nv));
        if (uFx3.y > 0.) outgoingLight += uGlowC * uFx3.y * (.12 + 1.6 * pow(1. - nv, 2.)) * (.75 + .5 * nz);
        float lum = dot(outgoingLight, vec3(.3, .59, .11));
        if (uFx.z > 0.) { // hologram
          float scan = .65 + .35*sin(vBind.y * 260. + t*6.), roll = smoothstep(.9, 1., sin(vBind.y * 4. - t * 2.));
          vec3 h = vec3(.25,.6,1.) * (.2 + 1.6*pow(1.-nv,2.) + lum * 1.6 + roll * .5) * scan * (.9 + .1 * sin(t * 40.));
          outgoingLight = mix(outgoingLight, h, uFx.z);
          diffuseColor.a = mix(1., clamp(.35 + .6 * (1. - nv) + lum * .5, 0., .9) * (.7 + .3 * scan), uFx.z);
        }
        if (uFx2.y > 0.) { // ghost
          outgoingLight = mix(outgoingLight, vec3(.55, .75, .9) * (.15 + lum * 1.2 + 1.2 * pow(1. - nv, 2.)), uFx2.y);
          diffuseColor.a = mix(diffuseColor.a, clamp(.18 + .7 * pow(1. - nv, 1.5) + .15 * nz, 0., .85), uFx2.y);
        }
        if (uFx2.z > 0.) { // golden spirit
          float sp = step(.985, fract(sin(dot(floor(vBind * 90.), vec3(12.9, 78.2, 37.7))) * 4375.5 + t * .8));
          vec3 g = vec3(1., .68, .25) * (.25 + lum * 2.2 + 2. * pow(1. - nv, 2.)) + vec3(1., .9, .6) * sp * 3.;
          outgoingLight = mix(outgoingLight, g, uFx2.z);
          diffuseColor.a = mix(diffuseColor.a, clamp(.6 + .4 * (1. - nv) + lum * .3, 0., 1.), uFx2.z);
        }
        if (uFx3.x > 0.) outgoingLight += vec3(.3, .5, .8) * uFx3.x * pow(1. - nv, 2.) * .6;
        outgoingLight += uGlowC * burn * 6.;
        if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb * uFill;
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `cast${coat ? 'c' : cards ? 'h' : ''}${rich ? 'r' : ''}${fine ? 'f' : ''}${K}${sway ? 's' : ''}${def.dyed ? 'd' : ''}${def.meta.dyeAll ? 'a' : ''}${vc ? 'v' : ''}${def.coat ? 'u' : ''}${cut ? 'x' : ''}${scr ? scr.join() : ''}`;
  adopt(mat, 'body');
  return mat;
}

// Kept for callers of the baseline.
export function chromeMaterial(u) {
  return new THREE.MeshStandardMaterial({ color: 0xd8dce4, roughness: 0.16, metalness: 1, envMapIntensity: 1.8 });
}
