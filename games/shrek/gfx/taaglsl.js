// GLSL for temporal antialiasing, upscaling, motion vectors and per-object motion blur.
const HEAD = /* glsl */`
varying vec2 vUv;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// Tested on the bits: fast-math compilers may drop isnan(), and one bad texel would live on in the history.
vec3 safe(vec3 c){ uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.) : clamp(c, 0., 400.); }
`;

// Velocity target: rg motion since the last frame in uv (now - then), b view depth, a 1 where an object moved.
export const CAMVEL = HEAD + /* glsl */`
uniform highp sampler2D tDepth; uniform vec4 uProj; uniform mat4 reproj;
void main(){
  float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r;
  vec4 p = reproj * vec4(vUv * 2. - 1., d * 2. - 1., 1.);
  vec2 v = p.w > 0. ? vUv - (p.xy / p.w * .5 + .5) : vec2(0.);
  float n = uProj.z, f = uProj.w, z = n * f / (f - d * (f - n));
  gl_FragColor = vec4(clamp(v, vec2(-2.), vec2(2.)), min(z, 60000.), 0.);
}`;

export const VEL_PARS = /* glsl */`
uniform mat4 gvCurVP, gvOldVP, gvOldModel;
uniform highp sampler2D gvOldData; uniform float gvJump;
varying vec4 vGvCur, vGvOld;
mat4 gvOldMat(int i){
  int size = textureSize(gvOldData, 0).x, j = i * 4, x = j % size, y = j / size;
  return mat4(texelFetch(gvOldData, ivec2(x, y), 0), texelFetch(gvOldData, ivec2(x + 1, y), 0), texelFetch(gvOldData, ivec2(x + 2, y), 0), texelFetch(gvOldData, ivec2(x + 3, y), 0));
}
`;
// Follows project_vertex. gvRest holds the vertex before skinning.
export const VEL_MAIN = /* glsl */`
{
  vec4 gvNow = vec4(transformed, 1.), gvThen = vec4(transformed, 1.);
  #ifdef GV_OLD_POS
  gvThen.xyz = GV_OLD_POS;
  #endif
  #ifdef USE_SKINNING
  vec4 sv = bindMatrix * vec4(gvRest, 1.);
  gvThen = bindMatrixInverse * (gvOldMat(int(skinIndex.x)) * sv * skinWeight.x + gvOldMat(int(skinIndex.y)) * sv * skinWeight.y + gvOldMat(int(skinIndex.z)) * sv * skinWeight.z + gvOldMat(int(skinIndex.w)) * sv * skinWeight.w);
  #endif
  #ifdef USE_INSTANCING
  gvNow = instanceMatrix * gvNow;
  #ifdef GV_OLD_INST
  gvThen = gvOldMat(gl_InstanceID) * gvThen;
  #else
  gvThen = instanceMatrix * gvThen;
  #endif
  #endif
  vec4 w1 = modelMatrix * gvNow, w0 = gvOldModel * gvThen;
  // a jump this long in one frame is a teleport or a reshuffled instance
  if (distance(w1.xyz, w0.xyz) > gvJump) w0 = w1;
  vGvCur = gvCurVP * w1;
  vGvOld = gvOldVP * w0;
}`;
export const VEL_FRAG = /* glsl */`
uniform highp sampler2D gvSceneDepth; uniform vec4 gvP; // near, far, tolerance, mark
varying vec4 vGvCur, vGvOld;
float gvLin(float d){ return gvP.x * gvP.y / (gvP.y - d * (gvP.y - gvP.x)); }
void main(){
  float zs = gvLin(texelFetch(gvSceneDepth, ivec2(gl_FragCoord.xy), 0).r), zf = gvLin(gl_FragCoord.z);
  if (abs(zf - zs) > gvP.z * zs + .01) discard;
  vec2 v = vGvOld.w > 0. ? (vGvCur.xy / vGvCur.w - vGvOld.xy / vGvOld.w) * .5 : vec2(0.);
  gl_FragColor = vec4(clamp(v, vec2(-2.), vec2(2.)), min(zf, 60000.), gvP.w);
}`;

// How much transparent effects changed each pixel.
export const REACT = HEAD + /* glsl */`
uniform sampler2D tOpaque, tFull; uniform vec4 rp; // exposure, gain, ceiling
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 a = safe(texelFetch(tOpaque, p, 0).rgb) * rp.x, b = safe(texelFetch(tFull, p, 0).rgb) * rp.x;
  a = a / (1. + a); b = b / (1. + b);
  vec3 d = abs(a - b);
  gl_FragColor = vec4(min(smoothstep(.015, .3, max(d.r, max(d.g, d.b))) * rp.y, rp.z), 0., 0., 1.);
}`;

// Resolve. History alpha holds how many frames it has gathered, scaled to 0..1.
export const RESOLVE = HEAD + /* glsl */`
uniform sampler2D tColor, tHist, tReact;
uniform highp sampler2D tVel, tOldVel;
uniform vec4 inSize, outSize;   // w, h, 1/w, 1/h
uniform vec4 jit;               // jitter in input pixels, exposure, reset
uniform vec4 tp;                // most frames gathered, most under motion, clip width, reactive on
uniform vec4 tp2;               // still accumulation, kernel scale, disocclusion tolerance, frames seeded on reset

float K;
vec3 tm(vec3 c){ c *= K; return c / (1. + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c / max(1. - max(c.r, max(c.g, c.b)), 1e-3) / K; }
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
vec3 rgb(vec3 c){ return max(vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), 0.); }

// Catmull-Rom in five taps.
vec3 hist(vec2 uv){
  vec2 pos = uv * outSize.xy, c = floor(pos - .5) + .5, f = pos - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2, t0 = (c - 1.) * outSize.zw, t3 = (c + 2.) * outSize.zw, t12 = (c + w2 / w12) * outSize.zw;
  vec3 s = textureLod(tHist, vec2(t12.x, t0.y), 0.).rgb * (w12.x * w0.y) + textureLod(tHist, vec2(t0.x, t12.y), 0.).rgb * (w0.x * w12.y)
    + textureLod(tHist, t12, 0.).rgb * (w12.x * w12.y) + textureLod(tHist, vec2(t3.x, t12.y), 0.).rgb * (w3.x * w12.y) + textureLod(tHist, vec2(t12.x, t3.y), 0.).rgb * (w12.x * w3.y);
  return max(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.);
}
vec3 clipBox(vec3 lo, vec3 hi, vec3 h){
  vec3 c = .5 * (hi + lo), e = .5 * (hi - lo) + 1e-5, v = h - c, u = abs(v / e);
  float m = max(u.x, max(u.y, u.z));
  return m > 1. ? c + v / m : h;
}

void main(){
  K = jit.z;
  ivec2 lim = ivec2(inSize.xy) - 1;
  // where this output pixel falls among the jittered input samples
  vec2 pIn = vUv * inSize.xy - .5 - jit.xy;
  ivec2 c0 = ivec2(floor(pIn + .5));
  vec4 vc = texelFetch(tVel, clamp(c0, ivec2(0), lim), 0);
  vec4 vn = vc; float zf = vc.b;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2((i & 1) * 2 - 1, (i >> 1) * 2 - 1);
    vec4 v = texelFetch(tVel, clamp(c0 + o, ivec2(0), lim), 0);
    if (v.b < vn.b) vn = v;
    zf = max(zf, v.b);
  }
  vec2 vel = vn.xy, huv = vUv - vel;
  float speed = length(vel * outSize.xy);
  bool valid = jit.w < .5 && huv.x > 0. && huv.y > 0. && huv.x < 1. && huv.y < 1.;
  float ks = valid ? tp2.y : 1.;

  vec3 sum = vec3(0.), m1 = vec3(0.), m2 = vec3(0.), lo = vec3(1e9), hi = vec3(-1e9), mid = vec3(0.);
  float ws = 0., wmax = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 t = c0 + ivec2(x, y);
    vec3 c = ycc(tm(safe(texelFetch(tColor, clamp(t, ivec2(0), lim), 0).rgb)));
    vec2 d = (vec2(t) - pIn) * ks; float d2 = dot(d, d);
    #ifdef UPSCALE
    // Lanczos-2 approximation, as in FSR 2
    float tf = max(1. - d2 * .25, 0.), w = (1. - d2) * tf * tf * tf;
    #else
    float w = exp(-2.29 * d2);
    #endif
    sum += c * w; ws += w; wmax = max(wmax, w);
    m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c);
    if (x == 0 && y == 0) mid = c;
  }
  vec3 cur = ws > 1e-4 ? clamp(sum / ws, lo, hi) : mid;
  #ifndef UPSCALE
  cur = mix(mid, cur, .3);
  #endif
  if (!valid) { gl_FragColor = vec4(itm(rgb(cur)), max(tp2.w, 1.) / 64.); return; }

  vec3 mean = m1 / 9., sd = sqrt(max(m2 / 9. - mean * mean, 0.));
  float n = floor(textureLod(tHist, huv, 0.).a * 64. + .5);
  vec3 h = ycc(tm(safe(speed < .01 ? textureLod(tHist, huv, 0.).rgb : hist(huv))));

  // something nearer stood here a frame ago
  float moving = clamp(speed / 24., 0., 1.);
  float edge = step(.05 * vn.b, zf - vn.b);
  if (tp2.x < .5) {
    vec4 vo = textureLod(tOldVel, huv, 0.);
    if (vo.a > .5 && vn.a < .5 && vo.b < vn.b * (1. - tp2.z) && edge < .5) n = 0.;
    else if (vn.a > .5 && vo.a < .5 && edge < .5 && abs(vo.b - vn.b) > tp2.z * 2. * vn.b) n = min(n, 1.);
  }
  float react = tp.w > .5 ? textureLod(tReact, vUv, 0.).r : 0.;

  float most = mix(tp.x, tp.y, moving);
  most = mix(most, 1.5, react);
  float gamma = mix(tp.z, .8, max(moving, react));
  vec3 blo = max(lo, mean - sd * gamma), bhi = min(hi, mean + sd * gamma);
  if (tp2.x > .5) { most = 60.; blo = lo - sd - .01; bhi = hi + sd + .01; }
  else if (speed < .5 && react < .1) {
    // at rest thin blades and strands that come and go between frames keep their history
    float lock = mix(.5, .9, smoothstep(4., 10., n) * edge);
    blo = mix(blo, lo - sd * .25, lock); bhi = mix(bhi, hi + sd * .25, lock);
  }
  vec3 hc = clipBox(blo, bhi, h);
  // history that had to move far is trusted less
  float moved = abs(hc.x - h.x) / (sd.x + .02);
  n = min(n, most) * mix(1., .5, clamp(moved - 1., 0., 1.) * step(tp2.x, .5));
  float a = 1. / (n + 1.);
  #ifdef UPSCALE
  // samples that land near this pixel count for more
  if (n > .5) a = clamp(a * mix(.35, 1.6, clamp(wmax, 0., 1.)), 0., 1.);
  #else
  // history read between texels softens, so lean a little on the new frame there
  vec2 ph = abs(fract(vel * outSize.xy)); ph = max(ph, 1. - ph);
  if (speed > .01) a = max(a, (1. - ph.x * ph.y) / .75 * .08);
  #endif
  a = max(a, react * .6);
  gl_FragColor = vec4(itm(rgb(mix(hc, cur, a))), min(n + 1., 63.) / 64.);
}`;

// ---- motion blur after McGuire et al. 2012 and Guertin et al. 2014
const MB = /* glsl */`
uniform highp sampler2D tVel; uniform vec4 mb; // shutter on objects, longest blur in pixels, shutter on the camera, unused
uniform vec4 mbSize; // w, h, 1/w, 1/h
// half extent of the blur in pixels
vec2 blurOf(vec4 s){
  vec2 v = s.xy * (s.a > .5 ? mb.x : mb.z) * mbSize.xy * .5;
  float l = length(v);
  return l > mb.y ? v * (mb.y / l) : v;
}
`;
export const TILEMAX = HEAD + MB + /* glsl */`
uniform vec4 tiles; // tile size in pixels
void main(){
  ivec2 o = ivec2(gl_FragCoord.xy) * int(tiles.x), lim = textureSize(tVel, 0) - 1;
  vec2 best = vec2(0.); float bl = 0.;
  for (int y = 0; y < TILE; y += 2) for (int x = 0; x < TILE; x += 2) {
    vec2 v = blurOf(texelFetch(tVel, min(o + ivec2(x, y), lim), 0));
    float l = dot(v, v); if (l > bl) { bl = l; best = v; }
  }
  gl_FragColor = vec4(best, 0., 1.);
}`;
export const NEIGHMAX = HEAD + /* glsl */`
uniform highp sampler2D tTile;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), lim = textureSize(tTile, 0) - 1;
  vec2 best = vec2(0.); float bl = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 v = texelFetch(tTile, clamp(p + ivec2(x, y), ivec2(0), lim), 0).xy;
    float l = dot(v, v);
    // diagonal neighbours count only when they point this way
    if (x != 0 && y != 0 && abs(dot(v, vec2(x, y))) < .7 * sqrt(l)) continue;
    if (l > bl) { bl = l; best = v; }
  }
  gl_FragColor = vec4(best, 0., 1.);
}`;
export const OBJBLUR = HEAD + MB + /* glsl */`
uniform sampler2D tColor; uniform highp sampler2D tNeigh; uniform vec4 tiles; // tiles per uv xy, frame
float cmpZ(float a, float b){ return clamp(1. - (a - b) / (.02 * min(a, b) + .05), 0., 1.); }
float spread(float off, float len){ return clamp(1. - off / max(len, .5), 0., 1.); }
void main(){
  vec3 c = textureLod(tColor, vUv, 0.).rgb;
  float j = ign(gl_FragCoord.xy + tiles.z);
  ivec2 tl = textureSize(tNeigh, 0) - 1;
  vec2 jt = (vec2(ign(gl_FragCoord.yx + 7.), j) - .5) * .5;
  vec2 vn = texelFetch(tNeigh, clamp(ivec2(vUv * tiles.xy + jt), ivec2(0), tl), 0).xy;
  float ln = length(vn);
  if (ln < .75) { gl_FragColor = vec4(c, 1.); return; }
  vec4 vc = textureLod(tVel, vUv, 0.);
  vec2 v0 = blurOf(vc); float l0 = length(v0), z0 = vc.b;
  vec2 wn = vn / ln, wc = l0 > .75 ? v0 / l0 : wn;
  float wsum = max(float(TAPS) / (max(l0, 1.) * 4.), .25);
  vec3 sum = min(c, vec3(60.)) * wsum;
  for (int i = 0; i < TAPS; i++) {
    float t = ((float(i) + j) / float(TAPS)) * 2. - 1.;
    vec2 off = ((i & 1) == 0 ? vn : wc * ln) * t;
    vec2 uv = vUv + off * mbSize.zw;
    vec4 vs = textureLod(tVel, uv, 0.);
    vec2 v1 = blurOf(vs); float l1 = length(v1), d = abs(t) * ln;
    float fg = cmpZ(vs.b, z0), bg = cmpZ(z0, vs.b);
    float both = (1. - smoothstep(.95 * l1, 1.05 * l1 + .01, d)) * (1. - smoothstep(.95 * l0, 1.05 * l0 + .01, d));
    float w = fg * spread(d, l1) + bg * spread(d, l0) + both * 2.;
    w *= mix(.6, 1., abs(dot(l1 > .5 ? v1 / l1 : wn, wn)));
    sum += min(textureLod(tColor, uv, 0.).rgb, vec3(60.)) * w; wsum += w;
  }
  gl_FragColor = vec4(sum / wsum, 1.);
}`;

// Contrast-adaptive sharpening of the finished picture (after AMD FidelityFX RCAS).
export const RCAS = /* glsl */`
vec3 rcas(sampler2D t, ivec2 p, vec3 e, float k){
  ivec2 lim = textureSize(t, 0) - 1;
  vec3 b = texelFetch(t, min(p + ivec2(0, 1), lim), 0).rgb, d = texelFetch(t, max(p - ivec2(1, 0), 0), 0).rgb;
  vec3 f = texelFetch(t, min(p + ivec2(1, 0), lim), 0).rgb, h = texelFetch(t, max(p - ivec2(0, 1), 0), 0).rgb;
  vec3 mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h));
  vec3 hitMin = min(mn, e) / (4. * mx + 1e-4), hitMax = (1. - max(mx, e)) / (4. * mn - 4. - 1e-4);
  vec3 lobe = max(-hitMin, hitMax);
  float l = max(-.1875, min(max(lobe.r, max(lobe.g, lobe.b)), 0.)) * k;
  // leave fine noise alone
  const vec3 W = vec3(.2126, .7152, .0722);
  float lb = dot(b, W), ld = dot(d, W), le = dot(e, W), lf = dot(f, W), lh = dot(h, W);
  float nz = clamp(abs(.25 * (lb + ld + lf + lh) - le) / max(max(max(lb, ld), max(le, max(lf, lh))) - min(min(lb, ld), min(le, min(lf, lh))), 1e-4), 0., 1.);
  l *= 1. - .5 * nz;
  return max((l * (b + d + f + h) + e) / (4. * l + 1.), 0.);
}
`;
