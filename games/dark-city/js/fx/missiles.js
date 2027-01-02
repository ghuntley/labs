// What flies in a fight: hurled wreckage, bolts of will, waves of force, and the motes gathered in the night shift.
// Same interface as view/marks.js. The stage places each object; everything else is drawn from here.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH, GLSL_FORCE } from './env.js';
import { S, M, D, tint, vel } from './recipes.js';
import { PALETTE } from './tuning.js';
import { chunk, CHUNKS } from './masonry.js';
import { makeRng, clamp, mixc } from './util.js';
import { pxAt } from './will.js';

const FOE = [0.22, 0.52, 1.0], OWN = [1.0, 0.74, 0.45], STILL = [0, 0, 0];

// A wave of force: a torn front of compressed air that leans back over a wake dragged along behind it.
// position: x, z direction; y 0..1 up the front or back along the wake. uv.x: 0 front, 1 wake.
const RING_VS = /* glsl */`
uniform vec4 rP; // radius, height, time, strength
uniform float rSeed, rAir;
varying vec4 vL; varying float vZ; varying float vFace;
void main() {
  vec2 c = position.xz; float an = atan(c.y, c.x), y = position.y, part = uv.x, H = rP.y;
  float wob = sin(an * 5.0 + rSeed * 9.0 + rP.z) * 0.5 + sin(an * 11.0 - rP.z * 1.7 + rSeed) * 0.3 + sin(an * 23.0 + rSeed * 3.0) * 0.2;
  float r = rP.x + wob * H * 0.3, h;
  vec3 n;
  if (part < 0.5) {
    float yy = mix(y, y * 2.0 - 1.0, rAir);
    r -= yy * yy * H * mix(0.7, 1.2, rAir);                  // bowed like the face of a breaker
    h = mix(yy * H * 1.6, yy * H * 1.8 + wob * H * 0.4, rAir);
    n = normalize(vec3(c.x, yy, c.y));
  } else {
    r -= y * min(H * 4.0, rP.x * 0.8);
    h = mix(0.06, wob * H * 0.4, rAir);
    n = vec3(0.0, 1.0, 0.0);
  }
  vL = vec4(c, y, part);
  vec4 w = modelMatrix * vec4(c.x * r, h, c.y * r, 1.0);
  vFace = abs(dot(n, normalize(cameraPosition - w.xyz)));
  vec4 mv = viewMatrix * w; vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const RING_FS = /* glsl */`
uniform vec4 rP; uniform float rSeed, rWarn, rAir; uniform vec3 rC, rDust;
varying vec4 vL; varying float vZ; varying float vFace;
${GLSL_DEPTH}
${GLSL_FORCE}
void main() {
  float y = vL.z, t = rP.z, k = rP.w;
  vec2 c = vL.xy;
  float circ = max(rP.x, 3.0) / max(rP.y, 0.5);
  vec2 q = c * circ * 0.16 + rSeed;
  float lobe = texture2D(fxForce, c * (0.35 + circ * 0.02) + rSeed).b;
  float lobe2 = texture2D(fxNoise, c * (0.6 + circ * 0.04) + rSeed * 1.7 + t * 0.03).r;
  float gaps = 0.55 + 0.45 * smoothstep(0.3, 0.65, lobe * 0.7 + lobe2 * 0.3);
  float light, dens, n; vec2 off;
  if (vL.w < 0.5) {
    float h = mix(y, abs(y * 2.0 - 1.0), rAir), sy = mix(y, y * 2.0 - 1.0, rAir);
    vec3 f = texture2D(fxFlow, q + vec2(0.0, sy * 0.5 - t * 0.6)).rgb;
    vec3 f2 = texture2D(fxFlow, q * 2.1 + vec2(t * 0.05, sy * 0.9 - t * 1.1) + (f.rg - 0.5) * 0.25).rgb;
    vec2 fo = texture2D(fxForce, q * vec2(1.3, 1.3) + vec2(0.0, sy * 0.7 - t * 0.8) + (f.rg - 0.5) * 0.1).rg;
    n = f.b * 0.6 + f2.b * 0.4;
    float top = mix(0.45 + 0.55 * lobe2, 0.2 + 0.8 * lobe2 * (0.5 + lobe), rAir);
    float hh = h + (n - 0.5) * 0.55;
    float lim = smoothstep(1.0, mix(0.6, 0.3, rAir), h);
    float body = smoothstep(top, top * 0.15, hh) * lim;
    float torn = smoothstep(0.35, 0.75, n + (1.0 - h) * 0.25);
    float foot = exp(-max(hh, 0.0) * 5.0) * lim * (0.6 + n * 0.8);
    float edgeOn = 1.0 - vFace;
    dens = body * gaps * (0.6 + edgeOn * 0.8);
    light = (foot * 1.8 + body * (0.1 + torn * 0.9 + fo.r * 0.5 + fo.g * fo.g * 1.0)) * gaps * (0.9 + edgeOn * 0.7);
    if (rWarn > 0.5) light = light * 1.6 + body * 0.3;
    off = ((f.rg + f2.rg) * 2.0 - 2.0);
  } else {
    // the wake: streaks dragged outward, brightest just behind the front
    vec3 f = texture2D(fxFlow, (c * (circ * 0.5 - y * 0.5) + rSeed) * 0.6).rgb;
    float st = texture2D(fxForce, c * circ * 0.6 + vec2(y * 0.15 - t * 0.3) + rSeed).g;
    n = f.b;
    float fall = (1.0 - y) * (1.0 - y) * smoothstep(0.0, 0.06, y);
    float lip = exp(-max(y + (n - 0.5) * 0.15 - 0.08, 0.0) * 9.0) * smoothstep(0.0, 0.05, y);
    light = (lip * 1.3 + fall * (smoothstep(0.4, 0.8, n) * 0.5 + st * st * 0.8)) * gaps * (rAir > 0.5 ? 0.8 : 1.0);
    dens = fall * gaps * 0.6;
    off = (f.rg * 2.0 - 1.0) * 0.6;
  }
  float soft = smoothstep(1.0, 4.0 + rP.y * 1.5, vZ);
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  if (fxGrab.w > 0.5 && vL.w < 0.5) soft *= clamp((fxSceneZ(uv) - vZ) / (rP.y * 0.25), 0.0, 1.0);
  k *= soft;
  vec3 glow = rC * light * k * fxGlow * 0.6;
  float dustA = clamp(dens * 0.3 * k, 0.0, 0.6) * (1.0 - rWarn * 0.7);
  vec3 dustC = rDust * (fxAmb * 1.5 + rC * 0.1 * fxGlow) * (0.6 + 0.8 * n);
  if (fxGrab.z < 0.5) { gl_FragColor = vec4(dustC * dustA + glow, dustA); return; }
  vec3 bg = fxBehind(uv, off * 0.03 * clamp(dens, 0.0, 1.0) * k * fxBendK, vZ - 0.5, 0.3);
  float a = clamp(max(dustA, dens * 1.4 * k), 0.0, 1.0);
  gl_FragColor = vec4(mix(bg, dustC, dustA) * a + fxOut(glow), a);
}`;

function ringGeometry(seg, rows) {
  const P = [], U = [], I = [];
  for (let part = 0; part < 2; part++) {
    const R = part ? 3 : rows, o = P.length / 3;
    for (let j = 0; j <= R; j++) for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; P.push(Math.cos(a), j / R, Math.sin(a)); U.push(part, 0); }
    for (let j = 0; j < R; j++) for (let i = 0; i < seg; i++) { const a = o + j * (seg + 1) + i, b = a + seg + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  return g;
}

// The will around a missile, drawn on one card facing the eye: a bow of pressure ahead, a torn wake behind.
const CUE_VS = /* glsl */`
attribute vec4 cP, cV, cC, cK; // centre+size, velocity+kind, colour+strength, seed+time+heat+0
varying vec2 vQ; varying vec4 vC, vK; varying vec3 vI; varying float vZ, vS;
void main() {
  vec3 c = (viewMatrix * vec4(cP.xyz, 1.0)).xyz;
  vec3 v = mat3(viewMatrix) * cV.xyz;
  float sp = length(v), s = cP.w;
  vec2 ax = length(v.xy) > 1e-3 ? normalize(v.xy) : vec2(0.0, 1.0), ay = vec2(-ax.y, ax.x);
  float along = sp > 1e-3 ? length(v.xy) / sp : 0.0;
  float tail = 1.0 + along * min(sp * 0.12, 3.0);          // stretch backward along the flight
  vec2 q = position.xy;
  float x = q.x < 0.0 ? q.x * tail : q.x;
  vQ = vec2(x, q.y); vC = cC; vK = cK; vI = vec3(cV.w, tail, along);
  // sit a little behind the body so that stone stays in front
  float push = cV.w < 0.5 ? s * 0.3 : -s * 0.3;
  vec3 p = c + vec3((ax * x + ay * q.y) * s, 0.0);
  p += normalize(c) * push;
  vZ = -p.z; vS = s * projectionMatrix[1][1] * 0.5 / max(0.3, -c.z);
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`;
const CUE_FS = /* glsl */`
varying vec2 vQ; varying vec4 vC, vK; varying vec3 vI; varying float vZ, vS;
${GLSL_DEPTH}
${GLSL_FORCE}
void main() {
  float kind = vI.x, tail = vI.y, seed = vK.x, t = vK.y, heat = vK.z;
  vec2 q = vQ;
  // distance in a teardrop: round ahead, drawn out behind
  float back = q.x < 0.0 ? -q.x / tail : 0.0;
  float wdt = 1.0 - back * 0.6;
  vec2 e = vec2(q.x < 0.0 ? q.x / tail : q.x, q.y / wdt);
  float r = length(e);
  if (r > 1.0) discard;
  vec2 fl = vec2(q.x * 0.35 + t * 1.6, q.y * 0.45) + seed * 7.0;
  vec3 f = texture2D(fxFlow, fl).rgb, f2 = texture2D(fxFlow, fl * 1.9 + vec2(t * 0.7, 0.3)).rgb;
  float n = f.b * 0.6 + f2.b * 0.4;
  float cr = texture2D(fxForce, fl * vec2(0.8, 1.4) + (f.rg - 0.5) * 0.15).g;
  float rr = r + (n - 0.5) * 0.45;
  float edge = smoothstep(1.0, 0.7, r);
  float g, dens, shade = 0.25; vec2 off = (f.rg * 2.0 - 1.0);
  vec2 dir = q / max(length(q), 1e-4);
  float lobe = texture2D(fxForce, dir * 0.2 + seed * 3.0 + t * 0.05).b;
  if (kind < 0.5) {
    // around stone: ragged tongues of pressure drawn in while it gathers, streaming back in flight
    float fly = step(1.05, tail);
    float rad = length(q);
    // air wound about the stone, broken into a few arcs
    float sw = t * 0.8 + rad * 1.6; vec2 sd = mat2(cos(sw), sin(sw), -sin(sw), cos(sw)) * q;
    vec3 f3 = texture2D(fxFlow, sd * 0.45 + seed * 5.0).rgb;
    float st = texture2D(fxForce, sd * 0.7 + seed).g;
    float arcs = smoothstep(0.4, 0.65, texture2D(fxForce, sd / max(rad, 1e-3) * 0.25 + seed * 2.0).b);
    float env = smoothstep(0.55 + lobe * 0.4, 0.3, r + (f3.b - 0.5) * 0.3);
    float tongue = smoothstep(0.45, 0.85, f3.b) * 0.8 + st * st * 0.6;
    float band = exp(-pow(abs(rad + (lobe - 0.5) * 0.25 + (f3.b - 0.5) * 0.15 - 0.58) * 7.0, 2.0)) * arcs;
    float wake = smoothstep(0.95, 0.2, rr) * smoothstep(0.0, 0.3, back + 0.1) * (1.0 - back);
    float corona = env * (tongue * 0.6 + 0.15) + band * (0.6 + tongue * 0.6);
    g = mix(corona * (0.7 + heat * 0.5), wake * (smoothstep(0.4, 0.8, n) * 1.0 + cr * cr * 0.8 + 0.2) + corona * (1.0 - back), fly);
    dens = mix(env * 0.8, max(wake * 0.6, env * 0.7), fly);
    shade = env * 0.6;
    off = f3.rg * 2.0 - 1.0;
  } else {
    // a bolt: a hard, wavering heart inside folded vapour, with a long torn wake
    float core = exp(-dot(q + (f.rg - 0.5) * 0.15, q + (f.rg - 0.5) * 0.15) * 26.0);
    float body = smoothstep(0.55 + lobe * 0.45, 0.05, rr);
    float bow = exp(-pow(abs(length(q) + (n - 0.5) * 0.3 - 0.45) * 8.0, 2.0)) * smoothstep(0.0, 0.5, q.x) * vI.z * smoothstep(0.3, 0.7, lobe);
    float st = texture2D(fxForce, dir * 0.8 + length(q) * 0.2 - t * 0.4 + seed).g;
    g = core * 3.2 + body * (smoothstep(0.4, 0.85, n) * 1.0 + cr * cr * 0.9 + st * st * 0.8 * (1.0 - vI.z)) * (1.0 - back * 0.7) + bow * (0.4 + n) * 0.8;
    dens = body + bow * 0.5;
    off = off * 1.5 - dir * body;
  }
  g *= edge * vC.a; dens = clamp(dens * edge, 0.0, 1.0) * min(vC.a, 1.0);
  vec3 col = mix(vC.rgb, vec3(1.0), clamp(g - 1.2, 0.0, 1.0) * 0.6);
  vec3 glow = col * g * fxGlow;
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  if (fxGrab.z < 0.5) { gl_FragColor = vec4(glow, dens * shade); return; }
  float soft = fxGrab.w > 0.5 ? clamp((fxSceneZ(uv) - vZ) / 0.4, 0.0, 1.0) : 1.0;
  vec3 bg = fxBehind(uv, off * dens * 0.25 * clamp(vS, 0.03, 0.3) * fxBendK, vZ - 1.0, 0.3);
  float a = dens * 0.8 * soft;
  gl_FragColor = vec4(bg * (1.0 - shade * dens) * a + fxOut(glow) * soft, a);
}`;

class Cues {
  constructor(env, max = 32) {
    this.max = max; this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, 0, -1, 0, 0, 1, 0], 3));
    g.setIndex([0, 4, 5, 0, 5, 3, 4, 1, 2, 4, 2, 5]);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * 16), 16).setUsage(THREE.DynamicDrawUsage);
    ['cP', 'cV', 'cC', 'cK'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, env.refractor({ vs: CUE_VS, fs: CUE_FS, side: THREE.DoubleSide, name: 'fxCues' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 14; this.mesh.visible = false; this.mesh.userData.fx = true; this.mesh.name = 'fxCues';
  }
  add(p, s, v, kind, c, k, seed, t, heat) {
    if (this.n >= this.max) return;
    this.buf.array.set([p[0], p[1], p[2], s, v[0], v[1], v[2], kind, c[0], c[1], c[2], k, seed, t, heat, 0], this.n++ * 16);
  }
  flush() {
    const n = this.n; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; this.n = 0;
    if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * 16); this.buf.needsUpdate = true; }
    return n;
  }
}

export class Missiles {
  constructor(fx) {
    this.fx = fx; this.R = fx.R; this.live = new Set(); this.geos = []; this.mats = null;
    this.cues = new Cues(fx.env); fx.root.add(this.cues.mesh);
  }

  // ------------------------------------------------------------ wreckage
  prepare() {
    if (this.mats) return;
    const fx = this.fx, base = fx.surf.lib('concrete', { color: 0xd8d4cc, wear: 1.2, grime: 0.8, pom: false, rough: 0.9 });
    const make = (key, c, k) => {
      const u = { fxRimC: { value: new THREE.Vector3(c[0] * k, c[1] * k, c[2] * k) }, fxGlow: fx.env.u.fxGlow, fxT: fx.env.u.fxTime };
      const patch = sh => {
        if (sh.shadowPass) return;
        Object.assign(sh.uniforms, u);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFxO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFxO = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 fxRimC; uniform float fxGlow, fxT; varying vec3 vFxO;')
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 fxV = normalize(vViewPosition); float fxF = 1.0 - saturate(dot(normal, fxV));
  // enough fill to read the form in the dark, and the colour of whoever holds it crawling over the stone
  float fxKey = 0.2 + 0.8 * saturate(dot(normal, normalize(vec3(-0.45, 0.75, 0.5))) * 0.7 + 0.3);
  vec3 fxO = vFxO * 5.0;
  float fxW = sin(fxO.x + sin(fxO.y * 1.3 + fxT * 2.0) * 1.5 + fxT * 3.0) * sin(fxO.z * 1.1 - fxO.y * 0.7 - fxT * 2.3);
  fxW = smoothstep(0.2, 0.9, fxW);
  float fxOut = smoothstep(0.5, 1.1, length(vFxO));
  vec3 fxHue = normalize(fxRimC + 1e-3) * 1.7;
  totalEmissiveRadiance += (diffuseColor.rgb * fxKey * 0.45 * mix(vec3(1.0), fxHue, 0.5) + fxRimC * (fxF * fxF * 1.0 + fxW * 0.35 + fxOut * 0.25 + 0.05)) * fxGlow; }`);
      };
      if (fx.level === 0 || !fx.surf.full) {
        const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, emissive: new THREE.Color(c[0] * 0.08, c[1] * 0.08, c[2] * 0.08), flatShading: true });
        return m;
      }
      try { return fx.R.extend(base, 'fx:rock:' + key, patch, { cache: true, shadow: false }) || base; } catch { return base; }
    };
    const k = fx.T.rockRim;
    this.mats = { foe: make('foe', FOE, k), warn: make('warn', FOE, k * 1.8), own: make('own', OWN, k * 0.8), held: make('held', OWN, k * 1.6) };
  }
  geo(i) {
    if (this.geos[i]) return this.geos[i];
    const fx = this.fx, B = chunk(i, makeRng(101 + i * 7), fx.level >= 3 ? 2 : fx.level >= 1 ? 1 : 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.S.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.S.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.S.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
    let out = g;
    if (fx.surf.libEdges) try { out = fx.R.geo.prepare(g, { uv: 'keep' }) || g; } catch { /* plain */ }
    return (this.geos[i] = out);
  }
  async warm() {
    this.prepare(); for (let i = 0; i < CHUNKS; i++) this.geo(i);
    const { renderer, camera, scene } = this.R;
    if (this.warmed || !renderer?.compile || !camera || this.fx.level === 0) return;
    this.warmed = true;
    const g = new THREE.Group(), ring = this.ring(); ring.position.y = -900; g.add(ring);
    g.add(new THREE.Mesh(this.geo(0), this.mats.foe));
    this.cues.mesh.visible = true; scene.add(g);
    try { for (const o of [g, this.cues.mesh]) renderer.compileAsync ? await renderer.compileAsync(o, camera, scene) : renderer.compile(o, camera, scene); } catch { /* compiled on first use */ }
    this.cues.mesh.visible = false; this.drop(ring); g.removeFromParent();
  }

  track(g, kind, o = {}) { const r = { g, kind, t: 0, last: null, v: [0, 0, 0], acc: 0, seed: kind === 'ring' ? 0 : this.fx.rand(), ...o }; g.userData.rec = r; this.live.add(r); return r; }

  rock(o) {
    this.prepare();
    const fx = this.fx, R = fx.rand, g = new THREE.Group(), i = ((o.id || 0) * 5 + (o.foe ? 0 : 3)) % CHUNKS;
    const body = new THREE.Mesh(this.geo(i), this.mats.foe);
    fx.surf.shadows(body, true); body.userData.fx = true;
    body.rotation.set(R() * 6.28, R() * 6.28, R() * 6.28);
    g.add(body); g.scale.setScalar(o.size * 1.15);
    g.userData = { body };
    this.track(g, 'rock', { o, body, spin: [R.s(2.2), R.s(2.2), R.s(1.5)], size: o.size, born: false });
    return g;
  }
  moveRock(g, o, dt, t) {
    const r = g.userData.rec; if (!r) return;
    r.o = o;
    const state = o.held ? 'held' : o.foe ? (o.wait > 0 ? 'warn' : 'foe') : 'own';
    r.body.material = this.mats[state];
    const k = o.held ? 0.15 : o.wait > 0 ? 0.3 : 1.3;
    r.body.rotation.x += dt * r.spin[0] * k; r.body.rotation.y += dt * r.spin[1] * k; r.body.rotation.z += dt * r.spin[2] * k;
    const tr = o.held || o.wait > 0 ? 0.04 : 0;
    r.body.position.set(Math.sin(t * 61 + o.id) * tr, Math.sin(t * 53 + o.id * 2) * tr, Math.cos(t * 47 + o.id) * tr);
    r.state = state;
  }

  mote() { const g = new THREE.Group(); this.track(g, 'mote'); return g; }
  bolt() { const g = new THREE.Group(); this.track(g, 'bolt'); return g; }

  ring() {
    const fx = this.fx;
    this.ringG ||= ringGeometry(fx.level >= 2 ? 128 : 64, fx.level >= 2 ? 6 : 3);
    const u = this.ringFree?.pop() || { rP: { value: new THREE.Vector4() }, rSeed: { value: 0 }, rWarn: { value: 0 }, rAir: { value: 0 }, rC: { value: new THREE.Vector3(...FOE) }, rDust: { value: new THREE.Vector3() } };
    const mat = u.mat || (u.mat = fx.env.refractor({ vs: RING_VS, fs: RING_FS, u, side: THREE.DoubleSide, name: 'fxWave' }));
    const m = new THREE.Mesh(this.ringG, mat); m.frustumCulled = false; m.renderOrder = 14; m.userData.fx = true;
    u.rSeed.value = fx.rand() * 10; u.rP.value.set(1, 1, 0, 0);
    const d = fx.W.ground.dust; u.rDust.value.set(d[0], d[1], d[2]);
    this.track(m, 'ring', { u });
    return m;
  }
  moveRing(m, o, t, big) {
    const r = m.userData.rec; if (!r) return;
    const warn = o.warn > 0, max = big ? 90 : 30;
    const rad = warn ? (1 + o.warn * 2) * (big ? 3 : 1) : Math.max(0.5, o.r);
    const H = big ? 2.6 : 1.3;
    Object.assign(r, { o, big, rad, warn, H });
    if (!big) { const g = this.fx.groundAt(o.p[0], o.p[2], o.p[1]); r.floor = o.p[1] - g < 4 ? g : o.p[1] - 1.3; m.position.y = r.floor; }
    r.u.rP.value.set(rad, H, t, warn ? 0.6 + (1 - o.warn) * 0.8 : 1.2 * clamp(1.15 - o.r / max, 0, 1) * Math.min(1, o.r / 2 + 0.3));
    r.u.rWarn.value = warn ? 1 : 0; r.u.rAir.value = big ? 1 : 0;
  }

  drop(g) {
    const r = g.userData.rec; g.removeFromParent();
    if (!r) return;
    this.live.delete(r); g.userData.rec = null;
    if (r.kind === 'ring') (this.ringFree ||= []).push(r.u);
    else if (r.last) this.burst(r);
    else r.lamp?.remove();
  }

  // What is left where a missile ends.
  burst(r) {
    const fx = this.fx, { K, W, rand: R } = fx, [x, y, z] = r.last;
    if (r.kind === 'rock') {
      const s = r.size, c = r.state === 'foe' || r.state === 'warn' ? FOE : OWN, sp = Math.hypot(...r.v);
      if (sp < 2) return;
      for (let i = 0, n = K.n(18, 4); i < n; i++) {
        const b = R.ball(), v = R.range(2, 7) * Math.sqrt(s * 1.5), p = K.chip(x, y, z, s * R.range(0.04, 0.12), R.range(0.6, 1.4), i % 3 ? [0.4, 0.36, 0.32] : [0.45, 0.22, 0.16]);
        vel(p, b[0] * v - r.v[0] * 0.1, b[1] * v + 1, b[2] * v - r.v[2] * 0.1); p.floor = fx.groundAt(x, z, y);
      }
      for (let i = 0, n = K.n(5, 2); i < n; i++) { const b = R.ball(), p = K.puff(x + b[0] * s * 0.5, y + b[1] * s * 0.5, z + b[2] * s * 0.5, s * 1.4, R.range(1, 1.8), W.ground.dust, 0.25, 2.5); vel(p, b[0] * 3 * s, b[1] * 3 * s, b[2] * 3 * s); p.frame = 3 + R.int(5); p.erode = 0.2; }
      K.wave(D.PULSE, r.last, s * 3, 0.4, { c, k: 0.4, bend: 0.08 });
    } else if (r.kind === 'bolt') {
      K.wave(D.PULSE, r.last, 1.2, 0.4, { c: FOE, k: 0.6, bend: 0.1 });
      for (let i = 0, n = K.n(4, 2); i < n; i++) { const b = R.ball(), p = W.vapour(x, y, z, 0.4, 0.4, FOE, 0.5, 1); vel(p, b[0] * 2, b[1] * 2, b[2] * 2); p.fin = 0.05; }
    }
    r.lamp?.remove(); r.lamp = null;
  }

  update(dt) {
    const fx = this.fx;
    for (const r of this.live) {
      if (!r.g.parent) { this.live.delete(r); r.lamp?.remove(); continue; }
      const p = [r.g.position.x, r.g.position.y, r.g.position.z];
      if (r.last && dt > 1e-3) for (let i = 0; i < 3; i++) r.v[i] = (p[i] - r.last[i]) / dt;
      const prev = r.last || p;
      r.t += dt; r.last = p;
      this[r.kind + 'Fx'](r, p, prev, dt);
    }
    if (this.cues.flush()) fx.wantsGrab = true;
  }

  rockFx(r, p, prev, dt) {
    const fx = this.fx, { K, W, T, rand: R } = fx, s = r.size, [x, y, z] = p;
    const foe = r.state === 'foe' || r.state === 'warn', c = foe ? FOE : OWN, hot = r.state === 'warn' || r.state === 'held';
    const sp = Math.hypot(...r.v), px = pxAt(fx, p, 1.5);
    if (!r.born) {
      r.born = true;
      for (let i = 0, n = K.n(10, 3); i < n; i++) { const b = R.ball(), q = K.chip(x + b[0] * s, y + b[1] * s, z + b[2] * s, Math.max(px, s * R.range(0.04, 0.1)), 1.2, W.ground.chip); vel(q, b[0] * 2, b[1] * 2, b[2] * 2); }
      const q = K.puff(x, y, z, s * 1.4, 0.9, W.ground.dust, 0.1, 2); q.frame = 6; q.erode = 0.35;
    }
    // the will that carries it: stirred air about the stone, drawn out behind in flight
    const k = hot ? 1.1 : foe ? 1 : 0.6;
    if (T.on.shimmer) this.cues.add(p, Math.max(s * 2.0, px * 16), sp > 3 ? r.v : STILL, 0, c, k * (0.9 + 0.1 * Math.sin(r.t * 17 + r.seed * 9)), r.seed, r.t * (sp > 3 ? 1 : 0.4), hot ? 1 : 0.2);
    if (dt <= 0) return;
    if (sp > 3) { // grit and dust streaming off behind
      r.acc += dt * T.rockTrailPerS * fx.pk;
      const cc = mixc(W.ground.dust, c, 0.35);
      while (r.acc >= 1) {
        r.acc--;
        const f = R(), b = R.ball(), o = s * 0.7, qx = prev[0] + (x - prev[0]) * f + b[0] * o, qy = prev[1] + (y - prev[1]) * f + b[1] * o, qz = prev[2] + (z - prev[2]) * f + b[2] * o, pick = R();
        if (pick < 0.4) { const q = K.chip(qx, qy, qz, Math.max(px, s * R.range(0.03, 0.09)), R.range(0.4, 0.9), W.ground.chip); vel(q, r.v[0] * 0.25 + b[0], r.v[1] * 0.25 + b[1], r.v[2] * 0.25 + b[2]); q.drag = 1.5; }
        else if (pick < 0.75) { const q = W.thread(qx, qy, qz, r.v[0] * 0.5, r.v[1] * 0.5, r.v[2] * 0.5, Math.max(px * 1.5, s * 0.08), 0.08, R.range(0.2, 0.4), cc, 0.4); q.drag = 3; q.emit = T.on.shimmer ? 0.35 * k : 0; q.fin = 0.05; }
        else { const q = K.puff(qx, qy, qz, s * R.range(0.8, 1.3), R.range(0.5, 1.0), W.ground.dust, 0.16, 2.2); vel(q, r.v[0] * 0.08, r.v[1] * 0.08, r.v[2] * 0.08); q.frame = 4 + R.int(4); q.erode = 0.25; q.fin = 0.1; }
      }
    } else { // hanging, shedding grit
      r.acc += dt * 16 * fx.pk;
      while (r.acc >= 1) {
        r.acc--;
        const b = R.ball();
        if (R() < 0.5) { const q = K.chip(x + b[0] * s * 0.7, y - s * 0.4, z + b[2] * s * 0.7, Math.max(px, s * R.range(0.03, 0.07)), 1, W.ground.chip); vel(q, 0, -0.5, 0); q.grav = 6; }
        else { const q = W.mote(x, y, z, Math.max(px, s * 0.06), 0.6, c, 1); q.motion = M.ORBIT; q.cx = x; q.cy = y + b[1] * s; q.cz = z; q.m0 = R() * 6.28; q.m1 = 4; q.m2 = s * 1.8; q.m3 = -s * 1.5; q.x = x + Math.cos(q.m0) * q.m2; q.y = q.cy; q.z = z + Math.sin(q.m0) * q.m2; }
      }
    }
  }

  boltFx(r, p, prev, dt) {
    const fx = this.fx, { W, T, rand: R, P } = fx, [x, y, z] = p, s = T.boltSizeM, c = FOE;
    const sp = Math.hypot(...r.v), d = sp > 0.1 ? r.v.map(v => v / sp) : [0, 0, 0];
    if (!r.lamp && fx.level > 0) r.lamp = fx.lamp(p, c, 6);
    r.lamp?.set(x, y, z, 8, c, 6);
    // a knot of compressed air with a cold, unsteady heart
    this.cues.add(p, s * 1.5, r.v, 1, c, 1.1, r.seed, r.t * 1.5, 1);
    const h = P.sprite(S.HALO, x, y, z, s * 4.5); tint(h, c, 0.14);
    if (dt <= 0) return;
    r.acc += dt * 70 * Math.max(0.4, fx.pk);
    while (r.acc >= 1) {
      r.acc--;
      const f = R(), b = R.ball(), qx = prev[0] + (x - prev[0]) * f, qy = prev[1] + (y - prev[1]) * f, qz = prev[2] + (z - prev[2]) * f, pick = R();
      if (pick < 0.15) { const q = W.vapour(qx + b[0] * 0.15, qy + b[1] * 0.15, qz + b[2] * 0.15, s * 0.8, R.range(0.25, 0.45), c, 0.35, s * 1.4); vel(q, b[0] * 0.8 + r.v[0] * 0.1, b[1] * 0.8 + r.v[1] * 0.1, b[2] * 0.8 + r.v[2] * 0.1); q.fin = 0.05; }
      else if (pick < 0.7) { const o = s * R.range(0.3, 0.9), q = W.thread(qx + b[0] * o, qy + b[1] * o, qz + b[2] * o, r.v[0] * 0.6, r.v[1] * 0.6, r.v[2] * 0.6, 0.025, 0.07, R.range(0.15, 0.3), mixc(c, [1, 1, 1], 0.3), 0.7); q.emit = 0.9; q.drag = 4; q.fin = 0; }
      else { const q = W.mote(qx + b[0] * 0.3, qy + b[1] * 0.3, qz + b[2] * 0.3, 0.03, R.range(0.3, 0.6), c, 1.5); vel(q, b[0], b[1], b[2]); q.drag = 2; }
    }
    // the floor answers as it passes
    const g0 = fx.groundAt(x, z, y);
    if (y - g0 < 2.5 && R() < dt * 12) W.creep(x, g0, z, d[0] + R.s(0.6), d[2] + R.s(0.6), 0.35, 2, 0.12, 1);
  }

  ringFx(r, p, prev, dt) {
    const fx = this.fx, { K, W, rand: R } = fx;
    if (!r.o) return;
    fx.wantsGrab = true;
    const [x, y, z] = r.o.p, big = r.big, sc = big ? 3 : 1;
    if (r.warn) {
      const k = 1 - r.o.warn;
      if (fx.T.on.distortion) fx.Dz.sprite(D.GATHER, r.o.p, (2 + k * 2) * sc, { c: FOE, k: 0.8, a: 0.4 + k * 0.6, bend: 0.1, phase: k, age: r.t, seed: 0.3 });
      if (!big) W.strain([x, r.floor, z], 5 + k * 3, FOE, 0.8, 0.5 + k * 0.5, r.t * 2, 0.4, 0.05);
      r.acc += dt * 50 * fx.pk;
      while (r.acc >= 1) { // everything nearby is drawn in
        r.acc--;
        const b = R.ball(), o = R.range(3, 6) * sc; if (!big) b[1] = Math.abs(b[1]) * 0.6 - 0.2;
        const q = W.thread(x + b[0] * o, y + b[1] * o, z + b[2] * o, 0, 0, 0, 0.03 * sc, 0.08, 0.4, mixc(W.ground.dust, FOE, 0.6), 0.6);
        q.motion = M.HOME; q.m0 = q.x; q.m1 = q.y; q.m2 = q.z; q.cx = x; q.cy = y; q.cz = z; q.m3 = 0.5 * sc; q.ax = -b[2]; q.ay = 0; q.az = b[0]; q.emit = 0.6;
      }
      return;
    }
    if (dt <= 0) return;
    const max = big ? 90 : 30, fade = clamp(1 - r.rad / max, 0, 1);
    // spend the dust where the eye is: on the arc nearest the viewer
    const toC = Math.atan2(fx.camPos[2] - z, fx.camPos[0] - x);
    r.acc += dt * (big ? 70 : 90) * fx.pk * (0.3 + fade);
    while (r.acc >= 1) {
      r.acc--;
      const an = R() < 0.7 ? toC + R.s(1.1) : R() * 6.283, ca = Math.cos(an), sa = Math.sin(an), rr = r.rad + R.s(0.4 * sc);
      const qx = x + ca * rr, qz = z + sa * rr, sp = (big ? 30 : 13) * R.range(0.3, 0.7), pick = R();
      if (big) {
        const qy = y + R.s(r.H * 0.6);
        if (pick < 0.8) { const q = W.thread(qx, qy, qz, ca * sp, R.s(2), sa * sp, 0.1, 0.12, R.range(0.3, 0.6), mixc(W.ground.dust, FOE, 0.6), 0.5); q.emit = 0.6; q.drag = 2; }
        else { const q = K.puff(qx, qy, qz, R.range(2.5, 4), R.range(0.8, 1.4), W.ground.dust, 0.07 * fade + 0.02, 2); vel(q, ca * sp * 0.5, 0, sa * sp * 0.5); q.frame = 4 + R.int(4); q.erode = 0.25; }
        continue;
      }
      const g0 = r.floor;
      if (Math.hypot(qx - fx.camPos[0], qz - fx.camPos[2]) < 3) continue;
      if (pick < 0.2) W.creep(qx, g0, qz, ca, sa, R.range(0.6, 1.0), sp, 0.12 * (0.4 + fade), 1.1);
      else if (pick < 0.7) { const q = K.chip(qx, g0 + 0.05, qz, R.range(0.02, 0.06), R.range(0.5, 1), W.ground.chip); vel(q, ca * sp, R.range(1.5, 4.5), sa * sp); q.floor = g0; q.drag = 1; }
      else { const q = W.thread(qx, g0 + R.range(0.1, 1.6), qz, ca * sp * 1.5, R.range(0, 2), sa * sp * 1.5, 0.04, 0.1, R.range(0.25, 0.5), mixc(W.ground.dust, FOE, 0.5), 0.45); q.emit = 0.45; q.drag = 2.5; }
    }
  }

  moteFx(r, p, prev, dt) {
    const fx = this.fx, { W, rand: R, P } = fx, [x, y, z] = p, c = PALETTE.memory;
    if (!r.lamp && fx.level > 0) r.lamp = fx.lamp(p, c, 5);
    const br = 0.8 + 0.2 * Math.sin(r.t * 2.3 + r.seed * 7);
    r.lamp?.set(x, y, z, 5 * br, c, 5);
    // a keepsake of warm light: a loose cluster turning slowly, like dust caught in a projector's beam
    let q = P.sprite(S.HALO, x, y, z, 2.4); tint(q, c, 0.3 * br);
    q = P.sprite(S.GLOW, x, y, z, 0.6); tint(q, c, 1.8 * br); q.erode = q.erode1 = 0.7;
    for (let i = 0; i < 9; i++) {
      const a = r.t * (0.6 + (i % 3) * 0.25) + i * 2.4, rr = 0.25 + (i % 4) * 0.09;
      q = P.sprite(S.GLOW, x + Math.cos(a) * rr, y + Math.sin(a * 0.7 + i) * 0.35, z + Math.sin(a) * rr, 0.09 + (i % 3) * 0.03); tint(q, c, 2.2); q.erode = q.erode1 = 1;
    }
    q = P.sprite(S.VAPOUR, x, y, z, 1.1); q.seed = r.seed; q.rot = r.t * 0.4; q.t = (r.t * 0.1) % 1; tint(q, c, 0.35 * br);
    if (fx.T.on.distortion) fx.Dz.sprite(D.LENS, p, 0.8, { c, k: 0.4, a: 0.7, bend: 0.04, age: r.t, seed: r.seed });
    r.acc += dt * 8 * fx.pk;
    while (r.acc >= 1) { r.acc--; const b = R.ball(), m = W.mote(x + b[0] * 0.4, y + b[1] * 0.4, z + b[2] * 0.4, 0.035, R.range(1, 2), c, 1.5); vel(m, 0, R.range(0.2, 0.5), 0); m.turb = 0.5; }
  }

  clear() { this.cues.flush(); for (const r of this.live) { r.lamp?.remove(); r.lamp = null; r.last = null; r.g.userData.rec = null; } this.live.clear(); }
  dispose() { this.clear(); for (const g of this.geos) g?.dispose(); this.ringG?.dispose(); this.cues.mesh.removeFromParent(); this.cues.mesh.geometry.dispose(); }
}
