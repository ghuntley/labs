// A flat, empty valley for testing one interaction at a time.
import { Sim, W, H, N, M, DT, RXI, idx } from '../../games/bending-sim/js/sim.js';
import { beginStroke, holdStroke } from '../../games/bending-sim/js/bend.js';
import { Battle } from '../../games/bending-sim/js/battle.js';

export function lab({ h = 6, mat = M.SOIL, veg = 0, moist = 0.1, ambient = 18, wind = [0, 0], shape } = {}) {
  const s = new Sim(7);
  s.h.fill(h); s.mat.fill(mat); s.veg.fill(veg); s.moist.fill(moist); s.t.fill(ambient);
  s.ambient = ambient; s.windU = wind[0]; s.windV = wind[1];
  shape?.(s);
  s.finish();
  return s;
}
export const each = (s, fn) => { for (let i = 0; i < N; i++) fn(i, i % W, (i / W) | 0); };
export const box = (x0, y0, x1, y1, fn) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) fn(y * W + x, x, y); };
export const sum = (f, b = [0, 0, W, H]) => { let v = 0; box(...b, i => { v += f[i]; }); return v; };
export const count = (fn, b = [0, 0, W, H]) => { let v = 0; box(...b, i => { if (fn(i)) v++; }); return v; };
export const run = (s, sec, each) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) { each?.(i); s.step(); s.events.length = 0; } };
export const total = (s, name) => s.totals[RXI[name]];

// Draw a stroke through points over `sec` seconds.
export function bend(s, tech, pts, sec = 1, power = 1) {
  const st = beginStroke(s, tech, pts[0][0], pts[0][1], 0, power), n = Math.round(sec / DT);
  for (let i = 1; i <= n; i++) {
    const [x, y] = along(pts, i / n);
    holdStroke(s, st, x, y, DT); s.step(); s.events.length = 0;
  }
  return st;
}
export function along(pts, f) {
  if (pts.length === 1) return pts[0];
  const g = Math.min(1, f) * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(g)), u = g - k;
  return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u];
}

// A pond sunk into flat ground.
export const pond = (x0, y0, x1, y1, depth = 2) => s => box(x0, y0, x1, y1, i => { s.h[i] -= depth + 0.5; s.w[i] = depth; s.veg[i] = 0; s.mat[i] = M.ROCK; });

export const flatDef = (o = {}) => ({
  id: 'lab', name: 'Lab', par: 100, temple: [14, 40], hp: 100, first: 5, gap: 20, ward: 0, guide: [],
  forges: [{ x: 110, y: 40, hp: 1200, hint: 'flood', name: 'Lab Foundry' }], waves: [['grunt', 6]],
  goal: { kind: 'drown', n: 2, text: 'Drown 2' },
  build(k, s) { k.base(() => 6); k.each(i => { s.veg[i] = o.veg ?? 0; s.moist[i] = 0.1; s.mat[i] = o.mat ?? M.SOIL; }); s.windU = 0; s.windV = 0; o.shape?.(s, k); },
  ...o.def,
});
export function arena(o = {}, opts = {}) {
  const b = new Battle(flatDef(o), { seed: 3, ...opts });
  b.hold = true; b.addPlayer(0);
  return b;
}
export const play = (b, sec, each) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) { each?.(i); b.step(); } };
export function cast(b, tech, pts, sec = 1, id = 0) {
  const ok = b.press(id, tech, pts[0][0], pts[0][1]), n = Math.round(sec / DT);
  for (let i = 1; i <= n; i++) { b.move(id, ...along(pts, i / n)); b.step(); }
  b.release(id, true);
  return ok;
}
export { idx };
