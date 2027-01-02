// Movement, combat timing, courses, tasks and graphics selection.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../games/neuromancer/core/game.js';
import { parse } from '../../games/neuromancer/core/script.js';
import { T, FEEL, FOES } from '../../games/neuromancer/core/tuning.js';
import { Course, COURSES, coursePilot } from '../../games/neuromancer/core/course.js';
import { Task, TASKS } from '../../games/neuromancer/core/tasks.js';
import { LAYOUTS, moveBody, findPath, free } from '../../games/neuromancer/core/layouts.js';
import { shapeStick } from '../../games/neuromancer/js/input.js';
import { autoQuality, lowerTier, Governor, TIERS, QUALITY, renderScale } from '../../games/neuromancer/js/gfx/quality.js';

const DT = 1 / 60;
const make = (body, o = {}, set = 'garden') => { const g = new Game(parse(`# 1 | T | P\n@ ${set} case | Here\n${body}\n: after`), o); g.update(DT); g.events.length = 0; return g; };
const run = (g, sec, inp = {}, dt = DT) => { for (let i = 0; i < Math.round(sec / dt); i++) g.update(dt, inp); };
const types = g => g.events.map(e => e.type);
const arena = (foes = 'guard', o) => { const g = make(`fight ${foes} | Fight`, o, 'port'); Object.assign(g.p, { x: 0, z: 0, yaw: 0 }); g.camYaw = 0; g.foes.forEach((f, i) => Object.assign(f, { x: i * 1.2, z: 1.5, cool: 99 })); return g; };
const still = { mx: 0, my: 0, camYaw: 0 };

test('movement answers at once, stops quickly and ignores frame rate', () => {
  const g = make('reach pond | Go'); const z0 = g.p.z;
  g.update(DT, { my: 1 }); assert.ok(g.p.z < z0, 'moves on the first step');
  run(g, T.accelSec + 0.02, { my: 1 }); assert.ok(Math.abs(Math.hypot(g.p.vx, g.p.vz) - T.jogMps) < 0.01);
  run(g, T.stopSec + 0.02); assert.equal(Math.hypot(g.p.vx, g.p.vz), 0);
  const far = dt => { const h = make('reach pond | Go'); run(h, 1, { my: 1 }, dt); return h.p.z; };
  assert.ok(Math.abs(far(1 / 30) - far(1 / 144)) < 0.15);
});

test('walls hold and every mark is reachable', () => {
  const p = { x: 0, z: 0 }; moveBody(LAYOUTS.port, p, 50, 3); assert.ok(p.x <= 10 && p.z > 2, 'slides along the edge');
  for (const [id, L] of Object.entries(LAYOUTS)) {
    const [sx, sz] = L.marks.start;
    for (const [m, [x, z]] of Object.entries(L.marks)) {
      if (!free(L, x, z, 0.32)) continue;
      const b = { x: sx, z: sz };
      for (const [tx, tz] of findPath(L, sx, sz, x, z)) for (let i = 0; i < 2000; i++) { const d = Math.hypot(tx - b.x, tz - b.z); if (d < 0.1) break; const k = Math.min(0.15, d) / d; moveBody(L, b, (tx - b.x) * k, (tz - b.z) * k, 0.32); }
      assert.ok(Math.hypot(b.x - x, b.z - z) < T.arriveM, `${id}.${m} unreachable`);
    }
  }
});

test('interacting, examining and gathering', () => {
  const g = make('* a | Thing | Text\ngather a,b | Look');
  g.update(DT, { press: true }); assert.deepEqual(types(g), ['deny']);
  Object.assign(g.p, { x: -3, z: 5 }); g.update(DT, { press: true }); assert.deepEqual(g.goal.left, ['b']);
  g.update(DT, { press: true }); assert.equal(g.notes[0].title, 'Thing'); assert.equal(g.stats.looks, 1);
  Object.assign(g.p, { x: 3, z: 6 }); g.update(DT, { press: true }); g.update(DT); assert.equal(g.mode, 'say'); assert.equal(g.score, 300);
});

test('while exploring, the dodge key and stray clicks use what is in reach and nothing else', () => {
  const g = make('go a | Use');
  run(g, 0.5); g.update(DT, { dash: true }); g.update(DT, { press: true, click: true }); g.update(DT, { alt: true, click: true });
  assert.deepEqual(types(g), []); assert.equal(g.p.st, 'move');
  const h = make('go a | Use'); Object.assign(h.p, { x: -3, z: 5 });
  h.update(DT, { dash: true }); assert.equal(h.mode, 'play', 'a press carried over from dialogue is ignored');
  run(h, T.looseGraceSec); h.update(DT, { dash: true }); assert.ok(types(h).includes('goalDone'));
});

test('an injured leg slows every pace', () => {
  const g = new Game(parse('# 1 | T | P\n@ garden case | Here | limp=1\nreach pond | Go')); g.update(DT);
  run(g, 0.3, { my: 1 }); assert.ok(Math.abs(Math.hypot(g.p.vx, g.p.vz) - T.jogMps * T.limpPace) < 0.01);
});

test('dialogue waits a beat, skips to the next choice and remembers it', () => {
  const g = make(': one\n: two\n? pick\n- a {fa}\n- b {fb}\n.\nif fb\n: chose b\nfi');
  g.update(DT, { press: true }); assert.equal(g.line.text, 'one');
  run(g, 0.15); g.update(DT, { press: true }); assert.equal(g.line.text, 'two');
  g.skipTalk(); g.update(DT); assert.equal(g.mode, 'choose');
  g.choose(1); g.update(DT); assert.equal(g.line.text, 'chose b');
});

test('strikes land on time, freeze briefly and chain', () => {
  const g = arena(), f = g.foes[0];
  g.update(DT, { ...still, press: true }); assert.equal(g.p.st, 'strike');
  run(g, T.strikeHitSec - 2 * DT, still); assert.equal(f.hp, f.max);
  run(g, 3 * DT, still); assert.equal(f.hp, f.max - T.strikeDmg); assert.ok(g.stop > 0 && g.stop <= T.hitStopMs / 1000);
  run(g, 0.3, still); g.update(DT, { ...still, press: true }); assert.equal(g.p.act, 1);
});

test('an early press is buffered and a stale one is dropped', () => {
  const tryAt = lead => {
    const g = arena(); g.p.st = 'hurt'; g.p.stT = 0.3 - lead; g.update(DT, { ...still, press: true }); run(g, lead + 0.05, still); return types(g).includes('swing');
  };
  assert.ok(tryAt(T.bufferMs / 1000 - 0.05)); assert.ok(!tryAt(T.bufferMs / 1000 + 0.06));
});

test('a dodge pressed during hit stop comes out after it', () => {
  const g = arena(); g.update(DT, { ...still, press: true });
  while (!(g.stop > 0)) g.update(DT, still);
  g.update(DT, { ...still, dash: true }); run(g, 0.15, still); assert.ok(types(g).includes('dash'));
});

test('a perfect dodge opens a short window for a counter', () => {
  const after = wait => {
    const g = arena('heavy'); g.update(DT, { ...still, dash: true }); g.hurtPlayer(10);
    run(g, wait, still); Object.assign(g.foes[0], { x: g.p.x, z: g.p.z + 1.2, st: 'move' });
    g.update(DT, { ...still, press: true }); run(g, 0.15, still); return g.foes[0].max - g.foes[0].hp;
  };
  assert.equal(after(0.8), T.strikeDmg * T.counterDmg);
  assert.equal(after(T.counterSec + 0.2), T.strikeDmg);
});

test('strikes are drawn to a nearby foe', () => {
  const g = arena(); g.foes[0].z = 3; g.p.yaw = 2.5;
  g.update(DT, { ...still, press: true }); run(g, 0.12, still); assert.ok(g.foes[0].hp < g.foes[0].max);
});

test('damage has mercy frames, a last sliver and dodging', () => {
  const g = arena();
  g.hurtPlayer(10); g.hurtPlayer(10); assert.equal(g.p.hp, 90);
  run(g, T.mercySec + 0.05, still); g.hurtPlayer(500, null, 'x'); assert.equal(g.p.hp, 4);
  run(g, T.mercySec + 0.05, still); g.update(DT, { ...still, dash: true }); g.hurtPlayer(50); assert.equal(g.p.hp, 4); assert.ok(types(g).includes('perfect'));
  run(g, 1, still); g.hurtPlayer(50, null, 'Down'); assert.equal(g.mode, 'failed');
  g.retry(); assert.equal(g.mode, 'failed', 'retry waits'); run(g, T.retrySec + 0.05); g.retry();
  assert.equal(g.mode, 'play'); assert.equal(g.p.hp, T.hp); assert.ok(Math.abs(g.ease - T.adaptPerFail) < 1e-9);
  const a = arena('guard', { assist: true }); a.hurtPlayer(20); assert.equal(a.p.hp, 100 - 20 * T.assistDmg);
});

test('foes telegraph, take turns and miss their first shot', () => {
  for (const f of Object.values(FOES)) assert.ok(f.wind >= 0.45);
  const g = arena('guard*5'); g.foes.forEach((f, i) => Object.assign(f, { x: Math.sin(i) * 1.8, z: Math.cos(i) * 1.8, cool: 0 }));
  let most = 0; for (let i = 0; i < 400; i++) { g.p.hp = 100; g.update(DT, still); most = Math.max(most, g.foes.filter(f => f.st === 'wind').length); }
  assert.ok(most >= 1 && most <= T.attackTokens);
  const r = arena('gunner'); Object.assign(r.foes[0], { z: 7, cool: 0 });
  while (!types(r).includes('foeShot')) r.update(DT, still);
  assert.equal(r.p.hp, 100);
});

test('feel switches turn patterns off', () => {
  FEEL.hitStop = false;
  try { const g = arena(); g.update(DT, { ...still, press: true }); run(g, 0.12, still); assert.ok(g.stop <= 0); } finally { FEEL.hitStop = true; }
});

test('stealth: being seen fails, cloaking hides', () => {
  const g = make('sneak dock | Sneak | 1', {}, 'port'), f = g.foes[0];
  const stare = () => { g.p.x = f.x; g.p.z = f.z + 1; g.update(DT, still); };
  g.update(DT, { ...still, alt: true }); assert.ok(g.p.cloaked);
  for (let i = 0; i < 60; i++) stare(); assert.equal(g.alert, 0);
  g.update(DT, { ...still, alt: true }); for (let i = 0; i < 90 && g.mode === 'play'; i++) stare();
  assert.equal(g.mode, 'failed');
});

test('every course is finishable and deterministic', () => {
  for (const id in COURSES) {
    if (COURSES[id].raid) continue;
    const fly = seed => { const c = new Course(id, { seed, lines: [{ t: 'say', text: 'x' }] }); let n = 0; while (!c.done && !c.failed) { c.step(1 / 30, coursePilot(c)); n += c.events.filter(e => e.type === 'line').length; c.events.length = 0; } return { c, n }; };
    for (const seed of [1, 2, 3]) { const { c, n } = fly(seed); assert.ok(c.done, `${id} seed ${seed}: ${c.why}`); assert.equal(n, 1); assert.ok(c.t > 10 && c.t < 60); }
    assert.equal(fly(5).c.score, fly(5).c.score);
  }
});

test('course rules: boost, roll, mercy, combos', () => {
  const c = new Course('mainline'); c.items = [];
  for (let i = 0; i < 120; i++) c.step(DT, { boost: true });
  assert.ok(c.speed > c.def.speed * 1.4 && c.boost < 0.5);
  c.step(DT, { roll: true }); assert.equal(c.hurt(10), false);
  for (let i = 0; i < 40; i++) c.step(DT, {});
  assert.ok(c.hurt(10)); assert.equal(c.hurt(10), false); assert.equal(c.hp, 90);
  c.award(100, 'bit'); c.award(100, 'bit'); assert.equal(c.combo, 2);
  for (let i = 0; i < 20; i++) { c.safe = 0; c.hurt(20, 'ice'); } assert.ok(c.failed);
  const s = new Course('home'); for (let i = 0; i < 20; i++) { s.safe = 0; s.hurt(50); } assert.equal(s.hp, 100);
});

test('every task can be done, and misses widen the window', () => {
  for (const k in TASKS) for (const o of [{}, { assist: true }, { quick: true }]) {
    const t = new Task(k, o); for (let i = 0; i < 3600 && !t.done; i++) t.step(DT, t.pilot()); assert.ok(t.done, k);
  }
  const t = new Task('timing'); t.t = 1; t.goal = 0.7; const w = t.window; t.step(DT, { press: true }); assert.ok(t.window > w);
  const s = new Task('seq'); s.show = 0; s.step(DT, { pick: (s.pattern[0] + 1) % 4 }); assert.equal(s.got, 0); assert.ok(s.show > 0);
  const h = new Task('steady'); // one-button play
  for (let i = 0; i < 3600 && !h.done; i++) h.step(DT, { held: i === 0 || h.pos < h.band }); assert.ok(h.done);
});

test('sticks, tiers and the frame governor', () => {
  assert.deepEqual(shapeStick(0.1, 0.1), [0, 0]); assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
  assert.equal(autoQuality({ gpu: 'ANGLE (SwiftShader)' }), 'min'); assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true }), 'low'); assert.equal(autoQuality({ gpu: 'NVIDIA RTX', cores: 8 }), 'high');
  assert.equal(lowerTier('low'), 'low'); assert.equal(lowerTier('high'), 'medium');
  for (let i = 1; i < TIERS.length; i++) assert.ok(QUALITY[TIERS[i]].maxPx > QUALITY[TIERS[i - 1]].maxPx);
  const g = new Governor(), out = new Set(); for (let i = 0; i < 600; i++) out.add(g.sample(0.06));
  assert.ok(out.has('resize') && out.has('lower'));
});

test('capable phones start sharper and every screen spends its pixel budget', () => {
  assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true, side: 393 }), 'medium');
  assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true, side: 820 }), 'medium');
  assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true, side: 393, cap: 'low' }), 'low');
  assert.equal(autoQuality({ gpu: 'ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)', mobile: true, memory: 8 }), 'medium');
  assert.equal(autoQuality({ gpu: 'Adreno (TM) 610', mobile: true, memory: 4 }), 'low');
  assert.equal(autoQuality({ gpu: 'Mali-G52', mobile: true, memory: 8 }), 'low');
  assert.equal(autoQuality({ gpu: 'Mali-G710', mobile: true, memory: 8 }), 'medium');
  for (const t of TIERS) for (const [w, h, dpr] of [[390, 844, 3], [820, 1180, 2], [1280, 720, 1], [2560, 1440, 2]]) {
    const q = QUALITY[t], s = renderScale(q, w, h, dpr);
    assert.ok(s <= dpr + 1e-9 && w * h * s * s <= q.maxPx * 1.001, `${t} ${w}x${h}`);
    assert.ok(Math.abs(renderScale(q, w, h, dpr, 0.8) - s * 0.8) < 1e-9, 'the governor still bites at the cap');
  }
  assert.ok(renderScale(QUALITY.low, 390, 844, 3) > 1);
  assert.equal(renderScale(QUALITY.medium, 1280, 720, 1), 1);
  // a steady 30 frames a second from a battery saver keeps full resolution
  const g = new Governor(); for (let i = 0; i < 900; i++) assert.notEqual(g.sample(1 / 30), 'lower');
  assert.equal(g.dyn, 1);
});
