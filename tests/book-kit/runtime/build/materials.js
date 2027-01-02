// Backend-neutral material parameters for props.
import * as THREE from '../three.js';

export const TEX = ['map', 'normalMap', 'ormMap', 'emissiveMap'];
export const FAMILIES = new Set(['prop', 'standard', 'glass', 'emissive', 'unlit', 'foliage', 'cloth']);

export function color(c, d = [1, 1, 1]) {
  if (c == null) c = d;
  if (c.isColor) return c.clone();
  if (Array.isArray(c) || ArrayBuffer.isView(c)) return new THREE.Color().setRGB(c[0], c[1], c[2]);
  return new THREE.Color(c);
}

// Turns stored params into fields every MeshStandardMaterial-like class understands.
export const gainOf = p => ((p.kind === 'unlit' || p.kind === 'backdrop') ? p.viewGain ?? p.gain ?? 1 : p.gain ?? 1);

export function standardParams(p, q, hasTangents) {
  const kind = p.kind || 'opaque', lvl = q?.level ?? 3;
  const o = { color: color(p.color), roughness: p.roughness ?? 0.7, metalness: p.metalness ?? 0 };
  if (p.map) o.map = p.map;
  if (p.normalMap && lvl > 0) {
    o.normalMap = p.normalMap;
    const k = p.normalScale ?? 1;
    // glTF UVs run down the image; derivative tangents need green flipped.
    o.normalScale = new THREE.Vector2(k, hasTangents ? k : -k);
  }
  if (p.ormMap) {
    o.roughnessMap = o.metalnessMap = p.ormMap;
    if (lvl > 0) { o.aoMap = p.ormMap; o.aoMapIntensity = p.bake ? (p.bake.ao ?? 0.5) : (p.ao ?? 1); }
    o.roughness = p.roughness ?? 1; o.metalness = p.metalness ?? 1;
  }
  if (p.emissive || p.emissiveMap) {
    o.emissive = color(p.emissive); o.emissiveIntensity = (p.emissiveIntensity ?? 1) * (p.gain ?? 1);
    if (p.emissiveMap) o.emissiveMap = p.emissiveMap;
  }
  if (p.alphaTest) o.alphaTest = p.alphaTest;
  if (p.doubleSide || kind === 'cutout' || kind === 'foliage') o.side = THREE.DoubleSide;
  if (p.vertexColors) o.vertexColors = true;
  if (kind === 'cutout' || kind === 'foliage') o.alphaTest = p.alphaTest ?? 0.5;
  if (kind === 'emissive') { o.emissive = color(p.emissive ?? p.color); o.emissiveIntensity = (p.emissiveIntensity ?? 3) * (p.gain ?? 1); o.color = new THREE.Color(0, 0, 0); if (p.map) { o.emissiveMap = p.map; delete o.map; } }
  if (kind === 'decal') Object.assign(o, { transparent: true, opacity: p.opacity ?? 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  else if (kind === 'glass') Object.assign(o, { transparent: true, opacity: p.opacity ?? 0.18, depthWrite: false, roughness: p.roughness ?? 0.05, metalness: 0 });
  else if (p.opacity != null && p.opacity < 1) Object.assign(o, { transparent: true, opacity: p.opacity });
  if (p.tint) o.color.multiply(color(p.tint));
  return o;
}

export function describe(m, p) {
  const avg = p.avg || (Array.isArray(p.color) ? p.color : [0.5, 0.5, 0.5]);
  m.userData.avg = avg;
  if (p.emissive && p.emit !== false) { const c = color(p.emissive).multiplyScalar(p.emissiveIntensity ?? 1); m.userData.emit = [c.r, c.g, c.b]; }
  m.userData.prop = { kind: p.kind || 'opaque', flame: !!p.flame };
  m.name = p.name || 'prop';
  return m;
}

// Used when no backend file applies (gpu before its own family exists, or tests).
export function plainMaterial(p, engine) {
  const kind = p.kind || 'opaque';
  const o = standardParams(p, engine.q, p.tangents);
  let m;
  if (kind === 'unlit' || kind === 'backdrop' || kind === 'additive') {
    const c = color(p.emissive ?? p.color).multiplyScalar((p.emissiveIntensity ?? 1) * gainOf(p));
    m = engine.material('unlit', { color: [c.r, c.g, c.b], map: p.map || null });
    if (kind === 'additive') Object.assign(m, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    if (m.isMeshStandardMaterial || m.isMeshStandardNodeMaterial) { m.emissive = c; m.emissiveMap = p.map || null; m.map = null; m.color.setRGB(0, 0, 0); }
  } else {
    m = engine.material('standard', { ...o, color: [o.color.r, o.color.g, o.color.b], emissive: o.emissive && [o.emissive.r, o.emissive.g, o.emissive.b], bake: p.bake, cutaway: p.cutaway ?? true });
    for (const k of ['roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (o[k] && k in m && !m[k]) m[k] = o[k];
    if (o.emissive && m.emissive) { m.emissive.copy(o.emissive); m.emissiveIntensity = o.emissiveIntensity; }
    for (const k of ['alphaTest', 'side', 'transparent', 'opacity', 'depthWrite', 'vertexColors']) if (o[k] !== undefined) m[k] = o[k];
  }
  m.userData.kit ||= { set(n, v) { if (n === 'tint') m.color.copy(color(v)); else if (n in m) m[n] = v; }, get: n => m[n], setLight() {}, setBake() {} };
  return describe(m, p);
}
