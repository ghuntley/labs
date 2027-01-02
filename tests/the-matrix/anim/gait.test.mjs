// Setting off, pulling up, moving diagonally and walking in character.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rig, loadAnim } from './harness.mjs';
import { CH } from '../../../games/the-matrix/anim/skeleton.js';
import { STYLES, styleFor } from '../../../games/the-matrix/anim/style.js';

const C = (await loadAnim()).lib.clips;
const withRig = async (o, fn) => { const r = await rig(o); try { await fn(r); } finally { r.done(); } };
const watch = r => { const seen = []; r.after = () => { const n = r.an.tr?.clip.name; if (n && seen.at(-1) !== n) seen.push(n); }; return seen; };

test('walkers set off and pull up with captured steps', async () => {
  for (const [cast, v, d, go, halt] of [['neo', 1.6, 4, 'go_walk', 'halt_walk'], ['trinity', 1.6, 4, 'go_walk_f', 'halt_walk_f'], ['neo', 3.6, 8, 'go_jog', 'halt_jog'], ['neo', 5.6, 10, 'go_run', 'halt_run']]) await withRig({ cast }, r => {
    r.step(0.5); const seen = watch(r); r.a.walk([0, 0, d], { direct: true, speed: v }); r.step(d / v + 2.5);
    assert.deepEqual(seen, [go, halt]); assert.ok(!r.an.tr && r.an.standing);
    assert.ok(Math.abs(r.at('hips')[2] - r.a.pos[2]) < 0.15);
  });
});

test('transitions give way to new orders', () => withRig({ cast: 'neo' }, r => {
  r.step(0.5); r.a.walk([0, 0, 3], { direct: true });
  for (let i = 0; i < 200 && r.an.tr?.kind !== 'halt'; i++) r.step();
  assert.equal(r.an.tr?.kind, 'halt');
  r.a.walk([0, 0, 9], { direct: true }); r.step(0.3); assert.ok(r.an.tr?.kind !== 'halt' && r.an.moveW > 0.9);
  r.a.stop(); r.step(0.1); assert.equal(r.an.tr?.kind, 'halt', 'a sudden stop still takes a step');
  r.a.anim('cross'); r.step(0.05); assert.ok(!r.an.tr);
}));

test('transitions can be switched off', () => withRig({ spawn: { data: { steps: false } } }, r => {
  r.step(0.5); const seen = watch(r); r.a.walk([0, 0, 3], { direct: true }); r.step(3); assert.deepEqual(seen, []);
}));

test('diagonal movement keeps planted feet still', async () => {
  for (const y of [0.8, -0.8, 2.0, 2.5]) await withRig({}, r => {
    r.drive(2, [Math.sin(y), 0, Math.cos(y)]); r.step(1);
    let slide = 0, n = 0, prev = null;
    r.after = () => { const p = r.at('toeL'), on = r.an.feet[0].lock && r.an.fin.c[CH.plantL] > 0.9; if (on && prev) { slide += Math.hypot(p[0] - prev[0], p[2] - prev[2]) * 60; n++; } prev = on ? p : null; };
    r.step(2); assert.ok(n > 5 && slide / n < 0.15, `${y}: ${slide / n} over ${n}`);
  });
});

test('characters and extras walk in their own way', async () => {
  for (const s of Object.values(STYLES)) for (const k of ['walk', 'jog']) if (s[k]) assert.ok(C[s[k]]?.m.v, s[k]);
  const seen = new Set(); for (let i = 0; i < 20; i++) { const s = styleFor('civilian', '', 'm', i); seen.add(s.walk); if (s.walk) assert.ok(C[s.walk]); if (s.jog) assert.ok(C[s.jog]); }
  assert.ok(seen.size > 4);
  await withRig({ cast: 'smith' }, r => { r.step(0.1); assert.equal(r.an.gaitSet(r.an.baseName).f[0], 'walk_agent'); });
});
