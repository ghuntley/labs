// The Garner garden on the cheapest tier, built without downloaded textures: ceremony lawn to the west, reception pavilion to the east, house to the south.
import { PI, TAU, label } from '../../afternoon/view/kit.js';
import { KIT, FURN, tree, bush, cypress, leafy, ground, mountains, bottles } from '../../afternoon/view/parts.js';
import { KIT2, swag, tiedDrape, greatDrape, festoon, hedge, houseFront } from './common.js';
import { seatAt, DRAPE, PER_ROW } from '../places.js';

export async function plain(ctx, k) {
  await k.load(KIT, KIT2);
  const party = ctx.variant === 'party', r = k.rand;
  k.env({ sun: party ? { az: 250, el: 18, color: '#ffe4c4', power: 3.8, soft: 1 } : { az: 235, el: 26, color: '#ffecd4', power: 4.4, soft: 1 }, shadowRange: 50, haze: 0.0015, fog: { color: '#b8b8b0', density: 0.0005, sun: 0.4 }, ground: '#55584a', wind: 0.6,
    skyTint: [1.0, 1.0, 1.0], skySat: 0.8, ambientTint: [0.96, 1.0, 1.04], tint: [1.01, 1.0, 1.0], highlights: [0.01, 0.008, 0], shadows: [-0.004, 0.004, 0.004],
    exposure: party ? -0.6 : -0.1, autoExposure: 0.35, ambient: party ? 0.45 : 0.6, contrast: 1.22, sat: 0.92, bloom: 0.07, rays: 0.25, charFill: 0.08, rim: { color: '#fff0dc', power: 0.45 }, vignette: 0.5,
    shotLight: { preset: 'side', fill: 0.25, soft: 1.2 } });
  const white = k.m('plastic', { color: '#ece8de', rough: 0.5 }), cloth = k.m('linen', { color: '#f4eee2', double: true, scatter: 0.8, trans: 0.9 });
  const blush = k.m('linen', { color: '#e6cfb8', double: true, scatter: 0.8, trans: 0.9 });
  const lantern = k.m('lampshade', { color: '#fff0d8', glow: '#ffc080', glowK: party ? 2.2 : 1.1 });
  const chairs = [], spots = [], globes = [], posies = [], band = [];

  // ---- grounds
  ground(k, 'grass', 900);
  mountains(k, k.vc('grass', '#8a8a60', { relief: false, scale: 10, mapping: 'world' }), { r0: 260, r1: 600, h: 90, seed: 4, mask: a => 0.4 + 0.6 * Math.max(0, -Math.sin(a)) });
  // Whatever lies behind the half of the garden in use casts no shadow.
  const far = (on, fn) => (on && k.detail < 3 ? k.flat(fn) : fn());
  far(true, () => k.at(0, 0, 24, PI, () => houseFront(k, 56, { lit: party ? 0.9 : 0, door: 0 })));
  k.floor('limestone', -20, 21, 28, 24, 0.02);
  k.floor('pavers', -1.2, 15, 1.2, 21, 0.02); k.floor('pavers', 1.2, 17, 19, 19, 0.02);
  // a deep green backdrop
  const T = [];
  for (let x = -24; x <= 56; x += k.lo ? 10 : 6.5) T.push([x + r.range(-2, 2), -18 - r.range(0, 5), r.range(1.5, 2.1)]);
  for (let z = -12; z <= 22; z += 7) { T.push([-20 - r.range(0, 5), z, r.range(1.2, 1.6)]); T.push([52 + r.range(0, 5), z, r.range(1.3, 1.8)]); }
  T.push([-9.5, -11, 1.8], [10, -11, 1.9], [0.5, -16.5, 2.2], [13, -4, 1.6], [13.5, 11, 1.3], [-11.5, 16, 1.3]);
  for (const [x, z, s] of T) if (!k.min || r() < 0.4) far(z < -17 || x > 50 || (x > 16) !== party, () => tree(k, x, z, s));
  k.box('hedge', 14, 0, -24, 90, 7, 3, { b: 0 }); leafy(k, 14, 5, -22.3, 80, 3, 0.5, 120, 3);
  k.box('hedge', -26, 0, 2, 3, 5, 50, { b: 0 }); k.box('hedge', 57, 0, 2, 3, 6, 50, { b: 0 });
  for (let x = -12; x <= 12; x += 4) cypress(k, x + 2, -15.5, r.range(1.1, 1.5));
  for (let x = -13; x <= 14; x += 1.6) bush(k, x + r.range(-0.4, 0.4), -12.6 + r.range(-0.3, 0.3), r.range(1.3, 2.4));
  for (let z = -11; z <= 18; z += 2) bush(k, -12.7, z, r.range(1.1, 1.8));
  k.at(31, 0, -17, 0, () => hedge(k, 34, 2.8, 1.4)); k.at(48.5, 0, 3, PI / 2, () => hedge(k, 40, 2.8, 1.4));
  for (let x = 15; x < 48; x += 2.5) bush(k, x, -15.8, r.range(1.3, 2));
  for (let z = -14; z < 20; z += 3) bush(k, 47, z, r.range(1.3, 2));
  k.clutter('garden', [-13, -13, 14, -11.3], { count: 40, only: ['blooms', 'grass'], colors: ['#ffffff', '#f4e0e0'] });
  k.clutter('garden', [-13, -11, -11.6, 18], { count: 30, only: ['blooms', 'grass'] });
  k.clutter('garden', [14, -16, 48, -14.5], { count: 30, only: ['blooms', 'grass'] });

  // ---- ceremony
  k.floor(k.m('linen', '#f2eee6'), -0.9, -7.5, 0.9, 15, 0.015);
  k.floor(k.m('linen', '#f2eee6'), -3, -8, 3, -4, 0.016);
  for (let z = -3; z < 15; z += 1.1) k.decal('petals', [r.range(-0.4, 0.4), 0.02, z], [0, 1, 0], { size: 1.5, opacity: 0.9 });
  k.clutter('petals', [-0.85, -4, 0.85, 15], { y: 0.02, count: 50, shadow: false });
  k.model('arbor', 0, 0, -6.5, 0, [1.25, 1.15, 1.15]);
  // floral hedge behind the arbor
  k.box('hedge', 0, 0, -9.5, 9, 1.2, 1, { b: 0 });
  for (let x = -7; x <= 7; x += 1.3) bush(k, x, -11.2 - Math.abs(x) * 0.1, r.range(2.4, 3.4));
  for (let i = 0; i < 40; i++) posies.push([r.range(-7, 7), r.range(0.8, 2.6), -9.9 - r() * 0.3, r() * 6, 1.3]);
  for (let i = 0; i < 16; i++) posies.push([-4.2 + i * 0.56, 1.25 + r() * 0.1, -9.3 + r.range(-0.3, 0.3), r() * 6, 1.6]);
  for (const s of [-1, 1]) { k.model('roseball', s * 3.4, 0.3, -7.2, 0, 1.5); k.model('roseball', s * 4.6, 0.25, -7.8, 1, 1.2); }
  // paper lanterns in the trees behind the vows
  for (let i = 0; i < 26; i++) { const x = r.range(-11, 11), z = r.range(-12.5, -8), y = r.range(3, 6.5); globes.push([x, y, z, 0, r.range(0.8, 1.5)]); if (!k.min) k.flat(() => k.rod('rubber', [x, y, z], [x, y + 2.5, z], 0.004, 3)); }
  const taken = new Set(['-1,0,0', '-1,0,1']);

  // ---- the two great drapes across the cross aisle, on a flower-hung frame
  const silk = k.m('linen', { color: '#f6ead6', double: true, scatter: 0.9, trans: 1 });
  far(party, () => {
    const { x: X, z: Z, top, tie } = DRAPE, span = X + 1.5;
    for (const s of [-1, 1]) {
      k.box(white, s * span, 0, Z - 0.25, 0.24, top + 0.2, 0.24); k.box(white, s * span, 0, Z - 0.25, 0.46, 0.6, 0.46);
      k.box(white, s * (X + 0.12), 0, Z - 0.32, 0.12, top, 0.12);
      k.at(s * X, 0, Z, 0, () => {
        greatDrape(k, silk, top, tie, 3.6, s);
        if (!k.lo) greatDrape(k, blush, top, tie, 3.3, s, { back: -0.16, lean: 0.35, folds: 8 });
        k.torus('gold', 0, tie, 0.03, 0.23, 0.035);
        k.model('roseball', -s * 0.12, tie + 0.02, 0.3, 0, 0.8);
        for (let i = 0; i < 6; i++) posies.push([s * (X - 0.1 + (i % 2) * 0.08), tie - 0.25 - i * 0.17, Z + 0.3 + i * 0.02, i * 2, 1.0 - i * 0.1]);
      });
      // roses climbing the outer post
      for (let i = 0; i < 16; i++) posies.push([s * span + Math.sin(i * 1.3) * 0.14, 0.8 + i * 0.31, Z - 0.25 + Math.cos(i * 1.3) * 0.16, r() * 6, 1.25]);
      k.model('roseball', s * (span + 0.5), 0.35, Z + 0.3, 0, 1.3);
    }
    k.box(white, 0, top, Z - 0.25, span * 2 + 0.6, 0.22, 0.26);
    for (let i = 0; i < 4; i++) { const a = -span + i * span / 2; for (const f of [-0.05, -0.45]) swag(k, silk, [a, top + 0.2, Z + f], [a + span / 2, top + 0.2, Z + f], 0.22, 0.45); }
    for (let i = 0; i <= 26; i++) posies.push([-span + i * span / 13, top + 0.12 + r() * 0.12, Z + 0.02, r() * 6, 1.4]);
    for (const x of [-span / 2, 0, span / 2]) k.model('roseball', x, top + 0.05, Z + 0.1, x, 0.9);
  });
  // taller rose balls at the front of each block of seats
  for (const s of [-1, 1]) for (const z of [DRAPE.z + 0.75]) {
    k.model('flowerstand', s * 1.55, 0, z, r() * 6, [1.05, 0.74, 1.05]);
    for (const t of [-1, 1]) k.box(cloth, s * 1.55 + t * 0.09, 0.92, z + 0.08, 0.16, 0.1, 0.03, { b: 0, rz: t * 0.3 });
  }

  // ---- pavilion
  const X0 = 19, X1 = 41, Z0 = -13, Z1 = 18, TOP = 4.4, W = X1 - X0;
  const bulb = k.glow('#ffc070', party ? 6 : 3);
  far(!party, () => {
  const beamX = z => k.box(white, (X0 + X1) / 2, TOP, z, X1 - X0 + 0.6, 0.35, 0.3), beamZ = x => k.box(white, x, TOP, (Z0 + Z1) / 2, 0.3, 0.35, Z1 - Z0 + 0.6);
  beamX(Z0); beamX(Z1); beamZ(X0); beamZ(X1);
  const bays = 8, bz = (Z1 - Z0) / bays;
  for (let i = 0; i <= bays; i++) {
    const z = Z0 + i * bz; if (i && i < bays) k.box(white, 30, TOP + 0.35, z, W, 0.25, 0.2, { b: 0 });
    if (i < bays) for (let j = 0; j < 3; j++) { // billowing canopy
      const xa = X0 + j * W / 3, xb = xa + W / 3;
      k.grid(cloth, k.lo ? 4 : 8, k.lo ? 4 : 8, (u, v) => [xa + (xb - xa) * u, TOP + 0.55 - Math.sin(v * PI) * (0.55 + 0.15 * Math.sin(u * PI)), z + bz * v], { su: 8, sv: 4 });
    }
  }
  const edge = (a, b, n) => { for (let i = 0; i < n; i++) { const p = t => [a[0] + (b[0] - a[0]) * t, TOP + 0.05, a[1] + (b[1] - a[1]) * t]; swag(k, cloth, p(i / n), p((i + 1) / n), 0.3, 0.55); } };
  edge([X0, Z0], [X1, Z0], 6); edge([X0, Z1], [X1, Z1], 6); edge([X0, Z0], [X0, Z1], 8); edge([X1, Z0], [X1, Z1], 8);
  // dance floor
  const checker = k.sign('checker', 1, 1, (c, W) => { c.fillStyle = '#e8e4dc'; c.fillRect(0, 0, W, W); c.fillStyle = '#16161a'; c.fillRect(0, 0, W / 2, W / 2); c.fillRect(W / 2, W / 2, W / 2, W / 2); c.strokeStyle = 'rgba(128,128,128,.4)'; c.lineWidth = 2; c.strokeRect(0, 0, W / 2, W / 2); c.strokeRect(W / 2, W / 2, W / 2, W / 2); }, { repeat: true, px: 256, rough: 0.18, kind: 'polish' });
  k.box(white, 30, 0, 4, 10.3, 0.03, 10.3, { b: 0 });
  k.floor(checker, 25, -1, 35, 9, 0.035, { uv: 0.5 });
  // lights strung from the centre
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, c = Math.cos(a), s = Math.sin(a), t = Math.min(11 / Math.abs(c || 1e-3), (s > 0 ? 14 : 17) / Math.abs(s || 1e-3)); festoon(k, [30, 4.3, 4], [30 + c * t, TOP - 0.1, 4 + s * t], 0.5, party ? 0.7 : 1.4, bulb); }
  k.model('chandelier', 30, 4.5, 4, 0, 1.1);
  });
  for (let i = 0; i < 14; i++) globes.push([r.range(21, 39), r.range(3.4, 3.8), r.range(-11, 16), 0, r.range(0.9, 1.3)]);
  if (party) {
    for (const [x, z] of [[30, 4], [23, -6], [37, -6], [23, 12], [37, 12], [30, -8]]) k.light([x, 3.8, z], '#ffe0c0', 14, 10, { at: [x, 0, z], angle: 0.9, pen: 1, glow: 0.2 });
    k.light([30, 4.2, -3], '#fff0e0', 26, 12, { at: [30, 1, -8], angle: 0.6 });
  }

  const DRESS = {
    chairrow(k, w, h, d, o) {
      for (let i = 0; i < PER_ROW; i++) {
        const [x, , z, hd] = seatAt(o.side, o.row, i); chairs.push([x, 0, z, hd + r.range(-0.03, 0.03)]);
        if (!party && !taken.has(`${o.side},${o.row},${i}`) && r() < (i < 4 ? 0.95 : 0.7)) spots.push([x, z, PI + r.range(-0.15, 0.15), 'sit', 0, o.row * 0.5 + i * 1.2 + r() * 2]);
      }
      const ax = o.side * 1.45, z = seatAt(1, o.row, 0)[2];
      if (o.row % 2 === 0 && o.row) k.model('flowerstand', ax, 0, z - 0.75, r() * 6, 0.7); else posies.push([o.side * 1.72, 0.85, z + 0.28, 0, 1.2]);
    },
    arborpost() {}, drape() {}, loggia(k, w, h, d) { k.box('limestone', 0, 0, 0, w, h, d, { b: 0 }); },
    hedge(k, w, h, d) { hedge(k, w, h, d); },
    flowers() { k.model('flowerstand', 0, 0, 0, r() * 6, 1.1); },
    stage(k, w, h, d) {
      k.box(k.m('fabric', '#1c1c20'), 0, 0, 0, w, h - 0.04, d); k.box('wood_dark', 0, h - 0.04, 0, w + 0.05, 0.04, d + 0.05);
      for (let i = 0; i < 2; i++) k.box('wood_dark', 0, 0, d / 2 + 0.15 + i * 0.3, 2, 0.33 - i * 0.16, 0.3);
      k.drape(k.m('curtain', { color: '#e8dcc8', double: true }), 0, 4.2, -d / 2, w + 1, 4.2, { amp: 0.1 });
      k.box(white, 0, 4.2, -d / 2, w + 1.2, 0.2, 0.2);
      for (let i = 0; i < 14; i++) k.model('posy', -w / 2 + 0.3 + i * (w - 0.6) / 13, 0.15, d / 2 + 0.12, i, 1.7);
      for (const s of [-1, 1]) { k.model('roseball', s * (w / 2 - 0.2), 4.1, -d / 2 + 0.2, 0, 1.3); k.model('flowerstand', s * (w / 2 + 0.5), 0, d / 2, 0, 1.1); }
      k.model('drums', -2.4, h, -0.9); k.model('keys', 2.6, h, -0.6, -0.3); k.model('amp', -3.8, h, -1.3, 0.3); k.model('amp', 3.9, h, -1.3, -0.3); k.model('amp', 0.8, h, -1.5);
      k.model('mic', 0.5, h, 1.5);
      if (party) { band.push([27.6, -10.7, 0, 'sit_piano', 0.5], [32.77, -10.15, -0.3, 'talk_calm', 0.5]); }
    },
    banquet(k, w, h, d, o) {
      k.model('banquet'); k.model('centre', 0, 0.78, 0);
      const p = k.world(0, 0, 0);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + 0.2, c = Math.sin(a), s = Math.cos(a);
        chairs.push([p[0] + c * 1.25, 0, p[2] + s * 1.25, a + PI]);
        if (party && !k.min && (!k.lo || i % 2)) k.model('setting', c * 0.68, 0.78, s * 0.68, a + PI);
        if (party && r() < 0.3) spots.push([p[0] + c * 1.25, p[2] + s * 1.25, a + PI, 'sit_table']);
      }
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.cyl('wax', Math.sin(a) * 0.3, 0.78, Math.cos(a) * 0.3, 0.03, 0.1 + (i % 2) * 0.06, { seg: 8 }); k.ball(bulb, Math.sin(a) * 0.3, 0.91 + (i % 2) * 0.06, Math.cos(a) * 0.3, 0.012, [1, 1.6, 1], 6); }
    },
    barcounter(k, w, h, d, o) {
      FURN.barcounter(k, w, h, d, o);
      k.box(white, 0, 0, -0.85, w, 1.0, 0.4); for (let j = 0; j < 2; j++) { k.box(white, 0, 1.4 + j * 0.45, -0.9, w - 0.6, 0.04, 0.3); bottles(k, 0, 1.44 + j * 0.45, -0.9, w - 1, 16); }
      for (const s of [-1, 1]) k.box(white, s * (w / 2 - 0.3), 1, -0.9, 0.06, 1.4, 0.3);
      for (let i = 0; i < 9; i++) k.model('posy', -w / 2 + 0.3 + i * (w - 0.6) / 8, h - 0.12, d / 2 + 0.1, i, 1);
      if (party) { const p = k.world(0.5, 0, -0.55); band.push([p[0], p[2], PI / 2, 'idle']); }
    },
    caketable() { k.model('banquet', 0, 0, 0, 0, [0.75, 1.03, 0.75]); k.model('cake', 0, 0.8, 0, 0.5, 1.1); for (let i = 0; i < 8; i++) k.model('posy', Math.cos(i * 0.785) * 0.52, 0.85, Math.sin(i * 0.785) * 0.52, i, 0.7); },
    gifts(k, w, h, d) {
      k.box(cloth, 0, 0, 0, w, h, d, { b: 0.03 });
      for (let i = 0; i < 9; i++) { const s = r.range(0.2, 0.4), x = -1 + (i % 5) * 0.5, y = h + (i > 4 ? 0.3 : 0), z = r.range(-0.15, 0.15); k.box(k.vc('paper', r.pick(['#f0f0f0', '#c8c8d0', '#d8c8a8', '#a8b8c8'])), x, y, z, s, 0.3 * (s / 0.4) + 0.02, s, { ry: r() }); k.box('gold', x, y, z, s + 0.01, 0.3 * (s / 0.4) + 0.03, 0.04, { b: 0 }); }
    },
    tentpost(k, w, h) {
      k.box(white, 0, 0, 0, 0.35, TOP, 0.35); k.box(white, 0, 0, 0, 0.5, 0.4, 0.5);
      const p = k.world(0, 0, 0), side = Math.abs(p[0] - X0) < 0.1 || Math.abs(p[0] - X1) < 0.1, ry = side ? PI / 2 : 0;
      tiedDrape(k, blush, 0, 0.25, TOP, 1.6, ry, 1); tiedDrape(k, blush, 0, 0.25, TOP, 1.6, ry, -1);
      k.model('roseball', 0, 1.45, 0, 0, 0.9);
    },
  };
  for (const east of [false, true]) far(east !== party, () => k.dress(DRESS, k.def.props.filter(p => (p[1] > 16) === east)));
  k.instances('chiavari', chairs.filter(c => (c[0] > 15) === party)); if (!k.lo) k.instances('chiavari', chairs.filter(c => (c[0] > 15) !== party), {}, { cast: false });
  k.instances('globe', globes, { lantern }, { cast: false });
  k.instances('posy', posies, {}, { cast: false });

  // welcome sign and cocktail tables on the lawn
  k.at(3.2, 0, 15.5, -0.3, () => {
    for (const s of [-0.4, 0.4]) k.rod('wood_light', [s, 0, 0.1], [s * 0.4, 2, -0.1], 0.02); k.rod('wood_light', [0, 0, -0.6], [0, 1.9, -0.1], 0.02);
    k.quad(k.sign('welcome', 3, 4, (c, W, H) => { c.fillStyle = '#f6f1e6'; c.fillRect(0, 0, W, H); c.strokeStyle = '#b89a60'; c.lineWidth = 4; c.strokeRect(14, 14, W - 28, H - 28); label(c, 'Welcome', W / 2, H * 0.25, H * 0.1, '#6a5a40', { weight: 'italic 400' }); label(c, 'Tracy', W / 2, H * 0.45, H * 0.13, '#3a3028', { weight: 'italic 400' }); label(c, '&', W / 2, H * 0.58, H * 0.09, '#b89a60'); label(c, 'Doug', W / 2, H * 0.71, H * 0.13, '#3a3028', { weight: 'italic 400' }); }, { px: 384 }), 0, 0.8, 0.06, 0.8, 1.07, { rx: -0.1 });
  });
  if (party) {
    for (const [x, z] of [[28, 11.6], [38.4, -1.6], [39.4, 9.4], [21.8, 8.6]]) {
      k.lathe(cloth, x, 0, z, [[0.3, 0], [0.12, 0.5], [0.4, 1.05], [0, 1.07]], 16); k.model('posy', x, 1.15, z, 0, 1);
      band.push([x + 0.75, z + 0.1, -PI / 2 - 0.1, 'talk'], [x - 0.45, z + 0.65, 2.55, 'listen']);
    }
    // onlookers along the east edge of the floor, clear of the paths across it
    for (const [x, z, c] of [[36.9, 0.6, 'clap'], [37.0, 1.7, 'talk'], [36.8, 6.2, 'clap'], [31.2, 11.6, 'talk'], [32.1, 11.9, 'listen'], [27.4, -6.2, 'dance'], [32.6, -6.0, 'clap'], [21.4, 4.6, 'idle']]) band.push([x, z, Math.atan2(30 - x, 4 - z), c]);
  }
  // Fill the seats nearest the aisle first, so that thinner crowds still look full.
  const list = party ? [...band, ...r.shuffle(spots)] : spots.sort((a, b) => a[5] - b[5]);
  const guests = k.crowd(party ? 40 : 60, { kind: 'wedding' }, list);
  const each = fn => { if (guests?.set) for (let i = 0; i < guests.pinned; i++) fn(list[i], i); };
  k.shaft([-16, 8, 8], [-3, 0, -1], [6, 3], '#fff0dc', 0.15);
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
