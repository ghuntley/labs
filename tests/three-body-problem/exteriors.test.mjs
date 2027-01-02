// Outdoor scenery: every species grows soundly, and the visible ground agrees with the ground people walk on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { headlessView } from './headless.mjs';

const J = '../../games/three-body-problem/js/';

test('every tree species grows at each level of detail, cheaper with distance', async () => {
  const { SPECIES, specimen } = await import(J + 'gfx/exteriors_flora.js');
  for (const name of Object.keys(SPECIES)) {
    const cost = [0, 1, 2].map(l => {
      const g = specimen(name, 0, l);
      for (const s of [g.wood, g.leaf]) { assert.ok(s.p.every(Number.isFinite) && s.n.every(Number.isFinite), name); assert.equal(s.x.length, s.k * 4); }
      assert.ok(g.leaf.k > 0, name);
      return (g.wood.i.length + g.leaf.i.length) / 3;
    });
    assert.ok(cost[0] < 6000 && cost[1] < cost[0] && cost[2] <= cost[1], `${name}: ${cost}`);
  }
  for (const f of ['leaves.webp', 'leaves_n.webp', 'far.webp', 'land_a.webp', 'land_d.webp', 'land.bin']) assert.ok(existsSync(new URL(`../../games/three-body-problem/assets/ext/${f}`, import.meta.url)), f);
});

test('paths wear the ground along their line and nowhere else', async () => {
  const { Path } = await import(J + 'gfx/exteriors_land.js');
  const p = new Path([[0, 0], [0, 20], [10, 40]], 2);
  assert.ok(p.wear(0, 10) > 0.8); assert.equal(p.wear(6, 10), 0); assert.equal(p.dist(100, 100), Infinity);
});

test('drawn ground meets the walkable ground and collision ignores detail', async () => {
  const { view } = await headlessView('low');
  const { SCENES } = await import(J + 'campaign.js'), { buildSet } = await import(J + 'world/sets.js'), { EXTERIORS } = await import(J + 'world/exteriors.js');
  const seen = new Set();
  for (const s of SCENES) {
    if (!EXTERIORS[s.set] || seen.has(s.set)) continue; seen.add(s.set);
    const S = await view.enter(s), dry = buildSet(s);
    assert.equal(JSON.stringify(S.L.solids), JSON.stringify(dry.L.solids), s.key);
    if (!S.land) continue;
    for (const q of Object.values(S.L.spots)) {
      if (q.frame || q.far || !S.L.zoneAt(q.x, q.z) || S.id === 'canal') continue;
      const g = S.L.ground(q.x, q.z); if (Math.abs(q.fy - g) > 0.01) continue;
      assert.ok(Math.abs(S.land.h(q.x, q.z) - g) < 0.1, `${s.key} ${q.name}: ${S.land.h(q.x, q.z)} vs ${g}`);
    }
    const P = S.land.mesh.geometry.attributes.position.array; for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) assert.fail(s.key);
  }
});
