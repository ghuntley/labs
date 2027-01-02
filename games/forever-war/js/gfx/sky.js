// Sky dome: photographed skies, or a procedural starfield with galaxy,
// collapsar lensing and lit planets. Also bakes the lighting probe.
import * as THREE from './three.js';
import { SKIES, SKY_K } from './skydata.js';
import { texture } from './assets.js';
import { G, noiseTexture } from './materials.js';

const U = v => ({ value: v });
const FRAG = `
precision highp float;
varying vec3 vDir;
uniform sampler2D tSky, tNoise;
uniform float uMode, uCrop, uRot, uGain, uTime, uProbe, uStars, uHaze, uCloud;
uniform vec3 uTint, uGround, uSunDir, uSunCol, uHazeCol, uTop, uHor;
uniform vec4 uSun; // size, glow, disc, unused
uniform vec4 uGal; uniform vec3 uGalCol; uniform vec4 uGalC;
uniform vec4 uHole; uniform vec3 uHoleCol;
uniform vec4 uPl; uniform vec3 uPlA, uPlB, uPlAtm; uniform float uPlKind;
uniform vec4 uNeb; uniform vec3 uNebA, uNebB;
uniform sampler2D tHdri; uniform vec4 uHdri; uniform vec3 uHdriAvg; // crop, rotation, strength; mean radiance
#define PI 3.14159265
float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
float fbm3(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { s += a * vn(p); p = p * 2.03 + 11.7; a *= 0.5; } return s / 0.875; }

vec3 stars(vec3 d, float sc, float th){
  vec3 p = d * sc, i = floor(p), f = fract(p) - 0.5; vec3 h = h33(i);
  if (h.x < th) return vec3(0);
  vec3 o = (h33(i + 7.1) - 0.5) * 0.6; float r = length(f - o);
  float b = pow((h.x - th) / (1.0 - th), 6.0) * 6.0 + 0.15;
  vec3 c = mix(vec3(1.0, 0.75, 0.55), vec3(0.65, 0.8, 1.0), h.y);
  return c * b * smoothstep(0.16, 0.0, r);
}
vec3 space(vec3 d){
  vec3 c = vec3(0.0);
  float g = dot(d, uGal.xyz);
  if (uGal.w > 0.0) {
    float band = exp(-g * g * 18.0);
    float n = fbm(d * 4.0 + 3.0), dust = smoothstep(0.45, 0.7, fbm(d * 7.0 + 9.0)) * exp(-g * g * 60.0);
    c += uGalCol * band * (0.3 + 1.4 * n * n) * (1.0 - dust * 0.8) * uGal.w;
    if (uProbe < 0.5) c += stars(d, 420.0, 0.93) * band * uGal.w * 0.6;
  }
  if (uGalC.w > 0.0) { // a galaxy seen from outside
    vec3 n = normalize(uGalC.xyz), t = normalize(cross(n, vec3(0.3, 1.0, 0.2))), b = cross(n, t);
    float k = dot(d, n);
    if (k > 0.5) { vec2 q = vec2(dot(d, t), dot(d, b)) / k / uGalC.w; q = mat2(0.94, 0.34, -0.34, 0.94) * q; q.y *= 2.4; float r = length(q), a = atan(q.y, q.x);
      float n2 = fbm(vec3(q * 6.0, 1.0)), n3 = fbm(vec3(q * 18.0, 4.0));
      float arms = pow(0.5 + 0.5 * sin(a * 2.0 + log(r + 0.05) * 8.0 + n2 * 3.0), 2.0);
      float lane = smoothstep(0.02, 0.12, abs(q.y + (n2 - 0.5) * 0.12));
      float disc = exp(-r * 3.5) * (0.15 + arms * (0.4 + n3 * 1.6)) * mix(0.25, 1.0, lane);
      c += mix(vec3(0.55, 0.68, 1.0), vec3(1.0, 0.82, 0.6), exp(-r * 5.0)) * (disc * 1.1 + exp(-r * 9.0) * 0.9 * mix(0.5, 1.0, lane)) * smoothstep(1.3, 0.6, r);
      if (uProbe < 0.5) c += stars(d, 500.0, 0.9) * exp(-r * 3.0) * 1.5; }
  }
  if (uNeb.w > 0.0) { float m = smoothstep(0.2, 1.0, dot(d, uNeb.xyz) * 0.5 + 0.5); float n = fbm(d * 2.5 + 20.0), n2 = fbm(d * 5.0 + n * 2.0);
    c += mix(uNebA, uNebB, smoothstep(0.35, 0.65, n2)) * pow(smoothstep(0.35, 0.85, n * 0.6 + n2 * 0.5), 2.0) * m * uNeb.w; }
  if (uProbe < 0.5) c += (stars(d, 220.0, 0.93) + stars(d, 400.0, 0.94) * 0.5) * uStars;
  return c;
}
vec3 planet(vec3 d, vec3 bg){
  if (uPl.w <= 0.0) return bg;
  vec3 n = normalize(uPl.xyz); float R = uPl.w; // angular radius (sin)
  float dist = 1.0 / R; vec3 C = n * dist; float b = dot(d, C); float h = b * b - (dist * dist - 1.0);
  vec3 col = bg;
  float closest = sqrt(max(dist * dist - b * b, 0.0));
  if (b > 0.0) {
    if (h > 0.0) {
      vec3 p = d * (b - sqrt(h)); vec3 N = normalize(p - C);
      vec3 q = N * 2.2 + uPlKind * 3.1;
      float f = fbm(q), f2 = fbm(q * 4.0);
      vec3 alb;
      if (uPlKind < 1.5) alb = mix(uPlA, uPlB, smoothstep(0.35, 0.65, f * 0.7 + f2 * 0.3)); // rock
      else if (uPlKind < 2.5) { float cl = smoothstep(0.35, 0.7, fbm(q * vec3(1.0, 2.0, 1.0) + f)); alb = mix(uPlA, uPlB, cl); } // cloud
      else if (uPlKind < 3.5) { float land = smoothstep(0.5, 0.53, f); alb = mix(uPlA, uPlB * (0.7 + 0.6 * f2), land); alb = mix(alb, vec3(0.9), smoothstep(0.5, 0.75, fbm(q * 1.7 + 5.0)) * 0.85); alb = mix(alb, vec3(0.9), smoothstep(0.8, 0.9, abs(N.y))); }
      else alb = mix(uPlA, uPlB, 0.5 + 0.5 * sin(N.y * 18.0 + f * 5.0));
      float l = max(dot(N, uSunDir), 0.0);
      float rim = pow(1.0 - max(dot(N, -d), 0.0), 3.0);
      col = alb * (l * 1.6 + 0.004) + uPlAtm * rim * smoothstep(-0.2, 0.4, dot(N, uSunDir)) * 1.5;
    }
    float halo = exp(-max(closest - 1.0, 0.0) * 28.0) * step(1.0, closest);
    vec3 cp = normalize(d * b - C);
    col += uPlAtm * halo * smoothstep(-0.3, 0.5, dot(cp, uSunDir)) * 1.2;
  }
  return col;
}
void main(){
  vec3 d = normalize(vDir); vec3 c;
  float sd = max(dot(d, uSunDir), 0.0);
  if (uMode < 0.5) {
    float u = atan(d.z, d.x) / (2.0 * PI) + 0.5 + uRot; float v = acos(clamp(d.y, -1.0, 1.0)) / PI;
    vec3 e = textureLod(tSky, vec2(u, min(v, uCrop - 0.004) / uCrop), 0.0).rgb; e = pow(e, vec3(2.2)); e = min(e, 0.985);
    c = ${SKY_K.toFixed(2)} * e / (1.0 - e) * uTint * uGain;
    c = mix(c, uGround, smoothstep(0.0, -0.12, d.y));
    if (uProbe < 0.5) c += uSunCol * (smoothstep(1.0 - uSun.x, 1.0 - uSun.x * 0.6, sd) * uSun.z + pow(sd, 300.0) * uSun.y);
  } else if (uMode < 1.5) {
    vec3 dd = d; float shadow = 1.0; vec3 ring = vec3(0);
    if (uHole.w > 0.0) {
      vec3 n = normalize(uHole.xyz); float k = dot(d, n); float ang = acos(clamp(k, -1.0, 1.0)); float R = uHole.w;
      if (ang < R * 8.0) {
        vec3 t = normalize(d - n * k + 1e-6); float bend = R * R * 1.6 / max(ang, R * 0.5);
        float a2 = ang - bend; dd = normalize(n * cos(a2) + t * sin(a2));
        shadow = smoothstep(R * 0.98, R * 1.04, ang);
        ring = uHoleCol * (exp(-pow((ang - R * 1.08) / (R * 0.05), 2.0)) * 3.0 + exp(-max(ang - R, 0.0) / (R * 0.5)) * 0.25 * shadow);
        // thin accretion disc
        vec3 ax = normalize(cross(n, vec3(0.2, 1.0, 0.1)) * 0.25 + vec3(0.1, 1.0, 0.0));
        float dn = dot(d, ax); vec3 C = n * 10.0; float tt = dot(C, ax) / (abs(dn) < 1e-4 ? 1e-4 : dn);
        if (tt > 0.0) { vec3 p = d * tt - C; float rr = length(p) / (10.0 * R);
          if (rr > 1.4 && rr < 5.0 && (tt < 10.0 || ang > R)) { float a = atan(p.z, p.x); float s = fbm3(vec3(rr * 6.0, cos(a + uTime * 0.05) * 2.0, sin(a + uTime * 0.05) * 2.0));
            float I = smoothstep(1.4, 1.8, rr) * smoothstep(5.0, 2.0, rr) * (0.3 + s * 1.4) * (0.7 + 0.5 * sin(a)); ring += uHoleCol * I * 1.5; shadow *= 1.0 - clamp(I, 0.0, 0.8); } }
      }
    }
    c = space(dd) * shadow + ring;
    c = planet(d, c);
    if (uProbe < 0.5) c += uSunCol * (smoothstep(1.0 - uSun.x, 1.0 - uSun.x * 0.5, sd) * uSun.z + (pow(sd, 2000.0) * 4.0 + pow(sd, 120.0) * 0.3 + pow(sd, 12.0) * 0.03) * uSun.y);
    else c += uSunCol * pow(sd, 8.0) * 0.05 * uSun.y;
    c *= uGain;
    c = mix(c, uGround, smoothstep(0.0, -0.08, d.y) * step(0.0001, dot(uGround, vec3(1))));
  } else { // gradient dome with optional cloud deck
    float y = max(d.y, 0.0);
    c = mix(uHor, uTop, pow(y, 0.55));
    if (uCloud > 0.0 && d.y > 0.0) { vec2 q = d.xz / (d.y + 0.08); float n = fbm(vec3(q * 0.8 + uTime * 0.004, 2.0)); c *= mix(1.0, 0.45 + 1.1 * n, uCloud * smoothstep(0.0, 0.25, d.y)); }
    c += uSunCol * (pow(sd, 6.0) * 0.25 + pow(sd, 60.0) * 0.5) * uSun.y;
    if (uProbe < 0.5) c += uSunCol * smoothstep(1.0 - uSun.x, 1.0 - uSun.x * 0.6, sd) * uSun.z;
    if (uStars > 0.0 && uProbe < 0.5) c += stars(d, 200.0, 0.93) * uStars * smoothstep(0.05, 0.4, d.y);
    c = planet(d, c);
    c = mix(c, uGround, smoothstep(0.0, -0.1, d.y)) * uGain;
  }
  if (uHaze > 0.0) c = mix(c, uHazeCol + uSunCol * pow(sd, 8.0) * 0.15 * uSun.y, uHaze * exp(-max(d.y, 0.0) * 9.0));
  if (uProbe > 0.5 && uHdri.z > 0.0) { // structure of a photographed HDRI over a painted sky, keeping its overall level
    float u = atan(d.z, d.x) / (2.0 * PI) + 0.5 + uHdri.y; float v = acos(clamp(uHdri.x < 1.0 ? abs(d.y) : d.y, -1.0, 1.0)) / PI;
    vec3 e = min(pow(textureLod(tHdri, vec2(u, min(v, uHdri.x - 0.004) / uHdri.x), 0.0).rgb, vec3(2.2)), 0.985);
    vec3 rel = ${SKY_K.toFixed(2)} * e / (1.0 - e) / uHdriAvg; rel = rel / (1.0 + rel * 0.08) * 1.08 + 0.12;
    c *= mix(vec3(1.0), rel, uHdri.z * (uHdri.x < 1.0 ? smoothstep(-0.3, 0.1, d.y) : 1.0));
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const col = (c, k = 1) => new THREE.Color(c ?? 0).multiplyScalar(k);
const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)); };
export { dir as skyDir };
// The photographed HDRI that lights a sky.
export function hdriFor(o = {}) {
  if (o.env || o.sky) return o.env || o.sky;
  if (o.hdri) return o.hdri;
  if (o.mode === 'space') return 'p_studio';
  const c = new THREE.Color(o.top ?? 0x335577);
  return (o.el ?? 35) < 20 ? 'p_dusk' : c.r + c.g + c.b < 0.1 ? 'p_night' : 'p_cloud';
}

export class Sky {
  constructor() {
    this.u = {
      tSky: U(null), tHdri: U(null), uHdri: U(new THREE.Vector4()), uHdriAvg: U(new THREE.Vector3(1, 1, 1)), tNoise: U(noiseTexture()), uMode: U(2), uCrop: U(1), uRot: U(0), uGain: U(1), uTime: G.uTime, uProbe: U(0), uStars: U(1), uHaze: U(0), uCloud: U(0),
      uTint: U(new THREE.Color(1, 1, 1)), uGround: U(new THREE.Color()), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(new THREE.Color()), uHazeCol: U(new THREE.Color()),
      uTop: U(new THREE.Color()), uHor: U(new THREE.Color()), uSun: U(new THREE.Vector4()), uGal: U(new THREE.Vector4(0, 1, 0, 0)), uGalCol: U(new THREE.Color()), uGalC: U(new THREE.Vector4(0, 1, 0, 0)),
      uHole: U(new THREE.Vector4(0, 1, 0, 0)), uHoleCol: U(new THREE.Color()), uPl: U(new THREE.Vector4(0, 1, 0, 0)), uPlA: U(new THREE.Color()), uPlB: U(new THREE.Color()), uPlAtm: U(new THREE.Color()), uPlKind: U(1),
      uNeb: U(new THREE.Vector4(0, 1, 0, 0)), uNebA: U(new THREE.Color()), uNebB: U(new THREE.Color()),
    };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }', fragmentShader: FRAG });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.sunDir = new THREE.Vector3(0, 1, 0);
  }

  // o: { sky:'clear'|null, mode:'space'|'grad', az, el, sun:[color, power], ... }
  async set(o) {
    const u = this.u, info = o.sky && SKIES[o.sky];
    const az = o.az ?? 30;
    let el = o.el ?? 35;
    if (info) {
      const t = await texture(`sky/${o.sky}.webp`, { srgb: false, max: 4096 });
      t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
      u.tSky.value = t; u.uMode.value = 0; u.uCrop.value = info.crop; u.uRot.value = -az / 360;
      if (o.el === undefined) el = Math.max(8, info.el * 180 / Math.PI);
    } else { u.uMode.value = o.mode === 'space' ? 1 : 2; u.tSky.value = null; }
    this.sunDir.copy(dir(az, el));
    u.uSunDir.value.copy(this.sunDir);
    const [sc, sp] = o.sun || [0xffffff, 3];
    u.uSunCol.value.copy(col(sc, sp));
    u.uSun.value.set(o.sunSize ?? 0.0004, o.glow ?? 1, o.disc ?? (info ? 0 : 20), 0);
    u.uGain.value = o.gain ?? 1; u.uTint.value.set(o.tint ?? 0xffffff);
    u.uGround.value.set(o.ground ?? (info ? 0x202020 : 0));
    u.uTop.value.copy(col(o.top ?? 0x335577, o.topK ?? 1)); u.uHor.value.copy(col(o.hor ?? 0xaabbcc, o.horK ?? 1));
    u.uCloud.value = o.cloud ?? 0; u.uStars.value = o.stars ?? (info || o.mode !== 'space' ? 0 : 1);
    u.uHaze.value = o.haze ?? 0; u.uHazeCol.value.copy(o.hazeCol ? new THREE.Color(o.hazeCol) : new THREE.Color());
    const v4 = (t, a, w) => { if (a) { const d = dir(a[0], a[1]); t.value.set(d.x, d.y, d.z, w ?? a[2]); } else t.value.set(0, 1, 0, 0); };
    v4(u.uGal, o.gal); u.uGalCol.value.set(o.galCol ?? 0x8090b0);
    v4(u.uGalC, o.galaxy);
    v4(u.uHole, o.hole); u.uHoleCol.value.set(o.holeCol ?? 0xffa860);
    v4(u.uNeb, o.neb); u.uNebA.value.set(o.nebA ?? 0x402060); u.uNebB.value.set(o.nebB ?? 0x106080);
    const p = o.planet; v4(u.uPl, p?.at); u.uPlA.value.set(p?.a ?? 0x555555); u.uPlB.value.set(p?.b ?? 0x999999); u.uPlAtm.value.set(p?.atm ?? 0); u.uPlKind.value = p?.kind ?? 1;
    this.info = info;
    return this;
  }

  // Image-based light from this sky (or an interior probe).
  async probe(renderer, o = {}) {
    const pm = this.pm ||= new THREE.PMREMGenerator(renderer);
    let scene = new THREE.Scene(), mesh = new THREE.Mesh(this.mesh.geometry, this.mat); mesh.frustumCulled = false; scene.add(mesh);
    const saved = {}; for (const k in this.u) saved[k] = this.u[k].value?.clone ? this.u[k].value.clone() : this.u[k].value;
    if (o.env) await this.set({ sky: o.env, gain: o.envGain ?? 1, tint: o.envTint, ground: o.envGround ?? 0x302820, sun: [0, 0] });
    else {
      if (o.probeGround !== undefined) this.u.uGround.value.set(o.probeGround);
      if (o.probeGain !== undefined) this.u.uGain.value = o.probeGain;
      if (o.fill) { // lift for starfields so metal has something to reflect
        await this.set({ mode: 'grad', top: o.fill[0], hor: o.fill[1], ground: o.fill[2], topK: o.fill[3] ?? 1, horK: o.fill[3] ?? 1, sun: o.sun, az: o.az, el: o.el, glow: 1 });
      }
    }
    const hd = hdriFor(o), hi = SKIES[hd];
    if (hi?.avg) {
      const t = await texture(`sky/${hd}.webp`, { srgb: false }); t.wrapS = THREE.RepeatWrapping;
      this.u.tHdri.value = t; this.u.uHdri.value.set(hi.crop, -(o.az ?? 30) / 360, o.hdriK ?? (o.mode === 'space' ? 0.4 : 0.6), 0); this.u.uHdriAvg.value.set(...hi.avg);
    }
    this.u.uProbe.value = 1;
    this.rt?.dispose();
    this.rt = pm.fromScene(scene, 0.02, 0.1, 100);
    for (const k in saved) this.u[k].value = saved[k];
    return this.rt.texture;
  }
}
