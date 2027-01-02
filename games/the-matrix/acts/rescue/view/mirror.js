// Polished-floor reflection laid additively over a floor mesh.
import { THREE, bare } from './kit.js';
import { Reflector } from '../../../vendor/addons/objects/Reflector.js';

const shader = {
  name: 'RescueFloorMirror',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, k: { value: 0.5 }, blur: { value: 0.004 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
    void main(){ vUv = textureMatrix*vec4(position,1.); vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float k, blur; varying vec4 vUv; varying vec3 vW;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv = vUv.xy/vUv.w; vec3 V = normalize(cameraPosition-vW);
      float fr = 0.08 + 0.92*pow(1.-max(V.y,0.), 4.);
      vec3 c = vec3(0.); float j = h(gl_FragCoord.xy);
      for (int i=0;i<8;i++){ float a = float(i)*2.4+j*6.28; float r = sqrt((float(i)+.5)/8.)*blur; c += min(texture2D(tDiffuse, uv + vec2(cos(a)*r*0.6, sin(a)*r*1.8)).rgb, vec3(2.)); }
      gl_FragColor = vec4(c/8.*fr*k, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// shape: array of [x,z]. Returns an object to add, or null.
export function floorMirror(R, pts, o = {}) {
  if (R.q.detail < 2) return null;
  if (!bare(R)) return null;   // the full renderer supplies its own reflections
  const ext = R.renderer?.extensions; if (!ext || !(ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float'))) return null;   // Reflector renders to half floats
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))));
  const res = R.q.detail > 2 ? 1024 : 512;
  const m = new Reflector(g, { textureWidth: res, textureHeight: res / 2, clipBias: 0.003, shader, multisample: 0 });
  m.rotation.x = -Math.PI / 2; m.position.y = (o.y || 0) + 0.004;
  Object.assign(m.material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  m.material.uniforms.k.value = o.k ?? 0.6; m.material.uniforms.blur.value = o.blur ?? 0.006;
  m.renderOrder = 1; m.userData.noAO = true;
  const inner = m.onBeforeRender;
  m.onBeforeRender = function (...a) { for (const h of o.hide || []) h.userData._v = h.visible, h.visible = false; inner.apply(this, a); for (const h of o.hide || []) h.visible = h.userData._v; };
  return m;
}
