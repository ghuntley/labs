// Persistent emitters. Each definition may have:
//   at: anchor on an actor, box: default volume (area emitters), rate: particles/s, emit(K, e), tick(K, e, dt),
//   init(K, e), end(K, e), light: [color, intensity, range, flicker], warm: seconds to pre-simulate, far: cull distance.
import * as THREE from '../vendor/three.module.min.js';
import { S } from './atlas.js';
import { STRETCH, FLAT, UPRIGHT } from './particles.js';
import { TUNE, PAL } from './tuning.js';
import { C, mix, WHITE, TAU, ease, clamp01, sub, norm, along } from './kit.js';
import { shapePoints, shapeMask } from './visions.js';

const inBox = (K, e) => [e.p[0] + K.rr(-0.5, 0.5) * e.box[0], e.p[1] + K.rr(-0.5, 0.5) * e.box[1], e.p[2] + K.rr(-0.5, 0.5) * e.box[2]];
const disc = (K, p, r, y = 0) => { const a = K.rr(0, TAU), d = Math.sqrt(K.r()) * r; return [p[0] + Math.cos(a) * d, p[1] + y, p[2] + Math.sin(a) * d]; };
// Where a flame or plume starts: spread over an explicit box, else a small disc.
const src = (K, e, r) => (e.sized ? [e.p[0] + K.rr(-0.5, 0.5) * e.box[0], e.p[1], e.p[2] + K.rr(-0.5, 0.5) * e.box[2]] : disc(K, e.p, r * e.k));
const areaK = e => Math.min(6, Math.max(0.3, Math.sqrt((e.box[0] * e.box[2]) / 100)));
const leafPal = (K, e) => (e.o.variant === 'autumn' || e.o.autumn || K.F.autumn > 0.4 ? PAL.autumn : PAL.leaves);

// A steady population of wandering things drawn each frame.
function swarm(n, make, draw) {
  return {
    init(K, e) { e.list = Array.from({ length: Math.max(1, Math.round((e.o.count || n(e)) * (e.o.count ? 1 : Math.max(0.35, K.F.density)))) }, (_, i) => ({ i, a: K.r() * 100, b: K.r(), c: K.r(), x: K.rr(-0.5, 0.5), y: K.rr(-0.5, 0.5), z: K.rr(-0.5, 0.5), ...make(K, e, i) })); },
    tick(K, e, dt) { for (const m of e.list) draw(K, e, m, e.t + m.a, dt); },
  };
}
const wander = (e, m, t, sp = 0.3) => [e.p[0] + (m.x * 0.8 + Math.sin(t * sp + m.b * 9) * 0.12) * e.box[0], e.p[1] + (m.y * 0.8 + Math.sin(t * sp * 1.3 + m.c * 9) * 0.15) * e.box[1], e.p[2] + (m.z * 0.8 + Math.cos(t * sp * 0.8 + m.a) * 0.12) * e.box[2]];

function falling(cell, pal, rate, s, speed) {
  return { box: [12, 6, 12], rate: e => rate * areaK(e), warm: 5, emit(K, e) {
    const p = inBox(K, e); p[1] = e.p[1] + e.box[1] / 2; const gy = K.F.ground(p[0], p[1], p[2]) ?? p[1] - 10, P = pal(K, e);
    const q = K.flutter(typeof cell === 'function' ? cell(K, P) : cell, p, K.pal(e.o, P), s * e.k * K.rr(0.7, 1.3), Math.min(12, (p[1] - gy) / speed + 1.5), gy);
    q.grav = speed * 2.6; q.vy = -speed; q.fin = 0.05; q.fout = 0.12; return q;
  } };
}

// ---------------------------------------------------------------- smoke visions
function visionLayer(K, e, shape) {
  const R = 128, pts = shapePoints(shape, Math.round(220 * Math.max(0.5, K.F.density)));
  let mesh = null;
  if (!Array.isArray(shape)) {
    const tex = new THREE.DataTexture(shapeMask(shape, R), R, R); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      uniforms: { tM: { value: tex }, tNoise: K.F.R.uniforms.tNoise, uTime: { value: 0 }, uK: { value: 0 }, uOut: { value: 0 }, uCol: { value: new THREE.Color() }, uBlow: { value: new THREE.Vector2(0.3, 1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tM, tNoise; uniform float uTime, uK, uOut; uniform vec3 uCol; uniform vec2 uBlow; varying vec2 vUv;
        void main(){
          vec2 fl = vec2(uTime * .03, -uTime * .09);
          vec2 n = texture2D(tNoise, vUv * .9 + fl).rg - .5, n2 = texture2D(tNoise, vUv * 2.3 - fl * 1.7).gr - .5;
          float loose = (1. - uK) + uOut * 1.5;
          vec2 uv = vUv + (n * .014 + n2 * .006) * (1. + loose * 7.) - uBlow * uOut * uOut * .25;
          vec3 m = texture2D(tM, uv).rgb;
          float w = texture2D(tNoise, vUv * vec2(1.6, 1.1) + fl * 1.3 + n * .3).r;
          float edge = clamp(m.g * 1.8 - m.r * 1.1, 0., 1.), rim = m.r * (1. - smoothstep(.55, .95, m.g));
          float body = m.r * (.22 + .45 * w) + edge * .9 + rim * .5 + m.b * .12 * w;
          float reveal = smoothstep(0., .35, uK * 1.5 - vUv.y * .5 - w * .3 + .3);
          float a = body * reveal * (1. - uOut) * smoothstep(.0, .5, w + .5 - uOut);
          vec2 b = abs(vUv - .5) * 2.; a *= 1. - smoothstep(.75, 1., max(b.x, b.y));
          gl_FragColor = vec4(uCol * a, a * .3);
        }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
    });
    mesh = new THREE.Mesh(K.F.quad, mat); mesh.renderOrder = 11; mesh.frustumCulled = false; mesh.userData.s3skip = true; mesh.userData.reactive = true; K.F.root.add(mesh);
  }
  return { shape, pts, mesh, t: 0, out: -1, seeds: pts.map(() => [K.r() * TAU, K.r(), K.rr(-1, 1)]) };
}
const dropLayer = L => { if (L.mesh) { L.mesh.removeFromParent(); L.mesh.material.uniforms.tM.value.dispose(); L.mesh.material.dispose(); } };

export const E = {
  // ------------------------------------------------------------ flames
  fire: { rate: e => 40 * (e.sized ? Math.min(5, 1 + e.box[0] * e.box[2] * 0.4) : 1), light: ['#ff8a3a', 22, 12, 'fire'], warm: 1, emit(K, e) {
    const col = K.col(e.o, PAL.fire), k = e.k, r = K.r();
    if (r < 0.6) { const q = K.tongue(src(K, e, 0.28), col, K.rr(0.4, 0.65) * k, K.rr(0.45, 0.75)); q.y += 0.35 * k; q.v(K.rr(-0.15, 0.15), K.rr(1, 1.8) * k, K.rr(-0.15, 0.15)); q.wind = 0.3; }
    else if (r < 0.82) { const q = K.flame(src(K, e, 0.28), col, 0.4 * k, 0.15 * k, K.rr(0.5, 0.9)); q.y += 0.25 * k; q.v(0, K.rr(1.4, 2.4) * k, 0); q.drag = 0.5; q.turb = 0.5; q.wind = 0.4; }
    else if (r < 0.93) { const q = K.ember(src(K, e, 0.3), col, 0.035 * k, K.rr(1, 2.2)); q.y += 0.4 * k; q.v(K.rr(-0.4, 0.4), K.rr(1.5, 3), K.rr(-0.4, 0.4)); q.wind = 0.8; q.turb = 1.2; }
    else if (e.o.smoke !== false) { const q = K.puff(src(K, e, 0.2), C('#6a6664'), 0.3 * k, 1.3 * k, K.rr(2, 3), 0.22); q.y += 1.1 * k; q.vy = 1.4; q.drag = 0.3; q.wind = 1; q.fin = 0.25; q.turb = 0.3; }
  }, tick(K, e) { const f = 0.9 + 0.1 * Math.sin(e.t * 13) * Math.sin(e.t * 7.1); K.now('glow', e.p[0], e.p[1] + 0.4 * e.k, e.p[2], 1.6 * e.k * f, K.col(e.o, PAL.fire), 1, 0.35 * e.fade); for (let i = 0; i < 3; i++) { const a = i * 2.1 + e.seed, w = 1 + 0.15 * Math.sin(e.t * (9 + i * 3) + i); const q = K.now(S.flame0 + (i & 1), e.p[0] + Math.cos(a) * 0.12 * e.k, e.p[1] + 0.38 * e.k * w, e.p[2] + Math.sin(a) * 0.12 * e.k, 0.45 * e.k * w, K.col(e.o, PAL.fire), 1.8, 0.8 * e.fade, 0.3); q.mode = UPRIGHT; q.fire = 1.15; q.asp = i & 1 ? -0.8 : 0.8; } } },
  torch: { at: 'hand', rate: 26, light: ['#ff9a48', 12, 10, 'fire'], warm: 0.6, emit(K, e) {
    const col = K.col(e.o, PAL.fire), k = e.k, r = K.r(), p = disc(K, e.p, 0.05 * k);
    if (r < 0.75) { const q = K.tongue(p, col, K.rr(0.16, 0.24) * k, K.rr(0.3, 0.5)); q.y += 0.14 * k; q.v(K.rr(-0.08, 0.08), K.rr(0.6, 1.1) * k, K.rr(-0.08, 0.08)); q.wind = 0.25; }
    else if (r < 0.9) { const q = K.flame(p, col, 0.16 * k, 0.05 * k, 0.5); q.y += 0.15 * k; q.vy = 1.2 * k; q.drag = 0.5; q.turb = 0.3; }
    else if (r < 0.95) { const q = K.ember(p, col, 0.025 * k, 1.2); q.vy = 1.5; q.wind = 0.6; }
    else { const q = K.puff(p, C('#3a3634'), 0.08 * k, 0.4 * k, 1.6, 0.25); q.y += 0.45 * k; q.vy = 0.9; q.drag = 0.3; q.wind = 1; q.fin = 0.3; }
  }, tick(K, e) { const col = K.col(e.o, PAL.fire), f = 1 + 0.08 * Math.sin(e.t * 17) + 0.05 * Math.sin(e.t * 29); const q = K.now('flame0', e.p[0], e.p[1] + 0.13 * e.k, e.p[2], 0.17 * e.k * f, col, 2, e.fade, 0.4); q.mode = UPRIGHT; q.fire = 1.15; K.now('glow', e.p[0], e.p[1] + 0.15 * e.k, e.p[2], 0.8 * e.k * f, col, 1.2, 0.4 * e.fade); } },
  candle: { far: 40, light: ['#ffa850', 2.5, 5, 'candle'], tick(K, e) {
    const col = K.col(e.o, '#ffa040'), k = e.k, f = 1 + 0.07 * Math.sin(e.t * 11 + e.seed) + 0.05 * Math.sin(e.t * 23 + e.seed * 3), sw = Math.sin(e.t * 3 + e.seed) * 0.004 * k;
    const q = K.now('flame1', e.p[0] + sw, e.p[1] + 0.035 * k * f, e.p[2], 0.045 * k * f, col, 3, e.fade, 0.5); q.mode = UPRIGHT; q.asp = 0.75; q.fire = 1.3; q.pull = 0.03;
    K.now('dot', e.p[0], e.p[1] + 0.022 * k, e.p[2], 0.012 * k, [1, 0.9, 0.7], 4, e.fade).pull = 0.04;
    K.now('glow', e.p[0], e.p[1] + 0.04 * k, e.p[2], 0.22 * k * f, col, 1.3, 0.5 * e.fade).pull = 0.05;
  } },
  embers: { box: [2, 0.5, 2], rate: e => 24 * Math.max(0.6, areaK(e)), warm: 2, emit(K, e) { const q = K.ember(inBox(K, e), K.col(e.o, PAL.fire), K.rr(0.05, 0.09) * e.k, K.rr(1.5, 3.5)); q.v(K.rr(-0.3, 0.3), K.rr(0.6, 1.8), K.rr(-0.3, 0.3)); q.turb = 0.8; q.wind = 1; q.c2(C(PAL.fireDeep), 3); } },
  sparks: { rate: 30, at: 'body', emit(K, e) { if (Math.sin(e.t * 5 + e.seed) + Math.sin(e.t * 13) < -0.3 && !e.o.steady) return; const col = K.col(e.o, '#ffb050'); const q = K.spark(e.p, K.dir(e.dir || [0, 1, 0], 0.9), K.rr(2, 6) * e.k, col, K.rr(0.4, 0.9), 0.035 * e.k, 5); q.floor = e.gy; q.bounce = 0.4; q.drag = 0.8; q.c2(C(PAL.fireDeep), 3); },
    tick(K, e) { K.now('glow', ...e.p, 0.3 * e.k, K.col(e.o, '#ffb050'), 2, (0.4 + 0.4 * Math.sin(e.t * 40)) * e.fade); } },
  fuse: { rate: 60, far: 50, emit(K, e) { const col = K.col(e.o, '#ffc060'); const q = K.spark(e.p, K.dir([0, 1, 0], 1.4), K.rr(1, 3.5) * e.k, col, K.rr(0.15, 0.4), 0.015 * e.k, 6); q.grav = 6; if (K.r() < 0.12) { const s = K.puff(e.p, C('#b0aca8'), 0.03 * e.k, 0.18 * e.k, 1, 0.35); s.vy = 0.6; s.wind = 0.6; } },
    tick(K, e) { const f = 0.8 + 0.3 * Math.sin(e.t * 50); K.now('glow', ...e.p, 0.25 * e.k * f, K.col(e.o, '#ffb050'), 3, e.fade); K.now('sparkle', ...e.p, 0.1 * e.k * f, WHITE, 4, e.fade).rot = e.t * 20; } },

  // ------------------------------------------------------------ smoke and air
  smoke: { rate: e => 7 * (e.sized ? Math.min(4, 1 + e.box[0] * e.box[2] * 0.2) : 1), warm: 3, far: 160, emit(K, e) { const big = Math.max(1, e.k) ** 0.35, q = K.puff(src(K, e, 0.25), K.col(e.o, '#8a8684'), 0.35 * e.k, K.rr(1.4, 2) * e.k, K.rr(3, 4.5) * big, 0.5); q.v(K.rr(-0.2, 0.2), K.rr(1.2, 1.8) * (e.k > 1 ? e.k ** 0.8 : Math.sqrt(e.k)), K.rr(-0.2, 0.2)); q.drag = 0.2; q.wind = 1; q.turb = 0.35; q.fin = 0.15; q.spin = K.rr(-0.4, 0.4); } },
  chimney: { rate: 9, warm: 6, far: 220, emit(K, e) { const q = K.puff(disc(K, e.p, 0.1 * e.k), K.col(e.o, '#c8c4c0'), 0.4 * e.k, K.rr(2, 2.8) * e.k, K.rr(5, 7), 0.2); q.v(K.rr(-0.08, 0.08), K.rr(1.05, 1.25), K.rr(-0.08, 0.08)); q.drag = 0.12; q.wind = 1.3; q.turb = 0.25; q.fin = 0.06; q.fout = 0.75; q.ero = 0.4; q.spin = K.rr(-0.25, 0.25); } },
  steam: { rate: 12, warm: 1.5, emit(K, e) { const q = K.puff(src(K, e, 0.15), K.col(e.o, '#f4f6f8'), 0.12 * e.k, K.rr(0.7, 1) * e.k, K.rr(1.2, 2), 0.45); K.vel(q, K.dir(e.dir || [0, 1, 0], 0.25), (e.dir ? 3 : 1.3) * e.k); q.drag = e.dir ? 1.5 : 0.4; q.grav = -0.5; q.turb = 0.4; q.wind = 0.6; q.fin = 0.15; } },
  fog: { box: [30, 2, 30], rate: e => 5 * areaK(e), warm: 8, far: 200, emit(K, e) { const p = inBox(K, e), s = K.rr(3, 6) * e.k; const q = K.bk('cloud', p, K.rr(7, 11)).s(s, s * 1.3).c(K.col(e.o, '#d0d8e0')); q.a = 0.3 * (e.o.opacity ?? 1); q.lit = 1; q.mode = UPRIGHT; q.asp = 1.8; q.v(K.rr(-0.3, 0.3), 0, K.rr(-0.3, 0.3)); q.wind = 0.4; q.fin = 0.35; q.fout = 0.4; q.soft = e.gy - 1; } },
  mist: { box: [10, 1.5, 10], rate: e => 8 * areaK(e), warm: 5, emit(K, e) { const p = inBox(K, e), s = K.rr(1, 2.2) * e.k; const q = K.bk(K.r() < 0.5 ? 'wisp' : 'cloud', p, K.rr(4, 6)).s(s, s * 1.5).c(K.col(e.o, '#e4ecf4')); q.a = 0.32 * (e.o.opacity ?? 1); q.lit = 1; q.asp = 1.6; q.v(K.rr(-0.4, 0.4), 0.05, K.rr(-0.4, 0.4)); q.wind = 0.5; q.fin = 0.35; q.fout = 0.45; q.soft = e.gy - 0.3; } },
  dust_motes: { box: [8, 4, 8], ...swarm(e => 70 * areaK(e), (K, e) => ({ col: K.col(e.o, '#ffe8c0') }), (K, e, m, t) => { const p = wander(e, m, t, 0.25); const tw = 0.5 + 0.5 * Math.sin(t * 1.5 + m.b * 20); K.now('ember', p[0], p[1] + Math.sin(t * 0.2) * 0.3, p[2], (0.025 + m.c * 0.025) * e.k, m.col, 2.5, tw * e.fade); }) },
  fireflies: { box: [14, 3, 14], ...swarm(e => 22 * areaK(e), (K, e) => ({ col: K.col(e.o, '#d8ff60') }), (K, e, m, t) => { const p = wander(e, m, t, 0.6); const b = Math.max(0, Math.sin(t * (0.8 + m.b) + m.c * 30)) ** 3 * e.fade; if (b < 0.02) return; K.now('ember', ...p, 0.07 * e.k, m.col, 5, b); K.now('glow', ...p, 0.35 * e.k, m.col, 1.5, b * 0.5); }) },
  magic_motes: { box: [6, 4, 6], rate: e => 16 * Math.max(0.5, areaK(e)), warm: 3, emit(K, e) { const col = e.o.color ? C(e.o.color) : C(K.pick(['#a080ff', '#70c0ff', '#ff90e0', '#ffe080'])); const q = K.r() < 0.4 ? K.glint(inBox(K, e), col, 0.16 * e.k, K.rr(1.5, 3)) : K.ember(inBox(K, e), col, 0.1 * e.k, K.rr(2, 4), 3); q.s(q.s0); q.vy = K.rr(0.1, 0.5); q.turb = 0.5; q.fin = 0.3; q.drag = 0; q.pop = 0; } },
  pollen: { box: [16, 4, 16], rate: e => 24 * areaK(e), warm: 5, emit(K, e) { const q = K.sp('disc', inBox(K, e), K.rr(4, 7)).s(K.rr(0.025, 0.045) * e.k).c(K.col(e.o, '#fff4c8'), 1.6); q.a = 0.8; q.lit = 0.5; q.add = 0.4; q.v(K.rr(-0.2, 0.2), K.rr(-0.05, 0.15), K.rr(-0.2, 0.2)); q.turb = 0.35; q.wind = 0.5; q.fin = 0.25; q.fout = 0.3; } },

  // ------------------------------------------------------------ weather
  falling_leaves: falling((K, P) => (P === PAL.autumn && K.r() < 0.5 ? 'maple' : 'leaf'), leafPal, 12, 0.12, 1.1),
  falling_petals: falling('petal', (K, e) => (e.o.variant === 'blossom' ? PAL.blossom : PAL.petals), 24, 0.09, 0.9),
  confetti_rain: (() => { const d = falling('confetti', () => PAL.confetti, 90, 0.07, 1.6), f = d.emit; d.emit = (K, e) => { const q = f(K, e); q.flip = K.rr(6, 12); q.spin = K.rr(-6, 6); q.lit = 0.6; }; return d; })(),
  snow: { box: [24, 10, 24], follow: true, rate: e => 400 * areaK(e), warm: 6, emit(K, e) { const p = inBox(K, e); p[1] = e.p[1] + e.box[1] / 2; const big = K.r() < 0.08; const q = K.sp(big ? 'snow' : 'disc', p, 9).s((big ? 0.07 : K.rr(0.035, 0.065)) * e.k).c(K.col(e.o, '#ffffff'), 1.2); q.lit = 0.7; q.vy = -K.rr(0.9, 1.6); q.turb = 0.5; q.wind = 0.8; q.spin = 1; q.floor = e.gy; q.bounce = -1; q.fin = 0.05; q.fout = 0.05; q.a = 0.9; } },
  rain: { box: [26, 12, 26], follow: true, rain: true, rate: e => 700 * areaK(e), warm: 1, emit: rainDrop },
  storm: { box: [30, 14, 30], follow: true, rain: true, rate: e => 1300 * areaK(e), warm: 1, init(K, e) { e.next = 1.5; e.slant = 2.5; },
    emit(K, e) { rainDrop(K, e); if (K.r() < 0.012) { const p = inBox(K, e); p[1] = e.gy + K.rr(0.5, 3); const q = K.bk('wisp', p, 1.6).s(3, 5).c(C('#a8b4c4')); q.a = 0.12; q.lit = 1; q.asp = 2.5; q.wind = 5; q.fin = 0.4; } },
    tick(K, e, dt) { if (e.o.lightning === false || (e.next -= dt) > 0) return; e.next = K.rr(3, 8) / (e.o.lightning || 1); const f = K.F.fwd(), a = Math.atan2(f[0], f[2]) + K.rr(-0.7, 0.7), d = K.rr(35, 80), c = K.F.cam; const x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; K.F.spawn('lightning', { pos: [x, K.F.ground(x, c.y + 50, z) ?? e.gy, z], scale: 2.5, height: 70 }); } },

  // ------------------------------------------------------------ small life and liquids
  bubbles: { at: 'body', rate: 8, warm: 1.5, emit(K, e) { const p = e.sized ? inBox(K, e) : disc(K, e.p, 0.3 * e.k); const q = K.sp('bubble', p, K.rr(1.5, 3)).s(K.rr(0.05, 0.08) * e.k, K.rr(0.09, 0.17) * e.k).c(K.col(e.o, K.pick(['#c0e8ff', '#ffd0f0', '#d0ffe0'])), 1.4); q.vy = K.rr(0.4, 0.9); q.turb = 0.4; q.wind = 0.4; q.fout = 0.05; q.a = 0.85; q.lit = 0.4; q.add = 0.3; } },
  mud_bubbles: { box: [3, 0, 3], rate: e => 5 * Math.max(0.6, areaK(e) * 2), warm: 1, emit(K, e) {
    const p = inBox(K, e), wy = K.F.pool(p[0], e.p[1], p[2]), up = e.p[1] - e.gy; p[1] = (up > 0.5 && (wy == null || e.p[1] - wy > 1.5) ? e.p[1] : wy ?? (e.sized ? K.F.ground(p[0], e.p[1] + 0.5, p[2]) ?? e.gy : e.gy)) + 0.02; const col = K.col(e.o, '#6a5034'), s = K.rr(0.12, 0.26) * e.k;
    const q = K.sp('dot', p, K.rr(0.6, 1.2)).s(0.02, s).c(col, 1.2); q.lin = true; q.lit = 1; q.fout = 0.02; q.mode = UPRIGHT; q.asp = 1.2; q.pull = 0.1;
    const h = K.sp('bubble', [p[0], p[1] + 0.01, p[2]], q.life).s(0.02, s).c(mix(col, WHITE, 0.5)); h.lin = true; h.fout = 0.02; h.pull = 0.15; h.a = 0.6;
    K.after(q.life, () => { for (let i = 0; i < 4; i++) K.drop(p, col, 0.025 * e.k, 0.6, p[1] - 0.05, K.dir([0, 1, 0], 0.8), K.rr(1, 2.2)); const r = K.sp('ring', p, 0.8).s(s, s * 3).c(mix(col, WHITE, 0.3)); r.axis(FLAT, 0, 1, 0); r.a = 0.5; r.lit = 1; });
  } },
  flies: { at: 'body', box: [1.2, 1, 1.2], far: 35, ...swarm(() => 9, () => ({}), (K, e, m, t) => { const s = 2 + m.b * 2; K.now('bug', e.p[0] + Math.sin(t * s + m.c * 9) * e.box[0] * 0.5 * e.k + Math.sin(t * 11) * 0.04, e.p[1] + Math.sin(t * s * 1.3 + m.a) * e.box[1] * 0.5 * e.k, e.p[2] + Math.cos(t * s * 0.9) * e.box[2] * 0.5 * e.k, 0.05 * e.k, WHITE, 1, e.fade, 0); }) },
  butterflies: { box: [12, 2.5, 12], far: 60, ...swarm(e => 12 * areaK(e), (K, e) => ({ col: K.pal(e.o, PAL.butterflies) }), (K, e, m, t) => { const p = wander(e, m, t, 0.5); const q = K.now(((t * 14) | 0) % 2 ? 'fly0' : 'fly1', p[0], p[1] + Math.sin(t * 5) * 0.12 + Math.sin(t * 1.3) * 0.3, p[2], 0.14 * e.k, m.col, 1.2, e.fade, 0); q.lit = 0.7; q.rot = Math.sin(t * 2) * 0.5; }) },
  birds: { box: [30, 8, 30], far: 400, lift: 14, ...swarm(e => (e.to ? 40 : 12), (K, e) => ({ col: e.o.color ? C(e.o.color) : C(e.o.variant === 'gull' ? '#f0f0f0' : e.o.variant === 'crow' || (!e.to && !e.o.variant && !e.actor) ? '#3a3440' : K.pick(PAL.birds)) }), (K, e, m, t) => {
    const flap = ((t * (e.to || e.actor ? 14 : 7)) | 0) % 2 || Math.sin(t * 0.7) > 0.6 ? 'bird0' : 'bird1'; let x, y, z, s = 0.55 * e.k;
    if (e.to) { // a stream of birds pouring from here to there
      const u = (t * (0.25 + m.b * 0.1)) % 1, w = Math.sin(u * Math.PI) * (1 + (e.rad || 1.5)); x = e.p[0] + (e.to[0] - e.p[0]) * u + m.x * w * 2; y = e.p[1] + (e.to[1] - e.p[1]) * u + m.y * w * 2 + Math.sin(u * Math.PI) * 1.5; z = e.p[2] + (e.to[2] - e.p[2]) * u + m.z * w * 2; s = 0.2 * e.k;
      const q = K.now(flap, x, y, z, s, m.col, 1.1, e.fade * Math.min(1, u * 8, (1 - u) * 8), 0); q.lit = 0.7; return;
    }
    const near = !!e.actor, R0 = near ? (e.rad || 1.2) * (0.7 + m.b * 0.6) : e.box[0] * (0.2 + m.b * 0.3), an = t * (near ? 2.5 + m.c : (0.25 + m.c * 0.15)) * (near && m.i % 3 === 0 ? -1 : 1);
    x = e.p[0] + Math.cos(an) * R0 + (near ? 0 : m.x * e.box[0] * 0.3); z = e.p[2] + Math.sin(an) * R0 * (near ? 1 : e.box[2] / e.box[0]); y = e.p[1] + m.y * (near ? 1.2 : e.box[1]) + Math.sin(t * 1.3) * (near ? 0.2 : 1);
    const q = K.now(flap, x, y, z, near ? 0.16 * e.k : s, m.col, 1.1, e.fade, 0); q.lit = 0.7; q.rot = Math.cos(an) * 0.3;
  }) },
  stink_cloud: { at: 'body', rate: 7, warm: 1.5, emit(K, e) { const col = K.col(e.o, PAL.stink), r = e.rad || 0.5 * e.k; const p = e.sized ? inBox(K, e) : K.jit(e.p, r, r * 0.8); if (K.r() < 0.25) { const q = K.sp('wisp', p, 1.6).s(0.3 * e.k, 0.5 * e.k).c(mix(col, WHITE, 0.3), 1.2); q.rot = Math.PI / 2; q.vy = 0.7; q.a = 0.6; q.fin = 0.3; q.turb = 0.4; return; } const q = K.puff(p, col, 0.25 * e.k, 0.7 * e.k, K.rr(1.5, 2.4), 0.35); q.vy = 0.35; q.drag = 0.5; q.turb = 0.3; q.fin = 0.3; q.lit = 0.8; } },
  waterfall: { rate: e => 160 * Math.min(3, Math.max(0.6, (e.sized ? e.box[0] : 2) / 2)), warm: 1.5, far: 160, emit(K, e) {
    const w = e.sized ? e.box[0] : (e.o.width || 2) * e.k, yaw = e.o.yaw ?? (e.dir ? Math.atan2(e.dir[0], e.dir[2]) : 0), fx = Math.sin(yaw), fz = Math.cos(yaw), o = K.rr(-0.5, 0.5) * w;
    const bottom = e.sized && e.box[1] > 0.5 ? e.p[1] - e.box[1] / 2 : e.to ? e.to[1] : (K.F.surface(e.p[0] + fx, e.p[1] - 0.5, e.p[2] + fz) ?? e.gy), top = e.sized && e.box[1] > 0.5 ? e.p[1] + e.box[1] / 2 : e.p[1];
    const p = [e.p[0] + fz * o, top, e.p[2] - fx * o], col = K.col(e.o, '#d8ecff'), r = K.r();
    if (r < 0.7) { const q = K.sp(r < 0.2 ? 'puff1' : 'streak', p, 4).s(K.rr(0.15, 0.3) * e.k, 0.4 * e.k).c(col, 1.2).v(fx * 1.2, -1, fz * 1.2); q.mode = STRETCH; q.asp = 0.08; q.grav = 11; q.a = r < 0.2 ? 0.35 : 0.6; q.lit = 0.8; q.add = 0.1; q.floor = bottom; q.bounce = -1; q.fin = 0.02; }
    else { const b = [p[0] + fx * 0.9, bottom + 0.2, p[2] + fz * 0.9]; if (r < 0.85) { const q = K.puff(b, WHITE, 0.4 * e.k, 1.4 * e.k, K.rr(1, 1.8), 0.35); q.v(fx * 1.2 + K.rr(-0.5, 0.5), K.rr(0.5, 1.5), fz * 1.2 + K.rr(-0.5, 0.5)); q.soft = bottom; } else if (r < 0.95) K.drop(b, col, 0.05 * e.k, 1, bottom, K.dir([fx * 0.5, 1, fz * 0.5], 0.7), K.rr(2, 4)); else { const q = K.sp('foam', b, 1.5).s(0.5 * e.k, 1.3 * e.k).c(WHITE).v(fx, 0, fz); q.y = bottom + 0.04; q.axis(FLAT, 0, 1, 0); q.lit = 1; q.a = 0.6; q.rot = K.r() * 6; } }
  } },
  fountain: { rate: 140, warm: 1.5, emit(K, e) {
    const k = e.k, col = K.col(e.o, '#d0e8ff'), jets = e.o.jets ?? 6, h = e.o.height || 1.6 * k, v = Math.sqrt(2 * 9.8 * h), floor = e.o.floor ?? (K.F.pool(e.p[0], e.p[1], e.p[2]) ?? Math.max(e.gy, e.p[1] - (e.o.drop ?? 1 * k)));
    let d, src = e.p; if (e.o.ring) { const a = (Math.floor(K.r() * (jets || 8)) / (jets || 8)) * TAU; src = [e.p[0] + Math.cos(a) * e.o.ring * k, e.p[1], e.p[2] + Math.sin(a) * e.o.ring * k]; d = K.dir(norm([Math.cos(a), 0.1, Math.sin(a)]), 0.08); }
    else if (K.r() < 0.45 || !jets) d = K.dir([0, 1, 0], 0.08); else { const a = (Math.floor(K.r() * jets) / jets) * TAU, s = e.o.spread ?? 0.35; d = K.dir(norm([Math.cos(a) * s, 1, Math.sin(a) * s]), 0.03); }
    const q = K.drop(src, col, K.rr(0.035, 0.06) * k, 3, Math.min(floor, e.p[1] + h * 0.5), d, v * K.rr(0.93, 1.03)); q.grav = 9.8; q.c(col, 1.3); q.lit = 0.6; q.a = 0.75; q.asp = 0.025;
    if (floor >= e.p[1] - 0.01) q.floor = e.p[1] - 0.05;
    if (K.r() < 0.06) q.onLand = z => { const r = K.sp('ring', [z.x, z.y + 0.03, z.z], 0.7).s(0.05, 0.35 * k).c(WHITE); r.axis(FLAT, 0, 1, 0); r.a = 0.4; r.lit = 0.7; };
    if (K.r() < 0.05 && !e.o.ring) { const m = K.puff([e.p[0], e.p[1] + h, e.p[2]], WHITE, 0.15 * k, 0.5 * k, 0.8, 0.2); m.vy = -0.5; }
  } },
  drip: { rate: e => (e.sized ? 1.5 * Math.min(4, Math.max(1, areaK(e) * 2.5)) : 1.5), fixed: true, far: 40, emit(K, e) { const p = e.sized ? inBox(K, e) : e.p, fl = K.F.surface(p[0], p[1] - 0.5, p[2]) ?? p[1] - 5; const q = K.drop(p, K.col(e.o, '#b0d8ff'), 0.045 * e.k, 4, fl, [0, -1, 0], 0.1); q.grav = 9.8; q.c(K.col(e.o, '#b0d8ff'), 1.5); q.onLand = z => { const r = K.sp('ring', [z.x, z.y + 0.03, z.z], 0.6).s(0.03, 0.3 * e.k).c(WHITE); r.axis(FLAT, 0, 1, 0); r.a = 0.45; r.lit = 0.7; for (let i = 0; i < 3; i++) K.drop([z.x, z.y + 0.03, z.z], C('#b0d8ff'), 0.015, 0.4, z.y, K.dir([0, 1, 0], 0.8), 1.5); }; } },

  // ------------------------------------------------------------ light
  god_rays: { far: 200, init(K, e) {
    const n = e.o.count || 4, sd = K.F.R.sunDir, w = e.sized ? e.box[0] : 6 * e.k, h = e.o.height || (e.sized ? Math.max(6, e.box[1]) : 12 * e.k); e.vols = [];
    const col = e.o.color || '#ffe2b0';
    for (let i = 0; i < n; i++) {
      const g = e.to && n === 1 ? e.to : [e.p[0] + K.rr(-0.5, 0.5) * w, e.gy, e.p[2] + K.rr(-0.5, 0.5) * (e.sized ? e.box[2] : w)];
      let from; if (e.to) from = K.jit(e.p, i ? 0.6 : 0); else { const d = e.dir ? e.dir.map(v => -v) : [sd.x, Math.max(0.5, sd.y), sd.z]; from = along(g, norm(d), h); }
      const to = e.to ? (i ? K.jit(e.to, 1.5, 0) : e.to) : g;
      e.vols.push({ v: K.F.R.addVolume({ type: 'shaft', pos: from, to, radius: (e.rad || K.rr(0.5, 1.3)) * e.k, color: col, intensity: 0 }), ph: K.r() * 9, from, to });
    }
  }, tick(K, e, dt) { for (const s of e.vols) { s.v.intensity = (e.o.intensity ?? 2.4) * e.fade * (0.75 + 0.25 * Math.sin(e.t * 0.5 + s.ph)); if (K.r() < dt * 3 * K.F.density) { const u = K.r(), p = K.jit([0, 1, 2].map(j => s.from[j] + (s.to[j] - s.from[j]) * u), 0.6); const q = K.ember(p, K.col(e.o, '#ffe2b0'), 0.025, 3, 2); q.turb = 0.2; q.fin = 0.4; } } },
  end(K, e) { for (const s of e.vols) s.v.remove(); } },
  spotlight: { far: 200, at: 'ground', init(K, e) { e.L = null; makeSpot(K, e); }, tick(K, e) {
    const [from, to] = spotEnds(e); e.L.position.set(...from); e.L.target.position.set(...to); e.L.intensity = e.I * e.fade * (e.o.rate ?? 1);
    if (e.moved !== to[0] + to[2] + from[0]) { e.moved = to[0] + to[2] + from[0]; e.L.set({}); }
    const q = K.now('disc', to[0], to[1] + 0.05, to[2], e.r * 1.2, K.col(e.o, '#fff0d8'), 0.8, 0.35 * e.fade); q.axis(FLAT, 0, 1, 0);
    K.now('glow', ...from, 0.8, K.col(e.o, '#fff0d8'), 3, e.fade);
  }, change(K, e, p) { if (p.color || p.radius || p.angle) { e.L.remove(); makeSpot(K, e); } }, end(K, e) { e.L.remove(); } },

  // ------------------------------------------------------------ sustained powers
  fire_breath: { at: 'mouth', light: [PAL.fire, 50, 16, 'fire'], far: 200, init(K, e) { e.acc = {}; }, tick(K, e, dt) {
    const big = e.actor ? Math.max(0.5, Math.min(3, e.actor.height / 2.2)) : 1; let d = e.aim(), range = e.rad || e.o.range || TUNE.breathRangeM * (e.actor ? Math.max(0.4, big * 0.8) : 1) * Math.sqrt(e.k);
    if (e.to) { const v = sub(e.to, e.p); range = Math.max(1, Math.hypot(...v)); d = norm(v); }
    if (dt > 0) K.breath(e.p, d, range, e.k * Math.sqrt(big), K.col(e.o, PAL.fire), dt, e.acc, Math.max(0.05, e.fade * (e.o.rate ?? 1)));
    e.lightAt = along(e.p, d, range * 0.5);
  } },
  magic_beam: { at: 'hand', light: [PAL.magic, 30, 10, 'magic'], far: 200, tick(K, e, dt) {
    const col = K.col(e.o, PAL.magic), c2 = e.o.color ? mix(col, WHITE, 0.5) : C(PAL.magic2), to = e.to || along(e.p, e.aim(), 6), k = e.k;
    K.stream(e.p, to, col, 0.16 * k, e.t, e.fade, 4, 0.3 * k, ease(e.t * 4), c2);
    K.now('glow', ...e.p, 0.6 * k, col, 3, e.fade); K.now('glow', ...to, 1.2 * k, col, 2.5, e.fade); K.now('spiral', ...to, 0.7 * k, col, 2.5, e.fade).rot = e.t * 8;
    if (K.r() < dt * 40 * K.F.density) { const u = K.r(); K.vel(K.glint(K.jit([0, 1, 2].map(j => e.p[j] + (to[j] - e.p[j]) * u), 0.25), col, 0.1 * k, 0.5), K.dir(), 1); K.vel(K.glint(to, c2, 0.14 * k, 0.5), K.dir(), 4); }
    e.lightAt = to;
  } },
  magic_aura: { at: 'ground', light: [PAL.magic, 10, 6, 'magic'], rate: 22, tick(K, e) {
    const col = K.col(e.o, PAL.magic), h = e.actor ? e.actor.height : 1.8 * e.k, r = auraR(e), buf = K.buf, m = 18;
    const g = K.now('rune', e.p[0], (!e.actor && e.p[1] - e.gy < 3 ? Math.min(e.gy, e.p[1]) : e.p[1]) + 0.05, e.p[2], r * 1.5, col, 1.8, 0.7 * e.fade); g.axis(FLAT, 0, 1, 0); g.rot = e.t * 0.8;
    K.now('glow', e.p[0], e.p[1] + h * 0.5, e.p[2], h * 0.8, col, 1, 0.3 * e.fade);
    for (let s = 0; s < 3; s++) { for (let i = 0; i < m; i++) { const u = i / (m - 1), f = ((e.t * 0.5 + s / 3) % 1), y = f * 1.2 - 0.4 + u * 0.4, an = y * 7 + s * 2.1 + e.t; buf[i * 3] = e.p[0] + Math.cos(an) * r; buf[i * 3 + 1] = e.p[1] + clamp01(y) * h * 1.1; buf[i * 3 + 2] = e.p[2] + Math.sin(an) * r; } const f = (e.t * 0.5 + s / 3) % 1; K.F.rib.strip(buf, m, x => 0.07 * e.k * Math.sin(x * Math.PI), () => Math.sin(f * Math.PI) * e.fade, col, 2.2, 1, null, 2); }
  }, emit(K, e) { const h = e.actor ? e.actor.height : 1.8 * e.k, a = K.rr(0, TAU), r = auraR(e) * K.rr(0.6, 1.1); const q = K.r() < 0.5 ? K.glint([e.p[0] + Math.cos(a) * r, e.p[1] + K.rr(0, h), e.p[2] + Math.sin(a) * r], K.col(e.o, PAL.magic), 0.1 * e.k, 1) : K.ember([e.p[0] + Math.cos(a) * r, e.p[1], e.p[2] + Math.sin(a) * r], K.col(e.o, PAL.magic), 0.05 * e.k, 1.5, 3); q.vy = K.rr(0.6, 1.6); q.drag = 0; } },
  smoke_vision: { far: 120, rate: 10, warm: 0, init(K, e) { e.layers = []; e.cur = null; setShape(K, e); }, change(K, e) { setShape(K, e); },
    emit(K, e) { const [c, s] = visionAt(e); const q = K.puff(disc(K, e.base || e.p, 0.3), C('#8a8098'), 0.3, s * 0.35, 2.6, 0.22); q.v((c[0] - q.x) * 0.4 + K.rr(-0.3, 0.3), (c[1] - q.y) * 0.55 + 0.3, (c[2] - q.z) * 0.4 + K.rr(-0.3, 0.3)); q.drag = 0.3; q.turb = 0.4; q.fin = 0.3; },
    tick(K, e, dt) {
      const [c, s] = visionAt(e), col = K.col(e.o, '#8a70ff'), cam = K.F.cam;
      const yaw = e.o.yaw ?? Math.atan2(cam.x - c[0], cam.z - c[2]); const rx = Math.cos(yaw), rz = -Math.sin(yaw), form = e.o.form || TUNE.visionFormSec;
      // a dim bank of smoke behind the picture
      for (let i = 0; i < 5; i++) { const a = i * 1.257 + e.t * 0.1; const q = K.nowSoft(S.puff0 + (i % 4), c[0] + rx * Math.cos(a) * s * 0.3 - Math.sin(yaw) * 0.3, c[1] + Math.sin(a) * s * 0.25, c[2] + rz * Math.cos(a) * s * 0.3 - Math.cos(yaw) * 0.3, s * 0.55, C('#4a4458'), 0.3 * e.fade); q.rot = a; }
      for (let li = e.layers.length - 1; li >= 0; li--) {
        const L = e.layers[li]; L.t += dt; if (L.out >= 0) { L.out += dt / 1.4; if (L.out >= 1) { dropLayer(L); e.layers.splice(li, 1); continue; } }
        const kIn = clamp01(L.t / form), out = Math.max(0, L.out), blow = e.o.blow ? [e.o.blow[0] * rx + e.o.blow[2] * rz, e.o.blow[1] ?? 0.3] : [0.4, 0.8];
        const amt = (e.o.amount ?? 1) * e.fade;
        if (L.mesh) { const u = L.mesh.material.uniforms; u.uTime.value = e.t; u.uK.value = kIn * amt; u.uOut.value = out; u.uCol.value.setRGB(col[0], col[1], col[2]).multiplyScalar(1.25 * amt * K.F.gain); u.uBlow.value.set(blow[0], blow[1]); L.mesh.position.set(c[0], c[1] + Math.sin(e.t) * 0.03 * s, c[2]); L.mesh.rotation.set(0, yaw, 0); L.mesh.scale.setScalar(s / 0.72); }
        const b = e.base || e.p, gain = L.mesh ? 0.07 : 0.8;
        for (let i = 0; i < L.pts.length; i++) {
          const [px, py] = L.pts[i], [a, d, z] = L.seeds[i], f = ease((L.t - d * form * 0.5 - (py + 0.5) * form * 0.3) / form); if (f <= 0) continue;
          const wob = 0.012 * s, tx = c[0] + rx * px * s + Math.sin(e.t * 1.7 + a) * wob + Math.sin(yaw) * z * 0.08 * s, ty = c[1] + py * s + Math.cos(e.t * 1.3 + a) * wob, tz = c[2] + rz * px * s + Math.cos(yaw) * z * 0.08 * s;
          const sw = (1 - f) * 4 + a, sr = (1 - f) * 0.5 * s;
          let x = b[0] + (tx - b[0]) * f + Math.cos(sw) * sr, y = b[1] + (ty - b[1]) * f, zz = b[2] + (tz - b[2]) * f + Math.sin(sw) * sr;
          if (out) { const o = out * out * s * (0.6 + d); x += (rx * blow[0] + Math.cos(a) * 0.4) * o; y += (blow[1] + d * 0.5) * o; zz += (rz * blow[0] + Math.sin(a) * 0.4) * o; }
          const q = K.now(S.puff0 + (i & 3), x, y, zz, s * (L.mesh ? 0.022 + d * 0.02 : 0.035 + d * 0.03) * (1 + out * 1.5 + (1 - f)), col, 1.6, gain * (1 + (1 - f) * 2 + out * 2) * (1 - out) * amt * Math.min(1, f * 2), 0.85); q.rot = a + e.t * 0.3;
        }
      }
    },
    linger: 1.4, stop(K, e) { for (const L of e.layers) if (L.out < 0) L.out = 0; }, end(K, e) { e.layers.forEach(dropLayer); e.layers = []; } },

  // ------------------------------------------------------------ motion
  wake: { rate: 30, at: 'ground', far: 200, emit(K, e) {
    const k = e.k, w = e.o.width ? e.o.width * k : e.sized ? e.box[0] : 1.5 * k, y = (K.F.water(e.p[0], e.p[2]) ?? e.p[1]) + 0.05, sp = Math.hypot(e.vel[0], e.vel[2]);
    const d = sp > 0.3 ? [-e.vel[0] / sp, 0, -e.vel[2] / sp] : e.dir ? e.dir : (() => { const a = e.aim(); return [-a[0], 0, -a[2]]; })(), flow = Math.max(2, e.o.speed || (sp > 0.3 ? 0.5 : 4)), sx = -d[2], sz = d[0], side = K.r() < 0.5 ? -1 : 1, col = K.col(e.o, '#ffffff');
    const edge = K.r() < 0.6, o = edge ? side * w * 0.5 : K.rr(-0.4, 0.4) * w;
    const q = K.sp('foam', [e.p[0] + sx * o, y, e.p[2] + sz * o], e.sized ? Math.max(1.2, Math.min(5, e.box[2] / flow)) * K.rr(0.8, 1.2) : K.rr(1.8, 3)).s(0.4 * k + w * 0.15, 1 * k + w * 0.4).c(col); q.axis(FLAT, 0, 1, 0); q.rot = K.r() * 6; q.lit = 1; q.a = 0.55; q.fin = 0.1; q.fout = 0.8;
    const out = edge ? side * (0.8 + flow * 0.25) : 0; q.v(d[0] * flow + sx * out, 0, d[2] * flow + sz * out); q.drag = 0.3;
    if (K.r() < 0.3) K.drop([e.p[0] + sx * side * w * 0.5, y, e.p[2] + sz * side * w * 0.5], C(PAL.water), 0.05 * k, 1, y - 0.05, norm([sx * side + d[0] * 0.5, 1.2, sz * side + d[2] * 0.5]), K.rr(2, 4) * Math.sqrt(k));
  } },
  trail: { at: 'body', far: 200, init(K, e) { e.hist = []; }, tick(K, e, dt) {
    const col = K.col(e.o, e.o.variant === 'fairy' ? '#ffd860' : '#a0c8ff'), life = e.o.life || 0.5, H = e.hist, w = (e.o.width || 0.15) * e.k;
    for (const h of H) h[3] += dt; while (H.length && H[0][3] > life) H.shift();
    const last = H[H.length - 1]; if (dt > 0 && (!last || Math.hypot(last[0] - e.p[0], last[1] - e.p[1], last[2] - e.p[2]) > 0.03)) { H.push([e.p[0], e.p[1], e.p[2], 0]); if (H.length > 60) H.shift(); if (e.o.sparkle !== false && K.r() < 0.5 * K.F.density) { const g = K.glint(K.jit(e.p, w), col, w * 0.7, 0.6); g.vy = -0.3; } }
    if (H.length > 1) { const n = H.length, buf = K.buf; for (let i = 0; i < n; i++) { buf[i * 3] = H[i][0]; buf[i * 3 + 1] = H[i][1]; buf[i * 3 + 2] = H[i][2]; } K.F.rib.strip(buf, n, x => w * x, x => x * e.fade * (1 - H[Math.round(x * (n - 1))][3] / life), col, 2.2, e.o.variant === 'smoke' ? 1 : 0, null, 3); }
  } },

  // ------------------------------------------------------------ extras
  fireworks: { rate: 0.8, fixed: true, far: 1000, emit(K, e) { const s = e.rad || 10 * e.k, p = e.sized ? inBox(K, e) : [e.p[0] + K.rr(-s, s), e.p[1], e.p[2] + K.rr(-s, s) * 0.5]; K.F.spawn('fireworks', { pos: p, count: 1, scale: e.k, color: e.o.color, height: (e.o.height || 16 * e.k) * K.rr(0.85, 1.2) }); } },
  sparkles: { at: 'body', rate: 10, emit(K, e) { const q = K.glint(e.sized ? inBox(K, e) : K.jit(e.p, (e.rad || 0.5) * e.k), K.col(e.o, '#ffe080'), K.rr(0.1, 0.2) * e.k, K.rr(0.5, 1)); q.vy = 0.3; } },
};
const auraR = e => e.rad || (e.actor ? e.actor.radius + 0.25 : 0.7 * e.k);

function rainDrop(K, e) {
  const p = inBox(K, e); p[1] = e.p[1] + e.box[1] * K.rr(0.2, 0.5);
  const w = K.F.R.wind, sl = (e.slant || 1) * (0.6 + w.z), gy = K.F.surface(p[0], p[1], p[2]) ?? e.gy;
  const q = K.sp('streak', p, 1.5).s(0.022 * e.k).c(K.col(e.o, '#c8d8f0'), 1.4).v(w.x * sl * 1.5, -K.rr(16, 20), w.y * sl * 1.5);
  q.mode = STRETCH; q.asp = 0.03; q.a = 0.45; q.lit = 0.4; q.add = 0.3; q.fin = 0; q.fout = 0; q.floor = gy; q.bounce = -1;
  q.x -= q.vx * 0.4; q.z -= q.vz * 0.4;
  if (K.r() < 0.12) q.onLand = z => { const r = K.sp('ring', [z.x, z.y + 0.03, z.z], 0.3).s(0.03, 0.18).c(WHITE); r.axis(FLAT, 0, 1, 0); r.a = 0.35; r.lit = 0.8; r.fin = 0; };
}
function spotEnds(e) {
  // with a target the emitter hangs at pos; alone it shines down onto pos
  if (e.to) return [e.p, e.to];
  if (e.o.from) return [e.o.from, [e.p[0], e.actor ? e.p[1] : e.gy, e.p[2]]];
  const g = [e.p[0], e.actor ? e.actor.pos[1] : e.gy, e.p[2]];
  return [e.p[1] - g[1] > 3 ? e.p : [g[0], g[1] + (e.o.height || 9), g[2]], g];
}
function makeSpot(K, e) {
  const [from, to] = spotEnds(e), L = Math.hypot(...sub(to, from)) || 1; e.r = e.rad || 1.6 * e.k; e.I = e.o.intensity ?? 6 * L * L * 0.5;
  e.L = K.F.R.addLight({ type: 'spot', pos: from, target: to, angle: e.o.angle || Math.atan((e.r * 1.2) / L), color: e.o.color || '#fff0d8', intensity: 0, range: L * 1.8, beam: e.o.beam ?? 4, priority: 2 });
}
function visionAt(e) {
  const s = (e.o.radius ? e.o.radius * 2 : typeof e.o.size === 'number' ? e.o.size : 2.2) * (typeof e.o.size === 'number' ? 1 : e.k);
  e.base = e.p;
  if (e.to) return [e.to, s];
  return [[e.p[0], e.p[1] + (e.o.height ?? 1 + s * 0.6), e.p[2]], s];
}
function setShape(K, e) {
  const sh = e.o.shape === undefined ? 'pram' : e.o.shape;
  if (sh === e.cur) return; e.cur = sh;
  for (const L of e.layers) if (L.out < 0) L.out = 0;
  if (sh) e.layers.push(visionLayer(K, e, sh));
}
