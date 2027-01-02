// Hero models sculpted and baked ahead of time (tests/project-hail-mary/art/sculpt):
// each set shares one atlas of colour, normal, roughness, occlusion, metalness and a free mask.
import * as THREE from 'three';
import { pack, tex, cached } from './assets.js';
import { patch, pars } from './atmos.js';

const SETS = {};
export const heroSet = name => SETS[name];

export const loadHero = name => cached('hero:' + name, async () => {
  const f = `hero/${name}`, o = { flip: false, repeat: false };
  const [pk, a, n, m] = await Promise.all([pack(f + '.bin'), tex(f + '_a.webp', o), tex(f + '_n.webp', { ...o, srgb: false }), tex(f + '_m.webp', { ...o, srgb: false })]);
  const parts = {};
  for (const k in pk.parts) {
    const e = pk.parts[k], P = pk.v[k + '.p'], pos = new Float32Array(P.length);
    for (let i = 0; i < P.length; i++) pos[i] = P[i] / 32767 * e.e + e.c[i % 3];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(pk.v[k + '.n'], 3, true));
    g.setAttribute('tangent', new THREE.BufferAttribute(pk.v[k + '.t'], 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(pk.v[k + '.uv'], 2, true));
    g.setIndex(new THREE.BufferAttribute(pk.v[k + '.i'], 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    parts[k] = { ...e, geo: g };
  }
  return (SETS[name] = { name, parts, a, n, m });
});

/**
 * Material for a hero set. o: { key, uniforms, pars, vert, vpars, color, rough, normal, emit, light, rim, sss, tint }
 * In the snippets `hm` is (occlusion, metalness, mask) and `hn` is (normal xy, roughness).
 */
export function heroMat(set, o = {}) {
  const mat = new THREE.MeshStandardMaterial({ map: set.a, normalMap: set.n, color: o.tint ?? 0xffffff, roughness: 1, metalness: 1, side: o.side ?? THREE.FrontSide });
  const U = { tHM: { value: set.m }, uRimK: { value: o.rim ?? 0.35 }, ...(o.uniforms || {}) };
  patch(mat, 'hero' + (o.key || ''), sh => {
    Object.assign(sh.uniforms, U);
    if (o.vert) sh.vertexShader = (o.vpars || '') + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vert);
    pars(sh, 'uniform sampler2D tHM; uniform float uRimK;\n' + (o.pars || ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 hm = texture2D(tHM, vMapUv).rgb, hn = texture2D(normalMap, vMapUv).rgb;
${o.color || ''}
diffuseColor.rgb *= mix(0.6, 1.0, hm.r);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = hn.b; ${o.rough || ''} roughnessFactor = clamp(roughnessFactor, 0.05, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = hm.g; ${o.metal || ''}`)
      .replace('#include <normal_fragment_maps>', `{ vec3 mapN = vec3(hn.xy * 2.0 - 1.0, 0.0); mapN.xy *= normalScale; mapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.05));
normal = normalize(tbn * mapN); gOcc = hm.r; gRim = uRimK; ${o.normal || ''} }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emit || ''}`)
      .replace('#include <opaque_fragment>', `${o.light || ''}\n#include <opaque_fragment>`);
  }, { rim: true, sss: !!o.sss });
  mat.userData.U = U;
  return mat;
}

/** One part as a plain mesh. */
export function heroMesh(set, part, mat, shadow = true) {
  const m = new THREE.Mesh(set.parts[part].geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m;
}

const rigs = new Map();
/**
 * Several rigid parts drawn as one skinned mesh. list: [[part, Object3D], ...]; each part follows its object.
 * The returned mesh must be added beside those objects.
 */
export function heroRig(set, list, mat, shadow = true) {
  const key = set.name + ':' + list.map(l => l[0] + (l[2] || '')).join();
  let g = rigs.get(key);
  if (!g) {
    let nv = 0, ni = 0; for (const [p] of list) { const s = set.parts[p].geo; nv += s.attributes.position.count; ni += s.index.count; }
    const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), tan = new Int8Array(nv * 4), uv = new Uint16Array(nv * 2), bi = new Uint8Array(nv * 4), bw = new Uint8Array(nv * 4), idx = new (nv > 65535 ? Uint32Array : Uint16Array)(ni), tag = new Uint8Array(nv);
    let v = 0, i = 0;
    list.forEach(([p, , tg], b) => {
      const s = set.parts[p].geo, A = s.attributes, c = A.position.count;
      pos.set(A.position.array, v * 3); nrm.set(A.normal.array, v * 3); tan.set(A.tangent.array, v * 4); uv.set(A.uv.array, v * 2);
      for (let j = 0; j < c; j++) { bi[(v + j) * 4] = b; bw[(v + j) * 4] = 255; tag[v + j] = tg ? 255 : 0; }
      for (let j = 0; j < s.index.count; j++) idx[i + j] = s.index.array[j] + v;
      v += c; i += s.index.count;
    });
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3, true)); g.setAttribute('tangent', new THREE.BufferAttribute(tan, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(bi, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(bw, 4, true));
    g.setAttribute('aTag', new THREE.BufferAttribute(tag, 1, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); rigs.set(key, g);
  }
  const m = new THREE.SkinnedMesh(g, mat); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true;
  m.bind(new THREE.Skeleton(list.map(l => l[1]), list.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  return m;
}
