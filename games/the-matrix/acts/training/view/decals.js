// Decals placed in the Blender builds (tests/the-matrix/training/dress.py). Each atlas has a colour
// map with coverage in alpha and a second map holding normal x, y and roughness.
import * as THREE from '../../../vendor/three.module.min.js';
import { extend } from './pbr.js';

export const decalFiles = atlas => [`assets/training/decal_${atlas}.webp`, `assets/training/decal_${atlas}_n.webp`];

export async function decalMat(S, atlas) {
  const [c, n] = decalFiles(atlas), A = S.V.assets;
  const [map, nrm] = await Promise.all([A.texture(c, { srgb: true, flipY: false }), A.texture(n, { flipY: false })]);
  const m = new THREE.MeshStandardMaterial({ name: 'decal_' + atlas, map, normalMap: nrm, roughnessMap: nrm, roughness: 1, metalness: 0,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, forceSinglePass: true });
  m.userData.atmosphere = false; m.userData.finish = false;
  return extend(m, { key: 'decal',
    surf: 'roughnessFactor=texture2D(roughnessMap,vRoughnessMapUv).b; if(diffuseColor.a<.01) discard;',
    normal: '{ vec2 dn=texture2D(normalMap,vNormalMapUv).xy*2.-1.; normal=normalize(tbn*vec3(dn,sqrt(max(1.-dot(dn,dn),.05)))); }' });
}
