import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import look from '../../../games/big-lebowski/js/ext/look.js';
import standin from '../../../games/big-lebowski/js/ext/standin.js';
import { SURF } from '../../../games/big-lebowski/js/gfx/surfaces.js';

const A = new URL('../../../games/big-lebowski/assets/', import.meta.url);
const head = n => { const b = zlib.gunzipSync(fs.readFileSync(new URL(`props/${n}.bin`, A))); return JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()); };
const L = head('look'), S = head('standin');
const box = e => ({ lo: e.lo, size: e.sc.map(s => s * 65535) });

test('every stand-in prop and vehicle is replaced', () => {
  for (const n of standin.props) assert.ok(look.props.includes(n) && L.props[n], n);
  for (const n of standin.cars) assert.ok(look.cars.includes(n) && L.cars[n], n);
});

test('replacements keep roughly the size and origin of the stand-ins', () => {
  for (const n of standin.props) {
    if (n === 'shades') continue; // the stand-in had no temples; worn props are fitted by their bounds
    const a = box(S.props[n]), b = box(L.props[n]), big = Math.max(...a.size);
    assert.ok(Math.abs(Math.max(...b.size) - big) < big * 0.6, `${n} size ${b.size} vs ${a.size}`);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(a.lo[i] + a.size[i] / 2 - b.lo[i] - b.size[i] / 2) < big * 0.35 + 0.02, `${n} centre`);
  }
});

test('vehicles have four wheels, four seats and a wheel model', () => {
  for (const n in L.cars) {
    const c = L.cars[n];
    assert.equal(c.w.length, 4); assert.equal(c.seats.length, 4); assert.ok(L.props[c.wheel], n);
    assert.ok(c.w[0][2] > c.w[2][2] && c.seats[0][0] > 0, `${n} faces +Z with the driver on the left`);
    assert.deepEqual(look.seats[n], c.seats);
  }
});

test('every surface used exists', () => {
  for (const n in L.props) for (const g of L.props[n].g) assert.ok(SURF[g.m], `${n}: ${g.m}`);
  for (const k in look.surf) assert.ok(fs.existsSync(new URL(`tex/${look.surf[k].tex}.webp`, A)), k);
});
