// Skin of the sculpted heads: their own albedo, relief, roughness, occlusion and scattering maps, micro pores,
// wrinkles that come and go with expression, pre-integrated scattering, two specular lobes, peach fuzz and light
// through thin flesh. Teeth, gums, tongue and lashes ride in the same mesh, unbaked, told apart by surface class.
import * as THREE from '../../vendor/three.module.min.js';
import { patch, sharedUniforms, inject, FX, EMIT, OUT, FADE, NOISE } from './material.js';

// The lighting model, shared with the skin of the body under a sculpted head.
const SKIN_PARS = /* glsl */`
uniform vec4 uSkin, uLook, uLook2, uLook3; uniform vec3 uScatter2, uDeep;
float cCav, cIn, cRough2, cCurv;
float cGGX(float nh, float nl, float nv, float r) {
  float a = r * r, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159 * d * d);
  float V = 0.5 / max(nl * (nv * (1.0 - a) + a) + nv * (nl * (1.0 - a) + a), 1e-4);
  return D * V;
}
// Pre-integrated scattering: each channel is a Lambert term blurred by how far that colour travels under the skin.
vec3 cScatterL(vec3 nl, float k) {
  vec3 s = max(uScatter2 * k, vec3(0.02)), x = nl / s;
  vec3 g = s * (0.4 * exp(-0.5 * x * x) + x / (1.0 + exp(-1.7 * clamp(x, -20.0, 20.0))));
  return clamp(g / (1.0 + 0.12 * s), 0.0, 1.0);
}
`;
const SKIN_DIRECT = /* glsl */`
void RE_Direct_Skin(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cN, const in PhysicalMaterial m, inout ReflectedLight o) {
  float nl = dot(N, L.direction), sat = saturate(nl), ng = dot(cGeoN, L.direction);
  // red light loses the fine relief, blue keeps it; tightly curved flesh scatters more
  vec3 n3 = vec3(mix(nl, ng, 0.7 * cSss), mix(nl, ng, 0.35 * cSss), mix(nl, ng, 0.12 * cSss));
  vec3 d = cSss > 0.01 ? cScatterL(n3, cSss * uLook.x * cCurv) : vec3(sat);
  float bq = (ng + 0.05) * 3.0;
  vec3 bleed = exp(-bq * bq) * uDeep * cSss * uLook.y * 0.12;
  float vis = mix(1.0, cCav, 0.5);
  o.directDiffuse += (d + bleed) * L.color * m.diffuseColor * RECIPROCAL_PI * vis;
  if (cThin > 0.0) {
    vec3 H = normalize(L.direction + cGeoN * 0.35);
    float tr = pow(saturate(dot(V, -H)), 3.0) * 0.9 + saturate(-ng) * 0.3;
    o.directDiffuse += tr * cThin * L.color * m.diffuseColor * uDeep * 0.4;
  }
  vec3 H = normalize(L.direction + V);
  float nh = saturate(dot(N, H)), nv = clamp(dot(N, V), 0.02, 1.0), vh = saturate(dot(V, H));
  float F = 0.028 + 0.972 * pow(1.0 - vh, 5.0);
  float s = mix(cGGX(nh, sat, nv, m.roughness), cGGX(nh, sat, nv, cRough2), 0.18) * F * sat * cSpec * cCav;
  o.directSpecular += s / (1.0 + s * 0.5) * L.color;
  if (cSheen > 0.0) {
    // fine hair over the skin catches light at grazing angles
    float e = 1.0 - saturate(dot(cGeoN, V)); e *= e;
    o.directDiffuse += (e * e * 2.0 * saturate(ng * 0.8 + 0.25) + e * 0.25 * sat) * cSheen * L.color * (m.diffuseColor * 0.7 + 0.06) * RECIPROCAL_PI * cCav;
  }
}
`;
const SKIN_PRE = /* glsl */`
#ifdef GFX
gOcc = mode == 1 ? 0.3 + 0.7 * cAO : cAO * 0.6;
gCharK = mode == 1 ? uLook3.x : 0.3;
#endif
`;
const SKIN_END = /* glsl */`
{
  float occ = mode == 1 ? pow(cAO, uSkin.w) : cAO;
  // occluded skin keeps a warm, saturated bounce
  vec3 oc3 = mode == 1 ? mix(vec3(occ), occ + (1.0 - occ) * uDeep * 0.35 * occ, cSss) : vec3(occ);
  #ifdef GFX
  oc3 = mode == 1 ? mix(vec3(1.0), oc3, 0.65) : oc3;
  if (mode == 1) {
    // take some of the sky's blue out of the ambient light and let it fall off underneath, so form reads in shade
    float up = inverseTransformDirection(geometryNormal, viewMatrix).y, il = dot(reflectedLight.indirectDiffuse, vec3(0.3, 0.59, 0.11));
    reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, il * vec3(1.08, 0.98, 0.88), uLook3.z) * (1.0 + uLook3.w * (up - 0.4));
  }
  #endif
  reflectedLight.indirectDiffuse *= oc3;
  if (cIn > 0.0) { reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse * 1.2 + albedo * (ci == 12 ? 0.06 : 0.015)) * cIn; reflectedLight.directDiffuse *= 0.4 + 0.6 * cAO; }
  reflectedLight.directSpecular *= mix(1.0, cAO, 0.6);
  float nv = saturate(dot(normal, geometryViewDir));
  reflectedLight.indirectSpecular *= saturate(pow(nv + occ, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + occ) * min(cSpec, 1.5) * 0.7;
  float rim = pow(1.0 - nv, 3.0);
  reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * rim * cSheen * 0.6;
}
`;

const VERT_PARS = /* glsl */`
attribute vec4 cCol; attribute vec4 cSurf; attribute vec2 uv1;
varying vec4 vC; varying vec4 vS; varying vec3 vBind; varying vec2 vUv1; flat varying float vClass;
`;
const VERT_MAIN = /* glsl */`
vC = vec4(pow(cCol.rgb, vec3(2.2)), cCol.a);
vClass = mod(cSurf.x, 64.0);
vS = vec4(cSurf.y / 255.0, cSurf.z / 255.0, 0.0, step(127.5, cSurf.x));
vBind = position; vUv1 = uv1;
`;
const FRAG_PARS = /* glsl */`
uniform sampler2D uFC, uFN, uFM, uFW, uPore;
uniform vec4 uFx1, uFx2, uFx3, uBody, uWr, uWr2;
uniform vec3 uBlush;
uniform float uTime, uGlow;
varying vec4 vC; varying vec4 vS; varying vec3 vBind; varying vec2 vUv1; flat varying float vClass;
float cSss, cThin, cSheen, cSpec; vec3 cGeoN;
${NOISE}
${SKIN_PARS}
`;
const DIRECT = SKIN_DIRECT + /* glsl */`#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`;

const SURF = /* glsl */`
int ci = int(vClass + 0.5);
float baked = step(0.5, vS.w);
int mode = baked > 0.5 || ci == 0 ? 1 : (ci == 12 || ci == 13 || ci == 14) ? 8 : 0;
vec3 albedo = vC.rgb; float cAO = vC.a; float cRough = 0.55, cMetal = 0.0, cHair = 0.0; vec2 dn = vec2(0.0);
cSss = 0.0; cThin = 0.0; cSheen = 0.0; cSpec = 1.0; cCav = 1.0; cIn = 0.0;
vec3 fP = -vViewPosition, fN = normalize(vNormal);
vec3 q0 = dFdx(fP), q1 = dFdy(fP);
vec2 s0 = dFdx(vUv1), s1 = dFdy(vUv1);
vec3 q1p = cross(q1, fN), q0p = cross(fN, q0);
vec3 fT = q1p * s0.x + q0p * s1.x, fB = q1p * s0.y + q0p * s1.y;
float fdet = max(dot(fT, fT), dot(fB, fB)); float fsc = fdet == 0.0 ? 0.0 : inversesqrt(fdet); fT *= fsc; fB *= fsc;
vec3 fNrm = fN;
// curvature of the surface, relative to the size of the figure
cCurv = 0.75 + 0.6 * saturate(length(fwidth(fN)) / max(length(fwidth(fP)), 1e-6) / uBody.x * 0.012);
#ifdef C_MAPS
#ifdef GFX_LODBIAS
#define C_BIAS , GFX_LODBIAS
#else
#define C_BIAS
#endif
vec3 fc = texture(uFC, vUv1 C_BIAS).rgb, nm = texture(uFN, vUv1 C_BIAS).rgb, mk = texture(uFM, vUv1).rgb, dt = texture(uPore, vUv1 * uLook2.z).xyz;
#ifdef C_WRINKLE
vec3 ww = mix(uWr2.xyz, uWr.xyz, smoothstep(-0.01, 0.01, vBind.x));
float wv = dot(texture(uFW, vUv1).rgb - 0.5, ww);
vec2 wpx = 2.0 / vec2(textureSize(uFW, 0));
vec2 wsl = clamp(vec2(dot(texture(uFW, vUv1 + vec2(wpx.x, 0.0)).rgb - 0.5, ww) - wv, dot(texture(uFW, vUv1 + vec2(0.0, wpx.y)).rgb - 0.5, ww) - wv) * uWr.w, -0.6, 0.6);
#endif
if (baked > 0.5) {
  albedo = fc;
  vec2 a2 = (nm.xy * 2.0 - 1.0) * uLook2.x;
  cRough = clamp(nm.z + uLook2.y, 0.08, 1.0);
  cAO *= mk.r; cSss = mk.g; cSpec = mk.b * uLook.z; cThin = vS.x;
  float pk = uLook2.w * cSss * smoothstep(0.3, 0.45, nm.z);
  a2 += (dt.xy * 2.0 - 1.0) * pk;
  float pit = saturate((0.5 - dt.z) * 3.0) * min(pk, 1.0);
  cRough = clamp(cRough + (0.5 - dt.z) * 0.2 * pk, 0.08, 1.0);
  cSpec *= 1.0 - 0.4 * pit; albedo *= 1.0 - 0.04 * pit;
  fNrm = normalize(fN + fT * a2.x + fB * a2.y);
  #ifdef C_WRINKLE
  fNrm = normalize(fNrm - (fT * wsl.x + fB * wsl.y));
  albedo *= 1.0 + clamp(wv * 0.5, -0.3, 0.1) * (1.3 - 0.6 * uDeep);
  cAO *= 1.0 + clamp(wv * 0.6, -0.4, 0.0);
  #endif
  cSheen = uLook.w * cSss * (1.0 - 0.6 * smoothstep(0.5, 0.4, nm.z));
} else
#endif
if (mode == 1) { cSss = 0.8; cThin = vS.x; cRough = 0.5; cSpec = uLook.z; cSheen = uLook.w; }
else if (ci == 13) { cRough = 0.25; cSss = 0.5; cSpec = 1.2; cIn = 0.7; albedo *= 0.85; }         // teeth
else if (ci == 12) { cRough = 0.3; cSss = 0.8; cSpec = 0.8; cIn = 0.6; }          // inside the mouth
else if (ci == 14) { cRough = 0.1; cSpec = 3.0; }                                 // tear line
else if (ci == 8) { cRough = 0.6; cSpec = 0.4; cSheen = 0.3; }                    // brow
else { cRough = 0.55; cSpec = 0.3; }
if (mode == 1) { albedo *= uSkin.rgb; albedo = mix(albedo, albedo * uBlush, vS.y * uFx2.z); }
`;

const NORMAL = /* glsl */`
cGeoN = normal; normal = fNrm; cRough2 = max(cRough * 0.68, 0.18); cCav = cAO;
`;

// o: the model's meta.skin { maps, scatter, deep, wrap, bleed, spec, sheen, relief, rough, pores, pore, wrinkle, fill, warm, form, tint, depth }
function skinUniforms(o) {
  return {
    uScatter2: { value: new THREE.Vector3(...(o.scatter || [0.32, 0.14, 0.08])) },
    uDeep: { value: new THREE.Vector3(...(o.deep || [1.0, 0.35, 0.2])) },
    uLook: { value: new THREE.Vector4(o.wrap ?? 1.2, o.bleed ?? 0.6, o.spec ?? 1.0, o.sheen ?? 0.3) },
    uLook2: { value: new THREE.Vector4(o.relief ?? 1, o.rough ?? 0, o.pores ?? 14, o.pore ?? 0.4) },
    uLook3: { value: new THREE.Vector4(o.fill ?? 0.7, o.bodyRough ?? 0.52, o.warm ?? 0.25, o.form ?? 0.15) },
    uSkin: { value: new THREE.Vector4(...(o.tint || [1, 1, 1]), o.depth ?? 1.2) },
  };
}

// Hook for bodyMaterial: the body's skin answers light as the head's does.
export function bodySkin(o = {}) {
  return {
    key: 'skin', uniforms: skinUniforms(o), pars: SKIN_PARS,
    direct: SKIN_DIRECT + 'void RE_Direct_Both(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 cN, const in PhysicalMaterial m, inout ReflectedLight o) { if (cCav >= 0.0) RE_Direct_Skin(L, P, N, V, cN, m, o); else RE_Direct_Cast(L, P, N, V, cN, m, o); }\n#undef RE_Direct\n#define RE_Direct RE_Direct_Both\n',
    surf: 'cCav = -1.0; cIn = 0.0; cCurv = 0.9; cRough2 = 0.3; if (mode == 1) { cCav = cAO; cSss = 1.0; cSpec = 0.75 * uLook.z; cSheen = uLook.w; albedo *= uSkin.rgb; cRough = clamp(cRough + uLook3.y - 0.5 + uLook2.y, 0.08, 1.0); }',
    normal: 'cRough2 = max(cRough * 0.68, 0.18);',
    pre: `if (cCav >= 0.0) { ${SKIN_PRE} }`,
    end: `if (cCav >= 0.0) ${SKIN_END} else`,
  };
}

export function skinMaterial(R, U, maps, o = {}) {
  const lvl = R?.q?.level ?? 3;
  const uni = {
    ...U, ...skinUniforms(o), uTime: sharedUniforms.uTime,
    uWr: { value: new THREE.Vector4(0, 0, 0, o.wrinkle ?? 6.0) }, uWr2: { value: new THREE.Vector4() },
  };
  if (maps) Object.assign(uni, { uFC: { value: maps.c }, uFN: { value: maps.n }, uFM: { value: maps.m }, uFW: { value: maps.w || maps.m }, uPore: { value: maps.pore } });
  const wr = !!(maps?.w && lvl >= 2);
  const defs = (maps ? '#define C_MAPS\n' : '') + (wr ? '#define C_WRINKLE\n' : '') + '#define cPatched 1\n';
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide }); mat.name = 'cast_skin';
  const out = patch(R, mat, `castSkin2|${maps ? 1 : 0}${wr ? 1 : 0}${o.double ? 1 : 0}`, uni, sh => {
    sh.vertexShader = inject(inject(sh.vertexShader, '#include <common>', VERT_PARS), '#include <begin_vertex>', VERT_MAIN);
    let f = sh.fragmentShader;
    f = inject(f, '#include <common>', FRAG_PARS);
    f = inject(f, '#include <lights_physical_pars_fragment>', DIRECT);
    f = inject(f, '#include <clipping_planes_fragment>', FADE);
    f = inject(f, '#include <color_fragment>', SURF + FX + 'diffuseColor.rgb = albedo;');
    f = inject(f, '#include <roughnessmap_fragment>', 'roughnessFactor = cRough;');
    f = inject(f, '#include <metalnessmap_fragment>', 'metalnessFactor = cMetal;');
    if (o.double) f = inject(f, '#include <normal_fragment_begin>', 'normal = normalize(vNormal); nonPerturbedNormal = normal;');
    f = inject(f, '#include <normal_fragment_maps>', NORMAL);
    f = inject(f, '#include <emissivemap_fragment>', 'float cIrid = 0.0, cFilm = 0.0, h = 0.0; vec4 cc = vec4(0.0);' + EMIT);
    f = inject(f, '#include <lights_fragment_begin>', SKIN_PRE, true);
    f = inject(f, '#include <aomap_fragment>', SKIN_END);
    f = inject(f, '#include <opaque_fragment>', OUT, true);
    sh.fragmentShader = defs + f;
  });
  out.userData.skin = uni;
  return out;
}

// How strongly each group of wrinkles shows for a set of shape weights.
export function driveWrinkles(mat, W) {
  const u = mat?.userData.skin; if (!u) return;
  const g = k => Math.max(0, W[k] || 0), c = v => Math.min(1, v);
  for (const [s, v] of [['L', u.uWr.value], ['R', u.uWr2.value]]) {
    v.x = c(g('browUp' + s) + g('browIn' + s) * 0.6);
    v.y = c(g('browDown' + s) * 0.9 + g('browKnit') * 0.6 + g('sneer' + s) * 0.7);
    v.z = c(g('smile' + s) + g('squint' + s) * 0.6 + g('cheek' + s) * 0.4 + g('gape') * 0.5);
  }
}

// Loads a head's maps at the size the tier can afford, with the shared pore and eye detail.
export async function loadSkin(R, maps) {
  const lvl = R?.q?.level ?? 3; if (!maps || lvl === 0 || !R?.assets?.texture || typeof document === 'undefined') return null;
  const hi = lvl >= 3, T = (p, srgb) => R.assets.texture(p, { srgb, flipY: false });
  try {
    const [c, n, m, w, pore, eye] = await Promise.all([T(hi ? maps.c : maps.c1 || maps.c, true), T(hi ? maps.n : maps.n1 || maps.n, false), T(maps.m, false), maps.w && lvl >= 2 ? T(maps.w, false) : null,
      R.assets.texture('assets/heroes/pores.webp', { srgb: false, flipY: false, repeat: true }), T('assets/heroes/eye.webp', false)]);
    return { c, n, m, w, pore, eye };
  } catch (e) { console.warn('cast skin', e); return null; }
}
