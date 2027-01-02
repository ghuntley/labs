// Image-based light from photographed high dynamic range probes (Poly Haven, CC0).
import * as THREE from './three.js';
import { tex } from './assets.js';

export const OUTDOOR = { day: 'day', front: 'day', dawn: 'low', dusk: 'low', haze: 'haze', storm: 'haze', stormlite: 'haze', night: 'night', earth: 'earth', cold: 'cold' };
export const INDOOR = ['warm', 'office', 'cool', 'red', 'lab', 'ship', 'studio'];
const ready = {};

export async function loadProbes(names) {
  await Promise.all(names.filter((n) => !ready[n]).map(async (n) => {
    const t = await tex(`e/${n}.webp`, { srgb: false });
    t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 1;
    ready[n] = t;
  }));
}
export const probe = (n) => ready[n] || null;

// Colour above, shared scale below (see tests/the-martian/art/hdri.py). u = 0.5 looks along the probe's sun.
export const PROBE_GLSL = /* glsl */`
vec3 probeAt(sampler2D t, vec3 d, float turn){
  float u = fract((turn - atan(d.x, d.z)) / 6.2831853 + 0.5);
  float v = clamp(asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5, 0.004, 0.996);
  vec3 c = textureLod(t, vec2(u, 0.5 + v * 0.5), 0.0).rgb; float s = textureLod(t, vec2(u, v * 0.5), 0.0).r;
  return pow(c, vec3(2.2)) * s * s * 32.0;
}`;

let dome = null;
// A dome showing one probe, for capture into an environment map.
export function probeDome(name, { tint = [1, 1, 1], gain = 1, sat = 1, turn = 0 } = {}) {
  if (!dome) {
    dome = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { tP: { value: null }, uTint: { value: new THREE.Color() }, uK: { value: new THREE.Vector4() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${PROBE_GLSL} uniform sampler2D tP; uniform vec3 uTint; uniform vec4 uK; varying vec3 vD;
        void main(){ vec3 d = normalize(vD); vec3 c = probeAt(tP, d, uK.z); float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, uK.y) * uTint * uK.x;
          gl_FragColor = vec4(min(c, vec3(24.0)), 1.0); }`,
    }));
    dome.frustumCulled = false; dome.renderOrder = -10;
  }
  const U = dome.material.uniforms;
  U.tP.value = probe(name); U.uTint.value.setRGB(...tint); U.uK.value.set(gain, sat, turn, 0);
  return dome;
}
