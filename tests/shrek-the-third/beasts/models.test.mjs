// Every creature and costume builds into a valid skinned model within budget.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAST } from '../../../games/shrek-the-third/core/vocab.js';
import { buildModel, variantsOf } from '../../../games/shrek-the-third/beasts/build/index.js';
import { BEASTS } from '../../../games/shrek-the-third/beasts/roster.js';
import { reduce } from '../../../games/shrek-the-third/beasts/build/lod.js';
import { furData, shellsFor } from '../../../games/shrek-the-third/beasts/rt/fur.js';
import { LAYERS, bakeLayer } from '../../../games/shrek-the-third/beasts/rt/detail.js';
import { checkModel } from './harness.mjs';

const mine = Object.keys(CAST).filter(id => CAST[id][4] === 'beasts');
const LEADS = ['shrek', 'fiona', 'donkey', 'puss'];

test('every creature in CAST has a builder', () => { for (const id of mine) assert.ok(BEASTS[id], id); });

test('every costume and variant is a valid model', () => {
  for (const id of mine) for (const c of CAST[id][3]) for (let v = 0; v < variantsOf(id, c); v++) {
    const m = buildModel(id, c, { detail: 0.65, variant: v });
    assert.deepEqual(checkModel(m, id), [], `${id}:${c}#${v}`);
    assert.ok(m.info.face || id === 'horseman', `${id}:${c} has a face`);
  }
});

test('triangle budgets hold at full detail', () => {
  for (const id of mine) {
    const tris = buildModel(id).index.length / 3;
    if (LEADS.includes(id)) assert.ok(tris > 12000 && tris < 27000, `${id}: ${tris}`);
    else assert.ok(tris < (id === 'dragon' || id === 'horse' ? 22000 : 15000), `${id}: ${tris}`);
  }
});

test('lower tiers build lighter models', () => {
  const hi = buildModel('shrek').index.length, lo = buildModel('shrek', undefined, { detail: 0.45 }).index.length;
  assert.ok(lo < hi * 0.75, `${lo} vs ${hi}`);
});

test('LODs reuse the same vertices with fewer triangles', () => {
  for (const id of ['shrek', 'donkey']) {
    const m = buildModel(id, undefined, { detail: 0.65 }), r = reduce(m, 0.4);
    assert.ok(r.length < m.index.length * 0.6 && r.length > 300, `${id}: ${r.length / 3}`);
    assert.ok(r.every(i => i < m.pos.length / 3));
  }
});

test('furred creatures grow fur that scales with the tier', () => {
  for (const id of ['donkey', 'puss', 'horse', 'wolf']) {
    const m = buildModel(id, undefined, { detail: 0.65 });
    assert.ok(m.info.furLen > 0, id); assert.ok(furData(m).idx.length > 300, id);
  }
  const n = d => shellsFor({ q: { detail: d } });
  assert.equal(n(0), 0); assert.ok(n(2) > 0 && n(3) > n(2) && n(4) > n(3));
});

test('secondary motion on ears, tails, bellies, hair and skirts', () => {
  const names = id => buildModel(id, undefined, { detail: 0.5 }).springs.map(s => s.bone).join(' ');
  assert.match(names('shrek'), /ear/); assert.match(names('shrek'), /belly/);
  assert.match(names('puss'), /tail/); assert.match(names('donkey'), /tail/);
  assert.match(names('fiona'), /skirt/); assert.match(names('fiona'), /braid|hair/);
});

test('detail layers bake', () => { for (const l of LAYERS) assert.ok(bakeLayer(l, 16), l); });
