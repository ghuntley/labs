import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../games/house-of-leaves/core/net.js';
import { Sim, noInput } from '../../games/house-of-leaves/js/sim.js';
import { Link, packPose } from '../../games/house-of-leaves/js/net.js';
import { SCENES } from '../../games/house-of-leaves/js/story/index.js';
import { T } from '../../games/house-of-leaves/js/tuning.js';
import { CAST } from '../../games/house-of-leaves/js/cast.js';
import { houseOfLeaves } from '../../services/realtime/house-of-leaves.mjs';

const scene = k => SCENES.find(s => s.key === k);
const tick = () => new Promise(r => setImmediate(r));

// An in-memory stand-in for the hub and the SDK.
function hub() {
  const h = { now: 1000, w: N.initial(), seats: [], n: 0 };
  const presence = () => { N.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true }))); h.push(); };
  h.view = () => JSON.parse(JSON.stringify({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) }));
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({
    playerId: id, onStatus() {},
    async joinLive(mode, o) {
      assert.equal(mode, N.MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = JSON.parse(JSON.stringify(st)); assert.ok(JSON.stringify(st).length <= 256); assert.ok(N.validState(st, s.state), JSON.stringify(st)); N.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(N.validEvent(e, s.ev)); s.ev = e; for (const o of h.seats) if (o !== s) o.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    },
  });
  h.reader = async (id, key, hooks) => { const g = new Sim(scene(key)), l = new Link(hooks); l.setClient(h.client(id)); l.attach(); l.bind(g); await tick(); return { g, l }; };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) { for (let k = 0; k < 6; k++) p.g.update(1 / 60, noInput()); p.l.update(0.1); p.l.flush(); } h.push(); } };
  return h;
}
const st = (o = {}) => ({ s: 0, p: [0, 0, 0, 0, 0, 100, 0, 0], n: 0, q: [], ...o });

test('poses stay inside the wire limits', () => {
  const p = packPose({ x: 1e9, z: -1e9, yaw: 40, st: 'odd', act: 99, hp: 50, maxHp: 100, who: 'tom', speed: 1e5 });
  assert.ok(N.validState(st({ p }), null));
  const q = Array.from({ length: N.LIM.ops }, () => [N.OP.HIT, 999, 400]);
  assert.ok(N.validState(st({ p, n: 6, q }), null));
});

test('malformed states, ops and events are rejected', () => {
  for (const bad of [null, [], {}, st({ x: 1 }), st({ s: 9999 }), st({ p: [0] }), st({ n: 1, q: [[9, 1]] }), st({ n: 1, q: [[3, 1, 9999]] }), st({ n: 8, q: [] }), st({ n: 0, q: [[1, 1]] }), st({ n: 1, q: [[4, 50]] })])
    assert.equal(N.validState(bad, null), false, JSON.stringify(bad));
  const e = { n: 1, k: 1, s: 0, x: 0, z: 0 };
  assert.ok(N.validEvent(e, null)); assert.ok(!N.validEvent(e, e)); assert.ok(!N.validEvent({ ...e, k: 9 }, null));
});

test('the ledger is bounded, replay-safe and rate limited', () => {
  const w = N.initial(); let s = st();
  const put = (q, o = {}) => { const nx = st({ ...o, n: s.n + q.length, q }); N.reduce(w, nx, s, { seatId: 1, now: 0 }); s = nx; };
  put([[N.OP.FEED, 10]]); N.reduce(w, s, s, { seatId: 1, now: 0 }); assert.equal(w.b, 10);
  for (let i = 0; i < 10; i++) put([[N.OP.FEED, 10]]); assert.equal(w.b, 20);
  for (let i = 0; i < 80; i++) put([[N.OP.HIT, i, 5]]); assert.equal(w.l[0].d.length, N.LIM.foes);
  put([[N.OP.STEP, 3]], { s: 5 }); assert.equal(w.l.length, 1); assert.equal(w.l[0].k, 3);
  N.presence(w, []); assert.equal(w.l.length, 0);
});

test('readers in one scene share objectives, damage, revives and effects', async () => {
  const h = hub(), a = await h.reader('a', '0.0'), b = await h.reader('b', '0.0');
  h.run([a, b], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.g.peers.size, 1); assert.equal([...a.g.peers.values()][0].name, 'Reader b');
  a.g.complete(a.g.step); h.run([a, b], 0.5); assert.equal(b.g.si, 1);
  const o = a.g.step.objs[0]; a.g.useObj(o); h.run([a, b], 0.5); assert.ok(b.g.objs.find(x => x.id === o.id).done);

  a.g.allies.length = b.g.allies.length = 0;
  const fa = a.g.spawn('keeper', a.g.p.x, a.g.p.z, { id: 150 }), fb = b.g.spawn('keeper', b.g.p.x, b.g.p.z, { id: 150 });
  a.g.damage(fa, 20, { light: true }); h.run([a, b], 0.5);
  assert.equal(fb.hp, fb.maxHp - 20); assert.equal(fa.hp, fa.maxHp - 20);
  b.g.damage(fb, 10, { light: true }); h.run([a, b], 0.5); assert.equal(fa.hp, fa.maxHp - 30);
  a.g.foes.length = b.g.foes.length = 0;

  a.g.doFlare(); assert.equal(b.g.flares.length, 1);
  b.g.hurt(999, null); h.run([a, b], 0.3); assert.ok([...a.g.peers.values()][0].down);
  a.g.net.revive(b.l.seat); h.run([a, b], 0.5); assert.notEqual(b.g.p.st, 'down');

  b.g.remoteStep(99); b.l.api.step(b.g.steps.length - 1); b.l.bind(new Sim(scene('0.1'))); h.run([a, b], 0.5);
  assert.ok(a.g.ending, 'the last step still arrives after its author moves on');
  b.l.leave(); h.run([a], 0.3); assert.equal(a.g.peers.size, 0); assert.equal(b.g.net, null);
  a.l.leave();
});

test('the beacon fills across chapters and signals carry', async () => {
  const h = hub(); let pinged = 0;
  const a = await h.reader('a', '0.0'), b = await h.reader('b', 'VII.2', { ping: () => pinged++ });
  h.run([a, b], 0.5); assert.equal(a.g.peers.size, 0); assert.equal(a.l.roster.size, 1);
  a.l.ping(); assert.equal(pinged, 1);
  b.g.p.hp = 10;
  for (let i = 0; i < 8; i++) { a.l.feed(10); h.now += 6000; h.run([a, b], 0.2); }
  assert.ok(b.g.p.boon > 0 && b.g.p.boon <= T.beaconBoonSec); assert.equal(b.g.p.hp, b.g.p.maxHp);
  a.l.leave(); b.l.leave();
});

test('without a server play carries on offline', () => {
  const l = new Link(), g = new Sim(SCENES[0]); l.attach(); l.bind(g); assert.equal(l.status, 'connecting');
  l.unavailable(); assert.equal(l.status, 'offline'); l.update(1); l.feed(3); assert.ok(!g.net);
});

test('registry validates scores and saves', () => {
  const exact = (o, ...k) => !!o && typeof o === 'object' && Object.keys(o).length === k.length && k.every(x => Object.hasOwn(o, x));
  const r = houseOfLeaves(exact, (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi);
  assert.ok(r.boards[N.BOARD]({ score: 100, stats: {} })); assert.ok(!r.boards[N.BOARD]({ score: -1, stats: {} }));
  assert.ok(r.slots.auto[1](N.blankSave())); assert.ok(!r.slots.auto[1]({ ...N.blankSave(), pages: 'zz' })); assert.ok(!r.slots.auto[1]({ ...N.blankSave(), extra: 1 }));
  assert.equal(r.liveModes[N.MODE].max, 4);
});

test('every cast member, state and saved place fits on the wire', () => {
  assert.ok(Object.keys(CAST).length <= 100);
  for (const s of ['aim', 'strike']) assert.equal(N.STATES[packPose({ x: 0, z: 0, yaw: 0, st: s, act: 4, hp: 1, maxHp: 1, who: 'navy', speed: 0 })[3]], s);
  const mid = [3, 5, 120, 340, 80, 2, 900, 4, 1, 60, 1];
  assert.ok(N.validSave({ ...N.blankSave(), mid }));
  assert.ok(!N.validSave({ ...N.blankSave(), mid: mid.slice(1) })); assert.ok(!N.validSave({ ...N.blankSave(), mid: mid.map(() => 1e9) }));
});

test('set pieces finished by one reader end for the other', async () => {
  const h = hub(), a = await h.reader('a', '0.2'), b = await h.reader('b', '0.2');
  h.run([a, b], 0.5);
  a.g.complete(a.g.step); h.run([a, b], 0.5);
  b.g.useObj(b.g.step.obj); assert.ok(b.g.step.on);
  a.g.complete(a.g.step); h.run([a, b], 0.5); assert.equal(b.g.si, 2); assert.ok(!b.g.steps[1].on);
  b.g.useObj(b.g.step.obj); assert.equal(b.g.p.st, 'use');
  a.g.complete(a.g.step); h.run([a, b], 0.5); assert.equal(b.g.si, 3); assert.equal(b.g.p.st, 'move');
  a.l.leave(); b.l.leave();
});
