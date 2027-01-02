// Renderer, quality tiers and the post-processing chain.
import * as THREE from '../../skyspine/vendor/three.module.min.js';

export const QUALITY = {
  min: { label: 'Minimal', scale: 0.4, maxDpr: 1, shadow: 0, post: false, msaa: 0, ao: false, bloom: false, dof: false, rays: false, density: 0.25, shells: 0, lights: 1, lowTex: true, aniso: 1, every: 4, shade: { level: 0 } },
  low: { label: 'Low', scale: 0.8, maxDpr: 1.5, budget: 1.3e6, shadow: 0, post: false, msaa: 0, ao: false, bloom: false, dof: false, rays: false, density: 0.4, shells: 0, lights: 1, lowTex: true, aniso: 2, shade: { level: 1 } },
  medium: { label: 'Medium', scale: 0.85, maxDpr: 2, budget: 2.2e6, shadow: 1024, post: true, msaa: 0, ao: true, gi: 0, bloom: true, dof: 1, rays: false, vol: 0, density: 0.7, shells: 4, lights: 2, lowTex: false, aniso: 4, shade: { level: 2, steps: 10, refine: 0, shadow: 0, reach: 12, clip: true, minPx: 3 } },
  high: { label: 'High', scale: 1, maxDpr: 1.5, shadow: 2048, post: true, msaa: 4, ao: true, gi: 1, bloom: true, dof: 2, rays: true, vol: 20, density: 1, shells: 8, lights: 4, lowTex: false, aniso: 8, shade: { level: 3, steps: 24, refine: 3, shadow: 8, reach: 24, clip: true } },
  ultra: { label: 'Ultra', scale: 1, maxDpr: 2, shadow: 4096, post: true, msaa: 4, ao: true, gi: 2, bloom: true, dof: 3, rays: true, vol: 32, density: 1.4, shells: 14, lights: 6, lowTex: false, aniso: 16, shade: { level: 3, steps: 40, refine: 4, shadow: 12, reach: 36, clip: true } },
};

const GUARD = 'children-of-time.gpu-v1';
const note = v => { try { if (v === undefined) return localStorage.getItem(GUARD); if (v) localStorage.setItem(GUARD, v); else localStorage.removeItem(GUARD); } catch { /* private mode */ } return null; };
// A phone that reclaims the tab mid-scene leaves this mark behind, and the next visit starts lighter.
export function guard(on) { if (note() !== 'low') note(on ? 'busy' : ''); }
export function lighter() { note('low'); }

let auto;
export function autoQuality() { return auto ??= pick(); }
function pick() {
  const touch = matchMedia('(pointer: coarse)').matches, mem = navigator.deviceMemory ?? 8;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    const half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (touch) {
      if (note()) { lighter(); return 'low'; }
      const weak = /Mali-[GT][0-9]{1,2}\b|Mali-G5|Adreno \(TM\) [3-5]|Adreno \(TM\) 6[01]|PowerVR|swiftshader|llvmpipe/i.test(r);
      return half && mem >= 4 && !weak ? 'medium' : 'low';
    }
    if (/swiftshader|llvmpipe|software/i.test(r)) return 'low';
    if (/intel/i.test(r) && !/arc/i.test(r)) return 'medium';
  } catch { return 'low'; }
  return 'high';
}

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const DEPTH = `uniform sampler2D tDepth; uniform float near, far;
float lin(vec2 uv){ float z = texture2D(tDepth, uv).x * 2. - 1.; return 2. * near * far / (far + near - z * (far - near)); }`;
// One invalid pixel must not spread through the blur passes.
const SAFE = `vec3 safe(vec3 c, float m){ return (any(isnan(c)) || any(isinf(c))) ? vec3(0.) : clamp(c, 0., m); }`;
const NOISE = `float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
const VIEW = `uniform vec2 proj; uniform vec2 shift;
vec3 vp(vec2 uv){ float d = lin(uv); return vec3(((uv * 2. - 1.) + shift) * proj * d, -d); }
vec2 toUv(vec3 p){ return (p.xy / (-p.z) / proj - shift) * 0.5 + 0.5; }`;

// Ambient occlusion, one bounce of light gathered from nearby surfaces, and short contact shadows toward the sun.
const GI = (n, cs) => `varying vec2 vUv; ${DEPTH} ${NOISE} ${VIEW} ${SAFE} uniform sampler2D tSrc; uniform vec2 texel; uniform float radius, bounce, contact; uniform vec3 sunV;
void main(){
  vec3 p = vp(vUv); if (-p.z > far * 0.5) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  vec3 r = vp(vUv + vec2(texel.x, 0.)) - p, l = p - vp(vUv - vec2(texel.x, 0.)), u = vp(vUv + vec2(0., texel.y)) - p, d = p - vp(vUv - vec2(0., texel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float j = ign(gl_FragCoord.xy), a = j * 6.283, occ = 0.; vec3 gi = vec3(0.);
  float R = radius * clamp(-p.z * 0.15, 0.5, 3.);
  vec2 sr = R / (-p.z) / proj * 0.5;
  for (int i = 0; i < ${n}; i++) {
    float f = (float(i) + 0.5) / ${n}.; float t = a + float(i) * 2.4;
    vec2 dir = vec2(cos(t), sin(t));
    vec2 uv = vUv + dir * sr * f;
    vec3 q = vp(uv) - p; float l2 = dot(q, q);
    occ += max(0., dot(n, q) * inversesqrt(l2 + 1e-5) - 0.15) * (1. - smoothstep(0., R * R * 2., l2));
    ${cs ? `vec2 uv2 = vUv + dir.yx * sr * (0.6 + 3.4 * f);
    vec3 q2 = vp(uv2) - p; float m2 = dot(q2, q2) + 1e-4;
    float w = max(0., dot(n, q2) * inversesqrt(m2)) / (1. + m2 / (R * R * 6.));
    gi += safe(texture2D(tSrc, uv2).rgb, 4.) * w;` : ''}
  }
  float vis = clamp(1. - occ * ${(3.6 / n).toFixed(3)}, 0., 1.);
  ${cs ? `if (contact > 0. && dot(n, sunV) > 0.05) {
    float len = clamp(-p.z * 0.06, 0.15, 1.2) * contact, sh = 0.;
    vec3 o = p + n * (0.01 + -p.z * 0.003);
    for (int i = 0; i < ${cs}; i++) {
      float f = (float(i) + j) / ${cs}.; vec3 s = o + sunV * len * f * f + sunV * 0.01;
      float dz = -s.z - lin(toUv(s));
      if (dz > 0.005 && dz < len * 0.5 + 0.05) { sh = 1. - f * 0.7; break; }
    }
    vis *= 1. - sh * 0.35;
  }` : ''}
  gl_FragColor = vec4(gi * (bounce / ${n}.), vis);
}`;

// Light scattered toward the eye by the air: marched through the sun's shadow map and a broken canopy,
// with the glow around nearby lamps worked out in closed form. Alpha carries low-lying mist.
const VOL = n => `varying vec2 vUv; ${DEPTH} ${NOISE} ${VIEW}
uniform mat4 camW, shadowM; uniform sampler2D tShadow, tNoise; uniform vec3 sunD, sunC; uniform vec4 air; uniform float reach; uniform int lamps; uniform vec4 lp[4]; uniform vec3 lc[4];
float unpack(vec4 v){ return dot(v, vec4(vec3(1., 1. / 256., 1. / 65536.) * (255. / 256.), 1. / 16777216.)); }
float lit(vec3 w){
  vec4 s = shadowM * vec4(w, 1.); s.xyz /= s.w;
  float v = 1.;
  if (s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1. && s.z < 1.) v = step(s.z - 0.002, unpack(texture2D(tShadow, s.xy)));
  if (air.w > 0.) {
    // gaps in a high canopy let separate shafts through
    vec2 c = w.xz - sunD.xz / max(sunD.y, 0.4) * (w.y - air.z - 30.);
    float k = textureLod(tNoise, c * 0.09, 0.).r * 0.6 + textureLod(tNoise, c * 0.21, 0.).g * 0.4;
    v = mix(v, 0.12 * v + max(v, 0.6) * smoothstep(0.6, 0.66, k) * 3., air.w);
  }
  return v;
}
float dens(vec3 w){ return air.x * exp(-max(w.y - air.z, 0.) / air.y); }
void main(){
  vec3 p = vp(vUv); float dist = length(p); vec3 rd = normalize((camW * vec4(p / dist, 0.)).xyz); vec3 ro = camW[3].xyz;
  float len = min(dist, reach), acc = 0., tr = 1.;
  float g = 0.6, mu = dot(rd, sunD), ph = min((1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5), 5.) * 0.16 + 0.3;
  if (air.x > 0.) {
    float j = ign(gl_FragCoord.xy), prev = 0.;
    for (int i = 0; i < ${n}; i++) {
      float f = (float(i) + j) / ${n}.; float t = len * f * (0.4 + 0.6 * f); float f1 = (float(i) + 1.) / ${n}.; float t1 = len * f1 * (0.4 + 0.6 * f1); float dt = t1 - prev; prev = t1;
      vec3 w = ro + rd * t; float dd = dens(w) * dt * smoothstep(1., 8., t);
      acc += tr * dd * lit(w); tr *= exp(-dd);
    }
  }
  vec3 c = sunC * acc * ph;
  for (int i = 0; i < 4; i++) {
    if (i >= lamps) break;
    vec3 q = ro - lp[i].xyz; float b = dot(rd, q), h = sqrt(max(dot(q, q) - b * b, 0.) + 0.5);
    float s = (atan((min(dist, 200.) + b) / h) - atan(b / h)) / h;
    c += lc[i] * s * lp[i].w * exp(-h * 0.25);
  }
  gl_FragColor = vec4(c, 1. - tr);
}`;

// Depth-aware blur that hides the sampling noise.
const BLUR = `varying vec2 vUv; ${DEPTH} uniform sampler2D tSrc; uniform vec2 dir;
void main(){ float z = lin(vUv); vec4 acc = texture2D(tSrc, vUv); float ws = 1.;
  for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 uv = vUv + dir * float(i); float w = exp(-float(i * i) / 6.) * exp(-abs(lin(uv) - z) / (z * 0.05 + 0.02)); acc += texture2D(tSrc, uv) * w; ws += w; }
  gl_FragColor = acc / ws; }`;

const COC = `uniform float focus, dof, slack;
float coc(float z){ float r = (z - focus) / focus; return r > 0. ? clamp((r - slack) * (slack > 1. ? 0.06 : 0.4), 0., 1.) * dof : slack > 1. ? 0. : -clamp((-r - 0.35) * 2.5, 0., 0.8) * dof; }`;
const OCC = `uniform sampler2D tAO; uniform float ao;
vec3 occlude(vec3 c, vec2 uv){
  if (ao <= 0.) return c;
  vec4 g = texture2D(tAO, uv);
  vec3 alb = clamp(c / (dot(c, vec3(0.299, 0.587, 0.114)) + 0.08), 0., 2.) * 0.25 + 0.1;
  return c * mix(1., g.a, ao) + g.rgb * alb * ao;
}`;
// Depth of field in three steps at reduced resolution. The first gathers each block of pixels with its blur,
// keeping sharp subjects out of the blurred layer so they leave no halo.
const DOFPRE = `varying vec2 vUv; ${DEPTH} ${COC} ${OCC} ${SAFE} uniform sampler2D tSrc; uniform vec2 texel;
void main(){ vec3 acc = vec3(0.), all_ = vec3(0.); float ws = 0., lo = 9., hi = -9.;
  for (int i = 0; i < 4; i++) { vec2 uv = vUv + vec2(i == 0 || i == 2 ? -1. : 1., i < 2 ? -1. : 1.) * texel;
    float k = coc(lin(uv)); vec3 c = occlude(safe(texture2D(tSrc, uv).rgb, 6.), uv);
    float w = smoothstep(0., 0.25, abs(k)); acc += c * w; ws += w; all_ += c; lo = min(lo, k); hi = max(hi, k); }
  // thin strands in front of the sky blur with it instead of breaking into dashes
  float k = lo < -0.05 ? lo : hi;
  gl_FragColor = vec4(ws > 0.01 ? acc / ws : all_ * 0.25, k); }`;
// The second gathers bokeh. Alpha keeps how far blurred foreground spills over what lies behind.
const DOF = n => `varying vec2 vUv; ${NOISE} uniform sampler2D tSrc; uniform vec2 texel; uniform float size;
void main(){ vec4 s0 = texture2D(tSrc, vUv); float c0 = s0.a; float a0 = ign(gl_FragCoord.xy) * 6.283;
  vec3 acc = s0.rgb; float ws = 1., nearC = 0.;
  float R = max(abs(c0), 0.6);
  for (int i = 1; i < ${n}; i++) { float f = sqrt(float(i) / ${n}.); float t = float(i) * 2.4 + a0; vec2 o = vec2(cos(t), sin(t)) * f * R * size * texel;
    vec4 s = texture2D(tSrc, vUv + o); float c2 = s.a;
    float reachC = c2 > c0 ? min(abs(c2), abs(c0)) : abs(c2);
    float w = clamp((reachC - f * R) * 6. + 0.5, 0., 1.);
    float l = 1. + dot(s.rgb, vec3(0.3, 0.6, 0.1)) * 0.25;
    acc += s.rgb * w * l; ws += w * l; if (c2 < 0.) nearC += -c2 * w; }
  gl_FragColor = vec4(acc / ws, clamp(nearC / ${n}. * 2., 0., 1.)); }`;
// The third smooths away the grain of the gather.
const DOFPOST = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel;
void main(){ gl_FragColor = (texture2D(tSrc, vUv + texel) + texture2D(tSrc, vUv - texel) + texture2D(tSrc, vUv + vec2(texel.x, -texel.y)) + texture2D(tSrc, vUv + vec2(-texel.x, texel.y))) * 0.25; }`;

const BRIGHT = `varying vec2 vUv; ${SAFE} uniform sampler2D tSrc; uniform float thresh; uniform vec2 texel;
void main(){ vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -1. : 1., i < 2 ? -1. : 1.) * texel; c += safe(texture2D(tSrc, vUv + o).rgb, 24.); }
  c *= 0.25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(thresh, thresh * 2.5, l), 1.); }`;
const DOWN = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel;
void main(){ vec3 c = texture2D(tSrc, vUv).rgb * 4.;
  c += texture2D(tSrc, vUv + texel).rgb + texture2D(tSrc, vUv - texel).rgb + texture2D(tSrc, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(tSrc, vUv + vec2(-texel.x, texel.y)).rgb;
  gl_FragColor = vec4(c / 8., 1.); }`;
const UP = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel; uniform float k;
void main(){ vec3 c = vec3(0.);
  c += texture2D(tSrc, vUv + vec2(-2., 0.) * texel).rgb + texture2D(tSrc, vUv + vec2(2., 0.) * texel).rgb + texture2D(tSrc, vUv + vec2(0., 2.) * texel).rgb + texture2D(tSrc, vUv + vec2(0., -2.) * texel).rgb;
  c += 2. * (texture2D(tSrc, vUv + texel).rgb + texture2D(tSrc, vUv - texel).rgb + texture2D(tSrc, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(tSrc, vUv + vec2(-texel.x, texel.y)).rgb);
  gl_FragColor = vec4(c / 12. * k, 1.); }`;
const RAYS = `varying vec2 vUv; ${DEPTH} ${NOISE} uniform sampler2D tSrc; uniform vec2 sun; uniform float aspect;
void main(){ vec2 d = (sun - vUv) / 28.; vec2 uv = vUv + d * ign(gl_FragCoord.xy); float acc = 0., w = 1.;
  for (int i = 0; i < 28; i++) { uv += d; float z = texture2D(tDepth, uv).x; vec2 q = (uv - sun) * vec2(aspect, 1.);
    acc += step(0.99999, z) * w * exp(-dot(q, q) * 6.); w *= 0.95; }
  gl_FragColor = vec4(vec3(acc / 14.), 1.); }`;
const FINAL = `varying vec2 vUv; ${DEPTH} ${NOISE} ${COC} ${OCC} ${SAFE}
uniform sampler2D tSrc, tBloom, tRays, tVol, tDof; uniform vec2 texel; uniform float bloom, vol, mist, exposure, sat, contrast, vig, grain, time, rays, fade, hurt, ca, fxaa, flash;
uniform vec3 tint, lift, rayCol, flashCol, mistC;
// ACES filmic tone curve
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0., 1.); }
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
  vec2 uv = vUv, cc = uv - 0.5; vec3 c;
  if (ca > 0.) { vec2 o = cc * ca * 0.01; c = vec3(texture2D(tSrc, uv + o).r, texture2D(tSrc, uv).g, texture2D(tSrc, uv - o).b); } else c = texture2D(tSrc, uv).rgb;
  if (fxaa > 0.) {
    vec3 n = texture2D(tSrc, uv + vec2(0., texel.y)).rgb, s = texture2D(tSrc, uv - vec2(0., texel.y)).rgb, e = texture2D(tSrc, uv + vec2(texel.x, 0.)).rgb, w = texture2D(tSrc, uv - vec2(texel.x, 0.)).rgb;
    float lc = lum(c), a = lum(n), b = lum(s), d = lum(e), f = lum(w);
    float mx = max(lc, max(max(a, b), max(d, f))), mn = min(lc, min(min(a, b), min(d, f)));
    if (mx - mn > mx * 0.15) c = mix(c, (n + s + e + w) * 0.25, 0.45);
  }
  c = occlude(safe(c, 256.), uv);
  if (dof > 0.) { vec4 b = texture2D(tDof, uv); float k = abs(coc(lin(uv))); c = mix(c, b.rgb, smoothstep(0.04, 0.4, max(k, b.a))); }
  if (vol > 0.) { vec4 v = texture2D(tVol, uv); c = mix(c, mistC, clamp(v.a * mist, 0., 0.8)) + v.rgb * vol; }
  c += texture2D(tBloom, uv).rgb * bloom;
  if (rays > 0.) c += texture2D(tRays, uv).r * rayCol * rays;
  c *= exposure * tint;
  c = aces(c);
  c = pow(c, vec3(1. / 2.2));
  float l = lum(c); c = mix(vec3(l), c, sat);
  c = mix(c, c * c * (3. - 2. * c), contrast);
  c += lift * (1. - l);
  float v = smoothstep(0.95, 0.25, length(cc * vec2(1., 0.85) * 1.25));
  c *= mix(1., v, vig);
  c = mix(c, vec3(0.6, 0.03, 0.02), hurt * (1. - v) * 0.9);
  c += flashCol * flash;
  c += (ign(gl_FragCoord.xy + fract(time) * 100.) - 0.5) * grain;
  gl_FragColor = vec4(c * fade, 1.);
}`;

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Gfx {
  constructor(canvas, q) {
    this.q = QUALITY[q] ?? QUALITY.medium; this.qName = q;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.q.post, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!new URLSearchParams(location.search).get('trailer') });
    if (this.q.post && !(r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'))) this.q = { ...this.q, post: false };
    r.debug.onShaderError = (gl, prog, vs, fs) => { canvas.dataset.shaderError = '1'; console.error('Shader failed:', gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)); };
    r.toneMapping = this.q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = this.q.shadow > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.dyn = 1; this.pmrem = new THREE.PMREMGenerator(r); this.envs = new Map();
    this.look = { exposure: 1, bloom: 0.5, thresh: 1, ao: 0.8, aoR: 0.8, sat: 1.05, contrast: 0.25, vig: 0.45, grain: 0.025, tint: [1, 1, 1], lift: [0, 0, 0], focus: 10, dof: 0, far: 0, rays: 0, rayCol: [1, 0.9, 0.7], sun: new THREE.Vector3(0, 1, 0), fade: 1, hurt: 0, ca: 0.3, flash: 0, flashCol: [1, 1, 1],
      gi: 1, contact: 1, air: null, stage: null };
    if (this.q.post) this.initPost();
    this.resize();
  }
  env(name, tex) { if (!this.envs.has(name)) this.envs.set(name, this.pmrem.fromEquirectangular(tex).texture); return this.envs.get(name); }
  initPost() {
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt({ depthBuffer: true, samples: this.q.msaa, depthTexture: new THREE.DepthTexture(4, 4) });
    this.mips = Array.from({ length: 5 }, () => rt()); this.aoRT = rt(); this.aoRT2 = rt(); this.rayRT = rt(); this.dofRT = rt(); this.dofRT2 = rt();
    const mk = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, ...o });
    const V2 = () => new THREE.Vector2(), V3 = () => new THREE.Vector3();
    const D = { tDepth: this.main.depthTexture, near: 0.1, far: 1000 }, VW = { ...D, proj: V2(), shift: V2() };
    const gi = this.q.gi;
    this.mAO = mk(GI([6, 10, 14][gi], [0, 8, 12][gi]), { ...VW, proj: V2(), shift: V2(), tSrc: this.main.texture, texel: V2(), radius: 1, bounce: 1, contact: 1, sunV: V3() });
    this.mBlur = mk(BLUR, { ...D, tSrc: null, dir: V2() });
    this.mDofPre = mk(DOFPRE, { ...D, tSrc: this.main.texture, tAO: this.aoRT.texture, ao: 0, texel: V2(), focus: 10, dof: 0, slack: 0.6 });
    this.mDof = mk(DOF([0, 12, 28, 40][this.q.dof]), { tSrc: this.dofRT.texture, texel: V2(), size: 6 });
    this.mDofPost = mk(DOFPOST, { tSrc: this.dofRT2.texture, texel: V2() });
    if (this.q.vol) {
      this.volRT = rt(); this.volRT2 = rt();
      this.mVol = mk(VOL(this.q.vol), { ...D, proj: V2(), shift: V2(), camW: new THREE.Matrix4(), shadowM: new THREE.Matrix4(), tShadow: null, tNoise: null, sunD: V3(), sunC: V3(), air: new THREE.Vector4(), reach: 60, lamps: 0,
        lp: [0, 1, 2, 3].map(() => new THREE.Vector4()), lc: [0, 1, 2, 3].map(V3) });
    }
    this.mBright = mk(BRIGHT, { tSrc: this.main.texture, thresh: 1, texel: V2() });
    this.mDown = mk(DOWN, { tSrc: null, texel: V2() });
    this.mUp = mk(UP, { tSrc: null, texel: V2(), k: 1 }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mRays = mk(RAYS, { ...D, tSrc: this.main.texture, sun: V2(), aspect: 1 });
    this.mFinal = mk(FINAL, { ...D, tSrc: this.main.texture, tBloom: this.mips[0].texture, tAO: this.aoRT.texture, tRays: this.rayRT.texture, tVol: this.volRT?.texture ?? this.aoRT.texture, tDof: this.dofRT.texture,
      texel: V2(), bloom: 0, ao: 0, vol: 0, mist: 0, exposure: 1, sat: 1, contrast: 0, vig: 0, grain: 0, time: 0, focus: 10, dof: 0, slack: 0.6, rays: 0, fade: 1, hurt: 0, ca: 0, fxaa: this.q.msaa ? 0 : 1, flash: 0,
      tint: V3(), lift: V3(), rayCol: V3(), flashCol: V3(), mistC: V3() });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.qcam = new THREE.Camera();
  }
  resize() {
    const w = innerWidth, h = innerHeight, full = Math.min(devicePixelRatio || 1, this.q.maxDpr) * this.q.scale;
    const dpr = (this.q.budget ? Math.min(full, Math.max(Math.min(full, this.q.scale), Math.sqrt(this.q.budget / (w * h)))) : full) * this.dyn;
    this.r.setPixelRatio(dpr); this.r.setSize(w, h, false);
    const W = this.W = Math.max(4, Math.floor(w * dpr)), H = this.H = Math.max(4, Math.floor(h * dpr));
    if (!this.main) return;
    this.main.setSize(W, H);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
    const k = this.q.gi ? 1 : 2;
    this.aoRT.setSize(W >> k, H >> k); this.aoRT2.setSize(W >> k, H >> k); this.rayRT.setSize(W >> 2, H >> 2);
    this.dofRT.setSize(W >> k, H >> k); this.dofRT2.setSize(W >> k, H >> k);
    if (this.volRT) { this.volRT.setSize(W >> 2, H >> 2); this.volRT2.setSize(W >> 2, H >> 2); }
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.quad, this.qcam); }
  blur(a, b, cam) {
    const u = this.mBlur.uniforms; u.near.value = cam.near; u.far.value = cam.far;
    u.tSrc.value = a.texture; u.dir.value.set(1 / a.width, 0); this.pass(this.mBlur, b);
    u.tSrc.value = b.texture; u.dir.value.set(0, 1 / a.height); this.pass(this.mBlur, a);
  }
  volume(cam, A, st) {
    const u = this.mVol.uniforms, sun = st.sun, map = sun.shadow.map?.texture;
    u.camW.value.copy(cam.matrixWorld); u.tShadow.value = map ?? null; u.shadowM.value.copy(sun.shadow.matrix); u.tNoise.value = st.S.noise;
    u.sunD.value.copy(st.sunDir); u.sunC.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity * (A.sun ?? 1));
    u.air.value.set(map ? A.density ?? 0 : 0, A.height ?? 10, A.base ?? 0, A.canopy ?? 0); u.reach.value = A.reach ?? 60;
    let n = 0;
    if (A.lamps) {
      const near = (st.lamps ?? []).filter(l => l.intensity > 0 && l.parent).map(l => [l, l.getWorldPosition(_v).distanceToSquared(cam.position)]).sort((a, b) => a[1] - b[1]);
      for (const [l] of near.slice(0, 4)) {
        l.getWorldPosition(_v); u.lp.value[n].set(_v.x, _v.y, _v.z, A.lamps * 0.002);
        u.lc.value[n].set(l.color.r, l.color.g, l.color.b).multiplyScalar(Math.min(l.intensity, 60)); n++;
      }
    }
    u.lamps.value = n;
    this.pass(this.mVol, this.volRT); this.blur(this.volRT, this.volRT2, cam);
  }
  // Compiled shaders outlive the scene that needed them, so the next scene starts without a stall.
  pin() { const P = this.r.info.programs; if (P.length === this.pinned) return; for (const p of P) if (!p.kept && P.length < 400) { p.kept = true; p.usedTimes++; } this.pinned = P.length; }
  // three forgets a custom shader's source once its last material goes, so one material of each kind stays behind.
  retain(scene) {
    const kept = this.kept ??= new Set();
    scene.traverse(o => {
      const m = o.material; if (!m?.isShaderMaterial || kept.size > 80 || !this.r.properties.get(m).currentProgram) return;
      const k = m.vertexShader + m.fragmentShader; if (kept.has(k)) return;
      kept.add(k); m.dispose = () => { for (const u of Object.values(m.uniforms)) if (u.value?.isTexture) u.value = null; };
    });
  }
  render(scene, cam, time) {
    const L = this.look, r = this.r;
    if (!this.main) { r.toneMappingExposure = L.exposure * L.fade; r.setRenderTarget(null); r.render(scene, cam); this.pin(); return; }
    r.setRenderTarget(this.main); r.render(scene, cam);
    this.pin();
    const set = (m, o) => { for (const k in o) m.uniforms[k].value = o[k]; };
    const e = cam.projectionMatrix.elements, view = m => { set(m, { near: cam.near, far: cam.far }); m.uniforms.proj.value.set(1 / e[0], 1 / e[5]); m.uniforms.shift.value.set(e[8], e[9]); };
    const lean = !this.q.gi && this.dyn < 0.8, ao = this.q.ao && L.ao > 0 && !lean;
    if (ao) {
      view(this.mAO); set(this.mAO, { radius: L.aoR, bounce: 1.6 * L.gi, contact: L.contact });
      this.mAO.uniforms.texel.value.set(1 / this.aoRT.width, 1 / this.aoRT.height); this.mAO.uniforms.sunV.value.copy(L.sun).transformDirection(cam.matrixWorldInverse);
      this.pass(this.mAO, this.aoRT); this.blur(this.aoRT, this.aoRT2, cam);
    }
    const vol = !!(this.mVol && L.air && L.stage);
    if (vol) { view(this.mVol); this.volume(cam, L.air, L.stage); }
    set(this.mBright, { thresh: L.thresh }); this.mBright.uniforms.texel.value.set(1 / this.W, 1 / this.H); this.pass(this.mBright, this.mips[0]);
    for (let i = 1; i < 5; i++) { const s = this.mips[i - 1]; this.mDown.uniforms.tSrc.value = s.texture; this.mDown.uniforms.texel.value.set(1 / s.width, 1 / s.height); this.pass(this.mDown, this.mips[i]); }
    r.autoClear = false;
    for (let i = 4; i > 0; i--) { const s = this.mips[i]; this.mUp.uniforms.tSrc.value = s.texture; this.mUp.uniforms.texel.value.set(0.5 / s.width, 0.5 / s.height); this.pass(this.mUp, this.mips[i - 1]); }
    r.autoClear = true;
    let rays = 0;
    if (this.q.rays && L.rays > 0) {
      const v = _w.copy(L.sun).multiplyScalar(1000).add(cam.position).project(cam);
      if (v.z < 1 && Math.abs(v.x) < 1.6 && Math.abs(v.y) < 1.6) {
        rays = L.rays * (vol ? 0.5 : 1) * Math.max(0, 1 - Math.max(Math.abs(v.x), Math.abs(v.y)) / 1.6);
        set(this.mRays, { near: cam.near, far: cam.far, aspect: cam.aspect }); this.mRays.uniforms.sun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); this.pass(this.mRays, this.rayRT);
      }
    }
    const dof = this.q.dof && !lean ? L.dof || L.far : 0, slack = L.dof ? 0.6 : 4;
    if (dof > 0) {
      const dw = 1 / this.dofRT.width, dh = 1 / this.dofRT.height;
      set(this.mDofPre, { near: cam.near, far: cam.far, ao: ao ? L.ao : 0, focus: L.focus, dof, slack }); this.mDofPre.uniforms.texel.value.set(dw / 4, dh / 4); this.pass(this.mDofPre, this.dofRT);
      set(this.mDof, { size: this.dofRT.height * 0.01 }); this.mDof.uniforms.texel.value.set(dw, dh); this.pass(this.mDof, this.dofRT2);
      this.mDofPost.uniforms.texel.value.set(dw / 2, dh / 2); this.pass(this.mDofPost, this.dofRT);
    }
    const u = this.mFinal.uniforms;
    set(this.mFinal, { near: cam.near, far: cam.far, bloom: L.bloom * 0.26, ao: ao ? L.ao : 0, vol: vol ? 1 : 0, mist: vol ? L.air.mist ?? 0 : 0, exposure: L.exposure, sat: L.sat, contrast: L.contrast, vig: L.vig, grain: L.grain, time, focus: L.focus, dof, slack, rays, fade: L.fade, hurt: L.hurt, ca: L.ca, flash: L.flash });
    if (vol) { const c = scene.fog?.color; if (c) u.mistC.value.set(c.r, c.g, c.b); }
    u.texel.value.set(1 / this.W, 1 / this.H); u.tint.value.fromArray(L.tint); u.lift.value.fromArray(L.lift); u.rayCol.value.fromArray(L.rayCol); u.flashCol.value.fromArray(L.flashCol);
    this.pass(this.mFinal, null);
  }
}
