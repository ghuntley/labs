// Extends three's standard lighting for every material in the scene:
// cascaded sun shadows, bounce-light volume, canopy dapple, character key/fill/rim,
// translucency, underlight and height fog.
import * as THREE from '../vendor/three.module.min.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, FOG_GLSL, DAPPLE_GLSL, GI_GLSL } from './shared.js';

let installed = false;

const SHADOW = /* glsl */`
#ifdef USE_SHADOWMAP
float gShadowTap(sampler2D m, vec2 size, vec2 uv, float z){
  vec2 st = uv * size - .5, f = fract(st), b = (floor(st) + .5) / size, t = 1. / size;
  float a = texture2DCompare(m, b, z), c = texture2DCompare(m, b + vec2(t.x, 0.), z);
  float d = texture2DCompare(m, b + vec2(0., t.y), z), e = texture2DCompare(m, b + t, z);
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
float gShadow(sampler2D m, vec2 size, float bias, float radius, vec3 c){
  c.z += bias;
  #if GFX_Q >= 2
  float ang = 6.2831 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  mat2 rot = mat2(cos(ang), sin(ang), -sin(ang), cos(ang));
  vec2 t = radius / size; float s = 0.;
  #if GFX_Q >= 3
  s += gShadowTap(m, size, c.xy + rot * vec2( 1.0,  .3) * t, c.z);
  s += gShadowTap(m, size, c.xy + rot * vec2(-.3, 1.0) * t, c.z);
  s += gShadowTap(m, size, c.xy + rot * vec2(-1.0, -.3) * t, c.z);
  s += gShadowTap(m, size, c.xy + rot * vec2( .3, -1.0) * t, c.z);
  s += gShadowTap(m, size, c.xy + rot * vec2( .2, .1) * t, c.z);
  return s / 5.;
  #else
  s += gShadowTap(m, size, c.xy + rot * vec2(.8, .4) * t, c.z);
  s += gShadowTap(m, size, c.xy - rot * vec2(.8, .4) * t, c.z);
  return s / 2.;
  #endif
  #else
  return gShadowTap(m, size, c.xy, c.z);
  #endif
}
float gEdge(vec3 c){ vec2 e = abs(c.xy * 2. - 1.); return (c.z > 1. || c.z < 0.) ? 2. : max(e.x, e.y); }
#endif
`;

const DIR = /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	getDirectionalLightInfo( directionalLights[ 0 ], directLight );
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	if ( receiveShadow && ( dot( geometryNormal, directLight.direction ) > -.6 || gSss > 0. ) ) {
		vec3 c0 = vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w;
		float e0 = gEdge( c0 ), sh = 1.;
		directionalLightShadow = directionalLightShadows[ 0 ];
		float inten = directionalLightShadow.shadowIntensity;
		#if NUM_DIR_LIGHT_SHADOWS > 1
		float w0 = 1. - smoothstep( .82, .97, e0 );
		if ( w0 > 0. ) sh = gShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, c0 );
		if ( w0 < 1. ) {
			vec3 c1 = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
			float e1 = gEdge( c1 ), s1 = 1.;
			if ( e1 < 1. ) s1 = mix( gShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, c1 ), 1., smoothstep( .85, 1., e1 ) );
			sh = mix( s1, sh, w0 );
		}
		#else
		if ( e0 < 1. ) sh = mix( gShadow( directionalShadowMap[ 0 ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, c0 ), 1., smoothstep( .85, 1., e0 ) );
		#endif
		gSunVis = mix( 1., sh, inten );
	}
	#endif
	gSunVis *= gDappleAt( gWP );
	gSunRaw = directLight.color * gSunVis;
	directLight.color *= gSunVis * gSelf;
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	gExtra( directLight, gSunRaw, geometryNormal, geometryViewDir, material.diffuseColor, reflectedLight );
#endif
`;

const EXTRA = /* glsl */`
float gSss = 0., gSelf = 1., gSunVis = 1., gOcc = 1., gWrap = 0., gCharK = 1., gTrans = 0.;
vec3 gSssCol = vec3(1., .6, .4), gWP = vec3(0.), gSunRaw = vec3(0.);
void gExtra(IncidentLight l, vec3 raw, vec3 n, vec3 v, vec3 alb, inout ReflectedLight o){
  float nl = dot(n, l.direction);
  #ifdef GFX_CHAR
  // soft wrap keeps faces readable across the terminator
  float wr = saturate((nl + .45) / 1.45); wr *= wr;
  o.directDiffuse += max(wr - saturate(nl), 0.) * raw * alb * RECIPROCAL_PI * gFill.w * vec3(1., .85, .75);
  #endif
  if (gWrap > 0.) { float wr = saturate((nl + gWrap) / (1. + gWrap)); o.directDiffuse += max(wr - saturate(nl), 0.) * raw * alb * RECIPROCAL_PI; }
  if (gSss > 0.) {
    float wr = saturate((nl + .6) / 1.6) - saturate(nl);
    float back = pow(saturate(dot(v, -normalize(l.direction + n * .35))), 4.);
    float thru = saturate(-nl) * .5 + .25;
    o.directDiffuse += raw * alb * gSssCol * gSss * gMisc.y * RECIPROCAL_PI * (max(wr, 0.) * .8 + back * 1.6 + thru * gTrans);
  }
}
`;

const INDIRECT = /* glsl */`
{
  vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
  vec4 gi = gGiAt(gWP + wn * .4, wn);
  float vis = gi.a * gOcc;
  #ifdef GFX_CHAR
  vis = mix(vis, 1., .45);
  #endif
  iblIrradiance = iblIrradiance * vis * gUnder2.w + gi.rgb * gOcc;
  irradiance *= mix(1., vis, .7);
  radiance *= mix(1., vis, .85);
  #if !defined( USE_ENVMAP )
  irradiance += mix(gGnd.rgb, gAmb.rgb, wn.y * .5 + .5) * vis * PI;
  #endif
  if (gUnder.r + gUnder.g > 0.) {
    float k = exp(-max(gWP.y - gUnder.w, 0.) / gUnder2.x);
    irradiance += gUnder.rgb * k * saturate(.55 - wn.y * .6) * PI * gOcc;
  }
  if (gSss > 0.) irradiance += (iblIrradiance + irradiance) * gSssCol * gSss * .12 * gMisc.y;
}
`;

const AFTER = /* glsl */`
{
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  #ifdef GFX_CHAR
  vec3 alb = material.diffuseColor + material.specularColor * .25;
  float key = saturate(dot(geometryNormal, gKey.xyz) * .6 + .4);
  reflectedLight.indirectDiffuse += alb * gFill.rgb * (key * key * .8 + .2) * gKey.w * gCharK;
  float rim = pow(1. - nv, gRim.w);
  vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
  float side = .45 + .55 * saturate(dot(wn, gSun.xyz) * .7 + .5);
  float up = saturate(wn.y * .8 + .75);
  reflectedLight.indirectDiffuse += gRim.rgb * rim * side * up * (.35 + alb * 1.6) * gCharK * gOcc;
  #else
  if (gUnder2.y > 0.) {
    float rim = pow(1. - nv, 4.) * saturate(dot(-geometryViewDir, directionalLights[0].direction) * .8 + .2);
    reflectedLight.indirectDiffuse += gSunCol.rgb * material.diffuseColor * rim * gUnder2.y * (.25 + .75 * gSunVis);
  }
  #endif
}
`;

export function installLighting() {
  if (installed) return; installed = true;
  const C = THREE.ShaderChunk;

  // Sun cascades apply to every lit material, hooked or not.
  const lb = C.lights_fragment_begin;
  const a = lb.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = lb.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  const head = lb.slice(0, a).replaceAll('RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
    'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n#ifdef GFX\ngExtra( directLight, directLight.color, geometryNormal, geometryViewDir, material.diffuseColor, reflectedLight );\n#endif');
  C.lights_fragment_begin = head + '#ifdef GFX\n' + DIR + '\n#else\n' + lb.slice(a, b) + '\n#endif\n' + lb.slice(b);

  // Softer near falloff so torches do not burn out the hand that holds them.
  C.lights_pars_begin = C.lights_pars_begin.replace('float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );',
    'float distanceFalloff = 1.0 / ( pow( lightDistance, decayExponent ) + 0.35 );');

  C.lights_physical_pars_fragment += `\n#ifdef GFX\n${EXTRA}\n#endif\n`;
  C.shadowmap_pars_fragment += `\n#ifdef GFX\n${SHADOW}\n#endif\n`;
  C.lights_fragment_maps += `\n#ifdef GFX\n${INDIRECT}\n#endif\n`;
  C.lights_fragment_end += `\n#ifdef GFX\n${AFTER}\n#endif\n`;

  C.fog_pars_vertex += '\n#ifdef GFX\nvarying vec3 gFogW;\n#endif\n';
  C.fog_vertex += '\n#ifdef GFX\ngFogW = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);\n#endif\n';
  C.fog_pars_fragment += `\n#ifdef GFX\nvarying vec3 gFogW;\n#ifndef GFX_COMMON\n#define GFX_COMMON\n${NOISE_GLSL}${UNIFORMS_GLSL}${FOG_GLSL}\n#endif\n#endif\n`;
  C.fog_fragment = `#if defined(GFX) && defined(USE_FOG)
  { vec4 gf = gFogAt(cameraPosition, gFogW);
  #ifdef GFX_ADDITIVE
  gl_FragColor.rgb *= 1. - gf.a;
  #else
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gf.rgb, gf.a);
  #endif
  }
  #else
  ${C.fog_fragment}
  #endif`;
}

export const COMMON_GLSL = `#ifndef GFX_COMMON\n#define GFX_COMMON\n${NOISE_GLSL}${UNIFORMS_GLSL}${FOG_GLSL}\n#endif\n${DAPPLE_GLSL}${GI_GLSL}\n`;

// Per-material state lives off userData so cloning and JSON stay clean.
export const STATE = new WeakMap();
export const cfg = { level: 3, version: 0 };

export function stateOf(m) { let s = STATE.get(m); if (!s) STATE.set(m, s = { defs: {}, uniforms: {}, patch: null, key: '' }); return s; }

// Wraps a material's compile hook once. The owner's own hook runs first.
export function hook(m) {
  if (!m || m.isShaderMaterial || m.isRawShaderMaterial) return null;
  const std = !!m.isMeshStandardMaterial;
  if (!std && !(m.isMeshBasicMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial)) return null;
  let s = STATE.get(m);
  if (s?.hooked && m.onBeforeCompile === s.fn) return s;
  s = stateOf(m);
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  const own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') || prev !== THREE.Material.prototype.onBeforeCompile;
  const ownKey = prevKey.call(m);
  s.own = own; s.hooked = true;
  s.fn = function (sh, r) {
    if (own) prev.call(this, sh, r);
    if (m.userData?.gfx === false || sh.fragmentShader.includes('#define GFX\n')) return;
    Object.assign(sh.uniforms, U, s.uniforms);
    let defs = `#define GFX\n#define GFX_Q ${cfg.level}\n`;
    if (m.blending === THREE.AdditiveBlending) defs += '#define GFX_ADDITIVE\n';
    for (const k in s.defs) if (s.defs[k]) defs += `#define ${k} ${s.defs[k] === true ? '' : s.defs[k]}\n`;
    if (std) {
      sh.fragmentShader = defs + sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + COMMON_GLSL)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\ngWP = cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition);');
      sh.vertexShader = defs + sh.vertexShader.replace('#include <common>', '#include <common>\n' + NOISE_GLSL + UNIFORMS_GLSL);
    } else {
      sh.fragmentShader = defs + sh.fragmentShader; sh.vertexShader = defs + sh.vertexShader;
    }
    s.patch?.(sh, r);
  };
  m.onBeforeCompile = s.fn;
  m.customProgramCacheKey = () => `g${cfg.level}|${ownKey}|${s.key}|${Object.keys(s.defs).filter(k => s.defs[k]).join()}|${m.blending === THREE.AdditiveBlending ? 1 : 0}`;
  m.needsUpdate = true;
  return s;
}
