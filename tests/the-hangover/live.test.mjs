import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../../services/realtime/the-hangover.mjs';
import * as W from '../../games/the-hangover/js/core/wire.js';
import * as Save from '../../games/the-hangover/js/core/save.js';
import { Pack } from '../../games/the-hangover/js/core/pack.js';
import { Link } from '../../games/the-hangover/js/ui/link.js';
import { Game, tick } from '../../games/the-hangover/js/core/game.js';
import { makeHost } from '../../games/the-hangover/js/core/autoplay.js';
import { CHAPTERS } from '../../games/the-hangover/js/core/chapters.js';
import { TUNE } from '../../games/the-hangover/js/core/tuning.js';
import { MODES } from '../../games/the-hangover/js/play/modes.js';

const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...k) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === k.length && k.every(x => Object.hasOwn(v, x));
const R = S.theHangover(exact, integer), M = R.liveModes[W.MODE];
const J = o => JSON.parse(JSON.stringify(o));
const SIDES = Object.keys(MODES);

function hub() {
  const h = { now: 1000, w: M.shared.initial(), seats: [], n: 0, all: [] };
  const presence = () => { M.shared.presence(h.w, h.seats.map(s => ({ seatId: s.seatId, online: true })), h.now); h.push(); };
  h.view = () => J({ roomId: 'r', serverMs: h.now, shared: h.w, members: h.seats.map(({ seatId, playerId, name, seq, state }) => ({ seatId, playerId, name, seq, state, online: true })) });
  h.push = () => { for (const s of h.seats) s.onView(h.view()); };
  h.client = id => ({ playerId: id, now: () => h.now, onStatus() {},
    async joinLive(m, o) {
      assert.equal(m, W.MODE);
      const s = { ...o, seatId: ++h.n, playerId: id, name: 'Guest-' + id, seq: 0, state: null }; h.seats.push(s); presence();
      return { view: h.view(),
        send(st) { st = J(st); assert.ok(JSON.stringify(st).length <= 256); assert.ok(M.validate(st, s.state), JSON.stringify(st)); h.w = M.shared.reduce(h.w, st, s.state, { seatId: s.seatId, now: h.now }); s.state = st; s.seq++; return true; },
        emit(e) { assert.ok(M.validateEvent(e, s.ev)); s.ev = e; for (const x of h.seats) if (x !== s) x.onEvent(e, s.seatId); return true; },
        leave() { h.seats = h.seats.filter(x => x !== s); presence(); } };
    } });
  h.join = async (id, lead = 'phil', ch = 'wake-up') => {
    const scene = i => ({ id: 's' + i, title: 's', place: 'yard', async run(g) {
      g.pack([lead, ...['phil', 'stu', 'alan'].filter(w => w !== lead)], 'start');
      await g.gather({ one: { at: 'a' }, two: { at: 'b' }, three: { at: 'c' } }, { text: 'Search' });
    } });
    const g = new Game(makeHost(), { quiet: true }), notes = [];
    const pack = new Pack(on => new Link(on), SIDES, (k, v) => { if (k === 'note') notes.push(v); });
    await g.start({ id: ch, scenes: [scene(0), scene(1), scene(2)] });
    pack.link.use(h.client(id)); pack.attach(g); await tick();
    const p = { g, pack, l: pack.link, notes, heard: re => notes.some(n => re.test(n)) };
    h.all.push(p); return p;
  };
  h.run = async (sec, each) => {
    for (let i = 0; i < Math.round(sec * 10); i++) {
      h.now += 100; each?.();
      for (const p of h.all) { p.g.step(0.1); await tick(); for (const e of p.g.drain()) p.pack.event(e); p.pack.update(0.1); }
      M.shared.tick(h.w, h.now); h.push();
    }
  };
  return h;
}
const take = async (h, p, at) => { p.g.me.place(at); await h.run(0.3); p.g.input.tap('use'); await h.run(0.6); };

test('client and hub agree on limits and formats', () => {
  for (const [a, b] of [['seats', 'SEATS'], ['maxScene', 'MAX_SCENE'], ['lim', 'LIM'], ['pot', 'POT'], ['streakMs', 'STREAK_MS'], ['backMs', 'BACK_MS'], ['betEveryMs', 'BET_EVERY_MS'], ['betMs', 'BET_MS'], ['finds', 'FINDS'], ['maxScore', 'MAX_SCORE']]) assert.equal(W.NET[a], S[b], a);
  assert.equal(CHAPTERS.length, S.CHAPTERS); assert.equal(TUNE.maxChapterScore, S.MAX_SCORE);
  assert.ok(CHAPTERS.length * 16 <= W.NET.sideBase && W.NET.sideBase + SIDES.length * 16 < W.NET.maxScene);
  assert.ok(W.CAST.length <= 64);
  for (const id of [...CHAPTERS.map(c => c.id), ...SIDES]) for (const i of [0, 7, 15]) assert.deepEqual(W.sceneOf(W.sceneId(id, i, SIDES), SIDES), { chapter: id, index: i });
  assert.equal(W.sceneOf(W.sceneId('nope', 0, SIDES), SIDES), null);
  const st = W.encode({ scene: 1e9, place: -5, who: 'x', pos: [1e9, NaN, -1e9], heading: -100, act: 99 }, { h: [1, 2, 3, 2 ** 31 - 1], d: 1e12, c: 1e12, k: 1e12 });
  assert.ok(M.validate(st, null)); assert.ok(JSON.stringify(st).length <= 256);
  assert.ok(!M.validate({ ...st, d: 0 }, st)); assert.ok(!M.validate({ ...st, extra: 1 }, null)); assert.ok(!M.validate({ ...st, a: 8 }, null)); assert.ok(!M.validate({ ...st, h: [1, 2, 3, 4] }, null));
  const d = W.decode(W.encode({ scene: 20, place: 9, who: 'stu', pos: [1.2, 0, -30.4], heading: 1, act: 2 }, {}));
  assert.deepEqual(d, { scene: 20, place: 9, who: 'stu', pos: [1.2, 0, -30.4], heading: 1, act: 2 });
  assert.ok(M.validateEvent(W.gesture(1, 3, [5, 0, 5]), null)); assert.ok(!M.validateEvent(W.gesture(1, 3), W.gesture(1, 0)));
  const full = { ...Save.finish(Save.blank(), 22, { score: 20000, helped: 3 }), total: 1e8, helped: 1e6, side: 20000, best: Array(23).fill(20000), photos: Array(23).fill(15) };
  assert.ok(JSON.stringify(full).length < 3000);
  for (const v of [Save.blank(), full, { ...full, at: 23 }, { ...full, x: 1 }, { ...full, photos: [1] }, { ...full, best: Array(23).fill(20001) }, null, []]) assert.equal(!!R.slots.auto[1](v), Save.validSave(v));
  for (const b of [W.BOARD, W.SIDE_BOARD]) { assert.ok(R.boards[b]({ score: 20000, stats: {} })); assert.ok(!R.boards[b]({ score: 20001, stats: {} })); }
});

test('friends walk together and share what they find', async () => {
  const h = hub(), a = await h.join('aaaa', 'phil'), b = await h.join('bbbb', 'stu'), c = await h.join('cccc', 'phil', 'clues');
  await h.run(1);
  assert.equal(a.l.status, 'live'); assert.equal(a.l.peers.size, 2); assert.equal(a.pack.here().length, 1);
  assert.equal(a.g.assist, TUNE.packAssist);
  b.g.me.place([4, 0, 4]); await h.run(1);
  const stu = a.g.find('stu'); assert.equal(stu.guest, b.l.seat); assert.ok(Math.abs(stu.pos[0] - 4) < 0.2);
  await take(h, b, 'a');
  assert.equal(h.w.finds.length, 1); assert.equal(a.g.stats.helped, 1); assert.match(a.g.ui.goal, /1\/3/); assert.equal(c.g.stats.helped, 0);
  assert.ok(a.pack.back()); assert.ok(!a.pack.back(), 'backing is rate limited'); await h.run(0.3);
  assert.ok(b.heard(/has your back/)); assert.equal(b.g.assist, TUNE.backBoost); assert.ok(!a.heard(/has your back/));
  await take(h, a, 'b'); await take(h, b, 'c'); await h.run(0.5);
  assert.equal(a.g.index, 1); assert.equal(b.g.index, 1); assert.equal(a.pack.known.size, 0);
  // pausing leaves the pack but remembers where friends were
  c.pack.rest(); await h.run(0.3);
  assert.equal(c.pack.seen.length, 2); assert.equal(c.pack.where(c.pack.seen[0]).chapter, 'wake-up'); assert.ok(a.heard(/left the pack/));
  c.pack.attach(c.g); await tick(); await h.run(1.2); assert.ok(a.heard(/joined the pack/));
  b.pack.detach(); c.pack.detach(); await h.run(0.3); assert.equal(a.g.find('stu').guest, null); assert.equal(a.g.assist, 0);
});

test('a friend points out finds that carry story', async () => {
  const g = new Game(makeHost(), { quiet: true }); let ran = 0;
  await g.start({ id: 'wake-up', scenes: [{ id: 's', title: 's', place: 'yard', async run(g) {
    g.lead('phil', 'start');
    await g.gather({ one: { at: 'a', label: 'Look', hidden: true, run: () => { ran++; } }, two: { at: 'b' } }, { text: 'Search' });
  } }] });
  await g.run(5); assert.equal(g.ui.pins.length, 1);
  g.shared = new Set([g.shareKey('one')]); await g.run(5);
  assert.ok(g.ui.pins.some(p => p.key === 'one' && p.spotted)); assert.match(g.ui.goal, /0\/2/); assert.equal(g.stats.helped, 1);
  g.me.place('a'); await g.run(10); g.input.tap('use'); await g.run(5);
  assert.equal(ran, 1); assert.equal(g.stats.score, TUNE.pointsSpotted); assert.match(g.ui.goal, /1\/2/);
});

test('two players on the same friend see a guest', async () => {
  const h = hub(), a = await h.join('aaaa'), b = await h.join('bbbb');
  await h.run(1);
  assert.equal(a.g.guests.size, 1);
  b.pack.detach(); await h.run(0.3); assert.equal(a.g.guests.size, 0);
});

test('good play fills the pot and wins side bets', async () => {
  const h = hub(), a = await h.join('aaaa'), b = await h.join('bbbb', 'stu');
  await h.run(0.5);
  for (let i = 0; i < 6; i++) { a.l.deed(3); b.l.deed(3); await h.run(2); }
  assert.ok(a.heard(/Hot streak/) && b.heard(/Hot streak/)); assert.equal(a.g.assist, 1);
  await h.run(S.STREAK_MS / 1000 + 1); assert.equal(h.w.pot, 0);
  await h.run(S.BET_EVERY_MS / 2000 - (h.now - 1000) / 1000 + 1);
  assert.ok(a.heard(/Side bet:/)); assert.equal(h.w.bet.need, S.betNeed(2));
  for (let i = 0; i < 4; i++) { a.l.deed(3); b.l.deed(3); await h.run(3); }
  assert.ok(a.heard(/Side bet won/)); assert.equal(a.g.stats.score, TUNE.pointsBet);
  await h.run((S.BET_EVERY_MS + S.BET_MS) / 1000 + 2); assert.ok(b.heard(/Side bet lost/));
});

test('the hub bounds what one seat can claim', () => {
  const w = M.shared.initial(); M.shared.presence(w, [{ seatId: 1, online: true }], 0);
  const st = (d, h = []) => W.encode({ scene: 1, place: 1, who: 'phil', pos: [0, 0, 0], heading: 0, act: 0 }, { h, d, c: 0, k: d });
  M.shared.reduce(w, st(500), null, { seatId: 1, now: 0 }); assert.equal(w.pot, 0, 'first sample is a baseline');
  for (let i = 1; i < 100; i++) M.shared.reduce(w, st(500 + i * 3, [i]), st(497 + i * 3), { seatId: 1, now: 10 });
  assert.ok(w.pot <= 8 && w.finds.length <= 8); assert.equal(w.backs, 0, 'nobody to back up');
  for (let i = 0; i < 200; i++) M.shared.reduce(w, st(0, [1000 + i]), st(0), { seatId: 1, now: 2000 * (i + 1) });
  assert.equal(w.finds.length, S.FINDS); assert.ok(JSON.stringify(w).length < 4000);
  M.shared.tick(w, 1e9); assert.equal(w.bet.live, false, 'no side bets alone');
  assert.equal(M.shared.tick({}, 5), false);
});

test('a failed join retries and a refusal stops', async () => {
  const l = new Link(); let n = 0;
  l.use({ onStatus() {}, now: () => 0, joinLive: async () => { n++; throw { code: 'policy' }; } });
  l.attach(() => null); await tick();
  assert.equal(l.status, 'off'); assert.ok(l.dead); l.join(); assert.equal(n, 1);
  const m = new Link(); m.attach(() => null); assert.equal(m.status, 'connecting'); m.unavailable(); assert.equal(m.status, 'off'); m.leave();
});
