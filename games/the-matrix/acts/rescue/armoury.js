// Layout of the Construct armoury: bays of steel racking packed with upright guns. Pure data shared by
// view/armoury.js and the build script that renders the distant bays (tests/the-matrix/rescue/art/racks.py).
import { rng } from '../../core/util.js';

// One bay, front toward +Z. `x` is where each row stands either side of the aisle.
export const BAY = { w: 1.8, h: 2.3, d: 0.5, x: 2.45, low: 0.1, high: 1.95 };
// Where the three display stands sit in front of the racks: [x, z].
export const STANDS = [[-1.5, 3], [1.5, 5.5], [-1.5, 8.5]];

// Guns are modelled standing on their butts at the origin, muzzle up, magazine toward +Z.
// [length, pitch between neighbours]
export const GUNS = {
  m16: [1.0, 0.1], ak: [0.92, 0.105], g3: [1.0, 0.1], shotgun: [1.0, 0.095], sniper: [1.08, 0.13], lmg: [1.0, 0.18],
  mp5: [0.68, 0.095], uzi: [0.47, 0.085], pistol: [0.2, 0.075],
};
const LONG = ['m16', 'ak', 'g3', 'shotgun', 'ak', 'm16', 'g3', 'shotgun', 'sniper', 'm16', 'ak', 'lmg'];

// Kinds of bay. 0 and 1: long guns standing below and hanging above. 2: submachine guns in three ranks.
// 3: a board of pistols over long guns.
export const KINDS = 4;

// Everything in one bay: [{gun, x, y, z, yaw, tilt, roll, s, back}] (turned by tilt about X, roll about Z, then yaw about Y;
// `back` marks the rear rank, drawn only up close).
export function fill(kind, seed = kind * 17 + 3) {
  const r = rng(seed), out = [], span = BAY.w - 0.14;
  // A rank of guns. `hang` turns them muzzle down from y.
  const row = (gun, y, o = {}) => {
    const pitch = GUNS[gun][1] * (o.pitch || 1), n = Math.floor(span / pitch), x0 = -(n - 1) * pitch / 2, flip = o.hang ? Math.PI : 0;
    const one = (k, x, z, back) => out.push({ gun: k, x, y, z, yaw: (o.yaw ?? 0.55) + r.range(-0.1, 0.1) + (back ? 0.25 : 0), tilt: (o.tilt ?? -0.06) * (o.hang ? -1 : 1) + r.range(-0.015, 0.015), roll: flip, s: o.s || 1, ...(back ? { back } : {}) });
    for (let i = 0; i < n; i++) {
      const x = x0 + i * pitch;
      if (r() >= (o.gap ?? 0.04)) one(o.mix && r() < 0.2 ? o.mix : gun, x + r.range(-0.005, 0.005), (o.z ?? 0.1) + r.range(-0.01, 0.01));
      if (i < n - 1 && o.rear !== false) one(o.rear || gun, x + pitch / 2, (o.z ?? 0.1) - 0.2, true);
    }
  };
  const pick = l => l[Math.floor(r() * l.length)];
  const a = LONG[(kind * 2 + seed) % LONG.length]; let b = LONG[(kind * 3 + seed + 1) % LONG.length]; if (b === a || b === 'lmg') b = a === 'ak' ? 'g3' : 'ak';
  if (kind < 2) {
    row(a, BAY.low, { mix: r() < 0.5 ? pick(LONG.slice(0, 8)) : null, rear: pick(LONG.slice(0, 8)), z: 0.02, s: 1.1 });
    row(b, BAY.high + 0.2, { hang: true, z: 0.16, rear: pick(LONG.slice(0, 8)), yaw: 0.5, s: 1.1 });
  } else if (kind === 2) {
    row('mp5', BAY.low, { z: 0.04 });
    row(r() < 0.5 ? 'uzi' : 'mp5', 0.86, { z: 0.1, s: 0.95 });
    row('mp5', BAY.high + 0.25, { hang: true, z: 0.14 });
  } else {
    row(a, BAY.low, { rear: pick(LONG.slice(0, 8)) });
    for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) if (r() > 0.05) out.push({ gun: 'pistol', x: -0.72 + i * 0.225 + (j % 2) * 0.04, y: 1.38 + j * 0.22, z: 0.1, yaw: Math.PI / 2, tilt: 0, roll: -Math.PI / 2 + 0.15, s: 1.1 });
  }
  return out;
}
export const hasShelf = kind => kind === 2;
export const hasBoard = kind => kind === 3;

// Which bay stands where along one side.
export function bays(side, from, to) {
  const r = rng(side > 0 ? 91 : 37), out = [];
  for (let i = from; i < to; i++) {
    const v = r(), kind = v < 0.4 ? 0 : v < 0.78 ? 1 : v < 0.93 ? 2 : 3;
    out.push({ i, side, z: (i + 0.5) * BAY.w, kind, seed: Math.floor(r() * 3) + kind * 10 });
  }
  return out;
}
