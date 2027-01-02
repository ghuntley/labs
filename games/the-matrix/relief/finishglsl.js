// GLSL for imperfections, weathering and edge wear.
import { f } from './shaders.js';

// rlDetail: r smudges and fingerprints, g scratches, b evenly spread chipping noise.
const SIG = 'void rlFinish(inout vec3 col, inout float rough, inout float metal, vec3 W, vec3 N, vec3 Q, vec3 qn, vec3 gx, vec3 gy, float dist, float cav, float top, float curv)';
const HEAD = /* glsl */`
uniform sampler2D rlDetail;
float rlBump = 0.0;
vec3 rlDbg = vec3(0.0);
vec2 rlPlane(vec3 p, vec3 n){
  vec3 a = abs(n);
  if (a.y > a.x && a.y > a.z) return vec2(p.x, p.z);
  return a.x > a.z ? vec2(p.z, p.y) : p.xy;
}
`;

// The same layers with one texture read and no branches, for the low tier.
function lean(K, o) {
  return HEAD + /* glsl */`
${SIG}{
  float on = rlG[3].y * rlO.z * (1.0 - smoothstep(rlG[3].w * 0.6, rlG[3].w, dist));
  vec3 amt = rlM[2].xyz * rlG[1].xyz * on;
  if (amt.x + amt.y + amt.z <= 0.001) return;
  const float S0 = ${f(0.6 / K.detailM)};
  vec2 p = rlPlane(Q, qn) * S0 + rlM[5].w * 3.7;
  vec3 d = textureGrad(rlDetail, p, rlPlane(gx, qn) * S0, rlPlane(gy, qn) * S0).rgb;
  float edge = 30.0, corner = 30.0, above = W.y - rlG[2].w, width = 1.0;
  ${o.geo ? `if (rlO.y > 0.5) { edge = min(min(vRlA.x, vRlA.y), min(vRlA.z, vRlA.w)); corner = min(vRlB.x, vRlB.y); above = vRlB.z; width = vRlB.w; }` : ''}
  float n = d.b - 0.5, lum = mxLum(col), give = clamp(rough * 1.6, 0.25, 1.0);
  float gr = rlM[3].z * amt.x;
  rough += n * 0.16 * gr * give + d.r * 0.1 * rlM[3].x * amt.x * give * (1.0 - smoothstep(0.15, 0.7, rough));
  col *= 1.0 + n * 0.14 * gr;
  float wdt = clamp(width * ${f(K.wearShare)}, ${f(K.wearMinM)}, ${f(K.wearMaxM)}) * (0.7 + 0.6 * min(amt.z, 1.5));
  float e = 1.0 - saturate(edge / wdt);
  float th = ${f(K.wearThreshold - 0.1)} - ${f(K.wearGain)} * sqrt(min(amt.z, 1.5));
  float w = smoothstep(th - 0.2, th + 0.2, min(e, 0.9) + n * 1.5) * smoothstep(0.0, 0.25, e) * saturate(amt.z * 4.0) * 0.65;
  vec3 wc = rlM[6].w > 0.5 ? min(rlM[6].rgb, vec3(0.12 + lum)) : (lum > 0.35 ? col * 0.8 : mix(col, vec3(lum), 0.35) * 1.45 + 0.025);
  if (rlM[3].w > 0.5 && rlM[3].w < 1.5 && metal < 0.5) wc = mix(vec3(clamp(0.07 + lum * 0.6, 0.07, 0.22)), col, 0.25);
  col = mix(col, wc, w);
  float wall = smoothstep(0.3, 0.8, 1.0 - abs(N.y)) * step(-0.4, above);
  float base = (1.0 - smoothstep(-0.1, 0.5, above + n * 0.3)) * wall;
  float crn = 1.0 - smoothstep(0.0, 0.12 + n * 0.1, corner);
  float g = min(saturate(amt.y * rlM[4].x * (cav * 0.75 + crn * 0.8 + base * 0.9)), 0.7);
  g = max(g, saturate(amt.y * rlM[4].w * rlG[2].x * rlM[5].y) * base * 0.5);
  col = mix(col, col * vec3(0.5, 0.46, 0.4) + 0.006, g);
  rough = mix(rough, max(rough, 0.8), g * 0.4 * give);
  float du = min(amt.y * rlM[4].y * rlG[2].y, 1.0) * smoothstep(0.55, 0.95, N.y) * (0.3 + 0.4 * d.b + cav * 0.5) * (1.0 - MX_TIME.y);
  col = mix(col, mix(col, vec3(lum), 0.6) * 1.15 + 0.025, du * 0.5);
  rough = clamp(rough + du * 0.15 * give, 0.04, 1.0);
  rlDbg = vec3(w, g, du);
}
`;
}

export function finishPars(T, K, o) {
  const L = T.level;
  if (L <= 1) return lean(K, o);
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

  float edge = 30.0, edge2 = 30.0, corner = 30.0, above = W.y - rlG[2].w, width = 1.0;
  ${o.geo ? `if (rlO.y > 0.5) {
    vec2 lo = min(vRlA.xy, vRlA.zw), hi = max(vRlA.xy, vRlA.zw);
    edge = min(lo.x, lo.y); edge2 = min(max(lo.x, lo.y), min(hi.x, hi.y));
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
    float style = rlM[3].w, k = min(wear, 1.6);
    float wdt = clamp(width * ${f(K.wearShare)}, ${f(K.wearMinM)}, ${f(K.wearMaxM)}) * (0.7 + 0.6 * k);
    float e = max(1.0 - saturate(edge / wdt), smoothstep(15.0, 70.0, curv) * 0.75);
    float rub = (1.0 - saturate(edge / (wdt * 3.0))) * min(wear, 1.0) * fade;
    if (e > 0.0 || rub > 0.0) {
      // An oblique projection keeps the pattern continuous around an edge.
      const vec3 OA = vec3(-0.629, -0.165, 0.76), OB = vec3(0.495, -0.838, 0.228);
      vec2 op = vec2(dot(Q, OA), dot(Q, OB)) + rlM[5].w * vec2(5.3, 2.9), ox = vec2(dot(gx, OA), dot(gx, OB)), oy = vec2(dot(gy, OA), dot(gy, OB));
      const float S3 = ${f(1 / K.wearPatchM)};
      // Wear gathers in stretches a hand or two long and leaves the rest of an edge alone.
      float patchy = clamp((textureGrad(rlDetail, op * S3, ox * S3 + vec2(0.016, 0.0), oy * S3 + vec2(0.0, 0.016)).b - 0.5) * 2.3 + 0.5, 0.0, 1.0);
      float fine = textureGrad(rlDetail, op.yx * S2 + 0.71, ox.yx * S2, oy.yx * S2).b;
      bool soft = style > 3.5 && style < 5.5;
      float n = (patchy - 0.5) * 1.05 + (fine - 0.5) * 0.75 + (macro - 0.5) * 0.3;
      // corners, where two edges meet, take the most knocks
      float both = 1.0 - saturate(edge2 / (wdt * 2.5));
      float aa = (soft ? 0.35 : 0.07) + min(px / wdt, 1.0) * 0.45;
      float th = ${f(K.wearThreshold)} - ${f(K.wearGain)} * sqrt(k);
      float v = min(e, 0.9) + both * 0.25 + n + (top - 0.5) * 0.3;
      float w = smoothstep(th - aa, th + aa, v) * smoothstep(0.0, 0.25, e) * saturate(wear * 4.0) * fade;
      // far away, where chips are smaller than a pixel, fade toward their average
      w *= mix(1.0, 0.6, smoothstep(0.3, 1.2, px / wdt));
      rlDbg.r = w;
      vec3 wc = col; float wr = rough, wm = metal, amt = 0.85;
      vec3 lift = lum > 0.35 ? col * 0.8 : mix(col, vec3(lum), 0.35) * 1.5 + 0.035;
      if (style < 0.5) { wc = lift; wr = min(rough + 0.15, 1.0); amt = 0.7; }
      else if (style < 1.5) {
        if (metal > 0.5) { wc = min(col * 1.25 + 0.04, vec3(0.8)); wr = max(rough * 0.8, 0.28); amt = 0.6; }
        else {
          // dulled steel, kept near the brightness of the paint around it
          wc = mix(vec3(0.98, 0.97, 0.95) * clamp(0.09 + lum * 0.7, 0.09, 0.26), col, 0.25); wm = 0.6; wr = 0.55; amt = 0.75;
        }
      }
      else if (style < 2.5) { wc = lift; wr = max(rough, 0.85); amt = 0.65; }
      else if (style < 3.5) { wc = mix(col * 1.7 + vec3(0.016, 0.011, 0.006), vec3(0.26, 0.18, 0.11), 0.12); wr = mix(rough, 0.7, 0.5); amt = 0.65; }
      else if (style < 4.5) { wc = mix(col, vec3(lum), 0.3) * 1.4 + 0.015; wr = rough > 0.7 ? rough : rough + 0.1; amt = 0.65; }
      else if (style < 5.5) { wc = min(col * 1.3 + 0.05, vec3(0.85)); wr = max(rough * 0.75, 0.25); wm = max(metal, 0.8); amt = 0.65; }
      else { wc = vec3(0.16, 0.07, 0.045); wr = 0.9; }
      if (rlM[6].w > 0.5) wc = style > 0.5 && style < 1.5 ? min(rlM[6].rgb, vec3(0.12 + lum * 0.8)) : rlM[6].rgb;
      amt *= mix(0.7, 1.0, saturate(k * 1.4));
      col *= 1.0 + rub * (lum > 0.35 ? -0.04 : 0.08);
      rough = mix(rough, rough * 0.92 + 0.04, rub * 0.5);
      col = mix(col, wc, w * amt);
      rough = mix(rough, wr, w * amt);
      metal = mix(metal, wm, w * amt);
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
    float blot = smoothstep(0.42, 0.9, d1.b) * (0.85 + 0.3 * soft0) * mix(0.5, 1.0, rlM[5].y);
    float streak = 0.0;
    // rain runs down walls and large panels; small props have no room for it
    ${L >= 2 ? `if (wall > 0.5 && rlM[4].z > 0.0 && width > 0.6) {
      const vec2 SS = vec2(0.55, 0.025);
      float s1 = textureGrad(rlDetail, p * SS + 0.13 + vec2(0.0, d1.b * 0.3), dx * SS + vec2(0.02, 0.0), dy * SS + vec2(0.0, 0.02)).b;
      streak = smoothstep(0.5, 0.9, s1) * smoothstep(0.5, 0.75, d1.b) * wall * rlM[4].z * mix(0.3, 1.0, rlG[2].z) * smoothstep(0.6, 1.4, width) * mix(0.6, 1.0, rlM[5].y);
    }` : ''}
    float g = min(saturate(k * rlM[4].x * (cav * 0.6 + crn * 0.8 + base * 1.1 + blot * 0.3 + streak * 0.4)), 0.7);
    rlDbg.g = g;
    vec3 dirt = col * vec3(0.5, 0.46, 0.4) + vec3(0.008, 0.007, 0.005);
    col = mix(col, dirt, g);
    rough += max(0.85 - rough, 0.0) * g * 0.3;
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
      float m = saturate((rise * 1.1 + smoothstep(0.55, 0.85, 1.0 - d1.b + cav * 0.12) * 0.45 * (1.0 - wall * 0.5) + crn * 0.4) * dm * 1.6);
      rlDbg.b = m;
      col *= mix(1.0, 0.62, m * por);
      rough = mix(rough, min(rough, 0.35), m * 0.35);
    }
    // dust settles on upward faces
    // trodden floors hold less of it than ledges and furniture tops
    float du = rlM[4].y * rlG[2].y * k * smoothstep(0.55, 0.95, up) * (1.0 - MX_TIME.y) * mix(0.55, 1.0, smoothstep(0.05, 0.4, abs(W.y - rlG[2].w)));
    if (du > 0.01) {
      float m = min(saturate(du * (0.25 + 0.6 * smoothstep(0.2, 0.9, macro) * (0.7 + 0.6 * soft0) + cav * 0.7 + crn)), 0.45);
      // a thin film that keeps the texture underneath readable
      vec3 film = mix(col, vec3(mxLum(col)), 0.6) * 1.15 + vec3(0.03, 0.028, 0.024);
      col = mix(col, film, m * 0.8);
      rough += max(0.9 - rough, 0.0) * m * 0.3;
      metal *= 1.0 - m * 0.35;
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
