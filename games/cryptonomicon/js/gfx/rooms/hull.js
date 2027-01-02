// Inside a pressure hull: frames, pipework, bulkheads and the clutter of a boat at sea.
import { M, F, P, G, PI, H, cloth, hide, lathe, ball, tube, curtain, brass, iron, black, fine, seg } from './kit.js';
import { pic, lay } from './art.js';
import * as A from './pictures.js';
import * as Fu from './furniture.js';
import * as Mc from './machines.js';
import { some } from './set.js';

const nb = { bevel: 0 }, both = f => { f(-1); f(1); };
const W = 2.7, Y0 = 1.3, RISE = 2.2;
// Point on the hull at angle a (0 = starboard springing), inset by `i`.
const hullAt = (a, i = 0) => [Math.cos(a) * (W - i), Y0 + Math.sin(a) * (RISE - i)];
const outline = (i, n, floor = 0) => { const p = [[-(W - i), floor], [W - i, floor]]; for (let k = 0; k <= n; k++) p.push(hullAt(k / n * PI, i)); return p; };
const circle = (r, y, n = 20) => Array.from({ length: n }, (_, k) => [Math.cos(k / n * PI * 2) * r, y + Math.sin(k / n * PI * 2) * r]);

// A frame following the hull, with depth.
export function rib(b, mat, z, w, y0, rise, t = 0.1, d = 0.08, floor = 0) {
  const n = seg(20, 10), at = (k, i) => { const a = k / n * PI; return [Math.cos(a) * (w - i), y0 + Math.sin(a) * (rise - i)]; };
  const out = [[-w, floor]], inn = [[-(w - t), floor]];
  for (let k = n; k >= 0; k--) { out.push(at(k, -0.02)); inn.push(at(k, t)); }
  out.push([w, floor]); inn.push([w - t, floor]);
  b.prism(mat, [...out, ...inn.reverse()], d, 0, 0, z);
}

export function sub(S) {
  const b = S.b, r = S.rr, k = S.v.kind, wreck = k === 'wreck', L = S.D, grey = Mc.hullGrey(S), dark = wreck ? Mc.plating() : Fu.enamel(0x6a7068, 0.11);
  const copper = Mc.copper(), lampC = wreck ? 0x80c0a0 : k === 'red' ? 0xff4030 : 0xffc080;
  for (let z = -L + 1; z < L; z += fine() ? 1.0 : 1.5) rib(b, dark, z, W, Y0, RISE, 0.1, 0.07);
  // pipe runs and cable looms
  const runs = [[0.35, 0.2, 0.07, grey], [0.5, 0.22, 0.05, copper], [0.62, 0.2, 0.09, Fu.enamel(0x7a5048, 0.1)], [0.8, 0.3, 0.05, grey], [2.75, 0.2, 0.08, Fu.enamel(0x4a5a68, 0.12)], [2.6, 0.22, 0.05, copper], [2.45, 0.2, 0.1, grey], [2.3, 0.32, 0.04, brass()]];
  runs.forEach(([a, i, rad, m], j) => { if (!fine() && j % 2) return; const [x, y] = hullAt(a, i); Mc.pipe(b, m, [x, y, -L], [x, y, L], rad, 3 + (j % 3)); });
  // ventilation trunk
  { const [x, y] = hullAt(1.15, 0.32); Mc.pipe(b, M.steel, [x, y, -L], [x, y, L], 0.16, 2); }
  for (let j = 0; j < (fine() ? 7 : 3); j++) {
    const [x, y] = hullAt(1.95 + (j % 4) * 0.035, 0.16 + (j >> 2) * 0.05);
    b.rod(P(j === 3 ? 0x5a1a14 : 0x141414, 0.6), [x, y, -L], [x, y, L], 0.022, { n: 5 });
  }
  if (fine()) for (let z = -L + 1.5; z < L; z += 2) { const [x, y] = hullAt(2.0, 0.2); b.box(iron(), 0.3, 0.16, 0.04, x, y - 0.08, z, { rz: 0.4, bevel: 0 }); }
  // low pipes along the bilge
  both(s => { Mc.pipe(b, dark, [s * 2.5, 0.18, -L], [s * 2.5, 0.18, L], 0.1, 4); Mc.pipe(b, copper, [s * 2.55, 0.42, -L], [s * 2.55, 0.42, L], 0.04, 0); });
  // deck plates
  both(s => b.box(Mc.plating(), 0.08, 0.03, L * 2, s * 0.75, 0, 0, nb));
  if (fine()) for (let z = -L + 2; z < L; z += 4) lay(b, 'perf', 0.8, 0.8, 0, 0.006, z, { k: 0.5 });

  // end bulkheads
  for (const e of [-1, 1]) b.at(0, 0, e * (L - 0.2), e < 0 ? 0 : PI, () => {
    const hole = circle(0.75, 1.1, 24);
    b.prism(grey, outline(0, 16), 0.1, 0, 0, 0.05, { holes: [hole] });
    for (const x of [-1.9, -1.2, 1.2, 1.9]) b.box(dark, 0.1, x * x > 2 ? 2.6 : 3.1, 0.12, x, 0, 0.15, nb);
    b.box(dark, 5.2, 0.1, 0.12, 0, 2.15, 0.15, nb);
    Mc.dial(b, 0.25, 0, 2.6, 0.16);
    if (fine()) { Mc.dial(b, 0.12, -0.6, 2.5, 0.14); Mc.dial(b, 0.12, 0.6, 2.5, 0.14); }
    if (e < 0) { b.at(1.6, 0.2, 0.3, 0, () => Mc.manifold(S, b, 1.0), 0.9); b.box(dark, 0.7, 0.9, 0.25, -1.6, 1.0, 0.25); pic(b, 'm_radio', 0.6, 0.4, -1.6, 1.4, 0.38, { mode: 'led' }); pic(b, 'vent', 0.4, 0.25, -1.6, 1.08, 0.38, { k: 0.6 }); }
    else for (const s of [-1, 1]) { b.box(dark, 0.6, 0.8, 0.25, s * 1.6, 1.0, 0.25); pic(b, 'm_sub', 0.5, 0.5, s * 1.6, 1.15, 0.38, { sub: [0, 0, 0.45, 0.7] }); }
  });
  // an open bulkhead dividing the compartments, passable through its middle
  if (!S.arena) {
    const z = -5.4, gap = 1.15;
    const half = s => { const p = [[s * gap, 0], [s * W, 0]]; const n = 10; for (let i = 0; i <= n; i++) { const a = i / n * PI / 2, [x, y] = hullAt(a); if (x < gap) break; p.push([s * x, y]); } p.push([s * gap, Y0 + RISE * Math.sqrt(1 - (gap / W) ** 2)]); return p; };
    both(s => { b.prism(grey, half(s), 0.12, 0, 0, z); b.box(dark, 0.14, 3.3, 0.22, s * gap, 0, z); S.solid(s * 1.95, z, 1.6, 0.2); });
    const top = []; for (let i = 0; i <= 8; i++) { const x = -gap + i / 8 * gap * 2; top.push([x, Y0 + RISE * Math.sqrt(1 - (x / W) ** 2)]); }
    b.prism(grey, [[-gap, 2.5], [gap, 2.5], ...top.reverse()], 0.12, 0, 0, z); b.box(dark, gap * 2 + 0.14, 0.14, 0.22, 0, 2.45, z);
    both(f => b.at(0, 0, z, f > 0 ? 0 : PI, () => Mc.dial(b, 0.2, 0, 2.95, 0.1)));
    b.at(1.9, 0, z + 0.07, 0, () => { pic(b, 'm_sub', 0.9, 0.62, 0, 1.2, 0.1, { mode: 'led' }); b.box(dark, 1.0, 0.72, 0.1, 0, 1.15, 0.04); });
    b.at(-1.9, 0, z + 0.07, 0, () => { for (let i = 0; i < 3; i++) { Mc.dial(b, 0.13, -0.2 + (i % 2) * 0.4, 1.3 + i * 0.3, 0.05); } Mc.wheel(b, 0.18, 0.2, 1.0, 0.2); });
  }
  // conning tower ladder over the periscope
  b.cyl(dark, 0.5, 0.3, -0.5, 3.25, -1, { n: 16 }); b.cyl(black(), 0.4, 0.02, -0.5, 3.24, -1, { n: 16 });
  both(s => b.rod(M.steel, [-0.5 + s * 0.2, 2.3, -1.3], [-0.5 + s * 0.2, 3.3, -1.3], 0.02));
  for (let y = 2.4; y < 3.3; y += 0.25) b.rod(M.steel, [-0.7, y, -1.3], [-0.3, y, -1.3], 0.015);

  // fittings in the bays
  const items = S.b.items.slice();
  for (const it of items) {
    const s = Math.sign(it.x);
    if (it.name === 'bunk') {
      const x = it.x - s * 0.42;
      b.at(x, 0, it.z, -s * H, () => {
        b.rod(brass(), [-1, 2.25, 0], [1, 2.25, 0], 0.012);
        curtain(b, cloth(wreck ? 0x3a4038 : 0x5a6450, 0.1), 0.5, 1.7, -0.75, 0.55, 0, { amp: 0.035, folds: 6, two: true, tie: 0.45, side: -1 });
      });
      if (!wreck) Mc.torpedo(b, it.x, 0.2, it.z, 0.6);
    }
    if (it.name === 'gauges') {
      // diving station: two big wheels below the board
      b.at(it.x - s * 0.1, 0, it.z, -s * H, () => { both(t => { b.box(dark, 0.2, 0.75, 0.2, t * 0.45, 0, 0.05); Mc.wheel(b, 0.26, t * 0.45, 0.72, 0.25, brass(), 6); }); });
    }
  }
  const ext = i => (Math.abs(Math.sin(i.ry)) > 0.7 ? i.size[0] : i.size[2]) * i.s / 2;
  const busy = (s, z, pad) => (s < 0 && !wreck && Math.abs(z - 1.5) < 0.8 + pad) || items.some(i => Math.sign(i.x) === s && Math.abs(i.x) > 1.2 && Math.abs(i.z - z) < ext(i) + pad) || (!S.arena && Math.abs(z + 5.4) < pad + 0.2) || (wreck && z < -L + 2.5);
  let n = 0;
  both(s => {
    for (let z = -L + 1.4; z < L - 1.0; z += 0.2) {
      if (busy(s, z, 0.6)) continue;
      const q = n++ % 5;
      b.at(s * 2.45, 0, z, -s * H, () => {
        if (q === 0) Mc.manifold(S, b, 1.2);
        else if (q === 1) { // air flasks
          for (let i = -1; i <= 1; i++) { lathe(b, Fu.enamel(i ? 0x5a6a70 : 0x7a6a40, 0.12), [[0.16, 0], [0.17, 0.05], [0.17, 1.5], [0.12, 1.65], [0.04, 1.72], [0, 1.72]], i * 0.38, 0.05, -0.02, { n: seg(14, 8) }); b.cyl(brass(), 0.03, 0.15, i * 0.38, 1.75, -0.02, { n: 6 }); if (fine()) Mc.wheel(b, 0.07, i * 0.38, 1.88, 0.06, undefined, 3); }
          for (const y of [0.5, 1.3]) b.box(iron(), 1.2, 0.05, 0.03, 0, y, 0.17, nb);
          b.rod(copper, [-0.5, 1.95, -0.02], [0.5, 1.95, -0.02], 0.02);
        } else if (q === 2) { // lockers
          b.box(wreck ? dark : M.walnut, 1.2, 1.9, 0.4, 0, 0.1, -0.05);
          for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { b.box(wreck ? dark : M.walnut, 0.36, 0.85, 0.03, (i - 1) * 0.39, 0.18 + j * 0.92, 0.16, { k: 1.25 }); if (fine()) { b.box(brass(), 0.03, 0.08, 0.03, (i - 1) * 0.39 + 0.12, 0.6 + j * 0.92, 0.19, nb); b.box(P(0xc8c0a8, 0.8), 0.1, 0.05, 0.005, (i - 1) * 0.39, 0.85 + j * 0.92, 0.178, nb); } }
        } else if (q === 3) { // wireless corner
          b.box(M.oak, 1.2, 0.05, 0.55, 0, 0.8, 0.1); both(t => b.box(dark, 0.05, 0.8, 0.5, t * 0.55, 0, 0.1, nb));
          if (Fu.scans() && !wreck) Fu.scan(b, 'r_radio', -0.2, 0.85, 0, 0, 1.2); else { b.box(dark, 0.6, 0.45, 0.35, -0.2, 0.85, 0); pic(b, 'm_radio', 0.55, 0.38, -0.2, 0.88, 0.18, { mode: 'led' }); }
          Mc.headphones(b, 0.38, 0.85, 0.15); b.at(0, 1.45, -0.1, 0, () => A.panel(b, 'm_radio', 1.0, 0.6, 0, { mat: dark }));
        } else { // electrical board
          b.box(dark, 1.1, 1.3, 0.25, 0, 0.8, 0); pic(b, 'm_comp', 0.95, 0.6, 0, 1.4, 0.13, { mode: wreck ? 'lit' : 'led', k: 0.8 });
          for (let i = 0; i < 5; i++) { b.box(black(), 0.08, 0.2, 0.05, -0.4 + i * 0.2, 1.0, 0.15, nb); b.rod(i % 2 ? P(0x7a1e18, 0.4) : brass(), [-0.4 + i * 0.2, 1.1, 0.17], [-0.4 + i * 0.2, 1.2, 0.3], 0.015); b.rod(black(), [-0.4 + i * 0.2, 2.1, -0.05], [-0.4 + i * 0.2, 2.6, -0.4], 0.02); }
        }
      });
      S.solid(s * 2.4, z, 0.6, 1.2);
      z += 1.1;
    }
  });
  // lamps
  for (const l of S.lamps) if (Math.abs(l.x) < 0.01) { b.rod(iron(), [0, 3.2, l.z], [0, 3.5, l.z], 0.015); Mc.bulbCage(b, 0, 3.18, l.z, lampC, 1.3); }

  if (!wreck) {
    // provisions slung overhead
    const ham = hide(0x7a4a30, 0.1), net = F('rattan', { alb: 0.16 });
    const cnt = some(22);
    for (let i = 0; i < cnt; i++) {
      const s = i % 2 ? 1 : -1, z = -L + 1.5 + i / cnt * (L * 2 - 5) + r.range(-0.3, 0.3), x = s * r.range(0.75, 1.15), y = 2.6 + r() * 0.1;
      if (!S.arena && Math.abs(z + 5.4) < 0.5) continue;
      b.rod(P(0x8a7a58, 0.9), [x, y, z], [x, y + 0.7, z], 0.006, { n: 3 });
      const q = r();
      if (q < 0.4) lathe(b, ham, [[0, -0.36], [0.08, -0.33], [0.12, -0.24], [0.1, -0.14], [0.04, -0.04], [0.025, 0]], x, y, z, { n: 10, sz: 0.75 });
      else if (q < 0.7) for (let j = 0; j < 3; j++) b.rod(hide(0x5a2a20, 0.08), [x + (j - 1) * 0.06, y, z], [x + (j - 1) * 0.07, y - 0.35, z + 0.02], 0.028, { n: 6 });
      else { ball(b, net, 0.18, x, y - 0.2, z, { sy: 1.2, n: 10 }); if (fine()) for (let j = 0; j < 4; j++) ball(b, P(0x8a6a40, 0.9), 0.07, x + Math.cos(j * 1.6) * 0.13, y - 0.22 + (j % 2) * 0.1, z + Math.sin(j * 1.6) * 0.13, { n: 6 }); }
    }
    // oilskins and the chart table
    b.at(-2.05, 0, 1.5, H, () => { b.box(M.walnut, 1.5, 0.75, 0.6, 0, 0.03, -0.25); Fu.drawers(b, M.walnut, 1.4, 0.65, 4, 0, 0.1, 0.05, 'pull'); b.box(M.oak, 1.6, 0.05, 1.0, 0, 0.78, -0.1); b.box(M.walnut, 1.6, 0.04, 0.03, 0, 0.83, 0.4, nb); });
    b.at(-1.9, 0.835, 1.5, H, () => { b.rod(brass(), [-0.3, 0.01, 0.1], [-0.1, 0.01, 0.2], 0.006); Fu.mug(b, -0.55, 0, -0.15); });
    b.at(-2.6, 0, 1.5, H, () => { A.wallclock(b, -0.5, 1.9, 0.05, 0, 0.16); Mc.dial(b, 0.14, 0.3, 1.9, 0.1); });
  } else {
    for (let i = 0; i < some(10); i++) { const [x, y] = hullAt(r.range(0.6, 2.5), 0.15), z = r.range(-L + 1, L - 1); tube(b, black(), [[x, y, z], [x * 0.95, y - 0.4, z + 0.1], [x * 0.9, y - r.range(0.6, 1.1), z + 0.2]], 0.015, { n: 6 }); }
    Mc.torpedo(b, 1.6, 0.3, 3, 0.8); S.solid(1.6, 3, 0.45, 4, 0, true);
  }
}
