// Grows working production cells on any map state. Used by the autopilot and staged scenes.
// A cell is a tree of machines packed edge to edge so parts pass hand to hand;
// only ore comes in by belt and only the product leaves by belt.
import { R } from './tuning.js';
import { ITEMS, I, RECIPES, BUILDINGS, B, recipeFor } from './data.js';
import { N } from './map.js';
import { DX, DY, edge, inside } from './sim.js';
import { route, goalsInto, startsFrom } from './route.js';

const OPP = d => (d + 2) % 4;

export function outRate(sim, r) {
  const q = RECIPES[r], M = sim.mods;
  const mul = q.at === 'yard' ? M.yard : q.at === 'smelter' ? M.smelt : M.craft;
  return (q.n / q.sec) * M.all * mul;
}
export const mineRate = (sim, o) => sim.mods.all * sim.mods.mine * (o === I.star ? sim.mods.well * 0.5 : 1);

// Abstract tree for one product. Identical leaf demand is left separate; `load` trims duplicates.
function tree(sim, item, need, cut) {
  const r = recipeFor(item);
  if (r < 0 || (cut && cut(item))) return { item, need, leaf: true };
  const q = RECIPES[r], cap = outRate(sim, r), rate = Math.min(cap, need);
  const crafts = rate / q.n;
  const kids = [];
  for (const [i, n] of q.inp) {
    const want = n * crafts, kr = recipeFor(i);
    const kcap = kr < 0 || (cut && cut(i)) ? Infinity : outRate(sim, kr);
    const copies = Math.max(1, Math.min(2, Math.ceil(want / kcap - 0.25)));
    for (let c = 0; c < copies; c++) kids.push(tree(sim, i, want / copies, cut));
  }
  kids.sort((a, b) => size(b) - size(a));
  return { item, r, k: B[q.at], s: BUILDINGS[B[q.at]].size, kids, rate, cap };
}
const size = t => (t.leaf ? 0 : 1 + t.kids.reduce((a, k) => a + size(k), 0));

export class Planner {
  constructor(sim) {
    this.sim = sim;
    this.reachAll = 1;
    this.sources = []; // {lane cells, item, spare}
    this.keepOut = new Set();
    this.lines = [];
    this.load = new Map();
    this.carry = new Map(); // cell -> Set(items)
  }

  // ---------------------------------------------------------- transactions
  begin() { this.log = []; this.snap = { stock: this.sim.stock.slice(), sources: this.sources.map(s => ({ ...s })), keep: new Set(this.keepOut), carry: new Map([...this.carry].map(([k, v]) => [k, new Set(v)])) }; }
  undoTo(mark) {
    const s = this.sim, q = s.quiet; s.quiet = true;
    while (this.log.length > mark) {
      const e = this.log.pop();
      if (e.b) { if (!e.b.dead) s.remove(e.b.x, e.b.y); }
      else for (const u of e.undo.slice().reverse()) s.restoreBelt(u);
    }
    s.quiet = q;
  }
  rollback() { this.undoTo(0); this.sim.stock = this.snap.stock; this.sources = this.snap.sources; this.keepOut = this.snap.keep; this.carry = this.snap.carry; }
  attempt(fn) {
    const s = this.sim; this.begin(); this.why = '';
    const q = s.quiet; s.quiet = true;
    let ok = false;
    try { ok = fn(); } finally { if (!ok) this.rollback(); s.quiet = q; }
    if (ok) { s.rebuild(); return this.log; }
    return null;
  }
  put(k, x, y, d, r = -1) {
    const res = this.sim.place(k, x, y, d, r);
    if (!res.ok) { this.why = res.why; return null; }
    this.log.push({ b: res.b });
    return res.b;
  }
  mark(cells, item, follow = true) {
    const add = c => { let v = this.carry.get(c); if (!v) this.carry.set(c, (v = new Set())); v.add(item); };
    for (const [x, y] of cells) add(y * N + x);
    if (!follow) return;
    this.sim.rebuild();
    const [x, y] = cells[cells.length - 1], b = this.sim.beltAt(x, y);
    let l = b && b.lanes[0];
    for (let n = 0; l && n < 300; n++) {
      add(l.belt.c);
      if (l.sink && l.sink.k === B.splitter) { for (const o of l.sink.outlets) for (let q = o.lane, m = 0; q && m < 200; q = q.next, m++) add(q.belt.c); break; }
      l = l.next;
    }
  }
  eats(k, r, item) {
    if (k === B.smelter) return item === I.iron || item === I.copper || item === I.quartz;
    if (k === B.burner) return item === I.carbon;
    if (k === B.lab) return false;
    return r >= 0 && RECIPES[r] ? RECIPES[r].inp.some(([i]) => i === item) : false;
  }
  // Would a machine here steal from, or spill onto, an existing belt?
  clashes(k, r, x, y, s, d = -1) {
    const reach = this.reachAll;
    for (let sd = 0; sd < 4; sd++) for (const [ex, ey] of edge(x, y, s, sd)) for (let q = 0; q < reach; q++) {
      const tx = ex + DX[sd] * q, ty = ey + DY[sd] * q;
      if (!inside(tx, ty)) break;
      const c = ty * N + tx, o = this.sim.occ[c];
      if (o) { if (q === 0 && o.k === B.splitter) return true; if (q === 0 && o.def.out && o.d === OPP(sd)) return true; break; }
      const bl = this.sim.belts[c];
      if (!bl) continue;
      if (q === 0 && sd === d) return true;
      if (q === 0 && bl.lanes.some(l => l.d === OPP(sd))) return true;
      const v = this.carry.get(c);
      if (v) for (const it of v) if (this.eats(k, r, it)) return true;
    }
    return false;
  }
  belt(r, item = -1) {
    if (!r) { this.why ||= 'no route'; return false; }
    if (r.cells.length > R.maxPathTiles) { this.why = 'route too long'; return false; }
    const res = this.sim.buildBelt(r.cells, r.end);
    if (!res.ok) { this.why = res.why; return false; }
    // never silently rewrite someone else's belt
    if (res.steps.some(s => s.op === 'turn' || s.op === 'split')) { this.log.push({ undo: res.undo }); this.why = 'conflict'; return false; }
    this.log.push({ undo: res.undo });
    if (item >= 0) this.mark(r.cells, item);
    return true;
  }
  power(b) {
    const s = this.sim;
    s.rebuild();
    if (b.powered) return true;
    let path;
    if (b.def.gen) {
      const cx = b.x + b.s / 2, cy = b.y + b.s / 2;
      const src = s.nodes.reduce((a, n) => (Math.hypot(n.x - cx, n.y - cy) < Math.hypot(a.x - cx, a.y - cy) ? n : a));
      const d = Math.hypot(cx - src.x, cy - src.y), hops = Math.ceil(d / 8.5);
      path = [];
      for (let h = 1; h < hops; h++) {
        const p = this.spot(1, src.x + ((cx - src.x) * h) / hops, src.y + ((cy - src.y) * h) / hops, 3, { ore: true });
        if (!p) { this.why = 'no power path'; return false; }
        path.push(p);
      }
    } else {
      path = s.pylonPath(b.x, b.y, b.s);
      if (!path.length) { this.why = 'no power path'; return false; }
    }
    for (const [x, y] of path) if (!this.put(B.pylon, x, y, 0)) return false;
    s.rebuild();
    if (!b.powered) this.why = 'unpowered';
    return b.powered;
  }

  free(x, y, s, ore = false, pad = 0) {
    const sim = this.sim;
    for (let j = -pad; j < s + pad; j++) for (let i = -pad; i < s + pad; i++) {
      const cx = x + i, cy = y + j;
      if (!inside(cx, cy)) return false;
      const c = cy * N + cx, inner = i >= 0 && j >= 0 && i < s && j < s;
      if (inner) { if (!sim.open(cx, cy) || this.keepOut.has(c) || this.block?.has(c) || (!ore && sim.map.ore[c] >= 0)) return false; }
      else if (sim.occ[c] || sim.belts[c]) return false;
    }
    return true;
  }
  spot(s, tx, ty, maxR = 12, o = {}) {
    let best = null, bs = 1e9;
    const x0 = Math.round(tx - s / 2), y0 = Math.round(ty - s / 2);
    for (let r = 0; r <= maxR; r++) {
      if (best && r > bs) break;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        if (!this.free(x0 + i, y0 + j, s, o.ore, o.pad || 0)) continue;
        const v = Math.hypot(i, j) + (o.score ? o.score(x0 + i, y0 + j) : 0);
        if (v < bs) { bs = v; best = [x0 + i, y0 + j]; }
      }
    }
    return best;
  }

  // ---------------------------------------------------------- ore
  fields(ore, tx, ty) {
    return this.sim.map.fields.filter(f => f.ore === ore).map(f => ({ f, d: Math.hypot(f.x - tx, f.y - ty), n: this.fieldRoom(f) }))
      .filter(e => e.n > 0).sort((a, b) => a.d - b.d);
  }
  fieldRoom(f) {
    let n = 0;
    for (let y = Math.floor(f.y - f.ry); y <= f.y + f.ry; y++) for (let x = Math.floor(f.x - f.rx); x <= f.x + f.rx; x++)
      if ((x + y) % 2 === 0 && this.free(x, y, 2, true) && this.sim.oreUnder(x, y) === f.ore) n++;
    return n;
  }
  minerSpots(ore, tx, ty, max = 6) {
    const out = [];
    for (const { f } of this.fields(ore, tx, ty).slice(0, 3)) {
      for (let y = Math.floor(f.y - f.ry - 1); y <= f.y + f.ry; y++) for (let x = Math.floor(f.x - f.rx - 1); x <= f.x + f.rx; x++) {
        if (!this.free(x, y, 2, true) || this.sim.oreUnder(x, y) !== ore) continue;
        let n = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (this.sim.map.ore[(y + j) * N + x + i] === ore) n++;
        out.push({ x, y, v: Math.hypot(x + 1 - tx, y + 1 - ty) + (4 - n) * 1.5 + ((x | y) & 1) * 0.7 });
      }
    }
    out.sort((a, b) => a.v - b.v);
    // spread the candidates
    const pick = [];
    for (const o of out) { if (pick.every(p => Math.abs(p.x - o.x) + Math.abs(p.y - o.y) > 2)) pick.push(o); if (pick.length >= max) break; }
    return pick;
  }

  // ---------------------------------------------------------- routing
  avoid(item, from, to) {
    const sim = this.sim, reach = 1;
    return c => {
      const x = c % N, y = (c / N) | 0;
      let k = sim.map.ore[c] >= 0 ? 2 : 0;
      if (this.keepOut.has(c)) k += 5;
      if (this.block?.has(c)) k += 12;
      for (let d = 0; d < 4; d++) {
        for (let q = 1; q <= reach; q++) {
          const m = sim.at(x + DX[d] * q, y + DY[d] * q);
          if (!m) continue;
          if (q === 1 && m !== from && m.def.out && m.d === OPP(d)) return Infinity;
          if (q === 1 && m.k === B.splitter) k += 20;
          if (m !== to && m !== from && m.inv && this.eats(m.k, m.r, item)) return this.soft ? k + 25 : Infinity;
          break;
        }
      }
      return k;
    };
  }
  inSides(c) { return [0, 1, 2, 3].filter(d => !(c.def.out && d === c.d)); }

  // Bring `need` of a raw or smelted item to consumer c.
  supplyRaw(item, need, c) {
    const sim = this.sim, cx = c.x + c.s / 2, cy = c.y + c.s / 2;
    const goals = goalsInto(sim, c, this.inSides(c));
    if (!goals.size) { this.why = 'boxed in'; return false; }
    const avoid = this.avoid(item, null, c);
    if (sim.free || sim.unlocked(B.splitter)) {
      for (const src of this.sources) {
        if (src.item !== item || src.spare < need * 0.75) continue;
        const cands = src.cells.filter(([x, y], i) => i > 0 && i < src.cells.length - 2 && sim.beltAt(x, y)?.d2 === -1 && sim.isStraight(sim.beltAt(x, y)))
          .sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy)).slice(0, 2);
        for (const [x, y] of cands) {
          if (Math.hypot(x - cx, y - cy) > 22) break;
          const bd = sim.beltAt(x, y).d;
          const starts = [(bd + 1) % 4, (bd + 3) % 4].map(d => [x + DX[d], y + DY[d], d]).filter(([sx, sy]) => sim.open(sx, sy));
          if ([0, 1, 2, 3].some(d => sim.at(x + DX[d], y + DY[d]))) continue;
          const r = route(sim, starts, goals, { avoid, limit: 2500, turn: 2 });
          if (!r || r.cost > 36 || r.cells.length < 2) continue;
          const mark = this.log.length;
          const sp = sim.place(B.splitter, x, y, bd);
          if (!sp.ok) break;
          this.log.push({ undo: [{ x, y, d: bd, d2: -1, split: true }] });
          if (this.belt(r, item)) { src.spare -= need; src.cells = src.cells.slice(0, src.cells.findIndex(q => q[0] === x && q[1] === y)); return true; }
          this.undoTo(mark);
        }
      }
    }
    return this.extract(item, cx, cy, (head, cap) => {
      const touch = [0, 1, 2, 3].find(d => edge(head.x, head.y, 2, d).some(([ex, ey]) => sim.at(ex, ey) === c));
      if (touch !== undefined) { sim.rotate(head, touch); return true; }
      const r = route(sim, startsFrom(sim, head, head.k === B.smelter ? [0, 1, 2, 3].filter(d => d !== OPP(head.d)) : undefined), goals, { avoid: this.avoid(item, head, c), limit: 5000, turn: 2 });
      if (!r) { this.why = 'no route for ' + ITEMS[item].id; return false; }
      face(sim, head, r.cells[0]);
      if (!this.belt(r, item)) return false;
      if (cap - need > 0.2) this.sources.push({ item, spare: cap - need, cells: r.cells });
      return true;
    });
  }
  // Place an extractor (plus a smelter against it for refined goods) and hand the head to `use`.
  extract(item, tx, ty, use) {
    const sim = this.sim, r = recipeFor(item), ore = r < 0 ? item : RECIPES[r].inp[0][0];
    for (const m of this.minerSpots(ore, tx, ty, 5)) {
      const mark = this.log.length;
      const b = this.put(B.miner, m.x, m.y, 0);
      if (!b) return false;
      if (r < 0) {
        if (use(b, mineRate(sim, ore)) && this.power(b)) return true;
      } else {
        const dirs = [0, 1, 2, 3].sort((p, q) => Math.hypot(m.x + 1 + DX[p] * 2 - tx, m.y + 1 + DY[p] * 2 - ty) - Math.hypot(m.x + 1 + DX[q] * 2 - tx, m.y + 1 + DY[q] * 2 - ty));
        let n = 0;
        for (const d of dirs) {
          const x = m.x + DX[d] * 2, y = m.y + DY[d] * 2;
          if (!this.free(x, y, 2, true)) continue;
          if (n++ > 1) break;
          const mk = this.log.length, ns = this.sources.length;
          sim.rotate(b, d);
          const sm = this.put(B.smelter, x, y, d);
          if (!sm) return false;
          sm.plan = r;
          const cap = Math.min(outRate(sim, r), mineRate(sim, ore) * RECIPES[r].n);
          if (use(sm, cap) && this.power(b) && this.power(sm)) return true;
          this.undoTo(mk); this.sources.length = ns;
        }
      }
      this.undoTo(mark);
      if (/Not enough/.test(this.why)) return false;
    }
    this.why ||= 'no ore for ' + ITEMS[item].id;
    return false;
  }

  // ---------------------------------------------------------- packing
  // Lay a tree out from its root. Returns list of leaves needing supply, or null.
  pack(t, x, y, d, leaves, budget) {
    if (budget.n-- < 0) return false;
    const b = this.put(t.k, x, y, d, t.k === B.smelter ? -1 : t.r);
    if (!b) return false;
    b.plan = t.r; t.b = b;
    const kids = t.kids.filter(k => !k.leaf);
    for (const k of t.kids) if (k.leaf) leaves.push({ item: k.item, need: k.need, c: b });
    const nLeaf = t.kids.length - kids.length;
    const tryKid = (idx, usedSides) => {
      if (idx === kids.length) {
        // leave an open side for each raw input
        if (!nLeaf) return true;
        let open = 0;
        for (const sd of this.inSides(b)) if (edge(b.x, b.y, b.s, sd).some(([ex, ey]) => this.sim.open(ex, ey) && this.sim.open(ex + DX[sd], ey + DY[sd]))) open++;
        return open >= nLeaf;
      }
      const k = kids[idx];
      for (const sd of [OPP(d), (d + 1) % 4, (d + 3) % 4]) {
        if (usedSides.includes(sd) && b.s < 4) continue;
        const offs = b.s === k.s ? [0] : b.s > k.s ? [0, b.s - k.s] : [0, b.s - k.s];
        for (const o of offs) {
          const kx = sd === 0 ? b.x + b.s : sd === 2 ? b.x - k.s : b.x + o;
          const ky = sd === 1 ? b.y + b.s : sd === 3 ? b.y - k.s : b.y + o;
          if (!this.free(kx, ky, k.s) || this.clashes(k.k, k.r, kx, ky, k.s)) continue;
          const mark = this.log.length, lm = leaves.length;
          if (this.pack(k, kx, ky, OPP(sd), leaves, budget) && tryKid(idx + 1, [...usedSides, sd])) return true;
          this.undoTo(mark); leaves.length = lm;
          if (budget.n < 0 || /Not enough/.test(this.why)) return false;
        }
      }
      return false;
    };
    return tryKid(0, []);
  }

  anchorFor(t, bias) {
    // centroid of the nearest deposits for the tree's leaves
    const leaves = []; (function walk(n) { if (n.leaf) leaves.push(n.item); else n.kids.forEach(walk); })(t);
    let x = 0, y = 0;
    const [hx, hy] = bias;
    for (const it of leaves) {
      const ri = recipeFor(it), f = this.fields(ri < 0 ? it : RECIPES[ri].inp[0][0], hx, hy)[0];
      x += f ? f.f.x : hx; y += f ? f.f.y : hy;
    }
    return [x / leaves.length, y / leaves.length];
  }

  // Belts that end in storage, mapped to how much flow they carry.
  trunks() {
    const sim = this.sim; sim.rebuild();
    const out = new Map();
    for (const l of sim.lanes) { // downstream first
      const dest = l.sink ? (l.sink.k === B.core || l.sink.k === B.depot || l.sink.k === B.lab ? l.sink : null) : l.next ? out.get(l.next) : null;
      if (dest) out.set(l, dest);
    }
    return out;
  }
  deliver(b, item) {
    const sim = this.sim;
    const isData = ITEMS[item].kind === 'data';
    const sinkOk = q => q && (q.k === B.core || q.k === B.depot || (isData && q.k === B.lab));
    if (edge(b.x, b.y, b.s, b.d).some(([ex, ey]) => sinkOk(sim.at(ex, ey)))) return true;
    const starts = startsFrom(sim, b, [b.d]);
    if (!starts.length) { this.why = 'no exit'; return false; }
    const avoid = this.avoid(item, b, null);
    const goals = new Map(), merge = new Map();
    for (const q of sim.list) if (sinkOk(q)) for (const [c, d] of goalsInto(sim, q)) goals.set(c, d);
    // Join a lightly loaded belt already heading to storage.
    const cap = this.mods_cap();
    const tr = this.trunks(), bad = new Set();
    const eaters = new Map();
    for (const m of sim.list) if (m.inv) for (const i of m.inlets) if (this.eats(m.k, m.r, item)) eaters.set(i.lane, true);
    for (const l of sim.lanes) if (tr.has(l) && (eaters.has(l) || (l.next && bad.has(l.next)))) bad.add(l);
    for (const [l, dest] of tr) {
      if (bad.has(l)) continue;
      if (l.belt.d2 >= 0 || l.curve || (this.load.get(l.belt.c) || 0) > cap) continue;
      if (dest.k === B.lab && !isData) continue;
      for (const d of [(l.d + 1) % 4, (l.d + 3) % 4]) {
        const x = l.belt.x - DX[d], y = l.belt.y - DY[d], c = y * N + x;
        if (sim.open(x, y) && !goals.has(c)) { goals.set(c, d); merge.set(c, l); }
      }
    }
    const canDepot = (sim.free || sim.unlocked(B.depot)) && sim.affords(BUILDINGS[B.depot].cost);
    const r = route(sim, starts, goals, { avoid: c => avoid(c) + (merge.has(c) ? 3 : 0), limit: 6000, turn: 2 });
    if (r && (!canDepot || r.cells.length < 18)) {
      const mark = this.log.length;
      if (this.belt(r, item)) {
        const [ex, ey] = r.cells[r.cells.length - 1];
        const flow = b.plan >= 0 && b.plan !== undefined ? outRate(sim, b.plan) : 1;
        for (const [x, y] of r.cells) this.load.set(y * N + x, flow);
        for (let l = merge.get(ey * N + ex), n = 0; l && n < 200; l = l.next, n++) this.load.set(l.belt.c, (this.load.get(l.belt.c) || 0) + flow);
        return true;
      }
      this.undoTo(mark);
    }
    if (canDepot) {
      const [sx, sy] = starts[0];
      for (let dist = 1; dist < 6; dist++) for (const o of [0, -1, 1, -2, 2, -3, 3]) {
        const px = b.d % 2 ? sx + o : sx + DX[b.d] * dist - (b.d === 2 ? 1 : 0), py = b.d % 2 ? sy + DY[b.d] * dist - (b.d === 3 ? 1 : 0) : sy + o;
        if (!this.free(px, py, 2, true)) continue;
        const mark = this.log.length;
        const dep = this.put(B.depot, px, py, 0);
        if (!dep) return false;
        const r2 = route(sim, starts, goalsInto(sim, dep), { avoid, limit: 800 });
        if (r2 && this.belt(r2, item) && this.power(dep)) return true;
        this.undoTo(mark);
      }
    }
    if (r && this.belt(r, item)) return true;
    this.why = 'cannot deliver ' + ITEMS[item].id;
    return false;
  }
  mods_cap() { return 2.2; }

  gateFeed(leaf) {
    const { c, item } = leaf, sim = this.sim;
    for (const sd of this.inSides(c).sort((a, b) => ((a + c.x) % 4) - ((b + c.x) % 4))) {
      const es = edge(c.x, c.y, c.s, sd);
      if (es.some(([ex, ey]) => sim.beltAt(ex, ey) || sim.at(ex, ey)?.k === B.gate)) continue;
      for (const len of [1, 2, 0]) for (const [ex, ey] of es) {
        const cells = []; for (let i = len - 1; i >= 0; i--) cells.push([ex + DX[sd] * i, ey + DY[sd] * i]);
        const gx = ex + DX[sd] * len, gy = ey + DY[sd] * len;
        if (!cells.every(([x, y]) => sim.open(x, y)) || !this.free(gx, gy, 1, true)) continue;
        const g = this.put(B.gate, gx, gy, OPP(sd), item);
        if (!g) return false;
        return (!len || this.belt({ cells, end: OPP(sd) }, item)) && this.power(g);
      }
    }
    this.why = 'no gate room';
    return false;
  }

  // Build a cell producing `item`. opts.gates: feed first-level inputs from storage.
  line(item, opts = {}) {
    const sim = this.sim, r = recipeFor(item);
    const cut = opts.gates;
    let t;
    if (r < 0 || RECIPES[r].at === 'smelter') return this.basic(item);
    {
      t = tree(sim, item, outRate(sim, r) * (opts.load || 1), i => RECIPES[recipeFor(i)]?.at === 'smelter');
      if (cut) { const q = RECIPES[r]; t.kids = q.inp.map(([i, n]) => ({ item: i, need: (n * t.rate) / q.n, leaf: true })); }
    }
    const n = t ? size(t) : 1;
    const biases = opts.gates ? [[32, 44], [44, 32], [20, 40], [32, 18], [44, 46], [18, 22]] : [[32, 32], [46, 40], [18, 20], [24, 48], [48, 22], [16, 40], [40, 52]];
    if (opts.near) biases.unshift(opts.near);
    let tries = 0;
    const tried = [];
    this.why = 'no room';
    for (let bi = 0; bi < biases.length && tries < (opts.attempts || 10); bi++) {
      let [ax, ay] = opts.gates ? biases[bi] : this.anchorFor(t, biases[bi]);
      if (!opts.gates) { const w = 0.5; ax += (32 - ax) * w; ay += (32 - ay) * w; }
      if (tried.some(([x, y]) => Math.hypot(x - ax, y - ay) < 4)) continue;
      tried.push([ax, ay]);
      const s = t.s;
      // candidate roots on a lattice, nearest first
      const cands = [], pad = opts.gates && bi < 2 ? 2 : 1;
      const R2 = opts.gates ? 30 : 6 + Math.min(14, n * 2) + bi * 3;
      for (let y = 4; y < N - 6; y += 1) for (let x = 4; x < N - 6; x += 1) {
        if ((x + y) % 2 && n < 4) continue;
        if (n >= 4 && (x % 2 || y % 2)) continue;
        const d = Math.hypot(x - ax, y - ay);
        if (d < R2 + 8 && this.free(x, y, s, false, pad)) cands.push([x, y, d + Math.max(0, 7 - Math.hypot(x - 31, y - 31)) * 2]);
      }
      cands.sort((a, b) => a[2] - b[2]);
      const used = [];
      for (const [x, y] of cands) {
        if (used.some(([ux, uy]) => Math.abs(ux - x) + Math.abs(uy - y) < 5)) continue;
        used.push([x, y]);
        if (used.length > 3) break;
        tries++;
        const log = this.attempt(() => this.cell(t, x, y, opts));
        if (log) {
          const made = log.filter(e => e.b && !e.b.dead).map(e => e.b);
          this.lines.push({ item, made });
          sim.emit('forged', { item, made });
          return made;
        }
        if (/Not enough|cannot hold|limit reached/.test(this.why)) return null;
      }
    }
    return null;
  }
  basic(item) {
    const sim = this.sim;
    const log = this.attempt(() => this.extract(item, 32, 32, head => {
      const order = [0, 1, 2, 3].filter(d => head.k !== B.smelter || d !== OPP(head.d))
        .sort((p, q) => Math.hypot(head.x + DX[p] * 3 - 31, head.y + DY[p] * 3 - 31) - Math.hypot(head.x + DX[q] * 3 - 31, head.y + DY[q] * 3 - 31));
      const d0 = head.d;
      for (const d of order.slice(0, 3)) { sim.rotate(head, d); if (this.deliver(head, item)) return true; }
      sim.rotate(head, d0);
      return false;
    }));
    if (!log) return null;
    const made = log.filter(e => e.b && !e.b.dead).map(e => e.b);
    this.lines.push({ item, made });
    sim.emit('forged', { item, made });
    return made;
  }
  cell(t, x, y, opts) {
    const sim = this.sim;
    const dx = 32 - x, dy = 32 - y;
    const d0 = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3;
    for (const d of [d0, (d0 + 1) % 4, (d0 + 3) % 4]) {
      const mark = this.log.length, leaves = [];
      // reserve the output lane while packing
      const front = edge(x, y, t.s, d);
      if (t.k !== B.yard && !front.some(([ex, ey]) => sim.open(ex, ey))) continue;
      if (this.clashes(t.k, t.r, x, y, t.s)) return false;
      this.block = new Set(t.k === B.yard ? [] : front.flatMap(([ex, ey]) => [ey * N + ex, (ey + DY[d]) * N + ex + DX[d]]));
      const ok = this.pack(t, x, y, d, leaves, { n: 400 });
      this.block = null;
      if (!ok) { this.undoTo(mark); if (/Not enough/.test(this.why)) return false; this.why ||= 'no fit'; continue; }
      const root = t.b;
      const members = this.log.slice(mark).filter(e => e.b).map(e => e.b);
      if (!members.every(m => this.power(m))) return false;
      if (t.k !== B.yard && !this.deliver(root, t.item)) return false;
      // farthest-first is harder to get right; feed in order
      for (const lf of leaves) {
        if (opts.gates ? !this.gateFeed(lf) : !this.supplyRaw(lf.item, lf.need, lf.c)) return false;
      }
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------- utilities
  addPower() {
    const sim = this.sim, can = (k, n = 1) => (sim.free || sim.unlocked(k)) && sim.affords(BUILDINGS[k].cost, n);
    if (can(B.fusion)) {
      if (this.attempt(() => { const p = this.spot(3, 32, 32, 26, { pad: 1 }); const b = p && this.put(B.fusion, p[0], p[1], 0); return !!b && this.power(b); })) return true;
    }
    const burners = sim.list.filter(b => b.k === B.burner).length;
    if (can(B.solar, 3) && burners >= 2) {
      if (this.attempt(() => {
        const prev = sim.list.filter(b => b.k === B.solar).pop();
        const base = prev ? [prev.x, prev.y] : this.spot(4, 40, 46, 24, { pad: 1 }) || this.spot(2, 32, 44, 26);
        if (!base) return false;
        let n = 0;
        for (let i = 0; i < 4 && can(B.solar); i++) {
          const p = this.spot(2, base[0] + 1, base[1] + 1, 8, { score: (x, y) => ((x - base[0]) & 1) + ((y - base[1]) & 1) });
          if (!p) break;
          const b = this.put(B.solar, p[0], p[1], 0);
          if (!b || !this.power(b)) return false;
          n++;
        }
        return n > 0;
      })) return true;
    }
    for (const m of this.minerSpots(I.carbon, 32, 32, 6)) {
      if (this.attempt(() => {
        for (let d = 0; d < 4; d++) {
          const x = m.x + DX[d] * 2, y = m.y + DY[d] * 2;
          if (!this.free(x, y, 2, true)) continue;
          const a = this.put(B.miner, m.x, m.y, d), b = a && this.put(B.burner, x, y, 0);
          return !!b && this.power(b) && this.power(a);
        }
        return false;
      })) return true;
    }
    return false;
  }
  addLab() {
    const sim = this.sim;
    return !!this.attempt(() => {
      const labs = sim.list.filter(b => b.k === B.lab);
      let p;
      if (labs.length) {
        const a = labs[0];
        p = this.spot(2, a.x + 1, a.y + 1, 10, { score: (x, y) => (((x - a.x) & 1) || ((y - a.y) & 1) ? 6 : 0) });
      }
      if (!p) {
        const hx = sim.variant & 1 ? 38 : 26, hy = sim.variant & 2 ? 25 : 39;
        p = this.spot(2, hx, hy, 20, { pad: 1, score: (x, y) => (Math.hypot(x - 31, y - 31) < 6 ? 10 : 0) });
      }
      const b = p && this.put(B.lab, p[0], p[1], 0);
      return !!b && this.power(b);
    });
  }
  nominalDemand() { let d = 0; for (const b of this.sim.list) d += b.def.kw; return d; }
  nominalSupply() {
    let s = this.sim.mods.kw;
    for (const b of this.sim.list) s += b.k === B.burner ? R.burnerKw : b.k === B.solar ? R.solarKw : b.k === B.fusion ? R.fusionKw : 0;
    return s;
  }
}

function face(sim, b, [sx, sy]) { sim.rotate(b, sx >= b.x + b.s ? 0 : sx < b.x ? 2 : sy >= b.y + b.s ? 1 : 3); }
