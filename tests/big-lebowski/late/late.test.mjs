// Timing rules and forgiveness of the custom games in the late chapters.
//   node --test tests/big-lebowski/late/
import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterIndex } from '../../../games/big-lebowski/js/core/chapters.js';
import { loadChapter, loadLayout } from '../../../games/big-lebowski/js/core/load.js';
import { Director } from '../../../games/big-lebowski/js/core/director.js';
import { pilot } from '../../../games/big-lebowski/js/core/pilot.js';
import { TEMPO } from '../../../games/big-lebowski/js/core/cues.js';
import { K } from '../../../games/big-lebowski/js/acts/late/tuning.js';
import { metronome, react } from '../../../games/big-lebowski/js/acts/late/lib.js';
import { fend, heave, pound } from '../../../games/big-lebowski/js/acts/late/play.js';

const DT = 1 / 120;
const CHAPTERS = ['marmot', 'autobahn', 'larry', 'treehorn', 'gutterballs', 'malibu', 'showdown', 'abides'];
// These wait for the player by design; every other custom game plays itself out.
const WAITS = new Set(['stir', 'flip', 'smash', 'hammer', 'rub']);

async function scene(id, name, hooks = {}, o = {}) {
  const C = await loadChapter(chapterIndex(id)), i = C.scenes.findIndex(s => s.id === name);
  return new Director(C, i, await loadLayout(C.scenes[i].set), hooks, o).start();
}
// Plays up to the first game of a kind.
async function reach(id, name, kind, o) {
  const g = await scene(id, name, {}, o);
  for (let n = 0; n < 30 * 600 && g.game?.kind !== kind; n++) g.update(1 / 30, pilot(g));
  assert.equal(g.game?.kind, kind);
  return [g, g.game];
}
// A bare stage for one shared game.
async function solo(make, hooks) {
  const C = await loadChapter(chapterIndex('malibu')), out = {};
  const ch = { ...C, scenes: [{ id: 'solo', title: 'solo', set: 'chief', me: ['dude', 'start'], *run(g) { out.r = yield make(g); yield 100; } }] };
  const g = new Director(ch, 0, await loadLayout('chief'), hooks).start();
  g.update(DT, {});
  return { g, G: g.game, out };
}
const idle = (g, sec) => { for (let t = 0; t < sec; t += DT) g.update(DT, {}); };
const until = (g, f, inp = {}) => { for (let n = 0; n < 120 * 120 && !f(); n++) g.update(DT, typeof inp === 'function' ? inp() : inp); assert.ok(f(), 'never got there'); };

test('custom games forgive an idle player, except the chase', async () => {
  for (const id of CHAPTERS) {
    const C = await loadChapter(chapterIndex(id));
    for (const sc of C.scenes) {
      const g = await scene(id, sc.id);
      for (let n = 0; n < 30 * 900 && g.mode === 'play'; n++) {
        const G = g.game, mine = G?.hit && !WAITS.has(G.kind);
        if (mine) assert.ok(G.t < 90, `${id}/${sc.id}: ${G.kind} never ends`);
        g.update(1 / 30, mine ? {} : pilot(g));
      }
      assert.equal(g.mode, sc.id === 'chase' ? 'fail' : 'end', `${id}/${sc.id}`);
    }
  }
});

test('the beat follows the music and falls back to its own clock', async () => {
  let M, now = null;
  const { g } = await solo(g => { g.setMusic('psych'); M = metronome(g, 'psych'); return g.press('wait'); }, { beat: () => now });
  assert.equal(M.spb, 60 / TEMPO.psych);
  idle(g, 2); assert.ok(Math.abs(M.beat - 2 / M.spb) < 0.05);
  now = M.t + 0.1; for (let i = 0; i < 120; i++) { now += DT; g.update(DT, {}); }
  assert.ok(Math.abs(M.t - now) < 0.01, 'small drift is eased out');
  now = M.t + 0.25; g.update(DT, {}); assert.ok(Math.abs(M.t - now) < 0.02);
});

test('dance steps count just inside the window and not just outside', async () => {
  for (const [off, hit] of [[0, 2], [K.danceWindowMsG - 40, 1], [K.danceWindowMsG + 40, 0], [-(K.danceWindowMsG - 40), 1], [-(K.danceWindowMsG + 40), 0]]) {
    const [g, G] = await reach('gutterballs', 'number', 'climb');
    const n = G.notes[0], spb = 60 / TEMPO.psych, w = g.window;
    until(g, () => (g.vars.beat - n.b) * spb * 1000 + DT * 1000 >= off * w);
    g.update(DT, { press: true });
    assert.equal(Math.max(0, n.done), hit, `step ${off} ms off the beat`);
  }
});

test('a late jump clears a bar inside the grace period only', async () => {
  for (const [late, ok] of [[-200, true], [K.chaseCoyoteMs - 50, true], [K.chaseCoyoteMs + 60, false]]) {
    const [g, G] = await reach('gutterballs', 'chase', 'flee');
    const o = { k: 'bar', d: 10, x: 0, w: 5 }; G.obs = [o];
    until(g, () => (G.d - o.d) / K.chaseMps * 1000 >= late);
    g.update(DT, { press: true }); idle(g, 1);
    assert.ok(o.done); assert.equal(!o.hit, ok, `jump ${late} ms late`);
  }
});

test('a jump pressed just before landing is remembered', async () => {
  for (const [early, ok] of [[K.bufferMs - 60, true], [K.bufferMs + 80, false]]) {
    const [g, G] = await reach('gutterballs', 'chase', 'flee');
    G.obs = []; g.update(DT, { press: true });
    idle(g, K.chaseJumpSec - early / 1000); g.update(DT, { press: true });
    idle(g, early / 1000 + 0.1);
    assert.equal(G.y > 0, ok, `jump ${early} ms early`);
  }
});

test('the chase cannot be lost with assistance on', async () => {
  const [g, G] = await reach('gutterballs', 'chase', 'flee', { assist: true });
  G.caught = K.chaseStrikes; G.gap = 0; idle(g, 0.1);
  assert.equal(g.mode, 'play');
});

test('quick reactions: in time, late, and a button already held', async () => {
  let s = await solo(g => react(g, 'Duck', { sec: 1 }));
  idle(s.g, 0.95); s.g.update(DT, { press: true }); assert.equal(s.out.r.ok, true);
  s = await solo(g => react(g, 'Duck', { sec: 1 }));
  idle(s.g, 1.05); s.g.update(DT, { press: true }); assert.equal(s.out.r.ok, false);
  s = await solo(g => react(g, 'Duck', { sec: 1 }));
  until(s.g, () => s.out.r, { held: true }); assert.equal(s.out.r.ok, false);
});

test('a swat just before the lunge still blocks it', async () => {
  for (const [early, ok] of [[K.bufferMs - 60, true], [K.bufferMs + 80, false]]) {
    const { g, G } = await solo(g => fend(g, { n: 1, dirs: ['left'] }));
    idle(g, G.gap - early / 1000); g.update(DT, { dir: 'left' }); idle(g, 0.4);
    assert.equal(G.hits, ok ? 1 : 0, `swat ${early} ms early`);
  }
});

test('the crowbar lands hardest when released in the band', async () => {
  for (const [v, q] of [[0.2, 0], [0.5, 1], [(K.smashSweetLo + K.smashSweetHi) / 2, 2]]) {
    let got = -1;
    const { g, G } = await solo(g => heave(g, { n: 1, onBlow: (g, i, k) => { got = k; } }));
    idle(g, 0.5); assert.equal(got, -1, 'nothing happens before a press');
    until(g, () => G.v >= v, { held: true }); g.update(DT, {});
    assert.equal(got, q);
  }
});

test('a hammer blow just before the cooldown ends is kept', async () => {
  const { g, G } = await solo(g => pound(g, { n: 20 }));
  g.update(DT, { press: true }); idle(g, K.hammerCoolSec - 0.08); g.update(DT, { press: true }); idle(g, 0.15);
  assert.equal(G.n, 2);
});

test('every blow dents the Corvette and the windscreen always goes', async () => {
  const [g, G] = await reach('larry', 'vette', 'smash');
  until(g, () => g.game !== G, () => G.auto(g));
  assert.equal(g.vars.dents.vette.length, K.smashBlows);
  const [h, S] = await reach('larry', 'vette', 'shield');
  until(h, () => h.game !== S, () => S.auto(h));
  assert.ok(h.vars.dents.car.some(d => d.kind === 'glass'));
});

test('wrong evidence is struck out until the right piece is left', async () => {
  const g = await scene('showdown', 'van');
  const next = () => until(g, () => g.ask && g.ask.t > 1, () => (g.ask ? {} : pilot(g)));
  next(); assert.equal(g.ask.list.length, 3);
  for (let n = 3; n > 1; n--) { g.update(DT, { pick: g.ask.list.findIndex(c => !c.q) }); next(); assert.equal(g.ask.list.length, n - 1); }
  g.update(DT, { pick: 0 }); idle(g, 0.1);
  assert.equal(g.hud.panel.key, 'case1');
});
