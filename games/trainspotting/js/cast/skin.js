// How characters look: their meshes, skin, hair and cloth shading, loading and lighter copies.
import * as THREE from '../gfx/three.js';
import { pack, hold, letGo, tex, once, using, draws, depsOf, forget, cached } from '../gfx/assets.js';
import { fabric, matQuality, TIERS } from '../gfx/materials.js';
import { figLight, lightFigure } from '../gfx/figlight.js';
import { fileFor } from './roster.js';
import { merge } from './lod.js';
import { mouthParts, mouthLight, showTeeth } from './mouth.js';
import { expand, reduce, CHANNELS } from './channels.js';
import { Shape } from './look/shape.js';
import { loadHead, dropHead, Visage } from './look/head.js';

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

// taa: frames are accumulated over time, so dithered coverage resolves smoothly (G.uFrame counts them).
export const actorQuality = { simple: false, morphs: true, shadows: true, taa: false };
// mouthLight: how much light finds its way inside a mouth. Crowds, per material tier (min, low, medium, high).
const LOOK = { mouthLight: 0.8, crowdDetail: true, crowdFull: [0, 6, 10, 16], crowdNearM: [0, 3.5, 5, 7], crowdFarM: [0, 14, 20, 30], crowdBuildMs: 2 };
export const actorLight = figLight;

// Skin scatters red light past the terminator; cloth takes a soft sheen and a fine weave; eyes stay wet.
const SKIN_DIRECT = `
float gSkin = 0.0; float gSheen = 0.0; float gHair = 0.0; float gLock = 0.0; float gMouth = 0.0;
void RE_Direct_S(const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial material, inout ReflectedLight out_){
  RE_Direct_Physical(l, P, N, V, CN, material, out_);
  float nl = dot(N, l.direction);
  if (gSkin > 0.0) {
    vec3 w = vec3(0.55, 0.24, 0.14) * gSkin;
    vec3 sc = max((vec3(nl) + w) / ((1.0 + w) * (1.0 + w)), 0.0) - max(nl, 0.0);
    out_.directDiffuse += l.color * max(sc, 0.0) * material.diffuseContribution * RECIPROCAL_PI * 1.3;
    float back = pow(saturate(dot(V, -normalize(l.direction + N * 0.5))), 6.0);
    out_.directDiffuse += l.color * back * gSkin * vec3(0.5, 0.12, 0.06) * material.diffuseContribution * RECIPROCAL_PI;
  }
  if (gSheen > 0.0) { float f = pow(1.0 - saturate(dot(N, V)), 4.0);
    out_.directDiffuse += l.color * f * gSheen * saturate(nl * 0.5 + 0.5) * (material.diffuseContribution * 1.5 + 0.03) * RECIPROCAL_PI; }
  if (gMouth > 0.0) out_.directDiffuse += l.color * max(saturate(nl * 0.4 + 0.6) - max(nl, 0.0), 0.0) * material.diffuseContribution * RECIPROCAL_PI * gMouth;
  if (gLock > 0.0) out_.directDiffuse += l.color * max(saturate((nl + 0.4) / 1.4) - max(nl, 0.0), 0.0) * material.diffuseContribution * RECIPROCAL_PI * 0.7 * gLock;
  if (gHair > 0.0) { // a broad band of sheen across the strands
    vec3 T = normalize(cross(N, cross(vec3(0.0, 1.0, 0.0), N)) + N * 0.15); vec3 H = normalize(l.direction + V); float th = dot(T, H);
    out_.directSpecular += l.color * pow(sqrt(max(0.0, 1.0 - th * th)), 60.0) * 0.02 * gHair * saturate(nl + 0.3) * (material.diffuseContribution * 3.0 + 0.3); }
}
#undef RE_Direct
#define RE_Direct RE_Direct_S
`;

function skinShader(m, kind, o = {}) {
  const mapped = !!m.normalMap, cloth = kind === 'cloth', hair = kind === 'hair', kit = kind === 'kit', rich = matQuality.level >= 2, far = !!o.far;
  m.onBeforeCompile = s => {
    lightFigure(s, o.hollow ? `if (vHol > 0.0) { // inside the mouth: shaded once, and never quite black: a share of the light on the face finds its way in
          float inK = vHol * ${LOOK.mouthLight.toFixed(2)};
          reflectedLight.directDiffuse *= inK; reflectedLight.directSpecular *= inK; reflectedLight.indirectSpecular *= inK * 0.5;
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * inK * 1.3 + diffuseColor.rgb * vec3(0.05, 0.04, 0.04) * vHol; }` : '');
    Object.assign(s.uniforms, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float skin; attribute float hollow;
      varying float vSkin; varying float vLow; varying float vHol;`)
      .replace('#include <common>', far ? '#include <common>\nattribute float slot; varying float vSlot;' : '#include <common>')
      .replace('#include <project_vertex>', `#include <project_vertex>${far ? ' vSlot = slot;' : ''}
      vSkin = ${o.skin ? 'skin' : '0.0'}; vHol = ${o.hollow ? 'hollow' : '0.0'}; vLow = ${o.fur ? 'position.y * 4.0 + 0.3' : 'position.y'};`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      ${far ? 'uniform sampler2D tHead, tHair; varying float vSlot;' : ''}
      uniform sampler2D tWeave, tH;
      varying float vSkin; varying float vLow; varying float vHol;`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${SKIN_DIRECT}`)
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
          ${hair ? 'material.specularColor *= 0.5; material.specularF90 = 0.4;' : o.locks ? 'material.specularColor *= 1.0 - 0.5 * lockK; material.specularF90 *= 1.0 - 0.6 * lockK;' : ''}
          material.specularColorBlended = material.specularColor; }`)
      .replace('#include <lights_fragment_begin>', `figAO = aAO * mix(0.6, 1.0, smoothstep(0.0, 0.7, vLow)); ${o.hollow ? 'if (vHol > 0.0) figRim = 0.0;' : ''}
        #include <lights_fragment_begin>`);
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
      once(k).then(a => { a.gone = true; if (a.far) { a.far.g.dispose(); a.far.m.dispose(); } if (a.look) dropHead(a.look, a.parts); for (const p of a.parts) { if (a.look && (p.own || p.kind === 'head')) continue; p.g.dispose(); if (p.kind !== 'cloth' && p.kind !== 'kit') { letGo(p.m.map); letGo(p.m.normalMap); } p.m.dispose(); } }).catch(() => {});
      forget(k);
    }
  }
  return gone;
}

export function loadActor(id) {
  used.set(id, ++tick);
  return using(`a:${id}:${matQuality.level}:${actorQuality.morphs}:${actorQuality.msaa}:${actorQuality.taa}`, async () => {
    const d = await pack(`cast/${fileFor(id)}.bin`), need = [];
    const head = d.face ? loadHead(d.face, d, actorQuality) : null; head?.catch(() => {});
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
    if (head) { const h = await head; parts.push(...h.parts); need.push(...h.look.maps); return draws({ d, parts, look: h.look }, ...need); }
    return draws({ d, parts }, ...need);
  });
}

// The lighter, single-mesh copy of a character, made the first time it is wanted. Work stops at `until`
// (a time on performance.now) and carries on at the next call; until then the answer is undefined.
export function farOf(asset, until = Infinity) {
  if (asset.far !== undefined) return asset.far;
  if (asset.d.tether) return (asset.far = null);
  const job = asset.farJob ||= merge(THREE, asset.look ? [...asset.parts.filter(p => !p.own && p.kind !== 'head'), ...asset.look.far] : asset.parts);
  let r; do r = job.next(); while (!r.done && performance.now() < until);
  if (!r.done) return undefined;
  const L = r.value; asset.farJob = null;
  if (!L) return (asset.far = null);
  const m = new THREE.MeshStandardMaterial({ map: L.maps[0], vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  skinShader(m, 'body', { skin: true, far: true, uniforms: { tHead: { value: L.maps[1] }, tHair: { value: L.maps[2] || L.maps[1] } } });
  m.userData.maps = L.maps;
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
  let close = 0;
  for (const a of crowd) if (a.visage && !a.far && a.visage.detail(a.farAt, close)) close++;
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

// Dresses a skeleton in the meshes of an asset.
export function dress(f, asset) {
  const skel = new THREE.Skeleton(f.bones);
  f.meshes = asset.parts.map(p => {
    const m = new THREE.SkinnedMesh(p.g, p.m); m.bind(skel, new THREE.Matrix4());
    m.castShadow = actorQuality.shadows && p.kind !== 'hair'; m.receiveShadow = actorQuality.shadows;
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.8);
    if (p.names.length) m.morphTargetDictionary = Object.fromEntries(p.names.map((n, i) => [n, i]));
    m.userData.kind = p.kind; f.body.add(m); return m;
  });
  f.hasShape = Object.fromEntries(asset.parts.flatMap(p => p.names).map(n => [n, true]));
  f.hasCloth = asset.parts.some(p => p.kind === 'cloth'); f.tether = asset.d.tether || null;
  f.wet = f.sweat = f.dirt = 0;
  if (asset.look?.make) {
    f.visage = new Visage(f, asset.look, asset.parts.map((p, i) => [p, f.meshes[i]]).filter(([p]) => p.own));
    if (asset.look.live) Object.assign(f.hasShape, asset.look.H.has);
  }
  f.shape = new Shape(f);
}

// Shows a face. W holds weights by the names in channels.js (or by the older mixed names); f.gaze holds where the eyes look.
export function showFace(f, W) {
  if (f.visage) f.visage.face(W);
  let S = W;
  if (f.visage) S = f.hasShape.jawOpen ? reduce(W, f.mapped ||= {}) : W;
  else if (f.hasShape.jawOpen) { if (W.jawOpen === undefined && W.eyeBlinkL === undefined) { S = f.mapped ||= {}; for (const n of CHANNELS) S[n] = 0; expand(W, S); } }
  else {
    if (W.jawOpen !== undefined || W.eyeBlinkL !== undefined) S = reduce(W, f.mapped ||= {});
    S.lookL = f.gaze[0] / 0.3; S.lookD = Math.max(-0.5, f.gaze[1] / 0.24);
  }
  for (const m of f.meshes) {
    const d = m.morphTargetDictionary, I = m.morphTargetInfluences; if (!d || !I) continue;
    for (const n in d) I[d[n]] = S[n] || 0;
  }
}

export function setFar(f, on) {
  if (on && !f.farMesh) {
    const L = farOf(f.asset); if (!L) return;
    const m = f.farMesh = new THREE.SkinnedMesh(L.g, L.m); m.bind(f.meshes[0].skeleton, new THREE.Matrix4());
    m.receiveShadow = actorQuality.shadows; m.boundingSphere = f.meshes[0].boundingSphere; f.body.add(m);
  }
  f.far = on; if (f.farMesh) { f.farMesh.visible = on; f.farMesh.castShadow = f.meshes[0].castShadow; }
  for (const m of f.meshes) m.visible = !on;
  f.visage?.sync();
}

// Called once per frame after the body is posed and the face weighed, for anything the look of a character drives itself:
// hair and cloth that swing, corrective shapes, extra bones of its own.
export function afterPose(f, dt) { f.visage?.update(dt); }
export function undress(f) { f.visage?.dispose(); f.meshes[0]?.skeleton.dispose(); }

// The light mesh that masses of background people are drawn from (gfx/throng.js).
// Returns { g, maps: [body, head, hair] } or null. `g` is in the bind pose with position, normal, uv, color (float),
// skin (0..1), slot (0 body, 1 head, 2 hair, 3 plain colour), skinIndex and skinWeight over the shared skeleton.
export function crowdMesh(asset) {
  const L = farOf(asset); if (!L) return null;
  const u = L.m.userData; return { g: L.g, maps: u.maps };
}
