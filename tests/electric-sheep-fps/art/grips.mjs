// Solves how the first-person hands close around each held item and bakes the result.
//   node tests/electric-sheep-fps/art/grips.mjs
// Uses the grip solver from games/hands-on. Output is in view space: -z forward, +x right.
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from '../../../games/skyspine/vendor/three.module.min.js';
import { parsePack } from '../../../games/hands-on/js/pack.js';
import { RigDef, pose, CH } from '../../../games/hands-on/js/rig.js';
import { Grasp, anchored } from '../../../games/hands-on/js/grip.js';
import { box, capsule } from '../../../games/hands-on/js/sdf.js';

const root = new URL('../../../games/electric-sheep-fps/', import.meta.url);
const b = readFileSync(new URL('assets/arm/arm.bin', root));
const def = new RigDef(parsePack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).meta);
const D = Math.PI / 180;

// A box tilted about x, in view space.
const tbox = (c, h, tilt = 0, r = 0.006) => (x, y, z) => {
  const dy = y - c[1], dz = z - c[2], s = Math.sin(tilt), k = Math.cos(tilt);
  return box(x - c[0], dy * k + dz * s, -dy * s + dz * k, h[0], h[1], h[2], r);
};
const U = (...f) => (x, y, z) => Math.min(...f.map(g => g(x, y, z)));
const r4 = a => Array.from(a, v => +v.toFixed(4));
const out = (g, extra = {}) => ({ p: r4(g.frame.pos.toArray()), q: r4(g.frame.quat.toArray()), f: r4(g.pose), ...extra });

// Right hand on a pistol grip. Model tilt rx>0 leans the top forward.
function trigger({ tilt = 0.28, w = 0.032, h = 0.11, d = 0.048, z = 0, body = [0.02, 0.045, 0.105, -0.06, 0.14], trig = [0.028, 0.05] }) {
  const grip = tbox([0, 0, -z], [w / 2, h / 2, d / 2], -tilt);
  const [bw, y0, y1, z0, z1] = body;
  const sdf = U(grip, tbox([0, (y0 + y1) / 2, -(z0 + z1) / 2], [bw, (y1 - y0) / 2, (z1 - z0) / 2]));
  const start = pose({ thumb: [10, 0, 10, 15, 10], index: [-4, 20, 30, 15], middle: [5, 15, 25, 12], ring: [12, 15, 25, 12], pinky: [18, 15, 25, 12], cup: 8 });
  // palm against the right side, fingers wrapping the front
  const frame = anchored([-0.004, -0.012, -0.072], [w / 2 + 0.002, -0.004, -z + 0.006], [-0.15, -0.12, -1], [1, 0.05, 0.12]);
  const g = new Grasp(def, sdf, frame, start);
  for (const i of [2, 3, 4]) g.wrap(i, { max: [90, 105, 75], rate: [0.8, 1.3, 0.9], squeeze: 0.002 });
  g.touch(1, [0.002, trig[0], -(trig[1] + 0.004)], [0, 0, 1], { field: grip });
  g.touch(0, [-w / 2 - 0.002, 0.022, -(z + 0.004)], [1, -0.3, 0], { field: grip });
  const pull = g.pose.slice(CH, 2 * CH); pull[3] += 10 * D; pull[4] += 8 * D;
  console.log('trigger', g.err);
  return out(g, { t: r4(pull) });
}

// Left hand, solved as a mirrored right hand and stored in mirrored space (x flipped).
function support(at, kind) {
  const c = [-at[0], at[1], -at[2]];
  const start = pose({ thumb: [10, 0, 10, 15, 10], index: [-5, 15, 25, 12], middle: [5, 15, 25, 12], ring: [12, 15, 25, 12], pinky: [18, 15, 25, 12], cup: 8 });
  let g;
  if (kind === 'post' || kind === 'can') {
    const r = kind === 'can' ? 0.025 : 0.018;
    const sdf = (x, y, z) => capsule(x, y, z, c[0], c[1] - 0.04, c[2], c[0], c[1] + 0.04, c[2], r);
    g = new Grasp(def, sdf, anchored([-0.004, -0.012, -0.075], [c[0] + r + 0.004, c[1] - 0.005, c[2] + 0.006], [-0.1, 0.25, -1], [1, -0.1, 0.1]), start);
    for (const i of [1, 2, 3, 4]) g.wrap(i, { max: [90, 105, 75], rate: [0.8, 1.3, 0.9], squeeze: 0.002 });
    g.touch(0, [c[0] - r, c[1] + 0.03, c[2] + 0.005], [1, 0, 0]);
  } else if (kind === 'bar') {
    const sdf = tbox(c, [0.03, 0.022, 0.08], 0, 0.012);
    g = new Grasp(def, sdf, anchored([-0.004, -0.012, -0.07], [c[0] + 0.012, c[1] - 0.028, c[2] + 0.01], [-0.85, 0.1, -0.5], [0.15, -1, 0.1]), start);
    for (const i of [1, 2, 3, 4]) g.wrap(i, { max: [85, 100, 70], rate: [0.9, 1.2, 0.9], squeeze: 0.002 });
    g.touch(0, [c[0] + 0.032, c[1] + 0.005, c[2] - 0.04], [-1, 0, 0]);
  } else { // sidearms are held in one hand; the other comes up under the grip only to reload
    const sdf = tbox([0, -0.07, 0], [0.018, 0.03, 0.024], -0.28, 0.008);
    g = new Grasp(def, sdf, anchored([-0.004, -0.012, -0.07], [0.022, -0.085, 0.01], [-0.3, 0.6, -0.75], [0.8, -0.6, 0.1]), start);
    for (const i of [1, 2, 3, 4]) g.wrap(i, { max: [70, 85, 55], rate: [0.8, 1.2, 0.9], squeeze: 0.002 });
    g.touch(0, [0.0, -0.06, 0.03], [0, 0, -1]);
    console.log(kind, g.err);
    return out(g, { reload: 1 });
  }
  console.log(kind, g.err);
  return out(g);
}

const G = {
  laser: { r: trigger({ body: [0.018, 0.045, 0.105, -0.06, 0.14] }), l: support([0, 0, 0], 'cup') },
  carbine: { r: trigger({ tilt: 0.3, body: [0.025, 0.05, 0.125, -0.14, 0.3], trig: [0.032, 0.05] }), l: support([0, 0.005, 0.26], 'post') },
  scatter: { r: trigger({ tilt: 0.3, body: [0.035, 0.045, 0.135, -0.12, 0.22], trig: [0.03, 0.05] }), l: support([0, 0.035, 0.3], 'bar') },
  stunner: { r: trigger({ tilt: 0.25, body: [0.022, 0.045, 0.105, -0.06, 0.16] }), l: support([0, 0, 0], 'cup') },
  revolver: { r: trigger({ tilt: 0.35, h: 0.105, d: 0.045, w: 0.034, z: -0.005, body: [0.013, 0.04, 0.1, -0.01, 0.09], trig: [0.025, 0.05] }), l: support([0, 0, 0], 'cup') },
  sweeper: { r: trigger({ tilt: 0.25, body: [0.035, 0.05, 0.13, -0.05, 0.17], trig: [0.032, 0.05] }), l: support([0, 0.015, 0.14], 'can') },
  open: r4(pose({ thumb: [-6, 0, -8, 4, 0], index: [6, -2, 6, 3], middle: [5, -4, 6, 3], ring: [3, -2, 7, 4], pinky: [0, 0, 8, 4], cup: 2 })),
  rest: r4(pose({ thumb: [6, 0, 10, 12, 12], index: [-4, 16, 22, 12], middle: [5, 20, 26, 14], ring: [11, 24, 30, 16], pinky: [17, 28, 32, 18], cup: 4 })),
  fist: r4(pose({ thumb: [25, 10, 35, 25, 30], index: [-6, 80, 98, 60], middle: [6, 82, 100, 60], ring: [13, 84, 100, 60], pinky: [19, 86, 100, 60], cup: 10 })),
  hold: r4(pose({ thumb: [15, 0, 20, 15, 12], index: [-5, 55, 75, 45], middle: [5, 58, 78, 45], ring: [12, 60, 80, 45], pinky: [18, 62, 80, 45], cup: 8 })),
};
writeFileSync(new URL('js/gfx/arm/grips.js', root), '// Generated by tests/electric-sheep-fps/art/grips.mjs\nexport const GRIPS = ' + JSON.stringify(G).replace(/,"(?=[a-z]+":)/g, ',\n"') + ';\n');
