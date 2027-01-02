// HDR post chain: ambient occlusion, contact shadows, bounced light, volumetric light, reflections in wet ground,
// depth of field, bloom, ACES and a grade.
import * as THREE from './three.js';
import { GRADE, gradeUniforms } from './grades.js';
import { PUDDLE } from './materials.js';
import { Temporal, METER, ADAPT } from './temporal.js';
import { beamU, BEAM_PARS, beamMarch } from './beams.js';
import { airU } from './air.js';
import { bokehPre, BOKEH_TILE, BOKEH_SPREAD, bokeh, BOKEH_FILL } from './bokeh.js';
import { R } from './tuning.js';
import { SKYVIEW } from './skyview.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `varying vec2 vUv; uniform sampler2D tCol; uniform sampler2D tDepth; uniform vec2 uPx; uniform float uNear, uFar; uniform vec2 uTan, uShift; uniform float uJ;
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
// Depth belongs to the centre of its texel. Read anywhere else, a slope seen edge on breaks into bands.
vec2 snap(vec2 uv){ return (clamp(floor(uv / uPx), vec2(0.0), 1.0 / uPx - 1.0) + 0.5) * uPx; }
vec3 vpos(vec2 uv){ uv = snap(uv); float z = lin(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0 + uShift) * uTan * z, -z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p + uJ * 5.588238, vec2(0.06711056, 0.00583715)))); }
`;

const NORMAL = `vec3 nrmAt(vec2 uv, vec3 p){
  vec3 r = vpos(uv + vec2(uPx.x, 0.0)) - p, l = p - vpos(uv - vec2(uPx.x, 0.0)), u = vpos(uv + vec2(0.0, uPx.y)) - p, b = p - vpos(uv - vec2(0.0, uPx.y));
  return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b)); }
vec2 proj(vec3 p){ return (p.xy / (-p.z) / uTan - uShift) * 0.5 + 0.5; }
`;

// rgb: light bounced off nearby surfaces. a: visibility after occlusion and contact shadow.
const ao = (N, C, gi) => HEAD + NORMAL + SKYVIEW + `uniform float uRad, uContact, uGI, uWide; uniform vec3 uL; uniform mat4 uCamW;
void main(){
  vec2 c0 = snap(vUv + uPx * 0.25); float d0 = texture2D(tDepth, c0).x; if (d0 >= 0.99999) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 p = vpos(c0); vec3 n = nrmAt(c0, p);
  float rad = uRad * clamp(-p.z * 0.15, 0.6, 3.0);
  vec2 sr = rad / (-p.z) / uTan * 0.5;
  float j = ign(gl_FragCoord.xy), a0 = j * 6.283, occ = 0.0; vec3 gi = vec3(0.0);
  for (int i = 0; i < ${N}; i++) {
    float f = (float(i) + 0.5) / ${N}.0, a = a0 + float(i) * 2.39996;
    vec2 uv = c0 + vec2(cos(a), sin(a)) * sr * f;
    vec3 q = vpos(uv) - p; float dd = dot(q, q);
    float c = max(dot(q, n) - 0.01 * -p.z, 0.0) / (dd + 0.02 * rad) * step(dd, rad * rad * 4.0);
    occ += c;
    ${gi ? `vec2 uv2 = c0 + vec2(cos(a + 1.3), sin(a + 1.3)) * sr * (0.6 + f * 2.5); vec3 q2 = vpos(uv2) - p; float d2 = dot(q2, q2);
    gi += min(texture2D(tCol, uv2).rgb, vec3(6.0)) * max(dot(q2, n), 0.0) * inversesqrt(d2 + 1e-4) / (1.0 + d2 / (rad * rad * 2.0));` : ''}
  }
  float ao = clamp(1.0 - occ / ${N}.0 * rad * 2.2, 0.0, 1.0);
  if (uWide > 0.0 && -p.z < 60.0) { // the broader shade between things standing a few metres apart
    float R2 = uWide * clamp(-p.z * 0.2, 0.5, 2.0), o2 = 0.0; vec2 s2 = min(R2 / (-p.z) / uTan * 0.5, vec2(0.25));
    for (int i = 0; i < ${Math.max(4, N >> 1)}; i++) {
      float f = (float(i) + 0.5) / ${Math.max(4, N >> 1)}.0, a = a0 + 1.7 + float(i) * 2.39996;
      vec3 q = vpos(c0 + vec2(cos(a), sin(a)) * s2 * (0.15 + 0.85 * f)) - p; float dd = dot(q, q);
      o2 += max(dot(q, n) * inversesqrt(dd + 1e-4) - 0.15, 0.0) * (1.0 - smoothstep(R2 * R2 * 0.5, R2 * R2 * 2.0, dd));
    }
    ao *= 1.0 - clamp(o2 / ${Math.max(4, N >> 1)}.0 * 1.6, 0.0, 0.6) * (1.0 - smoothstep(35.0, 60.0, -p.z));
  }
  ao = mix(ao, 1.0, smoothstep(40.0, 90.0, -p.z));
  ${C ? `// contact shadow: a short march toward the sun through the depth buffer
  if (uContact > 0.0 && -p.z < 30.0 && dot(n, uL) > 0.05) {
    float len = 0.25 + -p.z * 0.02, hit = 0.0; vec3 o = p + n * (0.01 + -p.z * 0.004);
    for (int i = 0; i < ${C}; i++) {
      float t = (float(i) + j) / ${C}.0; vec3 q = o + uL * len * t * (0.4 + 0.6 * t);
      vec3 s = vpos(proj(q)); float dz = s.z - q.z;
      if (dz > 0.004 * -p.z + 0.005 && dz < 0.12 + len * 0.5 && dot(s - p, n) > 0.01 + 0.004 * -p.z) { hit = 1.0 - t * 0.6; break; }
    }
    ao *= 1.0 - hit * uContact * (1.0 - smoothstep(18.0, 30.0, -p.z));
  }` : ''}
  if (uSkyK.x > 0.0) ao *= skyShade((uCamW * vec4(p, 1.0)).xyz);
  gl_FragColor = vec4(gi / ${N}.0 * uGI * (1.0 - smoothstep(30.0, 60.0, -p.z)), ao);
}`;

// Depth-aware blur, so that occlusion does not bleed over silhouettes.
const BILAT = HEAD + `uniform sampler2D tSrc; uniform vec2 uDir;
void main(){ float z = lin(texture2D(tDepth, vUv).x); vec4 acc = vec4(0.0); float ws = 0.0;
  for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float w = exp(-float(i * i) / 8.0) * max(0.0, 1.0 - abs(lin(texture2D(tDepth, uv).x) - z) / (0.05 * z + 0.05));
    acc += texture2D(tSrc, uv) * w; ws += w; }
  gl_FragColor = ws > 0.0 ? acc / ws : texture2D(tSrc, vUv); }`;

// Light scattered in the air: the sun through its shadow map, and the nearest lamps.
const vol = (N, L, shadowed, B) => HEAD + `
uniform highp sampler2DShadow tShadow; uniform mat4 uShadowM, uCamW; uniform vec3 uSunCol, uSunDir; uniform vec4 uFog; uniform float uTime, uOut; uniform vec3 uBoxLo, uBoxHi;
uniform vec4 uLP[${L}]; uniform vec3 uLC[${L}]; uniform sampler2D uNoise;
${BEAM_PARS}${beamMarch(B)}
float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
void main(){
  float d = texture2D(tDepth, vUv).x; vec3 vp = vpos(vUv); float dist = length(vp); vec3 vd = vp / dist;
  vec3 ro = uCamW[3].xyz, rd = mat3(uCamW) * vd; float far = min(dist, uFog.w);
  // indoors the dusty air ends at the windows
  vec3 rs = rd + vec3(equal(rd, vec3(0.0))) * 1e-5; vec3 tb = max((uBoxHi - ro) / rs, (uBoxLo - ro) / rs);
  far = clamp(min(min(tb.x, tb.y), tb.z), 0.0, far);
  vec3 acc = vec3(0.0);
  ${shadowed ? `if (uSunCol.r + uSunCol.g + uSunCol.b > 0.0) {
    float j = ign(gl_FragCoord.xy), ph = mix(hg(dot(rd, uSunDir), 0.6), 0.08, 0.35), lit = 0.0, tr = 1.0, t0 = 0.0;
    for (int i = 0; i < ${N}; i++) {
      float f = (float(i) + 1.0) / ${N}.0, t1 = far * f * (0.5 + 0.5 * f), st = t1 - t0; vec3 p = ro + rd * (t0 + st * j); t0 = t1;
      float den = uFog.x * exp(-max(p.y - uFog.y, 0.0) * uFog.z);
      den *= 0.6 + 0.8 * texture2D(uNoise, p.xz * 0.03 + p.y * 0.02 + uTime * 0.004).r;
      vec4 sc = uShadowM * vec4(p, 1.0); sc.xyz /= sc.w;
      float vis = 1.0;
      if (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0) vis = texture(tShadow, vec3(sc.xy, sc.z - 0.002));
      else vis = uOut;
      lit += vis * den * st * tr; tr *= exp(-den * st);
    }
    acc += uSunCol * lit * ph; }` : ''}
  for (int i = 0; i < ${L}; i++) { // closed-form in-scattering about a point light
    if (uLP[i].w <= 0.0) continue;
    vec3 q = ro - uLP[i].xyz; float b = dot(rd, q), c = dot(q, q) - b * b; float s = inversesqrt(max(c, 0.0) + 0.15);
    float I = s * (atan((far + b) * s) - atan(b * s));
    acc += uLC[i] * I * uLP[i].w;
  }
  if (uBN > 0.0) acc += beamAir(ro, rd, min(dist, 80.0), ign(gl_FragCoord.xy + 17.0));
  gl_FragColor = vec4(min(acc, vec3(20.0)), 1.0);
}`;

const RAYS = HEAD + `uniform vec2 uSun; uniform float uAmt;
void main(){
  vec2 d = (uSun - vUv) / 20.0 * 0.9; vec2 uv = vUv + d * ign(gl_FragCoord.xy); float acc = 0.0, w = 1.0;
  for (int i = 0; i < 20; i++) {
    uv += d; vec2 c = clamp(uv, 0.001, 0.999);
    float sky = step(0.99999, texture2D(tDepth, c).x);
    acc += sky * w * (1.0 - smoothstep(0.0, 0.6, length((c - uSun) * vec2(1.7, 1.0)))); w *= 0.94;
  }
  gl_FragColor = vec4(vec3(acc / 10.0 * uAmt), 1.0);
}`;

const BLUR = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uDir;
void main(){ vec4 c = texture2D(tCol, vUv) * 0.227;
  c += (texture2D(tCol, vUv + uDir * 1.385) + texture2D(tCol, vUv - uDir * 1.385)) * 0.316;
  c += (texture2D(tCol, vUv + uDir * 3.23) + texture2D(tCol, vUv - uDir * 3.23)) * 0.070; gl_FragColor = c; }`;

const DOWN = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx; uniform float uThr;
vec3 s(vec2 o){ return clamp(texture2D(tCol, vUv + o * uPx).rgb, 0.0, 40.0); }
void main(){ vec3 c = (s(vec2(0.0)) * 4.0 + s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) / 8.0;
  if (uThr > 0.0) { float l = max(c.r, max(c.g, c.b)); float k = clamp(l - uThr * 0.5, 0.0, uThr); k = k * k / (2.0 * uThr); c *= max(k, l - uThr) / max(l, 1e-4); }
  gl_FragColor = vec4(c, 1.0); }`;
const UP = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(tCol, vUv + vec2(float(i), float(j)) * uPx).rgb * (i == 0 && j == 0 ? 4.0 : (i == 0 || j == 0 ? 2.0 : 1.0));
  gl_FragColor = vec4(c / 16.0 * uK, 1.0); }`;

// Circle of confusion of a thin lens: signed, negative in front of the focal plane.
const COC = `uniform float uFocus, uDof, uDead, uNearDof;
float coc(float z){ float c = (z - uFocus) / max(z, 0.1); c = sign(c) * max(abs(c) - uDead, 0.0); if (c < 0.0) c *= uNearDof; return clamp(c * uDof, -1.0, 1.0); }
`;
// Occlusion, bounced light, haze and scattered light laid over the scene.
const LIT = `uniform sampler2D tAO, tVolL, tMirror, tShaft; uniform float uAO, uVol, uHaze, uMirror, uShaft; uniform vec3 uHazeCol;
vec3 lit(vec3 c, vec2 uv, float z){
  if (uAO > 0.0) { vec4 a = texture2D(tAO, uv);
    float l = dot(c, vec3(0.3, 0.6, 0.1));
    c = c * mix(1.0, a.a, uAO) + a.rgb * clamp(c / (l + 0.05), 0.0, 2.0) * 0.5 * min(1.0, 0.3 + l * 4.0); }
  if (uMirror > 0.0) { vec4 m = texture2D(tMirror, uv) * uMirror; c = c * (1.0 - m.a * 0.5) + m.rgb; }
  if (uShaft > 0.0) c += texture2D(tShaft, uv).rgb * uShaft;
  if (uHaze > 0.0) c = mix(c, uHazeCol, (1.0 - exp(-max(z - 4.0, 0.0) * uHaze)) * 0.6);
  if (uVol > 0.0) c += texture2D(tVolL, uv).rgb * uVol;
  return c; }
`;
const PRE = HEAD + LIT + `void main(){ float z = lin(texture2D(tDepth, vUv).x); vec3 c = texture2D(tCol, vUv).rgb; if (any(isnan(c))) c = vec3(0.0); gl_FragColor = vec4(lit(clamp(c, 0.0, 60.0), vUv, z), 1.0); }`;
const DOFPRE = HEAD + COC + LIT + `void main(){ float z = lin(texture2D(tDepth, vUv).x); vec3 c = lit(min(texture2D(tCol, vUv).rgb, vec3(24.0)), vUv, z); gl_FragColor = vec4(c, coc(z)); }`;
const dof = N => `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx; uniform float uMax;
void main(){
  vec4 c0 = texture2D(tCol, vUv); vec3 acc = c0.rgb; float ws = 1.0, cover = abs(c0.a);
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.283;
  for (int i = 0; i < ${N}; i++) {
    float f = sqrt((float(i) + 0.5) / ${N}.0), a = a0 + float(i) * 2.39996;
    vec4 s = texture2D(tCol, vUv + vec2(cos(a), sin(a)) * f * uMax * uPx);
    float r = s.a > c0.a ? min(abs(s.a), abs(c0.a) * 2.0) : abs(s.a); // what lies behind stays behind
    float w = smoothstep(f - 0.1, f + 0.05, r);
    acc += s.rgb * w; ws += w; if (s.a < 0.0) cover = max(cover, w * -s.a);
  }
  gl_FragColor = vec4(acc / ws, cover);
}`;

// Reflections in wet ground, marched through the depth buffer. rgb: what is mirrored, premultiplied. a: how much.
const mirror = N => HEAD + NORMAL + PUDDLE + `uniform mat4 uCamW; uniform sampler2D uNoise; uniform float uWetK, uSoak, uFloor;
void main(){
  vec2 c0 = snap(vUv); float d0 = texture2D(tDepth, c0).x; gl_FragColor = vec4(0.0);
  if (d0 >= 0.99999) return;
  vec3 p = vpos(c0); if (-p.z > 90.0) return;
  vec3 W = (uCamW * vec4(p, 1.0)).xyz;
  // the lie of the ground over a few pixels, steadier than one
  vec2 e = uPx * 2.0; vec3 px = vpos(c0 + vec2(e.x, 0.0)) - vpos(c0 - vec2(e.x, 0.0)), py = vpos(c0 + vec2(0.0, e.y)) - vpos(c0 - vec2(0.0, e.y));
  vec3 n = normalize(cross(px, py)); if (dot(n, p) > 0.0) n = -n;
  vec3 wn = mat3(uCamW) * n; if (wn.y < 0.9) return;
  float ground = 1.0 - smoothstep(1.5, 3.0, abs(W.y - uFloor)); // roofs and car tops keep their own sheen
  float pud = puddleAt(uNoise, W.xz, max(uWetK, uSoak));
  float grit = texture2D(uNoise, W.xz * 0.7).r;
  float k = max(pud, max(uWetK, uSoak * 0.8) * (0.3 + 0.5 * grit)) * smoothstep(0.9, 0.97, wn.y) * ground;
  if (k < 0.02) return;
  vec2 jit = (texture2D(uNoise, W.xz * 2.1).gb - 0.5) * mix(0.1, 0.015, pud);
  vec3 up = normalize(transpose(mat3(uCamW)) * vec3(jit.x, 1.0, jit.y));
  vec3 V = normalize(p), R = reflect(V, up);
  float F = 0.04 + 0.96 * pow(1.0 - max(dot(-V, up), 0.0), 5.0);
  float j = ign(gl_FragCoord.xy), t = 0.1 + -p.z * 0.02, st = (0.25 + -p.z * 0.04) * ${(16 / N).toFixed(2)}, prev = 0.0; vec3 hit = vec3(0.0); float got = 0.0;
  for (int i = 0; i < ${N}; i++) {
    float tt = t + st * j; vec3 q = p + R * tt; if (q.z > -0.1) break;
    vec2 uv = proj(q); if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
    float dz = lin(texture2D(tDepth, uv).x) + q.z;
    if (dz < 0.0 && dz > -(st * 2.5 + 0.5)) {
      float a = prev, b = tt;
      for (int r = 0; r < 4; r++) { float m = (a + b) * 0.5; vec3 s = p + R * m; if (lin(texture2D(tDepth, proj(s)).x) + s.z < 0.0) b = m; else a = m; }
      uv = proj(p + R * b);
      vec2 ed = smoothstep(0.0, 0.1, uv) * (1.0 - smoothstep(0.88, 1.0, uv));
      hit = min(texture2D(tCol, uv).rgb, vec3(16.0)); got = ed.x * ed.y; break;
    }
    prev = tt; t += st; st *= ${(1.1 + 2.0 / N).toFixed(3)};
  }
  float w = k * mix(0.3, 1.0, F) * (1.0 - smoothstep(50.0, 90.0, -p.z)) * got;
  gl_FragColor = vec4(hit * w, w);
}`;
// Wet tarmac draws reflections out into long streaks.
const STREAK = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uDir;
void main(){ vec4 c = vec4(0.0); float ws = 0.0; for (int i = -4; i <= 4; i++) { float w = exp(-float(i * i) / 10.0); c += texture2D(tCol, vUv + uDir * float(i)) * w; ws += w; } gl_FragColor = c / ws; }`;

// Shafts of sunlight slanting down through water. uSea: surface height, falloff with depth, strength.
const shafts = N => HEAD + `uniform mat4 uCamW; uniform vec4 uSea; uniform vec3 uSeaCol, uSeaDir; uniform float uTime; uniform sampler2D uNoise;
void main(){
  vec3 vp = vpos(vUv); float dist = length(vp); vec3 rd = mat3(uCamW) * (vp / dist), ro = uCamW[3].xyz;
  float far = min(dist, 45.0); if (rd.y > 0.01) far = min(far, max(uSea.x - ro.y, 0.0) / rd.y);
  float j = ign(gl_FragCoord.xy), acc = 0.0, st = far / ${N}.0;
  for (int i = 0; i < ${N}; i++) {
    float t = (float(i) + j) * st; vec3 p = ro + rd * t; float depth = max(uSea.x - p.y, 0.0);
    vec2 q = p.xz + uSeaDir.xz / max(uSeaDir.y, 0.3) * depth;
    float n = texture2D(uNoise, q * 0.07 + uTime * 0.006).r * 0.6 + texture2D(uNoise, q * 0.17 - uTime * 0.01).g * 0.4;
    float s = smoothstep(0.54, 0.7, n);
    acc += s * s * exp(-depth * uSea.y) * exp(-t * 0.03) * st;
  }
  float ph = 0.6 + 1.6 * pow(max(dot(rd, uSeaDir), 0.0), 3.0);
  gl_FragColor = vec4(uSeaCol * acc * ph * uSea.z, 1.0);
}`;

const comp = rich => HEAD + COC + LIT + 'uniform float uExp;\n' + GRADE(rich) + `uniform sampler2D tExpo; uniform float uExpo, uSharp; uniform sampler2D tRays, tBloom, tDof; uniform float uBloom, uSat, uCon, uTime, uFade, uFlash, uVig, uGrain, uMem, uHurt, uBars;
uniform vec3 uTint, uRayCol, uFlashCol, uFadeCol;
// Stephen Hill's fit of the ACES reference rendering and output transforms
vec3 aces(vec3 x){
  const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.0760);
  x = I * (x * 2.0); x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(O * x, 0.0, 1.0); }
void main(){
  vec2 uv = bend(vUv);
  vec3 c = gather(uv);
  float z = lin(texture2D(tDepth, uv).x);
  if (uSharp > 0.0) { // gives back what accumulating frames softens, without ringing
    vec3 n = texture2D(tCol, uv + vec2(0.0, uPx.y)).rgb, s = texture2D(tCol, uv - vec2(0.0, uPx.y)).rgb, e = texture2D(tCol, uv + vec2(uPx.x, 0.0)).rgb, w = texture2D(tCol, uv - vec2(uPx.x, 0.0)).rgb;
    vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
    c = clamp(c + (c - (n + s + e + w) * 0.25) * uSharp, lo, hi); }
  c = lit(c, uv, z);
  if (uDof > 0.01) { vec4 b = texture2D(tDof, uv); c = mix(c, b.rgb, smoothstep(0.02, 0.25, max(abs(coc(z)), b.a * 0.8))); }
  c += texture2D(tRays, uv).r * uRayCol;
  vec3 bl = texture2D(tBloom, uv).rgb;
  c += bl * (uBloom + uMem * 0.25);
  c = develop(c, uv, z, bl);
  c *= uExp * uTint * (uExpo > 0.5 ? exp2(texture2D(tExpo, vec2(0.5)).x) : 1.0);
  c = aces(c);
  c = tone(c, uv, uSat * (1.0 - uMem * 0.35));
  c = mix(c, c * vec3(1.08, 1.0, 0.86) + vec3(0.02, 0.012, 0.0), uMem * 0.6);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c = print_(c, uv, uCon);
  vec2 q = vUv - 0.5; float v = dot(q, q);
  c *= max(0.0, 1.0 - v * (uVig + uMem * 0.8 + uFxA.x * 0.6 + uFxA.z * 0.4));
  c = sight(c, vUv);
  if (uHurt > 0.001) { // the edges close in, dark and drained
    float e = clamp(uHurt * smoothstep(0.06, 0.45, v + 0.02 * sin(uTime * 6.0) * uFxC.z), 0.0, 0.85);
    c = mix(c, mix(vec3(luma(c)) * vec3(0.9, 0.35, 0.3), vec3(0.3, 0.03, 0.02), 0.5), e); }
  c = grain(c, vUv, uGrain * (1.0 + uMem));
  c = mix(c, uFlashCol, uFlash);
  c = mix(c, uFadeCol, uFade);
  if (vUv.y < uBars || vUv.y > 1.0 - uBars) c = vec3(0.0);
  gl_FragColor = vec4(c, 1.0);
}`;

// Edge smoothing for tiers that cannot afford multisampling.
const FXAA = `varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx;
float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
  vec3 m = texture2D(tCol, vUv).rgb;
  float nw = L(texture2D(tCol, vUv + vec2(-1.0, -1.0) * uPx).rgb), ne = L(texture2D(tCol, vUv + vec2(1.0, -1.0) * uPx).rgb);
  float sw = L(texture2D(tCol, vUv + vec2(-1.0, 1.0) * uPx).rgb), se = L(texture2D(tCol, vUv + vec2(1.0, 1.0) * uPx).rgb), lm = L(m);
  float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.04, hi * 0.12)) { gl_FragColor = vec4(m, 1.0); return; }
  vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float red = max((nw + ne + sw + se) * 0.03125, 1.0 / 128.0);
  d = clamp(d / (min(abs(d.x), abs(d.y)) + red), -6.0, 6.0) * uPx;
  vec3 a = 0.5 * (texture2D(tCol, vUv + d * -0.1667).rgb + texture2D(tCol, vUv + d * 0.1667).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tCol, vUv + d * -0.5).rgb + texture2D(tCol, vUv + d * 0.5).rgb);
  float lb = L(b); gl_FragColor = vec4(lb < lo || lb > hi ? a : b, 1.0);
}`;

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const mk = (fs, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...extra });
    this.base = { tCol: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uTan: { value: new THREE.Vector2() }, uShift: { value: new THREE.Vector2() }, uJ: { value: 0 } };
    const V = v => ({ value: v });
    this.ao = mk(ao(q.ao || 8, q.contact || 0, !!q.gi), { ...this.base, uRad: V(0.7), uWide: V(0), uContact: V(0), uGI: V(1), uL: V(new THREE.Vector3()), uCamW: V(new THREE.Matrix4()), tSkyV: V(null), uSkyB: V(new THREE.Vector4(0, 0, 1, 1)), uSkyK: V(new THREE.Vector4()) });
    this.bilat = mk(BILAT, { ...this.base, tSrc: V(null), uDir: V(new THREE.Vector2()) });
    const NL = this.NL = q.volLights || 2;
    this.vol = mk(vol(q.vol || 8, NL, !!q.vol, q.mat >= 3 ? 14 : q.mat === 2 ? 8 : 5), { ...this.base, ...beamU, tShadow: V(null), uShadowM: V(new THREE.Matrix4()), uCamW: V(new THREE.Matrix4()), uSunCol: V(new THREE.Color()), uSunDir: V(new THREE.Vector3()),
      uOut: V(0.7), uBoxLo: V(new THREE.Vector3(-1e5, -1e5, -1e5)), uBoxHi: V(new THREE.Vector3(1e5, 1e5, 1e5)), uFog: V(new THREE.Vector4(0.01, 0, 0.05, 60)), uTime: V(0), uNoise: V(null),
      uLP: V(Array.from({ length: NL }, () => new THREE.Vector4())), uLC: V(Array.from({ length: NL }, () => new THREE.Color())) });
    this.rays = mk(RAYS, { ...this.base, uSun: V(new THREE.Vector2()), uAmt: V(0) });
    this.blur = mk(BLUR, { tCol: V(null), uDir: V(new THREE.Vector2()) });
    this.down = mk(DOWN, { tCol: V(null), uPx: V(new THREE.Vector2()), uThr: V(0) });
    this.up = mk(UP, { tCol: V(null), uPx: V(new THREE.Vector2()), uK: V(1) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.u = { ...this.base, tAO: V(null), tRays: V(null), tBloom: V(null), tVolL: V(null), tDof: V(null), uAO: V(0.8), uBloom: V(0.12), uExp: V(1), uSat: V(1), uCon: V(1.05), uTime: V(0), uFade: V(0), uFlash: V(0),
      uVig: V(0.7), uGrain: V(0.018), uMem: V(0), uFocus: V(3), uDof: V(0), uDead: V(0), uNearDof: V(1), uHurt: V(0), uBars: V(0), uVol: V(0), uHaze: V(0), uHazeCol: V(new THREE.Color()), uTint: V(new THREE.Color(1, 1, 1)), uRayCol: V(new THREE.Color(0, 0, 0)),
      ...gradeUniforms(THREE), tMirror: V(null), tShaft: V(null), uMirror: V(0), uShaft: V(0), uFlashCol: V(new THREE.Color(1, 1, 1)), uFadeCol: V(new THREE.Color(0, 0, 0)), tExpo: V(null), uExpo: V(0), uSharp: V(0) };
    // what the later passes read: the frame itself, or the frame already lit and steadied
    this.late = { ...this.u };
    if (q.taa) {
      this.T = new Temporal(this, HEAD, mk); this.pre = mk(PRE, this.u);
      Object.assign(this.late, { tCol: V(null), uAO: V(0), uVol: V(0), uHaze: V(0), uMirror: V(0), uShaft: V(0) });
      this.u.uSharp.value = q.sharp ?? 0.35;
    }
    if (q.meter) {
      this.meter = mk(METER, { tCol: V(null), uSubj: V(new THREE.Vector3()) });
      this.adapt = mk(ADAPT, { tCol: V(null), tPrev: V(null), uMeter: V(new THREE.Vector4(-2.5, 0.5, -1, 1)), uRate: V(new THREE.Vector2(1, 1)) });
      const one = (n, f) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: f, magFilter: f });
      this.mA = one(32, THREE.LinearFilter); this.eA = one(1, THREE.NearestFilter); this.eB = one(1, THREE.NearestFilter);
      this.adapt.uniforms.tCol.value = this.mA.texture; this.u.uExpo.value = 1; this.meterReset = true;
    }
    if (q.bokeh) {
      this.dofPre = mk(bokehPre(HEAD, COC, LIT), this.late);
      this.dof = mk(bokeh(q.bokeh), { tCol: V(null), tTile: V(null), uPx: V(new THREE.Vector2()), uMax: V(8), uK: V(1), uJ: V(0) });
      this.dofTile = mk(BOKEH_TILE, { tCol: V(null), uPx: this.dof.uniforms.uPx });
      this.dofSpread = mk(BOKEH_SPREAD, { tCol: V(null), uPx: V(new THREE.Vector2()), uReach: V(2) });
      this.dofFill = mk(BOKEH_FILL, { tCol: V(null), uPx: this.dof.uniforms.uPx });
    } else {
      this.dofPre = mk(DOFPRE, this.late);
      this.dof = mk(dof(q.dof || 12), { tCol: V(null), uPx: V(new THREE.Vector2()), uMax: V(8) });
    }
    this.comp = mk(comp(q.mat >= 2), this.late);
    this.mirror = q.mirror ? mk(mirror(q.mirror), { ...this.base, uCamW: this.vol.uniforms.uCamW, uNoise: this.vol.uniforms.uNoise, uWetK: V(0), uSoak: V(0), uFloor: V(0) }) : null;
    this.streak = mk(STREAK, { tCol: V(null), uDir: V(new THREE.Vector2()) });
    this.shafts = mk(shafts(q.mat >= 3 ? 20 : q.mat >= 2 ? 12 : 8), { ...this.base, uCamW: this.vol.uniforms.uCamW, uNoise: this.vol.uniforms.uNoise, uTime: this.vol.uniforms.uTime,
      uSea: V(new THREE.Vector4()), uSeaCol: V(new THREE.Color()), uSeaDir: V(new THREE.Vector3(0, 1, 0)) });
    if (q.fxaa) this.fxaa = mk(FXAA, { tCol: V(null), uPx: this.base.uPx });
    this.targets = [];
  }
  rt(w, h, o = {}) {
    const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.targets.push(t); return t;
  }
  setSize(w, h) {
    for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); }
    this.targets = []; this.w = w; this.h = h;
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    this.main = this.rt(w, h, { depthBuffer: true, depthTexture: dt, samples: this.q.msaa || 0 });
    const k = this.q.aoDiv || 2;
    this.aoA = this.rt(w / k, h / k); this.aoB = this.rt(w / k, h / k);
    const vd = this.q.mat >= 3 ? 3 : 4; this.volA = this.rt(w / vd, h / vd); this.volB = this.rt(w / vd, h / vd);
    this.rayA = this.rt(w / 4, h / 4); this.rayB = this.rt(w / 4, h / 4);
    this.softA = this.rt(w / 4, h / 4); this.softC = this.rt(w / 8, h / 8); this.softD = this.rt(w / 8, h / 8);
    if (this.mirror) { this.mirA = this.rt(w / 2, h / 2); this.mirB = this.rt(w / 2, h / 2); } this.shaftA = this.rt(w / 4, h / 4); this.shaftB = this.rt(w / 4, h / 4);
    this.dofA = this.rt(w / 2, h / 2); this.dofB = this.rt(w / 2, h / 2);
    this.dof.uniforms.uPx.value.set(1 / this.dofA.width, 1 / this.dofA.height); this.dofBase = this.dof.uniforms.uMax.value = 5 * Math.min(1.5, Math.max(0.5, Math.min(w, h) / 1080));
    if (this.dofTile) {
      const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      this.tileA = this.rt(Math.ceil(this.dofA.width / 8), Math.ceil(this.dofA.height / 8), o); this.tileB = this.rt(this.tileA.width, this.tileA.height, o);
      this.dofTile.uniforms.tCol.value = this.dofA.texture; this.dofSpread.uniforms.tCol.value = this.tileA.texture; this.dofSpread.uniforms.uPx.value.set(1 / this.tileA.width, 1 / this.tileA.height);
      this.dof.uniforms.tTile.value = this.tileB.texture; this.dofFill.uniforms.tCol.value = this.dofB.texture;
    }
    this.mips = []; let mw = w / 2, mh = h / 2;
    for (let i = 0; i < (this.q.bloom || 4); i++) { this.mips.push(this.rt(mw, mh)); mw /= 2; mh /= 2; }
    if (this.fxaa) { this.ldr = this.rt(w, h, { type: THREE.UnsignedByteType }); this.fxaa.uniforms.tCol.value = this.ldr.texture; }
    this.base.tCol.value = this.main.texture; this.base.tDepth.value = dt; this.base.uPx.value.set(1 / w, 1 / h);
    this.T?.setSize(w, h);
  }
  // The next frame starts afresh, as after a cut.
  cut() { if (this.T) this.T.reset = true; this.meterReset = true; }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  blurPass(a, b, k = 1) {
    this.blur.uniforms.tCol.value = a.texture; this.blur.uniforms.uDir.value.set(k / a.width, 0); this.pass(this.blur, b);
    this.blur.uniforms.tCol.value = b.texture; this.blur.uniforms.uDir.value.set(0, k / a.height); this.pass(this.blur, a);
  }
  render(scene, cam, sun, rayAmt, time, light, o = {}) {
    const r = this.r, T = this.T, dt = o.dt ?? 1 / 60;
    if (T) { if (T.begin(cam)) this.meterCut = true; this.base.uJ.value = T.i % 16; }
    const again = T && T.still > 0, more = T && T.still >= 0 && T.still < T.of - 1;
    if (again) r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, cam);
    if (again) r.shadowMap.autoUpdate = true;
    this.base.uNear.value = cam.near; this.base.uFar.value = cam.far;
    // read off the projection itself, which shifts aside when a panel covers part of the view
    const e = cam.projectionMatrix.elements; this.base.uTan.value.set(1 / e[0], 1 / e[5]); this.base.uShift.value.set(e[8], e[9]);
    if (this.q.ao) {
      this.ao.uniforms.uCamW.value.copy(cam.matrixWorld);
      this.pass(this.ao, this.aoA);
      const b = this.bilat.uniforms; b.tSrc.value = this.aoA.texture; b.uDir.value.set(1 / this.aoA.width, 0); this.pass(this.bilat, this.aoB);
      b.tSrc.value = this.aoB.texture; b.uDir.value.set(0, 1 / this.aoA.height); this.pass(this.bilat, this.aoA);
      this.u.tAO.value = this.aoA.texture; this.u.uAO.value = 0.85;
    } else this.u.uAO.value = 0;
    const v = this.vol.uniforms, U = this.u;
    v.uCamW.value.copy(cam.matrixWorld); v.uTime.value = time;
    if (this.mirror && U.uMirror.value > 0) {
      this.pass(this.mirror, this.mirA);
      const S = this.streak.uniforms; S.tCol.value = this.mirA.texture; S.uDir.value.set(0.6 / this.mirA.width, 0); this.pass(this.streak, this.mirB);
      S.tCol.value = this.mirB.texture; S.uDir.value.set(0, 1.6 / this.mirA.height); this.pass(this.streak, this.mirA);
      U.tMirror.value = this.mirA.texture;
    } else U.uMirror.value = 0;
    if (U.uShaft.value > 0) { this.pass(this.shafts, this.shaftA); this.blurPass(this.shaftA, this.shaftB, 1.2); U.tShaft.value = this.shaftA.texture; }
    let frame = this.main;
    if (this.u.uVol.value > 0) {
      if (this.q.vol) { const sh = light?.shadow; if (sh?.map) { v.tShadow.value = sh.map.depthTexture; v.uShadowM.value.copy(sh.matrix); } else v.uSunCol.value.setRGB(0, 0, 0); }
      this.pass(this.vol, this.volA); this.blurPass(this.volA, this.volB, 1.2); this.u.tVolL.value = this.volA.texture;
    }
    if (this.q.rays && rayAmt > 0.01) {
      this.rays.uniforms.uSun.value.copy(sun); this.rays.uniforms.uAmt.value = rayAmt; this.pass(this.rays, this.rayA); this.blurPass(this.rayA, this.rayB, 1.5);
    } else this.u.uRayCol.value.setRGB(0, 0, 0);
    this.u.tRays.value = this.rayA.texture;
    if (T) {
      this.pass(this.pre, T.src);
      const O = this.overlay;
      if (O && O.children.some(c => c.visible)) { // effects over the lit scene, fading where they meet it
        airU.tScene.value = this.base.tDepth.value; airU.uDepth.value.set(1 / this.w, 1 / this.h, cam.near, cam.far); O.fog = scene.fog;
        const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(T.src); r.render(O, cam); r.autoClear = ac;
      }
      frame = T.resolve(cam, o.movers || [], dt, o.shutter ?? 0.5);
      T.unjitter(cam);
      this.late.tCol.value = frame.texture;
    }
    if (this.meter) {
      this.meter.uniforms.tCol.value = frame.texture; this.pass(this.meter, this.mA);
      const A = this.adapt.uniforms, snap = this.meterReset || T?.still === 0;
      const k = s => (snap ? 1 : 1 - Math.exp(-dt * s * (this.meterCut ? 60 : 1)));
      A.uRate.value.set(k(3), k(1.6)); A.tPrev.value = this.eA.texture; this.pass(this.adapt, this.eB); [this.eA, this.eB] = [this.eB, this.eA];
      U.tExpo.value = this.eA.texture; this.meterReset = false; this.meterCut = false;
    }
    if (more) return;
    if (U.uSoft.value > 0.001) { // a soft copy of the whole frame, for diffusion
      const D = this.down.uniforms; D.uThr.value = 0;
      D.tCol.value = frame.texture; D.uPx.value.set(1.5 / this.w, 1.5 / this.h); this.pass(this.down, this.softA);
      D.tCol.value = this.softA.texture; D.uPx.value.set(1 / this.softA.width, 1 / this.softA.height); this.pass(this.down, this.softC);
      this.blurPass(this.softC, this.softD, 1.3); U.tSoft.value = this.softC.texture;
    }
    if (this.u.uDof.value > 0.01) {
      this.pass(this.dofPre, this.dofA); const D = this.dof.uniforms; D.tCol.value = this.dofA.texture;
      if (this.dofTile) {
        // a scene that has widened the blur itself is widened less again
        const most = Math.max(this.dofBase * R.bokehGain * (this.u.uNearDof.value > 0 ? 1 : 0.6), D.uMax.value * 1.15);
        D.uK.value = Math.min(most, 26) / D.uMax.value;
        D.uJ.value = T ? T.i % 8 : 0;
        this.dofSpread.uniforms.uReach.value = Math.min(3, Math.ceil(D.uMax.value * D.uK.value / 8));
        this.pass(this.dofTile, this.tileA); this.pass(this.dofSpread, this.tileB);
        this.pass(this.dof, this.dofB); this.pass(this.dofFill, this.dofA); this.u.tDof.value = this.dofA.texture;
      } else { this.pass(this.dof, this.dofB); this.u.tDof.value = this.dofB.texture; }
    }
    let src = frame;
    this.mips.forEach((m, i) => { this.down.uniforms.tCol.value = src.texture; this.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); this.down.uniforms.uThr.value = i ? 0 : 1.1 / this.u.uExp.value; this.pass(this.down, m); src = m; });
    const ac = r.autoClear; r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.up.uniforms.tCol.value = m.texture; this.up.uniforms.uPx.value.set(1 / m.width, 1 / m.height); this.pass(this.up, this.mips[i - 1]); }
    r.autoClear = ac;
    this.u.tBloom.value = this.mips[0].texture; this.u.tHalo.value = this.mips[Math.min(1, this.mips.length - 1)].texture; this.u.uTime.value = time;
    if (this.fxaa) { this.pass(this.comp, this.ldr); this.pass(this.fxaa, null); } else this.pass(this.comp, null);
  }
}
