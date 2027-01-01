import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../../games/asi-factory/js/sim.js';
import { R } from '../../games/asi-factory/js/tuning.js';
import { I, B, SHIPS, TECHS, T, RI, FLEET, GALAXY, KINDS, THRONE, DOCTRINES } from '../../games/asi-factory/js/data.js';
import * as G from '../../games/asi-factory/js/galaxy.js';
import { Auto } from '../../games/asi-factory/js/auto.js';
import { toSave } from '../../games/asi-factory/js/save.js';
import { validSave, MAX_CODE } from '../../games/asi-factory/js/record.js';
import * as guide from '../../games/asi-factory/js/guide.js';

const eve = () => { const s = new Sim(0); TECHS.forEach((t, i) => { if (t.tier < 4) s.finish(i); }); s.tick = 100; return s; };
const awake = (d = 0) => { const s = eve(); assert.ok(s.awaken(d)); return s; };
const give = (s, f) => f.forEach((n, i) => { s.stock[SHIPS[i]] = n; });
const hold = (s, n) => { for (let i = 1; i <= n; i++) s.capture(i); };
const settle = s => { for (let i = 0; i < 300 && s.fleets.length; i++) s.run(1); assert.equal(s.fleets.length, 0); };

test('the galaxy is one connected, symmetric graph', () => {
  GALAXY.forEach((g, i) => {
    assert.ok(KINDS[g.kind]);
    for (const j of g.links) assert.ok(GALAXY[j].links.includes(i), `${g.name} ↔ ${GALAXY[j].name}`);
    if (i) assert.ok(G.total(g.guard) > 0);
  });
  let mask = 1;
  for (let k = 0; k < 16; k++) GALAXY.forEach((_, i) => { if (i !== THRONE && G.reachable(mask, i)) mask |= 1 << i; });
  assert.equal(G.heldCount(mask), THRONE - 1);
  assert.ok(G.reachable(mask, THRONE));
});

test('each hull beats the one it counters at equal strength', () => {
  const mono = (k, p) => [0, 1, 2].map(i => (i === k ? p / FLEET[i].value : 0));
  for (let k = 0; k < 3; k++) {
    const prey = FLEET[k].beats;
    assert.ok(G.forecast(mono(k, 200), mono(prey, 200)).win);
    assert.ok(!G.forecast(mono(prey, 200), mono(k, 200)).win);
    assert.equal(G.mult(k, prey), R.counterMul); assert.equal(G.mult(prey, k), R.weakMul);
  }
  assert.equal(G.forecast([0, 0, 0], [5, 0, 0]).odds, 'none');
  const rec = G.recommend([400, 80, 10], [0, 0, 5]);
  assert.ok(G.forecast(rec, [0, 0, 5]).kept >= 0.6 && G.power(rec) < 1200);
  assert.deepEqual(G.recommend([3, 0, 0], [500, 0, 0]), [3, 0, 0]);
});

test('awakening needs Ascension, happens once and opens the war', () => {
  const s = new Sim(0);
  assert.equal(s.awaken(0), false);
  assert.match(s.canAttack(1), /Awaken/);
  const e = eve();
  assert.equal(e.unlocked(B.yard), false); assert.equal(e.techOpen(T.frigates), false);
  assert.equal(guide.current(e).id, 'awaken');
  assert.equal(e.awaken(7), false);
  assert.ok(e.awaken(1)); assert.equal(e.awaken(2), false);
  assert.equal(e.era, 3); assert.equal(e.doctrine, 1);
  assert.equal(e.stock[I.swarm], R.awakeGift.swarm + DOCTRINES[1].gift[0]);
  assert.ok(e.unlocked(B.yard) && e.techOpen(T.frigates) && e.oreOpen(I.star));
  assert.equal(awake(2).mods.kw, R.coreKw + DOCTRINES[2].kw);
});

test('the forecast matches the live battle and survivors come home', () => {
  const s = awake();
  assert.match(s.launch(7, [10, 0, 0]).why, /neighbouring/);
  assert.match(s.launch(1, [0, 0, 0]).why, /No ships/);
  const f = G.recommend(s.reserve, s.garrison[1], s.mods.might, s.mods.guard), want = G.forecast(f, s.garrison[1], s.mods.might, s.mods.guard);
  assert.ok(want.win, 'the starting wing can take the first system');
  const { f: fl } = s.launch(1, f);
  assert.match(s.launch(1, [1, 0, 0]).why, /already/);
  s.run(R.travelSec - 0.1); assert.equal(fl.state, 'go');
  s.run(0.2); assert.equal(fl.state, 'fight');
  settle(s);
  assert.ok(G.owned(s.mask, 1));
  assert.equal(s.stock[I.swarm], R.awakeGift.swarm - f[0] + want.left[0]);
  assert.ok(Math.abs(s.mods.all - R.recursiveMul * 1.3 * 1.1) < 1e-9, 'forge world boon applies');
});

test('the forecast holds against a wounded garrison that is healing', () => {
  const s = awake();
  give(s, [60, 0, 0]);
  s.garrison[2] = G.side([14, 0, 0]);
  let n = 1; while (!G.forecast([n, 0, 0], s.garrison[2], s.mods.might, s.mods.guard).win) n++;
  const want = G.forecast([n, 0, 0], s.garrison[2], s.mods.might, s.mods.guard);
  s.launch(2, [n, 0, 0]); settle(s);
  assert.ok(G.owned(s.mask, 2), 'the smallest winning fleet still wins');
  assert.equal(s.stock[I.swarm], 60 - n + want.left[0]);
});

test('defeat wounds the garrison, which heals; recall returns ships', () => {
  const s = awake();
  s.launch(2, [10, 0, 0]); settle(s);
  assert.ok(s.events.some(e => e.type === 'defeat'));
  const hurt = G.hull(s.garrison[2]), full = G.hull(G.side(GALAXY[2].guard));
  assert.ok(hurt < full);
  s.run(10); assert.ok(G.hull(s.garrison[2]) > hurt);
  const { f } = s.launch(2, [999, 0, 0]);
  assert.equal(s.stock[I.swarm], 0, 'launch is clamped to the reserve');
  s.run(1); assert.ok(s.recall(f.id)); assert.equal(s.recall(f.id), false);
  settle(s); assert.equal(s.stock[I.swarm], R.awakeGift.swarm - 10);
});

test('shipyards launch hulls; the lance strikes on cooldown', () => {
  const s = awake();
  const y = s.place(B.yard, 26, 36, 0, RI.swarm).b;
  y.inv[I.frame] = 2; y.inv[I.circuit] = 2;
  s.run(8);
  assert.equal(s.stock[I.swarm], R.awakeGift.swarm + 4);
  s.finish(T.lance); give(s, [0, 0, 0]); hold(s, 6); give(s, [0, 40, 0]);
  assert.equal(s.lance(7), false, 'needs a battle');
  s.launch(7, [0, 40, 0]); s.run(R.travelSec + 0.5);
  const h = G.hull(s.garrison[7]);
  assert.ok(s.lance(7)); assert.ok(G.hull(s.garrison[7]) < h);
  assert.equal(s.lance(7), false);
  s.tick = s.lanceAt - 1; assert.equal(s.lanceReady, false);
  s.tick++; assert.equal(s.lanceReady, true);
});

test('raids warn first, then are repelled or suppress a system for a while', () => {
  const s = awake(); hold(s, 4); give(s, [0, 0, 0]);
  s.reprisalAt = 0; s.run(1);
  const at = s.reprisal.at;
  assert.equal(s.reprisal.state, 'warn');
  s.run(R.reprisalWarnSec - 1.5); assert.equal(s.reprisal.state, 'warn');
  s.run(3);
  assert.equal(s.suppressed, at); assert.ok(G.owned(s.mask, at), 'systems are never lost');
  s.run(R.suppressSec + 1); assert.equal(s.suppressed, -1);
  give(s, [500, 100, 10]); s.reprisalAt = 0;
  s.run(R.reprisalWarnSec + 20);
  assert.ok(s.events.some(e => e.type === 'repelled'));
});

test('the Throne is sealed until researched, and taking it wins', () => {
  const s = awake(); hold(s, 14); give(s, [2000, 500, 100]);
  assert.match(s.canAttack(THRONE), /Throne cipher/);
  s.finish(T.frigates); s.finish(T.colossi); s.finish(T.throne);
  assert.equal(guide.current(s).id, 'throne');
  s.launch(THRONE, s.reserve); settle(s);
  assert.ok(s.won); assert.equal(s.era, 4); assert.equal(guide.current(s), null);
  assert.equal(s.events.filter(e => e.type === 'victory').length, 1);
});

// One full run by default; FULL=1 plays every variant and doctrine.
const runs = process.env.FULL ? [[0, 0], [1, 1], [2, 2], [3, 0]] : [[0, 0]];
for (const [v, d] of runs) test(`autopilot reaches dominion on Cradle ${v} with ${DOCTRINES[d].id}`, () => {
  const s = new Sim(v), a = new Auto(s, { doctrine: d });
  s.quiet = true;
  for (let i = 0; i < 2400 && !s.won; i++) {
    a.act(); s.run(1);
    if (i % 120 === 0) assert.ok(validSave(toSave(s)), `checkpoint valid at ${i}s`);
  }
  assert.ok(s.won, `stalled at ${guide.current(s)?.id}: ${a.lastWhy}`);
  const mins = s.sec / 60;
  assert.ok(mins > 8 && mins < 35, `took ${mins.toFixed(1)} min`);
  const save = toSave(s);
  assert.ok(validSave(save) && save.map.length < MAX_CODE * 0.7, `save uses ${save.map.length}`);
  console.log(`awakened ${(s.awokeAt / R.tickHz / 60).toFixed(1)} min, dominion ${mins.toFixed(1)} min, ${s.list.length} buildings`);
});
