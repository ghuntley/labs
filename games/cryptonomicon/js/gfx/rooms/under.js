// Underground and below decks: the gold vault, mine workings, the Crypt and ships' holds.
import { M, F, P, G, PI, H, cloth, lathe, ball, ring, cylz, tube, cable, grid, iron, black, cream, fine, seg } from './kit.js';
import { rib } from './hull.js';
import { niche } from './arch.js';
import { walls } from './fitout.js';
import { put, on, piece, some } from './set.js';
import { pic, lay } from './art.js';
import * as A from './pictures.js';
import * as Fu from './furniture.js';
import * as Mc from './machines.js';
import * as Gd from './hoard.js';

const nb = { bevel: 0 }, both = f => { f(-1); f(1); };
const F0 = { force: true }, loose = { force: true, solid: false };
const WORN = { grime: 0.15, macro: 0.2, age: 0.8, wear: 0.7 };
const sign = (b, n, w, x, y, z, ry = 0, o = {}) => A.screenbox(b, n, w, 0, x, y, z, ry, { mode: 'lit', k: 1, d: 0.05, ...o });
const rust = () => ['rust', { color: 0xa89890, desat: 0.4, alb: 0.1 }];

// ---- shared works
export function rails(b, x, z0, z1) {
  const t = Mc.timber(), st = Mc.plating(), L = z1 - z0, c = (z0 + z1) / 2;
  for (let z = z0 + 0.3; z < z1; z += fine() ? 0.7 : 1.2) b.box(t, 1.6, 0.09, 0.2, x, 0, z, { bevel: 0, ry: Math.sin(z * 7) * 0.03, k: 0.8 + 0.2 * Math.sin(z * 3) });
  both(s => { b.box(st, 0.12, 0.02, L, x + s * 0.5, 0.09, c, nb); b.box(st, 0.03, 0.08, L, x + s * 0.5, 0.1, c, nb); b.box(M.steel, 0.06, 0.04, L, x + s * 0.5, 0.17, c, nb); });
}
export function minecart(S, b) {
  const m = rust(), d = Mc.plating();
  b.box(d, 0.9, 0.15, 1.7, 0, 0.35, 0);
  for (const z of [-0.5, 0.5]) { cylz(b, iron(), 0.04, 1.1, 0, 0.4, z, { ax: 'x', n: 6 }); both(s => cylz(b, iron(), 0.2, 0.08, s * 0.5, 0.4, z, { ax: 'x', n: 14 })); }
  // flared tub
  const tub = [[-0.4, 0.5], [0.4, 0.5], [0.65, 1.3], [-0.65, 1.3]];
  both(s => b.prism(m, tub, 0.05, 0, 0, s * 0.8));
  both(s => b.box(m, 0.05, 0.84, 1.6, s * 0.4, 0.5, 0, { rz: -s * 0.3 }));
  both(s => { b.box(d, 0.08, 0.06, 1.7, s * 0.65, 1.28, 0, nb); b.box(d, 1.36, 0.06, 0.08, 0, 1.28, s * 0.82, nb); for (const z of [-0.4, 0.4]) b.box(d, 0.07, 0.84, 0.08, s * 0.41, 0.5, z, { rz: -s * 0.3, bevel: 0 }); b.box(d, 0.2, 0.15, 0.2, 0, 0.35, s * 0.92, nb); });
  b.box(d, 0.8, 0.05, 1.6, 0, 0.5, 0, nb);
  if (S.name === 'vault') { const I = new Gd.Ingots(); Gd.stack(I, S.rr, 0, 1.0, 0, 1.0, 1.4, 4, 1.5, 0, 0.4); I.emit(b); b.box(d, 1.1, 0.4, 1.5, 0, 0.6, 0, nb); }
  else { b.box('rubble', 1.15, 0.5, 1.55, 0, 0.7, 0); if (fine()) for (let i = 0; i < 6; i++) b.raw('rock', S.rr.range(-0.35, 0.35), 1.15, S.rr.range(-0.6, 0.6), i, 0.25); }
}
export function drill(S, b) {
  const m = Fu.enamel(0x8a7a40, 0.14);
  b.cyl(Mc.plating(), 0.08, 3, 0.2, 0, 0, { n: 10 }); b.box(Mc.plating(), 0.4, 0.1, 0.4, 0.2, 0, 0);
  b.rod(Mc.plating(), [0.2, 1.1, 0], [0.8, 1.1, 0], 0.06, { n: 8 });
  b.box(m, 0.16, 0.12, 2.4, 0.8, 1.1, -0.2); cylz(b, m, 0.14, 0.8, 0.8, 1.35, 0.5, { n: 12 }); cylz(b, M.steel, 0.025, 1.6, 0.8, 1.35, -0.7, { n: 6 });
  tube(b, black(), [[0.8, 1.3, 0.9], [0.9, 0.6, 1.3], [1.2, 0.04, 1.8], [2, 0.04, 2.5]], 0.03, { n: 12 });
  return [1.2, 1.5, 2.6];
}
function festoon(b, a, c, n, col = 0xffb060, sag = 0.4) {
  cable(b, a, c, sag, 0.012);
  if (fine()) for (let i = 1; i < n; i++) { const t = i / n; ball(b, G(col, 3), 0.05, a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * PI) * sag - 0.08, a[2] + (c[2] - a[2]) * t, { n: 6 }); }
}
function worklight(S, x, z, ry, col = 0xffe0b0, power = 0) {
  S.b.at(x, 0, z, ry, b => {
    for (let i = 0; i < 3; i++) { const a = i * 2.09; b.rod(iron(), [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], [0, 0.9, 0], 0.02); }
    b.rod(iron(), [0, 0.8, 0], [0, 2.4, 0], 0.025); b.box(iron(), 0.8, 0.04, 0.04, 0, 2.4, 0, nb);
    both(s => { b.push(s * 0.25, 2.6, 0, 0, 0.3); b.box(Fu.enamel(0xb09030, 0.2), 0.36, 0.28, 0.14, 0, -0.14, 0); b.box(G(col, 3), 0.3, 0.22, 0.02, 0, -0.11, 0.075, nb); b.pop(); });
  });
  if (power) S.lamp(x + Math.sin(ry) * 1.5, 2.8, z + Math.cos(ry) * 1.5, col, power, 12);
}
// Rough rock lining the end of a cavern.
function rockEnd(S, mat, w, h, z, face, amp = 1.5) {
  const n = seg(28, 10), f = (u, v) => { const x = (u - 0.5) * w * face, y = v * h - 0.5; return [x, y, z + face * (S.n.fbm(x * 0.18 + 7, y * 0.22, 3) - 0.3) * amp * 2]; };
  grid(S.b, mat, f, n, n >> 1, { su: w, sv: h, relief: 1, occ: (u, v) => 0.55 + 0.6 * S.n.fbm((u - 0.5) * w * 0.18 + 7, v * h * 0.22, 3) });
}

// ------------------------------------------------------------------ Golgotha
export function vault(S) {
  const b = S.b, r = S.rr, W = 11, L = 16, y0 = 3, rise = 8, flood = S.v.kind === 'flood', glory = S.place === 'glory';
  const conc = F('bunker', { color: 0xc8bca8, alb: 0.17, ...WORN }), t = Mc.timber();
  const roof = x => y0 + rise * Math.sqrt(Math.max(0, 1 - (x / W) ** 2));
  for (let z = -L + 2; z < L; z += 4) rib(b, conc, z, W, y0, rise, 0.7, 0.8);
  for (const x of [-6, -3, 3, 6]) b.box(conc, 0.5, 0.6, L * 2, x, roof(x) - 0.5, 0, { rz: -Math.asin(x / W) * 0.8 });
  both(s => b.box(conc, 0.5, 0.5, L * 2, s * (W - 0.2), y0 - 0.25, 0));
  // vent shafts
  for (const [x, z] of [[0.5, -3], [-4, -8]]) { b.cyl(black(), 1.0, 0.1, x, roof(x) - 0.75, z, { n: 16 }); ring(b, Mc.plating(), 1.05, 0.12, x, roof(x) - 0.75, z, { flat: true }); b.cyl(G(0xffe0a0, 0.5), 0.8, 0.02, x, roof(x) - 0.77, z, { n: 16 }); }
  // end walls: the plugged drift and the haulage gallery
  for (const e of [-1, 1]) b.at(0, 0, e * (L - 0.2), e < 0 ? 0 : PI, () => {
    niche(b, e < 0 ? F('shuttered', { color: 0x8a8478, alb: 0.1, ...WORN }) : P(0x050505, 1), conc, 0, 0, 5, 5.5, 'round', { t: 0.7, rise: 2.5 });
    if (e < 0) {
      cylz(b, Mc.plating(), 1.3, 0.3, 0, 2.6, 0.15, { n: seg(28, 12) }); ring(b, iron(), 1.3, 0.1, 0, 2.6, 0.3);
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; cylz(b, iron(), 0.08, 0.2, Math.cos(a) * 1.1, 2.6 + Math.sin(a) * 1.1, 0.35, { n: 6 }); }
      Mc.wheel(b, 0.5, 0, 2.6, 0.6, P(0x6a1e18, 0.5, 0.3), 6);
      both(s => { Mc.pipe(b, rust(), [s * 1.2, 2.6, 0.3], [s * 7, 2.6, 0.3], 0.25, 2); Mc.pipe(b, rust(), [s * 7, 2.6, 0.3], [s * 7, 9, 0.3], 0.25, 2); });
    } else { for (const s of [-1, 1]) b.box(t, 0.4, 3.2, 0.4, s * 2.2, 0, 0.3); if (Fu.scans()) Fu.scan(b, 'r_gate', 0, 0, 0.2, 0, 1.3); }
    // gallery
    b.box(t, 16, 0.2, 1.6, 0, 6.2, 0.8);
    for (let x = -8; x <= 8; x += 2) { b.box(t, 0.15, 1.1, 0.15, x, 6.4, 1.55, nb); if (Math.abs(x) > 3) b.rod(t, [x, 4.6, 0.1], [x, 6.2, 1.5], 0.1, { n: 4 }); }
    for (const y of [6.9, 7.4]) b.box(t, 16, 0.1, 0.08, 0, y, 1.55, nb);
    if (e < 0) for (let i = 0; i < 5; i++) Mc.crate(b, 1.2, 1, 1, -6 + i * 2.7 + r(), 6.4, 0.7, r.range(-0.2, 0.2));
    both(s => b.rod(t, [s * 8.6, 0, 1.4], [s * 8.6, 6.4, 1.4], 0.06));
  });
  // ladder up to the gallery
  b.at(-9.2, 0, -L + 1.2, 0.3, () => { both(s => b.box(t, 0.08, 7.4, 0.08, s * 0.3, 0, 0, nb)); for (let y = 0.4; y < 7.2; y += 0.4) b.box(t, 0.6, 0.05, 0.05, 0, y, 0, nb); });

  // dais under the statue
  const st = F('ashlar', { alb: 0.16, desat: 0.4, ...WORN });
  b.box(st, 4.4, 0.3, 4.4, 0, 0, -3); b.box(st, 3.7, 0.3, 3.7, 0, 0.3, -3); b.box(st, 3.0, 0.5, 3.0, 0, 0.6, -3); b.box(st, 3.2, 0.12, 3.2, 0, 1.08, -3);
  for (let i = 0; i < 4; i++) b.at(0, 0, -3, i * H, () => { for (let j = -1; j <= 1; j++) { b.box(M.darkmarble, 0.7, 0.32, 0.03, j * 0.95, 0.69, 1.505, nb); if (fine()) b.box(Gd.gold(), 0.5, 0.04, 0.04, j * 0.95, 0.83, 1.52, nb); } });
  lathe(b, Gd.gold(), [[1.3, 0], [1.35, 0.1], [1.15, 0.25], [1.25, 0.4], [1.1, 0.45], [0, 0.45]], 0, 1.2, -3, { n: seg(32, 12) });
  if (fine()) for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2; b.push(Math.sin(a) * 1.27, 1.42, -3 + Math.cos(a) * 1.27, a, 0.45); ball(b, Gd.gold(), 0.13, 0, 0, 0, { sy: 1.5, sz: 0.45, n: 10 }); b.pop(); }
  S.solid(0, -3, 4.2, 4.2, 0, true);
  for (const [x, z] of [[-1.9, -1.1], [1.9, -1.1], [-1.9, -4.9], [1.9, -4.9]]) { if (Fu.scans()) on(S, 'r_urn', x, 0.3, z, x, 4); Fu.candle(b, x * 0.9, 0.6, -3 + (z + 3) * 0.85, 0.3, 0.04); }

  // the hoard
  const I = new Gd.Ingots();
  both(s => {
    for (let z = -11; z <= 10.5; z += 1.45) {
      const x = s * 8.2, q = r();
      if (q < 0.62) { Gd.pallet(b, 1.2, 1.2, x, z); Gd.stack(I, r, x, 0.125, z, 1.15, 1.15, r.int(8, 16), 1.4, r.range(-0.05, 0.05), 0.4); }
      else if (q < 0.85) { Mc.crate(b, 1.2, 0.9, 1.2, x, 0, z, r.range(-0.1, 0.1)); if (r() < 0.6) Mc.crate(b, 1.0, 0.7, 0.9, x, 0.9, z, r.range(-0.3, 0.3)); else on(S, 'r_treasure', x, 0.9, z, -s * H, 1); }
      else { Gd.pallet(b, 1.2, 1.2, x, z); on(S, 'r_treasure', x, 0.125, z, -s * H + r.range(-0.2, 0.2), 1.2); on(S, 'r_goblets', x, 0.87, z, r() * 6, 1.6); }
      // taller reserves against the wall
      if (Math.abs(((z + 14) % 4) - 2) < 1.3) { const hh = r.range(0.8, 2.4); for (let y = 0; y < hh; y += 1) Mc.crate(b, 1.3, 1, 1.3, s * 9.8, y, z, r.range(-0.08, 0.08), { label: y < 1, k: r.range(0.55, 0.85) }); }
    }
  });
  const piles = [[0, -9, 2.6], [-5.5, -7, 1.8], [5.5, -8, 1.9], [-6, 2, 1.5], [6, 3, 1.6], [0, -12.5, 3], [-3, -11, 2], [3.5, -11, 2]];
  for (const [x, z, s] of piles) {
    b.raw('goldpile', x, 0, z, x, s);
    if (Fu.scans() && fine()) { const a = r() * 6, d = 1.35 * s; on(S, r.pick(['r_goblets', 'r_brasspot', 'r_lion']), x + Math.cos(a) * d, 0, z + Math.sin(a) * d, a, 1.5); }
  }
  // loose bars strayed across the floor
  for (let i = 0; i < Gd.density(60); i++) { const [x, z, s] = r.pick(piles), a = r() * 6.28, d = s * r.range(1.3, 2.0); I.add(x + Math.cos(a) * d, 0, z + Math.sin(a) * d, r() * 6, 0, 0, 1.5, r.range(0.75, 1)); }
  for (const [x, z] of [[-3.2, -6.2], [3.4, -5.6], [-6.5, -2.5], [6.6, -2]]) { Gd.pallet(b, 1.2, 1.2, x, z); Gd.stack(I, r, x, 0.125, z, 1.15, 1.15, r.int(7, 11), 1.4, 0, 0.5); S.solid(x, z, 1.2, 1.2, 0, true); }
  I.emit(b);
  for (const [x, z, a] of [[-2.8, -0.6, 0.5], [2.9, -0.8, -0.6], [-4.2, 4.5, 1]]) { b.put('goldcrate', x, 0, z, a, 1.5); S.solid(x, z, 0.8, 0.9, a, true); }
  put(S, 'r_treasure', 4.6, 5.4, -0.8, 1.2); put(S, 'r_treasure', -4.4, -4.2, 0.7, 1.2);

  // working lights strung between the ribs
  both(s => { for (let z = -14; z < 14; z += 4) festoon(b, [s * 9.5, 4.6, z], [s * 9.5, 4.6, z + 4], 5); for (let z = -14; z < 16; z += 8) { b.rod(iron(), [s * 10.3, 4.2, z], [s * 9.6, 4.4, z], 0.03); Mc.bulbCage(b, s * 9.6, 4.4, z, 0xffb060, 2); } });
  if (glory) for (let i = 0; i < some(26); i++) { // tagged wires from the roof
    const x = r.range(-7, 7), z = r.range(-12, 10), y = r.range(4.5, 7);
    tube(b, black(), [[x, roof(x), z], [x + 0.1, (roof(x) + y) / 2, z], [x, y, z + 0.1]], 0.015, { n: 5, m: 3 }); b.box(cream(), 0.12, 0.18, 0.01, x, y - 0.18, z + 0.1, { ry: r() * 3, bevel: 0 });
  }
  if (!flood) {
    rails(b, 3, -1, 15.8);
    for (const x of [2.3, 3.7]) b.box(t, 0.2, 0.6, 0.3, x, 0, -1); b.box(t, 1.8, 0.25, 0.25, 3, 0.5, -1);
    b.put('minecart', 3, 0, 0.6, 0); S.solid(3, 0.6, 1.3, 1.8);
    worklight(S, -7, 7, 2.4); worklight(S, 7, 8.5, -2.4);
  } else S.lamp(0, 3, -13, 0x80a0c0, 20, 14);
}

// ------------------------------------------------------------------ mine workings
export function tunnel(S) {
  const b = S.b, r = S.rr, t = Mc.timber(), L = 15;
  if (S.v.kind === 'burnt') {
    const conc = F('bunker', { color: 0x6a645e, alb: 0.08, ...WORN, grime: 0.3 }), char = F('timber', { alb: 0.03, desat: 0.8, grime: 0.2 });
    for (let z = -L + 2; z < L; z += 3) rib(b, conc, z, 3.5, 1.8, 2.4, 0.3, 0.4);
    Mc.pipe(b, Mc.plating(), [-1.5, 3.6, -L], [-1.5, 3.6, L], 0.12, 3); Mc.pipe(b, Mc.plating(), [-1.1, 3.8, -L], [-1.1, 3.8, L], 0.06, 0);
    for (let i = 0; i < 10; i++) {
      const s = i % 2 ? 1 : -1, z = -12 + i * 2.5;
      b.at(s * 2.7, 0, z, -s * H + r.range(-0.05, 0.05), () => {
        Mc.trestle(b, 2.0, 0.8, 0.79, char);
        for (const x of [-0.5, 0.5]) { b.raw('abacus', x, 0.79, 0, r.range(-0.1, 0.1), 1.2, { tint: 0x504840 }); b.box(P(0x1a1816, 1), 0.2, 0.01, 0.28, x + 0.1, 0.79, -0.25, { ry: r(), bevel: 0 }); }
      });
      S.solid(s * 2.7, z, 0.8, 2.0, 0, true);
      for (const d of [-0.5, 0.5]) b.at(s * 1.95, 0, z + d, s * H + r.range(-0.3, 0.3), () => { b.box(char, 0.4, 0.04, 0.4, 0, 0.43, 0, nb); for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(char, 0.04, v < 0 ? 0.9 : 0.43, 0.04, u * 0.18, 0, v * 0.18, nb); b.box(char, 0.4, 0.12, 0.03, 0, 0.75, -0.18, nb); });
    }
    for (let i = 0; i < some(8); i++) { const x = r.range(-1.5, 1.5), z = r.range(-13, 13); tube(b, black(), [[x, 4, z], [x + 0.1, 3.4, z], [x, 2.8 + r() * 0.4, z + 0.1]], 0.012, { n: 5 }); }
    b.at(0, 0, -L + 0.2, 0, () => { b.box(Mc.plating(), 1.8, 2.6, 0.2, 0, 0, 0.1); Mc.wheel(b, 0.3, 0, 1.3, 0.35, iron()); });
  } else {
    rails(b, 0, -L, L);
    for (let z = -L + 2; z < L; z += 4) {
      both(s => {
        b.box(t, 0.28, 3.1, 0.28, s * 2.95, 0, z, { rz: s * 0.08 });
        b.rod(t, [s * 2.75, 2.3, z], [s * 2.1, 3.0, z], 0.08, { n: 4 });
        if (fine()) for (let y = 0.4; y < 2.8; y += 0.6) if (r() < 0.7) b.box(t, 0.05, 0.22, 4, s * 3.12, y, z + 2, { bevel: 0, k: r.range(0.6, 1) });
      });
      b.box(t, 6.2, 0.32, 0.32, 0, 3.0, z);
      if (fine()) for (let x = -2.4; x <= 2.4; x += 0.8) if (r() < 0.75) b.box(t, 0.25, 0.05, 4, x, 3.32, z + 2, { bevel: 0, k: r.range(0.6, 1) });
    }
    // ventilation duct and air line
    Mc.pipe(b, Mc.chipped(), [-1.4, 2.72, -L], [-1.4, 2.72, L], 0.24, 4);
    Mc.pipe(b, Mc.plating(), [2.6, 0.5, -L], [2.6, 0.5, L], 0.05, 4);
    for (let z = -L + 2; z < L - 2; z += 4) cable(b, [1.5, 2.98, z], [1.5, 2.98, z + 4], 0.15, 0.015);
    for (let i = 0; i < some(16); i++) { const s = i % 2 ? 1 : -1; b.raw('rock', s * r.range(3.0, 3.6), -0.2, r.range(-14, 14), r() * 6, r.range(0.5, 1.1)); }
    for (const [x, z, n] of [[-2.6, -8, 'r_pick'], [-2.65, -7.6, 'r_spade'], [2.6, 6, 'r_pick'], [2.65, 11.5, 'r_spade']]) if (Fu.scans()) b.raw(n, x, 0, z, x > 0 ? -H : H, 1.1, { rx: -0.25 });
    put(S, 'r_bucket', -2.3, -3, 0, 1, loose); put(S, 'r_ladder', 2.6, -6, -H, 1.4, loose); put(S, 'r_toolbox', 2.2, 2, 0.5, 1.2, loose);
    for (let i = 0; i < 5; i++) b.raw('sack', -2.3, (i >> 1) * 0.22, 5 + (i % 2) * 0.9, r.range(-0.2, 0.2), 1.3);
    for (let i = 0; i < 6; i++) b.box(t, 0.2, 0.2, 3, 2.2 + (i % 3) * 0.22, (i / 3 | 0) * 0.2, -10, { bevel: 0, k: r.range(0.7, 1) });
    rockEnd(S, S.shellOf.wall, 10, 6, -L + 0.6, 1, 0.8);
  }
  for (const l of S.lamps) { b.rod(black(), [1.5, 2.85, l.z], [1.5, S.v.kind === 'burnt' ? 3.9 : 3.0, l.z], 0.01); Mc.bulbCage(b, 1.5, 2.85, l.z, l.color, 1.3); }
}

// ------------------------------------------------------------------ the Crypt
function ladder(b, a, c, y, w = 0.6, cols = [0x151515, 0x2a3a5a, 0x7a6a30, 0x303030]) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
  b.at((a[0] + c[0]) / 2, y, (a[1] + c[1]) / 2, Math.atan2(c[0] - a[0], c[1] - a[1]), () => {
    both(s => b.box(M.steel, 0.03, 0.12, L, s * w / 2, 0, 0, nb));
    for (let z = -L / 2; z < L / 2; z += fine() ? 0.4 : 1.2) b.box(M.steel, w, 0.02, 0.04, 0, 0, z, nb);
    const n = fine() ? 6 : 3;
    for (let i = 0; i < n; i++) b.rod(P(cols[i % cols.length], 0.6), [(i / (n - 1) - 0.5) * w * 0.7, 0.06 + (i % 2) * 0.03, -L / 2], [(i / (n - 1) - 0.5) * w * 0.7, 0.06 + (i % 2) * 0.03, L / 2], w / n * 0.4, { n: 5 });
  });
}
function cooler(b) {
  const m = Fu.enamel(0xb8bcc0, 0.25);
  b.box(m, 2.4, 2.2, 1.0, 0, 0, 0);
  for (const x of [-0.6, 0.6]) { pic(b, 'vent', 1.0, 1.2, x, 0.3, 0.505, { k: 0.8 }); pic(b, 'perf', 1.0, 0.4, x, 1.65, 0.505, { k: 0.7 }); }
  b.box(G(0x40ff90, 2), 0.1, 0.05, 0.02, 0.9, 1.55, 0.51, nb);
  both(s => Mc.pipe(b, s > 0 ? Fu.enamel(0x5a6a80, 0.14) : Fu.enamel(0x7a645c, 0.14), [s * 0.6, 2.2, -0.2], [s * 0.6, 6.5, -0.2], 0.12, 2));
}
export function crypt(S) {
  const b = S.b, r = S.rr, built = S.v.kind === 'built', W = 13, L = 18;
  const conc = F('shuttered', { color: 0xb0b8c0, alb: 0.18, grime: 0.08, macro: 0.15, age: 0.5 }), steel = Fu.enamel(0x5a6470, 0.14), galv = F('brushed', { color: 0xc8d0d8, alb: 0.22, metal: 0.7, rough: 1.3, grime: 0.05, macro: 0.15 });
  rockEnd(S, S.shellOf.wall, 34, 16, -L + 0.5, 1, 1.6); rockEnd(S, S.shellOf.wall, 34, 16, L - 0.5, -1, 1.6);
  // steel portal frames carrying the services
  for (let z = -14; z <= 14; z += 7) {
    both(s => { b.box(steel, 0.4, 9, 0.4, s * 10.6, 0, z); b.box(conc, 0.9, 0.5, 0.9, s * 10.6, 0, z); b.rod(steel, [s * 10.6, 7.2, z], [s * 8.8, 8.8, z], 0.12, { n: 4 }); });
    b.box(steel, 21.6, 0.5, 0.3, 0, 8.8, z); b.box(steel, 21.6, 0.05, 0.5, 0, 8.78, z, nb);
    both(s => b.rod(iron(), [s * 2.5, 8.1, z], [s * 2.5, 8.8, z], 0.02));
    b.box(steel, 6.2, 0.15, 0.5, 0, 8.08, z, nb);
  }
  both(s => {
    b.box(steel, 0.3, 0.4, 30, s * 10.6, 8.8, 0);
    for (let z = -16; z <= 16; z += 2) ring(b, galv, 0.82, 0.05, s * 8, 7, z, { n: seg(20, 10), m: 4 });
    for (let z = -14; z <= 14; z += 7) b.rod(iron(), [s * 8, 7.8, z], [s * 8, 8.8, z], 0.03);
    Mc.pipe(b, Fu.enamel(0x5a6a80, 0.14), [s * 10.2, 5.2, -L], [s * 10.2, 5.2, L], 0.2, 4); Mc.pipe(b, Fu.enamel(0x7a645c, 0.14), [s * 10.2, 5.8, -L], [s * 10.2, 5.8, L], 0.2, 4);
    for (let z = -12; z <= 12; z += 6) { if (Fu.scans() && z % 12 === 0) on(S, 'r_rockface', s * 13.2, -0.5, z + 3, -s * H, 1.6); else b.raw('rock', s * 12.3, -0.3, z + r.range(-1, 1), r() * 6, r.range(1.5, 2.5)); }
  });

  // blast door and control room at the far end
  b.at(0, 0, -L + 2.2, 0, () => {
    b.box(conc, 16, 7, 2.5, 0, 0, -1.25);
    b.box(conc, 16.4, 0.4, 2.8, 0, 7, -1.2);
    cylz(b, Mc.plating(), 2.6, 0.5, 0, 2.9, 0.2, { n: seg(40, 16) }); cylz(b, galv, 2.2, 0.4, 0, 2.9, 0.5, { n: seg(40, 16) });
    ring(b, steel, 2.2, 0.1, 0, 2.9, 0.7, { n: seg(40, 16) }); ring(b, steel, 1.4, 0.06, 0, 2.9, 0.72);
    Mc.wheel(b, 0.8, 0, 2.9, 1.05, galv, 6);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; b.rod(galv, [Math.cos(a) * 1.9, 2.9 + Math.sin(a) * 1.9, 0.6], [Math.cos(a) * 2.5, 2.9 + Math.sin(a) * 2.5, 0.6], 0.09, { n: 8 }); }
    for (const y of [1.8, 3.8]) { b.box(steel, 1.6, 0.4, 0.4, -2.6, y, 0.6); b.cyl(steel, 0.25, 0.8, -3.4, y - 0.2, 0.6, { n: 12 }); }
    for (let i = 0; i < 6; i++) pic(b, 'hazard', 1, 0.4, -2.5 + i, 0.02, 0.02, { sub: [0, 0.3, 1, 0.7] });
    sign(b, 'g_crypt', 4.5, 0, 6.3, 0.1, 0, { mode: 'glow', k: 0.7 });
    sign(b, 'g_epi', 2.6, -5.8, 5.2, 0.1);
    // observation window
    b.box(steel, 4.2, 2.2, 0.2, 5.6, 3.6, 0.05);
    for (let i = 0; i < 3; i++) pic(b, ['s_net', 's_term', 's_gui'][i], 1.25, 0.95, 4.3 + i * 1.3, 4.3, 0.16, { mode: 'glow', k: 0.5 });
    b.box(G(0x6090c0, 0.5), 4, 0.5, 0.02, 5.6, 3.7, 0.16, nb);
    b.box(galv, 4.6, 0.12, 1.4, 5.6, 3.3, 0.7);
    for (let x = 3.4; x <= 7.9; x += 1.1) b.box(steel, 0.05, 1, 0.05, x, 3.4, 1.38, nb); b.box(steel, 4.6, 0.05, 0.05, 5.6, 4.4, 1.38, nb);
    for (let i = 0; i < 12; i++) b.box(galv, 1.0, 0.05, 0.3, 8.4, 3.3 - (i + 1) * 0.27, 0.3 + i * 0.3, nb);
    for (const x of [-7, -5]) { b.box(steel, 1.6, 2.2, 0.5, x, 0, 0.25); pic(b, 'm_sub', 1.2, 0.8, x, 1.1, 0.51, { mode: 'led' }); }
  });
  S.solid(0, -L + 1.6, 16, 2.4); S.solid(8.4, -L + 4.2, 1.1, 3.8);
  S.lamp(0, 5, -12, 0x90c0ff, 30, 16);

  for (const x of [-7, -3.5, 3.5, 7]) for (let q = 0; q < 2; q++) {
    const z0 = -12 + q * 13, live = built || (x < 0 && !q), s = x < 0 ? 1 : -1;
    if (live) {
      ladder(b, [x, z0 - 0.6], [x, z0 + 7.4], 3.0);
      for (const z of [z0 - 0.4, z0 + 3.4, z0 + 7.2]) { b.box(steel, 0.08, 3.1, 0.08, x - s * 0.6, 0, z, nb); b.box(steel, 1.0, 0.06, 0.08, x - s * 0.15, 2.94, z, nb); }
      if (fine()) for (let i = 0; i < 10; i += 1) for (let j = 0; j < 2; j++) b.rod(P(j ? 0x2a3a5a : 0x202020, 0.6), [x - s * 0.2 + j * 0.2, 2.2, z0 + i * 0.75 + j * 0.2], [x - s * 0.2 + j * 0.2, 3.05, z0 + i * 0.75 + 0.1], 0.03, { n: 4 });
      for (let i = 0; i < 12; i++) lay(b, 'perf', 0.55, 0.55, x + s * 1.0, 0.006, z0 + i * 0.6, { k: 0.5 });
      sign(b, 'g_cold', 0.9, x, 2.6, z0 + 7.3, 0);
    } else {
      for (let i = 0; i < 8; i++) for (const e of [-0.6, 0.6]) lay(b, 'hazard', 0.12, 1, x + e, 0.008, z0 + i, { sub: [0, 0, 0.12, 1], k: 0.8 });
      for (const e of [-0.5, 7.5]) lay(b, 'hazard', 1.3, 0.12, x, 0.008, z0 + e, { sub: [0, 0, 1, 0.1], k: 0.8 });
    }
  }
  if (built) {
    for (const z of [-4.3, 8.7]) { ladder(b, [-10.4, z], [10.4, z], 3.6, 0.8); for (const x of [-9, -5.2, 0, 5.2, 9]) b.rod(iron(), [x, 3.7, z], [x, 12, z], 0.015); }
    both(s => { for (const z of [-9, 4]) piece(S, s * 9.8, z, -s * H, [2.4, 2.2, 1.0], cooler, F0); put(S, 'r_util', s * 9.9, 11.5, -s * H, 1.6, F0); put(S, 'r_ext', s * 2.7, -4.6, 0, 1.2, loose); });
    // monitoring wall beside the desk
    for (const s of [-1, 1]) piece(S, s * 2.2, -14.2, -s * 0.4, [1.8, 1.6, 0.8], b => { b.box(steel, 1.8, 0.75, 0.7, 0, 0, 0); b.box(galv, 1.9, 0.04, 0.8, 0, 0.75, 0, nb); for (const x of [-0.45, 0.45]) b.at(x, 0.79, -0.1, 0, () => A.crt(b, r, S.deal(S.taste.screens))); }, F0);
    put(S, 'r_cart', 5.2, 10.5, 0.4, 1);
    for (const z of [-14, 0, 14]) { on(S, 'r_cam', 10.3, 6.5, z, -H, 2); on(S, 'r_power', -10.2, 1.2, z, H, 1.6); }
  } else {
    // conveyor carrying spoil
    b.at(-9.3, 0, 2, 0, () => {
      const y = z => 1.0 + (12 - z) * 0.12;
      b.push(0, y(0), 0, 0, Math.atan(0.12));
      b.box(P(0x1a1a1a, 0.9), 1.0, 0.05, 24, 0, 0, 0, nb); both(s => b.box(Fu.enamel(0xb08a30, 0.18), 0.08, 0.25, 24, s * 0.58, -0.15, 0, nb));
      for (let z = -11; z < 12; z += fine() ? 0.9 : 2) b.raw('rock', r.range(-0.2, 0.2), 0.02, z, r() * 6, r.range(0.25, 0.4));
      b.pop();
      for (let z = -11; z <= 11; z += 3.6) { both(s => b.box(steel, 0.1, y(z), 0.1, s * 0.55, 0, z, nb)); b.rod(steel, [-0.55, 0.2, z], [0.55, y(z) - 0.2, z], 0.03); }
    });
    S.solid(-9.3, 2, 1.4, 24);
    // scaffolding
    b.at(9.6, 0, -2, 0, () => {
      for (let z = -6; z <= 6; z += 3) for (const x of [-0.7, 0.7]) b.rod(galv, [x, 0, z], [x, 8, z], 0.04);
      for (const y of [2, 4, 6, 8]) { for (const x of [-0.7, 0.7]) { b.rod(galv, [x, y, -6], [x, y, 6], 0.035); b.rod(galv, [x, y - 1, -6], [x, y - 1, 6], 0.03); } b.box(Mc.timber(), 1.3, 0.06, 12, 0, y, 0, nb); }
      for (let z = -6; z < 6; z += 3) for (const y of [0, 4]) b.rod(galv, [-0.7, y, z], [-0.7, y + 4, z + 3], 0.03);
    });
    S.solid(9.6, -2, 1.6, 12);
    worklight(S, 5, 9, -2.6, 0xffe0c0, 30); worklight(S, -5.5, 11, 2.6, 0xffe0c0, 25); worklight(S, 8, -11, -0.8, 0xc0d8ff, 25); worklight(S, -1.5, -8, 0.3);
    put(S, 'r_welder', 5.5, 6, -0.5, 1.1); put(S, 'r_truck', -5, 7, 0.6, 1.1); put(S, 'r_cart', -6, -2.5, 1.2, 1); put(S, 'r_toolbox', 4.6, 7, 1, 1.3, { solid: false });
    for (const [x, z] of [[6.5, 12], [-6.5, 13], [8.5, 8]]) { Gd.pallet(b, 1.4, 1.4, x, z); for (let i = 0; i < 8; i++) b.raw('sack', x + (i % 2 - 0.5) * 0.65, 0.125 + (i >> 1) * 0.24, z, (i >> 1) % 2 ? 0.15 : -0.1, 1.4); S.solid(x, z, 1.4, 1.4, 0, true); }
    for (let i = 0; i < 6; i++) b.box(steel, 0.3, 0.3, 6, 2.5 + (i % 3) * 0.4, (i / 3 | 0) * 0.3, 11, { k: 0.9 }); S.solid(2.9, 11, 1.2, 6, 0, true);
    for (const [x, z] of [[-4.5, 2], [8, 13.5]]) { b.raw('barrel', x, 0, z, 0, 1.1); b.raw('barrel', x + 0.7, 0, z + 0.3, 1, 1.1); S.solid(x + 0.35, z, 1.4, 0.8, 0, true); }
    // cable drum
    piece(S, -1.5, 8.5, 0.5, [1.4, 1.6, 1.6], b => { both(s => cylz(b, Mc.cratewood(), 0.8, 0.08, s * 0.5, 0.8, 0, { ax: 'x', n: 20 })); cylz(b, black(), 0.55, 0.95, 0, 0.8, 0, { ax: 'x', n: 16 }); });
    if (fine()) { tube(b, black(), [[7, 0.04, 4], [5, 0.04, 6], [5.5, 0.04, 8], [5, 0.04, 9]], 0.03, { n: 14 }); tube(b, black(), [[7, 0.04, 4], [2, 0.04, 3], [-2, 0.04, 5], [-3, 0.04, 5]], 0.03, { n: 16 }); }
    for (let i = 0; i < 4; i++) b.raw('rock', 10.5 + r() * 1.5, -0.2, 12 + r() * 3, r() * 6, r.range(0.8, 1.6));
    sign(b, 'g_hard', 1.8, -3.5, 3.6, -4.5, 0, { two: true, hang: 6 });
    ladder(b, [-10.4, -12.6], [-3.5, -12.6], 3.0);
  }
}

// ------------------------------------------------------------------ holds
export function hold(S) {
  const b = S.b, r = S.rr, k = S.v.kind;
  if (k === 'locker') return locker(S);
  if (k === 'cellar') return cellar(S);
  const W = S.W, L = S.D, hull = S.shellOf.wall, st = Mc.plating();
  walls(S, (b, Wl) => {
    for (const y of [2.2, 4.4]) b.box(hull, Wl.len, 0.25, 0.3, 0, y, 0.15);
    if (fine()) for (let x = -Wl.len / 2 + 0.75; x < Wl.len / 2; x += 1.5) b.box(hull, 0.12, 7, 0.15, x, 0, 0.07, { bevel: 0, k: 0.85 });
    if (Wl.k === 'w' || Wl.k === 'e') for (let y = 0.5; y < 2; y += 0.45) b.box(Mc.timber(), Wl.len, 0.2, 0.05, 0, y, 0.42, nb); // cargo battens
  });
  // hatch coaming
  both(s => { b.box(st, 0.3, 0.8, 6.6, s * 2.65, 6.2, -2); b.box(st, 5.6, 0.8, 0.3, 0, 6.2, -2 + s * 3.15); });
  for (let z = -4; z <= 0; z += 2) b.box(st, 5, 0.3, 0.2, 0, 6.15, z, nb);
  for (const x of [-W / 2, W / 2]) b.box(hull, 0.4, 0.6, L * 2, x, 6.4, 0);
  // ladder and stanchions
  b.at(0, 0, -L + 0.1, 0, () => { both(s => b.box(st, 0.08, 7, 0.08, s * 0.3, 0, 0.3, nb)); for (let y = 0.3; y < 7; y += 0.35) b.box(st, 0.6, 0.04, 0.04, 0, y, 0.3, nb); for (const x of [-3, 3]) Mc.pipe(b, rust(), [x, 0, 0.5], [x, 7, 0.5], 0.15, 2); });
  for (const l of S.lamps) if (l.color === 0xffb870) { b.rod(black(), [l.x, 5.8, l.z], [l.x, 7, l.z], 0.02); Mc.bulbCage(b, l.x, 5.8, l.z, 0xffc080, 2.5); }
  // cargo stacked high along the sides, behind the play space
  if (!S.arena) both(s => {
    for (let z = -L + 1.5; z < L - 4; z += 2.6) {
      const x = s * (W - 1.3); if (!S.free(x - s * 0.2, z, 0.9)) continue;
      const q = r();
      if (q < 0.5) { const n = r.int(1, 3); for (let i = 0; i < n; i++) Mc.crate(b, 1.6 - i * 0.2, 1.2, 1.8 - i * 0.2, x, i * 1.2, z, r.range(-0.1, 0.1), { k: r.range(0.7, 1) }); if (n === 3) Fu.cover(b, cloth(0x6a6450, 0.12), 1.25, 1.45, 3.62, 0.6, x, z, { sides: [1, 1, 1, 1], amp: 0.03 }); }
      else if (q < 0.8) for (let i = 0; i < 16; i++) b.raw('sack', x + (i % 2 - 0.5) * 0.7, (i >> 2) * 0.26, z + ((i >> 1) % 2 - 0.5) * 1.0, (i >> 2) % 2 ? 0.1 : -0.1, 1.5);
      else for (let i = 0; i < 4; i++) b.raw('barrel', x + (i % 2 - 0.5) * 0.75, 0, z + (i >> 1) * 0.75 - 0.4, i, 1.2);
      S.solid(x, z, 1.7, 1.9);
    }
  });
  // a sling of cargo hanging from the hatch
  b.at(0.8, 4.2, -2.5, 0.3, () => { Gd.pallet(b, 1.6, 1.6); Mc.crate(b, 1.3, 1.0, 1.3, 0, 0.125, 0); for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.rod(P(0x8a7a58, 0.9), [u * 0.8, 0.1, v * 0.8], [0, 2.2, 0], 0.02); b.rod(iron(), [0, 2.2, 0], [0, 3, 0], 0.03); });
}
function cellar(S) {
  const b = S.b, r = S.rr, t = Mc.timber();
  for (let z = -6; z <= 6; z += 4) rib(b, M.brick, z, 5, 1.6, 2.6, 0.25, 0.5);
  // wine racks
  for (const z of [1.5, 4.5]) piece(S, -4.5, z, H, [2.6, 2.0, 0.5], b => {
    b.box(t, 2.6, 2.0, 0.04, 0, 0, -0.23, { k: 0.6 });
    for (let i = 0; i <= 6; i++) b.box(t, 0.05, 2.0, 0.5, -1.3 + i * 2.6 / 6, 0, 0, nb);
    for (let j = 0; j <= 5; j++) b.box(t, 2.6, 0.05, 0.5, 0, j * 0.39, 0, nb);
    if (fine()) for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) if (r() < 0.7) for (let q = 0; q < 3; q++) cylz(b, P(0x1a2a18, 0.15), 0.045, 0.3, -1.3 + i * 2.6 / 6 + 0.11 + q * 0.11, j * 0.39 + 0.1, 0.05, { n: 6 });
  }, F0);
  for (const z of [-0.5, 1]) { b.box(t, 0.8, 0.3, 1.2, 4.3, 0, z); b.raw('wbarrel', 4.3, 0.65, z - 0.5, 0, 1.1, { rx: H }); S.solid(4.3, z, 0.9, 1.2, 0, true); }
  b.at(0, 0, -7.8, 0, () => { for (const x of [-3, 3]) { niche(b, P(0x0a0806, 1), M.stone, x, 0.6, 1.2, 1.8); for (let i = 0; i < 4; i++) Fu.candle(b, x - 0.3 + i * 0.2, 0.6, 0.2, 0.1 + (i % 2) * 0.1, 0.025); b.box(M.stone, 1.4, 0.6, 0.4, x, 0, 0.2); } });
  b.at(0, 0, 7.8, PI, () => { if (Fu.scans()) Fu.scan(b, 'r_castledoor', 0, 0, 0.15, 0, 1); else niche(b, M.walnut, M.stone, 0, 0, 1.8, 2.8); });
  for (let i = 0; i < 6; i++) b.raw('sack', -3.6 + (i % 3) * 0.6, (i / 3 | 0) * 0.22, -7.0, r.range(-0.2, 0.2), 1.3);
  put(S, 'r_bucket', 3.5, 2.4, 0, 1, loose);
  for (const z of [-2, 2]) { b.rod(iron(), [0, 3.2, z], [0, 4.2, z], 0.015); ring(b, iron(), 0.5, 0.03, 0, 3.0, z, { flat: true }); for (let i = 0; i < 6; i++) { const a = i * 1.047; Fu.candle(b, Math.cos(a) * 0.5, 3.02, z + Math.sin(a) * 0.5); if (i % 2) b.rod(iron(), [Math.cos(a) * 0.5, 3, z + Math.sin(a) * 0.5], [0, 3.4, z], 0.01); } }
  b.at(0, 0.8, -1, 0, () => lay(b, S.place === 'plot' ? 'luzon' : 'topo', 1.0, 0.7, 0, 0.004, 0));
}
function locker(S) {
  const b = S.b, r = S.rr, cloth1 = cloth(0xd8d0c4, 0.32), cloth2 = cloth(0xb8a898, 0.24);
  for (const x of [-3.5, 3.5]) for (let z = -4.5; z <= 4.5; z += 1.5) {
    ring(b, M.steel, 0.06, 0.012, x, 3.14, z, { n: 10, m: 4 });
    const ph = r() * 6, m = r() < 0.5 ? cloth1 : cloth2;
    // sides wrapped in muslin
    grid(b, m, (u, v) => { const a = u * PI * 2, prof = Math.sin(Math.min(1, v * 1.15 + 0.08) * PI) ** 0.6, rad = (0.1 + 0.2 * prof) * (1 + 0.08 * Math.sin(a * 7 + ph + v * 3)) * (v > 0.97 ? 0.2 : 1) * (v < 0.03 ? 0.3 : 1); return [x + Math.sin(a) * rad, 1.05 + v * 1.55 + (v < 0.1 ? Math.sin(a * 5 + ph) * 0.04 : 0), z + Math.cos(a) * rad * 0.65]; }, seg(20, 8), seg(12, 6), { su: 1.5, sv: 1.5, relief: 0, occ: (u, v) => 0.8 + 0.2 * Math.sin(u * PI * 14 + ph + v * 3) });
  }
  walls(S, (b, W) => {
    if (W.k === 'n') {
      b.box(M.steel, 1.8, 2.4, 0.15, 0, 0, 0.08); b.box(Fu.enamel(0xc0c8d0, 0.3), 1.5, 2.2, 0.1, 0, 0.05, 0.18);
      b.box(M.steel, 0.5, 0.06, 0.08, 0.45, 1.1, 0.27, nb); for (const y of [0.4, 1.8]) b.box(M.steel, 0.4, 0.1, 0.06, -0.65, y, 0.25, nb);
      sign(b, 'g_cold', 1.8, 0, 2.8, 0.06); Mc.dial(b, 0.18, 1.5, 1.8, 0.05, M.steel);
    }
    if (W.k === 'w' || W.k === 'e') { for (let i = 0; i < 6; i++) Mc.pipe(b, F('brushed', { color: 0xe0ecff, alb: 0.4, metal: 0.4 }), [-5, 2.6 + i * 0.14, 0.12], [5, 2.6 + i * 0.14, 0.12], 0.04, 0); for (let x = -4; x <= 4; x += 2) b.box(M.steel, 0.06, 0.9, 0.2, x, 2.5, 0.1, nb); }
  });
  piece(S, -4.8, 4.8, H, [1.8, 2.2, 0.45], b => Mc.shelving(b, r, { mat: M.steel, kind: ['tins', 'boxes'] }), F0);
  lay(b, 'perf', 0.5, 0.5, 1.5, 0.006, 1.5, { k: 0.6 });
}
export const WORKS = { minecart, drill };
