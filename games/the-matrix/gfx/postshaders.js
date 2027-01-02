// GLSL for the post-processing chain.
import { COMMON, LIGHTS_GLSL, GI_GLSL, SHADOW_GLSL, SH_SPOT0 } from './shaders.js';
import { CODE_FRAG } from './codevision.js';
import { LUT_SIZE, LOG_MIN, LOG_MAX } from './grade.js';

export const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const HEAD = /* glsl */`
varying vec2 vUv;
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// Tested on the bits: fast-math compilers may drop isnan().
vec3 safe(vec3 c){ uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.0) : clamp(c, 0.0, 400.0); }
`;
const DEPTH = /* glsl */`
uniform highp sampler2D tDepth;
uniform vec4 cam;   // near, far, tan(fovx/2), tan(fovy/2)
float linZ(float d){ return cam.x * cam.y / (cam.y - d * (cam.y - cam.x)); }
float zAt(vec2 uv){ return linZ(textureLod(tDepth, uv, 0.0).r); }
vec3 vpos(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0) * cam.zw * z, -z); }
`;

// Half resolution colour + linear depth. Feeds SSR history, AO and fx.
export const PREP = HEAD + DEPTH + /* glsl */`
uniform sampler2D tColor; uniform vec2 texel;
void main(){
  vec2 o = texel * 0.5;
  float a = zAt(vUv + vec2(-o.x, -o.y)), b = zAt(vUv + vec2(o.x, -o.y)), c = zAt(vUv + vec2(-o.x, o.y)), d = zAt(vUv + vec2(o.x, o.y));
  float z = min(min(a, b), min(c, d));
  gl_FragColor = vec4(min(safe(texture2D(tColor, vUv).rgb), 60.0), min(z, 60000.0));
}`;

// Ground-truth ambient occlusion from depth.
export const AO = HEAD + DEPTH + /* glsl */`
uniform highp sampler2D tPrep; uniform vec2 texel; uniform vec4 aoP; // radius, strength, frame, max px
float Z(vec2 uv){ return textureLod(tPrep, uv, 0.0).a; }
void main(){
  float z = Z(vUv);
  if (z > cam.y * 0.9 || z > 120.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
  vec3 P = vpos(vUv, z);
  vec2 dx = vec2(texel.x, 0.0), dy = vec2(0.0, texel.y);
  vec3 l = vpos(vUv - dx, Z(vUv - dx)), r = vpos(vUv + dx, Z(vUv + dx)), b = vpos(vUv - dy, Z(vUv - dy)), t = vpos(vUv + dy, Z(vUv + dy));
  vec3 ex = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P;
  vec3 ey = abs(b.z - P.z) < abs(t.z - P.z) ? P - b : t - P;
  vec3 N = cross(ex, ey); float nL = dot(N, N);
  if (nL <= 1e-30) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
  N *= inversesqrt(nL);
  vec3 V = normalize(-P);
  float R = aoP.x * (1.0 + z * 0.04);
  vec2 ruv = R / (cam.zw * z) * 0.5;
  float lim = aoP.w * texel.y; if (ruv.y > lim) ruv *= lim / ruv.y;
  if (ruv.y < texel.y * 1.5) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
  float n1 = ign(gl_FragCoord.xy + aoP.z), n2 = ign(gl_FragCoord.yx * 1.37 + 11.0 + aoP.z);
  float vis = 0.0;
  for (int s = 0; s < SLICES; s++) {
    float phi = (float(s) + n1) / float(SLICES) * 3.14159265;
    vec2 dir = vec2(cos(phi), sin(phi));
    vec3 D = vec3(dir, 0.0);
    vec3 ortho = D - dot(D, V) * V;
    vec3 axis = normalize(cross(ortho, V));
    vec3 pN = N - axis * dot(N, axis);
    float pl = length(pN);
    float cosN = clamp(dot(pN, V) / max(pl, 1e-4), 0.0, 1.0);
    float n = sign(dot(ortho, pN)) * acos(cosN);
    vec2 hc = vec2(-1.0);
    for (int i = 0; i < STEPS; i++) {
      float f = (float(i) + n2) / float(STEPS); f = f * f * 0.85 + f * 0.15;
      vec2 off = dir * (ruv * f + texel * 1.2);
      vec3 S1 = vpos(vUv + off, Z(vUv + off)) - P, S2 = vpos(vUv - off, Z(vUv - off)) - P;
      float d1 = length(S1), d2 = length(S2);
      float w1 = clamp((R * 1.4 - d1) / (R * 0.8), 0.0, 1.0), w2 = clamp((R * 1.4 - d2) / (R * 0.8), 0.0, 1.0);
      hc.x = max(hc.x, mix(-1.0, dot(S1 / max(d1, 1e-5), V), w1));
      hc.y = max(hc.y, mix(-1.0, dot(S2 / max(d2, 1e-5), V), w2));
    }
    float h1 = -acos(clamp(hc.y, -1.0, 1.0)), h2 = acos(clamp(hc.x, -1.0, 1.0));
    h1 = n + max(h1 - n, -1.5707963); h2 = n + min(h2 - n, 1.5707963);
    float sn = sin(n);
    float a1 = (cosN + 2.0 * h1 * sn - cos(2.0 * h1 - n)) * 0.25, a2 = (cosN + 2.0 * h2 * sn - cos(2.0 * h2 - n)) * 0.25;
    vis += pl * (a1 + a2);
  }
  vis = clamp(vis / float(SLICES), 0.0, 1.0);
  vis = mix(1.0, vis, 1.0 - smoothstep(60.0, 120.0, z));
  gl_FragColor = vec4(vis, z, 0.0, 1.0);
}`;

export const AOBLUR = HEAD + /* glsl */`
uniform highp sampler2D tAO; uniform vec2 dir;
void main(){
  vec2 c = texture2D(tAO, vUv).rg; float s = c.r, w = 1.0;
  for (int i = 1; i <= 3; i++) for (int k = -1; k <= 1; k += 2) {
    vec2 t = texture2D(tAO, vUv + dir * float(i * k) * 1.25).rg;
    float wt = exp(-float(i * i) * 0.15) * clamp(1.0 - abs(t.g - c.g) / (0.04 * c.g + 0.02), 0.0, 1.0);
    s += t.r * wt; w += wt;
  }
  gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
}`;

// Ray-marched participating media lit by the sun (through its shadow cascades), clustered
// lights, shadowed spots and the irradiance volume.
export const VOL = HEAD + DEPTH + COMMON + LIGHTS_GLSL + GI_GLSL + SHADOW_GLSL + /* glsl */`
uniform mat4 camWorld;
uniform vec4 v0; // density, aniso, ambient, max dist
uniform vec4 v1; // sun gain, light gain, noise, frame
uniform vec4 v2; // height base, height falloff, spot count, sun visibility outside cascades
uniform vec3 sunC, ambC, tint;
uniform vec4 v3; // 1/ceiling, extinction share, near fade, unused
uniform sampler2D tNoise;
uniform vec4 spA[3], spB[3], spC[3];
float hg(float c, float g){ float g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5); }
float ph(float c){ return mix(hg(c, v0.y), hg(c, -0.2), 0.25); }
float tileVis(int t, vec3 c, float b){ return mxShTap(mxSh[t * 6 + 4], c.xy, c.z - b); }
float sunVis(vec3 w){
  int n = int(MX_SUN.w);
  if (n == 0) return v2.w;
  for (int i = 0; i < n; i++) {
    vec3 c = mxShCoord(i, w);
    if (all(lessThan(abs(c.xy - 0.5), vec2(0.49))) && c.z < 1.0) return tileVis(i, c, 0.0005);
  }
  return v2.w;
}
float dens(vec3 w){
  float d = v0.x;
  if (v2.y > 0.0) d *= exp(clamp(-(w.y - v2.x) * v2.y, -10.0, 3.0));
  if (v1.z > 0.0) {
    vec3 p = w * 0.045 + vec3(mxTime * 0.006, mxTime * 0.002, mxTime * 0.004);
    float n = textureLod(tNoise, p.xz + p.y * 0.7, 0.0).r * 0.6 + textureLod(tNoise, p.xy * 2.3 + p.z, 0.0).g * 0.4;
    d *= mix(1.0, smoothstep(0.25, 0.75, n) * 2.0, v1.z);
  }
  return d;
}
void main(){
  float z = min(zAt(vUv), cam.y);
  vec3 vp = vpos(vUv, z);
  float rayLen = length(vp);
  vec3 rd = normalize(mat3(camWorld) * vp);
  vec3 ro = cameraPosition;
  float maxT = min(rayLen, v0.w);
  float j = ign(gl_FragCoord.xy + v1.w);
  vec3 acc = vec3(0.0); float T = 1.0;
  float sp = ph(dot(rd, MX_SUN.xyz));
  float prev = 0.0;
  for (int i = 0; i < MXN(STEPS); i++) {
    float f1 = (float(i) + 1.0) / float(STEPS);
    float t1 = maxT * f1 * (0.4 + 0.6 * f1);
    float dt = t1 - prev, t = prev + dt * j; prev = t1;
    vec3 w = ro + rd * t;
    float d = dens(w) * smoothstep(0.0, v3.z, t);
    vec3 L = vec3(0.0);
    if (v1.x > 0.0) L += sunC * sunVis(w) * sp * v1.x;
    vec3 A = ambC;
    if (MX_GI1.w > 0.5) { vec4 r, g, b; mxGIFetch(w, r, g, b); A = vec3(r.x, g.x, b.x) * MX_GI0.w * MX_GI3.rgb * 0.3183 + ambC * MX_AMB0.w; }
    L += A * v0.z;
    if (v1.y > 0.0 && MX_LIGHTS.x > 0.5) {
      int cell = mxCell(w);
      if (cell >= 0) {
        int nk = min(int(MX_LIGHTS.y), LTEX) * 4; vec4 ids = vec4(0.0);
        {
          for (int k = 0; k < nk; k++) {
            if ((k & 3) == 0) ids = mxCellFetch(cell + (k >> 2));
            float fid = ids.x; ids = ids.yzwx;
            if (fid < 0.5) break;
            int li = int(fid) - 1;
            vec4 LA = mxLd(li, 0); vec3 Lw = LA.xyz - w; float d2 = dot(Lw, Lw);
            if (d2 > LA.w * LA.w) continue;
            vec4 LD = mxLd(li, 3); if (LD.w <= 0.0) continue;
            vec4 LB = mxLd(li, 1), LC = mxLd(li, 2);
            vec3 l = Lw * inversesqrt(max(d2, 1e-4));
            float att = mxAttenL(li, d2 + 0.6 + LA.w * 0.02, LA.w, LD.y);
            if (LC.w > -1.5) att *= smoothstep(LC.w, LD.x, dot(-l, LC.xyz));
            L += min(LB.rgb * att, vec3(12.0)) * ph(dot(rd, l)) * LD.w * v1.y;
          }
        }
      }
    }
    float tr = exp(-d * dt);
    acc += T * L * (1.0 - tr);
    T *= tr;
  }
  // shadowed spots get their own samples inside their cone's bounding sphere
  for (int s = 0; s < (v2.z > 0.0 ? 3 : 0); s++) {
    if (spB[s].w <= 0.0) continue;
    vec3 c = spA[s].xyz + spC[s].xyz * spA[s].w * 0.5; float rr = spA[s].w * 0.5 * max(1.0, 2.0 * sqrt(max(1.0 - spC[s].w * spC[s].w, 0.0)) / max(spC[s].w, 0.3));
    vec3 oc = ro - c; float bq = dot(oc, rd), cq = dot(oc, oc) - rr * rr, h = bq * bq - cq;
    if (h <= 0.0) continue; h = sqrt(h);
    float ta = max(-bq - h, 0.0), tb = min(-bq + h, maxT);
    if (tb <= ta) continue;
    float dt = (tb - ta) / float(SSTEPS);
    vec3 sa = vec3(0.0);
    for (int i = 0; i < MXN(SSTEPS); i++) {
      vec3 w = ro + rd * (ta + (float(i) + j) * dt);
      vec3 Lw = spA[s].xyz - w; float d2 = dot(Lw, Lw);
      if (d2 > spA[s].w * spA[s].w) continue;
      vec3 l = Lw * inversesqrt(max(d2, 1e-4));
      float cs = dot(-l, spC[s].xyz);
      if (cs < spC[s].w) continue;
      float att = mxAtten(max(d2, 0.3), spA[s].w, 0.3) * smoothstep(spC[s].w, mix(spC[s].w, 1.0, 0.5), cs);
      int tile = ${SH_SPOT0} + s;
      vec3 sc = mxShCoord(tile, w);
      float vis = (sc.x > 0.0 && sc.y > 0.0 && sc.x < 1.0 && sc.y < 1.0 && sc.z < 1.0) ? tileVis(tile, sc, 0.001) : 0.0;
      sa += spB[s].rgb * min(att, 8.0) * vis * ph(dot(rd, l)) * dens(w) * dt * spB[s].w;
    }
    acc += sa * v1.y * exp(-v0.x * ta);
  }
  acc *= tint;
  acc /= 1.0 + lum(acc) * v3.x;
  gl_FragColor = vec4(clamp(acc, vec3(0.0), vec3(60.0)), (1.0 - T) * v3.y);
}`;

export const VOLBLUR = HEAD + DEPTH + /* glsl */`
uniform sampler2D tVol; uniform vec2 dir;
void main(){
  float z = zAt(vUv); vec4 s = texture2D(tVol, vUv); float w = 1.0;
  for (int i = 1; i <= 3; i++) for (int k = -1; k <= 1; k += 2) {
    vec2 uv = vUv + dir * float(i * k) * 1.3;
    float wt = exp(-float(i * i) * 0.12) * clamp(1.0 - abs(zAt(uv) - z) / (0.08 * z + 0.05), 0.0, 1.0);
    s += texture2D(tVol, uv) * wt; w += wt;
  }
  gl_FragColor = s / w;
}`;

// Apply AO and volumetrics with depth-aware upsampling.
export const COMPOSE = HEAD + DEPTH + /* glsl */`
uniform sampler2D tColor, tAO, tVol; uniform vec2 half_; uniform vec4 cp; // ao strength, vol on, ao on, debug
void main(){
  vec3 c = safe(texture2D(tColor, vUv).rgb);
  float z = zAt(vUv);
  vec2 st = vUv / half_ - 0.5, f = fract(st), base = (floor(st) + 0.5) * half_;
  float ao = 0.0, wsum = 0.0; vec4 vol = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1), float(i >> 1));
    vec2 uv = base + o * half_;
    float bw = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) + 0.01;
    float zz; vec2 a = vec2(1.0, z);
    if (cp.z > 0.5) { a = texture2D(tAO, uv).rg; zz = a.g; } else zz = zAt(uv);
    float w = bw / (0.002 + abs(zz - z) / z * 4.0);
    ao += a.r * w;
    if (cp.y > 0.5) vol += texture2D(tVol, uv) * w;
    wsum += w;
  }
  ao /= wsum; vol /= wsum;
  if (cp.z > 0.5) {
    float k = mix(1.0, ao, cp.x);
    // spare bright emitters
    k = mix(k, 1.0, smoothstep(2.0, 8.0, lum(c) * cp.w));
    // multi-bounce tint approximation
    c *= max(vec3(k), ((k * (2.0404 * 0.3 - 0.3324) + (-4.7951 * 0.3 + 0.6417)) * k + (2.7552 * 0.3 + 0.6903)) * k);
  }
  c = c * (1.0 - vol.a) + vol.rgb;
  gl_FragColor = vec4(c, 1.0);
}`;

// Camera motion blur from depth reprojection, plus radial streaks for bullet time.
export const MBLUR = HEAD + DEPTH + /* glsl */`
uniform sampler2D tColor; uniform mat4 reproj; uniform vec4 mb; // shutter, max len (uv), radial, aspect
uniform vec4 keep; // subject distance, subject radius protection
void main(){
  float d = textureLod(tDepth, vUv, 0.0).r;
  vec4 p = reproj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec2 vel = (vUv - (p.xy / p.w * 0.5 + 0.5)) * mb.x;
  if (p.w <= 0.0) vel = vec2(0.0);
  float z = linZ(d);
  // the followed subject moves with the camera
  if (keep.y > 0.0) vel *= mix(1.0, 0.25, keep.y * (1.0 - smoothstep(0.6, 2.0, abs(z - keep.x))) * (1.0 - smoothstep(0.15, 0.4, length((vUv - 0.5) * vec2(mb.w, 1.0)))));
  vec2 rc = vUv - 0.5;
  vel += rc * mb.z * smoothstep(0.15, 0.7, length(rc));
  float l = length(vel * vec2(mb.w, 1.0));
  if (l > mb.y) vel *= mb.y / l;
  if (l < 0.0007) { gl_FragColor = vec4(texture2D(tColor, vUv).rgb, 1.0); return; }
  float j = ign(gl_FragCoord.xy) - 0.5;
  vec3 s = vec3(0.0); float w = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float t = (float(i) + 0.5 + j) / float(TAPS) - 0.5;
    vec2 uv = vUv + vel * t;
    float zz = zAt(uv);
    float wt = zz < z * 0.8 ? 0.3 : 1.0;
    s += min(texture2D(tColor, uv).rgb, vec3(40.0)) * wt; w += wt;
  }
  gl_FragColor = vec4(s / w, 1.0);
}`;

// Depth of field. coc in half-res pixels, negative in front of the focal plane.
const COC = /* glsl */`
uniform vec4 dof; // focus, scale, max coc, unused
float coc(float z){ return clamp(dof.y * (1.0 - dof.x / max(z, 0.05)), -dof.z, dof.z); }
`;
export const DOFPREP = HEAD + DEPTH + COC + /* glsl */`
uniform sampler2D tColor; uniform vec2 texel;
void main(){
  vec3 s = vec3(0.0); float cmin = 1e3, csum = 0.0, w = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 uv = vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * texel;
    vec3 c = min(texture2D(tColor, uv).rgb, vec3(24.0)); float k = coc(zAt(uv));
    float wt = 1.0 / (1.0 + lum(c) * 0.15);
    s += c * wt; w += wt; cmin = min(cmin, k); csum += k;
  }
  gl_FragColor = vec4(s / w, cmin < -0.5 ? cmin : csum * 0.25);
}`;
export const DOFGATHER = HEAD + /* glsl */`
uniform sampler2D tSrc; uniform vec2 texel; uniform vec4 dof;
void main(){
  vec4 c = texture2D(tSrc, vUv);
  float cc = c.a, R = dof.z;
  vec3 acc = c.rgb; float w = 1.0, near = 0.0;
  float rot = ign(gl_FragCoord.xy) * 6.2831;
  for (int i = 0; i < TAPS; i++) {
    float r = sqrt((float(i) + 0.5) / float(TAPS)) * R;
    float a = float(i) * 2.39996323 + rot;
    vec4 s = texture2D(tSrc, vUv + vec2(cos(a), sin(a)) * r * texel);
    float sc = s.a;
    if (sc > cc) sc = min(sc, abs(cc) * 2.0);           // background may not bleed over foreground
    float m = smoothstep(r - 0.75, r + 0.75, abs(sc));
    acc += mix(acc / w, s.rgb, m); w += 1.0;
    if (s.a < -0.5) near += m;
  }
  float cover = clamp(near / float(TAPS) * 2.5, 0.0, 1.0);
  gl_FragColor = vec4(acc / w, max(smoothstep(0.4, 1.6, abs(cc)), cover));
}`;
export const DOFMIX = HEAD + DEPTH + COC + /* glsl */`
uniform sampler2D tColor, tDof; uniform vec2 texel;
void main(){
  vec3 c = texture2D(tColor, vUv).rgb;
  vec4 b = texture2D(tDof, vUv + texel * vec2(0.5, 0.5)) + texture2D(tDof, vUv + texel * vec2(-0.5, 0.5)) + texture2D(tDof, vUv + texel * vec2(0.5, -0.5)) + texture2D(tDof, vUv - texel * 0.5);
  b *= 0.25;
  float k = coc(zAt(vUv));
  float m = max(smoothstep(0.4, 1.6, abs(k)), b.a * step(abs(k), 1.6) * smoothstep(0.3, 1.0, b.a));
  gl_FragColor = vec4(mix(c, b.rgb, m), 1.0);
}`;

export const DOWN = HEAD + /* glsl */`
uniform sampler2D tSrc, tExp; uniform vec2 texel; uniform vec4 bp; // threshold, knee, first, exposure
vec3 S(vec2 o){ return min(safe(texture2D(tSrc, vUv + o * texel).rgb), vec3(200.0)); }
float kw(vec3 c){ return 1.0 / (1.0 + lum(c) * 0.5); }
void main(){
  vec3 a = S(vec2(-2, 2)), b = S(vec2(0, 2)), c = S(vec2(2, 2)), d = S(vec2(-2, 0)), e = S(vec2(0, 0)), f = S(vec2(2, 0)), g = S(vec2(-2, -2)), h = S(vec2(0, -2)), i = S(vec2(2, -2));
  vec3 j = S(vec2(-1, 1)), k = S(vec2(1, 1)), l = S(vec2(-1, -1)), m = S(vec2(1, -1));
  vec3 o;
  if (bp.z > 0.5) {
    float ex = bp.w * texelFetch(tExp, ivec2(0, 0), 0).r;
    vec3 g0 = (j + k + l + m) * 0.25 * ex, g1 = (a + b + d + e) * 0.25 * ex, g2 = (b + c + e + f) * 0.25 * ex, g3 = (d + e + g + h) * 0.25 * ex, g4 = (e + f + h + i) * 0.25 * ex;
    float w0 = kw(g0) * 0.5, w1 = kw(g1) * 0.125, w2 = kw(g2) * 0.125, w3 = kw(g3) * 0.125, w4 = kw(g4) * 0.125;
    o = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
    o = min(o, vec3(40.0));
    float br = max(o.r, max(o.g, o.b));
    float rq = clamp(br - bp.x + bp.y, 0.0, 2.0 * bp.y); rq = rq * rq / (4.0 * bp.y + 1e-4);
    o *= max(rq, br - bp.x) / max(br, 1e-4);
  } else {
    o = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  }
  gl_FragColor = vec4(o, 1.0);
}`;
export const UP = HEAD + /* glsl */`
uniform sampler2D tSrc, tBase; uniform vec2 texel; uniform float spread;
void main(){
  vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
  s += (texture2D(tSrc, vUv + vec2(texel.x, 0)).rgb + texture2D(tSrc, vUv - vec2(texel.x, 0)).rgb + texture2D(tSrc, vUv + vec2(0, texel.y)).rgb + texture2D(tSrc, vUv - vec2(0, texel.y)).rgb) * 2.0;
  s += texture2D(tSrc, vUv + texel).rgb + texture2D(tSrc, vUv - texel).rgb + texture2D(tSrc, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(tSrc, vUv + vec2(-texel.x, texel.y)).rgb;
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, s / 16.0, spread), 1.0);
}`;

// Exposure metering: one log luminance per cell, with a centre weight and a low sample.
export const METER = HEAD + /* glsl */`
uniform sampler2D tSrc; uniform vec2 cell;
void main(){
  float s = 0.0, lo = 99.0, lo2 = 99.0;
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
    vec2 uv = vUv + (vec2(float(i), float(j)) - 1.5) * 0.25 * cell;
    float l = log2(clamp(lum(safe(texture2D(tSrc, uv).rgb)), 0.0005, 30.0));
    s += l;
    if (l < lo) { lo2 = lo; lo = l; } else if (l < lo2) lo2 = l;
  }
  vec2 c = (vUv - vec2(0.5, 0.48)) * vec2(1.3, 1.6);
  float w = 0.15 + exp(-dot(c, c) * 5.0);
  gl_FragColor = vec4(s / 16.0, w, mix(lo2, s / 16.0, 0.5), 1.0);
}`;
// Histogram reduction into a 3x1 target. Texels 0 and 1 (so both the origin and uv 0.5):
// exposure, ev, mean, 1. Texel 2: contrast gain, pivot, veil, range.
export const ADAPT = HEAD + /* glsl */`
uniform sampler2D tMeter, tPrev; uniform vec4 ep; // log2 key, min ev, max ev, strength
uniform vec4 er; // rate up, rate down, snap, fixed exposure (stops)
uniform vec4 mt; // trim low, trim high, bias, max highlight pull
uniform vec4 lv; // veil removal, max veil share, wanted range (stops), max gain
uniform vec4 lv2; // highlight ceiling (log2 exposed), floor (log2 exposed), levels rate, enabled
#define NB 32
#define L0 -11.0
#define LS 0.5
void main(){
  float H[NB]; float W[NB]; float D[NB];
  for (int i = 0; i < NB; i++) { H[i] = 0.0; W[i] = 0.0; D[i] = 0.0; }
  float tw = 0.0, plain = 0.0;
  for (int i = 0; i < 16; i++) for (int j = 0; j < 16; j++) {
    vec3 m = texelFetch(tMeter, ivec2(i, j), 0).rgb;
    int b = clamp(int((m.r - L0) / LS), 0, NB - 1);
    H[b] += 1.0; W[b] += m.g; tw += m.g; plain += m.r * m.g;
    D[clamp(int((m.b - L0) / LS), 0, NB - 1)] += 1.0;
  }
  float acc = 0.0, accd = 0.0, lo = L0, dark = L0, hi = L0, sum = 0.0, ws = 0.0, accw = 0.0, full = 0.0;
  for (int i = 0; i < NB; i++) {
    float c0 = L0 + float(i) * LS;
    float d0 = accd / 256.0, d1 = (accd + D[i]) / 256.0;
    if (D[i] > 0.0 && d0 <= 0.05 && d1 > 0.05) dark = c0 + LS * (0.05 - d0) / (d1 - d0);
    accd += D[i];
    if (H[i] > 0.0) {
      float a0 = acc / 256.0, a1 = (acc + H[i]) / 256.0, n = a1 - a0;
      if (a0 <= 0.05 && a1 > 0.05) lo = c0 + LS * (0.05 - a0) / n;
      if (a0 <= 0.95 && a1 > 0.95) hi = c0 + LS * (0.95 - a0) / n;
      // trimmed, centre-weighted mean
      float w0 = accw / tw, w1 = (accw + W[i]) / tw;
      float part = max(min(w1, mt.y) - max(w0, mt.x), 0.0);
      sum += part * (c0 + LS * 0.5); ws += part; full += (w1 - w0) * (c0 + LS * 0.5);
    }
    acc += H[i]; accw += W[i];
  }
  // apply the trim as a correction, so binning adds no steps
  float avg = plain / max(tw, 1e-4) + (sum / max(ws, 1e-4) - full) + mt.z;
  float target = (ep.x - avg) * ep.w;
  // keep broad highlights from clipping
  target = min(target, max(lv2.x - hi - er.w, target - mt.w));
  target = clamp(target, ep.y, ep.z);
  vec4 P0 = texelFetch(tPrev, ivec2(0, 0), 0), P1 = texelFetch(tPrev, ivec2(2, 0), 0);
  float cur = er.z > 0.5 ? target : P0.g + (target - P0.g) * (target < P0.g ? er.x : er.y);
  if (gl_FragCoord.x < 2.0) { gl_FragColor = vec4(exp2(cur), cur, avg, 1.0); return; }
  float e = cur + er.w;
  float mid = exp2(avg + e), l = exp2(dark + e);
  float veil = clamp((l - exp2(lv2.y)) * lv.x, 0.0, lv.y * mid) * lv2.w;
  float range = hi - lo;
  // frames left underexposed at the end of the range keep their shadows
  float gain = mix(1.0, clamp(lv.z / max(range, 1.0), 1.0, lv.w), lv2.w * (1.0 - smoothstep(0.5, 1.5, ep.x - (avg + cur))));
  float k = er.z > 0.5 ? 1.0 : lv2.z;
  gl_FragColor = vec4(mix(P1.r, gain, k), mix(P1.g, avg + e, k), mix(P1.b, veil, k), range);
}`;

// Final: lens, bloom, grade and every gameplay channel.
export const FINAL = HEAD + /* glsl */`
uniform sampler2D tColor, tBloom, tExp, tBlur, tNoise;
uniform highp sampler3D tLutA, tLutB;
uniform vec2 texel;
uniform vec4 L0; // exposure, bloom, halation, lut mix
uniform vec4 L1; // vignette, grain, aberration, distortion
uniform vec4 L2; // sharpen, time, frame, aspect
uniform vec4 F0; // fade, flash, desat, blur
uniform vec4 F1; // damage, damage pulse, whiteout, whiteout bloom
uniform vec4 F2; // slowmo, warp, glitch, glitch move
uniform vec4 F3; // glitch shake, glitch tick, letterbox, unused
uniform vec4 F4; // extra vignette, extra aberration, levels, has bloom
uniform vec3 fadeC, halC, flashC, slowC;

vec3 lut(vec3 c){
  vec3 u = clamp((log2(max(c, vec3(1e-6))) - (${LOG_MIN.toFixed(1)})) / ${(LOG_MAX - LOG_MIN).toFixed(1)}, 0.0, 1.0);
  u = u * ${((LUT_SIZE - 1) / LUT_SIZE).toFixed(6)} + ${(0.5 / LUT_SIZE).toFixed(6)};
  vec3 a = texture(tLutB, u).rgb;
  return L0.w < 0.999 ? mix(texture(tLutA, u).rgb, a, L0.w) : a;
}
void main(){
  vec2 uv = vUv;
  float aspect = L2.w;
  vec2 cc = uv - 0.5;
  // lens distortion (barrel), scaled to keep corners filled
  float dist = L1.w + F2.y * 0.06;
  if (dist != 0.0) {
    vec2 q = cc * vec2(aspect, 1.0) / max(aspect, 1.0);
    float r2 = dot(q, q);
    uv = 0.5 + cc * (1.0 + dist * r2 * 2.0) / (1.0 + max(dist, 0.0) * 0.65);
  }
  uv = 0.5 + (uv - 0.5) * (1.0 - F2.y * 0.025);

  float gl = F2.z, gm = F2.w, tick = F3.y;
  float gblock = 0.0;
  if (gl > 0.001 || gm > 0.001) {
    float row = floor(uv.y * mix(12.0, 48.0, h12(vec2(tick, 1.0))));
    float hr = h12(vec2(row, tick));
    float on = step(1.0 - gm * 0.6, hr);
    uv.x += (h12(vec2(row, tick + 7.0)) - 0.5) * 0.18 * gm * on;
    vec2 blk = floor(uv * (aspect < 1.0 ? vec2(9.0, floor(9.0 / aspect + 0.5)) : vec2(16.0, 9.0)) * (1.0 + floor(h12(vec2(tick, 3.0)) * 3.0)));
    gblock = step(1.0 - max(gl, gm) * 0.18, h12(blk + tick * 1.7));
    uv += (vec2(h12(blk + 3.0), h12(blk + 9.0)) - 0.5) * 0.06 * gblock * gm;
    uv += (vec2(h12(vec2(tick, 5.0)), h12(vec2(tick, 6.0))) - 0.5) * 0.012 * F3.x;
  }

  vec4 E0 = texelFetch(tExp, ivec2(0, 0), 0);
  float ex = L0.x * E0.r;
  vec2 ca = cc * dot(cc, cc) * 4.0;
  float ab = (L1.z * 0.004 + F4.y * 0.03 + F2.x * 0.006 + gl * 0.02);
  vec3 c;
  #if Q > 0
  if (ab > 0.0002) {
    vec2 o = ca * ab + vec2(gl * 0.012 * (0.5 + gblock * 2.0), 0.0);
    #if Q >= 3
    c = vec3(0.0); vec3 ws = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      float t = float(i) / 4.0;
      vec3 w = vec3(max(1.0 - t * 2.0, 0.0), 1.0 - abs(t * 2.0 - 1.0), max(t * 2.0 - 1.0, 0.0));
      c += texture2D(tColor, uv + o * (1.0 - 2.0 * t)).rgb * w; ws += w;
    }
    c /= ws;
    #else
    c = vec3(texture2D(tColor, uv + o).r, texture2D(tColor, uv).g, texture2D(tColor, uv - o).b);
    #endif
  } else c = texture2D(tColor, uv).rgb;
  if (L2.x > 0.0) {
    vec3 n = texture2D(tColor, uv + vec2(0, texel.y)).rgb + texture2D(tColor, uv - vec2(0, texel.y)).rgb + texture2D(tColor, uv + vec2(texel.x, 0)).rgb + texture2D(tColor, uv - vec2(texel.x, 0)).rgb;
    vec3 m = texture2D(tColor, uv).rgb;
    float lm = lum(m), ln = lum(n) * 0.25;
    float k = clamp((lm - ln) / (lm + ln + 1e-3), -0.5, 0.5) * L2.x;
    c *= 1.0 + k;
  }
  #else
  c = texture2D(tColor, uv).rgb;
  if (gl > 0.001 || F4.y > 0.01) { vec2 o = vec2(gl * 0.012 + F4.y * 0.006, 0.0); c.r = texture2D(tColor, uv + o).r; c.b = texture2D(tColor, uv - o).b; }
  #endif
  c = safe(c);

  float rr = length(cc * vec2(aspect, 1.0)) / length(vec2(aspect, 1.0) * 0.5);
  float blurAmt = F0.w + F1.x * smoothstep(0.4, 1.0, rr) * 0.5;
  #if Q > 0
  if (blurAmt > 0.001) c = mix(c, texture2D(tBlur, uv).rgb, clamp(blurAmt * (F0.w > 0.001 ? 4.0 : 1.5), 0.0, 1.0));
  #else
  if (blurAmt > 0.001) {
    vec3 s = c; float rad = blurAmt * 0.012;
    for (int i = 0; i < 8; i++) { float a = float(i) * 2.4; s += texture2D(tColor, uv + vec2(cos(a) / aspect, sin(a)) * rad * sqrt((float(i) + 0.5) / 8.0)).rgb; }
    c = s / 9.0;
  }
  #endif
  c *= ex;
  #if Q > 0
  if (F4.z > 0.0) {
    // adaptive levels: lift off a veil of stray light, then restore missing range
    vec4 E1 = texelFetch(tExp, ivec2(2, 0), 0);
    float y = max(lum(c), 1e-6), piv = exp2(E1.g), b = E1.b * F4.z;
    float y2 = y;
    if (b > 0.0) {
      float r = y / b;
      y2 = r < 2.0 ? b * r * r * 0.25 : y - b;      // soft toe into a straight subtraction
      float pr = piv / b, pm = pr < 2.0 ? b * pr * pr * 0.25 : piv - b;
      y2 *= piv / pm;
    }
    float g = mix(1.0, E1.r, F4.z);
    if (g > 1.001) { float o = log2(max(y2, 1e-6) / piv); y2 = piv * exp2(o + clamp(o, -4.0, 4.0) * (g - 1.0)); }
    c *= y2 / y;
  }
  if (F4.w > 0.5) {
    vec3 b = texture2D(tBloom, uv).rgb;
    c += b * (L0.y + F2.x * 0.05 + F1.w * 0.6);
    c += halC * lum(b) * L0.z * 0.25;
  }
  #endif

  // optical vignette in scene light
  float vig = L1.x + F4.x * 0.9 + F2.x * 0.25;
  float vr = rr * rr;
  c *= max(1.0 - vig * vr * vr * 1.1 - vig * vr * 0.35, 0.0);

  c *= 1.0 + F0.y * 1.5;
  c += flashC * F0.y * 0.35;
  c = c * (1.0 + F1.w * 6.0) + F1.w * F1.w * 0.5;

  vec3 o = lut(c);

  // bullet time: cooler, crisper, slightly drained
  if (F2.x > 0.001) {
    float y = lum(o);
    vec3 s = mix(vec3(y), o, 0.72) * slowC;
    s = clamp((s - 0.45) * 1.12 + 0.45, 0.0, 1.0);
    o = mix(o, s, F2.x * 0.85);
  }
  if (F0.z > 0.001) o = mix(o, vec3(lum(o)), F0.z);
  if (gl > 0.001) {
    float y = lum(o);
    o = mix(o, vec3(0.1, 1.0, 0.45) * (y * 1.4 + 0.08), gblock * gl * 0.8);
    o *= 1.0 - gl * 0.18 * step(0.5, fract(gl_FragCoord.y * 0.25 + tick * 0.37));
    o += (h12(gl_FragCoord.xy + tick) - 0.5) * 0.12 * gl;
  }
  if (F1.x > 0.001) {
    float e = smoothstep(0.35, 1.05, rr);
    float y = lum(o);
    o = mix(o, vec3(y), F1.x * 0.45);
    float k = clamp(e * F1.x * (0.85 + F1.y * 0.3), 0.0, 1.0);
    o = mix(o, vec3(0.42, 0.02, 0.02) * (0.5 + y), k * 0.85);
  }
  o = mix(o, vec3(1.0), smoothstep(0.35, 1.0, F1.z));

  // film grain, strongest in the mids
  if (L1.y > 0.0) {
    vec2 gp = gl_FragCoord.xy + vec2(L2.z * 37.0, L2.z * 91.0);
    float g = h12(gp) + h12(gp * 1.31 + 17.0) - 1.0;
    #if Q >= 2
    g = g * 0.6 + (texture2D(tNoise, gp / 700.0).g - 0.5) * 1.2;
    #endif
    float y = lum(o);
    o += g * L1.y * (0.35 + 1.3 * y * (1.0 - y) * 2.0) ;
  }
  o = mix(o, fadeC, F0.x);
  if (F3.z > 0.0 && abs(vUv.y - 0.5) > 0.5 - F3.z * 0.105) o = vec3(0.0);
  o += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(o, 0.0, 1.0), 1.0);
}`;

// Minimal final pass. Optional effects are compiled in only while active (FXMASK).
export const FINAL_LITE = HEAD + /* glsl */`
uniform sampler2D tColor; uniform highp sampler3D tLutA, tLutB;
uniform vec4 L0, L1, L2, F0, F1, F2, F3, F4; uniform vec3 fadeC, flashC, slowC;
void main(){
  vec2 uv = vUv; vec2 cc = uv - 0.5;
  float gblock = 0.0;
  #if (FXMASK & 1) != 0
  float row = floor(uv.y * 24.0);
  float hr = h12(vec2(row, F3.y));
  uv.x += (h12(vec2(row, F3.y + 7.0)) - 0.5) * 0.15 * F2.w * step(1.0 - F2.w * 0.6, hr);
  gblock = step(1.0 - F2.z * 0.18, h12(floor(uv * (L2.w < 1.0 ? vec2(9.0, floor(9.0 / L2.w + 0.5)) : vec2(16.0, 9.0))) + F3.y * 1.7));
  #endif
  vec3 c = texture2D(tColor, uv).rgb;
  #if (FXMASK & 2) != 0
  vec2 o2 = vec2(0.008, 0.012) * F0.w;
  c = (c + texture2D(tColor, uv + o2).rgb + texture2D(tColor, uv - o2).rgb + texture2D(tColor, uv + vec2(o2.x, -o2.y)).rgb + texture2D(tColor, uv + vec2(-o2.x, o2.y)).rgb) * 0.2;
  #endif
  #if (FXMASK & 4) != 0
  c.r = texture2D(tColor, uv + vec2(F4.y * 0.008 + F2.z * 0.01, 0.0)).r;
  #endif
  float rr = dot(cc, cc) * 2.0;
  c *= L0.x * max(1.0 - (L1.x + F4.x * 0.9 + F2.x * 0.25) * (rr * rr * 1.1 + rr * 0.35), 0.0);
  c = c * (1.0 + F0.y * 1.5 + F1.w * 6.0) + flashC * F0.y * 0.35 + F1.w * F1.w * 0.5;
  vec3 u = clamp((log2(clamp(c, vec3(1e-4), vec3(100.0))) - (${LOG_MIN.toFixed(1)})) / ${(LOG_MAX - LOG_MIN).toFixed(1)}, 0.0, 1.0) * ${((LUT_SIZE - 1) / LUT_SIZE).toFixed(6)} + ${(0.5 / LUT_SIZE).toFixed(6)};
  vec3 o = texture(tLutB, u).rgb;
  #if (FXMASK & 8) != 0
  o = mix(texture(tLutA, u).rgb, o, L0.w);
  #endif
  #if (FXMASK & 16) != 0
  float y = lum(o);
  o = mix(o, clamp((mix(vec3(y), o, 0.72) * slowC - 0.45) * 1.12 + 0.45, 0.0, 1.0), F2.x * 0.85);
  o = mix(o, vec3(y), max(F0.z, F1.x * 0.45));
  o = mix(o, vec3(0.42, 0.02, 0.02) * (0.5 + y), clamp(smoothstep(0.15, 1.0, rr) * F1.x * 0.85, 0.0, 1.0));
  #endif
  #if (FXMASK & 1) != 0
  o = mix(o, vec3(0.1, 1.0, 0.45) * (lum(o) * 1.4 + 0.08), gblock * F2.z * 0.8);
  #endif
  o = mix(o, vec3(1.0), smoothstep(0.35, 1.0, F1.z));
  #if (FXMASK & 128) != 0
  o += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  #endif
  o = mix(o, fadeC, F0.x);
  #if (FXMASK & 64) != 0
  if (abs(vUv.y - 0.5) > 0.5 - F3.z * 0.105) o = vec3(0.0);
  #endif
  gl_FragColor = vec4(o, 1.0);
}`;

// Edge antialiasing (FXAA 3.11 style) on scene light, judged in a perceptual encoding so that
// grain added afterwards stays crisp.
export const FXAA = HEAD + /* glsl */`
uniform sampler2D tSrc, tExp; uniform vec2 texel; uniform float expo;
float K;
float P(vec3 c){ float l = max(dot(c, vec3(0.299, 0.587, 0.114)) * K, 0.0); return sqrt(l / (1.0 + l)); }
float L(vec2 uv){ return P(texture2D(tSrc, uv).rgb); }
void main(){
  K = expo * texelFetch(tExp, ivec2(0, 0), 0).r * 1.5;
  vec3 rgb = texture2D(tSrc, vUv).rgb;
  float m = P(rgb);
  float n = L(vUv + vec2(0, texel.y)), s = L(vUv - vec2(0, texel.y)), e = L(vUv + vec2(texel.x, 0)), w = L(vUv - vec2(texel.x, 0));
  float mx = max(m, max(max(n, s), max(e, w))), mn = min(m, min(min(n, s), min(e, w))), rg = mx - mn;
  if (rg < max(0.04, mx * 0.12)) { gl_FragColor = vec4(rgb, 1.0); return; }
  float nw = L(vUv + vec2(-texel.x, texel.y)), ne = L(vUv + texel), sw = L(vUv - texel), se = L(vUv + vec2(texel.x, -texel.y));
  float eh = abs(nw + sw - 2.0 * w) + 2.0 * abs(n + s - 2.0 * m) + abs(ne + se - 2.0 * e);
  float ev = abs(nw + ne - 2.0 * n) + 2.0 * abs(w + e - 2.0 * m) + abs(sw + se - 2.0 * s);
  bool hor = eh >= ev;
  float l1 = hor ? s : w, l2 = hor ? n : e;
  float g1 = l1 - m, g2 = l2 - m; bool st1 = abs(g1) >= abs(g2);
  float stp = hor ? texel.y : texel.x; if (st1) stp = -stp;
  float lavg = 0.5 * ((st1 ? l1 : l2) + m), gs = 0.25 * max(abs(g1), abs(g2));
  vec2 cuv = vUv; if (hor) cuv.y += stp * 0.5; else cuv.x += stp * 0.5;
  vec2 off = hor ? vec2(texel.x, 0) : vec2(0, texel.y);
  vec2 u1 = cuv - off, u2 = cuv + off; float e1 = L(u1) - lavg, e2 = L(u2) - lavg;
  bool r1 = abs(e1) >= gs, r2 = abs(e2) >= gs;
  for (int i = 0; i < 8; i++) {
    if (r1 && r2) break;
    float q = i < 4 ? 1.5 : 3.0;
    if (!r1) { u1 -= off * q; e1 = L(u1) - lavg; r1 = abs(e1) >= gs; }
    if (!r2) { u2 += off * q; e2 = L(u2) - lavg; r2 = abs(e2) >= gs; }
  }
  float d1 = hor ? vUv.x - u1.x : vUv.y - u1.y, d2 = hor ? u2.x - vUv.x : u2.y - vUv.y;
  bool dir1 = d1 < d2; float po = 0.5 - min(d1, d2) / (d1 + d2);
  if (((dir1 ? e1 : e2) < 0.0) == (m < lavg)) po = 0.0;
  float avg = (2.0 * (n + s + e + w) + nw + ne + sw + se) / 12.0;
  float sub = clamp(abs(avg - m) / rg, 0.0, 1.0); sub = (-2.0 * sub + 3.0) * sub * sub; sub = sub * sub * 0.6;
  po = max(po, sub);
  vec2 f = vUv; if (hor) f.y += po * stp; else f.x += po * stp;
  gl_FragColor = vec4(texture2D(tSrc, f).rgb, 1.0);
}`;

export const COPY = HEAD + 'uniform sampler2D tSrc; void main(){ gl_FragColor = vec4(texture2D(tSrc, vUv).rgb, 1.0); }';

export const CODE = HEAD + DEPTH + CODE_FRAG;
export const PACKEXP = HEAD + 'uniform sampler2D tExp; void main(){ float v = clamp((texelFetch(tExp, ivec2(0, 0), 0).g + 16.0) / 32.0, 0.0, 1.0) * 255.0; gl_FragColor = vec4(floor(v) / 255.0, fract(v), 0.0, 1.0); }';
// Log luminance around the horizon of a captured cubemap, packed in two bytes.
export const CUBEMETER = HEAD + /* glsl */`
uniform samplerCube tCube;
void main(){
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 uv = vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * vec2(1.0 / 64.0, 1.0 / 16.0);
    float az = uv.x * 6.2831853, el = mix(-0.45, 0.45, uv.y);
    vec3 c = safe(textureLod(tCube, vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)), 0.0).rgb);
    s += log2(clamp(lum(c), 0.0005, 30.0));
  }
  float v = clamp((s * 0.25 + 16.0) / 32.0, 0.0, 1.0) * 255.0;
  gl_FragColor = vec4(floor(v) / 255.0, fract(v), 0.0, 1.0);
}`;
