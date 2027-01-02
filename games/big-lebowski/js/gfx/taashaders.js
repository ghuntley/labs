// GLSL for temporal antialiasing, upscaling, motion vectors and motion blur.

const HEAD = `varying vec2 vUv;
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// Tested on the bits, since some compilers drop isnan().
vec3 safe(vec3 c){ uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.0) : clamp(c, 0.0, 200.0); }
`;

// Motion target: rg motion since the last frame in uv (now - then), b view depth,
// a = 1 where an object moved of itself, plus a fraction below 1 for how loosely history is held.
export const CAMVEL = HEAD + `uniform highp sampler2D tDepth; uniform mat4 uReproj, uInvVP, uOldVP; uniform vec4 uCam; // near, far
uniform vec4 uFlow; uniform vec3 uFlowLo, uFlowHi, uStillLo, uStillHi; // uFlow: displacement this frame, on
float linZ(float d){ return uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }
bool inside(vec3 p, vec3 lo, vec3 hi){ return all(greaterThanEqual(p, lo)) && all(lessThanEqual(p, hi)); }
void main(){
  float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).r;
  vec4 c = vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec4 p = uReproj * c; float z = linZ(d), mark = 0.0;
  if (uFlow.w > 0.5 && d < 0.99999) {
    vec4 w = uInvVP * c; w /= w.w;
    if (z > 900.0 && uCam.z > 0.0) { // distant scenery keeps its depth squeezed; undo that
      float e = 900.0 - 1500.0 * log(max(1.0 - (z - 900.0) / 500.0, 0.02));
      w.xyz = cameraPosition + (w.xyz - cameraPosition) * (e / z);
    }
    if (inside(w.xyz, uFlowLo, uFlowHi) && !inside(w.xyz, uStillLo, uStillHi)) { p = uOldVP * vec4(w.xyz - uFlow.xyz, 1.0); mark = 1.0; }
  }
  vec2 v = p.w > 0.0 ? vUv - (p.xy / p.w * 0.5 + 0.5) : vec2(0.0);
  gl_FragColor = vec4(clamp(v, vec2(-2.0), vec2(2.0)), min(z, 60000.0), mark);
}`;

export const VEL_PARS = `
uniform mat4 gvCurVP, gvOldVP, gvOldModel, gvOldBindInv;
uniform highp sampler2D gvOldData; uniform float gvJump;
varying vec4 vGvCur, vGvOld;
mat4 gvOldMat(int i){
  int size = textureSize(gvOldData, 0).x, j = i * 4, x = j % size, y = j / size;
  return mat4(texelFetch(gvOldData, ivec2(x, y), 0), texelFetch(gvOldData, ivec2(x + 1, y), 0), texelFetch(gvOldData, ivec2(x + 2, y), 0), texelFetch(gvOldData, ivec2(x + 3, y), 0));
}
`;
// Follows project_vertex. gvRest holds the vertex before skinning.
export const VEL_MAIN = `
{
  vec4 gvNow = vec4(transformed, 1.0), gvThen = vec4(transformed, 1.0);
  #ifdef GV_OLD_POS
  gvThen.xyz = GV_OLD_POS;
  #endif
  #ifdef USE_SKINNING
  vec3 gvR = gvRest;
  #ifdef GV_OLD_POS
  gvR = GV_OLD_POS;
  #endif
  vec4 sv = bindMatrix * vec4(gvR, 1.0);
  gvThen = gvOldBindInv * (gvOldMat(int(skinIndex.x)) * sv * skinWeight.x + gvOldMat(int(skinIndex.y)) * sv * skinWeight.y + gvOldMat(int(skinIndex.z)) * sv * skinWeight.z + gvOldMat(int(skinIndex.w)) * sv * skinWeight.w);
  #endif
  #ifdef USE_INSTANCING
  gvNow = instanceMatrix * gvNow;
  #ifdef GV_OLD_INST
  gvThen = gvOldMat(gl_InstanceID) * gvThen;
  #else
  gvThen = instanceMatrix * gvThen;
  #endif
  #endif
  vec4 gvW1 = modelMatrix * gvNow, gvW0 = gvOldModel * gvThen;
  // a jump this long in one frame is a teleport or a reshuffled instance
  if (distance(gvW1.xyz, gvW0.xyz) > gvJump) gvW0 = gvW1;
  vGvCur = gvCurVP * gvW1;
  vGvOld = gvOldVP * gvW0;
}`;
export const VEL_FRAG_PARS = `
uniform highp sampler2D gvSceneDepth; uniform vec4 gvVelP; // near, far, tolerance, mark
varying vec4 vGvCur, vGvOld;
float gvLin(float d){ return gvVelP.x * gvVelP.y / (gvVelP.y - d * (gvVelP.y - gvVelP.x)); }
`;
export const VEL_FRAG = `
{
  float zs = gvLin(texelFetch(gvSceneDepth, ivec2(gl_FragCoord.xy), 0).r), zf = gvLin(gl_FragCoord.z);
  if (abs(zf - zs) > gvVelP.z * zs + 0.01) discard;
  vec2 v = vGvOld.w > 0.0 ? (vGvCur.xy / vGvCur.w - vGvOld.xy / vGvOld.w) * 0.5 : vec2(0.0);
  gl_FragColor = vec4(clamp(v, vec2(-2.0), vec2(2.0)), min(zs, 60000.0), gvVelP.w);
}`;

// How much transparent effects changed each pixel.
export const REACT = HEAD + `
uniform sampler2D tMild, tStrong, tFull; uniform vec4 uR; // exposure, gain, mild gain, ceiling
vec3 tm(vec3 c){ c = safe(c) * uR.x; return c / (1.0 + c); }
float diff(vec3 a, vec3 b){ vec3 d = abs(a - b); return max(d.r, max(d.g, d.b)); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 a = tm(texelFetch(tMild, p, 0).rgb), s = tm(texelFetch(tStrong, p, 0).rgb), b = tm(texelFetch(tFull, p, 0).rgb);
  float r = max(smoothstep(0.01, 0.2, diff(s, b)) * uR.y, smoothstep(0.02, 0.3, diff(a, s)) * uR.z);
  gl_FragColor = vec4(min(r, uR.w), 0.0, 0.0, 1.0);
}`;

// Resolve. The alpha of the history holds how many frames it has gathered, over 64, plus 1 for each frame
// that thin or dithered strands seen here lately are still remembered.
export const RESOLVE = HEAD + `
uniform sampler2D tColor, tHist, tReact;
uniform highp sampler2D tVel, tOldVel;
uniform vec4 uIn;    // w, h, 1/w, 1/h
uniform vec4 uOut;
uniform vec4 uJit;   // jitter in input pixels, exposure, reset
uniform vec4 uT;     // most frames gathered, most under motion, clip width, reactive on
uniform vec4 uT2;    // still accumulation, kernel scale, disocclusion tolerance, clip width under motion
uniform vec4 uT3;    // fast motion in pixels, strands about, frames gathered on strands, on strands in motion
uniform vec4 uT4;    // clip width on strands, smoothing of young history on strands, motion in pixels over which leeway fades
float strandOf(float a){ return a > 1.5 && a < 3.5 ? clamp(a - 2.0, 0.0, 1.0) : 0.0; }

float K;
vec3 tm(vec3 c){ c *= K; return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 2e-3) / K; }
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 rgb(vec3 c){ return max(vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), 0.0); }

// Catmull-Rom in five taps.
vec3 hist(vec2 uv){
  vec2 pos = uv * uOut.xy, c = floor(pos - 0.5) + 0.5, f = pos - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, t0 = (c - 1.0) * uOut.zw, t3 = (c + 2.0) * uOut.zw, t12 = (c + w2 / w12) * uOut.zw;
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
  K = uJit.z;
  ivec2 lim = ivec2(uIn.xy) - 1;
  // where this output pixel falls among the jittered input samples
  vec2 pIn = vUv * uIn.xy - 0.5 - uJit.xy;
  ivec2 c0 = ivec2(floor(pIn + 0.5));
  vec4 vc = texelFetch(tVel, clamp(c0, ivec2(0), lim), 0);
  vec4 vn = vc; float zf = vc.b;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2((i & 1) * 2 - 1, (i >> 1) * 2 - 1);
    vec4 v = texelFetch(tVel, clamp(c0 + o, ivec2(0), lim), 0);
    if (v.b < vn.b) vn = v;
    zf = max(zf, v.b);
  }
  // Strands and dithered coverage come and go from frame to frame. Look wider for them, and follow the nearest.
  float st = 0.0, dens = 0.0;
  vec4 vn0 = vn;
  if (uT3.y > 0.5) {
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      ivec2 t = clamp(c0 + ivec2(x, y), ivec2(0), lim);
      float s = strandOf(texelFetch(tColor, t, 0).a);
      if (s > 0.0) { st = max(st, s); dens += 1.0 / 9.0; vec4 v = texelFetch(tVel, t, 0); if (v.b < vn.b) vn = v; }
    }
    if (st <= 0.0) for (int i = 0; i < 4; i++) {
      ivec2 o = i < 2 ? ivec2(i * 4 - 2, 0) : ivec2(0, i * 4 - 10);
      ivec2 t = clamp(c0 + o, ivec2(0), lim);
      float s = strandOf(texelFetch(tColor, t, 0).a);
      if (s > 0.0) { st = max(st, s * 0.6); vec4 v = texelFetch(tVel, t, 0); if (v.b < vn.b) vn = v; }
    }
  }
  // in fast motion strands are followed like anything else
  if (st > 0.0 && length(vn.xy * uOut.xy) > uT4.w) { st = 0.0; dens = 0.0; vn = vn0; }
  vec2 vel = vn.xy, huv = vUv - vel;
  float speed = length(vel * uOut.xy);
  bool valid = uJit.w < 0.5 && huv.x > 0.0 && huv.y > 0.0 && huv.x < 1.0 && huv.y < 1.0;
  float ks = valid ? uT2.y : 1.0;

  vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(1e9), hi = vec3(-1e9), mid = vec3(0.0);
  float ws = 0.0, wmax = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 t = c0 + ivec2(x, y);
    vec3 c = ycc(tm(safe(texelFetch(tColor, clamp(t, ivec2(0), lim), 0).rgb)));
    vec2 d = (vec2(t) - pIn) * ks;
    float d2 = dot(d, d);
    #ifdef UPSCALE
    // Lanczos-2 in the short form of FSR 2
    float tp = max(1.0 - d2 * 0.25, 0.0), w = (1.0 - d2) * tp * tp * tp;
    #else
    float w = exp(-2.29 * d2);
    #endif
    sum += c * w; ws += w; wmax = max(wmax, w);
    m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c);
    if (x == 0 && y == 0) mid = c;
  }
  vec3 cur = ws > 1e-4 ? clamp(sum / ws, lo, hi) : mid;
  #ifndef UPSCALE
  if (valid) cur = mix(mid, cur, 0.4);
  #endif
  vec3 mean = m1 / 9.0, sd = sqrt(max(m2 / 9.0 - mean * mean, 0.0));
  // where strands are sparse the dither shows until enough frames are in
  float sparse = st * (1.0 - smoothstep(0.75, 1.0, dens));
  // solid masses of hair need little of this once they move
  st *= mix(1.0, mix(0.25, 1.0, 1.0 - smoothstep(0.6, 1.0, dens)), smoothstep(0.5, 4.0, speed));
  float hold = st > 0.0 ? 3.0 : 0.0;
  if (!valid) { gl_FragColor = vec4(itm(rgb(mix(cur, mean, sparse * uT4.y))), 1.0 / 64.0 + hold); return; }

  float ha = floor(texelFetch(tHist, clamp(ivec2(huv * uOut.xy), ivec2(0), ivec2(uOut.xy) - 1), 0).a * 64.0 + 0.5);
  float held = floor(ha / 64.0), n = ha - held * 64.0;
  if (uT3.y > 0.5 && st <= 0.0 && held > 0.0 && speed < 3.0) { st = 0.5 * held / 3.0; hold = held - 1.0; }
  vec3 h = ycc(tm(safe(speed < 0.01 ? textureLod(tHist, huv, 0.0).rgb : hist(huv))));

  float moving = clamp(speed / uT3.x, 0.0, 1.0);
  bool live = uT2.x < 0.5;
  float objN = step(0.99, vn.a);
  if (live) {
    // something nearer stood here a frame ago, or something has just arrived
    vec4 vo = textureLod(tOldVel, huv, 0.0);
    float objO = step(0.99, vo.a);
    float edge = step(0.05 * vn.b, zf - vn.b);
    if (st > 0.0) {
      // a gap between strands is no disocclusion; only something solid arriving in front of them is
      if (objN > 0.5 && objO < 0.5 && held <= 0.0 && dens > 0.8 && vn.b < vo.b * (1.0 - uT2.z * 2.0)) n = min(n, 1.0);
      else if (hold < 3.0 && objO > 0.5 && objN < 0.5 && vo.b < vn.b * (1.0 - uT2.z) && speed > 2.0) { n = min(n, 2.0); st = 0.0; hold = 0.0; }
    }
    else if (objO > 0.5 && objN < 0.5 && vo.b < vn.b * (1.0 - uT2.z) && edge < 0.5) n = 0.0;
    else if (objN > 0.5 && objO < 0.5 && edge < 0.5 && abs(vo.b - vn.b) > uT2.z * 2.0 * vn.b) n = min(n, 1.0);
  }
  float react = uT.w > 0.5 ? textureLod(tReact, vUv, 0.0).r : 0.0;
  if (live) react = max(react, vc.a - step(0.99, vc.a));
  react = clamp(react, 0.0, 1.0);

  float most = mix(uT.x, uT.y, moving);
  float gamma = mix(uT.z, uT2.w, max(moving, react));
  // the faster they move, the less leeway history is given
  float calm = st * (1.0 - smoothstep(uT4.z, uT4.w, speed));
  if (st > 0.0) { most = mix(most, mix(uT3.z, uT3.w, moving), calm); gamma = mix(gamma, uT4.x, calm * (1.0 - react)); }
  most = mix(most, 1.5, react);
  vec3 blo = max(lo, mean - sd * gamma), bhi = min(hi, mean + sd * gamma);
  if (!live) { most = 60.0; blo = lo - sd; bhi = hi + sd; }
  else if (speed < 0.5 && react < 0.1) { blo = min(blo, mix(blo, lo, 0.6)); bhi = max(bhi, mix(bhi, hi, 0.6)); }
  if (st > 0.0) {
    // a lone strand missing from this frame's neighbourhood is given a little room
    float room = calm * (1.0 - react);
    vec3 pad = (sd * 0.75 + vec3(0.03, 0.015, 0.015) * (held > 0.0 && dens < 0.3 ? 1.5 : 0.5)) * room;
    blo = min(blo, mix(blo, lo, room) - pad); bhi = max(bhi, mix(bhi, hi, room) + pad);
    cur = mix(cur, mean, sparse * uT4.y * (1.0 - smoothstep(1.0, 6.0, n)) * (1.0 - smoothstep(uT4.z, uT4.w, speed)));
  }
  vec3 hc = clipBox(blo, bhi, h);
  // history that had to move far is trusted less
  float moved = abs(hc.x - h.x) / (sd.x + 0.02);
  n = min(n, most) * mix(1.0, 0.5, clamp(moved - 1.0, 0.0, 1.0) * (live ? 1.0 - 0.7 * calm : 0.0));
  float a = 1.0 / (n + 1.0);
  #ifdef UPSCALE
  // samples that land near this pixel count for more
  if (n > 0.5) a = clamp(a * mix(0.3, 1.6, clamp(wmax, 0.0, 1.0)), 0.0, 1.0);
  #endif
  if (live) a = max(a, react * 0.55);
  vec3 o = mix(hc, cur, a);
  gl_FragColor = vec4(itm(rgb(o)), min(n + 1.0, 63.0) / 64.0 + hold);
}`;

// Contrast-adaptive sharpening after the resolve (after AMD FidelityFX RCAS).
// While the history is young, edges are smoothed across instead.
export const SHARPEN = HEAD + `
uniform sampler2D tSrc; uniform vec4 uS; // exposure, strength, youth
vec3 tm(vec3 c){ c *= uS.x; return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 2e-3) / uS.x; }
vec3 F(ivec2 p){ return tm(texelFetch(tSrc, clamp(p, ivec2(0), textureSize(tSrc, 0) - 1), 0).rgb); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 e = F(p), b = F(p + ivec2(0, 1)), d = F(p - ivec2(1, 0)), f = F(p + ivec2(1, 0)), h = F(p - ivec2(0, 1));
  vec3 mn = min(min(b, d), min(f, h)), mx = max(max(b, d), max(f, h));
  vec3 hitMin = min(mn, e) / (4.0 * mx + 1e-4), hitMax = (1.0 - max(mx, e)) / (4.0 * mn - 4.0 - 1e-4);
  vec3 lobe = max(-hitMin, hitMax);
  float l = max(-0.1875, min(max(lobe.r, max(lobe.g, lobe.b)), 0.0)) * uS.y;
  float lb = lum(b), ld = lum(d), le = lum(e), lf = lum(f), lh = lum(h);
  float range = max(max(lb, ld), max(le, max(lf, lh))) - min(min(lb, ld), min(le, min(lf, lh)));
  // leave fine noise alone
  float nz = clamp(abs(0.25 * (lb + ld + lf + lh) - le) / max(range, 1e-4), 0.0, 1.0);
  l *= 1.0 - 0.5 * nz;
  if (texelFetch(tSrc, p, 0).a >= 1.0) l *= uS.w; // strands are left calmer
  vec3 o = max((l * (b + d + f + h) + e) / (4.0 * l + 1.0), 0.0);
  if (uS.z > 0.0) o = mix(o, (e * 2.0 + b + d + f + h) / 6.0, uS.z * smoothstep(0.08, 0.3, range) * 0.8);
  gl_FragColor = vec4(itm(o), 1.0);
}`;

// Motion blur after McGuire et al. 2012 and Guertin et al. 2014.
const MB = `
uniform highp sampler2D tVel; uniform vec4 uMB; // shutter, longest blur in pixels, share of camera motion, shortest
uniform vec4 uMBSize; // w, h, 1/w, 1/h
vec2 blurOf(vec4 v){
  vec2 b = v.xy * uMB.x * (v.a > 0.99 ? 1.0 : uMB.z) * uMBSize.xy * 0.5;
  float l = length(b);
  return l > uMB.y ? b * (uMB.y / l) : b;
}
`;
export const TILEMAX = HEAD + MB + `
void main(){
  ivec2 o = ivec2(gl_FragCoord.xy) * TILE, lim = textureSize(tVel, 0) - 1;
  vec2 best = vec2(0.0); float bl = 0.0;
  for (int y = 0; y < TILE; y += 2) for (int x = 0; x < TILE; x += 2) {
    vec2 v = blurOf(texelFetch(tVel, min(o + ivec2(x, y), lim), 0));
    float l = dot(v, v); if (l > bl) { bl = l; best = v; }
  }
  gl_FragColor = vec4(best, 0.0, 1.0);
}`;
export const NEIGHMAX = HEAD + `
uniform highp sampler2D tTile;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), lim = textureSize(tTile, 0) - 1;
  vec2 best = vec2(0.0); float bl = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 v = texelFetch(tTile, clamp(p + ivec2(x, y), ivec2(0), lim), 0).xy;
    float l = dot(v, v);
    if (x != 0 && y != 0 && abs(dot(v, vec2(x, y))) < 0.7 * sqrt(l)) continue;
    if (l > bl) { bl = l; best = v; }
  }
  gl_FragColor = vec4(best, 0.0, 1.0);
}`;
export const OBJBLUR = HEAD + MB + `
uniform sampler2D tColor; uniform highp sampler2D tNeigh; uniform vec4 uTiles; // tiles per uv xy, frame, exposure
float cmpZ(float a, float b){ return clamp(1.0 - (a - b) / (0.02 * min(a, b) + 0.05), 0.0, 1.0); }
float spread(float off, float len){ return clamp(1.0 - off / max(len, 0.5), 0.0, 1.0); }
void main(){
  vec3 c = textureLod(tColor, vUv, 0.0).rgb;
  float j = ign(gl_FragCoord.xy + uTiles.z);
  ivec2 tl = textureSize(tNeigh, 0) - 1;
  vec2 jit = (vec2(ign(gl_FragCoord.yx + 7.0), j) - 0.5) * 0.5;
  vec2 vn = texelFetch(tNeigh, clamp(ivec2(vUv * uTiles.xy + jit), ivec2(0), tl), 0).xy;
  float ln = length(vn);
  if (ln < uMB.w) { gl_FragColor = vec4(c, 1.0); return; }
  vec4 vc = textureLod(tVel, vUv, 0.0);
  vec2 v0 = blurOf(vc); float l0 = length(v0), z0 = vc.b;
  vec2 wn = vn / ln, wc = l0 > uMB.w ? v0 / l0 : wn;
  float top = 30.0 / uTiles.w;
  float wsum = max(float(TAPS) / (max(l0, 1.0) * 4.0), 0.25);
  vec3 sum = min(c, vec3(top)) * wsum;
  for (int i = 0; i < TAPS; i++) {
    float t = ((float(i) + j) / float(TAPS)) * 2.0 - 1.0;
    vec2 dir = (i & 1) == 0 ? vn : wc * ln;
    vec2 uv = vUv + dir * t * uMBSize.zw;
    vec4 vs = textureLod(tVel, uv, 0.0);
    vec2 v1 = blurOf(vs); float l1 = length(v1), d = abs(t) * ln;
    float fg = cmpZ(vs.b, z0), bg = cmpZ(z0, vs.b);
    float both = (1.0 - smoothstep(0.95 * l1, 1.05 * l1 + 0.01, d)) * (1.0 - smoothstep(0.95 * l0, 1.05 * l0 + 0.01, d));
    float w = fg * spread(d, l1) + bg * spread(d, l0) + both * 2.0;
    w *= mix(0.6, 1.0, abs(dot(l1 > 0.5 ? v1 / l1 : wn, wn)));
    sum += min(textureLod(tColor, uv, 0.0).rgb, vec3(top)) * w; wsum += w;
  }
  gl_FragColor = vec4(sum / wsum, 1.0);
}`;
