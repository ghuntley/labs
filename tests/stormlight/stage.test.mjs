import test from 'node:test';
import assert from 'node:assert/strict';
import { chapters } from './load.mjs';
import { MOODS, moodCode, isThought, expression, guessMood, lips, mime, envelope, ENV_RATE } from '../../games/stormlight/core/mood.js';
import { present, isSelf, places, hitBox, chooseAngle } from '../../games/stormlight/core/stage.js';
import { makeLayout, free, ENV_IDS } from '../../games/stormlight/core/layout.js';
import { T } from '../../games/stormlight/core/tuning.js';

test('moods survive packing and scale with intensity', () => {
  for (const [name] of MOODS) for (const k of [1, 2, 3]) for (const th of [false, true]) {
    const c = moodCode(name, k, th); assert.equal(isThought(c), th); assert.ok(c > 0 && c < 256);
    assert.deepEqual(expression(c), expression(moodCode(name, k)));
    for (const v of Object.values(expression(c))) assert.ok(v > 0 && v <= 1);
  }
  assert.ok(expression(moodCode('anger', 3)).frown > expression(moodCode('anger', 1)).frown);
  assert.deepEqual(expression(moodCode('calm')), {}); assert.deepEqual(expression(0), {}); assert.deepEqual(expression(124), {});
  assert.ok(expression(guessMood('Where is Jasnah?')).raise > 0); assert.equal(guessMood('The door is open.'), 0);
});

test('lips follow the loudness of a clip, however quiet it is', () => {
  const sr = 24000, make = g => Float32Array.from({ length: sr }, (_, i) => (i > sr / 2 ? Math.sin(i / 8) * g : 0));
  for (const g of [0.05, 0.5]) {
    const { lv, tn } = envelope(make(g), sr); assert.equal(lv.length, ENV_RATE);
    assert.equal(lv[5], 0); assert.ok(lv[40] > 0.9); assert.ok(tn[40] >= 0 && tn[40] <= 1);
  }
  assert.deepEqual(lips(0, 0.5), [0, 0, 0]);
  for (let i = 0; i < 200; i++) { const m = mime(i * 0.037); assert.ok(m >= 0 && m <= 1); for (const v of lips(m, (i % 10) / 10, T.lipGain)) assert.ok(v >= 0 && v <= 1); }
});

test('only people who are there step on stage', () => {
  assert.ok(present('Adolin', 'Kaladin', { look: 'officer', note: 'Heir to the Kholin princedom' }));
  assert.ok(!present('Kaladin', 'Kaladin', { look: 'officer' })); assert.ok(!present('Nobody', 'Kaladin', undefined));
  assert.ok(isSelf('Veil', 'Shallan') && !isSelf('Veil', 'Adolin')); assert.ok(!present('Veil', 'Shallan', { look: 'rogue' }));
  assert.ok(!present('Balat', 'Shallan', { look: 'noble_m', note: "Shallan's brother, writing by spanreed" }));
  assert.ok(!present('The Sibling', 'Navani', { look: 'wisp' }));
  let n = 0, all = 0; for (const c of Object.values(chapters)) for (const k of c.cast || []) { all++; if (present(k.name, c.pov, k)) n++; }
  assert.ok(n / all > 0.8, `${n} of ${all}`);
});

test('guests stand on free ground around the hero', () => {
  for (const env of ENV_IDS) {
    const L = makeLayout(env, 1), p = { ...L.start, yaw: Math.PI }, taken = [{ x: p.x, z: p.z - 2.4 }], at = places(L, p, 3, taken);
    assert.equal(at.length, 3);
    for (const [i, a] of at.entries()) {
      assert.ok(free(L, a.x, a.z, 0.5), env); const d = Math.hypot(a.x - p.x, a.z - p.z); assert.ok(d > 1.5 && d < 4);
      for (const b of [...taken, ...at.slice(0, i)]) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.4);
    }
  }
});

test('the camera stops at walls and looks for a clear angle', () => {
  const o = { x: 0, y: 1.5, z: 0 }, b = { x: 0, z: 5, hx: 2, hz: 0.5, top: 3 };
  assert.equal(hitBox(o, { x: 0, y: 0, z: 1 }, b, 10), 4.5); assert.equal(hitBox(o, { x: 0, y: 0, z: -1 }, b, 10), 10);
  assert.equal(hitBox({ x: 0, y: 4, z: 0 }, { x: 0, y: 0, z: 1 }, b, 10), 10);
  assert.ok(Math.abs(hitBox(o, { x: 0, y: 0, z: 1 }, { ...b, ry: Math.PI / 2 }, 10) - 3) < 1e-9);
  assert.equal(hitBox({ x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: 1 }, b, 10), 10);
  assert.equal(chooseAngle(0, 1, 0.6, 2, () => 2).a, 0.6);
  const s = chooseAngle(0, 1, 0.6, 2, a => (a > 0 ? 0.8 : 2)); assert.ok(s.a < 0 && s.r === 2);
});
