// Speech performance and composed coverage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS } from '../../games/big-lebowski/js/core/moods.js';
import { ENERGY, VISEMES, manner, encodeTrack, decodeTrack, textTrack, perform, mouthAt, nextBeat, spell } from '../../games/big-lebowski/js/core/speech.js';
import { single, over, group, coverage, SIZES, fovOf, headAt } from '../../games/big-lebowski/js/core/lens.js';
import { Operator, tighter, eyeline, aimFor } from '../../games/big-lebowski/js/core/operator.js';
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

// ---------------------------------------------------------------- reframing scripted shots
function chat(cam, { cast = { walter: [[0, 2, Math.PI]] }, aspect = 16 / 9, o = {}, lines = '#a\nwalter [calm]: That was a cherished rug, my friend.\ndude [calm]: It really tied the room together.\n', then } = {}) {
  const ch = prepare({ id: 't', n: 1, i: 0, title: 't' }, { lines, scenes: [{ set: 'x', me: ['dude', [0, 0, 0]], cast, *run(g) { g.camera(cam); if (then) g.spawn(then(g)); yield g.talk('a', o); yield 100; } }] });
  const g = new Director(ch, 0, room, {}, { aspect }).start(), op = new Operator();
  const run = sec => { let r = null; for (let t = 0; t < sec; t += 1 / 30) { g.update(1 / 30, {}); const c = g.cam; r = op.apply(g, null, c, { ...c, fov0: c.fov, fov: aspect < 1 ? c.fov * 1.3 : c.fov }, 1 / 30, { aspect }); } return r && { pos: g.cam.pos, ...r }; };
  return { g, op, run };
}
const medium = { pos: [0.9, 1.65, 0.3], at: [0, 1.53, 2], fov: 34, dof: 0.6 };

test('scripted singles come in closer with the eyes near the upper third', () => {
  const { g, run } = chat(medium), H = headAt(g, 'walter'), was = project(medium, H), r = run(0.5), now = project(r, H);
  assert.equal(r.subject, g.a('walter'));
  assert.ok(now.H < was.H * 0.85 && now.H > 0.6, `${was.H} -> ${now.H}`);
  assert.ok(Math.abs(now.y - eyeline(now.H)) < 0.02, String(now.y));
  // Walter looks toward the Dude, off to the right of this frame
  assert.ok(now.x < -0.03, String(now.x));
  for (let s = 0.3; s < 3; s += 0.05) assert.ok(tighter(s) <= s + 1e-9 && tighter(s + 0.05) >= tighter(s));
  const p = project({ pos: [1, 2, 3], at: aimFor([1, 2, 3], [0, 1.5, 0], 0.1, 0.3, 30, 1.5), fov: 30 }, [0, 1.5, 0], 1.5);
  assert.ok(Math.abs(p.x - 0.1) < 0.005 && Math.abs(p.y - 0.3) < 0.005);
});

test('wides, inserts, opted-out shots and physical business are left as written', () => {
  assert.equal(chat({ pos: [0, 2, -6], at: [0, 1.2, 2], fov: 50 }).run(0.3), null);
  assert.equal(chat({ pos: [0.5, 1.2, 1], at: [0, 0.6, 2], fov: 30 }).run(0.3), null);
  assert.equal(chat({ ...medium, exact: true }).run(0.3), null);
  assert.equal(chat(medium, { o: { reframe: false } }).run(0.3), null);
  assert.equal(chat(medium, { cast: { walter: [[0, 2, Math.PI], 'dance'] } }).run(0.3), null);
  // when the subject walks off the camera eases back to what was written
  const { g, run } = chat(medium); assert.ok(run(0.3));
  g.a('walter').walk([3, 3], { direct: true });
  const mid = run(0.4); assert.ok(mid && mid.fov < medium.fov);
  assert.equal(run(1), null);
});

test('group shots keep everyone in frame, or follow the speaker on a tall screen', () => {
  const cast = { walter: [[0.8, 2, Math.PI]], donny: [[-0.8, 2, Math.PI]] }, cam = { pos: [0, 1.5, -1.5], at: [0, 1.3, 2], fov: 40 };
  const lines = '#a\nwalter [calm]: That was a cherished rug, my friend.\ndonny [calm]: What do you mean, Walter?\n';
  const { g, run } = chat(cam, { cast, lines }), r = run(0.5);
  assert.ok(r.fov < cam.fov);
  for (const id in cast) { const p = project(r, headAt(g, id)); assert.ok(Math.abs(p.x) < 0.35 && p.y > 0.2 && p.y < 0.45, JSON.stringify(p)); }
  const t = chat(cam, { cast, lines, aspect: 0.46 });
  assert.equal(t.run(0.5).subject.id, 'walter');
  assert.equal(t.run(3).subject.id, 'donny');
});

test('quick replies keep their short pause across staging', () => {
  const gap = mark => {
    const { g } = chat(medium, { lines: `#a\nwalter [calm]: Ready?\n@x\n${mark}dude [calm]: Always.\n`, o: { x() {} } });
    let t = 0; const first = g.dlg; while (g.dlg === first) { g.update(0.01, {}); if (first.over) t += 0.01; } return t;
  };
  assert.ok(gap('=') < gap('') - 0.1);
});

test('rounding carries through consonants made with the tongue, and F is formed fully', () => {
  const tr = perform(decodeTrack(encodeTrack([[0.2, 'ss', 0.6, 1], [0.3, 'dd', 0.6], [0.38, 'oo', 0.9], [0.6, 'ff', 0.6], [0.68, 'aa', 1], [0.9, 'rest', 0]], { energy: 0.6 })));
  assert.ok(mouthAt(tr, 0.31).vis.oo > 0.15, JSON.stringify(mouthAt(tr, 0.31)));
  let f = 0, step = 0, prev = 0;
  for (let t = 0; t < 1.1; t += 1 / 60) { const m = mouthAt(tr, t); f = Math.max(f, m.vis.ff); step = Math.max(step, Math.abs(m.vis.aa - prev)); prev = m.vis.aa; assert.ok(m.vis.aa <= 1); }
  assert.ok(f > 0.8, String(f)); assert.ok(step < 0.35, String(step));
});
