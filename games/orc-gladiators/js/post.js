// HDR post chain: ambient occlusion, bloom, light shafts, depth of field, filmic grade.
import * as THREE from 'three';
import { FINITE_GLSL } from './atmos.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `precision highp float; varying vec2 vUv;
uniform sampler2D tColor, tDepth; uniform vec2 uTexel; uniform float uNear, uFar;
float linZ(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
${FINITE_GLSL}
vec3 hdr(vec2 uv){ return finite3(texture2D(tColor, uv).rgb, vec3(0.0)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

function pass(fs, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: HEAD + fs, uniforms, depthTest: false, depthWrite: false, ...extra });
}

export class Post {
  constructor(renderer, q) {
    this.r = renderer; this.q = q;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.tri);
    const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.common = { tColor: { value: null }, tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 1000 } };
    const U = o => ({ ...this.common, ...o });
    this.params = { exposure: 1, bloom: 0.5, threshold: 1.1, ao: 1, shafts: 0.5, vignette: 0.35, sat: 1.08, contrast: 1.06, grain: 0.025, fade: 0, flash: new THREE.Vector3(), tint: new THREE.Vector3(1, 1, 1), lift: new THREE.Vector3(0, 0, 0), hurt: 0, desat: 0, focus: 10, dof: 0, aberr: 0.0015, bars: 0 };

    const NS = q.ao || 8;
    this.aoMat = pass(`uniform mat4 uProjInv; uniform float uAspect, uScale, uRadius;
vec3 vpos(vec2 uv){ float z = linZ(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0) * vec2(uAspect, 1.0) * uScale * z, -z); }
void main(){
  float d = texture2D(tDepth, vUv).x; if (d >= 0.9999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = vpos(vUv);
  vec3 px = vpos(vUv + vec2(uTexel.x, 0.0)) - p, nx = p - vpos(vUv - vec2(uTexel.x, 0.0));
  vec3 py = vpos(vUv + vec2(0.0, uTexel.y)) - p, ny = p - vpos(vUv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(px.z) < abs(nx.z) ? px : nx, abs(py.z) < abs(ny.z) ? py : ny));
  float R = uRadius * clamp(-p.z * 0.08, 0.6, 2.5);
  float sr = R / (-p.z * uScale) * 0.5;
  float a0 = ign(gl_FragCoord.xy) * 6.2831, occ = 0.0;
  for (int i = 0; i < ${NS}; i++) {
    float f = (float(i) + 0.5) / ${NS}.0, a = a0 + float(i) * 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * f * sr * vec2(1.0 / uAspect, 1.0);
    vec3 v = vpos(vUv + o) - p; float vv = dot(v, v);
    occ += max(0.0, dot(v, n) - 0.02 * R) / (vv + 0.02) * step(vv, R * R * 4.0) ;
  }
  float ao = clamp(1.0 - occ * R * ${(2.2 / NS).toFixed(4)} * 0.9, 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(60.0, 120.0, -p.z));
  gl_FragColor = vec4(ao, 0.0, 0.0, 1.0);
}`, U({ uProjInv: { value: new THREE.Matrix4() }, uAspect: { value: 1 }, uScale: { value: 1 }, uRadius: { value: 0.9 } }));
    this.blurMat = pass(`uniform sampler2D tAO; uniform vec2 uDir;
void main(){ float z = linZ(texture2D(tDepth, vUv).x), s = 0.0, w = 0.0;
for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float zz = linZ(texture2D(tDepth, uv).x);
  float k = exp(-float(i * i) * 0.15) * max(0.0, 1.0 - abs(zz - z) / (0.05 * z + 0.1)); s += texture2D(tAO, uv).r * k; w += k; }
gl_FragColor = vec4(s / max(w, 1e-4), 0.0, 0.0, 1.0); }`, U({ tAO: { value: null }, uDir: { value: new THREE.Vector2() } }));

    this.preMat = pass(`uniform float uThr; uniform vec2 uSun; uniform float uShaft;
vec3 tap(vec2 o){ vec3 c = hdr(vUv + o * uTexel); return clamp(c, 0.0, 40.0); }
void main(){ vec3 c = (tap(vec2(-1.,-1.)) + tap(vec2(1.,-1.)) + tap(vec2(-1.,1.)) + tap(vec2(1.,1.))) * 0.25;
if (!(c.r < 1e4)) c = vec3(0.0);
float l = max(c.r, max(c.g, c.b)); float k = clamp(l - uThr + 0.5, 0.0, 1.0); k = k * k * 0.5; k = max(k, l - uThr) / max(l, 1e-4);
float sky = step(0.99999, texture2D(tDepth, vUv).x);
gl_FragColor = vec4(c * k, sky * min(l, 4.0)); }`, U({ uThr: { value: 1 }, uSun: { value: new THREE.Vector2() }, uShaft: { value: 0 } }));
    this.downMat = pass(`uniform sampler2D tSrc; uniform vec2 uT;
void main(){ vec4 c = texture2D(tSrc, vUv) * 4.0; c += texture2D(tSrc, vUv + uT * vec2(-1.,-1.)); c += texture2D(tSrc, vUv + uT * vec2(1.,-1.)); c += texture2D(tSrc, vUv + uT * vec2(-1.,1.)); c += texture2D(tSrc, vUv + uT * vec2(1.,1.)); gl_FragColor = c / 8.0; }`,
      U({ tSrc: { value: null }, uT: { value: new THREE.Vector2() } }));
    this.upMat = pass(`uniform sampler2D tSrc; uniform vec2 uT; uniform float uK;
void main(){ vec4 c = vec4(0.0);
c += texture2D(tSrc, vUv + uT * vec2(-1.,0.)) + texture2D(tSrc, vUv + uT * vec2(1.,0.)) + texture2D(tSrc, vUv + uT * vec2(0.,1.)) + texture2D(tSrc, vUv + uT * vec2(0.,-1.));
c *= 2.0; c += texture2D(tSrc, vUv + uT * vec2(-1.,-1.)) + texture2D(tSrc, vUv + uT * vec2(1.,-1.)) + texture2D(tSrc, vUv + uT * vec2(-1.,1.)) + texture2D(tSrc, vUv + uT * vec2(1.,1.));
gl_FragColor = vec4(c.rgb / 12.0 * uK, 1.0); }`, U({ tSrc: { value: null }, uT: { value: new THREE.Vector2() }, uK: { value: 1 } }), { blending: THREE.AdditiveBlending, transparent: true });
    const SS = q.shafts || 16;
    this.shaftMat = pass(`uniform sampler2D tSrc; uniform vec2 uSun; uniform float uAspect;
void main(){ vec2 d = (uSun - vUv); float L = length(d * vec2(uAspect, 1.0)); d /= max(1.0, L / 0.9);
vec2 st = d / ${SS}.0; vec2 uv = vUv + st * ign(gl_FragCoord.xy); float s = 0.0, w = 1.0;
for (int i = 0; i < ${SS}; i++) { uv += st; float r = length((uv - uSun) * vec2(uAspect, 1.0)); s += texture2D(tSrc, uv).a * w * smoothstep(0.75, 0.0, r); w *= ${(0.965 ** (24 / SS)).toFixed(4)}; }
gl_FragColor = vec4(vec3(s / ${SS}.0), 1.0); }`, U({ tSrc: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 } }));

    this.finalMat = pass(`uniform sampler2D tBloom, tAO, tShaft;
uniform float uExp, uBloom, uAO, uShaft, uVig, uSat, uCon, uGrain, uTime, uFade, uHurt, uDesat, uFocus, uDof, uAb, uAspect, uBars, uFxaa;
uniform vec3 uFlash, uTint, uLift, uShaftCol;
vec3 aces(vec3 x){ // ACES fit (Hill)
  x = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * x;
  x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * x, 0.0, 1.0); }
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 tm(vec2 uv){ vec3 c = hdr(uv) * uExp; return c / (1.0 + c); }
vec3 fxaa(vec2 uv){
  vec3 m = tm(uv); float lm = lum(m), a = lum(tm(uv + uTexel * vec2(-1.,-1.))), b = lum(tm(uv + uTexel * vec2(1.,-1.))), c = lum(tm(uv + uTexel * vec2(-1.,1.))), d = lum(tm(uv + uTexel * vec2(1.,1.)));
  float lo = min(lm, min(min(a,b),min(c,d))), hi = max(lm, max(max(a,b),max(c,d)));
  if (hi - lo < max(0.04, hi * 0.12)) return hdr(uv);
  vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
  float red = max((a + b + c + d) * 0.03125, 1.0 / 128.0);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -6.0, 6.0) * uTexel;
  vec3 A = 0.5 * (tm(uv + dir * -0.1667) + tm(uv + dir * 0.1667)), B = A * 0.5 + 0.25 * (tm(uv - dir * 0.5) + tm(uv + dir * 0.5));
  float lb = lum(B); vec3 o = (lb < lo || lb > hi) ? A : B; return o / max(1.0 - o, 0.02) / uExp; }
void main(){
  vec2 uv = vUv, cc = uv - 0.5;
  vec3 col = uFxaa > 0.5 ? fxaa(uv) : hdr(uv);
  if (uAb > 0.0) { vec2 o = cc * dot(cc, cc) * uAb * 8.0; col.r = mix(col.r, hdr(uv + o).r, 0.7); col.b = mix(col.b, hdr(uv - o).b, 0.7); }
  if (uDof > 0.0) {
    float z = linZ(texture2D(tDepth, uv).x); float coc = clamp(abs(z - uFocus) / uFocus - 0.15, 0.0, 1.5) * uDof;
    if (coc > 0.02) { vec3 s = col; float w = 1.0; float a0 = ign(gl_FragCoord.xy) * 6.28;
      for (int i = 0; i < 16; i++) { float f = sqrt((float(i) + 0.5) / 16.0), a = a0 + float(i) * 2.4; vec2 o = vec2(cos(a) / uAspect, sin(a)) * f * coc * 0.012;
        float zz = linZ(texture2D(tDepth, uv + o).x); float k = zz > z * 0.9 ? 1.0 : 0.1; s += min(hdr(uv + o).rgb, 20.0) * k; w += k; }
      col = s / w; }
  }
  if (uAO > 0.0) { float ao = texture2D(tAO, uv).r; col *= mix(1.0, ao, uAO * (1.0 - smoothstep(1.0, 4.0, lum(col)))); }
  col += texture2D(tBloom, uv).rgb * uBloom;
  if (uShaft > 0.0) col += texture2D(tShaft, uv).r * uShaftCol * uShaft;
  col *= uExp * uTint; col += uFlash;
  col = aces(col * 1.25);
  col = col * (1.0 - uLift) + uLift;
  float l = lum(col);
  col = mix(vec3(l), col, uSat * (1.0 - uDesat));
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  col = clamp((col - 0.5) * uCon + 0.5, 0.0, 1.0);
  float l2 = lum(col); // cool shadows, warm highlights
  col *= mix(vec3(0.95, 0.99, 1.06), vec3(1.03, 1.0, 0.96), smoothstep(0.15, 0.75, l2));
  float v = length(cc * vec2(1.0, 0.85));
  col *= 1.0 - uVig * smoothstep(0.3, 0.85, v);
  col = mix(col, vec3(0.55, 0.02, 0.0), uHurt * smoothstep(0.25, 0.75, v));
  col += (ign(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
  col *= 1.0 - uFade;
  if (abs(cc.y) > 0.5 - uBars) col = vec3(0.0);
  gl_FragColor = vec4(col, 1.0);
}`, U(Object.fromEntries(['tBloom', 'tAO', 'tShaft', 'uExp', 'uBloom', 'uAO', 'uShaft', 'uVig', 'uSat', 'uCon', 'uGrain', 'uTime', 'uFade', 'uHurt', 'uDesat', 'uFocus', 'uDof', 'uAb', 'uAspect', 'uBars', 'uFxaa', 'uFlash', 'uTint', 'uLift', 'uShaftCol'].map(k => [k, { value: 0 }]))));
    this.shaftCol = new THREE.Vector3(1, 0.8, 0.6);
    this.sunV = new THREE.Vector3(); this.targets = [];
  }

  rt(w, h, o = {}) {
    const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: this.type, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
    this.targets.push(t); return t;
  }
  setSize(w, h) {
    this.dispose(); this.w = w; this.h = h;
    const depth = new THREE.DepthTexture(w, h); depth.type = THREE.UnsignedIntType;
    this.main = this.rt(w, h, { depthBuffer: true, depthTexture: depth, samples: this.q.msaa || 0 });
    this.common.tColor.value = this.main.texture; this.common.tDepth.value = depth; this.common.uTexel.value.set(1 / w, 1 / h);
    if (this.q.ao) { this.ao1 = this.rt(w / 2, h / 2, { type: THREE.UnsignedByteType }); this.ao2 = this.rt(w / 2, h / 2, { type: THREE.UnsignedByteType }); }
    this.mips = []; let mw = w / 2, mh = h / 2;
    for (let i = 0; i < (this.q.bloom || 5); i++) { this.mips.push(this.rt(mw, mh)); mw /= 2; mh /= 2; }
    if (this.q.shafts) { this.skyRT = this.rt(w / 4, h / 4); this.shaftRT = this.rt(w / 4, h / 4); }
  }
  dispose() { for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); } this.targets = []; }
  draw(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  render(scene, camera, sunDir, time) {
    const r = this.r, P = this.params;
    this.common.uNear.value = camera.near; this.common.uFar.value = camera.far;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    const auto = r.autoClear; r.autoClear = false;
    if (this.q.ao) {
      const u = this.aoMat.uniforms; u.uAspect.value = camera.aspect; u.uScale.value = Math.tan(camera.fov * Math.PI / 360);
      this.draw(this.aoMat, this.ao1);
      const b = this.blurMat.uniforms;
      b.tAO.value = this.ao1.texture; b.uDir.value.set(1.5 / this.ao1.width, 0); this.draw(this.blurMat, this.ao2);
      b.tAO.value = this.ao2.texture; b.uDir.value.set(0, 1.5 / this.ao1.height); this.draw(this.blurMat, this.ao1);
    }
    this.preMat.uniforms.uThr.value = P.threshold;
    this.draw(this.preMat, this.mips[0]);
    let shaft = 0;
    if (this.q.shafts && P.shafts > 0) {
      this.sunV.copy(sunDir).multiplyScalar(500).add(camera.position).project(camera);
      const vis = this.sunV.z < 1 ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(this.sunV.x), Math.abs(this.sunV.y)), 0.9, 1.8) : 0;
      if (vis > 0) {
        shaft = P.shafts * vis;
        const d = this.downMat.uniforms; d.tSrc.value = this.mips[0].texture; d.uT.value.set(1 / this.mips[0].width, 1 / this.mips[0].height); this.draw(this.downMat, this.skyRT);
        const s = this.shaftMat.uniforms; s.tSrc.value = this.skyRT.texture; s.uSun.value.set(this.sunV.x * 0.5 + 0.5, this.sunV.y * 0.5 + 0.5); s.uAspect.value = camera.aspect;
        this.draw(this.shaftMat, this.shaftRT);
      }
    }
    for (let i = 1; i < this.mips.length; i++) {
      const d = this.downMat.uniforms, s = this.mips[i - 1]; d.tSrc.value = s.texture; d.uT.value.set(1 / s.width, 1 / s.height); this.draw(this.downMat, this.mips[i]);
    }
    for (let i = this.mips.length - 1; i > 0; i--) {
      const d = this.upMat.uniforms, s = this.mips[i]; d.tSrc.value = s.texture; d.uT.value.set(1 / s.width, 1 / s.height); d.uK.value = 0.85; this.draw(this.upMat, this.mips[i - 1]);
    }
    const f = this.finalMat.uniforms;
    f.tBloom.value = this.mips[0].texture; f.tAO.value = this.ao1?.texture || null; f.tShaft.value = this.shaftRT?.texture || null;
    f.uExp.value = P.exposure; f.uBloom.value = P.bloom * 0.35; f.uAO.value = this.q.ao ? P.ao : 0; f.uShaft.value = shaft; f.uShaftCol.value = this.shaftCol;
    f.uVig.value = P.vignette; f.uSat.value = P.sat; f.uCon.value = P.contrast; f.uGrain.value = P.grain; f.uTime.value = time; f.uFade.value = P.fade;
    f.uHurt.value = P.hurt; f.uDesat.value = P.desat; f.uFocus.value = P.focus; f.uDof.value = P.dof; f.uAb.value = P.aberr; f.uAspect.value = camera.aspect; f.uBars.value = P.bars;
    f.uFxaa.value = this.q.msaa ? 0 : 1; f.uFlash.value = P.flash; f.uTint.value = P.tint; f.uLift.value = P.lift;
    this.draw(this.finalMat, null);
    r.autoClear = auto;
  }
}
