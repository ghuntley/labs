// The built fleet agrees with the data the simulation uses, and its motion follows the tuning.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { meta } from './points.mjs';
import { models } from '../../../games/spaceballs/js/fleet/index.js';
import { POINTS } from '../../../games/spaceballs/js/fleet/points.js';
import { models as views } from '../../../games/spaceballs/js/fleet/view.js';
import { DECALS } from '../../../games/spaceballs/js/fleet/marks.js';
import { F, ON, Ease, bank, seg } from '../../../games/spaceballs/js/fleet/feel.js';
import { MERCH, merchKind } from '../../../games/spaceballs/js/fleet/props.js';
import { stride } from '../../../games/spaceballs/js/fleet/beasts.js';
import { odometer } from '../../../games/spaceballs/js/fleet/craft.js';

const G = fileURLToPath(new URL('../../../games/spaceballs/', import.meta.url));
const WORLDS = ['druidia', 'vega', 'spaceballWorld'];
const built = Object.keys(models).filter(id => !WORLDS.includes(id));
const M = Object.fromEntries(built.map(id => [id, meta(`${G}assets/fleet/${id}.bin`)]));

test('every model has a view and its assets', () => {
  for (const id of Object.keys(models)) assert.equal(typeof views[id], 'function', id);
  for (const id of WORLDS) for (const s of ['', '_m']) assert.ok(existsSync(`${G}assets/fleet/${id}${s}.webp`), id + s);
});

test('every built model has a lighter level of detail', () => {
  for (const id of built) {
    const m = M[id], n = l => Object.values(m.parts).reduce((a, p) => a + (p.lod[l]?.n || 0), 0);
    assert.ok(m.lods >= 2, id); assert.ok(n(1) > 0 && n(1) < n(0) * 0.75, `${id}: ${n(0)} -> ${n(1)}`);
  }
});

test('points.js matches the built models', () => {
  for (const id of built) for (const [k, v] of Object.entries(M[id].marks)) v.forEach((x, i) => assert.ok(Math.abs(POINTS[id]?.[k]?.[i] - x) < 0.006, `${id}.${k}: rerun points.mjs`));
});

test('every marking on a model has artwork', () => {
  for (const id of built) for (const d of M[id].decals) { assert.ok(DECALS[id]?.[d.k], `${id}.${d.k}`); assert.ok(M[id].parts[d.part], `${id}.${d.part}`); }
});

test('moving parts named by the views exist', () => {
  const need = { cruiser: ['flag'], pod: ['door'], trunk: ['lid'], cart: ['wheels'], statue: ['door', 'eyes'], luggage: ['case', 'hatbox', 'garment'], merch: ['halo', ...MERCH.map(m => m[1])] };
  for (const [id, parts] of Object.entries(need)) for (const p of parts) assert.ok(M[id].parts[p], `${id}.${p}`);
});

test('craft expose their engines and hard points', () => {
  for (const id of ['eagle5', 'cruiser', 'fighter']) for (const k of ['nose', 'tail', 'jetL', 'jetR']) assert.ok(models[id].marks[k], `${id}.${k}`);
  for (const id of ['eagle5', 'cruiser', 'fighter', 'pod']) assert.ok(M[id].glows.some(g => g.ch === 1), id);
  assert.ok(models.fighter.marks.gun[2] > 4);
});

test('small models stay near their stated size', () => {
  for (const id of ['cruiser', 'pod', 'fighter', 'comb', 'trunk', 'cart', 'statue', 'horse']) {
    const size = M[id].hi.map((h, i) => h - M[id].lo[i]);
    models[id].size.forEach((s, i) => assert.ok(Math.abs(size[i] - s) < s * 0.4 + 0.5, `${id} axis ${i}: ${size[i].toFixed(2)} vs ${s}`));
  }
});

test('seats, grips and the saddle suit the riders placed on them', () => {
  const c = models.cruiser.marks;
  for (const k of ['driver', 'seat', 'back']) assert.ok(c[k][1] >= 0.45 && Math.abs(c[k][0]) < 1, k);
  assert.ok(c.back[2] < c.driver[2]);
  const { gripL, gripR } = models.comb.marks; assert.ok(gripL[0] > 0 && gripR[0] < 0 && Math.abs(gripL[1] - 1) < 0.2);
  assert.ok(Math.abs(models.horse.marks.saddle[1] - 1.5) < 0.15);
});

test('the idol fits the temple staging', () => {
  const s = models.statue.marks;
  assert.ok(s.eyeL[0] > 0 && s.eyeR[0] < 0 && Math.abs(s.eyeL[1] - 7) < 0.6);
  assert.ok(Math.abs(s.earL[0]) > 1.2 && s.door[2] > 1.5);
  // Barf's foot goes under the idol at local (1.2, 2.7)
  assert.ok(M.statue.hi[2] > 2.7 && Math.abs(s.foot[0] - 1.2) < 0.5);
});

test('the horse skeleton is a tree', () => {
  const B = M.horse.bones; assert.equal(B[0][1], -1);
  B.forEach(([n, p], i) => assert.ok(p < i, n));
  for (const n of ['root', 'hips', 'chest', 'neck', 'neck2', 'head', 'tail', 'tail2', 'fL3', 'hR3']) assert.ok(B.some(b => b[0] === n), n);
});

test('a stride pushes back on the ground and recovers in the air', () => {
  assert.deepEqual(stride(0), [1, 0]);
  assert.ok(stride(0.39)[0] < -0.9 && stride(0.39)[1] === 0);
  assert.ok(stride(0.7)[1] > 0.9);
  assert.ok(Math.abs(stride(0.9999)[0] - 1) < 0.01);
  assert.deepEqual(stride(3.25), stride(0.25));
});

test('collectibles look like their names', () => {
  assert.equal(merchKind('Spaceballs: the toilet paper'), 'paper');
  assert.equal(merchKind('Spaceballs: the plaid beach towel'), 'towel');
  assert.equal(merchKind('Spaceballs: the commemorative videocassette'), 'tape');
  assert.equal(merchKind('Spaceballs: the parking permit'), 'tape');
  assert.equal(merchKind('something new'), 'lunchbox');
  assert.equal(merchKind('', 2), 'figure');
  // every collectible hidden in the acts has a look of its own
  const dir = G + 'js/acts/';
  for (const a of readdirSync(dir)) for (const f of readdirSync(dir + a).filter(f => f.endsWith('.js')))
    for (const [, name] of readFileSync(`${dir}${a}/${f}`, 'utf8').matchAll(/g\.merch\([^\n]*'(Spaceballs: [^']+)'/g)) assert.ok(MERCH.some(([re]) => re.test(name)), name);
});

test('tuning values carry their units', () => {
  for (const k of Object.keys(F)) assert.match(k, /(S|M|Hz|K|Rad|RadS|MS|Min|Radii|Damp|Shake)$/, k);
});

test('a jumped channel glides for its tuned time and a tweened one passes through', () => {
  const e = new Ease(F.doorS); e.step(0, 0.016);
  e.step(1, F.doorS / 2); assert.ok(Math.abs(e.v - 0.5) < 1e-6);
  e.step(1, F.doorS / 2); assert.equal(e.v, 1);
  assert.equal(e.step(0.9, 0.016), 0.9);
  const o = new Ease(1, F.overshootK); o.step(0, 0); let top = 0;
  for (let i = 0; i < 100; i++) top = Math.max(top, o.step(1, 0.01));
  assert.ok(top > 1 && top < 1.2 && o.v === 1);
  ON.ease = false; assert.equal(e.step(0, 0.016), 0); ON.ease = true;
  const b = bank({ a: 0.5 }); b.step({ a: 1 }, 0); assert.equal(b.a, 1);
  assert.equal(seg(0.5, 0, 1), 0.5);
});

test('ground speed ignores cuts', () => {
  const o = odometer(), p = { x: 0, z: 0, yaw: 0, cut: 0 };
  for (let i = 0; i < 120; i++) { p.z += 0.1; o.step(p, 1 / 60); }
  assert.ok(Math.abs(o.v - 6) < 0.1 && Math.abs(o.d - 0.1) < 1e-9);
  p.z += 50; p.cut++; o.step(p, 1 / 60); assert.equal(o.v, 0);
});
