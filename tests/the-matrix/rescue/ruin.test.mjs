// The lobby's destruction: damage stages, marks and what gathers on the floor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../../../games/the-matrix/acts/rescue/ruin.js';
import { LOBBY as L } from '../../../games/the-matrix/acts/rescue/layout.js';
import lobby from '../../../games/the-matrix/acts/rescue/sets/gov-lobby.js';

test('every damage stage the view asks for is built, with a lighter twin', () => {
  const b = readFileSync(new URL('../../../games/the-matrix/assets/rescue/ruin.glb', import.meta.url)), J = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const tris = n => { const node = J.nodes.find(o => o.name === n); assert.ok(node, n); return J.meshes[node.mesh].primitives.reduce((t, p) => t + J.accessors[p.indices].count / 3, 0); };
  const names = ['skin0', 'panel0', 'panel1', 'panel2', 'drift0', 'drift1', 'drift2', ...['1a', '1b', '2a', '2b'].flatMap(k => ['skin' + k, 'skirt' + k])];
  for (const n of names) assert.ok(tris(n + 'lo') < tris(n), n);
  assert.ok(tris('skin2alo') + tris('skirt2alo') < 3500, 'phones draw a light pillar');
  tris('blown');
});

test('pillars turn their worst damage toward the middle of the hall', () => {
  assert.deepEqual([0, 0.4, 1].map(R.stageOf), [0, 1, 2]);
  L.pillarZ.forEach((_, i) => { for (const s of [-1, 1]) assert.equal(Math.sign(R.worn(R.facing(s * L.pillarX, i))[0]), -s); });
});

test('marks lie on their surfaces and the floor fills in order', () => {
  for (const [id, p] of Object.entries(lobby.props)) {
    if (p.kind !== 'pillar' && p.kind !== 'panel') continue;
    const list = R.scars(id, p.kind, p.pos, p.kind === 'pillar' ? R.facing(p.pos[0], +id[2]) : p.yaw);
    assert.deepEqual(list, R.scars(id, p.kind, p.pos, p.kind === 'pillar' ? R.facing(p.pos[0], +id[2]) : p.yaw));
    for (const m of list) if (p.kind === 'pillar') assert.ok(Math.abs(Math.max(Math.abs(m.p[0] - p.pos[0]), Math.abs(m.p[2] - p.pos[2])) - L.pillarS / 2) < 1e-6);
  }
  for (const list of [R.floorField(1), R.wallScars()]) {
    list.forEach((f, i) => { assert.ok(f.key > 0 && f.key <= 1); if (i) assert.ok(f.key >= list[i - 1].key); });
  }
  const F = R.floorField(1), count = k => F.filter(f => f.kind === k).length;
  assert.ok(count('decal') + 40 < 300 && count('brass') < 2200 && count('chip') < 1400, 'fits the buffers of view/ruin.js');
  assert.ok(R.floorField(0.3).length < F.length);
});
