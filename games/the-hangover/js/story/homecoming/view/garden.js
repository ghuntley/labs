// The Garner garden: ceremony lawn to the west, open-air reception to the east, house to the south.
import { Kit, PI, TAU, label } from '../../afternoon/view/kit.js';
import { land, skyGrade } from '../../afternoon/view/land.js';
import { frenchWindow } from './common.js';
import { grove, ART } from './grove.js';
import { plain } from './garden-plain.js';
import { seatAt, DRAPE, PER_ROW, LOGGIA } from '../places.js';

const BASE = { shadowRange: 45, ground: '#4e5238', wind: 0.5, autoExposure: 0.35, contrast: 1.24, ao: 1.3, contact: 0.8, vignette: 0.5, lift: [0, 0, 0], glare: 0 };
// Late afternoon under the trees: dappled sun from the south-west, deep green shade behind the vows.
const VOWS = { ...BASE, sky: 'clear', skyK: 0.9, skySat: 0.7, skyTint: [1.02, 1.0, 0.98], sun: { az: 215, el: 36, color: '#fff0de', power: 4.6, soft: 1.1 },
  ambient: 0.42, ambientTint: [0.98, 1.0, 1.02], bounce: 0.7, fog: { color: '#b8b8b0', density: 0.0008, sun: 0.4 }, haze: 0.001, rays: 0.25,
  exposure: -0.1, contrast: 1.28, sat: 0.92, tint: [1.01, 1.0, 0.99], highlights: [0.008, 0.006, -0.002], shadows: [-0.02, -0.016, -0.016], bloom: 0.07, charFill: 0.1, rim: { color: '#fff0dc', power: 0.4 },
  shotLight: { preset: 'three', fill: 0.28, soft: 1.3 } };
// The last of the sun rakes across the dance floor while the garden falls into shade.
const PARTY = { ...BASE, sky: 'golden', skyK: 0.6, skySat: 0.7, skyTint: [0.95, 1.0, 1.05], sun: { az: 300, el: 20, color: '#ffe2c0', power: 4.6, soft: 1.0 },
  ambient: 0.36, ambientTint: [0.96, 1.0, 1.05], bounce: 0.7, fog: { color: '#8a8c88', density: 0.001, sun: 0.4 }, haze: 0.002, rays: 0.25,
  exposure: -0.1, sat: 0.95, tint: [1.0, 1.0, 1.0], highlights: [0.01, 0.006, -0.004], shadows: [-0.012, -0.01, -0.008], bloom: 0.08, charFill: 0.1, rim: { color: '#ffe0c0', power: 0.5 }, autoLight: false,
  shotLight: { preset: 'side', fill: 0.25, soft: 1.2 } };

export async function build(ctx) {
  const k = new Kit(ctx, 23), party = ctx.variant === 'party', r = k.rand;
  const G = await grove(k, party ? { glow: 2.0, leaf: '#e8e4d8', woodLift: 0.1, lift: 0.04 } : { glow: 1.3, leaf: '#e4e4dc', woodLift: 0.16, lift: 0.04, floraLift: 0.05 });
  if (!G) return plain(ctx, k);
  k.env(party ? PARTY : VOWS);
  const hi = G.hi;
  const [lawn, flags, stone, dance, wall, petals] = await Promise.all([
    land(k, { a: ART + 'grass', b: ART + 'mulch', ta: 2.6, tb: 2.5, macro: ART + 'macro.webp', layout: ART + 'layout.webp', box: [-48, -64, 128], outside: 0, mix: 0.1, vary: 0.3, bump: 0.8, scuff: 0.45, tm: 40, wide: 0.5, rough: 0.85 }),
    k.pbr(ART + 'flags', { tile: 2.4, kind: 'stone', wear: 0, dirt: 0.2 }), k.pbr(ART + 'patio', { tile: 3, kind: 'stone', wear: 0, dirt: 0.25 }),
    k.pbr(ART + 'dance', { tile: 1.6, kind: 'polish', wear: 0, dirt: 0.1, treat: { reflect: true } }),
    k.pbr(ART + 'wall', { tile: 3, kind: 'stone', h: true, relief: 0.03, wear: 0.2, dirt: 0.3 }),
    k.pic(ART + 'petals.webp', { cut: 0.4, repeat: true, rough: 0.8, treat: { kind: 'none', scatter: 0.5, scatterColor: '#ffe0d0' } }),
  ]);
  petals.userData.tile = 2.2; petals.userData.noShadow = true;
  k.flat(() => k.floor(lawn || 'grass', -300, -300, 300, 300));
  skyGrade(k, party ? { low: '#c8c0b0', high: '#5a7090', k: 0.5, kLow: 0.4, reach: 0.5, gain: 0.8, sun: [300, '#f0d8b8', 0.5] } : { low: '#d8d8d0', high: '#8098b0', k: 0.4, kLow: 0.4, reach: 0.6, gain: 1.3 });

  // Whatever lies in the half of the garden not in use is cheaper and casts no shadow.
  const off = x => (x > 15) !== party;
  const side = (x, fn) => (off(x) ? k.flat(fn) : fn());
  const opt = (x, o = {}) => (off(x) ? { cheap: true, cast: false, ...o } : o);

  // ---- grounds
  G.house(4, 24, 60, { lit: party ? 0.9 : 0, glow: party ? 0.6 : 0.25, door: 4 });
  k.floor(stone, -22, 20.5, 34, 24, 0.02);
  // woodland closing in the garden on three sides
  const ring = (d, h, which, shade) => G.run(which, [[-24 - d, 30], [-24 - d, 0], [-20 - d, -22 - d], [10, -27 - d], [50 + d, -24 - d], [56 + d, 0], [56 + d, 30]], h, { shade, step: 6, y: -0.5, vary: (t, p) => 0.85 + 0.25 * Math.sin(p.x * 0.11 + p.z * 0.07 + d) });
  ring(0, 15, 1, 0.8); ring(14, 24, 0, 0.75);
  if (!k.lo) for (let i = 0; i < 26; i++) { const a = i / 26; const x = a < 0.6 ? -22 + a / 0.6 * 76 : a < 0.8 ? -21 : 53, z = a < 0.6 ? -24 - r() * 3 : -18 + r() * 40; G.farTree(x + r.range(-2, 2), z, r.range(11, 16), { shade: 0.8 }); }

  // ceremony trees: one great oak over the vows
  G.tree('oak', -4.5, -16.5, 1.25, opt(0, { ry: 0.6 }));
  // trees between the seats and the house soften the view back down the aisle
  G.tree('tree1', -7.5, 19, 1.0, opt(0, { cast: false })); G.tree('tree2', 8, 19.5, 1.1, opt(0, { cast: false }));
  // soft bounce onto the couple from the minister's side
  if (!party) k.light([1.5, 3.2, -8.5], '#f4f6ff', 24, 9, { at: [0, 1.5, -5], angle: 0.5, pen: 1, glow: 0, motivate: false });
  G.tree('tree1', 9.5, -13, 1.2, opt(0)); G.tree('tree2', -11, -12.5, 1.3, opt(0));
  G.tree('tree1', -16.5, -2, 1.2, opt(0)); G.tree('oak', -18, 10, 1.0, opt(0)); G.tree('tree2', -13, 18, 1.1, opt(0));
  G.tree('tree1', 12.5, 12, 1.1, opt(0)); G.tree('tree2', 12, 2, 1.0, opt(0));
  // reception trees
  G.tree('oak', 33, -20, 1.3, opt(30, { ry: 2 })); G.tree('tree1', 23, -19, 1.2, opt(30, { cast: false })); G.tree('tree2', 41, -16, 1.3, opt(30));
  G.tree('tree1', 48, -6, 1.2, opt(30)); G.tree('oak', 49, 8, 1.05, opt(30)); G.tree('tree2', 46, 17, 1.2, opt(30));
  for (const [x, z] of [[-8, -20], [4, -21], [16, -19], [38, -21], [-21, 4], [51, 0]]) G.tree(r() < 0.5 ? 'tree1' : 'tree2', x, z, 1.4, { cheap: true, cast: false });

  // borders
  const MIX = ['hydrangea', 'roses', 'fern', 'rosebush', 'agapanthus', 'hydrangea', 'box'], LOW = ['cover', 'fern', 'grass', 'roses'];
  G.run('bed', [[-16, -14.2], [0, -14.6], [15, -14.2]], 3.4, { shade: 0.9 });
  G.run('bed', [[-14.4, 20], [-14.8, 2], [-14.4, -15]], 3.2, { shade: 0.9 });
  G.run('bed', [[24, -15.5], [36, -16], [47, -15.5], [48, 2], [47.5, 21]], 3.2, { shade: 0.9 });
  for (let x = -13; x <= 13; x += 3.2) G.tall(Math.round(x) % 2 ? 'cypress' : 'camellia', x + r.range(-0.5, 0.5), -13.4, Math.round(x) % 2 ? r.range(6, 8) : 3.2, opt(0));
  for (let z = -10; z <= 18; z += 4) G.tall(z % 8 ? 'cypress' : 'paradise', -13.5, z, z % 8 ? r.range(6, 8) : 3.4, opt(0));
  for (let x = 26; x <= 46; x += 4) G.tall(x % 8 ? 'cypress' : 'camellia', x, -14.8, x % 8 ? 7 : 3, opt(30));
  for (let z = -12; z <= 18; z += 4) G.tall(z % 8 ? 'cypress' : 'paradise', 46.8, z, z % 8 ? 7 : 3.4, opt(30));
  if (!party || hi) {
    G.border([-13, -12.6], [13, -12.6], MIX, { min: 1.6, max: 2.6, ...opt(0) });
    G.border([-12.8, -11], [-12.8, 19], MIX, { min: 1.5, max: 2.3, ...opt(0) }); G.border([-11.6, -10], [-11.6, 19], LOW, { gap: 1.3, min: 1, max: 1.5, ...opt(0) });
  }
  if (party || hi) {
    G.border([25, -14], [46, -14], MIX, { min: 1.6, max: 2.5, ...opt(30) }); G.border([46, -13], [46, 20], MIX, { min: 1.6, max: 2.4, ...opt(30) });
    G.border([44.8, -12], [44.8, 19], LOW, { gap: 1.4, min: 1, max: 1.5, ...opt(30) });
  }

  // ---- ceremony
  const taken = new Set(['-1,0,0', '-1,0,1']), spots = [], band = [];
  side(0, () => {
    k.floor(flags, -1.0, -3.6, 1.0, 20.5, 0.02);
    k.box(flags, 0, 0, -6.0, 7.5, 0.03, 4.8, { b: 0 });
    k.floor(petals, -0.95, -3.6, 0.95, 16, 0.028);
    G.put('arch', 0, 0, -7.6, 0, [1, 1.05, 1.2], null, off(0) || !hi);
  });
  // a deep bank of flowers behind the arch
  for (let x = -8; x <= 8; x += k.lo ? 1.8 : 1.1) {
    const z = -10.6 - Math.abs(x) * 0.12 + r.range(-0.3, 0.3);
    if (Math.abs(x) < 1.2) { G.shrub('hydrangea', x, z - 0.8, 2.0, opt(0)); continue; }
    G.add('shrub', x, 0, z - 0.6, r() * 6, r.range(1.3, 1.9), opt(0));
    G.shrub(r.pick(['hydrangea', 'rosebush', 'hydrangea']), x + 0.4, z + 0.5, r.range(1.8, 2.6), opt(0));
  }
  for (const s of [-1, 1]) {
    G.add('mound', s * 4.2, 0, -7.9, r() * 6, 1.2, opt(0)); G.add('mound', s * 1.9, 0, -8.6, r() * 6, 0.9, opt(0)); G.add('mound', s * 5.4, 0, -8.4, r() * 6, 1.0, opt(0));
    G.tall('yew', s * 6.8, -9.2, 3.4, opt(0)); G.tall('yew', s * 3.6, -10.2, 4.2, opt(0));
    for (let i = 0; i < 5; i++) G.shrub(r.pick(['fern', 'cover', 'roses']), s * (3.6 + i * 0.8), -7.2 - i * 0.25, 1.2, opt(0));
  }
  // paper lanterns hung in the oak
  for (let i = 0; i < (k.lo ? 12 : 22); i++) {
    const x = (i % 2 ? 1 : -1) * r.range(1.5, 10), z = r.range(-14, -9.5), y = r.range(3.4, 7);
    G.lantern(x, y, z, r.range(0.8, 1.3), 3);
  }
  for (let i = 0; i < 10; i++) G.lantern((i % 2 ? 1 : -1) * r.range(4, 11), r.range(3.5, 6), r.range(16, 20), r.range(0.9, 1.3), 2);

  // the two great drapes
  side(0, () => {
    const { x: X, z: Z, top, tie } = DRAPE, span = X + 1.6, white = k.m('painted_metal', { color: '#d8d2c4', rough: 0.5 });
    for (const s of [-1, 1]) {
      k.cyl(white, s * span, 0, Z - 0.3, 0.07, top + 0.1, { seg: 10 });
      G.put('great', s * X, 0, Z, 0, [s, 1, 1], null, off(0) || !hi);
      if (hi && !off(0)) G.put('great2', s * X, 0, Z, 0, [s, 1, 1]);
      G.put('bunch', s * (X - 0.1), tie + 0.05, Z + 0.35, 0, 0.9);
      G.put('cascade', s * (X - 0.1), tie, Z + 0.4, 0, 0.9);
      for (let i = 0; i < 5; i++) G.bloom('column', s * span, 0.9 + i * 1.0, Z - 0.25, 1.3, { n: 2, tilt: 0 });
      G.add('mound', s * (span + 0.5), 0, Z + 0.3, r() * 6, 1.1, opt(0));
    }
    k.rod(white, [-span, top + 0.05, Z - 0.3], [span, top + 0.05, Z - 0.3], 0.06, 8);
    for (let i = 0; i < 4; i++) G.put('swag', -span + (i + 0.5) * span / 2, top + 0.1, Z + 0.05, 0, 1, null, true);
  });

  // ---- reception
  const bulb = k.glow('#ffd090', party ? 4 : 2);
  side(30, () => {
    k.box(stone, 30, 0, 3, 17, 0.025, 19, { b: 0 });
    k.box(stone, 30, 0, -8.5, 13, 0.025, 6, { b: 0 });
    k.box(stone, 22, 0, -6.5, 6, 0.024, 12, { b: 0 });
    k.box(k.m('lacquer', '#1a1a1a'), 30, 0, 4, 10.2, 0.04, 10.2, { b: 0 });
    k.floor(dance, 25, -1, 35, 9, 0.045);
    // festoons strung between the posts over the floor
    const P = k.def.props.filter(p => p[0] === 'tentpost').map(p => [p[1], 4.9, p[2]]);
    for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0], [0, 3]]) G.festoon(P[a], P[b], 0.6, 0.7, bulb);
    G.festoon(P[0], [LOGGIA.x, 4.2, -3], 0.3, 0.7, bulb); G.festoon(P[1], [48, 5, -6], 0.8, 0.8, bulb); G.festoon(P[3], [49, 5, 8], 0.8, 0.8, bulb);
  });
  for (let i = 0; i < (k.lo ? 10 : 20); i++) {
    const e = r(), x = e < 0.6 ? r.range(24, 44) : r.range(44, 49), z = e < 0.6 ? r.range(-18, -13.5) : r.range(-10, 16);
    G.lantern(x, r.range(3.6, 7), z, r.range(0.9, 1.4), 3);
  }
  if (party) {
    // warm pools over the floor and the band, as if from lamps rigged in the trees
    k.light([26, 5, 6], '#fff0e0', 50, 16, { at: [30.5, 1.0, 1.5], angle: 0.6, pen: 0.9, glow: 0.1, priority: 10, shadow: true });
    k.light([34, 5, -3], '#ffe8d0', 30, 12, { at: [30, 1, 2], angle: 0.6, pen: 1, glow: 0, priority: 6 });
    k.light([30, 5, -3.5], '#fff0e0', 60, 12, { at: [30, 1.2, -8.5], angle: 0.7, pen: 0.8, glow: 0.1, priority: 8 });
    // a soft key for the corner by the garden house
    k.light([26.5, 3.6, -2.5], '#f4f4ff', 16, 10, { at: [23, 1.4, -6], angle: 0.5, pen: 1, glow: 0, priority: 9 });
    k.light([33, 4, 13], '#fff0e0', 14, 9, { at: [35, 1.2, 9.4], angle: 0.6, pen: 1, glow: 0, priority: 5 });
    for (const [x, z] of [[37.5, -6.5], [37.8, 12.5], [22.3, 13.2], [30, 15]]) k.light([x, 1.6, z], '#ffc890', 3, 5, { glow: 0.3 });
  }

  const DRESS = {
    chairrow(k, w, h, d, o) {
      const near = o.row < 2 || o.row > 4;
      for (let i = 0; i < PER_ROW; i++) {
        const [x, , z, hd] = seatAt(o.side, o.row, i);
        G.add('chair', x, 0, z, hd + r.range(-0.04, 0.04), 1, opt(0, { cheap: off(0) || !hi || (!near && i > 2) }));
        if (!party && !taken.has(`${o.side},${o.row},${i}`) && r() < (i < 4 ? 0.97 : 0.8)) spots.push([x, z, PI + r.range(-0.15, 0.15), 'sit', 0, Math.min(o.row, 6 - o.row) * 0.8 + i * 1.2 + r() * 2]);
      }
      const z = seatAt(1, o.row, 0)[2];
      if (o.row === 0 || o.row === 3) G.add('stand', o.side * 1.5, 0, z - 0.55, r.range(-0.3, 0.3), o.row === 0 ? 1.0 : 0.9, opt(0));
      else { G.add('posy', o.side * 1.78, 0.85, z + 0.27, 0, 1.2, { cast: false }); if (!off(0)) G.add('orchid', o.side * 1.76, 0.8, z + 0.3, 0, 0.6, { cast: false }); }
    },
    arborpost() {}, drape() {}, hedge() {},
    flowers(k) { const p = k.world(0, 0, 0); if (p[2] < 0) G.add('stand', p[0], 0, p[2], 0, 1.15, opt(0)); G.add('mound', p[0], 0, p[2], r() * 6, p[2] < 0 ? 0.8 : 1.1, opt(0)); },
    stage(k, w, h, d) {
      G.put('stage');
      const W = (x, y, z) => k.world(x, y, z);
      // a second floral arch frames the band
      G.put('arch', 0, h, -d / 2 + 0.3, 0, [1.55, 0.95, 1], null, off(30) || !hi);
      G.put('drumkit', -2.4, h, -0.9); G.put('keys', 2.6, h, -0.6, -0.3);
      G.put('amp', -3.9, h, -1.3, 0.3); G.put('amp', 3.9, h, -1.3, -0.3); G.put('amp', 0.9, h, -1.5);
      G.put('mic', 0.5, h, 1.55); G.put('mic', -1.2, h, 0.9, 0.2);
      for (const x of [-1.5, 1.8]) G.put('wedge', x, h, 1.6, PI);
      for (const s of [-1, 1]) {
        G.put('speaker', s * (w / 2 + 0.6), 0, d / 2 - 0.6, -s * 0.3);
        const p = W(s * 3.1, 0, d / 2 + 0.45); G.add('mound', p[0], 0, p[2], s, 1.1, opt(30));
        const q = W(s * 2.0, 0, d / 2 + 0.4); G.add('mound', q[0], 0, q[2], s * 2, 0.8, opt(30));
        G.spray('garland', s * 3.0, 0.3, d / 2 + 0.12, 2.4, 0, { h: 1.2 });
      }
      if (party) band.push([27.6, -10.7, 0, 'sit_piano', 0.5], [32.77, -10.15, -0.3, 'talk_calm', 0.5], [28.8, -8.6, 0.2, 'dance', 0.5]);
    },
    banquet(k, w, h, d, o) {
      const p = k.world(0, 0, 0), cheap = off(30) || !hi || o.seed > 4;
      G.add('banquet', p[0], 0, p[2], o.seed, 1, opt(30, { cheap })); G.add('centre', p[0], 0.78, p[2], o.seed, 1, { cheap, cast: false });
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + 0.2, c = Math.sin(a), s = Math.cos(a), pull = party ? r.range(0, 0.25) : 0;
        G.add('chair', p[0] + c * (1.25 + pull), 0, p[2] + s * (1.25 + pull), a + PI + (party ? r.range(-0.3, 0.3) : 0), 1, opt(30, { cheap: true }));
        if (party && (!k.lo || i % 2)) G.add('setting', p[0] + c * 0.68, 0.78, p[2] + s * 0.68, a + PI, 1, { cast: false });
        if (party && r() < 0.3) spots.push([p[0] + c * (1.25 + pull), p[2] + s * (1.25 + pull), a + PI, r() < 0.5 ? 'sit_table' : 'sit_talk']);
      }
    },
    barcounter(k, w, h, d) {
      G.put('bar');
      for (let i = 0; i < 4; i++) G.spray('garland', -1.8 + i * 1.2, h - 0.25, d / 2 + 0.08, 1.4, 0, { flip: i % 2 });
      if (party) { const p = k.world(0.5, 0, -0.75); staff.push([p[0], p[2], PI / 2, 'idle']); }
    },
    caketable() { G.put('banquet', 0, 0, 0, 0, [0.75, 1.03, 0.75]); G.put('cake', 0, 0.8, 0, 0.5, 1.1); for (let i = 0; i < 8; i++) G.bloom('roses', Math.cos(i * 0.785) * 0.55, 0.86, Math.sin(i * 0.785) * 0.55, 0.25, { n: 2 }); },
    gifts() { G.put('gifts'); },
    tentpost() {
      const wood = k.m('wood_dark', { color: '#4a3a2c' });
      k.cyl(wood, 0, 0, 0, 0.07, 5.1, { seg: 10, rt: 0.055 });
      const p = k.world(0, 0, 0);
      G.add('mound', p[0], 0, p[2], r() * 6, 0.8, opt(30));
      for (let i = 0; i < 9; i++) { const a = i * 1.9; G.spray(i % 3 ? 3 : 'roses', Math.cos(a) * 0.1, 1.2 + i * 0.4, Math.sin(a) * 0.1, 0.5, PI / 2 - a, { leaf: !!(i % 3), spin: i }); }
    },
    loggia(k, w, h, d) { loggia(k, G, w, h, d, { wall, stone, party }); },
  };
  const staff = [];
  for (const east of [false, true]) side(east ? 30 : 0, () => k.dress(DRESS, k.def.props.filter(p => (p[1] > 15) === east)));

  // the two big stands that frame the aisle in front of the drapes
  for (const s of [-1, 1]) G.add('stand', s * 1.6, 0, DRAPE.z + 0.75, 0, 1.05, opt(0));

  // welcome sign
  side(0, () => k.at(3.4, 0, 15.5, -0.3, () => {
    G.put('easel');
    k.quad(k.sign('welcome', 3, 4, (c, W, H) => { c.fillStyle = '#f6f1e6'; c.fillRect(0, 0, W, H); c.strokeStyle = '#b89a60'; c.lineWidth = 4; c.strokeRect(14, 14, W - 28, H - 28); label(c, 'Welcome', W / 2, H * 0.25, H * 0.1, '#6a5a40', { weight: 'italic 400' }); label(c, 'Tracy', W / 2, H * 0.45, H * 0.13, '#3a3028', { weight: 'italic 400' }); label(c, '&', W / 2, H * 0.58, H * 0.09, '#b89a60'); label(c, 'Doug', W / 2, H * 0.71, H * 0.13, '#3a3028', { weight: 'italic 400' }); }, { px: 384 }), 0, 0.83, 0.118, 0.78, 1.04, { rx: -0.1 });
  }));

  if (party) {
    for (const [x, z] of [[28, 11.8], [38.6, 8.6], [23.6, 9.2], [37.6, 0.2]]) {
      G.add('cocktail', x, 0, z, r() * 6);
      band.push([x + 0.75, z + 0.1, -PI / 2 - 0.1, 'talk'], [x - 0.45, z + 0.65, 2.55, 'listen']);
    }
    // onlookers around the floor, clear of the paths across it
    for (const [x, z, c] of [[36.6, 1.0, 'clap'], [36.9, 2.0, 'talk'], [36.7, 5.6, 'clap'], [36.8, 6.6, 'listen'], [31.2, 11.4, 'talk'], [32.1, 11.8, 'listen'], [26.2, -4.6, 'clap'], [34.2, -4.8, 'clap'], [24.2, 1.5, 'talk'], [24.0, 2.4, 'listen'], [29.6, 11.0, 'clap'], [33.4, 10.6, 'talk'], [38.8, -3.8, 'talk'], [39.4, -4.6, 'listen'], [42, 8, 'talk'], [42.6, 8.8, 'listen']]) band.push([x, z, Math.atan2(30 - x, 4 - z), c]);
    staff.push([25.6, 12.6, 0.5, 'idle'], [35.6, 14, -1, 'idle']);
  }
  G.flush();
  // Fill the seats nearest the aisle first, so that thinner crowds still look full.
  const list = party ? [...band, ...r.shuffle(spots)] : spots.sort((a, b) => a[5] - b[5]);
  const guests = k.crowd(party ? 56 : 72, { kind: 'wedding', share: [0, 0.34, 0.6, 1, 1.1], dodge: party }, list);
  if (party) k.crowd(3, { kind: 'waiter', share: [0, 0.4, 1, 1, 1], dodge: true }, staff);
  const each = fn => { if (guests?.set) for (let i = 0; i < guests.pinned; i++) fn(list[i], i); };
  if (!party) k.shaft([-14, 10, 6], [-2, 0, -3], [6, 3], '#fff0dc', 0.12);
  return k.done({ cues: {
    // g.cue('guests', 'cheer' | [x, z] to stare at | null)
    guests: how => each(([x, z, h, clip, y = 0], i) => {
      const sat = clip.startsWith('sit');
      if (Array.isArray(how)) guests.set(i, [x, y, z], sat ? h : Math.atan2(how[0] - x, how[1] - z), sat ? 'sit' : i % 3 ? 'listen' : 'arms_crossed');
      else if (how === 'cheer') guests.set(i, [x, y, z], h, sat ? 'sit_cheer' : i % 2 ? 'cheer' : 'clap');
      else guests.set(i, [x, y, z], h, clip);
    }),
  } });
}

// A stone garden house with tall glazed doors, its front at z = d/2.
function loggia(k, G, w, h, d, { wall, stone, party }) {
  const f = d / 2, trim = k.m('limestone', { color: '#c8bca6', relief: false }), glass = G.room(party ? 0.22 : 0.2), sheer = k.m('linen', { color: '#8a8070', double: true }), frame = k.m('painted_metal', { color: '#2a2622', rough: 0.5 });
  k.box(wall, 0, 0, -0.3, w, h, d - 0.6, { b: 0 });
  // piers between three bays, so the doors sit back in the wall
  const bays = [-3.4, 0, 3.4], bw = 2.2, bh = 3.0;
  let x0 = -w / 2;
  for (const b of [...bays, null]) {
    const x1 = b === null ? w / 2 : b - bw / 2;
    k.span(wall, x0, 0, f - 0.6, x1, h, f, { b: 0 });
    if (b === null) break;
    k.span(wall, b - bw / 2, bh + 0.1, f - 0.6, b + bw / 2, h, f, { b: 0 });
    frenchWindow(k, b, 0.1, bw - 0.1, bh - 0.05, glass, { z: f - 0.6, trim: frame, frame, cols: 4 });
    if (b === 0) for (const s of [-1, 1]) G.put('curtain', b + s * 0.8, 0.12, f - 0.45, 0, [0.18, 0.92, 0.6], { silk: sheer });
    k.box(trim, b, bh + 0.1, f + 0.03, bw + 0.5, 0.28, 0.1);
    k.box(trim, b, bh + 0.05, f + 0.06, 0.3, 0.42, 0.12);
    x0 = b + bw / 2;
  }
  k.box(trim, 0, 0, f + 0.03, w + 0.1, 0.1, 0.1);
  k.trim(trim, 0, h - 0.35, f, w + 0.5, 'cornice', 0.4, 0.4);
  k.box(trim, 0, h, 0, w + 0.6, 0.15, d + 0.6);
  k.box(wall, 0, h + 0.15, f - 0.1, w, 0.5, 0.3, { b: 0 }); k.box(trim, 0, h + 0.65, f - 0.1, w + 0.1, 0.08, 0.4);
  k.box(stone, 0, 0, f + 0.5, w + 0.4, 0.06, 1.0, { b: 0 });
  for (const x of [-1.7, 1.7]) {
    G.put('sconce', x, 2.3, f, 0, 1.8);
    if (party) k.light([x, 2.4, f + 0.6], '#ffe8d0', 1.5, 4, { glow: 0.2, priority: 2 });
    G.put('urn', x, 0.06, f + 0.55, x, 0.85);
  }
  // ivy over the corners
  const r = k.rand;
  for (const s of [-1, 1]) for (let i = 0; i < (k.lo ? 8 : 22); i++) {
    const y = r.range(0.4, h + 0.3), x = s * (w / 2 - r.range(-0.1, 0.4 + y * 0.25));
    G.spray(i % 2 ? 3 : 7, x, y, f + 0.12 + r() * 0.1, r.range(0.8, 1.3), r.range(-0.5, 0.5), { leaf: true, spin: r() * 6 });
  }
  for (let i = 0; i < (k.lo ? 4 : 10); i++) G.spray(6, r.range(-w / 2, w / 2), h - 0.2, f + 0.45, 1.1, 0, { leaf: true, h: 1.4 });
}
