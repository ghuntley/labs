// Light spreading beneath skin, gathered in screen space after the scene is shaded and before frames are gathered.
// Materials ask for it with userData.scatter or by setting gfxScatter in their shader. See README.md.
import * as THREE from './three.js';
import { hook, SHARED, MARKS, markOf } from './hooks.js';
import { TUNE } from './tuning.js';

// Shared settings. `on` is set by the renderer; the rest may be changed by whoever makes the skin.
// pass(ctx): replaces the built-in spreading. ctx = { renderer, post, scene, depth, camera, width, height, rect, settings, exposure, phase }.
// It returns a target holding the whole picture, or null to leave the picture alone.
export const SCATTER = { on: false, strength: 1, radiusM: TUNE.scatterRadiusM, falloff: [1, 0.37, 0.3], weight: [0.8, 0.55, 0.4], keepAlbedo: 0.6, pass: null, active: false };

// Reading marks back.
export const MARK_PARS = `
float gfxStrandOf(float a){ return a > 1.5 && a < 3.5 ? clamp(a - 2.0, 0.0, 1.0) : 0.0; }
// strength, share of the colour that is diffuse, albedo
vec3 gfxScatterOf(float a){
  if (a < 7.5 || a > 2100.0) return vec3(0.0, 0.0, 1.0);
  float b = floor(log2(a) + 0.0004) - 3.0, s = exp2(b);
  float c = b * 1024.0 + floor((a / s - 8.0) * 128.0 + 0.5);
  float k = floor(c / 512.0), r = c - k * 512.0, q = floor(r / 16.0), l = (r - q * 16.0) / 15.0;
  return vec3(k / 15.0, q / 31.0, max(l * l, 0.02));
}
`;
export function packScatter(k, share, alb) {
  const c01 = v => Math.min(1, Math.max(0, v)), qk = Math.floor(c01(k) * 15 + 0.5); if (qk < 0.5) return 1;
  const c = qk * 512 + Math.floor(c01(share) * 31 + 0.5) * 16 + Math.floor(Math.sqrt(c01(alb)) * 15 + 0.5), b = Math.floor(c / 1024);
  return (8 + (c - b * 1024) / 128) * 2 ** b;
}
export function unpackScatter(a) {
  if (a < 7.5 || a > 2100) return [0, 0, 1];
  const b = Math.floor(Math.log2(a) + 0.0004) - 3, c = b * 1024 + Math.floor((a / 2 ** b - 8) * 128 + 0.5);
  const k = Math.floor(c / 512), r = c - k * 512, q = Math.floor(r / 16), l = (r - q * 16) / 15;
  return [k / 15, q / 31, Math.max(l * l, 0.02)];
}

// Share of the light that stays within distance r of where it entered, along one axis, for the
// normalised diffusion profile of Christensen and Burley (2015). d: the profile's scale.
export const diffused = (r, d) => 1 - 0.25 * Math.exp(-r / d) - 0.75 * Math.exp(-r / (3 * d));

// A separable kernel of n taps: [[offset -1..1, r, g, b], ...], each channel summing to 1.
// falloff: how far each channel travels, relative to the reach. weight: how much of each channel spreads at all.
export function kernel(n = 11, falloff = SCATTER.falloff, weight = SCATTER.weight) {
  const mid = (n - 1) >> 1, K = [];
  for (let i = 0; i < n; i++) { const o = (i - mid) / mid; K.push([Math.sign(o) * Math.pow(Math.abs(o), 1.6), 0, 0, 0]); }
  const edge = i => (i <= 0 ? 0 : i > mid ? 1 + (1 - K[n - 2][0]) / 2 : (K[mid + i - 1][0] + K[mid + i][0]) / 2);
  for (let c = 0; c < 3; c++) {
    const d = Math.max(0.02, falloff[c]) / 6, all = diffused(edge(mid + 1), d);
    for (let i = 0; i <= mid; i++) {
      const w = ((diffused(edge(i + 1), d) - diffused(edge(i), d)) / all) * weight[c];
      if (i === 0) K[mid][c + 1] = w + 1 - weight[c]; else K[mid - i][c + 1] = K[mid + i][c + 1] = w / 2;
    }
  }
  return K;
}

const HEAD = `varying vec2 vUv;
uniform highp sampler2D tScene; uniform highp sampler2D tDepth; uniform vec4 uK; // radius (m), pixels per metre at 1 m, strength, most pixels
uniform vec4 uZ; // near, far, share of albedo kept out of the blur, exposure
${MARK_PARS}
float linZ(ivec2 p){ float d = texelFetch(tDepth, p, 0).r; return uZ.x * uZ.y / (uZ.y - d * (uZ.y - uZ.x)); }
vec3 safeC(vec3 c){ uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u); return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.0) : clamp(c, 0.0, 64.0 / max(uZ.w, 0.05)); }
// What spreads: the diffuse part, with some of the albedo divided out so that freckles and pores stay sharp.
vec3 spread(vec3 c, vec3 m){ return c * m.y / mix(1.0, m.z, uZ.z); }
`;
const blur = n => HEAD + `
uniform vec4 uKer[${n}]; uniform vec2 uDir; uniform highp sampler2D tIn;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), lim = textureSize(tScene, 0) - 1;
  vec4 c0 = texelFetch(tScene, p, 0); vec3 m0 = gfxScatterOf(c0.a);
  if (m0.x <= 0.0) {
    #ifdef FIRST
    gl_FragColor = vec4(0.0); return;
    #else
    discard;
    #endif
  }
  vec3 col = safeC(c0.rgb);
  #ifdef FIRST
  vec3 d0 = spread(col, m0);
  #else
  vec3 d0 = texelFetch(tIn, p, 0).rgb;
  #endif
  float z0 = linZ(p);
  float px = min(uK.x * uK.y / z0, uK.w) * mix(0.45, 1.0, m0.x);
  vec3 acc = d0 * uKer[${(n - 1) >> 1}].yzw;
  for (int i = 0; i < ${n}; i++) {
    if (i == ${(n - 1) >> 1}) continue;
    ivec2 q = clamp(p + ivec2(floor(uDir * uKer[i].x * px + 0.5)), ivec2(0), lim);
    vec4 c = texelFetch(tScene, q, 0); vec3 m = gfxScatterOf(c.a);
    vec3 d = d0;
    if (m.x > 0.0) {
      #ifdef FIRST
      vec3 s = spread(safeC(c.rgb), m);
      #else
      vec3 s = texelFetch(tIn, q, 0).rgb;
      #endif
      // light does not cross a gap in depth
      float far = clamp(abs(linZ(q) - z0) / (uK.x * 1.5), 0.0, 1.0);
      d = mix(s, d0, max(far, 1.0 - smoothstep(0.0, 0.35, m.x)));
    }
    acc += d * uKer[i].yzw;
  }
  #ifdef FIRST
  gl_FragColor = vec4(acc, 1.0);
  #else
  float k = uK.z * smoothstep(0.0, 0.6, m0.x) * smoothstep(1.0, 3.0, px);
  vec3 back = (acc - d0) * mix(1.0, m0.z, uZ.z);
  gl_FragColor = vec4(max(col + back * k, 0.0), c0.a);
  #endif
}`;

const _s = new THREE.Sphere(), _v = new THREE.Vector3();
const keyOf = m => m.type + '|' + m.customProgramCacheKey() + (m.isShaderMaterial ? m.fragmentShader : '');

export class Scatter {
  constructor(post, q) {
    this.post = post; this.r = post.r; this.n = (q.scatter || 11) | 1; this.drawing = false; this.seen = []; this.asked = new WeakMap(); this.keys = new Set();
    this.U = { tScene: { value: null }, tDepth: { value: null }, tIn: { value: null }, uK: { value: new THREE.Vector4() }, uZ: { value: new THREE.Vector4() }, uDir: { value: new THREE.Vector2() },
      uKer: { value: Array.from({ length: this.n }, () => new THREE.Vector4()) } };
    this.sig = '';
    MARKS.scatter = true; SCATTER.on = true;
    hook({
      name: 'scatter', last: true,
      compile: (p, m) => { if (p.fragmentShader.includes('gl_FragColor.a = gfxMarkScatter')) { this.keys.add(keyOf(m)); this.asked.set(m, { yes: true, ver: m.version }); } },
      draw: (r, s, c, g, m, o) => { if (this.drawing && c === this.cam) this.note(g, m, o); },
    });
  }
  static off() { MARKS.scatter = false; SCATTER.on = false; SCATTER.active = false; hook({ name: 'scatter', last: true }); }

  note(g, m, o) {
    if (m.transparent) return;
    let e = this.asked.get(m), yes = e?.yes;
    if (!e || e.ver !== m.version) {
      // a program shared with another material was compiled for that one
      yes = markOf(m)?.scatter > 0 || (this.keys.size > 0 && this.keys.has(keyOf(m)));
      if (yes || this.r.properties.get(m).currentProgram) this.asked.set(m, { yes, ver: m.version });
    }
    if (yes) this.seen.push(o);
  }
  begin(cam) { this.cam = cam; this.seen.length = 0; this.drawing = SCATTER.strength > 0; SHARED.gfxS.value.x = this.drawing ? 1 : 0; }
  end() { this.drawing = false; SHARED.gfxS.value.x = 0; }
  free() { this.a?.dispose(); this.b?.dispose(); this.a = this.b = null; }

  // The part of the picture that holds scattering surfaces, in pixels, or null when none is near enough to matter.
  rect(cam, w, h) {
    const perM = cam.projectionMatrix.elements[5] * h * 0.5, R = SCATTER.radiusM;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, any = false;
    for (const o of this.seen) {
      const g = o.geometry; let S = o.boundingSphere || g.boundingSphere;
      if (!S) { g.computeBoundingSphere(); S = g.boundingSphere; }
      if (!S || g.isInstancedBufferGeometry || o.isInstancedMesh) return [0, 0, w, h];
      _s.copy(S).applyMatrix4(o.matrixWorld); _v.copy(_s.center).applyMatrix4(cam.matrixWorldInverse);
      const z = -_v.z, near = Math.max(cam.near, z - _s.radius);
      if ((R * perM) / near < TUNE.scatterMinPx) continue;
      any = true;
      if (z - _s.radius < cam.near * 2) return [0, 0, w, h];
      const e = cam.projectionMatrix.elements, pad = _s.radius * 1.3;
      const cx = ((_v.x * e[0]) / z - e[8]) * 0.5 + 0.5, cy = ((_v.y * e[5]) / z - e[9]) * 0.5 + 0.5;
      const rx = (pad * e[0] * 0.5) / near, ry = (pad * e[5] * 0.5) / near;
      x0 = Math.min(x0, (cx - rx) * w); x1 = Math.max(x1, (cx + rx) * w); y0 = Math.min(y0, (cy - ry) * h); y1 = Math.max(y1, (cy + ry) * h);
    }
    if (!any) return null;
    const m = TUNE.scatterMaxPx;
    x0 = Math.max(0, Math.floor(x0 - m)); y0 = Math.max(0, Math.floor(y0 - m)); x1 = Math.min(w, Math.ceil(x1 + m)); y1 = Math.min(h, Math.ceil(y1 + m));
    return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
  }

  // Returns the target to read the scene from.
  render(src, depth, cam, exposure, phase = 0) {
    SCATTER.active = false;
    if (!this.seen.length || !(SCATTER.strength > 0)) return src;
    const w = src.width, h = src.height, rect = this.rect(cam, w, h);
    this.seen.length = 0;
    if (!rect) return src;
    if (SCATTER.pass) {
      const out = SCATTER.pass({ renderer: this.r, post: this.post, scene: src, depth, camera: cam, width: w, height: h, rect, settings: SCATTER, exposure, phase });
      SCATTER.active = !!out; return out || src;
    }
    if (!this.a || this.a.width !== w || this.a.height !== h) {
      this.free();
      const mk = () => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); t.scissorTest = true; this.r.initRenderTarget(t); return t; };
      this.a = mk(); this.b = mk();
    }
    if (!this.first) { this.first = this.post.material(blur(this.n), this.U, { defines: { FIRST: '' } }); this.second = this.post.material(blur(this.n), this.U, { defines: {} }); }
    const sig = SCATTER.falloff.join() + '|' + SCATTER.weight.join();
    if (sig !== this.sig) { this.sig = sig; kernel(this.n, SCATTER.falloff, SCATTER.weight).forEach((k, i) => this.U.uKer.value[i].fromArray(k)); }
    const U = this.U, r = this.r;
    U.tScene.value = src.texture; U.tDepth.value = depth;
    U.uK.value.set(SCATTER.radiusM, cam.projectionMatrix.elements[5] * h * 0.5, Math.min(1, SCATTER.strength), TUNE.scatterMaxPx * Math.max(0.5, h / 1080));
    U.uZ.value.set(cam.near, cam.far, SCATTER.keepAlbedo, exposure);
    // everything outside the rectangle is the scene as it was
    const gl = r.getContext(), fa = r.properties.get(src).__webglFramebuffer, fb = r.properties.get(this.b).__webglFramebuffer;
    r.setRenderTarget(this.b); r.state.setScissorTest(false);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fa); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); r.state.setScissorTest(true);
    this.a.scissor.set(...rect); this.b.scissor.set(...rect);
    const ac = r.autoClear; r.autoClear = false;
    U.tIn.value = null; U.uDir.value.set(1, 0); this.post.pass(this.first, this.a);
    U.tIn.value = this.a.texture; U.uDir.value.set(0, 1); this.post.pass(this.second, this.b);
    r.autoClear = ac;
    SCATTER.active = true;
    return this.b;
  }
}
