// Builds materials from the descriptions in set and model packs. See tests/blindsight/CONTRACT.md, "Materials".
import * as THREE from '../three.js';
import { tex, release } from '../assets.js';
import { material as legacy, patch, U, settings, wantsShape, hasRelief } from '../materials.js';
import { shape } from '../kit.js';
import { hub, reg } from './hub.js';

const col = c => (c === undefined ? new THREE.Color(1, 1, 1) : Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c));
const cache = new Map(), used = new Map();

// A copy of a material that keeps its shader patches.
export function clone(m) {
  const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = { ...m.userData };
  return c;
}

export const isLegacy = d => typeof d === 'string' || (d.surface && !d.family);

// Resolves a description. `scope` collects texture names so a set can free them.
export function resolve(d, scope) {
  if (typeof d === 'string') d = { surface: d };
  const key = JSON.stringify(d) + hub.level + (scope ? '@' : '');
  if (scope) { scope.add(key); }
  if (!cache.has(key)) cache.set(key, make(d, key).catch(e => { cache.delete(key); throw e; }));
  return cache.get(key);
}
const refs = new Map();
export function hold(scope) { for (const key of scope) refs.set(key, (refs.get(key) || 0) + 1); }
export function free(scope) {
  for (const key of scope) {
    const n = (refs.get(key) || 1) - 1; if (n > 0) { refs.set(key, n); continue; } refs.delete(key);
    const t = used.get(key); if (!t) continue; cache.get(key)?.then(m => m.dispose(), () => {}); cache.delete(key); used.delete(key);
    const live = new Set([...used.values()].flat()); for (const f of t) if (!live.has(f)) release(f);
  }
}

async function make(d, key) {
  if (d.family && reg.materials[d.family]) return reg.materials[d.family](d, { hub, resolve, clone });
  if (isLegacy(d)) return legacy(d.surface);
  const files = []; used.set(key, files);
  const max = Math.min(d.max || 4096, hub.budget.tex), rep = d.repeat !== false;
  const T = (f, srgb = true) => { if (!f) return null; files.push(f); return tex(f, { srgb, repeat: rep, max }); };
  const kind = d.kind || 'opaque', lit = hub.level > 0;
  const [map, nrm, orm, em] = await Promise.all([T(d.map), lit || d.keepNormal ? T(d.normalMap, false) : null, lit ? T(d.ormMap, false) : null, T(d.emissiveMap)]);
  let m;
  if (kind === 'unlit' || kind === 'emissive' || kind === 'backdrop') {
    m = new THREE.MeshBasicMaterial({ map: em || map, color: col(d.emissive ?? d.color).multiplyScalar(d.emissiveIntensity ?? 1), vertexColors: !!d.vertexColors });
    if (d.glow !== false && kind === 'emissive') {
      m.onBeforeCompile = sh => { sh.uniforms.uGlow = U.uGlow; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <opaque_fragment>', 'outgoingLight *= uGlow;\n#include <opaque_fragment>'); };
      m.customProgramCacheKey = () => 'bsemit';
    }
  } else {
    const P = d.physical && hub.level >= 2 ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
    m = new P({ color: col(d.color), map, normalMap: nrm, roughness: d.roughness ?? (orm ? 1 : 0.6), metalness: d.metalness ?? (orm ? 1 : 0), vertexColors: !!d.vertexColors });
    if (P === THREE.MeshPhysicalMaterial) for (const [k, v] of Object.entries(d.physical)) { if (m[k]?.isColor) m[k].copy(col(v)); else m[k] = v; }
    if (nrm) m.normalScale.setScalar(d.normalScale ?? 1);
    if (orm) { m.aoMap = m.roughnessMap = m.metalnessMap = orm; m.aoMapIntensity = d.ao ?? 1; }
    if (em || d.emissive) { m.emissive.copy(col(d.emissive)); m.emissiveMap = em; m.emissiveIntensity = d.emissiveIntensity ?? 1; }
    if (d.envMapIntensity !== undefined) m.envMapIntensity = d.envMapIntensity;
    if (kind === 'glass') Object.assign(m, { transparent: true, opacity: d.opacity ?? 0.2, depthWrite: false, roughness: d.roughness ?? 0.05 });
    if (kind === 'decal') Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (kind === 'cutout' || kind === 'foliage') m.alphaTest = d.alphaTest ?? 0.5;
    if (settings.lit && kind !== 'glass') {
      const s = d.scatter, mask = !!d.mask;
      patch(m, `bs${mask ? 'm' : ''}${s ? 's' : ''}${orm ? 'o' : ''}${kind === 'foliage' ? 'f' : ''}`, {
        alpha: true, rim: d.rim ?? false, scatter: !!s,
        uniforms: s ? { uBsSc: { value: new THREE.Vector4(...(s.color || [1, 1, 1]), s.wrap ?? 0.4) }, uBsTh: { value: s.through ?? 0 } } : {},
        vhead: mask ? '\nattribute vec4 mask; varying vec4 vMask;' : '', vbegin: mask ? 'vMask = mask;' : '',
        fhead: (mask ? 'varying vec4 vMask;\n' : '') + (s ? 'uniform vec4 uBsSc; uniform float uBsTh;\n' : ''),
        color: mask ? 'diffuseColor.rgb *= mix(vec3(1.), vec3(.7,.66,.62), vMask.g*.6);' : '',
        roughAll: 'float roughnessFactor = roughness;\n#ifdef USE_ROUGHNESSMAP\nroughnessFactor *= texture2D(roughnessMap, vRoughnessMapUv).g;\n#endif',
        normal: kind === 'foliage' ? 'normal = normalize(vNormal);' : '#include <normal_fragment_maps>',
        pre: s ? 'gScatter = uBsSc.rgb; gWrap = uBsSc.a; gThrough = uBsTh; gScatterN = normal;' : '',
        light: '#include <aomap_fragment>\n' + (mask ? 'reflectedLight.indirectDiffuse *= vMask.a; reflectedLight.indirectSpecular *= vMask.a;' : ''),
      });
    }
  }
  if (d.opacity !== undefined && kind !== 'glass') { m.transparent = true; m.opacity = d.opacity; }
  if (d.doubleSide || kind === 'foliage') m.side = THREE.DoubleSide;
  if (d.additive) Object.assign(m, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  m.userData.desc = d; m.userData.kind = kind;
  return m;
}

// Prepares geometry for a legacy surface: float attributes, vertex colour and the measured shape its shader reads.
export function prepare(geo, d) {
  if (!isLegacy(d)) return geo;
  const name = typeof d === 'string' ? d : d.surface, n = geo.attributes.position.count;
  for (const k of ['position', 'normal', 'uv', 'color']) {
    const a = geo.attributes[k];
    if (!a) { geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * { uv: 2, color: 4 }[k] || 0).fill(k === 'color' ? 1 : 0), k === 'uv' ? 2 : 4)); continue; }
    if (a.array instanceof Float32Array && (k !== 'color' || a.itemSize === 4)) continue;
    const w = k === 'color' ? 4 : a.itemSize, o = new Float32Array(n * w).fill(1);
    for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) o[i * w + c] = a.getComponent(i, c);
    geo.setAttribute(k, new THREE.BufferAttribute(o, w));
  }
  const mask = geo.attributes.mask;
  if (mask) { const c = geo.attributes.color.array; for (let i = 0; i < n; i++) c[i * 4 + 3] = mask.getW(i); geo.deleteAttribute('mask'); }
  if (d.tint) { const t = col(d.tint), c = geo.attributes.color.array; for (let i = 0; i < n; i++) { c[i * 4] *= t.r; c[i * 4 + 1] *= t.g; c[i * 4 + 2] *= t.b; } }
  if (wantsShape(name) && (hasRelief(name) || settings.tier >= 2)) shape(geo, { lite: !hasRelief(name), eps: 1e-3, clip: false, limit: d.limit });
  return geo;
}
