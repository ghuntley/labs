// Extends three's PBR materials with silhouette parallax occlusion mapping, surface imperfections,
// weathering, edge wear, bevel shading, subsurface scattering, rim light and bounced light.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { analyse } from './relief.js';

const col = (r = 0, g = 0, b = 0) => ({ value: new THREE.Color(r, g, b) });
// Shared by every shaded material; each stage sets them.
export const G = {
  sReach: { value: 1 },            // scales how far relief is drawn; lowered when frames run long
  sWearTex: { value: null },
  sAge: { value: new THREE.Vector4(0.5, 1, 0, 1) }, // weathering, pattern scale, ground height, grime height
  sGrime: col(0.05, 0.04, 0.03),
  sDust: col(0.2, 0.18, 0.15),
  sDustK: { value: 0 },
  sRim: col(0.3, 0.3, 0.35),
  sBounce: col(0.1, 0.08, 0.05),   // light thrown back up by the ground
  sBounce2: col(0, 0, 0),          // light thrown back from the far side of the set
  sBounceDir: { value: new THREE.Vector3(0, 0, 1) },
  sBounceH: { value: 6 },
};

// Per-tier budget, set by the view.
export const budget = { level: 0, steps: 0, shadow: 0, reach: 0, clip: false, refine: 0 };
export function setBudget(q) { Object.assign(budget, { level: 0, steps: 0, shadow: 0, reach: 0, clip: false, refine: 0, minPx: 1.5 }, q.shade); G.sReach.value = 1; }
// Pulls relief in closer, and finally off, as the frame rate falls.
export function shed(dyn) { G.sReach.value = dyn >= 0.99 ? 1 : dyn > 0.8 ? 0.7 : dyn > 0.65 ? 0.45 : 0; }

// ---------- geometry
const done = new WeakSet();
export function prepare(geo, groups, opts) {
  if (done.has(geo) || !budget.level) return geo;
  done.add(geo);
  const a = geo.attributes; if (!a.normal || !a.uv) return geo;
  if (!geo.index) geo.setIndex([...Array(a.position.count).keys()]);
  let nor = a.normal.array;
  if (!(nor instanceof Float32Array) || a.normal.isInterleavedBufferAttribute) { nor = new Float32Array(a.normal.count * 3); for (let i = 0; i < a.normal.count; i++) { nor[i * 3] = a.normal.getX(i); nor[i * 3 + 1] = a.normal.getY(i); nor[i * 3 + 2] = a.normal.getZ(i); } }
  const { A, B } = analyse(a.position.array, nor, a.uv.array, geo.index.array, groups, { ...opts, bevel: geo.userData.bevel ?? null });
  geo.setAttribute('aSA', new THREE.BufferAttribute(A, 4)); geo.setAttribute('aSB', new THREE.BufferAttribute(B, 4));
  return geo;
}

const UVS = ['vUv', 'vMapUv', 'vAoMapUv', 'vNormalMapUv', 'vEmissiveMapUv', 'vMetalnessMapUv', 'vRoughnessMapUv'];
const C = THREE.ShaderChunk;
const f = x => (+x).toFixed(4);

const VERT_PARS = `
varying vec2 vSUv; varying vec3 vSW;
#ifdef SH_GEO
attribute vec4 aSA; attribute vec4 aSB; varying vec4 vSA; varying vec4 vSB;
uniform vec4 sDepth;
#endif
`;
const VERT_MAIN = `
vSUv = uv;
{
  mat4 sM = modelMatrix;
  #ifdef USE_INSTANCING
  sM = modelMatrix * instanceMatrix;
  #endif
  vec3 sSc = vec3(length(sM[0].xyz), length(sM[1].xyz), length(sM[2].xyz));
  float sK = (sSc.x + sSc.y + sSc.z) / 3.0;
  #ifdef SH_WORLD
  vSW = (sM * vec4(transformed, 1.0)).xyz;
  #else
  vSW = mat3(sM) * position + sM[3].xyz * 0.37;
  #endif
  #ifdef SH_GEO
  float sD = min(aSB.y * sK * sDepth.x, sDepth.y);
  if (aSB.w < 0.5) {
    vec3 sAx = aSA.xyz;
    #ifdef USE_SKINNING
    sAx = (skinMatrix * vec4(sAx, 0.0)).xyz;
    #endif
    sAx = mat3(viewMatrix) * (mat3(sM) * sAx);
    vec3 sN = normalize(vNormal);
    #ifdef DOUBLE_SIDED
    if (dot(sN, mvPosition.xyz) > 0.0) sN = -sN;
    #endif
    float sFlip = dot(sN, normalize(vNormal));
    vec3 sV = normalize(-mvPosition.xyz);
    vec3 sT = sV - sN * dot(sV, sN);
    sAx -= sN * dot(sAx, sN);
    float sAl = length(sAx), sTl = length(sT);
    float sC2 = sAl > 1e-4 && sTl > 1e-4 ? dot(sAx / sAl, sT / sTl) : 0.7; sC2 *= sC2;
    float k1 = aSA.w * sFlip / sK, k2 = aSB.x * sFlip / sK;
    float kMax = max(max(k1, k2), 0.0);
    if (kMax > 1e-5) sD = min(sD, sDepth.z / kMax);
    // only shells that face outward, and bend outward both ways, may be cut at the silhouette
    float sOpen = aSB.z * step(0.0, sFlip) * smoothstep(-0.6, -0.1, min(k1, k2) / max(kMax, 1e-5));
    vSA = vec4(max(mix(k2, k1, sC2), 0.0) * sOpen, kMax, sD, 0.0);
    vSB = vec4(0.0);
    #ifdef SH_CLIP
    if (sDepth.w > 0.0 && kMax > 1e-5 && sOpen > 0.0) {
      float sIn = sD * sDepth.w * sOpen * smoothstep(0.0, 0.02, kMax * sD);
      mvPosition.xyz += sN * sIn; vViewPosition = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
    }
    #endif
  } else if (aSB.w < 1.5 && aSA.z > 0.0) {
    float sLim = aSB.z > 0.0 ? min(aSB.z * 0.3, min(aSA.z, aSA.w) * 0.08) * sK : 1e9;
    vSA = aSA; vSB = vec4(aSB.x, min(sD, sLim), sK, 1.0);
  } else if (aSB.w > 1.5) { vSA = vec4(0.0); vSB = vec4(0.0, 0.0, sK, 2.0); }
  else { vSA = vec4(0.0); vSB = vec4(0.0); }
  #endif
}
`;

const FRAG_PARS = `
varying vec2 vSUv; varying vec3 vSW;
uniform float sReach; uniform sampler2D sWearTex; uniform vec4 sAge; uniform vec3 sGrime, sDust, sRim, sBounce, sBounce2, sBounceDir; uniform float sDustK, sBounceH;
uniform vec4 sSurf;   // imperfections, weathering, edge wear, rim
uniform vec4 sSss;    // scatter colour, strength
uniform vec4 sOpt;    // fixed depth, grazing limit, centring, pattern scale
uniform vec4 sMisc;   // seams, transmission, metal wear, cavity
vec2 sUv, sDx, sDy;
vec3 sGU, sGV;        // change of uv per world unit
float sHit = 0.0, sShadow = 1.0, sFade = 0.0, sSssK = 1.0;
vec3 sGeoN;
#ifdef SH_GEO
varying vec4 vSA; varying vec4 vSB; uniform vec4 sDepth;
#endif
float sIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 sJ(vec3 d) { return vec2(dot(sGU, d), dot(sGV, d)); }
// gradients of a pair of coordinates over the surface
void sGrad(vec3 q0, vec3 q1, vec2 t0, vec2 t1, vec3 N, out vec3 gu, out vec3 gv) {
  vec3 a = cross(q1, N), b = cross(N, q0); float det = dot(q0, a);
  det = abs(det) < 1e-20 ? 0.0 : 1.0 / det;
  gu = (a * t0.x + b * t1.x) * det; gv = (a * t0.y + b * t1.y) * det;
}
#ifdef SH_POM
uniform sampler2D sHeight; uniform vec4 sTex; uniform vec2 sTexLo; // size, atlas limits
float sLod;
#ifdef SH_TERRAIN
uniform sampler2D sHeight2; float sBlend;
float sH(vec2 p) { return 1.0 - mix(textureLod(sHeight, p, sLod).r, textureLod(sHeight2, p * 0.83 + 0.3, sLod).r, sBlend); }
#else
float sH(vec2 p) { return 1.0 - textureLod(sHeight, clamp(p, sTexLo, sTex.yz), sLod).r; }
#endif
#endif
`;

const LIGHT = `
void RE_Direct_S(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight R) {
  RE_Direct_Physical(L, P, N, V, CN, M, R);
  #ifdef SH_SSS
  float nl = dot(N, L.direction);
  float w = 0.55;
  float wrapped = max(saturate((nl + w) / (1.0 + w)) - saturate(nl), 0.0);
  // light that entered nearby leaves here, reddened by its path through the tissue
  vec3 sc = sSss.rgb * wrapped;
  vec3 H = normalize(L.direction + N * 0.35);
  float through = pow(saturate(dot(V, -H)), 3.0) * 0.8 + saturate(-nl) * 0.35;
  sc += sSss.rgb * through * sMisc.y;
  R.directDiffuse += L.color * sc * M.diffuseColor * RECIPROCAL_PI * sSss.a * sSssK;
  #endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_S
`;

// Runs before any texture is read.
const TRACE = o => `
sUv = vSUv; sDx = dFdx(vSUv); sDy = dFdy(vSUv);
vec3 sP = -vViewPosition;
vec3 sQ0 = dFdx(sP), sQ1 = dFdy(sP);
vec3 sV = normalize(vViewPosition);
sGeoN = normalize(vNormal);
#ifdef DOUBLE_SIDED
if (!gl_FrontFacing) sGeoN = -sGeoN;
#endif
#ifdef SH_POM
sGrad(sQ0, sQ1, sDx, sDy, sGeoN, sGU, sGV);
#endif
float sPx = max(length(sQ0), length(sQ1));
float sEdge = 1e3; vec3 sEdgeN = vec3(0.0); float sSeam = 0.0; vec2 sPanel = vec2(0.0);
bool sMiss = false;
#ifdef SH_GEO
vec3 sGS, sGT; sGrad(sQ0, sQ1, dFdx(vSA.xy), dFdy(vSA.xy), sGeoN, sGS, sGT);
vec4 sSides = vec4(1e6); float sMode = vSB.w;
if (sMode > 1.5) { sEdge = 0.0; }
else if (sMode > 0.5) {
  int bits = int(vSB.x + 0.5);
  float ks = 1.0 / max(length(sGS), 1e-6), kt = 1.0 / max(length(sGT), 1e-6);
  vec4 dd = vec4(vSA.x * ks, (vSA.z - vSA.x) * ks, vSA.y * kt, (vSA.w - vSA.y) * kt);
  sSides = vec4((bits & 1) != 0 ? dd.x : 1e6, (bits & 2) != 0 ? dd.y : 1e6, (bits & 4) != 0 ? dd.z : 1e6, (bits & 8) != 0 ? dd.w : 1e6);
  sEdge = min(min(sSides.x, sSides.y), min(sSides.z, sSides.w));
  sPanel = vec2(vSA.z * ks, vSA.w * kt);
  float bw = max(0.012 * max(1.0, min(sPanel.x, sPanel.y) * 0.5), sPx * 1.5);
  bw = min(bw, min(sPanel.x, sPanel.y) * 0.25);
  vec4 bk = 1.0 - smoothstep(vec4(0.0), vec4(bw), sSides);
  sEdgeN = (sGS * ks) * (bk.y - bk.x) + (sGT * kt) * (bk.w - bk.z);
  if (sMisc.x > 0.0 && min(sPanel.x, sPanel.y) > sMisc.x * 0.8) {
    vec2 cells = max(floor(sPanel / sMisc.x + 0.5), 1.0), cs = sPanel / cells;
    vec2 q = vec2(dd.x, dd.z) / cs, fr = abs(fract(q + 0.5) - 0.5) * cs;
    float gw = max(sMisc.x * 0.006, sPx);
    vec2 g = (1.0 - smoothstep(vec2(gw * 0.5), vec2(gw * 1.5), fr)) * step(vec2(0.5), q) * step(q, cells - 0.5);
    sSeam = max(g.x, g.y) * clamp(sMisc.x * 0.012 / sPx, 0.0, 1.0);
    vec2 sg = sign(fract(q + 0.5) - 0.5);
    sEdgeN -= (sGS * ks) * g.x * sg.x * 0.6 + (sGT * kt) * g.y * sg.y * 0.6;
  }
}
#endif
#ifdef SH_POM
{
  float sD;
  #ifdef SH_GEO
  sD = sMode > 0.5 ? vSB.y : vSA.z;
  #else
  sD = sOpt.x;
  #endif
  // relief smaller than a pixel or two is skipped
  float sCover = sD / max(min(length(sQ0), length(sQ1)), 1e-6);
  sFade = smoothstep(${f(o.minPx ?? budget.minPx ?? 1.5)}, ${f((o.minPx ?? budget.minPx ?? 1.5) * 3)}, sCover * sReach);
  #ifdef SH_FLOOR
  sFade *= 1.0 - smoothstep(${f(budget.reach * 0.6)}, ${f(budget.reach)}, -sP.z * 1.0 / max(sReach, 0.05));
  #endif
  if (sFade > 0.001 && dot(sGU, sGU) > 0.0) {
    float c = dot(sGeoN, sV);
    vec3 T = -(sV - sGeoN * c); float s = length(T); T = s > 1e-4 ? T / s : vec3(0.0);
    sLod = max(0.0, log2(max(length(sDx), length(sDy)) * sTex.x) - 0.5);
    float D = sD * sFade;
    float k = 0.0;
    #if defined(SH_GEO) && defined(SH_CLIP)
    if (sMode < 0.5) k = vSA.x;
    #endif
    bool bent = k * D > 0.004;
    float R = 1.0, Lend, Lmid = 0.0; bool open_ = false;
    if (bent) {
      c = max(c, 0.0); R = 1.0 / k; Lmid = R * c;
      float sink = R * (1.0 - sqrt(max(1.0 - c * c, 0.0)));
      if (sink < D && c < 0.6) { open_ = true; Lend = 2.0 * Lmid; }
      else if (sink < D) { bent = false; c = max(c, 0.2); s = sqrt(max(1.0 - c * c, 0.0)); Lend = D / c; }
      else Lend = min(Lmid - sqrt(max(Lmid * Lmid - (2.0 * R * D - D * D), 0.0)), D * 6.0); // longer marches only smear
      Lend = min(Lend, D * 12.0);
    } else {
      c = max(c, sOpt.y); s = sqrt(max(1.0 - c * c, 0.0)); Lend = D / c;
    }
    #if defined(SH_GEO) && defined(SH_CLIP)
    if (sMode > 0.5 && sMode < 1.5) {
      // a ray that leaves through a convex edge whose far side faces away has missed the solid
      vec2 dir = vec2(dot(normalize(sGS + 1e-12), T), dot(normalize(sGT + 1e-12), T)) * s;
      float ex = 1e6;
      if (dir.x < -1e-3 && sSides.x < 1e5) ex = min(ex, sSides.x / -dir.x);
      if (dir.x > 1e-3 && sSides.y < 1e5) ex = min(ex, sSides.y / dir.x);
      if (dir.y < -1e-3 && sSides.z < 1e5) ex = min(ex, sSides.z / -dir.y);
      if (dir.y > 1e-3 && sSides.w < 1e5) ex = min(ex, sSides.w / dir.y);
      if (ex < Lend) { Lend = ex; open_ = true; }
    }
    #endif
    vec2 dT = sJ(T);
    float span = Lend * c / max(min(length(sQ0), length(sQ1)), 1e-6); // about how many pixels the ray crosses
    int n = int(clamp(mix(${f(budget.steps)}, ${f(Math.max(4, budget.steps / 4))}, c), 4.0, max(4.0, span)));
    if (open_) n = max(n, ${Math.max(6, budget.steps >> 1)});
    float jit = sIgn(gl_FragCoord.xy) - 0.5;
    bool centred = !bent && !open_;
    #if defined(SH_GEO) && defined(SH_CLIP)
    if (sMode > 0.5 && vSB.x > 0.5) centred = false;
    #endif
    vec2 o0 = !centred ? vec2(0.0) : -dT * (Lend * s * sOpt.z);
    float Lp = 0.0, gp = -sH(sUv + o0), Lh = Lend; bool hit = gp >= -0.002;
    if (hit) Lh = 0.0;
    else for (int i = 1; i <= ${budget.steps}; i++) {
      if (i > n) break;
      float u = (float(i) + (i < n ? jit * 0.6 : 0.0)) / float(n);
      float L = Lend * u, z, x;
      if (bent) { float rr = sqrt(max(R * R - 2.0 * Lmid * L + L * L, 1e-8)); z = (R - rr) / D; x = R * atan(s * L, R - c * L); }
      else { z = c * L / D; x = s * L; }
      float g = z - sH(sUv + o0 + dT * x);
      if (g >= 0.0) {
        float La = Lp, Lb = L, ga = gp, gb = g;
        #if ${budget.refine} > 0
        for (int j = 0; j < ${Math.max(1, budget.refine)}; j++) {
          float Lm = 0.5 * (La + Lb), zm, xm;
          if (bent) { float rr = sqrt(max(R * R - 2.0 * Lmid * Lm + Lm * Lm, 1e-8)); zm = (R - rr) / D; xm = R * atan(s * Lm, R - c * Lm); }
          else { zm = c * Lm / D; xm = s * Lm; }
          float gm = zm - sH(sUv + o0 + dT * xm);
          if (gm >= 0.0) { Lb = Lm; gb = gm; } else { La = Lm; ga = gm; }
        }
        #endif
        Lh = mix(La, Lb, clamp(ga / min(ga - gb, -1e-5), 0.0, 1.0)); hit = true; break;
      }
      Lp = L; gp = g;
    }
    if (!hit && open_) sMiss = true;
    float xh = bent ? R * atan(s * Lh, R - c * Lh) : s * Lh;
    float zh = bent ? (R - sqrt(max(R * R - 2.0 * Lmid * Lh + Lh * Lh, 1e-8))) / D : c * Lh / D;
    sUv = clamp(vSUv + o0 + dT * xh, sTexLo, sTex.yz);
    sHit = clamp(zh, 0.0, 1.0);
    #if ${budget.shadow} > 0 && NUM_DIR_LIGHTS > 0
    vec3 Ld = directionalLights[0].direction; float lc = dot(sGeoN, Ld);
    if (lc > 0.02 && sHit > 0.03 && !sMiss) {
      vec3 Lt = Ld - sGeoN * lc; float ls = length(Lt);
      vec2 dl = sJ(Lt / max(ls, 1e-4)) * (D * min(ls / max(lc, 0.15), 5.0));
      float occ = 0.0;
      for (int i = 1; i <= ${Math.max(1, budget.shadow)}; i++) {
        float t = (float(i) - 0.5 + jit * 0.5) / ${f(Math.max(1, budget.shadow))};
        float rise = sHit * t * t + 0.01;
        float over = (sHit - sH(sUv + dl * rise)) - rise;
        occ = max(occ, (over - 0.02) * (1.0 - t * 0.6) * 7.0);
      }
      sShadow = 1.0 - clamp(occ, 0.0, 1.0) * 0.7 * sFade;
    }
    #endif
  }
}
#endif
`;

const smp = (tex, uv = 'sUv') => `textureGrad(${tex}, ${uv}, sDx, sDy)`;

// After albedo, roughness and metalness are known.
const SURFACE = `
vec3 sUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
vec3 sWp = cameraPosition + (vec4(sP, 0.0) * viewMatrix).xyz;
float sUpF = dot(sGeoN, sUp);
float sOcc = 1.0;
#ifdef SH_SURF
{
  #ifdef SH_BODY
  vec3 w1 = textureGrad(sWearTex, sUv * 2.0, sDx * 2.0, sDy * 2.0).rgb;
  vec3 w2 = textureGrad(sWearTex, sUv * 5.0 + 0.37, sDx * 5.0, sDy * 5.0).rgb;
  #else
  vec3 an = abs((vec4(sGeoN, 0.0) * viewMatrix).xyz);
  vec3 wp = vSW * sAge.y * sOpt.w;
  vec3 bw3 = an * an; bw3 *= bw3; bw3 /= (bw3.x + bw3.y + bw3.z + 1e-5);
  vec2 wuv = an.y > max(an.x, an.z) ? wp.xz : (an.x > an.z ? wp.zy : wp.xy);
  #ifdef SH_RICH
  vec3 w1 = texture2D(sWearTex, wp.zy * 0.23).rgb * bw3.x + texture2D(sWearTex, wp.xz * 0.23).rgb * bw3.y + texture2D(sWearTex, wp.xy * 0.23).rgb * bw3.z;
  #else
  vec3 w1 = texture2D(sWearTex, (wp.xz + vec2(wp.y * 0.7, -wp.y)) * 0.23).rgb;
  #endif
  vec3 w2 = textureGrad(sWearTex, wuv * 1.31 + 0.37, dFdx(wp.xz + wp.y) * 1.31, dFdy(wp.xz + wp.y) * 1.31).rgb;
  #endif
  float cav = sHit * sFade;
  // imperfections: smudges, handling marks and fine scratches break up every highlight
  float imp = sSurf.x;
  roughnessFactor = clamp(roughnessFactor + ((w1.r - 0.5) * 0.32 + (w2.g - 0.3) * 0.3) * imp, 0.04, 1.0);
  diffuseColor.rgb *= 1.0 + (w1.r - 0.5) * 0.22 * imp + (w2.r - 0.5) * 0.12 * imp;
  // weathering: grime gathers low down, in hollows and in runs down walls
  float age = sSurf.y * sAge.x;
  float wall = 1.0 - abs(sUpF);
  float low = 1.0 - smoothstep(0.0, sAge.w, sWp.y - sAge.z);
  #ifdef SH_BODY
  low = 0.0;
  #endif
  float gsum = w1.r * 0.75 + w2.r * 0.25 + low * mix(0.35, 0.1, abs(sUpF)) + cav * 0.2 + w1.b * wall * 0.45;
  float grime = smoothstep(1.05 - age * 0.55, 1.4 - age * 0.45, gsum) * min(age * 1.5, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + sGrime * 0.55, grime * 0.7);
  roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.85), grime * 0.5);
  metalnessFactor *= 1.0 - grime * 0.5;
  float dust = smoothstep(0.6, 1.1, sUpF + (w1.r - 0.5) * 0.8 + (w2.g - 0.3) * 0.3) * sDustK * sSurf.y;
  #ifdef SH_BODY
  dust = 0.0;
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, sDust * (0.7 + 0.6 * w2.r), dust * 0.45);
  roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.9), dust * 0.5);
  metalnessFactor *= 1.0 - dust * 0.6;
  // edge wear: paint chips off exposed edges
  #ifdef SH_GEO
  if (sSurf.z > 0.0) {
    float ew;
    if (sMode > 0.5) {
      float sm = min(sPanel.x, sPanel.y);
      float width = clamp(sm * 0.05, 0.01, 0.04 * max(1.0, sm * 0.3)) * (0.6 + sAge.x);
      float e = sMode > 1.5 ? 0.4 : 1.0 - clamp(sEdge / max(width, 1e-4), 0.0, 1.0);
      float chips = w2.g * 0.9 + (w2.r - 0.5) * 0.5 + (w1.r - 0.5) * 0.6;
      ew = smoothstep(0.72, 0.86, e * 0.6 + chips * 0.8) * smoothstep(0.0, 0.2, e);
    } else ew = smoothstep(0.75, 0.95, clamp(vSA.y * 0.03, 0.0, 0.4) + w2.g * 0.6 + (w1.r - 0.5) * 0.6) * 0.6;
    ew = saturate(ew * sSurf.z);
    vec3 bare = mix(diffuseColor.rgb * 1.4 + 0.03, mix(diffuseColor.rgb, vec3(0.4, 0.39, 0.38), 0.7), sMisc.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, bare, ew);
    metalnessFactor = mix(metalnessFactor, 1.0, ew * sMisc.z);
    roughnessFactor = mix(roughnessFactor, mix(0.6, 0.38, sMisc.z), ew);
  }
  diffuseColor.rgb *= 1.0 - sSeam * 0.7; sOcc *= 1.0 - sSeam * 0.6;
  #endif
}
#endif
#ifdef SH_POM
// hollows darken and crests lift, so the surface keeps its overall brightness
float sRel = (sHit - 0.4) * sFade * sMisc.w;
sOcc *= clamp(1.0 - sRel * 1.4, 0.4, 1.3);
diffuseColor.rgb *= clamp(1.0 - sRel * 0.6, 0.7, 1.2);
#endif
`;

const AFTER_LIGHT = `
{
  float hgt = max(sWp.y - sAge.z, 0.0);
  float fall = exp(-hgt / sBounceH);
  irradiance += sBounce * (saturate(0.55 - 0.6 * dot(geometryNormal, sUp)) * fall);
  irradiance += sBounce2 * saturate(dot(geometryNormal, normalize((viewMatrix * vec4(sBounceDir, 0.0)).xyz)) * 0.6 + 0.4);
  #ifdef SH_SSS
  irradiance += sSss.rgb * sSss.a * 0.06 * sSssK * (irradiance + iblIrradiance);
  #endif
}
`;
const RIM = `
reflectedLight.indirectDiffuse *= sOcc; reflectedLight.indirectSpecular *= sOcc; reflectedLight.directDiffuse *= mix(1.0, sOcc, 0.5);
if (sSurf.w > 0.0) {
  vec3 rn = normalize(mix(geometryNormal, sGeoN, 0.5));
  float fr = 1.0 - saturate(dot(rn, geometryViewDir));
  fr = fr * fr * fr;
  // a back light from above and behind the subject, as a camera crew would rig it
  float side = saturate(dot(rn, normalize(vec3(0.45, 0.75, -0.5))) * 0.8 + 0.45);
  reflectedLight.directSpecular += sRim * fr * side * sSurf.w * (0.35 + 0.65 * saturate(diffuseColor.rgb * 2.5 + 0.15));
}
`;

/**
 * shade(material, {
 *   height, depth (share of a tile), max (world units), bend (share of radius), inflate, clip, geo, world (fixed depth),
 *   imp, age, wear, metalWear, rim, sss: [r,g,b,k], through, seams, cavity, atlas, terrain, hooks })
 */
export function shade(m, o = {}) {
  if (!budget.level) return m;
  const pom = !!(o.height && budget.steps && (o.depth || o.world)) && !(o.minor && budget.level < 3);
  const geo = !!o.geo && budget.level >= 2;
  const surf = budget.level >= 2 && !!G.sWearTex.value && (o.imp || o.age || o.wear);
  const defs = [];
  if (pom) defs.push('SH_POM');
  if (geo) defs.push('SH_GEO');
  if (pom && geo && o.clip && budget.clip) defs.push('SH_CLIP');
  if (surf) defs.push('SH_SURF');
  if (surf && budget.level >= 3) defs.push('SH_RICH');
  if (o.sss) defs.push('SH_SSS');
  if (o.terrain && pom) defs.push('SH_TERRAIN');
  if (o.world && pom) defs.push('SH_FLOOR');
  if (o.anchored === false) defs.push('SH_WORLD');
  if (o.body) defs.push('SH_BODY');
  const head = defs.map(d => `#define ${d}\n`).join('');
  const alias = UVS.map(u => `#define ${u} vSUv\n`).join('');
  const H = Object.fromEntries(Object.entries(o.hooks ?? {}).map(([k, v]) => [k, typeof v === 'string' && k !== 'key' ? `\n${v}\n` : v]));
  const U = {
    ...G,
    sDepth: { value: new THREE.Vector4(o.depth ?? 0, o.max ?? 0.5, o.bend ?? 0.12, o.inflate ?? 0) },
    sHeight: { value: o.height ?? null },
    sTex: { value: new THREE.Vector4(o.height?.image?.width ?? 512, o.atlas ? o.atlas - 0.006 : 1e6, o.atlas ? 0.996 : 1e6, 0) },
    sTexLo: { value: new THREE.Vector2().setScalar(o.atlas ? 0.004 : -1e6) },
    sSurf: { value: new THREE.Vector4(o.imp ?? 0, o.age ?? 0, o.wear ?? 0, o.rim ?? 0) },
    sSss: { value: new THREE.Vector4(...(o.sss ?? [0, 0, 0, 0])) },
    sMisc: { value: new THREE.Vector4(o.seams ?? 0, o.through ?? 0, o.metalWear ?? 0, o.cavity ?? 0.35) },
    sOpt: { value: new THREE.Vector4(o.world ?? 0.1, o.graze ?? 0.2, o.centre ?? 0.35, o.scale ?? 1) },
    ...(H.uniforms ?? {}),
  };
  m.userData.shade = { U, pom, geo, clip: defs.includes('SH_CLIP') };
  const grad = pom ? src => src.replace(/texture2D\( (\w+), v\w+Uv \)/g, (_, t) => smp(t)) : src => src;
  const key = ['shade', defs.join(), budget.steps, budget.shadow, budget.refine, budget.reach, o.minPx ?? budget.minPx, H.key].join('|');
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = head + sh.vertexShader
      .replace('#include <uv_pars_vertex>', VERT_PARS + (H.vpars ?? ''))
      .replace('#include <uv_vertex>', '')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (H.vbegin ?? ''))
      .replace('vViewPosition = - mvPosition.xyz;', 'vViewPosition = - mvPosition.xyz;\n' + VERT_MAIN);
    // Lamps that are dark or out of reach cost nothing, so every scene can carry the same number of them.
    let lights = C.lights_fragment_begin.replace('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,');
    if (pom && budget.shadow) lights = lights.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= sShadow;');
    const nb = C.normal_fragment_begin.replace(/v\w+MapUv/g, 'vSUv');
    sh.fragmentShader = head + sh.fragmentShader
      .replace('#include <uv_pars_fragment>', alias + FRAG_PARS + (H.fpars ?? ''))
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LIGHT)
      .replace('#include <map_fragment>', (H.pre ?? '') + TRACE(o) + (H.map ?? grad(C.map_fragment)))
      .replace('#include <roughnessmap_fragment>', H.rough ?? grad(C.roughnessmap_fragment))
      .replace('#include <metalnessmap_fragment>', grad(C.metalnessmap_fragment) + SURFACE + (H.surf ?? ''))
      .replace('#include <normal_fragment_begin>', nb + (H.nbegin ?? '') + '\n#ifdef SH_GEO\nnormal = normalize(normal + sEdgeN * 0.7);\nnonPerturbedNormal = normal;\n#ifdef USE_NORMALMAP_TANGENTSPACE\ntbn[2] = normal;\n#endif\n#endif\n')
      .replace('#include <normal_fragment_maps>', H.normal ?? grad(C.normal_fragment_maps))
      .replace('#include <emissivemap_fragment>', grad(C.emissivemap_fragment) + (H.emit ?? ''))
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + AFTER_LIGHT)
      .replace('#include <aomap_fragment>', grad(C.aomap_fragment) + RIM + (defs.includes('SH_CLIP') ? '\nif (sMiss) discard;\n' : ''));
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// Sets the shared light and weathering of the stage now on screen.
export function applyLight(L = {}) {
  const c = (u, v, k = 1) => u.value.set(v).multiplyScalar(k);
  G.sAge.value.set(L.age ?? 0.5, L.scale ?? 1, L.ground ?? 0, L.grimeH ?? 1.5);
  c(G.sGrime, L.grime ?? 0x2a221a); c(G.sDust, L.dust ?? 0x6a6040); G.sDustK.value = L.dustK ?? 0;
  c(G.sRim, L.rim ?? 0xc8d8ff, L.rimK ?? 0.5);
  c(G.sBounce, L.bounce ?? 0x806040, L.bounceK ?? 0.5);
  c(G.sBounce2, L.bounce2 ?? 0x000000, L.bounce2K ?? 0.3);
  G.sBounceDir.value.copy(L.bounceDir ?? new THREE.Vector3(0, 0, 1)); G.sBounceH.value = L.bounceH ?? 6;
}
