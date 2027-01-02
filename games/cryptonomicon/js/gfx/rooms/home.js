// Lived-in detail for studies, hotel rooms, houses, cabins, offices, wards and bars.
import { M, P, G, PI, H, cloth, lathe, ring, cylz, tube, soft, curtain, brass, iron, chrome, black, fine } from './kit.js';
import { walls } from './fitout.js';
import { put, on, piece, plant } from './set.js';
import { SCANS } from './scans.js';
import { pic, lay } from './art.js';
import * as A from './pictures.js';
import * as Fu from './furniture.js';
import * as Mc from './machines.js';
import { LIB, Batch } from '../build.js';

const nb = { bevel: 0 }, both = f => { f(-1); f(1); };

// Finds free stretches of wall and stands things against them.
function along(S, list, only = 'nswe') {
  if (!Fu.scans()) return;
  const cand = [];
  walls(S, (b, W) => { for (let x = -W.len / 2 + 0.8; x <= W.len / 2 - 0.8; x += 0.4) cand.push([W, x]); }, only);
  S.rr.shuffle(cand);
  const used = [];
  for (const [n, s = 1, topper] of list) {
    const [w, h, d] = SCANS[n].map(v => v * s);
    for (const [W, x] of cand) {
      if (Math.abs(x) + w / 2 > W.len / 2 - 0.2 || W.busy(x, w / 2 + 0.25, 0, Math.max(h, 1.2))) continue;
      const [px, pz] = W.world(x, d / 2 + 0.12);
      if (used.some(u => Math.hypot(u[0] - px, u[1] - pz) < u[2] + w / 2 + 0.4)) continue;
      if (!S.free(...W.world(x, Math.max(d / 2 + 0.12, 0.75)), 0.45) || !S.free(...W.world(x, d + 0.8), 0.5)) continue;
      if (Math.hypot(px - S.spawn.x, pz - S.spawn.z) < 2.2) continue;
      put(S, n, px, pz, W.ry, s, { force: true }); used.push([px, pz, w / 2]);
      if (topper) topper(px, h, pz, W.ry);
      break;
    }
  }
}
// Hangs things on free wall above the furniture line.
function hang(S, n, w, y, fn, only = 'nswe') {
  const cand = [];
  walls(S, (b, W) => { for (let x = -W.len / 2 + 1; x <= W.len / 2 - 1; x += 0.5) if (!W.busy(x, w / 2 + 0.4, y - 0.7, y + 0.7)) cand.push([W, x]); }, only);
  S.rr.shuffle(cand); const used = [];
  for (const [W, x] of cand) {
    if (!n) break; if (used.some(u => u[0] === W.k && Math.abs(u[1] - x) < 2.5)) continue;
    used.push([W.k, x]); const [px, pz] = W.world(x, 0); S.b.at(px, y, pz, W.ry, fn); n--;
  }
}
const items = (S, ...names) => S.b.items.filter(i => names.includes(i.name));
const topOf = i => i.y + i.size[1] * i.s;
function fan(S, x, z) { if (!Fu.scans()) return; const y = S.ceil - 0.75; S.b.rod(iron(), [x, y + 0.5, z], [x, S.ceil, z], 0.02); on(S, 'r_fan', x, y, z, 0.4, 1); }
const lampOn = S => (x, y, z) => Fu.tablelamp(S.b, x, y, z, 1.1);
const vaseOn = (S, n = 'r_vase2', s = 1) => (x, y, z) => on(S, n, x, y, z, 0, s);

export function study(S) {
  const b = S.b, r = S.rr;
  for (const t of items(S, 'rtable')) { on(S, r() < 0.5 ? 'r_chess' : 'r_tea', t.x, topOf(t), t.z, r() * 3, 0.9); }
  along(S, [['r_console', 1, lampOn(S)], ['r_cabinet', 1], ['r_sidetable', 1.1, vaseOn(S, 'r_vase')]]);
  for (const d of items(S, 'desk40')) b.at(d.x, 0.79, d.z, d.ry, () => { b.at(-0.65, 0, -0.25, 0.3, () => A.books(b, r, false, 3)); });
  hang(S, 2, 1.2, 2.3, b => A.framed(b, S.deal(S.taste.art), 0, 0, 0.02, 0, 1.1, { style: S.taste.style }));
}
export function hotel(S) {
  const b = S.b;
  for (const t of items(S, 'r_nightstand')) Fu.tablelamp(b, t.x, topOf(t), t.z, 0.9);
  for (const t of items(S, 'rtable')) on(S, 'r_tea', t.x, topOf(t), t.z, 0.4, 0.8);
  along(S, [['r_sideboard', 0.8, (x, y, z, ry) => { b.raw('tv', x, y, z, ry, 1.3); }], ['r_plant', 1.4], ['r_sidetable', 1, vaseOn(S)]]);
  hang(S, 1, 0.8, 1.8, b => { if (Fu.scans()) Fu.scan(b, 'r_mirror', 0, -0.5, 0.03, 0, 1.4); });
  if (S.v.kind !== 'maps') hang(S, 1, 1.2, 2.0, b => A.framed(b, S.deal(S.taste.art), 0, 0, 0.02, 0, 1.1, { style: 'wood' }));
  fan(S, -2.5, 1.5);
}
export function house(S) {
  const b = S.b, r = S.rr, k = S.v.kind, old = S.era === 40;
  for (const t of items(S, 'rtable')) { if (k === 'hack') { lay(b, 'pizza', 0.4, 0.4, t.x, topOf(t) + 0.045, t.z); b.box(P(0xb8b0a0, 0.9), 0.4, 0.04, 0.4, t.x, topOf(t), t.z, nb); } else on(S, old ? 'r_tea' : 'r_plant3', t.x, topOf(t), t.z, 0.3, old ? 0.9 : 1.5); }
  if (k === 'hack') {
    along(S, [['r_shelves', 1], ['r_carton', 1.3, (x, y, z) => on(S, 'r_carton', x, y, z, 0.4, 1)], ['r_carton', 1.2, (x, y, z, ry) => on(S, 'r_boombox', x, y, z, ry, 0.9)], ['r_woodstool', 1.2, (x, y, z) => { b.box(P(0xd8c8a0, 0.7), 0.2, 0.3, 0.07, x, y, z, nb); pic(b, 'cereal', 0.2, 0.3, x, y, z + 0.037); }]]);
    hang(S, 4, 0.8, 1.9, b => A.pinned(b, S.deal(['p_ordo', 'p_chip', 'p_frac', 'cork']), 0, 0, 0, 0, 0.7, { off: 0.02 }));
    for (const t of items(S, 'longtable')) { on(S, 'r_projector', t.x + 1.8, topOf(t), t.z, 1.2, 1); }
    if (fine()) for (let i = 0; i < 3; i++) tube(b, P(i ? 0x151515 : 0x2a4a8a, 0.6), [[-5.8, 0.02, -3.5 + i * 0.1], [-4, 0.02, -1 + i * 0.2], [-1, 0.02, 1.5 + i * 0.1], [0.5, 0.02, 2.3 + i * 0.1]], 0.012, { n: 16 });
    return;
  }
  if (k === 'care') { along(S, [['r_wheelchair', 1], ['r_nightstand', 1, lampOn(S)], ['r_plant2', 1.3], ['r_commode', 1, vaseOn(S, 'r_vase')]]); }
  else if (old) along(S, [['r_cabinet', 1], ['r_sidetable', 1.1, lampOn(S)], ['r_rocker', 1], ['r_plant2', 1.3]]);
  else along(S, [['r_plant', 1.5], ['r_plant2', 1.4], ['r_coffee2', 1.3, vaseOn(S, 'r_vase2', 0.8)], ['r_sidetable', 1, lampOn(S)]]);
  if (k === 'rich') { for (const [x, z] of [[-8, -6], [8, -6], [-8, 6]]) plant(S, x, z, 2); put(S, 'r_coffee', -5, -3.5, 0, 1); put(S, 'r_screen', 7.5, 5.5, -2.4, 1.3); }
  hang(S, 2, 1.2, k === 'rich' ? 3 : 2.0, b => A.framed(b, S.deal(S.taste.art), 0, 0, 0.02, 0, k === 'rich' ? 1.8 : 1.0, { style: S.taste.style }));
  if (old) hang(S, 1, 0.7, 1.8, b => { if (Fu.scans()) Fu.scan(b, 'r_mirror', 0, -0.45, 0.03, 0, 1.2); });
}
export function cabinwood(S) {
  const b = S.b, r = S.rr;
  along(S, [['r_chest', 1.1, (x, y, z, ry) => on(S, 'r_thermos', x, y, z, ry, 1.2)], ['r_cupboard', 1, (x, y, z, ry) => { on(S, 'r_kettle', x, y, z, ry, 1.1); }], ['r_woodstool', 1.1], ['r_bucket', 1]]);
  // firewood beside the hearth
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5 - (j >> 1); i++) cylz(b, Mc.timber(), 0.08, 0.5, 1.6 + i * 0.17 + (j % 2) * 0.08, 0.08 + j * 0.15, -4.15, { n: 7, k: r.range(0.7, 1.1) });
  S.solid(1.95, -4.15, 1, 0.5, 0, true);
  hang(S, 1, 1.4, 1.8, b => { b.box(Mc.timber(), 1.2, 0.1, 0.03, 0, 0.1, 0.015, nb); Mc.coat(b, -0.3, 0.15, 0.02, 0x5a5040); Mc.coat(b, 0.3, 0.15, 0.02, 0x3a4048); });
}
export function office(S) {
  const b = S.b, k = S.v.kind;
  if (k === 'flat') {
    b.box(P(0xc8c8c0, 0.4), 0.82, 0.02, 0.82, -5, 1.25, 4, nb); b.box(chrome(), 0.04, 0.4, 0.03, -4.58, 0.8, 3.7, nb);
    pic(b, 'cereal', 0.2, 0.3, 1.4, 0.91, 1.442);
    for (let i = 0; i < 4; i++) { b.box(M.oak, 0.4, 0.7, 0.6, -5.3, 1.6, 1.3 + i * 0.62); }
    b.box(M.steel, 0.45, 0.02, 0.5, -5.1, 0.95, 2.6, nb); tube(b, chrome(), [[-5.35, 0.95, 2.6], [-5.35, 1.2, 2.6], [-5.15, 1.18, 2.6]], 0.015, { n: 6 });
    fan(S, 1.5, -1.5); along(S, [['r_plant2', 1.2], ['r_carton', 1.1]]);
    return;
  }
  along(S, [['r_plant', 1.4], ['r_plant', 1.3], ['r_shelves', 1], ['r_carton', 1.2]]);
  // water cooler and copier
  const spot = (w, d, fn) => { for (const [x, z, ry] of [[-3, 6.1, PI], [3, 6.1, PI], [-1.5, 6.1, PI], [5, 6.1, PI], [-7.5, 0, H]]) if (piece(S, x, z, ry, [w, 1.4, d], fn)) return; };
  spot(0.4, 0.4, b => { b.box(P(0xc8c8c0, 0.4), 0.35, 1.0, 0.35); lathe(b, P(0x6a90b0, 0.1, 0.3), [[0.04, 0], [0.14, 0.1], [0.14, 0.4], [0.1, 0.45], [0, 0.45]], 0, 1.0, 0); });
  spot(1.0, 0.7, b => { b.box(P(0xb0aa98, 0.5), 0.9, 0.9, 0.65); b.box(P(0x3a3a3a, 0.5), 0.8, 0.06, 0.55, 0, 0.9, 0); b.box(P(0xb0aa98, 0.5), 0.3, 0.03, 0.3, 0.6, 0.7, 0, nb); });
  // partitions behind the desks
  for (const d of items(S, 'desk')) b.at(d.x, 0, d.z, d.ry, () => { const c = cloth(k === 'gov' ? 0x6a7080 : 0x7a8480, 0.16); b.box(c, 2.3, 1.4, 0.06, 0, 0, -0.55); b.box(M.steel, 2.32, 0.03, 0.08, 0, 1.4, -0.55, nb); A.pinned(b, 'printout', 0.7, 1.15, -0.52, 0, 0.22); A.pinned(b, 'doc', -0.75, 1.18, -0.52, 0, 0.22, { tilt: 0.05 }); });
  hang(S, 1, 0.6, 2.4, b => A.wallclock(b, 0, 0, 0.01, 0, 0.22), 'es');
  hang(S, 2, 1.3, 1.8, b => (k === 'gov' ? A.framed(b, S.deal('modern'), 0, 0, 0.02, 0, 1.2, { style: 'wood' }) : A.pinned(b, S.deal(['cork', 'p_chip', 'p_ordo']), 0, 0, 0, 0, 0.9, { off: 0.02 })), 'es');
  if (k !== 'gov') b.at(2, 0, 6.49, PI, () => A.screenbox(b, 'g_epi', 1.8, 0, 0, 2.5, 0.05, 0, { mode: 'lit', k: 1, d: 0.04 }));
}
export function hospital(S) {
  const b = S.b, r = S.rr, white = Fu.enamel(0xe0e4e0, 0.4), c = cloth(0xa8c8c0, 0.3);
  if (S.v.kind === 'clinic') {
    b.at(0, 0, -4.49, 0, () => { A.pinned(b, 'eyechart', -1.5, 1.6, 0, 0, 0.4); A.screenbox(b, 'xray', 0.9, 0.6, 1.5, 1.7, 0.06, 0, { k: 0.5 }); });
    along(S, [['r_wheelchair', 1], ['r_plant2', 1.2], ['r_cupboard', 1]]);
    return;
  }
  for (let i = 0; i < 5; i++) both(s => {
    const z = -7 + i * 3.4;
    if (i < 4) { b.rod(chrome(), [s * 5.5, 2.9, z + 1.7], [s * 2.8, 2.9, z + 1.7], 0.015); b.rod(chrome(), [s * 2.8, 2.9, z + 1.7], [s * 2.8, S.ceil, z + 1.7], 0.012); curtain(b, c, r.range(1.0, 2.4), 2.5, s * 4.3, 0.38, z + 1.7, { amp: 0.05, two: true }); }
    b.at(s * 5.1, 0, z + 1.1, -s * H, () => { b.box(white, 0.5, 0.75, 0.45, 0, 0.08, 0); b.box(white, 0.54, 0.03, 0.49, 0, 0.83, 0, nb); Fu.drawers(b, white, 0.44, 0.2, 1, 0, 0.6, 0.225, 'steel'); b.box(white, 0.42, 0.42, 0.02, 0, 0.13, 0.23, { k: 0.95 }); Fu.mug(b, 0.1, 0.86, 0); if (r() < 0.4) on(S, 'r_vase2', s * 5.1, 0.86, z + 1.0, 0, 0.6); });
    if ((i + (s > 0 ? 1 : 0)) % 3 === 0) { const x = s * 4.9, zz = z - 0.9; b.cyl(chrome(), 0.015, 1.9, x, 0, zz, { n: 6 }); b.cyl(chrome(), 0.2, 0.03, x, 0.03, zz, { n: 5 }); b.box(chrome(), 0.3, 0.02, 0.02, x, 1.9, zz, nb); soft(b, P(0xc8d0c0, 0.2), 0.12, 0.2, 0.04, x + 0.12, 1.65, zz, { r: 0.02, n: 2 }); }
    b.box(P(0x6a5040, 0.7), 0.02, 0.3, 0.24, s * 3.05, 0.5, z, nb); b.at(s * 3.035, 0, z, -s * H, () => pic(b, 'doc', 0.2, 0.26, 0, 0.52, 0));
  });
  b.at(0, 0, -8.99, 0, () => { A.screenbox(b, 'g_ward', 1.4, 0, 0, 2.8, 0.05, 0, { mode: 'lit', k: 1, d: 0.04 }); A.wallclock(b, 1.8, 2.6, 0.01, 0, 0.22); A.pinned(b, 'eyechart', -1.8, 1.7, 0, 0, 0.4); });
  put(S, 'r_wheelchair', 2.2, -6.5, -0.6, 1);
}
export function bar(S) {
  const b = S.b, r = S.rr, k = S.v.kind;
  if (k === 'japan') {
    for (const [x, z] of [[-3.5, -2], [3.5, -2], [-3.5, 2.5], [3.5, 2.5]]) {
      b.rod(black(), [x, 2.9, z], [x, S.ceil, z], 0.01);
      lathe(b, G(0xff7040, 1.6), [[0.14, 0], [0.24, 0.1], [0.28, 0.3], [0.24, 0.5], [0.14, 0.6]], x, 2.3, z, { n: 16 });
      for (const y of [2.27, 2.9]) b.cyl(black(), 0.15, 0.04, x, y, z, { n: 12 });
      if (fine()) for (let i = 1; i < 6; i++) ring(b, P(0x5a1a10, 0.8), 0.14 + 0.14 * Math.sin(i / 6 * PI) + 0.005, 0.006, x, 2.3 + i * 0.1, z, { flat: true, n: 16, m: 3 });
      for (const a of [-0.5, 0.5]) both(c => soft(b, cloth(0x404a80, 0.14), 0.6, 0.08, 0.6, x + a, 0, z + c, { r: 0.035, puff: 0.02, n: 3 }));
      on(S, 'r_tea', x, 0.46, z, 0, 0.6);
    }
    hang(S, 3, 0.8, 1.8, b => A.hanging(b, S.deal(['scroll', 'scroll2', 'callig', 'ink']), 0, 0, 0.02, 0, 0.6, { h: 1.5 }), 'ws');
    along(S, [['r_screen', 1.1], ['r_plant2', 1.3]], 'ws');
    b.at(-6.49, 0, 3.5, H, () => A.screenbox(b, 'g_jp', 1.4, 0, 0, 2.6, 0.05, 0, { mode: 'glow', k: 0.5, d: 0.05 }));
    return;
  }
  for (const t of items(S, 'barcounter')) for (let i = 0; i < 4; i++) { const x = t.x + r.range(-1.8, 1.8); if (r() < 0.7) Fu.glass(b, x, 1.115, t.z + r.range(0, 0.3)); else Fu.bottle(b, r, x, 1.115, t.z - 0.1); }
  // taps
  for (let i = 0; i < 4; i++) { const x = 0.4 + i * 0.18; b.cyl(brass(), 0.02, 0.3, x, 1.115, -4.1, { n: 8 }); b.cyl(P([0x1a1a1a, 0x7a1a14, 0xc8b890, 0x2a4a2a][i], 0.3), 0.025, 0.16, x, 1.4, -4.1, { n: 8, r2: 0.03 }); }
  b.at(1, 0, -5.99, 0, () => A.screenbox(b, 'g_bar', 1.6, 0, 0, 3.0, 0.05, 0, { mode: S.era === 90 ? 'glow' : 'lit', k: S.era === 90 ? 0.6 : 1, d: 0.05 }));
  hang(S, 1, 0.7, 1.75, b => { if (Fu.scans()) Fu.scan(b, 'r_darts', 0, -0.3, 0.03, 0, 1.3); }, 'es');
  hang(S, 1, 0.8, 1.8, b => A.framed(b, 'menu', 0, 0, 0.02, 0, 0.8, { style: 'wood' }), 'es');
  hang(S, 2, 1.0, 2.0, b => (S.era === 90 ? A.pinned(b, S.deal(['p_dance', 'p_frac', 'p_chip']), 0, 0, 0, 0, 0.7, { off: 0.02 }) : A.framed(b, S.deal(S.taste.art), 0, 0, 0.02, 0, 1.0, { style: 'wood' })), 'ews');
  if (k !== 'pub') { b.raw('wbarrel', -6.4, 0, -5.3, 0, 1.1); S.post(-6.4, -5.3, 0.45); }
}
export function tokyo(S) {
  const b = S.b;
  for (const x of [-5, 0, 5]) { const z = x ? 2 : -1; b.rod(black(), [x, 3.4, z], [x, S.ceil, z], 0.01); for (const y of [2.68, 3.4]) b.box(M.ebony, 0.46, 0.04, 0.46, x, y, z, nb); for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(M.ebony, 0.03, 0.72, 0.03, x + u * 0.21, 2.7, z + v * 0.21, nb); }
  put(S, 'r_screen', -5.5, 5, 2.6, 1.3); plant(S, 7, 5.2, 1.6); plant(S, -7.2, -5.2, 1.6);
  b.at(-2.5, 0, 5.99, PI, () => A.hanging(b, 'ink', 0, 2.1, 0.02, 0, 1.6));
  b.at(6, 0, 5.99, PI, () => A.hanging(b, 'callig', 0, 2.1, 0.02, 0, 0.7));
}

// Better stand-ins for the flat clutter scattered indoors.
export function clutter(k, b, r, S) {
  const sc = Fu.scans(), raw = (n, s = 1, x = 0, y = 0, z = 0, ry = 0) => { if (LIB.models.has(n)) Batch.prototype.put.call(b, n, x, y, z, ry, s); };
  switch (k) {
    case 'books': A.books(b, r, S.era === 90); return true;
    case 'stack': Mc.stack(b, r, 0, 0, 0, r.range(0.08, 0.25)); return true;
    case 'carton': if (sc) raw('r_carton', r.range(0.8, 1.2), 0, 0, 0, H); else Mc.archive(b, r, 0, 0, 0, 0, 0.4, 0.3, 0.32); return true;
    case 'cup': Fu.mug(b, 0, 0, 0, r.pick([0xc8c4b8, 0x8a3a2a, 0x3a5a7a])); return true;
    case 'bottle': Fu.bottle(b, r, 0, 0, 0); if (r() < 0.5) Fu.bottle(b, r, 0.12, 0, 0.05); return true;
    case 'candle': Fu.candlestick(b, 0, 0, 0, 0.7); return true;
    case 'toolbox': if (!sc) return false; raw('r_toolbox', 1.1); return true;
    case 'ammo': if (!sc) return false; raw('r_ammo', 1.4, 0, 0, 0, H); raw('r_ammo', 1.4, 0.05, 0, 0.2, H + 0.2); return true;
    case 'vase': if (!sc) return false; raw(r.pick(['r_vase', 'r_brassvase']), 1.1); return true;
    case 'pot': if (!sc) return false; raw('r_plant2', 1.1, 0, 0, 0, r() * 6); return true;
    case 'sacks': for (let i = 0; i < 3; i++) raw('sack', 1.1, (i % 2) * 0.1, (i >> 1) * 0.19, i === 1 ? 0.5 : 0, H + r.range(-0.2, 0.2)); return true;
    case 'planks': for (let i = 0; i < 3; i++) b.box(Mc.timber(), r.range(0.8, 1.4), 0.04, 0.16, r.range(-0.2, 0.2), i * 0.04, r.range(-0.2, 0.2), { ry: r.range(-0.5, 0.5), bevel: 0 }); return true;
    case 'logs': for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) cylz(b, Mc.timber(), 0.07, 0.45, (i - (3 - j) / 2) * 0.14, 0.07 + j * 0.12, 0, { n: 7 }); return true;
    case 'stones': for (let i = 0; i < 3; i++) raw('rock', r.range(0.12, 0.3), r.range(-0.4, 0.4), -0.03, r.range(-0.4, 0.4), r() * 6); return true;
    case 'bucket': if (!sc || S.era === 90) return false; raw('r_bucket', 0.9); return true;
    case 'bag': raw('case', 0.9); return true;
    case 'litter': for (let i = 0; i < 3; i++) b.at(r.range(-0.4, 0.4), 0.006 + i * 0.002, r.range(-0.4, 0.4), r() * 6, () => lay(b, r.pick(['doc', 'news', 'letter']), 0.2, 0.27, 0, 0, 0, { k: 0.6 })); return true;
    case 'cards': Mc.cardtray(b, 0.3); return true;
  }
  return false;
}
