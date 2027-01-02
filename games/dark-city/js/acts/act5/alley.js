// The back alley where the doctor vanishes. A side passage turns into a long brick run, passes under
// an arch and through a narrow gate into a small court, where two steps rise to a blank wall.
import { rng } from '../../core/util.js';
import { scene } from './lib/scene.js';
import * as A from './lib/arch.js';
import { N, S as SOUTH, E, W, block, span, floor, dial, frame, fittings } from './lib/plan.js';
import { palette, sheet, PANES, card, on, lit, mark, wear, wires, portal, portalHole } from './lib/street.js';
import { fill, grad, radial, type, dot, ring, grime, drips, spiral, pane } from './lib/paint.js';
import { veils, mist } from './lib/air.js';

const { PI, SEC } = A;
const HW = 3, TOP = 7.5;                       // half width of the run, height of the hand-built walls
export const ALLEY = {
  back: -42, mouth: [-42, -38.4], side: -16,   // the passage in from the street
  arch: [-21, -17], archW: 3.8,
  gate: [31, 33], gateW: 3.4,
  court: 4.5, end: 45, step: 41.4, rise: 0.36,
};
const { back, mouth, side, arch, archW, gate, gateW, court, end, step, rise } = ALLEY;
const DOOR = { w: 1.7, h: 2.9, depth: 8 };
export const WALL = frame(0, end, N, rise);
const LAMP = 0xffc878, COLD = 0x40c8f0;

const LOOK = {
  sunI: 0.14, amb: [0.048, 0.056, 0.036], gnd: [0.03, 0.03, 0.016], fog: 0.02, fogH: 0.07, fogCol: [0.02, 0.022, 0.011], fogMax: 0.95,
  haze: 1.0, vol: 0.8, wet: 0.95, lampCast: 0.7, lampCol: [1, 0.84, 0.42], coolCast: 0.4, coolCol: [0.7, 0.95, 0.85], tint: [1.02, 1.02, 0.92], sat: 1.0,
  shadow: [0.94, 1.08, 0.92], mid: [1.06, 1.07, 0.82], high: [1.05, 1.04, 0.9], olive: 0.8, rim: [0.1, 0.11, 0.08], fill: [0.06, 0.062, 0.05], meter: 0.013, exposure: 1.1, vig: 0.95,
};

// Stretches of wall along the run: [side, from, to, kind].
const RUNS = [
  [-1, mouth[1], arch[0], 'brick'], [-1, arch[1], 2, 'dark'], [-1, 2, 18, 'brick'], [-1, 18, gate[0], 'paint'],
  [1, back, arch[0], 'dark'], [1, arch[1], -4, 'paint'], [1, -4, 14, 'brick'], [1, 14, gate[0], 'dark'],
];
// Piers and heaps that give cover: [x, z, w, d, h, kind].
const COVER = [
  [-2.3, -8, 1.4, 1.6, 2.0, 'crates'], [2.3, 6, 1.4, 2.2, 1.9, 'skip'], [-2.4, 17.5, 1.2, 1.4, 7.5, 'pier'], [2.4, 22, 1.2, 1.6, 2.0, 'crates'], [2.4, -12, 1.2, 1.2, 7.5, 'pier'],
];
// Lamps on the walls: [side, z, height].
const LAMPS = [[1, -40, 3.6], [-1, -30, 3.8], [1, -25, 3.6], [-1, -13, 3.8], [1, -2, 3.8], [-1, 9, 3.8], [1, 16, 3.6], [-1, 26, 3.8]];

export default base => ({
  ...base, look: 'alley', lookOpts: LOOK, env: { center: [0, 0, 10], shadowRange: 36 },
  mats: ['brick', 'brickDark', 'brickPainted', 'stone', 'concrete', 'iron', 'rust', 'wood', 'corrugated'],
  build(k) {
    const r = rng(52), B = [];
    const solid = (x0, z0, x1, z1, h = 30) => span(k, x0, 0, z0, x1, h, z1, { cam: true });
    // masses
    solid(-30, mouth[1], -HW, gate[1]); solid(HW, back - 10, 30, gate[1]); solid(-30, back - 10, HW, back); solid(-30, back, side, mouth[1]);
    for (const [[z0, z1], w] of [[arch, archW], [gate, gateW]]) { solid(-HW, z0, -w / 2, z1); solid(w / 2, z0, HW, z1); span(k, -w / 2, 4.6, z0, w / 2, 30, z1, { cam: true, walk: false }); }
    solid(-30, gate[1], -court, end + 12); solid(court, gate[1], 30, end + 12);
    // the end wall, hollow behind the door
    span(k, -court, 0, end, -DOOR.w / 2, 30, end + 12, { cam: true }); span(k, DOOR.w / 2, 0, end, court, 30, end + 12, { cam: true });
    span(k, -1, rise + DOOR.h, end, 1, 30, end + 12, { cam: true }); span(k, -1, 0, end + DOOR.depth, 1, 30, end + 12, { cam: true });
    span(k, -1, 0, end, 1, 4, end + 0.2, { cam: false, see: true });
    floor(k, -court, step + 0.4, court, end + DOOR.depth, rise); floor(k, -court, step, court, step + 0.4, rise / 2);
    for (const [x, z, w, d, h] of COVER) block(k, x, 0, z, w, h, d, { cam: h > 3 });

    // upper storeys from the city
    const up = (id, x, z, w, d, h, yaw, style, o = {}) => B.push({ id, x, z, w, d, h, yaw, style, seed: r.int(1, 1e5), lit: r.range(0.1, 0.3), fixed: true, solid: false, hero: true, ...o, arch: { base: 'none', ground: TOP, skew: 0, escape: false, oriel: false, blade: false, tiers: 'none', grime: 1.4, ...(o.arch || {}) } });
    RUNS.forEach(([s, a, b0, kind], i) => { const b = b0 === arch[0] ? arch[1] : b0 === gate[0] ? gate[1] : b0; up('w' + i, s * (HW + 7), (a + b) / 2, b - a, 14, r.pick([17, 20.5, 24, 27.5]), s > 0 ? W : E, kind === 'dark' ? 'warehouse' : kind === 'paint' ? 'industrial' : 'tenement'); });
    for (const s of [-1, 1]) up('c' + (s + 1), s * (court + 7), (gate[1] + end) / 2, end - gate[1], 14, 21, s > 0 ? W : E, 'warehouse');
    up('end', 0, end + 7, 2 * court + 28, 14, 24, N, 'warehouse', { crown: 'tank' });
    up('rear', -6, back - 7, 26, 14, 20, SOUTH, 'tenement'); up('mouth', side - 7, -40, 16, 14, 20, E, 'tenement');
    for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; B.push({ id: 'f' + i, x: s * r.range(40, 70), z: -70 + i * 12, w: 24, d: 24, h: r.range(40, 90), style: r.pick(['deco', 'gothic', 'office', 'spire']), seed: r.int(1, 1e5), solid: false, fixed: true, lit: 0.3 }); }
    B.push({ id: 'far', x: 8, z: 120, w: 28, d: 28, h: 110, yaw: N, style: 'spire', crown: 'clock', seed: 9, solid: false, fixed: true, lit: 0.4, max: 130, flood: 1 });

    const F = fittings(k), put = (kd, x, z, yaw = 0, hard = true) => F(kd, x, z, yaw, { y: z > step ? rise : 0, solid: hard });
    put('ashcan', 2.6, -34); put('ashcan', 2.6, -33.2, 1); put('barrel', -2.6, -26); put('barrel', -2.6, -25.3); put('ashcan', -2.6, 0.5);
    put('crates', 2.5, 11, W); put('barrel', 2.6, 27); put('ashcan', -2.6, 23); put('ashcan', -2.6, 23.8, 2); put('barrel', -4, 36); put('ashcan', 4, 38.5);
    put('crates', -13, -41.4, SOUTH); put('ashcan', -12, -38.9);

    const lamps = LAMPS.map(([s, z, y]) => ({ x: s * (HW - 0.7), y, z, color: LAMP, k: 0.9, pool: 7, size: 0.6, glint: 1.4, baked: true }));
    lamps.push({ x: 0, y: 5, z: end - 1.5, color: LAMP, k: 1.2, pool: 9, size: 1, glint: 1.5, baked: true }, { x: side + 1, y: 3, z: -40, color: 0xc8d0a0, k: 1.2, pool: 8, baked: true });
    k.city({ seed: 52, buildings: B, view: {
      streets: { roads: [{ axis: 'z', at: 0, from: back, to: end, width: 6, surface: 'cobble', traffic: false }], blocks: [], props: { only: [], extra: F.list } },
      surface: 'cobble', traffic: false, lamps, gain: { window: 0.8, shop: 0.4, sign: 0.4 }, skyline: { fogK: 1.4 },
    } });

    k.thing('hdoor', { at: WALL.p(0, 0, 0), yaw: N, show: false, lift: 1.2, size: 1, v: 0 });
    dial(k, 'seam', 0); dial(k, 'dim', 0);

    k.area(side, back, court, end);
    k.bounds = [-20, 0, -45, 20, 40, 55];
    k.mark('start', 0, -40, SOUTH); k.mark('a1', 0.5, -28, SOUTH); k.mark('a2', -0.5, -10, SOUTH); k.mark('a3', 0.5, 10, SOUTH); k.mark('a4', 0, 28, SOUTH);
    k.mark('endW', 0, 43.5, SOUTH, rise); k.mark('wait', 0.5, 36, SOUTH);
    k.mark('mouth', -11, -40.2, E); k.mark('corner', -3.6, -38.9, E); k.mark('peek', 1.25, gate[0] - 0.5, SOUTH); k.mark('touch', 0, end - 0.6, SOUTH, rise); k.mark('within', 0, end + 6, SOUTH, rise);
    k.shot('door', [0.6, 1.6, gate[0] - 3], WALL.p(0, 1.5, 0), { fov: 34, ap: 0.2 });
    k.shot('main', [0.8, 1.8, -32], [0, 2.2, 0], { fov: 50 });
    scene(k, draw, { seed: 52 });
  },
});

// ---------------------------------------------------------------- pictures
const poster = (i) => (x, w, h, r) => {
  const [bg, fg, a, b] = [['#c8b888', '#7a1c14', 'BOXING', 'TONIGHT'], ['#b8b0a0', '#1c2a4a', 'DANCE', 'SAT 9PM'], ['#d0b060', '#2a2018', 'CIRCUS', 'COMING'], ['#a8b0a0', '#5a1a14', 'MISSING', 'REWARD']][i];
  fill(x, bg, 0, 0, w, h); x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(8, 8, w - 16, h - 16);
  type(x, a, w / 2, h * 0.2, 34, { font: 'slab', color: fg, max: w - 30 });
  if (i === 3) { fill(x, '#6a6458', w * 0.28, h * 0.32, w * 0.44, h * 0.3); dot(x, w / 2, h * 0.43, 16, '#2a2620'); fill(x, '#2a2620', w / 2 - 26, h * 0.5, 52, h * 0.12); }
  else { dot(x, w / 2, h * 0.48, w * 0.22, fg); ring(x, w / 2, h * 0.48, w * 0.16, bg, 4); }
  type(x, b, w / 2, h * 0.76, 26, { font: 'cond', color: fg, max: w - 30 });
  for (let j = 0; j < 3; j++) fill(x, fg, w * 0.2, h * (0.84 + j * 0.035), w * 0.6, 3);
  grime(x, w, h, r, 20, '50,40,20', 0.4); drips(x, w, h, r, 12, '40,30,15', 0.3);
  fill(x, 'rgba(60,50,30,.5)', w * 0.6, h * 0.55, w * 0.4, h * 0.2);
};
const stencil = s => (x, w, h, r) => { type(x, s, w / 2, h / 2, h * 0.5, { font: 'sans', color: '#c8c0a0', max: w * 0.92, track: 0.12 }); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 300; i++) fill(x, '#000', r() * w, r() * h, 2 + r() * 6, 2 + r() * 4); x.globalCompositeOperation = 'source-over'; };

// ---------------------------------------------------------------- drawing
async function draw(S, m) {
  const r = rng(52);
  palette(S, {
    brick: ['brick', { color: 0x7a6448, grime: 1.4 }], dark2: ['brickDark', { color: 0x54463a, grime: 1.4 }], paint2: ['brickPainted', { color: 0x7c7a5c, grime: 1.5, wear: 1.5 }],
    endb: ['brick', { color: 0x80684a, grime: 1.2 }], conc: ['concrete', { color: 0x5e5c50, grime: 1.5 }], plank: ['wood', 0x5a4a34], tin: ['corrugated', 0x4a4a40],
  });
  const P = await sheet(S, {
    lit: { ...PANES, murk: [128, 192, pane('sheer', { warm: ['#e8e0a0', '#a8a060', '#4a4820'] })], red: [128, 192, pane('drape', { warm: ['#ff9060', '#c04020', '#501008'], drape: '60,10,8' })],
      street: [256, 256, (x, w, h, r) => { fill(x, grad(x, 0, 0, 0, h, '#3a4030', '#a8b090', '#d8dcc0', '#505848'), 0, 0, w, h); for (let i = 0; i < 9; i++) fill(x, radial(x, r() * w, h * (0.3 + r() * 0.4), 0, 30, 'rgba(255,240,200,.8)', 'rgba(255,240,200,0)'), 0, 0, w, h); fill(x, 'rgba(30,34,28,.8)', 0, 0, w * 0.2, h); fill(x, 'rgba(30,34,28,.7)', w * 0.82, h * 0.1, w * 0.2, h); fill(x, 'rgba(30,34,28,.6)', w * 0.45, 0, 6, h); }] },
    flat: { p0: [192, 256, poster(0)], p1: [192, 256, poster(1)], p2: [192, 256, poster(2)], p3: [192, 256, poster(3)],
      plate: [128, 80, (x, w, h, r) => { fill(x, '#2a5a9a', 0, 0, w, h); x.strokeStyle = '#d8e0e8'; x.lineWidth = 4; x.strokeRect(6, 6, w - 12, h - 12); type(x, 'B 12', w / 2, h / 2, 30, { font: 'sans', color: '#e0e8f0' }); grime(x, w, h, r, 6); }] },
    cut: { s0: [512, 96, stencil('NO LOITERING')], s1: [512, 96, stencil('DELIVERIES')], s2: [512, 96, stencil('KEEP CLEAR')],
      chalk: [192, 192, (x, w, h) => { x.strokeStyle = 'rgba(220,215,200,.8)'; x.lineWidth = 5; spiral(x, w / 2, h / 2, w * 0.42, 4); }] },
  }, { k: 1.0, flatLit: 0.1, cutLit: 0.12 });
  const MAT = { brick: 'brick', dark: 'dark2', paint: 'paint2' };

  RUNS.forEach(([s, a, b, kind], i) => run(S, frame(s * HW, (a + b) / 2, s > 0 ? W : E), b - a, MAT[kind], P, rng(100 + i), kind, LAMPS.filter(l => l[0] === s && l[1] > a && l[1] < b).map(l => (l[1] - (a + b) / 2) * s)));
  // the way in
  run(S, frame((side + HW) / 2, back, SOUTH), HW - side, 'brick', P, rng(7), 'brick', [-8 - (side + HW) / 2]);
  run(S, frame((side - HW) / 2, mouth[1], N), -HW - side, 'dark2', P, rng(8), 'dark', []);
  m.at(side, 0, (mouth[0] + mouth[1]) / 2, E, () => {
    const w = mouth[1] - mouth[0];
    m.use('brick'); A.pierced(m, -w / 2, w / 2, 0, TOP, [[0, 2.8, 0, 3.6]], 1.2); A.spandrel(m, 0, 2.2, 2.8, 3.6, 1.2); m.use('stone'); A.archRing(m, 0, 2.2, 1.4, 0.3, 0.06);
    card(m, P.lit('street'), 0, 1.8, -1.2, 2.8, 3.6, 1.6);
    m.use('iron'); A.railing(m, [[-1.4, 0, -0.6], [1.4, 0, -0.6]], 2.6, { spear: true });
  });
  S.light(side + 1.5, 2.5, -40.2, { color: 0xd0d8b0, intensity: 30, range: 12 });
  S.shaft([side + 0.5, 2.2, -40.2], { dir: [1, -0.15, 0], length: 10, size: [2.6, 3], shape: 'bars', color: 0xd0d8b0, intensity: 0.3, min: 1 });

  passage(S, arch, archW, 'dark2', true, P);
  passage(S, gate, gateW, 'brick', false, P);
  for (const c of COVER) cover(S, c, r);
  for (const [s, z, y] of LAMPS) lampOn(S, frame(s * HW, z, s > 0 ? W : E), y, z === 9 ? 0.25 : 0);
  lampOn(S, frame(-8, back, SOUTH), 3.6, 0);
  yard(S, P);
  overhead(S, r);

  // the ground
  m.use('conc');
  for (const s of [-1, 1]) for (const [a, b] of [[s < 0 ? mouth[1] : back, arch[0]], [arch[1], gate[0]]]) m.box(s * (HW - 0.3), 0, (a + b) / 2, 0.6, 0.06, b - a, { bev: 0, skip: 'b' });
  wear(S, -2.4, back + 1, 2.4, step - 1, 34, ['puddle', 'puddle', 'puddle', 'grime', 'papers', 'stain', 'oil'], 0.012, [0.8, 2.4]);
  wear(S, side + 1, mouth[0] + 0.5, -HW, mouth[1] - 0.5, 6);
  for (const z of [-27, -5, 13, 24]) {
    const x = z % 2 ? 0.9 : -0.8;
    m.use('iron').box(x, 0, z, 0.7, 0.015, 0.7, { bev: 0, skip: 'b' }); m.use('dark'); for (let i = 0; i < 7; i++) m.flat(x, 0.017, z - 0.27 + i * 0.09, 0.58, 0.045);
  }
  S.emit('steam', 0.9, 0, -5, { size: 1.3, rate: 0.6 }); S.emit('steam', 0.9, 0, 13, { size: 1.0, rate: 0.4, min: 1 }); S.emit('steam', 0.9, 0, -27, { size: 1, rate: 0.4, min: 2 });

  // litter along the foot of the walls
  S.clutter('alley', [-HW + 0.1, arch[1] + 0.5, -HW + 1.1, gate[0] - 0.5], { density: 0.5, seed: 3 }); S.clutter('alley', [HW - 1.1, arch[1] + 0.5, HW - 0.1, gate[0] - 0.5], { density: 0.5, seed: 4 });
  S.clutter('alley', [-HW + 0.1, mouth[1] + 0.5, -HW + 1.1, arch[0] - 0.5], { density: 0.5, seed: 5 });

  veils(S, [[0, 0, 0, 14, 10, 0, [0.06, 0.06, 0.025], 0.7], [0, 0, 20, 14, 10, 0, [0.06, 0.06, 0.025], 0.7], [0, 0, -30, 14, 10, 0, [0.06, 0.06, 0.025], 0.7], [0, 8, 60, 80, 50, 0, [0.06, 0.06, 0.03], 1]], { scale: 0.05, near: 6 });
  mist(S, { at: [0, 0], r: 50, y: [0.4, 1.2], k: 0.25, scale: 0.05, color: [0.03, 0.032, 0.014], near: 3, graze: 0.05, pools: [[0, 40, 6, [0.06, 0.055, 0.02]], [0, -5, 5, [0.04, 0.04, 0.02]]] });
  S.faceLight({ i: 3, range: 6, color: 0xffe0a0 });
}

// A stretch of alley wall with its doors, windows, pipes and meters.
function run(S, f, w, mat, P, r, kind, lamps) {
  const m = S.m, hw = w / 2, holes = [], feats = [];
  const free = (u, d) => lamps.every(l => Math.abs(l - u) > d);
  for (let u = -hw + 2.2; u < hw - 1.8; u += r.range(3.6, 5.2)) {
    const q = r();
    if (q < 0.3 && free(u, 1.2)) { holes.push([u, 1.2, 0, 2.4]); feats.push(['door', u]); }
    else if (q < 0.45 && kind !== 'brick' && u < hw - 3 && free(u, 2)) { holes.push([u + 0.6, 3, 0, 3.2]); feats.push(['shutter', u + 0.6]); u += 1.5; }
    else if (q < 0.75) { holes.push([u, 1.4, 1.5, 3.1]); feats.push(['win', u]); }
    else feats.push([r.pick(f.z > gate[1] ? ['meter', 'posters'] : ['meter', 'posters', 'vent']), u]);
    if (free(u, 1.3) && r() < 0.8) { holes.push([u, 1.3, 4.6, 6.4]); feats.push(['up', u]); }
  }
  on(m, f, () => {
    m.use(mat); A.pierced(m, -hw, hw, 0, TOP + 0.05, holes, 0.3);
    m.use('dark').face(0, TOP / 2, -0.6, w, TOP);
    // plinth and string course
    let a = -hw;
    for (const [u, hw2] of [...holes.filter(h => h[2] === 0).sort((p, q) => p[0] - q[0]), [hw, 0]]) { const b = u - hw2 / 2; if (b > a) m.use('conc').on((a + b) / 2, 0, b - a, 0.7, 0.05, { bev: 0 }); a = u + hw2 / 2; }
    m.use('conc').mould(SEC.band(1.2), -hw, hw, 3.9, 0, { ret: 0 });
    for (const [t, u] of feats) {
      if (t === 'door') {
        A.door(m, u, 0.1, 1.2, 2.3, { depth: 0.28, mat: 'paint', tint: r.pick([0x2a3a2c, 0x4a2420, 0x2c3038, 0x3a3428]), glass: r() < 0.5 ? P.lit(r() < 0.5 ? 'murk' : 'dark') : null });
        m.use('conc').box(u, 0, 0.05, 1.5, 0.12, 0.7).on(u, 2.4, 1.6, 0.25, 0.06);
        if (r() < 0.4) { m.use('tin').box(u, 2.95, 0.45, 1.8, 0.04, 0.9, { rx: 0.25, bev: 0 }); m.use('iron'); for (const s of [-1, 1]) m.rod([u + s * 0.8, 2.5, 0], [u + s * 0.8, 2.85, 0.8], 0.015); }
      } else if (t === 'shutter') {
        m.use('tin').face(u, 1.6, -0.25, 3, 3.2); m.use('iron').box(u, 2.9, -0.1, 3.2, 0.4, 0.35); for (const s of [-1, 1]) m.box(u + s * 1.52, 0, -0.1, 0.1, 3.2, 0.3);
        card(m, P.cut(r.pick(['s1', 's2'])), u, 3.55, 0.01, 2.4, 0.45);
      } else if (t === 'win') {
        A.window_(m, u, 1.5, 1.4, 1.6, { depth: 0.28, tint: 0x2a2820, view: P.lit(r.pick(['dark', 'dark', 'murk', 'blind', 'red'])), k: 0.7, cols: 3, rows: 3, trim: 'conc', surround: false, head: 'key' });
        m.use('iron'); for (let i = 1; i < 7; i++) m.box(u - 0.7 + i * 0.2, 1.5, -0.06, 0.025, 1.6, 0.025, { bev: 0 }); for (const y of [1.8, 2.8]) m.box(u, y, -0.06, 1.4, 0.03, 0.03, { bev: 0 });
      } else if (t === 'up') {
        A.window_(m, u, 4.6, 1.3, 1.8, { depth: 0.28, tint: 0x2a2820, view: P.lit(r.pick(['dark', 'dark', 'murk', 'shade', 'drape2', 'blind'])), k: r.range(0.5, 0.9), cols: 2, rows: 4, trim: 'conc', surround: false });
      } else if (t === 'meter') {
        for (let i = 0; i < 3; i++) { const x = u - 0.5 + i * 0.5; m.m('paint', 0x4a4c44).on(x, 1.3, 0.36, 0.5, 0.2); m.use('dark').disc(x, 1.62, 0.205, 0.1, { n: 10 }); m.use('iron').rod([x, 1.8, 0.06], [x, 3.6, 0.06], 0.02).rod([x, 0, 0.06], [x, 1.3, 0.06], 0.025); }
        m.use('iron').rod([u - 0.6, 3.6, 0.06], [u + 0.6, 3.6, 0.06], 0.025);
      } else if (t === 'posters') {
        for (let i = 0; i < 3; i++) m.at(u - 0.7 + i * 0.68, 1.6 + r.range(-0.1, 0.1), 0.012 + i * 0.004, 0, () => card(m, P.flat('p' + r.int(0, 3)), 0, 0, 0, 0.62, 0.82), 0, r.range(-0.05, 0.05));
      } else {
        m.use('iron').on(u, 2.2, 1.0, 1.0, 0.3); m.use('dark').disc(u, 2.7, 0.305, 0.4, { n: 16 }); m.use('steel'); for (let i = -3; i <= 3; i++) m.on(u, 2.7 + i * 0.11, 0.8 * Math.sqrt(1 - (i / 4) ** 2), 0.03, 0.03, { z: 0.31, bev: 0 });
        if (r() < 0.5) card(m, P.cut('s0'), u, 1.5, 0.012, 1.8, 0.34); else card(m, P.cut('chalk'), u, 1.4, 0.012, 0.7, 0.7);
        if (r() < 0.5) S.emit('steam', ...m.world(u, 2.7, 0.4), { size: 0.5, rate: 0.3, dir: m.dir(0, 0.3, 1), min: 2 });
      }
    }
    // pipes
    m.use('iron'); A.downpipe(m, -hw + 0.5, 0, TOP, { r: 0.07 }); if (w > 14) A.downpipe(m, hw - 0.6, 0, TOP, { r: 0.07 });
    if (kind !== 'brick') {
      m.use('rust').rod([-hw, 3.55, 0.22], [hw, 3.55, 0.22], 0.09, { n: 10 }).rod([-hw, 3.3, 0.16], [hw, 3.3, 0.16], 0.05);
      m.use('iron'); for (let x = -hw + 1; x < hw; x += 2.5) { m.cyl(x, 3.55, 0.22, 0.12, 0.08, { axis: 'x', n: 10 }); m.on(x + 0.4, 3.25, 0.05, 0.4, 0.3, { bev: 0 }); }
    }
    m.use('dark'); for (let i = 0; i < 2; i++) m.cable([-hw, 6.9 - i * 0.15, 0.08], [hw, 6.9 - i * 0.1, 0.08], 0.015, 0.3);
  });
  for (let i = 0; i < w / 4; i++) mark(S, f, r.pick(['leak', 'grime', 'soot', 'crack', 'stain', 'scrawl']), r.range(-hw + 1, hw - 1), r.range(0.8, 6.5), r.range(1, 2.4), 0.015);
}

// A tunnel through a building that bridges the alley.
function passage(S, [z0, z1], w, mat, round, P) {
  const m = S.m, d = z1 - z0, spring = round ? 2.9 : 4.0, top = round ? spring + w / 2 : spring, H = round ? 13 : 6.5;
  const wins = round ? [[-1.4, 1.2, 6.6, 8.4], [1.4, 1.2, 6.6, 8.4], [-1.4, 1.2, 9.8, 11.6], [1.4, 1.2, 9.8, 11.6]] : [];
  m.use('conc').span(-court, H, z0 - 0.15, court, H + 0.3, z1 + 0.15);
  for (const [z, yaw] of [[z0, N], [z1, SOUTH]]) m.at(0, 0, z, yaw, () => {
    const e = z === gate[1] ? court : HW;
    m.use(mat); A.pierced(m, -e, e, 0, H, [[0, w, 0, top], ...wins], 0);
    wins.forEach(([u, ww, y0, y1], i) => { m.use(mat); A.reveal(m, u - ww / 2, u + ww / 2, y0, y1, 0, 0.25); A.window_(m, u, y0, ww, y1 - y0, { depth: 0.22, tint: 0x2a2820, view: P.lit(i === 1 ? 'murk' : 'dark'), k: 0.7, trim: 'conc', surround: false }); });
    if (round) { A.spandrel(m, 0, spring, w, top, 0.2); m.use('stone'); A.archRing(m, 0, spring, w / 2, 0.4, 0.08, { n: 13 }); for (const s of [-1, 1]) m.on(s * (w / 2 + 0.2), spring - 0.25, 0.5, 0.25, 0.12); }
    else { m.use('iron').on(0, top, w + 0.8, 0.45, 0.12); m.use('conc'); for (const s of [-1, 1]) A.quoins(m, s * w / 2, 0, top, -s); }
    m.use('conc').mould(SEC.band(1.4), -e, e, 5.6, 0, { ret: 0 });
  });
  m.use(mat);
  m.wall(-w / 2, z1, -w / 2, z0, 0, spring); m.wall(w / 2, z0, w / 2, z1, 0, spring);
  if (round) m.grid(12, 1, (u, v) => { const a = u * PI; return [Math.cos(a) * w / 2, spring + Math.sin(a) * w / 2, z1 - v * d]; }, { size: [w * 1.5, d] });
  else {
    m.use('conc').flat(0, top, (z0 + z1) / 2, w, d, { down: true });
    // gates folded back
    m.use('iron'); for (const s of [-1, 1]) A.railing(m, [[s * (w / 2 - 0.06), 0.05, z0 + 0.1], [s * (w / 2 - 0.06), 0.05, z1 - 0.2]], 3.2, { spear: true, gap: 0.16 });
  }
  m.use('conc'); for (const s of [-1, 1]) m.box(s * (w / 2 - 0.03), 0, (z0 + z1) / 2, 0.06, 0.7, d, { bev: 0 });
  if (round) {
    const zc = (z0 + z1) / 2;
    m.use('iron').rod([0, top, zc], [0, top - 0.6, zc], 0.015); m.m('paint', 0x2a3a2c).cyl(0, top - 0.8, zc, 0.35, 0.2, { top: 0.06, n: 14 }); m.glow(0xfff0c0, 3).ball(0, top - 0.85, zc, 0.1);
    S.light(0, top - 1.1, zc, { color: 0xffe0a0, intensity: 22, range: 10 }); S.halo(0, top - 0.85, zc, 1.6, 0xffe0a0, 0.25);
    S.emit('drips', 0.5, top - 0.3, zc, { size: [2, 0.2, 3], min: 1 });
  }
}

function cover(S, [x, z, w, d, h, kind], r) {
  const m = S.m;
  if (kind === 'pier') {
    m.use('dark2').box(x, 0, z, w, TOP + 6, d, { skip: 'b' }); m.use('conc').box(x, 0, z, w + 0.12, 0.9, d + 0.12).box(x, 3.9, z, w + 0.16, 0.3, d + 0.16).box(x, TOP + 6, z, w + 0.3, 0.4, d + 0.3);
    m.use('tin'); for (const q of [-0.3, 0.3]) m.cyl(x, TOP + 6.4, z + q, 0.18, 0.7, { n: 10 });
    m.use('iron').rod([x - Math.sign(x) * (w / 2 + 0.08), 0, z], [x - Math.sign(x) * (w / 2 + 0.08), TOP + 5, z], 0.06);
  } else if (kind === 'skip') {
    m.m('paint', 0x34402e).box(x, 0.15, z, w - 0.1, 1.5, d, { bev: 0.04 }); m.use('iron'); for (let i = -1; i <= 1; i++) m.box(x, 0.2, z + i * 0.8, w, 1.4, 0.08, { bev: 0 });
    m.box(x, 1.62, z, w + 0.04, 0.08, d + 0.04); for (const q of [-1, 1]) m.cyl(x - 0.5, 0.1, z + q * 0.8, 0.1, 0.08, { axis: 'x', n: 8 });
    m.m('matte', 0x141414); for (let i = 0; i < 5; i++) m.ball(x + r.range(-0.3, 0.3), 1.75, z + r.range(-0.8, 0.8), r.range(0.25, 0.35), { sy: 0.7, rows: 5 });
  } else {
    // stacked packing cases
    const n = Math.round(d / 0.75);
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      if (j === 2 && i === n - 1 && n > 1) continue;
      const s = 0.68, cx = x + r.range(-0.05, 0.05) - Math.sign(x) * 0.2, cz = z - d / 2 + (i + 0.5) * d / n;
      m.at(cx, j * s, cz, r.range(-0.08, 0.08), () => {
        m.m('plank', null, r.range(0.8, 1.15)).box(0, 0, 0, w - 0.45, s, s, { bev: 0.01 });
        m.grey(0.75); const hw = (w - 0.45) / 2;
        for (const q of [-1, 1]) { for (const y of [0, s - 0.08]) m.box(q * hw, y, 0, 0.03, 0.08, s, { bev: 0 }); m.beam([q * hw, 0.05, -s / 2 + 0.05], [q * hw, s - 0.05, s / 2 - 0.05], 0.03, 0.07, { bev: 0 }); }
      });
    }
    m.m('cloth', 0x4a4a38).box(x + Math.sign(x) * 0.3, 0, z, 0.5, 1.2, d * 0.9, { bev: 0.05 });
  }
}

function lampOn(S, f, y, flicker) {
  const m = S.m;
  on(m, f, () => {
    m.use('iron').on(0, y + 0.1, 0.16, 0.4, 0.04).tube([[0, y + 0.3, 0], [0, y + 0.6, 0.3], [0, y + 0.45, 0.7]], 0.025, { cuts: 8 });
    m.m('paint', 0x2a3a2c).cyl(0, y + 0.22, 0.7, 0.34, 0.22, { top: 0.07, n: 14 });
    m.glow(0xfff0c0, 3).ball(0, y + 0.18, 0.7, 0.1);
  });
  const p = f.p(0, y + 0.1, 0.7);
  S.light(p[0], p[1] - 0.15, p[2], { color: LAMP, intensity: 26, range: 13, ...(flicker ? { flicker } : {}) });
  S.halo(...p, 1.8, LAMP, 0.22);
  S.shaft(p, { dir: [0, -1, 0], length: y, radius: 2.2, radius0: 0.3, color: LAMP, intensity: 0.25, min: 2 });
}

// Fire escapes, washing and wires overhead.
function overhead(S, r) {
  const m = S.m;
  for (const [s, z] of [[-1, 10], [1, -30], [1, 4], [-1, -33]]) S.street('fireEscape', s * HW, 4.3, z, s > 0 ? W : E, { min: 1 });
  for (const z of [-35, -10, 3, 20]) wires(S, [-HW, r.range(8, 11), z], [HW, r.range(8, 11), z + r.range(-3, 3)], 3);
  if (S.bare) return;
  for (const z of [-6, 14.5]) {
    const y = 6.6; m.use('dark').cable([-HW, y, z], [HW, y, z + 0.6], 0.01, 0.4);
    for (let i = 0; i < 6; i++) {
      const t = 0.15 + i * 0.14, x = -HW + 2 * HW * t, yy = y - 0.4 * 4 * t * (1 - t), w = r.range(0.4, 0.7), h = r.range(0.5, 1.0);
      m.m('cloth', r.pick([0x8a8474, 0x5a5048, 0x6a3a30, 0x4a5460, 0x9a9484]));
      m.grid(3, 3, (u, v) => [x + (u - 0.5) * w, yy - v * h, z + 0.6 * t + Math.sin(u * 9 + i) * 0.04 * v]);
    }
  }
  // a duct bridging the gap
  m.use('tin').box(0, 9, 25, 2 * HW, 0.8, 0.8); m.use('iron'); for (let x = -2; x <= 2; x += 1) m.box(x, 8.97, 25, 0.06, 0.86, 0.86, { bev: 0 });
}

// ---------------------------------------------------------------- the court at the end
function yard(S, P) {
  const m = S.m, f = WALL, d = end - gate[1];
  for (const s of [-1, 1]) run(S, frame(s * court, gate[1] + d / 2, s > 0 ? W : E), d, s > 0 ? 'paint2' : 'dark2', P, rng(300 + s), 'brick', []);
  // steps
  m.use('conc').span(-court, 0, step + 0.4, court, rise, end, { skip: 'bk' }).span(-court, 0, step, court, rise / 2, step + 0.4, { skip: 'bk' });
  const hole = portalHole(0, DOOR.w, DOOR.h);
  on(m, f, () => {
    m.use('endb'); A.pierced(m, -court, court, -rise, TOP, [hole], 0.3);
    m.use('conc'); for (const s of [-1, 1]) m.on(s * (court / 2 + DOOR.w / 4 + 0.2), 0, court - DOOR.w / 2 - 0.4, 0.6, 0.06, { bev: 0 });
    m.mould(SEC.band(1.6), -court, court, 5.2, 0, { ret: 0 });
    // a shallow bay between piers, a lintel over nothing in particular, and a small blue plate
    m.use('endb'); for (const s of [-1, 1]) m.on(s * 1.75, 0, 0.6, 5.2, 0.18, { bev: 0.02 });
    m.use('conc'); for (const s of [-1, 1]) m.on(s * 1.75, 0, 0.7, 0.7, 0.24);
    m.on(0, 4.0, 4.2, 0.35, 0.22);
    card(m, P.flat('plate'), 1.75, 1.9, 0.186, 0.36, 0.22, 1.6);
    // bricked-up windows either side
    for (const s of [-1, 1]) { m.use('dark2').on(s * 3.2, 1.6, 1.2, 1.8, 0.02, { bev: 0 }); m.use('conc').on(s * 3.2, 1.45, 1.4, 0.15, 0.1).on(s * 3.2, 3.4, 1.4, 0.2, 0.06); }
    // a plank leaning to one side
    m.use('plank').at(-2.5, 0, 0.55, 0, () => { m.box(0, 0, 0, 0.3, 2.3, 0.05); m.box(0.36, 0, 0.02, 0.22, 1.9, 0.04); }, -0.24, 0.08);
    m.use('iron'); A.downpipe(m, court - 0.4, 0, TOP - rise, { r: 0.08 }); A.downpipe(m, -court + 0.4, 0, TOP - rise, { r: 0.08 });
    // the lamp over it all
    m.use('iron').tube([[0, 5.0, 0], [0, 5.1, 0.6], [0, 4.85, 1.0]], 0.03, { cuts: 8 });
    m.m('paint', 0x2a3a2c).cyl(0, 4.6, 1.0, 0.42, 0.25, { top: 0.08, n: 16 });
  });
  S.street('ashcan', ...f.p(2.6, 0, 0.5), 0.4); S.street('barrel', ...f.p(3.4, 0, 0.5), 1, { min: 1 });
  S.prop('c:pallet', ...f.p(-3.5, 0, 1.2), 0.3, { min: 1 });
  const bulb = S.lamp('courtBulb', 0xfff0c0, 3);
  S.part(q => q.use('courtBulb').ball(0, 0, 0, 0.12), { at: f.p(0, 4.56, 1.0) });
  const L = lit(S, f, 0, 4.3, 1.3, { color: LAMP, intensity: 36, range: 14, priority: 2 });
  const L3 = lit(S, f, 0, 4.4, 1.2, { target: f.p(0, 0, 1.6), angle: 1.1, color: LAMP, intensity: 20, range: 10, shadow: true, min: 3 });
  const L2 = lit(S, f, 2.2, 2.6, 4.5, { color: LAMP, intensity: 16, range: 9, haze: 0 });
  const beam = S.shaft(f.p(0, 4.5, 1.0), { dir: [0, -1, -0.15], length: 4.6, radius: 2.8, radius0: 0.35, color: LAMP, intensity: 0.3 });
  const halo = S.bare ? null : S.glows([[...f.p(0, 4.55, 1.0), 2.2, LAMP, 0.25]]);
  for (const [u, y, kd, s] of [[2.8, 3.5, 'leak', [1.2, 2.5]], [-3, 2.2, 'grime', 2], [3.6, 1.2, 'crack', 1.4], [-1.8, 4.4, 'soot', 1.5]]) mark(S, f, kd, u, y, s);

  portal(S, 'hdoor', { ...DOOR, wall: 'endb', color: COLD, i: 22, dust: false });

  // the outline that lingers in the brick after the door has gone
  const seam = S.lamp('seamGlow', COLD, 2);
  const trace = S.part(q => {
    const pts = A.archPts(0, 0, DOOR.w, DOOR.h - DOOR.w / 2, 0, 14).map(([x, y]) => [x, y + 0.01, 0.012]);
    q.use('seamGlow').tube([...pts.slice(1), pts[0]], 0.012, { smooth: false, fixed: 4 });
  }, { at: f.p(0, 0, 0), yaw: f.yaw, shadow: false });
  const sl = lit(S, f, 0, 1.4, 0.6, { color: COLD, intensity: 6, range: 5, cast: false, min: 1 });
  const th = S.thing('hdoor');
  S.on((dt, t) => {
    const v = S.val('seam'), dim = 1 - S.val('dim') * 0.7, fl = th.show && th.v > 0 && th.v < 1 ? 1 - 0.3 * S.flashK * (0.5 + 0.5 * Math.sin(t * 13)) : 1;
    trace.visible = v > 0.01; seam.dim(v * (0.8 + 0.2 * Math.sin(t * 3))); sl.k(v);
    L.k(dim * fl); L2.k(dim); L3.k(dim * fl); beam.k(dim * fl); bulb.dim(dim * fl); if (halo) halo.k.value = dim * fl;
  });
}
