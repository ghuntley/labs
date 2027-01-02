// The embankment: a stone walk below a terraced street, and the city across black water.
import { rng, damp, lerp } from '../../core/util.js';
import { vehicleThing } from '../../sets/common.js';
import { PI, H, arc, sag } from './geo.js';
import { N, S, E, W, glow, block, dressWith, flicker, text } from './kit.js';
import { PROF, truss, streetLamp, baluster, windowAt, holed, leaf, globe } from './parts.js';
import { IRON, roofSign, stack } from './roofkit.js';
import { plantFinish, tree, shrub } from './nature.js';
import { bulbs } from './bulbs.js';

const WATER = -2.4, FAR = -170;        // river level and the far bank
const EDGE = 9, UP = 1.6, BACK = 19;   // foot of the terrace wall, its height, the house fronts
const X0 = -44, X1 = 34;               // ends of the walk
const STAIRS = [[-30, 4], [8, 5], [26, 4]]; // [x, width] of the flights up to the terrace
const STONE = 'granite', DRESSED = 'dressed', LAMP = 0xffc880;
const LAMPS = [-38, -24, -10, 6.5, 18, 31];
const BENCHES = [-30, -2, 20];

export const def = {
  look: 'night',
  lookOpts: { fog: 0.005, fogH: 0.02, fogCol: [0.012, 0.016, 0.014], fogMax: 0.85, skyHor: [0.012, 0.016, 0.014], skyGlow: [0.035, 0.03, 0.016], haze: 0.7, vol: 0.5, wet: 0.45, amb: [0.05, 0.065, 0.058], sun: [35, 200], sunI: 0.3, meter: 0.012, rim: [0.1, 0.12, 0.11] },
  env: { ground: 0, center: [-5, 0, 8], shadowRange: 35, wear: 0.6 },
};

export function build(k, o) {
  const r = rng(12), B = [];
  k.world.ground = null;
  block(k, 0, -4, EDGE / 2, 200, 4, EDGE, { cam: true });
  block(k, 0, 0, 0.2, 200, 1.05, 0.5, { cam: false, see: true });
  // terrace and its stairs
  block(k, 0, -1, (EDGE + 2.4 + 40) / 2, 200, UP + 1, 40 - EDGE - 2.4, { cam: true });
  let a = -100;
  for (const [x, w] of STAIRS) {
    block(k, (a + x - w / 2) / 2, -1, EDGE + 1.2, x - w / 2 - a, UP + 1, 2.4, { cam: true });
    block(k, (a + x - w / 2) / 2, UP, EDGE + 0.2, x - w / 2 - a, 1, 0.4, { cam: false, see: true });
    k.stairs(x, 0, EDGE, w, 2.4, UP, S, null);
    a = x + w / 2;
  }
  block(k, (a + 100) / 2, -1, EDGE + 1.2, 100 - a, UP + 1, 2.4, { cam: true }); block(k, (a + 100) / 2, UP, EDGE + 0.2, 100 - a, 1, 0.4, { cam: false, see: true });
  for (const x of LAMPS) block(k, x, 0, 0.9, 0.4, 3, 0.4, { cam: false });
  for (const [x] of PIERS) block(k, x, 0, 7.6, 1, 3, 1, { cam: true });
  block(k, -5, -1, BACK + 5, 300, 30, 10, { cam: true });

  // houses behind the terrace, beyond the ones built by hand
  for (let x = -130; x < 130; x += 26) if (x < -85 || x > 75) B.push({ x, z: BACK + 9, y: UP, w: 25, d: 18, h: r.range(14, 28), yaw: N, style: r.pick(['brownstone', 'victorian', 'warehouse']), seed: r.int(1, 1e5), solid: false });
  for (let x = -100; x < 100; x += 40) B.push({ x: x + r.range(-5, 5), z: 60 + r() * 20, w: 22, d: 22, h: r.range(35, 80), style: r.pick(['deco', 'gothic', 'office', 'hotel']), seed: r.int(1, 1e5), solid: false, lit: 0.4 });
  // the far bank
  for (let x = -240; x <= 240; x += 32) B.push({ x: x + r.range(-4, 4), z: FAR - 16 - r() * 6, y: WATER, w: r.range(22, 28), d: 18, h: r.range(12, 30), style: r.pick(['warehouse', 'tenement', 'victorian', 'industrial', 'mansion']), seed: r.int(1, 1e5), solid: false, lit: r.range(0.3, 0.6) });
  for (let i = 0; i < 16; i++) B.push({ x: r.range(-260, 260), z: FAR - r.range(50, 170), y: WATER, w: 26, d: 26, h: r.range(40, 140), style: r.pick(['deco', 'gothic', 'office', 'spire', 'hotel']), seed: r.int(1, 1e5), solid: false, lit: r.range(0.35, 0.6) });
  B.push({ x: -60, z: FAR - 90, y: WATER, w: 30, d: 30, h: 170, style: 'deco', crown: 'deco', seed: 5, solid: false, lit: 0.6 });
  B.push({ x: 40, z: FAR - 70, y: WATER, w: 26, d: 26, h: 120, style: 'gothic', crown: 'clock', seed: 9, solid: false, lit: 0.5 });
  k.city({ seed: 12, ground: null, buildings: B, view: { streets: false, traffic: false, skyline: { ground: WATER, hole: [-600, FAR - 200, 600, 120], height: 1 } } });
  k.water('river', 0, WATER, FAR / 2, 1200, -FAR, { flow: [0.5, 0], agitation: 0.25, color: 0x101814 });

  for (const x of BENCHES) k.prop('bench', x, 3, N, { solid: false });
  vehicleThing(k, 'ferry', 'ferry', -70, -75, E, { y: WATER, ghost: true, show: false });
  k.area(X0, 0.45, X1, BACK - 0.3);
  k.bounds = [X0, 0, 0, X1, 20, BACK];
  k.mark('start', 22, 5, W); k.mark('bench', -2, 3, N); k.mark('rail', 3, 1.1, N); k.mark('rail2', 1.4, 1.2, N + 0.5); k.mark('byBench', -0.6, 2.3, W); k.mark('west', -40, 5, W); k.mark('lampw', -23, 2.2, N);
  k.mark('handIn', -8.5, 6.6, 1.2);
  k.shot('main', [8, 4.6, 12.5], [4, 1.2, -6], { to: [5, 4.2, 11.5], at2: [0, 1.2, -8], dur: 9, fov: 50, ap: 0.05 });
  k.shot('water', [3.6, 2.1, 5.5], [-20, 2, -75], { to: [3.4, 2.2, 4.8], dur: 6, fov: 42, ap: 0 });
  k.shot('neon', [-27, 1.8, -3], [-39.5, 15.5, 20], { to: [-28, 2, -1.5], fov: 44, fov2: 36, dur: 6, ap: 0 });
  dressWith(k, D => draw(D, o), { mats: ['stone', 'paving', 'concrete', 'brick'] });
}
const PIERS = [[-6.5], [4.8]];

// A square pier crowned with a pineapple finial.
function pier(g, x, y, z, h = 2.2, w = 0.8) {
  g.m(DRESSED);
  g.cb(x, y, z, w + 0.2, 0.35, w + 0.2); g.cb(x, y + 0.35, z, w, h - 0.6, w); g.cb(x, y + h - 0.25, z, w + 0.16, 0.12, w + 0.16); g.cb(x, y + h - 0.13, z, w + 0.24, 0.13, w + 0.24);
  if (g.hi) for (let i = 0; i < 4; i++) g.at(x, y, z, i * H, () => { g.m('dressed*0.8'); g.tile(-w * 0.3, 0.6, w * 0.3, h - 0.5, w / 2, w / 2 + 0.02, 0.03); });
  g.m(DRESSED); g.cb(x, y + h, z, w * 0.6, 0.12, w * 0.6);
  g.lathe([[0.16, 0], [0.1, 0.08], [0.2, 0.2], [0.26, 0.38], [0.22, 0.58], [0.12, 0.75], [0, 0.88]], x, y + h + 0.12, z, { seg: 16, flute: g.hi ? 8 : 0, fd: 0.12 });
  g.shade(x, y, z, w, w, 0.5, 0.4);
}
function bollard(g, x, z) {
  g.use(IRON, () => g.lathe([[0.2, 0], [0.2, 0.08], [0.15, 0.15], [0.13, 0.6], [0.18, 0.65], [0.18, 0.72], [0.14, 0.76], [0.15, 0.85], [0.08, 0.95], [0, 0.98]], x, 0, z, { seg: 12 }));
  g.shade(x, 0, z, 0.35, 0.35, 0.5, 0.25);
}
// Stone balustrade from x0 to x1.
function balustrade(g, x0, x1, y, z, h = 0.95) {
  g.m(DRESSED);
  g.box(x0, y, z - 0.2, x1, y + 0.18, z + 0.2, { skip: 'd' }); g.box(x0, y + h - 0.14, z - 0.22, x1, y + h, z + 0.22);
  const n = Math.max(1, Math.round((x1 - x0) / 4));
  for (let i = 0; i <= n; i++) g.cb(lerp(x0, x1, i / n), y, z, 0.5, h + 0.08, 0.5);
  if (g.min) { g.box(x0, y + 0.18, z - 0.08, x1, y + h - 0.14, z + 0.08, { bev: 0 }); return; }
  const gap = g.lo ? 0.7 : 0.36, bh = h - 0.32;
  for (let x = x0 + 0.4; x < x1 - 0.3; x += gap) { if (Math.abs(x) < 16 && g.hi) baluster(g, x, y + 0.18, z, bh, 0.09); else g.lathe([[0.08, 0], [0.1, bh * 0.35], [0.05, bh * 0.75], [0.08, bh]], x, y + 0.18, z, { seg: 6 }); }
}

function draw(D, o) {
  const { g, r } = D;
  D.def('granite', 'stone', { grime: 1.2, scale: 1.3 }, 0x5e5c54);
  D.def('dressed', 'concrete', { seam: false, grime: 1.2, bump: 1.3 }, 0x77746a);
  D.def('flags', 'paving', { color: 0x55534c, scale: 1.4, pool: 0.6 });
  D.def('front', 'brick', { grime: 1.1 }, 0x6a4a3c);
  D.P.sub({ iron: 'paint#22262a', brass: 'paint#8a7040', matte: 'paint', enamel: 'paint', lime: 'dressed', ashlar: 'dressed', tar: 'dressed#2c2c2a', brick: 'front', ...(D.lo ? { timber: 'paint' } : {}) });
  D.casters = ['dressed', 'leaves'];
  plantFinish(D, { sway: 0.5 });

  // ---- the walk and the river wall
  const A = -110, Z = 100;
  g.m('flags'); g.floor(A, 0, Z, EDGE, 0); g.floor(A, EDGE, Z, BACK, UP);
  g.m(STONE); g.at(0, 0, 0, N, () => { g.wall(-Z, WATER - 3, -A, 0, 0.1); });
  g.m(DRESSED); g.box(A, -0.25, -0.25, Z, 0.02, 0.6, { bev: 0 });
  // parapet: low stone with an iron rail over it
  g.m(STONE); g.box(A, 0, 0, Z, 0.7, 0.45, { skip: 'd' });
  g.m(DRESSED); g.run(A, Z, 0.7, 0.45, PROF.cap(0.5, 0.12));
  g.m(IRON);
  for (let x = A; x <= Z; x += 3) { g.cb(x, 0.82, 0.22, 0.07, 0.3, 0.07, { bev: 0 }); }
  g.box(A, 1.08, 0.19, Z, 1.13, 0.25, { bev: 0 });
  if (g.hi) for (let x = X0 - 4; x < X1 + 4; x += 0.3) g.box(x, 0.82, 0.21, x + 0.02, 1.08, 0.23, { bev: 0, skip: 'td' });
  g.shade(0, 0, 0.45, 200, 0.1, 0.5, 0.5);
  for (const x of [-4.2, 0.3, 5.6, -12, 12, -20, 24]) bollard(g, x, 1.0);
  // initials cut in the coping
  const ini = D.paint('je', 256, 128, (x, w, h) => { text(x, 'J + E', w / 2, h / 2, w * 0.8, h * 0.6, { font: 'hand', fg: '#c8c4b8', weight: 'normal' }); });
  g.at(14, 0.4, 0.455, () => g.art(ini, 0, 0, 0, 0.5, 0.25));

  // ---- terrace wall and stairs
  let a = A;
  const seg = (p, q) => {
    g.m(STONE); g.at(0, 0, EDGE, N, () => g.wall(-q, 0, -p, UP));
    g.m(DRESSED); g.box(p, UP - 0.15, EDGE - 0.08, q, UP + 0.01, EDGE + 0.3, { bev: 0 });
    g.shade((p + q) / 2, 0, EDGE, q - p, 0.1, 0.55, 0.7);
    const c0 = Math.max(p, X0 - 4), c1 = Math.min(q, X1 + 5);
    if (c1 > c0) balustrade(g, c0, c1, UP, EDGE + 0.25);
    // blind arcading in the wall
    if (!g.min) for (let x = c0 + 2; x < c1 - 1.5; x += 4) g.at(x, 0, EDGE - 0.01, N, () => { g.m('dressed*0.7'); g.poly([[-1.2, 0.2], [1.2, 0.2], ...arc(0, 0.7, 1.2, 0, PI, 10, 0.5)], 0.005); });
  };
  for (const [x, w] of STAIRS) {
    seg(a, x - w / 2); a = x + w / 2;
    g.m(DRESSED); g.with({ jit: 0.08 }, () => { for (let i = 0; i < 9; i++) g.box(x - w / 2, 0, EDGE + i * 2.4 / 9, x + w / 2, (i + 1) * UP / 9, EDGE + 2.4, { skip: 'df' }); });
    for (const s of [-1, 1]) { g.m(DRESSED); g.extX([[EDGE, 0], [EDGE + 2.4, 0], [EDGE + 2.4, UP + 0.9], [EDGE, 0.9]], x + s * (w / 2 + 0.2) - 0.2, x + s * (w / 2 + 0.2) + 0.2); pier(g, x + s * (w / 2 + 0.3), 0, EDGE - 0.1, 1.5, 0.6); }
  }
  seg(a, Z);
  for (const [x] of PIERS) pier(g, x, 0, 7.6, 2.4, 0.85);

  // ---- lamps
  LAMPS.forEach((x, i) => {
    const p = streetLamp(g, x, 0, 0.9, { h: 4, c: LAMP, k: 5, halo: 2.4, hk: 0.2 });
    const near = Math.abs(x) < 12;
    D.light(p, { color: LAMP, intensity: 40, range: 16, priority: near ? 2 : 0, ...(Math.abs(x) > 30 ? { lv: 1 } : {}) });
  });
  // a cool wash from over the water, to edge the figures
  D.light([-2, 7, -8], { target: [0, 0.5, 3], color: 0xa8c0c8, intensity: 160, range: 30, angle: 0.7, penumbra: 0.8, cast: false, haze: 0.2, priority: 1 });
  D.light([0, 6, 12], { color: 0xd8c8a0, intensity: 18, range: 16, haze: 0 });

  // ---- trees and odds on the terrace
  for (let x = -20; x < 40; x += 11) { if (STAIRS.some(([s]) => Math.abs(s - x) < 5) || Math.abs(x - 2) < 5) continue; const tx = x + r.range(-1, 1); tree(g, tx, UP, 14.5 + r(), r.range(6.5, 8.5), { leaf: '#3a4a2a' }); g.m(IRON); g.cb(tx, UP, 15, 1.4, 0.02, 1.4, { bev: 0 }); }
  for (let x = -60; x < 55; x += 6) if (!STAIRS.some(([s]) => Math.abs(s - x) < 4)) shrub(g, x + 3, UP, EDGE + 1.1, 0.9, '#34442a');
  for (const x of [-18, 0, 17]) { const p = streetLamp(g, x, UP, 17, { h: 4, c: LAMP, k: 5 }); D.light(p, { color: LAMP, intensity: 35, range: 15, lv: x ? 1 : 0 }); }
  D.prop('bench', -14, UP, 12.5, N, { lv: 1 }); D.prop('trash', 12, 0, 8.4, 0.3); D.prop('trash', -27, 0, 8.4, 1);
  D.prop('c:newspaper', -29.6, 0.46, 3, 0.4, { lv: 1 });
  D.litter(['leaves', 'leaves', 'puddle', 'stain', 'crack'], 22, X0, 1, X1, 8.5, 0, 0.8, 2.2);
  D.litter(['leaves', 'puddle'], 10, X0, 12, X1, 18, UP, 1, 2);
  for (let i = 0; i < 10; i++) D.decal(r.pick(['leak', 'grime', 'stain']), [r.range(X0, X1), 0.8, EDGE - 0.01], [0, 0, -1], 1.4);

  houses(D, g);
  farBank(D, g);
  bridge(D);
  ferry(D);
  D.faces({ k: 0.65, color: 0xffe0c0, rimColor: 0xa8c0d0, rim: 1.1 });
}

// The row of houses over the terrace, and the Automat at its western end.
function houses(D, g) {
  const r = g.r;
  const panes = [0, 1, 2, 3].map(i => D.paint('rp' + i, 96, 160, (x, w, h, q) => {
    const gr = x.createRadialGradient(w / 2, h * 0.4, 2, w / 2, h / 2, h * 0.7); gr.addColorStop(0, ['#ffc070', '#ffd8a0', '#ffa050', '#e8d8a0'][i]); gr.addColorStop(1, '#3a1c08'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(30,12,4,.7)'; if (i % 2) x.fillRect(0, 0, w, h * (0.25 + q() * 0.4)); else { x.fillRect(0, 0, w * 0.25, h); x.fillRect(w * 0.75, 0, w * 0.25, h); }
  }));
  let x = -70, i = 0;
  while (x < 60) {
    const w = r.range(9, 14), cx = x + w / 2, h = cx > -58 && cx < -18 ? r.range(8, 10.5) : r.range(12, 20), m = ['front', 'front#5a4a44', 'dressed#6a6458', 'front#7a5a48'][i % 4];
    g.m(m); g.box(x, UP, BACK + 0.3, x + w, UP + h, BACK + 14, { skip: 'db', bev: 0 });
    g.at(cx, UP, BACK, N, () => {
      const holes = [], wins = [], n = Math.floor(w / 3), fl = Math.floor((h - 1) / 3.4);
      for (let f = 0; f < fl; f++) for (let j = 0; j < n; j++) { const u = (j - (n - 1) / 2) * 3; if (f === 0 && j === (n >> 1)) { holes.push([u, 1.3, 0, 2.6]); continue; } holes.push([u, 1.2, f * 3.4 + 1, f * 3.4 + 2.9]); wins.push([u, f * 3.4 + 1]); }
      g.m(m); holed(g, -w / 2, w / 2, 0, h, holes);
      g.with({ bev: 0 }, () => { for (const [u, y] of wins) windowAt(g, u, y, 1.2, 1.9, { wall: m, depth: 0.25, art: r() < 0.3 ? r.pick(panes) : null, k: 0.8, stone: DRESSED, panes: [2, 2] }); });
      const du = ((n >> 1) - (n - 1) / 2) * 3;
      leaf(g, du - 0.65, 0, 1.3, 2.6, { z: -0.25, m: 'paint#2a201a' }); g.m(DRESSED); g.box(du - 1, 2.6, -0.3, du + 1, 2.9, 0.3); for (const s of [-1, 1]) g.cb(du + s * 0.8, 0, 0, 0.3, 2.6, 0.6);
      if (r() < 0.5) globe(g, du, 3.2, 0.3, 0.14, LAMP, 3);
      g.m(DRESSED); g.run(-w / 2, w / 2, h - 0.7, 0, PROF.eave(0.7, 0.6)); g.run(-w / 2, w / 2, 3.6, 0, PROF.band(0.25, 0.1)); g.box(-w / 2, h, -0.4, w / 2, h + 0.7, 0, { bev: 0 });
      g.shade(0, 0, 0, w, 0.1, 0.5, 0.8);
    });
    if (i % 2 && h > 11) stack(g, cx + 2, BACK + 5, 2, 2.5, 0.9, 0, { y: UP + h, world: false });
    x += w; i++;
  }
  // the Automat sign, turned to face down the walk
  g.m('front#5a4a44'); g.box(-47, UP, BACK - 0.4, -33, 13, BACK + 12, { skip: 'd', bev: 0 });
  g.m(DRESSED); g.box(-47.3, 12.6, BACK - 0.7, -32.7, 13.1, BACK + 12, { bev: 0 });
  g.at(-40, UP, BACK - 0.4, N, () => { for (let f = 0; f < 3; f++) for (let j = -2; j <= 2; j++) windowAt(g, j * 2.6, f * 3.6 + 1, 1.3, 2, { flush: true, art: (f + j) % 2 ? panes[(j + 4) % 4] : null, k: 0.8, stone: DRESSED }); });
  g.at(-40, 13, BACK + 1.2, PI, () => roofSign(g, D, 'AUTOMAT', 12, 3, 1.5, { c: '#ff6a40', k: 4 }));
  const neon = D.light([-40, 16, BACK - 3], { color: 0xff5a30, intensity: 120, range: 30, cast: false, haze: 0.3 });
  D.tick((dt, t) => neon.k(flicker(t, 1, 0.2)));
  // the way off the walk at the west: an arch under a viaduct
  for (const [ex, yaw] of [[X0 - 3, E], [X1 + 4, W]]) g.at(ex, 0, 0, yaw, () => {
    const s = yaw > 0 ? 1 : -1; // local x runs along +z when facing east
    const c = s * 5;
    g.m(STONE);
    const [l, rr] = s > 0 ? [c - 12, c + 30] : [c - 30, c + 12];
    g.ext([[l, WATER - 3], [c - 4.5, WATER - 3], ...arc(c, 4, 4.5, PI, 0, 16, 3), [c + 4.5, WATER - 3], [rr, WATER - 3], [rr, 10], [l, 10]], -8, 0);
    g.m(DRESSED); g.tube(arc(c, 4, 4.6, 0, PI, 16, 3.1).map(([u, v]) => [u, v, 0.05]), 0.25, { seg: 6 });
    g.box(l, 9.4, -0.2, rr, 10, 0.4);
    balustrade(g, c - 12, c + 12, 10, -0.3);
    // buttresses and blind arches along the viaduct
    for (let u = l + 3; u < rr - 2; u += 7) { if (Math.abs(u - c) < 7) continue; g.m(DRESSED); g.cb(u, WATER - 3, 0.3, 1.2, 12.4 - WATER, 0.8, { bev: 0 }); if (Math.abs(u + 3.5 - c) > 8 && u + 6 < rr) { g.m('granite*0.45'); g.poly([[u + 1.5, 1], [u + 5.5, 1], ...arc(u + 3.5, 5, 2, 0, PI, 10)], 0.02); } }
    g.m(glow(LAMP, 4)); g.ball(c, 6.6, -4, 0.2); g.halo(c, 6.6, -4, 3, LAMP, 0.2);
  });
  D.light([X0 - 7, 5.5, 5], { color: LAMP, intensity: 40, range: 16 });
}

// Quays, wharf lights and their long reflections.
function farBank(D, g) {
  const G = D.geo(), r = D.r;
  G.m('granite*0.6'); G.box(-500, WATER - 3, FAR - 400, 500, WATER + 2.5, FAR, { skip: 'db' });
  const pts = [];
  for (let x = -400; x <= 400; x += 9) { pts.push([x, WATER + 6, FAR - 1.5, r()]); G.halo(x, WATER + 6, FAR - 1.5, 3, 0xffb060, 0.25, 0); }
  G.m(IRON); for (let x = -200; x <= 200; x += 9) G.cb(x, WATER + 2.5, FAR - 1.5, 0.25, 3.5, 0.25, { bev: 0 });
  // warehouses' lit doors and a few signs
  for (let i = 0; i < 40; i++) { const x = r.range(-300, 300), y = WATER + r.range(4, 20); pts.push([x, y, FAR - 5, r()]); }
  bulbs(D, pts, { r: 0.45, color: 0xffb060, k: 5, dead: 0.1 });
  G.at(-110, WATER + 30, FAR - 20, () => roofSign(G, D, 'HOTEL', 22, 6, 2, { c: '#ff7040', k: 4 }));
  G.at(95, WATER + 30, FAR - 20, () => roofSign(G, D, 'STORAGE', 26, 6, 2, { c: '#ffc060', k: 4 }));
  for (const [x, w] of [[-110, 26], [95, 30]]) { G.m('granite*0.5'); G.cb(x, WATER, FAR - 24, w, 30, 14, { bev: 0 }); }
  // streaks of light lying on the water
  if (!D.min) {
    D.lampMat('streak', { add: true, double: true }); G.m('streak#ffb060*0.06');
    for (const [x, , z] of pts) { const L = r.range(15, 45), w = r.range(0.6, 1.6); G.quad([x - w, WATER + 0.08, z + 2 + L], [x + w, WATER + 0.08, z + 2 + L], [x + w * 0.5, WATER + 0.08, z + 2], [x - w * 0.5, WATER + 0.08, z + 2], { k: [0, 0, 1, 1] }); }
  }
  // moored barges and piles on the near side
  G.m('timber#3a3028');
  for (const [x, z] of [[-30, -6], [-28, -7], [16, -5], [40, -8], [-60, -6]]) for (let i = 0; i < 3; i++) G.cyl(x + i * 0.5, WATER - 2, z + (i % 2) * 0.5, 0.2, 3.6 + i * 0.3, { seg: 8 });
  G.at(-62, WATER, -12, 0.1, () => { G.m('paint#2a2420'); G.cb(0, -0.5, 0, 22, 1.6, 6); G.m('paint#4a3a2a'); G.cb(6, 1.1, 0, 4, 2.4, 4); G.m(glow(0xffb060, 1.5)); G.cb(6, 2.2, 2.01, 1, 0.8, 0.02); G.halo(6, 4, 0, 2, 0xffb060, 0.3); });
  D.out(G, D.root, { shadow: false });
}

// A suspension bridge downstream.
function bridge(D) {
  const G = D.geo(), X = 120, deck = 14, t0 = -45, t1 = -125, top = 52;
  G.at(X, 0, 0, () => {
    G.m('paint#2a2c2c'); G.box(-6, deck - 2, FAR - 60, 6, deck, 80, { bev: 0 });
    for (const s of [-6, 6]) truss(G, [s, deck, FAR - 40], [s, deck, 60], [s, deck + 3, FAR - 40], [s, deck + 3, 60], 40, 0.4);
    for (const z of [t0, t1]) {
      G.m('granite');
      G.cb(0, WATER - 3, z, 22, 8, 10);
      G.at(0, 0, z, () => G.ext([[-9, 2], [9, 2], [8, top], [-8, top]], -3, 3, { holes: [-1, 1].map(s => [[s * 3.5 - 2, deck], [s * 3.5 + 2, deck], ...arc(s * 3.5, deck + 18, 2, 0, PI, 8, 5)]) }));
      G.m(DRESSED); G.cb(0, top, z, 18, 1.5, 7.5); G.cb(0, deck + 26, z, 17.5, 1, 6.8);
    }
    G.m('paint#2a2c2c');
    const lights = [];
    for (const s of [-6.5, 6.5]) {
      const main = sag([s, top, t0], [s, top, t1], top - deck - 5, 24), a = sag([s, top, t0], [s, deck, 40], 6, 16), b = sag([s, top, t1], [s, deck, FAR - 50], 6, 16);
      for (const c of [main, a, b]) { G.tube(c, 0.35, { seg: 5 }); c.forEach((p, i) => { if (i % 2 === 0) lights.push(p); if (p[1] > deck + 4 && !G.min) G.box(s - 0.06, deck, p[2] - 0.06, s + 0.06, p[1], p[2] + 0.06, { bev: 0, skip: 'td' }); }); }
    }
    G.m(glow(0xffc070, 5)); for (const p of lights) G.ball(p[0], p[1] + 0.5, p[2], 0.4, { seg: 6 });
    lights.forEach((p, i) => { if (i % 2) G.halo(p[0], p[1] + 0.5, p[2], 3.5, 0xffc070, 0.2, 0); });
    for (const z of [t0, t1]) { G.m(glow(0xff3020, 5)); G.ball(0, top + 2, z, 0.6, { seg: 6 }); G.halo(0, top + 2, z, 5, 0xff3020, 0.3, 0); }
  });
  D.out(G, D.root, { shadow: false });
}

// The remembered ferry, strung with lights from stem to stern.
function ferry(D) {
  const th = D.th('ferry'), inner = D.inner('ferry'), pts = [];
  const G = D.part(g => {
    g.m(IRON);
    const masts = [[0, 16, 14], [0, 18, 0], [0, 16, -14]];
    for (const m of masts) g.rod([0, 7, m[2]], m, 0.12);
    const line = [[0, 5, 20], ...masts, [0, 5, -20]];
    for (let i = 0; i < line.length - 1; i++) { const c = sag(line[i], line[i + 1], 1.2, 14); g.tube(c, 0.04, { seg: 3 }); pts.push(...c); }
    for (const s of [-1, 1]) for (const y of [3.2, 6]) for (let z = -17; z <= 17; z += 1.5) pts.push([s * 5.1, y, z]);
    for (let i = 0; i < pts.length; i += 5) g.halo(pts[i][0], pts[i][1], pts[i][2], 2.2, 0xffc070, 0.18, 0);
    g.halo(0, 8, 0, 26, 0xffb060, 0.08, 0);
  }, inner, { shadow: false });
  const b = bulbs(D, pts.map((p, i) => [...p, i * 0.37]), { r: 0.2, color: 0xffc880, k: 5, parent: G, dead: 0 });
  const L = D.light([0, 10, 0], { parent: inner, color: 0xffc070, intensity: 0, range: 60, cast: false, dynamic: true });
  let k = 0;
  D.tick((dt, t) => {
    k = dt ? damp(k, th.show ? 1 : 0, 2, dt) : th.show ? 1 : 0;
    if (!th.show) { k = 0; return; }
    b.set((i, p) => k * (0.8 + 0.2 * Math.sin(t * 2 + p[3] * 6)));
    L.set({ intensity: 300 * k });
  });
}
