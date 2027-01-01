// Level two: Hotel Aurel. Walnut, coffee carpet and tungsten practicals,
// cut open like a doll's house.
import { Chunks, Mesh, MAT, scalec, kit, NEUTRAL, bakeLamps } from './kit.js';
import { rng } from '../util.js';
import { hotelEnv } from './looks.js';
export { hotelEnv };

const ZB = -5.5, ZF = 3.0;
const BRASS = '#b48a48', WALNUT = '#5a3622', DARKW = '#3a2216', CREAM = '#b8a68a';
const PAL = {
  lobby: { wall: '#9a8468', wm: MAT.stone, trim: WALNUT, floor: MAT.marble, fc: '#a89a84', aux: 2, drape: '#6a4a30' },
  corridor: { wall: '#a08a6c', wm: MAT.paper, trim: WALNUT, floor: MAT.carpet, fc: NEUTRAL },
  atrium: { wall: '#8e7a62', wm: MAT.stone, trim: WALNUT, floor: MAT.marble, fc: '#a09480', aux: 1, drape: '#5a4632' },
  gallery: { wall: '#a48c6c', wm: MAT.paper, trim: WALNUT, floor: MAT.carpet, fc: NEUTRAL },
  mirror: { wall: '#4a3224', wm: MAT.panels, trim: DARKW, floor: MAT.dark, fc: '#3a302a', aux: 0 },
  shaft: { wall: '#5e5850', wm: MAT.concrete, trim: '#333', floor: MAT.cfloor, fc: '#55504a' },
  bar: { wall: '#5a3622', wm: MAT.panels, trim: DARKW, floor: MAT.parquet, fc: '#6e4a30', drape: '#5a3a22' },
  suite: { wall: '#9c8a72', wm: MAT.paper, trim: WALNUT, floor: MAT.parquet, fc: '#7a5638', drape: '#8a7660' },
};

// drum sconce in amber glass
function sconce(m, x, y, z, B, k = 1) {
  m.set(BRASS, MAT.brass); m.bevel(x - 0.07, y - 0.32, z, x + 0.07, y + 0.32, z + 0.04, 0.01, 'b'); m.box(x - 0.02, y - 0.02, z, x + 0.02, y + 0.02, z + 0.15);
  m.set('#ff9a48', MAT.glow, 1.8); m.cyl(x, y - 0.22, z + 0.24, 0.13, 0.13, 0.44, 12, false);
  m.set('#ffe0b0', MAT.glow, 3.5); m.cyl(x, y - 0.2, z + 0.24, 0.135, 0.135, 0.06, 12, false); m.cyl(x, y + 0.14, z + 0.24, 0.135, 0.135, 0.06, 12, false);
  m.set(BRASS, MAT.brass); m.cyl(x, y - 0.25, z + 0.24, 0.14, 0.14, 0.03, 12, 2); m.cyl(x, y + 0.22, z + 0.24, 0.14, 0.14, 0.03, 12, 2);
  B.lamp(m, x, y, z + 0.9, 5, 1.6 * k);
  B.wash(m, x, y, z + 0.03, 1.1, 2.0, 0.5 * k);
  B.glow(m, x, y, z + 0.45, 1.1, 0.35 * k);
}
function art(m, K, r, x, y, h, z, pick) {
  const k = 'art' + (pick ?? r.int(0, 7)), a = K.cards[k][4], w = h * a;
  m.set('#1e140e', MAT.wood); m.bevel(x - w / 2 - 0.07, y - h / 2 - 0.07, z, x + w / 2 + 0.07, y + h / 2 + 0.07, z + 0.07, 0.015, 'b');
  m.set('#c8bca8', MAT.matte); m.rect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, z + 0.075);
  const e = h * 0.08; K.card(m, k, x - w / 2 + e, y - h / 2 + e, x + w / 2 - e, y + h / 2 - e, z + 0.08);
  return w;
}
// flush walnut door in a panelled surround, with its number
function door(m, K, r, x, y, z, P, det) {
  m.set(P.trim, MAT.panels); m.bevel(x - 1.25, y, z, x + 1.25, y + 3.3, z + 0.12, 0.02, 'bd');
  m.set('#1a100a', MAT.matte); m.rect(x - 0.72, y, x + 0.72, y + 2.62, z + 0.125);
  m.set(scalec(P.trim, 1.25), MAT.wood2); m.bevel(x - 0.66, y + 0.01, z + 0.1, x + 0.66, y + 2.56, z + 0.16, 0.015, 'b');
  m.set('#b8b0a0', MAT.chrome); m.box(x + 0.46, y + 1.0, z + 0.16, x + 0.54, y + 1.22, z + 0.18); m.box(x + 0.32, y + 1.08, z + 0.2, x + 0.52, y + 1.11, z + 0.23); m.box(x + 0.49, y + 1.08, z + 0.16, x + 0.52, y + 1.11, z + 0.22);
  m.box(x - 0.015, y + 1.6, z + 0.16, x + 0.015, y + 1.63, z + 0.17);
  K.card(m, 'no' + r.int(0, 7), x + 0.8, y + 1.75, x + 1.2, y + 1.95, z + 0.13);
  if (det > 1) { m.set(scalec(P.trim, 0.6), MAT.matte); m.rect(x - 1.25, y + 2.8, x + 1.25, y + 2.82, z + 0.125); }
}
// soft pleated curtain
function drape(m, x0, x1, y0, y1, z, col, det) {
  m.set(col, MAT.velvet);
  const n = Math.max(4, Math.round((x1 - x0) / (det > 1 ? 0.07 : 0.2))), base = m.n, rows = 3;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
    const u = i / n, v = j / rows, ph = u * (x1 - x0) * 22, amp = 0.07 + 0.03 * (1 - v);
    const dz = Math.sin(ph) * amp, sl = Math.cos(ph) * amp * 22, l = Math.hypot(sl, 1);
    m.v(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z + dz, -sl / l, 0, 1 / l, (0.65 + 0.35 * (Math.sin(ph) * 0.5 + 0.5)) * (0.75 + 0.25 * v));
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i; m.idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
}
function windowBay(m, x, y0, y1, w, z, P, out, det, floor, ceil) {
  m.set([160, 138, 116], MAT.vista); m.rect(x - w / 2, y0, x + w / 2, y1, z + 0.02);
  m.set('#2a2420', MAT.iron);
  const n = Math.max(2, Math.round(w / 1.4));
  for (let i = 0; i <= n; i++) { const q = x - w / 2 + w * i / n; m.box(q - 0.04, y0, z, q + 0.04, y1, z + 0.12, 'b'); }
  m.box(x - w / 2, y0 - 0.06, z, x + w / 2, y0 + 0.04, z + 0.14, 'b'); m.box(x - w / 2, y1 - 0.04, z, x + w / 2, y1 + 0.06, z + 0.14, 'b');
  m.box(x - w / 2, y0 + (y1 - y0) * 0.72, z, x + w / 2, y0 + (y1 - y0) * 0.72 + 0.06, z + 0.1, 'b');
  const top = Math.min(ceil, y1 + 0.5);
  drape(m, x - w / 2 - 0.6, x - w / 2 + 0.35, floor, top, z + 0.3, P.drape, det);
  drape(m, x + w / 2 - 0.35, x + w / 2 + 0.6, floor, top, z + 0.3, P.drape, det);
  m.set(P.trim, MAT.wood); m.bevel(x - w / 2 - 0.8, top - 0.1, z, x + w / 2 + 0.8, top + 0.3, z + 0.5, 0.02, 'b');
  out.shafts.push([x, (y0 + y1) / 2, z, w, y1 - y0]);
}
function tableLamp(m, x, y, z, B, s = 1) {
  m.set('#c8b8a0', MAT.lacquer); m.lathe(x, y, z, [[0.08 * s, 0], [0.14 * s, 0.12 * s], [0.12 * s, 0.28 * s], [0.03 * s, 0.4 * s]], 10);
  m.set('#ffc890', MAT.glow, 1.6); m.cyl(x, y + 0.36 * s, z, 0.24 * s, 0.19 * s, 0.3 * s, 14, false);
  B.lamp(m, x, y + 0.6, z + 0.4, 4.5, 1.5); B.glow(m, x, y + 0.5 * s, z + 0.3, 1.0, 0.35);
}
function floorLamp(m, x, y, z, B) {
  m.set(BRASS, MAT.brass); m.cyl(x, y, z, 0.18, 0.16, 0.04, 12); m.cyl(x, y, z, 0.018, 0.018, 1.5, 6, false);
  m.set('#ffc890', MAT.glow, 1.6); m.cyl(x, y + 1.4, z, 0.3, 0.25, 0.4, 16, false);
  if (B) { B.lamp(m, x, y + 1.6, z + 0.4, 5, 1.6); B.glow(m, x, y + 1.6, z + 0.4, 1.2, 0.35); }
}
function put(m, K, k, x, y, z, ry = 0, s = 1, o = {}) {
  if (!K.put(m, k, x, y, z, { ry, s, ...o })) { const d = K.size(k); m.set(WALNUT, MAT.wood); m.box(x - d[0] * s / 2, y, z - d[2] * s / 2, x + d[0] * s / 2, y + d[1] * s, z + d[2] * s / 2); }
}
// recessed coffer with a drum pendant; s=-1 hangs from a ceiling
function coffer(m, x, y, z, w, d, B, s = -1) {
  const Y = v => y + s * v, box = (a, b, c, e, f, g) => m.box(a, Math.min(Y(b), Y(f)), c, e, Math.max(Y(b), Y(f)), g);
  const hh = s < 0 ? 0.35 : 0.03;
  m.set(CREAM, MAT.plaster);
  box(x - w / 2 - 0.3, 0, z - d / 2 - 0.3, x + w / 2 + 0.3, hh, z - d / 2); box(x - w / 2 - 0.3, 0, z + d / 2, x + w / 2 + 0.3, hh, z + d / 2 + 0.3);
  box(x - w / 2 - 0.3, 0, z - d / 2, x - w / 2, hh, z + d / 2); box(x + w / 2, 0, z - d / 2, x + w / 2 + 0.3, hh, z + d / 2);
  m.set('#ffcf98', MAT.glow, 0.55);
  if (s < 0) m.quad([x - w / 2, y - 0.02, z - d / 2], [x + w / 2, y - 0.02, z - d / 2], [x + w / 2, y - 0.02, z + d / 2], [x - w / 2, y - 0.02, z + d / 2], [0, -1, 0]);
  else m.top(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + 0.02);
  const R = Math.min(w, d) * 0.32;
  const q = s < 0 ? 1 : 0.1;
  m.set('#ffb070', MAT.glow, 1.7); m.cyl(x, Math.min(Y(0.12 * q), Y(0.42 * q)), z, R, R, 0.3 * q, 20, 2);
  m.set(DARKW, MAT.wood); m.cyl(x, Math.min(Y(0.42 * q), Y(0.45 * q + 0.01)), z, R * 0.3, R * 0.3, 0.03, 12, 2);
  B.lamp(m, x, Y(1.2), z, 7, 2.4);
}

export function chandelierMesh(s = 1) {
  // tiered drum pendant
  const m = new Mesh(1200);
  m.set(BRASS, MAT.brass); m.cyl(0, -1.5 * s, 0, 0.025, 0.025, 1.5 * s, 6, false); m.cyl(0, -0.08, 0, 0.25, 0.3, 0.08, 16, 2);
  for (const [R, y, h, e] of [[1.25, -1.95, 0.5, 0.8], [0.9, -2.35, 0.45, 1.1], [0.5, -2.7, 0.4, 1.5]]) {
    m.set('#ffb878', MAT.glow, e); m.cyl(0, y * s, 0, R * s, R * s, h * s, 28, 2);
    m.set(BRASS, MAT.brass); m.cyl(0, y * s - 0.02, 0, R * s + 0.015, R * s + 0.015, 0.04, 28, false); m.cyl(0, (y + h) * s - 0.02, 0, R * s + 0.015, R * s + 0.015, 0.04, 28, false);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; m.at(Math.cos(a) * R * s, y * s, Math.sin(a) * R * s, -a); m.box(-0.012, 0, -0.015, 0.012, h * s, 0.015); m.pop(); }
  }
  m.set(BRASS, MAT.brass); m.lathe(0, -3.0 * s, 0, [[0, 0], [0.08, 0.15], [0.12, 0.3]], 10);
  return m;
}

export function buildHotel(L, det, seed) {
  const r = rng(seed + 202), C = new Chunks(40), K = kit('hotel');
  const out = { chunks: C, lights: [], glows: [], dyn: [], env: hotelEnv(), shafts: [], swingers: [], floaters: [], backdrop: [], washes: [], blobs: [], crowd: [], cones: [] };
  const lamps = [];
  let box = null;
  const W = (m, x, y, z) => { const t = m.m; return t ? [t[0] * x + t[1] * y + t[2] * z + t[3], t[4] * x + t[5] * y + t[6] * z + t[7], t[8] * x + t[9] * y + t[10] * z + t[11]] : [x, y, z]; };
  const B = {
    lamp: (m, x, y, z, R, p) => lamps.push([...W(m, x, y, z), R, p, box]),
    wash: (m, x, y, z, w, h, a) => out.washes.push([...W(m, x, y, z), w, h, 1.0, 0.55, 0.25, a]),
    glow: (m, x, y, z, s, a) => out.glows.push([...W(m, x, y, z), s, 1.0, 0.6, 0.3, a]),
  };
  const step = det > 1 ? 0.8 : det ? 1.4 : 4;
  const zoneOf = b => L.zones.find(z => z.k !== 'corridor' && b.x1 > z.x0 - 2.1 && b.x0 < z.x1 + 2.1 && b.y1 > z.y0 - 2.1 && b.y0 < z.y1 + 2.1) || L.zones.find(z => b.x1 > z.x0 && b.x0 < z.x1);
  const D = ZF - ZB;

  // ---- structure
  for (const b of L.boxes) {
    const m = C.at((b.x0 + b.x1) / 2), z = zoneOf(b), P = PAL[z?.k] || PAL.corridor, w = b.x1 - b.x0, h = b.y1 - b.y0;
    if (b.m === 'hfloor' || b.m === 'hceil' || b.m === 'wall') {
      m.set('#1a120d', MAT.poche); m.rect(b.x0, b.y0, b.x1, b.y1, ZF);
      m.set('#6a4c2c', MAT.brass, 0.08);
      const e = 0.05;
      if (b.m === 'hfloor') m.rect(b.x0, b.y1 - e, b.x1, b.y1, ZF + 0.01);
      if (b.m === 'hceil') m.rect(b.x0, b.y0, b.x1, b.y0 + e, ZF + 0.01);
      if (b.m === 'wall') { m.rect(b.x0, b.y0, b.x0 + e, b.y1, ZF + 0.01); m.rect(b.x1 - e, b.y0, b.x1, b.y1, ZF + 0.01); }
      const room = L.rooms.find(q => q.x0 === z?.x0 && q.y0 === z?.y0);
      if (b.m === 'hfloor') { m.set(P.fc, P.floor, 0, P.aux || 0); m.patch([b.x0, b.y1, ZF], [w, 0, 0], [0, 0, -D], step); }
      if (b.m === 'hceil') {
        if (room && room.cycle.includes(2)) m.set(P.fc, P.floor, 0, P.aux || 0); else m.set(scalec(CREAM, 0.7), MAT.plaster);
        m.patch([b.x0, b.y0, ZB], [w, 0, 0], [0, 0, D], step);
      }
      if (b.m === 'wall') {
        const L1 = L.rooms.find(q => q.x0 === b.x1 && b.y0 >= q.y0 - 0.1 && b.y1 <= q.y1 + 0.1), R1 = L.rooms.find(q => q.x1 === b.x0 && b.y0 >= q.y0 - 0.1 && b.y1 <= q.y1 + 0.1);
        const side = (rm, g) => (rm && rm.cycle.includes(g) ? m.set(P.fc, P.floor, 0, 0) : m.set(P.wall, P.wm));
        side(L1, 3); m.patch([b.x1, b.y0, ZF], [0, 0, -D], [0, h, 0], step);
        side(R1, 1); m.patch([b.x0, b.y0, ZB], [0, 0, D], [0, h, 0], step);
        m.set(P.trim, MAT.wood); m.box(b.x0, b.y0, ZB, b.x1, b.y1, ZF, 'fblr');
        m.set(DARKW, MAT.wood);
        if (b.y0 > (z?.y0 ?? 0) + 1) m.bevel(b.x0 - 0.08, b.y0 - 0.12, ZB, b.x1 + 0.08, b.y0 + 0.25, ZF + 0.02, 0.02);
      }
      if (b.m !== 'wall') { m.set('#1a120d', MAT.poche); m.box(b.x0, b.y0, ZB, b.x1, b.y1, ZF, 'fbtd'); }
    } else if (b.m === 'hledge') {
      m.set(DARKW, MAT.panels); m.bevel(b.x0, b.y0, ZB, b.x1, b.y1, 1.6, 0.04);
      m.set(BRASS, MAT.brass); m.box(b.x0 - 0.04, b.y0 - 0.02, ZB, b.x1 + 0.04, b.y0 + 0.12, 1.64);
    } else if (b.m === 'grate') {
      m.set('#4a4642', MAT.plate); m.box(b.x0, b.y1 - 0.08, -2.4, b.x1, b.y1, 1.4);
      m.set('#2e2b28', MAT.iron); m.box(b.x0, b.y0, 1.3, b.x1, b.y1 - 0.08, 1.4); m.box(b.x0, b.y0, -2.4, b.x1, b.y1 - 0.08, -2.3);
      m.set('#9a7a30', MAT.matte); m.box(b.x0, b.y1 - 0.1, 1.4, b.x1, b.y1 - 0.04, 1.42);
      m.set('#2e2b28', MAT.iron);
      for (const x of [b.x0 + 0.3, b.x1 - 0.3]) { m.beam([x, b.y0, 1.2], [x, b.y0 - 1.8, ZB], 0.1); m.beam([x, b.y0 + 0.1, -2.4], [x, b.y0 + 0.1, ZB], 0.1); m.box(x - 0.03, b.y1, -2.4, x + 0.03, b.y1 + 1, -2.34); }
      m.box(b.x0, b.y1 + 1, -2.4, b.x1, b.y1 + 1.05, -2.34); m.box(b.x0, b.y1 + 0.5, -2.39, b.x1, b.y1 + 0.53, -2.35);
    } else if (b.m === 'mezz') {
      m.set(DARKW, MAT.wood); m.bevel(b.x0, b.y0 - 0.15, ZB, b.x1, b.y1, 1.4, 0.03);
      m.set(BRASS, MAT.brass); m.box(b.x0, b.y1 + 1, -2.4, b.x1, b.y1 + 1.06, -2.32); for (let x = b.x0; x <= b.x1; x += det > 1 ? 0.25 : 1) m.box(x, b.y1, -2.37, x + 0.025, b.y1 + 1, -2.345);
      m.set('#ffb070', MAT.glow, 1.5); m.box(b.x0 + 0.1, b.y0 - 0.17, 1.2, b.x1 - 0.1, b.y0 - 0.15, 1.3);
      m.set(DARKW, MAT.wood); for (const x of [b.x0 + 0.3, b.x1 - 0.3]) m.box(x - 0.15, b.y1 - 3.6, -2.6, x + 0.15, b.y0, -2.3);
    } else if (b.m === 'table') { // a tall sideboard
      const fy = b.y1 - 1.8;
      m.set(DARKW, MAT.panels); m.bevel(b.x0 + 0.1, fy, -2.2, b.x1 - 0.1, b.y1 - 0.08, -1.0, 0.03, 'd');
      m.set('#2a2420', MAT.dark); m.bevel(b.x0, b.y1 - 0.1, -2.3, b.x1, b.y1, 1.2, 0.03);
      m.set(BRASS, MAT.brass); for (const x of [b.x0 + 0.3, b.x1 - 0.3]) m.cyl(x, fy, 0.9, 0.05, 0.05, 1.7, 8);
      m.box(b.x0, b.y1 - 0.14, 1.15, b.x1, b.y1 - 0.1, 1.21);
    }
  }

  // ---- dressing per zone
  for (const z of L.zones) {
    const P = PAL[z.k], w = z.x1 - z.x0, h = z.y1 - z.y0, m = C.at((z.x0 + z.x1) / 2), cx = (z.x0 + z.x1) / 2;
    const room = L.rooms.find(q => q.x0 === z.x0 && q.y0 === z.y0), flip = room && room.cycle.includes(2);
    box = [z.x0 - 0.1, z.y0 - 0.1, z.x1 + 0.1, z.y1 + 0.1];
    m.aoFn = (x, y) => { const d = Math.min(x - z.x0, z.x1 - x, y - z.y0, z.y1 - y); return 0.5 + 0.5 * Math.min(1, Math.max(0, d) / 2.5); };
    m.set(P.wall, P.wm); m.grid(z.x0, z.y0, z.x1, z.y1, ZB, step);
    m.aoFn = null;
    // run fn upside down against the ceiling
    const over = fn => { m.push([-1, 0, 0, z.x0 + z.x1, 0, -1, 0, z.y0 + z.y1, 0, 0, 1, 0]); fn(); m.pop(); };
    const skirt = () => { m.set(DARKW, MAT.wood); m.box(z.x0, z.y0, ZB, z.x1, z.y0 + 0.18, ZB + 0.05, 'bd'); };
    const light = (x, y, k = 1, rad = 14) => out.lights.push([x, y, -0.5, rad, 2.2 * k, 1.35 * k, 0.7 * k]);
    const seat = (x, zz = ZB + 1.4) => {
      put(m, K, r() < 0.5 ? 'armchair' : 'chair', x - 1.1, z.y0, zz, 0.7); put(m, K, 'chair', x + 1.1, z.y0, zz, -0.7);
      put(m, K, 'side', x, z.y0, zz - 0.1, 0, 0.8);
      out.blobs.push([x, z.y0 + 0.02, zz, 2.2, 1.1, 0.5]);
    };

    if (z.k !== 'shaft') {
      skirt(); if (flip) over(skirt);
      else { m.set(scalec(CREAM, 0.8), MAT.plaster); m.box(z.x0, z.y1 - 0.3, ZB, z.x1, z.y1, ZB + 0.5, 'bt'); m.set('#ffb070', MAT.glow, 1.2); m.box(z.x0, z.y1 - 0.34, ZB + 0.05, z.x1, z.y1 - 0.3, ZB + 0.15); for (let x = z.x0 + 2; x < z.x1; x += 4) B.lamp(m, x, z.y1 - 0.8, ZB + 0.8, 5, 0.9); }
    }

    if (z.k === 'corridor') {
      const n = Math.max(1, Math.round((w - 4) / 4.5));
      for (let i = 0; i < n; i++) {
        const x = z.x0 + 2 + (i + 0.5) * (w - 4) / n;
        door(m, K, r, x - 0.6, z.y0, ZB, P, det); sconce(m, x + 1.3, z.y0 + 2.2, ZB, B);
        coffer(m, x, z.y1, -1.2, 2.2, 2.2, B);
      }
      light(cx, z.y0 + 3, 0.6, 10);
      continue;
    }
    if (z.k === 'shaft') {
      m.set('#2a2826', MAT.iron);
      for (const x of [z.x0 + 9.6, z.x0 + 11.4]) m.box(x, z.y0, ZB + 0.3, x + 0.12, z.y1, ZB + 0.5);
      for (let i = 0; i < 4; i++) m.box(z.x0 + 10.2 + i * 0.2, z.y0, ZB + 1.2, z.x0 + 10.23 + i * 0.2, z.y1, ZB + 1.23);
      for (let y = z.y0 + 2; y < z.y1; y += 4) {
        m.set('#3a3632', MAT.iron); m.box(z.x0, y, ZB, z.x1, y + 0.3, ZB + 0.3, 'b');
        m.set('#ffb060', MAT.glow, 3); m.box(z.x1 - 0.25, y + 1, -1, z.x1, y + 1.4, -0.7);
        out.lights.push([z.x1 - 2, y + 1, 0, 10, 1.6, 0.95, 0.45]); B.lamp(m, z.x1 - 1.5, y + 1, -2.5, 8, 1.5);
      }
      m.set('#6a645c', MAT.metal); for (let i = 0; i < 3; i++) m.cyl(z.x0 + 1 + i * 0.4, z.y0, ZB + 0.5, 0.12, 0.12, h, 8, false);
      m.set('#4a4640', MAT.plate); m.bevel(z.x0 + 9.8, z.y0 + 6, ZB + 0.8, z.x0 + 11.3, z.y0 + 8.8, ZB + 1.6, 0.04);
      continue;
    }

    const bays = Math.max(2, Math.round(w / (z.k === 'gallery' ? 5 : 6))), bw = w / bays;
    for (let i = 0; i <= bays; i++) {
      const x = Math.min(z.x1 - 0.3, Math.max(z.x0 + 0.3, z.x0 + i * bw));
      if (z.k === 'gallery') continue;
      const stone = z.k === 'lobby' || z.k === 'atrium';
      m.set(stone ? '#b0a088' : DARKW, stone ? MAT.marble : MAT.wood2); m.bevel(x - 0.3, z.y0, ZB, x + 0.3, z.y1, ZB + 0.4, 0.03, 'btd');
      m.set(BRASS, MAT.brass); m.box(x - 0.02, z.y0, ZB + 0.4, x + 0.02, z.y1, ZB + 0.42);
      if (i > 0 && i < bays && !room) { m.set(scalec(CREAM, 0.8), MAT.plaster); m.box(x - 0.25, z.y1 - 0.45, ZB, x + 0.25, z.y1, ZF, 'tb'); }
    }
    for (let i = 0; i < bays; i++) {
      const x = z.x0 + (i + 0.5) * bw;
      switch (z.k) {
        case 'lobby':
          if (i === 3) { // reception wall
            m.set(WALNUT, MAT.panels); m.box(x - bw / 2 + 0.3, z.y0, ZB, x + bw / 2 - 0.3, z.y1, ZB + 0.1, 'btd');
            K.card(m, 'recep', x - 1.8, z.y0 + 4.2, x + 1.8, z.y0 + 4.8, ZB + 0.12, { em: 0.4 });
            m.set('#ffc080', MAT.glow, 1.0); for (let k = -2; k <= 2; k++) m.box(x + k * 0.9 - 0.03, z.y0 + 5.5, ZB + 0.1, x + k * 0.9 + 0.03, z.y1 - 1, ZB + 0.14);
            B.lamp(m, x, z.y0 + 6, ZB + 1.5, 7, 1.5);
          } else if (i % 2 === 0) { windowBay(m, x, z.y0 + 0.6, z.y1 - 1.6, 3.6, ZB, P, out, det, z.y0, z.y1); if (i) seat(x); B.lamp(m, x, z.y0 + 4, ZB + 2, 8, 1.0); }
          else {
            art(m, K, r, x, z.y0 + 3.6, 2.6, ZB, i === 1 ? 4 : 6); sconce(m, x - 2, z.y0 + 3, ZB, B); sconce(m, x + 2, z.y0 + 3, ZB, B);
            put(m, K, 'console', x, z.y0, ZB + 0.45, 0, 1.3); put(m, K, 'vase', x - 0.5, z.y0 + 1.23, ZB + 0.45); tableLamp(m, x + 0.5, z.y0 + 1.23, ZB + 0.45, B);
            put(m, K, 'plant', x + 2.1, z.y0, ZB + 0.9, r() * 6, 1.8);
          }
          break;
        case 'suite':
          if (i === 1 || i === 2) { windowBay(m, x, z.y0 + 0.4, z.y1 - 1.4, 4.2, ZB, P, out, det, z.y0, z.y1); B.lamp(m, x, z.y0 + 4, ZB + 2, 8, 1.0); }
          if (i === 1) { put(m, K, 'sofa', x, z.y0, ZB + 1.3, 0, 1.3); put(m, K, 'ottoman', x, z.y0, ZB + 2.6); floorLamp(m, x - 1.8, z.y0, ZB + 1.1, B); put(m, K, 'case', x + 1.8, z.y0, ZB + 1.6, 0.4, 1.2); }
          if (i === 2) seat(x);
          if (i === 0 || i === 4) {
            put(m, K, 'cabinet', x, z.y0 + 0.1, ZB + 0.4, 0, 1.2); art(m, K, r, x, z.y0 + 2.8, 1.8, ZB); tableLamp(m, x - 0.9, z.y0 + 0.92, ZB + 0.4, B); put(m, K, i ? 'bust' : 'clock', x + 0.7, z.y0 + 0.92, ZB + 0.4, -0.3, i ? 1.2 : 1.6);
            sconce(m, x, z.y0 + 5.5, ZB, B, 0.7);
          }
          if (i === 3) { // bed against a panelled headboard wall
            m.set(WALNUT, MAT.panels); m.box(x - bw / 2 + 0.3, z.y0, ZB, x + bw / 2 - 0.3, z.y0 + 4, ZB + 0.1, 'bd');
            m.set('#6a5a4a', MAT.velvet); m.bevel(x - 1.4, z.y0, ZB + 0.1, x + 1.4, z.y0 + 1.6, ZB + 0.3, 0.06);
            m.set(DARKW, MAT.wood); m.bevel(x - 1.2, z.y0, ZB + 0.3, x + 1.2, z.y0 + 0.3, ZB + 2.8, 0.03);
            m.set('#cfc6b8', MAT.cloth); m.bevel(x - 1.15, z.y0 + 0.3, ZB + 0.3, x + 1.15, z.y0 + 0.65, ZB + 2.75, 0.1);
            m.set('#7a5a40', MAT.velvet); m.bevel(x - 1.18, z.y0 + 0.28, ZB + 1.9, x + 1.18, z.y0 + 0.68, ZB + 2.78, 0.08);
            m.set('#d8d0c4', MAT.cloth); for (const s of [-0.55, 0.55]) m.ball(x + s, z.y0 + 0.8, ZB + 0.6, 0.45, 0.18, 0.25, 10, 6);
            for (const s of [-1.9, 1.9]) { m.set(DARKW, MAT.wood); m.bevel(x + s - 0.35, z.y0, ZB + 0.2, x + s + 0.35, z.y0 + 0.6, ZB + 0.8, 0.02); tableLamp(m, x + s, z.y0 + 0.6, ZB + 0.5, B); }
            art(m, K, r, x, z.y0 + 2.8, 1.3, ZB + 0.1, 2);
          }
          break;
        case 'gallery': {
          const run = () => {
            door(m, K, r, x - 1.0, z.y0, ZB, P, det); sconce(m, x + 0.75, z.y0 + 2.2, ZB, B);
            art(m, K, r, x + 1.75, z.y0 + 2.0, 1.0, ZB, r.pick([1, 4, 6]));
            m.set(P.trim, MAT.panels); m.box(x - bw / 2, z.y0 + 3.3, ZB, x + bw / 2, z.y0 + 3.5, ZB + 0.14, 'b');
          };
          run(); if (flip) over(run);
          break;
        }
        case 'atrium':
          for (let y = z.y0 + 1.5; y < z.y1 - 9; y += 6) { windowBay(m, x, y, y + 4.4, 2.8, ZB, P, out, det, y - 0.6, y + 5); B.lamp(m, x, y + 2, ZB + 2, 8, 1.2); }
          if (i !== 1) { art(m, K, r, x, z.y1 - 3.4, 2.2, ZB); sconce(m, x, z.y1 - 5.6, ZB, B); }
          break;
        case 'mirror': {
          // tall bronze-framed mirrors, lit from their reveals
          const cy = (z.y0 + z.y1) / 2, mw = bw / 2 - 1.1, mh = 3.6;
          m.set('#ffb878', MAT.glow, 1.6); m.rect(x - mw - 0.12, cy - mh - 0.12, x + mw + 0.12, cy + mh + 0.12, ZB + 0.02);
          m.set(BRASS, MAT.brass); m.bevel(x - mw, cy - mh, ZB, x + mw, cy + mh, ZB + 0.15, 0.03, 'b');
          m.set('#a08a70', MAT.mirror);
          const hw = mw - 0.1, hh = mh - 0.1;
          m.face([x - hw, cy - hh, ZB + 0.17], [x + hw, cy - hh, ZB + 0.17], [x + hw, cy + hh, ZB + 0.17], [x - hw, cy + hh, ZB + 0.17], -hw, -hh, hw, hh, [0, 0, 1]);
          B.lamp(m, x, cy, ZB + 2.5, 9, 1.8);
          sconce(m, x + bw / 2, cy - 1.5, ZB + 0.4, B); sconce(m, x + bw / 2, cy + 1.5, ZB + 0.4, B);
          break;
        }
        case 'bar':
          if (i < 3) { // back bar
            const a = x - bw / 2 + 0.5, b = x + bw / 2 - 0.5;
            m.set('#c87a38', MAT.glow, 0.45); m.rect(a, z.y0 + 1.3, b, z.y0 + 4.3, ZB + 0.03);
            const sw = (b - a) / 2;
            for (let k = 0; k < 2; k++) K.card(m, 'bottles', a + k * sw, z.y0 + 1.3, a + (k + 1) * sw, z.y0 + 4.3, ZB + 0.2, { em: 0.5, flip: (i + k) % 2 });
            m.set(DARKW, MAT.wood); for (let s = 0; s <= 3; s++) m.box(a - 0.1, z.y0 + 1.24 + s, ZB, b + 0.1, z.y0 + 1.32 + s, ZB + 0.4, 'b');
            m.box(a - 0.1, z.y0, ZB, b + 0.1, z.y0 + 1.24, ZB + 0.5, 'bd');
            m.set('#ffb060', MAT.glow, 2); for (let s = 1; s <= 3; s++) m.box(a, z.y0 + 1.22 + s, ZB + 0.3, b, z.y0 + 1.24 + s, ZB + 0.36);
            B.lamp(m, x, z.y0 + 2.8, ZB + 1.5, 7, 1.8);
            if (i === 1) K.card(m, 'bar', x - 2, z.y0 + 5.2, x + 2, z.y0 + 6.03, ZB + 0.03, { em: 0.8 });
            else sconce(m, x, z.y0 + 5.8, ZB, B);
          } else {
            windowBay(m, x, z.y0 + 4.4, z.y1 - 1.2, 3.4, ZB, P, out, det, z.y0 + 3.6, z.y1);
            art(m, K, r, x, z.y0 + 2.0, 1.3, ZB); sconce(m, x - 1.8, z.y0 + 2.1, ZB, B, 0.8); sconce(m, x + 1.8, z.y0 + 2.1, ZB, B, 0.8);
            if (i === bays - 1) seat(x);
          }
          break;
      }
    }
    if (z.k === 'gallery' && flip) { m.set(P.trim, MAT.panels); m.patch([z.x0, z.y0 + 3.5, ZB + 0.06], [w, 0, 0], [0, h - 7, 0], step); }
    if (z.k === 'bar') {
      const d = L.decor.find(q => q.k === 'barcounter'), a = d.x - 9, b = d.x + 3;
      m.set(WALNUT, MAT.panels); m.bevel(a, z.y0, -3.6, b, z.y0 + 1.1, -2.9, 0.03, 'd');
      m.set('#2a2420', MAT.dark); m.bevel(a - 0.1, z.y0 + 1.1, -3.7, b + 0.1, z.y0 + 1.18, -2.7, 0.02);
      m.set('#ffb060', MAT.glow, 1.6); m.box(a, z.y0 + 1.06, -2.9, b, z.y0 + 1.09, -2.86);
      m.set(BRASS, MAT.brass); m.tube([[a, z.y0 + 0.25, -2.7], [b, z.y0 + 0.25, -2.7]], 0.03, 0.03, 6);
      for (let x = a + 1; x < b; x += 1.5) { put(m, K, 'stool', x, z.y0, -2.3, r() * 6, 1.05); if (r() < 0.5) { m.set('#c88a40', MAT.glow, 0.5); m.cyl(x + 0.3, z.y0 + 1.18, -3.0, 0.04, 0.05, 0.12, 8); } }
      for (let x = a + 1.5; x < b; x += 3) { m.set(BRASS, MAT.brass); m.cyl(x, z.y0 + 3.2, -3.2, 0.01, 0.01, h - 3.2, 4, false); m.set('#ffc890', MAT.glow, 2.5); m.ball(x, z.y0 + 3.1, -3.2, 0.18, 0.18, 0.18, 12, 8); B.glow(m, x, z.y0 + 3.1, -3.0, 1.0, 0.4); }
      if (det) out.crowd.push({ x0: a + 4, x1: a + 4.01, y: z.y0, z: -4.3, v: 0, ph: 0, k: 1, yaw: 0.3 });
    }
    if (z.k === 'lobby') {
      const d = L.decor.find(q => q.k === 'desk');
      m.set(WALNUT, MAT.panels); m.bevel(d.x - 3, 0, -3.8, d.x + 3, 1.1, -3.0, 0.03, 'd');
      m.set(CREAM, MAT.marble); m.bevel(d.x - 3.1, 1.1, -3.9, d.x + 3.1, 1.2, -2.9, 0.02);
      m.set('#ffb060', MAT.glow, 1.5); m.box(d.x - 3, 0.02, -3.0, d.x + 3, 0.06, -2.97);
      tableLamp(m, d.x - 2.2, 1.2, -3.4, B); tableLamp(m, d.x + 2.2, 1.2, -3.4, B); put(m, K, 'vase', d.x + 1.2, 1.2, -3.4);
      if (det) { out.crowd.push({ x0: d.x - 0.5, x1: d.x - 0.49, y: 0, z: -4.5, v: 0, ph: 0, k: 4, yaw: 0.2 }); out.crowd.push({ x0: 5, x1: 16, y: 0, z: -3.0, v: 1.1, ph: 0.3, k: 3 }); }
      // luggage trolley
      m.set(BRASS, MAT.brass); const tx = 8.5, tz = -2.6;
      for (const s of [-0.6, 0.6]) m.cyl(tx + s, 0.2, tz, 0.025, 0.025, 1.8, 6); m.tube([[tx - 0.6, 2, tz], [tx, 2.3, tz], [tx + 0.6, 2, tz]], 0.025, 0.025, 6);
      m.set('#4a1c18', MAT.velvet); m.box(tx - 0.7, 0.15, tz - 0.35, tx + 0.7, 0.25, tz + 0.35); put(m, K, 'case', tx, 0.25, tz, 0.1, 1.1);
    }
    if (z.k === 'atrium') { // a great clock on the back wall
      const cy = z.y1 - 3.2;
      (out.clocks ||= []).push({ x: cx, y: cy, z: ZB + 0.6 });
      m.at(cx, cy, ZB + 0.3, 0, 1, 0, Math.PI / 2); m.set(BRASS, MAT.brass); m.cyl(0, 0, 0, 2.3, 2.3, 0.2, 40); m.set('#b8aa90', MAT.plaster, 0.1); m.cyl(0, 0.2, 0, 2.1, 2.1, 0.03, 40); m.pop();
      m.set('#1a1410', MAT.matte); for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, l = i % 5 ? 0.1 : 0.3; if (!det && i % 5) continue; m.beam([cx + Math.cos(a) * (1.95 - l), cy + Math.sin(a) * (1.95 - l), ZB + 0.55], [cx + Math.cos(a) * 1.95, cy + Math.sin(a) * 1.95, ZB + 0.55], i % 5 ? 0.03 : 0.09, 0.02); }
      B.lamp(m, cx, cy - 2, ZB + 3, 9, 1.5);
    }
    const n = Math.max(1, Math.round(w / 11));
    for (let i = 0; i < n; i++) light(z.x0 + (i + 0.5) * w / n, z.y0 + Math.min(h * 0.55, 6), 0.8, Math.max(13, h + 3));
    if (h > 12) light(cx, z.y1 - 4, 0.7, 15);
    if (room) for (let i = 0; i < (det ? 6 : 3); i++) out.floaters.push({ room: room.id, x: z.x0 + 2 + r() * (w - 4), y: z.y0, z: -4.4 + r() * 1.8, k: i % 4, s: 0.9 + r() * 0.2 });
  }
  for (const d of L.decor) if (d.k === 'chandelier') {
    const room = L.rooms.find(q => d.x > q.x0 && d.x < q.x1 && Math.abs(q.y1 - d.y) < 0.1);
    const z = L.zones.find(q => d.x > q.x0 && d.x < q.x1 && Math.abs(q.y1 - d.y) < 0.1);
    box = z ? [z.x0, z.y0, z.x1, z.y1] : null;
    if (room && room.cycle.includes(2)) { // flush coffers survive being walked on
      const m = C.at(d.x); coffer(m, d.x, room.y1, -2.6, 2.6, 2.4, B, -1); coffer(m, d.x, room.y0, -2.6, 2.6, 2.4, B, 1);
      continue;
    }
    out.swingers.push({ x: room ? d.x - 4.5 : d.x, y: d.y, z: -1.8, room: room ? room.id : -1, s: room ? 1.2 : 1.1 });
    lamps.push([d.x, d.y - 3, -1.8, 12, 3, box]);
  }
  bakeLamps(C.map.values(), lamps);

  // Around the cutaway: further storeys of the same hotel, sunk in shadow.
  const bb = L.bounds;
  for (let x = bb.x0 - 48; x < bb.x1 + 48; x += 24) {
    const m = C.at(x + 1, 1); m.noref = true;
    m.set('#0c0806', MAT.matte); m.rect(x, bb.y0 - 48, x + 24, bb.y1 + 48, ZB - 9);
    for (let y = Math.floor(bb.y0) - 36; y < bb.y1 + 40; y += 6) for (let k = 0; k < 3; k++) {
      const cx = x + k * 8, lit = r() < 0.2, d = ZB - 8;
      m.set(lit ? '#ffb070' : '#000000', MAT.pane, lit ? 0.12 + r() * 0.25 : 0, r.int(0, 190));
      m.paneF(cx + 0.3, y + 0.4, cx + 7.7, y + 5.8, d);
      m.ao = 0.35; m.set('#2a1e16', MAT.poche); m.box(cx, y, d, cx + 8, y + 0.4, d + 3, 'b'); m.box(cx, y, d, cx + 0.3, y + 6, d + 3, 'b');
      m.ao = 1;
    }
  }
  const fl = L.zones.filter(z => PAL[z.k].floor !== MAT.carpet);
  out.floorAt = (x, y) => { let best = null, bd = 1e9; for (const z of fl) { const d = (x < z.x0 ? z.x0 - x : x > z.x1 ? x - z.x1 : 0) + Math.abs(z.y0 - y); if (d < bd) { bd = d; best = z.y0; } } return bd < 12 ? best : null; };
  return out;
}

export function floaterMesh(k) {
  const m = new Mesh(600), K = kit('hotel');
  if (k === 0) put(m, K, 'chair', 0, 0, 0);
  else if (k === 1) { put(m, K, 'side', 0, 0, 0, 0, 1.2); m.set('#d8c8a8', MAT.clear); m.cyl(0.05, 0.91, 0, 0.04, 0.05, 0.12, 8); }
  else if (k === 2) put(m, K, 'case', 0, 0, 0, 0, 1.3);
  else floorLamp(m, 0, 0, 0, null);
  return m;
}
