import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../../../games/dark-city/js/vendor/three.js';
import { unpack } from '../../../games/dark-city/js/core/assets.js';
import { undelta, upsample, decodeState, compose, variantKey, candidates, matchLamps, groupWeights, lum } from '../../../games/dark-city/js/bake/codec.js';
import { signature, agree, SIG } from '../../../games/dark-city/js/bake/signature.js';
import { Field } from '../../../games/dark-city/js/bake/field.js';
import { PARS } from '../../../games/dark-city/js/bake/glsl.js';
import { TUNE, TIERS } from '../../../games/dark-city/js/bake/tuning.js';
import { createBaker } from '../../../games/dark-city/js/bake/index.js';

const DIR = new URL('../../../games/dark-city/assets/bake/', import.meta.url);
const index = JSON.parse(fs.readFileSync(new URL('index.json', DIR), 'utf8'));
const entries = Object.entries(index.sets).flatMap(([set, l]) => l.map(e => ({ set, ...e })));
const bytes = f => { const b = fs.readFileSync(new URL(f, DIR)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const packs = new Map();
const pack = async f => { if (!packs.has(f)) packs.set(f, await unpack(bytes(f))); return packs.get(f); };

test('baked files stay within 14 MB and all are listed', () => {
  const files = fs.readdirSync(DIR);
  const total = files.reduce((n, f) => n + fs.statSync(new URL(f, DIR)).size, 0);
  assert.ok(total < 14e6, `${(total / 1e6).toFixed(2)} MB`);
  const listed = new Set(entries.map(e => e.file));
  for (const f of files) if (f.endsWith('.bin')) assert.ok(listed.has(f), `${f} is not in index.json`);
  for (const f of listed) assert.ok(files.includes(f), `${f} is missing`);
  assert.ok(files.includes('CREDITS.md'));
});

test('every baked file decodes to finite light', async () => {
  for (const e of entries) {
    const pk = await pack(e.file);
    assert.equal(pk.fmt, 2, e.file); assert.equal(pk.set, e.set);
    assert.ok(pk.cal.g0 > 0 && pk.cal.avg > 0, e.file);
    if (pk.states.length > 1) assert.ok(pk.blend, `${e.file} has two states and no driver`);
    pk.states.forEach((st, i) => {
      const S = decodeState(pk, i);
      assert.ok(S.max > 0 && Number.isFinite(S.max));
      for (const a of [S.E, S.D, S.O, S.B, ...S.groups.map(g => g.L)]) if (a) assert.ok(a.every(Number.isFinite), e.file);
      for (const g of S.groups) assert.ok(g.max > 0 && g.tint.every(Number.isFinite));
      assert.ok((S.ch || 0) <= 8);
      if (S.ch) assert.equal(S.vis.length, S.N * S.ch);
      for (const l of S.lamps) { assert.ok(l.ch < (S.ch || 0) && l.g <= S.groups.length && l.c.every(Number.isFinite), e.file); }
      assert.equal(S.ref.length, S.groups.length + 1);
      if (S.sig) assert.equal(S.sig.length, SIG ** 3 * 3);
      if (st.surf) {
        const si = pk.v[`${i}.si`], n = st.surf.n; assert.equal(si.length, n * 4); assert.equal(pk.v[`${i}.sz`].length, n * 2);
        for (let p = 0; p < n; p++) assert.ok(si[p] < st.surf.dims[0] && si[n + p] < st.surf.dims[1] && si[2 * n + p] < st.surf.dims[2] && si[3 * n + p] < 6);
        for (const k of ['se', 'sd', 'sa']) assert.ok(pk.v[`${i}.${k}`]?.length > 20);
      }
      const F = new Field(THREE, pk, [S]); assert.ok(Number.isFinite(F.max));
      F.bind(0); F.light(0, S.ref.map(r => [r, r, r]));
      const g = pk.grid, s = F.sample(g.lo[0] + g.cell * 1.5, g.lo[1] + g.cell * 1.5, g.lo[2] + g.cell * 1.5);
      assert.ok(s.E.every(Number.isFinite));
    });
  }
});

test('delta coding and upsampling', () => {
  assert.deepEqual([...undelta(Uint8Array.from([10, 5, 250, 7, 1, 1, 1, 1]), 3, 1, 4)], [10, 15, 9, 7]);
  const u = upsample(Float32Array.from([0, 1]), 1, [4, 1, 1]);
  assert.deepEqual([...u], [0, 0.25, 0.75, 1]);
});

test('variants are chosen by scene, then by options', () => {
  assert.equal(variantKey({ b: true, a: 'x', c: false }), 'a="x"&b=true');
  const ix = { sets: { s: [{ file: 'a', key: '', opts: {}, scenes: ['c/1'] }, { file: 'b', key: 'rich=true', keys: ['rich=true'], opts: { rich: true }, scenes: ['c/2'] }] } };
  assert.equal(candidates(ix, { id: 's', opts: { rich: true }, chapter: 'c', scene: '9' })[0].file, 'b');
  assert.equal(candidates(ix, { id: 's', opts: {}, chapter: 'c', scene: '2' })[0].file, 'b');
  assert.equal(candidates(ix, { id: 's', opts: { other: 1 } })[0].file, 'a');
  assert.deepEqual(candidates(ix, { id: 'none' }), []);
});

test('lamps match tolerantly and one to one', () => {
  const baked = [{ p: [0, 2, 0], r: 5 }, { p: [0.3, 2, 0], r: 5 }, { p: [5, 2, 0], s: 1 }];
  assert.deepEqual(matchLamps(baked, [{ p: [0.35, 2, 0], r: 5 }, { p: [0.05, 2.1, 0], r: 5 }, { p: [5, 2, 0] }]), [1, 0, -1]);
});

test('switched lamps rescale their own group', () => {
  const S = { groups: [{}], ref: [1, 0.5], lamps: [{ c: [2, 2, 2], g: 0, w: 1 }, { c: [4, 4, 4], g: 1, w: 1 }, { c: [4, 4, 4], g: 0, w: 1 }] };
  let w = groupWeights(S, [[2, 2, 2], [0, 0, 0], null]);
  assert.ok(Math.abs(w[0][0] - 1) < 1e-6); assert.ok(w[1][0] < 1e-6);
  w = groupWeights(S, [[1, 1, 1], null, null]);
  assert.ok(Math.abs(w[0][1] - 0.5) < 1e-6); assert.equal(w[1][1], 0.5);
  const E = compose({ N: 1, E: Float32Array.from([1, 1, 1]), groups: [{ tint: [1, 0, 0], L: Float32Array.from([2]) }] }, [[0.5, 0.5, 0.5], [1, 1, 1]]);
  assert.deepEqual([...E], [2.5, 0.5, 0.5]);
});

test('geometry signatures tell rooms apart and forgive tessellation', () => {
  const room = (seg, shift = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 6, seg, seg, seg)); m.position.set(shift, 1.5, 0); m.updateMatrixWorld(); return [m]; };
  const b = [-4, 0, -3, 4, 3, 3], a = signature(room(1), b);
  assert.ok(agree(a, signature(room(12), b)) > 0.8);
  assert.ok(agree(a, signature(room(4, 3), b)) < TUNE.minGeoMatch);
});

test('shader declares the seam', () => {
  for (const surf of [true, false]) {
    const s = PARS({ surf });
    for (const f of ['void bkBegin(', 'float bkVis(', 'float bkIndirect(']) assert.ok(s.includes(f));
    assert.equal((s.match(/uniform highp sampler/g) || []).length, surf ? 2 : 1);
    assert.equal(s.split('{').length, s.split('}').length);
  }
  assert.equal(TIERS[0], null);
});

// A stand-in renderer holding the lamps a bake expects.
function fakeR(pk, level = 1) {
  const scene = new THREE.Scene(), world = new THREE.Group(); scene.add(world);
  const list = pk.states[0].lamps.map(l => {
    const obj = new THREE.Object3D(); obj.position.set(...l.p); world.add(obj);
    const m = Math.max(...l.c, 1e-6); obj.color = new THREE.Color(l.c[0] / m, l.c[1] / m, l.c[2] / m); obj.intensity = m; obj.distance = l.r;
    return { obj, spot: !!l.s, wp: new THREE.Vector3(), bake: 0 };
  });
  return { THREE, scene, world, q: { level }, capture: true, bakeSeam: 2, set: { id: pk.set, bounds: pk.bounds, env: {} }, tune: { bounceGain: 0.6, bounceCap: 0.22, on: {} }, lookDef: { bounce: 1, night: 1 },
    shared: { uVolP: { value: new THREE.Vector4(1, 0, 0, pk.cal.g0) }, tVol: { value: null } },
    lights: { list, gain: 1, world: L => L.wp.setFromMatrixPosition(L.obj.matrixWorld.compose(L.obj.position, L.obj.quaternion, L.obj.scale)), colour: (L, o) => { o[0] = L.obj.color.r; o[1] = L.obj.color.g; o[2] = L.obj.color.b; return o; } },
    assets: { unpack, json: async () => index, bytes: async p => bytes(p.replace('bake/', '')) } };
}
const infoOf = e => { const [chapter, scene] = e.scenes[0].split('/'); return { id: e.set, opts: e.opts, chapter, scene, look: e.look }; };

test('the baker supplies, tags, follows lamps and lets go', async () => {
  const e = entries[0], pk = await pack(e.file), R = fakeR(pk);
  const B = await createBaker(R);
  assert.equal(B.seam.version, 2);
  await B.load(infoOf(e)); await B.prepare({ id: e.set });
  assert.ok(B.ready());
  const out = B.supply({ gain: () => pk.cal.g0, seam: 2 });
  assert.ok(out && out.g.N === out.res.ao.length && out.gain == null);
  let m = 0; for (let k = 0; k < out.res.E.length; k += 3) m += lum(out.res.E[k], out.res.E[k + 1], out.res.E[k + 2]);
  assert.ok(m / out.g.N < pk.cal.avg * 3);
  assert.ok(B.active && B.status.tagged > 0);
  const g = pk.grid, mid = g.lo.map((v, i) => v + g.n[i] * g.cell / 2);
  const s0 = B.sample(mid); assert.ok(s0.E.every(Number.isFinite) && s0.dir.length === 3);
  B.update(0.016, {});
  for (const L of R.lights.list) L.obj.intensity *= 0.25;
  for (let i = 0; i < 60; i++) B.update(0.05, {});
  assert.ok(B.status.weights[0][1] < 0.9 || (pk.states[0].fixed?.[0] ?? 0) > 0.8);
  B.clear();
  assert.ok(!B.active && R.lights.list.every(L => !L.bake) && B.sample(mid) === null);
});

test('a relit or rebuilt set falls back to the live solve', async () => {
  const e = entries.find(x => x.set === 'hotel') || entries[0], pk = await pack(e.file);
  let R = fakeR(pk); for (const L of R.lights.list) L.obj.position.x += 50;
  let B = await createBaker(R); await B.load(infoOf(e)); await B.prepare({ id: e.set });
  assert.equal(B.supply({ gain: () => 1, seam: 2 }), null); assert.match(B.status.why, /lamps/);
  R = fakeR(pk); const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial()); box.position.set(...pk.bounds.slice(0, 3)); R.world.add(box); R.world.updateMatrixWorld(true);
  B = await createBaker(R); await B.load(infoOf(e)); await B.prepare(R.set);
  assert.equal(B.ready(), false); assert.equal(B.supply({ gain: () => 1, seam: 2 }), null); assert.match(B.status.why, /geometry/);
});

test('two-state bakes follow their driver', async () => {
  for (const e of entries) {
    const pk = await pack(e.file); if (!pk.blend?.thing) continue;
    const R = fakeR(pk), B = await createBaker(R), d = pk.blend;
    const at = v => ({ things: { [d.thing]: d.show ? { show: !!v, v: 0 } : { show: true, v } } });
    await B.load({ ...infoOf(e), game: at(d.from ?? 0) }); await B.prepare({ id: e.set });
    assert.ok(B.supply({ gain: () => 1, seam: 2 }));
    B.update(0.1, at(d.from ?? 0)); assert.equal(B.status.blend, 0);
    B.update(0.1, at(d.to ?? 1)); assert.equal(B.status.blend, 1);
    B.clear(); return;
  }
});

test('min skips baking', async () => {
  const B = await createBaker({ q: { level: 0 } });
  assert.equal(B.seam, undefined); assert.equal(B.supply({}), null);
});
