import test from 'node:test';
import assert from 'node:assert/strict';
import { getMap, MAP_IDS } from '../../games/chrono-fantasy/js/maps.js';
import { steer, move, findPath, stick, blockedAt, dirOf } from '../../games/chrono-fantasy/js/nav.js';
import { T } from '../../games/chrono-fantasy/js/tuning.js';
import { SONGS, getSong } from '../../games/chrono-fantasy/js/songs.js';
import { Player, INST, DRUMS } from '../../games/chrono-fantasy/js/synth.js';
import { SFX_NAMES, renderSfx } from '../../games/chrono-fantasy/js/sfx.js';
import { buildTTF } from '../../games/chrono-fantasy/js/font.js';

test('movement is frame-rate independent and stops quickly', () => {
  const dist = hz => { const b = { vx: 0, vy: 0 }; let x = 0; for (let i = 0; i < hz; i++) { steer(b, 1, 0, T.walkPxPerSec, 1 / hz); x += b.vx / hz; } return x; };
  assert.ok(Math.abs(dist(30) - dist(144)) < 3);
  const b = { vx: T.walkPxPerSec, vy: 0 }; for (let t = 0; t < T.stopSec + 0.02; t += 0.01) steer(b, 0, 0, T.walkPxPerSec, 0.01);
  assert.equal(b.vx, 0);
});
test('stick dead zone and facing hysteresis', () => {
  assert.deepEqual(stick(3, 0), [0, 0, 0]); assert.ok(stick(46, 0)[0] > 0.99);
  assert.equal(dirOf(1, 1.1, 3), 3); assert.equal(dirOf(1, 2, 3), 0); assert.equal(dirOf(0, -1, 3), 1);
});
test('walls block and paths route around them', () => {
  const m = getMap('vale'), b = { x: 20 * 16, y: 41 * 16 };
  for (let i = 0; i < 100; i++) move(m, b, 0, -2);
  assert.ok(!blockedAt(m, b.x, b.y) && b.y > 36 * 16);
  const path = findPath(m, 30 * 16, 52 * 16, 28 * 16, 20 * 16);
  assert.ok(path.length > 1); assert.ok(Math.hypot(path.at(-1)[0] - 448, path.at(-1)[1] - 320) < 10);
  for (const id of MAP_IDS) assert.ok(getMap(id).spawns.start);
});
test('every song parses, uses real instruments and renders audibly', () => {
  assert.ok(SONGS.length >= 20);
  for (const n of SONGS) {
    const s = getSong(n);
    assert.ok(s.events.length > 20 && s.loop < s.beats, n);
    for (const e of s.events) assert.ok(e.drum ? DRUMS.includes(e.drum) : INST[e.i] && e.m > 20 && e.m < 115 && e.d > 0, `${n} ${JSON.stringify(e)}`);
  }
  for (const n of ['battle', 'title', 'aria']) {
    const [L] = new Player(getSong(n), 16000).render(16000 * 3);
    let ss = 0; for (const v of L) { assert.ok(Number.isFinite(v) && Math.abs(v) <= 1); ss += v * v; }
    assert.ok(Math.sqrt(ss / L.length) > 0.01, n);
  }
});
test('songs loop seamlessly past their end', () => {
  const s = getSong('tension'), p = new Player(s, 8000);
  p.render(Math.ceil((s.beats * 60 / s.bpm + 1) * 8000));
  assert.ok(p.pos < p.len && !p.ended);
});
test('sound effects are finite and bounded', () => {
  for (const n of SFX_NAMES) { const d = renderSfx(n); let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); assert.ok(pk > 0.02 && pk <= 1, n); }
});
test('the generated font is a well-formed TrueType file', () => {
  const v = new DataView(buildTTF()); assert.equal(v.getUint32(0), 0x10000); assert.equal(v.getUint16(4), 10);
});
test('paths step around people in the way', () => {
  const m = getMap('vale'), who = [{ x: 38 * 16, y: 46 * 16, bw: 4, bh: 3 }];
  let [x, y] = [34 * 16, 46 * 16];
  const path = findPath(m, x, y, 42 * 16, 46 * 16, who);
  for (const [px, py] of path) {
    for (let i = 1; i <= 20; i++) assert.ok(!blockedAt(m, x + ((px - x) * i) / 20, y + ((py - y) * i) / 20, who));
    [x, y] = [px, py];
  }
  assert.ok(Math.hypot(x - 42 * 16, y - 46 * 16) < 4);
});
