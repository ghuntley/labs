import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { T } from '../../games/monkey-island/js/tuning.js';
import { walker, walkTo, halt, stepWalker, lineSeconds, pick, tapper, approach } from '../../games/monkey-island/js/motion.js';
import { createDuel, foeAttack, defend, defendOptions, attack, attackOptions, improvising, FOES } from '../../games/monkey-island/js/duel.js';
import { SONGS, arrange, melody } from '../../games/monkey-island/js/music.js';
import { INSTRUMENTS, SFX, renderSfx, SR } from '../../games/monkey-island/js/synth.js';
import { ROOMS, clampFloor, GEO } from '../../games/monkey-island/js/world.js';

const travel = (fps, run) => { const w = walker(200, 800); walkTo(w, 1200, 800, run); let t = 0, steps = 0; while (w.moving) { if (stepWalker(w, 'docks', 1 / fps)) steps++; t += 1 / fps; } return { t, steps, w }; };

test('walking takes the same time at 30, 60 and 144 fps', () => {
  for (const run of [false, true]) {
    const [a, b, c] = [30, 60, 144].map(f => travel(f, run));
    assert.ok(Math.abs(a.t - c.t) < 0.08 && Math.abs(b.t - c.t) < 0.05, `${a.t} ${b.t} ${c.t}`);
    assert.ok(Math.abs(a.steps - c.steps) <= 1);
    assert.equal(c.w.x, 1200);
  }
  assert.ok(travel(60, true).t < travel(60, false).t * 0.7);
  const cam = fps => { let v = 0; for (let i = 0; i < fps; i++) v = approach(v, 100, T.camFollow, 1 / fps); return v; };
  assert.ok(Math.abs(cam(30) - cam(144)) < 1e-6);
});

test('Ned moves on the very first frame and stops dead when told', () => {
  const w = walker(500, 800); walkTo(w, 300, 800);
  stepWalker(w, 'docks', 1 / 60);
  assert.ok(w.x < 500 && w.dir === -1);
  halt(w); const x = w.x;
  for (let i = 0; i < 30; i++) stepWalker(w, 'docks', 1 / 60);
  assert.equal(w.x, x); assert.equal(w.walkAmt, 0);
  walkTo(w, x + 1, 800); assert.equal(w.moving, false);
  assert.deepEqual(clampFloor('docks', 600, 2000).map(Math.round), [600, GEO.docks.floor.at(-1)[1]]);
});

test('double taps count just inside the window and not just outside', () => {
  const tap = tapper();
  assert.equal(tap('a', 0), false); assert.equal(tap('a', T.doubleTapMs), true);
  assert.equal(tap('a', T.doubleTapMs + 10), false, 'a third tap starts over');
  assert.equal(tap('a', 2 * T.doubleTapMs + 11), false);
  assert.equal(tap('b', 2 * T.doubleTapMs + 20), false);
});

test('hit testing forgives near misses and prefers the small thing on top', () => {
  const boxes = [{ id: 'big', box: [0, 0, 400, 400] }, { id: 'small', box: [100, 100, 40, 40] }, { id: 'far', box: [600, 0, 50, 50] }];
  assert.equal(pick(boxes, 120, 120).id, 'small');
  assert.equal(pick(boxes, 600 - T.touchSlopPx, 20, T.touchSlopPx).id, 'far');
  assert.equal(pick(boxes, 600 - T.touchSlopPx - 1, 20, T.touchSlopPx), null);
  assert.equal(pick(boxes, 500, 20, T.mouseSlopPx), null);
});

test('reading time grows with the line and follows the speed setting', () => {
  const s = 'x'.repeat(60);
  assert.ok(lineSeconds(s) > lineSeconds('Hi.'));
  assert.equal(lineSeconds('x'.repeat(900)), T.lineMaxSec);
  assert.ok(lineSeconds(s, 0) > lineSeconds(s, 1) && lineSeconds(s, 1) > lineSeconds(s, 2));
});

test('the first exchange is winnable, the second teaches, and assist trims the list', () => {
  const rep = () => ({ jabs: 0b10000000111, backs: 0b10000000111 });
  for (let seed = 0; seed < 30; seed++) {
    const d = createDuel('lorenzo', rep(), { seed });
    const q = foeAttack(d);
    assert.ok(!improvising(d)); assert.equal(defendOptions(d).length, T.knownChoices);
    assert.equal(defend(d, q.id).result, 'parry');
    const o = attackOptions(d).find(o => FOES.lorenzo.knows.includes(o.id)); attack(d, o.id);
    const q2 = foeAttack(d);
    assert.equal(q2.learned, q2.id); assert.ok(improvising(d));
    const opts = defendOptions(d); assert.equal(opts.length, T.improvChoices); assert.ok(opts.some(o => o.id === q2.id));
    defend(d, q2.id); assert.ok(d.rep.backs & (1 << q2.id));
  }
  const d = createDuel('isolde', rep(), { assist: true }); foeAttack(d);
  assert.equal(defendOptions(d).length, T.assistChoices);
});

test('every bar of every song adds up and uses real instruments', () => {
  for (const r of [...ROOMS, 'title', 'duel', 'dawn']) assert.ok(SONGS[r], r);
  for (const [id, s] of Object.entries(SONGS)) {
    s.mel.split('|').forEach((bar, i) => assert.equal(melody(bar).len, s.beats, `${id} bar ${i + 1}`));
    const a = arrange(id);
    for (const pass of a.passes) for (const e of pass) { assert.ok(INSTRUMENTS[e.i], e.i); assert.ok(e.t >= 0 && e.t < a.len && e.v > 0 && e.v <= 1.5); }
  }
});

test('every sound the game asks for exists and renders cleanly', () => {
  const src = ['stage', 'main', 'arena'].map(f => readFileSync(new URL(`../../games/monkey-island/js/${f}.js`, import.meta.url), 'utf8')).join();
  for (const [, n] of src.matchAll(/(?:sfx|play)\('(\w+)'/g)) assert.ok(SFX[n], n);
  for (const n of Object.keys(SFX)) {
    const b = renderSfx(n); let peak = 0;
    for (const v of b) peak = Math.max(peak, Math.abs(v));
    assert.ok(peak > 0.5 && peak <= 0.81 && b.length < SR * 8, n);
  }
});
