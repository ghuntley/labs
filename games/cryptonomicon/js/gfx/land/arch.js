// Street architecture. Every front is a wall of real thickness pierced by openings, with
// reveals, joinery, mouldings and a furnished room behind each pane. Styles give each city
// its own proportions, materials, roofline and signs.
import { plain } from '../build.js';
import { rng, hash, clamp } from '../../../core/util.js';
import { T } from '../../../core/tuning.js';
import { Pen } from './kit.js';
import { fronts, GROUPS, roomId } from './windows.js';
import { sf, tinted } from './surfaces.js';
import { budget } from './budget.js';

const PI = Math.PI;
const seq = (p, n) => Array.from({ length: n }, (_, i) => p + i);

// wall choices: [surface, colour, albedo]
export const STYLES = {
  bund: { walls: [['ashlar', 0xe0d4bc, 0.34], ['ashlar', 0xcfc6b4, 0.3], ['render', 0xd8c8a8, 0.32], ['stock', 0xffffff, 0.2], ['brick', 0xd8c0b0, 0.14]], trim: ['ashlar', 0xe8e0d0, 0.4], base: ['ashlar', 0xb8b0a0, 0.24],
    frames: [0x2e3a30, 0x3a2a20, 0xe0d8c8, 0x4a1c16], rooms: 'east', shops: 'shop', signs: seq('cn', 8), blades: seq('vcn', 6), doors: ['door4', 'door1', 'door2', 'door3'], heads: ['arch', 'pediment', 'flat', 'key'], tops: ['balustrade', 'pediment', 'attic', 'cornice'], bars: [2, 3], rail: 'rail1', depth: 0.28, fh: 3.7, bay: 3.2, ww: 1.35, wh: 2.1 },
  shikumen: { walls: [['brick', 0xd8c8c0, 0.13], ['stock', 0xa8a8a8, 0.16], ['render', 0xc8b8a0, 0.28], ['brick', 0xb0b0b8, 0.14]], trim: ['ashlar', 0xb8a898, 0.24], base: ['ashlar', 0xa8a090, 0.2],
    frames: [0x6a1c14, 0x2a1c14, 0x1e3a2c], rooms: 'east', shops: 'shop', signs: seq('cn', 8), blades: seq('vcn', 6), doors: ['door4', 'door5', 'door1'], heads: ['arch', 'key', 'flat'], tops: ['eaves', 'gablewall', 'eaves'], roof: 'greytile', bars: [3, 4], rail: 'rail2', depth: 0.22, fh: 3.4, bay: 3.4, ww: 1.5, wh: 1.9, open: 0.6, laundry: 0.5 },
  bahay: { walls: [['lime', 0xe8dcc0, 0.36], ['lime', 0xd8c8a8, 0.32], ['ashlar', 0xd8c8a8, 0.3], ['fort', 0xe0d0b0, 0.3]], upper: [['siding', 0xc8a888, 0.16], ['siding', 0x9aa890, 0.18], ['siding', 0xd8c8a8, 0.24], ['boards', 0xffffff, 0.12]], trim: ['ashlar', 0xe0d4bc, 0.36], base: ['fort', 0xb0a890, 0.24],
    frames: [0x4a3020, 0x3a4a38, 0x5a3a24], rooms: 'colony', shops: 'west', signs: seq('ph', 6), blades: [], doors: ['door2', 'door1', 'door6'], heads: ['arch', 'flat'], tops: ['eaves'], roof: 'roof', bars: [3, 3], rail: 'rail2', depth: 0.35, fh: 3.8, bay: 3.4, ww: 1.5, wh: 2.0, capiz: true, open: 0.5 },
  georgian: { walls: [['stock', 0xd8c8b0, 0.16], ['brick', 0xc8b0a0, 0.12], ['stock', 0xa89888, 0.13], ['render', 0xe0dccf, 0.4]], trim: ['ashlar', 0xe4e0d4, 0.42], base: ['render', 0xd8d4c8, 0.36],
    frames: [0xe4e0d4, 0xd8d4c8], rooms: 'home', shops: 'west', signs: seq('uk', 3), blades: [], doors: ['door0', 'door5', 'door3', 'door1'], heads: ['flat', 'key', 'pediment'], tops: ['cornice', 'balustrade', 'mansard'], roof: 'slate', bars: [3, 4], rail: 'rail0', depth: 0.22, fh: 3.4, bay: 2.9, ww: 1.25, wh: 2.0, stucco: true },
  manor: { walls: null, trim: ['ashlar', 0xe4dccb, 0.4], base: ['ashlar', 0xc8c0b0, 0.3], frames: [0xe4e0d4], rooms: 'home', shops: 'west', signs: seq('uk', 3), blades: [], doors: ['door2', 'door0'], heads: ['pediment', 'key', 'arch'], tops: ['cornice'], bars: [3, 4], rail: 'rail1', depth: 0.25, fh: 4, bay: 3.2, ww: 1.4, wh: 2.2 },
  villa: { walls: [['render', 0xe0c090, 0.34], ['render', 0xd8a880, 0.3], ['lime', 0xe8d8b8, 0.36], ['render', 0xe8dcc8, 0.4]], trim: ['ashlar', 0xe0d4bc, 0.36], base: ['stone', 0xc8b8a0, 0.22],
    frames: [0x4a3a2a, 0x3e5a44], rooms: 'colony', shops: 'west', signs: seq('it', 2), blades: [], doors: ['door2', 'door6', 'door0'], heads: ['arch', 'flat'], tops: ['eaves'], bars: [2, 3], rail: 'rail0', depth: 0.3, fh: 3.4, bay: 3.2, ww: 1.15, wh: 1.8, shutters: true },
  adobe: { walls: [['lime', 0xe8dcc4, 0.4], ['render', 0xe0c8a0, 0.36], ['lime', 0xd8c0a0, 0.34]], trim: ['lime', 0xece4d4, 0.42], base: ['lime', 0xb8a888, 0.28],
    frames: [0x2a5a8a, 0x5a4030], rooms: 'east', shops: 'shop', signs: [], blades: [], doors: ['door3', 'door2'], heads: ['arch', 'plain'], tops: ['parapet'], bars: [2, 2], rail: 'rail3', depth: 0.35, fh: 3.4, bay: 3.4, ww: 1.0, wh: 1.5, shutters: true },
  farm: { walls: null, trim: ['render', 0xf0ece4, 0.5], base: ['brick', 0xffffff, 0.14], frames: [0xe8e4dc], rooms: 'home', shops: 'west', signs: [], blades: [], doors: ['door6', 'door1'], heads: ['plain'], tops: ['eaves'], bars: [2, 2], rail: 'rail2', depth: 0.14, fh: 3.2, bay: 3.2, ww: 1.1, wh: 1.6, shutters: true },
  tokyo: { walls: [['tilewall', 0xc8c0b4, 0.3], ['tilewall', 0x9a8a80, 0.2], ['concrete', 0xa8a8a8, 0.24], ['tilewall', 0xd8d8d8, 0.36], ['concrete', 0x8a8078, 0.18]], trim: ['concrete', 0xb0b0b0, 0.26], base: ['concrete', 0x707070, 0.14],
    frames: [0x8a8e90, 0x3a3c3e], rooms: 'modern', shops: 'shop90', signs: seq('jp', 4), blades: seq('vjp', 6), doors: ['door3'], heads: ['none'], tops: ['plant'], bars: [2, 1], rail: 'rail0', depth: 0.18, fh: 3.3, bay: 3.0, ww: 2.3, wh: 1.6, modern: true, posters: ['poster3', 'poster4'] },
  tropic90: { walls: [['render', 0xd8c8a0, 0.32], ['render', 0xa8c0b0, 0.3], ['render', 0xd8b0a0, 0.3], ['tilewall', 0xc0c8c8, 0.3], ['concrete', 0xb8b0a0, 0.26]], trim: ['concrete', 0xd0c8b8, 0.34], base: ['concrete', 0x807870, 0.16],
    frames: [0x6a5a48, 0x8a8e90, 0x2e4a5a], rooms: 'modern', shops: 'shop90', signs: seq('as', 4), blades: seq('vas', 3), doors: ['door3'], heads: ['hood', 'none'], tops: ['plant', 'parapet'], bars: [3, 1], rail: 'rail3', depth: 0.25, fh: 3.3, bay: 3.2, ww: 2.0, wh: 1.6, modern: true, laundry: 0.3, open: 0.4 },
  strip: { walls: [['render', 0xe0d8c8, 0.36], ['brick', 0xe0c8b8, 0.16], ['siding', 0xc8c0b0, 0.3], ['render', 0xc8b8a0, 0.32]], trim: ['render', 0xf0ece4, 0.45], base: ['brick', 0xd0c0b0, 0.14],
    frames: [0x3a3a3a, 0xe0dcd4, 0x2a4a3a], rooms: 'modern', shops: 'shop90', signs: seq('us', 5), blades: ['vus0'], doors: ['door3', 'door6'], heads: ['flat', 'none'], tops: ['parapet', 'cornice'], bars: [2, 1], rail: 'rail0', depth: 0.18, fh: 3.6, bay: 3.4, ww: 1.6, wh: 1.7, modern: true, day: true, posters: ['poster3'] },
};
export function styleFor(S, o, r) {
  if (o.style) return o.style;
  const k = S.v.kind, n = S.city || S.name;
  if (n === 'shanghai') return o.cols || r() < 0.45 ? 'bund' : 'shikumen';
  if (n === 'manila') return 'bahay';
  if (n === 'london') return 'georgian';
  if (n === 'estate') return 'manor';
  if (n === 'modern') return k === 'tokyo' ? 'tokyo' : k === 'suburb' ? 'strip' : 'tropic90';
  if (n === 'med' || S.city === 'desert') return k === 'desert' || S.city === 'desert' ? 'adobe' : 'villa';
  if (n === 'road') return 'farm';
  return 'villa';
}

const spec = ([n, c, a]) => { const [sp, tint] = tinted(n, c, a); return { spec: sp, tint }; };
// a body box in the shared material, tinted like its front
function body(b, m, ...a) { const [w, h, d, x, y, z, k = 1] = a; if (!m.tint) return b.box(m, w, h, d, x, y, z, { k }); b.box(m.spec, w, h, d, x, y, z); b.boxes[b.boxes.length - 1].P.col.setRGB(m.tint[0] * k, m.tint[1] * k, m.tint[2] * k); }
const CORNICE = [[0, 0], [0.08, 0.02], [0.1, 0.12], [0.18, 0.16], [0.2, 0.3], [0.42, 0.36], [0.46, 0.5], [0.5, 0.54], [0.5, 0.62], [0, 0.66]];
const BAND = [[0, 0], [0.08, 0.03], [0.1, 0.16], [0.06, 0.2], [0, 0.22]];
const SILL = [[0, -0.14], [0.1, -0.12], [0.14, -0.04], [0.14, 0], [0, 0.02]];

// One planar front in the current frame of b: x across, y up, the wall face at z=0.
class Front {
  constructor(C, w) { this.C = C; this.w = w; this.ops = []; }
  // opening; kind decides what fills it
  op(x, y, w, h, o = {}) { const q = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, x, w, h, ...o }; this.ops.push(q); return q; }
  // wall between y0 and y1 around the openings that lie in it
  wall(pen, y0, y1, z = 0, depth = 0.25) {
    const ops = this.ops.filter(o => o.y0 >= y0 - 1e-3 && o.y1 <= y1 + 1e-3).sort((a, b) => a.x0 - b.x0), L = -this.w / 2, R = this.w / 2;
    const F = (a, b, c, d) => { if (b - a > 1e-3 && d - c > 1e-3) pen.q([a, c, z], [b, c, z], [b, d, z], [a, d, z]); };
    let x = L;
    for (const o of ops) {
      F(x, o.x0, y0, y1); F(o.x0, o.x1, y0, o.y0); F(o.x0, o.x1, o.y1, y1); x = o.x1;
      const zb = z - depth, top = o.y1 - (o.rise || 0);
      pen.q([o.x0, o.y0, z], [o.x0, o.y0, zb], [o.x0, top, zb], [o.x0, top, z], 0.75); pen.q([o.x1, o.y0, zb], [o.x1, o.y0, z], [o.x1, top, z], [o.x1, top, zb], 0.75);
      if (o.y0 > 0.05) pen.q([o.x0, o.y0, z], [o.x1, o.y0, z], [o.x1, o.y0, zb], [o.x0, o.y0, zb], 0.9);
      if (o.rise) {
        const n = this.C.lod > 1 ? 10 : 6, pt = i => { const a = PI - i / n * PI; return [o.x + Math.cos(a) * o.w / 2, top + Math.sin(a) * o.rise]; };
        for (let i = 0; i < n; i++) {
          const [ax, ay] = pt(i), [bx, by] = pt(i + 1);
          pen.q([ax, ay, z], [bx, by, z], [bx, o.y1, z], [ax, o.y1, z]);
          pen.q([ax, ay, z], [ax, ay, zb], [bx, by, zb], [bx, by, z], 0.6);
        }
      } else pen.q([o.x0, o.y1, zb], [o.x1, o.y1, zb], [o.x1, o.y1, z], [o.x0, o.y1, z], 0.55);
    }
    F(x, R, y0, y1);
  }
}
// an arch ring standing proud of the wall
function archivolt(pen, x, y, rx, ry, t, out, n = 10, z = 0) {
  for (let i = 0; i < n; i++) {
    const a = i / n * PI, b = (i + 1) / n * PI, P = (an, e, zz) => [x + Math.cos(an) * (rx + e), y + Math.sin(an) * (ry + e), zz];
    pen.q(P(a, 0, z + out), P(a, t, z + out), P(b, t, z + out), P(b, 0, z + out));
    pen.q(P(a, t, z + out), P(a, t, z), P(b, t, z), P(b, t, z + out));
    pen.q(P(b, 0, z + out), P(b, 0, z), P(a, 0, z), P(a, 0, z + out), 0.7);
  }
}
function pediment(pen, x, y, w, h, out, z = 0) {
  const a = [x - w / 2, y, z + out], b = [x + w / 2, y, z + out], c = [x, y + h, z + out];
  pen.q(a, b, c, c); pen.q([x + w / 2, y, z + out], [x + w / 2, y, z], [x, y + h, z], c); pen.q([x, y + h, z + out], [x, y + h, z], [x - w / 2, y, z], a);
  pen.q([x - w / 2, y, z], [x + w / 2, y, z], b, a, 0.7);
}
// a turned column
function column(pen, x, y, z, r, h, n = 12) {
  pen.box(r * 2.7, r * 0.8, r * 2.7, x, y, z, 'd');
  pen.lathe([[r * 1.3, r * 0.8], [r * 1.3, r * 1.1], [r * 1.1, r * 1.3], [r * 1.15, r * 1.5], [r, r * 1.8], [r * 0.98, h * 0.4], [r * 0.84, h - r * 1.6], [r * 0.95, h - r * 1.5], [r * 0.86, h - r * 1.35], [r * 1.05, h - r * 0.9], [r * 1.35, h - r * 0.5]], x, y, z, n);
  pen.box(r * 2.9, r * 0.5, r * 2.9, x, y + h - r * 0.5, z);
}

// Builds one house. Same contract as FACADES.house.
export function building(S, x, z, ry, w, d, floors, o = {}) {
  const Q = budget(), b = o.far ? S.far : S.b, r = rng(hash(`${S.seed}:${x.toFixed(1)}:${z.toFixed(1)}`));
  const key = styleFor(S, o, r), st = STYLES[key], F = fronts(S), night = F.night;
  const B = S.bounds, dist = o.dist ?? Math.hypot(Math.max(B.x0 - x, 0, x - B.x1), Math.max(B.z0 - z, 0, z - B.z1));
  const lod = o.lod ?? (o.far ? 0 : dist < (Q.orn > 1 ? 30 : 12) ? Q.orn : dist < 70 ? Math.min(1, Q.orn) : 0);
  const fh = o.fh && !st.modern && key !== 'bund' ? o.fh : st.fh, y0 = o.y ?? S.height(x, z);
  if (key === 'shikumen') floors = Math.min(floors, 3);
  if (key === 'bund') floors = Math.max(floors, 4);
  const gH = st.modern ? 4.0 : key === 'manor' ? fh : fh + 0.5, H = gH + (floors - 1) * fh;
  const wallS = st.walls ? spec(r.pick(st.walls)) : [Array.isArray(o.wall) ? o.wall[0] : o.wall || 'brick', { ...(Array.isArray(o.wall) ? o.wall[1] : {}), color: o.color ?? 0xffffff }];
  const trimS = spec(st.trim), baseS = spec(st.base), upS = st.upper ? spec(r.pick(st.upper)) : wallS;
  const frameC = r.pick(st.frames), head = r.pick(st.heads), top = o.roof && !st.roof && key !== 'georgian' ? 'eaves' : r.pick(st.tops);
  const litP = o.lit || (night ? 0.4 : 0), rooms = GROUPS[st.rooms];
  const cs = Math.cos(ry), sn = Math.sin(ry);
  let foot = 2;
  if (S.land && o.y === undefined) for (const i of [-0.5, 0.5]) for (const j of [0, -1]) foot = Math.max(foot, y0 - S.height(x + i * w * cs + j * d * sn, z - i * w * sn + j * d * cs) + 1);
  const C = { lod, b, F, r, st };
  const dep = lod ? st.depth : 0;
  const glow = night && st.modern ? T.signGlowK : 0;

  b.at(x, y0, z, ry, () => {
    const wall = new Pen(b, wallS), up = new Pen(b, upS), trim = new Pen(b, trimS), base = new Pen(b, baseS);
    const wood = new Pen(b, plain(0xffffff, 0.6), { cls: st.modern ? 3 : 2 }).col(frameC), iron = new Pen(b, plain(0xffffff, 0.6), { cls: 3 }).col(0x24262a);
    // the body behind the front
    const inset = lod ? dep + 0.15 : 0;
    body(b, wallS, w, H + foot, d - inset, 0, -foot, -(d + inset) / 2, 0.92);
    if (lod) { // returns at both ends of the pierced skin
      for (const s of [-1, 1]) { const X = s * w / 2, q = [[X, -foot, 0], [X, -foot, -inset], [X, H, -inset], [X, H, 0]]; s > 0 ? wall.q(...q) : wall.q(q[1], q[0], q[3], q[2]); }
      wall.q([-w / 2, -foot, 0], [w / 2, -foot, 0], [w / 2, 0, 0], [-w / 2, 0, 0]);
    }
    const cols = Math.max(1, Math.round(w / (o.bay && !st.modern ? o.bay : st.bay))), bw = w / cols;
    const pane = (q, extra = {}) => {
      const on = r() < litP * 0.8, room = roomId(r.pick(rooms)), cur = st.modern ? r.pick([4, 4, 5, -1, 1, 6]) : r.pick([0, 1, 2, 3, 3, 5, 6, 7, -1]);
      const opt = { room, lit: on, r: r(), sill: clamp(q.y0 - q.fl, 0, 1.2), curtain: cur, bars: st.bars, shift: r.range(-0.5, 0.5), tint: on ? (st.modern && r() < 0.6 ? 0xd8ecff : r.pick([0xffd8a8, 0xffc890, 0xffe8c8])) : 0xc8d4e0, ...extra };
      const zz = lod ? -dep : 0.03;
      if (q.rise) F.arch(b, q.w, q.h - q.rise, q.rise, q.x, q.y0, zz, opt, lod > 1 ? 10 : 6); else F.pane(b, q.w, q.h, q.x, q.y0, zz, opt);
    };
    const joinery = (q, zz) => { // frame and glazing bars in relief
      if (lod < 2) return;
      const t = 0.06, top = q.y1 - (q.rise || 0), hh = top - q.y0;
      wood.box(t, hh, 0.08, q.x0 + t / 2, q.y0, zz + 0.04, 'bdt'); wood.box(t, hh, 0.08, q.x1 - t / 2, q.y0, zz + 0.04, 'bdt');
      wood.box(q.w, t, 0.08, q.x, q.y0, zz + 0.04, 'bdlr'); wood.box(q.w, t, 0.09, q.x, top - t, zz + 0.04, 'blr');
      if (!st.modern) wood.box(q.w, 0.05, 0.07, q.x, q.y0 + hh / 2, zz + 0.035, 'blr');
    };
    const surround = (q, kind, f) => {
      if (!lod) return;
      const top = q.y1 - (q.rise || 0);
      if (kind === 'none') { trim.box(q.w + 0.1, 0.06, 0.12, q.x, q.y0 - 0.06, 0.04, 'b'); return; }
      if (kind === 'hood') { trim.box(q.w + 0.5, 0.08, 0.6, q.x, q.y1 + 0.12, 0.3, 'b'); trim.box(q.w + 0.1, 0.06, 0.1, q.x, q.y0 - 0.06, 0.04, 'b'); return; }
      if (lod > 1) trim.mould(SILL, q.x0 - 0.08, q.x1 + 0.08, q.y0); else trim.box(q.w + 0.24, 0.1, 0.14, q.x, q.y0 - 0.1, 0.07, 'b');
      if (kind === 'plain') { trim.box(q.w + 0.2, 0.14, 0.05, q.x, q.y1, 0.025, 'b'); for (const s of [-1, 1]) trim.box(0.1, q.h, 0.04, q.x + s * (q.w / 2 + 0.05), q.y0, 0.02, 'bdt'); return; }
      if (q.rise) { archivolt(trim, q.x, top, q.w / 2, q.rise, 0.18, 0.06, lod > 1 ? 10 : 6); trim.box(0.24, 0.34, 0.12, q.x, q.y1 - 0.08, 0.06, 'b'); }
      else {
        trim.box(q.w + 0.3, 0.2, 0.07, q.x, q.y1, 0.035, 'b');
        if (kind === 'key') trim.box(0.26, 0.36, 0.12, q.x, q.y1 - 0.04, 0.06, 'b');
        if (kind === 'pediment' && f === 1) { trim.box(q.w + 0.5, 0.08, 0.2, q.x, q.y1 + 0.2, 0.1, 'b'); pediment(trim, q.x, q.y1 + 0.28, q.w + 0.5, 0.4, 0.18); }
        else if (lod > 1) trim.box(q.w + 0.44, 0.07, 0.16, q.x, q.y1 + 0.2, 0.08, 'b');
      }
      if (lod > 1 || kind === 'pediment') for (const s of [-1, 1]) trim.box(0.14, top - q.y0, 0.05, q.x + s * (q.w / 2 + 0.07), q.y0, 0.025, 'bdt');
      if (lod > 1 && !st.modern && key !== 'shikumen') for (const s of [-1, 1]) trim.box(0.12, 0.2, 0.1, q.x + s * q.w * 0.38, q.y0 - 0.33, 0.05, 'bt');
    };
    const shutters = q => {
      const n = 'louvre' + (hash(frameC + key) % 4), sw = q.w / 2;
      for (const s of [-1, 1]) { const X = q.x + s * (q.w / 2 + sw / 2 + 0.08); if (lod) wood.box(sw, q.h, 0.04, X, q.y0, 0.06, 'bf'); F.pic(b, n, sw, q.h, X, q.y0, lod ? 0.085 : 0.04); }
    };

    // ---------------- ground floor
    const G = new Front(C, w), shop = o.shop && st.signs.length, doorAt = cols >> 1;
    const gPen = st.stucco || key === 'bund' ? (key === 'bund' ? base : trim) : wall;
    const fascia = shop ? r.pick(st.signs) : null, shopC = r.pick(st.modern ? [0x3a3c3e, 0x8a8e90, 0x5a2a24] : [0x1e3a2c, 0x5a1a16, 0x1c2a44, 0x3a2a1c, 0x2a2622]);
    const awn = 'awning' + r.int(0, 4), useAwn = shop && !o.cols && (o.awning || r() < 0.35) && r() < (key === 'tokyo' ? 0.2 : 0.6);
    if (shop) {
      const nb = Math.max(1, Math.round(w / (st.modern ? 5 : 4))), sw = w / nb, room0 = r.pick(GROUPS[st.shops]);
      for (let i = 0; i < nb; i++) {
        const cx = -w / 2 + (i + 0.5) * sw, ow = sw - (st.modern ? 0.5 : 0.8), oh = gH - 1.25, roll = r();
        const kind = roll < (st.open || 0) ? 'open' : roll > 0.9 ? 'shut' : 'glass';
        const q = G.op(cx, kind === 'glass' ? 0.45 : 0, ow, kind === 'glass' ? oh - 0.45 + 0.3 : oh + 0.3, { kind, fl: 0, room: i % 2 ? r.pick(GROUPS[st.shops]) : room0 });
        const zz = lod ? -dep - 0.1 : 0.03, on = night ? r() < 0.85 : r() < 0.5;
        if (kind === 'shut') F.pic(b, st.modern ? 'roller' : 'boarded', q.w, q.h, cx, 0, zz);
        else {
          F.pane(b, q.w, q.h, cx, q.y0, zz, { room: q.room, lit: on, r: r(), sill: q.y0, open: kind === 'open', bars: kind === 'glass' ? (st.modern ? [3, 1] : [3, 1]) : null, tint: night ? (st.modern ? 0xe8f4ff : 0xffd0a0) : 0xfff0e0, level: kind === 'open' && !night ? T.windowDayK * 2.4 : undefined });
          if (lod) {
            wood.col(shopC);
            if (kind === 'glass') {
              wood.box(q.w, 0.08, 0.14, cx, q.y0, zz + 0.07, 'blr'); wood.box(q.w, 0.08, 0.12, cx, q.y1 - 0.6, zz + 0.06, 'blr'); wood.box(q.w, 0.1, 0.12, cx, q.y1 - 0.1, zz + 0.06, 'blrt');
              for (const s of [-1, 1]) wood.box(0.1, q.h, 0.12, cx + s * (q.w / 2 - 0.05), q.y0, zz + 0.06, 'bdt');
              if (lod > 1 && !st.modern) for (let k = 1; k < 6; k++) wood.box(0.03, 0.5, 0.05, q.x0 + k * q.w / 6, q.y1 - 0.55, zz + 0.03, 'bdt');
              gPen.box(q.w + 0.1, 0.45, 0.1, cx, 0, 0.03, 'bd');
            } else {
              wood.box(q.w, 0.14, 0.16, cx, q.y1 - 0.14, zz + 0.08, 'blrt');
              for (const s of [-1, 1]) { wood.box(0.12, q.h, 0.16, cx + s * (q.w / 2 - 0.06), 0, zz + 0.08, 'bdt'); if (!st.modern) F.pic(b, 'boarded', 0.5, q.h - 0.1, cx + s * (q.w / 2 - 0.37), 0, zz + 0.05); }
            }
            wood.col(frameC);
          }
        }
        if (useAwn && kind !== 'shut' && (lod || Q.tier)) {
          const ay = gH - 0.95, out = 1.5, drop = 0.6, hw = q.w / 2 + 0.1, sag = st.modern ? 0 : 0.08;
          F.sheet(b, awn, lod > 1 ? 6 : 1, lod > 1 ? 3 : 1, (u, v) => [cx - hw + u * hw * 2, ay - drop * (1 - v) - sag * Math.sin(v * PI) * (0.6 + 0.4 * Math.sin(u * PI)), 0.05 + out * (1 - v)], { k: 0.7 });
          F.pic(b, awn, hw * 2, 0.25, cx, ay - drop - 0.25, out + 0.05, { k: 0.6 });
          if (lod > 1) for (const s of [-1, 1]) iron.tube([[cx + s * hw, ay - drop - 0.5, 0], [cx + s * hw, ay - drop, out]], 0.015, 4);
        }
        if (lod && kind !== 'shut' && !o.far) (S.shops ||= []).push({ x: x + cx * cs, z: z - cx * sn, nx: sn, nz: cs, w: q.w, style: key, open: kind === 'open' });
      }
      // fascia board across the front
      wood.col(shopC); const fy = gH - 0.9;
      wood.box(w - 0.3, 0.78, 0.22, 0, fy, 0.11, 'b'); if (lod) wood.box(w - 0.1, 0.1, 0.34, 0, fy + 0.78, 0.17, 'b');
      const ns = Math.max(1, Math.round((w - 0.6) / 5.5)), fw = Math.min(5.2, (w - 0.6) / ns - 0.2);
      for (let i = 0; i < ns; i++) F.pic(b, i && st.modern ? r.pick(st.signs) : fascia, fw, Math.min(0.68, fw / 6.4 + 0.1), (i - (ns - 1) / 2) * (w - 0.6) / ns, fy + 0.06, 0.225, { glow });
      if (lod && !st.modern) for (let i = 0; i <= nb; i++) { const px = clamp(-w / 2 + i * sw, -w / 2 + 0.25, w / 2 - 0.25); wood.box(0.4, fy, 0.16, px, 0, 0.08, 'bdt'); wood.box(0.5, 0.3, 0.24, px, fy - 0.3, 0.12, 'b'); }
      wood.col(frameC);
    } else {
      for (let i = 0; i < cols; i++) {
        const cx = -w / 2 + (i + 0.5) * bw;
        if (i === doorAt) {
          const dw = key === 'bahay' || key === 'manor' ? 2.0 : 1.4, dh = Math.min(gH - 0.6, key === 'bahay' ? 3.3 : 2.9), rise = head === 'arch' || key === 'bahay' || key === 'shikumen' ? dw / 2 * (key === 'shikumen' ? 0.5 : 1) : 0;
          const q = G.op(cx, 0, dw, dh, { rise, fl: 0 }), zz = lod ? -dep - 0.1 : 0.03, leaf = Math.min(dh - rise, 2.5);
          F.pic(b, r.pick(st.doors), dw, leaf, cx, 0, zz, { k: 0.9 });
          const fan = { room: r.pick(rooms), lit: night && r() < 0.7, sill: 1.5, bars: [3, 1], tint: 0xffd8a8 };
          if (rise) { if (dh - rise > leaf + 0.01) F.pane(b, dw, dh - rise - leaf, cx, leaf, zz, fan); F.arch(b, dw, 0.001, rise, cx, dh - rise, zz, fan); }
          else if (dh > leaf) F.pane(b, dw, dh - leaf, cx, leaf, zz, fan);
          if (lod) {
            if (rise) archivolt(trim, cx, dh - rise, dw / 2, rise, 0.25, 0.1);
            for (const s of [-1, 1]) { trim.box(0.25, dh - rise, 0.14, cx + s * (dw / 2 + 0.125), 0, 0.07, 'bd'); if (key === 'georgian' || key === 'manor' || key === 'bund') column(trim, cx + s * (dw / 2 + 0.3), 0, 0.35, 0.14, dh - rise, lod > 1 ? 12 : 8); }
            if (!rise) { trim.box(dw + 1.0, 0.3, 0.55, cx, dh, 0.27, 'b'); if (!st.modern && key !== 'farm') pediment(trim, cx, dh + 0.3, dw + 1.0, 0.55, 0.5); }
            else if (key === 'shikumen') pediment(trim, cx, dh + 0.25, dw + 0.9, 0.5, 0.2);
            base.box(dw + 0.6, 0.14, 0.5, cx, 0, 0.25, 'bd');
          }
        } else {
          const ww = Math.min(st.ww, bw * 0.6), wh = Math.min(st.wh, gH - 1.5), rise = head === 'arch' ? ww / 2 : 0;
          const q = G.op(cx, 0.95, ww, wh, { rise, fl: 0 }); pane(q); joinery(q, -dep); surround(q, head, 0);
          if (lod > 1 && (key === 'bahay' || key === 'villa' || key === 'adobe')) for (let k = 1; k < 7; k++) iron.box(0.025, wh - rise, 0.025, q.x0 + k * ww / 7, q.y0, -0.06, 'dt');
          if (st.shutters && !rise && bw > ww * 2.1) shutters(q);
        }
      }
      if (lod && !st.modern && key !== 'farm') { // plinth and rustication
        let px = -w / 2; const gaps = G.ops.filter(q => q.y0 < 0.5).sort((a, c) => a.x0 - c.x0);
        for (const q of [...gaps, { x0: w / 2, x1: w / 2 }]) { if (q.x0 - px > 0.1) base.box(q.x0 - px, 0.6, 0.08, (px + q.x0) / 2, 0, 0.04, 'bd'); px = q.x1; }
        if (lod > 1 && (key === 'bund' || key === 'georgian')) for (let y = 1.0; y < gH - 0.3; y += 0.45) {
          px = -w / 2; const cut = G.ops.filter(q => q.y0 < y + 0.05 && q.y1 > y - 0.05).sort((a, c) => a.x0 - c.x0);
          for (const q of [...cut, { x0: w / 2, x1: w / 2 }]) { if (q.x0 - px > 0.1) gPen.box(q.x0 - px, 0.36, 0.04, (px + q.x0) / 2, y - 0.38 < 0.6 ? 0.6 : y - 0.38, 0.02, 'b'); px = q.x1; }
        }
      }
    }
    if (lod) {
      // deeper reveals on the ground floor
      G.wall(gPen, 0, gH, 0, dep);
      for (const q of G.ops) if (q.kind || q.y0 === 0) { const e = dep, f = dep + 0.1, t = q.y1; gPen.q([q.x0, q.y0, -e], [q.x0, q.y0, -f], [q.x0, t, -f], [q.x0, t, -e], 0.6); gPen.q([q.x1, q.y0, -f], [q.x1, q.y0, -e], [q.x1, t, -e], [q.x1, t, -f], 0.6); gPen.q([q.x0, t, -f], [q.x1, t, -f], [q.x1, t, -e], [q.x0, t, -e], 0.5); if (q.y0 > 0) gPen.q([q.x0, q.y0, -e], [q.x1, q.y0, -e], [q.x1, q.y0, -f], [q.x0, q.y0, -f], 0.7); }
    }

    // ---------------- upper floors
    const balcony = !st.modern && (o.balcony || (key === 'bund' && r() < 0.4) || (key === 'shikumen' && r() < 0.5)) && floors > 1;
    for (let f = 1; f < floors; f++) {
      const fl = gH + (f - 1) * fh, U = new Front(C, w);
      if (st.capiz) { gallery(C, { w, fl, fh, up, wood, lod }); continue; }
      if (lod && !st.modern && key !== 'farm') { if (lod > 1) trim.mould(f === 1 ? [[0, -0.1], [0.12, -0.06], [0.16, 0.04], [0.22, 0.1], [0.22, 0.18], [0, 0.22]] : BAND, -w / 2, w / 2, fl - 0.1, 0, false); else trim.box(w, 0.2, 0.14, 0, fl - 0.1, 0.07, 'b'); }
      if (st.modern && lod && key === 'tokyo') trim.box(w, 0.25, 0.1, 0, fl - 0.12, 0.05, 'b');
      const bal = balcony && f === 1, run = bal && (key === 'georgian' || r() < 0.5);
      for (let i = 0; i < cols; i++) {
        const cx = -w / 2 + (i + 0.5) * bw, ww = Math.min(o.ww && !st.walls ? o.ww : st.ww, bw * (st.modern ? 0.85 : 0.62));
        const tall = bal && (run || Math.abs(i - (cols - 1) / 2) < 1.1), wh = Math.min(fh - 0.9, st.wh * (f === floors - 1 && floors > 3 ? 0.85 : 1)) + (tall ? 0.6 : 0);
        const kind = f > 2 && head === 'pediment' ? 'flat' : head, rise = kind === 'arch' ? ww / 2 : 0;
        const q = U.op(cx, fl + (tall ? 0.2 : st.modern ? 0.95 : 0.75), ww, Math.min(wh, fh - (tall ? 0.5 : 1.05)), { rise, fl });
        pane(q); joinery(q, -dep); surround(q, kind, f);
        if ((st.shutters || o.shutters) && !rise && bw > ww * 2.05) shutters(q);
        if (lod) S.sills.push({ x: x + cx * cs, y: y0 + q.y0 - 0.14, z: z - cx * sn, nx: sn, nz: cs, w: ww });
        if (tall && !run) balc(C, trim, iron, cx, fl + 0.2, Math.min(bw - 0.3, ww + 1.2), 0.9);
        if (st.modern && !st.day && lod && r() < 0.3) { const ax = cx + r.range(-0.5, 0.5) * ww * 0.6; iron.col(0xb0aca4).box(0.8, 0.55, 0.4, ax, q.y0 - 0.62, 0.22, 'bf'); iron.col(0x24262a); F.pic(b, 'aircon', 0.8, 0.55, ax, q.y0 - 0.62, 0.42); }
      }
      if (run) balc(C, trim, iron, 0, fl + 0.2, w - 0.8, 1.0);
      if (st.laundry && lod && r() < st.laundry) { // washing on a pole
        const lx = r.range(-w / 4, w / 4), ly = fl + fh - 0.6;
        wood.tube([[lx - 1.6, ly, 1.3], [lx + 1.6, ly, 1.3]], 0.025, 4); for (const s of [-1, 1]) wood.tube([[lx + s * 1.4, ly, 0], [lx + s * 1.4, ly, 1.35]], 0.02, 4);
        F.pic(b, 'laundry', 3, 1, lx, ly - 0.98, 1.3, { k: 0.8 });
      }
      if (lod) U.wall(up, fl, fl + fh, 0, dep);
    }
    // pilasters, quoins, colonnade
    if (lod && !st.modern && !st.capiz && key !== 'farm' && key !== 'adobe') {
      if (o.cols && floors > 2) {
        const ch = Math.min(H - gH, fh * 3) - 0.5;
        for (let i = 0; i <= cols; i++) { const cx = clamp(-w / 2 + i * bw, -w / 2 + 0.4, w / 2 - 0.4); column(trim, cx, gH + 0.1, 0.4, 0.26, ch, lod > 1 ? 14 : 8); }
        trim.box(w, 0.5, 0.85, 0, gH + 0.1 + ch, 0.42, 'b'); trim.box(w, 0.14, 0.85, 0, gH - 0.02, 0.42, 'b');
      } else if (key === 'bund' || key === 'manor' || (key === 'georgian' && r() < 0.4)) {
        for (let i = 0; i <= cols; i++) { if (i && i < cols && (key !== 'bund' || i % 2)) continue; const cx = clamp(-w / 2 + i * bw, -w / 2 + 0.3, w / 2 - 0.3); trim.box(0.55, H - gH - 0.2, 0.14, cx, gH + 0.1, 0.07, 'bdt'); trim.box(0.7, 0.3, 0.22, cx, H - 0.5, 0.11, 'b'); trim.box(0.7, 0.35, 0.2, cx, gH + 0.1, 0.1, 'bd'); }
      } else if (lod > 1 && key !== 'shikumen') for (const s of [-1, 1]) for (let y = gH + 0.2, i = 0; y < H - 0.6; y += 0.42, i++) { const qw = i % 2 ? 0.35 : 0.6; trim.box(qw, 0.38, 0.05, s * (w / 2 - qw / 2), y, 0.025, 'b'); }
    }
    if (lod && !st.capiz) { const px = w / 2 - 0.15; iron.tube([[px, 0, 0.12], [px, H - 0.3, 0.12], [px, H, 0.3]], 0.05, 6); }

    // blade signs
    if (st.blades.length && floors > 1 && (shop || st.modern) && r() < (key === 'tokyo' ? 0.95 : st.modern ? 0.6 : 0.75)) {
      const n = key === 'tokyo' ? r.int(1, 2) : 1;
      for (let i = 0; i < n; i++) {
        const nm = r.pick(st.blades), bh = st.modern ? Math.min(H - gH - 0.5, r.range(3.5, 7)) : r.range(2.6, 3.6), bwid = bh / 4 * (st.modern ? 1.1 : 1.15), sx = (i ? 1 : -1) * (r() < 0.5 || n > 1 ? 1 : -1) * (w / 2 - 0.5), sy = gH + r.range(0.3, st.modern ? Math.max(0.4, H - gH - bh) : 1.2), sz = 0.5 + bwid / 2 + (o.cols ? 0.6 : 0);
        iron.box(0.14, bh + 0.1, bwid + 0.1, sx, sy - 0.05, sz); for (const t of [0.2, bh - 0.2]) iron.box(0.05, 0.05, sz, sx, sy + t, sz / 2);
        for (const s of [-1, 1]) { b.push(sx + s * 0.075, sy, sz, s * PI / 2); F.pic(b, nm, bwid, bh, 0, 0, 0, { glow: glow * 1.2 }); b.pop(); }
      }
      if (!st.modern && r() < 0.5) { const sx = r.range(-w / 3, w / 3); wood.tube([[sx, gH + 3.4, 0], [sx, gH + 3.4, 1.6]], 0.03, 4); b.push(sx, gH + 0.6, 1.15, PI / 2); F.sheet(b, 'banner' + r.int(0, 1), 1, 6, (u, v) => [(u - 0.5) * 0.8, v * 2.8, Math.sin(v * 7) * 0.05 * (1 - v)]); b.pop(); }
    }
    if (st.posters && lod && floors > 2 && r() < 0.6) { const px = r.range(-w / 4, w / 4), py = gH + fh * r.int(0, floors - 2) + 0.5; iron.box(2.1, 2.9, 0.3, px, py - 0.05, 0.15, 'b'); F.pic(b, r.pick(st.posters), 2, 2.8, px, py, 0.31, { glow: glow * 0.5 }); }
    if (key === 'tokyo' && floors > 4 && r() < 0.5) { // rooftop billboard
      const bw2 = Math.min(w - 1, 9), bh2 = bw2 / 6.4 * 1.6; for (const s of [-1, 1]) iron.box(0.15, bh2 + 1.5, 0.15, s * bw2 * 0.4, H, -1.2);
      iron.box(bw2 + 0.2, bh2 + 0.2, 0.2, 0, H + 1.2, -1.1); F.pic(b, r.pick(st.signs), bw2, bh2, 0, H + 1.3, -0.99, { glow: glow * 1.3 });
    }

    // ---------------- roofline
    roofline(C, { w, d, H, top, wall, trim, iron, wood, roof: st.roof || o.roof, roofH: o.roofH, key, o });
    // side and rear windows where a house stands alone
    if (o.alone || (!S.city && !['shanghai', 'london', 'manila', 'modern'].includes(S.name))) {
      for (const [sx, sz, a, len] of [[w / 2, -d / 2, PI / 2, d], [-w / 2, -d / 2, -PI / 2, d], [0, -d, PI, w]]) {
        b.push(sx, 0, sz, a); const n = Math.max(1, Math.floor(len / 3.4));
        for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
          const fl = f ? gH + (f - 1) * fh : 0, cx = -len / 2 + (i + 0.5) * len / n, ww = Math.min(st.ww, 1.4), wh = Math.min(st.wh, fh - 1.2);
          F.pane(b, ww, wh, cx, fl + 0.9, 0.03, { room: r.pick(rooms), lit: r() < litP, r: r(), curtain: r.int(0, 7), bars: st.bars, tint: 0xd0d8e0 });
          if (lod) { trim.box(ww + 0.3, 0.12, 0.16, cx, fl + 0.78, 0.08, 'b'); trim.box(ww + 0.3, 0.18, 0.1, cx, fl + 0.9 + wh, 0.05, 'b'); for (const s of [-1, 1]) trim.box(0.12, wh, 0.08, cx + s * (ww / 2 + 0.06), fl + 0.9, 0.04, 'bdt'); }
        }
        b.pop();
      }
    }
  });
  if (!o.far) S.solid(x - sn * d / 2, z - cs * d / 2, w, d, ry);
  return H;
}

function balc({ b, F, st, lod }, trim, iron, x, y, w, out) {
  trim.box(w, 0.16, out, x, y - 0.16, out / 2, 'b');
  if (lod > 1) for (let i = 0, n = Math.max(2, Math.round(w / 1.5)); i < n; i++) trim.box(0.16, 0.3, out * 0.7, x - w / 2 + 0.3 + i * (w - 0.6) / (n - 1), y - 0.46, out * 0.35, 'bt');
  const n = Math.max(1, Math.round(w / 3)), seg = w / n;
  for (let i = 0; i < n; i++) F.pic(b, st.rail, seg, 0.95, x - w / 2 + (i + 0.5) * seg, y, out - 0.04);
  for (const s of [-1, 1]) F.quad(b, st.rail, [x + s * w / 2, y, 0], [x + s * w / 2, y, out], [x + s * w / 2, y + 0.95, out], [x + s * w / 2, y + 0.95, 0]);
}

// The overhanging timber upper floor of a Manila house, with sliding capiz windows.
function gallery(C, { w, fl, fh, up, wood, lod }) {
  const { b, F, r, st } = C, out = 0.7, lit = F.night;
  up.box(w, 0.25, out + 0.3, 0, fl - 0.25, out / 2 - 0.15, 'b');
  const n = Math.max(2, Math.round(w / 1.7)), pw = w / n, sill = 0.95, wh = fh - sill - 0.6;
  up.box(w, sill, 0.12, 0, fl, out - 0.06, 'd'); up.box(w, 0.6, 0.12, 0, fl + sill + wh, out - 0.06, 't');
  for (const s of [-1, 1]) up.box(0.12, fh, out, s * (w / 2 - 0.06), fl, out / 2, 'bdt');
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + (i + 0.5) * pw, on = lit && r() < 0.6, openK = r();
    wood.box(0.12, wh, 0.16, cx - pw / 2 + 0.06, fl + sill, out - 0.06, 'dt');
    // ventanillas below the sill
    if (lod) F.pic(b, 'rail2', pw - 0.2, 0.4, cx, fl + 0.4, out + 0.005, { k: 1.2 });
    const slide = openK < 0.45 ? 0 : openK < 0.8 ? 0.5 : 1;
    if (slide > 0) F.pane(b, pw - 0.12, wh, cx, fl + sill, out - 0.14, { room: r.pick(GROUPS[st.rooms]), lit: on, r: r(), sill, curtain: r() < 0.4 ? 3 : -1, tint: on ? 0xffc890 : 0xd0d0c8, shift: r.range(-0.6, 0.6) });
    if (slide < 1) { const cw = (pw - 0.12) * (slide ? 0.55 : 1), ox = slide ? (r() < 0.5 ? -1 : 1) * (pw - 0.12 - cw) / 2 : 0; F.pic(b, 'capiz', cw, wh, cx + ox, fl + sill, out - 0.06, { glow: on ? 0.5 : 0, k: lit ? 0.5 : 0.85 }); }
    if (lod && i % 2 === 0) wood.tube([[cx - pw / 2 + 0.1, fl - 1.0, 0.02], [cx - pw / 2 + 0.1, fl - 0.25, out - 0.1]], 0.06, 4);
  }
  if (lod) { // a shallow awning over the windows, the media agua
    const rf = new Pen(b, 'roof'); rf.grid(1, 1, (u, v) => [-w / 2 + u * w, fl + fh - 0.75 + v * 0.4, out + 0.7 - v * 0.7], { two: true });
  }
}

function roofline(C, { w, d, H, top, wall, trim, iron, wood, roof, roofH, key, o }) {
  const { b, r, lod, st, F } = C;
  const pitched = (mat, rh, over, zz = 0) => {
    const P = new Pen(b, mat === 'greytile' ? spec(['greytile', 0xffffff, 0.12]) : mat), D = d + zz, zc = zz - D / 2, hd = D / 2 + over, eave = H - over * rh / (D / 2), x0 = -w / 2 - (o.alone ? over : 0.05), x1 = -x0;
    const sc = 3, L = Math.hypot(hd, rh + H - eave);
    for (const s of [1, -1]) {
      const f = (u, v) => [s > 0 ? x0 + (x1 - x0) * u : x1 - (x1 - x0) * u, eave + (H + rh - eave) * v - (key === 'shikumen' ? 0.25 * Math.sin(v * PI) : 0), zc + s * hd * (1 - v)];
      P.grid(1, key === 'shikumen' ? 4 : 1, f, { uv: (u, v) => [u * w / sc, -v * L / sc] });
      if (lod) wood.grid(1, 1, (u, v) => { const p = f(1 - u, v * 0.3); return [p[0], p[1] - 0.04, p[2]]; });
      wood.box(x1 - x0, 0.16, 0.05, 0, eave - 0.16, zc + s * hd, 't');
    }
    P.k(0.8).box(x1 - x0, 0.22, 0.34, 0, H + rh - 0.1, zc, 'd');
    for (const s of [-1, 1]) { const X = s * w / 2, a = [X, H, zz], c = [X, H, -d], t = [X, H + rh, zc]; s > 0 ? wall.q(a, c, t, t) : wall.q(c, a, t, t); }
    if (lod > 1) for (let x = -w / 2 + 0.3; x < w / 2; x += 0.7) wood.box(0.08, 0.12, over, x, eave - 0.02 + over * 0.3, zz + over / 2 - 0.05, 'b');
    return zc;
  };
  const chimney = (x, z, h) => { const P = new Pen(b, 'brick'); P.box(1.1, h, 0.7, x, H, z, 'd'); trim.box(1.25, 0.15, 0.85, x, H + h, z); const pot = new Pen(b, plain(0xffffff, 0.6), { cls: 5 }).col(0x9a5a40); for (const s of [-0.28, 0.28]) pot.lathe([[0.13, 0], [0.1, 0.4], [0.13, 0.45], [0.13, 0.5], [0.08, 0.5]], x + s, H + h + 0.15, z, 8); };
  if (top === 'eaves' || (roof && top !== 'gablewall' && top !== 'mansard' && !['cornice', 'balustrade'].includes(top)) || (o.roof && ['manor', 'farm', 'villa'].includes(key))) {
    const rh = roofH || Math.min(4, d * (key === 'bahay' ? 0.32 : 0.28)), over = key === 'bahay' ? 1.0 : key === 'villa' ? 0.7 : 0.45;
    if (lod && !st.capiz && key !== 'farm') trim.mould(BAND, -w / 2, w / 2, H - 0.3, 0, false);
    const zc = pitched(roof || 'roof', rh, over, st.capiz ? 0.7 : 0);
    if (lod && ['manor', 'farm', 'villa'].includes(key)) for (let i = 0; i < (w > 20 ? 4 : 1); i++) chimney((i - (w > 20 ? 1.5 : 0)) * w / (w > 20 ? 4.5 : 3) + (w > 20 ? 0 : w / 4), zc, rh + 1.3);
    if (key === 'manor' && lod && w > 20) for (let i = -2; i <= 2; i++) { if (!i) continue; dormer(C, trim, i * w / 6, H + 0.9, -1.3); }
    return;
  }
  if (top === 'gablewall') { pitched(roof, d * 0.28, 0.3); for (let i = 0; i < 3; i++) { const gw = w * (0.6 - i * 0.18); wall.box(gw, 0.8, 0.3, 0, H + i * 0.8, -0.15, 'd'); trim.box(gw + 0.2, 0.12, 0.45, 0, H + 0.8 + i * 0.8, -0.15); } return; }
  // flat roofs
  const deck = new Pen(b, spec(['concrete', 0xffffff, 0.12])); deck.q([-w / 2, H + 0.01, 0], [w / 2, H + 0.01, 0], [w / 2, H + 0.01, -d], [-w / 2, H + 0.01, -d]);
  if (top === 'parapet' || top === 'plant') {
    const ph = top === 'plant' ? 1.0 : 0.7;
    wall.box(w, ph, 0.25, 0, H, -0.125, 'd'); trim.box(w + 0.1, 0.1, 0.35, 0, H + ph, -0.125);
    for (const s of [-1, 1]) wall.box(0.25, ph, d, s * (w / 2 - 0.125), H, -d / 2, 'd');
    if (key === 'adobe') for (let x = -w / 2 + 1; x < w / 2; x += 1.5) wood.box(0.15, 0.15, 0.5, x, H - 0.4, 0.25, 'b');
    if (top === 'plant' && (lod || Q2())) {
      const px = r.range(-w / 4, w / 4); wall.box(3, 2.6, 3, px, H, -d / 2 - 1, 'd');
      const tank = new Pen(b, plain(0xffffff, 0.6), { cls: 3 }).col(r.pick([0x9aa0a4, 0x6a7a8a, 0xb0a898]));
      tank.lathe([[0, 1], [1.1, 1], [1.1, 3], [0.3, 3.3], [0, 3.3]], -px, H, -d / 2, 12); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) iron.box(0.1, 1, 0.1, -px + i * 0.7, H, -d / 2 + j * 0.7, 'dt');
      if (r() < 0.6) { iron.tube([[px, H + 2.6, -d / 2], [px, H + 8, -d / 2]], 0.06, 4, 0.02); iron.box(1.6, 0.05, 0.05, px, H + 6.5, -d / 2); }
    }
    return;
  }
  // classical crowns
  if (lod) { trim.mould(lod > 1 ? CORNICE : [[0, 0], [0.15, 0.1], [0.2, 0.3], [0.5, 0.4], [0.5, 0.62], [0, 0.66]], -w / 2 + (o.alone ? 0 : 0.5), w / 2 - (o.alone ? 0 : 0.5), H - 0.5); if (lod > 1) for (let x = -w / 2 + 0.3; x < w / 2 - 0.2; x += 0.4) trim.box(0.16, 0.14, 0.14, x, H - 0.32, 0.26, 'bt'); }
  else trim.box(w + 0.4, 0.5, 0.5, 0, H - 0.4, 0.1, 'b');
  const y = H + 0.16;
  if (top === 'mansard') {
    const P = new Pen(b, 'slate'), mh = 3; P.grid(1, 1, (u, v) => [-w / 2 + u * w, y + v * mh, -0.2 - v * 1.2]); P.box(w, 0.1, d - 1.4, 0, y + mh, -d / 2 - 0.7, 'd');
    for (const s of [-1, 1]) { const X = s * w / 2; s > 0 ? wall.q([X, y, -0.2], [X, y, -d], [X, y + mh, -d], [X, y + mh, -1.4]) : wall.q([X, y, -d], [X, y, -0.2], [X, y + mh, -1.4], [X, y + mh, -d]); }
    for (let i = 0, n = Math.floor(w / 3.2); i < n; i++) dormer(C, trim, -w / 2 + (i + 0.5) * w / n, y + 0.3, -0.5);
    chimney(-w / 2 + 0.8, -d / 2, mh + 1.5); return;
  }
  if (top === 'balustrade' && lod) {
    trim.box(w, 0.2, 0.35, 0, y, -0.15, 'd'); trim.box(w, 0.16, 0.4, 0, y + 0.85, -0.15);
    const n = Math.round(w / 3); for (let i = 0; i <= n; i++) trim.box(0.4, 0.7, 0.36, -w / 2 + 0.2 + i * (w - 0.4) / n, y + 0.18, -0.15, 'dt');
    if (lod > 1) for (let x = -w / 2 + 0.6; x < w / 2 - 0.5; x += 0.32) trim.lathe([[0.07, 0], [0.11, 0.2], [0.05, 0.45], [0.08, 0.65]], x, y + 0.2, -0.15, 6);
    else F.pic(b, 'rail2', w, 0.7, 0, y + 0.18, -0.15, { k: 3 });
  } else { wall.box(w, 0.9, 0.3, 0, y, -0.15, 'd'); trim.box(w + 0.1, 0.14, 0.42, 0, y + 0.9, -0.15); }
  if (top === 'pediment') { const pw = Math.min(w * 0.6, 12); wall.box(pw, 1.0, 0.4, 0, y, -0.1, 'd'); pediment(trim, 0, y + 1.0, pw + 0.6, pw * 0.2, 0.3, -0.3); pediment(wall, 0, y + 1.15, pw - 1.2, pw * 0.2 - 0.45, 0.32, 0.2); }
  if (top === 'attic') {
    const aw = w * 0.4; wall.box(aw, 3.6, 4, 0, y, -2.2, 'd'); trim.mould(BAND, -aw / 2, aw / 2, y + 3.5, -0.2); trim.box(aw + 0.3, 0.25, 4.3, 0, y + 3.6, -2.2);
    if (r() < 0.5) { const cu = new Pen(b, plain(0xffffff, 0.6), { cls: 3 }).col(0x5a8a78), R = Math.min(aw, 4) / 2; cu.lathe(Array.from({ length: 7 }, (_, i) => [R * Math.cos(i / 6 * PI / 2) + 0.01, i / 6 === 1 ? R * 1.2 : R * 1.2 * Math.sin(i / 6 * PI / 2)]), 0, y + 3.85, -2.2, 14); iron.tube([[0, y + 3.8 + R, -2.2], [0, y + 5.5 + R, -2.2]], 0.05, 4); }
    else { pediment(trim, 0, y + 3.85, aw + 0.4, 1.2, 0.3, -0.3); }
    F.pic(b, 'clock', 1.8, 1.8, 0, y + 1.2, -0.18);
  }
  if (lod && key === 'georgian') { chimney(-w / 2 + 0.8, -d / 2, 2.6); chimney(w / 2 - 0.8, -d / 2 + 1, 2.4); }
}
const Q2 = () => budget().tier > 1;
function dormer({ b, F, r, st }, trim, x, y, z) {
  trim.box(1.5, 1.7, 1.6, x, y, z - 0.8, 'db'); pediment(trim, x, y + 1.7, 1.8, 0.6, 0.1, z - 0.05);
  const P = new Pen(b, 'slate'); for (const s of [-1, 1]) P.grid(1, 1, (u, v) => [x + s * 0.95 * (1 - v), y + 1.68 + v * 0.68, z - 2.6 + (s > 0 ? u : 1 - u) * 2.6]);
  F.pane(b, 1.0, 1.25, x, y + 0.25, z + 0.02, { room: r.pick(GROUPS[st.rooms]), lit: F.night && r() < 0.4, bars: [2, 2], curtain: r.int(0, 7) });
}
