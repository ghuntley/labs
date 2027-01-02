import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../games/service-model/js/rules.js';
import { Game, noInput } from '../../games/service-model/js/sim.js';
import { Rota, wire } from '../../games/service-model/js/live.js';
import { buildWorld } from '../../games/service-model/js/world/index.js';
import { CHAPTERS } from '../../games/service-model/js/story/index.js';
import { chapter, go } from '../../games/service-model/js/story/dsl.js';
import { serviceModel } from '../../services/realtime/service-model.mjs';

const { OP, R, NOTE } = N;
const copy = o => JSON.parse(JSON.stringify(o));
const arena = (idx = 5) => new Game(chapter({ id: 't', at: 'services', start: [0, 40, 0], noExtras: true, steps: [go([0, -20], 'far')] }), buildWorld('services'), { idx });

// An in-memory stand-in for the hub and the SDK.
function hub() {
  const h = { now: 100000, w: N.initial(5), seats: [], n: 0 };
  const presence = () => { N.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true }))); h.push(); };
  h.view = () => copy({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({
    playerId: id, now: () => h.now, onStatus(f) { h.status = f; },
    async joinLive(mode, o) {
      assert.equal(mode, N.MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = copy(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(N.validState(st, s.state), JSON.stringify(st)); N.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(N.validEvent(e, s.ev)); s.ev = e; for (const o of h.seats) if (o !== s) o.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    },
  });
  h.valet = async (id, idx) => {
    const g = arena(idx), notes = [], r = new Rota({ note: t => notes.push(t), commend: () => notes.push('commend') });
    r.setClient(h.client(id)); r.attach(g, true); await null; await null; await null;
    return { g, r, notes, do: (type, d) => r.handle(g, [{ type, ...d }]) };
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 20; i++) { h.now += 50; for (const p of ps) { p.g.update(0.05, noInput()); p.r.update(0.05); } N.tick(h.w, h.now); if (i % 2) h.push(); } };
  return h;
}

test('poses stay inside the wire limits in every chapter', () => {
  const q = Array.from({ length: R.maxCmds }, () => [OP.HELP, 999999, 0]);
  for (const c of CHAPTERS) {
    const g = new Game(c, buildWorld(c.at), { idx: c.idx, from: c.steps.length >> 1 });
    const s = wire(g, 3, 99999, q);
    assert.ok(N.validState(s, null), c.id); assert.ok(JSON.stringify(s).length <= 256);
    assert.ok(Math.abs(s.p[0] / 10 - g.p.x) <= 0.051);
  }
  const g = arena(); Object.assign(g.p, { x: 1e6, y: -1e6, yaw: 40, speed: 900 });
  assert.ok(N.validState(wire(g, 9, 0, []), null));
});

test('malformed states and events are rejected', () => {
  const s = wire(arena(), 0, 0, []);
  assert.ok(N.validState(s, null));
  for (const bad of [null, [], {}, { ...s, x: 1 }, { ...s, p: [0, 0] }, { ...s, p: [1e9, 0, 0, 0, 0, 0] }, { ...s, c: R.chapters }, { ...s, d: -1 }, { ...s, k: 8 },
    { ...s, n: 1, q: [[9, 0, 0]] }, { ...s, n: 0, q: [[OP.TASK, 0, 0]] }, { ...s, n: 5, q: Array(5).fill([1, 0, 0]) }, { ...s, s: 1.5 }]) assert.equal(N.validState(bad, null), false, JSON.stringify(bad));
  assert.ok(!N.validState(s, { n: 3 }));
  assert.ok(N.validEvent({ n: 1, e: 2 }, null)); assert.ok(!N.validEvent({ n: 1, e: 2 }, { n: 1 })); assert.ok(!N.validEvent({ n: 2, e: R.emotes }, null));
});

test('the rota fills, commends and stays bounded', () => {
  const w = N.initial(1); N.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }]);
  let now = 1000;
  assert.ok(N.act(w, 1, [OP.JOB, 2, 3], now)); assert.ok(!N.act(w, 2, [OP.JOB, 2, 3], now)); assert.ok(!N.jobReady(w, 2, 3, now));
  assert.ok(N.jobReady(w, 2, 3, now + R.jobCoolMs));
  assert.ok(!N.act(w, 1, [OP.HELP, 1, 0], now)); assert.ok(!N.act(w, 1, [OP.JOB, 99, 0], now));
  while (!w.until) N.act(w, 1, [OP.TASK, 0, 0], now += R.gapMs);
  assert.equal(w.rounds, 1); assert.ok(w.rows.every(r => r.c === 1)); assert.equal(w.log.at(-1)[1], NOTE.COMMEND);
  assert.ok(!N.tick(w, now)); assert.ok(N.tick(w, now + R.commendMs));
  for (let i = 0; i < 500; i++) N.act(w, 10 + i, [OP.JOB, i % R.districts, i % R.jobs], now += 60000);
  assert.ok(w.rows.length <= R.maxRows && JSON.stringify(w).length < 6000);
});

test('two valets share a district, odd jobs, aid and gestures', async () => {
  const h = hub(), a = await h.valet('a'), b = await h.valet('b');
  h.run([a, b], 0.5);
  assert.equal(a.r.status, 'live'); assert.equal(a.g.peers.size, 1);
  const seen = [...a.g.peers.values()][0]; assert.equal(seen.name, 'Valet b'); assert.ok(!seen.ai);
  b.g.p.x += 2; h.run([a, b], 0.6); assert.ok(Math.abs(seen.x - b.g.p.x) < 0.1);
  a.do('job', { i: 0 }); h.run([a, b], 0.5);
  assert.equal(b.r.w.aid, R.aidJob); assert.ok(!b.r.jobReady(0)); assert.ok(b.notes.some(n => /odd job/.test(n)));
  b.g.p.hp = 30; a.do('help', { id: b.r.seat }); h.run([a, b], 0.5);
  assert.equal(b.g.p.hp, 100); assert.ok(b.g.score > 0);
  b.do('emote', { i: 1 }); assert.equal(seen.say, 'Greetings');
  for (let i = 0; i < 14; i++) { a.do('task'); h.run([a, b], 0.8); }
  assert.ok(a.r.commend && b.r.commend && b.r.aided); assert.ok(b.notes.includes('commend'));
  // a latecomer is not told old news
  const c = await h.valet('c', 6); h.run([a, b, c], 0.5);
  assert.deepEqual(c.notes, []); assert.equal(a.r.others.find(q => q.seat === c.r.seat).c, 6);
  b.r.leave(); h.run([a], 0.5); assert.equal(a.r.others.length, 1);
  h.status('retrying');
  a.r.leave(); c.r.leave(); assert.equal(h.seats.length, 0);
});

test('a dropped link falls back to simulated staff', async () => {
  const h = hub(), a = await h.valet('a');
  h.status('retrying'); assert.equal(a.r.status, 'retrying'); assert.ok(a.r.others.every(q => q.ai) && a.r.others.length === 2);
  h.status('closed'); assert.equal(a.r.status, 'off'); a.r.leave();
});

test('offline staff work the same rota', () => {
  const g = arena(), r = new Rota(); r.attach(g, false);
  for (let i = 0; i < 1200; i++) { g.update(0.05, noInput()); r.update(0.05); }
  assert.equal(r.status, 'off'); assert.ok(r.w.aid > 0 || r.w.rounds > 0);
  const q = r.others[0]; g.p.hp = 40; g.p.hurtT = -100;
  r.handle(g, [{ type: 'help', id: q.seat }]);
  for (let i = 0; i < 260; i++) r.update(0.05);
  assert.equal(g.p.hp, 100);
  r.leave(); assert.equal(g.peers.size, 0);
});

test('saves keep progress, best grades and records', () => {
  let d = N.blankSave(); assert.ok(N.validSave(d));
  d = N.withRecord(N.withRecord(d, 3, 0), 3, 3); assert.equal(N.found(d, 3), 9); assert.equal(N.recordCount(d), 2);
  d = N.withResult(d, 3, 1200.4, 4, true); d = N.withResult(d, 3, 800, 2, false);
  assert.equal(N.grade(d, 3), 4); assert.equal(d.best, 1200); assert.equal(d.ch, 4); assert.equal(d.aid, 1); assert.equal(N.cleared(d), 1);
  d = N.withJob(N.withStep(d, 7, 12, 300)); assert.deepEqual([d.ch, d.st, d.sc, d.jobs], [7, 12, 300, 1]);
  assert.equal(N.withResult(d, R.chapters - 1, 1e9, 9, false).ch, R.chapters - 1);
  assert.ok(N.validSave(copy(d)));
  for (const bad of [null, { ...d, ch: 99 }, { ...d, g: '9'.repeat(36) }, { ...d, r: '' }, { ...d, extra: 1 }]) assert.ok(!N.validSave(bad));
  const exact = (o, ...k) => !!o && typeof o === 'object' && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
  const reg = serviceModel(exact, (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi);
  assert.ok(reg.boards[N.BOARD]({ score: 100, stats: {} })); assert.ok(!reg.boards[N.BOARD]({ score: -1, stats: {} }));
  assert.ok(reg.slots.auto[1](d)); assert.equal(reg.liveModes[N.MODE].shared.tick(null, 0), false);
});
