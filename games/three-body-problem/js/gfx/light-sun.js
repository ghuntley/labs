// Cascaded sun shadows. The sun's own shadow map covers the near ground around the subject in fine detail;
// a second, silent light carries a wide map for everything beyond. Both are read as one shadow.
import * as THREE from './three.js';

export const SUN = { split: false };
const _m = new THREE.Matrix4(), _i = new THREE.Matrix4(), _v = new THREE.Vector3(), _o = new THREE.Vector3();

export const SUN_PARS = `
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 1
float sunTap(sampler2DShadow sm, vec2 size, float rad, vec3 c){
  vec2 o = rad / size;
  // a fixed ring of filtered taps: soft edges without crawling noise
  return (texture(sm, vec3(c.xy + o * vec2(.95, .3), c.z)) + texture(sm, vec3(c.xy + o * vec2(-.3, .95), c.z)) + texture(sm, vec3(c.xy + o * vec2(-.95, -.3), c.z))
    + texture(sm, vec3(c.xy + o * vec2(.3, -.95), c.z)) + texture(sm, vec3(c.xy + o * vec2(.4, .45), c.z)) + texture(sm, vec3(c.xy + o * vec2(-.45, .4), c.z))
    + texture(sm, vec3(c.xy + o * vec2(-.4, -.45), c.z)) + texture(sm, vec3(c.xy + o * vec2(.45, -.4), c.z))) * .125;
}
float sunShadow(){
  DirectionalLightShadow A = directionalLightShadows[0], B = directionalLightShadows[1];
  vec3 a = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w, b = vDirectionalShadowCoord[1].xyz / vDirectionalShadowCoord[1].w;
  a.z += A.shadowBias; b.z += B.shadowBias;
  vec2 ea = abs(a.xy * 2. - 1.), eb = abs(b.xy * 2. - 1.);
  float ma = max(ea.x, ea.y), mb = max(eb.x, eb.y);
  float wa = a.z < 1. ? 1. - smoothstep(.8, .96, ma) : 0.;
  float s = 1.;
  if (wa < 1. && mb < 1. && b.z < 1.) s = mix(sunTap(directionalShadowMap[1], B.shadowMapSize, B.shadowRadius, b), 1., smoothstep(.85, 1., mb));
  if (wa > 0.) s = mix(s, sunTap(directionalShadowMap[0], A.shadowMapSize, A.shadowRadius, a), wa);
  return mix(1., s, A.shadowIntensity);
}
#endif
`;

export function sunChunk(src) {
  const one = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  return src.replace(one, `#if NUM_DIR_LIGHT_SHADOWS > 1 && defined( SHADOWMAP_TYPE_PCF )
		#if UNROLLED_LOOP_INDEX == 0
		directLight.color *= ( directLight.visible && receiveShadow ) ? sunShadow() : 1.0;
		#endif
		#else
		${one}
		#endif`).replace(/(#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?)RE_Direct\( directLight,/, `$1#if !( NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX > 0 )
		RE_Direct( directLight,`).replace(/(#if !\( NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX > 0 \)\n\t\tRE_Direct\([^\n]*)/, '$1\n#endif');
}

function fit(light, dir, at, R, size, depth) {
  const sc = light.shadow.camera;
  if (sc.right !== R || sc.far !== depth * 2) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = depth * 2; sc.updateProjectionMatrix(); }
  _m.lookAt(dir, _o.set(0, 0, 0), THREE.Object3D.DEFAULT_UP); _i.copy(_m).invert();
  const t = R * 2 / size;
  _v.copy(at).applyMatrix4(_i); _v.x = Math.round(_v.x / t) * t; _v.y = Math.round(_v.y / t) * t; _v.applyMatrix4(_m);
  light.target.position.copy(_v); light.position.copy(_v).addScaledVector(dir, depth);
  light.target.updateMatrixWorld(); light.updateMatrixWorld();
}

export class Cascades {
  constructor(scene) {
    this.far = new THREE.DirectionalLight(0xffffff, 0); this.far.layers.enableAll(); this.far.castShadow = true; this.far.visible = false;
    scene.add(this.far, this.far.target); this.at = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.age = 0; this.c = new THREE.Vector3(); this.f = new THREE.Vector3();
  }
  setup(size) {
    const s = this.far.shadow; this.size = size; s.map?.dispose(); s.map = null;
    if (size) s.mapSize.set(size, size);
  }
  // near: tight around what the camera looks at. far: the wider ground ahead.
  aim(sun, dir, cam, focus, R, size, cut) {
    cam.getWorldDirection(this.f);
    const d = cam.position.distanceTo(focus);
    // quantised so that the map does not swim while the camera eases
    const near = d < 2.5 ? 4 : d < 6 ? 7 : d < 14 ? 11 : 16;
    const k = Math.min(near, R);
    this.c.copy(d < R ? focus : cam.position);
    if (d >= 2.5 && d < R) this.c.addScaledVector(this.f, k * 0.3);
    else if (d >= R) this.c.addScaledVector(this.f, k * 0.6);
    const depth = Math.max(80, R * 3);
    fit(sun, dir, this.c, k, size, depth);
    sun.shadow.normalBias = Math.max(0.012, k * 2 / size * 2.2); sun.shadow.bias = -0.02 / (depth * 2); sun.shadow.radius = 1.8;
    const F = Math.max(R * 2.2, 60), s = this.far.shadow;
    s.normalBias = F * 2 / this.size * 1.8; s.bias = -0.08 / (F * 6); s.radius = 1.5;
    _v.copy(cam.position).addScaledVector(this.f, F * 0.45);
    this.age++;
    // the wide map is redrawn when the view has moved on, and now and then for things that move
    if (cut || !s.map || this.age > 20 || _v.distanceTo(this.at) > F * 0.12 || dir.distanceToSquared(this.dir) > 1e-4 || this.F !== F) {
      this.at.copy(_v); this.dir.copy(dir); this.age = 0; this.F = F;
      fit(this.far, dir, this.at, F, this.size, F * 3);
      s.autoUpdate = false; s.needsUpdate = true;
    }
  }
}
