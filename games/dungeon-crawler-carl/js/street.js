// The opening street in Seattle: apartment blocks that fold into the earth, a night sky and the pillars of light.
import * as THREE from './three.js';
import { Geo } from './geo.js';
import { patch, keepAlpha, FINITE_GLSL } from './atmos.js';
import { shared } from './model.js';
import { PropBatch, SURF, pbr } from './props.js';
import { LIGHTS, LQ, withLights, lightKey } from './light.js';
import { makeWell } from './well.js';
import { clamp, TAU, rng } from '../core/util.js';

const FRONT = 10; // building line
const HASH = `float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;
// color.r = delay, color.g = height, color.b = seed: every block is crushed flat in turn
const CRUSH = `uniform float uFall; varying vec3 vB;
vec3 crush(vec3 p){ float k = clamp((uFall - color.r) / 1.3, 0.0, 1.0); float e = k * k;
  p.y = p.y * (1.0 - e * 0.97) - e * 1.5; p.x += sin(uFall * 50.0 + p.y) * 0.08 * step(0.001, k) * (1.0 - k); return p; }`;

function facade(tex, u) {
  const m = new THREE.MeshStandardMaterial({ map: tex.citybrick.a, normalMap: tex.citybrick.m, vertexColors: true, roughness: 0.9 }), deep = LQ.pom > 0;
  return patch(m, 'facade' + lightKey(), sh => {
    Object.assign(sh.uniforms, u, LIGHTS, { tNoise: { value: tex.noise }, tPlain: { value: tex.plaster.a }, tH: { value: tex.citybrick.h }, tWear: SURF.tWear });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW, vWN; ${CRUSH}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal; vB = color; transformed = crush(transformed);');
    sh.fragmentShader = withLights(sh.fragmentShader).replace('#include <common>', `#include <common>
varying vec3 vW, vWN, vB; uniform sampler2D tNoise, tPlain, tH, tWear; uniform float uFall; vec3 gEmit = vec3(0.0); float gGlass = 0.0, gRough = 0.9; vec3 gNrm; ${HASH} ${FINITE_GLSL}`)
      .replace('#include <map_fragment>', `
float seed = floor(vB.b * 255.0 + 0.5) / 255.0; vec3 alb; // snapped, or interpolation noise scrambles the hash
vec3 fn = normalize(vWN); gNrm = fn;
bool sideX = abs(vWN.x) > 0.5; vec3 fT = sideX ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
vec2 wp = vec2(sideX ? vW.z : vW.x, vW.y), gx = dFdx(wp), gy = dFdy(wp);
if (abs(vWN.y) > 0.5) alb = vec3(0.5, 0.55, 0.62);
else {
  vec3 rd = normalize(vW - cameraPosition); float camD = length(vW - cameraPosition);
  vec2 par = vec2(dot(rd, fT), rd.y) / max(-dot(rd, fn), 0.2); // metres slid per metre of depth
  float plain = step(0.55, fract(seed * 7.13));
  vec2 buv = wp / 2.4 * vec2(1.0, -1.0);
  ${deep ? `if (plain < 0.5 && camD < ${LQ.tier > 1 ? '30.0' : '14.0'}) { // relief in the brickwork
    vec2 sh = par * vec2(1.0, -1.0) * 0.012; float dep = 0.0, lod = log2(max(length(gx), length(gy)) * 200.0 + 1.0);
    for (int i = 0; i < 8; i++) { if (1.0 - textureLod(tH, buv + sh * dep, lod).r <= dep) break; dep += 0.125; }
    buv += sh * dep; }` : ''}
  vec3 nm = texture2D(normalMap, buv).rgb;
  alb = mix(texture2D(map, buv).rgb, texture2D(tPlain, wp / 4.0).rgb * 0.45, plain);
  alb *= mix(vec3(1.0, 0.85, 0.8), vec3(0.75, 0.85, 1.0), fract(seed * 3.7)) * (0.7 + 0.5 * fract(seed * 5.1));
  gRough = mix(clamp(nm.b, 0.5, 1.0), 0.85, plain);
  vec2 nxy = (nm.xy * 2.0 - 1.0) * (1.0 - plain * 0.8);
  gNrm = normalize(fn + fT * nxy.x - vec3(0.0, nxy.y, 0.0));
  vec2 cell = vec2(3.0, 3.4), id = floor(wp / cell), f = fract(wp / cell);
  float sid = floor(seed * 255.0 + 0.5); float r = h21(id + vec2(mod(sid, 16.0) * 13.0, floor(sid / 16.0) * 17.0)), r2 = h21(id.yx + vec2(floor(sid / 16.0) * 11.0 + 101.0, mod(sid, 16.0) * 7.0 + 57.0));
  float ground = step(wp.y, 3.4) * step(0.3, seed);
  vec2 lo = mix(vec2(0.28, 0.3), vec2(0.08, 0.12), ground), hi = mix(vec2(0.72, 0.8), vec2(0.92, 0.78), ground);
  vec2 q = (f - lo) / (hi - lo);
  float inW = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0) * step(wp.y, vB.g - 0.6);
  float frame = step(-0.06, q.x) * step(q.x, 1.06) * step(-0.07, q.y) * step(q.y, 1.05) * (1.0 - inW) * step(wp.y, vB.g - 0.6);
  // rain streaks below every sill, and soot toward the street
  float streak = texture2D(tNoise, vec2(wp.x * 0.9, wp.y * 0.08)).g;
  float under = step(lo.x, f.x) * step(f.x, hi.x) * step(f.y, lo.y) * smoothstep(0.0, lo.y, f.y);
  alb *= 1.0 - 0.4 * under * smoothstep(0.35, 0.7, streak); alb *= mix(0.7, 1.0, smoothstep(0.0, 3.0, wp.y + streak));
  if (plain > 0.5) { vec2 j = abs(fract(wp / vec2(1.5, 1.7)) - 0.5); alb *= 1.0 - 0.3 * smoothstep(0.485, 0.5, max(j.x, j.y)) * (1.0 - smoothstep(20.0, 60.0, camD)); } // cladding joints
  alb = mix(alb, vec3(0.2, 0.2, 0.21), frame);
  alb *= 1.0 - 0.35 * smoothstep(0.06, 0.0, f.y) * (1.0 - ground); // floor bands
  // the glass sits back inside the wall, so the reveal shows at an angle
  vec2 wsz = (hi - lo) * cell, qb = q + par * 0.22 / wsz;
  float reveal = inW * (1.0 - step(0.0, qb.x) * step(qb.x, 1.0) * step(0.0, qb.y) * step(qb.y, 1.0));
  if (reveal > 0.5) { gNrm = qb.x < 0.0 ? fT : qb.x > 1.0 ? -fT : vec3(0.0, qb.y < 0.0 ? 1.0 : -1.0, 0.0); alb = vec3(0.16, 0.16, 0.17) * (qb.y < 0.0 ? 2.2 : 1.0); inW = 0.0; }
  else if (inW > 0.5) { q = qb; gNrm = fn; }
  float on = step(r, mix(abs(seed - 0.21) < 0.003 ? 0.36 : 0.24, 0.4, ground));
  vec3 warm = mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.8, 0.55), r2); if (r2 > 0.85) warm = vec3(0.35, 0.5, 1.0);
  float blind = step(q.y, 0.45 + r2 * 0.6) , curtain = smoothstep(0.0, 0.25, min(q.x, 1.0 - q.x) + r2 * 0.3);
  float mull = step(0.03, abs(q.x - 0.5)) * step(0.025, abs(q.y - 0.55));
  vec2 back = q + par * 1.2 / wsz; // the far wall of the room behind
  float room = 0.55 + 0.45 * smoothstep(0.0, 1.0, back.y) + 0.3 * textureLod(tNoise, back * 0.3 + id, 0.0).r;
  room *= mix(0.7, 1.0, step(abs(back.x - 0.5), 0.6) * step(abs(back.y - 0.5), 0.6));
  gEmit = warm * inW * on * mull * room * mix(0.25, 1.0, blind) * mix(0.35, 1.0, curtain) * (0.5 + r * 2.6);
  gEmit += warm * reveal * on * 0.12 * (0.5 + r * 2.6);
  gEmit *= 1.0 - step(0.2, uFall - vB.r + r * 0.5);
  gGlass = inW;
  alb = mix(alb, vec3(0.02, 0.025, 0.035) + 0.12 * (1.0 - mull), inW); gGlass *= mull;
  gEmit += vec3(0.012, 0.016, 0.028) * inW * (1.0 - on) * mull * (0.4 + q.y);
  float smudge = ${LQ.tier ? 'texture2D(tWear, wp * 0.7).g' : '0.5'};
  gRough = mix(gRough, 0.12 + smudge * 0.3, gGlass);
}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = alb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * gNrm);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmit;')
      .replace('#include <aomap_fragment>', 'practical(vW, 1.0);');
  });
}

/** Weathered trim for the city: cornices, balconies, awnings. */
function trimMat(u, tex) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  return patch(m, 'citytrim' + lightKey(), sh => {
    Object.assign(sh.uniforms, u, LIGHTS, { tNoise: { value: tex.noise }, tWear: SURF.tWear, tN: { value: tex.concrete.m } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aTint; varying vec4 vTint; varying vec3 vW, vWN; ${CRUSH}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal; vB = color; vTint = aTint; transformed = crush(transformed);');
    sh.fragmentShader = withLights(sh.fragmentShader).replace('#include <common>', `#include <common>\nvarying vec4 vTint; varying vec3 vW, vWN, vB; uniform float uFall; uniform sampler2D tNoise, tWear, tN;`)
      .replace('#include <color_fragment>', `vec3 an = abs(vWN); vec2 tp = an.y > 0.5 ? vW.xz : an.x > 0.5 ? vW.zy : vW.xy;
vec3 tn = texture2D(tNoise, tp * 0.4).rgb, tw = texture2D(tWear, tp * 0.6).rgb, tb = texture2D(tN, tp * 0.5).rgb; float dull = 1.0 - step(0.01, vTint.a);
diffuseColor.rgb = vTint.rgb * mix(1.0, 0.7 + 0.6 * tn.r - 0.25 * smoothstep(0.55, 0.8, texture2D(tNoise, tp * vec2(1.2, 0.1)).g), dull);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(0.35 + tb.b * 0.6 + (tw.g - 0.5) * 0.4 + tw.r * 0.2, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', '{ vec2 b = (tb.xy * 2.0 - 1.0) * 0.6 * dull; vec3 o = an.y > 0.5 ? vec3(b.x, 0.0, b.y) : an.x > 0.5 ? vec3(0.0, b.y, b.x) : vec3(b, 0.0); normal = normalize(normal + mat3(viewMatrix) * o); }')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vTint.rgb * vTint.a * 2.5 * (1.0 - step(0.3, uFall - vB.r));')
      .replace('#include <aomap_fragment>', 'practical(vW, 1.0);');
  });
}
class Trim extends Geo {
  constructor() { super(); this.t = []; this.tint = [0.3, 0.3, 0.3, 0]; }
  paint(r, g, b, e = 0) { this.tint = [r, g, b, e]; return this; }
  vert(...a) { this.t.push(...this.tint); return super.vert(...a); }
  build() { const g = super.build(); g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.t, 4)); return g; }
}

function sky(tex) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { tNoise: { value: tex.noise }, uTime: shared.uTime, uGlow: { value: 1 }, uFire: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D tNoise; uniform float uTime, uGlow, uFire; varying vec3 vD;
void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
  vec3 c = mix(vec3(0.05, 0.065, 0.1), vec3(0.012, 0.016, 0.035), pow(h, 0.5));
  vec2 uv = d.xz / (h + 0.12);
  float cl = texture2D(tNoise, uv * 0.12 + uTime * 0.004).r * 0.65 + texture2D(tNoise, uv * 0.31 - uTime * 0.006).r * 0.35;
  cl = smoothstep(0.35, 0.75, cl) * smoothstep(0.0, 0.15, h);
  vec3 under = vec3(0.1, 0.065, 0.05) * uGlow + vec3(0.03, 0.04, 0.07);
  float fire = pow(max(dot(normalize(d.xz + 1e-4), normalize(vec2(-0.27, 1.0))), 0.0), 40.0) * uFire;
  c += vec3(0.08, 0.05, 0.035) * uGlow * exp(-h * 6.0) + vec3(0.3, 0.09, 0.02) * fire * exp(-h * 12.0);
  c = mix(c, under * (0.6 + 0.8 * exp(-h * 3.0)) + vec3(0.25, 0.07, 0.02) * fire * exp(-h * 8.0), cl * 0.7);
  gl_FragColor = vec4(c, 1.0); }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 12), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}

function pillarMat(tex, k) {
  return keepAlpha(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: shared.uTime, k: { value: 0 }, gain: { value: k }, tNoise: { value: tex.noise } },
    vertexShader: 'varying vec2 vU; varying vec3 vN, vV; void main(){ vU = uv; vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform float uTime, k, gain; uniform sampler2D tNoise; varying vec2 vU; varying vec3 vN, vV;
void main(){ float f = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
  float s = texture2D(tNoise, vec2(vU.x * 3.0, vU.y * 1.5 - uTime * 0.12)).r, s2 = texture2D(tNoise, vec2(vU.x * 7.0 + 0.3, vU.y * 4.0 - uTime * 0.3)).r;
  float streak = 0.35 + 1.3 * s * s + 0.6 * (s2 - 0.5);
  float fall = (exp(-vU.y * 5.0) * 0.8 + 0.2 * (1.0 - vU.y)) * (0.3 + 0.7 * smoothstep(0.0, 0.02, vU.y));
  float near = smoothstep(4.0, 30.0, length(vV));
  gl_FragColor = vec4(vec3(1.0, 0.74, 0.4) * pow(f, 3.0) * streak * fall * k * gain * (0.25 + 0.75 * near), 1.0); }` }));
}

/** Car-shaped holes: each quad traces the walls of a shaft below it. */
function pitMesh(pits, tex) {
  const pos = [], loc = [], idx = [], HX = 0.95, HZ = 2.2;
  pits.forEach(([x, z], i) => {
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { pos.push(x + a * HX, 0.015, z + b * HZ); loc.push(a * HX, b * HZ); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(loc, 2)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const m = pbr({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, {
    key: 'pit', u: { tNoise: { value: tex.noise }, tA: { value: tex.mud.a }, tN: { value: tex.mud.m }, tH: { value: tex.mud.h } },
    vs: 'attribute vec2 aL; varying vec2 vL;', vmain: 'vL = aL;',
    pars: 'uniform sampler2D tNoise, tA, tN, tH; varying vec2 vL; vec3 pN, pP; float pR, pK;',
    surf: `{ vec2 H = vec2(${HX}, ${HZ}); vec3 rd = normalize(vW - cameraPosition); rd.y = min(rd.y, -0.01);
  vec2 q = abs(vL) - H + 0.45; float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.45;
  float n = textureLod(tNoise, vW.xz * 0.7, 0.0).r; if (sd + (n - 0.5) * 0.25 > -0.08) discard;
  vec2 sg = step(0.0, rd.xz) * 2.0 - 1.0, t2 = (sg * H - vL) / (sg * max(abs(rd.xz), 1e-4)); float t = min(t2.x, t2.y); float y = -rd.y * t;
  pP = vW + rd * t; bool sx = t2.x < t2.y;
  vec3 N = sx ? vec3(-sg.x, 0.0, 0.0) : vec3(0.0, 0.0, -sg.y), T = sx ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  vec2 uv = vec2(sx ? pP.z : pP.x, y) * 0.5; float lod = log2(max(length(pP - cameraPosition), 1.0) * 0.4);
  vec2 sh = vec2(dot(rd, T), -rd.y) / max(-dot(rd, N), 0.25) * 0.04;
  uv += sh * (1.0 - textureLod(tH, uv, lod).r);
  vec3 nm = textureLod(tN, uv, lod).rgb; vec2 b = nm.xy * 2.0 - 1.0;
  pN = normalize(N + T * b.x - vec3(0.0, b.y, 0.0) + vec3(0.0, 0.5, 0.0)); pR = clamp(nm.b, 0.5, 1.0);
  // a crust of asphalt over the earth
  diffuseColor.rgb = mix(vec3(0.06), textureLod(tA, uv, lod).rgb * 1.3, smoothstep(0.1, 0.2, y + (n - 0.5) * 0.1));
  pK = exp(-y * 1.3) * smoothstep(0.0, 0.25, y + 0.12); }`,
    rough: 'roughnessFactor = pR;', bump: 'normal = normalize(mat3(viewMatrix) * pN); nonPerturbedNormal = normal;',
    post: 'reflectedLight.directDiffuse *= pK; reflectedLight.directSpecular *= pK; reflectedLight.indirectDiffuse *= pK * 0.8; reflectedLight.indirectSpecular *= pK * 0.3; practical(pP, pK * 0.5);',
  });
  return new THREE.Mesh(g, m);
}

export function buildStreet(w, tex, grid) {
  const L = w.L, r = w.r, fl = w.geo('floor'), snow = w.geo('ceil'), walk = w.geo('trim', ['slab', 3, [0.75, 0.78, 0.85]]), tr = w.geo('trim'), K = L.kerb;
  const u = { uFall: { value: -1 } };
  grid(fl, [-K, 0, 200], [K * 2, 0, 0], [0, 0, -280], 6, 40, fl.k);
  for (const s of [-1, 1]) tr.box(s * (K + (FRONT - K) / 2 + 0.2), -0.1, 60, FRONT - K + 0.4, 0.22, 280);
  grid(snow, [-300, -0.03, 350], [600, 0, 0], [0, 0, -600], 4, 4, 0.25);
  for (const s of [-1, 1]) {
    grid(walk, [s > 0 ? K + 0.25 : -FRONT, 0.125, 200], [FRONT - K - 0.25, 0, 0], [0, 0, -280], 1, 30, 1 / 3);
    // ploughed snow along the kerb and drifts against the walls
    const bank = (x, wd, ht, ph) => {
      const N = 140, base = snow.count, prof = [[-1, 0], [-0.6, 0.7], [0, 1], [0.6, 0.7], [1, 0]];
      for (let i = 0; i <= N; i++) {
        const z = -70 + i * 1.9, k = 0.55 + 0.45 * Math.sin(z * 0.37 + ph) * Math.sin(z * 0.11 + ph * 2) + 0.25 * Math.sin(z * 1.3 + ph);
        for (const [o, h] of prof) snow.vert(x + o * wd * (0.7 + k * 0.5), 0.1 + h * ht * Math.max(0.15, k), z, o * 0.6, 1, 0, (x + o) * 0.3, z * 0.3, 0.8 + h * 0.2);
      }
      for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const q = base + i * 5 + j; snow.i.push(q, q + 6, q + 1, q, q + 5, q + 6); }
    };
    bank(s * (K + 0.45), 0.4, 0.16, s * 3);
  }
  w.sky = sky(tex); w.root.add(w.sky); w.own.push(w.sky.geometry, w.sky.material);

  // ---- the city
  const city = w.city = new THREE.Group(); w.root.add(city);
  const g = new Geo(1 / 3), t = new Trim(), lots = [];
  const block = (x, z, dx, dz, h, face) => {
    const delay = clamp(Math.hypot(x - 10, z) / 90, 0, 1) * 0.9 + r() * 0.15, seed = lots.length ? r() : 0.21;
    g.color(delay, h, seed); t.color(delay, h, seed);
    g.box(x, 0, z, dx, h, dz);
    t.paint(0.32, 0.31, 0.3).box(x, h - 0.5, z, dx + 0.5, 0.5, dz + 0.5, { bottom: true });
    t.paint(0.6, 0.65, 0.75).box(x, h, z, dx + 0.4, 0.12, dz + 0.4);
    if (face) {
      const fx = x - face * dx / 2;
      t.paint(0.25, 0.25, 0.26).box(fx - face * 0.1, 3.3, z, 0.3, 0.3, dz, { bottom: true });
      t.paint(0.16, 0.16, 0.18).box(fx - face * 0.06, 0, z, 0.14, 0.45, dz);
      if (r() < 0.6 && Math.abs(z) > 16) { const c = [[0.4, 0.06, 0.05], [0.06, 0.22, 0.14], [0.08, 0.12, 0.3]][r.int(3)]; t.paint(...c).box(fx - face * 0.6, 2.8, z + r.range(-2, 2), 1.2, 0.25, Math.min(dz - 2, 6), { bottom: true }); }
      if (r() < 0.5) t.paint(0.2, 0.2, 0.22).box(x, h, z, 3, 2.2, 3);
    }
    lots.push([x, z, dx, dz]);
    if (face || Math.abs(x) < 60) skyline(x, z, dx, dz, h, face);
  };
  // what breaks the outline of a roof: parapets, water tanks, vents, aerials; and sills and downpipes on the street front
  const r2 = rng(4242);
  const skyline = (x, z, dx, dz, h, face) => {
    t.paint(0.28, 0.27, 0.27);
    for (const s of [-1, 1]) { t.box(x + s * (dx / 2 - 0.1), h, z, 0.3, 0.7, dz); t.box(x, h, z + s * (dz / 2 - 0.1), dx, 0.7, 0.3); }
    if (r2() < 0.35) { const tx = x + r2.range(-3, 3), tz = z + r2.range(-dz / 4, dz / 4);
      t.paint(0.08, 0.07, 0.07); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) t.box(tx + i, h, tz + j, 0.15, 2.2, 0.15);
      t.paint(0.2, 0.13, 0.09).cyl(tx, h + 2.2, tz, 1.6, 1.6, 3, 10, { open: true }); t.paint(0.5, 0.55, 0.62).cyl(tx, h + 5.2, tz, 1.8, 0, 1.2, 10); }
    for (let i = 0; i < 3; i++) { t.paint(0.22, 0.22, 0.24).box(x + r2.range(-dx / 2 + 2, dx / 2 - 2), h, z + r2.range(-dz / 2 + 2, dz / 2 - 2), r2.range(0.8, 2), r2.range(0.6, 1.6), r2.range(0.8, 2)); }
    if (r2() < 0.4) { const ax = x + r2.range(-4, 4), az = z + r2.range(-3, 3), ah = r2.range(4, 9); t.paint(0.1, 0.1, 0.1).box(ax, h, az, 0.12, ah, 0.12); t.paint(1, 0.1, 0.05, 1).box(ax, h + ah, az, 0.25, 0.25, 0.25); }
    if (!face || !w.q.detail || Math.abs(z) > 110) return;
    const fx = x - face * dx / 2;
    t.paint(0.3, 0.29, 0.28).box(fx - face * 0.35, h - 0.15, z, 0.5, 0.2, dz + 0.6, { bottom: true });
    t.paint(0.26, 0.25, 0.25); for (let k = -dz / 2 + 0.4; k < dz / 2; k += 0.8) t.box(fx - face * 0.3, h - 0.75, z + k, 0.3, 0.25, 0.3, { bottom: true, skip: 't' }); // dentils
    t.paint(0.12, 0.12, 0.13).box(fx - face * 0.08, 0.4, z - dz / 2 + 0.3, 0.12, h - 1, 0.12);
    if (Math.abs(x - (FRONT + 7)) < 0.1 && z > -13 && z < 14) return;
    for (let c = Math.ceil((z - dz / 2) / 3); (c + 1) * 3 <= z + dz / 2; c++) for (let f = 1; f * 3.4 < h - 3; f++) {
      const wy = f * 3.4 + 3.4 * 0.3, wz = c * 3 + 1.5;
      t.paint(0.34, 0.33, 0.32).box(fx - face * 0.1, wy - 0.14, wz, 0.24, 0.12, 1.7, { bottom: true, skip: face > 0 ? 'r' : 'l' });
      t.paint(0.55, 0.6, 0.7).box(fx - face * 0.1, wy - 0.02, wz, 0.2, 0.04, 1.6, { skip: face > 0 ? 'r' : 'l' });
      if (r2() < 0.08) t.paint(0.3, 0.3, 0.3).box(fx - face * 0.3, wy, wz, 0.5, 0.45, 0.7, { bottom: true });
    }
  };
  // Carl's seven storeys
  const home = { z0: -13, z1: 14, h: 3.4 * 7 };
  block(FRONT + 7, (home.z0 + home.z1) / 2, 14, home.z1 - home.z0, home.h, 1);
  {
    const W = L.spots.window, D = L.spots.door;
    // entrance with a lit lobby and canopy
    t.paint(0.12, 0.12, 0.13).box(FRONT - 0.1, 0, D.z, 0.3, 3.0, 3.2);
    t.paint(0.5, 0.32, 0.16, 0.45).box(FRONT - 0.26, 0.12, D.z, 0.04, 2.5, 2.4);
    t.paint(0.8, 0.55, 0.3, 0.5).box(FRONT - 0.285, 1.2, D.z, 0.01, 1.3, 2.3);
    t.paint(0.08, 0.08, 0.09); for (const o of [-1.2, 0, 1.2]) t.box(FRONT - 0.3, 0.12, D.z + o, 0.08, 2.5, 0.1);
    t.box(FRONT - 0.3, 2.1, D.z, 0.08, 0.08, 2.4); t.box(FRONT - 0.33, 1.1, D.z - 0.15, 0.05, 0.4, 0.04); t.box(FRONT - 0.33, 1.1, D.z + 0.15, 0.05, 0.4, 0.04);
    t.paint(0.1, 0.16, 0.14).box(FRONT - 0.9, 3.0, D.z, 1.8, 0.22, 3.8, { bottom: true });
    t.paint(1, 0.8, 0.5, 1).box(FRONT - 1, 2.97, D.z, 0.3, 0.03, 0.3, { bottom: true });
    Object.assign(w.light(FRONT - 1.2, 2.7, D.z, [1, 0.75, 0.5], 1.1, 10), { city: true, glow: 0.5 });
    // balconies; Mrs. Parsons stands on the first
    for (let f = 0; f < 6; f++) for (const bz of [W.z, W.z - 8.5, W.z + 9]) {
      if (f === 0 && bz !== W.z) continue;
      const y = W.y + f * 3.4, mine = f === 0 && bz === W.z;
      t.paint(0.3, 0.3, 0.32).box(FRONT - 0.7, y - 0.18, bz, 1.4, 0.18, 3.2, { bottom: true });
      if (mine || r() < 0.3) { t.paint(0.6, 0.36, 0.18, mine ? 0.22 : 0.4).box(FRONT - 0.03, y, bz, 0.04, 2.3, 1.8); t.paint(0.25, 0.08, 0.06, 0.12); for (const o of [-0.72, 0.72]) t.box(FRONT - 0.06, y, bz + o, 0.03, 2.3, 0.36); }
      else t.paint(0.03, 0.04, 0.06).box(FRONT - 0.03, y, bz, 0.04, 2.3, 1.8);
      t.paint(0.08, 0.08, 0.09).box(FRONT - 0.07, y + 2.3, bz, 0.08, 0.1, 2.0); for (const o of [-0.95, 0.95]) t.box(FRONT - 0.07, y, bz + o, 0.08, 2.3, 0.1);
      t.paint(0.06, 0.06, 0.07).box(FRONT - 1.36, y + 0.95, bz, 0.06, 0.06, 3.2);
      for (const o of [-1.57, 1.57]) t.box(FRONT - 0.7, y + 0.95, bz + o, 1.36, 0.06, 0.06);
      for (let i = 0; i <= 12; i++) t.box(FRONT - 1.36, y, bz - 1.56 + i * 0.26, 0.03, 0.95, 0.03);
      if (mine) { t.box(FRONT - 0.06, y, bz, 0.05, 2.3, 0.08); Object.assign(w.light(FRONT - 2.6, y + 2.2, bz + 1.4, [1, 0.72, 0.5], 0.35, 7), { city: true, glow: 0 }); }
    }
  }
  for (const s of [-1, 1]) {
    const runs = s > 0 ? [[-70, home.z0 - 0.5], [home.z1 + 0.5, 200]] : [[-70, 200]];
    for (const [a, b] of runs) for (let z = a; z < b - 4;) {
      let len = r.range(12, 22); if (z + len > b - 6) len = b - z;
      const h = 3.4 * (3 + r.int(8)); block(s * (FRONT + 7), z + len / 2, 14, len - 0.6, h, s); z += len + (r() < 0.2 ? 8 : 0);
    }
  }
  // blocks closing both ends and a taller skyline behind
  for (const [z, s] of [[-62, -1], [190, 1]]) for (let x = -30; x <= 30; x += 20) block(x, z + s * 8, 19, 14, 3.4 * (4 + r.int(6)), 0);
  for (let i = 0; i < (w.q.detail ? 26 : 12); i++) { const s = i % 2 ? 1 : -1; block(s * r.range(45, 130), r.range(-80, 260), r.range(16, 30), r.range(16, 30), 3.4 * (8 + r.int(16)), 0); }
  for (const [geo, mat] of [[g.build(), facade(tex, u)], [t.build(), trimMat(u, tex)]]) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; city.add(m); w.own.push(geo, mat); }

  const cb = new PropBatch(), pits = [];
  for (let z = -30; z < 150; z += 22) for (const s of [-1, 1]) { const zz = z + (s > 0 ? 11 : 0); cb.add('streetlamp', s * (K + 0.5), 0.12, zz, -s * Math.PI / 2); Object.assign(w.light(s * (K - 1.1), 5.6, zz, [1, 0.68, 0.38], 2.2, 20), { city: true, glow: 0.8, at: { x: s * (K - 1.1), y: 5.9, z: zz } }); }
  const cars = [[L.spread[2][0], L.spread[2][1]]];
  for (let i = 0; i < 20; i++) { const s = i % 2 ? 1 : -1, z = -28 + i * 7 + r() * 2; if ((s > 0 && z > -10 && z < 22) || Math.abs(z - L.spots.end.z) < 8) continue; cars.push([s * (K - 1.2), z]); }
  cars.forEach(([x, z], i) => { cb.add('car', x, 0, z, x > 0 ? 0 : Math.PI, 1, [0x802020, 0x203860, 0x909090, 0x202020, 0x305040][i % 5]); pits.push([x, z]); });
  const cm = cb.build(); city.add(cm); w.own.push(cm.geometry);

  // ---- what is left: rectangles of churned earth and car-shaped pits
  const after = w.afterMesh = new THREE.Group(); after.visible = false; w.root.add(after);
  const dirt = new Geo(0.25);
  const bump = (x, z) => 0.5 + 0.25 * Math.sin(x * 0.9 + z * 0.4) + 0.25 * Math.sin(z * 1.3 - x * 0.7 + 1.3) * Math.sin(x * 2.1 + z * 1.7);
  for (const [x, z, dx, dz] of lots) {
    const near = Math.abs(x) < 30 && z > -30 && z < 130, n = near ? (w.q.detail ? 12 : 6) : 1, base = dirt.count;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const px = x - dx / 2 + dx * i / n, pz = z + dz / 2 - dz * j / n, e = Math.min(i, j, n - i, n - j), h = near ? Math.min(1, e / 2) * (0.15 + bump(px, pz) * 0.5) : 0;
      const hx = near ? (bump(px + 0.5, pz) - bump(px - 0.5, pz)) * 0.5 : 0, hz = near ? (bump(px, pz + 0.5) - bump(px, pz - 0.5)) * 0.5 : 0;
      dirt.vert(px, 0.03 + h, pz, -hx, 1, -hz, px * 0.25, pz * 0.25, near ? 0.6 + h : 0.8);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; dirt.i.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
  }
  const dm = new THREE.Mesh(dirt.build(), w.surf(['mud', 4, [0.8, 0.75, 0.75]], 'trim')); dm.receiveShadow = true;
  const pm = pitMesh(pits, tex);
  after.add(dm, pm); w.own.push(dm.geometry, pm.geometry, pm.material);

  // ---- trees and street furniture survive
  const T0 = L.trunk, kerb = w.geo('trim', ['concrete', 2, [0.5, 0.5, 0.55]]);
  const tree = (x, z, ry, s) => { w.prop('tree', x, z, ry, s, null, 0.12); kerb.box(x, 0.1, z, 1.5, 0.08, 1.5); w.posts.push({ x, z, r: 0.6 }); };
  w.posts = []; tree(T0.x, T0.z, Math.PI, 1);
  for (let i = 0; i < 10; i += w.q.detail ? 1 : 2) { const s = (w.q.detail ? i : i / 2) % 2 ? 1 : -1, z = 26 + i * 9 + r() * 3; tree(s * 6.6, z, r() * 6, r.range(0.8, 1.15)); }
  tree(-6.6, -2, 2, 1); tree(-6.6, -16, 4, 1.1);
  w.prop('hydrant', -(K + 0.9), 8, 0, 1, null, 0.12); w.prop('stopsign', K + 0.9, 40, Math.PI, 1, null, 0.12);
  w.prop('bikerack', L.spread[0][0], L.spread[0][1], Math.PI / 2, 1, null, 0.12); w.prop('stopsign', L.spread[1][0], L.spread[1][1], -Math.PI / 2, 1, null, 0.12);
  for (let i = 0; i < 6; i++) w.prop('parkmeter', (i % 2 ? 1 : -1) * (K + 0.8), 30 + i * 9, 0, 1, null, 0.12);

  // ---- the distant fire and the way down
  w.farFire = w.light(-45, 8, 175, [1, 0.4, 0.1], 0, 120, 1); w.farFire.glow = 0;
  const E = L.spots.end, bz = E.z + 3.5;
  w.beaconL = w.light(0, 4, bz - 1, [1, 0.8, 0.55], 0, 50); Object.assign(w.beaconL, { glow: 0.5, at: { x: 0, y: 2, z: bz } });
  const beacon = w.beacon = new THREE.Group(); beacon.visible = false; w.root.add(beacon);
  const well = makeWell(0); well.position.set(0, 0, bz); beacon.add(well);
  const pg = new THREE.CylinderGeometry(2.2, 2.4, 240, 24, 1, true).translate(0, 120, 0), og = new THREE.CylinderGeometry(5, 3.5, 240, 24, 1, true).translate(0, 120, 0);
  const mats = [pillarMat(tex, 0.75), pillarMat(tex, 0.22)]; w.own.push(pg, og, ...mats); w.beaconMats = mats;
  const pillar = (x, z, s = 1) => { for (const [geo, m] of [[pg, mats[0]], [og, mats[1]]]) { const p = new THREE.Mesh(geo, m); p.position.set(x, 0, z); p.scale.set(s, 1, s); beacon.add(p); } };
  pillar(0, bz);
  for (let i = 0; i < 6; i++) { const a = 0.5 + i * 1.05 + r() * 0.4, d = r.range(170, 280); pillar(Math.sin(a) * d, 40 + Math.cos(a) * d, r.range(0.7, 1.5)); }

  w.anim.push((dt, time) => {
    if (w.fall !== undefined && w.fall < 1) {
      w.fall = Math.min(1, w.fall + dt / 2.6); u.uFall.value = w.fall * 2.6;
      cm.position.y = -7 * Math.min(1, w.fall * 1.8) ** 2; cm.position.x = Math.sin(time * 60) * 0.05;
      if (w.fall >= 1) city.visible = false;
    }
    const su = w.sky.material.uniforms, gone = w.fall ?? 0;
    su.uGlow.value = 1 - gone * 0.85; su.uFire.value = gone;
    if (beacon.visible) for (const m of mats) m.uniforms.k.value = Math.min(1, m.uniforms.k.value + dt * 0.8);
  });
}
