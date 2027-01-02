import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../games/shrek-the-third/core/net.js';
import * as S from '../../games/shrek-the-third/core/save.js';
import { PartySession, BrawlSession, RushSession } from '../../games/shrek-the-third/core/session.js';
import { Game, flush } from '../../games/shrek-the-third/core/game.js';
import { makeEnv, autoplay } from '../../games/shrek-the-third/core/headless.js';
import { loadChapter } from '../../games/shrek-the-third/core/registry.js';
import { CHAPTERS } from '../../games/shrek-the-third/core/chapters.js';
import { LIVE } from '../../games/shrek-the-third/play/modes.js';

const VALID = { [N.PARTY]: N.validParty, [N.BRAWL]: N.validBrawl, [N.RUSH]: N.validRush };
const pose = N.packPose([0, 0, 0, 0, 0, 0, 0, 1, 0]);
const game = o => new Game(makeEnv(), { headless: true, quiet: true, auto: true, ...o });

// A tiny stand-in for the hub, with coalescing.
function room(rules, valid) {
  const R = { w: rules.initial(7), seats: new Map(), now: 100000 };
  const presence = () => rules.presence(R.w, [...R.seats.keys()].map(seatId => ({ seatId, online: true })), R.now);
  const clone = v => JSON.parse(JSON.stringify(v));
  R.join = (id, s) => { R.seats.set(id, { s, seq: 0, state: null, pend: null }); presence(); s.goLive(id, clone(R.w), null); };
  R.step = dt => {
    R.now += dt * 1000;
    for (const m of R.seats.values()) m.s.update(dt, R.now, st => { m.pend = clone(st); return true; });
    for (const [id, m] of R.seats) if (m.pend) { assert.ok(valid(m.pend, m.state), JSON.stringify(m.pend)); assert.ok(JSON.stringify(m.pend).length <= 256); R.w = rules.reduce(R.w, m.pend, m.state, { seatId: id, now: R.now }); m.state = m.pend; m.pend = null; m.seq++; }
    rules.tick(R.w, R.now);
    for (const [id, m] of R.seats) m.s.sync(clone(R.w), [...R.seats].filter(([o]) => o !== id).map(([o, x]) => ({ seatId: o, name: 'P' + o, seq: x.seq, state: x.state })), R.now, m.state);
  };
  return R;
}
async function run(pairs, sec, R, until) {
  const dt = 1 / 20;
  for (let t = 0; t < sec; t += dt) { for (const [s, g] of pairs) { g.step(dt); if (!R) s.update(dt); } await flush(); R?.step(dt); if (until?.()) return true; }
  return !until;
}
async function arena(C, place, on = {}, o = {}) { const s = new C(on, { place, ...o }), g = game(); s.bind(g); await g.start(s.chapter()); return [s, g]; }

test('validators reject junk', () => {
  for (const v of Object.values(VALID)) for (const j of [null, 1, 'x', [], {}, { r: 0 }]) assert.equal(v(j, null), false);
  const p = { k: 3, m: 5, p: pose, f: 0, c: 5, o: 1 };
  assert.ok(N.validParty(p, null)); assert.ok(!N.validParty({ ...p, c: 4 }, p)); assert.ok(!N.validParty({ ...p, x: 1 }, null));
  assert.ok(!N.validBrawl({ r: 1, p: pose, f: 0, n: 1, h: [99, 5] }, null));
  assert.ok(!N.validRush({ r: 1, p: pose, f: 0, n: 1, g: [0] }, null));
  assert.ok(N.validEvent({ n: 2, k: 0 }, { n: 1, k: 0 })); assert.ok(!N.validEvent({ n: 1, k: 0 }, { n: 1, k: 0 }));
});
test('party spirit is rate limited and triggers power', () => {
  const h = new N.LocalHub(N.party), st = c => ({ k: 0, m: 0, p: pose, f: 0, c, o: 0 });
  h.send(st(0), 0); h.send(st(1000), 100); assert.equal(h.w.spirit, N.NET.spiritBurst);
  h.send(st(2000), 60000); assert.equal(h.w.powers, 1); assert.ok(h.tick(60000 + N.NET.powerMs));
});
test('brawl and rush batches count once', () => {
  const h = new N.LocalHub(N.brawl), st = (n, hits) => ({ r: 1, p: pose, f: 0, n, h: hits });
  h.send(st(0, []), 0); h.send(st(1, [0, 300]), 100); h.send(st(1, [0, 300]), 200); assert.equal(h.w.foes[0], 700);
  const r = new N.LocalHub(N.rush), rs = (n, g) => ({ r: 1, p: pose, f: 0, n, g });
  r.send(rs(0, []), 0); r.tick(N.NET.rushReadyMs); r.send(rs(1, [0, 0]), 5000); const got = r.w.seats[1].s; assert.ok(got > 0);
  r.send(rs(2, [0, 0]), 9000); assert.equal(r.w.seats[1].s, got);
});
test('saves round-trip and stay valid', () => {
  assert.equal(CHAPTERS.length, N.CHAPTER_COUNT);
  let d = N.blankSave(); assert.ok(N.validSave(d)); assert.ok(!S.started(d));
  d = S.mark(d, 3, 2, { vars: { a: 1, f() {}, big: 'x'.repeat(200) }, carry: { c: true }, stats: { score: 50 }, from: 0, skips: 1, ranked: true, found: ['a:b'] });
  assert.ok(N.validSave(d)); const r = S.resume(d, 3, 2); assert.deepEqual(r.vars, { a: 1 }); assert.equal(r.stats.score, 50); assert.ok(r.ranked);
  const huge = Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['k' + i, 'y'.repeat(70)]));
  assert.ok(N.validSave(S.mark(d, 3, 2, { vars: huge, carry: huge })));
  const t = S.tally({ score: 3000, falls: 0, secrets: 1 }, { id: 'x', beats: 3 }); assert.equal(t.stars, 3);
  d = S.complete(d, 3, t, { carry: { c: 1 }, fresh: 1 }); assert.ok(N.validSave(d)); assert.equal(d.ch, 4); assert.equal(S.cleared(d), 1);
});
test('offline brawl clears a wave', async () => {
  let waves = 0; const pr = await arena(BrawlSession, LIVE.brawl, { wave: () => waves++ });
  assert.ok(await run([pr], 150, null, () => waves > 0)); assert.deepEqual(pr[1].errors, []);
});
test('offline rush finishes a round', async () => {
  let out = -1; const pr = await arena(RushSession, LIVE.rush, { over: s => { out = s; } });
  assert.ok(await run([pr], 110, null, () => out >= 0)); assert.ok(out > 5, 'score ' + out); assert.equal(pr[0].table().length, 3);
});
test('two players share a brawl', async () => {
  const a = await arena(BrawlSession, LIVE.brawl), b = await arena(BrawlSession, LIVE.brawl, {}, { who: 1 }), R = room(N.brawl, N.validBrawl);
  R.join(1, a[0]); R.join(2, b[0]);
  assert.ok(await run([a, b], 150, R, () => R.w.ph === 2));
  assert.ok(R.w.seats[1].kos + R.w.seats[2].kos > 0); assert.equal(a[0].bodies.length, 1);
  a[0].goOffline(); await run([a], 1); assert.equal(a[1].state, 'play');
});
test('two players share a rush', async () => {
  const a = await arena(RushSession, LIVE.rush), b = await arena(RushSession, LIVE.rush, {}, { who: 2 }), R = room(N.rush, N.validRush);
  R.join(1, a[0]); R.join(2, b[0]); await run([a, b], 20, R);
  assert.ok(R.w.seats[1].s > 0 && R.w.seats[2].s > 0); assert.equal(a[0].score, R.w.seats[1].s);
});
test('party members see and help each other', async () => {
  const ch = await loadChapter('meadow'), R = room(N.party, N.validParty), mk = async () => { const s = new PartySession({}), g = game({ auto: false }); s.bind(g, 0); await g.start(ch, 1); return [s, g]; };
  const a = await mk(), b = await mk(); R.join(1, a[0]); R.join(2, b[0]); await run([a, b], 1, R);
  assert.equal(a[0].bodies.length, 1); assert.notEqual(a[0].bodies[0].target.cast, 'shrek');
  a[1].play.ko(a[1].player); assert.equal(a[1].state, 'play'); assert.ok(a[1].player.alive);
  const foe = b[1].play.enemies[0], hp = foe.hp; a[1].play.ko(a[1].play.enemies[0], a[1].player); await run([a, b], 0.5, R); assert.ok(foe.hp < hp);
});
test('autoplay completes the test chapter', async () => { const r = await autoplay('meadow'); assert.equal(r.state, 'done'); assert.deepEqual(r.warnings, []); });
