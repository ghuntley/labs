// Thousands of simple towers in one draw: the far skyline, the city seen from space, the table model.
// Each instance is a block with a profile chosen per instance; heights, churn and sinking run on the GPU.
import * as THREE from '../vendor/three.js';
import { Mesher } from './mesh.js';

// Profiles are folded out of one template: a stack of 4 tiers and a cap. Per-instance numbers shape them.
// Vertex: x,z corner in -1..1; aT = (tier, part, u across the face, 0). Parts: 0 wall, 1-2 ledge, 3 cap.
function template(sides, tiers = 4) {
  const m = new Mesher();
  const ring = sides === 4 ? [[-1, 1], [1, 1], [1, -1], [-1, -1]] : Array.from({ length: sides }, (_, i) => { const a = (i + 0.5) / sides * Math.PI * 2; return [Math.sin(a), Math.cos(a)]; });
  const n = ring.length;
  const V = (c, y, tier, part, nx, ny, nz, u) => { m.slot = tier; m.ao = part; m.wear = u; return m.v(c[0], y, c[1], nx, ny, nz); };
  for (let t = 0; t < tiers; t++) {
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l;
      let o = V(a, 0, t, 0, nx, 0, nz, 0); V(b, 0, t, 0, nx, 0, nz, 1); V(b, 1, t, 0, nx, 0, nz, 1); V(a, 1, t, 0, nx, 0, nz, 0); m.quadI(o, o + 1, o + 2, o + 3);
      // ledge to the next tier
      o = V(a, 1, t, 1, 0, 1, 0, 0); V(b, 1, t, 1, 0, 1, 0, 0); V(b, 1, t, 2, 0, 1, 0, 0); V(a, 1, t, 2, 0, 1, 0, 0); m.quadI(o, o + 1, o + 2, o + 3);
    }
  }
  // cap
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    const o = V(a, 0, 4, 3, -dz / l, 0.5, dx / l, 0); V(b, 0, 4, 3, -dz / l, 0.5, dx / l, 1); V([0, 0], 1, 4, 3, -dz / l, 0.5, dx / l, 0.5); m.tri(o, o + 1, o + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.n, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(m.k, 4)); g.setIndex(m.i);
  return g;
}

// Instance layout (4 x vec4):
// m0 x, y, z, yaw | m1 w, h, d, seed | m2 setback, capHeight, capInset, tiers | m3 tint(packed) lit, phase, extra
export const MSTRIDE = 16;

const VS = /* glsl */`
attribute vec4 aT; attribute vec4 m0; attribute vec4 m1; attribute vec4 m2; attribute vec4 m3;
uniform float uT, uChurn, uChurnT, uGrow, uScale;
uniform vec4 uSink; // centre x z, radius, depth  (towers inside sink away)
uniform vec4 uWave;
uniform vec4 uGap; // a b of a segment in xz; towers near it are kept down by uGapK
uniform vec2 uGapK; // half width, amount
varying vec3 vL; varying vec3 vN; varying vec3 vWp; varying vec4 vI; varying vec4 vS; varying vec3 vO; varying float vF;
float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
void main(){
  float seed = m1.w, H = m1.y;
  // churn: each tower keeps its own slow clock of rising and falling
  float ph = m3.z;
  float cyc = uChurnT * (0.05 + 0.07 * h1(seed)) + ph * 10.0;
  float ci = floor(cyc), cf = fract(cyc);
  float a = h1(seed + ci * 7.1), b = h1(seed + (ci + 1.0) * 7.1);
  float mv = smoothstep(0.55, 0.95, cf);
  float ch = mix(a, b, mv) - 0.5;
  float act = uChurn * step(h1(seed * 3.3), 0.25 + uChurn * 0.75);
  H *= 1.0 + ch * 1.1 * act;
  float moving = act * sin(mv * 3.14159);
  float grow = clamp(uGrow * 1.6 - h1(seed * 1.7) * 0.6, 0.0, 1.0);
  grow = 1.0 - (1.0 - grow) * (1.0 - grow);
  H *= grow;
  vec2 rel = m0.xz - uSink.xy; float sd = length(rel);
  float sink = uSink.w > 0.0 ? 1.0 - smoothstep(uSink.z * 0.8, uSink.z + 1e-4, sd) : 0.0;
  if (uWave.w != 0.0) { float wd = length(m0.xz - uWave.xy) - uWave.z; H *= 1.0 + uWave.w * exp(-wd * wd / (uScale * uScale * 400.0 + 1e-6)); }

  if (uGapK.y > 0.0) { vec2 pa = m0.xz - uGap.xy, ba = uGap.zw - uGap.xy; float gd = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
    H *= 1.0 - uGapK.y * (1.0 - smoothstep(uGapK.x * 0.7, uGapK.x, gd)); }
  float tier = aT.x, part = aT.y;
  float nt = m2.w;
  // tier extents
  float t0, t1, s;
  float body = H;
  float k = min(tier, 3.0);
  // split: first tier takes the most
  vec4 cut = nt < 1.5 ? vec4(1.0) : nt < 2.5 ? vec4(0.68, 1.0, 1.0, 1.0) : nt < 3.5 ? vec4(0.5, 0.8, 1.0, 1.0) : vec4(0.42, 0.68, 0.86, 1.0);
  t0 = k < 0.5 ? 0.0 : k < 1.5 ? cut.x : k < 2.5 ? cut.y : cut.z;
  t1 = k < 0.5 ? cut.x : k < 1.5 ? cut.y : k < 2.5 ? cut.z : 1.0;
  float used = min(k, nt - 1.0);
  s = 1.0 - m2.x * used;
  float y = mix(t0, t1, position.y) * body;
  vec2 c = position.xz;
  if (part == 2.0) s = k + 1.0 < nt ? 1.0 - m2.x * (k + 1.0) : 0.0;
  vec3 n = normal;
  if (part == 3.0) {
    float capH = m2.y * grow * (H / max(m1.y, 1e-3) * 0.5 + 0.5);
    s = (1.0 - m2.x * (nt - 1.0)) * m2.z;
    y = body + position.y * capH;
    n = normalize(vec3(normal.x * capH, max(m1.x, m1.z) * 0.5 * s + 1e-4, normal.z * capH));
    if (capH <= 0.0) s = 0.0;
  }
  vec3 p = vec3(c.x * m1.x * 0.5 * s, y, c.y * m1.z * 0.5 * s);
  float tw = m0.w + act * ch * 1.2 * step(0.7, h1(seed + 4.0));
  float cs = cos(tw), sn = sin(tw);
  vL = vec3(p.x, p.y - H, p.z);
  vS = vec4(m1.x * s, H, aT.z, part);
  p.xz = vec2(p.x * cs + p.z * sn, p.z * cs - p.x * sn);
  n.xz = vec2(n.x * cs + n.z * sn, n.z * cs - n.x * sn);
  p.y -= sink * (H + m2.y) * uSink.w;
  vO = p + m0.xyz; vF = floor(dot(normal, vec3(3.1, 0.0, 7.7)) * 2.0 + 0.5);
  vec4 w = modelMatrix * vec4(vO, 1.0);
  vWp = w.xyz; vN = normalize(mat3(modelMatrix) * n);
  vI = vec4(m3.x, m3.y, seed, moving);
  vS.w = part + (m3.w > 1.5 ? 10.0 * floor(m3.w) : 0.0);
  gl_Position = projectionMatrix * viewMatrix * w;
  if (H <= 1e-4 || sink >= 0.999) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FS = /* glsl */`
uniform float uT, uNight, uScale, uGlowK, uFogD, uFogH, uFogMax, uBase;
uniform vec3 uFogC, uFogLow, uKeyD, uKeyC, uAmb, uBounce, uWinC;
uniform vec4 uMark; // xyz radius: highlight
uniform vec3 uMarkC;
uniform float uFlat;
uniform vec3 uUp;      // up of the frame the towers stand in
uniform vec4 uShade;   // xyz: direction of the key in that frame; w: how strongly low towers lie in shadow
uniform vec4 uRim;     // rim light colour, strength
varying vec3 vL; varying vec3 vN; varying vec3 vWp; varying vec4 vI; varying vec4 vS; varying vec3 vO; varying float vF;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec3 N = normalize(vN);
  float c = floor(vI.x + 0.5); vec3 tint = vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0; tint *= tint;
  float part = mod(vS.w, 10.0), flag = floor(vS.w / 10.0);
  vec3 L = vL / uScale;           // in city metres, y down from the roof
  float H = vS.y / uScale, up = L.y + H;
  float seed = vI.z;
  float u = part == 1.0 || part == 2.0 ? L.x : (vS.z * vS.x / uScale);
  float ny = dot(N, uUp);
  vec3 alb = tint * (part == 3.0 ? 0.7 : 1.0);
  float dif = max(dot(N, uKeyD), 0.0);
  if (uShade.w > 0.0) { // low sun: only the upper reaches and the near rim catch it
    float reach = mix(15.0, 70.0, clamp(0.5 - dot(vO.xz, uShade.xz) / uShade.w, 0.0, 1.0));
    dif *= mix(0.25, 1.0, smoothstep(0.0, reach, up + 15.0 * h2(vec2(seed, 9.0))));
  }
  vec3 col = alb * (uAmb * (0.65 + 0.35 * ny) + uKeyC * dif);
  if (uFlat > 0.5) { // a miniature standing on a lit table
    vec3 V = normalize(cameraPosition - vWp);
    float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    float e = min(min(vS.z, 1.0 - vS.z) * vS.x / uScale, -L.y);
    float edge = part == 0.0 ? 1.0 - smoothstep(0.0, 0.8 + fwidth(e) * 1.5, e) : 0.0;
    col += alb * uBounce * exp(-up / 25.0) * (1.0 - abs(ny));
    col += uBounce * 0.04 * exp(-up / 10.0) * (1.0 - abs(ny));
    col += uRim.rgb * uRim.w * (fr * 0.5 + edge * 0.35);
    // engraved floor lines
    float fl = abs(fract(up / 6.0) - 0.5); col *= 0.8 + 0.2 * smoothstep(0.0, 0.2, fl);
    if (vI.y > 0.0) { vec2 g = vec2(u / 3.0, up / 6.0); col += uWinC * step(1.0 - vI.y, h2(floor(g) + seed)) * step(abs(fract(g.x) - 0.5), 0.25) * step(abs(fract(g.y) - 0.5), 0.2) * (part == 0.0 ? 1.0 : 0.0); }
  } else {
  col *= 0.55 + 0.45 * smoothstep(0.0, 40.0, up);
  col += alb * uBounce * exp(-up / 14.0) * uNight;
  vec3 emit = vec3(0.0);
  if (part == 0.0 && uFlat < 0.5) {
    float style = h2(vec2(seed, 1.0));
    vec2 cs = vec2(2.6 + style * 2.2, 3.4 + fract(style * 7.0) * 0.8);
    vec2 g = vec2(u, -L.y) / cs; vec2 id = floor(g), f = fract(g);
    vec2 fw = fwidth(g);
    float face = floor(dot(N, vec3(3.1, 0.0, 7.7)) * 2.0);
    if (uRim.w > 0.0) face = vF; // independent of how the world is turned
    float r = h2(id + seed + face * 17.0);
    float grp = h2(vec2(floor(id.x / 4.0), id.y) + seed * 1.3 + face);
    float lit = vI.y;
    float on = step(mix(r, grp, 0.45), lit);
    vec2 wsz = style < 0.3 ? vec2(0.22, 0.36) : style < 0.6 ? vec2(0.3, 0.26) : vec2(0.36, 0.2);
    vec2 q = abs(f - 0.5) - wsz;
    float win = (1.0 - smoothstep(-fw.x, fw.x, q.x)) * (1.0 - smoothstep(-fw.y, fw.y, q.y));
    float lodk = smoothstep(0.35, 1.0, max(fw.x, fw.y));
    float cover = wsz.x * wsz.y * 4.0;
    vec3 wc = mix(uWinC, uWinC * vec3(0.8, 1.0, 1.3), step(0.85, fract(r * 31.0)));
    float br = 0.4 + 1.2 * fract(r * 57.0) * fract(r * 57.0);
    // far off, average but keep some sparkle so the mass does not go flat
    vec2 g2 = floor(g / max(1.0, exp2(floor(log2(max(fw.x, fw.y) * 2.0 + 1.0)))));
    float spark = 0.4 + 1.2 * h2(g2 + seed);
    emit = wc * mix(win * on * br, cover * lit * 0.8 * spark, lodk) * step(1.0, -L.y);
    col *= 1.0 - 0.5 * mix(win, cover, lodk);
    // floodlit crowns
    if (flag == 2.0) col += alb * uWinC * 0.9 * exp(L.y / 18.0) * uNight * (0.6 + 0.4 * sin(u * 1.3));
    // a band of shop light at the foot
    emit += uWinC * 0.25 * (1.0 - smoothstep(2.0, 5.0, up)) * step(0.4, h2(vec2(floor(u / 6.0), seed)));
  }
  if (part == 3.0 && flag == 2.0) col += alb * uWinC * 0.6 * uNight;
  if (part == 3.0 && flag == 3.0) emit += vec3(1.0, 0.1, 0.05) * 2.0 * step(0.5, fract(uT * 0.5 + seed)) * smoothstep(0.6, 1.0, L.y / 20.0);
  emit *= uGlowK * uNight;
  emit += uWinC * vI.w * 0.02;
  col += emit;
  if (uRim.w > 0.0) col += uRim.rgb * uRim.w * pow(1.0 - max(dot(N, normalize(cameraPosition - vWp)), 0.0), 4.0) * smoothstep(0.0, 60.0, up);
  }
  if (uMark.w > 0.0) { float d = length(vWp - uMark.xyz); col += uMarkC * (1.0 - smoothstep(uMark.w * 0.6, uMark.w, d)) * (0.6 + 0.4 * sin(uT * 4.0)); }
  // air
  vec3 ray = vWp - cameraPosition; float d = length(ray);
  float hgt = max((vWp.y + cameraPosition.y) * 0.5 - uBase, 0.0);
  float fog = min(1.0 - exp(-d * uFogD * exp(-hgt * uFogH)), uFogMax);
  vec3 fc = mix(uFogLow, uFogC, smoothstep(0.0, 120.0 * uScale, vWp.y - uBase));
  col = mix(col, fc, fog);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Massing {
  constructor(count, { sides = 4, scale = 1, share = null, tiers = 4 } = {}) {
    this.geo = template(sides, tiers); this.count = count;
    this.data = new Float32Array(count * MSTRIDE);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, MSTRIDE, 1);
    for (let i = 0; i < 4; i++) this.geo.setAttribute('m' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4));
    this.geo.instanceCount = count; this.n = 0;
    const C = (r, g, b) => ({ value: new THREE.Color(r, g, b) }), F = v => ({ value: v });
    this.u = { uT: F(0), uChurn: F(0), uChurnT: F(0), uGrow: F(1), uScale: F(scale), uSink: { value: new THREE.Vector4(0, 0, 0, 0) }, uWave: { value: new THREE.Vector4(0, 0, 0, 0) },
      uNight: F(1), uGlowK: F(1.1), uFogD: F(0.002), uFogH: F(0.004), uFogMax: F(0.9), uBase: F(0), uFlat: F(0),
      uFogC: C(0.02, 0.026, 0.026), uFogLow: C(0.04, 0.04, 0.03), uKeyD: { value: new THREE.Vector3(0.4, 0.6, -0.6).normalize() }, uKeyC: C(0.10, 0.13, 0.15), uAmb: C(0.05, 0.06, 0.065), uBounce: C(0.5, 0.36, 0.2), uWinC: C(1.0, 0.68, 0.36),
      uMark: { value: new THREE.Vector4(0, 0, 0, 0) }, uMarkC: C(0.2, 0.8, 1.0),
      uUp: { value: new THREE.Vector3(0, 1, 0) }, uShade: { value: new THREE.Vector4() }, uRim: { value: new THREE.Vector4() }, uGap: { value: new THREE.Vector4(0, 0, 1, 0) }, uGapK: { value: new THREE.Vector2() } };
    if (share) this.u = share.u;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.name = 'city:massing';
  }
  // o: { x,y,z,yaw,w,h,d,seed,tiers,setback,cap,capInset,tint,lit,phase,flag }
  add(o) {
    if (this.n >= this.count) return -1;
    const i = this.n++, a = this.data, j = i * MSTRIDE;
    a[j] = o.x; a[j + 1] = o.y || 0; a[j + 2] = o.z; a[j + 3] = o.yaw || 0;
    a[j + 4] = o.w; a[j + 5] = o.h; a[j + 6] = o.d; a[j + 7] = o.seed ?? i * 0.731 % 100;
    a[j + 8] = o.setback ?? 0.18; a[j + 9] = o.cap || 0; a[j + 10] = o.capInset ?? 1; a[j + 11] = o.tiers || 1;
    a[j + 12] = o.tint ?? 0x6a645c; a[j + 13] = o.lit ?? 0.3; a[j + 14] = o.phase ?? (i * 0.618) % 1; a[j + 15] = o.flag || 0;
    return i;
  }
  commit() { this.geo.instanceCount = this.n; this.buf.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}

// A plausible tower for the given lot.
export function tower(r, x, z, w, d, h, s = 1) {
  const H = h / s, tall = H > 70, k = r();
  const o = { x, z, w, h, d, seed: r() * 100, yaw: 0, lit: r.range(0.06, 0.26), tint: r.pick([0x5a5048, 0x6a6258, 0x4e4a46, 0x74695a, 0x5e4a40, 0x666660, 0x7a7266]), tiers: 1, phase: r() };
  if (tall || (H > 40 && k < 0.5)) { o.tiers = r.int(2, 4); o.setback = r.range(0.12, 0.22); }
  const c = r();
  if (tall && c < 0.3) { o.cap = h * r.range(0.15, 0.4); o.capInset = r.range(0.5, 1); o.flag = r() < 0.5 ? 2 : 0; }
  else if (tall && c < 0.42) { o.cap = h * 0.3; o.capInset = 0.12; o.flag = 3; }
  else if (tall && c < 0.6) o.flag = 2;
  else if (!tall && c < 0.12) { o.cap = Math.min(w, d) * 0.4; o.capInset = 1; }
  return o;
}
