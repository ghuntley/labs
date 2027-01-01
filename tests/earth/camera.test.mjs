import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../games/earth/js/geo.js';
import { Rig, autoTilt, spring, project, rigFromPose, blendPose } from '../../games/earth/js/camera.js';
import { zoomPath, flightEase } from '../../games/earth/js/flight.js';
import { shapeStick } from '../../games/earth/js/input.js';
import { fmtDist, fmtSpeed, fmtCoord, layerName } from '../../games/earth/js/hud.js';
import { T } from '../../games/earth/js/tuning.js';

const rig = (range = T.homeRangeM, h = () => 0) => { const r = new Rig(h); r.comfort = { motion: 0, shake: 0 }; r.set({ n: G.dirDeg(20, 30), range, heading: 0 }); return r; };
const run = (r, sec, inp = {}, hz = 60) => { for (let i = 0; i < Math.round(sec * hz); i++) r.update(1 / hz, inp); return r; };
const hills = (n) => 1500 + 800 * Math.sin(n[0] * 900) * Math.cos(n[2] * 700);

test('springs and auto tilt are continuous', () => {
  const [x] = spring(0, 0, 1, 10, 2);
  assert.ok(Math.abs(x - 1) < 1e-6);
  const a = spring(...spring(0, 0, 1, 10, 0.1), 1, 10, 0.1), b = spring(0, 0, 1, 10, 0.2);
  assert.ok(Math.abs(a[0] - b[0]) < 1e-9);
  assert.equal(autoTilt(Math.log(1e7)), 0);
  let prev = 0;
  for (let l = Math.log(1e7); l > Math.log(6); l -= 0.01) { const t = autoTilt(l); assert.ok(t >= prev - 1e-12 && t - prev < 0.01); prev = t; }
});

test('one unbroken zoom from orbit to eye height', () => {
  const r = rig(T.homeRangeM, hills);
  let prev = r.cam, worst = 0, turn = 0, t = 0;
  while (r.range > T.minRangeM * 1.01 && t < 30) {
    const c = r.update(1 / 60, { zoom: -1 });
    assert.ok(c.pos.every(Number.isFinite));
    const q = G.geodetic(c.pos);
    assert.ok(q.h >= hills(q.n) + T.eyeHeightM - 0.01, 'above ground');
    if (r.range > 2000) worst = Math.max(worst, G.dist(c.pos, prev.pos) / r.range);
    turn = Math.max(turn, G.angleBetween(c.fwd, prev.fwd));
    prev = c; t += 1 / 60;
  }
  assert.ok(t < 15, `took ${t}s`);
  assert.ok(worst < 0.06, `step ${worst}`);
  assert.ok(turn < 0.1, `turn ${turn}`);
  run(r, 14, { zoom: 1 });
  assert.ok(r.range > T.maxRangeM * 0.99);
  assert.ok(r.tilt < 0.01);
  assert.equal(r.zoomBy(0.2), false);
});

test('handling does not depend on frame rate', () => {
  const at = (hz) => { const r = rig(50000); run(r, 1, { y: 1, zoom: -1, turn: 0.5 }, hz); run(r, 1, {}, hz); return r; };
  const a = at(30), b = at(144);
  assert.ok(Math.abs(a.logR - b.logR) < 0.05);
  assert.ok(Math.abs(a.heading - b.heading) < 0.05);
  assert.ok(G.groundDist(a.n, b.n) < 50000 * 0.05);
});

test('input answers on the next frame and stops smoothly', () => {
  const r = rig(10000), n0 = r.n;
  r.update(1 / 60, { x: 1 });
  assert.ok(G.groundDist(n0, r.n) > 0);
  run(r, 1, { x: 1 }); run(r, 2);
  assert.ok(Math.abs(r.vel[0]) < 0.001);
});

test('zoom holds the point under the cursor', () => {
  const r = rig(400000); r.autoTiltOn = false; r.set({ tilt: 0 });
  const hit = r.pick(0.4, 0.3);
  r.zoomBy(-0.8, hit.n); run(r, 2);
  const q = project(r.cam, G.surface(hit.n, 0), r.aspect);
  assert.ok(Math.hypot(q.x - 0.4, q.y - 0.3) < 0.03);
});

test('dragging keeps the grabbed point under the finger', () => {
  const r = rig(8e6), g = r.grab(0.1, 0.1).n;
  for (let i = 1; i <= 10; i++) r.drag(0.1 + i * 0.02, 0.1 - i * 0.01, 1 / 60);
  const q = project(r.cam, G.surface(g, 0), r.aspect);
  assert.ok(Math.hypot(q.x - 0.3, q.y) < 0.01);
  r.release(0.5);
  const n = r.n; run(r, 0.5);
  assert.equal(G.groundDist(n, r.n), 0);
  r.grab(0, 0); for (let i = 1; i <= 5; i++) r.drag(i * 0.02, 0, 1 / 60);
  r.release(0.02);
  const m = r.n; run(r, 0.5);
  assert.ok(G.groundDist(m, r.n) > 1000, 'a flick carries on');
});

test('guided flights rise, cross and land exactly', () => {
  const p = zoomPath(1000, 2000, 5e5);
  assert.deepEqual(p.at(0), { u: 0, w: 1000 }); assert.deepEqual(p.at(1), { u: 5e5, w: 2000 });
  assert.ok(p.at(0.5).w > 1e5);
  assert.ok(Math.abs(p.at(0.9999).u - 5e5) < 500 && Math.abs(p.at(0.9999).w - 2000) < 20);
  assert.equal(flightEase(0), 0); assert.ok(Math.abs(flightEase(1) - 1) < 1e-12);
  for (const [a, b] of [[G.dirDeg(46, 8), G.dirDeg(-43, 170)], [G.dirDeg(0, 0), G.dirDeg(0, 180)], [G.dirDeg(10, 10), G.dirDeg(10, 10.001)]]) {
    const r = rig(5000); r.set({ n: a });
    let done = 0, apex = 0;
    const f = r.flyTo({ n: b, range: 8000, heading: 1, tilt: 1 }, { done: () => done++ });
    assert.ok(f.dur >= T.flyMinSec && f.dur <= T.flyMaxSec);
    let prev = r.cam;
    while (r.flight) {
      const c = r.update(1 / 60); apex = Math.max(apex, r.range);
      assert.ok(G.dist(c.pos, prev.pos) < Math.max(r.range, 1) * 0.5 + 1);
      prev = c;
    }
    assert.equal(done, 1);
    assert.ok(G.groundDist(r.n, b) < 1 && Math.abs(r.range - 8000) < 1);
    assert.ok(apex < T.flyApexM * 2.5);
  }
});

test('any input takes back control of a flight', () => {
  const r = rig(); let cancelled = 0;
  r.flyTo({ n: G.dirDeg(0, 0), range: 5000 }, { cancel: () => cancelled++ });
  run(r, 3);
  const before = r.cam.pos;
  r.update(1 / 60, { x: 1 });
  assert.equal(r.flight, null); assert.equal(cancelled, 1);
  assert.ok(G.dist(before, r.cam.pos) < r.range * 0.1);
});

test('the camera never enters terrain', () => {
  const wall = (n) => (G.lonOf(n) > 0.0005 ? 3000 : 0);
  const r = rig(2000, wall);
  r.set({ n: G.dirDeg(0, 0.02), range: 4000, heading: -Math.PI / 2, tilt: 1.5 });
  for (let i = 0; i < 200; i++) {
    const q = G.geodetic(r.update(1 / 60, { turn: 0.6, y: 0.3 }).pos);
    assert.ok(q.h >= wall(q.n) + T.eyeHeightM - 0.01);
  }
});

test('a free pose converts to the rig and back', () => {
  const r = rig(20000); r.set({ heading: 0.7, tilt: 1.1 });
  const c = r.cam, s = rigFromPose(c, () => 0), o = rig();
  o.set(s);
  assert.ok(G.dist(o.cam.pos, c.pos) < 50);
  assert.ok(G.angleBetween(o.cam.fwd, c.fwd) < 0.01);
  const m = blendPose(c, rig(30000).cam, 0.5);
  assert.ok(Math.abs(G.dot(m.fwd, m.up)) < 1e-9);
});

test('comfort settings reach zero', () => {
  const r = rig(5000); r.trauma = 1;
  const still = { ...r.cam };
  run(r, 0.1, { zoom: -1 });
  assert.equal(r.cam.fov, still.fov);
});

test('sticks have a dead zone and full reach', () => {
  assert.deepEqual(shapeStick(0.1, 0.05), [0, 0]);
  assert.ok(Math.abs(shapeStick(1, 0)[0] - 1) < 1e-9);
  assert.ok(shapeStick(0.5, 0)[0] < 0.5);
});

test('readouts', () => {
  assert.deepEqual(fmtDist(12.4), ['12', 'm']);
  assert.deepEqual(fmtDist(1500), ['1.50', 'km']);
  assert.deepEqual(fmtDist(1.75e7), ['17,500', 'km']);
  assert.equal(fmtSpeed(10), '36 km/h');
  assert.match(fmtCoord(G.dirDeg(-33.5, 151.25), 1e7), /33\.50° S +151\.25° E/);
  assert.equal(layerName(400000, 400000), 'Low orbit');
});

test('keys can be remapped without collisions', async () => {
  const { bindings, rebind, bindable } = await import('../../games/earth/js/input.js');
  assert.ok(!bindable('Escape') && !bindable('KeyG') && bindable('KeyI'));
  let k = rebind({}, 'fwd', 'KeyI');
  assert.deepEqual(bindings(k).fwd, ['KeyI', 'ArrowUp']);
  k = rebind(k, 'back', 'KeyI');
  assert.equal(bindings(k).back[0], 'KeyI'); assert.equal(bindings(k).fwd[0], 'KeyS');
  const all = Object.values(bindings(k)).flat();
  assert.equal(new Set(all).size, all.length);
  assert.equal(bindings({ fwd: '<b>' }).fwd[0], 'KeyW');
});
