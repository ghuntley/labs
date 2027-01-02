import test from 'node:test';
import assert from 'node:assert/strict';
import { REST_TAKES, FIDGET, FIDGETS, FEET } from '../../../games/shrek/anim/idle.js';
import { REST } from '../../../games/shrek/anim/acting.js';
import { defOf } from '../../../games/shrek/anim/index.js';
import { B } from '../../../games/shrek/anim/pose.js';
import { stage } from './real.mjs';

const S = await stage();
const live = async (who, rest = 'free') => { const X = await S.make(who, { live: true }); X.a.data.rest = rest; X.run(1); return X; };

test('every idle and fidget has its take', () => {
  for (const n in REST_TAKES) { assert.ok(REST[n], n); for (const s of REST_TAKES[n].src) assert.ok(S.lib.clips[s]?.l, s); }
  for (const k in FIDGETS) for (const n of FIDGETS[k]) { if (FIDGET[n]) for (const s of [].concat(FIDGET[n].src)) assert.ok(S.lib.clips[s], s); else assert.ok(defOf(n), n); }
});

test('hands move smoothly from one resting pose to the next', async () => {
  for (const who of ['shrek', 'fiona']) {
    const X = await live(who);
    for (const n of ['fold', 'akimbo', 'free', 'chin', 'clasp', 'free']) {
      X.a.data.rest = n; const prev = X.an.S.P[B.handR].clone(); let most = 0;
      for (let i = 0; i < 45; i++) { X.tick(); most = Math.max(most, prev.distanceTo(X.an.S.P[B.handR]) / X.an.S.arm); prev.copy(X.an.S.P[B.handR]); }
      assert.equal(X.an.rest.name, n); assert.ok(most < 0.2, `${who} into ${n}: ${most.toFixed(2)}`);
    }
    X.drop();
  }
});

test('standing bodies shift their weight over planted feet', async () => {
  const X = await live('villager'), K = X.an.S; let lo = 9, hi = -9, slide = 0;
  const f0 = K.P[B.footL].clone();
  for (let i = 0; i < 400; i++) { X.tick(1 / 20); lo = Math.min(lo, K.P[0].x); hi = Math.max(hi, K.P[0].x); slide = Math.max(slide, Math.hypot(K.P[B.footL].x - f0.x, K.P[B.footL].z - f0.z) / K.leg); }
  assert.ok((hi - lo) / K.leg > 0.03, `sway ${((hi - lo) / K.leg).toFixed(3)}`);
  assert.ok(slide < FEET.stepAt * 1.5, `slide ${slide.toFixed(2)}`);
  // Turning on the spot, the feet step round.
  for (let i = 0; i < 20; i++) { X.a.yaw += 0.05; X.tick(); }
  X.run(1.5); for (const F of X.an.locks.f) assert.ok(Math.hypot(F.wx - F.x, F.wz - F.z) / K.leg < FEET.stepAt);
  X.drop();
});

test('fidgets play standing and seated and give way at once', async () => {
  for (const st of ['idle', 'sit']) {
    const X = await live('shrek'); X.a.pose(st); delete X.a.data.calm; X.an.fidgetAt = 0.2; X.run(0.6);
    assert.ok(X.an.fidget, st); X.run(1); assert.ok(Number.isFinite(X.an.S.P[B.handR].x));
    X.a.play('nod'); X.run(0.4); assert.equal(X.an.fidget, null); X.drop();
  }
});
