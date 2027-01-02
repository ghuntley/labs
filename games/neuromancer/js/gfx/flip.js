// Flipbooks of smoke and fire baked by tests/neuromancer/art/fx.py, and the GLSL that reads them.
import * as THREE from './three.js';
import { loadTex } from './assets.js';

const blank = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
export const FLIP = { tSmoke: { value: blank(0, 128, 128) }, tSmoke2: { value: blank(128, 128, 128) }, tFire: { value: blank(0, 0, 0) }, ready: null };

export function loadFlip(max = 1024) {
  return FLIP.ready ||= Promise.all([['tSmoke', 'smoke'], ['tSmoke2', 'smoke2'], ['tFire', 'fire']].map(([k, f]) =>
    loadTex(`fx/${f}.webp`, { srgb: false, max }).then(t => { FLIP[k].value = t; }))).catch(e => { FLIP.ready = null; console.warn(e); });
}

// uv runs 0..1 with y up; f is the frame, 0..64.
export const FLIP_GLSL = `
uniform sampler2D tSmoke, tSmoke2, tFire;
vec2 flipUv(vec2 uv, float f){ f = mod(floor(f), 64.0); vec2 c = vec2(mod(f, 8.0), floor(f/8.0)); return (c+vec2(clamp(uv.x,0.02,0.98), 1.0-clamp(uv.y,0.02,0.98)))/8.0; }
// Density and the light a puff catches from direction L (in the puff's own frame: x right, y up, z toward the eye).
vec2 smokeAt(vec2 uv, float f, vec3 L){
  f = clamp(f, 0.0, 62.99); float k = fract(f); vec2 a = flipUv(uv, f), b = flipUv(uv, f+1.0);
  vec3 A = mix(texture2D(tSmoke,a).rgb, texture2D(tSmoke,b).rgb, k), B = mix(texture2D(tSmoke2,a).rgb, texture2D(tSmoke2,b).rgb, k);
  vec3 w = L*L;
  float l = w.x*(L.x>0.0?A.g:B.r) + w.y*(L.y>0.0?A.b:B.g) + w.z*(L.z>0.0?B.b:(1.0-A.r)*0.9);
  return vec2(A.r, l);
}
vec3 fireAt(vec2 uv, float f){ float k = fract(f); return mix(texture2D(tFire, flipUv(uv,f)).rgb, texture2D(tFire, flipUv(uv,f+1.0)).rgb, k); }
// Colour of a flame by its heat.
vec3 heat(float h){ h = clamp(h,0.0,1.0); return vec3(1.0, 0.12+0.75*h*h, 0.02+0.5*h*h*h*h)*(h*h*1.6+h*0.25); }
`;
