// The hub rules and the client link, wired together without sockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../../games/shrek/engine/wire.js';
import { Online, placeOf } from '../../games/shrek/app/online.js';
import { Game, settle } from '../../games/shrek/engine/game.js';
import { makeEnv } from '../../games/shrek/engine/autoplay.js';
import { shrek } from '../../services/realtime/shrek.mjs';
import { blank } from '../../games/shrek/engine/save.js';

const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const integer = (n, a, b = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= a && n <= b;
const REG = shrek(exact, integer);
const body = (o = {}) => W.packBody({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, hp: 1, ...o });
const copy = o => JSON.parse(JSON.stringify(o));

function hub() {
  const H = { now: 1000, rooms: {}, ids: 0 };
  const view = r => ({ roomId: r.id, shared: copy(r.w), members: r.seats.map(s => ({ playerId: s.pid, seatId: s.id, name: 'Guest-' + s.id, online: true, seq: s.seq, state: s.state })) });
  const presence = r => r.rules.shared.presence?.(r.w, r.seats.map(s => ({ seatId: s.id, online: true })), H.now);
  const push = r => { for (const s of r.seats) s.o.onView(view(r)); };
  H.tick = ms => { H.now += ms; for (const r of Object.values(H.rooms)) { r.rules.shared.tick?.(r.w, H.now); push(r); } };
  H.client = () => {
    const pid = 'p' + ++H.ids, subs = [];
    return { playerId: pid, onStatus: f => subs.push(f), status: s => subs.forEach(f => f(s)),
      async joinLive(mode, o) {
        const rules = REG.liveModes[mode], r = (H.rooms[mode] ||= { id: mode, rules, w: rules.shared.initial(5), seats: [], n: 0 });
        const s = { pid, id: ++r.n, seq: 0, state: null, o }; r.seats.push(s); presence(r); push(r);
        return { view: view(r),
          send(st) { st = copy(st); assert.ok(JSON.stringify(st).length <= 256, 'packet size'); assert.ok(rules.validate(st, s.state), JSON.stringify(st)); r.w = rules.shared.reduce(r.w, st, s.state, { seatId: s.id, now: H.now }); s.state = st; s.seq++; return true; },
          emit(e) { assert.ok(rules.validateEvent(e, s.ev), JSON.stringify(e)); s.ev = e; for (const x of r.seats) if (x !== s) x.o.onEvent(e, s.id); return true; },
          leave() { r.seats = r.seats.filter(x => x !== s); presence(r); o.onClose('left'); push(r); } };
      } };
  };
  return H;
}
async function player(H, ch, info, o = {}) {
  const g = new Game(makeEnv(), { headless: true, ...o }), feed = [], net = new Online({ feed: t => feed.push(t), prefs: { online: true } });
  g.tap = e => net.event(e, g); await g.start(ch, 0); await g.advance(2);
  net.setClient(H.client()); net.join(g, info); await settle();
  return { g, net, feed };
}
async function run(H, ps, sec) { for (let t = 0; t < sec; t += 0.05) { for (const p of ps) { await p.g.advance(1, 0.05); p.net.update(p.g, 0.05); } H.tick(50); } }
const story = (play, set = 'glade') => ({ id: 'x', scenes: [{ id: 'a', set, play: async g => { g.hero('shrek', [0, 0, 0]); await play?.(g); await g.until(() => false); } }] });

test('packets are closed and bounded', () => {
  const r = { c: 1, s: 2, w: 99, b: body(), d: 3 };
  assert.ok(W.validRoad(r)); assert.ok(!W.validRoad({ ...r, x: 1 })); assert.ok(!W.validRoad(r, { d: 4 })); assert.ok(!W.validRoad({ ...r, b: [1e9, ...body().slice(1)] }));
  assert.ok(W.validRoad({ ...r, b: body({ x: 1e9, yaw: 40, speed: NaN, hp: 7 }) }));
  const a = { g: 1, b: body({ x: -2999, y: -2999, z: -2999, yaw: -3, speed: 60, who: 9, stance: 999, act: 999, n: 255, flags: 31 }), n: 9999999, q: Array(6).fill([1, 65535, 80]) };
  assert.ok(W.validArena(a)); assert.ok(JSON.stringify(a).length <= 256);
  assert.ok(!W.validArena({ ...a, q: [[0, 1, 500]] })); assert.ok(!W.validArena({ ...a, q: [[7, 1, 5]] }));
  assert.ok(W.validEvent({ n: 1, k: 0, w: 0, i: 2, v: 0 })); assert.ok(!W.validEvent({ n: 1, k: 0, w: 0, i: 2, v: 0 }, { n: 1 })); assert.ok(!W.validEvent({ n: 2, k: 9, w: 0, i: 0, v: 0 }));
  assert.ok(REG.slots.auto[1](blank())); assert.ok(REG.boards['arena-v1']({ score: 100, stats: {} })); assert.ok(!REG.boards['arena-v1']({ score: -1, stats: {} }));
});

test('the referee runs rounds, ignores repeats and caps damage', () => {
  const w = W.arenaInit(3); let now = 1000; W.arenaPresence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], now);
  const put = (id, s, prev) => W.arenaReduce(w, { g: w.g, b: body(), n: 0, q: [], ...s }, prev, { seatId: id });
  put(1, {}); put(2, {}); for (let i = 0; i < 50; i++) W.arenaTick(w, (now += 100));
  assert.equal(w.ph, W.PH.FIGHT); assert.ok(w.foes.length > 2);
  const f = w.foes[0], near = body({ x: f[2] / 10, z: f[3] / 10 }), s = { g: w.g, b: near, n: 1, q: [[0, f[0], 10]] };
  W.arenaReduce(w, s, null, { seatId: 1 }); W.arenaReduce(w, s, s, { seatId: 1 }); assert.equal(f[4], f[5] - 10);
  for (let i = 2; i < 40; i++) for (const o of w.foes) W.arenaReduce(w, { g: w.g, b: body({ x: o[2] / 10, z: o[3] / 10 }), n: i, q: [[0, o[0], 80]] }, null, { seatId: 2 });
  assert.ok(w.seats[2].d <= W.A.budget);
  put(1, { b: body({ flags: W.F.DOWN }) }); put(2, { b: body({ flags: W.F.DOWN }) }); W.arenaTick(w, (now += 100)); assert.equal(w.ph, W.PH.OVER);
  for (let i = 0; i < 70; i++) W.arenaTick(w, (now += 100)); assert.equal(w.g, 2); assert.equal(w.ph, W.PH.WAIT);
});

test('companions see each other, wave, share blows and earn boons', async () => {
  const H = hub(), fight = g => { g.brawl({ foes: [{ type: 'brute', at: [0, 0, 6] }] }); };
  const a = await player(H, story(fight), { kind: 'story', chapter: 3 }), b = await player(H, story(fight), { kind: 'story', chapter: 3 }), c = await player(H, story(null, 'meadow'), { kind: 'story', chapter: 5 });
  const all = [a, b, c]; await run(H, all, 1);
  assert.equal(a.g.guests.size, 1); const guest = [...a.g.guests.values()][0]; assert.notEqual(guest.who, 'shrek');
  assert.equal(c.g.guests.size, 0); assert.equal(a.net.extras(a.g).elsewhere[0].ch, 5); assert.notEqual(placeOf(a.g), placeOf(c.g));
  b.net.emote(); await run(H, all, 0.5); assert.ok(a.feed.some(t => /waves/.test(t)));
  const foe = a.g.sys.fighters[0], hp = foe.hp; b.g.sys.hurt(b.g.sys.fighters[0], 40, b.g.player); await run(H, all, 0.6); assert.ok(foe.hp < hp);
  a.g.player.hp = 50; a.g.sys.spirit = 0; a.g.player.f.safe = 99; for (let i = 0; i < 14; i++) { b.net.deeds += 5; await run(H, all, 0.15); } assert.equal(a.g.player.hp, 100); assert.equal(a.g.sys.spirit, 1);
  b.net.client.status('offline'); assert.equal(b.g.guests.size, 0);
  b.net.leave(); await run(H, [a, c], 0.3); assert.equal(a.g.guests.size, 0);
  a.net.leave(); c.net.leave();
});

test('two heroes share one arena', async () => {
  const H = hub(), mk = who => player(H, new Online({}).modes()[0].chapter({ who }), { kind: 'arena' }, { auto: true });
  const a = await mk('shrek'), b = await mk('fiona'); await run(H, [a, b], 25);
  const w = H.rooms[W.ARENA].w; assert.ok(w.kos > 0); assert.ok(w.seats[1].d > 0 && w.seats[2].d > 0);
  assert.equal(a.g.guests.size, 1); assert.ok(a.g.stats.score > 0); assert.equal(a.g.arena.allies.length, 0);
  for (const p of [a, b]) p.g.sys.knockOut(p.g.player);
  await run(H, [a, b], 4); assert.equal(a.g.state, 'done'); assert.equal(b.g.state, 'done');
  a.net.leave(); b.net.leave();
});

test('alone, the arena falls back to a local referee', async () => {
  const c = new Online({}).modes()[0].chapter({ who: 'donkey' });
  const g = new Game(makeEnv(), { headless: true, auto: true }); await g.start(c, 0); await g.advance(200, 0.05);
  assert.ok(g.arena.ref.local); assert.equal(g.arena.allies.length, 2); assert.ok(g.arena.wave >= 1);
});
