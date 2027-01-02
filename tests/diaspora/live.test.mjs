import test from 'node:test';
import assert from 'node:assert/strict';
import { diaspora } from '../../services/realtime/diaspora.mjs';
import { MODE, BOARD, RUN_BOARD, N, EV, PH } from '../../games/diaspora/js/net.js';
import { Game } from '../../games/diaspora/js/sim.js';
import { Bot } from '../../games/diaspora/js/bot.js';
import { LocalRun } from '../../games/diaspora/js/engines.js';
import { SCENES, sceneById, loadScene, loadRun, blank, record, recordRun } from '../../games/diaspora/js/campaign.js';
import { T } from '../../games/diaspora/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link, encode, decode } = await import('../../games/diaspora/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = diaspora(exact, integer), M = R.liveModes[MODE];
const ALL = await Promise.all(SCENES.map(s => loadScene(s.i))), RUN = await loadRun();
const J = o => JSON.parse(JSON.stringify(o));
const zero = { d: 0, c: 0, k: 0, l: 0, m: 0, o: 0 };

function hub() {
  const h = { now: 1000, w: M.shared.initial(1), seats: [], n: 0 };
  const presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(mode, o) {
      assert.equal(mode, MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, scene = '3-atlanta') => {
    const s = scene === 'run' ? RUN : ALL[sceneById(scene).i], g = new Game(s), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'gift', 'glow', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g, s.i); await null; await null; await null;
    if (s.run) g.game.remote = l.remote();
    return { g, l, log, bot: new Bot(g), has: k => log.filter(e => e[0] === k).length };
  };
  h.run = (ps, sec, fly) => {
    for (let i = 0; i < sec * 10; i++) {
      h.now += 100;
      for (const p of ps) { if (fly) for (let k = 0; k < 6; k++) p.g.step(1 / 60, p.bot.think(1 / 60)); p.l.update(0.1); }
      M.shared.tick(h.w, h.now); h.push();
    }
  };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.ok(T.courageCooldownS * 1000 >= N.giftMs); assert.equal(T.maxScore, N.maxScore);
  for (const s of ALL) { const g = new Game(s); const st = encode(g, s.i, zero); assert.ok(M.validate(st, null), s.key); assert.ok(Math.abs(decode(st).x - g.p.x) < 0.06); }
  const g = new Game(ALL[2]); Object.assign(g.p, { x: 1e9, y: NaN, z: -1e9, yaw: -100 });
  const big = Object.fromEntries(Object.keys(zero).map(k => [k, 1e12]));
  const st = encode(g, 999, big); assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256, String(JSON.stringify(st).length));
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null));
  assert.ok(R.slots.auto[1](recordRun(record(blank(), 32, 20000, { secrets: 5 }), 9000))); assert.ok(!R.slots.auto[1](null));
  assert.ok(R.boards[BOARD]({ score: T.maxScore, stats: {} })); assert.ok(!R.boards[BOARD]({ score: T.maxScore + 1, stats: {} }));
  assert.ok(R.boards[RUN_BOARD]({ score: N.maxRun, stats: {} })); assert.ok(!R.boards[RUN_BOARD]({ score: 1, stats: { x: 1 } }));
});

test('travellers see, help and light the trail for one another', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', '4-moon');
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Traveller b');
  b.g.p.x += 3; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.1);
  a.l.give(); a.l.give(); h.run([a, b, c], 0.2);
  assert.equal(b.has('gift'), 1, 'gifts are rate limited'); assert.equal(c.has('gift'), 1); assert.equal(a.has('gift'), 0);
  a.l.emit(EV.aid); assert.equal(b.has('event'), 1);
  c.l.attach(new Game(a.g.scene), a.g.scene.i); h.run([a, b, c], 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 12; i++) { b.l.deed(4); h.run([a, b, c], 0.2); }
  assert.equal(a.has('glow'), 1); assert.equal(b.has('glow'), 1);
  const d = await h.join('d'); h.run([a, b, c, d], 0.5); assert.equal(d.has('gift') + d.has('glow'), 0, 'late joiners get no replay');
  h.run([a, b], N.glowMs / 1000); assert.equal(h.w.light, 0);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('two travellers hold the doorways together', async () => {
  const h = hub(), a = await h.join('a', 'run');
  h.run([a], 2, true); assert.ok(h.w.run && !a.g.game.live, 'alone, the companions fly along');
  const b = await h.join('b', 'run'); h.run([a, b], 1, true);
  assert.ok(a.g.game.live && b.g.game.live); assert.equal(a.g.game.key, b.g.game.key);
  assert.equal(h.w.run.need, N.need + N.needPer);
  for (let i = 0; i < 400 && h.w.run.ph !== PH.end; i++) h.run([a, b], 1, true);
  h.run([a, b], 0.5, true);
  for (const p of [a, b]) { const e = p.g.events.find(e => e.type === 'runEnd'); assert.ok(e?.live && e.held >= 4 && e.score > 1000, JSON.stringify(e)); }
  assert.ok(JSON.stringify(h.w).length < 4096);
  a.l.leave(); b.l.leave(); assert.equal(h.w.run, null);
  h.run([a], 0.5, true); assert.ok(!a.g.game.live, 'play carries on without the network');
});

test('the hub bounds claims and lets neglected doorways slip', () => {
  const L = new LocalRun(3), r = L.w.run;
  L.send(1, { l: r.id, m: r.marks[0][0] }); L.send(1, { l: r.id, m: r.marks[1][0] }); assert.equal(r.got, 1, 'claims are rate limited');
  L.step(1); L.send(2, { l: r.id + 5, m: r.marks[1][0] }); L.send(2, { l: r.id, m: 99999 }); assert.equal(r.got, 1);
  L.send(3, { l: r.id, o: r.id }); assert.equal(r.by.length, 0);
  for (let i = 0; i < 400 && r.ph !== PH.end; i++) L.step(1);
  assert.equal(r.ph, PH.end); assert.equal(r.held, 0); assert.equal(r.lv, N.levels);
  L.step(N.endMs / 1000 + 1); assert.equal(L.w.run.lv, 1); assert.ok(L.w.run.id > r.id);
});
