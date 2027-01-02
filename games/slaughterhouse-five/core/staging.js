// Extra marks and props that particular moments of the script need.
import { N, E, W } from './setkit.js';

const S = {
  forest(k) {
    if (k.variant) return;
    const X = z => Math.sin(z * 0.08) * 5;
    k.at('c2', X(-3), -3, N); k.at('ditch2', X(-16) - 1.2, -16, 0.3); k.at('ditch3', X(-15) + 1.1, -14.6, -0.6);
    k.at('p1', X(-21) - 0.8, -21, N); k.at('p2', X(-22) + 0.8, -22, N); k.at('p3', X(-18), -18, N);
    k.at('tree', X(-30) + 1.75, -30, W);
  },
  march(k) { k.at('m1', -2.5, 24, N); k.at('m2', -2.2, 21, N); },
  camp(k) {
    k.at('c2', 2.6, 26.4, -1.4); k.at('c3', 2.5, 31.5, 2.4); k.at('c4', 3.4, 32.2, 2.6);
    k.at('lat', 7.2, 10.5, W); k.at('lat2', 2.5, 4, 1.2);
    k.at('e2', -1.6, -20.6, N); k.at('e3', -3.2, -20.2, N); k.at('line', 1.2, -30.8, 0.4);
  },
  shed(k) { k.at('nest', -2.5, -8, 0.3, { y: 0.12, seat: true, pose: 'lieSide' }); k.at('st2', 2.6, -8.6, 1); },
  dresden(k) { k.at('s_corner', 4.6, -6.3, E); k.at('corner2', 3.6, -8.2, 1.2); },
  stockyard(k) {
    k.at('cart2', 2, 22.4, N); k.at('cart3', 0.5, 17, N); k.at('cart4', 3.1, 22.6, N); k.at('hatch2', 11.5, 6, 0.2);
    if (!k.variant) { k.path('toA', [[0.5, 17], [0, 18.5], [-20, 19], [-24.5, -18]]); k.path('toB', [[-24.5, -18], [-20, -11], [20, -11], [24.5, -14]]); }
  },
  bath(k) { k.spot('light', 1.7, 0.6, 1.3); k.p('guitar', 0.95, -1.12, 0, { y: 0.62, rz: 1.15, s: 0.9, solid: false }); },
  ruins(k) {
    if (k.variant === 'dig') { k.at('c5', 7.3, -11.5, -1.2); k.at('q2', 4.5, -3.5, -0.8); k.at('q3', -5, 8, 2.6); k.at('q4', -4, 9, 2.8); }
    if (k.variant === 'may') { k.stops = [[Math.sin(40 * 0.04) * 8, 40]]; k.path('main', k.paths.main.filter(p => p[1] >= 0)); }
  },
  spring(k) { k.at('mid2', 0.5, 12, -2.2); },
  mountain(k) { if (k.variant === 'run') k.stops = [[0, -140]]; },
  ilium(k) { if (k.variant === 'highway') k.stops = [[3.5, -120]]; },
  railyard(k) {
    if (k.variant === 'dresden') k.spot('east', 60, -10, 22, { out: true });
    if (k.variant === 'noon') { k.at('exit', 3, 22, N + 0.3); k.at('d', 1.5, 18, 0.3); k.crowd('pow', 14, [-2, -10, 8, 14], { pose: 'idle' }); }
  },
  flats(k) {
    if (k.variant === 'sodom') {
      k.at('b2', 4, -6, N); k.at('a', 4, 2, N); k.items = k.items.filter(i => i.m !== 'flatcar' && i.m !== 'rail' && !(i.m === 'boulder' && Math.abs(i.x) < 8)); k.cols = k.cols.filter(c => Math.abs(c.x) > 8);
      k.over = { sun: [10, 5], sunC: '#ff8040', fog: '#7a4a40', fogK: 0.7, exposure: 1.3, fogD: 0.0025 }; k.music = 'lament';
      k.terrain.tex = ['drygrass', 'rubble', 'cliff']; k.terrain.tintA = '#d8d0c8';
      for (let i = 0; i < 24; i++) k.p(i % 2 ? 'ruin_a' : 'block_far', -180 + i * 15, 300 + (i % 3) * 25, i, { s: 2, solid: false, inst: true, cast: false, tint: '#504040' });
      k.emit('glows', 0, 0, 0, { list: Array.from({ length: 30 }, (_, i) => [-180 + i * 12, 15 + (i % 4) * 8, 290, 60 + (i % 3) * 30, '#ff6020']), k: 1.2 });
      for (let i = 0; i < 30; i++) k.p(i % 3 ? 'rock2' : 'mesa', 4 + (i % 2 ? 1 : -1) * k.r.range(5, 40), k.r.range(-30, 60), i, { s: k.r.range(0.6, 2), solid: false, tint: '#d8d0c8', lod: 1 });
      for (let i = 0; i < 7; i++) { k.emit('plume', -150 + i * 50, 0, 320 + (i % 2) * 60, { k: 0.6 }); k.emit('bigfire', -150 + i * 50, 0, 300, { size: [20, 8], spread: 15, v: [2, 14, 0] }); }
      k.weather = ['embers', 500];
      return;
    }
    // a long track for the flatcar, with things to glimpse through the pipe
    for (let z = 300; z < 420; z += 10) k.p('rail', 0, z, 0, { inst: true, cast: false });
    for (let z = -420; z < -300; z += 10) k.p('rail', 0, z, 0, { inst: true, cast: false });
    k.items = k.items.filter(i => i.m !== 'flatcar' && !(i.m === 'boulder' && Math.abs(i.x) < 6)); k.cols = [];
    k.at('start', 0, 150, N); k.terrain.inner = 300; k.terrain.res = 160; k.terrain.dem = ['rockies', 9000, 1400, 0.5, 0.5, 400, 1200];
    k.over = { sun: [-110, 22], fogD: 0.0006 };
    const things = ['mesa', 'tree_bare', 'signpost', 'boulder', 'watertower', 'mesa', 'farmhouse', 'haybale', 'tree_bare', 'oldcar', 'boulder', 'cottage'];
    for (let i = 0; i < 70; i++) { const m = things[i % 12], z = 200 - i * 8, x = 14 + (i * 7) % 30 + (m === 'farmhouse' || m === 'cottage' || m === 'watertower' ? 25 : 0);
      if (m.startsWith('tree')) k.tree(m, x, z, 1.4, { solid: false }); else k.p(m, x, z, i, { s: m === 'boulder' ? 1 + (i % 4) : m === 'mesa' ? 2 + (i % 3) : m === 'signpost' ? 2 : m === 'haybale' ? 2 : 1, y: -0.1, solid: false }); }
    k.poles(Array.from({ length: 20 }, (_, i) => [9, 220 - i * 30]));
    for (let i = 0; i < 160; i++) k.shrub(8 + k.r() * 60, 220 - k.r() * 560, k.r.range(0.6, 1.5), '#b8b090', i % 4 ? 7 : 5);
    for (let i = 0; i < 8; i++) k.p('butte', 500 + (i % 3) * 250, 500 - i * 220, i, { s: 0.5 + (i % 3) * 0.2, y: -20, abs: true, solid: false, cast: false, inst: true });
    k.grass = [2500, [3, -150, 50, 170], '#e0c8a0', null, 5, 1];
  },
  nursery(k) { k.p('baby', 0, -1.6, E, { y: 0.66, solid: false }); k.at('start', 0, -1.6, 0, { out: true }); k.at('a', 1.0, -1.5, -1.6); k.noBody = true; k.cam.fixed = [-0.5, 1.75, 0.7, 0.35, 1.0, -1.6]; },
  factory(k) {
    // Derby stands at the window from inside so that he can be seen.
    k.at('outside', 6.3, 0.9, W);
  },
  zoo(k) { if (!k.variant) k.at('guide', 0, -14, 0, { y: 1.55, out: true, abs: true }); },
  cave(k) { k.spot('dial', -1.2, -3, 1.3); },
};
export function stage(k) { S[k.name]?.(k); }
