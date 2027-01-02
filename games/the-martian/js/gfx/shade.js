// Shared atmosphere and the lighting added to every physically based material:
// bounce light, rim light, subsurface scattering, self-shadowing and surface imperfections.
import * as THREE from './three.js';

const V3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
const C = (r = 0, g = 0, b = 0) => ({ value: new THREE.Color(r, g, b) });

export const ENV = {
  uSunDir: V3(0, 1, 0),
  uSunCol: C(1, 1, 1),
  uFogCol: C(0.5, 0.3, 0.2),
  uFogSun: C(1, 0.7, 0.5),
  uFog: { value: new THREE.Vector4(0.002, 0.01, 0, 1) }, // density, height falloff, base height, max
  uTime: { value: 0 },
  uGlow: { value: 1 },
  uNoise: { value: null },
  uBounce: C(), // light thrown back up off the ground
  uBounce2: C(), // light thrown back off the walls opposite the key light
  uKeyDir: V3(0, 1, 0),
  uRim: C(),
  uRimDir: V3(0, 0.5, -1),
  uWear: { value: null },
  uGrain: { value: null },
  uProj: { value: new THREE.Vector2() },
  uReach: { value: 1 }, // scales how far relief is traced when frames run slow
  uFloor: { value: null }, // top-down occlusion of the room being shown
  uFloorBox: { value: new THREE.Vector4(0, 0, 1, 0) },
  uBody: { value: new THREE.Vector4(0, 0, 0, 0) }, // where the walker stands, and how much plants may move
};

// Shading tier, read when a program is built: 0 minimal, 1 phones, 2 medium, 3 high, 4 ultra.
export const TIER = { n: 2 };

export const FOG_GLSL = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uFogCol; uniform vec3 uFogSun; uniform vec4 uFog; uniform float uTime;
vec3 fogTint(vec3 d){ float s = max(dot(d, uSunDir), 0.0); return mix(uFogCol, uFogSun, pow(s, 6.0) * 0.8 + pow(s, 40.0) * 0.2); }
float fogAmount(vec3 ro, vec3 rd, float dist){
  float h0 = ro.y - uFog.z; float k = uFog.y; float dy = rd.y * dist;
  float a = abs(dy * k) < 1e-3 ? dist : (1.0 - exp(-dy * k)) / (rd.y * k);
  return min(uFog.w, 1.0 - exp(-uFog.x * exp(-max(h0, -50.0) * k) * a));
}
vec3 applyFog(vec3 c, vec3 wp){ vec3 v = wp - cameraPosition; float d = length(v); v /= max(d, 1e-4); return mix(c, fogTint(v), fogAmount(cameraPosition, v, d)); }
`;

const PARS = /* glsl */`
varying vec3 vWP; varying vec3 vWN; varying float vGlow;
uniform float uEmit; uniform float uGlow; uniform float uDust; uniform vec3 uTint; uniform vec3 uBounce; uniform vec3 uBounce2; uniform sampler2D uNoise;
uniform vec3 uKeyDir; uniform vec3 uRim; uniform vec3 uRimDir; uniform vec4 uLook; uniform vec3 uScatter; uniform vec2 uProj; uniform float uReach;
uniform sampler2D uFloor; uniform vec4 uFloorBox;
float tmShadow = 1.0, tmAO = 1.0, tmSSS = 1.0, tmThin = 1.0, tmKey = 1.0, tmRim = 1.0;
vec3 tmToView(vec3 d){ return (viewMatrix * vec4(d, 0.0)).xyz; }
vec3 tmToWorld(vec3 d){ return (vec4(d, 0.0) * viewMatrix).xyz; }
// Occlusion where furniture and walls meet the floor.
float tmFloorAO(vec3 p, vec3 n){
  if (uFloorBox.w <= 0.0) return 1.0;
  vec2 q = (p.xz + n.xz * 0.12 - uFloorBox.xy) * uFloorBox.z;
  vec2 f = textureLod(uFloor, q, 0.0).rg;
  float up = exp(-max(p.y, 0.0) * 2.2);
  return 1.0 - uFloorBox.w * clamp(f.r * 0.75 + f.g * 0.5, 0.0, 0.85) * mix(0.25 * (1.0 - abs(n.y)), 1.0, up);
}
`;

// Direct light with scattering under the surface and through thin sheets.
const DIRECT = /* glsl */`
void tmDirect(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight R){
  RE_Direct_Physical(L, P, N, V, CN, M, R);
#ifdef TM_SSS
  float nl = dot(N, L.direction); float k = uLook.y * tmSSS;
  // light that entered nearby leaves past the terminator, reddened by its path
  vec3 w = uScatter * 0.6 * k + 1e-3;
  vec3 wrapped = clamp((nl + w) / (1.0 + w), 0.0, 1.0); wrapped *= wrapped * (3.0 - 2.0 * wrapped) * 0.5 + wrapped * 0.5;
  R.directDiffuse += L.color * max(wrapped - clamp(nl, 0.0, 1.0), 0.0) * M.diffuseColor * RECIPROCAL_PI * 1.4;
  float tr = uLook.z * tmThin;
  if (tr > 0.0) {
    vec3 H = normalize(L.direction + N * 0.35);
    float back = pow(clamp(dot(V, -H), 0.0, 1.0), 3.0) * 1.5 + clamp(-nl, 0.0, 1.0) * 0.6;
    R.directDiffuse += L.color * back * tr * M.diffuseColor * uScatter * RECIPROCAL_PI;
  }
#endif
}
#undef RE_Direct
#define RE_Direct tmDirect
`;

function lightsChunk(sss) {
  let c = THREE.ShaderChunk.lights_fragment_begin;
  const i = c.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), j = c.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  let d = c.slice(i, j);
  d = d.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\([^;]*\)) : 1\.0;/, `tmKey = (${sss ? '' : 'directLight.visible && '}receiveShadow) ? $1 : 1.0;`)
    .replace('RE_Direct( directLight,', `tmKey *= tmShadow;
      ${sss ? 'vec3 tmPen = mix(vec3(tmKey), sqrt(vec3(tmKey)) * vec3(1.0, 0.8, 0.7), clamp(uLook.y * tmSSS, 0.0, 1.0) * step(tmKey, 0.999)); directLight.color *= max(tmPen, vec3(tmKey));' : 'directLight.color *= tmKey;'}
      RE_Direct( directLight,`);
  return c.slice(0, i) + d + c.slice(j);
}

const AFTER = /* glsl */`
{
  vec3 wn = tmToWorld(geometryNormal);
  float ao = tmAO * tmFloorAO(vWP, wn);
  // one bounce off the ground below and off whatever faces the key light
  vec3 bd = normalize(vec3(-uKeyDir.x, -0.35, -uKeyDir.z) + 1e-4);
  vec3 bounce = uBounce * (0.6 - 0.4 * wn.y) + uBounce2 * clamp(dot(wn, bd) * 0.6 + 0.4, 0.0, 1.0);
  reflectedLight.indirectDiffuse += bounce * material.diffuseColor;
  reflectedLight.indirectDiffuse *= ao;
  float nv = clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0);
  reflectedLight.indirectSpecular *= clamp(pow(nv + ao, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + ao, 0.0, 1.0);
  reflectedLight.directDiffuse *= mix(1.0, ao, 0.3);
  // rim light separates figures from what lies behind them
  float rim = uLook.x * tmRim;
  if (rim > 0.0) {
    vec3 rn = normalize(mix(nonPerturbedNormal, geometryNormal, 0.5));
    float f = 1.0 - clamp(dot(rn, geometryViewDir), 0.0, 1.0); f = f * f * f;
    float side = clamp(dot(rn, tmToView(uRimDir)) * 0.7 + 0.45, 0.0, 1.0);
    reflectedLight.directDiffuse += uRim * f * side * rim * (0.25 + material.diffuseColor + material.specularColor) * mix(0.5, 1.0, ao);
  }
}
`;

// Close-range grain, smudges and scratches on built objects.
const WEAR_PARS = 'uniform sampler2D uWear; uniform sampler2D uGrain; varying vec3 vON;';
const wearFrag = (tier) => /* glsl */`{
  float wd = length(vViewPosition);
  float near = 1.0 - smoothstep(6.0, 22.0, wd);
  if (near > 0.0 && uLook.w > 0.0) {
    vec3 an = abs(vON); vec2 wuv = an.x > an.y && an.x > an.z ? vOP.zy : an.y > an.z ? vOP.xz : vOP.xy;
    vec3 wr = texture2D(uWear, wuv * 0.9).rgb;
    float hard = (1.0 - vGlow) * (1.0 - smoothstep(0.7, 0.9, roughnessFactor)) * uLook.w * near;
    roughnessFactor = clamp(roughnessFactor + (wr.r - 0.35) * 0.28 * hard - wr.g * 0.2 * hard + wr.b * 0.08 * hard, 0.04, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25 + 0.03, wr.g * 0.35 * hard) * (1.0 - wr.b * 0.12 * uLook.w * near * (1.0 - vGlow));
    ${tier >= 2 ? `float gn = (1.0 - smoothstep(1.5, 7.0, wd)) * (1.0 - vGlow) * uLook.w;
    if (gn > 0.0) {
      vec2 g = texture2D(uGrain, wuv * 3.1).xy * 2.0 - 1.0;
      vec3 gd = an.x > an.y && an.x > an.z ? vec3(0.0, g.y, g.x) : an.y > an.z ? vec3(g.x, 0.0, g.y) : vec3(g.x, g.y, 0.0);
      normal = normalize(normal + tmToView(gd) * 0.22 * gn * (0.4 + roughnessFactor));
    }` : ''}
  }
}`;

const live = new Set();
// Rebuilds every patched material for another tier.
export function setTier(n) {
  if (TIER.n === n) return;
  TIER.n = n;
  for (const m of live) m.needsUpdate = true;
}

// o: {glow, model, dust, key, vert, frag, pars, vpars, uniforms, light, rim, sss, scatter, trans, wear, thin, outdoor, build}
// build(tier) may return more of the same, chosen per tier.
export function patch(m, o = {}) {
  const U = {
    ...ENV, uEmit: { value: o.glow ?? 0 }, uDust: { value: o.dust ?? 0 }, uTint: { value: new THREE.Color(1, 1, 1) },
    uLook: { value: new THREE.Vector4(o.rim ?? 0, o.sss ?? 0, o.trans ?? 0, o.wear ?? (o.model ? 1 : 0)) },
    uScatter: { value: new THREE.Color(...(o.scatter || [1, 0.4, 0.25])) }, ...(o.uniforms || {}),
  };
  m.userData.U = U; m.userData.o = o;
  m.fog = false;
  const sss = !!(o.sss || o.trans);
  m.customProgramCacheKey = () => `tm:${o.key || (o.model ? 'model' : 'std')}:${sss ? 's' : ''}${o.model || o.build ? TIER.n : ''}`;
  m.onBeforeCompile = (sh) => {
    const tier = TIER.n, b = o.build ? { ...o, ...o.build(tier) } : o;
    const wear = o.model && tier >= 1 && (o.wear ?? 1) > 0;
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying float vGlow; uniform float uTime; uniform float uReach;\n${o.model ? 'attribute float glow; varying vec3 vOP;' : ''}\n${wear ? 'varying vec3 vON;' : ''}\n${b.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.model ? 'vGlow = glow; vOP = position;' : 'vGlow = 0.0;'}\n${wear ? 'vON = normal;' : ''}\n${b.vert || ''}`)
      .replace('#include <fog_vertex>', `{ vec4 wp4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        #endif
        wp4 = modelMatrix * wp4; vWP = wp4.xyz; vWN = inverseTransformDirection(transformedNormal, viewMatrix); }
        ${b.vpost || ''}`);
    let f = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${sss ? '#define TM_SSS' : ''}\n${o.outdoor ? PARS.replace('vec2 f = textureLod(uFloor, q, 0.0).rg;', 'vec2 f = vec2(0.0);') : PARS}\n${FOG_GLSL}\n${o.model ? 'varying vec3 vOP;' : ''}\n${wear ? WEAR_PARS : ''}\n${b.pars || ''}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
      .replace('#include <lights_fragment_begin>', lightsChunk(sss))
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vWP);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        #ifdef USE_AOMAP
        reflectedLight.directDiffuse *= mix(1.0, ambientOcclusion, 0.35); reflectedLight.directSpecular *= ambientOcclusion;
        tmRim *= ambientOcclusion;
        #endif
        ${AFTER}
        ${b.light || ''}`);
    if (o.model) {
      f = f.replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= uTint;
        if (uDust > 0.0) { float dn = texture2D(uNoise, vOP.xz * 0.7 + vOP.y * 0.3).g; float dm = clamp(uDust * (0.55 + dn * 0.9) * (0.5 + 0.5 * vWN.y), 0.0, 0.95); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.17, 0.085), dm); }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vGlow * uEmit * uGlow; diffuseColor.rgb *= 1.0 - vGlow * 0.8;');
      if (o.dust !== undefined) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, uDust); metalnessFactor *= 1.0 - uDust;');
      if (o.thin) f = f.replace('#include <lights_physical_fragment>', `{ float th = clamp(${o.thin}, 0.0, 1.0); tmSSS = th; tmThin = th; }\n#include <lights_physical_fragment>`);
      if (wear) f = f.replace('#include <emissivemap_fragment>', '').replace('totalEmissiveRadiance += diffuseColor.rgb * vGlow', wearFrag(tier) + '\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow');
    }
    if (b.frag) f = b.frag(f);
    sh.fragmentShader = f;
  };
  if (o.model || o.build) { live.add(m); m.addEventListener('dispose', () => live.delete(m)); }
  return m;
}
// Independent copy with its own tint, dust and emission.
export function variant(m, o = {}) {
  const c = m.clone(); c.userData = {};
  return patch(c, { ...m.userData.o, key: o.dust !== undefined ? 'modeld' : m.userData.o.key, ...o });
}
export const std = (p, o) => patch(new THREE.MeshStandardMaterial(p), o);
