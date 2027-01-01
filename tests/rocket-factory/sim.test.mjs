import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, BELT, BRIDGE, SPLIT, ST, cellOf, frontCells, encodeLayout, decodeLayout, syncLayout } from '../../games/rocket-factory/js/sim.js';
import { ITEMS, I, MI, RI, RECIPES, MACHINES, PHASES, UPGRADES, SIZE, recipeFor, site } from '../../games/rocket-factory/js/data.js';
import { rules as T } from '../../games/rocket-factory/js/tuning.js';
import { connect, endpoint, autoFacing } from '../../games/rocket-factory/js/route.js';
import { suggest, planCost, prefab } from '../../games/rocket-factory/js/planner.js';

const rich = (phase = 4) => { const s = new Sim(0); s.phase = phase; s.goal = s.goals.map(() => 0); s.stock.fill(5000); return s; };
const put = (s, id, x, z, d = 0, r = -1) => { assert.equal(s.apply({ t: 'put', k: MI[id], x, z, d, r: typeof r === 'string' ? RI[r] : r }), ''); return s.occ[cellOf(x, z)]; };
const belt = (s, x, z, dirs) => assert.equal(s.apply({ t: 'belt', c: cellOf(x, z), dirs: [...dirs].map(Number) }), '');
const iron = site(0).nodes.find((n) => n.ore === I.iron);
// An open patch of ground south-east of the start, clear on site 0.
const OX = 16, OZ = 23;

test('content tables are consistent and every goal is producible in its phase', () => {
  assert.ok(ITEMS.length <= 16 && RECIPES.length < 31 && MACHINES.length < 16);
  const open = (item, phase) => {
    if (ITEMS[item].raw) return;
    const r = RECIPES[recipeFor(item)];
    assert.ok(r && r.phase <= phase && MACHINES[MI[r.machine]].phase <= phase, ITEMS[item].id);
    for (const [i] of r.inp) open(i, phase);
  };
  PHASES.forEach((p, i) => p.goal.forEach(([item]) => open(item, i)));
  for (const m of MACHINES) for (const [i] of m.cost) open(i, m.phase);
  for (const u of UPGRADES) for (const [i] of u.cost) open(i, u.phase);
  for (const r of RECIPES) assert.ok(r.inp.length <= 2 && r.n <= T.outputBuffer);
});

test('sites keep deposits, rocks and the hub apart', () => {
  for (const seed of [0, 1]) {
    const s = new Sim(seed), seen = new Set();
    const mark = (x, z, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = cellOf(x + i, z + j); assert.ok(!seen.has(c) && x + i < SIZE && z + j < SIZE); seen.add(c); } };
    mark(s.site.hub.x, s.site.hub.z, s.site.hub.w, s.site.hub.h);
    for (const n of s.site.nodes) mark(n.x, n.z, 2, 2);
    for (const r of s.site.rocks) mark(r.x, r.z, r.w, r.h);
  }
});

test('placement validates, charges and refunds in full', () => {
  const s = new Sim(0), start = s.stock[I.plate];
  assert.match(s.apply({ t: 'put', k: MI.drill, x: OX, z: OZ, d: 0, r: -1 }), /deposit/);
  assert.match(s.apply({ t: 'put', k: MI.smelter, x: iron.x, z: iron.z, d: 0, r: -1 }), /deposits/);
  assert.match(s.apply({ t: 'put', k: MI.assembler, x: OX, z: OZ, d: 0, r: RI.gear }), /unlocks/);
  assert.match(s.apply({ t: 'put', k: MI.smelter, x: s.site.hub.x, z: s.site.hub.z, d: 0, r: -1 }), /launch pad/);
  assert.ok(s.apply({ t: 'put', k: MI.smelter, x: SIZE - 1, z: 0, d: 0, r: -1 }));
  const coal = s.site.nodes.find((n) => n.ore === I.coal);
  assert.match(s.apply({ t: 'put', k: MI.drill, x: coal.x, z: coal.z, d: 0, r: -1 }), /unlocks/);
  put(s, 'drill', iron.x, iron.z);
  assert.equal(s.stock[I.plate], start - MACHINES[MI.drill].cost[0][1]);
  assert.ok(s.apply({ t: 'put', k: MI.drill, x: iron.x, z: iron.z, d: 0, r: -1 }));
  assert.equal(s.apply({ t: 'del', cells: [cellOf(iron.x + 1, iron.z + 1)] }), '');
  assert.equal(s.stock[I.plate], start);
  s.stock[I.plate] = 0;
  assert.match(s.apply({ t: 'put', k: MI.drill, x: iron.x, z: iron.z, d: 0, r: -1 }), /materials/);
});

test('an empty wallet with no production is topped up so nobody is stranded', () => {
  const s = new Sim(0);
  s.stock[I.plate] = 0;
  s.run(T.reliefTicks * 30);
  assert.ok(s.stock[I.plate] >= 22);
});

test('drill → smelter → hub delivers at the rated 60 per minute', () => {
  const s = new Sim(0);
  for (const o of suggest(s).plan) assert.equal(s.apply(o), '');
  s.puppet = true;
  s.run(300);
  const before = s.made[I.plate];
  s.run(600);
  assert.ok(Math.abs(s.made[I.plate] - before - 60) <= 2, `made ${s.made[I.plate] - before}`);
  assert.ok(Math.abs(s.perMinute() - 60) <= 4);
});

test('a belt never exceeds its rated throughput', () => {
  const s = rich();
  const h = s.site.hub, x = h.x + 2;
  belt(s, x, h.z + h.h + 5, '333333');
  s.rebuild();
  const first = s.tiles[cellOf(x, h.z + h.h + 5)];
  let n = 0;
  for (let i = 0; i < 700; i++) {
    s.give({ lane: first.lanes[0], tile: first }, I.gear, 0);
    s.update();
    if (i === 100) n = s.made[I.gear];
  }
  const rated = (T.beltUnitsPerTick / T.itemSpacingUnits) * 600;
  assert.ok(Math.abs(s.made[I.gear] - n - rated) < rated * 0.08, `${s.made[I.gear] - n} vs ${rated}`);
});

test('crossing a running belt builds a bridge that keeps flows apart', () => {
  const s = rich();
  belt(s, OX, OZ + 2, '00000');
  belt(s, OX + 2, OZ, '11111');
  const b = s.tiles[cellOf(OX + 2, OZ + 2)];
  assert.equal(b.kind, BRIDGE);
  s.rebuild();
  s.tiles[cellOf(OX, OZ + 2)].lanes[0].items.push({ id: I.iron, p: 0 });
  s.tiles[cellOf(OX + 2, OZ)].lanes[0].items.push({ id: I.coal, p: 0 });
  s.run(60);
  assert.equal(s.tiles[cellOf(OX + 4, OZ + 2)].lanes[0].items[0].id, I.iron);
  assert.equal(s.tiles[cellOf(OX + 2, OZ + 4)].lanes[0].items[0].id, I.coal);
});

test('splitters share evenly and merges are fair', () => {
  const s = rich();
  belt(s, OX, OZ + 2, '0000');
  assert.equal(s.apply({ t: 'split', c: cellOf(OX + 1, OZ + 2), d: 0 }), '');
  belt(s, OX + 1, OZ + 3, '11');
  s.rebuild();
  const src = s.tiles[cellOf(OX, OZ + 2)];
  assert.equal(s.tiles[cellOf(OX + 1, OZ + 2)].kind, SPLIT);
  for (let i = 0; i < 4; i++) { s.give({ lane: src.lanes[0], tile: src }, I.plate, 0); s.run(12); }
  const count = (cells) => cells.reduce((a, [x, z]) => a + s.tiles[cellOf(x, z)].lanes[0].items.length, 0);
  assert.equal(count([[OX + 2, OZ + 2], [OX + 3, OZ + 2]]), 2);
  assert.equal(count([[OX + 1, OZ + 3], [OX + 1, OZ + 4]]), 2);

  const m = rich(), h = m.site.hub, x = h.x + 4, z = h.z + h.h;
  belt(m, x, z + 6, '3333333');
  belt(m, x - 3, z + 3, '0003');
  m.rebuild();
  const A = m.tiles[cellOf(x, z + 6)], B = m.tiles[cellOf(x - 3, z + 3)];
  for (let i = 0; i < 600; i++) { m.give({ lane: A.lanes[0], tile: A }, I.wire, 0, A); m.give({ lane: B.lanes[0], tile: B }, I.glass, 0, B); m.update(); }
  assert.ok(m.made[I.glass] > m.made[I.wire] * 0.5 && m.made[I.wire] > m.made[I.glass] * 0.5, `${m.made[I.wire]} / ${m.made[I.glass]}`);
});

test('machines take only their ingredients; wrong items are reported as jams', () => {
  const s = rich();
  const a = put(s, 'assembler', OX + 3, OZ, 0, 'gear');
  belt(s, OX, OZ, '000');
  s.rebuild();
  const t = s.tiles[cellOf(OX, OZ)];
  for (let i = 0; i < 2; i++) { s.give({ lane: t.lanes[0], tile: t }, I.plate, 0); s.run(8); }
  s.run(60);
  assert.equal(a.made, 1);
  assert.equal(a.status, ST.starved);
  s.give({ lane: t.lanes[0], tile: t }, I.coal, 0);
  s.run(40);
  assert.equal(s.jamAt(a), I.coal);
  assert.equal(s.apply({ t: 'clear', c: cellOf(OX, OZ) }), '');
  assert.equal(s.jamAt(a), -1);
  s.run(1);
  assert.equal(s.apply({ t: 'recipe', c: a.c, r: RI.circuit }), '');
  assert.equal(a.out, 0);
  assert.ok(s.apply({ t: 'recipe', c: a.c, r: RI.engine }));
});

// Fill open ground with machines until the predicate holds.
function sprawl(s, id, r, until) {
  for (let z = 1; z < SIZE - 2; z += 2) for (let x = 1; x < SIZE - 2; x += 2) {
    if (until()) return;
    if (!s.check(MI[id], x, z, r)) put(s, id, x, z, 0, r);
  }
}

test('power shortage slows machines and a fuelled generator restores them', () => {
  const s = rich();
  const d = put(s, 'drill', iron.x, iron.z, autoFacing(s, MI.drill, iron.x, iron.z));
  sprawl(s, 'fabricator', RI.engine, () => s.machines.length > 5);
  s.run(1);
  assert.ok(s.demand > s.supply && s.power < 100);
  const slow = d.prog;
  s.dropMachine(d);
  const gens = () => s.machines.filter((m) => m.type === MI.generator);
  sprawl(s, 'generator', -1, () => gens().length >= 2);
  const g1 = gens();
  s.run(1);
  assert.equal(g1[0].status, ST.starved);
  for (const g of g1) for (let i = 0; i < 3; i++) s.insert(g, I.coal);
  s.run(1);
  assert.equal(s.power, 100);
  assert.equal(s.supply, T.hubPowerKw + 2 * T.generatorKw);
  assert.ok(slow < 100);
});

test('overdrive doubles output for its duration, then recharges', () => {
  const s = new Sim(0);
  const d = put(s, 'drill', iron.x, iron.z, 3);
  d.out = -1e9; // bottomless buffer for measurement
  assert.equal(s.apply({ t: 'boost' }), '');
  assert.ok(s.apply({ t: 'boost' }));
  s.run(T.overdriveTicks - 1);
  assert.ok(s.boosting());
  assert.ok(Math.abs(d.made - (2 * T.overdriveTicks) / T.drillTicks) <= 1);
  s.run(1);
  assert.ok(!s.boosting());
  assert.ok(s.apply({ t: 'boost' }));
  s.run(T.overdriveCooldownTicks - T.overdriveTicks - 1);
  assert.ok(s.apply({ t: 'boost' }));
  s.run(1);
  assert.equal(s.apply({ t: 'boost' }), '');
});

test('deliveries advance phases, pay grants, carry stored parts and gate the launch', () => {
  const s = new Sim(0, { record: true });
  assert.ok(s.apply({ t: 'launch' }));
  const plates = s.stock[I.plate];
  s.deliver(I.frame);
  for (let i = 0; i < PHASES[0].goal[0][1]; i++) s.deliver(I.plate);
  assert.equal(s.phase, 1);
  assert.equal(s.stock[I.plate], plates + PHASES[0].goal[0][1] + PHASES[0].grant[0][1]);
  const finish = () => { const p = s.phase; s.goals.forEach(([i, n], g) => { while (s.phase === p && !s.ready && s.goal[g] < n) s.deliver(i); }); };
  finish();
  assert.equal(s.phase, 2);
  assert.equal(s.goal[s.goals.findIndex(([i]) => i === I.frame)], 1);
  while (!s.ready) finish();
  assert.equal(s.events.filter((e) => e.e === 'phase').length, PHASES.length);
  s.run(100);
  assert.equal(s.apply({ t: 'launch' }), '');
  assert.ok(s.apply({ t: 'launch' }));
  assert.equal(s.firstLaunch, 10);
  s.run(T.launchTicks);
  assert.equal(s.phase, PHASES.length);
  assert.ok(!s.ready && !s.launching());
});

test('upgrades apply once', () => {
  const s = rich();
  assert.equal(s.apply({ t: 'up', u: 0 }), '');
  assert.ok(s.apply({ t: 'up', u: 0 }));
  assert.equal(s.beltSpeed(), T.expressUnitsPerTick);
  assert.ok(new Sim(0).apply({ t: 'up', u: 0 }));
});

test('the router connects producers to consumers and refuses nonsense', () => {
  const s = rich();
  const d = put(s, 'drill', iron.x, iron.z, autoFacing(s, MI.drill, iron.x, iron.z));
  const a = put(s, 'smelter', OX + 2, OZ + 2, 0);
  const g = put(s, 'assembler', OX + 8, OZ + 2, 0, 'gear');
  const E = (m) => endpoint(s, m.c);
  assert.ok(connect(s, E(d), E(g)).error);
  assert.ok(connect(s, { hub: true }, E(g)).error);
  for (const [p, q] of [[E(d), E(a)], [E(a), { hub: true }]]) assert.equal(s.apply(connect(s, p, q)), '');
  // A second consumer branches off through an automatic splitter.
  const br = connect(s, E(a), E(g));
  assert.equal(br.pre.t, 'split');
  assert.equal(s.apply(br.pre), ''); assert.equal(s.apply(br), '');
  assert.equal(s.apply(connect(s, E(g), { hub: true })), '');
  s.run(900);
  assert.ok(g.made > 5 && s.made[I.plate] > 5);
  assert.ok(frontCells(0, 0, 2)[0] === -1);
});

test('layouts round-trip through the codec and reject garbage', () => {
  const s = prefab(new Sim(1), 3);
  const code = encodeLayout(s);
  const t = new Sim(1);
  assert.ok(syncLayout(t, decodeLayout(code)));
  assert.equal(encodeLayout(t), code);
  for (const bad of ['', '!!!!', code.slice(0, code.length >> 1), code + 'AAAA', 'A'.repeat(T.maxLayoutChars + 1), 42, null]) assert.equal(decodeLayout(bad), null);
});

test('the biggest legal factory still fits its storage budget', () => {
  const s = rich();
  let n = 7;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 6000; i++) {
    const x = (rnd() * SIZE) | 0, z = (rnd() * SIZE) | 0;
    if (i % 9 === 0) s.apply({ t: 'put', k: MI.assembler, x, z, d: i & 3, r: RI.gear });
    else s.apply({ t: 'belt', c: cellOf(x, z), dirs: [(rnd() * 4) | 0] });
  }
  assert.ok(encodeLayout(s).length <= T.maxLayoutChars);
  assert.ok(s.machines.length <= T.maxMachines && s.tileCount <= T.maxBelts);
  assert.equal(s.tiles.filter(Boolean).length, s.tileCount);
  assert.ok(s.tiles.some((t) => t?.kind === BELT));
});

test('simulation is deterministic', () => {
  const run = () => { const s = prefab(new Sim(0), 1); s.run(500); return JSON.stringify([s.stock, s.goal, s.phase, encodeLayout(s)]); };
  assert.equal(run(), run());
});

for (const seed of [0, 1]) test(`site ${seed}: a fresh player can reach orbit using only legal moves`, () => {
  const s = new Sim(seed);
  let plan = null;
  while (!s.ready && s.tick < 10 * 60 * 20) {
    s.run(150);
    plan ||= suggest(s, { maxLines: 1 });
    if (plan && s.affords(planCost(plan.plan))) {
      for (const o of plan.plan) assert.equal(s.apply(o), '');
      plan = null;
    }
  }
  assert.ok(s.ready, `stuck in phase ${s.phase}: ${s.goal}`);
  assert.ok(s.tick > 10 * 60 * 3, 'not trivially short');
});

test('priming a loaded factory fills its lines without changing progress', () => {
  const src = prefab(new Sim(0), 2);
  const s = new Sim(0, { record: true });
  syncLayout(s, decodeLayout(encodeLayout(src)));
  s.phase = 2; s.goal = s.goals.map(() => 3); s.stock.fill(50); s.tick = 100;
  const rates = s.prime(300);
  assert.equal(s.tick, 100);
  assert.ok(s.record && !s.puppet && !s.events.length);
  assert.ok(s.goal.every((g) => g === 3) && s.stock.every((n) => n === 50) && s.made.every((n) => n === 0));
  assert.ok(s.itemCount() > 0 && rates[I.plate] > 0);
  assert.equal(s.power, 100);
  assert.equal(new Sim(0).prime(100), undefined);
});

test('short gaps between deliveries still read as working', () => {
  const s = rich();
  const a = put(s, 'assembler', OX, OZ, 0, 'gear');
  s.run(1);
  assert.equal(s.shown(a), ST.starved);
  s.insert(a, I.plate); s.insert(a, I.plate);
  s.run(RECIPES[RI.gear].ticks + 5);
  assert.equal(a.status, ST.starved);
  assert.equal(s.shown(a, 50), ST.work);
  s.run(50);
  assert.equal(s.shown(a, 50), ST.starved);
});

test('the foreman can plan a specific goal', () => {
  const s = rich(1);
  assert.equal(suggest(s, { want: I.circuit }).item, I.circuit);
  assert.equal(suggest(s, { want: I.gear }).item, I.gear);
});
