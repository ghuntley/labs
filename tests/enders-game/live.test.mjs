import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/enders-game.mjs';
import { MODE, MODES, NET, EV, LAYOUTS, encode, decode, encodeMatch, encodeJeesh, packBot, unpackBot, packGroup, unpackGroup } from '../../games/enders-game/js/net.js';
import { makeMatch } from '../../games/enders-game/js/match.js';
import { Game, NO_INPUT } from '../../games/enders-game/js/sim.js';
import { SCENES, sceneById, loadScene, blank, validSave, record } from '../../games/enders-game/js/campaign.js';
import { T } from '../../games/enders-game/js/tuning.js';

globalThis.addEventListener ??= () => {};
const { Link } = await import('../../games/enders-game/js/live.js');
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.endersGame(exact, integer), M = R.liveModes[MODE];
const ALL = await Promise.all(SCENES.map(s => loadScene(s.i)));
const J = o => JSON.parse(JSON.stringify(o));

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
        send(st) { st = J(st); assert.ok(JSON.stringify(st).length <= 256, JSON.stringify(st)); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, scene = '5-bunks') => {
    const s = ALL[sceneById(scene).i], g = new Game(s), log = [];
    const l = new Link(Object.fromEntries(['join', 'part', 'move', 'gift', 'sky', 'shadow', 'shadowEnd', 'event'].map(k => [k, (...a) => log.push([k, ...a])])));
    l.setClient(h.client(id)); l.attach(g, s.i); await null; await null; await null;
    return { g, l, log, has: k => log.filter(e => e[0] === k).length };
  };
  h.play = async (id, kind) => {
    const p = { rounds: 0, inp: () => NO_INPUT };
    p.m = makeMatch(kind, { round: g => { p.rounds++; if (p.l) p.l.game = g; } }, { seed: 5, layout: 0 });
    p.l = new Link({}); p.l.setClient(h.client(id)); p.l.attach(p.m.g, 0, p.m); await null; await null; await null;
    return p;
  };
  h.run = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) p.l.update(0.1); M.shared.tick(h.w, h.now); h.push(); } };
  h.fight = (ps, sec) => { for (let i = 0; i < sec * 10; i++) { h.now += 100; for (const p of ps) { for (let k = 0; k < 3; k++) { p.m.g.step(1 / 30, p.inp(p.m.G)); p.m.g.events.length = 0; } p.l.update(0.1); } M.shared.tick(h.w, h.now); h.push(); } };
  return h;
}

test('client and hub agree on limits and formats', () => {
  assert.equal(NET.seats, S.SEATS); assert.equal(NET.lim, S.LIM); assert.equal(NET.goal, S.GOAL); assert.equal(NET.maxScene, S.MAX_SCENE);
  assert.equal(NET.matchSeats, S.MATCH_SEATS); assert.equal(NET.matchS * 1000, S.MATCH_MS); assert.equal(NET.toWin, S.TO_WIN); assert.equal(LAYOUTS.length, S.LAYOUTS);
  assert.ok(NET.bots <= S.BOTS); assert.equal(NET.jeeshSeats, S.JEESH_SEATS); assert.equal(NET.waves, S.WAVES); assert.equal(NET.groups, S.GROUPS);
  assert.ok(T.courageCooldownS * 1000 >= S.GIFT_MS);
  for (const s of ALL) { const g = new Game(s); const st = encode(g, s.i, { d: 0, c: 0, k: 0, o: 0 }); assert.ok(M.validate(st, null), s.id); assert.ok(Math.abs(decode(st).x - g.p.x) < 0.06); }
  const g = new Game(ALL[2]); Object.assign(g.p, { x: 1e9, y: NaN, z: -1e9, yaw: -100 });
  const st = encode(g, 999, { d: 1e12, c: 0, k: 0, o: 0 }); assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null));
  for (const d of [blank(), record(blank(), 95, 20000, { secrets: 5 }), { ...blank(), done: [0, 2 ** 30, 0, 0] }, { ...blank(), done: [0, 0] }, { ...blank(), at: 120 }, { ...blank(), x: 1 }, null]) assert.equal(!!R.slots.auto[1](d), validSave(d));
  for (const b of Object.values(MODES)) { assert.ok(R.boards[b]({ score: T.maxScore, stats: {} })); assert.ok(!R.boards[b]({ score: T.maxScore + 1, stats: {} })); }
});

test('the largest match reports fit on the wire', () => {
  const b = unpackBot(packBot(-12.3, 7.7, 25, 2, 9)); assert.ok(Math.abs(b.x + 12.3) < 0.3 && Math.abs(b.z - 25) < 0.3 && Math.abs(b.yaw - 2) < 0.2 && b.st === 9);
  const q = unpackGroup(packGroup(-40.2, 33, 50, 4, 70)); assert.ok(Math.abs(q.x + 40.2) < 0.3 && q.n === 50 && q.tag === 4 && q.id === 6);
  const G = makeMatch('skirmish').G; Object.assign(G.me, { x: -19.9, y: -19.9, z: -29.9, hp: 1 }); G.yaw = 6.2; G.pitch = -1.4; G.firing = true; G.lock = { seat: 99999 };
  const big = { m: 9999, d: 9999, b: 99999, i: 9999, j: 9999, c: 99999, o: Array(NET.bots).fill(packBot(99, 99, 99, 6.2, 99)) };
  const st = encodeMatch(G, big); assert.ok(R.liveModes[MODES.skirmish].validate(st, null)); assert.ok(JSON.stringify(st).length <= 256, String(JSON.stringify(st).length));
  const js = encodeJeesh({ m: 9999, q: 3, x: -60, z: -42, t: 64, n: 9999, f: 999, s: 999, d: 999, u: -60, v: -42, w: 6, e: 2, o: Array(10).fill(packGroup(99, 99, 99, 99, 63)) });
  assert.ok(R.liveModes[MODES.jeesh].validate(js, null)); assert.ok(JSON.stringify(js).length <= 256, String(JSON.stringify(js).length));
});

test('cadets see, rally and aid one another', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b'), c = await h.join('c', '1-class');
  h.run([a, b, c], 1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.l.here.length, 1);
  assert.equal([...a.l.peers.values()][0].name, 'Cadet b');
  b.g.p.x += 3; h.run([a, b, c], 1); assert.ok(Math.abs(a.l.here[0].x - b.g.p.x) < 0.1);
  a.l.give(); a.l.give(); h.run([a, b, c], 0.2);
  assert.equal(b.has('gift'), 1, 'rallies are rate limited'); assert.equal(c.has('gift'), 1); assert.equal(a.has('gift'), 0);
  a.l.emit(EV.aid); assert.equal(b.has('event'), 1);
  c.l.attach(new Game(a.g.scene), a.g.scene.i); h.run([a, b, c], 0.5); assert.equal(a.l.here.length, 2); assert.equal(a.has('move'), 1);
  for (let i = 0; i < 12; i++) { b.l.deed(4); h.run([a, b, c], 0.2); }
  assert.equal(a.has('sky'), 1); assert.equal(b.has('sky'), 1);
  c.l.leave(); h.run([a, b], 0.2); assert.equal(a.has('part'), 1); assert.equal(c.l.status, 'off');
});

test('surprise drills are answered together', async () => {
  const h = hub(), a = await h.join('a'), b = await h.join('b');
  h.run([a, b], S.DRILL_EVERY_MS / 2000 + 1);
  assert.equal(a.has('shadow'), 1); assert.ok(a.l.answer()); h.run([a, b], 0.2);
  assert.deepEqual(b.log.find(e => e[0] === 'shadowEnd'), ['shadowEnd', true, false]);
  h.run([a, b], (S.DRILL_EVERY_MS + S.DRILL_MS) / 1000 + 1);
  assert.equal(a.log.filter(e => e[0] === 'shadowEnd')[1][1], false);
  const h2 = hub(), c = await h2.join('c');
  h2.run([c], 100); assert.equal(c.has('shadow'), 0);
});

test('a skirmish splits sides, shares bots and scores freezes', async () => {
  const h = hub(MODES.skirmish), a = await h.play('a', 'skirmish'), b = await h.play('b', 'skirmish');
  h.fight([a, b], 3.6);
  assert.equal(a.m.G.me.side, 0); assert.equal(b.m.G.me.side, 1); assert.ok(a.m.host && !b.m.host);
  assert.equal(a.m.G.M.stars, b.m.G.M.stars);
  assert.equal(a.m.bots.filter(u => !u.gone).length, 4); assert.equal(b.m.bots.filter(u => !u.gone).length, 4);
  // face each other in the open, with the bots held back
  for (const u of a.m.bots) { u.rest = 99; u.hop = 99; }
  a.m.G.stars = []; b.m.G.stars = [];
  Object.assign(a.m.G.me, { x: 0, y: 0, z: 5 }); Object.assign(b.m.G.me, { x: 0, y: 0, z: -5 });
  h.fight([a, b], 0.5);
  assert.ok(Math.abs(b.m.humans.get(a.l.seat).z - 5) < 0.5);
  a.inp = () => ({ ...NO_INPUT, aimYaw: Math.PI, aimPitch: 0, act: true });
  h.fight([a, b], 3.6);
  assert.deepEqual(h.w.score, [1, 0]); assert.equal(a.m.G.kills, 1); assert.deepEqual(b.m.G.score, [1, 0]);
  a.inp = () => NO_INPUT;
  // a guest freezes one of the host's bots
  const bot = a.m.bots.find(u => !u.gone && u.side === 0);
  Object.assign(bot, { x: 0, y: 0, z: 6, gx: 0, gy: 0, gz: 6, vx: 0, vy: 0, vz: 0 }); Object.assign(a.m.G.me, { x: 15, y: 15 });
  h.fight([a, b], 4);
  Object.assign(b.m.G.me, { x: 0, y: 0, z: -5, vx: 0, vy: 0, vz: 0 });
  b.inp = G => { const u = b.m.bots[bot.bot], me = G.me; return { ...NO_INPUT, aimYaw: Math.atan2(u.x - me.x, u.z - me.z), aimPitch: Math.atan2(u.y - me.y, Math.hypot(u.x - me.x, u.z - me.z)), act: true }; };
  h.fight([a, b], 4.2);
  assert.equal(h.w.score[1], 1); assert.equal(b.m.G.kills, 1);
  // the host leaves and the guest takes over
  a.l.leave(); h.fight([b], 1);
  assert.ok(b.m.host); assert.ok(b.m.bots.every(u => !u.remote)); assert.equal(b.m.humans.size, 0);
  assert.equal(a.m.G.live, null, 'the one who left plays on alone');
  // time runs out and a new round begins
  h.now += S.MATCH_MS; h.fight([b], 2.5);
  assert.ok(b.m.G.result); assert.equal(b.m.g.phase, 'outro');
  h.now += S.BREAK_MS; h.fight([b], 0.5);
  assert.equal(b.rounds, 2); assert.deepEqual(b.m.G.score, [0, 0]); assert.equal(h.w.round, 2);
});

test('commanders share one fleet', async () => {
  const h = hub(MODES.jeesh), a = await h.play('a', 'jeesh'), b = await h.play('b', 'jeesh');
  h.fight([a, b], 3.6);
  assert.equal(a.m.q, 0); assert.equal(b.m.q, 1);
  assert.equal(b.m.G.wave, 1); assert.equal(b.m.G.enemies, a.m.G.enemies); assert.equal(b.m.G.strength, a.m.G.strength);
  assert.deepEqual(b.m.G.chosen.map(q => q.i), [1]); assert.ok(!a.m.G.chosen.some(q => q.i === 1));
  b.m.G.order(30, 10); h.fight([a, b], 2);
  assert.equal(a.m.G.squads[1].gx, 30); assert.equal(a.m.G.squads[1].gz, 10);
  b.m.G.use('focus'); h.fight([a, b], 0.5); assert.ok(a.m.G.squads[1].focus > 0);
  const E = a.m.G.groups[0], n = a.m.G.enemies;
  b.m.G.doctor(E.ships[0].x, E.ships[0].z); h.fight([a, b], 4.2);
  assert.ok(a.m.G.enemies < n); assert.equal(b.m.G.enemies, a.m.G.enemies);
  // losses reach the guest, and a cleared field brings the next wave
  for (const s of a.m.G.ships) if (s.side) a.m.G.kill(s);
  h.fight([a, b], 5); assert.equal(h.w.wave, 2); assert.equal(b.m.G.wave, 2);
  a.l.leave(); h.fight([b], 1); assert.ok(b.m.host); assert.equal(b.m.G.chosen.length, 4);
  for (const s of b.m.G.ships) if (!s.side) b.m.G.kill(s);
  h.fight([b], 1); assert.ok(h.w.over && !h.w.won); assert.equal(b.m.G.result.a, 1);
  h.now += S.BREAK_MS; h.fight([b], 3); assert.equal(b.rounds, 2); assert.equal(h.w.wave, 1);
});

test('matches can be played alone', () => {
  for (const kind of ['skirmish', 'jeesh']) {
    const m = makeMatch(kind, {}, { seed: 3, layout: 1, quick: 4 }); let n = 0;
    while (m.g.phase !== 'outro' && n++ < 30 * 400) { m.g.step(1 / 30, { ...NO_INPUT, ...m.G.bot() }); m.g.events.length = 0; }
    assert.ok(m.G.result, kind);
  }
});
