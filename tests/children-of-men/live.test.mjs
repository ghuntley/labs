import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/children-of-men.mjs';
import { MODE, RUN, NET, EV, ACT, encode, encodeRun, decode, door, quota, mask, actOf, LocalRound } from '../../games/children-of-men/js/net.js';
import { SCENES, blank, validSave, record, recordRun, LIMITS } from '../../games/children-of-men/js/campaign.js';
import { Director } from '../../games/children-of-men/js/core/director.js';
import { CHAPTERS } from '../../games/children-of-men/js/story/index.js';
import { Run, runPilot } from '../../games/children-of-men/js/core/run.js';
import { T } from '../../games/children-of-men/js/core/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/children-of-men/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.childrenOfMen(exact, integer);
const J = o => JSON.parse(JSON.stringify(o));
const zero = () => ({ d: 0, c: 0, k: 0, o: 0, l: 0, u: 0, v: 0 });

function hub(mode = MODE) {
  const M = R.liveModes[mode];
  const h = { now: 1000, w: M.shared.initial(1), seats: [], n: 0 };
  const presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(m, o) {
      assert.equal(m, mode);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, scene = 3) => {
    const log = [], g = { scene, step: 2, mask: 0, b: { x: 1, y: 0, z: 2, ry: 0 }, act: ACT.idle, pose() { return this; } };
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'aid', 'grace', 'sweep', 'sweepEnd', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g, mode); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec, each) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; each?.(); for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  const M = R.liveModes[MODE], N = R.liveModes[RUN];
  for (const [a, b] of [['seats', 'SEATS'], ['lim', 'LIM'], ['goal', 'GOAL'], ['maxScene', 'MAX_SCENE'], ['roundMs', 'ROUND_MS'], ['restMs', 'REST_MS'], ['strikes', 'STRIKES'], ['doors', 'DOORS'], ['allyMax', 'ALLY_MAX']]) assert.equal(NET[a], S[b], a);
  assert.ok(T.aidCooldownSec * 1000 >= S.AID_MS); assert.ok(SCENES.length <= NET.maxScene);
  for (let i = 0; i < NET.doors; i++) assert.deepEqual([Math.round(door(i).x * 10), Math.round(door(i).z * 10)], S.door(i));
  for (let i = 0; i < 7; i++) assert.equal(quota(i), S.quota(i));
  const d = new Director(CHAPTERS);
  for (const s of SCENES) {
    d.start(s.ci, s.si); assert.ok(s.sc.steps.length < 256);
    const st = encode({ scene: s.i, step: d.idx, mask: mask(d.items), b: d.me.b, act: actOf(d) }, zero());
    assert.ok(M.validate(st, null)); assert.ok(Math.abs(decode(st).x - d.me.b.x) < 0.06 && Math.abs(decode(st).z - d.me.b.z) < 0.06);
  }
  const wild = { scene: 999, step: 999, mask: 1e9, round: 1e9, b: { x: 1e9, y: NaN, z: -1e9, ry: -100 }, act: 3 };
  const st = encode(wild, { ...zero(), d: 1e12 }); assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(N.validate(encodeRun(wild, { ...zero(), u: 1e9 }), null));
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null));
  for (const v of [blank(), record(blank(), 32, 20000, 5), recordRun(blank(), 900), { ...blank(), done: [0, 2 ** 30] }, { ...blank(), at: 256 }, { ...blank(), x: 1 }, null]) assert.equal(!!R.slots.auto[1](v), validSave(v));
  assert.ok(R.boards[MODE]({ score: LIMITS.best, stats: {} })); assert.ok(!R.boards[MODE]({ score: LIMITS.best + 1, stats: {} }));
  assert.ok(R.boards[RUN]({ score: LIMITS.run, stats: {} }));
});

test('companions see and help one another', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', 9);
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here(3).length, 1);
  b.g.b.x += 3; b.g.mask = 5; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here(3)[0].x - b.g.b.x) < 0.1); assert.equal(a.l.here(3)[0].mask, 5);
  a.l.aid(); a.l.aid(); h.run([a, b, c], 0.2);
  assert.equal(b.has('aid'), 1, 'help is rate limited'); assert.equal(c.has('aid'), 1); assert.equal(a.has('aid'), 0);
  a.l.emit(EV.wave); assert.equal(b.has('event'), 1);
  c.g.scene = 3; h.run([a, b, c], 0.5); assert.equal(a.l.here(3).length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 12; i++) { b.l.deed(3); h.run([a, b, c], 0.2); }
  assert.equal(a.has('grace'), 1); assert.equal(b.has('grace'), 1);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('sweeps are answered together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], S.SWEEP_EVERY_MS / 2000 + 1);
  assert.equal(a.has('sweep'), 1); assert.ok(a.l.answer()); h.run([a, b], 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'sweepEnd'), ['sweepEnd', true, false]);
  h.run([a, b], (S.SWEEP_EVERY_MS + S.SWEEP_MS) / 1000 + 1);
  assert.equal(a.log.filter(e => e[0] === 'sweepEnd')[1][1], false);
});

test('a lone player meets no sweeps and late joiners get no replay', async () => {
  const h = hub(), a = await h.join('a');
  h.run([a], 100); assert.equal(a.has('sweep'), 0);
  a.l.aid(); h.run([a], 0.5);
  const b = await h.join('b'); h.run([a, b], 0.5); assert.equal(b.has('aid'), 0);
});

async function runner(h, id) {
  const log = [], g = new Run({ on: (e, x) => log.push([e, x]) }); g.god = true; g.start();
  const l = new Link({ world: w => (g.link ? g.sync(w) : g.attach(l, w)), status: s => { if (s !== 'live') g.detach(); } });
  l.setClient(h.client(id)); l.attach(g, RUN); await null; await null; await null;
  return { g, l, log, has: k => log.filter(e => e[0] === k) };
}

test('a leaflet round is shared and owned by the hub', async () => {
  const h = hub(RUN), a = await runner(h, 'a'), b = await runner(h, 'b');
  h.run([a, b], 0.5);
  assert.ok(a.g.link && b.g.link); assert.equal(a.g.bots.length, 0); assert.equal(h.w.need, quota(2));
  assert.notEqual(a.g.me.model, b.g.me.model);
  // a door cannot be claimed from across the street
  a.g.mine |= 1 << 19; a.l.flush(); assert.equal(h.w.got, 0); a.g.mine = 0;
  const at = (p, i) => { p.g.me.b.place({ ...p.g.doors[i].p }); p.g.post(p.g.doors[i]); };
  at(a, 0); at(b, 0); at(b, 1); h.run([a, b], 0.3);
  assert.equal(h.w.got, 2); assert.ok(a.g.doors[1].done); assert.equal(a.has('ally').length, 1);
  b.l.lure(0, b.g.me.b.z + 5); h.run([a, b], 0.2); assert.equal(a.has('lure').length, 1);
  for (let i = 2; i < quota(2); i++) at(i % 2 ? a : b, i);
  h.run([a, b], 0.3);
  const end = a.has('roundEnd')[0][1]; assert.ok(end.won); assert.equal(end.got, quota(2)); assert.ok(end.score > 0);
  const late = await runner(h, 'c'); h.run([a, b, late], 0.3);
  assert.equal(late.has('roundEnd').length, 0, 'joining between rounds reports nothing');
  h.run([a, b, late], S.REST_MS / 1000 + 1); assert.equal(h.w.n, 2); assert.equal(a.g.got, 0);
  for (let i = 0; i < 3; i++) { b.l.caught(); b.l.caught(); h.run([a, b], 5.2); }
  assert.equal(a.has('roundEnd')[1][1].won, false);
  a.l.leave(); assert.equal(a.g.link, null); assert.equal(a.g.bots.length, 2); assert.ok(a.g.world.live);
});

test('a lone runner in the live round has allies from the hub', async () => {
  const h = hub(RUN), a = await runner(h, 'a');
  h.run([a], 0.5); assert.equal(a.g.bots.length, 2); assert.ok(a.g.bots.every(b => b.model !== a.g.me.model));
  h.run([a], 30, () => a.g.update(0.1, {}));
  assert.ok(h.w.got >= 1 && a.g.got === h.w.got); assert.ok(a.has('ally').length >= 1);
  h.run([a], 85); assert.equal(h.w.got, S.ALLY_MAX); assert.ok(h.w.live, 'allies never win alone');
  const b = await runner(h, 'b'); h.run([a, b], 0.3); assert.equal(a.g.bots.length, 0); assert.equal(h.w.allies.length, 0);
});

test('the offline round follows the same rules and can be won', () => {
  const r = new LocalRound(1); r.tick(0); assert.equal(r.w.need, 8);
  for (let i = 0; i < 8; i++) assert.ok(r.post(i, 100)); assert.ok(r.w.won); assert.ok(!r.post(9, 200));
  r.tick(100 + NET.restMs); assert.equal(r.w.n, 2); assert.equal(r.w.level, 1);
  r.tick(r.w.end); assert.ok(!r.w.live && !r.w.won);
  let end; const g = new Run({ on: (e, x) => { if (e === 'roundEnd') end = x; } }); g.god = true; g.start();
  for (const d of g.doors) assert.ok(Math.hypot(d.p.x - door(d.i).x, d.p.z - door(d.i).z) < 4, 'door ' + d.i);
  for (let i = 0; i < 30 * 125 && !end; i++) g.update(1 / 30, runPilot(g));
  assert.ok(end?.won);
});
