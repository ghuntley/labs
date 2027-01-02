// Surface shading for library materials: relief, imperfections, weathering, wear, seams and rain.

export const VERT_PARS = `
attribute vec4 edge; attribute vec4 surf;
#if !defined(USE_COLOR) && !defined(USE_COLOR_ALPHA)
attribute vec3 color;
#endif
varying vec2 vGUv; varying vec4 vEdge; varying vec4 vSurf; varying vec3 vGCol;
#ifdef G_PROJ
varying vec3 vObj; varying vec3 vObjN;
#endif
`;
export const VERT_MAIN = `
vGUv = uv; vEdge = edge; vSurf = surf; vGCol = color;
#ifdef USE_INSTANCING_COLOR
vGCol *= instanceColor;
#endif
#ifdef G_PROJ
{ mat4 gm = modelMatrix;
  #ifdef USE_INSTANCING
  gm = modelMatrix * instanceMatrix;
  #endif
  #ifdef G_WORLD
  vObj = (gm * vec4(transformed, 1.0)).xyz; vObjN = mat3(gm) * objectNormal;
  #else
  vec3 gs3 = vec3(length(gm[0].xyz), length(gm[1].xyz), length(gm[2].xyz));
  vObj = transformed * gs3; vObjN = objectNormal / max(gs3, vec3(1e-4));
  #endif
}
#endif
`;

export const PARS = `
uniform sampler2D gTA, gTN, gTH;
uniform mediump sampler2DArray tWear;
uniform vec4 gUA;  // 1/tile, relief depth, bump, roughness shift
uniform vec4 gUB;  // imperfections, weathering, wear, what wear uncovers
uniform vec4 gUC;  // kind, metal map, plain, recolour
uniform vec4 gUD;  // tone, roughness spread, metal, soak
uniform vec4 gUE;  // seam w, seam h, seam width, puddles
uniform vec4 gUF;  // wet override (<0 follows the world), rust, sss, translucency
uniform vec4 gUG;  // sheen, cavity, specular, bevel
uniform vec4 gUH;  // uv offset, aspect
uniform vec3 gAvg; uniform vec3 gWorn; uniform vec3 gSssCol; uniform vec4 gUI; // mean roughness, emission follows albedo, rim, 0
varying vec2 vGUv; varying vec4 vEdge; varying vec4 vSurf; varying vec3 vGCol;
#ifdef G_PROJ
varying vec3 vObj; varying vec3 vObjN;
#endif
float gIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
bool isK(float k){ return abs(gUC.x - k) < 0.5; }
vec3 gWear(vec2 p, float l){ return texture(tWear, vec3(p, l)).rgb; }
`;

// Relief state visible to the shadow march.
export const RELIEF_STATE = `
vec2 rUv; vec2 rGx; vec2 rGy; vec2 rGs; vec3 rT; vec3 rB; vec3 rN; float rD = 0.0; float rHit = 0.0; bool rRound = false;
`;

export const reliefShadow = (n) => `
float gReliefShadow(vec3 L){
  if (rD < 0.003 || uOn.y <= 0.0) return 1.0;
  float cl = dot(L, rN); if (cl <= 0.02) return 1.0;
  vec2 sl = vec2(dot(L, rT), dot(L, rB)) / max(cl, 0.15);
  if (rRound) sl *= 0.8;
  float occ = 0.0, st = rHit / ${n}.0;
  for (int i = 1; i <= ${n}; i++) {
    float r = st * float(i);
    float h = (1.0 - textureGrad(gTH, rUv + sl * r * rGs, rGx, rGy).r) * rD;
    occ = max(occ, ((rHit - r) - h) / rD * (1.0 - float(i) / ${n + 3}.0));
  }
  return 1.0 - saturate(occ * 10.0) * uOn.y;
}
`;

export function main(o) {
  const pom = o.pom;
  return `
  vec3 sBevel = vec3(0.0); float sCoat = 1.0; float sPud = 0.0; float sSpec = gUG.z;
  bool g_hasE = vSurf.w > 0.5;
  // one constant on every vertex (as filled in by foreign builders) carries no edges
  vec4 g_E4 = g_hasE && !(vEdge.x == vEdge.y && vEdge.z == vEdge.w && vEdge.x == vEdge.z) ? vEdge : vec4(1000.0);
  vec2 g_m0 = vGUv;
  #ifdef G_PROJ
  { vec3 an = abs(normalize(vObjN));
    if (an.y >= an.x && an.y >= an.z) g_m0 = vec2(vObj.x, vObjN.y > 0.0 ? -vObj.z : vObj.z);
    else if (an.x >= an.z) g_m0 = vec2(vObjN.x > 0.0 ? -vObj.z : vObj.z, vObj.y);
    else g_m0 = vec2(vObjN.z > 0.0 ? vObj.x : -vObj.x, vObj.y); }
  #endif
  ${o.decal ? 'vec2 g_uv0 = g_m0;' : 'vec2 g_uv0 = (g_m0 + gUH.xy) * gUA.x * gUH.zw;'}
  vec2 g_gx = dFdx(g_uv0), g_gy = dFdy(g_uv0);
  vec3 sP = -vViewPosition; float sDist = length(sP); vec3 sV = -sP / sDist;
  vec3 g_dpx = dFdx(sP), g_dpy = dFdy(sP);
  #ifdef FLAT_SHADED
  vec3 sN = normalize(cross(g_dpx, g_dpy));
  #else
  vec3 sN = normalize(vNormal);
  #ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) sN = -sN;
  #endif
  #endif
  vec3 r1 = cross(g_dpy, sN), r2 = cross(sN, g_dpx); float g_det = dot(g_dpx, r1);
  g_det = abs(g_det) < 1e-14 ? 1e-14 : g_det;
  vec3 g_gu = (r1 * g_gx.x + r2 * g_gy.x) / g_det, g_gv = (r1 * g_gx.y + r2 * g_gy.y) / g_det;
  vec2 g_gs = vec2(length(g_gu), length(g_gv));
  bool g_uvOk = g_gs.x > 1e-6 && g_gs.y > 1e-6;
  g_gs = max(g_gs, vec2(1e-6));
  vec3 sT = g_uvOk ? g_gu / g_gs.x : normalize(cross(sN, abs(sN.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0)));
  vec3 sB = g_uvOk ? g_gv / g_gs.y : cross(sN, sT);
  bool g_round_ = g_E4.x < -0.0005; bool g_clips = g_hasE && vSurf.y > 0.5;
  vec2 g_uv = g_uv0; vec2 g_offM = vec2(0.0); float g_hitD = 0.0; float g_D = 0.0;
  ${pom ? `
  g_D = min(gUA.y, g_hasE ? vSurf.x : 1.0) * (1.0 - smoothstep(${(o.reach * 0.6).toFixed(1)}, ${o.reach.toFixed(1)}, sDist)) * uOn.x;
  if (!g_uvOk) g_D = 0.0;
  if (g_D > 0.0006) {
    float cv = max(dot(sN, sV), 0.0);
    vec2 dir = -vec2(dot(sV, sT), dot(sV, sB));
    float n = mix(${o.steps.toFixed(1)}, ${Math.max(4, o.steps * 0.35).toFixed(1)}, cv);
    float jit = gIgn(gl_FragCoord.xy) * 0.6;
    vec2 k1 = g_gx * 0.75, k2 = g_gy * 0.75;
    if (g_round_) {
      // follow the ray through the shell beneath a cylinder lying along v
      float Rc = -g_E4.x; g_D = min(g_D, Rc * 0.3);
      float pl = max(length(vec2(dir.x, cv)), 1e-3);
      float c2 = cv / pl, s2 = dir.x / pl;
      float sEnd = 2.0 * Rc * c2, inner = Rc - g_D, disc = inner * inner - Rc * Rc * s2 * s2;
      bool exits = disc < 0.0; if (!exits) sEnd = Rc * c2 - sqrt(disc);
      sEnd = min(sEnd, g_D * 8.0);
      float st = sEnd / n, s = st * jit, prev = 0.0, gap = 1.0; bool hit = false;
      for (int i = 0; i < ${o.steps + 1}; i++) {
        vec2 c = vec2(s * s2, Rc - s * c2); float d = Rc - length(c);
        vec2 q = vec2(Rc * atan(c.x, c.y), dir.y * s / pl);
        float h = (1.0 - textureGrad(gTH, g_uv0 + q * g_gs, k1, k2).r) * g_D;
        if (d >= h) { float t = i == 0 ? 1.0 : gap / max(gap + d - h, 1e-6); s = mix(prev, s, t); hit = true; break; }
        gap = h - d; prev = s; s += st; if (s > sEnd + st) break;
      }
      vec2 c = vec2(s * s2, Rc - s * c2); g_hitD = max(Rc - length(c), 0.0); g_offM = vec2(Rc * atan(c.x, c.y), dir.y * s / pl);
      ${o.clip ? 'if (!hit && exits && g_clips && g_D > 0.004) discard;' : ''}
    } else {
      vec2 slope = dir / max(cv, 0.22);
      float st = g_D / n, d = st * jit, prev = 0.0, gap = 1.0;
      for (int i = 0; i < ${o.steps + 1}; i++) {
        float h = (1.0 - textureGrad(gTH, g_uv0 + slope * d * g_gs, k1, k2).r) * g_D;
        if (d >= h) { float t = i == 0 ? 1.0 : gap / max(gap + d - h, 1e-6); d = mix(prev, d, t); break; }
        gap = h - d; prev = d; d += st;
      }
      g_hitD = min(d, g_D); g_offM = slope * g_hitD;
      ${o.clip ? `if (g_clips && g_D > 0.004) { vec4 room = g_E4 - vec4(-g_offM.x, g_offM.x, -g_offM.y, g_offM.y);
        if (min(min(room.x, room.y), min(room.z, room.w)) < -0.0004) discard; }` : ''}
    }
    g_uv = g_uv0 + g_offM * g_gs;
  } else g_D = 0.0;
  float g_lb = exp2(G_LODBIAS);
  vec4 sCol = textureGrad(gTA, g_uv, g_gx * g_lb, g_gy * g_lb);
  vec3 g_pk = textureGrad(gTN, g_uv, g_gx * g_lb, g_gy * g_lb).xyz;
  vec3 g_hm = textureGrad(gTH, g_uv, g_gx, g_gy).xyz;` : `
  vec4 sCol = texture(gTA, g_uv, G_LODBIAS);
  vec3 g_pk = texture(gTN, g_uv, G_LODBIAS).xyz;
  vec3 g_hm = texture2D(gTH, g_uv).xyz;`}
  rUv = g_uv; rGx = g_gx; rGy = g_gy; rGs = g_gs; rT = sT; rB = sB; rN = sN; rD = g_D; rHit = g_hitD; rRound = g_round_;
  float sRough = g_pk.b;
  if (gUC.z > 0.5) { diffuseColor.rgb *= mix(vec3(1.0), sCol.rgb / gAvg, gUD.x); sRough = gUA.w + (g_pk.b - gUI.x) * gUD.y; }
  else {
    vec3 c = sCol.rgb;
    if (gUC.w > 0.0) { // recolour: keep the pattern, take the new hue
      float la = dot(gAvg, vec3(0.3, 0.59, 0.11)), lc = dot(c, vec3(0.3, 0.59, 0.11));
      vec3 rel = mix(vec3(lc / la), clamp(c / max(gAvg, vec3(0.004)), 0.0, 4.0), 0.35);
      c = mix(c, rel, gUC.w);
    }
    if (gUD.x < 1.0) c = mix(gUC.w > 0.0 ? vec3(1.0) : gAvg, c, gUD.x);
    diffuseColor.rgb *= c; sRough += gUA.w;
  }
  float sMetal = gUC.y > 0.5 ? g_hm.b * gUD.z : gUD.z; float sAO = g_hm.g; float sH = g_hm.r;
  vec2 sMap = (g_pk.xy * 2.0 - 1.0) * gUA.z;
  ${o.decal ? `diffuseColor.a *= sCol.a * vGCol.r; if (diffuseColor.a < 0.01) discard;
  gWetK = (1.0 - smoothstep(0.08, 0.3, sRough)) * vGCol.g;
  if (vGCol.g > 0.75) { float dry = (1.0 - saturate(uWet * 2.5)) * (1.0 - uWear.y); sRough = mix(sRough, max(sRough, 0.45), dry); sSpec *= 1.0 - dry * 0.8; diffuseColor.a *= 1.0 - dry * 0.5; gWetK *= 1.0 - dry; }
  totalEmissiveRadiance *= sCol.rgb * vGCol.b;` : `
  diffuseColor.rgb *= vGCol;
  totalEmissiveRadiance *= mix(vec3(1.0), clamp(sCol.rgb / max(dot(gAvg, vec3(0.33)), 0.02), 0.0, 2.5), gUI.y);`}
  `;
}

export function age(o) {
  const rich = o.weather > 1;
  return `
  { vec3 wN = gWN;
    float near = 1.0 - smoothstep(20.0, 60.0, sDist);
    vec2 mUV = g_uv / g_gs;
    vec3 an = abs(wN);
    vec2 wUV = an.y > 0.7 ? gP.xz : vec2(dot(gP.xz, normalize(vec2(-wN.z, wN.x) + 1e-5)), gP.y);
    #ifdef G_LOCAL
    wUV = mUV;
    #endif
    vec3 gr = gWear(wUV * 0.83 + 0.37, 0.0);
    vec3 we = gWear(wUV * vec2(0.21, 0.16), 1.0);
    vec3 nz = gWear(wUV * 0.047 + 0.11, 2.0);
    float broad = nz.r;
    float neglect = uWear.x, inside = uWear.y, on = uOn.z;
    float up = smoothstep(0.5, 0.9, wN.y), wall = 1.0 - smoothstep(0.3, 0.7, an.y);
    float cav = (1.0 - sAO) * gUG.y; float crest = gUC.y > 0.5 ? sH : g_hm.b;
    float occ = g_hasE ? vSurf.z : 0.0;
    gAO *= 1.0 - occ;
    bool masonry = isK(1.0) || isK(2.0) || isK(11.0);
    bool outdoorK = masonry || isK(10.0) || isK(12.0) || isK(19.0) || isK(20.0);

    if (outdoorK) diffuseColor.rgb *= mix(1.0, 0.72 + 0.56 * broad, 0.8 * (1.0 - inside * 0.6) * on);

    // imperfections: smudges dull polish, scratches catch light, dust settles on top
    float imp = gUB.x * on;
    float scr = gr.g * near * smoothstep(0.35, 0.7, we.g);
    sRough += ((gr.r - 0.5) * 0.24 + scr * 0.16) * imp * (1.2 - sRough * 0.6);
    diffuseColor.rgb *= 1.0 + (gr.r - 0.5) * 0.12 * imp;
    sMap += scr * vec2(0.08, -0.08) * imp * (1.0 - smoothstep(0.4, 0.7, sRough));
    float dust = up * imp * smoothstep(0.45, 0.9, gr.r * 0.6 + we.b * 0.5) * (0.2 + 0.5 * neglect) * (0.25 + inside * 0.75);
    if (isK(7.0) || isK(10.0)) dust *= 0.3;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.28, 0.25), dust * 0.3); sRough = mix(sRough, 0.9, dust * 0.6); sMetal *= 1.0 - dust * 0.5;

    // weathering: soot and rain run down walls, dirt gathers at their foot and in hollows
    float wx = gUB.y * (0.35 + neglect) * mix(1.0, 0.55, inside) * on;
    float hgt = gP.y - uWear.z;
    float streak = smoothstep(0.45, 0.85, we.r) * wall * wx * (1.0 - inside * 0.75) * smoothstep(0.3, 0.6, broad + 0.1);
    diffuseColor.rgb *= 1.0 - 0.32 * streak; sRough += 0.1 * streak;
    float foot = (1.0 - smoothstep(0.0, 0.25 + we.g * 0.7, hgt)) * step(-0.5, hgt) * wall;
    float blot = smoothstep(0.55, 0.85, we.g * 0.7 + nz.g * 0.4) * wx;
    float grime = saturate((occ * 1.1 + cav * 0.8) * wx * (0.4 + we.g * 0.8) + foot * wx * 0.6 + blot * 0.35);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.56, 0.46), grime * 0.65); sRough = mix(sRough, 0.95, grime * 0.4);
    if (isK(3.0) || isK(2.0)) { // nicotine and damp on old walls
      float st = smoothstep(0.5, 0.8, nz.b * 0.6 + we.g * 0.5) * wx;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.75, 0.6), saturate(st * 0.6));
    }
    if (masonry) { float soot = smoothstep(0.45, 0.8, nz.g) * wx * (1.0 - inside);
      diffuseColor.rgb *= 1.0 - 0.3 * soot; }
    if (gUF.y > 0.0) { float rust = smoothstep(0.62, 0.8, gr.b * 0.6 + we.g * 0.4 + (neglect - 0.4) * 0.4 + grime * 0.3) * (1.0 - inside * 0.8) * gUF.y * on * 0.8;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.055, 0.02) * (0.6 + we.b), rust); sRough = mix(sRough, 0.85, rust); sMetal *= 1.0 - rust; }
    if (isK(14.0)) { float tarnish = saturate(cav * 2.0 + occ * 1.5 + (gr.r - 0.55) + (we.g - 0.5) * 0.6) * 0.7 * gUB.y * 2.0 * on;
      diffuseColor.rgb *= 1.0 - saturate(tarnish) * 0.55; sRough += tarnish * 0.25; }
    if (isK(22.0)) { float road = saturate(occ * 1.8 + (1.0 - smoothstep(0.2, 0.7, hgt)) * 0.6 + (we.g - 0.5) * 0.5) * 0.5 * (1.0 - up) * on;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.1, 0.08), road * 0.5); sRough = mix(sRough, 0.8, road); sCoat = 1.0 - road; }
    if (isK(18.0)) sRough += smoothstep(0.5, 0.9, we.r) * 0.08 * wx;
    if (isK(10.0)) { float tar = smoothstep(0.6, 0.8, nz.b * 0.7 + we.g * 0.4) * on; diffuseColor.rgb *= 1.0 - 0.2 * tar; sRough -= 0.06 * tar; }

    // exposed edges: chipped, rubbed or polished, and slightly rounded
    float aa = max(length(g_gx / g_gs) + length(g_gy / g_gs), 1e-4);
    if (g_hasE) {
      vec4 e = g_round_ ? vec4(1000.0, 1000.0, max(g_E4.zw - vec2(-g_offM.y, g_offM.y), 0.0)) : max(g_E4 - vec4(-g_offM.x, g_offM.x, -g_offM.y, g_offM.y), 0.0);
      float ed = min(min(e.x, e.y), min(e.z, e.w));
      if (ed < 0.25) {
        float ext = g_round_ ? min(-g_E4.x * 2.0, g_E4.z + g_E4.w) : min(g_E4.x + g_E4.y, g_E4.z + g_E4.w);
        if (ext > 500.0) ext = 0.3;
        float wdt = clamp(ext * 0.08, 0.003, masonry ? 0.045 : 0.016) * (0.6 + 0.6 * gUB.z);
        float chip = ${rich ? 'textureGrad(tWear, vec3(mUV * 2.3, 0.0), g_gx / g_gs * 2.3, g_gy / g_gs * 2.3).b' : 'gr.b'};
        float w = saturate(gUB.z) * on * smoothstep(0.0, 0.3, (1.0 - ed / (wdt * (0.6 + neglect))) - (1.0 - chip) * 1.1 + (crest - 0.5) * 0.3);
        w *= 0.5 + 0.5 * saturate(neglect * 1.5);
        float wk = gUB.w;
        if (wk < 0.5) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.025, w * 0.7); sRough = mix(sRough, min(1.0, sRough + 0.15), w); }
        else if (wk < 1.5) { diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.6 + 0.02, vec3(0.24, 0.15, 0.08), 0.55) * (0.8 + 0.4 * chip), w * 0.75); sRough = mix(sRough, 0.7, w); sCoat *= 1.0 - w; }
        else if (wk < 2.5) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.5, 0.49), w * 0.85); sMetal = mix(sMetal, 1.0, w); sRough = mix(sRough, 0.35, w); sCoat *= 1.0 - w; }
        else if (wk < 3.5) { diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.3, vec3(1.0)), w); sRough = mix(sRough, 0.15, w); }
        else if (wk < 4.5) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + 0.03, w * 0.5); }
        else { diffuseColor.rgb = mix(diffuseColor.rgb, gWorn * (0.75 + 0.5 * chip), w * 0.9); sRough = mix(sRough, 0.8, w); sCoat *= 1.0 - w; }
        if (!g_round_ && gUG.w > 0.0) {
          float bw = clamp(ext * 0.08, 0.002, gUG.w * 1.5);
          vec4 b = 1.0 - smoothstep(vec4(0.0), vec4(bw), e);
          sBevel = (sT * (b.y - b.x) + sB * (b.w - b.z)) * 0.9 * saturate(bw * 2.0 / aa);
        }
      }
    }
    // paint chips away from the body of a surface too, where neglect is heavy
    if ((gUB.w > 4.5 || (gUB.w > 1.5 && gUB.w < 2.5 && isK(15.0))) && gUB.z > 0.0) {
      float c = smoothstep(0.86, 0.9, gr.b * 0.75 + we.g * 0.3 + (gUB.z * (0.5 + neglect) - 1.0) * 0.12) * on * near;
      vec3 under = gUB.w > 4.5 ? gWorn : vec3(0.2, 0.19, 0.18);
      diffuseColor.rgb = mix(diffuseColor.rgb, under * (0.7 + 0.5 * we.b), c * 0.8); sRough = mix(sRough, 0.75, c);
      if (gUB.w < 4.5) sMetal = mix(sMetal, 0.8, c);
    }
    if (gUE.z > 0.0 && !g_round_) { // joints between panels
      vec2 ext = vec2(g_E4.x + g_E4.y, g_E4.z + g_E4.w);
      bool fitted = g_hasE && ext.x < 400.0 && ext.y < 400.0;
      if (!fitted || (ext.x > gUE.x * 1.3 || ext.y > gUE.y * 1.3)) {
        vec2 cnt = fitted ? max(floor(ext / gUE.xy + 0.5), 1.0) : vec2(1e4);
        vec2 cell = fitted ? ext / cnt : gUE.xy;
        vec2 q = ((fitted ? vec2(g_E4.x, g_E4.z) : g_m0) + g_offM) / cell;
        if (isK(1.0)) q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 f = (fract(q + 0.5) - 0.5) * cell;
        vec2 inner = fitted ? step(0.5, q) * step(q, cnt - 0.5) : vec2(1.0);
        if (isK(1.0) && fitted) inner.x = step(0.02, g_E4.x) * step(0.02, g_E4.y);
        float sw = gUE.z;
        vec2 g = (1.0 - smoothstep(vec2(sw), vec2(sw + aa), abs(f))) * inner * saturate(sw * 3.0 / aa + 0.3);
        vec2 lip = (1.0 - smoothstep(vec2(sw), vec2(sw * 3.0 + aa), abs(f))) * inner * saturate(sw * 4.0 / aa);
        float seam = max(g.x, g.y) * (isK(1.0) ? 0.6 : 1.0);
        diffuseColor.rgb *= 1.0 - 0.6 * seam; sAO *= 1.0 - 0.6 * seam; sRough = mix(sRough, 0.9, seam);
        sBevel -= (sT * sign(f.x) * lip.x + sB * sign(f.y) * lip.y) * 0.7;
        float id = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= 0.94 + 0.12 * id; sRough += (id - 0.5) * 0.06;
      }
    }

    // rain
    float wet = gUF.x >= 0.0 ? gUF.x : uWet;
    if (wet > 0.0) {
      if (gUE.w > 0.0 && up > 0.0) {
        vec3 pn = gWear(gP.xz * 0.07 + 0.3, 2.0);
        float lvl = pn.g * 0.6 + pn.r * 0.4 + (we.g - 0.5) * 0.16 + (0.6 - sH) * 0.1 * gUG.y;
        float thr = mix(0.78, 0.52, wet * gUE.w);
        sPud = smoothstep(thr, thr + 0.05, lvl) * up * saturate(wet * 2.0);
        float damp = smoothstep(thr - 0.15, thr, lvl) * up;
        float w = max(sPud, wet * up * (0.65 + 0.35 * damp));
        diffuseColor.rgb *= 1.0 - gUD.w * w * (1.0 - sMetal);
        float film = clamp(0.3 + 0.14 * we.g + (sRough - gUI.x) * 0.6 - damp * 0.08, 0.18, 0.6);
        sRough = mix(sRough, min(sRough, film), w * 0.85);
        sRough = mix(sRough, 0.06, sPud);
        sMap *= 1.0 - max(sPud, w * 0.5);
        gWetK = max(sPud * 0.6, w * 0.8) * (1.0 - sPud * 0.3);
        ${rich ? `if (uRain > 0.0 && sPud > 0.05 && sDist < 25.0) { // drops ring the puddles
          vec2 acc = vec2(0.0);
          for (int i = 0; i < 2; i++) {
            vec2 p = gP.xz * (3.0 + float(i) * 1.7) + float(i) * 3.1; vec2 id = floor(p); vec2 f = fract(p) - 0.5;
            float h = fract(sin(dot(id, vec2(41.3, 289.1))) * 43758.5); float t = fract(uTime * 1.3 + h);
            vec2 o = f - (vec2(h, fract(h * 7.1)) - 0.5) * 0.4; float r = length(o);
            float ring = sin((r - t * 0.45) * 60.0) * (1.0 - smoothstep(0.0, 0.08, abs(r - t * 0.45))) * (1.0 - t);
            acc += o / max(r, 1e-3) * ring;
          }
          sBevel += mat3(viewMatrix) * vec3(acc.x, 0.0, acc.y) * 0.12 * uRain * sPud;
        }` : ''}
      } else {
        float w = wet * (0.4 + 0.5 * up) * (0.7 + 0.6 * we.r * wall + 0.3 * (1.0 - wall));
        w = saturate(w) * step(-0.5, wN.y + 0.2);
        diffuseColor.rgb *= 1.0 - gUD.w * w * (1.0 - sMetal);
        sRough = mix(sRough, min(sRough, 0.22 + 0.2 * gr.r), w * 0.75);
      }
    }
    float lmax = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    if (lmax > 0.75 && sMetal < 0.5) diffuseColor.rgb *= (0.75 + 0.2 * (1.0 - exp(-(lmax - 0.75) / 0.2))) / lmax;
  }`;
}
