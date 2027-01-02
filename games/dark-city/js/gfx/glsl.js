// Shader code shared by every lit surface.

// Patterns thrown by a light through blinds, glazing bars and the like. q in -1..1 across the beam.
export const GOBO = `
float gHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), f.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), f.x), f.y); }
float gGobo(float id, vec2 q, float n, float soft){
  if (id < 0.5) return 1.0;
  vec2 a = abs(q);
  float frame = 1.0 - smoothstep(1.0 - soft, 1.0, max(a.x, a.y));
  if (id < 1.5) { // venetian blinds
    float f = fract((q.y * 0.5 + 0.5) * n);
    float s = smoothstep(0.0, 0.12 + soft * 2.0, f) * (1.0 - smoothstep(0.5, 0.62 + soft * 2.0, f));
    float cord = smoothstep(0.012, 0.03, abs(a.x - 0.62));
    return frame * s * mix(0.35, 1.0, cord);
  }
  if (id < 2.5) { // glazing bars
    vec2 g = (q * 0.5 + 0.5) * vec2(max(1.0, floor(n * 0.67 + 0.5)), n);
    vec2 f = abs(fract(g) - 0.5);
    vec2 m = 1.0 - smoothstep(vec2(0.44 - soft), vec2(0.47), f);
    return frame * m.x * m.y;
  }
  if (id < 3.5) { // bars
    float f = abs(fract((q.x * 0.5 + 0.5) * n) - 0.5);
    return frame * (1.0 - smoothstep(0.3 - soft, 0.4, f));
  }
  if (id < 4.5) { // arched window
    vec2 c = vec2(q.x, max(q.y - 0.2, 0.0) * 1.25);
    float w = (1.0 - smoothstep(0.9 - soft, 1.0, length(c))) * smoothstep(-1.0, -1.0 + soft, q.y);
    return w * smoothstep(0.03, 0.06 + soft, a.x) * smoothstep(0.02, 0.05 + soft, abs(q.y - 0.2));
  }
  if (id < 5.5) { // leaves
    float v = gNoise(q * n) * 0.6 + gNoise(q * n * 2.3 + 7.0) * 0.4;
    return smoothstep(0.42, 0.62, v) * (1.0 - smoothstep(0.6, 1.0, length(q)));
  }
  float r = length(q), an = atan(q.y, q.x);
  if (id < 6.5) { // fanlight
    float f = abs(fract(an / 6.2831853 * n) - 0.5);
    return (1.0 - smoothstep(0.36, 0.46, f)) * (1.0 - smoothstep(0.9, 1.0, r)) * smoothstep(0.15, 0.25, r) * smoothstep(0.02, 0.06, abs(r - 0.6));
  }
  float sp = abs(fract(an / 6.2831853 + r * n * 0.5) - 0.5); // spiral
  return smoothstep(0.12, 0.3, sp) * (1.0 - smoothstep(0.85, 1.0, r));
}
// Frame across a beam travelling along d.
void gBasis(vec3 d, out vec3 x, out vec3 y){
  vec3 up = abs(d.y) > 0.98 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  x = normalize(cross(d, up)); y = cross(x, d);
}
`;

export const COMMON = `
uniform float uTime; uniform float uWet; uniform float uRain; uniform float uNight;
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmbCol; uniform vec3 uFogCol;
uniform vec4 uWear;   // neglect, indoors, ground height, volume bound
uniform vec4 uOn;     // relief, relief shadows, weathering, rim
uniform vec4 uOn2;    // bounce, reflections, 0, 0
`;

// The table of lights. Usable from any shader through R.glsl.lights.
export const lightPars = (C) => `
uniform highp sampler2D tLights;
uniform vec4 uGrid;    // cells x, y, z and lights per cell
uniform vec4 uGridZ;   // near, 1/log(far/near), tan x, tan y
uniform vec4 uFall;    // decay, nearest, count, 0
${GOBO}
int gCell(vec3 vp){
  float z = max(-vp.z, 1e-3);
  vec2 s = clamp(vp.xy / z / uGridZ.zw * 0.5 + 0.5, 0.0, 0.9999);
  float k = clamp(floor(log(max(z, uGridZ.x) / uGridZ.x) * uGridZ.y * uGrid.z), 0.0, uGrid.z - 1.0);
  ivec2 c = ivec2(s * uGrid.xy);
  return ((int(k) * ${C.ny} + c.y) * ${C.nx} + c.x) * ${C.texels};
}
vec4 gCellIds(int base, int t){ int i = base + t; return texelFetch(tLights, ivec2(i & 255, 4 + (i >> 8)), 0); }
vec4 gL(int i, int row){ return texelFetch(tLights, ivec2(i, row), 0); }
float gFall(float d, float range){
  float w = clamp(1.0 - pow(d / range, 4.0), 0.0, 1.0);
  return w * w / pow(d * d + uFall.y * uFall.y, uFall.x * 0.5); // softened close to the bulb
}
// Light arriving at world point P from light i. L points toward the light.
vec3 gLight(int i, vec3 P, out vec3 L, out float d){
  vec4 a = gL(i, 0); vec3 v = a.xyz - P; float d2 = dot(v, v);
  d = sqrt(d2); L = v / max(d, 1e-4);
  if (d >= a.w) return vec3(0.0);
  vec4 b = gL(i, 1);
  float k = gFall(d, a.w);
  if (b.w > -1.5) {
    vec4 c = gL(i, 2); float cs = dot(-L, c.xyz);
    if (cs <= b.w) return vec3(0.0);
    vec4 g = gL(i, 3);
    if (g.x > 0.5) {
      vec3 bx, by; gBasis(c.xyz, bx, by);
      vec2 q = vec2(dot(-L, bx), dot(-L, by)) / cs * g.zw;
      k *= gGobo(g.x, q, g.y, 0.03 + d * 0.008);
    } else k *= smoothstep(b.w, c.w, cs);
  }
  return b.rgb * k;
}
`;

// State carried between the surface and the lighting.
export const STATE = `
vec3 gP; vec3 gWN;
float gAO = 1.0;        // occlusion of ambient light
float gCav = 1.0;       // small cavities that also dim direct light a little
float gWetK = 0.0;      // standing water, for streaks of reflected lamps
float gRimK = 0.0;      // how much rim light this surface takes
vec3 gSSS = vec3(0.0); float gTrans = 0.0;
float gSheen = 0.0;
float gShadow = 1.0; int gShadowId = -100;
float gFill = 0.0; float gGloss = 0.0;
`;

export const direct = (sss) => `
uniform vec4 uRim;      // rgb, strength from lamps behind
uniform vec3 uStreak;   // gain, width, length
#ifdef G_RIG
#define G_RIML gRigKeep(uRig[12].y)
#else
#define G_RIML 1.0
#endif
void gDirect(const in IncidentLight dl, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial material, inout ReflectedLight rl){
  IncidentLight l = dl;
  if (gGloss > 0.0) l.color *= 1.0 - gGloss * 0.97;
  RE_Direct_Physical(l, gp, gn, gv, gc, material, rl);
  float nl = dot(gn, l.direction);
  ${sss ? `{
    vec3 w = max(saturate((vec3(nl) + gSSS) / ((1.0 + gSSS) * (1.0 + gSSS))) - saturate(nl), 0.0);
    rl.directDiffuse += l.color * w * material.diffuseColor * RECIPROCAL_PI;
    if (gTrans > 0.0) {
      vec3 H = normalize(l.direction + gn * 0.35);
      float tr = pow(saturate(dot(gv, -H)), 3.0) * 0.9 + saturate(-nl) * 0.35;
      rl.directDiffuse += l.color * tr * gTrans * material.diffuseColor * RECIPROCAL_PI;
    }
  }` : ''}
  if (gSheen > 0.0) {
    float nv = saturate(dot(gn, gv)); float f = 1.0 - nv; f *= f;
    rl.directDiffuse += l.color * (material.diffuseColor * 1.2 + 0.02) * f * gSheen * saturate(nl * 0.6 + 0.4) * 0.2;
  }
  if (gRimK > 0.0) { // lamps behind a figure catch its outline
    float back = saturate(dot(-gv, l.direction) * 0.8 + 0.35);
    float f = 1.0 - saturate(dot(gn, gv)); f = f * f * f;
    rl.directDiffuse += min(l.color, vec3(6.0)) * f * back * saturate(nl + 0.6) * gRimK * uRim.w * G_RIML * (0.15 + material.diffuseColor * 0.6);
  }
}
`;

export const indirectPars = (o) => `
uniform highp sampler3D tVol; uniform vec3 uVolLo; uniform vec3 uVolK; uniform vec4 uVolP; // gain with the volume's scale, offset along normal, occlusion strength, gain alone
uniform vec3 uSkyAmb; uniform vec3 uGndAmb; uniform vec3 uBounce; uniform vec4 uInd; // env diffuse, env specular, 0, 0
uniform vec4 uProbe; uniform vec3 uProbeLo; uniform vec3 uProbeHi; uniform vec3 uProbeE;
uniform vec4 uFillL; // soft light that keeps figures readable
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
vec3 gEnv(vec3 R, float rough){ return textureCubeUV(envMap, envMapRotation * R, rough).rgb * envMapIntensity; }
#else
vec3 gEnv(vec3 R, float rough){ return mix(uGndAmb, uSkyAmb, R.y * 0.5 + 0.5) * RECIPROCAL_PI; }
#endif
vec3 gRoom(vec3 P, vec3 V, vec3 N, float rough){
  vec3 R = inverseTransformDirection(normalize(mix(reflect(-V, N), N, rough * rough)), viewMatrix);
  if (uProbe.w > 0.5) {
    vec3 Rs = R + vec3(equal(R, vec3(0.0))) * 1e-4;
    vec3 t3 = max((uProbeHi - P) / Rs, (uProbeLo - P) / Rs); float t = max(min(min(t3.x, t3.y), t3.z), 0.0);
    R = normalize(mix(P + R * t - uProbe.xyz, R, rough * rough * 0.7));
  }
  return gEnv(R, rough);
}
${o.reflect ? `
uniform sampler2D tRefl; uniform mat4 uReflM; uniform vec4 uReflP; uniform vec4 uReflK; // strength, tolerance, stretch, mirror only
uniform float uReflOwn;
vec3 gRefl(vec3 P, vec3 N, float rough, out float w){
  w = 0.0;
  float dist = dot(uReflP.xyz, P) + uReflP.w;
  float facing = dot(gWN, uReflP.xyz);
  if (uReflK.x <= 0.0 || abs(dist) > uReflK.y || facing < 0.8 || (uReflK.w > 0.5 && uReflOwn < 0.5)) return vec3(0.0);
  vec4 c = uReflM * vec4(P - uReflP.xyz * dist, 1.0);
  vec2 uv = c.xy / c.w * 0.5 + 0.5;
  vec3 dn = N - uReflP.xyz * dot(N, uReflP.xyz);
  vec3 dv = mat3(viewMatrix) * dn;
  uv += dv.xy * vec2(0.35, 0.5) * (uReflOwn > 0.5 ? 0.3 : 1.0) / (1.0 + c.w * 0.08);
  vec2 e = smoothstep(vec2(0.0), vec2(0.04), uv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - uv);
  w = uReflK.x * e.x * e.y * (1.0 - smoothstep(0.55, 0.9, rough)) * (1.0 - smoothstep(uReflK.y * 0.6, uReflK.y, abs(dist)));
  float lod = rough * 9.0;
  ${o.reflect > 1 ? `if (uReflK.z > 0.0 && rough > 0.08) {
    float st = uReflK.z * (0.3 + rough * 2.5);
    vec3 acc = vec3(0.0); float ws = 0.0;
    for (int i = -2; i <= 3; i++) { float f = float(i); float k = 1.0 - abs(f - 0.5) / 3.5;
      acc += textureLod(tRefl, clamp(uv + vec2(0.0, f * st * 0.4), 0.002, 0.998), lod).rgb * k; ws += k; }
    return acc / ws;
  }` : ''}
  return textureLod(tRefl, clamp(uv, 0.002, 0.998), lod).rgb;
}` : ''}
`;

export const indirect = (o) => `
{
  vec3 wN = inverseTransformDirection(geometryNormal, viewMatrix);
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  float ao = gAO; vec3 E = vec3(0.0); float vao = 1.0;
  if (uWear.w > 0.0) {
    vec3 q = (gP + gWN * uVolP.y - uVolLo) * uVolK;
    vec3 inside = smoothstep(vec3(-0.02), vec3(0.03), q) * smoothstep(vec3(-0.02), vec3(0.03), 1.0 - q);
    float in3 = uWear.y > 0.5 ? 1.0 : inside.x * inside.y * inside.z;
    vec4 v = texture(tVol, clamp(q, 0.0, 1.0));
    E = v.rgb * v.rgb * uVolP.x * in3 * uOn2.x;
    vao = mix(1.0, v.a, uVolP.z * in3);
  }
  vec3 amb = mix(uGndAmb, uSkyAmb, wN.y * 0.5 + 0.5);
  vec3 rad = gRoom(gP, geometryViewDir, geometryNormal, material.roughness);
  #ifdef USE_CLEARCOAT
  vec3 cc = gRoom(gP, geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness);
  #else
  vec3 cc = vec3(0.0);
  #endif
  vec3 envD = vec3(0.0), b = vec3(0.0);
  if (uProbe.w < 0.5) {
    #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    envD = iblIrradiance * uInd.x;
    #endif
    b = uBounce * saturate(0.6 - 0.5 * wN.y) * uOn2.x;
  }
  vec3 flat_ = amb + envD + b;
  float bkS = 1.0;
  ${o.bake ? `{
    vec3 wR = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    // the bake hands back E and the flat light finished and occluded, blended by the weight it returns
    float ao1 = 1.0; bkS = 1.0;
    float w = bkIndirect(wN, wR, material.roughness, E, flat_, ao1, bkS);
    float keepV = mix(vao, 1.0, w);
    E *= keepV; flat_ *= keepV; vao = keepV * ao1; b *= 1.0 - w;
  }` : 'E *= vao; flat_ *= vao;'}
  float so = computeSpecularOcclusion(nv, ao * vao, material.roughness);
  if (uProbe.w > 0.5) {
    // the probe saw the room as lit; scale it by how the light here compares
    vec3 k = clamp((E + amb + 0.08) / (uProbeE + 0.08), 0.4, 1.8);
    rad *= k * uInd.y; cc *= k * uInd.y;
  } else {
    rad = rad * uInd.y + (b + E) * RECIPROCAL_PI * 0.5;
    cc = cc * uInd.y + (b + E) * RECIPROCAL_PI * 0.5;
  }
  vec3 irr = flat_ + E;
  ${o.rig ? `if (gRigW > 0.0) { irr = gRigAmb(irr, wN); float kr = gRigKeep(uRig[8].w); rad *= kr; cc *= kr; }` : ''}
  iblIrradiance = irr * ao;
  rad *= bkS; cc *= bkS;
  radiance = rad * so; clearcoatRadiance = cc * so;
  ${o.reflect ? `if (uOn2.y > 0.0 && material.roughness < 0.9) { float w; vec3 pr = gRefl(gP, wN, material.roughness, w);
    if (w > 0.0) { radiance = mix(radiance, pr * mix(1.0, so, 0.5), w);
      #ifdef USE_CLEARCOAT
      clearcoatRadiance = mix(clearcoatRadiance, pr, w);
      #endif
    } }` : ''}
  ao *= vao;
  irradiance *= ao;
  gAO = ao;
}
`;

// The rig's own rim, and what is left of the standing rim and fill.
export const AFTER_RIG = `
if (gRigW > 0.0) {
  vec3 rd = mat3(viewMatrix) * uRig[6].xyz;
  vec3 rn = normalize(mix(nonPerturbedNormal, geometryNormal, 0.5));
  float edge = pow(1.0 - saturate(dot(rn, geometryViewDir)), uRig[6].w);
  float facing = saturate(dot(rn, rd) * 0.9 + 0.25);
  vec3 H = gRigB > 0.5 ? uRig[9].xyz : uRig[0].xyz;
  float away = mix(1.0, 0.2, smoothstep(0.25, 1.0, distance(gP, H)));
  reflectedLight.indirectDiffuse += uRig[7].rgb * uRig[12].x * 0.5 * edge * facing * facing * away * gRigW * (0.12 + material.diffuseColor * 0.9) * (0.3 + 0.7 * gAO) * clamp(gRimK + gFill * 0.5, 0.0, 1.0) * (gRigB > 0.5 ? uRig[11].w : 1.0);
  float kept = gRigKeep(uRig[12].y);
  gRimK *= kept; gFill *= kept;
}
`;

// After the stock indirect light.
export const AFTER = `
if (gSheen > 0.0) { float f = 1.0 - saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectDiffuse += iblIrradiance * (material.diffuseColor * 1.5 + 0.03) * f * f * gSheen * 0.12; }
if (gRimK > 0.0) {
  float f = 1.0 - saturate(dot(nonPerturbedNormal, geometryViewDir)); f = smoothstep(0.45, 1.0, f);
  float side = 0.55 + 0.45 * saturate(dot(nonPerturbedNormal, normalize(vec3(0.5, 0.6, -0.3))) + 0.5);
  reflectedLight.indirectDiffuse += uRim.rgb * f * f * side * gRimK * (0.2 + material.diffuseColor * 0.6) * (0.4 + 0.6 * gAO) * uOn.w;
}
if (gFill > 0.0) reflectedLight.indirectDiffuse += uFillL.rgb * material.diffuseColor * gFill * (0.55 + 0.45 * saturate(dot(geometryNormal, normalize(vec3(-0.4, 0.5, 0.75)))));
`;
