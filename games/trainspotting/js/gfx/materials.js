// Physically based surfaces. Each has a base colour, a normal map with roughness in blue,
// and a third map holding height, occlusion and metalness. Relief is ray marched (parallax occlusion)
// and clipped where a ray leaves through an exposed edge, so that silhouettes break up.
import * as THREE from './three.js';
import { tex, using, draws } from './assets.js';
import { META } from './meta.js';
import { SURF, KINDS } from './surfaces.js';
export { SURF };

const blank3 = (() => { const t = new THREE.Data3DTexture(new Uint8Array([0, 0, 128, 255]), 1, 1, 1); t.needsUpdate = true; return t; })();
const U = v => ({ value: v });
export const G = {
  uTime: U(0), uNoise: U(null), uWet: U(0), uWind: U(new THREE.Vector2(1, 0.4)),
  uBake: U(new THREE.Color(1, 1, 1)), uBake2: U(new THREE.Color(0, 0, 0)), uAmb: U(1),
  uPlayer: U(new THREE.Vector3()), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(new THREE.Color(1, 1, 1)),
  uClear: U(0),
  uFrame: U(0), // counts frames while they are accumulated over time (temporal antialiasing); 0 otherwise
  uKeyAt: U(new THREE.Vector4()), // the key light of the shot in view space; w = 1 + how much of it spills on the room
  uPool: U(new THREE.Vector4()), uPoolK: U(new THREE.Vector4()), // the pool of light about the action: centre, reach | depth of falloff, ceiling falloff, lift at the centre, spare
  tGrime: U(null), tWeather: U(null),
  uWear: U(new THREE.Vector4(0.5, 0, 0, 0)), // neglect, indoors, ground height, has volume
  tVol: U(blank3), tDir: U(blank3), uVolLo: U(new THREE.Vector3()), uVolK: U(new THREE.Vector3(1, 1, 1)),
  uBounce: U(new THREE.Color(0, 0, 0)), uRimL: U(new THREE.Color(0, 0, 0)),
  uProbe: U(new THREE.Vector4(0, 0, 0, 0)), // centre, and 1 when a probe of the room is bound
  tStreet: U(null), uStreet: U(new THREE.Vector4()), // what surrounds the action outdoors, for reflections: centre and strength
  uProbeLo: U(new THREE.Vector3()), uProbeHi: U(new THREE.Vector3()), uProbeE: U(new THREE.Vector3(1, 1, 1)), uFillL: U(new THREE.Vector3()),
  // staged light (see staging.js). uRig: mode (1 floodlights, 2 club, 3 under water, 4 passing lamps), strength, clock, spare
  uRig: U(new THREE.Vector4()), uRigA: U(new THREE.Vector4()), uRigB: U(new THREE.Vector4()),
  uRigC: U(new THREE.Color(0, 0, 0)), uRigD: U(new THREE.Color(0, 0, 0)), uRigE: U(new THREE.Color(0, 0, 0)),
  uRigP: U([0, 1, 2, 3].map(() => new THREE.Vector4())), uRigK: U([0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0))),
  uGrime: U(0), uRain: U(0), uShape: U(new THREE.Vector4(0, 1, 0, 0)), // deepening of dim corners, the level left alone, how much brighter the sky is overhead, spare
  uPull: U(new THREE.Vector4(0, -1, 0, 1)), uPullB: U(new THREE.Vector4()), // stretching a room: direction, start, scale | middle, squeeze, breathe, clock
};
// 0 flat shading for automated tests, 1 low, 2 medium, 3 high
export const matQuality = { level: 3 };
export const TIERS = [
  { max: 512, nmax: 256, steps: 0, reach: 0, shadow: 0 },
  { max: 512, nmax: 256, steps: 8, reach: 7, shadow: 0 },
  { max: 1024, nmax: 512, steps: 12, reach: 12, shadow: 4 },
  { max: 0, nmax: 0, steps: 28, reach: 24, shadow: 10 },
];
const tier = () => TIERS[matQuality.level];

export const lampU = { uLamp: { value: 0 }, uPane: { value: new THREE.Color(1, 1, 1) } };

export function loadNoise() {
  const o = { srgb: false, repeat: true, pin: true, max: matQuality.level < 3 ? 512 : 0 };
  return Promise.all([tex('tex/noise.webp', { srgb: false, repeat: true, pin: true }).then(t => (G.uNoise.value = t)),
    tex('tex/grime.webp', o).then(t => (G.tGrime.value = t)), tex('tex/weather.webp', o).then(t => (G.tWeather.value = t))]);
}

const COMMON = `
uniform float uTime; uniform sampler2D uNoise; uniform float uWet; uniform vec3 uBake; uniform vec3 uBake2; uniform float uAmb; uniform vec2 uWind; uniform vec3 uPlayer;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uClear; uniform vec4 uWear; uniform vec3 uRimL; uniform float uFrame;
varying vec3 vWPos; varying vec4 vBake; varying vec3 vLDir;
`;

// The baked light of a room, read where each vertex stands.
export const VOL_PARS = `
uniform highp sampler3D tVol; uniform highp sampler3D tDir; uniform vec3 uVolLo; uniform vec3 uVolK;
vec3 volAt(vec3 p){ return clamp((p - uVolLo) * uVolK, 0.0, 1.0); }
`;

// Indirect light shared by every lit surface: sky or room, bounced light, and reflections matched to the light at hand.
export const IND_PARS = `
uniform vec3 uBounce; uniform vec4 uProbe; uniform vec3 uProbeLo; uniform vec3 uProbeHi; uniform vec3 uProbeE; uniform vec3 uFillL;
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
vec3 roomRadiance(vec3 P, vec3 V, vec3 N, float rough){
  vec3 R = inverseTransformDirection(normalize(mix(reflect(-V, N), N, pow4(rough))), viewMatrix);
  if (uProbe.w > 0.5) { // meet the walls of the room before looking up the probe
    vec3 Rs = R + vec3(equal(R, vec3(0.0))) * 1e-4;
    vec3 t3 = max((uProbeHi - P) / Rs, (uProbeLo - P) / Rs); float t = max(min(min(t3.x, t3.y), t3.z), 0.0);
    R = normalize(mix(P + R * t - uProbe.xyz, R, rough * rough));
  }
  return textureLod(envMap, envMapRotation * R, roughnessToMip(rough)).rgb * envMapIntensity;
}
#else
vec3 roomRadiance(vec3 P, vec3 V, vec3 N, float rough){ return vec3(0.0); }
#endif
#ifdef STREET
uniform samplerCube tStreet; uniform vec4 uStreet;
// Outdoors, polished things mirror the fronts and trees about them as well as the sky.
vec3 streetRadiance(vec3 P, vec3 V, vec3 N, float rough, vec3 sky){
  if (uStreet.w <= 0.0 || rough > 0.6) return sky;
  vec3 R = inverseTransformDirection(normalize(mix(reflect(-V, N), N, pow4(rough))), viewMatrix);
  // meet a shell about the probe, so that reflections shift as things pass
  vec3 o = P - uStreet.xyz; float far = length(o); const float Rs = 22.0;
  float b = dot(o, R), c = dot(o, o) - Rs * Rs, t = -b + sqrt(max(b * b - c, 0.0));
  vec3 D = c < 0.0 ? normalize(o + R * t) : R;
  vec3 s = textureLod(tStreet, D, roughnessToMip(rough)).rgb;
  return mix(sky, s, uStreet.w * (1.0 - smoothstep(0.4, 0.6, rough)) * (1.0 - smoothstep(30.0, 60.0, far)));
}
#endif
`;
// Expects: vec3 gP (world), vec3 gE (baked irradiance), vec3 gL (its direction, world, length = how directional), float gAO.
export const INDIRECT = `
#if defined(RE_IndirectSpecular) && defined(STANDARD)
{ vec3 wN = inverseTransformDirection(geometryNormal, viewMatrix);
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  float so = computeSpecularOcclusion(nv, gAO, material.roughness);
  if (uWear.y > 0.5) {
    float dl = length(gL); vec3 L = gL / max(dl, 1e-3);
    float facing = mix(1.0, 0.45 + 1.1 * saturate(dot(wN, L) * 0.6 + 0.4), dl);
    vec3 E = gE * facing;
    vec3 amb = irradiance; vec3 rad = roomRadiance(gP, geometryViewDir, geometryNormal, material.roughness);
    vec3 cc = vec3(0.0);
    #ifdef USE_CLEARCOAT
    cc = roomRadiance(gP, geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness);
    #endif
    if (uProbe.w > 0.5) {
      vec3 k = clamp((gE + 0.05) / (uProbeE + 0.05), 0.35, 2.0);
      vec3 fillL = uFillL * gAO;
      rad = rad * k + fillL * RECIPROCAL_PI * 0.5; cc = cc * k + fillL * RECIPROCAL_PI * 0.5;
      irradiance = E + fillL;
    } else {
      // no probe of this room: borrow the shape of a generic one, gently, at the strength of the local light
      vec3 k = (E * RECIPROCAL_PI) / max(uProbeE, vec3(1e-3));
      vec3 flat_ = E * RECIPROCAL_PI * 0.6; rad = mix(flat_, min(rad, uProbeE * 4.0) * k * 0.6, 0.5) + rad * gAO * uAmb * 0.5; cc = mix(flat_, min(cc, uProbeE * 4.0) * k * 0.6, 0.5);
      irradiance = E + amb * gAO * uAmb;
    }
    radiance = rad * so; clearcoatRadiance = cc * so;
  } else {
    // sunlight thrown back up off the ground
    vec3 b = uBounce * saturate(0.55 - 0.5 * wN.y) * gAO;
    irradiance = irradiance * gAO * uAmb * mix(1.0, 0.78 + 0.34 * wN.y, uShape.z) + b; // an overcast sky is brightest overhead
    #if defined(STREET) && defined(ENVMAP_TYPE_PMREM)
    radiance = streetRadiance(gP, geometryViewDir, geometryNormal, material.roughness, radiance);
    #ifdef USE_CLEARCOAT
    clearcoatRadiance = streetRadiance(gP, geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness, clearcoatRadiance);
    #endif
    #endif
    radiance = radiance * so * uAmb + b * RECIPROCAL_PI * 0.5; clearcoatRadiance *= so * uAmb;
  }
}
#endif
`;

// Light staged for a scene and worked out per pixel, shared by every lit surface and every figure.
export const CAUSTIC = `
vec2 chash(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
// A web of focused light: the borders between drifting cells.
float caustic(vec2 p, float t){
  p.x += sin(p.y * 1.9 + t * 0.9) * 0.25; p.y += sin(p.x * 2.3 - t * 0.7) * 0.25;
  vec2 i = floor(p), f = p - i; float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), h = chash(i + g);
    vec2 o = g + 0.5 + 0.4 * vec2(sin(t + 6.283 * h.x), cos(t * 0.8 + 6.283 * h.y)) - f; float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d); }
  float e = sqrt(d2) - sqrt(d1); return exp(-e * 7.0) * (0.6 + 0.4 * sin(p.x * 1.3 + p.y * 0.9 + t)); }
`;
export const RIG_PARS = `
uniform vec4 uRig, uRigA, uRigB, uShape, uPool, uPoolK; uniform vec3 uRigC, uRigD, uRigE; uniform vec4 uRigP[4]; uniform vec3 uRigK[4];
${CAUSTIC}
float rigMod = 1.0;
float righ(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Irradiance arriving at P on a surface facing N. wrap softens the falloff round figures.
vec3 rigLight(vec3 P, vec3 N, float wrap){
  float mode = uRig.x, t = uRig.z; vec3 E = vec3(0.0);
  if (mode < 1.5) { // floodlights on four masts, aimed at the middle of the ground
    vec2 o = (P.xz - uRigA.xy) / uRigA.zw; float inside = 1.0 - smoothstep(0.85, 1.5, length(max(abs(o) - 0.55, 0.0) * 2.0));
    for (int i = 0; i < 4; i++) { vec3 L = uRigP[i].xyz - P; float d = length(L); L /= d;
      float aim = smoothstep(0.6, 0.97, dot(-L, normalize(vec3(uRigA.x, 0.0, uRigA.y) - uRigP[i].xyz)));
      E += uRigK[i] * saturate((dot(N, L) + wrap) / (1.0 + wrap)) * mix(0.2, 1.0, aim) * uRigP[i].w / (1.0 + d * d * 0.004); }
    E = E * mix(0.3, 1.0, inside) + uRigC * inside * (0.6 + 0.4 * N.y);
    if (wrap > 0.0) { // players: one firm key over the lens's shoulder models them, so that they read from afar
      vec3 V = normalize(cameraPosition - P); vec3 K = normalize(vec3(V.x - V.z * 0.6, 0.9, V.z + V.x * 0.6));
      E = E * uRigB.x + uRigD * saturate(dot(N, K) * 0.75 + 0.25) * mix(0.5, 1.0, inside); }
    else rigMod = 1.0 - uRigB.y * step(0.5, fract((P.z - uRigA.y) / 8.0)) * inside * step(0.8, N.y) * step(P.y, 0.1); // the lie of the turf in bands
  } else if (mode < 2.5) { // coloured lamps sweeping a dance floor, and flecks off a mirror ball
    for (int i = 0; i < 4; i++) { vec3 L = uRigP[i].xyz - P; float d = length(L); L /= d;
      float f = float(i); vec3 to = vec3(uRigA.x + sin(t * (0.7 + f * 0.13) + f * 2.1) * uRigA.z, 0.0, uRigA.y + cos(t * (0.55 + f * 0.11) + f * 1.3) * uRigA.w);
      vec3 A = normalize(to - uRigP[i].xyz); float c = dot(-L, A);
      float spot = smoothstep(0.93, 0.975, c);
      vec3 X = normalize(cross(A, vec3(0.0, 0.0, 1.0))), Y = cross(X, A); vec2 g = vec2(dot(-L, X), dot(-L, Y)) * 14.0;
      float gobo = 0.55 + 0.45 * smoothstep(0.2, 0.8, sin(atan(g.y, g.x) * 6.0 + t * 1.5 + f) * 0.5 + 0.5);
      E += uRigK[i] * (spot * mix(gobo, 1.0, wrap * 2.0) + smoothstep(0.6, 1.0, c) * 0.1) * saturate((dot(N, L) + wrap) / (1.0 + wrap)) * uRigP[i].w; }
    E *= 1.0 - wrap * 1.5;
    if (uRigB.w > 0.0) { vec3 r = P - uRigB.xyz; float rl = length(r); r /= rl; float a = atan(r.z, r.x) + t * 0.25;
      vec2 g = vec2(a * 9.0, asin(clamp(r.y, -1.0, 1.0)) * 9.0); vec2 id = floor(g); float h = righ(id);
      vec2 q = fract(g) - 0.5 - (vec2(h, fract(h * 7.3)) - 0.5) * 0.5;
      E += uRigD * step(0.72, h) * (1.0 - smoothstep(0.08, 0.2, length(q))) * uRigB.w * saturate(dot(N, -r) + wrap); }
    // a slow wash of two colours across the room
    float w = sin(dot(P.xz - uRigA.xy, vec2(0.35, 0.25)) + t * 0.8) * 0.5 + 0.5;
    E += mix(uRigC, uRigE, w) * (0.45 + 0.55 * dot(N, normalize(vec3(cos(t * 0.5), 0.6, sin(t * 0.5))))) * (1.0 - wrap);
  } else if (mode < 3.5) { // caustics thrown down through moving water
    float depth = max(uRigA.x - P.y, 0.0); vec2 q = P.xz + uRigA.zw * depth;
    float far = 1.0 - smoothstep(20.0, 50.0, length(P - cameraPosition));
    float c = far > 0.0 ? caustic(q * uRigA.y + P.y * 0.3, t) : 0.0;
    float ck = far * saturate(N.y * 0.8 + 0.25 + wrap) * exp(-depth * uRigB.x);
    // light gathered into the web is taken from between its strands
    rigMod = mix(1.0, 0.8 + c * 1.3, saturate(ck * uRigB.y * uRig.y));
    E = uRigC * (c * ck) + uRigD * (0.5 + 0.5 * N.y);
  } else { // lamps going by outside a vehicle: bars of window light sliding along the cabin
    float s = P.z * uRigA.x + uRig.w + abs(P.x - uRigA.y) * 0.6 + P.y * 0.5;
    float u = fract(s / uRigA.z), id = floor(s / uRigA.z);
    float bar = smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.22, 0.38, u));
    float side = righ(vec2(id, 3.0)) > 0.5 ? 1.0 : -1.0;
    vec3 L = normalize(vec3(side, 0.7, (0.25 - u) * 3.0 * uRigA.x));
    float box = step(abs(P.x - uRigA.y), uRigB.x) * step(P.y, uRigB.y) * step(-0.1, P.y) * step(uRigB.z, P.z) * step(P.z, uRigB.w);
    E = mix(uRigC, uRigD, step(0.75, righ(vec2(id, 9.0)))) * bar * box * saturate((dot(N, L) + wrap + 0.2) / (1.2 + wrap)) * (1.0 - wrap * 1.2);
  }
  return E * uRig.y;
}
`;
// After the built-in lights. Expects gP and gAO.
const rigApply = wrap => `if (uRig.x > 0.5) { vec3 rN = inverseTransformDirection(normal, viewMatrix); vec3 rE = rigLight(gP, rN, ${wrap});
  reflectedLight.directDiffuse *= rigMod; reflectedLight.indirectDiffuse *= rigMod;
  #ifdef STANDARD
  reflectedLight.directDiffuse += rE * material.diffuseContribution * RECIPROCAL_PI * mix(1.0, gAO, 0.6);
  reflectedLight.directSpecular += rE * material.specularColorBlended * RECIPROCAL_PI * (1.5 - material.roughness) * gAO;
  #else
  reflectedLight.directDiffuse += rE * diffuseColor.rgb * RECIPROCAL_PI * gAO;
  #endif
}`;
export const RIG = rigApply('0.0'), RIG_SKIN = rigApply('0.35');

// Deepens the dim parts of a room and lifts the lit ones, for a harder, more modelled light.
export const SHAPE = `if (uShape.x > 0.0) { float sl = dot(gE, vec3(0.3, 0.6, 0.1)) / uShape.y; gE *= max(0.2, mix(1.0, clamp(pow(max(sl, 0.02), 0.9), 0.35, 1.6), uShape.x)); }`;
// Holds the light about the action and lets the rest of the room, and its ceiling, fall away.
const POOL = `if (uPool.w > 0.0) { vec3 pd = gP - uPool.xyz; float pr = length(pd * vec3(1.0, 0.8, 1.0)) / uPool.w;
  gE *= (1.0 + uPoolK.z * (1.0 - smoothstep(0.0, 0.8, pr))) * (1.0 - uPoolK.x * smoothstep(0.35, 1.6, pr)) * (1.0 - uPoolK.y * smoothstep(0.5, 1.8, pd.y)); }`;

// Draws a room out along one direction beyond a line across it. Every built-in material takes part (see installFog).
export const PULL_PARS = `uniform vec4 uPull, uPullB;
vec3 roomPull(vec3 p){
  if (uPull.w <= 0.0 || uPull.w == 1.0) return p;
  vec2 d = uPull.xy, s = vec2(-d.y, d.x); float a = dot(p.xz, d) - uPull.z, b = dot(p.xz, s);
  if (a <= 0.0) return p;
  float k = uPull.w - 1.0, e = smoothstep(0.0, 1.5, a) * clamp(k, 0.0, 1.0);
  float w = uPullB.z * e * sin(a * 1.7 - uPullB.w * 2.0);
  float c = uPullB.x; b = c + (b - c) * (1.0 - uPullB.y * e * smoothstep(0.0, 4.0, a) + w);
  p.y += (p.y - 1.2) * w;
  p.xz = d * (uPull.z + a * uPull.w) + s * b; return p; }
`;

// Where rain stands on hard ground. Shared with the reflections in post.js.
export const PUDDLE = `
float puddleAt(sampler2D nz, vec2 p, float wet){ float n = texture2D(nz, p * 0.09).g * 0.65 + texture2D(nz, p * 0.31 + 0.37).b * 0.35;
  return smoothstep(0.64 - wet * 0.1, 0.7 - wet * 0.1, n) * min(1.0, wet * 1.5); }
`;
export const RIPPLE = `
vec2 ripple(vec2 p, float t){ vec2 o = vec2(0.0);
  for (int i = 0; i < 2; i++) { vec2 g = p * (3.0 + float(i) * 1.7) + float(i) * 7.1; vec2 id = floor(g); float h = righ(id);
    float ph = fract(t * 1.3 + h * 7.0); vec2 q = fract(g) - 0.5 - (vec2(fract(h * 13.0), fract(h * 29.0)) - 0.5) * 0.4; float r = length(q);
    float ring = sin((r - ph * 0.35) * 60.0) * (1.0 - smoothstep(0.0, 0.08, abs(r - ph * 0.35))) * (1.0 - ph);
    o += q / max(r, 1e-3) * ring; }
  return o; }
`;

// Height fog with sun in-scattering, shared by every lit material.
export const FOG_PARS = `
#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
#endif
`;
let fogged = false;
export function installFog() {
  if (fogged) return; fogged = true;
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogW;\n#endif';
  THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vFogDepth = - mvPosition.z; vFogW = (mvPosition.xyz - vec3(0.0)) * mat3(viewMatrix);
#endif`;
  THREE.ShaderChunk.fog_pars_fragment = FOG_PARS + '\n#ifdef USE_FOG\nvarying vec3 vFogW; uniform vec4 fogX; uniform vec3 fogSun; uniform vec3 fogSunDir;\n#endif';
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{ float d = length(vFogW); vec3 rd = vFogW / max(d, 1e-4);
  #ifdef FOG_EXP2
  float b = fogX.y; float h0 = cameraPosition.y - fogX.x;
  float k = rd.y * b; float integ = abs(k) > 1e-4 ? (1.0 - exp(-d * k)) / k : d;
  float f = 1.0 - exp(-fogDensity * exp(-b * h0) * integ - fogX.z * d);
  #else
  float f = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  f = min(f, fogX.w);
  float s = pow(max(dot(rd, fogSunDir), 0.0), 6.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + fogSun * s, f); }
#endif`;
  THREE.ShaderChunk.common += `\n${PULL_PARS}`;
  THREE.ShaderChunk.project_vertex += `
if (uPull.w > 0.0 && uPull.w != 1.0) {
  vec4 pw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  pw = instanceMatrix * pw;
  #endif
  pw = modelMatrix * pw;
  #ifdef USE_SKINNING
  vec3 po = modelMatrix[3].xyz; pw.xyz += roomPull(po) - po; // a body travels whole
  #else
  pw.xyz = roomPull(pw.xyz);
  #endif
  mvPosition = viewMatrix * pw; gl_Position = projectionMatrix * mvPosition; }`;
  // the key light set for a shot falls on figures; only a little of it spills onto the room
  const SPOT = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
  THREE.ShaderChunk.lights_pars_begin += '\nuniform vec4 uKeyAt;\n';
  const PT = 'getPointLightInfo( pointLight, geometryPosition, directLight );', SUN = 'getDirectionalLightInfo( directionalLight, directLight );';
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin
    .replace(SPOT, SPOT + '\n#ifdef FIGURE\ndirectLight.color *= distance(spotLight.position, uKeyAt.xyz) < 0.01 && uKeyAt.w > 0.5 ? figKeyK : figLampK;\n#else\nif (uKeyAt.w > 0.5 && distance(spotLight.position, uKeyAt.xyz) < 0.01) directLight.color *= uKeyAt.w - 1.0;\n#endif\n')
    .replace(PT, PT + '\n#ifdef FIGURE\ndirectLight.color *= figLampK;\n#endif\n')
    .replace(SUN, SUN + '\n#ifdef FIGURE\ndirectLight.color *= figSunK;\n#endif\n');
  // Wide, soft shadows take more taps, turned afresh each frame so that accumulating frames smooth them.
  const taps = THREE.ShaderChunk.shadowmap_pars_fragment.match(/float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = \([\s\S]*?\) \* 0\.2;/);
  if (taps) {
    THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(taps[0], `float phi = interleavedGradientNoise( gl_FragCoord.xy + uShadowJ * 5.588238 ) * PI2;
      if (shadowRadius > 3.5) { shadow = 0.0; for (int i = 0; i < 12; i++) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 12, phi ) * radius, shadowCoord.z - 0.0004 ) ); shadow /= 12.0; }
      else { ${taps[0].replace(/float phi[^;]*;/, '')} }`).replace('float getShadow( sampler2DShadow', 'uniform float uShadowJ;\nfloat getShadow( sampler2DShadow');
  }
  for (const k in THREE.ShaderLib) Object.assign(THREE.ShaderLib[k].uniforms, fogU, PULL_U);
  const add = THREE.Object3D.prototype.add;
  THREE.Object3D.prototype.add = function (...objs) {
    for (const o of objs) o?.traverse?.(c => { if (c.material) [].concat(c.material).forEach(linkFog); });
    return add.apply(this, objs);
  };
}
export const fogU = { fogX: { value: new THREE.Vector4(0, 0.05, 0, 1) }, fogSun: { value: new THREE.Color() }, fogSunDir: { value: new THREE.Vector3(0, 1, 0) } };
const PULL_U = { uPull: G.uPull, uPullB: G.uPullB, uKeyAt: G.uKeyAt, uShadowJ: G.uFrame };

// three clones ShaderLib uniforms per material; re-link ours so one write updates all.
export function linkFog(m) {
  if (m.userData.fogLinked) return m;
  m.userData.fogLinked = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  const k0 = m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? prev.toString() : key();
  m.onBeforeCompile = (s, r) => { Object.assign(s.uniforms, fogU, PULL_U); prev.call(m, s, r); };
  m.customProgramCacheKey = () => k0;
  return m;
}
// Hooks shared light and custom code into a built-in material.
export function patch(m, { key = '', vert = '', vhead = '', frag = '', fhead = '', light = '', pre = '', uniforms = {}, bake = true, vol = false } = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, fogU, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${COMMON}\n${VOL_PARS}\n${bake ? 'attribute vec4 bake;' : ''}\n${vhead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBake = ${bake ? 'bake' : 'vec4(1.0, 0.0, 0.0, 0.0)'}; vLDir = vec3(0.0);\n${vert}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
      #endif
      vWPos = (modelMatrix * wp).xyz;
      ${vol ? `if (uWear.w > 0.5) { vec3 q = volAt(vWPos + inverseTransformDirection(transformedNormal, viewMatrix) * 0.25);
        vLDir = texture(tDir, q).xyz * 2.0 - 1.0;
        if (vBake.y + vBake.z <= 0.0) vBake.yz = texture(tVol, q).xy * vBake.x; }` : ''} }`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}\n${RIG_PARS}\n${fhead}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${IND_PARS}`);
    f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`);
    f = f.replace('#include <lights_fragment_end>', `vec3 gP = vWPos; vec3 gE = uBake * vBake.y + uBake2 * vBake.z; vec3 gL = vLDir; float gAO = vBake.x;
      ${SHAPE}
      ${POOL}
      ${pre}
      ${INDIRECT}
      #include <lights_fragment_end>
      #ifndef STANDARD
      reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * gAO * uAmb + diffuseColor.rgb * gE * RECIPROCAL_PI;
      #endif
      ${RIG}
      ${light}`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `s|${key}|${bake}|${vol}|${matQuality.level}`;
  return m;
}

// Adds code to a material already patched.
export function extend(m, fn) { const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); fn(s); }; return m; }

// Wraps the direct light so that relief can shadow itself and light can pass into the body of a material.
// gShadow scales the sun; gSSS is the colour and reach of light scattered beneath the surface.
export const DIRECT = `
float gShadow = 1.0; vec3 gSSS = vec3(0.0); float gTrans = 0.0; bool gSun = false;
void RE_Direct_X(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight){
  IncidentLight l = directLight; if (gSun) l.color *= gShadow;
  RE_Direct_Physical(l, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  #ifdef SSS
  float nl = dot(geometryNormal, l.direction);
  vec3 wrap = max(saturate((vec3(nl) + gSSS) / ((1.0 + gSSS) * (1.0 + gSSS))) - saturate(nl), 0.0);
  reflectedLight.directDiffuse += l.color * wrap * material.diffuseContribution * RECIPROCAL_PI;
  if (gTrans > 0.0) { vec3 H = normalize(l.direction + geometryNormal * 0.4);
    float tr = pow(saturate(dot(geometryViewDir, -H)), 4.0) * 0.8 + saturate(-nl) * 0.25;
    reflectedLight.directDiffuse += directLight.color * tr * gTrans * material.diffuseContribution * RECIPROCAL_PI; }
  #endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_X
`;
export const LIGHTS_BEGIN = () => THREE.ShaderChunk.lights_fragment_begin.replace('#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )', 'gSun = true;\n#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )');

const WET = new Set(['road', 'asphalt', 'cobble', 'paving', 'mud', 'path', 'slab', 'concretefloor', 'flag']);
const OUTDOOR = new Set(['ground', 'tar', 'stone', 'roof', 'thatch', 'bark', 'plaster', 'turf']);

const SURF_PARS = `
uniform sampler2D tH, tGrime, tWeather; uniform vec4 uS0, uS1, uS2, uS3, uK, uF; uniform vec3 uAvg; uniform float uGrime, uRain;
${PUDDLE}${RIPPLE}
// What differs between surfaces travels in uniforms, so that they share a handful of programs.
// uK: plain finish, metalness map, cavity, dullness of the specular. uS3.z: kind. uF: broad variation, moss, seams, puddles.
#define K_STONE 1.0
#define K_PLASTER 2.0
#define K_METAL 3.0
#define K_GILT 4.0
#define K_GLASS 5.0
#define K_CAR 6.0
#define K_BARK 7.0
#define K_GLAZE 8.0
#define K_TURF 9.0
bool isK(float k){ return abs(uS3.z - k) < 0.5; }
varying vec4 vEdge;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p + uFrame * 5.588238, vec2(0.06711056, 0.00583715)))); }
`;

function surfMain(o) {
  const T = tier();
  return `
  vec2 uv0 = vMapUv * uS3.w; vec2 gx = dFdx(uv0), gy = dFdy(uv0);
  vec3 sP = -vViewPosition; float sDist = length(sP); vec3 sV = -sP / sDist; vec3 sN = normalize(vNormal);
  vec3 dpx = dFdx(sP), dpy = dFdy(sP);
  vec3 r1 = cross(dpy, sN), r2 = cross(sN, dpx); float det = dot(dpx, r1); det = abs(det) < 1e-12 ? 1e-12 : det;
  vec3 gu = (r1 * gx.x + r2 * gy.x) / det, gv = (r1 * gx.y + r2 * gy.y) / det;
  vec2 gs = max(vec2(length(gu), length(gv)), vec2(1e-5)); vec3 sT = gu / gs.x, sB = gv / gs.y;
  bool round_ = vEdge.x < -0.001; bool clips = vBake.w > 0.498;
  float lim = (clips ? (vBake.w - 0.5) * 2.0 : vBake.w / 0.49) * 0.12;
  vec2 uv = uv0; vec2 offM = vec2(0.0); float hitD = 0.0; float D = 0.0;
  ${o.pom ? `
  D = min(uS0.x, lim) * (1.0 - smoothstep(${(T.reach * 0.6).toFixed(1)}, ${T.reach.toFixed(1)}, sDist));
  if (D > 0.0008) {
    float cv = max(dot(sN, sV), 0.0);
    vec2 dir = -vec2(dot(sV, sT), dot(sV, sB));
    float n = mix(${T.steps.toFixed(1)}, ${(T.steps * 0.35).toFixed(1)}, cv);
    float jit = ign(gl_FragCoord.xy) * 0.5;
    vec2 k = gx * 0.7, k2 = gy * 0.7;
    if (round_) {
      // a round body: follow the ray through the shell beneath a cylinder lying along v
      float Rc = -vEdge.x; float du = dir.x; float pl = max(length(vec2(du, cv)), 1e-3);
      float c2 = cv / pl, s2 = du / pl;
      float sEnd = 2.0 * Rc * c2; float inner = Rc - D; float disc = inner * inner - Rc * Rc * s2 * s2;
      bool exits = disc < 0.0; if (!exits) sEnd = Rc * c2 - sqrt(disc);
      sEnd = min(sEnd, D * 8.0);
      float st = sEnd / n, s = st * jit, prev = 0.0, pd = 0.0, gap = 1.0; bool hit = false; vec2 q = vec2(0.0);
      for (int i = 0; i < ${T.steps + 1}; i++) {
        vec2 c = vec2(s * s2, Rc - s * c2); float d = Rc - length(c);
        q = vec2(Rc * atan(c.x, c.y), dir.y * s / pl);
        float h = (1.0 - textureGrad(tH, uv0 + q * gs, k, k2).r) * D;
        if (d >= h) { float a = (d - h), t = gap / max(gap + a, 1e-6); s = mix(prev, s, t); hit = true; break; }
        gap = h - d; prev = s; s += st; if (s > sEnd + st) break;
      }
      vec2 c = vec2(s * s2, Rc - s * c2); hitD = max(Rc - length(c), 0.0); offM = vec2(Rc * atan(c.x, c.y), dir.y * s / pl);
      ${o.clip ? 'if (!hit && exits && clips && D > 0.004) discard;' : ''}
    } else {
      vec2 slope = dir / max(cv, 0.28); // metres across per metre down
      float st = D / n, d = st * jit, prev = 0.0, gap = 1.0;
      for (int i = 0; i < ${T.steps + 1}; i++) {
        float h = (1.0 - textureGrad(tH, uv0 + slope * d * gs, k, k2).r) * D;
        if (d >= h) { float t = gap / max(gap + d - h, 1e-6); d = mix(prev, d, i == 0 ? 1.0 : t); break; }
        gap = h - d; prev = d; d += st;
      }
      hitD = min(d, D); offM = slope * hitD;
      ${o.clip ? `if (clips && D > 0.004) { vec4 room = vEdge - vec4(-offM.x, offM.x, -offM.y, offM.y);
        if (min(min(room.x, room.y), min(room.z, room.w)) < -0.0005) discard; }` : ''}
    }
    uv = uv0 + offM * gs;
  }` : ''}
  ${o.pom ? `vec4 sampledDiffuseColor = textureGrad(map, uv, gx, gy);
  vec3 pk = textureGrad(normalMap, uv, gx, gy).xyz;
  vec3 hm = textureGrad(tH, uv, gx, gy).xyz;` : `vec4 sampledDiffuseColor = texture2D(map, uv);
  vec3 pk = texture2D(normalMap, uv).xyz;
  vec3 hm = texture2D(tH, uv).xyz;`}
  float sRough = pk.b;
  if (uK.x > 0.5) { diffuseColor.rgb *= mix(vec3(1.0), sampledDiffuseColor.rgb / uAvg, uS1.x); sRough = uS0.z + (pk.b - 0.5) * uS0.w; }
  else diffuseColor *= sampledDiffuseColor;
  float sMetal = uK.y > 0.5 ? hm.b : metalness; float sAO = hm.g; float sH = hm.r;
  vec2 sMap = (pk.xy * 2.0 - 1.0) * uS0.y;
  ${o.decal ? 'diffuseColor.a *= vColor.r; if (diffuseColor.a < 0.01) discard;' : 'diffuseColor.rgb *= vColor.rgb;'}
  `;
}

function surfAge(o) {
  if (o.decal) return '';
  const T = tier();
  return `
  { vec3 wN = inverseTransformDirection(sN, viewMatrix);
    float near = 1.0 - smoothstep(25.0, 70.0, sDist);
    vec2 mUV = uv / gs; // metres
    vec3 an = abs(wN); vec2 wUV = an.y > 0.7 ? vWPos.xz : vec2(dot(vWPos.xz, normalize(vec2(-wN.z, wN.x) + 1e-5)), vWPos.y);
    if (isK(K_BARK)) wUV = mUV;
    vec3 gr = texture2D(tGrime, wUV * 0.83 + 0.37).rgb;
    vec3 we = texture2D(tWeather, wUV * vec2(0.21, 0.16)).rgb;
    float broad = texture2D(uNoise, wUV * 0.047 + 0.11).r;
    float neglect = uWear.x, inside = uWear.y;
    float dirt = uGrime * (0.35 + neglect) * uS1.w;
    float up = smoothstep(0.5, 0.9, wN.y), wall = 1.0 - smoothstep(0.3, 0.7, an.y);
    float cav = (1.0 - sAO) * uK.z; float crest = uK.y > 0.5 ? sH : hm.b;

    if (isK(K_METAL) && uK.x > 0.5) { // dark ironwork is painted; only the paler greys are bare
    { float l = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); float bare = smoothstep(0.06, 0.16, l);
      sMetal = bare; diffuseColor.rgb = mix(max(diffuseColor.rgb, vec3(0.022)), diffuseColor.rgb * 1.5, bare); sRough = mix(0.48 + (sRough - uS0.z), sRough, bare); } }
    if (isK(K_GILT)) diffuseColor.rgb = min(diffuseColor.rgb * 1.35, vec3(1.0));
    if (isK(K_GLASS)) diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.03));
    diffuseColor.rgb *= mix(1.0, 0.7 + 0.6 * broad, 0.8 * uF.x * (1.0 - inside * 0.7));

    // imperfections: smudges dull the polish, fine scratches catch the light, dust settles on top
    float imp = uS1.z;
    float scr = gr.g * near * smoothstep(0.4, 0.7, we.g);
    sRough += ((gr.r - 0.5) * 0.22 + scr * 0.15) * imp * (1.2 - sRough * 0.6);
    diffuseColor.rgb *= 1.0 + (gr.r - 0.5) * 0.1 * imp;
    sMap += scr * vec2(0.08, -0.08) * imp * (1.0 - smoothstep(0.4, 0.7, sRough));
    float dust = up * imp * smoothstep(0.4, 0.85, gr.r * 0.6 + we.b * 0.5) * (0.2 + 0.5 * neglect) * (0.3 + inside * 0.7);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.3, 0.27), dust * 0.35); sRough = mix(sRough, 0.9, dust * 0.6); sMetal *= 1.0 - dust * 0.6;

    // weathering
    float wx = uS1.w * (0.35 + neglect) * mix(1.0, 0.45 + uGrime * 0.5, inside);
    float hgt = vWPos.y - uWear.z;
    float streak = smoothstep(0.45, 0.85, we.r) * wall * wx * (1.0 - inside * 0.8) * smoothstep(0.3, 0.6, broad + 0.1);
    diffuseColor.rgb *= 1.0 - 0.3 * streak; sRough += 0.1 * streak;
    float foot = (1.0 - smoothstep(0.0, 0.4 + we.g * 0.8, hgt)) * wall;
    float grime = saturate(((1.0 - vBake.x) * 1.1 + cav * 0.8) * wx * (0.4 + we.g * 0.8) + foot * wx * 0.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.57, 0.5), grime * 0.6); sRough = mix(sRough, 0.95, grime * 0.4);
    if (dirt > 0.0) { // the grime of a hard-used place: tide marks, nicotine and trodden floors
      float blot = smoothstep(0.5, 0.85, we.g * 0.55 + broad * 0.35 + we.b * 0.3 - 0.1);
      float run = smoothstep(0.5, 0.9, we.r) * wall * smoothstep(1.0, 2.6, hgt);
      float low = (1.0 - smoothstep(0.0, 0.5 + we.g * 0.9, hgt)) * wall;
      float d = saturate((blot * 0.55 + run * 0.5 + low * 0.6) * dirt) * mix(0.6, 1.0, inside);
      diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.62, 0.6, 0.57), vec3(0.6, 0.53, 0.42), inside), d); sRough = mix(sRough, 0.9, d * 0.5); }
    if (isK(K_TURF)) { // a richer green than the sand dressed into it suggests
      float tl = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
      diffuseColor.rgb = max(mix(vec3(tl), diffuseColor.rgb, 1.3), 0.0) * vec3(0.85, 0.95, 0.85); }
    if (uF.y > 0.5) { float ledge = up * smoothstep(0.4, 0.8, hgt);
    float moss = smoothstep(0.7, 0.9, we.g * 0.5 + broad * 0.25 + cav * 0.5 + foot * 0.35 + ledge * 0.2 + (we.b - 0.5) * 0.3 + (neglect - 0.5) * 0.35) * (1.0 - inside) * uS1.w * max(wall, ledge);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.07, 0.025) * (0.6 + 0.8 * we.b), moss * 0.65); sRough = mix(sRough, 0.95, moss); }
    if (isK(K_METAL)) { float rust = smoothstep(0.6, 0.8, gr.b * 0.6 + we.g * 0.4 + (neglect - 0.4) * 0.4 + grime * 0.3) * (1.0 - inside * 0.8) * mix(0.3, 0.8, uK.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.06, 0.02) * (0.6 + we.b), rust); sRough = mix(sRough, 0.85, rust); sMetal *= 1.0 - rust; }
    if (isK(K_CAR)) { float road = saturate((1.0 - vBake.x) * 1.4 + (we.g - 0.5) * 0.3) * 0.4 * (1.0 - up);
    ${o.lacquer ? `// uv carries metres along and up the body: road film low down, a little dust, flake in the paint
    { float hy = vMapUv.y; vec2 q = vMapUv;
      float n1 = texture2D(uNoise, q * vec2(0.9, 1.7)).r, n2 = texture2D(tWeather, q * vec2(0.8, 0.5)).r;
      sAO = 1.0; // paint is smooth; the finish map only varies its sheen
      road = saturate((1.0 - smoothstep(0.15, 0.55 + (n1 - 0.5) * 0.2, hy)) * (0.6 + 0.4 * n2) + (1.0 - vBake.x) * 0.3) * 0.5 * (1.0 - up * 0.7);
      float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)), facing = saturate(dot(sN, sV)), solid = smoothstep(0.4, 0.65, l);
      diffuseColor.rgb *= mix(mix(0.62, 1.12, facing), 1.0, solid); // metallic flake darkens toward grazing angles
      sMetal = mix(0.45, 0.0, solid);
      float film = up * smoothstep(0.45, 0.9, n1) * 0.06; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.28, 0.25), film); sRough += film; }` : ''}
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.13, 0.1), road * 0.5); sRough = mix(sRough, 0.8, road); sCoat = 1.0 - road; }
    if (isK(K_GILT)) { float tarnish = saturate(cav * 2.0 + (1.0 - vBake.x) * 1.5 + (gr.r - 0.6)) * 0.6; diffuseColor.rgb *= 1.0 - tarnish * 0.6; sRough += tarnish * 0.3; }
    if (isK(K_GLAZE) && inside < 0.5) { sRough = max(sRough, 0.7 + (gr.r - 0.5) * 0.2); diffuseColor.rgb *= 0.8; sWorn = 0.45; } // weather takes the polish off marble
    if (isK(K_GLASS)) sRough += smoothstep(0.5, 0.9, we.r) * 0.08 * wx;

    // exposed edges: chipped, rubbed or polished, and slightly rounded
    float aa = max(length(gx / gs) + length(gy / gs), 1e-4);
    if (!round_) {
      vec4 e = max(vEdge - vec4(-offM.x, offM.x, -offM.y, offM.y), 0.0);
      float ed = min(min(e.x, e.y), min(e.z, e.w));
      if (ed < 0.2) {
        float ext = min(vEdge.x + vEdge.y, vEdge.z + vEdge.w);
        float wdt = clamp(ext * 0.08, 0.003, isK(K_STONE) || isK(K_PLASTER) ? 0.04 : 0.014);
        float chip = textureGrad(tGrime, mUV * 2.3, gx / gs * 2.3, gy / gs * 2.3).b;
        float w = uS2.x * smoothstep(0.0, 0.3, (1.0 - ed / (wdt * (0.6 + neglect))) - (1.0 - chip) * 1.1 + (crest - 0.5) * 0.3);
        w *= 0.45 + 0.55 * saturate(neglect * 1.5);
        if (uS2.y < 0.5) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.03, w * 0.7); sRough = mix(sRough, min(1.0, sRough + 0.15), w); }
        else if (uS2.y < 1.5) { diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.6 + 0.02, vec3(0.26, 0.17, 0.09), 0.5) * (0.8 + 0.4 * chip), w * 0.7); sRough = mix(sRough, 0.7, w); sCoat *= 1.0 - w; }
        else if (uS2.y < 2.5) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.56, 0.55), w * 0.85); sMetal = mix(sMetal, 1.0, w); sRough = mix(sRough, 0.35, w); sCoat *= 1.0 - w; }
        else if (uS2.y < 3.5) { diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.25, vec3(1.0)), w); sRough = mix(sRough, 0.15, w); }
        else { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + 0.04, w * 0.5); }
        if (clips) { // round the arris
          float bw = clamp(ext * 0.08, 0.003, 0.015);
          vec4 b = 1.0 - smoothstep(vec4(0.0), vec4(bw), e);
          sBevel = (sT * (b.y - b.x) + sB * (b.w - b.z)) * 0.9 * saturate(bw * 2.0 / aa);
        }
      }
      if (uF.z > 0.5) { // joints between panels on broad faces
      { vec2 ext = vec2(vEdge.x + vEdge.y, vEdge.z + vEdge.w);
        if (ext.x < 150.0 && ext.y < 150.0 && ext.x > uS3.x * 1.3 && ext.y > uS3.y * 1.3) {
          vec2 cnt = max(floor(ext / uS3.xy + 0.5), 1.0); vec2 cell = ext / cnt; vec2 q = (vec2(vEdge.x, vEdge.z) + offM) / cell;
          if (isK(K_STONE)) q.x += 0.5 * mod(floor(q.y), 2.0);
          vec2 f = (fract(q + 0.5) - 0.5) * cell; vec2 inner = step(0.5, q) * step(q, cnt - 0.5);
          if (isK(K_STONE)) inner.x = 1.0;
          float sw = isK(K_STONE) ? 0.006 : 0.0025;
          vec2 g = (1.0 - smoothstep(vec2(sw), vec2(sw + aa), abs(f))) * inner * saturate(sw * 3.0 / aa + 0.3);
          float seam = max(g.x, g.y);
          diffuseColor.rgb *= 1.0 - 0.6 * seam; sAO *= 1.0 - 0.6 * seam; sRough = mix(sRough, 0.9, seam);
          sMap -= sign(f) * g * 0.8;
          float id = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
          diffuseColor.rgb *= 0.95 + 0.1 * id;
        } } }
    }
    if (uF.w > 1.5) { // always wet: broad pools over the soaked grain of the map
    sPud = max(puddleAt(uNoise, vWPos.xz, 1.0), 1.0 - smoothstep(0.08, 0.2, sRough)) * up;
    diffuseColor.rgb *= 1.0 - 0.3 * sPud; sRough = mix(sRough, 0.05, sPud); sMap *= 1.0 - sPud; }
    else if (uWet > 0.0 && uF.w > 0.5) {
    sPud = puddleAt(uNoise, vWPos.xz, uWet) * up; float w = max(sPud, uWet * 0.75 * up);
    diffuseColor.rgb *= 1.0 - 0.5 * w; sRough = mix(sRough, 0.05, min(1.0, sPud * 0.95 + w * (0.55 + 0.3 * (gr.r - 0.5)))); sMap *= 1.0 - sPud; }
    else if (uWet > 0.0) { float w = uWet * (0.35 + 0.5 * up + 0.3 * streak) * (1.0 - sMetal); w = min(w, 1.0); diffuseColor.rgb *= 1.0 - 0.35 * w; sRough = mix(sRough, 0.25, w * 0.7); }
    ${matQuality.level >= 2 ? 'if (uRain > 0.0 && sPud > 0.1 && sDist < 18.0) sMap += ripple(vWPos.xz, uTime) * 0.25 * uRain * sPud * (1.0 - smoothstep(8.0, 18.0, sDist));' : ''}
    // keep reflectance within what real matter returns
    float lmax = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    if (lmax > 0.7 && sMetal < 0.5) diffuseColor.rgb *= (0.7 + 0.2 * (1.0 - exp(-(lmax - 0.7) / 0.2))) / lmax;
  }`;
}

function surfShadow(o) {
  const T = tier();
  if (!o.pom || !T.shadow) return '';
  return `if (D > 0.004 && !round_) { // relief shadows itself
    vec3 L = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz); float cl = dot(L, sN);
    if (cl > 0.02) { vec2 sl = vec2(dot(L, sT), dot(L, sB)) / max(cl, 0.15); float occ = 0.0; float st = hitD / ${T.shadow.toFixed(1)};
      for (int i = 1; i <= ${T.shadow}; i++) { float r = st * float(i);
        float h = (1.0 - textureGrad(tH, uv + sl * r * gs, gx, gy).r) * D;
        occ = max(occ, ((hitD - r) - h) / D * (1.0 - float(i) / ${(T.shadow + 2).toFixed(1)})); }
      gShadow = 1.0 - saturate(occ * 6.0) * 0.85; } }`;
}

// Sizes at which the maps of a surface are kept. Below the high tier the full size goes only to what fills the view.
const BROAD = new Set(['ground', 'tar', 'stone', 'floor', 'roof', 'thatch']);
export const colorSize = S => (matQuality.level === 2 && !BROAD.has(S.kind) && S.tex !== 'parquet' && S.tex !== 'panel' && !S.sharp ? 512 : tier().max);
export const reliefSize = S => tier().nmax / (S.depth < 0.008 && !S.metalMap && matQuality.level < 3 ? 2 : 1);

export function surface(name, { bake = true } = {}) {
  return using(`m:${name}:${bake}:${matQuality.level}`, async () => {
    const S = SURF[name] || SURF.matte, T = tier(), simple = matQuality.level === 0;
    if (S.clear) return S.clear === 2 ? carGlass() : clearGlass();
    if (S.lit || S.beacon) return sign(S);
    if (S.unlit || S.pane || S.lamp) { const m = await emitter(name, S); return draws(m, m.map, m.normalMap, m.userData.hgt); }
    const decal = S.kind === 'decal', big = S.tex === 'scan' || S.tex === 'paintings' || S.atlas || decal ? 2 : 1;
    const rep = { repeat: !decal && S.tex !== 'scan' && !S.atlas };
    const [map, nor, hgt] = await Promise.all([tex(`tex/${S.tex}.webp`, { ...rep, max: big > 1 ? T.max * big : colorSize(S) }),
      simple ? null : tex(`tex/${S.tex}_n.webp`, { ...rep, srgb: false, max: T.nmax * big }),
      simple ? null : tex(`tex/${S.tex}_h.webp`, { ...rep, srgb: false, max: reliefSize(S) * big })]);
    const avg = S.avg || META.tex[S.tex] || [0.5, 0.5, 0.5];
    const extra = decal ? { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 } : {};
    if (simple) {
      const m = draws(new THREE.MeshLambertMaterial({ map: S.plain ? null : map, vertexColors: true, ...extra }), map);
      if (decal) return extend(patch(m, { key: 'decal', bake }), s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.a *= vColor.r;'); });
      return patch(m, { bake, vol: true });
    }
    const [imp, wx, wear, wk] = KINDS[S.kind];
    const rich = matQuality.level >= 2;
    const P = { map, normalMap: nor, vertexColors: true, metalness: S.metal, roughness: 1, ...extra };
    let m;
    if (rich && (S.coat || S.sheen)) m = new THREE.MeshPhysicalMaterial({ ...P, ...(S.coat ? { clearcoat: S.coat, clearcoatRoughness: S.lacquer ? 0.07 : 0.08 } : { sheen: S.sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.5, 0.5, 0.5) }) });
    else m = new THREE.MeshStandardMaterial(P);
    draws(m, map, nor, hgt);
    const o = { decal, pom: T.steps > 0 && S.depth >= (matQuality.level === 1 ? 0.02 : matQuality.level === 2 ? 0.008 : 0.002),
      clip: !!S.clip, lacquer: !!S.lacquer };
    const sss = S.sss || 0, dull = S.kind === 'cloth' || S.kind === 'ground' || S.kind === 'thatch' || decal;
    if (sss) m.defines = { ...m.defines, SSS: '' };
    const street = rich && !decal && (S.coat || S.metal || S.metalMap || S.atlas || ['glass', 'glaze', 'tile', 'car', 'coach', 'polish', 'laminate', 'paint'].includes(S.kind));
    if (street) m.defines = { ...m.defines, STREET: '' };
    const scale = S.plain ? 1 / S.tile : 1;
    const uniforms = { tH: U(hgt), uAvg: U(new THREE.Vector3(...avg)),
      uS0: U(new THREE.Vector4(S.depth, S.bump, S.rough || 0, S.vary || 0)), uS1: U(new THREE.Vector4(S.tone || 0, S.tile, imp, wx)),
      uS2: U(new THREE.Vector4(wear, wk, sss * (S.kind === 'soft' ? 0.8 : S.kind === 'cloth' ? 0.5 : 0.15), S.f0 || 0.04)),
      uS3: U(new THREE.Vector4(S.seams?.[0] || 1, S.seams?.[1] || 1, ['', 'stone', 'plaster', 'metal', 'gilt', 'glass', 'car', 'bark', 'glaze', 'turf'].indexOf(S.lacquer ? 'car' : S.kind), scale)),
      uK: U(new THREE.Vector4(S.plain ? 1 : 0, S.metalMap ? 1 : 0, S.depth > 0.01 ? 1 : 0.3, dull ? 0.6 : 1)),
      uF: U(new THREE.Vector4(OUTDOOR.has(S.kind) ? 1 : 0, ['stone', 'roof', 'bark', 'plaster'].includes(S.kind) || name === 'thatch' ? 1 : 0, S.seams ? 1 : 0, S.wet || (WET.has(name) ? 1 : 0))),
      uRimK: U(new THREE.Vector2(['cloth', 'bark', 'thatch'].includes(S.kind) ? 1 : 0, sss)) };
    const key = `${S.lacquer ? 'l' : ''}${decal ? 'd' : ''}${o.pom ? 'p' : ''}${o.pom && o.clip ? 'c' : ''}${sss ? 's' : ''}${street ? 'r' : ''}`;
    patch(m, { key, bake, vol: true, uniforms,
      vhead: 'attribute vec4 edge; varying vec4 vEdge;', vert: 'vEdge = edge;', fhead: SURF_PARS + 'uniform vec2 uRimK;',
      pre: 'gAO *= mix(1.0, sAO, uK.z > 0.5 ? 0.6 : 0.4);',
      light: `// a little light wraps the outline of things standing against the sky
      if (uRimK.x > 0.0) { float fr = pow(1.0 - saturate(dot(normal, geometryViewDir)), 4.0); reflectedLight.indirectDiffuse += uRimL * fr * (diffuseColor.rgb + 0.05) * gAO; }` });
    return extend(m, s => {
      let f = s.fragmentShader;
      f = f.replace('#include <map_fragment>', `vec3 sBevel = vec3(0.0); float sCoat = 1.0; float sPud = 0.0; float sWorn = 1.0;\n${surfMain(o)}\n${surfAge(o)}`)
        .replace('#include <color_fragment>', '')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(sRough, 0.04, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
        .replace('#include <normal_fragment_maps>', `{ vec3 mapN = vec3(sMap, sqrt(max(0.05, 1.0 - dot(sMap, sMap))));
          normal = normalize(sT * mapN.x + sB * mapN.y + sN * mapN.z + sBevel); }`)
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          if (uS2.w > 0.05) material.specularColor = vec3(uS2.w);
          material.specularColor *= uK.w * sWorn; material.specularF90 *= uK.w * sWorn;
          material.specularColorBlended = mix(material.specularColor, material.diffuseColor * uK.w * sWorn, material.metalness);
          #ifdef USE_CLEARCOAT
          material.clearcoat *= sCoat;
          #endif
          #ifdef USE_SHEEN
          material.sheenColor = (diffuseColor.rgb * 1.5 + 0.04) * sheenColor * 2.0;
          #endif
          ${sss ? 'gSSS = vec3(0.5, 0.3, 0.18) * uRimK.y; gTrans = uS2.z;' : ''}
          ${surfShadow(o)}`)
        .replace('#include <lights_fragment_begin>', LIGHTS_BEGIN());
      s.fragmentShader = f;
    });
  });
}

// Lamps and lit windows. By day a window is dark glass that mirrors its surroundings.
async function emitter(name, o) {
  const simple = matQuality.level === 0;
  const map = o.tex ? await tex(`tex/${o.tex}.webp`, { repeat: true, max: tier().max }) : null;
  const u = o.pane ? lampU.uPane : o.lamp ? lampU.uLamp : { value: o.emit };
  if (simple || name === 'glow' || name === 'pane') {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, map });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, fogU, { uE: u });
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform ${o.pane ? 'vec3' : 'float'} uE;`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${o.lamp ? 'diffuseColor.rgb = mix(vec3(0.02,0.025,0.03), diffuseColor.rgb * 1.6, uE);' : name === 'glass' ? 'diffuseColor.rgb *= uE * 1.3 + 0.04;' : 'diffuseColor.rgb *= uE;'}`);
    };
    m.customProgramCacheKey = () => 'e' + name;
    return m;
  }
  const [nor, hgt] = o.tex ? await Promise.all(['n', 'h'].map(k => tex(`tex/${o.tex}_${k}.webp`, { srgb: false, repeat: true, max: tier().nmax }))) : [null, null];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nor, roughness: 0.08, metalness: 0 });
  m.userData.hgt = hgt;
  patch(m, { key: 'em' + name, vol: true, uniforms: { uE: u, tH: U(hgt) }, fhead: `uniform ${o.pane ? 'vec3' : 'float'} uE; uniform sampler2D tH, tGrime;`, pre: 'gE *= 0.5;' });
  return extend(m, s => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 eC = diffuseColor.rgb; ${o.tex ? 'vec3 eH = texture2D(tH, vMapUv).rgb; vec3 eN = texture2D(normalMap, vMapUv).rgb;' : 'vec3 eH = vec3(0.5, 1.0, 0.0); vec3 eN = vec3(0.5, 0.5, 0.1 + texture2D(tGrime, vWPos.xy * 0.7 + vWPos.z * 0.3).r * 0.15);'}
      ${o.lamp ? 'totalEmissiveRadiance = eC * 1.6 * uE; diffuseColor.rgb = vec3(0.02, 0.025, 0.03);'
        : o.tex ? 'totalEmissiveRadiance = eC * (uE * 1.3 + 0.04) * (1.0 - eH.b); diffuseColor.rgb = eC * 0.25 + eH.b * 0.05;'
        : 'totalEmissiveRadiance = eC * uE * 0.3; diffuseColor.rgb = eC * 0.22;'}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = eN.b;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = eH.b;')
      .replace('#include <normal_fragment_maps>', o.tex ? '{ vec3 mapN; mapN.xy = eN.xy * 2.0 - 1.0; mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }' : '');
  });
}

// Back-lit print (screens, destination blinds, taxi signs) and the flashing blue lamps of emergency vehicles.
async function sign(o) {
  if (o.beacon) {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, fogU, { uT: G.uTime });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSide;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSide = step(0.0, position.x);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying float vSide;')
        .replace('#include <color_fragment>', `#include <color_fragment>
        float ph = fract(uT * 1.3 + vSide * 0.5); float on = step(ph, 0.1) + step(0.18, ph) * step(ph, 0.28);
        diffuseColor.rgb *= 0.25 + ${o.emit.toFixed(1)} * on;`);
    };
    m.customProgramCacheKey = () => 'beacon';
    return m;
  }
  const map = await tex(`tex/${o.tex}.webp`, { repeat: false, max: tier().max * 2 });
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, map, color: new THREE.Color(o.emit, o.emit, o.emit) });
  return draws(linkFog(m), map);
}

// Clear glass: what lies behind shows through, dimmed by whatever the surface reflects.
export function clearGlass(tint = 0x0a0c0c, body = 0.06) {
  if (matQuality.level === 0) return new THREE.MeshBasicMaterial({ color: 0x8899aa, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  patch(m, { key: 'clear' + body, bake: false, vol: true, fhead: 'uniform sampler2D tGrime;' });
  return extend(m, s => {
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'vec3 cg = texture2D(tGrime, (vWPos.xy + vWPos.zy) * 0.9).rgb; float roughnessFactor = 0.04 + smoothstep(0.5, 1.0, cg.r) * 0.12 + cg.g * 0.1;')
      .replace('#include <opaque_fragment>', `{ float F = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
        gl_FragColor = vec4(totalSpecular + totalDiffuse, clamp(F + ${body.toFixed(2)}, 0.0, 1.0)); }`)
      .replace('#include <fog_fragment>', '');
  });
}

// Car glazing: tinted, seen from outside only, and mirroring the street.
export function carGlass() {
  if (matQuality.level === 0) return new THREE.MeshBasicMaterial({ color: 0x101418 });
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  if (matQuality.level >= 2) m.defines = { ...m.defines, STREET: '' };
  patch(m, { key: 'carglass', bake: false, vol: true });
  return extend(m, s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{ float F = 0.06 + 0.94 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
        float body = gl_FrontFacing ? 0.58 : 0.3;
        gl_FragColor = vec4(min(totalSpecular, vec3(16.0)) * (gl_FrontFacing ? 1.25 : 0.3) + vec3(0.004, 0.006, 0.006), clamp(body + F * (1.0 - body), 0.0, 1.0)); }`)
      .replace('#include <fog_fragment>', '');
  });
}

export function fabric(name) {
  const t = { tweed: 'tweed', wool: 'wool', fleece: 'fleece', linen: 'linen', knit: 'knit' }[name] || 'tweed';
  return using(`f:${t}:${matQuality.level}`, async () => {
    const T = tier(), o = { srgb: false, repeat: true, max: T.nmax };
    const [map, normal, height] = await Promise.all([tex(`tex/${t}.webp`, { repeat: true, max: colorSize({ tex: t }) }), matQuality.level ? tex(`tex/${t}_n.webp`, o) : null, matQuality.level ? tex(`tex/${t}_h.webp`, o) : null]);
    return draws({ map, normal, height, avg: META.tex[t][1], gain: t === 'wool' ? 0.6 / META.tex[t][1] : Math.min(2.6, 0.85 / META.tex[t][1]) }, map, normal, height);
  });
}
export const avgColor = n => SURF[n]?.avg || META.tex[SURF[n]?.tex] || [0.5, 0.5, 0.5];

// A pothole holding rainwater: broken tarmac round a dark, still pool.
export function pothole() {
  const m = new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 0.3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  patch(m, { key: 'pothole', bake: false, vhead: 'varying vec2 vQ;', vert: 'vQ = position.xz;', fhead: 'varying vec2 vQ;' });
  return extend(m, s => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `vec3 pn = texture2D(uNoise, vQ * 0.35 + 0.2).rgb; float pr = length(vQ) + (pn.r - 0.5) * 0.5;
      float pool = 1.0 - smoothstep(0.55, 0.62, pr); diffuseColor.a = (1.0 - smoothstep(0.75, 0.95, pr)) * 0.92; diffuseColor.rgb = mix(vec3(0.03, 0.027, 0.024) * (0.5 + pn.g), vec3(0.012, 0.011, 0.01), pool);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.7, 0.05, pool);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(pn.g - 0.5, 0.0, pn.b - 0.5) * (1.0 - pool) * 1.5);');
  });
}

// Paper targets stay legible in shade: lit like any card, with a lift of their own.
export function targetCard() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  return patch(m, { key: 'card', bake: false, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.9;' });
}
