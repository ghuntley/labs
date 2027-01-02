// The finish of clothing and hand props: fabric detail laid out in metres, everyday imperfections,
// weathering and edge wear. C_FIN sets the cost: 0 plain, 1 light, 2 full.
import { TUNING as T } from './tuning.js';

const f = v => (+v).toFixed(3);
export const FAB_SLOTS = 24; // one per fabric detail layer

/** Finish level for a quality tier. Phones on `medium` take the lighter path. */
export function finishLevel(detail, handheld = false) {
  if (detail < 1) return 0;
  if (detail === 1) return 1;
  return detail === 2 && handheld ? 1 : 2;
}

// Shared by clothing and props. tMarks: r smudges, g scratches, b creases, a grime.
export const MARKS_PARS = /* glsl */`
#if C_FIN > 0
uniform highp sampler2DArray tMarks;
vec4 cMarks(vec2 uv){ return texture(tMarks, vec3(uv, 0.0)); }
// Marks laid over a surface without usable UVs: a slanted projection that never stretches flat.
vec2 cFlat(vec3 p){ return vec2(p.x + p.z * 0.71, p.y + p.z * 0.43 - p.x * 0.29); }
#endif
`;

export const WEAR_VPARS = `attribute vec4 aCol; attribute vec4 aMat; attribute vec4 aTex; attribute vec4 aCol2; attribute vec4 aFin;
attribute vec4 aPat; attribute vec4 aCol3;
varying vec4 vCol; varying vec4 vMat; varying vec4 vTex; varying vec4 vCol2; varying vec4 vFin; varying vec4 vPat; varying vec4 vCol3;`;
export const WEAR_VMAIN = `vPat = aPat; vCol3 = vec4(pow(aCol3.rgb, vec3(2.2)), aCol3.a); vCol = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vMat = aMat; vTex = aTex; vCol2 = vec4(pow(aCol2.rgb, vec3(2.2)), aCol2.a); vFin = aFin;`;

// vTex: map layer, detail layer + 32 * kind, detail tiles per metre, wear. vFin: edge, rub, imperfections, share on an arm.
// uFab[layer]: 1 where the detail map holds height instead of roughness. uArm: left shoulder x, y and the turn that lowers the arm.
export const WEAR_PARS = /* glsl */`
// vPat: colour map layer, pattern tile layer, tiles per metre, turn of the tile. vCol3: third colour, strength of the tile.
varying vec4 vCol; varying vec4 vMat; varying vec4 vTex; varying vec4 vCol2; varying vec4 vFin; varying vec4 vPat; varying vec4 vCol3;
uniform highp sampler2DArray tPat;
vec3 cMapAt(float l){ float ml = floor(l + 0.01), mq = floor((l - ml) * 8.0 + 0.5) - 1.0;
  return vec3(mq < 0.0 ? vCUv : (clamp(vCUv, 0.004, 0.996) + vec2(mod(mq, 2.0), floor(mq / 2.0))) * 0.5, ml); }
uniform highp sampler2DArray tMaps; uniform highp sampler2DArray tDetail;
uniform float uFab[${FAB_SLOTS}];
${MARKS_PARS}
uniform vec4 uArm;
// axes of the three projections: from the side, from above, from the front
vec2 cProj(vec3 p, int a){ return a == 0 ? p.zy : a == 1 ? p.xz : p.xy; }
vec3 cUnproj(vec2 v, int a){ return a == 0 ? vec3(0.0, v.y, v.x) : a == 1 ? vec3(v.x, 0.0, v.y) : vec3(v, 0.0); }
`;

export const WEAR_SURF = /* glsl */`
float ml = floor(vTex.x + 0.01), mq = floor((vTex.x - ml) * 8.0 + 0.5) - 1.0;
vec2 muv = mq < 0.0 ? vCUv : (clamp(vCUv, 0.004, 0.996) + vec2(mod(mq, 2.0), floor(mq / 2.0))) * 0.5;
vec4 mp = texture(tMaps, vec3(muv, ml));
float code = floor(vTex.y + 0.5), kind = floor(code / 32.0), layer = code - kind * 32.0;
float relief = uFab[int(min(layer, ${f(FAB_SLOTS - 1)}))];
// The grain of the cloth is laid out in metres over the bind pose, with the arms turned to hang straight down,
// because the UVs of many garments are stretched.
// Sleeves are cut as separate panels, so the grain changes direction at a seam and does not swirl.
vec3 gp = vRest, gn = cSafe(vRestN, vec3(0.0, 0.0, 1.0));
vec3 rdx = dFdx(gp), rdy = dFdy(gp);
if (vFin.w > 0.5) {
  vec2 sd = vec2(gp.x < 0.0 ? -1.0 : 1.0, 1.0); float tc = cos(uArm.z), ts = sin(uArm.z);
  mat2 R = mat2(tc, ts, -ts, tc);
  gp.xy = (R * (gp.xy * sd - uArm.xy) + uArm.xy) * sd;
  gn.xy = (R * (gn.xy * sd)) * sd; rdx.xy = (R * (rdx.xy * sd)) * sd; rdy.xy = (R * (rdy.xy * sd)) * sd;
}
#if C_FIN > 0
vec3 vdx = dFdx(-vViewPosition), vdy = dFdy(-vViewPosition);
vec3 n0 = cSafe(gl_FrontFacing ? vNormal : -vNormal, vec3(0.0, 0.0, 1.0)), r1 = cross(vdy, n0), r2 = cross(n0, vdx);
float det = dot(vdx, r1); float idet = sign(det) / max(abs(det), 1e-14);
// fade micro detail before it turns to sparkle
float foot = (length(rdx) + length(rdy)) * 0.7 * vTex.z;
float dfade = 1.0 - smoothstep(0.08, 0.5, foot);
// the two projections that face this surface best
vec3 bw = abs(gn); bw *= bw; bw *= bw;
int a0 = bw.x > bw.y ? (bw.x > bw.z ? 0 : 2) : (bw.y > bw.z ? 1 : 2);
vec3 rest = a0 == 0 ? vec3(-1.0, bw.yz) : a0 == 1 ? vec3(bw.x, -1.0, bw.z) : vec3(bw.xy, -1.0);
int a1 = rest.x > rest.y ? (rest.x > rest.z ? 0 : 2) : (rest.y > rest.z ? 1 : 2);
float b0 = max(bw.x, max(bw.y, bw.z)), b1 = max(rest.x, max(rest.y, rest.z));
float w1 = clamp((b1 / max(b0 + b1, 1e-6) - 0.15) / 0.7, 0.0, 0.5);
vec3 gq = gp * vTex.z;
vec2 duv = cProj(gq, a0), ddx = cProj(rdx, a0) * vTex.z, ddy = cProj(rdy, a0) * vTex.z;
vec4 dt = textureGrad(tDetail, vec3(duv, layer), ddx, ddy);
vec3 dg = cUnproj(dt.rg * 2.0 - 1.0, a0);
#if C_FIN < 2
w1 *= step(0.01, dfade); // afar, one projection will do
#endif
if (w1 > 0.0) {
  vec4 d2 = textureGrad(tDetail, vec3(cProj(gq, a1), layer), cProj(rdx, a1) * vTex.z, cProj(rdy, a1) * vTex.z);
  dt = mix(dt, d2, w1); dg = mix(dg, cUnproj(d2.rg * 2.0 - 1.0, a1), w1);
}
#else
vec4 dt = vec4(0.5); float dfade = 0.0;
#endif
float hgt = 0.5;
if (relief > 0.0) { hgt = dt.a; dt.a = 0.5 + (0.5 - hgt) * 0.35; }
float wearK = vTex.w * ${f(T.clothWear)};
float sel = mp.a;
vec3 base = mix(vCol.rgb, vCol2.rgb, sel);
float shade = mp.b * 1.6;
if (vPat.y > 0.5) {
  // a repeating print, cut like cloth: front and back panels, wrapping round the sides
  vec3 an3 = abs(gn); float sideP = smoothstep(0.62, 0.8, an3.x / max(an3.x + an3.z, 1e-3));
  float topP = smoothstep(0.8, 0.95, an3.y);
  mat2 pr = mat2(cos(vPat.w), sin(vPat.w), -sin(vPat.w), cos(vPat.w)) * vPat.z;
  vec4 pt = textureGrad(tPat, vec3(pr * gp.xy, vPat.y), pr * rdx.xy, pr * rdy.xy);
  if (sideP > 0.0) pt = mix(pt, textureGrad(tPat, vec3(pr * (gp.zy + 0.37), vPat.y), pr * rdx.zy, pr * rdy.zy), sideP);
  if (topP > 0.0) pt = mix(pt, textureGrad(tPat, vec3(pr * gp.xz, vPat.y), pr * rdx.xz, pr * rdy.xz), topP);
  float pk = vCol3.a * (1.0 - sel);
  base = mix(base, mix(mix(vCol.rgb, vCol2.rgb, pt.r), vCol3.rgb, pt.g) * (0.5 + pt.b), pk);
}
if (vPat.x > 0.5) {
  vec4 cm = texture(tMaps, cMapAt(vPat.x));
  base = mix(base, pow(cm.rgb, vec3(2.2)) * vCol.rgb, cm.a);
}
vec3 alb = base * shade * mix(1.0, 0.55 + 0.9 * dt.b, 0.4 + 0.6 * dfade);
float rough = vMat.x, metal = vMat.y, sheen = vMat.z, coat = vMat.w;
float coatR = 0.0;
vec2 n1 = mp.rg * 2.0 - 1.0; float n2 = ${f(T.clothDetail)};
float ao = vCol.a * mix(0.55, 1.0, clamp(shade, 0.0, 1.0));
if (relief > 0.0) ao *= mix(1.0, 0.7 + 0.3 * hgt, dfade);
float occ = 1.0 - vCol.a;

#if C_FIN > 0
// Marks share that layout. Two projections, each leaning a little so that no face sees one edge-on.
const vec3 MA = vec3(1.0, 0.0, 0.45), MB = vec3(-0.25, 1.0, 0.3), MC = vec3(0.45, 0.0, 1.0), MD = vec3(0.3, 1.0, -0.25);
vec3 rp = gp + uFxT.z * 0.37;
vec2 m = vec2(dot(rp, MA), dot(rp, MB));
vec2 mu = m * 2.6, mdx = vec2(dot(rdx, MA), dot(rdx, MB)) * 2.6, mdy = vec2(dot(rdy, MA), dot(rdy, MB)) * 2.6;
vec4 mk = textureGrad(tMarks, vec3(mu, 0.0), mdx, mdy);
#if C_FIN > 1
vec3 an = abs(gn);
float sideK = smoothstep(0.55, 0.85, an.x / max(an.x + an.z, 1e-3));
vec2 su = vec2(dot(rp, MC), dot(rp, MD)) * 2.6 + 0.53, sdx = vec2(dot(rdx, MC), dot(rdx, MD)) * 2.6, sdy = vec2(dot(rdy, MC), dot(rdy, MD)) * 2.6;
vec4 ms = sideK > 0.0 ? textureGrad(tMarks, vec3(su, 0.0), sdx, sdy) : mk;
float front0 = mk.b;
mk = mix(mk, ms, sideK);
#endif
if (kind < 5.5) {
  float imp = vFin.z * ${f(T.clothMarks)};
  float isCloth = step(kind, 0.5), isHide = step(0.5, kind) * step(kind, 1.5), isGloss = step(1.5, kind) * step(kind, 2.5);
  float isSilk = step(2.5, kind) * step(kind, 3.5), isHard = step(3.5, kind) * step(kind, 4.5), isMetal = step(4.5, kind);
  float soft = isCloth + isSilk, skin_ = isHide + isGloss, rigid = isHard + isMetal;
  #if C_FIN > 1
  vec4 mk2 = textureGrad(tMarks, vec3(mat2(0.8, 0.6, -0.6, 0.8) * m * 7.3 + 0.31, 0.0), mdx * 2.8, mdy * 2.8);
  #else
  vec4 mk2 = vec4(mk.a, 0.0, 0.0, mk.r);
  #endif
  float fineK = 1.0 - smoothstep(0.004, 0.02, (length(rdx) + length(rdy)) * 2.6);
  float smudge = mk.r - 0.5, scr = max(mk.g, mk2.g * 0.7) * fineK, crease = mk.b;

  // ---- everyday imperfections
  alb *= 1.0 + smudge * imp * (0.10 * soft + 0.14 * isHide + 0.05 * rigid);
  rough += smudge * imp * (0.10 + 0.10 * skin_ + 0.08 * rigid + 0.06 * isSilk);
  rough += (mk2.r - 0.5) * imp * 0.06 * fineK;
  // handling dulls gloss in patches; fine scratches catch the light
  float scuffK = imp * (0.25 + 0.75 * wearK);
  rough += scr * scuffK * (0.25 * isGloss + 0.2 * rigid + 0.12 * isHide);
  coatR += (smudge * 0.10 + scr * 0.2) * imp;
  coat *= 1.0 - 0.25 * imp * smoothstep(0.55, 0.95, mk.r) * isGloss;
  alb += scr * scuffK * (0.012 * isGloss + 0.02 * isHard);
  sheen *= 1.0 + smudge * 0.5 * imp;
  // creases gather where the cloth bends and rubs
  float bend = clamp(0.15 + vFin.y * 1.3, 0.0, 1.0);
  float crK = bend * imp * (0.5 * isCloth + 0.8 * isHide + 0.45 * isGloss + 0.3 * isSilk) * (relief > 0.0 ? 0.4 : 1.0), cr = crease * crK;
  #if C_FIN > 1
  if (crK > 0.05 && fineK > 0.0) {
    bool sd = sideK > 0.5; vec2 cu = sd ? su : mu, cx = sd ? sdx : mdx, cy = sd ? sdy : mdy;
    float o = max(0.006, length(cx));
    vec2 sl = (vec2(textureGrad(tMarks, vec3(cu + vec2(o, 0.0), 0.0), cx, cy).b, textureGrad(tMarks, vec3(cu + vec2(0.0, o), 0.0), cx, cy).b) - (sd ? ms.b : front0)) / o;
    vec3 g3 = (sd ? MC * sl.x + MD * sl.y : MA * sl.x + MB * sl.y) * 2.6;
    vec3 gv = (dot(g3, rdx) * r1 + dot(g3, rdy) * r2) * idet * 0.0025 * crK * fineK;
    cBump -= gv / max(1.0, length(gv) * 3.0); // folds sink in
  }
  #endif
  alb *= 1.0 - cr * 0.08 * (isCloth + isHide);
  rough += cr * 0.06 * skin_;

  // ---- weathering
  if (wearK > 0.01) {
    float hN = vRest.y / uFxT.y;
    float grime = mk.a * 0.7 + mk2.a * 0.3;
    float heavy = smoothstep(0.25, 0.8, wearK);
    // soil rises from the ground, settles in hollows and around cuffs and hems
    float low = 1.0 - smoothstep(0.02, 0.32, hN);
    float gather = 0.25 + low * (0.6 - 0.25 * skin_) + occ * 0.8 + vFin.x * 0.25 + vFin.y * 0.2;
    float dirt = smoothstep(0.75 - wearK * 0.55, 1.15 - wearK * 0.45, grime * 0.8 + gather * 0.55) * wearK;
    float lum0 = dot(alb, vec3(0.3, 0.6, 0.1));
    // dark cloth shows dust, pale cloth shows stains
    vec3 soil = mix(alb * vec3(0.6, 0.54, 0.47), vec3(0.05, 0.043, 0.035) + alb * 0.8, (1.0 - smoothstep(0.02, 0.12, lum0)) * (0.5 - 0.2 * skin_));
    alb = mix(alb, soil, dirt * (0.85 - 0.25 * isHide - 0.45 * isGloss));
    rough = mix(rough, max(rough, 0.85 - 0.15 * skin_), dirt * 0.7); coat *= 1.0 - dirt * 0.8; sheen *= 1.0 - dirt * 0.5;
    // broad fading and uneven dye
    alb *= 1.0 + (mk.r - 0.5) * 0.25 * heavy;
    alb = mix(alb, vec3(lum0) * vec3(1.05, 1.0, 0.92), 0.25 * heavy * mk.r * (1.0 - isMetal));

    // ---- edge wear and rubbing
    float brk = (mk2.r - 0.5) * 0.7 + (mk.r - 0.5) * 0.4 + ((dt.b - 0.5) * 0.6 + (hgt - 0.5) * 0.4) * dfade * fineK;
    float edge = smoothstep(0.75 - 0.45 * wearK, 1.05 - 0.35 * wearK, vFin.x + brk * 0.6) * min(1.0, wearK * 1.6);
    float rub = smoothstep(0.8 - 0.5 * wearK, 1.35 - 0.4 * wearK, vFin.y + brk * 0.8 + (shade - 1.0) * 0.8) * min(1.0, wearK * 1.4);
    float worn = max(edge, rub * 0.8);
    // cloth: faded, fuzzy, threadbare
    vec3 faded = mix(alb, vec3(dot(alb, vec3(0.3, 0.6, 0.1))), 0.45) * 1.45 + 0.018;
    alb = mix(alb, faded, worn * 0.75 * soft);
    sheen = mix(sheen, min(1.0, sheen + 0.3), worn * isCloth);
    rough = mix(rough, rough - 0.12, rub * isCloth * 0.6); // rubbed wool turns a little shiny
    n2 *= 1.0 - 0.4 * rub * isCloth;
    // leather: the finish rubs through to paler, rougher hide; handled areas polish
    vec3 raw = alb * vec3(1.8, 1.55, 1.35) + vec3(0.025, 0.017, 0.011);
    float scuffed = clamp(edge + rub * (0.3 + scr * 1.5), 0.0, 1.0);
    alb = mix(alb, raw, scuffed * 0.65 * isHide);
    rough = mix(rough, 0.75, edge * 0.7 * isHide); rough -= rub * (1.0 - edge) * 0.1 * isHide;
    coat *= 1.0 - scuffed * 0.8 * skin_;
    // vinyl and hard shells: grey scuffs
    alb = mix(alb, alb * 1.5 + 0.03, scuffed * 0.5 * (isGloss + isHard));
    rough = mix(rough, 0.6, scuffed * 0.6 * (isGloss + isHard));
    coat *= 1.0 - scuffed * 0.6 * isHard;
    // metal: bright on the edges, tarnished in the hollows
    alb = mix(alb, min(alb * 1.8 + 0.08, vec3(0.9)), edge * 0.7 * isMetal);
    rough -= edge * 0.1 * isMetal;
    alb *= 1.0 - occ * wearK * 0.6 * isMetal;
  }
}
#else
if (wearK > 0.01) {
  float dirt = smoothstep(0.2, 0.8, occ * 1.2 + (1.0 - smoothstep(0.0, 0.3, vRest.y / uFxT.y)) * 0.6) * wearK;
  alb = mix(alb, alb * vec3(0.62, 0.56, 0.48), dirt);
  alb = mix(alb, alb * 1.4 + 0.015, max(vFin.x, vFin.y) * wearK * 0.5);
}
#endif
diffuseColor.rgb = alb;
cAO = ao;
roughnessFactor = clamp(rough + (dt.a - 0.5) * 0.25 * dfade + (0.62 - mp.b) * 0.12, 0.12, 1.0);
roughnessFactor = mix(roughnessFactor, max(roughnessFactor, vCol2.a > 0.99 ? roughnessFactor : vCol2.a), sel);
metalnessFactor = metal * (1.0 - sel);
cN = normalize(vec3(n1, 1.0));
#if C_FIN > 0
// carry the tilt of the grain over into view space; cBump is subtracted from the normal
cBump -= (dot(dg, rdx) * r1 + dot(dg, rdy) * r2) * idet * n2 * 0.7 * dfade * (1.0 - 0.5 * coat);
#endif
cSheen = (base * 2.0 + 0.025) * max(sheen, 0.0); cSheenR = 0.5;
cCoat = max(coat, 0.0) * (1.0 - sel * 0.8); cCoatR = clamp(0.12 + dt.a * 0.1 + (1.0 - dfade) * 0.05 + coatR, 0.06, 0.6);
cSpec = mix(0.8, 1.0, metal);
cSpecMax = mix(0.4, 0.9, smoothstep(0.1, 0.7, coat));
cRefl = max(coat, metal) * 0.8;
`;

// Hand props and glasses frames. vCol.a carries how exposed an edge is (1 on a bevel, 0 on a flat face).
// vCUv.x is the share of wear the model takes. uProp: x wear, y marks per metre.
export const PROP_VPARS = `attribute vec4 aCol; attribute vec4 aMat; varying vec4 vCol; varying vec4 vMat;`;
export const PROP_PARS = `varying vec4 vCol; varying vec4 vMat; uniform vec2 uProp;\n${MARKS_PARS}`;
export const PROP_SURF = /* glsl */`
vec3 alb = vCol.rgb; float rough = vMat.x, metal = vMat.y, coat = vMat.w, edge = vCol.a;
cEmit = vCol.rgb * vMat.z * 4.0; cAO = 1.0;
#ifdef C_GLASS
float gfr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))); diffuseColor.a = 0.18 + 0.6 * gfr * gfr; cRefl = 1.0;
diffuseColor.rgb = alb; roughnessFactor = rough; metalnessFactor = metal; cCoat = coat; cCoatR = 0.05;
#else
#if C_FIN > 0
{
  vec2 pu = cFlat(vRest) * uProp.y;
  vec4 mk = cMarks(pu);
  float fineK = 1.0 - smoothstep(0.01, 0.05, length(fwidth(pu)));
  float k = uProp.x * vCUv.x * ${f(T.propWear)} * step(vMat.z, 0.01);
  float matte = smoothstep(0.6, 0.85, rough); // paper, cloth and food take no scratches
  float smudge = mk.r - 0.5, scr = mk.g * fineK * (1.0 - matte) * smoothstep(0.3, 0.7, mk.a);
  rough += smudge * 0.14 * k + scr * 0.2 * k;
  alb *= 1.0 + smudge * (0.06 + 0.1 * matte) * k;
  // edges are rubbed bright or pale
  float worn = smoothstep(0.4, 1.0, edge * (0.5 + 0.9 * mk.a)) * k * (1.0 - 0.6 * matte);
  vec3 bright = min(alb * 1.6 + 0.1, vec3(0.95));
  vec3 pale = alb * 1.5 + vec3(0.025);
  alb = mix(alb, mix(pale, bright, metal), worn * 0.6);
  alb += scr * 0.015 * k * (1.0 - metal);
  rough = mix(rough, mix(max(rough, 0.5), rough * 0.7, metal), worn * 0.7);
  coat *= 1.0 - 0.6 * worn;
  // a little grime in the duller, handled finish
  alb *= 1.0 - 0.12 * smoothstep(0.6, 0.95, mk.a) * k * (1.0 - edge);
  #if C_FIN > 1
  // relief of scratches and the grain of the surface
  float h = -scr * 0.4 + (mk.b * 0.3 + mk.r * 0.4) * matte;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), n0 = cSafe(vNormal, vec3(0.0, 0.0, 1.0));
  vec3 r1 = cross(sy, n0), r2 = cross(n0, sx); float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  cBump = grad / max(abs(det), 1e-12) * 0.00008 * k * fineK;
  #endif
}
#endif
diffuseColor.rgb = alb; roughnessFactor = clamp(rough, 0.05, 1.0); metalnessFactor = metal; cCoat = coat; cCoatR = 0.05 + max(rough - vMat.x, 0.0);
cRefl = max(vMat.y, vMat.w);
#endif
`;
