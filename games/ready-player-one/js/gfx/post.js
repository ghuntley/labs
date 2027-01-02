// HDR post chain: ambient occlusion, contact shadows, bounced light, volumetric light, bloom, light shafts, depth of field, ACES grade.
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
    this.params = { exposure: 1, bloom: 0.5, threshold: 1.1, ao: 1, shafts: 0.5, vignette: 0.35, sat: 1.08, contrast: 1.06, grain: 0.025, fade: 0, flash: new THREE.Vector3(), tint: new THREE.Vector3(1, 1, 1), lift: new THREE.Vector3(0, 0, 0), hurt: 0, desat: 0, focus: 10, dof: 0, lens: 1, contact: 0.6, gi: 0.35, vol: 0, volFar: 80, volBase: 0, volFall: 0.05, halo: 1, aberr: 0.0015, bars: 0 };

    const NS = q.ao || 8, NC = q.contact || 6, NV = q.vol || 6, ND = q.dof || 8, GI = !!q.gi && hdr, NL = Math.min(6, (q.lamps || 2) + 1);
    this.gi = GI; this.nl = NL;
    // Everything the screen-space passes need to find their way back into the world.
    this.view = { uProj: { value: new THREE.Vector4(1, 1, 0, 0) }, uCam: { value: new THREE.Matrix4() }, uSunV: { value: new THREE.Vector3() }, uSunW: { value: new THREE.Vector3() },
      tShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uHasShadow: { value: 0 }, uReach: { value: 1 } };
    const V = o => ({ ...this.common, ...this.view, ...o });
    const VIEW = `uniform vec4 uProj; uniform mat4 uCam, uShadowM; uniform vec3 uSunV, uSunW; uniform sampler2D tShadow; uniform float uHasShadow, uReach;
vec3 rayV(vec2 uv){ return vec3((uv * 2.0 - 1.0 + uProj.zw) * uProj.xy, -1.0); }
vec3 vpos(vec2 uv){ return rayV(uv) * linZ(texture2D(tDepth, uv).x); }
vec2 toUv(vec3 p){ return (p.xy / -p.z / uProj.xy - uProj.zw) * 0.5 + 0.5; }
float sunVis(vec3 w){
  if (uHasShadow < 0.5) return 1.0;
  vec3 s = (uShadowM * vec4(w, 1.0)).xyz;
  if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  return step(s.z - 0.002, dot(texture2D(tShadow, s.xy), vec4(1.0 / 16777216.0, 1.0 / 65536.0, 1.0 / 256.0, 1.0) * (255.0 / 256.0)));
}
`;
    // Ambient occlusion, contact shadows and (on the upper tiers) one bounce of light gathered from the screen.
    this.aoMat = pass(VIEW + `uniform float uRadius, uContact;
void main(){
  float d = texture2D(tDepth, vUv).x; if (d >= 0.9999) { gl_FragColor = vec4(${GI ? '0.0, 0.0, 0.0, 1.0' : '1.0'}); return; }
  vec3 p = vpos(vUv);
  vec3 px = vpos(vUv + vec2(uTexel.x, 0.0)) - p, nx = p - vpos(vUv - vec2(uTexel.x, 0.0));
  vec3 py = vpos(vUv + vec2(0.0, uTexel.y)) - p, ny = p - vpos(vUv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(px.z) < abs(nx.z) ? px : nx, abs(py.z) < abs(ny.z) ? py : ny));
  float z = -p.z, R = uRadius * uReach * clamp(z / uReach * 0.08, 0.6, 2.5);
  float sr = min(R / (z * uProj.y) * 0.5, 0.25);
  vec2 asp = vec2(uProj.x / uProj.y, 1.0);
  float j = ign(gl_FragCoord.xy), a0 = j * 6.2831, occ = 0.0; vec3 gi = vec3(0.0);
  for (int i = 0; i < ${NS}; i++) {
    float f = (float(i) + 0.5) / ${NS}.0, a = a0 + float(i) * 2.39996;
    vec2 dir = vec2(cos(a), sin(a)) / asp;
    vec3 v = vpos(vUv + dir * f * sr) - p; float vv = dot(v, v);
    occ += max(0.0, dot(v, n) - 0.02 * R) / (vv + 0.02 * uReach * uReach) * step(vv, R * R * 4.0);
    ${GI ? `if (i % 2 == 0) { vec2 o = vUv + vec2(-sin(a), cos(a)) / asp * (0.3 + f) * sr * 3.0; vec3 w = vpos(o) - p; float ww = dot(w, w) + 1e-4;
      float c = max(dot(w, n) * inversesqrt(ww), 0.0) * (1.0 - smoothstep(R * R * 4.0, R * R * 60.0, ww));
      gi += min(hdr(o), vec3(6.0)) * c; }` : ''}
  }
  float ao = clamp(1.0 - occ * R * ${(2.2 / NS).toFixed(4)} * 0.9, 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(60.0, 120.0, z / uReach));
  // contact shadow: a short march toward the sun through the depth buffer
  float cs = 1.0, nl = dot(n, uSunV);
  if (uContact > 0.0 && nl > 0.05 && z < 45.0 * uReach) {
    vec3 w = (uCam * vec4(p + n * 0.05 * uReach, 1.0)).xyz;
    if (sunVis(w) > 0.5) {
      float len = (0.35 + z / uReach * 0.02) * uReach, st = len / ${NC}.0; vec3 o = p + n * (0.01 * uReach + z * 0.002);
      for (int i = 0; i < ${NC}; i++) {
        vec3 s = o + uSunV * st * (float(i) + j + 0.3); vec2 uv = toUv(s);
        float dz = -s.z - linZ(texture2D(tDepth, uv).x);
        if (dz > 0.004 * uReach + z * 0.0015 && dz < 0.12 * uReach + z * 0.01) { cs = float(i) / ${NC}.0 * 0.6; break; }
      }
      cs = mix(1.0, cs, uContact * (1.0 - smoothstep(25.0, 45.0, z / uReach)) * smoothstep(0.05, 0.3, nl));
    }
  }
  gl_FragColor = ${GI ? `vec4(gi / ${Math.ceil(NS / 2)}.0, ao * cs)` : 'vec4(ao * cs, 0.0, 0.0, 1.0)'};
}`, V({ uRadius: { value: 0.9 }, uContact: { value: 0.6 } }));
    const BR = q.lean ? 2 : 3;
    this.blurMat = pass(`uniform sampler2D tAO; uniform vec2 uDir;
void main(){ float z = linZ(texture2D(tDepth, vUv).x), w = 0.0; vec4 s = vec4(0.0);
for (int i = -${BR}; i <= ${BR}; i++) { vec2 uv = vUv + uDir * float(i); float zz = linZ(texture2D(tDepth, uv).x);
  float k = exp(-float(i * i) * 0.15) * max(0.0, 1.0 - abs(zz - z) / (0.05 * z + 0.1)); s += texture2D(tAO, uv) * k; w += k; }
gl_FragColor = s / max(w, 1e-4); }`, U({ tAO: { value: null }, uDir: { value: new THREE.Vector2() } }));

    // Volumetric light: sunlight scattered by the air wherever the shadow map lets it through, and halos around lamps.
    this.volMat = pass(VIEW + `uniform vec3 uSunC; uniform vec4 uVol; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform sampler2D tNoise; uniform float uTime;
void main(){
  float d = texture2D(tDepth, vUv).x; vec3 rv = rayV(vUv); float z = d >= 0.9999 ? 1e5 : linZ(d);
  vec3 cam = uCam[3].xyz, rd = normalize(mat3(uCam) * rv); float L = z * length(rv);
  vec3 acc = vec3(0.0);
  ${q.vol ? `if (uVol.x > 0.0) {
    float far = min(L, uVol.y), st = far / ${NV}.0, t = st * ign(gl_FragCoord.xy), s = 0.0;
    for (int i = 0; i < ${NV}; i++) {
      vec3 w = cam + rd * t;
      float dens = exp(-max(w.y - uVol.z, 0.0) * uVol.w);
      ${NV > 10 ? 'dens *= 0.6 + 0.8 * textureLod(tNoise, w.xz / uReach * 0.02 + w.y * 0.01 / uReach + uTime * 0.004, 0.0).r;' : ''}
      s += sunVis(w) * dens; t += st;
    }
    float mu = dot(rd, uSunW), g = 0.65, ph = min((1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.12, 1.6) + 0.12;
    acc += uSunC * (1.0 - exp(-s * st * uVol.x)) * ph;
  }` : ''}
  for (int i = 0; i < ${NL}; i++) { // closed-form in-scattering of a point light along the ray
    if (uLP[i].w <= 0.0) continue;
    vec3 o = uLP[i].xyz - cam; float b = dot(o, rd), h = sqrt(max(dot(o, o) - b * b, 0.0) + 1.0);
    float I = (atan((L - b) / h) - atan(-b / h)) / h;
    acc += uLC[i] * I * (1.0 - smoothstep(uLP[i].w * 0.1, uLP[i].w * 0.4, h));
  }
  gl_FragColor = vec4(acc, 1.0);
}`, V({ uSunC: { value: new THREE.Vector3() }, uVol: { value: new THREE.Vector4() }, uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) }, tNoise: { value: null }, uTime: { value: 0 } }));
    // A soft copy of the frame for the gentle depth of field kept during play.
    this.softMat = pass(`uniform vec2 uT; uniform float uFocus;
void main(){ vec4 s = vec4(0.0);
for (int i = 0; i < 4; i++) { vec2 uv = vUv + uT * vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); float z = linZ(texture2D(tDepth, uv).x);
  float k = smoothstep(uFocus * 2.0, uFocus * 5.0, z) + 0.001; s += vec4(min(hdr(uv), vec3(12.0)) * k, k); }
gl_FragColor = s * 0.25; }`, U({ uT: { value: new THREE.Vector2() }, uFocus: { value: 10 } }));
    this.softBlur = pass(`uniform sampler2D tSrc; uniform vec2 uT;
void main(){ vec4 s = texture2D(tSrc, vUv) * 0.2;
for (int i = 0; i < ${q.lean ? 4 : 8}; i++) { float a = float(i) * ${(6.2832 / (q.lean ? 4 : 8)).toFixed(4)}; s += texture2D(tSrc, vUv + vec2(cos(a), sin(a)) * uT) * ${(0.8 / (q.lean ? 4 : 8)).toFixed(4)}; }
gl_FragColor = s; }`, U({ tSrc: { value: null }, uT: { value: new THREE.Vector2() } }));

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

    this.finalMat = pass(`uniform sampler2D tBloom, tAO, tShaft, tVol, tSoft; uniform float uGI, uVol, uLens, uReach;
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
  if (uLens > 0.0) { // play: only the far distance softens
    float z = linZ(texture2D(tDepth, uv).x), c = smoothstep(max(uFocus * 3.0, 18.0 * uReach), max(uFocus * 14.0, 110.0 * uReach), z) * uLens;
    if (c > 0.01) { vec4 s = texture2D(tSoft, uv); col = mix(col, s.rgb / max(s.a, 1e-3), c * smoothstep(0.0, 0.3, s.a)); }
  }
  if (uDof > 0.0) {
    float z = linZ(texture2D(tDepth, uv).x); float coc = clamp(abs(z - uFocus) / uFocus - 0.15, 0.0, 1.5) * uDof;
    if (coc > 0.02) { vec3 s = col; float w = 1.0; float a0 = ign(gl_FragCoord.xy) * 6.28;
      for (int i = 0; i < ${ND}; i++) { float f = sqrt((float(i) + 0.5) / ${ND}.0), a = a0 + float(i) * 2.4; vec2 o = vec2(cos(a) / uAspect, sin(a)) * f * coc * 0.012;
        float zz = linZ(texture2D(tDepth, uv + o).x); float k = zz > z * 0.9 ? 1.0 : 0.1; s += min(hdr(uv + o).rgb, 20.0) * k; w += k; }
      col = s / w; }
  }
  if (uAO > 0.0) { vec4 A = texture2D(tAO, uv); float ao = ${GI ? 'A.a' : 'A.r'}, keep = 1.0 - smoothstep(1.0, 4.0, lum(col));
${GI ? 'vec3 alb = clamp(col / (lum(col) + 0.08), 0.0, 2.0) * 0.35; col += A.rgb * alb * uGI * keep;' : ''}
    col *= mix(1.0, ao, uAO * keep); }
  if (uVol > 0.0) col += texture2D(tVol, uv).rgb * uVol;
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
}`, U(Object.fromEntries(['tBloom', 'tAO', 'tShaft', 'tVol', 'tSoft', 'uGI', 'uVol', 'uLens', 'uReach', 'uExp', 'uBloom', 'uAO', 'uShaft', 'uVig', 'uSat', 'uCon', 'uGrain', 'uTime', 'uFade', 'uHurt', 'uDesat', 'uFocus', 'uDof', 'uAb', 'uAspect', 'uBars', 'uFxaa', 'uFlash', 'uTint', 'uLift', 'uShaftCol'].map(k => [k, { value: 0 }]))));
    this.shaftCol = new THREE.Vector3(1, 0.8, 0.6); this.volCol = new THREE.Vector3();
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
    const div = this.q.lean ? 3 : 2, at = this.gi ? {} : { type: THREE.UnsignedByteType };
    if (this.q.ao) { this.ao1 = this.rt(w / div, h / div, at); this.ao2 = this.rt(w / div, h / div, at); }
    this.vol1 = this.rt(w / 4, h / 4); this.vol2 = this.rt(w / 4, h / 4);
    this.soft1 = this.rt(w / div, h / div); this.soft2 = this.rt(w / div, h / div);
    this.mips = []; let mw = w / div, mh = h / div;
    for (let i = 0; i < (this.q.bloom || 5); i++) { this.mips.push(this.rt(mw, mh)); mw /= 2; mh /= 2; }
    if (this.q.shafts) { this.skyRT = this.rt(w / 4, h / 4); this.shaftRT = this.rt(w / 4, h / 4); }
  }
  dispose() { for (const t of this.targets) { t.depthTexture?.dispose(); t.dispose(); } this.targets = []; }
  draw(mat, target) { this.tri.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  /** light: { sun, lamps, reach, noise } */
  render(scene, camera, sunDir, time, light = {}) {
    const r = this.r, P = this.params;
    this.common.uNear.value = camera.near; this.common.uFar.value = camera.far;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    const auto = r.autoClear; r.autoClear = false;
    const e = camera.projectionMatrix.elements, v = this.view, sm = light.sun?.castShadow && light.sun.shadow.map, reach = light.reach || 1;
    v.uProj.value.set(1 / e[0], 1 / e[5], e[8], e[9]); v.uCam.value.copy(camera.matrixWorld);
    v.uSunW.value.copy(sunDir); v.uSunV.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
    v.uHasShadow.value = sm ? 1 : 0; v.tShadow.value = sm ? sm.texture : null; if (sm) v.uShadowM.value.copy(light.sun.shadow.matrix); v.uReach.value = reach;
    const blur = (A, B, k) => { const b = this.blurMat.uniforms; b.tAO.value = A.texture; b.uDir.value.set(k / A.width, 0); this.draw(this.blurMat, B); b.tAO.value = B.texture; b.uDir.value.set(0, k / A.height); this.draw(this.blurMat, A); };
    if (this.q.ao) { this.aoMat.uniforms.uContact.value = P.contact; this.draw(this.aoMat, this.ao1); blur(this.ao1, this.ao2, 1.5); }
    let vol = 0;
    {
      const u = this.volMat.uniforms; let n = 0;
      for (const l of light.lamps || []) {
        if (n >= this.nl) break; if (l.intensity <= 0.01) continue;
        u.uLP.value[n].set(l.position.x, l.position.y, l.position.z, l.distance || 16); u.uLC.value[n].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * 0.0007 * P.halo); n++;
      }
      for (let i = n; i < this.nl; i++) u.uLP.value[i].w = 0;
      const sunV = this.q.vol && sm ? P.vol : 0;
      u.uVol.value.set(sunV / reach, P.volFar * reach, P.volBase, P.volFall / reach); u.uSunC.value.copy(this.volCol); u.tNoise.value = light.noise || null; u.uTime.value = time;
      if (n || sunV > 0) { this.draw(this.volMat, this.vol1); blur(this.vol1, this.vol2, 1); vol = 1; }
    }
    const lens = P.lens * (1 - Math.min(1, P.dof * 2));
    if (lens > 0.01) {
      const u = this.softMat.uniforms; u.uT.value.set(1 / this.w, 1 / this.h); u.uFocus.value = Math.max(P.focus, 6 * reach); this.draw(this.softMat, this.soft1);
      const b = this.softBlur.uniforms; b.tSrc.value = this.soft1.texture; const k = Math.max(1, this.h / 700); b.uT.value.set(k / this.soft1.width, k / this.soft1.height); this.draw(this.softBlur, this.soft2);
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
    f.tVol.value = this.vol1.texture; f.uVol.value = vol; f.tSoft.value = this.soft2.texture; f.uLens.value = lens > 0.01 ? lens * 0.7 : 0; f.uGI.value = P.gi; f.uReach.value = reach;
    f.tBloom.value = this.mips[0].texture; f.tAO.value = this.ao1?.texture || null; f.tShaft.value = this.shaftRT?.texture || null;
    f.uExp.value = P.exposure; f.uBloom.value = P.bloom * 0.35; f.uAO.value = this.q.ao ? P.ao : 0; f.uShaft.value = shaft; f.uShaftCol.value = this.shaftCol;
    f.uVig.value = P.vignette; f.uSat.value = P.sat; f.uCon.value = P.contrast; f.uGrain.value = P.grain; f.uTime.value = time; f.uFade.value = P.fade;
    f.uHurt.value = P.hurt; f.uDesat.value = P.desat; f.uFocus.value = P.focus; f.uDof.value = P.dof; f.uAb.value = P.aberr; f.uAspect.value = camera.aspect; f.uBars.value = P.bars;
    f.uFxaa.value = this.q.msaa ? 0 : 1; f.uFlash.value = P.flash; f.uTint.value = P.tint; f.uLift.value = P.lift;
    this.draw(this.finalMat, null);
    r.autoClear = auto;
  }
}
