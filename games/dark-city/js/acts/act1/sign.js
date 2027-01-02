// The Shell Beach sign: a cut-out board on a timber frame, its row of lamps and the arm that waves.
// Drawn with the bottom centre of the board at the origin, facing +Z.
import CUT from './signcut.js';
import { motion } from './set.js';
import { T } from './tune.js';
import { damp, lerp } from '../../core/util.js';

export { CUT };
export const TIMBER = ['wood', { color: 0x5a4a38, grime: 1.5, wear: 1.5 }];
export const TIMBER_DARK = ['wood', { color: 0x3a3026, grime: 1.5, wear: 1.5 }];
export const IRON = ['iron', { color: 0x3a3632, grime: 1.5 }];
export const RUST = ['rust', { color: 0x5a4030 }];
export const LAMPS = [-7.2, -4.3, -1.4, 1.5, 4.4, 7.3];
export const LAMP_Y = 9.6, LAMP_Z = 2.3;
const BULB = 0xffe2b0;

export function signFiles(s, o = {}) {
  const m = { alpha: 'cut', rough: 0.82, kind: 'paint', grime: 0.3, wear: 0.1, lit: o.lit ?? 0.12, emit: 0xfff0d8, or: 'woodPainted', mid: 2048, low: 1024, ...o };
  s.file('shellsign', m); s.file('shellarm', m);
}

// How much of the lamps' light falls on a point of the board.
const wash = (x, y) => {
  let v = 0;
  for (const lx of LAMPS) { const dx = (x - lx) / (1.5 + (LAMP_Y - y) * 0.28), dy = (LAMP_Y - y) / 7; v += Math.exp(-dx * dx) * Math.exp(-dy * dy * 1.6); }
  return 0.36 + 0.8 * Math.min(1.15, v);
};

// The painted board and its backing.
export function board(b, o = {}) {
  b.use(TIMBER_DARK); b.extrude(CUT.outline, 0.12, 0, 0, -0.13, { holes: CUT.holes });
  if (b.img('shellsign')) {
    const n = b.level > 1 ? 48 : 16, m = b.level > 1 ? 24 : 8;
    b.grid(n, m, (u, v) => { const x = (u - 0.5) * CUT.w, y = v * CUT.h; return [x, y, 0, o.even ? 1 : wash(x, y)]; }, { uv: [0, 0, 1, 1] });
  } else b.extrude(CUT.outline, 0.01, 0, 0, -0.01, { holes: CUT.holes });
  // the axle
  b.use(IRON); b.turn(CUT.pivot[0], CUT.pivot[1], -0.6, [[0.09, 0], [0.09, 0.85], [0, 0.85]], { seg: 10 });
}

// The arm about its pivot.
export function arm(b) {
  const [x, y, w, h] = CUT.arm;
  b.use(TIMBER_DARK); b.extrude(CUT.armCut, 0.1, 0, 0, -0.11);
  if (b.img('shellarm')) b.face(x + w / 2, y + h / 2, 0, w, h, { uv: [0, 0, 1, 1], k: 1.05, kb: 0.85 });
  else b.extrude(CUT.armCut, 0.01, 0, 0, -0.01);
  b.use(IRON); b.turn(0, 0, 0, [[0.08, 0], [0.08, 0.02], [0.045, 0.03], [0.04, 0.06], [0, 0.06]], { seg: 10 });
  // bracing on the back
  b.use(TIMBER); b.beam([0, 0, -0.15], [-1.8, 0.7, -0.15], 0.14, 0.08); b.beam([-1.8, 0.7, -0.15], [-2.4, 2.8, -0.15], 0.12, 0.08);
}

// Height of the board's upper edge at x.
export function topAt(x) {
  let top = 0; const O = CUT.outline;
  for (let i = 0; i < O.length; i++) { const a = O[i], c = O[(i + 1) % O.length]; if ((a[0] - x) * (c[0] - x) <= 0 && a[0] !== c[0]) top = Math.max(top, a[1] + (c[1] - a[1]) * (x - a[0]) / (c[0] - a[0])); }
  return top;
}
// The frame behind the board, down to `foot` below it, and the lamps reaching over it.
export function frame(b, foot = 4, o = {}) {
  const posts = [-8.6, -5.8, -2.9, 0, 2.9, 5.8, 8.6], back = o.back ?? 3.2, tops = posts.map(x => Math.min(topAt(x - 0.15), topAt(x + 0.15)) - 0.15);
  b.use(TIMBER_DARK);
  posts.forEach((x, i) => {
    const top = tops[i], hi = Math.min(top, 6.5);
    b.box(x, -foot, -0.25, 0.2, foot + top, 0.2, { grain: true, bev: 0.01 });
    b.beam([x, -foot, -back], [x, hi, -0.35], 0.16, 0.16, { bev: 0 });
    for (const y of [0.5, 3.2]) { const zb = -back + (back - 0.35) * ((y + foot) / (hi + foot)); b.beam([x, y, -0.3], [x, y, zb], 0.12, 0.12, { bev: 0 }); }
  });
  for (const y of [0.3, 1.9, 3.5, 4.8]) b.box(0, y, -0.4, 17.6, 0.16, 0.1, { grain: true, bev: 0 });
  b.box(0, -0.25, -0.2, 18.4, 0.25, 0.3, { grain: true });
  if (b.level) for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i], c = posts[i + 1];
    for (const [y0, y1] of [[-foot, 0.3], [0.3, 3.5], [3.5, Math.min(tops[i], tops[i + 1])]]) { if (y1 - y0 < 1) continue; b.beam([a, y0, -0.5], [c, y1, -0.5], 0.1, 0.06, { bev: 0 }); if (b.level > 1) b.beam([c, y0, -0.56], [a, y1, -0.56], 0.1, 0.06, { bev: 0 }); }
  }
  // lamps on goosenecks
  for (const x of LAMPS) {
    b.use(IRON); const y0 = Math.min(topAt(x), 6) - 0.6; b.tube([[x, y0, -0.45], [x, LAMP_Y - 0.4, -0.45], [x, LAMP_Y + 0.6, -0.1], [x, LAMP_Y + 0.75, LAMP_Z - 0.6], [x, LAMP_Y + 0.3, LAMP_Z]], 0.035, { n: 16, seg: 5 });
    b.at(x, LAMP_Y, LAMP_Z, 0, () => {
      b.use(['enamel', { color: 0x26302a }]); b.lathe(0, 0, 0, [[0.36, 0], [0.34, 0.03], [0.16, 0.2], [0.06, 0.3], [0, 0.32]], { seg: 14 });
      b.glow(BULB, 2.2); b.disc(0, 0.03, 0, 0.33, { up: true, back: true, seg: 14 });
      b.glow(BULB, 8); b.ball(0, 0.02, 0, 0.09, { seg: 8 });
    }, -0.75);
  }
  if (b.level) { b.use('rubber'); for (let i = 0; i < LAMPS.length - 1; i++) b.cable([LAMPS[i], LAMP_Y - 0.2, -0.45], [LAMPS[i + 1], LAMP_Y - 0.2, -0.45], 0.4, 0.015); }
}
export const lampGlows = (x, y, z, yaw = 0, s = 1) => LAMPS.map(lx => { const c = Math.cos(yaw), n = Math.sin(yaw), lx2 = lx * s, lz = (LAMP_Z - 0.1) * s; return [x + lx2 * c + lz * n, y + (LAMP_Y - 0.05) * s, z - lx2 * n + lz * c, 1.6 * s, BULB, 1.2]; });

// The waving arm. thing.v drives it harder; the thing named by o.strike swings it down through the blow and o.dim darkens the lamps.
export const wavingArm = (s, o = {}) => s.piece(arm, { dyn: true, then: (g, c) => {
  let ph = 0.6, k = 0, hit = 0;
  const lay = () => {
    const th = c.thing, idle = Math.sin(ph) * T.armIdleRad * (0.4 + 0.6 * motion(c));
    const wild = T.armDriveMidRad + Math.sin(ph) * T.armDrivenRad;
    let a = lerp(idle, wild, k);
    a = lerp(a, T.armStrikeRad, hit);
    g.rotation.z = a;
    g.rotation.y = 0.08 * k + 0.1 * hit;
    g.position.z = 0.25 * k + 0.3 * hit;
    if (th) th.angle = a;
  };
  lay();
  return { update(dt) {
    const th = c.thing, v = th ? th.v : 0;
    k = damp(k, v, 4, dt); hit = (o.strike && c.game.things[o.strike]?.v) || 0;
    if (!c.game.frozen) ph += dt * lerp(T.armIdleRadPerSec, T.armDrivenRadPerSec, k);
    lay(); o.each?.(k, ph);
  } };
} });
