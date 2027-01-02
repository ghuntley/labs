// Follows the renderer's metered auto exposure on the GPU, so emissive effects keep their
// intended brightness in the same frame the meter moves.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';

const FS = /* glsl */`
uniform sampler2D tScene; uniform sampler2D tPrev; uniform sampler2D tA; uniform sampler2D tB;
uniform vec4 uM;   // log2 key, min ev, max ev, strength
uniform vec4 uS;   // mode (0 hold, 1 meter, 2 follow), blend, fixed exposure, base exposure
uniform vec4 uK;   // glow follow, fire follow, min, max
varying vec2 vUv;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  vec4 prev = texture2D(tPrev, vec2(0.5));
  float ev = prev.a;
  if (uS.x > 1.5) {
    vec4 a = texture2D(tA, vec2(0.5)), b = texture2D(tB, vec2(0.5));
    ev = a.r > 0.0 && b.r > 0.0 ? 0.5 * (a.g + b.g) : a.r > 0.0 ? a.g : b.g;
  } else if (uS.x > 0.5) {
    float s = 0.0, w = 0.0;
    for (int i = 0; i < 12; i++) for (int j = 0; j < 12; j++) {
      vec2 uv = (vec2(float(i), float(j)) + 0.5) / 12.0;
      vec3 c = texture2D(tScene, uv).rgb + texture2D(tScene, uv + vec2(0.02, 0.02)).rgb;
      vec2 q = (uv - vec2(0.5, 0.48)) * vec2(1.3, 1.6);
      float k = 0.15 + exp(-dot(q, q) * 5.0);
      s += log2(clamp(lum(max(c * 0.5, vec3(0.0))), 0.0005, 30.0)) * k; w += k;
    }
    float target = clamp((uM.x - s / w) * uM.w, uM.y, uM.z);
    ev = mix(ev, target, uS.y);
  }
  float total = exp2(ev) * uS.z;
  // uS.w is the exposure the CPU-side values were derived from
  float ratio = uS.w / max(total, 1e-3);
  gl_FragColor = vec4(clamp(pow(ratio, uK.x), uK.z, uK.w), clamp(pow(ratio, uK.y), uK.z, uK.w), total, ev);
}`;

// Shader text replacing `uniform float uExposure;`.
const DECL = `
uniform float uExposure; uniform sampler2D uExpTex; uniform float uExpOn;
uniform float uSceneExp;
vec4 fxExpK() { return uExpOn > 0.5 ? texture2D(uExpTex, vec2(0.5)) : vec4(1.0, 1.0, uSceneExp, 0.0); }
#define uExposure (uExposure * fxExpK().x)
`;

// Exposure actually applied to the frame (scene light -> display light). Needs `uniform float uExposure;` above.
export const SCENE_EXP_GLSL = `
#ifdef uExposure
float fxSceneExp() { return fxExpK().z; }
#else
float fxSceneExp() { return 1.0 / max(uExposure, 1e-3); }
#endif
`;

export class Exposure {
  constructor(ctx) {
    this.ctx = ctx; this.R = ctx.R; this.r = ctx.R.renderer;
    const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
    this.uniforms = { uExpTex: { value: blank }, uExpOn: { value: 0 }, uSceneExp: { value: 1 } };
    this.ok = !!(this.R.fxLight && this.r?.render && this.R.hdr !== false && ctx.detail >= 1);
    this.cpu = 0; this.frame = -1; this.snap = true; this.dt = 0; this.i = 0; this.readT = 0; this.busy = false;
    if (!this.ok) return;
    const mk = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.rt = [mk(), mk()];
    this.U = { tScene: { value: blank }, tPrev: { value: blank }, tA: { value: blank }, tB: { value: blank }, uM: { value: new THREE.Vector4() }, uS: { value: new THREE.Vector4() }, uK: { value: new THREE.Vector4() } };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FS, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
    this.quad.frustumCulled = false; this.cam = new THREE.Camera();
    this.buf = new Uint16Array(4);
    // An invisible marker drawn after opaque geometry and before every effect.
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    const mk2 = new THREE.ShaderMaterial({ transparent: true, colorWrite: false, depthWrite: false, depthTest: false, vertexShader: 'void main(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }' });
    const s = this.marker = new THREE.Mesh(g, mk2); s.frustumCulled = false; s.renderOrder = -1e8; s.name = 'fx:meter'; s.userData.fx = true; s.userData.noAO = true;
    let n = 0;
    s.onBeforeRender = (r, scene, cam) => { if (cam !== this.R.camera) return; const t = r.getRenderTarget(); if (!t || (t.scissorTest && t.scissor.z < 2)) return; ctx.grab.pass = ++n; this.run(r, cam); };
    ctx.group.add(s);
  }

  // Route a shader material's `uExposure` through the metered correction.
  bind(m) {
    if (!this.ok || !m?.uniforms?.uExposure || m.uniforms.uExpTex) return m;
    const re = /uniform\s+float\s+uExposure\s*;/;
    let hit = false;
    for (const k of ['vertexShader', 'fragmentShader']) if (re.test(m[k])) { m[k] = m[k].replace(re, DECL); hit = true; }
    if (hit) Object.assign(m.uniforms, this.uniforms);
    return m;
  }

  reset() { this.snap = true; this.cpu = 0; this.gen = (this.gen || 0) + 1; }

  params() {
    const R = this.R, st = R.sys?.state, L = R.look || {};
    const ev = st?.ev || L.ev || [0, 0];
    const key = st?.key ?? (L.key ?? 0.16) * Math.pow(Math.max(0.02, L.dimK ?? 1), 0.55);
    return { ev, key, adapt: st?.adapt ?? L.adapt ?? 0.8, fixed: Math.pow(2, (st?.exposure ?? L.exposure ?? 0) + (this.ctx.g?.post?.exposure || 0)) };
  }

  // Called from the first fx draw of each main pass.
  run(renderer, cam) {
    if (!this.ok || this.off) return;
    const ctx = this.ctx, G = ctx.grab, R = this.R, L = ctx.light;
    if (cam !== R.camera) return;
    const t = renderer.getRenderTarget(); if (!t || (t.scissorTest && t.scissor.z < 2)) return;
    if (G.pass === this.frame) return; this.frame = G.pass;
    const P = this.params(), post = R.sys?.post, base = R.fxLight?.sceneExposure;
    if (!(base > 0) || L.override?.exposure || (P.ev[0] === 0 && P.ev[1] === 0) || R.debug?.noexp || R.tune?.autoExposure === false || (post && !post.targets?.exp)) { this.uniforms.uExpOn.value = 0; this.cpu = 0; return; }
    const ext = post?.targets?.exp, U = this.U;
    let mode = 1, blend = 1;
    if (ext && ext.length && !post.snap) { mode = 2; U.tA.value = ext[0].texture; U.tB.value = (ext[1] || ext[0]).texture; }
    else {
      G.grab(renderer, cam, true, false);
      if (!G.uniforms.uGrab.value.z) { if (this.snap) { this.uniforms.uExpOn.value = 0; return; } mode = 0; }
      else { U.tScene.value = G.uniforms.uSceneColor.value; blend = this.snap || post?.snap ? 1 : 1 - Math.exp(-this.dt * 1.6); }
    }
    U.uM.value.set(Math.log2(Math.max(P.key, 1e-3)), P.ev[0], P.ev[1], P.adapt);
    U.uS.value.set(mode, blend, P.fixed, L.sceneExposure || base);
    U.uK.value.set(TUNE.glowExposureFollow, TUNE.fireExposureFollow, 0.2, 3);
    const src = this.rt[this.i], dst = this.rt[1 - this.i]; this.i = 1 - this.i;
    U.tPrev.value = src.texture;
    const ac = renderer.autoClear, sm = renderer.shadowMap.autoUpdate, info = renderer.info.render, calls = info.calls, tris = info.triangles;
    renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    try { renderer.setRenderTarget(dst); renderer.render(this.quad, this.cam); }
    catch (e) { this.off = true; this.uniforms.uExpOn.value = 0; console.warn('fx: exposure meter off', e); return; }
    finally { renderer.setRenderTarget(t); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sm; info.calls = calls; info.triangles = tris; }
    this.snap = false; this.dt = 0;
    this.uniforms.uExpTex.value = dst.texture; this.uniforms.uExpOn.value = 1;
  }

  // Occasional readback for the few values computed on the CPU.
  update(rdt) {
    if (!this.ok || this.off) return;
    this.dt += rdt; this.readT -= rdt;
    this.uniforms.uSceneExp.value = this.R.fxLight?.sceneExposure || 1;
    if (this.readT > 0 || this.busy || !this.uniforms.uExpOn.value) return;
    this.readT = 0.25; const gen = this.gen, rt = this.rt[this.i];
    const take = b => { const v = THREE.DataUtils.fromHalfFloat(b[2]); if (gen === this.gen && v > 0 && isFinite(v)) this.cpu = v; };
    try {
      if (this.R.capture || !this.r.readRenderTargetPixelsAsync) { this.r.readRenderTargetPixels(rt, 0, 0, 1, 1, this.buf); take(this.buf); }
      else { this.busy = true; this.r.readRenderTargetPixelsAsync(rt, 0, 0, 1, 1, new Uint16Array(4)).then(b => { this.busy = false; take(b); }, () => { this.busy = false; this.readT = 1e9; }); }
    } catch (e) { this.busy = false; this.readT = 1e9; }
  }
  dispose() { if (!this.ok) return; this.marker.removeFromParent(); this.marker.geometry.dispose(); this.marker.material.dispose(); this.rt.forEach(t => t.dispose()); this.quad.geometry.dispose(); this.quad.material.dispose(); }
}
