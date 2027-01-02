// Cinematography, light and image processing.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../games/neuromancer/js/gfx/three.js';
import { Sight } from '../../games/neuromancer/js/gfx/world/sight.js';
import { Director, findPlace, sizeFor, facing, swivel, SIZES } from '../../games/neuromancer/js/gfx/director.js';
import { T } from '../../games/neuromancer/core/tuning.js';

const box = (x, y, z, w, h, d, kind = 'opaque') => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z); g.computeBoundingBox(); const m = new THREE.Mesh(g); m.userData.kind = kind; return m; };
const clear = { sight: () => 1 };

test('lines of sight stop at solid geometry', () => {
  const wall = box(0, 1.5, 2, 6, 3, 0.2), s = new Sight([wall, box(0, 1.5, 1, 6, 3, 0.1, 'glass'), box(30, 1, 30, 1, 2, 1)]);
  const t = s.cast(0, 1.5, 0, 0, 1.5, 4);
  assert.ok(Math.abs(t * 4 - 1.9) < 0.01, String(t));
  assert.equal(s.cast(0, 1.5, 0, 0, 1.5, 1.5), 1);
  assert.equal(s.cast(0, 1.5, 0, 8, 1.5, -5), 1);
  assert.ok(s.cast(-5, 1, -3, 5, 2, 7) < 1);
  wall.visible = false; assert.equal(s.cast(0, 1.5, 0, 0, 1.5, 4), 1);
});

test('the camera finds a clear three-quarter view of a speaker', () => {
  const B = { x: 0, y: 1.6, z: 0, face: 0 }, A = { x: 0, y: 1.6, z: 2 };
  const P = findPlace(B, A, clear);
  assert.ok(P.off > 0.2 && P.off < 0.8 && !P.hit);
  // a pillar on the preferred side sends it to the other
  const s = new Sight([box(0.9, 1.5, 1.8, 1.2, 3, 1.2)]);
  const Q = findPlace(B, A, { sight: (...a) => s.cast(...a) });
  assert.equal(Q.side, -1);
  assert.equal(s.cast(Q.x, Q.y, Q.z, 0, 1.6, 0.3), 1);
});

test('strong feeling is framed closer', () => {
  const line = { text: 'I never asked for this.' };
  assert.ok(['close', 'tight'].includes(sizeFor(line, { mood: 'sad', k: 1.1 }, 3)));
  assert.equal(sizeFor(line, { mood: 'sad', k: 1.1 }, 3, true), 'medium');
  assert.ok(SIZES.tight < SIZES.close && SIZES.close < SIZES.medium && SIZES.medium < SIZES.wide);
});

test('a shot holds, pushes in slowly and keeps both speakers on one side of the line', () => {
  const D = new Director(), a = { x: 0, y: 1.6, z: 0, face: 0, pose: '' }, b = { x: 0, y: 1.6, z: 2.5, face: Math.PI, pose: '' };
  const c = { key: 'a', pair: 'p', B: a, A: b, line: { text: 'one' }, env: clear, aspect: 1.78, ceil: 9, motion: 1, keepAxis: true };
  const f0 = D.frame(c, 0); assert.ok(f0.cut);
  let f = f0; for (let i = 0; i < 600; i++) { f = D.frame(c, 1 / 60); assert.ok(!f.cut); }
  assert.ok(Math.abs(f.d / f0.d - (1 - T.talkPush)) < 0.01);
  const r = D.frame({ ...c, key: 'b', B: b, A: a, onMe: true, line: { text: 'two' } }, 0);
  assert.ok(r.cut && Math.sign(r.pos[0]) === Math.sign(f0.pos[0]));
  // with camera motion off the frame stands still
  const still = { ...c, motion: 0, key: 'c' }, s0 = D.frame(still, 0); let s1; for (let i = 0; i < 120; i++) s1 = D.frame(still, 1 / 60);
  assert.deepEqual(s0.pos, s1.pos);
});

test('seated speakers turn partway toward someone beside them', () => {
  assert.equal(swivel(0, 0, 0, { x: 0, z: 2 }), 0);
  assert.equal(swivel(0, 0, 0, { x: 2, z: -1 }), T.seatSwivelRad);
  const f = facing(0, 0, 0, { x: 2, z: 0 }, true); assert.ok(f > 1.2 && f <= Math.PI / 2);
});
