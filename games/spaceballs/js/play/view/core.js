// Light dressing for the small activities in core/blocking.js. Purely cosmetic; `dressing: false` turns it off.
import { Stage, clamp, damp } from './kit.js';
import { C, circle, arc, ink, shape, brackets, vignette, proj, unit, skin, TAU } from './hud.js';

const dress = (fits, build) => (V, s, g, root) => {
  if (!s?.o || s.o.dressing === false || !fits(s)) return {};
  const S = new Stage(V, s, g, root); s.dress = { kick: 0, bad: 0 };
  build(S, s, g, s.dress);
  return { update: dt => { s.dress.kick = damp(s.dress.kick, 0, 9, dt); s.dress.bad = damp(s.dress.bad, 0, 5, dt); S.frame(dt); }, dispose: () => S.dispose() };
};
const paint = fn => (c, w, h, s, g, V) => { if (s?.dress) fn(c, w, h, s, g, V, unit(w, h), s.dress); };
const rgba = (hex, a) => { const n = parseInt(String(hex).slice(1, 7), 16) || 0xffc93c; return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

// ------------------------------------------------------------ pump
export const pumpView = dress(s => typeof s.k === 'number' && typeof s.n === 'number', (S, s, g, D) => {
  const col = s.o.color || '#ffc93c', st = { o: s.o, kick: 0 };
  const P = s.panel || s.o.panel === false ? null : { kind: 'meter', look: 'mash', v: s.k, lo: 0, hi: 1, label: s.o.goalLabel || 'Effort', s: st, size: [260, 54] };
  if (P) { skin(P); s.panel = P; }
  let n = s.n, k = s.k, acc = 0;
  S.ticks.push(() => {
    if (s.n !== n || (s.k > k && (acc += s.k - k) > 0.07)) { n = s.n; acc = 0; D.kick = 1; S.fovKick = Math.max(S.fovKick, 0.8); }
    k = s.k; st.kick = D.kick;
    if (P && s.panel === P) { P.v = s.k; if (s.bars.length === 1) s.bars = []; }
  });
  D.col = rgba(col, 0.4); D.hex = col;
});
export const pumpDraw = paint((c, w, h, s, g, V, u, D) => {
  vignette(c, w, h, D.col, (s.k * 0.5 + D.kick * 0.35) * (0.3 + 0.7 * (V.opts.flash ?? 1)));
  // effort ticks closing in from both edges
  if (D.kick > 0.05 && (V.opts.motion ?? 1) > 0) {
    c.globalAlpha = D.kick * 0.7;
    for (const side of [-1, 1]) for (let i = -2; i <= 2; i++) {
      const x = w / 2 + side * w * (0.47 - (1 - D.kick) * 0.05), y = h / 2 + i * 46 * u, l = (26 + (2 - Math.abs(i)) * 12) * u;
      ink(c, () => { c.beginPath(); c.moveTo(x, y + i * 8 * u); c.lineTo(x - side * l, y); }, D.hex, 3);
    }
    c.globalAlpha = 1;
  }
});

// ------------------------------------------------------------ holdWalk
export const walkView = dress(s => s.a && typeof s.to?.x === 'number', (S, s, g) => {
  if (g.set.floor === null) return;
  const a = s.a, to = s.to, col = 0xffc040;
  let step = 0;
  S.ticks.push(dt => {
    const dx = to.x - a.x, dz = to.z - a.z, d = Math.hypot(dx, dz) || 1;
    const y = g.world.ground(to.x, to.z, (to.y ?? a.y) + 0.5);
    S.floor({ x: to.x, y, z: to.z }, 0.7 + Math.sin(S.t * 4) * 0.05, col, 0, 3, 0.7);
    // the way ahead brightens while waiting
    if (d > 1.5) { const r = Math.min(d, 6); S.lane({ x: a.x + dx / d * 0.6, y: a.y, z: a.z + dz / d * 0.6 }, { x: a.x + dx / d * r, z: a.z + dz / d * r }, 0.35, col, 0, s.on ? 0.2 : 0.4 + 0.25 * Math.sin(S.t * 5)); }
    if (s.on && g.set.terrain && (step -= dt) <= 0) { step = 0.35; S.smoke({ x: a.x, y: a.y + 0.1, z: a.z }, { n: 2, c: 0xc8b090, scale: 0.6 }); }
  });
});

// ------------------------------------------------------------ timing
export const timingView = dress(s => s.state && s.win, (S, s, g, D) => {
  let miss = s.miss, st = s.state;
  S.ticks.push(() => { if (s.miss !== miss) { miss = s.miss; D.bad = 1; } if (s.state !== st) { st = s.state; if (st === 'go') D.kick = 1; } });
});
export const timingDraw = paint((c, w, h, s, g, V, u, D) => {
  const fl = 0.3 + 0.7 * (V.opts.flash ?? 1);
  vignette(c, w, h, 'rgba(255,60,40,.6)', D.bad * fl);
  if (s.state !== 'go') { vignette(c, w, h, 'rgba(0,0,10,.5)', 0.6); return; }
  vignette(c, w, h, 'rgba(100,255,130,.5)', 0.5 + D.kick * 0.5 * fl);
  const left = clamp(s.wait / s.win, 0, 1);
  let at = null; try { at = s.o.at ? proj(V, g.cam.P(s.o.at)) : null; } catch { /* gone */ }
  if (at) { ink(c, () => circle(c, at.x, at.y, 26 * u + D.kick * 20 * u), C.green, 4); ink(c, () => arc(c, at.x, at.y, 36 * u, left), '#fff', 3); return; }
  // corner brackets snap in while the moment lasts
  const m = (40 + D.kick * 40) * u, l = (20 + 50 * left) * u;
  ink(c, () => { c.beginPath(); for (const [x, y, i, j] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) { c.moveTo(x, y + j * l); c.lineTo(x, y); c.lineTo(x + i * l, y); } }, C.green, 5);
});

// ------------------------------------------------------------ scan
export const scanCoreView = dress(s => Array.isArray(s.spots) && s.from, (S, s, g, D) => {
  let miss = s.miss;
  S.ticks.push(() => {
    if (s.miss !== miss) { miss = s.miss; D.bad = 1; }
    for (const q of s.spots) {
      if (!q.p || q.hidden || !q.prop) continue;
      const d = Math.hypot(q.p.x - s.from.x, q.p.y - s.from.y, q.p.z - s.from.z), r = Math.max(d * 0.012, (q.prop.size?.[0] || 1) * 0.5);
      S.halo(q.p, q.prop.color ?? 0xffffff, r * (q.seen ? 3 : 7 + Math.sin(S.t * 3 + q.yaw * 9)), q.seen ? 0.3 : 1);
    }
  });
});
export const scanCoreDraw = paint((c, w, h, s, g, V, u, D) => {
  if (!s.reticle) return;
  const x = w / 2, y = h / 2, on = s.reticle.lock, col = '#8cc8ff', jx = Math.sin(s.t * 80) * 8 * D.bad;
  vignette(c, w, h, 'rgba(0,5,25,.8)', 0.8);
  c.save(); c.translate(x + jx, y); c.rotate(on ? 0 : s.t * 0.4); ink(c, () => brackets(c, 0, 0, (on ? 34 : 46) * u), D.bad > 0.2 ? C.red : on ? C.gold : col, 2.5); c.restore();
  const heat = s.bars[0]?.v || 0;
  if (s.o.meter && !on) for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + i / 12 * TAU; if (i / 12 < heat) ink(c, () => { c.beginPath(); c.arc(x, y, 64 * u, a + 0.06, a + TAU / 12 - 0.06); }, heat > 0.75 ? '#ff7040' : col, 4); }
  for (const q of s.spots) if (q.seen && q.p) { const m = proj(V, q.p); if (m) { c.globalAlpha = 0.7; ink(c, () => shape(c, 'cross', m.x, m.y, 9 * u), C.red, 3); c.globalAlpha = 1; } }
});
