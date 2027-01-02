import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../games/shrek/vendor/three.module.min.js';
import { PERFORMED } from '../../../games/shrek/anim/performed.js';
import { CLIPS, FACES } from '../../../games/shrek/engine/vocab.js';
import { CLIP_INFO } from '../../../games/shrek/anim/info.js';
import { B } from '../../../games/shrek/anim/pose.js';
import { stage } from './real.mjs';

const S = await stage(), ALL = { ...CLIPS, ...CLIP_INFO };

test('every performed clip has its motion and a known face', () => {
  for (const [n, d] of Object.entries(PERFORMED)) {
    assert.ok(ALL[n], n);
    if (typeof d.src !== 'function') for (const s of [].concat(d.src || [])) assert.ok(S.lib.clips[s], `${n}: ${s}`);
    for (const u of [0.1, 0.5, 0.9]) { const f = typeof d.face === 'function' ? d.face(u, u, { h: 0.45 }) : d.face; if (f) assert.ok(FACES.includes(f[0]), `${n}: ${f[0]}`); }
  }
});

test('performed hands reach the face on unlike bodies', async () => {
  for (const who of ['shrek', 'fiona', 'farquaad']) {
    const { a, an, run, drop } = await S.make(who); run(0.3);
    for (const n of ['gasp', 'facepalm', 'eat']) {
      a.play(n); let best = 9; const m = ALL[n];
      for (let t = 0; t < m.dur; t += 1 / 15) { run(1 / 15, 1 / 15); const K = an.S, c = K.point(new THREE.Vector3(), B.head, 0, K.headC.y, K.headC.z); best = Math.min(best, K.P[B.handR].distanceTo(c) / (K.headR + K.palm)); }
      assert.ok(best < 2.1, `${who} ${n}: ${best.toFixed(2)}`);
    }
    a.play('point'); run(0.6); const K = an.S, v = K.P[B.handR].clone().sub(K.P[B.armR]).normalize(); assert.ok(v.z > 0.8, `${who} points ahead`);
    drop();
  }
});

test('a gesture while walking leaves the legs to the walk', async () => {
  const { a, an, run } = await S.make('shrek'); a.speed = 1.6; run(1);
  a.play('wave'); run(0.6); assert.ok(an.S.P[B.handR].y > an.S.P[B.armR].y); assert.ok(an.move > 0.9);
});
