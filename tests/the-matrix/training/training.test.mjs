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
import { plan } from '../../../games/the-matrix/acts/training/hud.js';
import { layout, inClear, thumbH } from '../../../games/the-matrix/core/layout.js';
import { recorder, problems, audit, SIZES } from '../tools/overlay.mjs';
import * as P from '../../../games/the-matrix/acts/training/play.js';
import { makeCrowd, stepCrowd, touching, clearAround, makeThrong, stepThrong, packThrong, inCorridor } from '../../../games/the-matrix/acts/training/crowd.js';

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

test('scenery walkers part around the player and leave clearings in the tableau', () => {
  const C = makeThrong(200, 57, 22), me = [0, 0, 0, 2.2];
  stepThrong(C, 0, [me], 0, true);
  for (let i = 0; i < 300; i++) { me[2] += 1.4 / 30; stepThrong(C, 1 / 30, [me], me[2]); assert.equal(touching(C, me, 1), null); }
  const open = [[0, 18, 0.6, 24.5, 2.5]]; packThrong(C, [], open, 20);
  const on = C.list.filter(p => !p.off); assert.ok(on.length > 150);
  assert.ok(on.every(p => !inCorridor(open[0], p.x, p.z)));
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

// Records the boxes a HUD paints, over the shared text recorder.
function painter() {
  const R = recorder(), boxes = []; let arc = null; const c = R.c;
  Object.assign(c, { fillRect: (x, y, w, h) => boxes.push([x, y, x + w, y + h]), beginPath() { arc = null; }, arc: (x, y, r) => { arc = [x - r, y - r, x + r, y + r]; }, fill() { if (arc) boxes.push(arc); } });
  return { c, boxes, out: R.out };
}
const VIEWS = [...SIZES.split(','), '1920x1080', '960x540', '667x375t', '1024x768t'].map(v => [...v.replace('t', '').split('x').map(Number), v.endsWith('t')]);
test('HUD keeps to the edges, off the subtitles and touch controls, on every screen', async () => {
  for (const make of [g => P.steady(g, { title: 'Let go of fear, doubt and disbelief', label: 'Focus', goal: 'Muscles responding' }), g => P.timing(g, { title: 'Cut the power buses in order', label: 'Breaker' }),
    g => P.balance(g, { title: 'Do not move', label: 'It passes', noiseLabel: 'Noise', fail: 3 }), g => P.struggle(g, { title: 'Break through the membrane' }), g => P.lookAround(g, { eye: [0, 1.6, 0], title: 'Look around you', targets: [{ at: [5, 1, 5], label: 'Another pod' }] })]) {
    const { g, s } = await harness(make);
    for (const [w, h, touch] of VIEWS) for (const sub of [null, { text: 'x' }]) for (const toast of [null, { text: 'y' }]) {
      g.input.device = touch ? 'touch' : 'keys'; g.ui.sub = sub; g.ui.toast = toast; P.say(s(), 'It heard something');
      const { c, boxes, out } = painter(), at = `${s().kind} at ${w}x${h}${sub ? ' with subtitles' : ''}${toast ? ' and a toast' : ''}`;
      P.hud(c, w, h, s(), g);
      const L = layout(w, h, g), { mine } = plan(c, w, h, s(), g);
      assert.ok(boxes.length && mine.length && mine.every(Boolean), `${at}: something was dropped`);
      assert.deepEqual(problems(out, w, h, touch), [], at);
      for (const b of out) assert.ok(b.fs >= 12, `${at}: "${b.s}" is ${b.fs}px`);
      for (const b of boxes) assert.ok(b[0] >= -1 && b[2] <= w + 1 && b[1] >= -1 && b[3] <= h + 1, `${at}: off screen ${b}`);
      for (const { r } of mine) {
        assert.ok(!inClear(w, h, r.x, r.y, r.w, r.h, touch, 1), `${at}: covers the middle`);
        if (sub) assert.ok(r.b <= L.bottom.b + 1 || r.r <= L.bottom.x || r.x >= L.bottom.r, `${at}: covers subtitles`);
        if (touch) assert.ok(r.b <= h - thumbH(h) + 1 || (!L.tall && r.x >= L.bottom.x - 1 && r.r <= L.bottom.r + 1), `${at}: under the thumbs`);
      }
    }
  }
});

for (const c of mine) test(`${c.id}: overlay text stays at the edges`, async () => {
  const r = await audit(c.id, { every: 1.5 });
  assert.deepEqual(r.found, []);
});

test('a struggle paced by a line lets it finish however fast it is mashed', async () => {
  const { g, out, s } = await harness(async g => { g.lines['x.1'] = { who: 'neo', text: 'Enough! Get me out of here! Get me out!' }; g.say('x.1', { wait: false }); const r = await P.struggle(g, { during: 'x.1' }); return { r, left: g.line }; });
  let t = 0; while (!out.done && t < 600) { g.input.tap('attack'); await g.advance(3); t += 3; if (g.line) assert.ok(s().p < 1); }
  assert.equal(out.r.r, 'done'); assert.equal(out.r.left, null); assert.ok(t > 90);
});

test('lines spoken over play are never cut off', async () => {
  const cut = [];
  for (const c of mine) {
    const ch = await loadChapter(c.id), g = new Game(makeEnv(), { headless: true, auto: true, quiet: true });
    const dur = g.lineDur.bind(g); g.lineDur = l => dur(l) * 1.3; let L = null;
    g.tap = e => { if (e.type === 'line') L = e.line; else if ((e.type === 'lineEnd' || e.type === 'lineStop') && L) { if (L.t < L.dur - 0.15) cut.push(`${c.id} ${L.id}`); L = null; } };
    await g.start(ch);
    while (g.state === 'play' && g.beatT < 400) { for (const t of g.tasks) if (t.kind === 'qte') t.cancel('good'); g.step(1 / 20); await flush(); }
    assert.ifError(g.error);
  }
  assert.deepEqual(cut, []);
});

test('red-dress: a line begun as the walk through the crowd ends is heard out', async () => {
  const ch = await loadChapter('red-dress'), g = new Game(makeEnv(), { headless: true, auto: true, quiet: true });
  const meter = g.meter.bind(g); let L = null, left = null;
  g.meter = (label, v, o) => { if (label == null && !L) { g.say('bump.2', { wait: false }); L = g.line; } return meter(label, v, o); };
  g.tap = e => { if (e.type === 'beatDone' && L) left = L.dur - L.t; };
  await g.start(ch);
  while (g.state === 'play' && g.beat === 0 && g.beatT < 200) { g.step(1 / 20); await flush(); }
  assert.ifError(g.error);
  assert.ok(left !== null && left < 0.1, `cut with ${left} s left`);
});

test('blur stays readable and no shot sits inside a character', async () => {
  const bad = new Set();
  for (const c of mine) await autoplay(c.id, { dt: 1 / 15, each(g) {
    const at = `${c.id}/${g.chapter.beats[g.beat]?.id}`;
    if (g.post.blur > TUNE.blurMax + 1e-6) bad.add(`${at}: blur ${g.post.blur}`);
    if ((g.cam.mode !== 'shot' && g.cam.mode !== 'orbit') || g.post.fade > 0.5 || g.loading) return;
    for (const a of g.actors.values()) {
      if (!a.visible || /^(lie|dead|down|swim|tread|fall)/.test(a.base || '')) continue;
      const e = eyeOf(a), c = g.cam.pos, flat = Math.hypot(e[0] - c[0], e[2] - c[2]);
      if (g.cam.mode === 'orbit' ? flat < 0.35 && c[1] > a.pos[1] && c[1] < e[1] + 0.2 : Math.hypot(flat, e[1] - c[1]) < 0.2) bad.add(`${at}: camera inside ${a.id}`);
    }
  } });
  assert.deepEqual([...bad], []);
});

test('the television follows Morpheus from the old world to the ruins', async () => {
  const seen = {};
  await autoplay('construct', { beat: 1, single: true, dt: 1 / 15, each(g) {
    const id = g.line?.id; if (!id?.startsWith('tv.')) return;
    const c = peek(g); (seen[id] ||= new Set()).add(`${g.prop('tv').state}:${c.tvShot ?? '-'}`);
    assert.ok(c.tvAt <= g.time);
  } });
  assert.deepEqual(Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v].join(' ')])), { 'tv.1': '1:0 1:1', 'tv.2': '1:2', 'tv.3': '3:-', 'tv.4': '2:-' });
});
