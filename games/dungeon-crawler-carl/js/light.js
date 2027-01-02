// Lighting shared by every PBR surface: practical lights, the light they bounce off floor and walls,
// scattering under the surface, rim light, and the photographed environments (HDRIs) that fill each set.
import * as THREE from './three.js';
import { loadPixels, shared } from './model.js';

export const MAXL = 16;
/** What the current quality preset pays for. `tier` 0..3 scales surface detail. */
export const LQ = { n: 12, tier: 3, pom: 24, reach: 26, selfShadow: 2, key: '12' };
const drops = [];
export const onLightChange = f => drops.push(f);
export function setLighting(q) {
  const o = { n: q.lights, tier: q.tier ?? 3, pom: q.pom ?? 0, reach: q.reach ?? 20, selfShadow: q.selfShadow ?? 0 };
  const key = Object.values(o).join('.');
  if (key === LQ.key) return;
  Object.assign(LQ, o, { key });
  for (const f of drops) f();
}
export const lightCount = () => LQ.n;
/** Names the shader variant for the current preset. */
export const lightKey = () => LQ.key;

export const LIGHTS = {
  uLP: { value: Array.from({ length: MAXL }, () => new THREE.Vector4(0, -999, 0, 0.001)) },
  uLC: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, // colour, and how sharply it reflects
  uLB: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, // light leaving the floor beneath: colour, and the floor's height
  uWallB: { value: new THREE.Color(0.05, 0.05, 0.05) }, // share of a light that the walls throw back
  uRim: shared.uRim, uRimDir: shared.uRimDir,
};

/** Declarations every lit shader starts with. */
export const LIGHT_PARS = `
vec3 gScatter = vec3(0.0); // light that travels under the surface, per channel
float gThrough = 0.0; // how much of a light behind shines through thin parts
`;

/** three's BRDF, extended with subsurface scattering. */
export const BRDF = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  `reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
#ifdef SCATTER
  {
    float nl = dot(geometryNormal, directLight.direction);
    float wrap = saturate((nl + 0.5) / 1.5);
    vec3 under = max(vec3(wrap * wrap) - dotNL, 0.0) * gScatter;
    float back = saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * 0.35)));
    back *= back; back *= back;
    reflectedLight.directDiffuse += (under * 0.55 + gScatter * (back * gThrough)) * directLight.color * material.diffuseColor;
  }
#endif`);

// Practical lighting for phones: Lambert and a compact GGX lobe, evaluated in world space.
const LEAN_GLSL = () => `
uniform vec4 uLP[${MAXL}]; uniform vec4 uLC[${MAXL}]; uniform vec4 uLB[${MAXL}]; uniform vec3 uWallB, uRim, uRimDir;
void practicalL(vec3 w, float ao, vec3 gn, PhysicalMaterial pm, inout ReflectedLight rl) {
  vec3 wn = gn * mat3(viewMatrix), v = normalize(cameraPosition - w), dif = vec3(0.0), spc = vec3(0.0), ind = vec3(0.0), wal = vec3(0.0);
  float down = saturate(0.55 - wn.y * 0.6), r0 = max(pm.roughness, 0.24), r1 = max(pm.roughness, 0.6), nv = max(dot(wn, v), 0.05);
  for (int i = 0; i < ${LQ.n}; i++) {
    vec3 d = uLP[i].xyz - w; float r = uLP[i].w, dd = dot(d, d);
    if (dd > r * r) continue;
    float f = 1.0 - dd / (r * r), att = f * f / (1.0 + dd * 0.12);
    vec3 dir = d * inversesqrt(dd + 1e-6), c = uLC[i].rgb * (0.84 * att);
    float ndl = dot(wn, dir), nl = max(ndl, 0.0);
    dif += c * nl;
#ifdef SCATTER
    float wrap = saturate((ndl + 0.5) / 1.5); dif += c * gScatter * (max(wrap * wrap - nl, 0.0) * 0.55 * PI);
#endif
    float ro = mix(r1, r0, uLC[i].a), a = ro * ro, a2 = a * a;
    vec3 h = normalize(dir + v); float nh = max(dot(wn, h), 0.0), q = nh * nh * (a2 - 1.0) + 1.0;
    float fr = 1.0 - max(dot(v, h), 0.0); fr *= fr; fr *= fr;
    vec3 F = pm.specularColor + (1.0 - pm.specularColor) * fr;
    spc += c * F * (1.0 + ro * 0.6) * (nl * a2 / (q * q) * 0.25 / max(mix(2.0 * nl * nv, nl + nv, a), 0.05)); // GGX with the height-correlated visibility term
    ind += uLB[i].rgb * (down * f / (dd + 3.0));
    wal += uLC[i].rgb * (f * f * (0.65 - 0.35 * ndl) / (1.0 + dd * 0.03));
  }
  spc /= 1.0 + max(spc.r, max(spc.g, spc.b)) * 0.15;
  rl.directDiffuse += dif * pm.diffuseColor * ao; rl.directSpecular += spc * ao;
  rl.indirectDiffuse += (ind + wal * uWallB) * pm.diffuseColor * ao;
}
#define practical(w, ao) practicalL(w, ao, geometryNormal, material, reflectedLight)
`;
const RIM_GLSL = `
// A kicker from behind the subject that lifts silhouettes off the background.
vec3 rimLight(vec3 gn, vec3 gv, vec3 alb, float k) {
  float fr = 1.0 - saturate(dot(gn, gv));
  float side = saturate(dot(gn * mat3(viewMatrix), uRimDir) * 0.6 + 0.5);
  return uRim * (fr * fr * fr * side * k) * (0.35 + alb * 1.5);
}
`;
export const LIGHT_GLSL = () => (LQ.tier < 2 ? LEAN_GLSL() : FULL_GLSL()) + RIM_GLSL;
// Each practical light is shaded by the same GGX and Lambert BRDF as every other light. The lobe is kept a little
// broad, because flames and lamps are area sources, and the brightest peaks are rolled off.
const FULL_GLSL = () => `
uniform vec4 uLP[${MAXL}]; uniform vec4 uLC[${MAXL}]; uniform vec4 uLB[${MAXL}]; uniform vec3 uWallB, uRim, uRimDir;
#ifndef RELIEF_SHADOW
#define RELIEF_SHADOW(i, dir) 1.0
#endif
void practicalL(vec3 w, float ao, vec3 gp, vec3 gn, vec3 gv, vec3 gc, PhysicalMaterial pm, inout ReflectedLight rl) {
  ReflectedLight pl = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
  float sharp = max(pm.roughness, 0.24), soft = max(pm.roughness, 0.6);
  IncidentLight il; il.visible = true;
  mat3 toView = mat3(viewMatrix);
  vec3 wn = gn * toView, fromFloor = vec3(0.0), fromWalls = vec3(0.0);
  for (int i = 0; i < ${LQ.n}; i++) {
    vec3 d = uLP[i].xyz - w; float r = uLP[i].w; float dd = dot(d, d);
    if (dd > r * r) continue;
    float f = 1.0 - dd / (r * r), att = f * f / (1.0 + dd * 0.12);
    vec3 dir = d / (sqrt(dd) + 1e-4);
    float ndl = dot(wn, dir);
#ifndef SCATTER
    if (ndl > 0.0)
#endif
    {
      il.direction = toView * dir; il.color = uLC[i].rgb * (0.84 * PI * att);
#ifdef RELIEF
      if (att * ndl > 0.02) il.color *= RELIEF_SHADOW(i, dir);
#endif
      pm.roughness = mix(soft, sharp, uLC[i].a);
      RE_Direct(il, gp, gn, gv, gc, pm, pl);
    }
    // bounce: the lit patch of floor under the lamp shines back up, and the walls around return a softer share
    vec3 b = vec3(d.x * 0.6, uLB[i].w - 0.6 - w.y, d.z * 0.6); float bb = dot(b, b) + 3.0;
    float face = saturate(dot(wn, b) * inversesqrt(bb) * 0.8 + 0.2) * saturate((w.y - uLB[i].w) * 4.0 + 0.15);
    fromFloor += uLB[i].rgb * (face * f / bb);
    fromWalls += uLC[i].rgb * (f * f * (0.65 - 0.35 * ndl) / (1.0 + dd * 0.03));
  }
  vec3 ps = pl.directSpecular; ps /= 1.0 + max(ps.r, max(ps.g, ps.b)) * 0.15;
  rl.directDiffuse += pl.directDiffuse * ao; rl.directSpecular += ps * ao;
  rl.indirectDiffuse += (fromFloor + fromWalls * uWallB) * pm.diffuseColor * ao;
}
#define practical(w, ao) practicalL(w, ao, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight)
`;
/** Adds the practical lights to a PBR shader. `scatter` turns on subsurface scattering; `pre` may define RELIEF_SHADOW. */
export const withLights = (fs, { scatter = false, pre = '' } = {}) => fs
  .replace('#include <common>', `#include <common>\n${scatter ? '#define SCATTER\n' : ''}${LIGHT_PARS}`)
  .replace('#include <lights_physical_pars_fragment>', `${BRDF}\n${pre}\n${LIGHT_GLSL()}`);

// ------------------------------------------------------------------ environments
const envs = {};
const LOG = new Float32Array(256).map((_, i) => 2 ** (i / 255 * 16 - 10));
export async function loadEnv(name) {
  if (envs[name]) return;
  const { w, h, data } = await loadPixels(`env_${name}.webp`);
  envs[name] = { w, h, data };
}

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** Mean radiance of the upper and lower halves of the light a set was art-directed with. */
function target(def) {
  const up = [0, 0, 0], dn = [0, 0, 0]; let wu = 0, wd = 0;
  for (let j = 0; j < 32; j++) {
    const el = (0.5 - (j + 0.5) / 32) * Math.PI, y = Math.sin(el), wt = Math.cos(el), k = THREE.MathUtils.smoothstep(y, -0.3, 0.6);
    const spot = 0.113 * (1 - THREE.MathUtils.smoothstep(Math.abs(y - 0.25), 0, 0.5)); // mean of pow(sin, 12) around the horizon
    const o = y > 0 ? up : dn; if (y > 0) wu += wt; else wd += wt;
    for (let c = 0; c < 3; c++) o[c] += wt * (def.amb[c] * (1.5 + 3 * k) + def.light[c] * (spot * 3 + 0.25 * k));
  }
  return [up.map(v => v / wu), dn.map(v => v / wd)];
}

/** The HDRI of a set, graded to its palette and prefiltered for image-based lighting. */
export function envTexture(pmrem, def) {
  const E = envs[def.env]; const [tu, td] = target(def);
  const w = E ? E.w : 64, h = E ? E.h : 32, n = w * h, src = new Float32Array(n * 3), mu = [0, 0, 0], md = [0, 0, 0]; let wu = 0, wd = 0;
  for (let j = 0; j < h; j++) {
    const wt = Math.cos((0.5 - (j + 0.5) / h) * Math.PI), m = j < h / 2 ? mu : md; if (j < h / 2) wu += wt * w; else wd += wt * w;
    for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) { const v = E ? LOG[E.data[(j * w + i) * 4 + c]] : 1; src[(j * w + i) * 3 + c] = v; m[c] += v * wt; }
  }
  const grade = (t, m, wt) => { const l = lum(...m) / wt || 1; return t.map(v => v / l); };
  const gu = grade(tu, mu, wu), gd = grade(td, md, wd), out = new Uint16Array(n * 4), one = THREE.DataUtils.toHalfFloat(1);
  const keep = def.envHue ?? 0.5; // how much of the photograph's own colour survives the grade
  for (let j = 0; j < h; j++) {
    const k = THREE.MathUtils.smoothstep(0.5 - (j + 0.5) / h, -0.08, 0.08), row = h - 1 - j;
    for (let i = 0; i < w; i++) {
      const s = (j * w + i) * 3, o = (row * w + i) * 4, l = lum(src[s], src[s + 1], src[s + 2]);
      for (let c = 0; c < 3; c++) out[o + c] = THREE.DataUtils.toHalfFloat(Math.min(60, (l + (src[s + c] - l) * keep) * (gd[c] + (gu[c] - gd[c]) * k)));
      out[o + 3] = one;
    }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  const rt = pmrem.fromEquirectangular(t); t.dispose();
  return rt;
}
