// Extends three's standard lighting for every material in the scene:
// cascaded sun shadows, bounce-light volume, canopy dapple, character key/fill/rim,
// translucency, underlight and height fog.
import * as THREE from '../vendor/three.module.min.js';
import { SHOT_PARS, SHOT_DIRECT, SHOT_INDIRECT, SHOT_AFTER } from './shotglsl.js';
import { U, NOISE_GLSL, UNIFORMS_GLSL, FOG_GLSL, DAPPLE_GLSL, GI_GLSL, STRATA_GLSL } from './shared.js';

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
  float ang = 6.2831 * gDither(gl_FragCoord.xy);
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
	#ifdef GFX_CHAR
	if ( receiveShadow ) {
	#else
	if ( receiveShadow && ( dot( geometryNormal, directLight.direction ) > -.6 || gSss > 0. ) ) {
	#endif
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
	gPool = gDappleAt( gWP );
	gSunVis *= gPool;
	#ifdef GFX_CHAR
	vec3 gSunIn = directLight.color;
	directLight.color = gRig2.w > 0. ? gRigLight( directLight.color, gRig2.x ) : directLight.color * gChar.x;
	if ( gSw > 0. ) directLight.color = mix( directLight.color, gSunIn * gSkeepS, gSw );
	#endif
	gSunRaw = directLight.color * gSunVis;
	directLight.color *= gSunVis * gSelf;
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	gExtra( directLight, gSunRaw, geometryNormal, geometryViewDir, material.diffuseColor, reflectedLight );
#endif
#ifdef GFX_CHAR
${SHOT_DIRECT}
#endif
// Light carried by shafts inside closed rooms, where the sun itself cannot enter.
if ( gShape.y > 0. ) {
	for ( int i = 0; i < 4; i ++ ) {
		if ( float( i ) >= gShape.y ) break;
		vec3 A = gBeamA[ i ].xyz, ax = gBeamB[ i ].xyz - A; float L = length( ax ); ax /= L;
		vec3 p = gWP - A; float t = dot( p, ax ), h = t / L;
		if ( h < -.3 ) continue;
		float r = mix( gBeamA[ i ].w, gBeamB[ i ].w, saturate( h ) );
		vec3 off = ( p - ax * t ) / r;
		float d = length( off ), bars = 1.;
		if ( gShape2.y > 0. ) {
			// hard beams are slabs thrown by a tall window, crossed by its mullions
			vec3 sx = normalize( cross( ax, abs( ax.y ) < .99 ? vec3( 0., 1., 0. ) : vec3( 1., 0., 0. ) ) ), sy = cross( sx, ax );
			vec2 q = vec2( dot( off, sx ), dot( off, sy ) / 1.3 );
			d = mix( d, max( abs( q.x ), abs( q.y ) ), gShape2.y );
			vec2 bar = abs( fract( q * vec2( 1.5, 1. ) + .5 ) - .5 );
			bars = mix( 1., .25 + .75 * smoothstep( .03, .08, min( bar.x, bar.y * 1.5 ) ), gShape2.y );
		}
		float m = smoothstep( mix( 1.25, 1.05, gShape2.y ), mix( .45, .92, gShape2.y ), d ) * bars * smoothstep( -.1, .15, h ) * ( 1. - smoothstep( mix( 1.1, 1.6, gShape2.y ), mix( 1.8, 2.4, gShape2.y ), h ) );
		// spill: soft light shed around the beam, arriving from its axis
		vec3 src = A + ax * clamp( t - r * 1.5, r, L * .8 ), to = src - gWP; float sd = length( to ) / ( gBeamB[ i ].w * 2.5 + 1. );
		float sp = gBeamC[ i ].w / ( 1. + sd * sd * 2. ) * ( 1. - smoothstep( 1.5, 3., sd ) );
		if ( m + sp < .004 ) continue;
		directLight.direction = mat3( viewMatrix ) * normalize( mix( normalize( to ), -ax, m / ( m + sp ) ) );
		directLight.color = gBeamC[ i ].rgb * ( m + sp ); directLight.visible = true;
		#ifdef GFX_CHAR
		gLamp( directLight );
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		gExtra( directLight, directLight.color, geometryNormal, geometryViewDir, material.diffuseColor, reflectedLight );
	}
}
`;

const EXTRA = /* glsl */`
float gSss = 0., gSelf = 1., gSunVis = 1., gOcc = 1., gWrap = 0., gCharK = 1., gTrans = 0., gVis = 1., gEdgeK = 0., gEmberK = .12, gPool = 1., gUnderK = 0., gGlint = 0., gHeap = 0., gLift = 1.;
vec3 gHeapN = vec3(0., 1., 0.);
vec3 gSssCol = vec3(1., .6, .4), gWP = vec3(0.), gSunRaw = vec3(0.);
vec2 gCov = vec2(1., 1e4);
uniform vec4 gBeamA[4], gBeamB[4], gBeamC[4];
// Brightness that also counts saturated reds, which plain luma underrates.
float gMag(vec3 c){ return mix(gLuma(c), max(c.r, max(c.g, c.b)), .5); }
#ifdef GFX_CHAR
// In dim, strongly coloured scenes characters are lit like a film set: scene light is rescaled,
// pulled toward the rig's own colour and held under a ceiling.
vec3 gRigLight(vec3 c, float gain){
  vec3 plain = c * gChar.x;
  if (gRig2.w <= 0.) return plain;
  c *= gain; float m = gMag(c);
  if (m < 1e-6) return vec3(0.);
  vec3 hue = mix(c / m, gRig.rgb, gRig.w);
  float k = gRig2.z; m = m * k / sqrt(k * k + m * m);
  return mix(plain, hue * m, gRig2.w);
}
${SHOT_PARS}
#endif
void gLamp(inout IncidentLight l){
  #ifdef GFX_CHAR
  vec3 c = l.color;
  if (gRig2.w > 0.) l.color = gRigLight(l.color, gRig2.y);
  if (gSw > 0.) l.color = mix(l.color, c * gSkeepL, gSw);
  #endif
}
// A lamp down in a pit does not shine up through the floor above it.
void gLampAt(inout IncidentLight l, vec3 lp){
  if (gCov.y < 9e3 && gWP.y > gCov.y - .3) {
    float ly = cameraPosition.y + (transpose(mat3(viewMatrix)) * lp).y;
    l.color *= mix(1., .12, smoothstep(gCov.y - .5, gCov.y - 2.5, ly));
  }
  #ifdef GFX_CHAR
  if (gSw > 0. && gPassing(lp)) { if (gRig2.w > 0.) l.color = gRigLight(l.color, gRig2.y); return; }
  #endif
  gLamp(l);
}
void gExtra(IncidentLight l, vec3 raw, vec3 n, vec3 v, vec3 alb, inout ReflectedLight o){
  float nl = dot(n, l.direction);
  #ifdef GFX_CHAR
  // soft wrap keeps faces readable across the terminator
  float wr = saturate((nl + .45) / 1.45); wr *= wr;
  o.directDiffuse += max(wr - saturate(nl), 0.) * raw * alb * RECIPROCAL_PI * gFill.w * (1. - gSw) * vec3(1., .85, .75);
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

const BEFORE = /* glsl */`
if (gCover2.z > 0.) gCov = gCoverAt(gWP);
#ifdef GFX_CHAR
gShotFind();
float gFlat = mix(gRig3.y, gShot.w, gSw);
if (gFlat > 0.) {
  // pale cloth and skin come down toward the middle tones in dim scenes
  float al = gLuma(material.diffuseColor);
  material.diffuseColor *= mix(1., .32 * pow(max(al, .02) / .32, .6) / max(al, .02), gFlat);
}
#else
if (gShape2.x != 1.) {
  // Dark sets are lifted toward a workable albedo; their pale props are left alone.
  float al = max(gLuma(material.diffuseColor), .004);
  float lift = gShape2.x > 1. ? clamp(gShape2.z / al, 1., gShape2.x) : gShape2.x;
  material.diffuseColor *= lift; gLift = lift;
}
if (gShape.x > 0. && metalnessFactor > .4) {
  // Treasure: coins lie in drifts that share a tilt, and single coins flash as the eye moves.
  float dist = length(vViewPosition), near = 1. - smoothstep(10., 40., dist);
  vec3 drift = textureLod(gNoise, gWP.xz * .11 + gWP.y * .07, 0.).rgb - .5;
  gHeap = gShape.x; gHeapN = normalize(nonPerturbedNormal + drift * vec3(.5, .2, .5));
  float sc = dist < 14. ? 14. : 6.;
  vec3 q = gWP * sc, cell = floor(q), rr = gHash33(cell);
  vec3 fn = normalize(nonPerturbedNormal + (rr - .5) * 1.6);
  float tw = pow(saturate(dot(fn, normalize(normalize(vViewPosition) + vec3(.3, .8, .2)))), 60.);
  tw = max(tw, pow(saturate(dot(fn, normalize(normalize(vViewPosition) + vec3(-.6, .5, .4)))), 60.));
  gGlint = tw * smoothstep(.5, .1, length(fract(q) - .5)) * (1. - smoothstep(25., 60., dist));
  normal = normalize(mix(normal, gHeapN, .35 * gShape.x) + (rr - .5) * .35 * near * gShape.x);
  material.roughness = mix(material.roughness, .3 + .25 * (drift.x + .5), gShape.x * .7);
  totalEmissiveRadiance *= 1. - .8 * gShape.x;
}
#endif
`;

const INDIRECT = /* glsl */`
{
  vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
  vec4 gi = gGiAt(gWP + wn * .4, wn);
  float vis = gi.a * gOcc;
  #ifdef GFX_CHAR
  gVis = gi.a;
  vis = mix(vis, 1., .3);
  #else
  if (gShape.w > 0.) vis *= mix(1., .35 + .65 * gPool, gShape.w);
  #endif
  iblIrradiance = iblIrradiance * vis * gUnder2.w + gi.rgb * gOcc;
  irradiance *= mix(1., vis, .7);
  radiance *= mix(1., vis, .85);
  #if !defined( USE_ENVMAP )
  irradiance += mix(gGnd.rgb, gAmb.rgb, wn.y * .5 + .5) * vis * PI;
  #endif
  #ifdef GFX_CHAR
  vec3 gE0 = iblIrradiance + irradiance, gR0 = radiance;
  if (gRig2.w > 0.) {
    vec3 e = gRigLight(iblIrradiance + irradiance, gRig2.x);
    iblIrradiance = e; irradiance = vec3(0.);
    radiance = gRigLight(radiance * PI, gRig2.x) * RECIPROCAL_PI;
  } else { iblIrradiance *= gChar.x; irradiance *= gChar.x; radiance *= gChar.x; }
  ${SHOT_INDIRECT}
  #endif
  if (gUnder.r + gUnder.g > 0.) {
    float k = exp(-max(gWP.y - gUnder.w, 0.) / gUnder2.x);
    if (gEmber2.z > 0.) k *= 1. - .85 * smoothstep(gEmber2.z, gEmber2.z + gEmber2.w, length(gEmber2.xy - gWP.xz));
    k *= gCov.x;
    // over a built pit the glow climbs the walls in uneven tongues
    if (gCover2.z > 0.) k *= .35 + 1.3 * smoothstep(.35, .7, textureLod(gNoise, (gWP.xz + gWP.y * .15) * .02, 0.).r);
    #ifdef GFX_CHAR
    gUnderK = k;
    irradiance += gUnder.rgb * k * saturate(.55 - wn.y * .6) * PI * gOcc * mix(gChar.x, 0., gRig2.w) * (1. - gSw);
    #else
    irradiance += gUnder.rgb * k * saturate(.55 - wn.y * .6) * PI * gOcc / (gCover2.z > 0. ? max(gLift, 1.) : 1.);
    #endif
  }
  if (gSss > 0.) irradiance += (iblIrradiance + irradiance) * gSssCol * gSss * .12 * gMisc.y;
}
`;

const AFTER = /* glsl */`
{
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  #ifdef GFX_CHAR
  vec3 alb = material.diffuseColor + material.specularColor * .25;
  vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
  float rig = gRig2.w, own = 1. - gSw;
  if (own > 0.) {
  // fill follows the light that actually reaches this spot
  float here = mix(gChar.z, 1., gSunVis) * mix(.6, 1., gVis);
  vec3 local = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(alb, vec3(.04));
  // the key stands in the world, on the side the scene's main light comes from
  float kd = dot(wn, gKey.xyz);
  float key = saturate(kd * .7 + .3);
  vec3 fill = gFill.rgb * (key * key * .9 + .1) * here + min(local, vec3(1.)) * .08 * key;
  reflectedLight.indirectDiffuse += alb * fill * gKey.w * gCharK * own;
  float rim = pow(1. - nv, gRim.w);
  float side = .15 + .85 * saturate(dot(wn, gSun.xyz) * .8 + .4);
  float up = saturate(wn.y * .8 + .7);
  if (rig > 0.) {
    // a shaped key from the scene's main source, giving way where the scene already lights the face
    float have = gMag(local);
    float need = saturate(1. - have / max(gRig3.z * 2., 1e-4));
    float k2 = saturate(kd * .9 + .2); k2 = k2 * k2 * (3. - 2. * k2);
    float lift = mix(gRig3.w, 1.15, k2) * mix(.7, 1.1, saturate(wn.y * .5 + .5));
    // dimmer where the set around is dark, so figures sit in the scene
    float around = mix(.65, 1.15, smoothstep(0., gRig3.z * .5 + 1e-4, have));
    reflectedLight.indirectDiffuse += alb * gRig.rgb * gRig3.z * lift * (.6 + .4 * need) * around * rig * gCharK * gOcc * own;
    if (gUnderK > 0. && gRig3.x > 0.) {
      // glow from below only grazes the underside and the silhouette
      vec3 uc = gUnder.rgb / max(gMag(gUnder.rgb), 1e-4);
      float low = saturate(-wn.y * 1.2) * .5 + pow(1. - nv, 3.) * saturate(.4 - wn.y) * .9;
      reflectedLight.indirectDiffuse += alb * uc * low * min(1., gUnderK * 1.6) * gRig3.x * rig * gOcc * own;
    }
  }
  reflectedLight.indirectDiffuse += gRim.rgb * rim * side * up * (.2 + alb * 1.5) * mix(gChar.w, 1., gSunVis) * gCharK * gOcc * own;
  if (gFire.w > 0.) {
    // at night fires nearby warm the side of everyone turned to them
    float fw = saturate(dot(wn, gFire.xyz) * .75 + .25); fw *= fw;
    reflectedLight.indirectDiffuse += alb * vec3(1.3, .72, .32) * (fw * .9 + .1 + rim * fw) * gFire.w * gCharK * gOcc * own;
  }
  }
  ${SHOT_AFTER}
  float knee = gSw > 0. ? (gChar.y > 0. ? mix(gChar.y, GS(8).w, gSw) : GS(8).w / max(gSw, .05)) : gChar.y;
  if (knee > 0.) {
    // pale cloth must not outshine a dim scene
    float kr = max(rig, gSw);
    vec3 tot = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; float l = mix(gLuma(tot), gMag(tot), kr);
    float over = max(l - knee, 0.); float k = (min(l, knee) + over / (1. + over / knee)) / max(l, 1e-5);
    reflectedLight.directDiffuse *= k; reflectedLight.indirectDiffuse *= k;
    if (kr > 0.) {
      float s = gMag(reflectedLight.directSpecular + reflectedLight.indirectSpecular), lim = knee * 2.;
      float ks = mix(1., lim / sqrt(lim * lim + s * s), kr);
      reflectedLight.directSpecular *= ks; reflectedLight.indirectSpecular *= ks;
    }
  }
  #else
  if (gHeap > 0.) {
    vec3 lit = reflectedLight.directSpecular + reflectedLight.indirectSpecular + reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
    // a broad sheen gives heaps their form; glints ride on whatever light falls there
    vec3 wn = inverseTransformDirection(gHeapN, viewMatrix);
    // hoards are picked out by warm light from above, in stretches, as if from unseen braziers
    float pool = smoothstep(.45, .7, textureLod(gNoise, gWP.xz * .03 + gWP.y * .02 + .21, 0.).r);
    vec3 kd = normalize(vec3(gSun.x, 1.1, gSun.z));
    vec3 rv = inverseTransformDirection(reflect(-geometryViewDir, gHeapN), viewMatrix);
    float form = pow(saturate(dot(wn, kd)), 3.) * .6 + pow(saturate(dot(rv, kd)), 8.) * 2.2;
    float grain = .5 + gLuma(diffuseColor.rgb) * 1.6;
    vec3 sheen = material.specularColor * vec3(1., .72, .38) * form * grain * (.08 + .92 * pool) * gShape2.w;
    reflectedLight.indirectSpecular += sheen * gHeap;
    reflectedLight.directSpecular += (min(lit + sheen, vec3(.8)) * 7. + material.specularColor * .04) * gGlint * gHeap;
  } else totalEmissiveRadiance *= gShape.z;
  if (gEmber.w > 0. && gEmberK > 0.) {
    // glow from a crater rakes across the rock from one side and catches the crests of the relief
    vec3 wn = inverseTransformDirection(geometryNormal, viewMatrix);
    vec3 ed = gEmber.xyz; float reach = 1.;
    if (gEmber2.z > 0.) {
      vec2 to = gEmber2.xy - gWP.xz; float d = length(to);
      reach = 1. - smoothstep(gEmber2.z, gEmber2.z + gEmber2.w, d);
      ed = normalize(ed + vec3(to.x, 0., to.y) / max(d, 1.) * .8 * smoothstep(0., gEmber2.z, d));
    }
    // whole faces turned to the glow take it, with the crests of the relief brightest
    vec3 gn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    float f = smoothstep(.15, .8, dot(normalize(mix(gn, wn, .6)), ed));
    float crest = .45 + .9 * gEdgeK * gEdgeK + pow(1. - nv, 4.) * .25 * gEdgeK;
    float up = max(gWP.y - gUnder.w, 0.);
    reach *= .4 + .6 * exp(-up / max(gUnder2.x * 2., 20.));
    // only some stretches of rock catch it
    reach *= .3 + 1. * smoothstep(.38, .62, textureLod(gNoise, (gWP.xz + gWP.y * .6) * .008, 0.).r);
    vec3 ec = mix(vec3(1., .07, .015), vec3(1., .17, .04), saturate(f * gEdgeK));
    float alb = clamp(gLuma(material.diffuseColor), .03, .1);
    reflectedLight.indirectDiffuse += ec * alb * 2.2 * f * crest * reach * gEmber.w * gEmberK * (.4 + .6 * gOcc);
  }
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
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const sp = lb.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )');
  const tail = '\n#ifdef GFX\ngExtra( directLight, directLight.color, geometryNormal, geometryViewDir, material.diffuseColor, reflectedLight );\n#endif';
  const head = lb.slice(0, sp).replace(call, '#ifdef GFX\ngLampAt( directLight, pointLight.position );\n#endif\n' + call + tail)
    + lb.slice(sp, a).replace(call, '#ifdef GFX\ngLamp( directLight );\n#endif\n' + call + tail);
  C.lights_fragment_begin = '#ifdef GFX\n' + BEFORE + '\n#endif\n' + head + '#ifdef GFX\n' + DIR + '\n#else\n' + lb.slice(a, b) + '\n#endif\n' + lb.slice(b);

  // Softer near falloff so torches do not burn out the hand that holds them.
  C.lights_pars_begin = C.lights_pars_begin.replace('float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );',
    'float distanceFalloff = 1.0 / ( pow( lightDistance, decayExponent ) + 0.35 );');

  C.lights_physical_pars_fragment += `\n#ifdef GFX\n${EXTRA}\n#endif\n`;
  // Shadow maps are plain depth textures. Filter them here so that every light keeps soft edges.
  C.shadowmap_pars_fragment = ('float texture2DCompare( sampler2D depths, vec2 uv, float compare ) { return step( compare, textureLod( depths, uv, 0.0 ).r ); }\n' + C.shadowmap_pars_fragment)
    .replace('shadow = step( shadowCoord.z, depth );', `{ vec2 st = shadowCoord.xy * shadowMapSize - .5, f = fract( st ), b = ( floor( st ) + .5 ) / shadowMapSize, t = 1. / shadowMapSize;
      shadow = mix( mix( texture2DCompare( shadowMap, b, shadowCoord.z ), texture2DCompare( shadowMap, b + vec2( t.x, 0. ), shadowCoord.z ), f.x ),
        mix( texture2DCompare( shadowMap, b + vec2( 0., t.y ), shadowCoord.z ), texture2DCompare( shadowMap, b + t, shadowCoord.z ), f.x ), f.y ); }`);
  C.shadowmap_pars_fragment += `\n#ifdef GFX\n${SHADOW}\n#endif\n`;
  C.lights_fragment_maps += `\n#ifdef GFX\n${INDIRECT}\n#endif\n`;
  C.lights_fragment_end += `\n#ifdef GFX\n${AFTER}\n#endif\n`;

  // Cut-outs spread their edge over frames under temporal antialiasing.
  C.alphatest_fragment = `#if defined(GFX_DITHER) && defined(USE_ALPHATEST) && !defined(ALPHA_TO_COVERAGE)
if (!gSoftCut(diffuseColor.a, alphaTest, GFX_DITHER, gl_FragCoord.xy)) discard;
#else
${C.alphatest_fragment}
#endif`;
  C.alphahash_fragment = `#if defined(USE_ALPHAHASH) && defined(GFX)
if (GFX_TAA) { if (diffuseColor.a < fract(getAlphaHashThreshold(vPosition) + gTaa.y)) discard; }
else
#endif
${C.alphahash_fragment}`;
  // Textures are read a little finer; the resolve makes up for the shimmer.
  for (const c of ['map_fragment', 'normal_fragment_maps', 'roughnessmap_fragment', 'metalnessmap_fragment', 'emissivemap_fragment'])
    C[c] = `#ifdef GFX_TIER_TAA\n${C[c].replace(/texture2D\( (\w+), (\w+) \)/g, 'texture( $1, $2, GFX_LODBIAS )')}\n#else\n${C[c]}\n#endif`;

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

export const COMMON_GLSL = `#ifndef GFX_COMMON\n#define GFX_COMMON\n${NOISE_GLSL}${UNIFORMS_GLSL}${FOG_GLSL}\n#endif\n${DAPPLE_GLSL}${GI_GLSL}${STRATA_GLSL}\n`;

// Per-material state lives off userData so cloning and JSON stay clean.
export const STATE = new WeakMap();
const HOOKS = new WeakMap();
export const cfg = { level: 3, version: 0, taa: false };

// Fixed dither and hard hair cut-outs written before temporal antialiasing existed now vary per frame.
const IGN = /fract\(\s*52\.9829189\s*\*\s*fract\(\s*dot\(\s*gl_FragCoord\.xy\s*,\s*vec2\(\s*0?\.06711056\s*,\s*0?\.00583715\s*\)\s*\)\s*\)\s*\)/g;
export function bridgeTemporal(fs) {
  if (fs.includes('52.9829189')) fs = fs.replace(IGN, 'gDither(gl_FragCoord.xy)');
  if (fs.includes('if (cAlpha < 0.4) discard;')) fs = fs.replace('if (cAlpha < 0.4) discard;', 'if (!gSoftCut(cAlpha, .4, .45, gl_FragCoord.xy)) discard;');
  if (fs.includes('texture2D(uAtlas')) fs = fs.replace(/texture2D\((uAtlasN?), vUv1\)/g, 'texture($1, vUv1, GFX_LODBIAS)');
  return fs;
}
// Width of the soft edge of an alpha-tested material, or 0 for a hard cut.
export function ditherOf(m, char) {
  const d = m.userData?.dither ?? m.userData?.coverage;
  if (!(m.alphaTest > 0) || m.transparent || d === false || d === 0) return 0;
  return typeof d === 'number' ? d : char ? .5 : .35;
}

export function stateOf(m) { let s = STATE.get(m); if (!s) STATE.set(m, s = { defs: {}, uniforms: {}, patch: null, key: '' }); return s; }

// Wraps a material's compile hook once. The owner's own hook runs first.
export function hook(m) {
  if (!m || m.isShaderMaterial || m.isRawShaderMaterial) return null;
  const std = !!m.isMeshStandardMaterial;
  if (!std && !(m.isMeshBasicMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial)) return null;
  let s = STATE.get(m);
  if (s?.hooked && m.onBeforeCompile === s.fn) return s;
  // Someone wrapped our hook to add to it: the inner hook still carries this state.
  if (s?.hooked && m.customProgramCacheKey?.call(m).includes(s.cacheKey())) { s.fn = m.onBeforeCompile; return s; }
  // A copy that borrowed another material's hook shares its shading.
  const lent = HOOKS.get(m.onBeforeCompile);
  if (lent && (!s || s.lent)) { STATE.set(m, s = { ...lent, lent: true, shared: false, fn: m.onBeforeCompile }); return s; }
  s = stateOf(m);
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  const own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') || prev !== THREE.Material.prototype.onBeforeCompile;
  const ownKey = prevKey.call(m);
  s.own = own; s.hooked = true;
  s.fn = function (sh, r) {
    if (own) prev.call(this, sh, r);
    if (m.userData?.gfx === false || sh.fragmentShader.includes('#define GFX\n')) return;
    if (s.defs.GFX_CHAR && !s.uniforms.gSlot) s.uniforms.gSlot = { value: -1 };
    Object.assign(sh.uniforms, U, s.uniforms);
    let defs = `#define GFX\n#define GFX_Q ${cfg.level}\n`;
    if (m.blending === THREE.AdditiveBlending) defs += '#define GFX_ADDITIVE\n';
    for (const k in s.defs) if (s.defs[k]) defs += `#define ${k} ${s.defs[k] === true ? '' : s.defs[k]}\n`;
    if (std) {
      if (cfg.taa) { defs += '#define GFX_TIER_TAA\n'; const w = ditherOf(m, s.defs.GFX_CHAR || m.userData?.cast); if (w > 0) defs += `#define GFX_DITHER ${w.toFixed(3)}\n`; if (own) sh.fragmentShader = bridgeTemporal(sh.fragmentShader); }
      sh.fragmentShader = defs + sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + COMMON_GLSL)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\ngWP = cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition);');
      sh.vertexShader = defs + sh.vertexShader.replace('#include <common>', '#include <common>\n' + NOISE_GLSL + UNIFORMS_GLSL);
    } else {
      sh.fragmentShader = defs + sh.fragmentShader; sh.vertexShader = defs + sh.vertexShader;
    }
    s.patch?.(sh, r);
  };
  m.onBeforeCompile = s.fn; HOOKS.set(s.fn, s);
  m.customProgramCacheKey = s.cacheKey = () => `g${cfg.level}|${cfg.taa ? 't' + ditherOf(m, s.defs.GFX_CHAR || m.userData?.cast) : ''}${ownKey}|${s.key}|${Object.keys(s.defs).filter(k => s.defs[k]).join()}|${m.blending === THREE.AdditiveBlending ? 1 : 0}`;
  m.needsUpdate = true;
  return s;
}
