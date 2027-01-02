import test from 'node:test';
import assert from 'node:assert/strict';
import * as srv from '../../services/realtime/children-of-time.mjs';
import { MODE, W, encode, decode, freshWeave, credit, tickWeave, answer, blankSave, validSave, bestOf, withBest, seenOf, withSeen, totals, Link } from '../../games/children-of-time/js/net.js';
import { CHAPTERS } from '../../games/children-of-time/js/story.js';

const integer = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= min && n <= max;
const exact = (v, ...keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const def = srv.childrenOfTime(exact, integer), mode = def.liveModes[MODE];

test('client and hub agree', () => {
  assert.equal(MODE, srv.MODE);
  assert.deepEqual(W, { seats: srv.SEATS, goal: srv.GOAL, boonMs: srv.BOON_MS, everyMs: srv.SIGNAL_EVERY_MS, lifeMs: srv.SIGNAL_LIFE_MS, maxStep: srv.MAX_STEP, worth: srv.SIGNAL_WORTH });
});

test('encoded state is always valid and small', () => {
  for (const s of [{ c: 0, b: 0 }, { c: 55, b: 5, x: -1e9, y: NaN, z: -99999, yaw: 40, active: true, g: 3, m: 255, k: 1e6, s: 1e6 }, { c: 3, b: 1, x: 1.26, z: -4, yaw: -2, g: 0.5 }]) {
    const e = encode(s); assert.ok(mode.validate(e, null)); assert.ok(JSON.stringify(e).length < 200);
  }
  const d = decode(encode({ c: 3, b: 1, x: 1.26, z: -4, yaw: -2, active: true, g: 0.5, m: 5 }));
  assert.deepEqual(d, { c: 3, b: 1, x: 1.3, y: 0, z: -4, yaw: -2, active: true, g: 0.5, m: 5 });
  const e = encode({ c: 1, b: 1, k: 5 });
  assert.ok(!mode.validate({ ...e, k: 4 }, e)); assert.ok(!mode.validate({ ...e, x: 1 }, null)); assert.ok(!mode.validate({ ...e, c: 64 }, null)); assert.ok(!mode.validate({ ...e, p: [1, 2] }, null));
  assert.ok(mode.validateEvent({ n: 1, t: 0, c: 0, b: 0 })); assert.ok(!mode.validateEvent({ n: 1, t: 0, c: 0, b: 0 }, { n: 1 })); assert.ok(!mode.validateEvent({ n: 2, t: 5, c: 0, b: 0 }));
});

test('the hub and the offline weave follow the same rules', () => {
  const R = mode.shared, w = R.initial(1), l = freshWeave(); let now = 1000, prev = encode({ c: 0, b: 0 });
  R.presence(w, [], now); tickWeave(l, now);
  assert.equal(R.reduce(w, encode({ c: 0, b: 0, k: 50 }), null, { seatId: 1, now }).kin, 0, 'first sample is a baseline');
  const put = (o, dt = 100) => { now += dt; R.tick(w, now); tickWeave(l, now); const s = encode({ c: 0, b: 0, k: prev.k, ...o }); R.reduce(w, s, prev, { seatId: 1, now }); prev = s; };
  put({ k: 100 }); credit(l, W.maxStep, now); assert.equal(w.kin, W.maxStep); assert.deepEqual(w, l);
  put({}, W.everyMs); assert.ok(w.open); assert.deepEqual(w, l);
  put({ s: w.sig }); answer(l, 1, now); assert.equal(w.by, 1); assert.deepEqual(w, l);
  for (let i = 0; i < 6; i++) { put({ k: prev.k + 8 }); credit(l, 8, now); }
  assert.ok(w.until > now && w.boons === 1); assert.deepEqual(w, l);
  put({}, W.boonMs); assert.equal(w.kin, 0); assert.deepEqual(w, l);
});

test('saves round-trip and stay under the limit', () => {
  let d = blankSave(); assert.ok(validSave(d) && def.slots.auto[1](d));
  d = withBest(d, 3, 1234); assert.equal(bestOf(d, 3), 1230); assert.equal(bestOf(d, 0), 0); assert.equal(withBest(d, 3, 500), d);
  d = withBest(d, 0, 0); assert.equal(bestOf(d, 0), 10);
  d = withSeen(d, 5, 3); assert.equal(seenOf(d, 5), 3); assert.equal(seenOf(d, 2), 0); assert.equal(withSeen(d, 5, 2), d);
  for (let i = 0; i < CHAPTERS.length; i++) d = withSeen(withBest(d, i, 99999), i, 6);
  assert.equal(totals(d).n, CHAPTERS.length); assert.ok(validSave(d) && def.slots.auto[1](d) && JSON.stringify(d).length < 1000);
  for (const bad of [null, {}, { ...d, best: 'zz' }, { ...d, at: 99 }, { ...d, seen: 'z' }, { ...d, extra: 1 }]) { assert.ok(!validSave(bad)); assert.ok(!def.slots.auto[1](bad)); }
  assert.ok(def.boards[MODE]({ score: 5000, stats: {} })); assert.ok(!def.boards[MODE]({ score: 1e6, stats: {} }));
});

test('a late handshake after leaving is released', async () => {
  let resolve, left = 0; const link = new Link();
  link.setClient({ playerId: 'a', onStatus() {}, joinLive: () => new Promise(r => resolve = r) });
  link.attach(); assert.equal(link.status, 'connecting'); link.leave();
  resolve({ view: { members: [] }, leave: () => left++ }); await new Promise(r => setTimeout(r, 5));
  assert.equal(left, 1); assert.equal(link.room, null); assert.equal(link.status, 'off');
});
