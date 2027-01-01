// The kitchen simulation. Runs identically in the browser and on the hub.
import { T, FEEL, clamp, rng } from './tuning.js';
import { INGS, PARTS, DISHES, DISH, GLYPH, ING, fits } from './menu.js';
import { LEVELS } from './levels.js';

export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const KIND = {
  '.': 'floor', '1': 'floor', '2': 'floor', ' ': 'void', X: 'wall', '#': 'counter', E: 'counter', Q: 'counter',
  C: 'board', P: 'stove', F: 'stove', Y: 'stove', V: 'serve', R: 'ret', W: 'sink', D: 'rack', B: 'bin',
  '>': 'belt', _: 'belt', '<': 'belt', '^': 'belt', '}': 'walk', ']': 'walk', '{': 'walk', '[': 'walk',
  ':': 'road', '=': 'gate', '@': 'portal', '*': 'ice',
};
const DIRCH = { '>': 0, _: 1, '<': 2, '^': 3, '}': 0, ']': 1, '{': 2, '[': 3 };
const WALK = new Set(['floor', 'walk', 'road', 'gate', 'portal', 'ice']);
const HOLD = new Set(['counter', 'board', 'stove', 'belt']);
export const isWalkKind = k => WALK.has(k);
export const holds = k => HOLD.has(k);

export const WORK = { NONE: 0, CHOP: 1, WASH: 2 };

export class Kitchen {
  constructor(o = {}) {
    this.li = clamp(o.level | 0, 0, LEVELS.length - 1);
    this.L = LEVELS[this.li];
    this.seed = (o.seed ?? 1) >>> 0;
    this.rand = rng(this.seed);
    this.mirror = !!o.mirror;
    this.len = o.len ?? this.L.sec;
    this.t = -(o.countdown ?? T.countdownSec);
    this.relax = o.relax ? 1 : 0;      // assist: slower orders, no burning
    this.menu = this.L.menu.map(k => DISH[k]);
    this.scale = o.scale ?? 1;         // star threshold scale
    this.stars = this.L.stars.map(s => Math.round(s * this.scale * (this.len / this.L.sec) / 10) * 10 || 10);
    this.events = [];
    this.mute = false;
    this.items = new Map();
    this.nextId = 1;
    this.loose = [];                   // items on the floor or in the air
    this.orders = [];
    this.orderSeq = 0;
    this.bag = [];
    this.orderT = 0;
    this.score = 0; this.combo = 0; this.bestCombo = 0;
    this.stats = { served: 0, failed: 0, tips: 0, base: 0, lost: 0, fires: 0, assists: 0, burnt: 0, catches: 0 };
    this.returns = [];
    this.over = false;
    this.cars = [];
    this.carSeq = 0;
    this.out = [];                     // mirror: commands for the hub
    this.build();
    this.chefs = [0, 1].map(i => this.makeChef(i));
    this.plates = this.plateCount();
    if (!this.mirror) {
      const first = (this.L.first ?? []).map(k => DISH[k]);
      for (let i = 0; i < (o.orders ?? T.startOrders); i++) this.addOrder(first[i], true);
    }
    this.orderT = this.L.gap ?? T.orderGapSec;
  }

  build() {
    const L = this.L;
    this.h = L.map.length; this.w = Math.max(...L.map.map(r => r.length));
    this.tiles = []; this.spawns = [];
    this.gates = (L.gates ?? []).map(g => ({ ...g, open: true, warn: false }));
    for (let z = 0; z < this.h; z++) for (let x = 0; x < this.w; x++) {
      const ch = L.map[z][x] ?? ' ';
      const ing = GLYPH[ch];
      const k = ing !== undefined ? 'crate' : KIND[ch] ?? 'void';
      const tile = { i: z * this.w + x, x, z, k, ch, ing: ing ?? -1, dir: DIRCH[ch] ?? 0, item: null, fire: 0, fireT: 0, n: 0, prog: 0, belt: 0, gate: -1, link: -1, ware: -1 };
      this.tiles.push(tile);
      if (ch === '1') this.spawns[0] = tile;
      if (ch === '2') this.spawns[1] = tile;
      if (ch === 'P' || ch === 'F' || ch === 'Y') { tile.ware = 'PFY'.indexOf(ch); tile.item = this.make('ware', { w: tile.ware }); }
      if (ch === 'E') tile.item = this.make('ext');
      if (ch === 'Q') tile.item = this.make('plate');
      if (k === 'gate') tile.gate = Math.max(0, this.gates.findIndex(g => g.rows.includes(z)));
    }
    for (const [ax, az, bx, bz] of L.portals ?? []) {
      const a = this.at(ax, az), b = this.at(bx, bz);
      a.link = b.i; b.link = a.i;
    }
    this.by = k => this.tiles.filter(t => t.k === k);
    this.sinks = this.by('sink'); this.racks = this.by('rack'); this.rets = this.by('ret');
    this.serves = this.by('serve'); this.bins = this.by('bin'); this.stoves = this.by('stove');
    this.boards = this.by('board'); this.crates = this.by('crate'); this.belts = this.by('belt');
    this.solidList = this.tiles.filter(t => !WALK.has(t.k) && t.k !== 'void');
    for (const s of this.sinks) s.rack = this.racks.reduce((b, r) => (!b || dist(r, s) < dist(b, s) ? r : b), null);
    for (const r of this.racks) r.n = L.rack ?? 0;
    this.feeds = (L.feeds ?? []).map(f => ({ ...f, tile: this.at(f.x, f.z), ings: f.ings.map(k => ING[k]), t: 0.5, bag: [] }));
    for (const f of this.feeds) f.tile.feed = true;
    for (const b of this.belts) {
      const n = this.at(b.x + DIRS[b.dir][0], b.z + DIRS[b.dir][1]);
      b.next = n && n.k === 'belt' ? n : null;
      b.dump = !b.next && !!L.feeds;
    }
    this.lanes = (L.traffic ?? []).map((l, i) => ({ ...l, i, t: l.at }));
    this.gust = { dir: 0, warn: 0, on: 0, t: L.gusts?.at ?? 0 };
    this.rackStart = this.racks.reduce((s, r) => s + r.n, 0);
    this.updateGates(0);
  }

  at(x, z) { return x < 0 || z < 0 || x >= this.w || z >= this.h ? null : this.tiles[z * this.w + x]; }
  tileAt(x, z) { return this.at(Math.floor(x), Math.floor(z)); }
  walkable(t) { return !!t && WALK.has(t.k) && (t.k !== 'gate' || this.gates[t.gate]?.open !== false); }
  solid(t) { return !!t && !WALK.has(t.k) && t.k !== 'void'; }
  // Edges of the world and voids block walking; only a closing gate can drop a chef.
  blocked(t) { return !t || !WALK.has(t.k) || (t.k === 'gate' && !this.gates[t.gate].open); }

  make(k, o = {}) {
    const it = { id: this.nextId++, k, by: 0, ...o };
    if (!this.mirror && this.nextId > 900000) this.nextId = 1;
    if (k === 'ing') Object.assign(it, { c: INGS[it.g].chop ? 0 : 1, p: 0 }, o);
    if (k === 'plate') it.m = o.m ?? 0;
    if (k === 'dirty') it.n = o.n ?? 1;
    if (k === 'ware') Object.assign(it, { g: -1, n: 0, ck: 0, bn: 0 }, o);
    this.items.set(it.id, it);
    return it;
  }
  kill(it) { if (it) this.items.delete(it.id); }

  makeChef(i) {
    const s = this.spawns[i] ?? this.tiles.find(t => t.k === 'floor');
    return {
      i, x: s.x + 0.5, z: s.z + 0.5, vx: 0, vz: 0, kx: 0, kz: 0, fx: 0, fz: 1, ix: 0, iz: 0,
      held: null, target: -1, lastTarget: -1, lastTargetT: 0, floorT: 0,
      dashT: 0, dashCd: 0, dx: 0, dz: 0, work: 0, workTile: -1, workT: 0, beat: 0, holdUse: false, spray: false,
      buf: null, bufT: 0, throwCd: 0, stun: 0, mercy: 0, fall: 0, edge: 0, portalCd: 0, onPortal: -1,
      ctrl: 'human', remote: false, cone: T.reachConeDeg, holdMode: false, warp: 0, idle: 0,
      stats: { served: 0, chopped: 0, washed: 0, thrown: 0, caught: 0, doused: 0, dashes: 0, acts: 0 },
    };
  }

  emit(type, e = {}) { if (!this.mute && this.events.length < 200) this.events.push({ type, ...e }); }

  // ------------------------------------------------------------ rules
  get left() { return Math.max(0, this.len - Math.max(0, this.t)); }
  rating(score = this.score) { return this.stars.filter(s => score >= s).length; }
  plateCount() {
    let n = this.returns.length;
    for (const it of this.items.values()) n += it.k === 'plate' ? 1 : it.k === 'dirty' ? it.n : 0;
    for (const t of this.sinks) n += t.n;
    for (const t of this.racks) n += t.n;
    return n;
  }
  valid(mask) { return mask !== 0 && this.menu.some(d => fits(mask, d)); }
  dishOf(mask) { return this.menu.find(d => DISHES[d].mask === mask) ?? -1; }
  cookPart(w) { return w.g < 0 ? -1 : INGS[w.g].cook[w.w]; }
  cooked(w) { return w.k === 'ware' && w.n > 0 && w.ck >= 1 && !w.bn; }
  rawPart(it) { return it.k === 'ing' && it.c ? INGS[it.g].raw : -1; }
  canPlate(plate, part) { return part >= 0 && !(plate.m & (1 << part)) && this.valid(plate.m | (1 << part)); }
  canCook(w, it) {
    if (it.k !== 'ing' || !it.c || w.bn) return false;
    const p = INGS[it.g].cook[w.w];
    if (p < 0 || !this.menu.some(d => DISHES[d].mask & (1 << p))) return false;
    if (w.n === 0) return true;
    return w.g === it.g && w.n < PARTS[p].n;
  }
  // What would combining a and b do? Returns a verb or null.
  combo2(a, b) {
    if (!a || !b) return null;
    if (a.k === 'ing' && b.k === 'plate') return this.canPlate(b, this.rawPart(a)) ? 'plate' : null;
    if (a.k === 'plate' && b.k === 'ing') return this.canPlate(a, this.rawPart(b)) ? 'plate' : null;
    if (a.k === 'ing' && b.k === 'ware') return this.canCook(b, a) ? 'cook' : null;
    if (a.k === 'ware' && b.k === 'ing') return this.canCook(a, b) ? 'cook' : null;
    if (a.k === 'plate' && b.k === 'ware') return this.cooked(b) && this.canPlate(a, this.cookPart(b)) ? 'pour' : null;
    if (a.k === 'ware' && b.k === 'plate') return this.cooked(a) && this.canPlate(b, this.cookPart(a)) ? 'pour' : null;
    if (a.k === 'plate' && b.k === 'plate') return a.m && b.m && !(a.m & b.m) && this.valid(a.m | b.m) ? 'merge' : null;
    if (a.k === 'dirty' && b.k === 'dirty') return 'stack';
    return null;
  }
  // Combine. `keep` is the item that receives merged contents. Returns which of a/b was consumed.
  combine(a, b, by, keep = b) {
    const v = this.combo2(a, b);
    if (!v) return null;
    const pick = k => (a.k === k ? a : b);
    let gone = null;
    if (v === 'plate') { const g = pick('ing'), p = pick('plate'); p.m |= 1 << this.rawPart(g); p.by |= g.by | by; gone = g; }
    else if (v === 'cook') {
      const g = pick('ing'), w = pick('ware');
      if (w.n > 0) w.ck *= w.n / (w.n + 1);
      w.g = g.g; w.n++; w.by |= g.by | by; gone = g;
    } else if (v === 'pour') {
      const w = pick('ware'), p = pick('plate');
      p.m |= 1 << this.cookPart(w); p.by |= w.by | by; this.emptyWare(w);
    } else if (v === 'merge') {
      const src = keep === a ? b : a;
      keep.m |= src.m; keep.by |= src.by | by; src.m = 0; src.by = 0;
    } else if (v === 'stack') {
      gone = keep === a ? b : a; keep.n += gone.n;
    }
    if (gone) this.kill(gone);
    return { v, gone };
  }
  emptyWare(w) { w.g = -1; w.n = 0; w.ck = 0; w.bn = 0; w.by = 0; }

  orderFor(mask) { return this.orders.findIndex(o => DISHES[o.d].mask === mask); }

  // What pressing grab at this tile would do, without doing it.
  intent(c, t) {
    if (!t || !this.solid(t) || t.k === 'wall') return null;
    if (t.fire > 0) return null;
    const h = c.held, it = t.item;
    if (!h) {
      switch (t.k) {
        case 'crate': return this.items.size < T.maxItems ? 'take' : null;
        case 'rack': return t.n > 0 ? 'take' : null;
        case 'ret': return it ? 'take' : null;
        case 'sink': return t.n > 0 ? 'wash' : null;
        default: return it ? 'take' : null;
      }
    }
    switch (t.k) {
      case 'bin':
        if (h.k === 'ing') return 'bin';
        if (h.k === 'plate') return h.m ? 'bin' : null;
        if (h.k === 'ware') return h.n ? 'bin' : null;
        return null;
      case 'serve': return h.k === 'plate' && this.orderFor(h.m) >= 0 ? 'serve' : null;
      case 'sink': return h.k === 'dirty' ? 'soak' : null;
      case 'rack': return h.k === 'plate' && !h.m ? 'put' : null;
      case 'ret': return h.k === 'dirty' ? 'put' : null;
      case 'crate': return h.k === 'ing' && h.g === t.ing && (!INGS[h.g].chop || (!h.c && h.p === 0)) ? 'put' : null;
      default:
        if (!HOLD.has(t.k)) return null;
        if (!it) return 'put';
        return this.combo2(h, it);
    }
  }
  canWork(t) {
    if (!t || t.fire > 0) return WORK.NONE;
    if (t.k === 'board' && t.item?.k === 'ing' && !t.item.c) return WORK.CHOP;
    if (t.k === 'sink' && t.n > 0) return WORK.WASH;
    return WORK.NONE;
  }

  // ------------------------------------------------------------ targeting
  findTarget(c) {
    let best = -1, bs = -1e9;
    const cone = Math.cos(c.cone * Math.PI / 180);
    const cx = Math.floor(c.x), cz = Math.floor(c.z);
    for (let z = cz - 2; z <= cz + 2; z++) for (let x = cx - 2; x <= cx + 2; x++) {
      const t = this.at(x, z);
      if (!t || !this.solid(t) || t.k === 'wall') continue;
      // Only faces that open onto floor can be reached.
      const ex = clamp(c.x, x, x + 1) - c.x, ez = clamp(c.z, z, z + 1) - c.z;
      const edge = Math.hypot(ex, ez);
      if (edge > T.reach - 0.5 + 0.15) continue;
      let dx = x + 0.5 - c.x, dz = z + 0.5 - c.z;
      const d = Math.hypot(dx, dz) || 1;
      dx /= d; dz /= d;
      const dot = dx * c.fx + dz * c.fz;
      if (dot < cone) continue;
      // Probe point in front of the chef.
      const px = c.x + c.fx * 0.75 - (x + 0.5), pz = c.z + c.fz * 0.75 - (z + 0.5);
      let s = -Math.hypot(px, pz) + dot * 0.5;
      if (FEEL.intentBias) {
        const v = this.intent(c, t);
        if (v && !(v === 'put' && (t.k === 'crate' || t.k === 'rack'))) s += v === 'put' ? T.intentBias * 0.4 : T.intentBias;
        else if (!c.held && this.canWork(t)) s += T.intentBias;
        else if (v === 'put') s -= 0.1;
        if (v === 'bin' && c.held.k !== 'ware' || (v === 'bin' && !c.held.bn)) s -= T.intentBias * 0.8;
      }
      if (s > bs) { bs = s; best = t.i; }
    }
    return best;
  }
  findFloor(c) {
    let best = null, bd = T.floorReach;
    for (const it of this.loose) {
      if (it.air > 0) continue;
      const dx = it.x - (c.x + c.fx * 0.35), dz = it.z - (c.z + c.fz * 0.35), d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
  retarget(c) {
    const prev = c.target;
    c.target = c.aim !== undefined && c.aim >= 0 ? c.aim : this.findTarget(c);
    if (prev >= 0 && prev !== c.target) { c.lastTarget = prev; c.lastTargetT = T.targetGraceSec; }
    const f = c.held ? null : this.findFloor(c);
    // A floor item wins when the counter in front has nothing to offer.
    c.floorT = f && (c.target < 0 || !this.intent(c, this.tiles[c.target])) ? f.id : 0;
  }

  // ------------------------------------------------------------ input
  clearInput(c) { c.ix = c.iz = 0; c.buf = null; c.bufT = 0; c.holdUse = false; c.spray = false; }
  able(c) { return this.t >= 0 && !this.over && c.stun <= 0 && c.fall <= 0; }

  press(c, a) {
    if (this.over) return false;
    c.woke = true;
    if (a === 'use') c.holdUse = true;
    if (!this.able(c)) {
      if (FEEL.inputBuffer && this.t > -T.inputBufferSec && this.t < 0) { c.buf = a; c.bufT = T.inputBufferSec; c.bufNo = false; }
      return false;
    }
    c.idle = 0;
    const ok = this.act(c, a);
    if (!ok) {
      // Only a chef on the move, or one about to finish a cooldown, gets a grace window.
      const moving = Math.hypot(c.ix, c.iz) > 0.1 || c.dashT > 0;
      if (FEEL.inputBuffer && (a === 'dash' ? c.dashCd < T.inputBufferSec : moving)) { c.buf = a; c.bufT = T.inputBufferSec; c.bufNo = true; }
      else { c.buf = null; this.refuse(c, a); }
    } else c.buf = null;
    return ok;
  }
  release(c, a) { if (a === 'use') { c.holdUse = false; c.spray = false; } }
  refuse(c, a) {
    if (a === 'dash') return this.emit('nope', { c: c.i, a: 2 });
    const t = this.tiles[c.target];
    this.emit('nope', { c: c.i, a: a === 'use' ? 1 : 0, t: t ? t.i : -1, why: this.why(c, t, a) });
  }
  why(c, t, a) {
    if (!t) return 0;
    if (t.fire > 0) return 1;
    const h = c.held;
    if (!h) return t.k === 'rack' ? 2 : 0;
    if (t.k === 'serve') return h.k === 'plate' ? 3 : 4;
    if (h.k === 'ing' && !h.c && (t.item || t.k === 'stove')) return 5;
    if (t.item?.k === 'ware' && h.k === 'plate' && t.item.n && t.item.ck < 1) return 6;
    if (t.item?.k === 'ware' && t.item.bn) return 7;
    if (h.k === 'dirty') return 8;
    return a === 'grab' && t.item ? 9 : 0;
  }
  act(c, a) {
    if (a === 'dash') return this.dash(c);
    this.retarget(c);
    if (a === 'grab') {
      if (c.floorT) return this.grab(c, -1, c.floorT);
      if (c.target >= 0 && this.intent(c, this.tiles[c.target])) return this.grab(c, c.target);
      // Belt items are drawn sliding between tiles; accept a grab at either end.
      const bt = this.tiles[c.target];
      if (bt?.k === 'belt' && !c.held) { const src = this.belts.find(b => b.next === bt && b.item && b.belt > 0.4); if (src) return this.grab(c, src.i); }
      if (FEEL.targetGrace && c.lastTarget >= 0 && c.lastTargetT > 0 && this.intent(c, this.tiles[c.lastTarget]) && this.near(c, this.tiles[c.lastTarget], 1.1)) return this.grab(c, c.lastTarget);
      return false;
    }
    if (a === 'use') {
      if (c.held?.k === 'ext') { c.spray = true; return true; }
      if (c.held?.k === 'ing') return this.throwIt(c);
      if (c.held) return false;
      let ti = c.target;
      if (!this.canWork(this.tiles[ti]) && FEEL.targetGrace && c.lastTargetT > 0 && this.canWork(this.tiles[c.lastTarget])) ti = c.lastTarget;
      return this.startWork(c, ti);
    }
    return false;
  }
  near(c, t, r) { return Math.hypot(clamp(c.x, t.x, t.x + 1) - c.x, clamp(c.z, t.z, t.z + 1) - c.z) <= r; }

  dash(c) {
    if (c.dashCd > 0 || c.dashT > 0) return false;
    const m = Math.hypot(c.ix, c.iz);
    c.dx = m > 0.2 ? c.ix / m : c.fx; c.dz = m > 0.2 ? c.iz / m : c.fz;
    c.fx = c.dx; c.fz = c.dz;
    c.dashT = T.dashSec; c.dashCd = T.dashCooldownSec;
    this.stopWork(c);
    c.stats.dashes++; c.dashed = true;
    this.emit('dash', { c: c.i });
    return true;
  }

  startWork(c, ti) {
    const t = this.tiles[ti], w = this.canWork(t);
    if (!w || c.held) return false;
    if (c.work && c.workTile === ti) return true;
    c.work = w; c.workTile = ti; c.workT = 0; c.beat = 0.05;
    this.face(c, t);
    this.send(c, OP.WORK, ti);
    this.emit('work', { c: c.i, t: ti, w });
    return true;
  }
  stopWork(c, quiet) {
    if (!c.work) return;
    if (!quiet) this.send(c, OP.STOP, 0);
    c.work = 0; c.workTile = -1;
  }
  send(c, op, a, b = 0) { if (this.mirror && !c.remote && !this.mute) this.out.push([op, a, op <= OP.WORK ? spot(c.x, c.z) : b]); }
  // Run one command that arrived over the wire (or is being replayed).
  command(c, op, a, b) {
    if (!this.able(c)) return false;
    c.idle = 0;
    // Reach is judged from where the chef stood when the button went down,
    // which may be a dash or a portal behind by the time this runs.
    let x = c.x, z = c.z;
    if (b && op <= OP.WORK) {
      const sx = ((b - 1) & 127) / 4 + 0.125, sz = ((b - 1) >> 7) / 4 + 0.125;
      if (this.mirror || this.walkable(this.tileAt(sx, sz)) || this.tileAt(sx, sz)?.k === 'gate') { x = sx; z = sz; }
    }
    const from = { x, z };
    if (op === OP.GRAB) { const t = this.tiles[a]; return !!t && this.near(from, t, 1.6) && this.grab(c, a); }
    if (op === OP.FLOOR) { const it = this.loose.find(i => i.id === a); return !!it && Math.hypot(it.x - x, it.z - z) < 2.2 && this.grab(c, -1, a); }
    if (op === OP.WORK) { const t = this.tiles[a]; return !!t && this.near(from, t, 1.6) && this.startWork(c, a); }
    if (op === OP.STOP) { this.stopWork(c, true); return true; }
    if (op === OP.THROW) { c.throwCd = 0; return this.throwIt(c, { fx: Math.cos(a / 1000), fz: Math.sin(a / 1000), range: Math.max(0.05, b / 20) }); }
    return false;
  }
  face(c, t) {
    const dx = t.x + 0.5 - c.x, dz = t.z + 0.5 - c.z, d = Math.hypot(dx, dz) || 1;
    c.fx = dx / d; c.fz = dz / d;
  }

  grab(c, ti, floorId = 0) {
    const by = 1 << c.i;
    if (floorId) {
      const idx = this.loose.findIndex(i => i.id === floorId && !(i.air > 0));
      if (idx < 0 || c.held) return false;
      const it = this.loose.splice(idx, 1)[0];
      this.send(c, OP.FLOOR, floorId);
      this.stopWork(c, true);
      c.held = it; it.by |= by; c.floorT = 0;
      c.stats.acts++;
      this.emit('take', { c: c.i, t: -1, k: it.k, id: it.id });
      return true;
    }
    const t = this.tiles[ti], v = this.intent(c, t);
    if (!v) return false;
    if (v === 'wash') return this.startWork(c, ti);
    this.send(c, OP.GRAB, ti);
    this.stopWork(c, true);
    c.stats.acts++;
    const h = c.held, it = t.item;
    const ev = (type, o) => this.emit(type, { c: c.i, t: ti, ...o });
    switch (v) {
      case 'take':
        if (t.k === 'crate') c.held = this.make('ing', { g: t.ing });
        else if (t.k === 'rack') { t.n--; c.held = this.make('plate'); }
        else { c.held = it; t.item = null; t.belt = 0; }
        if (c.held.k === 'ing' || (c.held.k === 'plate' && c.held.m)) c.held.by |= by;
        ev('take', { k: c.held.k, id: c.held.id });
        break;
      case 'put':
        if (t.k === 'crate') this.kill(h);
        else if (t.k === 'rack') { t.n++; this.kill(h); }
        else if (t.k === 'ret' && it) { it.n += h.n; this.kill(h); }
        else { t.item = h; t.belt = 0; if (h.k === 'ing' || (h.k === 'plate' && h.m)) h.by |= by; }
        c.held = null;
        ev('put', { k: h.k, id: h.id });
        break;
      case 'bin':
        if (h.k === 'ing') { this.kill(h); c.held = null; }
        else if (h.k === 'plate') { h.m = 0; h.by = 0; }
        else this.emptyWare(h);
        ev('bin');
        break;
      case 'soak':
        t.n += h.n; this.kill(h); c.held = null;
        ev('soak');
        break;
      case 'serve':
        this.serve(c, t);
        break;
      default: {
        // Merged plates end up in hand; stacked dishes too.
        const r = this.combine(h, it, by, h);
        if (r.gone === h) c.held = null;
        else if (r.gone === it) t.item = null;
        ev(r.v, { id: (c.held ?? t.item)?.id ?? 0 });
      }
    }
    return true;
  }

  serve(c, t) {
    const h = c.held, idx = this.orderFor(h.m), o = this.orders[idx], d = DISHES[o.d];
    const inOrder = idx === 0;
    this.combo = inOrder ? Math.min(T.comboMax, this.combo + 1) : 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const frac = clamp(o.t / o.max, 0, 1);
    const tip = (frac > 0.66 ? T.tipMax : frac > 0.33 ? 6 : 4) * this.combo;
    const assist = (h.by | (1 << c.i)) === 3;
    const bonus = assist ? T.assistTip : 0;
    const total = d.value + tip + bonus;
    this.score = Math.min(T.maxScore, this.score + total);
    this.stats.served++; this.stats.tips += tip + bonus; this.stats.base += d.value;
    if (assist) this.stats.assists++;
    c.stats.served++;
    this.orders.splice(idx, 1);
    this.kill(h); c.held = null;
    this.returns.push(T.plateReturnSec);
    if (this.orders.length < 2) this.orderT = Math.min(this.orderT, T.refillSec);
    else if (this.orders.length < 3) this.orderT = Math.min(this.orderT, T.topUpSec);
    this.emit('serve', { c: c.i, t: t.i, o: o.id, d: o.d, pts: total, tip: tip + bonus, combo: this.combo, ok: inOrder ? 1 : 0, as: assist ? 1 : 0 });
  }

  addOrder(d, quiet) {
    if (d === undefined) {
      if (!this.bag.length) {
        this.bag = [...this.menu];
        for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
      }
      d = this.bag.pop();
    }
    const max = DISHES[d].sec * (this.relax ? 1.6 : 1) + this.orders.length * 6;
    const o = { id: ++this.orderSeq, d, t: max, max };
    this.orders.push(o);
    if (!quiet) this.emit('order', { o: o.id, d });
    return o;
  }

  // ------------------------------------------------------------ throwing
  throwAim(c) {
    let fx = c.fx, fz = c.fz, range = T.throwRange;
    if (!FEEL.throwAssist) return { fx, fz, range };
    const lim = Math.cos(T.throwAssistDeg * Math.PI / 180);
    let best = -1;
    const consider = (x, z, w, land) => {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d < T.throwMinRange || d > T.throwRange + 0.8) return;
      const dot = (dx * c.fx + dz * c.fz) / d;
      if (dot < lim) return;
      const s = dot + w - d * 0.01;
      if (s > best) { best = s; fx = dx / d; fz = dz / d; range = land ? d : Math.min(T.throwRange + 1, d + 1); }
    };
    const o = this.chefs[1 - c.i];
    if (!o.held && o.fall <= 0 && o.stun <= 0) consider(o.x, o.z, 0.2, false);
    for (const t of this.solidList) if (t.item && t.fire <= 0 && this.combo2(c.held, t.item)) consider(t.x + 0.5, t.z + 0.5, 0.1, true);
    return { fx, fz, range };
  }
  throwIt(c, aim) {
    const it = c.held;
    if (!it || it.k !== 'ing' || c.throwCd > 0) return false;
    let a = aim ?? this.throwAim(c);
    if (this.mirror && !c.remote) {
      const ang = quantA(a.fx, a.fz), r = clamp(Math.round(a.range * 20), 0, 200);
      this.send(c, OP.THROW, ang, r);
      a = { fx: Math.cos(ang / 1000), fz: Math.sin(ang / 1000), range: Math.max(0.05, r / 20) };
    }
    c.held = null; c.throwCd = T.throwCooldownSec;
    c.fx = a.fx; c.fz = a.fz;
    Object.assign(it, { x: c.x + a.fx * 0.3, z: c.z + a.fz * 0.3, vx: a.fx * T.throwSpeed, vz: a.fz * T.throwSpeed, air: a.range / T.throwSpeed, air0: a.range / T.throwSpeed, from: c.i });
    it.by |= 1 << c.i;
    this.loose.push(it);
    c.stats.thrown++;
    this.emit('throw', { c: c.i, id: it.id });
    return true;
  }
  stepLoose(dt) {
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const it = this.loose[i];
      if (!(it.air > 0)) {
        const t = this.tileAt(it.x, it.z);
        if (t?.k === 'walk') {
          const nx = it.x + DIRS[t.dir][0] * T.walkwaySpeed * dt, nz = it.z + DIRS[t.dir][1] * T.walkwaySpeed * dt;
          if (this.walkable(this.tileAt(nx, nz))) { it.x = nx; it.z = nz; }
        } else if (!this.walkable(t) && !this.mirror) this.lose(i);
        continue;
      }
      const h = Math.min(dt, it.air);
      it.x += it.vx * h; it.z += it.vz * h; it.air -= dt;
      if (this.mirror) { if (it.air <= 0) it.air = 1e-4; continue; }
      const o = this.chefs[1 - it.from];
      if (it.from >= 0 && o && !o.held && o.fall <= 0 && o.stun <= 0 && Math.hypot(o.x - it.x, o.z - it.z) < T.catchRadius) {
        this.loose.splice(i, 1);
        this.stopWork(o, true);
        it.air = 0; it.by |= 1 << o.i; o.held = it;
        o.stats.caught++; this.stats.catches++;
        this.emit('catch', { c: o.i, id: it.id });
        continue;
      }
      const t = this.tileAt(it.x, it.z);
      if (t?.k === 'wall') { it.x -= it.vx * h; it.z -= it.vz * h; it.air = 0; }
      if (it.air > 0) continue;
      it.air = 0;
      this.land(i);
    }
  }
  land(i) {
    const it = this.loose[i], t = this.tileAt(it.x, it.z);
    if (t && HOLD.has(t.k) && t.fire <= 0) {
      if (!t.item) { this.loose.splice(i, 1); t.item = it; t.belt = 0; this.emit('land', { t: t.i, id: it.id }); return; }
      const r = this.combine(it, t.item, 0, t.item);
      if (r) { this.loose.splice(i, 1); this.emit(r.v, { c: it.from, t: t.i, id: t.item.id }); return; }
    }
    if (this.walkable(t)) {
      it.x = clamp(it.x, t.x + 0.15, t.x + 0.85); it.z = clamp(it.z, t.z + 0.15, t.z + 0.85);
      this.emit('land', { t: -1, id: it.id, x: it.x, z: it.z });
      this.capLoose();
      return;
    }
    if (t && this.solid(t)) {
      // Bounce off onto the nearest floor behind it.
      const sp = Math.hypot(it.vx, it.vz) || 1;
      for (let s = 0.25; s <= 3; s += 0.25) {
        const x = it.x - it.vx / sp * s, z = it.z - it.vz / sp * s, b = this.tileAt(x, z);
        if (this.walkable(b)) { it.x = clamp(x, b.x + 0.2, b.x + 0.8); it.z = clamp(z, b.z + 0.2, b.z + 0.8); this.emit('land', { t: -1, id: it.id, x: it.x, z: it.z }); this.capLoose(); return; }
        if (b && HOLD.has(b.k) && !b.item && b.fire <= 0) { this.loose.splice(i, 1); b.item = it; this.emit('land', { t: b.i, id: it.id }); return; }
      }
    }
    this.lose(i);
  }
  capLoose() {
    if (this.loose.length <= T.maxLoose) return;
    const i = this.loose.findIndex(it => it.k === 'ing' && !(it.air > 0));
    if (i >= 0) this.lose(i);
  }
  lose(i) {
    const it = this.loose.splice(i, 1)[0];
    this.emit('lost', { x: it.x, z: it.z, k: it.k });
    this.reclaim(it);
  }
  // Plates, cookware and extinguishers always find their way home.
  reclaim(it) {
    if (!it) return;
    it.air = 0;
    if (it.k === 'ing') return this.kill(it);
    if (it.k === 'plate') { this.kill(it); this.returns.push(2); return; }
    if (it.k === 'dirty') { this.kill(it); for (let n = 0; n < it.n; n++) this.returns.push(2); return; }
    if (it.k === 'ware') this.emptyWare(it);
    const home = (it.k === 'ware' ? this.stoves.find(t => !t.item && t.ware === it.w) : this.tiles.find(t => t.ch === 'E' && !t.item))
      ?? this.tiles.find(t => t.k === 'counter' && !t.item && t.fire <= 0);
    if (home) home.item = it;
    else { const s = this.spawns[0]; Object.assign(it, { x: s.x + 0.5, z: s.z + 0.5, vx: 0, vz: 0, from: -1 }); this.loose.push(it); }
  }

  // ------------------------------------------------------------ movement
  move(c, dt) {
    c.dashCd = Math.max(0, c.dashCd - dt);
    c.throwCd = Math.max(0, c.throwCd - dt);
    c.lastTargetT = Math.max(0, c.lastTargetT - dt);
    c.portalCd = Math.max(0, c.portalCd - dt);
    let ix = c.ix, iz = c.iz, m = Math.hypot(ix, iz);
    if (m > 1) { ix /= m; iz /= m; m = 1; }
    if (!this.able(c)) { ix = iz = m = 0; }
    if (c.work) {
      if (m > T.workCancelTilt && c.workT > T.workGraceSec) this.stopWork(c);
      else { ix = iz = m = 0; }
    }
    if (m > 0.1) c.idle = 0; else c.idle += dt;
    const here = this.tileAt(c.x, c.z);
    const ice = here?.k === 'ice';
    const speed = T.runSpeed * (c.pace ?? 1) * (c.spray ? 0.6 : 1);
    if (c.dashT > 0) {
      c.dashT -= dt;
      c.vx = c.dx * T.dashSpeed; c.vz = c.dz * T.dashSpeed;
      if (c.dashT <= 0) { c.dashT = 0; c.vx = c.dx * speed * T.dashCarryMul; c.vz = c.dz * speed * T.dashCarryMul; }
    } else {
      const tx = ix * speed, tz = iz * speed;
      const cur = Math.hypot(c.vx, c.vz);
      let rate;
      if (m < 0.05) rate = speed / (ice ? T.iceStopSec : T.stopSec);
      else if (cur > speed * 1.02) rate = speed / T.carryDecaySec;
      else {
        rate = speed / (ice ? T.iceAccelSec : T.accelSec);
        if (c.vx * tx + c.vz * tz < 0) rate *= T.turnMul;
      }
      const ddx = tx - c.vx, ddz = tz - c.vz, dd = Math.hypot(ddx, ddz), st = rate * dt;
      if (dd <= st) { c.vx = tx; c.vz = tz; } else { c.vx += ddx / dd * st; c.vz += ddz / dd * st; }
      if (m > 0.1) {
        const want = Math.atan2(iz, ix), now = Math.atan2(c.fz, c.fx);
        let da = want - now;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const lim = T.turnRate * dt * (Math.abs(da) > 2.5 ? 1.6 : 1);
        const a = now + clamp(da, -lim, lim);
        c.fx = Math.cos(a); c.fz = Math.sin(a);
      }
    }
    let mx = (c.vx + c.kx) * dt, mz = (c.vz + c.kz) * dt;
    const kd = Math.exp(-T.bumpDecay * dt);
    c.kx *= kd; c.kz *= kd;
    if (here?.k === 'walk') { mx += DIRS[here.dir][0] * T.walkwaySpeed * dt; mz += DIRS[here.dir][1] * T.walkwaySpeed * dt; }
    if (this.gust.on > 0) { mx += DIRS[this.gust.dir][0] * T.gustSpeed * dt; mz += DIRS[this.gust.dir][1] * T.gustSpeed * dt; }
    this.slide(c, mx, mz);

    // Portals
    const t = this.tileAt(c.x, c.z);
    if (t?.k === 'portal') {
      if (c.onPortal !== t.i && c.portalCd <= 0 && t.link >= 0 && Math.hypot(c.x - t.x - 0.5, c.z - t.z - 0.5) < 0.42) {
        const b = this.tiles[t.link];
        c.x = b.x + 0.5; c.z = b.z + 0.5; c.onPortal = b.i; c.portalCd = T.portalCooldownSec;
        c.dashT = 0; c.vx *= 0.3; c.vz *= 0.3; c.kx = c.kz = 0; c.target = c.lastTarget = -1;
        this.emit('portal', { c: c.i, t: t.i, to: b.i });
      }
    } else c.onPortal = -1;
  }

  solidFor(c, t) {
    if (!t) return true;
    if (t.k === 'gate' && !this.gates[t.gate].open) return this.tileAt(c.x, c.z)?.k !== 'gate' || this.walkable(this.tileAt(c.x, c.z));
    return !WALK.has(t.k);
  }
  slide(c, mx, mz) {
    const r = T.bodyRadius;
    if (FEEL.cornerNudge && (mx || mz)) this.nudge(c, mx, mz);
    const steps = Math.ceil(Math.max(Math.abs(mx), Math.abs(mz)) / 0.2) || 1;
    for (let s = 0; s < steps; s++) {
      c.x += mx / steps; c.z += mz / steps;
      const cx = Math.floor(c.x), cz = Math.floor(c.z);
      for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) {
        const t = this.at(x, z);
        if (!this.solidFor(c, t)) continue;
        const px = clamp(c.x, x, x + 1), pz = clamp(c.z, z, z + 1);
        let dx = c.x - px, dz = c.z - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 < 1e-10) { dx = c.x - x - 0.5; dz = c.z - z - 0.5; if (Math.abs(dx) > Math.abs(dz)) { c.x = dx > 0 ? x + 1 + r : x - r; } else { c.z = dz > 0 ? z + 1 + r : z - r; } continue; }
        const d = Math.sqrt(d2), push = r - d;
        dx /= d; dz /= d;
        c.x += dx * push; c.z += dz * push;
        const vn = c.vx * dx + c.vz * dz;
        if (vn < 0) { c.vx -= vn * dx; c.vz -= vn * dz; }
      }
    }
  }
  // Clipping a corner head-on eases the chef sideways around it.
  nudge(c, mx, mz) {
    const r = T.bodyRadius, ax = Math.abs(mx), az = Math.abs(mz);
    const horiz = ax > az * 3, vert = az > ax * 3;
    if (!horiz && !vert) return;
    const sgn = Math.sign(horiz ? mx : mz), along = horiz ? c.x : c.z, across = horiz ? c.z : c.x;
    const probe = along + sgn * (r + 0.08);
    const cell = v => (horiz ? this.tileAt(probe, v) : this.tileAt(v, probe));
    if (this.solidFor(c, cell(across))) return;
    const lo = this.solidFor(c, cell(across - r)), hi = this.solidFor(c, cell(across + r));
    if (lo === hi) return;
    const edge = lo ? Math.floor(across) : Math.floor(across) + 1;
    const over = r - Math.abs(across - edge);
    if (over <= 0 || over > T.cornerNudge + 0.08) return;
    const shift = Math.min(over, Math.max(ax, az)) * (lo ? 1 : -1);
    if (horiz) c.z += shift; else c.x += shift;
  }

  separate() {
    const [a, b] = this.chefs;
    if (a.fall > 0 || b.fall > 0) return;
    let dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz), min = T.bodyRadius * 1.8;
    if (d >= min) return;
    if (d < 1e-4) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
    if (FEEL.bump) for (const [s, o, sg] of [[a, b, 1], [b, a, -1]]) {
      if (s.dashT > 0 && o.dashT <= 0 && (s.dx * dx + s.dz * dz) * sg > 0.5) {
        o.kx = dx * sg * T.bumpSpeed; o.kz = dz * sg * T.bumpSpeed;
        s.dashT = 0; s.vx *= 0.3; s.vz *= 0.3;
        this.emit('bump', { c: o.i });
      }
    }
    const push = (min - d) * T.chefPush;
    const wa = a.remote ? 0 : b.remote ? 1.5 : a.work ? 0.2 : 1, wb = b.remote ? 0 : a.remote ? 1.5 : b.work ? 0.2 : 1;
    if (wa) this.slide(a, -dx * push * wa, -dz * push * wa);
    if (wb) this.slide(b, dx * push * wb, dz * push * wb);
  }

  // ------------------------------------------------------------ step
  step(dt = T.stepSec) {
    if (this.over) return;
    const before = this.t;
    this.t += dt;
    if (before < 0) {
      if (Math.ceil(-before) !== Math.ceil(-this.t) && this.t < 0) this.emit('count', { n: Math.ceil(-this.t) });
      if (this.t >= 0) this.emit('go');
      else { for (const c of this.chefs) if (c.buf) c.bufT = T.inputBufferSec; return; }
    }
    if (!this.mirror) {
      if (before < this.len - T.rushSec && this.t >= this.len - T.rushSec && this.len > T.rushSec * 1.5) this.emit('rush');
      if (this.t >= this.len) return this.finish();
    } else if (this.t > this.len) this.t = this.len;

    this.updateGates(dt);
    for (const c of this.chefs) this.stepChef(c, dt);
    this.separate();
    for (const c of this.chefs) if (!c.remote) this.retarget(c);
    this.stepLoose(dt);
    this.stepCook(dt);
    this.stepBelts(dt);
    this.stepTraffic(dt);
    this.stepGust(dt);
    this.stepOrders(dt);
  }

  finish() {
    if (this.over) return;
    this.over = true; this.t = this.len;
    for (const c of this.chefs) { this.clearInput(c); c.work = 0; c.workTile = -1; c.vx = c.vz = 0; c.dashT = 0; }
    this.emit('end', { score: this.score, stars: this.rating() });
  }

  stepChef(c, dt) {
    c.mercy = Math.max(0, c.mercy - dt);
    if (c.fall > 0) {
      c.fall -= dt;
      if (c.fall <= 0) {
        if (this.mirror) { c.fall = 1e-3; return; }
        this.respawn(c);
      }
      return;
    }
    if (c.stun > 0) {
      c.stun = Math.max(0, c.stun - dt);
      if (!c.remote) this.move(c, dt);
      return;
    }
    if (!c.remote) {
      this.move(c, dt);
      if (c.buf) {
        c.bufT -= dt;
        const a = c.buf;
        if (this.act(c, a)) c.buf = null;
        else if (c.bufT <= 0) { c.buf = null; if (c.bufNo) this.refuse(c, a); }
      }
    } else {
      c.throwCd = Math.max(0, c.throwCd - dt);
      c.dashT = Math.max(0, c.dashT - dt);
    }
    // Standing on a gate that has gone.
    const here = this.tileAt(c.x, c.z);
    if (here?.k === 'gate' && !this.gates[here.gate].open) {
      c.edge += dt;
      if (!this.mirror && c.edge > (FEEL.edgeGrace ? T.edgeGraceSec : 0)) this.drop(c);
    } else c.edge = 0;

    if (c.work) {
      const t = this.tiles[c.workTile];
      c.workT += dt;
      if (this.canWork(t) !== c.work || c.held || !this.near(c, t, c.remote ? 1.8 : 1.2)) { this.stopWork(c, true); }
      else if ((c.holdMode || !FEEL.autoWork) && !c.holdUse && c.ctrl === 'human' && !c.remote && c.workT > 0.05) this.stopWork(c);
      else {
        const rate = dt * (c.workRate ?? 1);
        c.beat -= dt;
        if (c.beat <= 0) { c.beat += T.chopBeatSec; this.emit(c.work === WORK.CHOP ? 'chop' : 'scrub', { c: c.i, t: t.i }); }
        if (c.work === WORK.CHOP) {
          t.item.p += rate / T.chopSec;
          if (t.item.p >= 1) {
            if (this.mirror) t.item.p = 0.999;
            else {
              t.item.p = 0; t.item.c = 1; t.item.by |= 1 << c.i; c.stats.chopped++;
              this.emit('chopped', { c: c.i, t: t.i, g: t.item.g });
              this.stopWork(c, true);
            }
          }
        } else {
          t.prog += rate / T.washSec;
          if (t.prog >= 1) {
            if (this.mirror) t.prog = 0.999;
            else {
              t.prog = 0; t.n--; t.rack.n++; c.stats.washed++;
              this.emit('washed', { c: c.i, t: t.rack.i });
              if (t.n <= 0) this.stopWork(c, true);
            }
          }
        }
      }
    }
    if (c.spray) {
      if (c.held?.k !== 'ext') c.spray = false;
      else this.spray(c, dt);
    }
  }

  spray(c, dt) {
    const lim = Math.cos(T.sprayConeDeg * Math.PI / 180);
    for (const t of this.solidList) {
      if (t.fire <= 0) continue;
      const dx = t.x + 0.5 - c.x, dz = t.z + 0.5 - c.z, d = Math.hypot(dx, dz);
      if (d > T.sprayRange || (d > 0.9 && (dx * c.fx + dz * c.fz) / d < lim)) continue;
      t.fire -= dt / T.douseSec;
      if (t.fire <= 0) {
        if (this.mirror) { t.fire = 0.01; continue; }
        t.fire = 0; t.fireT = 0; c.stats.doused++;
        this.emit('doused', { c: c.i, t: t.i });
      }
    }
    const o = this.chefs[1 - c.i];
    const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz);
    if (d < T.sprayRange && d > 0.01 && (dx * c.fx + dz * c.fz) / d > lim && !o.remote) { o.kx += dx / d * T.sprayPush * dt * 6; o.kz += dz / d * T.sprayPush * dt * 6; }
  }

  drop(c) {
    this.stopWork(c, true); this.clearInput(c);
    this.reclaim(c.held); c.held = null;
    c.fall = T.respawnSec; c.vx = c.vz = c.kx = c.kz = 0; c.dashT = 0; c.edge = 0;
    this.emit('fall', { c: c.i });
  }
  respawn(c) {
    const s = this.spawns[c.i];
    c.x = s.x + 0.5; c.z = s.z + 0.5; c.fall = 0; c.stun = 0; c.mercy = T.mercySec; c.warp = (c.warp + 1) & 255;
    c.vx = c.vz = c.kx = c.kz = 0; c.fx = 0; c.fz = 1;
    this.emit('respawn', { c: c.i });
  }

  stepCook(dt) {
    let fires = 0;
    for (const t of this.solidList) if (t.fire > 0) fires++;
    for (const t of this.stoves) {
      const w = t.item;
      if (!w || w.k !== 'ware' || !w.n || w.bn || t.fire > 0) continue;
      const P = PARTS[this.cookPart(w)];
      if (w.ck < 1) {
        w.ck += dt / P.sec;
        if (w.n < P.n) w.ck = Math.min(w.ck, T.partialCookCap);
        else if (w.ck >= 1) { if (this.mirror) w.ck = 0.999; else { w.ck = 1; this.emit('cooked', { t: t.i, p: P.i }); } }
      } else if (!this.relax) {
        const prev = w.ck - 1;
        w.ck += dt / T.burnSec;
        if (prev < T.warnAt && w.ck - 1 >= T.warnAt && !this.mirror) this.emit('warn', { t: t.i });
        if (w.ck >= 2) {
          if (this.mirror) { w.ck = 1.999; continue; }
          w.ck = 2; w.bn = 1; t.fire = 1; t.fireT = 0; fires++;
          this.stats.fires++; this.stats.burnt++;
          this.emit('fire', { t: t.i });
        }
      }
    }
    if (!fires || this.mirror) return;
    for (const t of this.solidList) {
      if (t.fire <= 0) continue;
      t.fire = Math.min(1, t.fire + dt * 0.08);
      t.fireT += dt;
      if (t.fireT < T.fireSpreadSec || fires >= T.fireMax) continue;
      t.fireT = 0;
      const opts = DIRS.map(([dx, dz]) => this.at(t.x + dx, t.z + dz)).filter(n => n && n.fire <= 0 && n.item?.k !== 'ext' && (n.k === 'counter' || n.k === 'board' || n.k === 'stove'));
      if (!opts.length) continue;
      const n = opts[Math.floor(this.rand() * opts.length)];
      n.fire = 1; n.fireT = 0; fires++;
      if (n.item?.k === 'ing') { this.kill(n.item); n.item = null; }
      if (n.item?.k === 'ware' && n.item.n) { n.item.bn = 1; n.item.ck = 2; }
      this.emit('spread', { t: n.i });
    }
  }

  stepBelts(dt) {
    if (!this.belts.length) return;
    for (const b of this.belts) if (b.item) b.belt = Math.min(1, b.belt + dt / T.beltStepSec);
    if (this.mirror) return;
    for (const b of this.belts) {
      if (!b.item || b.belt < 1) continue;
      if (b.next) { if (!b.next.item) { b.next.item = b.item; b.next.belt = 0; b.item = null; b.belt = 0; } }
      else if (b.dump) { const it = b.item; b.item = null; b.belt = 0; if (it.k === 'ing') this.kill(it); else this.reclaim(it); }
    }
    for (const f of this.feeds) {
      f.t -= dt;
      if (f.t > 0 || f.tile.item) continue;
      f.t = f.every;
      if (!f.bag.length) {
        f.bag = [...f.ings];
        for (let i = f.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [f.bag[i], f.bag[j]] = [f.bag[j], f.bag[i]]; }
      }
      f.tile.item = this.make('ing', { g: f.bag.pop() }); f.tile.belt = 0;
    }
  }

  updateGates(dt) {
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i], per = g.on + g.off;
      const ph = ((Math.max(0, this.t) + g.at) % per + per) % per;
      const open = ph < g.on, warn = open && ph > g.on - T.gateWarnSec;
      if (dt > 0) {
        if (warn && !g.warn) this.emit('gateWarn', { g: i });
        if (open !== g.open) this.emit(open ? 'gateOpen' : 'gateShut', { g: i });
      }
      g.open = open; g.warn = warn; g.left = open ? g.on - ph : per - ph;
    }
  }

  stepTraffic(dt) {
    if (!this.lanes.length) return;
    if (!this.mirror) for (const l of this.lanes) {
      l.t -= dt;
      if (l.t <= 0) {
        l.t = l.every * (0.8 + this.rand() * 0.5);
        this.cars.push({ id: ++this.carSeq, x: l.x + 0.5, z: l.dir > 0 ? -3 : this.h + 3, dir: l.dir, warn: T.carWarnSec, v: Math.floor(this.rand() * 4) });
        this.emit('honk', { x: l.x, dir: l.dir });
      }
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i];
      if (car.warn > 0) { car.warn -= dt; continue; }
      car.z += car.dir * T.carSpeed * dt;
      if (car.z < -5 || car.z > this.h + 5) { this.cars.splice(i, 1); continue; }
      if (this.mirror) continue;
      for (const c of this.chefs) {
        if (c.stun > 0 || c.mercy > 0 || c.fall > 0) continue;
        if (Math.abs(c.x - car.x) < 0.62 && Math.abs(c.z - car.z) < 0.95) this.bonk(c, car);
      }
      for (let j = this.loose.length - 1; j >= 0; j--) {
        const it = this.loose[j];
        if (!(it.air > 0) && Math.abs(it.x - car.x) < 0.5 && Math.abs(it.z - car.z) < 0.8) this.lose(j);
      }
    }
  }
  bonk(c, car) {
    this.stopWork(c, true); this.clearInput(c);
    c.stun = T.stunSec; c.mercy = T.stunSec + T.mercySec; c.dashT = 0;
    // Shove the chef off the road on the nearer side.
    const xs = this.lanes.map(l => l.x), lo = Math.min(...xs), hi = Math.max(...xs) + 1;
    const side = c.x - lo < hi - c.x ? -1 : 1;
    c.kx = side * 9; c.kz = car.dir * 3;
    c.x = side < 0 ? lo - 0.35 : hi + 0.35; c.warp = (c.warp + 1) & 255;
    if (c.held?.k === 'ing') {
      const it = c.held; c.held = null;
      Object.assign(it, { x: c.x + side * 0.6, z: clamp(c.z + 0.5, 1.3, this.h - 1.3), air: 0, vx: 0, vz: 0, from: -1 });
      if (this.walkable(this.tileAt(it.x, it.z))) this.loose.push(it); else this.kill(it);
    }
    this.emit('bonk', { c: c.i });
  }

  stepGust(dt) {
    const G = this.L.gusts;
    if (!G) return;
    const g = this.gust;
    if (g.warn > 0) { g.warn -= dt; if (g.warn <= 0) { g.warn = 0; g.on = G.sec; if (!this.mirror) this.emit('gust', { dir: g.dir }); } return; }
    if (g.on > 0) { g.on = Math.max(0, g.on - dt); return; }
    if (this.mirror) return;
    g.t -= dt;
    if (g.t <= 0) { g.t = G.every; g.dir = this.rand() < 0.5 ? 1 : 3; g.warn = T.gustWarnSec; this.emit('gustWarn', { dir: g.dir }); }
  }

  stepOrders(dt) {
    for (const o of this.orders) {
      o.t -= dt;
      if (o.t > 0) continue;
      if (this.mirror) { o.t = 0; continue; }
      const lost = Math.min(this.score, T.failPenalty);
      this.score -= lost; this.stats.lost += lost; this.stats.failed++; this.combo = 0;
      o.t = o.max;
      this.emit('fail', { o: o.id, d: o.d, lost });
    }
    if (this.mirror) return;
    this.orderT -= dt;
    const cap = this.L.max ?? T.maxOrders;
    if (this.orderT <= 0) {
      if (this.orders.length < cap) this.addOrder();
      this.orderT = (this.L.gap ?? T.orderGapSec) * (this.relax ? 1.3 : 1);
    }
    for (let i = this.returns.length - 1; i >= 0; i--) {
      this.returns[i] -= dt;
      if (this.returns[i] > 0) continue;
      this.returns.splice(i, 1);
      const r = this.rets[0];
      if (this.sinks.length) { if (r.item) r.item.n++; else r.item = this.make('dirty'); }
      else this.racks[0].n++;
      this.emit('returned', { t: r.i });
    }
  }
}
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);

export const OP = { GRAB: 1, FLOOR: 2, WORK: 3, STOP: 4, THROW: 5, EMOTE: 6, NEXT: 7, PICK: 8 };
// A quarter-tile cell, offset by one so that 0 means unspecified.
export const spot = (x, z) => 1 + clamp(Math.floor(x * 4), 0, 127) + clamp(Math.floor(z * 4), 0, 127) * 128;
export const quantA = (x, z) => Math.round(((Math.atan2(z, x) + Math.PI * 2) % (Math.PI * 2)) * 1000) % 6284;
