// Skirmish fields. Each is mirrored through its centre so neither side has the better sky.
import { World, trunk, onTrunk, trunkN, shelf, rock, pond, clump, slab, branch, grow } from './world.js';
import { add, madd, rng, qlook, qi, qaxis, norm, sub } from './math.js';

export const TEAMS = [
  { id: 'carther', name: 'Carther States', short: 'Carther', color: '#7fd65a', call: 'c_' },
  { id: 'london', name: 'London Tree Navy', short: 'Navy', color: '#5ab4ff', call: 'l_' },
];

/** Base layout around a stand. `f` points at the enemy, `s` sideways. */
function base(w, team, at, f, s) {
  const P = (a, b, c) => [at[0] + f[0] * a + s[0] * b, at[1] + c, at[2] + f[2] * a + s[2] * b];
  const q = qlook(f);
  slab(w, P(0, 0, -7), [16, 1.5, 16], q, { kind: 'deck', team });
  w.prop('stand', P(0, 0, -5.5), { team, q });
  const B = {
    stand: P(0, 0, 0), f,
    gen: P(-14, 22, -14), station: P(-4, -10, 0), pad: P(10, 34, 10),
    turrets: [P(14, -24, 14), P(14, 26, -8)],
    spawns: [P(-6, -12, 6), P(-6, 12, 6), P(4, 0, 14), P(-10, 0, 8), P(8, -14, 2), P(8, 14, 2), P(0, 20, 12), P(0, -20, 12)],
    guard: [P(30, -20, 10), P(30, 20, -5), P(45, 0, 25)],
  };
  slab(w, P(-14, 22, -22), [8, 1, 8], q, { kind: 'deck', team });
  w.prop('station', P(-4, -10, -5.5), { team, q });
  w.prop('pad', P(10, 34, 3), { team, q });
  for (const t of B.turrets) w.prop('mast', t, { team, q });
  return B;
}

const mirror = p => [-p[0], p[1], -p[2]];

function citadel() {
  const w = new World({ radius: 430, center: [0, 0, 0] }), r = rng(11);
  const tr = trunk(w, 0, 0, 70, -3000, 3000);
  w.bases = [0, 1].map(t => { const k = t ? -1 : 1; return base(w, t, [0, 0, 170 * k], [0, 0, -k], [k, 0, 0]); });
  for (const t of [0, 1]) {
    const a = t ? -Math.PI / 2 : Math.PI / 2;
    w.prop('struts', onTrunk(tr, a, -8, 0), { n: trunkN(a), len: 90 });
    for (let i = 0; i < 6; i++) shelf(w, tr, a + 0.55 + i * 0.38, -90 + ((i * 53) % 170), 16 + (i % 3) * 7, { kind: i % 2 ? 'fan' : 'ledge' });
    for (let i = 0; i < 4; i++) grow(w, tr, i % 2 ? 'parasol' : 'podbush', a + 0.8 + i * 0.5, 60 - i * 45, 10 + i * 2);
    w.prop('cable', onTrunk(tr, a + 1.2, 0, 14), { len: 900 });
    w.prop('hut', onTrunk(tr, a - 0.25, 30, 16), { n: trunkN(a), team: t });
  }
  const half = [[150, 60, 40, 18], [210, -50, -30, 24], [120, -110, 90, 14], [250, 90, 80, 16]];
  for (const [x, y, z, s] of half) { rock(w, [x, y, z], s, { seed: r.int(0, 99) }); rock(w, mirror([x, y, z]), s, { seed: r.int(0, 99) }); }
  pond(w, [190, 0, 110], 26); pond(w, mirror([190, 0, 110]), 26);
  w.lanes = [[150, 40, 0], [-150, -40, 0], [230, -20, 0], [-230, 30, 0]];
  return w;
}

function drift() {
  const w = new World({ radius: 420 }), r = rng(23);
  w.bases = [0, 1].map(t => { const k = t ? -1 : 1; return base(w, t, [0, 0, 210 * k], [0, 0, -k], [k, 0, 0]); });
  for (const t of [0, 1]) { const k = t ? -1 : 1; rock(w, [0, -38, 215 * k], 34, { seed: 5 + t }); }
  pond(w, [0, -130, 0], 55);
  const rocks = [[90, 30, 60, 22], [-100, -20, 80, 26], [40, 90, 110, 14], [-60, -90, 120, 16], [170, -40, 20, 20], [-20, 60, -130, 12]];
  for (const [x, y, z, s] of rocks) for (const p of [[x, y, z], mirror([x, y, z])]) rock(w, p, s, { seed: r.int(0, 99) });
  const slabs = [[130, 70, 120, 0.4], [-150, 40, 40, 1.9], [60, -70, 70, 2.6]];
  for (const [x, y, z, a] of slabs) for (const [p, b] of [[[x, y, z], a], [mirror([x, y, z]), a + Math.PI]]) slab(w, p, [22, 2, 12], qlook([Math.cos(b), 0.5, Math.sin(b)]), { kind: 'slab' });
  for (const p of [[-190, 80, 130], [200, 20, 150]]) { clump(w, p, 26, { seed: 3 }); clump(w, mirror(p), 26, { seed: 4 }); }
  w.lanes = [[0, 0, 0], [120, 0, 0], [-120, 10, 0], [0, 100, 0]];
  return w;
}

function grove() {
  const w = new World({ radius: 430 }), r = rng(37);
  w.bases = [0, 1].map(t => { const k = t ? -1 : 1; return base(w, t, [0, 0, 220 * k], [0, 0, -k], [k, 0, 0]); });
  for (const t of [0, 1]) { const k = t ? -1 : 1; clump(w, [0, -40, 225 * k], 38, { seed: 8 + t }); }
  const trees = [[80, 70, 26], [-110, 110, 20], [0, 0, 0]].slice(0, 2);
  for (const [x, z, s] of trees) for (const k of [1, -1]) {
    const tr = trunk(w, x * k, z * k, s, -3000, 3000, { young: true });
    for (let i = 0; i < 5; i++) { const a = i * 1.3 + k; shelf(w, tr, a, -100 + i * 48, 12 + (i % 2) * 6); }
    grow(w, tr, 'parasol', 2 + k, 30, 12);
  }
  for (const [x, y, z, s] of [[-60, 40, 20, 24], [150, -60, 140, 22], [-10, -100, 90, 18], [170, 80, 10, 16]]) for (const p of [[x, y, z], mirror([x, y, z])]) clump(w, p, s, { seed: r.int(0, 99), bloom: true });
  for (const k of [1, -1]) branch(w, [-160 * k, -40, 60 * k], [-40 * k, -70, 150 * k], 7, 4);
  pond(w, [0, 120, 0], 30);
  w.lanes = [[0, 0, 0], [20, -60, 0], [-180, 20, 0], [180, 20, 0], [0, 70, 0]];
  return w;
}

export const ARENAS = [
  { id: 'citadel', name: 'The Citadel', blurb: 'Two docks on either side of London Tree. Skim the bark to outrun pursuit.', env: 'day', build: citadel },
  { id: 'drift', name: 'The Drift', blurb: 'Open sky around a great pond, strewn with rock and torn bark.', env: 'gold', build: drift },
  { id: 'grove', name: 'Bud Grove', blurb: 'Young trees and drifting jungle at dusk.', env: 'dusk', build: grove },
];
const built = [];
export function arena(i) {
  i = ((i % ARENAS.length) + ARENAS.length) % ARENAS.length;
  if (!built[i]) { built[i] = ARENAS[i].build(); built[i].env = ARENAS[i].env; built[i].id = ARENAS[i].id; }
  return built[i];
}
