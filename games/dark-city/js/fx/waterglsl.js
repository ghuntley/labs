// Shader pieces for water, injected into a standard material so that the surface
// takes the renderer's lights, reflections, shadows and fog.

export const NW = 6;   // swell components
export const NR = 16;  // live ripples

export const WATER_PARS = /* glsl */`
uniform float fxT, fxAgit, fxRain, fxDay, fxGlow, fxLdr;
uniform vec4 fxWave[${NW}];   // dir.x, dir.y, k, amplitude
uniform vec4 fxWaveB[${NW}];  // phase speed, steepness
uniform vec4 fxRip[${NR}];    // x, z, age, strength   (local metres)
uniform vec4 fxRipP;          // speed, wavelength, life, count
uniform vec4 fxSize;          // half w, half d, corner radius, shape (0 rect, 1 ellipse, 2 open)
uniform vec4 fxFlow;          // flow x, z (m/s), front position, front on
uniform vec4 fxShore;         // dir to shore x,z, shore offset, surf strength
uniform vec4 fxBed;           // default depth, bed map on, slope of virtual bed, bore height
uniform vec4 fxBedR;          // bed map origin x,z and 1/size
uniform vec4 fxLook;          // chop scale, chop strength, foam, caustics
uniform vec4 fxLook2;         // roughness, clarity, glow from below, scum
uniform vec3 fxDeep, fxShallow, fxAbs, fxSky, fxSkyH, fxAmbW, fxSunW, fxSunD, fxUnder;
uniform sampler2D fxWaterT, fxDetailT, fxNoiseT, fxBedT;
uniform vec2 fxFollow; uniform float fxBedOff;
uniform vec4 fxLift;          // lift above a shallow floor, clip at the shore, 0, 0

float fxBedH(vec2 p) { // depth of the bed below the rest surface
  float d = fxBed.x;
  if (fxBed.y > 0.5) { vec2 uv = (p - fxBedR.xy) * fxBedR.zw; d = texture2D(fxBedT, clamp(uv, 0.0, 1.0)).r + fxBedOff; }
  else if (fxBed.z > 0.0) d = min(fxBed.x, (fxShore.z - dot(p, fxShore.xy)) * fxBed.z);
  return d;
}
// x: height of the bore, y: 0..1 how much water is here, z: turbulence at the front
vec3 fxFront(vec2 p) {
  if (fxFlow.w < 0.5) return vec3(0.0, 1.0, 0.0);
  vec2 f = normalize(fxFlow.xy + vec2(1e-5, 0.0)); vec2 s = vec2(-f.y, f.x);
  float lat = dot(p, s);
  float n = texture2D(fxNoiseT, vec2(lat * 0.012, fxT * 0.015)).r - 0.5;
  float x = fxFlow.z - dot(p, f) + n * 6.0 + sin(lat * 0.35 + fxT) * 0.5;
  float here = smoothstep(-2.5, 4.5, x);
  float bore = exp(-max(x - 4.0, 0.0) * 0.22) * here;
  return vec3(bore * fxBed.w * (0.7 + 0.6 * (n + 0.5)) - (1.0 - here) * (min(fxBed.x, 2.0) + 0.3), here, exp(-max(x, 0.0) * 0.12) * here);
}
// surf: x height, y breaking foam, z phase
vec3 fxSurf(vec2 p, float depth) {
  if (fxShore.w <= 0.0) return vec3(0.0);
  float zone = smoothstep(3.2, 1.0, depth) * smoothstep(-0.6, 0.1, depth);
  if (zone <= 0.0) return vec3(0.0);
  float along = dot(p, fxShore.xy), lat = dot(p, vec2(-fxShore.y, fxShore.x));
  float n = texture2D(fxNoiseT, vec2(lat * 0.012, along * 0.01)).r;
  float ph = along * 0.42 - fxT * 1.25 + n * 5.0;
  float s = fract(ph / 6.28318);
  // steep face shoreward, long back
  float up = clamp(s / 0.8, 0.0, 1.0), dn = clamp(1.0 - (s - 0.8) / 0.2, 0.0, 1.0);
  float prof = s < 0.8 ? up * up * sqrt(up) : dn * sqrt(dn);
  float set = 0.65 + 0.35 * sin(floor(ph / 6.28318) * 2.4 + lat * 0.02);
  float brk = smoothstep(1.8, 0.7, depth);
  float h = prof * zone * fxShore.w * set * mix(0.55, 0.3, brk) * (0.5 + fxAgit);
  float foam = brk * zone * (smoothstep(0.6, 0.8, s) * (1.0 - smoothstep(0.84, 0.95, s)) + (1.0 - smoothstep(0.0, 0.4, s)) * 0.4 + smoothstep(0.25, 0.0, depth) * 0.35);
  return vec3(h, clamp(foam * set * 1.2, 0.0, 1.0) * min(1.0, fxShore.w * 1.5), s);
}
`;

export const WATER_VERT_PARS = WATER_PARS + /* glsl */`
varying vec3 vFxW; varying vec4 vFxL; varying vec4 vFxX; varying vec4 vFxClip;
`;
// expects `transformed`; writes displacement
export const WATER_VERT = /* glsl */`
{
  vec2 p = transformed.xz + fxFollow;
  float depth = fxBedH(p);
  float att = fxBed.y > 0.5 || fxBed.z > 0.0 ? clamp(depth / 3.0, 0.15, 1.0) : 1.0;
  #ifdef FX_OPEN
  float camD = length(p - fxFollow);
  att *= 1.0 - smoothstep(150.0, 600.0, camD);
  #endif
  vec3 d = vec3(0.0); float crest = 0.0;
  for (int i = 0; i < ${NW}; i++) {
    vec4 w = fxWave[i]; float a = w.w * att;
    float th = w.z * dot(w.xy, p) - fxWaveB[i].x * fxT;
    float c = cos(th), s = sin(th);
    d.xz += w.xy * (fxWaveB[i].y * a * c); d.y += a * s; crest += a * s;
  }
  #ifdef FX_OPEN
  d.xz *= 1.0 - smoothstep(40.0, 150.0, camD);   // coarse far triangles must not fold over
  #endif
  vec3 sf = fxSurf(p, depth); d.y += sf.x;
  // swash running up the sand and draining back
  if (fxShore.w > 0.0 && fxLift.x <= 0.0) d.y += sin(fxT * 0.625 + dot(p, vec2(-fxShore.y, fxShore.x)) * 0.05) * 0.12 * fxShore.w * smoothstep(1.5, 0.0, depth);
  vec3 fr = fxFront(p); d *= fr.y; d.y += fr.x;
  if (fxLift.x > 0.0) { // laid over a flat floor: keep the troughs above it and thin out at the waterline
    float in_ = smoothstep(-0.05, 0.6, depth);
    float far_ = smoothstep(1.0, 12.0, depth);   // near the beach it stays below a pier deck
    d.y = max(0.02, d.y * in_ * (0.4 + 0.6 * far_) + fxLift.x * (0.4 + 0.6 * in_) + far_ * 0.6);
    d.xz *= in_ * 0.5;
  }
  #ifdef FX_FLOOD
  vec2 fq = p * 0.15 - fxFlow.xy * fxT * 0.15;
  d.y += ((texture2D(fxNoiseT, fq).r - 0.5) * 0.5 * fxAgit + (texture2D(fxNoiseT, fq * 2.7).g - 0.5) * 0.25 * fxAgit) * fr.y;
  #endif
  transformed = vec3(p.x + d.x, d.y, p.y + d.z);
  vFxL = vec4(p, depth, crest);
  vFxX = vec4(sf.y, fr.y, fr.z, att);
  vFxW = (modelMatrix * vec4(transformed, 1.0)).xyz;
}
`;

export const WATER_FRAG_PARS = WATER_PARS + /* glsl */`
uniform sampler2D fxScene, fxDepth; uniform vec4 fxGrab, fxClip; uniform mat4 fxProj, fxModel;
varying vec3 vFxW; varying vec4 vFxL; varying vec4 vFxX; varying vec4 vFxClip;
float fxLin(float d) { float z = d * 2.0 - 1.0; return 2.0 * fxClip.x * fxClip.y / (fxClip.y + fxClip.x - z * (fxClip.y - fxClip.x)); }
float fxEdgeD(vec2 p) { // signed distance inside the outline
  if (fxSize.w > 1.5) return 1e3;
  if (fxSize.w > 0.5) { vec2 q = p / fxSize.xy; return (1.0 - length(q)) * min(fxSize.x, fxSize.y); }
  vec2 q = abs(p) - fxSize.xy + fxSize.z; return -(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - fxSize.z);
}
vec2 fxChop(vec2 p, float sc, float t) {
  vec2 a = texture2D(fxWaterT, p * sc + vec2(t * 0.021, t * 0.013)).xy - 0.5;
  vec2 b = texture2D(fxWaterT, vec2(p.y, -p.x) * sc * 1.73 + vec2(-t * 0.017, t * 0.027)).xy - 0.5;
  return a + vec2(-b.y, b.x) * 0.8;
}
vec2 fxFlowChop(vec2 p, float sc) {
  #if defined(FX_FLOWING)
  // two phases of advection, cross-faded so the pattern never stretches
  float n = texture2D(fxNoiseT, p * 0.05).r;
  float t0 = fract(fxT * 0.25 + n), t1 = fract(fxT * 0.25 + n + 0.5);
  vec2 f = fxFlow.xy * 4.0;
  vec2 a = fxChop(p - f * t0, sc, fxT), b = fxChop(p - f * t1 + 3.7, sc, fxT);
  return mix(a, b, abs(t0 * 2.0 - 1.0));
  #else
  return fxChop(p, sc, fxT);
  #endif
}
vec3 fxFlowTex(vec2 p, float sc) {
  #if defined(FX_FLOWING)
  float n = texture2D(fxNoiseT, p * 0.05).r;
  float t0 = fract(fxT * 0.25 + n), t1 = fract(fxT * 0.25 + n + 0.5);
  vec2 f = fxFlow.xy * 4.0;
  return mix(texture2D(fxDetailT, (p - f * t0) * sc).rgb, texture2D(fxDetailT, (p - f * t1 + 3.7) * sc).rgb, abs(t0 * 2.0 - 1.0));
  #else
  return texture2D(fxDetailT, p * sc + fxT * 0.01).rgb;
  #endif
}
float fxCaustic(vec2 p) {
  float a = texture2D(fxDetailT, p + vec2(fxT * 0.03, fxT * 0.02)).r;
  float b = texture2D(fxDetailT, vec2(-p.y, p.x) * 1.31 + vec2(-fxT * 0.025, fxT * 0.031)).r;
  return min(a, b) * 2.2 + (a + b) * 0.12;
}
vec3 fxSkyAt(vec3 r) {
  float h = clamp(r.y, 0.0, 1.0);
  vec3 c = mix(fxSkyH, fxSky, pow(h, 0.45));
  float s = max(dot(r, fxSunD), 0.0);
  return c + fxSunW * (pow(s, 8.0) * 0.25 + pow(s, 90.0) * 0.6) * fxDay;
}
`;

// Before lighting: works out the normal, foam and masks.
export const WATER_FRAG_PRE = /* glsl */`
vec2 fP = vFxL.xy;
float fEdge = fxEdgeD(fP);
if (fEdge < 0.0) discard;
vec3 fFr = fxFlow.w > 0.5 ? fxFront(fP) : vec3(0.0, 1.0, 0.0);
if (fFr.y < 0.02) discard;
vec3 fV = cameraPosition - vFxW; float fDist = length(fV); fV /= fDist;
float fDepth = fxBed.z > 0.0 || fxBed.y > 0.5 ? fxBedH(fP) : vFxL.z;
if (fxLift.y > 0.5 && fDepth < -0.15 + 0.1 * sin(fxT * 0.625 + fP.x * 0.05 + fP.y * 0.05)) discard;
vec2 fG = vec2(0.0);
{
  float att = fxBed.z > 0.0 ? clamp(fDepth / 3.0, 0.15, 1.0) : vFxX.w;
  for (int i = 0; i < ${NW}; i++) {
    vec4 w = fxWave[i];
    float th = w.z * dot(w.xy, fP) - fxWaveB[i].x * fxT;
    fG += w.xy * (w.z * w.w * att * cos(th));
  }
}
float fFar = 1.0 / (1.0 + fDist * 0.012);
float fChopK = fxLook.y * (0.35 + 1.3 * fxAgit);
vec2 fC = fxFlowChop(fP, fxLook.x) * fChopK;
#if defined(FX_OPEN) || defined(FX_WIDE)
  fC = fC * (0.35 + 0.65 * fFar) + fxFlowChop(fP * 0.137 + 11.0, fxLook.x) * fChopK * 0.9;
  #ifndef FX_LOW
  fC += fxFlowChop(fP * 5.3 + 3.0, fxLook.x) * fChopK * 0.5 * fFar * fFar;
  #endif
  // gusts roughen the water in drifting patches
  fC *= 0.55 + 0.9 * texture2D(fxNoiseT, fP * 0.004 + fxT * 0.004).r;
#endif
fG += fC;
// ripples
float fRipF = 0.0;
for (int i = 0; i < ${NR}; i++) {
  if (float(i) >= fxRipP.w) break;
  vec4 R = fxRip[i];
  vec2 dv = fP - R.xy; float dl = length(dv) + 1e-4;
  float rad = R.z * fxRipP.x * (0.7 + 0.3 * min(R.w, 2.0));
  float x = dl - rad, wl = fxRipP.y * (0.7 + 0.5 * min(R.w, 2.0));
  if (x > wl * 1.5 || x < -wl * 5.0) continue;
  float life = 1.0 - R.z / fxRipP.z;
  float env = exp(-x * x / (wl * wl * (x > 0.0 ? 0.5 : 5.0))) * life * life * R.w / (1.0 + rad * 1.5 / (wl * 4.0));
  fG += dv / dl * cos(x / wl * 6.2832) * env * 0.55;
  fRipF += env * max(R.w - 0.6, 0.0) * exp(-R.z * 2.5) ;
  fRipF += max(R.w - 0.8, 0.0) * exp(-dl * dl / (wl * wl * 6.0)) * exp(-R.z * 1.8) * 0.8;
}
#ifndef FX_LOW
if (fxRain > 0.01 && fDist < 40.0) {
  for (int i = 0; i < 2; i++) {
    vec2 g = fP * (2.2 + float(i) * 1.3) + float(i) * 7.3; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
    float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    float t = fract(fxT * 1.3 + h * 7.0);
    vec2 o = f - (vec2(h, fract(h * 13.7)) - 0.5) * 0.4; float r = length(o) + 1e-4; float x = (r - t * 0.3) * 40.0;
    fG += o / r * sin(x) * exp(-x * x * 0.08) * (1.0 - t) * 0.5 * fxRain * step(h, fxRain + 0.2) * (1.0 - fDist / 40.0);
  }
}
#endif
vec3 fN = normalize(vec3(-fG.x, 1.0, -fG.y));
#ifdef FX_FLOOD
if (fxFlow.w > 0.5) { // the slope of the bore, worked out per pixel so that it shows no facets
  vec2 fd = normalize(fxFlow.xy + vec2(1e-5, 0.0));
  float sl = (fxFront(fP + fd * 0.5).x - fxFront(fP - fd * 0.5).x);
  fN = normalize(fN + vec3(-fd.x, 0.0, -fd.y) * clamp(sl, -1.5, 1.5) * 0.5);
}
#endif
`;

// After the view-space normal is known. fN is in the water's local frame; water is assumed level.
export const WATER_FRAG_NORMAL = /* glsl */`
vec3 fNw = normalize((fxModel * vec4(fN, 0.0)).xyz);
bool fUnder = !gl_FrontFacing && fV.y < 0.02 && fxLift.x <= 0.0;
if (fUnder) fNw.y = -fNw.y;
normal = normalize((viewMatrix * vec4(fNw, 0.0)).xyz);
// thickness of water along the view
vec2 fUv = gl_FragCoord.xy * fxGrab.xy;
float fZ = vFxClip.w;
float fThick = fDepth / max(fV.y, 0.08);
float fVert = fDepth;
bool fHasD = fxGrab.w > 0.5;
if (fHasD) {
  float sz = fxLin(texture2D(fxDepth, fUv).x);
  fThick = max(sz - fZ, 0.0) * (fDist / max(fZ, 1e-3));
  fVert = fThick * max(fV.y, 0.0);
  fThick = min(fThick, 400.0); fVert = min(fVert, 400.0);
  if (fxLift.x > 0.0) { // the floor beneath is only a stand-in for the deep
    float vd = max(fDepth, 0.0);
    fVert = max(fVert, vd); fThick = max(fThick, min(vd / max(fV.y, 0.08), 400.0));
  }
}
// foam
vec3 fTex = fxFlowTex(fP, fxLook.x * 1.7);
float fFoam = fxShore.w > 0.0 ? fxSurf(fP, fDepth).y : 0.0;
fFoam += smoothstep(0.85, 1.3, vFxL.w / max(fxLook.z, 0.01) + (fTex.g - 0.5) * 0.5) * step(0.001, fxLook.z) * 0.5 * fFar;
fFoam += fRipF;
fFoam += fFr.z * (0.55 + 0.5 * smoothstep(0.3, 0.7, texture2D(fxNoiseT, (fP - fxFlow.xy * fxT) * 0.21).g));
#ifdef FX_FLOOD
fFoam += smoothstep(0.4, 0.8, texture2D(fxNoiseT, (fP - fxFlow.xy * fxT) * vec2(0.08)).r * 0.6 + fTex.g * 0.6) * (0.25 + 0.4 * fxAgit);
#endif
#if defined(FX_SHOREFOAM)
{ float sh = fHasD ? fVert : fDepth; fFoam += smoothstep(0.3, 0.0, sh) * (0.5 + 0.4 * sin(fxT * 1.3 + fP.x * 0.3 + fTex.g * 4.0)) * step(0.0001, fxLook.z + fxShore.w) * smoothstep(300.0, 60.0, fDist); }
#endif
fFoam = clamp(fFoam, 0.0, 1.5);
float fFm = smoothstep(1.0 - fFoam, 1.0 - fFoam + 0.35, fTex.g * 0.75 + fTex.b * 0.35 + fFoam * 0.25) * min(1.0, fFoam * 4.0);
float fScum = 0.0;
if (fxLook2.w > 0.0) {
  float sc = texture2D(fxNoiseT, fP * 0.11 + fxFlow.xy * fxT * 0.02).r;
  float near = fHasD ? smoothstep(1.2, 0.0, fVert) : 0.0;
  fScum = smoothstep(0.7, 0.95, sc + max(near, smoothstep(1.5, 0.0, fEdge)) * 0.2) * fxLook2.w * (0.3 + 0.7 * fTex.g);
}
roughnessFactor = mix(fxLook2.x + (1.0 - fFar) * 0.08, 0.7, max(fFm, fScum * 0.6));
roughnessFactor = max(roughnessFactor, 0.03);
diffuseColor.rgb = vec3(1.0);
`;

export const WATER_FRAG_POST = /* glsl */`
{
  vec3 irr = totalDiffuse;                       // light arriving on a white surface
  vec3 V = fV; float nv = clamp(dot(fNw, V), 1e-3, 1.0);
  float om = 1.0 - nv, F = 0.02 + 0.98 * om * om * om * om * om;
  // rough water far off never mirrors fully
  F = min(F, mix(1.0, 0.55, (1.0 - fFar) * step(0.5, fxBed.x / 20.0))) * (1.0 - fFm);
  vec3 refl = reflectedLight.indirectSpecular;
  #if defined(FX_ENV) && (defined(FX_OPEN) || defined(FX_WIDE))
  if (uProbe.w < 0.5) { // open water mirrors sky; a ray tipped under the horizon would find the ground instead
    vec3 Ru = reflect(-V, fNw); Ru.y = max(abs(Ru.y), 0.06); Ru = normalize(Ru);
    vec3 sky = gEnv(Ru, max(roughnessFactor, 0.12)) * uInd.y;
    refl = sky * F;
  }
  #endif
  #if defined(FX_OPEN) || defined(FX_WIDE)
  refl *= mix(1.0, 0.7, fxDay * (0.4 + 0.6 * (1.0 - fFar)));
  #endif
  vec3 spec = min(reflectedLight.directSpecular, vec3(24.0));
  vec3 R = reflect(-V, fNw); R.y = abs(R.y);
  float fPlanar = 0.0;
  #if defined(FX_HOST)
    #ifdef FX_PLANAR
    { float w; vec3 pr = gRefl(gP, normalize(mix(vec3(0.0, 1.0, 0.0), fNw, 0.6)), 0.05, w); fPlanar = w; }
    #endif
  #elif !defined(USE_ENVMAP)
  refl = fxSkyAt(R) * F;
  #endif

  #ifdef FX_LAMPS
  // lamps drawn out into long broken streaks across the water
  if (uFall.z > 0.0 && fPlanar < 0.9) {
    vec3 acc = vec3(0.0);
    vec3 Rs = reflect(-V, normalize(mix(vec3(0.0, 1.0, 0.0), fNw, 0.45)));
    vec2 rh = normalize(Rs.xz + 1e-5);
    int cnt = int(min(uFall.z, 32.0));
    for (int i = 0; i < 32; i++) {
      if (i >= cnt) break;
      vec4 la = gL(i, 0); vec3 lv = la.xyz - vFxW; float ld = length(lv);
      if (lv.y <= 0.0 || ld > la.w * 4.0 + 20.0) continue;
      lv /= ld;
      float hz = 1.0 - dot(rh, normalize(lv.xz + 1e-5));
      if (hz > 0.02) continue;
      float dv = lv.y - Rs.y;
      float st = exp(-hz / 0.0012) * exp(-abs(dv) / 0.16);
      vec4 lb = gL(i, 1);
      acc += lb.rgb * st * (lb.w > -1.5 ? 0.4 : 1.0) / (1.0 + ld * ld * 0.02);
    }
    spec += acc * (0.04 + F * 0.5) * 0.35 * (1.0 - fPlanar);
  }
  #endif

  #ifdef FX_SSR
  if (fHasD && fxGrab.z > 0.5 && fFm < 0.9 && fPlanar < 0.5) {
    vec3 ro = (viewMatrix * vec4(vFxW, 1.0)).xyz;
    vec3 rd = reflect(normalize(ro), normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.35)));
    float stp = 0.25 + fZ * 0.03, t = stp * (0.5 + fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00583)))));
    vec3 hitC = vec3(0.0); float hit = 0.0;
    for (int i = 0; i < FX_SSR; i++) {
      vec3 q = ro + rd * t; vec4 cp = fxProj * vec4(q, 1.0);
      if (cp.w < 0.05) break;
      vec2 uv = cp.xy / cp.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
      float sz = fxLin(texture2D(fxDepth, uv).x), dz = -q.z - sz;
      if (dz > 0.0 && dz < stp * 2.5 + 0.3) {
        float lo = t - stp, hi = t;
        for (int j = 0; j < 4; j++) { float m = (lo + hi) * 0.5; q = ro + rd * m; cp = fxProj * vec4(q, 1.0); uv = cp.xy / cp.w * 0.5 + 0.5; if (-q.z > fxLin(texture2D(fxDepth, uv).x)) hi = m; else lo = m; }
        vec2 e = smoothstep(0.0, 0.12, uv) * smoothstep(1.0, 0.88, uv);
        hit = e.x * e.y * (1.0 - float(i) / float(FX_SSR)); hitC = min(texture2D(fxScene, uv).rgb, vec3(30.0));
        break;
      }
      t += stp; stp *= 1.32;
    }
    if (fxLdr > 0.5) hitC = pow(hitC, vec3(2.2));
    refl = mix(refl, hitC * max(F, 0.04) * 1.0, hit);
  }
  #endif

  // body of the water
  float path = min(fThick, 200.0);
  vec3 trans = exp(-fxAbs * path / fxLook2.y);
  if (fxLift.x > 0.0) trans *= 0.6;
  vec3 scat = mix(fxShallow, fxDeep, 1.0 - exp(-min(path, fVert * 2.0 + 0.5) * 0.3 / fxLook2.y)) * irr;
  #if defined(FX_OPEN)
  scat *= 1.0 + 0.8 * fxDay;
  #endif
  // light passing through thin crests
  float sss = pow(max(dot(V, -normalize(vec3(fxSunD.x, 0.2, fxSunD.z))), 0.0), 3.0) * 0.8 + 0.2;
  scat += fxShallow * (fxSunW + fxAmbW) * sss * clamp(vFxL.w * 1.5 + 0.35 + vFxX.x * 0.5, 0.0, 1.5) * 0.4 * fxDay;
  scat += fxUnder * fxLook2.z;

  vec3 col; float alpha = 1.0;
  float caus = 0.0;
  if (fxLook.w > 0.0) caus = fxCaustic((fP + fNw.xz * 0.6 - V.xz * min(fVert, 4.0) * 0.6) * 0.3) * fxLook.w * smoothstep(8.0, 1.0, fVert);
  vec3 top = refl + spec * (1.0 - fFm);
  #ifdef FX_REFRACT
  if (fxGrab.z > 0.5) {
    vec2 off = (viewMatrix * vec4(fNw.x, 0.0, fNw.z, 0.0)).xy * 0.12 * clamp(path * 0.8, 0.0, 1.5) / (1.0 + fZ * 0.15);
    vec2 uv2 = clamp(fUv + off, vec2(0.001), vec2(0.999));
    if (fHasD && fxLin(texture2D(fxDepth, uv2).x) < fZ) uv2 = fUv;
    vec3 bg = texture2D(fxScene, uv2).rgb;
    if (fxLdr > 0.5) bg = pow(bg, vec3(2.2)) * 1.15;
    bg = bg * (1.0 + caus * (0.6 + 0.8 * fxDay)) + caus * fxUnder * fxLook2.z * 1.5;
    col = (bg * trans + scat * (1.0 - trans)) * (1.0 - F) + top;
  } else
  #endif
  {
    float op = 1.0 - dot(trans, vec3(0.333));
    #ifdef FX_OPEN
    op = max(op, 0.6);
    #endif
    vec3 glowC = caus * (irr * 0.5 + fxUnder * fxLook2.z) * fxShallow * 2.0;
    alpha = clamp(1.0 - (1.0 - op) * (1.0 - F), 0.0, 1.0);
    alpha = max(alpha, fFm);
    col = ((scat * op + glowC) * (1.0 - F) + top) / max(alpha, 0.04);
  }
  col = mix(col, vec3(0.08, 0.08, 0.06) * irr + refl * 0.3, fScum * 0.6);
  col = mix(col, irr * vec3(0.92, 0.95, 0.97) * (0.75 + 0.35 * fTex.b) + fxUnder * fxLook2.z * 0.5, fFm);
  // soften the line where water meets anything
  float soft = fHasD ? smoothstep(0.0, 0.06 + fZ * 0.002, fThick) : 1.0;
  if (fxLift.x > 0.0) soft *= smoothstep(-0.15, 0.1, fDepth - 0.1 * sin(fxT * 0.625 + fP.x * 0.05 + fP.y * 0.05));
  #if defined(FX_FLOOD)
  soft *= smoothstep(0.02, 0.5, fFr.y + (fTex.g - 0.5) * 0.3 * step(0.5, fxFlow.w));
  #endif
  if (fUnder) { col = fxDeep * irr * 2.0 + fxShallow * irr * pow(nv, 4.0) * 0.8 + spec * 0.2; alpha = 0.85; }
  outgoingLight = col;
  diffuseColor.a = alpha * soft;
}
`;
