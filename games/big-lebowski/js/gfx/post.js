// HDR post chain: ambient occlusion, contact shadows, bounced light, volumetric light, depth of field, bloom, ACES and a grade.
import * as THREE from './three.js';
import { TAA } from './taa.js';
import { Scatter } from './scatter.js';
import { MARKS, SHARED } from './hooks.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `varying vec2 vUv; uniform sampler2D tCol; uniform sampler2D tDepth; uniform vec2 uPx; uniform float uNear, uFar; uniform vec2 uTan, uShift; uniform float uPhase;
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
// Depth belongs to the centre of its texel. Read anywhere else, a slope seen edge on breaks into bands.
vec2 snap(vec2 uv){ return (clamp(floor(uv / uPx), vec2(0.0), 1.0 / uPx - 1.0) + 0.5) * uPx; }
vec3 vpos(vec2 uv){ uv = snap(uv); float z = lin(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0 + uShift) * uTan * z, -z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p + 5.588238 * uPhase, vec2(0.06711056, 0.00583715)))); }
`;

const NORMAL = `vec3 nrmAt(vec2 uv, vec3 p){
  vec3 r = vpos(uv + vec2(uPx.x, 0.0)) - p, l = p - vpos(uv - vec2(uPx.x, 0.0)), u = vpos(uv + vec2(0.0, uPx.y)) - p, b = p - vpos(uv - vec2(0.0, uPx.y));
  return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b)); }
vec2 proj(vec3 p){ return (p.xy / (-p.z) / uTan - uShift) * 0.5 + 0.5; }
`;

// rgb: light bounced off nearby surfaces. a: visibility after occlusion and contact shadow.
const ao = (N, C, gi) => HEAD + NORMAL + `uniform float uRad, uContact, uGI; uniform vec3 uL;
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
  gl_FragColor = vec4(gi / ${N}.0 * uGI * (1.0 - smoothstep(30.0, 60.0, -p.z)), ao);
}`;

// Depth-aware blur, so that occlusion does not bleed over silhouettes.
const BILAT = HEAD + `uniform sampler2D tSrc; uniform vec2 uDir;
void main(){ float z = lin(texture2D(tDepth, vUv).x); vec4 acc = vec4(0.0); float ws = 0.0;
  for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float w = exp(-float(i * i) / 8.0) * max(0.0, 1.0 - abs(lin(texture2D(tDepth, uv).x) - z) / (0.05 * z + 0.05));
    acc += texture2D(tSrc, uv) * w; ws += w; }
  gl_FragColor = ws > 0.0 ? acc / ws : texture2D(tSrc, vUv); }`;

// Light scattered in the air: the sun through its shadow map, and the nearest lamps.
const vol = (N, L, shadowed) => HEAD + `
uniform highp sampler2DShadow tShadow; uniform mat4 uShadowM, uCamW; uniform vec3 uSunCol, uSunDir; uniform vec4 uFog; uniform float uTime, uOut; uniform vec3 uBoxLo, uBoxHi;
uniform vec4 uLP[${L}]; uniform vec3 uLC[${L}]; uniform sampler2D uNoise;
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
const LIT = `uniform sampler2D tAO, tVolL; uniform float uAO, uVol, uHaze; uniform vec3 uHazeCol;
vec3 lit(vec3 c, vec2 uv, float z){
  if (uAO > 0.0) { vec4 a = texture2D(tAO, uv);
    float l = dot(c, vec3(0.3, 0.6, 0.1));
    c = c * mix(1.0, a.a, uAO) + a.rgb * clamp(c / (l + 0.05), 0.0, 2.0) * 0.5 * min(1.0, 0.3 + l * 4.0); }
  if (uHaze > 0.0) c = mix(c, uHazeCol, (1.0 - exp(-max(z - 4.0, 0.0) * uHaze)) * 0.6);
  if (uVol > 0.0) c += texture2D(tVolL, uv).rgb * uVol;
  return c; }
`;
// The alpha carries on the mark a surface left.
const PRELIT = HEAD + LIT + `void main(){ float z = lin(texture2D(tDepth, vUv).x); vec4 c = texture2D(tCol, vUv); gl_FragColor = vec4(lit(c.rgb, vUv, z), c.a); }`;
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

const COMP = HEAD + COC + LIT + `uniform sampler2D tRays, tBloom, tDof; uniform float uBloom, uExp, uSat, uCon, uTime, uFade, uFlash, uVig, uGrain, uMem, uHurt, uBars;
uniform vec3 uTint, uRayCol, uFlashCol, uFadeCol, uShade, uHigh;
// Stephen Hill's fit of the ACES reference rendering and output transforms
vec3 aces(vec3 x){
  const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.0760);
  x = I * (x * 2.0); x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(O * x, 0.0, 1.0); }
void main(){
  vec2 uv = vUv; vec3 c = texture2D(tCol, uv).rgb;
  float z = lin(texture2D(tDepth, uv).x);
  c = lit(c, uv, z);
  if (uDof > 0.01) { vec4 b = texture2D(tDof, uv); c = mix(c, b.rgb, smoothstep(0.02, 0.25, max(abs(coc(z)), b.a * 0.8))); }
  c += texture2D(tRays, uv).r * uRayCol;
  vec3 bl = texture2D(tBloom, uv).rgb;
  c += bl * (uBloom + uMem * 0.25);
  c *= uExp * uTint;
  c = aces(c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat * (1.0 - uMem * 0.35));
  c = mix(c, c * vec3(1.08, 1.0, 0.86) + vec3(0.02, 0.012, 0.0), uMem * 0.6);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c = clamp((c - 0.5) * uCon + 0.5, 0.0, 1.0);
  { float t = dot(c, vec3(0.3, 0.59, 0.11)); c = clamp(c + uShade * (1.0 - t) * (1.0 - t) * smoothstep(0.0, 0.12, t) + uHigh * t * t, 0.0, 1.0); } // split toning
  vec2 q = uv - 0.5; float v = dot(q, q);
  c *= 1.0 - v * (uVig + uMem * 0.8);
  c = mix(c, vec3(0.35, 0.02, 0.02), clamp(uHurt * smoothstep(0.08, 0.5, v), 0.0, 0.8));
  float g = fract(sin(dot(uv * 913.7 + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c += g * uGrain * (1.0 + uMem);
  c = mix(c, uFlashCol, uFlash);
  c = mix(c, uFadeCol, uFade);
  if (uv.y < uBars || uv.y > 1.0 - uBars) c = vec3(0.0);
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
    const mk = this.material = (fs, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...extra });
    this.base = { tCol: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uTan: { value: new THREE.Vector2() }, uShift: { value: new THREE.Vector2() }, uPhase: { value: 0 } };
    const V = v => ({ value: v });
    this.ao = mk(ao(q.ao || 8, q.contact || 0, !!q.gi), { ...this.base, uRad: V(0.7), uContact: V(0), uGI: V(1), uL: V(new THREE.Vector3()) });
    this.bilat = mk(BILAT, { ...this.base, tSrc: V(null), uDir: V(new THREE.Vector2()) });
    const NL = this.NL = q.volLights || 2;
    this.vol = mk(vol(q.vol || 8, NL, !!q.vol), { ...this.base, tShadow: V(null), uShadowM: V(new THREE.Matrix4()), uCamW: V(new THREE.Matrix4()), uSunCol: V(new THREE.Color()), uSunDir: V(new THREE.Vector3()),
      uOut: V(0.7), uBoxLo: V(new THREE.Vector3(-1e5, -1e5, -1e5)), uBoxHi: V(new THREE.Vector3(1e5, 1e5, 1e5)), uFog: V(new THREE.Vector4(0.01, 0, 0.05, 60)), uTime: V(0), uNoise: V(null),
      uLP: V(Array.from({ length: NL }, () => new THREE.Vector4())), uLC: V(Array.from({ length: NL }, () => new THREE.Color())) });
    this.rays = mk(RAYS, { ...this.base, uSun: V(new THREE.Vector2()), uAmt: V(0) });
    this.blur = mk(BLUR, { tCol: V(null), uDir: V(new THREE.Vector2()) });
    this.down = mk(DOWN, { tCol: V(null), uPx: V(new THREE.Vector2()), uThr: V(0) });
    this.up = mk(UP, { tCol: V(null), uPx: V(new THREE.Vector2()), uK: V(1) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.u = { ...this.base, tAO: V(null), tRays: V(null), tBloom: V(null), tVolL: V(null), tDof: V(null), uAO: V(0.8), uBloom: V(0.12), uExp: V(1), uSat: V(1), uCon: V(1.05), uTime: V(0), uFade: V(0), uFlash: V(0),
      uVig: V(0.7), uGrain: V(0.018), uMem: V(0), uFocus: V(3), uDof: V(0), uDead: V(0), uNearDof: V(1), uHurt: V(0), uBars: V(0), uVol: V(0), uHaze: V(0), uHazeCol: V(new THREE.Color()), uTint: V(new THREE.Color(1, 1, 1)), uRayCol: V(new THREE.Color(0, 0, 0)),
      uShade: V(new THREE.Vector3()), uHigh: V(new THREE.Vector3()), uFlashCol: V(new THREE.Color(1, 1, 1)), uFadeCol: V(new THREE.Color(0, 0, 0)) };
    // With temporal antialiasing the light is laid on before frames are gathered, and what follows reads the result.
    let tail = this.u;
    if (q.taa) {
      this.taa = new TAA(this, q); this.prelit = mk(PRELIT, this.u);
      tail = this.tail = { ...this.u, tCol: V(null), uAO: V(0), uVol: V(0), uHaze: V(0) };
    } else TAA.off();
    MARKS.on = !!q.taa || (!!q.scatter && !q.msaa);
    if (q.scatter && MARKS.on) this.scatter = new Scatter(this, q); else Scatter.off();
    this.dofPre = mk(DOFPRE, tail);
    this.dof = mk(dof(q.dof || 12), { tCol: V(null), uPx: V(new THREE.Vector2()), uMax: V(8) });
    this.comp = mk(COMP, tail);
    if (q.fxaa && !q.taa) this.fxaa = mk(FXAA, { tCol: V(null), uPx: this.base.uPx });
    this.targets = [];
  }
  rt(w, h, o = {}) {
    const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.targets.push(t); return t;
  }
  // w, h: size shown. scale: share of that the scene is drawn at, when temporal upscaling makes up the rest.
  setSize(W, H, scale = 1) {
    for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); }
    this.targets = []; this.w = W; this.h = H; this.scatter?.free();
    let w = W, h = H;
    if (this.taa) { w = Math.max(2, Math.round(W * scale)); h = Math.max(2, Math.round(H * scale)); this.taa.setSize(w, h, W, H); this.lit = this.rt(w, h); }
    this.iw = w; this.ih = h;
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    this.main = this.rt(w, h, { depthBuffer: true, depthTexture: dt, samples: this.taa ? 0 : this.q.msaa || 0 });
    const k = this.q.aoDiv || 2;
    this.aoA = this.rt(w / k, h / k); this.aoB = this.rt(w / k, h / k);
    this.volA = this.rt(w / 4, h / 4); this.volB = this.rt(w / 4, h / 4);
    this.rayA = this.rt(w / 4, h / 4); this.rayB = this.rt(w / 4, h / 4);
    this.dofA = this.rt(W / 2, H / 2); this.dofB = this.rt(W / 2, H / 2);
    this.dof.uniforms.uPx.value.set(1 / this.dofA.width, 1 / this.dofA.height); this.dof.uniforms.uMax.value = 5 * Math.min(1.5, Math.max(0.5, Math.min(W, H) / 1080));
    this.mips = []; let mw = W / 2, mh = H / 2;
    for (let i = 0; i < (this.q.bloom || 4); i++) { this.mips.push(this.rt(mw, mh)); mw /= 2; mh /= 2; }
    if (this.fxaa) { this.ldr = this.rt(w, h, { type: THREE.UnsignedByteType }); this.fxaa.uniforms.tCol.value = this.ldr.texture; }
    this.base.tCol.value = this.main.texture; this.base.tDepth.value = dt; this.base.uPx.value.set(1 / w, 1 / h);
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  blurPass(a, b, k = 1) {
    this.blur.uniforms.tCol.value = a.texture; this.blur.uniforms.uDir.value.set(k / a.width, 0); this.pass(this.blur, b);
    this.blur.uniforms.tCol.value = b.texture; this.blur.uniforms.uDir.value.set(0, k / a.height); this.pass(this.blur, a);
  }
  render(scene, cam, sun, rayAmt, time, light, dt = 1 / 60) {
    const r = this.r, T = this.taa;
    r.setRenderTarget(this.main); r.clear();
    if (T) T.begin(scene, cam, dt, this.main);
    const S = this.scatter, marks = MARKS.on;
    if (marks) { THREE.HOOKS.keepAlpha = true; SHARED.gfxS.value.y = 1; SHARED.gfxS.value.z = this.u.uExp.value; S?.begin(cam); }
    // read off the projection itself, which shifts aside when a panel covers part of the view
    const e = cam.projectionMatrix.elements; this.base.uTan.value.set(1 / e[0], 1 / e[5]); this.base.uShift.value.set(e[8], e[9]);
    try { r.render(scene, cam); } finally { T?.end(cam); if (marks) { THREE.HOOKS.keepAlpha = false; SHARED.gfxS.value.y = 0; S?.end(); } }
    if (T) this.base.uPhase.value = T.phase % 16;
    this.base.uNear.value = cam.near; this.base.uFar.value = cam.far;
    const lit = S ? S.render(this.main, this.main.depthTexture, cam, this.u.uExp.value, T ? T.phase : 0) : this.main;
    this.base.tCol.value = lit.texture;
    if (this.q.ao) {
      this.pass(this.ao, this.aoA);
      const b = this.bilat.uniforms; b.tSrc.value = this.aoA.texture; b.uDir.value.set(1 / this.aoA.width, 0); this.pass(this.bilat, this.aoB);
      b.tSrc.value = this.aoB.texture; b.uDir.value.set(0, 1 / this.aoA.height); this.pass(this.bilat, this.aoA);
      this.u.tAO.value = this.aoA.texture; this.u.uAO.value = 0.85;
    } else this.u.uAO.value = 0;
    const v = this.vol.uniforms;
    if (this.u.uVol.value > 0 && !(T && T.still > 1)) { // light in the air is soft enough to gather once for a still
      v.uCamW.value.copy(cam.matrixWorld); v.uTime.value = time;
      if (this.q.vol) { const sh = light?.shadow; if (sh?.map) { v.tShadow.value = sh.map.depthTexture; v.uShadowM.value.copy(sh.matrix); } else v.uSunCol.value.setRGB(0, 0, 0); }
      this.pass(this.vol, this.volA); this.blurPass(this.volA, this.volB, 1.2); this.u.tVolL.value = this.volA.texture;
    }
    let src = lit;
    if (T) {
      this.pass(this.prelit, this.lit);
      const exp = this.u.uExp.value, got = T.resolve(this.lit, this.main, this.main.depthTexture, cam, exp);
      if (T.quiet) return;
      src = T.finish(got, exp); this.tail.tCol.value = src.texture;
    }
    if (this.q.rays && rayAmt > 0.01) {
      this.rays.uniforms.uSun.value.copy(sun); this.rays.uniforms.uAmt.value = rayAmt; this.pass(this.rays, this.rayA); this.blurPass(this.rayA, this.rayB, 1.5);
    } else this.u.uRayCol.value.setRGB(0, 0, 0);
    this.u.tRays.value = this.rayA.texture;
    if (this.u.uDof.value > 0.01) { this.pass(this.dofPre, this.dofA); this.dof.uniforms.tCol.value = this.dofA.texture; this.pass(this.dof, this.dofB); this.u.tDof.value = this.dofB.texture; }
    this.mips.forEach((m, i) => { this.down.uniforms.tCol.value = src.texture; this.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); this.down.uniforms.uThr.value = i ? 0 : 1.1 / this.u.uExp.value; this.pass(this.down, m); src = m; });
    const ac = r.autoClear; r.autoClear = false;
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; this.up.uniforms.tCol.value = m.texture; this.up.uniforms.uPx.value.set(1 / m.width, 1 / m.height); this.pass(this.up, this.mips[i - 1]); }
    r.autoClear = ac;
    this.u.tBloom.value = this.mips[0].texture; this.u.uTime.value = time;
    if (this.fxaa) { this.pass(this.comp, this.ldr); this.pass(this.fxaa, null); } else this.pass(this.comp, null);
  }
}
