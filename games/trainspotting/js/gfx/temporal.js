// Temporal antialiasing, per-object motion vectors, motion blur and metered exposure.
import * as THREE from './three.js';
import { G } from './materials.js';

const V = v => ({ value: v });
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

// ---------------------------------------------------------------- motion of things that move
const VEL_VS = `
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform mat4 uPrevModel, uCurVP, uPrevVP;
varying vec4 vCur, vPrev;
#ifdef CUT
varying vec2 vCut;
#endif
#ifdef USE_SKINNING
uniform highp sampler2D tPrevBones;
mat4 prevBone(float i){ int size = textureSize(tPrevBones, 0).x; int j = int(i) * 4; int x = j % size; int y = j / size;
  return mat4(texelFetch(tPrevBones, ivec2(x, y), 0), texelFetch(tPrevBones, ivec2(x + 1, y), 0), texelFetch(tPrevBones, ivec2(x + 2, y), 0), texelFetch(tPrevBones, ivec2(x + 3, y), 0)); }
#endif
vec3 pulled(vec3 p, vec3 o){
  if (uPull.w <= 0.0 || uPull.w == 1.0) return p;
  #ifdef USE_SKINNING
  return p + roomPull(o) - o;
  #else
  return roomPull(p);
  #endif
}
void main(){
  #ifdef CUT
  vCut = uv;
  #endif
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinbase_vertex>
  vec3 was = transformed;
  #ifdef USE_SKINNING
  { vec4 s = bindMatrix * vec4(transformed, 1.0);
    vec4 q = prevBone(skinIndex.x) * s * skinWeight.x + prevBone(skinIndex.y) * s * skinWeight.y + prevBone(skinIndex.z) * s * skinWeight.z + prevBone(skinIndex.w) * s * skinWeight.w;
    was = (bindMatrixInverse * q).xyz; }
  #endif
  #include <skinning_vertex>
  vec3 now = pulled((modelMatrix * vec4(transformed, 1.0)).xyz, modelMatrix[3].xyz);
  was = pulled((uPrevModel * vec4(was, 1.0)).xyz, uPrevModel[3].xyz);
  vCur = uCurVP * vec4(now, 1.0); vPrev = uPrevVP * vec4(was, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(now, 1.0);
}`;
const VEL_FS = `uniform sampler2D tDepth; uniform vec2 uPx; uniform float uNear, uFar; varying vec4 vCur, vPrev;
#ifdef CUT
uniform sampler2D tCut; uniform float uCut; varying vec2 vCut;
#endif
float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
void main(){
  float z = lin(gl_FragCoord.z), s = lin(texture2D(tDepth, gl_FragCoord.xy * uPx).x);
  if (z > s * 1.01 + 0.02) discard;
  #ifdef CUT
  if (texture2D(tCut, vCut).a < uCut) discard;
  #endif
  vec2 v = (vCur.xy / vCur.w - vPrev.xy / max(vPrev.w, 1e-4)) * 0.5;
  gl_FragColor = vec4(clamp(v, -0.5, 0.5), 1.0, 1.0);
}`;

export class Motion {
  constructor(base) {
    this.u = { tDepth: base.tDepth, uPx: base.uPx, uNear: base.uNear, uFar: base.uFar, uPrevModel: V(new THREE.Matrix4()), uCurVP: V(new THREE.Matrix4()), uPrevVP: V(new THREE.Matrix4()),
      tPrevBones: V(null), tCut: V(null), uCut: V(0.5), uPull: G.uPull, uPullB: G.uPullB };
    this.mat = new THREE.ShaderMaterial({ vertexShader: VEL_VS, fragmentShader: VEL_FS, uniforms: this.u, side: THREE.DoubleSide });
    this.cutMat = new THREE.ShaderMaterial({ vertexShader: VEL_VS, fragmentShader: VEL_FS, uniforms: this.u, side: THREE.DoubleSide, defines: { CUT: 1 } });
    this.seen = new WeakMap(); this.bones = new Map(); this.reach = 40; this.frame = 0; this.list = []; this.touched = [];
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    // one empty object carries the pass, so that the draws happen inside a proper render call
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    this.host = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); this.host.frustumCulled = false; this.scene.add(this.host);
    this.host.onAfterRender = (r, scene, cam) => {
      const u = this.u;
      for (const o of this.list) {
        const S = this.seen.get(o);
        u.uPrevModel.value.copy(S.m); if (S.B) u.tPrevBones.value = S.B.tex;
        const m = o.material, cut = m.alphaTest > 0 && m.map && !m.userData.noCut && o.geometry.attributes.uv;
        const mat = cut ? this.cutMat : this.mat; if (cut) { u.tCut.value = m.map; u.uCut.value = m.alphaTest; }
        mat.uniformsNeedUpdate = true;
        o.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld);
        r.renderBufferDirect(cam, scene, o.geometry, mat, o, null);
        S.m.copy(o.matrixWorld);
      }
    };
    this.frustum = new THREE.Frustum(); this.ball = new THREE.Sphere();
  }
  // Draws the motion of everything under `roots` that has moved since the last frame.
  render(r, roots, cam, target, reset) {
    this.frame++; const F = this.frame, list = this.list; list.length = 0; this.touched.length = 0;
    this.frustum.setFromProjectionMatrix(this.u.uCurVP.value);
    for (const root of roots) root.traverseVisible(o => {
      if (!o.isMesh || o.isInstancedMesh || o.userData.still) return;
      const m = o.material; if (!m || Array.isArray(m) || m.transparent || m.isShaderMaterial || m.visible === false || m.depthWrite === false) return;
      let S = this.seen.get(o);
      if (!S) { S = { m: o.matrixWorld.clone(), f: F }; this.seen.set(o, S); }
      const fresh = reset || S.f < F - 1;
      if (o.isSkinnedMesh) {
        const sk = o.skeleton; if (!sk?.boneTexture) { S.f = F; return; }
        const e = o.matrixWorld.elements, bs = o.boundingSphere || o.geometry.boundingSphere;
        this.ball.center.set(e[12], e[13] + 0.9, e[14]); this.ball.radius = Math.max(2.2, (bs?.radius || 0) * Math.hypot(e[0], e[1], e[2]));
        if (this.ball.center.distanceTo(cam.position) > this.reach || !this.frustum.intersectsSphere(this.ball)) return;
        let B = this.bones.get(sk);
        if (!B || B.data.length !== sk.boneMatrices.length) {
          B?.tex.dispose();
          const n = sk.boneTexture.image.width, data = new Float32Array(sk.boneMatrices);
          B = { data, tex: new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType), f: F, moved: false }; B.tex.needsUpdate = true; this.bones.set(sk, B);
        }
        if (B.f !== F) {
          if (reset || B.f < F - 1) { B.data.set(sk.boneMatrices); B.tex.needsUpdate = true; }
          this.touched.push([sk, B]); B.f = F;
        }
        if (fresh) S.m.copy(o.matrixWorld);
        S.f = F; S.B = B;
        if (!reset) list.push(o);
      } else {
        if (fresh) S.m.copy(o.matrixWorld);
        S.f = F;
        if (!S.m.equals(o.matrixWorld)) {
          const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
          if (this.frustum.intersectsSphere(this.ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld))) list.push(o); else S.m.copy(o.matrixWorld);
        }
      }
    });
    r.setRenderTarget(target); r.setClearColor(0x000000, 0);
    const ac = r.autoClear; r.autoClear = false; r.clear(true, true, false);
    if (list.length) r.render(this.scene, cam);
    r.autoClear = ac;
    for (const [sk, B] of this.touched) { B.data.set(sk.boneMatrices); B.tex.needsUpdate = true; }
    this.touched.length = 0; list.length = 0;
    if (F % 120 === 0) for (const [sk, B] of this.bones) if (B.f < F - 120) { B.tex.dispose(); this.bones.delete(sk); }
  }
  clear() { for (const B of this.bones.values()) B.tex.dispose(); this.bones.clear(); }
}

// ---------------------------------------------------------------- resolving frames
const REPROJECT = `uniform sampler2D tVel; uniform mat4 uReproj; uniform float uHasVel;
// How far this pixel travelled since the last frame, in uv.
vec2 motionAt(vec2 uv, float d){
  if (uHasVel > 0.5) { vec4 v = texture2D(tVel, uv); if (v.b > 0.5) return v.xy; }
  vec4 p = uReproj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return uv - (p.xy / p.w * 0.5 + 0.5); }
`;

export const taaShader = HEAD => HEAD + REPROJECT + `#define saturate_(x) clamp(x, 0.0, 1.0)
uniform sampler2D tHist; uniform vec2 uJit; uniform float uBlend, uReset, uStill;
vec3 tm(vec3 c){ return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3); }
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 rgb(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
// Catmull-Rom in five taps keeps the history sharp.
vec3 hist(vec2 uv){
  vec2 size = 1.0 / uPx, p = uv * size, c = floor(p - 0.5) + 0.5, f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, t0 = (c - 1.0) * uPx, t3 = (c + 2.0) * uPx, t12 = (c + w2 / w12) * uPx;
  vec3 r = texture2D(tHist, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y) + texture2D(tHist, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y) + texture2D(tHist, t12).rgb * (w12.x * w12.y)
    + texture2D(tHist, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y) + texture2D(tHist, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
  return max(r / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0); }
void main(){
  vec3 m1 = vec3(0.0), m2 = vec3(0.0), acc = vec3(0.0), c0 = vec3(0.0); float ws = 0.0, dmin = 1.0; vec2 near = vUv;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), uv = vUv + o * uPx;
    vec3 c = ycc(tm(clamp(texture2D(tCol, uv).rgb, 0.0, 60.0)));
    m1 += c; m2 += c * c; if (x == 0 && y == 0) c0 = c;
    vec2 d = o - uJit; float w = exp(-2.29 * dot(d, d)); acc += c * w; ws += w;
    float z = texture2D(tDepth, uv).x; if (z < dmin) { dmin = z; near = uv; }
  }
  vec3 cur = acc / ws;
  if (uReset > 0.5) { gl_FragColor = vec4(itm(max(rgb(cur), 0.0)), 1.0); return; }
  vec2 vel = uStill > 0.5 ? vec2(0.0) : motionAt(near, dmin);
  vec2 huv = vUv - vel;
  if (huv.x < 0.0 || huv.y < 0.0 || huv.x > 1.0 || huv.y > 1.0) { gl_FragColor = vec4(itm(max(rgb(cur), 0.0)), 1.0); return; }
  float speed = length(vel / uPx);
  vec3 h = ycc(tm(speed < 0.01 ? texture2D(tHist, huv).rgb : hist(huv)));
  vec3 mean = m1 / 9.0, sd = sqrt(max(m2 / 9.0 - mean * mean, 0.0));
  float g = mix(1.6, 0.9, saturate_(speed / 12.0));
  if (uStill < 0.5) {
    vec3 ext = sd * g + 0.002, dv = h - mean, a = abs(dv / ext); float k = max(a.x, max(a.y, a.z));
    if (k > 1.0) h = mean + dv / k;
  }
  float blend = uStill > 0.5 ? uBlend : mix(uBlend, 0.2, saturate_(speed / 30.0));
  gl_FragColor = vec4(itm(max(rgb(mix(h, cur, blend)), 0.0)), 1.0);
}`;

// The fastest motion in each tile, so that blur reaches past silhouettes.
export const tileShader = HEAD => HEAD + REPROJECT + `uniform vec2 uTile;
void main(){ vec2 best = vec2(0.0); float bl = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 uv = vUv + (vec2(float(x), float(y)) - 1.5) * 0.25 * uTile;
    vec2 v = motionAt(uv, texture2D(tDepth, uv).x); float l = dot(v, v); if (l > bl) { bl = l; best = v; } }
  gl_FragColor = vec4(best, 0.0, 1.0); }`;
export const blurShader = (HEAD, N) => HEAD + REPROJECT + `uniform sampler2D tTile; uniform float uShutter, uMaxV, uFrame;
void main(){
  vec3 c = texture2D(tCol, vUv).rgb;
  vec2 tv = texture2D(tTile, vUv).xy * uShutter; float tl = length(tv / uPx);
  if (tl < 0.75) { gl_FragColor = vec4(c, 1.0); return; }
  float d0 = texture2D(tDepth, vUv).x, z0 = lin(d0);
  vec2 v0 = motionAt(vUv, d0) * uShutter;
  float k = min(1.0, uMaxV / max(length(tv), 1e-5)); tv *= k; v0 *= min(1.0, uMaxV / max(length(v0), 1e-5));
  float l0 = length(v0 / uPx); tl *= k;
  float j = ign(gl_FragCoord.xy + uFrame * 5.588) - 0.5;
  vec3 acc = c; float ws = 1.0;
  for (int i = 0; i < ${N}; i++) {
    float t = (float(i) + 0.5 + j) / ${N}.0 - 0.5;
    vec2 uv = vUv + tv * t; float d = texture2D(tDepth, uv).x, z = lin(d);
    float l = min(length(motionAt(uv, d) * uShutter / uPx), tl), dist = abs(t) * tl;
    float front = clamp(1.0 - (z - z0) / (0.05 * z0 + 0.02), 0.0, 1.0), back = clamp(1.0 - (z0 - z) / (0.05 * z0 + 0.02), 0.0, 1.0);
    float w = front * step(dist, l * 0.5 + 0.5) + back * step(dist, l0 * 0.5 + 0.5);
    w = min(w, 1.0);
    acc += texture2D(tCol, uv).rgb * w; ws += w;
  }
  gl_FragColor = vec4(acc / ws, 1.0);
}`;

// ---------------------------------------------------------------- exposure
// Meters the frame: the mean of log luminance, weighted to the middle and to the subject.
export const METER = `varying vec2 vUv; uniform sampler2D tCol; uniform vec3 uSubj;
void main(){ float s = 0.0, ws = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec2 uv = vUv + (vec2(float(x), float(y)) - 1.5) / 128.0;
    vec3 c = texture2D(tCol, uv).rgb; float l = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-4, 8.0);
    s += log2(l); ws += 1.0; }
  vec2 q = vUv - 0.5; float w = 0.35 + exp(-dot(q, q) * 6.0);
  if (uSubj.z > 0.0) { vec2 e = (vUv - uSubj.xy) * vec2(1.6, 1.0); w += uSubj.z * exp(-dot(e, e) * 30.0); }
  gl_FragColor = vec4(s / ws * w, w, 0.0, 1.0); }`;
// uMeter: target log2 luminance, strength, lowest and highest correction in stops.
export const ADAPT = `varying vec2 vUv; uniform sampler2D tCol, tPrev; uniform vec4 uMeter; uniform vec2 uRate;
void main(){ vec2 a = vec2(0.0);
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) a += texture2D(tCol, (vec2(float(x), float(y)) + 0.5) / 8.0).xy;
  float avg = a.x / max(a.y, 1e-4);
  float want = clamp((uMeter.x - avg) * uMeter.y, uMeter.z, uMeter.w);
  float was = texture2D(tPrev, vec2(0.5)).x;
  float k = want < was ? uRate.x : uRate.y;
  float now = mix(was, want, k);
  gl_FragColor = vec4(now, avg, 0.0, 1.0); }`;

export class Temporal {
  constructor(post, HEAD, mk) {
    this.p = post; const b = post.base;
    this.motion = new Motion(b); this.motion.reach = post.q.motionReach || 40;
    this.shared = { tVel: V(null), uReproj: V(new THREE.Matrix4()), uHasVel: V(1) };
    this.taa = mk(taaShader(HEAD), { ...b, ...this.shared, tCol: V(null), tHist: V(null), uJit: V(new THREE.Vector2()), uBlend: V(0.1), uReset: V(1), uStill: V(0) });
    this.n = post.q.blur || 0;
    if (this.n) {
      this.tile = mk(tileShader(HEAD), { ...b, ...this.shared, uTile: V(new THREE.Vector2()) });
      this.blur = mk(blurShader(HEAD, this.n), { ...b, ...this.shared, tCol: V(null), tTile: V(null), uShutter: V(0.5), uMaxV: V(0.018), uFrame: G.uFrame });
    }
    this.vp = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.pos = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.d2 = new THREE.Vector3();
    this.i = 0; this.reset = true; this.still = -1; this.amount = 1;
  }
  setSize(w, h) {
    const p = this.p;
    this.vel = p.rt(w, h, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.src = p.rt(w, h); this.a = p.rt(w, h); this.b = p.rt(w, h);
    if (this.n) { this.tiles = p.rt(Math.ceil(w / 16), Math.ceil(h / 16)); this.out = p.rt(w, h); this.tile.uniforms.uTile.value.set(1 / this.tiles.width, 1 / this.tiles.height); }
    this.shared.tVel.value = this.vel.texture; this.reset = true;
  }
  // Shifts the projection by a fraction of a pixel. Returns whether this frame follows a cut.
  begin(cam) {
    cam.updateMatrixWorld();
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    cam.getWorldDirection(this.d2);
    if (this.d2.dot(this.dir) < 0.8 || cam.position.distanceTo(this.pos) > 4) this.reset = true;
    this.cut = this.reset; this.pos.copy(cam.position); this.dir.copy(this.d2);
    if (this.reset) { this.prev.copy(this.vp); this.i = 0; }
    this.shared.uReproj.value.multiplyMatrices(this.prev, this.inv.copy(this.vp).invert());
    this.motion.u.uCurVP.value.copy(this.vp); this.motion.u.uPrevVP.value.copy(this.prev);
    const [jx, jy] = JITTER[this.i % 16], e = cam.projectionMatrix.elements;
    this.e8 = e[8]; this.e9 = e[9];
    e[8] += jx * 2 / this.p.w; e[9] += jy * 2 / this.p.h;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    // adding to e[8] moves the image toward -x, so the sample sits at +jx from the pixel centre
    this.taa.uniforms.uJit.value.set(jx, jy);
    G.uFrame.value = (this.i % 64) + 1;
    return this.cut;
  }
  unjitter(cam) { const e = cam.projectionMatrix.elements; e[8] = this.e8; e[9] = this.e9; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
  // Resolves this.src into a steady image and returns the target holding it.
  resolve(cam, roots, dt, shutter) {
    const p = this.p, r = p.r, still = this.still > 0;
    const cc = r.getClearColor(this.cc ||= new THREE.Color()), ca = r.getClearAlpha();
    this.motion.render(r, still ? [] : roots, cam, this.vel, this.reset);
    r.setClearColor(cc, ca);
    const u = this.taa.uniforms;
    u.tCol.value = this.src.texture; u.tHist.value = this.a.texture; u.uReset.value = this.reset ? 1 : 0; u.uStill.value = still ? 1 : 0;
    u.uBlend.value = still ? 1 / (this.still + 1) : 0.1;
    p.pass(this.taa, this.b); [this.a, this.b] = [this.b, this.a];
    let out = this.a;
    if (this.n && shutter > 0 && !this.reset && this.still < 0) {
      p.pass(this.tile, this.tiles);
      const B = this.blur.uniforms; B.tCol.value = this.a.texture; B.tTile.value = this.tiles.texture;
      B.uShutter.value = shutter * Math.min(2, (1 / 60) / Math.max(dt, 1 / 240));
      p.pass(this.blur, this.out); out = this.out;
    }
    this.prev.copy(this.vp); this.reset = false; this.i++;
    return out;
  }
}
