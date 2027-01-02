// What every effect shares: the light in the air at a point, and the depth of the scene behind it.
import * as THREE from './three.js';
import { G, VOL_PARS, fogU } from './materials.js';
import { figLight } from './figlight.js';
import { beamU, BEAM_PARS } from './beams.js';

const U = v => ({ value: v });
export const LAMPS = 4;
export const airU = {
  uSky: U(new THREE.Color()), uSun: U(new THREE.Color()), uSunAt: U(new THREE.Vector3(0, 1, 0)), // what a white surface returns from sky and sun
  uLampP: U(Array.from({ length: LAMPS }, () => new THREE.Vector4())), uLampC: U(Array.from({ length: LAMPS }, () => new THREE.Color())),
  uLevel: U(new THREE.Vector4(0.3, 1, 0, 0)), // radiance of a well lit white card here, gain on emitted light, 1 indoors, gain on beams
  uKeyP: U(new THREE.Vector4()), uKeyC: U(new THREE.Color()), uKeyD: U(new THREE.Vector3(0, 1, 0)),
  tScene: U(null), uDepth: U(new THREE.Vector4(1, 1, 0.1, 1000)), // 1/size, near, far
  uPxK: U(0.001), // metres across one pixel at one metre
  tSmoke: U(null), tExpo: figLight.tExpo,
};
export const airUniforms = () => ({ ...airU, ...beamU, ...fogU, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
  uPull: G.uPull, uPullB: G.uPullB, uNoise: G.uNoise, uTime: G.uTime, uFrame: G.uFrame, tVol: G.tVol, tDir: G.tDir, uVolLo: G.uVolLo, uVolK: G.uVolK, uBake: G.uBake, uBake2: G.uBake2, uWear: G.uWear, uShape: G.uShape });

export const AIR_PARS = `
${VOL_PARS}${BEAM_PARS}
uniform vec3 uSky, uSun, uSunAt, uBake, uBake2, uKeyC, uKeyD; uniform vec4 uLampP[${LAMPS}]; uniform vec3 uLampC[${LAMPS}];
uniform vec4 uLevel, uKeyP, uWear, uShape; uniform float uPxK; uniform sampler2D tExpo;
float airLum(vec3 c){ return dot(c, vec3(0.3, 0.6, 0.1)); }
// Keeps emitted light at a steady strength on screen whatever the meter does.
float steady(){ return uLevel.y * exp2(-clamp(texelFetch(tExpo, ivec2(0), 0).x, -1.5, 1.5) * 0.7); }
// Light from all round (amb) and from one main direction (key, toward L), as the radiance of a white surface.
void airLight(vec3 p, out vec3 amb, out vec3 key, out vec3 L){
  amb = uSky; key = uSun; vec3 dir = uSunAt * (airLum(uSun) + 1e-4);
  if (uLevel.z > 0.5 && uWear.w > 0.5) {
    vec3 q = volAt(p); vec2 e = texture(tVol, q).xy; vec3 E = uBake * e.x + uBake2 * e.y;
    if (uShape.x > 0.0) { float sl = airLum(E) / uShape.y; E *= max(0.2, mix(1.0, clamp(pow(max(sl, 0.02), 0.9), 0.35, 1.6), uShape.x * 0.7)); }
    E *= 0.3183; vec3 d = texture(tDir, q).xyz * 2.0 - 1.0; float dl = min(length(d), 1.0);
    amb += E * (1.0 - 0.5 * dl); key += E * 0.8 * dl; dir += d * airLum(E) * 0.8;
  }
  for (int i = 0; i < ${LAMPS}; i++) {
    if (uLampP[i].w <= 0.0) continue;
    vec3 d = uLampP[i].xyz - p; float r = length(d); if (r > uLampP[i].w) continue;
    float f = clamp(1.0 - pow(r / uLampP[i].w, 4.0), 0.0, 1.0);
    vec3 c = uLampC[i] * f * f / pow(max(r, 0.6), 1.6);
    key += c; dir += d / max(r, 1e-3) * airLum(c);
  }
  if (uKeyP.w > 0.0) { float k = 1.0 - smoothstep(uKeyP.w * 0.5, uKeyP.w * 1.3, length(p - uKeyP.xyz)); key += uKeyC * k; dir += uKeyD * airLum(uKeyC) * k; }
  vec3 bd = vec3(0.0); vec3 b = beamLight(p, bd) * uLevel.w; key += b; dir += bd * uLevel.w;
  L = normalize(dir + vec3(0.0, 1e-4, 0.0));
}
// Holds light within what the scene can show, so that nothing thrown into the air glows or vanishes.
void airFit(inout vec3 amb, inout vec3 key, float least){
  float l = airLum(amb + key * 0.6) + 1e-5, top = uLevel.x * 1.1, low = uLevel.x * least;
  float want = l > top ? top + (l - top) / (1.0 + (l - top) / top) : l;
  amb *= want / l; key *= want / l;
  if (want < low) amb += mix(vec3(1.0), (amb + key) / max(airLum(amb + key), 1e-5), 0.4) * (low - want);
  // half the colour of the light is kept, so that things stay recognisable under coloured lamps
  amb = mix(vec3(airLum(amb)), amb, 0.6); key = mix(vec3(airLum(key)), key, 0.65);
}
`;

export const DEPTH_PARS = `
#ifdef LATE
uniform highp sampler2D tScene; uniform vec4 uDepth;
float sceneZ(){ float z = texture2D(tScene, gl_FragCoord.xy * uDepth.xy).x * 2.0 - 1.0; return 2.0 * uDepth.z * uDepth.w / (uDepth.w + uDepth.z - z * (uDepth.w - uDepth.z)); }
#endif
`;

// Materials drawn after the scene test depth themselves.
export const lateOpts = late => (late ? { defines: { LATE: 1 }, depthTest: false, depthWrite: false } : { depthWrite: false });
