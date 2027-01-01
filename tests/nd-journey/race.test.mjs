import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../games/nd-journey/js/circle.js';
import { Race, raceLevel, pieSpot } from '../../games/nd-journey/js/race.js';
import { Bot } from '../../games/nd-journey/js/bot.js';
import { blank, validRecord, addLeg, addEndless, addRace, unlocked, totalStars, NLEGS, LIMITS } from '../../games/nd-journey/js/records.js';
import { LEGS } from '../../games/nd-journey/js/campaign.js';
import { registry } from '../../services/realtime/registry.mjs';

const { C } = R;
const st = (w, o = {}) => ({ r: w.round, p: Array(w.n).fill(0), f: 0, s: 0, g: 0, k: 0, c: 0, d: 0, m: 0, o: 0, b: 0, ...o });
const duo = () => { const w = R.createCircle(7, 1000); R.join(w, 1, 1000); R.join(w, 2, 1000); R.apply(w, 1, st(w), 1000); R.apply(w, 2, st(w), 1000); return w; };

test('wire states are closed, bounded and fit in 256 bytes', () => {
  const w = R.createCircle(1, 0), ok = st(w);
  assert.ok(R.validState(ok));
  const max = { r: 1e9, p: Array(16).fill(-4000), f: 63, s: 255, g: 1000, k: 1e6, c: 1, d: 1, m: 1e6, o: 1e9, b: C.bonusCap };
  assert.ok(R.validState(max)); assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256, String(Buffer.byteLength(JSON.stringify(max))));
  for (const k of Object.keys(ok)) {
    const { [k]: _, ...rest } = ok; assert.equal(R.validState(rest), false);
    for (const bad of [null, '1', -1, 1.5, 1e12]) assert.equal(R.validState({ ...ok, [k]: bad }), false, k);
  }
  for (const bad of [null, [], { ...ok, x: 1 }, { ...ok, p: [1, 2, 3] }, { ...ok, p: Array(17).fill(0) }, { ...ok, p: [0, 0, 0, 9999] }]) assert.equal(R.validState(bad), false);
  assert.equal(R.validState({ ...ok, k: 1 }, { ...ok, k: 2 }), false);
});

test('arrivals are placed in order, the first starts the hurry clock, and the next round is deeper', () => {
  const w = duo();
  R.apply(w, 1, st(w, { d: 1 }), 2000); assert.equal(w.first, 0, 'impossibly fast finish ignored');
  R.apply(w, 2, st(w, { d: 1, b: 50 }), 21000); assert.equal(w.first, 2); assert.equal(w.ends, 21000 + C.hurryMs);
  R.apply(w, 1, st(w, { g: 500 }), 22000);
  assert.ok(R.advance(w, 21000 + C.hurryMs)); assert.equal(w.phase, 'tally');
  assert.equal(w.players[1].pts, C.places[0] + 50); assert.equal(w.players[0].pts, C.dnf / 2); assert.equal(w.players[1].wins, 1);
  const t = w.ends; R.advance(w, t);
  assert.equal(w.n, 5); assert.equal(w.round, 2); assert.equal(w.t0, t + C.leadMs); assert.equal(w.players[1].place, 0); assert.equal(w.players[1].total, C.places[0] + 50);
  assert.equal(R.apply(w, 1, st(w, { g: 10 }), t + 100), false, 'frozen before the start');
});

test('one pie per round; rips heat the room into a hotbox; sharing pays the owner', () => {
  const w = duo();
  R.apply(w, 2, st(w, { c: 1 }), 9000); R.apply(w, 1, st(w, { c: 1 }), 9100); assert.equal(w.pie, 2);
  let k = 0, t = 10000;
  R.apply(w, 1, st(w, { k: ++k }), t); const h1 = w.heat; assert.ok(h1 > 0);
  R.apply(w, 1, st(w, { k: ++k }), t + 10); assert.equal(w.heat, h1, 'rate limited');
  while (!w.hot && k < 50) R.apply(w, 1, st(w, { k: ++k }), t += 1000);
  assert.equal(w.hots, 1); R.advance(w, t + C.hotMs); assert.equal(w.hot, 0);
  for (let m = 1; m < 20; m++) R.apply(w, 1, st(w, { k, m, o: 2 }), t += 2000);
  assert.equal(w.players[1].sh, C.shareCap);
  R.apply(w, 2, st(w, { m: 1, o: 2 }), t); assert.equal(w.players[0].sh, 0);
});

test('only a lone founder may hand over a course', () => {
  const w = R.createCircle(1, 0); R.join(w, 1, 0);
  const hello = { ...st(w), r: 0, p: [555, 2000, 3] };
  assert.ok(R.validState(hello)); assert.ok(R.apply(w, 1, hello, 5000));
  assert.equal(w.course, R.seedFor(555, 3)); assert.equal(w.n, R.dimsFor(3)); assert.equal(w.t0, 3000);
  assert.equal(R.apply(w, 1, { ...hello, p: [9, 0, 0] }, 5001), false);
  const v = duo(); assert.equal(R.apply(v, 1, hello, 1500), false);
});

test('race courses keep the pie reachable and off the racing line', () => {
  for (const n of C.ladder) { const L = raceLevel(n, 31 * n), v = L.nav.nearest(pieSpot(L)); assert.ok(v >= 0 && L.nav.field.dist[v] < Infinity); assert.ok(!L.path.includes(v)); }
});

test('an offline race runs rounds against rivals', () => {
  let now = 1e6; const rounds = [];
  const race = new Race({ seed: 3, now, hooks: { onRound: r => rounds.push(r.w.n) } });
  assert.equal(race.bots.length, 3);
  let pilot = new Bot(race.run, race.me, { perfect: true, delay: 0 }), cur = race.run; const seen = new Set();
  for (let i = 0; i < 60 * 75; i++) {
    now += 1000 / 60; if (race.run !== cur) { cur = race.run; pilot = new Bot(cur, race.me, { perfect: true, delay: 0 }); }
    pilot.update(1 / 60); race.step(1 / 60, now); race.run.events.length = 0;
    for (const e of race.events.splice(0)) seen.add(e.type);
    if (i % 100 === 0) assert.ok(R.validState(race.state()));
  }
  assert.deepEqual(rounds.slice(0, 3), [4, 5, 6]);
  for (const t of ['placed', 'tally']) assert.ok(seen.has(t), t);
  assert.ok(race.entry().total > 0);
});

test('going live: adopt alone, yield to company, carry on after a drop', () => {
  let now = 5e6;
  const race = new Race({ seed: 11, now }); const mine = race.run;
  const hub = R.createCircle(999, now); R.join(hub, 4, now);
  const view = () => structuredClone(R.publish(hub));
  const hello = race.attach(view(), 4, now); assert.ok(hello && !race.canSend);
  race.update(view(), [], now); assert.ok(!race.live);
  R.apply(hub, 4, hello, now); race.update(view(), [{ seatId: 4, name: 'me', online: true }], now);
  assert.ok(race.live && race.canSend); assert.equal(race.run, mine, 'no restart'); assert.equal(race.bots.length, 3);
  R.join(hub, 5, now);
  const other = { seatId: 5, name: 'Pal', online: true, state: st(hub, { p: race.me.p.map(v => Math.round(v * 10)) }) };
  race.update(view(), [other], now);
  assert.equal(race.bots.length, 0); assert.equal(race.peers.size, 1); assert.equal(race.table().length, 2);
  other.state = { ...other.state, k: 1 }; race.update(view(), [other], now += 100);
  assert.equal(race.run.clouds.at(-1).owner, 5);
  for (let i = 0; i < 30; i++) race.step(1 / 60, now += 16);
  assert.ok(race.me.lift > 0, 'contact high from a live rival');
  race.detach(now); assert.ok(!race.live); assert.equal(race.run, mine); assert.equal(race.peers.size, 0);
  race.step(1 / 60, now += 16); assert.equal(race.w.course, hub.course);
  // a latecomer to a busy room switches course
  const late = new Race({ seed: 12, now }); R.join(hub, 6, now);
  assert.equal(late.attach(view(), 6, now), null); assert.equal(late.level.spec.seed, hub.course);
});

test('records validate identically on the hub and only ever improve', () => {
  const rules = registry.get('nd-journey'), hubOk = rules.slots.auto[1];
  assert.equal(NLEGS, LEGS.length);
  let d = addLeg(blank(), 0, { stars: 2, time: 31.26, score: 2500, rips: 3, donuts: 1 });
  d = addLeg(d, 0, { stars: 1, time: 80, score: 1200 });
  assert.deepEqual([d.stars[0], d.times[0], d.scores[0], unlocked(d), totalStars(d)], [2, 313, 2500, 1, 2]);
  d = addRace(addEndless(d, { score: 9e9, deep: 40, rips: 2 }), { won: true });
  assert.equal(d.endless, LIMITS.endless); assert.equal(d.deep, 16);
  for (const ok of [validRecord, hubOk]) {
    assert.ok(ok(blank()) && ok(d));
    for (const bad of [null, [], {}, { ...d, x: 1 }, { ...d, stars: [1] }, { ...d, stars: Array(NLEGS).fill(4) }, { ...d, deep: 17 }, { ...d, rips: -1 }, { ...d, wins: 0.5 }]) assert.equal(ok(bad), false);
  }
  const board = rules.boards['drift-v1'];
  assert.ok(board({ score: 5000, stats: {} })); assert.ok(!board({ score: -1, stats: {} }) && !board({ score: 5, stats: { a: 1 } }) && !board({ score: 3e6, stats: {} }));
  const mode = rules.liveModes['circle-v1'];
  assert.ok(mode.validateEvent({ n: 1, e: 0 })); assert.ok(!mode.validateEvent({ n: 1, e: 0 }, { n: 1, e: 0 }) && !mode.validateEvent({ n: 2, e: 6 }));
});
