// The back way where the doctor vanishes. A slot between buildings leads from the street into a low,
// timbered passage; an arch opens on a crooked run of steaming brick, a loading yard under a bridge,
// and a last narrow stretch that ends in three steps and a blank wall.
import { rng, clamp } from '../../core/util.js';
import { scene, THREE } from './lib/scene.js';
import { has, put as piece } from './lib/kit.js';
import * as A from './lib/arch.js';
import * as K from './lib/works.js';
import { N, S as SOUTH, E, W, block, span, floor, dial, frame } from './lib/plan.js';
import { palette, sheet, PANES, card, on, lit, mark, wear, wires } from './lib/street.js';
import { fill, grad, radial, type, dot, ring, grime, drips, spiral, pane } from './lib/paint.js';
import { veils } from './lib/air.js';
import { hatch, HATCH } from './hatch.js';
import { graded } from './lib/grade.js';
import { T as TUNE } from './lib/tuning.js';

const { PI, H, SEC } = A;

export const ALLEY = {
  slot: [-5.6, -3.7], street: 13,          // the way in from the street, between these z
  ceil: 3.5,                               // of the timbered passage
  arch: [0.4, 3.2], archX: 0.2, archW: 2.3, spring: 2.25,
  neck: 22, court: 31, end: 44, step: 41.2, rise: 0.51, tread: 0.36,
  post: [1.55, 30.2],                      // the leaning timber John watches from
};
const { slot, street, ceil, arch, archX, archW, spring, neck: NECK, court: COURT, end, step, rise, tread, post } = ALLEY;
export const WALL = frame(0, end, N, rise);
const LAMP = 0xffd27a, COLD = 0x30c8f0, PALE = 0xc8d8b8;
const aL = archX + archW / 2, aR = archX - archW / 2;

// The outline of the open ground. Seen from inside, each stretch runs left to right.
// [name, x, z, style] begins a stretch that ends at the next point.
const OUTLINE = [
  ['back', -2.8, -6.6, 'cellar'], ['back2', 2.2, -6.6, 'cellar'],
  ['slotS', 2.2, -5.6, 'slot'], ['mouth', street, -5.6, 'none'], ['slotN', street, -3.7, 'slot'],
  ['bill', 2.2, -3.7, 'cellar'], ['jambL', 2.0, 0.4, 'cellar'], ['archL', aL, 0.4, 'none'],
  ['runL0', aL, 3.2, 'dark'], ['runL1', 1.9, 3.2, 'dark'], ['runL2', 2.0, 6.4, 'dark'], ['runL3', 4.0, 10.2, 'dark'],
  ['yardL0', 4.1, 11.6, 'works'], ['yardL1', 7.6, 12.4, 'dock'], ['yardL2', 7.8, 20.6, 'works'], ['yardL3', 4.6, 22.4, 'works'],
  ['neckL0', 2.1, NECK + 0.6, 'brick'], ['nookL0', 2.0, 24.2, 'brick'], ['nookL1', 3.2, 24.2, 'nook'], ['nookL2', 3.2, 26.0, 'brick'], ['neckL1', 2.0, 26.0, 'brick'],
  ['hide', 1.95, 28.6, 'hide'],
  ['courtL0', 2.0, COURT, 'court'], ['courtL1', 3.3, COURT + 0.8, 'courtL'],
  ['endW', 3.3, end, 'none'],
  ['courtR1', -3.1, end, 'courtR'], ['courtR0', -3.1, COURT + 1.6, 'court'],
  ['neckR3', -1.9, COURT + 0.6, 'paint'], ['nookR0', -1.9, 28.8, 'paint'], ['nookR1', -3.1, 28.8, 'nook'], ['nookR2', -3.1, 27.0, 'paint'], ['neckR2', -1.9, 27.0, 'paint'],
  ['yardR3', -2.0, NECK + 0.4, 'works'], ['yardR2', -4.4, 21.2, 'stair'], ['yardR1', -4.2, 13.0, 'works'], ['yardR0', -0.6, 12.2, 'dark'],
  ['runR3', 0.9, 11.4, 'dark'], ['runR2', 0.8, 10.6, 'dark'], ['runR1', -1.2, 7.0, 'dark'], ['runR0', -1.4, 3.2, 'dark'], ['archR', aR, 3.2, 'none'],
  ['jambR', aR, 0.4, 'cellar'], ['west', -2.8, 0.4, 'cellar'],
];
const EDGES = OUTLINE.map(([id, x, z, kind], i) => { const n = OUTLINE[(i + 1) % OUTLINE.length]; return Object.assign(K.edge([x, z], [n[1], n[2]]), { id, kind }); });
const ED = Object.fromEntries(EDGES.map(e => [e.id, e]));

// The doctor's way.
export const ROUTE = [[archX, 0, 4.5], [0.4, 0, 6.8], [2.4, 0, 10.6], [2.2, 0, 13], [0.6, 0, 18], [0.1, 0, 23], [0, 0, 28], [0, 0, 33], [0, 0, 40.6]];

// Things standing in the way: [x, z, w, d, h, yaw].
const SOLID = [
  [6.7, 16.5, 2.0, 6.4, 1.1, 0],           // loading dock
  [-3.75, 17.4, 1.1, 7.2, 3, 0],           // the iron stair
  [4.6, 20.6, 1.6, 1.4, 2.0, 0.3],         // stacked cases in the yard
  [-1.6, 14.2, 1.3, 1.5, 1.9, 0.2],
  [1.55, 23.4, 0.9, 1.2, 1.9, 0],          // cases before the first nook
  [-1.45, 25.6, 0.9, 1.3, 1.9, 0],         // and before the second
  [2.75, 33.4, 1.0, 1.6, 1.0, 0],          // bins in the court
  [2.5, 37.6, 1.4, 1.6, 0.8, 0],           // coal
  [2.9, 39.6, 0.8, 0.9, 3, 0], [-2.7, 38.9, 0.8, 0.9, 3, 0],
  [-2.75, 40.2, 0.7, 1.6, 0.25, 0],        // doorstep
  [post[0] + 0.2, post[1], 0.5, 0.3, 3, 0],
  [1.2, end - 0.3, 0.3, 0.4, 1.4, 0],      // standpipe
  [-2.3, -6.0, 0.9, 1.0, 1.2, 0],
  [3.3, 9.9, 0.6, 0.6, 1, 0], [4.9, 13.6, 1.1, 1.3, 1.1, 0],
];

const LOOK = {
  sunI: 0.1, sun: [58, 200], sunCol: [0.7, 0.8, 0.55], amb: [0.016, 0.019, 0.011], gnd: [0.008, 0.008, 0.004], envI: 0.05,
  fog: 0.016, fogH: 0.1, fogCol: [0.007, 0.0075, 0.003], fogMax: 0.9, haze: 0.7, vol: 1.0, wet: 0.9, bounce: 0.8,
  lampCast: 0.85, lampCol: [1, 0.84, 0.42], coolCast: 0.5, coolCol: [0.82, 0.95, 0.7], tame: 0.2,
  tint: [1.05, 1.0, 0.9], sat: 1.0, con: 1.18, shadow: [1.0, 1.06, 0.92], mid: [1.1, 1.05, 0.82], high: [1.06, 1.04, 0.92], lift: [0, 0, 0], toe: 0.02,
  olive: 1, rim: [0.03, 0.035, 0.025], rimL: 0.5, fill: [0.012, 0.012, 0.009], meter: 0.008, exposure: 1.0, vig: 0.9, bloom: 0.16,
  skyHor: [0.008, 0.009, 0.005], skyGlow: [0.014, 0.013, 0.005],
};

export default base => ({
  ...base, look: 'alley', ...graded(LOOK, { center: [2, 0, 19], shadowRange: 30 }),
  mats: ['iron', 'rust', 'asphalt'],
  props: ['boxes'],
  build(k) {
    const r = rng(52), B = [];
    for (const e of EDGES) if (e.kind !== 'none') K.behind(k, e, e.w < 1.5 ? 0.8 : 1.6, 30, { lap: 0.2 });
    K.behind(k, ED.mouth, 1, 30);
    // the arch and the roof of the passage
    span(k, aL, 0, arch[0], aL + 3, 30, arch[1], { cam: true }); span(k, aR - 3, 0, arch[0], aR, 30, arch[1], { cam: true });
    span(k, aR, spring + 0.7, arch[0], aL, 30, arch[1], { cam: true, walk: false });
    span(k, -3, ceil, -7, 2.4, 30, arch[0], { cam: true, walk: false });
    // the end wall, hollow behind the door
    const hw = HATCH.w / 2;
    span(k, -6, 0, end, -hw, 30, end + 12, { cam: true }); span(k, hw, 0, end, 6, 30, end + 12, { cam: true });
    span(k, -hw, rise + HATCH.h, end, hw, 30, end + 12, { cam: true }); span(k, -hw, 0, end + HATCH.depth, hw, 30, end + 12, { cam: true });
    span(k, -hw, 0, end, hw, 4, end + 0.2, { cam: false, see: true });
    for (let i = 0; i < 3; i++) floor(k, -3.2, step + i * tread, 3.4, i < 2 ? step + (i + 1) * tread : end + 3, rise * (i + 1) / 3);
    for (const [x, z, w, d, h, yaw] of SOLID) block(k, x, z > step ? rise : 0, z, w, h, d, { yaw, cam: h > 2.5 });

    // upper storeys and the city beyond
    const up = (id, x, z, w, d, h, yaw, style, G, o = {}) => B.push({ id, x, z, w, d, h, yaw, style, seed: r.int(1, 1e5), lit: r.range(0.08, 0.25), fixed: true, solid: false, hero: true, ...o, arch: { base: 'none', ground: G, skew: 0.6, escape: false, oriel: false, blade: false, tiers: 'none', grime: 1.4, ...(o.arch || {}) } });
    up('w1', 11.6, 5, 12, 14, 24, W, 'tenement', 9); up('w2', -9.4, 6, 12, 14, 27, E, 'warehouse', 9);
    up('w3', 15, 17, 12, 14, 21, W, 'warehouse', 9, { crown: 'tank' }); up('w4', -11.6, 17, 11, 14, 30, E, 'tenement', 9);
    up('w5', 10.4, 27, 9, 14, 24, W, 'brownstone', 9); up('w6', -10.3, 27, 9, 14, 20, E, 'industrial', 9);
    up('w7', 10.4, 38, 13, 14, 24, W, 'warehouse', 9); up('w8', -10.2, 38, 13, 14, 27, E, 'tenement', 9);
    up('w9', 0, end + 7.2, 30, 14, 24, N, 'warehouse', 9, { crown: 'chimneys' });
    up('w10', 0, -14.2, 16, 14, 22, SOUTH, 'tenement', 6);
    B.push({ id: 'across', x: street + 22, z: -4.6, w: 30, d: 14, h: 34, yaw: W, style: 'tenement', seed: 71, lit: 0.45, fixed: true, solid: false, hero: true });
    B.push({ id: 'across2', x: street + 24, z: 22, w: 22, d: 14, h: 44, yaw: W, style: 'deco', seed: 72, lit: 0.3, fixed: true, solid: false });
    for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1; B.push({ id: 'f' + i, x: s * r.range(45, 75), z: -50 + i * 12, w: 24, d: 24, h: r.range(40, 90), style: r.pick(['deco', 'gothic', 'office', 'spire']), seed: r.int(1, 1e5), solid: false, fixed: true, lit: 0.3 }); }
    B.push({ id: 'far', x: 10, z: 120, w: 28, d: 28, h: 110, yaw: N, style: 'spire', crown: 'clock', seed: 9, solid: false, fixed: true, lit: 0.35, max: 130, flood: 0.8 });
    const lamps = [{ x: street + 6, y: 5, z: -4.6, color: 0xd8d8a0, k: 1.4, pool: 12, size: 1, glint: 1.5, baked: true }];
    k.city({ seed: 52, buildings: B, view: {
      streets: { roads: [{ axis: 'z', at: street + 8, from: -60, to: 60, width: 10, surface: 'asphalt', traffic: false }], blocks: [], props: { only: [], extra: [{ kind: 'lamp', x: street + 2.2, z: -1.5, y: 0, yaw: E, variant: 0 }] } },
      surface: 'asphalt', traffic: false, lamps, gain: { window: 0.7, shop: 0.5, sign: 0.4 }, skyline: { fogK: 1.5 },
    } });

    k.thing('hdoor', { at: WALL.p(0, 0, 0), yaw: N, show: false, lift: 1.2, size: 1, v: 0 });
    dial(k, 'seam', 0); dial(k, 'dim', 0);

    k.area(-5, -7, street, end);
    k.bounds = [-6, 0, -8, 14, 14, 46];
    k.mark('start', 0, -4, SOUTH); k.mark('a1', archX, 5, SOUTH); k.mark('a2', 2.2, 12.5, SOUTH); k.mark('a3', 0.4, 20, SOUTH); k.mark('a4', 0, 29, SOUTH);
    k.mark('endW', 0, end - 1.2, SOUTH, rise); k.mark('wait', 0.3, 35, SOUTH);
    k.mark('mouth', street - 2, -4.65, W); k.mark('peek', post[0] - 0.16, post[1] - 0.4, -0.12);
    k.mark('touch', 0, end - 0.5, SOUTH, rise); k.mark('within', 0.1, end + 2.4, SOUTH, rise);
    k.mark('cover', 2.6, 25.1, W); k.mark('cover2', -2.5, 27.9, E);
    k.shot('door', [0.1, 1.25, 34.5], WALL.p(0, 1.15, 0), { fov: 26, ap: 0.15 });
    k.shot('main', [0.6, 1.6, 29], [0, 2.0, end], { fov: 34 });
    scene(k, draw, { seed: 52, playExp: TUNE.playExp });
  },
});

// ---------------------------------------------------------------- pictures
// A works safety bill, weathered and torn at one corner.
const billArt = (i) => (x, w, h, r) => {
  const [bg, ink, acc, a, b, c] = [['#cfc6a4', '#2c3440', '#b08a2a', 'KEEP', 'SAFE', 'REPORT ALL LEAKS'], ['#c4bca8', '#5a1c14', '#2c3440', 'NIGHT', 'SHIFT', 'MEN WANTED'], ['#b8b49c', '#26302a', '#8a3a1c', 'BOXING', 'TONIGHT', 'MAIN EVENT 9PM'], ['#c8c0a8', '#1e2638', '#7a2a1c', 'MISSING', 'REWARD', 'HAVE YOU SEEN HIM']][i];
  // scraps of older bills beneath
  fill(x, 'rgba(190,180,150,.9)', w * 0.02, h * 0.3, w * 0.5, h * 0.66); fill(x, 'rgba(150,120,70,.9)', w * 0.1, h * 0.02, w * 0.5, h * 0.3);
  x.save(); x.beginPath();
  const m = w * 0.08, pts = [];
  const jag = (x0, y0, x1, y1, n, j) => { for (let q = 0; q < n; q++) { const t = q / n; pts.push([x0 + (x1 - x0) * t + (r() - 0.5) * j, y0 + (y1 - y0) * t + (r() - 0.5) * j]); } };
  jag(m, m, w - m, m, 8, 3); jag(w - m, m, w - m, h * 0.72, 8, 3); jag(w - m, h * 0.72, w * 0.7, h - m, 7, 16); jag(w * 0.7, h - m, m, h - m, 8, 5); jag(m, h - m, m, m, 10, 4);
  pts.forEach(([px, py], q) => (q ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); x.clip();
  fill(x, bg, 0, 0, w, h);
  x.strokeStyle = ink; x.lineWidth = w * 0.02; x.strokeRect(m + 10, m + 10, w - 2 * m - 20, h - 2 * m - 20);
  type(x, a, w / 2, h * 0.24, h * 0.11, { font: 'slab', color: ink, max: w * 0.68 });
  type(x, b, w / 2, h * 0.38, h * 0.11, { font: 'slab', color: ink, max: w * 0.68 });
  if (i === 0) { // a warning bolt
    x.fillStyle = acc; x.beginPath(); [[0.56, 0.46], [0.38, 0.64], [0.5, 0.64], [0.42, 0.8], [0.64, 0.58], [0.52, 0.58], [0.62, 0.46]].forEach(([u, v], q) => (q ? x.lineTo(u * w, v * h) : x.moveTo(u * w, v * h))); x.fill();
  } else if (i === 3) { fill(x, '#8a8474', w * 0.32, h * 0.47, w * 0.36, h * 0.3); dot(x, w / 2, h * 0.57, w * 0.07, '#3a362e'); x.fillStyle = '#3a362e'; x.beginPath(); x.ellipse(w / 2, h * 0.77, w * 0.15, h * 0.12, 0, PI, 0); x.fill(); }
  else { dot(x, w / 2, h * 0.62, w * 0.17, acc); ring(x, w / 2, h * 0.62, w * 0.13, bg, 4); for (let q = 0; q < 12; q++) { const t = q / 12 * PI * 2; x.strokeStyle = bg; x.lineWidth = 3; x.beginPath(); x.moveTo(w / 2, h * 0.62); x.lineTo(w / 2 + Math.cos(t) * w * 0.12, h * 0.62 + Math.sin(t) * w * 0.12); x.stroke(); } }
  type(x, c, w / 2, h * 0.85, h * 0.035, { font: 'cond', color: ink, max: w * 0.66 });
  // folds, damp and fading
  fill(x, 'rgba(60,50,30,.18)', w / 2 - 1, 0, 3, h); fill(x, 'rgba(60,50,30,.18)', 0, h / 2 - 1, w, 3);
  grime(x, w, h, r, 40, '70,55,25', 0.35, 0.35); grime(x, w, h, r, 20, '220,210,180', 0.3, 0.3); drips(x, w, h, r, 26, '60,45,20', 0.3);
  fill(x, grad(x, 0, h * 0.6, 0, h, 'rgba(60,45,20,0)', 'rgba(60,45,20,.45)'), 0, 0, w, h);
  x.restore();
};
const stencil = s => (x, w, h, r) => { type(x, s, w / 2, h / 2, h * 0.5, { font: 'sans', color: '#b8b090', max: w * 0.92, track: 0.12, alpha: 0.8 }); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 500; i++) fill(x, 'rgba(0,0,0,.8)', r() * w, r() * h, 2 + r() * 8, 1 + r() * 4); x.globalCompositeOperation = 'source-over'; };
// Wired glass, grimy, lit from within.
const wired = (c0, c1) => (x, w, h, r) => {
  fill(x, grad(x, 0, 0, 0, h, c1, c0, c1), 0, 0, w, h);
  fill(x, radial(x, w * 0.4, h * 0.3, 0, w * 0.6, 'rgba(255,245,210,.6)', 'rgba(255,245,210,0)'), 0, 0, w, h);
  x.strokeStyle = 'rgba(40,35,20,.25)'; x.lineWidth = 1;
  for (let i = -h; i < w; i += 12) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.moveTo(i + h, 0); x.lineTo(i, h); x.stroke(); }
  for (let i = 0; i < 12; i++) if (r() < 0.25) fill(x, 'rgba(25,22,15,.75)', (i % 4) * w / 4, Math.floor(i / 4) * h / 3, w / 4, h / 3);
  grime(x, w, h, r, 24, '40,32,15', 0.5);
};

// ---------------------------------------------------------------- drawing
const TOP = 9.2;
const MAT = { cellar: 'stock', slot: 'stock', dark: 'soot', works: 'soot', dock: 'soot', stair: 'brick', brick: 'brick', nook: 'soot', hide: 'brick', court: 'brick', courtL: 'brick', courtR: 'brick', paint: 'wash' };

async function draw(S, m) {
  const r = rng(52), lamps = [];
  palette(S, {
    stock: ['scan:stock', { color: 0x7c6a52, grime: 0.8 }], brick: ['scan:stock', { color: 0x7a6650, grime: 0.9 }], soot: ['scan:soot', { color: 0x5a4c40, grime: 1.4 }],
    wash: ['scan:wash', { color: 0x7a7860, grime: 1.6, wear: 1.6 }], endb: ['scan:stock', { color: 0x86704f, grime: 0.5 }],
    conc: ['scan:dressed', { color: 0x625e52, grime: 1.5 }], ashlar: ['scan:dressed', { color: 0x7a7464, grime: 1.4 }], render: ['scan:render', { color: 0x6e6a58, grime: 1.4 }],
    beam: ['scan:timber', { color: 0x5a4a36, grime: 1.3 }], boards: ['scan:boards', { color: 0x5e5040, grime: 1.2 }], slat: ['scan:timber', { color: 0x6a5840, grime: 1.1 }], sett: ['scan:setts', { color: 0x4a4640 }], tar: ['asphalt', { color: 0x3a3834 }], coal: ['rock', { color: 0x1c1c1c, scale: 0.4, rough: 0.7, clip: false }],
    lead: ['scan:cast', { tint: 0xb0aa9c }],
  });
  const [, bills] = await Promise.all([S.furnish(true), S.art('bills', { cut: 0.35, rough: 0.9, lit: 0.012, color: 0xa8a498, side: THREE.DoubleSide, kind: 'paper', finish: { grime: 0.5, wear: 0 } })]);
  const P = await sheet(S, {
    lit: { ...PANES, murk: [128, 192, pane('sheer', { warm: ['#e8e0a0', '#a8a060', '#4a4820'] })], wire: [256, 192, wired('#c8b878', '#5a5430')], wire2: [256, 192, wired('#a8b898', '#3a4434')] },
    cut: { b0: [384, 512, billArt(0)], b1: [256, 340, billArt(1)], b2: [256, 340, billArt(2)], b3: [256, 340, billArt(3)],
      s0: [512, 96, stencil('NO LOITERING')], s1: [512, 96, stencil('GOODS INWARD')], s2: [512, 96, stencil('KEEP CLEAR')],
      chalk: [192, 192, (x, w, h) => { x.strokeStyle = 'rgba(220,215,200,.7)'; x.lineWidth = 4; spiral(x, w / 2, h / 2, w * 0.42, 4); }] },
  }, { k: 0.8, cutLit: 0.015, views: true, cutArt: bills });
  if (!bills) S.get('cut').roughness = 0.85;

  // A practical: a pool thrown down from a shade, and a little of it returned from the ground.
  const pool = (p, o = {}) => {
    const { i = 30, range = 11, angle = 1.05, to, color = LAMP, spill = 0.06, halo = 1.1, ...rest } = o;
    const L = S.light(p[0], p[1], p[2], { target: to || [p[0], 0, p[2] + 0.01], angle, penumbra: 0.55, color, intensity: i, range, shadow: true, near: 0.25, haze: 0.6, ...rest });
    if (spill) S.light(p[0], Math.max(0.6, p[1] * 0.45), p[2], { color, intensity: i * spill, range: range * 0.7, haze: 0, min: 1, cast: rest.cast });
    lamps.push([p[0], p[1], p[2], i]);
    S.halo(p[0], p[1] + 0.05, p[2], halo, color, 0.16);
    return L;
  };
  const C = { S, m, P, r, pool, lamps };

  ground(C);
  m.shade = K.mottle({ amp: 0.2, top: TOP });
  for (const e of EDGES) if (e.kind !== 'none') stretch(C, e);
  m.shade = null;
  passage(C); tunnel(C); run(C); yard(C); neckway(C); court(C);
  overhead(C);
  S.haloOpts = { fog: 0.02, pull: 0.3 };
  S.faceLight({ color: 0xffd890, edge: 0xd8d8a8, fill: 0xc8c8a0, lamps, k: 1, play: 1.2 });
}

function ground({ S, m }) {
  // setts through the narrow ways, patched tarmac in the yard and the court
  m.use('sett').flat(5, 0.01, 2.5, 17, 20).flat(0, 0.01, 27, 8, 10);
  m.use('tar').flat(1.7, 0.012, 17.2, 14, 11.5).flat(0.1, 0.012, 36.5, 7.5, 11);
  // a gutter of flags down the middle of the run
  m.use('conc').grey(0.7);
  const g = [[archX, 3.2], [0.4, 6.7], [2.4, 10.4], [2.45, 11.6]];
  for (let i = 0; i < g.length - 1; i++) { const [x0, z0] = g[i], [x1, z1] = g[i + 1], L = Math.hypot(x1 - x0, z1 - z0); m.at((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), () => m.flat(0, 0.016, 0, 0.5, L + 0.1)); }
  K.grate(m, 0.4, 5.6); K.grate(m, 1.6, 16.5, 0.8, 1.0); K.grate(m, -0.3, 26.5); K.grate(m, 0.6, 37.5, 0.7, 0.7);
  S.decal('manhole', 0.9, 0.02, 35.2, 0.8); S.decal('manhole', 3.5, 0.02, 18.5, 0.8);
  wear(S, -1, 4, 3, 11, 6, ['grime', 'stain', 'papers'], 0.02, [0.8, 1.6]);
  wear(S, -3, 13, 5, 21, 12, ['oil', 'crack', 'stain', 'grime', 'papers'], 0.02, [1, 2.4]);
  wear(S, -1.5, 23, 1.5, 40, 10, ['stain', 'crack', 'grime', 'oil'], 0.02, [0.8, 1.8]);
  wear(S, 3, -5.3, 12, -4, 5, ['grime', 'papers', 'stain'], 0.02, [0.6, 1.2]);
}

// Features of particular stretches, in their own frames. Openings: [u, w, y0, y1, kind, what, depth].
const FEAT = {
  back: [[0.6, 1.1, 0, 2.5, 2, 'door', 0.45]],
  west: [[1.2, 1.6, 0.9, 2.6, 0, 'blind', 0.3], [-1.8, 1.0, 0, 2.3, 3, 'steel', 0.35]],
  slotS: [[-1.5, 1.0, 0, 2.4, 2, 'door', 0.4], [2.5, 1.0, 4.2, 5.8, 3, 'win', 0.3], [-2.5, 1.0, 4.4, 6, 3, 'win', 0.3]],
  slotN: [[1.8, 1.2, 1.4, 2.8, 2, 'barred', 0.35], [-2, 1.0, 4.5, 6.1, 3, 'glow', 0.3]],
  runL1: [[0, 1.0, 0, 2.5, 0, 'door', 0.5], [0, 1.0, 4.6, 6.2, 2, 'win', 0.3]],
  runL2: [[0.3, 1.8, 1.3, 3.0, 2, 'wire', 0.4], [-1, 1.0, 4.8, 6.4, 2, 'win', 0.3], [1.2, 1.0, 4.8, 6.4, 2, 'glow', 0.3]],
  runR1: [[-0.4, 1.1, 0, 2.6, 0, 'steel', 0.55], [0.8, 1.1, 4.6, 6.3, 0, 'win', 0.3]],
  runR0: [[0.4, 1.4, 1.5, 2.9, 2, 'barred', 0.35], [0, 1.1, 5, 6.6, 2, 'win', 0.3]],
  yardL1: [[-1.6, 2.6, 1.1, 4.0, 2, 'shutter', 0.5], [1.9, 2.2, 1.1, 3.8, 2, 'goods', 0.5], [-2.2, 1.6, 5.6, 7.8, 0, 'wire', 0.4], [0.2, 1.6, 5.6, 7.8, 0, 'blind', 0.4], [2.6, 1.6, 5.6, 7.8, 0, 'win', 0.4]],
  yardL2: [[0, 1.2, 0, 2.7, 0, 'door', 0.6], [0, 1.2, 4.6, 6.6, 0, 'glow', 0.35]],
  yardL0: [[0, 1.6, 1.6, 3.4, 2, 'wire2', 0.4]],
  yardR2: [[-2.6, 1.0, 3.4, 5.6, 3, 'door', 0.3], [-2.6, 1.0, 6.8, 9.0, 3, 'door', 0.3], [1.5, 1.1, 0, 2.6, 2, 'steel', 0.5], [1.8, 1.2, 4.4, 6.2, 2, 'glow', 0.3], [-0.3, 1.2, 4.4, 6.2, 2, 'win', 0.3], [1.8, 1.2, 7.2, 8.8, 2, 'win', 0.3]],
  yardR1: [[0, 1.8, 0, 3.2, 0, 'gate', 0.9], [0, 1.1, 5, 6.8, 0, 'win', 0.3]],
  nookL1: [[0, 1.1, 0, 2.6, 2, 'door', 0.35]], nookR1: [[0, 1.1, 0, 2.6, 0, 'steel', 0.35]],
  neckL1: [[0, 1.1, 4.2, 6.0, 2, 'win', 0.3]], neckR2: [[0.8, 1.2, 1.5, 3.0, 2, 'blind', 0.25], [-1, 1.1, 4.4, 6.2, 2, 'glow', 0.3], [1.2, 1.1, 4.4, 6.2, 2, 'win', 0.3]],
  neckR3: [[0, 1.1, 4.4, 6.2, 2, 'win', 0.3]],
  courtL1: [[-3.6, 1.2, 0, 2.8, 2, 'steel', 0.5], [3.8, 1.0, 1.8, 3.2, 2, 'barred', 0.35], [-3.5, 1.1, 4.8, 6.6, 2, 'win', 0.3], [0.5, 1.1, 4.8, 6.6, 2, 'win', 0.3], [4, 1.1, 4.8, 6.6, 2, 'glow', 0.3]],
  courtR1: [[-2.3, 1.1, 0.25, 2.9, 3, 'door', 0.55], [1.2, 1.5, 1.1, 3.9, 3, 'tall', 0.45], [4.2, 1.0, 4.6, 6.4, 3, 'win', 0.3], [1.2, 1.3, 5.2, 7.2, 3, 'win', 0.3], [-2.3, 1.1, 5.0, 6.8, 3, 'win', 0.3]],
};

function stretch(C, e) {
  const { S, m, P } = C, r = rng(e.id), hw = e.w / 2, mat = MAT[e.kind], low = e.kind === 'cellar', top = low ? ceil + 0.3 : TOP;
  const F = FEAT[e.id] || [];
  on(m, e, () => {
    m.use(mat);
    // each opening keeps its own depth
    K.wall(m, -hw, hw, 0, top, F.map(f => f.slice(0, 5)), 0, { ou: r() * 5 });
    for (const f of F) { m.use(mat); K.opening(m, f, 0, f[6]); feature(C, e, f, r, mat); }
    if (!low) {
      // a cap running back to the storeys above
      m.use('conc').flat(0, top, -2, e.w + 0.4, 4);
      if (e.w > 1.5 && e.kind !== 'nook') { m.use(mat); K.corbelled(m, -hw, hw, 3.9 + (e.kind === 'works' || e.kind === 'dock' ? 0.9 : 0), 3); }
    }
    // foot of the wall
    const skip = F.filter(f => f[2] < 0.5).map(f => [f[0] - f[1] / 2, f[0] + f[1] / 2]);
    if (e.kind === 'court' || e.kind === 'courtL' || e.kind === 'courtR' || e.kind === 'works') { m.use('ashlar').grey(0.8); K.courses(m, -hw, hw, 0, 2, { ch: 0.36, skip, seed: e.id }); }
    else if (!low && e.kind !== 'slot' && e.w > 1) {
      let a = -hw; m.use('conc').grey(0.8);
      for (const [s0, s1] of [...skip.sort((p, q) => p[0] - q[0]), [hw, hw]]) { if (s0 - a > 0.05) m.mould(SEC.plinth(0.7), a, s0, 0, 0, { ret: 0 }); a = s1; }
    }
  });
  // damp under the ledges and at the foot
  if (e.w > 2 && !low) {
    for (let i = 0; i < e.w / 3.5; i++) mark(S, e, r.pick(['leak', 'leak', 'grime', 'soot', 'crack']), r.range(-hw + 0.8, hw - 0.8), r.range(1.2, 3.4), r.range(1, 2), 0.012);
    for (const f of F) if (f[2] > 1 && r() < 0.7) mark(S, e, 'leak', f[0], f[2] - 0.9, [f[1] * 0.9, 1.6], 0.012);
  }
}

function feature({ S, m, P }, e, f, r, mat) {
  const [u, w, y0, y1, kind, what, d] = f, h = y1 - y0, s = K.springOf(f), z = -d + 0.04;
  const head = () => { if (kind !== 3) { m.use(mat).grey(0.85); K.ring(m, f, 0.24, 0.04); } else m.use('ashlar').on(u, y1, w + 0.4, 0.24, 0.05); };
  const fillIn = (cell, k = 1) => { const [mt, uv] = cell; m.use(mt).grey(k); if (kind === 3) m.card(u, y0 + h / 2, z, w, h, uv); else m.shape(A.archPts(u, y0, w, s, kind, 10), z, { uv: [u - w / 2 - uv[0] * w / (uv[2] - uv[0]), y0 - uv[1] * h / (uv[3] - uv[1]), w / (uv[2] - uv[0]), h / (uv[3] - uv[1])], cell: uv }); };
  const back = (mt, k = 1) => { m.use(mt).grey(k); if (kind === 3) m.face(u, y0 + h / 2, z, w, h); else m.shape(A.archPts(u, y0, w, s, kind, 10), z); };
  const sill = () => m.use('ashlar').mould(SEC.sill(1.3), u - w / 2 - 0.1, u + w / 2 + 0.1, y0 - 0.19, 0);
  switch (what) {
    case 'door': {
      head(); back('dark');
      const dh = Math.min(2.2, s - y0 + 0.1), dw = Math.min(1.05, w - 0.04);
      if (y0 + dh < y1 - 0.15) { fillIn(P.lit(r() < 0.4 ? 'murk' : 'dark'), 0.5); m.use('beam').box(u, y0 + dh, z + 0.05, w, 0.1, 0.1); }
      const tint = r.pick([0x2c3a2e, 0x4a2a22, 0x30343a, 0x4a4030]);
      if (S.bare) m.m('paint', 0x2a3028).face(u, y0 + dh / 2, z + 0.03, w, dh);
      else if (S.lv < 3 || has(m, 'leaf')) A.door(m, u, y0, dw, dh, { depth: -z - 0.08, mat: 'paint', tint });
      else S.prop('door', ...m.world(u, y0, z + 0.08), e.yaw, { variant: 'poor', s: [dw, dh / 2.15, 1], color: tint, contact: false });
      if (y0 < 0.4) m.use('ashlar').box(u, 0, z / 2 + 0.12, w + 0.2, Math.max(0.12, y0), d + 0.24);
      break;
    }
    case 'steel': {
      head(); back('dark');
      const dh = Math.min(h, s - y0 + 0.15);
      m.m('paint', r.pick([0x3a4038, 0x4a3a30, 0x2e3438])).box(u, y0, z + 0.03, w, dh, 0.06);
      m.use('iron'); for (const y of [0.4, 1.1, 1.8]) m.on(u, y0 + y, w - 0.1, 0.08, 0.02, { z: z + 0.06, bev: 0 });
      m.on(u + w / 2 - 0.15, y0 + 1.0, 0.04, 0.25, 0.06, { z: z + 0.06 });
      if (m.hi) for (let i = 0; i < 8; i++) for (const q of [-1, 1]) m.ball(u + q * (w / 2 - 0.08), y0 + 0.2 + i * 0.27, z + 0.065, 0.014, { rows: 2, fixed: 5 });
      break;
    }
    case 'goods':
      head(); back('dark');
      if (S.lv < 3 || has(m, 'leaf')) A.door(m, u, y0, w, 2.3, { depth: -z - 0.1, mat: 'paint', tint: 0x4a3c2c, double: true });
      else S.prop('doorDouble', ...m.world(u, y0, z + 0.1), e.yaw, { variant: 'poor', s: [w / 1.8, 1.05, 1], color: 0x4a3c2c, contact: false });
      break;
    case 'shutter':
      head(); back('dark');
      m.m('paint', 0x4a4c40).face(u, y0 + (s - y0) / 2, z + 0.02, w, s - y0);
      if (!m.bare) for (let y = y0 + 0.05; y < s; y += m.lo ? 0.3 : 0.1) m.box(u, y, z + 0.04, w, 0.05, 0.03, { bev: 0, skip: 'k' });
      m.use('iron'); for (const q of [-1, 1]) m.box(u + q * (w / 2 - 0.04), y0, z + 0.06, 0.08, s - y0, 0.1, { bev: 0 });
      m.box(u, s - 0.3, z + 0.15, w, 0.32, 0.3); m.box(u, y0, z + 0.06, w, 0.08, 0.06);
      break;
    case 'gate':
      head(); back('dark'); m.use('iron'); K.bars(m, u, w, y0, s + 0.3, -0.25, 0.13);
      m.box(u, s, -0.25, w, 0.06, 0.04, { bev: 0 });
      break;
    case 'blind':
      head(); sill(); back('soot', 0.8);
      break;
    case 'tall': {
      // a tall window in a heavy stone surround
      fillIn(P.lit('dark'));
      A.window_(m, u, y0, w, h, { depth: d - 0.08, tint: 0x2a2620, cols: 2, rows: 6, fw: 0.09, sash: true });
      m.use('ashlar');
      for (const q of [-1, 1]) K.courses(m, u + q * (w / 2 + 0.2) - 0.2, u + q * (w / 2 + 0.2) + 0.2, y0 - 0.2, 6, { ch: (h + 0.2) / 6, d: 0.12, len: 0.5, seed: q + 5 });
      m.on(u, y1, w + 0.9, 0.4, 0.14); m.mould(SEC.ogee(1.2), u - w / 2 - 0.55, u + w / 2 + 0.55, y1 + 0.4, 0.05);
      m.on(u, y0 - 0.25, w + 1.0, 0.25, 0.28, { bev: 0.03 });
      for (const q of [-1, 1]) A.corbel(m, u + q * (w / 2 + 0.2), y0 - 0.75, 0.25, 0.5, 0.24, true);
      break;
    }
    default: {
      head(); sill();
      const cell = what === 'wire' ? 'wire' : what === 'wire2' ? 'wire2' : what === 'glow' ? r.pick(['murk', 'shade', 'blind']) : what === 'barred' ? (r() < 0.5 ? 'wire2' : 'dark') : 'dark';
      fillIn(P.lit(cell), what === 'barred' ? 0.35 : r.range(0.4, 0.7));
      const big = w > 1.4;
      A.window_(m, u, y0, w, s - y0, { depth: d - 0.08, tint: 0x26241e, cols: big ? 5 : 2, rows: big ? 4 : 3 });
      if (what === 'barred' || (y0 < 2 && what !== 'win')) { m.use('iron'); K.bars(m, u, w, y0, s + (y1 - s) * 0.6, -0.08); }
    }
  }
}

// Props of the shared library, with a plain stand-in where there is none.
const STAND = { trash: [0.28, 0.85], crate: [0.8, 0.7, 0.6], barrel: [0.3, 0.9], boxes: [0.8, 0.9, 0.6] };
function put(S, id, x, y, z, yaw = 0, o = {}) {
  const st = STAND[id], n = Math.abs(Math.round(x * 3.7 + z * 5.3));
  if (o.min && S.lv < o.min) return;
  if (S.props?.has('can')) {
    const hero = !!o.hero, q = { hero, s: o.s || 1, k: 0.8 };
    if (id === 'trash') return void S.found(n % 2 ? 'can' : 'can2', x, y, z, yaw, q);
    if (id === 'barrel') return void S.found(o.variant === 'drum' ? 'drum' : 'barrel', x, y, z, yaw, q);
    if (id === 'bucket') return void S.found('bucket', x, y, z, yaw, q);
    if (id === 'crate') {
      if (y > 1.5) return void S.found('crate', x, y - 0.7 + 0.464, z, yaw, q);
      return void S.found(o.variant === 'slatted' ? 'crate' : 'crate2', x, y, z, yaw, q);
    }
  }
  if (st && (S.bare || !S.c.props?.get)) { const m = S.m; m.m('matte', 0x3a3630); if (st.length === 2) m.cyl(x, y, z, st[0], st[1], { fixed: 8 }); else m.box(x, y, z, st[0], st[1], st[2], { yaw }); return; }
  S.prop(id, x, y, z, yaw, { contact: false, ...o });
}
// A stack of packing cases filling a footprint.
function cases(S, x, z, w, d, h, yaw, seed) {
  const r = rng(seed), f = frame(x, z, yaw), nz = Math.max(1, Math.round(d / 0.65)), nx = Math.max(1, Math.round(w / 0.8)), ny = Math.round(h / 0.7);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (let k = 0; k < ny; k++) {
    if (k === ny - 1 && ny > 1 && (i + j) % 2 && nx * nz > 1) continue;
    const [px, pz] = f((i - (nx - 1) / 2) * w / nx + r.range(-0.03, 0.03), (j - (nz - 1) / 2) * d / nz);
    K.crate(S.m, px, k * 0.7, pz, w / nx - 0.02, 0.7, d / nz - 0.02, yaw + r.range(-0.08, 0.08), { mat: 'boards', boards: 'slat', k: r.range(0.9, 1.5), hero: seed === 7 && j === 0 });
  }
}

// ---------------------------------------------------------------- the way in
function passage({ S, m, P, pool }) {
  const zc = (slot[0] + slot[1]) / 2;
  // roof and timbers of the low passage
  m.use('conc').grey(0.6).flat(-0.3, ceil, -3.1, 5.4, 7.2, { down: true });
  m.use('beam');
  for (let z = -6.2; z < 0.4; z += 1.3) K.baulk(m, [-2.9, ceil - 0.14, z], [2.3, ceil - 0.14, z], 0.2, 0.28);
  K.baulk(m, [-0.3, ceil - 0.41, -6.6], [-0.3, ceil - 0.41, 0.4], 0.26, 0.28);
  // a timber frame at the mouth of the slot, braced at the corners
  for (const x of [2.35, 5.5, 9]) {
    for (const s of [-1, 1]) {
      const z = zc + s * 0.86;
      K.baulk(m, [x, 0, z], [x, 3.3, z], 0.2, 0.16, x < 3);
      K.baulk(m, [x, 2.55, z], [x, 3.2, z - s * 0.6], 0.14, 0.14, x < 3);
    }
    K.baulk(m, [x, 3.27, zc - 0.975], [x, 3.27, zc + 0.975], 0.22, 0.24, x < 3);
  }
  // braces carrying an overhang down one side of the slot
  m.use('render').box(7.7, 3.6, slot[1] - 0.25, 10.6, 5.6, 0.5);
  m.use('beam'); for (let x = 3.2; x < 12.5; x += 1.5) m.beam([x, 2.9, slot[1]], [x, 3.6, slot[1] - 0.45], 0.12, 0.16);
  // the pier at the corner
  m.use('stock'); m.at(2.2, 0, slot[1], W, () => K.pier(m, 0.25, 0.5, ceil, 0.18, { foot: 0.5 }));
  // the bill
  on(m, ED.bill, () => { K.bill(m, P.cut('b0'), -0.75, 1.75, 0.62, 0.82, { curl: 0.06, rz: 0.03 }); m.use('iron'); K.conduits(m, -1.6, 2.0, 2.95, 2, { drop: 1.3 }); });
  on(m, ED.back, () => { K.bill(m, P.cut('b2'), -1.2, 1.7, 0.55, 0.73, { flip: true }); m.use('rust'); K.pipe(m, [[-2.5, 2.9, 0.15], [2.3, 2.9, 0.15], [2.3, 0, 0.15]], 0.06); });
  on(m, ED.west, () => { m.use('rust'); K.pipe(m, [[-0.4, 0, 0.14], [-0.4, 3.0, 0.14], [3.4, 3.0, 0.14]], 0.07); m.m('paint', 0x6a2018); K.valve(m, -0.4, 1.3, 0.36, 0.13); });
  put(S, 'barrel', -2.35, 0, -6.1, 0.4, { variant: 'poor' }); put(S, 'crate', -2.3, 0, -5.4, 1.5, { variant: 'slatted', min: 1 });
  // the great shade
  pool(K.hung(m, 0.9, 2.62, -2.75, ceil - 0.28, 0.36, { k: 1.8, hero: true }), { i: 14, range: 8, angle: 1.1, to: [1.3, 0, -2.6], priority: 2, halo: 1.3 });
  // light from the street down the slot
  S.light(street + 3, 4.2, zc + 0.6, { target: [4, 0.5, zc], angle: 0.32, penumbra: 0.6, color: PALE, intensity: 160, range: 22, shadow: true, cast: false, vol: 1.2, haze: 0.5, priority: 1 });
  S.light(street + 1, 3, zc, { color: PALE, intensity: 10, range: 10, cast: false, haze: 0.6 });
  S.emit('steam', 10.5, 0, zc + 0.5, { size: 0.5, rate: 0.35, min: 1 });
  veils(S, [[street + 3, -1, zc, 14, 12, H, [0.07, 0.075, 0.05], 1.2], [street + 9, -1, zc, 20, 16, H, [0.06, 0.065, 0.045], 1]], { scale: 0.08, near: 3, k: 0.35 });
  // a gate folded back at the street
  m.use('iron'); A.railing(m, [[street - 0.1, 0, slot[0] + 0.06], [street - 1.8, 0, slot[0] + 0.06]], 2.4, { spear: true });
}

function tunnel({ S, m }) {
  const L = arch[1] - arch[0], hole = [0, archW, 0, spring + archW / 2, 0];
  for (const [z, yaw, top] of [[arch[0], N, ceil + 0.3], [arch[1], SOUTH, TOP]]) m.at(archX, 0, z, yaw, () => {
    m.use('stock'); K.wall(m, -archW / 2, archW / 2, 0, top, [hole], 0); K.opening(m, hole, 0, 0.05);
    m.use('stock').grey(0.8); K.ring(m, hole, 0.32, 0.07, { n: S.lo ? 9 : 15 });
    m.use('ashlar'); for (const s of [-1, 1]) m.on(s * (archW / 2 + 0.16), spring - 0.2, 0.4, 0.2, 0.1);
  });
  m.at(archX, 0, arch[0], N, () => {
    m.use('soot'); K.vault(m, hole, L, { ribs: [L / 2], rib: 0.1 });
    m.wall(-archW / 2, 0, -archW / 2, -L, 0, spring); m.wall(archW / 2, -L, archW / 2, 0, 0, spring);
    // a timber transom and posts, as if the arch had been shored
    m.use('beam'); K.baulk(m, [-archW / 2 + 0.05, spring + 0.35, -0.35], [archW / 2 - 0.05, spring + 0.35, -0.35], 0.18, 0.2, true);
    for (const s of [-1, 1]) K.baulk(m, [s * (archW / 2 - 0.08), 0, -0.35], [s * (archW / 2 - 0.08), spring + 0.3, -0.35], 0.14, 0.16, true);
  });
  // the mass over the arch
  m.use('soot').box(archX, spring + archW / 2 + 0.2, (arch[0] + arch[1]) / 2, 8, TOP - spring - archW / 2 - 0.2, L - 0.02, { skip: 'fk' });
  m.at(archX, 0, arch[0], N, () => K.face(m, -4, 4, ceil, TOP, -0.05));
  S.emit('drips', archX + 0.4, spring + 1, 1.8, { size: [1.5, 0.2, 2], min: 1 });
}

// ---------------------------------------------------------------- the crooked run
function run({ S, m, P, pool }) {
  // mains along the right-hand wall, stepping round the bend
  const along = (ids, y, out) => ids.flatMap((id, i) => { const e = ED[id], a = e.p(-e.w / 2 + 0.1, y, out), b = e.p(e.w / 2 - 0.1, y, out); return i ? [b] : [a, b]; });
  m.use('rust'); K.pipe(m, along(['runR2', 'runR1', 'runR0'], 3.3, 0.22), 0.11);
  m.use('lead'); K.pipe(m, along(['runR2', 'runR1', 'runR0'], 3.62, 0.14), 0.05);
  m.use('iron'); K.pipe(m, along(['runL1', 'runL2', 'runL3'], 3.5, 0.16), 0.07);
  on(m, ED.runR1, () => {
    m.use('rust'); K.pipe(m, [[1.4, 3.3, 0.22], [1.4, 0.9, 0.22], [1.4, 0.9, 0]], 0.08); m.m('paint', 0x6a2018); K.valve(m, 1.4, 1.6, 0.45);
    m.use('iron'); K.vent(m, 1.3, 2.3, 0.7, 0.6);
  });
  on(m, ED.runL2, () => { m.use('iron'); A.downpipe(m, -1.9, 0, TOP, { r: 0.07 }); K.bill(m, P.cut('b1'), -1.25, 1.7, 0.5, 0.66); });
  on(m, ED.runR0, () => { m.use('iron'); A.downpipe(m, 1.5, 0, TOP, { r: 0.07 }); K.conduits(m, -1.9, 1.2, 3.0, 3, { drop: -1.2 }); });
  // a flying shore across the gap
  m.at(1.4, 0, 8.5, 0.48, () => {
    m.use('beam').box(0, 5.2, 0, 3.6, 0.26, 0.24);
    for (const s of [-1, 1]) { m.box(s * 1.55, 4.0, 0, 0.14, 2.6, 0.3); m.beam([s * 1.5, 4.2, 0], [s * 0.4, 5.25, 0], 0.16, 0.16); m.beam([s * 1.5, 6.4, 0], [s * 0.5, 5.4, 0], 0.16, 0.16); }
  });
  put(S, 'trash', 3.35, 0, 9.9, 1, { variant: 'poor' }); put(S, 'c:trashbag', 1.55, 0, 4.0, 2, { min: 1 }); put(S, 'bucket', -0.95, 0, 4.2, 0, { variant: 'poor', min: 1 });
  // one lamp beyond the arch, so that whoever passes is seen against it
  let p; on(m, ED.runL2, () => { p = K.neck(m, 1.6, 3.5, 0.9, 0.28); });
  pool(p, { i: 34, range: 12, angle: 1.0, to: [1.2, 0, 8.2], color: 0xe8e0a8, cast: false, priority: 1 });
  S.light(2.4, 2.6, 11.5, { target: [0.6, 1.2, 4], angle: 0.3, penumbra: 0.7, color: 0xd8dcb0, intensity: 40, range: 14, cast: false, haze: 0.8, min: 1 });
  S.emit('steam', 0.4, 0, 5.6, { size: 0.7, rate: 0.45 });
  S.emit('steam', ...ED.runR1.p(1.3, 2.6, 0.2), { size: 0.45, rate: 0.4, dir: [Math.sin(ED.runR1.yaw), 0.4, Math.cos(ED.runR1.yaw)], min: 1 });
  S.light(...ED.runL2.p(0.3, 2.1, 0.6), { color: LAMP, intensity: 3, range: 4, haze: 0, min: 2 });
  veils(S, [[2.3, 0, 11, 8, 7, 0.3, [0.05, 0.052, 0.03], 1]], { scale: 0.1, near: 3 });
}

// ---------------------------------------------------------------- the loading yard
function yard({ S, m, P, pool, r }) {
  const D = ED.yardL1;
  // the dock: a concrete deck on brick, timber bumpers, steps at one end
  m.use('conc').span(5.7, 0.95, 13.3, 7.9, 1.1, 19.7, { bev: 0.02 });
  m.use('soot').span(5.8, 0, 13.4, 7.9, 0.95, 19.6, { skip: 'tb' });
  m.use('beam'); for (let z = 13.8; z < 19.5; z += 1.3) m.box(5.72, 0.45, z, 0.14, 0.55, 0.3, { bev: 0.02 });
  m.use('iron').box(5.7, 1.04, 16.5, 0.04, 0.07, 6.4, { bev: 0 });
  // canopy on tie rods
  on(m, D, () => {
    m.use('iron').box(-0.1, 4.45, 1.3, 7, 0.12, 2.6, { bev: 0.01 });
    m.m('paint', 0x2e342c); for (let x = -3.5; x < 3.4; x += 0.5) m.box(x, 4.57, 1.3, 0.46, 0.03, 2.6, { bev: 0 });
    m.use('iron'); for (const x of [-3.3, -0.1, 3.1]) { m.rod([x, 4.55, 2.5], [x, 5.5, 0], 0.02); m.on(x, 5.4, 0.2, 0.25, 0.05); }
    card(m, P.cut('s1'), -1.6, 4.25, 0.012, 2.4, 0.4);
    // a hoist beam over the upper door
    m.use('iron').at(0.2, 8.3, 0, -H, () => A.girder(m, 0.9, 0, 0, 1.8, 0.3, 0.2));
    m.cyl(0.2, 8.15, 1.6, 0.14, 0.06, { axis: 'x', n: 12 }); m.rod([0.2, 8.15, 1.72], [0.2, 5.6, 1.72], 0.012); m.torus(0.2, 5.5, 1.72, 0.08, 0.02, { n: 8, m: 4 });
    for (const x of [-3.4, 0.2, 3.6]) { m.use('soot'); K.buttress(m, x, 0.6, [[4.3, 0.35]]); }
  });
  // goods on the dock
  put(S, 'crate', 6.6, 1.1, 14.2, 1.5, { variant: 'poor' }); put(S, 'crate', 6.7, 1.8, 14.25, 1.7, { variant: 'poor' }); put(S, 'barrel', 6.4, 1.1, 15.4, 0, { variant: 'drum', color: 0x3a4034 });
  put(S, 'boxes', 6.9, 1.1, 18.9, 1.4, { variant: 'poor' }); put(S, 'c:pallet', 6.5, 1.1, 17.2, 0.2, { min: 1 }); put(S, 'c:keg', 6.3, 1.1, 16.1, 0, { min: 1 });
  put(S, 'crate', 7.1, 1.1, 16.4, 1.2, { variant: 'slatted', min: 1 });
  let p = K.hung(m, 6.3, 3.9, 15.2, 4.45, 0.3);
  pool(p, { i: 36, range: 12, angle: 1.1, to: [5.2, 0, 15.4], priority: 1 });
  K.hung(m, 6.3, 3.9, 18.4, 4.45, 0.3, { k: 0.05 }); // the other is dead

  // the iron stair up the far side
  on(m, ED.yardR2, () => {
    m.use('iron');
    K.stair(m, 3.2, 0, -1.6, 3.4, 0.95); K.landing(m, -3.7, -1.6, 3.4, 1.1, { ends: 'l' });
    for (const x of [-3.6, -1.7, 0.8]) m.cyl(x, 0, 1.0, 0.045, x > 0 ? 1.6 : 3.3, { n: 8 });
    // and a ladder on to the landing above
    K.landing(m, -3.7, -1.2, 6.8, 1.1);
    for (const x of [-1.75, -1.3]) m.rod([x, 3.4, 1.18], [x, 7.8, 1.18], 0.02);
    for (let y = 3.7; y < 7.8; y += 0.3) m.rod([-1.75, y, 1.18], [-1.3, y, 1.18], 0.014, { fixed: 4 });
  });
  on(m, ED.yardL2, () => { p = K.neck(m, 1.1, 3.3, 0.7, 0.26); m.use('iron'); A.downpipe(m, -1.4, 0, TOP, { r: 0.08 }); });
  pool(p, { i: 34, range: 12, angle: 1.05, to: [1.6, 0, 19.5], spill: 0.1 });
  on(m, ED.yardR1, () => { const q = K.bulkhead(m, 1.3, 2.6, { k: 1.6 }); S.light(...q, { color: LAMP, intensity: 5, range: 6, haze: 0.5, min: 1 }); });
  on(m, ED.yardL0, () => { m.use('rust'); K.pipe(m, [[-1.6, 0, 0.2], [-1.6, 4.2, 0.2], [1.7, 4.2, 0.2]], 0.12); });
  S.light(...ED.yardL0.p(0, 2.4, 0.8), { color: PALE, intensity: 4, range: 5, haze: 0, cast: false, min: 2 });

  // a covered bridge between the warehouses
  m.at(1.7, 0, 17.6, 0.12, () => {
    const y = 7.4, L = 13.5;
    m.use('iron'); for (const s of [-1, 1]) { A.girder(m, 0, y - 0.45, s * 1.1, L, 0.45, 0.25); for (const q of [-1, 1]) m.beam([q * 6.2, y - 2.6, s * 1.1], [q * 3.6, y - 0.4, s * 1.1], 0.18, 0.18); }
    m.use('beam').box(0, y, 0, L, 0.15, 2.5);
    for (const s of [0, PI]) m.at(0, y + 0.15, 0, s, () => {
      const holes = [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5].map(x => [x, 1.3, 0.8, 2.0]);
      m.m('paint', 0x3e4638); K.wall(m, -L / 2, L / 2, 0, 2.5, holes, 0.12, { z: 1.2 });
      holes.forEach(([x], i) => { card(m, P.lit((i + (s ? 1 : 0)) % 3 ? 'dark' : 'wire'), x, 1.4, 1.1, 1.3, 1.2, 0.45); m.use('iron').box(x, 0.8, 1.14, 0.04, 1.2, 0.04, { bev: 0 }).box(x, 1.4, 1.14, 1.3, 0.04, 0.04, { bev: 0 }); });
    });
    m.use('rust').at(0, y + 2.65, 0, H, () => m.ext([[-1.5, 0], [1.5, 0], [0, 0.8]], L, -L / 2));
    m.use('rust'); K.pipe(m, [[-6.5, y - 0.8, 1.6], [6.5, y - 0.8, 1.6]], 0.16);
  });
  // cover in the yard
  cases(S, 4.6, 20.6, 1.6, 1.3, 2.1, 0.3, 3);
  cases(S, -1.6, 14.2, 0.8, 1.3, 2.1, 0.2, 4); put(S, 'barrel', -1.0, 0, 13.9, 0, { variant: 'poor' }); put(S, 'barrel', -1.15, 0, 14.6, 1, { variant: 'drum', color: 0x40342a });
  m.m('cloth', 0x3e4234); K.tarp(m, 4.9, 13.6, 1.0, 1.2, 1.1, 5);
  for (const [id, x, z, v] of [['trash', -2.6, 20.9, 'open'], ['trash', -3.2, 20.6, 'poor'], ['barrel', 3.9, 12.6, 'poor'], ['boxes', -0.4, 13.0, 'open'], ['c:pallet', 3.6, 21.6], ['c:mattress', -2.4, 13.3], ['c:bottlecrate', 5.3, 19.9], ['c:chairDown', -2.9, 19.6]]) put(S, id, x, 0, z, r() * 6, { variant: v, min: id[1] === ':' ? 2 : 0 });
  S.emit('steam', 3.6, 0, 20.5, { size: 0.5, rate: 0.25, min: 1 });
  // cold light falling between the roofs
  S.light(-3, 16, 22, { target: [2, 0, 15], through: [0, 8, 18.5], size: [5, 4], gobo: 'bars', slats: 5, color: 0xa8b8a0, intensity: 500, range: 26, cast: false, shadow: S.lv >= 3, min: 2, haze: 0.3 });
  S.clutter('alley', [-3.2, 13.5, -2.2, 20.5], { density: 0.6, seed: 3 }); S.clutter('derelict', [4.4, 13, 5.5, 20], { density: 0.5, seed: 4 });
}

// ---------------------------------------------------------------- the last stretch
function neckway({ S, m, P, pool }) {
  cases(S, 1.55, 23.4, 0.8, 1.2, 2.1, 0, 7); cases(S, -1.45, 25.6, 0.8, 1.3, 2.1, 0, 8);
  put(S, 'trash', -1.5, 0, 23.4, 0.5, { variant: 'poor', hero: true }); put(S, 'trash', -1.55, 0, 24.1, 2, { variant: 'open' });
  put(S, 'c:trashbag', 2.9, 0, 24.5, 1, { min: 1 }); put(S, 'bucket', -2.85, 0, 28.5, 0, { variant: 'mop', min: 1 });
  // piers flanking the nooks
  m.use('brick');
  for (const [x, z, yaw] of [[2.0, 26.25, W], [-1.9, 29.05, E], [-1.9, 26.75, E]]) m.at(x, 0, z, yaw, () => K.pier(m, 0, 0.5, 4.2, 0.22, { cap: 3.9 }));
  on(m, ED.neckR2, () => { card(m, P.cut('s0'), -1.2, 2.3, 0.012, 1.8, 0.34); K.bill(m, P.cut('b3'), -1.3, 1.5, 0.5, 0.66, { flip: true }); m.use('iron'); K.conduits(m, -2.3, 2.3, 3.4, 3); });
  on(m, ED.neckL1, () => { m.use('iron'); A.downpipe(m, 0.6, 0, TOP, { r: 0.07 }); });
  on(m, ED.nookL1, () => card(m, P.cut('chalk'), 0, 3.1, 0.012, 0.5, 0.5, 0.6));
  let p; on(m, ED.neckR2, () => { p = K.neck(m, -0.6, 3.6, 0.8, 0.26); });
  pool(p, { i: 36, range: 12, angle: 1.05, to: [0.4, 0, 25], flicker: 0.15, priority: 1, haze: 1, spill: 0.1 });
  // a second, dimmer pool further on
  on(m, ED.neckL1, () => { p = K.neck(m, -0.5, 3.5, 0.7, 0.22, { k: 1.2 }); });
  pool(p, { i: 10, range: 7, angle: 0.9, to: [0.0, 0, 27.2], shadow: false, min: 1, haze: 0, vol: 0, spill: 0 });

  // where John waits: a rendered pier and a heavy timber leaning across it
  const [px, pz] = post;
  m.use('render'); m.at(2.0, 0, pz + 0.35, W, () => { K.pier(m, 0, 0.9, 5.5, 0.3, { foot: 0.8 }); m.mould(SEC.cap(1.6), -0.45, 0.45, 5.5, 0.3, { ret: 0.3 }); });
  m.use('beam').grey(0.6).at(px, 0, pz, 0, () => {
    if (piece(m, 'post', 0, 0, 0, 0, { wood: ['beam', null, 1.3], iron: 'iron' }, { hero: true })) return;
    m.box(0, -0.1, 0, 0.3, 4.2, 0.2, { bev: 0.02 });
    m.m('matte', 0x1a1816); for (const y of [0.5, 2.6]) m.box(0, y, 0, 0.32, 0.06, 0.22, { bev: 0 });
    for (const y of [0.9, 2.3]) m.cyl(0.04, y, 0.1, 0.012, 0.02, { axis: 'z', fixed: 6 });
  }, 0.04, -0.06);
  m.use('beam'); K.baulk(m, [px + 0.4, 3.9, pz], [-1.95, 4.3, pz + 0.3], 0.24, 0.26);
  // cool light grazing the wall behind him
  S.light(1.2, 4.5, 26.6, { target: [2.0, 1.2, 29.2], angle: 0.4, penumbra: 0.6, color: PALE, intensity: 10, range: 8, cast: false, haze: 0, vol: 0, priority: 1 });
}

// ---------------------------------------------------------------- the court at the end
function court({ S, m, P, lamps }) {
  const f = WALL, x0 = -3.3, x1 = 3.1; // in the wall's frame +u runs toward -x
  // three steps
  for (let i = 0; i < 3; i++) {
    const z = step + i * tread, y = rise * (i + 1) / 3;
    m.use('conc').grey(0.9);
    if (has(m, 'tread')) {
      // each step of separate slabs, worn in the middle
      const r_ = rise / 3, n = 5, W = 6.6 / n;
      if (i) m.span(-3.2, 0, z, 3.4, y - r_ + 0.002, z + tread, { skip: 'bkt', bev: 0 });
      for (let j = 0; j < n; j++) piece(m, 'tread', -3.2 + (j + 0.5) * W, y - r_, z + tread, PI, { '*': ['conc', null, 0.8 + ((i * 7 + j * 3) % 5) * 0.05] }, { s: [W - 0.006, r_ / 0.18, tread / 0.3], hero: true, uvk: [W, 1], off: [j * 0.71 + i, i * 0.4] });
      if (i === 2) m.span(-3.2, 0, z + tread, 3.4, y, end, { skip: 'bk', bev: 0 });
      continue;
    }
    m.span(-3.2, 0, z, 3.4, y, i < 2 ? z + tread + 0.02 : end, { skip: 'bk', bev: 0.015 });
  }
  on(m, f, () => {
    const hole = [0, HATCH.w, 0, HATCH.h];
    m.use('endb'); K.wall(m, x0 - 0.2, x1 + 0.2, 0, TOP, [hole], 0);
    // a plinth of dressed blocks, stopping either side of where the door will be
    m.use('ashlar').grey(0.85); K.courses(m, x0, -HATCH.w / 2 - 0.02, 0, 1, { ch: 0.36, d: 0.05, len: 0.8, seed: 11 }); K.courses(m, HATCH.w / 2 + 0.02, x1, 0, 1, { ch: 0.36, d: 0.05, len: 0.8, seed: 12 });
    // the band under the lamp
    m.use('ashlar').grey(0.6).mould(SEC.band(1.0), x0, x1, 2.95, 0, { ret: 0 });
    m.use('endb'); K.corbelled(m, x0, x1, 6.2, 4, 0.07);
    for (const s of [-1, 1]) { m.use('endb'); K.pier(m, s * 2.2, 0.6, TOP, 0.2, { y: 3.75, foot: false }); }
    // the standpipe
    m.use('lead'); K.standpipe(m, -1.2, 1.25, 0.3, 0.085);
    m.use('iron'); A.downpipe(m, x0 + 0.25, 0, TOP, { r: 0.07 });
  });
  // heavy piers either side, closing in the view of the wall
  for (const s of [-1, 1]) m.at(s > 0 ? 3.3 : -3.1, 0, 39.6 - (s > 0 ? 0 : 0.7), s > 0 ? W : E, () => { m.use('brick'); K.pier(m, 0, 0.9, 6.5, 0.75, { cap: 3.4 }); m.use('ashlar').grey(0.7).on(0, 0, 1.0, 1.1, 0.82, { bev: 0.02 }); });
  // left: bins and coal
  put(S, 'trash', 2.85, 0, 32.9, 0.3, { variant: 'poor' }); put(S, 'trash', 2.8, 0, 33.6, 1.7, { variant: 'plain' }); put(S, 'barrel', 2.75, 0, 34.3, 0, { variant: 'drum', color: 0x34382e, s: 1.1 });
  put(S, 'c:trashbag', 2.4, 0, 34.9, 0.5, { min: 1 });
  m.use('coal'); K.heap(m, 2.6, 37.6, 1.0, 0.85, 4);
  if (!S.found('spade', 2.75, 0.45, 37.8, 2.2, { rz: -0.3, s: 1.2 })) m.use('beam').beam([2.9, 0.4, 37.9], [3.2, 1.7, 38.2], 0.04, 0.04); // a shovel
  on(m, ED.courtL1, () => {
    m.use('brick'); for (const u of [-1.6, 4.9]) K.pier(m, u, 0.7, 6, 0.35, { cap: 3.6 });
    m.use('ashlar').grey(0.8); for (const u of [-1.6, 4.9]) m.on(u, 0, 0.8, 1.0, 0.42, { bev: 0.02 });
  });
  // right: a doorstep, a gooseneck, a fire escape overhead
  m.use('conc').span(-3.15, 0, 39.4, -2.4, 0.25, 41.0, { bev: 0.02 });
  on(m, ED.courtR1, () => {
    K.neck(m, -3.4, 2.9, 0.55, 0.2, { k: 0.25 });
    m.use('iron'); K.pipe(m, [[-3.9, 0, 0.12], [-3.9, 6, 0.12], [-3.6, 6.4, 0.12], [-3.6, TOP, 0.12]], 0.06);
    K.landing(m, -0.4, 3.0, 4.9, 1.1);
    for (const u of [2.2, 2.65]) m.rod([u, 3.3, 0.9], [u, 5.9, 0.9], 0.02);
    for (let y = 3.5; y < 5.9; y += 0.3) m.rod([2.2, y, 0.9], [2.65, y, 0.9], 0.014, { fixed: 4 });
  });

  // the one lamp over the wall
  const bulb = S.lamp('courtBulb', 0xffe8b0, 1.8);
  const ly = 3.4, at = f.p(0, ly, 0.75);
  on(m, f, () => { if (K.neckArm(m, 0, ly, 0.75, 0.3, { hero: true })) return; m.use('iron').on(0, ly + 0.35, 0.16, 0.3, 0.03).tube([[0, ly + 0.5, 0], [0, ly + 0.7, 0.3], [0, ly + 0.6, 0.7], [0, ly + 0.25, 0.75]], 0.02, { cuts: 10 }); });
  S.part(q => K.shade(q, 0, 0, 0, 0.3, { glow: 'courtBulb', color: 0xffffff, k: 1, hero: true }), { at, shadow: false });
  const L = S.light(at[0], at[1] - 0.1, at[2], { target: f.p(0, 0, 0.9), angle: 1.15, penumbra: 0.8, color: LAMP, intensity: 18, range: 12, shadow: true, near: 0.3, priority: 3, haze: 0.7, vol: 0.8 });
  const L2 = S.light(...f.p(0, 1.0, 2.6), { color: LAMP, intensity: 2, range: 7, haze: 0, min: 1 });
  const L3 = S.light(...f.p(1.0, 3.4, 6), { target: f.p(0, 1.2, 0.8), angle: 0.5, penumbra: 0.9, color: LAMP, intensity: 22, range: 11, haze: 0, min: 1 });
  lamps.push([at[0], at[1], at[2], 42]);
  const halo = S.bare ? null : S.glows([[at[0], at[1], at[2], 1.5, LAMP, 0.2]]);
  for (const [u, y, kd, s] of [[2.3, 2.3, 'leak', [1.0, 1.8]], [-2.5, 1.4, 'grime', 1.4], [1.7, 5.2, 'soot', 1.6]]) mark(S, f, kd, u, y, s, 0.012);
  S.emit('motes', ...f.p(0, 2.2, 1.5), { size: [4, 3, 3], rate: 0.5, min: 2 });

  hatch(S, 'hdoor', { wall: 'endb', color: COLD, i: 26 });
  const th = S.thing('hdoor');
  S.on((dt, t) => {
    const dim = 1 - S.val('dim') * 0.1, fl = th.show && th.v > 0 && th.v < HATCH.formed ? 1 - 0.25 * S.flashK * (0.5 + 0.5 * Math.sin(t * 11)) : 1;
    L.k(dim * fl); L2.k(dim); L3.k(dim); bulb.dim(dim * fl); if (halo) halo.k.value = dim * fl;
  });
}

// What crosses overhead.
function overhead({ S, m, r }) {
  S.street('fireEscape', 3.3, 4.6, 36.5, W, { min: 1, variant: 1 });
  for (const [a, b] of [[[-1.9, 7.5, 24], [2, 8, 25.5]], [[-1.9, 8.5, 28], [2, 8.2, 27]], [[-3.1, 8, 36], [3.3, 8.6, 38]], [[-1.3, 7, 5], [1.9, 7.4, 6]]]) wires(S, a, b, 2);
  if (S.bare) return;
  K.washing(m, [-1.9, 6.2, 26.5], [2.0, 6.3, 27.2], 5, r); K.washing(m, [0.8, 7, 10.4], [4.0, 7.1, 10.6], 4, r);
  // a duct across the neck
  m.use('rust').box(0, 7.6, 23.6, 4.4, 0.7, 0.7); m.use('iron'); for (let x = -1.5; x <= 1.5; x += 1) m.box(x, 7.57, 23.6, 0.05, 0.76, 0.76, { bev: 0 });
  S.clutter('alley', [-1.8, 22.8, -1.1, 26.8], { density: 0.5, seed: 5, items: ['c:newspaper', 'c:tin', 'c:bottleDown', 'c:butts'] });
  S.clutter('alley', [2.2, 35, 3.2, 37], { density: 0.8, seed: 6 });
}
