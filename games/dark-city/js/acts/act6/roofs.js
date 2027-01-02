// Down through cloud between dark towers and under the elevated railway as a train goes over.
import { smooth } from '../../core/util.js';
import { sag } from '../act3/geo.js';
import { L, SHOT, trainX } from './reel.js';
import { T } from './tuning.js';
import { glows, lit } from './kit.js';
import { Vapour } from './air.js';
import { kit } from './models.js';
import { masses, haze, sky } from './masses.js';
import { veilOver } from './sky.js';

const FOG = [0.013, 0.023, 0.021];
export const look = ['midnight', {
  sky: 'none', fog: 0.011, fogH: 0.004, fogCol: FOG, fogMax: 0.9, sunDir: [0.5, 0.6, -0.6], sunCol: [0.55, 0.8, 0.78], sunI: 0.2,
  amb: [0.014, 0.024, 0.024], gnd: [0.008, 0.01, 0.008], envI: 0.04, haze: 0.3, vol: 0.3, wet: 0.3, exp: 1.3, bloom: 0.16,
  shadow: [0.85, 1.08, 1.06], mid: [0.92, 1.1, 1.0], high: [0.98, 1.06, 0.98], olive: 0.4, lampCast: 0.5, vig: 1, sat: 0.9, con: 1.15,
}];
export const shadowRange = 40;
const { railY: Y, railZ: Z } = L;
const FAR = -80;

export async function build(P) {
  const { D, r } = P;
  const hz = haze({ low: FOG, high: [0.007, 0.012, 0.012], glow: [0.006, 0.009, 0.008], density: 0.012, start: 8, glowY: -0.1 });
  const air = sky(P, hz, { cloud: [0.02, 0.03, 0.026] });
  const [K, M] = await Promise.all([kit(D, 'works'), masses(P, {
    haze: hz, glowK: 0.2,
    key: { dir: [-0.7, 0.45, 0.35], color: [0.025, 0.04, 0.04] }, amb: [0.012, 0.018, 0.018], gnd: [0.008, 0.009, 0.008],
    low: { color: [0.1, 0.07, 0.03], y0: 0, y1: 36 },
    slots: { wall: 0x6a6c6c, trim: 0x7c7e7c, pale: 0xa0aaaa, roof: 0x40484a, dark: 0x101414, glow: 0xffb060, iron: 0x303436, wood: 0x3a3430, '*': 0x303436 },
    lamps: [
      { at: [0, Y + 3, Z + 6], color: [0.12, 0.1, 0.08], range: 14 },          // 0 the train
      { at: [6, 53, -22], color: [0.36, 0.58, 0.62], range: 28 },                // the pale flank
      { at: [-3, 50, 12], color: [0.2, 0.3, 0.33], range: 26 },                // the house
      { at: [-4, 32, 10], color: [0.16, 0.22, 0.24], range: 22 },
      { at: [-10, 4, FAR + 26], color: [0.75, 0.52, 0.22], range: 55 },          // warmth on the far tower
      { at: [-4, 20, -40], color: [0.5, 0.64, 0.62], range: 30 },              // beyond the trestle
    ],
  })]);
  const W = K({}).K;

  // ---- left: the great shoulder, an ornate house before it and an arcade beyond
  M.put('shoulder', -12.5, 55, -18, 0.12, { k: 0.8, fog: 0.35 });
  M.put('house', -14, 49, 4, 0.8, { k: 1, fog: 0.3 });
  M.put('arcade', -24, 40, -46, 1.15, { k: 1, fog: 0.8 });
  // ---- right: the slab with the pale flank and a temple on its shoulder
  M.g.at(16, 60, -10, 0.12, () => {
    M.put('slab', 0, 0, 0, 0, { k: 0.9, fog: 0.35 });
    M.put('temple', 6, 0, -12, 0.3, { k: 0.8, fog: 0.35 });
  });
  // ---- the tower that closes the view
  M.put('monolith', 0, 49, FAR, { ry: 0.35, s: [1.2, 1, 1.2] }, { fog: 0.55, glow: 0.12, slots: { wall: 0x7a7060, trim: 0x847a6a, dark: 0x4a463e } });
  M.put('board', -8, 5.5, -50, 0.45, { fog: 0.8, glow: 0.5 });
  M.put('arcade', 22, 30, -58, -1.2, { fog: 0.9 });
  // shapes lost in the haze
  for (const [x, y, z, s] of [[40, 40, -170, 1.2], [-50, 46, -190, 1.3], [24, 26, -150, 1], [-26, 30, -140, 1], [70, 60, -200, 1.5], [-80, 55, -160, 1.4], [10, 16, -200, 1.4]]) M.put('far', x, y, z, { ry: 0.3, s }, { fog: 1.8 });

  // ---- the railway
  const iron = { k: 0.5, fog: 0.6 };
  const reach = D.lo ? 2 : 3;
  for (let i = -reach; i < reach; i++) M.g.at(i * 14 - 7, 0, Z, () => M.stamp(W, 'span', iron));
  for (let i = -reach; i <= reach; i++) M.g.at(i * 14 - 7, 0, Z, () => M.stamp(W, 'bent', iron));
  // a deep fascia along the near side, black against the haze
  M.draw('iron', 0x262a2c, g => {
    g.box(-50, Y - 2.4, Z + 3.6, 50, Y + 0.6, Z + 3.9, { bev: 0 });
    g.box(-50, Y + 0.5, Z + 3.5, 50, Y + 0.75, Z + 4.1, { bev: 0 });
    g.box(-50, Y - 2.5, Z + 3.5, 50, Y - 2.2, Z + 4.1, { bev: 0 });
    for (let x = -49; x < 50; x += D.lo ? 3.5 : 1.75) g.box(x - 0.08, Y - 2.2, Z + 3.9, x + 0.08, Y + 0.5, Z + 4.02, { bev: 0 });
    g.box(-50, Y - 1.6, Z - 3.6, 50, Y - 1.4, Z + 3.6, { bev: 0 });
  }, { k: 0.4, fog: 0.5 });

  // ---- the way under the line
  const TZ = -22;
  M.put('trestle', 0, -3, TZ, 0, { k: 0.35, fog: 0.3 });
  M.draw('iron', 0x2a2e30, g => {
    g.beam([-5.3, 15.8, TZ + 2.5], [5.3, 8.8, TZ + 2.5], 0.22, 0.32, { bev: 0 });
    g.beam([-5.3, 10.0, TZ - 3], [-1.6, 9.2, TZ - 3], 0.8, 1.1, { bev: 0 });
    g.box(-2.3, 0, TZ - 3.4, -1.4, 9.6, TZ - 2.6, { bev: 0 });
    // a second, lower crossing far down the street
    g.box(-60, 7, -64, 60, 8.2, -61, { bev: 0 });
    for (const x of [-22, -12, -4, 6, 16, 26]) g.box(x - 0.5, 0, -63, x + 0.5, 7, -62, { bev: 0 });
  }, { k: 0.4, fog: 0.4 });
  M.g.at(-3.4, 2, TZ + 3, { s: 0.8 }, () => M.stamp(W, 'stack', { k: 0.8, fog: 0.4, slots: { steel: 0x8a8a80 } }));

  // cables slung across the street
  M.draw('iron', 0x202424, g => {
    for (const [a, b, d, t] of [[[-14, 36, -20], [17, 50, -20], 0.8, 0.06], [[-14, 30, -19], [17, 33, -19], 0.6, 0.08], [[-14, 26, -24], [16, 42, -26], 1.0, 0.05], [[-20, 16, -44], [24, 20, -54], 1.2, 0.08], [[-20, 12, -42], [24, 13, -52], 1.0, 0.08]]) g.tube(sag(a, b, d, 8), t, { seg: 4 });
  }, { k: 0.5 });
  M.draw('wall', 0x202020, g => g.floor(-300, -400, 300, 100, 0), { k: 0.5, fog: 3 });
  // low blocks far down the street, a few windows lit
  const far = [];
  for (let c = 0; c < 8; c++) {
    const cx = 12 + c * 9 + r.range(-3, 3), cz = -110 - (c % 3) * 18, h = r.range(12, 24);
    M.draw('wall', 0x505454, g => g.cb(cx, 0, cz, 12, h, 12, { bev: 0, skip: 'd' }), { fog: 1.4 });
    for (let i = 0; i < 7; i++) far.push([cx + Math.round(r.range(-2, 2)) * 2.4, 3 + Math.floor(r() * (h - 5) / 3.2) * 3.2, cz + 6.3, r.range(0.6, 1.0), lit(r() < 0.7 ? 0xffc080 : 0xc0d8d0, 0.3)]);
  }
  M.out();

  // ---- the train
  const cars = [3, 4, 5, 5, 5][D.lv];
  for (let i = 0; i < cars; i++) M.put('coach', -8 - i * 15.3, 0, 0, i % 2 ? Math.PI : 0, { k: 0.5, fog: 0.4, glow: 0.028, slots: { glow: i === 1 ? 0xffc080 : 0xa8c8c8, wood: 0x2a2c2c } });
  const train = M.out({ at: [0, Y + 0.15, Z + 1.6], dynamic: true });

  // ---- lights in the distance
  for (const x of [4, 7, 10, 13]) far.push([x, 8.8, -61, 0.6, lit(0xffc080, 0.25)]);
  glows(P, far, { fog: 0.01 });

  // ---- cloud and steam
  const t0 = SHOT.descent.at;
  const V = new Vapour(P, { amb: [0.01, 0.016, 0.015], sky: { dir: [0.3, 0.8, 0.5], color: [0.015, 0.022, 0.02] }, near: 0.5, fog: 0.006, fogCol: FOG });
  V.lamp([0, 6, -40], [0.12, 0.08, 0.035], 26);
  V.lamp([2, 16, -30], [0.04, 0.06, 0.06], 30);
  const head = V.lamp([0, Y + 2, Z + 4], [0.1, 0.09, 0.07], 16);
  V.bank([0, 10, -70], [50, 12, 50], 10, { n: 8, alpha: 0.2, kind: 'wisp', stretch: 1.5 });
  V.plume([-3.4, 7.6, TZ + 3], [1.2, 5, 0], { n: 16, r0: 0.25, r1: 1.5, life: 4, alpha: 0.25, spread: 0.6, kind: 'wisp' });
  V.plume([7, 0, -36], [-1, 16, 0], { n: 12, r0: 1, r1: 5, life: 6, alpha: 0.2, spread: 2, kind: 'wisp' });
  V.plume([-8, 4, -60], [2, 18, 0], { n: 10, r0: 1.5, r1: 6, life: 7, alpha: 0.3, spread: 2 });
  const vap = V.build();

  // the cloud the eye falls out of
  const C = new Vapour(P, { amb: [0.014, 0.021, 0.018], sky: { dir: [-0.4, 0.6, 0.7], color: [0.018, 0.026, 0.022] }, near: 0.35, order: 6 });
  const when = t0 + 1, n = [16, 26, 40, 50, 60][D.lv];
  for (let i = n - 1; i >= 0; i--) {
    const d = 16 + (i / n) * 80, sx = r.range(-1.1, 1.1), sy = d > 70 ? r.range(-0.8, 1) : r.range(0.1, 1.2) - (sx < -0.5 ? 0.5 : 0);
    C.hold([sx * d * 0.65, 68 + sy * d * 0.36, 31 - d], d * r.range(0.3, 0.45), when, { alpha: 0.6, kind: 'soft', stretch: 0.75, drift: [T.cloudDriftMps, 2, 0] });
  }
  for (let i = 0; i < n / 3; i++) C.hold([r.range(-20, 20), r.range(76, 92), r.range(12, 30)], r.range(7, 11), when, { alpha: 0.8, kind: 'soft' });
  const cloud = C.build();
  const veil = veilOver(P);

  P.tick((t, u) => {
    const x = trainX(t);
    train.position.x = x;
    train.visible = x > -120;
    head.pos = [x - 20, Y + 2.5, Z + 5]; vap.sync();
    M.lamp(0, [Math.min(Math.max(0, x - 70), x), Y + 3, Z + 6], x > -30 && x < 110 ? 1 : 0);
    veil(1 - smooth(u / 1.0));
    cloud.uGain.value = 1 - smooth((u - 1.1) / 1.0);
    air.uCloudK.value = 1 - smooth((u - 0.8) / 1.4);
  });
}
