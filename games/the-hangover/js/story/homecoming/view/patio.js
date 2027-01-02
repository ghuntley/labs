// The terrace behind the Garner house at blue hour, looking out over the garden to the city.
import { Kit, PI, TAU } from '../../afternoon/view/kit.js';
import { land, skyGrade, vista, horizon } from '../../afternoon/view/land.js';
import { grove, ART } from './grove.js';
import { plain } from './patio-plain.js';

export async function build(ctx) {
  const k = new Kit(ctx, 25), r = k.rand;
  const G = await grove(k, { glow: 2.2, glowColor: '#ffc890', leaf: '#c8d0d0', lift: 0.012, woodLift: 0.02, woodTint: '#a0b0c0', flora: '#d0d0d0', silk: '#e0dcd4', cheapLamps: true });
  if (!G) return plain(ctx, k);
  k.env({ sky: 'dusk', hdri: 'dusk', skyK: 0.3, skyTint: [0.6, 0.85, 1.25], skySat: 0.6, skyGlow: 0.01, skyGlowColor: '#ffb070',
    ambient: 0.36, ambientTint: [0.6, 0.95, 1.2], sun: { az: 330, el: 30, color: '#8cbcd8', power: 0.7, soft: 1.5 }, ground: '#30343a',
    fog: { color: '#1c2a38', density: 0.004, sun: 0 }, haze: 0.004, exposure: 0.05, autoExposure: 0.3, key: 0.06, contrast: 1.2, sat: 1.0, tint: [0.8, 1.02, 1.04],
    shadows: [-0.014, 0.002, 0.006], highlights: [0.004, 0.006, 0.004], bloom: 0.12, rim: { color: '#a0c8f0', power: 0.6 }, charFill: 0.3, autoLight: false, shadowRange: 30, vignette: 0.45, wind: 0.3,
    shotLight: { preset: 'soft', color: '#c8dcf0', fill: 0.35, key: 1.1 } });
  const [lawn, stone, wall, city] = await Promise.all([
    land(k, { a: ART + 'grass', macro: ART + 'macro.webp', ta: 2.6, vary: 0.3, tm: 40, max: 512 }),
    k.pbr(ART + 'patio', { tile: 3, kind: 'stone', wear: 0, dirt: 0.3 }), k.pbr(ART + 'wall', { tile: 3, kind: 'stone', h: true, relief: 0.03, wear: 0.2, dirt: 0.3 }),
    vista(k, ART + 'city.webp', 0.7, { color: '#c0d0e8' }),
  ]);
  skyGrade(k, { low: '#5a7898', high: '#14243c', k: 0.85, kLow: 0.8, reach: 0.45, gain: 0.26, sun: [290, '#8a7a80', 0.3] });
  horizon(k, city, { r: 260, h: 60, y: -34, reps: 8, skirt: 30 });

  // ---- terrace, a step above the lawn
  const DROP = -0.6;
  k.flat(() => k.floor(lawn || 'grass', -200, -240, 200, 60, DROP));
  k.box(stone, 0, DROP, 3, 14, -DROP, 18, { b: 0 });
  k.box(wall, 0, DROP, -6.02, 14.04, -DROP - 0.08, 0.1, { b: 0 });
  for (const s of [-1, 1]) k.box(wall, s * 7.02, DROP, 3, 0.1, -DROP - 0.08, 18, { b: 0 });
  for (let i = 0; i < 3; i++) k.box(stone, 0, DROP, -6.2 - i * 0.4, 3.2, 0.45 - i * 0.15, 0.4, { b: 0.01 });
  G.house(0, 12, 40, { lit: 0.8, glow: 0.6, door: 0 });

  // iron railing with stone piers
  const trim = k.m('limestone', { color: '#b0a898', relief: false });
  const pier = (x, z) => { k.box(wall, x, 0, z, 0.5, 1.1, 0.5, { b: 0 }); k.box(trim, x, 1.1, z, 0.62, 0.08, 0.62); };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) G.add('rail', s * (3 + i * 2.2), 0, -5.85, 0, [1.1, 1, 1]);
    for (let i = 0; i < 8; i++) G.add('rail', s * 6.85, 0, -4.8 + i * 2.1, PI / 2, [1.05, 1, 1]);
    pier(s * 1.85, -5.85); pier(s * 6.85, -5.85); pier(s * 6.85, 3);
    G.put('hurricane', s * 1.85, 1.18, -5.85, 0.3, 0.9); G.put('hurricane', s * 6.85, 1.18, -5.85, 0.8, 0.9);
    k.light([s * 1.85, 1.6, -5.6], '#ffb870', 1.5, 4, { glow: 0.6, flicker: 0.2 });
  }

  k.dress({
    patiosofa(k, w) { G.put(w > 2 ? 'sofa3' : 'sofa1'); },
    firebowl() { G.put('lowtable'); },
    urn() { G.put('urn', 0, 0, 0, r() * 6, 1.05); },
  });
  G.put('sidetable', -1.8, 0, -2.3); G.put('sidetable', 1.8, 0, -2.3, 2);
  for (const [x, z, s] of [[-3.6, -3.4, 1.3], [-3.2, -3.8, 1], [4.2, 1.5, 1.2], [-4.4, 2.2, 1.2]]) G.put('hurricane', x, 0, z, x, s);
  for (const s of [-1, 1]) { G.put('ginger', s * 6.2, 0, 6.5, s, 1.1); G.bloom('hydrangea', s * 6.2, 1.05, 6.5, 0.7); }

  // ---- light: cool dusk from the open sky, a little warmth from the candles and the house
  k.light([0, 0.9, -0.5], '#ffb070', 1.6, 4, { flicker: 0.3, priority: 6, glow: 0.4, motivate: false });
  k.light([3.2, 3.0, 3.6], '#c0d8e8', 80, 14, { at: [-0.3, 1.2, -1.8], angle: 0.36, pen: 1, priority: 20, glow: 0, shadow: true });
  k.light([-3.6, 2.8, 2.6], '#b0cce0', 48, 12, { at: [1.2, 1.2, -1.2], angle: 0.38, pen: 1, priority: 15, glow: 0, motivate: false });
  k.light([-3, 4, -6], '#90bcd8', 24, 14, { at: [0, 1, -1.5], angle: 0.6, pen: 1, priority: 10, glow: 0, motivate: false });
  k.light([2.5, 4, 8], '#c0d8ec', 30, 12, { at: [0, 1.3, 3], angle: 0.6, pen: 1, priority: 12, glow: 0 });
  k.light([-3, 3.5, 7], '#b0cce0', 14, 10, { at: [0.5, 1.3, 3], angle: 0.6, pen: 1, priority: 8, glow: 0, motivate: false });

  // ---- the white pergola across the lawn, still lit after the party
  const white = k.m('painted_metal', { color: '#d8d8d0', rough: 0.6 });
  k.at(-11, DROP, -17, 0.45, () => {
    const W = 10, D = 6, H = 3.4;
    k.box(stone, 0, 0, 0, W + 1, 0.15, D + 1, { b: 0 });
    for (const x of [-5, -1.7, 1.7, 5]) for (const z of [-3, 3]) {
      k.box(white, x, 0, z, 0.28, H, 0.28); k.box(white, x, 0.15, z, 0.4, 0.4, 0.4);
      if (z > 0) { G.put('tied', x + 0.1, 0.15, z + 0.18, 0, [0.8, 0.78, 1], null, true); G.put('tied', x - 0.1, 0.15, z + 0.18, 0, [-0.8, 0.78, 1], null, true); }
    }
    for (const z of [-3, 3]) k.box(white, 0, H, z, W + 0.8, 0.3, 0.2);
    for (let x = -5; x <= 5.01; x += k.lo ? 1 : 0.5) k.box(white, x, H + 0.3, 0, 0.08, 0.2, D + 1, { b: 0 });
    for (const x of [-3.35, 0, 3.35]) G.put('swag', x, H, 3.15, 0, [1.1, 1, 1], null, true);
    for (let i = 0; i < 4; i++) G.festoon([-5, H - 0.1, -2.4 + i * 1.6], [5, H - 0.1, 2.4 - i * 1.6], 0.4, 0.7);
    for (const x of [-2.6, 2.6]) { G.put('banquet', x, 0.15, 0, 0, 1, null, true); G.put('centre', x, 0.93, 0, 0, 1, null, true); }
    k.light([0, 2.8, 0.5], '#ffd0a0', 18, 12, { glow: 0.4, priority: 5 });
  });
  k.crowd(6, { kind: 'wedding', area: [-14, -19, -8, -15], y: DROP + 0.15, share: [0, 0.5, 0.7, 1, 1] });

  // ---- garden
  const trees = [['oak', 14, -15, 1.1], ['tree1', 20, -26, 1.3], ['tree2', -6, -30, 1.3], ['tree1', -12, -7, 1.1], ['tree2', 13, 2, 1.2], ['tree1', -14, 5, 1.2], ['oak', 24, -6, 1], ['tree2', -24, -14, 1.4], ['tree1', 4, -36, 1.4]];
  trees.forEach(([n, x, z, s], i) => {
    G.add(n, x, DROP, z, i * 1.7, s, { cheap: i > 4 || !G.hi, cast: i < 2 });
    for (let j = 0; j < (k.lo ? 4 : 6); j++) { const a = r() * TAU, d = r.range(1.5, 4) * s; G.lantern(x + Math.cos(a) * d, r.range(2.8, 5.5), z + Math.sin(a) * d, r.range(0.9, 1.3), 2.5); }
  });
  k.light([12, 3.5, -12], '#ffc080', 16, 12, { glow: 0.3 }); k.light([-10, 3.5, -6], '#ffc080', 10, 10, { glow: 0.3 });
  G.festoon([-7, 4.2, 11.5], [-12, 4, -7], 1, 0.8); G.festoon([7, 4.2, 11.5], [13, 4, 2], 0.6, 0.8);
  // path lights down the lawn
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const z = -9 - i * 3.5, x = s * 1.6 + Math.sin(i * 0.5) * 1.5; k.cyl('iron', x, DROP, z, 0.03, 0.5, { seg: 6 }); k.flat(() => k.ball(k.glow('#ffc070', 4), x, DROP + 0.52, z, 0.05, 1, 6)); }
  k.floor(stone, -1.2, -14, 1.2, -7.2, DROP + 0.02);
  const MIX = ['hydrangea', 'fern', 'box', 'rosebush', 'grass'];
  for (const s of [-1, 1]) {
    G.border([s * 8.2, -6], [s * 8.2, 10], MIX, { y: DROP, min: 1.6, max: 2.4, cast: false });
    G.border([s * 2.6, -7.2], [s * 8, -7.2], ['fern', 'cover', 'hydrangea'], { y: DROP, min: 1.2, max: 1.8, cast: false });
    for (let i = 0; i < 4; i++) G.tall(i % 2 ? 'cypress' : 'camellia', s * (10 + i * 0.3), -3 + i * 4, i % 2 ? 7 : 3, { y: DROP, cast: false });
  }
  G.run('bed', [[-30, -30], [-10, -33], [10, -32], [30, -28]], 3, { y: DROP - 0.1 });
  // woodland opens in the middle to show the city
  G.run(1, [[-60, 10], [-50, -30], [-20, -48]], 16, { y: DROP - 1, step: 8 });
  G.run(1, [[22, -48], [50, -30], [60, 10]], 16, { y: DROP - 1, step: 8 });
  G.run(0, [[-30, -60], [0, -64], [30, -60]], 5, { y: DROP - 1, step: 8 });
  for (let i = 0; i < 10; i++) { const x = -40 + i * 9 + r.range(-2, 2); if (x > -4 && x < 16) continue; G.farTree(x, -44 - r() * 8, r.range(9, 14), { shade: 0.8 }); }
  G.flush();
  return k.done();
}
