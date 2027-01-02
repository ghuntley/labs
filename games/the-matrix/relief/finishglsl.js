// GLSL for imperfections, weathering and edge wear.
import { f } from './shaders.js';

// rlDetail: r smudges and fingerprints, g scratches, b evenly spread chipping noise.
export function finishPars(T, K, o) {
  const L = T.level;
  return /* glsl */`
uniform sampler2D rlDetail;
float rlBump = 0.0;
vec3 rlDbg = vec3(0.0);

vec2 rlPlane(vec3 p, vec3 n){
  vec3 a = abs(n);
  if (a.y > a.x && a.y > a.z) return vec2(p.x, p.z);
  return a.x > a.z ? vec2(p.z, p.y) : p.xy;
}

// W, N: world position and geometric normal. Q, qn, gx, gy: the same point in the frame the
// pattern is fixed to, its normal there and its screen derivatives.
// cav: 0 on open surface, 1 deep in a recess. top: height within the relief, 0.5 when unknown.
// curv: convexity per metre from the shading normal.
void rlFinish(inout vec3 col, inout float rough, inout float metal, vec3 W, vec3 N, vec3 Q, vec3 qn, vec3 gx, vec3 gy, float dist, float cav, float top, float curv){
  float on = rlG[3].y * rlO.z;
  float imp = rlM[2].x * rlG[1].x * on, wea = rlM[2].y * rlG[1].y * on, wear = rlM[2].z * rlG[1].z * on;
  if (imp + wea + wear <= 0.001) return;
  float fade = 1.0 - smoothstep(rlG[3].w * 0.6, rlG[3].w, dist);
  if (fade <= 0.0) return;
  vec2 p = rlPlane(Q, qn) + rlM[5].w * vec2(7.31, 3.17);
  vec2 dx = rlPlane(gx, qn), dy = rlPlane(gy, qn);
  float px = max(length(gx), length(gy));
  float up = N.y, wall = 1.0 - abs(up);
  float near = 1.0 - smoothstep(3.0, 12.0, dist);

  const float S0 = ${f(1 / K.detailM)}, S1 = ${f(1 / K.macroM)}, S2 = ${f(2.9 / K.detailM)};
  const mat2 R1 = mat2(0.8, 0.6, -0.6, 0.8);
  vec3 d0 = textureGrad(rlDetail, p * S0, dx * S0, dy * S0).rgb;
  // the broad reading is blurred so it varies gently
  vec3 d1 = textureGrad(rlDetail, R1 * p * S1 + 0.37, R1 * dx * S1 + vec2(0.03, 0.0), R1 * dy * S1 + vec2(0.0, 0.03)).rgb;
  float macro = clamp((d1.b - 0.5) * 2.2 + 0.5, 0.0, 1.0), mid = d0.b;
  float soft0 = clamp((d0.b - 0.5) * 0.8 + 0.5, 0.0, 1.0);

  float edge = 30.0, corner = 30.0, above = W.y - rlG[2].w, width = 1.0;
  ${o.geo ? `if (rlO.y > 0.5) {
    edge = min(min(vRlA.x, vRlA.y), min(vRlA.z, vRlA.w));
    corner = min(vRlB.x, vRlB.y);
    above = vRlB.z; width = vRlB.w;
  }` : ''}
  float gloss = 1.0 - smoothstep(0.15, 0.7, rough);
  float lum = mxLum(col), r0 = rough;
  // Polished surfaces show every change in roughness; keep it gentle there.
  float give = clamp(rough * 1.6, 0.25, 1.0);

  // ---- imperfections
  if (imp > 0.001) {
    float k = min(imp, 1.5) * fade;
    float gr = rlM[3].z * k;
    rough += ((mid - 0.5) * 0.1 + (macro - 0.5) * 0.16) * gr * give;
    col *= 1.0 + ((macro - 0.5) * 0.14 + (mid - 0.5) * 0.06) * gr;
    float sm = smoothstep(0.1, 0.9, d0.r) * (0.3 + 0.9 * macro) * rlM[3].x * k * max(gloss, metal * 0.6);
    sm = min(sm, 1.0);
    rough += sm * 0.14 * give;
    col = mix(col, col * 0.96 + 0.006, sm * 0.6 * (1.0 - metal));
    col *= 1.0 - sm * 0.06 * metal;
    ${L >= 2 ? `float sc = d0.g * smoothstep(0.35, 0.7, macro) * rlM[3].y * k * near;
    if (sc > 0.002) {
      float s = saturate(sc * 2.0);
      rough = mix(rough, metal > 0.5 ? (rough > 0.3 ? rough - 0.12 : rough + 0.15) : min(rough + 0.25, 1.0), s);
      col = mix(col, metal > 0.5 ? min(col * 1.25 + 0.03, vec3(1.0)) : (lum > 0.4 ? col * 0.8 : mix(col, vec3(lum), 0.5) * 1.35 + 0.02), s * 0.5);
      rlBump -= s * 0.0002;
    }` : ''}
  }

  // ---- edge wear
  if (wear > 0.001) {
    float style = rlM[3].w;
    float wdt = clamp(width * ${f(K.wearShare)}, ${f(K.wearMinM)}, ${f(K.wearMaxM)}) * (0.6 + 0.7 * min(wear, 1.5));
    float e = max(1.0 - saturate(edge / wdt), smoothstep(15.0, 70.0, curv) * 0.7);
    float rub = (1.0 - saturate(edge / (wdt * 3.0))) * min(wear, 1.0) * fade;
    if (e > 0.0 || rub > 0.0) {
      ${L >= 2 ? 'float fine = textureGrad(rlDetail, R1 * p * S2 + 0.71, R1 * dx * S2, R1 * dy * S2).b;' : 'float fine = mid;'}
      bool soft = style > 3.5 && style < 5.5;
      float n = (mid - 0.5) * 0.7 + (fine - 0.5) * 0.7 + (macro - 0.5) * 0.8;
      float aa = (soft ? 0.4 : 0.08) + min(px / wdt, 1.0) * 0.5;
      float v = e * 1.05 + n + (min(wear, 1.5) - 0.5) * 0.55 + (top - 0.5) * 0.3;
      float w = smoothstep(0.8 - aa, 0.8 + aa, v) * smoothstep(0.0, 0.2, e) * saturate(wear * 2.5) * fade;
      rlDbg.r = w;
      vec3 wc = col; float wr = rough, wm = metal, amt = 0.85;
      vec3 lift = lum > 0.35 ? col * 0.78 : mix(col, vec3(lum), 0.35) * 1.35 + 0.03;
      if (style < 0.5) { wc = lift; wr = min(rough + 0.15, 1.0); amt = 0.6; }
      else if (style < 1.5) {
        if (metal > 0.5) { wc = min(col * 1.25 + 0.04, vec3(0.8)); wr = max(rough * 0.8, 0.28); amt = 0.6; }
        else { wc = mix(vec3(0.36, 0.36, 0.35), col, 0.15); wm = 0.85; wr = 0.45; amt = 0.8; }
      }
      else if (style < 2.5) { wc = lift; wr = max(rough, 0.85); amt = 0.65; }
      else if (style < 3.5) { wc = mix(col * 1.7 + vec3(0.018, 0.012, 0.007), vec3(0.26, 0.18, 0.11), 0.18); wr = max(rough, 0.65); amt = 0.7; }
      else if (style < 4.5) { wc = mix(col, vec3(lum), 0.3) * 1.4 + 0.015; wr = rough > 0.7 ? rough : rough + 0.1; amt = 0.65; }
      else if (style < 5.5) { wc = min(col * 1.3 + 0.05, vec3(0.85)); wr = max(rough * 0.75, 0.25); wm = max(metal, 0.8); amt = 0.65; }
      else { wc = vec3(0.16, 0.07, 0.045); wr = 0.9; }
      if (rlM[6].w > 0.5) wc = rlM[6].rgb;
      col *= 1.0 + rub * (lum > 0.35 ? -0.04 : 0.08);
      rough = mix(rough, rough * 0.92 + 0.04, rub * 0.5);
      col = mix(col, wc, w * amt);
      rough = mix(rough, wr, w * amt);
      metal = mix(metal, wm, w);
      if (!soft) rlBump -= w * 0.0004;
    }
  }

  // ---- weathering
  float rw = rough, mw = metal;
  if (wea > 0.001) {
    float k = wea * fade;
    float por = rlM[5].y * (1.0 - metal * 0.8);
    float grounded = step(-0.4, above) * smoothstep(0.3, 0.8, wall);
    float base = (1.0 - smoothstep(-0.1, 0.25 + 0.5 * macro, above + (mid - 0.5) * 0.12)) * grounded;
    base *= base * (0.75 + 0.5 * mid);
    float crn = 1.0 - smoothstep(0.0, 0.04 + 0.16 * mid, corner);
    float blot = smoothstep(0.5, 1.0, macro) * (0.6 + 0.4 * mid);
    float streak = 0.0;
    ${L >= 2 ? `if (wall > 0.5 && rlM[4].z > 0.0) {
      const vec2 SS = vec2(0.4, 0.03);
      float s1 = textureGrad(rlDetail, p * SS + 0.13 + vec2(0.0, macro * 0.2), dx * SS + vec2(0.012, 0.0), dy * SS + vec2(0.0, 0.006)).b;
      streak = smoothstep(0.5, 0.95, s1) * smoothstep(0.45, 0.85, macro) * wall * rlM[4].z * mix(0.3, 1.0, rlG[2].z);
    }` : ''}
    float g = min(saturate(k * rlM[4].x * (cav * 0.75 + crn * 0.8 + base * 1.1 + blot * 0.3 + streak * 0.4)), 0.7);
    rlDbg.g = g;
    vec3 dirt = col * vec3(0.5, 0.46, 0.4) + vec3(0.008, 0.007, 0.005);
    col = mix(col, dirt, g);
    rough = mix(rough, max(rough, 0.8), g * 0.5);
    metal *= 1.0 - g * 0.2;

    // rust blooms in recesses and runs down from them
    float ru = rlM[5].x * k * (0.35 + 0.65 * max(metal, 0.4));
    if (ru > 0.03) {
      float seed = macro * 0.55 + mid * 0.45 + (cav + crn) * 0.35 + base * 0.25;
      float th = 1.12 - ru * 0.45;
      float r = smoothstep(th, th + 0.2, seed);
      r = max(r, streak * 0.5 * smoothstep(0.15, 0.5, ru));
      r *= saturate(ru * 2.0) * 0.7;
      col = mix(col, mix(vec3(0.12, 0.05, 0.022), vec3(0.22, 0.095, 0.035), mid), r);
      rough = mix(rough, 0.88, r); metal *= 1.0 - r;
    }
    // damp rising from the ground and gathering in hollows
    float dm = rlM[4].w * max(rlG[2].x, MX_TIME.y * 0.6) * k;
    if (dm > 0.01) {
      float rise = (1.0 - smoothstep(0.1, 0.4 + 0.9 * macro, above + (mid - 0.5) * 0.2)) * grounded;
      float m = saturate((rise * 1.1 + smoothstep(0.6, 1.0, 1.0 - macro + cav * 0.25) * 0.45 * (1.0 - wall * 0.5) + crn * 0.4) * dm * 1.6);
      rlDbg.b = m;
      col *= mix(1.0, 0.62, m * por);
      rough = mix(rough, min(rough, 0.35), m * 0.5);
    }
    // dust settles on upward faces
    // trodden floors hold less of it than ledges and furniture tops
    float du = rlM[4].y * rlG[2].y * k * smoothstep(0.55, 0.95, up) * (1.0 - MX_TIME.y) * mix(0.55, 1.0, smoothstep(0.05, 0.4, abs(W.y - rlG[2].w)));
    if (du > 0.01) {
      float m = min(saturate(du * (0.25 + 0.6 * smoothstep(0.2, 0.9, macro) * (0.7 + 0.6 * soft0) + cav * 0.7 + crn)), 0.45);
      col = mix(col, mix(vec3(0.26, 0.245, 0.22), col, 0.4), m * 0.45);
      rough = mix(rough, max(rough, 0.9), m * 0.8);
      metal *= 1.0 - m * 0.5;
    }
  }
  float hold = smoothstep(0.1, 0.6, r0);
  rough = rw + (rough - rw) * mix(0.3, 1.0, hold);
  metal = mw + (metal - mw) * mix(0.4, 1.0, hold);
  rough = clamp(rough, min(r0, 0.04), 1.0);
  col = max(col, vec3(0.0));
}
`;
}

// Bends `normal` by the screen derivatives of rlBump. sx, sy are derivatives of view position.
export const BUMP = /* glsl */`
{
  vec2 dh = vec2(dFdx(rlBump), dFdy(rlBump));
  if (dh.x != 0.0 || dh.y != 0.0) {
    vec3 r1 = cross(rlQ1, normal), r2 = cross(normal, rlQ0);
    float det = dot(rlQ0, r1);
    vec3 g = sign(det) * (clamp(dh.x, -0.0004, 0.0004) * r1 + clamp(dh.y, -0.0004, 0.0004) * r2);
    vec3 bn = abs(det) * normal - g;
    if (dot(bn, bn) > 1e-30) normal = normalize(bn);
  }
}`;
