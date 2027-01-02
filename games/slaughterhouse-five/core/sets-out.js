// Outdoor sets.
import { N, E, W, flatten } from './setkit.js';
import { fbm, noise, smooth } from './util.js';

const flat = (c, r = 0.6, m = 0) => `= ${c} ${r} ${m}`;
const hills = (amp, f = 0.01, o = 0) => (x, z) => fbm(x * f + o, z * f - o) * amp;
const road = (w, soft = 1.5) => (x, z) => [1 - smooth((Math.abs(x) - w) / soft), 0, 1];

function ground(k, tex, size = 400, y = 0, o = {}) { k.box(tex, 0, y - 0.2, 0, size, 0.2, size, { solid: false, seg: 40, skip: 'fblrd', ...o }); }
function forest(k, n, area, kinds, avoid, s0 = 0.8, s1 = 1.3, o = {}) {
  k.scatter(n, area, (x, z) => { const inside = x > k.bounds[0] - 2 && x < k.bounds[2] + 2 && z > k.bounds[1] - 2 && z < k.bounds[3] + 2;
    let m = k.r.pick(kinds); if (!inside && Math.hypot(x, z) > 70 && m.startsWith('fir')) m = m.includes('snow') ? 'fir_snow_lo' : 'fir_lo';
    k.tree(m, x, z, k.r.range(s0, s1), { solid: inside ? undefined : false, thin: !inside, y: -0.2, ...o }); }, avoid);
}
function skyline(k, cx, cz, ry = 0, s = 1) {
  const c = Math.cos(ry), sn = Math.sin(ry), P = (x, z) => [cx + (x * c + z * sn) * s, cz + (-x * sn + z * c) * s];
  const put = (m, x, z, r = 0, sc = 1) => { const [px, pz] = P(x, z); k.p(m, px, pz, ry + r, { s: s * sc, solid: false, abs: true, y: k.skyY || 0, cast: false }); };
  put('frauenkirche', 30, 0, 0.3); put('hofkirche', -50, 10, 0.2); put('spire', 95, -30, -0.4); put('opera', -120, 20, 0.3); put('palace', -10, 45, 0, 0.9);
  for (let i = 0; i < 46; i++) { const x = k.r.range(-260, 260), z = k.r.range(-90, 60); if (Math.abs(x - 30) < 30 && Math.abs(z) < 30 || Math.abs(x + 50) < 25) continue; const [px, pz] = P(x, z);
    k.p('block_far', px, pz, ry + k.r.range(-0.2, 0.2), { s: [s * k.r.range(1, 1.8), s * k.r.range(0.8, 1.3), s * k.r.range(1, 1.6)], solid: false, inst: true, abs: true, y: k.skyY || 0, cast: false, tint: k.r.pick(['#ffffff', '#e8dcc8', '#d0c8c0', '#f0e0c0']) }); }
}
// Terraced canyon walls beyond a promontory on the rim.
const ridge = (x, z) => { let s = 0, a = 0.5; for (let i = 0; i < 4; i++) { s += a * (1 - Math.abs(noise(x, z)) * 2); x = x * 2.1 + 5.3; z = z * 2.1 + 1.7; a *= 0.5; } return s; };
const terrace = h => { const q = h * 8, i = Math.floor(q), f = q - i; return (i + f * 0.35 + smooth((f - 0.45) / 0.2) * 0.65) / 8; };
function canyonDrop(x, z) {
  const out = smooth((Math.hypot(x, z) - 30) / 80), wob = ridge(x * 0.006, z * 0.006) * 90 * out;
  // the lookout juts north; side canyons bite in on either hand
  const edge = Math.max(-z - 7.5, Math.abs(x) - 30 - Math.max(0, z) * 1.5) + wob;
  if (edge <= 0) return 0;
  const near = 1 - smooth(edge / 160);
  const far = smooth((-z - 2600 + fbm(x * 0.0015, 5) * 700) / 450);
  const side = smooth((Math.abs(x) - 2200 + fbm(z * 0.002, 9) * 600) / 500);
  const n = fbm(x * 0.0022 + 7, z * 0.0022, 4) + ridge(x * 0.005, z * 0.005) * 0.25;
  const mid = smooth((n + 0.12) / 0.4) * smooth((edge - 200) / 250) * 0.85;
  const h = Math.min(1, Math.max(near, far, side, mid));
  return -(1 - terrace(h)) * 600 - smooth(edge / 2.5) * 8;
}
function tracks(k, x, z0, z1) { for (let z = z0; z < z1; z += 10) k.p('rail', x, z + 5, 0, { inst: true, cast: false }); }

export const OUTSIDE = {
  // ---------------------------------------------------------------- war
  forest(k, v) {
    k.look = 'winter'; k.amb = 'wind'; k.music = 'war'; k.surface = 'snow'; k.weather = ['snow', 2500];
    const creek = v === 'creek' || v === 'shell';
    const cz = z => Math.sin(z * 0.05) * 6;
    const base = hills(1.2, 0.03);
    const g = creek ? (x, z) => base(x, z) * 0.5 + 2.2 * smooth((Math.abs(x - cz(z)) - 3.5) / 3) : (x, z) => base(x, z) * smooth((Math.abs(z + 10) - 3) / 6);
    k.land([-30, -60, 30, 50], g, { tex: creek ? ['snow', 'gravel', 'snow'] : ['snow', 'snowroad', 'snow'], size: 500, inner: 70, center: [0, -5], dem: ['valley', 3000, 160, 0.5, 0.5, 90, 300],
      tintB: creek ? '#b8c0cc' : '#d0d0d8', mask: creek ? (x, z) => [(1 - smooth((Math.abs(x - cz(z)) - 1.2) / 1.8)) * (0.5 + fbm(x * 0.25, z * 0.25) * 1.2), 0, 1] : (x, z) => [1 - smooth((Math.abs(z + 10) - 2) / 0.8), 0, 1] });
    if (creek) k.over = { fogD: 0.02, vol: 0.015 };
    // planted ranks of pine
    for (let x = -110; x <= 110; x += 5.5) for (let z = -130; z <= 110; z += 5.5) {
      const px = x + k.r.range(-0.8, 0.8), pz = z + k.r.range(-0.8, 0.8);
      if (creek ? Math.abs(px - cz(pz)) < 8 : (Math.abs(pz + 10) < 5 || Math.abs(px - Math.sin(pz * 0.08) * 5) < 3.5)) continue;
      if (k.r() < 0.25) continue;
      const inside = Math.abs(px) < 33 && pz > -63 && pz < 53, d = Math.hypot(px, pz + 5);
      if (d > 60 && k.r() < 0.4) continue;
      k.tree(d > 55 ? 'fir_snow_lo' : k.r() < 0.6 ? 'fir_snow' : 'fir_snow2', px, pz, k.r.range(0.8, 1.25), { solid: inside ? undefined : false, thin: !inside, y: -0.2, cast: d < 45 });
    }
    const X = z => creek ? cz(z) : Math.sin(z * 0.08) * 5;
    k.scatter(30, [-40, -70, 40, 60], (x, z, i) => k.p(i % 3 ? 'snowdrift' : 'boulder', x, z, i, { s: k.r.range(0.6, 1.4), y: -0.2, solid: false }), (x, z) => Math.abs(x - X(z)) < 5 || (!creek && Math.abs(z + 10) < 4));
    const path = []; for (let z = 40; z >= -50; z -= 10) path.push([X(z), z]); k.path('main', path);
    k.at('start', X(40), 40, N); k.at('a', X(34) - 1, 34, N); k.at('b', X(32) + 1, 32, N); k.at('c', X(36), 36, N);
    k.at('mid', X(0), 0, 0); k.at('far', X(-45), -45, 0); k.at('exit', X(-48), -48, N);
    if (creek) {
      k.at('start', X(14), 14, N); k.at('a', X(0) - 1.2, 0, 0.3); k.at('b', X(-1) + 1.2, -1, -0.3); k.at('c', X(4), 4, N); k.at('d', X(-3) - 0.5, -3, 0);
      for (let i = 0; i < 6; i++) k.at('g' + (i + 1), X(-4 + i * 1.6) + 7.5, -4 + i * 1.6, W);
      k.path('main', [[X(14), 14], [X(6), 6], [X(0), 0]]); k.path('away', [[X(0), 0], [X(-20), -20], [X(-55), -55]]);
      k.reach = 22;
      if (v === 'shell') { k.over = { fogD: 0.03, fog: '#6a6a6a', sat: 0.5 }; k.music = 'dread'; for (let i = 0; i < 5; i++) k.emit('smoke', k.r.range(-20, 20), 2, k.r.range(-30, 10), { size: [3, 10], col: [0.2, 0.2, 0.2], rate: 2 }); k.crowd('gi', 10, [-3, -12, 3, 10], { pose: 'cower' }); }
    } else {
      k.at('road', X(-10), -10, N); k.at('ditch', X(-15), -15, 0); k.spot('ditchspot', X(-15) + 2, -15, 0.5);
      k.tree('fir_snow', X(-30) + 2.5, -30, 1.1); k.at('tree', X(-30) + 1.6, -30, W); k.spot('treespot', X(-30) + 2.2, -30, 1.4);
      k.p('atgun', 16, 22, 2.2); k.spot('gun', 15, 22, 1.2); k.p('tank', 26, 5, -2.6, { tint: '#c8c8c8' });
      k.box(['burnt', {}], 19, g(19, 18) - 0.05, 18, 2, 0.12, 7, { ry: 2.2, solid: false, weather: false });
      k.reach = 60;
    }
  },

  march(k) {
    k.look = 'wintersun'; k.amb = 'march'; k.music = 'war'; k.surface = 'snow'; k.weather = ['snow', 800];
    const g = (x, z) => fbm(x * 0.02, z * 0.02) * 0.6 * smooth((Math.abs(x) - 7) / 8) + Math.max(0, Math.abs(x) - 30) * 0.35 + fbm(x * 0.01, z * 0.01) * 20 * smooth((Math.abs(x) - 30) / 60);
    k.land([-14, -110, 14, 70], g, { tex: ['snow', 'snowroad', 'rock'], size: 700, inner: 120, center: [0, -20], mask: road(5, 1.5), dem: ['valley', 4000, 200, 0.5, 0.5, 200, 500] });
    k.p('cottage', -16, 62, E); k.emit('smoke', -14, 7, 64, {});
    for (let i = 0; i < 6; i++) { k.shrub(-8.3 - (i % 2), 50 + i * 1.7, 1.5, '#c0b8b0', 7); k.shrub(-8.6 - (i % 2), 50.5 + i * 1.7, 1.2, '#a09890', 7); } k.spot('shrubs', -7.5, 54, 1);
    k.at('start', -2, 60, N); k.at('a', -3, 56, N); k.at('b', 2, 55, W); k.at('c', -1, 52, N);
    k.path('main', [[-2.5, 56], [-2.5, 20], [-2.5, -20], [-2.5, -60], [-2.5, -100]]);
    k.crowd('pow', 46, [-5, -110, -0.5, 70], { march: -1, pose: 'surrenderWalk' });
    for (let i = 0; i < 6; i++) k.mover(i % 3 === 1 ? 'tank' : 'truck', [[3, 0, -260], [3, 0, 200]], { speed: 7, phase: i / 6 });
    k.p('farmhouse', -26, -25, E); k.at('d', -19.5, -24.5, E); k.spot('farm', -13, -25, 2);
    for (let i = 0; i < 4; i++) k.p('dragontooth', 12, 30 - i * 30, E);
    k.p('tank', -11, 10, 0.7, { tint: '#403830' }); k.emit('smoke', -11, 3, 10, { size: [1.5, 7], col: [0.15, 0.15, 0.15] });
    k.poles(Array.from({ length: 12 }, (_, i) => [8, 130 - i * 30]));
    k.p('moviecam', -7, -80, E); k.at('e', -8, -79, E); k.at('f', -8, -81.2, E); k.p('signpost', 7, -78, -0.5); k.sign('DEUTSCHES\nREICH', 7 - 0.05, 2.1 + g(7, -78), -77.9, -0.5, 1.3, 0.55);
    k.emit('plume', -150, 20, -400, { size: [10, 50] });
    forest(k, 260, [-160, -260, 160, 160], ['fir_snow', 'fir_snow2'], (x, z) => Math.abs(x) < 22 || (Math.abs(x + 26) < 10 && Math.abs(z + 25) < 10));
    k.at('mid', -2.5, -20, N); k.at('far', -2.5, -80, N); k.at('exit', -2.5, -100, N); k.reach = 200;
    k.stops = [[-2.5, 20], [-2.5, -25], [-2.5, -80]];
  },

  railyard(k, v) {
    const dresden = v === 'dresden', camp = v === 'camp', noon = v === 'noon';
    k.look = dresden ? 'golden' : noon ? 'wintersun' : 'night'; k.amb = 'yard'; k.music = dresden ? 'dresden' : noon ? 'hope' : 'war'; k.surface = 'gravel';
    if (!dresden && !noon) { k.over = { fogD: 0.02, exposure: 1.7 }; k.weather = ['snow', 1500]; }
    if (dresden) k.over = { sun: [150, 13], fogD: 0.0022 };
    ground(k, dresden ? ['gravel', { tint: '#b0a8a0' }] : ['gravel', { tint: '#8a8a90' }], 900);
    k.bounds = [-9, -45, 12, 40];
    for (const x of [-22, -17, -12, -6, 16, 21, 26]) tracks(k, x, -200, 150);
    const cars = camp || noon ? (noon ? 4 : 2) : 9;
    for (let i = 0; i < cars; i++) k.p('boxcar', -6, 4 - i * 9.4 + (cars > 4 ? 30 : 0), 0, { tint: k.r.pick(['#ffffff', '#d8c8c0', '#c0b0a8']) });
    const z0 = cars > 4 ? 4 - 3 * 9.4 + 30 : 4;
    k.spot('car', -4.4, z0, 1.8); k.sign('80  Mann\nUSA  12.44', -4.42, 2.6, z0 + 2.2, E, 1.3, 0.6, { bg: null, fg: '#6a9ae8', font: 'cursive' });
    k.p('loco', -6, z0 - (cars > 4 ? 5 : cars - 1) * 9.4 - 18, N); k.emit('steam', -6, 4.6, z0 - (cars > 4 ? 5 : cars - 1) * 9.4 - 23, { size: [1.5, 6], rate: 4, a: 0.4 });
    if (!dresden) for (const z of [z0 + (cars > 4 ? 28 : 0), z0 - 9.4]) k.sign('', -4.43, 3.3, z - 2.5, E, 1.6, 0.5, { stripe: true });
    if (!camp && !noon) {
      for (let i = 0; i < 8; i++) if (!dresden || i > 6 || i < 1) k.p('boxcar', 16, 40 - i * 9.4 - 4, 0, { inst: true });
      for (let i = 0; i < 6; i++) k.p('boxcar', -17, 20 - i * 9.4, 0, { inst: true });
    }
    if (v === undefined || v === 'night') {
      // the guards' heaven on wheels
      k.box(['planks', {}], 14.4, 1.3, -6.8, 0.05, 2.3, 2.2, { solid: false }); k.sign('', 14.36, 2.45, -6.8, W, 2.0, 2.2, { art: 'heaven', glow: 2.2 });
      k.light(13, 2.5, -6.8, '#ffa050', 14, 16, { live: true, flicker: 1 }); k.spot('heaven', 11.5, -6.8, 2); k.emit('smoke', 16, 4.3, -8, { k: 0.3 });
      for (let i = 0; i < 6; i++) { const z = 30 - i * 13; k.p('lamppole', 6, z, i % 2 ? E : W); k.light(6 + (i % 2 ? 1.2 : -1.2), 5.6, z, '#ffd8a0', 14, 20, { live: true }); k.emit('glow', 6 + (i % 2 ? 1.2 : -1.2), 5.7, z, { color: '#ffd8a0', size: 1.6, k: 0.5 }); k.emit('beam', 6 + (i % 2 ? 1.2 : -1.2), 5.7, z, { color: '#ffd8a0', r0: 0.2, r1: 3.5, len: 5.7, k: 0.05 }); }
      k.crowd('pow', 30, [-3, -40, 10, 35], { pose: 'mourn' }); k.crowd('guard', 5, [-3, -30, 10, 30], { pose: 'idle', torch: true });
      for (let i = 0; i < 3; i++) { k.p('coach', 60, -60 - i * 19, 0, { tint: '#ffffff', solid: false }); }
    }
    if (camp || noon) {
      k.p('boxcar', -6, 13.4, 0); k.sign('', -4.43, 2.45, 13.4, E, 2.0, 2.2, { art: 'heaven', glow: camp ? 2.2 : 0.7 }); k.spot('heaven', -4.3, 13.4, 2);
      if (camp) k.light(-3, 2.5, 13.4, '#ffa050', 12, 14, { live: true });
      k.p('lamppole', 6, -8, W, { s: 1.3 }); if (camp) { k.light(4.4, 7.3, -8, '#ffe0b0', 40, 30, { live: true, pri: 3 }); k.emit('glow', 4.4, 7.4, -8, { color: '#ffe0b0', size: 2.5, k: 0.5 }); k.emit('beam', 4.4, 7.4, -8, { color: '#ffe0b0', r0: 0.3, r1: 6, len: 7.4, k: 0.08 }); }
      if (camp) { k.p('coathpile', 4, -6); k.p('coathpile', 7, -10, 1); k.p('coathpile', 3, -11, 2); }
      k.spot('coats', 4, -6, 1); k.spot('weeds', -3.5, 22, 0.3);
      for (let i = 0; i < 20; i++) k.p('fence', 14, -40 + i * 4, E, { inst: true, solid: false });
      for (let i = 0; i < 12; i++) k.p('shed_far', 30 + (i % 3) * 14, -60 + (i / 3 | 0) * 30, 0, { inst: true, solid: false });
      k.p('watchtower', 18, -30, 0, { solid: false });
    }
    if (dresden) { skyline(k, 210, -40, -E + 0.2, 1.3); k.p('depot', -36, 0, E, { s: 1.3, solid: false }); k.p('depot', -36, -60, E, { solid: false }); for (let z = -60; z < 60; z += 20) k.p('lamppole', 8, z, W); k.crowd('pow', 18, [-3.5, -10, 2, 25], { face: [10, 0] }); }
    else for (let i = 0; i < 8; i++) k.p('shed_far', -60 - (i % 2) * 15, -80 + i * 25, 0, { inst: true, solid: false });
    k.at('start', -2.5, z0 + 1, E); k.at('a', 2, z0 - 4, -1.2); k.at('b', 3, z0 + 3, -1.8); k.at('c', 0, z0 - 8, 0.5); k.at('d', 5, z0, W); k.at('exit', 10, -20, E); k.at('mid', 3, -5, 0);
    if (!camp && !noon && !dresden) k.at('start', 2, 20, N);
  },

  camp(k, v) {
    const noon = v === 'noon';
    k.look = noon ? 'wintersun' : 'night'; k.over = noon ? { snow: 0.3, sun: [60, 35] } : { fogD: 0.022, exposure: 1.8, sunI: 1.1 }; k.amb = noon ? 'wind' : 'night'; k.music = noon ? 'hope' : 'war'; k.surface = noon ? 'dirt' : 'snow';
    if (!noon) k.weather = ['snow', 1200];
    k.land([-16, -60, 16, 50], (x, z) => fbm(x * 0.05, z * 0.05) * 0.15, { tex: noon ? ['mud', 'snow', 'rock'] : ['snow', 'snowroad', 'rock'], tintB: noon ? '#ffffff' : '#a09890', size: 500, inner: 70, mask: (x, z) => [noon ? smooth(fbm(x * 0.1, z * 0.1) * 3) : 1 - smooth((Math.abs(x) - 3) / 3), 0, 1] });
    for (let z = -60; z < 52; z += 4) { if (Math.abs(z) > 3) k.p('fence', -12, z, E, { inst: true, solid: false }); k.p('fence', 12, z, E, { inst: true, solid: false }); }
    k.wall(-12, 0, 0.3, 120); k.wall(12, 0, 0.3, 120);
    for (let i = 0; i < 70; i++) { const s = i % 2 ? 1 : -1, x = s * (24 + (i >> 1) % 5 * 13), z = -150 + ((i >> 1) / 5 | 0) * 32 + (i % 3) * 3; k.p('shed_far', x, z, 0, { inst: true, solid: false, cast: false }); }
    for (const [x, z] of [[-18, 30], [18, -10], [-18, -50]]) { k.p('watchtower', x, z, 0, { solid: false }); if (!noon) { k.emit('glow', x + 1, 7.4, z + 2, { color: '#fff0d0', size: 4, k: 2 }); k.light(x * 0.5, 8, z, '#c8d8ff', 25, 30, { live: true }); } }
    // British compound at the north end
    k.p('shed', 0, -52, 0, { s: [1.3, 1.1, 1] }); k.p('shed', -7.5, -22, E, { s: [0.7, 0.9, 0.4] });
    k.sign('', 0, 1.2, -41.9, 0, 1.5, 2.4, { art: 'doorway', glow: 2.4, id: 'doorlight', hidden: !noon });
    if (!noon) { k.emit('sparks', 1.56, 6.3, -47, { rate: 20 }); k.emit('sparks', -1.56, 6.3, -57, { rate: 14 }); k.light(0, 2, -40, '#ffa050', 14, 16, { live: true, pri: 2 }); }
    else for (let i = 0; i < 2; i++) k.p('cart', 4 + i * 2.5, -30 - i * 3, 0.4 + i);
    k.spot('door', 0, -41.5, 1.3); k.spot('hut', -3.4, -22, 1.3);
    k.p('latrine', 8, 10, W); k.spot('latrine', 7, 10, 1);
    k.box('darkplanks', 11, 0, 18, 0.3, 3, 8); k.sign('PLEASE LEAVE\nTHIS LATRINE AS\nTIDY AS YOU\nFOUND IT!', 10.83, 1.8, 18, W, 3.2, 1.8, { bg: null, fg: '#ff80b0', font: '"Comic Sans MS", "Marker Felt", cursive', emit: 0.6 }); k.spot('notice', 10.5, 18, 1.8);
    k.p('wtable', 5, 30, 0); k.p('ledger', 5, 30, 0.2, { y: 0.775 }); k.spot('ledger', 5, 30, 0.9); k.p('lamppole', 6.5, 31, W); if (!noon) k.light(5.3, 5.5, 31, '#ffd8a0', 14, 16, { live: true });
    k.box('boards', 5, 2.6, 30, 3, 0.1, 2.5, { solid: false }); k.p('wchair', 5, 29.3, 0, { solid: false }); k.on('lantern', 5.5, 30.1, 0.775); for (const [x, z] of [[3.6, 29], [6.4, 29], [3.6, 31], [6.4, 31]]) k.box('planks', x, 0, z, 0.1, 2.6, 0.1, { solid: false });
    k.at('start', 0, 44, N); k.at('a', -13, 22, E, { out: true }); k.at('rus', -13, 0, E, { out: true }); k.at('wire', -11.3, 0, W); k.spot('wirespot', -11.8, 0, 1.3);
    for (let i = 0; i < 6; i++) k.extra('russian', -14 - (i % 2) * 2, 14 + i * 5 - (i > 2 ? 40 : 0), E, 'mourn');
    k.at('b', 5, 29, 0); k.at('c', 1.5, 26, -1); k.at('d', -1, -36, 0); k.at('e', -2.5, -22, E); k.at('mid', 0, -10, N); k.at('far', 0, -38, N); k.at('exit', 0, 46, 0);
    for (let i = 0; i < 8; i++) k.at('q' + (i + 1), -3.5 + i, -39 + (i % 2) * 0.8, 0);
    k.path('main', [[0, 44], [0, 20], [0, -10], [0, -34]]); k.reach = 100;
    if (noon) k.box(flat('#2a2018'), 0, 0.0, -30, 20, 0.16, 0.12, { solid: false, weather: false });
  },

  dresden(k, v) {
    k.look = v === 'dawn' ? 'dusk' : 'golden'; k.over = v === 'dawn' ? { sun: [0, 8], sunI: 1.2, lit: 0 } : { sun: [160, 16], fogD: 0.0028, sunI: 3.6 }; k.amb = 'city40'; k.music = 'dresden'; k.surface = 'stone';
    ground(k, 'cobble', 700);
    k.bounds = [-8.5, -95, 8.5, 60];
    for (const s of [-1, 1]) k.box('pavement', s * 7.5, 0, -20, 4, 0.14, 190, { solid: false });
    k.plat(-7.5, -20, 4, 190, 0.14); k.plat(7.5, -20, 4, 190, 0.14);
    const F = ['facade_a', 'facade_b', 'facade_c', 'facade_d'];
    for (let i = 0; i < 16; i++) for (const s of [-1, 1]) { const z = 70 - i * 12; if (i === 7) continue; k.p(F[(i * 3 + (s > 0 ? 1 : 0)) % 4], s * 9.5, z, -s * E, { solid: false, inst: true, tint: k.r.pick(['#ffffff', '#f4ece0', '#e8e4e0']) }); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { k.p(F[i], s * (27 + i * 12), -20, 0, { solid: false, inst: true }); k.p(F[(i + 2) % 4], s * (27 + i * 12), -8, N, { solid: false, inst: true }); }
    for (let z = 60; z > -100; z -= 18) for (const s of [-1, 1]) k.p('streetlamp', s * 6, z + (s > 0 ? 9 : 0), 0, { inst: true, solid: 0.3 });
    for (const x of [-1.6, -0.2]) k.box(flat('#555555', 0.3, 1), x + 0.9, 0, -20, 0.08, 0.02, 260, { solid: false });
    k.mover('tram', [[0, 0, -220], [0, 0, 160]], { speed: 6, phase: 0.3 });
    k.p('trafficlight', 6, -7.5, 0); k.spot('corner', 5.5, -7, 1.5);
    k.p('frauenkirche', 10, -175, 0.4, { solid: false, s: 1.1 }); k.p('hofkirche', -70, -230, 0.5, { solid: false, cast: false }); k.p('spire', 110, -60, -1.2, { solid: false, cast: false }); k.p('palace', -120, -14, E, { solid: false, cast: false });
    k.p('statue', -7, -60, E, { s: 1.3 }); k.box('sandstone', -7, 0, -60, 2.2, 1.2, 2.2); k.items[k.items.length - 1].y = 1.2;
    k.p('horsestatue', 0, -112, 0.6, { s: 1.6, y: 2.5, solid: false }); k.box('sandstone', 0, 0, -112, 4, 2.5, 5, { solid: false });
    for (let i = 0; i < 30; i++) k.p('block_far', k.r.range(-200, 200), k.r.range(-320, -200), k.r(), { inst: true, solid: false, cast: false, s: 1.5 });
    if (v !== 'dawn') { k.crowd('civ40', 22, [-8.5, -80, -6.3, 55], { face: [0, null] }); k.crowd('civ40', 22, [6.3, -80, 8.5, 55], { face: [0, null] }); }
    else k.crowd('civ40', 6, [6, -40, 8, -30], { face: [12, -35] });
    k.at('start', 3, 50, N); k.at('a', 2, 52, N); k.at('b', 4, 52.5, N); k.at('c', 4.5, 47, N); k.at('d', 6.8, -6.5, W);
    k.path('main', [[3, 50], [3, 20], [3.5, -6], [3, -40], [3, -88]]); k.stops = [[3, 22], [4, -6.5], [3, -55]];
    k.at('mid', 3, -6, N); k.at('far', 3, -85, N); k.at('exit', 3, -90, N); k.reach = 200;
    k.sign('Konditorei', -9.2, 4.0, 34, E, 3, 0.5, { bg: '#2a1e18', fg: '#d8b060' }); k.sign('Apotheke', 9.2, 4.0, 10, W, 3, 0.5, { bg: '#1e2a20', fg: '#e0d0a0' });
  },

  stockyard(k, v) {
    const ruin = v === 'ruin', may = v === 'may';
    k.look = ruin ? 'ash' : may ? 'may' : 'dusk'; k.amb = ruin ? 'ash' : may ? 'birds' : 'wind'; k.music = ruin ? 'lament' : may ? 'hope' : 'war'; k.surface = 'dirt';
    if (ruin) k.weather = ['ash', 1500];
    k.land([-40, -50, 40, 45], (x, z) => fbm(x * 0.04, z * 0.04) * 0.25, { tex: ruin ? ['burnt', 'rubble', 'rubble'] : may ? ['debris', 'dirt', 'rubble'] : ['dirt', 'mud', 'rock'], size: 600, inner: 60, tintA: may ? '#d0c8c0' : '#ffffff',
      mask: ruin || may ? undefined : (x, z) => [Math.max(1 - smooth((Math.abs(x + Math.sin(z * 0.1)) - 2.5) / 2), smooth(fbm(x * 0.08, z * 0.08) * 3 - 0.3)), 0, 1] });
    k.p(ruin || may ? 'hogbarn_ruin' : 'hogbarn', 0, -25, 0, { solid: false }); k.wall(0, -25, 14, 22);
    if (!ruin && !may) { k.sign('5', 0, 4.3 + k.h(0, -25), -25 + 11.3, 0, 1.5, 1.2, { bg: '#d8d0b8', fg: '#1a1a1a' }); k.spot('five', 0, -13.5, 3.5); }
    k.spot('barn', 0, -13.3, 1.5);
    for (const [x, z, r] of [[-30, -20, E], [30, -15, W], [-28, 25, E], [32, 28, W]]) k.p(ruin || may ? 'ruin_b' : 'hogbarn', x * 1.25, z, r, { solid: false, s: ruin || may ? 1.2 : 0.9 });
    if (!ruin && !may) {
      for (const [x, z] of [[-37.5, -20], [37.5, -15], [-35, 25], [40, 28]]) k.wall(x, z, 20, 12.6);
      k.spot('shedA', -27, -20, 1.5); k.spot('shedB', 27, -15, 1.5); k.spot('shedC', -24.5, 25, 1.5);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { k.p('penfence', s * 8, -6 + i * 4, E, { inst: true }); k.p('penfence', s * 16, -6 + i * 4, E, { inst: true }); }
      for (const s of [-1, 1]) for (const z of [-8, 4, 16]) for (const x of [10, 14]) k.p('penfence', s * x, z, 0, { inst: true });
      k.p('cart', 2, 20, N, { id: 'cart' }); k.spot('cart', 2, 20, 1);
      k.skyY = -5; skyline(k, 0, -360, 0, 1.2); k.p('bridge', -150, -270, E, { y: -3, abs: true, s: 1.2, solid: false, cast: false }); k.over = { sun: [180, 5], lit: 0, fogD: 0.004, exposure: 1.5, sunI: 2 };
      k.emit('water', 0, -2.5, -400, { w: 1400, d: 440 });
      k.terrain.outer = (x, z) => -5 * smooth((-z - 170) / 20);
      k.p('latrine', 0, -40, N, { solid: false });
    } else {
      k.scatter(40, [-60, -70, 60, 60], (x, z, i) => k.p(i % 3 ? 'heap_b' : 'heap_a', x, z, i, { s: k.r.range(0.7, 1.5), solid: 0.6 }), (x, z) => Math.abs(x) < 10 || (Math.abs(x) < 12 && z < -10));
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; k.p(i % 2 ? 'ruin_c' : 'ruin_a', Math.cos(a) * 90, Math.sin(a) * 90, -a - E, { s: 1.6, solid: false }); }
      k.p('ruin_dome', 60, -260, 0, { s: 1.5, solid: false });
      k.box('concrete', 14, -0.2, 5, 3, 0.6, 4, { solid: false }); k.box(flat('#050505'), 14, 0.4, 5, 1.6, 0.02, 2.4, { solid: false });
      for (let i = 0; i < 4; i++) k.box(['concrete', { tint: '#555555' }], 14, 0.4, 6.05 - i * 0.3, 1.6, 0.03 + 0.0, 0.12, { solid: false });
      k.box(['rust', {}], 15.3, 0.4, 5, 0.08, 1.6, 2.4, { solid: false }); k.spot('hatch', 14, 5, 0.6);
      if (ruin) { for (let i = 0; i < 6; i++) k.emit('plume', k.r.range(-200, 200), 0, k.r.range(-250, -100), {}); for (let i = 0; i < 4; i++) k.emit('smoke', k.r.range(-30, 30), 0.5, k.r.range(-40, 30), { size: [1, 6], col: [0.25, 0.23, 0.22] }); }
      if (may) { k.p('wagon', 4, 6, 0.3); k.at('h1', 4 + Math.sin(0.3) * 3.6 - 0.6, 6 + Math.cos(0.3) * 3.6, 0.3); k.at('h2', 4 + Math.sin(0.3) * 3.6 + 0.7, 6 + Math.cos(0.3) * 3.6 - 0.2, 0.3);
        k.circ(5.1, 9.4, 1.3); k.at('bed', 3.8, 5.4, 0.3, { y: 1.05, seat: true, pose: 'lie' }); k.spot('horses', 5.1, 10.5, 1.5); k.spot('wagon', 4, 6, 1.4);
        k.p('owl', 4.2, 6.5, 0, { y: 1.0, solid: false }); k.p('camera', 3.7, 6.6, 0, { y: 1.05, solid: false }); }
    }
    k.at('start', 0, 36, N); k.at('a', -1.5, 30, 0.3); k.at('b', 1.5, 30, -0.3); k.at('c', 0, -10, 0); k.at('mid', 0, 5, 0); k.at('exit', 0, 42, 0);
    for (let i = 0; i < 4; i++) k.at('q' + (i + 1), 10 + i * 0.9, 12 + (i % 2) * 0.4, -0.5);
    if (may) { k.at('start', 1.5, 6, E); k.at('a', 3.2, 11.5, 1.8); k.at('b', 7, 11.5, -1.8); }
  },

  ruins(k, v) {
    const may = v === 'may', dig = v === 'dig';
    k.look = may ? 'may' : dig ? 'overcast' : 'ash'; k.over = dig ? { wet: 0, sat: 0.6, fogD: 0.012 } : {}; k.amb = may ? 'birds' : 'ash'; k.music = may ? 'hope' : 'lament'; k.surface = 'gravel';
    if (!may && !dig) k.weather = ['ash', 2000];
    const lane = z => Math.sin(z * 0.04) * 8;
    const g = (x, z) => { const d = Math.abs(x - lane(z)); const mound = (fbm(x * 0.035, z * 0.035) * 0.5 + 0.5) * 9 + Math.sin(z * 0.12 + x * 0.05) * 1.2;
      return may || dig ? mound * smooth((d - 4) / 10) * (dig ? smooth((Math.hypot(x, z) - 18) / 15) : 1) : mound * (0.25 + 0.75 * smooth((d - 2) / 14)) + fbm(x * 0.3, z * 0.3) * 0.25; };
    k.land([-22, -90, 22, 70], g, { tex: may ? ['debris', 'dirt', 'rubble'] : ['rubble', 'burnt', 'debris'], tintA: may ? '#c8c0b8' : '#e0dcd8', size: 600, inner: 100, center: [0, -10], res: 160, mask: (x, z) => [may ? 1 - smooth((Math.abs(x - lane(z)) - 3) / 2) : smooth(fbm(x * 0.06, z * 0.06) * 3 + 0.3), 0, 1] });
    k.scatter(may ? 30 : 46, [-70, -140, 70, 110], (x, z, i) => k.p(['ruin_a', 'ruin_b', 'ruin_c'][i % 3], x, z, k.r() * 6.28, { y: -1, s: k.r.range(0.8, 1.4), solid: 0.5 }), (x, z) => Math.abs(x - lane(z)) < 13 || (dig && Math.hypot(x, z) < 26));
    k.scatter(70, [-40, -100, 40, 80], (x, z, i) => k.p(i % 4 ? 'heap_b' : 'bricks', x, z, i, { s: k.r.range(0.6, 1.6), y: -0.2, solid: false, inst: true, thin: true }), (x, z) => Math.abs(x - lane(z)) < 4 || (dig && Math.hypot(x, z) < 8));
    k.scatter(10, [-40, -100, 40, 80], (x, z) => k.tree('tree_burnt', x, z, 1.2), (x, z) => Math.abs(x - lane(z)) < 6 || Math.hypot(x, z) < 15);
    k.p('ruin_dome', -90, -260, 0.5, { s: 1.6, solid: false, abs: true, y: 0 });
    for (let i = 0; i < 16; i++) k.p('ruin_c', k.r.range(-250, 250), k.r.range(-300, -150), k.r() * 6, { s: 2.2, solid: false, inst: true, abs: true, y: 0, cast: false });
    const path = []; for (let z = 60; z >= -80; z -= 10) path.push([lane(z), z]); k.path('main', path);
    k.at('start', lane(60), 60, N); k.at('a', lane(56) + 1, 56, N); k.at('b', lane(55) - 1, 55, N); k.at('mid', lane(-10), -10, N); k.at('far', lane(-75), -75, N); k.at('exit', lane(-82), -82, N); k.reach = 200;
    k.stops = [[lane(20), 20], [lane(-20), -20], [lane(-60), -60]];
    if (!may && !dig) { for (let i = 0; i < 8; i++) k.emit('plume', k.r.range(-250, 250), 0, k.r.range(-350, -120), {}); for (let i = 0; i < 6; i++) { const z = 40 - i * 22, x = lane(z) + (i % 2 ? 9 : -9); k.emit('smoke', x, g(x, z), z, { size: [1.5, 8], col: [0.2, 0.18, 0.17] }); if (i % 2) k.emit('sparks', x, g(x, z) + 0.3, z, { rate: 6, spread: 1 }); }
      for (let i = 0; i < 2; i++) k.mover('fighter', [[-400, 45 + i * 8, -60 + i * 30], [400, 35 + i * 8, 20 + i * 30]], { speed: 90, phase: i * 0.08, id: 'f' + i, hidden: true, roll: 0.3 });
      k.crowd('pow', 10, [-3, -80, 3, 60], { march: -1, lane: true, pose: 'limp' }); }
    if (may) { k.p('pole', lane(0) + 5, 0, 0); k.p('saber', lane(0) + 5, 0.5, 0, { y: 1.5, rx: -1.57, solid: false, id: 'saber' }); k.spot('saber', lane(0) + 4.6, 0.3, 1.6); k.at('c', lane(25) + 2, 25, 0); k.p('pram', lane(25) + 2, 26, 0); }
    if (dig) {
      k.p('mine', 0, 0, 0, { s: 1.3 }); k.circ(0, 0, 2.2); k.spot('mine', 0, 2.6, 0.6);
      for (const [x, z] of [[-11, -6], [10, -8], [12, 7], [-10, 9]]) { k.p('mine', x, z, x, { s: 0.9 }); k.circ(x, z, 1.6); k.extra('pow', x + 2.4, z, W, 'dig'); k.extra('pow2', x - 2.3, z + 0.5, E, 'dig'); }
      k.p('wheelbarrow', 4, 4, 1); k.p('wheelbarrow', -5, -3, 2); k.p('barricade', lane(40), 40, 0); k.p('teapot1', 6, -12, 0, { s: 2, y: 0.0 }); k.spot('teapot', 6, -12, 0.4);
      k.at('start', 0, 16, N); k.at('a', 2.8, 1.5, -1.8); k.at('b', -2.8, 2, 2); k.at('c', 6, -10.5, 0); k.at('mid', 0, 5, N); k.reach = 25;
      for (let i = 0; i < 4; i++) k.at('q' + (i + 1), -3 + i * 1.2, -16, 0.6);
    }
  },

  field(k, v) { // beetfield near Halle / Carolina hillside / golf / garden
    k.surface = 'grass';
    if (v === 'golf') {
      k.look = 'summer'; k.over = { sat: 0.95 }; k.amb = 'birds'; k.music = 'ilium';
      const hl = flatten(hills(4, 0.012), -15, -15, 15, 15, 25), g = (x, z) => { const d = Math.hypot((x + 60) / 25, (z + 70) / 15); return hl(x, z) * smooth((d - 1) / 0.6) - 2 * (1 - smooth((d - 0.7) / 0.5)) + (d > 1 ? 0.5 * (1 - smooth((d - 1) / 0.6)) : 0); };
      k.land([-20, -20, 20, 20], g, { tex: ['grass', 'drygrass', 'rock'], tintA: '#98b890', tintB: '#fff0e0', size: 800, inner: 50, res: 160, far: ['aerial', 2, 80, 250], dem: ['valley', 4000, 90, 0.5, 0.5, 120, 400], mask: (x, z) => [1 - smooth((Math.hypot(x - 14, (z + 8) * 1.4) - 3) / 0.8), 0, Math.hypot(x, z) < 9 ? 1.2 : Math.abs(x - z * 0.3) < 14 && z < 0 ? 1.05 + (Math.floor(z / 6) % 2 ? 0.08 : 0) : 0.85] });
      k.p('villa', -70, 60, 2.4, { solid: false, s: 1.5 }); k.emit('water', -60, -0.5, -70, { w: 50, d: 30, color: '#2a4048' });
      k.p('golfflag', 0, -3); k.spot('cup', 0, -3, 0.3); k.at('start', 0, -0.5, N); k.at('a', 3, -4, W); k.at('b', -3, -5, E); k.at('c', 4, 0, -1.8);
      forest(k, 160, [-180, -180, 180, 180], ['tree_a', 'tree_b', 'fir'], (x, z) => Math.hypot(x, z) < 40 || (Math.abs(x - z * 0.3) < 22 && z < 0 && z > -160) || Math.hypot((x + 60) / 30, (z + 70) / 20) < 1 || Math.hypot(x + 70, z - 60) < 15, 1.2, 2); return;
    }
    if (v === 'garden') {
      k.look = 'dream'; k.amb = 'birds'; k.music = 'dream'; k.weather = ['petals', 400];
      const pth = z => Math.sin(z * 0.08) * 8;
      k.land([-30, -40, 30, 40], hills(0.8, 0.03), { tex: ['grass', 'gravel', 'rock'], tintA: '#c8e8a0', size: 500, inner: 50, mask: (x, z) => [1 - smooth((Math.abs(x - pth(z)) - 1.8) / 0.8), 0, 1] });
      for (let i = 0; i < 9; i++) { const z = 30 - i * 8, x = pth(z) + (i % 2 ? 6 : -6); k.tree('tree_b', x, z, 1.1, { leaf: '#e8f0b0' }); for (let j = 0; j < 6; j++) k.p('pear', x + k.r.range(-2, 2), z + k.r.range(-2, 2), 0, { y: k.r.range(3.6, 5), s: 2.5, solid: false }); if (i === 2 || i === 5) k.spot('pear' + (i === 2 ? 1 : 2), x + (i % 2 ? -2 : 2), z, 3.5); }
      forest(k, 90, [-120, -120, 120, 120], ['tree_a', 'tree_b'], (x, z) => Math.abs(x) < 28 && Math.abs(z) < 45, 1.3, 2.2, { leaf: '#f0e0c0' });
      k.shrubs = []; for (let i = 0; i < 50; i++) { const z = k.r.range(-45, 45), x = pth(z) + (k.r() < 0.5 ? -1 : 1) * k.r.range(3.5, 20); k.shrubs.push([x, z, k.r.range(0.8, 1.5), k.r.pick(['#ffffff', '#ffc0d0', '#fff0a0'])]); }
      for (let i = 0; i < 4; i++) k.p('statue', pth(20 - i * 15) + (i % 2 ? -4 : 4), 20 - i * 15, i, { s: 1.1 });
      for (let i = 0; i < 6; i++) { const z = 24 - i * 10; k.p('doric', pth(z) + (i % 2 ? 9 : -9), z, 0, { s: [1, i % 3 ? 1 : 0.6, 1] }); }
      k.grass = [2200, [-30, -40, 30, 40], '#e0ffc0', (x, z) => Math.abs(x - pth(z)) < 2.2, [2, 4]];
      const path = []; for (let z = 32; z >= -32; z -= 8) path.push([pth(z), z]); k.path('main', path);
      k.at('start', pth(32), 32, N); k.at('a', pth(10) + 3, 10, W); k.at('b', pth(0) - 3, 0, E); k.at('c', pth(-20), -20, 0); k.at('far', pth(-30), -30, 0); k.cam.dist = 9; k.cam.h = 4; return;
    }
    if (v === 'hill') {
      k.look = 'summer'; k.amb = 'birds'; k.music = 'hope';
      const g = (x, z) => -z * 0.12 + fbm(x * 0.03, z * 0.03) * 1.5;
      k.land([-30, -30, 30, 30], g, { tex: ['grass', 'drygrass', 'grass'], tintA: '#b8c8a8', tintB: '#c0c8a0', size: 700, inner: 50, far: ['aerial', 2, 60, 200], dem: ['valley', 4000, 120, 0.5, 0.5, 80, 300], mask: (x, z) => [smooth(fbm(x * 0.05, z * 0.05) * 2.5 + 0.2) * 0.8, 0, 1] });
      k.p('organ', 0, -8, 0); k.p('altar', 2, -9, -0.2); k.spot('organ', 0, -8, 1.1); k.spot('altar', 2, -9, 1.2); k.at('keys', 0, -7.3, N);
      k.at('a', 3, -8, -0.3); k.crowd('gi', 18, [-6, -4, 6, 4], { face: [1, -8], pose: 'sitGround' });
      for (let i = 0; i < 6; i++) k.p('armytent', -25 + (i % 3) * 7, 15 + (i / 3 | 0) * 9, 0.3);
      k.at('b', 14, 6, -2); k.at('start', -3, -5, 2.6);
      forest(k, 160, [-160, -160, 160, 160], ['fir', 'tree_a', 'tree_b'], (x, z) => Math.hypot(x, z) < 40, 1, 1.6);
      k.grass = [2600, [-30, -30, 30, 30], '#d0d8b0', null, [2, 5], 0.75]; return;
    }
    // beetfield in the rain
    k.look = 'overcast'; k.amb = 'rain'; k.music = 'author'; k.weather = ['rain', 3000]; k.surface = 'mud';
    k.land([-35, -40, 35, 40], (x, z) => fbm(x * 0.02, z * 0.02) * 0.8 + Math.sin(x * 3) * 0.04, { tex: ['tracks', 'grass', 'rock'], tintA: '#d0e0ff', tintB: '#a0a890', size: 700, inner: 60, weather: true, far: ['aerial', 2, 80, 250], mask: (x, z) => [Math.max(smooth((Math.hypot(x, z) - 55) / 30), smooth(fbm(x * 0.08, z * 0.08) * 3 - 0.6) * 0.7), 0, 0.9 + 0.1 * Math.sin(x * 1.5)] });
    k.crowd('pow', 40, [-25, 0, -5, 25], { pose: 'idle', rows: true, ry: N }); k.crowd('russian', 30, [-25, -35, 20, -22], { pose: 'idle', rows: true, ry: 0 });
    k.crowd('redarmy', 5, [-25, -3, 20, -2], { ry: 0 });
    for (let i = 0; i < 4; i++) k.p('truck', 14 + (i % 2) * 5, 10 - (i >> 1) * 12 - 14, 0.2);
    k.spot('truck', 14, -10.5, 1.5); k.at('start', 4, 22, N); k.at('a', 5.5, 20, -2.6); k.at('b', 12, -9, 0.5); k.at('c', 8, 5, -2);
    k.p('wagon', 26, 20, -0.5, { tint: '#a08060' }); for (let i = 0; i < 6; i++) k.p(i % 2 ? 'clock' : 'bigclock', 25.6 + (i % 3) * 0.4, 19 + i * 0.4, i, { y: 1, s: i % 2 ? 0.5 : 0.25, solid: false }); k.spot('clocks', 25, 20, 1.6);
    forest(k, 80, [-200, -200, 200, 200], ['tree_a', 'tree_bare'], (x, z) => Math.hypot(x, z) < 70, 1.2, 1.8);
  },

  spring(k, v) {
    const night = v === 'night';
    k.look = night ? 'night' : 'spring'; k.amb = night ? 'night' : 'birds'; k.music = night ? 'lament' : 'spring'; k.surface = 'dirt';
    k.land([-14, -60, 14, 40], (x, z) => fbm(x * 0.03, z * 0.03) * 0.5 * smooth((Math.abs(x) - 4) / 6), { tex: ['grass', 'dirt', 'rock'], size: 600, inner: 70, mask: road(3.5, 1.5), far: ['aerial', 2, 80, 250], dem: ['valley', 4000, 100, 0.5, 0.5, 100, 300] });
    k.p('inn', -16, 10, E); k.spot('inn', -8.5, 11, 1.5);
    k.p('shed', 15, 22, W, { s: [1, 1, 0.6], tint: '#c0a080' }); k.spot('stable', 8.8, 22, 1.5);
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; k.p('villa', s * 17, -12 - (i >> 1) * 22 - (s > 0 ? 8 : 0), -s * E, { tint: k.r.pick(['#ffffff', '#f0e0d0', '#e0e8f0']) }); }
    for (let z = 36; z > -70; z -= 9) for (const s of [-1, 1]) { if (s < 0 && Math.abs(z - 10) < 9 || s > 0 && Math.abs(z - 22) < 6) continue; k.tree(k.r() < 0.5 ? 'tree_a' : 'tree_b', s * 6.5 + k.r.range(-0.5, 0.5), z, k.r.range(1.1, 1.5), { leaf: '#d8ffa0' }); }
    forest(k, 120, [-150, -180, 150, 120], ['tree_a', 'tree_b'], (x, z) => Math.abs(x) < 28 && z > -80 && z < 50, 1.3, 2);
    if (!night) { k.grass = [2800, [-14, -60, 14, 40], '#d0e8b8', x => Math.abs(x) < 4, [2, 4], 0.75]; k.p('wagon', 1.5, -8, 0.15); k.at('h1', 1.4, -4.4, 0.15); k.at('h2', 2.7, -4.6, 0.15); k.circ(2, -4.5, 1.3); k.spot('wagon', 1.5, -8, 1.5);
      k.p('penfence', -4.5, 6, E); k.at('bird', -4.5, 6, E, { y: 1.5, out: true }); k.spot('birdspot', -4.3, 6, 1.6); k.weather = ['petals', 150]; }
    else { k.light(-8, 3, 11, '#ffa050', 16, 18, { live: true }); k.light(-8, 3, 6, '#ffa050', 10, 14, { live: true }); k.emit('smoke', -19, 11.5, 12, { k: 0.2 }); k.crowd('pow', 14, [-4, -10, 4, 30], { face: [-9, 11], pose: 'mourn' }); }
    k.at('start', night ? 0 : 7, night ? 34 : 22, night ? N : W); k.at('a', -7, 12, E); k.at('b', 4, 18, W); k.at('c', -2, 0, 0.5); k.at('far', 0, -50, 0); k.path('main', [[0, 34], [0, 12], [-6, 11]]);
  },

  // ---------------------------------------------------------------- America and elsewhere
  suburb(k, v) {
    const night = v === 'night', route = v === 'route', alley = v === 'alley';
    k.look = night ? 'night' : 'day'; k.amb = night ? 'night' : 'suburb'; k.music = night ? 'eerie' : 'ilium'; k.surface = 'grass';
    if (night) {
      k.over = { sun: [-130, 35], sunI: 1.1, exposure: 1.5, vol: 0.004 };
      k.cam.reveal = { on: 'saucer', from: [5.5, 1.4, 0], at: [1.5, 5.6, -12], fov: 66, near: [5.6, 1.4, -5], up: 1.2 };
      k.land([-22, -30, 22, 14], () => 0, { tex: ['grass', 'forest', 'rock'], size: 400, inner: 50 });
      k.p('georgian', 0, 22, N); k.p('tent', -11, -6, 0, { solid: false }); k.circ(-11, -6, 0.3);
      for (let i = 0; i < 3; i++) k.p('banquet', -13 + i * 2.2, -8 + (i % 2) * 4, 0, { solid: 0.7 });
      for (let i = -5; i <= 5; i++) k.p('hedge', i * 4.2, -32, 0, { solid: false }); for (let i = 0; i < 11; i++) for (const s of [-1, 1]) k.p('hedge', s * 23.5, -30 + i * 4.2, E, { solid: false });
      forest(k, 70, [-90, -100, 90, 60], ['tree_a', 'tree_b', 'fir'], (x, z) => Math.abs(x) < 27 && z > -36 && z < 32, 1.3, 2);
      k.tree('tree_a', 14, -18, 1.6); k.tree('tree_b', -16, 8, 1.3);
      k.p('saucer', 2, -12, 0, { y: 13, id: 'saucer', hidden: true, solid: false, s: 0.7 });
      k.emit('beam', 2, 11.5, -12, { color: '#a050ff', r0: 1.6, r1: 3.2, len: 15, k: 0.35, id: 'beam', hidden: true });
      k.light(2, 8, -12, '#a050ff', 45, 40, { live: true, pulse: 3, off: true, id: 'beamlight', pri: 5 });
      k.custom = [{ type: 'cyl', r: 0.04, h: 12, x: 1.7, y: 6, z: -12, basic: '#e0b0ff', k: 1.6, id: 'lad1', hidden: true }, { type: 'cyl', r: 0.04, h: 12, x: 2.3, y: 6, z: -12, basic: '#e0b0ff', k: 1.6, id: 'lad2', hidden: true }];
      for (let i = 0; i < 24; i++) k.emit('glow', 2 + (i % 2 ? 0.3 : -0.3), 0.8 + (i >> 1), -12, { color: ['#ff6080', '#ffd060', '#60c0ff', '#80ff90'][i % 4], size: 0.35, k: 1.6, id: 'rung' + i, hidden: true });
      k.light(0, 3, 14, '#ffc080', 8, 14, { live: true });
      k.at('start', 1, 9, N); k.at('mid', 0.4, -10.4, N - 0.6); k.light(4, 2.5, -6, '#c8b0ff', 6, 12, { live: true, off: true, id: 'fill', pri: 4 }); k.spot('ladder', 2, -12, 1.5); k.spot('tent', -9, -5, 2); return;
    }
    if (alley) {
      k.over = { sun: [165, 42], lit: 0, vol: 0.002, rays: 0.1 }; k.surface = 'stone'; k.bounds = [-5, -30, 5, 25];
      k.land(k.bounds, () => 0, { tex: ['grass', 'asphalt', 'rock'], size: 300, inner: 50, mask: (x, z) => [1 - smooth((Math.abs(x) - 5.5) / 0.6) * (z > -32 ? 1 : 0), 0, 1] });
      for (const s of [-1, 1]) {
        let z = 32, i = s > 0 ? 1 : 0;
        while (z > -32) {
          const house = i % 3 === 1, w = house ? 10.4 : 6.8;
          k.p(house ? 'backhouse' : 'garage', s * (house ? 6.6 : 5.8), z - w / 2, -s * E, { solid: false, tint: k.r.pick(['#ffffff', '#e0e8f0', '#f0e0c8', '#d8e8d8']) });
          z -= w; i++;
          if (i % 2 === 0) { k.p('penfence', s * 5.8, z - 2, E, { solid: false, s: [1, 1.2, 1] }); k.tree('tree_a', s * 11, z - 2, 1.3, { solid: false }); z -= 4; }
        }
      }
      forest(k, 40, [-60, -80, 60, 70], ['tree_a', 'tree_b'], (x, z) => Math.abs(x) < 18 && z > -45, 1.3, 2);
      for (let i = 0; i < 8; i++) k.p('bicycle', (i % 2 ? 1 : -1) * k.r.range(1.5, 4), -4 - i * 1.3 + 6, k.r() * 6, { rz: 0.15, tint: k.r.pick(['#ffffff', '#80a0ff', '#a0ffa0']) });
      for (let i = 0; i < 5; i++) k.p('trashcan', (i % 2 ? 4.6 : -4.6), 22 - i * 9, E); k.poles([[5.2, 40], [5.2, 16], [5.2, -8], [5.2, -32]]);
      k.p('cadillac', -2.5, 18, N); k.crowd('paperboy', 12, [-3, -8, 3, -2], { face: [0, -12] });
      k.p('backhouse', 0, -33, 0, { solid: false }); k.p('backhouse', -10.5, -34, 0, { solid: false, tint: '#d8d0c8' }); k.p('backhouse', 10.5, -34, 0, { solid: false, tint: '#e8d8c8' }); k.p('tenement', 0, 45, N, { solid: false });
      k.at('start', 2, 12, N); k.at('a', 0, -12, 0); k.at('b', 1.2, -3, N); k.at('c', -0.8, -10.5, 2.6); return;
    }
    // residential street along z
    k.land([-16, -70, 16, 50], () => 0, { tex: ['grass', 'asphalt', 'rock'], size: 500, inner: 80, center: [0, -10], res: 160, far: ['aerial', 2, 80, 250], mask: (x, z) => [Math.max(1 - smooth((Math.abs(x) - 4.5) / 0.3), 0), 0, 1] });
    for (const s of [-1, 1]) k.box(['concrete', { tint: '#ffffff' }], s * 4.7, 0, -10, 0.2, 0.12, 240, { solid: false, seg: 30 });
    k.surface = 'stone';
    let n = 0;
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const z = 40 - i * 20; n++;
      k.p(i === 2 && s < 0 && !route ? 'georgian' : 'ranch', s * 22, z, -s * E, { tint: k.r.pick(['#ffffff', '#e8f0ff', '#fff0d8', '#e0f0e0']), solid: false });
      k.box('pavement', s * 10, 0, z + s * 4.5, 11, 0.03, 3, { solid: false });
      k.p('mailbox', s * 6, z - 2, -s * E); k.spot('h' + n, s * 6, z - 2, 1.3);
      k.tree(k.r() < 0.5 ? 'tree_a' : 'tree_b', s * 11, z + 6, k.r.range(1.1, 1.5));
      if (k.r() < 0.5) k.p('sedan', s * 3.4, z + 8, s > 0 ? N : 0, { tint: k.r.pick(['#80a0c0', '#c08070', '#e0d0a0', '#90b090']) });
    }
    for (const s of [-1, 1]) k.box('pavement', s * 7.2, 0, -10, 1.6, 0.05, 200, { solid: false });
    forest(k, 110, [-120, -160, 120, 130], ['tree_a', 'tree_b'], (x, z) => Math.abs(x) < 34 && z > -90 && z < 70, 1.4, 2);
    k.p('cadillac', -3.3, 30, N); k.spot('car', -2.2, 30, 1.2);
    k.at('start', 0.5, 24, N); k.at('a', 0.5, 24, -2.5); k.at('b', 8, 0, W); k.at('c', -9, -20, E); k.at('far', 0, -60, 0); k.reach = 100;
    k.path('main', [[0, 26], [0, -60]]);
  },

  ilium(k, v) { // driving through Ilium: plaza, burned district, cleared ground, highway
    const hwy = v === 'highway', plaza = v === 'plaza';
    k.look = hwy ? 'winter' : 'summer'; k.amb = 'traffic'; k.music = hwy ? 'dread' : 'ilium'; k.surface = 'stone';
    if (hwy) { k.over = { fogD: 0.01, snow: 0.6 }; k.weather = ['snow', 1500]; }
    const L = plaza ? 40 : 400;
    k.land(plaza ? [-30, -30, 30, 30] : [-9, -L, 9, 30], () => 0, { tex: hwy ? ['snow', 'asphalt', 'rock'] : ['drygrass', 'asphalt', 'rock'], tintA: hwy ? '#ffffff' : '#a89888', size: 900, inner: plaza ? 60 : 420, center: [0, plaza ? 0 : -180], res: 64, mask: plaza ? (x, z) => [Math.abs(x) < 40 && Math.abs(z) < 40 ? 1 : 0, 0, 1] : () => [0, 0, 1] });
    if (!plaza) k.box('asphalt', 0, -0.2, -L / 2, hwy ? 17 : 14.5, 0.23, L + 200, { solid: false, skip: 'fblrd', seg: 50 });
    const cars = ['#c04040', '#4070a0', '#e0e0d0', '#60a080', '#d0a040', '#303038', '#a0c0d0'];
    if (plaza) {
      for (let i = 0; i < 5; i++) k.p('shop', -24 + i * 12, -22, 0, { solid: false }); k.wall(0, -28, 60, 12);
      k.sign('BILLY PILGRIM\nOPTOMETRIST', 0, 4.2, -19.7, 0, 6, 1.1, { bg: '#f4f0e4', fg: '#1a3a6a' }); k.sign('REXALL DRUGS', -12, 4.2, -19.7, 0, 6, 1, { bg: '#f4f0e4', fg: '#c04a10' }); k.sign('TASTEE-FREEZE', 12, 4.2, -19.7, 0, 6, 1, { bg: '#f4f0e4', fg: '#c02a50' });
      k.p('cadillac', 2, -14, N); k.spot('bumper', 2, -11, 0.8); k.sign('1967', 2, 0.62, -11.17, 0, 0.32, 0.16, { bg: '#e0b040' });
      for (let i = 0; i < 26; i++) { const x = -27 + (i % 13) * 4.4, z = i < 13 ? 2 : 14; if (k.r() < 0.8) k.p('sedan', x, z, k.r() < 0.5 ? 0 : N, { tint: k.r.pick(cars), inst: true }); }
      k.p('firehouse', 0, 60, N, { solid: false }); k.at('start', -1, -18, 0); k.at('a', 5, -16, W); return;
    }
    for (let z = 20; z > -L; z -= 12) k.box(flat('#d8c060'), 0, 0, z, 0.15, 0.045, 5, { solid: false, skip: 'fblrd' });
    if (hwy) {
      for (const s of [-1, 1]) k.box(flat('#888888', 0.4, 0.8), s * 10, 0.5, -L / 2 + 15, 0.1, 0.3, L + 40, { solid: false });
      forest(k, 300, [-120, -L - 60, 120, 80], ['fir_snow', 'fir_snow2'], x => Math.abs(x) < 16, 1, 1.6);
      k.terrain.dem = ['sugarbush', 5000, 500, 0.5, 0.5, 450, 800];
      k.p('signpost', 11, -150, -0.3, { s: 2, solid: false }); k.sign('VERMONT →', 10.94, 4.2, -149.78, -0.3, 2.7, 1.1, { bg: '#1e6a3a', fg: '#ffffff', font: 'Arial' });
      k.p('tower60', 0, -L - 25, 0, { solid: false }); k.sign('HOSPITAL', 0, 9, -L - 18.8, 0, 12, 2.5, { bg: '#f0f0f0', fg: '#b02020', font: 'Arial' });
      for (let i = 0; i < 8; i++) k.mover('sedan', [[-4, 0, -L - 10], [-4, 0, 60]], { speed: 16, phase: i / 8, tint: cars[i % 7] });
    } else {
      for (const s of [-1, 1]) k.box('pavement', s * 9, 0, -L / 2 + 15, 4, 0.15, L + 60, { solid: false });
      for (let z = 20; z > -L; z -= 13) for (const s of [-1, 1]) {
        if (z > -90) k.p('shop', s * 12, z, -s * E, { solid: false, inst: true });
        else if (z > -230) { if (k.r() < 0.7) k.p(k.r() < 0.5 ? 'tenement' : 'ruin_a', s * 12, z, -s * E, { solid: false, inst: true, tint: '#8a8078' }); else k.p('heap_a', s * 16, z, k.r() * 6, { solid: false, inst: true }); }
        else if (k.r() < 0.5) k.p('heap_a', s * k.r.range(18, 60), z, k.r() * 6, { solid: false, inst: true, s: 1.5 });
        if (Math.round((20 - z) / 13) % 3 === 0) k.p('lamppole', s * 7.6, z, -s * E, { inst: true, solid: false });
      }
      k.box('brick', 11.6, 0, -150, 0.4, 4, 10, { solid: false }); k.sign('BLOOD BROTHER', 11.38, 2.4, -150, W, 7, 1.4, { bg: null, fg: '#ff60a0', font: 'Impact, Arial Black, sans-serif' });
      k.p('trafficlight', 7.6, -160, 0, { solid: false });
      k.p('bigboard', 14, -300, -0.6, { s: 1.5, solid: false }); k.sign('URBAN RENEWAL\nFuture site of the\nIlium Government Center', 14 - 0.565 * 0.2, 3.75, -300 + 0.825 * 0.2, -0.6, 8.4, 3.6, { bg: '#f0ece0', fg: '#203050', font: 'Arial' });
      k.p('firehouse', -30, -250, E, { solid: false });
      for (let i = 0; i < 10; i++) k.p('tower60', k.r.range(-200, 200), -L - 80 - k.r() * 100, k.r(), { s: [1, k.r.range(1.5, 3), 1], solid: false, inst: true });
      for (let i = 0; i < 5; i++) k.mover('sedan', [[-3.5, 0, -L - 40], [-3.5, 0, 60]], { speed: 11, phase: i / 5, tint: cars[i] });
      k.at('knocker', 6.2, -150, W);
    }
    k.at('start', 3.5, 20, N); k.path('main', [[3.5, 20], [3.5, -150], [3.5, -300], [3.5, -L + 10]]); k.stops = [[3.5, -150], [3.5, -300]]; k.at('far', 3.5, -L + 10, N); k.at('exit', 3.5, -L + 10, N); k.at('mid', 3.5, -150, N); k.reach = 30; k.drive = true;
  },

  nyc(k) {
    k.look = 'citynight'; k.amb = 'city'; k.music = 'ilium'; k.over = { sunI: 1.1, env: 3, exposure: 1.9, zen: '#141a30', hor: '#6a4a60', k: 1, fog: '#3a3048', fogD: 0.004, lit: 4 };
    ground(k, 'asphalt', 600); k.bounds = [-12, -60, 12, 40];
    for (const s of [-1, 1]) { k.box('pavement', s * 10, 0, -10, 5, 0.15, 160, { solid: false }); k.plat(s * 10, -10, 5, 160, 0.15); }
    const neon = [['BOOKS', '#ff4060'], ['HOTEL ROYALTON', '#60c0ff'], ['BAR', '#ffb040'], ['RADIO CITY', '#c080ff'], ['AUTOMAT', '#60ff90'], ['THEATRE', '#ff8040'], ['ON THE AIR', '#ff3030'], ['JAZZ', '#40e0ff']];
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
      const z = 40 - i * 12; k.p('tenement', s * 12.5, z, -s * E, { solid: false, inst: true });
      const [t, c] = i === 2 && s < 0 ? neon[1] : i === 5 && s > 0 ? neon[0] : i === 7 && s < 0 ? neon[6] : neon[[2, 3, 4, 5, 7][(i + (s > 0 ? 2 : 0)) % 5]];
      k.sign(t, s * 12.05, 3.9, z, -s * E, 7, 0.9, { bg: '#0a0a10', fg: c, glow: 3, neon: true, font: 'Arial Black, Impact, sans-serif' });
      if (i % 2 === (s > 0 ? 1 : 0)) k.light(s * 9, 4, z, c, 40, 20, { live: true });
      k.p('skyscraper', s * k.r.range(45, 70), z * 2.2, 0, { s: [1, k.r.range(0.7, 1.6), 1], solid: false, inst: true, cast: false });
    }
    for (let i = 0; i < 6; i++) k.p('skyscraper', -80 + i * 32, -160 - (i % 2) * 40, 0, { s: [1.2, 1 + (i % 3) * 0.5, 1.2], solid: false, inst: true, cast: false });
    k.p('skyscraper', 0, -108, 0, { s: [1.7, 0.8, 1], solid: false, cast: false }); k.box(flat('#101014'), 0, 12, -95.4, 39, 4, 0.8, { solid: false }); k.sign('POWER · SPORTS · ANGER · DEATH ·', 0, 14, -94.9, 0, 38, 3, { bg: '#000000', fg: '#ffc040', glow: 3, font: 'monospace' });
    k.box(flat('#101014'), 0, 21.5, -95.4, 25, 17, 0.8, { solid: false }); k.sign('DRINK\nCOLA', 0, 30, -94.9, 0, 24, 16, { bg: '#a01010', fg: '#ffffff', glow: 1.6, font: 'Georgia', border: '#ffffff' });
    for (const s of [-1, 1]) k.p('tenement', s * 26, -90, -s * 0.5, { solid: false });
    k.spot('hotel', -12, 16, 1.6); k.spot('shop', 12, -20, 1.6); k.spot('radio', -12, -44, 1.6); k.spot('ticker', 0, -58, 6);
    k.sign('', 12.3, 1.8, -20, W, 8, 2.4, { bg: '#c8a070', glow: 0.8, books: true });
    for (let i = 0; i < 8; i++) k.mover('sedan', [[i % 2 ? 3 : -3, 0, i % 2 ? 120 : -90], [i % 2 ? 3 : -3, 0, i % 2 ? -90 : 120]], { speed: 8 + (i % 3), phase: i / 8, tint: i % 3 ? '#f0c020' : '#404858' });
    k.crowd('civ', 24, [-11.5, -55, -8.5, 38], { march: 1, speed: 1.3 }); k.crowd('civ', 20, [8.5, -55, 11.5, 38], { march: -1, speed: 1.2 });
    k.at('start', -9, 20, N + 0.35); k.reach = 100;
  },

  river(k, v) {
    if (v === 'fair') {
      k.look = 'day'; k.amb = 'crowd'; k.music = 'hope'; k.surface = 'stone'; ground(k, 'pavement', 600); k.bounds = [-40, -50, 40, 30];
      k.p('unisphere', 0, -30, 0, { solid: false }); k.circ(0, -30, 20); k.p('pavilion', -60, -20, 0, { solid: false }); k.p('pavilion', 60, -40, 1, { solid: false, tint: '#c0d8ff' }); k.p('tower60', 0, -110, 0, { solid: false, s: [2, 1.5, 1] });
      k.sign('FORD · YESTERDAY', -44, 11, -20, E, 14, 2.5, { bg: '#1a3a8a', fg: '#ffffff', font: 'Arial' }); k.sign('GENERAL MOTORS · TOMORROW', 44, 11, -40, W, 16, 2.2, { bg: '#c03020', fg: '#ffffff', font: 'Arial' });
      for (let i = 0; i < 12; i++) k.emit('steam', Math.cos(i) * 17, 0.8, -30 + Math.sin(i) * 17, { size: [1, 3], v: [0, 3, 0], a: 0.4 });
      k.crowd('civ', 30, [-35, -5, 35, 28], { wander: true }); k.at('start', 0, 25, N); k.at('a', 1.5, 23, N); k.at('b', -1.5, 23, N); k.spot('globe', 0, -9, 4); return;
    }
    if (v === 'dresden67') {
      k.look = 'overcast'; k.over = { wet: 0.2, fogD: 0.004 }; k.amb = 'traffic'; k.music = 'author'; k.surface = 'stone';
      k.land([-30, -40, 30, 30], () => 0, { tex: ['grass', 'asphalt', 'rock'], size: 800, inner: 60, mask: road(5, 0.5) });
      for (let i = 0; i < 8; i++) k.p('tower60', (i % 2 ? 1 : -1) * (45 + (i % 3) * 20), 40 - i * 30, E, { solid: false, s: [1.3, 1 + (i % 3) * 0.4, 1] });
      k.p('ruin_dome', -60, -200, 0.3, { s: 1.4, solid: false }); k.p('hofkirche', 60, -260, -0.3, { solid: false }); k.p('hogbarn', 0, -70, 0, { solid: false });
      k.sign('5', 0, 4.3, -70 + 11.3, 0, 1.5, 1.2); k.p('sedan', 3, 10, N, { tint: '#d8d0b0' }); k.sign('TAXI', 3, 1.55, 9.8, 0, 0.5, 0.2, { bg: '#f0d020', two: true, font: 'Arial' });
      forest(k, 40, [-80, -100, 80, 60], ['tree_a', 'tree_b'], x => Math.abs(x) < 12, 0.8, 1.2);
      k.at('start', 0.5, 12, N); k.at('a', 1.5, 7, -2); k.at('b', -1, 9, 2.4); k.spot('site', 0, -38, 2); return;
    }
    if (v === 'station') {
      k.look = 'overcast'; k.over = { wet: 0.25, lit: 0.5, sunI: 1.4, fogD: 0.008 }; k.amb = 'yard'; k.music = 'war'; k.surface = 'stone'; ground(k, ['gravel', { tint: '#a09890' }], 500); k.bounds = [-4, -30, 4, 30];
      k.box('brickroad', 0, 0, 0, 9, 1, 80, { solid: false }); k.plat(0, 0, 9, 80, 1); k.box(['concrete', { tint: '#d8d0c0', abs: true }], 4.3, 0, 0, 0.5, 1.01, 80, { solid: false });
      tracks(k, 6.5, -150, 150); for (let i = 0; i < 4; i++) k.p('coach', 6.5, 30 - i * 19, N, { solid: false }); k.p('loco', 6.5, -45, N, { solid: false }); k.emit('steam', 6.5, 4.6, -50, { size: [2, 8], rate: 5, a: 0.5 });
      k.p('depot', -4.6, 0, E, { y: 1, solid: false }); k.box('brick', -9, 0, 0, 9, 1, 30, { solid: false });
      for (const z of [-33, -27, -21, 21, 27, 33]) { k.p('canopy', 0.5, z, 0, { solid: false }); k.circ(0.5, z, 0.2); }
      k.sign('ILIUM', -4.5, 4.0, 0, E, 3, 0.8, { bg: '#1a1a1a', fg: '#f0f0e0', border: '#f0f0e0' });
      for (const z of [-9.5, -3.2, 9.5]) k.p('bench', -3.9, z, E, { s: 1.3 });
      k.p('luggage', -2.5, 14, E); k.p('luggage', -2.8, -15, E + 0.2); k.p('duffel', 3.6, 4, 1.4, { solid: false }); k.p('suitcase2', -3.6, 5.5, E, { solid: false }); k.p('trashcan', -4, 12, E);
      k.p('wallclock', -4.5, 0, E, { y: 4.5, s: 1.8, solid: false });
      tracks(k, 11.5, -150, 150); tracks(k, 16.5, -150, 150); for (let i = 0; i < 5; i++) k.p('boxcar', 16.5, -40 + i * 9.4, 0, { solid: false, inst: true });
      k.p('watertower', 28, -50, 2, { solid: false }); k.p('signal', 14, 45, N, { solid: false }); k.poles(Array.from({ length: 10 }, (_, i) => [22, 135 - i * 30]));
      for (let i = 0; i < 10; i++) k.p('block_far', -70 - (i % 2) * 20, -120 + i * 26, i, { solid: false, inst: true, cast: false });
      forest(k, 50, [35, -150, 120, 150], ['tree_a', 'tree_bare'], undefined, 1.3, 2);
      k.at('start', 1.2, 4, N - 0.3); k.at('a', 2.0, 1.6, -0.3); k.wall(6.5, 0, 3, 80); k.wall(-9, 0, 9, 30); k.crowd('civ40', 6, [-1, -20, 3, 20], { wander: true }); return;
    }
    if (v === 'airfield') {
      k.look = 'overcast'; k.over = { wet: 0.3, fogD: 0.005, sunI: 1.5, lit: 0.4 }; k.amb = 'wind'; k.music = 'ilium'; k.surface = 'stone';
      k.land([-25, -25, 25, 25], () => 0, { tex: ['drygrass', 'concrete', 'rock'], tintA: '#b0b098', size: 1200, inner: 100, far: ['aerial', 2, 120, 300], dem: ['valley', 5000, 150, 0.5, 0.5, 300, 700], mask: (x, z) => [Math.abs(x) < 70 && Math.abs(z) < 60 || Math.abs(z + 120) < 18 ? 1 : 0, 0, 1] });
      const ry = E + 0.3, P = (lx, lz) => [lx * Math.cos(ry) + lz * Math.sin(ry), -12 - lx * Math.sin(ry) + lz * Math.cos(ry)];
      k.p('airliner', 0, -12, ry, { solid: false }); k.wall(0, -12, 20, 3, 0.3);
      // stairs up to the rear door
      const [sx, sz] = P(-4.6, -4.5); k.p('airstair', sx, sz, ry - E, { s: [1, 0.85, 1], solid: false });
      const [lx, lz] = P(-6, 6); k.p('luggage', lx, lz, ry + 1.2); k.p('suitcase2', lx + 1.5, lz + 0.8, 0.5, { solid: false });
      for (let x = -60; x < 60; x += 8) k.box(flat('#d8b030'), x, 0, -12, 5, 0.02, 0.25, { solid: false, ry: 0 });
      k.p('hangar', 75, -60, -E * 0.7, { solid: false }); k.p('hangar', -95, 10, E, { solid: false, s: 0.8 });
      k.p('terminal', -22, -62, 0.3, { solid: false });
      k.sign('ILIUM MUNICIPAL AIRPORT', -22 + Math.sin(0.3) * 2.6, 9.6, -62 + Math.cos(0.3) * 2.6, 0.3, 26, 2.2, { bg: '#203050', fg: '#ffffff', font: 'Arial' });
      k.p('airliner', 45, -40, -0.8, { solid: false, tint: '#e0d0c0' });
      for (const [x, z] of [[-14, -4], [14, -2], [-16, -20]]) k.p('drum', x, z, 0, { tint: '#ff8060' });
      for (let x = -24; x <= 24; x += 3) k.p('railing', x, 22, 0, { solid: false, inst: true });
      forest(k, 80, [-300, -300, 300, 200], ['tree_a', 'tree_b', 'fir'], (x, z) => Math.hypot(x, z) < 170 || Math.abs(z + 120) < 30, 1.5, 2.5);
      k.at('start', 0, 8, N); k.at('a', 2, 6, -2.6); k.at('b', -2, 2, 0.4); k.crowd('guest', 8, [-8, -4, 6, 0], { face: [0, -12] }); return;
    }
    // the Hudson
    k.look = 'golden'; k.over = { sun: [-140, 16], vol: 0.005, rays: 0.3 }; k.amb = 'river'; k.music = 'author'; k.surface = 'grass';
    const g = (x, z) => (x < -8 ? -Math.min(6, (-8 - x) * 0.5) : fbm(x * 0.03, z * 0.03) * 1.2 * smooth((x + 4) / 10)) + (x < -260 ? (-260 - x) * 0.6 : 0);
    k.land([-9, -40, 25, 40], g, { tex: ['grass', 'asphalt', 'rock'], size: 900, inner: 60, far: ['aerial', 2, 80, 250], tintA: '#d8d8b0', dem: ['valley', 5000, 300, 0.5, 0.5, 300, 600], mask: (x, z) => [1 - smooth((Math.abs(x - 16) - 4) / 0.5), x < -7 ? 0.8 : 0, 1] });
    k.emit('water', -140, -2, 0, { w: 270, d: 1800, color: '#2a3a38' }); k.mover('freighter', [[-150, -2, -500], [-150, -2, 500]], { speed: 3, phase: 0.42, cast: false });
    for (let i = 0; i < 4; i++) k.mover('carp', [[-16 - i * 2, -1.95, 20], [-18 - i, -1.95, -10], [-22, -1.95, -20], [-20, -1.95, 15], [-16 - i * 2, -1.95, 20]], { speed: 1.2, phase: i / 4, s: 2.2 });
    k.p('sedan', 12, 13, N, { tint: '#6a8aa0' }); k.spot('bank', -8.5, 0, 0.5);
    forest(k, 160, [-5, -200, 200, 200], ['tree_a', 'tree_b', 'fir'], (x, z) => (x > 9 && x < 23) || (x < 26 && Math.abs(z) < 30 && k.r() < 0.8), 1.2, 2, { leaf: '#ffd890' });
    k.grass = [2000, [-8, -40, 25, 40], '#ffe0a0', x => Math.abs(x - 16) < 4.5, [2, 5]];
    k.at('start', 8, 6, W); k.at('a', -7, 1, W); k.at('b', -7, -0.5, W);
  },

  canyon(k) {
    k.look = 'desert'; k.amb = 'wind'; k.music = 'eerie'; k.surface = 'dirt';
    k.over = { sun: [-75, 28], sunC: '#ffdcb8', sunI: 3.8, fog: '#a8b0cc', fogK: 1.0, fogD: 0.0002, haze: 0.4, sat: 1.05 };
    k.land([-20, -5, 20, 20], (x, z) => fbm(x * 0.1, z * 0.1) * 0.3 * smooth((z + 1.5) / 4), { tex: ['drygrass', 'sand', 'cliff'], tintA: '#e8c0a0', tintB: '#f0d8c8', size: 4500, inner: 30, res: 150, polar: true, strata: 1, rockScale: 5, tintR: '#ffffff',
      outer: canyonDrop, mask: (x, z, y) => [smooth(fbm(x * 0.08, z * 0.08) * 3 + 0.3), y < -2 ? 1 : 0, y < -2 ? 0.75 + 0.5 * (1 + y / 600) : 1] });
    k.cam.pitch = 0.4; k.cam.dist = 6; k.cam.vista = [0, -0.12];
    // temples of rock standing in the gulf
    for (const [x, z, s, top] of [[-420, -900, 1.3, -90], [560, -1150, 1.5, -60], [80, -1800, 1.6, 0], [-1300, -1500, 1.8, -20], [1400, -800, 1.5, -70], [-1100, -550, 1.2, -140], [950, -2100, 1.8, 40], [-700, -2200, 1.8, 30]])
      k.p('butte', x, z, x * 0.01, { s: [s, (top + 640) / 440, s], y: -600, abs: true, solid: false, cast: false, inst: true });
    k.box(['stone', { tint: '#c8a088', abs: true }], 0, -3, -6.3, 44, 3.7, 0.6, { solid: false }); k.box(['sandstone', { tint: '#d8b8a0' }], 0, 0.7, -6.3, 44.2, 0.1, 0.75, { solid: false });
    // a flagged walk along the parapet, with piers and benches
    k.box(['sandstone', { tint: '#e8b890', scale: 2.5 }], 0, -0.3, -4.2, 44, 0.33, 3.8, { solid: false, skip: 'd' });
    k.box(['sandstone', { tint: '#c8a890' }], 0, -0.3, -2.25, 44, 0.36, 0.25, { solid: false });
    for (let x = -21; x <= 21; x += 6) { k.box(['stone', { tint: '#c8a088', abs: true }], x, 0, -6.3, 0.9, 1.0, 0.9, { solid: false }); k.box(['sandstone', { tint: '#d8b8a0' }], x, 1.0, -6.3, 1.05, 0.12, 1.05, { solid: false }); }
    for (const x of [-9, 13.5]) k.p('bench', x, -1.6, N, { s: 1.5 });
    for (const [x, z, s] of [[-14, 3, 0.9], [17, 2, 0.8], [-24, -1, 1.1], [24, 0, 1], [-7, 13, 0.8]]) k.tree('tree_b', x, z, s, { leaf: '#b8c0a0' });
    k.p('oldcar', 10, 14, -0.6); for (let i = 0; i < 14; i++) k.tree(i % 2 ? 'fir' : 'tree_b', k.r.range(-40, 40), k.r.range(24, 60), k.r.range(0.6, 1), { solid: false, leaf: '#c8c8a0' });
    for (let i = 0; i < 8; i++) k.p(i % 2 ? 'mesa' : 'boulder', k.r.range(-20, 20), k.r.range(5, 20), i, { s: k.r.range(0.5, 1.2), tint: '#e0b098' });
    k.at('start', 2.5, 1, N); k.at('a', -1, -4.6, N); k.at('b', 1, -4.6, N); k.at('c', 8, -4, -0.5); k.at('d', 9.5, -3.5, -1.2); k.spot('rim', 0, -5.5, 1.2);
    k.crowd('civ40', 5, [-16, -4.5, -5, -3.5], { ry: N });
  },

  mountain(k, v) {
    k.look = 'wintersun'; k.over = { sky: 'day', sun: [60, 30], fogD: 0.0025, snow: 0.9, fog: '#c0ccdc' }; k.amb = 'wind'; k.music = 'eerie'; k.surface = 'snow'; k.weather = ['snow', 600];
    const run = v === 'run';
    const g = run ? (x, z) => z * 0.28 + Math.abs(x) * 0.08 + fbm(x * 0.03, z * 0.03) * 1.5 : (x, z) => -Math.hypot(x, z) * 0.25 + fbm(x * 0.05, z * 0.05) * 2 + 10;
    if (run) {
      k.land([-14, -300, 14, 10], g, { tex: ['snow', 'snow', 'rock'], size: 1500, inner: 330, center: [0, -150], res: 180, dem: ['sugarbush', 8000, 900, 0.5, 0.5, 350, 900], demBase: 0.3 });
      forest(k, 420, [-120, -380, 120, 60], ['fir_snow', 'fir_snow2'], x => Math.abs(x) < 17, 0.9, 1.5);
      for (let i = 0; i < 14; i++) { const z = -30 - i * 19, x = k.r.range(-9, 9); if (i % 2) k.tree('fir_snow2', x, z, 0.7); else k.p('boulder', x, z, i, { s: 1.3, y: -0.3 }); }
      for (let z = -150; z > -320; z -= 40) { k.p('liftpylon', 24, z, 0, { solid: false }); }
      for (let i = 0; i < 10; i++) k.mover('liftchair', [[21.2, g(24, -320) + 8.8, -320], [21.2, g(24, -150) + 8.8, -150]], { speed: 3, phase: i / 10 });
      k.at('start', 0, 5, N); k.path('main', [[0, 5], [0, -290]]); k.at('far', 0, -290, N); k.at('exit', 0, -290, N); k.reach = 20; k.drive = true; return;
    }
    k.land([-25, -25, 25, 25], g, { tex: ['snow', 'burnt', 'rock'], size: 1500, inner: 50, dem: ['sugarbush', 8000, 700, 0.5, 0.5, 40, 400], demBase: 0.9, mask: (x, z) => [1 - smooth((Math.hypot(x, z + 4) - 6) / 6), 0, 1] });
    k.p('wreck', 0, -6, 0.4, { solid: false }); k.wall(0, -8, 4, 10, 0.4); k.emit('smoke', 0, g(0, -6) + 2, -6, { size: [2, 10], col: [0.15, 0.15, 0.15], rate: 4 });
    forest(k, 120, [-150, -150, 150, 150], ['fir_snow', 'fir_snow2'], (x, z) => Math.hypot(x, z) < 30);
    k.p('toboggan', 6, 6, 0.5); k.at('start', 5, 3, -2.5); k.at('bed', 5, 3, 0, { y: 0.05, seat: true, pose: 'lie' }); k.at('a', 6, 2.5, W); k.at('b', 3, 5, 2.4); k.at('c', -4, 4, 1);
  },

  zoo(k, v) {
    const eve = v === 'eve';
    k.look = eve ? 'alieneve' : 'alien'; k.amb = 'zoo'; k.music = 'space'; k.surface = 'carpet'; k.weather = ['motes', 300];
    k.land([-8, -8, 8, 8], () => 0, { tex: ['moonrock', 'sand', 'rock'], tintA: '#8a70a0', tintB: '#6a8a90', tintR: '#7a6090', size: 800, inner: 40, outer: (x, z) => { const d = Math.hypot(x, z); return d < 12 ? -0.05 : (d - 12) * 0.12 * (d < 40 ? 1 : 0) + (d >= 40 ? 3.4 + fbm(x * 0.01, z * 0.01) * 60 * smooth((d - 40) / 150) : 0); } });
    k.cam.r = 10.5;
    k.custom = [{ type: 'disc', r: 11, y: 0.02, mat: ['carpet', { tint: '#7a6a58', abs: true }] }, { type: 'cyl', r: 11.3, h: 0.5, y: 0.1, n: 64, open: true, std: { color: '#8a88a0', metalness: 0.7, roughness: 0.4, side: 2 } }, { type: 'dome', r: 11, detail: 3, struts: 0.04 }, { type: 'swarm', n: eve ? 0 : 500, r0: 13, r1: 38, rise: 0.12 }, { type: 'strands', n: 18, r0: 60, r1: 200, y0: 20, y1: 120, w: 0.3 },
      { type: 'disc', r: 2.6, x: -5, y: 0.03, z: -4.5, mat: 'checker' }, { type: 'disc', r: 2.2, x: 5.5, y: 0.03, z: -4, mat: ['tiles', { tint: '#c0e0d0' }] },
      { type: 'planet', r: 60, x: -150, y: 120, z: -420, a: '#e0a0c0', b: '#5040a0', ring: true, k: 1.6, l: [0.8, 0.3, 0.6] }, { type: 'planet', r: 18, x: 200, y: 110, z: -380, a: '#a0e0c0', b: '#306060' }];
    if (eve) { k.custom = k.custom.filter(c => c.type !== 'swarm'); k.custom.push({ type: 'sphere', r: 11.3, half: true, inside: true, mat: ['velvet', { tint: '#1c2a60', abs: true, scale: 3, emit: '#060a1c' }] }); }
    k.custom.push({ type: 'cyl', r: 0.45, h: 0.03, y: 0.03, std: { color: '#555560', metalness: 0.3, roughness: 0.6 } });
    k.p('rug', 0, 3.2, 0, { s: [1.3, 1, 1.4], y: 0.025, art: 1 }); k.p('rug', -5, 2, 0.3 + E, { s: 1.1, y: 0.025, art: 3 });
    // the showroom touches of a Sears catalogue
    for (const [x, z] of [[-2.3, 5.2], [1.6, -3.8], [7.6, -1], [-7.2, 4.6], [3.4, 7.4]]) { k.p('plantpot', x, z, 0, { plant: 1.6, solid: false }); k.circ(x, z, 0.3); }
    k.p('armchair', -2.6, 1.6, 1.9); k.p('sofa3', 2.5, -7.6, N - 0.3, { s: 0.9 }); k.p('bookcase', 5.2, 6.2, -2.4, { s: 0.8 }); k.p('ottoman', -1.8, -2.2, 0.4, { solid: false });
    k.on('flowers', 0.3, -3.5, 0.88); for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 42 + (i % 5) * 4; k.p('moon1', Math.cos(a) * d, Math.sin(a) * d, a, { s: 1.5 + (i % 3), y: 3, abs: true, solid: false, inst: true, cast: false, tint: '#a090c0' }); } k.on('fruit', -0.35, 3.05, 0.39); k.on('cup', 0.4, 2.95, 0.39); k.on('vase', -3.4, 6.7, 0.8); k.on('radio2', -2.6, 6.35, 0.8, 2.7);
    k.on('kettle', -5.6, -5.6, 0.92, 0.8); k.p('kitchentable', -3.6, -4.2, 0.6); k.on('plate', -3.7, -4.2, 0.79); k.on('cup', -3.4, -4.3, 0.79); k.p('wchair', -3.1, -3.5, 0.6 + N);
    k.p('screenfold', 7.4, -3.2, -1.9, { s: 0.8 });
    k.p('couch', 0, 4.5, N, { tint: '#6a7a4a' }); k.at('s1', -0.4, 4.4, N, { seat: true, pose: 'sit' }); k.at('s2', 0.45, 4.4, N, { seat: true, pose: 'sit' });
    k.p('coffee', 0, 3, E); k.p('paperbacks', 0, 3, 0.5, { y: 0.39, solid: false });
    for (const s of [-1, 1]) { k.p('sidetable', s * 1.5, 4.6); k.p('tablelamp', s * 1.5, 4.6, 0, { y: 0.615, solid: false }); }
    k.p('consoletv', 0, -3.5, 0); k.sign('', -0.08, 0.57, -3.22, 0, 0.5, 0.4, { bg: '#c8a070', fg: '#3a2a1a', cowboy: true, emit: 0.3 }); k.spot('tv', 0, -3.2, 0.7);
    k.seat('lounge', 'recliner', 3, 1.5, -0.8);
    k.p('fridge', -6.5, -4.5, 0.9); k.p('cooker', -5.6, -5.6, 0.8); k.p('counter', -4.2, -6.6, 0.55, { s: [0.7, 1, 1] }); k.spot('fridge', -6, -4.2, 1.2); k.spot('kitchen', -5, -5, 1.1);
    k.p('bathtub', 5, -5, -0.9, { solid: 0.5 }); k.spot('bath', 5, -4.5, 0.8);
    k.p('homebar', 6.5, 2, -1.8); k.p('barstool', 5.6, 1.4); k.p('barstool', 5.5, 2.5); k.p('pooltable', -5, 2, 0.3); k.spot('pool', -5, 2, 1);
    k.p('hifi', -3, 6.5, 2.7); k.spot('hifi', -3, 6.3, 0.9); k.p('floorlamp', 2.6, 4.2); k.spot('lamp', 2.6, 4.2, 1.5);
    k.p('bigclock', -7.5, -0.5, E, { y: 2.2, s: 0.4, id: 'clock' }); k.box(flat('#888888', 0.4, 1), -7.6, 0, -0.5, 0.08, 2, 0.08, { solid: false }); k.spot('clock', -7.3, -0.5, 2.2);
    if (eve) { k.light(2.6, 1.6, 4.2, '#ffc080', 10, 14, { live: true }); k.light(-1.5, 1.2, 4.6, '#ffc080', 5, 8, { live: true }); k.light(0, 6, 0, '#6070ff', 14, 18, { live: true }); k.p('crib', -2.4, 3.6, 0.5); k.spot('crib', -2.4, 3.6, 0.9); k.over = { shade: 1.3, exposure: 1.9 }; k.light(1.5, 1.2, 4.6, '#ffc080', 5, 8, { live: true }); }
    else { k.over = { shade: 0.5 }; k.p('pedestal', 0, -14, 0, { y: 0.3, abs: true, solid: false }); k.at('guide', 0, -14, 0, { y: 1.1, out: true, abs: true }); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + 0.2, d = k.r.range(60, 160); k.p(i % 2 ? 'spire_alien' : 'crystal', Math.cos(a) * d, Math.sin(a) * d, a, { s: i % 2 ? k.r.range(1.5, 4) : k.r.range(4, 9), abs: true, y: 0, solid: false, cast: false }); }
    k.p('saucer', 80, -150, 0, { y: 60, abs: true, solid: false, s: 1.5 });
    if (!eve) { for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; k.p('crystal', Math.cos(a) * 44, Math.sin(a) * 44, a, { s: 2 + (i % 3), y: 3, abs: true, solid: false, inst: true, cast: false }); }
      k.custom.push({ type: 'dome', r: 14, x: -90, y: 8, z: -60, detail: 2, color: '#80ffc0' }, { type: 'dome', r: 18, x: 110, y: 10, z: 30, detail: 2, color: '#ffc080' }); }
    k.at('start', 1.5, 0, N); k.at('a', -1.5, 0.5, 1.2); k.at('mid', 0, 0.8, N); k.at('b', 1, -6, N);
    // keep inside the dome
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; k.circ(Math.cos(a) * 12.5, Math.sin(a) * 12.5, 2.6); }
  },

  stadium(k) {
    k.look = 'citynight'; k.over = { wet: 0, sunI: 2.2, sunC: '#e0e8ff', exposure: 1.5, env: 2.5, fogD: 0.003, zen: '#0a1020', hor: '#303848', glow: 2.5, shadow: 30 }; k.amb = 'crowd'; k.music = 'space';
    ground(k, ['grass', { tint: '#90b090' }], 400); k.bounds = [-20, -20, 20, 20];
    for (let i = -6; i <= 6; i += 2) k.box(['grass', { tint: '#a8c8a8' }], i * 6, 0, 0, 6, 0.01, 80, { solid: false, skip: 'fblrd', seg: 40 });
    k.custom = [{ type: 'dome', r: 110, detail: 4, struts: 0.3, alpha: 0.08 }, { type: 'disc', r: 14, y: 0.03, mat: ['carpet', { tint: '#4a3a40', abs: true }] }];
    k.p('dais', 0, -6, 0, { solid: false }); k.plat(0, -6, 10, 6, 1); k.plat(0, -2.6, 3, 0.8, 0.5); k.wall(0, -8.9, 10, 0.3);
    k.p('lectern', 0, -4, 0); k.at('lectern', 0, -4.7, 0); k.spot('podium', 0, -4, 2.2); k.p('flag', 4.4, -8.2, 0.5, { s: 0.8 });
    k.sign('FAREWELL · HELLO', 0, 3.6, -8.78, 0, 7, 1.1, { bg: '#1e2440', fg: '#e8d8a0', emit: 0.5 });
    for (let i = 0; i < 4; i++) k.p('wchair', -4 + i * 0.7, -7.6, 0, { solid: false });
    const bulbs = [];
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; k.p('stands', Math.sin(a) * 41, Math.cos(a) * 41, a + N, { s: [1.03, 1, 1], solid: false, inst: true, cast: false }); }
    for (let i = 0; i < 400; i++) { const a = k.r() * 6.283, d = k.r.range(41, 62); bulbs.push([Math.sin(a) * d, (d - 41) * 0.61 + 1.4, Math.cos(a) * d, 1.2, k.r.pick(['#ffd8a0', '#a0c0ff', '#ffffff'])]); }
    k.emit('glows', 0, 0, 0, { list: bulbs, k: 1.5, twinkle: 1 });
    k.box(flat('#15151a'), 0, 19, 64, 16, 5, 5, { solid: false }); k.sign('', 0, 21.5, 61.4, N, 13, 2, { bg: '#ffd8a0', glow: 0.5 }); k.emit('glow', 0, 21.5, 61, { color: '#ff2010', size: 4, k: 4, id: 'laser', hidden: true });
    for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.39, x = Math.sin(a) * 66, z = Math.cos(a) * 66; if (i === 0 || i === 7) continue;
      k.p('floodlight', x, z, a + N, { y: 26, rx: 0.3, solid: false, cast: false, inst: true }); k.box(flat('#333338'), x, 14, z, 1, 10, 1, { solid: false });
      k.emit('glow', x * 0.98, 26, z * 0.98, { color: '#d8e4ff', size: 22, k: 0.35 }); }
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; k.light(Math.sin(a) * 15, 14, Math.cos(a) * 15, '#e8f0ff', 80, 50, { live: true }); k.emit('beam', Math.sin(a) * 40, 24, Math.cos(a) * 40, { color: '#c8d8ff', r0: 0.6, r1: 5, len: 46, k: 0.05, to: [0, 0, -5] }); }
    k.crowd('civ', 30, [-18, 4, 18, 19], { face: [0, -5] });
    k.at('start', 0, 1, N); k.at('a', -3, -1, 0.3); k.at('b', 3, -1, -0.3); k.at('c', 1.5, 0.5, -2.5);
  },

  flats(k) { // the flatcar metaphor
    k.look = 'desert'; k.amb = 'wind'; k.music = 'space'; k.surface = 'dirt';
    k.land([-6, -10, 6, 10], (x, z) => fbm(x * 0.01, z * 0.01) * 6 * smooth((Math.abs(x) - 8) / 40), { tex: ['drygrass', 'redrock', 'cliff'], size: 2500, inner: 40, dem: ['rockies', 9000, 1400, 0.5, 0.5, 200, 900], demBase: 0.15, tintA: '#e0c8b0', tintB: '#ffe8e0', rockScale: 10, mask: (x, z) => [smooth(fbm(x * 0.03, z * 0.03) * 2.5 + 0.1) * 0.8, 0, 1] });
    for (let z = -300; z < 300; z += 10) k.p('rail', 0, z, 0, { inst: true, cast: false });
    k.p('flatcar', 0, 0, 0, { y: 0.2 }); k.at('start', 3.5, 4, -2.4); k.spot('flatcar', 1.5, 0, 2.5); k.at('a', 4, 1, -1.8);
    for (let i = 0; i < 20; i++) k.p('boulder', k.r.range(-60, 60), k.r.range(-60, 60), i, { s: k.r.range(0.5, 3) });
  },

  // ---------------------------------------------------------------- abstract
  void(k, v) {
    k.look = v === 'red' ? 'red' : 'violet'; k.amb = v === 'red' ? 'womb' : 'void'; k.music = 'none'; k.surface = 'none';
    k.bounds = [-10, -10, 10, 10]; k.weather = [v === 'red' ? 'bubbles' : 'motes', 500]; k.noBody = true; k.at('start', 0, 0, N); k.cam.fixed = true;
  },

  sky(k) { // the war film, run backwards; js/gfx/film.js builds the country below
    k.look = 'film'; k.amb = 'bombers'; k.music = 'lament'; k.surface = 'none'; k.noBody = true; k.film = true;
    k.bounds = [-5, -5, 5, 5];
    k.at('start', 0, 0, N);
  },

  limbo(k) { // the range of all moments, used behind the title
    k.look = 'alien'; k.over = { zen: '#05060f', hor: '#8a5a78', tint: '#3a6a80', fog: '#4a3a60', fogK: 0.8, fogD: 0.00028, haze: 0.5, sun: [110, 16], sunC: '#ffb888', sunI: 3.2, env: 1.2, k: 0.9, exposure: 1.2, glow: 3, shadow: 10 }; k.noBody = true; k.music = 'title'; k.amb = 'void';
    k.land([-5, -5, 5, 5], () => -300, { tex: ['rock', 'snow', 'rock'], size: 4000, inner: 2000, res: 200, rockScale: 40, dem: ['rockies', 7000, 1300, 0.5, 0.5, 0, 0.001], demBase: 0.1, tintA: '#8a88a0', tintR: '#9a90a8', tintB: '#d8d8f0', mask: (x, z, y) => [smooth((y - 420) / 160), 0, 1] });
    k.custom = [{ type: 'strands', n: 14, r0: 1600, r1: 2600, y0: 1300, y1: 2100, w: 3 }];
    k.p('saucer', 260, -350, 0, { y: 900, abs: true, s: 4, rx: 0.12, solid: false, cast: false });
  },
};
