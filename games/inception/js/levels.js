// Dream layouts. Pure and deterministic: the hub and every browser build the
// same city, hotel and citadel from a contract index.
import { CONTRACTS } from './tuning.js';
import { rng } from './util.js';

class Builder {
  constructor(idx, seed) {
    this.L = { idx, boxes: [], groups: [], objs: [], rooms: [], spawns: [], decor: [], zones: [], route: [], checks: [], pits: [], side: [] };
    this.x = 0; this.y = 0; this.r = rng(seed);
  }
  box(x0, y0, x1, y1, m = 'ground', o = {}) {
    const b = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), m, ...o };
    this.L.boxes.push(b); return b;
  }
  // ground slab whose top is y
  floor(x0, x1, y, m = 'ground', depth = 30) { return this.box(x0, y - depth, x1, y, m); }
  ledge(x0, x1, y, m = 'ledge', o = {}) { return this.box(x0, y - 0.3, x1, y, m, { one: 0, ...o }); }
  group(kind, on, o = {}) { const g = { id: this.L.groups.length, kind, init: on, ...o }; this.L.groups.push(g); return g.id; }
  obj(type, x, y, o = {}) { const ob = { id: this.L.objs.length, type, x, y, g: 0, ...o }; this.L.objs.push(ob); return ob; }
  spawn(k, x, y, o = {}) { this.L.spawns.push({ k, x, y, ...o }); }
  deco(k, x, y, o = {}) { this.L.decor.push({ k, x, y, ...o }); }
  zone(k, x0, x1, y0, y1, o = {}) { this.L.zones.push({ k, x0, x1, y0, y1, ...o }); }
  go(x, y = this.y, o = {}) { this.L.route.push({ x, y, ...o }); }
  check(x, y = this.y) { this.L.checks.push({ x, y }); }
}

function stairFold(B, xr, y, h, label) {
  const steps = Math.ceil(h / 1.6), rise = h / steps, run = 2.4, x0 = xr - (steps - 1) * run;
  const g = B.group('fold', false, { style: 'stair', hx: xr, hy: y, len: h, dir: 1, x0, rise, run, steps });
  for (let i = 1; i < steps; i++) B.box(x0 + (i - 1) * run, y, x0 + i * run, y + i * rise, 'foldstep', { grp: g, i });
  const s = B.obj('seam', x0 - 1.5, y, { grp: g, label });
  B.go(s.x, y, { use: s.id });
  return g;
}

// ------------------------------------------------------------------ city
const city = {
  start(B) {
    B.box(-12, -30, -4, 40, 'edge');
    B.floor(-4, 26, 0);
    B.zone('quay', -4, 26, 0, 20);
    B.L.start = { x: 2, y: 0 };
    B.check(2);
    B.deco('lamp', 6, 0); B.deco('lamp', 18, 0); B.deco('bench', 11, 0);
    B.spawn('civ', 14, 0); B.spawn('civ', 21, 0);
    B.go(24);
    B.x = 26;
  },
  // a canal crossed by folding a facade down into a bridge
  canal(B, w = 13) {
    const x = B.x, y = B.y;
    const g = B.group('fold', false, { style: 'bridge', hx: x, hy: y, len: w, dir: 1 });
    B.box(x, y - 0.8, x + w, y, 'fold', { grp: g });
    const s = B.obj('seam', x - 1.6, y, { grp: g, label: 'Fold a bridge' });
    B.zone('canal', x, x + w, y - 8, y);
    B.L.pits.push({ x0: x, x1: x + w, y: y - 7 });
    B.go(x - 1.6, y, { use: s.id });
    B.floor(x + w, x + w + 8, y);
    B.go(x + w + 4, y);
    B.x = x + w + 8;
  },
  street(B, len, foes, o = {}) {
    const x = B.x, y = B.y;
    B.floor(x, x + len, y);
    B.zone(o.zone || 'street', x, x + len, y, y + 20);
    for (let i = 6; i < len - 2; i += 12) B.deco('lamp', x + i, y);
    if (o.whisper !== undefined) {
      const w = B.obj('whisper', x + len * 0.62, y, { n: o.whisper });
      B.go(w.x, y, { use: w.id, opt: o.whisper === 2 });
    } else B.go(x + len - 3, y);
    foes.forEach((k, i) => B.spawn(k, x + len * (0.35 + 0.6 * (i / Math.max(1, foes.length))), y));
    if (o.cover) { B.box(x + len * 0.3, y, x + len * 0.3 + 2.2, y + 1.2, 'crate'); }
    B.deco('cafe', x + len * 0.5, y);
    B.check(x + 2, y);
    if (o.whisper !== undefined) B.go(x + len - 2, y);
    B.x = x + len;
  },
  // a false front hides the arcade; the totem dissolves it
  veil(B) {
    const x = B.x, y = B.y;
    B.floor(x, x + 22, y);
    B.box(x + 6, y + 5, x + 20, y + 30, 'block');
    const g = B.group('veil', true, { x: x + 6.5, y: y + 2.5 });
    B.box(x + 6, y, x + 7, y + 5, 'veil', { grp: g });
    B.zone('arcade', x + 6, x + 20, y, y + 5);
    B.go(x + 3.5, y, { totem: g });
    B.obj('vial', x + 13, y);
    B.go(x + 21, y);
    B.x = x + 22;
  },
  // climb onto rooftops by folding out a grand stair
  stairs(B, h = 8) {
    const x = B.x, y = B.y;
    B.floor(x, x + 16, y);
    B.zone('street', x, x + 16, y, y + 20);
    stairFold(B, x + 16, y, h, 'Fold a staircase');
    B.floor(x + 16, x + 30, y + h, 'roof');
    B.zone('roofs', x + 16, x + 30, y + h, y + h + 20);
    B.y = y + h; B.x = x + 30;
    B.go(x + 20, B.y);
    B.check(x + 19, B.y);
  },
  roofs(B, whisper) {
    let x = B.x; const y = B.y;
    const gap = (w, dy, len) => {
      B.L.pits.push({ x0: x, x1: x + w, y: y - 12 });
      B.zone('gap', x, x + w, y - 12, y);
      B.go(x - 0.6, B.y, { jump: true });
      x += w; B.y += dy;
      B.floor(x, x + len, B.y, 'roof');
      B.zone('roofs', x, x + len, B.y, B.y + 20);
      B.deco('chimney', x + len * 0.7, B.y);
      const x0 = x; x += len; return x0;
    };
    let a = gap(4.5, 1, 16);
    B.spawn('gunner', a + 12, B.y); B.spawn('agent', a + 8, B.y);
    B.go(a + 8, B.y);
    // hidden lucid stair up to a cache
    const g = B.group('lucid', false, { x: a + 6, y: B.y + 3 });
    B.ledge(a + 3, a + 6.5, B.y + 2.4, 'lucid', { grp: g });
    B.ledge(a + 8, a + 12, B.y + 4.6, 'lucid', { grp: g });
    B.obj('cache', a + 10, B.y + 4.6, { grp: g });
    a = gap(5, -1.5, 18);
    const w = B.obj('whisper', a + 9, B.y, { n: whisper });
    B.spawn('agent', a + 6, B.y); B.spawn('agent', a + 13, B.y);
    B.go(w.x, B.y, { use: w.id, opt: whisper === 2 });
    B.check(a + 2, B.y);
    B.x = x;
  },
  // the whole far bank of the city folds over to carry the crew across the river
  grand(B) {
    const x = B.x, y = B.y, w = 34;
    const g = B.group('fold', false, { style: 'grand', hx: x, hy: y, len: w, dir: 1 });
    B.L.grand = g;
    B.box(x, y - 1, x + w, y, 'foldgrand', { grp: g });
    B.zone('river', x, x + w, y - 14, y);
    B.L.pits.push({ x0: x, x1: x + w, y: y - 12 });
    const s = B.obj('seam', x - 2, y, { grp: g, label: 'Fold the city', grand: true });
    B.go(x - 2, y, { use: s.id });
    B.floor(x + w, x + w + 10, y, 'roof');
    B.zone('roofs', x + w, x + w + 10, y, y + 20);
    B.go(x + w / 2, y); B.go(x + w + 5, y);
    B.x = x + w + 10;
  },
  descend(B) {
    // step back down to street level over terraces
    let x = B.x;
    while (B.y > 0.01) {
      const d = Math.min(B.y, 3.5);
      B.y -= d;
      B.floor(x, x + 6, B.y, B.y > 0 ? 'roof' : 'ground');
      B.zone('roofs', x, x + 6, B.y, B.y + 20);
      x += 6;
      B.go(x - 3, B.y);
    }
    B.x = x;
  },
  plaza(B, foes) {
    const x = B.x, y = B.y, len = 40;
    B.floor(x, x + len, y);
    B.zone('plaza', x, x + len, y, y + 20);
    B.check(x + 2, y);
    // optional high road with the third whisper
    const g = B.group('fold', false, { style: 'stair', hx: x + 14, hy: y, len: 5, dir: 1, x0: x + 6 });
    B.ledge(x + 6, x + 9.5, y + 1.8, 'foldstep', { grp: g, i: 1 });
    B.ledge(x + 10.5, x + 14, y + 3.6, 'foldstep', { grp: g, i: 2 });
    const s = B.obj('seam', x + 4, y, { grp: g, label: 'Fold a fire escape' });
    B.ledge(x + 15, x + 27, y + 5.2, 'balcony');
    const w = B.obj('whisper', x + 23, y + 5.2, { n: 2 });
    side(B, [{ x: s.x, y, use: s.id }, { x: x + 7.8, y: y + 1.8, hop: true }, { x: x + 12, y: y + 3.6, hop: true }, { x: x + 17, y: y + 5.2, hop: true }, { x: w.x, y: w.y, use: w.id }, { x: x + 29, y }]);
    foes.forEach((k, i) => B.spawn(k, x + 14 + i * (20 / foes.length), y));
    B.spawn('gunner', x + 25, y + 5.2, { perch: true });
    B.deco('fountain', x + 31, y);
    B.box(x + 34.5, y, x + 35.5, y + 1.3, 'crate');
    B.go(x + 20, y); B.go(x + len - 2, y);
    B.x = x + len;
  },
  depot(B) {
    const x = B.x, y = B.y;
    B.floor(x, x + 40, y);
    B.box(x + 8, y + 9, x + 44, y + 30, 'block');
    B.box(x + 40, y, x + 46, y + 30, 'edge');
    B.zone('depot', x + 8, x + 40, y, y + 9);
    B.check(x + 4, y);
    const sab = B.obj('sabotage', x + 13, y, { label: 'Cut the alarm line', effect: 'Fewer guards wake in the hotel' });
    B.go(sab.x, y, { use: sab.id, opt: true });
    const d = B.obj('drop', x + 28, y, { label: 'Go under' });
    B.obj('rig', x + 33, y, { label: 'Van' });
    B.L.anchor = { x: x + 24, y };
    B.L.drop = d.id;
    B.L.raid = [{ x: x + 10, y }, { x: x + 38, y }];
    B.go(d.x, y, { use: d.id });
    B.x = x + 40;
  },
};

// ------------------------------------------------------------------ hotel
const DOOR = 4;
// A walled room. left/right give the height of a doorway above the floor.
function shell(B, x0, y0, w, h, { left = null, right = null } = {}) {
  const t = 2;
  B.box(x0 - t, y0 - t, x0 + w + t, y0, 'hfloor');
  B.box(x0 - t, y0 + h, x0 + w + t, y0 + h + t, 'hceil');
  const side = (xa, door) => {
    if (door === null) { B.box(xa, y0, xa + t, y0 + h, 'wall'); return; }
    if (door > 0) B.box(xa, y0, xa + t, y0 + door, 'wall');
    if (door + DOOR < h) B.box(xa, y0 + door + DOOR, xa + t, y0 + h, 'wall');
  };
  side(x0 - t, left); side(x0 + w, right);
}
function addRoom(B, x, y, w, h, o) {
  const r = { id: B.L.rooms.length, x0: x, y0: y, x1: x + w, y1: y + h, ...o };
  B.L.rooms.push(r); return r;
}
function side(B, steps, kind = 'whisper') { B.L.side.push({ at: B.L.route.length, steps, kind }); }

const hotel = {
  corridor(B, len, o = {}) {
    const x = B.x, y = B.y;
    B.box(x, y - 2, x + len, y, 'hfloor');
    B.box(x, y + DOOR, x + len, y + DOOR + 2, 'hceil');
    B.zone('corridor', x - 2, x + len + 2, y, y + DOOR);
    if (o.check) B.check(x + len / 2, y);
    B.x += len;
  },
  lobby(B) {
    const w = 30, h = 11;
    shell(B, 0, 0, w, h, { right: 0 });
    B.zone('lobby', 0, w, 0, h);
    B.L.start = { x: 6, y: 0 };
    B.obj('lift', 2.5, 0, { label: 'Rise to Rainmarket' });
    B.check(6, 0);
    B.deco('chandelier', 15, h); B.deco('desk', 21, 0);
    B.spawn('civ', 13, 0); B.spawn('civ', 18, 0); B.spawn('civ', 25, 0);
    B.go(28, 0);
    B.x = w + 2; B.y = 0;
  },
  // Tall room with its exit high in the right wall: roll right, walk up the wall.
  climb(B, { w = 16, h = 18, foes = [], teach } = {}) {
    const x = B.x + 2, y = B.y, door = h - DOOR;
    shell(B, x, y, w, h, { left: 0, right: door });
    const room = addRoom(B, x, y, w, h, { name: 'Atrium', cycle: [0, 1] });
    B.zone('atrium', x, x + w, y, y + h);
    B.deco('chandelier', x + w / 2, y + h);
    foes.forEach((k, i) => B.spawn(k, x + 8 + i * 3, y, { room: room.id }));
    B.go(x + w - 5, y, { roll: 1, room: room.id, teach });
    B.go(x + w + 5, y + door, { g: 1, exit: true });
    B.x = x + w + 2; B.y = y + door;
  },
  // Long gallery built for the rolling brawl.
  gallery(B, { w = 30, h = 9, foes = [], whisper, cache, cycle = [0, 2] } = {}) {
    const x = B.x + 2, y = B.y;
    shell(B, x, y, w, h, { left: 0, right: 0 });
    const room = addRoom(B, x, y, w, h, { name: 'Long Gallery', cycle, brawl: true });
    B.zone('gallery', x, x + w, y, y + h);
    for (let i = 7; i < w; i += 8) B.deco('chandelier', x + i, y + h);
    foes.forEach((k, i) => B.spawn(k, x + 11 + i * ((w - 15) / foes.length), y, { room: room.id }));
    if (cache) {
      // a keepsake that can only be reached walking on the ceiling
      const o = B.obj('cache', x + w * 0.5, y + h, { g: 2, room: room.id });
      side(B, [{ x: x + w * 0.4, y, roll: 2, room: room.id }, { x: o.x, y: o.y, g: 2, use: o.id }, { x: o.x, y: o.y, g: 2, roll: 0, room: room.id }], 'cache');
    }
    if (whisper !== undefined) {
      const o = B.obj('whisper', x + w * 0.6, y, { n: whisper, room: room.id });
      B.go(o.x, y, { use: o.id });
    }
    B.go(x + w - 3, y, { upright: room.id });
    B.x = x + w + 2;
  },
  // The whisper hangs in a ceiling alcove.
  mirror(B, whisper, foes) {
    const w = 22, h = 13, x = B.x + 2, y = B.y;
    shell(B, x, y, w, h, { left: 0, right: 0 });
    const room = addRoom(B, x, y, w, h, { name: 'Mirror Room', cycle: [0, 2] });
    B.zone('mirror', x, x + w, y, y + h);
    B.box(x + 6, y + h - 2.2, x + 7, y + h, 'hledge');
    B.box(x + 15, y + h - 2.2, x + 16, y + h, 'hledge');
    const o = B.obj('whisper', x + 11, y + h, { n: whisper, g: 2, room: room.id });
    foes.forEach((k, i) => B.spawn(k, x + 13 + i * 4, y, { room: room.id }));
    const steps = [{ x: x + 11, y, roll: 2, room: room.id }, { x: x + 11, y: y + h, g: 2, use: o.id }, { x: x + 11, y: y + h, g: 2, roll: 0, room: room.id }];
    if (whisper === 2) side(B, steps); else B.L.route.push(...steps);
    B.go(x + w - 3, y, { upright: room.id });
    B.x = x + w + 2;
  },
  well(B, depth) {
    const w = 12, x = B.x + 2, y = B.y - depth, h = depth + DOOR + 2;
    shell(B, x, y, w, h, { left: depth, right: 0 });
    B.zone('shaft', x, x + w, y, y + h);
    // service rungs for anyone climbing back up
    const n = Math.ceil(depth / 2.4);
    for (let i = 1; i <= n; i++) {
      const near = (n - i) % 2 === 0;
      B.ledge(near ? x : x + 5, near ? x + 4 : x + 9, y + (depth * i) / n, 'grate');
    }
    B.obj('vial', x + 10.5, y);
    B.go(x + 10.6, y);
    B.x = x + w + 2; B.y = y;
  },
  bar(B, foes) {
    const w = 34, h = 9, x = B.x + 2, y = B.y;
    shell(B, x, y, w, h, { left: 0, right: 0 });
    B.zone('bar', x, x + w, y, y + h);
    B.deco('barcounter', x + 12, y); B.deco('chandelier', x + 9, y + h); B.deco('chandelier', x + 24, y + h);
    B.ledge(x + 21, x + 29, y + 3.6, 'mezz');
    B.ledge(x + 16.5, x + 20, y + 1.8, 'table');
    const sab = B.obj('sabotage', x + 26, y + 3.6, { label: 'Rig extra charges', effect: 'The citadel postern is blown open' });
    side(B, [{ x: x + 15, y }, { x: x + 18, y: y + 1.8, hop: true }, { x: sab.x, y: sab.y, hop: true, use: sab.id }, { x: x + 31, y }], 'sabotage');
    foes.forEach((k, i) => B.spawn(k, x + 10 + i * (20 / foes.length), y));
    B.go(x + w - 3, y);
    B.x = x + w + 2;
  },
  suite(B) {
    const w = 30, h = 9, x = B.x + 2, y = B.y;
    shell(B, x, y, w, h, { left: 0 });
    B.zone('suite', x, x + w, y, y + h);
    B.check(x + 3, y);
    const d = B.obj('drop', x + 17, y, { label: 'Go deeper' });
    B.obj('rig', x + 24, y, { label: 'Lift charges' });
    B.L.anchor = { x: x + 13, y };
    B.L.drop = d.id;
    B.L.raid = [{ x: x + 2, y }, { x: x + 28, y }];
    B.deco('chandelier', x + 15, y + h);
    B.go(d.x, y, { use: d.id });
    B.x = x + w;
  },
};

// ------------------------------------------------------------------ citadel
const fort = {
  start(B) {
    B.box(-14, -30, -6, 60, 'edge');
    B.floor(-6, 28, 0, 'snow');
    B.zone('slope', -6, 28, 0, 30);
    B.L.start = { x: 4, y: 0 };
    B.obj('lift', 0.5, 0, { label: 'Rise to Hotel Aurel' });
    B.check(4, 0);
    B.go(24, 0);
    B.x = 28;
  },
  icewall(B, teach) {
    const x = B.x, y = B.y;
    B.floor(x, x + 18, y, 'snow');
    B.zone('slope', x, x + 18, y, y + 30);
    const g = B.group('brittle', true, { x: x + 10.5, y: y + 3 });
    B.box(x + 9, y, x + 12, y + 14, 'ice', { grp: g });
    B.box(x + 8, y + 14, x + 13, y + 60, 'rock');
    B.go(x + 5, y, { quake: g, teach });
    B.go(x + 16, y);
    B.x = x + 18;
  },
  field(B, len, foes, o = {}) {
    const x = B.x, y = B.y;
    B.floor(x, x + len, y, 'snow');
    B.zone('slope', x, x + len, y, y + 30);
    B.check(x + 2, y);
    foes.forEach((k, i) => B.spawn(k, x + len * 0.45 + i * (len * 0.5 / foes.length), y));
    B.box(x + len * 0.25, y, x + len * 0.25 + 2.5, y + 1.3, 'rock');
    if (o.vial) B.obj('vial', x + len * 0.6, y);
    if (o.ambush) B.L.ambushX = x + 4;
    if (o.cache) {
      const cx = x + len * 0.5, g = B.group('lucid', false, { x: cx, y: y + 3 });
      B.ledge(cx - 6, cx - 2.5, y + 2.4, 'lucid', { grp: g });
      B.ledge(cx - 1, cx + 4, y + 4.6, 'lucid', { grp: g });
      B.obj('cache', cx + 1.5, y + 4.6, { grp: g });
    }
    B.go(x + len - 2, y);
    B.x = x + len;
  },
  // a crevasse; a quake from above topples a serac across it
  chasm(B) {
    const x = B.x, y = B.y, w = 16;
    const g = B.group('shake', false, { x: x + w / 2, y, len: w });
    B.box(x, y - 1.2, x + w, y, 'icebridge', { grp: g });
    B.zone('chasm', x, x + w, y - 14, y);
    B.L.pits.push({ x0: x, x1: x + w, y: y - 12 });
    B.go(x - 2.5, y, { quake: g });
    B.floor(x + w, x + w + 10, y, 'snow');
    B.zone('slope', x + w, x + w + 10, y, y + 30);
    B.go(x + w + 5, y);
    B.x = x + w + 10;
  },
  rampart(B) {
    const x = B.x, y = B.y, h = 9;
    B.floor(x, x + 34, y, 'snow');
    B.zone('slope', x, x + 34, y, y + 30);
    // supply bunker under the wall; its postern opens only if charges were rigged upstairs
    const p = B.group('postern', true, { x: x + 6, y: y + 2 });
    B.L.postern = p;
    B.box(x + 5, y + 3.6, x + 17, y + 5, 'concrete');
    B.box(x + 16, y, x + 17, y + 3.6, 'concrete');
    B.box(x + 5, y, x + 6, y + 3.6, 'postern', { grp: p });
    B.zone('bunker', x + 6, x + 16, y, y + 3.6);
    B.ledge(x + 0.5, x + 4, y + 2.5, 'catwalk');
    const c = B.obj('cache', x + 13, y, { grp: p, inv: true });
    B.obj('vial', x + 10, y);
    side(B, [{ x: x + 3, y }, { x: c.x, y, use: c.id }, { x: x + 3, y }], 'postern');
    B.go(x + 2.2, y + 2.5, { hop: true });
    B.go(x + 8, y + 5, { hop: true });
    B.go(x + 18.5, y);
    stairFold(B, x + 34, y, h, 'Fold a rampart stair');
    B.floor(x + 34, x + 60, y + h, 'concrete');
    B.zone('rampart', x + 34, x + 60, y + h, y + h + 30);
    B.y = y + h; B.x = x + 60;
    B.spawn('gunner', x + 55, B.y); B.spawn('agent', x + 48, B.y);
    B.check(x + 37, B.y);
    B.go(x + 57, B.y);
  },
  hall(B, len, foes, o = {}) {
    const x = B.x, y = B.y, h = 10;
    B.floor(x, x + len, y, 'concrete');
    B.box(x, y + h, x + len, y + h + 30, 'concrete');
    B.zone(o.zone || 'hall', x, x + len, y, y + h);
    B.check(x + 3, y);
    foes.forEach((k, i) => B.spawn(k, x + 12 + i * ((len - 16) / foes.length), y));
    if (o.perch) { B.ledge(x + len - 14, x + len - 7, y + 3.2, 'catwalk'); B.spawn('gunner', x + len - 10, y + 3.2, { perch: true }); }
    if (o.vial) B.obj('vial', x + 6, y);
    B.go(x + len - 2, y);
    B.x = x + len;
  },
  blast(B) {
    const x = B.x, y = B.y;
    B.floor(x, x + 16, y, 'concrete');
    B.box(x, y + 10, x + 16, y + 40, 'concrete');
    B.box(x + 7, y + 4.5, x + 10, y + 10, 'concrete');
    const g = B.group('veil', true, { x: x + 8, y: y + 2 });
    B.box(x + 7.5, y, x + 9, y + 4.5, 'veil', { grp: g });
    B.zone('hall', x, x + 16, y, y + 10);
    B.go(x + 4, y, { totem: g });
    B.x = x + 16;
  },
  core(B, r) {
    const x = B.x, y = B.y, w = 46, h = 15;
    B.floor(x, x + w, y, 'concrete');
    B.box(x, y + h, x + w + 2, y + h + 30, 'concrete');
    B.box(x, y + 10, x + 1.5, y + h, 'concrete');
    B.zone('core', x, x + w, y, y + h);
    B.check(x + 4, y);
    B.ledge(x + 5, x + 11, y + 3.4, 'catwalk'); B.ledge(x + 36, x + 42, y + 3.4, 'catwalk');
    const truth = r.int(0, 2);
    B.L.vaults = [0, 1, 2].map(i => B.obj('vault', x + 14 + i * 9, y, { truth: i === truth, n: i }).id);
    B.L.arena = { x0: x + 1.5, x1: x + w, y, h };
    B.L.boss = { x: x + 36, y };
    B.go(x + 12, y, { boss: true });
    const v = B.L.objs[B.L.vaults[truth]];
    B.go(v.x, y, { use: v.id, reveal: true });
    // the way out splits open once the idea takes root
    const g = B.group('escape', true, { x: x + w + 1, y: y + 3 });
    B.L.escapeGrp = g;
    B.box(x + w, y, x + w + 2, y + 7, 'seal', { grp: g });
    B.box(x + w, y + 7, x + w + 2, y + h, 'concrete');
    B.floor(x + w, x + w + 2, y, 'concrete');
    B.x = x + w + 2;
  },
  escape(B) {
    let x = B.x, y = B.y;
    const R = B.L.escape = [];
    const seg = (len, gap, dy) => {
      if (gap) { B.L.pits.push({ x0: x, x1: x + gap, y: y - 14 }); B.zone('chasm', x, x + gap, y - 14, y); R.push({ x: x - 0.6, y, jump: true }); }
      x += gap; y += dy;
      B.floor(x, x + len, y, 'snow');
      B.zone('cliff', x, x + len, y, y + 30);
      x += len;
    };
    seg(22, 0, 0); R.push({ x: x - 10, y });
    seg(14, 4.5, -1.5); seg(12, 5, 1); seg(14, 5, -2); seg(26, 4.5, -1);
    const k = B.obj('kick', x - 5, y, { label: 'Kick' });
    B.L.kick = k.id;
    B.L.edge = x;
    B.L.pits.push({ x0: x, x1: x + 200, y: y - 25 });
    B.zone('void', x, x + 60, y - 30, y + 30);
    R.push({ x: k.x, y, kick: true });
    B.x = x; B.y = y;
  },
};

function limbo() {
  const B = new Builder(3, 5);
  B.box(-14, -30, -6, 60, 'edge');
  B.floor(-6, 22, 0, 'sand');
  B.L.start = { x: 0, y: 0 };
  B.box(25, -30, 33, 1.2, 'ruin');
  B.box(36.5, -30, 44, 2.6, 'ruin');
  B.box(47, -30, 64, 2.6, 'ruin');
  B.L.pits.push({ x0: 20, x1: 200, y: -8 });
  B.L.edge = 64;
  B.zone('shore', -6, 120, 0, 40);
  B.go(21, 0, { jump: true }); B.go(32, 1.2, { jump: true }); B.go(43, 2.6, { jump: true }); B.go(70, 2.6, { leap: true });
  return finish(B);
}

function finish(B) {
  const L = B.L;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const z of L.zones) { x0 = Math.min(x0, z.x0); x1 = Math.max(x1, z.x1); y0 = Math.min(y0, z.y0); y1 = Math.max(y1, z.y1); }
  L.bounds = { x0, y0, x1, y1 };
  L.whispers = L.objs.filter(o => o.type === 'whisper').map(o => o.id);
  return L;
}

function build(c) {
  const C = CONTRACTS[c], r = rng(C.seed), hard = c;
  const more = (a, b = [], d = []) => [...a, ...(hard >= 1 ? b : []), ...(hard >= 2 ? d : [])];

  // ---- 1 city
  let B = new Builder(0, C.seed);
  city.start(B);
  city.canal(B, 12);
  city.street(B, 34, more(['agent', 'civ', 'civ'], ['agent']), { cover: false });
  city.veil(B);
  city.street(B, 36, more(['agent', 'agent', 'civ'], ['gunner'], ['agent']), { whisper: 0, cover: true });
  if (c === 1) city.canal(B, 14);
  city.stairs(B, 8);
  city.roofs(B, 1);
  city.grand(B);
  city.descend(B);
  if (c === 2) { city.canal(B, 14); city.street(B, 26, ['mimic', 'agent', 'brute']); }
  city.plaza(B, more(['agent', 'brute', 'civ'], ['agent'], ['mimic']));
  city.depot(B);
  const L0 = finish(B);

  // ---- 2 hotel
  B = new Builder(1, C.seed + 1);
  hotel.lobby(B);
  hotel.corridor(B, 8);
  hotel.climb(B, { teach: true, w: 16, h: 16 });
  hotel.corridor(B, 8, { check: true });
  hotel.gallery(B, { foes: more(['agent', 'agent', 'civ'], ['agent'], ['gunner']), whisper: 0 });
  hotel.corridor(B, 6, { check: true });
  hotel.mirror(B, 1, more(['agent', 'gunner'], ['agent']));
  hotel.corridor(B, 6);
  hotel.well(B, B.y);
  hotel.corridor(B, 6, { check: true });
  hotel.bar(B, more(['agent', 'gunner', 'mimic'], ['brute'], ['agent']));
  hotel.corridor(B, 6, { check: true });
  if (c !== 1) {
    hotel.gallery(B, { w: 34, h: 9, foes: more(['agent', 'brute', 'gunner'], ['agent'], ['agent']), cache: true });
    hotel.corridor(B, 6, { check: true });
    hotel.mirror(B, 2, more(['agent', 'agent'], ['gunner']));
  } else {
    hotel.mirror(B, 2, ['agent', 'brute']);
    hotel.corridor(B, 6, { check: true });
    hotel.gallery(B, { w: 34, h: 9, foes: ['agent', 'brute', 'gunner', 'agent'], cache: true });
  }
  hotel.corridor(B, 8, { check: true });
  hotel.suite(B);
  const L1 = finish(B);

  // ---- 3 citadel
  B = new Builder(2, C.seed + 2);
  fort.start(B);
  fort.icewall(B, true);
  fort.field(B, 40, more(['agent', 'agent', 'gunner'], ['agent'], ['brute']), { cache: true });
  fort.chasm(B);
  fort.field(B, c === 2 ? 40 : 30, more(['agent', 'mimic'], ['gunner'], ['agent', 'agent']), { ambush: true });
  if (c >= 1) fort.icewall(B);
  fort.rampart(B);
  fort.hall(B, 36, more(['agent', 'brute'], ['agent'], ['agent']), { perch: true });
  fort.blast(B);
  fort.hall(B, 30, more(['agent', 'agent', 'mimic'], ['gunner'], ['brute']), { vial: true, zone: 'lab' });
  fort.core(B, r);
  fort.escape(B);
  const L2 = finish(B);
  return [L0, L1, L2];
}

const cache = new Map();
export function buildLevels(c) {
  if (!cache.has(c)) cache.set(c, [...build(c), limbo()]);
  return cache.get(c);
}
// Each simulation needs its own switchable collision flags.
export function instance(L) {
  return L.boxes.map(b => ({ ...b }));
}
export function roomAt(L, x, y) {
  for (const r of L.rooms) if (x > r.x0 - 0.6 && x < r.x1 + 0.6 && y > r.y0 - 0.1 && y < r.y1 + 0.1) return r;
  return null;
}
