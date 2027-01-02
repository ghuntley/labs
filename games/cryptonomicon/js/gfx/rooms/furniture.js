// Furniture and fittings finished in scanned wood, cloth, leather and stone.
// Each builder works in the frame of the model it stands in for: origin on the floor, front toward +z.
import { M, F, P, G, PI, H, cloth, velvet, hide, paint, lathe, ball, ring, cylz, tube, soft, grid, frame, brass, iron, chrome, black, cream, fine, seg, archivolt } from './kit.js';
import { SCANS } from './scans.js';
import { budget } from './budget.js';
import { lay } from './art.js';

export const scans = () => budget().scans;
// A scanned piece inside the current frame.
export const scan = (b, n, x = 0, y = 0, z = 0, ry = 0, s = 1) => b.raw(n, x, y, z, ry, s);
export const top = (n, s = 1) => SCANS[n][1] * s;

const enamel = (c, a = 0.14) => F('hull', { color: c, alb: a, metal: 0.15, grime: 0.03, macro: 0.05, age: 0.4, wear: 0.8, scale: 1.2 });
export { enamel };
const linen = () => cloth(0xfff8ee, 0.5);
const glow = (c = 0xffd8a0, k = 2.5) => G(c, k);
const nb = { bevel: 0 };
const both = f => { f(-1); f(1); };
const four = f => { for (const x of [-1, 1]) for (const z of [-1, 1]) f(x, z); };

// ---- small parts
export function leg(b, mat, h, x, z, r = 0.035) {
  if (!fine()) return b.box(mat, r * 1.6, h, r * 1.6, x, 0, z);
  lathe(b, mat, [[r * 0.6, 0], [r * 0.7, h * 0.08], [r * 0.6, h * 0.12], [r * 0.8, h * 0.55], [r * 1.25, h * 0.68], [r * 1.2, h * 0.74], [r * 0.8, h * 0.8], [r * 1.1, h * 0.84], [r, h * 0.86]], x, 0, z, { n: seg(10, 6) });
  b.box(mat, r * 2.3, h * 0.14, r * 2.3, x, h * 0.86, z, nb);
}
export function knob(b, x, y, z, r = 0.016) { if (fine()) ball(b, brass(), r, x, y, z + r * 0.6, { n: 8 }); }
export function pull(b, x, y, z, w = 0.12, mat = brass()) {
  b.box(mat, w, 0.016, 0.016, x, y, z + 0.03, nb);
  if (fine()) both(s => b.box(mat, 0.014, 0.014, 0.03, x + s * w * 0.45, y, z + 0.015, nb));
}
// Raised panel on a face at z.
export function raised(b, mat, w, h, x, y, z) {
  if (!fine()) return;
  frame(b, mat, w, h, 0.035, 0.018, x, y, z, { prof: [[0, 0], [0.3, 0.8], [0.7, 1], [1, 0]] });
  if (fine() > 1) b.box(mat, w - 0.08, h - 0.08, 0.012, x, y - h / 2 + 0.04, z + 0.006);
}
export function drawers(b, mat, w, h, n, x, y, z, handle = 'knob') {
  const dh = h / n;
  for (let i = 0; i < n; i++) {
    const cy = y + (i + 0.5) * dh;
    if (fine()) b.box(mat, w - 0.02, dh - 0.02, 0.02, x, cy - dh / 2 + 0.01, z + 0.01, { k: 1.1 });
    if (handle === 'knob') { if (w > 0.7) both(s => knob(b, x + s * w * 0.25, cy, z + 0.02)); else knob(b, x, cy, z + 0.02); } else pull(b, x, cy, z + 0.02, 0.12, handle === 'steel' ? chrome() : brass());
  }
}
export function candle(b, x, y, z, h = 0.16, r = 0.014) {
  b.cyl(P(0xe0d8c0, 0.6), r, h, x, y, z, { n: 8 });
  ball(b, glow(0xffb050, 4), r * 0.8, x, y + h + r * 1.4, z, { n: 6, sy: 1.9 });
}
export function candlestick(b, x, y, z, s = 1) {
  b.at(x, y, z, 0, () => { lathe(b, brass(), [[0.06, 0], [0.06, 0.015], [0.02, 0.04], [0.015, 0.1], [0.03, 0.13], [0.014, 0.16], [0.014, 0.22], [0.035, 0.25], [0.02, 0.26]], 0, 0, 0, { n: seg(10, 6) }); candle(b, 0, 0.26, 0, 0.18, 0.016); }, s);
}
// Table lamp with a lit shade.
export function tablelamp(b, x, y, z, s = 1, base = P(0x6a7a70, 0.25)) {
  b.at(x, y, z, 0, () => {
    lathe(b, base, [[0.07, 0], [0.08, 0.03], [0.11, 0.12], [0.09, 0.22], [0.03, 0.3], [0.015, 0.36]], 0, 0, 0, { n: seg(14, 8) });
    shade(b, 0.17, 0.11, 0.22, 0, 0.34, 0);
  }, s);
}
export function shade(b, r0, r1, h, x, y, z, c = 0xd8a878, k = 0.45) {
  b.cyl(G(c, k), r0, h, x, y, z, { r2: r1, n: seg(18, 8), open: true });
  if (fine()) { ring(b, brass(), r0, 0.006, x, y, z, { flat: true, m: 3 }); ring(b, brass(), r1, 0.006, x, y + h, z, { flat: true, m: 3 }); }
}
export function bottle(b, r, x, y, z) {
  const c = P(r.pick([0x1e3a1c, 0x5a2c0c, 0x7a7a68, 0x3a120c, 0x8a6420, 0x20303a]), 0.12), h = r.range(0.24, 0.33), w = r.range(0.034, 0.045), sq = r() < 0.25;
  lathe(b, c, [[0, 0], [w, 0], [w, h * 0.6], [w * 0.8, h * 0.7], [0.014, h * 0.8], [0.014, h], [0, h]], x, y, z, { n: sq ? 4 : seg(10, 6), ry: sq ? 0.78 : 0 });
  if (fine()) { b.cyl(P(r.pick([0xc8bca0, 0xb0a080, 0x8a2a20, 0x202020, 0xc0a060]), 0.8), w + 0.002, h * 0.28, x, y + h * 0.2, z, { n: sq ? 4 : 10, open: true }); b.cyl(P(r.pick([0x7a1a14, 0xb08a40, 0x151515]), 0.4, 0.4), 0.016, 0.04, x, y + h - 0.035, z, { n: 6 }); }
}
export function glass(b, x, y, z, fill = 0x8a5a18) {
  b.cyl(P(0x9aa0a0, 0.1), 0.03, 0.1, x, y, z, { r2: 0.036, n: 10 }); if (fill) b.cyl(P(fill, 0.15), 0.033, 0.06, x, y + 0.008, z, { n: 10 });
}
export function mug(b, x, y, z, c = 0xc8c4b8) {
  lathe(b, P(c, 0.3), [[0, 0], [0.038, 0], [0.042, 0.1], [0.037, 0.1], [0.035, 0.08], [0, 0.08]], x, y, z, { n: 10 });
  if (fine()) ring(b, P(c, 0.3), 0.028, 0.007, x + 0.045, y + 0.05, z, { n: 8, m: 4 });
}
// Cloth thrown over a box top: w x d at height y, hanging `drop` on the sides.
export function cover(b, mat, w, d, y, drop, x = 0, z = 0, o = {}) {
  const ph = o.ph || 0, sides = o.sides ?? [1, 1, 1, 0], amp = o.amp ?? 0.012;
  const n = fine() > 1 ? 16 : fine() ? 10 : 4;
  const ext = (t, half, a, c) => { // maps 0..1 across top plus drops
    const L = half * 2 + (a + c) * drop, s = t * L - a * drop;
    if (s < 0) return [-half, -s]; if (s > half * 2) return [half, s - half * 2]; return [s - half, 0];
  };
  grid(b, mat, (u, v) => {
    const [px, dx] = ext(u, w / 2, sides[0], sides[1]), [pz, dz] = ext(1 - v, d / 2, sides[3], sides[2]);
    const dn = Math.max(dx, dz), wob = Math.sin(px * 9 + pz * 7 + ph) * 0.6 + Math.sin(px * 17 - pz * 13 + ph * 2) * 0.4;
    const out = dn > 0 ? 0.01 + dn * 0.06 + wob * amp * 1.5 : 0;
    return [x + px + Math.sign(px) * (dx > 0 ? out : 0), y - dn + (dn > 0 ? 0 : wob * amp + 0.004), z + pz + Math.sign(pz) * (dz > 0 ? out : 0)];
  }, n, n, { su: w + drop * 2, sv: d + drop * 2, relief: 0 });
}
const pillow = (b, mat, w, x, y, z, ry = 0, rx = 0) => soft(b, mat, w, 0.13, 0.38, x, y, z, { r: 0.06, puff: 0.04, ry, rx, n: fine() > 1 ? 6 : 3 });

// ---- tables and desks
export function desk(S, b) {
  const plainish = ['hut', 'lab', 'church', 'hospital'].includes(S.name) || S.place === 'briefing', w = plainish ? M.oak : M.walnut;
  b.box(w, 1.7, 0.045, 0.85, 0, 0.745, 0, { rot: 1 });
  if (fine()) b.box(w, 1.66, 0.02, 0.81, 0, 0.727, 0, { k: 0.8 });
  if (plainish) {
    four((x, z) => b.box(w, 0.06, 0.75, 0.06, x * 0.78, 0, z * 0.36));
    b.box(w, 1.56, 0.13, 0.72, 0, 0.61, 0, { k: 0.9 }); drawers(b, w, 0.6, 0.13, 1, 0, 0.61, 0.36);
    if (fine()) both(s => b.box(w, 0.03, 0.04, 0.72, s * 0.78, 0.18, 0));
    return;
  }
  b.box(hide(0x2e5a3c, 0.06), 1.2, 0.004, 0.6, 0, 0.79, 0, nb);
  both(s => { b.box(w, 0.44, 0.66, 0.76, s * 0.6, 0.08, 0, { k: 0.9 }); b.box(w, 0.47, 0.08, 0.79, s * 0.6, 0, 0, { k: 0.7 }); drawers(b, w, 0.4, 0.62, 3, s * 0.6, 0.1, 0.38, 'pull'); b.at(s * 0.6, 0, -0.38, PI, () => raised(b, w, 0.3, 0.48, 0, 0.42, 0)); });
  b.box(w, 0.78, 0.55, 0.03, 0, 0.18, -0.34, { k: 0.85 }); b.at(0, 0, -0.355, PI, () => raised(b, w, 0.6, 0.38, 0, 0.45, 0));
  b.box(w, 0.78, 0.1, 0.7, 0, 0.63, 0); drawers(b, w, 0.7, 0.1, 1, 0, 0.63, 0.35, 'pull');
}
export function longtable(S, b, o) {
  const n = S.name, rough = ['hut', 'lab', 'hold', 'tunnel', 'castle'].includes(n) || S.v.kind === 'hack';
  const w = n === 'tunnel' ? M.pine : rough ? M.oak : M.walnut, k = o.tint ? 0.4 : 1;
  if (S.v.kind === 'locker') { // steel butcher's table
    b.box(M.steel, 1.4, 0.05, 5, 0, 0.745, 0); b.box(M.steel, 1.2, 0.03, 4.6, 0, 0.25, 0);
    for (const z of [-2.3, 0, 2.3]) both(s => b.box(M.steel, 0.06, 0.75, 0.06, s * 0.6, 0, z)); return;
  }
  b.box(w, 1.4, 0.06, 5, 0, 0.735, 0, { k, rot: 1 });
  if (fine()) b.box(w, 1.34, 0.025, 4.94, 0, 0.712, 0, { k: k * 0.8 });
  if (rough) {
    for (const z of [-2, 0, 2]) { b.box(w, 1.1, 0.08, 0.14, 0, 0.64, z, { k }); b.box(w, 1.1, 0.08, 0.16, 0, 0, z, { k }); both(s => b.box(w, 0.1, 0.6, 0.1, s * 0.3, 0.06, z, { k })); }
    b.box(w, 0.08, 0.1, 4.2, 0, 0.25, 0, { k });
  } else {
    b.box(w, 1.2, 0.1, 4.8, 0, 0.62, 0, { k: 0.85 });
    for (const z of [-2.3, -0.8, 0.8, 2.3]) both(s => leg(b, w, 0.66, s * 0.55, z, 0.045));
    if (S.v.kind === 'palace') b.box(hide(0x2e5a3c, 0.06), 1.0, 0.004, 4.5, 0, 0.795, 0, nb);
    if (n === 'tokyo' || S.v.kind === 'train') b.box(velvet(0x8a4a40, 0.12), 0.4, 0.004, 5.02, 0, 0.795, 0, nb);
  }
}
export function chair(S, b) {
  const w = ['hut', 'lab', 'hold', 'castle'].includes(S.name) ? M.oak : M.walnut, pad = !['hut', 'lab', 'hold'].includes(S.name);
  b.box(w, 0.45, 0.04, 0.44, 0, 0.43, 0);
  if (pad) soft(b, S.name === 'hall' ? velvet(0x8a5a48, 0.12) : hide(0x6a3a28, 0.07), 0.41, 0.05, 0.4, 0, 0.465, 0.01, { r: 0.02, n: 2 });
  four((x, z) => { if (z > 0) leg(b, w, 0.43, x * 0.2, 0.19, 0.022); else b.rod(w, [x * 0.2, 0, -0.23], [x * 0.2, 0.95, -0.24], 0.02, { n: 6 }); });
  b.box(w, 0.44, 0.1, 0.03, 0, 0.84, -0.235);
  if (fine()) { for (const x of [-0.1, 0, 0.1]) b.box(w, 0.035, 0.3, 0.015, x, 0.54, -0.235, nb); b.box(w, 0.4, 0.03, 0.025, 0, 0.54, -0.235, nb); both(s => b.box(w, 0.02, 0.025, 0.42, s * 0.2, 0.16, -0.02, nb)); b.box(w, 0.4, 0.025, 0.02, 0, 0.2, 0.19, nb); }
  else b.box(w, 0.3, 0.3, 0.02, 0, 0.54, -0.235);
}
export function roundtable(S, b) {
  const c = linen(), n = seg(48, 16);
  b.cyl(c, 0.7, 0.02, 0, 0.75, 0, { n: seg(24, 12) });
  grid(b, c, (u, v) => { const a = u * PI * 2, f = (1 - v), r = 0.7 + f * 0.08 + Math.sin(a * 14) * 0.035 * f; return [Math.sin(a) * r, 0.08 + v * 0.69, Math.cos(a) * r]; }, n, 3, { su: 4.4, sv: 0.7, relief: 0, occ: (u, v) => 0.85 + 0.15 * Math.sin(u * PI * 28) * (1 - v) });
  if (scans()) scan(b, 'r_vase2', 0, 0.77, 0, 0, 0.6); else b.cyl(P(0xc0c0b0, 0.2), 0.05, 0.2, 0, 0.77, 0);
  if (fine()) for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; b.cyl(P(0xd0ccc0, 0.25), 0.12, 0.012, Math.cos(a) * 0.45, 0.77, Math.sin(a) * 0.45, { n: 14 }); glass(b, Math.cos(a + 0.4) * 0.4, 0.77, Math.sin(a + 0.4) * 0.4, 0x5a1018); }
}

// ---- beds
export function bed(S, b, o) {
  const modern = S.era === 90, w = modern && S.name !== 'hotel' ? M.oak : M.walnut;
  const spread = o.tint ? cloth(o.tint, 0.25) : S.place === 'foote' || S.v.kind === 'night' || S.v.kind === 'phreak' ? velvet(0x8a5a40, 0.16) : cloth(0xf0e6d4, 0.4);
  b.box(w, 1.62, 0.2, 2.08, 0, 0.16, 0); four((x, z) => b.box(w, 0.08, 0.16, 0.08, x * 0.76, 0, z * 0.98, { k: 0.7 }));
  soft(b, linen(), 1.54, 0.24, 2.0, 0, 0.34, 0, { r: 0.06 });
  cover(b, spread, 1.56, 1.5, 0.6, 0.3, 0, 0.27, { amp: 0.015, ph: S.rr() * 6 });
  soft(b, linen(), 1.58, 0.05, 0.3, 0, 0.585, -0.42, { r: 0.02 });
  if (S.name === 'hotel') cover(b, velvet(0x6a7a60, 0.14), 1.6, 0.45, 0.625, 0.26, 0, 0.72, { sides: [1, 1, 0, 0], amp: 0.008 });
  both(s => { pillow(b, linen(), 0.64, s * 0.37, 0.6, -0.78, s * 0.05, 0.35); if (fine() && S.name === 'hotel') pillow(b, velvet(0x6a7a60, 0.14), 0.42, s * 0.33, 0.63, -0.6, -s * 0.1, 0.6); });
  b.box(w, 1.72, 1.2, 0.07, 0, 0, -1.08);
  if (S.name === 'hotel') soft(b, velvet(0x8a7a64, 0.16), 1.5, 0.6, 0.08, 0, 0.52, -1.03, { r: 0.03 });
  else both(s => raised(b, w, 0.62, 0.4, s * 0.4, 0.88, -1.045));
  b.box(w, 1.8, 0.05, 0.11, 0, 1.2, -1.08);
  if (!modern) { b.box(w, 1.72, 0.62, 0.06, 0, 0.1, 1.08); both(s => { b.box(w, 0.09, 1.3, 0.09, s * 0.86, 0, -1.08); b.box(w, 0.09, 0.8, 0.09, s * 0.86, 0, 1.08); if (fine()) { ball(b, w, 0.05, s * 0.86, 1.34, -1.08); ball(b, w, 0.05, s * 0.86, 0.84, 1.08); } }); }
}
export function cot(S, b, o) {
  const n = S.name, ward = n === 'hospital';
  const blanket = ward ? cloth(0x90a8b8, 0.28) : n === 'cabinwood' ? F('plaid', { alb: 0.14, desat: 0.4, grime: 0.05 }) : n === 'jail' ? cloth(0x8a8070, 0.14) : cloth(o.tint || 0x6a6a58, 0.14);
  let y = 0.42;
  if (scans() && n !== 'cabinwood') { scan(b, 'r_bedframe', 0, 0, 0, 0, [0.95, 0.85, 0.98]); y = 0.42; }
  else { const f = n === 'cabinwood' ? M.oak : iron(); b.box(f, 0.86, 0.08, 1.96, 0, 0.34, 0); four((x, z) => b.box(f, 0.05, z < 0 ? 0.8 : 0.6, 0.05, x * 0.42, 0, z * 0.97)); b.box(f, 0.86, 0.2, 0.04, 0, 0.58, -0.97); }
  soft(b, ward ? linen() : cloth(0xc8c0b0, 0.3), 0.8, 0.14, 1.88, 0, y, 0, { r: 0.04 });
  cover(b, blanket, 0.82, 1.35, y + 0.155, 0.16, 0, 0.27, { amp: 0.015, ph: S.rr() * 6 });
  pillow(b, linen(), 0.52, 0, y + 0.13, -0.7);
}

// ---- storage and fittings
export function filecab(S, b) {
  const wood = S.name === 'study' || S.name === 'hut', m = wood ? (S.name === 'hut' ? M.oak : M.walnut) : enamel(S.era === 90 ? 0xa8a8a0 : 0x6a7468, S.era === 90 ? 0.22 : 0.13);
  b.box(m, 0.45, 1.3, 0.64, 0, 0.05, 0, { k: 0.85 }); b.box(black(), 0.42, 0.05, 0.6, 0, 0, 0, nb);
  for (let i = 0; i < 4; i++) {
    const y = 0.08 + i * 0.315, out = fine() > 1 && i === 2 && S.rr() < 0.3 ? 0.12 : 0;
    b.box(m, 0.41, 0.295, 0.02 + out, 0, y, 0.325 + out / 2);
    pull(b, 0, y + 0.13, 0.335 + out, 0.13, wood ? brass() : chrome());
    if (fine()) { b.box(wood ? brass() : chrome(), 0.1, 0.055, 0.006, 0, y + 0.2, 0.338 + out, nb); b.box(cream(), 0.08, 0.038, 0.004, 0, y + 0.208, 0.342 + out, nb); }
  }
}
export function safe(S, b) {
  const m = enamel(0x3a4a44, 0.07);
  b.box(m, 0.7, 0.8, 0.64, 0, 0.08, 0); four((x, z) => b.cyl(iron(), 0.04, 0.08, x * 0.27, 0, z * 0.24, { n: 8 }));
  b.box(m, 0.56, 0.64, 0.04, 0, 0.16, 0.33, { k: 1.2 });
  if (fine()) frame(b, brass(), 0.46, 0.54, 0.01, 0.004, 0, 0.48, 0.35, { prof: [[0, 1], [1, 1]] });
  cylz(b, brass(), 0.075, 0.02, 0.04, 0.56, 0.36, { n: 20 }); cylz(b, black(), 0.055, 0.04, 0.04, 0.56, 0.37, { n: 16 });
  cylz(b, brass(), 0.02, 0.06, 0.04, 0.38, 0.38, { n: 8 }); for (let i = 0; i < 3; i++) { const a = i * 2.09; b.rod(brass(), [0.04, 0.38, 0.41], [0.04 + Math.cos(a) * 0.1, 0.38 + Math.sin(a) * 0.1, 0.41], 0.01); }
  for (const y of [0.26, 0.6]) b.cyl(iron(), 0.022, 0.12, -0.29, y, 0.34, { n: 8 });
}
export function trunk(S, b) {
  const m = hide(0x7a5a40, 0.09), st = M.oak;
  b.box(m, 0.92, 0.4, 0.5, 0, 0, 0); soft(b, m, 0.94, 0.16, 0.52, 0, 0.4, 0, { r: 0.05, n: 3 });
  for (const x of [-0.3, 0.3]) b.box(st, 0.05, 0.565, 0.53, x, 0, 0, nb);
  b.box(st, 0.95, 0.04, 0.53, 0, 0.38, 0, nb); b.box(brass(), 0.08, 0.1, 0.02, 0, 0.35, 0.27, nb);
  if (fine()) { four((x, z) => { b.box(brass(), 0.08, 0.08, 0.08, x * 0.43, 0, z * 0.22, nb); }); both(s => b.box(M.leather, 0.03, 0.04, 0.16, s * 0.475, 0.28, 0, nb)); }
}
export function door(S, b) {
  const n = S.name, white = n === 'hospital' || (n === 'house' && (S.era === 40 || S.v.kind === 'care')), m = n === 'hut' ? paint(0x7a8870, 0.14) : white ? paint(0xfff8ee, 0.42) : n === 'house' && S.v.kind === 'hack' ? M.oak : M.walnut;
  b.box(black(), 1.06, 2.22, 0.02, 0, 0, -0.03, nb);
  b.box(m, 1.0, 2.18, 0.05, 0, 0, 0.02);
  both(s => b.box(m, 0.12, 2.3, 0.14, s * 0.57, 0, 0.03, { k: 0.9 })); b.box(m, 1.26, 0.13, 0.14, 0, 2.2, 0.03, { k: 0.9 });
  if (fine()) { b.box(m, 1.4, 0.06, 0.2, 0, 2.36, 0.05); b.box(m, 1.3, 0.05, 0.16, 0, 2.32, 0.04); }
  if (n === 'hut') { for (const y of [0.3, 1.05, 1.8]) b.box(m, 0.96, 0.14, 0.03, 0, y, 0.06, { k: 1.1 }); }
  else both(s => { raised(b, m, 0.3, 0.7, s * 0.22, 0.55, 0.045); raised(b, m, 0.3, 0.85, s * 0.22, 1.55, 0.045); });
  b.box(brass(), 0.05, 0.16, 0.01, 0.4, 0.95, 0.05, nb); ball(b, brass(), 0.03, 0.4, 1.03, 0.1, { n: 10 });
}
export function fireplace(S, b) {
  const n = S.name, k = S.v.kind, rough = n === 'castle' || n === 'cabinwood' || k === 'pub' || k === 'hack' || S.place === 'campus';
  const m = rough ? (n === 'castle' || n === 'cabinwood' ? M.stone : M.brick) : k === 'rich' || n === 'study' ? M.marble : n === 'bar' ? M.walnut : paint(0xf4ece0, 0.42);
  const shelf = rough ? M.walnut : n === 'study' ? M.darkmarble : m;
  b.box(rough ? M.stone : M.darkmarble, 2.3, 0.05, 1.0, 0, 0, 0.2);
  both(s => { b.box(m, 0.45, 1.0, 0.55, s * 0.775, 0, 0); if (!rough) { b.box(m, 0.5, 0.18, 0.6, s * 0.775, 0, 0.02); b.box(m, 0.3, 0.8, 0.06, s * 0.8, 0.18, 0.3); if (fine()) for (const f of [-0.07, 0, 0.07]) b.box(m, 0.025, 0.66, 0.02, s * 0.8 + f, 0.25, 0.335, { k: 0.8, bevel: 0 }); } });
  b.box(m, 2.0, 0.3, 0.55, 0, 1.0, 0);
  if (!rough && fine()) { raised(b, m, 0.7, 0.14, 0, 1.15, 0.275); b.box(m, 2.08, 0.04, 0.6, 0, 1.27, 0.03); }
  b.box(shelf, 2.24, 0.09, 0.68, 0, 1.31, 0.05);
  // firebox
  b.box(M.brick, 1.1, 1.0, 0.1, 0, 0, -0.2, { k: 0.15 }); both(s => b.box(M.brick, 0.06, 1.0, 0.5, s * 0.53, 0, 0.02, { k: 0.2, ry: s * 0.12 }));
  b.box(black(), 1.1, 0.04, 0.5, 0, 0.97, 0.02, nb);
  if (!rough) b.box(iron(), 1.16, 0.04, 0.03, 0, 0.98, 0.28, nb), both(s => b.box(iron(), 0.04, 1.0, 0.03, s * 0.56, 0.02, 0.28, nb));
  // grate, logs, embers
  b.box(G(0xff5a18, 1.6), 0.6, 0.04, 0.25, 0, 0.08, 0.08, nb);
  for (let i = 0; i < 3; i++) b.rod(P(0x2a1c14, 0.95), [-0.3 + i * 0.05, 0.16 + (i === 2 ? 0.08 : 0), 0.02 + i * 0.07], [0.3 - i * 0.04, 0.18 + (i === 2 ? 0.06 : 0), 0.1 - i * 0.03 + 0.05], 0.05, { n: 7 });
  if (fine()) { for (let i = -3; i <= 3; i++) b.box(iron(), 0.015, 0.16, 0.015, i * 0.1, 0.06, 0.24, nb); b.box(iron(), 0.7, 0.02, 0.02, 0, 0.2, 0.24, nb); both(s => { b.cyl(brass(), 0.015, 0.3, s * 0.4, 0.05, 0.3, { n: 6 }); ball(b, brass(), 0.035, s * 0.4, 0.37, 0.3, { n: 8 }); }); }
  if (scans() && n !== 'castle') {
    if (k === 'hack' || k === 'rich' || n === 'bar') { scan(b, 'r_vase2', -0.75, 1.4, 0.05, 0, 0.9); scan(b, 'r_books', 0.6, 1.4, 0.05, 0.1, 1); }
    else { scan(b, 'r_mantel', 0, 1.4, 0.08, 0, 1.5); both(s => candlestick(b, s * 0.8, 1.4, 0.08, 0.9)); }
  }
}

// ---- bars and counters
export function counter(S, b) {
  const lobby = S.name === 'hotel', w = M.walnut;
  b.box(w, 4.1, 0.95, 0.6, 0, 0.1, 0, { k: 0.9 }); b.box(M.ebony, 4.0, 0.1, 0.56, 0, 0, -0.02);
  b.box(lobby ? M.darkmarble : F('veneer', { alb: 0.1, rough: 0.7, grime: 0, macro: 0.06 }), 4.2, 0.065, 0.82, 0, 1.05, 0.05);
  if (fine()) b.box(w, 4.14, 0.04, 0.7, 0, 1.01, 0.03);
  for (let i = 0; i < 5; i++) { const x = -1.6 + i * 0.8; raised(b, w, 0.56, 0.62, x, 0.56, 0.3); if (lobby && fine()) b.box(M.marble, 0.44, 0.5, 0.02, x, 0.31, 0.315); }
  if (fine()) for (let i = 0; i <= 5; i++) b.box(w, 0.08, 0.92, 0.05, -2 + i * 0.8, 0.1, 0.32);
  if (!lobby) { cylz(b, brass(), 0.025, 4.1, 0, 0.2, 0.48, { ax: 'x', n: 8 }); if (fine()) for (const x of [-1.6, 0, 1.6]) b.rod(brass(), [x, 0.2, 0.48], [x, 0.25, 0.3], 0.015); }
  else if (fine()) { lathe(b, brass(), [[0.05, 0], [0.05, 0.01], [0.04, 0.04], [0.01, 0.06], [0, 0.07]], 0.8, 1.115, 0.2, { n: 10 }); tablelamp(b, -1.5, 1.115, 0, 1, brass()); }
}
export function bottles(S, b) {
  const w = M.walnut, r = S.rr;
  b.box(w, 3, 0.9, 0.36, 0, 0, 0.02, { k: 0.9 }); b.box(w, 3.04, 0.04, 0.4, 0, 0.9, 0.03);
  for (let i = 0; i < 4; i++) { raised(b, w, 0.56, 0.6, -1.1 + i * 0.733, 0.45, 0.2); knob(b, -1.1 + i * 0.733 + (i % 2 ? -0.3 : 0.3), 0.75, 0.2); }
  b.box(P(0x5a6066, 0.12, 1), 2.8, 1.3, 0.02, 0, 0.94, -0.14, nb);
  both(s => b.box(w, 0.1, 1.4, 0.3, s * 1.45, 0.94, 0)); b.box(w, 3.1, 0.14, 0.38, 0, 2.3, 0.02);
  if (fine()) b.box(G(0xffb060, 1.2), 2.7, 0.02, 0.03, 0, 2.27, 0.12, nb);
  const per = fine() > 1 ? 13 : fine() ? 9 : 6;
  for (let j = 0; j < 3; j++) {
    const y = 0.94 + j * 0.44; if (j) b.box(w, 2.8, 0.03, 0.26, 0, y - 0.03, 0);
    for (let i = 0; i < per; i++) if (r() > 0.12) bottle(b, r, -1.3 + (i + 0.5 + r.range(-0.15, 0.15)) * 2.6 / per, y, r.range(-0.04, 0.05));
  }
}

// ---- church
export function pew(S, b) {
  const w = S.v.kind === 'grand' ? M.walnut : F('veneer', { alb: 0.11, grime: 0.03, macro: 0.08, desat: 0.35, rough: 1.3 });
  b.box(w, 2.96, 0.05, 0.44, 0, 0.42, 0.02); b.box(w, 2.96, 0.5, 0.04, 0, 0.5, -0.2, { rx: -0.14 }); b.box(w, 3.0, 0.05, 0.08, 0, 0.99, -0.27);
  b.box(w, 2.9, 0.03, 0.12, 0, 0.68, -0.31, nb); // book rest behind
  const end = [[-0.32, 0], [0.26, 0], [0.26, 0.62], [0.2, 0.68], [0.02, 0.68], [-0.1, 0.74], [-0.16, 0.9], [-0.2, 1.06], [-0.3, 1.08], [-0.34, 1.0]];
  both(s => b.prism(w, end, 0.06, s * 1.5, 0, 0, { ry: -H }));
  b.box(w, 0.05, 0.42, 0.36, 0, 0, 0, nb);
  if (fine()) { b.box(w, 2.9, 0.06, 0.14, 0, 0.12, -0.5, nb); if (S.v.kind === 'grand') soft(b, velvet(0x7a3a34, 0.08), 2.8, 0.04, 0.36, 0, 0.47, 0.03, { r: 0.015, n: 2 }); }
}
export function altar(S, b) {
  const grand = S.v.kind === 'grand' || S.v.castle || S.name === 'hold', m = grand ? M.marble : M.walnut;
  b.box(m, 2.5, 0.12, 1.1, 0, 0, 0); b.box(m, 2.2, 0.8, 0.9, 0, 0.12, 0); b.box(m, 2.44, 0.1, 1.04, 0, 0.92, 0);
  for (let i = -1; i <= 1; i++) { if (grand) { b.box(M.darkmarble, 0.5, 0.56, 0.02, i * 0.7, 0.22, 0.455); archivolt(b, M.gilt, 0.5, 0.2, 0.04, 0.04, i * 0.7, 0.62, 0.47); } else raised(b, m, 0.52, 0.56, i * 0.7, 0.52, 0.45); }
  if (fine()) for (const x of [-1.05, -0.35, 0.35, 1.05]) b.cyl(m, 0.05, 0.8, x, 0.12, 0.47, { n: 10 });
  cover(b, linen(), 2.46, 1.06, 1.03, 0.22, 0, 0, { amp: 0.004, sides: [1, 1, 1, 1] });
  b.box(velvet(0x7a2a28, 0.1), 0.5, 0.006, 1.08, 0, 1.04, 0, nb); b.box(velvet(0x7a2a28, 0.1), 0.5, 0.6, 0.01, 0, 0.44, 0.56, nb);
  b.box(M.gilt, 0.05, 0.3, 0.01, 0, 0.6, 0.568, nb); b.box(M.gilt, 0.2, 0.05, 0.01, 0, 0.78, 0.568, nb);
  lathe(b, brass(), [[0.12, 0], [0.12, 0.04], [0.05, 0.1], [0.04, 0.16]], 0, 1.04, -0.25, { n: 10 });
  b.box(brass(), 0.05, 0.7, 0.04, 0, 1.18, -0.25); b.box(brass(), 0.38, 0.05, 0.04, 0, 1.62, -0.25);
  for (const x of [-0.95, -0.6, 0.6, 0.95]) candlestick(b, x, 1.04, -0.2, Math.abs(x) > 0.8 ? 1.3 : 1);
}

// ---- seating for travel
export function seat(S, b, o) {
  if (S.name === 'hall') { // airport beam seating
    const c = hide(S.place === 'kinakuta' ? 0x6a4a3a : 0x3a4450, 0.08);
    b.box(M.steel, 1.6, 0.06, 0.08, 0, 0.32, 0, nb); both(s => { b.box(M.steel, 0.05, 0.34, 0.06, s * 0.55, 0, 0, nb); b.box(M.steel, 0.06, 0.03, 0.55, s * 0.55, 0, 0, nb); });
    for (const i of [-1, 0, 1]) { soft(b, c, 0.47, 0.08, 0.46, i * 0.52, 0.4, 0.02, { r: 0.03, n: 2 }); soft(b, c, 0.47, 0.5, 0.08, i * 0.52, 0.46, -0.24, { r: 0.03, n: 2, rx: -0.2 }); }
    for (let i = 0; i < 4; i++) { b.box(chrome(), 0.03, 0.03, 0.36, (i - 1.5) * 0.52, 0.62, 0, nb); b.box(chrome(), 0.03, 0.2, 0.03, (i - 1.5) * 0.52, 0.42, 0.1, nb); }
    return;
  }
  const first = S.v.kind === 'first', c = first ? hide(0x8a6a50, 0.14) : F('velvet', { color: 0x56607a, alb: 0.09, grime: 0, macro: 0.05, scale: 0.5 }), shell = F('lining', { alb: 0.14, color: 0xb8bcc4 });
  const n = first ? 2 : 3, w = 1.5 / n, q = fine() > 1 ? 3 : 2;
  b.box(M.steel, 1.4, 0.06, 0.3, 0, 0.3, -0.02, nb); both(s => b.box(M.steel, 0.05, 0.32, 0.4, s * 0.5, 0, -0.02, nb));
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w;
    soft(b, c, w - 0.05, 0.13, 0.5, x, 0.36, 0.03, { r: 0.05, n: q });
    b.push(x, 0.44, -0.22, 0, -0.2);
    soft(b, c, w - 0.05, 0.74, 0.13, 0, 0, 0, { r: 0.05, n: q });
    if (fine()) { soft(b, shell, w - 0.16, 0.24, 0.03, 0, 0.3, -0.07, { r: 0.01, n: 2 }); b.box(c, w - 0.14, 0.18, 0.03, 0, 0.06, -0.07, { k: 0.75, bevel: 0 }); }
    soft(b, cloth(0xf0f0f0, 0.4), w * 0.55, 0.2, 0.145, 0, 0.55, 0.01, { r: 0.04, n: 2 });
    b.pop();
  }
  for (let i = 0; i <= n; i++) soft(b, shell, 0.05, 0.06, 0.4, (i - n / 2) * w, 0.62, 0, { r: 0.02, n: 2 });
}

// ---- lights and small things
export function desklamp(S, b) {
  if (['hut', 'lab', 'hospital', 'church'].includes(S.name)) {
    const m = P(0x2e3a30, 0.4, 0.3);
    b.cyl(m, 0.08, 0.025, 0, 0, 0, { n: 12 }); tube(b, m, [[0, 0.02, -0.03], [0, 0.3, -0.06], [0, 0.42, 0], [0, 0.4, 0.06]], 0.01, { n: 8 });
    lathe(b, m, [[0.1, 0.3], [0.09, 0.33], [0.03, 0.41], [0, 0.42]], 0, 0, 0.07, { n: 12 }); b.cyl(glow(), 0.085, 0.01, 0, 0.298, 0.07, { n: 10 }); return;
  }
  lathe(b, brass(), [[0.08, 0], [0.08, 0.015], [0.05, 0.03], [0.015, 0.05], [0.012, 0.36], [0, 0.37]], 0, 0, -0.03, { n: 12 });
  b.rod(brass(), [0, 0.36, -0.03], [0, 0.38, 0.04], 0.01);
  grid(b, P(0x1c5a34, 0.15), (u, v) => { const a = v * PI; return [(u - 0.5) * 0.28, 0.33 + Math.sin(a) * 0.07, 0.04 + Math.cos(a) * 0.07]; }, 1, 8);
  b.box(glow(0xffd8a0, 2), 0.25, 0.01, 0.1, 0, 0.325, 0.04, nb);
  if (fine()) b.rod(brass(), [0.06, 0.33, 0.06], [0.06, 0.24, 0.06], 0.003, { n: 3 });
}
export function phone(S, b) {
  const c = S.era === 90 ? P(0xb8b0a0, 0.45) : P(0x141414, 0.25);
  b.prism(c, [[-0.1, 0], [0.1, 0], [0.1, 0.04], [0.0, 0.1], [-0.1, 0.1]], 0.17, 0, 0, 0, { ry: -H });
  if (S.era === 90) { b.push(0, 0.075, 0.052, 0, 0.54); lay(b, 'keys', 0.08, 0.08, 0, 0, 0, { sub: [0, 0, 0.3, 1] }); b.pop(); }
  else { b.push(0, 0.072, 0.052, 0, 0.54); b.cyl(chrome(), 0.045, 0.008, 0, 0, 0, { n: 14 }); b.cyl(cream(), 0.018, 0.012, 0, 0, 0, { n: 8 }); b.pop(); }
  tube(b, c, [[-0.11, 0.12, -0.05], [-0.06, 0.15, -0.05], [0.06, 0.15, -0.05], [0.11, 0.12, -0.05]], 0.018, { n: 8, m: 6 });
  both(s => b.cyl(c, 0.035, 0.035, s * 0.11, 0.1, -0.05, { n: 10 }));
}
export function bowl(S, b) {
  const jp = S.v.kind === 'japan' || S.name === 'tokyo', c = jp ? P(0x3a1a14, 0.2) : S.name === 'castle' || S.name === 'hold' ? P(0x6a5038, 0.7) : P(0xc8c4b8, 0.3);
  if (S.name === 'tokyo' || S.v.kind === 'train') { lathe(b, P(0xd0ccc4, 0.2), [[0, 0], [0.08, 0], [0.14, 0.02], [0.13, 0.022], [0.07, 0.008], [0, 0.008]], 0, 0, 0, { n: 16 }); ball(b, P(S.rr.pick([0x8a5a30, 0x5a7a30, 0xa06040]), 0.7), 0.05, 0, 0.03, 0, { sy: 0.5, n: 8 }); if (fine()) { glass(b, 0.16, 0, -0.1, 0x5a1018); both(s => b.box(chrome(), 0.015, 0.006, 0.18, s * 0.18, 0, 0, nb)); } return; }
  lathe(b, c, [[0, 0], [0.045, 0], [0.05, 0.01], [0.085, 0.04], [0.09, 0.065], [0.084, 0.065], [0.07, 0.045], [0, 0.045]], 0, 0, 0, { n: seg(14, 8) });
  b.cyl(P(jp ? 0xd8d4c8 : 0x8a6a40, 0.8), 0.075, 0.01, 0, 0.048, 0, { n: 10 });
  if (jp && fine()) for (const d of [0, 0.015]) b.rod(M.oak, [-0.1, 0.07, 0.02 + d], [0.12, 0.07, -0.02 + d], 0.004, { n: 4 });
}
const CANDLES = [[-0.18, 0.724, -0.01], [-0.09, 0.732, -0.15], [-0.09, 0.734, 0.14], [0, 0.809, -0.01], [0.08, 0.731, -0.16], [0.08, 0.731, 0.14], [0.17, 0.723, -0.01]];
export function candelabra(b, x, y, z, s = 0.6) {
  if (!scans()) return candlestick(b, x, y, z, s * 1.6);
  scan(b, 'r_candles', x, y, z, 0, s); for (const [a, c, d] of CANDLES) ball(b, glow(0xffb050, 4), 0.012 * s * 1.5, x + a * s, y + (c + 0.02) * s, z + d * s, { n: 6, sy: 1.8 });
}
export function lantern(S, b) {
  if (S.name === 'bar' && S.era === 90) { b.cyl(P(0x8a3a20, 0.2), 0.045, 0.08, 0, 0, 0, { n: 10 }); ball(b, glow(0xffa040, 3), 0.03, 0, 0.09, 0, { n: 6 }); return; }
  if (S.name === 'castle') return candelabra(b, 0, 0, 0, 0.6);
  if (!scans()) return false;
  scan(b, 'r_lantern', 0, 0, 0, S.rr() * 6, 1.35); ball(b, glow(0xffb050, 4), 0.025, 0, 0.14, 0, { n: 8, sy: 1.5 });
}
const TIPS = [[-0.35, 0.38, 0.08], [-0.34, 0.38, -0.11], [-0.26, 0.38, -0.25], [-0.25, 0.38, 0.25], [-0.24, 0.457, -0.01], [-0.12, 0.457, -0.21], [-0.12, 0.457, 0.2], [-0.09, 0.38, -0.35], [-0.08, 0.38, 0.34], [0.06, 0.38, 0.34], [0.08, 0.38, -0.35], [0.1, 0.457, 0.2], [0.11, 0.457, -0.21], [0.23, 0.457, 0.01], [0.23, 0.38, 0.25], [0.25, 0.38, -0.25], [0.33, 0.38, 0.11], [0.34, 0.38, -0.09]];
// Brass chandelier whose body hangs around y, chained to `ceil`.
export function chandelier(b, x, y, z, s, ceil) {
  if (!scans()) return false;
  const y0 = y - 0.3 * s; scan(b, 'r_chand2', x, y0, z, 0, s);
  for (const [a, c, d] of TIPS) ball(b, glow(0xffc880, 4), 0.014 * s, x + a * s, y0 + (c + 0.015) * s, z + d * s, { n: 6, sy: 1.7 });
  const t = y0 + 1.03 * s; if (ceil > t) b.cyl(brass(), 0.012 * Math.max(1, s * 0.6), ceil - t, x, t, z, { n: 6 });
  if (fine()) lathe(b, paint(0xfff4e4, 0.45), [[0, -0.06], [0.2 * s, -0.04], [0.3 * s, 0]], x, ceil, z, { n: 16 });
  return true;
}
const HOMELY = new Set(['study', 'hotel', 'house', 'bar']);
export function pendant(S, b) {
  const n = S.name;
  if (HOMELY.has(n) && S.v.kind !== 'hack') {
    if (n === 'study') { if (chandelier(b, 0, -0.85, 0, 1.15, 0)) return; }
    if (n === 'bar') { b.cyl(black(), 0.008, 0.75, 0, -0.75, 0, { n: 4 }); lathe(b, G(0xffa850, 1.3), [[0.2, -0.95], [0.19, -0.9], [0.1, -0.8], [0.03, -0.75]], 0, 0, 0, { n: 12 }); lathe(b, brass(), [[0.05, -0.78], [0.03, -0.72], [0, -0.71]], 0, 0, 0, { n: 8 }); return; }
    b.cyl(brass(), 0.01, 0.65, 0, -0.65, 0, { n: 5 }); shade(b, 0.24, 0.2, 0.24, 0, -0.92, 0); lathe(b, brass(), [[0.08, -0.02], [0.1, 0]], 0, 0, 0, { n: 12 });
    for (let i = 0; i < 3; i++) { const a = i * 2.09; b.rod(brass(), [0, -0.62, 0], [Math.cos(a) * 0.2, -0.69, Math.sin(a) * 0.2], 0.006, { n: 4 }); }
    return;
  }
  if (scans() && ['hut', 'lab', 'jail', 'cabinwood'].includes(n)) { b.raw('lamp', 0, -1.1, 0, 0, 0.85); ball(b, glow(0xffd8a0, 4), 0.05, 0, -1.0, 0, { n: 8 }); return; }
  return false;
}
export function sconce(S, b) {
  if (S.name === 'castle') { b.box(iron(), 0.1, 0.3, 0.02, 0, -0.15, 0.01); tube(b, iron(), [[0, -0.1, 0], [0, -0.12, 0.15], [0, 0, 0.2]], 0.015, { n: 6 }); b.cyl(iron(), 0.05, 0.02, 0, 0, 0.2, { n: 8 }); candle(b, 0, 0.02, 0.2, 0.16, 0.022); return; }
  ball(b, brass(), 0.07, 0, 0, 0.01, { sy: 1.6, sz: 0.3, n: 10 });
  tube(b, brass(), [[0, -0.02, 0.02], [0, -0.08, 0.12], [0, 0.02, 0.2]], 0.012, { n: 8 });
  shade(b, 0.11, 0.07, 0.17, 0, 0.04, 0.2, 0xd8a878, 0.7);
}
export function radio(S, b) {
  if (!scans()) return false;
  b.box(M.oak, 1.0, 0.04, 0.6, 0, 0.76, 0); four((x, z) => b.box(M.oak, 0.05, 0.76, 0.05, x * 0.45, 0, z * 0.25));
  b.box(enamel(0x5a6040, 0.1), 0.6, 0.35, 0.4, 0, 0, 0);
  scan(b, 'r_radio', 0, 0.8, 0, 0, 1.4);
  tube(b, black(), [[0.3, 0.9, -0.2], [0.45, 0.5, -0.28], [0.4, 1.5, -0.29], [0.42, Math.min(3, S.ceil - 0.1), -0.29]], 0.008, { n: 10 });
}

// Scanned stand-ins: [piece, scale].
function pick(S, name) {
  const n = S.name, k = S.v.kind, grand = n === 'study' || n === 'hall' || k === 'lobby' || k === 'train' || n === 'castle';
  switch (name) {
    case 'sofa40': return grand ? ['r_sofa', 1.35] : ['r_sofa2', 0.85];
    case 'armchair40': return k === 'palace' ? ['r_dinechair', 1.15] : ['r_greenchair', 1.1];
    case 'chair40': return grand || n === 'house' || n === 'tokyo' ? ['r_dinechair', 1] : null;
    case 'sofa': return k === 'hack' ? null : ['r_sofa2', 0.85];
    case 'armchair': return k === 'hack' ? ['r_lounge', 0.9] : k === 'care' ? ['r_rocker', 1.05] : ['r_modchair', 1];
    case 'cabinet': return n === 'office' || n === 'hospital' || n === 'tokyo' ? null : S.era === 40 ? ['r_commode', 1.1] : ['r_sideboard', 0.8];
    case 'roses': return S.era === 40 ? ['r_vase', 1] : ['r_plant3', 1.6];
  }
  return null;
}
const swap = name => (S, b, o) => {
  const p = scans() && pick(S, name); if (!p) return name === 'chair40' ? chair(S, b) : false;
  scan(b, p[0], 0, 0, 0, 0, p[1]);
  if (name === 'cabinet') S.lastTop = top(p[0], p[1]);
};
export const FURNISH = {
  desk40: desk, longtable, chair40: swap('chair40'), roundtable, bed40: bed, cot, filecab, safe, trunk, door, fireplace, barcounter: counter, bottles, pew, altar, seat,
  desklamp, phone, bowl, lantern, bulb: pendant, sconce, radiopost: radio,
  sofa40: swap('sofa40'), armchair40: swap('armchair40'), sofa: swap('sofa'), armchair: swap('armchair'), cabinet: swap('cabinet'), roses: swap('roses'),
};
