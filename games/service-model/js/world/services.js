// Central Services: the yard, Diagnostics, Data Compression and the junction outside.
import { N, S, E, Wd, NEUTRAL, PI, Q, STY, land, forest, on, stanchions, warehouse, shutter, junk, litter, skyline, alongPath } from './parts.js';
import { pathDist, rectDist, sstep, fbm, lerp, mixc, scalec, smoothPath, Nat, MAT } from './build.js';
import { rng } from '../util.js';

const QUEUE = ['labour', 'endo2', 'courier', 'cleaner', 'footman', 'maid', 'labour', 'endo2'];
// every model the valet has met, and many it has not
const CROWD = ['labour', 'footman', 'courier', 'endo2', 'maid', 'cleaner', 'labour', 'orderly', 'chef', 'endo2', 'doctor', 'labour', 'maid', 'courier', 'footman', 'cleaner', 'endo2', 'diag', 'labour', 'jack'];
const BIG = ['crab', 'kevin', 'crab', 'steve'];
const DYES = [[0.62, 0.5, 0.25, 0.8], [0.35, 0.45, 0.55, 0.8], [0.55, 0.3, 0.25, 0.8], [0.4, 0.5, 0.38, 0.8], [0.7, 0.7, 0.68, 0.6], [0.75, 0.45, 0.2, 0.8]];
const HUMANOID = new Set(['labour', 'footman', 'endo2', 'maid', 'orderly', 'doctor', 'jack']);

const CON = ['board', '#8a867e'], DARK = ['concrete', '#5c5a56'], MID = ['concrete', '#74716b'], IRON = ['iron', '#34363a'], RUST = ['rust', '#7a6a5e'], YEL = ['paint', '#b08a24'];

// A brutalist block whose south face carries deep fins, ledges and louvres, and no windows.
function block(W, x0, z0, x1, z1, h, o = {}) {
  const s = o.s || CON, fin = o.fin || MID, bay = o.bay || 6, keep = o.keep || [];
  W.building(x0, z0, x1, z1, h, { y: 0, s, win: false, trim: DARK, plinth: DARK });
  if (!W.geo) return;
  const m = W.m((x0 + x1) / 2, z1), r = rng(Math.abs(x0 * 13 + h));
  const free = (x, y0, y1, w = 0) => !keep.some(([a, b, c, d]) => x + w > a && x - w < b && y1 > c && y0 < d);
  // cornice and a heavy band under the roof
  W.set(m, fin).box(x0 - 0.5, h - 1.6, z1, x1 + 0.5, h + 0.6, z1 + 1.1, 'b', 0.7);
  W.set(m, DARK).box(x0 - 0.5, h - 2.1, z1, x1 + 0.5, h - 1.6, z1 + 0.5, 'b');
  const n = Math.round((x1 - x0) / bay), bw = (x1 - x0) / n;
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * bw, w = i === 0 || i === n ? 0.9 : 0.45;
    // fins stop short of anything painted on the wall
    let cuts = [[0, h - 2.1]];
    for (const [a, b, c, d] of keep) if (x + w > a && x - w < b) cuts = cuts.flatMap(([p, q]) => (d <= p || c >= q ? [[p, q]] : [[p, c], [d, q]].filter(([u, v]) => v - u > 0.5)));
    W.set(m, fin); for (const [p, q] of cuts) m.box(x - w, p, z1, x + w, q, z1 + 0.9, 'bd', p ? 1 : 0.6);
    if (i === n) break;
    const cx = x + bw / 2;
    for (let y = o.from ?? 7; y < h - 5; y += o.floor || 5) {
      if (!free(cx, y - 0.5, y + 3, bw / 2 - 0.5)) continue;
      const k = r();
      if (o.vents || k < 0.2) { // louvres
        W.set(m, ['matte', '#121314']).rect(cx - bw / 2 + 1, y, cx + bw / 2 - 1, y + 2.4, z1 + 0.03);
        if (W.det) { W.set(m, IRON); for (let v = 0.2; v < 2.4; v += 0.4) m.box(cx - bw / 2 + 1, y + v, z1, cx + bw / 2 - 1, y + v + 0.12, z1 + 0.25, 'b'); }
        if (o.ember && k < 0.22) { m.set('#ff5a20', MAT.hall, 0.5, r.int(0, 50)); m.paneF(cx - bw / 2 + 1, y, cx + bw / 2 - 1, y + 2.4, z1 + 0.05); m.em = 0; m.aux = 0; }
      } else {
        // a sunk panel, or a narrow service slot with a pilot lamp
        W.set(m, ['concrete', scalec(s[1], 0.62)]).rect(cx - bw / 2 + 1, y + 0.6, cx + bw / 2 - 1, y + 2.2, z1 + 0.03);
        if (k > 0.6) { W.set(m, ['matte', '#101112']).rect(cx - bw / 2 + 1.3, y + 1.2, cx + bw / 2 - 1.3, y + 1.6, z1 + 0.05); if (k > 0.85) { W.set(m, ['glow', o.lc || '#cfe4ff', 1.5]).rect(cx - 0.8, y + 1.33, cx + 0.8, y + 1.47, z1 + 0.07); m.em = 0; } }
        else if (W.det) { W.set(m, fin); for (let u = 1; u < 3; u++) { const q = lerp(cx - bw / 2 + 1, cx + bw / 2 - 1, u / 3); m.box(q - 0.12, y + 0.6, z1, q + 0.12, y + 2.2, z1 + 0.2, 'btd'); } }
      }
      W.set(m, fin).box(cx - bw / 2 + 0.8, y - 0.3, z1, cx + bw / 2 - 0.8, y + (o.vents || k < 0.2 ? 0 : 0.6), z1 + 0.4, 'b');
      W.set(m, fin).box(cx - bw / 2 + 0.8, y + 2.2 + (o.vents || k < 0.2 ? 0.2 : 0), z1, cx + bw / 2 - 0.8, y + 2.7, z1 + 0.3, 'b');
    }
  }
  // side fins
  W.set(m, fin);
  for (let z = z0 + 3; z < z1 - 2; z += 6) { m.box(x1, 0, z - 0.4, x1 + 0.6, h, z + 0.4, 'ld', 0.6); m.box(x0 - 0.6, 0, z - 0.4, x0, h, z + 0.4, 'rd', 0.6); }
  // plant on the roof
  for (let i = 0; i < 4; i++) { const x = r.range(x0 + 6, x1 - 10), z = r.range(z0 + 6, z1 - 14), w = r.range(3, 8), hh = r.range(2, 5); W.set(m, i % 2 ? ['corr', '#6e7072'] : DARK).box(x, h, z, x + w, h + hh, z + w * 0.8, 'd'); }
}

// A great doorway with a deep, lit throat. The throat is drawn in front of the wall.
function portal(W, x, w, h, name, o = {}) {
  const z = -30, d = o.d || 4, t = o.t || 1.6, s = o.s || MID, col = o.col || '#ffb060';
  for (const g of [-1, 1]) {
    W.box(x + g * w / 2, 0, z, x + g * (w / 2 + t), h + t, z + d, s, { solid: true, lo: 0.6 });
    W.box(x + g * (w / 2 + t), 0, z, x + g * (w / 2 + t + 1.2), h * 0.7, z + d * 0.6, DARK, { solid: true, lo: 0.6 });
    W.box(x + g * (w / 2 - 0.05), 0, z + d - 0.5, x + g * (w / 2 + 0.25), h, z + d + 0.08, IRON);
    for (let i = 0; i < 6; i++) W.box(x + g * (w / 2 + 0.3), i * 0.4, z + d, x + g * (w / 2 + t - 0.1), i * 0.4 + 0.4, z + d + 0.04, i % 2 ? ['paint', '#1a1a1a'] : YEL);
    W.box(x + g * (w / 2 + t / 2) - 0.2, h * 0.55, z + d, x + g * (w / 2 + t / 2) + 0.2, h * 0.55 + 0.6, z + d + 0.25, ['glow', col, 3]);
    W.glow(x + g * (w / 2 + t / 2), h * 0.55 + 0.3, z + d + 0.5, 1.6, col, 0.35);
  }
  W.box(x - w / 2 - t - 0.4, h, z, x + w / 2 + t + 0.4, h + t * 1.4, z + d + 0.5, s);
  W.box(x - w / 2 - t - 0.6, h + t * 1.4, z, x + w / 2 + t + 0.6, h + t * 1.4 + 0.4, z + d + 0.7, DARK);
  if (W.geo) {
    const m = W.m(x, z);
    m.set(col, MAT.hall, o.inner ?? 0.5, Math.abs(x) % 50); m.paneF(x - w / 2, 0, x + w / 2, h, z + 0.15); m.em = 0; m.aux = 0;
    for (let i = 1; i < 4; i++) {
      const q = z + d * i / 4;
      W.set(m, IRON); m.box(x - w / 2, 0, q - 0.15, x - w / 2 + 0.3, h, q + 0.15); m.box(x + w / 2 - 0.3, 0, q - 0.15, x + w / 2, h, q + 0.15); m.box(x - w / 2, h - 0.4, q - 0.15, x + w / 2, h, q + 0.15);
      W.set(m, ['glow', col, 2]).box(x - w * 0.3, h - 0.5, q + 0.3, x + w * 0.3, h - 0.42, q + 0.5);
    }
    // a blast door half raised
    W.set(m, ['plate', '#4a4c4e']).box(x - w / 2, h * (o.open || 0.82), z + 0.6, x + w / 2, h, z + 1);
    W.set(m, YEL).box(x - w / 2, h * (o.open || 0.82), z + 0.58, x + w / 2, h * (o.open || 0.82) + 0.3, z + 1.02);
    m.em = 0;
  }
  W.light(x, h * 0.5, z + d * 0.6, col, 1.6, Math.max(10, w * 1.4), { bake: false, glow: w * 0.5, ga: 0.12 });
  W.solid(x - w / 2, z, x + w / 2, z + 1.2);
  W.spot(name, x, z + d + 0.5, N);
  if (o.sign) W.sign(o.sign, x, h + t * 0.7, z + d + 0.58, w * 0.8, t * 0.9, 0, o.style || 'amber');
}

// A floodlight mast.
function mast(W, x, z, ry, h = 14) {
  W.cyl(x, z, 0.5, 0.8, DARK); W.cyl(x, z, 0.22, h, ['iron', '#5a5c5e'], { r1: 0.12, solid: false });
  W.local(x, h, z, ry, (m, set) => {
    set(IRON).box(-1.6, -0.1, -0.1, 1.6, 0.1, 0.1); m.box(-1.6, 0.9, -0.1, 1.6, 1.0, 0.1); m.box(-0.05, 0, -0.05, 0.05, 1, 0.05);
    for (let i = 0; i < 4; i++) for (const v of [0, 1]) { const u = -1.2 + i * 0.8; m.at(u, v, 0.1, 0, 1, 0, 0.5); set(IRON).box(-0.3, -0.25, -0.15, 0.3, 0.25, 0.15); set(['glow', '#ffe2b0', 3]).rect(-0.25, -0.2, 0.25, 0.2, 0.16); m.pop(); }
    m.em = 0;
  });
  const fx = x + Math.sin(ry) * 3, fz = z + Math.cos(ry) * 3;
  W.light(fx, h - 3, fz, '#ffd8a0', 1.3, 26, { bake: false }); W.glow(x + Math.sin(ry) * 0.6, h + 0.4, z + Math.cos(ry) * 0.6, 3.5, '#ffd8a0', 0.25);
}

// A run of low concrete barriers with gaps to walk through.
function jersey(W, ax, az, bx, bz, every = 4) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 3), ry = Math.atan2(-(bz - az), bx - ax);
  for (let i = 0; i < n; i++) {
    if (every && i % every === every - 1) continue;
    const t = (i + 0.5) / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), turn = ry + (((i * 37) % 7) - 3) * 0.015;
    W.local(x, 0, z, turn + Q, (m, set) => {
      set(['concrete', scalec('#8a867e', 0.85 + ((i * 13) % 5) * 0.06)]).prism([[-0.32, 0], [0.32, 0], [0.3, 0.1], [0.14, 0.35], [0.1, 0.9], [-0.1, 0.9], [-0.14, 0.35], [-0.3, 0.1]], -1.42, 1.42);
      if (i % 2) set(['paint', '#8a3a2a']).box(-0.115, 0.6, -1.2, 0.115, 0.8, 1.2, 'td');
    });
    W.obox(x, z, 2.84, 0.6, turn, 0.9).cam = false;
  }
}

// An open skip heaped with scrap.
function skip(W, x, z, ry, col = '#6a5a2a') {
  W.local(x, 0, z, ry, (m, set) => {
    set(['corrust', col]).prism([[-1.5, 0.15], [1.5, 0.15], [2.2, 1.6], [-2.2, 1.6]], -1, 1);
    set(IRON); m.box(-2.25, 1.55, -1.05, 2.25, 1.7, 1.05); for (const s of [-0.7, 0.7]) m.box(-1.5, 0, s - 0.08, 1.5, 0.15, s + 0.08);
    for (const u of [-1, 0, 1]) for (const s of [-1.03, 1.03]) m.box(u - 0.06, 0.2, s - 0.04, u + 0.06, 1.55, s + 0.04);
  });
  if (W.geo) {
    const m = W.m(x, z), r = rng(Math.abs(Math.round(x * 7 + z)) + 1); m.at(x, 1.7, z, ry);
    m.set(NEUTRAL, MAT.junk); Nat.lump(m, 0, -0.1, 0, 2.0, 0.6, 0.95, x, 10, 6);
    for (let i = 0; i < 7; i++) { m.set(r.pick(['#7a6a5e', '#5e6266', '#8a7a50']), r() < 0.5 ? MAT.rust : MAT.plate); m.at(r.range(-1.4, 1.4), 0.2, r.range(-0.5, 0.5), r() * 6, 1, r.range(-0.6, 0.6), r.range(-0.6, 0.6)); if (i % 2) m.box(-0.5, -0.03, -0.3, 0.5, 0.03, 0.3); else m.box(-0.9, -0.06, -0.06, 0.9, 0.06, 0.06); m.pop(); }
    m.pop();
  }
  W.obox(x, z, 4.2, 2.1, ry, 1.7).cam = false;
}

// A gantry crane straddling the scrap bays, running along z.
function crane(W, x, z0, z1, span = 16, h = 13) {
  const G = ['paint', '#8a6a2c'];
  for (const s of [-1, 1]) {
    const X = x + s * span / 2;
    W.box(X - 0.5, 0, z0, X + 0.5, 0.4, z1, DARK);
    W.box(X - 0.1, 0.4, z0, X + 0.1, 0.55, z1, IRON);
    for (let z = z0 + 2; z <= z1; z += 10) { W.box(X - 0.5, 0, z - 0.5, X + 0.5, h, z + 0.5, G, { solid: true, lo: 0.6 }); W.box(X - 0.6, 0, z - 0.6, X + 0.6, 1, z + 0.6, DARK); W.beam([X, h - 3, z], [X, h, z + (z + 10 > z1 ? -3 : 3)], 0.25, G); }
    W.box(X - 0.5, h, z0, X + 0.5, h + 1.4, z1, G); W.box(X - 0.6, h + 1.4, z0, X + 0.6, h + 1.55, z1, IRON); W.box(X - 0.6, h - 0.1, z0, X + 0.6, h + 0.05, z1, IRON);
  }
  W.mover({ kind: 'slide', x, y: h + 1.2, z: z0 + 6, d: [0, 0, z1 - z0 - 12], speed: 0.06 }, m => {
    W.set(m, G); for (const q of [-1.2, 1.2]) m.box(-span / 2 - 1, 0, q - 0.4, span / 2 + 1, 1.3, q + 0.4);
    for (const s of [-1, 1]) m.box(s * span / 2 - 0.6, -0.2, -2.2, s * span / 2 + 0.6, 0.8, 2.2);
    W.set(m, IRON).box(1, 1.3, -1.8, 4, 2.6, 1.8);
    W.set(m, ['paint', '#8a8a80']).box(-span / 2 + 1, -2.4, -1.2, -span / 2 + 3.4, 0, 1.2);
    W.set(m, ['clear', '#1a2026']).box(-span / 2 + 0.98, -1.8, -1.22, -span / 2 + 3.42, -0.6, 1.22, 'td');
    W.set(m, IRON); for (const q of [-0.5, 0.5]) m.box(2.5 + q - 0.04, -6, -0.04, 2.5 + q + 0.04, 1.3, 0.04);
    m.cyl(2.5, -7, 0, 1.6, 1.4, 0.8, 14, 2); W.set(m, G).cyl(2.5, -6.2, 0, 1.0, 0.5, 0.5, 10);
    W.set(m, ['glow', '#ff9020', 3]).box(2.3, 2.6, -0.2, 2.7, 3, 0.2); m.em = 0;
  });
}

// A concrete bay holding a heap of scrap, open to the west or east.
function bay(W, x, z, dir, seed) {
  const w = 10, d = 9, back = x - dir * w / 2, front = x + dir * w / 2;
  W.box(back - 0.4, 0, z - d / 2, back + 0.4, 4.5, z + d / 2, MID, { solid: true, lo: 0.6 });
  for (const s of [-1, 1]) W.box(back, 0, z + s * d / 2 - 0.4, front, 3.6, z + s * d / 2 + 0.4, MID, { solid: true, lo: 0.6 });
  if (W.geo) Nat.heap(W.m(x, z), x - dir * 0.5, 0, z, 5, 4.6, seed, W.det, false);
  W.solid(Math.min(back, front) + 1, z - d / 2, Math.max(back, front) - 1, z + d / 2, 3);
}

function stack(W, x, z, y, h, r = 2.2) {
  W.cyl(x, z, r, h, ['concrete', '#6e6a64'], { y, r1: r * 0.7, solid: false });
  for (const k of [0.8, 0.92]) { const rr = lerp(r, r * 0.7, k) + 0.05; W.cyl(x, z, rr, h * 0.06, ['paint', '#8a3a2c'], { y: y + h * k, r1: rr - 0.04, solid: false, caps: false }); }
  W.cyl(x, z, r * 0.7 + 0.3, 0.8, IRON, { y: y + h - 0.4, solid: false });
  W.emit('smoke', x, y + h + 1, z, 4, { far: 500, rate: 1.5, c: [0.16, 0.15, 0.15], a: 0.35 });
  W.emit('beacon', x, y + h + 0.6, z + r, 1, { far: 500 });
}

// An overhead pipe bridge between two points at height y.
function bridge(W, ax, az, bx, bz, y) {
  const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax), n = Math.round(L / 3);
  W.local(ax, y, az, ry, (m, set) => {
    set(IRON);
    for (const s of [-1.2, 1.2]) { m.box(0, 0, s - 0.1, L, 0.2, s + 0.1); m.box(0, 2.2, s - 0.1, L, 2.4, s + 0.1); for (let i = 0; i < n; i++) { const a = L * i / n, b = L * (i + 1) / n; m.beam([a, i % 2 ? 2.3 : 0.1, s], [b, i % 2 ? 0.1 : 2.3, s], 0.12); } }
    for (let i = 0; i <= n; i++) m.box(L * i / n - 0.08, 0, -1.2, L * i / n + 0.08, 0.15, 1.2);
    [[-0.6, 0.4, RUST], [0.3, 0.3, ['paint', '#5a6a70']], [0.9, 0.18, YEL]].forEach(([s, r, c]) => set(c).tube([[0, 0.2 + r, s], [L, 0.2 + r, s]], r, r, 8));
  });
}

export default {
  name: 'Central Services', look: 'yard', music: 'bureau', amb: 'hum',
  env: { dusk: { misc: [0.35, 0.6, 0, 1.1] } },
  build(W) {
    // ---------------- the yard, centred on x=0
    const roads = [[[0, 60], [0, 110]], [[0, 110], [-120, 200]], [[0, 110], [120, 200]], [[0, 110], [0, 260]], [[0, 110], [-160, 110]], [[0, 110], [160, 110]]];
    const H = land({ flats: [[-110, -120, 110, 130]], paths: roads.map(r => [r, 8]), amp: 18 });
    W.terrain(-160, -140, 160, 220, H, { step: 4, s: ['wild', '#6e6e52'], mix: (x, z) => Math.max(1 - sstep(0, 12, rectDist(x, z, -90, -110, 90, 75)), sstep(0.5, 0.7, fbm(x * 0.05, z * 0.05))) });
    W.area(-85, -95, 85, 170);
    // the queue winds back and forth in uneven loops, almost to the gate
    const q = [[-46, -25], [-46, -17], [-40, -13], [-26, -15], [-17, -10], [-19, -3], [-30, -1], [-44, -4], [-58, -1], [-61, 6], [-52, 11], [-38, 9], [-24, 10], [-14, 15], [-17, 22], [-30, 23], [-44, 21], [-52, 26], [-48, 33], [-36, 34], [-26, 34]];
    const line = smoothPath(q, 2);
    const lane = [[14, 58], [30, 36], [44, 12], [48, -8], [48, -26]];
    const walls = (x, z) => Math.min(rectDist(x, z, -70, -80, -22, -30), rectDist(x, z, -14, -62, 14, -30), rectDist(x, z, 22, -85, 74, -30), 84 - Math.abs(x), 64 - z);
    W.yard(-84, -100, 84, 64, 0.03, ['yard', '#77746e'], {
      mix: (x, z) => Math.max(1 - sstep(1, 9, walls(x, z)) * 1.2 + 0.1, sstep(0.55, 0.75, fbm(x * 0.06 + 3, z * 0.06)) * 0.8, (1 - sstep(4, 14, Math.hypot(x - 66, z - 18))) * 0.8) * sstep(1, 5, Math.min(pathDist(q, x, z), pathDist(lane, x, z), Math.abs(x) - 1)),
      col: (x, z) => mixc('#77746e', '#4e4640', Math.max(1 - sstep(0.5, 3.5, pathDist(q, x, z)), (1 - sstep(1, 5, pathDist(lane, x, z))) * 0.8, (1 - sstep(2, 5, Math.abs(x))) * 0.4)),
      shade: (x, z) => 0.6 + 0.4 * sstep(0, 6, walls(x, z)),
    });
    roads.forEach((r, i) => W.road(r, 8, ['road', '#58585a'], { wear: 0.5, lift: 0.05 + i * 0.006 }));

    // Diagnostics west, Data Compression middle, Decommissioning east
    block(W, -70, -80, -22, -30, 28, { s: ['board', '#8e8c86'], fin: ['concrete', '#7c7a74'], keep: [[-54, -38, 0, 17], [-63, -29, 18, 24], [-38, -30, 0, 5.5], [-62, -54, 0, 5]] });
    block(W, -14, -62, 14, -30, 13, { s: ['concrete', '#7a7262'], fin: ['concrete', '#665e50'], bay: 7, from: 99, keep: [[-14, 14, 0, 11]] });
    block(W, 22, -85, 74, -30, 36, { s: ['board', '#5e5c5a'], fin: ['concrete', '#4c4a48'], keep: [[39, 57, 0, 18], [29, 67, 24, 31], [30.5, 39, 0, 5]], vents: true, ember: true, floor: 6 });
    block(W, -20, -130, 20, -95, 74, { s: ['board', '#6e6c68'], bay: 5, from: 16, floor: 6, keep: [[-14, 14, 50, 60]] });
    W.sign('CORE', 0, 55, -94.9, 24, 8, 0, 'stencil');
    W.box(-8, 74, -120, 8, 84, -105, DARK); W.cyl(0, -112, 0.6, 18, IRON, { y: 84, r1: 0.15, solid: false });
    W.emit('beacon', 0, 103, -112, 2.5, { far: 600 });
    on(W, 'dish', -13, 74.4, -104, 0.4, { s: 1.6 }); on(W, 'dish', 13, 74.4, -106, -0.5, { s: 1.3 });
    bridge(W, -22, -50, -14, -50, 8); bridge(W, 14, -48, 22, -48, 8); bridge(W, -22, -70, 22, -70, 20);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) warehouse(W, s < 0 ? -120 : 86, -90 + i * 50, s < 0 ? -86 : 120, -50 + i * 50, 16 + i * 5, { y: 0 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const z0 = -90 + i * 50, h = 16 + i * 5, X = s * 86;
      for (const o of [10, 28]) { shutter(W, X, z0 + o, -s * Q, 6, 6, 0); W.box(X, 7, z0 + o - 4, X - s * 2.5, 7.3, z0 + o + 4, ['corr', '#5e6062']); }
      W.box(X, h - 5, z0 + 2, X - s * 0.3, h - 2, z0 + 38, ['corr', '#5a5c5e']);
      W.tube([[X - s * 0.8, 10, z0], [X - s * 0.8, 10, z0 + 40]], 0.35, RUST);
    }
    skyline(W, 0, -20, 420, 22, { a0: -1.5, a1: 1.5, min: 20, max: 70, fac: ['ruinA', 'ruinB'], tint: [120, 120, 122] });

    W.sign('DIAGNOSTICS', -46, 21, -29.95, 32, 5, 0, 'stencilk'); W.sign('DATA COMPRESSION™', 0, 9.2, -29.9, 20, 2.6, 0, 'warn'); W.sign('DECOMMISSIONING', 48, 27.5, -29.95, 36, 5, 0, 'stencil');
    portal(W, -46, 11, 13, 'diagdoor', { sign: 'Please wait to be called', style: 'screen', col: '#a8d0ff', inner: 0.6 });
    portal(W, 0, 5, 5, 'compdoor', { d: 2, t: 1, col: '#ffb040', inner: 0.8 });
    portal(W, 48, 12, 14, 'decom', { d: 5, t: 2, s: ['concrete', '#4a4846'], col: '#ff6a28', inner: 1.6, sign: 'All models admitted', style: 'alarm', open: 0.75 });
    W.emit('smoke', 48, 9, -26, 2, { rate: 1.2, c: [0.12, 0.1, 0.1], a: 0.25, vx: 0.3 });
    // red paint beside the doors, at human height
    W.sign('Abandon Hope\nAll Ye Who E', 34.8, 2.3, -29.95, 7.2, 3.2, 0, 'graffiti'); W.spot('graffiti', 35, -27, N);
    W.sign('First, know thyself', -34, 4, -29.95, 7, 1.8, 0, 'faded'); W.sign('You Know\nNothing', -34, 2.1, -29.95, 5, 2.5, 0, 'graffiti');
    W.sign('Pilot scheme|Now in operation', 8.5, 3, -29.9, 3.4, 1.4, 0, 'civic'); W.sign('Store more|In less space', -8.5, 3.4, -29.9, 4, 2.6, 0, 'ad3');
    W.sign('Queue here|All models', -58, 3.4, -29.9, 6, 2, 0, 'screen'); W.sign('Estimated wait|Unavailable', -27, 9, -29, 7, 2.2, 0, 'amber');
    W.sign('No refunds|No appeals', 65, 5, -29, 8, 2.4, 0, 'warn');
    W.spot('roof', -25, -30.6, 0.9, 28.4);

    // the waiting hundreds
    const R = rng(53); let len = 0; for (let i = 1; i < line.length; i++) len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    let n = 0, big = 0;
    for (let d = 2; d < len - 1; n++) {
      const k = R(), large = n % 17 === 9 && d < len - 20;
      if (large) d += 1.4;
      const [x, z, yaw] = alongPath(line, d / len, R.range(-0.6, 0.6)), back = yaw + PI + R.range(-0.35, 0.35);
      const wear = [R.range(0.3, 0.9), R.range(0.05, 0.6) * (1 - d / len * 0.6), 1];
      if (large) W.extra(BIG[big++ % 4], x, z, { yaw: back, solid: false, grime: wear, look: { dye: R.pick(DYES) } });
      else {
        const kind = CROWD[(n * 7 + (n >> 3)) % CROWD.length], hum = HUMANOID.has(kind);
        const pose = !hum ? undefined : k < 0.1 ? 'sitg' : k < 0.14 ? 'kneel' : k < 0.17 ? 'lie' : k < 0.4 ? 'slump' : k < 0.46 ? 'lopsided' : k < 0.52 ? 'fold' : k < 0.56 ? 'limp' : undefined;
        const look = { dye: R.pick(DYES) }; if (kind === 'labour' && R() < 0.3) look.h = R.range(1.1, 1.35);
        W.extra(kind, x, z, { yaw: back, pose, solid: false, grime: wear, look, filler: n % 2 });
      }
      d += (large ? 3.2 : 1.25) + R() * 0.7 + (R() < 0.08 ? 3 : 0);
    }
    W.spot('qend', -12, 34, Wd); W.spot('qtrans', -16, 34, Wd); W.spot('qjapes', -19.5, 34, Wd); W.spot('qskel', -22.5, 34, Wd); W.spot('qmid', -38, 16, N); W.spot('qhead', -40, -20, Wd - 0.6);
    W.spot('yard', 0, 52, N); W.spot('yardmid', 0, 0, N); W.spot('outside', 0, -22, S); W.spot('avenue', 79, -46, E);
    stanchions(W, [[-50.5, -25], [-50.5, -21.5], [-50.5, -18]]); stanchions(W, [[-41.5, -25], [-41.5, -22.5]]);
    // now and then one walks into Decommissioning
    [['labour', 0], ['endo2', 2], ['footman', 3]].forEach(([k, i]) => { const [x, z] = lane[i]; W.extra(k, x, z, { route: [...lane, [48, -29.5]], start: i + 1, mps: 1.1, solid: false, fade: true, grime: [0.8, 0.5, 1], not: ['c9'] }); });

    // ground markings
    const mark = (x0, z0, x1, z1, c = '#c8a030') => { if (W.geo) W.set(W.m(x0, z0, 1), ['marking', c]).top(x0, z0, x1, z1, 0.045); };
    for (let z = -18; z < 60; z += 6) mark(-0.12, z, 0.12, z + 3, '#c8c4b8');
    for (const s of [-1, 1]) for (let z = -20; z < 60; z += 12) mark(s * 5 - 0.1, z, s * 5 + 0.1, z + 11);
    for (let i = 0; i < 12; i++) mark(42 + i, -24, 42.5 + i, -21.5);
    for (let i = 0; i < 11; i++) mark(-51.5 + i, -25.5, -51 + i, -24.5, '#c8c4b8');
    for (let i = 0; i < 6; i++) mark(-3 + i, -27.5, -2.5 + i, -26);
    if (W.geo) for (let d = 4; d < 90; d += 7) { const [x, z, a] = alongPath(lane, d / 110), m = W.set(W.m(x, z, 1), ['marking', '#b04a30']); m.at(x, 0.045, z, a); m.quad([-1.2, 0, -0.6], [-1.2, 0, 0], [0, 0, 1.2], [0, 0, 0.6], [0, 1, 0]); m.quad([0, 0, 0.6], [0, 0, 1.2], [1.2, 0, 0], [1.2, 0, -0.6], [0, 1, 0]); m.pop(); }
    // drains
    for (const [x, z] of [[-8, 20], [10, -12], [-30, 42], [24, 4], [-66, 24], [52, 40]]) { W.box(x - 0.8, 0.03, z - 0.5, x + 0.8, 0.05, z + 0.5, ['grate', '#3a3a3a'], { skip: 'd' }); if (x > 20) W.emit('steam', x, 0.1, z, 1, { rate: 1.5, a: 0.16 }); }

    // the approach from the gate
    jersey(W, -7, 44, -7, 56, 0); jersey(W, 7, 44, 7, 56, 0);
    jersey(W, 16, 40, 26, 27, 3); jersey(W, 36, 38, 46, 22, 3);
    jersey(W, -64, -22, -64, -8, 3); jersey(W, -10, 2, -10, 11, 0);
    W.sign('Central Services|Diagnostics ← · Data Compression ↑ · Decommissioning →', 11.5, 3.2, 47, 6, 1.9, -0.35, 'civic', { posts: true });
    W.sign('← Diagnostics|Join the end of the queue', -10.5, 2.8, 42, 4.4, 1.5, 0.4, 'blue', { posts: true });
    W.prop('charger', -8.8, 39.5, 0.6);
    for (const [x, z] of [[-9, 27], [9, 27], [-9, -14], [12, -2]]) { W.lamppost(x, z, x > 0 ? Wd : E); }
    mast(W, -70, 16, E); mast(W, -30, 50, N); mast(W, 20, 18, -2.2); mast(W, 62, -16, Wd - 0.5);

    // around the queue: what those who waited too long left behind
    W.container(-74, -16, Q + 0.05, '#7a6a40', { rusty: true, L: 12 }); W.container(-74, -15, Q - 0.05, '#4a5a60', { rusty: true, y: 2.6, L: 12 }); W.container(-77.5, 2, Q, '#6a4a3a', { rusty: true, L: 12 });
    W.container(-70, 40, 0.4, '#5a6a50', { rusty: true }); W.container(-60, 54, 0.1, '#7a5a48', { rusty: true, L: 12 }); W.container(-61, 54, 0.2, '#6a6a60', { rusty: true, y: 2.6 });
    for (const [x, z] of [[-72, -26], [-20, 44], [-66, 30]]) junk(W, x, z, 0.9, 'junk0');
    junk(W, -74, 52, 1.3, 'junk1');
    W.prop('wreck', -44, 46, 1.9); W.prop('wreck', -76, 26, 0.3);
    for (const [x, z, a] of [[-36, 4, 0.2], [-44, 15.5, 2.8], [-28, 28.5, 1.1], [-66, -2, 0.5]]) W.prop(x < -40 ? 'cart' : 'gurney', x, z, a);
    for (const [x, z] of [[-24, -8], [-54, 18], [-33, 15]]) { W.prop('drum', x, z); W.prop('barrel', x + 0.8, z + 0.4, 1); }
    W.extra('endo2', -27, 4.5, { pose: 'lie', yaw: 1, solid: false, grime: [1, 0.8, 0] }); W.extra('labour', -57, 36, { pose: 'lie', yaw: 2.2, solid: false, grime: [1, 0.8, 0] }); W.extra('crab', -58, 44, { yaw: 2, solid: false, grime: [1, 0.9, 0] }); W.post(-58, 44, 1.3, 1.4).cam = false;

    // east of the way in: the overflow of Data Compression and the scrap bays
    for (const [x, z] of [[30, 10], [31.4, 10.2], [30.6, 11.6], [17, -22], [18.4, -21.6], [17.6, -20.4], [-18, -24], [-17, -22.6]]) W.prop('cubes', x, z, x, { lod: true });
    on(W, 'cubes', 30.6, 1.3, 10.6, 0.4, { lod: true });
    W.prop('forklift', 26, 12, 1.2);
    skip(W, 22, -6, 0.3); skip(W, 13, 14, 1.4, '#4a5a50'); skip(W, 58, -18, -0.2, '#6a3a2a');
    crane(W, 68, -6, 46);
    bay(W, 70, 4, -1, 3); bay(W, 70, 14, -1, 8); bay(W, 70, 24, -1, 12);
    W.extra('haulerF', 66, 38, { yaw: Wd + 0.3, grime: [0.7, 0.3, 1] });
    W.container(78, -20, Q, '#6a5a48', { rusty: true, L: 12 }); W.container(78, -20, Q + 0.06, '#7a4a3a', { rusty: true, y: 2.6 });
    W.container(50, 52, 0.15, '#4a5a60', { rusty: true, L: 12 }); W.container(51, 55, 0.1, '#7a6a40', { rusty: true, L: 12 }); W.container(50, 53, 0.3, '#5a6a50', { rusty: true, y: 2.6 });
    W.prop('generator', 24, 50, 0.2); W.prop('tankv', 30, 56, 0, { round: true }); W.prop('tankv', 33.5, 57, 1, { round: true });
    W.prop('crates', 18, 52, 0.4); W.prop('crates', 40, -14, 2); W.prop('spool', 54, 30, 1); W.prop('spool', 55.5, 32, 2);
    for (let i = 0; i < 6; i++) W.prop(i % 2 ? 'drum' : 'barrel', 38 + (i % 3) * 0.75, 44 + (i / 3 | 0) * 0.75, i);
    junk(W, 56, 8, 0.9, 'junk0'); junk(W, 34, 24, 0.7, 'junk0');
    for (let i = 0; i < 5; i++) W.prop('cone', 10 + i * 1.6, 34 - i * 2.2, i, { solid: false });
    // plant between the buildings
    for (const x of [-18, 18]) { W.prop('tankv', x, -38, 0, { round: true }); W.prop('generator', x, -44, Q); W.emit('steam', x, 4.6, -38, 1.2, { rate: 1 }); W.solid(x - 4, -60, x + 4, -58); }
    for (const [x, h] of [[-69, 28], [-23, 28], [23, 36], [73, 36]]) { W.tube([[x, 0, -28.8], [x, h - 3, -28.8], [x, h - 2.5, -30]], 0.3, RUST); for (let y = 3; y < h - 3; y += 5) W.box(x - 0.4, y, -30, x + 0.4, y + 0.2, -28.4, IRON); }
    W.tube([[23, 20, -28.6], [73, 20, -28.6]], 0.6, RUST); W.tube([[23, 21.3, -28.8], [73, 21.3, -28.8]], 0.3, ['paint', '#6a5a3a']);
    for (let x = 25; x < 73; x += 6) W.box(x - 0.15, 19.2, -30, x + 0.15, 19.4, -28, IRON);
    for (const x of [26.5, 66]) { W.prop('vent', x, -29.9, 0, { y: 9, s: 3 }); }
    for (const [x, z, y, h] of [[34, -62, 36, 30], [44, -70, 36, 38], [62, -60, 36, 26]]) stack(W, x, z, y, h, 2.6);
    stack(W, -60, -66, 28, 12, 1.6);
    on(W, 'mast', -50, 28.4, -50, 0, { s: 1.4 }); on(W, 'mast', -8, 13.4, -50, 1);

    // litter
    const clearOf = (x, z) => pathDist(q, x, z) > 1.2 && Math.hypot(x, z - 52) > 4;
    W.scatter(60, -80, -26, 80, 60, (x, z, r) => W.prop(r.pick(['papers', 'limbpart', 'limbpart', 'limbpart', 'cube', 'bag', 'tyre']), x, z, r() * 6, { solid: false, layer: 2, lod: true }), clearOf);
    litter(W, 160, -80, -28, 80, 60, (x, z) => Math.abs(x) > 5 && clearOf(x, z), { stone: '#6e6a64', s: 0.8, y: 0.03 });
    W.grass(900, -82, -29, 82, 62, ['grass0', 'grass1'], (x, z) => walls(x, z) < 4 || fbm(x * 0.06 + 3, z * 0.06) > 0.64, 0.8);

    // perimeter
    W.fence(-84, 64, -10, 64, 4); W.fence(10, 64, 84, 64, 4); W.fence(-84, -100, -84, 64, 4); W.fence(84, -40, 84, 64, 4);
    for (const s of [-1, 1]) { W.block(s * 10, 64, 2.4, 8, 2.4, MID); W.block(s * 10, 64, 3, 1.2, 3, DARK); W.glow(s * 10, 6, 65.6, 2, '#ffc888', 0.3); }
    W.box(-11.5, 8, 62.8, 11.5, 10.6, 65.2, MID); W.sign('CENTRAL SERVICES', 0, 9.3, 65.25, 18, 1.9, 0, 'stencilk'); W.sign('CENTRAL SERVICES', 0, 9.3, 62.75, 18, 1.9, N, 'stencilk');
    W.building(14, 68, 20, 74, 3.5, { s: ['concrete', '#77756f'], y: 0, broken: 0.6 });
    W.beam([9, 1.1, 66], [9, 6, 66.5], 0.15, ['paint', '#a83a2a']);

    // the junction
    W.spot('junction', 4, 104, S); W.spot('george', 9, 100, -2.4); W.spot('sit', 11, 104, -1.15); W.spot('sit2', 11, 105.6, -2.0);
    W.prop('signpost', 12, 98, 0.6); W.prop('busstop', 16, 102, Wd); W.block(12.5, 105, 1, 0.45, 4, ['concrete', '#77746e']);
    W.sign('Manor district', -8, 3, 120, 3, 0.7, 0.6, 'green', { posts: true }); W.sign('Urban zone 4', 8, 3, 120, 3, 0.7, -0.6, 'green', { posts: true });
    W.spot('away', 50, 147, 0.9); W.spot('away2', -40, 140, -0.9);
    W.prop('wreck', -14, 135, 1); W.prop('wreck', 30, 118, 2.2);
    forest(W, 50, -150, 80, 150, 215, (x, z) => roads.every(r => pathDist(r, x, z) > 12) && Math.hypot(x, z - 110) > 25, { fir: 0.4 });
    W.grass(3000, -80, 70, 80, 170, ['grass0', 'grass1'], (x, z) => roads.every(r => pathDist(r, x, z) > 5));

    // ---------------- Diagnostics interior at x=1000
    const X = 1000;
    W.zone(X - 100, -150, X + 100, 100, { look: 'office', amb: 'hum' });
    const ent = W.room('entry', X - 5, 0, X + 5, 8, { ...STY.office, label: 'Entry chamber', h: 5, doors: { n: [[X, 6, 4.5]] } });
    W.door('diagout', X, 8, N, { w: 5, h: 4, s: ['plate', '#55585c'], frame: ['iron', '#333'] });
    W.portal('diagdoor', 'diagout', 'Enter Diagnostics', 'Leave Diagnostics', { gate: 'nodiag' }); W.group('nodiag', () => {});
    ent.sign('Welcome to Diagnostics|You will be seen when a diagnostician is available', 'w', 4, 2.5, 4, 1.2, 'screen');
    const cor = W.room('corridor', X - 5, -80, X + 5, -0.6, { ...STY.office, label: 'Diagnostics corridor', h: 6, doors: { s: [[X, 6, 4.5]], e: [[-40, 1.8, 2.6]] }, gapL: 6 });
    for (let i = 0; i < 6; i++) { const z = -10 - i * 12; W.door(null, X - 5, z, E, { w: 3, h: 3.6, s: ['plate', '#4a4c50'], frame: ['iron', '#2a2a2a'], lamp: '#ff5030' }); if (i !== 2 && i !== 3) { W.door(null, X + 5, z - 4, Wd, { s: ['wood', '#6a5040'] }); cor.sign(`Office ${i + 11}`, 'e', z - 4, 2.9, 1.2, 0.35); } cor.sign(i % 2 ? 'Please respect the queue' : 'Your diagnosis matters to us', 'w', Math.max(-77, z - 6), 2.6, 2.4, 1, i % 2 ? 'poster2' : 'poster3'); }
    W.spot('alcove', X - 3.8, -22, E); W.spot('alcove2', X - 3.8, -34, E);
    for (let i = 0; i < 34; i++) { const z = -6 - i * 2.1, x = X + (i % 2 ? 1.6 : -0.6) + ((i * 13) % 7 - 3) * 0.12; if (Math.abs(z + 40) < 5 || (z > -16 && z < -8)) continue; W.extra(QUEUE[(i * 3) % 8], x, z, { yaw: N + ((i % 5) - 2) * 0.2, solid: false, pose: i % 7 === 2 ? 'slump' : undefined }); }
    W.spot('c0', X, -4, N); W.spot('c1', X - 1, -14, N); W.spot('c2', X + 2.5, -30, N); W.spot('c3', X + 2.8, -40, E); W.spot('cfar', X, -76, N);
    W.spot('lifter', X - 2, -36, N);
    cor.sign('Queue status|Estimated wait: unavailable', 'n', X, 3.5, 6, 2, 'amber');
    cor.station('kiosk', 'kiosk', 'e', -46);
    const off = W.room('office', X + 5.6, -44, X + 13, -36, { ...STY.office, label: 'Diagnostician\'s office', floor: ['carpet', '#5a5650'], dado: null, wall: ['plaster', '#a8a090'], doors: { w: [[-40, 1.8, 2.6]] }, lamp: 'panelL' });
    off.in(() => {
      const y = W.prop('odesk', X + 10.6, -40, E, { sx: 1.25, sz: 1.2, sy: 1.04, tint: '#8a8478' });
      on(W, 'terminal', X + 10.65, y, -40.75, E - 0.4, { s: 0.85, tint: '#b0aa9c' }); on(W, 'clipboard', X + 10.8, y + 0.005, -39.4, E + 0.3); on(W, 'telephone', X + 10.4, y, -39.3, E);
      W.prop('ochair', X + 11.6, -40, Wd, { solid: false }); W.prop('pchair', X + 9.4, -38.5, E + 0.5);
      W.prop('cooler', X + 12.5, -43.5, -Q / 2); W.prop('plant', X + 6.3, -36.7);
    });
    W.spot('wonkseat', X + 11.6, -40, Wd); W.spot('patient', X + 8.6, -40, E); W.spot('office', X + 8, -42, E);
    off.put('bookcase', 'n', X + 7); off.sign('composition 14', 'n', X + 9.1, 1.85, 1.5, 1.05, 'bland', { frame: '#4a4038' }); off.put('cabinet', 'n', X + 10.8); off.put('cabinet', 'n', X + 11.4); off.put('cabinet', 's', X + 12); off.put('cabinet', 's', X + 11.4); off.sign('Every unit has a purpose|Report deviations promptly', 's', X + 10.3, 1.9, 0.9, 1.2, 'poster2'); off.put('bookcase', 's', X + 8.4); off.sign('composition 31', 'e', -38, 1.9, 1.3, 1.0, 'bland', { frame: '#4a4038' }); off.sign('composition 8', 'w', -37.6, 1.85, 0.9, 1.2, 'bland', { frame: '#4a4038' }); off.sign('composition 22', 'w', -42.5, 1.85, 1.2, 0.9, 'bland', { frame: '#4a4038' }); off.sign('Interview protocol|1. Greet  2. Assess  3. Refer', 'e', -42.3, 1.9, 1.1, 0.8, 'white');
    W.group('tile', () => { W.box(X + 9.8, 3.38, -40.6, X + 11, 3.395, -39.4, ['matte', '#050505']); W.block(X + 10.6, -40, 0.7, 0.04, 0.7, ['ceil', '#ccc'], { y: 0.795, ry: 0.4, solid: false }); });

    // ---------------- Data Compression at x=1400
    const Y = 1400;
    W.zone(Y - 100, -100, Y + 100, 100, { look: 'works', soft: true, amb: 'works' });
    const dc = W.room('dc', Y - 16, -24, Y + 16, 20, { ...STY.works, label: 'Data Compression', h: 13, doors: { n: [[Y, 8, 7]] }, gapL: 10 });
    const out = W.room('breach', Y - 12, -44, Y + 12, -24.6, { ...STY.works, label: 'Inner courtyard', h: 13, doors: { s: [[Y, 8, 7]] }, wall: ['board', '#6a6864'], dado: null, floor: ['slab', '#5e5c58'], lamp: 'none', lc: '#c8d0e0', beams: 0 });
    out.sign('Central Services|Inner courtyard', 'n', Y, 6, 10, 3, 'stencilk');
    W.door('compout', Y, 20, N, { w: 5, h: 4.5, s: ['plate', '#55585c'], frame: ['iron', '#333'] });
    W.portal('compdoor', 'compout', 'Enter Data Compression', 'Leave Data Compression', { gate: 'nocomp' }); W.group('nocomp', () => {});
    // the wall of cubes
    W.group('cubewall', () => { W.box(Y - 15.5, 0, -24, Y + 15.5, 6, -21, ['junk', NEUTRAL], { solid: true }); for (let i = 0; i < 22; i++) W.prop('cubes', Y - 14 + i * 1.33, -20.3, 0, { solid: false }); W.solid(Y - 15, -21, Y + 15, -19.7); }, true);
    W.group('rubblewall', () => { W.box(Y - 15.5, 0, -24, Y - 5, 6, -21, ['junk', NEUTRAL], { solid: true }); W.box(Y + 5, 0, -24, Y + 15.5, 5, -21, ['junk', NEUTRAL], { solid: true }); for (let i = 0; i < 10; i++) W.prop('cubes', Y + (i % 2 ? 1 : -1) * (6 + (i >> 1) * 2), -19.5 + (i % 3), i, { solid: false }); });
    W.spot('press', Y, -10, S);
    for (const s of [-1, 1]) W.solid(Y + s * 2 - 0.4, -12.3, Y + s * 2 + 0.4, -7.7);
    W.group('wreckage', () => { junk(W, Y, -10, 1.1, 'junk1'); W.emit('smoke', Y, 2, -10, 1.5); });
    for (let i = 0; i < 4; i++) W.prop('conveyor', Y, -5.5 + i * 4, 0, { solid: false, sy: 0.3 });
    W.box(Y - 1.1, 0, -7.5, Y - 1, 0.02, 8.5, ['paint', '#c8a020']); W.box(Y + 1, 0, -7.5, Y + 1.1, 0.02, 8.5, ['paint', '#c8a020']);
    for (let i = 0; i < 8; i++) W.spot('line' + i, Y, -6 + i * 1.9, N);
    // gantries
    for (const s of [-1, 1]) {
      W.box(Y + s * 11, 6, -20, Y + s * 13, 6.2, 16, ['grate', '#55585c']);
      for (let z = -18; z <= 16; z += 8) W.beam([Y + s * 12, 6.2, z], [Y + s * 12, 13, z], 0.12, ['iron', '#333']);
      W.beam([Y + s * 11, 7.2, -20], [Y + s * 11, 7.2, 16], 0.06, ['paint', '#c8a020']); W.beam([Y + s * 13, 7.2, -20], [Y + s * 13, 7.2, 16], 0.06, ['paint', '#c8a020']);
    }
    W.box(Y - 11, 6, 2, Y + 11, 6.2, 4, ['grate', '#55585c']);
    W.spot('gantry', Y - 11.5, 0, E, 6.2); W.spot('gantry2', Y + 4, 3, N, 6.2);
    dc.sign('DATA COMPRESSION™|A homegrown solution', 'w', -2, 9.5, 14, 3, 'warn'); dc.sign('Units processed|11,000+', 'e', -2, 9, 8, 3, 'amber');
    W.spot('dc', Y + 5, 4, Wd); W.spot('pulled', Y - 4, -5, E); W.spot('held', Y - 7, 2, E); W.spot('stack', Y + 8, -18, N); W.spot('rank', Y, -17, S); W.spot('drag', Y + 4, 16, N); W.spot('gap', Y, -30, N);
    for (const [x, z] of [[-9, 12], [9, 10], [-10, -14], [10, -12]]) W.prop(x > 0 ? 'cubes' : 'pallet', Y + x, z, z);
    dc.put('generator', 'e', 12); dc.put('panel', 'w', 10);
    for (const z of [-16, -6, 2]) { dc.put('shelf', 'w', z); dc.put(z === -6 ? 'tankv' : 'workbench', 'e', z); }
    for (const z of [-11, 6, 15]) dc.put('locker', 'w', z);
    for (const s of [-1, 1]) { W.tube([[Y + s * 15.6, 4, -20], [Y + s * 15.6, 4, 18]], 0.25, ['rust', '#7a6a5a']); W.tube([[Y + s * 15.6, 4.7, -20], [Y + s * 15.6, 4.7, 18]], 0.12, ['paint', '#8a6a2a']); for (let z = -14; z < 16; z += 10) W.prop('drum', Y + s * 14, z + 1); }
    dc.sign('Stand clear of the press', 's', Y - 9, 4, 6, 1.4, 'warn'); dc.sign('Stand clear of the press', 's', Y + 9, 4, 6, 1.4, 'warn');
    for (let i = 0; i < 12; i++) W.box(Y - 6 + i, 0, 10, Y - 5.5 + i, 0.02, 10.4, ['paint', '#c8a020']);

    W.job(30, 13, 'Straighten the pallets'); W.job(-5.5, 46, 'Move the barrier'); W.job(X + 3.5, -60, 'Update the queue display', { pose: 'type' }); W.job(Y - 9, 13.5, 'Sweep up fragments'); W.job(16, 104.5, 'Clean the shelter');
  },
};
