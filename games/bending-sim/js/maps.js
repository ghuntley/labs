// Handcrafted valleys. Each is a recipe of landforms over seeded noise.
import { Sim, W, H, N, M } from './sim.js';
import { R } from './tuning.js';
import { fbm, vnoise, clamp, smooth, len, lerp, Rng } from './util.js';

// Helpers bound to a sim under construction.
function kit(sim, seed) {
  const each = fn => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) fn(y * W + x, x + 0.5, y + 0.5); };
  const n = (x, y, s = 16, o = 0) => fbm(x / s + o * 31.7, y / s + o * 11.3, seed + o);
  const k = {
    sim, each, n, rng: new Rng(seed * 7 + 1),
    base(fn) { each((i, x, y) => { sim.h[i] = fn(x, y, i); }); },
    // irregular blob weight
    blob(x, y, cx, cy, r, rough = 0.35, sy = 1) {
      const d = len(x - cx, (y - cy) / sy) / r;
      return d > 1.6 + rough + 1 ? d : d + (n(x, y, 9, 3) - 0.5) * rough * 2;
    },
    hill(cx, cy, r, amt, o = {}) {
      each((i, x, y) => {
        const d = k.blob(x, y, cx, cy, r, o.rough ?? 0.3, o.sy ?? 1);
        if (d < 1) { const f = o.mesa ? smooth(1, 1 - (o.edge ?? 0.3), d) : (1 - d * d) * (1 - d * d); sim.h[i] += amt * f; if (o.mat !== undefined && f > 0.3) sim.mat[i] = o.mat; }
      });
    },
    flat(cx, cy, r, hgt, edge = 0.5) {
      each((i, x, y) => { const d = len(x - cx, y - cy) / r; if (d < 1) sim.h[i] = lerp(sim.h[i], hgt, smooth(1, 1 - edge, d)); });
    },
    path(pts, r, fn, rough = 0.3) {
      const { D, A } = k.field(pts);
      each((i, x, y) => {
        if (D[i] > r * 1.6) return;
        const d = D[i] / r + (n(x, y, 7, 5) - 0.5) * rough * 2;
        if (d < 1) fn(i, Math.max(0, d), A[i], x, y);
      });
    },
    // Distance field to a polyline, computed once.
    field(pts) {
      const D = new Float32Array(N).fill(1e9), A = new Float32Array(N);
      let tot = 0; const ls = [];
      for (let p = 0; p < pts.length - 1; p++) { const l = len(pts[p + 1][0] - pts[p][0], pts[p + 1][1] - pts[p][1]); ls.push(l); tot += l; }
      let acc = 0;
      for (let p = 0; p < pts.length - 1; p++) {
        const [ax, ay] = pts[p], [bx, by] = pts[p + 1], l = ls[p] || 1e-6, R_ = 24;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - R_)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + R_));
        const y0 = Math.max(0, Math.floor(Math.min(ay, by) - R_)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + R_));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5 - ax, py = y + 0.5 - ay, t = clamp((px * (bx - ax) + py * (by - ay)) / (l * l), 0, 1);
          const d = len(px - (bx - ax) * t, py - (by - ay) * t), i = y * W + x;
          if (d < D[i]) { D[i] = d; A[i] = (acc + t * l) / tot; }
        }
        acc += l;
      }
      return { D, A };
    },
    // A river whose surface follows the land downhill, with banks that hold it.
    // Resample a polyline and let it wander.
    meander(pts, amp = 3, step = 4) {
      const out = []; let acc = 0, tot = 0;
      for (let p = 0; p < pts.length - 1; p++) tot += len(pts[p + 1][0] - pts[p][0], pts[p + 1][1] - pts[p][1]);
      for (let p = 0; p < pts.length - 1; p++) {
        const [ax, ay] = pts[p], [bx, by] = pts[p + 1], l = len(bx - ax, by - ay), nseg = Math.max(1, Math.round(l / step));
        for (let q = 0; q < nseg; q++) {
          const t = q / nseg, a = acc + l * t, env = (4 * t * (1 - t)) * 0.7 + 0.3 * smooth(0, 8, a) * smooth(tot, tot - 8, a);
          const off = (vnoise(a / 11, 3.3, seed + 91) - 0.5) * 2 * amp * (q === 0 ? 0 : env);
          out.push([ax + (bx - ax) * t - (by - ay) / l * off, ay + (by - ay) * t + (bx - ax) / l * off]);
        }
        acc += l;
      }
      out.push(pts[pts.length - 1]);
      // one round of corner cutting
      const sm = [out[0]];
      for (let p = 0; p < out.length - 1; p++) { const [ax, ay] = out[p], [bx, by] = out[p + 1]; sm.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]); }
      sm.push(out[out.length - 1]);
      return sm;
    },
    river(pts, r, o = {}) {
      pts = k.meander(pts, o.wander ?? 3.5);
      const { D, A } = k.field(pts), B = 40, prof = new Float32Array(B + 1).fill(1e9);
      for (let i = 0; i < N; i++) if (D[i] < r + 3) { const b = Math.round(A[i] * B); prof[b] = Math.min(prof[b], sim.h[i]); }
      for (let b = 1; b <= B; b++) if (prof[b] > 1e8) prof[b] = prof[b - 1];
      for (let b = B - 1; b >= 0; b--) if (prof[b] > 1e8) prof[b] = prof[b + 1];
      const lv = new Float32Array(B + 1), depth = o.depth ?? 1.1;
      for (let b = 0; b <= B; b++) { lv[b] = prof[b] - (o.sink ?? 0.5); if (b === 0 && o.from !== undefined) lv[b] = o.from; if (b > 0) lv[b] = Math.min(lv[b], lv[b - 1] - 0.01); if (o.to !== undefined) lv[b] = Math.max(lv[b], o.to); }
      const at = a => { const f = a * B, b = Math.min(B - 1, f | 0); return lv[b] + (lv[b + 1] - lv[b]) * (f - b); };
      each((i, x, y) => {
        if (D[i] > r + 8) return;
        const L = at(A[i]), rr = r * (0.7 + n(x, y, 13, 12) * 0.65), d = D[i] / rr;
        if (o.skip && o.skip(x, y, i)) return;
        if (d < 1) {
          const bed = L - depth * (1 - d * d) - 0.15;
          sim.h[i] = o.keepLower ? Math.min(sim.h[i], bed) : bed;
          sim.w[i] = Math.max(0, L - sim.h[i]); sim.ice[i] = 0;
          if (o.mat !== undefined) sim.mat[i] = o.mat; else if (sim.mat[i] === M.SOIL && d < 0.8) sim.mat[i] = M.SAND;
          sim.veg[i] = 0;
        } else if (sim.w[i] <= 0 && sim.lava[i] <= 0) {
          const e = (D[i] - rr), bank = L + 0.5 + e * 0.25;
          if (sim.h[i] < bank) sim.h[i] = lerp(bank, sim.h[i], smooth(3, 8, e));
          const lip = L + 0.25 + e * (o.wall ?? 0.7);
          if (sim.h[i] > lip) sim.h[i] = lip;
          if (e < 1.2 && sim.mat[i] === M.SOIL && o.beach !== false) { sim.mat[i] = M.SAND; sim.veg[i] = 0; }
        }
      });
      return lv;
    },
    // Ridged mountains masked by fn(x,y) in 0..1.
    peaks(fn, amt, o = {}) {
      each((i, x, y) => {
        let m = fn(x, y); if (m <= 0) return;
        m *= 0.45 + 1.1 * smooth(0.3, 0.7, fbm(x / 30, y / 30, seed + 77, 2));
        let v = 0, amp = 0.6, f = o.f ?? 14;
        for (let q = 0; q < 4; q++) { const r = 1 - Math.abs(vnoise(x / f + q * 7.3, y / f + q * 3.1, seed + 50 + q) * 2 - 1); v += r * r * amp; amp *= 0.5; f /= 2; }
        const add = amt * m * (0.35 + v * 1.1);
        sim.h[i] += add;
        if (add > (o.rock ?? 3.5)) sim.mat[i] = o.mat ?? M.ROCK;
      });
    },
    ridge(pts, r, amt, mat = M.ROCK) { k.path(pts, r, (i, d) => { const f = smooth(1, 0.2, d); sim.h[i] += amt * f; if (f > 0.45 && mat !== null) sim.mat[i] = mat; }); },
    carve(pts, r, depth, o = {}) {
      k.path(pts, r, (i, d, a) => {
        const f = smooth(1, o.edge ?? 0.35, d);
        const target = typeof depth === 'function' ? depth(a) : depth;
        if (o.abs !== false) { if (sim.h[i] > target) sim.h[i] = lerp(sim.h[i], target, f); } else sim.h[i] -= target * f;
        if (o.mat !== undefined && f > 0.5) sim.mat[i] = o.mat;
      }, o.rough ?? 0.25);
    },
    mesa(cx, cy, r, top, o = {}) {
      const edge = (o.edge ?? 3.5) / r;
      each((i, x, y) => {
        const d = k.blob(x, y, cx, cy, r, o.rough ?? 0.22, o.sy ?? 1);
        if (d < 1 + edge) {
          const f = smooth(1 + edge * 0.5, 1 - edge * 0.5, d), t = top + (n(x, y, 8, 14) - 0.5) * 0.8;
          if (t > sim.h[i]) { sim.h[i] = lerp(sim.h[i], t, f); if (o.mat !== undefined ? f > 0.15 : f > 0.1 && f < 0.9) sim.mat[i] = o.mat ?? M.ROCK; }
        }
      });
    },
    bowl(cx, cy, r, depth) { // flatten toward an absolute floor
      each((i, x, y) => { const d = k.blob(x, y, cx, cy, r, 0.2); if (d < 1.3) sim.h[i] = lerp(sim.h[i], Math.min(sim.h[i], depth + d * d * 1.5), smooth(1.3, 0.6, d)); });
    },
    ford(cx, cy, r) { sim.disc(cx, cy, r, (i, f) => { if (sim.w[i] > 0.35) { const keep = lerp(sim.w[i], 0.35, smooth(0, 0.5, f)); sim.h[i] += sim.w[i] - keep; sim.w[i] = keep; } }); },
    volcano(cx, cy, r, top, cr) {
      k.top = top;
      each((i, x, y) => {
        const d = len(x - cx, y - cy) * (1 + (n(x, y, 10, 21) - 0.5) * 0.25);
        if (d > r) return;
        const t = clamp(1 - (d - cr) / (r - cr), 0, 1);
        const gully = (vnoise((x - cx) / (d + 1) * 5 + 9, (y - cy) / (d + 1) * 5 + 9, seed) - 0.5) * 3 * t * (1 - t);
        sim.h[i] = Math.max(sim.h[i], sim.h[i] + (top - sim.h[i]) * (t * 0.35 + t * t * 0.65) + gully * 2);
      });
    },
    crater(cx, cy, cr) {
      const top = k.top;
      each((i, x, y) => {
        const d = len(x - cx, y - cy);
        if (d < cr + 5) {
          sim.mat[i] = M.BASALT; sim.veg[i] = 0;
          if (d >= cr) sim.h[i] = Math.max(sim.h[i], lerp(top, sim.h[i], smooth(cr + 1, cr + 5, d)));
          if (d < cr + 1 && d >= cr) sim.h[i] = Math.max(sim.h[i], top);
          if (d < cr) { sim.h[i] = top - 4 + (d / cr) * (d / cr) * 2.5; sim.lava[i] = Math.max(0, top - 1.3 - sim.h[i]); sim.t[i] = R.lavaDeg; sim.w[i] = 0; }
        }
      });
      sim.vents.push({ x: cx, y: cy, r: Math.max(2, Math.round(cr * 0.5)), level: top - 1.3, rate: cr > 6 ? 0.5 : 0.3 });
    },
    lake(cx, cy, r, level, depth = 2.5, o = {}) {
      each((i, x, y) => {
        const d = k.blob(x, y, cx, cy, r, o.rough ?? 0.25, o.sy ?? 1);
        if (d < 1.5 && o.rim !== false) { const rim = level + 0.8; if (d >= 0.85 && sim.h[i] < rim) sim.h[i] = lerp(sim.h[i], rim, smooth(1.5, 1.1, d)); }
        if (d < 1) {
          const bed = level - depth * smooth(1, 0.3, d) - 0.1;
          sim.h[i] = Math.min(sim.h[i], bed);
          if (o.rim === false) sim.h[i] = bed;
          sim.w[i] = Math.max(0, level - sim.h[i]);
          if (o.mat !== undefined) sim.mat[i] = o.mat;
        }
      });
    },
    fill(level, fn = () => true) { each((i, x, y) => { if (sim.h[i] < level && fn(x, y, i)) sim.w[i] = Math.max(sim.w[i], level - sim.h[i]); }); },
    paint(cx, cy, r, fn, o = {}) { each((i, x, y) => { const d = k.blob(x, y, cx, cy, r, o.rough ?? 0.4, o.sy ?? 1); if (d < 1) fn(i, 1 - d, x, y); }); },
    forest(cx, cy, r, dens = 1, o = {}) {
      k.paint(cx, cy, r * 1.1, (i, f, x, y) => {
        if (sim.mat[i] !== M.SOIL) return;
        const cl = n(x, y, 6, 8), v = (0.5 + (cl - 0.3) * 1.3) * dens * smooth(0, 0.35, f + (cl - 0.5) * 0.5);
        sim.veg[i] = Math.max(sim.veg[i], clamp(v + 0.15, 0, 1));
      }, { rough: 0.55, ...o });
    },
    // Karst pillar: sheer sides, green crown.
    pillar(cx, cy, r, top) {
      each((i, x, y) => {
        const d = k.blob(x, y, cx, cy, r, 0.25);
        if (d < 1.5) { const f = smooth(1.35, 0.85, d), t = top - d * d * 1.5; if (t > sim.h[i]) { sim.h[i] = lerp(sim.h[i], t, f); sim.mat[i] = d < 0.7 ? M.SOIL : M.ROCK; if (d < 0.7) sim.veg[i] = 0.75; } }
      });
    },
    ground(cx, cy, r, mat, o = {}) { k.paint(cx, cy, r, i => { sim.mat[i] = mat; if (mat !== M.SOIL) sim.veg[i] = 0; }, o); },
    lavaPool(cx, cy, r, level, depth = 1.5) {
      k.lake(cx, cy, r, level, depth, { mat: M.BASALT });
      k.paint(cx, cy, r * 1.3, i => { if (sim.w[i] > 0) { sim.lava[i] = sim.w[i]; sim.w[i] = 0; sim.t[i] = R.lavaDeg; } sim.mat[i] = M.BASALT; sim.veg[i] = 0; }, { rough: 0.25 });
    },
    road(pts) { k.path(pts, 2.2, (i, d) => { sim.road[i] = 1; if (sim.mat[i] === M.SOIL) sim.veg[i] = Math.min(sim.veg[i], d < 0.6 ? 0 : 0.12); else if (d < 0.7) sim.veg[i] = 0; }, 0.15); },
    freeze() { each(i => { if (sim.w[i] > 0) { sim.ice[i] = sim.w[i]; sim.w[i] = 0; } }); },
  };
  return k;
}

function meadow(k, { grass = 0.28, moist = 0.18, rockAt = 13, steep = 1.3 } = {}) {
  const { sim } = k;
  k.each((i, x, y) => {
    sim.moist[i] = moist + (k.n(x, y, 12, 1) - 0.5) * 0.15;
    sim.veg[i] = clamp(grass + (k.n(x, y, 10, 2) - 0.5) * 0.4, 0.05, 0.45);
  });
  k.rocky = () => k.each((i, x, y) => {
    const xi = i % W, yi = (i / W) | 0;
    if (xi < 1 || yi < 1 || xi >= W - 1 || yi >= H - 1) return;
    const sl = Math.max(Math.abs(sim.h[i - 1] - sim.h[i + 1]), Math.abs(sim.h[i - W] - sim.h[i + W])) / 2;
    if (sim.mat[i] === M.SOIL && (sl > steep || sim.h[i] > rockAt + k.n(x, y, 6, 4) * 3)) sim.mat[i] = M.ROCK;
    if (sim.mat[i] !== M.SOIL) sim.veg[i] = 0;
  });
}

// ------------------------------------------------------------------ scenarios
// guide: suggested opening strokes, shown one at a time when the moment suits (see guide.js).
export const MAPS = [
  {
    id: 'reedwater', name: 'Reedwater Terraces', sub: 'Break the dam. Let the high lake do the rest.',
    teaches: [0, 3, 2], par: 120, plates: 3, retemper: 20, ward: 0, first: 8, caps: 17, sky: 0, music: 0,
    temple: [18, 46], hp: 100,
    forges: [{ x: 103, y: 52, hp: 1500, hint: 'flood', name: 'Reedwater Foundry' }],
    waves: [['grunt', 6], ['grunt', 9], ['grunt', 8, 'runner', 5], ['grunt', 12, 'runner', 6]],
    gap: 24,
    guide: [
      { tech: 3, path: [[87, 22], [92, 30], [98, 42]], text: 'Cleave a channel through the earthen dam to loose the lake on the foundry.' },
      { tech: 0, when: 'foes', path: [[54, 62], [62, 44]], text: 'Surge water across the road to sweep soldiers away.' },
      { tech: 2, path: [[40, 38], [40, 56]], text: 'Raise a wall to turn a column aside.' },
    ],
    goal: { kind: 'drown', n: 6, text: 'Drown or wash away 6 soldiers' },
    build(k, s) {
      k.base((x, y) => 4.2 + (k.n(x, y, 22) - 0.5) * 3.2 + (k.n(x, y, 7, 1) - 0.5) * 0.5 + smooth(44, 10, y) * 4 + x * 0.012);
      meadow(k);
      k.peaks((x, y) => smooth(16, 0, y + (k.n(x, y, 20, 3) - 0.5) * 14) * (x < 60 ? 1 : 0.8), 9);
      k.peaks((x, y) => smooth(14, 0, x) * smooth(30, 50, y) * 0.8, 6);
      k.hill(18, 46, 15, 3.2);
      // the high shelf that holds the lake
      k.mesa(86, 17, 25, 12.5, { sy: 0.62 });
      k.rocky();
      k.lake(86, 17, 15, 11.6, 4.5, { sy: 0.55 });
      // foundry basin below the shelf, walled on the far side
      k.bowl(103, 52, 17, 2.6);
      k.ridge([[122, 34], [123, 54], [114, 68], [96, 71], [86, 66]], 5, 4, null);
      k.peaks((x, y) => smooth(116, 128, x) * smooth(20, 40, y), 6);
      // soft earthen dam: the one weak place in the shelf
      k.path([[88, 25], [93, 31]], 4.5, (i, d) => { s.mat[i] = M.SOIL; if (s.w[i] <= 0) s.h[i] = Math.min(s.h[i], 12.6); });
      k.lake(50, 67, 10, 3.6, 2.2, { sy: 0.7 });
      k.river([[44, 6], [50, 16], [58, 28], [57, 40], [62, 50], [54, 62]], 2.6, { to: 3.6, depth: 0.9 });
      k.river([[52, 70], [58, 76], [60, 82]], 2.4, { from: 3.6, depth: 0.9, keepLower: true });
      k.pillar(60, 9, 3.5, 19); k.pillar(67, 5, 3, 22); k.pillar(24, 12, 4, 18); k.pillar(8, 62, 3, 14);
      k.forest(32, 24, 12); k.forest(116, 14, 12); k.forest(28, 68, 11); k.forest(76, 68, 9, 0.9); k.forest(74, 42, 6, 0.8); k.forest(68, 22, 6, 0.8); k.forest(8, 30, 7);
      k.road([[103, 52], [84, 50], [60, 47], [40, 47], [18, 46]]);
      k.ford(60, 47, 5);
      s.drain = 0.05; s.windU = 1.6; s.windV = 0.4;
    },
  },
  {
    id: 'emberwood', name: 'Emberwood', sub: 'A dry forest, a west wind, and one spark.',
    teaches: [4, 6, 7], par: 170, ward: 12, plates: 2, retemper: 25, sky: 1, music: 1,
    temple: [15, 42], hp: 100,
    forges: [{ x: 100, y: 27, hp: 1100, hint: 'fire', name: 'Timber Mill' }, { x: 98, y: 60, hp: 1100, hint: 'fire', name: 'Charcoal Kiln' }],
    waves: [['grunt', 8], ['runner', 8, 'grunt', 4], ['grunt', 10, 'shield', 2], ['runner', 10, 'shield', 3, 'grunt', 6]],
    gap: 26, first: 14,
    guide: [
      { tech: 4, path: [[76, 18], [78, 34]], text: 'Set the western edge of the forest ablaze.' },
      { tech: 6, when: 'fire', path: [[70, 26], [96, 26]], text: 'Drive the wildfire east with a Gale. Fire runs with the wind.' },
      { tech: 7, when: 'fire', path: [[84, 58], [94, 60]], text: 'Drop a Vortex in the flames to raise a fire whirl.' },
    ],
    goal: { kind: 'burn', n: 12, text: 'Burn 12 soldiers' },
    build(k, s) {
      k.base((x, y) => 4.5 + x * 0.03 + (k.n(x, y, 20) - 0.5) * 4.5 + (k.n(x, y, 7, 1) - 0.5) * 0.5);
      meadow(k, { grass: 0.36, moist: 0.05 });
      k.peaks((x, y) => smooth(15, 0, y + (k.n(x, y, 20, 3) - 0.5) * 12), 10);
      k.peaks((x, y) => smooth(118, 130, x + (k.n(x, y, 20, 3) - 0.5) * 10), 7);
      k.hill(15, 42, 14, 3);
      k.hill(100, 27, 14, 1.5); k.hill(66, 45, 9, 3.5, { mat: M.ROCK }); k.hill(98, 60, 12, 1);
      k.rocky();
      k.river([[36, -2], [31, 20], [36, 42], [30, 60], [35, 82]], 3.6, { depth: 1.5 });
      k.lake(56, 17, 6, 6.2, 1.8);
      k.pillar(70, 8, 3.5, 19); k.pillar(16, 9, 3.5, 17);
      k.forest(84, 26, 25, 1.1, { sy: 0.7 }); k.forest(86, 61, 25, 1.1, { sy: 0.65 }); k.forest(54, 44, 11, 1); k.forest(114, 44, 12); k.forest(13, 20, 10); k.forest(14, 66, 11); k.forest(50, 70, 8);
      // a rocky spine and scree split the wood in two
      k.path([[60, 45], [80, 44], [100, 43], [128, 45]], 4.5, (i, d) => { s.veg[i] = 0; if (d < 0.75) { s.mat[i] = M.ROCK; s.h[i] += (0.75 - d) * 3; } }, 0.3);
      k.road([[100, 27], [76, 36], [44, 42], [15, 42]]); k.road([[98, 60], [70, 54], [44, 43]]);
      k.ford(36, 42, 6);
      s.drain = 0.05; s.windU = 2.6; s.windV = 0.2; s.ambient = 26;
    },
  },
  {
    id: 'frostmere', name: 'Frostmere Crossing', sub: 'They march over the ice. Take it out from under them.',
    teaches: [1, 4, 0], par: 180, ward: 14, sky: 2, music: 2,
    temple: [16, 42], hp: 100,
    forges: [{ x: 110, y: 42, hp: 1300, hint: 'shatter', name: 'Rimeglass Foundry' }],
    waves: [['grunt', 8], ['shield', 3, 'grunt', 6], ['runner', 10, 'shield', 3], ['shield', 5, 'grunt', 10, 'brand', 3]],
    gap: 26, first: 14,
    guide: [
      { tech: 4, when: 'ice', path: [[64, 36], [62, 50]], text: 'Melt the ice beneath a marching column with Blaze.' },
      { tech: 1, when: 0, path: [[104, 37], [116, 47]], text: 'Freeze the foundry with Frost…' },
      { tech: 4, when: 'primed', now: true, path: [[104, 47], [116, 37]], text: '…then hit it with Blaze. Thermal shock shatters armour.' },
    ],
    goal: { kind: 'shatter', n: 6, text: 'Shatter 6 frozen soldiers' },
    build(k, s) {
      s.ambient = -6; s.lapse = 0.5;
      k.base((x, y) => 7.5 + (k.n(x, y, 18) - 0.5) * 3.5);
      meadow(k, { grass: 0.15, moist: 0.2, rockAt: 12 });
      k.peaks((x, y) => smooth(20, 2, y + (k.n(x, y, 20, 3) - 0.5) * 12), 13, { f: 12 });
      k.peaks((x, y) => smooth(70, 82, y + (k.n(x, y, 20, 4) - 0.5) * 10) * 0.7, 7);
      k.hill(16, 42, 14, 2.5); k.hill(110, 42, 14, 1.5);
      k.each((i, x, y) => {
        const cx = 63 + (k.n(0, y, 20, 6) - 0.5) * 16, half = 15 + 6 * smooth(10, 40, y) * smooth(80, 50, y) + (k.n(9, y, 14, 7) - 0.5) * 8;
        const d = Math.abs(x - cx) / half, e = smooth(8, 22, y) * smooth(80, 68, y);
        if (d < 1.25) s.h[i] = Math.min(s.h[i], lerp(s.h[i], 2.4 + d * d * 3.2, smooth(1.25, 0.85, d) * e));
      });
      k.hill(60, 30, 5, 6, { mat: M.ROCK }); k.hill(68, 56, 4, 5.5, { mat: M.ROCK });
      k.rocky();
      k.fill(6.2, x => x > 34 && x < 94);
      k.forest(30, 24, 9, 0.9); k.forest(28, 62, 10, 0.9); k.forest(98, 24, 10, 0.9); k.forest(100, 62, 11, 0.9); k.forest(121, 44, 7, 0.8); k.forest(8, 60, 6);
      k.freeze();
      k.each((i, x, y) => { s.t[i] = s.amb(i) - 4; if (s.ice[i] <= 0) s.snow[i] = s.mat[i] === M.ROCK ? clamp(1.1 - (s.h[i] < 12 ? 0.6 : 0) + (k.n(x, y, 6) - 0.5), 0.15, 1) * 0.8 : 0.55 + k.n(x, y, 9) * 0.5; });
      s.windU = -2; s.windV = 0.8;
    },
  },
  {
    id: 'dunesea', name: 'The Glass Wastes', sub: 'Sand, sun and buried water. Make an oasis or a storm.',
    teaches: [7, 5, 0, 2], par: 200, plates: 2, retemper: 25, sky: 3, music: 3,
    temple: [18, 58], hp: 140,
    forges: [{ x: 106, y: 20, hp: 1200, hint: 'lava', name: 'Sun Furnace' }, { x: 106, y: 60, hp: 1200, hint: 'mud', name: 'Dune Excavator' }],
    waves: [['runner', 6, 'grunt', 4], ['sapper', 2, 'grunt', 8], ['kite', 3, 'runner', 6, 'grunt', 4], ['shield', 3, 'sapper', 2, 'kite', 3, 'grunt', 8]],
    gap: 26, first: 15,
    guide: [
      { tech: 7, path: [[84, 44], [92, 36]], text: 'A Vortex over open sand becomes a scouring dust devil.' },
      { tech: 0, when: 1, path: [[98, 56], [112, 64]], text: 'Soak the ground around a foundry. Deep mud swallows its footings.' },
      { tech: 5, when: 0, path: [[98, 14], [112, 26]], text: 'Smelt the earth into lava. Sand fuses to glass on the way.' },
    ],
    goal: { kind: 'fling', n: 10, text: 'Let wind hurl 10 soldiers to their doom' },
    build(k, s) {
      s.ambient = 34;
      k.base((x, y) => {
        const w = k.n(x, y, 30, 2) * 6, ph = (x * 0.8 + y * 0.45) / 7 + w;
        const f = ph - Math.floor(ph), dune = f < 0.7 ? f / 0.7 : (1 - f) / 0.3; // asymmetric dunes
        return 4.5 + (k.n(x, y, 26) - 0.5) * 3 + dune * dune * 2.2 * smooth(0.3, 0.6, k.n(x, y, 24, 5));
      });
      meadow(k, { grass: 0.1, moist: 0.02 });
      k.each(i => { s.mat[i] = M.SAND; s.veg[i] = 0; });
      k.peaks((x, y) => smooth(12, 0, y + (k.n(x, y, 20, 3) - 0.5) * 14), 9);
      k.mesa(38, 20, 12, 13, { sy: 0.8, mat: M.ROCK }); k.mesa(48, 27, 5, 10, { mat: M.ROCK });
      k.mesa(76, 70, 10, 11, { sy: 0.7, mat: M.ROCK });
      k.mesa(72, 34, 4, 11, { mat: M.ROCK }); k.mesa(14, 30, 5, 9, { mat: M.ROCK });
      k.mesa(108, 20, 13, 8, { mat: M.ROCK, edge: 5 });
      k.hill(18, 58, 13, 2, { mat: M.SOIL });
      k.ground(106, 60, 16, M.SOIL); k.bowl(106, 60, 15, 3.2);
      k.ground(54, 48, 14, M.SOIL);
      k.paint(18, 58, 13, (i, f, x, y) => { s.veg[i] = 0.3 * smooth(0, 0.4, f); });
      k.paint(54, 48, 14, (i, f) => { s.veg[i] = 0.35 * smooth(0, 0.4, f); s.moist[i] = 0.3; });
      k.paint(106, 60, 15, (i, f) => { s.moist[i] = 0.35; s.veg[i] = 0.1 * f; });
      k.lake(54, 48, 7.5, 4.4, 2.4);
      k.forest(47, 42, 5, 0.9); k.forest(61, 54, 5, 0.9); k.forest(60, 42, 4); k.forest(10, 68, 7, 0.8); k.forest(26, 69, 5, 0.8); k.forest(10, 50, 4);
      s.windU = -3; s.windV = 1;
    },
  },
  {
    id: 'cinderfall', name: 'Cinderfall Caldera', sub: 'Wake the mountain. Quench its rivers into bridges of black glass.',
    teaches: [5, 3, 0, 1], par: 220, regen: 1.2, ward: 10, plates: 2, retemper: 25, sky: 4, music: 4,
    temple: [16, 62], hp: 140,
    forges: [{ x: 70, y: 62, hp: 1300, hint: 'lava', name: 'Slag Works' }, { x: 111, y: 46, hp: 1400, hint: 'lava', name: 'Obsidian Gate' }],
    waves: [['grunt', 8, 'brand', 2], ['brand', 4, 'shield', 2, 'grunt', 6], ['golem', 1, 'grunt', 8, 'kite', 2], ['golem', 1, 'brand', 4, 'sapper', 2, 'runner', 6]],
    gap: 28, first: 15,
    guide: [
      { tech: 3, when: 0, path: [[66, 25], [68, 36], [70, 57]], text: 'Cleave the caldera rim and let the lava run downhill.' },
      { tech: 0, when: 'lava', path: [[36, 28], [62, 42]], text: 'Throw water on lava to quench it into obsidian and scalding steam.' },
      { tech: 5, when: 1, path: [[104, 36], [118, 50]], text: 'Smelt fresh lava wherever the mountain will not reach.' },
    ],
    goal: { kind: 'lava', n: 5, text: 'Consume 5 soldiers in lava' },
    build(k, s) {
      s.ambient = 24;
      k.base((x, y) => 4.5 + (k.n(x, y, 18) - 0.5) * 3 + smooth(60, 10, y) * 4);
      meadow(k, { grass: 0.25, moist: 0.12, rockAt: 15 });
      k.peaks((x, y) => smooth(12, 0, y + (k.n(x, y, 20, 3) - 0.5) * 10), 8);
      k.volcano(66, 20, 32, 20, 8);
      k.hill(116, 12, 16, 7);
      k.mesa(28, 24, 17, 9.5, { sy: 0.8, edge: 6 });
      k.hill(16, 62, 13, 3);
      k.rocky();
      k.ground(66, 20, 19, M.BASALT, { rough: 0.35 });
      k.ground(114, 14, 11, M.BASALT);
      k.crater(66, 20, 8);
      k.carve([[68, 35], [69, 44], [70, 56]], 3.2, 1.3, { abs: false, mat: M.BASALT });
      k.carve([[80, 29], [92, 35], [106, 43]], 3.2, 1.3, { abs: false, mat: M.BASALT });
      k.bowl(70, 62, 11, 3.4); k.bowl(111, 46, 11, 4.6);
      k.ground(70, 62, 7, M.BASALT); k.ground(111, 46, 7, M.BASALT);
      k.lake(28, 24, 11, 8.8, 3.2, { sy: 0.75 });
      k.river([[33, 31], [40, 40], [44, 52], [43, 64], [48, 82]], 2.7, { from: 8.6 });
      k.forest(12, 42, 9); k.forest(96, 68, 12); k.forest(58, 74, 6, 0.8); k.forest(100, 24, 7, 0.8); k.forest(28, 74, 8); k.forest(56, 50, 5, 0.8); k.forest(120, 66, 8);
      k.road([[70, 62], [44, 61], [16, 62]]); k.road([[111, 46], [90, 55], [72, 60]]);
      k.ford(43, 61, 5);
      s.drain = 0.06; s.windU = 1.5; s.windV = 1.2;
    },
  },
  {
    id: 'confluence', name: 'The Confluence', sub: 'Four fronts. Every element. Hold the heart of the world.',
    teaches: [0, 1, 2, 3, 4, 5, 6, 7], par: 300, plates: 2, retemper: 20, regen: 1.5, caps: 17, sky: 5, music: 5,
    temple: [64, 42], hp: 260,
    forges: [{ x: 15, y: 22, hp: 1500, hint: 'flood', name: 'Northwater Battery' }, { x: 113, y: 27, hp: 1500, hint: 'lava', name: 'Ember Throne' },
      { x: 16, y: 64, hp: 1500, hint: 'fire', name: 'Thornwood Mill' }, { x: 112, y: 64, hp: 1500, hint: 'shatter', name: 'Rime Citadel' }],
    waves: [['grunt', 8], ['runner', 6, 'shield', 2, 'grunt', 4], ['brand', 3, 'kite', 3, 'grunt', 8], ['golem', 1, 'sapper', 2, 'grunt', 8], ['golem', 1, 'shield', 3, 'kite', 3, 'brand', 3, 'runner', 6]],
    gap: 32, first: 16,
    guide: [{ tech: 7, path: [[40, 30], [30, 24]], text: 'Chi flows faster at the heart of the world. Chain reactions to fill Harmony, then Ascend.' }],
    goal: { kind: 'react', n: 12, text: 'Trigger 12 different reactions' },
    build(k, s) { confluence(k, s, 0); },
  },
];

// The shared valley for the finale, co-op and sandbox. `v` varies details.
function confluence(k, s, v) {
  k.base((x, y) => 5.5 + (k.n(x, y, 20) - 0.5) * 3.5 + (k.n(x, y, 7, 1) - 0.5) * 0.4);
  meadow(k, { grass: 0.3, moist: 0.15 });
  // NW: a high lake. NE: volcano. SW: old forest. SE: frozen heights.
  k.mesa(38, 11, 15, 11.5, { sy: 0.7 });
  k.peaks((x, y) => smooth(9, 0, y + (k.n(x, y, 20, 3) - 0.5) * 8) * smooth(50, 60, x) * smooth(84, 70, x), 8);
  k.volcano(98, 9, 22, 17, 5.5);
  k.peaks((x, y) => smooth(26, 4, len(x - 128, y - 82)), 9);
  k.hill(64, 42, 13, 3);
  k.rocky();
  k.lake(38, 11, 9.5, 10.8, 3.8, { sy: 0.62 });
  k.bowl(15, 22, 11, 3.6);
  k.path([[30, 14], [24, 18]], 3.5, i => { s.mat[i] = M.SOIL; });
  k.ground(98, 9, 14, M.BASALT, { rough: 0.3 });
  k.crater(98, 9, 5.5);
  k.bowl(113, 27, 10, 4.2);
  k.carve([[106, 19], [109, 22], [112, 25]], 2.8, 1.0, { abs: false, mat: M.BASALT });
  k.river([[41, 17], [43, 28], [45, 42], [41, 58], [46, 82]], 2.8, { from: 10.6, depth: 1.2 });
  k.lake(93, 52, 10, 5.0, 2.6, { sy: 1.05 });
  k.ground(72, 71, 13, M.SAND, { sy: 0.6 });
  k.ground(22, 42, 6, M.SAND);
  k.pillar(56, 6, 3, 17); k.pillar(76, 5, 3.5, 19); k.pillar(6, 6, 4, 16);
  k.forest(22, 63, 19, 1.1, { sy: 0.8 }); k.forest(64, 16, 11); k.forest(80, 32, 6, 0.9); k.forest(120, 46, 7); k.forest(55, 68, 6, 0.9); k.forest(8, 40, 7); k.forest(104, 72, 8, 0.9);
  k.road([[15, 22], [42, 33], [64, 42]]); k.road([[113, 27], [88, 36], [64, 42]]); k.road([[16, 64], [42, 54], [64, 42]]); k.road([[112, 64], [84, 67], [64, 42]]);
  k.ford(44, 33, 5); k.ford(42, 54, 5);
  k.each((i, x, y) => { const c = smooth(36, 20, len(x - 116, y - 70) + (k.n(x, y, 8, 9) - 0.5) * 10); if (c > 0) s.chill[i] = c * 28; });
  s.drain = 0.05; s.windU = [1.8, -1.8, 1.2][v % 3]; s.windV = 0.5;
}

export const SKIRMISH = {
  id: 'skirmish', name: 'Concord Vale', sub: 'Hold the heart together.', sky: 5, music: 5, caps: 17, teaches: [0, 1, 2, 3, 4, 5, 6, 7],
  temple: [64, 42], hp: 200, forges: MAPS[5].forges.map(f => ({ ...f, hp: 1500 })),
  waves: MAPS[5].waves, gap: 24, first: 12, guide: [], par: 360,
  build(k, s) { confluence(k, s, k.v || 0); },
};

export function buildMap(def, seed = 1) {
  const s = new Sim(seed * 2654435761 >>> 0 || 1);
  const k = kit(s, 1000 + def.id.length * 17 + (def.vary ? seed % 997 : 0));
  k.v = seed % 7;
  s.t.fill(NaN);
  def.build(k, s);
  // Footings for the temple and foundries: level, unbendable ground.
  const foot = (cx, cy, r, lift) => {
    let avg = 0, n = 0;
    s.disc(cx, cy, r, i => { avg += s.h[i]; n++; });
    avg = avg / n + lift;
    s.disc(cx, cy, r + 4, (i, f, dx, dy) => {
      const d = len(dx, dy), q = smooth(r + 4, r, d);
      s.h[i] = lerp(s.h[i], avg, q);
      if (d < r + 2.5) { s.veg[i] = 0; if (d < r + 1) { s.w[i] = 0; s.ice[i] = 0; s.lava[i] = 0; } }
      if (d < r) { s.lock[i] = 1; s.moist[i] = 0; if (s.mat[i] === M.SOIL || s.mat[i] === M.SAND) s.mat[i] = M.SOIL; }
    });
    return avg;
  };
  s.sites = { temple: foot(def.temple[0], def.temple[1], 4.5, 0.4), forges: def.forges.map(f => foot(f.x, f.y, 3.2, 0)) };
  for (let i = 0; i < N; i++) {
    s.h[i] = clamp(s.h[i], R.minH, R.maxH);
    if (s.lava[i] > 0) { s.t[i] = R.lavaDeg; s.veg[i] = 0; s.w[i] = 0; continue; }
    const a = s.amb(i);
    if (Number.isNaN(s.t[i])) s.t[i] = a;
    if (s.chill[i] > 0) {
      s.t[i] = a;
      if (a < 0) { if (s.w[i] > 0) { s.ice[i] = s.w[i]; s.w[i] = 0; } else s.snow[i] = clamp(-a / 6, 0.2, 1); }
    }
    if (def.caps && s.mat[i] === M.ROCK && s.h[i] + vnoise(i % W / 4, ((i / W) | 0) / 4, 3) * 3 > def.caps) { s.snow[i] = 0.7; s.chill[i] = Math.max(s.chill[i], a + 2); s.t[i] = -2; }
    if (s.w[i] > 0 || s.ice[i] > 0) { s.veg[i] = 0; if (s.mat[i] === M.SOIL || s.mat[i] === M.SAND) s.moist[i] = 1; }
    if (s.mat[i] !== M.SOIL && s.mat[i] !== M.SAND) s.moist[i] = 0;
  }
  // beaches and damp banks
  for (let pass = 0; pass < 2; pass++) for (let i = W; i < N - W; i++) {
    if (s.w[i] <= 0 && (s.w[i - 1] > 0 || s.w[i + 1] > 0 || s.w[i - W] > 0 || s.w[i + W] > 0 || (pass && s.moist[i - 1] > 0.5)) && s.mat[i] === M.SOIL && !s.lock[i]) s.moist[i] = Math.max(s.moist[i], pass ? 0.4 : 0.55);
  }
  s.finish();
  for (let i = 0; i < N; i++) {
    if (s.lock[i]) s.w[i] = 0;
    if (s.w[i] > 0.05) { s.rest[i] = s.h[i] + s.w[i]; s.restList.push(i); if (s.w[i] > 0.15) s.veg[i] = 0; }
    if (s.lava[i] > 0) s.vent[i] = 1;
  }
  // let water find its current before anyone looks
  s.quiet = true;
  for (let n = 0; n < 50; n++) { s.govern(0.05); s.sources(); s.stepWater(1 / 40); s.stepWater(1 / 40); }
  for (let i = 0; i < N; i++) {
    if (s.lava[i] > 0) s.t[i] = R.lavaDeg;
    if (s.rest[i] === 0 && s.w[i] > 0 && s.ice[i] <= 0) { if (s.w[i] < 0.25) s.w[i] = 0; }
    if (s.w[i] > 0.15) { s.veg[i] = 0; if (s.mat[i] <= M.SAND) s.moist[i] = 1; }
  }
  s.moist0.set(s.moist);
  s.quiet = false;
  return s;
}
