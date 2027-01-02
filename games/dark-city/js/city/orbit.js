// The whole city seen from outside: a walled disc adrift in space over a cone of machinery.
// It can be breached, ringed with an ocean, given a shore, and turned toward a star.
import * as THREE from '../vendor/three.js';
import { rng, clamp, lerp, smooth, damp } from '../core/util.js';
import { Massing, tower } from './massing.js';
import { Mesher } from './mesh.js';
import { Models } from './models.js';
import { NOISE, OUT, ownNoise, rippleTexture, noise2, toGeometry, polar, pinBounds, U, C, V3, V4 } from './vistakit.js';
import { TUNE } from './tuning.js';

export const ORBIT_RADIUS = 250;
const R0 = ORBIT_RADIUS, SEA = -6, OUTER = R0 * 1.7, UNDER = -26, BREACH_Y = 20;

const COMMON = /* glsl */`
uniform float uT, uDawn, uOcean, uShore, uBreach, uWork;
uniform vec3 uKeyD, uKeyC, uAmb, uSunD, uSunC, uHaze;
uniform vec3 uKeyL, uSunL, uSunR, uEyeL; // in the frame of the disc
${NOISE}
// light falling on a surface; n in world space
vec3 vLight(vec3 n, vec3 alb){
  float k = max(dot(n, uKeyD), 0.0), s = max(dot(n, uSunD), 0.0);
  return alb * (uAmb + uKeyC * k + uSunC * s);
}
`;
const VS = /* glsl */`
varying vec3 vP; varying vec3 vW; varying vec3 vN;
void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const VARY = 'varying vec3 vP; varying vec3 vW; varying vec3 vN;\n';

// Spiral arms shared by the plan of the streets and the shader of the ground.
const ARMS = 5, TWIST = 2.6;
const armAt = (r, a) => { const v = (a / (Math.PI * 2)) * ARMS - Math.log(r / 20 + 1) * TWIST; return v - Math.floor(v); };

function layout(r, level) {
  const count = [500, 1800, 3200, 6000, 8000][level] ?? 3000, S = 0.24; // one unit here is five metres of city
  const big = new Massing(Math.ceil(count * 0.4) + 60, { scale: S }), small = new Massing(count + 10, { scale: S, share: big, tiers: 1 }), round = new Massing(Math.ceil(count / 10) + 10, { sides: 8, scale: S, share: big });
  const cell = Math.sqrt(Math.PI * R0 * R0 / (count * 1.25));
  const peaks = [[0, 0, 70, 1.25], [95, -60, 45, 0.8], [-110, 40, 50, 0.75], [30, 130, 40, 0.6], [-60, -140, 40, 0.65]];
  const tints = [0x5a5a58, 0x6a6256, 0x4c5052, 0x74695a, 0x5e4c44, 0x6c6e6c, 0x3e4244];
  // landmarks
  peaks.forEach(([x, z, , k], i) => {
    for (let j = 0; j < (i ? 2 : 5); j++) {
      const a = r() * 6.28, d = j ? r.range(8, 22) : 0, h = (i ? 42 : 60) * r.range(0.8, 1.15) * (0.6 + k * 0.4), w = r.range(8, 12);
      (j % 2 ? round : big).add({ x: x + Math.sin(a) * d, z: z + Math.cos(a) * d, w, d: w, h, tiers: 4, setback: 0.2, cap: h * r.range(0.15, 0.3), capInset: r() < 0.6 ? 0.8 : 0.3, tint: 0x7a7a74, lit: 0.3, flag: 2, seed: r() * 90, yaw: a });
    }
  });
  const n = Math.ceil(R0 / cell);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const x = (i + r.range(-0.3, 0.3)) * cell, z = (j + r.range(-0.3, 0.3)) * cell, d = Math.hypot(x, z);
    if (d > R0 - 9) continue;
    const a = Math.atan2(x, z), arm = armAt(d, a);
    if (arm < 0.07 && d > 25) continue;                         // avenues winding out from the heart
    if (Math.abs(((d + 20) % 62) - 31) < 1.6) continue;         // ring roads
    if (Math.abs(x) < 9 && z > R0 - 45) continue;               // the way to the breach
    let pk = 0; for (const [px, pz, rad, k] of peaks) pk = Math.max(pk, k * Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / (rad * rad)));
    const swell = 0.6 + 0.6 * Math.sin(arm * Math.PI);
    let h = (3.5 + r() ** 2.5 * 13) * swell + pk * r.range(8, 34);
    h *= 1 - 0.35 * smooth((d - 190) / 50);
    const w = cell * r.range(0.55, 0.9), dd = cell * r.range(0.55, 0.9);
    const t = tower(r, x, z, w, dd, h, S);
    t.yaw = a + (r() < 0.15 ? r.range(-0.5, 0.5) : 0.6); t.tint = r.pick(tints); t.lit = r.range(0.05, 0.4) * (0.6 + pk * 0.7); if (t.capInset < 0.3) { t.cap *= 0.5; t.capInset = 0.25; }
    if (t.tiers > 1 || t.cap) { if (r() < 0.12) { t.d = t.w; round.add(t); } else if (big.add(t) < 0) small.add({ ...t, tiers: 1 }); }
    else small.add(t);
  }
  for (const m of [big, small, round]) m.commit();
  return [big, small, round];
}

// The wall: a palisade of tall slabs, no two alike.
function wallGeometry(r, level) {
  const m = new Mesher(), n = [90, 160, 220, 300, 340][level] ?? 200;
  let a = 0; const widths = []; let tot = 0;
  for (let i = 0; i < n; i++) { const w = r.range(0.6, 1.6); widths.push(w); tot += w; }
  a = -widths[0] / tot * Math.PI;
  for (let i = 0; i < n; i++) {
    const da = widths[i] / tot * Math.PI * 2, mid = a + da / 2, off = Math.abs(Math.atan2(Math.sin(mid), Math.cos(mid)));
    const near = 1 - smooth((off - 0.04) / 0.3);
    let top = 10 + r() * 10 + 4 * Math.sin(mid * 7) + (r() < 0.1 ? r() * 10 : 0);
    top = lerp(top, 30 + r() * 2, near);
    const bot = UNDER - 2 - r() * 10 * (1 - near * 0.5), out = R0 - r() * 4 * (1 - near), depth = lerp(6 + r() * 5, 3, near);
    const w = da * R0 * 1.02, seed = r() * 100;
    m.at(Math.sin(mid) * (out - depth / 2), 0, Math.cos(mid) * (out - depth / 2), mid);
    m.set(seed, r(), 0, 0);
    m.box(-w / 2, bot, -depth / 2, w / 2, top, depth / 2);
    if (level >= 2 && r() < 0.5 && near < 0.1) { // a lesser slab leaning on the first
      const w2 = w * r.range(0.3, 0.7), x = r.range(-0.2, 0.2) * w, t2 = lerp(bot, top, r.range(0.5, 0.95));
      m.set(seed + 7, r(), 0, 0); m.box(x - w2 / 2, bot + r() * 8, depth / 2, x + w2 / 2, t2, depth / 2 + Math.min(1.8, R0 - out + 0.01), 'z');
    }
    m.pop(); a += da;
  }
  return toGeometry(m, 'aK');
}

const WALL_FS = /* glsl */`${COMMON}${VARY}
varying vec4 vK; varying vec3 vLn;
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float ang = atan(vP.x, vP.z), arc = ang * ${R0}.0;
  // the breach
  float edgeGlow = 0.0;
  if (uBreach > 0.001 && vP.z > 0.0) {
    vec2 q = vec2(vP.x, (vP.y - ${BREACH_Y}.0) * 0.85);
    float qa = atan(q.y, q.x);
    vec2 brick = floor(vec2(q.x / 1.2 + mod(floor(q.y / 0.6), 2.0) * 0.5, q.y / 0.6));
    float jag = sin(qa * 3.0 + 1.0) * 0.9 + sin(qa * 7.0 + 2.0) * 0.5 + (vh2(brick) - 0.5) * 1.3;
    float d = length(q) - 5.0 * uBreach + jag * uBreach;
    if (d < 0.0) discard;
    edgeGlow = (1.0 - smoothstep(0.0, 3.0, d)) * uBreach;
  }
  vec2 uv = vec2(arc, vP.y);
  float streak = vn3(vec2(uv.x * 0.02, uv.y * 0.004) + vK.x).g;
  float grain = vn3(uv * 0.05 + vK.x).b;
  float broad = vn3(uv * 0.006).r;
  vec3 alb = mix(vec3(0.06, 0.065, 0.07), vec3(0.17, 0.17, 0.165), vK.y * vK.y) * (0.5 + 0.9 * streak) * (0.8 + 0.4 * grain) * (0.6 + 0.8 * broad);
  // courses, joints and recessed panels
  float course = abs(fract(vP.y / (4.0 + vK.y * 5.0) + vK.x) - 0.5);
  alb *= 0.75 + 0.25 * smoothstep(0.0, 0.04, course);
  vec2 pg = vec2(arc / 1.5, vP.y / 9.0); alb *= 0.8 + 0.4 * vh2(floor(pg) + vK.x) * step(0.5, fract(vK.x * 7.0));
  // masonry close to the eye
  float nearK = 1.0 - smoothstep(20.0, 90.0, length(cameraPosition - vW));
  if (nearK > 0.0) {
    vec2 bq = vec2(uv.x / 1.2, uv.y / 0.6); bq.x += mod(floor(bq.y), 2.0) * 0.5;
    vec2 bf = abs(fract(bq) - 0.5) * vec2(1.2, 0.6); float joint = 1.0 - smoothstep(0.0, 0.03, min(0.6 - bf.x, 0.3 - bf.y));
    float fine = vn3(uv * 0.4).b;
    alb *= mix(1.0, (0.85 + 0.3 * vh2(floor(bq))) * (1.0 - 0.45 * joint) * (0.7 + 0.6 * fine), nearK);
  }
  vec3 col = vLight(N, alb) * mix(0.45, 1.0, smoothstep(-40.0, 15.0, vP.y));
  // cold light from the works below, warm light from the streets within
  float inward = dot(normalize(vLn.xz + 1e-5), normalize(vP.xz));
  col += alb * vec3(0.06, 0.14, 0.28) * exp(-max(vP.y - (${UNDER}.0), 0.0) / 12.0) * (1.0 - uOcean);
  if (inward < -0.5 || vLn.y > 0.5) col += alb * vec3(1.0, 0.7, 0.4) * 0.5 * (1.0 - uDawn) * exp(-max(vP.y, 0.0) / 20.0);
  // a few lamps on the outer face
  vec2 g = floor(uv / vec2(3.0, 5.0)); float h = vh2(g + vK.x);
  vec2 f = abs(fract(uv / vec2(3.0, 5.0)) - 0.5);
  col += vec3(1.0, 0.6, 0.3) * step(0.985, h) * step(max(f.x, f.y), 0.2) * 1.5 * (1.0 - uDawn);
  col += uKeyC * 0.02 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
  col *= 1.0 - edgeGlow * 0.5;
  col += vec3(1.0, 0.6, 0.3) * edgeGlow * edgeGlow * 0.02;
  if (!gl_FrontFacing) { // broken core of the wall
    vec2 cq = vec2(vP.z * 1.7 + vP.x, vP.y * 1.7); float cb = vh2(floor(cq));
    col = vec3(0.035, 0.026, 0.02) * (0.4 + cb) + vec3(1.0, 0.6, 0.3) * 0.03 * (1.0 - smoothstep(${R0 - 4}.0, ${R0}.0, vP.z));
  }
  gl_FragColor = vec4(col, 1.0);
${OUT}}`;
const WALL_VS = /* glsl */`
attribute vec4 aK; varying vec4 vK; varying vec3 vLn; varying vec3 vP; varying vec3 vW; varying vec3 vN;
void main(){ vK = aK; vLn = normal; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;

const GROUND_FS = /* glsl */`${COMMON}${VARY}
void main(){
  float d = length(vP.xz), a = atan(vP.x, vP.z);
  float arm = fract(a / 6.2831853 * ${ARMS}.0 - log(d / 20.0 + 1.0) * ${TWIST.toFixed(2)});
  float ave = (1.0 - smoothstep(0.03, 0.08, abs(arm - 0.035))) * step(25.0, d);
  float ring = 1.0 - smoothstep(1.0, 2.5, abs(mod(d + 20.0, 62.0) - 31.0));
  float road = max(ave, ring);
  vec2 g = vP.xz / 1.3; float sp = step(0.8, vh2(floor(g))) * (1.0 - smoothstep(0.1, 0.4, length(fract(g) - 0.5)));
  float n = vn3(vP.xz * 0.01).r;
  vec3 alb = vec3(0.05, 0.05, 0.055) * (0.6 + 0.8 * n) + road * 0.03;
  vec3 col = vLight(normalize(vN), alb);
  float night = 1.0 - uDawn * 0.85;
  col += vec3(1.0, 0.62, 0.3) * (road * (0.06 + 0.6 * sp) + sp * 0.25 * n + 0.02 * n) * night;
  gl_FragColor = vec4(col, 1.0);
${OUT}}`;

const ENGINE_VS = /* glsl */`
attribute vec4 aCol; attribute vec4 aExt;
varying vec3 vP; varying vec3 vW; varying vec3 vN; varying vec4 vC; varying vec3 vE;
void main(){ vP = position; vC = vec4(aCol.rgb * aCol.rgb, aExt.x); vE = vec3(floor(aCol.a * 255.0 + 0.5), aExt.y, floor(aExt.z * 255.0 + 0.5));
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const ENGINE_FS = /* glsl */`${COMMON}${VARY}
varying vec4 vC; varying vec3 vE;
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float id = floor(vE.x + 0.5);
  vec3 col;
  if (id == 11.0) {
    float pulse = 0.7 + 0.3 * sin(uT * 1.3 + vP.y * 0.08 + vP.x * 0.05);
    col = vC.rgb * (1.6 + 3.0 * uWork) * pulse;
  } else {
    vec2 uv = vec2(atan(vP.x, vP.z) * 60.0 + vP.x * 0.3, vP.y + length(vP.xz) * 0.5);
    float n = vn3(uv * 0.02).r, g = vn3(uv * 0.11).b;
    vec2 pan = abs(fract(uv / vec2(7.0, 5.0)) - 0.5);
    float seam = smoothstep(0.44, 0.5, max(pan.x, pan.y));
    vec3 alb = vC.rgb * 1.8 * (0.6 + 0.8 * n) * (0.85 + 0.3 * g) * (1.0 - 0.4 * seam);
    alb = mix(alb, vec3(0.3), vE.y * 0.4);
    float metal = id == 9.0 ? 0.2 : 0.8;
    float ao = mix(0.12, 1.0, vC.a * vC.a);
    vec3 L = uKeyD, S = uSunD;
    float dif = max(dot(N, L), 0.0), sd = max(dot(N, S), 0.0);
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 24.0) * metal, spec2 = pow(max(dot(reflect(-S, N), V), 0.0), 24.0) * metal;
    col = alb * (uAmb * 1.2 + uKeyC * dif) * ao + uKeyC * spec * 0.2 * ao;
    col += (alb * sd + spec2 * 0.3) * uSunC * ao;
    // the cold glow the works shed on themselves
    float core = exp(-length(vP.xz) / 90.0);
    col += alb * vec3(0.2, 0.5, 0.9) * (0.08 + core * 1.3) * (1.0 + uWork * 1.5) * ao * (0.6 + 0.4 * sin(vP.y * 0.15 + uT));
    col += vec3(0.2, 0.4, 0.8) * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.05 * ao;
  }
  gl_FragColor = vec4(col, 1.0);
${OUT}}`;

// ---- the sea
const SEA_COMMON = /* glsl */`
// how far the water has spread, as a share of the way from the wall to the outer shore
float seaFront(float a){ return uOcean * 1.25 - 0.12 + 0.10 * sin(a * 3.0 + uT * 0.3) * (1.0 - uOcean); }
`;
const SEA_VS = /* glsl */`${COMMON}${SEA_COMMON}
varying vec3 vP; varying vec3 vW; varying vec3 vN; varying vec2 vS;
void main(){
  vec3 p = position; float d = length(p.xz), a = atan(p.x, p.z), t = (d - ${R0}.0) / ${(OUTER - R0).toFixed(1)};
  float front = seaFront(a);
  float surge = (1.0 - smoothstep(0.7, 1.0, uOcean)) * exp(-(t - front + 0.06) * (t - front + 0.06) * 81.0);
  float sw = sin(a * 6.0 - t * 14.0 + uT * 0.8) * 0.5 + sin(a * 11.0 + t * 23.0 - uT * 1.1) * 0.3;
  p.y += sw * 0.8 + surge * 5.0 - (1.0 - smoothstep(0.0, 0.5, uOcean)) * 14.0;
  vS = vec2(t, surge);
  vP = p; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SEA_FS = /* glsl */`${COMMON}${SEA_COMMON}${VARY}
uniform sampler2D tW; varying vec2 vS;
void main(){
  float d = length(vP.xz), a = atan(vP.x, vP.z), t = vS.x;
  // everything turns slowly about the city, wound into arms
  float turn = -uT * 0.02;
  vec2 q = vrot(turn) * vP.xz;
  float big = texture2D(tW, q * 0.0016).a;
  float front = seaFront(a) + (big - 0.5) * 0.3;
  float cover = 1.0 - smoothstep(front - 0.1, front, t);
  // the sea thins away into the dark
  float outer = 1.0 - smoothstep(0.5, 1.0, t + (big - 0.5) * 0.5 * smoothstep(0.3, 0.7, t) * (1.0 - smoothstep(0.85, 1.0, t)));
  float alpha = cover * outer;
  if (alpha < 0.005) discard;
  vec3 V = normalize(uEyeL - vP);
  if (V.y < 0.0) { gl_FragColor = vec4(vec3(0.004, 0.012, 0.025) + uSunC * 0.01, alpha * 0.9); ${OUT} return; }
  vec4 w1 = texture2D(tW, q * 0.011 + vec2(uT * 0.006, uT * 0.003)), w2 = texture2D(tW, q.yx * 0.027 - vec2(uT * 0.01, 0.004));
  vec2 gr = vrot(-turn) * ((w1.rg - 0.5) + (w2.gr - 0.5) * 0.6);
  float h = w1.b * 0.6 + w2.b * 0.4;
  float wind = a + t * 1.1 - uT * 0.03;
  float sw = texture2D(tW, vrot(t * 0.8) * q * 0.004).a * 0.65 + texture2D(tW, vrot(t * 0.8 + 1.0) * q * 0.013).a * 0.35;
  float arms = smoothstep(0.2, 1.0, (0.5 + 0.5 * sin(wind * 7.0 + big * 8.0)) * 0.35 + sw * 0.85);
  float calm = smoothstep(0.6, 1.0, uOcean);
  float rough = mix(1.2, 0.7, calm);
  vec3 nL = normalize(vec3(-gr.x * rough, 1.0, -gr.y * rough));
  float nv = max(dot(nL, V), 0.0), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  vec3 Rf = reflect(-V, nL);
  vec3 deep = mix(vec3(0.004, 0.016, 0.04), vec3(0.008, 0.035, 0.065), uDawn);
  vec3 body = deep * (0.7 + 0.6 * h) * (0.75 + arms * 0.7) + uKeyC * vec3(0.005, 0.016, 0.034) * (0.25 + arms * arms * 0.8) + uSunC * vec3(0.003, 0.008, 0.012) * (0.3 + arms * 0.7);
  body += mix(vec3(0.0, 0.012, 0.02), vec3(0.01, 0.05, 0.05), uDawn) * uShore * exp(-t * 7.0);
  vec3 sky = mix(uHaze * 0.12, uHaze * 0.6, pow(1.0 - max(Rf.y, 0.0), 4.0));
  float toSun = max(dot(Rf, uSunR), 0.0);
  sky += uSunC * (pow(toSun, 8.0) * 0.05 + pow(toSun, 50.0) * 0.35 + pow(toSun, 300.0) * 2.5);
  sky += uKeyC * pow(max(dot(Rf, uKeyL), 0.0), 120.0) * 0.5;
  vec3 col = mix(body, sky, min(F, 0.6));
  // foam along the arms and at the advancing front
  float fn = texture2D(tW, q * 0.02 + uT * 0.004).a;
  float surge = 1.0 - smoothstep(0.75, 1.0, uOcean);
  float foam = smoothstep(0.85, 1.15, arms * 0.5 + fn * 0.5 + h * 0.2) * 0.15;
  foam += (vS.y * 0.5 + (1.0 - smoothstep(0.0, 0.12, front - t)) * 0.6) * surge * smoothstep(0.3, 0.7, fn * 0.6 + h * 0.5);
  foam += (1.0 - smoothstep(0.0, 0.025, t)) * 0.35 * fn;
  vec3 fc = (uAmb * 2.0 + uKeyC * 0.3 + uSunC * 0.25) * vec3(0.8, 0.9, 1.0);
  col = mix(col, fc, clamp(foam, 0.0, 0.8));
  col += vec3(1.0, 0.6, 0.3) * 0.03 * exp(-t * 14.0) * (1.0 - uDawn) * (0.5 + h);
  gl_FragColor = vec4(col, alpha);
${OUT}}`;

// ---- land
function landGeometry(level, seed) {
  const nz = noise2(seed), na = [96, 180, 260, 400, 480][level] ?? 240, nr = [8, 14, 20, 30, 36][level] ?? 20;
  const circ = (a, f, o = 0) => nz(Math.cos(a) * f + 50 + o, Math.sin(a) * f + 50, 4);
  const hills = (x, z) => { const v = nz(x * 0.03 + 100, z * 0.03 + 100, 4); return Math.max(0, v - 0.35) * 2.2; };
  // Headlands reach out from the wall, swept round with the current.
  const heads = [[1.3, 0.3, 60], [2.3, 0.4, 55], [3.5, 0.3, 80], [4.9, 0.45, 50], [5.9, 0.18, 40]];
  const inner = polar(nr, na, (t, a) => {
    let head = 0, reach = 0;
    for (const [c, w, l] of heads) { const da = Math.atan2(Math.sin(a - c - t * 0.25), Math.cos(a - c - t * 0.25)); const k = Math.exp(-(da * da) / (w * w)); head = Math.max(head, k); reach = Math.max(reach, k * l); }
    reach = 12 + reach * (0.7 + 0.6 * circ(a, 8, 5)) + 6 * circ(a, 14, 9);
    const r = R0 - 3 + t * (reach + 16), x = Math.sin(a) * r, z = Math.cos(a) * r;
    const prof = Math.max(0, 1 - t * 1.2);
    const y = SEA - 4 + 9 * Math.pow(prof, 1.1) + head * (2 + hills(x, z) * 26) * Math.pow(Math.sin(Math.min(1, t * 1.25) * Math.PI), 1.2);
    return [r, y, circ(a, 3, 90) * 0.5, 0, t, 0];
  }, 'aK');
  // a scatter of low islands further out
  const outer = polar(nr, na, (t, a) => {
    const r = R0 + 70 + t * 80, x = Math.sin(a) * r, z = Math.cos(a) * r;
    const m = nz(x * 0.012 + 300, z * 0.012 + 300, 3), env = Math.sin(t * Math.PI);
    const y = SEA - 10 + smooth((m - 0.56) / 0.12) * env * (13 + hills(x, z) * 16);
    return [r, y, 0.4 + circ(a, 3, 170) * 0.4, 1, t, 0];
  }, 'aK');
  return [inner, outer];
}
const LAND_VS = /* glsl */`${COMMON}
attribute vec4 aK; varying vec4 vK; varying vec3 vLn; varying vec3 vP; varying vec3 vW; varying vec3 vN;
void main(){
  vK = aK; vLn = normal; vec3 p = position;
  float g = clamp((uShore - aK.x * 0.6) / 0.5, 0.0, 1.0); g = g * g * (3.0 - 2.0 * g);
  p.y = mix(min(p.y, ${(SEA - 6).toFixed(1)}) - 4.0, p.y, g);
  vP = p; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const LAND_FS = /* glsl */`${COMMON}${VARY}
varying vec4 vK; varying vec3 vLn;
void main(){
  float h = vP.y - ${SEA.toFixed(1)};
  if (h < -1.0) discard;
  vec3 N = normalize(vN);
  float n = vn3(vP.xz * 0.02).r, f = vn3(vP.xz * 0.09).b, f2 = vn3(vP.xz * 0.3).b;
  float slope = 1.0 - abs(normalize(vLn).y);
  vec3 sand = vec3(0.36, 0.29, 0.19), grass = mix(vec3(0.03, 0.065, 0.02), vec3(0.09, 0.10, 0.035), n), rock = vec3(0.13, 0.11, 0.095);
  vec3 alb = mix(sand, grass, smoothstep(2.0, 4.5, h + (n - 0.5) * 4.0));
  alb = mix(alb, rock, clamp(smoothstep(0.35, 0.6, slope + (f - 0.5) * 0.3) + smoothstep(30.0, 45.0, h + n * 12.0), 0.0, 1.0));
  alb *= (0.65 + 0.7 * f) * (0.85 + 0.3 * f2);
  alb *= mix(0.5, 1.0, smoothstep(0.0, 1.2, h));
  N = normalize(N + (vec3(f, 0.5, n) - 0.5) * 0.3);
  vec3 col = vLight(N, alb) * (0.6 + 0.4 * smoothstep(0.0, 20.0, h)) + alb * uHaze * 0.3;
  // surf
  col = mix(col, (uAmb * 2.0 + uKeyC * 0.3 + uSunC * 0.25), (1.0 - smoothstep(-0.2, 0.7, h + (f - 0.5) * 1.5 + 0.3 * sin(uT * 1.5 + n * 20.0))) * 0.55);
  gl_FragColor = vec4(col, 1.0);
${OUT}}`;

// ---- the star
const SUN_VS = /* glsl */`
uniform vec3 uSunW; uniform float uSize; varying vec2 vQ;
void main(){ vQ = position.xy; vec4 c = viewMatrix * vec4(uSunW, 1.0); c.xy += position.xy * uSize; gl_Position = projectionMatrix * c; gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999); }`;
const SUN_FS = /* glsl */`
uniform vec3 uSunC; uniform float uK, uT; varying vec2 vQ;
void main(){
  float r = length(vQ); if (r > 1.0) discard;
  float a = atan(vQ.y, vQ.x);
  float disc = 1.0 - smoothstep(0.035, 0.042, r);
  float glow = exp(-r * 18.0) * 1.6 + exp(-r * 6.0) * 0.3 + exp(-r * 3.0) * 0.08;
  float rays = (0.5 + 0.5 * sin(a * 11.0 + sin(a * 3.0 + uT * 0.1) * 3.0)) * exp(-r * 7.0) * 0.08;
  float streak = exp(-abs(vQ.y) * 14.0) * exp(-abs(vQ.x) * 2.5) * 0.25;
  vec3 c = mix(uSunC, vec3(1.0, 0.95, 0.85), 0.5) * disc * 20.0 + uSunC * (glow + rays + streak);
  gl_FragColor = vec4(c * uK * (1.0 - smoothstep(0.7, 1.0, r)), 0.0);
${OUT}}`;

// ---- fragments drifting out of the breach, and spray thrown up as the sea arrives
const MOTES_VS = /* glsl */`
attribute vec4 aM; uniform float uT, uK, uPx, uMode; uniform vec3 uAt; varying float vA;
void main(){
  vec3 p; float life = fract(aM.w + uT * (uMode < 0.5 ? 0.02 : 0.25));
  if (uMode < 0.5) { p = uAt + aM.xyz * (2.0 + life * 30.0); vA = uK * sin(life * 3.14159); }
  else { float a = aM.x * 6.2832; float r = ${R0}.0 + 4.0 + life * aM.z * 60.0; p = vec3(sin(a) * r, ${SEA.toFixed(1)} + sin(life * 3.14159) * aM.y * 30.0, cos(a) * r); vA = uK * sin(life * 3.14159); }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(uPx * (uMode < 0.5 ? 0.04 + aM.w * 0.12 : 3.0 + aM.w * 7.0) / -mv.z, 1.0, uMode < 0.5 ? 10.0 : 48.0);
  gl_Position = projectionMatrix * mv;
}`;
const MOTES_FS = /* glsl */`
uniform vec3 uCol; varying float vA;
void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.2, 1.0, r)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(uCol * a, a * 0.6); ${OUT}}`;

const premul = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

export async function createOrbit(R, o = {}) {
  const level = R.q?.level ?? 2, r = rng(o.seed ?? 1998), own = [];
  const keep = x => { own.push(x); return x; };
  const lib = await Models.use(R);
  let P = null; try { P = await lib.load('vistas'); } catch (e) { console.warn('city: vista models unavailable', e); }
  const noise = lib.T.textured ? lib.T.noise : keep(ownNoise());

  const root = new THREE.Group(); root.name = 'vista:orbit';
  const world = new THREE.Group(); world.name = 'disc'; root.add(world);
  const radius = o.radius ?? R0; world.scale.setScalar(radius / R0);

  const u = { uT: U(0), uDawn: U(0), uOcean: U(0), uShore: U(0), uBreach: U(0), uWork: U(0), tN: U(noise),
    uKeyD: V3(-0.3, 0.55, 0.8), uKeyC: C(0.3, 0.4, 0.6), uAmb: C(0.03, 0.04, 0.06), uSunD: V3(0, 0, -1), uSunC: C(0, 0, 0), uHaze: C(0.05, 0.1, 0.2),
    uKeyL: V3(), uSunL: V3(), uEyeL: V3(), uSunV: V3(0, 0, -1), uSunR: V3() };
  u.uKeyD.value.normalize();
  const mat = (vs, fs, extra = {}, more = {}) => keep(new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...u, ...more }, ...extra }));
  const add = (geo, m, parent = world, name = '') => { const me = new THREE.Mesh(keep(geo), m); me.frustumCulled = false; me.name = name; parent.add(me); return me; };

  // measuring proxy first, so that it is the one that answers for the size
  const proxy = add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), keep(new THREE.MeshBasicMaterial({ visible: false })), root, 'bounds');
  proxy.userData.bounds = true;

  // ground and towers
  add(new THREE.CircleGeometry(R0 - 4, 64).rotateX(-Math.PI / 2), mat(VS, GROUND_FS), world, 'ground');
  const masses = layout(r, level);
  for (const m of masses) { world.add(m.mesh); keep(m); }
  const mu = masses[0].u; mu.uFogD.value = 0; mu.uFogMax.value = 0; mu.uGlowK.value = 1.5;

  add(wallGeometry(r, level), mat(WALL_VS, WALL_FS, { side: THREE.DoubleSide }), world, 'wall');

  // machinery
  const spinners = [], engine = new THREE.Group(); engine.position.y = UNDER; world.add(engine);
  const em = mat(ENGINE_VS, ENGINE_FS);
  const ename = level >= 3 ? 'engine' : 'engine_lo';
  if (P?.models[ename]) {
    const G = lib.geometry(P, ename, true);
    for (const p of G.parts) {
      if (!p.solid) continue;
      const g = new THREE.BufferGeometry(); for (const k in p.solid.attributes) g.setAttribute(k, p.solid.attributes[k]); g.setIndex(p.solid.index);
      const node = new THREE.Group(); node.position.set(...p.pivot); engine.add(node);
      const me = add(g, em, node, p.name); me.position.set(-p.pivot[0], -p.pivot[1], -p.pivot[2]);
      if (p.kind === 'spin') spinners.push({ node, axis: p.axis, rate: p.rate });
    }
  } else {
    const m = new Mesher(); m.lathe([[0, -170], [120, -10], [244, 0]], 32);
    const g = toGeometry(m), n = m.nv;
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(70), 4, true)); g.setAttribute('aExt', new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : 255)), 4, true));
    for (let i = 0; i < n; i++) g.attributes.aCol.array[i * 4 + 3] = 3;
    add(g, em, engine, 'engine');
  }

  // light spilling from the breach
  const glowM = keep(new THREE.ShaderMaterial({ ...premul, side: THREE.DoubleSide, uniforms: { uK: U(0) },
    vertexShader: 'varying vec2 vQ; void main(){ vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uK; varying vec2 vQ; void main(){ float r = length(vQ); vec3 c = mix(vec3(1.0, 0.75, 0.45), vec3(0.5, 0.25, 0.1), smoothstep(0.0, 0.6, r)) * (1.0 - smoothstep(0.3, 1.0, r)); gl_FragColor = vec4(c * uK * 0.08, 0.0); ${OUT}}` }));
  const breachGlow = add(new THREE.PlaneGeometry(22, 22), glowM, world, 'breach'); breachGlow.position.set(0, BREACH_Y, R0 - 8);

  const motes = (n, mode, col) => {
    const g = keep(new THREE.BufferGeometry()), a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set(mode ? [r(), r.range(0.3, 1), r.range(0.2, 1), r()] : [r.range(-0.7, 0.7), r.range(-0.6, 0.6), r.range(0.3, 1), r()], i * 4);
    g.setAttribute('aM', new THREE.BufferAttribute(a, 4)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const m = keep(new THREE.ShaderMaterial({ ...premul, vertexShader: MOTES_VS, fragmentShader: MOTES_FS, uniforms: { uT: u.uT, uK: U(0), uPx: U(800), uMode: U(mode), uAt: V3(0, BREACH_Y, R0), uCol: C(...col) } }));
    const p = new THREE.Points(g, m); p.frustumCulled = false; world.add(p); return p;
  };
  const debris = motes(level ? 160 : 20, 0, [0.35, 0.3, 0.26]), spray = motes(level ? 1400 : 60, 1, [0.10, 0.14, 0.2]);

  // sea, land, air
  const sea = add(polar([12, 24, 32, 48, 64][level] ?? 32, [64, 128, 160, 256, 256][level] ?? 160, (t, a) => [lerp(R0 - 6, OUTER + 10, t), SEA]), mat(SEA_VS, SEA_FS, { transparent: true, side: THREE.DoubleSide }, { tW: U(keep(rippleTexture(level >= 2 ? 256 : 128))) }), world, 'sea');
  sea.renderOrder = 1;
  const lm = mat(LAND_VS, LAND_FS);
  const land = landGeometry(level, 7).map(g => add(g, lm, world, 'shore'));

  // the star hangs beyond the far rim as the usual cameras see it
  const bearing = o.sunBearing ?? TUNE.sunBearing;
  const sunFlat = new THREE.Vector3(Math.sin(bearing), 0, Math.cos(bearing));
  const sunM = keep(new THREE.ShaderMaterial({ ...premul, vertexShader: SUN_VS, fragmentShader: SUN_FS, uniforms: { uSunW: V3(), uSize: U(500), uSunC: C(1, 0.6, 0.3), uK: U(0), uT: u.uT } }));
  const sun = add(new THREE.PlaneGeometry(2, 2), sunM, root, 'sun'); sun.renderOrder = -1;

  let stars = null;
  if (o.stars ?? !o.t) {
    const n = 2500, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - y * y); p.set([Math.cos(a) * s * 2400, y * 2400, Math.sin(a) * s * 2400], i * 3); }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    stars = new THREE.Points(g, keep(new THREE.PointsMaterial({ color: 0xc8d8ff, size: 1.5, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false }))); stars.frustumCulled = false; root.add(stars);
  }

  pinBounds(root, radius, -radius, radius * 0.3);
  (o.parent || R.world).add(root);

  // the story raises the shore as a task of its own, so a vista placed in a set waits to be told
  const autoShore = o.autoShore ?? !o.t;
  const S = { tilt: 0, ocean: 0, breach: 0, dawn: 0, shore: null, chaos: 0, t: 0, work: 0, spin: 0 };
  // The world rolls about the line of sight of the usual cameras, so that the turn reads in profile
  // and the face of the city stays in view.
  const lean = o.tiltBearing ?? bearing + TUNE.orbitLean;
  const axis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.sin(lean), 0, Math.cos(lean))).normalize();
  const tmp = new THREE.Vector3(), sl = new THREE.Vector3(), q = new THREE.Quaternion(), inv = new THREE.Matrix4(), m3 = new THREE.Matrix3();
  const mixc = (c, a, b, t) => c.setRGB(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
  const size = new THREE.Vector2();

  const api = {
    root, kind: 'orbit', radius, state: S, disc: world,
    // Where things are, in the frame of `root` before any tilt.
    anchors: { breach: [0, BREACH_Y * radius / R0, radius], sea: SEA * radius / R0, outer: OUTER * radius / R0, depth: (UNDER - 210) * radius / R0 },
    set(p = {}) {
      for (const k of ['tilt', 'ocean', 'breach', 'dawn', 'shore', 'chaos']) if (p[k] !== undefined && p[k] !== null) {
        const v = clamp(+p[k] || 0, 0, 1); if (k === 'ocean' && Math.abs(v - S.ocean) > 1e-4 && S.started) S.work = 1; S[k] = v;
      }
      return api;
    },
    update(dt = 0, camera = R.camera) {
      if (dt > 0) S.started = true; S.t += dt; S.work = damp(S.work, 0, 0.8, dt);
      const mo = R.settings?.motion ?? 1;
      const shore = S.shore ?? (autoShore ? smooth((S.ocean - 0.6) / 0.4) : 0);
      const dawn = S.dawn, tilt = smooth(S.tilt);
      u.uT.value = S.t; u.uOcean.value = S.ocean; u.uShore.value = shore; u.uBreach.value = S.breach; u.uDawn.value = dawn; u.uWork.value = Math.max(S.work, S.ocean > 0 && S.ocean < 1 ? 0.6 : 0);

      // the disc leans its face toward the star
      world.quaternion.setFromAxisAngle(axis, tilt * TUNE.orbitTiltRad);
      // until then the star lies hidden below the plane of the world
      const el = lerp(TUNE.sunLowRad, TUNE.sunHighRad, smooth(Math.max(dawn, tilt)));
      const sunDir = tmp.copy(sunFlat).multiplyScalar(Math.cos(el)).setY(Math.sin(el)).normalize();
      root.updateMatrixWorld(true);
      const sc = root.matrixWorld.getMaxScaleOnAxis() * radius / R0;
      sunM.uniforms.uSunW.value.copy(sunDir).multiplyScalar(1800 * sc).applyMatrix4(root.matrixWorld);
      u.uSunV.value.copy(sunDir).transformDirection(root.matrixWorld);
      // surfaces take their light from a little higher and further round, so that faces toward the eye are touched by it
      const lb = bearing + TUNE.sunSwing, le = el + 0.2;
      u.uSunD.value.set(Math.sin(lb) * Math.cos(le), Math.sin(le), Math.cos(lb) * Math.cos(le)).transformDirection(root.matrixWorld);
      sunM.uniforms.uSize.value = 1300 * sc;
      const sunK = smooth(Math.max(dawn * 1.6, tilt * 1.2 - 0.1));
      sunM.uniforms.uK.value = sunK; sun.visible = sunK > 0.001;
      mixc(sunM.uniforms.uSunC.value, [1, 0.36, 0.12], [1, 0.55, 0.25], dawn);

      const light = smooth((dawn - 0.05) / 0.8);
      mixc(u.uSunC.value, [1.0, 0.42, 0.15], [1.0, 0.68, 0.40], light).multiplyScalar(3.6 * light);
      mixc(u.uKeyC.value, [0.26, 0.32, 0.42], [0.1, 0.14, 0.22], light);
      mixc(u.uAmb.value, [0.025, 0.032, 0.045], [0.14, 0.16, 0.22], light);
      mixc(u.uHaze.value, [0.04, 0.08, 0.16], [0.22, 0.24, 0.30], light);

      world.getWorldQuaternion(q); m3.setFromMatrix4(inv.makeRotationFromQuaternion(q).invert());
      u.uKeyL.value.copy(u.uKeyD.value).applyMatrix3(m3); u.uSunL.value.copy(u.uSunD.value).applyMatrix3(m3); u.uSunR.value.copy(u.uSunV.value).applyMatrix3(m3);
      if (camera) { camera.getWorldPosition(u.uEyeL.value); world.worldToLocal(u.uEyeL.value); }

      mu.uT.value = S.t; mu.uChurn.value = S.chaos; mu.uChurnT.value += dt * (0.5 + S.chaos * 2) * mo;
      mu.uUp.value.set(0, 1, 0).applyQuaternion(q);
      mu.uNight.value = 1 - light * 0.9;
      mu.uAmb.value.copy(u.uAmb.value).multiplyScalar(1.3);
      if (light > 0.02) {
        // sunlight rakes across from the near rim; keep it a little above the roofs
        const L = u.uSunL.value; sl.set(L.x, Math.max(L.y, 0.3), L.z).normalize();
        mu.uKeyD.value.copy(sl).applyQuaternion(q); mu.uKeyC.value.copy(u.uKeyC.value).add(u.uSunC.value);
        mu.uShade.value.set(sl.x, sl.y, sl.z, R0 * 2);
      } else { mu.uKeyD.value.copy(u.uKeyD.value); mu.uKeyC.value.copy(u.uKeyC.value); mu.uShade.value.w = 0; }
      mu.uRim.value.set(lerp(0.3, 1, light), lerp(0.45, 0.7, light), lerp(0.7, 0.4, light), 0.06 + light * 0.2);

      S.spin += dt * (1 + u.uWork.value * 5) * (0.3 + 0.7 * mo);
      for (const s of spinners) s.node.rotation[s.axis] = S.spin * s.rate;

      sea.visible = S.ocean > 0.001; for (const l of land) l.visible = shore > 0.001;
     
      // the works are drawn up out of sight as the sea closes over them
      const sunk = smooth((S.ocean - 0.3) / 0.6); engine.scale.set(1 - sunk * 0.3, 1 - sunk * 0.97, 1 - sunk * 0.3); engine.visible = sunk < 0.99;
      glowM.uniforms.uK.value = S.breach; breachGlow.visible = S.breach > 0.001;
      R.renderer?.getDrawingBufferSize?.(size);
      const px = (size.y || 720) * 0.5 * (camera?.projectionMatrix?.elements[5] || 2) * sc;
      debris.material.uniforms.uPx.value = spray.material.uniforms.uPx.value = px;
      debris.material.uniforms.uK.value = S.breach; debris.visible = S.breach > 0.01;
      const sk = Math.sin(clamp(S.ocean, 0, 1) * Math.PI) * 0.5; spray.material.uniforms.uK.value = sk; spray.visible = sk > 0.01;
      if (stars) stars.material.opacity = 1 - light * 0.7;
    },
    dispose() { root.removeFromParent(); for (const x of own) x.dispose(); Models.release(R); },
  };
  api.set({ ...(o.init || {}), ...Object.fromEntries(['tilt', 'ocean', 'breach', 'dawn', 'shore'].filter(k => o[k] !== undefined).map(k => [k, o[k]])) });
  api.update(0, R.camera);
  return api;
}
