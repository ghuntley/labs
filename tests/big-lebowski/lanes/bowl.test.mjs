import test from 'node:test';
import assert from 'node:assert/strict';
import { Director } from '../../../games/big-lebowski/js/core/director.js';
import { prepare } from '../../../games/big-lebowski/js/core/load.js';
import { pilot } from '../../../games/big-lebowski/js/core/pilot.js';
import { SFX, LOOPS } from '../../../games/big-lebowski/js/core/cues.js';
import { MOVES } from '../../../games/big-lebowski/js/core/moves.js';
import { ALLPINS } from '../../../games/big-lebowski/js/bowl/lane.js';
import { readSwipe, Control, swipeThrow, intentFor, execute } from '../../../games/big-lebowski/js/bowl/control.js';
import { trace, simulate } from '../../../games/big-lebowski/js/bowl/physics.js';
import { sheet, liveTotal, total } from '../../../games/big-lebowski/js/bowl/score.js';
import { Card } from '../../../games/big-lebowski/js/bowl/index.js';
import { BT } from '../../../games/big-lebowski/js/bowl/tuning.js';

const L = { in: 1, h: 5, b: [-30, -30, 30, 30], c: [], f: [], a: { start: [0, 0, 6, 0], side: [2, 0, 6, 0] } };
function scene(run, o = {}) {
  const ev = [];
  const g = new Director(prepare({ id: 't', n: 1, i: 0, title: 'T' }, { lines: '', scenes: [{ set: 'alley', cast: { walter: 'side', q: ['side', 'idle', { model: 'quintana' }] }, run }] }), 0, L, { on: (e, x) => ev.push([e, x]) }, o);
  g.ev = ev; return g.start();
}
function play(o, { opts, input, limit = 400, each } = {}) {
  let res; const g = scene(function* (g) { res = yield g.bowl(o); }, opts);
  let t = 0; const dt = 1 / 60;
  while (g.mode === 'play' && t < limit) {
    g.update(dt, input ? input(g) : pilot(g)); t += dt;
    if (typeof g.cam === 'function') { const c = g.cam(dt, g, null); assert.ok([...c.pos, ...c.at, c.fov].every(Number.isFinite), 'camera'); }
    for (const k in g.loops) assert.ok(LOOPS.includes(k));
    for (const id in g.cast) { const a = g.cast[id]; assert.ok(MOVES[a.anim], a.anim); if (a.once) assert.ok(MOVES[a.once.anim], a.once.anim); }
    each?.(g);
  }
  assert.equal(g.mode, 'end', `finished ${JSON.stringify(o)}`);
  for (const [e, x] of g.ev) if (e === 'sfx') assert.ok(SFX.includes(x.n), x.n);
  return { res, g, t, sfx: g.ev.filter(e => e[0] === 'sfx').map(e => e[1].n) };
}

test('a player frame completes and sounds right', () => {
  const { res, g, sfx, t } = play({ frames: 1, force: 'strike', replay: false });
  assert.deepEqual(res.rolls, [10]); assert.equal(res.strikes, 1); assert.equal(res.score, 20);
  for (const s of ['bowlrelease', 'strike']) assert.ok(sfx.includes(s), s);
  assert.ok(t < 12, `took ${t}s`);
  assert.equal(g.me.z, 6); assert.deepEqual(Object.keys(g.state.lanes), []);
});

test('several frames with the sweep between', () => {
  const seen = [];
  const { res, sfx } = play({ frames: 3, target: 10, goal: 'Go', force: i => [7, 3, 'gutter', 5, 'strike'][i], onRoll: (g, r) => { seen.push(r); }, replay: true });
  assert.deepEqual(res.rolls, [7, 3, 0, 5, 10]); assert.equal(res.spares, 1); assert.equal(res.gutters, 1); assert.equal(res.pins, 25);
  assert.ok(seen[1].spare && seen[2].gutter && seen[4].strike); assert.equal(seen[0].left.length, 3);
  for (const s of ['sweep', 'ballreturn', 'gutter', 'pins']) assert.ok(sfx.includes(s), s);
});

test('every option completes', () => {
  const cases = [
    { rolls: 2, cpu: 0.8, who: 'walter', lane: 2, quick: true },
    { pins: [7, 10], cpu: 1, force: 'strike', quick: true },
    { cpu: 0.5, force: [10], ball: '#ff0000', cam: false, quick: true },
    { cpu: true, foul: true, force: 8, back: false },
    { who: 'q', cpu: 0.9, style: 'showboat', force: 'strike', quick: true },
    { cpu: 0.6, style: 'sloppy', quick: true, lane: -3 },
    { origin: { x: 5, y: 1, z: 3, ry: 1 }, scale: 10, cpu: 0.7, quick: true },
    { origin: 'side', quick: true },
    { teach: 'easy' }, { teach: 'power', quick: true }, { teach: 'hook', quick: true },
    { cam: { pos: [0, 2, 5], at: [0, 0, -10] }, quick: true, cpu: 0.5 },
    { who: null, cpu: 0.5, quick: true },
  ];
  for (const o of cases) { const { res } = play(o); assert.equal(res.rolls.length, o.rolls || 1); }
});

test('slow motion and the showboat', () => {
  const a = play({ who: 'q', cpu: 1, force: 'strike', style: 'showboat', slow: true, back: false });
  assert.equal(a.res.strikes, 1); assert.ok(a.t > 10);
  assert.ok(Math.abs(a.g.a('q').z) < 1.2, 'left at the line');
});

test('quick is quicker', () => {
  const o = { cpu: 1, force: 'strike', replay: false };
  assert.ok(play({ ...o, quick: true }).t < play(o).t * 0.75);
});

test('assists give a one-button throw', () => {
  let phases = new Set();
  const { res } = play({ rolls: 1 }, { opts: { assist: true }, each: g => { if (g.hud.track) phases.add(g.hud.track.label); } });
  assert.equal(phases.size, 1); assert.ok(res.pins >= 7);
});

test('background lanes run side by side and leave the HUD alone', () => {
  const done = [];
  const g = scene(function* (g) {
    g.add('b1', [3, 4, 0], 'idle', { model: 'bowler' }); g.add('b2', [5, 4, 0], 'idle', { model: 'bowler2' });
    g.spawn((function* () { done.push(yield g.bowl({ who: 'b1', lane: 3, cpu: 0.7, bg: true, frames: 2 })); })(), true);
    g.spawn((function* () { done.push(yield g.bowl({ who: 'b2', lane: -2, cpu: 0.7, bg: true })); })(), true);
    g.hud.goal = 'mine'; yield 60;
  });
  let most = 0;
  for (let i = 0; i < 60 * 59; i++) { g.update(1 / 60, {}); most = Math.max(most, Object.keys(g.state.lanes || {}).length); assert.equal(g.hud.goal, 'mine'); assert.equal(g.cam, null); }
  assert.equal(most, 2); assert.equal(done.length, 2);
});

test('resuming past a game', () => {
  let res; const g = scene(function* (g) { g.spawn(g.bowl({ who: 'walter', lane: 4, cpu: 0.7, bg: true }), true); res = yield g.bowl({ frames: 2, force: 'strike' }); g.mark('after'); yield 5; }, { until: 0 });
  assert.deepEqual(res.rolls, [10, 10]);
  for (let i = 0; i < 120; i++) g.update(1 / 60, {});
  assert.ok(g.state.lanes.bowl4, 'background bowling resumes');
});

// ---- controls
const stroke = (f, dur = 0.2, n = 12) => Array.from({ length: n + 1 }, (_, i) => [...f(i / n), i / n * dur]);
test('swipes', () => {
  const up = readSwipe(stroke(u => [0.5, 0.8 - 0.4 * u]));
  assert.ok(Math.abs(up.ang) < 1e-6 && up.hook === 0);
  assert.ok(readSwipe(stroke(u => [0.5, 0.8 - 0.4 * u], 0.1)).power > readSwipe(stroke(u => [0.5, 0.8 - 0.4 * u], 0.5)).power);
  const hook = readSwipe(stroke(u => [0.5 + Math.sin(u * Math.PI) * 0.06, 0.8 - 0.4 * u]));
  assert.ok(hook.hook > 0.4, `hook ${hook.hook}`);
  assert.ok(readSwipe(stroke(u => [0.5 - Math.sin(u * Math.PI) * 0.06, 0.8 - 0.4 * u])).hook < -0.4);
  assert.ok(readSwipe(stroke(u => [0.5 + 0.1 * u, 0.8 - 0.4 * u])).ang > 0.2);
  assert.ok(readSwipe(stroke(u => [0.5 + 0.2 * u, 0.8])).slide > 0);
  assert.equal(readSwipe(stroke(() => [0.5, 0.5])), null);
  const I = intentFor(ALLPINS);
  assert.ok(Math.abs(trace(swipeThrow(I, hook)).x - I.ideal) < 0.01);
  assert.ok(trace(swipeThrow(I, { ...up, ang: 0.4 })).x > 0.25);
});

test('a swipe through the game throws the ball', () => {
  let k = 0;
  const { res } = play({ rolls: 1, quick: true }, { input: g => {
    if (g.time < 0.5) return { thumb: true };
    k++; const u = Math.min(1, (k - 1) / 10), p = { thumb: true, px: 0.5, py: 0.8 - 0.4 * u };
    return k === 1 ? { ...p, ppress: true, pdown: true } : k <= 11 ? { ...p, pdown: true } : k === 12 ? { ...p, prelease: true } : { thumb: true };
  } });
  assert.equal(res.rolls.length, 1);
});

test('a gamepad keeps the aim meter; a stray tap offers it on touch', () => {
  let seen = false;
  play({ rolls: 1, quick: true }, { input: g => { if (g.time < 0.5) return { thumb: true, x: 0.5 }; if (g.hud.track) seen = true; return { thumb: true, press: g.time > 0.6 && Math.round(g.time * 60) % 20 === 0 }; } });
  assert.ok(seen);
  let offered = false;
  play({ rolls: 1, quick: true }, { input: g => {
    const k = Math.round(g.time * 60);
    if (k === 30) return { thumb: true, px: 0.5, py: 0.5, ppress: true, pdown: true };
    if (k === 33) return { thumb: true, px: 0.5, py: 0.5, prelease: true };
    if (k > 30 && k < 33) return { thumb: true, px: 0.5, py: 0.5, pdown: true };
    if (k > 40 && g.hud.buttons?.act) offered = true;
    return { thumb: true, press: k > 60 && k % 30 === 0 };
  } });
  assert.ok(offered);
});

test('timing decides the throw', () => {
  const I = intentFor(ALLPINS);
  assert.equal(simulate(execute(I, 0, 0), ALLPINS, { record: false }).count >= 8, true);
  const off = trace(execute(I, 0, 0.7)).x, on = trace(execute(I, 0.02, -0.02)).x;
  assert.ok(Math.abs(on - I.target) < 0.01); assert.ok(Math.abs(off - I.target) > 0.15);
});

test('aiming moves at once and is frame-rate independent', () => {
  const run = hz => { const c = new Control(ALLPINS); const t0 = c.I.target; for (let i = 0; i < hz / 2; i++) c.step(1 / hz, { x: 1 }); return c.I.target - t0; };
  assert.ok(Math.abs(run(30) - run(144)) < 0.01); assert.ok(run(60) > 0.05);
  const c = new Control(ALLPINS), t0 = c.I.target; c.step(1 / 60, { x: -1 }); assert.ok(c.I.target < t0);
  c.step(1 / 60, { press: true }); assert.equal(c.phase, 'aim', 'guard against a carried-over press');
  for (let i = 0; i < 20; i++) c.step(1 / 60, {}); c.step(1 / 60, { press: true }); assert.equal(c.phase, 'power');
  let L = null; for (let i = 0; i < 60 * 20 && !L; i++) L = c.step(1 / 60, {}); assert.ok(L, 'meters never hang');
  assert.ok(BT.powerZone > 0);
});

test('score sheets', () => {
  const s = sheet([10, 7, 3, 9, 0]);
  assert.deepEqual(s[0].marks, ['X']); assert.equal(s[0].total, 20); assert.deepEqual(s[1].marks, ['7', '/']); assert.deepEqual(s[2].marks, ['9', '–']);
  assert.deepEqual(sheet(Array(12).fill(10))[9].marks, ['X', 'X', 'X']);
  assert.equal(liveTotal(Array(12).fill(10)), 300); assert.equal(liveTotal([10, 3]), 16);
  const g = [10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1]; assert.equal(liveTotal(g), total(g)); assert.equal(total(g), 167);
  assert.deepEqual(sheet([10, 6, 4], 5).slice(0, 2).map(f => f.total), [20, 35]);
  const c = new Card({ frames: 10 }); while (c.more) c.add([]); assert.equal(c.res.score, 300); assert.equal(c.res.rolls.length, 12);
});
