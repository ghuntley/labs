// Every activity and variant can be won by its autopilot, across seeds, difficulties and awkward rooms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { demo, run } from './harness.mjs';
import { demos, variants } from '../../../games/spaceballs/js/play/demo.js';
import { plays } from '../../../games/spaceballs/js/play/index.js';
import * as V from '../../../games/spaceballs/js/core/vocab.js';
import { extra } from '../../../games/spaceballs/js/audio/ids.js';

const ok = (res, what) => {
  assert.deepEqual(res.g.errors.map(e => String(e.stack || e)), [], what);
  assert.equal(res.g.stats.fails, 0, `${what} failed: ${res.g.failed?.why}`);
  assert.ok(['perfect', 'good', 'ok'].includes(res.r), `${what} did not finish (${res.r})`);
  assert.ok(!res.g.stuck, `${what}: autopilot stuck`);
};
const known = k => new Set([...V[k], ...(extra[k] || [])]);
const SFX = known('SFX'), FX = known('FX'), EM = known('EMITTERS'), ACTS = known('ACTS'), LOOPS = known('LOOPS'), HELD = known('HELD');

for (const key of [...Object.keys(demos), ...Object.keys(variants)]) test(`bot wins ${key}`, async () => {
  const bad = new Set();
  const watch = (e, g) => {
    if (e.type === 'sfx' && !SFX.has(e.name)) bad.add('sfx ' + e.name);
    if (e.type === 'fx' && !FX.has(e.name)) bad.add('fx ' + e.name);
    for (const m of g.emitters.values()) if (!EM.has(m.name)) bad.add('emitter ' + m.name);
    for (const a of g.actors.values()) {
      if (!LOOPS.has(a.loop)) bad.add('pose ' + a.loop); if (a.act && !ACTS.has(a.act.name)) bad.add('act ' + a.act.name);
      for (const h of [a.held.R, a.held.L]) if (h && !HELD.has(h)) bad.add('held ' + h);
      if (!Number.isFinite(a.x + a.y + a.z)) bad.add('nan ' + a.id);
    }
    if (!Number.isFinite(g.cam.pos.x + g.cam.pos.y + g.cam.pos.z + g.cam.fov)) bad.add('nan camera');
  };
  for (const [seed, diff, quick] of [[11, 1, true], [12, 2, true], [13, 0, false]]) ok(await demo(key, { seed, diff, quick }, { dt: quick ? 1 / 30 : 1 / 60, onEvent: watch }), `${key} seed ${seed}`);
  assert.deepEqual([...bad], []);
});

test('every activity is covered', () => { for (const id of Object.keys(plays)) assert.ok(demos[id], id); });

// A cramped corridor with pillars, and a cluttered room.
const cramped = { look: 'prison', bounds: [-2.5, -12, 2.5, 12], room: [-2.5, 0.2, -12, 2.5, 3.2, 12], walls: [{ box: [-1.8, -3, 1.4, 1], y1: 3 }, { box: [1.8, 3, 1.4, 1], y1: 3 }, { cyl: [0, 7, 0.5], y1: 3 }], marks: { start: [0, 0, -10, 0] } };
const clutter = { look: 'control', bounds: [-6, -6, 6, 6], room: [-6, 0.2, -6, 6, 4, 6], walls: [{ box: [0, 0, 3, 1], y1: 2 }, { box: [-3, 3, 1, 3], y1: 2 }, { box: [3, -3, 2, 2], y1: 2 }, { box: [3.5, 3, 1, 1], y1: 2 }], marks: { start: [-4, 0, -4, 0] } };
const rooms = { cramped: [cramped, [[0, 5], [1, 9], [-1, 10]], [0, -6]], clutter: [clutter, [[4, 4.5], [-4.5, 4.5], [1, 2]], [-2, -3]] };
for (const [name, [set, spots, near]] of Object.entries(rooms)) {
  const R = { set: name, sets: { [name]: set } };
  test(`fights finish in a ${name} set`, async () => {
    ok(await run('shoot', { foes: spots }, R), 'shoot');
    ok(await run('shoot', { foes: spots, reflect: true }, R), 'reflect');
    ok(await run('brawl', { foes: spots }, R), 'brawl');
    ok(await run('duel', { foe: 'helmet', foeHp: 60, zaps: true }, { ...R, pre: g => g.spawn('helmet', 'helmet', near) }), 'duel');
    ok(await run('dodge', { from: 'helmet', n: 6 }, { ...R, pre: g => g.spawn('helmet', 'helmet', spots[0]) }), 'dodge');
  });
}

test('portrait screens and odd flight paths', async () => {
  ok(await run('aim', demos.aim.o, { game: { aspect: 0.46 } }), 'aim portrait');
  ok(await run('aim', { miss: true, need: 3, cam: 'est', targets: [[-9, 3, 0]] }, { game: { aspect: 0.46 } }), 'warning portrait');
  ok(await run('fly', { path: [[0, 0, 0], [200, 50, 400], [-100, 0, 800], [300, -80, 1200]], foes: 4 }, { set: 'space', game: { aspect: 0.46 } }), 'winding flight');
  ok(await run('fly', { model: 'mercedes', len: 600, speed: 40, box: [8, 5] }, { set: 'space' }), 'small craft');
});

for (const [name, [set, spots, near]] of Object.entries(rooms)) {
  const R = { set: name, sets: { [name]: set } };
  test(`walking games finish in a ${name} set`, async () => {
    ok(await run('sneak', { to: spots[1], guards: [{ at: near, sweep: 1 }, { path: [spots[0], spots[2]] }] }, R), 'sneak');
    ok(await run('sneak', { preset: 'disguise', to: spots[1], guards: [{ at: spots[0], sweep: 1.2 }] }, R), 'disguise');
    ok(await run('search', { items: [...spots, { at: near, decoy: true }], scan: true }, R), 'search');
    ok(await run('search', { style: 'comb' }, R), 'generated search');
    ok(await run('stash', { items: spots, to: near }, R), 'stash');
    ok(await run('stash', { n: 4, watcher: 'officer' }, R), 'generated stash');
    ok(await run('herd', { n: 4 }, R), 'herd');
    ok(await run('herd', { n: 4, mode: 'drive' }, R), 'drive');
    ok(await run('steps', { walk: true, steps: spots.map(at => ({ label: 'Go', at })) }, R), 'steps');
    ok(await run('run', { path: [set.marks.start, near, spots[0]], obstacles: 4 }, R), 'run');
    ok(await run('balance', { style: 'luggage', path: [near, spots[0]], speed: 3 }, R), 'balance');
  });
}
test('the autopilot gets past a guard who never looks away', async () => {
  ok(await run('sneak', { to: [0, 0], guards: [{ at: [0, 0, 2, Math.PI], range: 12, fov: 2 }] }), 'blocked');
});
