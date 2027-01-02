// HDR post chain: ambient occlusion, contact shadows and bounced light, volumetric light,
// temporal antialiasing, bokeh depth of field, bloom, metered exposure, sharpening,
// ACES tone mapping and a grade for each place.
import * as THREE from 'three';
import { FINITE_GLSL } from './atmos.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `precision highp float; varying vec2 vUv;
uniform sampler2D tColor, tDepth; uniform vec2 uTexel; uniform float uNear, uFar;
float linZ(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
${FINITE_GLSL}
vec3 hdr(vec2 uv){ return finite3(texture2D(tColor, uv).rgb, vec3(0.0)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 8 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);
const LUM = 'float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }\n';

function pass(fs, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: HEAD + fs, uniforms, depthTest: false, depthWrite: false, ...extra });
}

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.tri);
    const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.common = { tColor: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 1000 } };
    const U = o => ({ ...this.common, ...o });
    this.params = { exposure: 1, bloom: 0.5, threshold: 1.1, ao: 1, shafts: 0, vignette: 0.28, sat: 1.08, contrast: 1.06, grain: 0.018, fade: 0, flash: new THREE.Vector3(), tint: new THREE.Vector3(1, 1, 1), lift: new THREE.Vector3(0, 0, 0), hurt: 0, desat: 0, focus: 10, range: 10, aoR: 0.8, dof: 0, aberr: 0.0008, bars: 0, contact: 0.45, gi: 0.35,
      vol: new THREE.Vector4(0, 0.15, 0, 0.5), volRange: new THREE.Vector4(0, 100, 1, 0), volSun: new THREE.Vector3(), volAmb: new THREE.Vector3(), lamps: [], shadow: null, noise: null,
      shade: new THREE.Vector3(0.95, 0.99, 1.06), glow: new THREE.Vector3(1.03, 1.0, 0.96), meter: 0, meterKey: 0.16, lens: 0, sharp: 0.5, blur: 0, daze: 0, dt: 1 / 60 };
    this.taa = !!q.taa && hdr; this.hdr = hdr; this.frame = 0; this.fresh = true;
    this.prevVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.prevAt = new THREE.Vector3();

    const NS = q.ao || 8, CS = q.contact || 0, GI = this.gi = !!q.gi && hdr;
    const VIEW = `uniform vec4 uProj;
vec2 snap(vec2 uv){ return (floor(uv / uTexel) + 0.5) * uTexel; }
vec3 vat(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0 + uProj.zw) * uProj.xy * z, -z); }
vec3 vpos(vec2 uv){ uv = snap(uv); return vat(uv, linZ(texture2D(tDepth, uv).x)); }
vec2 vuv(vec3 p){ return (p.xy / (-p.z * uProj.xy) - uProj.zw) * 0.5 + 0.5; }
`;
    this.proj = { value: new THREE.Vector4() };
    // Samples snap to depth texel centres, or flat ground seen at a slant would shade itself in stripes.
    // rgb: light bounced from nearby surfaces. a: how open the point is to sky and sun.
    this.aoMat = pass(`${VIEW}uniform float uSeed; uniform vec2 uFade; uniform float uAspect, uScale, uRadius, uContact, uGi; uniform vec3 uL;
void main(){
  vec2 uv = snap(vUv + uTexel * 0.25);
  float d = texture2D(tDepth, uv).x; if (d >= 0.9999) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 p = vpos(uv);
  float R = uRadius;
  float sr = R / (-p.z * uScale) * 0.5;
  float keep = smoothstep(3.0, 8.0, sr / uTexel.y) * (1.0 - smoothstep(uFade.x, uFade.y, -p.z));
  if (keep <= 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 px = vpos(uv + vec2(uTexel.x, 0.0)) - p, nx = p - vpos(uv - vec2(uTexel.x, 0.0));
  vec3 py = vpos(uv + vec2(0.0, uTexel.y)) - p, ny = p - vpos(uv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(px.z) < abs(nx.z) ? px : nx, abs(py.z) < abs(ny.z) ? py : ny));
  float bias = 0.03 * R + p.z * p.z / uNear * 4e-7;
  float rnd = ign(gl_FragCoord.xy + uSeed * 5.588), a0 = rnd * 6.2831, occ = 0.0;
  vec3 gi = vec3(0.0);
  for (int i = 0; i < ${NS}; i++) {
    float f = (float(i) + 0.5) / ${NS}.0, a = a0 + float(i) * 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * f * sr * vec2(1.0 / uAspect, 1.0);
    vec3 v = vpos(uv + o) - p; float vv = dot(v, v);
    occ += max(0.0, dot(v, n) - bias - 0.06 * sqrt(vv)) / (vv + 0.02 * R * R) * step(vv, R * R * 4.0);
${GI ? `    if (i % 2 == 0) {
      vec2 g = uv + vec2(-sin(a) / uAspect, cos(a)) * (0.8 + f * 2.6) * sr;
      vec3 w = vpos(g) - p; float ww = dot(w, w) + 1e-4; float cs = max(dot(w, n) * inversesqrt(ww), 0.0);
      gi += min(hdr(g), vec3(4.0)) * cs / (1.0 + ww / (R * R * 6.0));
    }` : ''}
  }
  float ao = clamp(1.0 - occ * R * ${(2.5 / NS).toFixed(4)} * 0.9, 0.0, 1.0);
${CS ? `  // contact shadow: a short march toward the sun catches what the shadow map is too coarse to hold
  float nl = dot(n, uL), sh = 1.0;
  if (nl > 0.05 && uContact > 0.0) {
    float len = R * 0.7, thick = R * 0.35; vec3 s0 = p + n * (bias * 1.5 + 0.01 * R);
    for (int i = 0; i < ${CS}; i++) {
      float t = (float(i) + rnd) / ${CS}.0; vec3 s = s0 + uL * (t * t * 0.5 + t * 0.5) * len;
      vec2 su = vuv(s); float dz = -s.z - linZ(texture2D(tDepth, su).x);
      if (dz > bias && dz < thick) { sh = mix(0.0, 1.0, t * t); break; }
    }
    sh = mix(1.0, sh, uContact * smoothstep(0.05, 0.3, nl));
  }
  ao *= sh;` : ''}
  gl_FragColor = vec4(gi * ${(2 / NS).toFixed(4)} * uGi * keep, mix(1.0, ao, keep));
}`, U({ uProj: this.proj, uSeed: { value: 0 }, uFade: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uScale: { value: 1 }, uRadius: { value: 0.9 }, uContact: { value: 0.5 }, uGi: { value: 1 }, uL: { value: new THREE.Vector3(0, 1, 0) } }));
    this.blurMat = pass(`uniform sampler2D tAO; uniform vec2 uDir; uniform float uTol;
void main(){ float z = linZ(texture2D(tDepth, vUv).x), w = 0.0; vec4 s = vec4(0.0);
for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float zz = linZ(texture2D(tDepth, uv).x);
  float k = exp(-float(i * i) * 0.15) * max(0.0, 1.0 - abs(zz - z) / uTol); s += texture2D(tAO, uv) * k; w += k; }
gl_FragColor = w > 1e-4 ? s / w : texture2D(tAO, vUv); }`, U({ tAO: { value: null }, uDir: { value: new THREE.Vector2() }, uTol: { value: 1.5 } }));

    // Volumetric light: sunlight scattered by the air wherever the shadow map says it reaches,
    // and the glow that hangs around each lamp.
    const VS_N = q.vol || 8, NL = 6;
    this.volMat = pass(`${VIEW}uniform sampler2DShadow tShadow; uniform sampler2D tNoise; uniform mat4 uCamW, uShadowM; uniform vec3 uSunD, uSunC, uAmb;
uniform float uSeed; uniform vec4 uVol; uniform vec4 uRangeV; uniform float uTime; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}];
void main(){
  float d = texture2D(tDepth, vUv).x; float z = min(linZ(d), uRangeV.y);
  vec3 vp = vat(vUv, z); vec3 ro = uCamW[3].xyz; vec3 rd = mat3(uCamW) * vp; float len = length(rd); rd /= len;
  float t0 = min(uRangeV.x, len), t1 = min(len, uRangeV.y);
  vec3 acc = vec3(0.0); float trans = 1.0;
  if (t1 > t0 && uVol.x > 0.0) {
    float dt = (t1 - t0) / ${VS_N}.0, j = ign(gl_FragCoord.xy + uSeed * 5.588);
    float mu = dot(rd, uSunD), g = uVol.w;
    float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.25 + 0.35;
    for (int i = 0; i < ${VS_N}; i++) {
      vec3 p = ro + rd * (t0 + (float(i) + j) * dt);
      float hgt = max(p.y - uVol.z, 0.0);
      float nz = textureLod(tNoise, p.xz * 0.035 + vec2(uTime * 0.006, p.y * 0.05 + uTime * 0.004), 0.0).r;
      float den = uVol.x * exp(-hgt * uVol.y) * (0.35 + 1.3 * nz);
      vec4 sc = uShadowM * vec4(p, 1.0); sc.xyz /= sc.w;
      vec2 e = abs(sc.xy - 0.5); float inside = 1.0 - smoothstep(0.25, 0.5, max(e.x, e.y));
      float vis = mix(uRangeV.z, texture(tShadow, sc.xyz), inside);
      float a = 1.0 - exp(-den * dt);
      acc += trans * a * (uSunC * vis * phase + uAmb);
      trans *= 1.0 - a * 0.3;
    }
  }
  for (int i = 0; i < ${NL}; i++) {
    if (uLP[i].w <= 0.0) continue;
    vec3 l = uLP[i].xyz - ro; float tc = dot(l, rd); float h = sqrt(max(dot(l, l) - tc * tc, 0.0) + 0.25);
    float R = uLP[i].w; if (h > R) continue;
    float s = (atan((len - tc) / h) - atan((min(uRangeV.x * 0.5, len) - tc) / h)) / h;
    acc += uLC[i] * s / (1.0 + h * h * 0.5) * (1.0 - smoothstep(R * 0.2, R, h)) * uRangeV.w;
  }
  gl_FragColor = vec4(min(acc, vec3(8.0)), trans);
}`, U({ uProj: this.proj, tShadow: { value: null }, tNoise: { value: null }, uCamW: { value: new THREE.Matrix4() }, uShadowM: { value: new THREE.Matrix4() }, uSunD: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Vector3() },
      uSeed: { value: 0 }, uVol: { value: new THREE.Vector4() }, uRangeV: { value: new THREE.Vector4() }, uTime: { value: 0 }, uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) } }));

    this.preMat = pass(`uniform float uThr; uniform vec2 uSun; uniform float uShaft;
vec3 tap(vec2 o){ vec3 c = hdr(vUv + o * uTexel); return clamp(c, 0.0, 40.0); }
void main(){ vec3 c = (tap(vec2(-1.,-1.)) + tap(vec2(1.,-1.)) + tap(vec2(-1.,1.)) + tap(vec2(1.,1.))) * 0.25;
if (!(c.r < 1e4)) c = vec3(0.0);
float l = max(c.r, max(c.g, c.b)); float k = clamp(l - uThr + 0.5, 0.0, 1.0); k = k * k * 0.5; k = max(k, l - uThr) / max(l, 1e-4);
float sky = step(0.99999, texture2D(tDepth, vUv).x);
gl_FragColor = vec4(c * k, sky * min(l, 4.0)); }`, U({ uThr: { value: 1 }, uSun: { value: new THREE.Vector2() }, uShaft: { value: 0 } }));
    this.downMat = pass(`uniform sampler2D tSrc; uniform vec2 uT;
void main(){ vec4 c = texture2D(tSrc, vUv) * 4.0; c += texture2D(tSrc, vUv + uT * vec2(-1.,-1.)); c += texture2D(tSrc, vUv + uT * vec2(1.,-1.)); c += texture2D(tSrc, vUv + uT * vec2(-1.,1.)); c += texture2D(tSrc, vUv + uT * vec2(1.,1.)); gl_FragColor = c / 8.0; }`,
      U({ tSrc: { value: null }, uT: { value: new THREE.Vector2() } }));
    this.upMat = pass(`uniform sampler2D tSrc; uniform vec2 uT; uniform float uK;
void main(){ vec4 c = vec4(0.0);
c += texture2D(tSrc, vUv + uT * vec2(-1.,0.)) + texture2D(tSrc, vUv + uT * vec2(1.,0.)) + texture2D(tSrc, vUv + uT * vec2(0.,1.)) + texture2D(tSrc, vUv + uT * vec2(0.,-1.));
c *= 2.0; c += texture2D(tSrc, vUv + uT * vec2(-1.,-1.)) + texture2D(tSrc, vUv + uT * vec2(1.,-1.)) + texture2D(tSrc, vUv + uT * vec2(-1.,1.)) + texture2D(tSrc, vUv + uT * vec2(1.,1.));
gl_FragColor = vec4(c.rgb / 12.0 * uK, 1.0); }`, U({ tSrc: { value: null }, uT: { value: new THREE.Vector2() }, uK: { value: 1 } }), { blending: THREE.AdditiveBlending, transparent: true });
    const SS = q.shafts || 16;
    this.shaftMat = pass(`uniform sampler2D tSrc; uniform vec2 uSun; uniform float uAspect;
void main(){ vec2 d = (uSun - vUv); float L = length(d * vec2(uAspect, 1.0)); d /= max(1.0, L / 0.9);
vec2 st = d / ${SS}.0; vec2 uv = vUv + st * ign(gl_FragCoord.xy); float s = 0.0, w = 1.0;
for (int i = 0; i < ${SS}; i++) { uv += st; float r = length((uv - uSun) * vec2(uAspect, 1.0)); s += texture2D(tSrc, uv).a * w * smoothstep(0.75, 0.0, r); w *= ${(0.965 ** (24 / SS)).toFixed(4)}; }
gl_FragColor = vec4(vec3(s / ${SS}.0), 1.0); }`, U({ tSrc: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 } }));

    // Lay occlusion, bounce and scattered light over the picture.
    this.mixMat = pass(`${LUM}uniform sampler2D tAO, tVol; uniform float uAO, uVolK; uniform vec2 uVolT;
void main(){
  vec3 col = hdr(vUv);
  if (uAO > 0.0) {
    vec4 g = texture2D(tAO, vUv); float l0 = lum(col);
    // bounced light takes on the hue of what receives it
    vec3 hue = mix(vec3(1.0), col / max(l0, 1e-3), 0.6);
    float o = mix(1.0, g.a, uAO * (1.0 - smoothstep(1.0, 4.0, l0)));
    // light bouncing inside a crevice keeps it from going grey (Jimenez)
    vec3 al = clamp(hue * 0.4, 0.0, 1.0), A = 2.0404 * al - 0.3324, B = -4.7951 * al + 0.6417, C = 2.7552 * al + 0.6903;
    col *= max(vec3(o), ((o * A + B) * o + C) * o);
    col += g.rgb * hue * clamp(0.15 + l0 * 1.5, 0.0, 0.8);
  }
  if (uVolK > 0.0) {
    vec4 v = (texture2D(tVol, vUv + uVolT * vec2(-0.7, -0.7)) + texture2D(tVol, vUv + uVolT * vec2(0.7, -0.7)) + texture2D(tVol, vUv + uVolT * vec2(-0.7, 0.7)) + texture2D(tVol, vUv + uVolT * vec2(0.7, 0.7))) * 0.25;
    col = col * mix(1.0, v.a, uVolK) + v.rgb * uVolK;
  }
  gl_FragColor = vec4(col, 1.0);
}`, U({ tAO: { value: null }, tVol: { value: null }, uAO: { value: 0 }, uVolK: { value: 0 }, uVolT: { value: new THREE.Vector2() } }));

    // Temporal antialiasing: fold each jittered frame into the history, reprojected through the depth buffer.
    this.taaMat = pass(`${LUM}uniform sampler2D tHist; uniform mat4 uReproj; uniform float uKeep, uExp;
vec3 pack(vec3 c){ c *= uExp; c /= 1.0 + lum(c); return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 unpack(vec3 y){ vec3 c = max(vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z), 0.0); return c / max(1.0 - lum(c), 0.01) / uExp; }
vec3 hist(vec2 uv){ // Catmull-Rom in five taps
  vec2 sz = 1.0 / uTexel, p = uv * sz, t = floor(p - 0.5) + 0.5, f = p - t;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
  vec2 a = (t - 1.0) * uTexel, b = (t + 2.0) * uTexel, c = (t + w2 / w12) * uTexel;
  vec3 r = texture2D(tHist, vec2(c.x, a.y)).rgb * w12.x * w0.y + texture2D(tHist, vec2(a.x, c.y)).rgb * w0.x * w12.y + texture2D(tHist, c).rgb * w12.x * w12.y
    + texture2D(tHist, vec2(b.x, c.y)).rgb * w3.x * w12.y + texture2D(tHist, vec2(c.x, b.y)).rgb * w12.x * w3.y;
  return finite3(max(r / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0), vec3(0.0));
}
void main(){
  vec3 cur = hdr(vUv);
  if (uKeep <= 0.0) { gl_FragColor = vec4(cur, 1.0); return; }
  vec3 c0 = pack(cur), m1 = c0, m2 = c0 * c0, lo = c0, hi = c0;
  float d = texture2D(tDepth, vUv).x; vec2 at = vUv;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) continue;
    vec2 uv = vUv + vec2(x, y) * uTexel; vec3 c = pack(hdr(uv));
    m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c);
    float z = texture2D(tDepth, uv).x; if (z < d) { d = z; at = uv; }
  }
  vec4 q = uReproj * vec4(vec3(at, d) * 2.0 - 1.0, 1.0);
  vec2 vel = q.xy / q.w * 0.5 + 0.5 - at, uv = vUv + vel;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) { gl_FragColor = vec4(cur, 1.0); return; }
  vec3 mean = m1 / 9.0, sd = sqrt(max(m2 / 9.0 - mean * mean, 0.0));
  float speed = length(vel / uTexel);
  vec3 ext = sd * mix(1.25, 0.9, saturate01(speed / 8.0));
  lo = max(lo, mean - ext); hi = min(hi, mean + ext);
  vec3 h = pack(hist(uv)), mid = (lo + hi) * 0.5, half_ = (hi - lo) * 0.5 + 1e-4, off = h - mid, u = abs(off / half_);
  float k = max(u.x, max(u.y, u.z)); if (k > 1.0) h = mid + off / k;
  float keep = uKeep * mix(1.0, 0.85, saturate01(speed / 12.0));
  gl_FragColor = vec4(unpack(mix(c0, h, keep)), 1.0);
}`.replace('uniform sampler2D tHist;', '#define saturate01(x) clamp(x, 0.0, 1.0)\nuniform sampler2D tHist;'), U({ tHist: { value: null }, uReproj: { value: new THREE.Matrix4() }, uKeep: { value: 0 }, uExp: { value: 1 } }));

    // Depth of field. uLens: focus distance, depth kept sharp, falloff, largest blur as a share of the height.
    const COC = `uniform vec4 uLens;
float coc(float z){ float o = z - uLens.x, e = max(abs(o) - uLens.y, 0.0) / uLens.z; return sign(o) * min(e, 1.0) * (o < 0.0 ? 0.8 : 1.0) * (z > uFar * 0.98 ? 0.6 : 1.0); }
`;
    this.cocMat = pass(`${COC}void main(){
  vec3 c = vec3(0.0); float n = 0.0, f = 0.0;
  for (int i = 0; i < 4; i++) { vec2 uv = vUv + (vec2(i & 1, i >> 1) - 0.5) * uTexel; c += min(hdr(uv), vec3(24.0)); float k = coc(linZ(texture2D(tDepth, uv).x)); n = min(n, k); f += k; }
  gl_FragColor = vec4(c * 0.25, n < -0.1 ? n : f * 0.25);
}`, U({ uLens: { value: new THREE.Vector4() } }));
    const DN = q.dof || 16;
    this.dofMat = pass(`uniform sampler2D tSrc; uniform vec2 uT; uniform float uMax, uAspect, uSeed;
void main(){
  vec4 c = texture2D(tSrc, vUv); float r0 = abs(c.a);
  vec3 acc = c.rgb; float w = 1.0, near = max(-c.a, 0.0), nw = 1.0, a0 = ign(gl_FragCoord.xy + uSeed * 5.588) * 6.2831;
  for (int i = 0; i < ${DN}; i++) {
    float f = sqrt((float(i) + 0.5) / ${DN}.0), a = a0 + float(i) * 2.39996;
    vec4 s = texture2D(tSrc, vUv + vec2(cos(a) / uAspect, sin(a)) * f * uMax);
    float r = abs(s.a);
    if (s.a > c.a) r = min(r, r0 * 2.0); // what lies behind cannot spill over what is in front
    float k = smoothstep(f - 0.08, f + 0.08, r);
    acc += s.rgb * k; w += k;
    near += max(-s.a, 0.0); nw += 1.0;
  }
  float cover = clamp(near / nw * 2.2, 0.0, 1.0);
  gl_FragColor = vec4(acc / w, cover);
}`, U({ tSrc: { value: null }, uT: { value: new THREE.Vector2() }, uMax: { value: 0.01 }, uAspect: { value: 1 }, uSeed: { value: 0 } }));
    this.softMat = pass('uniform sampler2D tSrc; uniform vec2 uT; void main(){ gl_FragColor = (texture2D(tSrc, vUv + uT * vec2(-0.5, -0.5)) + texture2D(tSrc, vUv + uT * vec2(0.5, -0.5)) + texture2D(tSrc, vUv + uT * vec2(-0.5, 0.5)) + texture2D(tSrc, vUv + uT * vec2(0.5, 0.5))) * 0.25; }', U({ tSrc: { value: null }, uT: { value: new THREE.Vector2() } }));

    // Metering: the log-average brightness of the frame, weighted to its middle, eased over time.
    this.meterMat = pass(`${LUM}void main(){ float s = 0.0; for (int i = 0; i < 4; i++) { vec2 o = (vec2(i & 1, i >> 1) - 0.5) / 64.0; s += log2(clamp(lum(hdr(vUv + o)), 0.004, 6.0)); }
  vec2 c = (vUv - vec2(0.5, 0.55)) * vec2(1.3, 1.6); float w = 0.15 + exp(-dot(c, c) * 4.0); gl_FragColor = vec4(s * 0.25 * w, w, 0.0, 1.0); }`, U({}));
    this.adaptMat = pass(`uniform sampler2D tM, tPrev; uniform vec4 uM; // key, strength, rate, unused
void main(){ vec2 s = vec2(0.0); for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) s += texture2D(tM, (vec2(x, y) + 0.5) / 8.0).rg;
  float avg = s.x / max(s.y, 1e-4), want = clamp((log2(uM.x) - avg) * uM.y, -0.8, 0.8);
  float was = texture2D(tPrev, vec2(0.5)).r; if (!(abs(was) < 4.0)) was = want;
  gl_FragColor = vec4(mix(was, want, uM.z), avg, 0.0, 1.0); }`, U({ tM: { value: null }, tPrev: { value: null }, uM: { value: new THREE.Vector4() } }));

    this.finalMat = pass(`${COC}uniform sampler2D tBloom, tShaft, tDof, tExp; uniform mat4 uReproj; uniform float uBlur, uSharp, uLensOn, uMeter, uDaze;
uniform float uExp, uBloom, uShaft, uVig, uSat, uCon, uGrain, uTime, uFade, uHurt, uDesat, uAb, uAspect, uBars, uFxaa;
uniform vec3 uFlash, uTint, uLift, uShaftCol, uShade, uGlow;
vec3 aces(vec3 x){ // ACES fit (Hill)
  x = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
  x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * x, 0.0, 1.0); }
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 tm(vec2 uv){ vec3 c = hdr(uv) * uExp; return c / (1.0 + c); }
vec3 untm(vec3 o){ return o / max(1.0 - o, 0.02) / uExp; }
vec3 fxaa(vec2 uv){
  vec3 m = tm(uv); float lm = lum(m), a = lum(tm(uv + uTexel * vec2(-1.,-1.))), b = lum(tm(uv + uTexel * vec2(1.,-1.))), c = lum(tm(uv + uTexel * vec2(-1.,1.))), d = lum(tm(uv + uTexel * vec2(1.,1.)));
  float lo = min(lm, min(min(a,b),min(c,d))), hi = max(lm, max(max(a,b),max(c,d)));
  if (hi - lo < max(0.04, hi * 0.12)) return hdr(uv);
  vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
  float red = max((a + b + c + d) * 0.03125, 1.0 / 128.0);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -6.0, 6.0) * uTexel;
  vec3 A = 0.5 * (tm(uv + dir * -0.1667) + tm(uv + dir * 0.1667)), B = A * 0.5 + 0.25 * (tm(uv - dir * 0.5) + tm(uv + dir * 0.5));
  float lb = lum(B); return untm((lb < lo || lb > hi) ? A : B); }
// contrast-adaptive sharpening, which gives back what temporal blending softens
vec3 sharpen(vec2 uv){
  vec3 m = tm(uv), n = tm(uv + vec2(0.0, uTexel.y)), s = tm(uv - vec2(0.0, uTexel.y)), e = tm(uv + vec2(uTexel.x, 0.0)), w = tm(uv - vec2(uTexel.x, 0.0));
  vec3 lo = min(m, min(min(n, s), min(e, w))), hi = max(m, max(max(n, s), max(e, w)));
  vec3 amp = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0)), k = -amp * mix(0.0, 0.18, uSharp);
  return untm(clamp((m + (n + s + e + w) * k) / (1.0 + 4.0 * k), 0.0, 0.98)); }
void main(){
  vec2 uv = vUv, cc = uv - 0.5;
  vec3 col = uFxaa > 0.5 ? fxaa(uv) : uSharp > 0.0 ? sharpen(uv) : hdr(uv);
  float d = texture2D(tDepth, uv).x;
  if (uBlur > 0.0) { // a little blur along the camera's own motion
    vec4 q = uReproj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); vec2 v = (uv - (q.xy / q.w * 0.5 + 0.5)) * uBlur;
    float l = length(v); if (l > 0.002) { v *= min(l, 0.02) / l; float j = ign(gl_FragCoord.xy); vec3 s = col;
      for (int i = 0; i < 6; i++) s += min(hdr(uv + v * ((float(i) + j) / 6.0 - 0.5)), vec3(16.0)); col = s / 7.0; }
  }
  if (uAb > 0.0) { vec2 o = cc * dot(cc, cc) * uAb * 8.0; col.r = mix(col.r, hdr(uv + o).r, 0.7); col.b = mix(col.b, hdr(uv - o).b, 0.7); }
  if (uLensOn > 0.5) {
    vec4 b = texture2D(tDof, uv); float k = abs(coc(linZ(d)));
    col = mix(col, b.rgb, max(smoothstep(0.04, 0.3, max(k, b.a)), min(1.0, uDaze * 3.0)));
  }
  col += texture2D(tBloom, uv).rgb * uBloom * (1.0 + uDaze * 2.5);
  if (uShaft > 0.0) col += texture2D(tShaft, uv).r * uShaftCol * uShaft;
  float ex = uExp; if (uMeter > 0.5) ex *= exp2(texture2D(tExp, vec2(0.5)).r);
  col *= ex * uTint; col += uFlash;
  col = aces(col * 1.25);
  col = col * (1.0 - uLift) + uLift;
  float l = lum(col);
  col = mix(vec3(l), col, uSat * (1.0 - uDesat));
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  // contrast about the middle, with a soft toe so that blacks keep a little detail
  vec3 g = (col - 0.5) * (1.0 + (uCon - 1.0) * 0.8) + 0.5;
  vec3 toe = 0.05 * exp((g - 0.05) / 0.05); g = clamp(mix(g, toe, step(g, vec3(0.05))), 0.0, 1.0);
  col = mix(g, g * g * (3.0 - 2.0 * g), (uCon - 1.0));
  float l2 = lum(col);
  col *= mix(uShade, uGlow, smoothstep(0.12, 0.75, l2));
  float v = length(cc * vec2(1.0, 0.85));
  col *= 1.0 - uVig * smoothstep(0.3, 0.85, v);
  col = mix(col, vec3(0.55, 0.02, 0.0), uHurt * smoothstep(0.25, 0.75, v));
  col += (ign(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
  if (uDaze > 0.0) { // seen through half-closed lids
    float open = mix(0.75, 0.13, uDaze) + 0.02 * sin(uTime * 0.9) * uDaze;
    float arch = open * (1.0 - 2.2 * cc.x * cc.x), e = abs(cc.y - 0.03) - arch;
    float lid = smoothstep(0.07, -0.09, e);
    vec3 seen = col * mix(vec3(1.0), vec3(1.1, 0.86, 0.72), uDaze * uDaze);
    vec3 shut = vec3(0.16, 0.05, 0.03) * exp(-max(e, 0.0) * 9.0) * (0.6 + l2);
    col = mix(shut, seen, lid);
  }
  col *= 1.0 - uFade;
  if (abs(cc.y) > 0.5 - uBars) col = vec3(0.0);
  gl_FragColor = vec4(col, 1.0);
}`, U({ ...Object.fromEntries(['tBloom', 'tShaft', 'tDof', 'tExp', 'uBlur', 'uSharp', 'uDaze', 'uLensOn', 'uMeter', 'uExp', 'uBloom', 'uShaft', 'uVig', 'uSat', 'uCon', 'uGrain', 'uTime', 'uFade', 'uHurt', 'uDesat', 'uAb', 'uAspect', 'uBars', 'uFxaa', 'uFlash', 'uTint', 'uLift', 'uShaftCol', 'uShade', 'uGlow'].map(k => [k, { value: 0 }])), uLens: this.cocMat.uniforms.uLens, uReproj: this.taaMat.uniforms.uReproj }));
    this.shaftCol = new THREE.Vector3(1, 0.8, 0.6);
    this.sunV = new THREE.Vector3(); this.targets = [];
  }

  rt(w, h, o = {}) {
    const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: this.type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
    this.targets.push(t); return t;
  }
  setSize(w, h) {
    this.dispose(); this.w = w; this.h = h;
    const depth = new THREE.DepthTexture(w, h); depth.type = THREE.UnsignedIntType;
    this.main = this.rt(w, h, { depthBuffer: true, depthTexture: depth, samples: this.q.msaa || 0 });
    this.common.tColor.value = this.main.texture; this.common.tDepth.value = depth; this.common.uTexel.value.set(1 / w, 1 / h);
    this.lit = this.rt(w, h); this.fresh = true;
    if (this.taa) this.hist = [this.rt(w, h), this.rt(w, h)];
    if (this.q.dof && this.hdr) { this.dof1 = this.rt(w / 2, h / 2); this.dof2 = this.rt(w / 2, h / 2); }
    if (this.hdr) { this.meterRT = this.rt(32, 32, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.exp = [this.rt(1, 1), this.rt(1, 1)]; }
    const aoT = { type: this.gi ? THREE.HalfFloatType : THREE.UnsignedByteType }, ad = this.q.aoDiv || 2;
    if (this.q.ao) { this.ao1 = this.rt(w / ad, h / ad, aoT); this.ao2 = this.rt(w / ad, h / ad, aoT); }
    if (this.q.vol) { const vd = this.q.volDiv || 4; this.vol1 = this.rt(w / vd, h / vd); this.vol2 = this.rt(w / vd, h / vd); }
    this.mips = []; let mw = w / 2, mh = h / 2;
    for (let i = 0; i < (this.q.bloom || 5); i++) { this.mips.push(this.rt(mw, mh)); mw /= 2; mh /= 2; }
    if (this.q.shafts) { this.skyRT = this.rt(w / 4, h / 4); this.shaftRT = this.rt(w / 4, h / 4); }
  }
  dispose() { for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); } this.targets = []; }
  draw(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  /** Forget earlier frames, after a cut. */
  cut() { this.fresh = true; }

  render(scene, camera, sunDir, time) {
    const r = this.r, P = this.params, m = camera.projectionMatrix.elements;
    this.common.uNear.value = camera.near; this.common.uFar.value = camera.far;
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.prevAt.distanceTo(camera.position) > Math.max(1.5, P.range * 0.6)) this.fresh = true;
    this.prevAt.copy(camera.position);
    const fresh = this.fresh; this.fresh = false;
    if (fresh) this.frame = 0;
    this.taaMat.uniforms.uReproj.value.copy(this.vp).invert().premultiply(fresh ? this.vp : this.prevVP);
    this.prevVP.copy(this.vp);
    const seed = this.taa ? this.frame % 64 : 0;
    const m8 = m[8], m9 = m[9];
    if (this.taa) { const [jx, jy] = JITTER[this.frame % 8]; m[8] += jx * 2 / this.w; m[9] += jy * 2 / this.h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    const auto = r.autoClear; r.autoClear = false;
    this.proj.value.set(1 / m[0], 1 / m[5], m[8], m[9]);
    if (this.taa) { m[8] = m8; m[9] = m9; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
    this.common.tColor.value = this.main.texture;
    this.aoMat.uniforms.uSeed.value = this.volMat.uniforms.uSeed.value = this.dofMat.uniforms.uSeed.value = seed;
    const b = this.blurMat.uniforms; b.uTol.value = Math.max(0.4, P.aoR * 1.5);
    if (this.q.ao) {
      const u = this.aoMat.uniforms; u.uAspect.value = camera.aspect; u.uRadius.value = P.aoR; u.uScale.value = Math.tan(camera.fov * Math.PI / 360);
      u.uFade.value.set(P.focus + Math.max(P.range * 1.5, 20), P.focus + Math.max(P.range * 3, 45));
      u.uL.value.copy(sunDir).transformDirection(camera.matrixWorldInverse); u.uContact.value = P.contact; u.uGi.value = P.gi;
      this.draw(this.aoMat, this.ao1);
      b.tAO.value = this.ao1.texture; b.uDir.value.set(1.5 / this.ao1.width, 0); this.draw(this.blurMat, this.ao2);
      b.tAO.value = this.ao2.texture; b.uDir.value.set(0, 1.5 / this.ao1.height); this.draw(this.blurMat, this.ao1);
    }
    const vol = !!(this.q.vol && P.shadow?.map && P.noise && (P.vol.x > 0 || P.volRange.w > 0));
    if (vol) {
      const u = this.volMat.uniforms;
      u.tShadow.value = P.shadow.map.depthTexture; u.uShadowM.value.copy(P.shadow.matrix); u.tNoise.value = P.noise; u.uCamW.value.copy(camera.matrixWorld);
      u.uSunD.value.copy(sunDir); u.uSunC.value.copy(P.volSun); u.uAmb.value.copy(P.volAmb); u.uVol.value.copy(P.vol); u.uRangeV.value.copy(P.volRange); u.uTime.value = time;
      for (let i = 0; i < 6; i++) {
        const l = P.lamps[i];
        if (l && l.intensity > 0) { u.uLP.value[i].set(l.position.x, l.position.y, l.position.z, l.distance * 0.6); u.uLC.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity); }
        else u.uLP.value[i].w = 0;
      }
      this.draw(this.volMat, this.vol1);
      b.uTol.value = Math.max(4, P.range);
      b.tAO.value = this.vol1.texture; b.uDir.value.set(1.2 / this.vol1.width, 0); this.draw(this.blurMat, this.vol2);
      b.tAO.value = this.vol2.texture; b.uDir.value.set(0, 1.2 / this.vol1.height); this.draw(this.blurMat, this.vol1);
    }
    const x = this.mixMat.uniforms;
    x.tVol.value = vol ? this.vol1.texture : null; x.uVolK.value = vol ? 1 : 0; x.uVolT.value.set(vol ? 1 / this.vol1.width : 0, vol ? 1 / this.vol1.height : 0);
    x.tAO.value = this.ao1?.texture || null; x.uAO.value = this.q.ao ? P.ao : 0;
    this.draw(this.mixMat, this.lit); this.common.tColor.value = this.lit.texture;
    if (this.taa) {
      const t = this.taaMat.uniforms; this.hist.reverse();
      t.tHist.value = this.hist[1].texture; t.uExp.value = P.exposure;
      t.uKeep.value = fresh ? 0 : Math.min(0.9, this.frame / (this.frame + 1));
      this.draw(this.taaMat, this.hist[0]); this.common.tColor.value = this.hist[0].texture;
    }
    this.frame++;
    const meter = this.hdr && P.meter > 0;
    if (meter) {
      this.draw(this.meterMat, this.meterRT); this.exp.reverse();
      const t = this.adaptMat.uniforms; t.tM.value = this.meterRT.texture; t.tPrev.value = this.exp[1].texture;
      t.uM.value.set(P.meterKey / P.exposure, P.meter, fresh || !this.metered ? 1 : 1 - Math.exp(-P.dt * 1.5), 0);
      this.draw(this.adaptMat, this.exp[0]);
    }
    this.metered = meter;
    const lens = !!this.dof1 && (P.dof > 0 || P.daze > 0);
    if (lens) {
      // story shots use a lens whose depth shrinks as the camera closes in; puzzles keep a wide safe zone
      const most = P.lens ? 0.011 * P.dof : 0.012 * P.dof;
      if (P.daze > 0.05) this.cocMat.uniforms.uLens.value.set(0.01, 0, 0.01, 0.05 * P.daze);
      else if (P.lens) this.cocMat.uniforms.uLens.value.set(P.focus, P.range * 0.45, P.range * 2.2 / P.lens, most);
      else this.cocMat.uniforms.uLens.value.set(P.focus, P.range * 0.7, P.range, most);
      this.draw(this.cocMat, this.dof1);
      const t = this.dofMat.uniforms; t.tSrc.value = this.dof1.texture; t.uMax.value = this.cocMat.uniforms.uLens.value.w; t.uAspect.value = camera.aspect;
      this.draw(this.dofMat, this.dof2);
      const o = this.softMat.uniforms; o.tSrc.value = this.dof2.texture; o.uT.value.set(1 / this.dof1.width, 1 / this.dof1.height);
      this.draw(this.softMat, this.dof1);
    }
    this.preMat.uniforms.uThr.value = P.threshold;
    this.draw(this.preMat, this.mips[0]);
    let shaft = 0;
    if (this.q.shafts && P.shafts > 0) {
      this.sunV.copy(sunDir).multiplyScalar(500).add(camera.position).project(camera);
      const vis = this.sunV.z < 1 ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(this.sunV.x), Math.abs(this.sunV.y)), 0.9, 1.8) : 0;
      if (vis > 0) {
        shaft = P.shafts * vis;
        const d = this.downMat.uniforms; d.tSrc.value = this.mips[0].texture; d.uT.value.set(1 / this.mips[0].width, 1 / this.mips[0].height); this.draw(this.downMat, this.skyRT);
        const s = this.shaftMat.uniforms; s.tSrc.value = this.skyRT.texture; s.uSun.value.set(this.sunV.x * 0.5 + 0.5, this.sunV.y * 0.5 + 0.5); s.uAspect.value = camera.aspect;
        this.draw(this.shaftMat, this.shaftRT);
      }
    }
    for (let i = 1; i < this.mips.length; i++) {
      const d = this.downMat.uniforms, s = this.mips[i - 1]; d.tSrc.value = s.texture; d.uT.value.set(1 / s.width, 1 / s.height); this.draw(this.downMat, this.mips[i]);
    }
    for (let i = this.mips.length - 1; i > 0; i--) {
      const d = this.upMat.uniforms, s = this.mips[i]; d.tSrc.value = s.texture; d.uT.value.set(1 / s.width, 1 / s.height); d.uK.value = 0.85; this.draw(this.upMat, this.mips[i - 1]);
    }
    const f = this.finalMat.uniforms;
    f.tBloom.value = this.mips[0].texture; f.tShaft.value = this.shaftRT?.texture || null;
    f.tDof.value = lens ? this.dof1.texture : null; f.uLensOn.value = lens ? 1 : 0;
    f.tExp.value = meter ? this.exp[0].texture : null; f.uMeter.value = meter ? 1 : 0;
    f.uExp.value = P.exposure; f.uBloom.value = P.bloom * 0.3; f.uShaft.value = shaft; f.uShaftCol.value = this.shaftCol;
    f.uVig.value = P.vignette; f.uSat.value = P.sat; f.uCon.value = P.contrast; f.uGrain.value = P.grain; f.uTime.value = time; f.uFade.value = P.fade;
    f.uHurt.value = P.hurt; f.uDesat.value = P.desat; f.uAb.value = P.aberr; f.uAspect.value = camera.aspect; f.uBars.value = P.bars;
    f.uFxaa.value = this.q.msaa || this.taa ? 0 : 1; f.uSharp.value = this.taa ? P.sharp : 0; f.uBlur.value = fresh ? 0 : P.blur; f.uDaze.value = P.daze;
    f.uFlash.value = P.flash; f.uTint.value = P.tint; f.uLift.value = P.lift; f.uShade.value = P.shade; f.uGlow.value = P.glow;
    this.draw(this.finalMat, null);
    r.autoClear = auto;
  }
}
