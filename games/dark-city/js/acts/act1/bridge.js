// The old waterfront where John gets rid of the suitcase: a timber walk on piles beneath a dead mill.
import { define, N, E, W } from './set.js';
import { C, crate, pendant, cut, reveal } from './arch.js';
import { text, speckle, blob, vgrad } from './art.js';
import { halos, cones } from './pieces.js';
import { TIMBER, TIMBER_DARK, IRON, RUST } from './sign.js';
import { arc } from './geo.js';
import { rng } from '../../core/util.js';

const WY = -1.3, QX = -3, QH = 2.2; // water, quay edge, quay height
const PILE = ['wood', { color: 0x4a4034, grime: 1.6, wear: 1.6 }];
const PALE = ['wood', { color: 0x8a8070, grime: 1.6, wear: 1.6 }];
const DECK = ['wood', { color: 0x5e5446, grime: 1.5, wear: 1.5 }];
const STONE = ['stone', { color: 0x45433e, grime: 1.6 }];
const BRICK = ['brick', { color: 0x5a463a, grime: 1.6 }];
const LAMP = 0xe8e0a0;

export const QUAY = { WY, rail: [2.6, -14], drop: [6.2, WY, -14.6], start: [-1.2, 16] };
const look = { fog: 0.007, fogCol: [0.014, 0.018, 0.018], fogH: 0.03, haze: 0.7, wet: 0.7, lampCast: 0.5, lampCol: [1, 0.92, 0.62], amb: [0.045, 0.058, 0.058], sunI: 0.25, mid: [1.0, 1.07, 0.88], skyGlow: [0.04, 0.04, 0.025], skyHor: [0.02, 0.024, 0.022],
  rim: [0.1, 0.12, 0.11], fill: [0.075, 0.08, 0.07], meter: 0.012, exp: 1.4, olive: 0.6 };

function planks(b, x0, z0, x1, z1) {
  const r = b.r, n = b.level > 1 ? Math.round((z1 - z0) / 0.3) : b.level ? Math.round((z1 - z0) / 0.9) : 1, w = (z1 - z0) / n;
  b.use(DECK);
  for (let i = 0; i < n; i++) { const j = b.level ? r.range(-0.06, 0.06) : 0; b.box((x0 + x1) / 2 + j, -0.08 - r() * 0.01, z0 + (i + 0.5) * w, x1 - x0 + j, 0.08, w - (n > 1 ? 0.02 : 0), { grain: true, k: r.range(0.7, 1.15), bev: 0 }); }
  b.use(TIMBER_DARK); for (const x of [x0 + 0.15, (x0 + x1) / 2, x1 - 0.15]) b.box(x, -0.36, (z0 + z1) / 2, 0.18, 0.28, z1 - z0, { bev: 0 });
}
function pile(b, x, z, top, r = 0.2, mat = PILE, lean = 0) {
  b.use(mat); b.at(x, WY - 1.5, z, 0, () => { const h = top - WY + 1.5; b.cyl(0, 0, 0, r, h, { r2: r * 0.9, seg: 10 }); b.cyl(0, h, 0, r * 0.9, 0.04, { r2: r * 0.7, seg: 10 }); if (b.level) { b.use(RUST); b.cyl(0, h - 0.25, 0, r * 0.95, 0.06, { seg: 10, open: true }); } }, lean, lean * 0.6);
}
// An arcaded mill front, drawn facing +Z.
function mill(b, w, h, bays, seed) {
  const r = rng(seed), bw = w / bays, holes = [];
  for (let i = 0; i < bays; i++) for (let j = 0; j < 2; j++) holes.push({ x: -w / 2 + (i + 0.5) * bw, w: bw * 0.55, y: 1.5 + j * 6.5, h: 4.6 });
  b.use(BRICK); for (const [a, c, p, q] of cut(-w / 2, w / 2, 0, h, holes)) b.face((a + c) / 2, (p + q) / 2, 0, c - a, q - p);
  for (const o of holes) {
    const R = o.w / 2, sp = o.y + o.h - R;
    b.use(BRICK); reveal(b, o.x, o.y, o.w, o.h, 0.5);
    for (const q of [-1, 1]) b.extrude([...arc(o.x, sp, R, q > 0 ? 0 : Math.PI, Math.PI / 2 - q * 0.01, 6), [o.x + q * 0.01, o.y + o.h], [o.x + q * R, o.y + o.h]], 0.5, 0, 0, -0.5);
    b.use(STONE); b.box(o.x, o.y - 0.2, 0.1, o.w + 0.5, 0.2, 0.3, { bev: 0 }); b.tube(arc(o.x, sp, R + 0.12, 0, Math.PI, 8).map(p => [p[0], p[1], 0.05]), 0.13, { hard: true, seg: 4 });
    const lit = r();
    if (lit < 0.25) b.card(lit < 0.15 ? 'mw0' : 'mw1', o.x, o.y + o.h / 2, -0.45, o.w, o.h, { k: 0.12 + lit }); else b.with('window', () => b.face(o.x, o.y + o.h / 2, -0.45, o.w, o.h));
    b.use(IRON); b.box(o.x, o.y, -0.4, 0.06, o.h, 0.06, { bev: 0 }); for (let i = 1; i < 4; i++) b.box(o.x, o.y + i * 1.1, -0.4, o.w, 0.06, 0.06, { bev: 0 });
  }
  b.use(STONE); b.box(0, 7.0, 0.1, w, 0.3, 0.25, { bev: 0 }); b.box(0, h - 0.4, 0.2, w + 0.4, 0.5, 0.5, { bev: 0 }); b.box(0, 0, 0.1, w, 1.0, 0.25, { bev: 0 });
  b.use(BRICK); for (let i = 0; i <= bays; i++) b.box(-w / 2 + i * bw, 0, 0.15, 0.7, h, 0.3, { bev: 0 });
  b.box(0, 0, -8.3, w, h, 16, { bev: 0, skip: 'fd' });
}

export default define({ look: 'night', lookOpts: look, surface: 'stepWood', name: 'The waterfront', env: { center: [0, 0, -5], shadowRange: 28 }, mats: ['wood', 'stone', 'brick', 'iron', 'rust'] }, (s, k) => {
  k.world.ground = null;
  const r = rng(4), glows = [], conesL = [];

  // ---------------------------------------------------------------- across the water
  const B = [];
  for (let i = 0; i < 9; i++) B.push({ x: 75 + r() * 10, z: -120 + i * 28, y: 0, w: 24, d: 20, h: Math.round(r.range(14, 34) / 3.4) * 3.4, yaw: W, style: r.pick(['warehouse', 'industrial', 'industrial', 'tenement']), seed: r.int(1, 1e6), solid: false, lit: 0.25 });
  for (let i = 0; i < 4; i++) B.push({ x: 95 + i * 6, z: -90 + i * 45, w: 6, d: 6, h: 50 + i * 6, style: 'chimney', seed: i + 40, solid: false });
  for (let i = 0; i < 10; i++) B.push({ x: 115 + r() * 40, z: -160 + i * 32, w: 24, d: 24, h: r.range(50, 120), style: r.pick(['deco', 'gothic', 'spire', 'office']), seed: r.int(1, 1e6), solid: false, lit: 0.35 });
  for (let i = 0; i < 8; i++) B.push({ x: -50 - r() * 30, z: -110 + i * 30, y: QH, w: 22, d: 22, h: r.range(25, 70), yaw: E, style: r.pick(['warehouse', 'industrial', 'deco', 'tenement']), seed: r.int(1, 1e6), solid: false, lit: 0.3 });
  for (let i = 0; i < 6; i++) B.push({ x: -20 + i * 22, z: -150 - r() * 20, w: 20, d: 20, h: r.range(20, 60), style: r.pick(['industrial', 'warehouse', 'deco']), seed: r.int(1, 1e6), solid: false, lit: 0.3 });
  k.city({ seed: 4, ground: null, buildings: B, view: { streets: false, traffic: false, skyline: { inner: 220 } } });
  k.world.ground = null;
  k.water('river', 60, WY, -20, 260, 400, { o: { flow: [0, 0.2], agitation: 0.15 } });

  // ---------------------------------------------------------------- pictures
  const millWin = c => (g, w, h, rr) => { vgrad(g, 0, 0, w, h, c, '#3a2a14'); blob(g, w / 2, h * 0.4, w * 0.6, 'rgba(255,230,170,.6)'); g.fillStyle = '#15100a'; for (let x = 0; x < w; x += w / 6) g.fillRect(x, 0, 3, h); for (let y = 0; y < h; y += h / 10) g.fillRect(0, y, w, 3); for (let i = 0; i < 14; i++) g.fillRect(Math.floor(rr() * 6) * w / 6, Math.floor(rr() * 10) * h / 10, w / 6, h / 10); };
  s.pic('mw0', 128, 192, millWin('#d8a050'), 'lit'); s.pic('mw1', 128, 192, millWin('#a8b080'), 'lit');
  s.pic('ghost', 1024, 512, (g, w, h, rr) => {
    g.strokeStyle = 'rgba(215,205,180,.55)'; g.lineWidth = 14; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.46, h * 0.44, 0, 0, 7); g.stroke();
    text(g, 'KESTREL', w / 2, h * 0.36, 150, { font: 'serif', color: 'rgba(215,205,180,.6)', max: w * 0.7 });
    text(g, 'FLOUR MILLS', w / 2, h * 0.6, 90, { font: 'cond', color: 'rgba(215,205,180,.55)', max: w * 0.7 });
    text(g, 'EST. 1881', w / 2, h * 0.78, 50, { font: 'serif', color: 'rgba(215,205,180,.5)' });
    g.globalCompositeOperation = 'destination-out'; speckle(g, w, h, rr, 9000, 'rgba(0,0,0,.7)', 7); for (let i = 0; i < 12; i++) blob(g, rr() * w, rr() * h, 60 + rr() * 100, 'rgba(0,0,0,.8)'); g.globalCompositeOperation = 'source-over';
  }, 'clear');
  s.pic('pier9', 128, 128, (g, w, h) => { text(g, '9', w / 2, h / 2 + 6, 130, { font: 'cond', color: 'rgba(220,210,180,.6)' }); }, 'clear');
  s.sheetOpts = { lit: { k: 1.4 } };

  // ---------------------------------------------------------------- the walk and landing
  const walk = [-2.6, -10, 0.4, 22], land = [-2.6, -19, 3.4, -10];
  for (const p of [walk, land]) s.slab(p[0], p[1], p[2], p[3], 0, 0.3);
  k.block(QX - 0.2, -2, 0, 1.2, 6, 60);
  for (const [x, z, w, d] of [[0.5, 6, 0.2, 32], [1.9, -9.9, 3, 0.2], [3.5, -14.5, 0.2, 9], [0.4, -19.1, 6, 0.2], [-1.1, 22.1, 3, 0.2]]) k.block(x, 0, z, w, 1.5, d);
  s.g(b => {
    planks(b, ...walk); planks(b, ...land);
    for (let z = -6; z <= 22; z += 4) { const tall = (z + 6) % 8 === 0; pile(b, 0.6, z, tall ? 1.3 : 0.5, 0.2, tall ? PALE : PILE, 0.02); pile(b, -2.5, z, -0.3, 0.18); }
    for (const [x, z, t, m] of [[2.0, -9.8, 1.5, PALE], [3.6, -12.2, 0.9, PILE], [3.6, -16.6, 1.1, PALE], [3.6, -19.1, 4.2, PILE], [0.4, -19.2, 1.0, PILE], [-2.5, -19.2, 4.2, PILE], [3.6, -10.0, 4.2, PILE]]) pile(b, x, z, t, 0.22, m);
    // a frame of beams over the landing carries the lamps
    b.use(TIMBER_DARK); b.beam([-2.5, 4.0, -19.2], [3.7, 4.0, -19.2], 0.22, 0.26); b.beam([3.6, 4.0, -19.3], [3.6, 4.0, -9.9], 0.22, 0.26); b.beam([3.6, 4.0, -10], [QX, 4.0, -10], 0.22, 0.26);
    b.beam([3.6, 3.0, -19.2], [2.6, 3.95, -19.2], 0.14, 0.14, { bev: 0 }); b.beam([-2.5, 3.0, -19.2], [-1.5, 3.95, -19.2], 0.14, 0.14, { bev: 0 });
    // rope rail along the walk
    C.cloth(b, 0x6a5e48); for (let z = -6; z < 18; z += 8) b.cable([0.6, 1.1, z], [0.6, 1.1, z + 8], 0.35, 0.03, 10);
    for (let i = 0; i < 4; i++) b.ring(1.6, 0.04 + i * 0.05, -17.8, 0.35 - i * 0.03, 0.03, { up: true, seg: 14 });
    b.cable([3.6, 0.8, -12.2], [6.5, WY + 0.4, -7.5], 0.5, 0.025);
    // old piles standing out in the water
    const rr = rng(9);
    for (let i = 0; i < 26; i++) { const x = rr.range(7, 30), z = rr.range(-60, 30); if ((z > -22 && z < -6 && x < 16) || (z > 8 && x < 20)) continue; pile(b, x, z, WY + rr.range(0.6, 3.2), rr.range(0.15, 0.25), PILE, rr.range(-0.08, 0.08)); if (i % 5 === 0) { pile(b, x + 3, z + 0.5, WY + 2, 0.18); b.use(TIMBER_DARK); b.beam([x, WY + 1.2, z], [x + 3, WY + 1.6, z + 0.5], 0.15, 0.2, { bev: 0 }); } }
    // cargo left to rot
    crate(b, -1.9, 0, -18.2, 1.0, 0.9, 0.9, 0.1, TIMBER); crate(b, -1.9, 0.9, -18.2, 0.7, 0.6, 0.7, 0.5, TIMBER_DARK); crate(b, -0.8, 0, -18.4, 0.8, 0.7, 0.7, -0.2, TIMBER);
    crate(b, -2.1, 0, 4, 0.8, 0.8, 0.8, 0.2, TIMBER_DARK);
  });
  k.block(-1.4, 0, -18.3, 2.2, 1, 1); k.block(-2.1, 0, 4, 0.8, 0.8, 0.8);
  s.prop('barrel', -2.1, -12, 0, { y: 0 }); s.prop('barrel', -2.15, -11.3, 1, { y: 0, variant: 'drum' });
  k.car('boat', 7.2, -6.2, 0.5, { y: WY - 0.1, solid: false });

  // ---------------------------------------------------------------- lamps on sagging cables
  const L = [[-1.0, 3.9, 14], [-1.0, 3.9, 4], [-1.0, 3.9, -5], [0.8, 3.9, -14.5]];
  s.g(b => {
    b.use(IRON); for (const [x, y, z] of L.slice(0, 3)) { b.beam([QX, y + 0.6, z], [x + 0.2, y + 0.1, z], 0.06, 0.06, { bev: 0 }); b.beam([QX, y - 0.4, z], [QX + 1.2, y + 0.3, z], 0.04, 0.04, { bev: 0 }); }
    b.use(TIMBER_DARK); b.beam([QX, 3.95, -14.5], [3.6, 3.95, -14.5], 0.12, 0.16, { bev: 0 });
    for (const [x, y, z] of L) pendant(b, x, y, z, 0.6, { r: 0.3, glow: LAMP, k: 3 });
    b.use('rubber'); b.cable([QX, 4.5, 14], [QX, 4.5, 4], 0.9, 0.02, 12); b.cable([QX, 4.5, 4], [QX, 4.5, -5], 0.9, 0.02, 12); b.cable([QX, 4.5, -5], [-2.5, 4.1, -19.2], 1.0, 0.02, 12);
    b.cable([-2.5, 4.1, -19.2], [3.6, 4.1, -10], 0.8, 0.018, 12); b.cable([3.6, 4.1, -19.2], [3.6, 4.1, -10], 0.7, 0.018, 10); b.cable([-2.5, 4.0, -19.2], [3.6, 3.9, -19.2], 0.6, 0.018, 10);
  });
  L.forEach(([x, y, z], i) => { s.light(x, y - 0.9, z, i === 3 ? 26 : 18, LAMP, 14, { priority: i === 3 ? 3 : 0, shadow: i === 3, flicker: i === 1 ? 0.3 : 0 }); glows.push([x, y - 0.75, z, 1.4, LAMP, 1]); conesL.push([[x, y - 0.75, z], [x, 0, z], 0.25, 2.2, LAMP, 1]); });
  s.light(7, 3, -17, 12, 0x90a8b0, 14, { cast: false });

  // ---------------------------------------------------------------- the quay and the mill
  s.g(b => {
    b.use(STONE); b.box(QX - 15, WY - 2, -20, 30, QH - WY + 2, 240, { bev: 0, skip: 'd' });
    b.use(['concrete', { color: 0x5a5850 }]); b.box(QX - 0.3, QH - 0.1, -20, 0.8, 0.3, 240, { bev: 0.03 });
    // buttresses
    b.use(STONE); for (let z = -60; z < 50; z += 12) if (z < -22 || z > 24) b.box(QX + 0.4, WY - 2, z, 1.0, QH - WY + 2.4, 2.2, { bev: 0.05 });
    b.box(QX + 0.3, WY - 2, 23.5, 1.4, 6, 3, { bev: 0.05 }); b.box(QX + 0.2, WY - 2, -21, 1.2, 6, 3, { bev: 0.05 });
    b.card('pier9', QX + 0.02, 1.2, 8, 0.9, 0.9, { yaw: E });
    b.use(IRON); for (let z = -50; z < 50; z += 10) { b.lathe(QX - 0.5, QH + 0.2, z, [[0.2, 0], [0.14, 0.1], [0.13, 0.45], [0.2, 0.5], [0.18, 0.58], [0, 0.6]], { seg: 10 }); b.at(QX + 0.03, 0.6, z + 3, E, () => b.ring(0, 0, 0, 0.15, 0.025, { seg: 10 })); }
    // iron ladder
    for (const q of [-0.25, 0.25]) b.rod([QX + 0.1, WY - 1, -24 + q], [QX + 0.1, QH + 0.8, -24 + q], 0.025, { seg: 5 });
    for (let y = WY; y < QH + 0.6; y += 0.35) b.rod([QX + 0.1, y, -24.25], [QX + 0.1, y, -23.75], 0.015, { seg: 4 });
    // the mill behind the quay
    b.at(QX - 6, QH, -8, E, () => mill(b, 48, 14, 8, 3));
    b.at(QX - 6, QH, 30, E, () => { b.use(BRICK); b.box(0, 0, -8, 22, 18, 16, { bev: 0 }); b.card('ghost', 0, 10, 0.03, 16, 8); });
    b.at(QX - 8, QH, -52, E, () => mill(b, 30, 14, 5, 8));
    // a gasholder and chimney
    b.use(RUST); b.cyl(QX - 14, QH, -90, 12, 16, { seg: 24 }); b.cyl(QX - 14, QH + 16, -90, 12.2, 1, { r2: 8, seg: 24 });
    b.use(IRON); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.box(QX - 14 + Math.cos(a) * 13, QH, -90 + Math.sin(a) * 13, 0.4, 22, 0.4, { bev: 0 }); } for (const y of [10, 16, 21]) b.ring(QX - 14, QH + y, -90, 13, 0.15, { up: true, seg: 24, m: 4 });
    b.use(BRICK); b.cyl(QX - 26, QH, -20, 2.6, 45, { r2: 1.6, seg: 14 });
    // the far bank and a distant bridge
    b.use(STONE); b.box(160, WY - 2, -20, 200, 2 - WY + 0.5, 500, { bev: 0, skip: 'd' }); b.box(30, WY - 2, -190, 300, 2 - WY + 0.5, 120, { bev: 0, skip: 'd' });
    b.use(IRON);
    b.box(30, 9, -85, 120, 1.2, 8, { bev: 0 });
    for (const x of [10, 50]) { for (const q of [-1, 1]) b.box(x, WY - 2, -85 + q * 4, 2, 30, 2, { bev: 0 }); b.box(x, 24, -85, 1.6, 2, 10, { bev: 0 }); }
    for (const q of [-1, 1]) { b.cable([10, 27, -85 + q * 4], [50, 27, -85 + q * 4], 15, 0.15, 16); b.cable([-25, 10, -85 + q * 4], [10, 27, -85 + q * 4], 3, 0.15, 10); b.cable([50, 27, -85 + q * 4], [85, 10, -85 + q * 4], 3, 0.15, 10); if (b.level) for (let i = 1; i < 16; i++) { const t = i / 16, y = 27 - 60 * t * (1 - t); b.rod([10 + 40 * t, 10, -85 + q * 4], [10 + 40 * t, y, -85 + q * 4], 0.06, { seg: 3, open: true }); } }
    b.glow(0xffc070, 5); for (let x = -5; x < 70; x += 6) b.ball(x, 12, -81, 0.25, { seg: 6 });
    for (let z = -120; z < 100; z += 14) b.ball(61, 5, z, 0.25, { seg: 6 });
    b.glow(0xff3020, 6); b.ball(12, WY + 2.6, -40, 0.12, { seg: 6 });
  });
  for (let x = -5; x < 70; x += 12) glows.push([x, 12, -81, 5, 0xffc070, 0.8]);
  for (let z = -120; z < 100; z += 28) glows.push([61, 5, z, 5, 0xffc070, 0.7]);
  glows.push([12, WY + 2.6, -40, 2.5, 0xff3020, 1]);
  for (let z = -20; z < 20; z += 9) s.decal('leak', QX + 0.01, 0.8, z, 2.6, { n: [1, 0, 0] });
  s.light(QX + 6, 8, 30, 40, 0xc8c8a0, 24);

  // ---------------------------------------------------------------- the suitcase
  const [rx, rz] = QUAY.rail;
  k.thing('suitcase', { at: [rx + 0.7, 1.2, rz], yaw: E, show: false, lift: 0.2, size: 0.35 }, t => t.draw(async c => {
    const m = await c.props.get('suitcase', { dynamic: true }); if (!m) return; m.position.y = -0.22; const g = new c.THREE.Group(); g.add(m); c.root.add(g);
    return { update(dt) { if (c.thing.show) { g.rotation.x += dt * 5; g.rotation.z += dt * 2; } }, dispose: () => m.userData.dispose?.() };
  }));

  s.emit('mist', 20, WY + 0.5, -20, 40, { rate: 0.4 });
  s.emit('smoke', QX - 26, QH + 45, -20, 4);
  s.hook(c => { halos(c, glows, { k: 0.12 }); return cones(c, conesL, { k: 0.018 }); }, 1);

  k.area(QX, -20, 4, 23); k.bounds = [-10, WY - 1, -25, 15, 20, 28];
  s.marks([['start', QUAY.start[0], QUAY.start[1], N, 0], ['rail', rx, rz, E, 0]]);
  k.shot('wide', [12, 2.5, 24], [-4, 4, 2], { to: [10, 1.6, 19], at2: [-3, 3, -4], dur: 7, fov: 55 });
  k.shot('drop', [10, WY + 0.8, -10], [4.5, 0.0, -14.3], { fov: 52 });
  s.inherit();
});
