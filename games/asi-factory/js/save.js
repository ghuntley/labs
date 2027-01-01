import { R } from './tuning.js';
import { B, SHIPS, TECHS } from './data.js';
import { N, GROUND } from './map.js';
import { Sim } from './sim.js';
import { packLayout } from './codec.js';
import { decode, hasR, MAX_SECS, MAX_CODE } from './record.js';
import * as G from './galaxy.js';

export function encode(sim) {
  const blds = [];
  for (const b of sim.list) if (b.k !== B.core) blds.push([b.y * N + b.x, b.k, b.d, b.r, hasR(b.k)]);
  const belts = new Map(sim.beltList.map(b => [b.c, [b.d, b.d2]]));
  return blds.length || belts.size ? packLayout(blds, belts) : '';
}
const secs = t => Math.min(MAX_SECS, Math.max(t ? 1 : 0, Math.floor(t / R.tickHz)));

export function toSave(sim, career = { best: 0, wins: 0, top: 0 }) {
  const stock = sim.stock.slice();
  // Goods in flight come home for the checkpoint.
  const add = (i, n) => { stock[i] = Math.min(R.stockCap, stock[i] + n); };
  for (const f of sim.fleets) G.count(f.side).forEach((n, i) => add(SHIPS[i], n));
  if (sim.paid && sim.research >= 0) for (const i of TECHS[sim.research].data) add(i, 1);
  return {
    v: sim.variant, secs: Math.max(1, secs(sim.tick)), tech: sim.done, res: sim.research + 1,
    prog: sim.research >= 0 ? sim.prog[sim.research] : 0, doc: sim.doctrine + 1, mask: sim.mask,
    won: secs(sim.won), awake: sim.awake ? Math.max(1, secs(sim.awokeAt)) : 0, stock, map: encode(sim),
    best: career.best || 0, wins: career.wins || 0, top: Math.max(career.top || 0, sim.era),
  };
}

export function fromSave(d, opts) {
  const sim = new Sim(d.v, opts);
  sim.quiet = true;
  sim.tick = d.secs * R.tickHz;
  sim.done = d.tech;
  TECHS.forEach((t, i) => { if (sim.has(i)) sim.prog[i] = t.units; });
  sim.doctrine = d.doc - 1;
  sim.mask = d.mask;
  sim.research = d.res - 1; // after doctrine and mask: late research depends on both
  if (sim.research >= 0) { if (sim.techOpen(sim.research)) sim.prog[sim.research] = d.prog; else sim.research = -1; }
  sim.won = d.won * R.tickHz;
  sim.awokeAt = d.awake * R.tickHz;
  sim.stock = d.stock.slice();
  sim.garrison.forEach((g, i) => { if (G.owned(sim.mask, i)) sim.garrison[i] = G.side([0, 0, 0]); });
  sim.stats.captured = G.heldCount(sim.mask);
  sim.reprisalAt = sim.tick + R.reprisalEverySec * R.tickHz;
  const L = decode(d.map) || { blds: [], belts: new Map() };
  const free = sim.free; sim.free = true;
  for (const [c, k, dir, r] of L.blds) {
    const x = c % N, y = (c / N) | 0;
    if (!sim.check(k, x, y, k === B.gate ? -1 : r)) sim.add(k, x, y, dir, r).born = -1000;
  }
  for (const [c, [dir, d2]] of L.belts) if (!sim.occ[c] && sim.map.ground[c] === GROUND) sim.putBelt(c % N, (c / N) | 0, dir, d2).born = -1000;
  sim.free = free;
  // Anything already automated should not announce itself as new again.
  for (const b of sim.list) { const p = b.k === B.gate ? -1 : sim.product(b); if (p >= 0) sim.made[p] = Math.max(1, sim.made[p]); }
  for (let i = 0; i < sim.stock.length; i++) if (sim.stock[i] > 0 && d.secs > 30) sim.made[i] = Math.max(sim.made[i], 1);
  sim.recalc(); sim.rebuild();
  sim.quiet = false;
  return sim;
}

// Run the belts for a while without touching progress, so a loaded base looks alive.
export function warm(sim, sec = 12) {
  const keep = { stock: sim.stock.slice(), research: sim.research, tick: sim.tick, made: sim.made.slice(), fleets: sim.fleets, rep: sim.reprisalAt };
  sim.quiet = true; sim.research = -1; sim.fleets = []; sim.reprisalAt = Infinity; sim.warming = true;
  sim.run(sec);
  sim.warming = false;
  sim.made.forEach((n, i) => { if (n && !keep.made[i]) keep.made[i] = 1; });
  Object.assign(sim, { stock: keep.stock, research: keep.research, made: keep.made, fleets: keep.fleets, reprisalAt: keep.rep });
  const shift = sim.tick - keep.tick;
  sim.tick = keep.tick;
  for (const b of sim.list) { b.flow = b.flow ? b.flow - shift : 0; for (const o of [...b.inlets, ...b.outlets]) if (o.t) o.t -= shift; }
  sim.events.length = 0; sim.quiet = false;
  return sim;
}

// Guard used before building: is there room left in the checkpoint?
export function roomLeft(sim) {
  // Worst case is about 6 characters a building and 5 a belt; only measure when that could matter.
  if (sim.list.length * 6 + sim.beltList.length * 5 < MAX_CODE) return true;
  if (sim.roomV !== sim.version) { sim.roomLen = encode(sim).length; sim.roomV = sim.version; }
  return sim.roomLen < MAX_CODE - 150;
}
// Exact check after a large edit made close to the limit.
export const fits = sim => sim.list.length * 6 + sim.beltList.length * 5 < MAX_CODE || encode(sim).length <= MAX_CODE - 20;
