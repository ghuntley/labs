// An arched iron scaffold in amber light before a pair of tall wrought doors.
import { smooth } from '../../core/util.js';
import { PI, TAU, H, arc, circle, lerp } from '../act3/geo.js';
import { glow } from '../act3/kit.js';
import { PROF, girder, truss, railing, pipe, valve, grate, pendant, holed, windowAt, cable, crate, barrel } from '../act3/parts.js';
import { L, doorsOpen } from './reel.js';
import { T } from './tuning.js';
import { Vapour, glows, lit, backdrop } from './kit.js';
import { puppet } from './doctor.js';
import { smallWatch } from './watch.js';

const AMBER = 0xffb050;
export const look = ['alley', {
  sky: 'none', fog: 0.025, fogH: 0.05, fogCol: [0.016, 0.015, 0.008], fogMax: 0.9, sun: [60, 200], sunCol: [0.6, 0.75, 0.7], sunI: 0.12,
  amb: [0.035, 0.036, 0.024], gnd: [0.025, 0.022, 0.012], envI: 0.1, haze: 0.5, vol: 0.6, wet: 0.4, exp: 1.25, bloom: 0.18,
  lampCast: 0.6, lampCol: [1, 0.82, 0.4], rim: [0.12, 0.11, 0.07], fill: [0.06, 0.055, 0.04], mid: [1.06, 1.08, 0.8], shadow: [0.95, 1.08, 0.95], olive: 0.8, vig: 1,
}];
export const looks = {
  doors: ['underworld', {
    sky: 'none', fog: 0.035, fogH: 0.03, fogCol: [0.004, 0.016, 0.017], fogMax: 0.92, sunI: 0, amb: [0.03, 0.08, 0.085], gnd: [0.015, 0.04, 0.04], envI: 0.2,
    haze: 0.8, vol: 1, wet: 0.5, exp: 1.4, lampCast: 0.55, lampCol: [0.75, 0.95, 0.8], coolCast: 0.8, rim: [0.06, 0.16, 0.16], fill: [0.03, 0.06, 0.06],
  }],
};

const IRON = 'gilt6', TEAL = 'teal6', WALL = 'slab#5a4e38';
const DZ = L.doorZ, DW = L.doorW, DH = L.doorH;

// A flat bar bent along a path in XY.
function bar(g, pts, w, t, z = 0) {
  const A = [], B = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    A.push([p[0] - dy / l * w / 2, p[1] + dx / l * w / 2]); B.push([p[0] + dy / l * w / 2, p[1] - dx / l * w / 2]);
  });
  g.ext([...A, ...B.reverse()], z - t / 2, z + t / 2, { crease: 0.8 });
}
const rivets = (g, pts, z, r = 0.014) => { if (g.hi) for (const [x, y] of pts) g.ball(x, y, z, r, { seg: 6, sz: 0.6 }); };

// Fluted cast column.
function column(g, x, z, h, r = 0.11) {
  g.lathe([[r * 1.7, 0], [r * 1.7, 0.12], [r * 1.3, 0.2], [r * 1.3, 0.5], [r * 1.5, 0.55], [r, 0.65]], x, 0, z, { seg: 12 });
  g.lathe([[r, 0.65], [r * 0.9, h - 0.4]], x, 0, z, g.min ? { seg: 8 } : { flute: 10, fd: 0.1 });
  for (let y = 1.6; y < h - 0.6; y += 1.8) g.lathe([[r, y], [r * 1.3, y + 0.03], [r * 1.3, y + 0.09], [r, y + 0.12]], x, 0, z, { seg: 12 });
  g.lathe([[r * 0.9, h - 0.4], [r * 1.3, h - 0.35], [r * 1.2, h - 0.25], [r * 1.8, h - 0.08], [r * 1.8, h], [0, h]], x, 0, z, { seg: 12 });
  g.shade(x, 0, z, 0.3, 0.3, 0.6, 0.3);
}

// Nested arches springing from the floor, tied with spokes.
function arches(g, z, R, n = 3, gap = 0.32, rise = 0.6) {
  const seg = g.n(28, 12);
  for (let i = 0; i < n; i++) {
    const r = R - i * gap, pts = [[r, 0], ...arc(0, rise, r, 0, PI, seg), [-r, 0]];
    bar(g, pts, i ? 0.07 : 0.13, i ? 0.025 : 0.05, z);
    if (!i && g.hi) { bar(g, pts, 0.03, 0.14, z); rivets(g, arc(0, rise, r + 0.04, 0.05, PI - 0.05, 40), z + 0.03); }
  }
  const spokes = g.lo ? 7 : 13;
  for (let i = 0; i <= spokes; i++) { const a = i / spokes * PI, c = Math.cos(a), s = Math.sin(a), r1 = R - (n - 1) * gap; g.beam([c * r1, rise + s * r1, z], [c * R, rise + s * R, z], 0.035, 0.035, { bev: 0, up: [0, 0, 1] }); }
}

// One leaf of the doors, hinged at x = 0 and reaching to x = w.
function leaf(g, w, h) {
  g.m(TEAL);
  const t = 0.09, st = 0.1;
  g.box(0, 0.03, -t / 2, st, h, t / 2); g.box(w - st, 0.03, -t / 2, w, h, t / 2);
  for (const y of [0.03, 1.15, h - st]) g.box(st, y, -t / 2, w - st, y + st, t / 2, { skip: 'lr' });
  const x0 = st, x1 = w - st, cx = w / 2, iw = x1 - x0;
  // cross bracing below
  const nb = 2;
  for (let i = 0; i < nb; i++) {
    const a = x0 + iw * i / nb, b = a + iw / nb;
    g.beam([a, 0.13, 0], [b, 1.15, 0], 0.04, 0.03, { bev: 0, up: [0, 0, 1] }); g.beam([b, 0.13, 0], [a, 1.15, 0], 0.04, 0.03, { bev: 0, up: [0, 0, 1] });
    if (i) g.box(a - 0.025, 0.13, -0.03, a + 0.025, 1.15, 0.03, { bev: 0 });
    if (!g.min) g.tube([...circle(0.09, 12, (a + b) / 2, 0.64)].map(([x, y]) => [x, y, 0]), 0.015, { closed: true, seg: 5 });
  }
  // nested round heads
  const spring = 2.3;
  for (let i = 0; i < 3; i++) { const r = iw / 2 - 0.06 - i * 0.17; bar(g, [[cx + r, 1.25], ...arc(cx, spring, r, 0, PI, g.n(18, 8)), [cx - r, 1.25]], 0.045, 0.04); }
  // uprights and long diagonals above
  for (let i = 1; i < 6; i++) { const x = x0 + iw * i / 6, dx = x - cx, r = iw / 2 - 0.06, y = spring + Math.sqrt(Math.max(0, r * r - dx * dx)); g.box(x - 0.015, y, -0.015, x + 0.015, h - st, 0.015, { bev: 0, skip: 'td' }); }
  g.beam([x0, spring + 0.5, 0.03], [x1, h - st, 0.03], 0.05, 0.025, { bev: 0, up: [0, 0, 1] });
  g.beam([x1, spring + 0.5, -0.03], [x0, h - st, -0.03], 0.05, 0.025, { bev: 0, up: [0, 0, 1] });
  g.box(x0, spring + 0.62, -0.03, x1, spring + 0.68, 0.03, { bev: 0 });
  if (!g.min) {
    // scrolls in the spandrels and a spiral boss
    for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 24, a = u * TAU * 1.6, r = 0.13 * (1 - u * 0.85); pts.push([cx + s * (iw / 2 - 0.14) + s * Math.cos(a) * r, spring + 0.46 + Math.sin(a) * r, 0]); } g.tube(pts, 0.012, { seg: 4 }); }
    for (const y of [0.5, 2.2, h - 0.6]) g.cyl(0, y, 0, 0.05, 0.25, { seg: 8 });
    rivets(g, Array.from({ length: 14 }, (_, i) => [st / 2, 0.3 + i * 0.3]), t / 2 + 0.005, 0.016);
  }
  // brass studs and the pull
  g.m('metal#b08a40');
  for (const [x, y] of [[cx, spring], [cx, (spring + 0.6 + h) / 2 - 0.05], [x0 + 0.12, h - 0.5], [x1 - 0.12, 1.4]]) g.at(x, y, 0, { rx: H }, () => g.cyl(0, -0.05, 0, 0.06, 0.1, { seg: 12 }));
  g.rod([w - 0.2, 0.95, 0.1], [w - 0.2, 1.5, 0.1], 0.02, { seg: 8 }); for (const y of [1, 1.45]) g.rod([w - 0.2, y, 0], [w - 0.2, y, 0.1], 0.015);
  for (let i = 0; i < 4; i++) g.box(w - 0.075, 1.7 + i * 0.16, 0.045, w - 0.025, 1.8 + i * 0.16, 0.06, { bev: 0 });
}

export function build(P) {
  const { D, r } = P, g = P.geo();
  D.def(IRON, 'painted', { rough: 0.45, wear: 1.4, grime: 1.3, seam: false, metal: 0.3 }, 0x6e5a30);
  D.def(TEAL, 'painted', { rough: 0.4, wear: 1.3, grime: 1.1, seam: false, metal: 0.4 }, 0x2c4a4c);
  D.def('deck6', 'concrete', { grime: 1.2, seam: [1.5, 2, 0.01], pool: 0.6, rough: 0.6 }, 0x34322e);
  backdrop(P, [0.022, 0.02, 0.01], [0.01, 0.014, 0.014]);

  // ---- floor
  g.m('deck6'); g.floor(-8, DZ - 0.2, 8, 12, 0);
  g.m('slab#3a3630'); g.floor(-30, -40, 30, 30, -0.02);

  // ---- the scaffold
  g.m(IRON);
  arches(g, -1.3, 2.5, 3, 0.3, 0.5);
  arches(g, -2.9, 2.9, 2, 0.35, 0.9);
  // purlins tying the two frames
  for (let i = 1; i < 8; i++) { const a = i / 8 * PI; g.beam([Math.cos(a) * 2.5, 0.5 + Math.sin(a) * 2.5, -1.3], [Math.cos(a) * 2.9, 0.9 + Math.sin(a) * 2.9, -2.9], 0.06, 0.08, { bev: 0 }); }
  for (const s of [-1, 1]) {
    column(g, s * 1.75, 1.5, 6.5, 0.12);
    column(g, s * 3.3, -1.3, 7.5, 0.13); column(g, s * 3.3, -2.9, 7.5, 0.13); column(g, s * 3.6, 4.5, 7.5, 0.14);
    girder(g, [s * 3.3, 4.2, 8], [s * 3.3, 4.2, DZ], 0.25, 0.4);
    girder(g, [s * 3.3, 7.5, 8], [s * 3.3, 7.5, DZ], 0.25, 0.4);
    girder(g, [s * 1.75, 6.5, 8], [s * 1.75, 6.5, -1.3], 0.2, 0.3);
    // bracing in the side bays
    for (const [z0, z1] of [[-2.9, -1.3], [-1.3, 1.5], [1.5, 4.5]]) { g.beam([s * 3.3, 0.2, z0], [s * 3.3, 4.1, z1], 0.08, 0.03, { bev: 0, up: [1, 0, 0] }); g.beam([s * 3.3, 4.1, z0], [s * 3.3, 0.2, z1], 0.08, 0.03, { bev: 0, up: [1, 0, 0] }); }
    // knee braces
    g.tube(arc(s * 1.75 - s * 1.1, 5.3, 1.1, s > 0 ? 0 : PI, H, 8).map(([x, y]) => [x, y, 1.5]), 0.04, { seg: 6 });
    // railing either side of the way through
    railing(g, [[s * 1.1, 0, -1.3], [s * 3.3, 0, -1.3]], { h: 1.05, gap: 0.5, mid: true, t: 0.03 });
    railing(g, [[s * 3.3, 0, -1.3], [s * 3.3, 0, 4.5]], { h: 1.05, gap: 0.6, mid: true, t: 0.03 });
  }
  girder(g, [-3.4, 4.2, -1.3], [3.4, 4.2, -1.3], 0.25, 0.4); girder(g, [-3.4, 4.2, -2.9], [3.4, 4.2, -2.9], 0.25, 0.4);
  girder(g, [-1.9, 6.5, 1.5], [1.9, 6.5, 1.5], 0.2, 0.3);
  for (const s of [-1, 1]) { g.beam([s * 2.5, 0.5, -1.3], [s * 3.3, 4.1, -1.3], 0.1, 0.04, { bev: 0, up: [0, 0, 1] }); g.beam([s * 1.2, 2.7, -1.3], [s * 1.2, 4.1, -1.3], 0.08, 0.08, { bev: 0 }); }
  // the upper work the camera comes down through
  truss(g, [-3.4, 7.5, 3.2], [3.4, 7.5, 3.2], [-3.4, 6.6, 3.2], [3.4, 6.6, 3.2], 6, 0.1);
  g.beam([-3.3, 7.4, 4.6], [-0.6, 3.6, 4.6], 0.16, 0.06, { bev: 0, up: [0, 0, 1] });
  g.beam([3.3, 7.4, 4.2], [1.3, 3.4, 4.2], 0.16, 0.06, { bev: 0, up: [0, 0, 1] });
  g.beam([-3.3, 4.2, 0.2], [3.3, 4.2, 0.2], 0.12, 0.2, { bev: 0 });
  if (!D.min) { grate(g, -3.3, -2.9, 3.3, -1.3, 4.45, { gap: 0.15 }); railing(g, [[-3.3, 4.45, -1.3], [3.3, 4.45, -1.3]], { h: 1, gap: 0.8, mid: true }); }
  // a stair climbing on the right
  for (let i = 0; i < 14; i++) g.cb(4.3, 0.3 + i * 0.3, 3 - i * 0.3, 1.1, 0.04, 0.3, { bev: 0 });
  for (const x of [3.75, 4.85]) { g.beam([x, 0, 3.3], [x, 4.4, -1.1], 0.05, 0.25, { bev: 0 }); g.beam([x, 1, 3.3], [x, 5.4, -1.1], 0.04, 0.04, { bev: 0 }); }

  // ---- steam main on the left
  g.m('paint#4a4438');
  pipe(g, [[-1.5, 0, -1.9], [-1.5, 0.55, -1.9], [-1.5, 0.7, -1.9]], 0.07);
  g.lathe([[0.07, 0.6], [0.12, 0.68], [0.12, 0.74], [0.09, 0.74]], -1.5, 0, -1.9, { seg: 12 });
  pipe(g, [[-6, 0.3, -2.2], [-2.2, 0.3, -2.2], [-2.2, 0.3, -3.6], [-2.2, 9, -3.6]], 0.12);
  pipe(g, [[-2.6, 0, -3.7], [-2.6, 9, -3.7]], 0.07); pipe(g, [[2.7, 0, -3.7], [2.7, 6, -3.7], [8, 6, -3.7]], 0.1);
  pipe(g, [[-1.5, 0.3, -1.9], [-2.2, 0.3, -2.2]], 0.06, { flange: false });
  valve(g, -2.2, 1.4, -3.5, 0.16); valve(g, 2.7, 1.2, -3.6, 0.13);
  g.m('paint#151515'); cable(g, [-3.3, 4, 1], [3.3, 4.1, -1], 0.8, 0.015); cable(g, [-1.75, 6.3, 1.5], [1.75, 6.3, 1.5], 0.5, 0.012); cable(g, [1.75, 5, 1.5], [3.3, 4.2, -1.3], 0.4);
  if (!D.min) { crate(g, -4.4, 0, 0.5, 0.9, 0.8, 0.8, 0.3, 'paint#4a3c28'); crate(g, -4.5, 0.8, 0.4, 0.6, 0.5, 0.6, -0.2, 'paint#54442c'); barrel(g, -4.2, 0, 2, 0.3, 0.9, 'paint#3c4436'); barrel(g, -4.8, 0, 2.5); }

  // ---- the wall and its doorway
  g.at(0, 0, DZ, () => {
    const hw = DW / 2, top = DH + 0.1;
    g.m(WALL);
    const holes = [[0, DW + 0.2, 0, top], [-5.5, 1.4, 1.6, 4.2], [5.5, 1.4, 1.6, 4.2], [-8.5, 1.4, 1.6, 4.2], [8.5, 1.4, 1.6, 4.2]];
    for (const x of [-8.5, -5.5, -2, 2, 5.5, 8.5]) holes.push([x, 1.4, 7.5, 10.5]);
    holed(g, -14, 14, 0, 16, holes, -0.25);
    g.with({ bev: 0 }, () => { for (const [x, w, y0, y1] of holes.slice(1)) windowAt(g, x, y0, w, y1 - y0, { wall: WALL, depth: 0.25, lit: (x * 3 + y0) % 2 > 1 ? 0xc08030 : null, k: 0.35, stone: 'slab#7a6c50', frame: 'paint#2a2620', panes: [2, 4] }); });
    g.m('slab#7a6c50');
    g.run(-14, 14, 6.4, -0.25, PROF.eave(0.6, 0.5)); for (const [a, b] of [[-14, -hw - 1], [hw + 1, 14]]) g.run(a, b, 0, -0.25, [[0.12, 0], [0.12, 0.8], [0, 0.9]]);
    for (const s of [-1, 1]) { g.box(s * (hw + 0.1), 0, -0.6, s * (hw + 1.3), 6.4, 0.15); g.box(s * (hw + 0.1), 0, -0.6, s * (hw + 1.45), 0.7, 0.3); g.box(s * 3.6, 0, -0.3, s * 4.2, 6.4, 0.05); }
    g.box(-hw - 1.6, top + 0.5, -0.6, hw + 1.6, 6.4, 0.3);
    g.run(-hw - 1.8, hw + 1.8, top + 0.5, 0.3, PROF.cornice(0.4, 0.3));
    // iron surround in stepped orders
    g.m(TEAL);
    for (let i = 0; i < 4; i++) { const o = 0.1 + i * 0.22, z = 0.05 + i * 0.12; for (const s of [-1, 1]) g.box(s * (hw + o - 0.1), 0, z - 0.7, s * (hw + o + 0.02), top + o, z + 0.1); g.box(-hw - o, top + o - 0.12, z - 0.7, hw + o, top + o, z + 0.1); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.cyl(s * (hw + 0.2 + i * 0.25), 0, 0.2 + i * 0.12, 0.05, top + 0.3, { seg: 8 });
    g.box(-hw - 0.2, 0, -0.3, hw + 0.2, 0.03, 0.4, { bev: 0 });
  });
  // the passage within
  g.m('slab#2a3434');
  const deep = 16;
  g.box(-2.4, 0, DZ - deep, -2.2, 5.5, DZ - 0.5, { bev: 0 }); g.box(2.2, 0, DZ - deep, 2.4, 5.5, DZ - 0.5, { bev: 0 });
  g.box(-2.4, 5.5, DZ - deep, 2.4, 5.7, DZ - 0.5, { bev: 0 }); g.floor(-2.4, DZ - deep, 2.4, DZ, 0.005); g.wall(-2.4, 0, 2.4, 5.5, DZ - deep);
  g.m(TEAL);
  for (let z = DZ - 2.5; z > DZ - deep; z -= 2.5) { for (const s of [-1, 1]) g.cb(s * 2.05, 0, z, 0.3, 5.5, 0.3, { bev: 0 }); g.cb(0, 5.1, z, 4.4, 0.4, 0.3, { bev: 0 }); bar(g, arc(0, 3.2, 1.95, 0, PI, 14), 0.1, 0.06, z); }
  // far doors glowing faintly
  g.m(glow(0xc89a50, 0.35)); for (const x of [-1.2, 0, 1.2]) g.poly([[x - 0.4, 0.4], [x + 0.4, 0.4], ...arc(x, 2.6, 0.4, 0, PI, 8)], DZ - deep + 0.02);
  g.m(glow(0xd8a050, 0.5)); g.rect(0, 3.6, DZ - deep + 0.02, 3.6, 0.12);
  for (const s of [-1, 1]) for (let z = DZ - 3.7; z > DZ - deep; z -= 5) { g.m(glow(0xffb060, 2.5)); g.ball(s * 2.1, 2.6, z, 0.08); g.halo(s * 2, 2.6, z, 0.8, 0xffa850, 0.15); }
  P.out(g);

  // ---- doors
  const leaves = [-1, 1].map(s => P.part(q => { if (s < 0) leaf(q, DW / 2 - 0.01, DH); else q.at(0, 0, 0, { s: [-1, 1, 1] }, () => leaf(q, DW / 2 - 0.01, DH)); }, { at: [s * DW / 2, 0, DZ - 0.05] }));

  // ---- the hanging lamp
  const lamp = P.part(q => pendant(q, 0, 0, 0, 1.2, { r: 0.26, c: AMBER, k: 5, m: 'paint#3a3020', halo: 0.2 }), { at: [0.5, 4.1, 0.2] });
  const key = P.light([0.5, 2.6, 0.3], { target: [0, 0, 0], color: AMBER, intensity: 16, range: 8, angle: 0.9, penumbra: 0.8, shadow: true, priority: 3, haze: 0.3 });
  const spill = P.light([0.4, 2.9, 0.6], { color: AMBER, intensity: 2.5, range: 7, haze: 0 });
  const face = P.light([-1.1, 2.0, 1.9], { color: 0xffc880, intensity: 1.8, range: 5, haze: 0, cast: false, priority: 2 });
  const rim = P.light([1.2, 2.6, -1.8], { color: 0xffc070, intensity: 5, range: 5, haze: 0, priority: 2 });
  const back = P.light([-3, 5, -2.5], { color: 0xffa040, intensity: 16, range: 11, haze: 0.1 });
  const back2 = P.light([4, 3.5, -1], { color: 0xffa040, intensity: 10, range: 10, haze: 0.1, lv: 1 });
  const cold = P.light([0, 6.5, -0.5], { target: [0, 1, DZ], color: 0x70c8c8, intensity: 0, range: 14, angle: 0.7, cast: false, priority: 3, haze: 0.5 });
  const cold2 = P.light([-2.5, 1.5, -1.5], { color: 0x60b0c0, intensity: 0, range: 7, cast: false, haze: 0 });
  P.light([0, 3.5, DZ - 6], { color: 0x60c0b8, intensity: 25, range: 12, cast: false });
  P.light([0, 2.5, DZ - 13], { color: 0xffb060, intensity: 20, range: 10, cast: false });
  P.shaft([0.5, 2.7, 0.2], { dir: [0, -1, 0], length: 2.8, radius: 1.5, radius0: 0.2, color: AMBER, intensity: 0.15 });

  // ---- steam
  const V = new Vapour(P);
  V.plume([-1.5, 0.72, -1.9], [0.25, 2.6 * T.steamRiseMps, 0.1], { n: 26, r0: 0.1, r1: 0.75, life: 2.8, color: [0.3, 0.28, 0.23], alpha: 0.16, spread: 0.5 });
  V.plume([2.7, 1.2, -3.5], [0.8, 1.5, 0.5], { n: 10, r0: 0.08, r1: 0.6, life: 2.5, color: [0.3, 0.26, 0.2], alpha: 0.2 });
  V.bank([0, 0.5, -1], [8, 0.6, 6], 1.6, { n: 10, color: [0.08, 0.07, 0.05], alpha: 0.1, drift: [0.3, 0.02, 0] });
  V.bank([0, 2, DZ - 9], [3, 3, 10], 1.8, { n: 10, color: [0.05, 0.12, 0.12], alpha: 0.25, drift: [0.1, 0.1, 0.2] });
  const vap = V.build();
  glows(P, [[-5.5, 3, DZ, 1.5, lit(AMBER, 0.05)], [0, 9, DZ + 2, 6, lit(0x809890, 0.04)]]);
  for (let i = 0; i < 8; i++) P.decal(r.pick(['oil', 'stain', 'grime']), [r.range(-3, 3), 0.012, r.range(-3.5, 3)], [0, 1, 0], r.range(0.8, 1.8));
  for (const x of [-4, 4, -7, 7]) P.decal(r.pick(['leak', 'soot', 'grime']), [x, 5.2, DZ - 0.24], [0, 0, 1], 2);

  const man = puppet(D, smallWatch(P));

  P.tick((t, u, s) => {
    const o = doorsOpen(t), inside = s.id === 'doors', k = inside ? 1 : 0;
    leaves[0].rotation.y = o * T.doorsOpenRad; leaves[1].rotation.y = -o * T.doorsOpenRad * 0.92;
    lamp.rotation.z = Math.sin(t * T.lampSwayHz * TAU) * T.lampSwayRad; lamp.rotation.x = Math.cos(t * T.lampSwayHz * 4.1) * T.lampSwayRad * 0.6;
    const warm = inside ? 0.15 : 1;
    key.k(warm); spill.k(warm); back.k(warm); back2.k(warm);
    face.k(inside ? 0 : s.id === 'glance' ? 1.2 : lerp(0.5, 1, smooth(u / 3))); rim.k(inside ? 0.3 : 1);
    cold.set({ intensity: 60 * k }); cold2.set({ intensity: 8 * k });
    vap.uGain.value = inside ? 0.5 : 1;
    man.update();
  });
}
