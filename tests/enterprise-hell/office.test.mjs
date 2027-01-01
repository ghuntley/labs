import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../games/enterprise-hell/js/office.js';
import { O, OP, EV } from '../../games/enterprise-hell/js/office.js';
import { enterpriseHell } from '../../services/realtime/enterprise-hell.mjs';
import { registry, exact, integer } from '../../services/realtime/registry.mjs';
import { LIMITS, blank, validRecord, bank, checkRun, describe } from '../../games/enterprise-hell/js/records.js';
import { World } from '../../games/enterprise-hell/js/sim.js';
import { LocalOffice, INCIDENTS } from '../../games/enterprise-hell/js/crew.js';
import { EMOTES, DEPTS } from '../../games/enterprise-hell/js/content.js';
import { W, FLOORS } from '../../games/enterprise-hell/js/building.js';

const base = { x: 500, f: 2, a: 0, d: 0, r: 1, l: 0, s: 0, o: [] };
function room(n = 2) {
  const w = F.initial(1); let now = 1e6; const seq = {}, st = {};
  F.presence(w, Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true })), now);
  const put = (id, o = {}, op) => { st[id] = { ...base, ...st[id], ...o, o: op ? [[(seq[id] = (seq[id] ?? 0) + 1), ...op]] : [] }; assert.ok(F.validState(st[id])); F.reduce(w, st[id], null, { seatId: id, now }); };
  return { w, put, adv: ms => { now += ms; F.tick(w, now); }, row: id => w.rows.find(r => r.id === id), last: () => w.log.at(-1) };
}

test('wire limits match the game content', () => {
  assert.equal(O.width, W); assert.equal(O.floors, FLOORS); assert.equal(O.depts, DEPTS.length); assert.equal(O.emotes, EMOTES.length); assert.equal(O.incKinds, INCIDENTS.length);
  for (const [f] of F.INC_SPOTS) assert.ok(f < FLOORS - 1, 'incidents never hide behind the badge gate');
});

test('state validation is closed, bounded and fits in 256 bytes', () => {
  const max = { x: 2000, f: 6, a: 15, d: 4, r: 5, l: 63, s: O.maxScore, o: [1, 2, 3, 4].map(i => [999999990 + i, OP.give, 999999999]) };
  assert.ok(F.validState(max)); assert.ok(Buffer.byteLength(JSON.stringify(max)) <= 256);
  for (const bad of [null, [], 'x', {}, { ...base, extra: 1 }, { ...base, o: {} }, { ...base, o: [[1, 99, 0]] }, { ...base, o: [[2, 1, 0], [1, 1, 0]] }, { ...base, o: [[1, OP.ask, 5]] }, { ...base, o: [[1, OP.emote, 8]] }, { ...base, o: Array(5).fill(0).map((_, i) => [i + 1, 1, 0]) }]) assert.equal(F.validState(bad), false);
  for (const k of Object.keys(base)) { if (k === 'o') continue; for (const v of [-1, 1.5, '1', null, max[k] + 1]) assert.equal(F.validState({ ...base, [k]: v }), false, k); }
});

test('data requests: owners answer remotely, others must come close, once', () => {
  const R = room(3); R.put(1, { d: 0 }); R.put(2, { d: 1, f: 5 }); R.put(3, { d: 2, f: 4 });
  R.put(1, {}, [OP.ask, 1]); assert.equal(R.row(1).ask, 1);
  R.put(3, {}, [OP.give, 1]); assert.equal(R.row(1).ask, 1, 'too far');
  R.put(1, {}, [OP.give, 1]); assert.equal(R.row(1).ask, 1, 'not yourself');
  R.put(2, {}, [OP.give, 1]); assert.equal(R.row(1).ask, -1); assert.deepEqual(R.last().slice(1), [EV.give, 2, 1, 1]);
  const n = R.w.seq; F.reduce(R.w, { ...base, d: 1, f: 5, o: [[1, OP.give, 1]] }, null, { seatId: 2, now: 1e6 }); assert.equal(R.w.seq, n, 'replayed ops are ignored');
  R.adv(5000); R.put(1, {}, [OP.ask, 4]); R.put(3, { f: 2, x: 600 }, [OP.give, 1]); assert.equal(R.row(3).g, 1);
  R.adv(5000); R.put(1, {}, [OP.ask, 4]); R.adv(O.askLifeMs + 1); assert.equal(R.row(1).ask, -1);
});

test('coffee and kudos have cooldowns; the shared goal ends in a party', () => {
  const R = room(2); R.put(1); R.put(2, { x: 600 });
  R.put(1, {}, [OP.coffee, 2]); R.put(1, {}, [OP.coffee, 2]); R.put(1, {}, [OP.kudos, 2]); R.put(1, {}, [OP.kudos, 2]);
  assert.equal(R.w.log.filter(e => e[1] === EV.coffee).length, 1); assert.equal(R.row(2).k, 1);
  for (let i = 0; i < 10; i++) { R.adv(O.shipCdMs); R.put(1, {}, [OP.ship, 3]); }
  assert.equal(R.w.parties, 1); assert.ok(R.w.party > 0); R.adv(O.partyMs); assert.equal(R.w.party, 0);
});

test('incidents spawn, need presence, and resolve or expire', () => {
  const R = room(2); R.put(1); R.put(2); R.adv(O.incFirstMs); const inc = R.w.inc; assert.ok(inc);
  const [f, x] = F.INC_SPOTS[inc.spot];
  R.put(1, { f: (f + 1) % 6, x }, [OP.help, inc.n]); assert.equal(inc.hp, 0);
  for (let i = 0; R.w.inc && i < 40; i++) { R.adv(O.helpCdMs); R.put(1 + (i % 2), { f, x }, [OP.help, inc.n]); }
  assert.ok(R.w.log.some(e => e[1] === EV.incDone)); assert.ok(R.row(1).c > 0 && R.row(2).c > 0);
  R.adv(O.incEveryMs); assert.ok(R.w.inc); R.adv(O.incLifeMs); assert.equal(R.w.inc, null); assert.equal(R.last()[1], EV.incFail);
});

test('shared state stays small under churn and scores are capped', () => {
  const R = room(O.seats); for (let i = 1; i <= O.seats; i++) R.put(i, { s: O.maxScore });
  assert.ok(R.row(1).s <= O.scoreSlack);
  for (let k = 0; k < 300; k++) { R.adv(1500); for (let i = 1; i <= O.seats; i++) R.put(i, {}, [[OP.ask, OP.give, OP.emote, OP.ship, OP.kudos][k % 5], [k % 5, (i % 6) + 1, k % 8, 3, (i % 6) + 1][k % 5]]); }
  assert.ok(JSON.stringify(R.w).length < 6000);
  F.presence(R.w, [{ seatId: 1, online: true }], 2e6); assert.equal(R.w.rows.length, 1);
});

test('registry, board and save contract agree with the client', () => {
  const g = registry.get('enterprise-hell'); assert.ok(g.liveModes['office-v1']);
  const rules = enterpriseHell(exact, integer), w = new World({ seed: 1 }); w.s.score = 1234; w.finish('won');
  const rec = bank(blank(), w.s); assert.equal(rec.wins, 1); assert.equal(rec.crowns, 1); assert.match(describe(rec), /1,234|Best/);
  assert.equal(bank(blank(), w.s, false).best, 0);
  for (const ok of [rules.slots.auto[1], validRecord]) {
    assert.ok(ok(rec)); assert.ok(ok({ ...LIMITS }));
    for (const k in LIMITS) for (const v of [-1, 0.5, '1', LIMITS[k] + 1]) assert.equal(ok({ ...rec, [k]: v }), false);
    for (const bad of [null, [], {}, { ...rec, name: 'x' }]) assert.equal(ok(bad), false);
  }
  assert.ok(g.boards['career-v1']({ score: 10, stats: {} })); assert.ok(!g.boards['career-v1']({ score: -1, stats: {} })); assert.ok(!g.boards['career-v1']({ score: 1, stats: { a: 1 } }));
  assert.equal(rules.liveModes['office-v1'].shared.reduce(null, base, null, { seatId: 1, now: 0 }), null, 'faults are contained');
  const s = new World({ seed: 2 }).save(); assert.ok(checkRun(s)); assert.equal(checkRun({ ...s, dept: 9 }), null); assert.equal(checkRun(''), null);
});

test('offline coworkers answer requests and can be helped', () => {
  const w = new World({ seed: 8, dept: 0, start: 1 }); w.s.plan = []; w.s.cal = []; w.noAmbush = true;
  const off = new LocalOffice(w, 4), n = w.s.tasks[0].needs[0]; w.learn(n);
  assert.ok(w.ext.canAsk(n.lead)); w.ext.ask(n.lead); assert.equal(w.ext.credit, 0);
  for (let i = 0; i < 60 * 60 && !n.got; i++) { w.step(1 / 60); off.step(1 / 60); }
  assert.ok(n.got); assert.equal(n.how, 'peer');
  const b = off.bots[0]; off.ref.rows.forEach(r => (r.ask = -1)); off.bop(b, OP.ask, 0); off.sync();
  assert.ok(off.crew.give(b.id)); off.step(0.2); assert.equal(w.s.stats.assists, 1); assert.equal(w.ext.credit, 1);
  assert.ok(F.validState(off.crew.encode()));
});
