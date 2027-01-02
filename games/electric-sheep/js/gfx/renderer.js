// WebGL context, quality tiers, light rig and the key-light shadow map.
import * as THREE from './three.js';
import { Post } from './post.js';
import { NL, COMMON, LIGHT } from './glsl.js';
import { SURF, loadSurfaces } from './surface.js';

export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.3e6, msaa: 0, bloom: 0, dof: 0, shadow: 0, taps: 1, detail: 0, aniso: 1, fx: 0.3, grid: 96, eye: 0, pom: 0, atmos: null },
  low: { name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, dof: 0, shadow: 512, taps: 4, detail: 0, aniso: 2, fx: 0.5, grid: 160, eye: 1, pom: 8, atmos: [6, 4, 8, 3] },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, dof: 12, shadow: 1024, taps: 8, detail: 1, aniso: 4, fx: 0.75, grid: 240, eye: 1, pom: 12, atmos: [8, 6, 10, 2] },
  high: { name: 'High', scale: 1, maxPx: 2.3e6, msaa: 4, bloom: 6, dof: 20, shadow: 2048, taps: 12, detail: 1, aniso: 8, fx: 1, grid: 320, eye: 1, pom: 20, atmos: [12, 8, 16, 2] },
  ultra: { name: 'Ultra', scale: 1.3, maxPx: 4.2e6, msaa: 4, bloom: 6, dof: 32, shadow: 4096, taps: 16, detail: 1, aniso: 16, fx: 1.3, grid: 400, eye: 1, pom: 28, atmos: [16, 12, 24, 2] },
};
export const LEVELS = Object.keys(QUALITY);

export function pickQuality(name, mobile) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'min';
  if (mobile) return /Apple|Adreno.*(7[3-9]|8)\d\d|Mali-G7[12]|Immortalis/i.test(name) ? 'medium' : 'low';
  if (/Intel(?!.*Arc)|Mali|Adreno|PowerVR/i.test(name)) return 'medium';
  return 'high';
}

const U = v => ({ value: v });
const v4s = () => Array.from({ length: NL }, () => new THREE.Vector4());

export class Renderer {
  constructor(canvas, level) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    r.autoClear = false; r.setPixelRatio(1);
    const gl = this.gl = r.getContext();
    this.hdrOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    let name = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
    this.auto = pickQuality(name, matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
    this.blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.blank.needsUpdate = true;
    this.env = { u: {
      uLPos: U(v4s()), uLCol: U(v4s()), uLDir: U(v4s()), uLN: U(0),
      uSH: U(Array.from({ length: 9 }, () => new THREE.Vector3())), uEnv: U(this.blank), uEnvK: U(1),
      uShadow: U(null), uShMat: U(new THREE.Matrix4()), uShP: U(new THREE.Vector4()),
      uFog: U(new THREE.Vector4()), uFogP: U(new THREE.Vector4(0, 0, 0, 1)),
      uBounceL: U(new THREE.Vector4()), uAirF: U(new THREE.Vector4()), uAirS: U(0), uRimL: U(new THREE.Vector4(0, 0, 0, 3)), ...SURF,
    } };
    this.surfaces = loadSurfaces();
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 600);
    this.shCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
    this.casters = []; this.focus = new THREE.Vector3(0, 1.5, 0); this.shRadius = 1.2; this.dyn = 1; this.lights = [];
    this.setQuality(QUALITY[level] ? level : this.auto);
  }

  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    this.canvas.dataset.quality = level;
    this.post?.dispose(); this.shRT?.dispose();
    this.post = new Post(this.r, q, this.hdrOK);
    const size = q.shadow || 4;
    this.shRT = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const dt = this.shRT.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    dt.minFilter = dt.magFilter = THREE.LinearFilter;
    this.r.setRenderTarget(this.shRT); this.r.clear(); this.r.setRenderTarget(null);
    const gl = this.gl; this.r.state.bindTexture(gl.TEXTURE_2D, this.r.properties.get(dt).__webglTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.r.state.unbindTexture();
    this.env.u.uShadow.value = dt;
    this.env.defines = { SHTAPS: q.taps, POM_STEPS: q.pom, ...(q.detail ? { DETAIL: 1 } : {}) };
    this.env.a2c = q.msaa > 0;
    this.dyn = 1; this.w = 0;
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }

  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale;
    if (w * h * s * s > this.q.maxPx) s = Math.sqrt(this.q.maxPx / (w * h));
    if (this.fixed) s = this.fixed;
    s *= this.dyn;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H; this.r.setSize(W, H, false); this.post.setSize(W, H);
  }

  // lights: [{pos|dir, col:[r,g,b], k, range, size, spot:[x,y,z], cone}]
  setLights(lights) { this.lights = lights.slice(0, NL); this.syncLights(); }
  syncLights() {
    const u = this.env.u; u.uLN.value = this.lights.length;
    this.lights.forEach((l, i) => {
      const k = (l.k ?? 1) * (l.mul ?? 1);
      if (l.dir) { const d = new THREE.Vector3(...l.dir).normalize(); u.uLPos.value[i].set(d.x, d.y, d.z, 0); }
      else u.uLPos.value[i].set(l.pos[0], l.pos[1], l.pos[2], l.range || 12);
      u.uLCol.value[i].set(l.col[0] * k, l.col[1] * k, l.col[2] * k, l.size ?? 0.15);
      if (l.spot) { const d = new THREE.Vector3(...l.spot).sub(new THREE.Vector3(...l.pos)).normalize(); u.uLDir.value[i].set(d.x, d.y, d.z, Math.cos(l.cone || 0.6)); }
      else u.uLDir.value[i].set(0, -1, 0, -2);
    });
  }
  setSH(sh, k = 1) { this.env.u.uSH.value.forEach((v, i) => v.set(sh[i * 3] * k, sh[i * 3 + 1] * k, sh[i * 3 + 2] * k)); }
  setAmbient(sky, ground) {
    // two-colour hemisphere expressed in the same basis
    const sh = new Array(27).fill(0);
    for (let c = 0; c < 3; c++) { sh[c] = (sky[c] + ground[c]) / 2 / 0.282095; sh[3 + c] = (sky[c] - ground[c]) / 2 / 0.488603; }
    this.setSH(sh);
  }
  setBounce(col = [0, 0, 0], floor = 0) { this.env.u.uBounceL.value.set(col[0], col[1], col[2], floor); }
  setRim(col = [0, 0, 0], tight = 3) { this.env.u.uRimL.value.set(col[0], col[1], col[2], tight); }
  setAir(col = [0, 0, 0], density = 0, start = 0) { this.env.u.uAirF.value.set(col[0], col[1], col[2], density); this.env.u.uAirS.value = start; }
  setEnv(t, k = 1) { this.env.u.uEnv.value = t || this.blank; this.env.u.uEnvK.value = k; }
  setFog(col = [0, 0, 0], density = 0, falloff = 0, base = 0, max = 1) {
    this.env.u.uFog.value.set(col[0], col[1], col[2], density > 0 ? 1 : 0); this.env.u.uFogP.value.set(density, falloff, base, max);
  }

  material(frag, uniforms = {}, o = {}, vert) {
    return new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, defines: { ...this.env.defines, ...(o.defines || {}) }, uniforms: { ...this.env.u, ...uniforms },
      vertexShader: vert || STD_VERT, fragmentShader: `precision highp float;\n${COMMON}\n${LIGHT}\nin vec3 vP; in vec3 vN; in vec2 vUv; out vec4 o;\n${frag}`,
      ...o, ...(o.defines ? { defines: { ...this.env.defines, ...o.defines } } : {}),
    });
  }

  renderShadow() {
    const u = this.env.u, l = this.lights[0];
    if (!this.q.shadow || !l || !this.casters.length) { u.uShP.value.w = 0; return; }
    const d = l.dir ? new THREE.Vector3(...l.dir).normalize() : new THREE.Vector3(...l.pos).sub(this.focus).normalize();
    const c = this.shCam, R = this.shRadius;
    c.left = c.bottom = -R; c.right = c.top = R; c.near = 0.1; c.far = R * 2 + 6;
    c.up.set(0, Math.abs(d.y) > 0.98 ? 0 : 1, Math.abs(d.y) > 0.98 ? 1 : 0);
    c.position.copy(this.focus).addScaledVector(d, R + 3); c.lookAt(this.focus); c.updateMatrixWorld(); c.updateProjectionMatrix();
    u.uShMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const texel = 2 * R / this.q.shadow;
    u.uShP.value.set(1 / this.q.shadow, texel * 2.5, (l.soft ?? 0.012) / texel, 1);
    this.r.setRenderTarget(this.shRT); this.r.clear();
    for (const a of this.casters) {
      if (!a.root.visible || !a.root.parent) continue;
      const keep = a.mesh.material; a.mesh.material = a.depthMat; if (a.solid) a.geo.setDrawRange(0, a.solid); this.r.render(a.mesh, this.shCam); if (a.solid) a.geo.setDrawRange(0, Infinity); a.mesh.material = keep;
    }
  }

  render(time, cam = this.cam) {
    this.syncLights();
    this.scene.updateMatrixWorld();
    this.renderShadow();
    this.r.setRenderTarget(this.post.scene); this.r.setClearColor(this.clear || 0x000000, 1); this.r.clear();
    this.r.render(this.scene, cam);
    this.extra?.(this.r);
    this.post.render(cam, time);
  }
}

export const STD_VERT = /* glsl */`
out vec3 vP; out vec3 vN; out vec2 vUv;
void main(){
  vec4 p=vec4(position,1.); vec3 n=normal;
#ifdef USE_INSTANCING
  p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
#endif
  vec4 w=modelMatrix*p; vP=w.xyz; vN=normalize(mat3(modelMatrix)*n); vUv=uv;
  gl_Position=projectionMatrix*viewMatrix*w; }`;
