// Recurring set pieces shared between districts.
import { N, S, E, Wd, NEUTRAL, fbm, sstep, lerp, clamp, pathDist, rectDist, drape, MAT, smoothPath, Nat, CARDS, scalec, rgb, mixc } from './build.js';
import { rng } from '../util.js';
import { pots } from './crown.js';
export { N, S, E, Wd, NEUTRAL };

export const PI = Math.PI, Q = Math.PI / 2;

// A country house seen from outside, front facing +z (south) at z1.
export function manorHouse(W, cx, cz, w = 36, d = 16, o = {}) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y = o.y ?? W.y(cx, cz), st = o.s || ['ashlar', '#b8ab90'], trim = ['trim', '#cfc6b0'];
  const B = { s: st, trim, roof: 'hip', rh: 4.5, y, fh: 4.2, bay: 3.6, ww: 1.4, wh: 2.4, bands: true, lit: o.lit ?? 0.15, roofS: ['slate', '#474c55'] };
  W.building(x0, z0, x1, z1, 9, { ...B, skipMid: 4 });
  for (const s of [-1, 1]) { const a = s < 0 ? x0 - 8 : x1, b = a + 8; W.building(a, z0 + 2, b, z1 + 2, 9.5, { ...B, rh: 3.5 }); W.box(a + 3, y + 9, cz - 1, a + 4.4, y + 15, cz + 0.4, ['brick', '#8a6a58']); W.box(a + 2.9, y + 15, cz - 1.1, a + 4.5, y + 15.3, cz + 0.5, trim); pots(W, a + 3, cz - 1, a + 4.4, cz + 0.4, y + 15.3); }
  // portico
  W.box(cx - 5, y - 1, z1, cx + 5, y + 0.6, z1 + 4, trim);
  for (let i = 0; i < 3; i++) W.box(cx - 5, y - 1, z1 + 4 + i * 0.4, cx + 5, y + 0.4 - i * 0.2, z1 + 4.4 + i * 0.4, trim);
  for (const u of [-4.2, -1.6, 1.6, 4.2]) W.column(cx + u, z1 + 3.4, 7, 0.38, trim, { y: y + 0.6 });
  W.box(cx - 5.2, y + 7.6, z1, cx + 5.2, y + 8.6, z1 + 4.2, trim);
  W.local(cx, y + 8.6, z1 + 4.2, 0, (m, set) => { set(trim).prism([[-5.4, 0], [5.4, 0], [0, 2.6]], -4.4, 0.1); });
  W.G.floor(cx - 5, z1, cx + 5, z1 + 4, y + 0.6); W.G.floor(cx - 5, z1 + 4, cx + 5, z1 + 5.2, y + 0.6, y, 'z');
  W.door(o.door, cx, z1, 0, { y: y + 0.6, w: 2.4, h: 3.6, s: ['wood', '#2e1c14'], frame: trim });
  if (o.door) W.spots[o.door].y = y + 0.6;
  for (const s of [-1, 1]) { W.prop('urn', cx + s * 6, z1 + 4.5, 0, { s: 1.6, y }); W.lamppost(cx + s * 7, z1 + 7, 0, true, 'gaslamp'); }
  return { x0, x1, z0, z1, y };
}

// Estate wall with an iron gate centred on (x,z), running along x.
export function estateGate(W, x, z, half = 40, open = true) {
  const y = W.y(x, z), st = ['stone', '#9a9282'];
  for (const s of [-1, 1]) {
    W.wall(x + s * 4, z, x + s * half, z, 1.2, st, 0.6, { cap: ['trim', '#b0a898'] });
    W.fence(x + s * 4.5, z, x + s * half, z, 1.4, 'rail', { y: y + 1.3, solid: false });
    W.block(x + s * 4, z, 1.2, 3.6, 1.2, st, { y }); W.block(x + s * 4, z, 1.5, 0.3, 1.5, ['trim', '#b0a898'], { y: y + 3.6, solid: false }); W.ball(x + s * 4, y + 4.3, z, 0.45, 0.45, 0.45, ['trim', '#b0a898']);
    W.local(x + s * 3.4, y, z, open ? s * 1.3 : 0, (m, set) => { set(['iron', '#1c1e20']); for (let i = 0; i <= 16; i++) { const u = -s * i * 0.21; m.box(u - 0.02, 0.1, -0.02, u + 0.02, 2.8 + Math.sin(i / 16 * 1.6) * 0.5, 0.02); } for (const v of [0.3, 1.4, 2.6]) m.box(Math.min(0, -s * 3.4), v, -0.03, Math.max(0, -s * 3.4), v + 0.06, 0.03); });
  }
  if (!open) W.solid(x - 4, z - 0.2, x + 4, z + 0.2);
}

// Terrain that is flat inside the given rectangles and along paths, rolling elsewhere.
export function land({ flats = [], paths = [], amp = 14, scale = 0.012, fall = 50, base = 0, rough = 0.4, seed = 0, edge } = {}) {
  const dist = (x, z) => { let d = 1e9; for (const f of flats) d = Math.min(d, rectDist(x, z, ...f)); for (const [p, w] of paths) d = Math.min(d, Math.max(0, pathDist(p, x, z) - w)); return d; };
  const H = (x, z) => { const d = dist(x, z), k = sstep(0, fall, d); let h = (typeof base === 'function' ? base(x, z) : base) + k * ((fbm(x * scale + seed, z * scale - seed) - 0.35) * amp * 2 + (fbm(x * 0.08, z * 0.08, 2) - 0.5) * rough * 2); if (edge) h += edge(x, z); return h; };
  H.dist = dist; return H;
}

export function forest(W, n, x0, z0, x1, z1, ok, o = {}) {
  W.scatter(n, x0, z0, x1, z1, (x, z, r) => { const H = r.range(o.min || 7, o.max || 13), f = r() < (o.fir ?? 0.25); W.tree(x, z, H, { fir: f, far: o.far, dead: o.dead, k: o.k, tint: o.tint }); }, ok);
}
export function skyline(W, cx, cz, R, n, o = {}) {
  if (!W.geo) return;
  for (let i = 0; i < n; i++) {
    const a = lerp(o.a0 ?? 0, o.a1 ?? PI * 2, (i + W.r()) / n), d = R * W.r.range(0.9, 1.5), x = cx + Math.sin(a) * d, z = cz - Math.cos(a) * d, w = W.r.range(15, 40), h = W.r.range(o.min || 30, o.max || 140);
    W.building(x - w / 2, z - w / 2, x + w / 2, z + w / 2, h, { far: true, solid: false, y: o.y ?? -10, fac: W.r.pick(o.fac || ['ruinA', 'ruinB', 'facC']), tint: o.tint || [150, 150, 150] });
  }
}
// rows of identical things
export function rows(nx, nz, x0, z0, dx, dz, fn) { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) fn(x0 + i * dx, z0 + j * dz, i, j); }
export function along(n, a, b, fn) { for (let i = 0; i < n; i++) fn(n === 1 ? (a + b) / 2 : lerp(a, b, i / (n - 1)), i); }

// an invisible boundary
export function pen(W, x0, z0, x1, z1) { W.area(x0, z0, x1, z1); }

export const STY = {
  manor: { dress: 'manor', h: 4.6, floor: ['parquet', '#7a5638'], wall: ['damask', '#6a5a48'], dado: ['panelw', '#5a3824'], trim: ['wood', '#3a2416'], cornice: ['trim', '#c8bca4'], ceil: ['ceil', '#cfc6b4'], lamp: 'chandelier', gapL: 8, drape: '#5a2a26', reveal: ['trim', '#b8ac94'], mullion: ['paint', '#d8d0c0'], shafts: true },
  service: { dress: 'service', h: 3.6, floor: ['checker', '#8a8680'], wall: ['plaster', '#a8a496'], dado: ['tiles', '#8a948c'], dadoH: 1.5, trim: ['paint', '#4a504c'], cornice: false, lamp: 'indlamp', gapL: 6 },
  office: { dress: 'office', h: 3.4, floor: ['lino', '#8a8c84'], wall: ['plaster', '#a4a89c'], dado: ['paint', '#6a7a70'], dadoH: 1.2, trim: ['paint', '#3a403c'], cornice: false, ceil: ['ceil', '#b0b0a8'], lamp: 'strip', gapL: 5, mullion: ['iron', '#444'] },
  works: { dress: 'works', h: 10, floor: ['cfloor', '#6a6864'], wall: ['concrete', '#7a7874'], dado: ['paint', '#5a5040'], dadoH: 1.5, trim: ['iron', '#333'], cornice: false, ceil: ['corr', '#55585c'], lamp: 'indlamp', gapL: 10, drop: 3, ls: 1.6, lk: 1.5, beams: 6, beamS: ['iron', '#3a3c40'] },
  clinic: { dress: 'office', h: 3.6, floor: ['lino', '#b8bcbc'], wall: ['plaster', '#c8ccc8'], dado: ['paint', '#7a9a94'], dadoH: 1.1, trim: ['paint', '#5a6a68'], cornice: false, ceil: ['ceil', '#d0d0cc'], lamp: 'panelL', gapL: 4.5 },
  library: { dress: 'hall', h: 12, floor: ['flag', '#8a8070'], wall: ['castle', '#8a8070'], dado: ['books', NEUTRAL], dadoH: 6, trim: ['wood', '#3a2416'], cornice: ['stone', '#9a9080'], ceil: ['boards', '#4a3424'], lamp: 'chandelier', gapL: 10, drop: 5, ls: 2, lk: 1.6, beams: 5, mullion: ['iron', '#222'] },
  crypt: { dress: 'crypt', h: 4, floor: ['flag', '#5a5650'], wall: ['castle', '#5e5a54'], ceil: ['castle', '#4a4642'], lamp: null },
  bunker: { dress: 'bunker', h: 3.6, floor: ['boards', '#7a6450'], wall: ['concrete', '#8a8884'], dado: ['panels', '#6a5440'], trim: ['iron', '#444'], cornice: false, ceil: ['concrete', '#77756f'], lamp: 'panelL', lc: '#ffe8c8', gapL: 5 },
};

// An enclosed flight of stairs joining two rooms along z. y0 at z0, y1 at z1.
export function stairwell(W, x0, z0, x1, z1, y0, y1, o = {}) {
  const top = Math.max(y0, y1) + (o.h || 4), lo = Math.min(y0, y1), wall = o.wall || ['damask', '#6a5a48'];
  W.stairs(x0, z0, x1, z1, y0, y1, 'z', o.s || ['wood', '#5a3824']);
  W.area(x0, z0, x1, z1);
  if (o.runner && W.geo) {
    const n = Math.round(Math.abs(y1 - y0) / 0.18), m = W.set(W.m(x0, z0), o.runner), c = (x0 + x1) / 2, w = (x1 - x0) * 0.3, k = (z1 - z0) / n / (2 * w);
    for (let i = 0; i < n; i++) {
      const y = lerp(y0, y1, (i + 0.5) / n), a = lerp(z0, z1, i / n), b = lerp(z0, z1, (i + 1) / n) + 0.01, t = 0.14 + (i * k) % 0.6, yn = lerp(y0, y1, (i + 1.5) / n);
      m.patch([c - w, y + 0.015, b], [2 * w, 0, 0], [0, 0, a - b], 9, [0, t + k, 1, t]);
      if (i < n - 1) { if (yn < y) m.patch([c - w, yn, b], [2 * w, 0, 0], [0, y - yn + 0.015, 0], 9, [0, t + k, 1, t + k * 0.6]); else m.patch([c + w, y, b - 0.02], [-2 * w, 0, 0], [0, yn - y + 0.015, 0], 9, [1, t + k, 0, t + k * 0.6]); }
    }
  }
  for (const [x, s] of [[x0, -1], [x1, 1]]) {
    W.box(x, lo - 0.5, z0, x + s * 0.4, top, z1, wall, { solid: true, sub: 1.5 });
    const b = x - s * 0.12; W.beam([b, y0 + 1, z0], [b, y1 + 1, z1], 0.08, o.rail || ['wood', '#3a2416']);
    if (o.dado && W.geo) { // panelling that climbs with the flight
      const m = W.m(x, z0), q = x - s * 0.015, n = [-s, 0, 0], N2 = 8;
      for (let i = 0; i < N2; i++) {
        const za = lerp(z0, z1, i / N2), zb = lerp(z0, z1, (i + 1) / N2), ya = lerp(y0, y1, i / N2), yb = lerp(y0, y1, (i + 1) / N2);
        const P = (lo2, hi2) => { const A = [q, ya + lo2, za], B = [q, yb + lo2, zb], C = [q, yb + hi2, zb], D = [q, ya + hi2, za]; if (s > 0) m.quad(A, B, C, D, n); else m.quad(B, A, D, C, n); };
        W.set(m, o.dado); P(-0.3, 1.1); W.set(m, o.rail || ['wood', '#3a2416']); P(1.08, 1.16);
      }
      for (const k of [0.3, 0.7]) { const z = lerp(z0, z1, k), y = lerp(y0, y1, k); W.portrait(s > 0 ? k * 10 : k * 10 + 1, x, y + 2.3, z, 1.1, -s * Q); }
    }
  }
  W.box(x0 - 0.4, top, z0, x1 + 0.4, top + 0.3, z1, o.ceil || ['ceil', '#cfc6b4'], { sub: 2 });
  W.light((x0 + x1) / 2, top - 1, (z0 + z1) / 2, o.lc || '#ffc080', 1, 10);
}
// a table with things on it
export function on(W, k, x, y, z, ry = 0, o = {}) { W.prop(k, x, z, ry, { y, solid: false, ...o }); }
export function sideLamp(W, x, z, ry = 0) { const y = W.prop('sidetable', x, z, ry); on(W, 'lamp', x, y, z); W.light(x, y + 0.5, z, '#ffc080', 0.6, 5, { dyn: false, glow: 0.8 }); }
// a desk with a screen and a chair
export function workstation(W, x, z, ry = 0, o = {}) {
  const y = W.prop('odesk', x, z, ry, o), c = Math.cos(ry), s = Math.sin(ry);
  on(W, o.screen || 'terminal', x, y, z, ry, { glow: o.glow ?? 1, glowCol: o.glowCol });
  if (o.chair !== false) W.prop(o.chair || 'ochair', x + s * 0.85, z + c * 0.85, ry + PI + (o.turn || 0), { solid: false });
  return y;
}
export function billboard(W, text, x, z, ry, style = 'ad0', o = {}) {
  const y = o.y ?? W.y(x, z), s = o.s || 1;
  W.prop('billboard', x, z, ry, { y, s, solid: false });
  W.sign(text, x + Math.sin(ry) * 0.16 * s, y + 6 * s, z + Math.cos(ry) * 0.16 * s, 8 * s, 4 * s, ry, style, { back: false, screen: o.screen, em: o.em });
  if (o.y === undefined) for (const u of [-2.5, 2.5]) W.post(x + Math.cos(ry) * u * s, z - Math.sin(ry) * u * s, 0.3);
}
// queue barriers
export function stanchions(W, pts) {
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i], y = W.y(x, z); W.prop('stanchion', x, z, 0, { solid: false });
    if (i) { const [a, b] = pts[i - 1]; W.beam([a, y + 0.9, b], [x, y + 0.9, z], 0.05, ['cloth', '#8a1e1e']); W.obox((a + x) / 2, (b + z) / 2, Math.hypot(x - a, z - b), 0.15, Math.atan2(-(z - b), x - a), y + 1).cam = false; }
  }
}
export function campfire(W, x, z, s = 1) { W.prop('campfire', x, z, 0, { s, solid: true, round: true }); W.fire(x, z, s); }
export function brazier(W, x, z) { const y = W.prop('brazier', x, z, 0, { round: true }); W.fire(x, z, 0.7, y - 0.3); }
export function junk(W, x, z, s = 1, k) { W.prop(k || 'junk' + (Math.abs(Math.round(x * 3 + z)) % 3), x, z, x * 1.3 + z, { s, round: true, shrink: 0.75 }); }
// a warehouse: blank concrete mass
export function warehouse(W, x0, z0, x1, z1, h = 12, o = {}) {
  W.building(x0, z0, x1, z1, h, { s: o.s || ['concrete', '#7c7a76'], win: false, trim: ['concrete', '#6a6864'], plinth: ['concrete', '#5e5c58'], ...o });
  if (!W.geo || o.far) return;
  const y = o.y ?? W.y((x0 + x1) / 2, (z0 + z1) / 2), m = W.set(W.m(x0, z0), ['concrete', '#6e6c68']);
  for (let x = x0 + 3; x < x1 - 1; x += 6) { m.box(x - 0.3, o.gap && x > o.gap[0] && x < o.gap[1] ? y + 4.5 : y, z1, x + 0.3, y + h, z1 + 0.25, 'bd'); m.box(x - 0.3, y, z0 - 0.25, x + 0.3, y + h, z0, 'fd'); }
  for (let z = z0 + 3; z < z1 - 1; z += 6) { m.box(x1, y, z - 0.3, x1 + 0.25, y + h, z + 0.3, 'd'); m.box(x0 - 0.25, y, z - 0.3, x0, y + h, z + 0.3, 'd'); }
  if (h < 8) return;
  // a clad clerestory, a string course and plant on the roof
  W.set(m, ['corr', o.clad || '#6a6c6c']).box(x0 - 0.35, y + h - 2.6, z0 - 0.35, x1 + 0.35, y + h - 0.3, z1 + 0.35, 'td');
  W.set(m, ['concrete', '#5e5c58']).box(x0 - 0.4, y + h - 3, z0 - 0.4, x1 + 0.4, y + h - 2.6, z1 + 0.4);
  const r = rng(Math.abs(Math.round(x0 * 7 + z0 * 3)) + 1);
  for (let i = 0; i < 3; i++) { const x = lerp(x0 + 4, x1 - 8, r()), z = lerp(z0 + 4, z1 - 8, r()), w = r.range(2, 5); W.set(m, ['corr', '#74767a']).box(x, y + h, z, x + w, y + h + r.range(1.2, 3), z + w, 'd'); }
  if (W.det) { W.set(m, ['rust', '#6a5e54']); for (const [x, z] of [[x0 - 0.5, z0 + 1], [x1 + 0.5, z1 - 1], [x0 - 0.5, z1 - 1], [x1 + 0.5, z0 + 1]]) m.cyl(x, y, z, 0.14, 0.14, h - 3, 6, false); }
}
// a roller shutter on a wall
export function shutter(W, x, z, ry, w = 5, h = 4.5, y) {
  y ??= W.y(x, z); W.hung.push([x, y + h / 2, z, w + 0.6, h + 1]);
  W.local(x, y, z, ry, (m, set) => { set(['iron', '#3a3c3e']).box(-w / 2 - 0.3, 0, 0, w / 2 + 0.3, h + 0.5, 0.3, 'bd'); set(['corr', '#7a7c7e']).box(-w / 2, 0, 0.3, w / 2, h, 0.34, 'bd'); });
}

// A gate in a wall running along z at x, facing the road on side `dir` (+1 road is east).
export function sideGate(W, x, z, dir, o = {}) {
  const y = W.y(x, z), st = o.s || ['stone', '#8e887c'], half = o.half || 22;
  for (const s of [-1, 1]) {
    W.wall(x, z + s * 3.5, x, z + s * half, 1.3, st, 0.6, { broken: o.broken, cap: ['trim', '#a8a090'] });
    W.block(x, z + s * 3.5, 1.1, 3.2, 1.1, st, { y }); W.ball(x, y + 3.6, z + s * 3.5, 0.4, 0.4, 0.4, ['trim', '#a8a090']);
    if (!o.gone) W.local(x, y, z + s * 3, Q + (o.open ? s * 1.2 : 0), (m, set) => { set(['iron', '#22201e']); for (let i = 0; i <= 13; i++) { const u = s * i * 0.22; m.box(u - 0.02, 0.1, -0.02, u + 0.02, 2.6, 0.02); } for (const v of [0.3, 1.3, 2.4]) m.box(Math.min(0, s * 2.9), v, -0.03, Math.max(0, s * 2.9), v + 0.06, 0.03); }, 1);
  }
  if (!o.open && !o.gone) W.solid(x - 0.2, z - 3.5, x + 0.2, z + 3.5).cam = false;
}
// The brutalist mass of Central Services, front at z facing south.
export function centralServices(W, cx, z, o = {}) {
  const y = o.y ?? W.y(cx, z), c = ['board', '#807c74'], d = ['concrete', '#66635e'], e = ['concrete', '#55534f'];
  W.building(cx - 60, z - 50, cx + 60, z, 22, { s: c, win: false, trim: d, plinth: d, y, far: o.far, crown: false });
  W.building(cx - 25, z - 40, cx + 25, z - 10, 48, { s: c, win: false, trim: d, y, far: o.far, solid: false });
  W.building(cx - 10, z - 32, cx + 10, z - 18, 70, { s: d, win: false, trim: d, y, far: o.far, solid: false });
  for (const s of [-1, 1]) W.building(cx + s * 44 - 12, z - 44, cx + s * 44 + 12, z - 16, s > 0 ? 36 : 30, { s: d, win: false, trim: e, y, far: o.far, solid: false });
  if (W.geo) {
    const m = o.far ? W.far() : W.m(cx, z);
    W.set(m, d); for (let x = -58; x <= 58; x += 6) if (Math.abs(x) > 9) { m.box(cx + x - 0.8, y, z, cx + x + 0.8, y + 24, z + 1.5, 'bd', 0.6); m.box(cx + x - 1.1, y, z, cx + x + 1.1, y + 3, z + 2.4, 'bd', 0.6); }
    for (let x = -24; x <= 24; x += 4) m.box(cx + x - 0.4, y + 22, z - 10, cx + x + 0.4, y + 48, z - 9, 'bd');
    for (let x = -8; x <= 8; x += 4) m.box(cx + x - 0.3, y + 48, z - 18, cx + x + 0.3, y + 70, z - 17.3, 'bd');
    // heavy bands tie the masses together
    W.set(m, e); m.box(cx - 61, y + 19, z - 1, cx + 61, y + 21, z + 1.1, 'b'); m.box(cx - 26, y + 44, z - 41, cx + 26, y + 47, z - 8.4); m.box(cx - 26, y + 30, z - 41, cx + 26, y + 31.2, z - 8.6);
    m.box(cx - 12, y + 64, z - 34, cx + 12, y + 71, z - 16); m.box(cx - 6, y + 71, z - 29, cx + 6, y + 76, z - 21, 'd');
    W.set(m, ['iron', '#3a3c3e']).cyl(cx, y + 76, z - 25, 0.5, 0.12, 16, 6);
    if (!o.far) {
      for (let x = -55; x <= 55; x += 6) if (Math.abs(x) > 12) for (const v of [6, 12]) {
        W.set(m, ['matte', '#141516']).rect(cx + x - 1.8, y + v, cx + x + 1.8, y + v + 3.5, z + 0.04);
        W.set(m, ['iron', '#3c3e40']); for (let q = 0.3; q < 3.5; q += 0.5) m.box(cx + x - 1.8, y + v + q, z, cx + x + 1.8, y + v + q + 0.15, z + 0.3, 'b');
      }
      for (const s of [-1, 1]) { W.set(m, ['rust', '#6e6258']).tube([[cx + s * 13.5, y + 16, z + 0.8], [cx + s * 60, y + 16, z + 0.8]], 0.5, 0.5, 8); W.set(m, ['concrete', '#6a665e']).cyl(cx + s * 44, y + 30, z - 30, 2.4, 1.7, 22, 12); }
    }
    W.set(m, c).box(cx - 12, y + 10, z, cx + 12, y + 14, z + 8);
    W.set(m, e).box(cx - 12.5, y + 14, z, cx + 12.5, y + 14.8, z + 8.5);
    W.set(m, c); m.box(cx - 12, y, z, cx - 9, y + 10, z + 8, 'd', 0.6); m.box(cx + 9, y, z, cx + 12, y + 10, z + 8, 'd', 0.6);
    m.set('#ffb060', MAT.hall, 0.5, 7); m.paneF(cx - 9, y, cx + 9, y + 10, z + 0.1); m.em = 0; m.aux = 0;
    W.set(m, ['glow', '#ffc888', 2]); for (const x of [-5, 0, 5]) m.box(cx + x - 1, y + 9.9, z + 3, cx + x + 1, y + 10, z + 4); m.em = 0;
  }
  if (!o.far) W.light(cx, y + 7, z + 5, '#ffc080', 1.5, 20, { bake: false });
  W.solid(cx - 12, z, cx - 9, z + 8); W.solid(cx + 9, z, cx + 12, z + 8);
  W.sign('CENTRAL SERVICES', cx, y + 12, z + 8.05, 20, 2.6, 0, 'stencilk');
  W.emit('beacon', cx, y + 93, z - 25, 2, { far: 800 });
}

// A street of decaying blocks along a polyline. Keeps `clear` metres free each side.
export function ruinscape(W, pts, o = {}) {
  const r = W.L, clear = o.clear || 12, placed = o.placed || [];
  const P = smoothPath(pts, o.gap || 26);
  P.forEach(([x, z], i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    for (const s of [-1, 1]) for (let row = 0; row < (o.rows || 2); row++) {
      const w = r.range(10, 20), d = r.range(10, 20), off = clear + 12 + row * 30 + r.range(0, 6), cx = x + nx * s * off, cz = z + nz * s * off, k = r(), h = r.range(o.min || 12, o.max || 40);
      const R = [cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2];
      if (pathDist(pts, cx, cz) < clear + Math.max(w, d) * 0.6 || placed.some(q => R[0] < q[2] + 3 && R[2] > q[0] - 3 && R[1] < q[3] + 3 && R[3] > q[1] - 3) || (o.skip && o.skip(cx, cz))) continue;
      placed.push(R);
      if (row) W.building(...R, h * 1.3, { fac: k < 0.5 ? 'ruinA' : 'ruinB', tint: [150, 148, 145], far: true, solid: false });
      else if (k < (o.shell ?? 0.35)) W.ruin(...R, r.range(4, 9), { s: r.pick([['mossbrick', '#8a8078'], ['concrete', '#7a7874'], ['brick', '#8a7060']]), ivy: o.ivy });
      else if (k < 0.6) W.building(...R, Math.min(h, 18), { s: r.pick([['concrete', '#85817a'], ['brick', '#8a6c5c'], ['peel', '#8e8a80']]), broken: 0.8, trim: ['concrete', '#6a6864'] });
      else W.building(...R, h, { fac: k < 0.8 ? 'ruinA' : 'ruinB', tint: [160, 156, 150] });
    }
    // roadside debris
    if (o.debris !== false) for (let j = 0; j < 2; j++) {
      const s = r() < 0.5 ? -1 : 1, off = clear - r.range(0, 3), px = x + nx * s * off + r.range(-6, 6), pz = z + nz * s * off + r.range(-6, 6), k = r(), ry = r() * 6;
      if (pathDist(pts, px, pz) < clear - 4 || (o.skip && o.skip(px, pz))) continue;
      if (k < 0.3) W.prop('wreck', px, pz, ry); else if (k < 0.6) junk(W, px, pz, 0.7, 'junk0'); else if (k < 0.75) W.prop('barrier', px, pz, ry); else if (k < 0.88) W.lamppost(px, pz, ry, !!o.lit); else W.prop('tyre', px, pz, ry);
    }
  });
  return placed;
}
// point and heading at fraction t along a polyline
export function alongPath(pts, t, off = 0) {
  let L = 0; const seg = []; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push(l); L += l; }
  let d = t * L, i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++];
  const [ax, az] = pts[i], [bx, bz] = pts[i + 1], u = d / seg[i], dx = (bx - ax) / seg[i], dz = (bz - az) / seg[i];
  return [ax + (bx - ax) * u - dz * off, az + (bz - az) * u + dx * off, Math.atan2(dx, dz)];
}

// The Central Library Archive seen from outside; front at z facing south.
export function libraryFront(W, cx, z, o = {}) {
  const y = o.y ?? 0, st = ['ashlar', '#b4a890'], tr = ['trim', '#cfc4ac'], far = o.far;
  W.building(cx - 45, z - 40, cx + 45, z - 8, 24, { s: st, trim: tr, y, fh: 8, bay: 6, ww: 2.4, wh: 5.5, sill: 2, lit: 0.5, far, bands: true });
  W.box(cx - 24, y - 2, z - 8, cx + 24, y + 3, z + 2, tr);
  for (let i = 0; i < 10; i++) W.box(cx - 22, y - 2, z + 2 + i * 0.6, cx + 22, y + 2.7 - i * 0.3, z + 2.6 + i * 0.6, tr);
  W.G.floor(cx - 24, z - 8, cx + 24, z + 2, y + 3); W.G.floor(cx - 22, z + 2, cx + 22, z + 8, y + 3, y, 'z');
  for (let i = 0; i < 8; i++) W.column(cx - 21 + i * 6, z, 17, 1.1, tr, { y: y + 3 });
  W.box(cx - 24, y + 20, z - 9, cx + 24, y + 24, z + 2, tr);
  W.local(cx, y + 24, z + 2, 0, (m, set) => { set(tr).prism([[-25, 0], [25, 0], [0, 9]], -12, 0); set(['brass', '#c8a050']).cyl(0, 0, -30, 14, 14, 6, 24); set(['roof', '#5a7a6a']).ball(0, 6, -30, 14, 13, 14, 24, 12); set(['brass', '#c8a050']).cyl(0, 18, -30, 1.5, 0.2, 8, 8); });
  W.sign('CENTRAL LIBRARY ARCHIVE', cx, y + 22, z + 2.05, 40, 3, 0, 'carved');
  W.door(o.door, cx, z - 8, 0, { y: y + 3, w: 7, h: 11, s: ['brass', '#8a6a3a'], frame: tr });
  if (o.door) W.spots[o.door].y = y + 3;
  for (const s of [-1, 1]) { W.block(cx + s * 27, z + 5, 3, 4, 3, tr, { y }); on(W, 'statue', cx + s * 27, y + 4, z + 5, 0, { s: 2.6 }); for (let i = 0; i < 4; i++) on(W, 'statue', cx + s * (29 + i * 4.5), y + 24.4, z - 9, 0, { s: 1.8 }); }
}

// Heaps of scrap lining a set of paths, leaving clearings open.
export function scrapfield(W, paths, clears, box, o = {}) {
  const free = (x, z, m = 0) => { let d = 1e9; for (const p of paths) d = Math.min(d, pathDist(p, x, z) - (o.w || 6)); for (const [cx, cz, r] of clears) d = Math.min(d, Math.hypot(x - cx, z - cz) - r); return d - m; };
  const r = W.L, n = o.n || 220, taken = [];
  // keep heaps from growing through one another
  const claim = (x, z, R) => { if (taken.some(q => Math.hypot(q[0] - x, q[1] - z) < (q[2] + R) * 0.8)) return false; taken.push([x, z, R]); return true; };
  const C = [];
  for (let i = 0; i < n * 4 && i < 4000; i++) {
    const x = r.range(box[0], box[2]), z = r.range(box[1], box[3]), d = free(x, z), k = r(), s = r.range(0.8, 1.5);
    if (d < 3 || d > (o.depth || 40)) continue;
    if (d > 14 && k >= 0.45 && k < 0.6) { const R = r.range(8, 16), h = r.range(6, 16); if (claim(x, z, R)) { if (W.geo) Nat.heap(W.m(x, z), x, W.y(x, z) - 0.3, z, R, h, i, W.det, false, W.G.terrain); W.post(x, z, R * 0.8); } }
    else C.push([i, x, z, d, k, s]);
  }
  for (const [i, x, z, d, k, s] of C) {
    if (d < 9) { if (!claim(x, z, 2.5)) continue; if (k < 0.5) junk(W, x, z, s, 'junk0'); else if (k < 0.65) W.prop('wreck', x, z, k * 40); else if (k < 0.75) W.prop('drum', x, z); else if (k < 0.82) W.prop('tyre', x, z); else if (k < 0.9) W.prop('spool', x, z, k * 9); }
    else if (k < 0.45) { const big = k < 0.2, R = (big ? 4.2 : 2.6) * s * 1.3; if (!claim(x, z, R)) continue; if (W.geo) Nat.heap(W.m(x, z), x, W.y(x, z) - 0.2, z, R, R * 0.75, i, W.det, true, W.G.terrain); W.post(x, z, R * 0.75, W.y(x, z) + R * 0.7); }
    else if (k >= 0.6 && k < 0.66) { if (claim(x, z, 3.5)) W.container(x, z, k * 30, r.pick(['#6a4a3a', '#4a5a5a', '#6a6040']), { rusty: true }); }
  }
  return free;
}

// Scraps trodden into the ground in loose drifts. Purely visual.
export function litter(W, n, x0, z0, x1, z1, ok, o = {}) {
  if (!W.geo || !W.det) return;
  const r = rng(n * 7 + Math.abs(Math.round(x0))), cols = [['rust', '#7a6a5e'], ['plate', '#6a6660'], ['corrust', '#7a6e64'], ['paint', '#6a5e54']], stone = o.stone || '#7a6e62';
  for (let i = 0, t = 0; i < n * (W.det > 1 ? 1 : 0.4) && t < n * 5; t++) {
    const cx = r.range(x0, x1), cz = r.range(z0, z1); if (ok && !ok(cx, cz)) continue; i++;
    const m = W.m(cx, cz, 2), k = r.int(3, 7), R = r.range(0.8, 2.5);
    for (let j = 0; j < k; j++) {
      const x = cx + r.range(-R, R), z = cz + r.range(-R, R), y = W.y(x, z) + (o.y || 0), q = r(), s = r.range(0.5, 1.4) * (o.s || 1);
      if (q < 0.5) { m.set(scalec(stone, r.range(0.75, 1.1)), MAT.rock); Nat.lump(m, x, y, z, 0.16 * s, 0.1 * s, 0.13 * s, i * 8 + j, 6, 4, 0.5); continue; }
      const [mat, c] = r.pick(cols); m.set(scalec(c, r.range(0.8, 1.15)), MAT[mat]);
      m.at(x, y, z, r() * 6.28, 1, r.range(-0.2, 0.2), r.range(-0.2, 0.2));
      if (q < 0.85) { // a bent, ragged offcut
        const a = 0.22 * s, b = 0.15 * s, c = r.range(0.02, 0.08);
        m.quad([-a, 0.01, b * 0.8], [0, c, b], [a * 0.1, c, -b], [-a * 0.8, 0.01, -b * 0.7]); m.quad([0, c, b], [a, 0.01, b * 0.6], [a * 0.9, 0.01, -b * 0.9], [a * 0.1, c, -b]);
      } else m.box(-0.45 * s, -0.02, -0.025, 0.45 * s, 0.04, 0.025, 'd');
      m.pop();
    }
  }
}
// A trodden way painted into the ground: returns mix and tint functions for W.terrain.
export function trodden(paths, w, base, dark, mix, on = 0) {
  const B = rgb(base), D = rgb(dark), at = (x, z) => { let d = 1e9; for (const p of paths) d = Math.min(d, pathDist(p, x, z)); return 1 - sstep(w * 0.6, w * 1.5, d); };
  return { mix: (x, z) => lerp(mix(x, z), on, at(x, z)), col: (x, y, z) => mixc(B, D, at(x, z)) };
}

// A lancet window of leaded glass set in a stone surround on a wall.
export function lancet(W, x, y, z, ry, h = 6, k = 'glassw', o = {}) {
  const w = h * 0.4, st = o.s || ['trim', '#a8a090'];
  W.hung.push([x, y + h / 2, z, w + 1, h + 1]);
  W.local(x, y, z, ry, (m, set) => {
    const r = w / 2, sp = h - 1.25 * r, n = 8;
    // the same pointed arch the glass was painted to
    const edge = (t, g) => { const a = Math.acos(0.6 / 1.6) * t; return [-(0.6 * r) + Math.cos(a) * (1.6 * r + g), sp + Math.sin(a) * (1.6 * r + g)]; };
    const L = g => { const P = [[r + g, -g]]; for (let i = 0; i <= n; i++) P.push(edge(i / n, g)); for (let i = n - 1; i >= 0; i--) { const [u, v] = edge(i / n, g); P.push([-u, v]); } P.push([-r - g, -g]); return P; };
    const A = L(-0.02), B = L(0.28);
    set(['matte', '#0c0c0e']).prism(A, 0, 0.03, 'f');
    set(st);
    for (let i = 0; i < A.length - 1; i++) {
      const a = A[i], b = A[i + 1], c = B[i + 1], d = B[i];
      m.quad([a[0], a[1], 0.25], [d[0], d[1], 0.25], [c[0], c[1], 0.25], [b[0], b[1], 0.25], [0, 0, 1]);
      m.quad([a[0], a[1], 0], [a[0], a[1], 0.25], [b[0], b[1], 0.25], [b[0], b[1], 0]);
      m.quad([d[0], d[1], 0.25], [d[0], d[1], 0], [c[0], c[1], 0], [c[0], c[1], 0.25]);
    }
    m.bevel(-r - 0.45, -0.3, 0, r + 0.45, 0, 0.4, 0.04, 'b');
    const c = CARDS[k]; m.set(o.tint || NEUTRAL, MAT.card, o.em ?? 1.1); m.card([-r, 0, 0.06], [r, 0, 0.06], [r, h, 0.06], [-r, h, 0.06], c, [0, 0, 1]); m.em = 0;
  });
  if (o.shaft !== false) { const nx = Math.sin(ry), nz = Math.cos(ry); W.shaft(x + nx * 0.3, y + h * 0.55, z + nz * 0.3, nx * 9, -(y + h * 0.5), nz * 9 + 1.5, w * 0.5, o.col || '#ffd8a0', o.a ?? 0.07); W.light(x + nx * 3, y + 1, z + nz * 3, o.col || '#ffd8a0', 0.8, 10, { dyn: false }); }
}

// A heavy stage curtain with deep folds and a pelmet.
export function curtain(W, x, z, w, h, col = '#2a5a4a', trim = '#b89858') {
  if (!W.geo) return;
  const m = W.m(x, z), n = Math.round(w / (W.det > 1 ? 0.08 : 0.2)), rows = W.det > 1 ? 8 : 3;
  const sheet = (y0, y1, dz, pitch, amp, c, scallop = 0) => {
    m.set(c, MAT.velvet); const base = m.n;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
      const u = i / n, v = j / rows, px = (u - 0.5) * w, ph = px / pitch * 6.283 + Math.sin(px * 1.3) * 0.8, a = amp * (1.25 - 0.5 * v) * (0.8 + 0.3 * Math.sin(px * 2.1));
      const sl = Math.cos(ph) * a / pitch * 6.283, l = Math.hypot(sl, 1), lo = y0 - scallop * Math.abs(Math.sin(u * Math.PI * 6));
      m.v(x + px, lo + (y1 - lo) * v, z + dz + Math.sin(ph) * a, -sl / l, 0, 1 / l, (0.55 + 0.45 * (Math.sin(ph) * 0.5 + 0.5)) * (0.7 + 0.3 * v));
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i; m.idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1, a, a + n + 2, a + 1, a, a + n + 1, a + n + 2); }
  };
  sheet(0, h, 0, 0.7, 0.13, col); sheet(h - 0.9, h + 0.2, 0.3, 0.5, 0.06, col, 0.5);
  W.set(m, ['brass', trim]).box(x - w / 2 - 0.2, h + 0.2, z + 0.1, x + w / 2 + 0.2, h + 0.45, z + 0.5);
  for (const s of [-1, 1]) { m.cyl(x + s * (w / 2 + 0.1), 0, z + 0.2, 0.08, 0.08, h + 0.3, 10); m.ball(x + s * (w / 2 + 0.1), h + 0.6, z + 0.3, 0.18, 0.18, 0.18, 10, 6); }
}

// Doctor Washburn's desk, its owner seated on the north side.
export function studyDesk(W, x, z) {
  const y = W.prop('bigdesk', x, z, S, { sx: 1.25, sz: 1.15, sy: 1.05 });
  on(W, 'monitor', x - 1.0, y, z - 0.2, PI + 0.5, { glow: 0.35 }); on(W, 'laptop', x + 0.95, y, z - 0.15, PI - 0.6, { glow: 0.35, s: 1.2 });
  W.solid(x - 1.3, z - 0.45, x - 0.7, z + 0.05, y + 0.55).cam = false; // keeps conversation cameras off the screen
  on(W, 'paperstack', x + 0.55, y, z + 0.25, 0.3, { s: 0.8 }); on(W, 'paperstack', x - 0.5, y, z + 0.3, -0.2, { s: 0.6 }); on(W, 'kclock', x - 1.25, y, z + 0.35, 0.4);
  on(W, 'lamp', x + 1.3, y, z + 0.35, 0, { s: 0.8 }); on(W, 'telephone', x + 0.6, y, z - 0.3, PI);
  W.prop('execchair', x, z - 1.3, S, { s: 1.1, solid: false });
}

// A raised stone bed of shrubs and flowers.
export function flowerbed(W, x0, z0, x1, z1, h = 0.45, o = {}) {
  const st = o.s || ['ashlar', '#8a847a'];
  W.box(x0, 0, z0, x1, h, z1, st, { solid: true, bevel: 0.03 });
  W.box(x0 - 0.05, h - 0.08, z0 - 0.05, x1 + 0.05, h, z1 + 0.05, ['trim', '#a8a294'], { bevel: 0.02 });
  W.box(x0 + 0.15, h, z0 + 0.15, x1 - 0.15, h + 0.02, z1 - 0.15, ['dirt', '#3e3226'], { skip: 'd' });
  if (!W.geo) return;
  const r = rng(Math.abs(Math.round(x0 * 31 + z0 * 17)) + 99), m = W.m((x0 + x1) / 2, (z0 + z1) / 2), w = x1 - x0 - 0.5, d = z1 - z0 - 0.5;
  if (!W.det) { W.box(x0 + 0.25, h, z0 + 0.25, x1 - 0.25, h + 0.4, z1 - 0.25, ['foliage', '#3e5a30'], { bevel: 0.15 }); return; }
  const n = Math.max(1, Math.round(w * d / 1.6));
  for (let i = 0; i < n; i++) {
    const t = (i + r()) / n, u = 0.25 + 0.5 * r();
    Nat.bush(m, r, x0 + 0.25 + w * (w > d ? t : u), h, z0 + 0.25 + d * (w > d ? u : t), r.range(0.45, 0.75), 'leaf1', [160, 175, 150], W.det);
  }
  for (let i = 0; i < w * d * (W.det > 1 ? 9 : 4); i++) Nat.tuft(m, r, x0 + 0.25 + w * r(), h, z0 + 0.25 + d * r(), r() < 0.7 ? 'grass2' : 'grass0', 0.75);
}

// A string of warm bulbs sagging between two points.
export function festoon(W, a, b, sag = 0.6) {
  if (!W.geo) return;
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(3, Math.round(L / 0.7)), m = W.m(a[0], a[2]);
  const P = t => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)];
  W.set(m, ['rubber', '#151515']).tube(Array.from({ length: 9 }, (_, i) => P(i / 8)), 0.012, 0.012, 4);
  W.set(m, ['glow', '#ffc070', 3]);
  for (let i = 1; i < n; i++) { const [x, y, z] = P(i / n); m.ball(x, y - 0.07, z, 0.045, 0.055, 0.045, 6, 4); }
  m.em = 0;
}

// A sheet laid over a still form, head toward -z.
export function shroud(W, x, y, z, col = '#a39d92') {
  if (!W.geo) return;
  const m = W.set(W.m(x, z), ['cloth', col]), nx = 18, nz = 30, base = m.n;
  const bump = (u, v, cu, cv, ru, rv, h) => h * Math.exp(-(((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2));
  const H = (u, v) => {
    const body = Math.max(bump(u, v, 0, -0.72, 0.13, 0.15, 0.2), bump(u, v, 0, -0.38, 0.3, 0.3, 0.22), bump(u, v, 0, 0.02, 0.26, 0.3, 0.19), bump(u, v, 0.11, 0.45, 0.12, 0.4, 0.13), bump(u, v, -0.11, 0.45, 0.12, 0.4, 0.13), bump(u, v, 0.12, 0.82, 0.08, 0.08, 0.17), bump(u, v, -0.12, 0.82, 0.08, 0.08, 0.17));
    const edge = sstep(0, 0.3, 1 - Math.hypot(u / 0.75, v / 1.15) * 0.95);
    return (body + 0.01 * Math.sin(u * 23 + v * 5) * Math.sin(v * 9 + u * 3) + 0.03) * edge - 0.04 * (1 - edge);
  };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = (i / nx - 0.5) * 1.5, v = (j / nz - 0.5) * 2.3, e = 0.03, h = H(u, v);
    const dx = (H(u + e, v) - H(u - e, v)) / (2 * e), dz = (H(u, v + e) - H(u, v - e)) / (2 * e), l = Math.hypot(dx, 1, dz);
    m.v(x + u, y + h, z + v * 0.9, -dx / l, 1 / l, -dz / l, 0.8 + h);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; m.idx.push(a, c, d, a, d, b); }
}

// A fireplace with a canvas hung over the mantel.
export function hearth(W, R, side, u, art) {
  const [x, z, ry] = R.put('fireplace', side, u);
  W.pic(art, x - Math.sin(ry) * 0.14, R.y + 2.36, z - Math.cos(ry) * 0.14, 1.12, ry, { w: 1.5 });
}
