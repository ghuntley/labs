// Uniforms, textures and shader patches shared by the whole renderer.
import * as THREE from '../vendor/three.module.min.js';

const u = value => ({ value });
const col = (r = 0, g = 0, b = 0) => u(new THREE.Color(r, g, b));

// Every patched material reads these. Other modules may bind them too (see README, "Hooks").
export const U = {
  s2Time: u(0),
  s2SunDir: u(new THREE.Vector3(0.4, 0.8, 0.3).normalize()), // world space, toward the key light
  s2SunColor: col(3, 3, 3),       // key light radiance
  s2Ambient: col(0.4, 0.45, 0.5), // mean sky light
  s2Bounce: col(0.1, 0.08, 0.05), // light thrown up by the ground
  s2Rim: col(0.2, 0.2, 0.2),      // rim light on characters
  s2Fill: col(0.1, 0.1, 0.1),     // soft fill that keeps faces readable
  s2Fog: u(new THREE.Vector4(0.5, 0.6, 0.7, 0.002)), // colour, density
  s2FogP: u(new THREE.Vector4(0, 0.02, 1, 0)),       // base height, falloff, max, start
  s2FogSun: col(),
  s2Wind: u(new THREE.Vector4(0.8, 0.6, 1, 0)),      // direction x,z, strength
  s2Env: u(new THREE.Vector4(0, 0, 0, 1)),           // floor height, wetness, snow, weathering
  s2Misc: u(new THREE.Vector4(1, 1, 1, 1)),          // exposure, glow gain, relief range scale, relief step scale
  s2Air: u(new THREE.Vector4(0, 0, 0, 0)),           // leaf dapple, indoors, gaps in the canopy, 0
  s2Frame: u(new THREE.Vector4(0, 0, 0, 0)),         // temporal phase, 1 while frames accumulate, 0, 0
  s2Push: u([0, 1, 2, 3].map(() => new THREE.Vector4(0, -1e4, 0, 0))), // bodies parting the grass
  s2Noise: u(null), s2Wear: u(null), s2Water: u(null),
};

export const GLSL_UNIFORMS = /* glsl */`
#ifndef S2_UNIFORMS
#define S2_UNIFORMS
uniform float s2Time;
uniform vec3 s2SunDir, s2SunColor, s2Ambient, s2Bounce, s2Rim, s2Fill, s2FogSun;
uniform vec4 s2Fog, s2FogP, s2Wind, s2Env, s2Misc, s2Air;
uniform sampler2D s2Noise;
#endif
`;

export const GLSL_COMMON = /* glsl */`
float s2Sat(float x){ return clamp(x, 0., 1.); }
float s2Luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float s2Ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float s2Hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float s2Hash3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 s2Hash33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
`;

// Height fog shared by the post chain, the sky and any custom shader.
// fog = (rgb, density), p = (base height, falloff per metre, max opacity, start distance)
export const GLSL_FOG = /* glsl */`
#ifndef S2_FOG
#define S2_FOG
float s2FogAmount(vec3 ro, vec3 rd, float dist, vec4 fog, vec4 p){
  float k = max(p.y, 1e-4);
  float d = max(dist - p.w, 0.);
  float h0 = clamp((ro.y + rd.y * min(p.w, dist) - p.x) * k, -4., 40.);
  float dy = clamp(rd.y * d * k, -30., 60.);
  float integ = abs(dy) > 1e-3 ? (1. - exp(-dy)) / dy : 1. - dy * .5;
  return min(1. - exp(-max(fog.a * exp(-h0) * integ * d, 0.)), p.z);
}
vec3 s2FogColor(vec3 rd, vec3 fogc, vec3 sunc, vec3 sund){
  float s = max(dot(rd, sund), 0.);
  return fogc + sunc * (pow(s, 5.) * .5 + pow(s, 24.) * .7);
}
#endif
`;

export const FSQ_VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

// ---------------------------------------------------------------- textures
export function flat(r, g, b, a = 255, srgb = false) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; return t;
}

export const toColor = (c, out = new THREE.Color()) => {
  if (c === undefined || c === null) return out;
  if (c.isColor) return out.copy(c);
  if (Array.isArray(c) || ArrayBuffer.isView(c)) { const k = c[0] > 1 || c[1] > 1 || c[2] > 1 ? 1 / 255 : 1; return out.setRGB(c[0] * k, c[1] * k, c[2] * k, THREE.SRGBColorSpace); }
  if (typeof c === 'string' && /^\s*[\[(]?\s*[\d.]+\s*,/.test(c)) return toColor(c.replace(/[\[\]()]/g, '').split(',').map(Number), out);
  return out.set(c);
};
export const toVec3 = (v, out = new THREE.Vector3()) => (!v ? out : ArrayBuffer.isView(v) || Array.isArray(v) ? (v.length === 2 ? out.set(v[0], 0, v[1]) : out.set(v[0], v[1], v[2])) : v.isObject3D ? v.getWorldPosition(out) : v.x === undefined && v.pos ? toVec3(v.pos, out) : out.set(v.x, v.y, v.z));

// Loads library images, shrinking them for small tiers, and tracks what is in flight.
export class Textures {
  constructor(assets, { aniso = 4, max = 1024 } = {}) {
    this.assets = assets; this.aniso = aniso; this.max = max; this.cache = new Map(); this.pending = new Set(); this.epoch = 0; this.used = new Map();
  }
  url(p) { return this.assets?.url ? this.assets.url(p) : new URL('../' + p, import.meta.url).href; }
  track(p) { this.pending.add(p); const done = () => this.pending.delete(p); p.then(done, done); return p; }
  async settle() { while (this.pending.size) await Promise.allSettled([...this.pending]); }
  load(path, { srgb = false, repeat = true, max = this.max, flipY = true, keep = false } = {}) {
    const full = path.includes('/') && path.startsWith('assets/') ? path : 'assets/gfx/' + path;
    this.used.set(full, this.epoch);
    if (this.cache.has(full)) return this.cache.get(full);
    const p = this.track((async () => {
      const img = await this.image(full, max);
      const t = new THREE.Texture(img);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.flipY = flipY; t.anisotropy = repeat ? this.aniso : 1; t.needsUpdate = true; t.name = full; t.userData.keep = keep;
      return t;
    })());
    p.catch(e => { console.warn('gfx: texture failed', full, e?.message || e); });
    this.cache.set(full, p);
    return p;
  }
  async image(full, max) {
    const img = new Image(); img.decoding = 'async'; img.src = this.url(full);
    await img.decode();
    const big = Math.max(img.width, img.height);
    if (big <= max) return img;
    const k = max / big, c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  touch(path) { this.used.set('assets/gfx/' + path, this.epoch); }
  // Frees GPU copies of textures unused for a while. They upload again if needed.
  trim(keep = 1) {
    this.epoch++;
    for (const [k, p] of this.cache) if (this.epoch - (this.used.get(k) ?? 0) > keep) p.then(t => { if (!t.userData.keep) t.dispose(); }, () => {});
  }
}

export async function loadShared(T) {
  U.s2Noise.value ||= flat(128, 128, 128); U.s2Wear.value ||= flat(0, 128, 128); U.s2Water.value ||= flat(128, 128, 128);
  const one = (n, k) => T.load(n + '.webp', { keep: true, max: 512 }).then(t => { U[k].value = t; }, () => {});
  await Promise.all([one('noise', 's2Noise'), one('wear', 's2Wear'), one('water', 's2Water')]);
}

// ---------------------------------------------------------------- global shader patches
// These reach every lit material in the scene, including ones gfx never sees.
let patched = false;
// Shared with every lit material, patched or not. Plain objects survive three's cloning by reference.
// x: noise phase. y: penumbra growth of the near map (uv per unit depth). z: same for the far map. w: widest penumbra of the near map in uv (0 = off).
export const SHADOW_U = { value: { x: 0, y: 0, z: 0, w: 0 } };
export function patchChunks(soft = 12, hard = false) {
  if (patched) return; patched = true;
  const C = THREE.ShaderChunk;
  for (const k of ['standard', 'physical', 'lambert', 'phong', 'toon', 'shadow']) if (THREE.ShaderLib[k]) THREE.ShaderLib[k].uniforms.s2Sh = SHADOW_U;

  // Softer sun shadows: a rotated disc of taps.
  if (soft > 0) {
    const sm = C.shadowmap_pars_fragment, at = sm.lastIndexOf('float getShadow(');
    const disc = (i, n) => `float r = sqrt( ( float( ${i} ) + 0.5 ) / ${n}.0 ), t = float( ${i} ) * 2.39996; vec2 o = rot * vec2( cos( t ), sin( t ) ) * r;`;
    const bil = `vec2 st = ( shadowCoord.xy + o ) * shadowMapSize - 0.5, f = fract( st ), b = ( floor( st ) + 0.5 ) / shadowMapSize, e = 1.0 / shadowMapSize;
			float c0 = texture2DCompare( shadowMap, b, shadowCoord.z ), c1 = texture2DCompare( shadowMap, b + vec2( e.x, 0.0 ), shadowCoord.z );
			float c2 = texture2DCompare( shadowMap, b + vec2( 0.0, e.y ), shadowCoord.z ), c3 = texture2DCompare( shadowMap, b + e, shadowCoord.z );
			s += mix( mix( c0, c1, f.x ), mix( c2, c3, f.x ), f.y );`;
    const one = 's += texture2DCompare( shadowMap, shadowCoord.xy + o, shadowCoord.z );';
    const N = soft > 8 ? 16 : 10, B = soft > 8 ? 10 : 8;
    C.shadowmap_pars_fragment = sm.slice(0, at) + sm.slice(at).replace('float getShadow( sampler2D shadowMap', `
	uniform vec4 s2Sh;
	float texture2DCompare( sampler2D depths, vec2 uv, float compare ) { return step( compare, textureLod( depths, uv, 0.0 ).r ); }
	float s2Shadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float grow, float most ) {
		shadowCoord.xyz /= shadowCoord.w; shadowCoord.z += shadowBias;
		if ( shadowCoord.x < 0.0 || shadowCoord.x > 1.0 || shadowCoord.y < 0.0 || shadowCoord.y > 1.0 || shadowCoord.z > 1.0 ) return 1.0;
		vec2 texel = shadowRadius / shadowMapSize;
		float a = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) + s2Sh.x * 0.618034 );
		mat2 rot = mat2( cos( a ), sin( a ), - sin( a ), cos( a ) );
		float s = 0.0;
		${hard ? `if ( s2Sh.w > 0.0 && grow > 0.0 ) {
			// Contact hardening: find how far off the blockers are and widen the penumbra with that distance.
			float px = 1.0 / shadowMapSize.x, reach = max( most, texel.x * 2.0 ), sum = 0.0, cnt = 0.0;
			// depth per uv for a surface at 45 degrees; keeps sloped ground from shadowing itself
			float lean = abs( shadowBias ) * 0.5 / ( px * 1.2 );
			for ( int i = 0; i < ${B}; i ++ ) {
				${disc('i', B)}
				float d = textureLod( shadowMap, shadowCoord.xy + o * reach, 0.0 ).r;
				if ( d < shadowCoord.z - r * reach * lean ) { sum += d; cnt += 1.0; }
			}
			float mid = textureLod( shadowMap, shadowCoord.xy, 0.0 ).r;
			if ( mid < shadowCoord.z ) { sum += mid; cnt += 1.0; }
			if ( cnt == 0.0 ) return 1.0;
			float rad = clamp( ( shadowCoord.z - sum / cnt ) * grow, max( px * 1.1, texel.x * 0.55 ), reach );
			if ( cnt > ${B}.5 && rad < reach * 0.8 ) return 1.0 - shadowIntensity;
			if ( rad > px * 3.0 ) {
				for ( int i = 0; i < ${N}; i ++ ) {
					${disc('i', N)}
					s += texture2DCompare( shadowMap, shadowCoord.xy + o * rad, shadowCoord.z - r * rad * lean * 0.6 );
				}
				return mix( 1.0, s / ${N}.0, shadowIntensity );
			}
			texel = vec2( rad );
		}` : ''}
		for ( int i = 0; i < ${soft}; i ++ ) {
			float r = sqrt( ( float( i ) + 0.5 ) / ${soft}.0 ), t = float( i ) * 2.39996;
			vec2 o = rot * vec2( cos( t ), sin( t ) ) * r * texel;
			// bilinear comparison keeps edges smooth
			${soft > 8 ? bil : one}
		}
		return mix( 1.0, s / ${soft}.0, shadowIntensity );
	}
	float getShadow( sampler2D shadowMap`);
  }
  const SH = soft > 0 ? 's2Shadow' : 'getShadow';
  const args = (i, x = '') => `directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ]${x}`;
  // the far map's penumbra follows from the ratio of the two maps' scales
  const sun = i => args(i, soft > 0 ? (i ? ', s2Sh.z, s2Sh.w * 0.25' : ', s2Sh.y, s2Sh.w') : '');

  // Two cascades: the second shadow-casting directional light carries no light of its own and
  // only extends the first one's shadow into the distance.
  const a = C.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  const b = C.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a < 0 || b < 0) return;
  const edge = i => `( min( min( vDirectionalShadowCoord[ ${i} ].x, vDirectionalShadowCoord[ ${i} ].y ), min( 1.0 - vDirectionalShadowCoord[ ${i} ].x, 1.0 - vDirectionalShadowCoord[ ${i} ].y ) ) )`;
  const block = `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	float s2SunVis = 1.0;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		#if UNROLLED_LOOP_INDEX == 0
		if ( receiveShadow ) {
			#if NUM_DIR_LIGHT_SHADOWS > 1
			float s2e0 = ${edge(0)}, s2e1 = ${edge(1)};
			float s2w = smoothstep( 0.02, 0.12, s2e0 );
			float s2far = 1.0;
			if ( s2w < 1.0 ) s2far = mix( 1.0, ${SH}( ${sun(1)} ), smoothstep( 0.0, 0.1, s2e1 ) );
			s2SunVis = s2w > 0.0 ? mix( s2far, ${SH}( ${sun(0)} ), s2w ) : s2far;
			#else
			s2SunVis = mix( 1.0, ${SH}( ${sun(0)} ), smoothstep( 0.0, 0.08, ${edge(0)} ) );
			#endif
			#ifdef S2_FACE_SUN
			S2_FACE_SUN
			#endif
			directLight.color *= s2SunVis;
		}
		#elif UNROLLED_LOOP_INDEX > 1
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( ${args('i')} ) : 1.0;
		#endif
		#endif
		#ifdef S2_SUN_HOOK
		#if UNROLLED_LOOP_INDEX == 0
		S2_SUN_HOOK
		#endif
		#endif
		#ifdef S2_BAKE_SUN
		S2_BAKE_SUN
		#endif
		#ifdef S2_RIG_SUN
		S2_RIG_SUN
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#ifdef S2_RIG_HOOK
	S2_RIG_HOOK
#endif

`;
  // Hooks for shot lighting on characters (rig.js). They live in the shared chunks so that shaders
  // which expand those chunks themselves still get them.
  const hook = n => `#ifdef ${n}\n${n}\n#endif\n`;
  const cut = C.lights_fragment_begin.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )');
  const vis = (src, at) => src.replace(/RE_Direct\( directLight,/g, m => `\n#ifdef S2_LAMP_VIS\n#define S2_LAMP_AT ${at}\nS2_LAMP_VIS\n#undef S2_LAMP_AT\n#endif\n` + hook('S2_LAMP_HOOK') + m);
  const lamps = vis(C.lights_fragment_begin.slice(0, cut), 'pointLight.position').replace('IncidentLight directLight;', 'IncidentLight directLight;\n' + hook('S2_BAKE_PRE') + hook('S2_LAMP_PRE') + hook('S2_LIGHT_PRE'))
    + vis(C.lights_fragment_begin.slice(cut, a), 'spotLight.position');
  C.lights_fragment_begin = lamps + block + C.lights_fragment_begin.slice(b);
  C.lights_fragment_maps = C.lights_fragment_maps.replace('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )', m => `#if defined( RE_IndirectDiffuse )\n${hook('S2_BAKE_HOOK')}${hook('S2_LAMP_AMB')}${hook('S2_AMB_HOOK')}#endif\n` + m) + `\n#if defined( RE_IndirectSpecular )\n${hook('S2_BAKE_SPEC')}${hook('S2_SPEC_HOOK')}#endif\n`;
  C.alphatest_fragment = `
#ifdef S2_ALPHA_HOOK
S2_ALPHA_HOOK
#endif
` + C.alphatest_fragment;

  // Practical lights fall off a little more gently up close, so a candle never burns a white hole in the wall beside it.
  C.lights_pars_begin = C.lights_pars_begin.replace('float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );',
    'float distanceFalloff = 1.0 / ( pow( lightDistance, decayExponent ) + 0.8 );')
    // and gather into pools instead of washing a whole room evenly
    .replace('distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );', 'distanceFalloff *= pow2( saturate( 1.0 - pow2( lightDistance / cutoffDistance ) ) ) * 1.15;');
}
