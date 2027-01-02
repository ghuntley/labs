import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Mesh, MAT } from '../../games/service-model/js/gfx/mesh.js';
import { BASE, FINISH, FAM, materialSet, hasRelief } from '../../games/service-model/js/gfx/materials.js';
import { Recorder, survey, chamfer, packTable, albedoField, OPEN, CONVEX, CONCAVE, CHAMFER, FREE, TEXELS, TABLE_W } from '../../games/service-model/js/gfx/relief.js';
import { DECALS, Decals } from '../../games/service-model/js/gfx/decals.js';
import { QUALITY, TIERS, autoQuality } from '../../games/service-model/js/gfx/quality.js';
import { LOOKS, look, indirect } from '../../games/service-model/js/gfx/looks.js';
import { Fx, surfaceOf, drapeGrid } from '../../games/service-model/js/gfx/fx.js';
import { buildWorld } from '../../games/service-model/js/world/index.js';

const asset = f => new URL('../../games/service-model/assets/' + f, import.meta.url);
const scene = mat => { const m = new Mesh(64); m.rec = new Recorder(); m.set('#808080', MAT[mat]); return m; };
const facing = (S, n, pick = () => true) => S.faces.find(f => f.n.every((v, i) => Math.abs(v - n[i]) < 1e-3) && pick(f));
const kinds = f => f.edges.map(e => e[0]);

test('every relief has a height field and every surface a finish', () => {
  const set = materialSet('', null);
  assert.equal(set.D.length, set.A.length); assert.equal(set.E.length, set.A.length);
  for (const l of set.layers) if (hasRelief(l)) assert.ok(existsSync(asset(`mat/${l}_h.webp`)), `no height field for ${l}`);
  for (const k of ['wear', 'wear_n', 'decals', 'decals_n']) assert.ok(existsSync(asset(`kit/${k}.webp`)), k);
  const plain = new Set(['glow', 'holo', 'water', 'lake', 'sludge', 'glass', 'pane', 'mirror', 'vista', 'vista2', 'marking', 'prop', 'card', 'sign', 'screen', 'hall', 'binary']);
  for (const f of FINISH) {
    if (!plain.has(f.name)) assert.ok(f.fam, `${f.name} has no finish`);
    if (f.cut) assert.ok(f.depth > 0.01 && BASE[f.name].uv < 2, f.name);
  }
  for (const k of ['brick', 'cobble', 'stone', 'corr']) assert.ok(FINISH[MAT[k]].cut, `${k} cuts its outline`);
  assert.ok(FINISH[MAT.paint].seam > 0 && FINISH[MAT.leaf].sss > 0 && FINISH[MAT.leaf].fam === FAM.leaf);
  // a set without the texture marches nothing
  assert.equal(materialSet('', new Set()).D[MAT.brick * 4], 0);
});

test('cost climbs with each tier and phones get the lighter one', () => {
  assert.equal(autoQuality({ gpu: 'Apple GPU', mobile: true }), 'low');
  assert.ok(QUALITY.low.relief > 0 && QUALITY.low.ao > 0 && QUALITY.low.dof > 0);
  for (const k of ['relief', 'reliefM', 'reliefSh', 'contact', 'gi', 'vol', 'ao', 'dof']) {
    const v = TIERS.slice(1).map(t => QUALITY[t][k]);
    for (let i = 1; i < v.length; i++) assert.ok(v[i] >= v[i - 1], `${k} falls at ${TIERS[i + 1]}`);
  }
});

test('the survey tells outside corners, inside corners and continuations apart', () => {
  const m = scene('brick');
  m.box(0, 0, 0, 2, 2, 1);      // a tall block
  m.box(2, 0, 0, 4, 1, 1);      // a low one flush beside it
  m.box(-1, 0, 1, 0, 3, 3);     // a return standing forward of its left end
  const S = survey(m.rec, { ground: () => 0 });
  const tall = facing(S, [0, 0, 1], f => f.hi[1] === 2), low = facing(S, [0, 0, 1], f => f.hi[1] === 1);
  // edges run bottom, right, top, left
  assert.deepEqual(kinds(tall), [CONCAVE, CONVEX, CONVEX, CONCAVE]);
  const [, t0, t1] = tall.edges[1];
  assert.ok(Math.abs(t0 - 0.5) < 0.03 && t1 === 1, `only the upper half is exposed: ${t0}..${t1}`);
  assert.deepEqual(kinds(low), [CONCAVE, CONVEX, CONVEX, OPEN]);
  assert.ok(Math.abs(tall.foot) < 1e-6);
  assert.equal(m.rel.id[tall.v0 * 2], tall.id);
  const T = packTable(S.table);
  assert.equal(T.w, TABLE_W); assert.equal(TABLE_W % TEXELS, 0);
  assert.equal(Math.floor(T.d[(tall.id - 1) * TEXELS * 4 + 12] / 2), CONCAVE);
});

test('loose sheets and turned boxes are surveyed too', () => {
  const m = scene('stone');
  m.quad([0, 5, 0], [2, 5, 0], [2, 7, 0], [0, 7, 0]);
  m.at(10, 0, 0, 0.6); m.box(-1, 1, -1, 1, 3, 1); m.pop();
  const S = survey(m.rec);
  assert.deepEqual(kinds(S.faces[0]), [FREE, FREE, FREE, FREE]);
  for (const f of S.faces.slice(1)) assert.deepEqual(kinds(f), [CONVEX, CONVEX, CONVEX, CONVEX]);
});

test('columns carry their radius and a texture wrapped without a join', () => {
  const m = scene('brick'); m.cyl(0, 0, 0, 0.5, 0.5, 3, 12);
  survey(m.rec);
  const r = 0.02 * 2 ** ((m.rel.cv[7] - 1) / 10.5);
  assert.ok(Math.abs(r - 0.5) < 0.03);
  const turns = m.uv[24 * 2] / BASE.brick.size;
  assert.ok(turns >= 1 && Math.abs(turns - Math.round(turns)) < 1e-4);
});

test('chamfers close the box they cut', () => {
  const m = scene('wood'); m.box(0, 0, 0, 1, 0.5, 0.8);
  const S = survey(m.rec), before = m.idx.length;
  assert.equal(chamfer(S), 24); // twelve edges, half from each face
  assert.ok(m.idx.length > before && m.rel.id.length >= m.n * 2);
  assert.equal(Math.floor(S.table[12] / 2), CHAMFER);
  // every triangle faces outward and every edge is shared, so nothing gapes
  const P = i => [m.f[i * 6], m.f[i * 6 + 1], m.f[i * 6 + 2]], key = p => p.map(v => Math.round(v * 1e4)).join();
  const E = new Map();
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => P(m.idx[i + k]));
    const u = b.map((v, k) => v - a[k]), v = c.map((v, k) => v - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const out = [0.5, 0.25, 0.4].map((o, k) => (a[k] + b[k] + c[k]) / 3 - o);
    assert.ok(n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0, 'inward triangle');
    for (const [p, q] of [[a, b], [b, c], [c, a]]) E.set(key(p) + '>' + key(q), 1);
  }
  for (const e of E.keys()) { const [p, q] = e.split('>'); assert.ok(E.has(q + '>' + p), `open edge ${e}`); }
  // deep relief keeps its square corners for the shader to carve
  const s = scene('brick'); s.box(0, 0, 0, 1, 1, 1); assert.equal(chamfer(survey(s.rec)), 0);
});

test('decals match their painted sheet and face outward', () => {
  const src = readFileSync(new URL('./art/wear.py', import.meta.url), 'utf8').split('DECALS = [')[1].split('\n]')[0];
  assert.deepEqual([...src.matchAll(/\('(\w+)', /g)].map(m => m[1]), DECALS);
  const D = new Decals(); D.floor('oil', 3, 1, 4, 2, 1, 0.7, { a: 0.5 });
  const m = [...D.chunks.values()][0], P = i => [m.f[i * 6], m.f[i * 6 + 1], m.f[i * 6 + 2]];
  const [a, b, c] = m.idx.slice(0, 3).map(P);
  assert.ok((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0);
  assert.ok(a[1] > 1 && a[1] < 1.05);
  assert.throws(() => D.floor('nothing', 0, 0, 0, 1));
});

test('every look has age, air, bounce and a rim', () => {
  for (const k of Object.keys(LOOKS)) {
    const E = indirect(look(k), [0.3, 0.2, 0.1], [0.2, 0.2, 0.25], 2, [0, 0, -1]);
    assert.equal(E.age.length, 4); assert.equal(E.air.length, 2);
    assert.ok([...E.bounce, ...E.bounce2, ...E.rimL, ...E.rimC].every(v => Number.isFinite(v)), k);
    assert.ok(E.bounce[0] > E.bounce[2], `${k}: bounce takes the colour of the ground`);
    assert.ok(E.rimL[2] < 0 && E.rimL[3] > 0, `${k}: rim comes from behind`);
  }
  const m = new Mesh(8); m.set('#ff0000', MAT.wood); m.quad([0, 0, 4], [4, 0, 4], [4, 0, 0], [0, 0, 0]);
  const g = albedoField([m]).ground(2, 2); assert.ok(g[0] > 0.9 && g[1] < 0.01);
});

test('a dressed district is sound and collides as before', () => {
  const sig = w => JSON.stringify([w.G.solids.map(s => [s.x, s.z, s.hw, s.hd]), Object.keys(w.spots), w.extras.length]);
  for (const det of [1, 2]) {
    const W = buildWorld('farm', { geo: true, det });
    assert.equal(sig(W), sig(buildWorld('farm')));
    assert.ok(W.decals.n > 20 && W.chamfers > 0 && W.beams.length > 0);
    const faces = W.relief.d.length / (TEXELS * 4);
    assert.ok(W.relief.d.every(Number.isFinite));
    for (const m of [...W.chunks.values(), ...W.decals.chunks.values()]) {
      if (m.rel) { assert.ok(m.rel.id.length >= m.n * 2); for (let i = 0; i < m.n; i++) assert.ok(m.rel.id[i * 2] <= faces); }
      for (let i = 0; i < m.n; i++) if (!Number.isFinite(m.f[i * 6] + m.f[i * 6 + 1] + m.f[i * 6 + 2])) assert.fail('bad vertex');
      assert.ok(m.idx.every(i => i < m.n));
    }
  }
});

test('ground markers follow slopes and stay level past ledges', () => {
  const slope = (x, z) => x * 0.3 + z * 0.1;
  const D = drapeGrid(slope, slope, 2, slope(2, 1), 1, 2);
  assert.equal(D.flat, false);
  for (let j = 0; j <= D.n; j++) for (let i = 0; i <= D.n; i++) assert.ok(Math.abs(D.h[j * (D.n + 1) + i] - slope(i / D.n * 4, -1 + j / D.n * 4)) < 1e-4);
  const ledge = x => (x > 1 ? -6 : 0), L = drapeGrid(ledge, ledge, 0, 0, 0, 2);
  assert.ok(L.flat && L.h.every(v => v === 0));
  assert.ok(drapeGrid(slope, slope, 0, 5, 0, 2).flat, 'a marker hung in the air stays level');
  const W = buildWorld('wastes', { geo: true, det: 1 }), surf = surfaceOf(W);
  assert.ok(Math.abs(surf(0, 195) - W.G.height(0, 195)) < 0.2);
  let bent = 0;
  for (let x = -60; x <= 60; x += 6) { const z = 95, M = drapeGrid(surf, (u, v) => W.G.height(u, v), x, W.G.height(x, z), z, 2.2); if (!M.flat) bent++; assert.ok(M.h.every(Number.isFinite)); }
  assert.ok(bent > 3);
});

test('the flash setting dims effect lights to nothing', () => {
  const lit = glare => { const lights = [], fx = new Fx({ q: { parts: 1 }, lights, sprite() {} }); fx.glare = glare; fx.play('boom', 0, 0, 0); fx.play('paper', 0, 1, 0); fx.update(0.1); fx.draw(); return lights.length; };
  assert.ok(lit(1) > 0); assert.equal(lit(0), 0);
});
