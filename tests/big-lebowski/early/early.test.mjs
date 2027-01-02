// Timing rules and forgiveness of the custom games in the early chapters.
//   node --test tests/big-lebowski/early/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chapterIndex } from '../../../games/big-lebowski/js/core/chapters.js';
import { loadChapter, loadLayout } from '../../../games/big-lebowski/js/core/load.js';
import { Director } from '../../../games/big-lebowski/js/core/director.js';
import { pilot } from '../../../games/big-lebowski/js/core/pilot.js';
import { mulberry } from '../../../games/big-lebowski/js/core/world.js';
import { K } from '../../../games/big-lebowski/js/acts/early/tuning.js';
import { Weed } from '../../../games/big-lebowski/js/acts/early/weed.js';
import { Cruise, Wrestle, trafficPlan } from '../../../games/big-lebowski/js/acts/early/road.js';
import { Buffer, react } from '../../../games/big-lebowski/js/acts/early/lib.js';

const DT = 1 / 120;
const CHAPTERS = ['tumbleweed', 'achiever', 'ransom', 'dream', 'ringer', 'loft', 'limo', 'morning', 'dafino'];
// These wait for the player by design; every other game plays itself out.
const WAITS = new Set(['press', 'carton', 'cheque', 'scrub', 'mix', 'timing', 'mash', 'deduce', 'rattle']);

const weed = (o = {}, ground = () => 0) => new Weed({ half: 5, obs: [], gusts: [], ...o }, 500, ground);
const run = (W, sec, inp = {}) => { const ev = []; for (let t = 0; t < sec; t += DT) ev.push(...W.step(DT, inp)); return ev; };
const kinds = ev => ev.map(e => e.k);
function apex(W, hold) {
  let top = 0, t = 0; W.step(DT, { press: true, held: true });
  while (!W.grounded && t < 5) { W.step(DT, { held: hold }); top = Math.max(top, W.h); t += DT; }
  return { top, t };
}

test('a held hop reaches its tuned height in its tuned time', () => {
  const W = weed(); W.step(DT, { press: true, held: true });
  let t = DT, top = 0;
  while (W.vy > 0) { W.step(DT, { held: true }); t += DT; top = Math.max(top, W.h); }
  assert.ok(Math.abs(top - K.weedHopM) < 0.08, `apex ${top}`);
  assert.ok(Math.abs(t - K.weedHopSec) < 0.03, `time ${t}`);
});

test('letting go early gives a lower hop', () => {
  assert.ok(apex(weed(), false).top < apex(weed(), true).top * 0.8);
});

test('a press just before landing is remembered, an earlier one is not', () => {
  const { t } = apex(weed(), true);
  for (const [early, again] of [[K.bufferMs / 2000, true], [K.bufferMs / 1000 + 0.15, false]]) {
    const W = weed(); W.step(DT, { press: true, held: true });
    run(W, t - early, { held: true }); W.step(DT, { press: true, held: true });
    assert.equal(kinds(run(W, early + 0.1, { held: true })).includes('hop'), again);
  }
});

test('a hop still works for a moment after rolling off a ledge', () => {
  const ledge = d => (d > 5 ? -20 : 0);
  for (const [late, ok] of [[K.weedCoyoteMs / 2000, true], [K.weedCoyoteMs / 1000 + 0.1, false]]) {
    const W = weed({}, ledge);
    while (W.grounded) W.step(DT, {});
    run(W, late);
    assert.equal(kinds(W.step(DT, { press: true, held: true })).includes('hop'), ok);
  }
});

test('hopping clears a log; rolling into it only slows the weed', () => {
  const obs = [[20, 0, 'log', 1.5, 0.4]];
  const W = weed({ obs });
  const ev = run(W, 5);
  assert.ok(kinds(ev).includes('bump')); assert.ok(W.d > 20);
  const H = weed({ obs }); const got = [];
  while (H.d < 25) got.push(...H.step(DT, H.auto()));
  assert.ok(kinds(got).includes('clear')); assert.ok(!kinds(got).includes('bump'));
});

test('one bump grants a moment of mercy', () => {
  const W = weed({ obs: [[10, 0, 'log', 3, 0.5], [12, 0, 'log', 3, 0.5]] });
  assert.equal(kinds(run(W, 4)).filter(k => k === 'bump').length, 1);
});

test('gusts are caught generously and speed the weed up', () => {
  const W = weed({ gusts: [[15, 1.0]] });
  assert.ok(kinds(run(W, 4)).includes('gust'));
});

test('the weed stays on its course', () => {
  const W = weed(); run(W, 4, { x: 1 });
  assert.ok(W.off <= 5);
});

const LANES = [4.35, 8.05, 11.75, 15.45];
const car = (o = {}) => new Cruise({ x: 8.05, z: 0, lo: 3, hi: 17, ...o });
const drive = (C, sec, inp = {}) => { const ev = []; for (let t = 0; t < sec; t += DT) ev.push(...C.step(DT, inp)); return ev; };

test('traffic never blocks every lane', () => {
  for (let s = 1; s < 30; s++) {
    const plan = trafficPlan(mulberry(s), LANES, 400, -400);
    assert.ok(plan.length > 5);
    for (const c of plan) assert.ok(new Set(plan.filter(o => Math.abs(o.z - c.z) < 20).map(o => o.x)).size < LANES.length);
  }
});

test('keys, the action button and a pad trigger all floor it; a resting thumb does not', () => {
  const after = inp => { const C = car(); drive(C, 3, inp); return C.v; };
  assert.ok(Math.abs(after({}) - K.driveCruiseMps) < 0.01);
  assert.ok(Math.abs(after({ thumb: true, y: 1 }) - K.driveCruiseMps) < 0.01);
  for (const inp of [{ y: 1 }, { held: true, thumb: true }, { thumb: true, run: true, y: 1 }]) assert.ok(after(inp) > K.driveCruiseMps + 5);
  assert.ok(after({ y: -1 }) < K.driveCruiseMps - 5);
});

test('a collision costs speed once and the car carries on', () => {
  const C = car({ traffic: [{ x: 8.05, z: -30, v: 13 }] });
  const ev = drive(C, 6);
  assert.equal(kinds(ev).filter(k => k === 'bump').length, 1);
  assert.ok(C.v > 15);
});

test('a careful driver gets through traffic mostly unscathed', () => {
  let bumps = 0;
  for (let s = 1; s <= 10; s++) {
    const plan = trafficPlan(mulberry(s), LANES, 400, -100);
    for (const c of plan) c.z = 400 - (400 - c.z) * (1 - c.v / K.driveCruiseMps);
    const C = car({ z: 400, traffic: plan });
    while (C.z > -100) bumps += kinds(C.step(1 / 60, C.auto(LANES))).filter(k => k === 'bump').length;
  }
  assert.ok(bumps <= 8, `${bumps} bumps in ten runs`);
});

test('the runaway car can be held straight and wanders when left alone', () => {
  const out = (steer, ease = 1) => {
    let sum = 0;
    for (let s = 1; s <= 8; s++) { const W = new Wrestle({ rand: mulberry(s), ease, window: ease }); for (let t = 0; t < K.wrestleSec; t += 1 / 60) W.step(1 / 60, steer ? W.auto() : 0); sum += W.out / K.wrestleSec; }
    return sum / 8;
  };
  assert.ok(out(true) < 0.1);
  assert.ok(out(false) > 0.4);
  assert.ok(out(false, 1.4) < out(false));
});

test('the input buffer expires', () => {
  const b = new Buffer(100); b.press(); b.step(0.05); assert.ok(b.take()); assert.ok(!b.take());
  b.press(); b.step(0.2); assert.ok(!b.take());
});

async function scene(id, name, hooks = {}, o = {}) {
  const C = await loadChapter(chapterIndex(id)), i = C.scenes.findIndex(s => s.id === name);
  return new Director(C, i, await loadLayout(C.scenes[i].set), hooks, o).start();
}
async function reach(id, name, kind) {
  const g = await scene(id, name);
  for (let n = 0; n < 30 * 600 && g.game?.kind !== kind; n++) g.update(1 / 30, pilot(g, { pace: Infinity }));
  assert.equal(g.game?.kind, kind);
  return [g, g.game];
}
const play = (g, G, inp = () => ({})) => { for (let n = 0; n < 60 * 120 && g.game === G; n++) g.update(1 / 60, inp(G)); assert.notEqual(g.game, G, `${G.kind} never ended`); };

test('the ringer lands well only near the middle of the bridge', async () => {
  let [g, G] = await reach('ringer', 'bridge', 'toss');
  play(g, G, G => G.auto(g)); assert.equal(G.perfect, 1);
  [g, G] = await reach('ringer', 'bridge', 'toss');
  play(g, G, G => ({ press: G.t > 0.5 })); assert.equal(G.misses, 1);
  [g, G] = await reach('ringer', 'bridge', 'toss');
  play(g, G); assert.equal(G.misses, 1);
});

test('shushing Walter in time keeps him quiet', async () => {
  let [g, G] = await reach('ringer', 'plan', 'hush');
  play(g, G, G => G.auto(g)); assert.ok(G.hits >= 2); assert.equal(G.misses, 0);
  [g, G] = await reach('ringer', 'plan', 'hush');
  play(g, G); assert.ok(G.misses >= 2); assert.equal(G.hits, 0);
});

test('missing the exit still leaves the freeway', async () => {
  const [g, G] = await reach('ringer', 'exit', 'freeway');
  play(g, G, () => ({ x: -1 })); assert.ok(G.misses >= 1);
  for (let n = 0; n < 600 && g.mode === 'play'; n++) g.update(1 / 30, {});
  assert.notEqual(g.mode, 'play');
});

test('the Dude comes up for air even if nobody helps', async () => {
  const [g, G] = await reach('tumbleweed', 'ambush', 'dunk');
  play(g, G); assert.ok(G.t < K.dunkMaxSec + 0.1); assert.equal(G.misses, 1);
});

test('a reaction window closes on time', async () => {
  const C = await loadChapter(chapterIndex('dafino')), out = {};
  const ch = { ...C, scenes: [{ id: 'solo', title: 'solo', set: 'court', me: ['dude', 'start'], *run(g) { out.r = yield react(g, 'Now', { sec: 1 }); yield 100; } }] };
  const g = new Director(ch, 0, await loadLayout('court')).start();
  g.update(DT, {}); const win = g.window;
  let t = 0; while (!out.r && t < 5) { g.update(DT, {}); t += DT; }
  assert.equal(out.r.ok, false); assert.ok(Math.abs(t - win) < 0.05);
});

test('no game traps an idle player, and every chapter has something to do each 90 seconds', async () => {
  for (const id of CHAPTERS) {
    const C = await loadChapter(chapterIndex(id)); let gap = 0, worst = 0, games = 0;
    for (let i = 0; i < C.scenes.length; i++) {
      const g = new Director(C, i, await loadLayout(C.scenes[i].set), { on(e) { if (e === 'gameEnd') games++; } }).start();
      while (g.mode === 'play' && g.time < 900) {
        const G = g.game, busy = G || g.free || g.ask || g.doc_ || g.cueS;
        gap = busy ? 0 : gap + 1 / 30; worst = Math.max(worst, gap);
        const idle = G && !WAITS.has(G.kind);
        if (idle) assert.ok(G.t < 90, `${id}/${C.scenes[i].id}: ${G.kind} never ends on its own`);
        g.update(1 / 30, idle ? {} : pilot(g, { pace: Infinity }));
      }
      assert.equal(g.mode, 'end', `${id}/${C.scenes[i].id}`);
    }
    assert.ok(games > 0, id); assert.ok(worst < 95, `${id}: ${Math.round(worst)} s with nothing to do`);
  }
});

test('every photograph the chapters show exists', () => {
  const dir = new URL('../../../games/big-lebowski/', import.meta.url);
  for (const id of CHAPTERS) for (const [, n] of fs.readFileSync(new URL(`js/acts/early/${id}.js`, dir), 'utf8').matchAll(/art\.photo\('(\w+)'\)/g)) assert.ok(fs.existsSync(new URL(`assets/x/early/${n}.webp`, dir)), n);
});
