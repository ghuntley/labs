// The hand-posed moments for two: hands meet, bodies stay apart, and the staging lets go of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { fakeFig } from '../anim/harness.mjs';
import { Poser } from '../../../games/the-matrix/acts/rescue/view/pose.js';
import { KINDS, pairDriver } from '../../../games/the-matrix/acts/rescue/view/pairs.js';
import { HANG, HOLD, GRIP } from '../../../games/the-matrix/acts/rescue/pairs.js';

const body = (h, [r, u, f] = [0, 0, 0], yaw = 0) => { const fig = fakeFig(h / 1.8); fig.root.position.set(-r, u, f); fig.root.rotation.y = yaw; fig.update = () => {}; return new Poser(fig); };
const W = (P, n, off) => P.toWorld(P.at(n, off));
const pt = ([r, u, f]) => new THREE.Vector3(-r, u, f);

test('Neo holds the rope and Morpheus by the wrist, clear of each other', () => {
  const N = body(1.85), M = body(1.87, HANG.below, HANG.turn);
  KINDS.hang(N, M, { t: 1 });
  assert.ok(W(N, 'handR').distanceTo(pt(HANG.rope)) < 0.15, 'hand on the rope');
  assert.ok(W(N, 'handL').distanceTo(W(M, 'handR')) < 0.15, 'wrists together');
  assert.ok(W(N, 'head', [0, 0.07, 0.08]).distanceTo(pt(HANG.neo)) < 0.15);
  assert.ok(W(M, 'head', [0, 0.07, 0.08]).distanceTo(pt(HANG.morpheus)) < 0.15);
  for (const a of ['hips', 'upperChest', 'head', 'shinL', 'shinR', 'footL', 'footR']) for (const b of ['hips', 'upperChest', 'head', 'shinL', 'shinR'])
    assert.ok(W(N, a).distanceTo(W(M, b)) > 0.3, `${a} and ${b} overlap`);
});

test('the embrace keeps heads apart and opens into a face-to-face', () => {
  for (const [gap, open] of [[HOLD.close, 0], [HOLD.apart, 1]]) {
    const N = body(1.85), T = body(1.74, [0, 0, gap], Math.PI);
    KINDS.hold(N, T, { t: 0.5, open });
    assert.ok(W(N, 'head', [0, 0.08, 0.02]).distanceTo(W(T, 'head', [0, 0.08, 0.02])) > (open ? 0.4 : 0.17));
    if (!open) assert.ok(W(N, 'handL').z > gap && W(T, 'handL').z < 0.05, 'arms reach around');
  }
});

test('Smith bends over the prisoner with a hand on each side of his head', () => {
  const [r, , f] = GRIP.stand, M = body(1.87), S = body(1.86, GRIP.stand, Math.atan2(r, -f));
  M.b.hips.position.y = 0.6;   // seated
  KINDS.grip(S, M, { t: 1 });
  const skull = W(M, 'head', [0, 0.09, 0.01]);
  assert.ok(W(S, 'head', [0, 0.08, 0.09]).distanceTo(pt(GRIP.smith)) < 0.1);
  for (const s of ['L', 'R']) assert.ok(W(S, 'hand' + s).distanceTo(skull) < 0.22, `hand ${s} on the head`);
  assert.ok(W(S, 'handL').x < skull.x && W(S, 'handR').x > skull.x, 'one hand each side');
  assert.ok(W(S, 'head', [0, 0.09, 0.01]).distanceTo(skull) > 0.22, 'heads apart');
  assert.ok(W(S, 'footL').y < 0.15 && W(S, 'footR').y < 0.15, 'feet on the floor');
});

test('the driver hands the body back to the animator', () => {
  const a = { data: { pair: { kind: 'hold', with: 'b' } } }, b = { data: {} };
  const fa = { fig: body(1.8).fig, an: { update() {} } }, fb = { fig: body(1.8, [0, 0, 0.25], Math.PI).fig, an: { update() {} } };
  const drive = pairDriver({ figs: new Map([[a, fa], [b, fb]]) }), g = { actor: () => b };
  drive(0.03, 0.03, g); assert.notEqual(fa.fig.bones.hips.position.x, 0);
  delete a.data.pair; fa.an.update(0.03, a, {}); drive(0.03, 0.03, g);
  assert.equal(fa.fig.bones.hips.position.x, 0);
});

test('each moment plays in its chapter and ends cleanly', async () => {
  for (const [beat, kind, ch = 'helicopter'] of [[4, 'hang'], [6, 'hold'], [4, 'grip', 'lobby']]) {
    let seen = false, left = null;
    const r = await autoplay(ch, { beat, single: true, quick: true, each(g) {
      const held = [...g.actors.values()].filter(a => a.data.pair);
      if (held.some(a => a.data.pair.kind === kind)) seen = true;
      if (seen) left = held.length;
    } });
    assert.ok(!r.error, String(r.error)); assert.ok(seen, kind); assert.equal(left, 0, kind);
  }
});
