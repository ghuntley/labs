import test from 'node:test';
import assert from 'node:assert/strict';
import * as FR from '../../games/trench-dawn/js/front.js';
import { Link, Outbox, statusOf } from '../../games/trench-dawn/js/link.js';
import { Watch } from '../../games/trench-dawn/js/sim.js';
import { T } from '../../games/trench-dawn/js/tuning.js';
import { blank, validRecord, LIMITS } from '../../games/trench-dawn/js/records.js';
import { trenchDawn } from '../../services/realtime/trench-dawn.mjs';
import { quiet, run, perform, raider, DT } from './helpers.mjs';

const { F, K, STATUS } = FR;
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const rules = trenchDawn(exact, integer);
const st = (o = {}) => ({ g: 1, c: 0, m: 50, s: 0, n: 0, q: [], ...o });

// A stand-in hub that follows the same contract as services/realtime/rooms.mjs.
function hub(seed = 1) {
  const mode = rules.liveModes['line-v1'];
  const h = { now: 1e6, w: mode.shared.initial(seed), seats: new Map() };
  const presence = () => mode.shared.presence(h.w, [...h.seats.keys()].map(seatId => ({ seatId, online: true })), h.now);
  h.join = id => { h.seats.set(id, null); presence(); };
  h.leave = id => { h.seats.delete(id); presence(); };
  h.send = (id, s) => { const prev = h.seats.get(id); assert.ok(mode.validate(s, prev)); h.w = mode.shared.reduce(h.w, s, prev, { seatId: id, now: h.now }); h.seats.set(id, s); };
  h.tick = ms => { h.now += ms; return mode.shared.tick(h.w, h.now); };
  h.view = () => JSON.parse(JSON.stringify(h.w));
  return h;
}
function pair(make = s => quiet({ seed: s })) {
  const h = hub(1), posts = [1, 2].map(id => { h.join(id); return { id, w: make(id) }; });
  for (const p of posts) { p.l = new Link(p.w, { gen: 1 }); p.l.attach(h.view(), p.id); p.l.live.now = () => h.now; }
  const sync = () => { for (const p of posts) { p.l.step(DT); h.send(p.id, p.l.liveState()); } for (const p of posts) p.l.update(h.view()); };
  sync(); sync();
  return { h, a: posts[0], b: posts[1], sync };
}

test('state from clients is checked strictly', () => {
  assert.ok(FR.validState(st()));
  for (const bad of [null, [], st({ x: 1 }), st({ c: 241 }), st({ m: -1 }), st({ s: 6 }), st({ g: 1.5 }), st({ q: [[0, 0, 0]] }),
    st({ n: 9, q: Array(5).fill([0, 0, 0]) }), st({ n: 1, q: [[99, 0, 0]] }), st({ n: 1, q: [[0, 0]] }), st({ n: 1, q: [['0', 0, 0]] }), st({ n: 1, q: [[0, 0, 1e7]] })])
    assert.equal(FR.validState(bad), false, JSON.stringify(bad));
  assert.equal(FR.validState(st({ n: 1 }), st({ n: 2 })), false);
  const big = st({ g: 1e6, c: 240, m: 100, s: 5, n: 1e7, q: Array(F.maxBatch).fill([13, 1e9, 1e6]) });
  assert.ok(JSON.stringify(big).length <= 256, 'fits the hub’s state limit');
});

test('signals apply once, reach only neighbours and are rate limited', () => {
  const h = hub(); for (const id of [1, 2, 3]) { h.join(id); h.send(id, st()); }
  const o = new Outbox();
  const send = () => h.send(1, st({ n: o.n, q: o.q.slice() }));
  o.push('giveRounds', 2); send(); send();
  assert.equal(h.w.log.length, 1);
  o.push('giveRounds', 2); send();
  assert.equal(h.w.log.length, 1, 'too soon');
  o.push('word', 3); o.push('word', 1); send();
  assert.equal(h.w.log.length, 1, 'not a neighbour');
  h.tick(F.gap.giveRounds); o.push('giveRounds', 2); send();
  assert.equal(h.w.log.length, 2);
  for (let i = 0; i < 40; i++) { h.tick(500); o.push('shot'); send(); }
  assert.equal(h.w.log.length, F.log);
  h.leave(1);
  assert.deepEqual(Object.keys(h.w.cool), []);
});

test('the shared front waits for company, then sends gas downwind and a joint raid', () => {
  const h = hub(1); h.join(1); h.send(1, st());
  h.tick(F.gasFirstMs * 3); assert.equal(h.w.gas, null);
  h.join(2); h.send(2, st());
  assert.ok(h.tick(25000));
  assert.deepEqual(h.w.gas.order, [1, 2]);
  const r = h.w.raid; assert.deepEqual([r.a, r.b, r.st], [1, 2, 0]);
  h.send(1, st({ n: 2, q: [[K.gaswarn, 0, 0], [K.held, 0, r.id]] }));
  assert.equal(h.w.gas.warned, 1); assert.equal(r.st, 0);
  h.send(2, st({ n: 1, q: [[K.held, 0, r.id]] }));
  assert.equal(r.st, 1);
  h.tick(F.raidEveryMs + 40000);
  assert.equal(h.w.raid.id, 2);
  h.send(2, st({ g: 2, n: 1 }));
  assert.equal(h.w.raid.st, 3, 'a new watch abandons the old raid');
});

test('two live posts trade rounds, fire, word and news', () => {
  const { a, b, sync } = pair();
  assert.ok(a.w.line.right.live && !a.w.line.left.live && b.w.line.left.live);
  assert.ok(perform(a.w, 'right', 'aid:rounds')); sync(); sync();
  assert.deepEqual([a.w.ammo, b.w.ammo], [10 - T.aidRounds, 10 + T.aidRounds]);

  assert.ok(perform(b.w, 'left', 'word')); sync();
  assert.ok(a.w.events.some(e => e.type === 'recv' && e.k === 'word'));

  const e = raider(b.w, { z: -20, resolve: 1 }); run(b.w, 0.2); sync();
  assert.ok(a.w.line.right.pressed);
  assert.ok(perform(a.w, 'front', 'cover:right')); sync();
  assert.ok(e.raid.resolve <= 1 - T.coverResolve + 1e-9);

  a.w.startVoice(); assert.ok(perform(a.w, 'right', 'seek')); sync();
  assert.ok(perform(b.w, 'left', 'answer')); sync();
  assert.ok(a.w.voice.helped);

  b.w.finish(false, 'shell'); sync();
  assert.ok(a.w.line.right.fallen);
  a.l.detach();
  assert.ok(!a.w.line.right.live, 'a computer-held post fills the gap');
});

test('shared gas and raids arrive in both watches', () => {
  const { h, a, b, sync } = pair(s => { const w = new Watch({ seed: s, gasFirst: false }); w.t = 0.2 * T.nightSec; w.queue = w.queue.filter(e => e.type === 'gas' || (e.type === 'raid' && e.t > w.t)); w.queue.forEach(e => e.t += 100); return w; });
  h.w.raidAt = h.now + 1e6;
  h.tick(F.gasFirstMs); sync();
  assert.equal(a.w.gas.phase, 'warn'); assert.equal(b.w.gas.phase, 'none');
  a.w.gong(); sync();
  h.tick(F.gasTravelMs + 10);
  for (let i = 0; i < 20; i++) b.l.step(DT); // no fresh snapshot needed
  assert.equal(b.w.gas.phase, 'warn'); assert.ok(b.w.gas.t < 0, 'forewarned');
  a.w.endGas(); b.w.endGas();
  h.w.raidAt = 0; h.tick(10); sync();
  assert.ok(a.w.raidActive() && b.w.raidActive());
  for (const p of [a, b]) { for (const e of p.w.raiders) p.w.dropRaider(e, 'you'); run(p.w, 0.1); }
  sync(); sync();
  assert.equal(h.w.raid.st, 1);
  assert.ok(a.w.events.some(e => e.type === 'note' && /Both posts held/.test(e.text)));
});

test('computer-held neighbours answer and send help', () => {
  const w = quiet(); const l = new Link(w);
  const go = s => { for (let i = 0; i < s / DT; i++) { w.step(DT); l.step(DT); w.p.expose = 0; } };
  assert.ok(w.line.left && w.line.right && w.line.left.name !== w.line.right.name);
  w.receive('left', 'need', 0);
  perform(w, 'left', 'aid:rounds'); go(5);
  assert.ok(w.events.some(e => e.why === `${w.line.left.name} held`));
  w.p.loaded = 1; w.p.spare = 0; l.needT = 0; go(15);
  assert.equal(w.ammo, 1 + T.aidRounds);
  w.startVoice(); perform(w, 'left', 'seek'); go(10);
  assert.ok(w.voice.helped);
  assert.equal(statusOf(w), STATUS.holding);
});

test('records match the hub’s validator', () => {
  const ok = rules.slots.auto[1];
  const full = { ...LIMITS };
  for (const [d, want] of [[blank(), true], [full, true], [{ ...blank(), best: 12001 }, false], [{ ...blank(), dawns: 1 }, false], [{ ...blank(), x: 1 }, false], [null, false], [{ ...blank(), fates: 256 }, false]]) {
    assert.equal(validRecord(d), want); assert.equal(!!ok(d), want);
  }
  const board = rules.boards['watch-v1'];
  assert.ok(board({ score: 12000, stats: {} }) && !board({ score: 12001, stats: {} }) && !board({ score: 5, stats: { a: 1 } }));
});

test('a fault in the reducer cannot escape into the hub', () => {
  const s = rules.liveModes['line-v1'].shared, broken = {};
  assert.equal(s.reduce(broken, st(), null, { seatId: 1, now: 0 }), broken);
  assert.equal(s.tick(broken, 0), false);
  s.presence(broken, [], 0);
});
