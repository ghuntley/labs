// Bridge to the render module's `lit()` material hooks. When that is absent (embedded in a host
// without the render backend) the same hooks run inside a patched MeshStandardMaterial.
import * as THREE from '../../three.gl.js';

const LIB = /* glsl */`
struct KitSurface { vec3 P, N, Ng, V; vec3 albedo; float rough, metal, ao, alpha; float specular;
  vec3 emissive; float sunVis; float thickness; vec3 bakeE, bakeD; float baked; vec4 custom0, custom1; };
struct KitLight { vec3 L; vec3 color; vec3 unshadowed; float shadow; float dist, radius; float diffuse, specular; int type; };
struct KitIndirect { vec3 E; vec3 radiance; vec3 R; vec3 dir; float ao; float specOcc; };
#define KIT_SUN 0
#define KIT_POINT 1
#define KIT_SPOT 2
#define KIT_AREA 3
#define KIT_KEY 4
#define KIT_HOST 1
uniform vec4 uShimSH[4];      // c0, cx, cy, cz ; w of c0 = 1 when a sample is active
uniform vec4 uShimKey[8];     // dir.xyz, on ; col.rgb
uniform vec4 uShimMisc;       // sun, spec, time, wet
uniform vec4 uShimRim;        // rgb, snow
varying vec2 vKitUv; varying vec3 vKitWorld; varying vec3 vKitLocal;
float kitTime() { return uShimMisc.z; }
float kitWet() { return uShimMisc.w; }
float kitSnow() { return uShimRim.w; }
float kitExposure() { return 1.0; }
float kitNoise() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
float kitD_GGX(float NoH, float a) { float a2 = a * a; float d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (3.14159265 * d * d + 1e-7); }
float kitV_Smith(float NoV, float NoL, float a) { float a2 = a * a; float v = NoL * sqrt(NoV * NoV * (1.0 - a2) + a2); float l = NoV * sqrt(NoL * NoL * (1.0 - a2) + a2); return 0.5 / max(v + l, 1e-5); }
vec3 kitF_Schlick(vec3 f0, float VoH) { float f = pow(1.0 - clamp(VoH, 0.0, 1.0), 5.0); return f0 + (1.0 - f0) * f; }
vec3 kitEnvBRDF(vec3 f0, float rough, float NoV) {
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022); const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 r = rough * c0 + c1; float a004 = min(r.x * r.x, exp2(-9.28 * NoV)) * r.x + r.y; vec2 AB = vec2(-1.04, 1.04) * a004 + r.zw; return f0 * AB.x + AB.y; }
vec3 kitSH(vec3 c0, vec3 cx, vec3 cy, vec3 cz, vec3 n) { return max(c0 + cx * n.x + cy * n.y + cz * n.z, 0.0); }
void kitBRDF(KitSurface s, KitLight l, inout vec3 diffuse, inout vec3 specular) {
  float NoL = max(dot(s.N, l.L), 0.0); if (NoL <= 0.0) return;
  vec3 H = normalize(l.L + s.V + 1e-5); float NoV = max(dot(s.N, s.V), 1e-3), NoH = max(dot(s.N, H), 0.0), VoH = max(dot(s.V, H), 0.0);
  float a = max(s.rough * s.rough, 0.002); vec3 f0 = mix(vec3(0.04 * s.specular), s.albedo, s.metal); vec3 F = kitF_Schlick(f0, VoH);
  specular += l.color * l.specular * NoL * F * kitD_GGX(NoH, a) * kitV_Smith(NoV, NoL, a);
  diffuse += l.color * l.diffuse * NoL * s.albedo * (1.0 - s.metal) * (1.0 - F) * 0.3183099;
}
void kitAmbient(KitSurface s, KitIndirect i, inout vec3 diffuse, inout vec3 specular) {
  float NoV = max(dot(s.N, s.V), 1e-3); vec3 f0 = mix(vec3(0.04 * s.specular), s.albedo, s.metal);
  vec3 F = kitEnvBRDF(f0, s.rough, NoV);
  diffuse += i.E * s.albedo * (1.0 - s.metal) * 0.3183099 * i.ao;
  specular += i.radiance * F * i.specOcc;
}
`;

export function hasKitLit(engine) { return typeof engine.impl?.lit === 'function'; }

export function lit(engine, base, hooks) {
  if (hasKitLit(engine) && !hooks.forceShim) return engine.impl.lit.length >= 3 ? engine.impl.lit(engine, base, hooks) : engine.impl.lit(base, hooks);
  return shim(engine, base, hooks);
}

function shim(engine, base, h) {
  if (!base.isMaterial && Array.isArray(base.normalScale)) base = { ...base, normalScale: new THREE.Vector2(...base.normalScale) };
  const m = base.isMaterial ? base : new THREE.MeshStandardMaterial(base);
  const U = {
    uShimSH: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uShimKey: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
    uShimMisc: { value: new THREE.Vector4(1, 1, 0, 0) }, uShimRim: { value: new THREE.Vector4() },
    ...(h.uniforms || {}),
  };
  const defs = `#define KIT_Q ${engine.q.level}\n` + Object.entries(h.defines || {}).map(([k, v]) => `#define ${k} ${v}\n`).join('');
  const fns = `${LIB}\n${h.pars || ''}
KitSurface gS;
void kitHookSurface(inout KitSurface s) { ${h.surface || ''} }
void kitHookDirect(KitSurface s, KitLight l, inout vec3 diffuse, inout vec3 specular) { ${h.direct || 'kitBRDF(s, l, diffuse, specular);'} }
void kitHookIndirect(KitSurface s, KitIndirect i, inout vec3 diffuse, inout vec3 specular) { ${h.indirect || 'kitAmbient(s, i, diffuse, specular);'} }
void kitHookOutput(KitSurface s, inout vec3 color, inout float alpha) { ${h.output || ''} }
vec3 shimW(vec3 v) { return (vec4(v, 0.0) * viewMatrix).xyz; }
vec3 shimV(vec3 v) { return (viewMatrix * vec4(v, 0.0)).xyz; }
void shimDirect(const in IncidentLight dl, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial pm, inout ReflectedLight rl) {
  KitLight l; l.L = shimW(dl.direction); l.color = dl.color * uShimMisc.x * gS.sunVis; l.unshadowed = dl.color; l.shadow = 1.0; l.dist = 1.0; l.radius = 0.0; l.diffuse = 1.0; l.specular = 1.0; l.type = KIT_SUN;
  kitHookDirect(gS, l, rl.directDiffuse, rl.directSpecular);
}
#undef RE_Direct
#define RE_Direct shimDirect
`;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = defs + `varying vec2 vKitUv; varying vec3 vKitWorld; varying vec3 vKitLocal; uniform vec4 uShimMisc; float kitTime() { return uShimMisc.z; }\n${h.vertexPars || ''}\n` + sh.vertexShader
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>\nvKitUv = uv;\n{${h.vertex || ''}\n}\nvKitLocal = transformed;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvKitWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = defs + sh.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + fns)
      .replace('#include <lights_physical_fragment>', `{
  KitSurface s; s.P = vKitWorld; s.N = shimW(normal); s.Ng = shimW(nonPerturbedNormal); s.V = normalize(cameraPosition - vKitWorld);
  s.albedo = diffuseColor.rgb; s.rough = roughnessFactor; s.metal = metalnessFactor; s.ao = 1.0; s.alpha = diffuseColor.a; s.specular = 1.0;
  s.emissive = totalEmissiveRadiance; s.sunVis = 1.0; s.thickness = 1.0; s.bakeE = vec3(0.0); s.bakeD = vec3(0.0); s.baked = 0.0; s.custom0 = vec4(0.0); s.custom1 = vec4(0.0);
  kitHookSurface(s); gS = s;
  diffuseColor = vec4(s.albedo, s.alpha); roughnessFactor = s.rough; metalnessFactor = s.metal; normal = shimV(s.N); totalEmissiveRadiance = s.emissive; }
#include <lights_physical_fragment>`)
      .replace('#include <lights_fragment_end>', `{
  for (int k = 0; k < 4; k++) { if (uShimKey[k * 2].w <= 0.0) break;
    KitLight l; l.L = uShimKey[k * 2].xyz; l.color = uShimKey[k * 2 + 1].rgb; l.unshadowed = l.color; l.shadow = 1.0; l.dist = 1.0; l.radius = 0.0; l.diffuse = 1.0; l.specular = 1.0; l.type = KIT_KEY;
    kitHookDirect(gS, l, reflectedLight.directDiffuse, reflectedLight.directSpecular); }
  KitIndirect i; i.E = irradiance; i.radiance = radiance * uShimMisc.y; i.R = reflect(-gS.V, gS.N); i.dir = gS.N; i.ao = gS.ao;
  if (uShimSH[0].w > 0.5) { i.E = kitSH(uShimSH[0].rgb, uShimSH[1].rgb, uShimSH[2].rgb, uShimSH[3].rgb, gS.N); i.dir = normalize(vec3(uShimSH[1].g, uShimSH[2].g, uShimSH[3].g) + vec3(0.0, 1e-3, 0.0)); }
  float nv = max(dot(gS.N, gS.V), 0.0); i.specOcc = clamp(pow(nv + gS.ao, exp2(-16.0 * gS.rough - 1.0)) - 1.0 + gS.ao, 0.0, 1.0);
  kitHookIndirect(gS, i, reflectedLight.indirectDiffuse, reflectedLight.indirectSpecular); }`)
      .replace('#include <opaque_fragment>', `kitHookOutput(gS, outgoingLight, diffuseColor.a);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'attire-shim:' + h.key + ':' + defs;
  m.onBeforeRender = () => { U.uShimMisc.value.z = engine.time; U.uShimMisc.value.w = engine.env.wet || 0; U.uShimRim.value.w = engine.env.snow || 0; };
  if (h.shadow) {
    const d = new THREE.MeshDepthMaterial();
    d.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = defs + `varying vec2 vKitUv; uniform vec4 uShimMisc; float kitTime() { return uShimMisc.z; }\n${h.vertexPars || ''}\n` + sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>\nvKitUv = uv;\n{${h.vertex || ''}\n}`);
      sh.fragmentShader = defs + `varying vec2 vKitUv;\n${h.shadowPars || ''}\n` + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${h.shadow}`);
    };
    d.customProgramCacheKey = () => 'attire-shim-d:' + h.key + ':' + defs;
    m.userData.depth = d;
  }
  m.userData.kit = {
    set(n, v) { const u = U[h.params?.[n] || n]; if (!u) return; if (u.value?.set && Array.isArray(v)) u.value.set(...v); else u.value = v; },
    get(n) { return U[h.params?.[n] || n]?.value; },
    setLight(s) {
      const S = U.uShimSH.value, K = U.uShimKey.value;
      if (!s) { S[0].w = 0; K.forEach(k => k.set(0, 0, 0, 0)); U.uShimMisc.value.x = 1; U.uShimMisc.value.y = 1; return; }
      for (let i = 0; i < 4; i++) S[i].set(s.sh[i * 3], s.sh[i * 3 + 1], s.sh[i * 3 + 2], i ? 0 : 1);
      for (let i = 0; i < 4; i++) { const k = s.keys?.[i]; if (k) { K[i * 2].set(k.dir[0], k.dir[1], k.dir[2], 1); K[i * 2 + 1].set(k.col[0], k.col[1], k.col[2], 0); } else K[i * 2].set(0, 0, 0, 0); }
      U.uShimMisc.value.x = s.sun ?? 1; U.uShimMisc.value.y = s.spec ?? 1;
    },
    setBake() {},
    uniforms: U,
  };
  return m;
}
