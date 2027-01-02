import test from 'node:test';
import assert from 'node:assert/strict';
import { T } from '../../games/electric-sheep/core/tuning.js';
import * as V from '../../games/electric-sheep/core/vk.js';
import * as G from '../../games/electric-sheep/core/rpg.js';
import * as N from '../../games/electric-sheep/core/net.js';
import { Duel, Flight, Climb, Search, Haggle } from '../../games/electric-sheep/core/trials.js';
import { suspect, LEVELS, WEDGE_VOICES } from '../../games/electric-sheep/core/suspects.js';
import { CASES } from '../../games/electric-sheep/story/cases.js';

const q = (cat, x = {}) => ({ id: 'q' + cat, cat, text: 't', answer: 'a', ...x });

test('reflex, late and flat are told apart by onset and size', () => {
  assert.equal(V.classify({ amp: 0.5, eye: 0.5, onset: T.vkReflexMaxSec }), 'reflex');
  assert.equal(V.classify({ amp: 0.5, eye: 0.5, onset: T.vkReflexMaxSec + 0.01 }), 'late');
  assert.equal(V.classify({ amp: T.vkFlatMax - 0.01, eye: 0, onset: 0.2 }), 'flat');
  assert.ok(T.vkReadLockSec > 1.6, 'a late response is visible before a mark is accepted');
});

test('every profile reads the way the manual says', () => {
  for (const [profile, P] of Object.entries(V.PROFILES)) for (let seed = 0; seed < 40; seed++) {
    const s = { profile, seed }, k = c => V.respond(s, q(c)).kind;
    assert.equal(k('base'), 'flat');
    if (P.truth === 'human') { assert.equal(k('animal'), 'reflex', profile); assert.equal(k('bait'), 'flat'); assert.equal(k('trap'), 'flat'); }
    else { assert.equal(k('trap'), 'reflex'); if (profile !== 'actor') assert.notEqual(k('animal'), 'reflex', profile); else assert.equal(k('bait'), 'reflex'); }
  }
});

test('traces are deterministic and bounded', () => {
  const s = suspect(5, 2), r = V.respond(s, s.questions[1]);
  assert.deepEqual(V.trace(r), V.trace(V.respond(suspect(5, 2), s.questions[1])));
  const tr = V.trace({ ...r, amp: 0.95, noise: 0.3 });
  assert.equal(tr.length, Math.round((T.vkLeadSec + T.vkWindowSec) * T.vkSampleHz));
  assert.ok(tr.every(([a, b]) => a >= 0 && a <= 1 && b >= 0 && b <= 1));
});

test('a careful examiner solves generated suspects', () => {
  let right = 0, n = 0, androids = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = suspect(seed * 7919, seed % LEVELS.length);
    assert.ok(s.questions.length <= N.W.maxQ); assert.ok(WEDGE_VOICES.includes(s.voice));
    if (s.truth === 'android') androids++;
    const res = V.autoplay(new V.Interview(s)); n++; if (res.right) right++;
  }
  assert.ok(right / n > 0.93, `${right}/${n}`);
  assert.ok(androids > 70 && androids < 130);
});

test('every story interview can be solved from its own evidence', () => {
  for (const c of Object.values(CASES)) {
    const flags = c.questions.flatMap(x => [].concat(x.need || [])).filter(f => !/^[qm!:]/.test(f) || f.startsWith('!'));
    const iv = new V.Interview(c, { flags: flags.filter(f => f[0] !== '!'), patience: 20 });
    for (let i = 0; i < 30 && !iv.over && iv.open.length; i++) {
      let r = iv.ask(iv.open[0].id); if (r.evade) r = iv.handle(true, {});
      iv.mark(r.r.kind); iv.heat = 0;
    }
    assert.ok(iv.log.length >= iv.minQ, c.id);
    assert.equal(iv.lean < 0 ? 'android' : 'human', V.truthOf(c), `${c.id} leans ${iv.lean}`);
    assert.ok(iv.lean !== 0, c.id);
    for (const x of c.questions) assert.ok(V.CATS[x.cat] && x.label && x.text && x.answer, `${c.id}.${x.id}`);
  }
});

test('tactics, patience and breaking off', () => {
  const iv = new V.Interview(CASES.kessler);
  const p = iv.patience;
  assert.ok(iv.tactic('reassure')); assert.equal(iv.patience, p + 1); assert.ok(!iv.tactic('reassure'));
  assert.ok(iv.tactic('press')); assert.ok(!iv.tactic('press'));
  const e = iv.ask('k2'); assert.ok(e.pressed); assert.equal(iv.ask('k3'), null);
  assert.ok(!iv.canJudge); iv.mark('flat'); iv.remark(0, 'reflex'); assert.ok(iv.log[0].right);
  iv.heat = 0.95; iv.tactic('press'); assert.equal(iv.over, 'broke'); assert.ok(iv.canJudge);
  assert.equal(iv.judge('android').grade, 'D');
});

test('the sheet grows, spends and validates', () => {
  const s = G.newSheet(); assert.ok(G.validSheet(s));
  assert.ok(G.raise(s, 'eye')); assert.equal(G.stat(s, 'eye'), 2);
  assert.ok(!G.takePerk(s, 'caliper'));
  assert.equal(G.gainXp(s, G.xpFor(2)), 1); assert.ok(G.takePerk(s, 'caliper')); assert.ok(!G.takePerk(s, 'rapport'));
  assert.ok(G.buy(s, 'chicken')); assert.ok(!G.buy(s, 'chicken')); assert.ok(!G.buy(s, 'ostrich'));
  G.feel(s, 99); assert.equal(s.emp, 20);
  for (let i = 0; i < 200; i++) G.setFlag(s, 'flag_number_' + (i % 100));
  Object.assign(s, { xp: 999999, cash: 9999999, grades: 'S'.repeat(22), seen: 'f'.repeat(64), kills: 99999, right: 99999, judged: 99999, best: 9999999 });
  assert.ok(G.validSheet(s)); assert.ok(JSON.stringify(s).length < 3072);
  assert.ok(!G.validSheet({ ...s, extra: 1 })); assert.ok(!G.validSheet({ ...s, flags: ['<b>'] })); assert.ok(!G.validSheet(null));
  for (let c = 1; c <= 22; c++) assert.ok(G.validSheet(G.sheetFor(c)));
});

const run = (o, sec, f) => { for (let t = 0; t < sec; t += 1 / 60) { f?.(o); o.update(1 / 60); } };

test('standoff timing: buffer, grace, first-miss mercy', () => {
  let d = new Duel({ feints: 0 });
  while (d.phase !== 'aim' || d.dur - d.t > T.inputBufferMs / 1000 - 0.02) d.update(0.01);
  assert.equal(d.fire(), 'buffered'); run(d, 0.3); assert.equal(d.hits, 1); assert.equal(d.perfect, 1);
  while (d.phase !== 'late') d.update(0.01);
  assert.equal(d.fire(), 'hit'); run(d, 2); assert.equal(d.phase, 'won');
  d = new Duel({ feints: 0 });
  while (!d.events.includes('graze')) d.update(0.01);
  assert.equal(d.hp, 3); run(d, 30); assert.equal(d.phase, 'lost');
  d = new Duel(); assert.equal(d.fire(), 'early'); assert.equal(d.hp, 2);
});

test('flights and climbs can be finished at any frame rate', () => {
  for (const dt of [1 / 144, 1 / 30, 0.1]) for (const seed of [3, 4, 7, 13, 21]) {
    const f = new Flight({ seed, gates: 10 });
    while (!f.done) f.update(dt, ...f.auto());
    assert.ok(f.passed >= 7, `${f.passed} at ${dt}`);
    const c = new Climb({ seed, goal: 40, scripted: 1 });
    while (!c.done && c.t < 120) { c.auto(); c.update(dt); }
    assert.ok(c.done); assert.ok(c.struck >= 1);
  }
  const a = new Climb({ stones: 0 }), b = new Climb({ stones: 0 }); b.allies = 2; a.step(); b.step(); assert.ok(b.h > a.h);
});

test('search and haggle', () => {
  const s = new Search([[0.8, 0.8]]); assert.equal(s.probe(), null); s.x = 0.78; s.y = 0.8; assert.ok(s.signal > 0.8); assert.ok(s.probe()); assert.ok(s.done);
  const h = new Haggle({ ask: 3000, floor: 2600, purse: 3600 });
  assert.equal(h.offer(2400), 'insulted'); assert.ok(h.price < 3000 && h.price >= 2600);
  assert.equal(h.offer(h.price), 'deal');
  assert.equal(new Haggle({ ask: 3000, floor: 2600, purse: 100 }).accept(), 'poor');
});

// ---------------------------------------------------------------- checkpoint
function room(n) {
  const w = N.initial(1234); let now = 1000;
  N.presence(w, Array.from({ length: n }, (_, i) => ({ seatId: i + 1, online: true })), now);
  const st = {}; for (let i = 1; i <= n; i++) st[i] = { ...N.blankState(), a: N.ACT.WEDGE };
  const send = (i, o = {}) => { Object.assign(st[i], { r: w.r }, o); assert.ok(N.validState(st[i])); N.reduce(w, { ...st[i] }, null, { seatId: i, now }); };
  const wait = ms => { for (let t = 0; t < ms; t += 100) { now += 100; N.tick(w, now); } };
  for (let i = 1; i <= n; i++) send(i);
  return { w, st, send, wait, now: () => now };
}

test('wire state is closed and small', () => {
  assert.ok(N.validState(N.blankState()));
  assert.ok(!N.validState({ ...N.blankState(), x: 1 })); assert.ok(!N.validState({ ...N.blankState(), m: '9' })); assert.ok(!N.validState({ ...N.blankState(), c: 23 }));
  assert.ok(JSON.stringify({ c: 22, a: 4, h: 9999, l: 2, r: 1e9, q: 12, m: '333333', v: 2 }).length < 256);
  assert.ok(N.validEvent({ n: 2, k: 1 }, { n: 1 })); assert.ok(!N.validEvent({ n: 1, k: 1 }, { n: 1 }));
});

test('two hunters share one suspect and are scored separately', () => {
  const { w, send, wait } = room(2);
  assert.equal(w.ph, 1); assert.equal(w.t, 0); assert.equal(w.p.length, 2);
  send(1, { q: 1 }); assert.equal(w.qs.length, 0, 'too early'); send(1, { q: 0 });
  wait(1600); send(1, { q: 2 }); send(2, { q: 3 }); assert.deepEqual(w.qs, [[1, 1]]);
  send(1, { q: 0, v: 1 }); assert.equal(w.p[0][3], 0, 'no verdict before three questions'); send(1, { v: 0 });
  const c = N.caseFor(w);
  wait(N.gapFor(c.questions[1]) + 100); send(2, { q: 3 }); wait(N.gapFor(c.questions[2]) + 100); send(1, { q: 4 });
  const m = w.qs.map(([i]) => N.MARK_IDS.indexOf(V.respond(c, c.questions[i]).kind)).join('');
  const good = c.truth === 'human' ? 1 : 2;
  send(1, { q: 0, m, v: good }); assert.equal(w.ph, 1); assert.equal(w.p[0][3], 3, 'votes stay sealed');
  send(2, { q: 0, m, v: 3 - good }); assert.equal(w.ph, 2); assert.equal(w.t, good);
  assert.ok(w.p[0][1] >= 200); assert.equal(w.p[1][1], 0);
  wait(N.W.revealMs + 200); assert.equal(w.r, 2); assert.equal(w.qs.length, 0);
  wait(N.W.roundMs + 200); assert.equal(w.ph, 2);
});

test('a lone hunter gets a partner who leaves when company arrives', () => {
  const { w, wait, now } = room(1);
  assert.deepEqual(w.p.map(p => p[0]), [1, 0]);
  wait(12000); assert.equal(w.qs.length, 1); assert.equal(w.qs[0][1], 0);
  N.presence(w, [{ seatId: 1, online: true }, { seatId: 2, online: true }], now());
  N.reduce(w, { ...N.blankState(), a: N.ACT.WEDGE }, null, { seatId: 2, now: now() });
  assert.deepEqual(w.p.map(p => p[0]), [1, 2]);
  for (const i of [1, 2]) N.reduce(w, N.blankState(), null, { seatId: i, now: now() });
  assert.equal(w.ph, 0);
});

test('shared climbing is counted and bounded', () => {
  const w = N.initial(1); N.presence(w, [{ seatId: 1, online: true }], 0);
  for (const h of [0, 10, 20, 9000]) N.reduce(w, { ...N.blankState(), a: N.ACT.CLIMB, h }, null, { seatId: 1, now: 0 });
  assert.equal(w.f, 70);
});

test('a question from a fast clock waits its turn', () => {
  const { w, send, wait } = room(2);
  send(1, { q: 2 }); send(2, { q: 3 }); assert.equal(w.qs.length, 0);
  wait(1600); assert.deepEqual(w.qs, [[1, 1]]);
  wait(N.gapFor(N.caseFor(w).questions[1]) + 100); assert.equal(w.qs.length, 1);
});
