import * as THREE from 'three';
import { U } from './mat.js';

export const QUALITY = {
  min: { scale: 0.5, maxPx: 3e5, shadow: 0, post: false, msaa: 0, far: 260, density: 0.4 },
  low: { scale: 0.75, maxPx: 7e5, shadow: 0, post: false, msaa: 0, far: 380, density: 0.6 },
  medium: { scale: 1, maxPx: 1.4e6, shadow: 1024, post: true, msaa: 0, far: 600, density: 0.85 },
  high: { scale: 1, maxPx: 2.4e6, shadow: 2048, post: true, msaa: 4, far: 900, density: 1 },
  ultra: { scale: 1, maxPx: 8.4e6, shadow: 4096, post: true, msaa: 4, far: 1200, density: 1 },
};

const FSV = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const SKY_V = `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_F = `
uniform vec3 uTop, uHor, uSunDir, uSunCol, uCloud, uCloudDark, uFogCol;
uniform float uTime, uCover, uNight, uSunSize, uDirect;
uniform sampler2D uNoise;
varying vec3 vD;
void main(){
  vec3 d = normalize(vD);
  float h = max(d.y, 0.0);
  vec3 c = mix(uHor, uTop, pow(h, 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(s, 8.0) * 0.18 + pow(s, 64.0) * 0.35);
  c += uSunCol * smoothstep(0.9993 - uSunSize, 0.9997 - uSunSize, s) * 3.0 * (1.0 - uCover * 0.8);
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.12);
    vec2 w = vec2(uTime * 0.004, uTime * 0.0015);
    float n = texture2D(uNoise, uv * 0.11 + w).r * 0.55 + texture2D(uNoise, uv * 0.27 + w * 1.7).g * 0.3 + texture2D(uNoise, uv * 0.71 + w * 2.3).b * 0.15;
    float cov = smoothstep(1.0 - uCover - 0.15, 1.0 - uCover + 0.35, n + 0.25 * uCover);
    float n2 = texture2D(uNoise, uv * 0.11 + w + uSunDir.xz * 0.03).r;
    float lit = clamp(0.55 + (n - n2 - 0.2) * 2.2 + 0.3, 0.0, 1.0);
    vec3 cc = mix(uCloudDark, uCloud, lit) + uSunCol * pow(s, 5.0) * 0.25;
    float fade = smoothstep(0.0, 0.18, d.y);
    if (uNight > 0.01) {
      vec3 q = floor(d * 260.0);
      float st = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      c += vec3(step(0.9975, st)) * uNight * (1.0 - cov) * fade * 0.8;
    }
    c = mix(c, cc, cov * fade);
  }
  c = mix(c, uFogCol, smoothstep(0.08, -0.02, d.y));
  if (uDirect > 0.0) { c = max(c * uDirect, 0.0); c = pow(clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0), vec3(1.0/2.2)); }
  gl_FragColor = vec4(c, 1.0);
}`;

const BRIGHT_F = `uniform sampler2D tC; uniform vec2 uPx; uniform float uThr; varying vec2 vUv;
void main(){ vec3 c = vec3(0.0);
  c += texture2D(tC, vUv + uPx * vec2(-1.0,-1.0)).rgb; c += texture2D(tC, vUv + uPx * vec2(1.0,-1.0)).rgb;
  c += texture2D(tC, vUv + uPx * vec2(-1.0,1.0)).rgb; c += texture2D(tC, vUv + uPx * vec2(1.0,1.0)).rgb;
  c *= 0.25; c = min(c, vec3(12.0));
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(uThr, uThr + 0.8, l), 1.0); }`;
const BLUR_F = `uniform sampler2D tC; uniform vec2 uDir; varying vec2 vUv;
void main(){ vec3 c = texture2D(tC, vUv).rgb * 0.227;
  c += (texture2D(tC, vUv + uDir * 1.385).rgb + texture2D(tC, vUv - uDir * 1.385).rgb) * 0.316;
  c += (texture2D(tC, vUv + uDir * 3.231).rgb + texture2D(tC, vUv - uDir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0); }`;
const DOWN_F = `uniform sampler2D tC; uniform vec2 uPx; varying vec2 vUv;
void main(){ gl_FragColor = vec4((texture2D(tC, vUv + uPx*vec2(-.5,-.5)).rgb + texture2D(tC, vUv + uPx*vec2(.5,-.5)).rgb + texture2D(tC, vUv + uPx*vec2(-.5,.5)).rgb + texture2D(tC, vUv + uPx*vec2(.5,.5)).rgb) * 0.25, 1.0); }`;

// Half-res depth of field gather.
const DOF_F = `uniform sampler2D tC, tD; uniform vec2 uPx; uniform vec4 uDof; uniform vec2 uNF; varying vec2 vUv;
float lin(float z){ z = z * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
float coc(float z){ return clamp((abs(z - uDof.x) - uDof.y) / uDof.z, 0.0, 1.0) * (z < uDof.x ? 0.6 : 1.0); }
void main(){
  float z0 = lin(texture2D(tD, vUv).r); float c0 = coc(z0);
  vec3 acc = texture2D(tC, vUv).rgb; float wsum = 1.0; float cmax = c0;
  float R = uDof.w;
  for (int i = 0; i < 20; i++) {
    float fi = float(i) + 0.5; float r = sqrt(fi / 20.0); float a = fi * 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * r * R * uPx;
    float z = lin(texture2D(tD, vUv + o).r); float c = coc(z);
    float w = smoothstep(r - 0.15, r + 0.05, z < z0 ? min(c, c0 + 0.15) : c0);
    acc += min(texture2D(tC, vUv + o).rgb, vec3(6.0)) * w; wsum += w;
  }
  gl_FragColor = vec4(acc / wsum, cmax);
}`;

const FINAL_F = `
uniform sampler2D tC, tB1, tB2, tDof, tD;
uniform vec2 uPx, uNF; uniform vec4 uDof;
uniform float uTime, uBloom, uExposure, uSat, uContrast, uVig, uGrain, uTape, uSpeed, uFlash, uFade, uDesat, uHurt, uCA, uSharpen, uFreeze;
uniform vec3 uLift, uGain, uShadowTint, uFlashCol, uFadeCol;
varying vec2 vUv;
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float lin(float z){ z = z * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
vec3 tone(vec3 x){ // gentle filmic shoulder
  x = max(x, 0.0);
  vec3 a = x * (2.51 * x + 0.03), b = x * (2.43 * x + 0.59) + 0.14;
  return clamp(a / b, 0.0, 1.0);
}
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec2 uv = vUv;
  vec2 cc = uv - 0.5;
  if (uTape > 0.0) {
    float line = floor(uv.y * 240.0);
    float jit = (hash(vec2(line, floor(uTime * 25.0))) - 0.5) * 0.0012 * uTape;
    float band = smoothstep(0.985, 1.0, sin(uv.y * 3.0 - uTime * 0.7)) * 0.004 * uTape;
    uv.x += jit + band;
  }
  vec3 c;
  float ca = uCA + uTape * 0.0025 + uSpeed * 0.002;
  if (ca > 0.0001) {
    vec2 o = (uTape > 0.0 ? vec2(ca, 0.0) : cc * ca * 2.0);
    c = vec3(texture2D(tC, uv + o).r, texture2D(tC, uv).g, texture2D(tC, uv - o).b);
  } else c = texture2D(tC, uv).rgb;
  if (uSpeed > 0.01) {
    float m = smoothstep(0.15, 0.6, length(cc));
    vec3 acc = c; float j = hash(uv * 731.0 + uTime);
    for (int i = 1; i < 7; i++) acc += texture2D(tC, uv - cc * (float(i) + j) * 0.012 * uSpeed * m).rgb;
    c = acc / 7.0;
  }
  if (uDof.w > 0.0) {
    vec4 d = texture2D(tDof, uv);
    float z = lin(texture2D(tD, uv).r);
    float k = clamp((abs(z - uDof.x) - uDof.y) / uDof.z, 0.0, 1.0) * (z < uDof.x ? 0.6 : 1.0);
    c = mix(c, d.rgb, smoothstep(0.0, 0.35, k));
  }
  c += (texture2D(tB1, uv).rgb * 0.6 + texture2D(tB2, uv).rgb * 0.8) * uBloom;
  c *= uExposure;
  c = tone(c);
  c = toSRGB(c);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat * (1.0 - uDesat));
  c = (c - 0.5) * uContrast + 0.5;
  c = c * uGain + uLift * (1.0 - c);
  c += uShadowTint * (1.0 - smoothstep(0.0, 0.6, l));
  if (uTape > 0.0) {
    c *= 1.0 - 0.035 * uTape * (0.5 + 0.5 * sin(vUv.y * 900.0));
  }
  float v = length(cc * vec2(1.0, 0.85));
  c *= 1.0 - uVig * smoothstep(0.35, 0.95, v);
  c = mix(c, vec3(0.75, 0.05, 0.05), uHurt * smoothstep(0.3, 0.8, v));
  float g = hash(floor(vUv / uPx / 1.5) + fract(uTime * 7.13) * 100.0) - 0.5;
  c += g * (uGrain + uTape * 0.05);
  c = mix(c, uFlashCol, uFlash);
  c = mix(c, uFadeCol, uFade);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export function noiseTexture(size = 256, seed = 3) {
  // tileable value-noise fbm in three channels
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const data = new Uint8Array(size * size * 4);
  const oct = (n) => { const g = new Float32Array(n * n).map(r); return (x, y) => {
    const fx = x * n, fy = y * n, ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = g[(iy % n) * n + (ix % n)], b = g[(iy % n) * n + ((ix + 1) % n)], c = g[((iy + 1) % n) * n + (ix % n)], d = g[((iy + 1) % n) * n + ((ix + 1) % n)];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty; }; };
  for (let ch = 0; ch < 3; ch++) {
    const os = [4, 8, 16, 32, 64].map(n => oct(n << (ch === 2 ? 1 : 0)));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let v = 0, amp = 0.5, tot = 0;
      for (const o of os) { v += o(x / size, y / size) * amp; tot += amp; amp *= 0.5; }
      v = Math.min(1, Math.max(0, (v / tot - 0.5) * 1.8 + 0.5));
      data[(y * size + x) * 4 + ch] = v * 255;
    }
  }
  for (let i = 0; i < size * size; i++) data[i * 4 + 3] = 255;
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export class Renderer {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas;
    this.qname = quality; this.q = QUALITY[quality] || QUALITY.high;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.q.post && quality !== 'min', powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = this.q.shadow > 0;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 2500);
    this.noise = noiseTexture();
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = this.q.shadow > 0;
    if (this.q.shadow) {
      const s = this.sun.shadow; s.mapSize.set(this.q.shadow, this.q.shadow);
      s.bias = -0.0004; s.normalBias = 0.04; s.radius = 2;
      this.setShadowExtent(40);
    }
    this.scene.add(this.sun, this.sun.target);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
      uniforms: { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunDir: U.uSunDir, uSunCol: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() }, uFogCol: U.uFogCol, uTime: U.uTime, uCover: { value: 0.6 }, uNight: U.uNight, uSunSize: { value: 0.0005 }, uNoise: { value: this.noise }, uDirect: U.uDirect },
    }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 10;
    this.scene.add(this.sky);
    this.fx = { bloom: 0.5, thr: 1.0, exposure: 1, sat: 1, contrast: 1, vig: 0.35, grain: 0.025, tape: 0, speed: 0, flash: 0, fade: 0, desat: 0, hurt: 0, ca: 0,
      lift: new THREE.Vector3(), gain: new THREE.Vector3(1, 1, 1), tint: new THREE.Vector3(), flashCol: new THREE.Vector3(1, 1, 1), fadeCol: new THREE.Vector3(),
      focus: 10, focusRange: 2, focusFall: 20, dof: 0 };
    this.dyn = 1;
    this.fsScene = new THREE.Scene(); this.fsCam = new THREE.Camera();
    this.fsQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsQuad.frustumCulled = false; this.fsScene.add(this.fsQuad);
    if (this.q.post) this.initPost();
    else this.initDirect();
    this.w = 0; this.h = 0;
  }
  setShadowExtent(e) {
    const c = this.sun.shadow.camera; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.near = 1; c.far = 400; c.updateProjectionMatrix();
    this.shadowExt = e;
  }
  initDirect() {
    this.r.toneMapping = THREE.NoToneMapping;
    U.uDirect.value = 1;
  }
  pass(fs, uniforms) { return new THREE.ShaderMaterial({ vertexShader: FSV, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false }); }
  initPost() {
    const hdr = this.r.extensions.has('EXT_color_buffer_float') || this.r.extensions.has('EXT_color_buffer_half_float');
    this.rtType = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const mk = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: this.rtType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.rt = mk({ depthBuffer: true, samples: this.q.msaa });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4); this.rt.depthTexture.type = THREE.UnsignedIntType;
    this.b1 = mk(); this.b1b = mk(); this.b2 = mk(); this.b2b = mk(); this.dofRT = mk();
    const f = this.fx;
    this.pBright = this.pass(BRIGHT_F, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uThr: { value: 1 } });
    this.pBlur = this.pass(BLUR_F, { tC: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.pDown = this.pass(DOWN_F, { tC: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.uDof = { value: new THREE.Vector4() }; this.uNF = { value: new THREE.Vector2() };
    this.pDof = this.pass(DOF_F, { tC: { value: this.rt.texture }, tD: { value: this.rt.depthTexture }, uPx: { value: new THREE.Vector2() }, uDof: this.uDof, uNF: this.uNF });
    const n = () => ({ value: 0 });
    this.pFinal = this.pass(FINAL_F, {
      tC: { value: this.rt.texture }, tB1: { value: this.b1.texture }, tB2: { value: this.b2.texture }, tDof: { value: this.dofRT.texture }, tD: { value: this.rt.depthTexture },
      uPx: { value: new THREE.Vector2() }, uNF: this.uNF, uDof: this.uDof,
      uTime: n(), uBloom: n(), uExposure: n(), uSat: n(), uContrast: n(), uVig: n(), uGrain: n(), uTape: n(), uSpeed: n(), uFlash: n(), uFade: n(), uDesat: n(), uHurt: n(), uCA: n(), uSharpen: n(), uFreeze: n(),
      uLift: { value: f.lift }, uGain: { value: f.gain }, uShadowTint: { value: f.tint }, uFlashCol: { value: f.flashCol }, uFadeCol: { value: f.fadeCol },
    });
  }
  resize(w, h, dpr = 1) {
    this.cw = w; this.ch = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale * this.dyn;
    const px = w * h * s * s;
    if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false);
    if (this.rt) {
      this.rt.setSize(W, H);
      const hw = W >> 1, hh = H >> 1;
      this.dofRT.setSize(hw, hh);
      this.b1.setSize(W >> 2, H >> 2); this.b1b.setSize(W >> 2, H >> 2);
      this.b2.setSize(W >> 3, H >> 3); this.b2b.setSize(W >> 3, H >> 3);
    }
  }
  // Keep the shadow frustum centred ahead of the camera, snapped to texels.
  followShadow(center) {
    if (!this.q.shadow) return;
    const d = U.uSunDir.value, e = this.shadowExt, tx = (2 * e) / this.q.shadow;
    const m = this._sm || (this._sm = new THREE.Matrix4()), inv = this._si || (this._si = new THREE.Matrix4()), p = this._sp || (this._sp = new THREE.Vector3());
    m.lookAt(d, new THREE.Vector3(), Math.abs(d.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
    inv.copy(m).invert();
    p.copy(center).applyMatrix4(inv);
    p.x = Math.round(p.x / tx) * tx; p.y = Math.round(p.y / tx) * tx;
    p.applyMatrix4(m);
    this.sun.target.position.copy(p);
    this.sun.position.copy(p).addScaledVector(d, 200);
    this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
  }
  blit(mat, target) { this.fsQuad.material = mat; this.r.setRenderTarget(target); this.r.render(this.fsScene, this.fsCam); }
  render(time) {
    const r = this.r;
    if (!this.rt) { U.uDirect.value = this.fx.exposure * (1 - this.fx.fade * 0.999) + 1e-4; r.setRenderTarget(null); r.render(this.scene, this.camera); return; }
    r.setRenderTarget(this.rt); r.render(this.scene, this.camera);
    this.post(time);
  }
  post(time) {
    const f = this.fx, W = this.w, H = this.h;
    this.uNF.value.set(this.camera.near, this.camera.far);
    const dofPx = f.dof * H / 720;
    this.uDof.value.set(f.focus, f.focusRange, f.focusFall, dofPx);
    if (dofPx > 0) { this.pDof.uniforms.uPx.value.set(1 / W, 1 / H); this.blit(this.pDof, this.dofRT); }
    this.pBright.uniforms.tC.value = this.rt.texture; this.pBright.uniforms.uPx.value.set(1 / W, 1 / H); this.pBright.uniforms.uThr.value = f.thr;
    this.blit(this.pBright, this.b1);
    const blur = (a, b, k = 1) => {
      this.pBlur.uniforms.tC.value = a.texture; this.pBlur.uniforms.uDir.value.set(k / a.width, 0); this.blit(this.pBlur, b);
      this.pBlur.uniforms.tC.value = b.texture; this.pBlur.uniforms.uDir.value.set(0, k / a.height); this.blit(this.pBlur, a);
    };
    blur(this.b1, this.b1b);
    this.pDown.uniforms.tC.value = this.b1.texture; this.pDown.uniforms.uPx.value.set(1 / this.b1.width, 1 / this.b1.height); this.blit(this.pDown, this.b2);
    blur(this.b2, this.b2b, 1.5); blur(this.b2, this.b2b, 2.5);
    const u = this.pFinal.uniforms;
    u.uPx.value.set(1 / W, 1 / H); u.uTime.value = time; u.uBloom.value = f.bloom; u.uExposure.value = f.exposure; u.uSat.value = f.sat; u.uContrast.value = f.contrast;
    u.uVig.value = f.vig; u.uGrain.value = f.grain; u.uTape.value = f.tape; u.uSpeed.value = f.speed; u.uFlash.value = f.flash; u.uFade.value = f.fade; u.uDesat.value = f.desat; u.uHurt.value = f.hurt; u.uCA.value = f.ca;
    this.blit(this.pFinal, null);
  }
}
