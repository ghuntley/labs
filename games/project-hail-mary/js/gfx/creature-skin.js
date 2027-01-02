// The sculpted Eridian: one skinned mesh per creature, with stone, cloth and glowing radiator slits.
import * as THREE from 'three';
import { loadHero, heroSet, heroRig, heroMat, heroMesh } from './hero.js';

const off = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nohero');
export const loadCreature = (party) => off ? Promise.resolve() : Promise.all([loadHero('rocky'), party ? loadHero('party') : null]).catch(e => console.warn(e));
export const finery = () => heroSet('party');
/** The jewelled outfit, drawn over the same bones. */
export const fineryRig = (list, shadow) => heroRig(finery(), list, heroMat(finery(), { key: 'finery', rim: 0.5, sss: true,
  color: 'float gem = step(0.7, hm.b);',
  normal: 'gSSS = mix(vec3(0.2), vec3(0.5), gem); gThin = 0.3 + gem * 0.5;',
  emit: 'totalEmissiveRadiance += diffuseColor.rgb * gem * 0.12;' }), shadow);
export const creature = () => heroSet('rocky');

/** o: { soot, scar, cloth, stone, glow } */
export function creatureMat(o = {}) {
  const U = { uGlow: { value: 0.5 }, uGlowC: { value: new THREE.Color(o.glow || '#ff8a3a') }, uCloth: { value: new THREE.Color(o.cloth ?? 0xffffff) }, uStone: { value: new THREE.Color(o.stone ?? 0xffffff) }, uWear: { value: new THREE.Vector3(o.soot || 0, o.scar || 0, o.gloves || 0) } };
  return heroMat(creature(), {
    key: 'erid', uniforms: U, rim: o.rim ?? 0.4, sss: true,
    vpars: 'varying vec3 vRest; varying float vTag; attribute float aTag;', vert: 'vRest = position; vTag = aTag;',
    pars: `uniform float uGlow; uniform vec3 uGlowC, uCloth, uStone; uniform vec3 uWear; varying vec3 vRest; varying float vTag;
float eN(vec3 p){ return sin(p.x * 23.0 + sin(p.y * 17.0) * 2.0) * sin(p.y * 29.0 + sin(p.z * 19.0) * 2.0) * sin(p.z * 31.0 + p.x * 11.0); }`,
    color: `float cloth = smoothstep(0.15, 0.25, hm.b) * (1.0 - step(0.42, hm.b)), hot = saturate((hm.b - 0.5) * 2.0);
diffuseColor.rgb *= mix(uStone, uCloth, cloth);
float nz = eN(vRest) + (hn.b - 0.7) * 2.0;
// soot from the fire, heaviest in the hollows
float soot = uWear.x * saturate(0.55 + nz * 0.8 + (1.0 - hm.r) * 0.8);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.016, 0.015), soot * 0.85);
// pale healed patches
float scar = uWear.y * (1.0 - cloth) * smoothstep(0.25, 0.45, nz + (1.0 - hm.r) * 0.4);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.15) * (0.6 + hn.b * 0.6), scar * 0.8);
float glove = uWear.z * vTag; // coarse gloves for a celebration
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.22, 0.13) * (0.8 + 0.2 * sin(vRest.x * 900.0) * sin(vRest.y * 900.0)), glove); cloth = max(cloth, glove);`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.95, max(max(soot, scar), glove));',
    metal: 'metalnessFactor *= 1.0 - max(max(soot, scar), glove);',
    normal: 'gSSS = mix(vec3(0.12, 0.07, 0.04), vec3(0.2), cloth); gThin = cloth * 0.3;',
    emit: 'totalEmissiveRadiance += uGlowC * hot * uGlow * (1.0 - uWear.x * 0.5);',
    light: `{ float sh = 1.0 - saturate(dot(normal, normalize(vViewPosition))); outgoingLight += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * sh * sh * sh * 0.5 * cloth; }`,
  });
}

export const creatureRig = (list, mat, shadow) => heroRig(creature(), list, mat, shadow);

/** A single forearm and hand, for the first glimpse through the wall. */
export function creatureClaw() {
  const set = creature(), mat = creatureMat(), g = new THREE.Group(), hd = new THREE.Group();
  g.add(heroMesh(set, 'lower', mat), hd); hd.position.y = 0.42; hd.add(heroMesh(set, 'hand', mat));
  for (let f = 0; f < 3; f++) {
    const p = new THREE.Group(), j = new THREE.Group(), t = new THREE.Group(); p.rotation.y = f * Math.PI * 2 / 3;
    j.position.set(0, 0.058, 0.026); j.rotation.x = 0.9; t.position.y = 0.052; t.rotation.x = -0.5;
    j.add(heroMesh(set, 'finger', mat), t); t.add(heroMesh(set, f ? 'tip' : 'tip2', mat)); p.add(j); hd.add(p);
  }
  return g;
}
