import test from 'node:test';
import assert from 'node:assert/strict';
import { BEATS, beatById, createSim, Auto, blankSave, validSave, totalScore } from '../../games/the-martian/core/game.js';
import { emptyInput, score } from '../../games/the-martian/core/sim.js';
import { T, DIFF } from '../../games/the-martian/core/tuning.js';
import { evaluate } from '../../games/the-martian/core/expr.js';
import * as N from '../../games/the-martian/core/net.js';

const H = 1 / 60;
const inp = (o) => ({ ...emptyInput(), ...o });
const run = (s, sec, o = {}, dt = H) => { for (let i = 0; i < Math.round(sec / dt); i++) s.step(dt, inp(o)); };
function play(s, limit = 400) { const A = new Auto(0.05); for (let i = 0; i < limit * 60 && !s.over; i++) { s.step(H, A.play(s, H)); s.events.length = 0; } return s; }
const mk = (id, o) => createSim(beatById(id), o);

test('a scripted player finishes the whole campaign', () => {
  for (const b of BEATS) { const s = play(createSim(b)); assert.ok(s.done, `${b.id}: ${s.failed || 'timed out'}`); assert.ok(score(s) >= T.beatPoints, b.id); }
});
test('action scenes can be finished on every difficulty and in quick mode', () => {
  for (const b of BEATS.filter((b) => ['drive', 'proc', 'fly'].includes(b.kind) || (b.kind === 'field' && b.o2 && b.o2 < 160)))
    for (const o of [{ diff: 'hard' }, { diff: 'story' }, { quick: true }]) { const s = play(createSim(b, o)); assert.ok(s.done, `${b.id} ${JSON.stringify(o)}: ${s.failed}`); }
});

test('simulation is deterministic', () => {
  for (const id of ['9.approach', '12.tilt', '26.launch', '12.evac']) {
    const a = mk(id), b = mk(id), A = new Auto(), B = new Auto();
    for (let i = 0; i < 600; i++) { a.step(H, A.play(a, H)); b.step(H, B.play(b, H)); }
    assert.equal(a.progress, b.progress); assert.deepEqual(a.p || a.v || a.val || a.x, b.p || b.v || b.val || b.x);
  }
});

test('expressions evaluate safely', () => {
  assert.equal(evaluate('2+3*4', {}), 14); assert.equal(evaluate('a>1?floor(7/2):0', { a: 2 }), 3); assert.equal(evaluate('1/0', {}), 0);
  assert.throws(() => evaluate('constructor', {})); assert.throws(() => evaluate('alert(1)', {})); assert.throws(() => evaluate('a;b', {}));
});

test('walking accelerates quickly, stops faster and is frame-rate independent', () => {
  const d = [30, 60, 144].map((hz) => { const s = mk('2.survey'), x = s.p.x, z = s.p.z; run(s, 1, { my: 1, run: true }, 1 / hz); return Math.hypot(s.p.x - x, s.p.z - z); });
  assert.ok(Math.max(...d) - Math.min(...d) < 0.15, d.join());
  const s = mk('2.survey'); run(s, T.accelS + 0.05, { my: 1, run: true });
  assert.ok(Math.abs(Math.hypot(s.p.vx, s.p.vz) - T.runMps) < 0.01);
  run(s, T.stopS + 0.03); assert.equal(Math.hypot(s.p.vx, s.p.vz), 0);
});

test('jump height, variable height and buffering', () => {
  const peak = (hold) => { const s = mk('2.survey'), y0 = s.p.y; let top = 0; s.step(H, inp({ alt: true, altP: true })); for (let i = 0; i < 120; i++) { s.step(H, inp({ alt: i < hold })); top = Math.max(top, s.p.y - y0); } return top; };
  assert.ok(Math.abs(peak(200) - T.hopHeightM) < 0.08); assert.ok(peak(3) < T.hopHeightM * 0.75);
  const buffered = (early) => {
    const s = mk('2.survey'); s.step(H, inp({ alt: true, altP: true }));
    const probe = mk('2.survey'); probe.step(H, inp({ alt: true, altP: true })); let n = 0; while (!probe.p.ground) { probe.step(H, inp({ alt: true })); n++; }
    let hops = 0;
    for (let i = 0; i < n + 10; i++) { s.step(H, inp({ alt: true, altP: i === n - Math.round(early / H) })); hops += s.events.splice(0).filter((e) => e.type === 'hop').length; }
    return hops - 1;
  };
  assert.equal(buffered(T.jumpBufferMs / 1000 - 0.04), 1); assert.equal(buffered(T.jumpBufferMs / 1000 + 0.08), 0);
  const s = mk('2.survey'); s.p.ground = false; s.p.y += 0.5; s.p.jumpBuf = 0.1; s.clearInput(); run(s, 1); assert.ok(!s.events.some((e) => e.type === 'hop'));
});

test('interaction is buffered and can be toggled', () => {
  const s = mk('1.comms'), g = s.target(); s.p.x = g.x; s.p.z = g.z;
  run(s, T.workS.work + 0.1, { act: true }); assert.equal(s.i, 1);
  s.step(H, inp({ actP: true })); assert.equal(s.i, 2);
  const t = mk('1.comms', { toggle: true }); t.p.x = g.x; t.p.z = g.z; t.step(H, inp({ actP: true, act: true })); run(t, T.workS.work + 0.1); assert.equal(t.i, 1);
  const far = mk('2.manure'); far.step(H, inp({ actP: true })); assert.equal(far.count, 0);
});

test('running out of air fails with a reason; aid extends it', () => {
  const s = mk('1.climb'); run(s, 60); const o = s.o2; s.aid(); assert.equal(s.o2, o + T.aidO2S);
  run(s, 400); assert.match(s.failed, /oxygen/);
  assert.ok(mk('1.climb', { diff: 'story' }).o2Max > mk('1.climb').o2Max);
});

test('gusts punish the unbraced only', () => {
  const a = mk('12.evac'), b = mk('12.evac'); run(a, 6); run(b, 6, { act: true });
  assert.ok(a.misses > 0); assert.equal(b.misses, 0); assert.ok(b.bonus > 0);
});

test('the rover drives, drains and recovers', () => {
  const s = mk('7.sirius2'); run(s, 5, { my: 1 }); assert.ok(s.v.speed > 10 && s.battery < 1);
  s.recover(); assert.equal(s.v.speed, 0);
  s.battery = 0.0001; run(s, 2, { my: 1 }); assert.match(s.failed, /battery/);
});

test('process control: idling never wins and neglect fails', () => {
  for (const b of BEATS.filter((b) => b.kind === 'proc')) { const s = createSim(b); run(s, 120); assert.ok(!s.done, b.id); }
  const s = mk('4.burn'); run(s, 60, { act: true }); assert.ok(s.failed);
  const p = mk('1.wake'); p.step(H, inp({ actP: true })); assert.equal(p.misses, 1);
  p.step(H, inp({ actP: true })); assert.equal(p.misses, 1, 'locked out briefly');
});

test('flight punishes neglect', () => {
  const d = mk('19.dock'); run(d, 130); assert.ok(d.failed);
  const a = mk('12.ascent'); run(a, 40, { mx: 1 }); assert.ok(a.failed);
  const e = mk('26.rescue'); run(e, 100); assert.ok(e.failed);
  const i = mk('15.liftoff'); run(i, 40); assert.ok(i.done, 'Iris is lost either way');
});

test('dialogue, assembly, search and code rules', () => {
  const t = mk('1.log6'); while (!t.asking) t.act('next');
  const bad = t.opts.findIndex((o) => o.q === 0); t.act('choose', bad); assert.equal(t.misses, 1); t.act('next'); assert.ok(t.asking);
  t.act('choose', bad); assert.equal(t.misses, 1);
  const b = mk('1.breach'); const k = b.opts.findIndex((o) => o.why); b.act('pick', k); assert.equal(b.misses, 1); assert.equal(b.opts[k].left, 0);
  const c = mk('2.ration'); c.act('go'); assert.equal(c.misses, 1); c.act('hint'); c.act('hint'); c.act('go'); assert.ok(c.done);
  const s = mk('6.mindy'); for (let i = 0; i < 3; i++) s.act('pick', 0, 0); assert.ok(s.events.some((e) => e.type === 'hinted'));
  const m = mk('13.morse1'); m.act('key', m.want === '.' ? '-' : '.'); assert.equal(m.k, 0);
});

test('scoring and saves', () => {
  assert.equal(score({ misses: 0 }), T.beatPoints + T.perfectBonus); assert.equal(score({ misses: 99 }), T.minPoints); assert.equal(score({ skipped: true }), 0);
  const d = blankSave(); assert.ok(validSave(d)); d.best[3] = 500; assert.equal(totalScore(d), 500);
  for (const bad of [null, {}, { ...d, x: 1 }, { ...d, at: -1 }, { ...d, best: [1] }, { ...d, run: 1.5 }]) assert.ok(!validSave(bad));
  assert.equal(DIFF.story.ranked, false);
});

test('shared support meter', () => {
  const st = (o) => ({ b: 3, g: 50, p: [10, -20, 100, 0], a: 0, c: 0, h: 0, ...o });
  assert.ok(N.validState(st())); assert.ok(JSON.stringify(st({ b: 999, g: 100, p: [-20000, -20000, -400, 100], c: 1e6, h: 1e6 })).length < 256);
  for (const bad of [st({ g: 101 }), st({ x: 1 }), st({ p: [0, 0, 0] }), st({ b: 'a' }), null]) assert.ok(!N.validState(bad));
  assert.ok(!N.validState(st({ c: 1 }), st({ c: 2 }))); assert.ok(!N.validState(st({ c: 50 }), st()));
  assert.ok(N.validEvent({ n: 1, k: 0, to: 0 })); assert.ok(!N.validEvent({ n: 1, k: 0, to: 0 }, { n: 1 })); assert.ok(!N.validEvent({ n: 2, k: 9, to: 0 }));
  const w = N.initial(); N.reduce(w, st({ c: 5 }), null, { seatId: 1, now: 0 }); assert.equal(w.m, 0, 'baseline');
  N.reduce(w, st({ c: 1 }), st(), { seatId: 1, now: 0 }); assert.equal(w.m, N.NET.perBeat);
  N.reduce(w, st({ c: 2 }), st({ c: 1 }), { seatId: 1, now: 100 }); assert.equal(w.m, N.NET.perBeat, 'rate limited');
  for (let i = 1; i < 6; i++) N.reduce(w, st({ c: i + 1 }), st({ c: i }), { seatId: 2, now: i * 5000 });
  assert.equal(w.d, 1); assert.equal(w.l, 2);
  N.presence(w, [{ seatId: 2 }]); assert.deepEqual(Object.keys(w.w), ['2']);
});

test('every stepped scene resumes from a checkpoint and can be finished', async () => {
  const { checkpointOf, restore } = await import('../../games/the-martian/core/resume.js');
  let n = 0;
  for (const b of BEATS) {
    if (!['field', 'drive', 'talk', 'build', 'scan', 'code'].includes(b.kind) || b.items.length < 2) continue;
    const s = createSim(b), A = new Auto(0.05), want = Math.ceil((b.items.length - 1) / 2);
    let cp = null;
    for (let i = 0; i < 60 * 300 && !s.over; i++) { s.step(H, A.play(s, H)); s.events.length = 0; cp = checkpointOf(s); if (cp && cp[0] >= want) break; }
    assert.ok(cp, `${b.id} has no checkpoint`);
    assert.ok(N.validSave({ ...blankSave(), at: b.idx, cp, f: 5 }), b.id);
    const r = createSim(b, {}, s.S);
    assert.ok(restore(r, cp), b.id); assert.equal(r.i, cp[0]); assert.equal(r.events.length, 0);
    play(r); assert.ok(r.done, `${b.id} from step ${cp[0]}: ${r.failed || 'timed out'}`); n++;
  }
  assert.ok(n > 100);
  assert.equal(restore(mk('2.survey'), [50, 0, 0, 100]), null); assert.equal(checkpointOf(mk('2.survey')), null);
  assert.ok(N.validSave({ at: 3, run: 0, best: Array(26).fill(0), aid: 0 }));
  assert.ok(!N.validSave({ ...blankSave(), cp: [0, 0, 0, 0] })); assert.ok(!N.validSave({ ...blankSave(), f: 9 }));
});
