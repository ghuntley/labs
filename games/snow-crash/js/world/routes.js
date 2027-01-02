// Scenery along driving, skating, boating and flying routes.
import * as THREE from '../gfx/three.js';
import { tree, pine, palm, bush, tuft, cactus, rock, shop, pole, billboard, tower, house, warehouse, streetlight, gate, metaTower, containerS } from '../gfx/scenery.js';
import { sign, STRIP } from '../gfx/signs.js';
import { PAINTS } from './stage.js';
import { tileOf, patch } from '../gfx/mats.js';

const PI = Math.PI, P = {}, Q = {};
export const ROUTE_MOOD = { strip: 'night', freeway: 'night', burbclave: 'night', columns: 'night', compton: 'golden', chinatown: 'night', canyon: 'golden', zone: 'night', docks: 'night', alcan: 'overcast', street: 'meta', void: 'void', desert: 'dawn', runway: 'dawn', sea: 'overcast', canals: 'gloom', basin: 'night' };

// A ribbon following the track between two offsets.
function ribbon(k, tr, mat, c, x0, x1, y = 0, { s0 = -150, s1 = tr.len + 400, step = 8, y1 = y, ground = false, dash = 0 } = {}) {
  const t = tileOf(mat), was = k.ground; k.ground = ground;
  for (let s = s0; s < s1; s += dash ? dash * 2 : step) {
    const e = s + (dash || step);
    tr.at(s, x0, P); tr.at(s, x1, Q); const a = [P.x, y, P.z], b = [Q.x, y1, Q.z];
    tr.at(e, x1, Q); tr.at(e, x0, P); const cc = [Q.x, y1, Q.z], d = [P.x, y, P.z];
    const bk = k.begin(mat, a[0], a[2], c);
    k._quad(bk, mat, a, b, cc, d, [x0 / t, s / t, x1 / t, s / t, x1 / t, e / t, x0 / t, e / t]);
  }
  k.ground = was;
}
function wall(k, tr, mat, c, x, h, o = {}) { // vertical strip facing the road
  const { s0 = -150, s1 = tr.len + 400, step = 8, y = 0 } = o, t = tileOf(mat);
  for (let s = s0; s < s1; s += step) {
    tr.at(s, x, P); tr.at(s + step, x, Q);
    const a = [P.x, y, P.z], b = [Q.x, y, Q.z], cc = [Q.x, y + h, Q.z], d = [P.x, y + h, P.z], uv = [s / t, 0, (s + step) / t, 0, (s + step) / t, -h / t, s / t, -h / t];
    if (x > 0) k.quad(mat, c, a, b, cc, d, uv); else k.quad(mat, c, b, a, d, cc, uv);
  }
}
// Frame beside the road: local +z faces the road.
const side = (tr, s, x) => { const p = tr.at(s, x); return { x: p.x, z: p.z, ry: x > 0 ? -PI / 2 - p.h : PI / 2 - p.h, h: p.h }; };
const onRoad = (tr, s, x = 0) => { const p = tr.at(s, x); return { x: p.x, z: p.z, ry: PI - p.h }; };

function each(S, tr, gap, fn, { s0 = -120, s1 = tr.len + 350, jit = 0.3, both = true } = {}) {
  const g = gap / Math.max(0.5, S.dens);
  for (const sd of both ? [-1, 1] : [1]) for (let s = s0 + S.rand() * g; s < s1; s += g * S.rand.range(1 - jit, 1 + jit)) fn(s, sd);
}

function road(S, tr, { walk = true, lines = true, mat = 'asphalt', c = 0x9a9a9a, edge = 1.5 } = {}) {
  const k = S.k, h = tr.half;
  S.road = { mat, edge, walk };
  ribbon(k, tr, mat, c, -h - edge, h + edge, 0, { ground: true });
  if (lines) {
    for (let i = 1; i < tr.lanes; i++) ribbon(k, tr, 'matte', 0xcfcfc8, -h + i * tr.lw - 0.07, -h + i * tr.lw + 0.07, 0.015, { dash: 4 });
    for (const sd of [-1, 1]) ribbon(k, tr, 'matte', sd < 0 ? 0xc8a020 : 0xcfcfc8, sd * h - 0.08, sd * h + 0.08, 0.015);
  }
  if (walk) for (const sd of [-1, 1]) {
    const a = sd * (h + edge), b = sd * (h + edge + 4);
    ribbon(k, tr, 'paving', 0xaaaaaa, Math.min(a, b), Math.max(a, b), 0.15); wall(k, tr, 'concrete', 0xaaaaaa, a, 0.15);
  }
}
function land(S, tr, mat, c, y = -0.05, from = 0) {
  if (S.road) Object.assign(S.road, { land: mat, landY: y });
  for (const sd of [-1, 1]) for (const [a, b] of [[from, from + 60], [from + 60, from + 250], [from + 250, 900]]) ribbon(S.k, tr, mat, c, sd > 0 ? a : -b, sd > 0 ? b : -a, y, { step: 24, s0: -200, s1: tr.len + 480 });
}
// Rolling hills either side.
function hills(S, tr, mat, c, from, height, { rough = 1, c2 } = {}) {
  const k = S.k, cols = k.lo ? [0, 8, 20, 45, 90, 160, 320] : [0, 5, 11, 18, 27, 38, 52, 70, 95, 125, 165, 220, 320], ph = S.rand() * 10, col2 = new THREE.Color(c2 || c), col1 = new THREE.Color(c), cc = new THREE.Color();
  const ridge = (a, b) => 1 - Math.abs(Math.sin(a) * Math.cos(b));
  const H = (s, d, sd) => {
    if (d <= 0) return -0.1;
    const e = 1 - Math.exp(-d / 70), m = 0.35 + 0.65 * ridge(s * 0.008 + ph + sd * 2, d * 0.012 + s * 0.003) ;
    const r = ridge(s * 0.031 + d * 0.02 + ph, d * 0.043 - s * 0.017) * 0.6 + ridge(s * 0.083 - d * 0.05, d * 0.09 + s * 0.04) * 0.3;
    return height * e * (m + (r - 0.4) * 0.35) + rough * (r - 0.3) * Math.min(1, d / 10) * 2.5;
  };
  S.hillH = (s, x) => H(s, Math.abs(x) - from, Math.sign(x));
  const t = tileOf(mat);
  const st = k.lo ? 16 : 10;
  for (const sd of [-1, 1]) for (let s = -200; s < tr.len + 480; s += st) {
    const p0 = tr.at(s, sd * from); const b = k.begin(mat, p0.x, p0.z, c), base = b.k;
    for (let j = 0; j < 2; j++) for (let i = 0; i < cols.length; i++) {
      const ss = s + j * st, d = cols[i], y = H(ss, d, sd), p = tr.at(ss, sd * (from + d));
      const dy = (H(ss, d + 3, sd) - H(ss, Math.max(0, d - 3), sd)) / 6, ds = (H(ss + 3, d, sd) - H(ss - 3, d, sd)) / 6;
      const nx = -Math.cos(p.h) * sd * dy - Math.sin(p.h) * ds, nz = -Math.sin(p.h) * sd * dy + Math.cos(p.h) * ds;
      cc.copy(col1).lerp(col2, Math.min(1, Math.max(0, 0.5 + 0.5 * Math.sin(ss * 0.05 + d * 0.11) + Math.sin(ss * 0.13 - d * 0.2) * 0.3))).multiplyScalar(0.8 + 0.3 * Math.min(1, y / height));
      k.vert(b, p.x, y, p.z, nx, 1, nz, ss / t, (d + y) / t, cc);
    }
    const n = cols.length;
    for (let i = 0; i < n - 1; i++) { const a = base + i, e = base + n + i; if (sd > 0) b.i.push(a, a + 1, e + 1, a, e + 1, e); else b.i.push(a, e + 1, a + 1, a, e, e + 1); }
  }
}
function skyline(S, tr, n = 40, near = 250, far = 700, hmax = 160) {
  const R = S.rand;
  for (let i = 0; i < n * S.dens; i++) { const sd = R() < 0.5 ? -1 : 1, p = tr.at(R.range(0, tr.len + 400), sd * R.range(near, far)); tower(S.k, R, p.x, p.z, R.range(25, 50), R.range(25, 50), R.range(40, hmax), R() * 3); }
  for (let i = 0; i < 14 * S.dens; i++) { const p = tr.at(tr.len + 480, R.range(-500, 500)); tower(S.k, R, p.x, p.z - R.range(100, 500), 40, 40, R.range(60, hmax * 1.3)); }
}
function gantry(S, tr, s, id) {
  const p = onRoad(tr, s), w = tr.half + 2;
  S.k.at(p.x, 0, p.z, p.ry + PI, () => {
    for (const sd of [-1, 1]) S.k.box('steel', 0x777777, sd * w, 0, 0, 0.5, 8, 0.5);
    S.k.box('steel', 0x777777, 0, 7.4, 0, w * 2, 0.5, 0.5, { skip: '' });
    if (!S.k.lo) { // truss
      S.k.box('steel', 0x777777, 0, 8.8, 0, w * 2, 0.2, 0.3, { skip: '' });
      const n = Math.round(w * 2 / 1.6);
      for (let i = 0; i < n; i++) { const a = -w + i * w * 2 / n, b = a + w * 2 / n; S.k.rod('steel', 0x777777, [a, i % 2 ? 8.8 : 7.9, 0], [b, i % 2 ? 7.9 : 8.8, 0], 0.06, 4); }
      for (const sd of [-1, 1]) { S.k.box('steel', 0x777777, sd * w, 8, 0, 0.4, 1, 0.4); S.k.box('matte', 0x888888, sd * w, 0, 0, 1.1, 0.8, 1.1); }
    }
    sign(S.k, id, -w * 0.4, 6.2, 0.4, 7, 0, { gain: S.night ? 1.1 : 0.9 }); sign(S.k, id, w * 0.4, 6.2, 0.4, 7, 0, { gain: S.night ? 1.1 : 0.9 });
  });
}
function overpass(S, tr, s) {
  const p = onRoad(tr, s), w = tr.half + 4;
  S.k.at(p.x, 0, p.z, p.ry, () => {
    S.k.box('concrete', 0x999999, 0, 8, 0, 160, 1.8, 14, { skip: '' }); S.k.box('concrete', 0xaaaaaa, 0, 9.8, 6.8, 160, 1, 0.4); S.k.box('concrete', 0xaaaaaa, 0, 9.8, -6.8, 160, 1, 0.4);
    for (const x of [-w - 20, -w, w, w + 20]) for (const z of [-4, 4]) S.k.cyl('concrete', 0x999999, x, 0, z, 0.9, 8);
    if (!S.k.lo) {
      for (const z of [-6, -2.5, 2.5, 6]) S.k.box('matte', 0x6a6a68, 0, 7.3, z, 160, 0.7, 0.6, { skip: 't' });
      for (const x of [-w - 20, -w, w, w + 20]) S.k.box('matte', 0x70706e, x, 6.6, 0, 2.2, 0.8, 13, { skip: '' });
      for (const z of [-6.8, 6.8]) { S.k.rod('steel', 0x777777, [-80, 11.6, z], [80, 11.6, z], 0.05, 4); for (let x = -40; x <= 40; x += 4) S.k.box('steel', 0x777777, x, 10.8, z, 0.08, 0.8, 0.08); }
    }
    if (S.night) for (const x of [-5, 5]) { S.k.box(5, 0xffc080, x, 7.9, 0, 2, 0.1, 0.5, { skip: 't' }); S.k.light(x, 6, 0, 0xffb070, 16, 1); }
  });
}

const DRESS = {
  strip(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    road(S, tr); land(S, tr, 'asphalt', 0x777777, -0.03, h + 5);
    each(S, tr, 30, (s, sd) => { const p = side(tr, s, sd * (h + 20)); shop(k, R, p.x, p.z, p.ry, R.pick(STRIP), { pz: 12 }); }, { jit: 0.15 });
    each(S, tr, 45, (s, sd) => { const p = side(tr, s + (sd > 0 ? 20 : 0), sd * (h + 2.2)); streetlight(k, p.x, p.z, p.ry); }, { jit: 0 });
    each(S, tr, 22, (s, sd) => { const p = side(tr, s, sd * (h + 4.5)); palm(k, R, p.x, p.z, 1, 0.15); });
    each(S, tr, 14, (s, sd) => { if (R() < 0.5) { const p = side(tr, s, sd * (h + 12)); S.prop(R.pick(['sedan_lo', 'suv_lo', 'van_lo', 'pickup_lo']), p.x, 0, p.z, p.ry + (R() < 0.5 ? PI : 0), R.pick(PAINTS)); } });
    each(S, tr, 260, (s, sd) => { const p = side(tr, s, sd * (h + 16)); billboard(k, R.pick(['enzo', 'rife', 'watch', 'sushi']), p.x, p.z, p.ry + sd * 0.9, 14, 12); });
    each(S, tr, 70, (s, sd) => { const p = side(tr, s, sd * (h + 70)); tower(k, R, p.x, p.z, 30, 30, R.range(12, 40), p.ry); });
    for (let s = 400; s < tr.len; s += 700) gantry(S, tr, s, 'csv');
    skyline(S, tr, 50, 300, 800, 180);
  },
  compton(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    road(S, tr); land(S, tr, 'dirt', 0x999080, -0.03, h + 5);
    each(S, tr, 28, (s, sd) => { const p = side(tr, s, sd * (h + 14)); if (R() < 0.25) warehouse(k, R, p.x, p.z, p.ry, 22, 16, 7); else shop(k, R, p.x, p.z, p.ry, R.pick(['narco', 'caymans', 'metazania', 'clink', 'liquor', 'chop', 'sicilia', 'donut', 'bnf']), { pz: 7 }); }, { jit: 0.15 });
    each(S, tr, 18, (s, sd) => { const p = side(tr, s, sd * (h + 4)); palm(k, R, p.x, p.z, 1.2, 0.15); });
    each(S, tr, 50, (s, sd) => { const p = side(tr, s, sd * (h + 2)); streetlight(k, p.x, p.z, p.ry); });
    each(S, tr, 200, (s, sd) => { const p = side(tr, s, sd * (h + 10)); billboard(k, 'watch', p.x, p.z, p.ry + sd * 0.8, 12, 9); });
    each(S, tr, 40, (s, sd) => { const p = side(tr, s, sd * (h + 9)); S.prop(R.pick(['sedan_lo', 'pickup_lo']), p.x, 0, p.z, p.ry + 1.57, R.pick(PAINTS)); });
    skyline(S, tr, 25, 400, 900, 120);
  },
  chinatown(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    road(S, tr); land(S, tr, 'concrete', 0x666666, -0.03, h + 5);
    each(S, tr, 17, (s, sd) => {
      const p = side(tr, s, sd * (h + 6)); const b = shop(k, R, p.x, p.z, p.ry, R.pick(['noodles', 'jade', 'lucky', 'hk', 'liquor', 'sushi']), { w: 16, pole: false, h: 5 });
      k.at(p.x, 0, p.z, p.ry, () => { k.box('fac0', R.pick([0xa08070, 0x908070, 0x707a80]), 0, 5.4, -7, 16, R.range(6, 16), 12); k.hip('tiles', 0x60a080, 0, b.h + 0.3, -0.5, 17, 1.5, 3, 1.2); });
    }, { jit: 0 });
    for (let s = 0; s < tr.len + 200; s += 24) { // lantern strings
      const a = tr.at(s, -h - 2), b = tr.at(s, h + 2);
      for (let i = 0; i <= 10; i++) { const t = i / 10, y = 7.5 - Math.sin(t * PI) * 1.5; const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; k.ball(3, 0xff3010, x, y, z, 0.3, { n: 6, sy: 1.2 }); }
      const m = tr.at(s, 0); k.light(m.x, 5, m.z, 0xff4020, 14, 1);
    }
    skyline(S, tr, 40, 150, 600, 160);
  },
  freeway(S, tr, g) {
    const k = S.k, R = S.rand, h = tr.half;
    road(S, tr, { walk: false, edge: 2.5 }); land(S, tr, 'dirt', 0x8a8068, -0.1, h + 2); Object.assign(S.road, { verge: 1, skipL: 22 });
    for (const sd of [-1, 1]) { wall(k, tr, 'concrete', 0xbbbbbb, sd * (h + 2.5), 1); ribbon(k, tr, 'concrete', 0xbbbbbb, Math.min(sd * (h + 2.5), sd * (h + 2.9)), Math.max(sd * (h + 2.5), sd * (h + 2.9)), 1); }
    ribbon(k, tr, 'asphalt', 0x888888, -h - 24, -h - 4, 0.0);
    each(S, tr, 50, (s, sd) => { const p = side(tr, s, sd * (h + 3.5)); streetlight(k, p.x, p.z, p.ry, 0xffa850, 12); }, { jit: 0 });
    each(S, tr, 160, (s, sd) => { const p = side(tr, s, sd * (h + (sd < 0 ? 40 : 22))); billboard(k, R.pick(['enzo', 'rife', 'cosa', 'bnf', 'sushi', 'radiks', 'pearly']), p.x, p.z, p.ry + sd * 1.0, 16, 10); });
    each(S, tr, 60, (s, sd) => { const p = side(tr, s, sd * (h + R.range(50, 90))); if (R() < 0.5) warehouse(k, R, p.x, p.z, p.ry); else tower(k, R, p.x, p.z, 30, 24, R.range(10, 50), p.ry); });
    each(S, tr, 25, (s, sd) => { const p = tr.at(s, sd * (h + (sd < 0 ? 30 : 10) + R() * 8)); (R() < 0.6 ? palm : tree)(k, R, p.x, p.z, 1.2); });
    each(S, tr, 90, (s, sd) => { const p = tr.at(s, sd * (h + 34)); pole(k, R.pick(STRIP), p.x, p.z, 16, 9); });
    for (let s = 300; s < tr.len; s += 650) { gantry(S, tr, s, g.p.goal === 'north' || g.p.goal === 'mall' ? 'i5' : 'i405'); overpass(S, tr, s + 320); }
    // oncoming headlights
    const opp = Array.from({ length: Math.round(30 * S.dens) }, () => ({ s: R() * 800, x: -h - 7 - R.int(0, 3) * 4, v: R.range(25, 35) }));
    if (S.night) S.tick((dt, t, cam, fx) => { for (const o of opp) { o.s -= o.v * dt; const me = g.me.s; if (o.s < me - 50) o.s = me + 700 + R() * 100; if (o.s > me + 900) o.s = me + R() * 800; tr.at(o.s, o.x, P); fx.sprite(P.x - 0.7, 0.7, P.z, 0.9, 0xfff0d0, 3); fx.sprite(P.x + 0.7, 0.7, P.z, 0.9, 0xfff0d0, 3); } });
    if (g.p.goal === 'north') hills(S, tr, 'rock', 0x8a7458, 160, 90, { c2: 0x5e5a3a, rough: 5 }); else skyline(S, tr, 50, 250, 800, 200);
  },
  burbclave(S, tr, g, colonial = false) {
    const k = S.k, R = S.rand, h = tr.half;
    road(S, tr, { lines: false, edge: 0.5 }); ribbon(k, tr, 'matte', 0xc8a020, -0.15, -0.05, 0.015); ribbon(k, tr, 'matte', 0xc8a020, 0.05, 0.15, 0.015);
    land(S, tr, 'grass', 0x9aa890, 0.1, h + 4.5);
    each(S, tr, colonial ? 34 : 24, (s, sd) => { const p = side(tr, s, sd * (h + (colonial ? 22 : 17))); house(k, R, p.x, p.z, p.ry, colonial ? { colonial: true, two: true, w: 14, d: 11 } : {}); }, { jit: 0.05 });
    each(S, tr, 13, (s, sd) => { const p = tr.at(s, sd * (h + 6.5)); tree(k, R, p.x, p.z, R.range(0.9, 1.4), 0.1); });
    each(S, tr, 40, (s, sd) => { const p = side(tr, s, sd * (h + 1.5)); streetlight(k, p.x, p.z, p.ry, 0xffd0a0, 6); }, { jit: 0 });
    each(S, tr, 30, (s, sd) => { const p = tr.at(s, sd * (h + 40)); tree(k, R, p.x, p.z, 1.8); });
    each(S, tr, 60, (s, sd) => { const p = tr.at(s, sd * (h + 1.2)); S.prop('hydrant', p.x, 0.15, p.z); });
  },
  columns(S, tr, g) { DRESS.burbclave(S, tr, g, true); },
  canyon(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    road(S, tr, { walk: false, lines: false, c: 0xaaaaaa }); ribbon(k, tr, 'matte', 0xc8a020, -0.07, 0.07, 0.015, { dash: 5 });
    hills(S, tr, 'dirt', 0xa89878, h + 1.5, 45, { c2: 0x707048, rough: 1.5 });
    each(S, tr, 5, (s, sd) => { const x = sd * (h + 3 + R() * 50), p = tr.at(s, x), y = S.hillH(s, x); const r = R(); if (r < 0.5) bush(k, R, p.x, p.z, R.range(1, 2.2), y, 0xb0a880); else if (r < 0.75) tree(k, R, p.x, p.z, R.range(0.8, 1.5), y - 0.3, 0xc0c0a0); else if (r < 0.9) rock(k, R, p.x, y, p.z, R.range(0.8, 3)); else tuft(k, R, p.x, p.z, 1.5, y, 0xd0b080); });
    each(S, tr, 12, (s, sd) => { const p = tr.at(s, sd * (h + 1.2)); k.box('satin', 0xdddddd, p.x, 0, p.z, 0.12, 1, 0.12); }, { jit: 0 });
    const p = side(tr, 40, h + 2.5); k.cyl('steel', 0x888888, p.x, 0, p.z, 0.05, 2.5); sign(k, 'nooutlet', p.x, 2.2, p.z, 1.8, -p.h, { h: 0.9 });
  },
  alcan(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    road(S, tr, { walk: false, edge: 2 }); Object.assign(S.road, { land: 'dirt', landY: -0.02 }); ribbon(k, tr, 'dirt', 0x888070, h + 2, h + 30, -0.02); ribbon(k, tr, 'dirt', 0x888070, -h - 30, -h - 2, -0.02);
    hills(S, tr, 'forest', 0x80907a, h + 30, 160, { c2: 0x5a6a58, rough: 2 });
    each(S, tr, 4, (s, sd) => { const x = sd * (h + 28 + R() ** 1.5 * 150), p = tr.at(s, x); pine(k, R, p.x, p.z, R.range(1, 2), S.hillH(s, x) - 0.5); });
    each(S, tr, 110, (s, sd) => { const p = side(tr, s, sd * (h + 14)); shop(k, R, p.x, p.z, p.ry, R.pick(['snooze', 'bnf', 'cosa', 'motel', 'burger', 'tap', 'towne']), { pz: 9 }); });
    each(S, tr, 35, (s, sd) => { const p = side(tr, s, sd * (h + 8)); if (R() < 0.6) S.prop(R.pick(['bago', 'pickup_lo', 'van_lo']), p.x, 0, p.z, p.ry + PI / 2 + R.range(-0.3, 0.3), R.pick(PAINTS)); });
    for (let s = 300; s < tr.len; s += 800) gantry(S, tr, s, 'alcan');
  },
  desert(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    S.road = { mat: 'dirt', edge: 3 }; ribbon(k, tr, 'dirt', 0xc0a080, -h - 3, h + 3, 0, { ground: true });
    hills(S, tr, 'sand', 0xd8b090, h + 3, 30, { c2: 0xb08868, rough: 0.8 });
    each(S, tr, 9, (s, sd) => { const x = sd * (h + 5 + R() * 90), p = tr.at(s, x), y = S.hillH(s, x), r = R(); if (r < 0.3) { k.push(0, y - 0.2, 0); cactus(k, p.x, p.z, R.range(0.8, 1.6)); k.pop(); } else if (r < 0.6) rock(k, R, p.x, y, p.z, R.range(0.5, 4), 0xd0a080); else bush(k, R, p.x, p.z, R.range(0.7, 1.4), y, 0xa89868); });
    each(S, tr, 250, (s, sd) => { const p = tr.at(s, sd * R.range(250, 450)); k.cyl('rock', 0xc08868, p.x, -10, p.z, R.range(60, 120), R.range(60, 130), { r2: 50, n: 9 }); });
    each(S, tr, 60, s => { const p = tr.at(s, h + 14); k.cyl('planks', 0x998877, p.x, 0, p.z, 0.15, 10, { n: 5 }); k.box('planks', 0x998877, p.x, 9, p.z, 2.5, 0.15, 0.15); }, { both: false, jit: 0 });
  },
  zone(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    S.road = { mat: 'mud', edge: 4 }; ribbon(k, tr, 'mud', 0x8a8078, -h - 4, h + 4, 0, { ground: true }); land(S, tr, 'mud', 0x6a645e, -0.03, h + 4);
    each(S, tr, 45, (s, sd) => { const p = side(tr, s, sd * (h + R.range(18, 40))); warehouse(k, R, p.x, p.z, p.ry + R.range(-0.3, 0.3), 30, 20, R.range(8, 14), 0x6a6058); });
    each(S, tr, 10, (s, sd) => { const p = tr.at(s, sd * (h + 5 + R() * 14)), r = R(); if (r < 0.3) S.prop('barrel', p.x, 0, p.z, 0, R.pick([0x7a3020, 0x30507a, 0x8a7a20])); else if (r < 0.5) containerS(k, R, p.x, 0, p.z, R() * 3); else if (r < 0.62) S.prop('sedan_lo', p.x, 0, p.z, R() * 6, 0x3a2a20, 1, { rz: R.range(-0.2, 0.2) }); else if (r < 0.72) { S.prop('barrel', p.x, 0, p.z, 0, 0x402820); S.fire(p.x, 0.9, p.z, 1); } else rock(k, R, p.x, 0, p.z, R.range(0.6, 1.8), 0x777777); });
    each(S, tr, 200, (s, sd) => crane(k, tr.at(s, sd * (h + 70)), 0.5));
    each(S, tr, 150, (s, sd) => { const p = tr.at(s, sd * (h + 50)); k.cyl('rust', 0xaaaaaa, p.x, 0, p.z, 10, 14, { n: 18 }); });
  },
  docks(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    S.road = { mat: 'hangar', edge: 0.5 }; ribbon(k, tr, 'hangar', 0x888888, -h - 2, h + 2, 0, { ground: true }); land(S, tr, 'hangar', 0x777777, -0.03, h + 2);
    for (const sd of [-1, 1]) for (let s = -100; s < tr.len + 300; s += 13) {
      if (R() < 0.12) continue;
      for (let row = 0; row < (k.lo ? 1 : 2); row++) { const p = onRoad(tr, s, sd * (h + 3.5 + row * 6)), n = R.int(1, 4); for (let i = 0; i < n; i++) containerS(k, R, p.x, i * 2.6, p.z, p.ry + (row ? 0.5 : 0), 12); }
    }
    each(S, tr, 60, (s, sd) => { const p = side(tr, s, sd * (h + 1.5)); streetlight(k, p.x, p.z, p.ry, 0xffc890, 12); }, { jit: 0 });
    each(S, tr, 160, (s, sd) => crane(k, tr.at(s, sd * (h + 40)), tr.at(s).h));
    each(S, tr, 300, (s, sd) => { const p = onRoad(tr, s, sd * (h + 90)); S.prop('freighter', p.x, -8, p.z, p.ry, 0x402020); });
  },
  runway(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    S.road = { mat: 'asphalt', edge: 10 }; ribbon(k, tr, 'asphalt', 0xaaaaaa, -h - 10, h + 10, 0, { ground: true }); land(S, tr, 'grass', 0x8a8a68, -0.05, h + 10);
    ribbon(k, tr, 'matte', 0xdddddd, -0.5, 0.5, 0.015, { dash: 15 });
    for (const sd of [-1, 1]) { ribbon(k, tr, 'matte', 0xdddddd, sd * (h + 6) - 0.4, sd * (h + 6) + 0.4, 0.015); for (let s = -100; s < tr.len + 400; s += 30) { const p = tr.at(s, sd * (h + 10)); k.box(6, 0xffc060, p.x, 0, p.z, 0.3, 0.4, 0.3); k.glows.push([new THREE.Vector3(p.x, 0.5, p.z), 0xffb050]); } }
    ribbon(k, tr, 'hangar', 0x999999, h + 60, h + 260, 0, { step: 24 });
    for (let s = 0; s < tr.len + 400; s += 90) { const p = side(tr, s, h + 110); S.prop('airliner', p.x, 0, p.z, p.ry + PI, R.pick([0xa02020, 0x204080, 0x208060])); }
    for (let s = -100; s < tr.len + 400; s += 200) { const p = side(tr, s, h + 190); k.box('fac1', 0x8898a8, p.x, 0, p.z, 190, 18, 40, { ry: p.ry }); }
    const c = tr.at(tr.len * 0.6, h + 260); k.cyl('concrete', 0xcccccc, c.x, 0, c.z, 5, 70); k.cyl('glass', 0x6688aa, c.x, 70, c.z, 7, 8, { r2: 10 }); k.cyl('concrete', 0xcccccc, c.x, 78, c.z, 10.5, 2);
    for (let s = 100; s < tr.len + 400; s += 70) { const p = tr.at(s, -h - 80 - (s % 140)); k.cyl('satin', 0xd8d8d0, p.x, 0, p.z, 22, 16, { n: 24 }); }
    each(S, tr, 120, (s, sd) => { const p = onRoad(tr, s, sd * (h + 16)); S.prop('sedan_lo', p.x, 0, p.z, p.ry + 0.4, 0x0a0a0a); });
  },
  street(S, tr) {
    const k = S.k, R = S.rand, h = tr.half;
    ribbon(k, tr, 'mirror', 0x0a0a10, -h - 30, h + 30, 0, { ground: true });
    for (let i = 0; i <= tr.lanes; i++) ribbon(k, tr, 2, i % 2 ? 0x3040ff : 0x8020ff, -h + i * tr.lw - 0.05, -h + i * tr.lw + 0.05, 0.02, { dash: i % (tr.lanes) ? 6 : 0 });
    each(S, tr, 34, (s, sd) => { const p = side(tr, s, sd * (h + 22)); metaTower(k, R, p.x, p.z, p.ry); }, { jit: 0.1 });
    each(S, tr, 60, (s, sd) => { const p = side(tr, s, sd * (h + R.range(90, 200))); metaTower(k, R, p.x, p.z, p.ry, 2.2); });
    // monorail
    ribbon(k, tr, 'gloss', 0x303040, h + 8, h + 9.5, 12); ribbon(k, tr, 3, 0x40c0ff, h + 8.6, h + 8.9, 11.95);
    for (let s = -100; s < tr.len + 400; s += 40) { const p = tr.at(s, h + 8.75); k.box('gloss', 0x303040, p.x, 0, p.z, 1, 12, 1); }
    const cars = [0, 1, 2, 3].map(i => S.live('monorail', 0, 12, 0, 0, 0x40c0ff));
    let ms = 500; S.tick(dt => { ms -= 45 * dt; const me = S.sim.me.s; if (ms < me - 200 || ms > me + 900) ms = me + 700; cars.forEach((c, i) => { tr.at(ms + i * 27, h + 8.75, P); c.obj.position.set(P.x, 12.2, P.z); c.obj.rotation.y = -P.h; }); });
  },
  void(S, tr) {
    const k = S.k, h = tr.half;
    ribbon(k, tr, 'mirror', 0x050508, -300, 300, 0, { ground: true, step: 40, s0: -200, s1: tr.len + 480 });
    for (const sd of [-1, 1]) {
      ribbon(k, tr, 3, 0xffb040, sd * (h + 2) - 0.08, sd * (h + 2) + 0.08, 0.02);
      for (let s = -100; s < tr.len + 400; s += 25) { const p = tr.at(s, sd * (h + 6)); k.box('gloss', 0x222222, p.x, 0, p.z, 0.3, 6, 0.3); k.box(8, 0xffb040, p.x, 6, p.z, 0.8, 0.5, 0.8); k.glows.push([new THREE.Vector3(p.x, 6.2, p.z), 0xffa030]); if (s % 50 === 0) k.light(p.x, 5, p.z, 0xffa040, 18, 1); }
    }
    for (let i = -6; i <= 6; i++) if (i) ribbon(k, tr, 0.5, 0x203080, i * 12 - 0.05, i * 12 + 0.05, 0.02, { step: 20 });
    for (let s = -100; s < tr.len + 400; s += 24) ribbon(k, tr, 0.5, 0x203080, -80, 80, 0.02, { s0: s, s1: s + 0.1, step: 0.15 });
    for (let s = 200; s < tr.len; s += 400) { const p = onRoad(tr, s); k.at(p.x, 0, p.z, p.ry, () => { for (const sd of [-1, 1]) k.box(4, 0x40c0ff, sd * (h + 4), 0, 0, 0.5, 14, 0.5); k.box(4, 0x40c0ff, 0, 14, 0, h * 2 + 8.5, 0.5, 0.5); }); }
  },
  sea(S, tr, g) {
    const R = S.rand, h = tr.half;
    S.water = { amp: 1, deep: 0x041820, shallow: 0x0c3a40 };
    if (g.p.goal === 'raft' || g.p.raft) raftMass(S, tr.at(tr.len + 420, 0), 1);
    if (g.craft === 'liferaft') { const p = onRoad(tr, -60, 60); S.prop('sub', p.x, 0, p.z, p.ry + 0.6); const q = tr.at(-40, -30); S.prop('kowloon', q.x, -3, q.z, 1, 0xffffff, 1, { rx: 0.25, rz: 0.3 }); S.fire(q.x, 4, q.z, 5); }
    if (g.craft === 'kowloon') { hills(S, tr, 'forest', 0x607060, 260, 220, { c2: 0x808890, rough: 4 }); const p = tr.at(60, -50); S.prop('trawler', p.x, 0, p.z, 2, 0x803020); }
    each(S, tr, g.p.goal === 'raft' ? 60 : 200, (s, sd) => { const p = tr.at(s, sd * (h + 20 + R() * 200)); S.prop(R.pick(['sampan', 'junk', 'trawler', 'yacht', 'houseboat']), p.x, 0, p.z, R() * 6, R.pick(PAINTS)); });
  },
  canals(S, tr, g) {
    const k = S.k, R = S.rand, h = tr.half;
    S.water = { amp: 0.25, deep: 0x06120f, shallow: 0x1a2a20 };
    const kinds = ['shanty', 'houseboat', 'sampan', 'junk', 'shanty', 'houseboat', 'yacht', 'trawler'];
    for (const sd of [-1, 1]) for (let row = 0; row < (k.lo ? 2 : 3); row++) for (let s = -100; s < tr.len + 300; s += R.range(9, 15)) {
      const kind = R.pick(row ? kinds : kinds.slice(0, 7)), big = kind === 'trawler' || kind === 'junk' || kind === 'yacht';
      const p = onRoad(tr, s, sd * (h + 6 + row * 16 + (big ? 4 : 0) + R() * 3));
      S.prop(kind, p.x, R.range(-0.2, 0.1), p.z, p.ry + R.range(-0.5, 0.5) + (R() < 0.3 ? PI / 2 : 0), R.pick([0x8a5a40, 0x4a6a7a, 0x7a7a50, 0x6a4040, 0x507060, 0x909090]), 1, { rz: R.range(-0.05, 0.05) });
      if (!row && R() < 0.35) { const q = tr.at(s, sd * (h + 3)); k.light(q.x, 3, q.z, R.pick([0xffa040, 0xff8030, 0xffd090, 0x80c0ff]), 16, 1.2); k.glows.push([new THREE.Vector3(q.x, 4, q.z), 0xffa040]); k.box(6, 0xffa040, q.x, 4, q.z, 0.25, 0.3, 0.25); k.cyl('planks', 0x886644, q.x, -1, q.z, 0.08, 5, { n: 4 }); }
      if (!row && R() < 0.08) S.fire(p.x, 3.5, p.z, 2);
      if (big) s += 10;
    }
    for (let s = 80; s < tr.len; s += R.range(90, 160)) { // rope bridges and laundry lines
      const a = tr.at(s, -h - 3), b = tr.at(s, h + 3);
      for (const p of [a, b]) k.box('planks', 0x998877, p.x, -1, p.z, 0.4, 9, 0.4);
      let prev = null;
      for (let i = 0; i <= 8; i++) { const t = i / 8, q = [a.x + (b.x - a.x) * t, 7.5 - Math.sin(t * PI) * 1.8, a.z + (b.z - a.z) * t]; if (prev) k.rod('matte', 0x554433, prev, q, 0.04, 3); if (i % 2 && i < 8) k.box('fabric', R.pick([0xc04030, 0xe0c060, 0x4080c0, 0xe0e0e0]), q[0], q[1] - 1, q[2], 0.8, 1, 0.05, { ry: -a.h }); else if (i && i < 8) k.ball(5, 0xffb050, q[0], q[1] - 0.2, q[2], 0.15, { n: 6 }); prev = q; }
    }
    each(S, tr, 220, (s, sd) => { const p = onRoad(tr, s, sd * (h + 90)); S.prop('freighter', p.x, 0, p.z, p.ry + R.range(-0.3, 0.3), R.pick([0x502020, 0x203040, 0x303030])); });
    const c = onRoad(tr, tr.len * 0.7, h + 260); S.prop('carrier', c.x, 0, c.z, c.ry + 0.3);
    searchlights(S, c.x, c.z, 4);
  },
  basin(S, tr) {
    const k = S.k, R = S.rand;
    k.custom.city = cityMat(); k.chunk = 600;
    for (let x = -1500; x < 1500; x += 500) for (let z = 400; z > -tr.len - 1200; z -= 500) k.quad('city', 0xffffff, [x, 0, z], [x + 500, 0, z], [x + 500, 0, z - 500], [x, 0, z - 500], [0, 0, 1, 0, 1, 1, 0, 1]);
    for (let i = 0; i < 500 * S.dens; i++) { const s = R.range(-100, tr.len + 600), x = (R() < 0.5 ? -1 : 1) * R.range(60, 700), p = tr.at(s, x); const tall = Math.abs(x) > 150 && R() < 0.25; k.box('fac' + R.int(0, 2), 0x707880, p.x, 0, p.z, R.range(15, 40), tall ? R.range(50, 180) : R.range(8, 30), R.range(15, 40)); }
    for (let i = 0; i < 200 * S.dens; i++) { const p = tr.at(R.range(0, tr.len + 300), R.range(-60, 60)); k.box('fac0', 0x606060, p.x, 0, p.z, R.range(10, 20), R.range(4, 9), R.range(10, 20)); if (R() < 0.2) sign(k, R.pick(STRIP), p.x, 9, p.z, 8, 0, { gain: 2.5 }); }
    S.refl = null; S.shadowR = 60;
  },
};

function crane(k, p, ry) {
  k.at(p.x, 0, p.z, ry, () => {
    const c = 0xa04a20;
    for (const x of [-8, 8]) for (const z of [-8, 8]) k.box('rust', 0xffa080, x, 0, z, 1.5, 40, 1.5);
    k.box('satin', c, 0, 40, 10, 6, 4, 80, { skip: '' }); k.box('satin', c, 0, 40, -8, 18, 3, 3, { skip: '' }); k.box('satin', c, 0, 40, 8, 18, 3, 3, { skip: '' });
    k.box('satin', c, 0, 44, 0, 3, 18, 3); k.rod('steel', 0x444444, [0, 62, 0], [0, 44, 48], 0.2); k.rod('steel', 0x444444, [0, 62, 0], [0, 44, -28], 0.2);
    k.box(8, 0xff2010, 0, 62, 0, 1, 1, 1); k.box(6, 0xffe0b0, 0, 39.5, 20, 2, 0.5, 2, { skip: 't' });
  });
}
export function searchlights(S, x, z, n = 3, y = 30) {
  S.tick((dt, t, cam, fx) => { for (let i = 0; i < n; i++) { const a = t * 0.3 + i * 1.7, r = 150; fx.beam(x + i * 20 - 30, y, z + i * 30, x + Math.cos(a) * r, y + 300, z + Math.sin(a * 1.3) * r, 5, i % 2 ? 0x80c0ff : 0xfff0d0, 0.25, 2); } });
}
// The Raft seen from a distance.
export function raftMass(S, c, s = 1) {
  const R = S.rand, k = S.k;
  S.prop('carrier', c.x, 0, c.z, 1.2); S.prop('tanker', c.x + 60, 0, c.z - 60, 1.25);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; S.prop('freighter', c.x + Math.cos(a) * 230, 0, c.z + Math.sin(a) * 160, a, R.pick([0x502020, 0x203040, 0x404040])); }
  const kinds = ['shanty', 'houseboat', 'junk', 'trawler', 'sampan', 'yacht'];
  for (let i = 0; i < 260 * S.dens * s; i++) {
    const a = R() * 6.28, r = R.range(0.45, 1), x = c.x + Math.cos(a) * 520 * r, z = c.z + Math.sin(a) * 330 * r;
    S.prop(R.pick(kinds), x, 0, z, R() * 6, R.pick(PAINTS), R.range(1, 1.8));
    if (i % 2 === 0) { const col = R.pick([0xffa040, 0xffc070, 0xff7020, 0xc0e0ff]); k.box(8, col, x, R.range(3, 8), z, 0.8, 0.8, 0.8); k.glows.push([new THREE.Vector3(x, 6, z), col]); }
  }
  searchlights(S, c.x, c.z, 5, 40);
}

let cityM;
function cityMat() {
  if (cityM) return cityM;
  cityM = patch(new THREE.MeshStandardMaterial({ roughness: 0.8 }), 'city', { frag: [['#include <emissivemap_fragment>', `{
        vec2 p = vW.xz; vec3 c = vec3(0.);
        vec2 g = abs(fract(p / 120.) - .5) * 120.; float fw = length(fwidth(p));
        float st = smoothstep(5. + fw, 3., min(g.x, g.y));
        vec2 cell = floor(p / 6.); float on = step(.72, h21(cell));
        float dots = mix(on * smoothstep(.5, .1, length(fract(p / 6.) - .5)) * 3., .12, smoothstep(1., 5., fw));
        vec3 tint = mix(vec3(1., .6, .25), vec3(.8, .9, 1.), step(.8, h21(cell + 3.)));
        c += tint * dots * (.4 + st * 2.5) * .9;
        vec2 G = abs(fract(p / 600. + .3) - .5) * 600.; float fw2 = smoothstep(10. + fw, 6., min(G.x, G.y));
        c += mix(vec3(1., .15, .1), vec3(1., .9, .7), step(G.x, G.y)) * fw2 * 1.2;
        c += vec3(1., .5, .2) * st * .12;
        totalEmissiveRadiance = c; diffuseColor.rgb = vec3(.03, .03, .035) * (.7 + .6 * h21(floor(p / 24.)));
      }`]] });
  cityM.userData.shared = true; cityM.userData.noShadow = true;
  return cityM;
}

// ---------------------------------------------------------------- the thing at the end of the road
const GOAL_SIGN = { chute: 'cosa', hongkong: 'hk', church: 'pearly', sicilia: 'sicilia', checkpoint: 'watch', mall: 'burger', snooze: 'snooze', hops: 'brew', hospital: 'mercy', fedland: 'fed', home: 'greens', gate: 'mews', columns: 'columns', valley: 'i5', north: 'i5' };
function finish(S, tr, g) {
  const k = S.k, R = S.rand, goal = g.p.goal, h = tr.half, end = tr.len + 25, p = onRoad(tr, end), face = p.ry + PI;
  if (g.endless || !goal) return;
  const id = GOAL_SIGN[goal];
  if (['gate', 'columns', 'exit', 'closedgate', 'home', 'fedland', 'checkpoint'].includes(goal) && g.kind !== 'boat') {
    gate(k, p.x, p.z, face, h * 2 + 1, id, { closed: goal === 'closedgate', mat: goal === 'fedland' || goal === 'checkpoint' ? 'concrete' : 'brick' });
    if (goal === 'fedland') { const q = tr.at(end + 120, 0); tower(k, R, q.x, q.z, 80, 40, 90, face, 0); }
    if (goal === 'checkpoint') for (const sd of [-1, 1]) { const q = tr.at(end - 8, sd * (h + 3)); S.prop('sandbags', q.x, 0, q.z, face); S.prop('suv_lo', q.x + sd * 3, 0, q.z, face + 1, 0x111111); }
  } else if (goal === 'pool') {
    const q = tr.at(end + 10, 0);
    k.at(q.x, 0, q.z, face, () => { k.box('tile', 0x80c0e0, 0, 0, 0, 12, 0.3, 7); k.box('satin', 0x2a6a9a, 0, 0.3, 0, 10, 0.02, 5); for (const sd of [-1, 1]) k.box('concrete', 0xcccccc, sd * 7, 0, 0, 2, 0.35, 10); });
    const r = tr.at(end + 30, 0); house(k, R, r.x, r.z, face, { col: 0x90b8e0, two: true });
    for (let x = -h; x <= h; x += 2) { const f = tr.at(end - 6, x); k.box('planks', 0xc0a080, f.x, 0, f.z, 2, 1.8, 0.1, { ry: face }); }
  } else if (id && g.kind !== 'fly') {
    const q = side(tr, end, h + (g.set === 'freeway' ? 12 : 10)); shop(k, R, q.x, q.z, q.ry, id, { w: 22, h: 7, pole: true, pz: 6 });
    gantry(S, tr, end, id);
  } else if (goal === 'camp') {
    for (let i = 0; i < 12; i++) { const q = tr.at(end + R.range(0, 40), (i % 2 ? 1 : -1) * R.range(3, h + 6)); S.prop('tent', q.x, 0, q.z, R() * 6, R.pick([0x806040, 0x506040, 0x704030, 0x405060]), 1.3); }
    const q = tr.at(end + 15, 0); S.fire(q.x, 0, q.z, 2.5);
  } else if (goal === 'pit') { const q = tr.at(end + 10, 0); S.fire(q.x, 0, q.z, 4); for (let i = 0; i < 10; i++) rock(k, R, q.x + Math.cos(i * 0.63) * 5, 0, q.z + Math.sin(i * 0.63) * 5, 1); }
  else if (goal === 'van') { const q = onRoad(tr, end + 10, 0); S.prop('ngvan', q.x, 0, q.z, q.ry + 0.5); k.light(q.x, 6, q.z, 0xff3020, 25, 2); }
  else if (goal === 'deal') { const q = tr.at(end + 8, 0); sign(k, 'ukod', q.x, 3, q.z, 10, face, { gain: 2.5 }); containerS(k, R, q.x, 0, q.z - 3, face + PI / 2, 12); k.light(q.x, 5, q.z + 4, 0xffc080, 20, 1.5); }
  else if (goal === 'tower') { const q = side(tr, end + 40, h + 30); k.box('gloss', 0x101418, q.x, 0, q.z, 40, 400, 40); for (let y = 20; y < 400; y += 40) k.box(5, 0xff3020, q.x, y, q.z, 41, 1.5, 41); sign(k, 'ng', q.x, 30, q.z + 21, 36, 0, { gain: 3, anim: true }); }
  else if (goal === 'cube') { const q = tr.at(end + 500, 0); k.box('gloss', 0x030305, q.x, 0, q.z - 300, 700, 700, 700); for (const sd of [-1, 1]) k.box(6, 0x2060ff, q.x + sd * 350, 0, q.z + 50, 3, 700, 3); k.box(6, 0x2060ff, q.x, 700, q.z + 50, 700, 3, 3); k.box(6, 0x4080ff, q.x, 0, q.z + 51, 30, 40, 2); }
  else if (goal === 'hospital') { const q = tr.at(tr.len + 150, 0); k.box('fac1', 0xd0d0d0, q.x, 0, q.z, 60, 50, 40); k.box(6, 0xff2020, q.x, 50, q.z, 20, 0.5, 5); k.box(6, 0xff2020, q.x, 50, q.z, 5, 0.5, 20); sign(k, 'mercy', q.x, 52, q.z + 20, 30, 0, { gain: 2 }); }
  else if (goal === 'terminal') { const q = tr.at(end + 120, 0); k.box('fac1', 0xa0b0c0, q.x, 0, q.z, 200, 25, 40); sign(k, 'lax', q.x, 26, q.z + 20, 30, face, { gain: 1.5 }); }
  else if (goal === 'float') { S.prop('shanty', p.x, 0, p.z - 40, 0.3, 0x806040, 1.5); }
  else if (goal === 'lax' || goal === 'zone' || goal === 'docks' || goal === 'escape' || goal === 'practice' || goal === 'ground') { if (g.kind !== 'boat') gantry(S, tr, end, goal === 'lax' ? 'lax' : goal === 'practice' ? 'm5' : goal === 'escape' ? 'alcan' : 'csv'); }
  if (g.set === 'canals' && goal === 'home') for (let i = 0; i < 8; i++) { const q = tr.at(end + 30 + R() * 30, R.range(-30, 30)); S.prop('houseboat', q.x, 0, q.z, R() * 6, R.pick(PAINTS)); k.light(q.x, 5, q.z, 0xffb060, 20, 1.5); }
}

export function buildRoute(S, g) {
  const tr = g.track, p = g.p; S.sim = g;
  let mood = ROUTE_MOOD[g.set] || 'night';
  if (p.night) mood = g.set === 'sea' ? 'seanight' : 'night';
  if (p.day) mood = g.set === 'runway' ? 'golden' : 'day';
  if (g.set === 'freeway' && p.goal === 'north' && !p.day) mood = 'golden';
  if (g.ch === 22 || g.ch === 23) mood = g.set === 'freeway' ? 'day' : mood;
  if (g.ch === 29 || g.ch === 25) mood = 'dusk';
  if (g.ch === 21) mood = 'day';
  S.setMood(p.mood || mood, g.set === 'basin' ? { fog: 0.0012 } : g.set === 'sea' ? { fog: 0.0016 } : {});
  S.shadowR = g.kind === 'skate' ? 22 : 40;
  S.k.sparse = true; // along a road only mid-sized pieces are bevelled
  (DRESS[g.set] || DRESS.strip)(S, tr, g);
  finish(S, tr, g);
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let s = -150; s < tr.len + 400; s += 50) { tr.at(s, 0, P); x0 = Math.min(x0, P.x); x1 = Math.max(x1, P.x); z0 = Math.min(z0, P.z); z1 = Math.max(z1, P.z); }
  S.bounds = [x0 - 90, z0 - 60, x1 + 90, z1 + 60];
}
