// Temporal antialiasing: a jittered projection, motion of the camera, of moving objects and of skinned
// bodies, history rejection, sharpening and a little motion blur.
import * as THREE from '../vendor/three.module.min.js';
import { GFX_TUNE } from './tiers.js';

const u = value => ({ value });

// Halton sequence in -0.5..0.5 pixels.
export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
export const JITTER = (() => {
  const J = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2), halton(i + 1, 3)]);
  const m = [0, 1].map(k => J.reduce((s, j) => s + j[k], 0) / J.length);
  return J.map(j => [j[0] - m[0], j[1] - m[1]]);
})();

// ------------------------------------------------------------------ motion of objects
const VEL_VERT = /* glsl */`
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform mat4 uPrevM, uVP, uPrevVP;
uniform highp sampler2D tPrevBones;
varying vec4 vCur, vPrev; varying float vZ;
#ifdef USE_SKINNING
mat4 prevBone(float i){
  int size = textureSize(tPrevBones, 0).x, j = int(i) * 4, x = j % size, y = j / size;
  return mat4(texelFetch(tPrevBones, ivec2(x, y), 0), texelFetch(tPrevBones, ivec2(x + 1, y), 0), texelFetch(tPrevBones, ivec2(x + 2, y), 0), texelFetch(tPrevBones, ivec2(x + 3, y), 0));
}
#endif
void main(){
  #include <begin_vertex>
  #include <morphtarget_vertex>
  vec4 was = vec4(transformed, 1.);
  #include <skinbase_vertex>
  #ifdef USE_SKINNING
  vec4 b0 = bindMatrix * was;
  was = bindMatrixInverse * (prevBone(skinIndex.x) * b0 * skinWeight.x + prevBone(skinIndex.y) * b0 * skinWeight.y + prevBone(skinIndex.z) * b0 * skinWeight.z + prevBone(skinIndex.w) * b0 * skinWeight.w);
  #endif
  #include <skinning_vertex>
  vec4 now = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
  now = instanceMatrix * now; was = instanceMatrix * was;
  #endif
  vec4 mv = modelViewMatrix * now;
  vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
  vCur = uVP * (modelMatrix * now);
  vPrev = uPrevVP * (uPrevM * was);
}`;
const VEL_FRAG = /* glsl */`
uniform highp sampler2D tDepth; uniform vec4 uNF; uniform vec4 uK; // reactivity, tolerance (m), tolerance (share), mode
varying vec4 vCur, vPrev; varying float vZ;
void main(){
  float z = texelFetch(tDepth, ivec2(gl_FragCoord.xy), 0).x * 2. - 1.;
  float scene = 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x));
  float tol = uK.y + scene * uK.z;
  if (vZ > scene + tol) discard;
  if (uK.w > .5) { gl_FragColor = vec4(0., 0., uK.x, 0.); return; }
  // only the surface that was drawn speaks for this pixel
  if (vZ < scene - tol * 2.) discard;
  vec2 v = (vCur.xy / vCur.w - vPrev.xy / max(vPrev.w, 1e-4)) * .5;
  gl_FragColor = vec4(clamp(v, -1., 1.), uK.x, clamp(vPrev.w, 1e-3, 6e4));
}`;

const differs = (a, b) => { for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > 1e-6) return true; return false; };
const MOVES = /transformed(\.[xyzw]+)?\s*[-+*/]?=|gl_Position\s*=|mvPosition(\.[xyzw]+)?\s*[-+*/]?=/;

// Records what the main pass draws and redraws whatever moved since the last frame.
export class Motion {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.scene = scene; this.cam = camera;
    this.seen = new WeakMap(); this.bones = new WeakMap(); this.kinds = new WeakMap(); this.skels = new Set(); this.kept = new Set();
    this.list = []; this.marks = []; this.frame = 0; this.on = false; this.count = 0; this.limit = 160;
    this.U = { uPrevM: u(new THREE.Matrix4()), uVP: u(new THREE.Matrix4()), uPrevVP: u(new THREE.Matrix4()), tPrevBones: u(null), tDepth: u(null), uNF: u(new THREE.Vector4()), uK: u(new THREE.Vector4()) };
    const base = { vertexShader: VEL_VERT, fragmentShader: VEL_FRAG, uniforms: this.U, side: THREE.DoubleSide, toneMapped: false };
    this.mat = new THREE.ShaderMaterial({ ...base, blending: THREE.NoBlending });
    // marks only raise the reactivity channel
    this.mark = new THREE.ShaderMaterial({ ...base, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    const draw = this.draw = renderer.renderBufferDirect;
    renderer.renderBufferDirect = this.hook = (cam, sc, geo, mat, obj, group) => {
      draw.call(renderer, cam, sc, geo, mat, obj, group);
      if (this.on && cam === camera) this.note(geo, mat, obj, group);
    };
    const after = this.after = scene.onAfterRender;
    scene.onAfterRender = this.hookAfter = (r, sc, cam, ...rest) => { after.call(scene, r, sc, cam, ...rest); if (this.on && cam === camera) { this.on = false; this.flush(); } };
  }

  // What a material is to the motion pass: 0 plain, 1 cut out, 2 moved by its own shader, 3 ignored.
  kind(mat, obj) {
    let k = this.kinds.get(mat);
    if (k !== undefined) return k;
    const d = mat.userData || {}, st = mat.s2, g = obj.userData?.gfx;
    if (d.gfx || d.static || mat.colorWrite === false || (g && g !== true)) k = 3;
    else if (d.cast) k = mat.defines && 'CAST_CARD' in mat.defines ? 1 : 0;
    else {
      const own = st ? st.prev : mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ? mat.onBeforeCompile : null;
      const moved = !!(st?.f.vbegin && MOVES.test(st.f.vbegin)) || !!st?.f.vworld || (!!own && MOVES.test(String(own)));
      k = mat.isShaderMaterial ? 3 : moved ? 2 : mat.alphaTest > 0 || mat.alphaHash || mat.alphaToCoverage ? 1 : 0;
    }
    this.kinds.set(mat, k);
    return k;
  }

  note(geo, mat, obj, group) {
    if (!obj.isMesh || obj.isBatchedMesh || obj.userData.fur || mat.visible === false) return;
    if (mat.transparent || !mat.depthWrite) {
      // glows and veils drawn into the scene have no motion of their own
      const react = mat.userData?.reactive ?? obj.userData?.reactive;
      if (react !== undefined ? react > 0 : mat.transparent && !mat.depthWrite && !obj.userData.gfx && !mat.userData?.gfx && !mat.s2?.f.glass && (mat.isShaderMaterial || mat.blending !== THREE.NormalBlending)) {
        if (this.marks.length < 96 && !geo.isInstancedBufferGeometry && !obj.isInstancedMesh && !obj.isSkinnedMesh && (react !== undefined || this.small(geo, obj))) this.marks.push(obj, geo, group, react ?? 0.5);
      }
      return;
    }
    const k = this.kind(mat, obj); if (k === 3) return;
    const e = obj.matrixWorld.elements;
    let s = this.seen.get(obj);
    if (!s) { s = { m: Float64Array.from(e), p: Float64Array.from(e), f: this.frame, moved: false, iv: obj.instanceMatrix?.version, gv: geo.attributes.position?.version }; this.seen.set(obj, s); if (obj.isSkinnedMesh) this.skel(obj.skeleton); return; }
    if (s.f !== this.frame) {
      const fresh = s.f !== this.frame - 1;
      s.moved = !fresh && differs(s.m, e);
      s.p.set(s.moved ? s.m : e); if (s.moved || fresh) s.m.set(e);
      s.f = this.frame; s.react = 0;
      if (s.moved) { const j = Math.hypot(e[12] - s.p[12], e[13] - s.p[13], e[14] - s.p[14]); if (j > GFX_TUNE.taaJumpM) { s.moved = false; s.p.set(e); s.react = 1; } }
      const iv = obj.instanceMatrix?.version, gv = geo.attributes.position?.version;
      if (!fresh && !obj.isSkinnedMesh && (iv !== s.iv || gv !== s.gv)) s.react = Math.max(s.react, obj.userData.gfx ? 0.8 : 0.4);
      s.iv = iv; s.gv = gv;
    }
    let moving = s.moved;
    if (obj.isSkinnedMesh && obj.skeleton) { const b = this.skel(obj.skeleton); if (b.moved) moving = true; }
    if (this.list.length > this.limit * 6) return;
    // things that follow the lens (backdrops, domes) stand still in the world as far as the eye can tell
    if (moving && !obj.isSkinnedMesh && obj.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    if (k === 2) { if (moving || s.react) this.marks.push(obj, geo, group, 0.5); return; }
    const react = Math.max(s.react, mat.userData?.reactive || 0, k === 1 ? 0.15 : 0);
    if (moving) this.list.push(obj, geo, group, react, k, s);
    else if ((s.react || mat.userData?.reactive) && this.marks.length < 160) this.marks.push(obj, geo, group, react);
  }
  small(geo, obj) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const r = geo.boundingSphere.radius * obj.matrixWorld.getMaxScaleOnAxis();
    return r > 0 && r < 12;
  }
  skel(sk) {
    let b = this.bones.get(sk);
    if (!sk.boneTexture) sk.computeBoneTexture();
    const n = sk.boneTexture.image.width;
    if (!b || b.n !== n) {
      if (b) { b.tex.dispose(); this.kept.delete(b); }
      const data = new Float32Array(sk.boneMatrices);
      const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
      b = { n, tex, data, f: this.frame, moved: false, sk }; this.bones.set(sk, b); this.kept.add(b);
    }
    if (b.f !== this.frame) {
      const cur = sk.boneMatrices, old = b.data; let moved = false;
      if (b.f === this.frame - 1) for (let i = 0; i < cur.length; i++) if (Math.abs(cur[i] - old[i]) > 2e-5) { moved = true; break; }
      if (!moved && b.f !== this.frame - 1) { old.set(cur); b.tex.needsUpdate = true; }
      b.moved = moved; b.f = this.frame;
    }
    this.skels.add(b);
    return b;
  }

  begin(target, depth, vp, prevVP) {
    this.target = target; this.frame++; this.list.length = 0; this.marks.length = 0; this.skels.clear();
    this.U.tDepth.value = depth; this.U.uVP.value.copy(vp); this.U.uPrevVP.value.copy(prevVP); this.U.uNF.value.set(this.cam.near, this.cam.far, 0, 0);
    this.on = true;
  }
  flush() {
    const r = this.r, L = this.list, M = this.marks, U = this.U;
    this.count = L.length / 6;
    const keep = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    r.setRenderTarget(this.target); r.setClearColor(0, 0); r.clear(); r.setClearColor(0, 1);
    for (let i = 0; i < L.length; i += 6) {
      const obj = L[i], k = L[i + 4], s = L[i + 5], sk = obj.isSkinnedMesh && obj.skeleton;
      U.uPrevM.value.fromArray(s.p);
      if (sk) U.tPrevBones.value = this.bones.get(sk).tex;
      // fur shells stand off the body beneath them
      U.uK.value.set(L[i + 3], sk ? 0.06 : k === 1 ? 0.05 : 0.02, sk ? 0.02 : 0.01, 0);
      this.mat.uniformsNeedUpdate = true;
      this.draw.call(r, this.cam, this.scene, L[i + 1], this.mat, obj, L[i + 2]);
    }
    for (let i = 0; i < M.length; i += 4) {
      const obj = M[i], sk = obj.isSkinnedMesh && obj.skeleton;
      if (sk) U.tPrevBones.value = this.bones.get(sk)?.tex || sk.boneTexture;
      U.uK.value.set(M[i + 3], 0.1, 0.03, 1); this.mark.uniformsNeedUpdate = true;
      this.draw.call(r, this.cam, this.scene, M[i + 1], this.mark, obj, M[i + 2]);
    }
    for (const b of this.skels) if (b.moved) { b.data.set(b.sk.boneMatrices); b.tex.needsUpdate = true; }
    L.length = 0; M.length = 0; this.skels.clear();
    if (this.frame % 120 === 0) for (const b of this.kept) if (this.frame - b.f > 240) { b.tex.dispose(); this.kept.delete(b); this.bones.delete(b.sk); }
    r.setRenderTarget(keep); r.autoClear = ac;
  }
  // Forgets the past, so nothing counts as moving on the next frame.
  reset() { this.frame += 2; this.count = 0; }
  dispose() {
    if (this.r.renderBufferDirect === this.hook) this.r.renderBufferDirect = this.draw;
    if (this.scene.onAfterRender === this.hookAfter) this.scene.onAfterRender = this.after;
    for (const b of this.kept) b.tex.dispose();
    this.mat.dispose(); this.mark.dispose();
  }
}

// ------------------------------------------------------------------ resolve
// Motion of the scene under a pixel, in uv units from the last frame to this one.
export const REPROJECT = /* glsl */`
uniform highp sampler2D tVel; uniform mat4 uReproj; uniform vec2 uJit;
// Returns motion and, in z, the depth the point had a frame ago.
vec3 camMotion(vec2 uv, float z){
  vec3 p = vdir(uv) * z;
  vec4 q = uReproj * vec4(p, 1.);
  vec2 was = q.xy / max(q.w, 1e-4) * .5 + .5;
  return vec3(uv - uJit - was, q.w);
}
vec4 motionAt(ivec2 t, vec2 uv, float z){
  vec4 v = texelFetch(tVel, t, 0);
  if (v.a > 0.) return v;
  vec3 c = camMotion(uv, min(z, 5000.));
  return vec4(c.xy, v.b, -c.z);
}`;

export const RESOLVE = (depth) => depth + REPROJECT + /* glsl */`
uniform sampler2D tSrc, tHist; uniform vec2 uSize; uniform vec4 uT; // weight of this frame, 1 = no history, 1 = still, exposure
uniform float uGamma, uHeld;
vec3 squash(vec3 c){ c *= uT.w; return c / (1. + max(c.r, max(c.g, c.b))); }
vec3 unsquash(vec3 c){ c = clamp(c, 0., .995); return c / (1. - max(c.r, max(c.g, c.b))) / uT.w; }
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
vec3 rgb(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 cur(ivec2 t){ return ycc(squash(safe(texelFetch(tSrc, clamp(t, ivec2(0), ivec2(uSize) - 1), 0).rgb))); }
// Catmull-Rom in five taps keeps the history crisp.
vec3 history(vec2 uv){
  vec2 p = uv * uSize, c = floor(p - .5) + .5, f = p - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2, t0 = (c - 1.) / uSize, t3 = (c + 2.) / uSize, t12 = (c + w2 / w12) / uSize;
  vec3 s = textureLod(tHist, vec2(t12.x, t0.y), 0.).rgb * w12.x * w0.y + textureLod(tHist, vec2(t0.x, t12.y), 0.).rgb * w0.x * w12.y
    + textureLod(tHist, t12, 0.).rgb * w12.x * w12.y + textureLod(tHist, vec2(t3.x, t12.y), 0.).rgb * w3.x * w12.y + textureLod(tHist, vec2(t12.x, t3.y), 0.).rgb * w12.x * w3.y;
  return max(s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.);
}
vec3 clipBox(vec3 lo, vec3 hi, vec3 h){
  vec3 c = .5 * (hi + lo), e = .5 * (hi - lo) + 1e-4, v = h - c, a = abs(v / e);
  float m = max(a.x, max(a.y, a.z));
  return m > 1. ? c + v / m : h;
}
void main(){
  ivec2 t = ivec2(gl_FragCoord.xy), top = ivec2(uSize) - 1;
  float d0 = texelFetch(tDepth, t, 0).x, z0 = linZ(d0), zs = min(z0, 60000.);
  vec3 c0 = cur(t);
  if (uT.y > .5) { gl_FragColor = vec4(safe(texelFetch(tSrc, t, 0).rgb), zs); return; }
  if (uT.z > .5) {
    // a still: every jittered frame counts the same
    vec3 h = squash(safe(texelFetch(tHist, t, 0).rgb));
    gl_FragColor = vec4(unsquash(mix(h, rgb(c0), uT.x)), zs); return;
  }
  // the nearest surface around decides the motion, so edges travel with what is in front
  ivec2 nt = t; float dn = d0, df = d0;
  for (int i = 0; i < 4; i++) {
    ivec2 o = clamp(t + ivec2((i & 1) * 2 - 1, (i >> 1) * 2 - 1), ivec2(0), top);
    float d = texelFetch(tDepth, o, 0).x;
    if (d < dn) { dn = d; nt = o; } df = max(df, d);
  }
  float zn = linZ(dn), zf = linZ(df);
  vec4 mo = motionAt(nt, (vec2(nt) + .5) / uSize, zn);
  vec2 vel = uHeld > .5 ? vec2(0.) : mo.xy, huv = vUv - vel;
  float react = max(mo.b, texelFetch(tVel, t, 0).b);
  float px = length(vel * uSize);

  vec3 m1 = c0, m2 = c0 * c0, lo = c0, hi = c0;
  for (int i = 0; i < 9; i++) {
    if (i == 4) continue;
    vec3 c = cur(t + ivec2(i % 3 - 1, i / 3 - 1));
    m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c);
  }
  m1 /= 9.; vec3 sd = sqrt(max(m2 / 9. - m1 * m1, 0.));

  bool inside = huv.x > 0. && huv.y > 0. && huv.x < 1. && huv.y < 1.;
  float w = uT.x;
  if (!inside) { gl_FragColor = vec4(unsquash(rgb(c0)), zs); return; }
  vec3 h = ycc(squash(safe(px < .01 ? texelFetch(tHist, t, 0).rgb : history(huv))));

  // something uncovered: what stood here before was nearer
  float speed = sat(px / 40.);
  float hz = textureLod(tHist, huv, 0.).a, expect = abs(mo.a);
  bool edge = zf - zn > zn * .04 + .05;
  float gone = (!edge && expect < 4000.) ? smoothstep(.06, .2, (expect - hz) / max(expect, .1) - .02) : 0.;
  // a still camera only uncovers what something else moved off
  if (px < .5 && mo.a < 0.) gone *= smoothstep(.15, .4, (expect - hz) / max(expect, .1));

  float g = mix(uGamma, .75, max(speed, react));
  vec3 blo = max(lo, m1 - sd * g), bhi = min(hi, m1 + sd * g);
  // holding still, thin things that flicker in and out may keep a little more
  if (px < .3 && react < .1) { blo = min(blo, m1 - sd * g * 1.3); bhi = max(bhi, m1 + sd * g * 1.3); }
  vec3 hc = clipBox(blo, bhi, h);
  float off = abs(hc.x - h.x) / max(max(hc.x, h.x), .05);
  // resampling between pixels softens; lean on the new frame a little there
  vec2 ph = abs(fract(vel * uSize)); ph = max(ph, 1. - ph);
  float sub = px > .01 ? (1. - ph.x * ph.y) / .75 : 0.;
  w += sub * .04 + speed * .1;
  w = max(w, react * .6);
  w = mix(w, 1., gone);
  w = clamp(w + off * .15, 0., 1.);
  gl_FragColor = vec4(unsquash(rgb(mix(hc, c0, w))), zs);
}`;

// Lays the effects layer over the resolved frame and smears fast motion.
export const LAYER = (depth, taps) => depth + REPROJECT + /* glsl */`
uniform sampler2D tSrc, tLayer; uniform vec2 uSize; uniform vec4 uB; // shutter, longest smear (uv), camera share, layer on
vec2 smear(ivec2 t, vec2 uv){
  float z = linZ(texelFetch(tDepth, t, 0).x);
  vec4 m = motionAt(t, uv, z);
  vec2 v = m.xy * uB.x * (m.a > 0. ? 1. : uB.z);
  float l = length(v); return l > uB.y ? v * uB.y / l : v;
}
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb;
  ${taps ? `if (uB.x > 0.) {
    ivec2 t = ivec2(gl_FragCoord.xy);
    vec2 v = smear(t, vUv);
    // let a fast object spill a little over its surroundings
    float asp = uSize.x / uSize.y;
    for (int i = 0; i < 4; i++) {
      vec2 o = vec2(i == 0 ? 1. : i == 1 ? -1. : 0., i == 2 ? 1. : i == 3 ? -1. : 0.) * vec2(uB.y * .5, uB.y * .5 * asp);
      vec4 n = textureLod(tVel, vUv + o, 0.);
      if (n.a > 0.) { vec2 nv = n.xy * uB.x; float l = length(nv); if (l > uB.y) nv *= uB.y / l; if (dot(nv, nv) > dot(v, v) && abs(dot(normalize(nv + 1e-6), normalize(o))) > .7) v = nv * .7; }
    }
    float px = length(v * uSize);
    if (px > 2.) {
      float z = linZ(texelFetch(tDepth, t, 0).x), j = s2Ign(gl_FragCoord.xy) - .5, ws = 1.;
      vec3 acc = min(c, 16.);
      for (int i = 0; i < ${taps}; i++) {
        float k = (float(i) + .5 + j) / ${taps}. - .5;
        vec2 q = vUv + v * k;
        float zq = linZ(textureLod(tDepth, q, 0.).x);
        // nearer, still things do not bleed into what moves behind them
        float wq = zq < z * .9 ? sat(length(textureLod(tVel, q, 0.).xy * uB.x * uSize) / px) : 1.;
        acc += min(textureLod(tSrc, q, 0.).rgb, 16.) * wq; ws += wq;
      }
      c = mix(c, acc / ws, smoothstep(2., 6., px));
    }
  }` : ''}
  if (uB.w > 0.) { vec4 v = texture2D(tLayer, vUv); c = c * (1. - sat(v.a)) + safe(v.rgb); }
  gl_FragColor = vec4(c, 1.);
}`;

// Robust contrast-adaptive sharpening, after FSR 1.
export const SHARPEN = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uPx; uniform float uSharp, uOn;
void main(){
  ivec2 t = ivec2(gl_FragCoord.xy), top = textureSize(tSrc, 0) - 1;
  vec4 M = texelFetch(tSrc, t, 0);
  vec4 B = texelFetch(tSrc, clamp(t + ivec2(0, -1), ivec2(0), top), 0), D = texelFetch(tSrc, clamp(t + ivec2(-1, 0), ivec2(0), top), 0);
  vec4 F = texelFetch(tSrc, clamp(t + ivec2(1, 0), ivec2(0), top), 0), H = texelFetch(tSrc, clamp(t + ivec2(0, 1), ivec2(0), top), 0);
  vec3 mn = min(min(B.rgb, D.rgb), min(F.rgb, H.rgb)), mx = max(max(B.rgb, D.rgb), max(F.rgb, H.rgb));
  vec3 hitMin = min(mn, M.rgb) / (4. * mx + 1e-4), hitMax = (1. - max(mx, M.rgb)) / (4. * mn - 4. - 1e-4);
  vec3 lobe3 = max(-hitMin, hitMax);
  float lobe = max(-.1875, min(max(lobe3.r, max(lobe3.g, lobe3.b)), 0.)) * uSharp;
  // leave grain alone
  float nz = abs(.25 * (B.a + D.a + F.a + H.a) - M.a) / max(max(max(B.a, D.a), max(F.a, H.a)) - min(min(B.a, D.a), min(F.a, H.a)) + .02, 1e-3);
  lobe *= 1. - .5 * sat(nz);
  vec3 c = (lobe * (B.rgb + D.rgb + F.rgb + H.rgb) + M.rgb) / (4. * lobe + 1.);
  if (uOn > 0.) {
    // just after a cut there is no history yet: soften stair steps in this frame alone
    float nw = texture2D(tSrc, vUv + uPx * vec2(-1, -1)).a, ne = texture2D(tSrc, vUv + uPx * vec2(1, -1)).a, sw = texture2D(tSrc, vUv + uPx * vec2(-1, 1)).a, se = texture2D(tSrc, vUv + uPx * vec2(1, 1)).a;
    float lo = min(M.a, min(min(nw, ne), min(sw, se))), hi = max(M.a, max(max(nw, ne), max(sw, se)));
    if (hi - lo > max(.03, hi * .1)) {
      vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
      float rcp = 1. / (min(abs(dir.x), abs(dir.y)) + max((nw + ne + sw + se) * .03125, 1. / 128.));
      dir = clamp(dir * rcp, -8., 8.) * uPx;
      vec3 a = .5 * (texture2D(tSrc, vUv - dir / 6.).rgb + texture2D(tSrc, vUv + dir / 6.).rgb);
      vec3 b = a * .5 + .25 * (texture2D(tSrc, vUv - dir * .5).rgb + texture2D(tSrc, vUv + dir * .5).rgb);
      float lb = luma(b); c = mix(c, (lb < lo || lb > hi) ? a : b, uOn);
    }
  }
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`;

// Owns the history and the matrices between frames. `post` supplies targets and passes.
export class Temporal {
  constructor(post, { P, T, DEPTH, hdr }) {
    this.post = post; const q = post.q, C = post.common;
    const near = { ...hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.vel = T({ ...near, depthBuffer: true });
    this.hist = [T(), T()]; this.i = 0;
    this.U = { tVel: u(this.vel.texture), uReproj: u(new THREE.Matrix4()), uJit: u(new THREE.Vector2()), uSize: u(new THREE.Vector2()) };
    this.resolve = P(RESOLVE(DEPTH), { ...C, ...this.U, tSrc: u(null), tHist: u(null), uT: u(new THREE.Vector4(0.1, 1, 0, 1)), uGamma: u(GFX_TUNE.taaGamma), uHeld: u(0) });
    this.layer = P(LAYER(DEPTH, q.motionBlur || 0), { ...C, ...this.U, tSrc: u(null), tLayer: u(null), uB: u(new THREE.Vector4()) });
    this.sharpen = P(SHARPEN, { tSrc: u(post.ldr.texture), uPx: post.g.uPx, uSharp: u(GFX_TUNE.taaSharpen), uOn: u(0) });
    this.vp = new THREE.Matrix4(); this.lastVP = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.saved = new THREE.Matrix4(); this.savedInv = new THREE.Matrix4();
    this.pos = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.p2 = new THREE.Vector3(); this.d2 = new THREE.Vector3();
    this.n = 0; this.age = 0; this.still = 0; this.motion = null; this.shutter = 0; this.fov = 0; this.frame = 0; this.out = null;
  }
  attach(scene, cam) { this.motion = new Motion(this.post.r, scene, cam); }
  setSize(w, h) { this.w = w; this.h = h; this.vel.setSize(w, h); for (const t of this.hist) t.setSize(w, h); this.U.uSize.value.set(w, h); this.age = 0; }
  reset() { this.age = 0; this.n = 0; this.still = 0; this.motion?.reset(); this.shutter = 0; }
  // Starts a still afresh, so the same moment always gives the same picture.
  restart() { this.reset(); this.frame = 0; }

  // Before the scene is drawn. still: the same moment again, to be averaged in.
  begin(cam, { cut = false, still = false, dt = 1 / 60, motion = 1 } = {}) {
    cam.updateMatrixWorld();
    this.p2.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(this.d2);
    // a jump nobody announced is a cut too
    if (!cut && this.age && (this.p2.distanceTo(this.pos) > GFX_TUNE.taaCutM * Math.max(1, dt * 30) || this.d2.dot(this.dir) < 0.8 || Math.abs(cam.fov - this.fov) > this.fov * 0.25)) cut = true;
    if (cut) this.reset();
    this.still = still && this.age ? this.still + 1 : 0;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    // a frame drawn again without time passing keeps the motion it had
    this.held = this.age > 0 && (this.still > 0 || (dt <= 0 && this.vp.equals(this.lastVP)));
    if (!this.held) {
      this.prevVP.copy(this.age ? this.lastVP : this.vp); this.lastVP.copy(this.vp);
      this.U.uReproj.value.multiplyMatrices(this.prevVP, cam.matrixWorld);
      // the same exposure time whatever the frame rate
      this.shutter = this.age && dt > 0 && dt < 0.1 ? Math.min(1, GFX_TUNE.blurShutterSec / dt) * motion : 0;
    }
    this.pos.copy(this.p2); this.dir.copy(this.d2); this.fov = cam.fov;
    this.saved.copy(cam.projectionMatrix); this.savedInv.copy(cam.projectionMatrixInverse);
    const [jx, jy] = this.age ? JITTER[this.n++ % JITTER.length] : [0, 0];
    const e = cam.projectionMatrix.elements;
    e[8] += 2 * jx / this.w; e[9] += 2 * jy / this.h;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    this.U.uJit.value.set(-jx / this.w, -jy / this.h);
    this.frame = (this.frame + 1) % 64;
    if (this.motion && !this.held) this.motion.begin(this.vel, this.post.scene.depthTexture, this.vp, this.prevVP);
  }
  end(cam) {
    if (this.motion) this.motion.on = false;
    cam.projectionMatrix.copy(this.saved); cam.projectionMatrixInverse.copy(this.savedInv);
  }

  // src: this frame. layer: effects to lay on top. into: where the finished frame goes.
  run(src, layer, into, exposure) {
    const post = this.post, R = this.resolve.uniforms, prev = this.hist[this.i], next = this.hist[this.i ^= 1];
    R.tSrc.value = src; R.tHist.value = prev.texture;
    const w = this.still ? 1 / (this.still + 1) : Math.max(GFX_TUNE.taaBlend, 1 / (this.age + 1));
    R.uT.value.set(w, this.age ? 0 : 1, this.still ? 1 : 0, Math.min(4, Math.max(0.25, exposure)));
    R.uHeld.value = this.held ? 1 : 0;
    post.draw(this.resolve, next);
    this.out = next.texture;
    const L = this.layer.uniforms;
    L.tSrc.value = next.texture; L.tLayer.value = layer;
    L.uB.value.set(this.still ? 0 : this.shutter, GFX_TUNE.blurMaxFrac, GFX_TUNE.blurCamera, layer ? 1 : 0);
    post.draw(this.layer, into);
    this.sharpen.uniforms.uOn.value = Math.max(0, 1 - this.age / 4);
    this.age++;
  }
  dispose() { this.motion?.dispose(); }
}
