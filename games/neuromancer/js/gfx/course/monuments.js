// The monuments of cyberspace: one commanding form for each sector, and the plainer masses
// that frame them. Each builder returns geometry standing on y=0 unless noted.
import { Solid } from './solid.js';
import { rng } from '../../../core/util.js';

const TAU = Math.PI * 2;
const arc = (R, a0, a1, n = 32, cx = 0, cy = 0, k) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, k ? k(i / n) : 1]; });
const around = (S, n, f, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; S.at(0, 0, 0, a, s => f(s, i, a)); } };
const done = (S, o = {}) => { const g = S.build(); Object.assign(g.userData, o); return g; };
const dome = (r, h, n = 8) => Array.from({ length: n + 1 }, (_, j) => [Math.max(0.01, Math.cos(j / n * 1.5708) * r), Math.sin(j / n * 1.5708) * h]);

// ------------------------------------------------------------------ framing masses
// A tall slab with a battered foot, a slot of light and a cut crown. About 24 x 120 x 16.
export function slabTower(seed, kind = seed % 4) {
  const r = rng(seed * 17 + 5), S = new Solid(), w = r.range(18, 28), d = r.range(12, 20), h = r.range(90, 150);
  S.set(1, 0, r());
  if (kind === 0) {
    S.taper(0, 0, 0, w * 1.3, d * 1.3, w, d, h * 0.18, { c: 2, ao0: 0.4, cap: false });
    S.taper(0, h * 0.18, 0, w, d, w * 0.9, d * 0.9, h * 0.62, { c: 2, ao0: 0.7 });
    S.set(1, 0, r()); S.taper(w * 0.1, h * 0.8, 0, w * 0.6, d * 0.7, w * 0.5, d * 0.6, h * 0.2, { c: 1.5, ox: w * 0.05 });
    S.set(1, 1); for (const s of [-1, 1]) S.box(-w * 0.2, h * 0.25, s * (d * 0.49), 0.5, h * 0.45, 0.8, 'bt');
    S.set(1, 0.5); S.box(0, h * 0.8, 0, w * 0.92, 0.5, d * 0.92, 'bt');
  } else if (kind === 1) { // twin blades joined by bridges
    for (const s of [-1, 1]) { S.set(1, 0, r()); S.taper(s * w * 0.32, 0, 0, w * 0.36, d, w * 0.26, d * 0.8, h * (s > 0 ? 1 : 0.82), { c: 1.2, ao0: 0.4 }); }
    for (let i = 1; i < 5; i++) { S.set(0.8, 0, r()); S.box(0, h * i * 0.17, 0, w * 0.5, 3, d * 0.5, ''); }
    S.set(1, 0.8); S.box(0, 4, 0, 0.8, h * 0.75, 0.8, 'bt');
  } else if (kind === 2) { // cantilevered blocks
    S.taper(0, 0, 0, w * 0.6, d * 0.7, w * 0.5, d * 0.6, h, { c: 1.5, ao0: 0.4 });
    for (let i = 0; i < 4; i++) { const y = h * (0.2 + i * 0.19), o = (i % 2 ? 1 : -1) * w * 0.3, bh = h * r.range(0.08, 0.13);
      S.set(1, 0, r()); S.box(o, y, r.range(-2, 2), w * 0.8, bh, d * 1.05, '', 0.7, 1); S.set(1, 0.7); S.box(o, y - 0.4, 0, w * 0.7, 0.4, d * 0.8, 't'); }
  } else { // leaning fin
    S.taper(0, 0, 0, w * 0.5, d * 1.8, w * 0.3, d * 0.9, h * 1.1, { c: 1, oz: -d * 0.4, ao0: 0.4 });
    S.set(1, 0, r()); S.taper(w * 0.45, 0, d * 0.2, w * 0.4, d * 1.1, w * 0.3, d * 0.7, h * 0.5, { c: 1, ao0: 0.4 });
    S.set(1, 0, r()); S.taper(-w * 0.42, 0, -d * 0.1, w * 0.35, d, w * 0.3, d * 0.6, h * 0.7, { c: 1, ao0: 0.4 });
    S.set(1, 0.9); S.taper(0, h * 0.1, d * 0.86, 0.6, 0.8, 0.6, 0.8, h * 0.8, { oz: -d * 0.65 });
  }
  return done(S, { top: h });
}

// Low terraced plinths that step down toward the corridor. 60 x 60, about 14 high.
export function plinths(seed) {
  const r = rng(seed + 31), S = new Solid();
  for (let i = 0; i < 7; i++) {
    const w = r.range(12, 28), d = r.range(10, 26), h = r.range(2, 9), x = r.range(-22, 22), z = r.range(-22, 22);
    S.set(1, 0, r()); S.taper(x, 0, z, w, d, w - 1.5, d - 1.5, h, { ao0: 0.4 });
    if (r() < 0.5) { S.set(1, 0, r()); S.box(x, h, z, w * 0.6, r.range(2, 6), d * 0.6, 'b', 0.6, 1); }
    if (r() < 0.45) { S.set(1, 0.8); S.box(x, h * 0.55, z, w - 0.4, 0.25, d - 0.4, 'bt'); }
  }
  return done(S);
}

// A dark buttress that leans over the edge of the corridor, for foreground parallax. Leans toward +x.
export function buttress(h = 90) {
  const S = new Solid(); S.set(1, 0, 0.3);
  S.taper(0, 0, 0, 14, 10, 6, 6, h, { c: 1, ox: 12, ao0: 0.3 });
  S.set(1, 0, 0.6); S.taper(-10, 0, 0, 10, 7, 4, 5, h * 0.55, { ox: 8, ao0: 0.3 });
  S.set(1, 0.9); S.taper(7.2, 8, 0, 0.4, 0.8, 0.4, 0.8, h * 0.7, { ox: 8 * 0.7 * 1.0 - 2.6 });
  return done(S);
}

// A pylon beside the causeway. 16 tall.
export function marker() {
  const S = new Solid(); S.set(1, 0, 0.2); S.taper(0, 0, 0, 3, 5, 1.2, 3, 16, { c: 0.3, ao0: 0.4 });
  S.set(1, 1); S.box(0, 9, 0, 2.3, 0.3, 4.2, 'bt'); S.taper(0, 3, 0, 2.9, 0.3, 2.3, 0.3, 5.5);
  return done(S);
}

// Far megastructure: a cheap, enormous silhouette. About 150 wide, 400 tall.
export function colossus(seed) {
  const r = rng(seed + 77), S = new Solid(), k = seed % 4;
  S.set(1, 0, r());
  if (k === 0) { S.taper(0, 0, 0, 160, 120, 70, 60, 320, { c: 10, ao0: 0.5 }); S.taper(0, 320, 0, 50, 40, 10, 10, 120); S.set(1, 1); S.taper(0, 40, 0, 4, 112, 4, 66, 260); }
  else if (k === 1) { for (const s of [-1, 1]) S.taper(s * 60, 0, 0, 50, 80, 30, 60, 380, { ox: -s * 30, ao0: 0.5 }); S.box(0, 250, 0, 100, 40, 50, ''); S.set(1, 1); S.box(0, 247, 0, 80, 3, 40, 't'); }
  else if (k === 2) { let y = 0; for (let i = 0; i < 5; i++) { const w = 180 - i * 32, h = 90 - i * 8; S.set(1, 0, r()); S.taper(0, y, 0, w, w, w * 0.85, w * 0.85, h, { ao0: 0.5 }); S.set(1, 0.8); S.box(0, y + h, 0, w * 0.7, 4, w * 0.7, 'bt'); y += h + 4; } }
  else { S.prism(0, 0, 0, 80, 40, 260, 8, 0, true, 0.5, 1); S.prism(0, 260, 0, 90, 110, 30, 8); S.prism(0, 230, 0, 40, 90, 30, 8, 0, false); S.set(1, 1); S.prism(0, 290, 0, 100, 100, 4, 8, 0, false); S.set(1, 0); S.prism(0, 290, 0, 20, 0, 160, 6); }
  return done(S);
}

// ------------------------------------------------------------------ dream
// Nested, offset frames climbing into a spire of pure outline. 300 tall.
export function dreamSpire() {
  const S = new Solid();
  for (let i = 0; i < 14; i++) {
    const t = i / 13, w = 150 * (1 - t * 0.85), h = 26 - t * 10, y = i * 22, th = 2.2 - t;
    S.at(0, y, 0, i * 0.22, s => { s.set(1, 1, t);
      for (const a of [-1, 1]) { s.box(0, 0, a * w / 2, w, th, th, ''); s.box(a * w / 2, 0, 0, th, th, w, '');
        for (const b of [-1, 1]) s.box(a * w / 2, 0, b * w / 2, th, h, th, 'bt'); } });
  }
  return done(S);
}
// One open cell of logic: corner brackets only, so that it reads lighter than a full frame. 10 across, centred.
export function brackets(n = 10, t = 0.25) {
  const S = new Solid(), o = n / 2, l = n * 0.3;
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
    S.box(a * (o - l / 2), b * o - t / 2, c * o, l, t, t, ''); S.box(a * o, b * o - (b > 0 ? l : 0), c * o, t, l, t, ''); S.box(a * o, b * o - t / 2, c * (o - l / 2), t, t, l, '');
  }
  return done(S);
}

// ------------------------------------------------------------------ bama
// A cheaper bank cube for the mass of a cluster. Unit 10, centred.
export function bankCube(n = 10) {
  const S = new Solid(), h = n / 2;
  S.set(1, 0, 0.2); S.box(0, -h, 0, n, n, n, '');
  S.set(1, 0.9, 0.5); S.box(0, -h * 0.55, 0, n * 0.55, n * 0.55, n * 1.02, 'bt'); S.box(0, -h * 0.55, 0, n * 1.02, n * 0.55, n * 0.55, 'bt');
  return done(S);
}
// The plinth and crowning frame of a banking cluster. 120 across.
export function bankBase() {
  const S = new Solid(); S.set(1, 0, 0.1);
  S.taper(0, 0, 0, 130, 130, 120, 120, 8, { c: 6, ao0: 0.4 }); S.taper(0, 8, 0, 110, 110, 106, 106, 6, { c: 4 });
  S.set(1, 1); S.box(0, 7, 0, 121.5, 0.6, 110, 'bt'); S.box(0, 7, 0, 110, 0.6, 121.5, 'bt');
  for (const a of [-1, 1]) for (const b of [-1, 1]) { S.set(1, 0, 0.4); S.taper(a * 56, 0, b * 56, 10, 10, 6, 6, 70, { c: 1, ao0: 0.5 }); S.set(1, 1); S.box(a * 56, 70, b * 56, 5, 2, 5); }
  return done(S);
}
// A public library: colonnade, pediment and a reading dome. 180 wide, front toward +z.
export function library() {
  const S = new Solid();
  for (let i = 0; i < 4; i++) { S.set(1, 0, i * 0.1); S.box(0, i * 3, 0, 190 - i * 6, 3, 100 - i * 6, 'b', 0.5, 1); }
  S.set(0.7, 0.12, 0.5); S.box(0, 12, -10, 140, 44, 50, 'b', 0.6, 1);
  S.set(1, 1); for (let i = 0; i < 11; i++) S.box(-60 + i * 12, 20, 15.2, 5, 26, 0.5, 'bt');
  for (let i = 0; i < 16; i++) { const x = -78 + i * 10.4; S.set(1, 0, i / 16); S.box(x, 12, 32, 6, 3, 6); S.prism(x, 15, 32, 2.6, 2.1, 38, 10, 0, false, 0.6, 1); S.box(x, 53, 32, 6, 3, 6, ''); }
  S.set(1, 0, 0.6); S.box(0, 56, 0, 168, 9, 76, ''); S.set(1, 0.8); S.box(0, 60, 38.2, 160, 1, 0.5, 'bt');
  S.set(1, 0, 0.7); S.at(0, 65, 20, 0, s => s.loft([[[-60, 0, 18], [60, 0, 18], [60, 0, -18], [-60, 0, -18]], [[-1, 20, 18], [1, 20, 18], [1, 20, -18], [-1, 20, -18]]]));
  S.set(1, 0, 0.8); S.prism(0, 65, -14, 26, 26, 16, 20, 0, false); S.set(1, 0.9); S.prism(0, 70, -14, 26.3, 26.3, 5, 20, 0, false);
  S.set(1, 0, 0.9); S.lathe(dome(27, 24), 20, 0, 81, -14); S.prism(0, 104, -14, 4, 3, 10, 8); S.set(1, 1); S.prism(0, 114, -14, 3, 0, 10, 8);
  return done(S);
}

// ------------------------------------------------------------------ sensenet
// The media pyramid: smooth faces carrying screens, split by a lit core, with a floating capstone. 240 wide, 200 tall.
export function mediaPyramid() {
  const S = new Solid(), r = rng(8);
  S.set(1, 0, 0.1); S.taper(0, 0, 0, 270, 270, 250, 250, 14, { c: 14, ao0: 0.4 });
  S.set(1, 1); S.box(0, 12, 0, 253, 1, 226, 'bt'); S.box(0, 12, 0, 226, 1, 253, 'bt');
  // four quarters leaning in around an open cross
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const g = 7, w0 = 110, w1 = 22;
    S.set(1, 0, r()); S.taper(a * (g + w0 / 2), 14, b * (g + w0 / 2), w0, w0, w1, w1, 150, { c: 5, ox: -a * (w0 - w1) / 2, oz: -b * (w0 - w1) / 2, ao0: 0.5 });
    for (let i = 1; i < 6; i++) { const t = i / 6, w = w0 + (w1 - w0) * t + 3, c = g + (w - 3) / 2; S.set(1, i % 2 ? 0 : 0.6, r()); S.taper(a * c, 14 + 150 * t, b * c, w, w, w - 2, w - 2, 2.5, { c: 4, bottom: true }); }
  }
  S.set(1, 1.1); S.box(0, 14, 0, 10, 150, 10, 'bt'); S.set(1, 0.25); S.box(0, 14, 0, 3, 140, 150, 'bt'); S.box(0, 14, 0, 150, 140, 3, 'bt');
  S.set(1, 0.5, 0.9); S.prism(0, 185, 0, 40, 0, 50, 4, Math.PI / 4); S.set(1, 0.2); S.prism(0, 165, 0, 0, 40, 20, 4, Math.PI / 4, false);
  return done(S, { top: 235 });
}
// A broadcast mast hung with screen frames. 160 tall.
export function mast(seed) {
  const r = rng(seed + 12), S = new Solid();
  S.set(1, 0, r()); S.taper(0, 0, 0, 16, 16, 6, 6, 130, { c: 2, ao0: 0.4 }); S.prism(0, 130, 0, 2, 0, 40, 4);
  for (let i = 0; i < 3; i++) S.at(0, 40 + i * 32, 0, i * 1.3 + r(), s => { const w = 34 - i * 7; s.set(1, 0, r()); s.box(0, 0, 8, w, w * 0.6, 2.5, ''); s.set(1, 0.9); s.box(0, -0.6, 8, w, 0.6, 2.7, 't'); s.set(1, 0); s.box(0, w * 0.25, 4, 3, 3, 8, ''); });
  return done(S);
}
// A run of maze wall with a clean top line and recessed bays. 60 long in z.
export function mazeRun(seed) {
  const r = rng(seed + 800), S = new Solid(); let z = -30;
  while (z < 30) { const l = Math.min(30 - z, r.pick([10, 15, 20, 30])), h = r.pick([24, 32, 32, 44, 56]);
    S.set(1, 0, r()); S.box(0, 0, z + l / 2, 8, h, l - 0.6, 'b', 0.4, 1);
    S.set(1, 0.8); S.box(0, h, z + l / 2, 8.2, 0.4, l - 0.4, 'b');
    if (r() < 0.5) { S.set(1, 0, r()); S.box(0, h * 0.5, z + l / 2, 12, 8, l * 0.6, ''); }
    z += l; }
  return done(S);
}

// ------------------------------------------------------------------ spheres
// The cage of a great custodial sphere: meridians, an equatorial collar and polar spindles. Radius 100, centred.
export function orbCage() {
  const S = new Solid();
  S.set(1, 0, 0.2); S.lathe([[100, -8], [108, -6], [110, 0], [108, 6], [100, 8]], 48);
  S.set(1, 1); S.lathe([[110.2, -1], [110.2, 1]], 48);
  for (let i = 0; i < 6; i++) S.at(0, 0, 0, i / 6 * Math.PI, s => { s.set(1, 0, i / 6); s.sweep(arc(103, 0, TAU, 48), 2.5, 4); });
  for (const s of [-1, 1]) S.at(0, s * 98, 0, 0, q => { q.set(1, 0, 0.5); q.prism(0, 0, 0, 26, 14, 20, 12); q.prism(0, 20, 0, 8, 3, 90, 8); q.set(1, 1); q.prism(0, 20, 0, 14.5, 14.5, 2, 12, 0, false); q.prism(0, 60, 0, 6.5, 6.5, 3, 8, 0, false); }, s < 0 ? Math.PI : 0);
  around(S, 12, (s, i) => { s.set(1, 0, i / 12); s.box(0, -10, 112, 10, 20, 12, ''); s.set(1, 0.8); s.box(0, -4, 118.2, 4, 8, 0.5, 'bt'); });
  return done(S);
}
// A heavy segmented ring in the xy plane.
export function greatRing(R = 100, w = 8, d = 10, n = 64, segs = 12) {
  const S = new Solid();
  S.set(1, 0, 0.1); S.sweep(arc(R, 0, TAU, n), w, d);
  S.set(1, 1); S.sweep(arc(R - w / 2 - 0.2, 0, TAU, n), 0.6, d * 0.35);
  for (let i = 0; i < segs; i++) { const a = i / segs * TAU; S.at(Math.cos(a) * R, Math.sin(a) * R, 0, 0, s => { s.set(1, 0, i / segs); s.box(0, -w * 0.8, 0, w * 1.6, w * 1.6, d * 1.5, ''); s.set(1, 0.8); s.box(0, -w * 0.15, 0, w * 1.7, w * 0.3, d * 1.55, 'bt'); }, 0, a); }
  return done(S);
}

// ------------------------------------------------------------------ paradise
// A clock tower and jumbled faculty around the board where codes are posted. 200 tall.
export function campusTower() {
  const S = new Solid(), r = rng(5);
  S.set(1, 0, 0.1); S.taper(0, 0, 0, 150, 110, 140, 100, 12, { ao0: 0.4 });
  S.set(1, 0, 0.2); S.taper(0, 12, -10, 44, 44, 36, 36, 120, { c: 4, ao0: 0.5 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) { S.set(1, 0, r()); S.taper(a * 22, 12, -10 + b * 22, 10, 10, 6, 6, 135, { ox: -a * 3, oz: -b * 3, ao0: 0.5 }); S.prism(a * 19, 147, -10 + b * 19, 4, 0, 22, 4); }
  S.set(1, 0, 0.3); S.box(0, 132, -10, 44, 30, 44, '');
  S.at(0, 147, -10, 0, c => around(c, 4, s => { s.set(1, 1); s.at(0, 0, 22.5, 0, q => { q.sweep(arc(11, 0, TAU, 24), 1.5, 1); q.box(0, 0, 0, 1.2, 8, 1, ''); q.box(3, -0.6, 0, 6, 1.2, 1, ''); }); }));
  S.set(1, 0.5); for (let i = 0; i < 5; i++) S.box(-12 + i * 6, 30, 12 - 1.5, 2, 80, 3, 'bt');
  S.set(1, 0, 0.4); S.prism(0, 162, -10, 28, 0, 70, 4, Math.PI / 4);
  // halls crowding the foot
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = Math.cos(a) * 55, z = Math.sin(a) * 38, h = r.range(20, 55), w = r.range(18, 30);
    S.at(x, 12, z, r.range(-0.4, 0.4), s => { s.set(1, 0, r()); s.box(0, 0, 0, w, h, w * 0.7, 'b', 0.5, 1); s.set(1, 0, r()); s.taper(0, h, 0, w + 2, w * 0.7 + 2, w, 1, h * 0.4); s.set(1, 0.6); s.box(0, h * 0.4, 0, w * 0.7, 3, w * 0.7 + 0.4, 'bt'); }); }
  return done(S);
}
// A solid bell inside its rings. 100 across, centred in xy.
export function bellCore() {
  const S = new Solid();
  const prof = [[24, -20], [25, -17], [21, -13], [17, -4], [15.5, 8], [14, 17], [10, 23], [4, 26], [0.01, 26.5]];
  S.set(1, 0.15, 0.3); S.lathe(prof, 32); S.set(0.5, 0); S.lathe([[0.01, 10], [12, 8], [15, -6], [23, -20]], 24);
  S.set(1, 1); S.lathe([[25.3, -18.5], [25.3, -17.5]], 32); S.lathe([[16.4, 3], [16.2, 4.5]], 32); S.ball(0, -24, 0, 5, 12, 8);
  S.set(1, 0.2); S.sweep(arc(6, 0, Math.PI, 12, 0, 26), 2.5, 4);
  return done(S);
}
export function bellRing() {
  const S = new Solid(); S.set(1, 1); S.sweep(arc(48, 0, TAU, 72), 1.6, 2); S.set(1, 0.5); S.sweep(arc(43, 0, TAU, 72), 0.6, 1);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; S.at(Math.cos(a) * 54, Math.sin(a) * 54, 0, 0, s => { s.set(1, 1); s.box(0, -1.8, 0, 3.6, 3.6, 2, ''); }, 0, a + Math.PI / 4); }
  return done(S);
}

// ------------------------------------------------------------------ berne
// A Swiss vault tower: precise stacked frames around a lit core. 60 wide, 220 tall.
export function vaultTower(seed = 0) {
  const r = rng(seed + 60), S = new Solid(); let y = 0;
  S.set(1, 0, 0.1); S.taper(0, 0, 0, 80, 80, 70, 70, 16, { c: 6, ao0: 0.4 }); y = 16;
  S.set(1, 0.35, 0.5); S.box(0, 16, 0, 16, 190, 16, 'bt');
  for (let i = 0; i < 7; i++) {
    const w = 56 - i * 5, h = 22 + (i % 2) * 6, t = 4;
    S.at(0, y, 0, (i % 2) * Math.PI / 4 * (seed % 2 ? 1 : 0.5), s => {
      s.set(1, 0, r()); s.box(0, 0, 0, w, t, w, ''); s.box(0, h - t, 0, w, t, w, '');
      for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(a * (w / 2 - t / 2), t, b * (w / 2 - t / 2), t, h - 2 * t, t, 'bt');
      for (let j = 1; j < 5; j++) for (const b of [-1, 1]) { s.box((j / 5 - 0.5) * w, t, b * (w / 2 - 1), 1, h - 2 * t, 1, 'bt'); s.box(b * (w / 2 - 1), t, (j / 5 - 0.5) * w, 1, h - 2 * t, 1, 'bt'); }
      s.set(1, 1); s.box(0, h, 0, w * 0.8, 0.6, w * 0.8, 'bt');
    });
    y += h + 3;
  }
  S.set(1, 0, 0.9); S.prism(0, y, 0, 14, 0, 50, 4, Math.PI / 4);
  return done(S);
}
// A precise, cheaper banking block for the ranks. 24 across.
export function bankBlock(seed) {
  const r = rng(seed + 150), S = new Solid(); let y = 0; const n = r.int(3, 5);
  for (let i = 0; i < n; i++) {
    const w = r.range(16, 26) * (1 - i * 0.1), h = r.range(10, 20);
    S.at(r.range(-2, 2), y, r.range(-2, 2), (i % 2) * (seed % 2) * Math.PI / 4, s => {
      s.set(1, 0, r()); s.box(0, 0, 0, w, 2, w, ''); s.box(0, h - 2, 0, w, 2, w, '');
      for (const a of [-1, 1]) s.box(a * (w / 2 - 1.5), 2, 0, 3, h - 4, w, 'bt');
      s.set(0.9, 0.3, r()); s.box(0, 3.5, 0, w * 0.5, h - 7, w * 0.5, 'bt');
      s.set(1, 0, r()); for (let j = -1; j <= 1; j++) for (const b of [-1, 1]) s.box(j * w * 0.2, 2, b * (w / 2 - 0.5), 0.6, h - 4, 0.6, 'bt');
    });
    y += h;
  }
  return done(S);
}
// Four needles that cradle Wintermute's cube from below. 300 tall, centred on the axis.
export function cradle() {
  const S = new Solid();
  around(S, 4, (s, i) => { s.set(1, 0, i / 4); s.taper(0, 0, 150, 50, 60, 8, 10, 300, { c: 4, oz: -70, ao0: 0.4 }); s.set(1, 1); s.taper(0, 30, 122, 2, 2, 1, 2, 240, { oz: -40 }); }, Math.PI / 4);
  S.set(1, 0, 0.5); S.prism(0, 0, 0, 190, 170, 14, 8, Math.PI / 8, true, 0.5, 1);
  return done(S);
}

// ------------------------------------------------------------------ sikkim
// The steel combine: a great sphere held in a gantry, with stacks and satellite spheres. 200 across.
export function combineFrame() {
  const S = new Solid();
  S.set(1, 0, 0.1); S.prism(0, 0, 0, 100, 92, 12, 12, 0, true, 0.4, 1);
  around(S, 6, (s, i) => { s.set(1, 0, i / 6); s.taper(0, 12, 70, 14, 18, 8, 10, 90, { oz: -22, ao0: 0.5 }); s.set(1, 0.8); s.box(0, 100, 48, 9, 1.5, 11, ''); });
  S.set(1, 0, 0.3); S.lathe([[62, 100], [66, 102], [66, 108], [62, 110]], 36); S.set(1, 1); S.lathe([[66.3, 104.5], [66.3, 105.5]], 36);
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5, x = Math.cos(a) * 85, z = Math.sin(a) * 85, h = 150 + i * 30;
    S.set(1, 0, i * 0.3); S.prism(x, 0, z, 9, 5, h, 10, 0, true, 0.4, 1); S.set(1, 1); S.prism(x, h - 12, z, 5.6, 5.6, 3, 10, 0, false);
    S.set(1, 0, 0.6); S.tube([[x, h * 0.6, z, 3], [x * 0.8, h * 0.62, z * 0.8, 3], [x * 0.55, 120, z * 0.55, 3]], 6); }
  return done(S);
}
// Spheres of the combine, drawn in their own material.
export function combineSpheres() {
  const S = new Solid(); S.set(1, 0, 0.1); S.ball(0, 125, 0, 55, 32, 20);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.5, q = 16 + (i % 3) * 5; S.set(1, 0, i / 6); S.ball(Math.cos(a) * 95, 40 + (i % 2) * 50 + q, Math.sin(a) * 95, q, 18, 12); }
  return done(S);
}
export function molecule(seed, n = 6) {
  const r = rng(seed + 600), S = new Solid(), P = [[0, 16, 0, 10]], L = [];
  for (let i = 0; i < n; i++) { const q = P[r.int(0, P.length - 1)], rad = r.range(4, 7), a = r() * TAU, e = r.range(-0.1, 1.1), d = q[3] + rad + r.range(1, 5);
    const p = [q[0] + Math.cos(a) * Math.cos(e) * d, Math.max(rad + 2, q[1] + Math.sin(e) * d), q[2] + Math.cos(e) * Math.sin(a) * d, rad]; P.push(p); L.push([q, p]); }
  for (const p of P) { S.set(1, 0, r()); S.ball(p[0], p[1], p[2], p[3], 14, 9); }
  for (const [a, b] of L) { S.set(0.8, 0.5, r()); S.tube([[a[0], a[1], a[2], 0.8], [b[0], b[1], b[2], 0.8]], 5); }
  S.set(1, 0.1); S.prism(0, 0, 0, 7, 3, 8, 8, 0, false, 0.5, 1);
  return done(S);
}
// A monumental ladder of holdings: two rails and broad rungs, each a company. 240 tall, leaning back.
export function greatLadder() {
  const S = new Solid();
  for (const s of [-1, 1]) { S.set(1, 0, 0.2); S.taper(s * 40, 0, 0, 14, 20, 8, 12, 260, { c: 2, ox: -s * 16, ao0: 0.4 }); S.set(1, 1); S.taper(s * 32.5, 10, 0, 1, 4, 1, 3, 240, { ox: -s * 12.5 }); }
  for (let i = 0; i < 8; i++) { const y = 24 + i * 30, w = 76 - i * 3.7; S.set(1, 0, i / 8); S.box(0, y, 0, w, 5, 14, ''); S.set(1, 0.9); S.box(0, y + 2, 7.2, w * 0.8, 1, 0.5, 'bt');
    S.set(1, 0.25, i / 8); S.box((i % 2 ? 1 : -1) * w * 0.18, y + 5, 0, 14, 10 + (i % 3) * 3, 10, 'b'); }
  return done(S);
}

// ------------------------------------------------------------------ freeside
// A section of the spindle: a broad ring lined with terraces on its inner face. Radius 120, in xy.
export function spindleRing(R = 120) {
  const S = new Solid(), r = rng(3);
  S.set(1, 0, 0.1); S.sweep(arc(R, 0, TAU, 72), 10, 40);
  for (const z of [-20, 20]) S.at(0, 0, z, 0, s => { s.set(1, 1); s.sweep(arc(R - 5, 0, TAU, 72), 1, 1); s.set(1, 0, 0.4); s.sweep(arc(R + 7, 0, TAU, 72), 4, 5); });
  for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, h = r.range(4, 16); S.at(Math.cos(a) * (R - 5), Math.sin(a) * (R - 5), 0, 0, s => { s.set(1, r() < 0.2 ? 0.5 : 0, r()); s.box(0, 0, r.range(-12, 12), r.range(6, 12), h, r.range(6, 12), 'b', 0.5, 1); }, 0, a + Math.PI / 2); }
  return done(S);
}
// A resort tower of smooth twisting floors. 30 wide, 110 tall.
export function resort(seed) {
  const r = rng(seed + 300), S = new Solid(), n = 14, tw = r.range(0.6, 1.4), H = r.range(80, 120);
  const ring = (t, k = 1) => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU + t * tw, w = (15 - t * 7) * k * (1 + 0.1 * Math.sin(t * 8)); return [Math.sin(a) * w, t * H, Math.cos(a) * w * 0.7]; });
  S.set(1, 0, r()); S.loft(Array.from({ length: n + 1 }, (_, i) => ring(i / n)), { smooth: true, ao0: 0.5 });
  for (let i = 2; i < n; i += 3) { S.set(1, 0.7, r()); S.loft([ring(i / n, 1.03), ring(i / n + 0.008, 1.03)], { cap: false }); }
  S.set(1, 0, r()); S.prism(0, H, 0, 6, 0, 22, 6);
  return done(S);
}

// ------------------------------------------------------------------ ta
// The gate of black ice: two vast blades leaning together over a slit of light. 400 tall.
export function blackGate() {
  const S = new Solid();
  for (const s of [-1, 1]) {
    S.set(1, 0, 0.2); S.taper(s * 90, 0, 0, 120, 90, 30, 40, 400, { c: 8, ox: -s * 55, ao0: 0.4 });
    S.set(1, 0, 0.5); S.taper(s * 190, 0, 20, 70, 70, 16, 30, 240, { c: 5, ox: -s * 30, ao0: 0.4 });
    S.set(1, 0, 0.7); S.taper(s * 260, 0, 40, 40, 50, 10, 20, 130, { ox: -s * 15, ao0: 0.4 });
    S.set(1, 1); S.taper(s * 31, 20, 0, 2, 30, 2, 14, 340, { ox: -s * 9 });
    for (let i = 0; i < 6; i++) { S.set(1, 0, i / 6); S.box(s * (80 - i * 8), 50 + i * 50, 44 - i * 3.5, 50 - i * 5, 6, 8, ''); }
  }
  S.set(1, 0, 0.9); S.box(0, 300, 0, 80, 24, 40, ''); S.set(1, 1); S.box(0, 298, 0, 50, 2, 20, 't');
  return done(S);
}
// An inverted pyramid hanging point down, as a tribunal over the ice. 200 wide, tip at y=0.
export function tribunal() {
  const S = new Solid();
  S.set(1, 0, 0.3); S.prism(0, 0, 0, 0, 130, 150, 4, Math.PI / 4, true);
  S.set(1, 0, 0.6); S.prism(0, 150, 0, 130, 120, 14, 4, Math.PI / 4);
  for (let i = 1; i < 5; i++) { const t = i / 5; S.set(1, 0.9); S.prism(0, 150 * t, 0, 130 * t + 0.8, 130 * t + 2.5, 2, 4, Math.PI / 4, false); }
  S.set(1, 1.4); S.prism(0, -30, 0, 0, 8, 14, 4); S.prism(0, -16, 0, 8, 0, 10, 4);
  return done(S);
}
// A black blade. 20 x 140 x 14.
export function blade(seed) {
  const r = rng(seed + 90), S = new Solid(), w = r.range(16, 26), h = r.range(90, 150), d = r.range(10, 18);
  S.set(1, 0, r()); S.taper(0, 0, 0, w, d, w * 0.8, d * 0.8, h * 0.75, { c: 2, ao0: 0.4, cap: false });
  S.taper(0, h * 0.75, 0, w * 0.8, d * 0.8, 1, d * 0.5, h * 0.25, { c: 0.4, ox: w * 0.3 });
  S.set(1, 1); S.taper(-w * 0.15, h * 0.1, 0, 0.5, d * 1.0, 0.5, d * 0.86, h * 0.55);
  S.set(1, 0, r()); S.taper(-w * 0.65, 0, 2, 5, d * 1.2, 3, d * 0.8, h * r.range(0.3, 0.55), { ao0: 0.4 });
  return done(S);
}
// The core of Tessier-Ashpool: a deep green rectangle in a black housing. 320 x 120, centred.
export function coreSlab() {
  const S = new Solid(), r = rng(11);
  S.set(1, 0.35, 0.1); S.box(0, -60, 0, 320, 120, 60, '');
  for (let i = 0; i < 20; i++) for (let j = 0; j < 6; j++) { const d = r.range(2, 14); S.set(1, r.range(0.1, 0.7), r()); S.box(-152 + i * 16, -58 + j * 19.5, 30 + d / 2, 14, 17.5, d, ''); }
  return done(S);
}
export function coreHousing() {
  const S = new Solid(); S.set(1, 0, 0.4);
  for (const s of [-1, 1]) { S.box(0, s > 0 ? 60 : -84, 0, 380, 24, 90, ''); S.box(s * 175, -84, 0, 30, 168, 90, ''); S.taper(s * 175, 84, 0, 30, 80, 6, 30, 90); S.taper(s * 175, -174, 0, 6, 30, 30, 80, 90); }
  return done(S);
}

// ------------------------------------------------------------------ kuang
// A delicate grown arch: several strands braided over the corridor. Spans x, W wide, H tall.
export function grownArch(seed, W = 110, H = 80, strands = 4, n = 28) {
  const r = rng(seed + 3), S = new Solid();
  for (let k = 0; k < strands; k++) {
    const ph = k / strands * TAU, sp = r.range(0.96, 1.08), path = [];
    for (let i = 0; i <= n; i++) { const t = i / n, a = Math.PI * t, e = Math.sin(a), b = ph + t * 9, o = 2 + (1 - e) * 5;
      path.push([-Math.cos(a) * W / 2 * sp + Math.cos(b) * o * Math.cos(a), Math.pow(e, 0.75) * H * sp - Math.cos(b) * o * e - 4, Math.sin(b) * o + (k - strands / 2) * 1.5, 0.7 + (1 - e) * 2.2 + (k ? 0 : 0.8)]); }
    S.set(1, k === 1 ? 0.35 : 0, r()); S.tube(path, 6);
  }
  return done(S);
}
// The body of the virus towering ahead: a many-petalled bloom opening toward the viewer. Radius 200, centred, facing +z.
export function bloom(petals = 9, R = 200, open = 1) {
  const S = new Solid();
  for (let i = 0; i < petals; i++) {
    const a = i / petals * TAU, rings = [];
    for (let j = 0; j <= 10; j++) { const t = j / 10, rad = 20 + t * R, z = -60 + Math.sin(t * 2.2) * 90 * open, w = Math.sin(Math.PI * Math.min(0.98, t * 0.95 + 0.04)) * R * 0.28 + 1, th = 4 * (1 - t) + 0.5;
      const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [c * rad - s * u, s * rad + c * u, z + v];
      rings.push([P(-w, 0), P(0, th), P(w, 0), P(0, -th)]); }
    S.set(1, 0.1, i / petals); S.loft(rings, { cap: false, smooth: true });
  }
  return done(S);
}
// A curling tendril. 60 tall.
export function tendril(seed) {
  const r = rng(seed + 40), S = new Solid();
  for (let k = 0; k < 3; k++) { const path = [], a0 = r() * TAU, H = r.range(35, 70), bend = r.range(10, 25);
    for (let i = 0; i <= 12; i++) { const t = i / 12, a = a0 + t * 2.5; path.push([Math.cos(a) * bend * t * t + Math.cos(a0) * 3, t * H, Math.sin(a) * bend * t * t + Math.sin(a0) * 3, 3 * (1 - t) + 0.1]); }
    S.set(1, k ? 0 : 0.3, r()); S.tube(path, 5); }
  return done(S);
}

// ------------------------------------------------------------------ core
// The crown of the RCA replicas: one colossal deco tower over the lock. 80 wide, 420 tall.
export function decoCrown() {
  const S = new Solid();
  const tiers = [[110, 0, 60, 60], [90, 60, 180, 46], [74, 180, 270, 38], [58, 270, 330, 32], [42, 330, 370, 26], [28, 370, 395, 20]];
  tiers.forEach(([w, y0, y1, d], i) => {
    S.set(1, 0, i * 0.13); S.box(0, y0, 0, w, y1 - y0, d, 'b', 0.6, 1);
    S.set(1, 1); S.box(0, y1 - 1.5, 0, w + 1, 1.5, d + 1, 'bt');
    const n = Math.floor(w / 8); S.set(1, 0.08, 0.5);
    for (let j = 0; j <= n; j++) { const x = (j / n - 0.5) * w; S.box(x, y0, d / 2 + 0.8, 2.2, y1 - y0 + (j % 2 ? 6 : 2), 2.2, 'b', 0.7, 1); }
    if (i < 4) for (const s of [-1, 1]) { S.set(1, 0, 0.7); S.box(s * (w / 2 + 7), y0, 0, 14, (y1 - y0) * 0.6, d * 0.7, 'b', 0.6, 1); S.set(1, 0.8); S.box(s * (w / 2 + 7), y0 + (y1 - y0) * 0.6, 0, 14.5, 1.2, d * 0.72); }
  });
  S.set(1, 0.2); S.prism(0, 395, 0, 14, 6, 25, 8); S.prism(0, 420, 0, 6, 0, 80, 8);
  S.set(1, 1.1); S.at(0, 405, 0, 0, s => { for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; s.at(0, 0, 0, 0, q => q.prism(0, 10, 0, 1.6, 0, i % 2 ? 30 : 50, 4), 0, a - Math.PI / 2); } });
  return done(S);
}
// A lighter deco replica for the avenue. 30 wide, 150 tall.
export function decoTower() {
  const S = new Solid();
  const tiers = [[30, 0, 22, 16], [26, 22, 60, 13], [22, 60, 88, 11], [18, 88, 104, 9.5], [13, 104, 114, 8], [9, 114, 120, 6.5]];
  tiers.forEach(([w, y0, y1, d], i) => {
    S.set(1, 0, i * 0.13); S.box(0, y0, 0, w, y1 - y0, d, 'b', 0.6, 1);
    S.set(1, 0.9); S.box(0, y1 - 0.5, 0, w + 0.4, 0.5, d + 0.4, 'bt');
    const n = Math.floor(w / 4.4); S.set(1, 0.05, 0.5);
    for (let j = 0; j <= n; j++) for (const s of [-1, 1]) S.box((j / n - 0.5) * w, y0, s * (d / 2 + 0.3), 1, y1 - y0 + (j % 2 ? 2 : 0.5), 1, 'b', 0.7, 1);
    if (i < 3) for (const s of [-1, 1]) { S.set(1, 0, 0.7); S.box(s * (w / 2 + 2), y0, 0, 4, (y1 - y0) * 0.55, d * 0.7, 'b', 0.6, 1); }
  });
  S.set(1, 0.2); S.prism(0, 120, 0, 5, 2.5, 8, 6); S.prism(0, 128, 0, 2.5, 0, 26, 6);
  S.set(1, 1.1); S.at(0, 124, 0, 0, s => { for (let i = 1; i < 8; i++) s.at(0, 0, 0, 0, q => q.prism(0, 3, 0, 0.6, 0, i % 2 ? 9 : 14, 3), 0, i / 8 * Math.PI - Math.PI / 2); });
  return done(S);
}

// ------------------------------------------------------------------ shadow
// A sheaf of hair-fine spines in one geometry. 40 tall.
export function sheaf(seed, n = 14) {
  const r = rng(seed + 70), S = new Solid();
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = r() * 8, h = r.range(12, 44) * (1 - d / 14);
    S.at(Math.cos(a) * d, 0, Math.sin(a) * d, -a + Math.PI / 2, s => s.at(0, 0, 0, 0, q => { q.set(1, 0, r()); q.prism(0, 0, 0, 0.7, 0.35, h * 0.65, 3, 0, false, 0.5, 1); q.set(1, 0.6); q.prism(0, h * 0.65, 0, 0.35, 0, h * 0.35, 3); }, d * 0.04)); }
  return done(S);
}
// A fractal tree of glass, the exponential growth made monumental. About 200 tall.
export function fractal(seed, depth = 5, L = 60) {
  const r = rng(seed + 400), S = new Solid();
  const br = (s, len, w, k) => { s.set(1, k === 0 ? 0.7 : k === 1 ? 0.15 : 0, r()); s.prism(0, 0, 0, w, k ? w * 0.65 : 0, len, k > 2 ? 6 : 3, 0, false, 0.6, 1);
    if (k) for (let i = 0; i < (k === depth ? 3 : 2); i++) s.at(0, len * 0.95, 0, i * (k === depth ? 2.1 : Math.PI) + r() * 0.8, q => q.at(0, 0, 0, 0, z => br(z, len * 0.72, w * 0.66, k - 1), r.range(0.35, 0.6))); };
  br(S, L, L * 0.09, depth); return done(S);
}

// A calmer goal: two tall pylons and a suspended lens. Opening 70 wide.
export function terminus() {
  const S = new Solid();
  for (const s of [-1, 1]) { S.set(1, 0, 0.2); S.taper(s * 55, 0, 0, 30, 30, 12, 16, 170, { c: 3, ox: -s * 10, ao0: 0.4 }); S.set(1, 0, 0.5); S.taper(s * 85, 0, 0, 20, 22, 8, 10, 90, { ox: -s * 6, ao0: 0.4 });
    S.set(1, 1); S.taper(s * 40.5, 10, 0, 1, 10, 1, 6, 140, { ox: -s * 1.5 }); }
  S.set(1, 0, 0.8); S.taper(0, 0, 0, 200, 50, 190, 44, 8, { ao0: 0.5 });
  return done(S);
}
