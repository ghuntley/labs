// Carries the shot light into any lit material built on three.js's light loop.
// The rig's lights go through the material's own RE_Direct, so skin, hair and cloth answer them in their own way.
import * as THREE from './three.js';
import { TEMPORAL_PARS } from './hooks.js';

// Per figure:
// 0 head, weight   1 toward the key, wrap   2 key irradiance, shadow   3 toward the fill, share of fill that is flat
// 4 fill irradiance, distance of the key   5 toward the rim, tightness   6 rim irradiance, reach down the body
// 7 kept of lamps, sun, ambient, reflections   8 from head to hips, scale on specular
// 9 tile x, tile width, softness (uv), depth bias   10 normal offset (m), texels per tile, warmth in the penumbra
// 11 position of a lamp left to the set alone, on
// 12 x: reach of the fine shadow round the head (m), w: strength of the figure's own shadow from the sun
export const RIG_N = 13;

const pars = taps => `${TEMPORAL_PARS}
#define GFX_RIG
uniform vec4 gfxRig[${RIG_N}]; uniform vec4 gfxRigK; // per material: key, fill, rim, kept ambient
${taps ? `uniform highp sampler2D gfxRigMap; uniform mat4 gfxRigM;
float gfxRigVis(vec3 P, vec3 N){
#ifdef C_STRAND
  // grooms carry their own shading; they look up the shadow from outside their mass
  #ifdef C_BEARD
  P += N * 0.015;
  #else
  P += N * 0.03;
  #endif
#endif
  vec4 c = gfxRigM * vec4(P + N * gfxRig[10].x, 1.0); vec3 s = c.xyz / c.w;
  vec2 e = min(s.xy, 1.0 - s.xy); float edge = smoothstep(0.0, 0.06, min(e.x, e.y));
  if (edge <= 0.0 || s.z >= 1.0) return 1.0;
  float r = gfxRig[9].z, z = s.z - gfxRig[9].w, a0 = gfxDither(gl_FragCoord.xy) * 6.2832, v = 0.0;
  vec2 lo = vec2(gfxRig[9].x, 0.0), sc = vec2(gfxRig[9].y, 1.0);
  for (int i = 0; i < ${taps}; i++) {
    float f = (float(i) + 0.5) / ${taps}.0, a = a0 + float(i) * 2.39996;
    vec2 q = clamp(s.xy + vec2(cos(a), sin(a)) * sqrt(f) * r, 0.002, 0.998);
    v += step(z, textureLod(gfxRigMap, lo + q * sc, 0.0).r);
  }
  return mix(1.0, v / ${taps}.0, edge);
}` : 'float gfxRigVis(vec3 P, vec3 N){ return 1.0; }'}
vec3 gfxToView(vec3 d){ return normalize((viewMatrix * vec4(d, 0.0)).xyz); }
`;

const SUN_SHADOW = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
const RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

const DIRECT = `
float gfxW = gfxRig[0].w;
if (gfxW > 0.0) {
  vec3 rP = cameraPosition + geometryPosition * mat3(viewMatrix);
  vec3 rN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  // falls away down the body
  vec3 ax = gfxRig[8].xyz, rel = rP - gfxRig[0].xyz;
  float along = max(dot(rel, ax) / max(dot(ax, ax), 1e-4), 0.0) * length(ax);
  float fall = mix(1.0, 0.35, smoothstep(0.25, gfxRig[6].w, along));
  vec3 spec0 = reflectedLight.directSpecular;
  // key
  vec3 toK = gfxRig[0].xyz + gfxRig[1].xyz * gfxRig[4].w - rP; float dk = length(toK);
  vec3 K = gfxToView(toK / dk);
  float vis = gfxRig[2].w > 0.0 ? mix(1.0, gfxRigVis(rP, rN), gfxRig[2].w) : 1.0;
  float att = clamp(gfxRig[4].w * gfxRig[4].w / max(dk * dk, 0.04), 0.6, 1.5);
  vec3 kc = gfxRig[2].rgb * fall * att * gfxRigK.x;
  directLight.direction = K; directLight.visible = true;
  directLight.color = kc * mix(vec3(vis), pow(vec3(vis), vec3(0.75, 1.0, 1.15)), gfxRig[10].z);
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  reflectedLight.directSpecular = spec0 + (reflectedLight.directSpecular - spec0) * gfxRig[8].w;
  // a broad source wraps a little past the terminator
#if !defined(C_SKIN) && !defined(C_EYE) && !defined(C_HAIR)
  float nl = dot(geometryNormal, K), wr = gfxRig[1].w;
  reflectedLight.directDiffuse += kc * max(saturate((nl + wr) / (1.0 + wr)) - saturate(nl), 0.0) * mix(0.5, 1.0, vis) * material.diffuseColor * RECIPROCAL_PI;
#endif
  // fill
  vec3 F = gfxToView(gfxRig[3].xyz);
  float fw = mix(saturate(dot(geometryNormal, F) * 0.6 + 0.4) * 1.25, 1.0, gfxRig[3].w);
  gfxFill = gfxRig[4].rgb * fw * gfxRigK.y * mix(1.0, fall, 0.5);
  // rim
  vec3 R = gfxToView(gfxRig[5].xyz);
  float fr = pow(1.0 - saturate(dot(nonPerturbedNormal, geometryViewDir)), gfxRig[5].w);
  float rs = saturate(dot(nonPerturbedNormal, R) * 0.9 + 0.35);
  vec3 rc = gfxRig[6].rgb * fr * rs * fall * gfxRigK.z;
#ifdef C_STRAND
  reflectedLight.directDiffuse += rc * (material.diffuseColor * 1.2 + 0.015) * RECIPROCAL_PI;
#else
  reflectedLight.directDiffuse += rc * (material.diffuseColor * 0.8 + 0.06) * RECIPROCAL_PI;
#endif
  reflectedLight.directSpecular += rc * 0.04 * gfxRig[8].w;
}
`;
const INDIRECT = `
if (gfxW > 0.0) {
  float ka = mix(1.0, gfxRig[7].z * gfxRigK.w, gfxW), ks = mix(1.0, gfxRig[7].w, gfxW);
  reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * ka + gfxFill * material.diffuseColor * RECIPROCAL_PI;
  reflectedLight.indirectSpecular *= ks;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect *= ks;
  #endif
  #ifdef USE_SHEEN
  sheenSpecularIndirect *= ka;
  #endif
}
`;

// Returns the rewritten fragment shader, or null when its light loop is not recognised.
export function rigShader(fs, taps = 8) {
  const C = THREE.ShaderChunk;
  let f = fs.replace('#include <lights_fragment_begin>', () => C.lights_fragment_begin).replace('#include <lights_fragment_end>', () => C.lights_fragment_end);
  const start = f.indexOf('IncidentLight directLight;');
  const mid = f.indexOf('#if defined( RE_IndirectDiffuse )', start);
  const endAt = f.indexOf('RE_IndirectSpecular( radiance', mid);
  if (start < 0 || mid < 0 || endAt < 0 || !f.includes('void main')) return null;
  const end = f.indexOf('#endif', endAt); if (end < 0) return null;
  const main = f.search(/void\s+main\s*\(/); if (main < 0 || main > start) return null;
  let loop = f.slice(start, mid);
  const sunAt = loop.search(/#if \( NUM_(SUN|DIR)_LIGHTS > 0 \)/);
  // the figure's finer shadow from the sun joins the set's coarser one
  if (taps) loop = loop.replace(SUN_SHADOW, () => `${SUN_SHADOW}
    if (gfxRig[12].w > 0.0 && gfxW0 > 0.0 && directLight.visible && receiveShadow) {
      vec3 gP = cameraPosition + geometryPosition * mat3(viewMatrix);
      // it fades out round the head and neck, well inside the edges of its map
      float gk = gfxRig[12].w * (1.0 - smoothstep(gfxRig[12].x * 0.65, gfxRig[12].x, distance(gP, gfxRig[0].xyz)));
      #ifdef C_WEAR
      gk = 0.0; // coarse folds of clothing stay with the set's shadow
      #endif
      if (gk > 0.0) {
        float gv = gfxRigVis(gP, inverseTransformDirection(nonPerturbedNormal, viewMatrix));
        directLight.color *= mix(vec3(1.0), pow(vec3(gv), vec3(0.85, 1.0, 1.1)), gk);
      }
    }`);
  const lamp = `directLight.color *= mix(1.0, gfxRig[7].x, gfxW0); ${RE}`,
    point = `if (gfxRig[11].w > 0.5 && distance(pointLight.position, (viewMatrix * vec4(gfxRig[11].xyz, 1.0)).xyz) < 0.01) directLight.color *= 1.0 - gfxW0; ${lamp}`, sun = `directLight.color *= mix(1.0, gfxRig[7].y, gfxW0); ${RE}`;
  const spotAt = loop.search(/#if \( NUM_SPOT_LIGHTS > 0 \)/), cutS = sunAt < 0 ? loop.length : sunAt, cutP = spotAt < 0 ? cutS : spotAt;
  loop = loop.slice(0, cutP).split(RE).join(point) + loop.slice(cutP, cutS).split(RE).join(lamp) + loop.slice(cutS).split(RE).join(sun);
  loop = loop.replace('IncidentLight directLight;', 'IncidentLight directLight; float gfxW0 = gfxRig[0].w; vec3 gfxFill = vec3(0.0);');
  const tail = f.slice(end + 6);
  return f.slice(0, main) + pars(taps) + f.slice(main, start) + loop + DIRECT + f.slice(mid, end + 6) + INDIRECT + tail;
}
