// node --test tests/blindsight/ship/ship.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decode } from '../../../games/blindsight/js/pack.js';
import * as THREE from '../../../games/blindsight/js/gfx/three.js';
import { rig } from '../../../games/blindsight/js/gfx/ship/rig.js';
import { TUNE } from '../../../games/blindsight/js/gfx/ship/tuning.js';
import { Volume, lum } from '../../../games/blindsight/js/gfx/light/field.js';
import { LAYERS, PHOTO } from '../../../games/blindsight/js/gfx/ship/layers.js';

const asset = f => new URL(`../../../games/blindsight/assets/${f}`, import.meta.url);
const load = f => { const b = gunzipSync(readFileSync(asset(f))); return decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const set = load('ship/theseus.bin'), D = set.data;

test('assets fit the budget and every referenced file exists', () => {
  const files = readdirSync(asset('ship/'));
  const total = files.reduce((s, f) => s + statSync(asset('ship/' + f)).size, 0);
  assert.ok(total < 16e6, `${total / 1e6} MB`);
  for (const f of files) assert.match(f, /\.(bin|webp|txt)$/);
  for (const m of Object.values(set.materials)) for (const k of ['map', 'normalMap', 'ormMap', 'heightMap']) if (m[k]) assert.ok(existsSync(asset(m[k])), m[k]);
  assert.ok(LAYERS.length <= 64 && PHOTO < LAYERS.length);
});

test('every look is baked, and night and alarm have their own light', () => {
  for (const v of ['default', 'wake', 'ben', 'rorschach', 'close', 'night', 'alarm']) assert.ok(set.baked[v] && existsSync(asset(set.baked[v])), v);
  assert.equal(new Set(['default', 'night', 'alarm', 'wake', 'close'].map(v => set.baked[v])).size, 5);
  assert.ok(load(set.baked.night).level < load(set.baked.default).level * 0.6);
});

test('the set covers the whole ship and reports its dressing', () => {
  assert.ok(set.bounds[2] <= -44 && set.bounds[5] >= 46);
  for (let z = -44; z < 46; z += 0.5) assert.ok(D.zones.some(q => z >= q.z0 && z < q.z1), `z=${z}`);
  for (const p of set.pieces) assert.ok(D.zones.some(q => q.name === p.zone), p.mesh);
  assert.ok(D.dressed.props > 0 && D.dressed.decals > 0);
});

test('seats stand where the layout puts them', () => {
  const at = n => set.pieces.filter(p => p.mesh === n).map(p => p.matrix.slice(12, 15));
  const chairs = at('chair'); assert.equal(chairs.length, 5);
  for (const [x, , z] of chairs) assert.ok(Math.abs(Math.hypot(x, z + 4) - 1.75) < 0.05);
  assert.equal(at('stool').length, 3);
});

test('tall gallery equipment stays outside the walkway', () => {
  for (const p of set.pieces) if (/^(g_|buttress)/.test(p.mesh)) assert.ok(Math.abs(p.matrix[12]) >= 5.2, p.mesh);
});

test('the dome opens over its tuned time and snaps without a time step', () => {
  const make = () => {
    const root = new THREE.Group(), g = new THREE.Group(); root.add(g); g.add(new THREE.Mesh());
    const lv = {}, h = { root, tagged: { lid: g }, hooks: {}, data: { dome: { at: [0, 0, 0], lids: [{ tag: 'lid', axis: [0, 0, 1], swing: 1 }] } } };
    return { h, tick: rig(h, {}, { hub: { comfort: {}, services: { light: { setGroup: (n, k) => { lv[n] = k; } } } } }), lv };
  };
  const a = make(); a.tick(0.016, 0); a.h.hooks.dome.want = 1;
  a.tick(TUNE.domeOpenS / 2, 1); assert.ok(Math.abs(a.h.hooks.dome.k - 0.5) < 1e-6);
  a.tick(TUNE.domeOpenS, 2); assert.equal(a.h.hooks.dome.k, 1); assert.ok(Math.abs(a.lv.out - 1) < 1e-6);
  const b = make(); b.h.hooks.dome.want = 1; b.tick(0, 0); assert.equal(b.h.hooks.dome.k, 1);
});

test('everyone who speaks has a key light in the looks they appear in', () => {
  const bakes = {}, a = new Float32Array(12), b = new Float32Array(12);
  assert.ok(Object.keys(D.talk).length > 20);
  for (const [n, { p, looks }] of Object.entries(D.talk)) for (const v of looks) {
    const pk = bakes[v] ||= load(set.baked[v]), V = pk.vol ||= new Volume(pk);
    V.at(...p, a, b); const l = lum(a[0] + b[0], a[1] + b[1], a[2] + b[2]) / pk.level;
    assert.ok(l > 0.7 && V.keysAt(...p, 1).length, `${v} ${n}: ${l.toFixed(2)} of the mean`);
  }
});

test('the small interiors are baked', () => {
  for (const [n, looks] of Object.entries({ tent: ['siri', 'dark'], lair: ['sarasti'], pens: ['default'], shuttle: ['default'], pod: ['default'] })) {
    const s = load(`ship/${n}.bin`);
    assert.ok(s.data.dressed.props > 0, n);
    for (const v of looks) assert.ok(existsSync(asset(s.baked[v])), `${n}.${v}`);
  }
});
