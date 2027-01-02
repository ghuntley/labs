// Finishes shared by the interiors: cloth that glows against a window, painted joinery, brass and gilt.
import * as THREE from '../../gfx/three.js';
import { tex } from '../../gfx/assets.js';
import { U, patch, plain, settings } from '../../gfx/materials.js';

const base = { vertexColors: true };
const maps = n => Promise.all([tex(`tex/${n}.webp`), settings.detail ? tex(`tex/${n}_n.webp`, { srgb: false }) : null]);
// How strongly cloth is lit from behind in this room.
export const CLOTH = { uBack: { value: 1 } };

export const surfaces = {
  async rooms_cloth() {
    const [map, nrm] = await maps('linen');
    const o = { ...base, map, normalMap: nrm, roughness: 0.95, side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.6, 0.6) };
    const m = settings.detail ? new THREE.MeshPhysicalMaterial({ ...o, sheen: 0.3, sheenRoughness: 0.7, sheenColor: new THREE.Color(0.2, 0.2, 0.2) }) : new THREE.MeshStandardMaterial(o);
    return patch(m, 'rooms_cloth', {
      uniforms: { uPane: U.uPane, ...CLOTH }, fhead: 'uniform vec3 uPane; uniform float uBack;',
      map: '{ vec3 t = texture2D(map, vMapUv).rgb; diffuseColor.rgb *= .45 + dot(t, vec3(.333)) * .8; }',
      vbegin: 'transformed.x += sin(uTime*.7 + position.y*1.3 + position.x*2.) * .004;',
      pre: 'gSSS = vec3(.15);',
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uPane * uBack * (.03 + .07*vAO*vAO);',
    });
  },
  async rooms_paint() { return plain('rooms_paint', { rough: 0.38, wear: 0.25, edge: 0.35, imp: 0.6, worn: [0.45, 0.36, 0.28] }); },
  async rooms_gilt() { return plain('rooms_gilt', { rough: 0.3, metal: 1, wear: 0.15, edge: 0.5, imp: 0.6, worn: [1, 0.85, 0.55] }); },
  async rooms_brass() { return plain('rooms_brass', { rough: 0.32, metal: 1, wear: 0.35, edge: 0.6, imp: 0.8, worn: [0.9, 0.75, 0.5] }); },
};
