import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, LIMIT, GATE_KEEP, dirTo } from '../../games/asi-factory/js/sim.js';
import { R, F } from '../../games/asi-factory/js/tuning.js';
import { ITEMS, I, B, BUILDINGS, TECHS, T, RECIPES, RI, UNIT_SEC, TOOLBAR, ORE_TECH, recipeFor } from '../../games/asi-factory/js/data.js';
import { N, CORE, GROUND, VARIANTS, makeMap } from '../../games/asi-factory/js/map.js';
import { connect, elbow } from '../../games/asi-factory/js/route.js';
import { Planner } from '../../games/asi-factory/js/planner.js';
import * as guide from '../../games/asi-factory/js/guide.js';

const put = (s, k, x, y, d = -1, r = -1) => { const res = s.place(B[k], x, y, d, r); assert.ok(res.ok, `${k} at ${x},${y}: ${res.why}`); return res.b; };
const belt = (s, cells, end = -1) => { const r = s.buildBelt(cells, end); assert.ok(r.ok, r.why); return r; };
const row = (x0, x1, y) => elbow([x0, y], [x1, y]);
const col = (x, y0, y1) => elbow([x, y0], [x, y1]);
const feed = (s, x, y, i, n) => { s.rebuild(); for (let k = 0; k < n; k++) { s.put(s.beltAt(x, y).lanes[0], i, 0, 0); s.run(0.5); } };
const onBelts = s => { s.rebuild(); return s.lanes.reduce((n, l) => n + l.items.length, 0); };
// The opening: extractor on the near iron field, smelter against it, belt to the Core.
function ironLine(s) {
  const m = put(s, 'miner', 21, 30, 0), sm = put(s, 'smelter', 23, 30, 0);
  belt(s, row(25, 28, 30), 0);
  return { m, sm };
}

test('content tables are consistent and every item is reachable', () => {
  const seen = new Set();
  TECHS.forEach((t, i) => {
    assert.ok(t.reqi.every(r => r !== undefined && r < i), `${t.id} requirements come first`);
    assert.ok(!seen.has(String(t.at)), `${t.id} has its own cell`); seen.add(String(t.at));
    for (const d of t.data) { const r = RECIPES[recipeFor(d)]; if (r.tech >= 0) assert.ok(r.tech < i, `${t.id} can be paid for`); }
  });
  for (const r of RECIPES) {
    assert.ok(B[r.at] !== undefined && r.out !== undefined);
    for (const [i] of r.inp) {
      const need = recipeFor(i) < 0 ? ORE_TECH[i] ?? -1 : RECIPES[recipeFor(i)].tech;
      assert.ok(need <= r.tech, `${r.id}: ${ITEMS[i].id} is available in time`);
    }
  }
  for (const b of BUILDINGS) for (const [i] of b.cost) assert.ok(RECIPES[recipeFor(i)].tech <= b.tech, `${b.id} is affordable when unlocked`);
  assert.equal(TOOLBAR.length, BUILDINGS.length - 1);
  assert.ok(TECHS.length <= 31 && BUILDINGS.length <= 16 && ITEMS.length <= 31);
  for (const [k, v] of Object.entries(F)) if (typeof v === 'number') assert.ok(Number.isFinite(v) && v > 0, k);
});

test('every Cradle variant has each deposit on solid ground', () => {
  for (let v = 0; v < VARIANTS; v++) {
    const m = makeMap(v), s = new Sim(v);
    for (const o of [I.iron, I.copper, I.carbon, I.quartz, I.star]) {
      assert.ok(m.ore.filter(q => q === o).length >= 20);
      assert.ok(guide.suggestPair(s, o, o === I.carbon ? B.burner : B.smelter), `variant ${v} suggests a spot for ${ITEMS[o].id}`);
    }
    for (let c = 0; c < N * N; c++) if (m.ore[c] >= 0) assert.equal(m.ground[c], GROUND);
    for (let j = -2; j < 8; j++) for (let i = -2; i < 8; i++) assert.equal(m.ore[(CORE.y + j) * N + CORE.x + i], -1);
  }
});

test('building costs, refunds in full and explains refusals', () => {
  const s = new Sim(0);
  assert.match(s.check(B.miner, 26, 26), /deposit/);
  assert.match(s.check(B.smelter, 30, 30), /already built/);
  assert.match(s.check(B.smelter, 0, 0), /void/);
  assert.match(s.check(B.forge, 26, 24), /Research/);
  assert.match(s.check(B.yard, 26, 24), /Awaken/);
  assert.match(s.check(B.miner, 43, 26), /Photolithography/);
  assert.match(s.check(B.fab, 26, 24, RI.chip), /Recipe/);
  assert.equal(s.remove(30, 30).ok, false);
  const before = s.stock.slice();
  const f = put(s, 'fab', 26, 24, 0, RI.frame);
  assert.equal(s.stock[I.plate], before[I.plate] - 20);
  f.inv[I.plate] = 4; s.step();
  assert.ok(f.busy);
  const r = s.remove(27, 25);
  assert.deepEqual(r.undo, { k: B.fab, x: 26, y: 24, d: 0, r: RI.frame });
  assert.equal(s.stock[I.plate], before[I.plate] + 4, 'refund includes buffered and in-progress inputs');
  s.stock[I.plate] = 3;
  assert.match(s.place(B.smelter, 26, 24).why, /Not enough alloy plate/);
});

test('ore flows extractor → smelter → belt → Core at one plate a second', () => {
  const s = new Sim(0), { m, sm } = ironLine(s);
  s.run(15);
  assert.equal(m.status, 'on'); assert.equal(sm.status, 'on');
  const a = s.stock[I.plate];
  s.run(20);
  assert.ok(Math.abs(s.stock[I.plate] - a - 20) <= 1, `got ${s.stock[I.plate] - a}`);
  assert.ok(s.events.some(e => e.type === 'first' && e.i === I.plate));
  // a full store rests the line
  s.stock[I.plate] = LIMIT[I.plate];
  s.run(10);
  assert.equal(sm.status, 'full');
  assert.ok(s.stock[I.plate] <= LIMIT[I.plate] + 8);
});

test('an unconnected extractor fills up and reports blocked', () => {
  const s = new Sim(0), m = put(s, 'miner', 21, 30, 0);
  s.run(6);
  assert.equal(m.status, 'blocked'); assert.equal(m.out, 3);
});

test('placement faces the obvious output', () => {
  const s = new Sim(0);
  assert.equal(s.autoFace(B.miner, 21, 30), 0, 'toward the Core');
  belt(s, col(24, 27, 24), 3);
  assert.equal(s.autoFace(B.fab, 24, 28, RI.frame), 3, 'onto a belt leading away');
  const b = new Sim(0); put(b, 'burner', 40, 44);
  assert.equal(b.autoFace(B.miner, 40, 42), 1, 'into a burner');
});

test('belts move at the tuned speed, keep spacing and never lose items', () => {
  const s = new Sim(0);
  belt(s, row(22, 36, 36)); s.rebuild();
  s.put(s.beltAt(22, 36).lanes[0], I.plate, 0, 0);
  s.run(2);
  const at = 22 + R.beltTilesPerSec * 2;
  assert.ok([at, at - 1].some(x => s.beltAt(x, 36).lanes[0].items.length === 1));
  for (let i = 0; i < 25; i++) { s.put(s.beltAt(22, 36).lanes[0], I.wire, 0, 0); s.run(0.4); }
  s.run(10);
  assert.equal(onBelts(s), 26);
  for (const l of s.lanes) for (let k = 1; k < l.items.length; k++) assert.ok(l.items[k - 1].p - l.items[k].p >= R.beltGapTiles - 1e-6);
  // throughput of a saturated belt
  const q = new Sim(0); belt(q, row(23, 28, 31), 0); q.rebuild();
  const head = q.beltAt(23, 31).lanes[0]; let n = 0;
  for (let t = 0; t < 20 * R.tickHz; t++) { if (q.canEnter(head)) q.put(head, I.wire, 0, 0); q.step(); if (t === 10 * R.tickHz) n = q.delivered; }
  const rate = (q.delivered - n) / 10;
  assert.ok(rate > 4 && rate <= 5.2, `saturated belt carries ${rate}/s`);
});

test('belts merge, bridge, branch and undo', () => {
  const s = new Sim(0);
  belt(s, row(22, 30, 37));
  const merge = belt(s, col(25, 40, 37));
  assert.equal(merge.steps.at(-1).op, 'keep');
  s.rebuild();
  assert.equal(s.beltAt(25, 38).lanes[0].next, s.beltAt(25, 37).lanes[0]);

  const cross = belt(s, col(28, 35, 39));
  assert.equal(cross.steps[2].op, 'cross');
  s.rebuild();
  s.put(s.beltAt(27, 37).lanes[0], I.plate, 0, 0); s.put(s.beltAt(28, 36).lanes[0], I.wire, 0, 1);
  s.run(3);
  assert.equal(s.beltAt(30, 37).lanes[0].items[0].i, I.plate);
  assert.equal(s.beltAt(28, 39).lanes[0].items[0].i, I.wire);
  for (const u of cross.undo.reverse()) s.restoreBelt(u);
  assert.equal(s.beltAt(28, 37).d2, -1); assert.equal(s.beltAt(28, 36), null);

  assert.equal(s.planBelt(col(23, 37, 39)).steps[0].op, 'turn', 'no splitter before research');
  s.finish(T.logistics);
  const split = belt(s, col(23, 37, 39));
  assert.equal(split.steps[0].op, 'split');
  assert.equal(s.at(23, 37).k, B.splitter);
  for (const u of split.undo.reverse()) s.restoreBelt(u);
  assert.equal(s.at(23, 37), null); assert.equal(s.beltAt(23, 37).d, 0);
  assert.equal(s.stock[I.plate], R.startStock.plate);

  assert.match(s.planBelt([[20, 36], [21, 36], [21, 37], [20, 37], [20, 36]]).why, /cross itself/);
  assert.match(s.planBelt(row(27, 30, 30)).why, /Core/);
  assert.equal(s.planBelt([[20, 36], [22, 36]]).ok, false);
  const r = connect(s, put(s, 'smelter', 36, 36), s.core);
  r.cells.slice(1).forEach((c, i) => assert.ok(dirTo(r.cells[i], c) >= 0));
});

test('splitters divide evenly', () => {
  const s = new Sim(0, { free: true });
  belt(s, row(22, 26, 37));
  const sp = put(s, 'splitter', 27, 37, 0);
  belt(s, row(28, 34, 37)); belt(s, col(27, 38, 44));
  feed(s, 22, 37, I.plate, 10); s.run(6);
  const count = d => s.lanes.filter(l => l.belt.d === d && (d === 1 || l.belt.x > 27)).reduce((n, l) => n + l.items.length, 0);
  assert.equal(sp.outlets.length, 2);
  assert.equal(count(0), 5); assert.equal(count(1), 5);
});

test('fabricators take only their ingredients from a passing belt', () => {
  const s = new Sim(0);
  belt(s, col(28, 40, 36).concat(col(28, 35, 34)), 0);
  const f = put(s, 'fab', 26, 37, 2, RI.frame);
  feed(s, 28, 40, I.wire, 2); feed(s, 28, 40, I.plate, 2); s.run(10);
  assert.equal(s.made[I.frame], 1);
  assert.equal(s.stock[I.wire], R.startStock.wire + 2);
  assert.equal(f.status, 'noinput'); assert.equal(f.short, I.plate);
  f.inv[I.plate] = 1;
  assert.ok(s.setRecipe(f, RI.circuit));
  assert.equal(f.inv[I.plate], 0);
  assert.equal(s.setRecipe(f, RI.chip), false);
});

test('power: coverage, pylons, brownouts and burners', () => {
  const s = new Sim(0);
  const far = put(s, 'smelter', 44, 46, 0);
  s.step();
  assert.equal(far.status, 'unpowered');
  const path = s.pylonPath(44, 46, 2);
  assert.ok(path.length >= 1);
  for (const [x, y] of path) put(s, 'pylon', x, y);
  s.step();
  assert.ok(far.powered); assert.equal(s.wires.length, path.length);
  s.remove(...path[0]); s.step();
  assert.equal(far.powered, false);

  const q = new Sim(0, { free: true });
  q.study(T.photonics); q.stock[I.d1] = 100;
  for (let i = 0; i < 4; i++) { put(q, 'lab', 26 + i * 2, 36); put(q, 'lab', 26 + i * 2, 38); }
  q.run(1);
  assert.equal(q.demand, 800);
  assert.equal(q.sat, R.coreKw / 800);
  const b = put(q, 'burner', 35, 36);
  q.step(); assert.equal(b.status, 'nofuel');
  b.inv[I.carbon] = 5; q.run(0.5);
  assert.equal(q.sat, 1); assert.equal(q.supply, R.coreKw + R.burnerKw);
  const fuel = b.fuel; q.run(1);
  assert.ok(Math.abs(fuel - b.fuel - 300) < 2,  'burners burn only what is drawn: ');
  q.mods.kw = -100000; q.step();
  assert.equal(q.sat, R.minSatisfaction, 'a brownout never freezes the factory');
});

test('research spends data, keeps progress and obeys prerequisites', () => {
  const s = new Sim(0);
  assert.equal(s.study(T.uplink), false);
  assert.ok(s.study(T.logistics));
  s.run(5); assert.equal(s.researchFrac(), 0, 'nothing happens without data');
  s.stock[I.d1] = 30;
  const per = UNIT_SEC[1] / R.coreResearchPerSec;
  s.run(per * 2 + 0.5);
  assert.equal(s.prog[T.logistics], 2);
  s.study(T.drilling);
  assert.equal(s.stock[I.d1], 28, 'the unfinished unit is refunded');
  s.study(T.logistics);
  const lab = put(s, 'lab', 30, 35); s.rebuild();
  assert.equal(lab.link, 1);
  assert.ok(Math.abs(s.labPower - (R.coreResearchPerSec + 1.1)) < 1e-9);
  s.run(20);
  assert.ok(s.has(T.logistics)); assert.equal(s.research, -1);
  assert.ok(s.unlocked(B.splitter)); assert.ok(s.techOpen(T.uplink));
  s.finish(T.photonics);
  assert.equal(s.era, 1);
  assert.ok(s.events.some(e => e.type === 'era' && e.era === 1));
});

test('timed abilities hold at their edges', () => {
  const s = new Sim(0);
  assert.equal(s.surge(), false);
  s.finish(T.surge);
  assert.ok(s.surge()); assert.equal(s.tempo, R.surgeMul);
  s.run(R.surgeSec - 0.05); assert.ok(s.surging);
  s.step(); assert.ok(!s.surging);
  s.run(R.surgeCooldownSec - R.surgeSec - 0.05); assert.equal(s.surge(), false);
  s.step(); assert.ok(s.surge());

  assert.equal(s.handMine(20, 30), I.plate);
  s.run(R.handMineCooldownSec - 0.05); assert.equal(s.handMine(20, 30), -1);
  s.step(); assert.equal(s.handMine(20, 30), I.plate);
  s.run(1); assert.equal(s.handMine(44, 27), -1, 'quartz is locked');
});

test('a broke player always recovers', () => {
  const s = new Sim(0); s.stock.fill(0);
  s.run(R.salvageEverySec * R.salvageFloor + 2);
  assert.equal(s.stock[I.plate], R.salvageFloor);
  assert.ok(s.affords(BUILDINGS[B.miner].cost, 2) && s.stock[I.wire] >= 10);
});

test('matter gates draw from storage and leave a reserve', () => {
  const s = new Sim(0, { free: true });
  const g = put(s, 'gate', 26, 30, 0, I.plate);
  const f = put(s, 'fab', 27, 30, 0, RI.frame);
  s.stock[I.plate] = GATE_KEEP[I.plate] + 20;
  s.run(40);
  assert.equal(s.stock[I.plate], GATE_KEEP[I.plate]);
  assert.equal(g.status, 'noinput');
  assert.ok(s.made[I.frame] >= 8 && f.r === RI.frame);
  assert.equal(s.setRecipe(g, I.swarm), false);
});

test('the planner builds working lines and the guide follows along', () => {
  const s = new Sim(0), p = new Planner(s);
  assert.equal(guide.current(s).id, 'miner');
  assert.ok(p.line(I.plate)); s.run(20);
  assert.equal(guide.current(s).id, 'wire');
  assert.ok(p.line(I.wire)); s.run(20);
  assert.equal(guide.current(s).id, 'power');
  assert.ok(p.addPower()); s.run(5);
  assert.equal(guide.current(s).id, 'frame');
  s.stock[I.plate] = 400;
  assert.ok(p.line(I.d1)); s.run(60);
  assert.ok(s.stock[I.d1] > 0);
  assert.equal(guide.current(s).id, 'lab');
  assert.ok(p.addLab());
  assert.equal(guide.current(s).id, 't-photonics');
  const before = s.list.length; s.stock[I.plate] = 0;
  assert.equal(p.line(I.circuit), null); assert.equal(s.list.length, before, 'failed plans roll back');
  assert.ok(guide.needs(I.colossus, I.carbon) && !guide.needs(I.frame, I.wire));
  assert.deepEqual(guide.chain(I.wire, 2).kids, [{ item: I.copper, n: 1, kids: [] }]);
});

test('following the guided opening on every Cradle delivers Logic cores', () => {
  for (let v = 0; v < VARIANTS; v++) {
    const s = new Sim(v);
    for (const [o, k] of [[I.iron, B.smelter], [I.copper, B.smelter], [I.carbon, B.burner]]) {
      const p = guide.suggestPair(s, o, k);
      const m = s.place(B.miner, p.x, p.y, p.d).b, b = s.place(k, p.px, p.py, p.d).b;
      s.rebuild(); assert.ok(m.powered && b.powered, 'opening suggestions are inside the grid');
      if (k === B.smelter) { const r = guide.homeRoute(s, b); belt(s, r.cells, r.end); }
    }
    s.run(10);
    assert.equal(guide.current(s).id, 'frame');
    for (const r of [RI.frame, RI.d1]) {
      for (let n = 0, h; n < 6 && (h = guide.lesson(s, r)); n++) {
        if (h.k !== undefined) assert.ok(s.place(h.k, h.x, h.y, h.d, h.r).ok);
        else { const [x, y] = h.cells[0], m = h.from; s.rotate(m, x >= m.x + m.s ? 0 : x < m.x ? 2 : y >= m.y + m.s ? 1 : 3); belt(s, h.cells, h.end); }
      }
      s.run(30);
    }
    assert.ok(s.stock[I.d1] > 0, `variant ${v}`);
    assert.equal(guide.current(s).id, 'lab');
  }
});
