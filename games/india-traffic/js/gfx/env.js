// Sky, road surface, sea and post-processing shaders.
import { common, shadowChunk } from './shaders.js';

const noise = /* glsl */ `
uniform sampler2D uNoise;
float vn(vec2 p) { return texture2D(uNoise, p).r; }
`;

export const skyVert = /* glsl */ `
varying vec3 vD;
void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;

export const skyFrag = /* glsl */ `
${common}
${noise}
uniform vec3 uCloudLit; uniform vec3 uCloudDark; uniform vec3 uMoonDir;
varying vec3 vD;
void main() {
  vec3 d = normalize(vD);
  vec3 c = skyGrad(d);
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * smoothstep(0.9990, 0.9995, s) * 12.0 * step(-0.02, uSunDir.y);
  if (uNight > 0.01 && d.y > 0.0) {
    vec2 sp = d.xz / (d.y + 0.4) * 160.0;
    vec2 id = floor(sp); float h = hash12(id);
    float st = step(0.985, h) * smoothstep(0.35, 0.0, length(fract(sp) - 0.5));
    c += vec3(st) * uNight * (0.6 + 0.4 * sin(uTime * 2.0 + h * 90.0)) * smoothstep(0.05, 0.4, d.y);
    float m = max(dot(d, uMoonDir), 0.0);
    c += vec3(0.9, 0.95, 1.1) * smoothstep(0.9993, 0.9996, m) * 3.0 * uNight + vec3(0.1, 0.14, 0.25) * pow(m, 30.0) * uNight;
  }
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.12) * 0.09 + vec2(uTime * 0.0015, uTime * 0.0006);
    float n = vn(uv) * 0.55 + vn(uv * 2.7 + 0.3) * 0.3 + vn(uv * 7.1) * 0.15;
    float cov = smoothstep(0.48, 0.72, n) * smoothstep(0.0, 0.18, d.y);
    float n2 = vn(uv + uSunDir.xz * 0.02);
    vec3 cc = mix(uCloudLit, uCloudDark, smoothstep(0.45, 0.8, n2 + (n - 0.55)));
    cc += uFogSun * pow(s, 8.0) * 0.8;
    c = mix(c, cc, cov * 0.85);
  } else c = mix(uHorizon, uFogCol, 0.5);
  // city glow on the horizon
  c += vec3(0.35, 0.16, 0.08) * uNight * exp(-max(d.y, 0.0) * 7.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const flatVert = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

// Asphalt with patches, dust toward the kerbs and monsoon puddles that mirror the sky.
export const roadFrag = /* glsl */ `
${common}
${shadowChunk}
${noise}
uniform sampler2D uRoadMask; // r: closeness to kerb, g: dustiness
uniform float uWet;
varying vec3 vW;
void main() {
  vec2 p = vW.xz;
  vec2 muv = (p - uLightRect.xy) * uLightRect.zw;
  vec4 mask = texture2D(uRoadMask, muv);
  float n1 = vn(p * 0.013), n2 = vn(p * 0.11), n3 = vn(p * 0.9);
  vec3 alb = vec3(0.085, 0.082, 0.085) * (0.75 + 0.5 * n2) * (0.85 + 0.3 * n3);
  // tar patches
  vec2 cell = floor(p / vec2(5.0, 7.0));
  float pt = step(0.86, hash12(cell)) * step(0.3, n1);
  alb *= 1.0 - pt * 0.25;
  float dust = clamp(mask.r * mask.r * (0.3 + n2) * 0.8 + mask.g * (n1 - 0.35) * 0.7, 0.0, 0.7);
  alb = mix(alb, vec3(0.27, 0.2, 0.14) * (0.8 + 0.4 * n3), dust);
  vec3 n = vec3(0.0, 1.0, 0.0);
  float sh = shadowAt(vW, n);
  vec3 col = alb * (uSkyCol + uSunCol * max(uSunDir.y, 0.0) * sh);
  vec3 city = uNight > 0.01 ? cityLight(vW) : vec3(0.0);
  col += alb * city + city * 0.02;
  col += alb * dynLight(vW, n) * 1.6;
  // puddles
  float pud = smoothstep(0.62, 0.68, vn(p * 0.021 + 0.37) * 0.75 + n2 * 0.25 + mask.r * 0.08) * uWet;
  float wet = max(pud, uWet * 0.18 * n2);
  if (wet > 0.01) {
    vec3 V = normalize(uCam - vW);
    vec3 R = reflect(-V, normalize(vec3((n3 - 0.5) * 0.04, 1.0, (n2 - 0.5) * 0.04)));
    float fr = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
    vec3 refl = skyGrad(R) + city * 1.5;
    refl += uSunCol * pow(max(dot(R, uSunDir), 0.0), 200.0) * 6.0 * sh;
    col = mix(col, col * 0.55, pud);
    col += refl * fr * wet * (0.4 + 0.6 * sh + uNight);
  }
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const seaFrag = /* glsl */ `
${common}
${noise}
varying vec3 vW;
void main() {
  vec2 p = vW.xz;
  float t = uTime;
  vec2 a = vec2(vn(p * 0.02 + vec2(t * 0.01, t * 0.004)), vn(p * 0.02 + vec2(0.5 - t * 0.008, 0.2 + t * 0.01))) - 0.5;
  vec2 b = vec2(vn(p * 0.09 + t * 0.03), vn(p * 0.11 - t * 0.025)) - 0.5;
  float dist = length(uCam - vW);
  float k = 1.0 / (1.0 + dist * 0.01);
  vec3 n = normalize(vec3(a.x * 0.35 + b.x * 0.3 * k, 1.0, a.y * 0.35 + b.y * 0.3 * k));
  vec3 V = normalize(uCam - vW);
  vec3 R = reflect(-V, n); R.y = abs(R.y);
  float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 deep = mix(vec3(0.02, 0.16, 0.2), vec3(0.05, 0.3, 0.3), smoothstep(-520.0, -370.0, p.x)) * (uSkyCol + uSunCol * 0.4);
  vec3 col = mix(deep, skyGrad(R), fr);
  col += uSunCol * pow(max(dot(R, uSunDir), 0.0), 300.0) * 10.0;
  col += uSunCol * pow(max(dot(R, uSunDir), 0.0), 30.0) * 0.15;
  float foam = smoothstep(-386.0, -368.0, p.x + a.x * 14.0) * smoothstep(0.3, 0.9, sin(p.x * 0.7 - t * 1.4 + a.y * 8.0) * 0.5 + 0.5 + b.x);
  col = mix(col, (uSkyCol + uSunCol * 0.5) * 0.9, foam * 0.6);
  col += vec3(1.0, 0.6, 0.3) * uNight * 0.25 * smoothstep(0.55, 0.8, vn(vec2(p.y * 0.05, p.x * 0.004 + t * 0.01))) * smoothstep(-380.0, -800.0, p.x) * (0.5 + b.y);
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- post
export const quadVert = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const brightFrag = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThresh; varying vec2 vUv;
void main() {
  vec3 c = vec3(0.0);
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb; c += texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb; c += texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  c = min(c * 0.25, vec3(30.0));
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * max(l - uThresh, 0.0) / max(l, 1e-3), 1.0);
}`;
export const blurFrag = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
  c += (texture2D(tSrc, vUv + uDir * 1.385).rgb + texture2D(tSrc, vUv - uDir * 1.385).rgb) * 0.316;
  c += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0);
}`;
export const finalFrag = /* glsl */ `
uniform sampler2D tSrc; uniform sampler2D tB1; uniform sampler2D tB2;
uniform float uBloom; uniform float uExposure; uniform float uSpeed; uniform float uHurt; uniform float uDesat; uniform float uTime; uniform vec3 uTint; uniform vec2 uTexel; uniform float uFade;
uniform vec3 uLift;
varying vec2 vUv;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUv, cc = uv - 0.5;
  float r = length(cc);
  vec3 c = texture2D(tSrc, uv).rgb;
  #ifdef FXAA
  vec3 nw = texture2D(tSrc, uv + uTexel * vec2(-1., -1.)).rgb, ne = texture2D(tSrc, uv + uTexel * vec2(1., -1.)).rgb;
  vec3 sw = texture2D(tSrc, uv + uTexel * vec2(-1., 1.)).rgb, se = texture2D(tSrc, uv + uTexel * vec2(1., 1.)).rgb;
  vec3 L = vec3(0.299, 0.587, 0.114);
  float lm = dot(c, L), l1 = dot(nw, L), l2 = dot(ne, L), l3 = dot(sw, L), l4 = dot(se, L);
  float lo = min(lm, min(min(l1, l2), min(l3, l4))), hi = max(lm, max(max(l1, l2), max(l3, l4)));
  if (hi - lo > max(0.04, hi * 0.12)) {
    vec2 dir = vec2(-((l1 + l2) - (l3 + l4)), (l1 + l3) - (l2 + l4));
    float red = max((l1 + l2 + l3 + l4) * 0.03125, 1.0 / 128.0);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -6.0, 6.0) * uTexel;
    c = 0.5 * (texture2D(tSrc, uv - dir / 6.0).rgb + texture2D(tSrc, uv + dir / 6.0).rgb) * 0.6 + c * 0.4;
  }
  #endif
  if (uSpeed > 0.01) {
    float k = uSpeed * smoothstep(0.15, 0.7, r) * 0.06;
    vec3 acc = c; float j = h(gl_FragCoord.xy) ;
    for (int i = 1; i < 7; i++) acc += texture2D(tSrc, uv - cc * k * (float(i) + j) / 7.0).rgb;
    c = acc / 7.0;
  }
  c += (texture2D(tB1, uv).rgb * 0.6 + texture2D(tB2, uv).rgb * 0.8) * uBloom;
  c *= uExposure * uTint;
  c = aces(c);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.15 - uDesat);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);
  c += uLift * (1.0 - l) * (1.0 - l);
  c *= mix(1.0, 0.62, smoothstep(0.35, 0.95, r * 1.15));
  c = mix(c, vec3(0.8, 0.05, 0.02), uHurt * smoothstep(0.3, 0.8, r));
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c += (h(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) / 255.0;
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

// ---------------------------------------------------------------- sprites: glows, smoke, blob shadows, markers
export const spriteVert = /* glsl */ `
attribute vec4 iP; // xyz size
attribute vec4 iC; // rgb a
attribute vec4 iX; // kind, rot, stretch, extra
varying vec2 vUv; varying vec4 vC; varying float vK; varying float vE; varying float vW;
void main() {
  vW = clamp(0.45 / max(iP.w, 0.5), 0.025, 0.14);
  vUv = position.xy; vC = iC; vK = iX.x; vE = iX.w;
  float c = cos(iX.y), s = sin(iX.y);
  vec2 q = position.xy * vec2(1.0, iX.z);
  vec3 w;
  if (iX.x > 2.5 && iX.x < 5.5 || iX.x > 7.5) { // ground-aligned
    vec2 r = vec2(c * q.x + s * q.y, -s * q.x + c * q.y) * iP.w;
    w = iP.xyz + vec3(r.x, 0.0, r.y);
  } else if (iX.x > 6.5) { // upright beam facing camera around y
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    w = iP.xyz + right * position.x * iP.w + vec3(0.0, (position.y * 0.5 + 0.5) * iX.z, 0.0);
  } else {
    vec2 r = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * iP.w;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    w = iP.xyz + right * r.x + up * r.y;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
// kinds: 0 glow, 1 smoke, 2 spark/star, 3 blob shadow, 4 ring, 5 ground glow, 6 solid chip, 7 beam, 8 chevron, 9 headlight pool, 10 skid
export const spriteFrag = /* glsl */ `
uniform float uTime;
varying vec2 vUv; varying vec4 vC; varying float vK; varying float vE; varying float vW;
void main() {
  float d = length(vUv); float a; vec3 c = vC.rgb;
  int k = int(vK + 0.5);
  if (k == 0) { a = max(1.0 - d, 0.0); a = a * a * (0.6 + 0.4 * a) + smoothstep(0.25, 0.0, d) * 0.5; }
  else if (k == 1) { float n = sin(vUv.x * 5.0 + vE * 10.0) * sin(vUv.y * 4.0 + vE * 7.0) * 0.12; a = smoothstep(1.0, 0.2, d + n); c *= 0.8 + 0.25 * vUv.y; }
  else if (k == 2) { vec2 q = abs(vUv); a = max(smoothstep(0.18, 0.0, min(q.x, q.y)) * (1.0 - d), smoothstep(0.5, 0.0, d)); a = max(a, 0.0); }
  else if (k == 3) { vec2 q = abs(vUv); float e = length(max(q - vec2(0.45), 0.0)) / 0.55; a = 1.0 - smoothstep(0.0, 1.0, e); }
  else if (k == 4) { float w = vW; a = smoothstep(w, w * 0.35, abs(d - 0.85)) + smoothstep(0.2, 0.85, d) * step(d, 0.85) * 0.22 * vE; }
  else if (k == 5) { a = max(1.0 - d, 0.0); a *= a; }
  else if (k == 6) { a = 1.0; }
  else if (k == 7) { float x = 1.0 - abs(vUv.x); float y = vUv.y * 0.5 + 0.5; a = x * x * (1.0 - y) * (0.75 + 0.25 * sin(y * 30.0 - uTime * 4.0)); }
  else if (k == 8) { vec2 q = vUv; float v = q.y + abs(q.x) * 0.8; a = step(abs(v - 0.2), 0.28) * step(abs(q.x), 0.9); }
  else if (k == 9) { float y = vUv.y * 0.5 + 0.5; float w = mix(0.25, 1.0, y); a = smoothstep(w, 0.0, abs(vUv.x)) * (1.0 - y) * smoothstep(0.0, 0.15, y); }
  else { a = smoothstep(1.0, 0.6, abs(vUv.x)); }
  a *= vC.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
