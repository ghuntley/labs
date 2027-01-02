// Cascaded sun shadows. Nested boxes of shadow texels surround the subject, the tightest sharpest,
// and each pixel reads the finest box that holds it. They ride on three's SunLight plumbing.
import * as THREE from './three.js';
import './light.js';

export const CASCADES = 3;

const GLSL = `
	#ifndef FAR_SUN
	#define FAR_SUN
	float gFarSun = 1.;
	#endif
	float gSunVis = 1.;
	#if NUM_SUN_LIGHT_SHADOWS > 0
		// cascade data: x texel size in metres, y depth per metre, z left edge of the tile, w tile width in the atlas
		vec3 sunAt(int i, vec4 C, vec3 p, vec3 n, float nb){
			vec3 c = (sunShadowMatrix[i] * vec4(p + n * max(C.x * nb, .004), 1.)).xyz;
			c.z = max(c.z - max(C.x * 1.5, .006) * C.y, 0.);
			return c;
		}
		float sunEdge(vec3 c, vec4 C, float tiles){
			vec2 t = vec2((c.x - C.z) / C.w, (c.y - .5) / (C.w * tiles) + .5);
			return c.z > 1. ? 9. : max(abs(t.x - .5), abs(t.y - .5)) * 2.;
		}
		float sunTap(sampler2DShadow m, vec3 c, vec4 C, SunLightShadow S, float phi){
			// a penumbra of roughly constant width in the world, so that cascades agree
			vec2 r = clamp(S.shadowRadius * .006 / C.x, 1.3, 4.5) / S.shadowMapSize;
			float s = 0.;
			for (int i = 0; i < SUN_TAPS; i++) s += texture(m, vec3(c.xy + vogelDiskSample(i, SUN_TAPS, phi) * r, c.z));
			return s / float(SUN_TAPS);
		}
		float getSunShadow(sampler2DShadow shadowMap, SunLightShadow S, int shadowIndex){
			int o = shadowIndex * SUN_LIGHT_CASCADES;
			float phi = interleavedGradientNoise(gl_FragCoord.xy + S.shadowBias * 5.588238) * PI2, tiles = S.shadowMapSize.x / S.shadowMapSize.y;
			vec3 p = vSunShadowWorldPosition.xyz, n = vSunShadowWorldNormal;
			#ifdef CAST_LIGHT
			// people: step out of their own small creases, which read as grime on a face
			p += normalize(vec3(sunShadowMatrix[o][0][2], sunShadowMatrix[o][1][2], sunShadowMatrix[o][2][2])) * -.08 + n * .015;
			#endif
			#ifdef SUN_THROUGH
			// foliage: look up the shadow a little way toward the sun, so that a crown shades its far side
			vec3 toSun = normalize(vec3(sunShadowMatrix[o][0][2], sunShadowMatrix[o][1][2], sunShadowMatrix[o][2][2])) * -1.;
			p += toSun * SUN_THROUGH; n = vec3(0.);
			#endif
			float shadow = gFarSun;
			for (int i = 0; i < SUN_LIGHT_CASCADES; i++) {
				vec4 C = sunShadowCascade[o + i];
				if (C.x <= 0.) break;
				vec3 c = sunAt(o + i, C, p, n, S.shadowNormalBias);
				float e = sunEdge(c, C, tiles);
				if (e > .97) continue;
				shadow = sunTap(shadowMap, c, C, S, phi);
				float f = smoothstep(.82, .97, e);
				if (f > 0.) {
					float next = gFarSun;
					if (i + 1 < SUN_LIGHT_CASCADES) {
						vec4 N = sunShadowCascade[o + i + 1];
						if (N.x > 0.) next = texture(shadowMap, sunAt(o + i + 1, N, p, n, S.shadowNormalBias));
					}
					shadow = mix(shadow, next, f);
				}
				break;
			}
			#ifdef CAST_LIGHT
			shadow = mix(.12, 1., shadow);
			#endif
			#ifdef SUN_THROUGH
			shadow = mix(.3, 1., shadow);
			#endif
			return mix(1., shadow, S.shadowIntensity);
		}
	#endif
`;

export function installCascades(taps = 8, count = CASCADES) {
  const C = THREE.ShaderChunk;
  C.__shadow ||= C.shadowmap_pars_fragment;
  let s = C.__shadow.replace('#define SUN_LIGHT_CASCADES 2', `#define SUN_LIGHT_CASCADES ${count}\n#define SUN_TAPS ${taps}`);
  const a = s.indexOf('#if NUM_SUN_LIGHT_SHADOWS > 0\n\t\tfloat getSunShadow'), b = s.indexOf('#if NUM_POINT_LIGHT_SHADOWS > 0', a);
  if (a < 0 || b < 0) throw new Error('unexpected shadow chunk');
  C.shadowmap_pars_fragment = s.slice(0, a) + GLSL + s.slice(b) + '\n#ifndef USE_SHADOWMAP\nfloat gSunVis = 1.;\n#endif\n';
  if (!C.__vis) {
    C.__vis = true;
    C.lights_fragment_begin = C.lights_fragment_begin.replace('directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;',
      'gSunVis = ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0; directLight.color *= gSunVis;')
      .replace(/directLight\.color \*= (\( directLight.visible && receiveShadow \) \? getShadow\( spotShadowMap[^;]*);/, '#ifdef CAST_LIGHT\ndirectLight.color *= .35 + .65 * ($1);\n#else\ndirectLight.color *= $1;\n#endif\n')
      .replace('directLight.color *= gFieldSun;\n', 'directLight.color *= gFieldSun; gSunVis *= gFieldSun;\n');
  }
}

const rot = new THREE.Matrix4(), inv = new THREE.Matrix4(), up = new THREE.Vector3(), O = new THREE.Vector3(), c = new THREE.Vector3(), dir = new THREE.Vector3();

export class Cascades extends THREE.LightShadow {
  constructor() {
    super(new THREE.OrthographicCamera(-5, 5, 5, -5, 0.5, 500));
    this.isSunLightShadow = true;
    this._cameras = []; this._matrices = []; this._frustums = []; this._cascadeData = [];
    this.boxes = []; this.count = CASCADES; this.reach = 150;
    this.normalBias = 1.5; this.radius = 2;
    this.setCount(CASCADES);
  }
  setCount(n) {
    this.count = n; this._viewportCount = n; this._frameExtents.set(n, 1); this._viewports.length = 0;
    for (let i = 0; i < CASCADES; i++) { this._cameras[i] ||= new THREE.OrthographicCamera(); this._matrices[i] ||= new THREE.Matrix4(); this._frustums[i] ||= new THREE.Frustum(); this._cascadeData[i] ||= new THREE.Vector4(); this.boxes[i] ||= { c: new THREE.Vector3(), r: 10 }; }
    for (let i = 0; i < n; i++) this._viewports.push(new THREE.Vector4(i, 0, 1, 1));
  }
  getCamera(i = 0) { return this._cameras[i]; }
  getMatrix(i = 0) { return this._matrices[i]; }
  getFrustum(i = 0) { return this._frustums[i]; }
  updateMatrices(light) {
    dir.setFromMatrixPosition(light.matrixWorld).normalize();
    up.set(0, 1, 0); if (Math.abs(dir.y) > 0.99) up.set(0, 0, 1);
    rot.lookAt(dir, O, up); inv.copy(rot).transpose();
    const res = this.mapSize.x, inset = 8 / res;
    for (let i = 0; i < CASCADES; i++) {
      const D = this._cascadeData[i];
      if (i >= this.count) { D.set(0, 0, 0, 1); continue; }
      const { r } = this.boxes[i], vp = this._viewports[i].set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset), texel = 2 * r / (res * (1 - 2 * inset));
      c.copy(this.boxes[i].c).applyMatrix4(inv);
      c.x = Math.round(c.x / texel) * texel; c.y = Math.round(c.y / texel) * texel; c.z = Math.round(c.z / 4) * 4;
      const back = Math.max(this.reach, r * 2), depth = back + r * 2 + 10;
      c.z += back; c.applyMatrix4(rot);
      const cam = this._cameras[i];
      cam.position.copy(c); cam.quaternion.setFromRotationMatrix(rot);
      cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 0.5; cam.far = depth;
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      this._updateMatrix(cam, this._matrices[i], this._frustums[i], vp);
      D.set(texel, 1 / (depth - 0.5), vp.x / this.count, vp.z / this.count);
    }
    this.matrix.copy(this._matrices[this.count - 1]);
  }
}

// A sun whose position gives only its direction, as three's SunLight expects.
export class Sun extends THREE.Light {
  constructor(color, intensity) {
    super(color, intensity); this.isSunLight = true; this.type = 'SunLight';
    this.position.set(0, 1, 0); this.shadow = new Cascades();
  }
  dispose() { super.dispose(); this.shadow.dispose(); }
}
installCascades();
