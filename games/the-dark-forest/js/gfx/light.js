// The light that fills a place: a grid of probes holding the irradiance arriving from every side,
// how much of the key light reaches each point, and how open it is. Every lit material in the scene
// reads it through three's light probe plumbing, so custom materials need do nothing to receive it.
//
// Irradiance is in three's units: a white surface returns irradiance / PI.
// E(n) = max(0, c0 + cx*n.x + cy*n.y + cz*n.z).
import * as THREE from './three.js';

// Per probe: c0 (3), cx (3), cy (3), cz (3), sun, open, lamp, spare.
export const STRIDE = 16;

const PARS = `
#ifndef FAR_SUN
#define FAR_SUN
float gFarSun = 1.;
#endif
float gFieldW = 0.; float gFieldSun = 1.; float gFieldOpen = 1.; float gFieldLamp = 1.;
vec3 gFieldC = vec3(0.); vec3 gFieldX = vec3(0.); vec3 gFieldY = vec3(0.); vec3 gFieldZ = vec3(0.);
vec3 gFieldP = vec3(0.); vec4 gFieldA = vec4(0.); vec4 gFieldB = vec4(0.); vec4 gFieldD = vec4(0.);
vec3 fieldE(vec3 n){ return max(gFieldC + gFieldX*n.x + gFieldY*n.y + gFieldZ*n.z, vec3(0.)); }
#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
uniform float probesIntensity[ NUM_LIGHT_PROBE_GRIDS ];
void fieldRead(vec3 p, vec3 n){
  float k = probesIntensity[0];
  if (k <= 0.) return;
  vec3 res = probesResolution[0], lo = probesMin[0], span = probesMax[0] - lo, cell = span / res;
  vec3 q = p + n * cell * .6;
  vec3 t = (q - lo) / span;
  int hz = int(res.z) * 4;
  gFieldA = texelFetch(probesSH[0], ivec3(0, 0, hz), 0);
  gFieldB = texelFetch(probesSH[0], ivec3(1, 0, hz), 0);
  gFieldD = texelFetch(probesSH[0], ivec3(2, 0, hz), 0);
  vec3 out3 = max(max(-t, t - 1.), 0.) * span;
  if (gFieldA.y < 0.) out3.y = 0.; // a ground-hugging field has no ceiling
  float edge = gFieldA.y != 0. ? 1. - smoothstep(0., abs(gFieldA.y), length(out3)) : 1.;
  gFieldW = k * edge;
  if (gFieldW <= 0.) return;
  vec3 uvw = clamp(t, .5 / res, 1. - .5 / res);
  float D = res.z * 4. + 1., z = uvw.z * res.z;
  vec4 s0 = textureLod(probesSH[0], vec3(uvw.xy, z / D), 0.);
  vec4 s1 = textureLod(probesSH[0], vec3(uvw.xy, (z + res.z) / D), 0.);
  vec4 s2 = textureLod(probesSH[0], vec3(uvw.xy, (z + res.z*2.) / D), 0.);
  vec4 s3 = textureLod(probesSH[0], vec3(uvw.xy, (z + res.z*3.) / D), 0.);
  gFieldC = s0.rgb * gFieldA.x; gFieldX = s1.rgb * gFieldA.x; gFieldY = s2.rgb * gFieldA.x; gFieldZ = s3.rgb * gFieldA.x;
  gFieldSun = mix(1., s0.a, gFieldW * max(gFieldA.z, 0.)); gFarSun = gFieldA.z < 0. ? mix(1., s0.a, gFieldW * -gFieldA.z) : 1.; gFieldOpen = mix(1., s1.a, gFieldW); gFieldLamp = mix(1., s2.a, gFieldW * gFieldA.w);
  gFieldP = p;
}
#endif
`;

const BEGIN = `
#if NUM_LIGHT_PROBE_GRIDS > 0 && !defined( NO_FIELD )
{
  vec3 fP = ((vec4(-vViewPosition, 1.) - viewMatrix[3]) * viewMatrix).xyz;
  vec3 fN = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix);
  fieldRead(fP, fN);
}
#endif
`;

// After the environment has been gathered: the field takes over the diffuse share and scales reflections.
const APPLY = `
#if NUM_LIGHT_PROBE_GRIDS > 0 && defined( RE_IndirectDiffuse ) && !defined( NO_FIELD )
if (gFieldW > 0.) {
  vec3 fN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
  vec3 fE = fieldE(fN);
  #ifdef FIELD_OWN
  fE = gOwnE;
  #endif
  irradiance = mix(irradiance, fE, gFieldW);
  #if defined( RE_IndirectSpecular )
  vec3 fR = transformNormalByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  vec3 fS = fieldE(fR) * RECIPROCAL_PI;
  float fL = dot(fS, vec3(.3, .6, .1)), rL = dot(radiance, vec3(.3, .6, .1));
  float fK = clamp(fL / max(gFieldB.w, 1e-4), .08, 2.5);
  vec3 fRef = radiance * fK;
  #ifdef STANDARD
  fRef = mix(fRef, fS, smoothstep(.35, .9, material.roughness) * .8);
  #endif
  radiance = mix(radiance, fRef, gFieldW);
  clearcoatRadiance = mix(clearcoatRadiance, clearcoatRadiance * fK, gFieldW);
  #endif
}
#endif
`;

// Reflections in a room come from its walls, so the probe is projected onto the room's box.
const BOX = `
#if NUM_LIGHT_PROBE_GRIDS > 0
vec3 fieldBox(vec3 r){
  if (gFieldD.w <= 0. || gFieldW <= 0.) return r;
  vec3 lo = probesMin[0] - gFieldD.xyz, hi = probesMax[0] + gFieldD.xyz;
  vec3 inv = 1. / (r + vec3(equal(r, vec3(0.))) * 1e-5);
  vec3 t1 = (hi - gFieldP) * inv, t0 = (lo - gFieldP) * inv, tm = max(t0, t1);
  float d = max(min(min(tm.x, tm.y), tm.z), 0.);
  return normalize(mix(r, normalize(gFieldP + r * d - gFieldB.xyz), gFieldD.w));
}
#else
vec3 fieldBox(vec3 r){ return r; }
#endif
`;

let installed = false;
export function installField() {
  if (installed) return; installed = true;
  const C = THREE.ShaderChunk;
  C.lightprobes_pars_fragment = '#ifndef FIELD_PARS\n#define FIELD_PARS\n' + PARS + '#endif\n';
  const RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  let b = C.lights_fragment_begin;
  const i0 = b.indexOf('#if NUM_LIGHT_PROBE_GRIDS > 0'), i1 = b.indexOf('#endif', b.indexOf('#pragma unroll_loop_end', b.indexOf('getLightProbeGridIrradiance'))) + 6;
  b = b.slice(0, i0) + b.slice(i1);
  // lamps and the key light answer to what the field says reaches this point
  const parts = b.split(RE);
  // order: point, spot, sun, directional
  const CAST = '#ifdef CAST_LIGHT\ndirectLight.color = castTone(directLight.color, uCast.x);\n#endif\n';
  b = parts[0] + 'directLight.color *= gFieldLamp;\n' + CAST + RE + parts[1] + CAST + RE + parts[2] + 'directLight.color *= gFieldSun;\n' + CAST + RE + parts[3] + 'directLight.color *= gFieldSun;\n' + CAST + RE + parts[4];
  C.lights_fragment_begin = BEGIN + b;
  // light on people is held within what a face can carry, and a little less coloured
  C.lights_pars_begin += `
#ifdef CAST_LIGHT
uniform vec4 uCast; // gain on direct light, gain on ambient light, saturation, ceiling
vec3 castTone(vec3 c, float k){ float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, uCast.z), 0.) * k; l *= k; return l > uCast.w ? c * ((uCast.w + (l - uCast.w) * .25) / l) : c; }
#endif
`;
  C.lights_fragment_end = '#ifdef CAST_LIGHT\nirradiance = castTone(irradiance, uCast.y);\n#if defined( RE_IndirectSpecular )\nradiance *= uCast.y;\n#endif\n#endif\n' + C.lights_fragment_end;
  C.lights_fragment_maps = C.lights_fragment_maps + APPLY;
  C.envmap_physical_pars_fragment = C.lightprobes_pars_fragment + BOX + C.envmap_physical_pars_fragment.replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = fieldBox( transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ) );');
}
installField();

function volume(data, nx, ny, nz) {
  const t = new THREE.Data3DTexture(data, nx, ny, nz * 4 + 1);
  t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// The scene object three looks for. It stays in the scene so that shaders never recompile.
export class Field extends THREE.Light {
  constructor() {
    super(0xffffff, 0);
    this.isLightProbeGrid = true; this.type = 'LightProbeGrid'; this.priority = 0;
    this.resolution = new THREE.Vector3(4, 2, 2); this.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
    this.blank = volume(new Uint16Array(4 * 2 * 9 * 4), 4, 2, 2); this.texture = this.blank; this.grid = null;
  }
  // grid: { n: [nx, ny, nz], lo: [x, y, z], hi: [x, y, z], data: Float32Array(nx*ny*nz*STRIDE) } with x fastest.
  // o: { gain, fade, sun, lamp, probe: [x, y, z], ref, box: [px, py, pz], boxK }
  set(grid, o = {}) {
    if (this.texture !== this.blank) this.texture.dispose();
    this.grid = grid; this.o = o;
    if (!grid) { this.texture = this.blank; this.intensity = 0; this.resolution.set(4, 2, 2); return; }
    const [nx, ny, nz] = grid.n, N = nx * ny * nz, out = new Uint16Array((N * 4 + nx * ny) * 4), h = THREE.DataUtils.toHalfFloat, d = grid.data;
    for (let i = 0; i < N; i++) for (let s = 0; s < 4; s++) {
      const a = i * STRIDE, b = (s * N + i) * 4;
      out[b] = h(d[a + s * 3]); out[b + 1] = h(d[a + s * 3 + 1]); out[b + 2] = h(d[a + s * 3 + 2]); out[b + 3] = h(d[a + 12 + s]);
    }
    const P = [o.gain ?? 1, o.fade ?? 0, o.sun ?? 0, o.lamp ?? 0, ...(o.probe || [0, 0, 0]), o.ref ?? 0.2, ...(o.box || [0, 0, 0]), o.boxK ?? 0];
    P.forEach((v, i) => { out[N * 16 + i] = h(v); });
    this.texture = volume(out, nx, ny, nz);
    this.resolution.set(nx, ny, nz); this.boundingBox.min.fromArray(grid.lo); this.boundingBox.max.fromArray(grid.hi);
    this.intensity = o.k ?? 1;
  }
  // Light at a point, for anything lit on the CPU: { c: [12 floats], sun, open, lamp } or null.
  sample(x, y, z, out = new Float32Array(STRIDE)) {
    const g = this.grid; if (!g || this.intensity <= 0) return null;
    const [nx, ny, nz] = g.n, f = (v, i) => Math.min(g.n[i] - 1.001, Math.max(0, (v - g.lo[i]) / (g.hi[i] - g.lo[i]) * g.n[i] - 0.5));
    const fx = f(x, 0), fy = f(y, 1), fz = f(z, 2), ix = fx | 0, iy = fy | 0, iz = fz | 0, u = fx - ix, v = fy - iy, w = fz - iz, gain = this.o.gain ?? 1;
    out.fill(0);
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, e = c >> 2, k = (a ? u : 1 - u) * (b ? v : 1 - v) * (e ? w : 1 - w), o = ((iz + e) * ny * nx + (iy + b) * nx + ix + a) * STRIDE;
      for (let j = 0; j < STRIDE; j++) out[j] += g.data[o + j] * k;
    }
    for (let j = 0; j < 12; j++) out[j] *= gain;
    return out;
  }
}

// An offline bake: a pack with { n, lo, hi, range } and `d`, 16 bytes a probe.
// c0 is stored as sqrt(v / range); the linear terms as (v / c0 / 2) * .5 + .5; the rest as is.
export function decodeField(pk) {
  const [nx, ny, nz] = pk.n, N = nx * ny * nz, s = pk.v.d, d = new Float32Array(N * STRIDE), R = pk.range || 4;
  for (let i = 0; i < N; i++) {
    const o = i * STRIDE;
    for (let c = 0; c < 3; c++) { const q = s[o + c] / 255, m = q * q * R; d[o + c] = m; for (let a = 1; a < 4; a++) d[o + a * 3 + c] = (s[o + a * 3 + c] / 255 * 2 - 1) * 2 * m; }
    for (let c = 12; c < 16; c++) d[o + c] = s[o + c] / 255;
  }
  return { n: pk.n, lo: pk.lo, hi: pk.hi, data: d };
}

// The rig that shapes faces in conversation. Directions point toward the light, in world space;
// colours are in the units of a directional light's colour times intensity.
export const RIG = {
  keyDir: { value: new THREE.Vector3(0, 1, 0) }, keyCol: { value: new THREE.Color(0, 0, 0) },
  rimDir: { value: new THREE.Vector3(0, 1, 0) }, rimCol: { value: new THREE.Color(0, 0, 0) },
  at: { value: new THREE.Vector4(0, 0, 0, 0) }, // centre and reach of the rig
};
