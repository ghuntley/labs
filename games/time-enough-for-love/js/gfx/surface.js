// Shader pieces shared by every solid surface: silhouette parallax occlusion mapping,
// rounded and worn edges, imperfections, decals, weathering, bounce, rim and scattered light.

// Depth of the relief in metres for each scanned surface.
export const DEPTH = {
  brick: 0.02, old: 0.05, blocks: 0.03, ashlar: 0.025, rubble: 0.05, pale: 0.025, cobble: 0.035, flag: 0.02, paving: 0.015, tiles: 0.006,
  stone: 0.08, rock: 0.08, cliff: 0.25, cragface: 0.6, scree: 0.06, gravel: 0.03, cracked: 0.03, mud: 0.04, sand: 0.025, dirt: 0.025, forest: 0.03,
  turf: 0.025, grass: 0.025, stubble: 0.025, snow: 0.04, drift: 0.04, trodden: 0.035,
  bark: 0.03, roof: 0.05, slate: 0.02, iron: 0.025, ribbed: 0.03, planks: 0.012, timber: 0.008, raw: 0.01, boards: 0.006, deck: 0.01, panel: 0.015, wood: 0.002,
  adobe: 0.012, plaster: 0.002, concrete: 0.005, floor: 0.003, metal: 0.006, rust: 0.004, marble: 0.001,
  wool: 0.003, cloth: 0.004, leather: 0.002, carpet: 0.004,
};
// How each surface ages: 0 stone, 1 wood, 2 metal, 3 cloth and soft things, 4 wild.
export function family(n) {
  if (/^(planks|timber|raw|boards|deck|panel|wood)$/.test(n)) return 1;
  if (/^(metal|iron|rust|steel|chrome|hull)$/.test(n)) return 2;
  if (/^(wool|cloth|leather|carpet|sail|banner|tent|fur|skin)$/.test(n)) return 3;
  if (/^(bark|stone|rock|cliff|cragface|turf|grass|stubble|mud|sand|dirt|forest|scree|gravel|snow|drift|trodden|cracked)/.test(n)) return 4;
  return 0;
}

// Steps along the ray and how far from the eye relief is traced, per quality level.
export const POM = [null, { min: 4, max: 8, range: 12, shadow: 0 }, { min: 6, max: 14, range: 22, shadow: 0 }, { min: 8, max: 24, range: 34, shadow: 8 }, { min: 12, max: 32, range: 46, shadow: 12 }];

export const pomHead = q => `
#define POM_MIN ${q.min}.
#define POM_MAX ${q.max}.
#define POM_RANGE ${q.range}.
uniform float uRelief; // share of that range still traced after quality drops mid-scene
${q.shadow ? `#define POM_SHADOW ${q.shadow}` : ''}
float pomJitter(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
// Marches a ray through a height field lying under a surface.
// R: ray direction. N: surface normal. gu, gv: change of uv per metre. D: depth in metres.
// k: curvature (1/m). off: how far the hit lies along the surface, in metres. Returns the depth reached, 0..1.
// escaped is set when the ray leaves through the top of a curved shell without touching anything.
float pomMarch(sampler2D tH, vec2 uv, vec2 gx, vec2 gy, vec3 R, vec3 N, vec3 gu, vec3 gv, float D, float k, out vec3 off, out bool escaped){
  off = vec3(0.); escaped = false;
  float c = -dot(R, N);
  vec3 T = R + N * c; float s = length(T);
  c = max(c, .02);
  T /= max(s, 1e-4);
  float slope = c / max(s, 1e-3);
  float run = D / slope; // tangential distance to reach the floor of a flat shell
  bool curved = false;
  if (k > .05) {
    slope = max(slope, .05);
    float disc = slope * slope - 2. * k * D;
    if (disc < 0.) { run = 2. * slope / k; curved = true; }
    else run = (slope - sqrt(disc)) / k;
    if (run > D * 8.) { run = D * 8.; curved = false; }
  } else { run = min(run, D * 5.); k = 0.; }
  float steps = floor(mix(POM_MAX, POM_MIN, clamp(c, 0., 1.)));
  vec2 dir = vec2(dot(gu, T), dot(gv, T));
  float prevT = 0., prevGap = 1. - textureGrad(tH, uv, gx, gy).r, hitT = run, hitD = 1.;
  bool hit = false;
  float j = pomJitter() * .4;
  for (int i = 1; i <= int(POM_MAX); i++) {
    if (float(i) > steps) break;
    float t = run * (float(i) - (float(i) < steps ? j : 0.)) / steps;
    float d = k > 0. ? (t * slope - .5 * k * t * t) / D : t / run;
    float gap = (1. - textureGrad(tH, uv + dir * t, gx, gy).r) - d;
    if (gap <= 0.) {
      float w = clamp(prevGap / max(prevGap - gap, 1e-4), 0., 1.);
      hitT = mix(prevT, t, w);
      hitD = k > 0. ? (hitT * slope - .5 * k * hitT * hitT) / D : hitT / run;
      hit = true; break;
    }
    prevT = t; prevGap = gap;
  }
  if (!hit && curved) escaped = true;
  off = T * hitT;
  return clamp(hitD, 0., 1.);
}
#ifdef POM_SHADOW
// Soft shadow the relief casts on itself.
float pomShadow(sampler2D tH, vec2 uv, vec2 gx, vec2 gy, float d, vec3 L, vec3 N, vec3 gu, vec3 gv, float D){
  float c = dot(L, N);
  if (c <= .02 || d < .03) return 1.;
  vec3 T = L - N * c;
  vec2 dir = vec2(dot(gu, T), dot(gv, T)) * (D / max(c, .2));
  float occ = 0.;
  for (int i = 1; i <= POM_SHADOW; i++) {
    float f = float(i) / float(POM_SHADOW) * d;
    float h = 1. - textureGrad(tH, uv + dir * f, gx, gy).r;
    occ = max(occ, ((d - f) - h) * (1. - f / max(d, 1e-3) * .6));
  }
  return 1. - smoothstep(0., .3, occ) * .6;
}
#endif
`;

// Decals scattered over large surfaces, one candidate per cell, read from the 4 x 4 atlas.
export const DECAL_HEAD = `
uniform sampler2D tDecal;
float dHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// p in metres. pick: four atlas cells to choose among. upright keeps decals the right way up.
vec4 decalAt(vec2 p, vec2 px, vec2 py, float size, float share, vec4 pick, bool upright, float seed){
  vec2 g = p / size, id = floor(g);
  float h = dHash(id + seed);
  if (h > share) return vec4(0.);
  float h2 = dHash(id + seed + 17.3), h3 = dHash(id + seed + 41.7), h4 = dHash(id + seed + 73.1);
  float cell = h2 < .25 ? pick.x : h2 < .5 ? pick.y : h2 < .75 ? pick.z : pick.w;
  float sc = mix(.55, .85, h3);
  vec2 q = (fract(g) - .5 - (vec2(h4, fract(h4 * 7.7)) - .5) * (1. - sc)) / sc;
  float a = upright ? 0. : h4 * 6.283;
  mat2 rot = mat2(cos(a), sin(a), -sin(a), cos(a));
  q = rot * q;
  if (upright && h3 > .5) q.x = -q.x;
  if (max(abs(q.x), abs(q.y)) > .49) return vec4(0.);
  vec2 o = vec2(mod(cell, 4.), 3. - floor(cell / 4.));
  float k = .25 / (size * sc);
  return textureGrad(tDecal, (o + q + .5) * .25, rot * px * k, rot * py * k);
}
`;

// Per-vertex edge distances and curvature from js/relief.js.
export const SHELL_V = 'attribute vec4 aEdge; attribute vec4 aShell; varying vec4 vEdge; varying vec4 vShell; varying vec2 vSurfUv;';
export const SHELL_VB = `
{ float sc = max(length(modelMatrix[0].xyz), 1e-3);
  #ifdef USE_INSTANCING
  sc *= max(length(instanceMatrix[0].xyz), 1e-3);
  #endif
  vEdge = aEdge * sc; vShell = vec4(aShell.x / sc, aShell.y * sc, aShell.z, aShell.w * sc); vSurfUv = uv; }`;

export const SHELL_F = `
varying vec4 vEdge; varying vec4 vShell; varying vec2 vSurfUv;
uniform vec4 uSurf; // relief depth, family, wear, bevel width (negative: also scratches)
uniform vec4 uSeam; // panel size u, v, strength, cavity strength
`;

// Set up the surface frame before anything is sampled.
export const FRAME = `
vec3 sR = vW - cameraPosition; float sDist = length(sR); sR /= sDist;
vec3 sN = normalize(vWN);
vec3 sdx = dFdx(vW), sdy = dFdy(vW);
vec2 uv0 = vSurfUv, gx = dFdx(uv0), gy = dFdy(uv0);
vec3 sG = cross(sdx, sdy); sG = dot(sG, sG) > 1e-20 ? normalize(sG) : sN; if (dot(sG, sN) < 0.) sG = -sG;
vec3 sp1 = cross(sdy, sG), sp2 = cross(sG, sdx);
float sdet = dot(sdx, sp1); sdet = abs(sdet) < 1e-16 ? 1e-16 : sdet;
vec3 gu = (sp1 * gx.x + sp2 * gy.x) / sdet, gv = (sp1 * gx.y + sp2 * gy.y) / sdet;
vec3 tu = gu / max(length(gu), 1e-6), tv = gv / max(length(gv), 1e-6);
vec2 suv = uv0; float sDepth = 0., sCav = 1., sShadow = 1., sPom = 0.;
vec3 sOff = vec3(0.);
vec4 sE = vEdge;
float sMode = floor(vShell.z + .5);
float sNear = 1. - smoothstep(18., 40., sDist);
float sPx = length(sdx) + length(sdy);
`;

export const MARCH = `
{
  float D = min(uSurf.x, vShell.y);
  float reach = POM_RANGE * uRelief;
  sPom = (1. - smoothstep(reach * .6, reach + .01, sDist)) * step(.0015, D) * step(.01, uRelief);
  if (sPom > .01) {
    bool esc;
    bool round_ = vShell.x > .05;
    vec3 n0 = round_ ? sN : sG;
    sDepth = pomMarch(tH, uv0, gx, gy, sR, n0, gu, gv, D * sPom, vShell.x, sOff, esc);
    bool carve = mod(sMode, 2.) > .5 && sPom > .5;
    // only the rim of a rounded body is cut away
    if (esc && carve && -dot(sR, sN) < .4) discard;
    vec2 mv = vec2(dot(sOff, tu), dot(sOff, tv));
    sE = vEdge + vec4(mv, -mv);
    if (carve && min(min(sE.x, sE.y), min(sE.z, sE.w)) < 0.) discard;
    suv = uv0 + vec2(dot(gu, sOff), dot(gv, sOff));
    sCav = mix(1., textureGrad(tH, suv, gx, gy).g, sPom * uSeam.w);
    #ifdef POM_SHADOW
    if (uSunW.w > 0.) sShadow = mix(1., pomShadow(tH, suv, gx, gy, sDepth, uSunW.xyz, n0, gu, gv, D * sPom), sPom * uSeam.w);
    #endif
  }
}
`;

// Wear, grime, smudges, scratches, seams and decals, laid over the base colour.
export const AGE = `
float fam = uSurf.y;
float eDist = min(min(sE.x, sE.y), min(sE.z, sE.w));
vec3 sW = vW + sOff;
bool sFlat = abs(sN.y) > .7, sSide = abs(sN.x) > abs(sN.z);
vec2 sp = sFlat ? sW.xz : sSide ? sW.zy : sW.xy;
vec3 imp = texture2D(uNoise, sp * .9).rgb;
float fine = texture2D(uNoise, sp * 4.3).b;
float wear = 0., seam = 0., grime = 0., smudge = smoothstep(.45, .75, imp.g), scratch = 0., mark = 0.;
vec2 seamTilt = vec2(0.);
bool isMetal_ = fam > 1.5 && fam < 2.5, isWood = fam > .5 && fam < 1.5;
if (sNear > 0.) {
  // chipped and rubbed corners
  float ww = .008 + .022 * uSurf.z;
  wear = (1. - smoothstep(0., ww * (.4 + 1.2 * fine), eDist + (imp.b - .5) * ww)) * uSurf.z * sNear;
  if (isMetal_ || uSurf.w < 0.) {
    vec2 q = mat2(.8, .6, -.6, .8) * sp;
    scratch = smoothstep(.8, .95, texture2D(uNoise, q * vec2(.4, 9.)).b) * smoothstep(.45, .65, imp.r) * sNear;
  }
  if (uSeam.z > 0. && sMode > 1.5) {
    vec2 pc = suv / uSeam.xy; pc.x += floor(pc.y) * .5;
    vec2 f = fract(pc), e = (.5 - abs(f - .5)) * uSeam.xy;
    float px = max(length(gx), length(gy)), ed = min(e.x, e.y);
    seam = (1. - smoothstep(.003, .007 + px, ed)) * uSeam.z * sNear * step(.03, eDist);
    seamTilt = (1. - smoothstep(vec2(0.), vec2(.012 + px), e)) * sign(f - .5) * uSeam.z * sNear;
    diffuseColor.rgb *= 1. + (fract(sin(dot(floor(pc), vec2(12.9, 78.2))) * 437.5) - .5) * .08 * uSeam.z;
  }
  #ifdef DECALS
  if (sMode > 1.5 && uAge > 0.) {
    vec2 dx_ = sFlat ? sdx.xz : sSide ? sdx.zy : sdx.xy, dy_ = sFlat ? sdy.xz : sSide ? sdy.zy : sdy.xy;
    vec4 pick = sFlat ? (isWood ? vec4(5., 1., 5., 1.) : isMetal_ ? vec4(5., 4., 5., 1.) : vec4(0., 1., 5., 0.))
                      : (isWood ? vec4(2., 5., 2., 1.) : isMetal_ ? vec4(2., 2., 5., 2.) : vec4(0., 2., 1., 0.));
    #ifdef OUTDOORS
    vec4 dc = decalAt(sp, dx_, dy_, 3.2, .5 * uAge, pick, !sFlat, 3.);
    #else
    vec4 dc = decalAt(sp, dx_, dy_, 2.6, .45 * uAge, pick, !sFlat, 3.);
    #endif
    mark = dc.a * sNear * step(-.5, sN.y) * smoothstep(.0, .15, eDist) * min(uAge, 1.);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.42, .38, .33), mark * (sFlat ? .5 : .7));
    #ifdef OUTDOORS
    if (uMoss > 0. && fam < .5) {
      float ms = decalAt(sp + 11., dx_, dy_, 2.4, .5 * uMoss, vec4(8.), false, 9.).a * sNear * (sFlat ? 1. : 1. - smoothstep(.5, 2.5, vShell.w));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.06, .09, .025) * (.6 + .8 * fine), ms * .7);
    }
    #endif
  }
  #endif
}
#ifdef OUTDOORS
{
  // rain streaks down walls, splash and soil at the foot, dust and moss on top
  float wall = 1. - smoothstep(.5, .8, abs(sN.y));
  float streak = smoothstep(.55, .85, texture2D(uNoise, vec2((vW.x + vW.z) * .35, vW.y * .04)).g) * wall;
  float foot = (1. - smoothstep(0., .4 + imp.r * .8, vShell.w)) * wall;
  grime = clamp(streak * .35 + foot * .6, 0., 1.) * (fam > 3.5 ? .3 : 1.) * uAge;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.66, .62, .56), grime * .8);
  float top = smoothstep(.6, .95, sN.y) * smoothstep(.4, .7, imp.r) * uAge;
  if (fam < 2.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.25, .2, .14), top * .12);
  if (uMoss > 0. && (fam < .5 || fam > 3.5)) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .1, .03), smoothstep(.55, .8, texture2D(uNoise, sp * .21).r) * smoothstep(-.2, .8, sN.y) * .45 * uMoss);
  if (isWood) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * 1.1, .25 * uAge * imp.r);
  if (isMetal_) { float ox = smoothstep(.6, .85, imp.r * .6 + fine * .4) * .5 * uAge; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .09, .04), ox * .5); grime = max(grime, ox); }
}
#else
  grime = (smoothstep(.55, .85, imp.r) * .2 + (1. - smoothstep(0., .25 + imp.r * .3, vShell.w)) * (sFlat ? 0. : .35)) * uAge;
  diffuseColor.rgb *= 1. - grime * .35;
#endif
{
  vec3 base = diffuseColor.rgb;
  vec3 worn = fam < .5 ? base * 1.3 + .02 : isWood ? mix(base, vec3(.4, .27, .16), .5) : isMetal_ ? vec3(.55, .55, .56) : base * 1.25;
  diffuseColor.rgb = mix(base, worn, wear * .65);
  diffuseColor.rgb = mix(diffuseColor.rgb, isMetal_ ? vec3(.5) : base * 1.35, scratch * .3);
  diffuseColor.rgb *= (1. - seam * .55) * mix(1., sCav, .5);
}
`;

export const AGE_R = `
roughnessFactor += (smudge - .2) * .14 * (.4 + roughnessFactor) + (fine - .5) * .1 * sNear + grime * .15 + seam * .2 + mark * .1;
roughnessFactor = mix(roughnessFactor, isMetal_ ? .3 : isWood ? .55 : roughnessFactor + .1, wear * .8);
roughnessFactor -= scratch * .15;
`;
export const AGE_M = 'if (isMetal_) metalnessFactor = mix(metalnessFactor * (1. - grime * .5), 1., wear * .8);';

// Fine surface relief for painted and bare metal parts that carry no scan of their own.
export const MICRO = `
#ifdef MICRO
{ vec2 mq = sp * 2.7; float e = .01;
  float m0 = texture2D(uNoise, mq).b;
  vec2 md = vec2(texture2D(uNoise, mq + vec2(e, 0.)).b - m0, texture2D(uNoise, mq + vec2(0., e)).b - m0) * MICRO * sNear;
  vec3 mt = sFlat ? vec3(md.x, 0., md.y) : sSide ? vec3(0., md.y, md.x) : vec3(md.x, md.y, 0.);
  normal = normalize(normal - (viewMatrix * vec4(mt, 0.)).xyz); }
#endif
`;

// Micro-bevel: bend the normal over the last few millimetres before a corner or a seam.
export const BEVEL = `
if (sNear > 0.) {
  vec3 tilt = tu * seamTilt.x + tv * seamTilt.y;
  if (eDist < .05) {
    float bw = min(max(abs(uSurf.w), sPx), .05);
    vec4 b = 1. - smoothstep(vec4(0.), vec4(bw), max(sE, 0.));
    tilt += (tu * (b.z - b.x) + tv * (b.w - b.y)) * sNear;
  }
  normal = normalize(normal + (viewMatrix * vec4(tilt, 0.)).xyz * .9);
}
`;

// Light that the direct term misses: bounce off the ground, a rim from behind, and light through thin stuff.
export const FILL = `
{
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  vec3 vd = normalize(vViewPosition);
  reflectedLight.directDiffuse *= sShadow; reflectedLight.directSpecular *= sShadow;
  reflectedLight.indirectDiffuse *= sCav; reflectedLight.indirectSpecular *= sCav;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * saturate(.5 - wn.y * .5) * vAO;
  float rim = pow(1. - saturate(dot(normal, vd)), 4.);
  reflectedLight.indirectSpecular += uRimL * rim * saturate(.4 + wn.y * .6 + .5 * dot(wn, uSunW.xyz)) * vAO * (.3 + .7 * (1. - roughnessFactor * .6));
  #ifdef SSS
  float back = pow(saturate(dot(-vd, uSunV)), 4.);
  float nl = dot(normal, uSunV);
  float wrapL = saturate((nl + .5) / 1.5) - saturate(nl);
  reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * SSS * (back * .35 + max(wrapL, 0.) * .5) * vAO;
  #endif
}
`;
