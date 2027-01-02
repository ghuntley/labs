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
import { ch, peek, eyeOf } from '../../../games/the-matrix/acts/training/lib.js';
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

test('prompts name the control bound on the current device', async () => {
  const { g, s } = await harness(g => P.struggle(g));
  g.input.namer = a => `<${a}>`;
  assert.match(s().sub(g), /<jump>/);
  g.input.device = 'touch'; assert.match(s().sub(g), /<attack>/);
  g.input.device = 'pad'; assert.equal(P.moveName(g), 'the <move>');
});

test('bursty drag input travels as far as smooth input', () => {
  const run = burst => {
    const s = { t: 1 }, inp = { device: 'touch', mx: 0, my: 0, lookX: 0, lookY: 0 }; let x = 0, y = 0;
    for (let i = 0; i < 60; i++) { inp.lookX = i < 30 && i % burst === 0 ? 0.005 * burst : 0; inp.lookY = -inp.lookX; const [, , dx, dy] = P.steerIn(inp, s, 1 / 60, 2); x += dx; y += dy; }
    return [x, y];
  };
  const [a, b] = [run(1), run(5)];
  assert.ok(Math.abs(a[0] - 0.15 * TUNE.dragGain) < 1e-6 && Math.abs(a[0] - b[0]) < 1e-6); assert.ok(a[1] > 0, 'dragging up steers up');
});

for (const hz of [30, 144]) test(`drag steering gives the same thrust at ${hz} Hz`, () => {
  const s = { t: 1 }, inp = { device: 'touch', mx: 0, my: 0, lookX: 0.5 / TUNE.dragGain / hz, lookY: 0 };
  let sum = 0; for (let i = 0; i < hz; i++) sum += P.steerAxis(inp, s, 1 / hz)[0] / hz;
  assert.ok(Math.abs(sum - 0.25) < 0.01, String(sum));
});

test('a settling mouse and a keyboard player are not nudged by the mouse', () => {
  const inp = { device: 'keys', mx: 0, my: 0, lookX: 0.05, lookY: 0 };
  assert.equal(P.steerIn(inp, { t: 0.1 }, 1 / 60)[2], 0);
  const s = { t: 2 }; assert.ok(P.steerIn(inp, s, 1 / 60)[2] > 0);
  const k = { t: 2 }; P.steerIn({ ...inp, mx: 1 }, k, 1 / 60); k.t = 2.5; assert.equal(P.steerIn(inp, k, 1 / 60)[2], 0);
});

// Records the boxes a HUD paints.
function recorder() {
  const boxes = []; let arc = null;
  const c = { fillRect: (x, y, w, h) => boxes.push([x, y, x + w, y + h]), strokeRect() {}, measureText: t => ({ width: t.length * 8 }), fillText() {}, beginPath() { arc = null; },
    arc: (x, y, r) => { arc = [x - r, y - r, x + r, y + r]; }, fill() { if (arc) boxes.push(arc); }, stroke() { if (arc) boxes.push(arc); }, moveTo() {}, lineTo() {}, closePath() {}, setLineDash() {}, save() {}, restore() {}, translate() {}, rotate() {} };
  return { c, boxes };
}
test('gauges stay off the subject and off the subtitles', async () => {
  for (const make of [g => P.steady(g, { title: 'T' }), g => P.timing(g, { title: 'T' }), g => P.balance(g, { title: 'T', fail: 3 }), g => P.struggle(g, { title: 'T' })]) {
    const { g, s } = await harness(make);
    for (const [w, h, device] of [[1280, 720, 'keys'], [1920, 1080, 'pad'], [960, 540, 'keys'], [844, 390, 'touch'], [390, 844, 'touch']]) for (const sub of [null, { text: 'x' }]) {
      g.input.device = device; g.ui.sub = sub;
      const { c, boxes } = recorder(); P.hud(c, w, h, s(), g);
      const L = P.layout(w, h, g), hit = (b, r) => b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1];
      assert.ok(boxes.length);
      for (const b of boxes) {
        assert.ok(b[0] >= -1 && b[2] <= w + 1 && b[1] >= -1 && b[3] <= h + 1, `${s().kind} off screen at ${w}x${h}: ${b}`);
        if (h < w && !sub) assert.ok(!hit(b, [w * 0.35, h * 0.3, w * 0.65, h * 0.7]), `${s().kind} covers the centre at ${w}x${h}`);
        if (L.sub) assert.ok(!hit(b, [L.sub.left, L.sub.top, L.sub.right, L.sub.bottom]), `${s().kind} covers subtitles at ${w}x${h}: ${b}`);
      }
    }
  }
});

test('blur stays readable and no shot sits inside a character', async () => {
  const bad = new Set();
  for (const c of mine) await autoplay(c.id, { dt: 1 / 15, each(g) {
    const at = `${c.id}/${g.chapter.beats[g.beat]?.id}`;
    if (g.post.blur > TUNE.blurMax + 1e-6) bad.add(`${at}: blur ${g.post.blur}`);
    if (g.cam.mode !== 'shot' || g.post.fade > 0.5 || g.loading) return;
    for (const a of g.actors.values()) {
      if (!a.visible || /^(lie|dead|down|swim|tread|fall)/.test(a.base || '')) continue;
      const e = eyeOf(a); if (Math.hypot(e[0] - g.cam.pos[0], e[1] - g.cam.pos[1], e[2] - g.cam.pos[2]) < 0.2) bad.add(`${at}: camera inside ${a.id}`);
    }
  } });
  assert.deepEqual([...bad], []);
});
