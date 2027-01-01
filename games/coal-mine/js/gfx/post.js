// HDR frame, dusty in-scatter, bloom and the final grade.
import * as THREE from 'three';

const vert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const mat = (frag, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false });

const VOL = 6;
const volFrag = /* glsl */ `
uniform sampler2D tDepth; uniform mat4 uInvVP; uniform vec3 uCam; uniform float uTime; uniform float uDen;
uniform vec4 uLP[${VOL}]; uniform vec4 uLC[${VOL}]; uniform vec4 uLD[${VOL}];
uniform sampler2D tNoise;
varying vec2 vUv;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  float z = texture2D(tDepth, vUv).x;
  vec4 w = uInvVP * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  vec3 rd = w.xyz / w.w - uCam;
  float dist = length(rd); rd /= dist; dist = min(dist, 40.0);
  float j = ign(gl_FragCoord.xy);
  vec3 acc = vec3(0);
  for (int i = 0; i < ${VOL}; i++) {
    vec4 lp = uLP[i];
    if (lp.w <= 0.0) continue;
    // integrate only over the chord of the light's sphere
    vec3 oc = lp.xyz - uCam; float tc = dot(oc, rd);
    float d2 = dot(oc, oc) - tc * tc; float R = lp.w * 0.75;
    if (d2 > R * R) continue;
    float hc = sqrt(R * R - d2);
    float t0 = max(tc - hc, 0.0), t1 = min(tc + hc, dist);
    if (t1 <= t0) continue;
    float dt = (t1 - t0) / float(STEPS);
    vec3 sum = vec3(0);
    bool spot = uLC[i].w > -1.5;
    for (int s = 0; s < STEPS; s++) {
      vec3 p = uCam + rd * (t0 + (float(s) + j) * dt);
      vec3 L = p - lp.xyz; float d = length(L) + 1e-3; L /= d;
      float x = clamp(1.0 - d * d / (R * R), 0.0, 1.0);
      float a = x * x / (1.0 + d * d * 1.5);
      float ph = 0.6 + 0.8 * pow(max(dot(L, -rd), 0.0), 4.0);
      if (spot) { float c = dot(L, uLD[i].xyz); a *= smoothstep(uLC[i].w, uLD[i].w + 0.08, c) * smoothstep(0.0, 0.6, d); ph = 0.5 + 1.6 * pow(max(dot(L, -rd), 0.0), 3.0); }
      float n = texture2D(tNoise, p.xz * 0.11 + vec2(p.y * 0.07 + uTime * 0.012, uTime * 0.02)).r;
      sum += a * ph * (0.45 + 1.1 * n);
    }
    acc += sum * dt * uLC[i].rgb;
  }
  gl_FragColor = vec4(acc * uDen, dist);
}`;

const downFrag = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst; uniform sampler2D tVol; uniform float uVol;
varying vec2 vUv;
vec3 tap(vec2 o){ vec3 c = texture2D(tSrc, vUv + o * uPx).rgb; return c; }
void main(){
  vec3 c = tap(vec2(0)) * 0.5 + (tap(vec2(-1, -1)) + tap(vec2(1, -1)) + tap(vec2(-1, 1)) + tap(vec2(1, 1))) * 0.125;
  if (uFirst > 0.5) {
    c += texture2D(tVol, vUv).rgb * uVol;
    c = min(c, vec3(40.0));
    float l = max(c.r, max(c.g, c.b));
    c *= smoothstep(0.8, 2.5, l) * 0.8 + 0.015;
  }
  gl_FragColor = vec4(c, 1.0);
}`;
const upFrag = /* glsl */ `
uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uPx;
varying vec2 vUv;
void main(){
  vec3 c = vec3(0);
  c += texture2D(tSrc, vUv + vec2(-1, 0) * uPx).rgb * 2.0; c += texture2D(tSrc, vUv + vec2(1, 0) * uPx).rgb * 2.0;
  c += texture2D(tSrc, vUv + vec2(0, -1) * uPx).rgb * 2.0; c += texture2D(tSrc, vUv + vec2(0, 1) * uPx).rgb * 2.0;
  c += texture2D(tSrc, vUv + vec2(-1, -1) * uPx).rgb; c += texture2D(tSrc, vUv + vec2(1, -1) * uPx).rgb;
  c += texture2D(tSrc, vUv + vec2(-1, 1) * uPx).rgb; c += texture2D(tSrc, vUv + vec2(1, 1) * uPx).rgb;
  gl_FragColor = vec4(c / 12.0 + texture2D(tAdd, vUv).rgb, 1.0);
}`;

// Depth-only ambient obscurance, cheap and wide.
const aoFrag = /* glsl */ `
uniform sampler2D tDepth; uniform vec2 uPx; uniform float uNear; uniform float uFar; uniform float uAspect; uniform float uTan;
varying vec2 vUv;
float lin(float z){ z = z * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
vec3 vp(vec2 uv){ float d = lin(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0) * vec2(uTan * uAspect, uTan) * d, d); }
void main(){
  vec3 p = vp(vUv);
  if (p.z > 30.0) { gl_FragColor = vec4(1); return; }
  vec3 r = vp(vUv + vec2(uPx.x * 2.0, 0)) - p, l = p - vp(vUv - vec2(uPx.x * 2.0, 0));
  vec3 t = vp(vUv + vec2(0, uPx.y * 2.0)) - p, b = p - vp(vUv - vec2(0, uPx.y * 2.0));
  vec3 dx = abs(r.z) < abs(l.z) ? r : l, dy = abs(t.z) < abs(b.z) ? t : b;
  vec3 n = normalize(cross(dy, dx));
  if (dot(n, p) > 0.0) n = -n;
  float ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.283;
  float rad = 0.6; float sr = rad / (p.z * uTan) * 0.5;
  sr = min(sr, 0.12);
  float occ = 0.0;
  for (int i = 0; i < 10; i++) {
    float f = (float(i) + 0.5) / 10.0; float a = ang + float(i) * 2.4;
    vec2 o = vec2(cos(a) / uAspect, sin(a)) * sr * f;
    vec3 v = vp(vUv + o) - p; float d = length(v) + 1e-4;
    occ += max(dot(n, v / d) - 0.15, 0.0) * (1.0 - smoothstep(rad * 0.5, rad * 1.6, d));
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - occ / 10.0 * 2.2, 0.0, 1.0)), 1.0);
}`;

const finalFrag = /* glsl */ `
uniform sampler2D tSrc, tBloom, tVol, tAO;
uniform float uExp, uBloom, uTime, uGrain, uVig, uFade, uHurt, uSat, uVol, uAO, uBlur, uWet;
uniform vec2 uPx; uniform vec3 uLift;
varying vec2 vUv;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 uv = vUv; vec2 cc = uv - 0.5;
  vec3 c = texture2D(tSrc, uv).rgb;
#ifdef FXAA
  vec3 nw = texture2D(tSrc, uv + vec2(-1, -1) * uPx).rgb, ne = texture2D(tSrc, uv + vec2(1, -1) * uPx).rgb;
  vec3 sw = texture2D(tSrc, uv + vec2(-1, 1) * uPx).rgb, se = texture2D(tSrc, uv + vec2(1, 1) * uPx).rgb;
  const vec3 lw = vec3(0.299, 0.587, 0.114);
  vec4 L4 = vec4(dot(nw, lw), dot(ne, lw), dot(sw, lw), dot(se, lw)); L4 = L4 / (1.0 + L4);
  float lm = dot(c, lw); lm = lm / (1.0 + lm);
  float lmin = min(lm, min(min(L4.x, L4.y), min(L4.z, L4.w))), lmax = max(lm, max(max(L4.x, L4.y), max(L4.z, L4.w)));
  if (lmax - lmin > 0.06) {
    vec2 dir = vec2(-((L4.x + L4.y) - (L4.z + L4.w)), (L4.x + L4.z) - (L4.y + L4.w));
    float red = max((L4.x + L4.y + L4.z + L4.w) * 0.03125, 1.0 / 128.0);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -6.0, 6.0) * uPx;
    vec3 a = 0.5 * (texture2D(tSrc, uv - dir / 6.0).rgb + texture2D(tSrc, uv + dir / 6.0).rgb);
    c = mix(c, a, 0.85);
  }
#endif
  if (uAO > 0.0) {
    float ao = 0.0;
    ao += texture2D(tAO, uv + uPx * vec2(1.5, 0.5)).r; ao += texture2D(tAO, uv + uPx * vec2(-1.5, -0.5)).r;
    ao += texture2D(tAO, uv + uPx * vec2(-0.5, 1.5)).r; ao += texture2D(tAO, uv + uPx * vec2(0.5, -1.5)).r;
    c *= mix(1.0, ao * 0.25, uAO);
  }
  if (uVol > 0.0) {
    vec3 v = texture2D(tVol, uv).rgb * 0.4;
    v += texture2D(tVol, uv + uPx * vec2(2.5, 1.0)).rgb * 0.15; v += texture2D(tVol, uv + uPx * vec2(-2.5, -1.0)).rgb * 0.15;
    v += texture2D(tVol, uv + uPx * vec2(-1.0, 2.5)).rgb * 0.15; v += texture2D(tVol, uv + uPx * vec2(1.0, -2.5)).rgb * 0.15;
    c += v * uVol;
  }
  vec3 bl = texture2D(tBloom, uv).rgb;
  c += bl * uBloom;
  c = mix(c, bl * 1.5 + c * 0.3, uBlur);
  c *= uExp;
  // split tone: cold shadows, sodium highlights
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c *= mix(vec3(0.9, 0.98, 1.12), vec3(1.04, 1.0, 0.95), smoothstep(0.02, 0.8, l));
  c = aces(c);
  c += uLift * (1.0 - c);
  float r = length(cc * vec2(1.0, 0.85));
  c *= mix(1.0, smoothstep(0.85, 0.25, r), uVig);
  c = mix(c, vec3(0.25, 0.03, 0.01) * (0.3 + l), uHurt * smoothstep(0.25, 0.7, r));
  c = pow(c, vec3(1.0 / 2.2));
  float g = h12(gl_FragCoord.xy + fract(uTime * 7.13) * 911.0) - 0.5;
  c += g * uGrain * (1.0 - 0.6 * l / (1.0 + l));
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

export class Post {
  constructor(renderer, q, noise) {
    this.r = renderer; this.q = q;
    const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: this.type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.rt = rt;
    this.scene = rt({ depthBuffer: true, samples: q.msaa });
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.vol = rt();
    this.ao = q.shadow ? rt({ type: THREE.UnsignedByteType }) : null;
    this.down = []; this.up = [];
    for (let i = 0; i < q.bloom; i++) { this.down.push(rt()); this.up.push(rt()); }
    const v4 = () => ({ value: Array.from({ length: VOL }, () => new THREE.Vector4()) });
    this.mVol = mat(volFrag, { tDepth: { value: this.scene.depthTexture }, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uDen: { value: 0.012 }, uLP: v4(), uLC: v4(), uLD: v4(), tNoise: { value: noise } }, { STEPS: q.shadow ? 10 : 6 });
    this.mDown = mat(downFrag, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 }, tVol: { value: this.vol.texture }, uVol: { value: 1 } });
    this.mUp = mat(upFrag, { tSrc: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.mAO = mat(aoFrag, { tDepth: { value: this.scene.depthTexture }, uPx: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 80 }, uAspect: { value: 1 }, uTan: { value: 1 } });
    this.u = {
      tSrc: { value: this.scene.texture }, tBloom: { value: null }, tVol: { value: this.vol.texture }, tAO: { value: this.ao ? this.ao.texture : this.vol.texture },
      uExp: { value: 1 }, uBloom: { value: 0.22 }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVig: { value: 0.75 }, uFade: { value: 1 }, uHurt: { value: 0 },
      uSat: { value: 0.85 }, uVol: { value: 1 }, uAO: { value: this.ao ? 0.8 : 0 }, uBlur: { value: 0 }, uWet: { value: 0 }, uPx: { value: new THREE.Vector2() }, uLift: { value: new THREE.Vector3(0.002, 0.0025, 0.0035) },
    };
    this.mFinal = mat(finalFrag, this.u, q.msaa ? {} : { FXAA: 1 });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g, this.mFinal); this.quad.frustumCulled = false;
    this.cam = new THREE.Camera();
    this.useVol = q.maxL >= 4;
  }
  size(w, h) {
    this.w = w; this.h = h;
    this.scene.setSize(w, h);
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    const vd = this.q.shadow ? 2 : 4;
    this.vol.setSize(Math.max(2, (w / vd) | 0), Math.max(2, (h / vd) | 0));
    this.ao?.setSize(hw, hh);
    let x = hw, y = hh;
    for (let i = 0; i < this.down.length; i++) { this.down[i].setSize(x, y); this.up[i].setSize(x, y); x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); }
    this.u.uPx.value.set(1 / w, 1 / h);
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.quad, this.cam); }
  render(scene, cam, lights, time) {
    const r = this.r;
    r.setRenderTarget(this.scene); r.clear(); r.render(scene, cam);
    if (this.useVol) {
      const u = this.mVol.uniforms;
      u.uInvVP.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
      u.uCam.value.copy(cam.position); u.uTime.value = time;
      for (let i = 0; i < VOL; i++) {
        const l = lights[i];
        if (!l) { u.uLP.value[i].set(0, 0, 0, 0); continue; }
        const k = l.k * l.on * (l.volK ?? 1) * (l.volW ?? 1);
        u.uLP.value[i].set(l.x, l.y, l.z, l.range);
        u.uLC.value[i].set(l.base[0] * k, l.base[1] * k, l.base[2] * k, l.outer);
        u.uLD.value[i].set(l.dx, l.dy, l.dz, l.inner);
      }
      this.pass(this.mVol, this.vol);
    }
    this.u.uVol.value = this.useVol ? 1 : 0;
    if (this.ao) {
      const u = this.mAO.uniforms;
      u.uPx.value.set(1 / this.ao.width, 1 / this.ao.height); u.uNear.value = cam.near; u.uFar.value = cam.far;
      u.uAspect.value = cam.aspect; u.uTan.value = Math.tan((cam.fov * Math.PI) / 360);
      this.pass(this.mAO, this.ao);
    }
    let src = this.scene;
    const d = this.mDown.uniforms;
    d.uVol.value = this.useVol ? 1 : 0;
    for (let i = 0; i < this.down.length; i++) {
      d.tSrc.value = src.texture; d.uPx.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : 1;
      this.pass(this.mDown, this.down[i]); src = this.down[i];
    }
    const up = this.mUp.uniforms;
    for (let i = this.down.length - 2; i >= 0; i--) {
      up.tSrc.value = src.texture; up.tAdd.value = this.down[i].texture; up.uPx.value.set(1 / src.width, 1 / src.height);
      this.pass(this.mUp, this.up[i]); src = this.up[i];
    }
    this.u.tBloom.value = src.texture; this.u.uTime.value = time;
    this.pass(this.mFinal, null);
  }
  dispose() {
    for (const t of [this.scene, this.vol, this.ao, ...this.down, ...this.up]) t?.dispose();
    for (const m of [this.mVol, this.mDown, this.mUp, this.mAO, this.mFinal]) m.dispose();
  }
}
