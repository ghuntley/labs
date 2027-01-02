// HDR post chain: occlusion, contact shadows and bounce; volumetric light; depth of field;
// bloom and eye adaptation; ACES tone mapping, grading and antialiasing.
import * as THREE from '../vendor/three.module.min.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, DAPPLE_GLSL } from './shared.js';
import { TUNE } from './tune.js';
import { createTAA } from './taa.js';
import { LIMITS, trustIn } from './grade.js';
import { RCAS } from './taaglsl.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = `${NOISE_GLSL}
varying vec2 vUv;
uniform sampler2D tDepth; uniform vec4 uProj; uniform vec2 uPx; // uProj: 1/P00, 1/P11, near, far
float linZ(float d){ float n = uProj.z, f = uProj.w; return n * f / (f - d * (f - n)); }
float zAt(vec2 uv){ return linZ(textureLod(tDepth, uv, 0.).x); }
vec3 vpos(vec2 uv, float z){ return vec3((uv * 2. - 1.) * uProj.xy * z, -z); }
`;

const AO = `${HEAD}
uniform sampler2D tColor; uniform vec4 uAo; uniform vec3 uSunV; uniform float uFrame; uniform vec4 uSubj; uniform vec3 uSubjV;
// rgb: gathered bounce, a: visibility
void main(){
  float d = textureLod(tDepth, vUv, 0.).x;
  if (d >= .99999) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  float z = linZ(d); vec3 P = vpos(vUv, z);
  vec2 e = uPx * 2.;
  vec3 r = vpos(vUv + vec2(e.x, 0.), zAt(vUv + vec2(e.x, 0.))) - P, l = P - vpos(vUv - vec2(e.x, 0.), zAt(vUv - vec2(e.x, 0.)));
  vec3 t = vpos(vUv + vec2(0., e.y), zAt(vUv + vec2(0., e.y))) - P, b = P - vpos(vUv - vec2(0., e.y), zAt(vUv - vec2(0., e.y)));
  vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
  vec3 V = normalize(-P);
  float scale = clamp(z * .25, .15, 1.5);
  float R = uAo.x * scale;
  vec2 rUv = min(R / (z * uProj.xy) * .5, vec2(.12));
  float n0 = gIgn(gl_FragCoord.xy + uFrame), n1 = gIgn(gl_FragCoord.xy + 17. + uFrame);
  float vis = 0.; vec3 gi = vec3(0.);
  // ground-truth style horizon search over a few slices
  for (int s = 0; s < SLICES; s++) {
    float a = (float(s) + n0) / float(SLICES) * 3.14159;
    vec2 dir = vec2(cos(a), sin(a));
    vec3 sd = vec3(dir, 0.), od = sd - dot(sd, V) * V;
    vec3 ax = normalize(cross(od, V)); vec3 pn = N - ax * dot(N, ax); float pl = length(pn);
    float cosN = clamp(dot(pn, V) / max(pl, 1e-4), 0., 1.);
    float nA = sign(dot(od, pn)) * acos(cosN);
    vec2 hc = vec2(-1.);
    for (int k = 0; k < 2; k++) {
      float sg = k == 0 ? 1. : -1.; float best = -1.;
      for (int i = 0; i < TAPS; i++) {
        float f = (float(i) + n1) / float(TAPS); f = f * f * .9 + .04 + f * .06;
        vec2 uv = vUv + dir * sg * f * rUv;
        vec3 S = vpos(uv, zAt(uv)) - P; float L = length(S);
        float h = dot(S, V) / max(L, 1e-4);
        float w = clamp(1. - (L - R * .5) / (R * 1.2), 0., 1.);
        best = max(best, mix(-1., h, w));
        #ifdef BOUNCE
        if (i >= TAPS - 2) {
          vec2 uv2 = vUv + dir * sg * (f * 2.2) * rUv;
          vec3 S2 = vpos(uv2, zAt(uv2)) - P; float L2 = length(S2);
          float c = max(dot(N, S2 / max(L2, 1e-4)), 0.) * clamp(1. - L2 / (R * 5.), 0., 1.);
          gi += min(textureLod(tColor, uv2, 0.).rgb, vec3(6.)) * c;
        }
        #endif
      }
      hc[k] = best;
    }
    float h1 = nA + max(-acos(clamp(hc.y, -1., 1.)) - nA, -1.5708), h2 = nA + min(acos(clamp(hc.x, -1., 1.)) - nA, 1.5708);
    vis += pl * .25 * ((cosN + 2. * h1 * sin(nA) - cos(2. * h1 - nA)) + (cosN + 2. * h2 * sin(nA) - cos(2. * h2 - nA)));
  }
  vis = clamp(vis / float(SLICES), 0., 1.);
  vis = clamp(mix(1., pow(vis, 1.3), uAo.y * (1. - smoothstep(60., 140., z))), 0., 1.);
  gi *= 1. / float(SLICES * 4);
  // contact shadows toward the sun
  float cs = 1.;
  #ifdef CONTACT
  // on a subject lit by the shot rig the key has its own shadow
  float onS = uSubj.w > 0. ? 1. - smoothstep(uSubj.w * .7, uSubj.w, length(P - uSubj.xyz)) : 0.;
  vec3 cdir = onS > .5 ? uSubjV : uSunV; float ck = mix(uAo.z, .3, onS);
  if (ck > 0. && z < 40. && dot(N, cdir) > 0.) {
    float len = uAo.w * scale * mix(1., .5, onS); vec3 Q = P + N * (.01 + z * .002);
    for (int i = 0; i < 10; i++) {
      vec3 X = Q + cdir * len * ((float(i) + n1) / 10.);
      vec2 uv = X.xy / (-X.z * uProj.xy) * .5 + .5;
      float dz = -X.z - zAt(uv);
      if (dz > .004 * scale + z * .0015 && dz < .25 * scale + .05) { cs = 0.; break; }
    }
    cs = mix(cs, 1., smoothstep(25., 40., z));
    cs = mix(1., cs, ck);
  }
  #endif
  gl_FragColor = vec4(gi, vis * cs);
}`;

const BLUR = `${HEAD}
uniform sampler2D tIn; uniform vec2 uDir;
void main(){
  float z = zAt(vUv); vec4 acc = texture2D(tIn, vUv); float w = 1.;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue;
    vec2 uv = vUv + uDir * float(i);
    float k = exp(-float(i * i) * .15) * max(0., 1. - abs(zAt(uv) - z) / (z * .06 + .02));
    acc += texture2D(tIn, uv) * k; w += k; }
  gl_FragColor = acc / w;
}`;

export const MAX_SHAFTS = 8, MAX_HALOS = 8;
const VOL = `${HEAD}${UNIFORMS_GLSL}${DAPPLE_GLSL}
uniform mat4 uCamW, uShM; uniform sampler2D tShadow; uniform vec4 uVol; uniform vec3 uVolC;
uniform vec4 uShA[${MAX_SHAFTS}], uShB[${MAX_SHAFTS}], uShC[${MAX_SHAFTS}], uShD[${MAX_SHAFTS}];
uniform vec4 uHaP[${MAX_HALOS}], uHaC[${MAX_HALOS}];
uniform vec2 uCount; uniform float uFrame;
float unpackD(vec4 v){ return v.r; }
float phase(float c, float g){ float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5) * .0796; }
void main(){
  float z = min(zAt(vUv), 2000.);
  vec3 vp = vpos(vUv, z); vec3 ro = uCamW[3].xyz; vec3 rdW = mat3(uCamW) * vp; float far = length(rdW); vec3 rd = rdW / far;
  float j = gIgn(gl_FragCoord.xy + uFrame);
  vec3 acc = vec3(0.);
  float mu = dot(rd, gSun.xyz);
  #ifdef MARCH
  if (uVol.x > 0.) {
    float len = min(far, uVol.y), s = 0.;
    for (int i = 0; i < VSTEPS; i++) {
      float f = (float(i) + j) / float(VSTEPS); float t = len * f * (f * .6 + .4);
      vec3 p = ro + rd * t;
      vec4 sc = uShM * vec4(p, 1.); sc.xyz /= sc.w;
      float v = 1.;
      if (sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1. && sc.z < 1.) v = step(sc.z - .0005, unpackD(textureLod(tShadow, sc.xy, 0.)));
      else v = uVol.w;
      float den = exp(-max(p.y - gFog2.x, 0.) * uVol.z);
      s += v * gDappleAt(p) * den * (.4 + 1.2 * f);
    }
    s *= len / float(VSTEPS);
    // forward scattering is capped so that looking into a low sun never whites out the frame
    vec3 sc2 = uVolC * s * uVol.x * (min(phase(mu, .6), .3) * 2.2 + .05);
    float pk = max(sc2.r, max(sc2.g, sc2.b));
    acc += sc2 / (1. + pk / ${TUNE.volMax.toFixed(2)});
  }
  #endif
  // authored shafts: soft cones integrated along the view ray
  for (int i = 0; i < ${MAX_SHAFTS}; i++) {
    if (float(i) >= uCount.x) break;
    vec3 A = uShA[i].xyz, B = uShB[i].xyz; float r0 = uShA[i].w, r1 = uShB[i].w;
    vec3 ax = B - A; float L = length(ax); ax /= L;
    // closest approach between the two lines
    vec3 w0 = ro - A; float b = dot(rd, ax), dd = dot(rd, w0), e = dot(ax, w0), den = max(1. - b * b, 1e-3);
    float tc = (b * e - dd) / den;
    float rm = max(r0, r1), span = min(rm / sqrt(den), L);
    float t0 = max(tc - span * 1.2, 0.), t1 = min(tc + span * 1.2, far);
    if (den < .02) { t0 = 0.; t1 = min(far, length(w0) + L); }
    if (t1 <= t0) continue;
    float sum = 0.; float st = (t1 - t0) / 10.;
    vec3 T = normalize(cross(ax, abs(ax.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), Bt = cross(ax, T);
    for (int k = 0; k < 10; k++) {
      vec3 p = ro + rd * (t0 + (float(k) + j) * st) - A;
      float h = dot(p, ax) / L; if (h < 0. || h > 1.) continue;
      vec2 q = vec2(dot(p, T), dot(p, Bt)) / mix(r0, r1, h);
      q.x /= uShD[i].x;
      float rr = uShD[i].y > .5 ? max(abs(q.x), abs(q.y)) : length(q);
      float m = smoothstep(1., .35, rr) * smoothstep(0., .12, h) * smoothstep(1., .55, h);
      if (m > 0.) { float n = textureLod(gNoise, q * .35 + float(i) * .37 + gSun.w * .01, 0.).r; sum += m * mix(1., smoothstep(.25, .75, n) * 1.8, uShC[i].w); }
    }
    float ph = .6 + 1.6 * pow(max(dot(rd, -ax), 0.), 3.) + .4 * pow(max(dot(rd, ax), 0.), 3.);
    acc += uShC[i].rgb * sum * st / max(rm, .3) * .05 * ph;
  }
  // haze around lamps: closed-form integral of inverse-square in-scattering
  for (int i = 0; i < ${MAX_HALOS}; i++) {
    if (float(i) >= uCount.y) break;
    vec3 L = uHaP[i].xyz - ro; float t = dot(L, rd); float h = sqrt(max(dot(L, L) - t * t, 0.) + .08);
    float I = (atan((far - t) / h) - atan(-t / h)) / h;
    float win = clamp(1. - h / uHaP[i].w, 0., 1.);
    acc += uHaC[i].rgb * I * win * win;
  }
  gl_FragColor = vec4(min(acc, vec3(20.)), 1.);
}`;

const COMPOSE = `${HEAD}
uniform sampler2D tColor, tAo, tVol; uniform vec4 uK; uniform vec4 uHaze[${4}]; uniform float uTime;
void main(){
  vec2 uv = vUv; float z = zAt(uv);
  #ifdef HAZE
  for (int i = 0; i < 4; i++) { vec4 h = uHaze[i]; if (h.z <= 0.) continue;
    vec2 d = (uv - h.xy) * vec2(uPx.y / uPx.x, 1.); float m = smoothstep(h.z, 0., length(d * vec2(1., .7)));
    if (m > 0. && z > h.w) uv += (vec2(sin(uv.y * 180. + uTime * 9. + sin(uv.x * 90.)), cos(uv.x * 160. + uTime * 7.)) * .0025) * m; }
  #endif
  vec3 c = texture2D(tColor, uv).rgb;
  c = min(c, vec3(200.)); if (any(isnan(c))) c = vec3(0.);
  if (uK.x > 0.) {
    vec4 ao = texture2D(tAo, uv);
    float l = gLuma(c);
    // bright emitters and strongly lit areas keep their light
    float k = mix(ao.a, 1., smoothstep(2., 8., l));
    vec3 hue = c / max(max(c.r, max(c.g, c.b)), 1e-3);
    // occluded creases pick up a little of the surface's own colour
    c *= mix(vec3(k), vec3(k) + (1. - k) * k * hue * .6, .7);
    c += ao.rgb * uK.y * (.3 + .7 * hue) * clamp(l * 3. + .2, 0., 1.) * (1. - smoothstep(1., 4., l)) * .5;
  }
  if (uK.z > 0.) c += texture2D(tVol, uv).rgb * uK.z;
  gl_FragColor = vec4(c, 1.);
}`;

const COC = `
uniform vec4 uDof; // focus, aperture, max radius px, near scale
float coc(float z){ float c = (1. - uDof.x / max(z, 1e-3)) * uDof.y; return clamp(c < 0. ? c * uDof.w : c, -1., 1.); }`;
const DOF_PRE = `${HEAD}${COC}
uniform sampler2D tColor;
void main(){ vec3 c = vec3(0.); float cc = 0., wsum = 0.;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1) - .5; vec2 uv = vUv + o * uPx; float k = coc(zAt(uv)); vec3 s = min(texture2D(tColor, uv).rgb, vec3(24.)); float w = 1. / (1. + gLuma(s) * .1); c += s * w; wsum += w; cc = abs(k) > abs(cc) ? k : cc; }
  gl_FragColor = vec4(c / wsum, cc); }`;
const DOF = `${HEAD}${COC}
uniform sampler2D tIn;
void main(){
  vec4 C = texture2D(tIn, vUv); vec3 acc = C.rgb; float w = 1., nearA = 0.;
  float R = uDof.z; float rot = gIgn(gl_FragCoord.xy) * 6.283;
  for (int i = 0; i < DTAPS; i++) {
    float f = sqrt((float(i) + .5) / float(DTAPS)), a = float(i) * 2.39996 + rot;
    vec4 S = texture2D(tIn, vUv + vec2(cos(a), sin(a)) * f * R * uPx * 2.);
    float sc = S.a > C.a ? min(abs(S.a), abs(C.a) * 2.) : abs(S.a);
    if (S.a > 0. && C.a < S.a) sc = min(sc, abs(C.a));
    float k = smoothstep(f - .08, f + .08, sc);
    acc += S.rgb * k; w += k;
    if (S.a < 0.) nearA += k * -S.a;
  }
  gl_FragColor = vec4(acc / w, max(abs(C.a), nearA / float(DTAPS) * 2.));
}`;

const DOWN = `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform vec4 uPre;
float lm(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
vec3 pre(vec3 c){ c = min(c, vec3(60.)); if (uPre.x <= 0.) return c; float l = max(c.r, max(c.g, c.b)) * uPre.z; float s = clamp(l - uPre.x + uPre.y, 0., 2. * uPre.y); s = s * s / (4. * uPre.y + 1e-4); return c * max(s, l - uPre.x) / max(l, 1e-4); }
void main(){
  vec3 a = texture2D(tIn, vUv).rgb, b = texture2D(tIn, vUv + uPx * vec2(-1., -1.)).rgb, c = texture2D(tIn, vUv + uPx * vec2(1., -1.)).rgb, d = texture2D(tIn, vUv + uPx * vec2(-1., 1.)).rgb, e = texture2D(tIn, vUv + uPx * vec2(1., 1.)).rgb;
  if (uPre.w > 0.) { a = pre(a); b = pre(b); c = pre(c); d = pre(d); e = pre(e);
    float wa = .5 / (1. + lm(a)), wb = .125 / (1. + lm(b)), wc = .125 / (1. + lm(c)), wd = .125 / (1. + lm(d)), we = .125 / (1. + lm(e));
    gl_FragColor = vec4((a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we), 1.); return; }
  gl_FragColor = vec4(a * .5 + (b + c + d + e) * .125, 1.);
}`;
const UP = `varying vec2 vUv; uniform sampler2D tIn, tBase; uniform vec2 uPx; uniform float uMixK;
void main(){ vec3 s = vec3(0.);
  s += texture2D(tIn, vUv + uPx * vec2(-1., 0.)).rgb + texture2D(tIn, vUv + uPx * vec2(1., 0.)).rgb + texture2D(tIn, vUv + uPx * vec2(0., -1.)).rgb + texture2D(tIn, vUv + uPx * vec2(0., 1.)).rgb;
  s = s * 2. + texture2D(tIn, vUv + uPx).rgb + texture2D(tIn, vUv - uPx).rgb + texture2D(tIn, vUv + uPx * vec2(1., -1.)).rgb + texture2D(tIn, vUv + uPx * vec2(-1., 1.)).rgb;
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, s / 12., uMixK), 1.); }`;

// Meter: log luminance and colour of each cell, then adaptation in a row of texels.
const METER = `varying vec2 vUv; uniform sampler2D tIn;
void main(){ float s = 0.; vec3 acc = vec3(0.);
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { vec2 uv = vUv + (vec2(i, j) - 1.5) / 64.; vec3 c = clamp(texture2D(tIn, uv).rgb, 0., 16.); float l = dot(c, vec3(.2126, .7152, .0722)); s += log2(clamp(l, 1e-3, 16.)); acc += c; }
  acc /= 16.;
  gl_FragColor = vec4(s / 16., acc); }`;
const lim = r => r.map(v => v.toFixed(3)).join(', ');
// Histogram of the meter, one bin a texel: x cells in the bin, y their summed offset inside it.
const BINS = 56, BIN0 = -10, BINW = .25;
const HIST = `uniform sampler2D tIn; uniform float uBars;
void main(){ float b = floor(gl_FragCoord.x), n = 0., o = 0.;
  for (int j = 0; j < 16; j++) { float y = (float(j) + .5) / 16.; if (y < uBars || y > 1. - uBars) continue;
    for (int i = 0; i < 16; i++) { float v = clamp((texelFetch(tIn, ivec2(i, j), 0).r - (${BIN0.toFixed(1)})) / ${BINW}, 0., ${BINS - .001});
      if (floor(v) == b) { n += 1.; o += fract(v); } } }
  gl_FragColor = vec4(n, o, 0., 1.); }`;
// Texel 0: x stops of exposure, y mean, z stops of that from the fit, w pivot.
// Texel 1: x, y slopes below and above the pivot, z saturation. Texels 2, 3: colour gains for the darker and brighter parts.
const ADAPT = `varying vec2 vUv; uniform sampler2D tIn, tPrev, tHist; uniform vec4 uAd; uniform vec2 uRate;
uniform vec4 uF0;   // wanted median, pull, lowest and highest trim
uniform vec4 uF1;   // spread below, spread above, tone pull, tint pull
uniform vec4 uF2;   // wanted colour ratios below and above
uniform vec4 uF3;   // log2 base exposure, share of height hidden by bars, tint limit, on
uniform vec4 uF4;   // wanted saturation, its pull, usual trim, trust in this frame
uniform float uHold;   // 1 while a passing effect lights the frame: its highlights stay
vec4 cell(int i, int j){ return texelFetch(tIn, ivec2(i, j), 0); }
bool inside(int j){ float y = (float(j) + .5) / 16.; return y >= uF3.y && y <= 1. - uF3.y; }
vec3 pct(float n){
  vec3 want = vec3(.1, .5, .9) * n, q = vec3(4.), got = vec3(0.); float c = 0.;
  for (int i = 0; i < ${BINS}; i++) {
    vec2 h = texelFetch(tHist, ivec2(i, 0), 0).xy;
    if (h.x <= 0.) continue;
    vec3 hit = step(want, vec3(c + h.x)) * (1. - got);
    // spread the bin's cells around their mean
    float mid = float(i) + h.y / h.x;
    q = mix(q, ${BIN0.toFixed(1)} + (mid + clamp((want - c) / h.x - .5, -.5, .5) * .5) * ${BINW}, hit);
    got = max(got, hit); c += h.x;
    if (got.z > 0.) break;
  }
  return q;
}
vec3 gains(vec3 c, vec2 want){
  c = max(c, vec3(1e-5));
  vec2 have = log2(c.rb / c.g);
  vec2 d = clamp((want - have) * uF1.w, -uF3.z, uF3.z);
  vec3 g = vec3(exp2(d.x), 1., exp2(d.y));
  return g / dot(g, vec3(.2126, .7152, .0722));
}
void main(){
  int o = int(gl_FragCoord.x);
  vec4 prev = texelFetch(tPrev, ivec2(o, 0), 0);
  bool snap = isnan(prev.r) || uAd.w < 0.;
  float dt = max(uAd.w, 0.);
  float avg = 0., goal = 0.;
  if (o == 0) {
    float s = 0., w = 0.;
    for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) { vec2 uv = (vec2(i, j) + .5) / 8.; vec2 d = uv - .5; float k = 1.2 - length(d) * 1.6; s += texture2D(tIn, uv).r * k; w += k; }
    avg = s / w; goal = clamp(log2(uAd.x) - avg, uAd.y, uAd.z) * .7;
  }
  vec4 now = o == 0 ? vec4(goal, avg, 0., 0.) : vec4(1.);
  if (uF3.w > 0.) {
    float n = 0.; for (int j = 0; j < 16; j++) if (inside(j)) n += 16.;
    vec3 q = pct(n);
    if (o == 0) {
      float ex = goal + uF3.x;
      float have = q.y + clamp(q.z - uF1.y - q.y, -${LIMITS.reach.toFixed(2)}, ${LIMITS.reach.toFixed(2)}) * .35 + ex;
      float ev = mix(uF4.z, clamp((uF0.x - have) * uF0.y, uF0.z, uF0.w), uF4.w);
      now = vec4(goal + ev, avg, ev, q.y + ex + ev);
    } else if (o == 1) {
      float sat = 0., sn = 0.;
      for (int j = 0; j < 16; j++) { if (!inside(j)) continue; for (int i = 0; i < 16; i++) { vec4 v = cell(i, j); if (v.r < q.x) continue;
        float hi = max(v.g, max(v.b, v.a)), lo = min(v.g, min(v.b, v.a)); sat += (hi - lo) / max(hi, 1e-5); sn += 1.; } }
      sat = max(sat / max(sn, 1.) * .94 - .055, .05);
      float s0 = clamp(mix(1., uF1.x / max(q.y - q.x, .3), uF1.z), ${lim(LIMITS.lo)}), s1 = clamp(mix(1., uF1.y / max(q.z - q.y, .3), uF1.z), ${lim(LIMITS.hi)});
      float sv = clamp(pow(uF4.x / sat, uF4.y), ${lim(LIMITS.sat)});
      now = vec4(s0, mix(s1, max(s1, 1.), uHold), mix(sv, max(sv, 1.), uHold), 1.);
    } else {
      vec3 c = vec3(0.);
      for (int j = 0; j < 16; j++) { if (!inside(j)) continue; for (int i = 0; i < 16; i++) { vec4 v = cell(i, j);
        if (o == 2 ? (v.r >= q.x && v.r <= q.y) : (v.r > q.y && v.r <= q.z + 1.5)) c += v.gba / max(dot(v.gba, vec3(.2126, .7152, .0722)), 1e-4) * (o == 2 ? 1. : sqrt(exp2(v.r))); } }
      now = vec4(gains(c, o == 2 ? uF2.xy : uF2.zw), 1.);
    }
  }
  if (snap) { gl_FragColor = now; return; }
  if (o == 0) {
    float r = 1. - exp(-(now.x > prev.x ? uRate.x : uRate.y) * dt);
    gl_FragColor = vec4(mix(prev.x, now.x, r), avg, mix(prev.z, now.z, r), mix(prev.w, now.w, r));
  } else gl_FragColor = mix(prev, now, 1. - exp(-uRate.y * .6 * dt));
}`;

const RAYS = `${HEAD}
uniform sampler2D tColor; uniform vec4 uSunS;
void main(){ vec2 d = (uSunS.xy - vUv) / 24.; vec2 uv = vUv + d * gIgn(gl_FragCoord.xy); vec3 acc = vec3(0.); float w = 1.;
  for (int i = 0; i < 24; i++) { float sky = step(.9999, textureLod(tDepth, uv, 0.).x); acc += min(texture2D(tColor, uv).rgb, vec3(8.)) * sky * w; w *= .95; uv += d; }
  gl_FragColor = vec4(acc / 24. * uSunS.z, 1.); }`;

export const ACES = `
vec3 acesFit(vec3 v){ vec3 a = v * (v + .0245786) - .000090537; vec3 b = v * (.983729 * v + .432951) + .238081; return a / b; }
vec3 aces(vec3 c){
  const mat3 I = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777);
  const mat3 O = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
  return clamp(O * acesFit(I * (c / .6)), 0., 1.);
}`;

const FINAL = `${HEAD}${COC}${ACES}
uniform sampler2D tColor, tBloom, tDof, tExp, tRays, tWide;
uniform vec4 uG;      // exposure, saturation, contrast, bloom
uniform vec3 uLift, uGain, uTint;
uniform vec4 uP1;     // fade, flash, hurt, desat
uniform vec4 uP2;     // dream, glow, vignette, white
uniform vec4 uP3;     // sepia, blur, slow, time
uniform vec4 uP4;     // dof on, rays, auto exposure, aspect
uniform vec4 uFit;    // fit on, extra stops, extra contrast, share spared on the people in frame
uniform vec4 uKeepA[3], uKeepB[3];   // view-space head and radius, feet and weight
// A soft window around each person in frame, held to their depth.
float kept(vec2 uv){
  float z = zAt(uv); vec3 P = vpos(uv, z), rd = normalize(vpos(uv, 1.)); float w = 0.;
  for (int i = 0; i < 3; i++) {
    if (uKeepB[i].w <= 0.) break;
    vec3 a = uKeepA[i].xyz, ab = uKeepB[i].xyz - a; float r = uKeepA[i].w;
    // nearest point of the body to this pixel's ray
    float t = max(dot(a, rd), 0.); vec3 q = rd * t;
    vec3 c = a + ab * clamp(dot(q - a, ab) / max(dot(ab, ab), 1e-6), 0., 1.);
    t = max(dot(c, rd), 0.); q = rd * t;
    c = a + ab * clamp(dot(q - a, ab) / max(dot(ab, ab), 1e-6), 0., 1.);
    float side = length(rd * max(dot(c, rd), 0.) - c) / r;
    float deep = abs(P.z - c.z) / r;
    w = max(w, uKeepB[i].w * (1. - smoothstep(.8, 1.8, side)) * (1. - smoothstep(1., 3., deep)));
  }
  return w;
}
float bend(float e, vec2 s){ float a = abs(e), r = 3.; return e + sign(e) * ((e < 0. ? s.x : s.y) - 1.) * (a < r ? a : r + (a - r) / (1. + (a - r) * .5)); }
void main(){
  vec2 uv = vUv, cc = uv - .5;
  float dream = uP2.x;
  if (dream > 0.) uv += vec2(sin(uv.y * 9. + uP3.w * 1.3), cos(uv.x * 8. + uP3.w * 1.1)) * .004 * dream;
  vec3 c = texture2D(tColor, uv).rgb;
  if (uP3.z > .01 || uP1.z > .01) { float k = (uP3.z * .004 + uP1.z * .006) * dot(cc, cc) * 4.; c.r = texture2D(tColor, uv + cc * k).r; c.b = texture2D(tColor, uv - cc * k).b; }
  if (uP4.x > 0.) { vec4 d = texture2D(tDof, uv); float k = abs(coc(zAt(uv))); c = mix(c, d.rgb, smoothstep(.04, .3, max(k, d.a * .8))); }
  vec3 wide = texture2D(tWide, uv).rgb;
  if (uP3.y > 0.) c = mix(c, wide, clamp(uP3.y, 0., 1.));
  if (dream > 0.) { c = mix(c, wide, dream * (.25 + .6 * smoothstep(.1, .6, length(cc)))); c += wide * dream * .25; }
  vec4 E = uP4.z > 0. ? texelFetch(tExp, ivec2(0), 0) : vec4(0.);
  float ex = uG.x * exp2(E.r + uFit.y);
  c += texture2D(tBloom, uv).rgb * uG.w;
  c += wide * uP2.y * .6;
  if (uP4.y > 0.) c += texture2D(tRays, uv).rgb * uP4.y;
  c *= ex * uGain;
  float vib = 1.;
  if (uFit.x > 0.) {
    vec3 S = texelFetch(tExp, ivec2(1, 0), 0).xyz; vib = S.z;
    float L0 = max(gLuma(c), 1e-6), e = log2(L0) - E.w - uFit.y;
    float k = uFit.w > 0. ? kept(uv) * uFit.w : 0.;
    c *= exp2(bend(e, mix(S.xy, vec2(1.), k)) - e - E.z * k * (E.z < 0. ? 1. : .6));
    c *= mix(texelFetch(tExp, ivec2(2, 0), 0).rgb, texelFetch(tExp, ivec2(3, 0), 0).rgb, smoothstep(-1.5, 1.5, e));
  }
  c *= 1. + uP1.y * 1.5; c += uP1.y * .08;
  // grade in a log-ish space before the curve
  float l = gLuma(c);
  c = max(mix(vec3(l), c, uG.y * vib * (1. - uP1.w) * (1. - uP3.z * .3)), 0.);
  c = .18 * pow(c / .18 + 1e-6, vec3(uG.z * uFit.z));
  float vr = length(cc * vec2(1., .85)) * 1.25;
  c *= 1. - uP2.z * smoothstep(.35, 1.05, vr);
  c = aces(c);
  c = c + uLift * (1. - c);
  c = pow(c, vec3(1. / 2.2));
  if (uP3.x > 0.) { float g = gLuma(c); c = mix(c, vec3(g) * vec3(1.12, .95, .72) + vec3(.03, .015, 0.), uP3.x); }
  if (dream > 0.) c = mix(c, c * vec3(1.05, .98, 1.1) + .03, dream);
  if (uP1.z > 0.) c = mix(c, c * vec3(1.1, .55, .5), uP1.z * smoothstep(.3, .9, vr) * .6);
  c = mix(c, vec3(1.), clamp(uP2.w, 0., 1.));
  c = mix(c, uTint, clamp(uP1.x, 0., 1.));
  gl_FragColor = vec4(c, gLuma(c));
}`;

const FXAA = `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform vec3 uK;${RCAS}
void main(){
  vec4 M = texture2D(tIn, vUv); vec3 c = M.rgb;
  if (uK.z > 0.) c = rcas(tIn, ivec2(gl_FragCoord.xy), c, uK.z);
  else if (uK.x > 0.) {
    float nw = texture2D(tIn, vUv + vec2(-1., -1.) * uPx).a, ne = texture2D(tIn, vUv + vec2(1., -1.) * uPx).a, sw = texture2D(tIn, vUv + vec2(-1., 1.) * uPx).a, se = texture2D(tIn, vUv + vec2(1., 1.) * uPx).a;
    float lo = min(M.a, min(min(nw, ne), min(sw, se))), hi = max(M.a, max(max(nw, ne), max(sw, se)));
    if (hi - lo > max(.03, hi * .1)) {
      vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
      float red = max((nw + ne + sw + se) * .03125, 1. / 128.);
      dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8., 8.) * uPx;
      vec3 a = .5 * (texture2D(tIn, vUv - dir / 6.).rgb + texture2D(tIn, vUv + dir / 6.).rgb);
      vec3 b = a * .5 + .25 * (texture2D(tIn, vUv - dir * .5).rgb + texture2D(tIn, vUv + dir * .5).rgb);
      float lb = dot(b, vec3(.2126, .7152, .0722));
      c = mix(c, (lb < lo || lb > hi) ? a : b, uK.x);
    } else if (uK.y > 0.) {
      vec3 n = (texture2D(tIn, vUv + vec2(uPx.x, 0.)).rgb + texture2D(tIn, vUv - vec2(uPx.x, 0.)).rgb + texture2D(tIn, vUv + vec2(0., uPx.y)).rgb + texture2D(tIn, vUv - vec2(0., uPx.y)).rgb) * .25;
      c = clamp(c + (c - n) * uK.y, 0., 1.);
    }
  }
  float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
  gl_FragColor = vec4(c + d / 255., 1.);
}`;

const NOGRADE = { fit: 1, ev: 0, contrast: 1, sat: 1, tint: [1, 1, 1], vignette: 0 };

export function createPost(renderer) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const tri = new THREE.Mesh(geo); tri.frustumCulled = false;
  const cam = new THREE.Camera();
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const G = { tDepth: { value: null }, uProj: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() } };
  const u = v => ({ value: v }), V4 = (a = 0, b = 0, c = 0, d = 0) => u(new THREE.Vector4(a, b, c, d)), V3 = () => u(new THREE.Vector3()), arr = n => u(Array.from({ length: n }, () => new THREE.Vector4()));
  const mats = [];
  const pass = (fs, uniforms, defines = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms: { ...G, ...uniforms }, defines, depthTest: false, depthWrite: false }); mats.push(m); return m; };
  const draw = (m, target) => { tri.material = m; renderer.setRenderTarget(target); renderer.render(tri, cam); };

  let T = null, level = -1, W = 0, H = 0, P = null, flip = 0, fresh = true;
  const dofU = V4(5, 0, 8, .6);

  function build(l) {
    for (const m of mats) m.dispose(); mats.length = 0; level = l;
    P = {
      ao: pass(AO, { tColor: u(null), uAo: V4(), uSunV: V3(), uFrame: u(0), uSubj: V4(), uSubjV: V3() }, { SLICES: l >= 4 ? 3 : 2, TAPS: l >= 3 ? 5 : 3, ...(l >= 3 ? { CONTACT: 1, BOUNCE: 1 } : {}) }),
      blur: pass(BLUR, { tIn: u(null), uDir: u(new THREE.Vector2()) }),
      vol: pass(VOL, { ...U, uCamW: u(new THREE.Matrix4()), uShM: u(new THREE.Matrix4()), tShadow: u(black), uVol: V4(), uVolC: V3(), uShA: arr(MAX_SHAFTS), uShB: arr(MAX_SHAFTS), uShC: arr(MAX_SHAFTS), uShD: arr(MAX_SHAFTS), uHaP: arr(MAX_HALOS), uHaC: arr(MAX_HALOS), uCount: u(new THREE.Vector2()), uFrame: u(0) }, { VSTEPS: l >= 4 ? 28 : l >= 3 ? 18 : 10, ...(l >= 2 ? { MARCH: 1 } : {}) }),
      comp: pass(COMPOSE, { tColor: u(null), tAo: u(black), tVol: u(black), uK: V4(), uHaze: arr(4), uTime: u(0) }, l >= 2 ? { HAZE: 1 } : {}),
      pre: pass(DOF_PRE, { tColor: u(null), uDof: dofU }),
      dof: pass(DOF, { tIn: u(null), uDof: dofU }, { DTAPS: l >= 4 ? 48 : l >= 3 ? 32 : 16 }),
      down: pass(DOWN, { tIn: u(null), uPx: u(new THREE.Vector2()), uPre: V4() }),
      up: pass(UP, { tIn: u(null), tBase: u(null), uPx: u(new THREE.Vector2()), uMixK: u(.6) }),
      meter: pass(METER, { tIn: u(null) }),
      hist: pass(HIST, { tIn: u(null), uBars: u(0) }),
      adapt: pass(ADAPT, { tIn: u(null), tPrev: u(null), tHist: u(black), uHold: u(0), uAd: V4(), uF0: V4(), uF1: V4(), uF2: V4(), uF3: V4(), uF4: V4(), uRate: u(new THREE.Vector2(TUNE.exposureAdaptUpPerSec, TUNE.exposureAdaptDownPerSec)) }),
      rays: pass(RAYS, { tColor: u(null), uSunS: V4() }),
      fin: pass(FINAL, { tColor: u(null), tBloom: u(black), tDof: u(black), tExp: u(black), tRays: u(black), tWide: u(black), uDof: dofU, uG: V4(), uLift: V3(), uGain: V3(), uTint: V3(), uP1: V4(), uP2: V4(), uP3: V4(), uP4: V4(), uFit: V4(0, 0, 1, 0), uKeepA: arr(3), uKeepB: arr(3) }),
      fxaa: pass(FXAA, { tIn: u(null), uPx: u(new THREE.Vector2()), uK: u(new THREE.Vector3(1, .15, 0)) }),
    };
  }
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  const taa = createTAA(renderer, { pass: (fs, un, d) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms: { ...G, ...un }, defines: d, depthTest: false, depthWrite: false }), draw, rt: (...a) => rt(...a) });
  let OW = 0, OH = 0, target = null;
  function free() { taa.free(); target = null; if (!T) return; for (const k in T) for (const t of [].concat(T[k])) { t.depthTexture?.dispose(); t.dispose(); } T = null; }
  const sceneRT = (w, h, samples) => { const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter; return rt(w, h, { depthBuffer: true, depthTexture: dt, samples }); };
  // w, h: size the scene is drawn at. ow, oh: size it is shown at, when temporal antialiasing runs.
  function size(w, h, l, ow = 0, oh = 0) {
    if (l !== level) { free(); build(l); }
    if (T && w === W && h === H && ow === OW && oh === OH) return;
    free(); W = w; H = h; OW = ow; OH = oh;
    const hw = w >> 1, hh = h >> 1, vd = l >= 3 ? 2 : 4;
    if (ow) taa.setSize(w, h, ow, oh);
    T = { scene: sceneRT(w, h, l >= 3 && !ow ? 4 : 0), comp: rt(w, h), ldr: rt(ow || w, oh || h, { type: THREE.UnsignedByteType }),
      ao: rt(hw, hh), ao2: rt(hw, hh), vol: rt(w / vd, h / vd), vol2: rt(w / vd, h / vd), pre: rt(hw, hh), dof: rt(hw, hh), rays: rt(w >> 2, h >> 2),
      meter: rt(16, 16, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), hist: rt(BINS, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), exp: [rt(4, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), rt(4, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })], down: [], up: [], wide: [] };
    const n = l >= 3 ? 6 : 5;
    for (let i = 0; i < n; i++) { T.down.push(rt(hw >> i, hh >> i)); T.up.push(rt(hw >> i, hh >> i)); }
    for (let i = 0; i < 5; i++) T.wide.push(rt(Math.max(8, 256 >> i), Math.max(8, 144 >> i)));
    T.wideUp = [rt(128, 72), rt(64, 36), rt(32, 18)];
    target = T.scene; G.tDepth.value = target.depthTexture; G.uPx.value.set(1 / w, 1 / h); fresh = true;
  }
  // Before the scene is drawn. A captured frame with nothing gathered yet is multisampled, so tools that read one frame stay clean.
  function begin(camera, cut, seed) {
    if (!taa.on) return false;
    const lost = taa.begin(camera, cut);
    target = T.scene;
    if (lost && seed && taa.still < 0 && !taa.up && level >= 3) { target = T.seed ||= sceneRT(W, H, 4); taa.seed = true; taa.jitter[0] = taa.jitter[1] = 0; }
    G.tDepth.value = target.depthTexture;
    return lost;
  }
  const down = (src, dst, sw, sh, pre) => { const q = P.down.uniforms; q.tIn.value = src; q.uPx.value.set(1 / sw, 1 / sh); if (pre) q.uPre.value.set(pre[0], pre[1], pre[2], 1); else q.uPre.value.set(0, 0, 0, 0); draw(P.down, dst); };
  const up = (src, base, dst, k) => { const q = P.up.uniforms; q.tIn.value = src.texture; q.tBase.value = base.texture; q.uPx.value.set(1 / src.width, 1 / src.height); q.uMixK.value = k; draw(P.up, dst); };
  const blur = (a, b) => { const q = P.blur.uniforms; q.tIn.value = a.texture; q.uDir.value.set(1 / a.width, 0); draw(P.blur, b); q.tIn.value = b.texture; q.uDir.value.set(0, 1 / a.height); draw(P.blur, a); };

  const sv = new THREE.Vector3(), sp = new THREE.Vector3();
  // f: { camera, look, post, dt, cut, focus, blur, sunDir, sunCol, shadow, shafts, halos, haze, time, exposure }
  function render(f) {
    const { camera, look: L, post: p } = f, on = TUNE.on, e = camera.projectionMatrix.elements;
    G.uProj.value.set(1 / e[0], 1 / e[5], camera.near, camera.far);
    const src = target.texture, temporal = taa.on;
    const noise = temporal && !taa.seed ? (taa.phase % 64) * 5.588238 : 0;
    if (temporal) taa.motion(camera, target.depthTexture);

    const useAo = level >= 2 && on.ao;
    if (useAo) {
      const q = P.ao.uniforms; q.tColor.value = src; q.uFrame.value = noise;
      q.uAo.value.set(TUNE.aoRadiusM * (L.ao > 1 ? 1 + (L.ao - 1) : 1), TUNE.aoStrength * (L.ao ?? 1), on.contact ? .55 * L.shadow * Math.min(1, L.sunI / 2) : 0, TUNE.contactShadowM);
      q.uSunV.value.copy(f.sunDir).transformDirection(camera.matrixWorldInverse);
      if (f.subject) { sv.lerpVectors(f.subject.at, f.subject.tail, .4).applyMatrix4(camera.matrixWorldInverse); q.uSubj.value.set(sv.x, sv.y, sv.z, f.subject.at.distanceTo(f.subject.tail) * .6 + f.subject.r); q.uSubjV.value.copy(f.subject.dir).transformDirection(camera.matrixWorldInverse); }
      else q.uSubj.value.w = 0;
      draw(P.ao, T.ao); blur(T.ao, T.ao2);
    }
    const march = level >= 2 && on.volumetrics && f.shadow && L.vol > 0;
    const ns = on.shafts ? Math.min(MAX_SHAFTS, f.shafts.length) : 0, nh = Math.min(MAX_HALOS, f.halos.length);
    const useVol = march || ns || nh;
    if (useVol) {
      const q = P.vol.uniforms; q.uCamW.value.copy(camera.matrixWorld); q.uFrame.value = noise;
      if (march) { q.uShM.value.copy(f.shadow.matrix); q.tShadow.value = f.shadow.map.depthTexture; }
      q.uVol.value.set(march ? L.vol * .009 : 0, f.volRange || 45, .06, L.interior > .5 ? 0 : .6);
      q.uVolC.value.set(f.sunCol.r, f.sunCol.g, f.sunCol.b);
      for (let i = 0; i < ns; i++) { const s = f.shafts[i]; q.uShA.value[i].set(s.a.x, s.a.y, s.a.z, s.r0); q.uShB.value[i].set(s.b.x, s.b.y, s.b.z, s.r1); q.uShC.value[i].set(s.col.r * s.k, s.col.g * s.k, s.col.b * s.k, s.noise); q.uShD.value[i].set(s.aspect, s.box ? 1 : 0, 0, 0); }
      for (let i = 0; i < nh; i++) { const s = f.halos[i]; q.uHaP.value[i].set(s.pos.x, s.pos.y, s.pos.z, s.r); q.uHaC.value[i].set(s.col.r, s.col.g, s.col.b, 0); }
      q.uCount.value.set(ns, nh);
      draw(P.vol, T.vol); blur(T.vol, T.vol2);
    }
    let col = src;
    const haze = level >= 2 && f.haze.length;
    if (useAo || useVol || haze) {
      const q = P.comp.uniforms; q.tColor.value = src; q.tAo.value = T.ao.texture; q.tVol.value = T.vol.texture;
      q.uK.value.set(useAo ? 1 : 0, on.bounce ? TUNE.bounceStrength * (L.bounce ?? 1) : 0, useVol ? 1 : 0, 0); q.uTime.value = f.time;
      for (let i = 0; i < 4; i++) { const h = f.haze[i]; if (h) q.uHaze.value[i].copy(h); else q.uHaze.value[i].set(0, 0, 0, 0); }
      draw(P.comp, T.comp); col = T.comp.texture;
    }

    let young = 0;
    if (temporal) {
      const still = taa.still >= 0;
      if (!still && !taa.seed) young = Math.max(0, 1 - taa.age / 3);
      col = taa.resolve(col, src, f.exposure * 1.5);
      if (taa.quiet) return;
      if (!still && taa.age > 2 && f.shutter > .01) col = taa.blur(col, f.shutter, f.shutter * (f.camBlur ?? 1), level >= 4 ? 16 : 12);
    }

    // depth of field
    const useDof = level >= 2 && on.dof && f.blur > .02;
    if (useDof) {
      const maxPx = TUNE.dofMaxPx * H / 720 * .5 * 1.6;
      dofU.value.set(Math.max(.05, f.focus), f.blur * 1.5 * Math.min(1.6, Math.max(.6, 40 / camera.fov)), maxPx * Math.min(1.3, .5 + f.blur), .7);
      P.pre.uniforms.tColor.value = col; draw(P.pre, T.pre); P.dof.uniforms.tIn.value = T.pre.texture; draw(P.dof, T.dof);
    }

    // wide blurred copy feeds the meter, full-screen blur, dream and glow
    down(col, T.wide[0], W * .25, H * .25);
    for (let i = 1; i < 5; i++) down(T.wide[i - 1].texture, T.wide[i], T.wide[i - 1].width, T.wide[i - 1].height);
    const sg = f.grade || NOGRADE, share = sg.fit ?? 1;
    const auto = on.autoExposure, fit = auto && on.fit !== false && L.fitK > 0;
    if (auto) {
      P.meter.uniforms.tIn.value = T.wide[2].texture; draw(P.meter, T.meter);
      const q = P.adapt.uniforms; q.tIn.value = T.meter.texture; q.tPrev.value = T.exp[flip].texture;
      q.uAd.value.set(L.key / L.exposure, L.evLo, L.evHi, fresh || f.cut ? -1 : f.dt);
      q.uF3.value.w = 0;
      if (fit) {
        const cine = f.cine ?? 1, k = (TUNE.fitPlay + (1 - TUNE.fitPlay) * cine) * share, bars = (p.bars || 0) > .5 && W > H * 1.6 ? .09 : 0;
        const h = P.hist.uniforms; h.tIn.value = T.meter.texture; h.uBars.value = bars; draw(P.hist, T.hist); q.tHist.value = T.hist.texture;
        // a face that fills the frame, or a burst of fire, says little about the light of the place
        const s = f.subject, hold = (f.burst || 0) * L.fitHold;
        const trust = trustIn(s ? s.at.distanceTo(camera.position) * 2 / e[5] / s.hs : 0, hold, TUNE), half = k * (.3 + .7 * trust);
        q.uHold.value = hold;
        q.uF4.value.set(L.fitSat, L.fitVib * half, L.fitTrim * k, trust);
        q.uF0.value.set(L.fitFloor + (L.fitMid - L.fitFloor) * cine + TUNE.fitBias, L.fitPull * k, L.fitDown, L.fitUp);
        q.uF1.value.set(L.fitLo * TUNE.fitSpread, L.fitHi * TUNE.fitSpread, L.fitTone * half, L.fitTint * half);
        q.uF2.value.set(L.fitC0[0] * TUNE.fitChroma, L.fitC0[1] * TUNE.fitChroma, L.fitC1[0] * TUNE.fitChroma, L.fitC1[1] * TUNE.fitChroma);
        q.uF3.value.set(Math.log2(Math.max(L.exposure, 1e-3)), bars, TUNE.fitTintMax, 1);
      }
      flip ^= 1; draw(P.adapt, T.exp[flip]); fresh = false;
    }
    const needWide = (p.blur || 0) > 0 || (p.dream || 0) > 0 || (p.glow || 0) > 0;
    if (needWide) { up(T.wide[4], T.wide[3], T.wideUp[2], .7); up(T.wideUp[2], T.wide[2], T.wideUp[1], .7); up(T.wideUp[1], T.wide[1], T.wideUp[0], .6); }

    const bloomK = on.bloom ? TUNE.bloomStrength * L.bloom * (1 + (p.glow || 0) * 2) : 0;
    if (bloomK > 0) {
      down(col, T.down[0], W, H, [TUNE.bloomThreshold * (1 - Math.min(.6, (p.glow || 0) * .5)), .6, f.exposure]);
      const n = T.down.length;
      for (let i = 1; i < n; i++) down(T.down[i - 1].texture, T.down[i], T.down[i - 1].width, T.down[i - 1].height);
      let s = T.down[n - 1]; for (let i = n - 2; i >= 0; i--) { up(s, T.down[i], T.up[i], .65); s = T.up[i]; }
    }

    let rays = 0;
    if (level >= 3 && L.rays > 0 && on.volumetrics) {
      sv.copy(f.sunDir).transformDirection(camera.matrixWorldInverse);
      if (sv.z < -.1) { sp.copy(camera.position).addScaledVector(f.sunDir, 1000).project(camera); const edge = Math.max(Math.abs(sp.x), Math.abs(sp.y)); rays = L.rays * Math.max(0, 1 - Math.max(0, edge - .8) / .8);
        if (rays > .01) { P.rays.uniforms.tColor.value = col; P.rays.uniforms.uSunS.value.set(sp.x * .5 + .5, sp.y * .5 + .5, .5, 0); draw(P.rays, T.rays); } }
    }

    const q = P.fin.uniforms;
    q.tColor.value = col; q.tBloom.value = bloomK > 0 ? T.up[0].texture : black; q.tDof.value = useDof ? T.dof.texture : black; q.tExp.value = T.exp[flip].texture;
    q.tRays.value = rays > .01 ? T.rays.texture : black; q.tWide.value = needWide ? T.wideUp[0].texture : black;
    q.uG.value.set(f.exposure, L.sat * sg.sat, L.contrast, bloomK * 4);
    let nk = 0;
    if (fit && f.spare) for (const s of f.spare) {
      if (nk >= 3 || s.w < .01) continue;
      sv.copy(s.at).applyMatrix4(camera.matrixWorldInverse); q.uKeepA.value[nk].set(sv.x, sv.y + s.hs * .3, sv.z, Math.max(s.r, s.hs * 1.2) * 1.1);
      sv.copy(s.tail).applyMatrix4(camera.matrixWorldInverse); q.uKeepB.value[nk++].set(sv.x, sv.y, sv.z, s.w);
    }
    for (let i = nk; i < 3; i++) q.uKeepB.value[i].w = 0;
    q.uFit.value.set(fit ? 1 : 0, sg.ev, sg.contrast, nk ? Math.min(1, (L.fitKeep || 0) * TUNE.fitKeep) : 0);
    q.uLift.value.fromArray(L.lift); q.uGain.value.set(L.gain[0] * sg.tint[0], L.gain[1] * sg.tint[1], L.gain[2] * sg.tint[2]);
    const t = p.tint || [0, 0, 0]; q.uTint.value.set(t[0] || 0, t[1] || 0, t[2] || 0);
    q.uP1.value.set(p.fade || 0, f.flash || 0, p.hurt || 0, Math.min(1, p.desat || 0));
    q.uP2.value.set(p.dream || 0, p.glow || 0, Math.max(0, Math.min(1, L.vignette + sg.vignette + (p.vignette || 0) * .6 + (p.slow || 0) * .2)), p.white || 0);
    q.uP3.value.set(Math.min(1, p.sepia || 0), p.blur || 0, p.slow || 0, f.time);
    q.uP4.value.set(useDof ? 1 : 0, rays > .01 ? rays : 0, auto ? 1 : 0, W / H);
    draw(P.fin, T.ldr);
    if (api.probe) api.probe({ col, burst: f.burst || 0, meter: T.meter, exp: T.exp[flip], uniforms: q, draw, pass: (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false }), rt });
    const fq = P.fxaa.uniforms; fq.tIn.value = T.ldr.texture; fq.uPx.value.set(1 / T.ldr.width, 1 / T.ldr.height);
    if (temporal && !taa.seed) { if (young > .3) fq.uK.value.set(young, 0, 0); else fq.uK.value.set(0, 0, Math.min(1, (TUNE.taaSharpen * (taa.up ? 1.1 : 1) + TUNE.taaSharpenMoving * Math.min(1, taa.speed / 4)) * (f.sharpen ?? 1))); }
    else fq.uK.value.set(1, level >= 3 ? .12 : .2, 0);
    draw(P.fxaa, null);
  }
  const api = { size, begin, render, free, taa, get target() { return target; }, get depth() { return target?.depthTexture; }, reset() { fresh = true; }, dispose() { free(); taa.dispose(); } };
  return api;
}
