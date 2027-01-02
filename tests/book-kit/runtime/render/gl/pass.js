// Full-screen pass helper and render target utilities.
import * as THREE from '../../three.gl.js';

const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const HEAD = `precision highp float; precision highp sampler2D;
varying vec2 vUv;
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

export class Pass {
  constructor(frag, uniforms = {}, o = {}) {
    const u = {}; for (const k in uniforms) u[k] = uniforms[k] && typeof uniforms[k] === 'object' && Object.getPrototypeOf(uniforms[k]) === Object.prototype && 'value' in uniforms[k] ? uniforms[k] : { value: uniforms[k] };
    this.u = u;
    this.mat = new THREE.ShaderMaterial({ vertexShader: o.vert || VERT, fragmentShader: (o.raw ? '' : HEAD) + frag, uniforms: u, defines: o.defines || {}, depthTest: false, depthWrite: false, blending: o.blending ?? THREE.NoBlending, toneMapped: false });
    if (o.blend) Object.assign(this.mat, o.blend);
    this.mat.name = o.name || 'kit:pass';
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false;
  }
  set(k, v) { this.u[k].value = v; return this; }
  render(renderer, target, vp) {
    const ac = renderer.autoClear; renderer.autoClear = false;
    if (target) {
      if (vp) { target.viewport.set(vp[0], vp[1], vp[2], vp[3]); target.scissor.set(vp[0], vp[1], vp[2], vp[3]); target.scissorTest = true; }
      else { target.viewport.set(0, 0, target.width, target.height); target.scissorTest = false; }
    }
    renderer.setRenderTarget(target || null);
    renderer.render(this.mesh, cam);
    renderer.autoClear = ac;
  }
  dispose() { this.mat.dispose(); }
}

export function target(w, h, o = {}) {
  const t = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), {
    type: o.type ?? THREE.HalfFloatType, format: o.format ?? THREE.RGBAFormat, depthBuffer: !!o.depth, stencilBuffer: false,
    minFilter: o.filter ?? THREE.LinearFilter, magFilter: o.filter === THREE.NearestFilter ? THREE.NearestFilter : THREE.LinearFilter,
    generateMipmaps: !!o.mips, count: o.count || 1, samples: o.samples || 0, wrapS: o.wrap ?? THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
  });
  if (o.mips) t.texture.minFilter = THREE.LinearMipmapLinearFilter;
  if (o.depth) { t.depthTexture = new THREE.DepthTexture(t.width, t.height, THREE.UnsignedIntType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter; }
  t.texture.name = 'kit:' + (o.name || 'target');
  return t;
}
export function targetBytes(t) {
  if (!t) return 0;
  const bpp = x => (x.type === THREE.FloatType ? 16 : x.type === THREE.HalfFloatType ? 8 : 4) / (x.format === THREE.RedFormat ? 4 : x.format === THREE.RGFormat ? 2 : 1);
  let b = 0; for (const x of t.textures) b += t.width * t.height * bpp(x) * (x.generateMipmaps ? 1.33 : 1) * (t.isWebGLCubeRenderTarget ? 6 : 1);
  if (t.depthBuffer) b += t.width * t.height * 4 * (t.isWebGLCubeRenderTarget ? 6 : 1);
  return b;
}
