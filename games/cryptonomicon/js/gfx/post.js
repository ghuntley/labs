// Screen-space passes: temporal antialiasing, occlusion and contact shadows, bounced light,
// volumetric light, depth of field, bloom, exposure metering and the ACES grade.
export const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `varying vec2 vUv; uniform sampler2D tSrc; uniform sampler2D tDepth; uniform vec2 uTexel; uniform vec2 uNF; uniform vec2 uProj;
float linZ(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
uniform float uFrame;
float ign(vec2 p){ p += uFrame * 5.588238; return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// Reduced-resolution passes sit between depth texels; read from a texel centre so that
// position and depth agree and flat ground reconstructs flat.
vec2 snap(vec2 uv){ vec2 s = vec2(textureSize(tDepth, 0)); return (floor(uv * s + 0.25) + 0.5) / s; }
vec3 vpos(vec2 uv){ uv = snap(uv); float z = linZ(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0) * uProj * z, -z); }
vec2 vuv(vec3 p){ return p.xy / (-p.z * uProj) * 0.5 + 0.5; }
vec3 vnorm(vec2 uv, vec3 p){
  vec3 r = vpos(uv + vec2(uTexel.x, 0.0)) - p, l = p - vpos(uv - vec2(uTexel.x, 0.0));
  vec3 t = vpos(uv + vec2(0.0, uTexel.y)) - p, b = p - vpos(uv - vec2(0.0, uTexel.y));
  return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
}
// one invalid pixel must never spread through a blur
vec3 sane(vec3 c, float top){ return any(isnan(c)) || any(isinf(c)) ? vec3(0.0) : clamp(c, 0.0, top); }
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }\n`;

// r: ambient visibility, g: visibility of the sun over a short reach
export const AO_FS = HEAD + `uniform float uRad; uniform vec3 uSunV; uniform float uReach;
void main(){
  vec2 uv0 = snap(vUv); float d = texture2D(tDepth, uv0).x; if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 p = vpos(uv0), n = vnorm(uv0, p);
  float rad = uRad * clamp(-p.z * 0.15, 0.6, 3.0); float sr = min(rad / (-p.z * uProj.y) * 0.5, 0.12);
  float j = ign(gl_FragCoord.xy), a0 = j * 6.2832, occ = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float f = (float(i) + 0.5) / float(SAMPLES), a = a0 + float(i) * 2.39996;
    vec3 v = vpos(vUv + vec2(cos(a) * uProj.y / uProj.x, sin(a)) * sr * f) - p;
    float vv = dot(v, v), vn = dot(v, n);
    occ += max(0.0, vn - 0.004 * -p.z - 0.01) / (vv + 0.01) * max(0.0, 1.0 - vv / (rad * rad));
  }
  float ao = mix(clamp(1.0 - occ * rad * 1.6 / float(SAMPLES), 0.0, 1.0), 1.0, smoothstep(40.0, 90.0, -p.z));
  float lit = 1.0;
#if CONTACT > 0
  if (uReach > 0.0 && -p.z < 40.0 && dot(n, uSunV) > 0.05) {
    float reach = uReach * clamp(-p.z * 0.12, 0.7, 2.5); vec3 o = p + n * (0.01 + -p.z * 0.002);
    for (int i = 0; i < CONTACT; i++) {
      float t = (float(i) + j) / float(CONTACT); vec3 q = o + uSunV * reach * t * (0.4 + 0.6 * t);
      vec2 uv = vuv(q); if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
      float dz = -q.z - linZ(texture2D(tDepth, uv).x);
      if (dz > 0.005 && dz < 0.12 + reach * 0.5) { lit = t * t * 0.6; break; }
    }
    lit = mix(lit, 1.0, smoothstep(25.0, 40.0, -p.z));
  }
#endif
  gl_FragColor = vec4(ao, lit, 0.0, 1.0);
}`;
export const BLUR_FS = HEAD + `void main(){ float z = linZ(texture2D(tDepth, vUv).x), w = 0.0; vec4 s = vec4(0.0);
  for (int i = -R; i <= R; i++) for (int j = -R; j <= R; j++) { vec2 uv = vUv + vec2(float(i), float(j)) * uTexel;
    float k = 1.0 / (1.0 + abs(linZ(texture2D(tDepth, uv).x) - z) * 8.0 / max(z * 0.2, 0.2)); s += texture2D(tSrc, uv) * k; w += k; }
  gl_FragColor = s / w; }`;

// One diffuse bounce gathered from nearby lit surfaces on screen.
export const GI_FS = HEAD + `void main(){
  vec2 uv0 = snap(vUv); float d = texture2D(tDepth, uv0).x; if (d >= 1.0) { gl_FragColor = vec4(0.0); return; }
  vec3 p = vpos(uv0), n = vnorm(uv0, p);
  float rad = clamp(-p.z * 0.5, 2.0, 8.0), sr = min(rad / (-p.z * uProj.y) * 0.5, 0.3), a0 = ign(gl_FragCoord.xy) * 6.2832;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < SAMPLES; i++) {
    float f = (float(i) + 0.5) / float(SAMPLES), a = a0 + float(i) * 2.39996;
    vec2 uv = vUv + vec2(cos(a) * uProj.y / uProj.x, sin(a)) * sr * (0.1 + 0.9 * f);
    if (texture2D(tDepth, uv).x >= 1.0) continue;
    vec3 v = vpos(uv) - p; float l = length(v) + 1e-3;
    float w = max(dot(n, v / l) - 0.1, 0.0) * (1.0 - smoothstep(rad * 0.3, rad * 1.5, l));
    acc += sane(texture2D(tSrc, uv).rgb, 6.0) * w;
  }
  gl_FragColor = vec4(acc / float(SAMPLES) * 2.0, 1.0);
}`;

// Light scattered toward the eye by the air: the sun through its shadow map, and lamps.
export const VOL_FS = HEAD + `uniform highp sampler2DShadow tShadow; uniform mat4 uShadowM, uCamW; uniform vec3 uSunD, uSunC, uAmb; uniform vec4 uVol; // density, reach, anisotropy, time
uniform vec4 uLampP[LAMPS]; uniform vec3 uLampC[LAMPS]; uniform float uLampK; uniform sampler2D tNoise; uniform float uHasShadow;
float phase(float c, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
void main(){
  vec3 p = vpos(vUv); float len = length(p); vec3 dir = mat3(uCamW) * (p / len); vec3 o = uCamW[3].xyz;
  float L = min(len, uVol.y), j = ign(gl_FragCoord.xy); vec3 acc = vec3(0.0);
  if (uHasShadow > 0.5 && uVol.x > 0.0) {
    float st = L / float(SAMPLES), vis = 0.0;
    for (int i = 0; i < SAMPLES; i++) {
      vec3 w = o + dir * (float(i) + j) * st; vec4 sc = uShadowM * vec4(w, 1.0);
      float s = 1.0;
      if (all(greaterThan(sc.xyz, vec3(0.505, 0.01, 0.0))) && all(lessThan(sc.xyz, vec3(0.995, 0.99, 1.0)))) s = texture(tShadow, sc.xyz);
      else s = uAmb.x;
      float n = 0.6 + 0.8 * texture2D(tNoise, w.xz * 0.05 + vec2(w.y * 0.07, uVol.w * 0.01)).r;
      vis += s * n;
    }
    float ph = mix(phase(dot(dir, uSunD), uVol.z), 0.0796, 0.35);
    acc += uSunC * vis * st * uVol.x * ph;
  }
  for (int i = 0; i < LAMPS; i++) {
    float r = uLampP[i].w; if (r <= 0.0) continue;
    vec3 q = uLampP[i].xyz - o; float b = dot(q, dir), h = sqrt(max(dot(q, q) - b * b, 0.0) + 0.15);
    if (h > r) continue;
    float I = (atan((len - b) / h) - atan(-b / h)) / h;
    acc += uLampC[i] * I * uLampK * (1.0 - smoothstep(r * 0.1, r * 0.6, h)) * 0.0796;
  }
  gl_FragColor = vec4(min(acc, vec3(8.0)), 1.0);
}`;

export const DOWN_FS = HEAD + `uniform float uFirst; uniform float uThresh;
vec3 s(vec2 o){ return sane(texture2D(tSrc, vUv + o * uTexel).rgb, 40.0); }
void main(){ vec3 c = s(vec2(0.0)) * 4.0 + s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0)); c /= 8.0;
  if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uThresh * 0.5, uThresh * 1.5, l); }
  gl_FragColor = vec4(c, 1.0); }`;
export const UP_FS = HEAD + `void main(){ vec2 o = uTexel; vec3 c = vec3(0.0);
  c += texture2D(tSrc, vUv + vec2(-o.x, 0.0)).rgb * 2.0 + texture2D(tSrc, vUv + vec2(o.x, 0.0)).rgb * 2.0 + texture2D(tSrc, vUv + vec2(0.0, o.y)).rgb * 2.0 + texture2D(tSrc, vUv + vec2(0.0, -o.y)).rgb * 2.0;
  c += texture2D(tSrc, vUv + o).rgb + texture2D(tSrc, vUv - o).rgb + texture2D(tSrc, vUv + vec2(o.x, -o.y)).rgb + texture2D(tSrc, vUv + vec2(-o.x, o.y)).rgb;
  gl_FragColor = vec4(c / 12.0, 1.0); }`;
export const RAYS_FS = HEAD + `uniform vec2 uSun; uniform vec3 uRayCol;
void main(){ vec2 d = (uSun - vUv) / float(SAMPLES); vec2 uv = vUv + d * ign(gl_FragCoord.xy); float acc = 0.0, w = 1.0;
  for (int i = 0; i < SAMPLES; i++) { uv += d; float sky = step(0.99999, texture2D(tDepth, uv).x); acc += sky * w; w *= 0.95; }
  float fall = 1.0 - smoothstep(0.0, 0.9, length((vUv - uSun) * vec2(1.6, 1.0)));
  gl_FragColor = vec4(uRayCol * acc / float(SAMPLES) * fall, 1.0); }`;

// uLens: focus distance, sharp half-depth, falloff, strength. Negative blur lies in front.
const COC = `uniform vec4 uLens; uniform float uNearK;
float coc(float z){ float d = z - uLens.x; float k = clamp((abs(d) - uLens.y) / uLens.z, 0.0, 1.0); return d < 0.0 ? -k * uLens.w * uNearK : k * uLens.w; }\n`;
export const DOF_FS = HEAD + COC + `uniform float uMaxR;
void main(){
  float c0 = coc(linZ(texture2D(tDepth, vUv).x)); vec3 acc = sane(texture2D(tSrc, vUv).rgb, 20.0); float w = 1.0, near = 0.0;
  float a0 = ign(gl_FragCoord.xy) * 6.2832;
  for (int i = 0; i < SAMPLES; i++) {
    float f = sqrt((float(i) + 0.5) / float(SAMPLES)), a = a0 + float(i) * 2.39996;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * uTexel * uMaxR * f;
    float c = coc(linZ(texture2D(tDepth, uv).x));
    float r = c < c0 ? abs(c) : min(abs(c), abs(c0));
    float k = smoothstep(f - 0.15, f + 0.05, r);
    vec3 sm = sane(texture2D(tSrc, uv).rgb, 20.0); k *= 1.0 + min(luma(sm), 4.0) * 0.5; acc += sm * k; w += k;
    if (c < 0.0) near += min(k, 1.0);
  }
  gl_FragColor = vec4(acc / w, max(abs(c0), near / float(SAMPLES) * 1.5));
}`;

export const FINAL_FS = HEAD + COC + `uniform sampler2D tAO, tBloom, tRays, tGI, tVol, tDof; uniform vec4 uMix; // ao, bloom, rays, exposure
uniform vec4 uMix2; // contact, bounce, volume, dof
uniform vec3 uLift, uGain; uniform vec4 uGrade; // sat, contrast, vignette, grain
uniform vec4 uFx; // time, flash, hurt, fade
uniform vec3 uFlashCol; uniform sampler2D tAdapt; uniform vec2 uSharp; // x sharpening, y edge smoothing
vec3 tap(vec2 o){ return sane(texture2D(tSrc, vUv + o * uTexel).rgb, 6e4); }
float pl(vec3 c){ float l = luma(c); return sqrt(l / (1.0 + l)); }
// edge smoothing for tiers without multisampling, and contrast-limited sharpening for the rest
vec3 resolve(vec3 c){
  if (uSharp.x <= 0.0 && uSharp.y <= 0.0) return c;
  vec3 n = tap(vec2(0.0, 1.0)), s = tap(vec2(0.0, -1.0)), e = tap(vec2(1.0, 0.0)), w = tap(vec2(-1.0, 0.0));
  if (uSharp.y > 0.0) {
    float lc = pl(c), ln = pl(n), ls = pl(s), le = pl(e), lw = pl(w), hi = max(lc, max(max(ln, ls), max(le, lw))), lo = min(lc, min(min(ln, ls), min(le, lw)));
    if (hi - lo > max(0.04, hi * 0.12)) {
      float a = pl(tap(vec2(-1.0, 1.0))), b = pl(tap(vec2(1.0, 1.0))), d = pl(tap(vec2(-1.0, -1.0))), f = pl(tap(vec2(1.0, -1.0)));
      vec2 dir = vec2(-((a + b) - (d + f)), (a + d) - (b + f)); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + 0.02), -4.0, 4.0);
      return mix(c, (tap(dir * 0.33) + tap(-dir * 0.33) + (n + s + e + w) * 0.25) / 3.0, 0.8);
    }
    return c;
  }
  vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
  return clamp(c + (c * 4.0 - n - s - e - w) * uSharp.x, lo, hi);
}
// ACES reference rendering and output transforms, fitted by Stephen Hill
vec3 aces(vec3 x){
  const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  x = I * (x / 0.6);
  x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(O * x, 0.0, 1.0);
}
void main(){
  vec2 uv = vUv; vec2 cc = uv - 0.5;
  vec3 c = resolve(sane(texture2D(tSrc, uv).rgb, 6e4));
  if (uMix2.w > 0.0) { vec4 b = texture2D(tDof, uv); float k = max(abs(coc(linZ(texture2D(tDepth, uv).x))), min(b.a, 1.0) * step(0.5, uNearK)); c = mix(c, b.rgb, smoothstep(0.05, 0.5, k)); }
  vec3 base = c;
  if (uMix.x > 0.0) { vec2 a = texture2D(tAO, uv).rg; float keep = smoothstep(2.0, 6.0, luma(c));
    c *= mix(mix(1.0, a.r, uMix.x) * mix(1.0, a.g, uMix2.x), 1.0, keep); }
  if (uMix2.y > 0.0) { vec3 g = texture2D(tGI, uv).rgb; vec3 alb = clamp(base / (luma(base) + 0.15), 0.0, 2.0) * 0.35; c += g * alb * uMix2.y; }
  if (uMix2.z > 0.0) c += texture2D(tVol, uv).rgb * uMix2.z;
  c += texture2D(tBloom, uv).rgb * uMix.y;
  if (uMix.z > 0.0) c += texture2D(tRays, uv).rgb * uMix.z;
  c = aces(c * uMix.w * exp2(texture2D(tAdapt, vec2(0.5)).r));
  c = pow(c, vec3(1.0 / 2.2));
  c = c * uGain + uLift * (1.0 - c);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uGrade.x);
  c = clamp((c - 0.5) * uGrade.y + 0.5, 0.0, 1.0);
  float v = dot(cc, cc) * 2.0;
  c *= 1.0 - uGrade.z * smoothstep(0.15, 1.1, v);
  c = mix(c, vec3(0.5, 0.02, 0.0), uFx.z * smoothstep(0.2, 1.0, v));
  c += uFlashCol * uFx.y;
  c += (ign(gl_FragCoord.xy + fract(uFx.x) * 91.7) - 0.5) * uGrade.w;
  gl_FragColor = vec4(c * (1.0 - uFx.w), 1.0);
}`;

// Temporal antialiasing: each frame is drawn a fraction of a pixel off and blended with
// the history reprojected through depth, clipped to what the neighbourhood holds now.
export const TAA_FS = HEAD + `uniform sampler2D tHist; uniform mat4 uReproj; uniform float uBlend;
float sat1(float x){ return clamp(x, 0.0, 1.0); }
vec3 tm(vec3 c){ return c / (1.0 + luma(c)); } vec3 itm(vec3 c){ return c / max(1.0 - luma(c), 1e-3); }
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 rgb(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 hist(vec2 uv){ // Catmull-Rom in five taps keeps the history sharp
  vec2 size = 1.0 / uTexel, p = uv * size, c = floor(p - 0.5) + 0.5, f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
  vec2 t0 = (c - 1.0) * uTexel, t3 = (c + 2.0) * uTexel, t12 = (c + w2 / w12) * uTexel;
  vec3 s = texture2D(tHist, vec2(t12.x, t0.y)).rgb * w12.x * w0.y + texture2D(tHist, vec2(t0.x, t12.y)).rgb * w0.x * w12.y + texture2D(tHist, t12).rgb * w12.x * w12.y
    + texture2D(tHist, vec2(t3.x, t12.y)).rgb * w3.x * w12.y + texture2D(tHist, vec2(t12.x, t3.y)).rgb * w12.x * w3.y;
  return max(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
}
void main(){
  vec3 c = sane(texture2D(tSrc, vUv).rgb, 6e4);
  if (uBlend <= 0.0) { gl_FragColor = vec4(c, 1.0); return; }
  vec3 m1 = vec3(0.0), m2 = vec3(0.0), cur = ycc(tm(c)); float dz = 1.0; vec2 duv = vUv;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 uv = vUv + vec2(float(i), float(j)) * uTexel; vec3 s = (i == 0 && j == 0) ? cur : ycc(tm(sane(texture2D(tSrc, uv).rgb, 6e4)));
    m1 += s; m2 += s * s;
    if (i == 0 || j == 0) { float d = texture2D(tDepth, uv).x; if (d < dz) { dz = d; duv = uv; } }
  }
  m1 /= 9.0; vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  vec4 q = uReproj * vec4(duv * 2.0 - 1.0, dz * 2.0 - 1.0, 1.0); vec2 vel = q.xy / q.w * 0.5 + 0.5 - duv, huv = vUv + vel;
  if (any(lessThan(huv, vec2(0.0))) || any(greaterThan(huv, vec2(1.0)))) { gl_FragColor = vec4(c, 1.0); return; }
  float speed = length(vel / uTexel);
  vec3 h = ycc(tm(sane(hist(huv), 6e4))), ext = sd * mix(1.25, 0.8, sat1(speed / 20.0)) + 1e-4, off = h - m1;
  vec3 u = abs(off / ext); float mx = max(u.x, max(u.y, u.z)); if (mx > 1.0) h = m1 + off / mx;
  float k = uBlend * mix(1.0, 0.85, sat1(speed / 30.0));
  gl_FragColor = vec4(itm(max(rgb(mix(cur, h, k)), 0.0)), 1.0);
}`;

// Metering: the centre-weighted mean of log luminance, eased over time.
export const METER_FS = HEAD + `void main(){ vec3 acc = vec3(0.0);
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) acc += sane(texture2D(tSrc, vUv + (vec2(float(i), float(j)) - 1.5) / 128.0).rgb, 16.0);
  vec2 d = vUv - vec2(0.5, 0.45); float w = 0.25 + exp(-dot(d, d) * 6.0);
  gl_FragColor = vec4(log2(max(luma(acc / 16.0), 1e-3)) * w, w, 0.0, 1.0); }`;
// uAdapt: x target log2 luminance, y share of the error corrected, z range in stops, w easing
export const ADAPT_FS = HEAD + `uniform sampler2D tPrev; uniform vec4 uAdapt; uniform float uBase;
void main(){ vec2 s = vec2(0.0);
  for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) s += texture2D(tSrc, (vec2(float(i), float(j)) * 4.0 + 2.0) / 32.0).rg;
  float now = s.x / max(s.y, 1e-4) + log2(uBase);
  float want = clamp((uAdapt.x - now) * uAdapt.y, -uAdapt.z, uAdapt.z);
  float was = texture2D(tPrev, vec2(0.5)).r; if (isnan(was)) was = want;
  gl_FragColor = vec4(mix(was, want, uAdapt.w), 0.0, 0.0, 1.0); }`;
