// Baked character models: loading, assembly of gear variants and the shared skin/metal shader.
import * as THREE from './three.js';
import { atmos, FINITE_GLSL } from './atmos.js';
import { decodeMesh } from './mesh.js';
// Filled in by props.js with the shared lighting; on its own a model still renders.
export const extra = { u: {}, glsl: () => 'vec3 rimLight(vec3 n, vec3 v, vec3 a, float k) { return vec3(0.0); }', key: () => '', brdf: '', pars: 'vec3 gScatter = vec3(0.0); float gThrough = 0.0;', lit: false };

const base = new URL('../assets/', import.meta.url);
const REV = '5f3d6269'; // set by tests/dungeon-crawler-carl/stamp.mjs
export const assetUrl = name => new URL(`${name}?v=${REV}`, base).href;
export const shared = {
  uRim: { value: new THREE.Color(0.5, 0.6, 0.8) },
  uRimDir: { value: new THREE.Vector3(0, 0.5, -1).normalize() },
  uTime: { value: 0 },
  uKey: { value: new THREE.Color(0.3, 0.3, 0.3) },
};

export async function fetchBin(name) {
  const res = await fetch(assetUrl(name));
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
    new THREE.TextureLoader().load(assetUrl(name), t => {
      t.flipY = false;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      t.needsUpdate = true;
      resolve(t);
    }, undefined, () => reject(new Error(`${name} failed to load`)));
  });
}

/** Raw RGBA bytes of an image, untouched by colour management. */
export async function loadPixels(name) {
  const t = await loadTex(name), im = t.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  return { w: im.width, h: im.height, data: g.getImageData(0, 0, im.width, im.height).data };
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

// How far light travels inside each body: [scatter where the skin mask is silent, how much shines through].
const FLESH = { slime: [1, 0.9], sticker: [0.9, 0.6], grub: [1, 0.6], pupa: [0.9, 0.6], tentacle: [0.8, 0.4], krakaren: [0.6, 0.3], horror: [0.6, 0.3], fairy: [0.5, 0.6], vespa: [0.3, 0.5],
  donut: [0.6, 0.35], bopca: [0.6, 0.2], zev: [0.8, 0.35], odette: [0.4, 0.15], elemental: [0, 0], roach: [0, 0.05] };

// Opposing normals or tangents on one triangle can interpolate to nothing.
const FRAME = `vec3 safeN(vec3 v, vec3 alt){ float l = dot(v, v); return l > 1e-8 ? v * inversesqrt(l) : alt; }`;
const NORMALS = `vec3 normal = safeN(vNormal, normalize(vViewPosition));
vec3 tan0 = safeN(vTangent, safeN(cross(normal, vec3(0.3, 0.9, 0.1)), vec3(1.0, 0.0, 0.0)));
mat3 tbn = mat3(tan0, safeN(vBitangent, cross(normal, tan0)), normal);
vec3 nonPerturbedNormal = normal;`;

/** Per-instance material. All instances share one program. */
export function skinMaterial(model, o = {}) {
  const human = !!model.head.human;
  const mat = new THREE.MeshStandardMaterial({ map: model.map, normalMap: model.normalMap, roughnessMap: model.orm, roughness: 1, metalness: 1, side: human ? THREE.DoubleSide : THREE.FrontSide });
  const u = mat.userData.u = {
    uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) },
    uTint2: { value: new THREE.Color(...(o.tint2 || [1, 1, 1])) },
    uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
    uGlow: { value: new THREE.Vector4(1, 1, 1, o.glow ?? 3) },
    uFade: { value: 0 },
    uAura: { value: new THREE.Vector4(0, 0, 0, 0) },
    uAll: { value: new THREE.Color(...(o.all || [1, 1, 1])) },
    uSwap: { value: o.swap ? 1 : 0 },
    uFlesh: { value: new THREE.Vector2(...(FLESH[model.name] || [human ? 0 : 0.25, human ? 0.12 : 0.15])) },
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, shared, atmos, extra.u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMask; varying float vMask; varying vec3 vObj; varying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = aMask; vObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vMask; varying vec3 vObj;
#define SCATTER
${extra.pars}
uniform vec3 uTint, uTint2, uAll, uKey; uniform vec4 uFlash, uGlow, uAura; uniform float uFade, uTime, uSwap; uniform vec2 uFlesh;
float gSkin; vec4 gN; varying vec3 vW;
${FRAME}
${FINITE_GLSL}`)
      .replace('#include <normal_fragment_begin>', human ? NORMALS.replace('vec3 normal = safeN(vNormal, normalize(vViewPosition));', 'vec3 normal = safeN(vNormal, normalize(vViewPosition)) * (gl_FrontFacing ? 1.0 : -1.0);') : NORMALS)
      .replace('#include <normal_fragment_maps>', human ? 'vec2 nxy = gN.xy * 2.0 - 1.0; normal = safeN(tbn * vec3(nxy, sqrt(max(0.05, 1.0 - dot(nxy, nxy)))), nonPerturbedNormal);' : 'normal = safeN(tbn * (texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0), nonPerturbedNormal);')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, diffuseColor.rgb * 0.3);')
      .replace('#include <lights_physical_pars_fragment>', (extra.brdf || '#include <lights_physical_pars_fragment>') + '\n' + extra.glsl())
      .replace('#include <map_fragment>', `#include <map_fragment>
if (uFade > 0.0) {
  float dz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (dz < uFade) discard;
}
${human ? 'gN = texture2D(normalMap, vNormalMapUv); if (gN.b < 0.4) discard;' : ''}
gSkin = saturate(vMask);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.grb, uSwap);
diffuseColor.rgb *= mix(vec3(1.0), uTint, gSkin) * mix(vec3(1.0), uTint2, saturate(-vMask)) * uAll;`)
      .replace('#include <roughnessmap_fragment>', `vec4 orm = texture2D(roughnessMap, vRoughnessMapUv);
float roughnessFactor = clamp(orm.g, 0.12, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = saturate((orm.b - 0.52) * 2.1);
float gEmit = saturate((0.47 - orm.b) * 2.15);
{
  float fl = max(gSkin, uFlesh.x) * (1.0 - metalnessFactor);
  // blood reddens what passes through skin; stranger bodies tint it with their own colour
  vec3 own = diffuseColor.rgb / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.02);
  gScatter = fl * ${human ? 'vec3(1.0, 0.42, 0.22)' : 'mix(vec3(1.0, 0.42, 0.22), own, 0.6)'}; gThrough = uFlesh.y;
}`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = diffuseColor.rgb * gEmit * uGlow.rgb * uGlow.a;`)
      .replace('#include <aomap_fragment>', `
float ao = orm.r;
reflectedLight.indirectDiffuse *= ao;
reflectedLight.directDiffuse *= mix(1.0, ao, 0.45);
reflectedLight.directSpecular *= mix(1.0, ao, 0.6);
reflectedLight.indirectSpecular *= computeSpecularOcclusion(max(saturate(dot(geometryNormal, geometryViewDir)), 0.01), ao, material.roughness);
{
  float fr = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectDiffuse += rimLight(geometryNormal, geometryViewDir, diffuseColor.rgb, 1.0) * ao;
  reflectedLight.indirectDiffuse += rimLight(nonPerturbedNormal, geometryViewDir, diffuseColor.rgb, 0.5) * gScatter * ao; // light bleeding round the edge
  // a soft key from over the viewer's shoulder keeps fighters readable in dark halls
  reflectedLight.indirectDiffuse += uKey * material.diffuseColor * ao * saturate(dot(geometryNormal, normalize(vec3(-0.5, 0.6, 0.65))) * 0.7 + 0.3);
  reflectedLight.directDiffuse += uFlash.rgb * uFlash.a * (0.25 + fr * 1.5);
  reflectedLight.directDiffuse += uAura.rgb * uAura.a * (fr * fr * 1.6);
  ${extra.lit ? 'practical(vW, ao);' : ''}
}`);
  };
  mat.customProgramCacheKey = () => (human ? 'dcc-human' : 'dcc-skin') + extra.key();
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
