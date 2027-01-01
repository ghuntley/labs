// Terrain, sky and the built trench.
import * as THREE from 'three';
import { COMMON, litMaterial } from './shade.js';
import { Geo, M } from './soldier.js';
import { L, SPOTS, TREES, STUMPS, groundY, baseHeight, craterDepth, poolY, fbm, vnoise, armShift, routeTo } from '../layout.js';
import { rng, clamp, smooth, lerp } from '../rng.js';

const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const E = L.armLen;
export const SHELTER = { x0: -1.25, x1: 1.25, z0: L.pitZ, z1: L.pitZ + 1.75, floor: L.floorY + 0.72, top: -0.12 };

// Outline of the cut.
const wob = x => (vnoise(x * 0.7, 3.3) - 0.5) * 0.12;
export const frontAt = x => L.frontZ + armShift(x) + wob(x) * smooth(1, 3, Math.abs(x));
export const rearAt = x => {
  const a = Math.abs(x);
  const pit = 1 - smooth(L.pitHalf - 0.5, L.pitHalf + 0.5, a);
  return lerp(L.backZ + armShift(x) + wob(x + 40), L.pitZ, pit);
};

function rearGround(x, z) {
  const edge = rearAt(clamp(x, -E, E));
  const d = Math.max(0, z - edge);
  let h = (fbm(x * 0.08 + 9, z * 0.08, 3) - 0.5) * 1.6 * smooth(0, 8, d) + (fbm(x * 0.4, z * 0.4, 2) - 0.5) * 0.25;
  h += 0.45 * Math.exp(-((d - 1.0) ** 2) / 1.2); // parados
  // Spoil heaped over the shelter.
  h += 0.7 * Math.exp(-((x / 2.6) ** 2) - (((z - 3.8) / 2.2) ** 2));
  return h + smooth(10, 80, z) * 3;
}
const midAt = x => (frontAt(clamp(x, -E, E)) + rearAt(clamp(x, -E, E))) / 2;
function frontGround(x, z) {
  const fz = frontAt(clamp(x, -E, E));
  let h = groundY(x, z);
  h += 0.22 * Math.exp(-((fz - z - 1.0) ** 2) / 1.0);
  h += 1.0 * Math.exp(-((z - L.enemyZ - Math.sin(x * 0.08) * 3) ** 2) / 4);
  return h;
}
export function landY(x, z) {
  const ax = Math.abs(x);
  if (ax <= E) return z < midAt(x) ? frontGround(x, z) : rearGround(x, z);
  const m = midAt(x), k = smooth(m - 6, m + 6, z) ;
  const open = smooth(E, E + 8, ax);
  const hard = z < m ? 0 : 1;
  const w = lerp(hard, k, open);
  // A mound closes off each end of the cut.
  const mound = 0.5 * Math.exp(-((ax - E - 1.5) ** 2) / 6 - ((z - m) ** 2) / 8);
  return lerp(w < 1 ? frontGround(x, z) : 0, w > 0 ? rearGround(x, z) : 0, w) + mound;
}

function terrainGeo(q) {
  const pos = [], info = [], idx = [];
  const nx = [60, 110, 170][q], nzF = [50, 90, 140][q], nzR = [10, 18, 26][q];
  const xs = [];
  for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, a = Math.abs(u); xs.push(Math.sign(u) * (a * 28 + a * a * a * 170)); }
  const strip = (rows, zf, front, sd) => {
    const base = pos.length / 3;
    for (let j = 0; j <= rows; j++) for (const x of xs) {
      const z = zf(x, j / rows);
      const y = Math.abs(x) <= E ? (sd < 0 ? frontGround(x, z) : rearGround(x, z)) : landY(x, j === 0 ? midAt(x) : z);
      pos.push(x, y, z);
      const cd = front && z < 0 ? craterDepth(x, z) : 0;
      info.push(cd, cd < 0 ? clamp(poolY(x, z) - y, -1, 2) : -1);
    }
    const W = xs.length;
    for (let j = 0; j < rows; j++) for (let i = 0; i < W - 1; i++) {
      const a = base + j * W + i, b = a + 1, c = a + W, d = c + 1;
      if (front) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  };
  const cx = x => clamp(x, -E, E);
  // Beyond the ends the two halves meet in a seam hidden under spoil.
  for (const e of [-E - 0.01, -E, E, E + 0.01]) xs.push(e);
  xs.sort((a, b) => a - b);
  const f0 = x => Math.abs(x) > E ? midAt(x) : frontAt(x) - 0.05;
  const r0 = x => Math.abs(x) > E ? midAt(x) : rearAt(x) + 0.05;
  strip(nzF, (x, v) => f0(x) - (v * 40 + v * v * 170), true, -1);
  strip(nzR, (x, v) => r0(x) + (v * 12 + v * v * 90), false, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('info', new THREE.Float32BufferAttribute(info, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const TERRAIN_V = /* glsl */`
attribute vec2 info;
varying vec3 vW, vN; varying vec2 vInfo;
void main(){ vW = position; vN = normal; vInfo = info; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

export const RIPPLE = /* glsl */`
vec2 ripples(vec2 p, float t) {
  vec2 acc = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 q = p * (2.2 + float(i) * 1.3) + float(i) * 7.3;
    vec2 c = floor(q), f = fract(q) - 0.5;
    float h = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453);
    float ph = fract(t * 1.3 + h);
    vec2 o = f - (vec2(h, fract(h * 7.1)) - 0.5) * 0.4;
    float d = length(o);
    float ring = sin((d - ph * 0.45) * 60.0) * (1.0 - smoothstep(0.0, 0.12, abs(d - ph * 0.45))) * (1.0 - ph);
    acc += o / (d + 1e-3) * ring;
  }
  return acc;
}`;

const TERRAIN_F = /* glsl */`
${COMMON}
${RIPPLE}
uniform float uRain;
varying vec3 vW, vN; varying vec2 vInfo;
void main() {
  vec3 v = cameraPosition - vW; float dist = length(v); v /= dist;
  vec3 n = normalize(vN);
  vec2 uv = vW.xz;
  // Lean the projection over on steep banks so the grain does not smear.
  vec2 tuv = uv + vec2(vW.y * 0.6, vW.y * 0.8) * (1.0 - n.y) * 2.0;
  vec4 a = texture2D(uNoise, uv * 0.05);
  vec4 b = texture2D(uNoise, uv * 0.31);
  float near = 1.0 - smoothstep(20.0, 80.0, dist);
  // Three scales of churned earth; the middle one turned to hide tiling.
  vec4 m0 = texture2D(uMud, tuv * 0.11);
  vec2 uv1 = mat2(0.8, 0.6, -0.6, 0.8) * tuv * 0.37;
  vec4 m1 = texture2D(uMud, uv1);
  vec2 s1 = (m1.gb - 0.5) * mat2(0.8, 0.6, -0.6, 0.8);
  float close = 1.0 - smoothstep(6.0, 22.0, dist);
  vec4 m2 = close > 0.0 ? texture2D(uMud, tuv * 1.35 + 0.21) : vec4(0.5);
  vec2 sl = ((m0.gb - 0.5) * 0.8 + s1 * 0.7 * (0.4 + 0.6 * near) + (m2.gb - 0.5) * 0.5 * close) * (0.5 + 0.5 * smoothstep(0.7, 0.95, n.y));
  float cav = mix(m0.a, m0.a * 0.45 + m1.a * 0.55, near) + (m2.a - 0.5) * 0.5 * close;
  float hgt = m0.r * 0.5 + m1.r * 0.5;
  float depth = -vInfo.x;
  // Standing water, level in each shell hole, with a ragged shore.
  float pool = vInfo.y + (hgt - 0.5) * 0.12;
  float puddle = smoothstep(0.0, 0.025, pool);
  float shore = smoothstep(-0.22, 0.0, pool);
  // Water lying in the small hollows of flat ground.
  float slick = smoothstep(0.34, 0.27, hgt + (a.g - 0.5) * 0.25) * smoothstep(0.95, 0.995, n.y) * 0.6;
  float wetness = max(puddle, slick);
  vec3 mud = mix(vec3(0.075, 0.057, 0.041), vec3(0.13, 0.1, 0.072), a.r);
  mud = mix(mud, vec3(0.16, 0.13, 0.095), smoothstep(0.05, 0.3, -depth) * 0.5); // fresh spoil on rims
  mud *= 0.8 + 0.4 * b.g;
  mud *= 0.65 + 0.7 * clamp(cav, 0.0, 1.0);
  // Scraps of dead grass far out.
  mud = mix(mud, vec3(0.075, 0.078, 0.05), smoothstep(0.62, 0.8, a.b) * 0.45 * (1.0 - smoothstep(0.0, 0.2, abs(depth))));
  mud *= 1.0 - 0.35 * shore;
  float ao = mix(1.0, 0.6, smoothstep(0.0, 1.2, depth)) * clamp(0.55 + cav * 0.9, 0.4, 1.2);
  vec3 nn = normalize(n + vec3(sl.x, 0.0, sl.y) * (1.0 - wetness * 0.9));
  // Hollows hold the shine; the tops of clods are duller.
  float gloss = (0.12 + 0.24 * smoothstep(0.55, 0.3, cav) + 0.1 * b.r + 0.12 * shore) * (0.6 + 0.4 * smoothstep(0.75, 0.95, n.y)) * mix(0.6, 1.0, uWet);
  vec3 col = lightSurface(vW, nn, v, mud, gloss, ao, 0.1) + mud * uSky * 0.7 * max(dot(nn, normalize(vec3(-0.5, 0.6, 0.6))), 0.0) * ao;
  if (wetness > 0.01) {
    vec2 rp = ripples(uv * 1.4, uTime) * uRain * near;
    vec2 sw = (texture2D(uNoise, uv * 0.5 + uTime * 0.03).gb - 0.5) * 0.07;
    vec3 wn = normalize(vec3(rp.x * 0.08 + sw.x, 1.0, rp.y * 0.08 + sw.y));
    float fres = 0.03 + 0.97 * pow(1.0 - max(dot(wn, v), 0.0), 5.0);
    vec3 r = reflect(-v, wn);
    vec3 skyc = uFogCol * 1.3 + uSky * 0.5 + uGlowCol * pow(max(dot(r, uGlowDir), 0.0), 5.0) * 1.2;
    // The far wall of the hole is mirrored dark along its edge.
    skyc *= mix(0.35, 1.0, smoothstep(0.02, 0.25, pool + slick * 0.1));
    vec3 l; vec3 kc = keyAt(vW, l);
    float sp = pow(max(dot(r, l), 0.0), 60.0) * 1.2 + pow(max(dot(r, l), 0.0), 8.0) * 0.06;
    vec3 body = lightSurface(vW, wn, v, vec3(0.06, 0.046, 0.032), 0.0, 0.8, 0.3);
    vec3 wc = mix(body, skyc, fres * 0.85) + kc * sp;
    col = mix(col, wc, wetness);
  }
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}`;

const SKY_V = /* glsl */`varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }`;
const SKY_F = /* glsl */`
${COMMON}
uniform vec3 uZenith, uHorizon, uDawnCol;
uniform float uDawn, uFlash, uCloud;
uniform vec4 uBurst[3];
uniform vec3 uWind;
varying vec3 vD;
void main() {
  vec3 d = normalize(vD);
  float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.5, h), 0.5));
  float g = max(dot(d, uGlowDir), 0.0);
  vec3 glow = uGlowCol * (g * g * g * 0.5 + pow(g, 12.0) * 0.6);
  // Dawn band low in the east-northeast.
  vec3 dd = normalize(vec3(0.55, 0.02, -0.83));
  float dg = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(dd.x, 0.0, dd.z))), 0.0);
  vec3 dawn = uDawnCol * uDawn * (0.08 + 0.92 * dg * dg * dg) * exp(-h * 7.0);
  col += dawn;
  // Cloud deck.
  vec2 uv = d.xz / (h + 0.08);
  vec2 w = vec2(uTime * 0.004, uTime * 0.002);
  float c1 = texture2D(uNoise, uv * 0.06 + w).r;
  float c2 = texture2D(uNoise, uv * 0.17 + w * 1.7 + c1 * 0.2).g;
  float c3 = texture2D(uNoise, uv * 0.5 + w * 2.5).b;
  float cl = c1 * 0.6 + c2 * 0.3 + c3 * 0.1;
  float dens = smoothstep(0.25, 0.75, cl + uCloud * 0.25);
  vec3 cloudLit = mix(col, col - dawn * 0.6, 0.7) * (0.5 + 0.9 * c2);
  float edge = smoothstep(0.35, 0.75, c2 * 0.7 + c1 * 0.5) * (1.0 - smoothstep(0.7, 1.0, cl) * 0.6);
  cloudLit += uDawnCol * uDawn * (0.1 + 0.9 * dg * dg) * edge * exp(-h * 3.0) * 0.9;
  // Gun flashes lighting cloud bellies along the horizon.
  for (int i = 0; i < 3; i++) {
    vec3 bd = normalize(vec3(uBurst[i].x, 0.05, uBurst[i].z));
    float f = max(dot(d, bd), 0.0);
    cloudLit += vec3(1.0, 0.55, 0.28) * uBurst[i].w * (pow(f, 30.0) * 1.5 + pow(f, 6.0) * 0.25) * (0.4 + cl) * exp(-h * 4.0);
  }
  cloudLit += uKeyCol * (1.0 - uKeyPos.w) * (0.15 + 0.5 * cl * cl) * (1.0 - 0.95 * min(uDawn, 1.0));
  vec3 kd = normalize(uKeyPos.xyz - cameraPosition);
  float kg = max(dot(d, kd), 0.0);
  cloudLit += uKeyCol * uKeyPos.w * (pow(kg, 6.0) * 0.05 + pow(kg, 40.0) * 0.15) * (0.5 + cl);
  col = mix(col, cloudLit, dens * smoothstep(0.0, 0.12, h));
  col += glow;
  col += uKeyCol * uKeyPos.w * pow(kg, 300.0) * 0.3;
  // Melt into the fog at the horizon.
  vec3 fc = fogColor(cameraPosition, normalize(vec3(d.x, max(d.y, 0.0) * 0.3, d.z)), 400.0);
  col = mix(fc, col, smoothstep(-0.02, 0.16, d.y));
  gl_FragColor = vec4(col, 1.0);
}`;

// ---------- props ----------
function sandbagGeo(q = 2) {
  const g = new THREE.SphereGeometry(1, q > 1 ? 12 : q ? 8 : 6, q > 1 ? 8 : q ? 6 : 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const sq = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    x = sq(x, 0.45) * 0.31; y = sq(y, 0.7) * 0.1; z = sq(z, 0.55) * 0.17;
    const mid = 1 - Math.abs(x) / 0.31;
    y -= 0.025 * mid * mid * (y > 0 ? 1 : -0.3); // slumped middle
    const pinch = 1 - 0.45 * smooth(0.18, 0.31, Math.abs(x));
    const lump = (vnoise(x * 9 + 5, z * 9 + y * 7) - 0.5) * 0.035;
    // Tied ear at one end.
    const ear = x > 0.27 ? 1.12 : 1;
    p.setXYZ(i, x * ear, y * pinch + lump, z * (0.55 + 0.45 * pinch) * (1 + 0.12 * mid) + lump);
  }
  g.computeVertexNormals();
  return g;
}

function treeInto(g, t, r) {
  const y0 = groundY(t.x, t.z) - 0.3;
  const col = lin(0x3a332c);
  const segs = 7;
  let p = [t.x, y0, t.z], rad = 0.16 + t.h * 0.035;
  const top = [];
  for (let i = 0; i < segs; i++) {
    const f = (i + 1) / segs;
    const q = [t.x + t.lean * t.h * f + (r() - 0.5) * 0.15, y0 + t.h * f, t.z + (r() - 0.5) * 0.15];
    const r1 = rad * (i === segs - 1 ? 0.15 : 0.86);
    g.rod(p, q, rad, r1, col, 3.3, 7);
    top.push([q, r1]);
    p = q; rad = r1;
  }
  // Splinters
  for (let i = 0; i < 4; i++) {
    const [q] = top[segs - 2];
    g.rod(q, [q[0] + (r() - 0.5) * 0.5, q[1] + r.range(0.6, 1.8), q[2] + (r() - 0.5) * 0.5], 0.07, 0.005, col, 3.3, 4);
  }
  const nb = 2 + Math.floor(r() * 4);
  for (let i = 0; i < nb; i++) {
    const [q, rr] = top[2 + Math.floor(r() * (segs - 3))];
    const a = r() * 6.28, len = r.range(0.6, 2.2);
    const m = [q[0] + Math.cos(a) * len * 0.6, q[1] + len * r.range(0.2, 0.7), q[2] + Math.sin(a) * len * 0.6];
    const e = [m[0] + Math.cos(a + 0.4) * len * 0.5, m[1] + len * r.range(-0.3, 0.6), m[2] + Math.sin(a + 0.4) * len * 0.5];
    g.rod(q, m, rr * 0.6, rr * 0.35, col, 3.3, 5);
    g.rod(m, e, rr * 0.35, 0.01, col, 3.3, 4);
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(); g.rod([t.x, y0 + 0.7, t.z], [t.x + Math.cos(a) * 0.7, y0, t.z + Math.sin(a) * 0.7], 0.14, 0.05, col, 3.3, 5); }
}

function corrugated(w, h, along = 'x') {
  const n = Math.round(w / 0.06);
  const g = new THREE.PlaneGeometry(w, h, n, 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, ((i % (n + 1)) % 2 ? 0.012 : -0.012) + (vnoise(p.getX(i) * 2 + 9, p.getY(i) * 2) - 0.5) * 0.06);
  g.computeVertexNormals();
  return g;
}

// Gaps in our wire where a man can crawl through.
const GAPS = [0, 1, 2].map(i => routeTo(i).pts[1].x);
const inGap = x => GAPS.some(g => Math.abs(g - x) < 1.6);

export function buildWorld(U, scene, q) {
  const r = rng(77);
  const out = { U };
  const terrainMat = new THREE.ShaderMaterial({ uniforms: { ...U, uRain: { value: 1 } }, vertexShader: TERRAIN_V, fragmentShader: TERRAIN_F });
  out.terrain = new THREE.Mesh(terrainGeo(q), terrainMat);
  out.terrain.frustumCulled = false;
  scene.add(out.terrain);

  out.skyU = { ...U, uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uDawnCol: { value: new THREE.Color(1.0, 0.55, 0.32) },
    uDawn: { value: 0 }, uFlash: { value: 0 }, uCloud: { value: 0.5 }, uBurst: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, -1, 0)) }, uWind: { value: new THREE.Vector3() } };
  out.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({ uniforms: out.skyU, vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false }));
  out.sky.frustumCulled = false; out.sky.renderOrder = 10;
  out.sky.userData.noShadow = true;
  scene.add(out.sky);

  const g = new Geo();
  const wood = (k = 1) => { const j = r.range(0.7, 1.2) * k; return lin(0x54463a).map(v => v * j); };
  const earth = lin(0x4d3e30);
  const F = L.floorY, S = SHELTER;
  const I = new THREE.Matrix4();

  // Earth wall following a contour. side=+1 faces +z.
  const wall = (x0, x1, zf, side, y0 = F - 0.3, y1 = null, skip = null) => {
    const nxs = Math.ceil((x1 - x0) * (q ? 6 : 3)), nys = q ? 12 : 6;
    const pos = [], idx = [];
    for (let j = 0; j <= nys; j++) for (let i = 0; i <= nxs; i++) {
      const x = lerp(x0, x1, i / nxs), z0 = zf(x);
      const top = y1 ?? landY(x, z0 - side * 0.06) + 0.04;
      const y = lerp(y0, top, j / nys);
      const dz = (zf(x + 0.05) - zf(x - 0.05)) / 0.1, nl = Math.hypot(dz, 1);
      const nx = -dz / nl * side, nz = 1 / nl * side;
      const bump = ((fbm(x * 1.4 + z0, y * 1.4, 3) - 0.45) * 0.22 + 0.1 * (1 - j / nys)) * (j === nys ? 0 : 1);
      pos.push(x + nx * bump, y, z0 + nz * bump);
    }
    for (let j = 0; j < nys; j++) for (let i = 0; i < nxs; i++) {
      const xm = lerp(x0, x1, (i + 0.5) / nxs), ym = lerp(y0, 0, (j + 0.5) / nys);
      if (skip && skip(xm, ym)) continue;
      const a = j * (nxs + 1) + i, b = a + 1, c = a + nxs + 1, d = c + 1;
      if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setIndex(idx); pg.computeVertexNormals();
    g.add(pg, I, v => earth.map(c => c * (0.7 + 0.6 * vnoise(v.x * 2 + v.z, v.y * 3))), 6, (x, y) => 0.4 + 0.6 * smooth(F, 0.1, y));
  };
  wall(-E, E, frontAt, 1);
  wall(-E, S.x0, rearAt, -1); wall(S.x1, E, rearAt, -1);
  wall(S.x0, S.x1, rearAt, -1, S.top, null);
  wall(S.x0, S.x1, rearAt, -1, F - 0.3, S.floor);
  // End caps
  for (const s of [-1, 1]) {
    const z0 = frontAt(s * E), z1 = rearAt(s * E);
    g.box(0.6, 2.8, z1 - z0 + 1.5, s * (E + 0.3), F + 1.2, (z0 + z1) / 2, earth, 6, 0, 0, 0, 0.5);
  }
  g.box(2 * E + 2, 0.2, 12, 0, F - 0.12, 2, earth, 6, 0, 0, 0, 0.4);

  // Tangent angle of a contour.
  const ang = (zf, x) => -Math.atan2(zf(x + 0.1) - zf(x - 0.1), 0.2);

  // --- revetment on both walls ---
  const revet = (zf, side, x0, x1) => {
    for (let x = x0; x < x1 - 0.5; x += 1.4) {
      const cx = x + 0.7, a = ang(zf, cx), z = zf(cx) + side * 0.1;
      const off = (d, lx = 0) => [cx + Math.cos(a) * lx + Math.sin(a) * d * side, z - Math.sin(a) * lx + Math.cos(a) * d * side];
      const kind = r();
      const [px, pz] = off(0.08, -0.7);
      if (Math.abs(px) > 0.8 || side < 0) g.box(0.12, 2.05, 0.12, px, F + 0.95, pz, wood(), 3.3, (r() - 0.5) * 0.06, a, (r() - 0.5) * 0.06);
      const y0 = side > 0 ? L.stepY : F + 0.3, h = -0.12 - y0;
      if (kind < 0.5) {
        const n = Math.floor(h / 0.17);
        for (let i = 0; i < n; i++) if (r() > 0.1) g.box(1.36, 0.155, 0.04, cx, y0 + 0.09 + i * 0.17, z, wood(), 3, 0, a + (r() - 0.5) * 0.03, (r() - 0.5) * 0.04, 0.55 + 0.45 * i / n);
      } else if (kind < 0.68 && Math.abs(cx) > 1.5) {
        g.add(corrugated(1.36, h), M(cx, y0 + h / 2, z, 0, a + (side < 0 ? Math.PI : 0), (r() - 0.5) * 0.04), lin(0x3e4143), 8, 0.8);
      } else {
        // Woven withies between upright stakes.
        for (let k = 0; k < 5; k++) { const [sx, sz] = off(0.0, -0.6 + k * 0.3); g.rod([sx, y0, sz], [sx + (r() - 0.5) * 0.05, y0 + h + r() * 0.1, sz], 0.025, 0.02, wood(0.7), 3.3, 5); }
        const n = Math.floor(h / (q ? 0.055 : 0.11));
        for (let i = 0; i < n; i++) {
          const y = y0 + 0.04 + i * h / n, c = wood(0.75), sag = (r() - 0.5) * 0.06;
          let prev = null;
          for (let k = 0; k <= (q ? 4 : 1); k++) {
            const f = k / (q ? 4 : 1), [sx, sz] = off(((k + i) % 2 ? 0.03 : -0.01), -0.7 + f * 1.4), pt = [sx, y + Math.sin(f * 3.1) * sag, sz];
            if (prev) g.rod(prev, pt, 0.026, 0.024, c, 3, 4); prev = pt;
          }
        }
      }
    }
  };
  revet(frontAt, 1, -E + 0.2, E);
  revet(rearAt, -1, -E + 0.2, -L.pitHalf - 0.4);
  revet(rearAt, -1, L.pitHalf + 0.5, E);

  // Fire step along the front.
  for (let x = -10; x < 10; x += 1) {
    const cx = x + 0.5, a = ang(frontAt, cx), z = frontAt(cx);
    const at = d => [cx + Math.sin(a) * d, z + Math.cos(a) * d];
    let [px, pz] = at(0.3);
    g.box(1.04, L.stepY - F + 0.2, 0.62, px, (L.stepY + F - 0.2) / 2 - 0.03, pz, earth, 6, 0, a, 0, 0.6);
    for (const d of [0.2, 0.46]) { [px, pz] = at(d); g.box(0.98, 0.05, 0.24, px, L.stepY - 0.02 + r() * 0.01, pz, wood(), 3, 0, a + (r() - 0.5) * 0.04, (r() - 0.5) * 0.02); }
    [px, pz] = at(0.62);
    g.box(1.0, 0.22, 0.04, px, L.stepY - 0.14, pz, wood(0.8), 3, 0, a);
    g.box(0.08, 0.7, 0.08, px + 0.45, L.stepY - 0.35, pz + 0.03, wood(0.8), 3.3, 0, a);
  }

  // --- shelter dug under the parados ---
  {
    const w = S.x1 - S.x0, d = S.z1 - S.z0, h = S.top - S.floor, cz = (S.z0 + S.z1) / 2, cy = (S.top + S.floor) / 2;
    g.box(w + 0.4, 0.3, d + 0.2, 0, S.floor - 0.15, cz, earth, 6, 0, 0, 0, 0.6);
    g.box(w + 0.4, h + 0.4, 0.2, 0, cy, S.z1 + 0.1, earth, 6, 0, 0, 0, 0.5);
    g.box(w + 0.6, 0.3, d + 0.4, 0, S.top + 0.17, cz + 0.1, earth, 6, 0, 0, 0, 0.5);
    for (const s of [-1, 1]) {
      g.box(0.2, h + 0.4, d, s * (w / 2 + 0.1), cy, cz, earth, 6, 0, 0, 0, 0.5);
      for (let i = 0; i < 7; i++) g.box(0.04, 0.15, d, s * (w / 2 - 0.02), S.floor + 0.1 + i * 0.165, cz, wood(), 3, (r() - 0.5) * 0.02, 0, 0, 0.75);
    }
    for (let i = 0; i < 7; i++) g.box(w, 0.15, 0.04, 0, S.floor + 0.1 + i * 0.165, S.z1 - 0.02, wood(), 3, 0, 0, (r() - 0.5) * 0.03, 0.75);
    for (const zz of [S.z0 + 0.02, cz, S.z1 - 0.1]) {
      for (const s of [-1, 1]) g.box(0.14, h + (zz < S.z0 + 0.1 ? 0.7 : 0), 0.14, s * (w / 2 - 0.07), cy - (zz < S.z0 + 0.1 ? 0.35 : 0), zz, wood(0.9), 3.3);
      g.box(w + 0.2, 0.15, 0.16, 0, S.top - 0.06, zz, wood(0.9), 3);
    }
    for (let i = 0; i < 11; i++) g.box(0.22, 0.04, d, S.x0 + 0.12 + i * 0.226, S.top + 0.01, cz, wood(0.8), 3, 0, 0, 0, 0.6);
    for (let i = 0; i < 8; i++) g.box(w - 0.1, 0.04, 0.2, 0, S.floor + 0.02, S.z0 + 0.12 + i * 0.215, wood(0.9), 3);
    // Sill boards
    for (let i = 0; i < 3; i++) g.box(w, 0.18, 0.05, 0, S.floor - 0.1 - i * 0.19, S.z0 - 0.03, wood(0.8), 3);
    // Corrugated hood
    g.add(corrugated(w + 0.5, 0.8), M(0, S.top + 0.1, S.z0 - 0.3, -Math.PI / 2 - 0.22, 0, 0), lin(0x55585a), 8);
    // A rolled gas curtain over the door.
    g.rod([S.x0 + 0.1, S.top - 0.17, S.z0 + 0.12], [S.x1 - 0.1, S.top - 0.17, S.z0 + 0.12], 0.06, 0.06, lin(0x4a4436), 0, 8);
    // Kit on the back wall: a shelf, bottles, a hanging map case, candle stubs.
    g.box(0.7, 0.03, 0.2, -0.6, S.floor + 0.62, S.z1 - 0.14, wood(), 3);
    g.cyl(0.035, 0.035, 0.2, -0.8, S.floor + 0.735, S.z1 - 0.14, lin(0x1e2a1c), 2);
    g.cyl(0.04, 0.04, 0.09, -0.6, S.floor + 0.68, S.z1 - 0.14, lin(0x777777), 2);
    g.box(0.16, 0.05, 0.11, -0.42, S.floor + 0.66, S.z1 - 0.14, lin(0x5a1e18), 9, 0, 0.3);
    g.box(0.03, 0.26, 0.3, S.x0 + 0.06, S.floor + 0.6, cz - 0.2, lin(0x4a2e1a), 9);
    g.box(0.4, 0.3, 0.3, S.x0 + 0.3, S.floor + 0.19, S.z1 - 0.25, lin(0x54452f), 3, 0, 0.1);
  }

  // --- stores ---
  const crate = (x, y, z, w, h, d, ry = 0, col = 0x54452f) => {
    const c = lin(col).map(v => v * r.range(0.8, 1.1));
    g.box(w, h, d, x, y + h / 2, z, c, 3, 0, ry);
    for (const s of [-1, 1]) {
      const ox = Math.cos(ry) * s * w * 0.36, oz = -Math.sin(ry) * s * w * 0.36;
      g.box(0.05, h + 0.02, d + 0.02, x + ox, y + h / 2, z + oz, c.map(v => v * 0.7), 3, 0, ry);
    }
    g.box(w * 0.4, 0.05, d + 0.012, x, y + h * 0.55, z, lin(0x2a2622), 3, 0, ry);
  };
  {
    const { x } = SPOTS.stores, zz = rearAt(x) - 0.35, y = F + 0.72;
    // Trestle shelf keeping the boxes just clear of the water.
    g.box(1.5, 0.05, 0.6, x + 0.2, y - 0.03, zz, wood(), 3, 0, ang(rearAt, x));
    for (const s of [-0.6, 0.6]) for (const t of [-0.22, 0.22]) g.box(0.07, 1, 0.07, x + 0.2 + s, y - 0.5, zz + t, wood(0.8), 3.3);
    crate(x - 0.15, y, zz, 0.55, 0.26, 0.36, 0.08);
    crate(x + 0.5, y, zz + 0.02, 0.55, 0.26, 0.36, -0.1);
    crate(x + 0.45, y + 0.26, zz + 0.03, 0.5, 0.24, 0.32, 0.15);
    g.box(0.28, 0.17, 0.15, x - 0.15, y + 0.345, zz, lin(0x46503c), 2, 0, 0.4);
    // Rum jar
    g.ball(0.13, x + 0.95, y + 0.13, zz, lin(0x8a7458), 9, 1, 1.1, 1);
    g.cyl(0.04, 0.035, 0.1, x + 0.95, y + 0.3, zz, lin(0x8a7458), 9);
    out.stores = new THREE.Vector3(x + 0.2, y + 0.3, zz);
  }
  // Odds along the walls.
  crate(7.2, L.stepY, frontAt(7.2) + 0.32, 0.5, 0.26, 0.34, 0.1);
  crate(-7.8, L.stepY, frontAt(-7.8) + 0.32, 0.5, 0.26, 0.34, -0.15);
  crate(-8.3, L.stepY, frontAt(-8.3) + 0.32, 0.4, 0.22, 0.3, 0.2);
  for (let i = 0; i < 4; i++) g.cyl(0.045, 0.045, 0.11, 7.05 + (i % 2) * 0.12 + (i > 1 ? 0.2 : 0), L.stepY + 0.315 - (i > 1 ? 0.26 : 0) + (i > 1 ? 0 : 0), frontAt(7.2) + 0.3 + (i > 1 ? 0.05 : (i % 2) * 0.1), lin(0x77746a), 2);
  // Shovel and pick
  g.rod([-1.75, F + 0.3, 1.9], [-1.95, F + 1.5, 2.25], 0.02, 0.02, wood(), 3.3);
  g.box(0.2, 0.26, 0.02, -1.74, F + 0.42, 1.92, lin(0x3a3a3a), 2, 0.28, 0.5);
  g.rod([6.0, L.stepY, frontAt(6) + 0.5], [6.15, L.stepY + 0.95, frontAt(6) + 0.15], 0.022, 0.022, wood(), 3.3);
  g.rod([5.85, L.stepY + 0.85, frontAt(6) + 0.17], [6.45, L.stepY + 0.98, frontAt(6) + 0.17], 0.03, 0.01, lin(0x333333), 2);
  // Scaling ladder beside the sentry post
  {
    const x = -2.2, z = frontAt(x);
    for (const s of [-1, 1]) g.rod([x + s * 0.22, L.stepY, z + 0.62], [x + s * 0.22, 0.5, z + 0.14], 0.03, 0.03, wood(), 3.3);
    for (let i = 1; i < 7; i++) { const f = i / 7; g.rod([x - 0.22, lerp(L.stepY, 0.5, f), z + lerp(0.62, 0.14, f)], [x + 0.22, lerp(L.stepY, 0.5, f), z + lerp(0.62, 0.14, f)], 0.02, 0.02, wood(), 3.3); }
  }
  // Signboard
  g.box(0.7, 0.2, 0.03, -5.6, -0.45, rearAt(-5.6) - 0.2, lin(0x8c8470), 3, 0, 0, 0.05);
  for (let i = 0; i < 6; i++) g.box(0.05, 0.09, 0.035, -5.85 + i * 0.1, -0.45 + (i - 2.5) * 0.005, rearAt(-5.6) - 0.2, lin(0x1a1a1a), 3);
  // Telephone wire
  for (let x = -E; x < E; x += 0.7) {
    const y = k => -0.3 - Math.abs(Math.sin(k * 2.24)) * 0.07;
    g.rod([x, y(x), frontAt(x) + 0.24], [x + 0.7, y(x + 0.7), frontAt(x + 0.7) + 0.24], 0.008, 0.008, lin(0x151515), 9, 4);
  }

  // --- hand pump ---
  {
    const x = SPOTS.pump.x, z = rearAt(x) - 0.4, c = lin(0x3d4a40);
    g.box(0.45, 0.8, 0.45, x, F + 0.4, z, wood(0.8), 3.3);
    g.cyl(0.12, 0.11, 0.75, x, F + 1.15, z, c, 2, 0, 0, 0, 14);
    g.cyl(0.15, 0.15, 0.05, x, F + 0.82, z, c, 2, 0, 0, 0, 14);
    g.cyl(0.14, 0.08, 0.1, x, F + 1.57, z, c, 2, 0, 0, 0, 14);
    // Hose up and over the parados
    const pts = [[x - 0.1, F + 1.3, z], [x - 0.35, F + 1.25, z + 0.1], [x - 0.5, F + 1.5, z + 0.25], [x - 0.55, 0.1, z + 0.3], [x - 0.6, 0.55, z + 1.2], [x - 0.7, 0.5, z + 2.5]];
    for (let i = 0; i < pts.length - 1; i++) { g.rod(pts[i], pts[i + 1], 0.045, 0.045, lin(0x3a352c), 9, 8); g.ball(0.045, ...pts[i + 1], lin(0x3a352c), 9); }
    g.rod([x, F + 1.6, z], [x, F + 1.78, z], 0.025, 0.025, c, 2);
    out.pump = new THREE.Vector3(x, F + 1.76, z);
  }
  // A timber capping the lip where the sentry rests his elbows.
  g.box(3.4, 0.07, 0.2, 0.1, -0.06, L.frontZ + 0.06, wood(0.9), 3, 0, 0.01, 0.005);
  // Spoil banked against the outside of the bags.
  {
    const pg = new THREE.PlaneGeometry(5, 2.2, 36, 14); pg.rotateX(-Math.PI / 2);
    const p = pg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + L.frontZ - 1.3, k = (L.frontZ - 0.2 - z) / 2.2;
      const y = 0.17 * smooth(1, 0.25, k) * smooth(0, 0.15, k) - 0.06 + smooth(0.8, 2, Math.abs(x)) * 0.12 - smooth(2, 2.5, Math.abs(x)) * 0.3;
      p.setXYZ(i, x, y + (fbm(x * 2.2, z * 2.2, 3) - 0.5) * 0.12, z);
    }
    pg.computeVertexNormals();
    g.add(pg, I, lin(0x4f4133), 5);
  }
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) if (r() > 0.08) g.box(1.5, 0.15, 0.05, 0.1 + s * 0.76, -0.18 - i * 0.17, L.frontZ + 0.14, wood(r.range(0.7, 1.1)), 3, 0, 0, (r() - 0.5) * 0.04, 1 - i * 0.06);
  for (const x of [-1.4, 0.1, 1.6]) g.box(0.12, 1.3, 0.1, x, -0.72, L.frontZ + 0.2, wood(0.85), 3.3, 0, 0, (r() - 0.5) * 0.05);
  // Kit hung on the wall: a haversack, a water bottle, a coil of rope.
  g.box(0.3, 0.26, 0.1, -0.8, -0.62, L.frontZ + 0.23, lin(0x5c5440), 4, 0, 0, 0.06);
  g.rod([-0.9, -0.5, L.frontZ + 0.22], [-0.8, -0.3, L.frontZ + 0.2], 0.01, 0.01, lin(0x5c5440), 4, 4); g.rod([-0.7, -0.5, L.frontZ + 0.22], [-0.8, -0.3, L.frontZ + 0.2], 0.01, 0.01, lin(0x5c5440), 4, 4);
  for (let i = 0; i < 3; i++) g.add(new THREE.TorusGeometry(0.16 - i * 0.015, 0.018, 5, 16), M(0.95 + i * 0.02, -0.6 - i * 0.02, L.frontZ + 0.2 + i * 0.03, 0, 0, 0, 0.8, 1.2, 1), lin(0x6a5c44), 4);
  // --- gas gong bracket ---
  {
    const x = SPOTS.gong.x, z = frontAt(x) + 0.2;
    g.box(0.07, 0.07, 0.4, x, -0.42, z + 0.1, wood(), 3);
    out.gongAt = new THREE.Vector3(x, -0.45, z + 0.22);
  }
  // Lantern
  {
    const { x: LX, y: LY, z: LZ } = SPOTS.lantern, c = lin(0x2a2620);
    g.rod([LX, S.top, LZ], [LX, LY + 0.13, LZ], 0.005, 0.005, lin(0x111111), 2, 4);
    g.cyl(0.07, 0.065, 0.04, LX, LY - 0.1, LZ, c, 2, 0, 0, 0, 12);
    g.cyl(0.085, 0.03, 0.06, LX, LY + 0.11, LZ, c, 2, 0, 0, 0, 12);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; g.rod([LX + Math.cos(a) * 0.062, LY - 0.1, LZ + Math.sin(a) * 0.062], [LX + Math.cos(a) * 0.062, LY + 0.1, LZ + Math.sin(a) * 0.062], 0.005, 0.005, c, 2, 4); }
    out.lantern = new THREE.Vector3(LX, LY, LZ);
  }
  // A second, feebler light down each arm: candle stubs in tins on the wall.
  out.candles = [];
  for (const x of [-5.4, 5.8]) {
    const z = frontAt(x) + 0.2, y = -0.75;
    g.box(0.2, 0.02, 0.16, x, y - 0.08, z, wood(), 3);
    g.box(0.24, 0.02, 0.2, x, y + 0.14, z, lin(0x444444), 8, 0.2);
    g.cyl(0.018, 0.018, 0.07, x, y - 0.035, z, lin(0xb0a890), 9);
    out.candles.push(new THREE.Vector3(x, y + 0.03, z + 0.02));
  }

  // --- field: trees, stumps, debris ---
  for (const t of TREES) treeInto(g, t, rng(t.s * 31));
  for (let i = 0; i < 26; i++) {
    const x = (r() < 0.5 ? -1 : 1) * r.range(25, 110), z = -r.range(30, 130);
    treeInto(g, { x, z, h: r.range(3, 10), lean: r.range(-0.15, 0.15) }, r);
  }
  for (const s of STUMPS) {
    const y = groundY(s.x, s.z) - 0.2, c = lin(0x3b342c);
    g.rod([s.x, y, s.z], [s.x + 0.05, y + s.h, s.z], 0.2, 0.13, c, 3.3, 7);
    g.rod([s.x, y + s.h * 0.7, s.z], [s.x + 0.4, y + s.h * 0.95, s.z + 0.1], 0.08, 0.03, c, 3.3, 5);
    g.rod([s.x - 0.05, y + s.h - 0.1, s.z], [s.x - 0.1, y + s.h + 0.35, s.z], 0.08, 0.01, c, 3.3, 4);
    g.ball(0.2, s.x + 0.05, y + s.h * 0.72, s.z, lin(0x45402f), 0, 1.3, 0.8, 1); // snagged rag of a coat
  }
  // A drowned limber and wheel
  {
    const x = -20, z = -36, y = groundY(x, z);
    g.box(2.2, 0.9, 1.3, x, y + 0.5, z, lin(0x3d3a30), 3, 0.2, 0.5, 0.25);
    g.rod([x + 1, y + 0.6, z], [x + 3.5, y + 1.6, z + 1], 0.06, 0.04, lin(0x3d3a30), 3);
    const wheel = (wx, wy, wz, tilt) => {
      g.add(new THREE.TorusGeometry(0.7, 0.05, 5, 18), M(wx, wy, wz, tilt, 0.4, 0), lin(0x3d3a30), 3);
      for (let i = 0; i < 6; i++) g.add(BOXG, M(wx, wy, wz, tilt, 0.4, i * 0.5236, 1.4, 0.04, 0.04), lin(0x3d3a30), 3);
    };
    wheel(x + 0.8, y + 0.6, z + 0.9, 0.3);
    wheel(22, groundY(22, -40) + 0.5, -40, -0.4);
  }
  // Scattered planks and stakes in the mud
  for (let i = 0; i < 70; i++) {
    const z = -r.range(3, 60), x = r.range(-1, 1) * (14 - z * 0.6), y = groundY(x, z);
    if (r() < 0.4) { if (z > -8) continue; g.box(r.range(0.5, 1.1), 0.05, 0.14, x, y - 0.02, z, wood(0.9), 6, r.range(-0.1, 0.1), r() * 3, r.range(-0.1, 0.1)); }
    else g.rod([x, y - 0.2, z], [x + r.range(-0.4, 0.4), y + r.range(0.5, 1.2), z + r.range(-0.4, 0.4)], 0.04, 0.03, wood(), 3.3, 5);
  }

  // --- wire ---
  const wire = new Geo();
  const iron = lin(0x2b2622);
  const pickets = [];
  for (let row = 0; row < 2; row++) {
    let prev = null;
    for (let x = -60; x <= 60; x += r.range(2.2, 3.2)) {
      const z = L.wireZ - row * 2.2 + Math.sin(x * 0.3 + row) * 0.6 + r.range(-0.3, 0.3);
      // Gaps torn by shellfire; the middle gap is the way out.
      if (inGap(x) || Math.sin(x * 0.21 + row * 2) > 0.86) { prev = null; continue; }
      if (prev && GAPS.some(g => g > prev.b[0] && g < x)) prev = null;
      const y = groundY(x, z), h = r.range(0.8, 1.25);
      const top = [x + r.range(-0.25, 0.25), y + h, z + r.range(-0.25, 0.25)];
      if (Math.abs(x) < 30 || row === 0) g.rod([x, y - 0.2, z], top, 0.035, 0.025, r() < 0.5 ? wood() : iron, 3.3, 5);
      const cur = { b: [x, y, z], t: top };
      if (prev && Math.abs(x) < 45) {
        for (let s = 0; s < 3; s++) {
          const f0 = 0.3 + s * 0.33, f1 = clamp(f0 + r.range(-0.3, 0.3), 0.15, 1);
          strand(wire, lerp3(prev.b, prev.t, f0), lerp3(cur.b, cur.t, f1), r.range(0.05, 0.2), iron);
        }
        strand(wire, lerp3(prev.b, prev.t, 0.1), cur.t, 0.05, iron);
      }
      prev = cur; pickets.push(cur);
    }
  }
  // Loose coils
  for (let i = 0; i < [10, 26, 40][q]; i++) {
    const x = r.range(-35, 35); if (GAPS.some(g => g > x - 1.5 && g < x + 5.5)) continue;
    const z = L.wireZ - r.range(-0.5, 3.5), y = groundY(x, z), len = r.range(2, 4), rad = r.range(0.3, 0.5);
    let prev = null;
    const N = q > 1 ? 48 : 28;
    for (let k = 0; k <= N; k++) {
      const f = k / N, a = f * len * 9;
      const p = [x + f * len + Math.sin(a * 0.37) * 0.1, y + rad * 0.8 + Math.sin(a) * rad, z + Math.cos(a) * rad + f * 0.5];
      if (prev) wire.rod(prev, p, 0.008, 0.008, iron, 2, 3);
      prev = p;
    }
  }

  // Far wire in front of their line, only a suggestion.
  for (let x = -90; x < 90; x += 3) { const z = L.enemyZ + 12 + Math.sin(x * 0.1) * 2, y = groundY(x, z); g.rod([x, y - 0.2, z], [x + 0.2, y + 1.2, z], 0.06, 0.05, iron, 3, 4); }

  const mat = litMaterial(U, { side: THREE.DoubleSide });
  out.mat = mat;
  out.props = new THREE.Mesh(g.build(), mat);
  out.props.frustumCulled = false;
  scene.add(out.props);
  out.wire = new THREE.Mesh(wire.build(), mat);
  out.wire.frustumCulled = false; out.wire.userData.noShadow = true; out.wire.userData.noRefl = true;
  scene.add(out.wire);

  // --- sandbags ---
  const g2 = new Geo();
  const bags = [];
  const bag = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => bags.push([x + r.range(-0.03, 0.03), y + r.range(-0.015, 0.015), z + r.range(-0.03, 0.03), ry + r.range(-0.16, 0.16) + (r() < 0.5 ? Math.PI : 0), rx + r.range(-0.08, 0.08), rz + r.range(-0.09, 0.09), s]);
  for (let x = -E; x < E; x += 0.54) {
    // Parapet: three courses, stepping back. Kept a little lower at the sentry post.
    for (let c = 0; c < 3; c++) for (let d = 0; d < (c === 2 ? 1 : 2); d++) {
      const xx = x + (c % 2) * 0.27 + d * 0.1;
      if (Math.abs(xx) < 1.75) continue;
      if ((Math.abs(xx) > 8 || q === 0) && d) continue;
      if (r() < 0.04 && c === 2) continue;
      bag(xx, 0.04 + c * 0.14 - d * 0.03, frontAt(xx) - 0.12 - d * 0.32 - c * 0.06, ang(frontAt, xx));
    }
    // Parados
    for (let c = 0; c < 2; c++) {
      const xx = x + c * 0.27;
      if (Math.abs(xx) < 1.6 && c === 0) { bag(xx, 0.12, rearAt(xx) + 0.15, 0); continue; }
      bag(xx, Math.max(0.08, landY(xx, rearAt(xx) + 0.3)) + c * 0.14, rearAt(xx) + 0.2 + c * 0.08, ang(rearAt, xx));
    }
  }
  // Stacked bags revetting the shoulders of the pit.
  for (const s of [-1, 1]) {
    // Shoulders of the pit: planking below, a few slumped courses above.
    for (let k = 0; k < 3; k++) {
      const xx = s * (L.pitHalf + 0.45 - k * 0.42), a = ang(rearAt, xx), zz = rearAt(xx);
      const nx = -Math.sin(a) * 0.12, nz = -Math.cos(a) * 0.12;
      for (let i = 0; i < 7; i++) g2.box(0.62, 0.16, 0.04, xx + nx, F + 0.4 + i * 0.17, zz + nz, wood(), 3, 0, a, (r() - 0.5) * 0.06, 0.5 + i * 0.07);
      g2.box(0.11, 2.0, 0.11, xx + nx * 1.6 + s * 0.2, F + 0.95, zz + nz * 1.6, wood(0.9), 3.3, 0, a, (r() - 0.5) * 0.08);
      for (let c = 0; c < 3; c++) if (r() > 0.15) bag(xx + nx * (1 - c * 0.4), -0.36 + c * 0.15, zz + nz * (1 - c * 0.4), a);
    }
  }
  for (let i = 0; i < 5; i++) bag(S.x0 + 0.25 + i * 0.5, S.top + 0.2, S.z0 + 0.25, 0);
  // Worn bags laid flat where the sentry rests his rifle.
  const neat = (x, y, z, ry = 0, s = 1) => bags.push([x + r.range(-0.015, 0.015), y + r.range(-0.008, 0.008), z + r.range(-0.015, 0.015), ry + r.range(-0.07, 0.07) + (r() < 0.5 ? Math.PI : 0), r.range(-0.03, 0.03), r.range(-0.04, 0.04), s]);
  for (let i = -3; i <= 3; i++) {
    neat(i * 0.54, 0.0, L.frontZ - 0.13, 0, 1.02);
    neat(i * 0.54 + 0.27, 0.09 + r.range(-0.02, 0.02), L.frontZ - 0.34, r.range(-0.1, 0.1));
  }
  // Shoulders of the loophole either side.
  for (const s of [-1, 1]) for (let c = 0; c < 2; c++) for (let k = 0; k < 2 - c; k++) bag(s * (1.1 + k * 0.55 + c * 0.35), 0.2 + c * 0.14, L.frontZ - 0.3 - c * 0.05, s * 0.15);
  for (const s of [-1, 1]) for (let c = 0; c < 12; c++) for (let k = 0; k < 5; k++) bag(s * (E - 0.1), F + 0.3 + c * 0.16, frontAt(s * E) + 0.2 + k * 0.52 + (c % 2) * 0.2, Math.PI / 2);
  for (let i = 0; i < 30; i++) { const x = r.range(-30, 30), z = frontAt(clamp(x, -E, E)) - r.range(1.6, 6); if (Math.abs(x) < 4 && z < -3) continue; bag(x, landY(x, z) + 0.03, z, r() * 3, r.range(-0.3, 0.3), r.range(-0.3, 0.3)); }
  // A few spare bags for repairs, and some slumped into the water.
  for (let i = 0; i < 5; i++) bag(-6.5 + i * 0.5, L.stepY + 0.08 + (i === 4 ? 0.1 : 0), frontAt(-6) + 0.3, r() * 0.6);

  { const extra = new THREE.Mesh(g2.build(), mat); extra.frustumCulled = false; scene.add(extra); }
  const bg = new Geo().add(sandbagGeo(q), I, lin(0x5e5544), 4, (x, y) => 0.55 + 0.45 * smooth(-0.08, 0.06, y)).build();
  const inst = new THREE.InstancedMesh(bg, litMaterial(U, { defines: { INSTANCED: 1 } }), bags.length);
  const tint = new Float32Array(bags.length * 4);
  bags.forEach(([x, y, z, ry, rx, rz, s], i) => {
    inst.setMatrixAt(i, M(x, y, z, rx, ry, rz, s * r.range(0.92, 1.08), s * r.range(0.95, 1.25), s));
    const k = r.range(0.55, 1.1) * (y < -0.8 ? 0.7 : 1); tint.set([k, k * r.range(0.95, 1.02), k * r.range(0.88, 1.05), 1], i * 4);
  });
  bg.setAttribute('iData', new THREE.InstancedBufferAttribute(tint, 4));
  inst.frustumCulled = false;
  out.bags = inst; scene.add(inst);

  // --- moving parts ---
  const gm = new Geo(), brass = lin(0xa8843e);
  gm.rod([0, 0, 0], [0, -0.12, 0], 0.006, 0.006, lin(0x222222), 2, 4);
  gm.cyl(0.058, 0.05, 0.36, 0, -0.3, 0, brass, 2, 0, 0, 0, 14);
  gm.cyl(0.066, 0.066, 0.02, 0, -0.48, 0, brass, 2, 0, 0, 0, 14);
  out.gong = new THREE.Mesh(gm.build(), mat); out.gong.position.copy(out.gongAt); scene.add(out.gong);

  const pm = new Geo();
  pm.rod([-0.08, 0, 0], [0.7, -0.1, 0], 0.022, 0.02, lin(0x3d4a40), 2);
  pm.rod([0.7, -0.1, -0.16], [0.7, -0.1, 0.16], 0.026, 0.026, wood(), 3, 8);
  const pivot = new THREE.Group(); pivot.position.copy(out.pump); pivot.rotation.y = 0.75;
  out.pumpHandle = new THREE.Mesh(pm.build(), mat); pivot.add(out.pumpHandle); scene.add(pivot);

  const lm = new Geo(); lm.ball(0.022, 0, -0.02, 0, [0.55, 0.26, 0.08], 7, 1, 1.7, 1);
  out.flame = new THREE.Mesh(lm.build(), mat); out.flame.position.copy(out.lantern); out.flame.userData.noShadow = true; scene.add(out.flame);
  const cm = new Geo(); for (const c of out.candles) cm.ball(0.014, c.x, c.y, c.z, [1.0, 0.55, 0.2], 7, 1, 1.8, 1);
  const cmesh = new THREE.Mesh(cm.build(), mat); cmesh.userData.noShadow = true; scene.add(cmesh);

  // Floating debris: duckboards and odds that ride on the water.
  const fl = new Geo();
  const board = (x, z, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry), P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
    for (const b of [-0.2, 0.2]) { const [px, pz] = P(0, b); fl.box(1.8, 0.07, 0.06, px, 0, pz, wood(0.8), 3, 0, ry); }
    for (let i = 0; i < 11; i++) { const [px, pz] = P(-0.85 + i * 0.17, 0); if (r() > 0.15) fl.box(0.09, 0.025, 0.55, px, 0.045, pz, wood(), 3, 0, ry + (r() - 0.5) * 0.1); }
  };
  board(-6.6, 0.0, 0.15); board(7.4, -0.1, -0.2); board(-10.5, frontAt(-10.5) + 1.4, -0.5);
  for (let i = 0; i < 16; i++) {
    const x = r.range(-9, 9); if (Math.abs(x) < 1.2) continue;
    const z = lerp(frontAt(x) + 0.8, rearAt(x) - 0.3, r());
    if (r() < 0.7) fl.box(r.range(0.2, 0.7), 0.03, r.range(0.06, 0.14), x, 0.005, z, wood(), 3, 0, r() * 3, r.range(-0.05, 0.05));
    else fl.cyl(0.045, 0.045, 0.11, x, 0.01, z, lin(0x6a6a60), 2, 1.4, r() * 3);
  }
  out.flotsam = new THREE.Mesh(fl.build(), mat); out.flotsam.userData.noShadow = true; scene.add(out.flotsam);
  return out;
}
const BOXG = new THREE.BoxGeometry(1, 1, 1);
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function strand(g, a, b, sag, col) {
  let p = a;
  for (let i = 1; i <= 5; i++) {
    const t = i / 5, q = lerp3(a, b, t); q[1] -= Math.sin(t * Math.PI) * sag;
    g.rod(p, q, 0.009, 0.009, col, 2, 3);
    if (i < 5) g.add(BOXG, M(q[0], q[1], q[2], i, i * 2, 0.7, 0.06, 0.008, 0.008), col, 2);
    p = q;
  }
}
