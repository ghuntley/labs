// WebGL plumbing: shared uniforms, sun shadows, instanced crowds, sprites and post.
import * as THREE from 'three';
import { worldVert, worldFrag, depthFrag } from './shaders.js';
import * as E from './env.js';
import { buildAtlas } from './atlas.js';
import { rgb } from './geo.js';
import { rng, clamp, smooth } from '../util.js';

const U = (v) => ({ value: v });
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function noiseTexture() {
  const N = 256, R = rng(99), data = new Uint8Array(N * N * 4);
  const oct = (period) => {
    const g = Float32Array.from({ length: period * period }, () => R());
    return (x, y) => {
      const fx = (x / N) * period, fy = (y / N) * period, i = Math.floor(fx), j = Math.floor(fy);
      const u = smooth(fx - i), v = smooth(fy - j), at = (a, b) => g[((b % period) * period) + (a % period)];
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
  };
  const o = [oct(4), oct(8), oct(16), oct(32), oct(64)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = o[0](x, y) * 0.4 + o[1](x, y) * 0.27 + o[2](x, y) * 0.18 + o[3](x, y) * 0.1 + o[4](x, y) * 0.05;
    v = clamp((v - 0.5) * 1.7 + 0.5, 0, 1);
    const k = (y * N + x) * 4; data[k] = data[k + 1] = data[k + 2] = v * 255; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// Keyframes over the day. Colours are linear-ish HDR triplets.
const SKIES = [
  { h: 0, zen: [0.012, 0.02, 0.06], hor: [0.07, 0.08, 0.16], sun: [0.16, 0.2, 0.34], sky: [0.1, 0.13, 0.24], gnd: [0.08, 0.06, 0.07], fog: [0.07, 0.07, 0.13], fsun: [0, 0, 0], night: 1, exp: 1.5, cl: [0.1, 0.1, 0.18], cd: [0.03, 0.03, 0.07] },
  { h: 5, zen: [0.015, 0.025, 0.07], hor: [0.1, 0.09, 0.17], sun: [0.16, 0.2, 0.34], sky: [0.1, 0.13, 0.24], gnd: [0.08, 0.06, 0.07], fog: [0.09, 0.08, 0.14], fsun: [0, 0, 0], night: 1, exp: 1.5, cl: [0.12, 0.1, 0.18], cd: [0.04, 0.03, 0.07] },
  { h: 6.5, zen: [0.16, 0.26, 0.52], hor: [0.95, 0.6, 0.45], sun: [2.2, 1.3, 0.8], sky: [0.42, 0.45, 0.6], gnd: [0.3, 0.22, 0.18], fog: [0.8, 0.6, 0.55], fsun: [1.0, 0.55, 0.3], night: 0.15, exp: 1.0, cl: [1.3, 0.85, 0.7], cd: [0.45, 0.4, 0.55] },
  { h: 9, zen: [0.05, 0.2, 0.62], hor: [0.55, 0.7, 0.86], sun: [3.0, 2.7, 2.3], sky: [0.5, 0.62, 0.82], gnd: [0.36, 0.3, 0.24], fog: [0.66, 0.74, 0.82], fsun: [0.5, 0.42, 0.3], night: 0, exp: 0.85, cl: [1.5, 1.5, 1.5], cd: [0.7, 0.76, 0.88] },
  { h: 14.5, zen: [0.05, 0.2, 0.6], hor: [0.6, 0.7, 0.82], sun: [3.1, 2.75, 2.25], sky: [0.5, 0.6, 0.78], gnd: [0.38, 0.3, 0.22], fog: [0.74, 0.75, 0.76], fsun: [0.55, 0.42, 0.28], night: 0, exp: 0.85, cl: [1.5, 1.45, 1.4], cd: [0.72, 0.74, 0.84] },
  { h: 16.8, zen: [0.07, 0.2, 0.55], hor: [0.95, 0.66, 0.42], sun: [3.6, 2.3, 1.3], sky: [0.42, 0.5, 0.72], gnd: [0.42, 0.28, 0.18], fog: [0.85, 0.62, 0.46], fsun: [0.9, 0.5, 0.2], night: 0, exp: 0.92, cl: [1.7, 1.2, 0.85], cd: [0.6, 0.5, 0.6] },
  { h: 18.1, zen: [0.12, 0.14, 0.4], hor: [1.0, 0.45, 0.25], sun: [2.8, 1.15, 0.45], sky: [0.42, 0.36, 0.55], gnd: [0.36, 0.2, 0.15], fog: [0.78, 0.42, 0.36], fsun: [1.3, 0.5, 0.18], night: 0.3, exp: 1.05, cl: [1.6, 0.7, 0.45], cd: [0.4, 0.26, 0.42] },
  { h: 19.2, zen: [0.04, 0.06, 0.2], hor: [0.42, 0.2, 0.3], sun: [0.3, 0.25, 0.45], sky: [0.2, 0.2, 0.38], gnd: [0.14, 0.09, 0.1], fog: [0.24, 0.15, 0.25], fsun: [0.3, 0.1, 0.08], night: 0.85, exp: 1.35, cl: [0.4, 0.22, 0.35], cd: [0.1, 0.08, 0.18] },
  { h: 20.5, zen: [0.012, 0.02, 0.06], hor: [0.07, 0.08, 0.16], sun: [0.16, 0.2, 0.34], sky: [0.1, 0.13, 0.24], gnd: [0.08, 0.06, 0.07], fog: [0.07, 0.07, 0.13], fsun: [0, 0, 0], night: 1, exp: 1.5, cl: [0.1, 0.1, 0.18], cd: [0.03, 0.03, 0.07] },
];
SKIES.push({ ...SKIES[0], h: 24 });

export class Renderer {
  constructor(canvas, q) {
    this.canvas = canvas;
    const gl = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: !q.post, powerPreference: 'high-performance', stencil: false }));
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.autoClear = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2400);
    this.q = q;
    this.scale = 1;
    const atlas = buildAtlas();
    atlas.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    this.u = {
      uSunDir: U(v3(0, 1, 0)), uSunCol: U(v3()), uSkyCol: U(v3()), uGroundCol: U(v3()), uFogCol: U(v3()), uFogSun: U(v3()),
      uZenith: U(v3()), uHorizon: U(v3()), uFogDen: U(0.003), uNight: U(0), uTime: U(0), uCam: U(v3()),
      uAtlas: U(atlas), uNoise: U(noiseTexture()), uShadow: U(null), uShadowMat: U(new THREE.Matrix4()), uShadowTexel: U(1 / 1024),
      uLightMap: U(null), uLightRect: U(new THREE.Vector4(-420, -420, 1 / 840, 1 / 840)), uRoadMask: U(null), uWet: U(0.8),
      uDyn: U(Array.from({ length: 6 }, () => new THREE.Vector4(0, -100, 0, 1))), uDynCol: U(Array.from({ length: 6 }, () => v3())),
      uCloudLit: U(v3()), uCloudDark: U(v3()), uMoonDir: U(v3(0.5, 0.6, -0.4).normalize()), uSiren: U(1), uFlashK: U(1), uSee: U(new THREE.Vector4()),
    };
    this.mats = [];
    this.defines = {};
    this.setupShadows();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: E.skyVert, fragmentShader: E.skyFrag, side: THREE.BackSide, depthWrite: false }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    this.staticMat = this.material('static');
    this.staticDepth = this.depthMaterial('static');
    this.glow = new Sprites(this, 3000, true);
    this.soft = new Sprites(this, 2500, false);
    this.decal = new Sprites(this, 1000, false, 1);
    this.setupPost();
    this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4();
    this.fx = { speed: 0, hurt: 0, desat: 0, fade: 1, bloom: 1 };
    this.setHour(16.5);
  }

  setupShadows() {
    const n = this.q.shadow;
    this.defines = n ? (this.q.detail >= 1 ? { SHADOWS: 1, SOFT: 1 } : { SHADOWS: 1 }) : {};
    if (this.shadowRT) { this.shadowRT.dispose(); this.shadowRT = null; }
    this.u.uShadow.value = null;
    if (!n) return;
    const rt = (this.shadowRT = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true }));
    rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
    rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
    this.u.uShadow.value = rt.depthTexture; this.u.uShadowTexel.value = 1 / n;
    const R = (this.shadowR = this.q.detail >= 1 ? 75 : 55);
    this.shadowCam = new THREE.OrthographicCamera(-R, R, R, -R, 1, 500);
  }
  material(kind, extra = {}) {
    const m = new THREE.ShaderMaterial({ uniforms: { ...this.u, ...extra }, vertexShader: worldVert(kind), fragmentShader: worldFrag(kind), defines: { ...this.defines }, side: THREE.DoubleSide });
    this.mats.push(m); return m;
  }
  depthMaterial(kind, extra = {}) {
    return new THREE.ShaderMaterial({ uniforms: { ...this.u, ...extra }, vertexShader: worldVert(kind), fragmentShader: depthFrag, side: THREE.DoubleSide, colorWrite: false });
  }
  envMaterial(frag) {
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: E.flatVert, fragmentShader: frag, defines: { ...this.defines } });
    this.mats.push(m); return m;
  }
  addStatic(geo, cast = true) {
    const m = new THREE.Mesh(geo, this.staticMat);
    m.matrixAutoUpdate = false; m.userData.depth = cast ? this.staticDepth : null; m.userData.mat = this.staticMat;
    this.scene.add(m); return m;
  }

  setQuality(q) {
    const reshadow = q.shadow !== this.q.shadow || q.detail !== this.q.detail;
    this.q = q; this.scale = 1;
    if (reshadow) {
      this.setupShadows();
      for (const m of this.mats) { m.defines = { ...this.defines }; m.needsUpdate = true; }
    }
    this.resize();
  }

  setupPost() {
    this.hdr = this.gl.extensions.has('EXT_color_buffer_float') || this.gl.extensions.has('EXT_color_buffer_half_float');
    const type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, ...o });
    this.rtMain = rt({ depthBuffer: true, samples: this.q.detail >= 1 && this.hdr ? 4 : 0 });
    this.rtA = [rt(), rt()]; this.rtB = [rt(), rt()];
    const mk = (f, u, d = {}) => new THREE.ShaderMaterial({ vertexShader: E.quadVert, fragmentShader: f, uniforms: u, defines: d, depthTest: false, depthWrite: false });
    this.mBright = mk(E.brightFrag, { tSrc: U(null), uTexel: U(new THREE.Vector2()), uThresh: U(1) });
    this.mBlur = mk(E.blurFrag, { tSrc: U(null), uDir: U(new THREE.Vector2()) });
    this.mFinal = mk(E.finalFrag, {
      tSrc: U(this.rtMain.texture), tB1: U(this.rtA[0].texture), tB2: U(this.rtB[0].texture), uBloom: U(0.5), uExposure: U(1), uSpeed: U(0), uHurt: U(0), uDesat: U(0),
      uTime: this.u.uTime, uTint: U(v3(1, 1, 1)), uTexel: U(new THREE.Vector2()), uFade: U(1), uLift: U(v3(0.012, 0.006, 0.02)),
    }, this.rtMain.samples ? {} : { FXAA: 1 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g, this.mFinal); this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad);
    this.quadCam = new THREE.Camera();
  }

  resize(w = window.innerWidth, h = window.innerHeight) {
    this.w = w; this.h = h;
    const dpr = this.fixedDpr || Math.min(window.devicePixelRatio || 1, this.q.dpr) * this.scale;
    const W = Math.max(2, Math.floor(w * dpr)), H = Math.max(2, Math.floor(h * dpr));
    this.gl.setPixelRatio(1); this.gl.setSize(W, H, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.rtMain.setSize(W, H);
    for (const t of this.rtA) t.setSize(W >> 2 || 1, H >> 2 || 1);
    for (const t of this.rtB) t.setSize(W >> 3 || 1, H >> 3 || 1);
    this.mFinal.uniforms.uTexel.value.set(1 / W, 1 / H);
  }

  setHour(h) {
    h = ((h % 24) + 24) % 24;
    this.hour = h;
    let i = 0; while (SKIES[i + 1].h < h) i++;
    const A = SKIES[i], B = SKIES[i + 1], t = smooth((h - A.h) / (B.h - A.h));
    const mix = (k, out) => out.set(A[k][0] + (B[k][0] - A[k][0]) * t, A[k][1] + (B[k][1] - A[k][1]) * t, A[k][2] + (B[k][2] - A[k][2]) * t);
    const u = this.u;
    mix('zen', u.uZenith.value); mix('hor', u.uHorizon.value); mix('sun', u.uSunCol.value); mix('sky', u.uSkyCol.value);
    mix('gnd', u.uGroundCol.value); mix('fog', u.uFogCol.value); mix('fsun', u.uFogSun.value); mix('cl', u.uCloudLit.value); mix('cd', u.uCloudDark.value);
    this.night = u.uNight.value = A.night + (B.night - A.night) * t;
    this.exposure = (A.exp + (B.exp - A.exp) * t) * 0.82;
    u.uSkyCol.value.multiplyScalar(0.8 + this.night * 0.3); u.uGroundCol.value.multiplyScalar(0.75 + this.night * 0.3);
    // The sun sets over the sea in the west, swung a little south so streets get raking light.
    const dayT = clamp((h - 5.8) / 13.2, 0, 1);
    const el = Math.sin(dayT * Math.PI) * 1.05 + 0.1;
    const isDay = h > 5.9 && h < 18.9;
    if (isDay) {
      const sx = Math.cos(dayT * Math.PI); // +1 east at dawn, -1 west at dusk
      u.uSunDir.value.set(sx * Math.cos(el), Math.sin(el), 0.42).normalize();
    } else u.uSunDir.value.copy(u.uMoonDir.value);
    // soften the swap between sun and moon
    const edge = Math.min(Math.abs(h - 5.9), Math.abs(h - 18.9));
    if (edge < 0.35) u.uSunCol.value.multiplyScalar(0.25 + 0.75 * (edge / 0.35));
    u.uFogDen.value = (this.q.far < 300 ? 0.003 : 0.0016) * (1 + this.night * 0.5);
  }

  /** Bake lamp and shop light into a top-down map. */
  bakeLights(lights, mask) {
    const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter';
    const k = N / 840;
    for (const [x, z, r, col, s] of lights) {
      const X = (x + 420) * k, Y = (z + 420) * k, R = r * k;
      const c = `${(col >> 16) & 255},${(col >> 8) & 255},${col & 255}`;
      const gr = g.createRadialGradient(X, Y, 0, X, Y, R);
      gr.addColorStop(0, `rgba(${c},${0.75 * s})`); gr.addColorStop(0.5, `rgba(${c},${0.4 * s})`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.fillRect(X - R, Y - R, R * 2, R * 2);
    }
    const t = new THREE.CanvasTexture(cv); t.flipY = false; this.u.uLightMap.value = t;
    const m = new THREE.CanvasTexture(mask); m.flipY = false; this.u.uRoadMask.value = m;
  }

  setDyn(i, x, y, z, r, col, k) {
    this.u.uDyn.value[i].set(x, y, z, Math.max(r, 0.01));
    const c = rgb(col); this.u.uDynCol.value[i].set(c[0] * k, c[1] * k, c[2] * k);
  }
  clearDyn(from = 0) { for (let i = from; i < 6; i++) { this.u.uDyn.value[i].set(0, -500, 0, 0.01); this.u.uDynCol.value[i].set(0, 0, 0); } }

  updateFrustum() {
    this.camera.updateMatrixWorld();
    this.pv.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
  }
  visible(x, y, z, r) { _sph.center.set(x, y, z); _sph.radius = r; return this.frustum.intersectsSphere(_sph); }

  sync() { const gl = this.gl.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _px); }

  render(focus) {
    const gl = this.gl, cam = this.camera;
    this.u.uCam.value.copy(cam.position);
    this.glow.flush(); this.soft.flush(); this.decal.flush();
    if (this.shadowRT) {
      const sc = this.shadowCam, d = this.u.uSunDir.value, R = this.shadowR;
      // snap to texels in light space to stop shimmering
      sc.position.set(0, 0, 0); sc.up.set(0, 1, 0); sc.lookAt(-d.x, -d.y, -d.z); sc.updateMatrixWorld();
      _v.copy(focus).applyMatrix4(sc.matrixWorldInverse);
      const tx = (2 * R) / this.q.shadow;
      _v.x = Math.round(_v.x / tx) * tx; _v.y = Math.round(_v.y / tx) * tx; _v.z += 250;
      sc.position.copy(_v.applyMatrix4(sc.matrixWorld)); sc.updateMatrixWorld();
      this.u.uShadowMat.value.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse);
      const hidden = [];
      for (const o of this.scene.children) {
        if (!o.visible) continue;
        const ud = o.userData;
        if (!ud.depth || ud.castR > R + 90) { o.visible = false; hidden.push(o); continue; }
        o.material = ud.depth;
      }
      for (const o of this.extraCasters || []) { o.visible = true; o.material = o.userData.depth; }
      gl.setRenderTarget(this.shadowRT); gl.render(this.scene, sc);
      for (const o of this.scene.children) if (o.userData.mat) o.material = o.userData.mat;
      for (const o of this.extraCasters || []) o.visible = false;
      for (const o of hidden) o.visible = true;
    }
    const post = this.q.post;
    if (!post) {
      gl.toneMappingExposure = this.exposure * 1.25;
      gl.setRenderTarget(null); gl.render(this.scene, cam); return;
    }
    gl.setRenderTarget(this.rtMain); gl.render(this.scene, cam);
    const pass = (m, t) => { this.quad.material = m; gl.setRenderTarget(t); gl.render(this.quadScene, this.quadCam); };
    const bloom = this.fx.bloom;
    if (bloom > 0) {
      const b = this.mBright.uniforms, bl = this.mBlur.uniforms;
      b.tSrc.value = this.rtMain.texture; b.uTexel.value.set(1 / this.rtMain.width, 1 / this.rtMain.height); b.uThresh.value = this.hdr ? 1.25 - this.night * 0.55 : 0.8;
      pass(this.mBright, this.rtA[0]);
      const blur = (pair, s) => {
        bl.tSrc.value = pair[0].texture; bl.uDir.value.set(s / pair[0].width, 0); pass(this.mBlur, pair[1]);
        bl.tSrc.value = pair[1].texture; bl.uDir.value.set(0, s / pair[0].height); pass(this.mBlur, pair[0]);
      };
      blur(this.rtA, 1);
      b.tSrc.value = this.rtA[0].texture; b.uTexel.value.set(0.5 / this.rtA[0].width, 0.5 / this.rtA[0].height); b.uThresh.value = 0;
      pass(this.mBright, this.rtB[0]);
      blur(this.rtB, 1.5); blur(this.rtB, 3);
    }
    const f = this.mFinal.uniforms;
    f.uBloom.value = bloom * (0.35 + this.night * 0.5); f.uExposure.value = this.exposure;
    f.uSpeed.value = this.fx.speed; f.uHurt.value = this.fx.hurt; f.uDesat.value = this.fx.desat; f.uFade.value = this.fx.fade;
    pass(this.mFinal, null);
  }
}
const _sph = new THREE.Sphere(), _v = new THREE.Vector3(), _px = new Uint8Array(4);

/** A pool of instances sharing one model. */
export class Crowd {
  constructor(r, kind, geo, cap, extra) {
    this.cap = cap; this.n = 0; this.geo = geo;
    const mk = (name, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    this.attrs = [mk('iPos', 4), mk('iRot', 4), mk('iColA', 3), mk('iColB', 3), mk('iColC', 3), mk('iColD', 3), mk('iAnim', 4)];
    [this.P, this.R, this.A, this.B, this.C, this.D, this.N] = this.attrs.map((a) => a.array);
    const mat = r.material(kind, extra), depth = r.depthMaterial(kind, extra);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.userData = { mat, depth }; this.mesh.visible = false;
    geo.instanceCount = 0;
    r.scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(x, y, z, a, pitch, roll, s, flash, ca, cb, cc, cd, n0 = 0, n1 = 0, n2 = 0, n3 = 0) {
    if (this.n >= this.cap) return;
    const i = this.n++, i4 = i * 4, i3 = i * 3;
    const P = this.P, R = this.R, N = this.N;
    P[i4] = x; P[i4 + 1] = y; P[i4 + 2] = z; P[i4 + 3] = a;
    R[i4] = pitch; R[i4 + 1] = roll; R[i4 + 2] = s; R[i4 + 3] = flash;
    N[i4] = n0; N[i4 + 1] = n1; N[i4 + 2] = n2; N[i4 + 3] = n3;
    let c = rgb(ca); this.A[i3] = c[0]; this.A[i3 + 1] = c[1]; this.A[i3 + 2] = c[2];
    c = rgb(cb); this.B[i3] = c[0]; this.B[i3 + 1] = c[1]; this.B[i3 + 2] = c[2];
    c = rgb(cc); this.C[i3] = c[0]; this.C[i3 + 1] = c[1]; this.C[i3 + 2] = c[2];
    c = rgb(cd); this.D[i3] = c[0]; this.D[i3 + 1] = c[1]; this.D[i3 + 2] = c[2];
  }
  end() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
}

export const S = { GLOW: 0, SMOKE: 1, STAR: 2, BLOB: 3, RING: 4, POOL: 5, CHIP: 6, BEAM: 7, CHEVRON: 8, CONE: 9, SKID: 10 };
class Sprites {
  constructor(r, cap, additive, order = 5) {
    this.cap = cap; this.n = 0;
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['iP', 'iC', 'iX'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    [this.P, this.C, this.X] = this.attrs.map((a) => a.array);
    const m = new THREE.ShaderMaterial({ uniforms: { uTime: r.u.uTime }, vertexShader: E.spriteVert, fragmentShader: E.spriteFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    if (order === 1) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 10 : order;
    r.scene.add(this.mesh);
  }
  add(kind, x, y, z, size, col, alpha, k = 1, rot = 0, stretch = 1, extra = 0) {
    if (this.n >= this.cap || alpha <= 0.003) return;
    const i = this.n++ * 4, c = rgb(col);
    this.P[i] = x; this.P[i + 1] = y; this.P[i + 2] = z; this.P[i + 3] = size;
    this.C[i] = c[0] * k; this.C[i + 1] = c[1] * k; this.C[i + 2] = c[2] * k; this.C[i + 3] = alpha;
    this.X[i] = kind; this.X[i + 1] = rot; this.X[i + 2] = stretch; this.X[i + 3] = extra;
  }
  flush() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
    this.n = 0;
  }
}
