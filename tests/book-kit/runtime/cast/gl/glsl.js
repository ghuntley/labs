// GLSL for character materials, run inside the hooks of render's lit().

export const COMMON = /* glsl */`
uniform vec4 cS0;   // wet sweat dirt frost
uniform vec4 cS1;   // pallor flush hologram dissolve
uniform vec4 cS2;   // flash fade height seed
uniform vec4 cS3;   // glow shimmer tint eyeTint
uniform vec4 cS4;   // eyeGlow pupil bruise
uniform vec3 cGlowC, cShimC, cTintC, cEyeO, cEyeG;
uniform vec4 cGain; // rgb gain, light level at the face
uniform vec4 cKey;  // direction to the key light, time
uniform vec4 cKeyC; // key irradiance, exposure
uniform vec4 cFill; // fill direction
uniform vec4 cFillC;
uniform vec4 cRimC;
uniform vec4 cTot;  // total irradiance on the face
uniform vec3 cFlashC, cHoloC, cDissC;
varying vec4 vRest; varying vec4 vAux;
float cHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cHash(i), cHash(i + vec3(1,0,0)), f.x), mix(cHash(i + vec3(0,1,0)), cHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(cHash(i + vec3(0,0,1)), cHash(i + vec3(1,0,1)), f.x), mix(cHash(i + vec3(0,1,1)), cHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
mat3 cTBN(vec3 p, vec3 N, vec2 uv){
  vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det > 0.0 ? inversesqrt(det) : 0.0;
  return mat3(T * sc, -B * sc, N);   // v runs down the image
}
vec3 cCap(vec3 c, float k){ float l = max(max(c.r, c.g), c.b) * cKeyC.w; return l > 1e-5 ? c * (k * (1.0 - exp(-l / k)) / l) : c; }
float cCut = 0.0; float cShim = 0.0;
`;

export const VERT_PARS = `attribute vec4 aux; varying vec4 vRest; varying vec4 vAux;`;
export const VERT = `vRest = vec4(position, normal.y); vAux = aux;`;

// Whole-figure effects, shared by every material of a figure.
export const FX_CUT = /* glsl */`
if (cS1.w > 0.0) {
  vec3 q = vRest.xyz + cS2.w;
  float f = cNoise(q * 7.0) * 0.55 + cNoise(q * 23.0) * 0.2 + (1.0 - vRest.y / cS2.z) * 0.25;
  float e = cS1.w * 1.15 - 0.05;
  if (f < e) discard;
  cCut = smoothstep(e + 0.05, e, f);
}
if (cS2.y > 0.0 && cS2.y > kitNoise()) discard;
if (cS3.y > 0.0) {
  // slow drifting veils; the figure thins toward its edges and never opens hard holes
  vec3 q = vRest.xyz * 3.5 + vec3(cS2.w, -cKey.w * 0.25, cKey.w * 0.1);
  cShim = cNoise(q) * 0.65 + cNoise(q * 2.7 + 3.1) * 0.35;
  float edge = 1.0 - abs(dot(s.Ng, s.V));
  float thin = cS3.y * (0.15 + 0.55 * edge * edge + 0.5 * smoothstep(0.35, 0.75, cShim)) * smoothstep(cS2.z * 0.9, cS2.z * 0.2, vRest.y * 0.8 + 0.3);
  if (thin > 0.25 + 0.75 * kitNoise()) discard;
}
`;
export const FX_SURF = /* glsl */`
if (cS0.x + cS0.z + cS0.w > 0.0) {
  vec3 q = vRest.xyz + cS2.w;
  float n1 = cNoise(q * 9.0), n2 = cNoise(q * 40.0);
  float wet = cS0.x * (0.7 + 0.3 * n1);
  #ifdef C_SKIN
  s.albedo *= mix(1.0, 0.9, wet); s.rough = mix(s.rough, 0.3, wet * 0.8); cWet = max(cWet, wet);
  #else
  s.albedo *= mix(1.0, 0.6, wet); s.rough = mix(s.rough, 0.45, wet * 0.8);
  #endif
  float dirt = smoothstep(1.0 - cS0.z, 1.3 - cS0.z, n1 * 0.7 + n2 * 0.3 + (1.0 - s.ao) * 0.5) * step(0.001, cS0.z);
  s.albedo = mix(s.albedo, vec3(0.09, 0.07, 0.05) * (0.7 + 0.6 * n2), dirt * 0.8); s.rough = mix(s.rough, 0.9, dirt);
  float fr = smoothstep(1.0 - cS0.w, 1.25 - cS0.w, n1 * 0.45 + n2 * 0.3 + (vRest.w * 0.5 + 0.5) * 0.45) * step(0.001, cS0.w);
  s.albedo = mix(s.albedo * mix(vec3(1.0), vec3(0.85, 0.95, 1.1), cS0.w), vec3(0.7, 0.78, 0.86), fr * 0.85); s.rough = mix(s.rough, 0.6, fr);
  #ifdef C_SKIN
  cScatter *= 1.0 - max(dirt, fr); cSpecK *= 1.0 - max(dirt, fr) * 0.7;
  #endif
}
`;
export const FX_OUT = /* glsl */`
{
  float fr = 1.0 - kitSat(dot(s.Ng, s.V)); float ex = 1.0 / max(cKeyC.w, 0.02);
  if (cS1.z > 0.0) {
    float scan = 0.8 + 0.2 * sin(vRest.y * 500.0 - cKey.w * 4.0);
    vec3 h = cHoloC * (0.12 + 1.6 * fr * fr + 0.5 * min(kitLum(color) * cKeyC.w, 1.0)) * scan * ex;
    color = mix(color, h, cS1.z);
  }
  if (cS3.z > 0.0) color = mix(color, cTintC * kitLum(color) * 1.6, cS3.z);
  if (cS3.y > 0.0) {
    float l = min(kitLum(color) * cKeyC.w, 1.5);
    vec3 pearl = cShimC * (0.85 + 0.3 * cos(6.2832 * (cShim * 1.5 + fr + vec3(0.0, 0.33, 0.67))) * 0.5);
    vec3 h = pearl * (0.10 + 0.7 * l + 0.9 * fr * fr) * (0.75 + 0.5 * cShim) * ex;
    color = mix(color, mix(h, color * pearl * 1.3, 0.25), cS3.y * 0.9);
  }
  if (cS3.x > 0.0) color += cGlowC * cS3.x * (0.05 + 1.3 * fr * fr * fr + 0.2 * fr) * ex;
  color += cDissC * cCut * 4.0 * ex;
  color += cFlashC * cS2.x * (0.25 + 0.8 * fr) * ex;
}
`;

// ------------------------------------------------------------------ skin
export const SKIN_PARS = /* glsl */`
#define C_SKIN
uniform sampler2D cLut, cMask, cDetail, cWrinkle, cBody, cBodyN;
uniform vec4 cAvg;     // mean albedo, deepness
uniform vec4 cP;       // detail, wrinkle, scatter, specular
uniform vec4 cP2;      // transmission, fuzz, normal strength, detail scale
uniform vec4 cP3;      // second lobe weight, its roughness scale, cavity, 0
uniform vec3 cTrans;
uniform vec4 cWrL, cWrR; // raise, lower, squint, smile
uniform vec4 cWrC;     // sneer, pucker, neck, open
uniform vec2 cBlink;
uniform vec4 cScalp;
#ifdef C_MARK
varying float vMark;
#endif
float cScatter = 1.0, cSpecK = 1.0, cThin = 0.0, cWet = 0.0, cIn = 0.0, cCurv = 0.3;
vec3 cNd = vec3(0.0, 1.0, 0.0);   // softened normal for diffuse
vec3 cScatterD(float nl, float ng, float curv){
  #if KIT_Q == 0
  return vec3(kitSat(nl * 0.85 + 0.15));
  #else
  float y = clamp(curv, 0.02, 0.98);
  vec3 a = vec3(mix(nl, ng, 0.7), mix(nl, ng, 0.35), mix(nl, ng, 0.15));
  return vec3(textureLod(cLut, vec2(a.r * 0.5 + 0.5, y), 0.0).r, textureLod(cLut, vec2(a.g * 0.5 + 0.5, y), 0.0).g, textureLod(cLut, vec2(a.b * 0.5 + 0.5, y), 0.0).b);
  #endif
}
vec3 cSkinAO(float a){ return max(vec3(a), kitMultiBounce(a, vec3(0.85, 0.45, 0.35))); }
float cGGX(float NoH, float NoV, float NoL, float r){ float a = max(r * r, 0.01); return kitD_GGX(NoH, a) * kitV_Smith(NoV, NoL, a); }
vec3 cThrough(vec3 L, vec3 V, vec3 N){
  float fwd = pow(kitSat(dot(V, -kitNorm(L + N * 0.35))), 3.0);
  float back = kitSat(0.3 - dot(N, L));
  return cTrans * (fwd * 0.8 + back * 0.35) * cThin * cThin;
}
`;

export const SKIN_HEAD = /* glsl */`
vec2 uv = vKitUv;
vec3 alb = s.albedo;
float side = smoothstep(-0.012, 0.012, vRest.x);
float shut = mix(cBlink.y, cBlink.x, side);
cThin = vAux.x; cCurv = vAux.y; cIn = vAux.w;
vec3 mk = vec3(1.0, s.rough, 1.0);
#ifdef C_MAPS
mk = texture(cMask, uv).rgb;
#endif
mat3 tb = cTBN(s.P - cameraPosition, s.Ng, uv);
vec3 tn = vec3(0.0, 0.0, 1.0);
tn = transpose(tb) * s.N; tn.xy *= cP2.z;
float cav = mk.b;
#if KIT_Q >= 2 && defined(C_MAPS)
{
  vec3 dt = texture(cDetail, uv * cP2.w).rgb;
  float dk = cP.x * smoothstep(0.3, 0.8, mk.b) * (1.0 - smoothstep(0.62, 0.8, mk.g)) * smoothstep(0.3, 0.4, mk.g);
  tn.xy += (dt.xy * 2.0 - 1.0) * dk * 0.35;
  cav *= mix(1.0, 0.6 + 0.5 * dt.z, dk * 0.7);
}
#ifdef C_WRINKLE
{
  vec4 w = mix(cWrR, cWrL, side);
  vec3 wk = vec3(w.x, w.z, max(w.y, w.w) + cWrC.x * 0.5) * cP.y;
  if (wk.x + wk.y + wk.z > 0.01) {
    const float e = 1.5 / 512.0;
    float h0 = dot(texture(cWrinkle, uv).rgb - 0.5, wk), hx = dot(texture(cWrinkle, uv + vec2(e, 0.0)).rgb - 0.5, wk), hy = dot(texture(cWrinkle, uv + vec2(0.0, e)).rgb - 0.5, wk);
    tn.xy -= vec2(hx - h0, h0 - hy) * 4.0;
    alb *= 1.0 + vec3(0.15, 0.22, 0.22) * min(h0, 0.0);
  }
}
#endif
#endif
s.N = kitNorm(tb * tn);
s.ao = mk.r; s.rough = mk.g;
cSpecK = mix(1.0, cav, cP3.z);
float blood = vAux.z;
`;

export const SKIN_BODY = /* glsl */`
vec2 uv = vKitUv;
vec3 alb = cAvg.rgb;
cThin = vAux.x; cCurv = vAux.y; s.ao = mix(0.35, 1.0, vAux.w);
float blood = vAux.z;
#ifdef C_MAPS
{
  vec3 bm = texture(cBody, uv).rgb, bn = texture(cBodyN, uv).rgb;
  alb *= bm.r * 1.25;
  alb *= mix(vec3(1.0), vec3(1.06, 0.84, 0.82), kitSat(bm.g - 0.1) * (1.0 - 0.5 * cAvg.w));
  // palms and soles carry less pigment
  alb = mix(alb, mix(alb * vec3(1.08, 1.02, 1.02), vec3(0.42, 0.25, 0.19), 0.55 * cAvg.w), bn.b);
  alb = mix(alb, mix(alb, vec3(0.62, 0.40, 0.38), 0.45 + 0.2 * cAvg.w), bm.b);
  s.rough = mix(s.rough, 0.28, bm.b) + bn.b * 0.05;
  blood = max(blood, bm.g);
  mat3 tb = cTBN(s.P - cameraPosition, s.Ng, uv);
  vec2 tn = (bn.xy * 2.0 - 1.0) * cP2.z;
  #if KIT_Q >= 2
  tn += (texture(cDetail, uv * cP2.w * 1.6).rg * 2.0 - 1.0) * cP.x * 0.5 * (1.0 - bm.b);
  #endif
  s.N = kitNorm(tb * vec3(tn, 1.0));
}
#endif
`;

export const SKIN_COMMON = /* glsl */`
alb = mix(alb, alb * vec3(1.08, 0.78, 0.76), cS1.y * blood);
alb = mix(alb, mix(vec3(kitLum(alb)), alb, 0.45) * vec3(1.02, 1.05, 1.08), cS1.x * (0.5 + 0.5 * blood));
if (cS0.y > 0.0) { float b = smoothstep(0.6, 0.8, cNoise(vRest.xyz * 400.0)); cWet = cS0.y * (0.6 + 0.4 * b); s.rough = mix(s.rough, 0.32, cS0.y * 0.7); }
#ifdef C_MARK
alb *= mix(vec3(1.0), mix(vec3(0.85, 0.8, 0.6), vec3(0.6, 0.42, 0.62), smoothstep(0.2, 0.8, vMark)), kitSat(vMark * 1.3) * cS4.z);
#endif
s.albedo = alb;
cScatter = cP.z * (1.0 - cIn); cThin *= 1.0 - cIn;
cNd = kitNorm(mix(s.Ng, s.N, 0.5));
`;

export const SKIN_DIRECT = /* glsl */`
float nl = dot(s.N, l.L), ng = dot(s.Ng, l.L);
vec3 sh = vec3(l.shadow);
#if KIT_Q >= 2
// red creeps past the edge of a cast shadow
sh = pow(vec3(max(l.shadow, 1e-4)), mix(vec3(1.0), vec3(0.6, 0.95, 1.05), kitSat(cScatter)));
#endif
vec3 E = l.unshadowed * sh;
vec3 d = mix(vec3(kitSat(nl)), cScatterD(nl, ng, 0.25 + 0.75 * cCurv), kitSat(cScatter));
d *= mix(vec3(1.0), cSkinAO(s.ao), 0.35);
vec3 dif = s.albedo * d * E * (l.diffuse * KIT_INV_PI);
#if KIT_Q > 0
float NoL = kitSat(nl);
if (NoL > 0.0) {
  float NoV = max(dot(s.N, s.V), 1e-3);
  vec3 H = kitNorm(s.V + l.L); float NoH = kitSat(dot(s.N, H)), VoH = kitSat(dot(s.V, H));
  float r = max(s.rough, l.type == KIT_KEY ? 0.35 : 0.0);
  if (l.radius > 0.0) r = kitSat(r + l.radius / max(l.dist, 0.2) * 0.5);
  float F = 0.028 + 0.972 * pow(1.0 - VoH, 5.0);
  float sp = cGGX(NoH, NoV, max(NoL, 0.02), r);
  #if KIT_Q >= 2
  sp = mix(sp, cGGX(NoH, NoV, max(NoL, 0.02), r * cP3.y), cP3.x + cWet * 0.4);
  #endif
  sp *= F * NoL * cP.w * cSpecK * smoothstep(-0.05, 0.2, ng) * (1.0 + cWet);
  // fine hairs catch light at grazing angles
  float fz = pow(1.0 - NoV, 4.0) * cP2.y * kitSat(ng * 0.5 + 0.5) * cSpecK;
  specular += cCap(l.color * (sp * l.specular), 3.0) + l.color * mix(vec3(1.0), s.albedo * 2.0, 0.6) * (fz * 0.25 * l.specular * KIT_INV_PI);
  dif *= 1.0 - F * 0.5;
}
#ifdef KIT_HOST
if (cThin > 0.01) dif += cThrough(l.L, s.V, s.Ng) * l.color * mix(s.albedo, vec3(kitLum(s.albedo)), 0.5) * (cP2.x * KIT_INV_PI);
#endif
#endif
diffuse += dif * (1.0 - cIn * 0.7);
`;

export const SKIN_INDIRECT = /* glsl */`
float NoV = max(dot(s.N, s.V), 1e-3);
vec3 occ = cSkinAO(i.ao);
vec3 irr = i.E * KIT_INV_PI;
#if KIT_Q == 0
diffuse += s.albedo * irr * i.ao;
#else
vec2 ab = kitEnvAB(s.rough, NoV);
float k = cP.w * cSpecK * (1.0 + cWet * 0.8);
float F = (0.028 * ab.x + ab.y * mix(0.5, 0.3, cAvg.w)) * k;
vec3 d = s.albedo * irr * occ * (1.0 - F);
// a soft fill that keeps the scene's colour
float fd = kitSat(dot(cNd, cFill.xyz) * 0.6 + 0.4);
d += s.albedo * cFillC.rgb * (fd * fd * KIT_INV_PI) * occ;
#ifndef KIT_HOST
if (cThin > 0.01 && cKeyC.r + cKeyC.g > 0.0) {
  // light through ears and nostrils; visibility is taken on the lit side of the flesh
  float vis = 1.0;
  if (dot(cKey.xyz, kitSunDir()) > 0.99) vis = kitSunShadow(s.P + cKey.xyz * 0.03, cKey.xyz);
  vec3 t = cThrough(cKey.xyz, s.V, s.Ng) * cKeyC.rgb * vis * mix(s.albedo, vec3(kitLum(s.albedo)) * vec3(1.4, 0.95, 0.8), 0.5);
  d += t * (cP2.x * KIT_INV_PI) / (1.0 + kitLum(cKeyC.rgb) / max(cGain.w * 4.0, 0.2));
}
#endif
float rim = pow(1.0 - kitSat(dot(cNd, s.V)), 3.0) * kitSat(cNd.y * 0.5 + 0.7);
d += cRimC.rgb * (s.albedo * 1.5 + 0.03) * (rim * KIT_INV_PI) * i.ao;
d += irr * mix(vec3(1.0), s.albedo * 2.0, 0.6) * (pow(1.0 - NoV, 4.0) * cP2.y * 0.12 * cSpecK) * i.ao;
diffuse += d;
specular += cCap(i.radiance * F * i.specOcc, 1.0) * mix(vec3(1.0), vec3(1.0, 0.93, 0.88), cAvg.w);
#endif
`;

// ------------------------------------------------------------------ mouth
export const MOUTH_DIRECT = /* glsl */`
float nl = kitSat(dot(s.N, l.L) * 0.7 + 0.3);
diffuse += s.albedo * l.color * (nl * l.diffuse * KIT_INV_PI * cM.x);
#if KIT_Q > 0
vec3 H = kitNorm(s.V + l.L); float a = 0.08;
specular += l.color * (kitD_GGX(kitSat(dot(s.N, H)), a) * 0.03 * 0.25 * nl * cM.x * l.specular);
#endif
`;
export const MOUTH_INDIRECT = /* glsl */`
// inside the mouth light is soft, bounced, and a share of what falls on the face
diffuse += s.albedo * mix(i.E, cTot.rgb, 0.6) * (KIT_INV_PI * cM.y) * (0.7 + 0.3 * kitSat(dot(s.N, cFill.xyz) * 0.5 + 0.5));
`;

// ------------------------------------------------------------------ eyes
export const EYE_VPARS = `uniform vec3 cEyeC; uniform mat3 cEyeL, cEyeR; varying vec3 vEye; varying vec3 vEyeV; varying vec4 vEyeH;`;
export const EYE_VERT = `
float sd = aux.x > 0.5 ? 1.0 : -1.0;
vec3 e = normalize(position - vec3(cEyeC.x * sd, cEyeC.yz));
vEye = e;
#ifdef USE_SKINNING
mat3 sm = mat3(modelMatrix) * mat3(skinMatrix);
#else
mat3 sm = mat3(modelMatrix);
#endif
vEyeV = (cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz) * sm;
vEyeH = vec4((sd > 0.0 ? cEyeL : cEyeR) * e, sd);
`;
export const EYE_PARS = /* glsl */`
varying vec3 vEye; varying vec3 vEyeV; varying vec4 vEyeH;
uniform sampler2D cEye; uniform vec3 cIris, cIris2; uniform vec4 cEyeP; uniform vec4 cLids; uniform vec4 cEyeQ; uniform vec2 cBlink; uniform vec3 cFwd;
float cOcc = 1.0, cIrisM = 0.0; vec3 cEmit = vec3(0.0); vec3 cNc = vec3(0.0, 0.0, 1.0), cNi = vec3(0.0, 0.0, 1.0);
vec3 cToLin(vec3 c){ return c * c * (c * 0.305306011 + 0.682171111) + c * 0.012522878; }
`;
export const EYE_SURF = /* glsl */`
vec3 e = normalize(vEye), v = normalize(vEyeV);
const float IR = 0.44;
float r0 = length(e.xy), aa = max(fwidth(r0), 0.003);
vec2 ip = e.xy;
#if KIT_Q > 0
vec3 rd = refract(-v, e, 1.0 / 1.376);
float zp = sqrt(1.0 - IR * IR) - 0.08 * cEyeQ.x;
ip += rd.xy * clamp((zp - e.z) / min(rd.z, -0.15), 0.0, 0.6);
#endif
float soft = max(0.06, aa);
cIrisM = (1.0 - smoothstep(IR - soft, IR + soft * 0.7, r0)) * step(0.0, e.z);
vec2 q = ip / IR; float r = length(q); float pu = cEyeP.x, pr = max(pu, 0.02);
float rr = r < pr ? r / pr * 0.32 : 0.32 + (r - pr) / (1.0 - pr) * 0.68;
vec2 qd = q / max(r, 1e-4); qd.x *= vEyeH.w;
vec2 iu = qd * min(rr, 0.99);
vec3 it = texture(cEye, vec2(0.25 + iu.x * 0.245, 0.5 - iu.y * 0.49)).rgb;
vec3 ic = mix(mix(cIris, cIris2, it.g), cEyeO, cS3.w);
vec3 iris = ic * mix(it.r * 2.0, 0.6 + it.r * 0.8, cS3.w * 0.6);
iris *= 1.0 - 0.55 * smoothstep(0.65, 1.05, r);                     // limbal ring
iris *= 0.8 + 0.35 * smoothstep(0.5, -0.8, q.y);
iris = mix(iris, vec3(0.3, 0.32, 0.34), cEyeQ.z * smoothstep(0.75, 0.95, r) * 0.25);
float pw = max(pu * 0.12, aa / IR);
float open = pu < 0.03 ? 1.0 : smoothstep(pu - pw, pu + pw, r);
iris *= open;
if (cS4.x > 0.0) {
  vec3 gc = cEyeG.r + cEyeG.g + cEyeG.b > 0.0 ? cEyeG : ic / max(max(ic.r, max(ic.g, ic.b)), 1e-3);
  cEmit = gc * cS4.x * (cIrisM * open * (0.5 + it.r) * (1.2 - 0.6 * r) * 2.5 + 0.25 * exp(-max(r0 - IR, 0.0) * 8.0) * (1.0 - cIrisM) * step(0.0, e.z));
}

vec3 h = normalize(vEyeH.xyz); float hx = h.x * vEyeH.w;
float shut = vEyeH.w > 0.0 ? cBlink.x : cBlink.y;
float u = clamp((hx - cLids.x) / (cLids.y - cLids.x), 0.0, 1.0);
float uc = clamp(-cLids.x / (cLids.y - cLids.x), 0.1, 0.9);
float arc = pow(max(u < uc ? sin(1.5708 * u / uc) : sin(1.5708 * (1.0 - u) / (1.0 - uc)), 0.0), 0.7);
float top0 = cLids.z + cEyeP.w, bot0 = cLids.w + cEyeP.w * 0.4;
top0 = mix(top0, bot0 + 0.1, shut);
float mid = mix(bot0, top0, 0.25);
float dTop = mix(mid, top0, arc) - h.y, dBot = h.y - mix(mid, bot0, arc);
float edge = min(u, 1.0 - u);
cOcc = mix(0.2, 1.0, smoothstep(-0.02, 0.42, dTop)) * mix(0.65, 1.0, smoothstep(-0.02, 0.14, dBot)) * mix(0.4, 1.0, smoothstep(0.0, 0.36, edge));
cOcc = mix(1.0, cOcc, cEyeQ.y);

vec2 su = clamp(e.xy, -0.99, 0.99);
vec3 scl = cToLin(texture(cEye, vec2(0.75 + su.x * 0.245 * vEyeH.w, 0.5 - su.y * 0.49)).rgb) * cEyeP.y;
scl = mix(scl * vec3(0.85, 0.88, 0.95), scl, smoothstep(IR, IR * 1.35, r0));
float corner = 1.0 - smoothstep(0.0, 0.35, edge);
scl = mix(scl, scl * vec3(1.0, 0.72, 0.68), clamp(corner * 0.6 + cEyeP.z * 0.6 + cEyeQ.z * 0.15, 0.0, 0.8));
float car = 1.0 - smoothstep(0.0, 0.13, u + (h.y - mid) * 0.1);   // caruncle
scl = mix(scl, vec3(0.26, 0.12, 0.10) * cEyeP.y, car * car * 0.85);
s.albedo = max(mix(scl, iris, cIrisM), vec3(0.004));
// the cornea bulges; the iris is a shallow bowl, so light lands on its far side
vec3 off = s.Ng - cFwd * dot(s.Ng, cFwd);
cNc = kitNorm(s.Ng + off * 0.5 * cIrisM);
cNi = kitNorm(mix(s.Ng, cFwd - off * 1.2, cIrisM));
s.N = s.Ng; s.rough = 0.05;
s.emissive += cEmit * mix(0.5, 1.0, cOcc) / max(cKeyC.w, 0.02);
`;
export const EYE_DIRECT = /* glsl */`
float nl = dot(cNi, l.L);
float wrap = mix(kitSat(nl * 0.65 + 0.35), kitSat(nl * 0.8 + 0.35), cIrisM);
vec3 occ = cOcc + (1.0 - cOcc) * vec3(0.12, 0.06, 0.05);
diffuse += s.albedo * l.color * occ * (wrap * 0.75 * l.diffuse * KIT_INV_PI);
#if KIT_Q > 0
vec3 H = kitNorm(s.V + l.L); float NoH = kitSat(dot(cNc, H));
float a = clamp(0.03 + l.radius / max(l.dist, 0.3) * 0.5, 0.03, 0.12);
float F = 0.025 + 0.975 * pow(1.0 - kitSat(dot(s.V, H)), 5.0);
float g = kitD_GGX(NoH, a) * F * 0.25 / max(dot(s.V, H) * dot(s.V, H), 0.1);
specular += cCap(l.color * g * l.specular, 4.0) * smoothstep(0.25, 0.7, cOcc) * step(0.0, dot(s.Ng, l.L));
#endif
`;
export const EYE_INDIRECT = /* glsl */`
vec3 occ = cOcc + (1.0 - cOcc) * vec3(0.12, 0.06, 0.05);
diffuse += s.albedo * (i.E + cFillC.rgb * 0.6) * occ * KIT_INV_PI;
float NoV = kitSat(dot(cNc, s.V));
float F = 0.025 + 0.6 * pow(1.0 - NoV, 5.0);
vec3 R = reflect(-s.V, cNc);
#if KIT_Q > 0 && !defined(KIT_HOST)
vec3 env = kitReflection(s.P, R, 0.08) * clamp(kitLum(i.E) * KIT_INV_PI / max(kitLum(kitEnv(vec3(0.0, 1.0, 0.0), 1.0)), 1e-3), 0.1, 2.0);
#else
vec3 env = i.radiance;
#endif
float vis = smoothstep(0.2, 0.75, cOcc);
// a small steady catchlight, placed toward the key light and scaled by the light on the face
vec3 kv = mat3(viewMatrix) * cKey.xyz;
vec3 W = kitNorm(vec3(clamp(kv.x, -0.6, 0.6) * 0.5 + (kv.x < 0.0 ? -0.18 : 0.18), 0.3, 0.9));
vec3 Rv = mat3(viewMatrix) * R;
float dd = length(Rv - W), foot = length(fwidth(R));
float rad = 0.085, rr = max(rad, foot);
float win = (1.0 - smoothstep(rr * 0.5, rr * 1.1, dd)) * (rad * rad) / (rr * rr);
specular += env * F * vis * 1.5 + cTot.rgb * (win * cEyeQ.w * (0.4 + 0.6 * cIrisM) * mix(0.5, 1.0, vis) + exp(-dd * dd * 8.0) * 0.025 * vis);
`;

export const TEAR_PARS = `uniform vec4 cEyeP; uniform vec2 cBlink;`;
export const TEAR_SURF = `
float shut = vRest.x > 0.0 ? cBlink.x : cBlink.y;
s.alpha = (1.0 - vKitUv.y) * sin(3.14159 * vKitUv.x) * (1.0 - shut);
s.albedo = vec3(0.0); s.N = kitNorm(s.Ng + vec3(0.0, 0.8, 0.0));`;
export const TEAR_DIRECT = `
vec3 H = kitNorm(s.V + l.L);
specular += cCap(l.color * pow(kitSat(dot(s.N, H)), 60.0) * 0.6, 2.0) + l.color * 0.012;`;
export const TEAR_INDIRECT = `specular += i.radiance * 0.12 + cTot.rgb * 0.01;`;
export const TEAR_OUT = `color *= s.alpha * (1.0 + cEyeP.z * 2.0); alpha = 1.0;`;

// ------------------------------------------------------------------ lashes and stand-in hair
export const LASH_PARS = `uniform sampler2D cTex; uniform vec4 cL; uniform vec2 cBlink;`;
export const LASH_SURF = `
float shut = vRest.x > 0.0 ? cBlink.x : cBlink.y;
s.alpha = kitSat(texture(cTex, vKitUv).r * cL.x * (vAux.x > 0.5 ? 0.55 * (1.0 - shut) : 1.0));
if (s.alpha < 0.02) discard;`;
export const LASH_DIRECT = `diffuse += s.albedo * l.color * 0.12;`;
export const LASH_INDIRECT = `diffuse += s.albedo * i.E * 0.2;`;

export const GROOM_VPARS = `attribute vec3 flow; varying vec3 vFlow; varying vec3 vNw;`;
export const GROOM_VERT = `
#ifdef USE_SKINNING
vFlow = mat3(modelMatrix) * mat3(skinMatrix) * (flow * 2.0 - 1.0);
#else
vFlow = mat3(modelMatrix) * (flow * 2.0 - 1.0);
#endif
vNw = mat3(modelMatrix) * objectNormal;`;
export const GROOM_PARS = `uniform sampler2D cTex, cShell; uniform vec4 cG; varying vec3 vFlow; varying vec3 vNw; vec3 cT; float cShift; float cStrand;`;
export const GROOM_SURF = `
bool shell = vAux.z > 0.5;
vec3 tc = texture(cTex, vKitUv).rgb, ts = texture(cShell, vKitUv).rgb;
vec3 t = shell ? ts : tc;
// the shell thins out strand by strand toward the hairline
float a = shell ? kitSat(vAux.w * 1.5 - 0.25 + (t.r - 0.5) * 0.9 * (1.0 - vAux.w)) : kitSat(t.r * 1.6) * vAux.w;
#ifdef KIT_TAA
if (a < 0.1 + 0.8 * kitNoise()) discard;
#else
if (a < 0.4) discard;
#endif
s.Ng = kitNorm(vNw); s.N = s.Ng;
cT = kitNorm(vFlow - s.N * dot(vFlow, s.N)); cShift = (t.b - 0.5) * 0.3; cStrand = t.g;
s.albedo = (s.albedo + vec3(0.010, 0.008, 0.007)) * (shell ? 0.4 + 1.2 * t.g : 0.7 + 0.5 * t.g) * mix(0.55, 1.1, vAux.x) * (0.93 + 0.14 * vAux.y);
s.ao = mix(0.5, 1.0, vAux.x);`;
export const GROOM_DIRECT = `
float nl = dot(s.N, l.L); float w = kitSat(nl * 0.65 + 0.35);
diffuse += s.albedo * l.color * (w * w * 1.15 * KIT_INV_PI * l.diffuse) * s.ao;
#if KIT_Q > 0
vec3 H = kitNorm(s.V + l.L);
float d1 = dot(kitNorm(cT + s.N * (cShift - 0.08)), H), d2 = dot(kitNorm(cT + s.N * (cShift + 0.12)), H);
float s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), 120.0), s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), 20.0);
vec3 sp = vec3(s1 * 0.012) + s2 * 0.35 * (s.albedo * 1.5 + 0.008) * (0.4 + 1.2 * cStrand);
specular += cCap(l.color * sp * smoothstep(-0.2, 0.4, nl) * s.ao * cG.x * l.specular, 1.2);
#endif`;
export const GROOM_INDIRECT = `diffuse += s.albedo * (i.E + cFillC.rgb * 0.5) * KIT_INV_PI * i.ao; specular += i.radiance * 0.015 * i.ao * cG.x;`;
export const GROOM_SHADOW = `if (vAux.z > 0.5 ? vAux.w < 0.5 : texture(cTex, vKitUv).r < 0.4) discard;`;

// ------------------------------------------------------------------ plain clothing cast supplies itself
export const CLOTH_VPARS = `varying vec3 vRestN;`;
export const CLOTH_VERT = `vRestN = normal;`;
export const CLOTH_PARS = `uniform sampler2D cTex; uniform vec4 cTop, cBot, cCl; varying vec3 vRestN; float cCloth = 1.0;`;
export const CLOTH_SURF = `
float hem = vAux.x, kind = vAux.y;
bool shoe = kind < 0.25, shirt = kind > 0.75;
vec4 rc = shirt ? cTop : cBot;
if (!shoe) s.albedo = mix(s.albedo, rc.rgb, rc.a);
s.ao = vAux.z; cCloth = shoe ? 0.0 : 1.0;
vec3 P = vRest.xyz / cCl.x; vec3 rn = normalize(vRestN);
if (shoe) { s.rough = mix(0.5, 0.8, vAux.w); }
else {
  s.rough = 0.9;
  #if KIT_Q > 0
  vec3 w = pow(abs(rn), vec3(4.0)); w /= w.x + w.y + w.z;
  // folds hang down the trunk and legs and run around the arms
  float sc = shirt ? 1.3 : 1.8;
  vec3 a = texture(cTex, P.zy * sc).rgb, b = texture(cTex, P.xz * sc).rgb, c = texture(cTex, P.xy * sc + 0.37).rgb;
  vec3 t = a * w.x + b * w.y + c * w.z;
  vec3 dn = vec3(0.0, a.y - 0.5, a.x - 0.5) * w.x + vec3(b.x - 0.5, 0.0, b.y - 0.5) * w.y + vec3(c.x - 0.5, c.y - 0.5, 0.0) * w.z;
  s.N = kitNorm(s.N - dn * 0.8 * cCl.y);
  s.albedo *= 0.9 + 0.2 * t.b;
  // a band at each hem with a line of stitching
  float band = 1.0 - smoothstep(0.16, 0.2, hem);
  float seam = exp(-pow((hem - 0.2) / 0.025, 2.0));
  s.albedo *= (1.0 - 0.08 * band) * (1.0 - 0.3 * seam);
  #endif
}
`;
export const CLOTH_DIRECT = `
float nl = dot(s.N, l.L);
float d = mix(kitSat(nl), kitSat(nl * 0.8 + 0.2) * 0.9, cCloth);
diffuse += s.albedo * l.color * (d * l.diffuse * KIT_INV_PI) * mix(1.0, s.ao, 0.5);
#if KIT_Q > 0
float NoV = max(dot(s.N, s.V), 1e-3);
if (cCloth > 0.5) specular += l.color * (s.albedo * 0.8 + 0.03) * (pow(1.0 - NoV, 3.0) * kitSat(nl * 0.6 + 0.4) * 0.5 * KIT_INV_PI * l.specular);
else { vec3 H = kitNorm(s.V + l.L); float a = s.rough * s.rough; specular += l.color * (kitD_GGX(kitSat(dot(s.N, H)), a) * 0.01 * kitSat(nl) * l.specular); }
#endif`;
export const CLOTH_INDIRECT = `
diffuse += s.albedo * (i.E + cFillC.rgb * 0.4) * KIT_INV_PI * kitMultiBounce(i.ao, s.albedo);
#if KIT_Q > 0
float fr = pow(1.0 - kitSat(dot(s.N, s.V)), 3.0);
diffuse += cRimC.rgb * (s.albedo * 1.5 + 0.03) * (fr * KIT_INV_PI) * i.ao;
specular += (cCloth > 0.5 ? i.E * KIT_INV_PI * (s.albedo + 0.05) * fr * 0.3 : i.radiance * (0.04 + 0.2 * fr)) * i.ao;
#endif`;
