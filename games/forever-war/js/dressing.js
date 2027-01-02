// Detail added to places after they are laid out. Most of it hangs on walls
// and ceilings or stands outside the walkable floor, so routes stay clear.
import { rng } from './util.js';

const N = { col: false, noshadow: true };
const each = (a, b, step, f) => { let i = 0; for (let u = a; u <= b + 1e-6; u += step) f(u, i++); };
const sides = f => { f('e', 1); f('w', -1); };

// A band of paint or a floor marking.
const stripe = (W, x, z, w, d, c = 0xc89a20, o = {}) => W.box('plain', x, 0, z, w, 0.012, d, { ...N, c, rough: 0.7, ...o });
const rug = (W, x, z, w, d, c, edge = 0xc0a060) => { W.box('carpet', x, 0, z, w, 0.02, d, { ...N, c: edge, k2: 1.8 }); W.box('carpet', x, 0, z, w - 0.4, 0.03, d - 0.4, { ...N, c, k2: 2.6 }); };
// Hanging lamp with a shade.
const pendant = (W, x, y, z, c = 0xffb060, r = 0.3) => {
  W.cyl('plain', x, y + r * 0.6, z, 0.012, W.ceil - y - r * 0.6, { ...N, c: 0x151515, seg: 5 });
  W.shape('lathe', 'plain', x, y, z, { pts: [[r, 0], [r * 0.8, r * 0.4], [r * 0.3, r * 0.7], [0, r * 0.75]], c: 0x6a5028, metal: 0.6, rough: 0.35, seg: 16, noshadow: true });
  W.cyl('glow', x, y + 0.01, z, r * 0.85, 0.03, { col: false, c, k2: 3, fixture: true });
};
const sconce = (W, side, u, y = 2.2, c = 0xffb060) => { W.mount(side, u, y, 0.16, 0.4, 0.08, 'plain', { c: 0x6a5028 }); W.mount(side, u, y + 0.1, 0.22, 0.26, 0.16, 'glow', { c, k2: 2.2, off: 0.06 }); };
const crates = (W, x, z, n, R, o = {}) => {
  for (let i = 0; i < n; i++) {
    const cx = x + (i % 3) * 1.4, cz = z + Math.floor(i / 3) * 1.4, h = 1 + R.int(3);
    for (let k = 0; k < h; k++) W.prop(k === h - 1 && R() < 0.5 ? 'crate' : 'crate2', cx, cz, { y: k * 1.23, r: R.range(-0.15, 0.15) + (o.r || 0), col: k ? 0 : undefined });
  }
};

export const DRESS = {
  classroom(W) {
    each(-6, 6, 4, u => W.pane('e', u, 2, 2.6, 1.6, 'day', { bars: 3, rows: 2, c: 0xa8b8c8, k2: 0.9, fc: 0x4a4034, sill: true }));
    W.light(5.5, 2.2, 0, 0xa8c0e0, 10, 12);
    each(-6, 0, 3, (u, i) => W.pane('w', u, 1.9, 1.1, 1.5, 'art', { c: 0x90a080, k2: 0.5, f: 0.03, t: 0.05, seed: 0.2 + i * 0.1 }));
    W.mount('n', 4.2, 1.9, 3.4, 1.3, 0.05, 'plain', { c: 0x1c2a22, rough: 0.9 }); W.mount('n', 4.2, 1.22, 3.5, 0.05, 0.12, 'planks');
    W.cyl('plain', 4.2, 2.9, 8.98, 0.2, 0.05, { ...N, c: 0xd8d4c8, rx: -Math.PI / 2 });
  },
  barracks(W) {
    each(-9, 8, 3.4, u => sides(s => W.pane(s, u, 2.6, 1.4, 0.7, 'day', { bars: 2, c: 0x90a0b8, k2: 0.7, fc: 0x3a3c34 })));
    W.pipe(-3, 3.3, -12, -3, 3.3, 12, 0.12, 0x5a5e58); W.pipe(3, 3.3, -12, 3, 3.3, 12, 0.12, 0x5a5e58);
    W.pane('n', 0, 2.2, 2.4, 1, 'art', { c: 0xa09070, k2: 0.5, f: 0.05, fm: 'planks', fc: 0x806040 });
  },
  armory(W) {
    W.pipes(3, 0.08);
    each(-5, 5, 5, u => { W.vent('w', u, 3.3, 1.6, 0.7); W.vent('e', u, 3.3, 1.6, 0.7); });
    W.pane('n', -3, 2.3, 2.6, 1.3, 'screen', { c: 0x50ff90, k2: 1.2 });
    stripe(W, -6, 0, 0.15, 16); stripe(W, 6.4, 0, 0.15, 16); stripe(W, 0, 8.6, 3, 0.3, 0xa02818);
    for (const s of [-1, 1]) W.box('iron', s * 1.8, 0, 9.8, 0.4, 3.4, 0.4, { ...N, c: 0x606870 });
    W.box('iron', 0, 3.3, 9.8, 4, 0.4, 0.4, { ...N, c: 0x606870 });
  },
  hall(W) {
    W.pipes(3, 0.14);
    each(-9, 9, 6, (u, i) => sides(s => {
      W.pane(s, u, 3.6, 4.2, 2.6, 'stars', { bars: 2, f: 0.18, t: 0.25, fm: 'iron', fc: 0x707880, k2: 1.6 });
      W.mount(s, u, 1.6, 4.4, 0.5, 0.08, 'iron', { c: 0x606870 });
      if (i % 2) W.pane(s, u, 1.6, 1.2, 0.4, 'screen', { c: 0x60a0ff, off: 0.08, f: 0.03 });
    }));
    for (const s of [-1, 1]) { // banners flanking the stage
      W.mount('n', s * 8.5, 3.6, 2.4, 4.6, 0.06, 'carpet', { c: 0x3058a0, k2: 1.6 }); for (const o of [-0.9, 0.9]) W.mount('n', s * 8.5 + o, 3.6, 0.12, 4.6, 0.08, 'carpet', { c: 0xd0b060, k2: 1.5 });
      W.mount('n', s * 8.5, 6, 2.8, 0.12, 0.16, 'plain', { c: 0x806030 });
      W.shape('ring', 'plain', s * 8.5, 4.2, 14.88, { rad: 0.55, t: 0.06, arc: Math.PI * 2, c: 0xd0b060, metal: 0.6, rough: 0.4, noshadow: true }); W.box('plain', s * 8.5 + 0.177, 4.02, 14.88, 0.5, 0.5, 0.05, { ...N, c: 0xd0b060, metal: 0.6, rough: 0.4, rz: 0.785 });
      W.glow(0x80b0ff, s * 6.05, 0.5, 12, 0.06, 0.06, 4, { k2: 2 });
      W.pane('s', s * 6.5, 3.2, 5, 2.6, 'screen', { c: 0x60a0ff, k2: 1, f: 0.12, t: 0.15 });
    }
    W.glow(0x80b0ff, 0, 0.5, 9.98, 12, 0.06, 0.06, { k2: 2 });
    for (const s of [-1, 1]) { stripe(W, s * 8, -2, 0.15, 24, 0xa08a40); stripe(W, s * 8.4, -2, 0.06, 24, 0xa08a40); }
    W.light(0, 5, 9, 0xd0e0ff, 60, 16);
  },
  mess(W) {
    W.pipes(2, 0.07);
    each(-4.5, 4.5, 4.5, u => sides(s => W.pane(s, u, 1.9, 2.4, 1.1, 'stars', { bars: 2, f: 0.12, t: 0.16, fm: 'iron', fc: 0x606860, k2: 1.8 })));
    W.pane('n', 0, 2, 3.6, 1.1, 'shop', { c: 0xffd8a0, k2: 0.7, bars: 3, fc: 0x505850 });
    for (const s of [-1, 1]) W.pane('s', s * 4, 1.8, 1.6, 1, 'screen', { c: 0xffb050, k2: 0.9 });
  },
  bay(W) {
    W.pipes(3, 0.09);
    for (let i = 0; i < 6; i++) sides((s, k) => {
      const z = -9 + i * 3.6;
      W.pipe(k * 5.8, 0.9, z + 1.3, k * 5.8, 3.4, z + 1.3, 0.06, 0x6a7078);
      W.pane(s, z - 1.1, 1.7, 0.7, 0.5, 'screen', { c: i % 3 ? 0x50c0ff : 0xffb040, k2: 1.1, f: 0.04 });
    });
    W.pane('n', 0, 2.7, 4, 1.2, 'screen', { c: 0x50c0ff, k2: 1.1 });
    for (const s of [-1, 1]) stripe(W, s * 2.8, 0, 0.12, 22);
  },
  corridor(W) {
    W.pipes(3, 0.08);
    each(-18, 24, 12, u => { W.vent('w', u, 2.2, 1.2, 0.6); W.vent('e', u + 3, 2.2, 1.2, 0.6); });
    for (const s of [-1, 1]) stripe(W, s * 1.5, 0, 0.1, 58, 0x8a8a80);
  },
  wreck(W) {
    const R = rng(21);
    // the breach, patched over with a pressure plate
    for (let i = -2; i <= 2; i++) W.box('iron', i * 2.4, 1, 14.75, 0.3, 5, 0.2, { ...N, c: 0x505050 });
    for (const y of [1, 3.4, 5.8]) W.box('iron', 0, y, 14.7, 10.4, 0.3, 0.25, { ...N, c: 0x505050 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; W.box('iron', Math.cos(a) * 5.6, 3.4 + Math.sin(a) * 2.8, 14.5, R.range(1, 2.4), R.range(0.6, 1.4), 0.1, { ...N, c: 0x3a3430, rz: a, r: R.range(-0.5, 0.5) }); }
    W.glow(0xff6020, 0, 0.95, 14.6, 9, 0.05, 0.05, { k2: 3 });
    // fallen girders and hanging cable
    for (const [x, z, r, t] of [[-9, 12, 0.6, 0.5], [10, -11, 2, 0.4], [9.5, 3, 1.2, 0.7], [-2, 13.5, 0.1, 0.25], [-10.5, -1, 1.5, 0.6]]) W.box('iron', x, 0, z, 0.5, 7, 0.4, { ...N, c: 0x403c38, r, rz: t });
    for (let i = 0; i < 12; i++) { const L = R.range(1, 3.2); W.cyl('plain', R.range(-10, 10), 7 - L, R.range(-12, 13), 0.025, L, { ...N, c: 0x101010, seg: 5 }); }
    for (const s of [-1, 1]) W.pipe(s * 11.2, 6.2, -15, s * 11.2, 6.2, 4, 0.2, 0x403c38);
    for (let i = 0; i < 3; i++) W.prop('couch', 10.5, -4 + i * 4.5, { r: -1.57 + (i - 1) * 0.5, rz: i === 1 ? 1.4 : 0.2, y: i === 1 ? 0.4 : 0, tint: 0x504840, col: 0 });
    W.emit('sparks', -8, 5.5, -6); W.emit('smoke', -7, 0, 11, { s: 0.4, rate: 1.5 });
    W.light(-6, 4, -6, 0xff4020, 30, 16);
  },
  sickbay(W) {
    for (let i = 0; i < 4; i++) sides((s, k) => {
      const z = -6 + i * 4;
      W.mount(s, z, 1.5, 2.6, 0.25, 0.12, 'plain', { c: 0xb8c4c0 }); W.mount(s, z, 1.66, 2.4, 0.04, 0.14, 'glow', { c: 0xe0fff4, k2: 1.5 });
      W.pane(s, z + 0.9, 2.1, 0.7, 0.45, 'screen', { c: 0x50ffa0, k2: 0.9, f: 0.03, seed: 0.01 + i * 0.43 });
      if (i < 3) { W.box('plain', k * 5.6, 2.7, z + 2, 2.8, 0.03, 0.03, { ...N, c: 0x909898 }); W.box('plain', k * 6.3, 0.5, z + 2, 1.3, 2.18, 0.04, { col: false, c: 0x7c9a98, rough: 0.95 }); }
    });
    W.pane('n', 0, 2, 1.8, 1.1, 'screen', { c: 0x50ffa0, k2: 0.9, seed: 0.35 });
    stripe(W, 0, 0, 0.12, 16, 0x5a8a80);
  },
  bridge(W) {
    sides(s => { W.pane(s, 3.5, 2.6, 6, 2.2, 'stars', { bars: 3, f: 0.16, t: 0.2, fm: 'iron', fc: 0x404850, k2: 1.8 }); W.pane(s, -7, 2, 1.4, 1, 'screen', { c: 0x50b0ff, k2: 1.1 }); });
    for (const s of [-1, 1]) { W.pane('n', s * 5.6, 3, 3.4, 1.8, 'screen', { c: s < 0 ? 0x50b0ff : 0xffa040, k2: 1.1, seed: s < 0 ? 0.35 : 0.2 }); W.pane('s', s * 5, 2.2, 3, 1.6, 'screen', { c: 0x50b0ff, k2: 0.9, seed: 0.05 }); }
    W.shape('ring', 'glow', 0, 0.02, 2, { rad: 3.2, t: 0.03, c: 0x40a0ff, k2: 1.5 });
    W.shape('ring', 'iron', 0, 4.7, 2, { rad: 3, t: 0.15, c: 0x404850, noshadow: true }); W.shape('ring', 'glow', 0, 4.56, 2, { rad: 3, t: 0.05, c: 0x90c0ff, k2: 2 });
  },
  mall(W) {
    const R = rng(8);
    // shuttered and lit shopfronts between the four that matter, and a gallery above
    sides((s, k) => {
      const used = k < 0 ? [-14, 4] : [-8, 10];
      each(-21, 21, 7, u => { if (used.every(v => Math.abs(v - u) > 8)) { if (R() < 0.5) W.pane(s, u, 1.9, 5, 2.8, 'shop', { c: R.pick([0xffd8a0, 0xa0d0ff, 0xffb0c0]), k2: 0.55, bars: 3, f: 0.12, t: 0.2 }); else { W.mount(s, u, 1.9, 5, 3.4, 0.1, 'iron', { c: 0x707070, uv: 1.5 }); W.mount(s, u, 3.8, 5.3, 0.4, 0.3, 'plain', { c: 0x303030 }); } } });
      W.box('concrete', k * 10.6, 5.4, 0, 2.8, 0.3, 50, { ...N, c: 0xa09888 });
      W.box('glass', k * 9.25, 5.7, 0, 0.04, 1, 50, { c: 0x90a0a8 }); W.box('plain', k * 9.25, 6.7, 0, 0.08, 0.06, 50, { ...N, c: 0x808488, metal: 0.7, rough: 0.3 });
      each(-20, 20, 8, u => W.pane(s, u, 6.6, 5, 1.6, 'shop', { c: R.pick([0xffd8a0, 0xc0e0ff]), k2: 0.4, bars: 4 }));
      W.glow(0xffd8a0, k * 10.4, 5.36, 0, 0.3, 0.04, 48, { k2: 1.5 });
    });
    W.box('marble', 0, 0, 0, 5, 0.012, 50, { ...N, c: 0x6a5a50, rough: 0.5 });
    W.pane('n', 0, 5, 10, 3, 'day', { bars: 6, rows: 2, k2: 0.8, f: 0.2, t: 0.2 });
    each(-15, 15, 10, (z, i) => W.box('carpet', 0, 5.6, z, 1.6, 2.4, 0.03, { ...N, c: i % 2 ? 0x8a3020 : 0x204060 }));
  },
  flat(W) {
    W.pane('n', -1.5, 1.7, 3, 1.4, 'night', { bars: 6, k2: 1.6, fc: 0x2a2420, f: 0.1, t: 0.12, sill: true });
    for (const s of [-1, 1]) W.mount('n', -1.5 + s * 1.85, 1.6, 0.5, 2, 0.16, 'carpet', { c: 0x8a5040, k2: 2 });
    rug(W, -2.2, 0, 3, 3.6, 0x7a3a30, 0xb09060);
    W.pane('w', 0, 1.8, 1.6, 0.9, 'art', { k2: 0.5, fm: 'planks', fc: 0x604030 }); W.pane('e', -3.5, 1.8, 1, 0.7, 'art', { k2: 0.5, fm: 'planks', fc: 0x604030, seed: 0.6 });
    W.pane('w', -3.8, 1.7, 0.6, 0.8, 'art', { k2: 0.5, seed: 0.3 });
    W.mount('n', 2, 1.95, 2.5, 0.7, 0.35, 'planks', { c: 0xa08870 }); W.mount('n', 2, 1.58, 2.3, 0.03, 0.3, 'glow', { c: 0xffd8a0, k2: 1.5 });
    pendant(W, 1, 2.1, 2.5, 0xffc080, 0.25);
  },
  range(W) {
    each(-5, 15, 5, z => stripe(W, 0, z, 13, 0.12, 0xd0d0c0));
    sides(s => each(-6, 14, 4, u => W.mount(s, u, 2, 3.4, 2, 0.15, 'hessian', { c: 0x707070 })));
  },
  tavern(W) {
    each(-7.5, 7.5, 3, z => W.box('planks', 0, 3.3, z, 16, 0.3, 0.3, { ...N, c: 0x504030 }));
    for (const [x, z] of [[4, 3], [5, -3], [-4, -3], [-5, 1.5], [1, -5]]) pendant(W, x, 2.55, z, 0xffa050, 0.32);
    sides(s => each(-6, 6, 4, (u, i) => { if (i % 2) sconce(W, s, u, 1.9); else W.pane(s, u, 1.6, 1.1, 0.75, 'art', { k2: 0.4, fm: 'planks', fc: 0x403020 }); }));
    W.mount('n', -3, 2.9, 4.4, 0.08, 0.2, 'glow', { c: 0xffa050, k2: 2 });
    W.pane('n', 4.5, 1.9, 3, 1.5, 'night', { bars: 3, rows: 2, k2: 1.2, fc: 0x201810 });
    W.light(-3, 2.8, 7.5, 0xffa050, 14, 10);
  },
  office(W) {
    W.pane('w', -1.5, 1.8, 5, 1.6, 'day', { bars: 4, rows: 1, k2: 0.9, c: 0xd0d8e0, fc: 0x606870, sill: true });
    for (let i = 0; i < 6; i++) W.mount('w', -1.5, 2.55 - i * 0.12, 5, 0.05, 0.06, 'plain', { c: 0xc0c4c8 });
    W.pane('e', -2.5, 1.8, 1.2, 1.6, 'art', { c: 0x8090c0, k2: 0.6, seed: 0.55 }); W.pane('e', -4.5, 1.8, 1.2, 1.6, 'screen', { c: 0x60a0ff, k2: 0.8 });
    rug(W, 0, 2.5, 4, 4.5, 0x506080, 0x8090a0);
    for (let i = 0; i < 3; i++) W.prop('chair', -5.5, -4 + i * 0.8, { r: 1.57 });
    W.prop('planter', 5, -6);
  },
  ward(W) {
    // the jungle hospital city presses against the glass
    W.pane('n', 0, 2.9, 16, 3, 'jungle', { bars: 8, k2: 1.1, f: 0.15, t: 0.2, fc: 0xd0d8d4 });
    each(-5.25, 5.75, 5.5, u => sides(s => W.pane(s, u, 3.4, 4.4, 1.5, 'jungle', { bars: 3, k2: 1, f: 0.1, t: 0.15, fc: 0xd0d8d4 })));
    W.light(0, 3, 9, 0xc0ffd0, 30, 18);
    for (let i = 0; i < 4; i++) { const z = -8 + i * 5.5; W.shape('ring', 'glow', -7.5, 0.02, z, { rad: 2, t: 0.03, c: 0x60ffc0, k2: 1.5 }); W.pipe(-7.5, 3.6, z, -7.5, 5, z, 0.25, 0xc0c8c8); W.pane('e', z + 1.6, 1.6, 0.8, 0.55, 'screen', { c: 0x60ffc0, k2: 0.8, f: 0.03 }); }
    for (const s of [-1, 1]) { W.box('marble', s * 3.5, 0, 0, 0.15, 0.012, 24, { ...N, c: 0xa8c0b8, rough: 0.5 }); W.prop('planter', s * 8.5, 11, { s: 1.3 }); W.prop('planter', s * 4, -11.2); }
    each(-9, 9, 6, z => W.box('plaster', 0, 4.6, z, 20, 0.4, 0.5, { ...N, c: 0xe8ece8 }));
  },
  club(W) {
    // panelled walls, pictures, a coffered ceiling and a long window on the stars
    sides(s => each(-8, 8, 4, (u, i) => { if (u < 8) W.mount(s, u + 2, 2.55, 0.3, 3.3, 0.15, 'planks', { c: 0x604030 }); if (i % 2) W.pane(s, u, 2.4, 1.8, 1.2, 'art', { k2: 0.55, fc: 0x8a6a30, f: 0.1 }); else sconce(W, s, u, 2.3); }));
    W.pane('n', -3.5, 2.5, 7, 2.2, 'stars', { bars: 4, k2: 1.8, f: 0.15, t: 0.2, fm: 'planks', fc: 0x604030 });
    each(-8, 8, 4, z => W.box('planks', 0, 4.2, z, 18, 0.3, 0.3, { ...N, c: 0x503828 })); each(-6, 6, 4, x => W.box('planks', x, 4.2, 0, 0.3, 0.3, 20, { ...N, c: 0x503828 }));
    rug(W, -5.5, 1.5, 5.5, 10, 0x2a3a5a); rug(W, 4.5, -2.5, 5, 8, 0x2a4a3a);
    for (const [x, z] of [[-4.5, 4.5], [-5.8, -2], [4, -2], [4, -6], [5, 7]]) pendant(W, x, 3, z, 0xffb060, 0.4);
    W.prop('rtable', 4, -6); W.prop('chair', 5, -6, { r: -1.57 }); W.prop('chair', 4, -7);
    W.prop('books', 5, -9.7, { s: 1.2 }); W.prop('books', 3, -9.7, { s: 1.2 });
    for (let i = 0; i < 3; i++) W.prop('stool', 3.6 + i * 1.4, 6.1);
    W.prop('sofa', -4, -9.3, { r: 0 });
    W.light(5, 3, 7.5, 0xffa050, 16, 10); W.light(-5, 3, 4, 0xffb070, 16, 10);
  },
  hold(W) {
    const R = rng(5);
    // launch doors across the far end
    W.mount('n', -6, 6, 20, 11, 0.2, 'plate', { c: 0x505860, uv: 4 });
    for (const s of [-1, 1]) W.mount('n', -6 + s * 10.4, 6, 0.8, 12, 0.6, 'iron', { c: 0x8a6a20 });
    W.mount('n', -6, 11.8, 21.6, 0.8, 0.6, 'iron', { c: 0x8a6a20 }); W.mount('n', -6, 6, 0.12, 11, 0.3, 'glow', { c: 0x80b0ff, k2: 2 });
    each(2.5, 10, 2.5, y => W.mount('n', -6, y, 20, 0.3, 0.4, 'iron', { c: 0x404850 }));
    W.pane('n', 12, 8, 8, 4, 'screen', { c: 0x60b0ff, k2: 1.2, f: 0.2, t: 0.3, seed: 0.35 });
    // gantries along both walls
    sides((s, k) => {
      W.box('tread', k * 18.6, 6, 0, 2.8, 0.25, 50, { ...N, c: 0x707880 });
      W.box('plain', k * 17.25, 7.2, 0, 0.06, 0.06, 50, { ...N, c: 0xc89a20 }); W.box('plain', k * 17.25, 6.7, 0, 0.04, 0.04, 50, { ...N, c: 0xc89a20 });
      each(-24, 24, 3, z => W.box('plain', k * 17.25, 6.2, z, 0.05, 1, 0.05, { ...N, c: 0xc89a20 }));
      each(-20, 20, 10, z => { W.glow(0xc0d8ff, k * 18.6, 5.94, z + 5, 0.4, 0.05, 4, { k2: 2.5 }); W.pane(s, z + 5, 9.5, 6, 3, 'stars', { bars: 3, f: 0.25, t: 0.3, fm: 'iron', fc: 0x404850, k2: 2 }); W.vent(s, z + 5, 3.8, 3, 1.4); });
      W.pipe(k * 16, 12.6, -25, k * 16, 12.6, 25, 0.35, 0x5a6068); W.pipe(k * 15, 12.8, -25, k * 15, 12.8, 25, 0.2, 0x8a5a30);
    });
    // overhead crane
    W.box('iron', 0, 11.5, 4, 40, 0.9, 1.2, { ...N, c: 0xb08820 }); W.box('iron', -8, 10.6, 4, 2.4, 0.9, 2, { ...N, c: 0x404850 });
    for (const s of [-0.6, 0.6]) W.cyl('plain', -8 + s, 7.5, 4, 0.03, 3.1, { ...N, c: 0x202020, seg: 5 });
    // deck markings around the fighter
    W.shape('ring', 'plain', -8, 0, 6, { rad: 11, t: 0.12, c: 0xc89a20, noshadow: true });
    for (const s of [-1, 1]) stripe(W, s * 2.2 + 1, -14, 0.15, 20);
    stripe(W, 13.6, -6, 0.15, 24, 0x4080c0);
    for (let i = 0; i < 4; i++) { W.pipe(16, 3.6, -15 + i * 6, 16, 6, -15 + i * 6, 0.2, 0x6a7078); W.pipe(16, 5.6, -15 + i * 6, 20, 5.6, -15 + i * 6, 0.2, 0x6a7078); }
    // stores kept to the edges
    crates(W, -18.5, 21.5, 5, R); crates(W, 15, -23, 4, R); crates(W, 3.5, 22, 3, R);
    for (let i = 0; i < 6; i++) W.prop('barrel', 17.5 + (i % 2) * 0.8, 9 + Math.floor(i / 2) * 0.8 + (i % 2) * 0.3);
    W.prop('lsu', -18, -5, { r: 1.57 }); W.prop('rackw', -19.8, -12.5, { r: 1.57 }); W.prop('rackw', -19.8, -17.5, { r: 1.57 });
    for (const [x, z] of [[-8, 6], [8, 8], [-8, -14], [8, -14]]) W.light(x, 8, z, 0xc8dcff, 160, 30);
    W.light(14, 3, -6, 0x60c0ff, 30, 14);
  },
  archive(W) {
    sides(s => each(-8, 8, 4, u => { W.prop('books', (s === 'e' ? 1 : -1) * 7.75, u, { y: 2.9, r: s === 'e' ? -1.57 : 1.57, s: 1.3, sy: 0.65 }); W.mount(s, u, 2.85, 3, 0.08, 0.5, 'planks', { c: 0x806040 }); }));
    W.pane('n', 0, 2.8, 4, 3, 'stars', { bars: 2, rows: 2, k2: 1.8, f: 0.15, t: 0.2, fc: 0xc8ccd0 });
    rug(W, 0, 3, 5, 9, 0x60708a, 0xa0a8b0);
    each(-8, 8, 4, z => W.box('plaster', 0, 4.7, z, 16, 0.3, 0.4, { ...N, c: 0xe0e4e8 }));
    pendant(W, 0, 3.2, 4, 0xffe0b0, 0.5); W.light(0, 3, 4, 0xffe0b0, 14, 10);
  },
};
