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
      if (q.frame || q.far || !S.L.zoneAt(q.x, q.z)) continue;
      const g = S.L.ground(q.x, q.z); if (Math.abs(q.fy - g) > 0.01) continue;
      assert.ok(Math.abs(S.land.h(q.x, q.z) - g) < 0.1, `${s.key} ${q.name}: ${S.land.h(q.x, q.z)} vs ${g}`);
    }
    const P = S.land.mesh.geometry.attributes.position.array; for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) assert.fail(s.key);
  }
});

test('modelled landmarks are sound and every ornament they use is in the atlas', async () => {
  await headlessView('low');
  const { Kit } = await import(J + 'gfx/kit.js'), { ORN } = await import(J + 'gfx/exteriors_orn.js');
  const P = await import(J + 'world/exteriors_palace.js'), C = await import(J + 'world/exteriors_civic.js'), T = await import(J + 'world/exteriors_city.js'), A = await import(J + 'world/exteriors_arch.js'), W = await import(J + 'world/exteriors_works.js');
  for (const [n, [u, v, w, h]] of Object.entries(ORN)) assert.ok(u >= 0 && v >= 0 && u + w <= 1 && v + h <= 1, n);
  for (const lo of [false, true]) {
    const k = new Kit({ chunk: 1e5 }); k.lo = lo;
    P.forbiddenCity(k, 0, 0); P.templeCourt(k, -20); C.cathedral(k, 0, 0, 0); C.auditorium(k, 0, 0, 0);
    for (const style of ['campus', 'soviet', 'office', 'grey']) C.institute(k, 0, 0, 0, 0, { style, lit: 0.3, ac: 0.3 });
    A.yaodong(k, 0, 0, 0, 0, { lit: 0.5 }); W.rick(k, 0, 0, 0); T.infill(k, { box: [0, 0, 300, 300] });
    T.loopTower(k, 0, 0, 0); T.skyline(k, { n: 40, cores: [[0, -500, 200, 200]] }); T.crane(k.city, 0, 0, 80); T.flyover(k.city, 0, 0, 200);
    for (const b of [...k.b.values(), k.city.s]) {
      assert.ok(b.k > 0);
      for (const a of [b.p, b.n, b.u, b.c]) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) assert.fail(`${b.key}: broken vertex`);
      for (let i = 0; i < b.k; i++) if (Math.hypot(b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2]) < 0.5) assert.fail(`${b.key}: empty normal`);
    }
  }
});

test('outdoor sets opened cold bring every model they use', async () => {
  const { view } = await headlessView('low');
  const { SCENES } = await import(J + 'campaign.js'), { buildSet } = await import(J + 'world/sets.js'), { EXTERIORS } = await import(J + 'world/exteriors.js');
  const seen = new Set();
  for (const s of SCENES) {
    if (!EXTERIORS[s.set] || seen.has(s.set)) continue; seen.add(s.set);
    const names = S => new Set([...S.props.map(p => p.name), ...S.need]);
    const dry = names(buildSet(s)), wet = names(buildSet(s, view.R));
    for (const n of wet) assert.ok(dry.has(n), `${s.key}: ${n} is only asked for when drawn`);
  }
});

test('the canal stays open for the tanker and its wreck', async () => {
  const { bankD, shoreZ, siteAt, beam } = await import(J + 'world/exteriors_works.js');
  for (let x = -400; x <= 300; x += 10) {
    assert.ok(bankD(x, 0) < -30 && bankD(x, 25) < 0 && bankD(x, -25) < 0, `channel at ${x}`);
    assert.ok(Math.abs(bankD(x, shoreZ(x, 1))) < 1e-6 && Math.abs(bankD(x, shoreZ(x, -1))) < 1e-6);
    assert.equal(siteAt(x, 0), 0);
    if (x > 40 && x < 240) assert.ok(bankD(x, -44) < 0, `wreck berth at ${x}`);
  }
  // the pillars stand on dry ground
  assert.ok(bankD(0, 52) > 5 && bankD(0, -52) > 5);
  assert.equal(beam(0), 15); assert.ok(beam(-100) < 5 && beam(-102) === 0);
});
