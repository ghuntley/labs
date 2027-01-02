// Relief shading shared by every lit surface: parallax occlusion mapping that also carves silhouettes,
// shadows cast inside the relief, imperfections, weathering, edge wear, bounced light and subsurface scattering.
import * as THREE from 'three';

/** Uniforms every lit surface reads. Stage sets them per look and World per place. */
export const env = {
  uAge: { value: new THREE.Vector4(0.5, 0, 0, 0) }, // weathering, moss, wetness, settled dust or snow
  uGrime: { value: new THREE.Color(0.1, 0.085, 0.07) },
  uDust: { value: new THREE.Color(0.3, 0.27, 0.23) },
  uBounce: { value: new THREE.Color(0, 0, 0) }, // light thrown back up off the ground
  uBounceDir: { value: new THREE.Vector3(0, -1, 0) },
  uReach: { value: 1 }, // stretches distances in giant worlds
  uEdgeRim: { value: new THREE.Color(0, 0, 0) }, // faint rim on scenery
};

export const ENV_PARS = 'uniform vec4 uAge; uniform vec3 uGrime, uDust, uBounce, uBounceDir, uEdgeRim; uniform float uReach;';

// Wrapped diffuse past the terminator, plus forward scattering when the light stands behind a thin surface.
const SCATTER = `
float gSSS = 0.0; vec3 gSSSCol = vec3(1.0, 0.5, 0.3); float gShade = 1.0;
vec3 scatter(vec3 col, vec3 L, vec3 N, vec3 V, float nl) {
  float d = dot(N, L), w = saturate((d + 0.55) / 1.55);
  float back = pow(saturate(dot(V, -normalize(L + N * 0.35))), 3.0);
  return (max(w * w - nl, 0.0) * 0.7 + back * 0.6) * gSSS * gSSSCol * col * 0.3183;
}`;
/** Sunlight thrown back off the ground, strongest on faces turned down and toward the sun. */
export const BOUNCE = `{ vec3 bw_ = inverseTransformDirection(geometryNormal, viewMatrix);
  reflectedLight.indirectDiffuse += uBounce * material.diffuseColor * (0.2 + 0.8 * saturate(dot(bw_, uBounceDir) * 0.65 + 0.35)); }`;
const RIM = `{ float fr_ = 1.0 - saturate(dot(nonPerturbedNormal, geometryViewDir)); fr_ *= fr_; fr_ *= fr_;
  vec3 rw_ = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  reflectedLight.indirectDiffuse += uEdgeRim * fr_ * saturate(dot(rw_, uRimDir) * 0.7 + 0.4) * (0.15 + diffuseColor.rgb); }`;

/** Patch the light loop of a MeshStandardMaterial. Bounce goes in before occlusion so that it is occluded too. */
export function lit(fs, { rim = false } = {}) {
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
    `reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  if (gSSS > 0.0) reflectedLight.directDiffuse += scatter(directLight.color, directLight.direction, geometryNormal, geometryViewDir, dotNL) * material.diffuseColor;`);
  const begin = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= gShade;');
  return fs.replace('#include <common>', `#include <common>\n${ENV_PARS}${rim ? '\nuniform vec3 uRimDir;' : ''}`)
    .replace('#include <lights_physical_pars_fragment>', SCATTER + pars)
    .replace('#include <lights_fragment_begin>', begin)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${BOUNCE}${rim ? RIM : ''}`);
}

/**
 * A marcher over HEIGHT(uv) in 0..1. Works in metres on the surface: t is travel along the surface per metre of ray,
 * n the drop per metre, k how fast a curved surface falls away. Returns the distance travelled; hit is false if the ray got through.
 */
export const marcher = (name, HEIGHT, steps) => {
  const refine = steps > 16 ? 4 : steps > 10 ? 2 : 1, sh = steps > 16 ? 8 : 5;
  return `
float ${name}(vec2 uv, vec2 perM, vec2 t, float n, float k, float D, float sMax, float count, out bool hit) {
  float ds = sMax / count, s = 0.0, prev = 0.0, gap0 = (1.0 - ${HEIGHT}(uv)) * D;
  hit = gap0 <= D * 0.002;
  if (hit) return 0.0;
  for (int i = 0; i < ${steps}; i++) {
    if (float(i) >= count) break;
    prev = s; s = min(s + ds, sMax);
    float gap = (1.0 - ${HEIGHT}(uv + t * s * perM)) * D - (n * s - k * s * s);
    if (gap <= 0.0) {
      float a = prev, b = s, ga = gap0, gb = gap;
      for (int j = 0; j < ${refine}; j++) {
        float m = mix(a, b, clamp(ga / max(ga - gb, 1e-7), 0.15, 0.85));
        float g = (1.0 - ${HEIGHT}(uv + t * m * perM)) * D - (n * m - k * m * m);
        if (g > 0.0) { a = m; ga = g; } else { b = m; gb = g; }
      }
      hit = true; return mix(a, b, clamp(ga / max(ga - gb, 1e-7), 0.0, 1.0));
    }
    gap0 = gap;
  }
  return sMax;
}
float ${name}Shadow(vec2 uv, vec2 perM, vec2 t, float n, float D, float depth) {
  if (n <= 0.03 || depth < D * 0.04) return 1.0;
  float len = min(depth / n, D * 7.0), occ = 0.0;
  for (int i = 1; i <= ${sh}; i++) {
    float f = float(i) / ${sh}.0, s = len * (0.06 + 0.94 * f * f);
    float over = depth - n * s - (1.0 - ${HEIGHT}(uv + t * s * perM)) * D;
    occ = max(occ, over / D * (1.2 - f * 0.7));
  }
  return 1.0 - smoothstep(0.0, 0.35, occ) * 0.65;
}`;
};

/** How far a ray can travel inside a slab D deep over a surface curving away at k. esc is true when it can leave again. */
export const REACH = `
float reach(float n, float k, float D, out bool esc) {
  float disc = n * n - 4.0 * k * D; esc = k > 1e-5 && disc < 0.0;
  return esc ? n / k : 2.0 * D / (n + sqrt(max(disc, 0.0)));
}`;

export const HASH = 'float rh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }';

/**
 * The shader for scanned architecture. `steps` bounds the march; `shadow` adds self-shadowing.
 * Uniforms: uRel (depth m, metres per tile, carve silhouettes, texels), uFin (imperfections, scratches, weathering, edge wear),
 * uFin2 (moss, wetness, dust, scatter), uSeam (panel w, h, stagger, groove depth m), uWorn (colour under worn edges, roughness shift).
 */
export function reliefPars(steps, shadow, seams) {
  return `
varying vec4 vEdge, vSlab;
uniform sampler2D tH, tWear; uniform vec4 uRel, uFin, uFin2, uSeam, uWorn; uniform vec3 uSSS;
vec2 gUv0, gDx, gDy, gPerM; float gLod, gBevel; vec4 gEdge;
${HASH}
${REACH}
${seams ? `// distance in metres to the nearest panel seam, and which way it lies
vec3 seamAt(vec2 p) {
  vec2 q = p / uSeam.xy; q.x += floor(q.y) * uSeam.z; vec2 f = fract(q) - 0.5; vec2 e = (0.5 - abs(f)) * uSeam.xy;
  return e.x < e.y ? vec3(e.x, sign(f.x), 0.0) : vec3(e.y, 0.0, sign(f.y));
}` : ''}
float edgeAt(vec2 o) { vec4 e = gEdge + vec4(o.x, -o.x, o.y, -o.y); return min(min(e.x, e.y), min(e.z, e.w)); }
float reliefH(vec2 uv) {
  float h = textureLod(tH, uv, gLod).r;
  ${seams ? 'h = mix(1.0, h, 0.25); h = min(h, smoothstep(uSeam.w * 0.15, uSeam.w * 1.1, seamAt(uv * uRel.y).x));' : ''}
  if (gBevel > 0.0) { float e = edgeAt((uv - gUv0) / gPerM); h = min(h, 0.7 + 0.3 * sqrt(saturate(e / gBevel))); }
  return h;
}
${marcher('march', 'reliefH', steps)}
#define STEPS ${steps}.0
${shadow ? '#define SELF_SHADOW' : ''}`;
}

/** Runs before the colour is read. Leaves gUv, gRel (height, occlusion, cavity), gEdgeD, gP (metres), gWN. */
export const RELIEF_MARCH = `
vec2 gUv = vMapUv; gUv0 = vMapUv; gDx = dFdx(vMapUv); gDy = dFdy(vMapUv);
vec3 gPos = -vViewPosition; vec3 gN = dot(vNormal, vNormal) > 1e-10 ? normalize(vNormal) : vec3(0.0, 0.0, 1.0);
vec3 gWN = inverseTransformDirection(gN, viewMatrix);
float gDist = length(gPos); vec3 gRay = gPos / max(gDist, 1e-4);
vec3 gT = vec3(1.0, 0.0, 0.0), gB = vec3(0.0, 1.0, 0.0);
bool gHas = abs(vSlab.x) > 1e-4, gCut = vSlab.x > 0.0 && uRel.z > 0.5;
gEdge = gHas ? vEdge : vec4(1e4); gPerM = vec2(1.0 / uRel.y); gBevel = 0.0; gLod = 0.0;
float gD = 0.0, gDepth = 0.0, gNear = 0.0; vec2 gOff = vec2(0.0);
{
  vec3 q0 = dFdx(gPos), q1 = dFdy(gPos);
  float det = gDx.x * gDy.y - gDy.x * gDx.y;
  vec2 tx = gDx * uRel.w, ty = gDy * uRel.w;
  gLod = max(0.0, 0.5 * log2(max(max(dot(tx, tx), dot(ty, ty)), 1e-8)) - 0.5);
  float foot = sqrt(length(cross(q0, q1))); // metres under one pixel
  if (abs(det) > 1e-14) {
    vec3 du = (q0 * gDy.y - q1 * gDx.y) / det, dv = (q1 * gDx.x - q0 * gDy.x) / det;
    float lu = length(du), lv = length(dv);
    if (lu > 1e-5 && lv > 1e-5) {
      gT = du / lu; gB = dv / lv; gPerM = 1.0 / vec2(lu, lv);
      float D = uRel.x * clamp(lu / uRel.y, 0.5, 4.0);
      if (vSlab.x > 0.0) D = min(D, vSlab.x * (vSlab.y > 0.0 ? 0.12 : 0.25)); else if (gHas) D = min(D, 0.012);
      gNear = smoothstep(0.6, 2.5, D / max(foot, 1e-6)) * (1.0 - smoothstep(uRel.x * 350.0 + 12.0, uRel.x * 500.0 + 18.0, gDist / uReach));
      gD = D * gNear;
    }
  }
  if (gD > 1e-4) {
    vec2 t = vec2(dot(gRay, gT), dot(gRay, gB)); float n = -dot(gRay, gN);
    float k = gCut ? 0.5 * (vSlab.y * t.x * t.x + vSlab.z * t.y * t.y) : 0.0;
    n = max(n, k > 1e-4 ? 0.02 : 0.1);
    bool esc; float sMax = reach(n, k, gD, esc);
    if (gCut) {
      gBevel = gD * 0.8;
      vec2 e = vec2(t.x > 0.0 ? gEdge.y : gEdge.x, t.y > 0.0 ? gEdge.w : gEdge.z) / max(abs(t), vec2(1e-5));
      float ex = max(min(e.x, e.y), 0.0);
      if (ex < sMax) { sMax = ex; esc = true; }
    }
    float count = clamp(mix(STEPS, STEPS * 0.3, n) * mix(0.5, 1.0, gNear), 3.0, STEPS);
    bool hit; float s = march(gUv0, gPerM, t, n, k, gD, max(sMax, 1e-5), floor(count), hit);
    if (!hit && esc && gNear > 0.5) discard;
    gOff = t * s; gUv = gUv0 + gOff * gPerM; gDepth = max(n * s - k * s * s, 0.0);
    #if defined(SELF_SHADOW) && NUM_DIR_LIGHTS > 0
    vec3 L = directionalLights[0].direction;
    gShade = mix(1.0, marchShadow(gUv, gPerM, vec2(dot(L, gT), dot(L, gB)), dot(L, gN), gD, gDepth), gNear);
    #endif
  }
}
vec3 gRel = textureGrad(tH, gUv, gDx, gDy).rgb;
float gEdgeD = edgeAt(gOff);
vec2 gP = gUv * uRel.y;
float gFoot = max(length(gDx), length(gDy)) * uRel.y;
`;

/** After the colour is known: imperfections, weathering, wear. Sets gRough, gMetal, gFlat, gAO. */
export const reliefFinish = (seams, cheap) => `
float gRough = 0.0, gMetal = metalness, gFlat = 0.0, gAO = mix(1.0, gRel.g, 0.8), gWet = 0.0;
vec3 gSeam = vec3(1.0, 0.0, 0.0);
{
  vec3 c = diffuseColor.rgb;
  vec3 w1 = textureGrad(tWear, gP * 0.43, gDx * uRel.y * 0.43, gDy * uRel.y * 0.43).rgb;
  vec3 w2 = ${cheap ? 'w1.bgr' : 'textureGrad(tWear, gP * 0.071 + 0.31, gDx * uRel.y * 0.071, gDy * uRel.y * 0.071).rgb'};
  float age = uAge.x * uFin.z, up = gWN.y, wall = 1.0 - smoothstep(0.5, 0.8, abs(up));
  float cav = gRel.b, low = 1.0 - gRel.r;
  ${seams ? `gSeam = seamAt(gP); float sm = smoothstep(uSeam.w * 0.2, uSeam.w * 1.2 + gFoot, gSeam.x); sm = mix(sm, 0.93, smoothstep(0.02, 0.2, gFoot));
  c *= mix(0.6, 1.0, sm); gAO *= mix(0.65, 1.0, sm); low = max(low * 0.3, 1.0 - sm); cav = mix(0.5, cav, 0.3) - (1.0 - sm) * 0.4;
  vec2 sq = gP / uSeam.xy; sq.x += floor(sq.y) * uSeam.z; float sid = rh(floor(sq)); c *= 0.97 + 0.06 * sid; gRough += (sid - 0.5) * 0.04;` : ''}
  // smudges and handling marks
  float smudge = (w1.r - 0.5) * 1.6 + (w2.r - 0.5) * 1.2;
  gRough += smudge * 0.16 * uFin.x; c *= 1.0 + smudge * 0.1 * uFin.x;
  float scr = w1.g * uFin.y * smoothstep(0.35, 0.65, w2.b) * (1.0 - smoothstep(0.004, 0.02, gFoot));
  gRough += scr * 0.3; c = mix(c, c * 1.5 + 0.02, scr * 0.5);
  // grime settles in the hollows and climbs from the foot of walls
  float dirt = saturate(age * (smoothstep(0.45, 0.9, w2.r + (w1.r - 0.5) * 0.5) * 0.7 + low * 0.45 * (0.4 + w1.b) + saturate(0.5 - cav) * 0.8));
  float footH = gHas ? vSlab.w : 10.0;
  dirt = max(dirt, saturate(age * 1.3) * wall * (1.0 - smoothstep(0.0, 0.5 + w1.r * 1.1, footH)) * 0.8);
  ${cheap ? '' : `if (wall > 0.01 && age > 0.01) { // rain streaks
    float st = textureGrad(tWear, vec2(gP.x * 0.9, gP.y * 0.06), gDx * vec2(0.9, 0.06) * uRel.y, gDy * vec2(0.9, 0.06) * uRel.y).b;
    float run = gHas && gEdge.w < 50.0 ? 1.0 - smoothstep(0.0, 3.5, gEdge.w) : 0.5;
    dirt = max(dirt, smoothstep(0.55, 0.8, st) * wall * age * (0.25 + 0.6 * run));
  }`}
  c = mix(c, c * 0.55 + uGrime * 0.25, dirt * 0.75); gRough += dirt * 0.2; gMetal *= 1.0 - dirt * 0.6;
  // worn edges: chipped arrises and the crests of the relief
  float ew = uFin.w * (0.35 + 0.65 * uAge.x);
  float chip = saturate((1.0 - smoothstep(0.0, 0.03 + 0.07 * w1.b, gEdgeD)) * 1.4 - (0.62 - w1.b) * 2.2);
  ${seams ? 'chip = max(chip, saturate((1.0 - smoothstep(uSeam.w, uSeam.w * 3.0, gSeam.x)) * step(uSeam.w * 0.6, gSeam.x) - (0.6 - w1.b) * 3.0) * 0.8);' : ''}
  chip = max(chip, smoothstep(0.62, 0.8, cav + (w1.b - 0.5) * 0.4) * 0.6) * ew;
  c = mix(c, uWorn.r < 0.0 ? c * 1.45 + 0.03 : uWorn.rgb, chip * 0.8); gRough += chip * uWorn.a; if (uWorn.r >= 0.0 && uWorn.a < 0.0) gMetal = max(gMetal, chip * 0.9);
  // moss in damp hollows
  float moss = uAge.y * uFin2.x;
  if (moss > 0.0) {
    float m = smoothstep(0.72, 0.95, w2.r * 0.45 + w1.b * 0.45 + low * 0.3 + saturate(up) * 0.05 + (1.0 - smoothstep(0.0, 1.2, footH)) * 0.15 + (moss - 0.5) * 0.4) * min(moss * 2.0, 1.0);
    c = mix(c, vec3(0.07, 0.085, 0.03) * (0.5 + 1.0 * w1.b) * (0.7 + 0.6 * gRel.r), m * 0.7); gRough += m * 0.4; gFlat = max(gFlat, m * 0.3); gMetal *= 1.0 - m;
  }
  // dust or snow on whatever faces up
  float dust = uAge.w * uFin2.z;
  if (dust > 0.0) { float m = smoothstep(0.62, 0.8, w2.r * 0.6 + w1.b * 0.4 + low * 0.15 + (dust - 0.5) * 0.6) * smoothstep(0.6, 0.9, up) * min(dust * 2.0, 0.9);
    c = mix(c, uDust * (0.85 + 0.3 * w1.r), m); gRough += m * 0.5; gFlat = max(gFlat, m * 0.6); gMetal *= 1.0 - m; }
  // standing water fills the hollows first
  float wet = uAge.z * uFin2.y;
  if (wet > 0.0) {
    float pool = smoothstep(0.7, 0.76, w2.r * 0.85 + w1.r * 0.15 + (low - 0.5) * 0.08 + (wet - 0.8) * 0.3) * smoothstep(0.3, 0.6, wet) * smoothstep(0.9, 0.97, up);
    gWet = max(pool, saturate(wet) * 0.5 * (0.5 + 0.5 * saturate(up + 0.3)));
    c *= 1.0 - gWet * 0.4; gFlat = max(gFlat, pool); gShade = mix(gShade, 1.0, pool); gWet = max(gWet, pool * 1.5);
  }
  diffuseColor.rgb = c;
  gSSS = uFin2.w; gSSSCol = uSSS;
}`;

export const reliefNormal = seams => `
vec3 nrmTex = textureGrad(normalMap, gUv, gDx, gDy).xyz;
roughnessFactor = clamp(nrmTex.b * roughness + gRough, 0.06, 1.0);
if (gWet > 0.0) roughnessFactor = mix(roughnessFactor, gWet > 1.0 ? 0.04 : 0.25, saturate(gWet));
vec3 mapN = vec3(nrmTex.xy * 2.0 - 1.0, 0.0); mapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.05)); mapN.xy *= normalScale * (1.0 - gFlat);
${seams ? 'mapN.xy += gSeam.yz * (1.0 - smoothstep(uSeam.w * 0.3, uSeam.w * 1.3, gSeam.x)) * 0.9 * (1.0 - smoothstep(0.01, 0.08, gFoot)) * (1.0 - gFlat);' : ''}
{ vec3 pn = tbn * mapN; if (dot(pn, pn) > 1e-8) normal = normalize(pn); }
if (gHas && vSlab.x > 0.0 && gEdgeD < 0.05) { // roll the normal over a sharp arris
  vec4 e = gEdge + vec4(gOff.x, -gOff.x, gOff.y, -gOff.y); vec2 o = vec2(exp(-max(e.y, 0.0) * 90.0) - exp(-max(e.x, 0.0) * 90.0), exp(-max(e.w, 0.0) * 90.0) - exp(-max(e.z, 0.0) * 90.0));
  normal = normalize(normal + (gT * o.x + gB * o.y) * 0.7);
}`;
export const RELIEF_AO = 'reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO; reflectedLight.directDiffuse *= mix(1.0, gAO, 0.35); reflectedLight.directSpecular *= mix(1.0, gAO, 0.5);';

export const RELIEF_VS_PARS = 'attribute vec4 aEdge, aSlab; varying vec4 vEdge, vSlab;';
export const RELIEF_VS = `vEdge = aEdge; vSlab = aSlab;
#ifdef USE_INSTANCING
{ float is_ = length(instanceMatrix[0].xyz); vEdge *= is_; vSlab = vec4(aSlab.x * (aSlab.x > 0.0 ? is_ : 1.0), aSlab.yz / is_, aSlab.w * is_); }
#endif`;

/** Scanned grain laid over modelled props, in the order kit.js numbers it. */
export const GRAIN_GLSL = `
uniform highp sampler2DArray tGrain; uniform sampler2D tWear;
// tiles per metre, bump, tone, roughness swing
const vec4 GRAIN[8] = vec4[8](vec4(1.0, 0.0, 0.0, 0.0),
  vec4(1.1, 0.2, 0.14, 0.05),   // wood
  vec4(1.6, 0.06, 0.06, 0.06),  // metal
  vec4(0.7, 0.3, 0.1, 0.05),   // stone
  vec4(6.0, 0.3, 0.07, 0.03),   // cloth
  vec4(3.0, 0.4, 0.08, 0.07),   // leather
  vec4(1.0, 0.6, 0.2, 0.08),   // rust
  vec4(1.0, 0.03, 0.03, 0.03));  // paint and plastic
// Carry an object-space tilt into view space through the screen derivatives of both positions.
vec3 bumpTo(vec3 n, vec3 o, vec3 b) {
  vec3 p = -vViewPosition, px = dFdx(p), py = dFdy(p), ox = dFdx(o), oy = dFdy(o);
  vec3 r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1);
  if (abs(det) < 1e-20) return n;
  vec3 g = (dot(b, ox) * r1 + dot(b, oy) * r2) / det;
  float l = length(g); if (l > 1.5) g *= 1.5 / l;
  return normalize(n + g);
}`;
