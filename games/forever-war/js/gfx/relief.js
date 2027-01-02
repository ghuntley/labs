// Silhouette parallax occlusion mapping.
// Each pixel marches its view ray down through a height field. On a flat face
// the march is bounded by the face's free edges; on a tube it follows the true
// chord through the curved shell. A ray that leaves the solid before it meets
// the relief is discarded, which carves the outline. A second, shorter march
// toward the key light gives soft self-shadowing.

// Cost per tier: [most steps, self-shadow steps, range in metres].
export const RELIEF = { min: null, low: [10, 0, 14], medium: [18, 6, 24], high: [28, 10, 36], ultra: [40, 14, 48] };

export const SOLID_VPARS = `attribute vec4 fA, fB, fE, fF; varying vec4 vA, vB, vE, vF;\n`;
// Frames are carried into world space so instanced trunks work too.
export const SOLID_WORLD = `
  mat3 fm = mat3(modelMatrix);
  #ifdef USE_INSTANCING
  fm = fm * mat3(instanceMatrix);
  #endif
  float fs = length(fm[0]);
  vA = vec4(fm * fA.xyz, fA.w); vB = vec4(fm * fB.xyz, fB.w * fs); vE = fE * fs; vF = vec4(fF.xyz, fF.w * fs);
  if (fF.x < 0.5 || fF.x > 1.5) vA.w = fA.w / fs; else vF.z = fF.z / fs;`;

// Shared marching helpers. `H(uv)` must return height in 0..1.
export const march = (steps, shade, H) => `
#define POM_STEPS ${steps}
#define POM_SHADE ${shade}
// Marches from uv along duv (the full travel over depth 0..1), stopping at tMax.
// Returns the depth reached, 0..1, or -1 when the ray left through tMax first.
float pomMarch(vec2 uv, vec2 duv, float tMax, float n, out float hit){
  float tEnd = min(tMax, 1.0), dt = tEnd / n, t0 = 0.0, g0 = 1.0 - ${H}(uv), t1 = 0.0, g1 = g0;
  hit = 1.0 - g0;
  if (g0 <= 0.002) return 0.0;
  for (int i = 1; i <= POM_STEPS; i++) {
    if (float(i) > n) break;
    t1 = dt * float(i); g1 = (1.0 - ${H}(uv + duv * t1)) - t1;
    if (g1 <= 0.0) {
      #if POM_STEPS > 12
      for (int k = 0; k < 3; k++) { float tm = 0.5 * (t0 + t1), gm = (1.0 - ${H}(uv + duv * tm)) - tm; if (gm > 0.0) { t0 = tm; g0 = gm; } else { t1 = tm; g1 = gm; } }
      #endif
      float t = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-5), 0.0, 1.0));
      hit = 1.0 - t; return t;
    }
    t0 = t1; g0 = g1;
  }
  if (tMax < 1.0) return -1.0;
  hit = 0.0; return 1.0;
}
// Soft visibility of a light from depth t. luv is the travel per unit of depth climbed.
float pomShade(vec2 uv, float t, vec2 luv){
  #if POM_SHADE > 0
  if (t < 0.03 || uRelief.z < 0.5) return 1.0;
  float occ = 0.0;
  for (int i = 1; i <= POM_SHADE; i++) {
    float s = float(i) / float(POM_SHADE); s *= s * 0.7 + s * 0.3;
    float up = t * s, over = ${H}(uv + luv * up) - (1.0 - t + up);
    occ = max(occ, (over - 0.02) * (1.0 - s * 0.6) * 5.0);
  }
  return 1.0 - clamp(occ, 0.0, 1.0) * 0.75;
  #else
  return 1.0;
  #endif
}
`;

// Declarations for built solids.
export function solidPars(q, { height, cut }) {
  const [steps, shade, range] = q || [4, 0, 1];
  return `
varying vec4 vA, vB, vE, vF;
uniform vec4 uSurf;  // wear, dirt, gloss, chip
uniform vec4 uSurf2; // seam size, metal, texel count, grime of the place
vec2 sUv, sDx, sDy, sScale; vec3 sT, sB, sN; vec4 sFree; vec4 sEdge; float sDepth, sT0, sHit, sLod, sK, sNear, sRound; vec2 sOff; bool sMiss;
float sHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float sBit(float f, float b){ return mod(floor(f / b + 0.001), 2.0); }
// Distance in metres to the nearest free edge, from a point offset by o.
float sRim(vec2 o){
  if (sRound > 0.5) { vec2 c = vec2(vE.x - vE.y, vE.z - vE.w) * 0.5 + o; return (vE.x + vE.y) * 0.5 - length(c); }
  vec4 e = vE + vec4(o.x, -o.x, o.y, -o.y) + (1.0 - sFree) * 1e3; return min(min(e.x, e.y), min(e.z, e.w));
}
${height ? `uniform sampler2D tH;
float sH(vec2 uv){
  float h = textureLod(tH, uv, sLod).r;
  #if ${cut ? 1 : 0}
  if (uSurf.w > 0.0 && vF.x < 0.5) { // masonry crumbles back from its free edges
    float r = sRim((uv - vUv) / sScale) / max(sDepth, 1e-3);
    if (r < 1.6) h -= (1.0 - r / 1.6) * uSurf.w * (0.25 + 0.5 * textureLod(tNoise, uv * 1.7, 0.0).g);
  }
  #endif
  return clamp(h, 0.02, 0.995);
}
${march(steps, shade, 'sH')}
const float POM_RANGE = ${range.toFixed(1)};` : ''}
`;
}

// Runs before the albedo is read. Leaves sUv, sDx, sDy, sT, sB, sN, sHit, sK, sOff.
export function solidMarch({ height, cut }) {
  return `
  sUv = vUv; sDx = dFdx(vUv); sDy = dFdy(vUv);
  sN = normalize(vWn); sHit = 1.0; sK = 0.0; sOff = vec2(0.0); sT0 = 0.0; sDepth = vB.w; sLod = 0.0;
  float sFl = floor(vF.y + 0.5); sFree = vec4(sBit(sFl, 1.0), sBit(sFl, 2.0), sBit(sFl, 4.0), sBit(sFl, 8.0)); sRound = sBit(sFl, 16.0);
  sEdge = vE; sMiss = false;
  vec3 sRay = vWp - cameraPosition; float sDist = length(sRay); sRay /= sDist;
  bool sTube = vF.x > 0.5 && vF.x < 1.5;
  float sR = 1.0; vec3 sC = vec3(0.0), sAx = vec3(0.0, 1.0, 0.0);
  if (vF.x < 0.5) { sT = normalize(vA.xyz); sB = normalize(vB.xyz); sScale = vec2(vA.w); }
  else if (sTube) {
    sAx = normalize(vB.xyz); sC = vA.xyz - sAx * dot(vA.xyz, sAx); sR = max(length(sC), 1e-4);
    sN = sC / sR; sT = cross(sAx, sN); sB = sAx; sScale = vec2(vA.w / sR, vF.z);
  } else {
    vec3 q0 = dFdx(vWp), q1 = dFdy(vWp), p1 = cross(q1, sN), p0 = cross(sN, q0);
    vec3 tt = p1 * sDx.x + p0 * sDy.x, bb = p1 * sDx.y + p0 * sDy.y;
    sT = normalize(tt + 1e-12); sB = normalize(bb + 1e-12); sScale = vec2(vA.w);
  }
  sNear = sRim(vec2(0.0));
  ${height ? `{
    vec2 tx = max(abs(sDx), abs(sDy)) * uSurf2.z;
    sLod = max(0.0, log2(max(length(sDx), length(sDy)) * uSurf2.z * 0.6));
    float sRange = max(POM_RANGE * uRelief.x, 0.01);
    sK = (1.0 - smoothstep(sRange * 0.6, sRange, sDist)) * step(1e-4, sDepth);
    sK *= 1.0 - smoothstep(6.0, 14.0, min(tx.x, tx.y));
    if (sK > 0.01) {
      float D = sDepth * sK; sDepth = D;
      float facing = clamp(-dot(sRay, sN), 0.0, 1.0);
      float n = max(3.0, floor(mix(float(POM_STEPS), max(4.0, float(POM_STEPS) * 0.3), facing) * (0.5 + 0.5 * sK) * uRelief.y + 0.5));
      if (!sTube) {
        vec2 sl = vec2(dot(sRay, sT), dot(sRay, sB)) / max(facing, 0.06) * D; // metres travelled over the full depth
        float tMax = 2.0;
        #if ${cut ? 1 : 0}
        if (vF.x < 0.5) {
          if (sRound > 0.5) { vec2 c = vec2(vE.x - vE.y, vE.z - vE.w) * 0.5; float R = (vE.x + vE.y) * 0.5, a = dot(sl, sl), b = dot(c, sl);
            if (a > 1e-10) tMax = max(0.0, (-b + sqrt(max(b * b - a * (dot(c, c) - R * R), 0.0))) / a); }
          else {
            if (sl.x > 1e-6 && sFree.y > 0.5) tMax = min(tMax, vE.y / sl.x); if (sl.x < -1e-6 && sFree.x > 0.5) tMax = min(tMax, vE.x / -sl.x);
            if (sl.y > 1e-6 && sFree.w > 0.5) tMax = min(tMax, vE.w / sl.y); if (sl.y < -1e-6 && sFree.z > 0.5) tMax = min(tMax, vE.z / -sl.y);
          }
        }
        #endif
        float t = pomMarch(vUv, sl * sScale, max(tMax, 0.0), n, sHit);
        sMiss = t < 0.0;
        t = max(t, 0.0); sT0 = t; sOff = sl * t; sUv = vUv + sOff * sScale;
      } else {
        // follow the chord through the shell between the outline and the core
        float ra = dot(sRay, sAx); vec3 rp = sRay - sAx * ra; float a = dot(rp, rp), b = dot(sC, rp);
        float core = sR - D, tEnd = 1e3; bool leaves = false;
        if (a > 1e-6) {
          float disc = b * b - a * (sR * sR - core * core);
          if (disc > 0.0 && b < 0.0) tEnd = (-b - sqrt(disc)) / a; else { tEnd = max(-2.0 * b / a, 0.0); leaves = true; }
        }
        float cap = abs(ra) > 1e-5 ? (ra > 0.0 ? vE.w / ra : vE.z / -ra) : 1e3; bool capFree = (ra > 0.0 ? sFree.w : sFree.z) > 0.5;
        if (cap < tEnd) { tEnd = cap; leaves = capFree; }
        tEnd = clamp(tEnd, 0.0, D * 24.0 + sR);
        float t0 = 0.0, g0 = (1.0 - sH(vUv)) * D, tHit = tEnd; vec2 o = vec2(0.0), oHit = vec2(0.0); bool found = g0 <= D * 0.004;
        if (found) { tHit = 0.0; sHit = 1.0; }
        else for (int i = 1; i <= POM_STEPS; i++) {
          if (float(i) > n) break;
          float t1 = tEnd * float(i) / n; vec3 c1 = sC + rp * t1;
          o = vec2(atan(dot(c1, sT), dot(c1, sN)) * sR, ra * t1);
          float g1 = (1.0 - sH(vUv + o * sScale)) * D - (sR - length(c1));
          if (g1 <= 0.0) { tHit = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-6), 0.0, 1.0)); found = true; break; }
          t0 = t1; g0 = g1;
        }
        sMiss = !found && leaves;
        vec3 c2 = sC + rp * tHit; oHit = vec2(atan(dot(c2, sT), dot(c2, sN)) * sR, ra * tHit);
        sT0 = clamp((sR - length(c2)) / D, 0.0, 1.0); sHit = 1.0 - sT0; sOff = oHit; sUv = vUv + oHit * sScale;
        sN = normalize(c2); sT = cross(sAx, sN);
      }
      sEdge = vE + vec4(sOff.x, -sOff.x, sOff.y, -sOff.y);
      sHit = mix(1.0, sHit, sK);
    } else { sK = 0.0; sHit = 1.0; }
  }` : ''}
  `;
}

// Light reaching the marched point, for the key light.
export const SOLID_SHADE = `
float fwSun(vec3 Lv){
  if (sK <= 0.0) return 1.0;
  vec3 L = inverseTransformDirection(Lv, viewMatrix); float nl = dot(L, sN);
  if (nl <= 0.0) return 1.0;
  vec2 l = vec2(dot(L, sT), dot(L, sB)) / max(nl, 0.12) * sDepth;
  return mix(1.0, pomShade(sUv, sT0, l * sScale), sK);
}`;

// Relief on baked models with organic surfaces. `depth` is in thousandths of
// the kit's height atlas; `round` carves the outline of rounded bodies.
// Hard-surface kits keep their modelled bevels and baked seams instead.
export const KIT_RELIEF = {
  rocks: { depth: 7, round: 1, range: 1 }, alien: { depth: 4, round: 0.6 },
  tauran: { depth: 4, round: 0.7, range: 0.6 }, grazer: { depth: 5, round: 1, range: 0.7 }, shark: { depth: 3, range: 1 },
};

export function kitPars(q, K, texels) {
  const steps = Math.max(6, Math.round(q[0] * 0.5)), shade = K.depth > 5 ? Math.round(q[1] * 0.6) : 0;
  return { shade, glsl: `
uniform sampler2D tKH; varying float vCurve;
vec2 kUv, kDx, kDy; vec3 kTan, kBit, kN; float kLod, kD, kT, kK, kSss; bool kMiss;
const float K_TEX = ${texels.toFixed(1)}, K_DEPTH = ${(K.depth / 1024).toFixed(5)}, K_RANGE = ${(q[2] * (K.range || 0.8)).toFixed(1)}, K_ROUND = ${(K.round || 0).toFixed(2)};
float kH(vec2 uv){ return clamp(textureLod(tKH, uv, kLod).r, 0.03, 0.995); }
${march(steps, shade, 'kH')}
${shade ? `float fwSun(vec3 L){
  if (kK <= 0.0) return 1.0; float nl = dot(L, kN); if (nl <= 0.0) return 1.0;
  return mix(1.0, pomShade(kUv, kT, vec2(dot(L, kTan), dot(L, kBit)) / max(nl, 0.15) * kD), kK);
}` : ''}
` };
}

// Curvature per vertex lets a grazing ray slip past a rounded outline.
export const KIT_VPARS = 'attribute float curve; varying float vCurve;\n';
export const KIT_WORLD = `{ float ks = length(modelMatrix[0].xyz);
  #ifdef USE_INSTANCING
  ks *= length(instanceMatrix[0].xyz);
  #endif
  vCurve = curve / ks; }`;

export const kitMarch = cut => `
  kUv = vMapUv; kDx = dFdx(vMapUv); kDy = dFdy(vMapUv); kK = 0.0; kT = 0.0; kD = 0.0; kMiss = false;
  kN = normalize(vNormal); kTan = vec3(1, 0, 0); kBit = vec3(0, 1, 0);
  vec3 kRay = -normalize(vViewPosition); float kDist = length(vViewPosition);
  float kFoot = max(length(kDx), length(kDy)); kLod = max(0.0, log2(sqrt(max(length(kDx) * length(kDy), 1e-12)) * K_TEX));
  vec3 kInfo = textureLod(tKH, vMapUv, kLod).rgb; kSss = kInfo.b;
  {
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), p1 = cross(q1, kN), p0 = cross(kN, q0);
    vec3 tt = p1 * kDx.x + p0 * kDy.x, bb = p1 * kDx.y + p0 * kDy.y;
    float det = dot(q0, p1), tl = length(tt), bl = length(bb);
    float kRange = max(K_RANGE * uRelief.x, 0.01);
    float kk = (1.0 - smoothstep(kRange * 0.6, kRange, kDist)) * (1.0 - smoothstep(2.5, 4.5, kLod));
    if (kk > 0.01 && tl > 1e-20 && bl > 1e-20 && abs(det) > 1e-20) {
      kTan = tt / tl * sign(det); kBit = bb / bl * sign(det);
      float perM = tl / abs(det); // uv per metre
      float facing = clamp(-dot(kRay, kN), 0.0, 1.0);
      float n = max(3.0, floor(mix(float(POM_STEPS), 4.0, facing) * uRelief.y + 0.5)), hit;
      vec2 dir = vec2(dot(kRay, kTan), dot(kRay, kBit));
      ${cut ? `float cr = vCurve * K_ROUND, Dm = K_DEPTH / perM * kk;
      float lim = facing * facing / (2.0 * max(cr, 1e-4));
      if (cr > 0.0 && lim < Dm && facing < 0.5) {
        float len = min(2.0 * facing / cr, Dm * 12.0), t0 = 0.0, g0 = (1.0 - kH(vMapUv)) * Dm; bool found = false;
        vec2 st = dir * perM; float reach = length(st) * len, cap = 0.012; if (reach > cap) st *= cap / reach;
        for (int i = 1; i <= POM_STEPS; i++) { if (float(i) > n) break;
          float s1 = len * float(i) / n, z1 = s1 * facing - 0.5 * cr * s1 * s1, g1 = (1.0 - kH(vMapUv + st * s1)) * Dm - z1;
          if (g1 <= 0.0) { float s = mix(t0, s1, clamp(g0 / max(g0 - g1, 1e-6), 0.0, 1.0)); kUv = vMapUv + st * s * kInfo.g; kT = clamp((s * facing - 0.5 * cr * s * s) / Dm, 0.0, 1.0); found = true; break; }
          t0 = s1; g0 = g1; }
        kMiss = !found; kK = kk; kD = K_DEPTH * kk;
      } else` : ''}
      {
        kK = kk * kInfo.g; kD = K_DEPTH * kK;
        if (kK > 0.02) {
          vec2 duv = dir / max(facing, 0.2) * kD; float l = length(duv); if (l > 0.008) duv *= 0.008 / l;
          kT = pomMarch(vMapUv, duv, 2.0, n, hit); kUv = vMapUv + duv * kT;
        } else kK = 0.0;
      }
    }
  }
`;
