// Owns the WebGL context, quality presets, shadow maps and environment capture.
import * as THREE from './three.js';
import { Post } from './post.js';
import { makeEnvUniforms } from './surface.js';

export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.4e6, msaa: 0, bloom: 0, ao: 0, rays: 0, flare: 0, blur: 0, shadow: 0, shadow2: 0, fx: 0.35, detail: 0, lod: 0, aniso: 1, fxaa: false, sky: 0, pom: 0, vol: 0, dof: 0 },
  low: { name: 'Low', scale: 0.75, maxPx: 1.0e6, msaa: 0, bloom: 4, ao: 0, rays: 0, flare: 0, blur: 0, shadow: 0, shadow2: 1024, fx: 0.55, detail: 0, lod: 1, aniso: 2, sky: 1, pom: 6, vol: 0, dof: 0 },
  medium: { name: 'Medium', scale: 1, maxPx: 1.6e6, msaa: 0, bloom: 5, ao: 1, rays: 1, flare: 1, blur: 1, shadow: 1024, shadow2: 2048, fx: 0.8, detail: 1, lod: 2, aniso: 4, sky: 1, pom: 10, vol: 8, dof: 10 },
  high: { name: 'High', scale: 1, maxPx: 2.4e6, msaa: 4, bloom: 6, ao: 1, rays: 1, flare: 1, blur: 1, shadow: 2048, shadow2: 2048, fx: 1, detail: 1, lod: 3, aniso: 8, sky: 2, pom: 18, vol: 16, dof: 20 },
  ultra: { name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 7, ao: 1, rays: 1, flare: 1, blur: 1, shadow: 4096, shadow2: 4096, fx: 1.3, detail: 1, lod: 4, aniso: 16, sky: 2, pom: 28, vol: 24, dof: 32 },
};
export const LEVELS = Object.keys(QUALITY);

export function pickQuality(gl) {
  let name = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'min';
  if (mobile) return /Apple|Adreno.*(7[3-9]|8)\d\d|Mali-G7[12]|Immortalis/i.test(name) ? 'medium' : 'low';
  if (/Intel(?!.*Arc)|Mali|Adreno|PowerVR/i.test(name)) return 'medium';
  return 'high';
}

class ShadowMap {
  constructor(r, size) {
    this.size = size;
    this.rt = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const dt = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    dt.minFilter = dt.magFilter = THREE.LinearFilter;
    this.rt.depthTexture = dt;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    this.mat = new THREE.Matrix4();
    // Allocate, then switch the depth texture to hardware comparison.
    r.setRenderTarget(this.rt); r.clear(); r.setRenderTarget(null);
    const gl = r.getContext(), tex = r.properties.get(dt).__webglTexture;
    r.state.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    r.state.unbindTexture();
  }
  fit(center, radius, dir, depth = radius) {
    const c = this.cam;
    c.left = c.bottom = -radius; c.right = c.top = radius; c.near = 0.5; c.far = depth * 2 + radius * 2;
    c.up.set(0, 1, 0); if (Math.abs(dir.y) > 0.99) c.up.set(1, 0, 0);
    c.position.copy(center).addScaledVector(dir, depth + radius);
    c.lookAt(center); c.updateMatrixWorld(); c.updateProjectionMatrix();
    this.mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    this.texelWorld = radius * 2 / this.size; this.range = c.far - c.near;
  }
  render(r, meshes) {
    r.setRenderTarget(this.rt); r.clear(true, true, false);
    for (const m of meshes) {
      if (!m.visible) continue;
      const keep = m.material; m.material = keep.depth; r.render(m, this.cam); m.material = keep;
    }
  }
  dispose() { this.rt.dispose(); }
}

export class Renderer {
  constructor(canvas, level) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.autoClear = false; r.setPixelRatio(1);
    this.gl = r.getContext();
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.auto = pickQuality(this.gl);
    this.env = makeEnvUniforms();
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true;
    this.cam = new THREE.PerspectiveCamera(60, 1, 1, 30000);
    this.dyn = 1; this.casters = []; this.statics = [];
    this.setQuality(level && QUALITY[level] ? level : this.auto);
    this.tmp = new THREE.Vector3();
  }

  setQuality(level) {
    this.level = level; this.q = { ...QUALITY[level] };
    // Phones keep a lighter relief march whatever level is chosen.
    if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) { this.q.pom = Math.min(this.q.pom, 8); this.q.vol = Math.min(this.q.vol, 8); this.q.dof = Math.min(this.q.dof, 10); }
    this.post?.dispose(); this.sh?.dispose(); this.sh2?.dispose();
    this.post = new Post(this.r, this.q); this.post.bind(this.env);
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, this.post.rayRT, this.post.volRT, this.post.dofRT]) if (t) t.texture.type = THREE.UnsignedByteType;
    const any = this.q.shadow || this.q.shadow2; this.shadows = !!any;
    this.sh = any ? new ShadowMap(this.r, this.q.shadow || 4) : null;
    this.sh2 = any ? new ShadowMap(this.r, this.q.shadow2 || 4) : null;
    const e = this.env;
    e.uShMap.value = this.sh?.rt.depthTexture ?? null; e.uShP.value.set(0, 0, 0, 0);
    e.uShMap2.value = this.sh2?.rt.depthTexture ?? null; e.uShP2.value.set(0, 0, 0, 0);
    if (this.sh) e.uShMat.value = this.sh.mat;
    if (this.sh2) e.uShMat2.value = this.sh2.mat;
    this.dyn = 1; this.w = 0;
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }

  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale;
    const px = w * h * s * s; if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    if (this.fixed) s = this.fixed;
    s *= this.dyn;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H;
    this.r.setSize(W, H, false); this.post.setSize(W, H);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  // Static casters (capital ships, rocks) are rendered once per sector.
  bakeStatic(meshes, center, radius) {
    const e = this.env;
    if (!this.sh2 || !this.q.shadow2 || !meshes.length) { e.uShP2.value.w = 0; return; }
    this.sh2.fit(center, radius, e.uSunDir.value);
    this.sh2.render(this.r, meshes);
    e.uShP2.value.set(1 / this.sh2.size, this.sh2.texelWorld * 1.5 / this.sh2.range, this.sh2.texelWorld * 1.5, 1);
    this.r.setRenderTarget(null);
  }

  // Capture the backdrop into a mip-mapped cube and nine irradiance coefficients.
  captureEnv(skyMesh, gain = 1, extra = null) {
    const N = 64;
    if (!this.cubeRT) {
      this.cubeRT = new THREE.WebGLCubeRenderTarget(N, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
      this.cubeCam = new THREE.CubeCamera(0.1, 10, this.cubeRT);
      this.envRead = new THREE.WebGLRenderTarget(32, 16, { type: THREE.UnsignedByteType, depthBuffer: false });
    }
    const parent = skyMesh.parent; const holder = new THREE.Scene(); holder.add(skyMesh); if (extra) holder.add(extra);
    skyMesh.material.uniforms.uCapture.value = 1;
    const dt = skyMesh.material.depthTest; skyMesh.material.depthTest = false;
    this.cubeCam.update(this.r, holder);
    skyMesh.material.depthTest = dt; skyMesh.material.uniforms.uCapture.value = 0;
    holder.remove(skyMesh); if (extra) holder.remove(extra); parent?.add(skyMesh);
    this.env.uEnv.value = this.cubeRT.texture; this.env.uEnvGain.value = gain;
    // read back a small equirectangular copy for spherical harmonics
    if (!this.readMat) this.readMat = new THREE.ShaderMaterial({
      uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform samplerCube t; varying vec2 vUv; void main(){ float th=vUv.y*3.14159265, ph=vUv.x*6.2831853;
        vec3 d=vec3(sin(th)*cos(ph), cos(th), sin(th)*sin(ph)); vec3 c=textureLod(t,d,2.).rgb; gl_FragColor=vec4(sqrt(clamp(c/8.,0.,1.)),1.);}`,
    });
    this.readMat.uniforms.t.value = this.cubeRT.texture;
    this.post.draw(this.readMat, this.envRead);
    const px = new Uint8Array(32 * 16 * 4); this.r.readRenderTargetPixels(this.envRead, 0, 0, 32, 16, px);
    this.r.setRenderTarget(null);
    const sh = this.env.uSH.value; sh.forEach(v => v.set(0, 0, 0));
    let wsum = 0;
    for (let j = 0; j < 16; j++) for (let i = 0; i < 32; i++) {
      const th = (j + 0.5) / 16 * Math.PI, ph = (i + 0.5) / 32 * Math.PI * 2;
      const x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph), w = Math.sin(th);
      const k = (j * 32 + i) * 4, c = [0, 1, 2].map(n => (px[k + n] / 255) ** 2 * 8 * w);
      const b = [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
      b.forEach((f, n) => { sh[n].x += c[0] * f; sh[n].y += c[1] * f; sh[n].z += c[2] * f; });
      wsum += w;
    }
    // cosine convolution, divided by pi so the result multiplies albedo directly
    const conv = [1, 2 / 3, 2 / 3, 2 / 3, 0.25, 0.25, 0.25, 0.25, 0.25];
    sh.forEach((v, n) => v.multiplyScalar(4 * Math.PI / wsum * conv[n]));
  }

  render(focus, focusR = 14) {
    const r = this.r, e = this.env, cam = this.cam;
    cam.updateMatrixWorld();
    if (this.sh) {
      if (focus && this.casters.length && this.q.shadow) {
        this.sh.fit(focus, focusR, e.uSunDir.value, focusR * 2);
        this.sh.render(r, this.casters);
        e.uShP.value.set(1 / this.sh.size, Math.max(0.02, this.sh.texelWorld * 1.5) / this.sh.range, this.sh.texelWorld * 1.5, 1);
      } else e.uShP.value.w = 0;
    }
    // sun on screen for flare and shafts
    const g = this.post.grade, s = this.tmp.copy(e.uSunDir.value).multiplyScalar(1000).add(cam.position);
    const fwd = cam.getWorldDirection(new THREE.Vector3()).dot(e.uSunDir.value);
    s.project(cam);
    const edge = Math.max(Math.abs(s.x), Math.abs(s.y));
    g.uSun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, fwd > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.5) : 0, this.rayGain ?? 0.5);
    g.uTime.value = e.uTime.value;
    r.setRenderTarget(this.post.scene); r.setClearColor(0x000000, 1); r.clear(true, true, false);
    r.render(this.scene, cam);
    this.post.render(cam);
  }
}
