// GLSL for temporal antialiasing, upscaling, motion vectors and per-object motion blur.

// Velocity: rg motion since the last frame in uv (now - then), b view depth, a 1 where an object moved by itself.
export const CAMVEL = /* glsl */`
uniform highp sampler2D tDepth; uniform mat4 uReproj; uniform vec2 uNF;
void main(){
  float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r;
  vec4 p = uReproj * vec4(vUv * 2. - 1., d * 2. - 1., 1.);
  vec2 v = p.w > 0. ? vUv - (p.xy / p.w * .5 + .5) : vec2(0.);
  float z = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x));
  gl_FragColor = vec4(clamp(v, vec2(-2.), vec2(2.)), min(z, 60000.), 0.);
}`;

export const VEL_PARS = /* glsl */`
uniform mat4 velCur, velOld, velModel;
uniform highp sampler2D velData; uniform float velJump;
varying vec4 vVel1, vVel0;
mat4 velMat(int i){
  int size = textureSize(velData, 0).x, j = i * 4, x = j % size, y = j / size;
  return mat4(texelFetch(velData, ivec2(x, y), 0), texelFetch(velData, ivec2(x + 1, y), 0), texelFetch(velData, ivec2(x + 2, y), 0), texelFetch(velData, ivec2(x + 3, y), 0));
}
`;
// velRest: the vertex before skinning. Leaves velThen in object space.
export const VEL_THEN = /* glsl */`
vec4 velThen = vec4(transformed, 1.);
#if defined(VEL_PREV) && !defined(USE_SKINNING)
velThen.xyz = velRest;
#endif
#ifdef USE_SKINNING
{
  vec4 sv = bindMatrix * vec4(velRest, 1.);
  velThen = bindMatrixInverse * (velMat(int(skinIndex.x)) * sv * skinWeight.x + velMat(int(skinIndex.y)) * sv * skinWeight.y + velMat(int(skinIndex.z)) * sv * skinWeight.z + velMat(int(skinIndex.w)) * sv * skinWeight.w);
}
#endif
#ifdef USE_INSTANCING
#ifdef VEL_INST
velThen = velMat(gl_InstanceID) * velThen;
#else
velThen = instanceMatrix * velThen;
#endif
#endif
velThen = velModel * velThen;
`;
export const velOut = now => /* glsl */`
{
  vec4 w1 = ${now};
  // a jump this long in one frame is a teleport or a reshuffled instance
  if (distance(w1.xyz, velThen.xyz) > velJump) velThen = w1;
  vVel1 = velCur * w1; vVel0 = velOld * velThen;
}`;
export const VEL_FRAG = /* glsl */`
uniform highp sampler2D velDepth; uniform vec4 velP; // near, far, tolerance, 1 + reach of fur in metres
varying vec4 vVel1, vVel0;
float velLin(float d){ return velP.x * velP.y / (velP.y - d * (velP.y - velP.x)); }
void main(){
  float zs = velLin(texelFetch(velDepth, ivec2(gl_FragCoord.xy), 0).r), zf = velLin(gl_FragCoord.z);
  float dz = zf - zs;
  // velP.w above 1: how far from the surface fur may stand
  float tol = velP.z * zs + .01 + max(velP.w - 1., 0.);
  if (abs(dz) > tol) discard;
  vec2 v = vVel0.w > 0. ? (vVel1.xy / vVel1.w - vVel0.xy / vVel0.w) * .5 : vec2(0.);
  gl_FragColor = vec4(clamp(v, vec2(-2.), vec2(2.)), min(velP.w > 1. ? zs : zf, 60000.), 1.);
}`;

const TM = /* glsl */`
uniform float uK;
vec3 tm(vec3 c){ c *= uK; return c / (1. + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c / max(1. - max(c.r, max(c.g, c.b)), 2e-3) / uK; }
`;

// Resolve.
export const RESOLVE = TM + /* glsl */`
uniform sampler2D tColor, tHist; // tColor.a: above 0 how much effects changed the pixel, -.5 a softened cut-out edge, -1 dithered coverage
uniform highp sampler2D tVel, tOldVel;
uniform vec4 uIn, uOut;  // w, h, 1/w, 1/h
uniform vec4 uJit;       // jitter in input pixels, reset, still
uniform vec4 uT;         // most frames, most under motion, clip width, clip width where dithered
uniform vec4 uT2;        // kernel scale, reactive gain, disocclusion tolerance, most frames while resampled
uniform vec2 uT3;        // sharpness of the history filter, frames gathered in hair
uniform vec2 uT4;        // frames gathered in fast-moving hair, unused

vec3 ycc(vec3 c){ return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
vec3 rgb(vec3 c){ return max(vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), 0.); }

// Catmull-Rom in five taps, with a slightly stronger negative lobe against the softening of repeated reads.
vec3 hist(vec2 uv, float k){
  vec2 pos = uv * uOut.xy, c = floor(pos - .5) + .5, f = pos - c;
  vec2 w0 = k * f * (-1. + f * (2. - f)), w1 = 1. + f * f * ((k - 3.) + (2. - k) * f), w2 = f * (k + f * ((3. - 2. * k) + (k - 2.) * f)), w3 = k * f * f * (f - 1.);
  vec2 w12 = w1 + w2, t0 = (c - 1.) * uOut.zw, t3 = (c + 2.) * uOut.zw, t12 = (c + w2 / w12) * uOut.zw;
  vec3 s = textureLod(tHist, vec2(t12.x, t0.y), 0.).rgb * (w12.x * w0.y) + textureLod(tHist, vec2(t0.x, t12.y), 0.).rgb * (w0.x * w12.y)
    + textureLod(tHist, t12, 0.).rgb * (w12.x * w12.y) + textureLod(tHist, vec2(t3.x, t12.y), 0.).rgb * (w3.x * w12.y) + textureLod(tHist, vec2(t12.x, t3.y), 0.).rgb * (w12.x * w3.y);
  return max(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.);
}
vec3 clipBox(vec3 lo, vec3 hi, vec3 h){
  vec3 c = .5 * (hi + lo), e = .5 * (hi - lo) + 1e-5, v = h - c, u = abs(v / e);
  float m = max(u.x, max(u.y, u.z));
  return m > 1. ? c + v / m : h;
}

// History alpha: frames gathered in the fraction, and in the whole part how many frames longer
// this pixel counts as hair after dithered coverage was last seen here.
float packA(float n, float mem){ return min(floor(n + .5), 63.) / 64. + mem; }
float histA(vec2 uv){ return texelFetch(tHist, clamp(ivec2(uv * uOut.xy), ivec2(0), ivec2(uOut.xy) - 1), 0).a; }
void main(){
  ivec2 lim = ivec2(uIn.xy) - 1;
  // where this output pixel falls among the jittered input samples
  vec2 pIn = vUv * uIn.xy - .5 - uJit.xy;
  ivec2 c0 = ivec2(floor(pIn + .5));
  vec4 vc = texelFetch(tVel, clamp(c0, ivec2(0), lim), 0), vn = vc; float zf = vc.b;
  for (int i = 0; i < 4; i++) {
    vec4 v = texelFetch(tVel, clamp(c0 + ivec2((i & 1) * 2 - 1, (i >> 1) * 2 - 1), ivec2(0), lim), 0);
    if (v.b < vn.b) vn = v;
    zf = max(zf, v.b);
  }
  bool still = uJit.w > .5;
  // hair and fur: dithered coverage, remembered for a few frames so the gaps between strands count too
  float seen = 0., mem = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) if (texelFetch(tColor, clamp(c0 + ivec2(x, y), ivec2(0), lim), 0).a < -.75) seen = 1.;
  if (uJit.z < .5) mem = floor(histA(vUv - vn.xy));
  if (seen + mem > 0.) for (int i = 0; i < 4; i++) {
    // strands are sparse, so look further for the one in front
    ivec2 t = clamp(c0 + ivec2(i == 0 ? 2 : i == 1 ? -2 : 0, i == 2 ? 2 : i == 3 ? -2 : 0), ivec2(0), lim);
    if (texelFetch(tColor, t, 0).a < -.75) seen = 1.;
    vec4 v = texelFetch(tVel, t, 0); if (v.b < vn.b) vn = v;
  }
  vec2 vel = vn.xy, huv = vUv - vel;
  float speed = length(vel * uOut.xy);
  bool valid = uJit.z < .5 && huv.x > 0. && huv.y > 0. && huv.x < 1. && huv.y < 1.;
  float ha = valid ? histA(huv) : 0.;
  float n = floor(fract(ha) * 64. + .5);
  mem = seen > 0. ? 6. : max(floor(ha) - 1., 0.);
  float hair = step(.5, mem);
  // young or moving history leans on its neighbours to hide the dither
  float loose = hair * (still ? 0. : max(1. - sat(n / 16.), sat(speed / 2.)));
  float ks = n > .5 ? uT2.x : 1.;

  vec3 sum = vec3(0.), m1 = vec3(0.), m2 = vec3(0.), lo = vec3(1e9), hi = vec3(-1e9), mid = vec3(0.);
  float ws = 0., wmax = 0., react = 0., cut = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 t = c0 + ivec2(x, y), tc = clamp(t, ivec2(0), lim);
    vec4 raw = texelFetch(tColor, tc, 0);
    vec3 c = ycc(tm(safe(raw.rgb)));
    vec2 d = (vec2(t) - pIn) * ks;
    #ifdef UPSCALE
    // a tight kernel in output pixels once history exists, a wide one before
    float w = exp(-(n > .5 ? mix(4., 1.5, loose) : 2.29) * dot(d, d));
    #else
    float w = exp(-mix(2.29, 1., loose) * dot(d, d));
    #endif
    sum += c * w; ws += w; wmax = max(wmax, w);
    m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c);
    if (raw.a < -.25) cut = 1.;
    react = max(react, max(raw.a, 0.) * (x == 0 && y == 0 ? 1. : .6));
    if (x == 0 && y == 0) mid = c;
  }
  float dith = max(cut, hair);
  vec3 cur = ws > 1e-4 ? sum / ws : mid;
  #ifndef UPSCALE
  cur = mix(mid, cur, valid ? mix(mix(.3, .7, cut), mix(.6, 1., loose), hair) : mix(.6, 1., dith));
  #endif
  if (!valid) { gl_FragColor = vec4(itm(rgb(cur)), packA(1., mem)); return; }

  vec3 mean = m1 / 9., sd = sqrt(max(m2 / 9. - mean * mean, 0.));
  vec3 h = ycc(tm(safe(speed < .01 ? textureLod(tHist, huv, 0.).rgb : hist(huv, mix(uT3.x, .5, hair)))));

  if (still) {
    // nothing moves: a plain running mean is the right answer
    float a = 1. / (n + 1.);
    #ifdef UPSCALE
    a = clamp(a * mix(.15, 2., wmax), 0., 1.);
    #endif
    gl_FragColor = vec4(itm(rgb(mix(h, cur, a))), packA(n + 1., mem));
    return;
  }

  float moving = sat(speed / 24.);
  react = sat(react * uT2.y);
  // something nearer stood here a frame ago, or has just arrived
  vec4 vo = textureLod(tOldVel, huv, 0.);
  float edge = step(.05 * vn.b, zf - vn.b);
  if (dith < .5) {
    if (vo.a > .5 && vn.a < .5 && vo.b < vn.b * (1. - uT2.z) && edge < .5) n = 0.;
    else if (vn.a > .5 && vo.a < .5 && edge < .5 && abs(vo.b - vn.b) > uT2.z * 2. * vn.b) n = min(n, 1.);
  }
  float most = mix(uT.x, uT.y, moving);
  vec2 fr = abs(fract(huv * uOut.xy) - .5) * 2.;
  float between = sat(max(fr.x, fr.y) * 2.) * step(.01, speed);
  most = mix(most, min(most, uT2.w), between);
  most = mix(most, max(most, uT.x * mix(1., .5, between)), cut * (1. - moving));
  most = mix(most, max(most, mix(uT3.y * mix(1., .5, between), uT4.x, moving)), hair);
  most = mix(most, 1.5, react);
  float gamma = mix(uT.z, .8, max(moving, react));
  gamma = mix(gamma, uT.w, dith * (1. - react) * (1. - moving * mix(.6, .3, hair)));
  #ifdef UPSCALE
  gamma *= 1.5;
  #endif
  vec3 blo = mean - sd * gamma, bhi = mean + sd * gamma;
  if (dith < .5) { blo = max(lo, blo); bhi = min(hi, bhi); }
  if (speed < .5 && react < .1) { blo = min(blo, mix(blo, lo, .5)); bhi = max(bhi, mix(bhi, hi, .5)); }
  vec3 hc = clipBox(blo, bhi, h);
  // history that had to move far is trusted less
  float moved = abs(hc.x - h.x) / (sd.x + .02);
  n = min(n, most) * mix(1., .5, sat(moved - 1.) * (1. - dith));
  float a = 1. / (n + 1.);
  #ifdef UPSCALE
  if (n > .5) a = sat(a * mix(mix(.15, .6, loose), 2., wmax));
  #endif
  a = max(a, react * .6);
  gl_FragColor = vec4(itm(rgb(mix(hc, cur, a))), packA(n + 1., mem));
}`;

// Contrast-adaptive sharpening of the finished picture (after AMD FidelityFX RCAS), with FXAA while history is young.
export const FINISH = /* glsl */`
uniform sampler2D tSrc, tHist; uniform vec2 uPx; uniform vec2 uS; // sharpening, FXAA amount
vec3 F(vec2 o){ return texture2D(tSrc, vUv + o * uPx).rgb; }
void main(){
  vec4 M = texture2D(tSrc, vUv); vec3 e = M.rgb;
  if (uS.y > 0.) {
    float nw = texture2D(tSrc, vUv + vec2(-1, -1) * uPx).a, ne = texture2D(tSrc, vUv + vec2(1, -1) * uPx).a, sw = texture2D(tSrc, vUv + vec2(-1, 1) * uPx).a, se = texture2D(tSrc, vUv + vec2(1, 1) * uPx).a;
    float mn = min(M.a, min(min(nw, ne), min(sw, se))), mx = max(M.a, max(max(nw, ne), max(sw, se)));
    if (mx - mn > max(.03, mx * .12)) {
      vec2 dir = vec2(-((nw + ne) - (sw + se)), ((nw + sw) - (ne + se)));
      float rcp = 1. / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * .03125, 1. / 128.));
      dir = clamp(dir * rcp, -8., 8.) * uPx;
      vec3 a = .5 * (texture2D(tSrc, vUv + dir * (-1. / 6.)).rgb + texture2D(tSrc, vUv + dir * (1. / 6.)).rgb);
      vec3 b = a * .5 + .25 * (texture2D(tSrc, vUv - dir * .5).rgb + texture2D(tSrc, vUv + dir * .5).rgb);
      float lb = luma(b); gl_FragColor = vec4(mix(e, (lb < mn || lb > mx) ? a : b, uS.y), 1.); return;
    }
  }
  vec3 b = F(vec2(0, 1)), d = F(vec2(-1, 0)), f = F(vec2(1, 0)), h = F(vec2(0, -1));
  vec3 mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h));
  vec3 hitMin = min(mn, e) / (4. * mx + 1e-4), hitMax = (1. - max(mx, e)) / (4. * mn - 4. - 1e-4);
  vec3 lobe = max(-hitMin, hitMax);
  float l = max(-.1875, min(max(lobe.r, max(lobe.g, lobe.b)), 0.)) * uS.x;
  float lb = luma(b), ld = luma(d), le = luma(e), lf = luma(f), lh = luma(h);
  float nz = sat(abs(.25 * (lb + ld + lf + lh) - le) / max(max(max(lb, ld), max(le, max(lf, lh))) - min(min(lb, ld), min(le, min(lf, lh))), 1e-4));
  l *= 1. - .5 * nz;
  // dithered hair is sharpened gently
  if (texelFetch(tHist, ivec2(gl_FragCoord.xy), 0).a >= 1.) l *= .4;
  gl_FragColor = vec4(sat3((l * (b + d + f + h) + e) / (4. * l + 1.)), 1.);
}`;

// ---- motion blur after McGuire et al. 2012
const MB = /* glsl */`
uniform highp sampler2D tVel; uniform vec4 uMB; // shutter, longest half streak in pixels, share of camera motion, least motion in pixels
uniform vec4 uSize; uniform mat4 uReproj; uniform vec2 uNF;
// half extent of the streak in output pixels
vec2 blurOf(vec4 v, vec2 uv){
  float d = uNF.y * (v.b - uNF.x) / (v.b * (uNF.y - uNF.x));
  vec4 p = uReproj * vec4(uv * 2. - 1., d * 2. - 1., 1.);
  vec2 cam = p.w > 0. ? uv - (p.xy / p.w * .5 + .5) : vec2(0.);
  vec2 m = v.a > .5 ? (v.xy - cam) + cam * uMB.z : v.xy * uMB.z;
  m *= uMB.x * uSize.xy * .5;
  float l = length(m);
  m *= smoothstep(uMB.w * .5, uMB.w * 1.5, l);
  return l > uMB.y ? m * (uMB.y / l) : m;
}
`;
export const TILEMAX = MB + /* glsl */`
void main(){
  ivec2 o = ivec2(gl_FragCoord.xy) * TILE, lim = textureSize(tVel, 0) - 1;
  vec2 best = vec2(0.); float bl = 0.;
  for (int y = 0; y < TILE; y += 2) for (int x = 0; x < TILE; x += 2) {
    ivec2 p = min(o + ivec2(x, y), lim);
    vec2 v = blurOf(texelFetch(tVel, p, 0), (vec2(p) + .5) / vec2(lim + 1));
    float l = dot(v, v); if (l > bl) { bl = l; best = v; }
  }
  gl_FragColor = vec4(best, 0., 1.);
}`;
export const NEIGHMAX = /* glsl */`
uniform highp sampler2D tTile;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), lim = textureSize(tTile, 0) - 1;
  vec2 best = vec2(0.); float bl = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 v = texelFetch(tTile, clamp(p + ivec2(x, y), ivec2(0), lim), 0).xy;
    float l = dot(v, v);
    if (x != 0 && y != 0 && abs(dot(v, vec2(x, y))) < .7 * sqrt(l)) continue;
    if (l > bl) { bl = l; best = v; }
  }
  gl_FragColor = vec4(best, 0., 1.);
}`;
export const OBJBLUR = MB + /* glsl */`
uniform sampler2D tColor; uniform highp sampler2D tNeigh; uniform vec3 uTiles; // tiles per uv, frame
float cmpZ(float a, float b){ return sat(1. - (a - b) / (.02 * min(a, b) + .05)); }
float spread(float off, float len){ return sat(1. - off / max(len, .5)); }
void main(){
  vec3 c = textureLod(tColor, vUv, 0.).rgb;
  float j = ign(gl_FragCoord.xy + uTiles.z);
  vec2 jit = (vec2(ign(gl_FragCoord.yx + 7.), j) - .5) * .5;
  vec2 vn = texelFetch(tNeigh, clamp(ivec2(vUv * uTiles.xy + jit), ivec2(0), textureSize(tNeigh, 0) - 1), 0).xy;
  float ln = length(vn);
  if (ln < .75) { gl_FragColor = vec4(c, 1.); return; }
  vec4 vc = textureLod(tVel, vUv, 0.);
  vec2 v0 = blurOf(vc, vUv); float l0 = length(v0), z0 = vc.b;
  vec2 wn = vn / ln, wc = l0 > .75 ? v0 / l0 : wn;
  float wsum = max(float(TAPS) / (max(l0, 1.) * 4.), .25);
  vec3 sum = min(c, vec3(60.)) * wsum;
  for (int i = 0; i < TAPS; i++) {
    float t = ((float(i) + j) / float(TAPS)) * 2. - 1.;
    vec2 uv = vUv + ((i & 1) == 0 ? vn : wc * ln) * t * uSize.zw;
    vec4 vs = textureLod(tVel, uv, 0.);
    vec2 v1 = blurOf(vs, uv); float l1 = length(v1), d = abs(t) * ln;
    float fg = cmpZ(vs.b, z0), bg = cmpZ(z0, vs.b);
    float both = (1. - smoothstep(.95 * l1, 1.05 * l1 + .01, d)) * (1. - smoothstep(.95 * l0, 1.05 * l0 + .01, d));
    float w = fg * spread(d, l1) + bg * spread(d, l0) + both * 2.;
    w *= mix(.6, 1., abs(dot(l1 > .5 ? v1 / l1 : wn, wn)));
    sum += min(textureLod(tColor, uv, 0.).rgb, vec3(60.)) * w; wsum += w;
  }
  gl_FragColor = vec4(sum / wsum, 1.);
}`;
