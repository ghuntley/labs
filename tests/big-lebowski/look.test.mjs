// Speech performance and composed coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS } from '../../games/big-lebowski/js/core/moods.js';
import { ENERGY, VISEMES, manner, encodeTrack, decodeTrack, textTrack, perform, mouthAt, nextBeat, spell } from '../../games/big-lebowski/js/core/speech.js';
import { single, over, group, coverage, SIZES, fovOf, headAt } from '../../games/big-lebowski/js/core/lens.js';
import { Director } from '../../games/big-lebowski/js/core/director.js';
import { prepare } from '../../games/big-lebowski/js/core/load.js';

test('every mood has an energy', () => { for (const m in MOODS) assert.ok(ENERGY[m] > 0 && ENERGY[m] <= 1, m); });

test('the manner of a line follows its direction', () => {
  const a = manner({ mood: 'calm', note: '[sighs] quietly', text: 'Is it?' }), b = manner({ mood: 'calm', note: 'bellowing', text: 'Now!' });
  assert.equal(a.lead, 'sigh'); assert.ok(a.ask && !b.ask); assert.ok(b.energy > a.energy + 0.2);
});

test('packed tracks survive the round trip', () => {
  const tr = decodeTrack(encodeTrack([[0.1, 'mm', 0.5, 1], [0.18, 'aa', 1, 2], [0.4, 'oo', 0.8], [0.6, 'rest', 0]], { energy: 0.8, lead: 'laugh', leadEnd: 0.1 }));
  assert.equal(tr.lead, 'laugh'); assert.ok(Math.abs(tr.energy - 0.8) < 0.01); assert.equal(VISEMES[tr.v[1]], 'aa'); assert.equal(tr.f[1], 2);
  assert.equal(decodeTrack(new Uint8Array(3)), null);
});

test('lips close on M, open on A and round on OO', () => {
  const tr = perform(decodeTrack(encodeTrack([[0.2, 'mm', 0.6, 1], [0.3, 'aa', 1, 2], [0.55, 'oo', 0.8], [0.8, 'rest', 0]], { energy: 0.6 })));
  assert.ok(mouthAt(tr, 0.05).open < 0.05);
  const m = mouthAt(tr, 0.22); assert.ok(m.vis.mm > 0.8 && m.open < 0.15, JSON.stringify(m));
  assert.ok(mouthAt(tr, 0.4).open > 0.6);
  const o = mouthAt(tr, 0.65); assert.ok(o.round > 0.5 && o.round > o.wide);
  assert.ok(mouthAt(tr, 0.5).vis.oo > 0.05, 'rounding is anticipated');
  assert.ok(mouthAt(tr, 1.05).open < 0.05 && mouthAt(tr, 9).open === 0);
  assert.ok(Math.abs(nextBeat(tr, 0) - 0.3) < 0.01 && mouthAt(tr, 0.3).stress > 0.8);
});

test('text alone gives a moving mouth that ends with the line', () => {
  assert.equal(VISEMES[spell('maybe')[0]], 'mm');
  const tr = perform(textTrack('That rug really tied the room together, man.', 3));
  let sum = 0, shut = 0; for (let t = 0; t < 3; t += 0.02) { const m = mouthAt(tr, t); sum += m.open; if (m.vis.mm > 0.6) shut++; }
  assert.ok(sum / 150 > 0.15 && shut > 0); assert.ok(tr.dur <= 3 && tr.beats.length > 2);
});

const room = { in: 1, b: [-8, -8, 8, 8], h: 3.5, c: [], f: [], a: { start: [0, 0, 0, 0] } };
function scene(aspect = 16 / 9) {
  const ch = prepare({ id: 't', n: 1, i: 0, title: 't' }, { lines: '', scenes: [{ set: 'x', me: ['dude', [0, 0, 0]], cast: { walter: [[0, 2, Math.PI]] }, *run() { yield 100; } }] });
  return new Director(ch, 0, room, {}, { aspect }).start();
}
// Where a point lands in the frame, -0.5..0.5 across and 0..1 down.
function project(r, p, A = 16 / 9) {
  const f = r.at.map((v, i) => v - r.pos[i]), L = Math.hypot(...f); f.forEach((v, i) => (f[i] = v / L));
  const h = Math.hypot(f[0], f[2]), R = [-f[2] / h, 0, f[0] / h], U = [R[1] * f[2] - R[2] * f[1], R[2] * f[0] - R[0] * f[2], R[0] * f[1] - R[1] * f[0]];
  const d = p.map((v, i) => v - r.pos[i]), dot = a => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], H = 2 * dot(f) * Math.tan(r.fov * Math.PI / 360);
  return { x: dot(R) / (H * A), y: 0.5 - dot(U) / H, H };
}

test('singles hold their size and eyeline', () => {
  const g = scene();
  for (const k of ['cu', 'mcu', 'ms']) {
    const r = single('walter', k, { from: 'me', push: 0 })(0, g, null), p = project(r, headAt(g, 'walter'));
    assert.ok(Math.abs(p.H - SIZES[k].size) < 0.05, `${k} ${p.H}`); assert.ok(Math.abs(p.y - SIZES[k].eye) < 0.03, `${k} ${p.y}`);
  }
  assert.ok(Math.abs(fovOf(50) - 16) < 0.5);
  // against a wall the lens widens to keep the framing
  g.a('walter').place([0, -6.5, Math.PI]);
  const p = project(single('walter', 'ms', { a: 0, push: 0 })(0, g, null), headAt(g, 'walter'));
  assert.ok(Math.abs(p.H - SIZES.ms.size) < 0.08, String(p.H));
});

test('coverage keeps each person on their own side', () => {
  for (const side of [1, -1]) {
    const g = scene(), C = coverage(g, 'me', 'walter', { side }), A = headAt(g, 'me'), B = headAt(g, 'walter');
    const two = C.two()(0, g, null), left = project(two, A).x < project(two, B).x;
    assert.ok(Math.abs(project(two, A).x) < 0.5 && Math.abs(project(two, B).x) < 0.5);
    const sa = C.on('me')(0, g, null), sb = C.on('walter')(0, g, null);
    assert.equal(Math.sign(sa.pos[0]), Math.sign(sb.pos[0])); assert.equal(Math.sign(sa.pos[0]), Math.sign(two.pos[0]));
    assert.equal(project(sa, A).x < 0, left); assert.equal(project(sb, B).x < 0, !left);
    const ob = C.over('walter')(0, g, null);
    assert.equal(Math.sign(ob.pos[0]), Math.sign(two.pos[0])); assert.equal(project(ob, B).x < 0, !left);
  }
});

test('groups fit the frame and fall back to one person on a tall screen', () => {
  const g = scene(0.5), c = group(['me', 'walter'], 'ms'), r = c(0, g, null);
  assert.ok(c.subject && Math.abs(project(r, headAt(g, c.subject), 0.5).x) < 0.05);
  const o = over('me', 'walter')(0.1, g, null); assert.ok(o.pos.every(Number.isFinite));
});
