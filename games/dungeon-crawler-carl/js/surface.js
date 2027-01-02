// The surface shader for masonry, floors and structure. Relief is ray-marched through a height map
// (parallax occlusion mapping); on free-standing solids the march runs through the whole volume, so that
// rays slipping past a worn corner are discarded and the silhouette itself is carved.
import * as THREE from './three.js';
import { patch, FINITE_GLSL } from './atmos.js';
import { loadTex, shared } from './model.js';
import { LIGHTS, LQ, withLights, lightKey, onLightChange } from './light.js';
import { SURF } from './props.js';

// name: [relief depth as a share of the tile, family, mean albedo r g b, height of the typical high ground]
const M = {
  ash: [0.012, 'ground', 0.033, 0.026, 0.019, 0.75], asphalt: [0.004, 'ground', 0.07, 0.065, 0.068, 0.78], barn: [0.012, 'wood', 0.13, 0.092, 0.069, 0.88],
  blocks: [0.026, 'masonry', 0.147, 0.099, 0.057, 0.93], brick: [0.016, 'masonry', 0.09, 0.049, 0.03, 0.93], bunker: [0.006, 'concrete', 0.152, 0.117, 0.085, 0.75],
  carpet: [0.004, 'cloth', 0.11, 0.11, 0.11, 0.74], cave: [0.035, 'rock', 0.153, 0.097, 0.056, 0.78], ceilgrid: [0, 'plaster', 0.343, 0.271, 0.221, 1],
  cinder: [0.008, 'masonry', 0.196, 0.143, 0.09, 0.95], citybrick: [0.012, 'masonry', 0.12, 0.072, 0.059, 0.93], cobble: [0.02, 'masonry', 0.101, 0.094, 0.079, 0.92],
  concrete: [0.003, 'concrete', 0.22, 0.185, 0.122, 0.78], corrugated: [0.02, 'metal', 0.105, 0.105, 0.105, 0.93], debris: [0.016, 'ground', 0.079, 0.067, 0.053, 0.69],
  flags: [0.014, 'masonry', 0.137, 0.096, 0.066, 0.93], grate: [0.02, 'metal', 0.088, 0.068, 0.055, 0.84], gravel: [0.018, 'ground', 0.112, 0.085, 0.051, 0.59],
  lino: [0, 'vinyl', 0.423, 0.226, 0.081, 1], marble: [0, 'polish', 0.425, 0.326, 0.187, 1], mud: [0.02, 'ground', 0.077, 0.061, 0.04, 0.81],
  panel: [0.014, 'wood', 0.173, 0.043, 0.03, 0.94], parquet: [0, 'wood', 0.23, 0.129, 0.06, 1], planks: [0.008, 'wood', 0.134, 0.106, 0.075, 0.93],
  plaster: [0, 'plaster', 0.461, 0.415, 0.395, 1], plate: [0.006, 'metal', 0.145, 0.124, 0.086, 0.5], rubber: [0.005, 'vinyl', 0.045, 0.046, 0.057, 0.89],
  rust: [0.006, 'rust', 0.146, 0.109, 0.058, 0.82], slab: [0.008, 'concrete', 0.164, 0.137, 0.104, 0.86], snow: [0.015, 'snow', 0.3, 0.298, 0.307, 0.72],
  tiles: [0.004, 'tile', 0.187, 0.157, 0.142, 1], walltile: [0.005, 'tile', 0.461, 0.429, 0.357, 0.93], wood: [0.012, 'wood', 0.096, 0.078, 0.062, 0.7],
};
// family: [scratches, smudges, edge wear, seam pitch in metres (0 = the scan has its own), corner rounding]
const FAM = {
  masonry: [0, 0.3, 0.8, 0, 1], rock: [0, 0.2, 0.6, 0, 1.4], ground: [0, 0.2, 0.3, 0, 1], concrete: [0.2, 0.5, 1, 4, 0.8], wood: [0.6, 0.6, 0.9, 0, 0.6],
  metal: [1, 1, 1, 1.5, 0.4], rust: [0.5, 0.6, 1, 1.5, 0.5], tile: [0.3, 0.8, 0.6, 0, 0.4], plaster: [0.3, 0.5, 0.9, 0, 0.6], polish: [0.5, 0.6, 0.5, 0, 0.5],
  vinyl: [1, 1, 0.4, 0, 0.5], cloth: [0, 0, 0.2, 0, 0.5], snow: [0, 0, 0, 0, 1],
};
const SEAMLESS = new Set(['corrugated', 'grate', 'slab', 'bunker']); // these scans carry their own joints
const ORGANIC = new Set(['ground', 'rock', 'snow', 'cloth']);

export const hasRelief = n => (M[n]?.[0] || 0) > 0;
/** Whether solids of this surface are carved by the shader at the current quality. */
export const carves = (n, tile) => LQ.pom > 0 && hasRelief(n) && M[n][0] * tile >= (LQ.tier > 1 ? 0.015 : 0.035);
/** Mean linear albedo of a surface spec. */
export const albedoOf = ([n, , tint]) => { const m = M[n] || [0, '', 0.2, 0.2, 0.2]; return [0, 1, 2].map(i => Math.min(0.9, m[2 + i] * tint[i])); };

export const tex = {};
export async function loadSurf(names) {
  await Promise.all(names.filter(n => !tex[n]).map(async n => {
    const [a, m, h] = await Promise.all([loadTex(`t_${n}_a.webp`, true, true), loadTex(`t_${n}_n.webp`, false, true), hasRelief(n) ? loadTex(`t_${n}_h.webp`, false, true) : null]);
    tex[n] = { a, m, h };
  }));
}

const mats = new Map();
export const dropMats = () => { for (const m of mats.values()) m.dispose(); mats.clear(); };
onLightChange(dropMats);

// Patterns painted into floors by the surface shader.
const PATTERNS = {
  rave: `{ vec2 gq = abs(fract(vW.xz / 4.0) - 0.5) * 4.0; float ln = 1.0 - smoothstep(0.03, 0.08, min(gq.x, gq.y));
    float rr = length(vW.xz); float ring = 1.0 - smoothstep(0.05, 0.14, abs(fract(rr / 5.0 + 0.5) - 0.5) * 5.0);
    vec3 hue = 0.5 + 0.5 * cos(6.2831 * (rr * 0.04 - uTime * 0.15 + vec3(0.0, 0.33, 0.67)));
    float pulse = 0.5 + 0.5 * sin(rr * 0.8 - uTime * 4.0);
    alb *= 1.0 - ln * 0.7; gEmit += hue * (ln * 0.06 + ring * 0.5) * (0.2 + pulse); }`,
  court: `{ vec2 q = abs(vW.xz); float ln = 1.0 - smoothstep(0.05, 0.09, min(abs(q.x - 11.0), abs(q.y - 11.0))); ln *= step(max(q.x, q.y), 11.08);
    ln = max(ln, 1.0 - smoothstep(0.05, 0.09, abs(length(vW.xz) - 3.5))); ln = max(ln, (1.0 - smoothstep(0.05, 0.09, q.y)) * step(q.x, 11.0));
    float inner = step(max(q.x, q.y), 11.0); alb = mix(alb * 0.6, alb * vec3(1.1, 1.0, 0.9), inner); alb = mix(alb, vec3(0.75, 0.72, 0.65), ln * (0.5 + 0.5 * nz2.r)); }`,
  lanes: `{ float ln = 1.0 - smoothstep(0.06, 0.1, abs(abs(vW.x) - 6.5)); float hz = step(0.5, fract((vW.x + vW.z) * 1.2)) * step(abs(vW.z - 15.5), 0.4);
    alb = mix(alb, vec3(0.45, 0.32, 0.06), max(ln, hz) * 0.7 * smoothstep(0.25, 0.6, nz2.g + 0.1)); }`,
  ring: `{ float rr = length(vW.xz - vec2(0.0, -2.0)); float ln = 1.0 - smoothstep(0.08, 0.16, abs(rr - 7.5) + (nz2.r - 0.5) * 0.1);
    alb = mix(alb * (0.85 + 0.3 * step(rr, 7.5)), vec3(0.6, 0.55, 0.45), ln * 0.45); }`,
  road: `{ float ln = (1.0 - smoothstep(0.05, 0.08, abs(vW.x))) * step(0.5, fract(vW.z / 7.0)); float edge = 1.0 - smoothstep(0.04, 0.07, abs(abs(vW.x) - 3.1));
    alb = mix(alb, vec3(0.5, 0.36, 0.08), ln * 0.5 * smoothstep(0.3, 0.6, nz2.r)); alb = mix(alb, vec3(0.4), edge * 0.3 * smoothstep(0.35, 0.65, nz2.g));
    float slush = smoothstep(3.6, 5.5, abs(vW.x) + (nz.r - 0.5) * 3.0 + (nz2.g - 0.5)); alb = mix(alb, vec3(0.34, 0.37, 0.44) * (0.7 + 0.6 * nz2.b), slush * 0.7); gWet *= 1.0 - slush; }`,
  embers: `{ float e = smoothstep(0.74, 0.9, nz.g * 0.6 + texture2D(tNoise, wp * 0.7).r * 0.5); gEmit += vec3(1.4, 0.3, 0.04) * e * (0.6 + 0.4 * sin(uTime * 2.0 + wp.x * 3.0)) * smoothstep(0.4, 0.7, nz2.b); }`,
};

const f1 = v => (+v).toFixed(4);

const COMMON = `
varying vec3 vW, vWN; uniform sampler2D tNoise, tWear, tH; uniform vec3 uLich; uniform float uWet, uTime, uGloss, uGrime, uAge, uScroll;
uniform vec4 uRelief; // depth in metres, height gain, tiles per metre, texels per tile
uniform vec4 uFam; // scratches, smudges, edge wear, seam pitch
vec4 gN; float gWet = 0.0; vec3 gEmit = vec3(0.0);
float gLod = 0.0, gD = 0.0, gHit = 1.0, gLevel = 0.0, gFade = 0.0;
vec2 gUv, gDx, gDy;
vec3 gT, gB, gF; // world-space frame of the face that was hit
vec3 gGu, gGv; // change of uv per metre along the face
${FINITE_GLSL}
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hgt(vec2 uv){ return max(min(1.0, textureLod(tH, uv, gLod).r * uRelief.y), gLevel); }
`;

// Marches down through one face. Returns the share of the full depth at which the ray lands.
const PLANAR = steps => `
float march(vec2 uv, vec2 shift, float n) {
  float st = 1.0 / n, t = 0.0, prev = 0.0, gap = 1.0 - hgt(uv), pg = gap;
  if (gap <= 0.001) return 0.0;
  for (int i = 0; i < ${steps}; i++) {
    if (float(i) >= n) break;
    prev = t; pg = gap; t += st;
    gap = (1.0 - t) - hgt(uv + shift * t);
    if (gap <= 0.0) {
      ${steps > 12 ? `for (int j = 0; j < 3; j++) { float m = (prev + t) * 0.5, g = (1.0 - m) - hgt(uv + shift * m); if (g <= 0.0) { t = m; gap = g; } else { prev = m; pg = g; } }` : ''}
      return mix(prev, t, clamp(pg / max(pg - gap, 1e-4), 0.0, 1.0));
    }
  }
  return 1.0;
}`;

const SHADOW = n => n ? `
#define RELIEF
int gBudget = ${n};
float reliefShadow(vec3 L) {
  float up = dot(L, gF);
  if (gD <= 0.0 || gBudget <= 0 || up <= 0.02 || gHit > 0.97) return 1.0;
  gBudget--;
  vec2 sh = vec2(dot(gGu, L), dot(gGv, L)) / max(up, 0.2) * gD * (1.0 - gHit);
  float occ = 0.0;
  for (int i = 1; i <= 5; i++) {
    float t = float(i) / 5.0; t *= t * 0.7 + t * 0.3;
    float ray = mix(gHit, 1.0, t), o = hgt(gUv + sh * t) - ray;
    occ = max(occ, o * (1.0 - t * 0.6) * 7.0);
  }
  return 1.0 - clamp(occ, 0.0, 1.0) * 0.75 * gFade;
}
#define RELIEF_SHADOW(i, dir) reliefShadow(dir)` : '';

const SOLID_VS = `attribute vec4 aCell, aHalf, aRot; varying vec3 vCell, vRay; flat varying vec4 vHalf, vRot; flat varying float vCode;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;
const SOLID_VMAIN = `
vCell = aCell.xyz; vCode = aCell.w; vHalf = aHalf; vRot = aRot;
vec3 eye = cameraPosition - modelMatrix[3].xyz; // sets are only ever moved, never turned
vRay = qrot(vec4(-aRot.xyz, aRot.w), position - eye);`;

const SOLID = `
varying vec3 vCell, vRay; flat varying vec4 vHalf, vRot; flat varying float vCode;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 qinv(vec4 q, vec3 v){ return qrot(vec4(-q.xyz, q.w), v); }
vec3 cH, cOpenP, cOpenN; vec2 cOff; bool cRound; float cTiles, cK = 0.0; uniform float uRound;
float gEdge = 9.0; vec3 gOut = vec3(0.0); vec2 gFace, gSpan;
float bit(float m, float b){ return mod(floor(m / b), 2.0); }
void faceFrame(int ax, float s, out vec3 T, out vec3 B) {
  if (ax == 0) { T = vec3(0.0, 0.0, -s); B = vec3(0.0, -1.0, 0.0); }
  else if (ax == 1) { T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, s); }
  else { T = vec3(s, 0.0, 0.0); B = vec3(0.0, -1.0, 0.0); }
}
vec2 faceUv(vec3 p, int ax, float s) {
  vec2 q = ax == 0 ? vec2(-s * p.z, -p.y) : ax == 1 ? vec2(p.x, s * p.z) : vec2(s * p.x, -p.y);
  return q * uRelief.z + cOff + float(ax) * vec2(0.37, 0.61) + s * 0.23;
}
float radAt(float y){ return mix(cH.x, cH.z, clamp(y / cH.y * 0.5 + 0.5, 0.0, 1.0)); }
vec2 roundUv(vec3 p){ return vec2(atan(p.x, p.z + 1e-6) / 6.2831853 * cTiles, -p.y * uRelief.z) + cOff; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / max(k, 1e-5); return min(a, b) - h * h * k * 0.25; }
float axisF(vec3 p, int ax, float dep, float s, float open) {
  if (open < 0.5) return 1e3;
  if (dep > gD + cK) return dep;
  return dep - (1.0 - hgt(faceUv(p, ax, s))) * gD;
}
// > 0 inside the carved solid
float field(vec3 p, out int ax) {
  if (cRound) {
    float r = length(p.xz), dep = radAt(p.y) - r;
    float f = dep > gD + cK ? dep : dep - (1.0 - hgt(roundUv(p))) * gD;
    float s = p.y < 0.0 ? -1.0 : 1.0, c = axisF(p, 1, cH.y - abs(p.y), s, s > 0.0 ? cOpenP.y : cOpenN.y);
    ax = c < f ? 1 : 3; return smin(f, c, cK);
  }
  vec3 s = step(0.0, p), sg = s * 2.0 - 1.0, dep = cH - abs(p), op = mix(cOpenN, cOpenP, s);
  vec3 f = vec3(axisF(p, 0, dep.x, sg.x, op.x), axisF(p, 1, dep.y, sg.y, op.y), axisF(p, 2, dep.z, sg.z, op.z));
  ax = f.x < f.y ? (f.x < f.z ? 0 : 2) : (f.y < f.z ? 1 : 2);
  return smin(smin(f.x, f.y, cK), f.z, cK);
}
float pick(vec3 v, int i){ return i == 0 ? v.x : i == 1 ? v.y : v.z; }
`;

const solidMain = (steps, carve, hasH) => `
{
  float code = floor(vCode + 0.5); cRound = code > 63.5; float mask = mod(code, 64.0);
  cH = vHalf.xyz; cOff = vec2(vHalf.w * 7.31, vHalf.w * 3.17);
  cOpenP = vec3(bit(mask, 1.0), bit(mask, 4.0), bit(mask, 16.0)); cOpenN = vec3(bit(mask, 2.0), bit(mask, 8.0), bit(mask, 32.0));
  cTiles = max(1.0, floor(6.2831853 * max(cH.x, cH.z) * uRelief.z + 0.5));
  vec3 p = vCell, d = normalize(vRay), cn = qinv(vRot, normalize(vWN));
  vec3 cdx = dFdx(vCell), cdy = dFdy(vCell);
  float foot = max(length(cdx), length(cdy));
  vec3 an = abs(cn);
  int ax = cRound ? (an.y > 0.7 ? 1 : 3) : (an.x > an.y && an.x > an.z ? 0 : an.y > an.z ? 1 : 2);
  float sg = ax == 3 ? 1.0 : (pick(cn, ax) < 0.0 ? -1.0 : 1.0);
  vec3 hitP = p; bool carved = false;
  gLod = max(0.0, log2(foot * uRelief.z * uRelief.w + 1e-6) - 0.5);
  ${carve ? `
  float thin = cRound ? min(cH.x, cH.z) * 0.3 : min(min(cOpenP.x + cOpenN.x > 0.5 ? cH.x : 9.0, cOpenP.y + cOpenN.y > 0.5 ? cH.y : 9.0), cOpenP.z + cOpenN.z > 0.5 ? cH.z : 9.0) * 0.35;
  gD = min(uRelief.x, thin) * gFade; cK = gD * uRound;
  if (gD > foot * 0.75) {
    carved = true;
    float shell = gD + cK * 0.5;
    if (!cRound) {
      vec3 dd = d + (1.0 - step(1e-5, abs(d))) * 1e-5, inv = 1.0 / dd;
      vec3 far = mix(-cH, cH, step(0.0, dd)), tf = (far - p) * inv;
      float tExit = max(min(tf.x, min(tf.y, tf.z)), 0.0);
      int ex = tf.x < tf.y ? (tf.x < tf.z ? 0 : 2) : (tf.y < tf.z ? 1 : 2);
      bool closed = pick(mix(cOpenN, cOpenP, step(0.0, dd)), ex) < 0.5;
      vec3 lo = -cH + shell * cOpenN - (1.0 - cOpenN), hi = cH - shell * cOpenP + (1.0 - cOpenP);
      vec3 ta = (lo - p) * inv, tb = (hi - p) * inv, tn = min(ta, tb), tx = max(ta, tb);
      float tIn = max(max(tn.x, tn.y), max(tn.z, 0.0)), tOut = min(tx.x, min(tx.y, tx.z));
      bool core = tIn <= tOut;
      float tEnd = min(core ? tIn : tExit, gD * 14.0);
      // well inside the face only its own relief matters
      vec3 q = p + d * tEnd, own = vec3(float(ax == 0), float(ax == 1), float(ax == 2));
      vec3 room = min(mix(vec3(1e3), cH - max(p, q), cOpenP), mix(vec3(1e3), cH + min(p, q), cOpenN)) + own * 1e3;
      float open = sg > 0.0 ? pick(cOpenP, ax) : pick(cOpenN, ax);
      if (core && min(room.x, min(room.y, room.z)) > shell && open > 0.5) {
        vec3 T, B; faceFrame(ax, sg, T, B);
        float into = max(-pick(d, ax) * sg, 0.12);
        vec2 uv0 = faceUv(p, ax, sg), shift = vec2(dot(d, T), dot(d, B)) / into * gD * uRelief.z;
        float n = floor(mix(${f1(steps)}, ${f1(Math.max(4, steps / 3))}, into) * (0.5 + 0.5 * gFade));
        float t = march(uv0, shift, max(n, 3.0));
        hitP = p + d * (t * gD / into); gHit = 1.0 - t;
      } else {
        float n = clamp(floor(tEnd / gD * ${f1(steps / 5)}), 6.0, ${f1(steps)}), st = tEnd / n, t = 0.0, prev = 0.0; int a2 = ax;
        float f = field(p, a2); bool hit = f >= 0.0;
        for (int i = 0; i < ${steps}; i++) {
          if (hit || float(i) >= n) break;
          prev = t; t += st; f = field(p + d * t, a2); hit = f >= 0.0;
        }
        if (hit) {
          for (int j = 0; j < ${steps > 12 ? 5 : 3}; j++) { float m = (prev + t) * 0.5; int a3; if (field(p + d * m, a3) >= 0.0) { t = m; a2 = a3; } else prev = m; }
          ax = a2;
        } else if (!core && !closed) discard;
        else { field(p + d * t, a2); ax = a2; }
        hitP = p + d * t; sg = pick(hitP, ax) < 0.0 ? -1.0 : 1.0;
        gHit = clamp(1.0 - (pick(cH, ax) - abs(pick(hitP, ax))) / gD, 0.0, 1.0);
      }
    } else {
      // a tapered column: find where the ray enters and leaves the true round
      float rm = (cH.x + cH.z) * 0.5, sl = (cH.z - cH.x) / (2.0 * cH.y);
      vec3 o = p - d * (max(cH.x, cH.z) * 0.5 + 0.05);
      float r0 = rm + sl * o.y, rs = sl * d.y;
      float A = dot(d.xz, d.xz) - rs * rs, Bq = dot(o.xz, d.xz) - r0 * rs, C = dot(o.xz, o.xz) - r0 * r0, disc = Bq * Bq - A * C;
      if (A > 1e-3) {
      if (disc < 0.0) discard;
      float sq = sqrt(disc), t0 = (-Bq - sq) / A, t1 = (-Bq + sq) / A;
      if (t1 < t0) { float w = t0; t0 = t1; t1 = w; }
      float iy = 1.0 / (abs(d.y) < 1e-5 ? 1e-5 : d.y), ya = (-cH.y - o.y) * iy, yb = (cH.y - o.y) * iy;
      float y0 = min(ya, yb), y1 = max(ya, yb);
      bool capIn = y0 > t0, capOut = y1 < t1;
      float capOpenIn = d.y < 0.0 ? cOpenP.y : cOpenN.y, capOpenOut = d.y < 0.0 ? cOpenN.y : cOpenP.y;
      t0 = max(t0, y0); t1 = min(t1, y1);
      if (t1 <= t0) { if (capIn && capOpenIn < 0.5) { t0 = t1 = length(p - o); } else discard; }
      // the always-solid core
      float rc = r0 - shell, Cc = dot(o.xz, o.xz) - rc * rc, Bc = dot(o.xz, d.xz) - rc * rs, dc = Bc * Bc - A * Cc;
      float tc = dc > 0.0 ? (-Bc - sqrt(dc)) / A : 1e9;
      float ca = (-cH.y + shell * cOpenN.y - o.y) * iy, cb = (cH.y - shell * cOpenP.y - o.y) * iy;
      tc = max(tc, min(ca, cb)); bool core = dc > 0.0 && tc < min(max(ca, cb), t1) && tc > t0 - 1e-3;
      if (capIn && capOpenIn < 0.5) { core = true; tc = t0; }
      float tEnd = min(core ? max(tc, t0) : t1, t0 + gD * 14.0);
      float n = clamp(floor((tEnd - t0) / gD * ${f1(steps / 5)}), 6.0, ${f1(steps)}), st = (tEnd - t0) / n, t = t0, prev = t0; int a2 = ax;
      bool hit = field(o + d * t, a2) >= 0.0;
      for (int i = 0; i < ${steps}; i++) {
        if (hit || float(i) >= n) break;
        prev = t; t += st; hit = field(o + d * t, a2) >= 0.0;
      }
      if (hit) { for (int j = 0; j < ${steps > 12 ? 5 : 3}; j++) { float m = (prev + t) * 0.5; int a3; if (field(o + d * m, a3) >= 0.0) { t = m; a2 = a3; } else prev = m; } }
      else if (!core && !(capOut && capOpenOut < 0.5)) discard;
      else field(o + d * t, a2);
      ax = a2; hitP = o + d * t; sg = hitP.y < 0.0 ? -1.0 : 1.0;
      gHit = clamp(1.0 - (ax == 3 ? radAt(hitP.y) - length(hitP.xz) : cH.y - abs(hitP.y)) / gD, 0.0, 1.0);
      } else { carved = false; gD = 0.0; }
    }
  } else gD = 0.0;` : ''}
  vec3 T, B, N;
  if (ax == 3) {
    vec2 rr = normalize(hitP.xz + 1e-6); float sl = (cH.z - cH.x) / (2.0 * cH.y);
    N = normalize(vec3(rr.x, -sl, rr.y)); T = vec3(rr.y, 0.0, -rr.x); B = vec3(0.0, -1.0, 0.0);
    gUv = roundUv(hitP);
    float ku = cTiles / (6.2831853 * max(radAt(hitP.y), 0.05));
    gGu = qrot(vRot, T) * ku; gGv = qrot(vRot, B) * uRelief.z;
    gEdge = min(cOpenP.y > 0.5 ? cH.y - hitP.y : 9.0, cOpenN.y > 0.5 ? hitP.y + cH.y : 9.0);
    gOut = qrot(vRot, vec3(0.0, hitP.y < 0.0 ? -1.0 : 1.0, 0.0));
    gFace = vec2(atan(hitP.x, hitP.z) * radAt(0.0), hitP.y); gSpan = vec2(99.0, cH.y * 2.0);
  } else {
    faceFrame(ax, sg, T, B); N = vec3(0.0); if (ax == 0) N.x = sg; else if (ax == 1) N.y = sg; else N.z = sg;
    gUv = faceUv(hitP, ax, sg); gGu = qrot(vRot, T) * uRelief.z; gGv = qrot(vRot, B) * uRelief.z;
    if (cRound) { float r = length(hitP.xz); gEdge = radAt(hitP.y) - r; gOut = qrot(vRot, vec3(hitP.x, 0.0, hitP.z) / max(r, 1e-4)); gFace = hitP.xz; gSpan = vec2(cH.x * 2.0); }
    else {
      vec3 dp = mix(vec3(9.0), cH - hitP, cOpenP), dn = mix(vec3(9.0), cH + hitP, cOpenN), own = abs(N) * 9.0;
      dp += own; dn += own; vec3 e = min(dp, dn), dir = step(dp, dn) * 2.0 - 1.0;
      int ea = e.x < e.y ? (e.x < e.z ? 0 : 2) : (e.y < e.z ? 1 : 2);
      gEdge = pick(e, ea); vec3 ov = vec3(float(ea == 0), float(ea == 1), float(ea == 2)); gOut = qrot(vRot, ov * dir);
      gFace = vec2(dot(hitP, T), dot(hitP, B)); gSpan = 2.0 * vec2(dot(cH, abs(T)), dot(cH, abs(B)));
    }
  }
  gEdge = max(gEdge, 0.0);
  gDx = vec2(dot(cdx, T), dot(cdx, B)) * uRelief.z; gDy = vec2(dot(cdy, T), dot(cdy, B)) * uRelief.z;
  gT = qrot(vRot, T); gB = qrot(vRot, B); gF = carved ? qrot(vRot, N) : normalize(vWN);
  ${hasH ? 'if (!carved) gHit = hgt(gUv);' : ''}
}`;

const flatMain = (steps, hasH) => `
{
  vec3 N = normalize(vWN), q0 = dFdx(vW), q1 = dFdy(vW); vec2 uv = vMapUv; gDx = dFdx(uv); gDy = dFdy(uv);
  vec3 fn = cross(q0, q1); fn = dot(fn, fn) > 1e-20 ? normalize(fn) : N; if (dot(fn, N) < 0.0) fn = -fn;
  vec3 r1 = cross(q1, fn), r2 = cross(fn, q0); float det = dot(q0, r1); det = abs(det) < 1e-16 ? 1e-16 : det;
  gGu = (r1 * gDx.x + r2 * gDy.x) / det; gGv = (r1 * gDx.y + r2 * gDy.y) / det;
  gT = gGu / max(length(gGu), 1e-6); gB = gGv / max(length(gGv), 1e-6); gF = N; gUv = uv;
  ${hasH ? `gLod = max(0.0, log2(max(length(gDx), length(gDy)) * uRelief.w + 1e-6) - 0.5);
  ${steps ? `float k = max(length(gGu), 1e-4); gD = uRelief.x * gFade;
  if (gD * k > 0.0 && gFade > 0.01) {
    vec3 d = -normalize(cameraPosition - vW); float into = max(-dot(d, fn), 0.14);
    vec2 shift = vec2(dot(gGu, d), dot(gGv, d)) / into * gD;
    float n = max(3.0, floor(mix(${f1(steps)}, ${f1(Math.max(4, steps / 3))}, into) * (0.4 + 0.6 * gFade)));
    float t = march(uv, shift, n); gUv = uv + shift * t; gHit = 1.0 - t;
  } else { gD = 0.0; gHit = hgt(uv); }` : 'gHit = hgt(uv);'}` : ''}
}`;

/** spec: [texture, metres per tile, tint, gloss?, { tinted, pattern, grime, wet, seams }?] */
export function surf(spec, kind, def, solid = false) {
  const [name, tile, tint, gl, o = {}] = spec;
  const floor = kind === 'floor', [rel, fam, , , , top] = M[name] || [0, 'plaster', 0, 0, 0, 1], F = FAM[fam];
  const wet = floor ? (o.wet ?? def.wet) : 0, lich = (kind === 'wall' || (kind === 'ceil' && def.ceilLich)) && !o.clean && def.lichen, gloss = floor ? (gl ?? def.gloss ?? 0) : 0;
  const pat = floor ? (o.pattern ?? def.pattern ?? '') : '', grime = o.grime ?? (kind === 'wall' ? def.grime ?? 0 : 0), tinted = !!o.tinted, band = kind === 'wall' && !o.clean ? def.band : null;
  const seams = o.seams ?? def.seams?.[kind] ?? (SEAMLESS.has(name) || kind === 'ceil' ? 0 : F[3]);
  const key = [name, tile, kind, tint, wet, lich, def.amb, gloss, pat, grime, tinted, band && JSON.stringify(band), seams, solid, lightKey()].join('|');
  if (mats.has(key)) return mats.get(key);
  const t = tex[name], tier = LQ.tier, hasH = !!t.h && tier > 0;
  const depth = Math.min(rel * tile, kind === 'floor' ? 0.07 : 0.16) * (kind === 'ceil' ? 0.7 : 1);
  const carve = solid && hasH && carves(name, tile);
  const steps = !hasH || !LQ.pom || (solid && !carve) || (kind === 'ceil' && tier < 3) || (tier < 2 && depth < 0.03) ? 0 : LQ.pom;
  const shadow = steps ? LQ.selfShadow : 0;
  const metal = fam === 'metal' || fam === 'rust', scatter = fam === 'snow' || fam === 'polish' || fam === 'cloth';
  const m = new THREE.MeshStandardMaterial({ map: t.a, normalMap: t.m, vertexColors: true, roughness: 1, metalness: name === 'plate' ? 0.5 : name === 'corrugated' ? 0.3 : 0, color: new THREE.Color(...tint) });
  // carved solids keep their high ground at the hull, so that they hold their size
  const gain = carve ? 1 / Math.max(0.6, top) : 1 / Math.min(1, top + 0.15);
  const u = { tNoise: { value: tex.noise }, uScroll: SURF.uScroll, tWear: SURF.tWear, uAge: SURF.uAge, tH: { value: t.h || tex.noise }, uLich: { value: new THREE.Color(...(lich || [0, 0, 0])) }, uWet: { value: wet }, uGloss: { value: gloss }, uGrime: { value: grime },
    uRelief: { value: new THREE.Vector4(carve ? depth * 1.25 : depth, gain, 1 / tile, t.h ? t.h.image.width : 256) }, uFam: { value: new THREE.Vector4(F[0], F[1], F[2], seams) }, uRound: { value: F[4] } };
  if (band) Object.assign(u, { uBand: { value: new THREE.Color(...band.col) }, uBand2: { value: new THREE.Color(...(band.col2 || band.col)) }, uBandY: { value: new THREE.Vector2(band.y, band.y2 ?? band.y) } });
  const reach = LQ.reach * (solid ? 1.2 : 1) * (depth < 0.02 ? 0.6 : 1);
  const variant = `surf${kind}${wet ? 'w' : ''}${gloss ? 'g' : ''}${lich ? 'l' : ''}${pat}${grime ? 'd' : ''}${tinted ? 't' : ''}${band ? 'b' : ''}${solid ? 'S' : ''}${hasH ? 'H' : ''}${steps}${reach}${depth > 0.025 ? 'D' : ''}${seams ? 'J' : ''}${def.style === 'stairs' ? 'Z' : ''}${fam}${lightKey()}`;
  patch(m, variant, sh => {
    Object.assign(sh.uniforms, u, LIGHTS, { uTime: shared.uTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN;\n${solid ? SOLID_VS : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = mat3(modelMatrix) * objectNormal;\n${solid ? SOLID_VMAIN : ''}`);
    sh.fragmentShader = withLights(sh.fragmentShader, { scatter, pre: SHADOW(shadow) }).replace('#include <common>', `#include <common>
${COMMON}
${band ? 'uniform vec3 uBand, uBand2; uniform vec2 uBandY;' : ''}
${steps ? PLANAR(steps) : ''}
${solid ? SOLID : ''}`)
      .replace('#include <map_fragment>', `
float camD = length(cameraPosition - vW);
gFade = 1.0 - smoothstep(${f1(reach * 0.6)}, ${f1(reach)}, camD);
vec2 wp = abs(vWN.y) > 0.5 ? vec2(vW.x, vW.z + uScroll) : vec2(vW.x + vW.z + uScroll, vW.y); // rides scroll the world past the bike
${tier ? 'float px = max(length(dFdx(vW)), length(dFdy(vW)));' : ''}
vec3 nz = texture2D(tNoise, wp * 0.045).rgb; vec3 nz2 = texture2D(tNoise, wp * 0.23 + 0.3).rgb;
${wet ? `float pool = smoothstep(0.56 - uWet * 0.25, 0.8 - uWet * 0.25, nz.b * 0.85 + nz2.g * 0.18) * min(1.0, uWet * 1.5);
${hasH && depth > 0.025 ? 'gLevel = smoothstep(0.05, 0.95, pool) * 1.02;' : 'gWet = pool;'}` : ''}
${solid ? solidMain(steps, carve, hasH) : flatMain(steps, hasH)}
${wet && hasH && depth > 0.025 ? `// water stands in the hollows first
{ float raw = min(1.0, textureLod(tH, gUv, gLod + 1.5).r * uRelief.y); gWet = max(smoothstep(-0.1, 0.25, gLevel - raw) * smoothstep(0.1, 0.5, pool), pool * 0.6); }` : ''}
${carve ? 'vec3 alb = textureGrad(map, gUv, gDx, gDy).rgb; gN = textureGrad(normalMap, gUv, gDx, gDy);' : 'vec3 alb = texture2D(map, gUv).rgb; gN = texture2D(normalMap, gUv);'}
${floor && (ORGANIC.has(fam) || !hasH) ? 'alb = mix(alb, texture2D(map, mat2(0.8, 0.6, -0.6, 0.8) * gUv * 0.61).rgb, 0.35 * smoothstep(0.35, 0.65, nz.g));' : ''}
alb *= 0.72 + 0.56 * nz.r;
float cav = ${hasH ? 'mix(0.55, 1.0, smoothstep(0.05, 0.75, gHit))' : '1.0'}, hollow = ${hasH ? '1.0 - smoothstep(0.15, 0.6, gHit)' : '0.0'};
float rAdd = 0.0, mAdd = 0.0, rSet = -1.0, rMix = 0.0; vec3 bend = vec3(0.0);
${tier ? `vec3 wr = texture2D(tWear, wp * 0.45 + 0.21).rgb;
// imperfections
float scr = wr.r * uFam.x; rAdd = (wr.g - 0.5) * 0.3 * uFam.y + scr * 0.2; alb *= 1.0 + scr * ${gloss ? '0.06' : '0.15'};
// dirt settles in the hollows
alb *= mix(vec3(1.0), vec3(0.72, 0.66, 0.6), hollow * uAge * 0.8);` : 'vec3 wr = vec3(0.0, 0.5, 0.5);'}
${seams && tier ? `{ // joints between panels
  ${solid ? 'vec2 cnt = max(vec2(1.0), floor(gSpan / uFam.w + 0.5)), cell = gSpan / cnt, sq = (gFace + gSpan * 0.5) / cell;' : `vec2 cell = vec2(uFam.w, uFam.w * ${floor ? '1.0' : '0.75'}), sq = wp / cell;`}
  vec2 id = floor(sq), f = (sq - id) * cell, sd = min(f, cell - f);
  ${solid ? 'sd = mix(vec2(9.0), sd, step(cell * 0.75, gSpan * 0.5 - abs(gFace)));' : ''}
  float s = min(sd.x, sd.y), wdt = max(${metal ? '0.006' : '0.008'}, px * 0.7), fade = 1.0 - smoothstep(0.02, 0.08, px);
  float groove = (1.0 - smoothstep(wdt * 0.5, wdt * 1.5, s)) * fade, lip = (1.0 - smoothstep(0.0, wdt * 4.0, s)) * fade;
  vec2 dir = sd.x < sd.y ? vec2(f.x < cell.x * 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, f.y < cell.y * 0.5 ? -1.0 : 1.0);
  ${solid ? 'bend += (gT * dir.x + gB * dir.y) * lip * 0.6;' : 'bend += (abs(vWN.y) > 0.5 ? vec3(dir.x, 0.0, dir.y) : vec3(dir.x * abs(vWN.z), dir.y, dir.x * abs(vWN.x))) * lip * 0.6;'}
  alb *= (1.0 - groove * ${metal ? '0.45' : '0.32'}) * (0.95 + 0.1 * h21(id)); cav *= 1.0 - groove * 0.4; rAdd += groove * 0.3 + (h21(id + 7.0) - 0.5) * 0.08;
  ${metal ? `vec2 rv = vec2(min(f.x, cell.x - f.x), (fract(f.y / 0.25) - 0.5) * 0.25 + 0.04) - 0.04; float rl = length(rv), rf = 1.0 - smoothstep(0.006, 0.02, px);
  float head = (1.0 - smoothstep(0.01, 0.016, rl)) * rf; alb *= 1.0 + head * 0.5 - (1.0 - smoothstep(0.016, 0.024, rl)) * rf * (1.0 - head) * 0.4; rAdd -= head * 0.2;` : ''}
}` : ''}
${solid && tier ? `{ // worn arrises
  float reachE = (0.03 + 0.06 * uAge) * clamp(min(gSpan.x, gSpan.y) * 1.5, 0.3, 1.2);
  float near = 1.0 - smoothstep(0.0, reachE, gEdge);
  float worn = smoothstep(0.42, 0.58, (wr.b - 0.5) * 1.1 + (nz2.r - 0.5) * 0.6 + near * 0.75) * step(0.001, near) * uFam.z * (0.5 + 0.5 * uAge);
  ${metal ? 'alb = mix(alb, vec3(0.5, 0.48, 0.46) / max(diffuse, vec3(0.3)), worn * 0.8); mAdd = worn; rSet = 0.3; rMix = worn * 0.8;'
    : fam === 'wood' ? 'alb = mix(alb, alb * 1.6 + vec3(0.06, 0.045, 0.03), worn * 0.75); rSet = 0.5; rMix = worn * 0.6;'
    : 'alb = mix(alb, alb * 1.5 + 0.04, worn * 0.7); rSet = 0.85; rMix = worn * 0.5;'}
  ${carve ? '' : 'bend += gOut * (1.0 - smoothstep(0.0, max(0.025, px * 2.0), gEdge)) * 0.5;'}
}` : ''}
${band ? `{ float l = dot(alb, vec3(0.33)); float chip = smoothstep(0.2, 0.3, nz2.r + 0.12 - uGrime * 0.15${tier ? ' + (wr.b - 0.5) * 0.5 * uGrime - hollow * 0.1' : ''});
  alb = mix(alb, uBand * (0.55 + l * 1.6), (1.0 - step(uBandY.x, vW.y)) * chip); alb = mix(alb, uBand2 * (0.55 + l * 1.6), step(uBandY.x, vW.y) * (1.0 - step(uBandY.y, vW.y)) * chip); }` : ''}
${kind === 'wall' ? 'alb *= mix(0.55, 1.0, smoothstep(0.0, 1.6 + nz2.r, vW.y));' : ''}
${kind === 'trim' && tier && def.style !== 'stairs' ? 'alb *= mix(1.0 - 0.35 * uAge, 1.0, smoothstep(0.0, 0.8 + nz2.r, vW.y));' : ''}
${grime ? `{ float st = texture2D(tNoise, vec2(wp.x * 0.2, wp.y * 0.07)).g; float gm = smoothstep(0.5, 0.85, st * 0.5 + nz.b * 0.6 + hollow * 0.12); alb *= mix(vec3(1.0), vec3(0.55, 0.5, 0.44), gm * uGrime); rAdd += gm * uGrime * 0.15; }` : ''}
${wet ? 'alb *= 1.0 - gWet * 0.4;' : ''}
${PATTERNS[pat] || ''}
${lich ? `float lm = smoothstep(0.68, 0.84, nz.g * 0.75 + nz2.b * 0.4 + hollow * 0.05)${kind === 'wall' ? ' * smoothstep(0.2, 1.5, vW.y)' : ''};
float sp = smoothstep(0.52, 0.78, texture2D(tNoise, wp * 1.7).r) * smoothstep(0.3, 0.7, texture2D(tNoise, wp * 0.7 + 0.5).g);
float vein = 1.0 - smoothstep(0.0, 0.06, abs(texture2D(tNoise, wp * 0.5 + 0.7).b - 0.5));
gEmit = uLich * lm * (0.06 + sp * 0.9 + vein * 0.5) * (0.75 + 0.25 * sin(uTime * 1.3 + wp.x));
alb = mix(alb, uLich * 0.22, lm * 0.55);` : ''}
diffuseColor.rgb *= alb;${tinted ? ' diffuseColor.rgb *= vColor.rgb;' : ''}
${scatter ? `gScatter = ${fam === 'snow' ? 'vec3(0.5, 0.65, 0.9)' : fam === 'polish' ? 'vec3(0.35, 0.3, 0.28)' : 'vec3(0.25)'};` : ''}`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(gN.b + rAdd, 0.25, 1.0);
${gloss ? 'roughnessFactor = clamp(mix(mix(clamp(gN.b, 0.25, 1.0), 0.12, gWet), 0.2, uGloss * 0.7) + rAdd * 0.15, 0.1, 1.0);'
    : 'roughnessFactor = mix(mix(roughnessFactor, max(rSet, 0.0), rMix), 0.12, gWet);'}`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, mAdd * 0.9);')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(mat3(viewMatrix) * gF); vec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', `{ vec2 nxy = (gN.xy * 2.0 - 1.0) * (1.0 - gWet * 0.9); vec3 wn = gT * nxy.x + gB * nxy.y + gF * sqrt(max(0.05, 1.0 - dot(nxy, nxy))) + bend;
  wn = dot(wn, wn) > 1e-8 ? normalize(wn) : gF; normal = normalize(mat3(viewMatrix) * wn); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmit;')
      .replace('#include <aomap_fragment>', `float vao = ${tinted ? '1.0' : 'vColor.r'}; cav = mix(cav, 1.0, gWet * 0.7);
reflectedLight.indirectDiffuse *= vao * cav; reflectedLight.indirectSpecular *= vao * cav${floor ? (gloss ? (tier >= 3 ? ' * mix(0.45, 0.22, uGloss)' : ' * mix(0.7, 0.45, uGloss)') : tier >= 3 ? ' * 0.45' : ' * 0.7') : ''}; reflectedLight.directDiffuse *= mix(1.0, cav, 0.5); // on floors, screen-space reflections supply the rest
${solid && tier ? 'reflectedLight.indirectDiffuse += rimLight(nonPerturbedNormal, geometryViewDir, diffuseColor.rgb, 0.12) * vao;' : ''}
practical(vW, vao * mix(1.0, cav, ${shadow ? '0.45' : '0.7'}));`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, vec3(0.0));${wet || gloss ? `\ngl_FragColor.a = 1.0 - clamp(max(gWet * 0.9, uGloss * (0.6 + 0.8 * nz2.r)${tier ? ' * (1.0 - scr * 0.3)' : ''}) + (uWet > 0.0 ? 0.12 * uWet * nz2.g : 0.0), 0.0, 0.95);` : ''}`);
  });
  mats.set(key, m); return m;
}
