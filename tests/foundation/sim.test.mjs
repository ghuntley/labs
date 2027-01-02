import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../games/foundation/core/sim.js';
import { SECTORS, BY_ID, N_SECTORS as N, EDGES } from '../../games/foundation/core/galaxy.js';
import { pack, unpack } from '../../games/foundation/core/codec.js';
import { projector, family } from '../../games/foundation/core/project.js';
import * as C from '../../games/foundation/core/convocation.js';
import { T } from '../../games/foundation/core/tuning.js';
import { Oracle } from '../../games/foundation/js/oracle.js';

const run = (s, y) => { while (s.year < y) S.step(s); return s; };
const project = (s, o) => { const p = projector(s, { runs: 8, ...o }); p.work(1e9); return p; };

test('the Galaxy is one connected graph', () => {
  assert.equal(SECTORS.length, N);
  const seen = new Set([0]), q = [0];
  while (q.length) for (const j of SECTORS[q.pop()].nb) if (!seen.has(j)) { seen.add(j); q.push(j); }
  assert.equal(seen.size, N); assert.ok(EDGES.length > N);
});

test('history is deterministic and runs on by itself past the book', () => {
  const a = run(S.create(3), 400), b = run(S.create(3), 400);
  assert.deepEqual(pack(a), pack(b));
  assert.notDeepEqual(pack(a).own, pack(run(S.create(4), 400)).own);
  assert.ok(a.f[S.FOUND].n > 10); assert.ok(a.f[S.EMPIRE].n < 60); assert.ok(a.sack > 0);
  assert.ok(a.results.length >= 5);
  run(a, 3000);
  assert.ok(a.second > 600 && a.second < 2000, String(a.second));
  assert.equal(a.f.reduce((n, f) => n + f.n, 0), N);
  for (const k in a.g) assert.ok(a.g[k] >= 0 && a.g[k] <= 100);
  for (let i = 0; i < N; i++) for (const k of ['tech', 'dev', 'unrest', 'infl']) assert.ok(Number.isFinite(a[k][i]));
});

test('the chronicle eras hold the right realms', () => {
  const own = (y, id) => S.atYear(y).own[BY_ID[id]];
  assert.equal(own(0, 'anacreon'), 0); assert.equal(own(49, 'anacreon'), 2); assert.equal(own(80, 'anacreon'), 2);
  assert.equal(own(135, 'askone'), 6); assert.equal(own(159, 'korell'), 7);
});

test('interventions change the Galaxy and concord strengthens them', () => {
  const s = S.atYear(200), i = S.frontier(s), before = s.infl[i];
  const r = S.act(s, S.ACT_INDEX.enlighten, i, 1);
  assert.ok(r && !r.concord && s.infl[i] > before);
  assert.ok(S.act(s, S.ACT_INDEX.trade, i, 2).concord);
  assert.ok(S.canAct(s, S.ACT_INDEX.subvert, 1)); assert.ok(S.canAct(s, 0, 999)); assert.equal(S.act(s, 9, 0), null);
  assert.ok(S.canAct(S.create(1), 0, 0), 'no reach to Trantor before the first crisis');
});

test('concord lasts exactly its window', () => {
  for (const [gap, want] of [[T.concordWindowYears, true], [T.concordWindowYears + 1, false]]) {
    const s = S.atYear(200); S.act(s, 2, 1, 1); run(s, 200 + gap);
    assert.equal(S.act(s, 2, 1, 2).concord, want);
  }
});

test('doctrines suit their centuries', () => {
  assert.ok(S.fitness(2, 80) > S.fitness(3, 80)); assert.ok(S.fitness(3, 250) > S.fitness(2, 250)); assert.ok(S.fitness(1, 600) > S.fitness(3, 600));
  const a = S.atYear(200), b = S.clone(a); S.setDoctrine(a, 3); S.setDoctrine(b, 2); run(a, 300); run(b, 300);
  assert.ok(a.g.trade > b.g.trade && b.g.chaos > a.g.chaos);
});

test('crises wait for a choice and then resolve', () => {
  const s = run(S.create(2, { manual: true }), 50);
  assert.equal(s.pending, 0);
  for (let o = 0; o < 3; o++) { const p = S.crisisOdds(s, 0, o); assert.ok(p > 0 && p < 1); }
  const r = S.resolveCrisis(s, 0, false); assert.equal(r.ok, false); assert.ok(s.g.chaos > 5);
  run(s, 80 + s.waitYears + 1); assert.equal(s.crisis, 2);
});

test('packed Galaxies round-trip and keep running', () => {
  const s = S.atYear(320), o = JSON.parse(JSON.stringify(pack(s, true))), u = unpack(o);
  assert.ok(JSON.stringify(o).length < 9000);
  assert.deepEqual([...u.own], [...s.own]); assert.equal(u.year, 320); assert.equal(u.f[1].n, s.f[1].n); assert.ok(u.hist.length > 10);
  run(u, 500); assert.equal(u.year, 500);
});

test('projections bound the future and answer what-ifs', () => {
  const s = S.atYear(150), p = project(s, { runs: 12 });
  assert.equal(p.done, 12); assert.equal(s.year, 150);
  const B = p.out.bands.found;
  for (let k = 0; k < p.n; k++) assert.ok(B.lo[k] <= B.mid[k] && B.mid[k] <= B.hi[k]);
  assert.ok(p.out.early <= p.out.median && p.out.median <= p.out.late);
  assert.ok(Math.abs(Object.values(p.out.fam).reduce((a, b) => a + b) - 1) < 1e-9);
  assert.equal(family(1000), 'plan');
  const good = project(s, { runs: 12, whatIf: { doctrine: 3 } }), bad = project(s, { runs: 12, whatIf: { doctrine: 2 } });
  assert.ok(good.out.bands.found.mean[5] > bad.out.bands.found.mean[5]);
  const late = project(S.atYear(1300), { runs: 2 }); assert.ok(late.y1 >= 1800);
  const c = run(S.create(1, { manual: true }), 50);
  assert.ok(project(c, { runs: 2, whatIf: { crisis: 1 } }).paths[0].crises[0].o === 1);
  assert.ok(project(s, { runs: 2, whatIf: { plan: { ci: 3, o: 2 } } }).paths[0].crises[3].o === 2);
});

test('the oracle works incrementally without a worker', () => {
  const O = new Oracle({ runs: 3, sync: true }), s = S.atYear(100);
  O.project(s); O.update(5); O.finish(); assert.ok(O.base.final);
  O.compare({ doctrine: 3 }); O.finish(); assert.ok(O.alt.final);
  assert.ok(!O.stale(s)); assert.ok(O.stale(run(S.clone(s), 100 + T.projRefreshYears)));
  O.clear(); assert.equal(O.base, null);
});

test('the clock keeps the same pace at any frame rate', () => {
  for (const hz of [30, 60, 144]) {
    const c = C.createConv(1); C.addSeat(c, 1); c.speed = 3;
    for (let i = 0; i < hz * 2; i++) C.advance(c, 1 / hz);
    assert.ok(Math.abs(c.sim.year - 2 * T.yearsPerSec[3]) <= 1, `${hz}: ${c.sim.year}`);
  }
});

test('a Convocation spends Insight, votes, forecasts and ends', () => {
  const c = C.createConv(4, { sim: S.atYear(45) }), p = C.addSeat(c, 1); C.addSeat(c, 100, true, 'AI');
  assert.equal(C.command(c, 1, [C.OP.ACT, 0, 2]), ''); assert.equal(p.ins, T.insightStart - 20);
  const m = C.remember(c); C.command(c, 1, [C.OP.ACT, 1, 2]); C.restore(c, m); assert.equal(c.seats[0].ins, 40);
  assert.ok(C.command(c, 1, [C.OP.ACT, 4, 1])); assert.ok(C.command(c, 1, [99, 0, 0])); assert.ok(C.command(c, 7, [C.OP.ACT, 0, 2]));
  while (c.sim.pending < 0) C.tickYear(c);
  assert.ok(C.pace(c) < T.yearsPerSec[2], 'time slows in a crisis');
  assert.equal(C.command(c, 1, [C.OP.VOTE, 0, 0]), ''); assert.equal(c.sim.pending, -1);
  assert.equal(C.command(c, 1, [C.OP.FORECAST, 1, 0]), ''); assert.ok(C.command(c, 1, [C.OP.FORECAST, 1, 0]));
  for (let i = 0; i < 200; i++) { C.tickYear(c); if (c.sim.pending >= 0) C.command(c, 1, [C.OP.VOTE, c.sim.pending, 0]); }
  assert.equal(c.seats[0].fc, null);
  for (let i = 0; i < 130; i++) c.sim.own[i] = 1;
  C.tickYear(c); assert.equal(c.over, 1); assert.ok(C.seatScore(c, c.seats[0]) > 0);
  C.carryOn(c); C.tickYear(c); assert.equal(c.over, 0);
  C.nextAge(c); assert.equal(c.round, 2); assert.equal(c.sim.year, 0); assert.equal(c.seats.length, 2);
});
