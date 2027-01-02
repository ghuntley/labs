// GLSL for screen-space lighting and the post chain.
import { VOLUME_LIB, SHADOW_BASE, SHADOW_TEXELS, LIGHT_TEXELS, MAX_CASCADES } from './glsl.js';
import { LUT_SIZE, LOG_MIN, LOG_MAX } from '../../core/grade.js';

export const MAX_FOGV = 4, MAX_SHAFTS = 4;
const SAFE = `vec3 safe(vec3 c){ uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.0) : clamp(c, 0.0, 256.0); }
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;
export const DEPTH = SAFE + `
uniform highp sampler2D tDepth; uniform vec4 cam; uniform vec2 camO; // near, far, tanX, tanY; shift of an off-centre projection
float linZ(float d){ return cam.x / ((1.0 - d) + d * (cam.x / cam.y)); }
float zAt(vec2 uv){ return linZ(textureLod(tDepth, uv, 0.0).r); }
vec3 vpos(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0 + camO) * cam.zw * z, -z); }
vec2 toUv(vec3 p){ return (p.xy / (max(-p.z, 1e-4) * cam.zw) - camO) * 0.5 + 0.5; }
`;

export const COPY = SAFE + `uniform sampler2D tSrc; void main(){ gl_FragColor = vec4(safe(texture2D(tSrc, vUv).rgb), 1.0); }`;
export const COPY_DEPTH = DEPTH + `void main(){ gl_FragColor = vec4(min(zAt(vUv), 60000.0), 0.0, 0.0, 1.0); }`;
// Half-size colour with linear depth in alpha.
export const PREP = DEPTH + `uniform sampler2D tColor; uniform vec2 texel;
void main(){ vec2 o = texel * 0.5;
  float z = min(min(zAt(vUv + vec2(-o.x, -o.y)), zAt(vUv + vec2(o.x, -o.y))), min(zAt(vUv + vec2(-o.x, o.y)), zAt(vUv + o)));
  gl_FragColor = vec4(min(safe(texture2D(tColor, vUv).rgb), vec3(32.0)), min(z, 60000.0)); }`;

// GTAO + contact shadows. Out: r ao, g sun visibility, b local light visibility, a depth.
export const OCCLUSION = DEPTH + `
uniform highp sampler2D tPrep; uniform vec2 texel;
uniform vec4 aoP;  // radius, strength, frame, max radius in uv
uniform vec4 csP;  // length, thickness, strength, sun on
uniform vec3 sunV; uniform vec4 keyV; // view-space sun dir; key light pos + on
float Z(vec2 uv){ return textureLod(tPrep, uv, 0.0).a; }
float march(vec3 o, vec3 d, float len, float j, float z){
#if CSTEPS > 0
  float occ = 0.0, bias = 0.008 + z * 0.002, thick = csP.y + z * 0.01;
  for (int i = 0; i < CSTEPS; i++) {
    float t = (float(i) + j) / float(CSTEPS); t *= 0.5 + 0.5 * t;
    vec3 p = o + d * (len * t + bias);
    if (p.z > -cam.x) break;
    vec2 uv = toUv(p); if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
    float dz = -p.z - Z(uv);
    if (dz > bias && dz < thick) {
      vec2 e = smoothstep(vec2(0.0), vec2(0.05), uv) * smoothstep(vec2(0.0), vec2(0.05), 1.0 - uv);
      occ = max(occ, (1.0 - smoothstep(0.5, 1.0, t)) * (1.0 - smoothstep(thick * 0.6, thick, dz)) * e.x * e.y);
    }
  }
  return occ;
#else
  return 0.0;
#endif
}
void main(){
  float z = Z(vUv);
  gl_FragColor = vec4(1.0, 1.0, 1.0, z);
  if (z > min(cam.y * 0.95, 150.0)) return;
  vec3 P = vpos(vUv, z); vec2 dx = vec2(texel.x, 0.0), dy = vec2(0.0, texel.y);
  vec3 l = vpos(vUv - dx, Z(vUv - dx)), r = vpos(vUv + dx, Z(vUv + dx)), b = vpos(vUv - dy, Z(vUv - dy)), t = vpos(vUv + dy, Z(vUv + dy));
  vec3 N = cross(abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P, abs(b.z - P.z) < abs(t.z - P.z) ? P - b : t - P);
  float nl = dot(N, N); if (nl < 1e-30) return; N *= inversesqrt(nl);
  vec3 V = normalize(-P);
  float n1 = ign(gl_FragCoord.xy + aoP.z * 5.588), n2 = ign(gl_FragCoord.yx * 1.37 + 17.0 + aoP.z * 3.17);
  float vis = 1.0;
#if SLICES > 0
  if (aoP.y > 0.0) {
    // The radius grows with distance so that buildings get broad occlusion and props fine contact.
    float R = aoP.x * (1.0 + z * 0.06);
    vec2 ruv = R / (cam.zw * z) * 0.5; if (ruv.y > aoP.w) { R *= aoP.w / ruv.y; ruv *= aoP.w / ruv.y; }
    if (ruv.y > texel.y * 1.5) {
      float acc = 0.0, fall = 0.6 * R, fmul = -1.0 / fall, fadd = (R - fall) / fall + 1.0;
      for (int s = 0; s < SLICES; s++) {
        float phi = (float(s) + n1) / float(SLICES) * 3.14159265; vec2 dir = vec2(cos(phi), sin(phi));
        vec3 D = vec3(dir, 0.0), ortho = D - dot(D, V) * V, axis = normalize(cross(ortho, V));
        vec3 pN = N - axis * dot(N, axis); float pl = length(pN);
        float cosN = clamp(dot(pN, V) / max(pl, 1e-4), 0.0, 1.0), n = sign(dot(ortho, pN)) * acos(cosN);
        vec2 low = vec2(cos(n + 1.5707963), cos(n - 1.5707963)), hc = low;
        for (int i = 0; i < STEPS; i++) {
          float f = (float(i) + n2) / float(STEPS); f = f * f;
          vec2 off = dir * (ruv * f + texel * 1.3);
          vec3 S1 = vpos(vUv + off, Z(vUv + off)) - P, S2 = vpos(vUv - off, Z(vUv - off)) - P;
          float d1 = max(length(S1), 1e-5), d2 = max(length(S2), 1e-5);
          vec2 wt = clamp(vec2(d1, d2) * fmul + fadd, 0.0, 1.0);
          hc = max(hc, mix(low, vec2(dot(S1 / d1, V), dot(S2 / d2, V)), wt));
        }
        pl = mix(pl, 1.0, 0.05);
        float h1 = n + clamp(-acos(clamp(hc.y, -1.0, 1.0)) - n, -1.5707963, 1.5707963), h2 = n + clamp(acos(clamp(hc.x, -1.0, 1.0)) - n, -1.5707963, 1.5707963), sn = sin(n);
        acc += pl * 0.25 * ((cosN + 2.0 * h1 * sn - cos(2.0 * h1 - n)) + (cosN + 2.0 * h2 * sn - cos(2.0 * h2 - n)));
      }
      vis = max(pow(clamp(acc / float(SLICES), 0.0, 1.0), aoP.y), 0.04);
      vis = mix(vis, 1.0, smoothstep(90.0, 150.0, z));
    }
  }
#endif
  float sv = 1.0, kv = 1.0;
  if (csP.z > 0.0 && z < 40.0) {
    vec3 O = P + N * (0.01 + z * 0.002); float fade = csP.z * (1.0 - smoothstep(25.0, 40.0, z)), len = csP.x * (1.0 + z * 0.04);
    if (csP.w > 0.5) { float d = dot(N, sunV); if (d > 0.0) sv = 1.0 - march(O, sunV, len, n1, z) * fade * smoothstep(0.0, 0.25, d); }
    if (keyV.w > 0.5) { vec3 L = keyV.xyz - P; float dist = length(L); L /= max(dist, 1e-3); float d = dot(N, L);
      if (d > 0.0) kv = 1.0 - march(O, L, min(len * 1.5, dist * 0.7), n2, z) * fade * smoothstep(0.05, 0.35, d); }
  }
  gl_FragColor = vec4(vis, sv, kv, z);
}`;
export const OCC_BLUR = `uniform highp sampler2D tSrc; uniform vec2 dir;
void main(){ vec4 c = textureLod(tSrc, vUv, 0.0); vec3 s = c.rgb; float w = 1.0;
  for (int i = 1; i <= 3; i++) for (int k = -1; k <= 1; k += 2) {
    vec4 t = textureLod(tSrc, vUv + dir * float(i * k), 0.0);
    float wt = exp(-float(i * i) * 0.12) * clamp(1.0 - abs(t.a - c.a) / (0.04 * c.a + 0.03), 0.0, 1.0); s += t.rgb * wt; w += wt; }
  gl_FragColor = vec4(s / w, c.a); }`;

// Optional one-bounce screen-space gather.
export const SSGI = DEPTH + `uniform highp sampler2D tPrep; uniform float frame;
void main(){ vec4 c = textureLod(tPrep, vUv, 0.0); float z = c.a; if (z > 60.0) { gl_FragColor = vec4(0.0); return; }
  vec3 P = vpos(vUv, z); vec2 px = 1.0 / vec2(textureSize(tPrep, 0));
  vec3 N = normalize(cross(vpos(vUv + vec2(px.x, 0.0), textureLod(tPrep, vUv + vec2(px.x, 0.0), 0.0).a) - P, vpos(vUv + vec2(0.0, px.y), textureLod(tPrep, vUv + vec2(0.0, px.y), 0.0).a) - P));
  float R = 2.5, n = ign(gl_FragCoord.xy + frame * 5.588) * 6.283; vec2 ruv = min(R / (cam.zw * z) * 0.5, vec2(0.25)); vec3 acc = vec3(0.0);
  for (int i = 0; i < 12; i++) { float f = (float(i) + 0.5) / 12.0, a = n + float(i) * 2.39996; vec2 uv = vUv + vec2(cos(a), sin(a)) * ruv * f;
    vec4 s = textureLod(tPrep, uv, 0.0); vec3 d = vpos(uv, s.a) - P; float l = length(d) + 1e-4;
    acc += min(s.rgb, vec3(6.0)) * max(dot(N, d / l), 0.0) * clamp(1.0 - l / (R * 1.5), 0.0, 1.0); }
  gl_FragColor = vec4(acc / 12.0 * 2.0, z); }`;

// Ray-marched media: global haze, local fog volumes and authored shafts.
export const VOLUME = DEPTH + VOLUME_LIB + `
uniform mat4 camWorld; uniform sampler2D tNoise;
uniform vec4 v0; // density, anisotropy, ambient, max distance
uniform vec4 v1; // sun gain, light gain, noise, frame
uniform vec4 v2; // base height, falloff, 1/ceiling, sun visibility outside cascades
uniform vec4 v3; // fog volume count, shaft count, extinction, near fade
uniform vec4 v4; // isotropic share, 0, 0, 0
uniform vec3 tint;
uniform vec4 fA[${MAX_FOGV}], fB[${MAX_FOGV}], fC[${MAX_FOGV}], fD[${MAX_FOGV}]; // centre+density, half+falloff, colour+noise, emissive+sphere
uniform vec4 sA[${MAX_SHAFTS}], sB[${MAX_SHAFTS}], sC[${MAX_SHAFTS}], sD[${MAX_SHAFTS}], sE[${MAX_SHAFTS}];
float hg(float c, float g){ float g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5); }
// Two lobes; the isotropic share keeps shafts visible from the side and the cap stops a veil toward the sun.
float phase(float c){ return min(mix(hg(c, v0.y), 0.0795775, v4.x), 0.6); }
float nz(vec3 w){ vec3 p = w * 0.05 + kitWind() * kitTime() * 0.01; return textureLod(tNoise, p.xz + p.y * 0.61, 0.0).r * 0.6 + textureLod(tNoise, p.xy * 2.1 + p.z * 0.7, 0.0).g * 0.4; }
float tap(int t, vec3 c){ vec4 r = kitFetch(${SHADOW_BASE} + t * ${SHADOW_TEXELS} + 4);
#ifdef KIT_SHADOWS
  return texture(kitShadowMap, vec3(r.xy + c.xy * r.zw, c.z - 0.0004));
#else
  return 1.0;
#endif
}
float sunVis(vec3 w){
#ifdef KIT_SHADOWS
  int n = int(KG_SUN.w + 0.5);
  for (int i = 0; i < KIT_N(${MAX_CASCADES}); i++) { if (i >= n) break; vec3 c = kit_shCoord(i, w);
    if (all(lessThan(abs(c.xy - 0.5), vec2(0.495))) && c.z < 1.0 && c.z > 0.0) return mix(1.0, tap(i, c), KG_SUNC.w); }
#endif
  return KG_VOL3.y > 0.5 ? kit_volSun : v2.w;
}
float localVis(vec3 w){
#ifdef KIT_SHADOWS
  int t = kit_shadowTile; if (t < 0) return 1.0;
  if ((kit_lightFlags & 64) != 0) { vec3 d = w - kit_lightPos, a = abs(d); t += a.x >= a.y && a.x >= a.z ? (d.x > 0.0 ? 0 : 1) : a.y >= a.z ? (d.y > 0.0 ? 2 : 3) : (d.z > 0.0 ? 4 : 5); }
  vec3 c = kit_shCoord(t, w); if (any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)))) return 1.0;
  return tap(t, c);
#else
  return 1.0;
#endif
}
void main(){
  float z = min(zAt(vUv), cam.y); vec3 vp = vpos(vUv, z); float rayLen = length(vp);
  vec3 rd = normalize(mat3(camWorld) * vp), ro = camWorld[3].xyz;
  float maxT = min(rayLen, v0.w), j = ign(gl_FragCoord.xy + v1.w * 5.588);
  vec3 acc = vec3(0.0); float T = 1.0, sp = phase(dot(rd, KG_SUN.xyz)), prev = 0.0;
  int nf = int(v3.x + 0.5);
  if (v0.x > 0.0 || nf > 0) for (int i = 0; i < KIT_N(STEPS); i++) {
    float f1 = (float(i) + 1.0) / float(STEPS), t1 = maxT * f1 * (0.35 + 0.65 * f1), dt = t1 - prev, t = prev + dt * j; prev = t1;
    vec3 w = ro + rd * t;
    float n = v1.z > 0.0 || nf > 0 ? nz(w) : 0.5;
    float d = v0.x * (v2.y > 0.0 ? exp(clamp(-(w.y - v2.x) * v2.y, -12.0, 3.0)) : 1.0) * mix(1.0, smoothstep(0.2, 0.8, n) * 2.0, v1.z);
    vec3 alb = tint * d, em = vec3(0.0);
    for (int k = 0; k < ${MAX_FOGV}; k++) { if (k >= nf) break;
      vec3 q = (w - fA[k].xyz) / fB[k].xyz; float e = fD[k].w > 0.5 ? 1.0 - length(q) : 1.0 - max(abs(q.x), max(abs(q.y), abs(q.z)));
      if (e <= 0.0) continue;
      float ld = fA[k].w * smoothstep(0.0, max(fB[k].w, 1e-3), e) * mix(1.0, smoothstep(0.25, 0.75, n) * 2.0, fC[k].w);
      d += ld; alb += fC[k].rgb * ld; em += fD[k].rgb * ld; }
    if (d < 1e-6) continue;
    alb /= d; em /= d;
    d *= smoothstep(0.0, max(v3.w, 1e-3), t);
    if (d < 1e-6) continue;
    kit_loadField(w);
    vec3 L = kit_vc0 * KIT_INV_PI * v0.z;
    if (v1.x > 0.0) {
      float sv = sunVis(w);
      #if STEPS >= 16
      // a second tap inside the step resolves thinner shafts
      sv = 0.5 * (sv + sunVis(ro + rd * (prev - dt + dt * fract(j + 0.5))));
      #endif
      if (sv > 0.0 && v1.z > 0.0) { // streaks running along the beam
        vec3 sd = KG_SUN.xyz, ta = normalize(cross(sd, abs(sd.y) > 0.99 ? vec3(1, 0, 0) : vec3(0, 1, 0))), tb = cross(sd, ta);
        vec2 q = vec2(dot(w, ta), dot(w, tb));
        float st = textureLod(tNoise, q * 0.11 + kitTime() * 0.002, 0.0).b * 0.65 + textureLod(tNoise, q * 0.37, 0.0).r * 0.35;
        sv *= mix(1.0, 0.25 + 1.6 * smoothstep(0.3, 0.75, st), clamp(v1.z * 1.6, 0.0, 1.0));
      }
      L += KG_SUNC.rgb * (sv * sp * v1.x);
    }
    if (v1.y > 0.0) {
      int cnt = min(kitLightCount(w), LCNT); KitLight l;
      for (int k = 0; k < KIT_N(LCNT); k++) { if (k >= cnt) break; int li = kit_lightIndex(k); if (li < 0) break;
        float g = kitFetch(li * ${LIGHT_TEXELS} + 4).z; if (g <= 0.0) continue;
        kit_bakedHere = 0.0; if (!kit_evalLight(li, w, l)) continue;
        float soft = (l.dist * l.dist) / (l.dist * l.dist + 0.35 + dt * dt * 0.25);
        L += min(l.color * soft, vec3(16.0)) * (localVis(w) * phase(dot(rd, l.L)) * g * v1.y); }
    }
    float tr = exp(-d * dt);
    acc += T * (L * alb + em) * (1.0 - tr); T *= tr;
  }
  int ns = int(v3.y + 0.5);
  for (int k = 0; k < ${MAX_SHAFTS}; k++) { if (k >= ns) break;
    // sA origin+length, sB axis+spread, sC right+halfwidth, sD up+halfheight, sE colour + (softness, round in sign)
    vec3 A = sB[k].xyz; float len = sA[k].w; vec3 c = sA[k].xyz + A * len * 0.5; float R = length(vec3(sC[k].w, sD[k].w, len * 0.5)) + sB[k].w * len;
    vec3 oc = ro - c; float b = dot(oc, rd), h = b * b - dot(oc, oc) + R * R; if (h <= 0.0) continue; h = sqrt(h);
    float ta = max(-b - h, 0.0), tb = min(-b + h, rayLen); if (tb <= ta) continue;
    float dt = (tb - ta) / 12.0, s = 0.0, soft = abs(sE[k].w);
    for (int i = 0; i < 12; i++) { vec3 w = ro + rd * (ta + (float(i) + j) * dt), q = w - sA[k].xyz; float a = dot(q, A); if (a < 0.0 || a > len) continue;
      vec2 e = vec2(dot(q, sC[k].xyz), dot(q, sD[k].xyz)) / (vec2(sC[k].w, sD[k].w) + sB[k].w * a);
      float r = sE[k].w < 0.0 ? length(e) : max(abs(e.x), abs(e.y));
      float m = (1.0 - smoothstep(1.0 - soft, 1.0, r)) * smoothstep(0.0, 0.08, a / len) * pow(1.0 - a / len, 1.5);
      s += m * (0.6 + 0.8 * nz(w * 2.0)); }
    acc += sE[k].rgb * s * dt * 0.08 * (0.4 + 4.0 * hg(dot(rd, -A), 0.5));
  }
  // Highlights of in-scatter roll off so that haze never turns into a veil.
  float la = lum(acc) * v2.z; if (la > 0.5) { float e = la - 0.5; acc *= (0.5 + e / (1.0 + e * 1.5)) / la; }
  gl_FragColor = vec4(safe(acc), (1.0 - T) * v3.z);
}`;
export const VOL_BLUR = DEPTH + `uniform sampler2D tSrc; uniform vec2 dir;
void main(){ float z = zAt(vUv); vec4 s = texture2D(tSrc, vUv); float w = 1.0;
  for (int i = 1; i <= 3; i++) for (int k = -1; k <= 1; k += 2) { vec2 uv = vUv + dir * float(i * k);
    float wt = exp(-float(i * i) * 0.22) * clamp(1.0 - abs(zAt(uv) - z) / (0.1 * z + 0.1), 0.0, 1.0); s += texture2D(tSrc, uv) * wt; w += wt; }
  gl_FragColor = s / w; }`;

// Applies volumetrics (and, without forward application, occlusion) with depth-aware upsampling.
export const COMPOSE = DEPTH + `uniform sampler2D tColor, tVol, tOcc, tGI; uniform vec2 volTexel; uniform vec4 cp; // vol on, post ao, ssgi, exposure
void main(){ vec3 c = safe(texture2D(tColor, vUv).rgb); float z = zAt(vUv);
  if (cp.y > 0.0) { vec4 o = texture2D(tOcc, vUv); c *= mix(1.0, o.r, cp.y * (1.0 - smoothstep(2.0, 8.0, lum(c) * cp.w))); }
  if (cp.z > 0.0) c += texture2D(tGI, vUv).rgb * cp.z * clamp(c / max(lum(c), 1e-3) * 0.25, 0.0, 0.6);
  if (cp.x > 0.5) {
    vec2 st = vUv / volTexel - 0.5, f = fract(st), base = (floor(st) + 0.5) * volTexel; vec4 v = vec4(0.0); float ws = 0.0;
    for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)), uv = base + o * volTexel;
      float w = ((o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) + 0.01) / (0.01 + abs(zAt(uv) - z) / z * 4.0); v += texture2D(tVol, uv) * w; ws += w; }
    v /= ws; c = c * (1.0 - v.a) + v.rgb; }
  gl_FragColor = vec4(c, 1.0); }`;

const VEL = `uniform mat4 reproj; uniform sampler2D tVel; uniform float hasVel;
vec2 velAt(vec2 uv, float d){
  if (hasVel > 0.5) { vec4 v = textureLod(tVel, uv, 0.0); if (v.z > 0.5) return v.xy; }
  vec4 p = reproj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.w > 0.0 ? uv - (p.xy / p.w * 0.5 + 0.5) : vec2(0.0); }`;

export const TAA = DEPTH + VEL + `
uniform sampler2D tColor, tHist; uniform vec2 texel; uniform vec4 tp; // blend, reset, exposure, 0
vec3 tm(vec3 c){ c *= tp.z; return c / (1.0 + lum(c)); }
vec3 itm(vec3 c){ return c / max(1.0 - lum(c), 1e-3) / tp.z; }
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 rgc(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 hist(vec2 uv){ // 5-tap Catmull-Rom
  vec2 sz = 1.0 / texel, p = uv * sz, t1 = floor(p - 0.5) + 0.5, f = p - t1;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
  vec2 a = (t1 - 1.0) * texel, b = (t1 + 2.0) * texel, m = (t1 + w2 / w12) * texel;
  vec3 s = textureLod(tHist, vec2(m.x, a.y), 0.0).rgb * (w12.x * w0.y) + textureLod(tHist, vec2(a.x, m.y), 0.0).rgb * (w0.x * w12.y) + textureLod(tHist, m, 0.0).rgb * (w12.x * w12.y)
    + textureLod(tHist, vec2(b.x, m.y), 0.0).rgb * (w3.x * w12.y) + textureLod(tHist, vec2(m.x, b.y), 0.0).rgb * (w12.x * w3.y);
  return max(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0); }
void main(){
  vec3 cur = safe(textureLod(tColor, vUv, 0.0).rgb);
  if (tp.y > 0.5) { gl_FragColor = vec4(cur, 1.0); return; }
  vec3 m1 = vec3(0.0), m2 = vec3(0.0); float best = 2.0; vec2 buv = vUv;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 uv = vUv + vec2(x, y) * texel;
    vec3 c = ycc(tm(safe(textureLod(tColor, uv, 0.0).rgb))); m1 += c; m2 += c * c;
    float d = textureLod(tDepth, uv, 0.0).r; if (d < best) { best = d; buv = uv; } }
  m1 /= 9.0; vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  vec2 vel = velAt(buv, best), huv = vUv - vel;
  if (any(lessThan(huv, vec2(0.0))) || any(greaterThan(huv, vec2(1.0)))) { gl_FragColor = vec4(cur, 1.0); return; }
  float speed = length(vel / texel);
  float g = mix(1.5, 1.0, clamp(speed / 8.0, 0.0, 1.0)) + tp.w;
  vec3 h = ycc(tm(safe(hist(huv)))), ext = sd * g + 0.002, dv = h - m1, u = abs(dv / ext); float mx = max(u.x, max(u.y, u.z));
  if (mx > 1.0) h = m1 + dv / mx;
  float a = mix(tp.x, 0.25, clamp(speed / 30.0, 0.0, 1.0));
  if (hasVel > 0.5) a = mix(a, 0.8, clamp(textureLod(tVel, vUv, 0.0).a, 0.0, 1.0));
  gl_FragColor = vec4(itm(rgc(mix(h, ycc(tm(cur)), a))), 1.0); }`;

export const MBLUR = DEPTH + VEL + `uniform sampler2D tColor; uniform vec4 mb; // shutter, max length, aspect
void main(){ float d = textureLod(tDepth, vUv, 0.0).r; vec2 vel = velAt(vUv, d) * mb.x; float l = length(vel * vec2(mb.z, 1.0));
  if (l > mb.y) vel *= mb.y / l;
  if (l < 0.0008) { gl_FragColor = vec4(texture2D(tColor, vUv).rgb, 1.0); return; }
  float z = linZ(d), j = ign(gl_FragCoord.xy) - 0.5, w = 0.0; vec3 s = vec3(0.0);
  for (int i = 0; i < TAPS; i++) { vec2 uv = vUv + vel * ((float(i) + 0.5 + j) / float(TAPS) - 0.5); float k = zAt(uv) < z * 0.85 ? 0.25 : 1.0; s += min(texture2D(tColor, uv).rgb, vec3(32.0)) * k; w += k; }
  gl_FragColor = vec4(s / w, 1.0); }`;

const COC = `uniform vec4 dof; uniform vec3 dof2; // half depth of the sharp band, near weight, far weight
float coc(float z){ z = max(z, 0.05); float c = 1.0 - dof.x / z, m = max(abs(c) - dof2.x / z, 0.0) * dof.y; return clamp(c < 0.0 ? -m * dof2.y : m * dof2.z, -dof.z, dof.z); }`;
export const DOF_PREP = DEPTH + COC + `uniform sampler2D tColor; uniform vec2 texel;
void main(){ vec3 s = vec3(0.0); float lo = 1e3, sum = 0.0;
  for (int i = 0; i < 4; i++) { vec2 uv = vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * texel; s += min(texture2D(tColor, uv).rgb * dof.w, vec3(24.0)); float k = coc(zAt(uv)); lo = min(lo, k); sum += k; }
  gl_FragColor = vec4(s * 0.25 / dof.w, lo < -0.5 ? lo : sum * 0.25); }`;
export const DOF_GATHER = `uniform sampler2D tSrc; uniform vec2 texel; uniform vec4 dof;
void main(){ vec4 c = texture2D(tSrc, vUv); float cc = c.a, R = dof.z; vec3 acc = c.rgb; float w = 1.0, near = 0.0, rot = ign(gl_FragCoord.xy) * 6.2831;
  for (int i = 0; i < TAPS; i++) { float r = sqrt((float(i) + 0.5) / float(TAPS)) * R, a = float(i) * 2.39996323 + rot;
    vec4 s = texture2D(tSrc, vUv + vec2(cos(a), sin(a)) * r * texel); float sc = s.a > cc ? min(s.a, abs(cc) * 2.0) : s.a;
    float m = smoothstep(r - 0.75, r + 0.75, abs(sc)); acc += mix(acc / w, s.rgb, m); w += 1.0; if (s.a < -0.5) near += m; }
  gl_FragColor = vec4(acc / w, max(smoothstep(0.4, 1.6, abs(cc)), clamp(near / float(TAPS) * 2.5, 0.0, 1.0))); }`;
export const DOF_MIX = DEPTH + COC + `uniform sampler2D tColor, tDof; uniform vec2 texel;
void main(){ vec4 b = (texture2D(tDof, vUv + texel * 0.5) + texture2D(tDof, vUv - texel * 0.5) + texture2D(tDof, vUv + vec2(texel.x, -texel.y) * 0.5) + texture2D(tDof, vUv + vec2(-texel.x, texel.y) * 0.5)) * 0.25;
  float k = abs(coc(zAt(vUv))); gl_FragColor = vec4(mix(texture2D(tColor, vUv).rgb, b.rgb, max(smoothstep(0.4, 1.6, k), b.a * step(k, 1.6) * smoothstep(0.3, 1.0, b.a))), 1.0); }`;

// Bloom: 13-tap downsample with a soft threshold on the first level, tent upsample.
export const DOWN = SAFE + `uniform sampler2D tSrc; uniform vec2 texel; uniform vec4 bp; // threshold, knee, first, exposure
vec3 S(float x, float y){ return texture2D(tSrc, vUv + vec2(x, y) * texel).rgb; }
float kw(vec3 c){ return 1.0 / (1.0 + lum(c)); }
void main(){ vec3 a = S(-2., 2.), b = S(0., 2.), c = S(2., 2.), d = S(-2., 0.), e = S(0., 0.), f = S(2., 0.), g = S(-2., -2.), h = S(0., -2.), i = S(2., -2.), j = S(-1., 1.), k = S(1., 1.), l = S(-1., -1.), m = S(1., -1.), o;
  if (bp.z > 0.5) { float x = bp.w;
    vec3 g0 = safe((j + k + l + m) * 0.25) * x, g1 = safe((a + b + d + e) * 0.25) * x, g2 = safe((b + c + e + f) * 0.25) * x, g3 = safe((d + e + g + h) * 0.25) * x, g4 = safe((e + f + h + i) * 0.25) * x;
    float w0 = kw(g0) * 0.5, w1 = kw(g1) * 0.125, w2 = kw(g2) * 0.125, w3 = kw(g3) * 0.125, w4 = kw(g4) * 0.125;
    o = min((g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4), vec3(48.0));
    float br = max(o.r, max(o.g, o.b)), rq = clamp(br - bp.x + bp.y, 0.0, 2.0 * bp.y); rq = rq * rq / (4.0 * bp.y + 1e-4);
    // a small share of all light scatters in the lens, as in a real one
    o = o * (max(rq, br - bp.x) / max(br, 1e-4)) + o * 0.12;
  } else o = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  gl_FragColor = vec4(o, 1.0); }`;
export const UP = `uniform sampler2D tSrc, tBase; uniform vec2 texel; uniform float spread;
vec3 S(float x, float y){ return texture2D(tSrc, vUv + vec2(x, y) * texel).rgb; }
void main(){ vec3 s = S(0., 0.) * 4.0 + (S(1., 0.) + S(-1., 0.) + S(0., 1.) + S(0., -1.)) * 2.0 + S(1., 1.) + S(-1., 1.) + S(1., -1.) + S(-1., -1.);
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, s / 16.0, spread), 1.0); }`;

// Local exposure: a blurred log-luminance base layer. Large-scale contrast is reduced, detail is kept.
// r = edge-aware base, g = wide blur.
export const LOCAL_DOWN = SAFE + `uniform sampler2D tSrc; uniform vec2 texel;
void main(){ float s = 0.0; for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { vec2 o = (vec2(float(i), float(j)) - 1.5) * 0.25;
  s += log2(clamp(lum(safe(textureLod(tSrc, vUv + o * texel, 0.0).rgb)), 2e-4, 256.0)); } s /= 16.0; gl_FragColor = vec4(s, s, 0.0, 1.0); }`;
export const LOCAL_BLUR = `uniform sampler2D tSrc; uniform vec2 dir;
void main(){ vec2 c = textureLod(tSrc, vUv, 0.0).rg, s = vec2(0.0), w = vec2(0.0);
  for (int i = -6; i <= 6; i++) { vec2 v = textureLod(tSrc, vUv + dir * float(i), 0.0).rg; float g = exp(-float(i * i) / 18.0), d = v.r - c.r;
    vec2 k = vec2(g * exp(-d * d * 0.5), g); s += v * k; w += k; }
  gl_FragColor = vec4(s / w, 0.0, 1.0); }`;

// Meter: log2 luminance packed into 16 bits, plus subject coverage.
export const METER = SAFE + `uniform sampler2D tSrc; uniform vec2 cell; uniform vec4 subj[${2}];
void main(){ float s = 0.0; for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) s += log2(clamp(lum(safe(textureLod(tSrc, vUv + (vec2(float(i), float(j)) - 1.5) * 0.25 * cell, 0.0).rgb)), 0.0002, 200.0));
  float v = clamp((s / 16.0 + 13.0) / 21.0, 0.0, 1.0) * 255.0; float m = 0.0;
  for (int i = 0; i < 2; i++) if (subj[i].w > 0.0) m = max(m, subj[i].w * (1.0 - smoothstep(0.6, 1.2, length((vUv - subj[i].xy) / max(subj[i].z, 1e-3) * vec2(cell.y / cell.x, 1.0)))));
  gl_FragColor = vec4(floor(v) / 255.0, fract(v), m, 1.0); }`;

export const FINAL = SAFE + `
#ifndef RTAPS
#define RTAPS 8
#endif

uniform sampler2D tColor, tBloom, tBlur; uniform highp sampler3D tLut; uniform vec2 texel;
uniform vec4 L0; // exposure, bloom, sharpen, aspect
uniform vec4 L1; // vignette, grain, aberration, time
uniform vec4 L2; // desaturate, blur, distort, letterbox
uniform vec4 cFade, cFlash, cDamage, cTint; uniform vec4 L3; // frost, wet, extra vignette, heat
uniform vec4 L4; uniform vec4 waves[4]; // glitch; waves: uv, radius, strength
uniform vec4 L5; uniform sampler2D tLocal; // highlight contrast, shadow contrast, log2 pivot, on
uniform vec4 L6; uniform vec3 cBal; // veil, contrast gain, 0, 0; white balance
uniform vec4 L7, L8; uniform vec3 L9; // radial blur, warp, swirl, ripple; ghost, posterize, static, thermal; warmth, centre
vec3 grade(vec3 c){ vec3 u = clamp((log2(max(c, vec3(1e-6))) - (${LOG_MIN}.0)) / ${(LOG_MAX - LOG_MIN).toFixed(1)}, 0.0, 1.0); return texture(tLut, u * ${((LUT_SIZE - 1) / LUT_SIZE).toFixed(6)} + ${(0.5 / LUT_SIZE).toFixed(6)}).rgb; }
void main(){
  vec2 uv = vUv, cc = uv - 0.5;
  vec2 ctr = L9.yz, asp = vec2(L0.w, 1.0);
  if (L7.y > 0.0) uv += L7.y * 0.012 * vec2(sin(uv.y * 9.0 + L1.w * 2.3) + 0.5 * sin(uv.y * 23.0 - L1.w * 3.1), cos(uv.x * 8.0 + L1.w * 1.9));
  if (L7.z != 0.0) { vec2 d = (uv - ctr) * asp; float r = length(d), a = L7.z * 2.5 * (1.0 - smoothstep(0.0, 0.8, r)), s = sin(a), k = cos(a); uv = ctr + mat2(k, s, -s, k) * d / asp; }
  if (L7.w > 0.0) { vec2 d = (uv - ctr) * asp; float r = length(d); uv += d / max(r, 1e-3) / asp * sin(r * 45.0 - L1.w * 8.0) * 0.008 * L7.w * (1.0 - smoothstep(0.2, 1.2, r)); }
  if (L4.x > 0.0) { float row = floor(uv.y * 24.0), t = floor(L1.w * 18.0), r = h12(vec2(row, t)); if (r < L4.x * 0.4) uv.x += (h12(vec2(t, row)) - 0.5) * 0.12 * L4.x; }
#ifndef LITE
  if (L2.z > 0.0) uv = 0.5 + cc * (1.0 - L2.z * 0.15 * dot(cc, cc) * 2.0) + L2.z * 0.004 * vec2(sin(uv.y * 30.0 + L1.w * 6.0), cos(uv.x * 24.0 + L1.w * 5.0));
  for (int i = 0; i < 4; i++) { if (waves[i].w == 0.0) continue; vec2 d = (uv - waves[i].xy) * vec2(L0.w, 1.0); float r = length(d), x = (r - waves[i].z) / (0.03 + waves[i].z * 0.15);
    uv -= d / max(r, 1e-4) / vec2(L0.w, 1.0) * exp(-x * x) * waves[i].w * 0.03; }
  if (L3.w > 0.0) uv += L3.w * 0.0025 * vec2(sin(uv.y * 90.0 + L1.w * 9.0 + sin(uv.x * 40.0)), cos(uv.x * 70.0 + L1.w * 7.0));
  if (L3.y > 0.0) { vec2 g = uv * vec2(L0.w, 1.0) * 14.0, id = floor(g), f = fract(g) - 0.5; float r = h12(id); vec2 o = (vec2(h12(id + 3.1), h12(id + 7.7)) - 0.5) * 0.5;
    float drop = smoothstep(0.22, 0.05, length(f - o)) * step(1.0 - L3.y * 0.6, r); uv -= (f - o) * drop * 0.03; }
#endif
  vec3 c = safe(texture2D(tColor, uv).rgb);
  if (L1.z + L4.x > 0.0) { vec2 o = cc * L1.z * 0.012 + vec2(L4.x * 0.01, 0.0); c.r = safe(texture2D(tColor, uv + o).rgb).r; c.b = safe(texture2D(tColor, uv - o).rgb).b; }
  if (L7.x > 0.0) { // zoom blur toward the centre, sharp in the middle
    vec2 d = (ctr - uv) * L7.x * 0.12 * smoothstep(0.05, 0.5, length((uv - ctr) * asp)); float j = ign(gl_FragCoord.xy);
    for (int i = 1; i < RTAPS; i++) c += min(safe(texture2D(tColor, uv + d * ((float(i) + j) / float(RTAPS))).rgb), vec3(16.0 / max(L0.x, 1e-3)));
    c /= float(RTAPS);
  }
  if (L8.x > 0.0) { vec2 o = vec2(0.018 + 0.006 * sin(L1.w * 1.3), 0.004 * cos(L1.w)) * L8.x * 1.5; c = mix(c, 0.5 * (safe(texture2D(tColor, uv + o).rgb) + safe(texture2D(tColor, uv - o * 0.7).rgb)), 0.45 * min(L8.x * 1.5, 1.0)); }
#ifndef LITE
  if (L1.z + L4.x + L7.x + L8.x <= 0.0 && L0.z > 0.0) { // contrast-adaptive sharpening in a compressed range
    vec3 n = texture2D(tColor, uv + vec2(0, texel.y)).rgb, s = texture2D(tColor, uv - vec2(0, texel.y)).rgb, e = texture2D(tColor, uv + vec2(texel.x, 0)).rgb, w = texture2D(tColor, uv - vec2(texel.x, 0)).rgb;
    float x = L0.x;
#define T(v) ((v) * x / (1.0 + (v) * x))
    vec3 C = T(c), N = T(n), S = T(s), E = T(e), W = T(w), mn = min(C, min(min(N, S), min(E, W))), mx = max(C, max(max(N, S), max(E, W)));
    vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0)), wt = -amp * mix(0.0, 0.2, L0.z);
    vec3 r = clamp((C + (N + S + E + W) * wt) / (1.0 + 4.0 * wt), 0.0, 0.999); c = r / (1.0 - r) / x; }
  if (L2.y > 0.0) c = mix(c, texture2D(tBlur, uv).rgb, L2.y);
#endif
  c *= L0.x * cBal;
  if (L9.x != 0.0) c *= vec3(1.0 + 0.3 * L9.x, 1.0, 1.0 - 0.35 * L9.x);
#ifndef LITE
  if (L5.w > 0.0) {
    float px = log2(max(lum(c), 1e-5)); vec2 lb = texture2D(tLocal, uv).rg + log2(L0.x);
    // where the base disagrees with the pixel, follow the pixel to avoid halos
    float base = mix(lb.r, lb.g, 0.4); base = mix(base, px, 0.2 + 0.6 * smoothstep(0.75, 3.0, abs(px - base)));
    float d = base - L5.z; c *= exp2(clamp(d * ((d > 0.0 ? L5.x : L5.y) - 1.0), -2.0, 1.5));
  }
  if (L6.x > 0.0 || L6.y > 1.001) { // adaptive levels
    float y = max(lum(c), 1e-6), piv = exp2(L5.z), b = L6.x, y2 = y;
    if (b > 0.0) { float r = y / b, pr = piv / b; y2 = r < 2.0 ? b * r * r * 0.25 : y - b; y2 *= piv / (pr < 2.0 ? b * pr * pr * 0.25 : piv - b); }
    if (L6.y > 1.001) { float o = log2(max(y2, 1e-6) / piv); y2 = piv * exp2(o + clamp(o, -4.0, 4.0) * (L6.y - 1.0)); }
    c *= y2 / y;
  }
  c += texture2D(tBloom, uv).rgb * L0.y * cBal;
#endif
  float rr = length(cc * vec2(mix(1.0, L0.w, 0.5), 1.0)) * 1.25;
  c *= 1.0 - clamp(L1.x + L3.z, 0.0, 1.0) * smoothstep(0.35, 1.25, rr) * 0.85;
  c += cFlash.rgb * cFlash.a;
  vec3 o = grade(c);
  o = mix(o, vec3(lum(o)), L2.x);
  if (L8.w > 0.0) { float t = clamp(lum(o) * 1.3, 0.0, 1.0);
    vec3 th = t < 0.25 ? mix(vec3(0.02, 0.0, 0.15), vec3(0.35, 0.0, 0.6), t * 4.0) : t < 0.5 ? mix(vec3(0.35, 0.0, 0.6), vec3(0.9, 0.1, 0.2), t * 4.0 - 1.0) : t < 0.75 ? mix(vec3(0.9, 0.1, 0.2), vec3(1.0, 0.7, 0.0), t * 4.0 - 2.0) : mix(vec3(1.0, 0.7, 0.0), vec3(1.0), t * 4.0 - 3.0);
    o = mix(o, th, L8.w); }
  if (L8.y > 0.0) { float n = mix(24.0, 3.0, L8.y); o = floor(o * n + 0.5) / n; }
  if (L8.z > 0.0) { vec2 q = floor(gl_FragCoord.xy / 2.0); float n = h12(q + floor(L1.w * 30.0) * 17.0); o = mix(o, vec3(n * (0.85 + 0.15 * sin(gl_FragCoord.y * 1.5))), L8.z); }
  o = mix(o, o * cTint.rgb * 1.6, cTint.a);
  if (cDamage.a > 0.0) { float m = smoothstep(0.35, 1.1, rr) * cDamage.a; o = mix(o * (1.0 - 0.3 * m), cDamage.rgb, m * 0.75); }
  if (L3.x > 0.0) { float n = h12(floor(uv * 180.0)) * 0.15; o = mix(o, vec3(0.82, 0.9, 1.0), clamp(smoothstep(1.1 - L3.x, 1.4 - L3.x * 0.6, rr + n) * L3.x, 0.0, 0.85)); }
  float g = h12(gl_FragCoord.xy + fract(L1.w * 7.13) * 431.0) + h12(gl_FragCoord.xy * 1.7 + fract(L1.w * 3.1) * 173.0) - 1.0;
  o += g * (L1.y * (1.0 - abs(lum(o) * 2.0 - 1.0) * 0.7) + 1.0 / 255.0);
  o = mix(o, cFade.rgb, cFade.a);
  if (L2.w > 0.0 && abs(cc.y) > 0.5 - L2.w * 0.12) o = vec3(0.0);
  gl_FragColor = vec4(o, 1.0); }`;

export const FXAA = `uniform sampler2D tSrc; uniform vec2 texel;
void main(){ vec3 nw = texture2D(tSrc, vUv + vec2(-1, -1) * texel).rgb, ne = texture2D(tSrc, vUv + vec2(1, -1) * texel).rgb, sw = texture2D(tSrc, vUv + vec2(-1, 1) * texel).rgb, se = texture2D(tSrc, vUv + vec2(1, 1) * texel).rgb, m = texture2D(tSrc, vUv).rgb;
  float a = lum(nw), b = lum(ne), c = lum(sw), d = lum(se), e = lum(m), lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
  if (hi - lo < max(0.03, hi * 0.1)) { gl_FragColor = vec4(m, 1.0); return; }
  vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float red = max((a + b + c + d) * 0.03125, 1.0 / 128.0);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8.0, 8.0) * texel;
  vec3 A = 0.5 * (texture2D(tSrc, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tSrc, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 B = A * 0.5 + 0.25 * (texture2D(tSrc, vUv - dir * 0.5).rgb + texture2D(tSrc, vUv + dir * 0.5).rgb); float lb = lum(B);
  gl_FragColor = vec4(lb < lo || lb > hi ? A : B, 1.0); }`;

// uv runs from (0,0) at the bottom left to (1,1) at the top right; kitPassUv() is the same point with y down.
export const customPass = body => DEPTH + `uniform sampler2D tColor; uniform float uKitTime; uniform vec2 uKitTexel; uniform vec4 uKitComfort; uniform vec2 uKitPass;
vec3 kitPassColor(vec2 uv){ return texture2D(tColor, uv).rgb; } float kitPassDepth(vec2 uv){ return zAt(uv); } float kitTime(){ return uKitTime; } vec2 kitTexel(){ return uKitTexel; }
float kitRealTime(){ return uKitPass.x; } float kitExposure(){ return uKitPass.y; } vec2 kitPassUv(vec2 uv){ return vec2(uv.x, 1.0 - uv.y); }
float kitComfortDof(){ return uKitComfort.w; } float kitComfortShake(){ return uKitComfort.x; } float kitComfortFlash(){ return uKitComfort.y; } float kitComfortMotion(){ return uKitComfort.z; }
${body}
void main(){ gl_FragColor = vec4(max(kitPass(texture2D(tColor, vUv).rgb, vUv), 0.0), 1.0); }`;
