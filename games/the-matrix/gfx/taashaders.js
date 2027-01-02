// GLSL for temporal antialiasing, upscaling, velocity and per-object motion blur.
import { HEAD, DEPTH } from './postshaders.js';

// Velocity target: rg = motion since the last frame in uv (now - then), b = view depth, a = 1 where an object moved.
export const CAMVEL = HEAD + DEPTH + /* glsl */`
uniform mat4 reproj;
void main(){
  float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r;
  vec4 p = reproj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec2 v = p.w > 0.0 ? vUv - (p.xy / p.w * 0.5 + 0.5) : vec2(0.0);
  gl_FragColor = vec4(clamp(v, vec2(-2.0), vec2(2.0)), min(linZ(d), 60000.0), 0.0);
}`;

export const VEL_PARS = /* glsl */`
uniform mat4 mxCurVP, mxOldVP, mxOldModel;
uniform highp sampler2D mxOldData; uniform float mxJump;
varying vec4 vMxCur, vMxOld;
mat4 mxOldMat(int i){
  int size = textureSize(mxOldData, 0).x, j = i * 4, x = j % size, y = j / size;
  return mat4(texelFetch(mxOldData, ivec2(x, y), 0), texelFetch(mxOldData, ivec2(x + 1, y), 0), texelFetch(mxOldData, ivec2(x + 2, y), 0), texelFetch(mxOldData, ivec2(x + 3, y), 0));
}
`;
// Follows project_vertex. mxRest holds the vertex before skinning.
export const VEL_MAIN = /* glsl */`
{
  vec4 mxNow = vec4(transformed, 1.0), mxThen = vec4(transformed, 1.0);
  #ifdef MX_OLD_POS
  mxThen.xyz = MX_OLD_POS;
  #endif
  #ifdef USE_SKINNING
  vec4 sv = bindMatrix * vec4(mxRest, 1.0);
  mxThen = bindMatrixInverse * (mxOldMat(int(skinIndex.x)) * sv * skinWeight.x + mxOldMat(int(skinIndex.y)) * sv * skinWeight.y + mxOldMat(int(skinIndex.z)) * sv * skinWeight.z + mxOldMat(int(skinIndex.w)) * sv * skinWeight.w);
  #endif
  #ifdef USE_INSTANCING
  mxNow = instanceMatrix * mxNow;
  #ifdef MX_OLD_INST
  mxThen = mxOldMat(gl_InstanceID) * mxThen;
  #else
  mxThen = instanceMatrix * mxThen;
  #endif
  #endif
  vec4 mxW1 = modelMatrix * mxNow, mxW0 = mxOldModel * mxThen;
  // a jump this long in one frame is a teleport or a reshuffled instance
  if (distance(mxW1.xyz, mxW0.xyz) > mxJump) mxW0 = mxW1;
  vMxCur = mxCurVP * mxW1;
  vMxOld = mxOldVP * mxW0;
}`;
export const VEL_FRAG_PARS = /* glsl */`
uniform highp sampler2D mxSceneDepth; uniform vec4 mxVelP; // near, far, tolerance, mark
varying vec4 vMxCur, vMxOld;
float mxLin(float d){ return mxVelP.x * mxVelP.y / (mxVelP.y - d * (mxVelP.y - mxVelP.x)); }
`;
export const VEL_FRAG = /* glsl */`
{
  float zs = mxLin(texelFetch(mxSceneDepth, ivec2(gl_FragCoord.xy), 0).r), zf = mxLin(gl_FragCoord.z);
  if (abs(zf - zs) > mxVelP.z * zs + 0.01) discard;
  vec2 v = vMxOld.w > 0.0 ? (vMxCur.xy / vMxCur.w - vMxOld.xy / vMxOld.w) * 0.5 : vec2(0.0);
  gl_FragColor = vec4(clamp(v, vec2(-2.0), vec2(2.0)), min(zf, 60000.0), mxVelP.w);
}`;

// How much transparent effects changed each pixel.
export const REACT = HEAD + /* glsl */`
uniform sampler2D tOpaque, tFull; uniform vec4 rp; // exposure, gain, ceiling
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 a = safe(texelFetch(tOpaque, p, 0).rgb) * rp.x, b = safe(texelFetch(tFull, p, 0).rgb) * rp.x;
  a = a / (1.0 + a); b = b / (1.0 + b);
  vec3 d = abs(a - b);
  float m = max(d.r, max(d.g, d.b));
  gl_FragColor = vec4(min(smoothstep(0.01, 0.25, m) * rp.y, rp.z), 0.0, 0.0, 1.0);
}`;

// Resolve. History alpha holds how many frames it has gathered, scaled to 0..1.
export const RESOLVE = HEAD + /* glsl */`
uniform sampler2D tColor, tHist, tReact;
uniform highp sampler2D tVel, tOldVel;
uniform vec4 inSize;   // w, h, 1/w, 1/h
uniform vec4 outSize;
uniform vec4 jit;      // jitter in input pixels, exposure, reset
uniform vec4 tp;       // most frames gathered, most under motion, clip width, reactive on
uniform vec4 tp2;      // still accumulation, kernel scale, disocclusion tolerance, unused
#ifdef HAIR
uniform highp sampler2D tHair; uniform vec4 hp; // longer history, wider range
#endif

float K;
vec3 tm(vec3 c){ c *= K; return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3) / K; }
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 rgb(vec3 c){ return max(vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), 0.0); }

// Catmull-Rom in five taps.
vec3 hist(vec2 uv){
  vec2 pos = uv * outSize.xy, c = floor(pos - 0.5) + 0.5, f = pos - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, t0 = (c - 1.0) * outSize.zw, t3 = (c + 2.0) * outSize.zw, t12 = (c + w2 / w12) * outSize.zw;
  vec3 s = textureLod(tHist, vec2(t12.x, t0.y), 0.0).rgb * (w12.x * w0.y) + textureLod(tHist, vec2(t0.x, t12.y), 0.0).rgb * (w0.x * w12.y)
    + textureLod(tHist, t12, 0.0).rgb * (w12.x * w12.y) + textureLod(tHist, vec2(t3.x, t12.y), 0.0).rgb * (w3.x * w12.y) + textureLod(tHist, vec2(t12.x, t3.y), 0.0).rgb * (w12.x * w3.y);
  return max(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
}
vec3 clipBox(vec3 lo, vec3 hi, vec3 h){
  vec3 c = 0.5 * (hi + lo), e = 0.5 * (hi - lo) + 1e-5, v = h - c, u = abs(v / e);
  float m = max(u.x, max(u.y, u.z));
  return m > 1.0 ? c + v / m : h;
}

void main(){
  K = jit.z;
  ivec2 lim = ivec2(inSize.xy) - 1;
  // where this output pixel falls among the jittered input samples
  vec2 pIn = vUv * inSize.xy - 0.5 - jit.xy;
  ivec2 c0 = ivec2(floor(pIn + 0.5));
  vec4 vc = texelFetch(tVel, clamp(c0, ivec2(0), lim), 0);
  float hair = 0.0;
  #ifdef HAIR
  // strands come and go from frame to frame; look around for them
  for (int i = 0; i < 5; i++) {
    ivec2 o = i == 0 ? ivec2(0) : ivec2((i & 1) * 4 - 2, ((i - 1) >> 1) * 4 - 2);
    vec4 hm = texelFetch(tHair, clamp(c0 + o, ivec2(0), lim), 0);
    if (hm.a < 0.0) hair = max(hair, hm.r < 0.98 ? 1.0 : 0.4);
  }
  #endif
  vec4 vn = vc; float zf = vc.b;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2((i & 1) * 2 - 1, (i >> 1) * 2 - 1);
    vec4 v = texelFetch(tVel, clamp(c0 + o, ivec2(0), lim), 0);
    if (v.b < vn.b) vn = v;
    zf = max(zf, v.b);
  }
  vec2 vel = vn.xy, huv = vUv - vel;
  float speed = length(vel * outSize.xy);
  bool valid = jit.w < 0.5 && huv.x > 0.0 && huv.y > 0.0 && huv.x < 1.0 && huv.y < 1.0;
  float ks = valid ? tp2.y : 1.0;

  vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(1e9), hi = vec3(-1e9), mid = vec3(0.0);
  float ws = 0.0, wmax = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 t = c0 + ivec2(x, y);
    vec3 c = ycc(tm(safe(texelFetch(tColor, clamp(t, ivec2(0), lim), 0).rgb)));
    vec2 d = (vec2(t) - pIn) * ks;
    float w = exp(-2.29 * dot(d, d));
    sum += c * w; ws += w; wmax = max(wmax, w);
    m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c);
    if (x == 0 && y == 0) mid = c;
  }
  vec3 cur = ws > 1e-4 ? sum / ws : mid;
  #ifndef UPSCALE
  cur = mix(mid, cur, 0.35);
  #endif
  if (!valid) { gl_FragColor = vec4(itm(rgb(cur)), 1.0 / 64.0); return; }

  vec3 mean = m1 / 9.0, sd = sqrt(max(m2 / 9.0 - mean * mean, 0.0));
  float n = floor(textureLod(tHist, huv, 0.0).a * 64.0 + 0.5);
  vec3 h = ycc(tm(safe(speed < 0.01 ? textureLod(tHist, huv, 0.0).rgb : hist(huv))));

  // something nearer stood here a frame ago
  float moving = clamp(speed / 24.0, 0.0, 1.0);
  if (tp2.x < 0.5 && hair < 0.5) {
    vec4 vo = textureLod(tOldVel, huv, 0.0);
    float edge = step(0.05 * vn.b, zf - vn.b);
    if (vo.a > 0.5 && vn.a < 0.5 && vo.b < vn.b * (1.0 - tp2.z) && edge < 0.5) n = 0.0;
    else if (vn.a > 0.5 && vo.a < 0.5 && edge < 0.5 && abs(vo.b - vn.b) > tp2.z * 2.0 * vn.b) n = min(n, 1.0);
  }
  float react = tp.w > 0.5 ? textureLod(tReact, vUv, 0.0).r : 0.0;
  if (vn.a > 1.5) react = max(react, 0.3);

  float most = mix(tp.x, tp.y, moving);
  most = mix(most, 1.5, react);
  float gamma = mix(tp.z, 0.8, max(moving, react));
  #ifdef HAIR
  most *= mix(1.0, hp.x, hair); gamma *= mix(1.0, hp.y, hair);
  #endif
  vec3 blo = max(lo, mean - sd * gamma), bhi = min(hi, mean + sd * gamma);
  #ifdef HAIR
  if (hair > 0.5) { blo = min(blo, lo - sd * 0.5); bhi = max(bhi, hi + sd * 0.5); }
  #endif
  if (tp2.x > 0.5) { most = 60.0; blo = lo - sd; bhi = hi + sd; }
  else if (speed < 0.5 && react < 0.1) { blo = min(blo, mix(blo, lo, 0.5)); bhi = max(bhi, mix(bhi, hi, 0.5)); }
  vec3 hc = clipBox(blo, bhi, h);
  // history that had to move far is trusted less
  float moved = abs(hc.x - h.x) / (sd.x + 0.02);
  n = min(n, most) * mix(1.0, 0.5, clamp(moved - 1.0, 0.0, 1.0) * step(tp2.x, 0.5));
  float a = 1.0 / (n + 1.0);
  #ifdef UPSCALE
  // samples that land near this pixel count for more
  if (n > 0.5) a = clamp(a * mix(0.35, 1.6, wmax), 0.0, 1.0);
  #endif
  a = max(a, react * 0.6);
  vec3 o = mix(hc, cur, a);
  gl_FragColor = vec4(itm(rgb(o)), min(n + 1.0, 63.0) / 64.0);
}`;

// Contrast-adaptive sharpening after the resolve (after AMD FidelityFX RCAS).
export const SHARPEN = HEAD + /* glsl */`
uniform sampler2D tSrc; uniform vec4 sp; // exposure, strength
vec3 tm(vec3 c){ c *= sp.x; return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3) / sp.x; }
vec3 F(ivec2 p){ return tm(texelFetch(tSrc, clamp(p, ivec2(0), textureSize(tSrc, 0) - 1), 0).rgb); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 e = F(p), b = F(p + ivec2(0, 1)), d = F(p - ivec2(1, 0)), f = F(p + ivec2(1, 0)), h = F(p - ivec2(0, 1));
  vec3 mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h));
  vec3 hitMin = min(mn, e) / (4.0 * mx + 1e-4), hitMax = (1.0 - max(mx, e)) / (4.0 * mn - 4.0 - 1e-4);
  vec3 lobe = max(-hitMin, hitMax);
  float l = max(-0.1875, min(max(lobe.r, max(lobe.g, lobe.b)), 0.0)) * sp.y;
  // leave fine noise alone
  float lb = lum(b), ld = lum(d), le = lum(e), lf = lum(f), lh = lum(h);
  float nz = clamp(abs(0.25 * (lb + ld + lf + lh) - le) / max(max(max(lb, ld), max(le, max(lf, lh))) - min(min(lb, ld), min(le, min(lf, lh))), 1e-4), 0.0, 1.0);
  l *= 1.0 - 0.5 * nz;
  gl_FragColor = vec4(itm(max((l * (b + d + f + h) + e) / (4.0 * l + 1.0), 0.0)), 1.0);
}`;

// ---- motion blur after McGuire et al. 2012 and Guertin et al. 2014
const MB = /* glsl */`
uniform highp sampler2D tVel; uniform vec4 mb; // shutter, longest blur in pixels, radial, aspect
uniform vec4 mbSize; // w, h, 1/w, 1/h
// half extent of the blur in pixels
vec2 blurOf(vec2 v, vec2 uv){
  vec2 rc = uv - 0.5;
  v = v * mb.x + rc * mb.z * smoothstep(0.15, 0.7, length(rc));
  v *= mbSize.xy * 0.5;
  float l = length(v);
  return l > mb.y ? v * (mb.y / l) : v;
}
`;
export const TILEMAX = HEAD + MB + /* glsl */`
uniform vec4 tiles; // tile size in pixels
void main(){
  ivec2 o = ivec2(gl_FragCoord.xy) * int(tiles.x), lim = textureSize(tVel, 0) - 1;
  vec2 best = vec2(0.0); float bl = 0.0;
  for (int y = 0; y < TILE; y += 2) for (int x = 0; x < TILE; x += 2) {
    ivec2 p = min(o + ivec2(x, y), lim);
    vec2 v = blurOf(texelFetch(tVel, p, 0).xy, (vec2(p) + 0.5) / vec2(lim + 1));
    float l = dot(v, v); if (l > bl) { bl = l; best = v; }
  }
  gl_FragColor = vec4(best, 0.0, 1.0);
}`;
export const NEIGHMAX = HEAD + /* glsl */`
uniform highp sampler2D tTile;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), lim = textureSize(tTile, 0) - 1;
  vec2 best = vec2(0.0); float bl = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 v = texelFetch(tTile, clamp(p + ivec2(x, y), ivec2(0), lim), 0).xy;
    float l = dot(v, v);
    // diagonal neighbours count only when they point this way
    if (x != 0 && y != 0 && abs(dot(v, vec2(x, y))) < 0.7 * sqrt(l)) continue;
    if (l > bl) { bl = l; best = v; }
  }
  gl_FragColor = vec4(best, 0.0, 1.0);
}`;
export const OBJBLUR = HEAD + MB + /* glsl */`
uniform sampler2D tColor; uniform highp sampler2D tNeigh; uniform vec4 tiles; // tiles per uv xy, frame, exposure
float cmpZ(float a, float b){ return clamp(1.0 - (a - b) / (0.02 * min(a, b) + 0.05), 0.0, 1.0); }
float spread(float off, float len){ return clamp(1.0 - off / max(len, 0.5), 0.0, 1.0); }
void main(){
  vec3 c = textureLod(tColor, vUv, 0.0).rgb;
  float j = ign(gl_FragCoord.xy + tiles.z);
  ivec2 tl = textureSize(tNeigh, 0) - 1;
  vec2 jit = (vec2(ign(gl_FragCoord.yx + 7.0), j) - 0.5) * 0.5;
  vec2 vn = texelFetch(tNeigh, clamp(ivec2(vUv * tiles.xy + jit), ivec2(0), tl), 0).xy;
  float ln = length(vn);
  if (ln < 0.75) { gl_FragColor = vec4(c, 1.0); return; }
  vec4 vc = textureLod(tVel, vUv, 0.0);
  vec2 v0 = blurOf(vc.xy, vUv); float l0 = length(v0), z0 = vc.b;
  vec2 wn = vn / ln, wc = l0 > 0.75 ? v0 / l0 : wn;
  float wsum = max(float(TAPS) / (max(l0, 1.0) * 4.0), 0.25);
  vec3 sum = min(c, vec3(60.0)) * wsum;
  for (int i = 0; i < TAPS; i++) {
    float t = ((float(i) + j) / float(TAPS)) * 2.0 - 1.0;
    vec2 dir = (i & 1) == 0 ? vn : wc * ln;
    vec2 off = dir * t;
    vec2 uv = vUv + off * mbSize.zw;
    vec4 vs = textureLod(tVel, uv, 0.0);
    vec2 v1 = blurOf(vs.xy, uv); float l1 = length(v1), d = abs(t) * ln;
    float fg = cmpZ(vs.b, z0), bg = cmpZ(z0, vs.b);
    float both = (1.0 - smoothstep(0.95 * l1, 1.05 * l1 + 0.01, d)) * (1.0 - smoothstep(0.95 * l0, 1.05 * l0 + 0.01, d));
    float w = fg * spread(d, l1) + bg * spread(d, l0) + both * 2.0;
    w *= mix(0.6, 1.0, abs(dot(l1 > 0.5 ? v1 / l1 : wn, wn)));
    sum += min(textureLod(tColor, uv, 0.0).rgb, vec3(60.0)) * w; wsum += w;
  }
  gl_FragColor = vec4(sum / wsum, 1.0);
}`;
