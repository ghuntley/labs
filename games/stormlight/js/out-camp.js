// Warcamps: ranks of Soulcast barracks inside a crater wall, lumberyards, field camps and caravans.
import * as THREE from './three.js';
import { fb, gn, vn, ss, clamp, mixc } from './out-kit.js';
import { layLand, crag, upland } from './out-land.js';
import * as P from './out-props.js';
import { DRESS } from '../core/dress.js';
import { beasts, TAU, face, polar, ready, country, paintFor, around, gravel, buds, outcrops, stacks } from './out-field.js';


export async function warcamp(O) {
  const { W, L, R } = O, kind = O.kind || 'camp', camp = kind === 'camp' || kind === 'lumber';
  W.style = { fog: 0.85 };
  W.tint = new THREE.Color(W.site.tint || (kind === 'caravan' ? '#8a6a48' : ['#2c4c9a', '#2f6a3a', '#8a2a2a'][L.seed % 3]));
  const flag = mixc(W.tint, '#5a5048', 0.4).multiplyScalar(0.75);
  await ready(O, { cr: kind === 'caravan' ? '#7a7068' : '#8a7462', top: [0.16, 0.13, 0.1], topK: 0.35 });
  if (kind === 'arena') return arena(O, 36);

  // roads leave the muster ground between the barracks
  const a0 = R() * TAU, roads = [0, 1, 2, 3].map(i => a0 + (i / 4) * TAU + R.range(-0.2, 0.2));
  const roadD = (x, z) => { let best = 1e9; const d = Math.hypot(x, z); for (const a of roads) { const c = Math.cos(a), s = Math.sin(a), al = x * c + z * s; if (al < -4) continue; best = Math.min(best, Math.abs(-x * s + z * c + gn(al * 0.03, a * 9) * 5 * ss(10, 60, al))); } return best; };
  const rimR = 230;
  const h = country(O, { flat: camp ? 60 : 12, rise: camp ? 80 : 50, amp: camp ? 5 : 12, far: 420, mount: kind === 'caravan' ? 240 : 170, rough: 0.6,
    shape: (x, z, y, e, d) => {
      if (e > 0) y *= camp ? 1 : 1 - 0.8 * (1 - ss(3, 14, roadD(x, z))) * (1 - ss(80, 200, e));
      if (camp && d > rimR - 40) { // the crater the camp shelters in
        const a = Math.atan2(z, x), rr = rimR + gn(Math.cos(a) * 2 + O.seed, Math.sin(a) * 2) * 25, gap = ss(8, 30, roadD(x, z) + (Math.cos(a - roads[0]) > 0.9 || Math.cos(a - roads[2]) > 0.9 ? 0 : 99));
        const wall = ss(rr - 16, rr + 10, d) * (1 - ss(rr + 30, rr + 160, d) * 0.6);
        y += wall * gap * (6 + 30 * upland(x * 0.01, z * 0.01, O.seed, 4)) * (0.35 + 0.9 * vn(Math.cos(a) * 3 + 5, Math.sin(a) * 3));
      }
      return y;
    } });
  const paint = paintFor(O, (x, z, o) => {
    const rd = roadD(x, z), d = Math.hypot(x, z), n = fb(x * 0.06 + O.seed, z * 0.06, 3);
    o[0] = clamp(ss(0.05, 0.35, n) * 0.9 + ss(26, 40, d) * 0.35 - (1 - ss(2, 5, rd)) * 0.8, 0, 1) * (d < 12 ? 0.5 : 1);
    // twin ruts down each road, and trodden earth around the muster
    const rut = (1 - ss(0.2, 0.75, Math.abs(rd - 1.2))) * ss(5, 14, d);
    o[1] = clamp(rut * 0.9 + (1 - ss(1.5, 4, rd)) * 0.4 * ss(4, 14, d) + (1 - ss(0.3, 1.5, Math.abs(d - 27 + n * 3))) * 0.5 + ss(0.1, 0.5, fb(x * 0.12, z * 0.12 + 9, 3)) * 0.45, 0, 1);
    o[2] = rut * ss(0.45, 0.7, gn(x * 0.2, z * 0.2)) * 0.62;
  });
  for (let i = 0; i < 3; i++) { const [x, z] = polar(R() * TAU, R.range(10, 28)); paint.blot(2, x, z, R.range(1.0, 1.8), 0.68, { sx: 1.6, ry: R() * 3, rough: 0.6 }); }
  for (const s of L.solids) paint.blot(1, s.x, s.z, s.r + 2, 0.45);
  await layLand(O, { h, paint, floor: { a: 'dirt', b: 'ground', ca: [0.95, 0.95, 1.0], cb: [0.95, 0.95, 0.97], stain: [0.6, 0.54, 0.48], tile: 5 },
    land: { cr: kind === 'caravan' ? '#6e665e' : '#76624f', fog: 0.6, haze: [0, 100, 0.25], snow: [260, 0.7], rtile: 16 }, cover: (x, z) => 0.55 + fb(x * 0.02, z * 0.02, 2) });

  // the layout's own tents and stores, rebuilt
  for (const s of O.take('tent', 'pavilion', 'lumber')) {
    const g = O.g.at(s.x, 0, s.z, s.ry);
    if (s.model === 'tent') { P.tent(g, R, { w: 3.8, l: 4.4, h: 2.6, c: R.pick(['#a89878', '#9a8a70', '#b0a080']), trim: R() < 0.5 ? flag : null }); O.foot(s.x, s.z, 1.9, 2.2, s.ry, 0.5); g.in(2.6, 0, 1.2, 0.4, g => P.keg(g, 0, 0, 0)); }
    else if (s.model === 'pavilion') { P.pavilion(g, R, { r: 3.1, h: 5.2, c: flag }); O.foot(s.x, s.z, 3.1, 3.1, 0, 0.55, true); }
    else { P.logs(g, R, 5, 3); O.foot(s.x, s.z, 2.5, 0.8, s.ry); }
  }
  O.take('banner', 'weapon');
  for (const d of O.decor('banner', 'weapon')) { if (Math.hypot(d.x, d.z) < L.hx * 0.75) continue; const g = O.g.at(d.x, 0, d.z, face(d.x, d.z)); if (d.model === 'banner') { if (kind !== 'caravan') P.standard(g, flag, { ph: R() }); } else { P.rack(g, R, flag); O.foot(d.x, d.z, 1.2, 0.4, face(d.x, d.z)); } }
  for (const a of roads) for (let d = 28; d < 170; d += 6) { const [x, z] = polar(a, d); O.taken.push([x, z, 4.5]); }
  const off = (x, z, m = 5) => roadD(x, z) > m;

  // life at the edge of the muster ground
  const edge = (n, e0, e1, r, fn) => around(O, n, e0, e1, (x, z, a, i) => (off(x, z) ? fn(O.at(x, z, face(x, z) + R.range(-0.4, 0.4)), x, z, a, i) : false), { r });
  edge(4, 4, 7, 3.2, (g, x, z) => { P.cookfire(g, R); O.fire(x, 0.15, z, 1.2); paint.blot(1, x, z, 4, 0.8); });
  edge(O.n(10), 2.5, 8, 2, (g, x, z) => { P.stores(g, R, 5); O.foot(x, z, 1.5, 1.2); });
  edge(O.n(4), 2.5, 5, 1.8, (g, x, z) => { P.rack(g, R, flag); O.foot(x, z, 1.2, 0.4); });
  edge(O.n(8), 7, 10, 3.2, g => P.tent(g, R, { c: R.pick(['#9a8a6c', '#8a7a62', '#a09070']), trim: R() < 0.4 ? flag : null }));
  edge(4, 5, 9, 4, (g, x, z, a, i) => { // work shelters
    P.shelter(g, R, 5, 3.4, 2.7, i === 1 ? mixc(flag, '#8a7a60', 0.5) : '#8a7a60');
    if (i % 3 === 0) { P.table(g, 2.4, 1); g.box('paper', 1.4, 0.01, 0.7, 0, 0.8, 0, '#c8b890', { bev: 0 }); g.in(0, 0, -1, 0, g => P.bench(g)); g.in(1.8, 0, -0.8, 0, g => P.crate(g, R, 0, 0, 0)); }
    else if (i === 1) { g.in(-1, 0, -0.5, 0, g => P.sacks(g, R, 6)); for (let k = 0; k < 4; k++) P.keg(g, 0.8 + (k % 2) * 0.8, 0, -0.8 + (k >> 1) * 0.8); for (let k = 0; k < 3; k++) P.jar(g, -1.5 + k * 0.6, 0, 0.9, 1.1, '#9a6040'); }
    else { P.table(g, 2, 0.8); g.box('iron', 0.6, 0.3, 0.25, 1.6, 0.55, 0.6, '#ffffff'); g.cyl('bark', 0.3, 0.28, 0.55, 1.6, 0, 0.6, '#a08a70', 8); g.box('stone', 1.4, 0.9, 1.2, -1.5, 0, -0.6, '#8a8078'); g.in(-1.5, 0.9, -0.6, 0, g => P.coals(g, 0, 0.01, 0, 0.5, 0.8)); const p = g.w(-1.5, 1, -0.6); O.fire(p.x, p.y, p.z, 0.6, { I: 14 }); }
    O.foot(x, z, 2.5, 1.7, face(x, z), 0.35);
  });

  if (camp) {
    // standards and lamps flanking each road out
    for (const a of roads) for (const s of [-1, 1]) {
      const c = Math.cos(a), n = Math.sin(a), at = (d, o) => [c * d - n * o, n * d + c * o];
      let [x, z] = at(33, s * 4.2); g0(O, x, z, face(x, z), g => { g.box('crem', 1.1, 1.2, 1.1, 0, -0.2, 0, '#a89c88'); g.in(0, 1, 0, 0, g => P.standard(g, flag, { h: 6.5, w: 1.5, len: 3, ph: R() })); }); O.foot(x, z, 0.6);
      for (const d of [46, 64, 84]) { [x, z] = at(d, s * 4.5); g0(O, x, z, -a + (s > 0 ? Math.PI / 2 : -Math.PI / 2), g => P.lampPost(g, '#ffb468', 3.4)); if (d === 46 && s > 0) O.lamp(x, 3, z, '#ffb070', 26, 18); }
    }
    // low breastwork between the roads
    for (let i = 0; i < 4; i++) {
      const s0 = roads[i] + 0.2, s1 = roads[(i + 1) % 4] + (i === 3 ? TAU : 0) - 0.2, mid = (s0 + s1) / 2;
      for (const [p, q] of [[s0, mid - 0.25], [mid + 0.25, s1]]) for (let a = p; a < q - 0.1; a += 0.16) { const [x, z] = polar(a + 0.08, 44); if (!O.claim(x, z, 2)) continue; P.drystone(O.at(x, z, -a - 0.08 + Math.PI / 2), R, 7, 1.1, 0.8, '#a89c8c', O.hi ? 0 : 1); }
    }
    if (kind === 'lumber') lumberyard(O, off);
    // barracks in ordered ranks, each quarter on its own axis
    const stone = ['#b8aa96', '#aa9e8e', '#bcae98', '#a49a8e'];
    for (let i = 0; i < 4; i++) {
      const s0 = roads[i], s1 = roads[(i + 1) % 4] + (i === 3 ? TAU : 0), mid = (s0 + s1) / 2, c = Math.cos(mid), n = Math.sin(mid), ry = face(c, n);
      const W2 = (al, ac) => [c * al - n * ac, n * al + c * ac];
      if (i === 0) { const [x, z] = W2(118, 0); O.claim(x, z, 22); P.keep(O.at(x, z, ry, 1.25, -1), R, { flag }); for (const s of [-1, 1]) { const [px, pz] = W2(100, s * 12); P.standard(O.at(px, pz, ry), flag, { h: 10, w: 2.4, len: 5, ph: R() }); } }
      if (i === 2 || i === 1) for (let k = 0; k < 3; k++) { const [x, z] = W2(54 + (k % 2) * 9, (k - 1) * 11); if (kind === 'lumber' || !off(x, z, 8) || !O.claim(x, z, 5)) continue; P.pavilion(O.at(x, z, ry), R, { r: 3.6 + (k === 1), h: 5.5 + (k === 1), c: flag, lod: O.hi && k === 1 ? 0 : 1 }); }
      for (let row = 0; row < 6; row++) for (let k = -8; k <= 8; k++) {
        const al = 53 + row * 18, [x, z] = W2(al, k * 10.5 + (row % 2) * 2), d = Math.hypot(x, z);
        if (d > rimR - 32 || (kind === 'lumber' && row < 2)) continue;
        let da = Math.atan2(z, x) - mid; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > (s1 - s0) / 2) continue;
        if (!off(x, z, 9) || (row > 2 && R() > 0.45 + O.k * 0.5) || !O.claim(x, z, 5.2)) continue;
        const near = d < 75;
        if (R() < 0.025) { P.watchtower(O.at(x, z, ry), R, { h: 11, c: flag, lod: near ? 0 : 1 }); continue; }
        P.barrack(O.at(x, z, ry, 1, -0.05), R, { c: R.pick(stone), flag: near ? flag : null, lod: near ? (O.hi ? 0 : 1) : d < 110 ? 1 : 2, l: R.range(12, 14) });
        if (near && R() < 0.5 * O.k) { const [px, pz] = W2(al - 8.5, k * 10.5 + 2.5); P.stores(O.at(px, pz, ry), R, 3); }
      }
    }
    for (let i = 0; i < 4; i += 2) { const a = roads[i] + 0.16, [x, z] = polar(a, 52); O.taken.push([x, z, 3]); const y = P.watchtower(O.at(x, z, face(x, z)), R, { h: 10, c: flag }); if (i % 2 === 0) O.lamp(x, y + 1.5, z, '#ffa050', 40, 26); }
    // a pair of draught chulls waiting by a road
    if (O.hi) { const chull = await beasts(O); for (const i of [1, 3]) { const [x, z] = polar(roads[i] - 0.02, 58 + i * 3); chull(x, z, face(x, z) + 0.3); } }
    // broken teeth along the crater rim
    const teeth = Math.round(16 * clamp(O.k, 0.6, 1));
    for (let i = 0; i < teeth; i++) { const a = (i / teeth) * TAU + R() * 0.2, [x, z] = polar(a, rimR + gn(Math.cos(a) * 2 + O.seed, Math.sin(a) * 2) * 25 - 6); if (O.h(x, z) < 10) continue; crag(O.far.at(x, O.h(x, z) - 14, z, a), { r: R.range(10, 18), h: R.range(16, 26), seed: i + 7, top: R.range(0.3, 0.6), sx: 1.8, rough: 0.45, seg: 14, rings: 14, beds: 5, sink: 10 }); }
    buds(O, { n: 14, per: 5, r0: 31, r1: 60, mask: (x, z) => (O.free(x, z, 0.5) ? 1 : 0), vines: true });
  } else if (kind === 'caravan') {
    // wagons drawn up in a laager, chulls resting beside them
    const n = 14, chull = await beasts(O);
    for (let i = 0; i < n; i++) {
      const a = a0 + 0.3 + (i / n) * TAU, [x, z] = polar(a, 36 + (i % 2) * 2.5); if (!off(x, z, 5)) continue; O.taken.push([x, z, 4]);
      const ry = -a + R.range(-0.2, 0.2); P.stormwagon(O.at(x, z, ry), R, { c: R.pick(['#a89878', '#98886c', '#8a7458', '#7a7060']), caged: i % 4 === 1 }); O.foot(x, z, 1.3, 2.6, ry);
      const p = O.g.w(1.4, 2.6, 2.4); P.lampGlass(O.g, 1.4, 2.6, 2.6, '#ffb060', 1.2); if (i % 2 === 0) O.lamp(p.x, p.y, p.z, '#ffb070', 22, 16);
      if (i % (O.hi ? 3 : 5) === 0) { const [cx, cz] = polar(a + 0.2, 44); if (O.claim(cx, cz, 3)) chull(cx, cz, R() * TAU); }
    }
    edge(3, 3, 5, 1.5, g => { g.cyl('wood', 0.07, 0.06, 1.2, -1.5, 0, 0, '#7a6450', 5); g.cyl('wood', 0.07, 0.06, 1.2, 1.5, 0, 0, '#7a6450', 5); g.box('wood', 3.4, 0.1, 0.1, 0, 1, 0, '#8a7058', { bev: 0 }); g.box('stone', 2, 0.5, 0.7, 0, 0, 0.9, '#8a8078'); });
    edge(9, 13, 22, 4, (g, x, z) => P.tent(g, R, { c: R.pick(['#8a7458', '#9a8a70', '#7a6a58']) }));
    edge(3, 8, 12, 3, g => P.line(g, R, 5));
    stacks(O, 14, 40, 220, { h: [6, 20], r: [6, 13], top: [0.45, 0.8], sz: 0.7, rough: 0.4, skip: (x, z) => !off(x, z, 16) });
    outcrops(O, 40, 12, 90, { skip: (x, z) => !off(x, z, 6) });
    buds(O, { n: 40, per: 6, r0: 14, r1: 80, mask: (x, z) => ss(3, 7, roadD(x, z)) });
  } else {
    // a field camp: companies of tents in blocks, stormwagons and a palisade
    for (let i = 0; i < 4; i++) {
      const mid = roads[i] + 0.78, c = Math.cos(mid), n = Math.sin(mid), ry = face(c, n);
      const [px, pz] = polar(mid, 50); if (O.claim(px, pz, 6)) { P.pavilion(O.at(px, pz, ry), R, { r: 4.2, h: 6.2, c: flag }); for (const s of [-1, 1]) P.standard(O.at(px - n * s * 5.5 - c * 3, pz + c * s * 5.5 - n * 3, ry), flag, { h: 7, w: 1.5, len: 3, ph: R() }); }
      for (let row = 0; row < 5; row++) for (let k = -5; k <= 5; k++) {
        const al = 46 + row * 8.5 + R.range(-0.8, 0.8), ac = k * 7 + (row % 2) * 2 + R.range(-1, 1), x = c * al - n * ac, z = n * al + c * ac; if (!off(x, z, 7) || R() > 0.4 + O.k * 0.4 || !O.claim(x, z, 3)) continue;
        if (R() < 0.08) { P.stormwagon(O.at(x, z, ry + 1.57), R, {}); continue; }
        P.tent(O.at(x, z, ry + R.range(-0.25, 0.25), R.range(0.9, 1.2), -0.05), R, { c: R.pick(['#8e8068', '#857660', '#968870', '#7c6e5a']), trim: row === 0 ? flag : null, lod: row > 1 || !O.hi ? 1 : 0 });
      }
      const [tx, tz] = polar(roads[i] + 0.16, 46); P.watchtower(O.at(tx, tz, face(tx, tz)), R, { c: flag });
    }
    edge(4, 8, 12, 4, (g, x, z, a) => P.stormwagon(O.at(x, z, -a), R, {}));
    for (let a = 0; a < TAU; a += 0.07) { const [x, z] = polar(a, 92); if (off(x, z, 8) && vn(a * 4, 1) > 0.3) P.cheval(O.at(x, z, -a + Math.PI / 2, 1.4), R, 4); }
    stacks(O, 10, 90, 240, { h: [12, 30], r: [6, 12], top: [0.5, 0.8] });
    outcrops(O, 16, 60, 120);
  }
  if (kind !== 'caravan') for (let i = 0; i < 4; i++) { const [x, z] = polar(roads[i] + 0.5, 31.8); if (O.claim(x, z, 1)) P.standard(O.at(x, z, face(x, z)), flag, { h: 5.5, ph: R() }); }
  gravel(O, { n: 700, r: 50, slabs: 0.12, mask: (x, z) => 0.25 + paint.at(0, x, z) });
}
function g0(O, x, z, ry, fn) { fn(O.at(x, z, ry)); }

function lumberyard(O, off) {
  const { R, B } = O;
  around(O, 12, 4, 30, (x, z, a, i) => {
    if (!off(x, z, 7)) return false; const g = O.at(x, z, -a + Math.PI / 2 + R.range(-0.2, 0.2));
    if (i % 4 === 0) { for (const s of [-3.5, 0, 3.5]) g.in(s, 0, 0, Math.PI / 2, g => P.trestle(g, 3, 1)); const p = g.w(0, 1.5, 0); B.add('bridge', p.x, p.y, p.z, -a + Math.PI, 1); O.foot(x, z, 6, 1.6, -a + Math.PI / 2, 0.4); }
    else if (i % 4 === 1) { P.logs(g, R, 6, 5); g.in(0, 0, 3.4, 0, g => P.logs(g, R, 5, 3)); O.foot(x, z, 3, 1.4, -a + Math.PI / 2); }
    else if (i % 4 === 2) { P.planks(g, R, 5, 10); g.in(0.5, 0, 2.2, 0.1, g => P.planks(g, R, 4, 6)); O.foot(x, z, 2.5, 0.8, -a + Math.PI / 2); }
    else { P.shelter(g, R, 7, 4.5, 3.2, null, '#8a7058'); for (const s of [-1.5, 1.5]) g.in(s, 0, 0, Math.PI / 2, g => P.trestle(g, 1.4, 0.9)); g.box('wood', 5, 0.3, 0.35, 0, 0.9, 0, '#b09878'); g.in(0, 0, -1.5, 0, g => P.planks(g, R, 5, 5)); }
  }, { r: 6, tries: 12 });
  around(O, 3, 14, 26, (x, z) => { if (!off(x, z, 8)) return false; P.hoist(O.at(x, z, face(x, z)), R, 9); }, { r: 5, tries: 20 });
}

/** Duelling ground: the stands of world.js, set in open country with the camp beyond. */
export async function arena(O, r) {
  const { W, R, B, K } = O;
  const h = country(O, { flat: 25, rise: 60, amp: 8, far: 350, mount: 200 });
  const paint = paintFor(O, (x, z, o) => { const d = Math.hypot(x, z), n = fb(x * 0.15 + 4, z * 0.15, 3); o[0] = Math.max(ss(r - 2, r + 4, d), ss(0.25, 0.55, n) * 0.55 * (1 - ss(8, 22, d)));
    // scuffed sand where bouts are fought, and the raked rings of the ground
    o[1] = (1 - ss(0.2, 0.7, Math.abs(d - 14))) * 0.45 + (1 - ss(0.2, 0.6, Math.abs(d - 24))) * 0.35 + (1 - ss(2, 16, d)) * ss(-0.2, 0.4, n) * 0.5 + ss(r - 6, r, d) * 0.3; o[3] = ss(r - 4, r, d) * 0.6; });
  for (let i = 0; i < 14; i++) { const [x, z] = polar(R() * TAU, R.range(0, 16)), a = R() * TAU, l = R.range(1.5, 4); paint.track(1, [[x, z], [x + Math.cos(a) * l, z + Math.sin(a) * l]], 0.35, 0.6); }
  await layLand(O, { h, paint, floor: { a: 'arena', b: 'trail', ca: [0.72, 0.72, 0.74], cb: [1.25, 1.25, 1.3], tile: 3, stain: [0.74, 0.68, 0.62] }, land: { cr: '#8a7462', fog: 0.75, haze: [0, 120, 0.35], snow: [230, 0.8] }, cover: () => 0.8 });
  K.arena(W, B, R, r);
  W.dressAs = { ...DRESS.warcamp, floor: ['steps', 'steps', 'gouge', 'steps'], n: 12, flat: ['pebble'], pile: ['pebble'], age: [0.4, 0.5, 0, 0.6], ground: 'sand' };
  const flag = W.tint;
  // an outer ring of piers carrying awnings over the upper seats
  const rb = r + 0.8 + 1.3 * (W.q.detail ? 6 : 4), top = 1.1 + (W.q.detail ? 6 : 4) * 0.7 + 2.5, n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; if (Math.abs(Math.sin(a)) > 0.97 || Math.abs(Math.sin(b)) > 0.97) continue;
    const [x, z] = polar(a, rb + 0.6), [x2, z2] = polar(b, rb + 0.6), [ix, iz] = polar(a, rb - 6), [jx, jz] = polar(b, rb - 6);
    O.g.at(x, 0, z, face(x, z)); O.g.box('crem', 1.6, top + 5, 1.6, 0, -0.5, 0, '#b0a490'); O.g.lathe('crem', [[1.1, top + 4.5], [0.2, top + 6.5], [0, top + 6.6]], 0, 0, 0, '#a09480', 8);
    O.g.at(0, 0, 0); if (i % 2 === 0) P.awning(O.g, [x, top + 4, z], [x2, top + 4, z2], [jx, top + 1.5, jz], [ix, top + 1.5, iz], i % 4 ? '#a09478' : mixc(flag, '#5a5048', 0.35), { drop: 0.5, ph: R() });
    if (i % 2 === 0) for (const [px, pz, qx, qz] of [[ix, iz, x, z], [jx, jz, x2, z2]]) { O.g.rod('wood', [qx, top + 1, qz], [px, top + 1.5, pz], 0.1, '#7a6450', 5); O.g.rod('plain', [qx, top + 4.4, qz], [px, top + 1.5, pz], 0.03, '#4a4034', 3); }
  }
  for (let i = 0; i < 40 * O.k; i++) { const a = R() * TAU, [x, z] = polar(a, R.range(70, 150)); if (!O.claim(x, z, 8)) continue; if (i % 9 === 0) P.watchtower(O.at(x, z, face(x, z)), R, { h: 12, c: flag, lod: 1 }); else P.barrack(O.at(x, z, Math.round(a / 1.57) * 1.57), R, { lod: 2 }); }
  const [kx, kz] = polar(R() * TAU, 190); P.keep(O.at(kx, kz, face(kx, kz), 1.5, -2), R, { flag });
}
