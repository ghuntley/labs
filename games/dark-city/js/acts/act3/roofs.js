// The rooftops at midnight: a course over a city that is rebuilding itself.
import { rng, clamp, smooth, damp, lerp } from '../../core/util.js';
import { PI, TAU, H, arc, rrect } from './geo.js';
import { N, S, E, W, glow, wipe, wipeThing, block, undrawn, dressWith, tremor } from './kit.js';
import { truss, girder, railing, ladder, pipe, valve, gear, cable, bulkhead, windowAt, holed, leaf, rubble, barrel, crate } from './parts.js';
import { IRON, RUSTY, AMBER, stack, waterTower, bulkheadHut, skylight, vent, goose, plant, duct, parapet, fireEscape, mast, laundry, coop, latticeCol, roofSign } from './roofkit.js';
import { T } from './tuning.js';
import { live } from './shots.js';

// Footprints of what stands on each roof: kind, x, z, ...args. Solid ones block the way.
// Coordinates are local to the roof.
const PLAN = {
  r0: { // 18 x 18. Enter at (3, 2), leave north at (0, -9).
    solid: [[3, 5.2, 2.6, 3, 2.8], [-6, 5.2, 3, 3, 3], [-7.6, -4.5, 0.9, 2.6, 3], [7.6, -3, 0.9, 2.2, 3], [-4.6, -5.6, 2.2, 3, 1], [6.2, 1.2, 1.6, 1.2, 1.5], [-8.7, 0, 0.5, 18, 1], [8.7, 0, 0.5, 18, 1], [0, 8.7, 18, 0.5, 1], [-6.5, -8.7, 5, 0.5, 1], [6.5, -8.7, 5, 0.5, 1]],
    draw(g, D) {
      bulkheadHut(g, 3, 5.2, N, 2.6, 3, 2.8, { open: true });
      waterTower(g, -6, 5.2, 1, 0.5);
      stack(g, -7.6, -4.5, 2.6, 3.2, 0.9, E, { cowl: true }); stack(g, 7.6, -3, 2.2, 2.6, 0.9, E);
      skylight(g, -4.6, -5.6, 2.2, 3, 0, 0x70c0a0, 0.5);
      plant(g, 6.2, 1.2, 1.6, 1.2, 1.2, W); duct(g, [[6.2, 1.8], [6.2, 7.6], [4.6, 7.6]]);
      parapet(g, [-9, -9], [-9, 9], 0.9); parapet(g, [9, 9], [9, -9], 0.9); parapet(g, [-9, 9], [9, 9], 0.9);
      parapet(g, [-4, -9], [-9, -9], 0.9); parapet(g, [9, -9], [4, -9], 0.9);
      vent(g, -1.5, 7.4, 1.2); vent(g, -0.6, 7.8, 1.7, 0.18); goose(g, 7.8, 6.5, 1.5, 0.22, PI);
      g.m(RUSTY); pipe(g, [[-8.3, 0.3, -8], [-8.3, 0.3, 3], [-7, 0.3, 3.6], [-7, 0, 3.6]], 0.07); pipe(g, [[8.4, 0, -7.5], [8.4, 1.2, -7.5], [8.4, 1.2, -4.6], [8.4, 0, -4.6]], 0.05);
      valve(g, 8.4, 1.2, -6, 0.14, [-1, 0, 0]);
      barrel(g, 1, 0, 7.6); barrel(g, 0.4, 0, 8, 0.3, 0.9, RUSTY); crate(g, 5.4, 0, 4.2, 0.8, 0.7, 0.7, 0.3);
      g.m('matte#101010'); cable(g, [3, 3.2, 5], [-5, 3.2, 4.5], 0.7); cable(g, [7.6, 2.8, -3], [4, 3, 4], 0.6);
      g.at(-9, -3.4, -1, W, () => fireEscape(g, 5, 4.5, 3.4, { up: 3.4 }));
      g.at(9, -3.4, 3, E, () => fireEscape(g, 4));
      // the back of Neptune's crown, seen over the east parapet
      g.at(9.6, -6, 0, E, () => {
        g.m(IRON); for (const x of [-5, -2.5, 0, 2.5, 5]) { g.cb(x, 0, 0, 0.15, 9 - Math.abs(x) * 0.5, 0.15, { bev: 0 }); g.beam([x, 6.5, -0.6], [x, 8.5 - Math.abs(x) * 0.5, 0], 0.08, 0.08, { bev: 0 }); }
        g.m('bronze#5a6a48'); g.ext([[-6, 0], [6, 0], [5, 6.5], ...arc(0, 6.5, 3.5, 0.2, PI - 0.2, 10, 3), [-5, 6.5]], 0.1, 0.5);
        g.m(glow(0x60ff90, 3)); for (let i = 0; i <= 16; i++) { const a = 0.2 + i / 16 * (PI - 0.4); g.ball(Math.cos(a) * 3.6, 6.5 + Math.sin(a) * 3.1, 0.3, 0.08, { seg: 6 }); }
      });
    },
    lights: [[[3, 2.6, 3], { color: AMBER, intensity: 14, range: 11 }], [[-4.6, 1.6, -5.6], { color: 0x70c0a0, intensity: 8, range: 8, cast: false }], [[11, 3, 0], { color: 0x60ff90, intensity: 30, range: 16, cast: false }]],
    smoke: [[-7.6, 4, -4.5], [7.6, 3.4, -3]],
  },
  r1: { // 14 x 14, moves. Crossed along x = 0..2.
    solid: [],
    draw(g) {
      stack(g, -5.6, 3.5, 2, 2.8, 0.9, E, { world: false }); stack(g, 5.6, -4.5, 1.6, 2.2, 0.8, E, { world: false });
      skylight(g, -4.5, -3, 2, 2.8, 0, AMBER, 0.7);
      parapet(g, [-7, -7], [-7, 7], 0.8); parapet(g, [7, 7], [7, -7], 0.8); parapet(g, [-3, -7], [-7, -7], 0.8);
      vent(g, 5.2, 4.5, 1.3); vent(g, 5.8, 3.6, 0.9, 0.18); goose(g, 5.5, 1, 1.3, 0.2, PI);
      g.m(RUSTY); pipe(g, [[-6.3, 0.25, -6], [-6.3, 0.25, 6]], 0.08);
      laundry(g, [-2.8, 6], [-2.8, 1.5], 4);
      g.at(-7, -3.4, 0, W, () => fireEscape(g, 4, 4.5, 3.4, { up: 3.4 }));
    },
  },
  r2: { // 16 x 14. Enter (-2, 7), cross (0, 0), leave (0, -7).
    solid: [[5, -3, 3, 3, 3], [-6.6, -3.5, 0.9, 2.4, 3], [4.5, 3.8, 2.4, 1.6, 2.3], [-5.5, 2.5, 1.4, 2, 1.5], [-7.7, 0, 0.5, 14, 1], [7.7, 0, 0.5, 14, 1]],
    draw(g) {
      waterTower(g, 5, -3, 1.05, 2);
      stack(g, -6.6, -3.5, 2.4, 3, 0.9, E, { cowl: true });
      coop(g, 4.5, 3.8, W + 0.0);
      plant(g, -5.5, 2.5, 2, 1.3, 1.4, E);
      parapet(g, [-8, -7], [-8, 7], 0.9, { m: 'brickDark' }); parapet(g, [8, 7], [8, -7], 0.9, { m: 'brickDark' });
      laundry(g, [-3.6, -1], [-3.6, -6], 4);
      vent(g, 6.8, 0.8, 1.5); vent(g, 2.6, -5.8, 0.8, 0.2); goose(g, -6.8, 5.6, 1.6, 0.22, 0);
      crate(g, 2.9, 0, 5.6, 0.8, 0.7, 0.7, 0.4); crate(g, 2.9, 0.7, 5.6, 0.6, 0.5, 0.5, 0.1);
      g.m(IRON); cable(g, [4, 3, -2], [-6.6, 3, -3.5], 0.5);
      g.at(8, -3.4, 0, E, () => fireEscape(g, 5, 4.5, 3.4, { up: 3.4 }));
      g.at(-6.6 + 0.45, 0, -3.5, E, () => bulkhead(g, 0, 2.2, AMBER, 5, 1.3));
    },
    lights: [[[-5.6, 2.3, -3.5], { color: AMBER, intensity: 22, range: 14 }]],
    smoke: [[-6.6, 3.8, -3.5]],
  },
  r3: { // 18 x 18. The confrontation at (0, -3). Enter (0, 9), leave (9, 0).
    solid: [[-7.4, -6.8, 2.4, 2.4, 9], [-6.8, 1, 1.1, 1.1, 8], [-6.8, 6.5, 1.1, 1.1, 8], [6.8, -6.8, 2.6, 2.6, 3.2], [6.5, 6, 2.4, 2.4, 1.2], [-8.7, 0, 0.5, 18, 1], [0, -8.7, 18, 0.5, 1]],
    draw(g, D) {
      // a pale stone pier, an iron gantry and the sign behind
      g.m('ashlar#9a9478');
      g.cb(-7.4, -0.1, -6.8, 2.4, 9, 2.4, { skip: 'd' }); g.cb(-7.4, 8.9, -6.8, 2.8, 0.5, 2.8); g.cb(-7.4, 9.4, -6.8, 1.8, 1.2, 1.8); g.cb(-7.4, 10.6, -6.8, 1, 1.4, 1); g.cb(-7.4, 0, -6.8, 2.8, 0.8, 2.8);
      for (const s of [-0.7, 0, 0.7]) { g.cb(-6.18, 1, -6.8 + s, 0.12, 7.6, 0.2); g.cb(-7.4 + s, 1, -5.58, 0.2, 7.6, 0.12); }
      g.shade(-7.4, 0, -6.8, 2.8, 2.8, 0.6, 0.8);
      latticeCol(g, -6.8, 1, 7.5); latticeCol(g, -6.8, 6.5, 7.5); latticeCol(g, 5, -8.2, 7.5); latticeCol(g, -3.5, -8.2, 7.5);
      g.m(IRON);
      truss(g, [-6.8, 6.5, -5.6], [-6.8, 6.5, 8.5], [-6.8, 7.5, -5.6], [-6.8, 7.5, 8.5], 14, 0.12, { posts: true });
      truss(g, [-6.2, 6.5, -8.2], [8, 6.5, -8.2], [-6.2, 7.5, -8.2], [8, 7.5, -8.2], 14, 0.12, { posts: true });
      for (const [a, b] of [[[-6.8, 4.5, 1], [-6.8, 6.5, 3]], [[-6.8, 4.5, 1], [-6.8, 6.5, -1]], [[-6.8, 4.5, 6.5], [-6.8, 6.5, 4.5]], [[5, 4.5, -8.2], [3, 6.5, -8.2]], [[-3.5, 4.5, -8.2], [-1.5, 6.5, -8.2]]]) g.beam(a, b, 0.12, 0.12, { bev: 0 });
      g.at(0.8, 0, -8.2, () => {
        const it = D.paint('hotel', 1024, 300, (x, w, h) => { x.font = `${h * 0.95}px Deco, serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; const m = x.measureText('HOTEL').width; x.translate(w / 2, h * 0.55); x.scale(Math.min(1.3, w * 0.95 / m), 1); x.fillStyle = x.strokeStyle = '#0c0a08'; x.lineWidth = h * 0.07; x.strokeText('HOTEL', 0, 0); x.fillText('HOTEL', 0, 0); x.strokeStyle = '#ff7a40'; x.lineWidth = h * 0.03; x.strokeText('HOTEL', 0, 0); x.strokeStyle = '#ffe8c8'; x.lineWidth = h * 0.01; x.strokeText('HOTEL', 0, 0); });
        g.art(it, 0, 9.1, 0.1, 10, 2.9, { lit: 3 });
        g.m(IRON); for (let x = -5; x <= 5; x += 2.5) { g.cb(x, 7.5, 0, 0.08, 3, 0.08, { bev: 0 }); g.beam([x, 7.5, -1], [x, 10, 0], 0.06, 0.06, { bev: 0 }); }
        for (const y of [8, 10]) g.beam([-5, y, 0], [5, y, 0], 0.08, 0.08, { bev: 0 });
        for (let i = -1; i <= 1; i++) g.halo(i * 3.3, 9.1, 0.5, 4.5, 0xff7a40, 0.1);
      });
      // flood lamps on the gantry
      for (const [x, z, yaw] of [[-6.6, 3.8, E], [-2.6, -8, S]]) g.at(x, 6.4, z, yaw, () => { g.m(IRON); g.rod([0, 0.1, 0], [0, -0.3, 0.3], 0.03); g.at(0, -0.4, 0.4, { rx: 0.7 }, () => { g.aim([0, 0, 0], [0, 0, 1], () => { g.cyl(0, -0.3, 0, 0.22, 0.4, { r2: 0.3, seg: 12, caps: 'b' }); g.m(glow(0xffe0a0, 8)); g.cyl(0, 0.08, 0, 0.27, 0.02, { seg: 12 }); }); }); g.halo(0, -0.5, 0.6, 2.5, 0xffd890, 0.25); });
      bulkheadHut(g, 6.8, -6.6, S, 2.6, 2.6, 3, { m: 'ashlar#7a7464', door: 'paint#2a302c' });
      parapet(g, [-9, -9], [-9, 9], 1, { m: 'ashlar#7a7464', finial: true }); parapet(g, [9, -9], [-9, -9], 1, { m: 'ashlar#7a7464', finial: true });
      parapet(g, [-9, 9], [-4.5, 9], 1, { m: 'ashlar#7a7464' }); parapet(g, [9, 9], [9, 6.5], 1, { m: 'ashlar#7a7464' });
      skylight(g, 6.5, 6, 2.4, 2.4, 0, AMBER, 0.8);
      stack(g, -5.2, 8, 1.8, 2.4, 0.8, 0, { m: 'brickDark' });
      vent(g, -8, -3.5, 1.6, 0.3); vent(g, -8, -2.2, 1.1, 0.2);
      g.m(RUSTY); pipe(g, [[-8.3, 0.4, -5.5], [-8.3, 0.4, 8.3], [-6.5, 0.4, 8.3]], 0.1); pipe(g, [[-6, 0.3, -8.4], [5.4, 0.3, -8.4]], 0.08);
      barrel(g, 4.6, 0, -7.4, 0.3, 0.9, RUSTY); barrel(g, 3.9, 0, -7.7);
      // duckboards and a drain
      g.m('timber#4a3e32'); g.with({ jit: 0.2 }, () => { for (let i = 0; i < 16; i++) g.cb(-4.6, 0.03, -4 + i * 0.3, 1.1, 0.04, 0.24, { bev: 0, skip: 'd' }); });
      g.m(IRON); g.cyl(3, 0.01, 3, 0.3, 0.02, { seg: 12 });
    },
    lights: [[[-6.2, 5.9, 3.8], { target: [0, 0, -3], color: 0xffd890, intensity: 200, range: 22, angle: 0.5, shadow: true, priority: 2 }], [[-2.6, 5.9, -7.5], { target: [0, 0, -2], color: 0xc8d8b0, intensity: 120, range: 18, angle: 0.6 }], [[0.8, 8.5, -6], { color: 0xff7a40, intensity: 50, range: 18, cast: false }]],
    smoke: [[-5.2, 3.2, 8]],
  },
  r4: { // 16 x 16. Enter (-3, 8), cross (0, 0), leave (2, -8).
    solid: [[-6, -5, 1, 2.6, 3], [5.5, 3, 3, 3, 3], [-5.5, 2, 2, 3, 1], [6.4, -4.5, 1.4, 2, 1.5], [-7.7, 0, 0.5, 16, 1], [7.7, 0, 0.5, 16, 1]],
    draw(g) {
      stack(g, -6, -5, 2.6, 3.4, 1, E, { cowl: true });
      waterTower(g, 5.5, 3, 0.95, 4);
      skylight(g, -5.5, 2, 2, 3, 0, AMBER, 0.8);
      plant(g, 6.4, -4.5, 2, 1.3, 1.4, W);
      parapet(g, [-8, -8], [-8, 8], 0.9); parapet(g, [8, 8], [8, -8], 0.9); parapet(g, [1.5, 8], [8, 8], 0.9);
      mast(g, 7, -7, 8, 0.8);
      vent(g, -1.5, 6.8, 1); goose(g, -3, -6.8, 1.4, 0.2, 1);
      laundry(g, [3.6, -6.8], [3.6, -3.6], 3);
      rubble(g, 6, 0, -1.5, 1, 14);
      g.at(8, -3.4, -2, E, () => fireEscape(g, 6, 4.5, 3.4, { up: 3.4 }));
      g.at(-5.5, 0, -5, E, () => bulkhead(g, 0, 2.3, AMBER, 5, 1.3));
    },
    lights: [[[-5, 2.4, -5], { color: AMBER, intensity: 22, range: 14 }], [[-5.5, 1.5, 2], { color: AMBER, intensity: 8, range: 8 }]],
    smoke: [[-6, 4.2, -5]],
  },
  crushA: { // 12 x 21, falls. Run along x = 0..2.
    solid: [],
    draw(g) {
      stack(g, -4.8, 5, 2.4, 3, 0.9, E, { world: false }); stack(g, -4.8, -4, 2, 2.5, 0.9, E, { world: false, cowl: true });
      skylight(g, -3.8, 0.5, 1.8, 3, 0, AMBER, 0.8);
      parapet(g, [-6, -10.5], [-6, 10.5], 0.9);
      g.m(IRON); railing(g, [[5.8, 0, 10], [5.8, 0, -10]], { gap: 0.5, mid: true });
      vent(g, 4.6, 2, 1.2); vent(g, 4.8, -5, 1.5, 0.2); goose(g, -4.5, -8.5, 1.4, 0.2, 0.5);
      g.m(RUSTY); pipe(g, [[-5.4, 0.3, -10], [-5.4, 0.3, 10]], 0.1); pipe(g, [[4.2, 0.12, -10], [4.2, 0.12, 10]], 0.06);
      g.at(6, -3.4, -4, E, () => fireEscape(g, 6, 4.5, 3.4, { up: 3.4 })); g.at(6, -3.4, 5, E, () => fireEscape(g, 6));
      g.at(-4.35, 0, 5, E, () => bulkhead(g, 0, 2.2, AMBER, 5, 1.3));
    },
  },
  r5: { // 14 x 14. Enter (6, 7), cross (0, 0), leave west at (-7, 1.4).
    solid: [[3.5, -4.8, 3, 2.6, 3], [-4.5, -5.5, 2.6, 1, 3], [5.8, -0.5, 1.2, 2, 1.5], [-3.5, 5.6, 2.6, 1.6, 1.2], [0, -6.8, 14, 0.5, 1], [6.8, 0, 0.5, 14, 1]],
    draw(g, D) {
      bulkheadHut(g, 3.5, -4.8, S, 3, 2.6, 3, { m: 'ashlar#8a8468' });
      stack(g, -4.5, -5.5, 2.6, 3, 1, 0, { m: 'brickDark' });
      plant(g, 5.8, -0.5, 2, 1.3, 1.2, W);
      skylight(g, -3.5, 5.6, 1.6, 2.6, E, AMBER, 0.8);
      parapet(g, [7, -7.1], [-7, -7.1], 1, { m: 'ashlar#8a8468' }); parapet(g, [7, 7.1], [7, -7.1], 1, { m: 'ashlar#8a8468' });
      parapet(g, [-7, -7.1], [-7, -2.2], 0.7, { m: 'ashlar#8a8468', drop: -0.2 }); parapet(g, [-7, 4.9], [-7, 7.1], 0.7, { m: 'ashlar#8a8468', drop: -0.2 });
      vent(g, 0, -6, 1.3); rubble(g, -5.5, 0, -1.5, 0.8, 10, 'ashlar#8a8468');
      // the sheer panelled face John hangs from, with a door onto nothing
      g.at(-7.05, 0, 0, W, () => { // local x = world +z
        const wall = 'ashlar#8c8668';
        g.m(wall);
        const holes = [[-4.2, 1.1, -2.6, -0.5]];
        for (let f = 1; f < 9; f++) for (const x of [-4.2, 4.6]) if ((f + (x > 0 ? 1 : 0)) % 2) holes.push([x, 0.5, -f * 3.4 - 2.4, -f * 3.4 - 0.8]);
        holed(g, -7.1, 7.1, -32, 0, holes, 0.25);
        g.box(-7.1, -0.3, -0.3, 7.1, 0.02, 0.3); g.box(-7.2, -32, -0.2, -7.0, 0, 0.3); g.box(7.0, -32, -0.2, 7.2, 0, 0.3);
        for (const [x, w, y0, y1] of holes.slice(1)) { g.m(wall); g.box(x - w / 2 - 0.1, y0 - 0.1, 0.2, x + w / 2 + 0.1, y0, 0.4, { bev: 0 }); windowAt(g, x, y0, w, y1 - y0, { depth: -0.1, lit: Math.round(-y0) % 3 ? AMBER : 0, k: 1, stone: false, panes: [1, 3] }); }
        // doorway
        g.m(wall); g.box(-4.85, -2.7, -0.1, -3.55, -2.6, 0.45); g.box(-4.85, -0.5, 0, -3.55, -0.4, 0.32);
        g.m(glow(0xd8c080, 0.7)); g.wall(-4.75, -2.6, -3.65, -0.5, 0.06, { k: [1.2, 1.2, 0.5, 0.5] });
        g.at(-4.75, -2.6, 0.3, -1.7, () => leaf(g, 0, 0, 1.1, 2.1, { m: 'paint#4a4a3a', both: true }));
        g.at(0, 0, 0.25, () => { bulkhead(g, -3.2, -1, AMBER, 6, 1.4); g.m(IRON); pipe(g, [[3.6, 0.3, 0.15], [3.6, -30, 0.15]], 0.09, { every: 3 }); pipe(g, [[3.9, -1, 0.12], [3.9, -30, 0.12]], 0.05, { every: 4 }); });
      });
    },
    lights: [[[3.5, 2.6, -3], { color: AMBER, intensity: 20, range: 14 }], [[-8.2, -1, -3.2], { color: AMBER, intensity: 16, range: 12 }]],
    smoke: [[-4.5, 3.8, -5.5]],
  },
  r6: { // 16 x 16. Enter (8, 0), cross (0, 0), leave (0, -8).
    solid: [[-5.5, 5, 3, 3, 3], [-6, -4.5, 2.6, 3.4, 1.2], [5.5, -5.5, 2.4, 1, 3], [4.5, 6.3, 2, 1.4, 1.5], [-7.8, 0, 0.5, 16, 1], [0, 7.7, 16, 0.5, 1]],
    draw(g) {
      waterTower(g, -5.5, 5, 1, 1);
      skylight(g, -6, -4.5, 2.6, 3.4, 0, AMBER, 0.9);
      stack(g, 5.5, -5.5, 2.4, 3, 1, 0, { cowl: true });
      plant(g, 4.5, 6.3, 2, 1.3, 1.4, N);
      parapet(g, [-8.1, -8], [-8.1, 8], 1, { finial: true }); parapet(g, [-8.1, 8], [8.1, 8], 1, { finial: true });
      parapet(g, [8.1, 8], [8.1, 3.6], 1); parapet(g, [8.1, -3.6], [8.1, -8], 1);
      vent(g, -1, 6.8, 1.5); vent(g, 0, 7, 1, 0.2); goose(g, -7, 0.5, 1.5, 0.22, 0);
      duct(g, [[3.5, 6.3], [1.5, 6.3], [1.5, 7.4]]);
      g.at(5.5, 0, -5, S, () => bulkhead(g, 0, 2.2, AMBER, 5, 1.3));
      g.at(0, -3.4, 8, S, () => fireEscape(g, 5, 4.5, 3.4, { up: 3.4 }));
    },
    lights: [[[5.5, 2.3, -4.4], { color: AMBER, intensity: 22, range: 14 }], [[-6, 1.6, -4.5], { color: AMBER, intensity: 10, range: 9 }]],
    smoke: [[5.5, 3.8, -5.5]],
  },
  r7: { // 14 x 14. The way down at (0, -5).
    solid: [[0, -5, 3.2, 2.6, 3.2], [-5.5, 1, 1, 2.6, 3], [5.5, -2, 1, 2.2, 3], [-6.7, 0, 0.5, 14, 1], [6.7, 0, 0.5, 14, 1], [0, -6.8, 14, 0.5, 1]],
    draw(g, D) {
      bulkheadHut(g, 0, -5, S, 3.2, 2.6, 3.3, { open: true, inside: 0xd0a060, lampX: 1.1 });
      const it = D.label('EXIT', 1.1, 0.42, { fg: '#e8ffd8', bg: '#1c5a28', font: 'sans', border: '#c8f0b8', age: 0.3 });
      g.m(IRON); g.cb(0, 2.42, -3.62, 1.2, 0.5, 0.16); g.art(it, 0, 2.67, -3.53, 1.1, 0.42, { lit: 2.2 }); g.halo(0, 2.67, -3.3, 2, 0x70ff80, 0.15);
      stack(g, -5.5, 1, 2.6, 3, 1, E); stack(g, 5.5, -2, 2.2, 2.6, 1, E, { cowl: true });
      parapet(g, [-7, -7.1], [-7, 7.1], 0.9); parapet(g, [7, 7.1], [7, -7.1], 0.9); parapet(g, [7, -7.1], [-7, -7.1], 0.9);
      mast(g, -5.5, -5.5, 10, 1); vent(g, 4.5, 4, 1.3); vent(g, 5.3, 3.2, 0.9, 0.2); goose(g, 4.5, -5.8, 1.5, 0.2, 2);
      crate(g, -3, 0, -5.8, 0.9, 0.8, 0.8, 0.2); barrel(g, 2.6, 0, -6);
    },
    lights: [[[0, 2.6, -2.8], { color: 0x70ff80, intensity: 14, range: 10, cast: false }], [[0, 1.5, -3.2], { color: 0xd0a060, intensity: 10, range: 8 }]],
    smoke: [[-5.5, 3.8, 1]],
  },
};

const STYLES = { r0: 'theatre', r1: 'tenement', r2: 'tenement', r3: 'deco', r4: 'warehouse', crushA: 'tenement', crushB: 'gothic', r5: 'office', r6: 'hotel', r7: 'brownstone' };

export const def = {
  look: 'rooftop',
  lookOpts: {
    sun: [32, 205], sunCol: [0.85, 0.85, 0.6], sunI: 0.75,
    amb: [0.085, 0.095, 0.07], gnd: [0.07, 0.06, 0.03],
    fog: 0.008, fogH: 0.018, fogCol: [0.042, 0.044, 0.026], fogMax: 0.92,
    skyHor: [0.04, 0.042, 0.026], skyGlow: [0.09, 0.075, 0.03], skyTop: [0.006, 0.008, 0.008],
    haze: 0.9, vol: 0.7, wet: 0.35, rim: [0.12, 0.12, 0.08], fill: [0.06, 0.06, 0.045],
    mid: [1.02, 1.1, 0.8], high: [1.04, 1.03, 0.9], shadow: [0.85, 1.06, 1.05],
  },
  env: { ground: 0, fogBase: 10, center: [8, 0, -55], shadowRange: 40, autoFill: false, bake: false },
};

export function dress(k) {
  const c = k.world.city, r = rng(4242);
  wipe(k);
  for (const n in k.things) wipeThing(k, n);
  for (const id in STYLES) Object.assign(c.get(id), { style: STYLES[id], crown: 'none', lit: 0.4 });
  c.get('crushB').crown = 'gothic'; c.get('crushB').hero = true;
  for (const id of ['span', 'lift', 'chimney']) undrawn(k, id);
  k.cityOpts = { ...k.cityOpts, skew: 1.6, skyline: { height: 1.2 } };

  // a denser, restless neighbourhood
  const taken = c.list.map(b => [b.x, b.z, b.w / 2, b.d / 2]);
  taken.push([3.5, -106, 4, 3], [2, -29, 3, 6], [17, -58, 4, 5], [0, -16, 7, 7], [40, -90, 17, 12], [26, -47, 5, 5], [3, -95, 5, 4], [3, -117, 5, 4]);
  const free = (x, z, w, d) => !taken.some(t => Math.abs(t[0] - x) < t[2] + w / 2 + 3 && Math.abs(t[1] - z) < t[3] + d / 2 + 3);
  const course = [[0, 0, 30], [0, -20, 30], [4, -42, 30], [4, -58, 30], [17, -58, 40], [20, -72, 45], [20, -90, 45], [14, -107, 45], [-8, -106, 55], [-8, -121, 55]];
  let n = 0;
  for (let i = 0; i < 400 && n < 34; i++) {
    const x = r.range(-75, 95), z = r.range(-200, 55), w = r.range(11, 20), d = r.range(11, 20);
    if (!free(x, z, w, d)) continue;
    let near = course[0], nd = 1e9; for (const p of course) { const q = Math.hypot(p[0] - x, p[1] - z); if (q < nd) { nd = q; near = p; } }
    const tall = r() < 0.22 && nd > 35;
    const h = tall ? near[2] + r.range(15, 50) : near[2] + r.range(-16, 2) + Math.max(0, nd - 40) * 0.4;
    const style = tall ? r.pick(['deco', 'gothic', 'office', 'hotel']) : r.pick(['tenement', 'tenement', 'warehouse', 'victorian', 'brownstone', 'industrial']);
    taken.push([x, z, w / 2, d / 2]);
    c.add({ id: 'm' + n++, x, z, w, d, h, style, seed: r.int(1, 1e6), solid: false, lit: r.range(0.25, 0.55), crown: tall ? '' : r.pick(['tank', 'chimneys', 'clutter', 'clutter', 'roofsign', 'billboard', 'mansard', style === 'industrial' ? 'works' : 'tank']), keep: !tall && r() < 0.6 });
  }
  // landmarks that frame the course
  const mark = (id, x, z, w, d, h, style, o = {}) => { for (let i = c.list.length - 1; i >= 0; i--) { const b = c.list[i]; if (!b.fixed && !/^n\d/.test(b.id) && Math.abs(b.x - x) < (b.w + w) / 2 + 1 && Math.abs(b.z - z) < (b.d + d) / 2 + 1) { c.list.splice(i, 1); c.byId.delete(b.id); } } return c.add({ id, x, z, w, d, h, style, seed: r.int(1, 1e6), solid: false, lit: 0.5, keep: true, ...o }); };
  mark('L0', -17, -64, 12, 16, 46, 'deco', { crown: 'deco', yaw: E, w: 16, d: 12 });
  mark('L1', 4, -78, 14, 12, 24, 'victorian', { crown: 'chimneys' });
  mark('L2', -60, -190, 26, 26, 150, 'deco', { crown: 'clock' });
  mark('L3', 70, -200, 20, 20, 130, 'spire');
  mark('L4', -70, -60, 9, 9, 85, 'chimney'); mark('L5', -78, -72, 8, 8, 75, 'chimney');
  mark('L6', 60, -20, 18, 18, 70, 'gothic', { crown: 'gothic' });
  mark('L7', 36, -150, 16, 16, 80, 'hotel', { crown: 'roofsign', sign: 'HOTEL' });
  for (const b of c.list) if (/^n\d/.test(b.id)) b.lit = 0.5;
  { const b = c.get('n8'); b.x = 52; b.z = 30; b.home = b.snapshot(); }
  // keep the opening view clear
  c.list = c.list.filter(b => b.fixed || /^n\d/.test(b.id) || !(b.x > 5 && b.x < 50 && b.z > 0));

  for (const id in PLAN) { const b = c.get(id); for (const [x, z, w, d, h] of PLAN[id].solid) block(k, b.x + x, b.top, b.z + z, w, h, d, { cam: h > 2 && w > 1.5, see: h < 2 }); }

  k.shot('main', [16, 50, 34], [0, 32, -40], { to: [8, 41, 18], at2: [2, 36, -50], dur: 8, fov: 55, roll: 0.06, roll2: 0.02 });
  k.shot('pano', [-2, 33.5, 2], [16, 46, -80], { to: [2, 34.5, -3], at2: [-8, 50, -80], dur: 8, fov: 60, roll: -0.05 });
  dressWith(k, D => draw(D), { mats: ['brick', 'brickDark', 'concrete', 'painted', 'wood', 'iron'] });
}

function draw(D) {
  const { g, city } = D;
  D.def('ashlar', 'concrete', { seam: [1.8, 1.2, 0.014], grime: 1.2 }, 0x8a8470);
  D.def('tar', 'asphalt', { pool: 0.7, grime: 1.3, scale: 1.3 }, 0x3a3936);
  D.P.sub({ brass: 'paint#8a7040', bronze: 'paint', iron: 'paint#2a2a2c', window: 'matte#0c0e10', cloth: 'matte', brickDark: 'brick#4a3430', ...(D.lo ? { timber: 'paint', matte: 'paint', tar: 'paint#2c2c2a' } : {}) });
  D.partSubs = { matte: 'paint', timber: 'paint', tar: 'paint#2c2c2a' };
  const far = D.lo ? 50 : 110;
  D.def('paint', 'painted', { seam: false, grime: 1.4, wear: 1.3 }, 0x3a3a38);

  // ---- static roofs, merged in three stretches
  const groups = [['r0', 'r2', 'r3'], ['r4', 'r5', 'r6', 'r7']];
  groups.forEach((ids, gi) => {
    const G = D.geo();
    for (const id of ids) {
      const b = city.get(id), P = PLAN[id];
      G.at(b.x, b.top, b.z, () => {
        deck(G, b.w, b.d);
        P.draw(G, D);
      });
      for (const [p, o] of P.lights || []) D.light([b.x + p[0], b.top + p[1], b.z + p[2]], { ...o, target: o.target && [b.x + o.target[0], b.top + o.target[1], b.z + o.target[2]] });
      for (const p of (P.smoke || []).slice(0, 1)) if (D.hi || id === 'r0' || id === 'r4') D.emit('smoke', [b.x + p[0], b.top + p[1], b.z + p[2]], { size: 1.6, rate: 0.4 });
      D.litter(['puddle', 'stain', 'crack', 'grime', 'puddle'], 7, b.x - b.w / 2 + 1.5, b.z - b.d / 2 + 1.5, b.x + b.w / 2 - 1.5, b.z + b.d / 2 - 1.5, b.top + 0.02, 1, 2.6);
    }
    D.cull(D.out(G, D.root, { casters: ['brick', 'ashlar', 'paint', 'timber'] }), gi ? [8, 50, -98] : [2, 30, -32], far + 40);
  });
  // a broad cool fill over each stretch, as if from the lit haze
  for (const [x, y, z] of [[0, 42, -10], [4, 42, -45], [20, 57, -75], [14, 57, -105], [-8, 67, -112]]) D.light([x + 6, y, z + 6], { color: 0xd8d0a0, intensity: 70, range: 34, haze: 0, priority: -0.5 });

  // ---- roofs that travel
  const rider = (id, fn) => { const b = city.get(id), grp = D.part(fn, D.root, { at: [b.x, b.top, b.z] }); D.tick((dt, t) => { const s = tremor(t, b.i, b.moving * live.shake); grp.position.set(b.x + s, b.top, b.z + s * 0.7); }); return D.cull(grp, () => [b.x, b.top, b.z], far); };
  for (const id of ['r1', 'crushA']) { const b = city.get(id); rider(id, G => { deck(G, b.w, b.d); PLAN[id].draw(G, D); }); }
  { const b = city.get('crushA'), grp = D.group(); D.light([-3.8, 2.3, 5], { parent: grp, color: AMBER, intensity: 20, range: 14 }); D.tick(() => grp.position.set(b.x, b.top, b.z)); }
  works(D, 'r1');
  works(D, 'crushB', { big: true });
  if (D.hi) works(D, 'crushA');

  bridge(D); tower(D); chimney(D); backdrop(D);
  D.faces({ k: 0.5, color: 0xffe0b0, rimColor: 0xc0d0a0, rim: 0.8 });
  if (D.hi) D.emit('motes', [4, 32, -58], { size: [16, 5, 16], rate: 0.6 });
}

function deck(g, w, d) {
  g.m('tar');
  g.floor(-w / 2 + 0.1, -d / 2 + 0.1, w / 2 - 0.1, d / 2 - 0.1, 0.015);
  if (g.hi) { // patches and a duckboard walk
    g.with({ jit: 0.3 }, () => { for (let i = 0; i < 5; i++) { const x = g.r.range(-w / 2 + 2, w / 2 - 2), z = g.r.range(-d / 2 + 2, d / 2 - 2); g.m(i % 2 ? 'tar#262624' : 'tar#403e38'); g.cb(x, 0.012, z, g.r.range(1, 2.5), 0.008, g.r.range(1, 3), { bev: 0, skip: 'd' }); } });
  }
}

// Machinery that shows itself round a building while it moves: rams, turning collars, dust and sparks.
function works(D, id, o = {}) {
  const b = D.city.get(id); if (D.min) return;
  const grp = D.group(), hw = b.w / 2, hd = b.d / 2;
  const corners = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
  const frameG = D.part(g => {
    g.m('iron');
    for (const [sx, sz] of corners) { g.cb(sx * (hw + 0.5), -14, sz * (hd + 0.5), 0.7, 13, 0.7, { bev: 0 }); for (let y = -13; y < -1; y += 1) g.cb(sx * (hw + 0.5), y, sz * (hd + 0.5), 0.9, 0.25, 0.9, { bev: 0 }); }
    for (const y of [-3, -11]) { g.m(RUSTY); for (const s of [-1, 1]) { truss(g, [-hw, y, s * (hd + 0.6)], [hw, y, s * (hd + 0.6)], [-hw, y + 1.2, s * (hd + 0.6)], [hw, y + 1.2, s * (hd + 0.6)], 8, 0.15); truss(g, [s * (hw + 0.6), y, -hd], [s * (hw + 0.6), y, hd], [s * (hw + 0.6), y + 1.2, -hd], [s * (hw + 0.6), y + 1.2, hd], 8, 0.15); } }
    g.m(glow(0xffa040, 3)); for (const [sx, sz] of corners) g.cb(sx * (hw + 0.5), -1, sz * (hd + 0.5), 0.4, 0.3, 0.4);
  }, grp, { shadow: false });
  const R = o.big ? 3.2 : 2.2;
  const wheel = D.part(g => { g.m('bronze#7a6440'); gear(g, R, 0.4, 18); }, grp, { shadow: false });
  const wheels = [wheel];
  for (let i = 1; i < 4; i++) { const c = wheel.clone(); c.traverse(m => { m.userData = { dynamic: true }; }); grp.add(c); wheels.push(c); }
  const spots = [[0, hd + 1, 0], [hw + 1, 0, H], [0, -hd - 1, PI], [-hw - 1, 0, -H]];
  wheels.forEach((w, i) => { w.position.set(spots[i][0], -7, spots[i][1]); w.rotation.order = 'YXZ'; w.rotation.y = spots[i][2]; });
  let e = 0, turn = 0, puff = 0, last = [b.x, b.top, b.z];
  grp.visible = false;
  D.tick(dt => {
    const moved = Math.abs(b.x - last[0]) + Math.abs(b.top - last[1]) + Math.abs(b.z - last[2]); last = [b.x, b.top, b.z];
    e = damp(e, b.moving > 0.08 || b.held ? 1 : 0, b.moving > 0.08 ? 4 : 1.5, dt);
    grp.visible = e > 0.02; if (!grp.visible) return;
    turn += Math.min(moved, 1) * T.gearRadPerM;
    grp.position.set(b.x, b.top - (1 - smooth(e)) * 16, b.z);
    const s = 0.9 + 0.1 * smooth(e); frameG.scale.set(s, 1, s);
    wheels.forEach((w, i) => { w.rotation.z = turn * (i % 2 ? 1 : -1); w.scale.setScalar(Math.max(0.01, smooth(e))); });
    puff -= dt;
    if (puff <= 0 && b.moving > 0.15) {
      puff = T.dustEverySec;
      const [sx, sz] = D.r.pick(corners), p = [b.x + sx * hw, b.top - D.r() * 3, b.z + sz * hd];
      D.burst(D.r() < 0.5 ? 'dust' : 'sparks', p, { scale: 2.5 });
      if (D.hi && D.r() < 0.4) D.fx.debris({ pos: p, count: 4, kind: 'brick', size: 0.3, spread: 1 });
    }
  });
}

// The bridge: an iron deck on scissor legs that unfolds as it climbs.
function bridge(D) {
  const b = D.city.get('span'), w = b.w, d = b.d;
  const top = D.part(g => {
    g.m('iron'); g.cb(0, -0.5, 0, w, 0.4, d);
    g.m('timber#8a7050'); g.with({ jit: 0.2 }, () => { const n = g.lo ? 12 : 40; for (let i = 0; i < n; i++) g.cb(0, -0.1, -d / 2 + (i + 0.5) * d / n, w - 0.3, 0.1, d / n - 0.02, { bev: 0, skip: 'd' }); });
    g.m(RUSTY);
    for (const s of [-1, 1]) {
      girder(g, [s * w / 2, -0.5, -d / 2], [s * w / 2, -0.5, d / 2], 0.3, 0.9, { caps: 'fb' });
      truss(g, [s * (w / 2 - 0.1), 0, -d / 2 + 0.6], [s * (w / 2 - 0.1), 0, d / 2 - 0.6], [s * (w / 2 - 0.1), 1.1, -d / 2 + 1.4], [s * (w / 2 - 0.1), 1.1, d / 2 - 1.4], 10, 0.09, { posts: true });
      for (const z of [-d / 2 + 1.4, d / 2 - 1.4]) { g.m(IRON); g.rod([s * (w / 2 - 0.1), 1, z], [s * (w / 2 - 0.1), 2.6, z], 0.05); g.m(glow(AMBER, 6)); g.ball(s * (w / 2 - 0.1), 2.7, z, 0.13, { seg: 8 }); g.halo(s * (w / 2 - 0.1), 2.7, z, 1.6, AMBER, 0.25); g.m(RUSTY); }
    }
    for (let z = -d / 2 + 1; z < d / 2; z += 2) g.beam([-w / 2, -0.7, z], [w / 2, -0.7, z], 0.2, 0.4, { bev: 0 });
  });
  D.light([0, 4, 0], { parent: top, color: AMBER, intensity: 60, range: 18, priority: 1 });
  D.light([4, -6, 0], { parent: top, color: 0xff9a40, intensity: 80, range: 20 });
  D.cull(top, [b.x, 25, b.z], 90);
  const n = D.lo ? 4 : 6, L = 6.5;
  const legs = D.many(n * 4, g => { g.m(RUSTY); g.cc(0, 0, 0, 0.18, 0.3, L); g.at(0, 0, 0, { rz: H }, () => g.cyl(0, -0.15, 0, 0.25, 0.3, { seg: 6 })); }, D.root, { shadow: false });
  D.cull(legs.group, [b.x, 15, b.z], 80);
  let lastH = -1;
  D.tick((dt, t) => {
    top.position.set(b.x + tremor(t, 3, b.moving * live.shake), b.top, b.z);
    if (b.h === lastH) return; lastH = b.h;
    const span = Math.max(0.5, b.h - 2.8), dy = span / n, a = Math.asin(clamp(dy / L, 0, 0.99));
    let i = 0;
    for (let j = 0; j < n; j++) for (const s of [-1, 1]) for (const q of [-1, 1]) legs.set(i++, b.x + s * (w / 2 - 0.6) + q * 0.12, 2 + dy * (j + 0.5), b.z, 0, a * q);
    legs.done();
  });
  puffs(D, b);
}
function puffs(D, b, kind = 'sparks') {
  let t = 0;
  D.tick(dt => { t -= dt; if (t > 0 || b.moving < 0.15) return; t = T.dustEverySec; const s = D.r() < 0.5 ? -1 : 1; D.burst(D.r() < 0.6 ? kind : 'dust', [b.x + s * b.w / 2, b.top - 1 - D.r() * 6, b.z + D.r.range(-b.d / 2, b.d / 2)], { scale: 2 }); });
}

// The narrow tower: telescoping iron stages driven by great gears.
function tower(D) {
  const b = D.city.get('lift'), w = b.w, d = b.d;
  const stage = (k, h, i) => D.part(g => {
    const W = w * k, Dd = d * k;
    g.m(i % 2 ? 'brickDark' : 'iron'); g.cb(0, -h, 0, W - 0.6, h - 0.3, Dd - 0.6, { skip: 'd' });
    g.m(i % 2 ? IRON : RUSTY);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cb(sx * (W / 2 - 0.3), -h, sz * (Dd / 2 - 0.3), 0.6, h, 0.6);
    for (let y = -h + 0.5; y < -0.5; y += 4) { g.cb(0, y, 0, W, 0.4, Dd, { bev: 0 }); if (!g.min) for (const s of [-1, 1]) { truss(g, [-W / 2 + 0.6, y + 0.4, s * (Dd / 2 - 0.15)], [W / 2 - 0.6, y + 0.4, s * (Dd / 2 - 0.15)], [-W / 2 + 0.6, y + 4, s * (Dd / 2 - 0.15)], [W / 2 - 0.6, y + 4, s * (Dd / 2 - 0.15)], 3, 0.12, { x: true }); truss(g, [s * (W / 2 - 0.15), y + 0.4, -Dd / 2 + 0.6], [s * (W / 2 - 0.15), y + 0.4, Dd / 2 - 0.6], [s * (W / 2 - 0.15), y + 4, -Dd / 2 + 0.6], [s * (W / 2 - 0.15), y + 4, Dd / 2 - 0.6], 4, 0.12, { x: true }); } }
    g.m(glow(0xff9a40, 2.5)); for (const s of [-1, 1]) for (let y = -h + 2.5; y < -1; y += 8) { g.cb(s * (W / 2 - 0.28), y, 0, 0.05, 0.25, Dd * 0.5); g.cb(0, y, s * (Dd / 2 - 0.28), W * 0.5, 0.25, 0.05); }
    if (i === 0) {
      g.m('iron'); g.cb(0, -0.4, 0, w, 0.4, d);
      g.m('bronze#6a5a38'); for (const s of [-1, 1]) { g.cb(s * (w / 2 - 0.15), 0, 0, 0.2, 0.02, d, { bev: 0 }); g.cb(0, 0, s * (d / 2 - 0.15), w, 0.02, 0.2, { bev: 0 }); }
      g.m(IRON); railing(g, [[w / 2 - 0.1, 0, d / 2 - 0.1], [w / 2 - 0.1, 0, -d / 2 + 0.1]], { gap: 0.4, mid: true }); railing(g, [[-w / 2 + 1.5, 0, d / 2 - 0.1], [w / 2 - 0.1, 0, d / 2 - 0.1]], { gap: 0.4, mid: true });
      for (const [sx, sz] of [[1, 1], [1, -1]]) { g.m(IRON); g.cb(sx * (w / 2 - 0.2), 0, sz * (d / 2 - 0.2), 0.25, 3, 0.25); g.m(glow(AMBER, 6)); g.ball(sx * (w / 2 - 0.2), 3.15, sz * (d / 2 - 0.2), 0.16); g.halo(sx * (w / 2 - 0.2), 3.15, sz * (d / 2 - 0.2), 2, AMBER, 0.25); }
      g.m(IRON); truss(g, [w / 2 - 0.2, 3, -d / 2 + 0.2], [w / 2 - 0.2, 3, d / 2 - 0.2], [w / 2 - 0.2, 3.6, -d / 2 + 0.2], [w / 2 - 0.2, 3.6, d / 2 - 0.2], 10, 0.08);
    }
  }, D.root, { at: [b.x, b.top, b.z], shadow: i === 0, subs: { brick: 'paint' } });
  const S3 = [stage(1, 16, 0), stage(1.12, 16, 1), stage(1.25, 20, 2)];
  S3.forEach(s => D.cull(s, [b.x, 35, b.z], 100));
  D.light([2, 3.5, 0], { parent: S3[0], color: AMBER, intensity: 25, range: 14 });
  const wheels = [[w / 2 + 0.25, -5, 0, H, 2.6], [0, -5, d / 2 + 0.25, 0, 2.2], [w / 2 + 0.3, -9, 2.6, H, 1.5]].map(([x, y, z, yaw, r]) => {
    const p = D.part(g => { g.m('bronze#7a6440'); gear(g, r, 0.35, Math.round(r * 8)); }, S3[0], { at: [x, y, z], shadow: false }); p.rotation.order = 'YXZ'; p.rotation.y = yaw; return p;
  });
  D.tick((dt, t) => {
    S3[0].position.set(b.x + tremor(t, 5, b.moving * live.shake), b.top, b.z);
    S3[1].position.y = Math.max(16, b.top - 12 - (b.top - 30) * 0.3); S3[2].position.y = 20;
    wheels.forEach((p, i) => { p.rotation.z = b.h * T.gearRadPerM * (i === 2 ? -1.7 : 0.6); });
  });
  puffs(D, b);
}

// The stack that grows like a beanstalk: courses of brick screw upward out of one another.
function chimney(D) {
  const b = D.city.get('chimney'), w = b.w, d = b.d;
  const cap = D.part(g => {
    g.m('brick'); g.cb(0, -3, 0, w - 1.2, 2.2, d - 1.0);
    for (let i = 0; i < 5; i++) { const k = (i + 1) / 5; g.m(i === 4 ? 'brickDark' : 'brick'); g.cb(0, -1.6 + i * 0.28, 0, lerp(w - 1.2, w, k), 0.28, lerp(d - 1, d, k), { bev: 0 }); }
    g.m('paint#3e3a34'); g.cb(0, -0.2, 0, w, 0.2, d, { bev: 0.03 });
    g.m('iron'); g.cb(0, 0, 0, 2.6, 0.012, 2.2, { bev: 0 });
    g.m(glow(0xff4a10, 0.5)); if (!g.min) for (let i = -5; i <= 5; i++) g.cb(i * 0.22, 0.012, 0, 0.04, 0.006, 1.8, { bev: 0 });
    g.m('iron'); for (const s of [-1, 1]) { g.cb(0, -1.9, s * (d / 2 - 0.48), w - 1.1, 0.2, 0.08, { bev: 0 }); g.cb(s * (w / 2 - 0.58), -1.9, 0, 0.08, 0.2, d - 0.9, { bev: 0 }); }
    
  }, D.root, { at: [b.x, b.top, b.z] });
  D.cull(cap, () => [b.x, b.top, b.z], 120);
  D.light([-2, 5, 4], { parent: cap, color: 0xd8c890, intensity: 22, range: 14, haze: 0 });
  const CH = 2, n = 30;
  const course = D.many(n, g => {
    g.m('brick'); g.extY(rrect(w - 1.4, d - 1.2, 0.5, 2), 0, CH, { caps: 'f' });
    g.m('brickDark'); g.extY(rrect(w - 1.25, d - 1.05, 0.55, 2), 0, 0.3, { caps: 'fb' });
    if (!g.min) { g.m('iron'); for (const s of [-1, 1]) g.cb(s * 1.2, 0.3, d / 2 - 0.58, 0.12, CH - 0.3, 0.06, { bev: 0 }); ladder(g, 0, 0, CH, -(d / 2 - 0.5)); }
  });
  D.cull(course.group, [b.x, 30, b.z], 120);
  let e = 0, last = -1, was = 0;
  D.tick((dt, t) => {
    e = damp(e, b.moving > 0.1 ? 1 : 0, 3, dt);
    cap.position.set(b.x + tremor(t, 9, e * live.shake), b.top, b.z);
    if (b.h === last && Math.abs(e - was) < 0.01) return; last = b.h; was = e;
    const topY = b.top - 2.6;
    for (let i = 0; i < n; i++) {
      const y = i * CH, over = topY - y;
      if (over < -CH) { course.set(i, b.x, -50, b.z, 0, 0, 0, 0.001); continue; }
      const k = clamp(over / 6, 0, 1), tw = (1 - smooth(k)) * e;   // the newest courses twist into place
      const s = 1 + (1 - i / n) * 0.12 - tw * 0.25;
      course.set(i, b.x, Math.min(y, topY - CH * 0.2), b.z, tw * 1.2 + Math.sin(i * 1.7) * 0.01, 0, 0, [s, 1, s]);
    }
    course.done();
  });
  puffs(D, b, 'crumble');
}

// Signs and furnaces among the neighbours.
function backdrop(D) {
  const g = D.geo();
  const put = (x, y, z, yaw, word, c, w = 14) => g.at(x, y, z, yaw, () => roofSign(g, D, word, w, w * 0.28, 3, { c }));
  const on = (id, word, c, yaw) => { const b = D.city.get(id); if (!b) return; b.crown = 'none'; b.keep = true; put(b.x, b.top, b.z, yaw, word, c, Math.min(16, Math.max(b.w, b.d) * 0.9)); };
  // choose steady neighbours near the course
  const near = D.city.list.filter(b => /^m/.test(b.id) && b.keep).sort((a, b) => Math.hypot(a.x - 8, a.z + 60) - Math.hypot(b.x - 8, b.z + 60));
  const words = [['AUTOMAT', '#ffb050'], ['ROOMS', '#ff6040'], ['DANCE', '#60e0c0'], ['FURNITURE', '#ffd070']];
  const used = [];
  for (const b of near) { if (used.length >= (D.lo ? 2 : 4)) break; if (used.some(u => Math.hypot(u.x - b.x, u.z - b.z) < 40)) continue; const [wd, c] = words[used.length]; used.push(b); on(b.id, wd, c, Math.atan2(8 - b.x, 25)); }
  // glow of the works far below, rising between the blocks
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 20 + (i % 7) * 12; g.halo(10 + Math.cos(a) * r, 8 + (i % 3) * 6, -60 + Math.sin(a) * r * 1.6, 22, i % 4 ? 0xffa040 : 0x80c0a0, 0.05, 0); }
  D.out(g, D.root, { shadow: false });
  if (D.hi) for (const [x, z] of [[-16, -36], [26, -40], [-4, -90]]) D.shaft([x, 0, z], { dir: [0.1, 1, 0.05], length: 70, radius: 9, radius0: 3, color: 0xffc070, intensity: 0.16 });
}
