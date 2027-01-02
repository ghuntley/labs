// WebGL context and the post-processing chain: ambient occlusion, contact shadows and bounced light,
// volumetric light, depth of field, bloom and ACES tone mapping.
import * as THREE from './three.js';
import { QUALITY } from '../../core/quality.js';
export { QUALITY };

export function pickQuality(gl) {
  let name = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'min';
  if (mobile) return (navigator.deviceMemory || 8) <= 2 ? 'min' : 'low';
  if (/Intel(?!.*Arc)|Mali|Adreno|PowerVR/i.test(name)) return 'medium';
  return 'high';
}

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = `uniform sampler2D tDepth; uniform vec2 uNF; float lin(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }`;

const PRE = `uniform sampler2D tSrc; uniform vec2 uPx; uniform float uThr; varying vec2 vUv;
void main(){ vec3 c = vec3(0.0); float wsum = 0.0;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0) * uPx; vec3 s = texture2D(tSrc, vUv + o).rgb; s = (s.r >= 0.0 && s.g >= 0.0 && s.b >= 0.0) ? min(s, vec3(40.0)) : vec3(0.0); float w = 1.0 / (1.0 + dot(s, vec3(0.3, 0.6, 0.1)) * 0.25); c += s * w; wsum += w; }
  c /= wsum; float l = max(c.r, max(c.g, c.b)); float k = clamp(l - uThr + 0.5, 0.0, 1.0); k = max(k * k * 0.5, l - uThr) / max(l, 1e-4);
  gl_FragColor = vec4(c * k, 1.0); }`;
const DOWN = `uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
void main(){ vec3 c = texture2D(tSrc, vUv).rgb * 4.0; c += texture2D(tSrc, vUv + uPx * vec2(-1, -1)).rgb + texture2D(tSrc, vUv + uPx * vec2(1, -1)).rgb + texture2D(tSrc, vUv + uPx * vec2(-1, 1)).rgb + texture2D(tSrc, vUv + uPx * vec2(1, 1)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`;
const UP = `uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
void main(){ vec3 c = vec3(0.0); c += texture2D(tSrc, vUv + uPx * vec2(-2, 0)).rgb + texture2D(tSrc, vUv + uPx * vec2(2, 0)).rgb + texture2D(tSrc, vUv + uPx * vec2(0, -2)).rgb + texture2D(tSrc, vUv + uPx * vec2(0, 2)).rgb;
  c += 2.0 * (texture2D(tSrc, vUv + uPx * vec2(-1, -1)).rgb + texture2D(tSrc, vUv + uPx * vec2(1, -1)).rgb + texture2D(tSrc, vUv + uPx * vec2(-1, 1)).rgb + texture2D(tSrc, vUv + uPx * vec2(1, 1)).rgb); gl_FragColor = vec4(c / 12.0, 1.0); }`;

// uP: projection scale (x, y) and offset (z, w), so framed views reconstruct correctly.
const VIEW = `${DEPTH} uniform vec4 uP;
vec3 vp(vec2 uv){ float z = lin(uv); return vec3((uv * 2.0 - 1.0 + uP.zw) / uP.xy * z, -z); }
vec2 toUv(vec3 p){ return ((p.xy / -p.z) * uP.xy - uP.zw) * 0.5 + 0.5; }
float ign(vec2 f){ return fract(52.9829189 * fract(dot(f, vec2(0.06711056, 0.00583715)))); }
vec3 nrm(vec2 uv, vec3 p, vec2 px){
  vec3 r = vp(uv + vec2(px.x, 0.0)) - p, l = p - vp(uv - vec2(px.x, 0.0)), u = vp(uv + vec2(0.0, px.y)) - p, d = p - vp(uv - vec2(0.0, px.y));
  return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
}`;

// rgb: light bounced from nearby surfaces. a: visibility after occlusion and contact shadow.
const LIGHT = (q) => `${VIEW} uniform sampler2D tSrc; uniform vec2 uPx; uniform vec3 uL; uniform vec4 uK; varying vec2 vUv;
void main(){
  vec3 p = vp(vUv); float z = -p.z;
  if (z > 150.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 n = nrm(vUv, p, uPx);
  float j = ign(gl_FragCoord.xy), a0 = j * 6.2832;
  float rad = uK.x * clamp(z * 0.12, 0.6, 4.0); vec2 sr = rad / z * uP.xy * 0.5;
  float occ = 0.0; vec3 gi = vec3(0.0);
  for (int i = 0; i < ${q.ao}; i++) {
    float f = (float(i) + 0.5 + (j - 0.5) * 0.8) / ${q.ao}.0; float t = a0 + float(i) * 2.39996;
    vec2 uv = vUv + vec2(cos(t), sin(t)) * sr * (f * f * 0.85 + 0.08);
    vec3 v = vp(uv) - p; float d2 = dot(v, v) + 1e-5; float cs = dot(n, v) * inversesqrt(d2);
    float fall = clamp(1.0 - d2 / (rad * rad * 2.0), 0.0, 1.0);
    float w = max(cs - 0.1, 0.0) * fall; occ += w;
    ${q.bounce ? 'gi += min(texture2D(tSrc, uv).rgb, vec3(6.0)) * w;' : ''}
  }
  occ /= ${q.ao}.0; gi /= ${q.ao}.0;
  float ao = clamp(1.0 - occ * 2.4, 0.0, 1.0);
  float sh = 1.0;
  ${q.contact ? `if (uK.y > 0.0 && dot(n, uL) > 0.05 && z < 40.0) {
    float len = uK.z * clamp(z * 0.15, 0.5, 3.0), st = len / ${q.contact}.0; vec3 s = p + n * (0.01 + z * 0.002) + uL * st * j;
    for (int i = 0; i < ${q.contact}; i++) {
      s += uL * st; vec2 uv = toUv(s); float dz = -s.z - lin(uv);
      if (dz > 0.004 * z * 0.2 + 0.003 && dz < len * 0.6) { sh = 1.0 - uK.y * (1.0 - float(i) / ${q.contact}.0 * 0.6); break; }
    }
    sh = mix(sh, 1.0, smoothstep(25.0, 40.0, z));
  }` : ''}
  gl_FragColor = vec4(gi * 3.0, ao * sh);
}`;
const BLUR = `${DEPTH} uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main(){ float z = lin(vUv); vec4 acc = texture2D(tSrc, vUv); float ws = 1.0;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 uv = vUv + uDir * float(i) * 1.25; float w = exp(-float(i * i) / 8.0) * max(0.0, 1.0 - abs(lin(uv) - z) / (z * 0.06)); acc += texture2D(tSrc, uv) * w; ws += w; }
  gl_FragColor = acc / ws; }`;

// Single scattering in dusty air, shadowed by the key light's shadow map, plus glow around lamps.
const VOL = (n) => `${VIEW} uniform sampler2D tShadow, tNoise; uniform mat4 uCam, uShadowM; uniform vec3 uSunW, uSunC; uniform vec4 uV, uBox; uniform vec4 uLP[4]; uniform vec3 uLC[4]; uniform float uTime; varying vec2 vUv;
float lit(vec3 w){ vec4 s = uShadowM * vec4(w, 1.0); s.xyz /= s.w; vec2 e = abs(s.xy - 0.5) * 2.0; float edge = smoothstep(0.6, 1.0, max(e.x, e.y)); if (edge >= 1.0 || s.z > 1.0) return uBox.w;
  return mix(step(s.z - 0.001, dot(texture2D(tShadow, s.xy), vec4(255.0 / 256.0) / vec4(1.0, 256.0, 65536.0, 16777216.0) * vec4(1.0, 1.0, 1.0, 256.0 / 255.0))), uBox.w, edge); }
void main(){
  vec3 p = vp(vUv); float z = length(p); vec3 dv = p / z; vec3 ro = uCam[3].xyz, rd = mat3(uCam) * dv;
  float far = min(z, uV.y), t0 = 0.0;
  if (uBox.x > 0.0) { // keep to the inside of the room
    vec3 inv = 1.0 / (rd + 1e-5); vec3 a = (vec3(-uBox.x, 0.0, -uBox.z) - ro) * inv, b = (uBox.xyz - ro) * inv; vec3 lo = min(a, b), hi = max(a, b);
    t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)); far = min(far, min(hi.x, min(hi.y, hi.z)));
  }
  vec3 acc = vec3(0.0);
  if (far > t0 && uV.x > 0.0) {
    float st = (far - t0) / ${n}.0, t = t0 + st * ign(gl_FragCoord.xy), sum = 0.0;
    for (int i = 0; i < ${n}; i++) {
      vec3 w = ro + rd * t;
      float dens = exp(-max(w.y - uV.w, 0.0) * uV.z);
      dens *= 0.55 + 0.9 * texture2D(tNoise, w.xz * 0.045 + w.y * 0.03 + vec2(uTime * 0.01, 0.0)).r;
      sum += lit(w) * dens; t += st;
    }
    float g = 0.6, mu = dot(rd, uSunW);
    float ph = min((1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5), 6.0) * 0.2 + 0.1;
    acc = uSunC * sum * st * uV.x * ph;
  }
  for (int i = 0; i < 4; i++) { // closed-form in-scattering of a point light along the ray
    if (uLP[i].w <= 0.0) continue;
    vec3 q = ro - uLP[i].xyz; float b = dot(rd, q), h = sqrt(max(dot(q, q) - b * b, 0.16));
    float I = (atan((min(z, 60.0) + b) / h) - atan(b / h)) / h;
    acc += uLC[i] * I * uLP[i].w;
  }
  gl_FragColor = vec4(min(acc, vec3(8.0)), 1.0);
}`;

const COMPOSE = `${DEPTH} uniform sampler2D tSrc, tLight, tVol; uniform vec2 uLPx, uVPx; uniform vec3 uK; varying vec2 vUv;
vec4 up(sampler2D t, vec2 px, float z){ vec4 acc = vec4(0.0); float ws = 1e-4;
  for (int i = 0; i < 4; i++) { vec2 uv = vUv + px * vec2(i < 2 ? -0.5 : 0.5, i == 0 || i == 2 ? -0.5 : 0.5) * 1.5; float w = 1.0 / (0.02 + abs(lin(uv) - z) / z); acc += texture2D(t, uv) * w; ws += w; }
  return acc / ws; }
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb; c = (c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0) ? min(c, vec3(60.0)) : vec3(0.0);
  float z = lin(vUv);
  if (uK.x > 0.0) {
    vec4 l = up(tLight, uLPx, z); float lum = dot(c, vec3(0.3, 0.59, 0.11));
    float k = uK.x * (1.0 - smoothstep(1.5, 5.0, lum));
    vec3 alb = clamp(c / max(lum, 1e-3), 0.0, 2.0) * 0.35;
    c = c * mix(1.0, l.a, k) + l.rgb * alb * uK.y;
  }
  if (uK.z > 0.0) c += up(tVol, uVPx, z).rgb * uK.z;
  gl_FragColor = vec4(c, 1.0);
}`;

// Depth of field. uF: focus distance, aperture, largest blur in pixels of this target, near-field share.
const COC = `uniform vec4 uF; float coc(float z){ float c = (z - uF.x) / max(z, 0.05) * uF.y; c *= c < 0.0 ? uF.w : 1.0; return clamp(c, -1.0, 1.0); }`;
const DOFPRE = `${DEPTH} ${COC} uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
void main(){ vec3 c = vec3(0.0); float k = 0.0;
  for (int i = 0; i < 4; i++) { vec2 uv = vUv + uPx * vec2(i < 2 ? -0.5 : 0.5, i == 0 || i == 2 ? -0.5 : 0.5); c += min(texture2D(tSrc, uv).rgb, vec3(24.0)); float s = coc(lin(uv)); if (abs(s) > abs(k) || i == 0) k = s; }
  gl_FragColor = vec4(c * 0.25, k); }`;
const DOF = (n) => `uniform sampler2D tSrc; uniform vec2 uPx; uniform vec4 uF; varying vec2 vUv;
void main(){
  vec4 m = texture2D(tSrc, vUv); float R = uF.z, r0 = abs(m.a) * R;
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  vec3 acc = m.rgb; float ws = 1.0, nearA = 0.0; vec3 nearC = vec3(0.0);
  for (int i = 0; i < ${n}; i++) {
    float f = (float(i) + 0.5) / ${n}.0, r = sqrt(f) * R, t = a0 + float(i) * 2.39996;
    vec4 s = texture2D(tSrc, vUv + vec2(cos(t), sin(t)) * r * uPx); float rs = abs(s.a) * R;
    if (s.a > m.a) rs = min(rs, r0 * 2.0); // what lies behind cannot spread over what is in front
    float w = clamp(rs - r + 1.0, 0.0, 1.0);
    acc += s.rgb * w; ws += w;
    if (s.a < 0.0) { float nw = clamp(rs - r + 1.0, 0.0, 1.0); nearC += s.rgb * nw; nearA += nw; }
  }
  vec3 c = acc / ws; float cover = clamp(nearA / ${n}.0 * 2.5, 0.0, 1.0);
  if (nearA > 0.0) c = mix(c, nearC / nearA, cover * step(m.a, 1.0) * (m.a < -0.1 ? 0.0 : 1.0));
  gl_FragColor = vec4(c, max(clamp(r0 / 2.0, 0.0, 1.0), cover));
}`;
const FINAL = `uniform sampler2D tSrc, tBloom, tDof; uniform vec2 uPx; uniform float uExp, uBloom, uDof, uTime, uFade, uFlash, uVig, uSat, uCon, uGrain, uHurt, uFrost, uBlur, uCA, uFxaa; uniform vec3 uLift, uGain, uFlashCol; varying vec2 vUv;
vec3 aces(vec3 x){ x *= 0.8; const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04826, 0.01566, 0.83777); const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  x = I * x; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238095); return clamp(O * x, 0.0, 1.0); }
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec2 cc = vUv - 0.5; float r2 = dot(cc, cc);
  vec3 c = texture2D(tSrc, vUv).rgb;
  if (uFxaa > 0.5) {
    vec3 n = texture2D(tSrc, vUv + vec2(0, uPx.y)).rgb, s = texture2D(tSrc, vUv - vec2(0, uPx.y)).rgb, e = texture2D(tSrc, vUv + vec2(uPx.x, 0)).rgb, w = texture2D(tSrc, vUv - vec2(uPx.x, 0)).rgb;
    float ln = lum(n) / (1.0 + lum(n)), ls = lum(s) / (1.0 + lum(s)), le = lum(e) / (1.0 + lum(e)), lw = lum(w) / (1.0 + lum(w)), lc = lum(c) / (1.0 + lum(c));
    float mx = max(max(max(ln, ls), max(le, lw)), lc), mn = min(min(min(ln, ls), min(le, lw)), lc);
    if (mx - mn > max(0.04, mx * 0.12)) { vec2 dir = vec2(-(ln - ls), le - lw); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + 0.05), -4.0, 4.0) * uPx;
      c = mix(c, (texture2D(tSrc, vUv + dir * 0.4).rgb + texture2D(tSrc, vUv - dir * 0.4).rgb) * 0.5, 0.75); }
  }
  if (uCA > 0.0) { vec2 o = cc * r2 * uCA; c.r = mix(c.r, texture2D(tSrc, vUv + o).r, 0.8); c.b = mix(c.b, texture2D(tSrc, vUv - o).b, 0.8); }
  if (uBlur > 0.0) { vec3 acc = c; float a0 = h12(gl_FragCoord.xy) * 6.2832; vec2 asp = vec2(uPx.x / uPx.y, 1.0) * uBlur * 0.03;
    for (int i = 1; i <= 12; i++) { float a = a0 + float(i) * 2.4; acc += texture2D(tSrc, vUv + vec2(cos(a), sin(a)) * asp * sqrt(float(i) / 12.0)).rgb; } c = acc / 13.0; }
  if (uDof > 0.0) { vec4 d = texture2D(tDof, vUv); c = mix(c, d.rgb, d.a * uDof); }
  if (uBloom > 0.0) c += texture2D(tBloom, vUv).rgb * uBloom;
  c *= uExp * (1.0 + uFlash * 2.0); c += uFlashCol * uFlash * 0.5;
  c = aces(c);
  float l = lum(c); c = mix(vec3(l), c, uSat);
  c = c * uGain + uLift * (1.0 - c);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c = mix(c, c * c * (3.0 - 2.0 * c), uCon);
  float v = smoothstep(0.15, 0.75, r2 * 1.6);
  c *= 1.0 - v * uVig;
  c = mix(c, vec3(0.45, 0.03, 0.02), v * uHurt * 0.7);
  c = mix(c, vec3(0.75, 0.85, 0.95), smoothstep(0.2, 0.9, r2 * 2.2 + h12(floor(vUv * 300.0)) * 0.08) * uFrost * 0.6);
  c += (h12(gl_FragCoord.xy + fract(uTime) * 431.0) - 0.5) * uGrain;
  gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
}`;

export class Renderer {
  constructor(canvas, level) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' }));
    r.setPixelRatio(1); r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = canvas;
    this.float = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.auto = pickQuality(r.getContext());
    this.pmrem = new THREE.PMREMGenerator(r);
    this.dyn = 1; this.w = 2; this.h = 2;
    const v4 = () => new THREE.Vector4();
    this.fx = {
      exp: 1, bloom: 0.06, thr: 1.2, ao: 0.8, aoRad: 0.6, contact: 0.5, contactLen: 0.25, bounce: 0.5, fade: 0, flash: 0, flashCol: new THREE.Color(1, 1, 1), vig: 0.35, sat: 1.05, con: 0.15, grain: 0.025, hurt: 0, frost: 0, blur: 0, ca: 0.004,
      lift: new THREE.Vector3(0, 0, 0), gain: new THREE.Vector3(1, 1, 1), sun: new THREE.Vector3(0, 1, 0), time: 0,
      vol: v4(), volCol: new THREE.Color(), volBox: v4(), lamps: [], light: null, noise: null, // vol: density, reach, height falloff, base
      focus: 5, aperture: 0, near: 0.5, // depth of field
    };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.qcam = new THREE.Camera();
    const v2 = () => new THREE.Vector2();
    this.mPre = this.mk(PRE, { tSrc: null, uPx: v2(), uThr: 1 });
    this.mDown = this.mk(DOWN, { tSrc: null, uPx: v2() });
    this.mUp = this.mk(UP, { tSrc: null, uPx: v2() }, { blending: THREE.AdditiveBlending, transparent: true });
    this.shared = { tDepth: { value: null }, uNF: { value: v2() }, uP: { value: v4() }, uF: { value: v4() } };
    this.mBlur = this.mk(BLUR, { tSrc: null, uDir: v2() });
    this.mCompose = this.mk(COMPOSE, { tSrc: null, tLight: null, tVol: null, uLPx: v2(), uVPx: v2(), uK: new THREE.Vector3() });
    this.mDofPre = this.mk(DOFPRE, { tSrc: null, uPx: v2() });
    this.mFinal = this.mk(FINAL, { tSrc: null, tBloom: null, tDof: null, uPx: v2(), uExp: 1, uBloom: 0, uDof: 0, uTime: 0, uFade: 0, uFlash: 0, uVig: 0, uSat: 1, uCon: 0, uGrain: 0, uHurt: 0, uFrost: 0, uBlur: 0, uCA: 0, uFxaa: 0, uLift: null, uGain: null, uFlashCol: null });
    this.setQuality(QUALITY[level] ? level : this.auto);
  }
  mk(fs, u, extra) {
    const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: { ...this.shared, ...Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])) }, depthTest: false, depthWrite: false, ...extra });
    return m;
  }
  setQuality(level) {
    this.level = level; const q = (this.q = { ...QUALITY[level] });
    if (!this.float) this.q.post = 0;
    this.r.shadowMap.enabled = this.q.shadow > 0;
    this.r.toneMapping = this.q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    for (const m of [this.mLight, this.mVol, this.mDof]) m?.dispose();
    const v2 = () => new THREE.Vector2(), v3 = () => new THREE.Vector3(), v4 = () => new THREE.Vector4();
    this.mLight = q.ao ? this.mk(LIGHT(q), { tSrc: null, uPx: v2(), uL: v3(), uK: v4() }) : null;
    this.mVol = q.vol ? this.mk(VOL(q.vol), { tShadow: null, tNoise: null, uCam: new THREE.Matrix4(), uShadowM: new THREE.Matrix4(), uSunW: v3(), uSunC: new THREE.Color(), uV: v4(), uBox: v4(), uLP: [v4(), v4(), v4(), v4()], uLC: [v3(), v3(), v3(), v3()], uTime: 0 }) : null;
    this.mDof = q.dof ? this.mk(DOF(q.dof), { tSrc: null, uPx: v2() }) : null;
    this.free(); this.alloc();
  }
  free() { for (const t of this.rts || []) t.dispose(); this.rts = []; }
  alloc() {
    this.free(); const q = this.q; if (!q.post) return;
    const rt = (w, h, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.rts.push(t); return t; };
    const { w, h } = this, vd = q.tier >= 4 ? 2 : q.tier >= 3 ? 3 : 4, dd = q.tier >= 2 ? 2 : 3;
    this.main = rt(w, h, { depthBuffer: true, samples: q.msaa, depthTexture: q.ao || q.vol || q.dof ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null });
    this.mips = []; for (let i = 0; i < q.bloom; i++) this.mips.push(rt(w >> (i + 1), h >> (i + 1)));
    this.lightRT = q.ao ? [rt(w / 2, h / 2), rt(w / 2, h / 2)] : null;
    this.volRT = q.vol ? [rt(w / vd, h / vd), rt(w / vd, h / vd)] : null;
    this.litRT = q.ao || q.vol ? rt(w, h) : null;
    this.dofRT = q.dof ? [rt(w / dd, h / dd), rt(w / dd, h / dd)] : null;
  }
  resize(w, h, dpr) {
    const s = Math.min(Math.min(dpr, 2) * this.q.scale, Math.sqrt(this.q.maxPx / (w * h))) * this.dyn;
    const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H; this.r.setSize(W, H, false); this.alloc();
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.quad, this.qcam); }
  blur(pair) {
    const [a, b] = pair, u = this.mBlur.uniforms;
    u.tSrc.value = a.texture; u.uDir.value.set(1 / a.width, 0); this.pass(this.mBlur, b);
    u.tSrc.value = b.texture; u.uDir.value.set(0, 1 / a.height); this.pass(this.mBlur, a);
    return a.texture;
  }
  render(scene, cam) {
    const r = this.r, F = this.fx;
    if (this.q.post && !this.checked) { // some drivers advertise float targets they cannot draw to
      this.checked = true; const gl = r.getContext(); r.setRenderTarget(this.main);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { r.setRenderTarget(null); this.float = false; this.q.post = 0; r.toneMapping = THREE.ACESFilmicToneMapping; this.free(); scene.traverse((o) => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; }); }
    }
    if (!this.q.post) { r.toneMappingExposure = F.exp * 0.8 * (1 - F.fade) * (1 + F.flash); r.setRenderTarget(null); r.render(scene, cam); return; }
    r.setRenderTarget(this.main); r.render(scene, cam);
    r.autoClear = false;
    let src = this.main.texture;
    const S = this.shared, e = cam.projectionMatrix.elements;
    S.tDepth.value = this.main.depthTexture; S.uNF.value.set(cam.near, cam.far); S.uP.value.set(e[0], e[5], e[8], e[9]);
    // when frames run slow the costliest screen effects step aside first
    const lean = this.dyn < 0.75;
    if (this.litRT) {
      const C = this.mCompose.uniforms; C.uK.value.set(0, 0, 0); C.tLight.value = C.tVol.value = null;
      if (this.lightRT && F.ao > 0) {
        const u = this.mLight.uniforms; u.tSrc.value = src; u.uPx.value.set(1 / this.w, 1 / this.h);
        u.uL.value.copy(F.sun).transformDirection(cam.matrixWorldInverse); u.uK.value.set(F.aoRad, lean ? 0 : F.contact, F.contactLen, 0);
        this.pass(this.mLight, this.lightRT[0]);
        C.tLight.value = this.blur(this.lightRT); C.uLPx.value.set(1 / this.lightRT[0].width, 1 / this.lightRT[0].height); C.uK.value.x = F.ao; C.uK.value.y = F.bounce;
      }
      const sm = F.light?.shadow.map?.texture;
      if (this.volRT && !lean && ((F.vol.x > 0 && sm) || F.lamps.length)) {
        const u = this.mVol.uniforms; u.tShadow.value = sm || null; u.tNoise.value = F.noise; u.uCam.value = cam.matrixWorld; u.uTime.value = F.time;
        if (sm) u.uShadowM.value = F.light.shadow.matrix;
        u.uSunW.value.copy(F.sun); u.uSunC.value.copy(F.volCol); u.uV.value.copy(F.vol); if (!sm) u.uV.value.x = 0; u.uBox.value.copy(F.volBox);
        for (let i = 0; i < 4; i++) { const l = F.lamps[i]; if (l) { u.uLP.value[i].set(l.x, l.y, l.z, l.k); u.uLC.value[i].set(l.r, l.g, l.b); } else u.uLP.value[i].w = 0; }
        this.pass(this.mVol, this.volRT[0]);
        C.tVol.value = this.blur(this.volRT); C.uVPx.value.set(1 / this.volRT[0].width, 1 / this.volRT[0].height); C.uK.value.z = 1;
      }
      if (C.uK.value.x > 0 || C.uK.value.z > 0) { C.tSrc.value = src; this.pass(this.mCompose, this.litRT); src = this.litRT.texture; }
    }
    let dof = 0;
    if (this.dofRT && F.aperture > 0.01 && !(lean && this.q.tier < 2)) {
      const [a, b] = this.dofRT, R = Math.min(1, F.aperture) * b.height * 0.022;
      S.uF.value.set(F.focus, F.aperture * 1.6, Math.max(R, 1.5), F.near);
      let u = this.mDofPre.uniforms; u.tSrc.value = src; u.uPx.value.set(1 / this.w, 1 / this.h); this.pass(this.mDofPre, a);
      u = this.mDof.uniforms; u.tSrc.value = a.texture; u.uPx.value.set(1 / a.width, 1 / a.height); this.pass(this.mDof, b);
      dof = 1;
    }
    if (this.mips.length) {
      let u = this.mPre.uniforms; u.tSrc.value = src; u.uPx.value.set(1 / this.w, 1 / this.h); u.uThr.value = F.thr / F.exp; this.pass(this.mPre, this.mips[0]);
      for (let i = 1; i < this.mips.length; i++) { const a = this.mips[i - 1]; u = this.mDown.uniforms; u.tSrc.value = a.texture; u.uPx.value.set(1 / a.width, 1 / a.height); this.pass(this.mDown, this.mips[i]); }
      for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i]; u = this.mUp.uniforms; u.tSrc.value = a.texture; u.uPx.value.set(0.5 / a.width, 0.5 / a.height); this.pass(this.mUp, this.mips[i - 1]); }
    }
    const u = this.mFinal.uniforms;
    u.tSrc.value = src; u.tBloom.value = this.mips[0]?.texture || null; u.tDof.value = dof ? this.dofRT[1].texture : null;
    u.uPx.value.set(1 / this.w, 1 / this.h); u.uExp.value = F.exp; u.uBloom.value = this.mips.length ? F.bloom : 0; u.uDof.value = dof;
    u.uTime.value = F.time; u.uFade.value = F.fade; u.uFlash.value = F.flash; u.uFlashCol.value = F.flashCol; u.uVig.value = F.vig; u.uSat.value = F.sat; u.uCon.value = F.con;
    u.uGrain.value = F.grain; u.uHurt.value = F.hurt; u.uFrost.value = F.frost; u.uBlur.value = F.blur; u.uCA.value = F.ca; u.uFxaa.value = this.q.msaa ? 0 : 1; u.uLift.value = F.lift; u.uGain.value = F.gain;
    this.pass(this.mFinal, null);
    r.autoClear = true;
  }
}
