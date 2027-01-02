// The plain steel door that forms in the brick at the end of the alley. Courses of brick turn over one after
// another from the middle outward and show steel on their backs; then the leaf swings in on a cold passage
// that falls away under the city.
import { THREE, seg, lin, inOut } from './lib/scene.js';
import { rng } from '../../core/util.js';
import * as W from './lib/works.js';
import { T } from './lib/tuning.js';

const PI = Math.PI;
export const HATCH = { w: 1.1, h: 2.4, depth: 9, formed: 0.55 };

// Thing `name` stands at the foot of the opening, facing out. Its value runs 0 brick, `formed` a shut door, 1 open.
export function hatch(S, name, o = {}) {
  const th = S.thing(name); if (!th) return;
  const { w, h, depth: D, formed } = HATCH, col = o.color || 0x30c8f0, r = rng(name), wallMat = o.wall || 'brick';
  const root = S.group(th.pos, null, th.yaw);
  S.palette({ alien: ['alienMetal', { color: 0x4a5654, clip: false, wet: 0 }], alienS: ['alienStone', { color: 0x3c4644, clip: false, wet: 0 }], hatchSteel: ['painted', { color: 0x5a5a48, seam: false, wear: 1.6, grime: 1.2, rough: 0.5 }] });
  const deep = S.lamp('hatchDeep', col, 1.5), grille = S.lamp('hatchGrille', 0x4a90e0, 1.1), seamG = S.lamp('hatchSeam', col, 1.6);

  // ---- beyond
  const way = S.part(m => {
    const hw = 1.5, top = 3.4, fall = z => (z > -2.6 ? 0 : (z + 2.6) * 0.42);
    m.use('alienS');
    m.flat(0, 0.005, -1.3, hw * 2, 2.6);
    m.quad([-hw, 0.005, -2.6], [-hw, fall(-D), -D], [hw, fall(-D), -D], [hw, 0.005, -2.6]);
    // inner face of the wall round the opening
    m.at(0, 0, -0.3, PI, () => W.wall(m, -hw, hw, 0, top, [[0, w, 0, h]], 0.01));
    m.wall(-hw, -0.3, -hw, -D, -3, top + 0.5).wall(hw, -D, hw, -0.3, -3, top + 0.5).flat(0, top + 0.4, -D / 2, hw * 2, D, { down: true });
    // ribs, each lower than the last
    for (let i = 0, z = -0.9; z > -D + 0.4; i++, z -= S.lo ? 1.4 : 0.95) {
      const y = fall(z), rr = hw - 0.12 - i * 0.03, pts = [[-rr, y - 0.2, z]];
      for (let j = 0; j <= 12; j++) { const a = PI - j / 12 * PI; pts.push([Math.cos(a) * rr, y + 1.7 + Math.sin(a) * rr * 1.05, z]); }
      pts.push([rr, y - 0.2, z]);
      m.use('alien').tube(pts, 0.11, { cuts: S.lo ? 10 : 20, n: 8 });
      if (S.hi) m.tube(pts.map(p => [p[0] * 0.93, p[1] - 0.06, p[2] - 0.16]), 0.035, { cuts: 16, n: 5 });
      m.glow(0xffffff, 0.35 + i * 0.12, 'hatchDeep');
      for (const s of [-1, 1]) for (let j = 0; j < 4; j++) m.box(s * (hw - 0.03), y + 0.7 + j * 0.32, z - 0.45, 0.04, 0.2, 0.34, { bev: 0 });
    }
    // rails running down
    m.use('alien');
    for (const s of [-0.45, 0.45]) { m.box(s, 0, -1.6, 0.06, 0.08, 2, { bev: 0 }); m.beam([s, 0.04, -2.6], [s, fall(-D) + 0.04, -D], 0.06, 0.08, { bev: 0 }); }
    for (let z = -0.8; z > -D; z -= 0.6) m.box(0, fall(z), z, 1.3, 0.03, 0.14, { bev: 0 });
    // pipes along the crown
    for (const s of [-0.5, 0, 0.5]) W.pipe(m, [[s, 3.25, -0.4], [s, 3.25, -2.6], [s, 3.25 + fall(-D), -D]], 0.06, { plain: S.lo });
    m.glow(0xffffff, 1.3, 'hatchDeep').face(0, fall(-D) + 1.6, -D + 0.05, hw * 2, 4);
    // reveals
    m.use('hatchSteel'); W.opening(m, [0, w, 0, h], 0, 0.3);
  }, { parent: root, shadow: false });
  // a cart waiting on the rails
  const cart = S.part(m => {
    m.use('alien').box(0, 0.15, 0, 1.1, 0.12, 1.4, { bev: 0.03 });
    for (const s of [-1, 1]) { m.box(s * 0.53, 0.27, 0, 0.05, 0.4, 1.4); m.tube([[s * 0.5, 0.6, 0.6], [s * 0.55, 1.3, 0], [s * 0.5, 0.6, -0.6]], 0.03, { cuts: 8 }); }
    m.box(0, 0.27, -0.68, 1.1, 0.5, 0.05);
    m.glow(0xffffff, 1.2, 'hatchDeep').box(0, 0.5, -0.64, 0.5, 0.06, 0.02);
  }, { parent: root, at: [0, 0.05, -3.4], shadow: false });
  cart.rotation.x = -0.38; cart.position.y = -0.8 * 0.42 + 0.05;

  // ---- the skin of brick while nothing shows
  const skin = S.part(m => { m.use(wallMat); W.face(m, -w / 2, w / 2, 0, h, 0, { ou: o.cx || 0 }); }, { parent: root });

  // ---- courses that turn
  const rows = S.tier(8, 14, 24, 30), cols = S.tier(2, 3, 5, 5), bh = h / rows, bw = w / cols, cells = [];
  for (let j = 0; j < rows; j++) {
    const off = j % 2 ? 0.5 : 0;
    for (let i = -1; i < cols; i++) {
      const a = Math.max(-w / 2, -w / 2 + (i + off) * bw), b = Math.min(w / 2, -w / 2 + (i + 1 + off) * bw); if (b - a < 0.02) continue;
      const x = (a + b) / 2, y = (j + 0.5) * bh;
      cells.push({ x, y, s: (b - a) / bw, d: clamp01(Math.hypot(x / w, (y - h * 0.55) / h) * 1.5 + r() * 0.12) });
    }
  }
  const bricks = S.many(m => {
    m.use(wallMat).box(0, -bh / 2, 0, bw, bh, 0.06, { bev: 0, skip: 'k' });
    m.use('hatchSteel').at(0, 0, -0.03, PI, () => m.face(0, 0, 0, bw, bh));
  }, cells.length, { parent: root });

  // ---- the leaf, hinged on the left
  const hinge = S.group([-w / 2 + 0.02, 0, -0.1], root);
  S.part(m => {
    const lw = w - 0.04, lh = h - 0.03, c = lw / 2;
    m.use('hatchSteel').box(c, 0.01, 0, lw, lh, 0.06, { bev: 0.008 });
    for (const s of [1, -1]) m.at(c, 0, s * 0.03, s > 0 ? 0 : PI, () => {
      m.use('hatchSteel');
      // pressed ribs and a kick plate
      for (let i = -3; i <= 3; i++) m.on(i * 0.13, 0.35, 0.03, 1.35, 0.008, { bev: 0.004 });
      m.on(0, 0.04, lw - 0.06, 0.26, 0.006, { bev: 0 });
      m.on(0, 1.86, 0.36, 0.24, 0.015);
      m.glow(0xffffff, s > 0 ? 1 : 0.5, 'hatchGrille').face(0, 1.98, 0.017, 0.28, 0.16);
      m.use('iron'); for (let i = -2; i <= 2; i++) m.on(i * 0.055, 1.9, 0.012, 0.16, 0.01, { z: 0.017, bev: 0 });
      m.on(0, 1.975, 0.28, 0.012, 0.01, { z: 0.017, bev: 0 });
      const hx = s * (lw / 2 - 0.1);
      m.use('brass').on(hx, 0.95, 0.06, 0.22, 0.012); m.rod([hx, 1.06, 0], [hx, 1.06, 0.06], 0.012); m.rod([hx, 1.06, 0.06], [hx - s * 0.12, 1.06, 0.06], 0.013, { cap: true });
    });
    m.use('iron'); for (const y of [0.3, 1.2, 2.1]) m.cyl(0, y, 0, 0.018, 0.14, { n: 8 });
  }, { parent: hinge });
  const jamb = S.part(m => {
    m.use('hatchSteel');
    for (const s of [-1, 1]) m.box(s * (w / 2 - 0.015), 0, -0.08, 0.04, h, 0.17, { bev: 0.005 });
    m.box(0, h - 0.035, -0.08, w + 0.01, 0.04, 0.17, { bev: 0.005 });
    m.use('iron').box(0, 0, -0.1, w, 0.015, 0.22, { bev: 0 });
  }, { parent: root });

  // ---- the hairline that lingers
  const trace = S.part(m => {
    m.glow(0xffffff, 1, 'hatchSeam'); const t = 0.006;
    for (const s of [-1, 1]) m.face(s * w / 2, h / 2, 0.004, t, h);
    m.face(0, h, 0.004, w, t);
  }, { parent: root, shadow: false });

  // ---- light
  const L = { parent: root, color: col, cast: false, bounce: false };
  const out = S.light(0, 1.9, -2.4, { ...L, target: [0.2, 0.4, 4], angle: 0.42, penumbra: 0.25, intensity: o.i ?? 40, range: 12, priority: 8, shadow: true, near: 0.3, vol: 0.6, haze: 0.3 });
  const inner = S.light(0.3, 2.4, -1.6, { ...L, intensity: 7, range: 5, priority: 4, haze: 0.4 });
  const far = S.light(0, -0.6, -D + 1.5, { ...L, intensity: 30, range: 9, priority: 3, min: 1, haze: 0.6 });
  const leak = S.light(0, 1.3, 0.35, { ...L, intensity: 2.5, range: 3, priority: 2, haze: 0, min: 1 });
  const sift = S.bare ? null : S.emit('dustFall', ...root.localToWorld(new THREE.Vector3(0, h, 0.08)).toArray(), { size: [w, 0, 0.1], rate: 0.8, on: false, warm: false });
  const nrm = [Math.sin(th.yaw), 0, Math.cos(th.yaw)];

  let last = -1;
  const apply = v => {
    const f = lin(v, 0, formed), open = inOut(lin(v, formed, 1)), on = v > 0.001;
    skin.visible = !on; bricks.show(on && f < 1); hinge.visible = jamb.visible = f >= 1; way.visible = cart.visible = on;
    if (on && f < 1) {
      cells.forEach((c, i) => {
        const k = inOut(lin(f, c.d * 0.6, c.d * 0.6 + 0.4)), bulge = Math.sin(k * PI);
        bricks.put(i, c.x, c.y, bulge * 0.07 - k * 0.1 - 0.03, k * PI, 0, 0, c.s, 1 - bulge * 0.12, 1);
      });
      bricks.done();
    }
    hinge.rotation.y = open * 1.45;
    out.k(seg(open, 0.05, 0.8)); inner.k(on ? 0.3 + 0.7 * open : 0); far.k(on ? 1 : 0);
    deep.dim(on ? 1 : 0); grille.dim(seg(f, 0.8, 1));
    sift?.set({ on: f > 0.02 && f < 0.98 });
  };
  S.on((dt, t) => {
    const v = th.show ? th.v : 0;
    if (v !== last) {
      if (last >= 0 && last < 0.03 && v >= 0.03 && v < 0.4) {
        const p = root.localToWorld(new THREE.Vector3(0, 1.3, 0.15)).toArray();
        S.burst('grit', p, { scale: 0.6, normal: nrm, exact: true });
        S.R.ripple?.({ pos: p, radius: 2.2, strength: 0.5 * S.motion, kind: 'ripple', dur: T.hatchFormSec });
      }
      last = v; apply(v);
    }
    const f = lin(v, 0, formed), s = S.val(o.seam || 'seam');
    trace.visible = s > 0.01 && v < 0.01; seamG.dim(s * (0.85 + 0.15 * Math.sin(t * 2.5)));
    leak.k(Math.max(s * 0.5, Math.sin(f * PI) * 0.8));
  });
  return root;
}
const clamp01 = v => Math.min(1, Math.max(0, v));
