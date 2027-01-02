// Lighting shared by every lit surface: bounce, rim, subsurface scattering and the scene's weathering.
import * as THREE from './three.js';
import { CASCADE, CLOUDS, cascadeShader } from './cascades.js';

const U = v => ({ value: v });
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;
export const NO_PROBES = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1); NO_PROBES.type = THREE.HalfFloatType; NO_PROBES.needsUpdate = true;
export const HOLES = 8;

export const LIGHT = {
  ...CASCADE,
  uSunW: U(new THREE.Vector3(0, 1, 0)),
  uBounce: U(new THREE.Color(0, 0, 0)), uFill: U(new THREE.Color(0, 0, 0)), uFillW: U(new THREE.Vector3(0, 0, 1)),
  uRimC: U(new THREE.Color(0.3, 0.3, 0.3)),
  // weathering of the current place: x grime, y dust on top, z growth, w age
  uAge: U(new THREE.Vector4(0.5, 0.3, 0, 0.5)), uGrimeC: U(new THREE.Color(0.2, 0.16, 0.12)), uDustC: U(new THREE.Color(0.5, 0.45, 0.38)), uGrowC: U(new THREE.Color(0.12, 0.16, 0.05)),
  // top-down field over the play area: rgb spilled bounce light, a contact occlusion
  tField: U(blank), uField: U(new THREE.Vector4(0, 0, 0, 0)),
  // a soft key from beside the camera that keeps faces readable in conversation
  uKeyC: U(new THREE.Color(0, 0, 0)),
  // distance within which foliage is cleared from the view
  uClear: U(0),
  // how far enclosing rock shuts out the sky from reflections
  uShut: U(0),
  // interior shell for corner occlusion: half x, height, half z, strength
  uRoom: U(new THREE.Vector4(0, 0, 0, 0)),
  // traced light: three slabs of first-order harmonics, one per colour
  tProbe: U(NO_PROBES), uProbeLo: U(new THREE.Vector3()), uProbeK: U(new THREE.Vector3(1, 1, 1)),
  // x, y, z probes along each axis; w: 0 off, 1 replaces the ambient light, 2 shapes it outdoors
  uProbeN: U(new THREE.Vector4(1, 1, 1, 0)),
  // x gain, y how far to look off the surface, z share of the old ambient kept, w mean brightness of the field
  uProbeG: U(new THREE.Vector4(1, 0.5, 0, 1)),
  // sunlight let in through openings: axis (0 x, 1 z), plane, leak, number of openings (-1 off)
  uMask: U(new THREE.Vector4(0, 0, 1, -1)), uHole: U(Array.from({ length: HOLES }, () => new THREE.Vector4())), uBars: U(new THREE.Vector4(1, 1, 0, 0)),
  // the box a captured reflection is projected onto: centre and half size; w of uReflC is its strength
  uBodyK: U(1),
  // advances each frame under temporal antialiasing, so that dithering averages out
  uTaaPhase: U(0),
  // outdoors: what an unobstructed probe would gather, as mean and upward slope per colour
  uOpenA: U(new THREE.Vector3(1, 1, 1)), uOpenB: U(new THREE.Vector3()),
  uReflC: U(new THREE.Vector4()), uReflLo: U(new THREE.Vector3()), uReflHi: U(new THREE.Vector3()),
};

/** How much sunlight the walls of a room let through to a point. */
export const MASK = `
uniform vec4 uMask, uBars; uniform vec4 uHole[${HOLES}];
float sunThrough(vec3 w, vec3 d, float soft){
  if (uMask.w < 0.0) return 1.0;
  float p = uMask.x < 0.5 ? w.x : w.z, t = (uMask.y - p)/(uMask.x < 0.5 ? d.x : d.z);
  if (t < -0.6) return 1.0;
  vec3 h = w + d*t; vec2 q = vec2(uMask.x < 0.5 ? h.z : h.x, h.y);
  float pen = soft + max(t, 0.0)*0.012, v = 0.0;
  for (int i = 0; i < ${HOLES}; i++) {
    if (float(i) >= uMask.w) break;
    vec4 o = uHole[i]; vec2 l = q - o.xy, e = o.zw - abs(l);
    if (min(e.x, e.y) < -pen) continue;
    float a = uBars.z > 0.5 ? smoothstep(-pen, pen, (1.0 - length(l/o.zw))*o.z) : smoothstep(-pen, pen, min(e.x, e.y));
    // mullions and transoms
    vec2 g = (l/o.zw*0.5 + 0.5)*(uBars.xy + 1.0), f = abs(fract(g + 0.5) - 0.5)/(uBars.xy + 1.0)*o.zw*2.0;
    float bar = (g.x > 0.5 && g.x < uBars.x + 0.5 ? 1.0 - smoothstep(0.03 - pen*0.5, 0.03 + pen, f.x) : 0.0);
    bar = max(bar, g.y > 0.5 && g.y < uBars.y + 0.5 ? 1.0 - smoothstep(0.025 - pen*0.5, 0.025 + pen, f.y) : 0.0);
    v = max(v, a*(1.0 - bar*0.85*clamp(0.08/(pen + 0.04), 0.0, 1.0)));
  }
  return mix(uMask.z, 1.0, v);
}`;

export const LIGHT_PARS = `
uniform vec3 uSunW, uBounce, uFill, uFillW, uRimC, uGrimeC, uDustC, uGrowC;
uniform float uShut, uTaaPhase; uniform vec4 uAge, uField, uRoom; uniform sampler2D tField;
vec3 gScatter = vec3(0.0); float gThrough = 0.0; float gSunVis = 1.0;
uniform highp sampler3D tProbe; uniform vec3 uProbeLo, uProbeK; uniform vec4 uProbeN, uProbeG, uReflC; uniform vec3 uReflLo, uReflHi; uniform float uBodyK; uniform vec3 uOpenA, uOpenB;
vec3 gWP = vec3(0.0); float gProbe = 0.0; vec3 gAmb = vec3(0.0); vec3 gRatio = vec3(1.0);
${MASK}
${CLOUDS}
// Irradiance arriving at w on a surface facing n, and how much of the field applies there.
vec3 probeAt(vec3 w, vec3 n){
  vec3 q = (w + n*uProbeG.y - uProbeLo)*uProbeK;
  vec3 e = min(q, 1.0 - q);
  gProbe = uProbeN.w > 1.5 ? smoothstep(0.0, 0.1, min(e.x, e.z))*(1.0 - smoothstep(0.0, 0.6, -e.y)) : (min(min(e.x, e.z), e.y) > -0.08 ? 1.0 : 0.0);
  if (gProbe <= 0.0) return vec3(0.0);
  vec3 h = 0.5/uProbeN.xyz; q = clamp(q, h, 1.0 - h); q.z /= 3.0;
  vec4 r = texture(tProbe, q), g = texture(tProbe, q + vec3(0.0, 0.0, 1.0/3.0)), b = texture(tProbe, q + vec3(0.0, 0.0, 2.0/3.0));
  gAmb = vec3(r.x, g.x, b.x)*uProbeG.x;
  return max(vec3(r.x + dot(r.yzw, n), g.x + dot(g.yzw, n), b.x + dot(b.yzw, n)), 0.0)*uProbeG.x;
}
vec4 fieldAt(vec3 w){ vec2 f = (w.xz - uField.xy)*uField.z + 0.5; return (uField.w > 0.0 && f.x > 0.0 && f.y > 0.0 && f.x < 1.0 && f.y < 1.0) ? textureLod(tField, f, 0.0) : vec4(0.0); }
`;

// Wraps three's direct light so that light bleeds past the terminator and shines through thin parts.
const SCATTER = `
void RE_Direct_Scatter(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight out_) {
  RE_Direct_Physical(L, P, N, V, CN, m, out_);
  float nl = dot(N, L.direction);
  vec3 wrap = clamp((vec3(nl) + gScatter) / (1.0 + gScatter), 0.0, 1.0);
  wrap = wrap*wrap*(3.0 - 2.0*wrap)*0.5 + wrap*0.5;
  vec3 bleed = max(wrap - clamp(nl, 0.0, 1.0), 0.0);
  vec3 H = normalize(L.direction + N*0.4);
  float back = pow(clamp(dot(V, -H), 0.0, 1.0), 4.0)*gThrough + clamp(-nl, 0.0, 1.0)*gThrough*0.35;
  out_.directDiffuse += L.color*m.diffuseContribution*RECIPROCAL_PI*(bleed + back*min(gScatter*2.0, vec3(1.0)));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Scatter
`;

// Reflections captured inside a room are projected onto its walls.
const ENV = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', `reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			if ( uReflC.w > 0.0 && gProbe > 0.0 ) {
				vec3 o = clamp( gWP, uReflLo + 0.05, uReflHi - 0.05 ), rd = reflectVec + vec3( 1e-5 );
				vec3 far = max( ( uReflHi - o )/rd, ( uReflLo - o )/rd ); float t = max( min( min( far.x, far.y ), far.z ), 0.0 );
				reflectVec = normalize( mix( normalize( o + rd*t - uReflC.xyz ), reflectVec, roughness*roughness*0.5 ) );
			}`);

/** Adds scattering, relief self-shadowing, window light and room reflections to a standard material's fragment shader. */
export function litShader(fs, scatter) {
  if (scatter) fs = fs.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SCATTER);
  fs = fs.replace('#include <envmap_physical_pars_fragment>', ENV);
  const begin = THREE.ShaderChunk.lights_fragment_begin
    .replace('vec3 geometryPosition = - vViewPosition;', 'vec3 geometryPosition = - vViewPosition;\ngWP = cameraPosition + geometryPosition*mat3(viewMatrix);')
    .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSunVis*sunThrough(gWP, uSunW, 0.02)*cloudOver(gWP);');
  return cascadeShader(fs.replace('#include <lights_fragment_begin>', begin));
}

/** Indirect light, to follow lights_fragment_maps. Needs wN (world normal), wP (world position) and fld. */
export const BOUNCE = `
if (uProbeN.w > 0.5) {
  vec3 tr = probeAt(wP, wN);
  if (uProbeN.w < 1.5) {
    irradiance = mix(irradiance, tr + irradiance*uProbeG.z, gProbe);
    // reflections dim where less light reaches than at the place they were captured from
    float here = dot(gAmb, vec3(0.3, 0.6, 0.1))/max(uProbeG.w, 1e-3);
    radiance *= mix(1.0, uReflC.w > 0.0 ? clamp(0.35 + 0.65*here, 0.3, 1.4) : 0.0, gProbe);
    if (uReflC.w <= 0.0) radiance += tr*RECIPROCAL_PI*gProbe;
  } else gRatio = tr;
}
if (uProbeN.w < 0.5 || uProbeN.w > 1.5 || gProbe < 1.0) { float down = clamp(0.55 - 0.6*wN.y, 0.0, 1.0), keep = uProbeN.w > 1.5 ? 1.0 : 1.0 - gProbe;
  float nearG = 1.0 - smoothstep(0.0, 9.0, wP.y)*0.6;
  irradiance += keep*uBounce*down*nearG;
  irradiance += keep*uFill*clamp(dot(wN, uFillW)*0.6 + 0.4, 0.0, 1.0);
  irradiance += keep*fld.rgb*(1.0 - smoothstep(0.5, 6.0, wP.y))*(0.65 - 0.35*wN.y)*uField.w*(1.0 - gProbe*0.7); }
if (uProbeN.w > 1.5 && gProbe > 0.0) {
  // outdoors the field says how this spot compares with open ground
  vec3 ref = max(uOpenA + uOpenB*wN.y, uOpenA*0.4);
  vec3 ratio = gRatio/ref; float rl = dot(ratio, vec3(0.3, 0.6, 0.1));
  ratio = mix(vec3(rl), ratio, 0.75);
  vec3 shaped = mix(vec3(1.0), clamp(pow(max(ratio, 0.0), vec3(uProbeG.w)), uProbeG.z, 1.6), gProbe);
  // light from lamps beyond what the sky gives is added outright
  vec3 extra = max(gRatio - ref*1.6, 0.0)*gProbe*0.8;
  irradiance = irradiance*shaped + min(extra, vec3(3.0));
  radiance *= mix(1.0, clamp(rl, 0.25, 1.0), gProbe*0.85);
}
`;

/** Fill for faces near the camera, from above and to one side of the lens. */
export const KEY = `
if (uKeyC.r > 0.0) { float kd = clamp(dot(normal, normalize(vec3(-0.55, 0.45, 0.7)))*0.7 + 0.3, 0.0, 1.0);
  reflectedLight.directDiffuse += uKeyC*material.diffuseContribution*kd*kd*(1.0 - smoothstep(4.0, 9.0, vViewPosition.z)); }
`;

/** Rim light from behind the subject, opposite the camera and off to one side. */
export const rim = k => `
{ vec3 rv = normalize(vViewPosition); float fr = 1.0 - clamp(dot(normal, rv), 0.0, 1.0);
  vec3 rd = normalize(vec3(0.55, 0.6, -0.6)); float side = 0.35 + 0.65*clamp(dot(nonPerturbedNormal, rd) + 0.3, 0.0, 1.0) + 0.3*clamp(-nonPerturbedNormal.x, 0.0, 1.0);
  float rr = smoothstep(0.5, 1.0, fr)*side;
  reflectedLight.directDiffuse += uRimC*rr*${k.toFixed(2)}*(0.25 + material.diffuseContribution*1.5); }
`;
