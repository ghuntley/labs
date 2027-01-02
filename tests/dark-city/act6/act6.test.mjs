// The opening: one wordless cut of the right length that can be skipped at any moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Game, blankInput } from '../../../games/dark-city/js/core/game.js';
import { buildSet } from '../../../games/dark-city/js/core/kit.js';
import { Rig } from '../../../games/dark-city/js/view/camera.js';
import { sets, story } from '../../../games/dark-city/js/story/content.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import * as V from '../../../games/dark-city/js/core/vocab.js';
import act from '../../../games/dark-city/js/acts/act6/index.js';
import { T } from '../../../games/dark-city/js/acts/act6/tuning.js';
import { SHOTS, SHOT, CUES, LENGTH, L, live, viewAt, fadeAt, loopsAt, shown, watchTime, tickAngle, doctor } from '../../../games/dark-city/js/acts/act6/reel.js';

const start = () => { const g = new Game({ sets, lines }); g.start(story.waking, { scene: 0 }); return g; };

test('the opening replaces the first scene with one cut', () => {
  const s = story.waking.scenes[0];
  assert.equal(s.id, 'clock'); assert.equal(s.name, 'Midnight'); assert.equal(s.set, 'opening');
  assert.deepEqual(s.beats.map(b => b.k), ['cut']);
  assert.equal(act.scenes['waking/clock']({ id: 'other', beats: [] }).set, 'opening');
  assert.ok(buildSet(sets.opening).shots.main);
});

test('it runs 35 to 45 seconds at any frame rate, in order and without a word', () => {
  assert.ok(LENGTH >= 35 && LENGTH <= 45, `${LENGTH} s`);
  for (const hz of [30, 60, 144]) {
    const g = start(), seen = [], heard = new Set(); let t = 0;
    while (!g.leaving && t < 60) {
      g.update(1 / hz, blankInput()); t += 1 / hz;
      assert.equal(g.line, null);
      for (const e of g.events) { assert.notEqual(e.type, 'line'); if (e.type === 'sfx') heard.add(e.id); }
      g.events.length = 0;
      const id = g.cam.shot?.reel; if (id && seen.at(-1) !== id) seen.push(id);
    }
    assert.ok(Math.abs(t - LENGTH) < 0.1, `${hz} Hz took ${t}`);
    assert.deepEqual(seen, SHOTS.map(s => s.id));
    assert.ok(heard.has('clockTick') && heard.has('trainPass') && heard.has('door'));
    assert.ok(g.cam.shot, 'the last view is held while leaving');
  }
});

test('it can be skipped from anywhere', () => {
  for (const at of [0, 5, 17, 22, 31, LENGTH - 0.2]) for (const how of ['skip', 'input']) {
    const g = start();
    for (let t = 0; t < at; t += 1 / 30) g.update(1 / 30, blankInput());
    g.events.length = 0;
    if (how === 'skip') g.skip(); else g.update(1 / 30, { ...blankInput(), skip: true });
    assert.ok(g.leaving, `${how} at ${at}`);
    assert.ok(!g.events.some(e => e.type === 'sfx'));
    for (let i = 0; i < 30 && g.si === 0; i++) g.update(1 / 30, blankInput());
    assert.equal(g.si, 1);
  }
});

test('every camera holds on wide and upright screens', () => {
  for (const aspect of [2.39, 1.78, 0.46]) {
    live.aspect = aspect;
    const g = start(), rig = new Rig();
    while (!g.leaving) {
      g.update(1 / 20, blankInput()); g.events.length = 0;
      rig.update(g, 1 / 20, null, aspect);
      assert.ok([...rig.pos, ...rig.at, rig.fov, rig.roll].every(Number.isFinite));
      assert.ok(g.fade >= 0 && g.fade <= 1);
    }
  }
  live.aspect = 16 / 9;
  assert.equal(fadeAt(0), 1); assert.equal(fadeAt(LENGTH), 1);
});

test('the view from above never reaches the edge of the city', () => {
  const s = SHOT.stars;
  for (const aspect of [3, 2.39, 1.78, 1, 0.46]) for (let k = 0; k <= 1; k += 0.1) {
    live.aspect = aspect;
    const v = viewAt(s.at + s.dur * k, s), h = Math.tan(shown(v.fov, aspect) * Math.PI / 360) * v.pos[1];
    const reach = Math.hypot(h, h * aspect);
    assert.ok(Math.hypot(v.pos[0], v.pos[2]) + reach < L.skyHalf, `aspect ${aspect}`);
  }
  live.aspect = 16 / 9;
});

test('the watch shows the last seconds before midnight and ticks in step with its sound', () => {
  assert.ok(watchTime(SHOT.watch.at) > 40 && watchTime(SHOT.palm.end) < 60);
  assert.equal(tickAngle(52.9), 52);
  assert.ok(Math.abs(tickAngle(53) - 52) < 1e-9 && tickAngle(53 + T.tickSec) > 53);
  const ticks = CUES.filter(c => c.sfx === 'clockTick');
  assert.ok(ticks.length >= 4);
  for (const c of ticks) { const w = watchTime(c.t); assert.ok(Math.abs(w - Math.round(w)) < 1e-6); }
});

test('the doctor goes in through the doors', () => {
  assert.ok(!doctor(1).show);
  assert.ok(doctor(SHOT.rise.at + 0.5).stoop > 0.9 && doctor(SHOT.rise.end - 0.1).watch);
  assert.ok(doctor(SHOT.doors.end - 0.01).p[2] < L.doorZ);
});

test('only known sounds and looks are used', () => {
  for (const c of CUES) {
    if (c.sfx) assert.ok(V.SFX.includes(c.sfx), c.sfx);
    if (c.music) assert.ok(V.MUSIC.includes(c.music), c.music);
    if (c.amb) assert.ok(V.AMBIENCE.includes(c.amb), c.amb);
  }
  for (let t = 0; t < LENGTH; t += 0.25) for (const [id, [vol]] of Object.entries(loopsAt(t))) { assert.ok(['wind', 'train', 'steam', 'clock'].includes(id)); assert.ok(vol > 0 && vol <= 1); }
  assert.deepEqual(loopsAt(LENGTH), {});
});

test('assets are small and code avoids lookbehind', () => {
  const dir = new URL('../../../games/dark-city/assets/act6/', import.meta.url);
  assert.ok(fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(new URL(f, dir)).size, 0) < 6e6);
  const src = new URL('../../../games/dark-city/js/acts/act6/', import.meta.url);
  for (const f of fs.readdirSync(src)) assert.ok(!/\(\?<[=!]/.test(fs.readFileSync(new URL(f, src), 'utf8')), f);
});
