// HDR pipeline: ambient occlusion, contact shadows, bounced light, bloom, volumetric light, reflections, depth of field, ACES tone mapping, grade and the time-slip warp.
import { THREE } from './assets.js';
import { G } from './materials.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `precision highp float; varying vec2 vUv; uniform sampler2D tC, tD; uniform vec2 px; uniform float near, far;
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// one invalid pixel must not spread through the filters
vec3 sane(vec3 c){ return (c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 && c.r < 6e4 && c.g < 6e4 && c.b < 6e4) ? c : vec3(0.0); }`;

const VIEWPOS = `uniform mat4 projInv;
vec3 vp(vec2 uv){ vec4 p = projInv * vec4(uv * 2.0 - 1.0, texture2D(tD, uv).x * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
vec3 vn(vec2 uv, vec3 p){ vec3 r = vp(uv + vec2(px.x, 0.0)) - p, l = p - vp(uv - vec2(px.x, 0.0)), u = vp(uv + vec2(0.0, px.y)) - p, b = p - vp(uv - vec2(0.0, px.y));
  vec3 n = cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b); float m = dot(n, n); return m > 1e-20 ? n / sqrt(m) : vec3(0.0, 0.0, 1.0); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
// r: ambient visibility, g: depth, b: visibility of the key light past whatever lies close by (contact shadows)
const AO = `${HEAD} ${VIEWPOS} uniform float radius, aspect, reach; uniform mat4 proj; uniform vec4 key;
void main(){
  float d = texture2D(tD, vUv).x; if (d > 0.9999) { gl_FragColor = vec4(1.0, 1e4, 1.0, 1.0); return; }
  vec3 p = vp(vUv), n = vn(vUv, p);
  float R = radius * clamp(-p.z * 0.08, 0.6, 4.0); float sr = min(R / -p.z * 0.9, 0.12);
  float a0 = hash(gl_FragCoord.xy) * 6.283, occ = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float f = (float(i) + 0.5) / float(SAMPLES), a = a0 + float(i) * 2.4;
    vec2 o = vec2(cos(a) / aspect, sin(a)) * sr * f;
    vec3 v = vp(vUv + o) - p; float l2 = dot(v, v);
    occ += max(dot(v, n) - 0.02 * R, 0.0) / (l2 + 0.01) * step(l2, R * R * 4.0);
  }
  float ao = clamp(1.0 - occ * R * 1.6 / float(SAMPLES), 0.0, 1.0), vis = 1.0;
  #if CONTACT > 0
  if (reach > 0.0 && -p.z < 40.0) {
    vec3 L = key.w > 0.5 ? normalize(key.xyz - p) : key.xyz; float nl = dot(n, L);
    if (nl > 0.05) {
      float len = reach * clamp(-p.z * 0.15, 0.6, 2.5), j = ign(gl_FragCoord.xy), thick = 0.12 + len * 0.5;
      vec3 o = p + n * (0.015 + -p.z * 0.004);
      for (int i = 0; i < CONTACT; i++) {
        float f = (float(i) + j) / float(CONTACT); vec3 q = o + L * len * (f * f * 0.7 + f * 0.3 + 0.02);
        vec4 c = proj * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
        float dz = -q.z - lin(texture2D(tD, uv).x);
        if (dz > 0.01 + -p.z * 0.002 && dz < thick) { vis = f * f; break; }
      }
      vis = mix(1.0, vis, smoothstep(0.05, 0.3, nl) * (1.0 - smoothstep(25.0, 40.0, -p.z)));
    }
  }
  #endif
  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(60.0, 160.0, -p.z)), -p.z, vis, 1.0);
}`;
const AOBLUR = `${HEAD} uniform vec2 dir;
void main(){ vec3 c = texture2D(tC, vUv).xyz; vec2 s = c.xz, w = vec2(1.0);
  for (int i = 1; i <= 4; i++) for (int k = -1; k <= 1; k += 2) { vec3 t = texture2D(tC, vUv + dir * px * float(i * k) * 1.5).xyz; float e = exp(-abs(t.y - c.y) / (c.y * 0.03 + 0.02));
    vec2 ww = vec2(e * (1.0 - float(i) * 0.15), e * max(0.0, 1.0 - float(i) * 0.4)); s += t.xz * ww; w += ww; }
  s /= w; gl_FragColor = vec4(s.x, c.y, s.y, 1.0); }`;
// One bounce of the light already on screen, gathered from nearby surfaces.
const GI = `${HEAD} ${VIEWPOS} uniform float radius, aspect;
void main(){
  float d = texture2D(tD, vUv).x; if (d > 0.9999) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1e4); return; }
  vec3 p = vp(vUv), n = vn(vUv, p); float R = radius * clamp(-p.z * 0.15, 0.7, 3.0), sr = min(R / -p.z * 0.9, 0.25), a0 = ign(gl_FragCoord.xy) * 6.283; vec3 acc = vec3(0.0);
  for (int i = 0; i < SAMPLES; i++) {
    float f = (float(i) + 0.5) / float(SAMPLES), a = a0 + float(i) * 2.4; vec2 uv = vUv + vec2(cos(a) / aspect, sin(a)) * sr * (0.15 + 0.85 * f);
    vec3 v = vp(uv) - p; float l = length(v) + 1e-4; float w = max(dot(n, v / l) - 0.1, 0.0) * (1.0 - smoothstep(R * 0.5, R * 1.5, l));
    if (w > 0.0) acc += min(sane(texture2D(tC, uv).rgb), vec3(4.0)) * w;
  }
  gl_FragColor = vec4(acc / float(SAMPLES) * 2.5, -p.z);
}`;
const DOWN = `${HEAD} uniform float first, thresh;
vec3 s(vec2 o){ return min(sane(texture2D(tC, vUv + o * px).rgb), vec3(40.0)); }
void main(){ vec3 c = s(vec2(0.0)) * 4.0 + s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0)); c /= 8.0;
  if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); float k = clamp(l - thresh + 0.5, 0.0, 1.0); k = k * k * 0.5; c *= max(k, l - thresh) / max(l, 1e-4); }
  gl_FragColor = vec4(c, 1.0); }`;
const UP = `${HEAD} uniform sampler2D tB;
void main(){ vec3 c = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(tC, vUv + vec2(float(i), float(j)) * px).rgb * (i == 0 && j == 0 ? 4.0 : (i == 0 || j == 0) ? 2.0 : 1.0);
  gl_FragColor = vec4(c / 16.0 + texture2D(tB, vUv).rgb, 1.0); }`;
const RAYS = `${HEAD} uniform vec2 sun; uniform vec3 col;
void main(){ vec2 d = (sun - vUv) / 28.0; vec2 uv = vUv + d * hash(gl_FragCoord.xy); float acc = 0.0, w = 1.0;
  for (int i = 0; i < 28; i++) { uv += d; float sky = step(0.99999, texture2D(tD, uv).x); acc += sky * w; w *= 0.95; }
  float fall = exp(-length((sun - vUv) * vec2(1.6, 1.0)) * 2.2);
  gl_FragColor = vec4(col * acc / 14.0 * fall, 1.0); }`;
// Light of lamps scattered toward the eye along the ray, in closed form.
const HAZE = `uniform vec4 lampP[8]; uniform vec3 lampC[8]; uniform float hazeK;
vec3 haze(vec3 o, vec3 r, float len){ vec3 acc = vec3(0.0);
  for (int i = 0; i < LAMPS; i++) { vec4 L = lampP[i]; if (L.w <= 0.0) continue;
    vec3 q = o - L.xyz; float b = dot(r, q), h = sqrt(max(dot(q, q) - b * b, 0.0) + 0.12);
    float s = (atan((len + b) / h) - atan(b / h)) / h;
    float near = length(q + r * clamp(-b, 0.0, len)), f = 1.0 - smoothstep(0.0, L.w, near);
    acc += lampC[i] * s * f * f / (1.0 + h * h); }
  acc *= hazeK; return acc / (1.0 + max(acc.r, max(acc.g, acc.b)) * 2.0); }`;
// Sunlight scattered in the air, marched through the shadow map.
const VOL = `${HEAD} ${HAZE} uniform mat4 viewInv, projInv, shadowM; uniform sampler2D tS, uNoise; uniform vec3 col, sunDir, bmin, bmax; uniform float maxD, dens, time, g, fall, outside, shafts;
float depthOf(vec4 v){ return dot(v, vec4(vec3(255.0 / 256.0) / vec3(1.0, 256.0, 65536.0), 1.0 / 16777216.0)); }
void main(){
  float d = texture2D(tD, vUv).x; vec4 vp = projInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vp /= vp.w;
  vec3 o = viewInv[3].xyz, w = (viewInv * vec4(vp.xyz, 1.0)).xyz, r = w - o; float len = length(r); r /= len;
  vec3 glow = hazeK > 0.0 ? haze(o, r, min(len, 200.0)) : vec3(0.0);
  if (shafts < 0.5) { gl_FragColor = vec4(glow, lin(d)); return; }
  len = min(len, maxD);
  vec3 inv = 1.0 / (r + vec3(equal(r, vec3(0.0))) * 1e-5); vec3 t0 = (bmin - o) * inv, t1 = (bmax - o) * inv;
  vec3 tn = min(t0, t1), tf = max(t0, t1); float a = max(max(tn.x, tn.y), max(tn.z, 0.0)), b = min(min(tf.x, tf.y), min(tf.z, len));
  if (b <= a) { gl_FragColor = vec4(glow, lin(d)); return; }
  float st = (b - a) / float(STEPS), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + time * 0.618), acc = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 p = o + r * (a + (float(i) + j) * st); vec4 s = shadowM * vec4(p, 1.0); s.xyz /= s.w;
    float lit = (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) ? outside : step(s.z - 0.002, depthOf(texture2D(tS, s.xy)));
    if (lit > 0.0) { float n = texture2D(uNoise, p.xz * 0.11 + vec2(p.y * 0.07, time * 0.01)).r; acc += lit * (0.55 + 0.9 * n) * exp(-max(p.y - bmin.y, 0.0) * fall); }
  }
  float mu = dot(r, sunDir), ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
  gl_FragColor = vec4(col * acc * st * dens * mix(1.0, ph, 0.6) + glow, lin(d));
}`;
const VBLUR = `${HEAD} uniform vec2 dir;
void main(){ vec4 c = texture2D(tC, vUv); vec3 s = c.rgb; float w = 1.0;
  for (int i = 1; i <= 3; i++) for (int k = -1; k <= 1; k += 2) { vec4 t = texture2D(tC, vUv + dir * px * float(i * k) * 1.5); float ww = exp(-abs(t.a - c.a) / (c.a * 0.05 + 0.05)); s += t.rgb * ww; w += ww; }
  gl_FragColor = vec4(s / w, c.a); }`;
// Reflections on wet streets and polished floors. Materials leave their gloss in the alpha channel.
const SSR = `${HEAD} uniform mat4 proj, projInv, view; uniform float rough, cap;
vec3 vp(vec2 uv){ vec4 p = projInv * vec4(uv * 2.0 - 1.0, texture2D(tD, uv).x * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main(){
  float k = 1.0 - texture2D(tC, vUv).a; if (k < 0.03) { gl_FragColor = vec4(0.0); return; }
  vec3 p = vp(vUv), v = normalize(p);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 n = normalize((view * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec3 r = reflect(v, n); float st = 0.1 + -p.z * 0.015, t = 0.08 + j * st; vec3 hitc = vec3(0.0); float hit = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 q = p + r * t; vec4 c = proj * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (c.w < 0.0 || uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
    float dz = -q.z - lin(texture2D(tD, uv).x);
    if (dz > 0.0 && dz < st * 2.5 + 0.3) {
      float lo = t - st, hi = t;
      for (int b = 0; b < 4; b++) { float m = (lo + hi) * 0.5; vec3 qq = p + r * m; vec4 cc = proj * vec4(qq, 1.0); vec2 u2 = cc.xy / cc.w * 0.5 + 0.5; if (-qq.z > lin(texture2D(tD, u2).x)) { hi = m; uv = u2; } else lo = m; }
      vec2 e = smoothstep(0.0, 0.12, uv) * smoothstep(1.0, 0.88, uv);
      vec4 hc = texture2D(tC, uv); hitc = min(hc.rgb, vec3(cap));
      hit = e.x * e.y * (1.0 - float(i) / float(STEPS) * 0.7) * step(0.97, hc.a); break;
    }
    t += st; st *= 1.18;
  }
  float f = 0.04 + 0.96 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
  float w = hit * k * mix(0.25, 1.0, f); gl_FragColor = vec4(hitc * w, w);
}`;
const SBLUR = `${HEAD} uniform vec2 dir;
void main(){ vec4 s = texture2D(tC, vUv) * 0.2;
  for (int i = 1; i <= 4; i++) { float w = 0.2 - float(i) * 0.04; s += (texture2D(tC, vUv + dir * px * float(i)) + texture2D(tC, vUv - dir * px * float(i))) * w; }
  gl_FragColor = s; }`;
// Depth of field: a disc of samples, each kept only if its own blur reaches this pixel.
const COC = `uniform float focus, dof, farOnly;
float cocAt(float z){ float c = (z - focus) / max(focus, 0.1); float k = farOnly > 0.5 ? smoothstep(2.5, 12.0, c) : clamp(abs(c) - 0.25, 0.0, 1.5); return dof * k * 5.0; }`;
const DOF = `${HEAD} ${COC} uniform float scale;
void main(){
  float z = lin(texture2D(tD, vUv).x), c0 = cocAt(z); vec3 acc = sane(texture2D(tC, vUv).rgb); float w = 1.0, spill = 0.0;
  float R = max(c0, farOnly > 0.5 ? 0.0 : dof * 4.0), a0 = hash(gl_FragCoord.xy) * 6.283;
  if (R < 0.3) { gl_FragColor = vec4(acc, 0.0); return; }
  for (int i = 0; i < TAPS; i++) {
    float f = sqrt((float(i) + 0.5) / float(TAPS)), a = a0 + float(i) * 2.4, rr = f * R; vec2 uv = vUv + vec2(cos(a), sin(a)) * rr * scale * px;
    float zs = lin(texture2D(tD, uv).x), cs = cocAt(zs); bool front = zs < z && zs < focus;
    if (!front) cs = min(cs, c0);
    float k = smoothstep(rr - 0.75, rr + 0.75, cs);
    if (k > 0.0) { acc += min(sane(texture2D(tC, uv).rgb), vec3(12.0)) * k; w += k; if (front) spill += k; }
  }
  gl_FragColor = vec4(acc / w, clamp(spill / float(TAPS) * 2.5, 0.0, 1.0));
}`;
const FINAL = `${HEAD} ${COC} uniform sampler2D tDof, tGI; uniform float dofK, giK, contactK;
uniform sampler2D tAO, tBloom, tRays, tVol, tSSR; uniform float volK, ssrK, sharp; uniform float aoK, bloomK, raysK, exposure, sat, contrast, vig, grain, time, warp, sight, fade, ca, aspect, mono, flash, blur, tears;
uniform vec3 lift, gain, fadeC, warpC, flashC;
vec3 aces(vec3 x){ x *= 0.6; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 scene(vec2 uv){ return texture2D(tC, uv).rgb; }
void main(){
  vec2 uv = vUv, c = uv - 0.5; float r = length(c * vec2(aspect, 1.0));
  if (warp > 0.0) { float a = warp * warp * 2.5 * (1.2 - r); float s = sin(a), co = cos(a); vec2 q = mat2(co, -s, s, co) * (c * vec2(aspect, 1.0)); q *= 1.0 - warp * 0.35; uv = q / vec2(aspect, 1.0) + 0.5; }
  if (tears > 0.0) uv += vec2(sin(uv.y * 30.0 + time * 3.0), cos(uv.x * 24.0 + time * 2.3)) * 0.004 * tears;
  vec3 col;
  float ab = ca * r + warp * 0.03;
  if (ab > 0.0005) { vec2 o = c * ab; col = vec3(scene(uv + o).r, scene(uv).g, scene(uv - o).b); } else col = scene(uv);
  float z = lin(texture2D(tD, uv).x);
  vec3 sharpC = col; float soft = 0.0;
  if (dofK > 0.0) { vec4 b = texture2D(tDof, uv); soft = max(smoothstep(0.5, 2.5, cocAt(z)), b.a); col = mix(col, b.rgb, soft); }
  float coc = blur + tears * 3.0 + warp * 6.0;
  if (coc > 0.3) {
    vec3 acc = col; float a0 = hash(gl_FragCoord.xy) * 6.283; float sc = 1.0 / (px.y * 1080.0);
    for (int i = 0; i < 12; i++) { float f = sqrt((float(i) + 0.5) / 12.0), a = a0 + float(i) * 2.4; vec2 o = vec2(cos(a), sin(a)) * f * coc * sc * px;
      acc += warp > 0.0 ? scene(mix(uv, vec2(0.5), f * warp * 0.25)) : scene(uv + o); }
    col = acc / 13.0;
  }
  if (sharp > 0.0 && coc <= 0.3 && soft < 0.05) { vec3 nb = (scene(uv + vec2(px.x, 0.0)) + scene(uv - vec2(px.x, 0.0)) + scene(uv + vec2(0.0, px.y)) + scene(uv - vec2(0.0, px.y))) * 0.25;
    col = max(col + clamp(col - nb, -col * 0.5, col * 0.5) * sharp, 0.0); }
  if (ssrK > 0.0) { float g = 1.0 - texture2D(tC, uv).a; if (g > 0.03) { vec4 s = texture2D(tSSR, uv) * ssrK; col = col * (1.0 - clamp(s.a, 0.0, 0.8) * 0.5) + s.rgb; } }
  if (giK > 0.0) { // no albedo is kept, so the pixel's own colour stands in for it
    float l0 = max(max(sharpC.r, sharpC.g), max(sharpC.b, 1e-3)); vec3 alb = mix(vec3(0.5), sharpC / l0, 0.6) * (0.35 + 0.65 * smoothstep(0.0, 0.3, l0));
    col += texture2D(tGI, uv).rgb * alb * giK; }
  if (aoK > 0.0) { vec3 ao = texture2D(tAO, uv).xyz; col *= mix(1.0, ao.x, aoK) * mix(1.0, ao.z, contactK); }
  if (volK > 0.0) col += texture2D(tVol, uv).rgb * volK;
  if (bloomK > 0.0) col += texture2D(tBloom, uv).rgb * bloomK;
  if (raysK > 0.0) col += texture2D(tRays, uv).rgb * raysK;
  col *= exposure;
  col = aces(col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, sat * (1.0 - mono));
  col = col * gain + lift * (1.0 - col);
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  col = clamp((col - 0.5) * contrast + 0.5, 0.0, 1.0);
  if (sight > 0.0) { float e = abs(lin(texture2D(tD, uv + px * 1.5).x) - z) / z; vec3 sv = vec3(l) * vec3(0.35, 0.5, 0.9) + vec3(0.5, 0.9, 0.7) * clamp(e * 6.0, 0.0, 1.0) * 0.6;
    sv += max(col - 0.55, 0.0) * 2.0; col = mix(col, sv, sight * 0.75); }
  col *= 1.0 - vig * smoothstep(0.35, 1.15, r);
  col += (hash(gl_FragCoord.xy + fract(time) * 100.0) - 0.5) * grain;
  col = mix(col, warpC, smoothstep(0.55, 1.0, warp));
  col += flashC * flash;
  col = mix(col, fadeC, fade);
  gl_FragColor = vec4(col, 1.0);
}`;

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const mk = (fs, u = {}, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, defines, depthTest: false, depthWrite: false,
      uniforms: Object.fromEntries(Object.entries({ tC: null, tD: null, px: new THREE.Vector2(), near: 0.1, far: 1000, ...u }).map(([k, v]) => [k, { value: v }])) });
    const V3 = (a, b, c) => new THREE.Vector3(a, b, c);
    this.ao = mk(AO, { projInv: new THREE.Matrix4(), proj: new THREE.Matrix4(), key: new THREE.Vector4(0, 1, 0, 0), reach: 0, radius: 0.7, aspect: 1 }, { SAMPLES: q.ao || 8, CONTACT: q.contact || 0 });
    this.gi = mk(GI, { projInv: new THREE.Matrix4(), radius: 2.5, aspect: 1 }, { SAMPLES: q.gi || 8 });
    this.dof = mk(DOF, { focus: 5, dof: 0, farOnly: 0, scale: 1 }, { TAPS: q.dof || 8 }); this.kv = new THREE.Vector3();
    this.aob = mk(AOBLUR, { dir: new THREE.Vector2() });
    this.down = mk(DOWN, { first: 0, thresh: 1.2 }); this.up = mk(UP, { tB: null });
    this.rays = mk(RAYS, { sun: new THREE.Vector2(), col: V3(1, 1, 1) });
    const M4 = () => new THREE.Matrix4();
    this.vol = mk(VOL, { viewInv: M4(), projInv: M4(), shadowM: M4(), tS: null, uNoise: null, col: V3(1, 1, 1), sunDir: V3(0, 1, 0), bmin: V3(-1e4, -1e4, -1e4), bmax: V3(1e4, 1e4, 1e4), maxD: 60, dens: 0.02, time: 0, g: 0.5, fall: 0, outside: 0, shafts: 1, hazeK: 0, lampP: Array.from({ length: 8 }, () => new THREE.Vector4()), lampC: Array.from({ length: 8 }, () => V3(0, 0, 0)) }, { STEPS: q.vol || 12, LAMPS: q.haze || 1 });
    this.vblur = mk(VBLUR, { dir: new THREE.Vector2() });
    this.ssr = mk(SSR, { proj: M4(), projInv: M4(), view: M4(), rough: 0.05, cap: 4 }, { STEPS: q.refl || 16 }); this.sblur = mk(SBLUR, { dir: new THREE.Vector2() });
    this.fin = mk(FINAL, { tDof: null, tGI: null, dofK: 0, giK: 0, contactK: 0, farOnly: 0, tVol: null, tSSR: null, volK: 0, ssrK: 0, sharp: 0, tAO: null, tBloom: null, tRays: null, aoK: 0, bloomK: 0, raysK: 0, exposure: 1, sat: 1, contrast: 1, vig: 0.35, grain: 0.03, time: 0, warp: 0, sight: 0, fade: 0, focus: 5, dof: 0, ca: 0.004, aspect: 1, mono: 0, flash: 0, blur: 0, tears: 0,
      lift: V3(0, 0, 0), gain: V3(1, 1, 1), fadeC: V3(0, 0, 0), warpC: V3(0.3, 0.1, 0.5), flashC: V3(1, 1, 1) });
    this.u = this.fin.uniforms; this.targets = []; this.sun = new THREE.Vector3(); this.p = { bloom: 0.06, ao: 0.8, rays: 0, thresh: 1.1 };
  }
  rt(w, h, o = {}) { const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.targets.push(t); return t; }
  size(w, h) {
    this.dispose(); this.w = w; this.h = h;
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    this.main = this.rt(w, h, { depthBuffer: true, depthTexture: dt, samples: this.q.msaa || 0 });
    if (this.q.ao) { this.a1 = this.rt(w / 2, h / 2); this.a2 = this.rt(w / 2, h / 2); }
    this.mips = []; this.ups = [];
    for (let i = 0; i < (this.q.bloom || 0); i++) { const d = 2 << i; this.mips.push(this.rt(w / d, h / d)); this.ups.push(this.rt(w / d, h / d)); }
    if (this.q.rays) this.rayT = this.rt(w / 4, h / 4);
    if (this.q.vol || this.q.haze) { const d = this.q.vol ? 3 : 4; this.v1 = this.rt(w / d, h / d); this.v2 = this.rt(w / d, h / d); }
    if (this.q.gi) { this.g1 = this.rt(w / 4, h / 4); this.g2 = this.rt(w / 4, h / 4); }
    if (this.q.dof) this.d1 = this.rt(w / 2, h / 2);
    if (this.q.refl) { this.s1 = this.rt(w / 2, h / 2); this.s2 = this.rt(w / 2, h / 2); }
    this.u.aspect.value = this.ao.uniforms.aspect.value = this.gi.uniforms.aspect.value = w / h;
  }
  pass(m, src, dst, cam) {
    const u = m.uniforms; u.tC.value = src?.texture || null; u.tD.value = this.main.depthTexture;
    if (src) u.px.value.set(1 / src.width, 1 / src.height);
    u.near.value = cam.near; u.far.value = cam.far;
    this.quad.material = m; this.r.setRenderTarget(dst); this.r.render(this.scene, this.cam);
  }
  render(scene, cam, sunDir, sunCol, sun) {
    const r = this.r, u = this.u, p = this.p;
    r.setRenderTarget(this.main); r.render(scene, cam);
    u.aoK.value = 0; u.bloomK.value = 0; u.raysK.value = 0; u.volK.value = 0; u.ssrK.value = 0; u.dofK.value = 0; u.giK.value = 0; u.contactK.value = 0;
    const shafts = !!(this.q.vol && p.vol && p.vol.k > 0 && sun?.castShadow && sun.shadow.map), lamps = p.haze > 0 && p.lamps?.length ? p.lamps : null;
    if (this.v1 && (shafts || lamps)) {
      const v = this.vol.uniforms, o = p.vol;
      v.viewInv.value.copy(cam.matrixWorld); v.projInv.value.copy(cam.projectionMatrixInverse); v.shafts.value = shafts ? 1 : 0; v.hazeK.value = lamps ? p.haze : 0;
      if (lamps) for (let i = 0; i < 8; i++) { const l = lamps[i]; if (l) { v.lampP.value[i].set(l.x, l.y, l.z, l.r); v.lampC.value[i].set(l.c.r, l.c.g, l.c.b).multiplyScalar(l.g); } else v.lampP.value[i].w = 0; }
      if (shafts) {
        v.shadowM.value.copy(sun.shadow.matrix); v.tS.value = sun.shadow.map.texture; v.uNoise.value = G.uNoise.value;
        v.col.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity); v.sunDir.value.copy(sunDir);
        v.bmin.value.fromArray(o.min); v.bmax.value.fromArray(o.max); v.maxD.value = o.maxD; v.dens.value = o.k; v.g.value = o.g ?? 0.5; v.fall.value = o.fall || 0; v.outside.value = o.outside || 0;
        v.time.value = 0;
      }
      this.pass(this.vol, this.main, this.v1, cam);
      if (shafts) {
        this.vblur.uniforms.dir.value.set(1, 0); this.pass(this.vblur, this.v1, this.v2, cam);
        this.vblur.uniforms.dir.value.set(0, 1); this.pass(this.vblur, this.v2, this.v1, cam);
      }
      u.tVol.value = this.v1.texture; u.volK.value = 1;
    }
    if (this.g1 && p.gi > 0) {
      this.gi.uniforms.projInv.value.copy(cam.projectionMatrixInverse); this.gi.uniforms.radius.value = p.giR || 2.5;
      this.pass(this.gi, this.main, this.g1, cam);
      this.vblur.uniforms.dir.value.set(1.5, 0); this.pass(this.vblur, this.g1, this.g2, cam);
      this.vblur.uniforms.dir.value.set(0, 1.5); this.pass(this.vblur, this.g2, this.g1, cam);
      u.tGI.value = this.g1.texture; u.giK.value = p.gi;
    }
    if (this.d1 && u.dof.value > 0.01) {
      const v = this.dof.uniforms; v.focus.value = u.focus.value; v.dof.value = u.dof.value; v.farOnly.value = u.farOnly.value; v.scale.value = this.d1.height / 1080;
      this.pass(this.dof, this.main, this.d1, cam); u.tDof.value = this.d1.texture; u.dofK.value = 1;
    }
    if (this.s1 && p.ssr > 0) {
      const v = this.ssr.uniforms; v.proj.value.copy(cam.projectionMatrix); v.projInv.value.copy(cam.projectionMatrixInverse); v.view.value.copy(cam.matrixWorldInverse); const soft = p.ssrSoft ?? 1; v.cap.value = p.ssrCap ?? 4;
      this.pass(this.ssr, this.main, this.s1, cam);
      this.sblur.uniforms.dir.value.set(soft, 0); this.pass(this.sblur, this.s1, this.s2, cam);
      this.sblur.uniforms.dir.value.set(0, soft * 2.5); this.pass(this.sblur, this.s2, this.s1, cam); u.tSSR.value = this.s1.texture; u.ssrK.value = p.ssr;
    }
    if (this.a1 && p.ao > 0) {
      const a = this.ao.uniforms; a.projInv.value.copy(cam.projectionMatrixInverse); a.proj.value.copy(cam.projectionMatrix);
      a.reach.value = p.contact > 0 ? p.reach || 0.4 : 0; u.contactK.value = p.contact || 0;
      if (p.contact > 0) { if (p.lamp) { this.kv.copy(p.lamp).applyMatrix4(cam.matrixWorldInverse); a.key.value.set(this.kv.x, this.kv.y, this.kv.z, 1); } else { this.kv.copy(sunDir).transformDirection(cam.matrixWorldInverse); a.key.value.set(this.kv.x, this.kv.y, this.kv.z, 0); } }
      this.pass(this.ao, this.main, this.a1, cam);
      this.aob.uniforms.dir.value.set(1, 0); this.pass(this.aob, this.a1, this.a2, cam);
      this.aob.uniforms.dir.value.set(0, 1); this.pass(this.aob, this.a2, this.a1, cam);
      u.tAO.value = this.a1.texture; u.aoK.value = p.ao;
    }
    const n = this.mips.length;
    if (n && p.bloom > 0) {
      this.down.uniforms.thresh.value = p.thresh;
      for (let i = 0; i < n; i++) { this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, i ? this.mips[i - 1] : this.main, this.mips[i], cam); }
      let src = this.mips[n - 1];
      for (let i = n - 2; i >= 0; i--) { this.up.uniforms.tB.value = this.mips[i].texture; this.pass(this.up, src, this.ups[i], cam); src = this.ups[i]; }
      u.tBloom.value = src.texture; u.bloomK.value = p.bloom;
    }
    if (this.rayT && p.rays > 0 && sunDir) {
      this.sun.copy(cam.position).addScaledVector(sunDir, 500).project(cam);
      const vis = this.sun.z < 1 ? Math.max(0, 1 - Math.max(Math.abs(this.sun.x), Math.abs(this.sun.y)) * 0.6) : 0;
      if (vis > 0) {
        this.rays.uniforms.sun.value.set(this.sun.x * 0.5 + 0.5, this.sun.y * 0.5 + 0.5); this.rays.uniforms.col.value.set(sunCol.r, sunCol.g, sunCol.b);
        this.pass(this.rays, this.main, this.rayT, cam); u.tRays.value = this.rayT.texture; u.raysK.value = p.rays * vis;
      }
    }
    this.pass(this.fin, this.main, null, cam);
  }
  dispose() { for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); } this.targets = []; this.a1 = this.a2 = this.rayT = this.v1 = this.v2 = this.s1 = this.s2 = this.g1 = this.g2 = this.d1 = null; }
}
