import test from 'node:test';
import assert from 'node:assert/strict';
import { W, H, N, M, AN, RX, RXI, idx } from '../../games/bending-sim/js/sim.js';
import { SURGE, FROST, RAISE, CLEAVE, BLAZE, SMELT, GALE, VORTEX, affinity, costMul, beginStroke, holdStroke } from '../../games/bending-sim/js/bend.js';
import { MAPS, SKIRMISH, buildMap } from '../../games/bending-sim/js/maps.js';
import { R, B, TECH } from '../../games/bending-sim/js/tuning.js';
import { Rng, dsin, dcos } from '../../games/bending-sim/js/util.js';
import { lab, each, box, sum, count, run, total, bend, pond } from './lab.mjs';

const C = idx(64, 40), MID = [54, 30, 74, 50];
const finite = s => { for (const k of ['h', 'w', 'ice', 'lava', 't', 'moist', 'veg', 'fire', 'snow', 'wu', 'wv', 'steam', 'cloud']) for (const v of s[k]) if (!Number.isFinite(v)) assert.fail(`${k} is not finite`); };

test('helpers are deterministic and close to the real thing', () => {
  const a = new Rng(5), b = new Rng(5);
  for (let i = 0; i < 20; i++) assert.equal(a.next(), b.next());
  for (let x = -10; x < 10; x += 0.37) { assert.ok(Math.abs(dsin(x) - Math.sin(x)) < 0.01); assert.ok(Math.abs(dcos(x) - Math.cos(x)) < 0.01); }
});

test('water runs downhill, keeps its volume and settles level', () => {
  const s = lab({ mat: M.ROCK, shape: s => { each(s, (i, x) => { s.h[i] = 4 + x * 0.05; }); box(90, 30, 100, 50, i => { s.w[i] = 3; }); } });
  const v0 = sum(s.w);
  for (let i = 0; i < 400; i++) s.stepWater(0.025);
  assert.ok(Math.abs(sum(s.w) - v0) < v0 * 0.001);
  assert.ok(sum(s.w, [0, 0, 40, H]) > v0 * 0.3);
  assert.ok(count(i => s.w[i] < 0) === 0);
});

test('frost freezes water into solid ground and blaze thaws it', () => {
  const s = lab({ shape: pond(50, 30, 80, 50) });
  bend(s, FROST, [[64, 40]], 1.5);
  assert.ok(s.ice[C] > 0.8 && total(s, 'ice') > 1);
  assert.ok(s.floor(C) > s.h[C] + 0.8);
  const ice = s.ice[C];
  bend(s, BLAZE, [[64, 40]], 1.5);
  assert.ok(s.ice[C] < ice * 0.5 && total(s, 'thaw') > 0.5);
});

test('fire on water makes steam, which gathers into cloud and falls as rain', () => {
  const s = lab({ shape: pond(40, 20, 90, 60) });
  bend(s, SMELT, [[55, 40], [70, 40]], 3);
  assert.ok(total(s, 'steam') > 0.5);
  run(s, 4);
  assert.ok(total(s, 'rain') > 0.3, `rain ${total(s, 'rain')}`);
});

test('cloud over frozen ground snows, and towering cloud throws lightning', () => {
  const cold = lab({ ambient: -8 });
  cold.cloud.fill(1.5); run(cold, 2);
  assert.ok(total(cold, 'snow') > 0.4 && sum(cold.snow) > 1 && total(cold, 'rain') === 0);
  const storm = lab({ mat: M.SAND });
  storm.cloud.fill(5); run(storm, 6, () => storm.cloud.fill(5));
  assert.ok(total(storm, 'lightning') >= 1);
  assert.ok(count(i => storm.mat[i] === M.GLASS) > 0, 'lightning fuses sand');
});

test('soaked soil becomes mud, and mud bakes into clay', () => {
  const s = lab();
  bend(s, SURGE, [[60, 40], [68, 40], [60, 40]], 3);
  run(s, 1);
  assert.ok(total(s, 'mud') > 5 && count(i => s.isMud(i), MID) > 10);
  bend(s, BLAZE, [[64, 40]], 2);
  bend(s, SMELT, [[60, 38], [68, 42]], 0.6);
  assert.ok(count(i => s.mat[i] === M.BRICK, MID) > 3 && total(s, 'clay') > 0);
});

test('sodden slopes give way in a mudslide; undercut earth slumps', () => {
  const slope = s => each(s, (i, x) => { s.h[i] = 2 + Math.max(0, Math.min(20, (x - 50) * 1.4)); });
  const s = lab({ shape: slope });
  box(52, 30, 62, 50, i => { s.moist[i] = 1; s.own[i] = 0; });
  run(s, 3);
  assert.ok(total(s, 'mudslide') > 1.5);
  assert.ok(sum(s.h, [44, 30, 52, 50]) > 8 * 20 * 2 + 1, 'mud piles up below');
  const d = lab();
  box(60, 36, 68, 44, i => { d.h[i] += 6; });
  run(d, 3);
  assert.ok(total(d, 'landslide') > 2.5 && d.h[idx(60, 40)] < 11);
});

test('wildfire spreads with the wind, leaves ash, and rain on ash brings growth back', () => {
  const s = lab({ veg: 0.8, moist: 0.05, wind: [4, 0] });
  bend(s, BLAZE, [[50, 40]], 0.6);
  run(s, 14);
  const burnt = i => s.veg[i] < 0.5;
  assert.ok(count(burnt, [52, 0, W, H]) > count(burnt, [0, 0, 48, H]) * 1.5, 'runs downwind');
  assert.ok(count(i => s.mat[i] === M.ASH) > 20 && total(s, 'wildfire') > 20);
  s.fire.fill(0); s.t.fill(18);
  const ash = count(i => s.mat[i] === M.ASH);
  run(s, 8, () => s.cloud.fill(1.5));
  assert.ok(total(s, 'bloom') > 3 && count(i => s.mat[i] === M.ASH) < ash);
});

test('a cleared break stops a fire and water puts one out', () => {
  const s = lab({ veg: 0.8, moist: 0.05, wind: [3, 0], shape: s => box(60, 0, 72, H, i => { s.veg[i] = 0; s.mat[i] = M.ROCK; }) });
  bend(s, BLAZE, [[54, 40]], 0.6);
  run(s, 12);
  assert.ok(s.stats.burning > 20);
  assert.equal(count(i => s.veg[i] < 0.7, [72, 0, W, H]), 0);
  const w = lab({ veg: 0.8 });
  box(...MID, i => { w.fire[i] = 1; w.w[i] = 0.5; });
  run(w, 0.3);
  assert.equal(count(i => w.fire[i] > 0, [58, 34, 70, 46]), 0);
  assert.ok(total(w, 'steam') > 0);
});

test('smelt melts stone to lava that flows downhill and sets as basalt for good', () => {
  const s = lab({ mat: M.ROCK, shape: s => each(s, (i, x) => { s.h[i] = 3 + x * 0.12; }) });
  bend(s, SMELT, [[70, 40]], 2.5);
  assert.ok(total(s, 'lava') > 1.5 && sum(s.lava) > 2);
  run(s, 4);
  assert.ok(sum(s.lava, [0, 0, 68, H]) > sum(s.lava, [73, 0, W, H]), 'flows downhill');
  run(s, 40);
  assert.equal(sum(s.lava), 0);
  assert.ok(count(i => s.mat[i] === M.BASALT) > 5 && total(s, 'basalt') > 0);
});

test('water quenches lava into obsidian; frost crusts it to basalt', () => {
  const pool = s => box(56, 32, 72, 48, i => { s.h[i] -= 1; s.lava[i] = 1; s.t[i] = R.lavaDeg; });
  const s = lab({ mat: M.ROCK, shape: pool });
  box(56, 32, 72, 48, i => { s.w[i] = 1; });
  run(s, 3);
  assert.ok(count(i => s.mat[i] === M.OBSIDIAN) > 100 && total(s, 'obsidian') > 10 && total(s, 'steam') > 5);
  assert.ok(s.h[C] > 5.5, 'quenched lava becomes ground');
  const f = lab({ mat: M.ROCK, shape: pool });
  bend(f, FROST, [[64, 40]], 1.5);
  assert.equal(f.mat[C], M.BASALT);
});

test('sand fuses to glass and thermal shock shatters stone', () => {
  const s = lab({ mat: M.SAND });
  bend(s, SMELT, [[56, 40], [72, 40]], 0.8);
  assert.ok(count(i => s.mat[i] === M.GLASS) > 10);
  const r = lab({ mat: M.ROCK });
  bend(r, FROST, [[64, 40]], 1);
  bend(r, BLAZE, [[64, 40]], 0.3);
  assert.ok(total(r, 'shatter') > 0.5 && r.h[C] < 6);
});

test('racing water erodes its bed', () => {
  const s = lab({ mat: M.SAND, shape: s => each(s, (i, x) => { s.h[i] = 2 + x * 0.15; }) });
  run(s, 8, () => box(100, 34, 106, 46, i => { s.w[i] = 2; s.own[i] = 0; }));
  assert.ok(total(s, 'erosion') > 0.5, `erosion ${total(s, 'erosion')}`);
  assert.ok(count(i => s.h[i] < s.base[i] - 0.05) > 10);
});

test('raise builds a bounded wall and cleave cuts a trench, even on a quick flick', () => {
  const s = lab();
  bend(s, RAISE, [[60, 30], [60, 50]], 1.5);
  assert.ok(s.h[idx(60, 40)] > 8 && s.mat[idx(60, 40)] === M.ROCK);
  for (let i = 0; i < 6; i++) bend(s, RAISE, [[60, 40]], 2);
  assert.ok(s.h[idx(60, 40)] <= 6 + B.raiseMax * 1.6 + 0.01);
  const c = lab();
  bend(c, CLEAVE, [[40, 40], [80, 40]], 0.5);
  assert.ok(c.h[idx(60, 40)] < 5, 'a flick still cuts');
  for (let i = 0; i < 8; i++) bend(c, CLEAVE, [[60, 40]], 2);
  assert.ok(c.h[idx(60, 40)] >= Math.max(R.minH, 6 - 9) - 0.01);
});

test('cleaving out of a high lake breaches its rim', () => {
  const s = lab({ mat: M.ROCK, shape: s => { each(s, (i, x) => { s.h[i] = x < 60 ? 12 : 4; }); box(30, 30, 54, 50, i => { s.h[i] = 8; s.w[i] = 3.5; }); } });
  run(s, 2);
  assert.equal(sum(s.w, [62, 0, W, H]), 0);
  bend(s, CLEAVE, [[50, 40], [70, 40]], 2.5);
  run(s, 6);
  assert.ok(sum(s.w, [62, 0, W, H]) > 100);
});

test('surge drawn from a lake carries far more water than surge conjured on land', () => {
  const dry = lab({ mat: M.ROCK }), wet = lab({ mat: M.ROCK, shape: pond(30, 25, 55, 55, 3) });
  bend(dry, SURGE, [[52, 40], [72, 40]], 1.5);
  const st = bend(wet, SURGE, [[52, 40], [72, 40]], 1.5);
  assert.ok(st.src);
  assert.ok(sum(wet.w, [58, 0, W, H]) > sum(dry.w, [58, 0, W, H]) * 2);
});

test('gale drives wind along the stroke and carries smoke with it', () => {
  const s = lab();
  const a = s.ai(C); s.smoke[a] = 4; s.smoke[a + 1] = 4;
  bend(s, GALE, [[54, 40], [66, 40]], 1);
  assert.ok(s.wu[s.ai(idx(70, 40))] > 8);
  run(s, 1);
  let east = 0, west = 0;
  for (let i = 0; i < AN; i++) if (i % 32 > 17) east += s.smoke[i]; else if (i % 32 < 15) west += s.smoke[i];
  assert.ok(east > west * 3);
});

test('a vortex takes on whatever it swallows', () => {
  const cases = [
    ['firewhirl', 1, lab({ veg: 1, shape: s => box(50, 26, 78, 54, i => { s.fire[i] = 1; }) })],
    ['waterspout', 2, lab({ shape: pond(44, 20, 84, 60, 3) })],
    ['dustdevil', 3, lab({ mat: M.SAND })],
    ['steamdevil', 4, lab()],
    ['blizzard', 5, lab({ ambient: -8, shape: s => s.snow.fill(1) })],
  ];
  for (const [name, kind, s] of cases) {
    const v = s.addVortex(64, 40, 0);
    run(s, 2, () => { v.held = 1; if (kind === 4) s.steam.fill(8); });
    assert.equal(v.kind, kind, name);
    assert.ok(total(s, name) > 0, name);
  }
  // fire and water together make scalding steam
  const s = lab({ veg: 1, shape: s => { pond(64, 20, 90, 60, 3)(s); box(40, 20, 64, 60, i => { s.fire[i] = 1; }); } });
  const v = s.addVortex(64, 40, 0);
  run(s, 3, () => { v.held = 1; });
  assert.ok(total(s, 'steamdevil') > 0);
});

test('a waterspout carries its water inland', () => {
  const s = lab({ mat: M.ROCK, shape: pond(30, 25, 55, 55, 3) });
  bend(s, VORTEX, [[45, 40], [45, 40], [75, 40]], 4);
  run(s, 4);
  assert.ok(sum(s.w, [62, 0, W, H]) > 5);
  assert.equal(s.vortices.length, 0);
});

test('hurled bodies land and leave their mark', () => {
  const s = lab();
  s.throwRock(40, 40, 60, 40, 1, 0, 0); s.throwRock(40, 20, 60, 20, 1, 0, 1); s.throwRock(40, 60, 60, 60, 1, 0, 2);
  run(s, 2);
  assert.equal(s.rocks.length, 0); assert.equal(s.impacts.length, 3);
  assert.ok(s.h[idx(60, 40)] > 6.1 && s.lava[idx(60, 20)] > 0 && s.ice[idx(60, 60)] > 0);
});

test('bending an element where it lives is cheaper', () => {
  const s = lab({ shape: pond(20, 20, 40, 40) });
  assert.equal(costMul(affinity(s, SURGE, 30, 30)), 0.5);
  assert.equal(costMul(affinity(s, SURGE, 90, 40)), 1);
  assert.equal(costMul(affinity(s, RAISE, 30, 30)), 0.5);
});

test('every valley is sound, repeatable and quiet when left alone', () => {
  for (const def of [...MAPS, SKIRMISH]) {
    const s = buildMap(def, 1);
    finite(s);
    assert.equal(buildMap(def, 1).checksum(), s.checksum(), def.id);
    const w0 = sum(s.w);
    run(s, 2);
    const seen = [];
    for (let i = 0; i < 160; i++) { s.step(); for (const e of s.events) seen.push(RX[e.r]); s.events.length = 0; }
    assert.deepEqual(seen, [], def.id);
    assert.ok(Math.abs(sum(s.w) - w0) <= w0 * 0.1 + 1, `${def.id} keeps its water`);
    assert.equal(count(i => s.w[i] > 0.3 && !s.rest[i]), 0, `${def.id} holds its banks`);
    for (const g of def.guide) { assert.ok(TECH[g.tech]); for (const [x, y] of g.path) assert.ok(x > 0 && y > 0 && x < W && y < H); }
  }
});

test('any storm of bending leaves the valley finite and in bounds', () => {
  const s = buildMap(MAPS[5], 2), r = new Rng(11);
  for (let n = 0; n < 40; n++) {
    let x = r.range(0, W), y = r.range(0, H);
    const st = beginStroke(s, n % 8, Math.min(W - 3, Math.max(2, x)), Math.min(H - 3, Math.max(2, y)), n % 4, n % 3 ? 1 : B.ascendPower);
    for (let i = 0; i < 20; i++) { x += r.range(-4, 4); y += r.range(-4, 4); holdStroke(s, st, x, y, 0.05); s.step(); s.events.length = 0; s.impacts.length = 0; }
  }
  finite(s);
  for (let i = 0; i < N; i++) assert.ok(s.h[i] > 0 && s.h[i] < R.maxH + 12 && s.w[i] >= 0 && s.lava[i] >= 0 && s.ice[i] >= 0);
  assert.ok(RX.filter(k => s.totals[RXI[k]] > 0).length >= 8);
});
