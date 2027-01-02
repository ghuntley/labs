import test from 'node:test';
import assert from 'node:assert/strict';
import { T, PACE } from '../../games/anathem/core/tuning.js';
import { CHAPTERS } from '../../games/anathem/core/story.js';
import { TURN } from '../../games/anathem/core/deck.js';
import { ENVS, layout, collide } from '../../games/anathem/core/layouts.js';
import { body, move, knock, emptyInput } from '../../games/anathem/core/move.js';
import { Chapter } from '../../games/anathem/core/chapter.js';
import { createPraxis, stepPraxis, teglonBoard } from '../../games/anathem/core/praxis.js';
import { rng } from '../../games/anathem/core/util.js';
import * as S from '../../games/anathem/core/save.js';

const dt = 1 / 60, I = o => ({ ...emptyInput(), ...o });
const run = (g, until, max = 60 * 400) => { for (let i = 0; i < max && !until(g); i++) { const inp = g.auto(dt); if (until(g)) break; g.update(dt, inp); g.ev.length = 0; } assert.ok(until(g), `stuck in ${g.ph} ${g.P?.status || ''}`); };

test('every layout has enough reachable, spread-out spots', () => {
  for (const [e, m] of [...ENVS.map(e => [e, 'day']), ['meadow', 'night'], ['ice', 'dusk'], ['orithena', 'eruption']]) {
    const L = layout(e, m); assert.ok(L.spots.length >= 20, L.key);
    for (const s of L.spots.slice(0, 14)) { assert.ok(L.nav.ok(s.x, s.z), L.key); const p = L.nav.path(L.spawn[0], L.spawn[1], s.x, s.z); assert.ok(Math.hypot(p.at(-1).x - s.x, p.at(-1).z - s.z) < 1, L.key); }
    const p = collide(L, { x: 500, z: 500 }); assert.ok(Math.abs(p.x) < 40 && Math.abs(p.z) < 40);
  }
});

test('the autopilot finishes every chapter', () => {
  for (const c of CHAPTERS) {
    const g = new Chapter(c.id, { f: c.id % 2 + 1, seed: 3 });
    run(g, g => g.ph === 'done');
    const r = g.result;
    assert.ok(r.score > 500 && r.score < 5000, `${c.title} ${r.score}`); assert.ok(r.grade >= 1 && r.grade <= 3);
    assert.ok(r.praxis > 0.3, `${c.title} praxis ${r.praxis} ${g.P?.note}`);
    assert.equal(g.readN, c.src.length);
    assert.ok(S.validSave(S.withResult(S.blank(), c.id, r)));
    assert.equal(new Set(g.lore.map(l => l.x + ',' + l.z)).size, g.lore.length, c.title);
  }
});

test('quick chapters and every pace finish', () => {
  for (const id of [0, 1, 3, 4, 8, 11, 12, 13, 14, 15, 17, 24, 30, 33, 38, 43]) for (const pace in PACE) {
    const g = new Chapter(id, { quick: true, pace, seed: 5 }); run(g, g => g.ph === 'done', 60 * 120);
  }
});

test('an idle player still gets through every praxis', () => {
  const seen = new Set();
  for (const c of CHAPTERS) {
    const g = new Chapter(c.id, { f: 1 }); if (seen.has(g.def.kind) || ['duel', 'faction'].includes(g.def.kind)) continue; seen.add(g.def.kind);
    const P = createPraxis(g.def, g);
    for (let i = 0; i < 30 * 400 && !P.done; i++) stepPraxis(P, 1 / 30, I());
    if (g.def.kind === 'memory') { for (let k = 0; k < 400 && !P.done; k++) { stepPraxis(P, 0.5, I()); if (P.st === 'recite') P.input((P.seq[P.i] + 1) % 4); } }
    assert.ok(P.done, g.def.kind); assert.ok(P.score >= 0.15 && P.score < 0.5, g.def.kind);
  }
});

test('movement is quick to start, quicker to stop, and frame-rate independent', () => {
  const dist = hz => { const b = body(0, 0); for (let i = 0; i < hz * 2; i++) move(b, I({ x: 1 }), 1 / hz, () => {}); return b.x; };
  const a = dist(30), b = dist(60), c = dist(144); assert.ok(Math.abs(a - c) < 0.15 && Math.abs(b - c) < 0.1, `${a} ${b} ${c}`);
  const p = body(0, 0); let t = 0; while (p.vx < T.runSpeedMps - 0.01) { move(p, I({ x: 1 }), dt, () => {}); t += dt; }
  assert.ok(t <= T.accelTimeS + 0.03); let s = 0; while (p.vx > 0.01) { move(p, I(), dt, () => {}); s += dt; } assert.ok(s < t);
});

test('dash presses are buffered just inside the window and dropped outside it', () => {
  const tryAt = left => { const b = body(0, 0); move(b, I({ dash: true }), dt, () => {}); while (b.dashCd > left) move(b, I(), dt, () => {}); const out = move(b, I({ dash: true }), dt, () => []); for (let i = 0; i < 30; i++) move(b, I(), dt, () => {}, out); return out.includes('dash'); };
  assert.ok(tryAt(T.inputBufferMs / 1000 - 0.04)); assert.ok(!tryAt(T.inputBufferMs / 1000 + 0.1));
});

test('mercy frames and dashes prevent repeated hits', () => {
  const b = body(0, 0); assert.ok(knock(b, 1, 0)); assert.ok(!knock(b, 1, 0));
  for (let i = 0; i < T.mercyS * 60 + 2; i++) move(b, I(), dt, () => {}); assert.ok(knock(b, 1, 0));
  const d = body(0, 0); move(d, I({ dash: true }), dt, () => {}); assert.ok(!knock(d, 1, 0));
});

const near = (g, s, d = 1.5) => { g.p.x = s.x + d; g.p.z = s.z; g.p.vx = g.p.vz = 0; };
test('interaction has a buffer and a grace period, and reading stops the race', () => {
  let g = new Chapter(1); g.next(); let s = g.src[0];
  near(g, s, 8); g.update(dt, I({ act: true })); near(g, s); g.update(dt, I()); assert.ok(g.reading, 'buffered');
  const rx = g.rival.x; for (let i = 0; i < 300; i++) g.update(dt, I()); assert.equal(g.rival.x, rx);
  assert.equal(g.parts.study, T.ptsFirst); g.next(); assert.equal(g.reading, null);
  g = new Chapter(1); g.next(); s = g.src[0];
  near(g, s, 8); g.update(dt, I({ act: true })); for (let i = 0; i < 20; i++) g.update(dt, I()); near(g, s); g.update(dt, I()); assert.ok(!g.reading, 'expired');
  near(g, s, 8); g.update(dt, I()); g.update(dt, I({ act: true })); assert.ok(g.reading, 'grace');
});

test('faction powers work in the world', () => {
  let g = new Chapter(TURN + 5, { f: 1 }); g.next(); g.ins = 3;
  assert.ok(!g.canPower(0)); const s = g.src[1]; s.owner = 2; g.rscore = 100; near(g, s, 5);
  assert.ok(g.power(0)); assert.equal(s.owner, 1); assert.equal(g.rscore, 0); assert.ok(!g.canPower(1), 'cooldown');
  g.cd = 0; assert.ok(g.power(1)); assert.ok(g.rival.lost > 0);
  g = new Chapter(TURN + 5, { f: 2 }); g.next(); g.ins = 3;
  assert.ok(g.power(0)); const t = g.src[0]; g.study1(t); assert.equal(g.parts.study, T.ptsFirst * 2); g.close();
  g.cd = 0; const u = g.src[2]; g.p.yaw = Math.atan2(u.x - g.p.x, u.z - g.p.z); const [x, z] = [g.p.x, g.p.z]; assert.ok(g.power(1)); assert.ok(Math.hypot(g.p.x - x, g.p.z - z) > 1);
  assert.equal(new Chapter(3, { f: 2 }).f, 0, 'no tendency before the turn');
});

test('faction powers work in Dialog', () => {
  const wrong = g => (g.D.ok + 1) % 3;
  let g = new Chapter(TURN + 5, { f: 1 }); g.startDialog(false); g.ins = 3;
  g.answer(wrong(g)); assert.ok(!g.D.shown.ok); assert.ok(g.power(0)); assert.equal(g.D.shown, null); g.answer(g.D.ok); assert.ok(g.D.shown.ok);
  g.next(); const at = g.D.rivalAt; assert.ok(g.power(1)); assert.ok(g.D.rivalAt > at);
  g = new Chapter(TURN + 5, { f: 2 }); g.startDialog(false); g.ins = 3;
  assert.ok(g.power(0)); const w = wrong(g); g.answer(w); assert.equal(g.D.shown, null); assert.ok((g.D.struck >> w) & 1);
  assert.ok(g.power(1)); g.answer(g.D.ok); assert.ok(g.D.shown.pts > (T.ptsAnswer + T.ptsSpeed) * 1.5);
  g = new Chapter(2); g.startDialog(false); assert.ok(g.power(0)); assert.ok(g.D.struck && !((g.D.struck >> g.D.ok) & 1));
});

test('skipping ahead past the turn still asks for a tendency', () => {
  const g = new Chapter(TURN + 3, { quick: true }); run(g, g => g.ph === 'choose'); g.choose(1); assert.equal(g.ph, 'dialog'); run(g, g => g.ph === 'done'); assert.equal(g.result.f, 1);
});

test('timing windows in vlor and rhythm', () => {
  const g = new Chapter(23); const P = createPraxis(g.def, g);
  const wind = () => { while (P.st !== 'wind') stepPraxis(P, dt, I()); };
  wind(); P.stT = P.win + 0.02; P.input(P.side); assert.equal(P.last, 'early');
  wind(); P.stT = P.win - 0.02; P.input(P.side); assert.equal(P.last, 'good');
  wind(); P.stT = 0.01; P.input(-P.side); assert.equal(P.last, 'hit');
  wind(); P.stT = -0.01; P.input(P.side); assert.equal(P.last, 'perfect');
  const R = createPraxis(new Chapter(2).def, g); const n = R.notes[0];
  R.t = n.t - R.win - 0.02; R.input(n.lane); assert.equal(n.res, ''); R.t = n.t - R.win + 0.02; R.input(n.lane); assert.equal(n.res, 'good');
  R.t = R.notes[1].t; R.input(R.notes[1].lane); assert.equal(R.notes[1].res, 'perfect');
});

test('teglon boards are solvable and graphs refuse loops', () => {
  for (let i = 0; i < 30; i++) for (const n of [3, 4, 5]) { const B = teglonBoard(rng(i + 1), n); assert.equal(B.sol.length + B.block.size, n * n); assert.equal(new Set(B.sol).size, B.sol.length); }
  const g = new Chapter(30), P = createPraxis(g.def, g); P.input(0); P.input(1); assert.equal(P.edges.length, 1);
  const Q = createPraxis({ ...g.def, graphs: ['train'] }, g); Q.input(0); Q.input(1); Q.input(1); Q.input(0); assert.equal(Q.miss, 1); assert.equal(Q.edges.length, 1);
});

test('saves round-trip, stay small and reject junk', () => {
  let d = S.blank(); assert.ok(S.validSave(d));
  for (let i = 0; i < CHAPTERS.length; i++) d = S.withResult(d, i, { grade: 3, score: 2000, lore: 63, f: 2 });
  d = S.withArena(d, 1500, true); assert.ok(S.validSave(d)); assert.ok(JSON.stringify(d).length < 1000);
  assert.equal(S.cleared(d), CHAPTERS.length); assert.equal(S.loreCount(d), CHAPTERS.length * 6);
  assert.equal(S.grade(S.withResult(d, 0, { grade: 1, score: 10 }), 0), 3);
  const e = S.withLore(S.blank(), 7, 5); assert.equal(S.loreMask(e, 7), 5); assert.equal(S.loreMask(e, 3), 0); assert.ok(S.validSave(e));
  for (const bad of [null, [], {}, { ...d, x: 1 }, { ...d, f: 3 }, { ...d, g: '9' }, { ...d, l: 'z' }, { ...d, l: 'zz' }, { ...d, xp: -1 }, { ...d, g: '1'.repeat(99) }]) assert.ok(!S.validSave(bad));
  assert.equal(S.rank(0).name, 'Fid'); assert.ok(S.describe(d).includes('Incanter'));
});

test('a chapter resumes from any checkpoint', () => {
  const stops = [g => g.ph === 'study' && g.readN >= 2, g => g.ph === 'brief', g => g.ph === 'praxis' && g.phT > 1, g => g.ph === 'choose', g => g.ph === 'dialog' && g.D.k === 1, g => g.ph === 'dialog' && g.D.k === g.D.qs.length - 1 && g.D.shown, g => g.ph === 'outro'];
  for (const id of [0, 1, 13, 33, 36, 44, 50, 59]) for (const stop of stops) {
    const g = new Chapter(id, { f: id > TURN ? 2 : 0, seed: 11 });
    for (let i = 0; i < 60 * 400 && !stop(g) && g.ph !== 'done'; i++) { const inp = g.auto(dt); if (stop(g)) break; g.update(dt, inp); g.ev.length = 0; }
    if (g.ph === 'done') continue;
    const d = JSON.parse(JSON.stringify(S.withSnap(S.blank(), g.snapshot()))); assert.ok(S.validSave(d), JSON.stringify(d.c)); assert.equal(d.at, id);
    const h = new Chapter(id, { f: id > TURN ? 2 : 0, snap: S.snapOf(d) });
    assert.equal(h.score, g.score); assert.equal(h.mask, g.mask); assert.equal(h.f, g.f); assert.equal(h.claims, g.claims); assert.equal(h.ins, g.ins);
    if (g.ph === 'praxis') assert.equal(h.ph, 'brief'); else if (g.ph === 'dialog') { assert.equal(h.D.k, g.D.k + (g.D.shown ? 1 : 0)); assert.deepEqual(h.D.qs.map(q => [q.ch, q.i]), g.D.qs.map(q => [q.ch, q.i])); } else assert.equal(h.ph, g.ph);
    if (g.ph === 'study') assert.ok(Math.hypot(h.p.x - g.p.x, h.p.z - g.p.z) < 2);
    run(h, h => h.ph === 'done'); assert.ok(h.result.score >= g.score); assert.deepEqual(S.withResult(d, id, h.result).c, []);
  }
  assert.ok(!S.validSave({ ...S.blank(), c: [1, 2] })); assert.ok(!S.validSave({ ...S.blank(), c: S.SNAP.map(() => -1e9) }));
});
