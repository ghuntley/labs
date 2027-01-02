// Tests for the training act: coverage, shared layouts, reachability, skipping and mechanic timing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { autoplay, makeEnv } from '../../../games/the-matrix/core/headless.js';
import { SETS, loadChapter } from '../../../games/the-matrix/core/registry.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { World } from '../../../games/the-matrix/core/world.js';
import { sets } from '../../../games/the-matrix/acts/training/index.js';
import { TUNE } from '../../../games/the-matrix/acts/training/tuning.js';
import { ch, peek } from '../../../games/the-matrix/acts/training/lib.js';
import * as P from '../../../games/the-matrix/acts/training/play.js';
import { makeCrowd, stepCrowd, touching, clearAround } from '../../../games/the-matrix/acts/training/crowd.js';

const mine = CHAPTERS.filter(c => c.act === 'training');

async function harness(run, o = {}) {
  const g = new Game(makeEnv(), { headless: true, quiet: true, ...o }), out = {};
  await g.start({ id: 't', lines: {}, beats: [{ id: 'a', set: 'greybox', async run(g) { g.hero('neo', 'start'); out.r = await run(g); out.done = true; await g.wait(1e6); } }] });
  await g.advance(2);
  return { g, out, s: () => g.ui.activity };
}

test('beats cover each chapter without gaps', async () => {
  for (const c of mine) {
    const { beats } = await loadChapter(c.id);
    assert.equal(beats[0].film[0], c.film[0], c.id); assert.equal(beats.at(-1).film[1], c.film[1], c.id);
    beats.forEach((b, i) => { assert.ok(b.film[1] > b.film[0]); if (i) assert.equal(b.film[0], beats[i - 1].film[1], `${c.id}/${b.id}`); });
  }
});

test('shared sets keep their contract anchors', () => {
  const need = {
    'neb-core': { a: ['start', 'ladder', 'operator', 'console', 'emp', 'a', 'b', 'c', 'd', 'e', 'breach', 'body', 'stash', ...[0, 1, 2, 3, 4, 5, 6].flatMap(i => ['chair' + i, 'beside' + i, 'head' + i])], v: ['night', 'alarm', 'wrecked', 'dark'] },
    construct: { a: ['start', 'center', 'neo', 'morpheus', 'trinity', 'a', 'b', 'c', 'd'], v: ['chairs', 'guns'] },
    dojo: { a: ['start', 'center', 'neo', 'morpheus', 'a', 'b', 'c', 'd'], v: [] },
    'neb-quarters': { a: ['start', 'bed', 'bedside', 'chair', 'door', 'outside', 'hall_w', 'hall_e', 'lurk'], v: ['night'] },
    'neb-cockpit': { a: ['start', 'pilot', 'copilot', 'back_l', 'back_r', 'hatch'], v: ['dark', 'alarm'] },
  };
  for (const [id, n] of Object.entries(need)) { for (const a of n.a) assert.ok(SETS[id].anchors[a], `${id}.${a}`); for (const v of n.v) assert.ok(SETS[id].variants[v], `${id}/${v}`); }
  assert.deepEqual(SETS['neb-core'].anchors.chair0, [1.8, 0, 3.12, 0.524]);
  assert.equal(SETS.construct.colliders.length + (SETS.construct.variants.guns.colliders?.length || 0), 0);
});

test('standing anchors are clear of colliders', () => {
  const skip = /^(chair|console|bed|breach|outside|pilot|copilot|s\d|cypher|smith|harp|d\d|table|far|street|pod|lip|bot|start$)/;
  for (const id of ['neb-core', 'dojo', 'neb-quarters', 'neb-mess', 'tr-desert', 'tr-jump', 'tr-street']) {
    const d = sets[id], w = new World(d);
    for (const [k, a] of Object.entries(d.anchors)) {
      if (skip.test(k) || /^chair/.test(k)) continue;
      const p = [a[0], a[1], a[2]]; w.collide(p, 0.25, 1.7);
      assert.ok(Math.hypot(p[0] - a[0], p[2] - a[2]) < 0.05, `${id}.${k} is inside geometry`);
    }
  }
});

for (const c of mine) test(`${c.id}: skipping every cutscene still finishes`, async () => {
  const r = await autoplay(c.id, { quick: true, autoSkip: true, limit: 200 });
  assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done', JSON.stringify(r.stuck));
});

test('walking objectives are reachable without the autopilot teleport', async () => {
  const bad = [];
  for (const c of mine) {
    let last = null;
    await autoplay(c.id, { limit: 200, dt: 1 / 20, each(g) {
      const t = g.tasks.find(t => t.kind === 'reach' || t.kind === 'interact');
      if (t && t.stuck > 2.9 && t !== last) { last = t; bad.push(`${c.id}/${g.chapter.beats[g.beat].id}: ${g.ui.objective} @ ${g.player.pos.map(v => v.toFixed(1))}`); }
    } });
  }
  assert.deepEqual(bad, []);
});

test('view channels reset per beat', async () => {
  const { g } = await harness(async g => { ch(g, { x: 1 }); });
  assert.equal(peek(g).x, 1); g.clearBeat(); assert.equal(peek(g).x, undefined);
});

test('input buffer honours its window', () => {
  const inp = h => ({ consume: a => h && a === 'attack' });
  const s = { t: 1 }; assert.equal(P.buffered(s, inp(true), false), false);
  s.t = 1 + TUNE.inputBufferSec - 0.01; assert.equal(P.buffered(s, inp(false)), true);
  assert.equal(P.buffered(s, inp(false)), false);
  P.buffered(s, inp(true), false); s.t += TUNE.inputBufferSec + 0.01; assert.equal(P.buffered(s, inp(false)), false);
});

test('timing: inside the window scores, outside misses and widens', async () => {
  const { g, out, s } = await harness(g => P.timing(g, { n: 1 }));
  await g.advance(20);
  const S = s(), w0 = S.gauges[0].hi - S.gauges[0].lo;
  S.c = S.v > 0.5 ? 0.1 : 0.9; g.input.tap('attack'); await g.advance(1);
  assert.equal(S.miss, 1); await g.advance(30);
  assert.ok(S.gauges[0].hi - S.gauges[0].lo > w0);
  S.c = S.v; g.input.tap('jump'); await g.advance(2);
  assert.ok(out.done);
});

for (const hz of [30, 60, 144]) test(`struggle by holding takes the same time at ${hz} Hz`, async () => {
  const { g, out } = await harness(g => P.struggle(g));
  g.input.down.attack = true; let t = 0;
  while (!out.done && t < 10) { g.step(1 / hz); await flush(); t += 1 / hz; }
  const want = 1 / (TUNE.struggleHoldPerSec - TUNE.struggleDecayPerSec);
  assert.ok(Math.abs(t - want) < 0.1, `${t} vs ${want}`);
});

test('idle players are never stuck in an activity', async () => {
  const { g, out } = await harness(g => P.steady(g));
  await g.advance(62 * 10, 0.1); assert.equal(out.r, 'timeout'); assert.equal(g.ctrl, 'walk');
});

test('crowd is deterministic and freezes', () => {
  const a = makeCrowd(50, 3), b = makeCrowd(50, 3);
  for (let i = 0; i < 100; i++) { stepCrowd(a, 0.1, [[0, 0, 0]], 0, 30); stepCrowd(b, 0.1, [[0, 0, 0]], 0, 30); }
  assert.deepEqual(a.list, b.list);
  a.frozen = true; stepCrowd(a, 1); assert.deepEqual(a.list, b.list);
  const p = a.list[0]; assert.ok(touching(a, [p.x, 0, p.z]));
  clearAround(a, 0, 0, 3); assert.equal(touching(a, [0, 0, 0], 2), null);
});
