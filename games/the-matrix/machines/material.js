// Shading for machines: baked PBR surfaces, deep lenses and emitters in one material.
// Vertex attribute `aux`: x = kind * 16 + channel (0 surface, 1 lens, 2 emitter, 3 surface with glow
// in the normal map), y = seed, z = gain / 127, w = free (position along a tentacle).
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';

// Shared by every machine material; refreshed once a frame.
export const ENV = { uEnvSky: { value: new THREE.Color(0.1, 0.12, 0.14) }, uEnvGround: { value: new THREE.Color(0.02, 0.02, 0.02) }, uEnvKey: { value: new THREE.Vector4(0.3, 0.9, 0.3, 1) }, uEnvKeyC: { value: new THREE.Color(0.3, 0.35, 0.4) }, uExpo: { value: 1 }, uFx: { value: 1 } };

export function updateEnv(R) {
  const F = R.fxLight; if (!F) return;
  const e = Math.min(8, Math.max(0.25, R.steadyExposure || 1));
  // Fill keeps the hue of the surroundings at a level tied to the exposure.
  const fit = (c, src, lvl) => { const l = Math.max(1e-4, src[0] * 0.3 + src[1] * 0.5 + src[2] * 0.2), k = Math.min(l, lvl / e) / l; c.setRGB(src[0] * k, src[1] * k, src[2] * k); };
  fit(ENV.uEnvSky.value, F.ambient, 0.12); fit(ENV.uEnvGround.value, F.ground, 0.04); fit(ENV.uEnvKeyC.value, F.sunColor, 0.25);
  ENV.uEnvKey.value.set(F.sunDir[0], F.sunDir[1], F.sunDir[2], 1);
  // emitters are authored in exposed units and mostly follow the scene's exposure
  ENV.uExpo.value = Math.pow(1 / e, 0.95);
  ENV.uFx.value = F.exposure || 1;
}

const VERT_PARS = /* glsl */`
attribute vec4 aux; varying vec4 vAux; varying vec2 vMUv;
`;
const VERT_MAIN = /* glsl */`
vAux = vec4(floor(aux.x / 16.0 + 0.01), mod(aux.x + 0.5, 16.0) - 0.5, aux.y / 255.0, aux.z / 127.0);
vMUv = uv;
`;

const FRAG_PARS = /* glsl */`
varying vec4 vAux; varying vec2 vMUv;
uniform vec4 uChan[6];      // rgb * gain per channel
uniform vec4 uLook;         // time, rim, glint, wear glint
uniform vec4 uMisc;         // exposure fit, flicker, shock, along-wave
uniform vec3 uEnvSky; uniform vec3 uEnvGround; uniform vec3 uEnvKeyC; uniform vec4 uEnvKey;
uniform vec3 uTint; uniform vec2 uSurf;
uniform vec4 uRig; uniform vec4 uRigD; uniform vec3 uRigC;   // own light: strength, scene light kept, desaturation; direction (view space) and rim; colour
vec4 mChan(float c) { int i = int(c + 0.5); for (int k = 0; k < 6; k++) if (k == i) return uChan[k]; return uChan[0]; }
float mHash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
// A dim, structured surround for metal to mirror: a bright band overhead and a few hard strips.
vec3 mSurround(vec3 r, float rough) {
  float w = 0.04 + rough * 0.6;
  float top = smoothstep(0.35 - w, 0.75 + w * 0.3, r.y);
  float band = smoothstep(0.16 + w, 0.0, abs(r.y - 0.12)) * 0.6;
  float az = atan(r.z, r.x);
  float strips = smoothstep(0.75 - w, 0.95, sin(az * 3.0 + 1.3) * 0.5 + 0.5) * smoothstep(-0.3, 0.3, r.y) * (1.0 - rough);
  float key = pow(max(dot(r, uEnvKey.xyz), 0.0), mix(60.0, 4.0, rough));
  return uEnvSky * (top * 1.6 + band + strips * 2.5) + uEnvGround * 0.5 + uEnvKeyC * key * 3.0;
}
`;

const FRAG_SURF = /* glsl */`
float mKind = floor(vAux.x + 0.5);
vec3 mEmit = vec3(0.0); float mCurv = 0.0; float mAO = 1.0;
vec4 mN = vec4(0.5, 0.5, 0.5, 1.0);
#ifdef USE_MAP
  if (mKind < 0.5 || mKind > 2.5) diffuseColor *= texture2D(map, vMUv);
#endif
diffuseColor.rgb *= uTint;
`;
const FRAG_ORM = /* glsl */`
float roughnessFactor = roughness; float metalnessFactor = metalness;
#ifdef USE_ROUGHNESSMAP
  if (mKind < 0.5 || mKind > 2.5) { vec4 orm = texture2D(roughnessMap, vMUv); mAO = orm.r; roughnessFactor *= orm.g; metalnessFactor *= orm.b; }
#endif
#ifdef USE_NORMALMAP
  if (mKind < 0.5 || mKind > 2.5) mN = texture2D(normalMap, vMUv);
#endif
roughnessFactor = clamp(roughnessFactor * uSurf.x + uSurf.y, 0.05, 1.0);
if (mKind > 0.5 && mKind < 2.5) { diffuseColor.rgb = vec3(0.008); roughnessFactor = mKind < 1.5 ? 0.08 : 0.4; metalnessFactor = 0.0; }
`;
const FRAG_NORMAL = /* glsl */`
#ifdef USE_NORMALMAP_TANGENTSPACE
  if (mKind < 0.5 || mKind > 2.5) {
    vec3 mapN; mapN.xy = mN.xy * 2.0 - 1.0; mapN.z = sqrt(saturate(1.0 - dot(mapN.xy, mapN.xy)));
    mapN.xy *= normalScale; normal = normalize(tbn * mapN);
    if (mKind < 0.5) mCurv = mN.z * 2.0 - 1.0;
  }
#endif
`;
const FRAG_EMIT = /* glsl */`
{
  vec3 V = normalize(vViewPosition);
  float flick = 1.0 - uMisc.y * (0.5 + 0.5 * sin(uLook.x * (3.0 + vAux.z * 5.0) + vAux.z * 40.0));
  if (mKind > 0.5 && mKind < 1.5) {
    // A lens: the emitter sits behind the glass, so it shifts with the view.
    vec2 q = vMUv * 2.0 - 1.0; float r = length(q);
    vec2 off = vec2(0.0);
    #ifdef USE_NORMALMAP_TANGENTSPACE
      vec3 vt = vec3(dot(V, tbn[0]), dot(V, tbn[1]), max(dot(V, tbn[2]), 0.25));
      off = -vt.xy / vt.z * 0.35;
    #endif
    vec2 d1 = q + off, d2 = q + off * 0.5;
    float r1 = length(d1), r2 = length(d2);
    float px = fwidth(r);
    // a lit disc deep inside, a dimmer iris with fine concentric steps, and dark glass around it
    float near = 1.0 - smoothstep(0.06, 0.25, px);
    float core = smoothstep(0.7, 0.4, r1);
    float hotc = exp(-r1 * r1 * 30.0);
    float steps = 0.75 + 0.25 * sin(r2 * 38.0) * near;
    float iris = smoothstep(0.95, 0.45, r2) * 0.16 * steps;
    float ring = smoothstep(0.05 + px, 0.0, abs(r2 - 0.74)) * 0.18 * near;
    float edge = smoothstep(1.0, 0.75, r);
    vec4 c = mChan(vAux.y);
    float e = (core * (0.8 + 0.25 * (1.0 - r1)) + hotc * 0.25 + iris + ring) * edge;
    // far away the pattern averages out
    e = mix(e, 0.8 * edge + 0.2, smoothstep(0.12, 0.5, px));
    vec3 hot = c.rgb;
    mEmit = hot * e * vAux.w * flick;
  } else if (mKind > 1.5 && mKind < 2.5) {
    mEmit = mChan(vAux.y).rgb * vAux.w * flick;
  } else if (mKind > 2.5) {
    float wave = mix(1.0, 0.35 + 0.65 * smoothstep(0.2, 1.0, sin(vMUv.y * 0.9 - uLook.x * 4.0 + vAux.z * 20.0) * 0.5 + 0.5), uMisc.w);
    mEmit = mChan(vAux.y).rgb * mN.z * vAux.w * flick * wave;
  }
  totalEmissiveRadiance += mEmit * uMisc.x;
}
`;
const FRAG_LIGHT = /* glsl */`
{
  reflectedLight.indirectDiffuse *= mAO;
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectSpecular *= saturate(pow(nv + mAO, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + mAO);
  reflectedLight.directDiffuse *= mix(1.0, mAO, 0.5); reflectedLight.directSpecular *= mix(1.0, mAO, 0.6);
  if (uRig.x > 0.0) {
    // A light of the machine's own, for places where the set's lamps were not meant for it.
    vec3 L = normalize(uRigD.xyz); float nl = saturate(dot(geometryNormal, L));
    vec3 H = normalize(L + geometryViewDir); float nh = saturate(dot(geometryNormal, H));
    float a2 = max(material.roughness * material.roughness, 0.12); a2 *= a2;
    float dd = nh * nh * (a2 - 1.0) + 1.0; float D = a2 / (3.14159 * dd * dd);
    vec3 F = material.specularColor + (1.0 - material.specularColor) * pow(1.0 - saturate(dot(L, H)), 5.0);
    float vis = 0.25 / max(mix(nl * nv, 1.0, material.roughness * 0.5) + 0.1, 0.1);
    vec3 keep = vec3(mix(1.0, uRig.y, uRig.x));
    vec3 dl = reflectedLight.directDiffuse, sl = reflectedLight.directSpecular;
    vec3 tintL = uRigC / max(max(uRigC.r, uRigC.g), max(uRigC.b, 1e-4));
    reflectedLight.directDiffuse = mix(dl, dot(dl, vec3(0.3, 0.5, 0.2)) * tintL, uRig.z * uRig.x) * keep;
    reflectedLight.directSpecular = mix(sl, dot(sl, vec3(0.3, 0.5, 0.2)) * tintL, uRig.z * uRig.x) * keep;
    reflectedLight.indirectDiffuse *= keep; reflectedLight.indirectSpecular *= mix(vec3(1.0), keep, 0.6);
    float sh = mAO * mAO;
    reflectedLight.directDiffuse += uRigC * uRig.x * nl * material.diffuseColor * 0.318 * sh;
    reflectedLight.directSpecular += uRigC * uRig.x * nl * min(D * vis, 8.0) * F * sh;
    vec3 L2 = normalize(vec3(-L.x, 0.5, -0.8));
    float r2 = pow(1.0 - nv, 2.5) * saturate(dot(geometryNormal, L2) + 0.3);
    reflectedLight.directSpecular += uRigC * uRig.x * uRigD.w * r2 * sh * (0.3 + material.specularColor * 3.0);
  }
  if (mKind > 0.5 && mKind < 1.5) { reflectedLight.directSpecular *= 0.3; reflectedLight.indirectSpecular *= 0.25; }
  #if !defined(MX_LITE)
  vec3 F0 = material.specularColor; float fr = pow(1.0 - nv, 5.0);
  vec3 Fr = F0 + (max(vec3(1.0 - material.roughness), F0) - F0) * fr;
  vec3 Rw = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  float occ = mAO * mAO;
  reflectedLight.indirectSpecular += mSurround(Rw, material.roughness) * Fr * uLook.z * occ * (mKind > 0.5 && mKind < 1.5 ? 0.2 : 1.0);
  // rim from behind and above, so dark bodies separate from the murk
  vec3 rn = normalize(mix(nonPerturbedNormal, geometryNormal, 0.5));
  float rim = pow(1.0 - saturate(dot(rn, geometryViewDir)), 3.0) * saturate(dot(rn, normalize(vec3(-0.3, 0.8, -0.5))) + 0.35);
  reflectedLight.indirectSpecular += (uEnvSky + uEnvKeyC * 0.5) * rim * uLook.y * occ * (0.4 + 0.6 * (1.0 - material.roughness));
  // worn convex edges catch a little extra
  reflectedLight.indirectSpecular += uEnvSky * max(mCurv, 0.0) * uLook.w * occ * F0;
  #endif
  if (uMisc.z > 0.0) {
    float arc = step(0.6, fract(sin(dot(floor(vMUv * 90.0), vec2(12.9898, 78.233)) + floor(uLook.x * 20.0)) * 43758.5453));
    totalEmissiveRadiance += vec3(0.3, 0.6, 1.0) * uMisc.z * (pow(1.0 - nv, 2.0) * 2.0 + arc * 0.4) * uMisc.x;
  }
}
`;

/**
 * o: {maps, channels: [[r,g,b], ...], rim, glint, wear, tint, flicker, wave, key, vert: {pars, main, normal}, frag}
 */
export function machineMaterial(o = {}) {
  const M = o.maps || {};
  const m = new THREE.MeshStandardMaterial({ map: M.c || null, roughness: M.o ? 1 : (o.rough ?? 0.45), metalness: M.o ? 1 : (o.metal ?? 0.6), color: M.c ? 0xffffff : 0x3a3d42 });
  if (M.o) { m.roughnessMap = M.o; m.metalnessMap = M.o; }
  if (M.n) { m.normalMap = M.n; const b = o.bump ?? 1; m.normalScale.set(b, -b); }
  m.name = 'machine:' + (o.name || 'body');
  const U = {
    uChan: { value: Array.from({ length: 6 }, (_, i) => new THREE.Vector4(...(o.channels?.[i] || [0, 0, 0]), 1)) },
    uLook: { value: new THREE.Vector4(0, o.rim ?? TUNE.rimGain, o.glint ?? TUNE.glintGain, o.wear ?? 0.3) },
    uMisc: { value: new THREE.Vector4(1, o.flicker ?? 0.1, 0, o.wave ?? 0) },
    uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) }, uRig: { value: new THREE.Vector4() }, uRigD: { value: new THREE.Vector4(0, 1, 0, 0) }, uRigC: { value: new THREE.Color() }, uSurf: { value: new THREE.Vector2(...(o.surf || [1, 0])) },
    ...ENV, ...(o.uniforms || {}),
  };
  const X = o.ext || {};
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = VERT_PARS + (X.vpars || '') + sh.vertexShader
      .replace('#include <beginnormal_vertex>', (X.vpre || '') + VERT_MAIN + (X.vmain || '') + '\n' + (X.vnormal || '#include <beginnormal_vertex>'))
      .replace('#include <begin_vertex>', X.vpos || '#include <begin_vertex>')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + (X.vpost || ''));
    sh.fragmentShader = FRAG_PARS + (X.fpars || '') + sh.fragmentShader
      .replace('#include <map_fragment>', FRAG_SURF + (X.fsurf || ''))
      .replace('#include <roughnessmap_fragment>', FRAG_ORM + (X.form || ''))
      .replace('#include <metalnessmap_fragment>', '')
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL + (X.fnormal || ''))
      .replace('#include <emissivemap_fragment>', FRAG_EMIT + (X.femit || ''))
      .replace('#include <aomap_fragment>', FRAG_LIGHT + (X.flight || ''));
  };
  const key = 'machine-skin:' + (o.key || 'std');
  m.customProgramCacheKey = () => key;
  m.userData.finish = false; m.userData.character = false; m.userData.U = U;
  m.userData.base = (o.channels || []).map(c => c.slice());
  return m;
}

/** Scale channel i of a material. */
export function chan(m, i, k) { const b = m.userData.base[i]; if (b) m.userData.U.uChan.value[i].set(b[0] * k, b[1] * k, b[2] * k, 1); }
export function tickMat(m, t) { const U = m.userData.U; U.uLook.value.x = t; U.uMisc.value.x = ENV.uExpo.value; }

/** Depth material matching a vertex extension. */
export function depthMaterial(key, U, X) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = VERT_PARS + (X.vpars || '') + sh.vertexShader.replace('#include <begin_vertex>', (X.vpre || '') + VERT_MAIN + (X.vmain || '') + '\n' + (X.vpos || '#include <begin_vertex>'));
  };
  d.customProgramCacheKey = () => 'machine-depth:' + key;
  return d;
}

// ------------------------------------------------------------------ close-up detail
// Baked atlases run out of texels up close. A tiling map taken from scanned worn steel is projected
// in the rest pose of each part. D.c: slope xy, tone. D.o: roughness, scratches, grime.
/** Extension and uniforms that add close-up detail. scale: repeats per metre. far: distance it fades out by. */
export function detailExt(D, scale = 1.5, k = 1, far = 14, more = {}) {
  if (!D) return { uniforms: more.uniforms || {}, ext: more };
  const j = (a, b) => (a || '') + (b || '');
  return {
    key: 'detail',
    uniforms: { uDetC: { value: D.c }, uDetO: { value: D.o }, uDetK: { value: new THREE.Vector3(scale, k, far) }, ...(more.uniforms || {}) },
    ext: {
      ...more,
      vpars: j('varying vec3 vOP; varying vec3 vON; varying vec3 vOX; varying vec3 vOY;\n', more.vpars),
      vpost: j(`vOP = position; vON = normal;
        mat3 dM = normalMatrix;
        #ifdef USE_SKINNING
          dM = normalMatrix * mat3(skinMatrix);
        #endif
        vOX = dM * vec3(1.0, 0.0, 0.0); vOY = dM * vec3(0.0, 1.0, 0.0);\n`, more.vpost),
      fpars: j('varying vec3 vOP; varying vec3 vON; varying vec3 vOX; varying vec3 vOY; uniform sampler2D uDetC; uniform sampler2D uDetO; uniform vec3 uDetK;\n', more.fpars),
      fsurf: j(/* glsl */`
        float dF = uDetK.y * (1.0 - smoothstep(uDetK.z * 0.4, uDetK.z, length(vViewPosition))) * step(mKind, 0.5);
        vec3 dC = vec3(0.5), dO = vec3(0.5, 0.0, 0.0), dD = vec3(0.0);
        {
          vec3 gp = vOP * uDetK.x; vec3 w = abs(normalize(vON)); w *= w; w *= w; w /= w.x + w.y + w.z;
          vec2 ux = gp.zy, uy = gp.xz + 0.37, uz = gp.xy + 0.71;
          // one dominant projection for the slow layer, three for the relief
          vec3 cx = texture2D(uDetC, ux).rgb, cy = texture2D(uDetC, uy).rgb, cz = texture2D(uDetC, uz).rgb;
          vec2 um = w.x > w.y && w.x > w.z ? ux : w.y > w.z ? uy : uz;
          dC = cx * w.x + cy * w.y + cz * w.z; dO = texture2D(uDetO, um).rgb;
          dD = vec3(0.0, cx.y - 0.5, cx.x - 0.5) * w.x + vec3(cy.x - 0.5, 0.0, cy.y - 0.5) * w.y + vec3(cz.x - 0.5, cz.y - 0.5, 0.0) * w.z;
          dO = mix(vec3(0.5, 0.0, 0.0), dO, dF); dC.b = mix(0.5, dC.b, dF);
          diffuseColor.rgb *= (1.0 + (dC.b - 0.5) * 1.3) * (1.0 - dO.b * 0.3);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.31, 0.33), dO.g * 0.35);
        }`, more.fsurf),
      form: j(`roughnessFactor = clamp(roughnessFactor + (dO.r - 0.5) * 0.45 + dO.b * 0.15 - dO.g * 0.1, 0.06, 1.0);
        metalnessFactor *= 1.0 - dO.b * 0.4;\n`, more.form),
      fnormal: j(`{ vec3 ox = normalize(vOX), oy = normalize(vOY); mat3 dB = mat3(ox, oy, cross(ox, oy)); normal = normalize(normal + dB * dD * 0.45 * dF); }\n`, more.fnormal),
    },
  };
}
