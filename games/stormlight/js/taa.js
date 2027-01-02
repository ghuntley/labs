// Temporal antialiasing: each frame is drawn a fraction of a pixel off and folded into
// the frames before it, followed through the motion of the camera and of everyone moving.
import * as THREE from './three.js';
import { AO, OCCLUDE } from './ao.js';

const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const U = v => ({ value: v });
const mk = (frag, u) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: `varying vec2 vUv; ${frag}`, uniforms: u, depthTest: false, depthWrite: false });
const MOVERS = 10;

export const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

/** Tuning: share of the new frame when still and when moving fast, clip width, sharpening, motion blur. */
export const TAA = { still: 0.08, moving: 0.14, gamma: 1.25, sharp: 0.5, blur: 0.25, phases: 8, warm: 4 };

// Lays occlusion, contact shadow, bounce and light in the air over the scene.
const COMPOSE = `
uniform sampler2D tSrc, tAO, tGI, tVol, tDepth; uniform vec4 uK; uniform vec2 uNF, uHalf;
${OCCLUDE}
float lum(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }
float lin(vec2 uv){ float z = texture2D(tDepth, uv).x*2.0 - 1.0; return 2.0*uNF.x*uNF.y/(uNF.y + uNF.x - z*(uNF.y - uNF.x)); }
// reads a coarser buffer without bleeding across edges
vec4 up(sampler2D t, vec2 uv, float d){
  vec2 g = uv/uHalf - 0.5, f = fract(g), b = (floor(g) + 0.5)*uHalf; vec4 s = vec4(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i - (i/2)*2), float(i/2)), q = b + o*uHalf;
    vec2 k2 = mix(1.0 - f, f, o); float k = k2.x*k2.y*exp(-abs(lin(q) - d)/max(d*0.04, 0.02)) + 1e-4;
    s += texture2D(t, q)*k; w += k; }
  return s/w;
}
void main(){
  vec4 src = texture2D(tSrc, vUv); vec3 c = clamp(src.rgb, 0.0, 200.0); float d = lin(vUv);
  if (uK.w > 0.5) c = occlude(c, up(tAO, vUv, d).rg, src.a, uK.x);
  if (uK.y > 0.0) c += texture2D(tGI, vUv).rgb*uK.y*(0.35 + 0.65*clamp(c/max(lum(c), 0.05)*0.5, 0.0, 1.5))*clamp(0.25 + lum(c)*2.0, 0.0, 1.0);
  if (uK.z > 0.0) c += texture2D(tVol, vUv).rgb*uK.z;
  if (any(isnan(c))) c = vec3(0.0);
  gl_FragColor = vec4(c, min(d, 4000.0));
}`;

const RESOLVE = `
uniform sampler2D tCur, tHist, tDepth; uniform vec2 uRes, uJit; uniform mat4 uInvVP, uPrevVP; uniform vec4 uT; uniform float uEx;
uniform vec4 uMA[${MOVERS}]; uniform vec4 uMB[${MOVERS}]; uniform vec3 uMC[${MOVERS}]; uniform float uMD[${MOVERS}]; uniform float uMN;
vec3 tm(vec3 c){ c *= uEx; return c/(1.0 + max(c.r, max(c.g, c.b))); }
vec3 itm(vec3 c){ return c/max(1.0 - max(c.r, max(c.g, c.b)), 1e-3)/uEx; }
vec3 ycc(vec3 c){ return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 rgb(vec3 c){ return max(vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), 0.0); }
vec3 hist(vec2 uv){
  // Catmull-Rom in five taps
  vec2 p = uv*uRes, c = floor(p - 0.5) + 0.5, f = p - c;
  vec2 w0 = f*(-0.5 + f*(1.0 - 0.5*f)), w1 = 1.0 + f*f*(-2.5 + 1.5*f), w2 = f*(0.5 + f*(2.0 - 1.5*f)), w3 = f*(-0.5 + 0.5*f);
  vec2 w12 = w1 + w2, t0 = (c - 1.0)/uRes, t3 = (c + 2.0)/uRes, t12 = (c + w2/w12)/uRes;
  vec3 s = texture2D(tHist, vec2(t12.x, t0.y)).rgb*(w12.x*w0.y) + texture2D(tHist, vec2(t0.x, t12.y)).rgb*(w0.x*w12.y) + texture2D(tHist, t12).rgb*(w12.x*w12.y)
    + texture2D(tHist, vec2(t3.x, t12.y)).rgb*(w3.x*w12.y) + texture2D(tHist, vec2(t12.x, t3.y)).rgb*(w12.x*w3.y);
  float w = w12.x*w0.y + w0.x*w12.y + w12.x*w12.y + w3.x*w12.y + w12.x*w3.y;
  return max(s/w, 0.0);
}
vec3 clipBox(vec3 lo, vec3 hi, vec3 c){
  vec3 m = 0.5*(hi + lo), e = 0.5*(hi - lo) + 1e-5, v = c - m, a = abs(v/e); float k = max(a.x, max(a.y, a.z));
  return k > 1.0 ? m + v/k : c;
}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy), mx = ivec2(uRes) - 1;
  vec4 c0 = texelFetch(tCur, ip, 0);
  vec3 cur = ycc(tm(c0.rgb)), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(1e3), hi = vec3(-1e3), soft = vec3(0.0); float sw = 0.0;
  float zn = 2.0; ivec2 zp = ip;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = clamp(ip + ivec2(x, y), ivec2(0), mx);
    vec3 s = ycc(tm(texelFetch(tCur, q, 0).rgb));
    m1 += s; m2 += s*s; lo = min(lo, s); hi = max(hi, s);
    // weight each sample by how near its jittered centre lies to this pixel
    vec2 o = vec2(float(x), float(y)) + uJit; float w = exp(-2.29*dot(o, o)); soft += s*w; sw += w;
    float z = texelFetch(tDepth, q, 0).x; if (z < zn) { zn = z; zp = q; }
  }
  soft /= sw; m1 /= 9.0; vec3 sd = sqrt(max(m2/9.0 - m1*m1, 0.0));
  if (uT.x >= 1.0) { gl_FragColor = vec4(itm(rgb(mix(cur, soft, uT.w))), c0.a); return; }
  // follow the nearest surface in the neighbourhood back to where it was
  vec2 uv = (vec2(zp) + 0.5)/uRes;
  vec4 w4 = uInvVP*vec4(uv*2.0 - 1.0, min(zn, 0.999999)*2.0 - 1.0, 1.0); vec3 w = w4.xyz/w4.w, was = w; float mover = 0.0;
  for (int i = 0; i < ${MOVERS}; i++) {
    if (float(i) >= uMN) break;
    vec4 A = uMA[i], B = uMB[i]; vec3 o = w - A.xyz, E = uMC[i];
    float cy = cos(A.w), sy = sin(A.w); vec2 lo2 = abs(vec2(cy*o.x - sy*o.z, sy*o.x + cy*o.z));
    if (o.y > E.y && o.y < E.y + E.z && lo2.x < E.x && lo2.y < uMD[i]) {
      float cs = cos(B.w), sn = sin(B.w);
      was = A.xyz - B.xyz + vec3(cs*o.x - sn*o.z, o.y, sn*o.x + cs*o.z); mover = 1.0; break;
    }
  }
  vec4 pc = uPrevVP*vec4(was, 1.0); vec2 vel = uv - (pc.xy/pc.w*0.5 + 0.5);
  vec2 puv = vUv - vel;
  if (pc.w <= 0.0 || puv.x < 0.0 || puv.y < 0.0 || puv.x > 1.0 || puv.y > 1.0) { gl_FragColor = vec4(itm(rgb(soft)), c0.a); return; }
  float speed = length(vel*uRes), mv = clamp(speed/12.0, 0.0, 1.0);
  vec3 h = ycc(tm(hist(puv)));
  float g = uT.z*mix(1.4, 1.0, mv)*(1.0 - mover*0.25);
  vec3 hc = clipBox(max(lo, m1 - g*sd), min(hi, m1 + g*sd), h);
  // something uncovered: what was here lay much nearer
  float hd = texture2D(tHist, puv).a, expect = pc.w;
  float dz = texelFetch(tCur, zp, 0).a;
  float gone = smoothstep(0.08, 0.25, (expect - hd)/max(expect, 0.1))*step(0.5, speed)*(1.0 - step(dz*1.5, c0.a));
  float a = mix(uT.x, max(uT.x, uT.y), mv);
  a = max(a, mover*(0.1 + 0.1*mv));
  a = mix(a, 0.6, gone);
  vec3 now = mix(cur, soft, 0.3 + 0.2*mv);
  gl_FragColor = vec4(itm(rgb(mix(hc, now, a))), c0.a);
}`;

/** Contrast-adaptive sharpening and a little motion blur, for the final pass. */
export const SHARPEN = `
uniform vec4 uSharp; uniform mat4 uInvVP, uPrevVP; uniform sampler2D tTaaD;
vec3 tmc(vec3 c){ c *= uSharp.z; return c/(1.0 + max(c.r, max(c.g, c.b))); }
vec3 itmc(vec3 c){ return c/max(1.0 - max(c.r, max(c.g, c.b)), 1e-3)/uSharp.z; }
vec3 resolved(sampler2D t, vec2 uv, vec2 px){
  vec3 c = texture2D(t, uv).rgb;
  if (uSharp.y > 0.0) {
    float z = texture2D(tTaaD, uv).x; vec4 w = uInvVP*vec4(uv*2.0 - 1.0, min(z, 0.999999)*2.0 - 1.0, 1.0); w /= w.w;
    vec4 p = uPrevVP*w; vec2 v = (uv - (p.xy/p.w*0.5 + 0.5))*uSharp.y;
    // the subject near the lens stays sharp
    v *= smoothstep(8.0, 24.0, p.w);
    float l = length(v/px);
    if (l > 2.5 && p.w > 0.0) {
      v *= min(1.0, 18.0/l); float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
      vec3 s = tmc(c); for (int i = 0; i < 6; i++) s += tmc(texture2D(t, uv + v*((float(i) + 0.5 + j)/6.0 - 0.5)).rgb);
      return itmc(s/7.0);
    }
  }
  vec3 e = tmc(c), n = tmc(texture2D(t, uv + vec2(0.0, px.y)).rgb), s = tmc(texture2D(t, uv - vec2(0.0, px.y)).rgb), r = tmc(texture2D(t, uv + vec2(px.x, 0.0)).rgb), l = tmc(texture2D(t, uv - vec2(px.x, 0.0)).rgb);
  vec3 mn = min(e, min(min(n, s), min(r, l))), mx = max(e, max(max(n, s), max(r, l)));
  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx)/max(mx, 1e-4), 0.0, 1.0)), k = -amp*0.18*uSharp.x;
  return itmc(clamp((e + (n + s + r + l)*k)/(1.0 + 4.0*k), 0.0, 0.999));
}`;
export const sharpenUniforms = () => ({ uSharp: U(new THREE.Vector4()), uInvVP: U(new THREE.Matrix4()), uPrevVP: U(new THREE.Matrix4()), tTaaD: U(null) });

const bx = new THREE.Box3(), bb = new THREE.Box3(), inv = new THREE.Matrix4(), mm = new THREE.Matrix4();
/** The box a moving thing fills about its origin: half width, bottom, height, half depth. */
function extent(o) {
  bx.makeEmpty(); inv.copy(o.matrixWorld).invert(); let skin = false;
  o.traverse(m => {
    if (!m.isMesh || m.isInstancedMesh || m.material.transparent || m.material.isShaderMaterial) return;
    const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
    if (m.isSkinnedMesh) skin = true;
    bx.union(bb.copy(g.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, m.matrixWorld)));
  });
  if (bx.isEmpty()) return null;
  const s = o.scale.x, h = (bx.max.y - bx.min.y) * s;
  if (skin && h < 3.2) { const r = Math.max(0.45, h * 0.42); return [r, 0.06, h + 0.3, r]; }
  const x = Math.max(-bx.min.x, bx.max.x) * s + 0.2, z = Math.max(-bx.min.z, bx.max.z) * s + 0.2;
  return Math.max(x, z) < 0.4 ? null : [Math.min(x, 12), bx.min.y * s - 0.1 + (skin ? 0.15 : 0), h + 0.3, Math.min(z, 12)];
}

export class Temporal {
  constructor(g) {
    this.g = g; this.i = 0; this.n = 0; this.vp = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.proj = new THREE.Matrix4();
    this.jit = new THREE.Vector2(); this.seen = new WeakMap(); this.list = [];
    this.mCompose = mk(COMPOSE, { tSrc: U(null), tAO: U(null), tGI: U(null), tVol: U(null), tDepth: U(null), uK: U(new THREE.Vector4()), uNF: U(new THREE.Vector2()), uHalf: U(new THREE.Vector2()), uOcc: U(new THREE.Vector2()) });
    this.mResolve = mk(RESOLVE, { tCur: U(null), tHist: U(null), tDepth: U(null), uRes: U(new THREE.Vector2()), uJit: U(new THREE.Vector2()), uInvVP: U(this.inv), uPrevVP: U(this.prev), uT: U(new THREE.Vector4()), uEx: U(2),
      uMA: U(Array.from({ length: MOVERS }, () => new THREE.Vector4())), uMB: U(Array.from({ length: MOVERS }, () => new THREE.Vector4())), uMC: U(Array.from({ length: MOVERS }, () => new THREE.Vector3())), uMD: U(new Array(MOVERS).fill(0)), uMN: U(0) });
  }
  dispose() { for (const t of [this.cur, ...(this.hist || [])]) t?.dispose(); this.cur = this.hist = null; this.n = 0; }
  ensure() {
    if (this.cur) return; const { W, H } = this.g, o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false };
    this.cur = new THREE.WebGLRenderTarget(W, H, o); this.hist = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, o)); this.n = 0;
  }
  /** Shifts the projection for this frame. */
  begin(cut) {
    this.ensure(); if (cut) this.n = 0;
    const { cam, W, H } = this.g; cam.updateMatrixWorld();
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.inv.copy(this.vp).invert();
    const k = (this.n % TAA.phases) + 1, jx = halton(k, 2) - 0.5, jy = halton(k, 3) - 0.5;
    this.proj.copy(cam.projectionMatrix); this.jit.set(jx, jy);
    const e = cam.projectionMatrix.elements; e[8] += (jx * 2) / W; e[9] += (jy * 2) / H;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  end() { const { cam } = this.g; cam.projectionMatrix.copy(this.proj); cam.projectionMatrixInverse.copy(this.proj).invert(); }
  get frame() { return this.n % 64; }

  /** Gathers the nearest moving bodies and how far each went since the last frame. */
  movers() {
    const root = this.g.hideForCapture?.[0], u = this.mResolve.uniforms, L = this.list; L.length = 0;
    if (root) for (const o of root.children) {
      if (!o.visible) continue;
      let s = this.seen.get(o); const p = o.position, yaw = o.rotation.y;
      if (!s) { s = { x: p.x, y: p.y, z: p.z, yaw, box: extent(o), tries: 0 }; this.seen.set(o, s); }
      else if (!s.box && s.tries < 600 && ++s.tries % 30 === 0) s.box = extent(o);
      const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z; let da = yaw - s.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      s.x = p.x; s.y = p.y; s.z = p.z; s.yaw = yaw;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (!s.box || d2 > 4 || (d2 < 1e-8 && Math.abs(da) < 1e-4)) continue;
      L.push({ d: p.distanceToSquared(this.g.cam.position), p, yaw, box: s.box, dx, dy, dz, da });
    }
    L.sort((a, b) => a.d - b.d); const n = Math.min(MOVERS, L.length);
    for (let i = 0; i < n; i++) { const m = L[i], b = m.box; u.uMA.value[i].set(m.p.x, m.p.y, m.p.z, m.yaw); u.uMB.value[i].set(m.dx, m.dy, m.dz, m.da); u.uMC.value[i].set(b[0], b[1], b[2]); u.uMD.value[i] = b[3]; }
    u.uMN.value = n;
  }

  /** Folds this frame into the history and returns the result. */
  run(F, dt) {
    const g = this.g, post = F.uPost.value, c = this.mCompose.uniforms, u = this.mResolve.uniforms;
    c.tSrc.value = g.rt.texture; c.tDepth.value = g.rt.depthTexture; c.tAO.value = F.tAO.value; c.tGI.value = F.tGI.value; c.tVol.value = F.tVol.value;
    c.uOcc.value.set(AO.onSun, AO.contact); c.uK.value.set(post.x, post.y, post.z, g.q.ao ? 1 : 0); c.uNF.value.set(g.cam.near, g.cam.far); c.uHalf.value.set(1 / Math.max(1, g.W >> 1), 1 / Math.max(1, g.H >> 1));
    g.pass(this.mCompose, this.cur);
    const from = this.hist[this.i], to = this.hist[this.i ^= 1];
    u.tCur.value = this.cur.texture; u.tHist.value = from.texture; u.tDepth.value = g.rt.depthTexture; u.uRes.value.set(g.W, g.H);
    // adding to e[8] moves the image toward -x, so the sample sits at +jitter
    u.uJit.value.copy(this.jit);
    u.uEx.value = 2 * g.grade.exposure;
    u.uT.value.set(this.n === 0 ? 1 : Math.max(TAA.still, 1 / (this.n + 1)), TAA.moving, TAA.gamma, g.q.msaa ? 0.3 : 0.8);
    this.movers();
    g.pass(this.mResolve, to);
    // hand motion to the final pass
    F.uInvVP.value.copy(this.inv); F.uPrevVP.value.copy(this.n ? this.prev : this.vp); F.tTaaD.value = g.rt.depthTexture;
    const blur = g.q.taa > 1 && this.n > 2 && dt > 0 && !g.dof.cine ? TAA.blur * Math.min(1.5, 1 / 60 / dt) * (g.blurK ?? 1) : 0;
    F.uSharp.value.set(TAA.sharp * Math.min(1, this.n / 4), blur, u.uEx.value, 1);
    this.prev.copy(this.vp); this.n++;
    return to;
  }
}
