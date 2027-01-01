// Procedural vehicles, people and cattle. Forward is +z, the driver's left is +x.
import { Geo, M } from './geo.js';
import { cells } from './atlas.js';

const TINT = { mode: M.TINT, gloss: 0.75 };
const GLASS = { mode: M.GLASS, gloss: 0.95 };
const CHROME = { mode: M.CHROME, gloss: 0.9 };
const DARK = 0x1c1c20;

function lights(g, x, y, zf, zb, w = 0.3, h = 0.14, round = false) {
  for (const s of [-1, 1]) {
    g.paint(0xfff4d8, { mode: M.HEAD, gloss: 0.9 });
    if (round) { g.push(s * x, y, zf, 0, Math.PI / 2); g.cyl(0, -0.03, 0, h, h, 0.06, 10); g.pop(); }
    else g.box(s * x, y, zf, w, h, 0.06, '');
    g.paint(0xd01818, { mode: M.BRAKE, gloss: 0.8 });
    g.box(s * x, y + 0.05, zb, w * 0.9, h, 0.06, '');
  }
}

/** A seated figure baked into a vehicle. */
function rider(g, x, y, z, { shirt = 0xffffff, lean = 0.15, arms = 0.45, helmet = null, part = 9, mode = M.TINT2, lod = 0, legs = true, sari = false } = {}) {
  const keep = g.part; g.part = part;
  const seg = lod ? 5 : 7;
  g.push(x, y, z);
  g.push(0, 0, 0, 0, lean);
  g.paint(shirt, { mode });
  g.lathe(0, 0, 0, [[0.15, 0], [0.17, 0.2], [0.2, 0.42], [0.15, 0.52], [0.06, 0.56]], seg, { sz: 0.68 });
  if (sari) { g.paint(0xffc107, { mode: M.PLAIN }); g.rod([0.16, 0.5, 0.1], [-0.15, 0.08, 0.12], 0.05, 0.05, 4); }
  g.paint(0xffffff, { mode: M.SKIN });
  g.ball(0, 0.7, 0.01, 0.105, 0.125, 0.115, seg, lod ? 3 : 5);
  if (helmet !== null) { g.paint(helmet, { gloss: 0.8 }); g.ball(0, 0.74, -0.005, 0.14, 0.14, 0.155, seg, lod ? 3 : 5); if (!lod) { g.paint(0x111318, GLASS); g.box(0, 0.72, 0.13, 0.18, 0.07, 0.05); } }
  else { g.paint(0x15100e); g.ball(0, 0.75, -0.02, 0.112, 0.1, 0.118, seg, 3); if (sari) g.ball(0, 0.7, -0.14, 0.06, 0.06, 0.06, 5, 3); }
  for (const s of [-1, 1]) {
    g.paint(shirt, { mode });
    const hand = [s * 0.24, 0.28 - lean * 0.2 + (arms > 0.5 ? 0.12 : 0), arms];
    if (arms > 0) {
      g.rod([s * 0.19, 0.46, 0], [s * 0.25, 0.26, arms * 0.5], 0.055, 0.045, 5);
      g.paint(0xffffff, { mode: M.SKIN });
      g.rod([s * 0.25, 0.26, arms * 0.5], hand, 0.042, 0.036, 5);
    } else g.rod([s * 0.19, 0.46, 0], [s * 0.2, 0.12, 0.22], 0.055, 0.045, 5);
  }
  g.pop();
  if (legs) for (const s of [-1, 1]) {
    g.paint(sari ? shirt : 0x2c3440, sari ? { mode } : {});
    g.rod([s * 0.1, 0.04, 0], [s * 0.17, 0.06, 0.4], 0.08, 0.065, 5);
    g.rod([s * 0.17, 0.06, 0.4], [s * 0.16, -0.36, 0.42], 0.06, 0.05, 5);
  }
  g.pop();
  g.part = keep;
}

function wheelsFor(g, list, r, w, lod, hub) {
  list.forEach((p, i) => {
    g.part = lod ? 0 : i + 1;
    g.wheel(p[0], r, p[1], r, w, lod ? 7 : 14, hub);
  });
  g.part = 0;
  return list.map((p, i) => [p[0], r, p[1], p[1] > 0 ? 1 : 0]);
}
const four = (x, zf, zb) => [[x, zf], [-x, zf], [x, zb], [-x, zb]];

// Generic passenger car shell.
function car(g, o, lod) {
  const { L, W, H, clr = 0.22, belt = 0.95, cab0, cab1, roof0, roof1, nose = 0.75, tail = 0.85, r = 0.3, round = 0.5, cabin = TINT, body = 0xffffff, roof = body } = o;
  const seg = lod ? 1 : 3, hw = W / 2, zf = L / 2, zb = -L / 2;
  g.paint(body, o.paint || TINT);
  g.ao = 0.35; g.aoBase = clr; g.aoH = 0.5;
  const secs = [
    { z: zb, w: hw * 0.86, y0: clr + 0.1, y1: tail - 0.1, r: round },
    { z: zb + 0.12, w: hw * 0.97, y0: clr + 0.02, y1: tail, r: round },
    { z: zb + 0.5, w: hw, y0: clr, y1: belt, r: round },
    { z: cab1, w: hw, y0: clr, y1: belt, r: round },
    { z: zf - 0.35, w: hw * 0.98, y0: clr, y1: nose + 0.06, r: round },
    { z: zf - 0.08, w: hw * 0.93, y0: clr + 0.03, y1: nose - 0.04, r: round },
    { z: zf, w: hw * 0.82, y0: clr + 0.1, y1: nose - 0.14, r: round },
  ];
  g.loft(lod ? [secs[0], secs[2], secs[4], secs[6]] : secs, { seg });
  g.ao = 0;
  // glasshouse
  g.paint(0x1a2430, GLASS);
  const cw = hw * 0.9, tw = hw * (o.tumble || 0.74);
  g.loft([
    { z: cab0, w: cw, wt: cw * 0.97, y0: belt - 0.08, y1: belt + 0.01, r: 0.3 },
    { z: roof0, w: cw, wt: tw, y0: belt - 0.08, y1: H - 0.03, r: 0.35 },
    { z: roof1, w: cw, wt: tw, y0: belt - 0.08, y1: H - 0.03, r: 0.35 },
    { z: cab1, w: cw, wt: cw * 0.97, y0: belt - 0.08, y1: belt + 0.01, r: 0.3 },
  ], { seg: lod ? 1 : 2 });
  g.paint(roof, cabin);
  g.loft([
    { z: roof0 - 0.06, w: tw * 0.98, y0: H - 0.1, y1: H - 0.02, r: 0.6 },
    { z: roof0 + 0.1, w: tw * 1.03, y0: H - 0.1, y1: H + 0.02, r: 0.6 },
    { z: roof1 - 0.1, w: tw * 1.03, y0: H - 0.1, y1: H + 0.02, r: 0.6 },
    { z: roof1 + 0.06, w: tw * 0.98, y0: H - 0.1, y1: H - 0.02, r: 0.6 },
  ], { seg: lod ? 1 : 2 });
  if (!lod) {
    const mid = (roof0 + roof1) / 2;
    for (const s of [-1, 1]) {
      g.paint(roof, cabin);
      g.rod([s * cw, belt - 0.02, mid], [s * tw, H - 0.05, mid], 0.045, 0.04, 4);
      g.rod([s * cw, belt - 0.02, cab0 + 0.05], [s * tw, H - 0.06, roof0 + 0.04], 0.06, 0.05, 4);
      g.rod([s * cw, belt - 0.02, cab1 - 0.05], [s * tw, H - 0.06, roof1 - 0.02], 0.035, 0.035, 4);
      g.paint(body, o.paint || TINT);
      g.box(s * (hw + 0.07), belt + 0.06, cab1 - 0.2, 0.14, 0.1, 0.08, '');
      g.paint(0x111114);
      g.box(s * (hw + 0.002), (clr + belt) / 2 + 0.05, mid, 0.01, belt - clr - 0.2, 0.02, 'tb');
      g.paint(0xcccccc, CHROME);
      g.box(s * (hw + 0.01), belt - 0.14, mid + 0.2, 0.02, 0.03, 0.14, '');
      g.box(s * (hw + 0.01), belt - 0.14, mid - 0.6, 0.02, 0.03, 0.14, '');
    }
    g.paint(0xffffff, { cell: o.plate || cells.plateW });
    g.panel(0, clr + 0.26, zb - 0.012, 0.46, 0.13, Math.PI);
    g.panel(0, clr + 0.2, zf + 0.012, 0.46, 0.13, 0);
  }
  // bumpers & grille
  g.paint(o.bumper || 0x2a2a2e, o.bumper ? CHROME : { gloss: 0.3 });
  g.box(0, clr + 0.1, zf - 0.06, W * 0.9, 0.13, 0.16, '');
  g.box(0, clr + 0.12, zb + 0.06, W * 0.9, 0.13, 0.16, '');
  g.paint(0x15151a, { gloss: 0.5 });
  g.box(0, nose - 0.2, zf - 0.01, W * 0.36, 0.13, 0.05, '');
  lights(g, hw * 0.66, o.lampY || nose - 0.18, zf - 0.04, zb + 0.0, o.eyes ? 0.2 : W * 0.2, o.eyes ? 0.1 : 0.12, o.eyes && !lod);
  const wl = four(hw - 0.07, zf - (o.wbF || 0.75), zb + (o.wbB || 0.7));
  if (!lod) for (const [x, z] of wl) { // dark arch behind each tyre
    g.paint(0x0c0c0e); g.push(Math.sign(x) * (hw + 0.004), r, z, 0, 0, -Math.sign(x) * Math.PI / 2);
    const c = g.vert(0, 0, 0, 0, 1, 0);
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; g.vert(-Math.sign(x) * Math.sin(a) * r * 1.18, 0, Math.cos(a) * r * 1.18, 0, 1, 0); }
    for (let i = 0; i < 8; i++) g.tri(c, c + 1 + i, c + 2 + i);
    g.pop();
  }
  return wheelsFor(g, wl, r, 0.24, lod);
}

const B = {};

B.auto = (g, lod, v) => {
  const seg = lod ? 1 : 3;
  // lower tub
  g.paint(0xffffff, TINT);
  g.ao = 0.3; g.aoBase = 0.25; g.aoH = 0.4;
  g.loft([
    { z: -1.3, w: 0.6, y0: 0.32, y1: 0.95, r: 0.4 },
    { z: -1.2, w: 0.68, y0: 0.26, y1: 1.0, r: 0.3 },
    { z: -0.45, w: 0.68, y0: 0.26, y1: 0.98, r: 0.25 },
    { z: -0.4, w: 0.66, y0: 0.26, y1: 0.42, r: 0.3 },
    { z: 0.55, w: 0.6, y0: 0.26, y1: 0.42, r: 0.3 },
    { z: 0.62, w: 0.56, y0: 0.28, y1: 1.0, r: 0.4 },
    { z: 0.95, w: 0.42, y0: 0.34, y1: 1.05, r: 0.6 },
    { z: 1.22, w: 0.2, y0: 0.5, y1: 0.98, r: 0.8 },
  ], { seg });
  g.ao = 0;
  // canopy
  const top = v % 4 === 1 || v % 4 === 0 || v % 4 === 2 ? 0xf5c400 : 0x1d1d1d;
  g.paint(top, { gloss: 0.25 });
  g.loft([
    { z: -1.32, w: 0.62, wt: 0.54, y0: 0.95, y1: 1.58, r: 0.6, rb: 0.05 },
    { z: -1.22, w: 0.69, wt: 0.62, y0: 0.95, y1: 1.74, r: 0.6, rb: 0.05 },
    { z: -0.8, w: 0.69, wt: 0.63, y0: 0.95, y1: 1.78, r: 0.6, rb: 0.05 },
  ], { seg });
  g.loft([
    { z: -0.85, w: 0.69, wt: 0.63, y0: 1.6, y1: 1.785, r: 1, rb: 0.1 },
    { z: 0.55, w: 0.64, wt: 0.58, y0: 1.6, y1: 1.77, r: 1, rb: 0.1 },
    { z: 0.78, w: 0.52, wt: 0.46, y0: 1.57, y1: 1.68, r: 1, rb: 0.1 },
  ], { seg });
  // windscreen
  g.paint(0x223040, { ...GLASS });
  g.quad([-0.5, 1.02, 0.86], [0.5, 1.02, 0.86], [0.46, 1.6, 0.72], [-0.46, 1.6, 0.72]);
  g.quad([0.5, 1.02, 0.85], [-0.5, 1.02, 0.85], [-0.46, 1.6, 0.71], [0.46, 1.6, 0.71]);
  g.paint(DARK);
  for (const s of [-1, 1]) {
    g.rod([s * 0.52, 1.0, 0.86], [s * 0.48, 1.62, 0.72], 0.03, 0.03, 4);
    g.rod([s * 0.64, 0.95, -0.45], [s * 0.64, 1.65, -0.45], 0.025, 0.025, 4);
    if (!lod) g.rod([s * 0.6, 0.42, 0.5], [s * 0.6, 1.65, 0.5], 0.02, 0.02, 4);
  }
  g.paint(0x3a1512, { gloss: 0.3 });
  g.box(0, 0.62, -0.72, 1.15, 0.5, 0.5); // seat base (fills behind opening)
  g.box(0, 0.72, -0.62, 1.2, 0.14, 0.5, '');
  g.box(0, 0.62, 0.12, 0.5, 0.4, 0.4);
  g.paint(0x1a2430, GLASS);
  g.panel(0, 1.32, -1.335, 0.7, 0.26, Math.PI);
  g.paint(0xfff4d8, { mode: M.HEAD, gloss: 0.9 });
  g.push(0, 0.86, 1.22, 0, Math.PI / 2); g.cyl(0, -0.04, 0, 0.1, 0.1, 0.08, lod ? 6 : 10); g.pop();
  for (const s of [-1, 1]) { g.paint(0xd01818, { mode: M.BRAKE }); g.box(s * 0.45, 0.62, -1.31, 0.16, 0.1, 0.04, ''); }
  if (!lod) {
    g.paint(0xffffff, { cell: cells.autoBack[v % 4] });
    g.panel(0, 0.8, -1.325, 0.7, 0.25, Math.PI);
    g.paint(0xffffff, { cell: cells.plateY });
    g.panel(0, 0.5, -1.325, 0.36, 0.11, Math.PI);
    g.paint(0xffffff, { cell: cells.marigold });
    g.box(0, 1.57, 0.79, 0.9, 0.06, 0.05, '');
    g.paint(0xffd000, { gloss: 0.6 }); // stripe
    for (const s of [-1, 1]) g.box(s * 0.685, 0.8, -0.85, 0.01, 0.06, 0.75, '');
    g.paint(0x111111); g.rod([-0.3, 1.08, 0.55], [0.3, 1.08, 0.55], 0.02, 0.02, 4);
    g.paint(0x222222); g.box(0.42, 1.08, 0.72, 0.1, 0.14, 0.1, ''); // meter
    const edge = top === 0x1d1d1d ? 0xf5c400 : 0x1d1d1d;
    g.paint(edge); // piping, spare wheel and mirrors
    g.box(0, 0.98, -1.325, 1.2, 0.05, 0.02, '');
    for (const s of [-1, 1]) { g.box(s * 0.692, 0.98, -1.0, 0.01, 0.05, 0.42, ''); g.box(s * 0.67, 1.6, -0.12, 0.015, 0.04, 1.36, ''); }
    g.box(0, 1.62, -1.27, 0.9, 0.03, 0.03, '');
    for (const s of [-1, 1]) { g.paint(0x111111); g.rod([s * 0.5, 1.15, 0.84], [s * 0.7, 1.25, 0.86], 0.012, 0.012, 3); g.box(s * 0.72, 1.28, 0.86, 0.1, 0.12, 0.03, ''); }
    g.paint(0xcccccc, CHROME); g.box(0, 0.36, -1.31, 1.1, 0.05, 0.05, '');
    g.paint(0x88cc44); g.ball(0, 0.42, 1.2, 0.03, 0.03, 0.03, 4, 3); // nimbu mirchi
    g.paint(0x2e7d32); g.rod([0, 0.4, 1.2], [0, 0.28, 1.2], 0.012, 0.005, 3);
  }
  rider(g, 0, 0.82, 0.12, { shirt: 0xb59a62, mode: M.PLAIN, arms: 0.42, lean: 0.12, lod });
  rider(g, 0.25, 0.8, -0.72, { part: 10, arms: 0, lean: 0, lod, sari: v % 2 === 0, legs: !lod });
  if (!lod) rider(g, -0.28, 0.8, -0.72, { part: 11, arms: 0, lean: 0, lod, shirt: 0xe8e8f0, mode: M.PLAIN });
  return wheelsFor(g, [[0, 1.0], [0.6, -0.85], [-0.6, -0.85]], 0.22, 0.14, lod);
};

B.scooter = (g, lod, v) => {
  const seg = lod ? 1 : 2;
  g.paint(0xffffff, TINT);
  g.loft([
    { z: -0.9, w: 0.1, y0: 0.5, y1: 0.68, r: 0.8 }, { z: -0.7, w: 0.22, y0: 0.36, y1: 0.74, r: 0.8 },
    { z: -0.15, w: 0.22, y0: 0.3, y1: 0.72, r: 0.7 }, { z: -0.05, w: 0.18, y0: 0.26, y1: 0.36, r: 0.6 },
    { z: 0.4, w: 0.18, y0: 0.26, y1: 0.36, r: 0.6 },
  ], { seg });
  g.loft([
    { z: 0.38, w: 0.2, wt: 0.16, y0: 0.28, y1: 0.98, r: 0.6 }, { z: 0.5, w: 0.24, wt: 0.18, y0: 0.3, y1: 1.02, r: 0.7 },
    { z: 0.66, w: 0.14, wt: 0.1, y0: 0.45, y1: 0.9, r: 0.8 },
  ], { seg });
  g.rbox(0, 0.5, 0.66, 0.16, 0.14, 0.4, 0.8, 1);
  g.rbox(0, 1.06, 0.5, 0.5, 0.12, 0.18, 0.8, 1);
  g.paint(0x2a2220, { gloss: 0.3 }); g.rbox(0, 0.78, -0.42, 0.32, 0.1, 0.72, 0.7, 1);
  g.paint(0x222222); g.rod([-0.36, 1.06, 0.46], [0.36, 1.06, 0.46], 0.02, 0.02, 4);
  g.paint(0xfff4d8, { mode: M.HEAD }); g.box(0, 1.07, 0.6, 0.16, 0.08, 0.04, '');
  g.paint(0xd01818, { mode: M.BRAKE }); g.box(0, 0.64, -0.9, 0.14, 0.07, 0.05, '');
  if (!lod) {
    for (const s of [-1, 1]) { g.paint(0x222222); g.rod([s * 0.25, 1.08, 0.48], [s * 0.32, 1.3, 0.45], 0.01, 0.01, 3); g.box(s * 0.33, 1.32, 0.45, 0.1, 0.07, 0.03, ''); }
    g.paint(0xffffff, { cell: cells.plateW }); g.panel(0, 0.5, -0.93, 0.2, 0.08, Math.PI);
  }
  rider(g, 0, 0.84, -0.28, { lean: 0.12, arms: 0.68, helmet: v % 3 === 0 ? 0xf0f0f0 : v % 3 === 1 ? 0xc62828 : null, lod, sari: v % 4 === 3 });
  if (v % 3 === 2) { // delivery box
    g.part = 10; g.paint(v % 2 ? 0xe23744 : 0xfc8019, { gloss: 0.3 }); g.box(0, 1.05, -0.78, 0.46, 0.44, 0.44, ''); g.paint(0xffffff); g.box(0, 1.05, -0.78, 0.47, 0.1, 0.45, 'tb'); g.part = 0;
  } else rider(g, 0, 0.88, -0.62, { part: 10, lean: 0.05, arms: 0.3, shirt: 0xffffff, mode: M.TINT3, lod, sari: true });
  if (!lod && v % 3 !== 2) { g.push(0, 0.72, 0.22, 0, 0, 0, 0.62); rider(g, 0, 0, 0, { part: 11, shirt: 0x42a5f5, mode: M.PLAIN, arms: 0.3, legs: false }); g.pop(); }
  return wheelsFor(g, [[0, 0.64], [0, -0.6]], 0.22, 0.11, lod);
};

function motorbike(g, lod, v, cop) {
  const seg = lod ? 1 : 2;
  g.paint(0xffffff, TINT);
  g.ball(0, 0.9, 0.18, 0.17, 0.15, 0.32, lod ? 6 : 10, lod ? 4 : 6);
  g.rbox(0, 0.72, -0.72, 0.2, 0.1, 0.5, 0.8, 1);
  g.paint(0x1e1a18, { gloss: 0.3 }); g.rbox(0, 0.84, -0.35, 0.3, 0.1, 0.7, 0.7, 1);
  g.paint(0x55585c, CHROME); g.box(0, 0.52, 0.08, 0.26, 0.34, 0.4, '');
  g.paint(0xdddddd, CHROME); g.rod([-0.18, 0.36, 0.2], [-0.2, 0.42, -0.85], 0.045, 0.055, lod ? 4 : 6, !lod);
  for (const s of [-1, 1]) { g.paint(0xbbbbbb, CHROME); g.rod([s * 0.09, 0.33, 0.72], [s * 0.1, 1.05, 0.48], 0.03, 0.03, 4); }
  g.paint(0x222222); g.rod([-0.38, 1.1, 0.42], [0.38, 1.1, 0.42], 0.022, 0.022, 4);
  g.rod([0, 0.33, -0.68], [0, 0.7, -0.2], 0.04, 0.04, 4);
  g.paint(0xffffff, TINT); g.push(0, 0.98, 0.6, 0, Math.PI / 2); g.cyl(0, -0.08, 0, 0.12, 0.12, 0.14, 8); g.paint(0xfff4d8, { mode: M.HEAD }); g.cyl(0, 0.06, 0, 0.1, 0.1, 0.02, 8); g.pop();
  g.paint(0xd01818, { mode: M.BRAKE }); g.box(0, 0.76, -0.98, 0.12, 0.07, 0.05, '');
  if (cop) {
    g.paint(0xf4f4f4, { gloss: 0.7 }); g.rbox(0, 1.0, 0.62, 0.5, 0.4, 0.3, 0.6, seg);
    g.paint(0x223040, GLASS); g.quad([-0.2, 1.2, 0.66], [0.2, 1.2, 0.66], [0.15, 1.45, 0.52], [-0.15, 1.45, 0.52]);
    for (const s of [-1, 1]) { g.paint(0xf4f4f4, { gloss: 0.6 }); g.box(s * 0.3, 0.72, -0.68, 0.18, 0.32, 0.46, ''); }
    g.paint(0xff2020, { mode: M.SIREN_R }); g.box(0.14, 1.0, -0.98, 0.12, 0.1, 0.1, '');
    g.paint(0x2050ff, { mode: M.SIREN_B }); g.box(-0.14, 1.0, -0.98, 0.12, 0.1, 0.1, '');
    g.paint(0x333333); g.rod([0, 0.75, -0.95], [0, 0.98, -0.95], 0.02, 0.02, 3);
  }
  rider(g, 0, 0.9, -0.25, { lean: 0.38, arms: 0.62, helmet: cop ? 0xffffff : [0x111111, 0xd32f2f, 0xfdd835, 0x1565c0][v % 4], lod, shirt: cop ? 0xf5f5f5 : 0xffffff, mode: cop ? M.PLAIN : M.TINT2 });
  if (!cop) {
    if (v % 4 === 1 && !lod) { // milk cans
      g.part = 10; g.paint(0xd8dde0, CHROME);
      for (const s of [-1, 1]) g.lathe(s * 0.36, 0.4, -0.6, [[0.15, 0], [0.16, 0.35], [0.08, 0.45], [0.09, 0.52], [0, 0.52]], 8);
      g.part = 0;
    } else rider(g, 0, 0.93, -0.6, { part: 10, lean: 0.15, arms: 0.35, mode: M.TINT3, lod, helmet: v % 2 ? null : 0xeeeeee });
  }
  return wheelsFor(g, [[0, 0.72], [0, -0.68]], 0.32, 0.12, lod);
}
B.bike = (g, lod, v) => motorbike(g, lod, v, false);
B.copbike = (g, lod, v) => motorbike(g, lod, v, true);

B.hatch = (g, lod) => car(g, { L: 3.7, W: 1.65, H: 1.55, belt: 0.95, cab0: -1.72, cab1: 0.85, roof0: -1.35, roof1: 0.2, nose: 0.82, tail: 0.95, r: 0.3, wbF: 0.68, wbB: 0.6 }, lod);
const paintP = { mode: M.PLAIN, gloss: 0.75 };
B.taxi = (g, lod) => {
  const w = car(g, { L: 4.0, W: 1.62, H: 1.52, belt: 0.92, cab0: -1.3, cab1: 0.75, roof0: -0.85, roof1: 0.3, nose: 0.86, tail: 0.9, round: 0.85, eyes: true, body: 0x141416, roof: 0xffc400, cabin: paintP, paint: { mode: M.PLAIN, gloss: 0.45 }, bumper: 0xcccccc, plate: cells.plateY }, lod);
  g.paint(0xffc400, paintP);
  for (const s of [-1, 1]) g.box(s * 0.812, 0.74, -0.1, 0.012, 0.1, 3.0, 'tb');
  g.box(0, 0.74, -2.005, 1.0, 0.08, 0.01, 'tb');
  if (!lod) {
    g.paint(0x222222); for (const s of [-1, 1]) g.box(s * 0.5, 1.6, -0.28, 0.03, 0.03, 1.0, '');
    for (let i = 0; i < 4; i++) g.box(0, 1.6, -0.7 + i * 0.28, 1.0, 0.025, 0.03, '');
    g.part = 10; g.paint(0x8d4b2a); g.rbox(0.1, 1.75, -0.3, 0.7, 0.28, 0.5, 0.3, 1); g.paint(0x2f5d9a); g.rbox(-0.15, 1.72, 0.08, 0.5, 0.22, 0.26, 0.5, 1); g.part = 0;
  }
  return w;
};
B.classic = (g, lod, v) => {
  const w = car(g, { L: 4.4, W: 1.75, H: 1.62, belt: 0.98, cab0: -1.45, cab1: 0.7, roof0: -0.85, roof1: 0.25, nose: 0.95, tail: 0.95, round: 1, eyes: true, bumper: 0xdddddd, tumble: 0.7, r: 0.33, wbF: 0.85, wbB: 0.95 }, lod);
  g.paint(0xdddddd, CHROME);
  g.box(0, 0.72, 2.2, 0.7, 0.2, 0.04, '');
  for (const s of [-1, 1]) g.box(s * 0.878, 0.8, 0, 0.012, 0.04, 3.4, 'tb');
  // wedding flowers (extra)
  g.part = 11;
  g.paint(0xffffff, { cell: cells.marigold });
  for (let i = -3; i <= 3; i++) g.rod([i * 0.2, 1.0, 0.8], [i * 0.05, 0.98, 2.05], 0.035, 0.035, 4);
  g.paint(0xe91e63); for (let i = 0; i < 8; i++) g.ball(Math.cos(i * 0.785) * 0.18, 1.02, 1.5 + Math.sin(i * 0.785) * 0.18, 0.08, 0.06, 0.08, 5, 3);
  g.paint(0xff4081); g.box(0, 1.66, -0.3, 1.0, 0.05, 0.12, '');
  for (const s of [-1, 1]) { g.paint(0xffffff, { cell: cells.marigold }); g.box(s * 0.89, 0.9, -0.2, 0.05, 0.07, 2.6, ''); }
  g.part = 0;
  return w;
};
B.suv = (g, lod) => {
  const w = car(g, { L: 4.6, W: 1.95, H: 1.9, clr: 0.32, belt: 1.2, cab0: -2.2, cab1: 0.95, roof0: -2.0, roof1: 0.4, nose: 1.12, tail: 1.2, round: 0.3, r: 0.4, wbF: 0.85, wbB: 0.9, tumble: 0.82 }, lod);
  g.paint(0x222226, { gloss: 0.3 });
  for (const s of [-1, 1]) { g.box(s * 0.98, 0.42, 0, 0.06, 0.16, 1.9, ''); g.box(s * 0.65, 1.96, -0.8, 0.05, 0.05, 2.0, ''); }
  g.paint(0xcccccc, CHROME); g.box(0, 0.92, 2.31, 1.0, 0.22, 0.04, '');
  g.paint(0x111111); for (let i = 0; i < 3; i++) g.box(0, 0.85 + i * 0.07, 2.335, 0.9, 0.03, 0.02, '');
  return w;
};
B.sports = (g, lod) => {
  const w = car(g, { L: 4.4, W: 2.0, H: 1.22, clr: 0.16, belt: 0.8, cab0: -1.5, cab1: 0.9, roof0: -0.7, roof1: 0.05, nose: 0.6, tail: 0.85, round: 0.6, r: 0.34, wbF: 0.85, wbB: 0.85, tumble: 0.66, cabin: { mode: M.PLAIN, gloss: 0.9 }, roof: 0x151518, lampY: 0.5 }, lod);
  g.paint(0x151518, { gloss: 0.6 });
  g.box(0, 1.08, -2.0, 1.9, 0.05, 0.35, '');
  for (const s of [-1, 1]) g.box(s * 0.6, 0.95, -2.0, 0.05, 0.25, 0.2, '');
  g.paint(0xffffff, { gloss: 0.8 });
  for (const s of [-1, 1]) g.quad([s * 0.2 - 0.1, 0.835, 0.95], [s * 0.2 + 0.1, 0.835, 0.95], [s * 0.2 + 0.1, 0.69, 1.86], [s * 0.2 - 0.1, 0.69, 1.86]);
  return w;
};
B.jeep = (g, lod) => {
  const w = car(g, { L: 4.1, W: 1.8, H: 1.95, clr: 0.36, belt: 1.2, cab0: -2.0, cab1: 0.7, roof0: -1.95, roof1: 0.5, nose: 1.15, tail: 1.2, round: 0.15, r: 0.4, wbF: 0.8, wbB: 0.8, tumble: 0.9, eyes: true }, lod);
  g.paint(0x1e4fb8, { gloss: 0.6 });
  for (const s of [-1, 1]) g.box(s * 0.905, 0.85, 0, 0.012, 0.22, 3.7, 'tb');
  g.paint(0xd32f2f, { gloss: 0.6 });
  for (const s of [-1, 1]) g.box(s * 0.906, 0.7, 0, 0.012, 0.07, 3.7, 'tb');
  if (!lod) {
    g.paint(0xffffff, { cell: cells.police });
    g.panel(0.915, 1.02, -0.5, 1.1, 0.27, Math.PI / 2); g.panel(-0.915, 1.02, -0.5, 1.1, 0.27, -Math.PI / 2);
    g.push(0, 1.215, 1.3, 0, -Math.PI / 2 + 0.08); g.panel(0, 0, 0, 1.2, 0.3, 0); g.pop();
  }
  g.paint(0x222222); g.box(0, 2.0, 0.1, 1.3, 0.06, 0.3, '');
  g.paint(0xff2020, { mode: M.SIREN_R }); g.box(0.36, 2.1, 0.1, 0.55, 0.15, 0.26, '');
  g.paint(0x2050ff, { mode: M.SIREN_B }); g.box(-0.36, 2.1, 0.1, 0.55, 0.15, 0.26, '');
  g.paint(0x1a1a1a); g.push(0, 1.0, -2.15, Math.PI / 2); g.wheel(0, 0, 0, 0.36, 0.2, 8); g.pop();
  g.paint(0x222222); g.box(0, 0.75, 2.12, 1.3, 0.06, 0.06, ''); for (const s of [-1, 1]) g.box(s * 0.5, 0.8, 2.12, 0.06, 0.6, 0.06, '');
  return w;
};

B.bus = (g, lod, v) => {
  const L = 10.5, hw = 1.27, zf = L / 2, zb = -L / 2;
  g.paint(0xffffff, TINT);
  g.ao = 0.3; g.aoBase = 0.4; g.aoH = 0.8;
  g.loft([{ z: zb, w: hw - 0.05, y0: 0.5, y1: 1.6, r: 0.1 }, { z: zb + 0.15, w: hw, y0: 0.42, y1: 1.6, r: 0.1 }, { z: zf - 0.15, w: hw, y0: 0.42, y1: 1.6, r: 0.1 }, { z: zf, w: hw - 0.08, y0: 0.5, y1: 1.55, r: 0.15 }], { seg: 1 });
  g.ao = 0;
  g.paint(0xf3ead2, { gloss: 0.5 });
  g.loft([{ z: zb, w: hw - 0.06, wt: hw - 0.2, y0: 2.55, y1: 3.05, r: 0.9 }, { z: zb + 0.2, w: hw, wt: hw - 0.12, y0: 2.55, y1: 3.2, r: 0.9 }, { z: zf - 0.3, w: hw, wt: hw - 0.12, y0: 2.55, y1: 3.2, r: 0.9 }, { z: zf, w: hw - 0.1, wt: hw - 0.25, y0: 2.55, y1: 3.0, r: 0.9 }], { seg: lod ? 1 : 2 });
  g.paint(0x1c2630, { ...GLASS, emit: 0.5, aux: 0.31 });
  g.box(0, 2.08, 0, hw * 2 - 0.08, 1.0, L - 0.12, 'tb');
  g.paint(0xf3ead2, { gloss: 0.5 });
  const nW = 8;
  for (let i = 0; i <= nW; i++) {
    if (lod && i % 2) continue;
    const z = zb + 0.15 + (i * (L - 0.3)) / nW;
    for (const s of [-1, 1]) g.box(s * (hw - 0.03), 2.08, z, 0.06, 1.0, i === 0 || i === nW ? 0.3 : 0.12, 'tb');
  }
  g.box(0, 2.08, zf - 0.05, 0.08, 1.0, 0.06, 'tb');
  g.paint(0xf3ead2); for (const s of [-1, 1]) g.box(s * (hw + 0.005), 1.45, 0, 0.012, 0.12, L - 0.4, 'tb');
  g.paint(0xffffff, { cell: cells.busDest[v % 4], emit: 0.6 });
  g.panel(0, 2.78, zf + 0.012, 1.7, 0.34, 0);
  if (!lod) {
    g.paint(0xffffff, { cell: cells.busSide });
    g.panel(hw + 0.012, 1.08, -0.5, 5, 0.6, Math.PI / 2); g.panel(-hw - 0.012, 1.08, -0.5, 5, 0.6, -Math.PI / 2);
    g.paint(0x151515); // open doors on the kerb side
    for (const z of [3.9, -3.9]) g.panel(hw + 0.014, 1.55, z, 1.0, 2.0, Math.PI / 2);
    g.paint(0xaaaaaa, CHROME);
    for (const s of [-1, 1]) for (const y of [1.85, 2.05]) g.box(s * (hw - 0.01), y, 0, 0.02, 0.025, L - 0.5, '');
    // passengers' heads and a conductor hanging out
    const cols = [0xe57373, 0x64b5f6, 0xfff176, 0x81c784, 0xba68c8, 0xffffff];
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1, z = zb + 0.8 + Math.floor(i / 2) * 1.28 + 0.3;
      g.paint(cols[(i + v) % 6]); g.panel(s * (hw - 0.035), 1.72, z, 0.42, 0.26, s * Math.PI / 2);
      g.paint(0x9a6440); g.panel(s * (hw - 0.035), 1.98, z, 0.2, 0.24, s * Math.PI / 2);
      g.paint(0x151010); g.panel(s * (hw - 0.03), 2.1, z, 0.22, 0.08, s * Math.PI / 2);
    }
    g.paint(0xffffff, { cell: cells.plateY }); g.panel(0, 0.75, zb - 0.012, 0.6, 0.17, Math.PI);
    g.paint(0x777777); g.box(0, 3.25, -1, 1.6, 0.12, 3);
  }
  g.paint(0x222222); g.box(0, 0.55, zf, hw * 2, 0.22, 0.14, ''); g.box(0, 0.55, zb, hw * 2, 0.22, 0.14, '');
  lights(g, 0.9, 0.95, zf, zb - 0.01, 0.36, 0.2);
  return wheelsFor(g, four(hw - 0.12, 3.0, -2.6), 0.52, 0.34, lod, 0xb0b0b0);
};

B.truck = (g, lod, v) => {
  const k = v % 4, hw = 1.25;
  // chassis
  g.paint(0x1e1e22); g.box(0, 0.85, -0.2, 1.6, 0.3, 8.0, '');
  // cab: rounded Tata-style nose
  g.paint(0xffffff, TINT);
  g.loft([
    { z: 2.0, w: hw, y0: 0.9, y1: 2.75, r: 0.25 }, { z: 3.3, w: hw, y0: 0.9, y1: 2.75, r: 0.3 },
    { z: 3.55, w: hw - 0.05, y0: 0.9, y1: 2.0, r: 0.3 }, { z: 4.15, w: hw - 0.2, wt: hw - 0.3, y0: 0.85, y1: 1.85, r: 0.6 },
    { z: 4.3, w: hw - 0.35, wt: hw - 0.45, y0: 0.95, y1: 1.65, r: 0.7 },
  ], { seg: lod ? 1 : 2 });
  g.paint(0x1c2630, GLASS);
  g.quad([-1.08, 2.02, 3.56], [1.08, 2.02, 3.56], [1.05, 2.62, 3.36], [-1.05, 2.62, 3.36]);
  for (const s of [-1, 1]) g.panel(s * (hw + 0.01), 2.25, 2.75, 0.9, 0.6, s * Math.PI / 2);
  // crown over the cab
  const trim = [0xffd000, 0x6a1b9a, 0xff4081, 0xffcc00][k];
  g.paint(trim, { gloss: 0.4 });
  g.box(0, 3.15, 2.75, 2.6, 0.8, 1.7, '');
  g.box(0, 3.6, 3.3, 2.7, 0.14, 0.9, '');
  g.paint(0xffffff, { cell: cells.truckTop[k] });
  g.panel(0, 3.15, 3.612, 2.5, 0.64, 0);
  // cargo body
  g.paint(0xffffff, TINT);
  g.box(0, 2.05, -1.2, 2.5, 2.1, 6.2, '');
  g.paint(0xffffff, { cell: cells.truckSide[k] });
  g.panel(1.262, 2.1, -1.2, 6.1, 1.75, Math.PI / 2); g.panel(-1.262, 2.1, -1.2, 6.1, 1.75, -Math.PI / 2);
  g.paint(0xffffff, { cell: cells.truckBack[k] });
  g.panel(0, 2.08, -4.312, 2.44, 2.04, Math.PI);
  // tarp load
  g.paint([0x2f6f4f, 0x34568b, 0x8a6d3b, 0x555b66][k], { gloss: 0.15 });
  g.loft([{ z: -4.2, w: 1.15, wt: 0.8, y0: 3.05, y1: 3.4, r: 0.9 }, { z: -3.6, w: 1.22, wt: 0.9, y0: 3.05, y1: 3.75, r: 0.9 }, { z: 1.2, w: 1.22, wt: 0.9, y0: 3.05, y1: 3.8, r: 0.9 }, { z: 1.8, w: 1.15, wt: 0.8, y0: 3.05, y1: 3.5, r: 0.9 }], { seg: lod ? 1 : 2 });
  g.paint(trim, { gloss: 0.4 });
  g.box(0, 0.85, 4.3, 2.5, 0.3, 0.2, '');
  g.box(0, 0.8, -4.3, 2.4, 0.16, 0.1, '');
  g.paint(0xcccccc, CHROME); g.box(0, 1.35, 4.31, 1.0, 0.5, 0.04, '');
  if (!lod) {
    g.paint(0x222222); for (let i = 0; i < 4; i++) g.box(0, 1.17 + i * 0.12, 4.335, 0.95, 0.04, 0.02, '');
    // tassels and mudflaps
    const tc = [0xff1744, 0xffea00, 0x00e676, 0x2979ff, 0xff9100];
    for (let i = 0; i < 12; i++) { g.paint(tc[i % 5]); g.box(-1.1 + i * 0.2, 0.6, 4.36, 0.06, 0.24, 0.03, 'tb'); g.box(-1.1 + i * 0.2, 2.68, 3.62, 0.08, 0.14, 0.03, 'tb'); }
    for (const s of [-1, 1]) {
      g.paint(0x111111); g.box(s * 0.95, 0.5, -3.6, 0.5, 0.6, 0.03, '');
      g.paint(0xffffff); g.box(s * 0.95, 0.45, -3.62, 0.3, 0.1, 0.01, '');
      g.paint(0x999999, CHROME); g.rod([s * 1.0, 0.75, 0.6], [s * 1.0, 0.75, 1.6], 0.25, 0.25, 8, true);
      g.paint(trim); g.box(s * 1.2, 0.8, -0.6, 0.05, 0.3, 2.0, '');
      g.paint(0x222222); g.rod([s * 1.25, 2.3, 3.3], [s * 1.5, 2.3, 3.4], 0.02, 0.02, 3); g.box(s * 1.5, 2.25, 3.4, 0.05, 0.35, 0.18, '');
    }
    for (let i = 0; i < 7; i++) { g.paint(tc[i % 5], { mode: M.GLOW, emit: 3 }); g.box(-1.2 + i * 0.4, 3.72, 3.72, 0.1, 0.1, 0.1, ''); g.box(-1.2 + i * 0.4, 0.95, -4.36, 0.1, 0.08, 0.06, ''); }
    g.paint(0x111111); g.rod([0.9, 0.7, 4.42], [0.95, 0.35, 4.45], 0.03, 0.06, 4); // nazar battu
  }
  lights(g, 0.85, 1.3, 4.28, -4.33, 0.3, 0.13, !lod);
  const w = wheelsFor(g, four(1.02, 3.1, -2.6), 0.55, 0.4, lod, 0xd84315);
  if (!lod) for (const s of [-1, 1]) g.wheel(s * 1.02, 0.55, -1.4, 0.55, 0.4, 10, 0xd84315);
  return w;
};

B.tempo = (g, lod, v) => {
  g.paint(0xffffff, TINT);
  g.loft([{ z: 0.5, w: 0.78, y0: 0.45, y1: 1.9, r: 0.2 }, { z: 1.5, w: 0.78, y0: 0.45, y1: 1.9, r: 0.3 }, { z: 1.85, w: 0.76, y0: 0.45, y1: 1.2, r: 0.3 }, { z: 1.95, w: 0.7, y0: 0.5, y1: 1.05, r: 0.4 }], { seg: lod ? 1 : 2 });
  g.paint(0x1c2630, GLASS);
  g.quad([-0.66, 1.22, 1.86], [0.66, 1.22, 1.86], [0.64, 1.8, 1.57], [-0.64, 1.8, 1.57]);
  for (const s of [-1, 1]) g.panel(s * 0.79, 1.5, 1.05, 0.7, 0.5, s * Math.PI / 2);
  g.paint(0xffffff, TINT); g.box(0, 0.85, -0.75, 1.6, 0.6, 2.4, '');
  g.paint(0x333333); g.box(0, 0.5, -0.6, 1.2, 0.2, 2.6, '');
  const load = v % 3;
  if (load === 0) { // sacks piled high
    for (let i = 0; i < (lod ? 3 : 9); i++) {
      g.paint(i % 2 ? 0xd8c8a0 : 0xc4b088);
      if (lod) g.box(0, 1.4 + i * 0.4, -0.75, 1.5 - i * 0.2, 0.4, 2.2);
      else g.rbox(((i % 3) - 1) * 0.5, 1.35 + Math.floor(i / 3) * 0.38, -0.75 + (i % 2) * 0.1, 0.52, 0.4, 2.1 - Math.floor(i / 3) * 0.4, 0.9, 1, 0.12);
    }
  } else if (load === 1) { // gas cylinders
    g.paint(0xc62828, { gloss: 0.5 });
    if (lod) g.box(0, 1.5, -0.75, 1.4, 0.8, 2.1);
    else for (let i = 0; i < 12; i++) g.lathe(((i % 3) - 1) * 0.46, 1.1, -1.6 + Math.floor(i / 3) * 0.55, [[0.2, 0], [0.2, 0.6], [0.1, 0.72], [0.1, 0.85], [0, 0.85]], 7);
  } else { // crates of produce
    const cs = [0x1e88e5, 0xfdd835, 0x43a047, 0xe53935];
    for (let i = 0; i < 6; i++) { g.paint(cs[(i + v) % 4]); g.box(((i % 2) - 0.5) * 0.75, 1.4 + (i > 3 ? 0.5 : 0), -1.4 + (Math.floor(i / 2) % 2) * 1.1 + (i > 3 ? 0.5 : 0), 0.7, 0.5, 1.0); }
    g.paint(0xff7043); g.ball(0, 2.2, -0.9, 0.5, 0.15, 0.4, 6, 3);
  }
  lights(g, 0.52, 0.85, 1.95, -1.96, 0.26, 0.14);
  if (!lod) { g.paint(0xffffff, { cell: cells.plateY }); g.panel(0, 0.75, -1.965, 0.44, 0.13, Math.PI); }
  return wheelsFor(g, four(0.66, 1.25, -1.2), 0.3, 0.2, lod);
};

B.tow = (g, lod) => {
  g.paint(0xffffff, TINT);
  g.loft([{ z: 0.9, w: 1.12, y0: 0.7, y1: 2.6, r: 0.2 }, { z: 2.3, w: 1.12, y0: 0.7, y1: 2.6, r: 0.3 }, { z: 2.6, w: 1.1, y0: 0.7, y1: 1.7, r: 0.3 }, { z: 3.2, w: 1.0, y0: 0.7, y1: 1.55, r: 0.4 }], { seg: lod ? 1 : 2 });
  g.paint(0x1c2630, GLASS);
  g.quad([-0.98, 1.75, 2.6], [0.98, 1.75, 2.6], [0.95, 2.48, 2.36], [-0.95, 2.48, 2.36]);
  for (const s of [-1, 1]) g.panel(s * 1.13, 2.1, 1.7, 1.0, 0.65, s * Math.PI / 2);
  g.paint(0xffffff, TINT); g.box(0, 1.15, -1.15, 2.3, 0.9, 4.0, '');
  g.paint(0xffffff, { cell: cells.towSide });
  g.panel(1.162, 1.15, -1.15, 3.6, 0.85, Math.PI / 2); g.panel(-1.162, 1.15, -1.15, 3.6, 0.85, -Math.PI / 2);
  g.paint(0xffc400, { gloss: 0.5 });
  g.rod([0, 1.6, 0.4], [0, 3.0, -2.6], 0.16, 0.12, 6, true);
  for (const s of [-1, 1]) g.rod([s * 0.8, 1.6, -0.6], [0, 2.6, -1.7], 0.08, 0.08, 4);
  g.box(0, 0.6, -3.4, 1.8, 0.15, 0.2, '');
  g.paint(0x222222); g.rod([0, 3.0, -2.6], [0, 1.9, -2.9], 0.03, 0.03, 3); g.box(0, 0.7, 3.22, 2.2, 0.3, 0.2, ''); g.box(0, 0.65, -1, 1.6, 0.3, 4.2, '');
  g.paint(0xffa000, { mode: M.GLOW, emit: 4 }); g.box(0, 2.7, 1.6, 1.4, 0.18, 0.3, '');
  lights(g, 0.75, 1.2, 3.2, -3.16, 0.34, 0.2);
  return wheelsFor(g, four(0.98, 2.2, -1.9), 0.5, 0.36, lod);
};

B.cart = (g, lod, v) => {
  g.paint(0x8a5a32); g.box(0, 0.85, 0.2, 1.25, 0.08, 1.9, '');
  for (const s of [-1, 1]) g.rod([s * 0.5, 0.85, -0.7], [s * 0.4, 0.95, -1.3], 0.03, 0.03, 4);
  const fruit = [[0xffb300, 0xff8f00], [0x7cb342, 0x33691e], [0xe53935, 0xff7043], [0xfdd835, 0xc0ca33]][v % 4];
  if (lod) { g.paint(fruit[0]); g.box(0, 1.02, 0.2, 1.1, 0.28, 1.7); }
  else for (let i = 0; i < 28; i++) {
    const x = ((i % 4) - 1.5) * 0.28, z = -0.55 + Math.floor(i / 4) * 0.25;
    g.paint(fruit[(i >> 2) % 2], { gloss: 0.4 }); g.ball(x, 1.0 + (Math.abs(x) < 0.2 ? 0.12 : 0), z, 0.15, 0.14, 0.15, 5, 3);
  }
  // the vendor, walking behind
  g.part = 9;
  g.paint(0xffffff, { mode: M.TINT2 }); g.lathe(0, 0.85, -1.55, [[0.16, 0], [0.17, 0.3], [0.2, 0.55], [0.07, 0.66]], 7, { sz: 0.7 });
  g.paint(0xffffff, { mode: M.SKIN }); g.ball(0, 1.65, -1.5, 0.11, 0.13, 0.12, 7, 4);
  for (const s of [-1, 1]) g.rod([s * 0.2, 1.4, -1.55], [s * 0.4, 0.97, -1.28], 0.045, 0.04, 4);
  g.paint(0xe53935); g.ball(0, 1.74, -1.52, 0.13, 0.08, 0.13, 6, 3);
  g.paint(0xe8e0d0); for (const s of [-1, 1]) g.rod([s * 0.1, 0.9, -1.55], [s * 0.1, 0.02, -1.55 + s * 0.15], 0.08, 0.06, 5);
  g.part = 0;
  return wheelsFor(g, [[0.68, 0.3], [-0.68, 0.3]], 0.4, 0.06, lod, 0x6d4c41);
};

export const VARIANTS = { auto: 4, scooter: 4, bike: 4, bus: 4, truck: 4, tempo: 3, cart: 4 };

export function vehicleBuilder(key, variant = 0, lod = 0) {
  const g = new Geo(4096);
  g.part = 0;
  g.wheels = B[key](g, lod, variant);
  return g;
}
export function vehicleGeo(key, variant = 0, lod = 0) {
  const g = vehicleBuilder(key, variant, lod), wheels = g.wheels;
  while (wheels.length < 4) wheels.push([0, 0, 0, 0]);
  return { geo: g.build(true), wheels, tris: g.ni / 3 };
}

// ---------------------------------------------------------------- people
// Tints: A = top, B = legs/lower, C = accent, D = skin.
export const LOOKS = ['shirt', 'kurta', 'saree', 'salwar', 'hero', 'cop', 'goon', 'brute', 'aunty'];

export function personGeo(look, lod = 0) {
  const g = new Geo(2048);
  const seg = lod ? 5 : 8, bs = lod ? 5 : 9, br = lod ? 3 : 6;
  const A = { mode: M.TINT }, Bc = { mode: M.TINT2 }, C = { mode: M.TINT3 }, SK = { mode: M.SKIN };
  const part = (n, col, o) => { g.part = n; g.paint(col, o); };
  const wide = look === 'brute' ? 1.35 : look === 'aunty' ? 1.15 : 1;
  const fem = look === 'saree' || look === 'salwar' || look === 'aunty';
  const longSleeve = look === 'kurta' || look === 'goon' || look === 'hero';
  const hair = look === 'aunty' ? 0x8a8580 : 0x17110e;

  // torso
  part(1, 0xffffff, A);
  const sh = fem ? 0.175 : 0.205;
  const torso = [[0.15 * wide, 0.9], [0.155 * wide, 1.05], [(fem ? 0.165 : 0.185) * wide, 1.28], [sh * wide, 1.41], [0.13 * wide, 1.48], [0.06, 1.51]];
  g.lathe(0, 0, 0, torso, seg, { sz: 0.66 });
  // cloth that hugs the torso between two height functions of the angle around it
  const wrapCloth = (lo, hi, a0 = 0, a1 = Math.PI * 2, lift = 0.012, n = lod ? 6 : 12) => {
    const rad = (y) => { for (let i = 1; i < torso.length; i++) if (y <= torso[i][1]) { const [r0, y0] = torso[i - 1], [r1, y1] = torso[i]; return r0 + (r1 - r0) * Math.max(0, (y - y0) / (y1 - y0)); } return 0.06; };
    const base = g.n, rows = 4;
    for (let j = 0; j <= n; j++) {
      const a = a0 + ((a1 - a0) * j) / n, c = Math.cos(a), s = Math.sin(a), y0 = lo(c, s), y1 = Math.max(y0, hi(c, s));
      for (let i = 0; i <= rows; i++) { const y = y0 + ((y1 - y0) * i) / rows, r = rad(y) + lift; g.vert(c * r, y, s * r * 0.66 + s * lift * 0.5, c, 0.1, s); }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < rows; i++) { const a = base + j * (rows + 1) + i, b = a + rows + 1; g.tri(a, a + 1, b + 1); g.tri(a, b + 1, b); }
  };
  if (look === 'saree' || look === 'aunty') {
    part(1, 0xffffff, C); // pallu across the chest and down the back
    wrapCloth(() => 0.9, (c) => 1.2 + c * 0.27);
    g.quad([0.0, 0.62, -0.17], [0.2 * wide, 0.66, -0.15], [0.17 * wide, 1.45, -0.1], [0.04, 1.47, -0.1]);
    part(1, 0xffc94a, { gloss: 0.5 }); wrapCloth((c) => 1.17 + c * 0.27, (c) => 1.21 + c * 0.27, 0, Math.PI * 2, 0.018);
  }
  if (look === 'salwar') { part(1, 0xffffff, C); wrapCloth((c) => 1.24 + Math.abs(c) * 0.14, (c) => 1.34 + Math.abs(c) * 0.12, 0.1, Math.PI - 0.1, 0.014, 8); for (const s of [-1, 1]) g.quad([s * 0.06, 0.8, -0.17], [s * 0.17, 0.82, -0.15], [s * 0.16, 1.46, -0.08], [s * 0.07, 1.47, -0.09]); }
  if (look === 'hero') {
    part(1, 0xffffff, C); // open jacket over a tee, with a scarf
    wrapCloth(() => 0.96, () => 1.47, Math.PI / 2 - 0.38, Math.PI / 2 + 0.38, 0.01, 3);
    part(1, 0xffb300); g.lathe(0, 0, 0, [[0.12, 1.44], [0.13, 1.5], [0.08, 1.54]], seg, { sz: 0.9 });
    g.box(0.09, 1.25, -0.15, 0.1, 0.45, 0.03, '');
    part(1, 0x3e2723); g.lathe(0, 0, 0, [[0.158, 0.9], [0.16, 0.97]], seg, { sz: 0.68 });
  }
  if (look === 'cop') {
    part(1, 0x4e342e); g.lathe(0, 0, 0, [[0.162, 0.93], [0.162, 1.0]], seg, { sz: 0.7 });
    wrapCloth((c) => 1.2 - c * 0.2, (c) => 1.25 - c * 0.2);
  }
  if (look === 'goon' || look === 'brute') {
    part(1, 0xffc400); wrapCloth(() => 1.2, () => 1.3, 0, Math.PI * 2, 0.012);
    if (look === 'brute') { part(1, 0xffd54f, CHROME); g.lathe(0, 0, 0.02, [[0.15, 1.36], [0.16, 1.39]], 8, { sz: 1.05 }); }
  }
  // lower garment
  if (look === 'saree' || look === 'aunty') {
    part(12, 0xffffff, C);
    g.lathe(0, 0, 0, [[0.25 * wide, 0.06], [0.21 * wide, 0.5], [0.165 * wide, 0.95]], seg, { sz: 0.85 });
    part(12, 0xffc94a, { gloss: 0.5 }); g.lathe(0, 0, 0, [[0.255 * wide, 0.06], [0.25 * wide, 0.14]], seg, { sz: 0.86 });
  } else if (look === 'kurta' || look === 'salwar') {
    part(12, 0xffffff, A);
    g.lathe(0, 0, 0, [[0.21, look === 'kurta' ? 0.55 : 0.5], [0.16, 0.95]], seg, { sz: 0.75 });
  } else {
    part(1, 0xffffff, Bc); g.lathe(0, 0, 0, [[0.15 * wide, 0.82], [0.158 * wide, 0.93]], seg, { sz: 0.68 });
  }
  // head
  part(2, 0xffffff, SK);
  g.cyl(0, 1.48, 0, 0.05, 0.05, 0.1, 5, false);
  g.ball(0, 1.66, 0.01, 0.105, 0.13, 0.118, bs, br);
  if (!lod) {
    g.ball(0, 1.65, 0.125, 0.02, 0.03, 0.025, 4, 3);
    for (const s of [-1, 1]) {
      g.ball(s * 0.105, 1.66, 0, 0.02, 0.03, 0.02, 4, 3);
      part(2, 0x120c0a); g.box(s * 0.04, 1.685, 0.118, 0.026, 0.022, 0.02, '');
      g.box(s * 0.042, 1.715, 0.116, 0.04, 0.012, 0.02, '');
      part(2, 0xffffff, SK);
    }
    if (look === 'goon' || look === 'cop' || look === 'brute') { part(2, 0x120c0a); g.box(0, 1.615, 0.122, 0.09, 0.022, 0.025, ''); }
    else { part(2, 0x6a2a20); g.box(0, 1.605, 0.113, 0.045, 0.012, 0.02, ''); }
  }
  if (look === 'cop') {
    part(2, 0xffffff, A); g.lathe(0, 1.72, 0, [[0.115, 0], [0.15, 0.07], [0.14, 0.1], [0, 0.11]], seg);
    part(2, 0xc62828); g.cyl(0, 1.72, 0, 0.12, 0.125, 0.035, seg, false);
    part(2, 0x111111); g.box(0, 1.725, 0.14, 0.18, 0.02, 0.1, '');
  } else {
    part(2, hair, { gloss: 0.3 });
    g.ball(0, 1.715, -0.012, 0.116, 0.105, 0.126, bs, lod ? 3 : 5);
    if (look === 'hero') { g.ball(0.02, 1.79, 0.05, 0.1, 0.06, 0.09, 7, 4); }
    if (fem) {
      g.ball(0, 1.66, -0.14, 0.065, 0.065, 0.06, 6, 4);
      if (look === 'salwar') g.rod([0, 1.66, -0.12], [0, 1.2, -0.17], 0.035, 0.02, 5);
      if (!lod && look === 'saree') { part(2, 0xffffff); g.push(0, 1.66, -0.115, 0, Math.PI / 2); g.cyl(0, 0, 0, 0.075, 0.075, 0.025, 8, false); g.pop(); }
    }
    if (look === 'goon' && !lod) { part(2, 0x050505, { gloss: 1 }); g.box(0, 1.685, 0.125, 0.17, 0.04, 0.03, ''); }
  }
  // arms
  for (const s of [1, -1]) {
    const up = s > 0 ? 3 : 4, lo = s > 0 ? 5 : 6, th = s > 0 ? 7 : 8, sn = s > 0 ? 9 : 10;
    const x = 0.21 * s, ox = wide > 1.2 ? s * 0.07 : 0;
    const ar = wide > 1.2 ? 1.4 : 1;
    part(up, 0xffffff, A);
    g.ball(x + ox, 1.41, 0, 0.068 * ar, 0.068 * ar, 0.068 * ar, 6, 4);
    if (longSleeve || look === 'salwar') g.rod([x + ox, 1.42, 0], [s * 0.23 + ox, 1.14, 0], 0.06 * ar, 0.05 * ar, 6);
    else {
      g.rod([x + ox, 1.42, 0], [s * 0.222 + ox, 1.27, 0], 0.064 * ar, 0.058 * ar, 6);
      part(up, 0xffffff, SK); g.rod([s * 0.222 + ox, 1.28, 0], [s * 0.23 + ox, 1.14, 0], 0.046 * ar, 0.042 * ar, 6);
    }
    if (look === 'kurta' || look === 'goon') part(lo, 0xffffff, A); else part(lo, 0xffffff, SK);
    g.rod([s * 0.23 + ox, 1.15, 0], [s * 0.235 + ox, 0.9, 0], 0.045 * ar, 0.036 * ar, 6);
    part(lo, 0xffffff, SK); g.ball(s * 0.235 + ox, 0.86, 0, 0.042 * ar, 0.055, 0.045, 5, 3);
    // legs
    const lx = s * 0.1 * (wide > 1.2 ? 1.3 : 1);
    const hidden = look === 'saree' || look === 'aunty';
    if (!hidden) {
      part(th, 0xffffff, Bc); g.rod([lx, 0.93, 0], [lx, 0.5, 0], 0.088 * ar, 0.068 * ar, 6);
      part(sn, 0xffffff, Bc); g.rod([lx, 0.52, 0], [lx, 0.08, 0], (look === 'salwar' ? 0.08 : 0.066) * ar, 0.052, 6);
    }
    part(sn, look === 'hero' ? 0xf5f5f5 : 0x2a1c14);
    if (lod) g.box(lx, 0.045, 0.04, 0.1, 0.09, 0.25, ''); else g.rbox(lx, 0.05, 0.04, 0.11, 0.1, 0.26, 0.7, 1, 0.03);
  }
  // held item in the right hand, pointing forward from the fist
  const hx = -0.235 - (wide > 1.2 ? 0.07 : 0);
  if (look === 'hero' || look === 'shirt' || look === 'kurta') {
    part(11, 0x222222); g.rod([hx, 0.86, -0.08], [hx, 0.86, 0.18], 0.02, 0.02, 5);
    part(11, 0xe8c88a, { gloss: 0.3 }); g.box(hx, 0.86, 0.5, 0.045, 0.12, 0.66, '');
    if (!lod) { part(11, 0xd32f2f); g.box(hx, 0.86, 0.42, 0.05, 0.125, 0.12, 'tb'); }
  } else if (look === 'goon' || look === 'brute') {
    part(11, 0xffc400, { gloss: 0.5 }); // oversized wheel clamp
    g.rod([hx, 0.86, -0.05], [hx, 0.86, 0.6], 0.03, 0.03, 5);
    g.box(hx, 0.86, 0.68, 0.08, 0.34, 0.1, ''); g.box(hx, 1.02, 0.78, 0.08, 0.07, 0.26, ''); g.box(hx, 0.7, 0.78, 0.08, 0.07, 0.26, '');
  } else if (look === 'cop') {
    part(11, 0x8d6e63); g.rod([hx, 0.86, -0.1], [hx, 0.86, 0.75], 0.02, 0.018, 5);
  } else {
    part(11, 0xd84315); g.rbox(hx - 0.03, 0.68, 0, 0.1, 0.28, 0.28, 0.5, 1, 0.03); // shopping bag
  }
  g.part = 0;
  return g.build(true);
}

// ---------------------------------------------------------------- cow (a zebu, with hump and dewlap)
export function cowGeo(lod = 0) {
  const g = new Geo(2048);
  const seg = lod ? 1 : 3, A = { mode: M.TINT, gloss: 0.1 };
  g.part = 1; g.paint(0xffffff, A);
  g.ao = 0.3; g.aoBase = 0.7; g.aoH = 0.6;
  g.loft([
    { z: -0.95, w: 0.16, y0: 1.0, y1: 1.36, r: 1 }, { z: -0.82, w: 0.3, y0: 0.86, y1: 1.46, r: 1 },
    { z: -0.4, w: 0.36, y0: 0.78, y1: 1.44, r: 1 }, { z: 0.1, w: 0.38, y0: 0.76, y1: 1.45, r: 1 },
    { z: 0.5, w: 0.32, y0: 0.82, y1: 1.5, r: 1 }, { z: 0.75, w: 0.22, y0: 0.95, y1: 1.48, r: 1 },
    { z: 1.0, w: 0.13, y0: 1.2, y1: 1.5, r: 1 },
  ], { seg });
  g.ao = 0;
  g.ball(0, 1.47, 0.42, 0.2, 0.17, 0.26, lod ? 5 : 10, lod ? 3 : 6); // hump
  if (!lod) {
    g.ball(0, 0.92, 0.78, 0.05, 0.2, 0.22, 6, 4); // dewlap
    g.paint(0xffffff, { mode: M.TINT2 }); g.ball(0.2, 1.13, -0.3, 0.185, 0.22, 0.3, 10, 7); g.ball(-0.21, 1.15, 0.12, 0.185, 0.2, 0.26, 10, 7);
    g.paint(0xffffff, { cell: cells.marigold });
    g.push(0, 1.2, 0.86, 0, Math.PI / 2 - 0.3); g.lathe(0, 0, 0, [[0.2, -0.05], [0.25, 0], [0.2, 0.05]], 10, { sx: 0.85, sz: 1.25 }); g.pop();
    g.paint(0xffc107, CHROME); g.ball(0, 0.86, 0.98, 0.06, 0.07, 0.06, 6, 4);
  }
  g.part = 2; g.paint(0xffffff, A);
  g.push(0, 1.38, 1.04, 0, 0.85);
  g.loft([{ z: -0.18, w: 0.1, y0: -0.1, y1: 0.1, r: 1 }, { z: -0.1, w: 0.15, y0: -0.14, y1: 0.14, r: 1 }, { z: 0.08, w: 0.16, y0: -0.15, y1: 0.14, r: 1 }, { z: 0.4, w: 0.11, y0: -0.1, y1: 0.1, r: 1 }], { seg: lod ? 1 : 3 });
  g.paint(0x5a4640, { gloss: 0.4 }); g.ball(0, 0, 0.42, 0.115, 0.105, 0.08, 8, 5);
  for (const s of [-1, 1]) {
    g.paint(0x111111, { gloss: 1 }); g.ball(s * 0.14, 0.05, 0.1, 0.025, 0.03, 0.035, 5, 3);
    g.paint(0xffffff, A); g.push(s * 0.2, 0.02, -0.06, 0, 0, s * -0.5); g.ball(s * 0.08, 0, 0, 0.14, 0.035, 0.07, 6, 3); g.pop();
    g.paint(0xd8ccb0); g.rod([s * 0.09, 0.08, -0.1], [s * 0.2, 0.14, -0.26], 0.045, 0.032, 6);
    g.paint(0xffffff, { mode: M.TINT3, gloss: 0.5 }); g.rod([s * 0.2, 0.14, -0.26], [s * 0.22, 0.26, -0.36], 0.032, 0.008, 6);
  }
  g.pop();
  const legs = [[3, -1, 0.55], [4, 1, 0.55], [5, -1, -0.6], [6, 1, -0.6]];
  for (const [n, s, z] of legs) {
    g.part = n; g.paint(0xffffff, A);
    g.rod([s * 0.19, 1.05, z], [s * 0.19, 0.48, z + 0.02], 0.13, 0.075, 7); g.ball(s * 0.19, 0.49, z + 0.02, 0.075, 0.08, 0.075, 6, 4);
    g.rod([s * 0.19, 0.5, z + 0.02], [s * 0.19, 0.08, z], 0.065, 0.05, 6);
    g.paint(0x2b2320); g.cyl(s * 0.19, 0, z + 0.01, 0.07, 0.055, 0.1, 6);
  }
  g.part = 7; g.paint(0xffffff, A); g.rod([0, 1.36, -0.9], [0, 0.6, -1.02], 0.035, 0.025, 4);
  g.paint(0x2b2320); g.ball(0, 0.52, -1.03, 0.05, 0.12, 0.05, 5, 3);
  g.part = 0;
  return g.build(true);
}
