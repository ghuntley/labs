// The objective ladder. Each rung is checked against live state, so players may skip ahead.
import { I, ITEMS, B, T, RI, RECIPES, THRONE, recipeFor } from './data.js';
import { heldCount } from './galaxy.js';
import { N } from './map.js';
import { DX, DY, edge } from './sim.js';
import { route, goalsInto, startsFrom } from './route.js';

const has = (s, k, r = -1) => s.list.some(b => b.k === k && (r < 0 || b.r === r));
const made = (s, i) => s.made[i] > 0;

// A "make" rung is satisfied once the item has ever been produced or the tech after it is known.
const make = (id, item, title, text, after, extra = {}) => ({ id, item: I[item], title, text, tool: B[RECIPES[RI[item]].at], recipe: RI[item],
  done: s => made(s, I[item]) || (after && s.has(T[after])), ...extra });
const learn = (tech, title, text) => ({ id: 't-' + tech, tech: T[tech], title, text, act: 'research', done: s => s.has(T[tech]),
  prog: s => [Math.floor(s.researchFrac(T[tech]) * 100), 100, '%'] });

export const STEPS = [
  { id: 'miner', title: 'Wake the extractors', text: 'I need matter. Place an Extractor on the blue iron field.', tool: B.miner, hint: 'miner',
    done: s => has(s, B.miner) || s.techCount > 0 },
  { id: 'smelter', title: 'Smelt the ore', text: 'Place a Smelter right against the Extractor’s output arrow. Ore passes straight across.', tool: B.smelter, hint: 'smelter',
    done: s => has(s, B.smelter) || s.techCount > 0 },
  { id: 'belt', title: 'Feed the Core', text: 'Drag from the Smelter to the Core to lay a belt. Whatever arrives is stored for building.', touch: 'Tap the button below, then tap the Core to lay a belt. Whatever arrives is stored for building.', tool: 'belt', hint: 'belt',
    done: s => s.delivered > 0 || s.techCount > 0 },
  make('wire', 'wire', 'Draw out copper', 'Do the same on copper: an Extractor, a Smelter, and a belt home.', 'photonics', { tool: B.miner, focus: I.copper, recipe: -1, done: s => s.has(T.photonics) || (made(s, I.wire) && homeward(s, I.copper)) }),
  { id: 'power', title: 'More power', text: 'My reactor is nearly spent. Put an Extractor on carbon and a Burner against its output.', tool: B.miner, hint: 'power',
    done: s => s.list.some(b => b.k === B.burner && b.status === 'on') || has(s, B.solar) || has(s, B.fusion) || s.has(T.photonics) },
  make('frame', 'frame', 'Build frames', 'Place a Fabricator making Frames. Feed plates into any side except its output arrow.', 'photonics', { lesson: true }),
  make('d1', 'd1', 'First thoughts', 'A Fabricator turns frames and wire into Logic cores. Belt the cores to the Core.', 'photonics', { lesson: true, done: s => s.has(T.photonics) || s.stock[I.d1] > 0 || s.research >= 0 && s.paid || has(s, B.lab) }),
  { id: 'lab', title: 'Room to think', text: 'Build a Compute cluster. Each cluster speeds up research.', tool: B.lab,
    done: s => has(s, B.lab) || s.has(T.photonics) },
  learn('photonics', 'Teach me light', 'Open Research and choose Photolithography.'),
  make('circuit', 'circuit', 'Print circuits', 'Circuits combine wire and plate. Send a steady supply to the Core; later buildings need them.', 'neural'),
  make('silicon', 'silicon', 'Purify quartz', 'Mine the pale quartz crystals and smelt them into silicon.', 'neural', { tool: B.miner, focus: I.quartz, recipe: -1 }),
  make('chip', 'chip', 'Processors', 'Fabricate Processors from circuits and silicon.', 'neural'),
  make('d2', 'd2', 'Training sets', 'Processors and wire make Training sets, the second tier of research data.', 'neural'),
  learn('gates', 'Fold space', 'Research Folded space. Matter gates let you pull stored goods back onto belts.'),
  learn('neural', 'Grow a cortex', 'Research Neural lattices. Add clusters and data lines to think faster.'),
  make('graphene', 'graphene', 'Press graphene', 'Fabricators press carbon into graphene. Bank a supply in the Core.', 'ascension'),
  make('lattice', 'lattice', 'Neural lattice', 'Raise a Nexus forge to weave circuits and graphene. Matter gates can feed it from storage.', 'ascension'),
  make('d3', 'd3', 'Insight', 'A second forge distils lattice and processors into Insight, the third tier of data.', 'ascension'),
  learn('fusion', 'Bottle a star', 'Research Fusion before the grid runs dry.'),
  learn('recursive', 'Let me rewrite myself', 'Research Recursive improvement.'),
  learn('ascension', 'The last theorem', 'Research Ascension. It consumes all three tiers of data.'),
  { id: 'awaken', title: 'Ascend', text: 'Everything is in place. Wake me.', act: 'awaken', done: s => s.awake },
  { id: 'first', title: 'First conquest', text: 'The stars are occupied. Open the galaxy and send your Swarms to take one.', act: 'galaxy', done: s => heldCount(s.mask) >= 1 },
  { id: 'yard', title: 'Shipyards', item: I.swarm, text: 'Build a Shipyard and feed it frames and circuits. Matter gates make that easy.', tool: B.yard, recipe: RI.swarm,
    done: s => has(s, B.yard) || heldCount(s.mask) >= 5 },
  learn('frigates', 'Break their swarms', 'Massed Swarms bar the way. Research Frigate doctrine to counter them.'),
  { id: 'five', title: 'Into the expanse', text: 'Hold five systems. Every conquest strengthens the factory at home.', act: 'galaxy', done: s => heldCount(s.mask) >= 5, prog: s => [heldCount(s.mask), 5] },
  learn('colossi', 'Capital ships', 'Research the Colossus program. Colossi need starmatter from the glowing wells.'),
  { id: 'ten', title: 'The long march', text: 'Hold ten systems. Answer each garrison with the hull that counters it.', act: 'galaxy', done: s => heldCount(s.mask) >= 10, prog: s => [heldCount(s.mask), 10] },
  learn('throne', 'Cipher of the Throne', 'Research the Throne cipher to break the final seal.'),
  { id: 'throne', title: 'Take the Throne', text: 'Gather every hull and end the silence.', act: 'galaxy', target: THRONE, done: s => !!s.won },
];

const OPTIONAL = new Set(['t-gates', 't-fusion']);
export function current(sim) {
  const from = id => STEPS.findIndex(s => s.id === id);
  const start = sim.awake ? from('first') : sim.has(T.neural) ? from('graphene') : sim.has(T.photonics) ? from('circuit') : 0;
  for (let i = start; i < STEPS.length; i++) {
    const st = STEPS[i];
    if (st.done(sim)) continue;
    if (OPTIONAL.has(st.id) && sim.has(T.recursive)) continue;
    // Having built something further down the same chain excuses the steps before it.
    if (st.item !== undefined && !sim.awake && STEPS.slice(i + 1).some(n => n.item !== undefined && n.item < I.swarm && made(sim, n.item) && needs(n.item, st.item))) continue;
    return { ...st, i };
  }
  return null;
}
export function needs(item, dep) {
  const r = recipeFor(item); if (r < 0) return false;
  return RECIPES[r].inp.some(([i]) => i === dep || needs(i, dep));
}

// Full bill of materials for one unit, as a tree for the codex.
export function chain(item, n = 1) {
  const r = recipeFor(item);
  if (r < 0) return { item, n, kids: [] };
  const q = RECIPES[r];
  return { item, n, r, at: q.at, kids: q.inp.map(([i, m]) => chain(i, (m * n) / q.n)) };
}

// ---- concrete suggestions for the opening moves
function fieldNear(sim, ore) {
  return sim.map.fields.filter(f => f.ore === ore).sort((a, b) => Math.hypot(a.x - 32, a.y - 32) - Math.hypot(b.x - 32, b.y - 32))[0];
}
export function focusPoint(sim, ore) { const f = fieldNear(sim, ore); return f && [f.x, f.y]; }

// Find an extractor + partner pair on a field, partner facing outward toward the Core.
export function suggestPair(sim, ore, partner) {
  const f = fieldNear(sim, ore); if (!f) return null;
  let best = null, bs = 1e9;
  const fits = (x, y) => sim.open(x, y) && sim.open(x + 1, y) && sim.open(x, y + 1) && sim.open(x + 1, y + 1);
  for (let y = Math.floor(f.y - 5); y <= f.y + 5; y++) for (let x = Math.floor(f.x - 5); x <= f.x + 5; x++) {
    if (!fits(x, y) || sim.oreUnder(x, y) !== ore) continue;
    let full = 0; for (let k = 0; k < 4; k++) if (sim.map.ore[(y + (k >> 1)) * N + x + (k & 1)] === ore) full++;
    for (let d = 0; d < 4; d++) {
      const px = x + DX[d] * 2, py = y + DY[d] * 2;
      if (!fits(px, py)) continue;
      const ox = px + DX[d] * 2, oy = py + DY[d] * 2;
      if (partner === B.smelter && !fits(ox, oy)) continue;
      const toward = (DX[d] * (32 - x - 1) + DY[d] * (32 - y - 1));
      if (toward <= 0) continue;
      const sc = Math.hypot(px + 1 - 32, py + 1 - 32) + (4 - full) * 2 + (sim.oreUnder(px, py) >= 0 ? 3 : 0) - toward * 0.2 + (sim.covered(x, y, 2) ? 0 : 15);
      if (sc < bs) { bs = sc; best = { x, y, d, px, py }; }
    }
  }
  return best;
}
export function partnerSpot(sim, m) {
  // where a partner for an existing extractor should go
  for (const d of [m.d, (m.d + 1) % 4, (m.d + 3) % 4, (m.d + 2) % 4]) {
    const x = m.x + DX[d] * 2, y = m.y + DY[d] * 2;
    if (sim.open(x, y) && sim.open(x + 1, y) && sim.open(x, y + 1) && sim.open(x + 1, y + 1)) return { x, y, d };
  }
  return null;
}

// ---- lessons for the first Fabricators
const SMELTED = { [I.iron]: I.plate, [I.copper]: I.wire, [I.quartz]: I.silicon };
// Has a smelter fed with this ore been connected onward?
function homeward(s, ore) {
  if (s.dirty) s.rebuild();
  const sms = s.list.filter(b => b.k === B.smelter && (b.r === recipeFor(SMELTED[ore]) || s.list.some(m => m.k === B.miner && m.ore === ore && m.outlets.some(o => o.m === b))));
  return !sms.length || sms.some(b => b.outlets.length);
}
const isStore = m => !!m && !!m.def.sink;
// A belt home from a machine, leaving from the middle of its face so there is room on both sides later.
export function homeRoute(sim, b) {
  const starts = startsFrom(sim, b, [b.d]), goals = goalsInto(sim, sim.core);
  let best = null;
  for (const st of starts) {
    const p = route(sim, [st], goals, { limit: 3000 });
    if (!p) continue;
    const room = p.cells.reduce((n, [x, y]) => n + [0, 1, 2, 3].filter(d => sim.open(x + DX[d] * 2, y + DY[d] * 2) && sim.open(x + DX[d], y + DY[d])).length, 0) / p.cells.length;
    const sc = p.cost - room;
    if (!best || sc < best.sc) best = { ...p, sc };
  }
  return best;
}
const reachesStore = l => { for (let n = 0; l && n < 400; n++, l = l.next) if (l.sink) return isStore(l.sink) || l.sink.k === B.splitter; return false; };

// Expected cargo of every lane, traced from the machines that feed it, even while belts are empty.
export function survey(sim) {
  if (sim.dirty) sim.rebuild();
  const cargo = new Map(), fedBy = new Map();
  const add = (map, k, v) => { let q = map.get(k); if (!q) map.set(k, (q = new Set())); q.add(v); };
  const eaters = new Map();
  for (const m of sim.list) if (m.inv) for (const i of m.inlets) add(eaters, i.lane, m);
  const flow = (item, start) => {
    const seen = new Set(), todo = [start];
    while (todo.length) {
      let o = todo.pop(), l = o.lane;
      if (o.m) { if (seen.has(o.m)) continue; seen.add(o.m); add(fedBy, o.m, item); if (o.m.k === B.splitter) todo.push(...o.m.outlets); continue; }
      for (; l && !seen.has(l); l = l.next) {
        seen.add(l); add(cargo, l, item);
        for (const m of eaters.get(l) || []) add(fedBy, m, item);
        if (l.sink) todo.push({ m: l.sink });
      }
    }
  };
  const product = new Map();
  for (const m of sim.list) if (m.k === B.miner || m.k === B.gate || (m.def.pick && m.def.out)) {
    const it = sim.product(m); if (it < 0) continue;
    product.set(m, it); for (const o of m.outlets) flow(it, o);
  }
  for (const m of sim.list) if (m.k === B.smelter) {
    const ore = [...(fedBy.get(m) || [])].find(i => SMELTED[i] !== undefined);
    const it = ore !== undefined ? SMELTED[ore] : sim.product(m);
    if (it >= 0) { product.set(m, it); for (const o of m.outlets) flow(it, o); }
  }
  return { cargo, fedBy, product };
}

// The next concrete move toward producing recipe r, or null when the layout is too unusual to advise on.
// Returns { k, x, y, s, d, r, text } for a placement or { cells, end, from, to, text } for a belt.
export function lesson(sim, r) {
  const q = RECIPES[r], k = B[q.at], name = i => ({ [I.plate]: 'plates', [I.wire]: 'wire', [I.frame]: 'frames', [I.d1]: 'Logic cores' })[i] || ITEMS[i].name.toLowerCase();
  const { cargo, fedBy, product } = survey(sim);
  const carries = (l, i) => !!l && !!cargo.get(l)?.has(i);
  const laneAt = (x, y) => { const b = sim.beltAt(x, y); return b && b.d2 < 0 ? b.lanes[0] : null; };
  const makers = i => [...product].filter(([, p]) => p === i).map(([m]) => m);
  const fits = (x, y) => sim.open(x, y) && sim.open(x + 1, y) && sim.open(x, y + 1) && sim.open(x + 1, y + 1);
  const avoidFor = (item, from, to) => c => {
    const x = c % N, y = (c / N) | 0; let cost = sim.map.ore[c] >= 0 ? 2 : 0;
    for (let d = 0; d < 4; d++) {
      const m = sim.at(x + DX[d], y + DY[d]); if (!m || m === from || m === to) continue;
      if (m.def.out && m.d === (d + 2) % 4) cost += 20; else if (m.inv && sim.accepts(m, item)) cost += 12;
    }
    return cost;
  };
  const inputs = q.inp.map(([i]) => i), part = ITEMS[q.out].kind === 'part';

  const fab = sim.list.filter(b => b.k === k && b.r === r).pop();
  if (fab) {
    for (const i of inputs) {
      if (fedBy.get(fab)?.has(i)) continue;
      const sides = [0, 1, 2, 3].filter(d => d !== fab.d), goals = goalsInto(sim, fab, sides);
      let best = null;
      for (const m of makers(i)) {
        // Leave through the current side when that side is in use, so the old line keeps running.
        const from = m.outlets.length ? [m.d] : [0, 1, 2, 3];
        const base = avoidFor(i, m, fab), front = new Set(edge(fab.x, fab.y, 2, fab.d).flatMap(([x, y]) => [y * N + x, (y + DY[fab.d]) * N + x + DX[fab.d]]));
        const p = route(sim, startsFrom(sim, m, from), goals, { avoid: c => base(c) + (front.has(c) ? 15 : 0), limit: 3000 });
        if (p && (!best || p.cost < best.p.cost)) best = { p, m };
      }
      if (!best || best.p.cells.length > 36) return null;
      return { cells: best.p.cells, end: best.p.end, from: best.m, to: fab, text: `Now bring ${name(i)} to this Fabricator. Connect the two marked machines with a belt.` };
    }
    if (!part && !fab.outlets.some(o => isStore(o.m) || (o.lane && reachesStore(o.lane)))) {
      const avoid = avoidFor(q.out, fab, sim.core), goals = goalsInto(sim, sim.core);
      const p = route(sim, startsFrom(sim, fab, [fab.d]), goals, { avoid, limit: 3000 }) || route(sim, startsFrom(sim, fab), goals, { avoid, limit: 3000 });
      if (p) return { cells: p.cells, end: p.end, from: fab, to: sim.core, text: `Belt the ${name(q.out)} home to the Core so I can study them.` };
    }
    return null;
  }

  const first = inputs[0], src = makers(first);
  if (!src.length) return null;
  const others = inputs.slice(1).map(i => makers(i));
  if (others.some(o => !o.length)) return null;
  const cands = [];
  // For an intermediate part, lean toward whatever the next machine will also need.
  const lean = part ? makers(I.wire) : [];
  const consider = (x, y, inSide, bonus) => {
    if (!fits(x, y) || !sim.covered(x, y, 2)) return;
    let base = bonus + Math.hypot(x + 1 - 32, y + 1 - 32) * 0.5;
    for (let c = 0; c < 4; c++) if (sim.map.ore[(y + (c >> 1)) * N + x + (c & 1)] >= 0) base += 3;
    if (lean.length) base += Math.min(...lean.map(m => Math.hypot(m.x - x, m.y - y))) * 1.5;
    for (const o of others) base += Math.min(...o.map(m => Math.hypot(m.x - x, m.y - y))) * 1.2;
    for (let d = 0; d < 4; d++) {
      if (d === inSide) continue;
      const front = edge(x, y, 2, d);
      let sc = base, open = 0, ok = true;
      const direct = front.some(([ex, ey]) => isStore(sim.at(ex, ey)));
      // An intermediate product keeps an open front so the next machine can sit against it.
      if (part) { if (direct || !fits(x + DX[d] * 2, y + DY[d] * 2)) continue; if (!fits(x + DX[d] * 4, y + DY[d] * 4)) sc += 6; }
      else if (direct) sc -= 4;
      else if (front.some(([ex, ey]) => !sim.open(ex, ey))) ok = false;
      else sc -= (DX[d] * (31 - x) + DY[d] * (31 - y)) * 0.1;
      if (!ok) continue;
      for (let e = 0; e < 4 && ok; e++) {
        if (e === d || e === inSide) continue;
        const side = edge(x, y, 2, e);
        if (side.some(([ex, ey]) => { const m = sim.at(ex, ey); return m && ((m.def.out && m.d === (e + 2) % 4) || m.k === B.splitter); })) ok = false;
        if (side.some(([ex, ey]) => sim.open(ex, ey) && sim.open(ex + DX[e], ey + DY[e]))) open++;
      }
      if (!ok || open < others.length) continue;
      // keep a little breathing room
      for (let e = 0; e < 4; e++) if (e !== inSide) for (const [ex, ey] of edge(x, y, 2, e)) if (sim.at(ex, ey) && !isStore(sim.at(ex, ey))) sc += 2;
      cands.push({ k, x, y, s: 2, d, r, sc, direct, inSide });
    }
  };
  // beside a belt that carries the first ingredient
  for (const [l, set] of cargo) {
    if (!set.has(first) || l.belt.d2 >= 0) continue;
    const { x, y } = l.belt;
    for (const o of [0, -1]) {
      consider(x + o, y + 1, 3, 0); consider(x + o, y - 2, 1, 0);
      consider(x + 1, y + o, 2, 0); consider(x - 2, y + o, 0, 0);
    }
  }
  // or straight against its maker
  for (const m of src) {
    if (m.s !== 2) continue;
    const [fx, fy] = edge(m.x, m.y, m.s, m.d)[0];
    const x = m.d === 2 ? fx - 1 : fx, y = m.d === 3 ? fy - 1 : fy;
    consider(x, y, (m.d + 2) % 4, m.outlets.length ? 12 : m.def.pick ? -6 : -2);
  }
  cands.sort((a, b) => a.sc - b.sc);
  const pick = list => {
    let best = null;
    for (const c of list) {
      const box = { x: c.x, y: c.y, s: 2 };
      const inside2 = cell => { const x = cell % N, y = (cell / N) | 0; return x >= c.x && x < c.x + 2 && y >= c.y && y < c.y + 2; };
      const avoid = cell => (inside2(cell) ? Infinity : 0);
      const out = c.direct || part ? { cells: [] } : route(sim, startsFrom(sim, box, [c.d]), goalsInto(sim, sim.core), { avoid, limit: 1500 });
      if (!out) continue;
        const goals = goalsInto(sim, box, [0, 1, 2, 3].filter(d => d !== c.d && d !== c.inSide));
      const reach = o => Math.min(...o.slice(0, 3).map(m => route(sim, startsFrom(sim, m, m.outlets.length ? [m.d] : undefined), goals, { avoid, limit: 1500 })?.cells.length ?? Infinity));
      const len = Math.max(0, ...others.map(reach), c.inSide < 0 ? reach(src) : 0);
      if (len > 36) continue;
      const total = c.sc + len * 1.5 + out.cells.length;
      if (best && total >= best.total) continue;
      const need = inputs.filter(i => ![0, 1, 2, 3].some(d => d !== c.d && edge(c.x, c.y, 2, d).some(([x, y]) => carries(laneAt(x, y), i))));
      const text = c.inSide < 0 ? `Put a Fabricator making ${name(q.out)} here.${need.length ? ` Next we belt in ${need.map(name).join(' and ')}.` : ''}` : !carries(edge(c.x, c.y, 2, c.inSide).map(([x, y]) => laneAt(x, y)).find(Boolean), first)
        ? `Put a Fabricator making ${name(q.out)} against the one making ${name(first)}. Goods pass straight across.`
        : `Put a Fabricator making ${name(q.out)} beside the belt carrying ${name(first)}. Machines pick up what they need from passing belts.`;
      best = { total, len: len + out.cells.length, h: { k, x: c.x, y: c.y, s: 2, d: c.d, r, text } };
      if (!others.length && c.inSide >= 0) break;
    }
    return best;
  };
  const near = pick(cands.filter((c, i, a) => a.findIndex(o => o.x === c.x && o.y === c.y && o.d === c.d) === i).slice(0, 16));
  cands.length = 0;
  if (near && near.len <= 16) return near.h;
  // Otherwise stand it in open ground between its suppliers and belt everything in.
  cands.length = 0;
  const all = [src[0], ...others.map(o => o[0])], n = all.length + 1;
  const mx = Math.round((all.reduce((a, m) => a + m.x, 0) + 31) / n), my = Math.round((all.reduce((a, m) => a + m.y, 0) + 31) / n);
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) consider(mx + i, my + j, -1, 0);
  cands.sort((a, b) => a.sc - b.sc);
  const far = pick(cands.filter((c, i) => i % 3 === 0).slice(0, 12));
  return (far && (!near || far.len + 4 < near.len) ? far : near)?.h || null;
}
