// Hub rules, checkpoints, co-op and the Royal Rumble, without sockets.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as net from '../../games/shrek-2/core/net.js';
import { fresh, encode, decode, BLANK, checkpoint, complete, rate, finalScore, recordRumble, describe, createJournal, totals } from '../../games/shrek-2/core/save.js';
import { Coop, LOOKS, companion } from '../../games/shrek-2/core/coop.js';
import { Rumble, RUMBLE_HEROES } from '../../games/shrek-2/core/rumble.js';
import { Link, encodeState, readState } from '../../games/shrek-2/app/live.js';
import { Game, flush } from '../../games/shrek-2/core/game.js';
import { makeEnv, autoplay } from '../../games/shrek-2/core/autoplay.js';
import { CHAPTERS } from '../../games/shrek-2/core/chapters.js';
import { FOES, MOVES, who } from '../../games/shrek-2/core/ids.js';
import { TUNE } from '../../games/shrek-2/core/tuning.js';
import { shrek2 } from '../../services/realtime/shrek-2.mjs';

const { N, ACT } = net;
const st = (o = {}, c = {}) => encodeState({ ch: 3, scene: 1, stage: 9, look: 2, pos: [1, 0, 2], yaw: 1, ...o }, { d: 0, k: 0, w: 0, h: [], ...c });

// A stand-in hub that enforces the same validation as the real one.
function hub(seed = 5) {
  const H = { w: net.initial(seed), now: 1e6, seats: new Map(), n: 0, bad: [] };
  const present = () => net.presence(H.w, [...H.seats.values()].map(s => ({ seatId: s.id, online: true })));
  H.view = () => ({ roomId: 'r', shared: structuredClone(H.w), members: [...H.seats.values()].map(s => ({ seatId: s.id, playerId: 'p' + s.id, name: 'Guest-' + s.id, online: true, seq: s.seq, state: s.state })) });
  H.cast = () => { for (const s of H.seats.values()) s.o.onView(H.view()); };
  H.client = () => {
    const id = ++H.n;
    return { playerId: 'p' + id, now: () => H.now, onStatus() {}, async joinLive(mode, o) {
      assert.equal(mode, net.MODE); const s = { id, o, seq: 0, state: null, ev: null }; H.seats.set(id, s); present(); H.cast();
      return { view: H.view(),
        send(x) { x = JSON.parse(JSON.stringify(x)); if (!net.validState(x, s.state) || JSON.stringify(x).length > 256) { H.bad.push(x); return false; } net.reduce(H.w, x, s.state, { seatId: id, now: H.now }); s.state = x; s.seq++; return true; },
        emit(e) { if (!net.validEvent(e, s.ev)) { H.bad.push(e); return false; } s.ev = e; for (const t of H.seats.values()) if (t !== s) t.o.onEvent(e, id); return true; },
        leave() { H.seats.delete(id); present(); H.cast(); } };
    } };
  };
  H.step = ms => { H.now += ms; net.tick(H.w, H.now); H.cast(); };
  return H;
}
async function player(H, ch, o = {}) {
  const link = new Link({}), K = new Coop(link), g = new Game(makeEnv(), { headless: true, quiet: true, ...o.game });
  link.setClient(H.client()); K.bind(g, { ch: 3, rumble: o.rumble }); g.tap = e => K.tap(e);
  await g.start(ch); link.attach(); await flush(); await flush();
  return { link, K, g };
}
async function run(H, ps, sec) { for (let t = 0; t < sec; t += 0.05) { for (const p of ps) { p.g.step(0.05); await flush(); p.K.update(0.05); p.link.update(0.05); } H.step(50); } }
const field = { id: 'f', scenes: [{ id: 'a', stage: 'meadow', async run(g) { g.hero('shrek', [0, 0, 0, 0], { kit: 'auto' }); await g.brawl({ foes: [{ type: 'guard_heavy', at: [0, 0, 12], hp: 400 }], failText: 'Bonked.' }); await g.wait(100); } }] };

test('wire format is bounded and fits a sample', () => {
  assert.ok(LOOKS.length <= N.looks && Object.keys(MOVES).length < N.moves && CHAPTERS.length < 31);
  const big = encodeState({ ch: 99, scene: 99, stage: 1e9, look: 1e9, pos: [-1e9, -1e9, -1e9], yaw: 40, speed: 1e9, pose: 1e9, act: 99, move: 1e9, seq: 1e9, hp: 9 }, { d: N.max, k: N.max, w: N.max, h: Array(N.foes).fill(1e9) });
  assert.ok(net.validState(big)); assert.ok(JSON.stringify(big).length <= 256, JSON.stringify(big).length);
  assert.ok(net.validState(encodeState({ pos: [NaN, Infinity, undefined], yaw: NaN }, { d: 0, k: 0, w: 0, h: [] })));
  const s = st(); assert.deepEqual(readState(s).pos, [1, 0, 2]);
  assert.ok(!net.validState({ ...s, x: 1 })); assert.ok(!net.validState({ ...s, p: [0, 0, 0] })); assert.ok(!net.validState(st({}, { d: 1 }), st({}, { d: 2 })));
  assert.ok(!net.validState(st({}, { w: 1, h: [5] }), st({}, { w: 1, h: [9] }))); assert.ok(net.validState(st({}, { w: 2, h: [] }), st({}, { w: 1, h: [9] })));
  assert.ok(!net.validState(st({}, { h: Array(N.foes + 1).fill(0) })));
  assert.ok(net.validEvent({ n: 1, k: 0, s: 0, i: 0, v: 0 })); assert.ok(!net.validEvent({ n: 1, k: 0, s: 0, i: 0, v: 0 }, { n: 1 })); assert.ok(!net.validEvent({ n: 2, k: 9, s: 0, i: 0, v: 0 }));
  const R = shrek2(); assert.equal(R.liveModes[net.MODE].max, N.seats); assert.ok(R.slots.auto[1](BLANK)); assert.ok(R.boards[net.BOARD]({ score: 10, stats: {} })); assert.ok(!R.boards[net.BOARD]({ score: -1, stats: {} }));
});

test('deeds fill the cheer meter and grant Fairy Dust', () => {
  const w = net.initial(1); let prev = null, d = 0, now = 1000;
  const put = (o = {}) => { const s = st({}, { d, ...o }); net.reduce(w, s, prev, { seatId: 1, now }); prev = s; };
  d = 500; put(); assert.equal(w.cheer, 0, 'first sample is a baseline');
  d += 100; put(); assert.equal(w.cheer, N.maxDeed);
  put({ k: 1 }); put({ k: 2 }); assert.equal(w.cheers, 1, 'cheers are rate limited');
  for (let i = 0; i < 10; i++) { d += 6; put({ k: 2 }); }
  assert.equal(w.dust, 1); assert.equal(w.until, now + N.dustMs);
  assert.ok(!net.tick(w, now + N.dustMs - 1)); assert.ok(net.tick(w, now + N.dustMs)); assert.equal(w.cheer, 0);
});

test('rumble waves are known, bounded and deterministic', () => {
  for (let w = 0; w < N.waves; w++) for (let c = 1; c <= N.seats; c++) {
    const r = net.rumbleWave(77, w, c); assert.deepEqual(r, net.rumbleWave(77, w, c));
    assert.ok(r.length > 0 && r.length <= N.foes); for (const f of r) assert.ok(FOES.includes(f.type) && f.hp > 0 && f.hp < N.maxHit);
  }
  for (const h of RUMBLE_HEROES) assert.ok(who(h.ref).known);
});

test('the hub runs a rumble and limits damage', () => {
  const w = net.initial(3); net.presence(w, [{ seatId: 1, online: true }]); let prev = null, now = 1000;
  const put = (c = {}) => { const s = st({ ch: N.rumble }, c); net.reduce(w, s, prev, { seatId: 1, now }); prev = s; };
  put(); assert.equal(w.r.phase, 1); now += N.gatherMs; assert.ok(net.tick(w, now)); assert.equal(w.r.phase, 2);
  const hp0 = [...w.r.hp]; put({ w: w.r.round + 1 }); assert.deepEqual(w.r.hp, hp0, 'wrong round ignored');
  prev = null; let round = w.r.round;
  for (let i = 0; i < 400 && w.r.phase !== 4; i++) { now += 500; net.tick(w, now); round = w.r.round; put({ w: round, h: w.r.hp.map(() => 9999) }); }
  assert.equal(w.r.phase, 4); assert.equal(w.r.wave, N.waves - 1); assert.ok(w.r.kos[0][1] > 20);
  net.presence(w, []); net.tick(w, now); assert.ok(net.tick(w, now + N.idleMs + 1)); assert.equal(w.r.phase, 0);
  // burst limit
  const v = net.initial(3); net.presence(v, [1, 2, 3, 4, 5, 6].map(seatId => ({ seatId, online: true })));
  const all = (c) => { for (let i = 1; i <= 6; i++) net.reduce(v, st({ ch: N.rumble }, c), null, { seatId: i, now: 0 }); };
  all({}); net.tick(v, N.gatherMs); const sum = () => v.r.hp.reduce((a, b) => a + b, 0), before = sum();
  net.reduce(v, st({ ch: N.rumble }, { w: v.r.round, h: v.r.hp.map(() => 9999) }), null, { seatId: 1, now: N.gatherMs });
  assert.ok(before - sum() <= N.hitBurst);
});

test('checkpoints round-trip and stay small', () => {
  assert.deepEqual(encode(decode(BLANK)), BLANK);
  const s = fresh(); checkpoint(s, 7, 3, { score: 1234, coins: 9, time: 61.7, full: 1 }, { door: true, pick: 'left', deep: { a: 1 }, 'bad key!': 1 }, { met: 2 });
  const d = encode(s); assert.ok(net.validSave(d)); const b = decode(d);
  assert.equal(b.ch, 7); assert.equal(b.scene, 3); assert.equal(b.tally.time, 62); assert.deepEqual(b.vars, { door: true, pick: 'left' }); assert.deepEqual(b.memo, { met: 2 });
  assert.match(describe(d), /scene 4/);
  const huge = fresh(); huge.best.fill(1e9); huge.stars.fill(3); huge.coins = huge.secrets = huge.rumble = huge.wave = 1e12; for (const k in huge.tally) huge.tally[k] = 1e12;
  for (let i = 0; i < 200; i++) huge.memo['key_number_' + i] = 'x'.repeat(48);
  const e = encode(huge); assert.ok(net.validSave(e)); assert.ok(JSON.stringify(e).length < 3000);
  assert.ok(!net.validSave({ ...BLANK, m: [['v.a', '<script>']] })); assert.ok(!net.validSave({ ...BLANK, g: [9] })); assert.equal(decode({}), null);
});

test('stars and completion', () => {
  assert.equal(rate({ skipped: 1, tries: 1, flair: 10 }), 1); assert.equal(rate({ fails: TUNE.starMaxFails + 1 }), 1); assert.equal(rate({ fails: 2, tries: 2, flair: 20 }), 2); assert.equal(rate({ fails: 0, tries: 4, flair: 20 }), 2); assert.equal(rate({ fails: 0, tries: 4, flair: 32 }), 3); assert.equal(rate({ fails: 0, secrets: 1 }), 3);
  assert.equal(finalScore({ score: 100, fails: 0 }), 100 + TUNE.clearBonus + TUNE.cleanBonus);
  const s = fresh(); let r = complete(s, 0, { score: 100, coins: 5, secrets: 1, fails: 0 }, { a: 1 });
  assert.ok(r.first && r.improved); assert.equal(s.ch, 1); assert.equal(s.stars[0], 3);
  r = complete(s, 0, { score: 0, fails: 5 }, {}); assert.ok(!r.improved); assert.equal(s.stars[0], 3); assert.equal(totals(s).done, 1);
  assert.ok(complete(s, CHAPTERS.length - 1, { score: 1 }, {}).last); assert.equal(s.ch, CHAPTERS.length - 1);
  assert.ok(recordRumble(s, 900, 4).improved); assert.ok(!recordRumble(s, 100, 2).improved); assert.equal(s.wave, 4);
});

test('the journal recovers an interrupted write but never overrides other progress', () => {
  const at = c => encode(checkpoint(fresh(), c, 0, {}, {}, {}));
  const inner = data => ({ data, got: [], checkpoint(d) { this.got.push(d); }, start() {}, finish() {}, hold() {}, menu() {}, mount(o) { this.o = o; } });
  let note = null; const io = { read: () => note, write: n => { note = n; } };
  let a = inner(at(1)), J = createJournal(a, io); J.mount({ apply() {} }); a.o.ready({}); J.checkpoint(at(2), { x: 1 });
  assert.equal(a.got.length, 1);
  a = inner(at(1)); J = createJournal(a, io); assert.equal(J.data.c, 2); assert.deepEqual(J.extra, { x: 1 });
  J.mount({ apply() {} }); a.o.ready({}); assert.equal(a.got[0].c, 2);
  a = inner(at(9)); J = createJournal(a, io); assert.equal(J.data.c, 9, 'another device wins');
  J.mount({ apply() {} }); a.o.ready({}); a.o.apply(BLANK, true); assert.equal(note, null, 'reset clears the note');
  J = createJournal({ data: BLANK, checkpoint() {} }, io); J.checkpoint(at(4)); J = createJournal({ data: BLANK, checkpoint() {} }, io); assert.equal(J.data.c, 4, 'works without the store');
});

test('companions never double the hero', () => {
  const c = companion('shrek:ogre', new Set(['shrek', 'donkey']), { height: 2.15 }, 2); assert.ok(!/shrek|donkey/.test(c));
  assert.equal(companion('puss:boots', new Set(['shrek']), { height: 2 }, 1), 'puss:boots');
  assert.ok(who(companion('shrek:ogre', new Set(['gingy']), { height: 0.32 }, 1)).height < 1.3);
});

test('two travellers share a scene, blows, cheers and a rescue', async () => {
  const H = hub(), A = await player(H, field), B = await player(H, field);
  await run(H, [A, B], 1);
  assert.equal(A.g.peers.size, 1); const seen = [...A.g.peers.values()][0]; assert.notEqual(seen.char, 'shrek');
  const fa = A.g.play.foes[0], fb = B.g.play.foes[0];
  A.g.play.damage(fa, 100, A.g.player); await run(H, [A, B], 0.6);
  assert.ok(fb.hp < fb.maxHp, 'blow shared'); assert.ok(Math.abs(fa.hp - fb.hp) < 5, 'and not echoed');
  B.g.play.knockOut(B.g.player, fb); assert.equal(B.g.state, 'play'); assert.ok(B.K.down);
  await run(H, [A, B], 0.5); assert.equal([...A.link.peers.values()][0].act, ACT.DOWN);
  assert.ok(A.K.cheer()); assert.ok(!A.K.cheer(), 'cooldown'); await run(H, [A, B], 0.3);
  assert.ok(B.g.player.alive); assert.equal(B.K.down, null);
  for (let i = 0; i < 8; i++) { A.link.deed(6); await run(H, [A, B], 0.2); }
  assert.ok(B.K.dustLeft > 0); assert.equal(B.g.play.boost.dealt, TUNE.dustDealtMul);
  await run(H, [A, B], N.dustMs / 1000 + 0.5); assert.equal(B.g.play.boost.dealt, 1);
  assert.ok(A.K.gesture(0)); await run(H, [A, B], 0.4); assert.ok(B.K.feed.some(f => /waves/.test(f.text)));
  B.g.play.knockOut(B.g.player, fb); await run(H, [A, B], TUNE.rescueWaitSec + 0.5); assert.equal(B.g.state, 'failed');
  A.link.leave(); await run(H, [B], 0.2); assert.equal(B.g.peers.size, 0);
  assert.deepEqual(H.bad, []);
});

test('alone, a knockout fails at once', async () => {
  const H = hub(), A = await player(H, field); await run(H, [A], 0.5);
  A.g.play.knockOut(A.g.player, A.g.play.foes[0]); assert.equal(A.g.state, 'failed'); A.link.leave();
});

test('the rumble can be won alone', async () => {
  const r = await autoplay('rumble', { quick: true, limit: 200 }); assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done');
});

test('two players fight one rumble and carry on after a drop', async () => {
  const H = hub(), ra = new Rumble({ hero: 0 }), rb = new Rumble({ hero: 1 });
  const A = await player(H, ra.chapter(), { rumble: ra }), B = await player(H, rb.chapter(), { rumble: rb });
  await run(H, [A, B], N.gatherMs / 1000 + 1);
  assert.ok(ra.shared && rb.shared); assert.equal(ra.round, rb.round); assert.equal(H.w.r.crew, 2); assert.equal(ra.slots.length, rb.slots.length);
  A.g.play.damage(ra.slots[0].a, 9999, A.g.player); await run(H, [A, B], 0.6);
  assert.ok(ra.slots[0].out && rb.slots[0].out, 'shared knockout');
  B.g.play.knockOut(B.g.player, rb.slots[1].a); await run(H, [A, B], TUNE.rumbleDownSec + 0.5); assert.ok(B.g.player.alive);
  for (let i = 0; i < 100 && ra.cleared < 1; i++) { for (const s of ra.slots) if (s.a?.alive) A.g.play.damage(s.a, 60, A.g.player); await run(H, [A, B], 0.5); }
  await run(H, [A, B], 0.3); assert.equal(ra.cleared, 1); assert.equal(rb.cleared, 1);
  B.link.leave(); await run(H, [A, B], N.gatherMs / 1000 + 1);
  assert.ok(!rb.shared); assert.equal(rb.wave, 1); assert.ok(rb.slots.length > 0);
  assert.deepEqual(H.bad, []); A.link.leave();
});
