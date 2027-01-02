import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../../games/the-matrix/core/net.js';
import { LinkSession, SparSession, SiegeSession, poseOf, lookOf, CLIP_IDS, LOOKS_IX } from '../../games/the-matrix/core/arena.js';
import * as siegeKit from '../../games/the-matrix/combat/siege.js';
import { CHAPTERS } from '../../games/the-matrix/core/chapters.js';
import { Game, flush } from '../../games/the-matrix/core/game.js';
import { makeEnv } from '../../games/the-matrix/core/headless.js';

const P = N.packPose([0, 0, 0, 0, 0, 0, 0, 0, 0]);
const size = s => Buffer.byteLength(JSON.stringify(s));

// An in-memory hub joining several sessions.
function hub(rules, valid, sessions) {
  const H = { now: 10000, w: rules.initial(7), st: {} };
  const seats = sessions.map((_, i) => ({ seatId: i + 1, online: true }));
  rules.presence(H.w, seats, H.now);
  sessions.forEach((s, i) => s.goLive(i + 1, structuredClone(H.w)));
  H.step = async (n = 1) => {
    for (let k = 0; k < n; k++) {
      H.now += 1000 / 30;
      for (const [i, s] of sessions.entries()) {
        s.g.step(1 / 30); await flush();
        s.update(1 / 30, H.now, st => { assert.ok(valid(st, H.st[i + 1]), JSON.stringify(st)); assert.ok(size(st) <= 256); H.w = rules.reduce(H.w, st, H.st[i + 1], { seatId: i + 1, now: H.now }); H.st[i + 1] = st; s.out.ack = st.n; });
      }
      rules.tick(H.w, H.now);
      if (k % 3 === 0) sessions.forEach((s, i) => s.sync(structuredClone(H.w), sessions.map((_, j) => ({ seatId: j + 1, name: 'P' + j, seq: k + H.now, state: H.st[j + 1] })).filter(m => m.seatId !== i + 1 && m.state), H.now));
    }
  };
  return H;
}
async function host(s, ch, o = {}) { const g = new Game(makeEnv(), { headless: true, quiet: true, ...o }); s.bind(g, 3); await g.start(ch); return g; }
const fightCh = { id: 't', lines: {}, beats: [{ id: 'a', set: 'construct', async run(g) { g.hero('neo', 'start', { kit: 'awakened' }); await g.fight({ foes: [{ type: 'heavy', at: 'a', hp: 400 }, { type: 'heavy', at: 'b', hp: 400 }] }); await g.wait(100); } }] };

test('wire formats fit and reject junk', () => {
  assert.equal(N.CHAPTERS_N, CHAPTERS.length); assert.ok(CLIP_IDS.length < 1023); assert.ok(LOOKS_IX.length <= 64);
  const big = N.packPose(Array(9).fill(-1e9)), h = Array(12).fill(0).map((_, i) => (i % 2 ? 5000 : 255));
  const s = { k: 2047, m: 2 ** 31, p: big, f: 127, c: N.NET.maxCount, n: 1e9, h };
  assert.ok(N.validLink(s)); assert.ok(size(s) <= 256, size(s));
  assert.ok(!N.validLink({ ...s, x: 1 })); assert.ok(!N.validLink({ ...s, h: [1] })); assert.ok(!N.validLink({ ...s, c: 5 }, s));
  assert.ok(!N.validArena({ r: 0, p: [1], f: 0, n: 0, h: [] })); assert.ok(!N.validEvent({ n: 1, k: 99 })); assert.ok(!N.validEvent({ n: 1, k: 0 }, { n: 1 }));
  assert.ok(N.validSave(N.blankSave())); assert.ok(!N.validSave({ ...N.blankSave(), g: '9' })); assert.ok(size(N.blankSave()) < 3000);
  assert.equal(poseOf(null).length, 9);
});

test('broadcast: charge is rate limited and triggers a surge', () => {
  const w = N.link.initial(); N.link.presence(w, [{ seatId: 1, online: true }]);
  let prev = { k: 1, m: 1, p: P, f: 0, c: 0, n: 0, h: [] }; N.link.reduce(w, prev, null, { seatId: 1, now: 0 });
  const put = (o, now) => { const s = { ...prev, ...o }; N.link.reduce(w, s, prev, { seatId: 1, now }); prev = s; };
  put({ c: 100000 }, 0); assert.equal(w.charge, N.NET.chargeBurst);
  put({ c: 200000 }, 10000); assert.equal(w.surges, 1); assert.ok(w.until);
  assert.ok(N.link.tick(w, 10000 + N.NET.surgeMs)); assert.equal(w.until, 0);
  put({ n: 1, h: [3, 400] }, 30000); put({ n: 1, h: [3, 400] }, 30100); assert.equal(w.seats[1].d[3], 400);
  put({ k: 2 }, 30200); assert.deepEqual(w.seats[1].d, {});
});

test('broadcast: partners see each other and share damage', async () => {
  const a = new LinkSession(), b = new LinkSession();
  const ga = await host(a, fightCh), gb = await host(b, fightCh);
  const H = hub(N.link, N.validLink, [a, b]); await H.step(20);
  const body = [...gb.remotes.values()][0]; assert.ok(body); assert.notEqual(body.cast, 'neo');
  const fa = ga.combat.enc.list[0], fb = gb.combat.enc.list[0], before = fb.hp;
  ga.combat.damage(fa, 100, ga.player); await H.step(20);
  assert.ok(fb.hp < before, 'shared damage landed');
  assert.ok(fa.hp > 0 && Math.abs(fa.hp - (fa.maxHp - 100)) < 60, 'no echo');
  // rescue once per beat
  gb.combat.kill(gb.player, fb); assert.equal(gb.state, 'play'); assert.ok(gb.player.alive);
});

test('sparring: hub runs rounds to a winner', async () => {
  const a = new SparSession({}, { who: 0 }), b = new SparSession({}, { who: 0 });
  let result; a.on = { match: w => (result = w) };
  const ga = await host(a, a.chapter('dojo')), gb = await host(b, b.chapter('dojo'));
  const H = hub(N.spar, N.validArena, [a, b]); await H.step(15);
  assert.equal(H.w.ph, 1); assert.ok(a.foe && b.foe); assert.notEqual(a.foe.cast, ga.player.cast);
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 300 && H.w.ph !== 2; i++) await H.step(1); await H.step(5); assert.equal(H.w.ph, 2);
    for (let i = 0; i < 120 && H.w.ph === 2; i++) { ga.event('hit', { target: a.foe, src: ga.player, dmg: 40 }); await H.step(10); }
    assert.ok(H.w.ph >= 3);
  }
  assert.equal(H.w.ph, 4); assert.equal(result, true); assert.ok(gb.player.hp <= 1);
});

test('sparring alone gives a training partner', async () => {
  const a = new SparSession(); const g = await host(a, a.chapter('dojo'));
  for (let i = 0; i < 90; i++) { g.step(1 / 30); await flush(); a.update(1 / 30); }
  assert.ok(a.bot && a.bot.alive);
});

test('siege: shared foes fall for everyone and waves advance', async () => {
  const a = new SiegeSession({}, { help: siegeKit }), b = new SiegeSession({}, { who: 1, help: siegeKit });
  const ga = await host(a, a.chapter('construct')); await host(b, b.chapter('construct'));
  const H = hub(N.siege, N.validArena, [a, b]); await H.step(15);
  assert.equal(H.w.ph, 1); assert.equal(a.foes.length, N.waveSize(0, 2)); assert.equal(b.foes.length, a.foes.length);
  for (let i = 0; i < 60 && H.w.ph === 1; i++) { for (const f of a.foes) if (f?.alive) ga.combat.damage(f, f.maxHp * 0.5, ga.player); await H.step(8); }
  await H.step(6);
  assert.equal(H.w.ph, 2); assert.ok(b.foes.every(f => !f?.alive)); assert.equal(b.best, 1);
  await H.step(200); assert.equal(H.w.wave, 1); assert.equal(a.foes.length, N.waveSize(1, 2));
});

test('siege offline: the autopilot clears a wave', async () => {
  const a = new SiegeSession({}, { help: siegeKit }); const g = await host(a, a.chapter('dojo'), { auto: true });
  for (let i = 0; i < 30 * 120 && a.best < 1; i++) { g.step(1 / 30); await flush(); a.update(1 / 30); }
  assert.equal(a.best, 1);
});

async function duel() {
  const a = new SparSession({}, { who: 0 }), b = new SparSession({}, { who: 1 });
  const ga = await host(a, a.chapter('dojo')), gb = await host(b, b.chapter('dojo'));
  const H = hub(N.spar, N.validArena, [a, b]);
  for (let i = 0; i < 300 && H.w.ph !== 2; i++) await H.step(1);
  ga.player.place([0, 0, -0.6], 0); gb.player.place([0, 0, 0.6], Math.PI); await H.step(15);
  const strike = (move = 'jab', dmg = 20) => ga.event('hit', { target: a.foe, src: ga.player, dmg, move, tier: move === 'jab' ? 'light' : 'heavy' });
  return { a, b, ga, gb, H, strike, hp: () => H.w.seats[2].hp };
}

test('sparring: the defender decides whether a strike lands', async () => {
  const { b, gb, H, strike, hp } = await duel();
  strike(); await H.step(30);
  const after = hp(); assert.ok(after < N.NET.hp, 'an open strike lands');
  assert.ok(Math.abs(gb.player.hp - after / 10) < 0.5);
  await H.step(45);
  // dodge
  gb.input.tap('dodge'); await H.step(1); strike(); await H.step(40);
  assert.equal(hp(), after, 'a dodge avoids it');
  gb.player.place([0, 0, 0.6], Math.PI); await H.step(40);
  // counter pressed just as the claim arrives
  gb.player.f.counterT = 0; b.claims.push({ k: N.STRIKE.LIGHT, d: 50, t: 0 });
  let countered = false; gb.on('counter', () => (countered = true));
  b.judge(b.claims.shift()); assert.ok(countered); assert.equal(b.owed, 0); b.out.clear();
  await H.step(60); gb.player.place([0, 0, 0.6], Math.PI); await H.step(10);
  // block
  gb.input.press('aim'); await H.step(5); assert.ok(gb.player.f.blocking);
  strike(); await H.step(30);
  const chip = after - hp(); assert.ok(chip > 0 && chip < (N.NET.hp - after) / 2, `chip ${chip}`);
  assert.ok(gb.player.f.pguard < 100);
  assert.equal(H.w.seats[2].o, 0);
});

test('sparring: unanswered claims land after the timeout', () => {
  const w = N.spar.initial(), st = o => ({ r: w.r, p: P, f: 0, n: 0, h: [], ...o });
  N.spar.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], 0);
  N.spar.reduce(w, st(), null, { seatId: 1, now: 0 }); N.spar.reduce(w, st(), null, { seatId: 2, now: 0 });
  N.spar.tick(w, N.NET.readyMs); const t = N.NET.readyMs;
  N.spar.reduce(w, st({ n: 1, h: [0, 100] }), st(), { seatId: 1, now: t });
  assert.equal(w.seats[2].hp, N.NET.hp);
  N.spar.reduce(w, st({ n: 1, h: [N.STRIKE.TOOK, 30, N.STRIKE.AVOIDED, 20] }), st(), { seatId: 2, now: t + 100 });
  assert.equal(w.seats[2].hp, N.NET.hp - 30);
  N.spar.tick(w, t + 100 + N.NET.sparAckMs - 1); assert.equal(w.seats[2].hp, N.NET.hp - 30);
  N.spar.tick(w, t + 100 + N.NET.sparAckMs); assert.equal(w.seats[2].hp, N.NET.hp - 80);
  // a late answer cannot charge twice
  N.spar.reduce(w, st({ n: 2, h: [N.STRIKE.TOOK, 50] }), st({ n: 1 }), { seatId: 2, now: t + 3000 });
  assert.equal(w.seats[2].hp, N.NET.hp - 80);
});

test('siege: crewmates carry their guns and revive the fallen', async () => {
  const a = new SiegeSession({}, { help: siegeKit }), b = new SiegeSession({}, { who: 1, help: siegeKit });
  const ga = await host(a, a.chapter('construct')), gb = await host(b, b.chapter('construct'));
  ga.player.invulnerable = true;
  const H = hub(N.siege, N.validArena, [a, b]); await H.step(15);
  const seen = [...ga.remotes.values()][0];
  assert.equal(lookOf(poseOf(gb.player)), 'trinity:leather');
  assert.equal(seen.weapon, 'dual_pistol'); assert.equal(seen.held.handL, 'pistol');
  let shots = 0; ga.on('fx', e => { if (e.name === 'muzzle' && e.o.shooter === seen) shots++; });
  gb.event('shot', { actor: gb.player }); await H.step(10); assert.ok(shots > 0);
  gb.player.place([0, 0, -8]); await H.step(10);
  gb.combat.kill(gb.player, null); await H.step(100); assert.ok(!gb.player.alive);
  ga.player.place([1, 0, -8]); await H.step(120);
  assert.ok(gb.player.alive, 'revived by a nearby crewmate');
});
