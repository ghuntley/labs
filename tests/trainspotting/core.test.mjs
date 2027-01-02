import test from 'node:test';
import assert from 'node:assert/strict';
import { mod, play, Director, autopilot, layoutsFor, GAMES } from './harness.mjs';
const { chapter, scene } = await mod('core/script.js');
const { parseLine, parseLines, pick } = await mod('core/lines.js');
const { Game } = await mod('core/director.js');
const S = await mod('core/save.js');

const lines = { a: 'renton!wry: One.\nspud!manic: Two.\nvo!calm: Three.', b: 'man(Punter)~!bored: Four.' };
const mk = (run, o = {}) => chapter({ id: 't', lines, scenes: [scene({ id: 's', set: 'volley', cast: { spud: 'mid2' }, run, ...o })] });

test('lines parse', () => {
  const t = parseLines(lines);
  assert.equal(t.a[2].who, 'renton'); assert.ok(t.a[2].vo); assert.equal(t.b[0].as, 'Punter');
  assert.equal(pick(t, 'a.1-2').length, 2); assert.throws(() => parseLine('nobody: hi')); assert.throws(() => parseLine('spud!zzz: hi'));
});

test('every core verb completes under autopilot', async () => {
  const seen = [];
  const log = await play(mk(function* (g) {
    yield g.say('a', { on: { 1: () => seen.push('on') } });
    g.over('b'); yield 0.5;
    seen.push(yield g.choose('?', ['x', { say: 'a.0', flag: 'f' }], { best: 1 }));
    yield g.who('spud').walk('bar');
    yield g.all(g.tween(0.3, () => {}), g.wait(0.2));
    seen.push(yield g.any(g.wait(5), g.wait(0.1)));
    yield g.goto('bar2', 'go');
    yield g.tasks('do', [{ at: 'mid', label: 'a', take: true, prop: 'pint' }, { at: 'spud', label: 'b', say: 'a.1' }], { order: true });
    yield g.freeze('SPUD', 'x', { on: 'spud', sec: 0.2 });
    yield g.cut(() => g.me.place('start'));
    const p = g.prop('pint', 'mid'); yield g.glide(p, 'bar', 0.2); p.remove();
    g.crowd(4, [-4, -2, 4, 5]); g.control('spud');
    for (const k of ['timing', 'hold', 'balance', 'rhythm', 'steady', 'tug', 'sequence']) yield g.play(k, {});
    yield g.play('talk', { rounds: [{ ask: 'a.0', opts: [{ text: 'no', v: -0.3 }, { say: 'a.1', v: 0.4, reply: 'b' }] }] });
    yield g.play('talk', { mode: 'rope', rounds: [{ opts: [{ text: 'a', v: 0.9 }, { text: 'b', v: 0.1 }] }] });
    seen.push(g.flags.f);
  }));
  assert.deepEqual(seen, ['on', 1, 1, true]); assert.deepEqual(log.fails, []);
});

test('failure eases and retries, then can be passed', async () => {
  class Hard extends Game { update() { if (this.t > 0.1) this.lose('no'); } }
  let res; const ch = mk(function* (g) { res = yield g.play(Hard); });
  const d = new Director(ch, {}, { layouts: await layoutsFor(ch) }); d.start();
  for (let i = 0; i < 20; i++) d.update(1 / 30, {});
  assert.equal(d.mode, 'fail'); d.retry(); assert.ok(d.game.ease > 0);
  for (let i = 0; i < 20; i++) d.update(1 / 30, {});
  d.pass(); d.update(1 / 30, {}); assert.ok(res.skipped); assert.equal(d.mode, 'end');
});

test('saves validate and round-trip', () => {
  let d = S.blank(); assert.ok(S.validSave(d));
  d = S.mark(d, 3, 2); assert.deepEqual(S.resumeAt(d), { ch: 3, sc: 2 });
  d = S.record(d, 3, 900); assert.ok(S.isDone(d, 3)); assert.equal(d.ch, 4); assert.ok(S.validSave(d));
  assert.ok(!S.validSave({ ...d, extra: 1 })); assert.ok(!S.validSave({ ...d, ch: -1 }));
});

test('a game inside a task hands the other tasks back', async () => {
  let n = 0;
  const log = await play(mk(function* (g) {
    n = yield g.tasks('do', [{ at: 'mid', label: 'a', run: function* (g) { yield g.say('a.0'); yield g.play('timing', { n: 1 }); } }, { at: 'mid2', label: 'b', say: 'a.1' }]);
  }));
  assert.equal(n, 2); assert.deepEqual(log.fails, []);
});

test('a rehearsal finds what a scene brings in later without touching the real run', async () => {
  const { rehearse } = await mod('core/director.js');
  const ch = mk(function* (g) { yield 1; g.flags.n = 2; g.add('t', 'tommy', 'mid'); g.me.hold('pint'); yield 1; yield g.play('carry', {}); });
  const d = new Director(ch, { load() {} }, { games: GAMES, layouts: await layoutsFor(ch) }); d.start(0);
  const r = rehearse(d, 5000);
  assert.ok(r.models.includes('tommy')); assert.ok(r.props.includes('pint')); assert.ok(r.props.includes('bigtv'));
  assert.deepEqual(d.flags, {}); assert.equal(d.mode, 'load');
});

test('grave scenes keep the crew away', async () => {
  const { isSolemn } = await mod('core/script.js'); const { Link } = await mod('app/live.js'); const { hashSet } = await mod('play/wire.js');
  const ch = mk(function* (g) { yield g.free('', () => false); }, { music: 'grief' });
  const d = new Director(ch, {}, { games: GAMES, layouts: await layoutsFor(ch) }); d.start(0);
  const L = new Link(); L.peers.set(2, { id: 2, set: hashSet('volley'), act: 0 });
  assert.ok(isSolemn(d)); assert.equal(L.here(d).length, 0);
  d.ch.scenes[0].solemn = false; assert.equal(L.here(d).length, 1);
});

test('tall screens keep a fair share of the width', async () => {
  const { tallFov } = await mod('core/lens.js');
  const wide = (f, a) => Math.tan(f * Math.PI / 360) * a;
  assert.equal(tallFov(50, 16 / 9), 50);
  for (const f of [25, 40, 55]) { const t = tallFov(f, 0.46, 0.6, 100); assert.ok(t > f && t <= 100); assert.ok(wide(t, 0.46) > wide(f, 16 / 9) * 0.5); }
});

test('a method overridden in one scene is restored in the next', async () => {
  const ch = mk(function* (g) { g.award = () => {}; yield 5; });
  const d = new Director(ch, {}, { games: GAMES, layouts: await layoutsFor(ch) }); d.start(0); d.start(0);
  d.teardown(); d.award(10); assert.equal(d.score, 0);
  ch.scenes[0].run = function* () { yield 5; }; d.start(0); d.award(10); assert.equal(d.score, 10);
});

test('every chapter is marked out of the same total', async () => {
  const { T } = await mod('core/tuning.js');
  const rate = async (n, s) => { const ch = mk(function* (g) { for (let i = 0; i < n; i++) { const w = g.play('hold', {}); g.game.win(s); yield w; } }); let r; const d = new Director(ch, { on: (e, x) => { if (e === 'end') r = x.rating; } }, { games: GAMES, layouts: await layoutsFor(ch) }); d.start(0); for (let i = 0; i < 100 && d.mode !== 'end'; i++) d.update(0.1, {}); return r; };
  assert.equal(await rate(1, 1), T.chapterMax); assert.equal(await rate(5, 0.5), await rate(1, 0.5)); assert.ok(await rate(2, 0.2) < await rate(2, 0.8));
});

test('choices and marks survive a resume, and a restart takes them back', async () => {
  const run = function* (g) { g.flags.n = (g.flags.n || 0) + 1; g.flags.seen = new Set([1]); const w = g.play('hold', {}); g.game.win(0.5); yield w; yield 1; };
  const ch = chapter({ id: 't', lines, scenes: ['a', 'b', 'c'].map(id => scene({ id, set: 'volley', run })) }), layouts = await layoutsFor(ch);
  const d = new Director(ch, {}, { games: GAMES, layouts }); d.start(0);
  while (d.si < 1) d.update(0.1, {});
  const before = JSON.stringify(d.memo());
  d.update(0.1, {}); d.start(1); d.update(0.1, {}); assert.equal(d.flags.n, 2); assert.equal(d.stake, 2); assert.equal(JSON.stringify(d.memo()), before);
  const e = new Director(ch, {}, { games: GAMES, layouts });
  assert.ok(!e.recall({ ch: 'other' })); assert.ok(e.recall(JSON.parse(before))); e.start(1);
  assert.equal(e.flags.n, 2);
  while (d.mode !== 'end') d.update(0.1, {}); while (e.mode !== 'end') e.update(0.1, {});
  assert.equal(e.rating(), d.rating()); assert.ok(e.rating() > 6000);
});

test('holding the button stands in for rapid pressing', async () => {
  class Mash extends Game { start() { this.controls = { move: false, act: 'Go' }; this.help = 'Press again and again.'; this.n = 0; } update(dt, i) { if (i.act) this.n++; if (this.n > 8) this.win(); } }
  const ch = mk(function* (g) { yield g.play(Mash); yield 9; });
  const d = new Director(ch, {}, { layouts: await layoutsFor(ch) }); d.start();
  for (let i = 0; i < 150; i++) d.update(1 / 60, { held: true, act: i === 0 });
  assert.equal(d.game, null);
});

test('a press 100 ms late still lands in the timing game, and misses widen it', async () => {
  const { P } = await mod('play/tuning.js');
  assert.ok(P.timingZone * P.timingPeriodSec / 2 >= 0.25);
  let res; const ch = mk(function* (g) { res = yield g.play('timing', { n: 3 }); });
  const d = new Director(ch, {}, { games: GAMES, layouts: await layoutsFor(ch) }); d.start();
  const G = d.game, w0 = G.hi - G.lo; for (let i = 0; i < 20; i++) d.update(1 / 60, {});
  G.lo = 0.7; G.hi = 0.7 + w0;
  d.update(1 / 60, { act: true }); assert.equal(G.miss, 1); assert.ok(G.hi - G.lo > w0); G.place();
  const late = [];
  for (let i = 0; i < 60 * 20 && !res; i++) { late.push(!!G.pilot().act); d.update(1 / 60, { act: late.length > 6 && late.shift() }); }
  assert.ok(res?.won); assert.equal(G.miss, 1);
});
