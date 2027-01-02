import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../games/trainspotting/js/gfx/three.js';
import { makeBeam, inBeam, findWindows, windowNear, sendBeams, beamU, SASH, CONE } from '../../games/trainspotting/js/gfx/beams.js';
import { Debris, Ground } from '../../games/trainspotting/js/gfx/debris.js';
import { BURSTS, SH } from '../../games/trainspotting/js/gfx/bursts.js';
import { World } from '../../games/trainspotting/js/core/world.js';

const quad = (x, y0, y1, z0, z1) => ({ m: 'pane', pos: new Float32Array([x, y0, z0, x, y1, z0, x, y1, z1, x, y0, z1]), idx: [0, 1, 2, 0, 2, 3] });

test('panes gather into windows', () => {
  const W = findWindows([quad(-3, 1, 2, -0.5, 0.5), quad(-3, 2.05, 3, -0.5, 0.5), quad(-3, 1, 3, 3, 4)]);
  assert.equal(W.length, 2);
  const w = windowNear(W, [-2.8, 2.8, 0.1]);
  assert.ok(Math.abs(w.y - 2) < 1e-5 && Math.abs(w.hh - 1) < 1e-5 && Math.abs(w.hw - 0.5) < 1e-5);
  assert.equal(windowNear(W, [5, 2, 0]), null);
});

test('a beam through a window keeps the window\'s shape along its slant', () => {
  const b = makeBeam({ p: [0, 2, 0], d: [1, -0.5, 0.3], len: 6, hw: 0.5, h: 1, c: 1, kind: SASH, wall: [1, 0], spread: 0 });
  const at = (t, dy, dz) => inBeam(b, b.dir.x * t, 2 + b.dir.y * t + dy, b.dir.z * t + dz);
  assert.ok(at(3, 0, 0) > 0 && at(3, 0.9, 0.4) > 0);
  assert.equal(at(3, 1.1, 0), 0); assert.equal(at(3, 0, 0.6), 0); assert.equal(at(7, 0, 0), 0);
  const c = makeBeam({ p: [0, 3, 0], d: [0, -1, 0], len: 3, w: 1, c: 1, kind: CONE });
  assert.ok(inBeam(c, 0.8, 0.2, 0) > 0); assert.equal(inBeam(c, 0.8, 2.9, 0), 0);
  c.on = false; assert.equal(sendBeams([b, c], new THREE.Vector3()), 1); assert.equal(beamU.uBN.value, 1);
});

test('debris comes to rest on floors and tables and stays out of walls', () => {
  const g = new Ground();
  g.w = new World({ a: {}, b: [-3, -3, 3, 3], h: 3, in: 1, f: [], c: [[0, 0, 0, 0.6, 0.6, 0, 0.8], [0, 3.2, 0, 0.2, 3, 0, 3]] });
  const D = new Debris({ q: { fx: 1, mat: 2 }, scene: new THREE.Scene() }, g);
  const cols = [...g.w.cols];
  const put = o => D.spawn(o, [0.5, 0.5, 0.5], cols);
  const onTable = put({ sh: SH.chunk, x: 0, y: 1.2, z: 0, s: 0.1, life: 5, floor: 0.03 });
  const sheet = put({ sh: SH.paper, x: -1.5, y: 1.5, z: 0, vy: 1, s: 0.2, life: 5, floor: 0.03 });
  const wall = put({ sh: SH.chunk, x: 2.5, y: 1, z: 0, vx: 6, s: 0.1, life: 5, floor: 0.03 });
  for (let i = 0; i < 300; i++) D.update(1 / 60);
  assert.ok(onTable.rest && Math.abs(onTable.y - 0.8) < 0.06, `table ${onTable.y}`);
  assert.ok(sheet.rest && sheet.y < 0.03, `sheet ${sheet.y}`);
  assert.ok(wall.x < 3 && wall.y < 0.1, `wall ${wall.x} ${wall.y}`);
  for (let i = 0; i < 300; i++) D.update(1 / 60);
  for (const k in D.pools) assert.equal(D.pools[k].mesh.count, 0);
});

test('every burst still throws something when solid pieces are drawn', () => {
  for (const k in BURSTS) {
    let n = 0;
    BURSTS[k]({ x: 0, y: 1, z: 0, n: 12, s: 1, k: 1, floor: 0, flash: 1, solid: true, lit: (r, g, b) => [r, g, b], many: Math.round, add: () => n++, soft: () => n++ });
    assert.ok(n >= 6, k);
  }
});

test('the foot of a tall wall sees less sky than open ground', async () => {
  const { skyView } = await import('../../games/trainspotting/js/gfx/skyview.js');
  const wall = { pos: new Float32Array([0, 0, -30, 0, 15, -30, 0, 15, 30, 0, 0, 30]), idx: [0, 1, 2, 0, 2, 3] };
  const S = skyView([wall], () => 0, [-30, -20, 30, 20], [[-20, 0, 5, 12, 0.5]]);
  assert.ok(S.at(3, 0) < S.at(25, 0) - 0.1, `${S.at(3, 0)} ${S.at(25, 0)}`);
  assert.ok(S.at(-20, 0) < S.at(-20, 18));
  assert.ok(S.lo.every(Number.isFinite) && S.usual > 0.3);
});

test('scenes can still ask how much light falls on a point', async () => {
  const { FX } = await import('../../games/trainspotting/js/gfx/fx.js');
  const L = FX.prototype.lightAt.call({ v: { indoor: false, look: { env: 1, sunI: 2, sunCol: [1, 1, 1] }, pool: [] } }, 0, 1, 0);
  assert.ok(L.length === 3 && L.every(c => c > 0));
});
