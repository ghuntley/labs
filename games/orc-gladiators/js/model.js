// Baked character models: loading, assembly of gear variants and the shared skin/metal shader.
import * as THREE from 'three';
import { atmos, FINITE_GLSL } from './atmos.js';
import { decodeMesh } from './mesh.js';

const base = new URL('../assets/', import.meta.url);
export const shared = {
  uRim: { value: new THREE.Color(0.5, 0.6, 0.8) },
  uRimDir: { value: new THREE.Vector3(0, 0.5, -1).normalize() },
  uTime: { value: 0 },
  uKey: { value: new THREE.Color(0.3, 0.3, 0.3) },
};

export async function fetchBin(name) {
  const res = await fetch(new URL(name, base));
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  let buf = await res.arrayBuffer();
  const head = new Uint8Array(buf, 0, 2);
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    buf = await new Response(stream).arrayBuffer();
  }
  return buf;
}

export function loadTex(name, srgb = false, repeat = false) {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(new URL(name, base).href, t => {
      t.flipY = false;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      t.needsUpdate = true;
      resolve(t);
    }, undefined, () => reject(new Error(`${name} failed to load`)));
  });
}

export function parseModel(buf) {
  const m = decodeMesh(buf), head = m.head;
  const attrs = {
    position: new THREE.BufferAttribute(m.pos, 3),
    normal: new THREE.BufferAttribute(m.nrm, 3),
    tangent: new THREE.BufferAttribute(m.tan, 4),
    uv: new THREE.BufferAttribute(m.uv, 2),
    aMask: new THREE.BufferAttribute(m.mask, 1),
  };
  if (m.skin) {
    attrs.skinIndex = new THREE.BufferAttribute(m.skin.si, 4);
    attrs.skinWeight = new THREE.BufferAttribute(m.skin.sw, 4, true);
  }
  const parts = Object.fromEntries(head.parts.map(p => [p.name, p]));
  return { head, attrs, index: m.index, parts, cache: new Map() };
}

export async function loadModel(name) {
  const [buf, a, n, m] = await Promise.all([fetchBin(`${name}.bin`), loadTex(`${name}_a.webp`, true), loadTex(`${name}_n.webp`), loadTex(`${name}_m.webp`)]);
  const model = parseModel(buf);
  Object.assign(model, { name, map: a, normalMap: n, orm: m });
  return model;
}

/** One geometry holding the named parts, so a dressed character is a single draw. */
export function geometry(model, names) {
  const key = names ? names.join(',') : '*';
  let g = model.cache.get(key);
  if (g) return g;
  g = new THREE.BufferGeometry();
  for (const k in model.attrs) g.setAttribute(k, model.attrs[k]);
  let idx = model.index;
  if (names) {
    const list = names.map(n => model.parts[n]).filter(Boolean);
    idx = new model.index.constructor(list.reduce((s, p) => s + p.ni, 0));
    let o = 0;
    for (const p of list) { idx.set(model.index.subarray(p.i0, p.i0 + p.ni), o); o += p.ni; }
  }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 4);
  model.cache.set(key, g);
  return g;
}

const LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  `reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  if (gSkin > 0.01) {
    float nl = dot(geometryNormal, directLight.direction);
    float wrap = saturate((nl + 0.45) / 1.45);
    vec3 sss = max(vec3(wrap * wrap) - dotNL, 0.0) * vec3(1.0, 0.42, 0.22);
    reflectedLight.directDiffuse += sss * directLight.color * material.diffuseColor * 0.55 * gSkin;
  }`);

// Opposing normals or tangents on one triangle can interpolate to nothing.
const FRAME = `vec3 safeN(vec3 v, vec3 alt){ float l = dot(v, v); return l > 1e-8 ? v * inversesqrt(l) : alt; }`;
const NORMALS = `vec3 normal = safeN(vNormal, normalize(vViewPosition));
vec3 tan0 = safeN(vTangent, safeN(cross(normal, vec3(0.3, 0.9, 0.1)), vec3(1.0, 0.0, 0.0)));
mat3 tbn = mat3(tan0, safeN(vBitangent, cross(normal, tan0)), normal);
vec3 nonPerturbedNormal = normal;`;

/** Per-instance material. All instances share one program. */
export function skinMaterial(model, o = {}) {
  const mat = new THREE.MeshStandardMaterial({ map: model.map, normalMap: model.normalMap, roughnessMap: model.orm, roughness: 1, metalness: 1 });
  const u = mat.userData.u = {
    uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) },
    uTint2: { value: new THREE.Color(...(o.tint2 || [1, 1, 1])) },
    uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
    uGlow: { value: new THREE.Vector4(1, 1, 1, o.glow ?? 3) },
    uFade: { value: 0 },
    uAura: { value: new THREE.Vector4(0, 0, 0, 0) },
    uAll: { value: new THREE.Color(...(o.all || [1, 1, 1])) },
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, shared, atmos);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMask; varying float vMask; varying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; vObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vMask; varying vec3 vObj;
uniform vec3 uTint, uTint2, uRim, uRimDir, uAll, uKey; uniform vec4 uFlash, uGlow, uAura; uniform float uFade, uTime;
float gSkin;
${FRAME}
${FINITE_GLSL}`)
      .replace('#include <normal_fragment_begin>', NORMALS)
      .replace('#include <normal_fragment_maps>', 'normal = safeN(tbn * (texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0), nonPerturbedNormal);')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, diffuseColor.rgb * 0.3);')
      .replace('#include <lights_physical_pars_fragment>', LIGHT)
      .replace('#include <map_fragment>', `#include <map_fragment>
if (uFade > 0.0) {
  float dz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (dz < uFade) discard;
}
gSkin = saturate(vMask);
diffuseColor.rgb *= mix(vec3(1.0), uTint, gSkin) * mix(vec3(1.0), uTint2, saturate(-vMask)) * uAll;`)
      .replace('#include <roughnessmap_fragment>', `vec4 orm = texture2D(roughnessMap, vRoughnessMapUv);
float roughnessFactor = clamp(orm.g, 0.12, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = saturate((orm.b - 0.52) * 2.1);
float gEmit = saturate((0.47 - orm.b) * 2.15);`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = diffuseColor.rgb * gEmit * uGlow.rgb * uGlow.a;`)
      .replace('#include <aomap_fragment>', `
float ao = orm.r;
reflectedLight.indirectDiffuse *= ao;
reflectedLight.directDiffuse *= mix(1.0, ao, 0.45);
reflectedLight.directSpecular *= mix(1.0, ao, 0.6);
reflectedLight.indirectSpecular *= computeSpecularOcclusion(max(saturate(dot(geometryNormal, geometryViewDir)), 0.01), ao, material.roughness);
{
  float fr = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
  vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
  float side = saturate(dot(wn, uRimDir) * 0.6 + 0.5);
  reflectedLight.indirectDiffuse += uRim * (fr * fr * fr) * side * ao * (0.35 + diffuseColor.rgb * 1.5);
  // a soft key from over the viewer's shoulder keeps fighters readable against the sand
  reflectedLight.indirectDiffuse += uKey * material.diffuseColor * ao * saturate(dot(geometryNormal, normalize(vec3(-0.5, 0.6, 0.65))) * 0.7 + 0.3);
  reflectedLight.directDiffuse += uFlash.rgb * uFlash.a * (0.25 + fr * 1.5);
  reflectedLight.directDiffuse += uAura.rgb * uAura.a * (fr * fr * 1.6);
}`);
  };
  mat.customProgramCacheKey = () => 'orc-skin';
  return mat;
}

/** A posable instance. Bones rest with identity rotation, so local offsets equal model offsets. */
export class Rig {
  constructor(model, names, opts) {
    this.model = model;
    this.mat = skinMaterial(model, opts);
    this.mesh = new THREE.SkinnedMesh(geometry(model, names), this.mat);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    const h = Math.max(1.5, model.head.hi[1], model.head.hi[2]);
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h * 0.5, 0), h * 1.3);
    this.root = new THREE.Group();
    this.root.add(this.mesh);
    this.bones = []; this.b = {}; this.rest = {};
    for (const [name, parent, x, y, z] of model.head.bones) {
      const bone = new THREE.Bone(); bone.name = name;
      const p = parent >= 0 ? model.head.bones[parent] : [0, 0, 0, 0, 0];
      bone.position.set(x - p[2], y - p[3], z - p[4]);
      (parent >= 0 ? this.bones[parent] : this.mesh).add(bone);
      this.bones.push(bone); this.b[name] = bone;
      this.rest[name] = new THREE.Vector3(x, y, z);
      bone.userData.rest = bone.position.clone();
    }
    this.mesh.updateMatrixWorld(true);
    this.skel = new THREE.Skeleton(this.bones);
    this.mesh.bind(this.skel, new THREE.Matrix4());
  }
  dress(names) { this.mesh.geometry = geometry(this.model, names); }
  dispose() { this.mat.dispose(); this.skel.dispose(); this.root.removeFromParent(); }
}

/** A rigid prop from an unskinned pack. */
export function propGeometry(model, name) {
  const key = 'prop:' + name;
  let g = model.cache.get(key);
  if (g) return g;
  const p = model.parts[name], src = model.index.subarray(p.i0, p.i0 + p.ni);
  let lo = Infinity, hi = 0;
  for (const i of src) { if (i < lo) lo = i; if (i > hi) hi = i; }
  g = new THREE.BufferGeometry();
  for (const k in model.attrs) {
    const a = model.attrs[k];
    g.setAttribute(k, new THREE.BufferAttribute(a.array.slice(lo * a.itemSize, (hi + 1) * a.itemSize), a.itemSize, a.normalized));
  }
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(src, i => i - lo), 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  model.cache.set(key, g);
  return g;
}

const _m4 = new THREE.Matrix4();
/** Attach a rigid prop to a rig's hand. */
export function hold(rig, arms, name, side = 'R', o = {}) {
  const mesh = new THREE.Mesh(propGeometry(arms, name), o.mat || (rig.propMat ||= skinMaterial(arms, { glow: 1.6, ...o })));
  mesh.castShadow = true; mesh.receiveShadow = false;
  const g = rig.model.head.grip[side];
  _m4.set(g[0], g[3], g[6], 0, g[1], g[4], g[7], 0, g[2], g[5], g[8], 0, 0, 0, 0, 1);
  mesh.quaternion.setFromRotationMatrix(_m4);
  if (o.scale) mesh.scale.setScalar(o.scale);
  mesh.userData.base = mesh.quaternion.clone();
  mesh.userData.meta = arms.parts[name];
  rig.b['grip' + side].add(mesh);
  return mesh;
}
