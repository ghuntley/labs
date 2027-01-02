// The hotel: a narrow ochre tower shedding its render, with one round window lit.
import * as THREE from '../../vendor/three.js';
import { lerp, sag } from '../act3/geo.js';
import { flicker } from '../act3/kit.js';
import { L } from './reel.js';
import { T } from './tuning.js';
import { shader, noise, U, v3, glows, lit, quarter, blocks } from './kit.js';
import { Vapour } from './air.js';
import { pieces, map, pbr, geometry } from './models.js';
import { masses, haze, sky } from './masses.js';

const FOG = [0.014, 0.018, 0.018];
export const look = ['rooftop', {
  sky: 'none', fog: 0.006, fogH: 0.004, fogCol: FOG, fogMax: 0.95, sunDir: [0.55, 0.6, 0.6], sunCol: [1.0, 0.88, 0.62], sunI: 0.35,
  amb: [0.016, 0.02, 0.02], gnd: [0.014, 0.011, 0.006], envI: 0.05, haze: 0.3, vol: 0.2, wet: 0.1, exp: 1.2, bloom: 0.14,
  shadow: [0.9, 1.05, 1.02], mid: [1.04, 1.06, 0.8], high: [1.05, 1.03, 0.86], olive: 0.6, lampCast: 0.3, vig: 1, sat: 1.05, con: 1.2,
}];
export const shadowRange = 60;

const WY = L.winY, WR = L.winR;
// stretches of the front each map covers, from the middle of the window (tests/dark-city/act6/common.py)
const UPPER = [-5, -2.5, 5, 17.5], LOWER = [-5, -23.5, 5, -3.5];

function layout(D) {
  const B = blocks(124), ochre = { col: 0x8a7038, trim: 0x6a5a38, grime: 1.3, ghost: false };
  B.keep(0, 20, 90, 110);
  B.side(-1, 20, -56, -36, 20, 62, 'deco', { near: 1, crown: 'deco', lit: 0.08, seed: 54, arch: { ...ochre, col: 0x7a6a48 } });
  B.side(1, 24, -62, -40, 20, 52, 'hotel', { near: 1, crown: 'cupola', lit: 0.1, seed: 58, arch: { ...ochre } });
  B.add({ x: -60, z: -230, w: 28, d: 28, h: 130, style: 'deco', crown: 'spire', near: 2, solid: false, lit: 0.12, flood: 0.6, floodC: [1, 0.8, 0.5], seed: 59 });
  B.add({ x: 70, z: -260, w: 30, d: 30, h: 110, style: 'gothic', crown: 'gothic', near: 2, solid: false, lit: 0.12, flood: 0.5, floodC: [1, 0.8, 0.5], seed: 60 });
  B.keep(0, -50, 24, 60);
  B.fill([10, 16, 26, 36, 40][D.lv], [-160, -260, 160, -30], (x, z, r) => (Math.abs(x) > 30 + (90 - z) * 0.6 ? 0 : r.range(16, 34) + (r() < 0.3 ? r.range(15, 60) * Math.min(1, Math.max(0, (-z - 60) / 150)) : 0)),
    { lit: [0.05, 0.18], col: [0x6a5a38, 0x4a4438, 0x3a3c3c, 0x5a4a30, 0x44403a], flood: 0.1, floodC: [1, 0.8, 0.5] });
  return B.list;
}

// The roofs crowding round the hotel.
async function neighbours(P) {
  const hz = haze({ low: FOG, high: [0.005, 0.008, 0.01], glow: [0.01, 0.009, 0.005], density: 0.008, start: 15 });
  sky(P, hz);
  const M = await masses(P, {
    haze: hz, glowK: 0.16, rooms: true, sheen: [1.3, 0.2],
    key: { dir: [0.45, 0.75, 0.5], color: [0.12, 0.1, 0.065] }, amb: [0.03, 0.036, 0.036], gnd: [0.015, 0.012, 0.008],
    low: { color: [0.12, 0.08, 0.03], y0: 0, y1: 22 },
    slots: { wall: 0x5a5650, trim: 0x6a665c, stone: 0xa8862e, pale: 0x8a8a80, roof: 0x5a6468, dark: 0x0c0c0c, glow: 0xffb060, iron: 0x30302e, wood: 0x5a4a38, '*': 0x30302e },
    lamps: [
      { at: [10, 36, 22], color: [0.6, 0.47, 0.26], range: 26 },       // on the ochre block
      { at: [-4, 40, 26], color: [0.35, 0.4, 0.44], range: 26 },     // cool light on the barrel roof
      { at: [-8, 46, 8], color: [0.45, 0.36, 0.2], range: 32 },
      { at: [14, 48, 4], color: [0.45, 0.42, 0.34], range: 36 },
      { at: [8, 22, 4], color: [0.2, 0.24, 0.26], range: 12 },       // from the sign
    ],
  });
  const ochre = { wall: 0x9a7c36, trim: 0x8a7848 }, grey = { wall: 0x4a4c4c, trim: 0x5a5c5a };
  // left
  M.put('eaves', -12, 36, 56, 1.2, { k: 0.6, slots: grey });
  M.put('barrel', -9.5, 28, 30, 1.25, { k: 1, slots: grey });
  M.put('block', -8.5, 30, 13, 1.3, { k: 0.8 });
  M.put('stackhouse', -13, 25, -2, 0.5, { k: 0.9, slots: ochre });
  M.put('arcade', -21, 48, -8, 1.0, { k: 0.85, slots: { ...ochre, glow: null } });
  M.put('house', -36, 58, -24, 0.6, { k: 0.8, slots: ochre });
  M.put('mast', -26, 30, 22, 0.3, { k: 0.8 });
  M.put('stackhouse', -28, 30, 40, 1.2, { k: 0.8 });
  // right
  M.put('stackhouse', 12, 27, 52, -1.2, { k: 0.7, slots: grey });
  M.put('eaves', 14, 29, 36, -1.25, { k: 0.7, slots: { wall: 0x5a5040, trim: 0x6a604c } });
  M.put('block', 10.5, 28.5, 12, -0.9, { k: 1 });
  M.put('stackhouse', 15, 24, -4, -0.4, { k: 0.9 });
  M.put('loggia', 24, 37, -8, -0.7, { k: 1 });
  M.put('barrel', 30, 27, 24, -1.0, { k: 0.8 });
  M.put('arcade', 36, 50, -26, -0.6, { k: 0.8, slots: ochre });
  M.draw('iron', 0x202020, g => {
    for (const [a, b, d, t] of [[[-5, WY - 9, 0.3], [7, WY - 11, 0.6], 0.8, 0.025], [[6.5, WY - 10, 0.5], [12, WY - 4, 12], 1.2, 0.03], [[-5, WY + 6, -1], [-21, WY + 6, -8], 1.5, 0.04], [[-10, WY - 8, 24], [14, WY - 7, 30], 2, 0.04]]) g.tube(sag(a, b, d, 10), t, { seg: 4 });
  });
  M.out();
  return M;
}

export async function build(P) {
  const { D, r } = P, g = P.geo();
  const big = [512, 1024, 2048, 2048, 2048][D.lv];
  const set = (n, max) => Promise.all([map(D, n + '_c', { max }), D.min ? null : map(D, n + '_n', { srgb: false, max }), D.min ? null : map(D, n + '_m', { srgb: false, max: max / 2 })]);
  const lamps = [];
  for (let i = 0; i < 10; i++) lamps.push({ x: (i % 2 ? 1 : -1) * 7, y: 5, z: 40 - i * 14, color: 0xffb060, k: 1.2, pool: 10 });
  const [H, , up, low, signT] = await Promise.all([
    pieces('hotel', D.lo), neighbours(P), set('front', big), set('below', Math.min(big, 1024)), map(D, 'sign', { max: 1280 }),
    quarter(P, layout(D), { seed: 12, eye: [0, 40, 60], ground: 0, lamps, gain: { window: 0.7, shop: 0.4, sign: 0.3, glow: 0.5, street: 0.8, fill: 0.45, flood: 0.6 },
      skyline: { center: [0, 0], inner: 160, outer: 1000, hole: [-160, -260, 160, 100], arc: [2.0, 4.28], density: 0.5, height: 1, fog: 1.3, fogK: 0.8, amb: 0.5, glow: 0.6, low: [0.012, 0.009, 0.004] } }),
  ]);
  const { sign: SG, signSize: [sw, sh], sink } = H.meta;
  const shadows = D.R.q.shadows > 0;

  // ---- the painted front
  for (const [slot, [c, n, m], [x0, y0, x1, y1]] of [['front', up, UPPER], ['below', low, LOWER]]) {
    const a = H.B.arrays('tower/' + slot), uv = new Float32Array(a.n * 2);
    for (let i = 0; i < a.n; i++) { uv[i * 2] = (a.pos[i * 3] + a.pos[i * 3 + 2] * Math.sign(a.pos[i * 3]) * 0.1 - x0) / (x1 - x0); uv[i * 2 + 1] = (a.pos[i * 3 + 1] - y0) / (y1 - y0); }
    const mat = pbr(D, { c, n, m, roughness: 0.85, pom: slot === 'front' ? 0.03 : 0, finish: { kind: 'plaster', grime: 0, wear: 0, wet: 0 } });
    const me = P.mesh(geometry({ ...a, uv }), mat, { at: [0, WY, 0] }); me.receiveShadow = shadows; me.name = 'act6:' + slot;
  }
  D.def('ochre6', 'plaster', { grime: 0.5, bump: 1.2, scale: 1.5 }, 0x9a7a2c);
  const slots = { wall: 'ochre6*0.85', trim: 'ochre6*0.95', iron: 'paint#24221e', dark: 'paint#0a0a0a', case: 'paint#3a3424' };
  g.at(0, WY, 0, () => H.stamp(g, 'tower', slots, { dark: 0.5 }));

  // ---- the sign
  const S = [SG[0], WY + SG[1], SG[2]];
  g.at(...S, () => H.stamp(g, 'sign', slots));
  const sm = new THREE.MeshBasicMaterial({ map: signT }); D.end(() => sm.dispose());
  P.mesh(new THREE.PlaneGeometry(sw, sh), sm, { at: [S[0], S[1] - sh / 2, S[2] + 0.26] });

  P.out(g);

  // ---- what is seen through the round window
  const wz = -sink - 0.12;
  const wu = { uK: U(1), tN: U(noise(D)), uC: U(v3(P.w([0, WY, wz]))), uClock: D.clock };
  P.mesh(new THREE.CircleGeometry(WR, 48), shader(D, {
    uniforms: wu,
    vertexShader: 'varying vec3 vW; varying vec2 vQ; void main(){ vQ = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uK, uClock; uniform vec3 uC; uniform sampler2D tN; varying vec3 vW; varying vec2 vQ;
      void main(){ vec3 d = normalize(vW - cameraPosition); vec3 o = vW - uC;
        vec2 q = vQ / ${WR.toFixed(2)}; float rr = length(q);
        // domed glass bends the view
        vec3 n = normalize(vec3(q * 0.8, sqrt(max(1.0 - rr * rr * 0.64, 0.05))));
        d = normalize(refract(d, n, 0.8));
        // a small tiled room behind it
        vec3 lo = vec3(-1.0, -1.1, -2.4), hi = vec3(1.0, 1.0, 0.0);
        vec3 tt = (mix(lo, hi, step(0.0, d)) - o) / (d + 1e-5); float t = min(min(tt.x, tt.y), tt.z); vec3 p = o + d * t;
        vec2 f = t == tt.x ? p.zy : t == tt.y ? p.xz : p.xy;
        vec2 c = abs(fract(f / 0.15) - 0.5); float tile = step(p.y, 0.1); float grout = smoothstep(0.42, 0.5, max(c.x, c.y)) * tile;
        vec3 lampP = vec3(0.1 + sin(uClock * 1.3) * 0.06, 0.6, -1.5);
        float l = 1.0 / (1.0 + dot(p - lampP, p - lampP) * 2.2);
        vec3 wall = mix(vec3(0.42, 0.5, 0.36), vec3(0.75, 0.82, 0.66), tile) * (1.0 - grout * 0.3);
        wall *= 1.0 - 0.6 * smoothstep(0.04, 0.0, abs(p.y - 0.1));
        vec3 col = wall * vec3(0.85, 0.95, 0.7) * l * 0.9;
        // a doorway and a shelf on the far wall
        if (t == tt.z) {
          col *= 1.0 - 0.7 * step(abs(p.x + 0.5), 0.3) * step(p.y, 0.45);
          col *= 1.0 - 0.6 * step(abs(p.x - 0.45), 0.22) * step(abs(p.y - 0.3), 0.22);
        }
        // the rim of a bath across the bottom
        float tb = (-1.2 - o.z) / d.z; vec3 pb = o + d * tb;
        col = mix(col, vec3(0.5, 0.55, 0.45) * (0.25 + 0.5 * smoothstep(-0.75, -0.55, pb.y)), step(pb.y, -0.55) * step(tb, t));
        vec3 tl = lampP - o; float along = dot(tl, d); float miss = length(tl - d * along);
        col += vec3(1.0, 0.95, 0.75) * (smoothstep(0.08, 0.05, miss) * 3.0 + exp(-miss * 6.0) * 0.25) * step(along, t);
        float grime = texture2D(tN, q * 0.6).r;
        col = mix(col, vec3(0.1, 0.13, 0.09), 0.15 + grime * 0.25);
        col *= 1.0 - smoothstep(0.55, 1.0, rr) * 0.8;
        col += vec3(0.8, 0.9, 0.85) * (0.5 * smoothstep(0.16, 0.04, length((q - vec2(0.3, 0.42)) * vec2(1.0, 1.6))) + 0.08 * smoothstep(0.6, 0.95, rr) * max(dot(normalize(q + 1e-4), vec2(-0.6, 0.8)), 0.0));
        gl_FragColor = vec4(col * uK, 1.0); OUT; }`,
  }), { at: [0, WY, wz] });
  const halo = glows(P, [[0, WY, 0.1, 1.6, lit(0xd8e0b0, 0.08)]], { fog: 0.004 });
  const signGlow = glows(P, [0, 1, 2, 3, 4].map(i => [S[0], S[1] - (i + 0.5) * sh / 5, S[2] + 0.6, 2, lit(0xc0d8e8, 0.035)]), { fog: 0.004 });

  const far = [];
  for (let i = 0; i < 60; i++) far.push([r.range(-160, 160), r.range(3, 18), r.range(-280, -90), r.range(1, 1.8), lit(r() < 0.85 ? 0xffb060 : 0xd0e0ff, 0.5)]);
  glows(P, far, { fog: 0.006 });

  P.light([14, WY + 14, 22], { target: [0, WY + 3, 0], color: 0xffd090, intensity: 190, range: 60, angle: 0.6, penumbra: 1, haze: 0, cast: false });
  const neon = P.light([S[0] + 0.8, S[1] - sh / 2, 2.5], { color: 0xc0d4e0, intensity: 16, range: 12, cast: false, haze: 0.1 });
  P.light([0, WY, 0.8], { color: 0xd0d8a0, intensity: 0.6, range: 4, haze: 0, cast: false });

  const V = new Vapour(P, { amb: [0.008, 0.009, 0.008], sky: { dir: [0.55, 0.6, 0.6], color: [0.05, 0.045, 0.035] }, near: 0.8, fog: 0.006, fogCol: FOG });
  V.lamp([0, 6, -30], [0.2, 0.13, 0.05], 30);
  V.plume([-1.5, WY + 23.5, -6], [6, 14, -2], { n: 12, r0: 0.8, r1: 5, life: 7, alpha: 0.45, spread: 2 });
  V.plume([22, 30, 20], [3, 12, 0], { n: 10, r0: 0.8, r1: 4, life: 6, alpha: 0.25, spread: 2, kind: 'wisp' });
  V.plume([-9, 5, -14], [2, 22, 0], { n: 12, r0: 1.5, r1: 6, life: 8, alpha: 0.4, spread: 2 });
  V.bank([0, 10, -70], [80, 10, 80], 14, { n: 12, alpha: 0.3, kind: 'wisp', stretch: 1.6 });
  V.build();

  P.tick((t, u) => {
    const f = flicker(t * T.signFlickerHz / 2.5, 3, T.signFlickerDepth);
    neon.k(f); signGlow.uGain.value = f; sm.color.setScalar((D.min ? 1 : 1.3) * f);
    const k = u / T.hotelSec;
    halo.uGain.value = 1 - Math.min(1, Math.max(0, (k - 0.7) / 0.2));
    wu.uK.value = lerp(2.6, 1.1, k);
  });
}
