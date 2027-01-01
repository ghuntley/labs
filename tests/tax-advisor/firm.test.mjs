import test from 'node:test';
import assert from 'node:assert/strict';
import * as firm from '../../games/tax-advisor/src/firm.js';
import { F } from '../../games/tax-advisor/src/tuning.js';
import { registry } from '../../services/realtime/registry.mjs';
import { Office } from '../../games/tax-advisor/src/office.js';
import * as S from '../../games/tax-advisor/src/sim.js';
import { records, encode, decode, merge } from '../../games/tax-advisor/src/live.js';

const { CMD, LOG, CLAIM_COUNT: KEY_LEN } = firm;
const good = c => [CMD.VERDICT, c, firm.truthOf(c) ? 1 : 0];
const bad = c => [CMD.VERDICT, c, firm.truthOf(c) ? 0 : 1];
const seats = n => Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true }));
function world(n = 2) { const w = firm.initial(5); firm.presence(w, seats(n), 0); return w; }
const kinds = w => w.log.map(l => l[1]);
let clock = 0;
const hit = (w, s, cmd = good(0)) => firm.apply(w, s, cmd, clock += 1000);

test('packets are closed, bounded and forward only', () => {
  const ok = { n: 1, q: [[0, 3, 1]], t: 5, d: 0, a: 1 };
  const { validate, max } = registry.get('tax-advisor').liveModes['firm-v1'];
  assert.equal(max, F.maxSeats);
  assert.ok(validate(ok, null)); assert.ok(validate(ok, ok));
  const full = { n: 9_999_999, q: Array(F.queueSize).fill([2, 9_999_999, 1]), t: 8, d: 9, a: 1 };
  assert.ok(validate(full, { n: 9_999_999 - F.queueSize }));
  assert.ok(Buffer.byteLength(JSON.stringify(full)) <= 256);
  for (const p of [null, [], 'x', {}, { ...ok, x: 1 }, { ...ok, n: 0 }, { ...ok, n: 7 }, { ...ok, t: 9 }, { ...ok, d: -1 }, { ...ok, a: 2 },
    { ...ok, q: [[3, 0, 0]] }, { ...ok, q: [[0, KEY_LEN, 0]] }, { ...ok, q: [[0, 0, 2]] }, { ...ok, q: [[0, 0]] }, { ...ok, q: [[0, 0.5, 1]] },
    { ...ok, q: 'no' }, { ...ok, n: 9, q: Array(9).fill([0, 0, 0]) }]) assert.equal(validate(p, null), false, JSON.stringify(p));
  assert.equal(validate({ ...ok, n: 0, q: [] }, ok), false);
});

test('the referee judges verdicts itself and applies each command once', () => {
  const w = world(), hp = w.hp;
  const p = { n: 2, q: [good(0), good(1)], t: 4, d: 1, a: 1 };
  firm.reduce(w, p, null, { seatId: 1, now: 10 });
  firm.reduce(w, p, p, { seatId: 1, now: 20 });
  assert.equal(w.hp, hp - 2); assert.equal(w.players[0].hits, 2); assert.equal(w.players[0].t, 4);
  firm.reduce(w, { ...p, n: 3, q: [...p.q, bad(2)] }, p, { seatId: 1, now: 30 });
  assert.equal(w.hp, hp - 2); assert.equal(w.players[0].run, 0);
});

test('verdict spam is rate limited', () => {
  const w = world(4), hp = w.hp;
  for (let i = 0; i < 50; i++) firm.apply(w, 1, good(i), 100);
  assert.equal(w.hp, hp - F.verdictBurst);
});

test('waves scale with the firm, fall, rest and return', () => {
  const w = world(1);
  assert.equal(w.max, F.waveHp);
  firm.presence(w, seats(3), 0);
  assert.equal(w.max, F.waveHp + 2 * F.waveHpPerSeat);
  clock = 0;
  while (w.hp) hit(w, 1 + (clock / 1000) % 3);
  assert.equal(w.won, 1); assert.ok(kinds(w).includes(LOG.WON));
  assert.equal(firm.tick(w, w.rest - 1), false);
  assert.ok(firm.tick(w, w.rest));
  assert.equal(w.wave, 1); assert.equal(w.hp, w.max);
  for (let i = 0; i < 40; i++) { while (w.hp) hit(w, 1); firm.tick(w, w.rest); }
  assert.ok(w.max <= F.maxWaveHp); assert.ok(JSON.stringify(w).length < 2000);
});

test('surges break under teamwork or heal the villain', () => {
  const w = world(2); w.hp = 20; w.max = 40;
  assert.ok(firm.tick(w, F.firstSurgeMs));
  assert.equal(w.need, F.surgeNeedBase + 2 * F.surgeNeedPerSeat);
  const need = w.need; clock = F.firstSurgeMs;
  for (let i = 0; i < need; i++) hit(w, 1 + i % 2);
  assert.ok(kinds(w).includes(LOG.BROKE)); assert.equal(w.hp, 20 - need - F.surgeBreakDmg);
  firm.tick(w, w.surgeAt); const hp = w.hp;
  firm.tick(w, w.surgeEnd);
  assert.equal(w.hp, hp + F.surgeHeal); assert.ok(kinds(w).includes(LOG.LANDED));
  for (const p of w.players) p.a = 0;
  firm.tick(w, w.surgeAt); assert.equal(w.surgeEnd, 0, 'no surges at an empty desk');
});

test('passes go to a colleague, resolve once, and expire', () => {
  const w = world(3); clock = 100_000;
  w.players[2].t = 5; w.players[1].t = 2;
  hit(w, 1, [CMD.PASS, 4, 0]);
  const [x] = w.passes; assert.equal(x.to, 3);
  hit(w, 1, [CMD.PASS, 5, 0]); assert.equal(w.passes.length, 1, 'pass cooldown');
  const say = firm.truthOf(4) ? 1 : 0;
  hit(w, 2, [CMD.RESOLVE, x.id, say]); assert.equal(w.passes.length, 1, 'only the recipient resolves');
  hit(w, 3, [CMD.RESOLVE, x.id, say]);
  assert.equal(w.passes.length, 0); assert.ok(kinds(w).includes(LOG.ASSIST));
  hit(w, 3, [CMD.RESOLVE, x.id, say]); assert.equal(w.players[2].hits, 1);
  hit(w, 2, [CMD.PASS, 6, 0]);
  firm.tick(w, clock + F.passTtlMs); assert.equal(w.passes.length, 0); assert.ok(kinds(w).includes(LOG.FIZZLE));
  hit(w, 2, [CMD.PASS, 6, 0]); clock += F.passGapMs; hit(w, 2, [CMD.PASS, 6, 0]);
  const to = w.passes[0].to;
  firm.presence(w, seats(3).filter(s => s.seatId !== to), clock);
  assert.ok(w.passes.every(p => p.to !== to));
});

test('a streak covers the colleague with the least trust', () => {
  const w = world(3); w.players[2].t = 1; clock = 0;
  for (let i = 0; i < F.coverEvery; i++) hit(w, 1);
  assert.deepEqual(w.log.find(l => l[1] === LOG.COVER).slice(2, 4), [1, 3]);
});

test('offline colleagues share the referee and answer passes', () => {
  const g = S.createRun({ seed: 1, shift: 1 }); S.skipIntro(g); g.hold = true; g.spawnT = 1e9;
  const o = new Office(3); o.bind(g);
  const c = S.deal(g, { kind: 'post' }); g.events.length = 0;
  assert.ok(S.pass(g, c.uid));
  for (const e of g.events.splice(0)) o.observe(e);
  assert.equal(o.w.passes.length, 1);
  for (let i = 0; i < 600; i++) o.update(1 / 60);
  assert.equal(o.w.passes.length, 0);
  assert.ok(o.events.some(e => e.k === LOG.ASSIST || e.k === LOG.FUMBLE));
});

test('going live baselines history and resends only unconfirmed commands', () => {
  const w = world(2); clock = 0; hit(w, 2);
  const g = S.createRun({ seed: 1 }); S.skipIntro(g);
  const o = new Office(1); o.bind(g);
  const sent = [];
  o.attach({ send: p => (sent.push(structuredClone(p)), true) }, structuredClone(w), 1, new Map([[2, 'Pal']]));
  o.read(); assert.equal(o.events.length, 0);
  let prev = null;
  for (let i = 0; i < 10; i++) o.cmd(...good(i));
  assert.equal(sent.length, F.queueSize, 'bounded backlog');
  for (const p of sent) { assert.ok(firm.validPacket(p, prev)); }
  firm.reduce(w, sent.at(-1), prev, { seatId: 1, now: 50_000 }); prev = sent.at(-1);
  o.sync(structuredClone(w), o.names, prev.n);
  assert.equal(o.pending, false);
  o.cmd(...good(1)); assert.ok(firm.validPacket(sent.at(-1), prev));
  o.detach(); assert.equal(o.live, false); assert.equal(o.mates().length, 1);
});

test('saves and scores satisfy the registry', () => {
  const { slots, boards } = registry.get('tax-advisor');
  const g = S.createRun({ seed: 1 }); g.score = 12345; g.best = 20; g.stars = [3, 2, 1, 0, 3]; g.known = new Set([0, 5, 99, 127]);
  const d = merge(records.initial, g, true);
  assert.deepEqual(decode(d.known), [0, 5, 99, 127]); assert.equal(encode([]), records.initial.known);
  assert.equal(d.stars, '32103'); assert.equal(d.wins, 1);
  for (const v of [records.valid, slots.auto[1]]) {
    assert.ok(v(records.initial)); assert.ok(v(d));
    for (const x of [null, {}, { ...d, best: -1 }, { ...d, stars: '4' }, { ...d, known: 'zz' }, { ...d, name: 'x' }, { ...d, wins: 1.5 }]) assert.ok(!v(x));
  }
  assert.ok(boards['season-v1']({ score: 12345, stats: {} }));
  for (const s of [0, 7, 2_000_005, '10']) assert.ok(!boards['season-v1']({ score: s, stats: {} }));
});
