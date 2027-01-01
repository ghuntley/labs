// GLSL for the diorama.
const COMMON = `
uniform sampler2D uH, uC, uS, uF, uL, uA, uN, uWind;
uniform vec2 uSize;
uniform float uTime;
uniform vec3 uSun, uSunCol, uSkyCol, uGndCol, uEye, uFogCol;
uniform mat4 uVP;
uniform vec4 uCursor;   // x, z, radius, alpha
uniform vec4 uCursorCol;
uniform vec4 uMarks[6]; // x, z, radius, kind  (ground decals)
uniform vec4 uMarkCol[6];
uniform float uFlash;
vec2 uvOf(vec2 p) { return p / uSize; }
float sat(float x) { return clamp(x, 0.0, 1.0); }
vec3 lin(vec3 c) { return c * c; }
vec3 glowCol(float g) { return mix(vec3(1.1, 0.10, 0.01), vec3(2.6, 0.85, 0.12), g * g); }
vec3 lightWith(vec3 n, vec4 L, float wrap) {
  float d = sat((dot(n, uSun) + wrap) / (1.0 + wrap));
  vec3 amb = mix(uGndCol, uSkyCol, n.y * 0.5 + 0.5) * L.g;
  return amb + uSunCol * d * L.r + vec3(1.8, 0.6, 0.15) * L.b * L.b * (0.55 + 0.45 * sat(n.y + 0.3));
}
vec3 lightAt(vec3 n, vec2 p, float wrap) { return lightWith(n, texture(uL, uvOf(p)), wrap); }
`;

export const TERRAIN_VS = COMMON + `
layout(location=0) in vec2 aP;
out vec3 vP; out vec2 vUV;
void main() {
  vec2 uv = uvOf(aP);
  float h = texture(uH, uv).r;
  vP = vec3(aP.x, h, aP.y); vUV = uv;
  gl_Position = uVP * vec4(vP, 1.0);
}`;

export const TERRAIN_FS = COMMON + `
in vec3 vP; in vec2 vUV; out vec4 o;
uniform vec3 uRockCol;
float hAt(vec2 uv) { return texture(uH, uv).r; }
void main() {
  vec2 px = 1.0 / uSize;
  vec4 nz = texture(uN, vP.xz * 0.045);
#ifdef LOW
  vec4 nz2 = nz.gbar;
#else
  vec4 nz2 = texture(uN, vP.xz * 0.21);
#endif
  vec2 wob = (nz.rg - 0.5) * px * 2.2 + (nz2.rg - 0.5) * px * 1.1;
  vec2 uv = vUV + wob;
  float hl = hAt(vUV - vec2(px.x, 0.0)), hr = hAt(vUV + vec2(px.x, 0.0)), hd = hAt(vUV - vec2(0.0, px.y)), hu = hAt(vUV + vec2(0.0, px.y));
  vec3 n = normalize(vec3((hl - hr) * 0.5, 1.0, (hd - hu) * 0.5));
  vec4 Hs = texture(uH, vUV);
  vec4 C = texture(uC, uv);
  vec4 S = texture(uS, uv);
  vec4 L = texture(uL, vUV);
  vec3 alb = lin(C.rgb);
  float gloss = C.a;
  float slope = 1.0 - n.y;
  // painterly variation
  float macro = texture(uN, vP.xz * 0.011 + 0.3).g;
  alb *= (0.72 + 0.5 * nz.b) * (0.8 + 0.4 * macro);
  alb = mix(alb, alb * vec3(1.18, 1.05, 0.7), smoothstep(0.5, 0.7, macro) * 0.5 * sat(S.b * 4.0));
  alb *= 0.88 + 0.24 * nz2.a;
  // strata on steep faces
  float steep = smoothstep(0.22, 0.42, slope + (nz.r - 0.5) * 0.25);
  float band = texture(uN, vec2(vP.y * 0.11 + nz.g * 0.08, (vP.x + vP.z) * 0.02)).r;
  vec3 rock = mix(alb, lin(uRockCol) * vec3(1.0, 0.93, 0.88), 0.7 * (1.0 - sat(gloss * 2.0)) * (1.0 - S.a * 0.7)) * (0.55 + 0.75 * band);
  float iceK = smoothstep(0.04, 0.2, Hs.b), lavaK = smoothstep(0.005, 0.07, Hs.a);
  alb = mix(alb, rock, steep * (1.0 - iceK) * 0.85);
  // micro relief
  vec3 dn = normalize(n + (vec3(nz2.r, 0.0, nz2.g) - vec3(0.5, 0.0, 0.5)) * (0.35 + steep * 0.8) * (1.0 - iceK));
  // grass speckle
  alb = mix(alb, alb * vec3(1.15, 1.1, 0.8), smoothstep(0.55, 0.75, nz2.b) * sat(S.b * 3.0) * 0.6);
  // wet shore darkening
  float wet = texture(uF, uv).a;
  alb *= 1.0 - wet * 0.4;

  if (iceK > 0.0) {
    float cr = texture(uN, vP.xz * 0.09).a;
    float crack = smoothstep(0.035, 0.0, abs(cr - 0.5)) + smoothstep(0.02, 0.0, abs(nz.a - 0.42)) * 0.6;
    vec3 ice = mix(vec3(0.42, 0.68, 0.86), vec3(0.75, 0.9, 1.0), sat(nz.b * 0.8 + crack * 0.5));
    ice = mix(ice, vec3(0.2, 0.45, 0.7), smoothstep(1.0, 4.0, Hs.b) * 0.45 * (1.0 - crack));
    alb = mix(alb, ice, iceK); gloss = mix(gloss, 1.0, iceK);
  }
  vec3 col = alb * lightWith(dn, L, 0.15);
  vec3 V = normalize(uEye - vP);
  vec3 Hh = normalize(V + uSun);
  if (gloss + wet > 0.01) {
    float spec = pow(sat(dot(dn, Hh)), mix(12.0, 90.0, gloss)) * (gloss + wet * 0.25);
    col += uSunCol * spec * L.r * 0.8;
    col += uSkyCol * gloss * 0.25 * pow(1.0 - sat(dot(n, V)), 3.0);
  }

  // caustic shimmer under shallow water
#ifndef LOW
  if (Hs.g > 0.02) {
    float c1 = texture(uN, vP.xz * 0.12 + uTime * 0.02).a, c2 = texture(uN, vP.xz * 0.15 - uTime * 0.017).a;
    col += uSunCol * 0.10 * smoothstep(0.12, 0.0, abs(c1 - c2)) * sat(1.0 - Hs.g * 0.5) * sat(Hs.g * 3.0) * L.r;
  }
#endif

  col *= 1.0 - 0.6 * smoothstep(0.0, 0.03, Hs.a); // scorched margin around flows
  // embers in scorched earth and hot rock
  float heat = S.g;
  if (heat > 0.01) {
    float cr = smoothstep(0.5, 0.8, nz2.a * 0.6 + nz.a * 0.6);
    col += glowCol(heat * 0.6) * heat * (0.25 + cr * 1.4) * (1.0 - lavaK);
  }
  if (lavaK > 0.0) {
    vec2 fl = vP.xz * 0.07 + vec2(uTime * 0.012, uTime * 0.008);
    float a = texture(uN, fl).r, b = texture(uN, fl * 2.3 - uTime * 0.02 + a * 0.3).g;
    float c = texture(uN, fl * 1.7 + b * 0.25).a;
    float vein = smoothstep(0.10, 0.0, abs(c - 0.5)) + smoothstep(0.06, 0.0, abs(a - 0.5)) * 0.7;
    float hot = sat(vein * 0.8 + (b - 0.45) * 1.5 + heat * 0.55 - 0.1);
    vec3 crustC = vec3(0.035, 0.025, 0.025) * (0.5 + b) + vec3(0.5, 0.06, 0.0) * heat;
    vec3 lv = mix(crustC, glowCol(hot * 0.85) * (0.75 + hot * 0.8), smoothstep(0.2, 0.65, hot));
    col = mix(col, lv, lavaK);
  }
  // burning ground
  if (S.r > 0.02) {
    float f = texture(uN, vP.xz * 0.3 + vec2(0.0, uTime * 0.35)).r;
    col = mix(col, col * 0.3, sat(S.r));
    col += glowCol(f * S.r * 0.6) * S.r * smoothstep(0.5, 0.85, f + S.r * 0.2) * 0.8;
  }

  // decals
  for (int i = 0; i < 6; i++) {
    vec4 mk = uMarks[i];
    if (mk.z <= 0.0) break;
    vec2 d = vP.xz - mk.xy; float r = length(d) / mk.z;
    if (r > 1.05) continue;
    vec4 mc = uMarkCol[i];
    float ring = smoothstep(0.07, 0.0, abs(r - 0.95) ) ;
    float ang = atan(d.y, d.x);
    float dash = mk.w > 0.5 ? step(0.45, fract(ang * 3.8197 + uTime * 0.3)) : 1.0;
    float fill = (1.0 - smoothstep(0.9, 1.0, r)) * (0.03 + 0.14 * r * r * r * r);
    col = mix(col, mc.rgb, sat((ring * dash + fill) * mc.a));
  }
  if (uCursor.w > 0.0) {
    vec2 d = vP.xz - uCursor.xy; float r = length(d);
    float w = max(0.12, uCursor.z * 0.035);
    if (r < uCursor.z + w * 2.0) {
      float ring = smoothstep(w * 1.6, w * 0.4, abs(r - uCursor.z));
      float ang = atan(d.y, d.x) + uTime * 1.5;
      float ticks = step(0.5, fract(ang * 1.2732)) * smoothstep(w * 2.5, w, abs(r - uCursor.z * 0.86));
      float inner = (1.0 - step(uCursor.z, r)) * 0.10;
      col = mix(col, uCursorCol.rgb * 1.6, sat(ring + ticks * 0.7 + inner) * uCursor.w);
    }
  }
  o = vec4(col, 1.0);
}`;

export const WATER_VS = COMMON + `
layout(location=0) in vec2 aP;
out vec3 vP; out vec2 vUV; out float vD;
void main() {
  vec2 uv = uvOf(aP);
  vec4 h = texture(uH, uv);
  vD = h.g;
  float y = h.r + h.g;
  if (h.g < 0.015) y -= 0.25;
  vP = vec3(aP.x, y, aP.y); vUV = uv;
  gl_Position = uVP * vec4(vP, 1.0);
}`;

export const WATER_FS = COMMON + `
in vec3 vP; in vec2 vUV; in float vD; out vec4 o;
uniform vec3 uShallow, uDeep, uSkyTop;
void main() {
  vec4 Hs = texture(uH, vUV);
  float d = max(Hs.g, vD * 0.8);
  if (d < 0.02) discard;
  vec4 F = texture(uF, vUV);
#ifdef LOW
  {
    float nn = texture(uN, vP.xz * 0.1 + uTime * 0.02).r;
    vec4 Lq = texture(uL, vUV);
    float dq = sat(d / 2.5);
    vec3 cq = mix(lin(uShallow), lin(uDeep), dq) * (uSkyCol + uSunCol * 0.5 * (0.4 + 0.6 * Lq.r)) * (0.85 + 0.3 * nn);
    cq = mix(cq, vec3(0.9), sat(F.b * nn + smoothstep(0.2, 0.05, d) * 0.3));
    float aq = mix(0.6, 0.95, dq) * smoothstep(0.03, 0.22, d);
    if (uCursor.w > 0.0) { float rq = smoothstep(0.3, 0.1, abs(length(vP.xz - uCursor.xy) - uCursor.z)) * uCursor.w; cq = mix(cq, uCursorCol.rgb * 1.6, rq); aq = max(aq, rq); }
    o = vec4(cq, aq); return;
  }
#endif
  vec2 fl = (F.rg - 0.5) * 2.0;
  float sp = length(fl);
  // two-phase flow mapping
  float t0 = fract(uTime * 0.5), t1 = fract(uTime * 0.5 + 0.5), wgt = abs(t0 * 2.0 - 1.0);
  vec2 base = vP.xz * 0.11;
  vec2 drift = vec2(0.013, 0.009) * uTime;
  vec2 push = fl * 0.35;
  vec4 a = mix(texture(uN, base + drift - push * t0), texture(uN, base + drift - push * t1 + 0.37), wgt);
  vec4 b = mix(texture(uN, base * 2.1 - drift * 1.3 - push * 1.6 * t0), texture(uN, base * 2.1 - drift * 1.3 - push * 1.6 * t1 + 0.61), wgt);
  vec2 px = 1.5 / uSize;
  vec2 gx = texture(uH, vUV + vec2(px.x, 0.0)).rg - texture(uH, vUV - vec2(px.x, 0.0)).rg;
  vec2 gz = texture(uH, vUV + vec2(0.0, px.y)).rg - texture(uH, vUV - vec2(0.0, px.y)).rg;
  float sx = gx.x + gx.y, sz = gz.x + gz.y;
  vec2 g = clamp(vec2(sx, sz) / 3.0, -1.5, 1.5);
  float rough = 0.22 + sp * 0.9;
  vec3 n = normalize(vec3(-g.x + ((a.r + b.g) - 1.0) * rough, 1.0, -g.y + ((a.g + b.r) - 1.0) * rough));
  vec3 V = normalize(uEye - vP);
  vec4 L = texture(uL, vUV);
  float fres = 0.04 + 0.96 * pow(1.0 - sat(dot(n, V)), 5.0);
  float deep = sat(1.0 - exp(-d * 0.75));
  vec3 body = mix(lin(uShallow), lin(uDeep), deep);
  vec3 lit = uSkyCol * 0.9 + uSunCol * (0.35 + 0.65 * L.r) * 0.55 + vec3(2.0, 0.7, 0.2) * L.b;
  vec3 col = body * lit;
  vec3 R = reflect(-V, n);
  vec3 sky = mix(uFogCol, uSkyTop, sat(R.y * 1.4));
  col = mix(col, sky * (0.6 + 0.4 * L.r), sat(fres * 0.75 + 0.03));
  float spec = pow(sat(dot(R, uSun)), 220.0) * 6.0 + pow(sat(dot(R, uSun)), 30.0) * 0.12;
  col += uSunCol * min(spec, 3.0) * L.r;
  // foam: shores, rapids, falls
  float fn = a.b * 0.5 + b.a * 0.5;
  float shore = smoothstep(0.22, 0.03, d) * (0.6 + 0.4 * sin(uTime * 1.6 + fn * 9.0 + d * 14.0));
  float fall = smoothstep(0.5, 1.4, length(g));
  float foam = sat(F.b * 1.0 + fall * 0.5);
  float fn2 = texture(uN, vP.xz * 0.45 - fl * t0 * 0.8).a;
  foam = smoothstep(0.70 - foam * 0.35, 0.95 - foam * 0.3, fn * 0.6 + fn2 * 0.5 + shore * 0.25) * sat(foam + shore * 0.6);
  vec3 fc = (uSkyCol * 1.2 + uSunCol * (0.4 + 0.6 * L.r)) * 0.62 + vec3(1.5, 0.5, 0.15) * L.b;
  if (fall > 0.0) { float st = texture(uN, vec2((vP.x + vP.z) * 0.35, vP.y * 0.08 + uTime * 0.9)).r; foam = max(foam, fall * smoothstep(0.35, 0.7, st)); }
  col = mix(col, fc, foam * 0.5);
  float alpha = sat(mix(0.55, 0.95, deep) + foam * 0.5 + fres * 0.3) * smoothstep(0.03, 0.22, d);
  if (uCursor.w > 0.0) {
    float r = length(vP.xz - uCursor.xy), w = max(0.12, uCursor.z * 0.035);
    float ring = smoothstep(w * 1.6, w * 0.4, abs(r - uCursor.z));
    col = mix(col, uCursorCol.rgb * 1.6, ring * uCursor.w); alpha = max(alpha, ring * uCursor.w);
  }
  for (int i = 0; i < 6; i++) {
    vec4 mk = uMarks[i];
    if (mk.z <= 0.0) break;
    float r = length(vP.xz - mk.xy) / mk.z;
    float ring = smoothstep(0.07, 0.0, abs(r - 0.95)) * uMarkCol[i].a;
    col = mix(col, uMarkCol[i].rgb, ring); alpha = max(alpha, ring);
  }
  o = vec4(col, alpha);
}`;

// Cut faces and rocky keel of the floating slab.
export const SKIRT_VS = COMMON + `
layout(location=0) in vec4 aP; // x, z, mode, side
layout(location=1) in vec4 aK; // keel: y offset, normal
out vec3 vP; out float vTop; out float vWat; out float vIce; out float vLava; out vec3 vN; out float vK;
void main() {
  vec2 uv = uvOf(clamp(aP.xy, vec2(0.5), uSize - 0.5));
  vec4 h = texture(uH, uv);
  vTop = h.r; vWat = h.r + h.g; vIce = h.b; vLava = h.a; vK = 0.0;
  float s = aP.w;
  vN = s < 0.5 ? vec3(0, 0, 1) : s < 1.5 ? vec3(1, 0, 0) : s < 2.5 ? vec3(0, 0, -1) : vec3(-1, 0, 0);
  float y = aP.z > 1.5 ? h.r + max(h.g - 0.02, 0.0) : aP.z > 0.5 ? h.r : aK.x;
  if (aP.z < -0.5) { vN = aK.yzw; vK = 1.0; vTop = 100.0; y = aK.x; }
  vP = vec3(aP.x, y, aP.y);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
export const SKIRT_FS = COMMON + `
in vec3 vP; in float vTop; in float vWat; in float vIce; in float vLava; in vec3 vN; in float vK; out vec4 o;
uniform vec3 uRockCol, uSoilCol, uDeep, uShallow;
void main() {
  vec3 n = normalize(vN);
  float u = vP.x + vP.z * 0.7;
  vec3 light = mix(uGndCol, uSkyCol, 0.55 + n.y * 0.4) * 1.25 + uSunCol * sat(dot(n, uSun)) * 0.75;
  if (vK < 0.5 && vP.y > vTop + 0.01) {
    float d = vWat - vP.y;
    float c = texture(uN, vec2(u * 0.08 + uTime * 0.02, vP.y * 0.2)).r;
    vec3 col = mix(lin(uShallow), lin(uDeep) * 0.8, sat(d / 3.0)) * (uSkyCol * 1.2 + uSunCol * 0.45) * (0.85 + 0.3 * c);
    col += vec3(0.4) * smoothstep(0.15, 0.0, d);
    o = vec4(col, 1.0); return;
  }
  float depth = vTop - vP.y;
  vec4 nz = texture(uN, vec2(u * 0.025, vP.y * 0.06 + vP.z * 0.01));
  float fine = texture(uN, vec2(u * 0.12, vP.y * 0.25)).b;
  float strata = sin(vP.y * 1.3 + nz.r * 7.0 + u * 0.05) * 0.5 + 0.5;
  strata = smoothstep(0.2, 0.8, strata);
  vec3 soil = lin(uSoilCol), rock = lin(uRockCol);
  vec3 alb = mix(soil * 0.8, rock * vec3(0.95, 0.85, 0.8), smoothstep(1.0, 2.2, depth + nz.g * 1.5));
  alb = mix(alb, rock * vec3(0.6, 0.62, 0.72), smoothstep(1.0, -6.0, vP.y + nz.r * 3.0));
  alb *= 0.62 + 0.4 * strata + 0.35 * (fine - 0.5);
  if (vK < 0.5) {
    vec3 topc = lin(texture(uC, uvOf(clamp(vP.xz, vec2(0.5), uSize - 0.5))).rgb);
    float drip = texture(uN, vec2(u * 0.2, 0.5)).r;
    alb = mix(alb, topc * 0.7, smoothstep(0.5 + drip, 0.3 + drip * 0.8, depth));
  }
  vec3 col = alb * light;
  col *= mix(0.45, 1.0, smoothstep(-30.0, 2.0, vP.y));
  if (vK < 0.5 && depth < vIce) col = mix(vec3(0.45, 0.7, 0.9), vec3(0.15, 0.35, 0.6), sat(depth / 3.0)) * light * (0.9 + 0.2 * fine);
  if (vK < 0.5 && depth < vLava) col = glowCol(0.4 + 0.4 * fine);
  float vein = smoothstep(0.025, 0.0, abs(nz.a - 0.5)) * smoothstep(-2.0, -16.0, vP.y);
  col += vec3(0.25, 0.7, 1.1) * vein * (0.6 + 0.4 * sin(uTime * 1.5 + u * 0.1));
  col = mix(col, uFogCol * 0.8, smoothstep(-14.0, -48.0, vP.y) * 0.7);
  o = vec4(col, 1.0);
}`;

// Instanced models. iA: pos.xyz scale, iB: rotY, tilt, anim phase, anim amp, iC: tint.rgb flash, iD: extra
export const MODEL_VS = COMMON + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aCol; layout(location=3) in vec2 aEx;
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC; layout(location=7) in vec4 iD;
uniform int uMode; // 0 props, 1 trees, 2 backdrop
out vec3 vN; out vec3 vC; out vec3 vP; out vec4 vX; out float vGlow; out float vY;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {
  vec3 p = aPos, n = aNor, col = aCol;
  float part = aEx.y, s = iA.w;
  vec3 base = iA.xyz;
  vX = vec4(iC.a, iD.x, iD.y, iD.z);
  if (uMode == 1) {
    vec2 uv = uvOf(base.xz);
    vec4 h = texture(uH, uv); vec4 S = texture(uS, uv);
    float veg = S.b;
    float grow = iD.w > 0.5 ? 1.0 : smoothstep(iB.y, iB.y + 0.18, veg);
    if (iD.w > 1.5) grow = (1.0 - smoothstep(0.05, 0.3, veg)) * step(0.3, texture(uL, uv).a); // charred trunks
    if (iD.w > 0.5 && iD.w < 1.5) grow = 1.0 - smoothstep(0.3, 1.2, abs(h.r - base.y)); // rocks vanish if the ground moved
    grow *= 1.0 - smoothstep(0.6, 1.4, h.g) ;
    if (h.a > 0.05) grow = 0.0;
    base.y = h.r - 0.1;
    s *= grow * (iD.w > 0.5 ? 1.0 : 0.75 + 0.35 * veg);
    if (iD.w > 0.5 && iD.w < 1.5) col *= iC.rgb;
    if (part > 0.5) {
      vec2 wd = (texture(uWind, uv).rg - 0.5) * 48.0;
      float k = max(p.y - 0.4, 0.0) * 0.05;
      float sway = sin(uTime * 1.7 + base.x * 0.7 + base.z * 0.4) * 0.5 + sin(uTime * 2.9 + base.z) * 0.25;
      vec2 off = (wd * 0.09 + vec2(sway, sway * 0.6) * (0.25 + length(wd) * 0.06)) * k * (1.0 + p.y * 0.4);
      off = rot(iB.x) * off;
      p.xz += off;
      col *= iC.rgb;
      col = mix(col, vec3(0.16, 0.10, 0.07), sat(S.r * 1.1 + iD.x) * 0.85);
    }
    vX = vec4(0.0, S.r * step(0.5, part), 0.0, S.a);
    if (part > 7.5) { n = vec3(0.0, 1.0, 0.0); vY = 1.5; }
    p.xz = rot(-iB.x) * p.xz; n.xz = rot(-iB.x) * n.xz;
  } else {
    float ph = iB.z, amp = iB.w;
    if (part == 2.0 || part == 3.0) { float sg = part == 2.0 ? 1.0 : -1.0; float a = sin(ph) * 0.7 * amp * sg; float hip = iD.w > 0.0 ? iD.w : 0.6; p.y -= hip; p.xy = rot(a) * p.xy; n.xy = rot(a) * n.xy; p.y += hip; }
    else if (part == 4.0) { p.x += max(sin(ph * 0.5), 0.0) * 0.25 * amp; }
    else if (part == 5.0 || part == 6.0) { p.y += sin(ph) * 0.35 * abs(p.z) * amp; }
    else if (part == 1.0) { p.z += sin(uTime * 6.0 + p.x * 3.0 + base.x) * 0.08; p.y += sin(uTime * 5.0 + p.x * 2.0) * 0.05; }
    // iD.w < 0: tint only cloth and glow. Otherwise tint everything and use it as hip height.
    if (iD.w >= 0.0 || part == 7.0 || aEx.x > 0.5) col *= iC.rgb;
    if (part == 7.0 && p.y < 1.0) p.x -= (1.0 - p.y) * 0.3 * amp * (0.6 + 0.4 * sin(uTime * 7.0 + p.y * 5.0));
    // tilt about local z (forward/back), squash
    float sq = iD.z;
    p.y *= 1.0 - sq; p.xz *= 1.0 + sq * 0.5;
    p.xy = rot(iB.y) * p.xy; n.xy = rot(iB.y) * n.xy;
    p.xz = rot(iB.x) * p.xz; n.xz = rot(iB.x) * n.xz;
    vX.w = 0.0;
  }
  vGlow = aEx.x; vY = (uMode == 1 && part > 7.5) ? 1.5 : aPos.y;
  vP = base + p * s; vN = n; vC = col;
  gl_Position = uVP * vec4(vP, 1.0);
  if (s < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
export const MODEL_FS = COMMON + `
in vec3 vN; in vec3 vC; in vec3 vP; in vec4 vX; in float vGlow; in float vY; out vec4 o;
uniform int uMode;
void main() {
  vec3 n = normalize(vN);
  vec3 V = normalize(uEye - vP);
  if (!gl_FrontFacing && !(uMode == 1 && vY == 1.5 && n.y > 0.99)) n = -n;
  vec3 alb = lin(vC);
  if (uMode == 2) {
    float d = sat(dot(n, uSun) * 0.7 + 0.3);
    float st = texture(uN, vec2((vP.x + vP.z) * 0.012, vP.y * 0.004)).r;
    vec3 c = alb * (uSkyCol * 1.1 + uSunCol * d * 0.55) * (0.75 + 0.5 * st);
    float f = sat(max(vX.y, 1.0 - smoothstep(0.15, 0.85, vY + (st - 0.5) * 0.2)));
    o = vec4(mix(c, uFogCol, f), 1.0); return;
  }
  vec2 q = clamp(vP.xz, vec2(0.5), uSize - 0.5);
  if (uMode == 1) alb = mix(alb, vec3(0.85, 0.9, 0.97), sat(vX.w * 1.5) * smoothstep(0.45, 0.8, n.y) * 0.85);
  else alb = mix(alb, vec3(0.55, 0.8, 1.0), vX.z * 0.75); // frozen
  vec3 col = alb * lightAt(n, q, uMode == 1 ? 0.45 : 0.3);
  col *= mix(0.6, 1.0, sat(vY * 0.8 + 0.2));
  float rim = pow(1.0 - sat(dot(n, V)), 3.0);
  col += (uSkyCol * 0.5 + uSunCol * 0.15) * rim * (uMode == 1 ? 0.5 : 1.0);
  if (vGlow > 0.0) col = mix(col, alb * (1.2 + 2.0 * vGlow) * (0.9 + 0.1 * sin(uTime * 9.0 + vP.x)), sat(vGlow * 1.5));
  if (vX.y > 0.0) {
    float f = texture(uN, vec2((vP.x + vP.z) * 0.35, vP.y * 0.25 - uTime * 0.7)).r;
    col += glowCol(f * 0.7) * vX.y * (smoothstep(0.55, 0.8, f) * 0.9 + 0.12);
  }
  col = mix(col, vec3(1.6, 1.5, 1.4), vX.x * uFlash);
  o = vec4(col, 1.0);
}`;

// Camera-facing particles, premultiplied alpha. a = 0 means additive.
export const PART_VS = COMMON + `
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 iA; // pos, size
layout(location=2) in vec4 iB; // color, alpha
layout(location=3) in vec4 iC; // vel.xyz or (rot,0,0), kind
layout(location=4) in vec4 iD; // stretch, seed, erosion, lit
uniform vec3 uRight, uUp;
out vec2 vQ; out vec4 vC; out vec4 vD; out float vK;
void main() {
  vQ = aQ; vK = iC.w; vD = iD;
  vec3 p = iA.xyz; float s = iA.w;
  vec3 c = iB.rgb;
  if (iD.w > 0.0) {
    vec2 q = clamp(p.xz, vec2(0.5), uSize - 0.5);
    vec4 L = texture(uL, uvOf(q));
    vec3 l = uSkyCol * 1.3 + uSunCol * (0.3 + 0.4 * L.r) + vec3(1.2, 0.4, 0.1) * L.b * L.b;
    c *= mix(vec3(1.0), l, iD.w);
  }
  vC = vec4(c, iB.a);
  if (iC.w > 3.5 && iC.w < 4.5) { // flat on the ground
    float cs = cos(iC.x), sn = sin(iC.x);
    vec2 r = mat2(cs, sn, -sn, cs) * aQ;
    p += vec3(r.x, 0.0, r.y) * s;
  } else if (iD.x > 0.0) {
    vec3 v = iC.xyz; float sp = length(v);
    vec3 ax = sp > 0.001 ? v / sp : uUp;
    vec3 sd = normalize(cross(ax, normalize(uEye - p)));
    p += sd * aQ.x * s + ax * aQ.y * (s + sp * iD.x);
  } else if (iC.w > 1.5 && iC.w < 2.5) {
    p += (uRight * aQ.x * 0.8 + uUp * aQ.y * 1.35) * s;
  } else {
    float cs = cos(iC.x), sn = sin(iC.x);
    vec2 r = mat2(cs, sn, -sn, cs) * aQ;
    p += (uRight * r.x + uUp * r.y) * s;
  }
  gl_Position = uVP * vec4(p, 1.0);
}`;
export const PART_FS = `
uniform sampler2D uN; uniform float uTime;
in vec2 vQ; in vec4 vC; in vec4 vD; in float vK; out vec4 o;
void main() {
  float r = length(vQ);
  if (r > 1.0) discard;
  float a; vec3 c = vC.rgb; float alpha = vC.a;
  int k = int(vK + 0.5);
  if (k == 0) { a = 1.0 - r; a *= a; }                       // soft glow
  else if (k == 1) {                                          // billow
    vec2 uv = vQ * 0.22 + vD.y * 7.31;
    float n = texture(uN, uv).r * 0.65 + texture(uN, uv * 2.7 + 0.3).g * 0.35;
    float m = (1.0 - r) * 1.25 - (n - 0.35) * 0.9 - vD.z;
    a = smoothstep(0.0, 0.55, m);
    c *= 0.62 + 0.5 * clamp(vQ.y * 0.5 + 0.5 + (n - 0.5), 0.0, 1.0);
  }
  else if (k == 2) {                                          // flame tongue
    float h = vQ.y * 0.5 + 0.5;
    vec2 uv = vec2(vQ.x * 0.16 + vD.y * 3.7, vQ.y * 0.13 - uTime * 0.9 + vD.y * 1.3);
    float n = texture(uN, uv).r, n2 = texture(uN, uv * 2.3 + 0.41).g;
    vec2 q = vQ; q.x += ((n - 0.5) * 1.1 + (n2 - 0.5) * 0.4) * (h + 0.15);
    float w = 0.78 * pow(1.0 - h, 0.85) * smoothstep(0.0, 0.28, h);
    float m = w - abs(q.x) - (n2 - 0.4) * 0.55 * h;
    a = smoothstep(0.0, 0.12, m);
    float heat = clamp(m * 2.2 * (1.1 - h), 0.0, 1.0);
    // banded, painterly ramp: crimson edge, orange body, gold heart
    heat = mix(heat, floor(heat * 4.0 + 0.5) / 4.0, 0.45);
    vec3 edge = c * vec3(0.6, 0.2, 0.2), heart = c * vec3(1.15, 1.6, 2.0) + vec3(0.0, 0.08, 0.02);
    c = heat < 0.5 ? mix(edge, c, heat * 2.0) : mix(c, heart, heat * 2.0 - 1.0);
  }
  else if (k == 3) { a = smoothstep(1.0, 0.7, r); }           // droplet / chunk
  else if (k == 4) { float w = vD.z; a = w > 0.0 ? smoothstep(w, w * 0.3, abs(r - (1.0 - w))) : smoothstep(1.0, 0.2, r); } // ground ring / blob
  else if (k == 5) { a = smoothstep(0.25, 0.0, abs(r - 0.8)); } // ring
  else if (k == 7) {                                          // solid ribbon of water or wind
    float n = texture(uN, vec2(vQ.x * 0.3 + vD.y, vQ.y * 0.2 - uTime * 1.5)).r;
    a = smoothstep(1.0, 0.45, abs(vQ.x) + (n - 0.5) * 0.4) * smoothstep(1.0, 0.3, abs(vQ.y));
    c *= 0.75 + 0.5 * n + 0.25 * (1.0 - abs(vQ.x));
  }
  else { a = (1.0 - abs(vQ.x)) * (1.0 - vQ.y * vQ.y); a *= a; } // streak
  if (k == 2) { float k2 = min(-alpha, 1.0); o = vec4(c * a * -alpha, a * 0.82 * k2); return; }
  o = alpha < 0.0 ? vec4(c * a * -alpha, 0.0) : vec4(c * a * alpha, a * alpha);
}`;

export const SKY_VS = `
out vec2 vQ;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vQ = p; gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0); }`;
export const SKY_FS = `
uniform sampler2D uN; uniform mat4 uInv; uniform vec3 uEye, uSkyTop, uFogCol, uSun, uSunCol, uAbyss; uniform float uTime; uniform vec2 uSize;
in vec2 vQ; out vec4 o;
float cloud(vec2 uv) { return texture(uN, uv).r * 0.5 + texture(uN, uv * 2.3 + 0.2).g * 0.3 + texture(uN, uv * 2.1 + 0.6).a * 0.2; }
void main() {
  vec4 f = uInv * vec4(vQ * 2.0 - 1.0, 1.0, 1.0);
  vec3 d = normalize(f.xyz / f.w - uEye);
  vec3 col = mix(uFogCol, uSkyTop, pow(clamp(d.y * 2.2, 0.0, 1.0), 0.55));
  float sd = max(dot(d, uSun), 0.0);
  float side = dot(normalize(d.xz + 1e-4), normalize(uSun.xz)) * 0.5 + 0.5;
  col += uSunCol * (pow(sd, 6.0) * 0.16 + pow(sd, 300.0) * 3.0);
  col += uSunCol * 0.07 * side * side * (1.0 - clamp(abs(d.y) * 4.0, 0.0, 1.0));
  if (d.y >= 0.0) {
    // high cirrus
    vec2 hp = d.xz / (d.y + 0.08);
    float ci = texture(uN, hp * vec2(0.12, 0.3) + uTime * 0.003).r;
    col = mix(col, uFogCol * 1.2 + uSunCol * 0.12, smoothstep(0.55, 0.85, ci) * smoothstep(0.02, 0.2, d.y) * 0.5);
  } else {
    // a sea of cloud far below
    float t = (-70.0 - uEye.y) / min(d.y, -0.002);
    vec2 p = uEye.xz + d.xz * t;
    vec2 uv = p * 0.0026 + vec2(uTime * 0.003, uTime * 0.001);
    vec2 warp = (texture(uN, uv * 0.6 + 0.5).rg - 0.5) * 0.1;
    uv += warp;
    float c = cloud(uv);
    vec2 so = normalize(uSun.xz) * 0.025;
    float c2 = cloud(uv + so);
    float dens = smoothstep(0.36, 0.66, c);
    float shade = clamp(0.55 + (c - c2) * 6.0 + (c - 0.55) * 1.4, 0.0, 1.0);
    vec3 hi = mix(uFogCol, vec3(1.0), 0.25) * 0.95 + uSunCol * 0.13;
    vec3 lo = mix(uFogCol * 0.42, uSkyTop * 1.1, 0.45);
    vec3 lit = mix(lo, hi, shade);
    // the deep: layered haze
    float deepn = texture(uN, p * 0.0009 + 0.7).g;
    vec3 deep = mix(uAbyss * 0.8, mix(uAbyss, uSkyTop, 0.6) * 1.5, deepn);
    vec3 below = mix(deep, lit, dens * 0.85);
    // soft shadow of the slab
    vec2 sc = (p + uSun.xz * 25.0 - uSize * 0.5) / (uSize * 0.6);
    below *= 1.0 - 0.4 * (1.0 - smoothstep(0.5, 1.4, length(sc)));
    float haze = clamp(1.0 - exp(-max(t - 150.0, 0.0) / 520.0) + smoothstep(-0.1, 0.0, d.y), 0.0, 1.0);
    col = mix(below, col, haze);
  }
  o = vec4(col, 1.0);
}`;

export const BRIGHT_FS = `
uniform sampler2D uT; uniform vec2 uPx; uniform float uThr; in vec2 vQ; out vec4 o;
void main() {
  vec3 c = vec3(0.0);
  c += texture(uT, vQ + uPx * vec2(-1, -1)).rgb; c += texture(uT, vQ + uPx * vec2(1, -1)).rgb;
  c += texture(uT, vQ + uPx * vec2(-1, 1)).rgb; c += texture(uT, vQ + uPx * vec2(1, 1)).rgb;
  c *= 0.25;
  if (uThr > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= max(l - uThr, 0.0) / max(l, 0.001); c = min(c, vec3(12.0)); }
  o = vec4(c, 1.0);
}`;
export const BLUR_FS = `
uniform sampler2D uT; uniform vec2 uDir; in vec2 vQ; out vec4 o;
void main() {
  vec3 c = texture(uT, vQ).rgb * 0.227;
  c += (texture(uT, vQ + uDir * 1.385).rgb + texture(uT, vQ - uDir * 1.385).rgb) * 0.316;
  c += (texture(uT, vQ + uDir * 3.231).rgb + texture(uT, vQ - uDir * 3.231).rgb) * 0.070;
  o = vec4(c, 1.0);
}`;
export const POST_FS = `
uniform sampler2D uT, uB1, uB2, uDof; uniform float uTime, uBloom, uTilt, uFade, uAspect, uHurt, uAscend, uExpo, uSat;
uniform vec3 uTint; uniform vec4 uOver;
in vec2 vQ; out vec4 o;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 c = texture(uT, vQ).rgb;
  if (uTilt > 0.0) { float b = smoothstep(0.28, 0.55, abs(vQ.y - 0.5)) * uTilt; c = mix(c, texture(uDof, vQ).rgb, b); }
  c += (texture(uB1, vQ).rgb * 0.5 + texture(uB2, vQ).rgb * 0.8) * uBloom;
  c *= uExpo * uTint;
  // filmic shoulder on luminance-ish max channel blend keeps fire orange
  vec3 tm = aces(c);
  float mx = max(c.r, max(c.g, c.b));
  vec3 hm = c / max(mx, 1e-4) * aces(vec3(mx)).r;
  c = mix(tm, hm, smoothstep(1.0, 3.0, mx) * 0.6);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  c = pow(c, vec3(0.52));
  vec2 q = vQ - 0.5; float v = length(q * vec2(1.0, 0.85));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.5);
  c *= 1.0 - smoothstep(0.3, 0.85, v) * 0.55;
  float edge = smoothstep(0.3, 0.75, v);
  c = mix(c, vec3(0.75, 0.08, 0.04), edge * uHurt * 0.6);
  c += vec3(0.35, 0.6, 1.0) * edge * uAscend * (0.35 + 0.15 * sin(uTime * 5.0 + atan(q.y, q.x) * 6.0));
  c = mix(c, uOver.rgb, uOver.a);
  float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + fract(uTime)) * 43758.5453);
  c += (g - 0.5) / 128.0;
  o = vec4(c * uFade, 1.0);
}`;
