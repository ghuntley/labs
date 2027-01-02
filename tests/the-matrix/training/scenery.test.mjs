// Generated scenery for the training sets: budgets, clearances and baked light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SETS } from '../../../games/the-matrix/core/registry.js';
import { TV_ATLAS, TV_GRID, TV_CHANNELS, tvChannel, tvFrame } from '../../../games/the-matrix/acts/training/broadcast.js';
import { makeCity, bakeLight, HEROES, AVENUE, MAP } from '../../../games/the-matrix/acts/training/city.js';
import { scatter, opening, fieldPath, laneX, laneY, uAt, SPAN, LEN, HERO_SAC, HARVESTERS } from '../../../games/the-matrix/acts/training/fields.js';
import { DRESS } from '../../../games/the-matrix/acts/training/sets/dress.js';
import { POSES, BODY, GEL, solved, podHalf, podT, perform, moveTo, scrub, poseAt, solve } from '../../../games/the-matrix/acts/training/womb.js';

test('the jump city stays in budget and clear of the towers and the avenue', () => {
  const low = makeCity({ detail: 1 }), mid = makeCity({ detail: 2 });
  assert.ok(makeCity({ detail: 0, radius: 600 }).tris < 30000);
  assert.ok(low.tris < 110000, `low ${low.tris}`); assert.ok(mid.tris < 220000, `medium ${mid.tris}`);
  for (const t of mid.towers) {
    assert.ok(t.z1 <= AVENUE[0] || t.z0 >= AVENUE[1], 'tower in the avenue');
    for (const [x0, z0, x1, z1] of HEROES) assert.ok(t.x1 < x0 - 5 || t.x0 > x1 + 5 || t.z1 < z0 - 5 || t.z0 > z1 + 5, 'tower crowds a hero roof');
    if (Math.hypot((t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2 - 10) < 120) assert.ok(t.top < -10, `neighbour at ${t.top} overtops the drop`);
  }
  for (const c of mid.chunks) { assert.ok(c.pos.every(Number.isFinite), c.id); for (const i of c.idx) assert.ok(i < c.n); }
});

test('baked city shadows fall away from the sun', () => {
  const N = 128, cell = MAP.size / N, L = bakeLight([[-20, 0, 20, 40, 100]], [[-1, 1, 0]], N);
  const at = (x, z) => L.shade[0][Math.floor((z - MAP.z0) / cell) * N + Math.floor((x - MAP.x0) / cell)];
  assert.ok(Math.abs(at(65, 20) - 55) < 15, `downwind ${at(65, 20)}`);
  assert.equal(at(-60, 20), 0); assert.equal(at(200, 20), 0);
});

test('the flight through the fields stays clear of the crop and the machinery', () => {
  const end = opening(1), start = fieldPath(0);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(end.pos[i] - start[i]) < 1e-6, 'the opening move ends on the lane');
  const near = opening(0).pos; assert.ok(Math.hypot(near[0] - HERO_SAC[0], near[2] - HERO_SAC[2]) > 1);
  for (const detail of [0, 1, 2, 3]) {
    const L = scatter(detail), off = p => Math.abs(p[0] - laneX(p[2]));
    assert.ok(L.colA.length + L.colB.length > 40 && L.bed.length > 100);
    for (const c of [...L.colA, ...L.colB]) assert.ok(off(c.p) > SPAN[0] + 2, `column ${off(c.p)} m from the lane`);
    for (const c of [...L.rack, ...L.pump]) assert.ok(off(c.p) > SPAN[0] + 6);
    for (const c of L.tender) assert.ok(off(c.p) > SPAN[0] + 1.5);
    for (const b of L.bed) if (off(b.p) < SPAN[0] + 1.5) {
      // The tallest stalk on a bed reaches 3.75 m.
      const top = b.p[1] + 3.75 * b.s[1];
      for (const dz of [-4, 0, 4]) assert.ok(laneY(uAt(b.p[2] + dz)) - SPAN[1] > top, `stalks reach the flight at z ${b.p[2]}`);
    }
  }
  for (const [u, dx, y, , s] of HARVESTERS) assert.ok(Math.abs(dx) > SPAN[0] + 8 * s || (u - 1) * LEN > 8 * s + 10, 'harvester crowds the lane');
});

test('television channels show distinct pictures that never pan off their tile', () => {
  const head = readFileSync(new URL('../../../games/the-matrix/' + TV_ATLAS, import.meta.url)).subarray(0, 12).toString('latin1');
  assert.equal(head.slice(0, 4) + head.slice(8), 'RIFFWEBP');
  assert.deepEqual([-1, 0, 2, 9, NaN].map(tvChannel), [0, 0, 2, 3, 0]);
  assert.equal(tvFrame(0, 1), null); assert.equal(tvFrame(3, 1), null);
  const tiles = new Set();
  for (const [chan, list] of Object.entries(TV_CHANNELS)) {
    for (const [tile] of list) { assert.ok(tile < TV_GRID[0] * TV_GRID[1] && !tiles.has(tile)); tiles.add(tile); }
    for (let t = 0; t < 30; t += 0.07) for (const pin of [undefined, ...list.keys()]) {
      const f = tvFrame(+chan, t, pin), half = 0.5 / f.zoom;
      if (pin !== undefined) assert.equal(f.shot, pin);
      assert.ok(Math.abs(f.x) + half <= 0.5 + 1e-9 && Math.abs(f.y) + half <= 0.5 + 1e-9);
    }
  }
  assert.notEqual(tvFrame(1, 0).tile, tvFrame(1, TV_CHANNELS[1][0][1] + 0.1).tile, 'the city channel cuts between pictures');
});

test('ship variants other acts use keep the stock light', () => {
  const live = (id, v) => Object.fromEntries(Object.entries({ ...SETS[id].env, ...SETS[id].variants[v].env }).filter(([k, x]) => x != null && k !== 'dress'));
  assert.deepEqual(live('neb-core', 'alarm'), { interior: true });
  assert.deepEqual(live('neb-core', 'wrecked'), { interior: true, wrecked: true });
  assert.deepEqual(live('neb-core', 'dark'), { interior: true, dim: 0.15 });
  assert.deepEqual(live('neb-cockpit', 'alarm'), { interior: true });
  for (const id of ['neb-core', 'neb-cockpit', 'neb-quarters', 'neb-mess', 'tr-infirmary']) assert.ok(SETS[id].env.grade?.bands, `${id} has its own grade`);
});

test('the working decks are lit cooler and darker than the bunk', () => {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), bunk = SETS['neb-quarters'].env;
  for (const id of ['neb-core', 'tr-infirmary', 'neb-mess']) {
    const e = SETS[id].env, [r, , b] = rgb(e.ambient.ground);
    assert.ok(e.key < bunk.key && e.grade.warm < bunk.grade.warm && b >= r, id);
    assert.ok(e.grade.bands.every(([rg]) => rg < 1), `${id}: no warm band`);
    assert.ok(e.grade.skin >= 0.8, `${id}: skin resists the tint`);
  }
});

test('shared dressing is limited on every set it reaches', () => {
  for (const [id, d] of Object.entries(DRESS)) {
    assert.equal(SETS[id].env.dress, d, id);
    if (d === false) continue;
    assert.ok(d.clutter === false || (d.clutter < 1 && d.keepOut?.length), `${id}: clutter is thinned and kept off staged ground`);
    assert.ok(d.decals > 0 && d.decals <= 1, id);
  }
});

test('groping for the plug is one-handed and the hand stays on it', () => {
  const S = solved('skull'), gap = (K, b, s) => Math.hypot(...K.at(b, [0.08 * s, -0.025, 0]).map((v, i) => v - K.mark('plug')[i]));
  assert.ok(gap(S, 'handR', -1) < 0.15 && gap(S, 'handL', 1) > 0.25);
  assert.ok(S.at('foreArmR')[1] > S.at('upperArmR')[1] + 0.1 && S.at('foreArmL')[1] < S.at('upperArmL')[1] - 0.1, 'elbows are not level');
  const st = perform('skull', 0), seen = [];
  for (let t = 0; t < 4; t += 0.1) { const K = solve(poseAt(st, t)); assert.ok(gap(K, 'handR', -1) < 0.18, `hand drifts off at ${t}`); seen.push(K.at('handR')); }
  assert.ok(Math.max(...seen.map(p => p[1])) - Math.min(...seen.map(p => p[1])) > 0.02, 'the hand searches');
});

test('poses in the pod stay inside its hull and blend smoothly', () => {
  for (const [name, p] of Object.entries(POSES)) {
    const S = solved(name), eye = S.mark('eye');
    assert.ok(S.local.length === BODY.length && S.local.every(q => q.every(Number.isFinite)), name);
    assert.ok(Math.abs(eye[0]) < podHalf(podT(eye[2])), `${name}: head outside the pod`);
    if (name === 'asleep') assert.ok(eye[1] < GEL, 'asleep under the gel'); else if (name !== 'claw') assert.ok(eye[1] > GEL + 0.1, `${name}: head under the gel`);
    for (const [k, b, s] of [['L', 'handL', 1], ['R', 'handR', -1]]) if (!p[k].on) {
      const w = S.at(b, [0.08 * s, -0.025, 0]);
      assert.ok(Math.hypot(...w.map((v, i) => v - p[k].at[i])) < 0.03, `${name}: ${b} misses its mark`);
    }
  }
  const st = perform('pant', 0); moveTo(st, 'skull', 1, 0.5);
  let prev = solve(poseAt(st, 1)).mark('eye');
  for (let t = 1; t <= 1.6; t += 1 / 60) {
    const e = solve(poseAt(st, t)).mark('eye');
    assert.ok(Math.hypot(...e.map((v, i) => v - prev[i])) < 0.05, 'jump in a blend'); prev = e;
  }
  const mid = solve(poseAt(scrub(perform('claw'), 'claw', 'tent', 0.5), 0)).mark('eye')[1];
  assert.ok(mid > solved('claw').mark('eye')[1] && mid < solved('tent').mark('eye')[1]);
});
