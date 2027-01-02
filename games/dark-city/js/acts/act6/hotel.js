// The hotel: a narrow ochre tower shedding its render, with one round window lit.
import * as THREE from '../../vendor/three.js';
import { lerp } from '../act3/geo.js';
import { flicker } from '../act3/kit.js';
import { cable } from '../act3/parts.js';
import { L } from './reel.js';
import { T } from './tuning.js';
import { shader, noise, U, v3, glows, lit, backdrop, quarter, blocks, furn } from './kit.js';
import { Vapour } from './air.js';
import { pieces, kit, map, pbr, geometry } from './models.js';

const FOG = [0.02, 0.025, 0.024];
export const look = ['rooftop', {
  sky: 'none', fog: 0.0065, fogH: 0.004, fogCol: FOG, fogMax: 0.95, sunDir: [0.55, 0.6, 0.6], sunCol: [1.0, 0.88, 0.62], sunI: 0.5,
  amb: [0.03, 0.036, 0.034], gnd: [0.025, 0.02, 0.012], envI: 0.08, haze: 0.4, vol: 0.3, wet: 0.1, exp: 1.2, bloom: 0.16,
  shadow: [0.9, 1.05, 1.02], mid: [1.04, 1.06, 0.82], high: [1.05, 1.03, 0.88], olive: 0.6, lampCast: 0.3, vig: 0.9, sat: 1.0, con: 1.18,
}];
export const shadowRange = 60;

const WY = L.winY, WR = L.winR;
// stretches of the front each map covers, from the middle of the window (tests/dark-city/act6/common.py)
const UPPER = [-5, -2.5, 5, 17.5], LOWER = [-5, -23.5, 5, -3.5];
const IRON = 'paint#1c1e1e';

function layout(D) {
  const B = blocks(124), ochre = { col: 0x8a7038, trim: 0x6a5a38, grime: 1.3, ghost: false }, dark = { col: 0x3a3a38, trim: 0x44443e, grime: 1.3, ghost: false };
  B.keep(0, -6, 16, 14);
  // left: a dark mansarded house close by, an ochre block behind it, a tall one beyond
  B.side(-1, 12, 30, 50, 18, 31, 'victorian', { near: 0, crown: 'mansard', lit: 0.06, seed: 51, arch: { ...dark, roofC: 0x2c3234 } });
  B.side(-1, 10, 10, 27, 16, 26, 'office', { near: 0, crown: 'clutter', lit: 0.08, seed: 52, arch: { ...dark, col: 0x4e4636, tiers: 'none' } });
  B.side(-1, 13, -14, 5, 16, 30, 'tenement', { near: 1, crown: 'none', lit: 0.1, seed: 53, arch: { ...ochre, surf: 'stucco' } });
  B.side(-1, 22, -44, -22, 20, 52, 'deco', { near: 1, crown: 'deco', lit: 0.1, seed: 54, arch: { ...ochre, col: 0x7a6a48 } });
  // right
  B.side(1, 13, 34, 54, 18, 32, 'gothic', { near: 0, crown: 'pinnacles', lit: 0.05, seed: 55, arch: { ...dark, tiers: 'none' } });
  B.side(1, 11.5, 12, 30, 16, 23, 'warehouse', { near: 0, crown: 'none', lit: 0.06, seed: 56, arch: { ...ochre, col: 0x80683a, surf: 'stucco' } });
  B.side(1, 17, -16, 6, 18, 36, 'mansion', { near: 1, crown: 'mansard', lit: 0.1, seed: 57, arch: { ...dark, col: 0x544e42, roofC: 0x30383a } });
  B.side(1, 26, -50, -26, 20, 46, 'hotel', { near: 1, crown: 'cupola', lit: 0.12, seed: 58, arch: { ...ochre } });
  B.add({ x: -60, z: -230, w: 28, d: 28, h: 130, style: 'deco', crown: 'spire', near: 2, solid: false, lit: 0.15, flood: 0.8, floodC: [1, 0.8, 0.5], seed: 59 });
  B.add({ x: 70, z: -260, w: 30, d: 30, h: 110, style: 'gothic', crown: 'gothic', near: 2, solid: false, lit: 0.15, flood: 0.6, floodC: [1, 0.8, 0.5], seed: 60 });
  B.keep(0, 40, 22, 100); B.keep(0, -40, 30, 60);
  B.fill([12, 20, 34, 44, 50][D.lv], [-160, -260, 160, 40], (x, z, r) => (Math.abs(x) > 30 + (90 - z) * 0.6 ? 0 : r.range(14, 32) + (r() < 0.3 ? r.range(15, 60) * Math.min(1, Math.max(0, (-z - 60) / 150)) : 0)),
    { lit: [0.06, 0.22], col: [0x6a5a38, 0x4a4438, 0x3a3c3c, 0x5a4a30, 0x44403a], flood: 0.15, floodC: [1, 0.8, 0.5] });
  return B.list;
}

export async function build(P) {
  const { D, r } = P, g = P.geo();
  backdrop(P, FOG, [0.006, 0.009, 0.011], { glow: [0.012, 0.01, 0.005] });
  const big = [512, 1024, 2048, 2048, 2048][D.lv];
  const set = (n, max) => Promise.all([map(D, n + '_c', { max }), D.min ? null : map(D, n + '_n', { srgb: false, max }), D.min ? null : map(D, n + '_m', { srgb: false, max: max / 2 })]);
  const lamps = [];
  for (let i = 0; i < 10; i++) lamps.push({ x: (i % 2 ? 1 : -1) * 7, y: 5, z: 40 - i * 14, color: 0xffb060, k: 1.2, pool: 10 });
  const [H, K, up, low, signT] = await Promise.all([
    pieces('hotel', D.lo), kit(D, 'works'), set('front', big), set('below', Math.min(big, 1024)), map(D, 'sign', { max: 1280 }),
    quarter(P, layout(D), { seed: 12, eye: [0, 40, 60], ground: 0, lamps, gain: { window: 0.8, shop: 0.5, sign: 0.4, glow: 0.6, street: 1, fill: 0.7, flood: 0.7 },
      skyline: { center: [0, 0], inner: 160, outer: 1000, hole: [-160, -260, 160, 100], arc: [2.0, 4.28], density: 0.5, height: 1, fog: 1.3, fogK: 0.8, amb: 0.5, glow: 0.6, low: [0.012, 0.009, 0.004] } }),
    ...(D.min ? [] : [furn(P, 'waterTower', [19, 23, 20], 0.6, { s: 1.2 }), furn(P, 'billboard', [-20, 30, -4], 0.5, { ad: false })]),
  ]);
  const { sign: SG, signSize: [sw, sh], sink } = H.meta;
  const shadows = D.R.q.shadows > 0;

  // ---- the painted front
  for (const [slot, [c, n, m], [x0, y0, x1, y1]] of [['front', up, UPPER], ['below', low, LOWER]]) {
    const a = H.B.arrays('tower/' + slot), uv = new Float32Array(a.n * 2);
    for (let i = 0; i < a.n; i++) { uv[i * 2] = (a.pos[i * 3] + a.pos[i * 3 + 2] * Math.sign(a.pos[i * 3]) * 0.1 - x0) / (x1 - x0); uv[i * 2 + 1] = (a.pos[i * 3 + 1] - y0) / (y1 - y0); }
    const mat = pbr(D, { c, n, m, roughness: 0.85, pom: slot === 'front' ? 0.05 : 0, finish: { kind: 'plaster', grime: 0.3, wear: 0, wet: 0 } });
    const me = P.mesh(geometry({ ...a, uv }), mat, { at: [0, WY, 0] }); me.receiveShadow = shadows; me.name = 'act6:' + slot;
  }
  D.def('ochre6', 'plaster', { grime: 1.2, bump: 1.3, scale: 1.5 }, 0x9a7a2c);
  const slots = { wall: 'ochre6*0.85', trim: 'ochre6*0.95', iron: 'paint#24221e', dark: 'paint#0a0a0a', case: 'paint#1c262e' };
  g.at(0, WY, 0, () => H.stamp(g, 'tower', slots, { dark: 0.5 }));

  // ---- the sign
  const S = [SG[0], WY + SG[1], SG[2]];
  g.at(...S, () => H.stamp(g, 'sign', slots));
  const sm = new THREE.MeshBasicMaterial({ map: signT }); D.end(() => sm.dispose());
  P.mesh(new THREE.PlaneGeometry(sw, sh), sm, { at: [S[0], S[1] - sh / 2, S[2] + 0.26] });

  // ---- ironwork on the neighbouring roofs
  const W = K({ iron: IRON, steel: 'paint#3a3e40', stone: 'slab#4a4844', roof: 'paint#2a3232', '*': IRON });
  for (let i = 0; i < 3; i++) W.put(g, 'lattice', -26, 30 + i * 8, -8, { s: [4 - i, 1, 4 - i] });
  W.put(g, 'stack', 15, 23, 15, { s: 1.3 });
  g.m(IRON);
  cable(g, [-5, WY - 9, 0.3], [7, WY - 11, 0.6], 0.8, 0.025); cable(g, [7, WY - 10, 0.5], [12, WY - 7, 14], 1.5, 0.03); cable(g, [-5, WY + 6, -1], [-13, WY, 2], 1.2, 0.03);
  cable(g, [-9.5, WY - 8, 20], [11, WY - 9, 24], 2, 0.04);
  P.out(g);

  // ---- what is seen through the round window
  const wz = -sink - 0.12;
  const wu = { uK: U(1), tN: U(noise(D)), uC: U(v3(P.w([0, WY, wz]))), uClock: D.clock };
  P.mesh(new THREE.CircleGeometry(WR, 48), shader(D, {
    uniforms: wu,
    vertexShader: 'varying vec3 vW; varying vec2 vQ; void main(){ vQ = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uK, uClock; uniform vec3 uC; uniform sampler2D tN; varying vec3 vW; varying vec2 vQ;
      void main(){ vec3 d = normalize(vW - cameraPosition); vec3 o = vW - uC;
        // a small tiled room behind the glass
        vec3 lo = vec3(-1.6, -1.5, -3.2), hi = vec3(1.6, 1.4, 0.0);
        vec3 tt = (mix(lo, hi, step(0.0, d)) - o) / (d + 1e-5); float t = min(min(tt.x, tt.y), tt.z); vec3 p = o + d * t;
        vec2 f = t == tt.x ? p.zy : t == tt.y ? p.xz : p.xy;
        vec2 c = abs(fract(f / 0.16) - 0.5); float grout = smoothstep(0.44, 0.5, max(c.x, c.y)) * step(p.y, 0.3);
        vec3 lampP = vec3(0.4 + sin(uClock * 1.3) * 0.08, 0.7, -1.8);
        float l = 1.0 / (1.0 + dot(p - lampP, p - lampP) * 1.6);
        vec3 wall = mix(vec3(0.5, 0.6, 0.45), vec3(0.7, 0.78, 0.62), step(p.y, 0.3)) * (1.0 - grout * 0.4);
        vec3 col = wall * vec3(0.9, 0.95, 0.6) * l * 0.7;
        vec3 tl = lampP - o; float along = dot(tl, d); float miss = length(tl - d * along);
        col += vec3(1.0, 0.9, 0.65) * (smoothstep(0.09, 0.05, miss) * 3.0 + exp(-miss * 5.0) * 0.3) * step(along, t);
        // domed, grimy glass
        vec2 q = vQ / ${WR.toFixed(2)}; float rr = length(q);
        float grime = texture2D(tN, q * 0.6).r;
        col = mix(col, vec3(0.16, 0.2, 0.13), 0.3 + grime * 0.3);
        col *= 1.0 - smoothstep(0.5, 1.0, rr) * 0.75;
        col += vec3(0.5, 0.6, 0.6) * 0.1 * smoothstep(0.3, 0.0, length(q - vec2(-0.35, 0.4)));
        gl_FragColor = vec4(col * uK, 1.0); OUT; }`,
  }), { at: [0, WY, wz] });
  const halo = glows(P, [[0, WY, 0.1, 1.6, lit(0xd8e0b0, 0.08)]], { fog: 0.004 });
  const signGlow = glows(P, [0, 1, 2, 3, 4].map(i => [S[0], S[1] - (i + 0.5) * sh / 5, S[2] + 0.6, 2, lit(0xa8d0ff, 0.05)]), { fog: 0.004 });

  const far = [];
  for (let i = 0; i < 80; i++) far.push([r.range(-180, 180), r.range(3, 25), r.range(-280, -30), r.range(1, 2.2), lit(r() < 0.85 ? 0xffb060 : 0xd0e0ff, 0.5)]);
  glows(P, far, { fog: 0.006 });

  P.light([14, WY + 14, 22], { target: [0, WY + 3, 0], color: 0xffd090, intensity: 150, range: 60, angle: 0.5, penumbra: 1, haze: 0, cast: false });
  const neon = P.light([S[0] + 0.8, S[1] - sh / 2, 2.5], { color: 0xa8d0ff, intensity: 30, range: 14, cast: false, haze: 0.2 });
  P.light([0, WY, 0.8], { color: 0xd0d8a0, intensity: 0.6, range: 4, haze: 0, cast: false });

  const V = new Vapour(P, { amb: [0.008, 0.009, 0.008], sky: { dir: [0.55, 0.6, 0.6], color: [0.05, 0.045, 0.035] }, near: 0.8, fog: 0.006, fogCol: FOG });
  V.lamp([0, 6, -30], [0.2, 0.13, 0.05], 30);
  V.plume([-1.5, WY + 23.5, -6], [6, 14, -2], { n: 12, r0: 0.8, r1: 5, life: 7, alpha: 0.45, spread: 2 });
  V.plume([15, 32, 15], [3, 12, 0], { n: 12, r0: 0.8, r1: 4, life: 6, alpha: 0.4, spread: 2 });
  V.plume([-9, 5, -14], [2, 22, 0], { n: 12, r0: 1.5, r1: 6, life: 8, alpha: 0.4, spread: 2 });
  V.bank([0, 10, -70], [80, 10, 80], 14, { n: 12, alpha: 0.3, kind: 'wisp', stretch: 1.6 });
  V.build();

  P.tick((t, u) => {
    const f = flicker(t * T.signFlickerHz / 2.5, 3, T.signFlickerDepth);
    neon.k(f); signGlow.uGain.value = f; sm.color.setScalar((D.min ? 1 : 1.8) * f);
    const k = u / T.hotelSec;
    halo.uGain.value = 1 - Math.min(1, Math.max(0, (k - 0.7) / 0.2));
    wu.uK.value = lerp(1.8, 1, k);
  });
}
