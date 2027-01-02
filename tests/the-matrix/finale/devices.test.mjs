// Every finale mechanic can be finished by touch alone, and overlays keep to the edges on every screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { Input } from '../../../games/the-matrix/core/input.js';
import { makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { CHAPTERS } from '../../../games/the-matrix/core/chapters.js';
import { layout } from '../../../games/the-matrix/core/layout.js';
import * as S from '../../../games/the-matrix/acts/finale/lib/stage.js';
import * as P from '../../../games/the-matrix/acts/finale/lib/play.js';
import * as V from '../../../games/the-matrix/acts/finale/lib/screens.js';
import { audit, recorder, problems, SIZES } from '../tools/overlay.mjs';

const { T } = S;
const mine = CHAPTERS.filter(c => c.act === 'finale');
const views = SIZES.split(',').map(v => { const [w, h] = v.replace('t', '').split('x').map(Number); return { v, w, h, touch: v.endsWith('t') }; });
const PHONE = [390, 844], WIDE = [844, 390];

async function harness(run, [w, h] = PHONE, o = {}) {
  const g = new Game(makeEnv(), { headless: true, quiet: true, aspect: w / h, ...o }), out = {};
  g.input.device = o.device || 'touch'; g.input.assist = !!o.assist;
  await g.start({ id: 't', lines: {}, beats: [{ id: 'a', set: 'hotel', async run(g) { S.begin(g); out.hero = g.hero('neo', [0, 0, -10, 0], { control: 'none' }); S.shot(g, [0, 1.6, -12], [0, 1.6, 0], { fov: 60 }); out.r = await run(g, out); out.done = true; await g.wait(1e6); } }] });
  const paint = () => { const a = g.ui.activity; if (!a) return []; const R = recorder(); a.draw(R.c, w, h, a, g); return R.out; };
  const step = async (sec, each) => { for (let i = 0; i < Math.round(sec * 60) && !out.done; i++) { each?.(g.input, i, g.ui.activity); g.step(1 / 60); await flush(); if (i % 6 === 0) paint(); } };
  await step(0.05); paint();
  return { g, out, step, paint, s: () => g.ui.activity };
}

for (const c of mine) {
  test(`${c.id}: overlays keep to the edges`, async () => {
    const r = await audit(c.id);
    assert.equal(r.state, 'done'); assert.ok(r.seen > 0);
    assert.deepEqual(r.found, []);
  });

  // Drive every mechanic through the stick and the buttons offered on screen, with no assists.
  test(`${c.id}: every mechanic finishes by touch alone`, async () => {
    const ch = await loadChapter(c.id), g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, autoSkip: true, aspect: PHONE[0] / PHONE[1] });
    await g.start(ch);
    const dt = 1 / 30; let cur = null, n = 0;
    while (g.state === 'play' && g.realTime < 900) {
      const a = g.ui.activity, I = g.input;
      if (g.ui.choices) { g.auto = false; I.choice = g.ui.choices.items.length - 1; }
      else if (a) {
        if (a !== cur) { cur = a; n++; g.auto = false; I.clear(); I.device = 'touch'; I.assist = false; }
        const offered = g.ui.touch || [], B = new Input(); B.ax = I.ax; B.ay = I.ay; B.device = 'touch';
        const task = g.tasks.find(t => t.kind === 'activity');
        g.input = B; try { for (let k = 0; k < 20 && /seek|turret/.test(a.kind); k++) task.bot(B, task); if (!/seek|turret/.test(a.kind)) task.bot(B, task); } finally { g.input = I; }
        I.mx = B.mx; I.my = B.my;
        if (/seek|turret/.test(a.kind)) { const dx = (B.ax - I.ax) * g.aspect, dy = B.ay - I.ay, d = Math.hypot(dx, dy); if (d > 0.02) { I.mx = dx / d * Math.min(1, d * 4); I.my = dy / d * Math.min(1, d * 4); } }
        if (a.kind === 'fly' && a.free && a.freeT > 2) B.tap('interact');
        for (const k in B.hit) if (B.hit[k]) { assert.ok(offered.includes(k), `${a.kind} needs ${k}`); I.tap(k); }
        for (const k of offered) { if (B.down[k]) I.press(k); else I.release(k); }
        if (Math.round(a.t * 30) % 5 === 0) a.draw(recorder().c, ...PHONE, a, g);
        assert.ok(a.t < (a.kind === 'fly' ? 120 : T.assistAfterSec), `${ch.beats[g.beat].id}/${a.kind} drags on by touch`);
      } else if (!g.auto) { I.clear(); g.auto = true; I.device = 'keys'; }
      g.step(dt); await flush();
    }
    assert.ifError(g.error); assert.equal(g.state, 'done'); assert.ok(n > 0);
  });
}

test('the mouse cursor lands under the pointer on any screen', async () => {
  for (const [w, h] of [[1280, 720], PHONE, WIDE]) {
    const k = await harness(g => P.seek(g, { targets: [{ x: 0.5, y: -0.4 }] }), [w, h], { device: 'keys' });
    const F = k.s().view, x = F.cx + 0.5 * F.S, y = F.cy + 0.4 * F.S;
    await k.step(0.1, i => { i.ax = x / w * 2 - 1; i.ay = 1 - y / h * 2; });
    assert.ok(Math.abs(k.s().x - 0.5) < 1e-6 && Math.abs(k.s().y + 0.4) < 1e-6);
  }
});

test('seek targets are thumb sized and clear of the caption and controls', async () => {
  for (const { w, h } of views.filter(v => v.touch)) {
    const k = await harness(g => P.seek(g, { text: 'Break through their trace', sub: 'Steer the signal into each relay', targets: [{ x: 0.8, y: 0.8, name: 'CORE' }] }), [w, h]);
    await k.step(0.1);
    const s = k.s(), F = s.view, L = layout(w, h, k.g), cap = Math.max(...k.paint().filter(b => !/CORE/.test(b.s)).map(b => b.y + b.h));
    assert.ok(s.r * F.S * 2 >= 44, `${w}x${h} target`);
    assert.ok(F.cy - 0.8 * F.S > cap, `${w}x${h} under caption`);
    if (L.tall) assert.ok(F.cy + F.S < h - 170, `${w}x${h} over controls`); else assert.ok(F.cx - F.S > 130, `${w}x${h} over stick`);
  }
});

test('dragging steers the cursor, the needle and the view', async () => {
  const a = await harness(g => P.seek(g, { targets: [{ x: -0.9, y: -0.9 }] }));
  await a.step(0.1, i => { i.lookX = 0.05; }); assert.ok(a.s().x > 0.2);
  const b = await harness(g => P.steady(g, {}));
  assert.deepEqual(b.g.ui.touch, []);
  await b.step(0.1, i => { i.lookX = -0.05; }); assert.ok(b.s().x < 0.4);
  const c = await harness((g, o) => P.survey(g, o.hero, { marks: [{ at: [-20, 2, -10], label: 'Left', text: 'Seen.' }] }));
  await c.step(4, (i, n) => { if (n < 40) i.lookX = 0.03; }); assert.ok(c.out.done);
});

test('holding fire on touch keeps the turret firing, and aim tolerance ignores screen shape', async () => {
  for (const size of [[1280, 720], PHONE]) {
    let shots = 0; const t = { pos: [0.3, 1.7, 0] };
    const k = await harness(g => P.turret(g, { targets: () => [t], fire: x => { if (x) shots++; }, done: () => false, cool: 0.25 }), size);
    await k.step(1.1, i => i.press('attack'));
    assert.ok(shots >= 4, `${size}: ${shots}`);
    // the same angular miss is a miss everywhere
    const far = { pos: [4, 1.6, 0] }; let hit = 0;
    const m = await harness(g => P.turret(g, { targets: () => [far], fire: x => { if (x) hit++; }, done: () => false, r: 0.09 }), size, { device: 'keys' });
    await m.step(0.1, i => i.tap('attack')); assert.equal(hit, 0);
  }
});

test('flight: a tap latches boost and a tap ends free flight', async () => {
  const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, autoSkip: true });
  await g.start(await loadChapter('flight'), 2);
  const run = async (sec, f) => { for (let i = 0; i < sec * 30; i++) { f?.(g.input, g.ui.activity); g.step(1 / 30); await flush(); } };
  while (g.ui.activity?.kind !== 'fly' && g.realTime < 60) await run(0.1);
  g.auto = false; g.input.clear(); g.input.device = 'touch';
  await run(0.1); g.input.press('sprint'); await run(0.1); g.input.release('sprint'); await run(1);
  assert.ok(g.ui.activity.boost > 0.8);
  g.input.press('sprint'); await run(0.1); g.input.release('sprint'); await run(0.1);
  assert.equal(g.ui.activity.latch, false);
  g.auto = true; while (!g.ui.choices && g.realTime < 300) await run(1 / 30);
  g.auto = false; await run(0.3); g.input.choice = 1; await run(1.5);
  assert.ok(g.ui.activity.free); g.input.device = 'touch';
  g.input.press('interact'); await run(0.1); g.input.release('interact'); await run(T.flyEndHoldSec + 0.2);
  assert.equal(g.ui.activity, null);
});

test('captions and gauges stay legible beside subtitles', async () => {
  const runs = [g => P.struggle(g, { text: 'Tear him apart from within' }), g => P.holdOn(g, { text: 'See the world as it is' }), g => P.steady(g, { text: 'Bring the EMP charge up to full', label: 'Charge stability' }),
    g => P.parry(g, { text: 'Turn his attacks aside', n: 8 }), g => P.heartbeat(g, { text: 'Will his heart to beat' }),
    (g, o) => P.survey(g, o.hero, { text: 'Take in the city', marks: [{ at: [0, 20, 40], label: 'The towers', text: 'Every window, every floor: lines of falling green.' }, { at: [5, 20, 40], label: 'The skyline' }] }),
    g => P.turret(g, { text: 'Hold the Sentinels back', targets: () => [], fire() {}, done: () => false, bar: () => ['Sentinels down 2 / 6', 0.3] })];
  for (const run of runs) for (const { v, w, h, touch } of views) {
    const k = await harness(run, [w, h], { device: touch ? 'touch' : 'keys' });
    await k.step(1.2); k.g.ui.sub = { text: 'x' };
    const boxes = k.paint(); assert.ok(boxes.length);
    assert.deepEqual(problems(boxes, w, h, touch), [], `${k.s().kind} ${v}`);
    for (const b of boxes) if (b.s.length > 1) assert.ok(b.fs >= 12, `${b.s} ${b.fs}px`);
  }
});

test('only opaque displays are exempt, and they fit narrow screens', () => {
  const g = { realTime: 20, cine: true, input: new Input(), ui: {}, screen: s => ({ t0: 0, ...s }) };
  assert.ok(V.show(g, V.code).diegetic && V.show(g, V.ecg).diegetic && V.show(g, V.title, { bg: '#000' }).diegetic);
  assert.ok(!V.show(g, V.alert).diegetic && !V.show(g, V.ecg, { full: false }).diegetic && !V.show(g, V.title).diegetic);
  for (const { v, w, h } of views) for (const s of [V.show(g, V.code, { text: 'SIGNAL LOST' }), V.show(g, V.ecg, { mode: 'flat' }), V.show(g, V.title, { text: 'THE MATRIX', sub: 'Anything is possible', bg: '#000' }), V.show(g, V.transmission, { phase: 'trace' }), V.show(g, V.transmission, { phase: 'fail', pt: -20 })]) {
    const R = recorder(); s.paint(R.c, w, h, s, g);
    assert.deepEqual(problems(R.out, w, h).filter(([k]) => k !== 'middle'), [], v);
  }
  g.cine = false;
  for (const { v, w, h, touch } of views) { g.input.device = touch ? 'touch' : 'keys'; const s = V.show(g, V.transmission, { phase: 'fail' }), R = recorder(); s.paint(R.c, w, h, s, g); assert.deepEqual(problems(R.out, w, h, touch), [], v); }
});

test('two shots keep both subjects in a portrait frame', async () => {
  const k = await harness(async (g, o) => {
    o.hero.place([0.3, 0, 2.0, 0]); const b = o.b = S.npc(g, 'b', 'trinity', [0.3, 0, 3.6, Math.PI]);
    S.shot(g, [-2.4, 1.6, 2.8], [0.3, 1.5, 2.8], { fov: 40, keep: [o.hero, b], dur: 3, push: 0.1 });
    await g.wait(1e6);
  });
  for (let i = 0; i < 2; i++) {
    for (const a of [k.out.hero, k.out.b]) { const [x, , z] = P.project(k.g, a.eye, k.g.aspect); assert.ok(z > 0 && x > 0.05 && x < 0.95, `${a.id} at ${x}`); }
    await k.step(3);
  }
});

test('buttons carry names and a tap anywhere answers the timed mechanics', async () => {
  for (const [run, name] of [[g => P.struggle(g, {}), 'Fight'], [g => P.parry(g, { n: 1 }), 'Block'], [g => P.heartbeat(g, { n: 1 }), 'Beat'], [g => P.struggle(g, { btn: 'Kick' }), 'Kick']]) {
    const k = await harness(run);
    assert.equal(k.g.ui.labels.attack, name); assert.ok(k.g.ui.tap);
    await k.step(8, (i, n) => { if (n % 5 === 0) i.tap(k.g.ui.touch[0]); });
    assert.ok(k.out.done, name); assert.equal(k.g.ui.labels, null);
  }
  const h = await harness(g => P.holdOn(g, { action: 'jump', btn: 'Rise' }));
  assert.deepEqual(h.g.ui.labels, { jump: 'Rise' }); assert.equal(V.keyName(h.g, 'jump'), 'Rise');
});

test('untagged shots pan to hold their subject on narrow screens only', async () => {
  const run = (g, o) => { o.hero.place([0, 0, -6, 0]); S.shot(g, [0, 1.6, -10], [1.6, 1.5, -6], { fov: 45 }); return g.wait(1e6); };
  const tall = await harness(run), wide = await harness(run, [1280, 720]);
  const [x] = P.project(tall.g, tall.out.hero.eye, tall.g.aspect);
  assert.ok(x > 0.15 && x < 0.85, String(x)); assert.deepEqual(tall.g.cam.pos, [0, 1.6, -10]);
  assert.deepEqual(wide.g.cam.look, [1.6, 1.5, -6]);
});
