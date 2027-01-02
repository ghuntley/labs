// node --test tests/dark-city/crowd/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderer, arena, ASSETS, THREE } from './harness.mjs';
import { createCrowds, TUNE } from '../../../games/dark-city/js/crowd/index.js';
import { loadPack, pullTable } from '../../../games/dark-city/js/crowd/pack.js';
import { chooseLods, lensScale, STRIDE } from '../../../games/dark-city/js/crowd/batch.js';
import { arrange, focusOf, enclosure } from '../../../games/dark-city/js/crowd/ranks.js';

const packs = fs.readdirSync(ASSETS).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4));

test('assets stay within 5 MB and are credited', () => {
  const size = fs.readdirSync(ASSETS).reduce((n, f) => n + fs.statSync(new URL(f, ASSETS)).size, 0);
  assert.ok(size < 5e6, `${(size / 1e6).toFixed(2)} MB`);
  assert.ok(fs.existsSync(new URL('CREDITS.md', ASSETS)));
});

test('the cheapest tier keeps the old crowds', async () => {
  assert.equal(await createCrowds(renderer('min')), null);
});

test('ranks answers at once, even before its bodies have loaded', async () => {
  const R = renderer('high'), C = await createCrowds(R), ends = [], jobs = [];
  const scene = { root: R.world, real: true, motion: 1, end: f => ends.push(f), on() {}, wait: p => jobs.push(p) };
  const h = C.ranks(arena(3), { glow: 0x58e6e0, k: 0.5, scene });
  assert.equal(h.u.value, 0); assert.ok(h.glow.value.isColor);
  h.u.value = 0.7; h.show(false);
  await Promise.all(jobs);
  const r = h.inner || h; assert.equal(r.u.value, 0.7); assert.equal(r.glow.value, h.glow.value); assert.equal(r.root.visible, false);
  h.show(true); C.update(0.016); assert.ok(r.stats.drawn > 0);
  ends.forEach(f => f()); assert.equal(C.live.size, 0); assert.equal(R.world.children.length, 0);
  assert.equal(C.ranks([], {}), null);
});

for (const name of packs) test(`${name}: meshes and motion are sound`, async () => {
  const P = await loadPack(name);
  assert.ok(P.figs.length >= 2);
  for (const v of P.anim) assert.ok(Number.isFinite(v) && Math.abs(v) < 8);
  for (const F of P.figs) {
    let last = Infinity;
    for (const L of F.lods) {
      if (!L) continue;
      assert.ok(L.tris < last && L.tris > 50, `${F.name} ${L.tris}`); last = L.tris;
      let top = 0, low = 9;
      for (let i = 0; i < L.n; i++) {
        const y = L.pos[i * 3 + 1]; top = Math.max(top, y); low = Math.min(low, y);
        assert.ok(Math.abs(L.pos[i * 3]) < 1.5 && Math.abs(L.pos[i * 3 + 2]) < 1.5);
        let w = 0; for (let k = 0; k < 4; k++) { w += L.W[i * 4 + k]; assert.ok(L.J[i * 4 + k] < P.nb); }
        assert.equal(w, 255);
      }
      assert.ok(top > 1.3 && top < 2.3 && low > -0.1 && low < 0.3, `${F.name} spans ${low}..${top}`);
      for (const i of L.idx) assert.ok(i < L.n);
    }
    for (const c of Object.values(F.clips)) assert.ok(c.n > 0 && c.s + c.n <= P.frames);
  }
  const t = pullTable(P, P.figs[0].lods.length - 1); assert.ok(t.attr.index, 'the coarsest level shares one build');
});

test('the bow carries heads forward and down and leaves feet planted', async () => {
  const P = await loadPack('ranks');
  for (const F of P.figs) {
    const c = F.clips.bow, L = F.lods[1];
    const at = (f, i) => { const p = [0, 0, 0]; for (let k = 0; k < 4; k++) { const w = L.W[i * 4 + k] / 255, o = (f * P.nb + L.J[i * 4 + k]) * 12; for (let r = 0; r < 3; r++) p[r] += w * (P.anim[o + r * 4] * L.pos[i * 3] + P.anim[o + r * 4 + 1] * L.pos[i * 3 + 1] + P.anim[o + r * 4 + 2] * L.pos[i * 3 + 2] + P.anim[o + r * 4 + 3]); } return p; };
    let hi = 0, lo = 0; for (let i = 0; i < L.n; i++) { if (L.pos[i * 3 + 1] > L.pos[hi * 3 + 1]) hi = i; if (L.pos[i * 3 + 1] < L.pos[lo * 3 + 1]) lo = i; }
    const a = at(c.s, hi), b = at(c.s + c.n - 1, hi);
    assert.ok(Math.abs(a[1] - L.pos[hi * 3 + 1]) < 0.01);
    assert.ok(b[1] < a[1] - 0.15 && b[2] > a[2] + 0.2, `${a} -> ${b}`);
    const d = at(c.s + c.n - 1, lo); assert.ok(Math.abs(d[1] - L.pos[lo * 3 + 1]) < 0.03);
  }
});

test('the assembly is laid out the same way every time and faces its middle', async () => {
  const P = await loadPack('ranks'), list = arena(5);
  const f = focusOf(list); assert.ok(Math.hypot(f[0], f[2]) < 0.1);
  assert.equal(focusOf([[0, 0, 0, 0], [1, 0, 0, 0], [2, 0, 0, 0]]), null);
  const a = arrange(list, P, 3), b = arrange(list, P, 3);
  assert.deepEqual(a.list, b.list); assert.equal(a.list.length, list.length);
  a.list.forEach((q, i) => assert.ok(Math.hypot(q.x - list[i][0], q.z - list[i][2]) < 0.5));
  const few = arrange(list, P, 1).list; assert.ok(few.length < list.length && few.length > list.length * 0.5);
  assert.ok(new Set(few.map(q => q.fig)).size <= TUNE.ranks.kinds[1]);
  const e = enclosure([[0, 0, 0, 0], [0, 0, 1, 0]]); assert.ok(e[0][0] > 0.5 && e[1][0] === 0);
});

test('detail goes to the nearest and stays within budget', () => {
  const n = 500, dist = Float32Array.from({ length: n }, (_, i) => i * 0.1), order = Int32Array.from({ length: n }, (_, i) => i), out = new Int8Array(n);
  const spec = { at: [8, 16, 30], max: [5, 40, 100], cost: [5000, 1500, 500, 150], tris: 150e3 };
  const spent = chooseLods(order, n, dist, null, spec, out);
  assert.ok(spent <= 150e3); assert.equal(out[0], 0); assert.equal(out[5], 1); assert.equal(out[n - 1], 3);
  for (let i = 1; i < n; i++) assert.ok(out[i] >= out[i - 1]);
  const cam = new THREE.PerspectiveCamera(20, 1.78); assert.ok(lensScale(cam) < 0.5);
});

for (const q of ['low', 'medium', 'high']) test(`ranks on ${q} keep to their budget`, async () => {
  const R = renderer(q), C = await createCrowds(R); await C.load({ set: 'chamber' });
  const r = C.ranks(arena(10, 6), { scene: { root: R.world, real: true, stage: {} } });
  R.look([0, 1.7, -3], [0, 1.5, -20]); C.update(0.016);
  const s = r.stats, lv = R.q.level;
  assert.ok(s.drawn > 50 && s.drawn < s.count * 0.6, `${s.drawn} of ${s.count}`);
  assert.ok(s.tris <= Math.max(TUNE.ranks.tris[lv], s.drawn * 200), `${s.tris}`);
  assert.ok(s.calls <= 12, `${s.calls} calls`);
  // walking in, levels change gradually; a cut changes them at once
  for (let i = 0; i < 40; i++) { R.look([0, 1.7, -3 + i * 0.05], [0, 1.5, -20]); C.update(0.016); }
  R.look([0, 1.7, 3], [0, 1.5, 20]); C.update(0.016);
  assert.ok(r.swarm.from.every(v => v < 0));
  for (const v of r.swarm.data) assert.ok(Number.isFinite(v));
  assert.equal(r.swarm.data.length, s.count * STRIDE);
  for (const { sh } of R.shaders) { assert.ok(sh.vertexShader.includes('transformed = crP')); assert.ok(!sh.fragmentShader.includes('undefined') && !sh.vertexShader.includes('undefined')); }
  r.dispose();
});
