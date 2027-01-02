// Stand-in for render's GLSL lighting library, used only when the backend has no `impl.lit`.
// Implements the subset of the kit library that nature's materials call.
import * as THREE from '../../three.gl.js';
import { hemisphereSH } from '../../core/lighting.js';

export const COMMON = /* glsl */`
uniform vec4 uKitA[16];
#define KIT_PI 3.14159265
#define KIT_SUN 0
#define KIT_POINT 1
#define KIT_SPOT 2
#define KIT_AREA 3
#define KIT_KEY 4
float kitTime() { return uKitA[0].w; }
vec3 kitSunDir() { return uKitA[0].xyz; }
vec3 kitSunColor() { return uKitA[1].xyz; }
float kitExposure() { return uKitA[1].w; }
vec3 kitWind() { return uKitA[2].xyz; }
float kitWet() { return uKitA[2].w; }
float kitSnow() { return uKitA[3].w; }
float kitRain() { return uKitA[4].w; }
vec3 kitSH(vec3 c0, vec3 cx, vec3 cy, vec3 cz, vec3 n) { return max(c0 + cx * n.x + cy * n.y + cz * n.z, 0.0); }
vec3 kitIrradiance(vec3 P, vec3 N) { return kitSH(uKitA[3].xyz, uKitA[4].xyz, uKitA[5].xyz, uKitA[6].xyz, N); }
float kitSkyVis(vec3 P) { return 1.0; }
`;

export const FRAG = /* glsl */`
struct KitSurface { vec3 P, N, Ng, V; vec3 albedo; float rough, metal, ao, alpha; float specular; vec3 emissive; float sunVis; float thickness; vec3 bakeE, bakeD; float baked; vec4 custom0, custom1; };
struct KitLight { vec3 L; vec3 color; vec3 unshadowed; float shadow; float dist, radius; float diffuse, specular; int type; };
struct KitIndirect { vec3 E; vec3 radiance; vec3 R; vec3 dir; float ao; float specOcc; };
uniform sampler2D uKitEnv;
uniform sampler2D uKitMask;
uniform mat4 uKitMaskM;
#ifdef KIT_SHADOWS
uniform highp sampler2DShadow uKitShadow;
uniform mat4 uKitShadowM[4];
uniform vec4 uKitShadowP[4];
#endif
#ifdef KIT_SCENE
uniform sampler2D uKitSceneC; uniform highp sampler2D uKitSceneD;
#endif
#ifdef KIT_PLANAR
uniform sampler2D uKitPlanar; uniform mat4 uKitPlanarM;
#endif
float kitNoise() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
vec2 kitScreenUv() { return gl_FragCoord.xy / uKitA[10].xy; }
vec2 kitEq(vec3 d) { return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
vec3 kitEnv(vec3 R, float rough) { return textureLod(uKitEnv, kitEq(R), rough * uKitA[5].w).rgb * uKitA[6].w; }
vec3 kitReflection(vec3 P, vec3 R, float rough) { return kitEnv(R, rough); }
vec4 kitPlanarReflection(vec3 P, vec3 N, float rough) {
#ifdef KIT_PLANAR
  vec4 c = uKitPlanarM * vec4(P, 1.0);
  vec2 uv = c.xy / max(c.w, 1e-4) * 0.5 + 0.5 + N.xz * 0.06;
  vec2 e = smoothstep(0.0, 0.04, uv) * smoothstep(1.0, 0.96, uv);
  return vec4(textureLod(uKitPlanar, uv, rough * 6.0).rgb, e.x * e.y);
#else
  return vec4(0.0);
#endif
}
float kitViewDepth(vec3 P) { return -(viewMatrix * vec4(P, 1.0)).z; }
#ifdef KIT_SCENE
bool kitHasScene() { return true; }
float kitSceneDepth(vec2 uv) { float z = textureLod(uKitSceneD, uv, 0.0).r * 2.0 - 1.0; float n = uKitA[10].z, f = uKitA[10].w; return 2.0 * n * f / (f + n - z * (f - n)); }
vec3 kitSceneColor(vec2 uv, float lod) { return textureLod(uKitSceneC, uv, lod).rgb; }
#else
bool kitHasScene() { return false; }
float kitSceneDepth(vec2 uv) { return 1e6; }
vec3 kitSceneColor(vec2 uv, float lod) { return vec3(0.0); }
#endif

float kitCascade(int i, vec3 P, vec3 N, float rot) {
#ifdef KIT_SHADOWS
  vec4 sp = uKitShadowP[i];
  vec3 c = (uKitShadowM[i] * vec4(P + N * sp.z, 1.0)).xyz;
  if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 || c.z > 1.0) return -1.0;
  vec2 cell = vec2(float(i & 1), float(i >> 1)) * uKitA[11].x;
  vec2 uv = cell + clamp(c.xy, 0.004, 0.996) * uKitA[11].x;
  float z = c.z - sp.w;
#if KIT_Q >= 3
  float s = 0.0; float r = uKitA[11].y * 1.6;
  for (int k = 0; k < 8; k++) { float a = float(k) * 2.39996 + rot; float d = sqrt((float(k) + 0.5) / 8.0) * r; s += texture(uKitShadow, vec3(uv + vec2(cos(a), sin(a)) * d, z)); }
  return s / 8.0;
#else
  float r = uKitA[11].y * 0.8;
  return 0.25 * (texture(uKitShadow, vec3(uv + vec2(r, r * 0.4), z)) + texture(uKitShadow, vec3(uv + vec2(-r, -r * 0.4), z)) + texture(uKitShadow, vec3(uv + vec2(-r * 0.4, r), z)) + texture(uKitShadow, vec3(uv + vec2(r * 0.4, -r), z)));
#endif
#else
  return 1.0;
#endif
}
float kitSunShadow(vec3 P, vec3 N) {
  float m = 1.0;
  if (uKitA[11].w > 0.0) { vec2 mu = (uKitMaskM * vec4(P, 1.0)).xy; m = mix(1.0, textureLod(uKitMask, mu, 0.0).r, uKitA[11].w); }
#ifdef KIT_SHADOWS
  float d = kitViewDepth(P); float rot = kitNoise() * 6.2832;
  for (int i = 0; i < 4; i++) {
    if (float(i) >= uKitA[11].z) break;
    if (d < uKitShadowP[i].x) {
      float s = kitCascade(i, P, N, rot);
      if (s < 0.0) continue;
      float edge = uKitShadowP[i].x, f = smoothstep(edge * 0.85, edge, d);
      if (f > 0.0) { float s2 = float(i + 1) < uKitA[11].z ? kitCascade(i + 1, P, N, rot) : 1.0; s = mix(s, s2 < 0.0 ? 1.0 : s2, f); }
      return s * m;
    }
  }
#endif
  return m;
}
KitLight kitSun(vec3 P, vec3 N) {
  KitLight l; l.L = kitSunDir(); l.unshadowed = kitSunColor(); l.shadow = kitSunShadow(P, N); l.color = l.unshadowed * l.shadow;
  l.dist = 1e6; l.radius = 0.0047; l.diffuse = 1.0; l.specular = 1.0; l.type = KIT_SUN; return l;
}
float kitD_GGX(float NoH, float a) { float a2 = a * a; float d = (NoH * a2 - NoH) * NoH + 1.0; return a2 / (KIT_PI * d * d); }
float kitV_Smith(float NoV, float NoL, float a) { float a2 = a * a; return 0.5 / max(NoL * (NoV * (1.0 - a2) + a2) + NoV * (NoL * (1.0 - a2) + a2), 1e-4); }
vec3 kitF_Schlick(vec3 f0, float VoH) { float f = pow(1.0 - clamp(VoH, 0.0, 1.0), 5.0); return f0 + (1.0 - f0) * f; }
vec3 kitEnvBRDF(vec3 f0, float rough, float NoV) {
  vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a004 = min(r.x * r.x, exp2(-9.28 * NoV)) * r.x + r.y; vec2 ab = vec2(-1.04, 1.04) * a004 + r.zw; return f0 * ab.x + ab.y;
}
KitSurface kitSurface(vec3 P, vec3 N, vec3 albedo, float rough, float metal) {
  KitSurface s; s.P = P; s.N = N; s.Ng = N; s.V = normalize(cameraPosition - P); s.albedo = albedo; s.rough = rough; s.metal = metal; s.ao = 1.0; s.alpha = 1.0; s.specular = 1.0;
  s.emissive = vec3(0.0); s.sunVis = 1.0; s.thickness = 0.5; s.bakeE = vec3(0.0); s.bakeD = vec3(0.0, 1.0, 0.0); s.baked = 0.0; s.custom0 = vec4(0.0); s.custom1 = vec4(0.0); return s;
}
void kitBRDF(KitSurface s, KitLight l, inout vec3 diffuse, inout vec3 specular) {
  float NoL = dot(s.N, l.L); if (NoL <= 0.0) return;
  vec3 H = normalize(s.V + l.L); float NoV = max(dot(s.N, s.V), 1e-3), NoH = max(dot(s.N, H), 0.0), VoH = max(dot(s.V, H), 0.0);
  float a = max(s.rough * s.rough, 0.002); vec3 f0 = mix(vec3(0.04 * s.specular), s.albedo, s.metal);
  vec3 F = kitF_Schlick(f0, VoH);
  diffuse += s.albedo * (1.0 - s.metal) * (1.0 - F) * (NoL / KIT_PI) * l.color * l.diffuse;
  specular += F * (kitD_GGX(NoH, a) * kitV_Smith(NoV, NoL, a) * NoL) * l.color * l.specular;
}
KitIndirect kitGatherIndirect(KitSurface s) {
  KitIndirect i; i.E = kitIrradiance(s.P, s.N); i.R = reflect(-s.V, s.N); i.radiance = kitEnv(i.R, s.rough) * uKitA[12].w;
  i.dir = normalize(vec3(uKitA[4].y, uKitA[5].y + 1e-3, uKitA[6].y)); i.ao = s.ao;
  float NoV = max(dot(s.N, s.V), 0.0); i.specOcc = clamp(pow(NoV + s.ao, exp2(-16.0 * s.rough - 1.0)) - 1.0 + s.ao, 0.0, 1.0);
  i.specOcc *= clamp(1.0 + 1.2 * dot(i.R, s.Ng), 0.0, 1.0); return i;
}
void kitAmbient(KitSurface s, KitIndirect i, inout vec3 diffuse, inout vec3 specular) {
  vec3 f0 = mix(vec3(0.04 * s.specular), s.albedo, s.metal); float NoV = max(dot(s.N, s.V), 1e-3);
  vec3 F = kitEnvBRDF(f0, s.rough, NoV);
  diffuse += s.albedo * (1.0 - s.metal) * i.E * (i.ao / KIT_PI) * (1.0 - F);
  specular += i.radiance * F * i.specOcc;
}
vec4 kitFog(vec3 P) {
  float dens = uKitA[7].w; if (dens <= 0.0) return vec4(0.0);
  vec3 v = P - cameraPosition; float d = length(v); vec3 dir = v / max(d, 1e-4);
  float fall = uKitA[8].w, h0 = cameraPosition.y - uKitA[9].x, dy = v.y * fall;
  float k = abs(dy) > 1e-3 ? (1.0 - exp(-dy)) / dy : 1.0;
  float od = dens * max(d - uKitA[9].y, 0.0) * exp(clamp(-h0 * fall, -20.0, 6.0)) * k;
  float a = min(1.0 - exp(-od), uKitA[9].z);
  vec3 sky = kitEnv(normalize(vec3(dir.x, max(dir.y, 0.0) * 0.6 + 0.04, dir.z)), 0.35);
  float c = max(dot(dir, kitSunDir()), 0.0);
  vec3 flat_ = mix(uKitA[7].xyz, uKitA[8].xyz, pow(c, 6.0));
  return vec4(mix(flat_, sky, uKitA[9].w), a);
}
vec3 kitApplyFog(vec3 c, vec3 P) { vec4 f = kitFog(P); return mix(c, f.rgb, f.a); }
vec3 kitOut(vec3 c) {
  if (uKitA[12].x > 0.5) return c;
  c *= kitExposure() / 0.6;
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  c = clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec4 kitFinish(vec3 c, float alpha, vec3 P) { return vec4(kitOut(kitApplyFog(c, P)), alpha); }
`;

export function createFallback(engine) {
  const A = Array.from({ length: 16 }, () => new THREE.Vector4());
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const grey = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); grey.needsUpdate = true;
  const U = {
    uKitA: { value: A }, uKitEnv: { value: grey }, uKitMask: { value: white }, uKitMaskM: { value: new THREE.Matrix4() },
    uKitShadow: { value: null }, uKitShadowM: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) }, uKitShadowP: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uKitSceneC: { value: grey }, uKitSceneD: { value: white }, uKitPlanar: { value: grey }, uKitPlanarM: { value: new THREE.Matrix4() },
  };
  A[1].w = 1; A[6].w = 1; A[9].set(0, 0, 0.97, 0); A[10].set(1280, 720, 0.1, 2000); A[12].set(0, 0, 0, 1);
  const sh = new Float32Array(12);
  const fb = {
    U, A, sh: null, desc: null, cascades: 0, scene: false, planar: false, materials: new Set(),
    setEnvironment(d) { fb.desc = { ...(fb.desc || {}), ...d }; if (d.sky?.texture) { U.uKitEnv.value = d.sky.texture; A[5].w = Math.log2(d.sky.texture.image?.width || 64) - 2; } if (d.sky?.sh) fb.sh = d.sky.sh; fb.sync(); return fb.desc; },
    updateEnvironment(d) { return fb.setEnvironment(d); },
    setSunMask(m) { U.uKitMask.value = m?.texture || white; if (m) U.uKitMaskM.value.copy(m.matrix); A[11].w = m ? m.strength ?? 1 : 0; },
    sync() {
      const e = engine.env, d = fb.desc || {}, f = d.fog || {};
      A[0].set(e.sunDir.x, e.sunDir.y, e.sunDir.z, engine.time);
      A[1].set(e.sunColor.r * e.sunIntensity, e.sunColor.g * e.sunIntensity, e.sunColor.b * e.sunIntensity, e.exposure ?? 1);
      A[2].set(e.wind.x, e.wind.y, e.wind.z, e.wet || 0);
      const s = fb.sh || hemisphereSH(e.sky, e.ground, sh);
      A[3].set(s[0], s[1], s[2], e.snow || 0); A[4].set(s[3], s[4], s[5], e.rain || 0); A[5].set(s[6], s[7], s[8], A[5].w); A[6].set(s[9], s[10], s[11], A[6].w);
      A[7].set(e.fogColor.r, e.fogColor.g, e.fogColor.b, e.fogDensity || 0);
      const fs = f.sunColor || e.fogColor.toArray();
      A[8].set(fs[0], fs[1], fs[2], f.falloff ?? 0.002);
      A[9].set(f.height ?? 0, f.start ?? 0, f.max ?? 0.97, fb.desc?.sky?.texture ? f.aerial ?? 1 : 0);
      A[12].w = d.reflections?.intensity ?? 1;
      if (engine.camera) { A[10].z = engine.camera.near; A[10].w = engine.camera.far; }
    },
    defines(spec) {
      const d = { KIT_Q: engine.q.level, KIT_FALLBACK: 1, ...(spec.defines || {}) };
      if (fb.cascades > 0) d.KIT_SHADOWS = 1;
      if (spec.scene && fb.scene) d.KIT_SCENE = 1;
      if (spec.planar && fb.planar) d.KIT_PLANAR = 1;
      return d;
    },
    refresh() { for (const m of fb.materials) { m.defines = fb.defines(m.userData.spec); m.needsUpdate = true; } },
    dispose() { white.dispose(); grey.dispose(); },
  };
  fb.sync();
  return fb;
}

// Builds a ShaderMaterial (and its depth twin) from a nature material spec.
export function fallbackLit(fb, engine, spec, parts) {
  const uniforms = { ...fb.U, ...(spec.uniforms || {}) };
  const vs = `${COMMON}\nvarying vec3 vKitWorld; varying vec3 vKitN; varying vec2 vKitUv;\n${parts.vdecl}\nvoid main(){\n${parts.vbody}\nvKitWorld = nPos; vKitN = nNrm; vKitUv = uv;\ngl_Position = projectionMatrix * viewMatrix * vec4(nPos, 1.0);\n}`;
  const fs = `${COMMON}\n${FRAG}\nvarying vec3 vKitWorld; varying vec3 vKitN; varying vec2 vKitUv;\n${parts.fdecl}
void nSurface(inout KitSurface s){ ${spec.surface || ''} }
void nDirect(KitSurface s, KitLight l, inout vec3 diffuse, inout vec3 specular){ ${spec.direct || 'kitBRDF(s, l, diffuse, specular);'} }
void nIndirect(KitSurface s, KitIndirect i, inout vec3 diffuse, inout vec3 specular){ ${spec.indirect || 'kitAmbient(s, i, diffuse, specular);'} }
void nOutput(KitSurface s, inout vec3 color, inout float alpha){ ${spec.output || ''} }
void main(){
  vec3 N = normalize(vKitN); ${spec.side === THREE.DoubleSide ? 'if (!gl_FrontFacing) N = -N;' : ''}
  KitSurface s = kitSurface(vKitWorld, N, vec3(1.0), 0.8, 0.0);
  nSurface(s);
  vec3 diffuse = vec3(0.0), specular = vec3(0.0);
  ${spec.unlit ? '' : `KitLight l = kitSun(s.P, s.Ng); l.shadow *= s.sunVis; l.color = l.unshadowed * l.shadow;
  ${spec.backLight ? '' : 'if (dot(s.N, l.L) > 0.0)'} nDirect(s, l, diffuse, specular);
  nIndirect(s, kitGatherIndirect(s), diffuse, specular);`}
  vec3 color = diffuse + specular + s.emissive; float alpha = s.alpha;
  nOutput(s, color, alpha);
  ${spec.fog === false ? '' : 'color = kitApplyFog(color, s.P);'}
  gl_FragColor = vec4(kitOut(color), alpha);
}`;
  const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, defines: fb.defines(spec), side: spec.side ?? THREE.FrontSide, transparent: !!spec.transparent, depthWrite: spec.depthWrite ?? true, alphaToCoverage: !!spec.alphaToCoverage });
  m.name = 'nature:' + spec.key; m.userData.spec = spec;
  const dm = new THREE.ShaderMaterial({
    vertexShader: vs, uniforms, defines: { KIT_Q: engine.q.level, KIT_SHADOWPASS: 1, ...(spec.defines || {}) }, side: THREE.DoubleSide, colorWrite: false,
    fragmentShader: `${COMMON}\nvarying vec3 vKitWorld; varying vec3 vKitN; varying vec2 vKitUv;\n${parts.sdecl}\nvoid main(){ ${spec.shadow || ''} gl_FragColor = vec4(1.0); }`,
  });
  m.userData.depth = dm;
  fb.materials.add(m);
  m.addEventListener('dispose', () => { fb.materials.delete(m); dm.dispose(); });
  return m;
}

export function fallbackShader(fb, engine, p) {
  const { scene, planar, lights, ...rest } = p;
  const spec = { defines: p.defines, scene, planar };
  const m = new THREE.ShaderMaterial({ ...rest, uniforms: { ...fb.U, ...(p.uniforms || {}) }, defines: fb.defines(spec), vertexShader: COMMON + p.vertexShader, fragmentShader: COMMON + FRAG + p.fragmentShader });
  m.userData.spec = spec; fb.materials.add(m); m.addEventListener('dispose', () => fb.materials.delete(m));
  return m;
}
