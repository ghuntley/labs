import test from 'node:test';
import assert from 'node:assert/strict';
import * as cup from '../../games/just-send-it/js/cup.js';
import { justSendIt } from '../../services/realtime/just-send-it.mjs';
import { createRace, tick, summary, skipTo } from '../../games/just-send-it/js/race.js';
import { encode, callsign, Live, Peer, MODE, BOARD } from '../../games/just-send-it/js/net.js';
import { placeAt, POSES } from '../../games/just-send-it/js/sim.js';
import { fresh, valid, settle, CAPS, medalCount, unlocked, format } from '../../games/just-send-it/js/records.js';
import { MEDALS, SKINS, EMOTES } from '../../games/just-send-it/js/content.js';
import { T } from '../../games/just-send-it/js/tuning.js';

const { CUP } = cup;
const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const rules = justSendIt(exact, integer);

const pose = (o = {}) => ({ r: 0, d: 0, x: 0, y: 0, v: 200, a: 0, n: 0, p: 0, k: 0, g: 0, b: 0, f: 0, o: 77, e: 0, ...o });
function room(n = 2) {
  const w = cup.initial(1), R = { w, now: 1e12, seats: [], prev: {} };
  R.join = id => { R.seats.push({ seatId: id, online: true }); cup.presence(w, R.seats, R.now); };
  R.leave = id => { R.seats = R.seats.filter(s => s.seatId !== id); cup.presence(w, R.seats, R.now); };
  R.send = (id, o) => { const s = pose({ r: w.round, o: w.seed, ...o }); assert.ok(cup.validPose(s, R.prev[id]), JSON.stringify(s)); cup.reduce(w, s, R.prev[id], { seatId: id, now: R.now }); R.prev[id] = s; };
  R.wait = ms => { R.now += ms; cup.tick(w, R.now); };
  for (let i = 1; i <= n; i++) { R.join(i); R.send(i, { r: 0, o: 100 + i, e: -2000 }); }
  return R;
}

test('poses are closed, bounded, small and move forward', () => {
  const max = { r: 1e9, d: cup.MAX_S * 10, x: -1500, y: -3000, v: 800, a: 31, n: 5000, p: CUP.maxScore, k: 15, g: 8, b: 500, f: 1, o: 2 ** 32 - 1, e: CUP.raceMs };
  assert.ok(cup.validPose(max)); assert.ok(JSON.stringify(max).length <= 256);
  assert.ok(POSES.length <= 32 && SKINS.length <= 16 && T.maxScore === CUP.maxScore);
  for (const k in max) { const { [k]: _, ...rest } = max; assert.ok(!cup.validPose(rest)); for (const bad of [null, '1', 0.5, 1e12]) assert.ok(!cup.validPose({ ...max, [k]: bad }), k); }
  assert.ok(!cup.validPose({ ...max, extra: 1 })); assert.ok(!cup.validPose(null)); assert.ok(!cup.validPose([]));
  const a = pose({ r: 3, n: 5, p: 100 });
  assert.ok(!cup.validPose({ ...a, p: 50 }, a)); assert.ok(!cup.validPose({ ...a, r: 2 }, a)); assert.ok(cup.validPose({ ...a, r: 4, p: 0, n: 0 }, a));
  assert.ok(cup.validEmote({ n: 1, k: EMOTES.length - 1 })); assert.ok(!cup.validEmote({ n: 1, k: 0 }, { n: 1, k: 0 })); assert.ok(!cup.validEmote({ n: 2, k: 9 }));
});

test('real encoded poses from a whole race always validate', () => {
  const race = createRace({ seed: 2 ** 32 - 5, auto: { skill: 0.6, dither: 0.3 }, bots: 1 });
  let prev = null, i = 0;
  while (!race.over) { tick(race, T.stepSec); race.events.length = 0; if (i++ % 20 === 0 || race.over) { const s = encode(race, 1); assert.ok(cup.validPose(s, prev), JSON.stringify(s)); prev = s; } }
});

test('the founder’s race is adopted and others join it', () => {
  const R = room(3);
  assert.equal(R.w.seed, 101); assert.equal(R.w.round, 1); assert.equal(R.w.rows.length, 3);
  assert.equal(R.w.startAt, R.now + 2000);
  assert.equal(R.w.boss.max, cup.bossSize(3));
});

test('scores and distance are capped by elapsed time', () => {
  const R = room(); R.wait(12000);
  R.send(1, { p: CUP.maxScore, d: 30000, f: 1 });
  const row = R.w.rows[0];
  assert.ok(row.p <= CUP.scoreSlack + 10 * CUP.scorePerSec); assert.ok(row.d < 10000); assert.equal(row.f, 0);
});

test('an honest expert run is never clipped by the caps', () => {
  const R = room(1); R.wait(2000);
  const race = createRace({ seed: 101, auto: { skill: 1, dither: 0 }, bots: 0, countdown: 0 });
  let i = 0;
  while (!race.over) { tick(race, T.stepSec); for (const e of race.events) if (e.type === 'goldTry') R.g = e.thing.i + 1; race.events.length = 0; R.now += 1000 / 60;
    if (i++ % 6 === 0 || race.over) { R.send(1, { ...encode(race, 1, R.g ?? 0), e: 0 }); R.g = 0; assert.equal(R.w.rows[0].p, race.me.score); } }
  assert.equal(R.w.rows[0].f, 1);
  assert.ok(R.w.crowns.filter(Boolean).length >= 6);
});

test('crowns go to the first racer there', () => {
  const R = room(); R.wait(22000);
  R.send(2, { d: 100, g: 1 }); assert.equal(R.w.crowns[0], 0, 'too far away to claim');
  R.send(2, { d: CUP.crowns[0] * 10, g: 1 }); R.send(1, { d: CUP.crowns[0] * 10, g: 1 });
  assert.equal(R.w.crowns[0], 2);
});

test('everyone wears down the same cloud', () => {
  const R = room(); R.wait(100000);
  const d = (CUP.legM * 3 + 200) * 10;
  R.send(1, { d, b: 2 }); assert.equal(R.w.boss.hp, R.w.boss.max - 2);
  R.send(1, { d, b: 2 }); assert.equal(R.w.boss.hp, R.w.boss.max - 2, 'repeats are idempotent');
  for (let i = 1; i < 20; i++) { R.send(1, { d, b: 2 + i * 2 }); R.send(2, { d, b: i * 2 }); }
  assert.equal(R.w.boss.hp, 0); assert.ok(R.w.boss.by);
});

test('rounds close after the finish and roll into the next', () => {
  const R = room(); R.wait(112000);
  const d = CUP.finishM * 10;
  R.send(1, { d, f: 1, p: 5000 });
  assert.equal(R.w.endAt, R.now + CUP.afterFirstMs);
  R.join(3); R.send(3, { r: 0, o: 5, e: 0 }); assert.ok(!R.w.rows.some(r => r.id === 3), 'no drop-ins at the death');
  R.send(2, { d, f: 1, p: 4000 }); R.wait(2000); assert.ok(R.w.closed);
  R.wait(CUP.podiumMs); assert.equal(R.w.round, 2); assert.ok(!R.w.closed); assert.notEqual(R.w.seed, 101);
  R.send(1, { p: 0 }); R.send(3, { r: 0, o: 5, e: 0 });
  assert.equal(R.w.round, 2); assert.equal(R.w.rows.length, 2);
});

test('late joiners are flagged, leavers vanish, returners keep their score', () => {
  const R = room(); R.wait(40000);
  R.send(2, { d: 8000, p: 6000 });
  R.join(3); R.send(3, { r: 0, o: 9, e: -2500 }); assert.equal(R.w.rows.find(r => r.id === 3).late, 1);
  R.leave(2); assert.ok(!R.w.rows.some(r => r.id === 2));
  R.wait(10000); R.join(4); R.send(4, { r: 0, o: 101, e: 38000, d: 8000, p: 6000 });
  const back = R.w.rows.find(r => r.id === 4); assert.equal(back.p, 6000); assert.equal(back.late, 0);
});

test('an abandoned room takes the next racer’s seed; a finished field can go again at once', () => {
  const R = room(1); R.wait(30000); R.join(2); R.leave(1); R.send(2, { r: 0, o: 555, e: 0 }); assert.equal(R.w.seed, 555);
  R.wait(120000); R.send(2, { d: CUP.finishM * 10, f: 1 }); R.wait(2000); assert.ok(R.w.closed);
  R.send(2, { r: 0, o: 555, e: CUP.raceMs }); assert.ok(!R.w.closed); assert.equal(R.w.rows.length, 1); assert.ok(R.w.startAt > R.now);
});

test('shared state stays small with a full, churning room', () => {
  const R = room(8); R.wait(100000);
  for (let i = 1; i <= 8; i++) R.send(i, { d: CUP.finishM * 10, f: 1, p: 99999 });
  assert.ok(JSON.stringify(R.w).length < 2500);
});

// ---- client against an in-memory hub
function hub() {
  const H = { now: 5e6, w: cup.initial(3), seats: new Map(), next: 1 };
  const view = () => ({ roomId: 'room', shared: structuredClone(H.w), members: [...H.seats.values()].map(s => ({ seatId: s.id, name: `Guest-00${s.id}AFFFF`, online: true, seq: s.seq, state: s.state })) });
  H.push = () => { for (const s of [...H.seats.values()]) s.opts.onView(view()); };
  const presence = () => cup.presence(H.w, [...H.seats.keys()].map(seatId => ({ seatId, online: true })), H.now);
  H.client = () => ({
    now: () => H.now, onStatus(f) { f('online'); },
    async joinLive(mode, opts) {
      assert.equal(mode, MODE);
      const s = { id: H.next++, opts, seq: 0, state: null }; H.seats.set(s.id, s); presence();
      return { seatId: s.id, view: view(),
        send(st) { assert.ok(cup.validPose(st, s.state)); cup.reduce(H.w, st, s.state, { seatId: s.id, now: H.now }); s.state = st; s.seq++; return true; },
        emit(e) { for (const o of H.seats.values()) if (o !== s) o.opts.onEvent(e, s.id); return true; },
        leave() { H.seats.delete(s.id); presence(); opts.onClose('left'); H.push(); } };
    },
  });
  return H;
}
function player(H, seed) {
  const P = { race: createRace({ seed, bots: 5, auto: { skill: 0.9, dither: 0 } }), toasts: [], emotes: [], closed: 0 };
  P.live = new Live(H.client(), { race: () => P.race,
    adopt: ({ seed, t, s, late }) => { P.race = createRace({ seed, bots: 5, auto: { skill: 0.9, dither: 0 } }); P.race.t = t; P.race.late = late; if (t > 1.5) skipTo(P.race, t, s); return P.race; },
    toast: m => P.toasts.push(m), emote: (p, k) => P.emotes.push(k), closed: () => P.closed++ });
  return P;
}
const flush = () => new Promise(r => setImmediate(r));
function spin(H, ps, sec) { for (let i = 0; i < sec * 10; i++) { H.now += 100; cup.tick(H.w, H.now); for (const p of ps) { if (!p.idle) for (let k = 0; k < 6; k++) tick(p.race, T.stepSec); p.race.events.length = 0; p.live.update(0.1); } H.push(); } }

test('two clients share a race, see each other, trade cheers and survive a pause', async () => {
  const H = hub(), A = player(H, 11), B = player(H, 22);
  A.live.play(); await flush(); spin(H, [A], 1);
  assert.equal(A.live.state, 'live'); assert.equal(H.w.seed, 11);
  B.live.play(); await flush(); spin(H, [A, B], 6);
  assert.equal(B.race.seed, 11); assert.ok(Math.abs(A.race.t - B.race.t) < 0.5);
  assert.equal(A.race.peers.length, 1); assert.ok(A.race.peers[0].ready); assert.ok(Math.abs(A.race.peers[0].s - B.race.me.s) < 15);
  assert.ok(A.live.emote(2)); assert.deepEqual(B.emotes, [2]);
  const kept = B.race; B.live.leave(); B.idle = true; assert.equal(B.race.referee, null);
  spin(H, [A, B], 1); assert.equal(A.race.peers.length, 0);
  B.idle = false; B.live.play(); await flush(); spin(H, [A, B], 1);
  assert.equal(B.race, kept); assert.ok(B.race.referee); assert.equal(A.race.peers.length, 1);
});

test('a crown claimed through the hub is paid once', async () => {
  const H = hub(), A = player(H, 11); A.live.play(); await flush(); spin(H, [A], 3.2);
  const g = A.race.course.crowns[0];
  H.now += 20000; A.race.t += 20; placeAt(A.race.me, g.s - 30); A.race.me.x = g.x;
  spin(H, [A], 3);
  assert.equal(H.w.crowns[0], 1); assert.equal(A.race.me.stats.crowns, 1); assert.equal(A.race.crowns[0], 'me');
});

test('after finishing, both players queue into the next round together', async () => {
  const H = hub(), A = player(H, 11), B = player(H, 22);
  A.live.play(); await flush(); spin(H, [A], 0.5); B.live.play(); await flush(); spin(H, [A, B], 4);
  H.now += 110000;
  for (const p of [A, B]) { p.race.t += 110; placeAt(p.race.me, p.race.course.length - 10); }
  spin(H, [A, B], 4);
  assert.ok(H.w.closed); assert.equal(A.closed, 1); assert.equal(summary(A.race).table.filter(r => r.remote).length, 1);
  A.idle = B.idle = true;
  A.live.again(); B.live.again(); spin(H, [A, B], 1);
  assert.equal(H.w.round, 2); assert.equal(A.race.seed, H.w.seed); assert.equal(B.race.seed, H.w.seed);
  assert.ok(A.race.referee && B.race.referee);
});

test('failed admission backs off and fatal refusals stop', async () => {
  let tries = 0;
  const mk = code => new Live({ now: Date.now, onStatus() {}, joinLive: async () => { tries++; throw { code }; } }, { race: () => null });
  const a = mk('busy'); a.play(); await flush(); assert.equal(a.state, 'offline'); assert.equal(tries, 1); a.leave(); assert.equal(a.state, 'off');
  const b = mk('policy'); b.play(); await flush(); b.play(); await flush(); assert.equal(tries, 2);
});

test('peers interpolate and guests get friendly names', () => {
  const p = new Peer({ seatId: 2, name: 'Guest-ABCD1234' });
  assert.match(p.name, /^[A-Z][a-z]+ [A-Z][a-z]+$/); assert.equal(callsign('Robin'), 'Robin');
  p.push({ seq: 1, state: pose({ d: 0 }) }, 0, 0); p.push({ seq: 2, state: pose({ d: 100, n: 1 }) }, 0.1, 5);
  p.update(0.18, 0.016); assert.ok(Math.abs(p.s - 5) < 0.01); assert.equal(p.sentAt, 5);
});

test('records: client and server agree, medals unlock the crew', () => {
  const server = rules.slots.auto[1];
  const full = { ...CAPS };
  for (const d of [fresh(), full]) { assert.ok(valid(d)); assert.ok(server(d)); }
  for (const bad of [null, [], {}, { ...fresh(), x: 1 }, { ...fresh(), wins: 1 }, ...Object.keys(CAPS).flatMap(k => [-1, 0.5, '1', CAPS[k] + 1].map(v => ({ ...fresh(), [k]: v })))]) { assert.ok(!valid(bad)); assert.ok(!server(bad)); }
  assert.equal(2 ** MEDALS.length - 1, CAPS.medals);
  const run = { ...summary(createRace({ seed: 1, bots: 1 })), finished: true, place: 1, score: 50000, fearless: 20, chains: 20, bestMult: 4, fulls: 2, stalls: 0, buttons: 2, boss: true, sends: 40, bestCombo: 30, crowns: 3 };
  const res = settle(fresh(), run);
  assert.ok(valid(res.next) && server(res.next)); assert.ok(res.best); assert.equal(res.next.wins, 1);
  assert.equal(medalCount(res.next), MEDALS.length - 1); assert.ok(SKINS.every((_, i) => unlocked(res.next, i)));
  assert.equal(settle(res.next, run).earned.length, 0);
  assert.match(format.describe(res.next), /50,000/);
  assert.ok(rules.boards[BOARD]({ score: 1234, stats: {} })); assert.ok(!rules.boards[BOARD]({ score: CUP.maxScore + 1, stats: {} })); assert.ok(!rules.boards[BOARD]({ score: 1, stats: { a: 1 } }));
});
