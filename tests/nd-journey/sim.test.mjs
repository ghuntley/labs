import test from 'node:test';
import assert from 'node:assert/strict';
import { T, DRIFT, driftGain } from '../../games/nd-journey/js/tuning.js';
import { AXES, body, contains, sliceScale, dist, Space, fits, passage } from '../../games/nd-journey/js/space.js';
import { generate } from '../../games/nd-journey/js/level.js';
import { route, legs, outlook } from '../../games/nd-journey/js/nav.js';
import { Run, rate, hazardHits, hazardSlice } from '../../games/nd-journey/js/sim.js';
import { Bot } from '../../games/nd-journey/js/bot.js';
import { LEGS, buildLeg, buildWild, parlour } from '../../games/nd-journey/js/campaign.js';
import { GLYPHS } from '../../games/nd-journey/js/glyphs.js';

const S = T.stopU, dt = T.stepSec;
const run = (r, sec, fn) => { for (let i = 0; i < Math.round(sec / dt); i++) { fn?.(i); r.step(dt); } };
const types = r => r.events.map(e => e.type);

// A tiny 5D sandbox: room, a two-stop shaft along W, a far room, and a side room along V.
const sandbox = (extra = () => {}) => generate({ n: 5, seed: 1, name: 'box', lax: true, build(B) {
  const o = [0, 0, 0];
  B.ground([0, 0, 6, 4], o);
  B.ground([4, 1, 2, 2], o, { 0: [0, 2] }, { role: 'shaft', axis: 2 });
  B.ground([4, 0, 6, 4], [2, 0, 0]);
  B.start = B.point(1, 1, o); B.goal = B.point(8, 2, [2, 0, 0]);
  extra(B);
} });
const box = sandbox();
const fresh = (L = box, o = {}) => { const r = new Run(L, o); const me = r.add(o.me ?? {}); return { r, me }; };
const put = (me, p) => { me.p = p.slice(); me.prev = p.slice(); me.track(); };
const rip = (r, me, hold) => { me.input.rip = true; run(r, hold); me.input.rip = false; run(r, 0.05); return r.events.findLast(e => e.type === 'exhale'); };

test('every supported axis has its own letter, colour and silhouette', () => {
  assert.ok(AXES.length >= T.maxDims);
  assert.equal(new Set(AXES.map(a => a.id)).size, AXES.length);
  for (const k of ['color', 'glyph']) assert.equal(new Set(AXES.slice(2).map(a => a[k])).size, AXES.length - 2);
  for (const a of AXES) assert.ok(GLYPHS[a.glyph], a.glyph);
});

test('bodies are solids in R^n whose cross-section shrinks with hidden distance', () => {
  const b = body(6, 0, 0, 10, 10, [0, 0, 0, 0, 0, 0], [0, 0, 4, 0, 0, 0]);
  assert.equal(sliceScale(b, [5, 5, 2, 0, 0, 0]), 1);
  assert.ok(contains(b, [5, 5, 2, 0, 0, 0]));
  for (let k = 2; k < 6; k++) {
    const p = [5, 5, k === 2 ? 4 : 0, 0, 0, 0]; p[k] += T.taperU / 2;
    const f = sliceScale(b, p);
    assert.ok(Math.abs(f - Math.sqrt(0.75)) < 1e-9, 'same falloff on axis ' + k);
    assert.ok(contains(b, p)); assert.ok(!contains(b, [0.2, 5, ...p.slice(2)]));
    p[k] += T.taperU; assert.equal(sliceScale(b, p), 0);
  }
  // offsets on two axes combine
  assert.ok(sliceScale(b, [5, 5, 0, 1, 1, 0]) < sliceScale(b, [5, 5, 0, 1, 0, 0]));
  assert.ok(T.taperU < S, 'neighbouring stops never bleed into a resting slice');
  assert.equal(dist([0, 0, 0, 0, 0], [1, 2, 2, 4, 0]), 5);
});

test('travel between slices needs continuous firm ground', () => {
  const mk = (lo, hi) => body(4, 0, 0, 8, 8, [0, 0, lo, 0], [0, 0, hi, 0]);
  const apart = new Space(4, [mk(0, 0), mk(S, S)]), joined = new Space(4, [mk(0, 0), mk(S, S), mk(0, S)]);
  assert.equal(passage(apart, [4, 4, 0, 0], 2, S), false);
  assert.equal(passage(joined, [4, 4, 0, 0], 2, S), true);
  assert.ok(fits(joined.slice([4, 4, 0, 0]), 4, 4)); assert.ok(!fits(joined.slice([4, 4, 0, 0]), 0.1, 4));
});

test('the journey climbs one dimension per leg and every axis is indispensable', () => {
  LEGS.forEach((l, i) => {
    assert.equal(l.n, 4 + i);
    if (i) assert.equal(l.from, LEGS[i - 1].to, 'each leg starts where the last ended');
    const L = buildLeg(i), nav = L.nav, s = nav.nearest(L.start);
    assert.equal(L.start.length, l.n);
    for (let k = 2; k < l.n; k++) assert.equal(nav.flow([nav.goal], a => a === k).dist[s], Infinity, `${l.name}: axis ${k} can be skipped`);
    assert.equal(L.donuts.length, 3);
    for (const d of L.donuts) assert.ok(nav.field.dist[nav.nearest(d)] < Infinity);
  });
  assert.equal(LEGS.at(-1).to, LEGS[0].from);
  assert.ok(parlour().path.length > 1);
});

test('generation is deterministic and holds up from 4 to 16 dimensions', () => {
  const a = buildWild(7, 99), b = buildWild(7, 99), c = buildWild(7, 100);
  assert.deepEqual(a.pts, b.pts); assert.deepEqual(a.hazards, b.hazards); assert.notDeepEqual(a.pts, c.pts);
  for (let n = 4; n <= T.maxDims; n++) for (let s = 0; s < 3; s++) {
    const L = buildWild(n, 1000 + s * 31 + n);
    assert.ok(!L.spec.fallback, `${n}D fell back`);
    for (let k = 2; k < n; k++) assert.ok(L.used[k] > 0);
    for (const v of [...L.space.lo, ...L.space.hi]) assert.ok(Math.abs(v) < 390);
  }
});

test('an autopilot walks every leg of the journey through the real controls', () => {
  for (let i = 0; i < LEGS.length; i++) {
    const { r, me } = fresh(buildLeg(i)), bot = new Bot(r, me, { perfect: true, delay: 0 });
    while (!me.done && r.t < 120) { bot.update(dt); r.step(dt); r.events.length = 0; }
    assert.ok(me.done, LEGS[i].name); assert.ok(me.time < r.level.par, 'par is beatable'); assert.ok(me.stats.rips > 0);
    assert.ok(rate(me).stars >= 2);
  }
});

test('walking: quick start, quicker stop, and no walking off the edge', () => {
  const { r, me } = fresh();
  me.input.x = 1; run(r, T.accelSec + 0.02); assert.ok(Math.abs(me.vx - T.walkU) < 1e-6);
  me.input.x = 0; run(r, T.stopSec + 0.02); assert.equal(me.vx, 0);
  assert.ok(T.stopSec <= T.accelSec);
  me.input.x = -1; me.input.y = 0.3; run(r, 4);
  assert.ok(fits(r.space.slice(me.p), me.p[0], me.p[1])); assert.ok(me.p[0] < 1);
});

test('rips: tap, full, clean and the coughing fit', () => {
  let { r, me } = fresh();
  me.input.rip = true; r.step(dt); me.input.rip = false; run(r, 0.3);
  assert.equal(r.events.find(e => e.type === 'exhale').grade, 'puff'); assert.ok(me.lift > T.liftPuffSec - 0.5);
  for (const [hold, grade] of [[T.ripCleanFromSec - 0.05, 'puff'], [T.ripCleanFromSec + 0.04, 'clean'], [T.ripCleanToSec - 0.04, 'clean'], [T.ripCleanToSec + 0.05, 'full']]) {
    ({ r, me } = fresh()); assert.equal(rip(r, me, hold).grade, grade, `held ${hold}`);
    if (grade === 'clean') { assert.ok(me.boost > 0); assert.ok(types(r).includes('sweet')); }
  }
  ({ r, me } = fresh());
  me.input.rip = true; run(r, T.ripCoughSec + 0.1);
  assert.equal(r.events.find(e => e.type === 'exhale').grade, 'cough'); assert.ok(me.stun > 0);
  run(r, 2); assert.equal(me.stats.rips, 1, 'must let go before ripping again'); assert.equal(me.charge, -1);
  ({ r, me } = fresh(box, { me: { assist: { tapRip: true } } }));
  rip(r, me, 0.02); run(r, 1);
  assert.equal(r.events.find(e => e.type === 'exhale').grade, 'clean');
});

test('shifting needs lift, costs lift, and rides through empty passage', () => {
  const { r, me } = fresh();
  put(me, [10, 4, 0, 0, 0]);
  assert.equal(r.shiftBy(me, 2, 1), false); assert.equal(r.events.at(-1).why, 'sober');
  me.lift = 10;
  assert.equal(r.shiftBy(me, 2, -1), false); assert.equal(r.events.at(-1).why, 'blocked');
  assert.equal(r.shiftBy(me, 3, 1), false);
  assert.ok(r.shiftBy(me, 2, 1));
  assert.ok(Math.abs(me.lift - (10 - T.shiftCostSec - T.shiftExtraCostSec)) < 1e-9);
  run(r, 0.1); assert.ok(me.p[2] > 0 && me.p[2] < 2 * S, 'moves continuously');
  run(r, 1); assert.equal(me.p[2], 2 * S); assert.equal(me.shift, null);
  // lift runs out
  run(r, 12); assert.equal(me.lift, 0); assert.ok(types(r).includes('fading') && types(r).includes('sober'));
});

test('a near miss at the edge of a pad still lands; a far one does not', () => {
  const { r, me } = fresh(); me.lift = 10;
  put(me, [8 - 0.3, 4, 0, 0, 0]); assert.ok(r.landing(me.p, 2, 1));
  put(me, [8 - T.shiftSnapU - 1, 4, 0, 0, 0]); assert.equal(r.landing(me.p, 2, 1), null);
});

test('shift presses are buffered briefly and dropped on pause', () => {
  const L = sandbox(B => { B.ground([4, 0, 6, 4], [2, 0, 0], { 1: [0, 3] }, { role: 'deep' }); });
  const { r, me } = fresh(L); me.lift = 15; put(me, [14, 4, 2 * S, 0, 0]);
  assert.ok(r.shiftBy(me, 3, 1)); run(r, 0.1);
  r.shiftBy(me, 3, 1); run(r, 1); assert.equal(me.p[3], 2 * S, 'buffered press ran');
  r.shiftBy(me, 3, 1); r.shiftBy(me, 3, -1); r.clearInput(me); run(r, 1); assert.equal(me.p[3], 3 * S, 'pause clears the buffer');
  me.stun = 1; r.shiftBy(me, 3, -1); run(r, 1.5); assert.equal(me.p[3], 3 * S, 'stale press expires');
});

test('the guide and auto-focus follow the shortest route', () => {
  const L = buildLeg(0), { r, me } = fresh(L);
  const g = me.ahead(); assert.equal(g.axis, 2); assert.equal(g.dir, 1); assert.equal(me.focus, 2);
  const ls = legs(L.nav, route(L.nav, me.node, 500));
  assert.deepEqual(ls.filter(l => !l.walk).map(l => AXES[l.axis].id + l.dir), ['W1', 'V1', 'V-1', 'W-1', 'W1']);
  put(me, g.at); me.lift = 10; r.shiftBy(me, 2, 1); run(r, 1);
  assert.equal(me.focus, 3);
  r.setFocus(me, 2); run(r, 0.1); r.refocus(me, false); assert.equal(me.focus, 2, 'manual choice sticks');
  const o = outlook(L.nav, me.node, 3); assert.equal(o.sides[1].length, 1); assert.equal(o.sides[-1].length, 0);
});

test('pickups are measured in all dimensions', () => {
  const L = sandbox(B => { B.ground([0, 0, 6, 4], [0, 0, 0], { 2: [0, 1] }, { role: 'deep' }); B.snacks.push(B.point(2, 2, [0, 0, 1])); B.donuts.push(B.point(0, 3, [0, 0, 1])); });
  const { r, me } = fresh(L);
  put(me, [5, 5, 0, 0, 0]); run(r, 0.1); assert.equal(me.snacks, 0);
  put(me, [5, 5, 0, 0, S]); run(r, 0.1); assert.equal(me.snacks, 1); assert.equal(me.score, T.snackPts);
  put(me, [1, 7, 0, 0, S]); run(r, 0.1); assert.equal(me.donuts, 1);
  put(me, [L.goal[0], L.goal[1], 0, 0, 0]); r.collide(me, dt); assert.ok(!me.done);
});

test('buzzkills hit across R^n, grant mercy, drop recoverable snacks and flee from smoke', () => {
  const L = sandbox(B => B.hazards.push({ c: B.point(2, 2, [0, 0, 0]), u: [0, 0, 0, 0, 0], v: [0, 0, 0, 0, 0], w: 1, phase: 0, r: 1.2, rh: 3, kind: 'loom' }));
  const { r, me } = fresh(L), h = r.hazards[0];
  assert.ok(hazardHits(h, h.p)); assert.ok(!hazardHits(h, [h.p[0], h.p[1], 0, 0, S]));
  assert.ok(hazardSlice(h, [0, 0, 0, 1.5, 0]) < h.r && hazardSlice(h, [0, 0, 0, 1.5, 0]) > 0);
  me.snacks = 8; me.score = 400; me.lift = 10; put(me, [h.p[0] + 0.5, h.p[1], 0, 0, 0]); r.step(dt);
  assert.equal(me.stats.bonks, 1); assert.equal(me.snacks, 8 - T.bonkDrop); assert.ok(me.lift < 7);
  put(me, h.p); run(r, T.mercySec * 0.5); assert.equal(me.stats.bonks, 1, 'mercy');
  assert.ok(me.drops.length > 0); run(r, 0.5); const d = me.drops[0]; if (d) { me.kx = me.ky = 0; put(me, d.p); r.step(dt); assert.ok(me.snacks > 8 - T.bonkDrop); }
  const b = fresh(L); put(b.me, [h.p[0] + 3, h.p[1], 0, 0, 0]); rip(b.r, b.me, 0.7);
  assert.ok(types(b.r).includes('shove')); put(b.me, h.p); b.r.step(dt); assert.equal(b.me.stats.bonks, 0);
});

test('arrival pays once and shared smoke lifts only others', () => {
  const { r, me } = fresh(box, { shared: true }); const pal = r.add({});
  rip(r, me, 0.7); run(r, 1);
  assert.ok(pal.lift > 2); assert.equal(r.events.filter(e => e.type === 'contact').length, 1); assert.equal(r.events.find(e => e.type === 'contact').who, pal);
  put(me, box.goal); run(r, 0.5); const sc = me.score; r.arrive(me); run(r, 0.5);
  assert.equal(me.score, sc); assert.equal(types(r).filter(t => t === 'arrive').length, 1);
});

test('the same inputs give the same journey', () => {
  const go = () => { const { r, me } = fresh(buildLeg(3)); const b = new Bot(r, me, { seed: 4 }); run(r, 15, () => b.update(dt)); return [me.p, me.score, me.lift]; };
  assert.deepEqual(go(), go());
});

test('endless drift tightens but never stops paying', () => {
  assert.ok(driftGain(40, 0) > 40); assert.ok(driftGain(40, 8) < driftGain(40, 2)); assert.ok(driftGain(40, 500) >= 40 * DRIFT.floor * 0.9);
});
