import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek/vendor/three.module.min.js';
import { FAMILIES, MOOD_WALK, WAYS } from '../../../games/shrek/anim/gait.js';
import { PERFORMED } from '../../../games/shrek/anim/performed.js';
import { B } from '../../../games/shrek/anim/pose.js';
import { stage } from './real.mjs';

const S = await stage();
// Median sliding of planted feet as a share of speed.
async function slide(who, sp, rel = 0, st = 'idle') {
  const X = await S.make(who), a = X.a, dt = 1 / 60; a.stance = st; a.speed = sp; a.dir = [Math.sin(rel), 0, Math.cos(rel)]; a.data.strafe = true; X.run(1.2, dt);
  const tr = [[], []]; for (let i = 0; i < 100; i++) { X.tick(dt); tr[0].push(X.an.S.P[B.footL].clone()); tr[1].push(X.an.S.P[B.footR].clone()); }
  const vs = [], e = 0.015 * X.an.S.leg;
  for (const t of tr) { const lo = Math.min(...t.map(p => p.y)); for (let i = 1; i < t.length; i++) if (t[i].y < lo + e && t[i - 1].y < lo + e) vs.push(Math.hypot((t[i].x - t[i - 1].x) / dt + a.dir[0] * sp, (t[i].z - t[i - 1].z) / dt + a.dir[2] * sp)); }
  X.drop(); vs.sort((x, y) => x - y); return vs[vs.length >> 1] / sp;
}

test('every gait exists and families run from slow to fast', () => {
  for (const f in FAMILIES) { const v = FAMILIES[f].map(n => S.lib.clips[n]?.v); assert.ok(v.every((x, i) => x > 0 && (!i || x > v[i - 1])), `${f}: ${v}`); }
  for (const n of [...Object.values(MOOD_WALK), ...Object.values(WAYS).flat()]) assert.ok(S.lib.clips[n]?.v, n);
  for (const n in PERFORMED) if (PERFORMED[n].gait) assert.ok(S.lib.clips[PERFORMED[n].gait]?.v, n);
});

test('each lead has a gait of their own', async () => {
  for (const [who, f] of [['shrek', 'heavy'], ['fiona', 'light'], ['farquaad', 'strut'], ['villager', 'm']]) { const X = await S.make(who); assert.equal(X.an.family, f); X.drop(); }
});

test('planted feet keep to the ground', async () => {
  for (const c of [['shrek', 1.6], ['shrek', 2.5], ['shrek', 4.3], ['farquaad', 1.3], ['villager', 2.4], ['villager', 6], ['knight', 1.2, Math.PI / 2], ['knight', 2, -Math.PI / 2], ['knight', 1.4, Math.PI], ['shrek', 1.4, 0, 'sneak'], ['knight', 1.3, 0, 'march']]) {
    const s = await slide(...c); assert.ok(s < 0.3, `${c}: ${s.toFixed(2)}`);
  }
});

test('weight carries into starts and stops and settles', async () => {
  const X = await S.make('shrek'); X.run(0.5); X.a.speed = 4.5; let most = 0;
  for (let i = 0; i < 20; i++) { X.tick(); most = Math.max(most, X.an.mom.x); }
  assert.ok(most > 0.05, String(most)); X.run(1.5); X.a.speed = 0; X.run(0.2); assert.ok(X.an.mom.x > 0.02);
  X.run(2); assert.ok(Math.abs(X.an.mom.x) < 0.01);
  assert.ok(new THREE.Vector3(0, 1, 0).applyQuaternion(X.an.S.W[B.chest2]).y > 0.95); X.drop();
});

test('only real sideways and backward travel changes the gait', async () => {
  const X = await S.make('shrek'), a = X.a; a.speed = 2; a.dir = [0, 0, -1]; a.f = { st: 'idle' }; X.run(0.5);
  assert.ok(X.an.way.z > 0.9, 'a stale direction is ignored');
  a.f = null; a.mode = 'fixed'; a.speed = 1;
  for (let i = 0; i < 30; i++) { a.pos[0] += 1 / 30; X.tick(); }
  assert.ok(X.an.way.x > 0.8, 'a scripted sidestep is followed'); X.drop();
});

test('mood shows in the walk', async () => {
  const X = await S.make('shrek', { live: true }); X.a.face = 'sad'; X.a.speed = 1.3; X.run(1.5);
  assert.ok(X.an.moodWalkW > 0.5 && X.an.moodWalk.name === 'walkSad'); X.drop();
});
