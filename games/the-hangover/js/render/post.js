// HDR post chain: occlusion, contact shadows, screen-space bounce and reflections, volumetric light,
// depth of field, bloom, exposure, ACES and the grade.
import * as THREE from '../../vendor/three.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `
varying vec2 vUv; uniform sampler2D tCol, tDepth; uniform vec2 uPx, uTan; uniform float uNear, uFar;
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec2 snap(vec2 uv){ return (clamp(floor(uv / uPx), vec2(0.0), 1.0 / uPx - 1.0) + 0.5) * uPx; }
vec3 vpos(vec2 uv){ uv = snap(uv); float z = lin(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
vec2 proj(vec3 p){ return p.xy / max(-p.z, 1e-3) / uTan * 0.5 + 0.5; }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;
const NORMAL = `
vec3 nrmAt(vec2 uv, vec3 p){
  vec3 r = vpos(uv + vec2(uPx.x, 0.0)) - p, l = p - vpos(uv - vec2(uPx.x, 0.0)), u = vpos(uv + vec2(0.0, uPx.y)) - p, b = p - vpos(uv - vec2(0.0, uPx.y));
  return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b)); }
`;

// Horizon-based occlusion over a few slices. rgb: bounced light, a: visibility (occlusion only).
const gtao = (S, T, gi) => HEAD + NORMAL + `
uniform float uRad, uGI, uContact; uniform vec3 uL;
void main(){
  vec2 c0 = snap(vUv); float d0 = texture2D(tDepth, c0).x;
  if (d0 >= 0.99999) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  vec3 p = vpos(c0); float z = -p.z; vec3 n = nrmAt(c0, p); vec3 V = normalize(-p);
  float rad = uRad * clamp(z * 0.12, 0.7, 2.5);
  vec2 sr = min(rad / z / uTan * 0.5, vec2(0.25));
  float j = ign(gl_FragCoord.xy), j2 = ign(gl_FragCoord.yx + 17.0), vis = 0.0; vec3 gi = vec3(0.0);
  for (int s = 0; s < ${S}; s++) {
    float a = (float(s) + j) / ${S}.0 * 3.14159; vec2 dir = vec2(cos(a), sin(a));
    vec3 dv = vec3(dir, 0.0), ortho = dv - V * dot(dv, V), axis = normalize(cross(dv, V));
    vec3 pn = n - axis * dot(n, axis); float pl = length(pn);
    float cosN = clamp(dot(pn, V) / max(pl, 1e-4), -1.0, 1.0); float nA = sign(dot(ortho, pn)) * acos(cosN);
    vec2 hc = vec2(-1.0);
    for (int side = 0; side < 2; side++) {
      float sg = side == 0 ? -1.0 : 1.0; float h = -1.0;
      for (int t = 0; t < ${T}; t++) {
        float f = (float(t) + j2) / ${T}.0; f = f * f * 0.85 + f * 0.15;
        vec2 uv = c0 + dir * sg * max(f, 0.02) * sr + dir * sg * uPx;
        vec3 q = vpos(uv) - p; float l = length(q);
        float c = dot(q, V) / max(l, 1e-4);
        float fall = clamp(1.0 - (l - rad * 0.4) / (rad * 0.8), 0.0, 1.0);
        h = max(h, mix(-1.0, c, fall));
        ${gi ? `if (t >= ${T} - 2) { vec2 uv2 = c0 + dir * sg * (0.8 + f * 2.2) * sr; vec3 q2 = vpos(uv2) - p; float l2 = dot(q2, q2);
          gi += min(texture2D(tCol, uv2).rgb, vec3(8.0)) * max(dot(q2, n), 0.0) * inversesqrt(l2 + 1e-4) / (1.0 + l2 / (rad * rad * 3.0)); }` : ''}
      }
      if (side == 0) hc.x = h; else hc.y = h;
    }
    float h0 = nA + max(-acos(clamp(hc.x, -1.0, 1.0)) - nA, -1.5708), h1 = nA + min(acos(clamp(hc.y, -1.0, 1.0)) - nA, 1.5708);
    vis += pl * 0.25 * ((cosN + 2.0 * h0 * sin(nA) - cos(2.0 * h0 - nA)) + (cosN + 2.0 * h1 * sin(nA) - cos(2.0 * h1 - nA)));
  }
  float ao = clamp(vis / ${S}.0, 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(50.0, 100.0, z));
  gl_FragColor = vec4(${gi ? `gi / ${S * 4}.0 * uGI * (1.0 - smoothstep(25.0, 50.0, z))` : 'vec3(0.0)'}, ao);
}`;

// Short march toward the sun through the depth buffer. Packed beside nothing else so it can be applied to lit pixels only.
const contact = N => HEAD + NORMAL + `
uniform vec3 uL; uniform float uContact;
void main(){
  vec2 c0 = snap(vUv); float d0 = texture2D(tDepth, c0).x; float v = 1.0;
  if (d0 < 0.99999) {
    vec3 p = vpos(c0); float z = -p.z; vec3 n = nrmAt(c0, p);
    if (z < 35.0 && dot(n, uL) > 0.05) {
      float len = 0.2 + z * 0.025, j = ign(gl_FragCoord.xy); vec3 o = p + n * (0.01 + z * 0.003);
      for (int i = 0; i < ${N}; i++) {
        float t = (float(i) + j) / ${N}.0; vec3 q = o + uL * len * t * (0.5 + 0.5 * t);
        vec2 uv = proj(q); if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
        vec3 s = vpos(uv); float dz = s.z - q.z;
        if (dz > 0.003 * z + 0.004 && dz < 0.1 + len * 0.6 && dot(s - p, n) > 0.008 + 0.003 * z) { v = 1.0 - uContact * (1.0 - t * 0.7) * (1.0 - smoothstep(22.0, 35.0, z)); break; }
      }
    }
  }
  gl_FragColor = vec4(v, v, v, 1.0);
}`;

const BILAT = HEAD + `uniform sampler2D tSrc; uniform vec2 uDir;
void main(){ float z = lin(texture2D(tDepth, vUv).x); vec4 acc = vec4(0.0); float ws = 0.0;
  for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float w = exp(-float(i * i) / 8.0) * max(0.0, 1.0 - abs(lin(texture2D(tDepth, uv).x) - z) / (0.04 * z + 0.04));
    acc += texture2D(tSrc, uv) * w; ws += w; }
  gl_FragColor = ws > 0.0 ? acc / ws : texture2D(tSrc, vUv); }`;

// Screen-space reflections on upward faces near the floor, for wet ground and polished floors without a mirror.
const ssr = N => HEAD + NORMAL + `
uniform mat4 uCamW; uniform float uFloor, uAmt, uWet; uniform sampler2D tNoise;
void main(){
  vec2 c0 = snap(vUv); gl_FragColor = vec4(0.0);
  if (texture2D(tDepth, c0).x >= 0.99999) return;
  vec3 p = vpos(c0); vec3 n = nrmAt(c0, p); vec3 wn = mat3(uCamW) * n; vec3 wp = (uCamW * vec4(p, 1.0)).xyz;
  if (wn.y < 0.95 || abs(wp.y - uFloor) > 0.08) return;
  float mask = uAmt;
  if (uWet > 0.0) { float w = texture2D(tNoise, wp.xz * 0.06).g; mask *= mix(0.35, 1.0, smoothstep(0.5, 0.62, w + (uWet - 0.5) * 0.3)); }
  vec3 V = normalize(p); vec3 up = normalize(transpose(mat3(uCamW)) * vec3(0.0, 1.0, 0.0));
  vec3 R = reflect(V, up);
  float st = 0.15 + -p.z * 0.02, t = st * ign(gl_FragCoord.xy); vec3 q = p;
  for (int i = 0; i < ${N}; i++) {
    t += st; st *= 1.18; q = p + R * t; if (q.z > -0.05) break;
    vec2 uv = proj(q); if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
    float sz = lin(texture2D(tDepth, uv).x), dz = -q.z - sz;
    if (dz > 0.0 && dz < st * 2.5 + 0.2) {
      float a = t - st, b = t; for (int k = 0; k < 4; k++) { float m = 0.5 * (a + b); vec3 r = p + R * m; if (-r.z > lin(texture2D(tDepth, proj(r)).x)) b = m; else a = m; }
      uv = proj(p + R * b); vec2 e = smoothstep(0.0, 0.12, uv) * smoothstep(0.0, 0.12, 1.0 - uv);
      float F = 0.04 + 0.96 * pow(1.0 - max(dot(-V, up), 0.0), 5.0);
      gl_FragColor = vec4(min(texture2D(tCol, uv).rgb, vec3(16.0)), e.x * e.y * mask * clamp(F * 1.6, 0.0, 1.0)); return;
    }
  }
}`;

const vol = (N, L) => HEAD + `
uniform highp sampler2D tShadow; uniform sampler2D tNoise; uniform mat4 uShadowM, uCamW; uniform vec3 uSunCol, uSunDir, uLo, uHi; uniform vec4 uFog; uniform float uTime, uOut;
uniform vec4 uLP[${L}]; uniform vec3 uLC[${L}]; uniform vec4 uLD[${L}];
float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
void main(){
  vec3 vp = vpos(vUv); float dist = length(vp); vec3 ro = uCamW[3].xyz, rd = mat3(uCamW) * (vp / dist);
  float far = min(dist, uFog.w); vec3 acc = vec3(0.0);
  ${N ? `if (uSunCol.r + uSunCol.g + uSunCol.b > 0.0) {
    vec3 rs = rd + vec3(equal(rd, vec3(0.0))) * 1e-5; vec3 ta = (uLo - ro) / rs, tb = (uHi - ro) / rs;
    vec3 t0v = min(ta, tb), t1v = max(ta, tb); float t0 = max(max(t0v.x, t0v.y), max(t0v.z, 0.0)), t1 = min(min(t1v.x, t1v.y), min(t1v.z, far));
    if (t1 > t0) {
      float j = ign(gl_FragCoord.xy), ph = mix(hg(dot(rd, uSunDir), 0.55), 0.08, 0.4), lit = 0.0, st = (t1 - t0) / ${N}.0;
      for (int i = 0; i < ${N}; i++) {
        vec3 p = ro + rd * (t0 + st * (float(i) + j));
        float den = uFog.x * exp(-max(p.y - uFog.y, 0.0) * uFog.z) * (0.55 + 0.9 * texture2D(tNoise, p.xz * 0.05 + p.y * 0.03 + uTime * 0.006).r);
        vec4 sc = uShadowM * vec4(p, 1.0); sc.xyz /= sc.w; float vis = uOut;
        if (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0) vis = step(sc.z - 0.001, textureLod(tShadow, sc.xy, 0.0).r);
        lit += vis * den * st;
      }
      acc = uSunCol * lit * ph;
    } }` : ''}
  for (int i = 0; i < ${L}; i++) {
    if (uLP[i].w <= 0.0) continue;
    vec3 q = ro - uLP[i].xyz; float b = dot(rd, q), c = max(dot(q, q) - b * b, 0.0); float s = inversesqrt(c + 0.3);
    float I = s * (atan((dist + b) * s) - atan(b * s));
    I *= 1.0 - smoothstep(uLP[i].w * 0.3, uLP[i].w, sqrt(c));
    if (uLD[i].w > -1.5) { vec3 cp = ro + rd * clamp(-b, 0.0, dist) - uLP[i].xyz; I *= smoothstep(uLD[i].w - 0.1, uLD[i].w + 0.25, dot(normalize(cp + uLD[i].xyz * 0.3), uLD[i].xyz)); }
    acc += uLC[i] * I;
  }
  gl_FragColor = vec4(min(acc, vec3(16.0)), 1.0);
}`;

const RAYS = HEAD + `uniform vec2 uSun; uniform float uAmt, uAsp;
void main(){ vec2 d = (uSun - vUv) / 24.0 * 0.85; vec2 uv = vUv + d * ign(gl_FragCoord.xy); float acc = 0.0, w = 1.0;
  for (int i = 0; i < 24; i++) { uv += d; vec2 c = clamp(uv, 0.001, 0.999);
    acc += step(0.99999, texture2D(tDepth, c).x) * w * (1.0 - smoothstep(0.0, 0.55, length((c - uSun) * vec2(uAsp, 1.0)))); w *= 0.95; }
  gl_FragColor = vec4(vec3(acc / 12.0 * uAmt), 1.0); }`;

const BLUR = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uDir;
void main(){ vec4 c = texture2D(tSrc, vUv) * 0.227;
  c += (texture2D(tSrc, vUv + uDir * 1.385) + texture2D(tSrc, vUv - uDir * 1.385)) * 0.316;
  c += (texture2D(tSrc, vUv + uDir * 3.23) + texture2D(tSrc, vUv - uDir * 3.23)) * 0.070; gl_FragColor = c; }`;

// Folds occlusion, bounce, reflections and scattered light into the scene colour.
const COMBINE = HEAD + `
uniform sampler2D tAO, tContact, tVol, tSSR, tRays; uniform vec4 uOn; uniform float uAO, uRays; uniform vec3 uRayCol, uSunShare; uniform vec2 uLo;
vec4 up(sampler2D t, float z){ // depth-aware upsample
  vec2 g = vUv / uLo - 0.5, b = floor(g), f = g - b; vec4 acc = vec4(0.0); float ws = 0.0;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)); vec2 uv = (b + o + 0.5) * uLo;
    float w = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) + 0.01;
    w /= 0.02 + abs(lin(texture2D(tDepth, uv).x) - z) / z; acc += texture2D(t, uv) * w; ws += w; }
  return acc / ws; }
void main(){
  vec3 c = texture2D(tCol, vUv).rgb; c = clamp(c, 0.0, 200.0);
  if (!(c.r >= 0.0)) c = vec3(0.0);
  float d = texture2D(tDepth, vUv).x, z = lin(d);
  if (d < 0.99999) {
    float l = lum(c);
    if (uOn.x > 0.0) { vec4 a = up(tAO, z); float ao = mix(1.0, a.a, uAO);
      // multi-bounce fit keeps bright surfaces from going grey; emitters are spared
      vec3 mb = max(vec3(ao), ((ao * 0.6 - 0.33) * ao + 0.73) * ao * vec3(1.0, 0.97, 0.94) );
      float spare = smoothstep(uSunShare.y, uSunShare.y * 4.0, l);
      vec3 alb = clamp(c / (l + uSunShare.z), 0.0, 1.5);
      c = c * mix(mix(vec3(ao), mb, 0.5), vec3(1.0), spare) + a.rgb * alb * 0.6; }
    if (uOn.y > 0.0) { float s = texture2D(tContact, vUv).r; c *= mix(1.0, s, uSunShare.x * smoothstep(uSunShare.z * 0.5, uSunShare.z * 2.0, l)); }
    if (uOn.w > 0.0) { vec4 r = texture2D(tSSR, vUv); c = mix(c, r.rgb, r.a); }
  }
  if (uOn.z > 0.0) c += texture2D(tVol, vUv).rgb;
  if (uRays > 0.0) c += texture2D(tRays, vUv).r * uRayCol;
  gl_FragColor = vec4(c, 1.0);
}`;

const COC = `uniform float uFocus, uDof, uDead, uAll;
float coc(float z){ float c = (z - uFocus) / max(z, 0.05); c = sign(c) * max(abs(c) - uDead, 0.0); if (c < 0.0) c *= 0.8; c = clamp(c * uDof, -1.0, 1.0); return abs(c) < uAll ? uAll : c; }`;
const DOFPRE = HEAD + COC + `void main(){ vec3 c = vec3(0.0); float k = 0.0, kn = 0.0;
  for (int i = 0; i < 4; i++) { vec2 uv = vUv + (vec2(float(i & 1), float(i >> 1)) - 0.5) * uPx; float q = coc(lin(texture2D(tDepth, uv).x));
    c += min(texture2D(tCol, uv).rgb, vec3(24.0)); k += q; kn = min(kn, q); }
  gl_FragColor = vec4(c * 0.25, kn < -0.05 ? kn : k * 0.25); }`;
const dof = N => `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uMax;
void main(){ vec4 c0 = texture2D(tSrc, vUv); float r0 = abs(c0.a) * uMax; vec3 acc = c0.rgb; float ws = 1.0, near = max(-c0.a, 0.0);
  for (int i = 0; i < ${N}; i++) { float f = (float(i) + 0.5) / ${N}.0, a = float(i) * 2.39996, r = sqrt(f) * uMax;
    vec4 s = texture2D(tSrc, vUv + vec2(cos(a), sin(a)) * r * uPx); float rs = abs(s.a) * uMax;
    if (s.a > c0.a) rs = min(rs, r0 * 2.0);
    float w = smoothstep(r - 1.0, r + 0.5, rs); acc += s.rgb * w; ws += w; near = max(near, -s.a * w * step(r, rs)); }
  gl_FragColor = vec4(acc / ws, near); }`;

const DOWN = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform vec2 uThr;
vec3 s(vec2 o){ return min(texture2D(tSrc, vUv + o * uPx).rgb, vec3(60.0)); }
void main(){
  vec3 c = s(vec2(0.0)) * 0.125 + (s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1))) * 0.125
    + (s(vec2(-2, 0)) + s(vec2(2, 0)) + s(vec2(0, -2)) + s(vec2(0, 2))) * 0.0625 + (s(vec2(-2, -2)) + s(vec2(2, -2)) + s(vec2(-2, 2)) + s(vec2(2, 2))) * 0.03125;
  if (uThr.x > 0.0) { float l = max(c.r, max(c.g, c.b)), t = uThr.x, k = clamp(l - t * 0.5, 0.0, t); k = k * k / (2.0 * t); c *= max(k, l - t) / max(l, 1e-4); }
  gl_FragColor = vec4(c, 1.0); }`;
const UP = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(tSrc, vUv + vec2(float(i), float(j)) * uPx).rgb * float((2 - abs(i)) * (2 - abs(j)));
  gl_FragColor = vec4(c / 16.0 * uK, 1.0); }`;

// Metering: centre-weighted log luminance with extra weight on the subject.
const METER = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec4 uSub; uniform float uAsp;
void main(){ float acc = 0.0;
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) acc += log2(clamp(dot(texture2D(tSrc, vUv + (vec2(float(i), float(j)) - 1.5) / 128.0).rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-4, 64.0));
  vec2 q = vUv - 0.5; float w = 1.0 - smoothstep(0.1, 0.7, length(q)) * 0.8;
  if (uSub.w > 0.0) { float r = length((vUv - uSub.xy) * vec2(uAsp, 1.0)) / uSub.z; w += uSub.w * exp(-r * r); }
  gl_FragColor = vec4(acc / 16.0 * w, w, 0.0, 1.0); }`;
const METER2 = `varying vec2 vUv; uniform sampler2D tSrc; void main(){ vec2 a = vec2(0.0); for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) a += texture2D(tSrc, vUv + (vec2(float(i), float(j)) - 1.5) / 32.0).rg; gl_FragColor = vec4(a / 16.0, 0.0, 1.0); }`;
// The colour of the light, guessed from the less vivid parts of the frame. rg: log2(r/g), log2(b/g); b: weight.
const CHROMA = `varying vec2 vUv; uniform sampler2D tSrc;
void main(){ vec3 acc = vec3(0.0);
  for (int i = 0; i < 6; i++) for (int j = 0; j < 6; j++) {
    vec3 c = clamp(texture2D(tSrc, vUv + (vec2(float(i), float(j)) - 2.5) / 48.0).rgb, 1e-4, 64.0);
    vec2 q = log2(c.rb / c.g); float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float w = sqrt(min(l, 4.0)) * (1.0 - 0.85 * smoothstep(1.0, 2.5, length(q)));
    acc += vec3(q * w, w); }
  gl_FragColor = vec4(acc / 36.0, 1.0); }`;
// r: stops, g: metered level, ba: log2 gains for red and blue
const ADAPT = `varying vec2 vUv; uniform sampler2D tSrc, tPrev, tChroma; uniform vec4 uP; uniform vec4 uQ; // key, amount, rate, down | up, balance
void main(){ vec2 a = vec2(0.0); vec3 ch = vec3(0.0);
  for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) { vec2 uv = (vec2(float(i), float(j)) + 0.5) / 8.0; a += texture2D(tSrc, uv).rg; ch += texture2D(tChroma, uv).rgb; }
  float avg = a.x / max(a.y, 1e-4); float want = clamp((log2(uP.x) - avg) * uP.y, -uP.w, uQ.x);
  vec2 hue = ch.xy / max(ch.z, 1e-4); float over = max(length(hue) - uQ.z, 0.0) / max(length(hue), 1e-4);
  vec2 bal = clamp(-hue * over * uQ.y * 2.0, -0.3, 0.3);
  vec4 prev = texture2D(tPrev, vec2(0.5)); if (!(abs(prev.r) < 20.0) || !(abs(prev.b) < 8.0) || !(abs(prev.a) < 8.0)) prev = vec4(want, avg, bal);
  gl_FragColor = vec4(mix(prev.r, want, uP.z), avg, mix(prev.ba, bal, uP.z)); }`;

const FINAL = HEAD + COC + `
uniform sampler2D tDof, tBloom, tExp, tWide;
uniform float uExp, uBloom, uSat, uCon, uVig, uGrain, uTime, uFringe, uSharp, uAsp, uSeed;
uniform vec3 uTint, uLift, uGamma, uGain, uShad, uHigh;
uniform vec4 uFx;   // daze, mono, flash, hurt
uniform vec4 uFx2;  // glare, cctv, warm, halation
uniform vec4 uFx3;  // motion, flashbulb, bright, haze count
uniform vec4 uHaze[4];
uniform float uBlack; uniform vec4 uTone; // toe, shoulder, slope, pivot
vec3 aces(vec3 x){
  const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  x = I * (x / 0.6); x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(O * x, 0.0, 1.0); }
vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 scene(vec2 uv){
  vec3 c = texture2D(tCol, uv).rgb;
  if (uDof > 0.001 || uAll > 0.001) { vec4 b = texture2D(tDof, uv); float k = abs(coc(lin(texture2D(tDepth, uv).x))); c = mix(c, b.rgb, smoothstep(0.03, 0.3, max(k, b.a))); }
  return c; }
void main(){
  vec2 uv = vUv; float t = uTime;
  float daze = uFx.x, cctv = uFx2.y;
  if (cctv > 0.0) { vec2 q = uv - 0.5; uv = mix(uv, 0.5 + q * (0.92 + 0.25 * dot(q, q)), cctv);
    float roll = step(0.985, fract(uv.y * 0.7 - t * 0.11)); uv.x += roll * 0.004 * cctv * uFx3.x; }
  for (int i = 0; i < 4; i++) { if (float(i) >= uFx3.w) break; vec4 h = uHaze[i]; vec2 q = (uv - h.xy) * vec2(uAsp, 1.0) / h.z;
    float m = (1.0 - smoothstep(0.3, 1.0, length(q))) * h.w;
    if (m > 0.0) uv += vec2(sin(uv.y * 180.0 + t * 9.0 + sin(uv.x * 40.0 + t * 3.0)), cos(uv.x * 150.0 - t * 7.0)) * 0.0022 * m; }
  if (daze > 0.0) { float m = daze * uFx3.x; uv += vec2(sin(uv.y * 5.0 + t * 1.3), cos(uv.x * 4.0 + t * 1.1)) * 0.006 * m; uv = 0.5 + (uv - 0.5) * (1.0 - 0.03 * m * (0.5 + 0.5 * sin(t * 0.9))); }
  vec2 cq = uv - 0.5;
  vec3 c = scene(uv);
  float fr = uFringe + daze * 0.006 + uFx.w * 0.004;
  if (fr > 0.0) { c.r = mix(c.r, texture2D(tCol, uv + cq * fr).r, 0.8); c.b = mix(c.b, texture2D(tCol, uv - cq * fr).b, 0.8); }
  if (uSharp > 0.0 && uAll < 0.01) { vec3 nb = (texture2D(tCol, uv + vec2(uPx.x, 0.0)).rgb + texture2D(tCol, uv - vec2(uPx.x, 0.0)).rgb + texture2D(tCol, uv + vec2(0.0, uPx.y)).rgb + texture2D(tCol, uv - vec2(0.0, uPx.y)).rgb) * 0.25;
    float k = uDof > 0.001 ? 1.0 - smoothstep(0.0, 0.1, abs(coc(lin(texture2D(tDepth, uv).x)))) : 1.0;
    c = max(c + clamp(c - nb, -c * 0.5, c * 0.5) * uSharp * k, 0.0); }
  if (daze > 0.0) { // double vision drifting apart and back
    float ph = t * 2.2 * uFx3.x; vec2 o = vec2(cos(ph * 0.7), sin(ph) * 0.4) * (0.012 + 0.012 * sin(ph * 0.5)) * daze + vec2(0.008, 0.0) * daze;
    vec3 g = texture2D(tDof, uv + o).rgb; if (uDof <= 0.001 && uAll <= 0.001) g = texture2D(tCol, uv + o).rgb;
    c = mix(c, g, 0.42 * min(daze * 1.5, 1.0)); }
  if (cctv > 0.0) { vec2 px = vec2(1.0 / 480.0, 0.0); c = mix(c, (c + texture2D(tCol, uv - px).rgb + texture2D(tCol, uv - px * 2.5).rgb * 0.7) / 2.7, cctv); }

  vec4 E = texture2D(tExp, vec2(0.5)); float ex = uExp * exp2(E.r);
  vec3 bl = texture2D(tBloom, uv).rgb, wide = texture2D(tWide, uv).rgb;
  c += bl * uBloom * (1.0 + uFx2.x * 2.5 + daze * 0.6);
  c += wide * (uFx2.x * 0.35 + daze * 0.03);
  c += vec3(1.0, 0.35, 0.15) * lum(bl) * uFx2.w * 0.25;
  if (uFx3.y > 0.0) { // on-camera flash falls off with distance
    float z = lin(texture2D(tDepth, uv).x); float f = clamp(pow(uFocus / max(z, 0.3), 1.6), 0.15, 1.2); c *= mix(1.0, f, uFx3.y * 0.8); }
  c *= ex * uTint;
  { vec3 wb = vec3(exp2(E.b), 1.0, exp2(E.a)); c *= wb / lum(wb); }
  c *= mix(vec3(1.0), uFx2.z > 0.0 ? vec3(1.18, 1.0, 0.8) : vec3(0.84, 0.98, 1.2), min(abs(uFx2.z), 1.5));
  if (uTone.x > 0.0 || uTone.z != 1.0) { // contrast about the look's mid grey and a deeper toe below it, both holding hue
    float y = max(lum(c), 1e-5), k = clamp(pow(y / uTone.w, uTone.z - 1.0), 0.7, 1.6);
    float t = clamp(y * k / uTone.w, 0.02, 1.0); c *= max(k * pow(t, uTone.x * (1.0 - t * 0.5)), 0.65); }
  c = aces(c);
  float l = lum(c);
  c = max(mix(vec3(l), c, uSat * (1.0 - uFx.y) * (1.0 - uFx.w * 0.4) * (1.0 - uTone.y * smoothstep(0.35, 1.0, l))), 0.0);
  c = srgb(c);
  // grade in display space
  l = lum(c);
  c += uShad * (1.0 - smoothstep(0.0, 0.5, l)) + uHigh * smoothstep(0.4, 1.0, l);
  c = c * uGain + uLift * (1.0 - c);
  c = pow(max(c, 0.0), 1.0 / uGamma);
  if (uBlack != 0.0) c = uBlack > 0.0 ? max(c - uBlack, 0.0) / (1.0 - uBlack) : c * (1.0 + uBlack) - uBlack;
  c = clamp(c, 0.0, 1.0);
  vec3 sc = c * c * (3.0 - 2.0 * c);
  c = uCon >= 1.0 ? mix(c, sc, clamp((uCon - 1.0) * 2.5, 0.0, 1.0)) : mix(vec3(0.5), c, uCon);
  if (uFx.y > 0.0) c = mix(c, vec3(lum(c)) * vec3(1.0, 0.99, 0.97), uFx.y);
  vec2 vq = (vUv - 0.5) * vec2(mix(1.0, uAsp, 0.5), 1.0); float v = dot(vq, vq);
  c *= 1.0 - clamp(v * uVig * 1.3, 0.0, 0.9);
  if (cctv > 0.0) { vec3 s = vec3(lum(c)) * vec3(0.93, 1.0, 1.04); s = mix(c, s, 0.7);
    s *= 0.9 + 0.1 * sin(vUv.y * 900.0); s += (hash(vec2(floor(vUv.y * 240.0), floor(t * 15.0))) - 0.5) * 0.04;
    s = s * 0.92 + 0.03; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) s = vec3(0.0); c = mix(c, s, cctv); }
  c = mix(c, vec3(0.45, 0.03, 0.02), clamp(uFx.w * smoothstep(0.08, 0.55, v), 0.0, 0.75));
  float g = hash(floor(vUv / uPx / max(1.0, 0.0012 / uPx.y)) + uSeed * 61.0) + hash(vUv / uPx + uSeed * 17.0) - 1.0;
  c += g * uGrain * (1.0 - abs(lum(c) - 0.45) * 1.2);
  c = mix(c, vec3(1.0, 0.98, 0.95), uFx.z);
  c *= uFx3.z;
  c += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

const FXAA = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx;
float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
  vec3 m = texture2D(tSrc, vUv).rgb;
  float nw = L(texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uPx).rgb), ne = L(texture2D(tSrc, vUv + vec2(1.0, -1.0) * uPx).rgb);
  float sw = L(texture2D(tSrc, vUv + vec2(-1.0, 1.0) * uPx).rgb), se = L(texture2D(tSrc, vUv + vec2(1.0, 1.0) * uPx).rgb), lm = L(m);
  float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.03, hi * 0.12)) { gl_FragColor = vec4(m, 1.0); return; }
  vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float red = max((nw + ne + sw + se) * 0.03125, 1.0 / 128.0);
  d = clamp(d / (min(abs(d.x), abs(d.y)) + red), -8.0, 8.0) * uPx;
  vec3 a = 0.5 * (texture2D(tSrc, vUv + d * -0.1667).rgb + texture2D(tSrc, vUv + d * 0.1667).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tSrc, vUv + d * -0.5).rgb + texture2D(tSrc, vUv + d * 0.5).rgb);
  float lb = L(b); gl_FragColor = vec4(lb < lo || lb > hi ? a : b, 1.0); }`;

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    const ext = renderer.extensions;
    this.type = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.hdr = this.type === THREE.HalfFloatType;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g, null); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.mats = [];
    const V = v => ({ value: v }), V3 = (a = 0, b = 0, c = 0) => V(new THREE.Vector3(a, b, c)), V4 = (a = 0, b = 0, c = 0, d = 0) => V(new THREE.Vector4(a, b, c, d));
    const mk = (fs, u, extra = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...extra }); this.mats.push(m); return m; };
    this.base = { tCol: V(null), tDepth: V(null), uPx: V(new THREE.Vector2()), uNear: V(0.1), uFar: V(1000), uTan: V(new THREE.Vector2()) };
    const B = o => ({ ...this.base, ...o });
    const slices = q.ao >= 20 ? 4 : q.ao >= 14 ? 3 : 2, steps = Math.max(3, Math.round(q.ao / slices));
    if (q.ao) this.ao = mk(gtao(slices, steps, q.gi), B({ uRad: V(0.8), uGI: V(0), uContact: V(0), uL: V3() }));
    if (q.contact) this.contact = mk(contact(q.contact), B({ uL: V3(), uContact: V(0.6) }));
    if (q.ssr) this.ssr = mk(ssr(q.ssr), B({ uCamW: V(new THREE.Matrix4()), uFloor: V(0), uAmt: V(0), uWet: V(0), tNoise: V(null) }));
    this.bilat = mk(BILAT, B({ tSrc: V(null), uDir: V(new THREE.Vector2()) }));
    const NL = this.NL = Math.max(1, q.volLights);
    this.vol = mk(vol(q.vol, NL), B({ tShadow: V(null), tNoise: V(null), uShadowM: V(new THREE.Matrix4()), uCamW: V(new THREE.Matrix4()), uSunCol: V3(), uSunDir: V3(0, 1, 0), uLo: V3(-1e5, -1e5, -1e5), uHi: V3(1e5, 1e5, 1e5),
      uFog: V4(0.01, 0, 0.05, 60), uTime: V(0), uOut: V(0), uLP: V(Array.from({ length: NL }, () => new THREE.Vector4())), uLC: V(Array.from({ length: NL }, () => new THREE.Vector3())), uLD: V(Array.from({ length: NL }, () => new THREE.Vector4(0, -1, 0, -2))) }));
    this.rays = mk(RAYS, B({ uSun: V(new THREE.Vector2()), uAmt: V(0), uAsp: V(1.7) }));
    this.blur = mk(BLUR, { tSrc: V(null), uDir: V(new THREE.Vector2()) });
    this.comb = mk(COMBINE, B({ tAO: V(null), tContact: V(null), tVol: V(null), tSSR: V(null), tRays: V(null), uOn: V4(), uAO: V(1), uRays: V(0), uRayCol: V3(), uSunShare: V3(0.5, 4, 0.2), uLo: V(new THREE.Vector2()) }));
    this.down = mk(DOWN, { tSrc: V(null), uPx: V(new THREE.Vector2()), uThr: V(new THREE.Vector2()) });
    this.up = mk(UP, { tSrc: V(null), uPx: V(new THREE.Vector2()), uK: V(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.lens = { uFocus: V(3), uDof: V(0), uDead: V(0.05), uAll: V(0) };
    this.u = { ...this.base, tCol: V(null), ...this.lens, tDof: V(null), tBloom: V(null), tExp: V(null), tWide: V(null),
      uExp: V(1), uBloom: V(0.06), uSat: V(1), uCon: V(1), uVig: V(0.3), uGrain: V(0.02), uTime: V(0), uFringe: V(0), uSharp: V(0), uAsp: V(1.7), uSeed: V(0),
      uTint: V3(1, 1, 1), uLift: V3(), uGamma: V3(1, 1, 1), uGain: V3(1, 1, 1), uShad: V3(), uHigh: V3(), uFx: V4(), uFx2: V4(), uBlack: V(0), uTone: V4(0, 0, 1, 0.16), uFx3: V4(1, 0, 1, 0), uHaze: V([0, 1, 2, 3].map(() => new THREE.Vector4())) };
    this.dofPre = mk(DOFPRE, { ...this.base, tCol: this.u.tCol, ...this.lens });
    this.dof = mk(dof(q.dof || 8), { tSrc: V(null), uPx: V(new THREE.Vector2()), uMax: V(6) });
    this.final = mk(FINAL, this.u);
    this.meter = mk(METER, { tSrc: V(null), uSub: V4(), uAsp: this.u.uAsp }); this.meter2 = mk(METER2, { tSrc: V(null) });
    this.chroma = mk(CHROMA, { tSrc: V(null) });
    this.adapt = mk(ADAPT, { tSrc: V(null), tPrev: V(null), tChroma: V(null), uP: V4(0.16, 0.5, 1, 1.5), uQ: V4(1.5, 0, 0, 0) });
    if (q.fxaa) this.fxaa = mk(FXAA, { tSrc: V(null), uPx: this.base.uPx });
    this.targets = [];
    const small = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: this.type, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.m1 = small(32, 32); this.m2 = small(8, 8); this.m3 = small(8, 8); this.e = [small(1, 1), small(1, 1)]; this.ei = 0; this.fresh = true;
    this.p = { ao: 1, contact: 0, gi: 0, vol: false, rays: 0, ssr: 0, bloomAt: 1, adapt: [0.16, 0.5, 1, 1.5], adapt2: [1.5, 0, 0, 0], sub: [0.5, 0.5, 0.2, 0], dofPx: 8 };
  }
  rt(w, h, o = {}) { const t = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { type: this.type, depthBuffer: false, ...o }); this.targets.push(t); return t; }
  free() { for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); } this.targets = []; }
  setSize(w, h) {
    if (w === this.w && h === this.h) return;
    this.free(); this.w = w; this.h = h;
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    const samples = Math.min(this.q.msaa || 0, this.r.capabilities.maxSamples || 0);
    this.main = this.rt(w, h, { depthBuffer: true, depthTexture: dt, samples });
    this.lit = this.rt(w, h);
    const k = this.q.detail >= 4 ? 1.5 : this.q.detail <= 1 ? 3 : 2;
    this.a1 = this.rt(w / k, h / k); this.a2 = this.rt(w / k, h / k);
    if (this.contact) { this.c1 = this.rt(w / k, h / k, { type: THREE.UnsignedByteType }); this.c2 = this.rt(w / k, h / k, { type: THREE.UnsignedByteType }); }
    if (this.ssr) { this.s1 = this.rt(w / 2, h / 2); this.s2 = this.rt(w / 2, h / 2); }
    this.v1 = this.rt(w / 4, h / 4); this.v2 = this.rt(w / 4, h / 4);
    this.r1 = this.rt(w / 4, h / 4); this.r2 = this.rt(w / 4, h / 4);
    this.d1 = this.rt(w / 2, h / 2); this.d2 = this.rt(w / 2, h / 2);
    this.mips = []; let mw = w / 2, mh = h / 2;
    for (let i = 0; i < this.q.bloom && mw > 4; i++) { this.mips.push(this.rt(mw, mh)); mw /= 2; mh /= 2; }
    this.wide = this.rt(this.mips[this.mips.length - 1].width, this.mips[this.mips.length - 1].height);
    if (this.fxaa) this.ldr = this.rt(w, h, { type: THREE.UnsignedByteType });
    this.base.tCol.value = this.main.texture; this.base.tDepth.value = dt; this.base.uPx.value.set(1 / w, 1 / h);
    this.comb.uniforms.uLo.value.set(1 / this.a1.width, 1 / this.a1.height);
    this.u.uAsp.value = this.rays.uniforms.uAsp.value = w / h;
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  blurPass(a, b, k = 1) { const u = this.blur.uniforms; u.tSrc.value = a.texture; u.uDir.value.set(k / a.width, 0); this.pass(this.blur, b); u.tSrc.value = b.texture; u.uDir.value.set(0, k / a.height); this.pass(this.blur, a); }
  bilatPass(a, b) { const u = this.bilat.uniforms; u.tSrc.value = a.texture; u.uDir.value.set(1 / a.width, 0); this.pass(this.bilat, b); u.tSrc.value = b.texture; u.uDir.value.set(0, 1 / a.height); this.pass(this.bilat, a); }

  begin() { this.r.setRenderTarget(this.main); this.r.clear(); }
  finish(cam) {
    const r = this.r, p = this.p, C = this.comb.uniforms, ac = r.autoClear; r.autoClear = false;
    this.base.uNear.value = cam.near; this.base.uFar.value = cam.far;
    const e = cam.projectionMatrix.elements; this.base.uTan.value.set(1 / e[0], 1 / e[5]);
    C.uOn.value.set(0, 0, 0, 0);
    if (this.ao && p.ao > 0) { this.ao.uniforms.uGI.value = p.gi; this.pass(this.ao, this.a1); this.bilatPass(this.a1, this.a2); C.tAO.value = this.a1.texture; C.uAO.value = p.ao; C.uOn.value.x = 1; }
    if (this.contact && p.contact > 0) { this.contact.uniforms.uContact.value = p.contact; this.pass(this.contact, this.c1); this.blurPass(this.c1, this.c2, 0.7); C.tContact.value = this.c1.texture; C.uOn.value.y = 1; }
    if (p.vol) { this.vol.uniforms.uCamW.value.copy(cam.matrixWorld); this.pass(this.vol, this.v1); this.blurPass(this.v1, this.v2, 1.2); C.tVol.value = this.v1.texture; C.uOn.value.z = 1; }
    if (this.ssr && p.ssr > 0) { this.ssr.uniforms.uCamW.value.copy(cam.matrixWorld); this.ssr.uniforms.uAmt.value = p.ssr; this.pass(this.ssr, this.s1); this.blurPass(this.s1, this.s2, 1); C.tSSR.value = this.s1.texture; C.uOn.value.w = 1; }
    C.uRays.value = 0;
    if (p.rays > 0.01) { this.rays.uniforms.uAmt.value = p.rays; this.pass(this.rays, this.r1); this.blurPass(this.r1, this.r2, 1.5); C.tRays.value = this.r1.texture; C.uRays.value = 1; }
    let src = this.main;
    const on = C.uOn.value;
    if (on.x + on.y + on.z + on.w + C.uRays.value > 0) { this.pass(this.comb, this.lit); src = this.lit; }
    this.u.tCol.value = src.texture;

    // exposure
    if (this.hdr) {
      this.src = src;
      this.meter.uniforms.tSrc.value = src.texture; this.meter.uniforms.uSub.value.fromArray(p.sub); this.pass(this.meter, this.m1);
      this.chroma.uniforms.tSrc.value = src.texture; this.pass(this.chroma, this.m3);
      this.meter2.uniforms.tSrc.value = this.m1.texture; this.pass(this.meter2, this.m2);
      const A = this.adapt.uniforms; A.tSrc.value = this.m2.texture; A.tPrev.value = this.e[this.ei].texture; A.uP.value.fromArray(p.adapt); A.uQ.value.fromArray(p.adapt2); A.tChroma.value = this.m3.texture; if (this.fresh) { A.uP.value.z = 1; this.fresh = false; }
      this.ei ^= 1; this.pass(this.adapt, this.e[this.ei]);
    }
    this.u.tExp.value = this.e[this.ei].texture;

    if (this.lens.uDof.value > 0.001 || this.lens.uAll.value > 0.001) {
      this.pass(this.dofPre, this.d1);
      const D = this.dof.uniforms; D.tSrc.value = this.d1.texture; D.uPx.value.set(1 / this.d1.width, 1 / this.d1.height); D.uMax.value = Math.max(2, p.dofPx * 0.5 * this.h / 1080 * (this.h > this.w ? 0.6 : 1));
      this.pass(this.dof, this.d2); this.u.tDof.value = this.d2.texture;
    } else this.u.tDof.value = src.texture;

    let s = src;
    this.mips.forEach((m, i) => { const D = this.down.uniforms; D.tSrc.value = s.texture; D.uPx.value.set(1 / s.width, 1 / s.height); D.uThr.value.x = i ? 0 : Math.max(0.01, p.bloomAt); this.pass(this.down, m); s = m; });
    { const D = this.down.uniforms; D.tSrc.value = s.texture; D.uThr.value.x = 0; D.uPx.value.set(0, 0); this.pass(this.down, this.wide); }
    for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i], U = this.up.uniforms; U.tSrc.value = m.texture; U.uPx.value.set(1 / m.width, 1 / m.height); this.pass(this.up, this.mips[i - 1]); }
    this.u.tBloom.value = this.mips[0].texture; this.u.tWide.value = this.wide.texture;
    if (this.fxaa) { this.pass(this.final, this.ldr); this.fxaa.uniforms.tSrc.value = this.ldr.texture; this.pass(this.fxaa, null); } else this.pass(this.final, null);
    r.autoClear = ac;
  }
  dispose() { this.free(); for (const t of [this.m1, this.m2, this.m3, ...this.e]) t.dispose(); for (const m of this.mats) m.dispose(); this.quad.geometry.dispose(); }
}
