// Lighting and atmosphere shared by every material in a scene.
import * as THREE from './three.js';
import { COMMON, BRDF } from './glsl.js';
import { W } from '../world.js';

const U = v => ({ value: v });
export const E = {
  uTime: U(0),
  uToRama: U(new THREE.Matrix4()),   // scene -> Rama frame
  uInRama: U(0),
  uHaze: U(new THREE.Vector4(0.5, 0.6, 0.7, 0.00004)), // rgb, density at the floor
  uHazeP: U(new THREE.Vector4(2500, 1, 0, 0)),         // scale height, max, uniform extra density, glow
  uSunDir: U(new THREE.Vector3(0, 1, 0)),              // scene space, toward the key light
  uSunCol: U(new THREE.Vector3(1, 1, 1)),
  uDay: U(1),                                          // strength of the six suns
  uDayCol: U(new THREE.Vector3(1, 0.97, 0.92)),
  uBeads: U(new THREE.Vector4(0, 0, 0, 0)),            // x: bead mode, y: phase, z: how much of each valley is still dark at dawn
  uFlare: U(new THREE.Vector4(0, 0, 0, 0)),            // Rama-space point light, w intensity
  uFlareCol: U(new THREE.Vector3(1, 0.85, 0.7)),
  uSpot: U(new THREE.Vector4(0, 0, 0, 0)),             // searchlight target (Rama), w intensity
  uSpotP: U(new THREE.Vector4(0, 0, 200, 120)),        // origin xyz, radius
  uNearSpot: U(1),                                     // share of the searchlight on near surfaces
  uPool: U(new THREE.Vector4(0, 0, 0, 0)),             // pool of the hub searchlight in scene space, w radius
  uFlashL: U(new THREE.Vector4(0, 0, 44000, 0)),       // lightning light
  uAmb: U(new THREE.Vector3(0, 0, 0)),
  tNoise: U(null), tGrime: U(null), tCloud: U(null), tWear: U(null),
  uKey: U(new THREE.Vector3()),                        // irradiance / PI of the key light
  uBounce: U(new THREE.Vector4(0, 0, 0, 0)),           // light thrown back up off the ground, w: height it fades over
  uBounceY: U(0),                                      // height of that ground
  uRim: U(new THREE.Vector4(0, 0, 0, 0)),              // rim light colour, w: tightness
  uRimDir: U(new THREE.Vector3(0, 0.5, -1)),           // view space, toward the rim light
  uFog: U(new THREE.Vector4(0, 0, 0, 0)),              // near depth fog: rgb, density
  uFogP: U(new THREE.Vector4(0, 10, 0, 0.5)),          // start, height falloff, ground height, forward scattering
  uPom: U(new THREE.Vector2(32, 1)),                   // most steps through relief, and whether it casts shadows
  uDust: U(new THREE.Vector4(0.3, 0.28, 0.25, 0)),     // colour of settled dust, w: amount
};

const f = v => v.toFixed(1);
export const RAMA = /* glsl */`
#define RR ${f(W.R)}
#define VA ${W.valleyA.toFixed(5)}
#define VN vec2(${f(W.valleyN[0])}, ${f(W.valleyN[1])})
#define VS vec2(${f(W.valleyS[0])}, ${f(W.valleyS[1])})
#define SEA vec2(${f(W.sea0)}, ${f(W.sea1)})
uniform float uTime, uInRama, uDay, uNearSpot;
uniform mat4 uToRama;
uniform vec4 uHaze, uHazeP, uBeads, uFlare, uSpot, uSpotP, uFlashL;
uniform vec3 uSunDir, uSunCol, uDayCol, uFlareCol, uAmb;
uniform sampler2D tNoise, tGrime, tCloud;

float angOf(vec2 p){ return atan(p.x, -p.y); }
vec2 dirOf(float a){ return vec2(sin(a), -cos(a)); }

// Emission along a valley at depth z (0..1+).
float valleyGlow(float z){
  if (uBeads.z > 0.){ vec2 R = z < SEA.x ? VN : VS; float k = abs((z - R.x) / (R.y - R.x) - .5) * 2.; return smoothstep(1. - uBeads.z + .05, 1. - uBeads.z - .1, k * .9); }
  if (uBeads.x < .001) return 1.;
  float d = z < SEA.x ? (SEA.x - z) : (z - SEA.y);
  float ph = fract(d / 2600. + uTime * .9);
  float b = exp(-sq((ph - .5) * 7.)) * 3. + .04;
  return mix(1., b, uBeads.x);
}

// Irradiance from the six linear suns at point p with normal n (Rama frame).
vec3 sunsLight(vec3 p, vec3 n){
  if (uDay <= 0.001) return vec3(0.);
  float acc = 0.;
  for (int i = 0; i < 3; i++){
    float a = VA + float(i) * 2.0943951;
    for (int k = 0; k < 2; k++){
      vec2 R = k == 0 ? VN : VS; float rad = k == 0 ? RR : ${f(W.southR)};
      vec2 s = dirOf(a) * rad;
      float zc = clamp(p.z, R.x, R.y); float zm = (R.x + R.y) * .5;
      vec3 L = vec3(s, mix(zc, zm, .3)) - p; float d = length(L); L /= d;
      // each sun throws a fan across the axis; the ground beside it stays in shade
      float emit = smoothstep(.25, .95, dot(normalize(vec3(-s, 0.)), -L));
      float out_ = max(max(R.x - p.z, p.z - R.y), 0.);
      float fall = 1. / (1. + out_ * out_ / 3e7);
      acc += max(dot(n, L), 0.) * emit * fall * valleyGlow(zc) * (i == 1 ? 1.25 : .8);
    }
  }
  return uDayCol * acc * uDay * .75;
}
vec3 localLightsK(vec3 p, vec3 n, float spotK){
  vec3 c = vec3(0.);
  if (uFlare.w > 0.){ vec3 L = uFlare.xyz - p; float d = length(L); L /= d;
    c += uFlareCol * uFlare.w * (.15 + .85 * max(dot(n, L), 0.)) / (1. + d * d / 4e7); }
  if (uSpot.w * spotK > 0.){
    vec3 ax = normalize(uSpot.xyz - uSpotP.xyz); vec3 v = p - uSpotP.xyz; float t = dot(v, ax);
    float r = length(v - ax * t); float R = uSpotP.w * max(t, 1.) / length(uSpot.xyz - uSpotP.xyz);
    c += vec3(1., .96, .9) * uSpot.w * spotK * smoothstep(R, R * .55, r) * step(0., t) * (.25 + .75 * max(dot(n, -ax), 0.));
  }
  if (uFlashL.w > 0.){ vec3 L = uFlashL.xyz - p; float d = length(L);
    c += vec3(.6, .7, 1.) * uFlashL.w * (.3 + .7 * max(dot(n, L / d), 0.)) * .6 / (1. + d * d / 8e7); }
  return c;
}
vec3 localLights(vec3 p, vec3 n){ return localLightsK(p, n, 1.); }
// Optical depth of the haze between two Rama-space points. Density falls with height above the floor.
float hazeDepth(vec3 a, vec3 b){
  float d = length(b - a); float H = max(uHazeP.x, 1.); float s = 0.;
  for (int i = 0; i < 4; i++){ vec3 p = mix(a, b, (float(i) + .5) / 4.); s += exp(-max(RR - length(p.xy), 0.) / H); }
  return d * (uHaze.w * s * .25 + uHazeP.z);
}
vec3 hazeCol(vec3 a, vec3 b){
  vec3 c = uHaze.rgb;
  if (uFlare.w > 0.){ vec3 rd = normalize(b - a); vec3 L = uFlare.xyz - a; float t = clamp(dot(L, rd), 0., length(b - a));
    float d = length(L - rd * t); c += uFlareCol * uFlare.w * .05 / (1. + d * d / 6e6); }
  if (uFlashL.w > 0.){ vec3 m = mix(a, b, .5); float d = length(m - uFlashL.xyz); c += vec3(.5, .6, 1.) * uFlashL.w * .02 / (1. + d * d / 1e8); }
  return c;
}
vec3 atmos(vec3 col, vec3 wp){
  vec3 a = cameraPosition, b = wp;
  if (uInRama > .5){ a = (uToRama * vec4(a, 1.)).xyz; b = (uToRama * vec4(b, 1.)).xyz;
    float t = min(1. - exp(-hazeDepth(a, b)), uHazeP.y); return safe3(mix(col, hazeCol(a, b), t)); }
  float d = length(b - a); float t = min(1. - exp(-d * uHaze.w), uHazeP.y);
  return safe3(mix(col, uHaze.rgb, t));
}
`;

// The same lights through the microfacet BRDF.
const LIT = /* glsl */`
// Direct light of the six suns. Each is a long strip, so the highlight is taken from the
// point of the strip nearest the reflected ray.
// Seen from kilometres off, every surface is rougher than a sample of it, and the suns are broad sources.
vec3 sunsPBR(Surf s, vec3 p, vec3 n, vec3 v, float gloss){
  if (uDay <= 0.001) return vec3(0.);
  vec3 R = reflect(-v, n); Surf w = s; w.a = max(s.a, .12);
  float dif = 0.; vec3 spe = vec3(0.);
  for (int i = 0; i < 3; i++){
    float a = VA + float(i) * 2.0943951;
    for (int k = 0; k < 2; k++){
      vec2 Rg = k == 0 ? VN : VS; float rad = k == 0 ? RR : ${f(W.southR)};
      vec2 q = dirOf(a) * rad;
      float zc = clamp(p.z, Rg.x, Rg.y); float zm = (Rg.x + Rg.y) * .5;
      vec3 L = vec3(q, mix(zc, zm, .3)) - p; float d = length(L); L /= d;
      float emit = smoothstep(.25, .95, dot(normalize(vec3(-q, 0.)), -L));
      float out_ = max(max(Rg.x - p.z, p.z - Rg.y), 0.);
      float I = emit * (1. / (1. + out_ * out_ / 3e7)) * valleyGlow(zc) * (i == 1 ? 1.25 : .8);
      if (I < 1e-3) continue;
      dif += max(dot(n, L), 0.) * I;
      vec2 o = q - p.xy; float t = max(dot(o, R.xy) / max(dot(R.xy, R.xy), 1e-3), 0.);
      vec3 Ls = normalize(vec3(q, clamp(p.z + R.z * t, Rg.x, Rg.y)) - p);
      spe += ggx(w, n, v, Ls) * I;
    }
  }
  return uDayCol * (s.diff * dif + min(spe, vec3(1.5)) * gloss) * uDay * .75;
}
// Highlights of the flare, the searchlight and the lightning.
vec3 localSpec(Surf s, vec3 p, vec3 n, vec3 v, float spotK){
  vec3 c = vec3(0.);
  if (uFlare.w > 0.){ vec3 L = uFlare.xyz - p; float d = length(L); c += uFlareCol * uFlare.w * .85 / (1. + d * d / 4e7) * ggx(s, n, v, L / d); }
  if (uSpot.w * spotK > 0.){
    vec3 ax = normalize(uSpot.xyz - uSpotP.xyz); vec3 o = p - uSpotP.xyz; float t = dot(o, ax);
    float r = length(o - ax * t); float R = uSpotP.w * max(t, 1.) / length(uSpot.xyz - uSpotP.xyz);
    c += vec3(1., .96, .9) * uSpot.w * spotK * .75 * smoothstep(R, R * .55, r) * step(0., t) * ggx(s, n, v, -ax);
  }
  if (uFlashL.w > 0.){ vec3 L = uFlashL.xyz - p; float d = length(L); c += vec3(.6, .7, 1.) * uFlashL.w * .42 / (1. + d * d / 8e7) * ggx(s, n, v, L / d); }
  return min(c, vec3(1.));
}
`;
export const GLSL = COMMON + RAMA;
export const GLSL_LIT = GLSL + BRDF + LIT;
