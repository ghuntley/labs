import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, flush } from '../../games/the-matrix/core/game.js';
import { World } from '../../games/the-matrix/core/world.js';
import { makeEnv, autoplay } from '../../games/the-matrix/core/headless.js';
import { T } from '../../games/the-matrix/core/tuning.js';
import { CHAPTERS } from '../../games/the-matrix/core/chapters.js';
import { blankSave, validSave } from '../../games/the-matrix/core/net.js';
import * as P from '../../games/the-matrix/core/progress.js';
import { room } from '../../games/the-matrix/core/kit.js';

const lines = { 'a.1': { who: 'neo', text: 'One line of speech here.', emo: 'calm', int: 0.5, dir: 'x' }, 'a.2': { who: 'morpheus', text: 'And an answer.', emo: 'angry', int: 0.5, dir: 'x' } };
async function game(run, o = {}, more = []) {
  const g = new Game(makeEnv(), { headless: true, quiet: true, ...o });
  await g.start({ id: 't', lines, beats: [{ id: 'one', set: 'construct', run }, ...more] });
  return g;
}
const secs = (g, s, dt = 1 / 60) => g.advance(Math.round(s / dt), dt);

test('chapters cover the film without gaps', () => {
  assert.equal(CHAPTERS[0].film[0], 0);
  for (let i = 1; i < CHAPTERS.length; i++) assert.equal(CHAPTERS[i].film[0], CHAPTERS[i - 1].film[1]);
  assert.ok(CHAPTERS.at(-1).film[1] >= 7760);
});

test('collision world', () => {
  const w = new World({ colliders: [...room(-5, -5, 5, 5, 3, { gaps: [{ side: 's', at: 0, w: 1.5 }] }), { box: [2, 0.5, 0, 1, 1, 1], yaw: 0.7 }, { ramp: [-3, 0, 0, 1, 1, 4] }, { cyl: [0, 0, -3, 0.5, 2] }] });
  const p = [4.9, 0, 0]; assert.ok(w.collide(p, 0.3)); assert.ok(Math.abs(p[0] - 4.7) < 1e-6);
  assert.ok(Math.abs(w.ground(-3, 0.5, 0).y - 0.5) < 1e-6);
  assert.equal(w.ground(2, 1, 0).y, 1);
  const hit = w.raycast([0, 1, 0], [0, 0, -1]); assert.ok(Math.abs(hit.t - 2.5) < 1e-6); assert.ok(hit.normal[2] > 0.99);
  assert.ok(w.clear([0, 1, 0], [0, 1, 10])); assert.ok(!w.clear([0, 1, 0], [10, 1, 0]));
  const path = w.path([3, 0, 3], [3, 0, 8]); assert.ok(path.length >= 2, 'routes through the door');
});

test('beats chain, clean up and retry from the checkpoint', async () => {
  let runs = 0;
  const g = await game(async g => { g.vars.n = 1; g.spawn('x', 'neo', [0, 0, 0]); g.emit('rain'); }, {}, [{ id: 'two', set: 'construct', async run(g) { runs++; g.vars.n++; assert.equal(g.actors.size, 0); assert.equal(g.emitters.size, 0); await g.wait(0.5); if (runs === 1) await g.fail('nope'); } }]);
  assert.equal(g.beat, 1); await secs(g, 0.6); assert.equal(g.state, 'failed'); assert.equal(g.failReason, 'nope');
  g.retry(); await flush(); assert.equal(g.vars.n, 2); await secs(g, 0.6); assert.equal(g.state, 'done'); assert.equal(g.stats.deaths, 1);
});

test('stale continuations never resume', async () => {
  let late = false;
  const g = await game(async g => { g.bg(async () => { await g.wait(0.2); late = true; }); await g.wait(5); }, {}, [{ id: 'b', run: g => g.wait(5) }]);
  g.skipBeat(); await secs(g, 0.5); assert.equal(late, false);
});

test('script errors surface as an error state', async () => {
  const g = await game(async () => { throw new Error('boom'); }); assert.equal(g.state, 'error');
});

test('dialogue timing, skipping and cutscene skip', async () => {
  const g = await game(async g => { g.hero('neo', [0, 0, 0], { cam: { dist: 2 } }); g.spawn('morpheus', 'morpheus', [0, 0, 2]); await g.scene(() => g.talk('a')); g.vars.done = 1; await g.wait(99); });
  await secs(g, 0.1); assert.equal(g.line.id, 'a.1'); assert.ok(g.cine && !g.free);
  g.input.tap('interact'); await secs(g, 0.05); assert.equal(g.line.id, 'a.1', 'too early to skip');
  await secs(g, 0.3); g.input.tap('interact'); await secs(g, 0.05); assert.equal(g.line.id, 'a.2'); assert.equal(g.actor('morpheus').face, 'angry');
  g.skip(); await secs(g, 0.1); assert.equal(g.vars.done, 1); assert.ok(g.free); assert.equal(g.cam.dist, 2);
});

test('timed prompts: perfect, miss and retry', async () => {
  const out = [];
  const g = await game(async g => { out.push(await g.qte({ window: 1 })); out.push(await g.qte({ window: 1, retry: false })); out.push(await g.qte({ window: 1 })); await g.wait(9); });
  await secs(g, 0.6); g.input.tap('interact'); await secs(g, 0.05); assert.deepEqual(out, ['perfect']);
  await secs(g, 1.1); assert.equal(out[1], 'miss');
  await secs(g, 1.2); assert.ok(g.ui.qte, 'retried'); g.input.tap('interact'); await secs(g, 0.05); assert.equal(out[2], 'good');
  const s = await game(async g => { out.push(await g.qte({ window: 1 })); await g.wait(9); }, { difficulty: 0 }); await secs(s, 1.8); assert.equal(out[3], 'good');
});

test('choices ignore an instant press', async () => {
  let v; const g = await game(async g => { v = await g.choose(['a', { text: 'b', value: 'B' }]); await g.wait(9); });
  g.input.choice = 1; await secs(g, 0.05); assert.equal(v, undefined);
  await secs(g, 0.3); g.input.choice = 1; await secs(g, 0.05); assert.equal(v, 'B');
});

test('movement is frame-rate independent and slow motion scales it', async () => {
  const walk = async (dt, slow) => { const g = await game(async g => { const a = g.spawn('a', 'neo', [0, 0, 0]); if (slow) g.slowmo(0.5, 0, { now: true }); await a.walk([0, 0, 20]); }); await secs(g, 2, dt); return g.actor('a').pos[2]; };
  const a = await walk(1 / 30), b = await walk(1 / 144), c = await walk(1 / 60, true);
  assert.ok(Math.abs(a - b) < 0.1); assert.ok(Math.abs(c / a - 0.5) < 0.08);
});

test('slow motion expires on real time', async () => {
  const g = await game(async g => { g.slowmo(0.2, 0.5); await g.wait(99); });
  await secs(g, 0.4); assert.ok(g.scale < 0.3); await secs(g, 1); assert.equal(g.scale, 1);
});

test('the proving ground is playable', async () => { const r = await autoplay('range'); assert.equal(r.state, 'done'); assert.deepEqual(r.warnings, []); });

test('scoring and saves', () => {
  const st = { score: 3000, kills: 5, deaths: 0, time: 100, perfect: 4, hits: 9, combo: 20, secrets: 0 };
  const t = P.tally(st, { beats: 4 }); assert.equal(t.grade, 4);
  assert.ok(P.tally({ ...st, deaths: 5 }, { beats: 4 }).grade < 4); assert.equal(P.tally(st, { beats: 4, skips: 3 }).grade, 1);
  assert.ok(P.tally({ ...st, score: 1e9 }).score <= 999999);
  // par levels quiet and loud chapters
  const quiet = P.tally({ ...st, score: 400 }, { beats: 4, par: 400 }), loud = P.tally({ ...st, score: 12000 }, { beats: 4, par: 12000 });
  assert.equal(quiet.score, loud.score); assert.equal(quiet.grade, 4); assert.equal(P.tally({ ...st, score: 100 }, { beats: 4, par: 400 }).grade, 3);
  let d = P.complete(blankSave(), 0, t); d = P.complete(d, 0, { score: 10, grade: 1 });
  assert.ok(validSave(d)); assert.equal(d.g[0], '4'); assert.equal(d.ch, 1); assert.equal(P.cleared(d), 1);
  assert.ok(validSave(P.complete(d, 28, t))); assert.ok(validSave(P.at(d, 99, 99)));
  assert.ok(T.coyoteMs >= 80 && T.jumpBufferMs >= 80);
});

test('a checkpoint restores choices, carried facts and the running score', async () => {
  const N = await import('../../games/the-matrix/core/net.js');
  const { Game } = await import('../../games/the-matrix/core/game.js');
  let d = P.mark(N.blankSave(), 4, 3, { vars: { pick: 'left', n: 0.123456, fn() {}, deep: { a: [1, 2] } }, carry: { rescue: { edge: 'vest' } }, stats: { score: 900, kills: 3, time: 61.4 }, from: 0, skips: 0, ranked: true });
  d = JSON.parse(JSON.stringify(d));
  assert.ok(N.validSave(d));
  const r = P.resume(d, 4, 3);
  assert.deepEqual(r.vars, { pick: 'left', n: 0.123, deep: { a: [1, 2] } });
  assert.equal(r.stats.score, 900); assert.equal(r.stats.time, 61); assert.ok(r.ranked); assert.equal(r.from, 0);
  assert.equal(P.resume(d, 4, 2), null); assert.equal(P.resume(d, 5, 3), null);
  const g = new Game({}, { headless: true, vars: r.vars });
  await g.start({ id: 'x', vars: { pick: 'none', k: 1 }, beats: [{ id: 'a', run: g => g.wait(9) }] });
  assert.deepEqual(g.vars, { pick: 'left', k: 1, n: 0.123, deep: { a: [1, 2] } });
  d = P.markMode(d, 'ladder', 3, { vars: { fighter: 'neo' }, stats: { score: 50 } });
  assert.equal(P.resumeMode(d, 'ladder').b, 3); assert.equal(P.resumeMode(d, 'other'), null);
  d = P.complete(d, 4, { score: 100, grade: 2 });
  assert.ok(N.validSave(d)); assert.deepEqual(P.carried(d), { rescue: { edge: 'vest' } }); assert.ok(P.resumeMode(d, 'ladder'));
  assert.equal(P.resumeMode(P.markMode(d, null), 'ladder'), null);
  // oversized or hostile memos never produce an invalid save
  const huge = Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['k' + i, 'x'.repeat(80)]));
  assert.ok(N.validSave(P.mark(d, 1, 1, { vars: huge, carry: huge })));
  assert.ok(!N.validSave({ ...d, memo: huge })); assert.ok(!N.validSave({ ...d, memo: JSON.parse('{"__proto__":{"a":1}}') })); assert.ok(!N.validSave({ ...d, memo: [] }));
});

test('captions name important sounds and their direction', async () => {
  const { Captions } = await import('../../games/the-matrix/core/captions.js');
  const c = new Captions(), g = { cam: { pos: [0, 0, 0], forward: [0, 0, 1] }, player: null };
  c.hear(g, 'step'); assert.equal(c.update(0.1), '');
  c.hear(g, 'phone_ring', { pos: [8, 0, 0] }); assert.equal(c.update(0.1), '[phone ringing on the left]');
  assert.equal(c.update(5), ''); c.hear(g, 'cell_ring'); assert.equal(c.update(0.1), '', 'repeats are held back');
});

test('waiting for silence waits for the whole background exchange', async () => {
  const heard = []; let quiet = false;
  const g = await game(async g => {
    g.bg(async () => { for (const id of ['a.1', 'a.2']) { await g.say(id); heard.push(id); } });
    await g.wait(0.2); await g.until(() => !g.line, 20); quiet = heard.length === 2; await g.until(() => false);
  });
  await secs(g, 12);
  assert.ok(quiet); assert.deepEqual(heard, ['a.1', 'a.2']);
});

test('a new objective keeps a hint given with it and drops older ones', async () => {
  const g = await game(async g => { g.hint('Run'); g.objective('Escape'); await g.wait(1); g.objective('Hide'); await g.until(() => false); });
  await secs(g, 0.2); assert.equal(g.ui.hint, 'Run');
  await secs(g, 1.2); assert.equal(g.ui.hint, '');
});

test('an actor named after its anchor spawns on that anchor', async () => {
  let a, at;
  await game(async g => { g.setDef.anchors.spot = at = [3, 0, 4]; a = g.spawn('spot', 'neo', 'spot'); await g.until(() => false); });
  assert.deepEqual([a.pos[0], a.pos[2]], [at[0], at[2]]);
});

test('a combat remark cut off by the end of a beat never starts', async () => {
  const g = await game(async g => { g.combat.say('trinity.clear.1'); }, {}, [{ id: 'two', set: 'construct', run: g => g.wait(5) }]);
  g.keepEvents = true; g.retry(); await secs(g, 0.1);
  assert.equal(g.beat, 1);
  assert.ok(!g.drain().some(e => e.type === 'line' && e.line.bark));
  assert.ok(g.combat.say('trinity.clear.1'));
  assert.ok(g.drain().some(e => e.type === 'line' && e.line.bark));
  g.stop();
  assert.ok(g.drain().some(e => e.type === 'lineEnd' && e.line.bark));
});

test('camera shots carry lighting hints until the next cut', async () => {
  const g = await game(async g => { g.spawn('morpheus', 'morpheus', [0, 0, 2]); await g.wait(9); });
  await secs(g, 0.1);
  const c = g.cam, m = g.actor('morpheus'), light = { key: 'left' };
  c.shot({ pos: [0, 1, 0], look: [0, 1, 2], light, subject: 'morpheus' });
  assert.equal(c.light, light); assert.equal(c.subject, m);
  c.shot({ pos: [0, 1, 0], look: [0, 1, 2], light: false });
  assert.equal(c.light, false); assert.equal(c.subject, null);
  c.frame('morpheus', 'close', { light }); assert.equal(c.light, light); assert.equal(c.subject, m);
  c.orbit('morpheus', { light }); assert.equal(c.light, light); assert.equal(c.subject, m);
  c.drive(() => {}, { light, subject: m }); assert.equal(c.light, light); assert.equal(c.subject, m);
  c.follow(); assert.equal(c.light, null); assert.equal(c.subject, null);
  g.stop();
});

test('optional compute steps aside without WebGPU', async () => {
  const { compute } = await import('../../games/the-matrix/app/compute.js');
  assert.equal(await compute({ capture: true }), null);
});
