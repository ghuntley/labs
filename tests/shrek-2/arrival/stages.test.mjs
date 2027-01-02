// Every mark on an arrival stage stands on ground, clear of walls, and shared marks keep their places.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stages } from '../../../games/shrek-2/acts/arrival/index.js';
import { Collide } from '../../../games/shrek-2/core/collide.js';

const AIR = /^(hover|sky|perch|air|hang|fly|nest|top)/;
const ORIG = {
  swamp: { start: [0, 20], door: [0, -7], carriage: [10, 8], mudpool: [16, -6], outhouse: [-12, -4] },
  'swamp-house': { start: [0, 4], armchair: [-1.8, -2.6], couch: [-3.5, 2], mirror: [0.5, 2] },
  city: { start: [0, 115], crossing: [0, 20], end: [0, -115], cafe: [10, -30], shop: [-10, 50] },
  'palace-front': { start: [0, 24], meet: [0, 0], king: [-0.8, -28], side: [20, 10] },
  'fiona-room': { start: [-5, 2], bed: [2.4, -1.5], mantel: [-1, 3.6], chest: [2, -4], balcony: [0, -6.8] },
  tavern: { start: [0, 6], bar1: [-2, -3], back1: [11, -1], window_out: [12, 4.2] },
};

test('shared marks stay put', () => {
  for (const [id, m] of Object.entries(ORIG)) for (const [k, [x, z]] of Object.entries(m)) { const p = stages[id].marks[k]; assert.ok(Math.hypot(p[0] - x, p[2] - z) < 0.01, `${id}.${k}`); }
});

for (const [id, s] of Object.entries(stages)) test(`${id}: marks are standable`, () => {
  for (const [vn, v] of Object.entries({ '': {}, ...(s.variants || {}) })) {
    const d = { ...s, ...v, marks: { ...s.marks, ...v.marks }, solids: [...(v.ownSolids ? [] : s.solids || []), ...(v.solids || [])] }, w = new Collide(d);
    for (const [k, m] of Object.entries(d.marks)) {
      if (AIR.test(k)) continue;
      const p = m.length === 2 ? [m[0], w.height(m[0], m[1]), m[1]] : m.slice(0, 3);
      const g = w.ground(p[0], p[1], p[2], 0.5);
      assert.ok(g && Math.abs(g.y - p[1]) < 0.35, `${id}/${vn}.${k} ground ${g?.y} vs ${p[1]}`);
      const q = [p[0], g.y, p[2]]; w.push(q, 0.25, 1.6);
      assert.ok(Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.05, `${id}/${vn}.${k} inside a solid`);
      const B = w.bounds; assert.ok(p[0] >= B[0] && p[0] <= B[3] && p[2] >= B[2] && p[2] <= B[5], `${id}.${k} out of bounds`);
    }
  }
});

test('shared stages connect', () => {
  const pairs = { swamp: ['trail', 'door'], 'swamp-house': ['outside', 'fire'], city: ['approach', 'end'], 'palace-front': ['entry', 'landing'], 'fiona-room': ['corridor_far', 'balcony'], tavern: ['road', 'back1'] };
  for (const [id, [a, b]] of Object.entries(pairs)) {
    const s = stages[id], w = new Collide(s), A = s.marks[a], B = s.marks[b];
    // Long routes are checked in legs.
    const legs = id === 'city' ? [A, s.marks.gate, s.marks.mid, s.marks.upper, B] : id === 'palace-front' ? [A, [8, 0, 40], s.marks.steps, B] : id === 'tavern' ? [A, s.marks.outside, s.marks.center, s.marks.backdoor, B] : [A, B];
    for (let i = 1; i < legs.length; i++) { const P = w.path(legs[i - 1], legs[i], 0.3), e = P.at(-1); assert.ok(Math.hypot(e[0] - legs[i][0], e[2] - legs[i][2]) < 0.1, `${id} leg ${i}`); }
  }
});
