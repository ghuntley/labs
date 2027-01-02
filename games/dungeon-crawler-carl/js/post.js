// HDR post chain: ambient occlusion, contact shadows, screen-space bounce light, haze lit by the practical lights
// and shadowed by what stands in it, floor reflections, bloom, light shafts, depth of field, filmic grade.
import * as THREE from './three.js';
import { FINITE_GLSL } from './atmos.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = `precision highp float; varying vec2 vUv;
uniform sampler2D tColor, tDepth; uniform vec2 uTexel; uniform float uNear, uFar;
float linZ(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
${FINITE_GLSL}
vec3 hdr(vec2 uv){ return finite3(texture2D(tColor, uv).rgb, vec3(0.0)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
export const MAXG = 16; // lights that glow in the haze
const WORLD = `uniform mat4 uViewInv; uniform vec3 uCam; uniform vec2 uTan;
vec3 vray(vec2 uv){ return vec3((uv * 2.0 - 1.0) * uTan, -1.0); }
vec3 wpos(vec2 uv){ return (uViewInv * vec4(vray(uv) * linZ(texture2D(tDepth, uv).x), 1.0)).xyz; }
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
    this.params = { exposure: 1, bloom: 0.5, threshold: 1.1, ao: 1, shafts: 0.5, vignette: 0.35, sat: 1.1, contrast: 1.1, grain: 0.025, fade: 0, flash: new THREE.Vector3(), tint: new THREE.Vector3(1, 1, 1), lift: new THREE.Vector3(0, 0, 0), hurt: 0, desat: 0, focus: 10, dof: 0, aberr: 0.0015, bars: 0, haze: 0, mist: 0, mistCol: new THREE.Vector3(0.05, 0.05, 0.06), refl: 0, floorY: 0, contact: 0.7, gi: 1, far: 0 };
    this.glow = { uGP: { value: Array.from({ length: MAXG }, () => new THREE.Vector4(0, -999, 0, 1)) }, uGC: { value: Array.from({ length: MAXG }, () => new THREE.Vector3()) } };
    this.world = { uViewInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uTan: { value: new THREE.Vector2() } };
    const NG = q.haze || 8, NV = q.vol || 0;
    // the lights that cast contact shadows and carve shafts through the haze, in view space
    this.keys = { uKP: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uKC: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uKSun: { value: new THREE.Vector3(0, 1, 0) } };
    this.keyLights = [];
    // Closed-form in-scattering of each point light along the view ray, plus a drifting layer of mist on the floor.
    this.hazeMat = pass(`${WORLD}
uniform vec4 uGP[${MAXG}]; uniform vec3 uGC[${MAXG}]; uniform float uHaze, uMist, uTime, uFloor; uniform vec3 uMistCol; uniform sampler2D tNoise;
uniform vec4 uKP[3]; uniform vec3 uKC[3]; uniform vec2 uProjS;
void main(){
  float d = texture2D(tDepth, vUv).x; vec3 vr = vray(vUv) * min(linZ(d), 120.0);
  vec3 w = (uViewInv * vec4(vr, 1.0)).xyz - uCam; float L = length(w); vec3 rd = w / max(L, 1e-3);
  vec3 acc = vec3(0.0), lit = vec3(0.0);
  float shade = 1.0;
${NV ? `  { // march the air around the nearest lamps; whatever stands between a sample and its lamp throws a shadow through the haze
    vec3 vd = normalize(vr); float j = ign(gl_FragCoord.xy), Lm = min(L, 22.0), seen = 0.0, full = 0.0;
    for (int k = 0; k < 2; k++) {
      vec3 lp = uKP[k].xyz; float R = uKP[k].w; if (R <= 0.0) continue;
      float b = dot(lp, vd), h2 = max(dot(lp, lp) - b * b, 0.0); if (h2 > R * R) continue;
      float hc = sqrt(R * R - h2), t0 = max(b - hc, 0.0), t1 = min(b + hc, Lm); if (t1 <= t0) continue;
      float st = (t1 - t0) / ${NV}.0, sum = 0.0, all_ = 0.0;
      for (int i = 0; i < ${NV}; i++) {
        vec3 s = vd * (t0 + (float(i) + j) * st), tl = lp - s; float dl = length(tl), vis = 1.0;
        for (int o = 1; o <= 4; o++) {
          vec3 m = s + tl * min(float(o) * 0.2, float(o) * 0.7 / max(dl, 0.1)); if (m.z > -0.2) break;
          vec2 uv = m.xy / -m.z * uProjS * 0.5 + 0.5;
          float dz = -m.z - linZ(texture2D(tDepth, uv).x);
          if (dz > 0.1 && dz < 1.2) { vis = 0.2; break; }
        }
        float fall = 1.0 - dl / R; fall = fall * fall / (1.0 + dl * dl * 0.5); sum += vis * fall; all_ += fall;
      }
      float wgt = dot(uKC[k], vec3(0.33)) * st; seen += sum * wgt; full += all_ * wgt;
      lit += uKC[k] * sum * st;
    }
    shade = mix(1.0, seen / max(full, 1e-4), clamp(full * 0.5, 0.0, 0.8));
  }` : ''}
  for (int i = 0; i < ${NG}; i++) {
    vec3 q = uGP[i].xyz - uCam; float b = dot(q, rd), R = uGP[i].w;
    float h = sqrt(max(dot(q, q) - b * b, 0.0) + 0.2);
    if (h > R) continue;
    float win = 1.0 - h / R; win *= win;
    float s = (atan((L - b) / h) + atan(b / h)) / h;
    acc += uGC[i] * s * win * (0.35 + 0.65 * exp(-h * 0.45)) * exp(-max(b, 0.0) * 0.012);
  }
  // uneven air
  vec3 mid = uCam + rd * min(L, 14.0) * 0.7;
  float n = texture2D(tNoise, mid.xz * 0.05 + vec2(mid.y * 0.04 + uTime * 0.01, uTime * 0.006)).r;
  vec3 c = (acc * shade * 0.92 + lit * 0.08) * uHaze * (0.55 + 0.9 * n);
  if (uMist > 0.0) {
    float k = 0.9, h0 = max(uCam.y - uFloor, 0.0), Lm = min(L, 45.0), dy = max(rd.y * k * Lm, -h0 * k - 0.5);
    float integ = abs(dy) > 1e-3 ? (1.0 - exp(-dy)) / dy : 1.0;
    vec3 g = uCam + rd * min(Lm, rd.y < -0.01 ? max(h0 - 0.4, 0.5) / -rd.y : 12.0);
    float m = texture2D(tNoise, g.xz * 0.035 + uTime * vec2(0.008, 0.004)).g * 0.65 + texture2D(tNoise, g.xz * 0.09 - uTime * vec2(0.006, 0.01)).b * 0.35;
    float amt = uMist * exp(-h0 * k) * integ * min(L, 60.0) * smoothstep(0.25, 0.75, m) * (1.0 - smoothstep(0.0, 0.15, rd.y) * 0.8);
    c += (uMistCol + acc * uHaze * 2.0) * (1.0 - exp(-amt));
  }
  gl_FragColor = vec4(min(c, vec3(6.0)), 1.0);
  }`, U({ ...this.world, ...this.glow, ...this.keys, uProjS: { value: new THREE.Vector2() }, uHaze: { value: 0 }, uMist: { value: 0 }, uTime: { value: 0 }, uFloor: { value: 0 }, uMistCol: { value: new THREE.Vector3() }, tNoise: { value: q.noise || null } }));

    const NR = q.refl || 16;
    // Screen-space reflections on the floor plane. The floor shader leaves 1 - reflectivity in alpha.
    this.reflMat = pass(`${WORLD}
uniform mat4 uProj; uniform float uFloor; uniform sampler2D tNoise;
void main(){
  vec4 src = texture2D(tColor, vUv); float k = 1.0 - src.a;
  if (k < 0.02) { gl_FragColor = vec4(0.0); return; }
  float z = linZ(texture2D(tDepth, vUv).x); vec3 p = vray(vUv) * z;
  vec3 w = (uViewInv * vec4(p, 1.0)).xyz;
  if (abs(w.y - uFloor) > 0.08 + z * 0.004) { gl_FragColor = vec4(0.0); return; }
  vec2 nz = texture2D(tNoise, w.xz * 0.9).rg - 0.5, nz2 = texture2D(tNoise, w.xz * 3.1).gb - 0.5;
  float rough = 1.0 - k;
  vec3 nw = normalize(vec3((nz.x + nz2.x * 0.6) * (0.03 + rough * 0.12), 1.0, (nz.y + nz2.y * 0.6) * (0.03 + rough * 0.12)));
  vec3 n = nw * mat3(uViewInv);
  vec3 v = normalize(p), r = reflect(v, n);
  float j = ign(gl_FragCoord.xy);
  r = normalize(r + n * (j - 0.3) * rough * 0.25);
  float t = 0.1 + j * 0.15, stp = 0.18 + z * 0.02, prev = 0.0; vec3 hit = vec3(0.0); float a = 0.0;
  for (int i = 0; i < ${NR}; i++) {
    vec3 s = p + r * t; vec4 c = uProj * vec4(s, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (c.w < 0.0 || uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
    float dz = -s.z - linZ(texture2D(tDepth, uv).x);
    if (dz > 0.0 && dz < stp * 2.5 + 0.4) {
      float lo = prev, hi = t;
      for (int b = 0; b < 4; b++) { float m = (lo + hi) * 0.5; vec3 sm = p + r * m; vec4 cm = uProj * vec4(sm, 1.0); vec2 um = cm.xy / cm.w * 0.5 + 0.5;
        if (-sm.z > linZ(texture2D(tDepth, um).x)) { hi = m; uv = um; } else lo = m; }
      vec2 e = smoothstep(0.0, 0.12, uv) * (1.0 - smoothstep(0.88, 1.0, uv));
      a = e.x * e.y * (1.0 - smoothstep(${(NR * 0.6).toFixed(1)}, ${NR.toFixed(1)}, float(i)));
      hit = min(hdr(uv), vec3(12.0)); break;
    }
    prev = t; t += stp; stp *= 1.22;
  }
  float fr = 0.04 + 0.96 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
  gl_FragColor = vec4(hit * a * k * mix(0.25, 1.0, fr), 1.0);
}`, U({ ...this.world, uProj: { value: new THREE.Matrix4() }, uFloor: { value: 0 }, tNoise: { value: q.noise || null } }));
    this.softMat = pass(`uniform sampler2D tSrc; uniform vec2 uDir;
void main(){ vec3 s = texture2D(tSrc, vUv).rgb * 0.3;
s += (texture2D(tSrc, vUv + uDir).rgb + texture2D(tSrc, vUv - uDir).rgb) * 0.22;
s += (texture2D(tSrc, vUv + uDir * 2.3).rgb + texture2D(tSrc, vUv - uDir * 2.3).rgb) * 0.13;
gl_FragColor = vec4(s, 1.0); }`, U({ tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }));

    const NS = q.ao || 8, NC = q.contact || 0, NGI = q.gi || 0;
    const VPOS = `uniform float uAspect, uScale;
vec3 vpos(vec2 uv){ float z = linZ(texture2D(tDepth, uv).x); return vec3((uv * 2.0 - 1.0) * vec2(uAspect, 1.0) * uScale * z, -z); }
vec2 vuv(vec3 p){ return p.xy / (-p.z * uScale * vec2(uAspect, 1.0)) * 0.5 + 0.5; }
vec3 vnorm(vec2 uv, vec3 p){
  vec3 px = vpos(uv + vec2(uTexel.x, 0.0)) - p, nx = p - vpos(uv - vec2(uTexel.x, 0.0));
  vec3 py = vpos(uv + vec2(0.0, uTexel.y)) - p, ny = p - vpos(uv - vec2(0.0, uTexel.y));
  return normalize(cross(abs(px.z) < abs(nx.z) ? px : nx, abs(py.z) < abs(ny.z) ? py : ny)); }`;
    // r: ambient visibility, g: visibility of the nearest light over a short reach (contact shadows)
    this.aoMat = pass(`${VPOS}
uniform float uRadius; uniform vec4 uKP[3]; uniform vec3 uKC[3]; uniform vec3 uKSun;
void main(){
  float d = texture2D(tDepth, vUv).x; if (d >= 0.9999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = vpos(vUv), n = vnorm(vUv, p);
  float R = uRadius * clamp(-p.z * 0.08, 0.6, 2.5);
  float sr = R / (-p.z * uScale) * 0.5;
  float j = ign(gl_FragCoord.xy), a0 = j * 6.2831, occ = 0.0;
  for (int i = 0; i < ${NS}; i++) {
    float f = (float(i) + 0.5) / ${NS}.0, a = a0 + float(i) * 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * f * sr * vec2(1.0 / uAspect, 1.0);
    vec3 v = vpos(vUv + o) - p; float vv = dot(v, v);
    occ += max(0.0, dot(v, n) - 0.02 * R) / (vv + 0.02) * step(vv, R * R * 4.0) ;
  }
  float ao = clamp(1.0 - occ * R * ${(2.2 / NS).toFixed(4)} * 0.9, 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(60.0, 120.0, -p.z));
  float vis = 1.0;
${NC ? `  if (-p.z < 30.0) {
    // lean toward whichever nearby lamp matters most here
    vec3 L = uKSun * 0.35; float wsum = 0.0;
    for (int k = 0; k < 3; k++) { vec3 t = uKP[k].xyz - p; float dl = length(t) + 1e-3; float w = uKP[k].w > 0.0 ? max(0.0, 1.0 - dl / (uKP[k].w * 1.6)) * dot(uKC[k], vec3(0.33)) : 0.0; w *= w; L += t / dl * w; wsum += w; }
    L = normalize(L + n * 0.05);
    float facing = dot(n, L);
    if (facing > 0.0) {
      float len = 0.7 + -p.z * 0.03, st = len / ${NC}.0, thick = 0.2 + -p.z * 0.02;
      vec3 s = p + n * (0.02 + -p.z * 0.003) + L * st * j;
      for (int i = 0; i < ${NC}; i++) {
        s += L * st; vec2 uv = vuv(s);
        float dz = -s.z - linZ(texture2D(tDepth, uv).x);
        if (dz > 0.01 && dz < thick) { vis = float(i) / ${NC}.0 * 0.5; break; }
      }
      vis = mix(1.0, vis, smoothstep(0.0, 0.25, facing) * (1.0 - smoothstep(18.0, 30.0, -p.z)));
    }
  }` : ''}
  gl_FragColor = vec4(ao, vis, 0.0, 1.0);
}`, U({ ...this.keys, uAspect: { value: 1 }, uScale: { value: 1 }, uRadius: { value: 0.9 } }));
    this.blurMat = pass(`uniform sampler2D tAO; uniform vec2 uDir;
void main(){ float z = linZ(texture2D(tDepth, vUv).x), w = 0.0; vec4 s = vec4(0.0);
for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float zz = linZ(texture2D(tDepth, uv).x);
  float k = exp(-float(i * i) * 0.15) * max(0.0, 1.0 - abs(zz - z) / (0.05 * z + 0.1)); s += texture2D(tAO, uv) * k; w += k; }
gl_FragColor = s / max(w, 1e-4); }`, U({ tAO: { value: null }, uDir: { value: new THREE.Vector2() } }));

    // One bounce of the light already on screen, gathered from nearby surfaces.
    this.giMat = NGI ? pass(`${VPOS}
void main(){
  float d = texture2D(tDepth, vUv).x; if (d >= 0.9999) { gl_FragColor = vec4(0.0); return; }
  vec3 p = vpos(vUv), n = vnorm(vUv, p);
  float R = 2.5 + -p.z * 0.1, sr = min(R / (-p.z * uScale) * 0.5, 0.3), a0 = ign(gl_FragCoord.xy) * 6.2831; vec3 acc = vec3(0.0);
  for (int i = 0; i < ${NGI}; i++) {
    float f = (float(i) + 0.5) / ${NGI}.0, a = a0 + float(i) * 2.39996;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * f * sr * vec2(1.0 / uAspect, 1.0);
    vec3 v = vpos(uv) - p; float vv = dot(v, v) + 1e-3; float c = max(dot(n, v) * inversesqrt(vv) - 0.1, 0.0);
    acc += min(hdr(uv), vec3(4.0)) * c * (1.0 - smoothstep(R * R * 0.3, R * R * 2.0, vv));
  }
  gl_FragColor = vec4(acc * ${(3 / NGI).toFixed(4)}, 1.0);
}`, U({ uAspect: { value: 1 }, uScale: { value: 1 } })) : null;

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

    this.finalMat = pass(`uniform sampler2D tBloom, tAO, tShaft, tHaze, tRefl, tGI; uniform float uHaze, uRefl, uContact, uGI, uFarDof;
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
  } else if (uFarDof > 0.0) { // in play only the far distance softens, so that nothing near the fight blurs
    float z = linZ(texture2D(tDepth, uv).x), coc = smoothstep(uFocus * 2.5 + 6.0, uFocus * 2.5 + 40.0, z) * uFarDof;
    if (coc > 0.03) { vec3 s = col; float w = 1.0; float a0 = ign(gl_FragCoord.xy) * 6.28;
      for (int i = 0; i < 8; i++) { float f = sqrt((float(i) + 0.5) / 8.0), a = a0 + float(i) * 2.4; vec2 o = vec2(cos(a) / uAspect, sin(a)) * f * coc * 0.006;
        float k = step(uFocus * 2.0, linZ(texture2D(tDepth, uv + o).x)); s += min(hdr(uv + o), 20.0) * k; w += k; }
      col = s / w; }
  }
  if (uGI > 0.0) { vec3 own = col / (max(col.r, max(col.g, col.b)) + 0.05); col += texture2D(tGI, uv).rgb * uGI * mix(vec3(0.4), own, 0.7) * 0.35; }
  if (uAO > 0.0) { vec2 ao = texture2D(tAO, uv).rg; float k = 1.0 - smoothstep(1.0, 4.0, lum(col)); col *= mix(1.0, ao.r, uAO * k) * mix(1.0, ao.g, uContact * k); }
  if (uRefl > 0.0) col += texture2D(tRefl, uv).rgb * uRefl * smoothstep(0.0, 0.3, 1.0 - texture2D(tColor, uv).a);
  if (uHaze > 0.0) col += texture2D(tHaze, uv).rgb * uHaze;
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
}`, U(Object.fromEntries(['tGI', 'uContact', 'uGI', 'uFarDof', 'tBloom', 'tAO', 'tShaft', 'tHaze', 'tRefl', 'uHaze', 'uRefl', 'uExp', 'uBloom', 'uAO', 'uShaft', 'uVig', 'uSat', 'uCon', 'uGrain', 'uTime', 'uFade', 'uHurt', 'uDesat', 'uFocus', 'uDof', 'uAb', 'uAspect', 'uBars', 'uFxaa', 'uFlash', 'uTint', 'uLift', 'uShaftCol'].map(k => [k, { value: 0 }]))));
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
    this.gi1 = this.gi2 = null; if (this.giMat) { this.gi1 = this.rt(w / 4, h / 4); this.gi2 = this.rt(w / 4, h / 4); }
    if (this.q.haze) this.hazeRT = this.rt(w / 2, h / 2);
    if (this.q.refl) { this.refl1 = this.rt(w / 2, h / 2); this.refl2 = this.rt(w / 2, h / 2); }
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
    const tanY = Math.tan(camera.fov * Math.PI / 360);
    for (let i = 0; i < 3; i++) {
      const l = this.keyLights[i], K = this.keys.uKP.value[i], C = this.keys.uKC.value[i];
      if (!l) { K.set(0, 0, 0, 0); C.set(0, 0, 0); continue; }
      _k.set(l.x, l.y, l.z).applyMatrix4(camera.matrixWorldInverse); K.set(_k.x, _k.y, _k.z, l.r); C.set(l.c[0], l.c[1], l.c[2]);
    }
    this.keys.uKSun.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
    if (this.gi1) {
      const u = this.giMat.uniforms; u.uAspect.value = camera.aspect; u.uScale.value = tanY; this.draw(this.giMat, this.gi1);
      const b = this.blurMat.uniforms;
      b.tAO.value = this.gi1.texture; b.uDir.value.set(2 / this.gi1.width, 0); this.draw(this.blurMat, this.gi2);
      b.tAO.value = this.gi2.texture; b.uDir.value.set(0, 2 / this.gi1.height); this.draw(this.blurMat, this.gi1);
    }
    if (this.q.ao) {
      const u = this.aoMat.uniforms; u.uAspect.value = camera.aspect; u.uScale.value = tanY;
      this.draw(this.aoMat, this.ao1);
      const b = this.blurMat.uniforms;
      b.tAO.value = this.ao1.texture; b.uDir.value.set(1.5 / this.ao1.width, 0); this.draw(this.blurMat, this.ao2);
      b.tAO.value = this.ao2.texture; b.uDir.value.set(0, 1.5 / this.ao1.height); this.draw(this.blurMat, this.ao1);
    }
    const haze = this.q.haze && (P.haze > 0 || P.mist > 0), refl = this.q.refl && P.refl > 0;
    if (haze || refl) {
      const ty = Math.tan(camera.fov * Math.PI / 360);
      this.world.uViewInv.value.copy(camera.matrixWorld); this.world.uCam.value.setFromMatrixPosition(camera.matrixWorld); this.world.uTan.value.set(ty * camera.aspect, ty);
    }
    if (haze) {
      const u = this.hazeMat.uniforms; u.uHaze.value = P.haze; u.uMist.value = P.mist; u.uMistCol.value.copy(P.mistCol); u.uTime.value = time; u.uFloor.value = P.floorY; u.uProjS.value.set(1 / (tanY * camera.aspect), 1 / tanY);
      this.draw(this.hazeMat, this.hazeRT);
    }
    if (refl) {
      const u = this.reflMat.uniforms; u.uProj.value.copy(camera.projectionMatrix); u.uFloor.value = P.floorY;
      this.draw(this.reflMat, this.refl1);
      const s = this.softMat.uniforms;
      s.tSrc.value = this.refl1.texture; s.uDir.value.set(1 / this.refl1.width, 0); this.draw(this.softMat, this.refl2);
      s.tSrc.value = this.refl2.texture; s.uDir.value.set(0, 1.6 / this.refl1.height); this.draw(this.softMat, this.refl1);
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
    f.tHaze.value = this.hazeRT?.texture || null; f.uHaze.value = haze ? 1 : 0; f.tRefl.value = this.refl1?.texture || null; f.uRefl.value = refl ? P.refl : 0;
    f.tBloom.value = this.mips[0].texture; f.tAO.value = this.ao1?.texture || null; f.tShaft.value = this.shaftRT?.texture || null;
    f.tGI.value = this.gi1?.texture || null; f.uGI.value = this.gi1 ? P.gi : 0; f.uContact.value = this.q.contact ? P.contact : 0; f.uFarDof.value = P.far;
    f.uExp.value = P.exposure; f.uBloom.value = P.bloom * 0.35; f.uAO.value = this.q.ao ? P.ao : 0; f.uShaft.value = shaft; f.uShaftCol.value = this.shaftCol;
    f.uVig.value = P.vignette; f.uSat.value = P.sat; f.uCon.value = P.contrast; f.uGrain.value = P.grain; f.uTime.value = time; f.uFade.value = P.fade;
    f.uHurt.value = P.hurt; f.uDesat.value = P.desat; f.uFocus.value = P.focus; f.uDof.value = P.dof; f.uAb.value = P.aberr; f.uAspect.value = camera.aspect; f.uBars.value = P.bars;
    f.uFxaa.value = this.q.msaa ? 0 : 1; f.uFlash.value = P.flash; f.uTint.value = P.tint; f.uLift.value = P.lift;
    this.draw(this.finalMat, null);
    r.autoClear = auto;
  }
}
const _k = new THREE.Vector3();
