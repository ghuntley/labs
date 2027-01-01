// WebGL2 renderer: static chunks, instanced parts, sun shadows, sky, water, particles.
import { STRIDE } from './mesh.js';

export const INST = 16; // 3x4 matrix + rgba

// ---------- mat4 (column major)
export const m4 = () => new Float32Array(16);
export function persp(o, fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2); o.fill(0); o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; }
export function ortho(o, l, r, b, t, n, f) { o.fill(0); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n); o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1; return o; }
export function mul4(o, a, b) {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3];
  return o;
}
export function lookAt(o, ex, ey, ez, tx, ty, tz, ux = 0, uy = 1, uz = 0) {
  let zx = ex - tx, zy = ey - ty, zz = ez - tz; let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0; o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0; o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
  o[12] = -(xx * ex + xy * ey + xz * ez); o[13] = -(yx * ex + yy * ey + yz * ez); o[14] = -(zx * ex + zy * ey + zz * ez); o[15] = 1;
  return o;
}
export function invert4(o, m) {
  const inv = new Float32Array(16);
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
  let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  det = det ? 1 / det : 0;
  for (let i = 0; i < 16; i++) o[i] = inv[i] * det;
  return o;
}

const COMMON = `
uniform vec3 uSun, uSunCol, uSkyCol, uGndCol, uFogCol, uFogSun, uEye;
uniform vec4 uFog; // density, height falloff, base, max
uniform float uTime, uExposure;
uniform vec4 uGrade; // saturation, flash, hurt, desat
vec3 fogColor(vec3 rd){ float s = max(dot(rd, uSun), 0.0); return mix(uFogCol, uFogSun, pow(s, 6.0)); }
vec3 applyFog(vec3 c, vec3 wp){
  vec3 d = wp - uEye; float L = length(d); vec3 rd = d / max(L, 1e-3);
  float h = max(0.0, (wp.y + uEye.y) * 0.5 - uFog.z);
  float f = 1.0 - exp(-L * uFog.x * exp(-h * uFog.y));
  return mix(c, fogColor(rd), min(f, uFog.w));
}
vec3 finish(vec3 c){
  c *= uExposure;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uGrade.x * (1.0 - uGrade.w));
  c = mix(c, vec3(1.0, 0.95, 0.85), uGrade.y);
  return c;
}`;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol; layout(location=3) in vec2 aExt;
#ifdef INST
layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2; layout(location=7) in vec4 iC;
#endif
uniform mat4 uVP, uLVP; uniform float uTime, uSway;
out vec3 vW, vN, vC; out vec4 vL; out vec2 vE;
void main(){
  vec3 p = aPos, n = aNrm, c = aCol; float fl = 0.0;
#ifdef INST
  vec4 h = vec4(aPos, 1.0);
  p = vec3(dot(i0, h), dot(i1, h), dot(i2, h));
  n = vec3(dot(i0.xyz, aNrm), dot(i1.xyz, aNrm), dot(i2.xyz, aNrm));
  c = mix(aCol, aCol * iC.rgb, aExt.x); fl = iC.a;
#else
  if (uSway > 0.0 && aExt.x > 0.0) { float ph = uTime * 1.7 + p.x * 0.21 + p.z * 0.17; p.x += sin(ph) * aExt.x * uSway; p.z += cos(ph * 0.8) * aExt.x * uSway * 0.6; }
#endif
  vW = p; vN = n; vC = c; vE = vec2(aExt.y, fl);
  vL = uLVP * vec4(p + normalize(n + 1e-5) * 0.06, 1.0);
  gl_Position = uVP * vec4(p, 1.0);
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW, vN, vC; in vec4 vL; in vec2 vE;
uniform sampler2DShadow uShadow; uniform float uShadowOn, uTexel, uUpLit;
uniform vec4 uPL[4]; uniform vec3 uPLc[4];
#ifdef TERRAIN
uniform sampler2D uGround; uniform vec4 uGroundXf;
#endif
${COMMON}
out vec4 o;
float shadow(){
  if (uShadowOn < 0.5) return 1.0;
  vec3 s = vL.xyz / vL.w * 0.5 + 0.5;
  if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  s.z -= 0.0012;
  float t = uTexel * 0.9;
  float v = texture(uShadow, s + vec3(-t, -t, 0.0)) + texture(uShadow, s + vec3(t, -t, 0.0)) + texture(uShadow, s + vec3(-t, t, 0.0)) + texture(uShadow, s + vec3(t, t, 0.0));
  v *= 0.25;
  vec2 e = abs(s.xy - 0.5) * 2.0;
  return mix(v, 1.0, smoothstep(0.8, 1.0, max(e.x, e.y)));
}
void main(){
  vec3 n = normalize(vN);
  if (!gl_FrontFacing && uUpLit < 0.5) n = -n;
  float nl = max(dot(n, uSun), 0.0);
  float sh = nl > 0.0 ? shadow() : 0.0;
  vec3 amb = mix(uGndCol, uSkyCol, n.y * 0.5 + 0.5);
  vec3 alb = vC;
#ifdef TERRAIN
  alb *= pow(texture(uGround, (vW.xz - uGroundXf.xy) * uGroundXf.zw).rgb, vec3(2.2));
#endif
  vec3 c = alb * (amb + uSunCol * nl * sh);
  for (int i = 0; i < 4; i++) {
    if (uPL[i].w <= 0.0) continue;
    vec3 d = uPL[i].xyz - vW; float L = length(d); float a = max(0.0, 1.0 - L / uPL[i].w);
    c += alb * uPLc[i] * a * a * (0.35 + 0.65 * max(dot(n, d / max(L, 1e-3)), 0.0));
  }
#ifdef INST
  vec3 vd = normalize(uEye - vW);
  float rim = pow(1.0 - max(dot(n, vd), 0.0), 3.0);
  c += rim * uSkyCol * 0.35 * (0.4 + vC);
#endif
  c = mix(c, vC * (1.0 + vE.x), min(vE.x, 1.0));
  if (vE.y > 0.0) c = mix(c, vec3(2.2, 2.0, 1.8), vE.y); else if (vE.y < 0.0) c *= 1.0 + vE.y;
  o = vec4(finish(applyFog(c, vW)), 1.0);
}`;
const DVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
#ifdef INST
layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2;
#endif
uniform mat4 uVP;
void main(){
  vec4 h = vec4(aPos, 1.0);
#ifdef INST
  h = vec4(dot(i0, h), dot(i1, h), dot(i2, h), 1.0);
#endif
  gl_Position = uVP * h;
}`;
const DFS = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }`;

const SKYVS = `#version 300 es
out vec2 vP; void main(){ vP = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; gl_Position = vec4(vP, 1.0, 1.0); }`;
const SKYFS = `#version 300 es
precision highp float; in vec2 vP; uniform mat4 uInv; uniform vec3 uZenith;
${COMMON}
out vec4 o;
void main(){
  vec4 w = uInv * vec4(vP, 1.0, 1.0); vec3 rd = normalize(w.xyz / w.w - uEye);
  float y = max(rd.y, 0.0);
  vec3 c = mix(fogColor(rd), uZenith, pow(smoothstep(0.0, 0.75, y), 0.6));
  float s = max(dot(rd, uSun), 0.0);
  c += uSunCol * (pow(s, 48.0) * 0.12 + pow(s, 400.0) * 0.4);
  c += uSunCol * smoothstep(0.9993, 0.9996, s) * 4.0;
  o = vec4(finish(c), 1.0);
}`;

const WVS = `#version 300 es
precision highp float; layout(location=0) in vec3 aPos; layout(location=2) in vec3 aCol;
uniform mat4 uVP; uniform float uTime; out vec3 vW; out float vD;
void main(){ vec3 p = aPos; p.y += sin(p.x * 0.7 + uTime * 1.3) * 0.04 + cos(p.z * 0.5 + uTime * 1.1) * 0.04; vW = p; vD = aCol.r; gl_Position = uVP * vec4(p, 1.0); }`;
const WFS = `#version 300 es
precision highp float; in vec3 vW; in float vD; uniform vec3 uZenith;
${COMMON}
out vec4 o;
void main(){
  vec3 p = vW; p.z -= uTime * 1.2;
  float w1 = sin(p.x * 1.3 + p.z * 0.9 + uTime), w2 = sin(p.z * 1.7 - p.x * 0.6 - uTime * 0.7), w3 = sin((p.x + p.z) * 3.1 + uTime * 2.0);
  vec3 n = normalize(vec3(w1 * 0.06 + w3 * 0.03, 1.0, w2 * 0.06 + w3 * 0.02));
  vec3 vd = normalize(uEye - vW);
  float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, vd), 0.0), 5.0);
  vec3 rf = reflect(-vd, n); rf.y = abs(rf.y);
  vec3 sky = mix(fogColor(rf), uZenith, pow(smoothstep(0.0, 0.75, rf.y), 0.6));
  vec3 body = mix(vec3(0.10, 0.32, 0.30), vec3(0.03, 0.13, 0.20), smoothstep(0.0, 1.2, vD)) * (uSkyCol + uSunCol * 0.25);
  vec3 c = mix(body, sky, clamp(fr * 1.3, 0.0, 0.85));
  c += uSunCol * pow(max(dot(rf, uSun), 0.0), 220.0) * 3.0;
  float foam = smoothstep(0.28, 0.05, vD + w3 * 0.06 + w1 * 0.05);
  c = mix(c, vec3(0.9) * (uSkyCol + uSunCol * 0.3), foam * 0.7);
  o = vec4(finish(applyFog(c, vW)), mix(0.72, 0.94, smoothstep(0.0, 1.0, vD)));
}`;

// billboards: per instance pos3 size, col4, (rot, kind, stretch axis packed)
const PVS = `#version 300 es
precision highp float;
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec4 aX; layout(location=3) in vec4 aV;
uniform mat4 uVP; uniform vec3 uRight, uUp, uEye;
out vec2 vU; out vec4 vC; out vec2 vK; out vec3 vW;
void main(){
  vec2 q = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2.0 - 1.0;
  vU = q; vC = aC; vK = aX.yz;
  vec3 p;
  if (aX.y > 2.5 && aX.y < 3.5) { // streak along aV
    vec3 ax = aV.xyz; vec3 toE = normalize(uEye - aP.xyz); vec3 sd = normalize(cross(ax, toE) + 1e-5);
    p = aP.xyz + ax * q.y + sd * q.x * aP.w;
  } else if (aX.y > 3.5 && aX.y < 5.5) { // flat on ground
    float c = cos(aX.x), s = sin(aX.x); vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    p = aP.xyz + vec3(r.x, 0.0, r.y) * aP.w;
  } else {
    float c = cos(aX.x), s = sin(aX.x); vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    p = aP.xyz + (uRight * r.x + uUp * r.y) * aP.w;
  }
  vW = p; gl_Position = uVP * vec4(p, 1.0);
}`;
const PFS = `#version 300 es
precision highp float; in vec2 vU; in vec4 vC; in vec2 vK; in vec3 vW; uniform float uAdd;
${COMMON}
out vec4 o;
void main(){
  float r = length(vU), a;
  float k = vK.x;
  if (k < 0.5) { // faceted puff
    float an = atan(vU.y, vU.x); float seg = 6.2831 / 7.0; float poly = cos(3.14159 / 7.0) / cos(mod(an, seg) - seg * 0.5);
    a = smoothstep(poly, poly * 0.55, r);
  } else if (k < 1.5) a = pow(max(0.0, 1.0 - r), 2.0);           // glow
  else if (k < 2.5) { a = smoothstep(1.0, 0.3, r); }              // soft
  else if (k < 3.5) a = (1.0 - abs(vU.x)) * smoothstep(1.0, 0.2, abs(vU.y)); // streak
  else if (k < 4.5) a = smoothstep(0.12, 0.0, abs(r - 0.86)) + smoothstep(1.0, 0.0, r) * 0.18 * vK.y; // ring
  else if (k > 5.5) { // fire: ragged, faceted
    float an = atan(vU.y, vU.x); float e = 0.78 + 0.14 * sin(an * 5.0) + 0.08 * sin(an * 3.0 + 1.0);
    a = smoothstep(e, e * 0.6, r);
  }
  else a = smoothstep(1.0, 0.35, r) ;                              // scorch / blob shadow
  a *= vC.a; if (a < 0.004) discard;
  vec3 c = vC.rgb;
  if (k > 5.5) c = mix(c * vec3(1.4, 2.0, 2.0) + vec3(0.3, 0.15, 0.02), c, smoothstep(0.05, 0.5, r));
  if (k < 0.5) c *= 0.82 + 0.3 * clamp(vU.y * 0.6 - vU.x * 0.3 + 0.5, 0.0, 1.0);
  if (uAdd > 0.5) { float L = length(vW - uEye); o = vec4(finish(c) * a * exp(-L * uFog.x * 0.7), 1.0); }
  else o = vec4(finish(applyFog(c, vW)), a);
}`;

function compile(gl, vs, fs, defs = '') {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src.replace('#version 300 es', '#version 300 es\n' + defs));
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name); }
  return { p, u };
}

export const QUALITY = {
  min: { scale: 0.35, shadow: 0, aa: false, far: 260, detail: 0, parts: 0.3, maxPx: 3e5 },
  low: { scale: 0.7, shadow: 0, aa: false, far: 420, detail: 1, parts: 0.5, maxPx: 9e5 },
  medium: { scale: 1, shadow: 1024, aa: false, far: 700, detail: 2, parts: 0.8, maxPx: 1.6e6 },
  high: { scale: 1, shadow: 2048, aa: true, far: 900, detail: 3, parts: 1, maxPx: 4.2e6 },
};

export class Renderer {
  constructor(canvas, quality = 'medium') {
    this.canvas = canvas; this.qname = quality; this.q = QUALITY[quality] || QUALITY.medium;
    const gl = canvas.getContext('webgl2', { antialias: this.q.aa, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!canvas.dataset.keep });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.pS = compile(gl, VS, FS); this.pT = compile(gl, VS, FS, '#define TERRAIN'); this.pI = compile(gl, VS, FS, '#define INST');
    this.dS = compile(gl, DVS, DFS); this.dI = compile(gl, DVS, DFS, '#define INST');
    this.pSky = compile(gl, SKYVS, SKYFS); this.pW = compile(gl, WVS, WFS); this.pP = compile(gl, PVS, PFS);
    this.empty = gl.createVertexArray();
    this.statics = []; this.batches = []; this.vm = [];
    this.view = m4(); this.proj = m4(); this.vp = m4(); this.inv = m4(); this.lvp = m4(); this.lv = m4(); this.lp = m4(); this.vmVP = m4(); this.vmP = m4();
    this.planes = new Float32Array(24);
    this.eye = [0, 0, 0]; this.dyn = 1;
    this.env = { sun: norm3([-0.5, 0.56, 0.42]), sunCol: [2.7, 2.2, 1.65], sky: [0.3, 0.38, 0.52], gnd: [0.17, 0.14, 0.11], fog: [0.5, 0.6, 0.74], fogSun: [1.1, 0.82, 0.55], zenith: [0.07, 0.2, 0.55], fogP: [0.0019, 0.01, 0, 0.9], exposure: 0.82, sat: 1.05 };
    this.grade = [1, 0, 0, 0]; this.lights = []; this.time = 0; this.shadowR = 60;
    this.pl = new Float32Array(16); this.plc = new Float32Array(12);
    this.setupShadow();
    this.alpha = this.particles(3000); this.add = this.particles(2000);
    this.stats = { draws: 0, tris: 0 };
  }
  setupShadow() {
    const gl = this.gl, S = this.q.shadow || 1;
    this.shadowTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, S, S);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  resize(w, h, dpr = 1) {
    let s = Math.min(dpr, 2) * this.q.scale * this.dyn;
    const px = w * h * s * s; if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    const W = Math.max(1, Math.round(w * s)), H = Math.max(1, Math.round(h * s));
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    this.cw = w; this.ch = h;
  }
  vao(data, usage) {
    const gl = this.gl, vao = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
    const B = STRIDE * 4;
    [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 2, 9]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, B, o * 4); });
    return { vao, buf, n: data.length / STRIDE };
  }
  // Static chunk with a bounding sphere for culling.
  addStatic(data, o = {}) {
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < data.length; i += STRIDE) { const x = data[i], y = data[i + 1], z = data[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const m = { ...this.vao(data, o.dynamic ? this.gl.DYNAMIC_DRAW : 0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, cz: (z0 + z1) / 2, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, cast: true, far: 1e9, sway: 0, ...o };
    this.statics.push(m); return m;
  }
  update(m, data, first, count) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferSubData(gl.ARRAY_BUFFER, first * STRIDE * 4, data, first * STRIDE, count * STRIDE); }
  // One scratch buffer for loose geometry rebuilt each frame.
  setLoose(data, n) {
    const gl = this.gl;
    if (!this.loose) { this.loose = this.addStatic(new Float32Array(data.length), { dynamic: true, always: true, r: 1e4 }); this.looseCap = data.length; }
    if (data.length > this.looseCap) { gl.bindBuffer(gl.ARRAY_BUFFER, this.loose.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); this.looseCap = data.length; }
    else if (n) this.update(this.loose, data, 0, n);
    this.loose.n = n; this.loose.hide = !n;
  }
  setWater(data) { this.water = this.vao(data); }
  setGround(w, h, px, xf) {
    const gl = this.gl; this.groundTex = gl.createTexture(); this.groundXf = xf;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.groundTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    gl.activeTexture(gl.TEXTURE0);
  }

  batch(data, cap = 64, o = {}) {
    const gl = this.gl, b = { ...this.vao(data), cap, count: 0, inst: new Float32Array(cap * INST), ibuf: gl.createBuffer(), cast: true, ...o };
    gl.bindBuffer(gl.ARRAY_BUFFER, b.ibuf); gl.bufferData(gl.ARRAY_BUFFER, b.inst.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, INST * 4, i * 16); gl.vertexAttribDivisor(4 + i, 1); }
    gl.bindVertexArray(null);
    b.put = (m, r = 1, g = 1, bl = 1, f = 0) => {
      if (b.count >= b.cap) { b.cap *= 2; const n = new Float32Array(b.cap * INST); n.set(b.inst); b.inst = n; b.grown = true; }
      const a = b.inst, k = b.count++ * INST;
      for (let i = 0; i < 12; i++) a[k + i] = m[i];
      a[k + 12] = r; a[k + 13] = g; a[k + 14] = bl; a[k + 15] = f;
    };
    (o.vm ? this.vm : this.batches).push(b);
    return b;
  }
  particles(cap) {
    const gl = this.gl, s = { cap, n: 0, d: new Float32Array(cap * 16), vao: gl.createVertexArray(), buf: gl.createBuffer() };
    gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferData(gl.ARRAY_BUFFER, s.d.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    s.put = (x, y, z, size, r, g, b, a, kind = 0, rot = 0, k2 = 0, vx = 0, vy = 0, vz = 0) => {
      if (s.n >= s.cap) return; const d = s.d, o = s.n++ * 16;
      d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a;
      d[o + 8] = rot; d[o + 9] = kind; d[o + 10] = k2; d[o + 11] = 0; d[o + 12] = vx; d[o + 13] = vy; d[o + 14] = vz; d[o + 15] = 0;
    };
    return s;
  }

  // cam: {x,y,z,yaw,pitch,roll,fov}
  camera(c) {
    const cp = Math.cos(c.pitch), f = [-Math.sin(c.yaw) * cp, Math.sin(c.pitch), -Math.cos(c.yaw) * cp];
    const r = [Math.cos(c.yaw), 0, -Math.sin(c.yaw)];
    let u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    if (c.roll) { const cs = Math.cos(c.roll), sn = Math.sin(c.roll); u = [u[0] * cs + r[0] * sn, u[1] * cs + r[1] * sn, u[2] * cs + r[2] * sn]; }
    this.eye = [c.x, c.y, c.z]; this.fwd = f;
    lookAt(this.view, c.x, c.y, c.z, c.x + f[0], c.y + f[1], c.z + f[2], u[0], u[1], u[2]);
    const asp = this.canvas.width / this.canvas.height;
    persp(this.proj, c.fov * Math.PI / 180, asp, c.near || 0.12, 2400);
    mul4(this.vp, this.proj, this.view); invert4(this.inv, this.vp);
    persp(this.vmP, (c.vmFov || (asp < 1.3 ? Math.min(88, 55 + (1.3 - asp) * 40) : 55)) * Math.PI / 180, asp, 0.02, 20); mul4(this.vmVP, this.vmP, this.view);
    const m = this.vp, P = this.planes;
    for (let i = 0; i < 6; i++) {
      const a = i >> 1, s = i & 1 ? -1 : 1;
      let x = m[3] + s * m[a], y = m[7] + s * m[4 + a], z = m[11] + s * m[8 + a], w = m[15] + s * m[12 + a]; const l = Math.hypot(x, y, z);
      P[i * 4] = x / l; P[i * 4 + 1] = y / l; P[i * 4 + 2] = z / l; P[i * 4 + 3] = w / l;
    }
  }
  visible(x, y, z, r) { const P = this.planes; for (let i = 0; i < 20; i += 4) if (P[i] * x + P[i + 1] * y + P[i + 2] * z + P[i + 3] < -r) return false; return true; }
  // world -> css pixels; out[2] > 0 when in front
  project(x, y, z, out) {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const iw = 1 / (Math.abs(w) < 1e-5 ? 1e-5 : w);
    out[0] = (cx * iw * 0.5 + 0.5) * this.cw; out[1] = (0.5 - cy * iw * 0.5) * this.ch; out[2] = w;
    return out;
  }
  begin() { for (const b of this.batches) b.count = 0; for (const b of this.vm) b.count = 0; this.alpha.n = this.add.n = 0; this.lights.length = 0; }

  common(pr) {
    const gl = this.gl, u = pr.u, e = this.env;
    gl.useProgram(pr.p);
    if (u.uSun) gl.uniform3fv(u.uSun, e.sun); if (u.uSunCol) gl.uniform3fv(u.uSunCol, e.sunCol);
    if (u.uSkyCol) gl.uniform3fv(u.uSkyCol, e.sky); if (u.uGndCol) gl.uniform3fv(u.uGndCol, e.gnd);
    if (u.uFogCol) gl.uniform3fv(u.uFogCol, e.fog); if (u.uFogSun) gl.uniform3fv(u.uFogSun, e.fogSun);
    if (u.uZenith) gl.uniform3fv(u.uZenith, e.zenith);
    if (u.uEye) gl.uniform3fv(u.uEye, this.eye); if (u.uFog) gl.uniform4fv(u.uFog, e.fogP);
    if (u.uTime) gl.uniform1f(u.uTime, this.time); if (u.uExposure) gl.uniform1f(u.uExposure, e.exposure);
    if (u.uGrade) gl.uniform4f(u.uGrade, e.sat * this.grade[0], this.grade[1], this.grade[2], this.grade[3]);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, this.vp);
    if (u.uLVP) gl.uniformMatrix4fv(u.uLVP, false, this.lvp);
    if (u.uShadow) gl.uniform1i(u.uShadow, 0);
    if (u.uShadowOn) gl.uniform1f(u.uShadowOn, this.q.shadow ? 1 : 0);
    if (u.uTexel) gl.uniform1f(u.uTexel, 1 / (this.q.shadow || 1));
    if (u.uPL) { gl.uniform4fv(u.uPL, this.pl); gl.uniform3fv(u.uPLc, this.plc); }
  }
  upload(list) {
    const gl = this.gl;
    for (const b of list) if (b.count) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b.ibuf);
      if (b.grown) { gl.bufferData(gl.ARRAY_BUFFER, b.inst.byteLength, gl.DYNAMIC_DRAW); b.grown = false; }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.inst, 0, b.count * INST);
    }
  }
  drawBatches(list, shadow) {
    const gl = this.gl;
    for (const b of list) if (b.count && (!shadow || b.cast)) { gl.bindVertexArray(b.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, b.n, b.count); this.stats.draws++; this.stats.tris += b.n / 3 * b.count; }
  }
  render() {
    const gl = this.gl, e = this.env, [ex, ey, ez] = this.eye;
    this.stats.draws = this.stats.tris = 0;
    this.upload(this.batches); this.upload(this.vm);
    this.pl.fill(0);
    this.lights.slice(0, 4).forEach((l, i) => { this.pl.set([l[0], l[1], l[2], l[3]], i * 4); this.plc.set([l[4], l[5], l[6]], i * 3); });
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);

    if (this.q.shadow) {
      const R = this.shadowR, S = this.q.shadow;
      // centre ahead of the eye, snapped to texels in light space
      let cx = ex + this.fwd[0] * R * 0.6, cy = Math.max(0, ey - 2), cz = ez + this.fwd[2] * R * 0.6;
      lookAt(this.lv, e.sun[0] * 200, e.sun[1] * 200, e.sun[2] * 200, 0, 0, 0);
      const L = this.lv, lx = L[0] * cx + L[4] * cy + L[8] * cz, ly = L[1] * cx + L[5] * cy + L[9] * cz, lz = L[2] * cx + L[6] * cy + L[10] * cz + L[14];
      const tx = 2 * R / S, sx = Math.round(lx / tx) * tx, sy = Math.round(ly / tx) * tx;
      ortho(this.lp, sx - R, sx + R, sy - R, sy + R, -lz - 150, -lz + 150);
      mul4(this.lvp, this.lp, this.lv);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB); gl.viewport(0, 0, S, S); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.dS.p); gl.uniformMatrix4fv(this.dS.u.uVP, false, this.lvp);
      for (const m of this.statics) if (m.cast && !m.hide && Math.hypot(m.cx - cx, m.cz - cz) < R * 1.3 + m.r) { gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); }
      gl.useProgram(this.dI.p); gl.uniformMatrix4fv(this.dI.u.uVP, false, this.lvp);
      this.drawBatches(this.batches, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    this.common(this.pI); this.drawBatches(this.batches, false);
    if (this.groundTex) {
      this.common(this.pT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.groundTex); gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(this.pT.u.uGround, 1); gl.uniform4fv(this.pT.u.uGroundXf, this.groundXf);
      for (const m of this.statics) if (m.terrain && this.visible(m.cx, m.cy, m.cz, m.r)) { gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n); this.stats.draws++; this.stats.tris += m.n / 3; }
    }
    this.common(this.pS);
    let sway = -1;
    for (const m of this.statics) {
      if (m.hide || m.terrain) continue;
      const d = Math.hypot(m.cx - ex, m.cy - ey, m.cz - ez) - m.r;
      if (d > Math.min(m.far, m.always ? 1e9 : this.q.far) || !this.visible(m.cx, m.cy, m.cz, m.r)) continue;
      if (m.sway !== sway) { sway = m.sway; gl.uniform1f(this.pS.u.uSway, sway); }
      if (m.two) { gl.disable(gl.CULL_FACE); gl.uniform1f(this.pS.u.uUpLit, 1); }
      gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.n);
      if (m.two) { gl.enable(gl.CULL_FACE); gl.uniform1f(this.pS.u.uUpLit, 0); }
      this.stats.draws++; this.stats.tris += m.n / 3;
    }
    gl.disable(gl.CULL_FACE);
    // sky behind everything
    gl.depthMask(false);
    this.common(this.pSky); gl.uniformMatrix4fv(this.pSky.u.uInv, false, this.inv);
    gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (this.water) { this.common(this.pW); gl.bindVertexArray(this.water.vao); gl.drawArrays(gl.TRIANGLES, 0, this.water.n); }
    this.common(this.pP);
    const v = this.view;
    gl.uniform3f(this.pP.u.uRight, v[0], v[4], v[8]); gl.uniform3f(this.pP.u.uUp, v[1], v[5], v[9]);
    for (const [s, add] of [[this.alpha, 0], [this.add, 1]]) {
      if (!s.n) continue;
      gl.uniform1f(this.pP.u.uAdd, add);
      if (add) gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.d, 0, s.n * 16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.n);
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
    if (this.vm.some(b => b.count)) {
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE);
      this.common(this.pI); gl.uniformMatrix4fv(this.pI.u.uVP, false, this.vmVP);
      this.drawBatches(this.vm, false);
      gl.disable(gl.CULL_FACE);
    }
    gl.bindVertexArray(null);
  }
}
export function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
