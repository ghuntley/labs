// Particles: fire, smoke, weather, light shafts and one-shot bursts.
import * as THREE from './three.js';
import { G } from './materials.js';
import { tex } from './assets.js';
import { SHAPES, SH, FLY, LIE, TUMBLE, BURSTS } from './bursts.js';
import { airU, airUniforms, AIR_PARS, DEPTH_PARS, LAMPS, lateOpts } from './air.js';
import { makeBeam, sendBeams, windowNear, CONE, SASH, HAZY } from './beams.js';
import { Debris, Ground, solid } from './debris.js';
import { R } from './tuning.js';

export const loadFx = level => tex('tex/smoke.webp', { srgb: false, pin: true, max: level < 3 ? 512 : 0 }).then(t => (airU.tSmoke.value = t)).catch(() => {});

// aEx: shape, age, how it is turned, and for lit particles 1 + the least light they take.
const PVS = `attribute vec4 aCol; attribute vec4 aSR; attribute vec4 aEx; attribute vec4 aV; varying vec4 vC; varying vec2 vUv; varying float vSeed; varying float vK; varying vec4 vEx;
varying vec4 vKey; varying vec3 vSoft;
#include <common>
#include <fog_pars_vertex>
${AIR_PARS}
uniform float uAdd;
void main(){ vC = aCol; vUv = uv; vSeed = aSR.z; vK = aSR.w; vEx = aEx; vKey = vec4(0.0); vSoft = vec3(0.0);
  vec3 W = roomPull((modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz);
  vec4 mvPosition = viewMatrix * vec4(W, 1.0);
  float size = aSR.x;
  // nothing is drawn thinner than a pixel; it fades by as much as it was widened
  float least = -mvPosition.z * uPxK * 1.5; if (size < least && aEx.z < 1.5) { vC.a *= max(size / least, 0.15); size = least; }
  float c = cos(aSR.y), s = sin(aSR.y); vec2 o = position.xy * size; if (aSR.w > 0.0) o *= vec2(0.8, 1.5);
  bool puff = aEx.x > 0.5 && aEx.x < 1.5;
  if (aEx.w > 0.5) {
    vec3 amb, key, L; airLight(W, amb, key, L); airFit(amb, key, aEx.w - 1.0);
    if (puff) {
      // turn the billow so that its lit side faces the light
      vec3 l = mat3(viewMatrix) * L; float side = length(l.xy);
      vec2 up = side > 0.05 ? l.xy / side : vec2(0.0, 1.0);
      float wob = (aSR.z - 0.5) * 0.8 + sin(aSR.y) * 0.25; up = mat2(cos(wob), sin(wob), -sin(wob), cos(wob)) * up;
      c = up.y; s = -up.x;
      if (fract(aSR.z * 13.7) > 0.5) vUv.x = 1.0 - vUv.x;
      vKey = vec4(aCol.rgb * key, l.z); vSoft.z = side;
      vC.rgb = aCol.rgb * amb;
    } else vC.rgb = aCol.rgb * (amb + key * 0.6);
  } else if (uAdd > 0.5 && aEx.x > 0.5) vC.rgb *= steady();
  vSoft.x = puff || aEx.x > 14.5 && aEx.x < 16.5 || aEx.x < 0.5 ? clamp(size * 0.4, 0.03, 1.5) : 0.0;
  if (aEx.x > 0.5) {
    o.y *= aV.w; vEx.w = 1.0;
    if (aEx.z > 2.5) { // tumbling: the card narrows and catches the light as it turns over
      float f = cos(aV.x); o.x *= 0.3 + 0.7 * abs(f); vEx.w = abs(f); vC.rgb *= 0.75 + 0.45 * abs(f);
    }
    if (aEx.z > 0.5 && aEx.z < 1.5) { // drawn out along its flight
      vec3 v = mat3(viewMatrix) * aV.xyz; float sp = length(v.xy); vec2 d = sp > 1e-3 ? v.xy / sp : vec2(0.0, 1.0);
      float len = size + sp * aV.w;
      mvPosition.xy += vec2(d.y, -d.x) * position.x * size + d * (position.y * len - (len - size) * 0.4);
    } else if (aEx.z > 1.5 && aEx.z < 2.5) { // lying flat
      vec2 f = mat2(c, s, -s, c) * o; mvPosition.xyz += mat3(viewMatrix) * vec3(f.x, 0.0, f.y);
    } else mvPosition.xy += mat2(c, s, -s, c) * o;
    vC.a *= smoothstep(0.15, 0.6 + (puff ? size * 0.4 : 0.0), -mvPosition.z);
  } else mvPosition.xy += mat2(c, s, -s, c) * o;
  vSoft.y = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const PFS = `uniform sampler2D uNoise; uniform sampler2D tSmoke; uniform float uAdd; uniform float uTime; varying vec4 vC; varying vec2 vUv; varying float vSeed; varying float vK; varying vec4 vEx;
varying vec4 vKey; varying vec3 vSoft;
#include <common>
#include <fog_pars_fragment>
${DEPTH_PARS}
${SHAPES}
// One stage of a baked billow: light from above, light from the front, cover.
vec3 billow(vec2 uv, float row, float f, vec2 gx, vec2 gy){
  vec2 cell = vec2(f, row); return textureGrad(tSmoke, (cell + clamp(uv, 0.01, 0.99)) * 0.25, gx, gy).rgb; }
void main(){ vec2 q = vUv - 0.5; float r = length(q) * 2.0; float a; vec3 col = vC.rgb;
  float px = length(fwidth(vUv)) * 1.2; vec2 gx = dFdx(vUv) * 0.25, gy = dFdy(vUv) * 0.25;
  float soft = 1.0;
#ifdef LATE
  { float gap = sceneZ() - vSoft.y; if (vSoft.x > 0.0) soft = smoothstep(0.0, vSoft.x, gap + vSoft.x * 0.25); else if (gap < -0.02) discard; if (soft <= 0.0) discard; }
#endif
  if (vEx.x > 0.5 && vEx.x < 1.5) {
    float row = floor(fract(vSeed * 7.13) * 4.0), f = clamp(vEx.y * 3.4 + fract(vSeed * 3.1) * 0.6, 0.0, 2.999), f0 = floor(f);
    vec3 b = mix(billow(vUv, row, f0, gx, gy), billow(vUv, row, f0 + 1.0, gx, gy), f - f0);
    float cover = b.b;
    // lit from the side, from the front, or glowing through where the light is behind
    float side = b.r * b.r * 1.3, front = b.g * b.g * 0.8, back = (1.0 - cover) * (1.0 - cover) * 1.6 + 0.15;
    float k = mix(vKey.w > 0.0 ? front : back, side, clamp(vSoft.z * 1.2, 0.0, 1.0));
    col = vC.rgb * (0.55 + 0.6 * b.g * b.g) + vKey.rgb * k;
    a = min(1.0, cover * 1.15) * vC.a;
  }
  else if (vEx.x > 0.5) { vec4 o = shaped(floor(vEx.x + 0.5), vUv, vSeed, vEx.y, vC, vEx.w, px); col = o.rgb; a = uAdd > 0.5 ? o.a : min(o.a, 1.0); }
  else { float n = texture2D(uNoise, vUv * 0.6 + vSeed * 7.0).r;
  a = (1.0 - smoothstep(0.1, 1.0, r + (n - 0.5) * 0.7)) * (1.0 - smoothstep(0.8, 1.0, r)) * vC.a; }
  if (vK > 0.0) { // a tongue of flame, eaten away from the tip as it rises
    float h = vUv.y; vec2 w = vec2(vUv.x * 0.5 + vSeed * 9.0, vUv.y * 0.35 - uTime * 0.9 - vSeed * 3.0);
    float t = texture2D(uNoise, w).g * 0.65 + texture2D(uNoise, w * 2.3 + 0.4).r * 0.35;
    float body = 1.0 - abs(q.x + (t - 0.5) * 0.5 * h) * 2.0 / max(0.05, (1.0 - h * 0.85));
    body *= smoothstep(0.0, 0.25, h) * (1.0 - smoothstep(0.7, 1.0, h));
    float f = clamp(body * 1.3 - (t - 0.25) * (0.6 + vK * 1.6) - 0.1, 0.0, 1.0);
    a = smoothstep(0.0, 0.5, f) * vC.a; col *= mix(vec3(0.7, 0.35, 0.2), vec3(1.2, 1.5, 2.2), f * f);
  }
  a *= soft;
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#ifdef USE_FOG
  vec3 keep = gl_FragColor.rgb;
#endif
#include <fog_fragment>
#ifdef USE_FOG
  if (uAdd > 0.5) gl_FragColor.rgb = keep * (1.0 - clamp(length(vFogW) / 150.0, 0.0, 1.0));
#endif
}`;

class Pool {
  constructor(max, add, late) {
    this.max = max; this.list = []; this.sort = !add;
    const g = new THREE.PlaneGeometry(1, 1);
    const attr = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.col = attr('aCol'); this.sr = attr('aSR'); this.ex = attr('aEx'); this.vel = attr('aV');
    const m = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, fog: true, transparent: true, ...lateOpts(late), side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { ...airUniforms(), uAdd: { value: add ? 1 : 0 } } });
    m.forceSinglePass = true;
    this.mesh = new THREE.InstancedMesh(g, m, max); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = add ? 6 : 5;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  spawn(o) { if (this.list.length < this.max) { o.t = 0; o.seed = Math.random(); o.rot = o.rot ?? Math.random() * 6.28; this.list.push(o); } return o; }
  update(dt, eye) {
    const L = this.list, M = this.mesh.instanceMatrix.array, C = this.col.array, S = this.sr.array, E = this.ex.array, V = this.vel.array; let n = 0, m = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      if (p.wait > 0) { p.wait -= dt; L[m++] = p; continue; }
      p.t += dt; if (p.t >= p.life) continue;
      const dr = Math.exp(-(p.drag || 0) * dt);
      p.vx *= dr; p.vy = p.vy * dr - (p.g || 0) * dt; p.vz *= dr;
      if (p.sway && !p.rest) { const w = p.t * (2.5 + p.seed * 2) + p.seed * 40; p.vx += Math.sin(w) * p.sway * dt * 2; p.vz += Math.cos(w * 0.8 + 1) * p.sway * dt * 2; }
      if (p.curl) { // neighbouring billows ride the same eddies
        const t = p.t * 1.3, k = p.curl * dt;
        p.vx += Math.sin(p.y * 2.1 + t + p.z) * k; p.vy += Math.sin(p.z * 2.3 + t * 0.8 + p.x) * k * 0.5; p.vz += Math.sin(p.x * 1.9 - t + p.y) * k;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += (p.spin || 0) * dt;
      if (p.top !== undefined && p.y > p.top) continue;
      if (p.floor !== undefined && p.y < p.floor) {
        if (p.die) continue;
        p.y = p.floor;
        if (p.bounce && p.vy < -1) { p.vy *= -p.bounce; p.vx *= 0.6; p.vz *= 0.6; if (p.spin) p.spin *= 0.5; }
        else { p.vx = p.vy = p.vz = 0; if (p.sh) { p.rest = true; p.spin = 0; p.g = 0; if (p.turn === TUMBLE || p.turn === FLY) p.turn = LIE; } }
      }
      if (p.flip && !p.rest) p.ph = (p.ph ?? p.seed * 6) + p.flip * dt;
      if (eye) p.d = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2;
      L[m++] = p;
    }
    L.length = m;
    if (this.sort && eye && m > 1) L.sort((a, b) => (b.d || 0) - (a.d || 0));
    for (let i = 0; i < m; i++) {
      const p = L[i]; if (p.wait > 0) continue;
      const k = p.t / p.life;
      M[n * 16 + 12] = p.x; M[n * 16 + 13] = p.y; M[n * 16 + 14] = p.z;
      const c1 = p.alb || p.c, c2 = p.alb2 || p.c2 || c1, j = n * 4;
      let a = (p.a ?? 1) * Math.min(1, k / (p.fin || 0.1)) * (p.hard ? Math.min(1, (1 - k) * 5) : 1 - k * k);
      if (p.twinkle) a *= 0.55 + 0.45 * Math.sin(p.t * p.twinkle + p.seed * 30);
      C[j] = c1[0] + (c2[0] - c1[0]) * k; C[j + 1] = c1[1] + (c2[1] - c1[1]) * k; C[j + 2] = c1[2] + (c2[2] - c1[2]) * k; C[j + 3] = a;
      S[j] = p.s + ((p.s2 ?? p.s) - p.s) * (p.ease ? 1 - (1 - k) * (1 - k) * (1 - k) : k); S[j + 1] = p.rot; S[j + 2] = p.seed; S[j + 3] = p.flame ? k + 0.01 : 0;
      E[j] = p.sh || 0; E[j + 3] = p.alb ? 1 + (p.alb.least ?? 0.2) : 0;
      if (p.sh) {
        E[j + 1] = k; E[j + 2] = p.turn || 0;
        if (p.turn === FLY) { V[j] = p.vx; V[j + 1] = p.vy; V[j + 2] = p.vz; V[j + 3] = p.len || 0.03; }
        else { V[j] = p.ph || 0; V[j + 3] = p.wob ? 1 + 0.12 * Math.sin(p.t * 14 + p.seed * 20) : p.asp || 1; }
      }
      n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) this.mesh.instanceMatrix.needsUpdate = this.col.needsUpdate = this.sr.needsUpdate = this.ex.needsUpdate = this.vel.needsUpdate = true;
  }
}

const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
// A colour of its own, to be lit where the particle is. `least` is the share of a well lit card's light it always gets.
const alb = (r, g, b, least = 0.2) => { const c = [r, g, b]; c.least = least; return c; };

// Dust hanging in the air, seen where light catches it.
function dustField(n, boxes, late) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { const b = boxes[i % boxes.length]; const p = b(); pos.set(p, i * 3); seed[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, ...lateOpts(late), blending: THREE.AdditiveBlending, uniforms: { ...airUniforms(), uH: { value: 720 } },
    vertexShader: `#include <common>
${AIR_PARS}
attribute float seed; uniform float uTime, uH; varying vec3 vCol; varying vec2 vZ;
void main(){ float t = uTime * (0.15 + seed * 0.2) + seed * 50.0;
  vec3 p = position + vec3(sin(t) * 0.35 + sin(t * 2.3) * 0.08, sin(t * 0.7 + 1.0) * 0.3, cos(t * 0.9) * 0.35);
  p = roomPull(p);
  vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z;
  vec3 amb, key, L; airLight(p, amb, key, L);
  vec3 V = normalize(cameraPosition - p), bd = vec3(0.0); vec3 beam = beamLight(p, bd) * uLevel.w;
  float fwd = 0.4 + 2.0 * pow(max(dot(-V, L), 0.0), 3.0);
  float glint = 0.2 + 0.8 * pow(0.5 + 0.5 * sin(uTime * (0.6 + seed * 1.5) + seed * 90.0), 4.0);
  float size = (0.002 + 0.004 * fract(seed * 7.7)) / max(d * uPxK, 1e-5);
  float blur = clamp(1.2 / max(d, 0.2) - 0.6, 0.0, 3.0); // specks near the lens spread into soft discs
  float px = clamp(max(size, 1.5) + blur * 2.5, 1.5, 12.0);
  float cover = min(1.0, (size * size + 1.0) / (px * px) * 1.5);
  vec3 lit = min(max(key - beam, 0.0), vec3(uLevel.x)) * 0.35 + beam * 1.5;
  vCol = min(lit * fwd, vec3(uLevel.x * 3.0)) * glint * cover * smoothstep(0.25, 0.8, d) * (1.0 - smoothstep(9.0, 16.0, d)) * ${R.moteGain.toFixed(2)};
  vZ = vec2(d, 0.0); gl_PointSize = px; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${DEPTH_PARS}
varying vec3 vCol; varying vec2 vZ;
void main(){
#ifdef LATE
  if (sceneZ() < vZ.x) discard;
#endif
  float r = length(gl_PointCoord - 0.5) * 2.0; float a = 1.0 - smoothstep(0.2, 1.0, r); gl_FragColor = vec4(vCol * a, 1.0); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
}
const SMOKE = alb(0.5, 0.5, 0.52), STEAM = alb(0.8, 0.82, 0.85), HAZE = alb(0.6, 0.65, 0.75, 0.3), SOOT = alb(0.12, 0.11, 0.1, 0.1);

export class FX {
  constructor(view) {
    this.v = view; this.k = view.q.fx;
    // with frames accumulated over time, effects are laid over the lit scene and fade softly into it
    this.late = !!view.post?.T;
    this.add_ = new Pool(Math.round(1500 * this.k) + 200, true, this.late); this.alpha = new Pool(Math.round(1600 * this.k) + 300, false, this.late);
    this.layer = this.late ? new THREE.Scene() : view.scene;
    this.layer.add(this.alpha.mesh, this.add_.mesh); this.emitters = []; this.objs = []; this.beams = [];
    this.ground = new Ground(); this.debris = view.q.mat > 0 ? new Debris(view, this.ground) : null;
    if (this.late) view.post.overlay = this.layer;
  }
  get home() { return this.late ? this.layer : this.v.world; }
  clear() { this.emitters = []; this.beams = []; this.add_.list = []; this.alpha.list = []; for (const o of this.objs) { o.removeFromParent(); o.geometry?.dispose(); o.material?.dispose(); } this.objs = []; this.rain = null; this.dust = null; this.warm = false; this.debris?.clear(); this.ground.w = null; sendBeams([], this.v.cam.position); }
  get amb() { const L = this.v.look; return this.v.indoor ? 0.5 : L?.night ? 0.06 : 0.4 + (L?.sunI || 2) * 0.2; }
  // The radiance a well lit white card has in this place.
  get level() { const v = this.v; return v.aim !== undefined ? Math.pow(2, v.aim) * R.cardOverMean : (v.indoor ? 0.3 : v.look?.night ? 0.1 : 0.6) / (v.exposure || 1); }

  add(f) {
    const e = { ...f, acc: 0, on: !f.off, s: f.s || 1 };
    if (f.k === 'shaft') this.shaft(e);
    else if (f.k === 'glow') this.glow(e);
    this.emitters.push(e); return e;
  }
  remove(e) { const i = this.emitters.indexOf(e); if (i >= 0) this.emitters.splice(i, 1); if (e.obj) e.obj.visible = false; if (e.beam) this.beams.splice(this.beams.indexOf(e.beam), 1); }
  tag(t, on) { for (const e of this.emitters) if (e.t === t) { e.on = on; if (e.obj) e.obj.visible = on; } }

  // Once a set's effects are in place: fill the air with dust and let emitters run up to speed.
  settle() {
    const v = this.v; this.warm = true; this.ground.land = v.land;
    if (v.q.mat === 0) return;
    const boxes = [];
    for (const e of this.emitters) {
      if (e.k === 'motes' && !e.follow) { const r = e.r || 6, [x, y, z] = e.p; boxes.push(() => [x + rnd(r), y + Math.random() * 3, z + rnd(r)]); }
      if (e.beam && v.indoor) { const b = e.beam; for (let i = 0; i < 2; i++) boxes.push(() => { const t = Math.random() * b.len * 0.85, w = b.w * 0.7; return [b.p.x + b.dir.x * t + rnd(w), Math.max(0.1, b.p.y + b.dir.y * t + rnd(w)), b.p.z + b.dir.z * t + rnd(w)]; }); }
    }
    if (!boxes.length) return;
    const n = Math.round(Math.min(600, 160 * boxes.length) * this.k);
    this.dust = dustField(n, boxes, this.late); this.home.add(this.dust); this.objs.push(this.dust);
  }

  shaft(e) {
    const v = this.v, off = e.sun && (v.look.night || v.look.sunI < 1.5 || (v.ins && !v.ins.sun));
    const d = new THREE.Vector3(...(e.d || [0.3, -1, 0.2])).normalize(), len = e.len || 8, w = e.w || 1.2;
    if (v.post && v.q.mat > 0) {
      if (off) return;
      const c = new THREE.Color(e.c || '#ffe0b0'), slant = Math.hypot(d.x, d.z) > 0.5;
      const vivid = Math.min(c.r, c.g, c.b) < 0.3 * Math.max(c.r, c.g, c.b);
      const kind = e.shape ? { cone: CONE, sash: SASH, hazy: HAZY }[e.shape] ?? CONE : !v.indoor || !slant || -d.y > 0.65 ? CONE : e.sun || vivid || (e.i || 0.12) >= 0.1 ? SASH : HAZY;
      const o = { p: e.p, len, w, h: e.h, kind, seed: Math.abs((e.p[0] * 0.37 + e.p[2] * 0.11) % 1) };
      // light through a window takes the window's own shape, and sunlight its own slant
      const W = kind !== CONE && !e.free ? windowNear(v.set?.windows, e.p) : null;
      if (W) {
        const s = d.x * W.nx + d.z * W.nz < 0 ? -1 : 1, nx = W.nx * s, nz = W.nz * s;
        o.wall = [nx, nz]; o.hw = Math.min(W.hw, w * 0.8); o.h = Math.min(W.hh, 1.8);
        o.p = [W.x + nx * 0.05, W.y, W.z + nz * 0.05];
        const S = v.sunDir;
        if (e.sun && v.sun.intensity > 0.5 && -(S.x * nx + S.z * nz) > 0.35) d.set(-S.x, -Math.max(S.y, 0.25), -S.z).normalize();
        o.len = Math.max(len, Math.min(12, (W.y + W.hh) / Math.max(0.2, -d.y) * 1.3));
      }
      // the same strength on screen in any room, and per metre crossed
      const across = o.hw ? Math.max(0.5, Math.min(o.hw, o.h) * 1.6) : Math.max(0.6, w);
      // beams tell in dim rooms and fade in bright ones
      const lvl = this.level, gain = (e.i || 0.12) * (v.indoor ? R.beamGain : R.beamGain * 0.3) * (lvl > 0.25 ? 0.25 * Math.sqrt(0.25 / lvl) : lvl) / across * (this.beams.length > 1 ? 0.8 : 1);
      const b = e.beam = makeBeam({ ...o, d: d.toArray(), c: c.multiplyScalar(gain) });
      b.e = e; b.from = e.p; b.w = o.hw ? o.hw * 1.4 : w; this.beams.push(b); return;
    }
    // a soft cone of light from p along dir
    const g = new THREE.CylinderGeometry(w * 0.6, w, len, 16, 1, true); g.translate(0, -len / 2, 0);
    const c = new THREE.Color(e.c || '#ffe0b0').multiplyScalar((e.i || 0.12) * (this.v.indoor ? 1 : 0.3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: c }, uTime: G.uTime, uNoise: G.uNoise },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform vec3 uC; uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); float l = smoothstep(0.0, 0.5, vUv.y) * (1.0 - smoothstep(0.85, 1.0, vUv.y));
        float n = texture2D(uNoise, vec2(vUv.x * 2.0 + uTime * 0.01, vUv.y * 0.5 - uTime * 0.02)).r;
        gl_FragColor = vec4(uC * f * l * (0.4 + n) * smoothstep(1.0, 5.0, length(vV)), 1.0); }` });
    const o = new THREE.Mesh(g, m); o.position.set(...e.p); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d); o.renderOrder = 7; o.visible = e.on;
    if (e.sun && (this.v.look.night || this.v.look.sunI < 1.5 || (this.v.ins && !this.v.ins.sun))) o.visible = false;
    this.v.world.add(o); this.objs.push(o); e.obj = o;
  }
  glow(e) {
    const g = new THREE.PlaneGeometry(1, 1); const c = new THREE.Color(e.c || '#ffb060').multiplyScalar(e.i || 1);
    if (e.night && !this.v.look.lamps) return;
    const m = new THREE.ShaderMaterial({ transparent: true, ...lateOpts(this.late), blending: THREE.AdditiveBlending, uniforms: { uC: { value: c }, uS: { value: e.s }, tScene: airU.tScene, uDepth: airU.uDepth },
      vertexShader: `uniform float uS; varying vec2 vUv; varying float vZ; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.,0.,0.,1.); vZ = -mv.z;
        #ifndef LATE
        float pull = min(uS * 0.3, max(vZ - 0.5, 0.0)); mv.xyz *= 1.0 - pull / max(length(mv.xyz), 1e-3); mv.xy += position.xy * uS * (-mv.z / max(vZ, 1e-3));
        #else
        mv.xy += position.xy * uS;
        #endif
        gl_Position = projectionMatrix * mv; }`,
      // a tight core in a wide, faint halo, as a lens scatters a bright source
      fragmentShader: `${DEPTH_PARS}
        uniform vec3 uC; uniform float uS; varying vec2 vUv; varying float vZ;
        void main(){ float r = length(vUv - .5) * 2.0; float edge = 1.0 - smoothstep(0.6, 1.0, r);
          float f = (0.55 * exp(-r * r * 18.0) + 0.45 / (1.0 + r * r * 40.0) * 0.8 + 0.06 * exp(-r * 3.0)) * edge;
          #ifdef LATE
          f *= smoothstep(-uS * 0.5, 0.0, sceneZ() - vZ);
          #endif
          gl_FragColor = vec4(uC * f, 1.0); }` });
    const o = new THREE.Mesh(g, m); o.position.set(...e.p); o.frustumCulled = false; o.renderOrder = 7; o.visible = e.on; this.home.add(o); this.objs.push(o); e.obj = o;
  }

  weather(kind) {
    if (kind === 'rain') {
      const n = Math.round(5000 * this.k), pos = new Float32Array(n * 6 * 3), seed = new Float32Array(n * 6 * 3);
      const q = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
      for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random()]; q.forEach((c, j) => { pos.set([c[0], c[1], 0], (i * 6 + j) * 3); seed.set(s, (i * 6 + j) * 3); }); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
      const a = this.amb;
      const m = new THREE.ShaderMaterial({ transparent: true, ...lateOpts(this.late), blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...airUniforms(), uC: { value: new THREE.Color(0.7 * a + 0.05, 0.75 * a + 0.05, 0.8 * a + 0.06) } },
        vertexShader: `attribute vec3 seed; uniform float uTime; uniform vec3 uC; varying vec3 vCol; varying vec3 vQ;
${AIR_PARS}
          void main(){ vec3 B = vec3(16., 12., 16.);
          vec3 p = seed * B; float sp = 9.0 + seed.x * 3.0; p.y -= uTime * sp; p.x += uTime * 1.2; p = mod(p - cameraPosition, B) - B * 0.5 + cameraPosition;
          vec3 to = cameraPosition - p; float d = length(to);
          vec3 r = normalize(cross(vec3(0,1,0), to));
          float w = 0.003, px = max(w, d * uPxK * 0.7), len = sp * 0.03;
          vec3 amb, key, L; airLight(p, amb, key, L);
          // drops show best against the light of a lamp
          float fwd = 1.0 + 3.0 * pow(max(dot(-to / d, L), 0.0), 3.0);
          vCol = (amb * 0.5 + uC * 0.2 + min(key, vec3(uLevel.x * 2.0)) * fwd) * (w / px * 0.6 + 0.4) * smoothstep(0.4, 1.5, d) * (1.0 - smoothstep(5.0, 8.0, d)) * (0.5 + seed.z);
          p += r * position.x * px + vec3(-0.12, 1.0, 0.0) * len * position.y;
          vec4 mv = viewMatrix * vec4(p, 1.0); vQ = vec3(position.xy, -mv.z); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `${DEPTH_PARS}
          uniform vec3 uC; varying vec3 vCol; varying vec3 vQ; void main(){
          #ifdef LATE
          if (sceneZ() < vQ.z) discard;
          #endif
          gl_FragColor = vec4(vCol * (1.0 - abs(vQ.x)) * sin(vQ.y * 3.1416) * ${R.rainGain.toFixed(2)}, 1.0); }` });
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; this.home.add(o); this.objs.push(o); this.rain = o;
    } else this.add({ k: kind, follow: true });
  }

  // The light falling on a point, as what a white surface there would return.
  lightAt(x, y, z) {
    const v = this.v, L = v.look, out = [0, 0, 0];
    if (v.indoor) {
      const vol = v.set?.vol, A = G.uBake.value, B = G.uBake2.value;
      if (vol) { const [a, b] = vol.sample(x, Math.max(y, vol.lo[1] + 0.3), z); out[0] = (A.r * a + B.r * b) / Math.PI + 0.04; out[1] = (A.g * a + B.g * b) / Math.PI + 0.04; out[2] = (A.b * a + B.b * b) / Math.PI + 0.04; }
      else out.fill(0.5);
    } else if (L) {
      const st = v.staging?.mode, sky = L.night ? 0.05 : 0.45 * L.env, sun = L.sunI * 0.22;
      for (let i = 0; i < 3; i++) out[i] = sky * (L.night ? [0.8, 1, 1.4][i] : 1) + sun * L.sunCol[i] + (st === 'flood' ? 0.6 : 0);
      if (st === 'sea') { out[0] *= 0.4; out[1] *= 0.9; out[2] *= 1.2; }
    } else out.fill(0.8);
    for (const l of v.lit || v.pool || []) { // nearby lamps
      if (l.intensity <= 0) continue;
      const d = Math.hypot(l.position.x - x, l.position.y - y, l.position.z - z); if (d > l.distance) continue;
      const e = l.intensity / Math.max(1, d ** 1.6) / Math.PI * 0.7; out[0] += l.color.r * e; out[1] += l.color.g * e; out[2] += l.color.b * e;
    }
    const top = Math.max(...out); return top > 1.6 ? out.map(c => c * 1.6 / top) : out;
  }

  burst(kind, p, n = 12, s = 1) {
    const [x, y, z] = p.isVector3 ? [p.x, p.y, p.z] : p; n = Math.max(1, Math.round(n * Math.max(0.5, this.k)));
    if (kind === 'muzzle') { this.add_.spawn({ x, y, z, vx: 0, vy: 0, vz: 0, s: 0.5 * s, s2: 0.2, c: [10, 6, 2.5], life: 0.07, fin: 0.01 }); return; }
    const make = BURSTS[kind]; if (!make) return;
    const v = this.v, W = this.ground.w;
    // indoors, an upper floor or a pit is known only from where the player stands
    const f = v.focus; let base = v.land ? v.land.h(x, z) : f && Math.abs(f.y) > 0.3 && f.y <= y + 0.1 && Math.hypot(f.x - x, f.z - z) < 6 ? f.y : y < 0 ? v.set?.vol?.lo[1] ?? y - 1 : 0;
    let cols = null;
    if (W) { const h = W.height(x, z, y - 0.3); if (h <= y + 0.1) base = h; cols = [...W.near(x, z, 4)].filter(c => c.h > base + 0.05); }
    const floor = base + 0.03;
    const put = pool => o => {
      o.vx ||= 0; o.vy ||= 0; o.vz ||= 0; if (o.hard) o.fin = 0.02;
      const A = o.c.alb;
      if (A) {
        if (this.debris && solid(o.sh)) return this.debris.spawn(o, A, cols);
        o.alb = A; if (o.c2) o.c2 = o.alb2 = o.c2.alb || A;
        if (o.sh === SH.puff) { o.curl ??= 0.5; o.a = (o.a ?? 1) * R.puffGain; }
      }
      return pool.spawn(o);
    };
    const add = put(this.add_);
    make({ x, y, z, n, s, k: Math.sqrt(s), floor: Math.min(floor, y), top: v.sea?.top, flash: 0.3 + 0.7 * (v.flashK ?? 1), solid: !!this.debris,
      // colours are lit where each particle is; `least` keeps a little light on it in the dark
      lit: (r, g, b, least = 0.03) => { const c = [r, g, b]; c.alb = alb(r, g, b, Math.min(0.8, 0.15 + least * 1.5)); return c; },
      many: c => Math.floor(c + Math.random()), add, soft: put(this.alpha) });
  }

  // Gathers this frame's light for everything in the air.
  light() {
    const v = this.v, L = v.look; if (!L) return;
    const U = airU, lvl = this.level, st = v.staging?.mode;
    if (v.indoor) { U.uSky.value.setRGB(0.01, 0.01, 0.01); if (!v.set?.vol) U.uSky.value.setScalar(lvl * 0.6); U.uSun.value.setRGB(0, 0, 0); }
    else {
      const avg = v.skyAvg || [0.3, 0.3, 0.3], e = (L.env || 1) * 0.8 + (L.night ? 0.6 : 0);
      U.uSky.value.setRGB(avg[0] * e, avg[1] * e, avg[2] * e);
      if (st === 'flood') U.uSky.value.addScalar(0.35);
      if (st === 'sea') U.uSky.value.setRGB(0.05, 0.15, 0.2);
      U.uSun.value.copy(v.sun.color).multiplyScalar(v.sun.intensity / Math.PI * 0.8);
    }
    U.uSunAt.value.copy(v.sunDir);
    U.uLevel.value.set(lvl, v.indoor ? R.glowGain : L.night ? R.glowGain : 1.8, v.indoor ? 1 : 0, R.beamOnAir);
    const lit = v.lit || v.pool || [];
    for (let i = 0; i < LAMPS; i++) {
      const l = lit[i];
      if (l && l.intensity > 0) { U.uLampP.value[i].set(l.position.x, l.position.y, l.position.z, l.distance); U.uLampC.value[i].copy(l.color).multiplyScalar(l.intensity / Math.PI * (l.isSpotLight ? 0.6 : 0.8)); }
      else U.uLampP.value[i].w = 0;
    }
    const K = v.lighting;
    if (K?.on && K.k > 0.01 && K.key.intensity > 0) {
      const d = K.key.position.distanceTo(K.at); U.uKeyP.value.set(K.at.x, K.at.y, K.at.z, 2 + (K.spread || 0));
      U.uKeyC.value.copy(K.key.color).multiplyScalar(K.key.intensity / Math.max(d, 0.5) / Math.PI * 0.6); U.uKeyD.value.copy(K.dir);
    } else U.uKeyP.value.w = 0;
    U.uPxK.value = 2 * Math.tan(v.cam.fov * Math.PI / 360) / (v.H || 720);
    for (const b of this.beams) if (b.e) { b.on = b.e.on; if (b.e.p && b.e.p !== b.from && (b.p.x !== b.e.p[0] || b.p.y !== b.e.p[1] || b.p.z !== b.e.p[2])) { b.p.set(...b.e.p); b.mid.copy(b.p).addScaledVector(b.dir, b.len / 2); } }
    sendBeams(this.beams, v.cam.position, v.q.mat >= 3 ? 8 : v.q.mat === 2 ? 5 : 3);
  }

  update(dt) {
    const cam = this.v.cam.position, a = this.amb;
    this.light();
    if (this.warm) { this.warm = false; for (let i = 0; i < 24; i++) this.emit(0.25, cam, a, true); }
    this.emit(dt, cam, a, false);
    if (this.rain && this.v.land && this.v.q.mat >= 2) { // drops bursting on the ground nearby
      this.spat = (this.spat || 0) + dt * 40 * this.k;
      const c = this.rain.material.uniforms.uC.value, col = [c.r * 1.3, c.g * 1.3, c.b * 1.3], F = this.v.cam.getWorldDirection(this._f ||= new THREE.Vector3());
      for (; this.spat >= 1; this.spat--) {
        const d = 1.5 + Math.random() * 9, x = cam.x + F.x * d + rnd(d * 0.7), z = cam.z + F.z * d + rnd(d * 0.7), y = this.v.land.h(x, z) + 0.03; if (Math.abs(y - this.v.focus.y) > 1.5) continue;
        if (Math.random() < 0.5) this.alpha.spawn({ sh: SH.ring, turn: LIE, x, y, z, vx: 0, vy: 0, vz: 0, s: 0.04, s2: 0.22, ease: 1, c: col, a: 0.35, life: 0.35, fin: 0.05 });
        else this.alpha.spawn({ sh: SH.drop, turn: FLY, x, y, z, vx: rnd(0.5), vy: 0.8 + Math.random() * 0.8, vz: rnd(0.5), s: 0.015, len: 0.03, c: col, a: 0.6, g: 9.8, life: 0.25, fin: 0.05 });
      }
    }
    this.add_.update(dt); this.alpha.update(dt, cam); this.debris?.update(dt);
  }

  emit(dt, cam, a, warming) {
    for (const e of this.emitters) {
      if (!e.on || e.obj || e.beam || e.k === 'glow' || e.k === 'shaft') continue;
      if (e.k === 'motes' && this.dust && !e.follow) continue;
      if (warming && (e.k === 'torch' || e.k === 'fire' || e.k === 'bonfire' || e.k === 'blaze')) continue;
      const p = e.follow ? [cam.x, cam.y, cam.z] : e.p, [x, y, z] = p, s = e.s;
      if (!e.follow && (x - cam.x) ** 2 + (z - cam.z) ** 2 > 120 * 120) continue;
      if (e.k === 'torch') { // a carried flame keeps to its brand, trailing only a little behind
        const l = e.last || p, dx = x - l[0], dy = y - l[1], dz = z - l[2], far = dx * dx + dy * dy + dz * dz > 1; e.last = p;
        for (const q of e.own ||= []) { const k = far ? 1 : 0.8; q.x += dx * k; q.y += dy * k; q.z += dz * k; }
        e.own = e.own.filter(q => q.t < q.life);
      }
      const rate = { torch: 60, fire: 70, smoke: 5, embers: 8, candle: 0, steam: 6, incense: 5, leaves: 10, petals: 14, motes: 12, snow: 80, mist: 3, ash: 20, bonfire: 90, blaze: 240 }[e.k] ?? 5;
      e.acc += dt * rate * this.k;
      while (e.acc >= 1) {
        e.acc--;
        switch (e.k) {
          case 'torch':
            e.own.push(this.add_.spawn({ flame: true, rot: rnd(0.15), x: x + rnd(0.025), y: y + 0.05, z: z + rnd(0.025), vx: rnd(0.06), vy: 0.35 + Math.random() * 0.35, vz: rnd(0.06), s: 0.17 + Math.random() * 0.08, s2: 0.07, c: [3.0, 1.15, 0.25], c2: [1.3, 0.22, 0.03], a: 0.5, life: 0.25 + Math.random() * 0.2, spin: rnd(0.5) }));
            if (Math.random() < 0.03) this.add_.spawn({ x, y: y + 0.15, z, vx: rnd(0.3), vy: 0.8 + Math.random() * 0.8, vz: rnd(0.3), s: 0.018, s2: 0.008, c: [6, 2.4, 0.5], life: 0.8 + Math.random() * 0.6 });
            break;
          case 'fire': case 'bonfire':
            const big = e.k === 'bonfire', q = Math.sqrt(s), ox = rnd(big ? 0.45 * s : 0.25 * s), oz = rnd(big ? 0.45 * s : 0.18 * s);
            this.add_.spawn({ flame: true, rot: rnd(0.25), x: x + ox, y: y + 0.12 * s + (big ? Math.random() * 0.3 * s : 0), z: z + oz, vx: -ox * 0.8 + rnd(0.1), vy: (0.6 + Math.random() * 0.9) * q, vz: -oz * 0.8 + rnd(0.1), s: (0.3 + Math.random() * 0.2) * s, s2: 0.12 * s, c: [3.2, 1.2, 0.25], c2: [1.3, 0.2, 0.03], a: 0.55, life: 0.4 + Math.random() * 0.45 * q, spin: rnd(0.6) });
            if (Math.random() < (big ? 0.2 : 0.08)) this.add_.spawn({ x: x + ox, y: y + 0.3 * s, z: z + oz, vx: rnd(0.6) * q, vy: (1.5 + Math.random() * 1.5) * q, vz: rnd(0.6) * q, s: 0.03 * q, s2: 0.01, c: [8, 3, 0.6], life: 1.5 + Math.random() });
            if (Math.random() < (big ? 0.12 : 0.04) && !this.v.indoor) this.alpha.spawn({ sh: SH.puff, curl: 0.4, alb: SOOT, x: x + ox, y: y + 0.9 * s, z: z + oz, vx: 0.4 + rnd(0.3), vy: 1.2 * q, vz: rnd(0.3), s: 0.6 * s, s2: 3 * s, c: big ? [0.12 + 0.06 * a, 0.06 + 0.06 * a, 0.03 + 0.06 * a] : [0.08 * a + 0.01, 0.08 * a + 0.01, 0.08 * a + 0.01], a: big ? 0.5 : 0.4, life: 5, spin: 0.3 });
            break;
          case 'blaze': { // a car alight: flames out of the windows, over the bonnet and up the sides
            const u = Math.random(), sn = Math.sin(e.ry || 0), cs = Math.cos(e.ry || 0); let lx, ly, lz, k = 1, out = 0;
            if (u < 0.45) { lx = rnd(0.75); lz = -0.3 + rnd(0.9); ly = 1.05 + Math.random() * 0.45; k = 1.4; }         // cabin
            else if (u < 0.65) { lx = rnd(0.75); lz = 1.3 + rnd(0.6); ly = 0.95; k = 1; }                              // bonnet
            else if (u < 0.75) { lx = rnd(0.75); lz = -1.6 + rnd(0.3); ly = 1.0; k = 0.9; }                            // boot
            else { out = Math.random() < 0.5 ? -1 : 1; lx = out * 1.0; lz = rnd(1.8); ly = 0.5 + Math.random() * 0.6; k = 0.9; } // flanks
            const wx = lx * cs + lz * sn, wz = lz * cs - lx * sn, px = cs * out * 0.5, pz = -sn * out * 0.5, sz = (0.6 + Math.random() * 0.6) * k;
            this.add_.spawn({ flame: true, rot: rnd(0.3), x: x + wx, y: y + ly, z: z + wz, vx: px - wx * 0.3 + rnd(0.3), vy: (1.2 + Math.random() * 1.8) * k, vz: pz - wz * 0.3 + rnd(0.3), s: sz, s2: sz * 0.45, c: [1.8, 0.62, 0.12], c2: [0.9, 0.14, 0.03], a: 0.24, life: 0.4 + Math.random() * 0.6 * k, spin: rnd(0.8) });
            if (Math.random() < 0.08) this.add_.spawn({ x: x + wx, y: y + ly + 0.2, z: z + wz, vx: 0, vy: 0.6, vz: 0, s: 2.2, s2: 2.8, c: [1.2, 0.4, 0.08], a: 0.07, life: 0.5, fin: 0.3 });
            if (Math.random() < 0.08) this.add_.spawn({ x: x + wx, y: y + 1.4, z: z + wz, vx: rnd(1.2), vy: 2.5 + Math.random() * 3, vz: rnd(1.2), s: 0.035, s2: 0.012, c: [8, 3, 0.6], c2: [3, 0.5, 0.1], life: 1.2 + Math.random() * 1.5, drag: 0.6 });
            if (Math.random() < 0.05) this.alpha.spawn({ sh: SH.puff, curl: 0.5, alb: SOOT, x: x + wx * 0.6, y: y + 3.0 + Math.random(), z: z + wz * 0.6, vx: 0.5 + rnd(0.4), vy: 1.8 + Math.random() * 0.6, vz: rnd(0.4), s: 1.4, s2: 7, c: [0.16 + 0.06 * a, 0.07 + 0.06 * a, 0.03 + 0.06 * a], a: 0.55, life: 6, spin: 0.3, fin: 0.15 });
            break; }
          case 'smoke': this.alpha.spawn({ sh: SH.puff, curl: 0.3, x, y, z, vx: 0.5 + rnd(0.15), vy: 1 + Math.random() * 0.4, vz: 0.2 + rnd(0.15), s: 0.7 * s, s2: 5 * s, c: SMOKE, alb: SMOKE, a: 0.4, life: 7, spin: 0.2 }); break;
          case 'steam': this.alpha.spawn({ sh: SH.puff, curl: 0.25, x: x + rnd(0.05), y, z: z + rnd(0.05), vx: rnd(0.05), vy: 0.25 + Math.random() * 0.15, vz: rnd(0.05), s: 0.12 * s, s2: 0.9 * s, ease: 1, c: STEAM, alb: STEAM, a: 0.16, life: 4, spin: 0.5, fin: 0.15 }); break;
          case 'incense': this.alpha.spawn({ sh: SH.wisp, curl: 0.12, x: x + rnd(0.01), y: y + 0.08 * s, z: z + rnd(0.01), vx: rnd(0.02), vy: 0.22 + Math.random() * 0.08, vz: rnd(0.02), s: 0.1 * s, s2: 0.6 * s, asp: 2.2, rot: rnd(0.25), c: HAZE, alb: HAZE, a: 0.16, life: 5, spin: rnd(0.2), fin: 0.2 }); break;
          case 'leaves': { const o = { sh: SH.leaf, turn: TUMBLE, flip: 4, sway: 1, x: x + rnd(14), y: y + 6 + Math.random() * 4, z: z + rnd(14), vx: 0.6 + rnd(0.5), vy: -0.9 - Math.random() * 0.5, vz: rnd(0.5), s: 0.12, c: [0.7 * a + 0.02, (0.25 + Math.random() * 0.2) * a + 0.01, 0.05 * a], a: 1, life: 9, spin: rnd(4) };
            if (this.debris) { if (Math.random() < 0.5) { o.floor = (this.v.land ? this.v.land.h(o.x, o.z) : y) + 0.03; this.debris.spawn(o, [0.5, 0.18 + Math.random() * 0.15, 0.04], null); } } else this.alpha.spawn(o); break; }
          case 'petals': this.alpha.spawn({ x: x + rnd(12), y: y + 5, z: z + rnd(12), vx: 0.5 + rnd(0.4), vy: -0.6, vz: rnd(0.4), s: 0.06, c: [1 * a + 0.05, 0.75 * a + 0.04, 0.8 * a + 0.04], a: 1, life: 10, spin: 3 }); break;
          case 'motes': { const r = e.r || 6; this.add_.spawn({ x: x + rnd(r), y: y + (e.follow ? rnd(2) : Math.random() * 3), z: z + rnd(r), vx: rnd(0.08), vy: rnd(0.05), vz: rnd(0.08), s: 0.025, c: [1.6, 1.3, 0.9], a: 0.6, life: 6, fin: 0.4 }); break; }
          case 'snow': case 'ash': this.alpha.spawn({ x: x + rnd(14), y: y + 7, z: z + rnd(14), vx: 0.4 + rnd(0.3), vy: -1 - Math.random() * 0.5, vz: rnd(0.3), s: 0.05, c: [0.9 * a + 0.08, 0.9 * a + 0.08, 0.95 * a + 0.1], a: 0.8, life: 9 }); break;
          case 'mist': { const r = e.r || 25; this.alpha.spawn({ x: x + rnd(r), y: (e.follow ? this.v.focus.y : y) + 0.5, z: z + rnd(r), vx: 0.4, vy: 0, vz: 0.1, s: 8, s2: 12, sh: SH.puff, c: STEAM, alb: STEAM, a: 0.1, life: 10, fin: 0.4 }); break; }
        }
      }
    }
  }
}
