// The sun, casting two nested shadow cascades through three's SunLight path:
// a tight, sharp one around the subject and a wide one over the whole set.
import * as THREE from './three.js';

const C = THREE.ShaderChunk;
{
  const s = C.shadowmap_pars_fragment, i = s.indexOf('float getSunShadow('), j = s.indexOf('return shadow;', i), k = s.indexOf('}', j);
  if (i > 0 && j > i) C.shadowmap_pars_fragment = s.slice(0, i) + `float getSunShadow(sampler2DShadow shadowMap, SunLightShadow sl, int shadowIndex) {
  vec3 wp = vSunShadowWorldPosition.xyz;
  vec4 a = sunShadowMatrix[0] * vec4(wp + vSunShadowWorldNormal * sl.shadowNormalBias, 1.0);
  vec2 e = abs(vec2(a.x * 2.0, a.y) - 0.5) * 2.0; float edge = max(e.x, e.y);
  float near = edge < 0.96 ? getShadow(shadowMap, sl.shadowMapSize, sl.shadowIntensity, sl.shadowBias, sl.shadowRadius, a) : 1.0;
  if (edge < 0.8) return near;
  vec4 b = sunShadowMatrix[1] * vec4(wp + vSunShadowWorldNormal * sl.shadowNormalBias * 2.5, 1.0);
  float far = getShadow(shadowMap, sl.shadowMapSize, sl.shadowIntensity, sl.shadowBias * 1.5, sl.shadowRadius * 0.8, b);
  return mix(near, far, smoothstep(0.8, 0.96, edge));
` + s.slice(k);
}

const _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _f = new THREE.Vector3(), _o = new THREE.Vector3(), _up = new THREE.Vector3();
export class Sun extends THREE.SunLight {
  constructor() {
    super(0xffffff, 3);
    this.center = new THREE.Vector3(); this.reach = [8, 28]; this.dir = new THREE.Vector3(0, 1, 0);
    const S = this.shadow; S.bias = -0.0003; S.normalBias = 0.025; S.radius = 2.2;
    S.updateMatrices = () => this.fit();
  }
  aim(dir, center, near, far) { this.dir.copy(dir); this.position.copy(dir); this.center.copy(center); this.reach[0] = near; this.reach[1] = far; }
  fit() {
    const S = this.shadow, inset = (Math.ceil(S.radius) + 2) / S.mapSize.x, depth = Math.max(this.reach[1], 20) * 3;
    _up.set(0, 1, 0); if (Math.abs(this.dir.y) > 0.99) _up.set(1, 0, 0);
    _m.lookAt(this.dir, _o, _up); _mi.copy(_m).invert();
    for (let i = 0; i < 2; i++) {
      const R = this.reach[i], cam = S._cameras[i], texel = 2 * R / S.mapSize.x;
      S._viewports[i].set(i + inset, inset, 1 - 2 * inset, 1 - 2 * inset);
      S._cascadeData[i].set(-1e10, 1e10, 1e10, 0);
      // snap to texels so shadows hold still as the subject moves
      _f.copy(this.center).applyMatrix4(_mi); _f.x = Math.round(_f.x / texel) * texel; _f.y = Math.round(_f.y / texel) * texel; _f.z += depth; _f.applyMatrix4(_m);
      cam.position.copy(_f); cam.quaternion.setFromRotationMatrix(_m);
      cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 1; cam.far = depth * 2;
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      S._updateMatrix(cam, S._matrices[i], S._frustums[i], S._viewports[i]);
    }
    S.matrix.copy(S._matrices[1]);
  }
}
