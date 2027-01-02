// HDR post chain: occlusion, contact shadows, bounced light, volumetric light, depth of field,
// bloom, ACES, the grade of each look and the screen effects of the story.
import * as THREE from '../vendor/three.js';
import { U } from './shared.js';
import { GOBO } from './glsl.js';
import { extPars } from './glsl2.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `varying vec2 vUv; uniform sampler2D tCol; uniform sampler2D tDepth; uniform vec2 uPx; uniform float uNear, uFar; uniform vec2 uTan, uShift;
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec2 snap(vec2 uv){ return (clamp(floor(uv / uPx), vec2(0.0), 1.0 / uPx - 1.0) + 0.5) * uPx; }
vec3 vpos(vec2 uv){ uv = snap(uv); float z = lin(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0 + uShift) * uTan * z, -z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;
const NORMAL = `vec3 nrmAt(vec2 uv, vec3 p){
  vec3 r = vpos(uv + vec2(uPx.x, 0.0)) - p, l = p - vpos(uv - vec2(uPx.x, 0.0)), u = vpos(uv + vec2(0.0, uPx.y)) - p, b = p - vpos(uv - vec2(0.0, uPx.y));
  return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b)); }
vec2 proj(vec3 p){ return (p.xy / (-p.z) / uTan - uShift) * 0.5 + 0.5; }
`;

// rgb: light bounced off nearby surfaces. a: visibility after occlusion and contact shadow.
const aoFrag = (N, C, gi) => HEAD + NORMAL + `uniform float uRad, uContact, uGI, uAOExp, uPh; uniform vec4 uL;
void main(){
  vec2 c0 = snap(vUv + uPx * 0.25); float d0 = texture2D(tDepth, c0).x; if (d0 >= 0.99999) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 p = vpos(c0); vec3 n = nrmAt(c0, p);
  float rad = uRad * clamp(-p.z * 0.15, 0.6, 3.0);
  vec2 sr = rad / (-p.z) / uTan * 0.5;
  float j = fract(ign(gl_FragCoord.xy) + uPh), a0 = j * 6.283, occ = 0.0; vec3 gi = vec3(0.0);
  for (int i = 0; i < ${N}; i++) {
    float f = (float(i) + 0.5) / ${N}.0, a = a0 + float(i) * 2.39996;
    vec3 q = vpos(c0 + vec2(cos(a), sin(a)) * sr * f) - p; float dd = dot(q, q);
    occ += max(dot(q, n) - 0.01 * -p.z, 0.0) / (dd + 0.02 * rad) * step(dd, rad * rad * 4.0);
    ${gi ? `vec2 uv2 = c0 + vec2(cos(a + 1.3), sin(a + 1.3)) * sr * (0.6 + f * 2.5); vec3 q2 = vpos(uv2) - p; float d2 = dot(q2, q2);
    gi += min(texture2D(tCol, uv2).rgb, vec3(4.0 / uAOExp)) * max(dot(q2, n), 0.0) * inversesqrt(d2 + 1e-4) / (1.0 + d2 / (rad * rad * 2.0));` : ''}
  }
  float ao = clamp(1.0 - occ / ${N}.0 * rad * 2.2, 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(40.0, 90.0, -p.z));
  ${C ? `if (uContact > 0.0 && -p.z < 30.0) { // short march toward the dominant light
    vec3 L = uL.w > 0.5 ? uL.xyz - p : uL.xyz; float ld = length(L); L /= ld;
    if (dot(n, L) > 0.05) {
      float len = min(0.3 + -p.z * 0.02, uL.w > 0.5 ? ld : 9.0), hit = 0.0; vec3 o = p + n * (0.01 + -p.z * 0.004);
      for (int i = 0; i < ${C}; i++) {
        float t = (float(i) + j) / ${C}.0; vec3 q = o + L * len * t * (0.4 + 0.6 * t);
        vec3 s = vpos(proj(q)); float dz = s.z - q.z;
        if (dz > 0.004 * -p.z + 0.005 && dz < 0.12 + len * 0.5 && dot(s - p, n) > 0.01 + 0.004 * -p.z) { hit = 1.0 - t * 0.6; break; }
      }
      ao *= 1.0 - hit * uContact * (1.0 - smoothstep(18.0, 30.0, -p.z));
    } }` : ''}
  gl_FragColor = vec4(gi / ${N}.0 * uGI * (1.0 - smoothstep(30.0, 60.0, -p.z)), ao);
}`;

const BILAT = HEAD + `uniform sampler2D tSrc; uniform vec2 uDir; uniform float uTol;
void main(){ float z = lin(texture2D(tDepth, vUv).x); vec4 acc = vec4(0.0); float ws = 0.0;
  for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float w = exp(-float(i * i) / 8.0) * max(0.0, 1.0 - abs(lin(texture2D(tDepth, uv).x) - z) / (uTol * z + 0.05));
    acc += texture2D(tSrc, uv) * w; ws += w; }
  gl_FragColor = ws > 0.0 ? acc / ws : texture2D(tSrc, vUv); }`;

// Light scattered in the air.
const volFrag = (N, NL, NS, NSP, SN, C) => HEAD + `${GOBO}
uniform mat4 uCamW; uniform float uTime; uniform sampler2D uNoise;
uniform vec4 uFog; // density, base, falloff, reach
uniform vec3 uBoxLo, uBoxHi; uniform float uHazeCap, uPh;
uniform vec4 uLP[${NL}]; uniform vec4 uLC[${NL}]; uniform vec4 uLD[${NL}];
float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
float dust(vec3 p){ return 0.55 + 0.9 * texture2D(uNoise, p.xz * 0.11 + p.y * 0.07 + vec2(uTime * 0.01, uTime * 0.004)).r; }
${N ? `uniform highp sampler2DShadow tShadow; uniform mat4 uShadowM; uniform vec3 uSunCol, uSunDir; uniform float uOut;` : ''}
${NSP ? `uniform highp sampler2D tLights; uniform highp sampler2DShadow tShade; ${extPars(C)}
float airVis(int v, vec3 p){
  mat4 M = mat4(gqS(v, 0), gqS(v, 1), gqS(v, 2), gqS(v, 3)); vec4 R = gqS(v, 4);
  vec4 c = M * vec4(p, 1.0); c.xyz /= c.w;
  return texture(tShade, vec3(R.xy + clamp(c.xy, 0.002, 0.998) * R.zw, c.z - 0.0005));
}
uniform float uSpotV[${NSP}]; uniform vec4 uSpotP[${NSP}]; uniform vec4 uSpotC[${NSP}]; uniform vec4 uSpotD[${NSP}]; uniform vec4 uSpotG[${NSP}];
vec3 spotVol(int k, vec3 ro, vec3 rd, float far, float j){
  if (uSpotC[k].w <= 0.0) return vec3(0.0);
  vec3 lp = uSpotP[k].xyz; float range = uSpotP[k].w; vec3 ax = uSpotD[k].xyz; float cosO = uSpotD[k].w;
  // bound the march by the sphere around the cone
  vec3 cen = lp + ax * range * 0.5; float R = range * 0.5 * (1.0 + sqrt(max(1.0 - cosO * cosO, 0.0)) / max(cosO, 0.3));
  R = min(R, range);
  vec3 oc = ro - cen; float b = dot(oc, rd), c = dot(oc, oc) - R * R, h = b * b - c; if (h <= 0.0) return vec3(0.0);
  h = sqrt(h); float t0 = max(-b - h, 0.0), t1 = min(-b + h, far);
  { vec3 rs = rd + vec3(equal(rd, vec3(0.0))) * 1e-5; vec3 ta = (uBoxLo - ro) / rs, tc = (uBoxHi - ro) / rs; vec3 lo = min(ta, tc); t0 = max(t0, max(max(lo.x, lo.y), lo.z)); }
  if (t1 <= t0) return vec3(0.0);
  float st = (t1 - t0) / ${SN}.0, acc = 0.0; vec3 bx, by; gBasis(ax, bx, by);
  for (int i = 0; i < ${SN}; i++) {
    vec3 p = ro + rd * (t0 + st * (float(i) + j)); vec3 v = p - lp; float d = length(v); v /= d;
    float cs = dot(v, ax); if (cs <= cosO || d > range) continue;
    float m = uSpotG[k].x > 0.5 ? gGobo(uSpotG[k].x, vec2(dot(v, bx), dot(v, by)) / cs * uSpotG[k].zw, uSpotG[k].y, 0.05) : smoothstep(cosO, mix(cosO, 1.0, 0.5), cs);
    if (m <= 0.0) continue;
    float vis = airVis(int(uSpotV[k]), p);
    float w = clamp(1.0 - pow(d / range, 4.0), 0.0, 1.0);
    acc += vis * m * w * w / max(d * d, 2.0) * dust(p) * mix(hg(dot(rd, -v), 0.4), 0.08, 0.5);
  }
  return uSpotC[k].rgb * acc * st * uSpotC[k].w;
}` : ''}
${NS ? `uniform vec4 uShA[${NS}]; uniform vec4 uShB[${NS}]; uniform vec4 uShC[${NS}]; uniform vec4 uShD[${NS}]; uniform vec4 uShE[${NS}];
// A: origin, length  B: axis, end radius  C: colour, start radius  D: shape, count, aspect, spread  E: side axis, softness
vec3 shaft(int k, vec3 ro, vec3 rd, float far, float j){
  if (uShA[k].w <= 0.0) return vec3(0.0);
  vec3 o = uShA[k].xyz, ax = uShB[k].xyz; float len = uShA[k].w, r1 = uShB[k].w, r0 = uShC[k].w;
  vec3 bx = uShE[k].xyz, by = cross(bx, ax); float asp = uShD[k].z, shape = uShD[k].x;
  float rmax = max(r0, r1) * max(1.0, asp) * 1.42;
  vec3 cen = o + ax * len * 0.5; float R = length(vec2(len * 0.5, rmax));
  vec3 oc = ro - cen; float b = dot(oc, rd), c = dot(oc, oc) - R * R, h = b * b - c; if (h <= 0.0) return vec3(0.0);
  h = sqrt(h); float t0 = max(-b - h, 0.0), t1 = min(-b + h, far);
  // clip to the slab between the two ends
  float oa = dot(ro - o, ax), da = dot(rd, ax);
  if (abs(da) > 1e-4) { float ta = -oa / da, tb = (len - oa) / da; t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); } else if (oa < 0.0 || oa > len) return vec3(0.0);
  // and to the box around the beam
  for (int s = 0; s < 2; s++) { vec3 e = s == 0 ? bx : by; float ext = max(r0, r1) * (s == 0 ? asp : 1.0); float oe = dot(ro - o, e), de = dot(rd, e);
    if (abs(de) > 1e-4) { float ta = (-ext - oe) / de, tb = (ext - oe) / de; t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); } else if (abs(oe) > ext) return vec3(0.0); }
  if (t1 <= t0) return vec3(0.0);
  float st = (t1 - t0) / ${SN}.0, acc = 0.0, soft = uShE[k].w;
  for (int i = 0; i < ${SN}; i++) {
    vec3 p = ro + rd * (t0 + st * (float(i) + j)); vec3 v = p - o; float a = dot(v, ax) / len;
    float r = mix(r0, r1, a); vec2 q = vec2(dot(v, bx) / asp, dot(v, by)) / r;
    float m;
    if (shape < 0.5) { float l = length(q); m = 1.0 - smoothstep(1.0 - soft, 1.0, l); m *= 0.6 + 0.4 * (1.0 - l * l); }
    else if (shape > 9.5) { vec2 e = abs(q); m = 1.0 - smoothstep(1.0 - soft, 1.0, max(e.x, e.y)); }
    else m = gGobo(shape, q, uShD[k].y, 0.04 + soft * 0.2);
    if (m <= 0.0) continue;
    float fall = smoothstep(0.0, 0.06, a) * (1.0 - smoothstep(0.45, 1.0, a)) / (1.0 + a * uShD[k].w);
    acc += m * fall * dust(p * 2.0);
  }
  return uShC[k].rgb * acc * st * mix(hg(dot(rd, -ax), 0.35) * 12.566, 1.0, 0.6);
}` : ''}
void main(){
  vec3 vp = vpos(vUv); float dist = length(vp); vec3 vd = vp / dist;
  vec3 ro = uCamW[3].xyz, rd = mat3(uCamW) * vd; float far = min(dist, uFog.w);
  vec3 rs = rd + vec3(equal(rd, vec3(0.0))) * 1e-5; vec3 tb = max((uBoxHi - ro) / rs, (uBoxLo - ro) / rs);
  float inBox = clamp(min(min(tb.x, tb.y), tb.z), 0.0, far);
  float j = fract(ign(gl_FragCoord.xy) + uPh);
  vec3 acc = vec3(0.0), hz = vec3(0.0);
  ${N ? `if (uSunCol.r + uSunCol.g + uSunCol.b > 0.0) {
    float ph = mix(hg(dot(rd, uSunDir), 0.6), 0.08, 0.35), lit = 0.0, tr = 1.0, t0 = 0.0;
    for (int i = 0; i < ${N}; i++) {
      float f = (float(i) + 1.0) / ${N}.0, t1 = inBox * f * (0.5 + 0.5 * f), st = t1 - t0; vec3 p = ro + rd * (t0 + st * j); t0 = t1;
      float den = uFog.x * exp(-max(p.y - uFog.y, 0.0) * uFog.z) * (0.6 + 0.8 * texture2D(uNoise, p.xz * 0.03 + p.y * 0.02 + uTime * 0.004).r);
      vec4 sc = uShadowM * vec4(p, 1.0); sc.xyz /= sc.w; float vis = uOut;
      if (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0) vis = texture(tShadow, vec3(sc.xy, sc.z - 0.002));
      lit += vis * den * st * tr; tr *= exp(-den * st);
    }
    acc += uSunCol * lit * ph; }` : ''}
  for (int i = 0; i < ${NL}; i++) { // haze about each lamp, in closed form
    if (uLC[i].w <= 0.0) break;
    vec3 q = ro - uLP[i].xyz; float R = uLP[i].w; float b = dot(rd, q), c = dot(q, q) - b * b;
    if (c > R * R) continue;
    float hw = sqrt(R * R - c), t0 = max(-b - hw, 0.0), t1 = min(-b + hw, dist); if (t1 <= t0) continue;
    float s = inversesqrt(max(c, 0.0) + 0.15);
    float I = s * (atan((t1 + b) * s) - atan((t0 + b) * s)) - (t1 - t0) / (R * R + 0.15);
    float k = max(I, 0.0); k *= k / (k + 0.35); // gather it about the lamp
    if (uLD[i].w > -1.5) { // share of the path that lies inside the cone
      float in_ = 0.0, ws = 0.0;
      for (int n = 0; n < 4; n++) {
        vec3 m = q + rd * mix(t0, t1, (float(n) + 0.5) / 4.0); float d2 = dot(m, m) + 0.3;
        in_ += smoothstep(uLD[i].w - 0.05, mix(uLD[i].w, 1.0, 0.4), dot(m, uLD[i].xyz) * inversesqrt(d2)) / d2; ws += 1.0 / d2;
      }
      k *= in_ / ws;
    }
    hz += uLC[i].rgb * k * uLC[i].w;
  }
  { float hl = lum(hz) * uHazeCap; acc += hz / (1.0 + hl); } // many lamps must not fog the street over
  ${NSP ? `for (int i = 0; i < ${NSP}; i++) acc += spotVol(i, ro, rd, inBox, j);` : ''}
  ${NS ? `for (int i = 0; i < ${NS}; i++) { if (uShA[i].w <= 0.0) break; acc += shaft(i, ro, rd, dist, j); }` : ''}
  gl_FragColor = vec4(min(acc, vec3(16.0)), 1.0);
}`;

const BLUR = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uDir;
void main(){ vec4 c = texture2D(tCol, vUv) * 0.227;
  c += (texture2D(tCol, vUv + uDir * 1.385) + texture2D(tCol, vUv - uDir * 1.385)) * 0.316;
  c += (texture2D(tCol, vUv + uDir * 3.23) + texture2D(tCol, vUv - uDir * 3.23)) * 0.070; gl_FragColor = c; }`;

const DOWN = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx; uniform float uThr, uCap;
vec3 s(vec2 o){ vec3 c = texture2D(tCol, vUv + o * uPx).rgb; return clamp(c, 0.0, uCap); }
void main(){ vec3 c = (s(vec2(0.0)) * 4.0 + s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) / 8.0;
  if (uThr > 0.0) { float l = max(c.r, max(c.g, c.b)); float k = clamp(l - uThr * 0.5, 0.0, uThr); k = k * k / (2.0 * uThr); c *= max(k, l - uThr) / max(l, 1e-4); }
  gl_FragColor = vec4(c, 1.0); }`;
const UP = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(tCol, vUv + vec2(float(i), float(j)) * uPx).rgb * (i == 0 && j == 0 ? 4.0 : (i == 0 || j == 0 ? 2.0 : 1.0));
  gl_FragColor = vec4(c / 16.0 * uK, 1.0); }`;

const COC = `uniform float uFocus, uDof, uDead;
float coc(float z){ float c = (z - uFocus) / max(z, 0.1); c = sign(c) * max(abs(c) - uDead, 0.0); return clamp(c * uDof, -1.0, 1.0); }
`;
const LIT = `uniform sampler2D tAO, tVolL; uniform float uAO, uVol, uExp;
vec3 lit(vec3 c, vec2 uv){
  if (uAO > 0.0) { vec4 a = texture2D(tAO, uv); float l = lum(c);
    float keep = smoothstep(1.0, 4.0, l * uExp); // lamps are not occluded
    c = c * mix(1.0, a.a, uAO * (1.0 - keep)) + a.rgb * clamp(c / (l + 0.05 / uExp), 0.0, 2.0) * 0.5 * min(1.0, 0.3 + l * uExp * 4.0); }
  if (uVol > 0.0) c += texture2D(tVolL, uv).rgb * uVol;
  return c; }
`;
const PREP = HEAD + LIT + 'void main(){ gl_FragColor = vec4(lit(clamp(texelFetch(tCol, ivec2(gl_FragCoord.xy), 0).rgb, 0.0, 400.0), vUv), 1.0); }';
const DOFPRE = HEAD + COC + LIT + 'void main(){ float z = lin(texture2D(tDepth, vUv).x); gl_FragColor = vec4(lit(min(texture2D(tCol, vUv).rgb, vec3(24.0)), vUv), coc(z)); }';
const dofFrag = N => `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx; uniform float uMax;
void main(){
  vec4 c0 = texture2D(tCol, vUv); vec3 acc = c0.rgb; float ws = 1.0, cover = abs(c0.a);
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.283;
  for (int i = 0; i < ${N}; i++) {
    float f = sqrt((float(i) + 0.5) / ${N}.0), a = a0 + float(i) * 2.39996;
    vec4 s = texture2D(tCol, vUv + vec2(cos(a), sin(a)) * f * uMax * uPx);
    float r = s.a > c0.a ? min(abs(s.a), abs(c0.a) * 2.0) : abs(s.a);
    float w = smoothstep(f - 0.1, f + 0.05, r);
    acc += s.rgb * w; ws += w; if (s.a < 0.0) cover = max(cover, w * -s.a);
  }
  gl_FragColor = vec4(acc / ws, cover);
}`;

// Meters the frame and eases an exposure correction toward the key of the look.
// r: exposure correction. g: contrast that opens up a flat frame. b: the frame's mean, exposed.
const METER = `varying vec2 vUv; uniform sampler2D tCol, tPrev; uniform vec4 uKeyM; uniform float uRate, uLiftK; // key, strength, least, most
uniform vec4 uLev; // strength, wanted spread in stops, most contrast, exposure
void main(){
  float acc = 0.0, ws = 0.0, acc2 = 0.0, hi = 0.0;
  for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) {
    vec2 uv = (vec2(float(i), float(j)) + 0.5) / 8.0; vec2 q = uv - 0.5; float w = 1.0 - dot(q, q) * 1.6;
    vec3 c = (texture2D(tCol, uv).rgb + texture2D(tCol, uv + vec2(0.04, 0.03)).rgb + texture2D(tCol, uv - vec2(0.03, 0.04)).rgb) / 3.0;
    float y = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0005, 4.0), l = log2(y);
    acc += l * w; acc2 += l * l * w; ws += w; hi += y * w;
  }
  float mean = acc / ws;
  float ratio = uKeyM.x / exp2(mean);
  float want = clamp(pow(ratio, ratio > 1.0 ? uLiftK : uKeyM.y), uKeyM.z, uKeyM.w);
  float con = 1.0, piv = 0.02;
  if (uLev.x > 0.0) {
    float sd = sqrt(max(acc2 / ws - mean * mean, 0.01));
    con = 1.0 + (clamp(uLev.y / sd, 1.0, uLev.z) - 1.0) * uLev.x;
    piv = exp2(mean) * want * uLev.w;
  }
  vec4 prev = texture2D(tPrev, vec2(0.5));
  vec3 now = vec3(want, con, piv);
  vec3 k = uRate >= 1.0 || !(prev.r > 0.0) ? now : mix(vec3(prev.r, prev.g > 0.0 ? prev.g : 1.0, prev.b > 0.0 ? prev.b : piv), now, uRate);
  gl_FragColor = vec4(k, 1.0);
}`;

const comp = (NR) => HEAD + COC + LIT + `
uniform sampler2D tMeter, tOver; uniform float uMeter, uOlive, uBloomN, uKnee, uOver;
uniform sampler2D tBloom, tDof, tBlur, uNoise;
uniform float uBloom, uSat, uCon, uTime, uGrainT, uFade, uFlash, uVig, uGrain, uMem, uDream, uDread, uHurt, uBars, uBlur, uAb, uDesat, uWarp, uToe, uAspect, uMotion;
uniform vec3 uTint, uFlashCol, uFadeCol, uShadowT, uMidT, uHighT, uLift;
uniform vec4 uWarpP; // centre, amplitude, rings
uniform float uWarpS;
uniform vec3 uShake; uniform vec4 uTone; uniform vec4 uSplitC, uSplitW; uniform float uSplitD; uniform float uCold; uniform float uHold; uniform vec4 uDeep; // stops taken from shadows, brightness below which, share of the toe kept neutral, vibrance
uniform vec4 uRip[${NR}]; uniform vec4 uRipK[${NR}];
vec3 aces(vec3 x){
  const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.0760);
  x = I * (x * 2.0); x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(O * x, 0.0, 1.0); }
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec2 uv = vUv; vec2 asp = vec2(uAspect, 1.0);
  if (uShake.x != 0.0 || uShake.y != 0.0 || uShake.z != 0.0) { vec2 q = (uv - 0.5) * asp; float cs = cos(uShake.z), sn = sin(uShake.z); uv = mat2(cs, sn, -sn, cs) * q / asp * 0.97 + 0.5 + uShake.xy; }
  float shimmer = 0.0, ab = uAb;
  if (uWarp > 0.001) { // tuning: the picture moves like water over glass
    vec2 q = (uv - uWarpP.xy) * asp; float r = length(q); vec2 dir = q / max(r, 1e-4); float an = atan(q.y, q.x);
    float t = uTime * uWarpS;
    float env = exp(-r * 2.2) * smoothstep(0.0, 0.06, r);
    float wob = texture2D(uNoise, q * 0.35 + uTime * 0.03).r - 0.5;
    float ph = r * uWarpP.w - t + wob * 5.0;
    float w = sin(ph) * 0.7 + sin(ph * 1.9 + 1.3 - t * 0.4) * 0.3;
    float sp = sin(an * 2.0 + r * 14.0 - t * 0.7);
    vec2 tang = vec2(-dir.y, dir.x);
    vec2 off = (dir * w + tang * sp * 0.35) * env * uWarp * uWarpP.z;
    off += (texture2D(uNoise, uv * asp * 0.5 + vec2(0.0, uTime * 0.05)).gb - 0.5) * uWarp * uWarpP.z * 0.5;
    uv -= off / asp;
    shimmer = smoothstep(0.6, 1.0, sp * 0.5 + w * 0.5) * env * uWarp;
    ab += uWarp * env * 0.0025;
  }
  for (int i = 0; i < ${NR}; i++) { // local ripples
    if (uRipK[i].x <= 0.0) break;
    vec2 q = (uv - uRip[i].xy) * asp / uRip[i].z; float r = length(q); if (r > 1.0) continue;
    vec2 dir = q / max(r, 1e-4); float k = uRipK[i].x, ph = uRip[i].w, kind = uRipK[i].y;
    float edge = 1.0 - smoothstep(0.35, 1.0, r); vec2 off;
    if (kind < 0.5) { float w = sin(r * 18.0 - ph); off = dir * w * edge * smoothstep(0.0, 0.2, r); shimmer += max(w, 0.0) * edge * min(k, 1.5) * 0.35; }
    else if (kind < 1.5) { float x = (r - ph) * 7.0; float w = exp(-x * x); off = dir * w * sin(x * 2.0 + 1.2) * 1.5; shimmer += w * k * 0.6; }
    else if (kind < 2.5) { float an = atan(q.y, q.x); float w = sin(an * 3.0 + r * 12.0 - ph); off = (vec2(-dir.y, dir.x) * 0.8 + dir * w * 0.5) * edge * smoothstep(0.0, 0.3, r); shimmer += smoothstep(0.5, 1.0, w) * edge * k * 0.5; }
    else { off = -q * edge * 2.0 * (1.0 - r); }
    uv -= off * min(k, 2.0) * 0.035 * min(uRip[i].z, 0.6) / asp * uMotion;
  }
  vec2 cq = uv - 0.5;
  if (uDream > 0.001) { uv += (texture2D(uNoise, uv * 0.4 + uTime * 0.02).rg - 0.5) * 0.012 * uDream * uMotion * smoothstep(0.1, 0.6, length(cq)); }
  if (uDread > 0.001) { float r = length(cq * asp); uv -= cq * (uDread * 0.06 * uMotion * (1.0 - smoothstep(0.0, 0.9, r))); }
  if (uMem > 0.001) uv += vec2(h12(vec2(uGrainT, 1.0)), h12(vec2(uGrainT, 7.0))) * 0.0012 * uMem * uMotion; // gate weave
  uv = clamp(uv, 0.001, 0.999);

  vec3 c;
  if (ab > 0.001) { vec2 o = (uv - 0.5) * ab; c = vec3(texture2D(tCol, uv + o).r, texture2D(tCol, uv).g, texture2D(tCol, uv - o).b); }
  else c = texture2D(tCol, uv).rgb;
  c = lit(c, uv);
  if (uMem > 0.05) { // remembered things smear outward from the middle of the frame
    float st = smoothstep(0.18, 0.75, length(cq * vec2(1.3, 1.0))) * uMem * 0.07;
    if (st > 0.002) { vec3 acc = c; float j = ign(gl_FragCoord.xy);
      for (int i = 1; i <= 6; i++) acc += lit(min(texture2D(tCol, uv - cq * st * (float(i) - j) / 6.0).rgb, vec3(12.0)), uv);
      c = acc / 7.0; }
  }
  if (uDof > 0.01) { float z = lin(texture2D(tDepth, uv).x); vec4 b = texture2D(tDof, uv); c = mix(c, b.rgb, smoothstep(0.02, 0.25, max(abs(coc(z)), b.a * 0.8))); }
  vec2 q = vUv - 0.5; float vr = length(q * vec2(mix(1.0, uAspect, 0.5), 1.0));
  float soft = uBlur + uDream * smoothstep(0.2, 0.7, vr) * 0.8 + uMem * 0.08 + uDread * smoothstep(0.3, 0.8, vr) * 0.5;
  vec3 bl = vec3(0.0);
  if (soft > 0.001 || uMem > 0.001 || uDream > 0.001) { bl = texture2D(tBlur, uv).rgb; c = mix(c, bl, clamp(soft, 0.0, 1.0)); }
  c += texture2D(tBloom, uv).rgb * (uBloom + uMem * 0.2 + uDream * 0.3) * uBloomN;
  if (uMem > 0.001) c = c * (1.0 + uMem * 0.25 * (1.0 - uCold)) + bl * uMem * 0.14 * mix(vec3(1.1, 0.95, 0.75), vec3(0.6, 0.95, 1.2), uCold) * smoothstep(0.02, 0.4, lum(bl) * uExp);
  if (uDream > 0.001) c += bl * uDream * 0.4 * vec3(0.8, 0.95, 1.15);
  c += shimmer * (c * 0.5 + vec3(0.012, 0.016, 0.02) / uExp);
  vec4 mt = uMeter > 0.0 ? texture2D(tMeter, vec2(0.5)) : vec4(1.0, 1.0, 0.02, 1.0);
  c *= uExp * uTint * mt.r;
  if (mt.g > 1.001) { float r = max(lum(c), 1e-5) / mt.b; c *= clamp(pow(r, (mt.g - 1.0) * (r > 1.0 ? 0.3 : 1.2)), 0.45, 1.35); }
  if (uDeep.x > 0.0) { // shadows sink further than the lit parts
    float l = lum(c), t = l / (l + uDeep.y);
    c *= exp2(-uDeep.x * (1.0 - t) * (1.0 - t) * 1.6);
  }
  if (uHold > 0.0) { float l = lum(c); c /= 1.0 + max(l - 0.06, 0.0) * uHold; }
  if (uKnee > 0.0) { // the print holds its highlights down
    float l = lum(c), k0 = 0.22;
    if (l > k0) { float o = l - k0; c *= mix(1.0, (k0 + o / (1.0 + o * 1.6)) / l, uKnee); }
  }
  float over = 0.0; vec3 oc = vec3(0.0);
  if (uOver > 0.0) { // pictures held before the lens keep their own tones
    vec4 ov = texture2D(tOver, uv); over = ov.a; oc = ov.rgb / max(ov.a, 1e-3);
    c = mix(c, oc * 0.55, over);
  }
  if (uOlive > 0.0) { // the sickly cast of the print: oranges and browns lean to olive, true reds hold
    float mx = max(c.r, 1e-5), gr = c.g / mx, br = c.b / mx;
    float w = uOlive * smoothstep(0.3, 0.6, gr) * (1.0 - smoothstep(0.9, 1.3, gr)) * (1.0 - smoothstep(0.6, 1.0, br / max(gr, 1e-3)));
    float l0 = lum(c);
    vec3 o = vec3(c.r * 0.86, c.g * 1.1, c.b * 0.95);
    o *= l0 / max(lum(o), 1e-6);
    c = mix(c, o, w);
  }
  if (uTone.w > 0.0) c = mix(c, lum(c) * uTone.rgb, uTone.w * (1.0 - over));
  float warmth = (c.r - c.b) / (c.r + c.b + 1e-5), yellow = c.g / max(c.r, 1e-5);
  c *= 1.0 - uDread * 0.25;
  c = aces(c);
  if (uSplitC.w > 0.0) { // two tones: sky and sea to one, sand and skin to the other
    float l0 = lum(c);
    float t = smoothstep(uSplitW.w - 0.15, uSplitW.w + 0.15, warmth - uSplitD * (1.0 - smoothstep(0.0, 0.12, l0)));
    vec3 tone = mix(uSplitC.rgb, uSplitW.rgb, t);
    tone = mix(tone, vec3(lum(tone)), smoothstep(0.4, 1.0, l0) * 0.6); // the brightest values run toward white
    float skin = t * (1.0 - smoothstep(0.54, 0.66, yellow)); // reds and skin keep more of their own colour
    c = mix(c, l0 * tone, uSplitC.w * (1.0 - 0.45 * skin) * (1.0 - over));
  }
  if (over > 0.0) c = mix(c, oc * 0.82, over * (1.0 - uMem * 0.5));

  // grade
  float l = lum(c);
  float ws = 1.0 - smoothstep(0.0, 0.18, l), wh = smoothstep(0.35, 0.9, l), wm = max(1.0 - ws - wh, 0.0);
  c *= uShadowT * ws + uMidT * wm + uHighT * wh;
  l = lum(c);
  float sat = uSat * (1.0 - uDesat) * (1.0 - uDread * 0.75) * (1.0 - uDream * 0.3) * (1.0 - uHurt * 0.4);
  if (uDeep.w != 0.0) { // colour given mostly to what has little of it
    float mx = max(c.r, max(c.g, c.b)), s0 = (mx - min(c.r, min(c.g, c.b))) / max(mx, 1e-5);
    sat *= 1.0 + uDeep.w * (1.0 - smoothstep(0.35, 0.85, s0)) - max(uDeep.w, 0.0) * 0.3 * smoothstep(0.8, 1.0, s0);
  }
  c = max(mix(vec3(l), c, sat), 0.0);
  if (uMem > 0.001) c = mix(c, mix(c * vec3(1.08, 1.0, 0.9) + vec3(0.006, 0.005, 0.003), c * vec3(0.92, 1.0, 1.08), uCold), uMem);
  if (uDream > 0.001) c = mix(c, c * vec3(0.92, 1.0, 1.1) + vec3(0.01, 0.015, 0.025), uDream);
  if (uDread > 0.001) c = mix(c, c * vec3(0.9, 1.0, 1.02), uDread);

  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  // contrast about the lower mids, where a night picture lives
  float con = uCon + uDread * 0.15;
  vec3 cc = clamp(c, 0.0, 1.0);
  float amt = clamp((con - 1.0) * 3.0, -1.0, 1.0);
  if (uKnee > 0.0 && amt > 0.0) { // pivot low, so that shadows deepen without closing
    vec3 t = pow(cc, vec3(0.78)); vec3 s = t * t * (3.0 - 2.0 * t);
    c = mix(cc, pow(s, vec3(1.0 / 0.78)), amt);
  } else c = mix(cc, cc * cc * (3.0 - 2.0 * cc), amt);
  if (uDeep.z > 0.0) { float l0 = max(lum(c), 1e-5); c = mix(max(c - uToe, 0.0), c * (max(l0 - uToe, 0.0) / l0), uDeep.z) / (1.0 - uToe); }
  else c = max(c - uToe, 0.0) / (1.0 - uToe);
  c += uLift * (1.0 - c);

  float vig = uVig + uMem * 0.5 + uDream * 0.3;
  c *= max(1.0 - dot(q, q) * vig, 0.0);
  if (uDread > 0.001) { // the dark closes in
    float br = 0.02 * sin(uTime * 1.7) * uMotion;
    float n = texture2D(uNoise, vUv * 0.6 + uTime * 0.01).r * 0.12;
    c *= mix(1.0, 1.0 - smoothstep(0.62 - uDread * 0.38 + br, 0.95 - uDread * 0.3, vr + n), uDread * 0.95);
  }
  if (uHurt > 0.001) { float e = smoothstep(0.32, 0.9, vr); c = mix(c, vec3(0.26, 0.015, 0.012) + c * vec3(0.6, 0.25, 0.25), clamp(uHurt * e, 0.0, 0.8)); c *= 1.0 - uHurt * 0.25 * e; }
  if (uMem > 0.001) { // old film: breathing exposure and the odd fleck
    c *= 1.0 + (h12(vec2(uGrainT, 3.0)) - 0.5) * 0.05 * uMem * uMotion;
    float col = floor(vUv.x * 400.0); float sc = step(0.9985, h12(vec2(col, floor(uGrainT / 3.0))));
    c += sc * 0.05 * uMem;
  }
  float g = h12(floor(gl_FragCoord.xy / max(1.0, 1.0 / (uPx.y * 1080.0))) + uGrainT * 17.0) + h12(gl_FragCoord.xy * 0.5 + uGrainT * 3.1) - 1.0;
  float gl0 = lum(c);
  c += g * uGrain * (1.0 + uMem * 1.5 + uDread * 0.5) * (0.35 + 1.3 * gl0 * (1.0 - gl0) * 2.0);
  if (uFlash > 0.0) { c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - uFlashCol * uFlash * 0.8); c = mix(c, uFlashCol, uFlash * uFlash * 0.6); }
  if (vUv.y < uBars || vUv.y > 1.0 - uBars) c = vec3(0.0);
  c = mix(c, uFadeCol, uFade);
  gl_FragColor = vec4(c, 1.0);
}`;

const FXAA = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx;
float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
  vec3 m = texture2D(tCol, vUv).rgb;
  float nw = L(texture2D(tCol, vUv + vec2(-1.0, -1.0) * uPx).rgb), ne = L(texture2D(tCol, vUv + vec2(1.0, -1.0) * uPx).rgb);
  float sw = L(texture2D(tCol, vUv + vec2(-1.0, 1.0) * uPx).rgb), se = L(texture2D(tCol, vUv + vec2(1.0, 1.0) * uPx).rgb), lm = L(m);
  float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.03, hi * 0.12)) { gl_FragColor = vec4(m, 1.0); return; }
  vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float red = max((nw + ne + sw + se) * 0.03125, 1.0 / 128.0);
  d = clamp(d / (min(abs(d.x), abs(d.y)) + red), -6.0, 6.0) * uPx;
  vec3 a = 0.5 * (texture2D(tCol, vUv + d * -0.1667).rgb + texture2D(tCol, vUv + d * -0.1667).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tCol, vUv + d * -0.5).rgb + texture2D(tCol, vUv + d * 0.5).rgb);
  float lb = L(b); gl_FragColor = vec4(lb < lo || lb > hi ? a : b, 1.0);
}`;

export class Post {
  constructor(r, T, G, tune, grid) {
    this.r = r; this.T = T; this.tune = tune;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.mats = [];
    const mk = (fs, u, extra = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...extra }); this.mats.push(m); return m; };
    const V4s = n => U(Array.from({ length: n }, () => new THREE.Vector4())), C = (r = 0, g = 0, b = 0) => U(new THREE.Color(r, g, b)), V3 = (x = 0, y = 0, z = 0) => U(new THREE.Vector3(x, y, z));
    this.base = { tCol: U(null), tDepth: U(null), uPx: U(new THREE.Vector2()), uNear: U(0.1), uFar: U(1000), uTan: U(new THREE.Vector2()), uShift: U(new THREE.Vector2()) };
    this.ph = U(0); this.mk = mk; this.frame = { cut: false, still: false, dt: 0, motion: 1 };
    if (T.ao) this.ao = mk(aoFrag(T.ao, T.contact, T.gi), { ...this.base, uRad: U(0.7), uContact: U(0), uGI: U(0.3), uAOExp: U(1), uPh: this.ph, uL: U(new THREE.Vector4(0, 1, 0, 0)) });
    this.bilat = mk(BILAT, { ...this.base, tSrc: U(null), uDir: U(new THREE.Vector2()), uTol: U(0.05) });
    const NL = this.NL = T.volLights, NS = this.NS = T.shafts, NSP = this.NSP = T.vol && T.atlas ? T.spots : 0;
    this.vol = mk(volFrag(T.vol, NL, NS, NSP, T.vol ? Math.max(12, T.vol) : 8, grid), { ...this.base, uCamW: U(new THREE.Matrix4()), uTime: G.uTime, uNoise: G.uNoise, uFog: U(new THREE.Vector4(0.01, 0, 0.05, 60)),
      uHazeCap: U(0), uPh: this.ph, uBoxLo: V3(-1e5, -1e5, -1e5), uBoxHi: V3(1e5, 1e5, 1e5), uLP: V4s(NL), uLC: V4s(NL), uLD: V4s(NL),
      tShadow: U(null), uShadowM: U(new THREE.Matrix4()), uSunCol: C(), uSunDir: V3(0, 1, 0), uOut: U(0.6),
      tLights: G.tLights, tShade: G.tShade, uSpotV: U(new Array(Math.max(1, NSP)).fill(0)), uSpotP: V4s(Math.max(1, NSP)), uSpotC: V4s(Math.max(1, NSP)), uSpotD: V4s(Math.max(1, NSP)), uSpotG: V4s(Math.max(1, NSP)),
      uShA: V4s(NS), uShB: V4s(NS), uShC: V4s(NS), uShD: V4s(NS), uShE: V4s(NS) });
    this.blur = mk(BLUR, { tCol: U(null), uDir: U(new THREE.Vector2()) });
    this.down = mk(DOWN, { tCol: U(null), uPx: U(new THREE.Vector2()), uThr: U(0), uCap: U(48) });
    this.up = mk(UP, { tCol: U(null), uPx: U(new THREE.Vector2()), uK: U(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.NR = 6;
    this.u = { ...this.base, tAO: U(null), tBloom: U(null), tVolL: U(null), tDof: U(null), tBlur: U(null), uNoise: G.uNoise,
      uAO: U(0), uVol: U(0), uExp: U(1), uBloom: U(0.12), uSat: U(1), uCon: U(1.05), uTime: U(0), uGrainT: U(0), uFade: U(0), uFlash: U(0), uVig: U(0.7), uGrain: U(0.02),
      uMem: U(0), uDream: U(0), uDread: U(0), uHurt: U(0), uBars: U(0), uBlur: U(0), uAb: U(0), uDesat: U(0), uWarp: U(0), uToe: U(0), uAspect: U(1.7), uMotion: U(1),
      tMeter: U(null), tOver: U(null), uOver: U(0), uKnee: U(0), uBloomN: U(1), uMeter: U(0), uOlive: U(0), uFocus: U(5), uDof: U(0), uDead: U(0.05), uTint: C(1, 1, 1), uFlashCol: C(1, 1, 1), uFadeCol: C(), uShadowT: C(1, 1, 1), uMidT: C(1, 1, 1), uHighT: C(1, 1, 1), uLift: C(),
      uWarpP: U(new THREE.Vector4(0.5, 0.5, 0.02, 26)), uWarpS: U(7), uShake: V3(), uTone: U(new THREE.Vector4(1, 1, 1, 0)), uCold: U(0), uSplitC: U(new THREE.Vector4(1, 1, 1, 0)), uSplitW: U(new THREE.Vector4(1, 1, 1, 0)), uSplitD: U(0), uHold: U(0), uDeep: U(new THREE.Vector4(0, 0.06, 0, 0)), uRip: V4s(this.NR), uRipK: V4s(this.NR) };
    this.dofPre = mk(DOFPRE, this.u); this.prep = mk(PREP, this.u);
    this.meter = mk(METER, { tCol: U(null), tPrev: U(null), uKeyM: U(new THREE.Vector4(0.02, 0, 1, 1)), uRate: U(1), uLiftK: U(0.6), uLev: U(new THREE.Vector4()) });
    this.meterRT = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.meterI = 0;
    this.dof = mk(dofFrag(T.dof || 12), { tCol: U(null), uPx: U(new THREE.Vector2()), uMax: U(8) });
    this.comp = mk(comp(this.NR), this.u);
    if (T.fxaa) this.fxaa = mk(FXAA, { tCol: U(null), uPx: this.base.uPx });
    this.targets = []; this.over = []; this.clearC = new THREE.Color();
    this.useAO = true; this.useVol = true; this.metered = 1;
  }
  rt(w, h, o = {}) { const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.targets.push(t); return t; }
  free() { for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); } this.targets = []; }
  setSize(w, h, W = w, H = h) {
    this.free(); this.w = w; this.h = h; this.overRT = null;
    if (this.taa) { this.taa.setSize(w, h, W, H); this.pre = this.rt(w, h); }
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    this.main = this.rt(w, h, { depthBuffer: true, depthTexture: dt, samples: this.T.msaa || 0 });
    if (this.ao) { this.aoA = this.rt(w / this.T.aoDiv, h / this.T.aoDiv); this.aoB = this.rt(w / this.T.aoDiv, h / this.T.aoDiv); }
    this.volA = this.rt(w / this.T.volDiv, h / this.T.volDiv); this.volB = this.rt(w / this.T.volDiv, h / this.T.volDiv);
    this.dofA = this.rt(w / 2, h / 2); this.dofB = this.rt(w / 2, h / 2);
    this.blA = this.rt(w / 4, h / 4); this.blB = this.rt(w / 4, h / 4); this.blH = this.rt(w / 2, h / 2);
    this.dof.uniforms.uPx.value.set(1 / this.dofA.width, 1 / this.dofA.height);
    this.mips = []; let mw = w / 2, mh = h / 2;
    for (let i = 0; i < this.T.bloom; i++) { this.mips.push(this.rt(mw, mh)); mw /= 2; mh /= 2; }
    if (this.fxaa) { this.ldr = this.rt(w, h, { type: THREE.UnsignedByteType }); this.fxaa.uniforms.tCol.value = this.ldr.texture; }
    this.base.tCol.value = this.main.texture; this.base.tDepth.value = dt; this.base.uPx.value.set(1 / w, 1 / h);
    this.u.uAspect.value = w / h;
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  blurPass(a, b, k = 1) {
    this.blur.uniforms.tCol.value = a.texture; this.blur.uniforms.uDir.value.set(k / a.width, 0); this.pass(this.blur, b);
    this.blur.uniforms.tCol.value = b.texture; this.blur.uniforms.uDir.value.set(0, k / a.height); this.pass(this.blur, a);
  }
  bilatPass(a, b, k, tol) {
    const u = this.bilat.uniforms; u.uTol.value = tol;
    u.tSrc.value = a.texture; u.uDir.value.set(k / a.width, 0); this.pass(this.bilat, b);
    u.tSrc.value = b.texture; u.uDir.value.set(0, k / a.height); this.pass(this.bilat, a);
  }
  downTo(src, dst, thr = 0, cap = 48) { const u = this.down.uniforms; u.uCap.value = cap; u.tCol.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uThr.value = thr; this.pass(this.down, dst); }

  render(scene, cam, before) {
    const r = this.r, u = this.u, on = this.tune.on;
    const over = this.over;
    for (const o of over) o.visible = false;
    const taa = this.taa && on.taa ? this.taa : null, F = this.frame;
    if (this.taa && !taa) this.taa.valid = false;
    this.base.tCol.value = this.main.texture;
    r.setRenderTarget(this.main); r.clear();
    if (taa) { taa.begin(cam, F.cut, F.still); try { r.render(scene, cam); } finally { taa.end(cam); } }
    else r.render(scene, cam);
    this.ph.value = taa ? ((taa.phase + 1) * 0.618034) % 1 : 0;
    u.uOver.value = over.length ? 1 : 0;
    if (over.length) {
      this.overRT ||= this.rt(this.w, this.h);
      const cc = r.getClearColor(this.clearC), ca = r.getClearAlpha();
      r.setClearColor(0x000000, 0); r.setRenderTarget(this.overRT); r.clear();
      const ac = r.autoClear; r.autoClear = false;
      for (const o of over) { o.visible = true; const m = o.material, sep = m.blending; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; r.render(o, cam); m.blending = sep; }
      r.autoClear = ac; r.setClearColor(cc, ca); u.tOver.value = this.overRT.texture;
    }
    this.base.uNear.value = cam.near; this.base.uFar.value = cam.far;
    const e = cam.projectionMatrix.elements; this.base.uTan.value.set(1 / e[0], 1 / e[5]); this.base.uShift.value.set(e[8], e[9]);
    before?.();
    if (this.ao && on.ao) {
      this.ao.uniforms.uAOExp.value = u.uExp.value;
      this.pass(this.ao, this.aoA); this.bilatPass(this.aoA, this.aoB, 1, 0.05); u.tAO.value = this.aoA.texture;
    } else u.uAO.value = 0;
    if (this.useVol && on.vol) {
      this.vol.uniforms.uCamW.value.copy(cam.matrixWorld);
      this.pass(this.vol, this.volA); this.bilatPass(this.volA, this.volB, 1, 0.15); u.tVolL.value = this.volA.texture; u.uVol.value = 1;
    } else u.uVol.value = 0;
    let src = this.main;
    if (taa) {
      taa.motion(cam);
      let inp = this.main;
      if (u.uAO.value > 0 || u.uVol.value > 0) { this.pass(this.prep, this.pre); inp = this.pre; u.uAO.value = 0; u.uVol.value = 0; }
      src = taa.resolve(inp, Math.max(0.05, u.uExp.value * this.metered * 2), F.dt, F.motion);
      this.base.tCol.value = src.texture;
    }
    if (!on.dof) u.uDof.value = 0;
    if (u.uDof.value > 0.01) {
      this.dof.uniforms.uMax.value = this.tune.dofMaxPx * Math.min(1.5, Math.max(0.5, Math.min(this.w, this.h) / 1080));
      this.pass(this.dofPre, this.dofA); this.dof.uniforms.tCol.value = this.dofA.texture; this.pass(this.dof, this.dofB); u.tDof.value = this.dofB.texture;
    }
    if (u.uMeter.value > 0) {
      const a = this.meterRT[this.meterI], b = this.meterRT[this.meterI ^= 1];
      this.meter.uniforms.tCol.value = this.main.texture; this.meter.uniforms.tPrev.value = a.texture; this.pass(this.meter, b); u.tMeter.value = b.texture;
    }
    if (u.uBlur.value > 0.001 || u.uMem.value > 0.001 || u.uDream.value > 0.001 || u.uDread.value > 0.001) {
      this.downTo(src, this.blH, 0, 6 / Math.max(u.uExp.value, 0.05)); this.downTo(this.blH, this.blA);
      const b = u.uBlur.value, s = Math.max(0.6, Math.min(1.6, this.h / 720));
      this.blurPass(this.blA, this.blB, 1);
      if (b > 0.15) this.blurPass(this.blA, this.blB, 1 + b * 0.8 * s);
      if (b > 0.55) this.blurPass(this.blA, this.blB, 1 + b * 1.2 * s);
    }
    u.tBlur.value = this.blA.texture;
    if (on.bloom) {
      this.mips.forEach((m, i) => { this.downTo(src, m, i ? 0 : this.tune.bloomThreshold / Math.max(u.uExp.value, 0.05), i ? 48 : Math.min(48, 24 / Math.max(u.uExp.value, 0.05))); src = m; });
      const ac = r.autoClear; r.autoClear = false;
      for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.up.uniforms.tCol.value = m.texture; this.up.uniforms.uPx.value.set(1 / m.width, 1 / m.height); this.pass(this.up, this.mips[i - 1]); }
      r.autoClear = ac;
      u.uBloomN.value = this.tune.bloomGain * 5 / this.mips.length;
    } else u.uBloom.value = u.uBloomN.value = 0;
    u.tBloom.value = this.mips[0].texture;
    if (this.fxaa) { this.pass(this.comp, this.ldr); this.pass(this.fxaa, null); } else this.pass(this.comp, null);
  }
  // Brings the exposure correction back to the CPU. `now` waits for it.
  readMeter(now) {
    if (!(this.u.uMeter.value > 0)) { this.metered = 1; return; }
    const t = this.meterRT[this.meterI], take = b => { const v = THREE.DataUtils.fromHalfFloat(b[0]); if (v > 0 && v < 10) this.metered = v; };
    if (now) { this.meterGen = (this.meterGen || 0) + 1; this.r.readRenderTargetPixels(t, 0, 0, 1, 1, this.mbuf ||= new Uint16Array(4)); take(this.mbuf); return; }
    if (this.reading || (this.skip = ((this.skip || 0) + 1) % 6)) return;
    const gen = this.meterGen, b = new Uint16Array(4); this.reading = true;
    this.r.readRenderTargetPixelsAsync(t, 0, 0, 1, 1, b).then(() => { if (gen === this.meterGen) take(b); }, () => {}).finally(() => { this.reading = false; });
  }
  dispose() { this.taa?.dispose(); this.free(); this.meterRT.forEach(t => t.dispose()); this.mats.forEach(m => m.dispose()); this.quad.geometry.dispose(); }
}
