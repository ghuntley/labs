// High dynamic range environment maps. Photographic skies and interiors from Poly Haven, the
// NASA star map, and panoramas path traced inside each room. See tests/rendezvous-with-rama/art/hdri.py.
import * as THREE from './three.js';
import { pixels } from './assets.js';

const STOPS = 12, GAIN = 16;
const LUT = Float32Array.from({ length: 256 }, (_, i) => (2 ** (i / 255 * STOPS) - 1) / GAIN);
export const decodeHDR = v => LUT[v];

export const HDRI = {};
const pending = {};
const SHARED = ['day', 'dusk', 'cloud', 'moonlab', 'hangar', 'space'];

export function loadHDRI(name) {
  return pending[name] ||= pixels(`hdri_${name}.webp`).then(({ d, w, h }) => {
    const out = new Uint16Array(w * h * 4), half = Uint16Array.from(LUT, v => THREE.DataUtils.toHalfFloat(v)), one = THREE.DataUtils.toHalfFloat(1);
    for (let i = 0; i < w * h; i++) { out[i * 4] = half[d[i * 4]]; out[i * 4 + 1] = half[d[i * 4 + 1]]; out[i * 4 + 2] = half[d[i * 4 + 2]]; out[i * 4 + 3] = one; }
    const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = t.magFilter = THREE.LinearFilter;
    t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true;
    return (HDRI[name] = t);
  }).catch(e => { delete pending[name]; throw e; });
}
export const loadHDRIs = () => Promise.all(SHARED.map(loadHDRI));

// Rotation about +y that brings the brightest part of a sky map (stored at u = .5) round to `dir`.
export const turnTo = dir => Math.atan2(dir.z, dir.x);

// Mixes an HDRI into one face of the environment probe. uH: gain, turn, share of the HDRI, share of ground below.
export const PROBE_F = `
uniform sampler2D tF, tH; uniform mat4 uInv; uniform vec4 uH; uniform vec3 uHTint; uniform vec3 uHGround;
varying vec2 vUv;
void main(){
  vec3 c = min(safe3(texture2D(tF, vUv).rgb), 60.);
  if (uH.x > 0.){
    vec4 w = uInv * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(w.xyz / w.w);
    float a = atan(d.z, d.x) - uH.y;
    vec2 uv = vec2(fract(a / 6.2831853 + .5), .5 - asin(clamp(d.y, -1., 1.)) / 3.14159265);
    vec3 h = textureLod(tH, uv, 0.).rgb * uH.x * uHTint;
    h = mix(h, uHGround, smoothstep(0., -.25, d.y) * uH.w);
    c = mix(c, h, uH.z);
  }
  gl_FragColor = vec4(c, 1.);
}`;
