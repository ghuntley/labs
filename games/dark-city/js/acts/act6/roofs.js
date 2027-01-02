// Down through cloud between dark towers and under the elevated railway as a train goes over.
import { smooth } from '../../core/util.js';
import { H, arc } from '../act3/geo.js';
import { cable } from '../act3/parts.js';
import { L, trainX } from './reel.js';
import { T } from './tuning.js';
import { glows, lit, backdrop, quarter, blocks, furn } from './kit.js';
import { Vapour, deck } from './air.js';
import { kit } from './models.js';
import { veilOver } from './sky.js';

const FOG = [0.014, 0.024, 0.022];
export const look = ['midnight', {
  sky: 'none', fog: 0.011, fogH: 0.004, fogCol: FOG, fogMax: 0.9, sunDir: [0.5, 0.6, -0.6], sunCol: [0.55, 0.8, 0.78], sunI: 0.22,
  amb: [0.014, 0.024, 0.024], gnd: [0.008, 0.01, 0.008], envI: 0.04, haze: 0.5, vol: 0.5, wet: 0.3, exp: 1.3, bloom: 0.18,
  shadow: [0.85, 1.08, 1.06], mid: [0.92, 1.1, 1.0], high: [0.98, 1.06, 0.98], olive: 0.4, lampCast: 0.5, vig: 1, sat: 0.9, con: 1.18,
}];
export const shadowRange = 40;
const IRON = 'paint#1c2022';
const { railY: Y, railZ: Z } = L;

const FAR = -84;
function layout(D) {
  const B = blocks(61), dark = { col: 0x34343a, trim: 0x40403e, grime: 1.3, ghost: false };
  // left: an ornate house below a tall slab
  B.side(-1, 7, 0, 16, 16, 43, 'gothic', { near: 0, crown: 'gable', lit: 0.08, seed: 31, arch: { ...dark, tiers: 'none', quoins: true } });
  B.side(-1, 12, -1, 22, 16, 58, 'office', { near: 1, crown: 'none', lit: 0.03, seed: 32, arch: { ...dark, col: 0x2e3034, tiers: 'none' } });
  // right: a tall slab with a pale edge and a temple on its shoulder
  B.side(1, 7.5, 2, 18, 16, 50, 'mansion', { near: 0, crown: 'none', lit: 0.06, seed: 33, arch: { ...dark, col: 0x44443e, surf: 'ashlar' } });
  B.side(1, 14, -1, 20, 16, 72, 'deco', { near: 1, crown: 'deco', lit: 0.05, seed: 34, arch: { ...dark, col: 0x56585a, tiers: 'none' } });
  // the tower that closes the view
  B.add({ x: 1, z: FAR, w: 15, d: 15, h: 64, style: 'office', crown: 'none', near: 1, lit: 0.06, seed: 35, flood: 0.7, floodC: [1, 0.82, 0.55], floodReach: 40, arch: { col: 0x7a6c52, tiers: 'none', surf: 'brickBuff' } });
  // beyond the line
  B.side(-1, 9, -32, -16, 16, 28, 'warehouse', { near: 1, crown: 'none', lit: 0.05, seed: 36, arch: { ...dark, escape: true } });
  B.side(1, 10, -34, -16, 16, 40, 'tenement', { near: 1, crown: 'tank', lit: 0.06, seed: 37, arch: { ...dark, escape: true } });
  B.side(-1, 13, -58, -38, 18, 40, 'office', { near: 1, crown: 'none', lit: 0.06, seed: 38, arch: { col: 0x55544c, tiers: 'none' } });
  B.side(1, 14, -60, -40, 18, 32, 'victorian', { near: 2, crown: 'mansard', lit: 0.08, seed: 39 });
  B.keep(0, Z, 600, 16); B.keep(0, -60, 30, 160); B.keep(0, 40, 40, 40); B.keep(0, -160, 90, 140);
  B.fill([10, 16, 26, 36, 40][D.lv], [-150, -240, 150, 10], (x, z, r) => (Math.abs(x) > 40 + (30 - z) * 0.8 ? 0 : r.range(26, 50) + (r() < 0.25 ? r.range(15, 40) : 0)), { lit: [0.03, 0.12] });
  return B.list;
}

export async function build(P) {
  const { D, r } = P, g = P.geo();
  backdrop(P, FOG, [0.007, 0.012, 0.012], { glow: [0.004, 0.006, 0.005] });

  const lamps = [];
  for (let i = 0; i < 8; i++) lamps.push({ x: (i % 2 ? 1 : -1) * 6, y: 5, z: -20 - i * 11, color: 0xffb060, k: 1.2, pool: 10 });
  const train = P.group([0, Y + 0.15, Z + 1.6]);
  const cars = [3, 4, 5, 5, 5][D.lv];
  const [K, , ...rolling] = await Promise.all([
    kit(D, 'works'),
    quarter(P, layout(D), { seed: 6, eye: [0, 40, 16], ground: 0, lamps, gain: { window: 0.6, shop: 0.3, sign: 0.3, glow: 0.4, street: 0.6, fill: 0.45, flood: 0.6 },
      skyline: { center: [0, 0], inner: 150, outer: 900, hole: [-150, -240, 150, 60], arc: [1.9, 4.4], density: 0.4, height: 0.9, fog: 2.5, fogK: 0.8, amb: 0.4, glow: 0.3, low: [0.006, 0.006, 0.004], landmarks: false, shape: (x, z, h) => (Math.abs(x) < 60 ? Math.min(h, 30) : h) } }),
    ...Array.from({ length: cars }, (_, i) => furn(P, 'train', [-8 - i * 16.8, 0, 0], H, { vehicle: true, parent: train, color: 0x1e2424, color2: 0x4a4434, seed: 3 + i, beam: false, lights: i ? 0 : 1, cabin: 0.2, text: ' ', lod: D.lo || i > 1 ? 1 : 0 })),
    ...(D.min ? [] : [
      furn(P, 'waterTower', [-16, 28, -21], 0.4, { s: 1.3, shadow: false }),
      furn(P, 'billboard', [-15, 28, -28], 0.5, { ad: false, shadow: false }),
    ]),
  ]);
  const W = K({ iron: IRON, wood: 'paint#1e1a16', steel: 'paint#4a4e50', stone: 'slab#4a4a46', roof: 'paint#2a3232', '*': IRON });

  // the curved shoulder of the left slab and the temple on the right
  g.m('slab#2c2e30');
  g.ext([[-28, 57.5], [-12, 57.5], ...arc(-28, 57.5, 16, 0, H, g.n(14, 6), 15).slice(1)], 0, 21, { crease: 0.6 });
  if (!D.min) for (let i = 0; i < 6; i++) g.tube(arc(-28, 57.5, 16.15, 0, H, 12, 15.15).map(([a, b]) => [a, b, 1 + i * 3.8]), 0.3, { seg: 5 });
  W.put(g, 'cupola', 11.5, 50, 7, 0.3);
  // the finial of the far tower
  g.m('slab#5a5040'); g.cb(1, 63.5, FAR, 4.4, 7, 4.4, { bev: 0 }); g.cb(1, 70, FAR, 2.4, 4, 2.4, { bev: 0 }); g.cyl(1, 74, FAR, 0.9, 5, { r2: 0.1, seg: 6 });

  // the railway
  const reach = D.lo ? 3 : 5;
  for (let i = -reach; i < reach; i++) W.put(g, 'span', i * 14 - 7, 0, Z);
  for (let i = -reach; i <= reach; i++) W.put(g, 'bent', i * 14 - 7, 0, Z);
  // a second, lower crossing far down the street
  for (let i = -2; i < 2; i++) W.put(g, 'span', i * 14, -9, -64, { s: [1, 1, 0.8] });

  // heavy framing either side of the way under the line
  for (const s of [-1, 1]) {
    for (const z of [-12, -20]) W.span(g, 'post', [s * 4.6, 0, z], [s * 4.6, 16, z], 6, 1.6);
    W.span(g, 'post', [s * 4.6, 14.6, -10], [s * 4.6, 14.6, -21], 6, 1.4);
    W.span(g, 'post', [s * 4.6, 5, -12], [s * 4.6, 14.4, -20], 6, 1);
    W.span(g, 'post', [s * 4.6, 14.4, -12], [s * 4.6, 5, -20], 6, 1);
    W.span(g, 'post', [s * 4.6, 6, -12], [s * 9, 6, -16], 6, 1);
  }
  W.span(g, 'post', [-5, 15.2, -12], [5, 15.2, -12], 6, 1.5);
  W.span(g, 'post', [-5, 15.2, -20], [5, 15.2, -20], 6, 1.5);
  // stays crossing the gap
  g.m(IRON);
  g.rod([-4.6, 15, -14.5], [4.6, 8.5, -14.5], 0.09, { seg: 6 });
  g.rod([-4.6, 4, -18], [4.6, 10.5, -18], 0.12, { seg: 6 });
  g.rod([-4.6, 4.6, -18.3], [4.6, 11.1, -18.3], 0.08, { seg: 6 });
  W.put(g, 'stack', -3.6, 2, -11, { s: 0.8 });
  W.put(g, 'stack', 18, 50, 14, { s: 1.2 });
  // cables slung across the street
  g.m(IRON);
  for (const [a, b, d, t] of [[[-7, 34, 8], [7.5, 30, 6], 1.2, 0.04], [[-7, 27, 3], [7.5, 31, 5], 1.6, 0.04], [[-7, 38, 2], [7.5, 24, 3], 0.6, 0.03], [[-9, 28, -22], [9.5, 25, -26], 1.5, 0.06], [[-9, 20, -30], [9.5, 22, -28], 1.2, 0.06]]) cable(g, a, b, d, t);
  P.out(g, { shadow: false });

  // ---- light
  P.light([0, 5, -34], { color: 0xffb060, intensity: 100, range: 36, haze: 0.15 });
  P.light([2, 24, -30], { color: 0x90b8b8, intensity: 160, range: 45, cast: false, haze: 0.15, lv: 1 });
  P.light([-1, 9, -8], { color: 0xd8b080, intensity: 10, range: 10, haze: 0, lv: 1 });
  const far = [];
  for (let i = 0; i < 7; i++) far.push([(i % 2 ? 1 : -1) * 7, 5, -22 - i * 8, 1.2, lit(0xffb060, 0.35)]);
  for (let x = -9; x <= 9; x += 3) far.push([x, 9.5, -61, 0.8, lit(0xffc080, 0.4)]);
  for (let i = 0; i < 40; i++) far.push([r.range(-120, 120), r.range(4, 30), r.range(-240, -80), r.range(1, 2.2), lit(r() < 0.8 ? 0xffb060 : 0xc0d0c0, 0.5)]);
  glows(P, far, { fog: 0.012 });

  // ---- cloud and steam
  const cloud = deck(P, { y0: 74, y1: 96, scale: 0.012, cover: 0.62, top: [0.034, 0.048, 0.042], bottom: [0.014, 0.022, 0.019], far: 220, density: 0.12 });
  const V = new Vapour(P, { amb: [0.008, 0.012, 0.012], sky: { dir: [0.4, 0.7, -0.5], color: [0.03, 0.045, 0.043] }, near: 0.7, fog: 0.009, fogCol: FOG });
  V.lamp([0, 6, -34], [0.16, 0.1, 0.04], 24);
  V.lamp([2, 22, -30], [0.08, 0.12, 0.12], 30);
  const head = V.lamp([0, Y + 2, Z + 4], [0.2, 0.16, 0.1], 16);
  V.bank([0, 76, 0], [80, 10, 60], 14, { n: 26, alpha: 0.55 });
  V.bank([0, 64, -30], [60, 10, 60], 11, { n: 8, alpha: 0.22, kind: 'wisp', stretch: 1.6 });
  V.bank([0, 12, -60], [40, 14, 50], 10, { n: 10, alpha: 0.25, kind: 'wisp', stretch: 1.5 });
  V.plume([18, 58.4, 14], [-5, 14, -3], { n: 14, r0: 0.8, r1: 5, life: 6, alpha: 0.5, spread: 2 });
  V.plume([-3.6, 7.6, -11], [1.2, 6, 0], { n: 16, r0: 0.35, r1: 2.2, life: 4, alpha: 0.45, spread: 0.8 });
  V.plume([5, 0, -26], [-1, 16, 0], { n: 14, r0: 1, r1: 5, life: 6, alpha: 0.4, spread: 2 });
  V.plume([-5, 2, -40], [2, 18, 0], { n: 12, r0: 1, r1: 6, life: 7, alpha: 0.4, spread: 2 });
  const vap = V.build();
  const veil = veilOver(P);

  P.tick((t, u, s, dt) => {
    const x = trainX(t);
    train.position.x = x;
    train.visible = x > -120;
    for (const c of rolling) if (c && c.userData.update) c.userData.update(dt || 0, { speed: T.trainMps });
    head.pos = [x - 20, Y + 2.5, Z + 5]; vap.sync();
    veil(1 - smooth(u / 1.3));
    cloud.uK.value = 1 - smooth((u - 1.2) / 1.5); cloud.mesh.visible = cloud.uK.value > 0;
  });
}
