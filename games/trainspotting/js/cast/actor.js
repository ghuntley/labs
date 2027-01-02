// Skinned characters: clip blending, head tracking, faces and cloth sway.
import * as THREE from '../gfx/three.js';
import { pack, hold, letGo, tex, once, using, draws, depsOf, bytes, forget, cached } from '../gfx/assets.js';
import { fabric, G, VOL_PARS, IND_PARS, INDIRECT, matQuality, TIERS, RIG_PARS, RIG_SKIN, SHAPE } from '../gfx/materials.js';
import { T as TUNE } from '../core/tuning.js';
import { FACES } from '../core/moods.js';
import { fileFor, ALIAS2, MORE_POSES, GRIP } from './roster.js';
import { Grip } from './grip.js';
import { merge } from './lod.js';
import { mouthParts, mouthLight, showTeeth } from './mouth.js';
import { R as LOOK } from '../gfx/tuning.js';

let RIG = null, ANIM = null;
const B = {};
let NB = 0, NT = 0;

export async function loadRig() {
  if (ANIM) return;
  const [rig, an] = await Promise.all([bytes('cast/rig.json').then(b => JSON.parse(new TextDecoder().decode(b))), pack('anims.bin')]);
  RIG = rig; NB = rig.bones.length; NT = an.tracks.length;
  rig.bones.forEach((b, i) => { B[b] = i; });
  const rot = new Float32Array(an.v.rot.length); for (let i = 0; i < rot.length; i++) rot[i] = an.v.rot[i] / 32767;
  const root = new Float32Array(an.v.root.length); for (let i = 0; i < root.length; i++) root[i] = an.v.root[i] / 8000;
  ANIM = { clips: an.clips, rot, root };
  for (const k in an.clips) { const c = an.clips[k]; c.dur = (c.loop ? c.n : Math.max(1, c.n - 1)) / c.fps; c.name = k; }
  LEG0 = B.thighL; tmp = new Float32Array(NT * 4);
}
let LEG0 = 0, tmp = null;

// Clip flags from tests/trainspotting/art/moves.py: floor, still, gaze, seat, up.
const find = (sex, name) => { const C = ANIM.clips; return C[name] || C[`${sex}_${name}`] || C[`m_${name}`] || C[`f_${name}`]; };
export const hasClip = n => !!(POSES[n] || ANIM && (find('m', n) || ALIAS2[n] && find('m', ALIAS2[n])));
export const clipDur = n => { const c = clipFor('m', POSES[n]?.base || n); return c ? c.dur : 1; };
export function clipFor(sex, name) { return find(sex, name) || ALIAS2[name] && find(sex, ALIAS2[name]) || find(sex, 'idle'); }
const gaitFor = (sex, name) => { const c = find(sex, 'g_' + name) || find(sex, name); return c?.speed ? c : find(sex, 'walk'); };
// Gaits that never break into a run.
const STEADY = /^(sneak|carry|stagger|limp|push|crawl|drag)$/;
// Above this speed an ordinary run becomes a sprint.
const SPRINT_MPS = 6.2;

function geometry(d, p, morphs) {
  const v = d.v, k = p.k, g = new THREE.BufferGeometry();
  const P = v[k + '.p'], n = P.length / 3;
  const pos = new Float32Array(P.length); for (let i = 0; i < P.length; i++) pos[i] = P[i] / 8000;
  const U = v[k + '.uv'], uv = new Float32Array(U.length), us = p.kind === 'cloth' ? 1000 : 32000;
  for (let i = 0; i < U.length; i++) uv[i] = U[i] / us;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(v[k + '.n'], 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(v[k + '.j'], 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(v[k + '.w'], 4, true));
  if (v[k + '.col']) {
    const c = v[k + '.col'], col = new Float32Array(c.length); for (let i = 0; i < c.length; i++) col[i] = (c[i] / 255) ** 2.2;
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  if (v[k + '.s']) g.setAttribute('skin', new THREE.BufferAttribute(v[k + '.s'], 1, true));
  let mouth = null;
  if (v[k + '.o']) {
    mouth = mouthParts(uv, v[k + '.i'], v[k + '.o']);
    g.setAttribute('hollow', mouth ? new THREE.BufferAttribute(mouthLight(pos, mouth), 1) : new THREE.BufferAttribute(v[k + '.o'], 1, true));
  }
  g.setIndex(new THREE.BufferAttribute(v[k + '.i'], 1));
  const names = [];
  if (morphs && p.morphs?.some(m => morphs.includes(m))) { // an empty list of shapes breaks the shader
    g.morphAttributes.position = []; g.morphTargetsRelative = true;
    for (const m of p.morphs) {
      if (!morphs.includes(m)) continue;
      const a = new Float32Array(n * 3), I = v[`${k}.${m}.i`], D = v[`${k}.${m}.d`];
      for (let i = 0; i < I.length; i++) { a[I[i] * 3] = D[i * 3] / 20000; a[I[i] * 3 + 1] = D[i * 3 + 1] / 20000; a[I[i] * 3 + 2] = D[i * 3 + 2] / 20000; }
      if (mouth && (m === 'talk' || m === 'oo' || m === 'ee')) showTeeth(a, mouth);
      g.morphAttributes.position.push(new THREE.BufferAttribute(a, 3)); names.push(m);
    }
  }
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
  return { g, names };
}

export const actorQuality = { simple: false, morphs: true, shadows: true };
const shared = { uRim: { value: new THREE.Color(0, 0, 0) }, uRim2: { value: new THREE.Color(0, 0, 0) }, uFill: { value: new THREE.Color(0, 0, 0) }, uFillK: { value: 0.5 }, uKey: { value: 0 } };
export const actorLight = shared;

// Skin scatters red light past the terminator; cloth takes a soft sheen and a fine weave; eyes stay wet.
const SKIN_DIRECT = `
float gSkin = 0.0; float gSheen = 0.0; float gHair = 0.0; float gLock = 0.0; float gMouth = 0.0;
void RE_Direct_S(const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial material, inout ReflectedLight out_){
  RE_Direct_Physical(l, P, N, V, CN, material, out_);
  float nl = dot(N, l.direction);
  if (gSkin > 0.0) {
    vec3 w = vec3(0.55, 0.24, 0.14) * gSkin;
    vec3 sc = max((vec3(nl) + w) / ((1.0 + w) * (1.0 + w)), 0.0) - max(nl, 0.0);
    out_.directDiffuse += l.color * max(sc, 0.0) * material.diffuseColor * RECIPROCAL_PI * 1.3;
    float back = pow(saturate(dot(V, -normalize(l.direction + N * 0.5))), 6.0);
    out_.directDiffuse += l.color * back * gSkin * vec3(0.5, 0.12, 0.06) * material.diffuseColor * RECIPROCAL_PI;
  }
  if (gSheen > 0.0) { float f = pow(1.0 - saturate(dot(N, V)), 4.0);
    out_.directDiffuse += l.color * f * gSheen * saturate(nl * 0.5 + 0.5) * (material.diffuseColor * 1.5 + 0.03) * RECIPROCAL_PI; }
  if (gMouth > 0.0) out_.directDiffuse += l.color * max(saturate(nl * 0.4 + 0.6) - max(nl, 0.0), 0.0) * material.diffuseColor * RECIPROCAL_PI * gMouth;
  if (gLock > 0.0) out_.directDiffuse += l.color * max(saturate((nl + 0.4) / 1.4) - max(nl, 0.0), 0.0) * material.diffuseColor * RECIPROCAL_PI * 0.7 * gLock;
  if (gHair > 0.0) { // a broad band of sheen across the strands
    vec3 T = normalize(cross(N, cross(vec3(0.0, 1.0, 0.0), N)) + N * 0.15); vec3 H = normalize(l.direction + V); float th = dot(T, H);
    out_.directSpecular += l.color * pow(sqrt(max(0.0, 1.0 - th * th)), 60.0) * 0.02 * gHair * saturate(nl + 0.3) * (material.diffuseColor * 3.0 + 0.3); }
}
#undef RE_Direct
#define RE_Direct RE_Direct_S
`;

function skinShader(m, kind, o = {}) {
  const mapped = !!m.normalMap, cloth = kind === 'cloth', hair = kind === 'hair', kit = kind === 'kit', rich = matQuality.level >= 2, far = !!o.far;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, shared, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VOL_PARS}\nuniform vec4 uWear; uniform vec3 uBake, uBake2; uniform float uFillK; attribute float skin; attribute float hollow;
      varying vec3 vAW; varying vec3 vAE; varying vec3 vAL; varying float vSkin; varying float vLow; varying float vHol;`)
      .replace('#include <common>', far ? '#include <common>\nattribute float slot; varying float vSlot;' : '#include <common>')
      .replace('#include <project_vertex>', `#include <project_vertex>${far ? ' vSlot = slot;' : ''}
      vAW = (modelMatrix * vec4(transformed, 1.0)).xyz; vSkin = ${o.skin ? 'skin' : '0.0'}; vHol = ${o.hollow ? 'hollow' : '0.0'}; vLow = ${o.fur ? 'position.y * 4.0 + 0.3' : 'position.y'}; vAE = vec3(0.0); vAL = vec3(0.0, 0.5, 0.0);
      if (uWear.w > 0.5) { vec3 q = volAt(vAW + inverseTransformDirection(transformedNormal, viewMatrix) * 0.15); vec2 e = texture(tVol, q).xy;
        vAE = (uBake * e.x + uBake2 * e.y) * uFillK; vAL = texture(tDir, q).xyz * 2.0 - 1.0; }`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      ${far ? 'uniform sampler2D tHead, tHair; varying float vSlot;' : ''}
      ${RIG_PARS}
      uniform vec3 uRim, uRim2; uniform float uKey; uniform vec3 uFill; uniform vec4 uWear; uniform float uAmb, uWet; uniform sampler2D tWeave, tH;
      varying vec3 vAW; varying vec3 vAE; varying vec3 vAL; varying float vSkin; varying float vLow; varying float vHol;`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${IND_PARS}\n${SKIN_DIRECT}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; float aAO = 1.0; vec3 pk = vec3(0.5, 0.5, roughness); vec2 weave = vec2(0.0);
        ${mapped ? 'pk = texture2D(normalMap, vNormalMapUv).xyz; roughnessFactor = pk.b;' : ''}
        float lockK = ${o.locks ? (hair ? '1.0' : 'smoothstep(0.8, 0.95, pk.b)') : '0.0'}; ${o.locks && !hair ? 'roughnessFactor = mix(min(roughnessFactor, 0.8), 0.62, lockK);' : ''}
        ${kit ? 'roughnessFactor = mix(0.95, 0.16, vSkin);' : ''}
        ${o.hollow ? `if (vHol > 0.0) { // inside the mouth: ivory teeth and a warm, dim interior
          vec3 mc = diffuseColor.rgb; float ml = dot(mc, vec3(0.3, 0.6, 0.1));
          float tooth = smoothstep(0.06, 0.24, ml) * (1.0 - smoothstep(0.5, 0.78, (mc.r - mc.g) / max(mc.r, 1e-3)));
          vec3 flesh = max(mc * 2.2, vec3(0.2, 0.06, 0.055));
          diffuseColor.rgb = mix(min(flesh, vec3(0.42, 0.16, 0.14)), vec3(0.5, 0.44, 0.36) * clamp(0.35 + ml * 2.0, 0.0, 1.1), tooth);
          roughnessFactor = mix(0.5, 0.3, tooth); }` : ''}
        ${cloth && mapped ? 'vec3 ch = texture2D(tH, vNormalMapUv).xyz; aAO = mix(1.0, ch.g, 0.6); diffuseColor.rgb *= 0.85 + 0.3 * ch.r;' : ''}
        ${o.weave ? `{ float nearK = 1.0 - smoothstep(1.5, 5.0, length(vViewPosition));
          vec3 wv = texture2D(tWeave, vMapUv * ${kind === 'head' ? '22.0' : '14.0'}).xyz;
          ${kind === 'head' ? 'weave = (wv.xy * 2.0 - 1.0) * 0.5 * nearK * vSkin; roughnessFactor += (wv.z - 0.5) * 0.15 * nearK * vSkin;'
            : 'float cl = (1.0 - vSkin) * smoothstep(0.55, 0.7, roughnessFactor); weave = (wv.xy * 2.0 - 1.0) * 1.6 * nearK * cl; diffuseColor.rgb *= 1.0 + (wv.z - 0.9) * 1.5 * nearK * cl;'} }` : ''}
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.55, uWet * (1.0 - uWear.y)); diffuseColor.rgb *= 1.0 - 0.25 * uWet * (1.0 - vSkin);`)
      .replace('#include <normal_fragment_begin>', (o.locks || o.soft) && hair ? '#include <normal_fragment_begin>\nnormal = normalize(vNormal);' : '#include <normal_fragment_begin>')
      .replace('#include <normal_fragment_maps>', mapped ? `{ vec3 mapN; mapN.xy = (pk.xy * 2.0 - 1.0) * normalScale + weave; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }` : '')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        { float eye = 1.0 - step(0.15, roughnessFactor);
          gSkin = ${kit ? '0.0' : 'vSkin * (1.0 - eye)'}; gSheen = ${hair || kit ? '0.0' : cloth ? '0.8' : o.fur ? 'smoothstep(0.6, 0.8, roughnessFactor) * 1.1' : '(1.0 - vSkin) * smoothstep(0.6, 0.8, roughnessFactor) * 0.6 * (1.0 - lockK)'}; gHair = ${o.locks ? '1.3 * lockK' : hair ? '1.0' : '0.0'}; gLock = lockK;
          material.specularColor = mix(vec3(0.028), vec3(0.04), 1.0 - gSkin); material.specularF90 = mix(1.0, 0.5, gSheen);
          ${o.hollow ? 'if (vHol > 0.0) { gMouth = 1.0; gSkin = 0.0; gSheen = 0.0; material.specularColor *= vHol; material.specularF90 = 0.3 * vHol; }' : ''}
          ${hair ? 'material.specularColor *= 0.5; material.specularF90 = 0.4;' : o.locks ? 'material.specularColor *= 1.0 - 0.5 * lockK; material.specularF90 *= 1.0 - 0.6 * lockK;' : ''} }`)
      .replace('#include <lights_fragment_end>', `vec3 gP = vAW; vec3 gL = vAL; float gAO = aAO * mix(0.6, 1.0, smoothstep(0.0, 0.7, vLow));
        vec3 gE = vAE + uFill * PI * (uWear.y > 0.5 ? 1.0 : 0.0);
        { vec3 gE0 = gE; ${SHAPE} gE = mix(gE0, gE, 0.5); }
        ${INDIRECT}
        #include <lights_fragment_end>
        ${RIG_SKIN}
        // a soft key from beside the lens, so that faces read in a dim room; it fades where the room is bright enough
        if (uKey > 0.0) { float kk = saturate(dot(normal, normalize(vec3(-0.45, 0.5, 0.75))) * 0.7 + 0.3);
          vec3 kl = gE * RECIPROCAL_PI + uFill; float kn = 1.0 / (1.0 + dot(kl, vec3(0.3, 0.6, 0.1)) * 4.0);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * (kl * 0.8 + 0.02) * kn * kk * uKey; }
      { float fr = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        if (uWear.y < 0.5) reflectedLight.indirectDiffuse += diffuseColor.rgb * uFill * (0.6 + 0.4 * normal.y);
        ${o.hollow ? `if (vHol > 0.0) { // shaded once, and never quite black: a share of the light on the face finds its way in
          fr = 0.0; float inK = vHol * ${LOOK.mouthLight.toFixed(2)};
          reflectedLight.directDiffuse *= inK; reflectedLight.directSpecular *= inK; reflectedLight.indirectSpecular *= inK * 0.5;
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * inK * 1.3 + diffuseColor.rgb * vec3(0.05, 0.04, 0.04) * vHol; }` : ''}
        // rim: strongest on the side the key light comes from
        vec3 wN = inverseTransformDirection(normal, viewMatrix); float side = uWear.y > 0.5 ? 0.5 + 0.8 * saturate(dot(wN, vAL) + 0.3) : 1.0;
        // the second rim comes from the other side of the frame
        vec3 rim = uRim * (0.5 + 0.5 * saturate(0.5 - normal.x)) + uRim2 * saturate(normal.x * 1.2 + 0.1);
        reflectedLight.indirectDiffuse += rim * fr * side * (0.35 + diffuseColor.rgb) + gE * RECIPROCAL_PI * fr * fr * 0.3 * side * (0.3 + diffuseColor.rgb); }`);
    if (far) f = f.replace('#include <map_fragment>', `if (vSlot < 0.5) diffuseColor *= texture2D(map, vMapUv);
        else if (vSlot < 1.5) diffuseColor *= texture2D(tHead, vMapUv);
        else if (vSlot < 2.5) { diffuseColor *= texture2D(tHair, vMapUv); if (diffuseColor.a < 0.35) discard; }
        diffuseColor.a = 1.0;`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vSlot > 1.5 && vSlot < 2.5) normal = normalize(vNormal);');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `actor-${far}${kind}${mapped}${!!o.skin}${!!o.weave}${!!o.hollow}${!!o.locks}${!!o.soft}${!!o.fur}${rich}`;
}

const used = new Map(); let tick = 0;
// Lets go of characters not seen for a while, which keeps long sessions within a phone's memory.
export function trimActors(keep, max = 16) {
  for (const id of keep) used.set(id, ++tick);
  const old = [...used.keys()].filter(id => !keep.includes(id)).sort((a, b) => used.get(a) - used.get(b));
  const gone = old.slice(0, Math.max(0, used.size - max));
  for (const id of gone) {
    used.delete(id); 
    for (const k of cached(`a:${id}:`)) {
      once(k).then(a => { a.gone = true; if (a.far) { a.far.g.dispose(); a.far.m.dispose(); } for (const p of a.parts) { p.g.dispose(); if (p.kind !== 'cloth' && p.kind !== 'kit') { letGo(p.m.map); letGo(p.m.normalMap); } p.m.dispose(); } }).catch(() => {});
      forget(k);
    }
  }
  return gone;
}

export function loadActor(id) {
  used.set(id, ++tick);
  return using(`a:${id}:${matQuality.level}:${actorQuality.morphs}:${actorQuality.msaa}`, async () => {
    const d = await pack(`cast/${fileFor(id)}.bin`), need = [];
    // costumes borrow the head of the person who wears them
    const list = d.parts.map(p => [d, p]);
    if (d.body) { const b = await pack(`cast/${d.body}.bin`); list.unshift(...b.parts.filter(p => p.kind !== 'head' && p.kind !== 'hair').map(p => [b, p])); }
    if (d.head) { const h = await pack(`cast/${d.head}.bin`); for (const p of h.parts) if (p.kind === 'head' || p.kind === 'hair') list.push([h, p]); }
    const parts = await Promise.all(list.map(async ([d, p]) => {
      const morphs = !actorQuality.morphs || !p.morphs ? null : actorQuality.morphs === 'few' ? (p.kind === 'head' ? ['blink', 'talk', 'oo', 'smile', 'sad', 'angry', 'fear'] : p.locks ? ['blink', 'talk', 'oo', 'smile'] : ['blink']) : p.morphs;
      const { g, names } = geometry(d, p, morphs);
      let m, gain = 0;
      const M = actorQuality.simple ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
      if (p.kind === 'kit') {
        m = new M({ vertexColors: true, side: THREE.DoubleSide });
        if (!actorQuality.simple) { m.roughness = 0.5; skinShader(m, 'kit', { skin: true }); }
      } else if (p.kind === 'cloth') {
        const f = await fabric(d.fabric); need.push(...depsOf(f));
        m = new M({ map: f.map, vertexColors: true, side: THREE.DoubleSide }); m.color.setScalar(f.gain); gain = f.gain * f.avg;
        if (!actorQuality.simple) { m.normalMap = f.normal; m.roughness = 0.92; m.normalScale.set(1, 1); skinShader(m, 'cloth', { uniforms: { tH: { value: f.height } } }); }
      } else {
        const low = matQuality.level === 1, map = await hold(d.v[p.k + '.c'], { max: low ? 512 : 0 }); need.push(map);
        m = new M({ map });
        if (p.kind === 'hair' && d.v[p.k + '.col']) m.vertexColors = true;
        if (p.kind === 'hair') { m.alphaTest = 0.35; m.side = THREE.DoubleSide; m.alphaToCoverage = !!actorQuality.msaa; }
        if (!actorQuality.simple) {
          m.roughness = p.kind === 'head' ? 0.55 : p.kind === 'hair' ? (p.locks ? 0.62 : 0.6) : 0.8; m.metalness = 0;
          if (d.v[p.k + '.m']) { m.normalMap = await hold(d.v[p.k + '.m'], { srgb: false, max: low ? 256 : 0 }); need.push(m.normalMap); m.normalScale.set(1, 1); }
          const skin = !!d.v[p.k + '.s'], weave = skin && !low && !!m.normalMap;
          const cloth = weave ? await tex(`tex/${p.kind === 'head' ? 'tooth' : 'wool'}_n.webp`, { srgb: false, repeat: true, max: TIERS[matQuality.level].nmax }) : null; need.push(cloth);
          skinShader(m, p.kind, { skin, weave, locks: !!p.locks, soft: !!p.soft, fur: !!p.fur, hollow: !!d.v[p.k + '.o'], uniforms: weave ? { tWeave: { value: cloth } } : {} });
        }
      }
      return { g, m, names, kind: p.kind, gain };
    }));
    return draws({ d, parts }, ...need);
  });
}

// The lighter, single-mesh copy of a character, made the first time it is wanted. Work stops at `until`
// (a time on performance.now) and carries on at the next call; until then the answer is undefined.
function farOf(asset, until = Infinity) {
  if (asset.far !== undefined) return asset.far;
  if (asset.d.tether) return (asset.far = null);
  const job = asset.farJob ||= merge(THREE, asset.parts);
  let r; do r = job.next(); while (!r.done && performance.now() < until);
  if (!r.done) return undefined;
  const L = r.value; asset.farJob = null;
  if (!L) return (asset.far = null);
  const m = new THREE.MeshStandardMaterial({ map: L.maps[0], vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  skinShader(m, 'body', { skin: true, far: true, uniforms: { tHead: { value: L.maps[1] }, tHair: { value: L.maps[2] || L.maps[1] } } });
  return (asset.far = { g: L.g, m });
}

const crowd = [], frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 1.4);
// Swaps distant characters, and all but the nearest in a crowd, for their lighter copies.
// `now` builds every copy wanted at once; otherwise the work is spread thinly over frames.
export function crowdDetail(group, cam, now = false) {
  const lv = matQuality.level; if (!lv || !LOOK.crowdDetail) return;
  crowd.length = 0;
  frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const zoom = Math.tan(cam.fov * Math.PI / 360) / 0.52; // a long lens brings people near
  for (const o of group.children) {
    const a = o.userData.actor; if (!a || !o.visible) continue;
    ball.center.set(o.position.x, o.position.y + 0.9, o.position.z);
    if (!frustum.intersectsSphere(ball)) continue;
    a.farAt = ball.center.distanceTo(cam.position) * zoom / Math.max(0.5, o.scale.x); crowd.push(a);
  }
  crowd.sort((a, b) => a.farAt - b.farAt);
  const full = LOOK.crowdFull[lv], near = LOOK.crowdNearM[lv], farM = LOOK.crowdFarM[lv];
  const until = now ? Infinity : performance.now() + LOOK.crowdBuildMs;
  for (let i = 0; i < crowd.length; i++) {
    const a = crowd[i], h = a.far ? 0.9 : 1.1; // a margin, so that nobody flickers between the two
    const want = !a.talking && (a.farAt > farM * h || i >= full && a.farAt > near * h);
    if (want === !!a.far) continue;
    if (want && a.asset.far === undefined && (performance.now() > until || !farOf(a.asset, until))) continue;
    a.setFar(want);
  }
}

const qd = new THREE.Quaternion(), qe = new THREE.Quaternion(), [V3a, V3b, V3c, V3d, V3e, V3f, V3g, V3h, V3i, V3j, V3k] = Array.from({ length: 11 }, () => new THREE.Vector3());
const ZAX = new THREE.Vector3(0, 0, 1), m4a = new THREE.Matrix4(), m4b = new THREE.Matrix4();
// Rotation carrying a limb that rests along X, with its reference axis (rx, ry, rz), onto `dir` and `ref`.
function basis(m, dir, ref) { const y = V3h.copy(ref).addScaledVector(dir, -ref.dot(dir)).normalize(); return m.makeBasis(dir, y, V3i.crossVectors(dir, y)); }
function aim(q, sg, dir, ref, rx, ry, rz) {
  basis(m4a, dir, ref); basis(m4b, V3j.set(sg, 0, 0), V3k.set(rx, ry, rz));
  return q.setFromRotationMatrix(m4a.multiply(m4b.transpose()));
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const tmpR = [0, 0, 0], qf = new THREE.Quaternion(), qg = new THREE.Quaternion();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

function sample(c, t, out, root, w) {
  let f = t * c.fps, i0, i1;
  if (c.loop) { f = ((f % c.n) + c.n) % c.n; i0 = Math.floor(f); i1 = (i0 + 1) % c.n; }
  else { f = Math.min(Math.max(f, 0), c.n - 1); i0 = Math.floor(f); i1 = Math.min(i0 + 1, c.n - 1); }
  const u = f - i0, R = ANIM.rot, a0 = (c.s + i0) * NT * 4, b0 = (c.s + i1) * NT * 4;
  for (let b = 0; b < NT; b++) {
    const a = a0 + b * 4, o = b0 + b * 4, k = b * 4;
    let x = R[a], y = R[a + 1], z = R[a + 2], ww = R[a + 3];
    const s = x * R[o] + y * R[o + 1] + z * R[o + 2] + ww * R[o + 3] < 0 ? -u : u;
    x = x * (1 - u) + R[o] * s; y = y * (1 - u) + R[o + 1] * s; z = z * (1 - u) + R[o + 2] * s; ww = ww * (1 - u) + R[o + 3] * s;
    if (w < 1) {
      const sg = (x * out[k] + y * out[k + 1] + z * out[k + 2] + ww * out[k + 3] < 0 ? -w : w);
      x = out[k] * (1 - w) + x * sg; y = out[k + 1] * (1 - w) + y * sg; z = out[k + 2] * (1 - w) + z * sg; ww = out[k + 3] * (1 - w) + ww * sg;
    }
    const l = 1 / (Math.hypot(x, y, z, ww) || 1);
    out[k] = x * l; out[k + 1] = y * l; out[k + 2] = z * l; out[k + 3] = ww * l;
  }
  const r = ANIM.root, ra = (c.s + i0) * 3, rb = (c.s + i1) * 3;
  for (let i = 0; i < 3; i++) { const val = r[ra + i] + (r[rb + i] - r[ra + i]) * u; root[i] += (val - root[i]) * w; }
}

// Hand-set poses layered over or replacing clips. Euler XYZ in radians, in the T-pose frame.
const mirror = o => { const r = { ...o }; for (const k in o) if (k.endsWith('L')) { const [x, y, z] = o[k]; r[k.slice(0, -1) + 'R'] = [x, -y, -z]; } return r; };
// `reach` places each wrist in the frame of the upper chest: [wrist, elbow, fingers, palm, curl].
const both = ([w, e, f, p, c]) => { const m = v => [-v[0], v[1], v[2]]; return { L: [w, e, f, p, c], R: [m(w), m(e), m(f), m(p), c] }; };
export const POSES = {
  pray: { base: 'idle', full: mirror({ thighL: [-0.12, 0, 0.05], shinL: [1.62, 0, 0], footL: [0.6, 0, 0], spine: [0.08, 0, 0], chest: [0.1, 0, 0], head: [0.35, 0, 0] }),
    reach: both([[0.025, -0.08, 0.24], [0.6, -1, 0], [-0.05, 0.8, 0.6], [-1, 0, 0], 0.1]), y: 0.56 },
  kneelReach: { base: 'idle', full: mirror({ thighL: [-0.35, 0, 0.08], shinL: [1.85, 0, 0], footL: [0.6, 0, 0], spine: [0.2, 0, 0], chest: [0.15, 0, 0] }),
    reach: both([[0.14, -0.22, 0.4], [0.6, -1, -0.2], [-0.2, -0.5, 1], [-0.4, -1, 0], 0.35]), y: 0.54 },
  // kneeling astride behind someone who leans back, hands on their shoulders
  kneelHold: { base: 'idle', full: mirror({ thighL: [-0.75, 0, 0.42], shinL: [2.1, 0, 0], footL: [0.5, 0, 0], spine: [0.12, 0, 0], chest: [0.08, 0, 0], head: [0.25, 0, 0] }),
    reach: both([[0.19, -0.2, 0.36], [0.8, -1, -0.2], [-0.3, -0.5, 1], [-0.5, -1, 0], 0.4]), y: 0.38 },
  bow: { base: 'idle', over: { spine: [0.15, 0, 0], head: [0.4, 0, 0] } },
  cradle: { base: 'idle', reach: { L: [[0.02, -0.23, 0.28], [0.6, -1, 0.1], [-1, 0.1, 0.1], [0, 1, -0.4], 0.45], R: [[-0.15, -0.22, 0.33], [-0.6, -1, 0], [1, 0.25, 0.1], [0, 0.4, -1], 0.4] } },
  embrace: { base: 'idle', over: { spine: [0.05, 0, 0], head: [0.1, 0.45, 0.1] },
    reach: { L: [[0.12, 0.06, 0.4], [1, -0.3, 0], [-1, 0.1, 0.3], [0, 0, -1], 0.4], R: [[-0.12, -0.08, 0.4], [-1, -0.5, 0], [1, 0.2, 0.3], [0, 0, -1], 0.4] } },
  torch: { base: 'idle', reach: { R: [[-0.3, 0.02, 0.3], [-0.8, -1, -0.3], [0.1, 0.15, 1], [1, 0, -0.1], 1.3] } },
  offer: { base: 'idle', reach: { R: [[-0.16, -0.14, 0.4], [-0.6, -1, -0.2], [0.1, 0.1, 1], [0.4, 1, 0], 0.25] } },
  feel: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: { R: [[-0.06, -0.3, 0.5], [-0.8, -1, -0.2], [0.6, 0.1, 0.8], [-0.3, 0, 1], 0.15] } },
  raise: { base: 'idle', reach: { R: [[-0.26, 0.36, 0.26], [-1, -0.5, 0], [-0.05, 1, 0.15], [0.3, 0, 1], 0.6] } },
  belly: { base: 'idle', reach: { L: [[0.17, -0.13, 0.29], [1, -0.6, -0.3], [-0.8, -0.2, 0.55], [-0.55, 0, -0.8], 0.3], R: [[-0.16, -0.25, 0.29], [-1, -0.6, -0.3], [0.8, 0.1, 0.55], [0.55, 0.2, -0.8], 0.3] } },
  // the two halves of a throw, and both arms spread to shoo something along
  windUp: { base: 'idle', over: { spine: [-0.06, -0.3, 0], chest: [-0.05, -0.2, 0] }, reach: { R: [[-0.36, 0.36, -0.02], [-1, -0.2, -0.2], [-0.1, 1, -0.3], [0.2, 0.2, 1], 0.7], L: [[0.22, -0.05, 0.36], [0.8, -0.8, 0], [0, 0.2, 1], [-1, 0, 0], 0.3] } },
  shoo: { base: 'idle', over: { spine: [0.08, 0, 0] }, reach: both([[0.46, 0.02, 0.3], [0.5, -1, -0.2], [0.5, 0.7, 0.5], [0, 0, 1], 0.15]) },
  pour: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: { R: [[-0.12, -0.12, 0.36], [-1, -0.4, -0.2], [0.5, 0, 1], [1, 0, -0.3], 0.9], L: [[0.06, -0.26, 0.34], [0.7, -1, -0.2], [-0.5, 0, 1], [-0.6, 0.8, 0], 0.6] } },
  // both arms thrown up
  aimUp: { base: 'idle', over: { chest: [-0.08, 0, 0], head: [-0.4, 0, 0] }, reach: both([[0.24, 0.6, 0.14], [1, -0.2, 0.3], [0, 1, 0.2], [-1, 0, 0], 1.25]) },
  hands: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: both([[0.09, -0.2, 0.3], [0.7, -1, -0.2], [-0.6, 0.1, 0.8], [-0.8, 0.5, 0], 0.55]) },
};

Object.assign(POSES, MORE_POSES);

// Arms of someone prancing in a ring: each style moves the wrists through a beat. [x, y, z] for the left wrist, mirrored.
const PRANCE = [
  (s, c, k) => [0.36 + 0.05 * c, 0.22 + 0.16 * s * k, 0.18],             // both arms pumping overhead
  (s, c, k) => [0.42 + 0.1 * s, 0.12 + 0.14 * c, 0.2 + 0.12 * s * k],    // swung wide
  (s, c, k) => [0.3, 0.05 + 0.22 * s * k, 0.36 - 0.1 * s * k],           // beating down in front
];

export class Actor {
  constructor(asset, id) {
    this.id = id; this.asset = asset; const d = asset.d; this.sex = d.sex || 'm';
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.root.userData.actor = this;
    if (d.tall) this.body.scale.setScalar(d.tall);
    this.own = d.idle || null; this.ownGait = d.gait || null; this.stoop = d.stoop || 0;
    this.bones = RIG.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; return b; });
    this.rest = d.joints.map(j => new THREE.Vector3(...j));
    this.bones.forEach((b, i) => {
      const p = RIG.parent[i];
      if (p < 0) { b.position.copy(this.rest[i]); this.body.add(b); }
      else { b.position.subVectors(this.rest[i], this.rest[p]); this.bones[p].add(b); }
    });
    this.hip = this.rest[0].y;
    const hj = this.rest[B.head], ey = d.eye || [0, hj.y + 0.1, hj.z + 0.085]; this.eye = [0, ey[1] - hj.y, ey[2] - hj.z];
    this.root.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(this.bones);
    this.meshes = asset.parts.map(p => {
      const m = new THREE.SkinnedMesh(p.g, p.m); m.bind(skel, new THREE.Matrix4());
      m.castShadow = actorQuality.shadows && p.kind !== 'hair'; m.receiveShadow = actorQuality.shadows;
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.8);
      if (p.names.length) m.morphTargetDictionary = Object.fromEntries(p.names.map((n, i) => [n, i]));
      m.userData.kind = p.kind; this.body.add(m); return m;
    });
    this.hasCloth = asset.parts.some(p => p.kind === 'cloth'); this.tether = d.tether || null;
    this.hasShape = Object.fromEntries(asset.parts.flatMap(p => p.names).map(n => [n, true]));
    this.pose = new Float32Array(NT * 4); this.prev = new Float32Array(NT * 4); this.rp = [0, 1, 0]; this.prp = [0, 1, 0];
    this.cur = null; this.fade = 1; this.fadeDur = 0.3; this.t = Math.random() * 5; this.phase = Math.random();
    this.speed = 0; this.loco = true; this.gait = 'walk'; this.name = '';
    this.look = null; this.lookYaw = 0; this.lookPitch = 0; this.lookW = 0;
    this.talk = 0; this.talking = false; this.mood = {}; this.face = {}; this.blinkT = 0.5 + Math.random() * 3; this.blink = -1; this.lips = null; this.jaw = 1;
    this.glance = [0, 0]; this.glanceT = Math.random(); this.gaze = [0, 0]; this.gazeTo = [0, 0]; this.stress = 0; this.nod = 0; this.mouth = { open: 0, round: 0, wide: 0 };
    this.sway = new THREE.Vector2(); this.swayV = new THREE.Vector2(); this.last = new THREE.Vector3(); this.lean = 0; this.time = Math.random() * 10;
    this.props = {}; this.rate = 1; this.overlay = null; this.overW = 0;
    this.play('idle', 0);
  }

  play(name, fade = 0.35, { restart = false, rate = 1, then = null } = {}) {
    if (this.name === name && !restart) { this.rate = rate; return; }
    this.snapshot(fade);
    const was = this.under || (!this.loco && this.cur?.loop ? this.cur : null), wasT = this.under ? this.underT : this.t;
    this.name = name; this.def = POSES[name] || null; this.loco = false; this.under = null;
    const c = clipFor(this.sex, this.def ? this.def.base : name === 'idle' && this.own ? this.own : name);
    // someone seated gestures from the waist up
    if (c.up && was && (was.seat || was.low)) { this.under = was; this.underT = wasT; }
    this.cur = c;
    this.t = c.loop && !restart ? Math.random() * c.dur : 0; this.rate = rate; this.then = then;
    if (this.def?.full) this.t = 0;
  }
  move(fade = 0.25) { if (this.loco) return; this.snapshot(fade); this.loco = true; this.name = 'move'; this.def = null; this.then = null; this.under = null; }
  // Lays the upper body of a clip over the pose in hand, keeping its bearing in the world.
  upper(c, t, w) {
    sample(c, t, tmp, tmpR, 1);
    const P = this.pose;
    qa.fromArray(tmp, 0).multiply(qb.fromArray(tmp, 4)); qb.fromArray(P, 0).invert(); qa.premultiply(qb).toArray(tmp, 4);
    for (let b = B.spine; b < LEG0; b++) { qa.fromArray(P, b * 4).slerp(qb.fromArray(tmp, b * 4), w).toArray(P, b * 4); }
  }
  snapshot(fade) {
    if (this.cur || this.started) { this.prev.set(this.pose); this.prp = this.rp.slice(); this.fade = fade > 0 ? 0 : 1; this.fadeDur = fade || 1; }
    else this.fade = 1;
    this.started = true;
  }
  get done() { return !this.loco && this.cur && !this.cur.loop && this.t >= this.cur.dur; }
  setMood(m, k = 0.7) { this.mood = !m ? {} : typeof m === 'string' ? { [m]: k } : m; }
  settleFace() { for (const m of FACES) this.face[m] = (this.mood[m] || 0) * TUNE.faceGain; }
  hold(slot, obj, bone = 'handR', off = [0, 0, 0], rot = [0, 0, 0]) {
    if (this.props[slot]) { this.props[slot].removeFromParent(); delete this.props[slot]; }
    if (slot === 'h') this.grip = null;
    if (!obj) return null;
    const spec = slot === 'h' ? GRIP[obj.name] || {} : null;
    if (spec && !spec.fixed) { // placed afresh every frame
      obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0); obj.updateMatrix();
      this.grip = new Grip(obj, spec); this.gripW = 0; this.gripArms = null; this.body.add(obj); this.props[slot] = obj; this.gripNew = true; return obj;
    }
    obj.position.set(...off); obj.rotation.set(...rot); this.bones[B[bone]].add(obj); this.props[slot] = obj; return obj;
  }
  // Position and rotation of a bone in the frame of the body.
  fk(name, pos, rot) {
    pos.set(0, 0, 0); rot.identity();
    for (let i = B[name]; i >= 0; i = RIG.parent[i]) { const b = this.bones[i]; pos.applyQuaternion(b.quaternion).add(b.position); rot.premultiply(b.quaternion); }
    return pos;
  }
  dispose() { this.meshes[0]?.skeleton.dispose(); }
  setFar(on) {
    if (on && !this.farMesh) {
      const L = farOf(this.asset); if (!L) return;
      const m = this.farMesh = new THREE.SkinnedMesh(L.g, L.m); m.bind(this.meshes[0].skeleton, new THREE.Matrix4());
      m.receiveShadow = actorQuality.shadows; m.boundingSphere = this.meshes[0].boundingSphere; this.body.add(m);
    }
    this.far = on; if (this.farMesh) { this.farMesh.visible = on; this.farMesh.castShadow = this.meshes[0].castShadow; }
    for (const m of this.meshes) m.visible = !on;
  }
  bonePos(name, out = new THREE.Vector3()) { return this.bones[B[name]].getWorldPosition(out); }
  setOverlay(name) { if (name) { const o = POSES[name]; this.overlay = o?.over || null; this.reachOver = o?.reach || null; this.overClip = o?.clip ? find(this.sex, o.clip) : null; this.overName = name; } this.overOn = !!name; }
  // Two-bone reach: sets the arm so that the wrist lands on a point given from the upper chest.
  reach(r, w) {
    const put = (i, q) => { const c = qd.fromArray(this.pose, i * 4); c.slerp(q, w).toArray(this.pose, i * 4); };
    for (const s in r) {
      const sg = s === 'L' ? 1 : -1, U = B['upperArm' + s], F = B['foreArm' + s], S = B['shoulder' + s];
      const [to, pole, hand, palm, curl] = r[s], a = this.rest[F].distanceTo(this.rest[U]), b = this.rest[B['hand' + s]].distanceTo(this.rest[F]);
      const k = this.hip / 0.92;
      const d = V3a.set(to[0] * k, to[1] * k, to[2] * k).add(this.rest[B.upperChest]).sub(this.rest[U]);
      const len = Math.min(d.length(), (a + b) * 0.98); d.normalize();
      const along = (a * a - b * b + len * len) / (2 * len), out = Math.sqrt(Math.max(0, a * a - along * along));
      const n = V3b.set(...pole); n.addScaledVector(d, -n.dot(d)).normalize();
      const e = V3c.copy(d).multiplyScalar(along).addScaledVector(n, out).normalize();
      const f = V3d.copy(d).multiplyScalar(len).addScaledVector(e, -a).normalize();
      // the elbow bends about one axis, which in the T-pose is vertical
      const hinge = V3e.crossVectors(e, f); if (hinge.lengthSq() < 1e-6) hinge.crossVectors(n, d); hinge.normalize();
      aim(qa, sg, e, hinge, 0, -sg, 0);
      aim(qb, sg, f, hinge, 0, -sg, 0);
      aim(qe, sg, V3f.set(...hand).normalize(), V3g.set(...palm), 0, -1, 0);
      // share the twist of the wrist with the forearm
      V3g.set(0, -1, 0).applyQuaternion(qe);
      aim(qc, sg, f, V3g, 0, -1, 0); qb.slerp(qc, 0.6);
      qe.premultiply(qc.copy(qb).invert());
      qb.premultiply(qc.copy(qa).invert());
      put(S, qc.identity()); put(U, qa); put(F, qb); put(B['hand' + s], qe);
      put(B['fingers' + s], qc.setFromAxisAngle(ZAX, -sg * curl)); put(B['fingers2' + s], qc.setFromAxisAngle(ZAX, -sg * curl * 0.9));
      put(B['thumb' + s], qc.setFromAxisAngle(ZAX, -sg * curl * 0.4));
    }
  }

  update(dt) {
    this.time += dt;
    const P = this.pose, R = this.rp;
    // sideways travel, so that a keeper dives the way he is going
    const rp = this.root.position;
    if (dt > 0 && this.seen) {
      const ry = this.root.rotation.y, side = ((rp.x - this.seen.x) * Math.cos(ry) - (rp.z - this.seen.z) * Math.sin(ry)) / dt;
      if (!this.loco && this.name === 'save' && this.t < 0.15 && side < -1 && side > -30) this.cur = find(this.sex, 'saveR') || this.cur;
      this.climbT = (this.climbT || 0) + Math.min(0.2, Math.abs(rp.y - this.seen.y)) * 1.6;
    }
    (this.seen ||= new THREE.Vector3()).copy(rp);
    let clip = this.cur;
    if (this.loco) {
      const sp = this.speed, s = this.sex, gait = this.gait;
      const idle = clipFor(s, this.idleClip || (gait === 'carry' ? 'carry' : this.own || 'idle'));
      const walk = gaitFor(s, gait === 'prance' ? 'jog' : gait === 'walk' && this.ownGait ? this.ownGait : gait);
      const run = STEADY.test(gait) ? walk : gaitFor(s, gait === 'prance' ? 'jog' : gait === 'sprint' || sp > SPRINT_MPS ? 'sprint' : 'run');
      const fast = gait === 'walk' && !this.ownGait ? gaitFor(s, 'walkFast') : walk;
      const ws = (walk.speed || 1) * this.hip, fs = (fast.speed || 1) * this.hip, rs = (run.speed || 1) * this.hip;
      let a = walk, b = fast, k = 0;
      if (sp > fs) { a = fast; b = run; k = Math.min(1, (sp - fs) / Math.max(0.1, (rs - fs) * 0.7)); }
      else k = Math.max(0, Math.min(1, (sp - ws) / Math.max(0.01, fs - ws)));
      // two-stride cycles keep step with one-stride ones
      const cyc = c => c.speed && c.dur > 2 && c.name !== 'push' ? 2 : 1, ca = cyc(a), cb = cyc(b);
      const cs = ((a.speed || 1) + ((b.speed || 1) - (a.speed || 1)) * k) * this.hip, dur = a.dur / ca + (b.dur / cb - a.dur / ca) * k;
      this.phase = (this.phase + dt * Math.max(sp, this.gait === 'prance' ? cs * 0.75 : 0.3) / cs / dur) % 2;
      this.t += dt;
      this.moveW = damp(this.moveW || 0, sp > 0.08 ? 1 : 0, 12, dt);
      sample(idle, this.t, P, R, 1);
      if (this.moveW > 0.01) {
        sample(a, (this.phase / ca % 1) * a.dur, P, R, this.moveW);
        if (k > 0.01 && b !== a) sample(b, (this.phase / cb % 1) * b.dur, P, R, k * this.moveW);
      }
      clip = this.moveW > 0.5 ? a : idle;
    } else {
      if (this.name === 'lieFront') this.cur = find(this.sex, { rifle: 'lieFrontAim', specs: 'lieFrontSpecs' }[this.grip?.kind]) || find(this.sex, 'lieFront');
      this.t += dt * this.rate;
      if (this.done && this.then) { const n = this.then; this.play(n); }
      clip = this.cur;
      if (this.under) {
        this.underT += dt; sample(this.under, this.underT, P, R, 1);
        this.upper(this.cur, this.t, 1);
      } else sample(this.cur, this.t, P, R, 1);
      if (this.def?.full) {
        for (let b = 0; b < NT; b++) { P[b * 4] = P[b * 4 + 1] = P[b * 4 + 2] = 0; P[b * 4 + 3] = 1; }
        for (const n in this.def.full) { qa.setFromEuler(e3.set(...this.def.full[n], 'YZX')); qa.toArray(P, B[n] * 4); }
        qa.setFromEuler(e3.set(0, 0, -0.5)); qa.toArray(P, B.fingersL * 4); qa.setFromEuler(e3.set(0, 0, 0.5)); qa.toArray(P, B.fingersR * 4);
        const t = this.time, live = this.eyesShut ? 0 : 1;
        qa.setFromEuler(e3.set(Math.sin(t * 1.6) * 0.02 * live, Math.sin(t * 0.7) * 0.03 * live, Math.sin(t * 0.5 + 1) * 0.015 * live)); qb.fromArray(P, B.chest * 4).multiply(qa).toArray(P, B.chest * 4);
        qa.setFromEuler(e3.set(Math.sin(t * 0.9 + 2) * 0.04 * live, Math.sin(t * 0.6) * 0.08 * live, 0)); qb.fromArray(P, B.head * 4).multiply(qa).toArray(P, B.head * 4);
        R[0] = 0; R[1] = this.def.y; R[2] = 0;
      }
      if (this.def?.over) this.applyOver(this.def.over, 1);
      if (this.def?.reach) this.reach(this.def.reach, 1);
    }
    const clasp = this.grip ? this.grip.curl : this.clasp;
    if (clasp && !(this.def?.reach)) { // fingers close round whatever the right hand carries
      qa.setFromAxisAngle(ZAX, clasp).toArray(P, B.fingersR * 4); qa.setFromAxisAngle(ZAX, clasp * 0.9).toArray(P, B.fingers2R * 4);
      qa.setFromAxisAngle(ZAX, clasp * 0.4).toArray(P, B.thumbR * 4);
    }
    if (this.grip) {
      const arms = this.overOn && this.reachOver && this.grip.kind !== 'both' ? null : this.grip.arms(this);
      if (arms) this.gripArms = arms;
      this.gripW = this.gripNew ? (arms ? 1 : 0) : damp(this.gripW, arms ? 1 : 0, 10, dt); this.gripNew = false;
      if (this.gripArms && this.gripW > 0.01) this.reach(this.gripArms, this.gripW);
    }
    this.overW = damp(this.overW, this.overOn ? 1 : 0, this.overOn ? 8 : this.cur && !this.cur.loop ? 25 : 6, dt);
    if (this.overClip && this.overW > 0.01) { sample(this.overClip, (this.climbT || 0) + this.time * 0.25, P, R, this.overW); if (this.overW > 0.5) clip = this.overClip; }
    if (this.overlay && this.overW > 0.01) this.applyOver(this.overlay, this.overW);
    this.pranceW = damp(this.pranceW || 0, this.prance != null && this.loco ? 1 : 0, 6, dt);
    if (this.pranceW > 0.01) this.prancing(this.pranceW);
    else if (this.reachOver && this.overW > 0.01 && this.grip?.kind !== 'both') {
      const t = this.time;
      if (this.overName === 'torch') { // the brand is never held quite still
        const [w, ...rest] = this.reachOver.R, lift = this.nod * 0.08;
        this.reach({ R: [[w[0] + Math.sin(t * 1.1) * 0.04, w[1] + Math.sin(t * 1.7 + 1) * 0.04 + lift, w[2] + Math.sin(t * 0.8 + 2) * 0.03], ...rest] }, this.overW);
      } else {
        this.reach(this.reachOver, this.overW);
        if (this.overName === 'cradle' && !(this.loco && this.speed > 0.2)) { // rocking a child
          const s = Math.sin(t * 2.2) * this.overW;
          this.applyOver({ spine: [0, 0.07 * s, 0.025 * s], chest: [0.01 * Math.cos(t * 4.4), 0.05 * s, 0.02 * s] }, 1);
        }
      }
    }
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeDur);
      const w = this.fade * this.fade * (3 - 2 * this.fade);
      for (let k = 0; k < NT * 4; k += 4) { qa.fromArray(this.prev, k); qb.fromArray(P, k); qa.slerp(qb, w).toArray(P, k); }
      for (let i = 0; i < 3; i++) R[i] = this.prp[i] + (R[i] - this.prp[i]) * w;
    }
    for (let b = 0; b < NT; b++) this.bones[b].quaternion.fromArray(P, b * 4);
    const h = this.bones[0];
    h.position.set(R[0] * this.hip, R[1] * this.hip, R[2] * this.hip);

    const down = !!clip?.floor;
    if (this.stoop && !down) { qa.setFromEuler(e3.set(this.stoop, 0, 0)); this.bones[B.chest].quaternion.multiply(qa); qa.setFromEuler(e3.set(-this.stoop * 0.7, 0, 0)); this.bones[B.neck].quaternion.multiply(qa); }
    if (this.lean) { qa.setFromEuler(e3.set(Math.abs(this.lean) * 0.2 + (this.pitchLean || 0), 0, -this.lean)); this.bones[B.spine].quaternion.premultiply(qa); }
    else if (this.pitchLean) { qa.setFromEuler(e3.set(this.pitchLean, 0, 0)); this.bones[B.spine].quaternion.premultiply(qa); }

    // head tracking
    let yaw = 0, pitch = 0, on = 0;
    this.gazeTo[0] = this.gazeTo[1] = 0;
    const gaze = down || clip?.still ? 0 : clip?.gaze ?? 1;
    if (this.look && gaze > 0) {
      v3.copy(this.look); this.root.worldToLocal(v3); v3.y -= this.hip + 0.7 * (this.hip / 0.9) - (1 - R[1]) * this.hip;
      yaw = Math.atan2(v3.x, v3.z); pitch = -Math.atan2(v3.y, Math.hypot(v3.x, v3.z));
      if (Math.abs(yaw) < 2.1) {
        on = gaze; const y0 = yaw, p0 = pitch; yaw = Math.max(-1.2, Math.min(1.2, yaw)); pitch = Math.max(-0.5, Math.min(0.5, pitch));
        // the eyes run ahead of the head and finish what it leaves undone
        this.gazeTo[0] = y0 - this.lookYaw * this.lookW * 0.85; this.gazeTo[1] = p0 - this.lookPitch * this.lookW * 0.85;
      } else { yaw = pitch = 0; }
    }
    this.lookW = damp(this.lookW, on, 5, dt); this.lookYaw = damp(this.lookYaw, yaw, 6, dt); this.lookPitch = damp(this.lookPitch, pitch, 6, dt);
    if (this.lookW > 0.01) {
      // replace most of the clip's head motion with the tracked direction, allowing for the lean of the chest
      qf.identity(); for (let b = 0; b <= B.upperChest; b++) qf.multiply(this.bones[b].quaternion);
      qg.setFromEuler(e3.set(this.lookPitch, this.lookYaw, 0, 'YXZ')).premultiply(qf.invert());
      const turn = 2 * Math.acos(Math.min(1, Math.abs(qg.w))); if (turn > 1.3) qg.slerp(qa.identity(), 1 - 1.3 / turn);
      qb.identity().slerp(qg, 0.4);
      this.bones[B.neck].quaternion.slerp(qb, this.lookW * 0.85);
      qa.copy(this.bones[B.neck].quaternion).invert().multiply(qg);
      this.bones[B.head].quaternion.slerp(qa, this.lookW * 0.85);
    }
    // the head beats time with stressed syllables
    const beat = this.talking ? (this.lips ? this.lips.stress : Math.max(0, Math.sin(this.time * 4.3) * Math.sin(this.time * 1.7))) : 0;
    this.stress = damp(this.stress, beat, 9, dt); this.nod = damp(this.nod, this.stress, 7, dt);
    if (this.talk > 0.01 || this.nod > 0.01) {
      const t = this.time, A = TUNE.nodRad;
      qa.setFromEuler(e3.set((this.nod - 0.25 * this.talk) * A + Math.sin(t * 1.9) * 0.015 * this.talk, Math.sin(t * 1.3) * 0.05 * this.talk + Math.sin(t * 3.1) * A * 0.5 * this.nod, Math.sin(t * 0.9 + 1) * 0.035 * this.talk));
      this.bones[B.head].quaternion.multiply(qa);
    }

    if (this.grip) this.grip.place(this, dt);
    if (this.hasCloth) this.cloth(dt);
    if (this.tether) this.drag(dt, clip);
    if (this.far) { this.farMesh.castShadow = this.meshes[0].castShadow; return; }
    this.faceUpdate(dt);
  }

  prancing(w) {
    const ph = this.phase * Math.PI * 2, s = Math.sin(ph), c = Math.cos(ph), f = PRANCE[(this.prance ?? this.pranceWas ?? 0) % PRANCE.length];
    if (this.prance != null) this.pranceWas = this.prance;
    const hop = Math.abs(Math.sin(ph));
    this.rp[1] += (hop - 0.5) * 0.07 * w;
    this.applyOver({ spine: [0.08 * hop, 0.18 * s, 0.08 * c], chest: [-0.06, 0.15 * s, 0.06 * c], head: [-0.15 * hop, -0.15 * s, 0.1 * c] }, w);
    const arm = k => { const [x, y, z] = f(s, c, k), g = k; return [[x * g, y, z], [g, -0.8, -0.2], [0.1 * g, 0.3 + 0.3 * s * k, 1], [-g, 0, 0], 1.2]; };
    this.reach({ L: arm(1), R: arm(-1) }, w);
  }

  applyOver(o, w) {
    for (const n in o) { const k = B[n] * 4; qa.setFromEuler(e3.set(o[n][0] * w, o[n][1] * w, o[n][2] * w, 'YZX')); qb.fromArray(this.pose, k).multiply(qa).toArray(this.pose, k); }
  }

  // A ball on a chain from one ankle: dragged along beside the foot, or left dangling when the foot is off the ground.
  drag(dt, clip) {
    const T = this.tether, ball = this.bones[B.skirtL], link = this.bones[B.skirtR], hip = this.bones[0];
    const a = this.fk(T.bone, V3a, qa); v3.fromArray(T.at).applyQuaternion(qa).add(a);
    // perched well above the ground (on top of a door, say), it hangs free
    const reachL = T.len + T.r, free = !!clip?.seat && this.root.position.y > 1, floor = free ? -9 : T.r, hang = free || v3.y > reachL + 0.12 ? 1 : 0;
    const to = V3b.set(v3.x + 0.2 * (1 - hang) + 0.04, Math.max(floor, v3.y - reachL), v3.z + 0.1 * (1 - hang) - 0.12 * (this.moveW || 0) * (this.loco ? 1 : 0));
    if (!this.ballAt || this.ballAt.distanceTo(to) > 1) this.ballAt = to.clone(); else this.ballAt.lerp(to, 1 - Math.exp(-8 * dt));
    const b = V3c.copy(this.ballAt).sub(v3); const l = b.length();
    if (l > reachL) b.multiplyScalar(reachL / l); else if (l < 0.15) b.set(0.15, -0.05, 0);
    b.add(v3); b.y = Math.max(b.y, floor); this.ballAt.copy(b);
    const inv = qb.copy(hip.quaternion).invert();
    ball.position.copy(b).sub(hip.position).applyQuaternion(inv); ball.quaternion.copy(inv);
    link.position.copy(v3).sub(hip.position).applyQuaternion(inv);
    const dir = V3d.subVectors(b, v3); dir.y += T.r; const len = Math.max(0.02, dir.length());
    link.quaternion.setFromUnitVectors(V3e.set(0, -1, 0), dir.normalize()).premultiply(inv); link.scale.set(1, len / T.len, 1);
  }

  cloth(dt) {
    // swing of each thigh in the hip frame
    const sw = b => { v3.set(0, -1, 0).applyQuaternion(this.bones[b].quaternion); return Math.atan2(-v3.z, -v3.y); };
    const l = sw(B.thighL), r = sw(B.thighR);
    const p = this.root.position;
    if (dt > 0) {
      v4.subVectors(p, this.last).divideScalar(dt); if (v4.lengthSq() > 400) v4.set(0, 0, 0);
      const c = Math.cos(this.root.rotation.y), s = Math.sin(this.root.rotation.y);
      const fz = v4.x * s + v4.z * c, fx = v4.x * c - v4.z * s;
      const tx = Math.max(-0.6, Math.min(0.6, fz * 0.09)) + Math.sin(this.time * 1.3) * 0.015, tz = Math.max(-0.4, Math.min(0.4, -fx * 0.08));
      const h = Math.min(dt, 0.05);
      this.swayV.x += ((tx - this.sway.x) * 60 - this.swayV.x * 7) * h; this.swayV.y += ((tz - this.sway.y) * 60 - this.swayV.y * 7) * h;
      this.sway.x += this.swayV.x * h; this.sway.y += this.swayV.y * h;
    }
    this.last.copy(p);
    const f = Math.min(l, r), bk = Math.max(l, r);
    this.bones[B.skirtF].rotation.set(f * 1.05 + Math.min(0, this.sway.x) * 0.5, 0, this.sway.y);
    this.bones[B.skirtB].rotation.set(Math.max(bk, (l + r) * 0.5) * 0.9 + Math.max(0, this.sway.x), 0, this.sway.y);
    this.bones[B.skirtL].rotation.set(l * 0.9 + this.sway.x * 0.5, 0, this.sway.y);
    this.bones[B.skirtR].rotation.set(r * 0.9 + this.sway.x * 0.5, 0, this.sway.y);
  }

  faceUpdate(dt) {
    const F = this.face, t = this.time, U = TUNE, M = this.mouth;
    this.talk = damp(this.talk, this.talking ? 1 : 0, 12, dt);
    // blinking: quick to close, slower to open
    this.blinkT -= dt;
    if (this.blinkT < 0 && this.blink < 0) { this.blink = 0; this.blinkT = Math.random() < 0.15 ? 0.3 : U.blinkEverySec * (0.5 + Math.random()); }
    let shut = 0;
    if (this.blink >= 0) { this.blink += dt / U.blinkSec; const u = this.blink; shut = u < 0.4 ? u / 0.4 : Math.max(0, 1 - (u - 0.4) / 0.6); if (u >= 1) this.blink = -1; }
    for (const m of FACES) F[m] = damp(F[m] || 0, (this.mood[m] || 0) * U.faceGain, U.faceBlendPerSec, dt);
    // lids rest a little lowered, and open wide in fright or surprise
    const rest = U.lidRest * Math.max(0, 1 - 2.5 * F.fear - F.brow) * (1 - 0.6 * Math.min(1, F.smile + F.sad + F.angry));
    F.blink = this.eyesShut ? 1 : rest + (1 - rest) * shut;

    let open, round, wide;
    if (this.lips) ({ open, round, wide } = this.lips);
    else { open = Math.max(0, Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3 + 1) * 0.4 + 0.25); round = Math.max(0, Math.sin(t * 4.1)); wide = Math.max(0, Math.sin(t * 3.3 + 2)); }
    const k = this.talk * this.jaw;
    M.open = damp(M.open, open * k, 40, dt); M.round = damp(M.round, round * this.talk, 25, dt); M.wide = damp(M.wide, wide * this.talk, 25, dt);
    const has = this.hasShape;
    const r = has.oo ? M.round : 0, w = has.ee ? M.wide * (1 - r) : 0;
    F.talk = Math.min(LOOK.jawMax, M.open * U.jawOpen * LOOK.jawScale * (1 - 0.55 * r) * (1 - 0.45 * w));
    F.oo = Math.min(1, r * Math.min(1, M.open * 1.6) * U.lipRound); F.ee = Math.min(1, w * Math.min(1, M.open * 1.6) * U.lipWide);

    // small shifts of the eyes, now and then a glance away while speaking
    this.glanceT -= dt;
    if (this.glanceT < 0) {
      const away = Math.random() < (this.talking ? 0.25 : 0.12), g = U.glanceRad * (away ? 3 : 1);
      this.glance[0] = (Math.random() * 2 - 1) * g; this.glance[1] = (Math.random() * 1.4 - 0.6) * g * 0.6;
      if (!away && Math.random() < 0.4) this.glance[0] = this.glance[1] = 0;
      this.glanceT = U.glanceEverySec * (0.4 + Math.random() * 1.2) * (away ? 0.6 : 1);
      if (away && this.blink < 0 && Math.random() < 0.5) this.blinkT = 0;
    }
    const lim = U.gazeMaxRad, cl = v => Math.max(-lim, Math.min(lim, v));
    this.gaze[0] = damp(this.gaze[0], cl(this.gazeTo[0] + this.glance[0]), 30, dt); this.gaze[1] = damp(this.gaze[1], cl(this.gazeTo[1] + this.glance[1]), 30, dt);
    F.lookL = this.gaze[0] / 0.3; F.lookD = Math.max(-0.5, this.gaze[1] / 0.24);

    const lift = this.stress * U.browLift * (1 - F.angry), talkK = Math.min(1, M.open);
    for (const m of this.meshes) {
      const d = m.morphTargetDictionary, I = m.morphTargetInfluences; if (!d || !I) continue;
      for (const n in d) {
        let v = F[n] || 0;
        if (n === 'brow') v = Math.min(1.1, v + lift);
        else if (n === 'smile') v *= 1 - 0.15 * talkK - 0.4 * F.oo;
        else if (n === 'sad' || n === 'angry') v *= 1 - 0.2 * talkK;
        else if (n === 'fear') v *= 1 - shut;
        if (!has.brow && n === 'fear') v += F.brow * 0.5;
        I[d[n]] = v;
      }
    }
  }
}

export async function makeActor(id) { await loadRig(); return new Actor(await loadActor(id), id); }

// Four-legged and two-legged animals, animated procedurally.
export class Animal {
  constructor(asset, id) {
    this.id = id; const d = asset.d;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.bones = d.bones.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
    this.by = {};
    d.bones.forEach((n, i) => {
      const p = d.par[i], j = d.joints[i]; this.by[n] = this.bones[i];
      if (p < 0) { this.bones[i].position.set(...j); this.body.add(this.bones[i]); }
      else { const q = d.joints[p]; this.bones[i].position.set(j[0] - q[0], j[1] - q[1], j[2] - q[2]); this.bones[p].add(this.bones[i]); }
    });
    this.hipY = d.joints[0][1];
    this.root.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(this.bones);
    for (const p of asset.parts) { const m = new THREE.SkinnedMesh(p.g, p.m); m.bind(skel, new THREE.Matrix4()); m.castShadow = actorQuality.shadows; m.receiveShadow = !!d.beast && actorQuality.shadows; m.frustumCulled = false; this.body.add(m); }
    this.quad = !!this.by['L UpperArm']; this.t = Math.random() * 9; this.phase = 0; this.speed = 0; this.graze = 0; this.w = 0;
    this.kind = d.kind || null; this.rest = d.poses?.[d.rest] || null; this.seat = this.rest ? 1 : 0; this.still = 9; this.run = 0;
    this.tail = d.bones.filter(n => n.startsWith('Tail'));
    if (this.rest) this.seatQ = this.bones.map(b => new THREE.Quaternion().setFromEuler(new THREE.Euler(...(this.rest.r[b.name] || [0, 0, 0]))));
  }
  dispose() { this.body.children.find(c => c.skeleton)?.skeleton.dispose(); }
  r(n, x, y = 0, z = 0) { const b = this.by[n]; if (b) b.rotation.set(x, y, z); }
  update(dt) {
    if (this.kind) return this.prowl(dt);
    this.t += dt; this.w = damp(this.w, this.speed > 0.05 ? 1 : 0, 8, dt);
    const stride = this.hipY * (this.speed > 3 ? 5 : 2.2);
    this.phase += dt * this.speed / stride * Math.PI * 2;
    const run = this.speed > 3, A = (run ? 0.7 : 0.4) * this.w, ph = this.phase;
    const leg = (u, l, o) => { const s = Math.sin(ph + o); this.r(u, -s * A); this.r(l, Math.max(0, Math.cos(ph + o)) * A * 1.3); };
    if (this.quad) {
      leg('L Thigh', 'L Calf', 0); leg('R Thigh', 'R Calf', run ? 0.6 : Math.PI);
      leg('L UpperArm', 'L Forearm', run ? 2.6 : Math.PI); leg('R UpperArm', 'R Forearm', run ? 3.2 : 0);
      this.body.position.y = Math.abs(Math.sin(ph)) * (run ? 0.12 : 0.015) * this.w * this.hipY * 1.5;
      this.body.rotation.x = run ? Math.sin(ph) * 0.12 * this.w : 0;
    } else {
      leg('L Thigh', 'L Calf', 0); leg('R Thigh', 'R Calf', Math.PI);
      this.body.rotation.z = Math.sin(ph) * 0.08 * this.w;
    }
    const g = this.graze, look = Math.sin(this.t * 0.7) * 0.3 * (1 - this.w);
    this.r('Neck', g * 0.7 + Math.sin(ph * 2) * 0.05 * this.w, look * 0.5);
    this.r('Neck1', g * 0.4, look * 0.5);
    this.r('Head', g * 0.3 + Math.sin(this.t * 3) * 0.04 * g, look * 0.4);
  }
  // Dogs and cats: a walk that breaks into a gallop, a wagging tail, and for some a seat when left standing.
  prowl(dt) {
    this.t += dt; const t = this.t, cat = this.kind === 'kitten', moving = this.speed > 0.05;
    this.still = moving ? 0 : this.still + dt;
    this.w = damp(this.w, moving ? 1 : 0, 8, dt); this.run = damp(this.run, this.speed > this.hipY * 8 ? 1 : 0, 6, dt);
    if (this.rest) this.seat = damp(this.seat, this.still > 1.2 ? 1 : 0, moving ? 9 : 4, dt);
    const w = this.w, g = this.run, H = this.hipY;
    this.phase = (this.phase + dt * this.speed / (H * (2.6 + 3.4 * g))) % 1;
    const A = (0.36 + 0.4 * g) * w, duty = 0.62 - 0.24 * g;
    // each foot pushes back along the ground, then lifts and swings through
    const leg = (s, fore, walk, gallop) => {
      const u = (this.phase + walk + (gallop - walk) * g) % 1, sw = u < duty ? 0 : (u - duty) / (1 - duty);
      const a = u < duty ? -1 + 2 * u / duty : Math.cos(sw * Math.PI), lift = Math.sin(sw * Math.PI) * w * (1 + 0.5 * g);
      if (fore) { this.r(s + ' UpperArm', a * A - lift * 0.25); this.r(s + ' Forearm', lift * 0.55); this.r(s + ' Hand', lift * 0.9); }
      else { this.r(s + ' Thigh', a * A - lift * 0.3); this.r(s + ' Calf', lift * 0.6); this.r(s + ' Foot', -lift * 0.5); }
    };
    leg('L', 0, 0, 0); leg('L', 1, 0.25, 0.5); leg('R', 0, 0.5, 0.1); leg('R', 1, 0.75, 0.6);
    const ph = this.phase * Math.PI * 2, breath = Math.sin(t * (cat ? 2.4 : 5)) * 0.012;
    this.body.position.set(0, (Math.cos(ph * 2) * 0.02 * (1 - g) + Math.sin(ph) * 0.1 * g) * w * H, 0);
    this.body.rotation.set(Math.cos(ph) * 0.1 * g * w, 0, Math.sin(ph) * 0.025 * w * (1 - g));
    this.r('Spine1', Math.sin(ph) * 0.08 * g * w + breath); this.r('Spine2', Math.sin(ph) * 0.08 * g * w - breath);
    const look = (Math.sin(t * 0.7) * 0.6 + Math.sin(t * 0.31 + 1) * 0.4) * 0.45 * (1 - w), nod = Math.sin(ph * 2) * 0.04 * w + g * 0.25 * w + this.graze * 0.6;
    const tilt = cat ? Math.sin(t * 0.43) * 0.12 * (1 - w) : 0;
    this.r('Neck', nod, look * 0.4); this.r('Neck1', 0, look * 0.4); this.r('Head', -nod * 0.6 + Math.sin(t * 0.9) * 0.04, look * 0.5, tilt);
    const flick = Math.max(0, Math.sin(t * 1.3) * Math.sin(t * 7.1) - 0.6) * 0.8;
    this.r('EarL', -g * 0.4 * w, 0, flick); this.r('EarR', -g * 0.4 * w, 0, -flick * 0.3);
    const wag = cat ? 0.12 : 0.35 * (1 - g * 0.7), beat = cat ? 1.8 : 11;
    this.tail.forEach((n, i) => this.r(n, cat ? -0.05 * g * w : 0.1 * g * w, Math.sin(t * beat - i * 0.7) * wag * (cat ? 0.5 + i * 0.3 : 1 - i * 0.15), 0));
    if (this.rest && this.seat > 0.002) {
      const k = this.seat * this.seat * (3 - 2 * this.seat);
      this.bones.forEach((b, i) => {
        const n = b.name, live = n === 'Head' || n === 'Neck1' || n.startsWith('Ear') || n === 'Tail4' || n === 'Tail3' || n === 'Spine1';
        if (live) { qa.copy(this.seatQ[i]).multiply(b.quaternion); b.quaternion.slerp(qa, k); } else b.quaternion.slerp(this.seatQ[i], k);
      });
      const o = this.rest.off; this.body.position.x += o[0] * k; this.body.position.y += o[1] * k; this.body.position.z += o[2] * k;
    }
  }
}
export async function makeAnimal(id) { return new Animal(await loadActor(id), id); }
