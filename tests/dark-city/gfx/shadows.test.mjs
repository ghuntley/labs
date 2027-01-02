import test from 'node:test';
import assert from 'node:assert/strict';
import { throwsBodies, chooseBodyLamps, fitBodyView, packer } from '../../../games/dark-city/js/gfx/bodies.js';
import { TIERS } from '../../../games/dark-city/js/gfx/tuning.js';

const lamp = (p, I = 10, o = {}) => ({ p, c: [I, I, I], at: q => 1 / ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2 + 0.16), ...o });
const body = (x, z = 0) => ({ p: [x, 1, z], r: 1.1, w: 1 });

test('every tier fits its shadow atlas', () => {
  for (const t of TIERS) for (const c of [t.atlas, t.atlasHandheld]) {
    if (!c) continue;
    const place = packer(c.w, c.h), got = [];
    const take = px => { const a = place(px); assert.ok(a, `${px} fits in ${c.w}x${c.h}`); got.push([...a, px]); };
    if (c.face) take(c.face);
    for (const [k, f] of [['big', 1], ['small', 1], ['body', 1], ['omni', 6], ['omni2', 6]]) if (c[k]) for (let i = 0; i < c[k][0] * f; i++) take(c[k][1]);
    for (let i = 0; i < got.length; i++) for (let j = i + 1; j < got.length; j++) {
      const [x, y, s] = got[i], [u, v, r] = got[j];
      assert.ok(x + s <= u || u + r <= x || y + s <= v || v + r <= y);
    }
  }
});

test('fills and flashes throw no shadows of people', () => {
  assert.ok(throwsBodies({ range: 8 }));
  assert.ok(!throwsBodies({ range: 8, flash: {} }) && !throwsBodies({ range: 8, fill: true }) && !throwsBodies({ range: 8, haze: 0, bounce: false }));
  assert.ok(!throwsBodies({ range: 8, bodyShadow: false }) && throwsBodies({ range: 1, bodyShadow: true }));
});

test('the lamps that light people most throw their shadows', () => {
  const a = lamp([2, 3, 0], 20), b = lamp([-2, 3, 0], 10), far = lamp([30, 3, 0], 5);
  const r = chooseBodyLamps([far, b, a], [body(0)], 3);
  assert.deepEqual(r.map(x => x.lamp), [a, b]);
  assert.equal(chooseBodyLamps([a, b], [body(0)], 1).length, 1);
  // a lamp with a full shadow map takes its turn and needs no second view
  assert.deepEqual(chooseBodyLamps([{ ...a, full: true }, b], [body(0)], 3).map(x => x.lamp), [b]);
  const two = chooseBodyLamps([lamp([0, 6, 0])], [body(-0.5), body(0.5)], 2);
  assert.equal(two[0].bodies.length, 2);
  assert.ok(Math.abs(two[0].centre[0]) < 1e-6 && Math.abs(two[0].r - 1.6) < 1e-6);
});

test('a view holds the whole body', () => {
  const { tan, near } = fitBodyView(5, 1.1);
  assert.ok(near < 3.9 && tan * 5 > 1.1);
  assert.ok(fitBodyView(0.5, 1.1).tan <= 1.8);
});
