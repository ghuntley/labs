// Feel, collision, the moving city and the tuning mechanics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { F } from '../../games/dark-city/js/core/feel.js';
import { Game, blankInput, botInput } from '../../games/dark-city/js/core/game.js';
import { City } from '../../games/dark-city/js/core/city.js';
import { World, solid } from '../../games/dark-city/js/core/world.js';
import { Actor, drive, tryJump } from '../../games/dark-city/js/core/actor.js';
import * as D from '../../games/dark-city/js/core/dsl.js';
import { pages, pageAt } from '../../games/dark-city/js/core/subs.js';
import { lipTrack, lipsAt, LIPS_HZ } from '../../games/dark-city/js/core/lips.js';
import { Rig } from '../../games/dark-city/js/view/camera.js';
import * as Save from '../../games/dark-city/js/app/save.js';

const dt = 1 / 60;
const yard = { id: 'yard', interior: false, build(k) {
  k.city({ buildings: [{ id: 'a', x: 0, z: 30, w: 10, d: 10, h: 10 }, { id: 'b', x: 0, z: -30, w: 10, d: 10, h: 20 }] });
  k.thing('box', { at: [0, 0, 4] }); k.mark('start', 0, 0, 0); k.mark('far', 0, 8, Math.PI);
} };
const script = { hi: [{ id: 'hi.1', group: 'hi', who: 'john', mood: 'calm', text: 'Hello there.', fx: '' }] };
function game(beats, o = {}, opts = {}) {
  const g = new Game({ sets: { yard }, lines: () => script, ...opts });
  g.start({ id: 't', power: 3, scenes: [{ id: 's', set: 'yard', me: 'john', beats: [...beats, D.custom('end', { update: () => false })], ...o }] });
  return g;
}
const step = (g, secs, inp = {}) => { for (let i = 0; i < Math.round(secs * 60); i++) g.update(dt, { ...blankInput(), ...inp, ...(i ? { useP: false, tuneP: false, jumpP: false } : {}) }); };

test('walking reaches speed quickly and stops sooner', () => {
  const g = game([]); step(g, F.accelSec + 0.05, { my: 1 });
  assert.ok(Math.abs(g.me.speed - F.walkOutMps) < 0.05);
  step(g, F.decelSec + 0.05); assert.ok(g.me.speed < 0.01);
  assert.ok(F.decelSec <= F.accelSec);
});

test('a jump peaks at the tuned height and time', () => {
  const w = new World(), a = new Actor('a', 'john'); let top = 0, at = 0;
  assert.ok(tryJump(a, true, true, dt));
  for (let t = 0; t < 1.5; t += dt) { tryJump(a, false, true, dt); drive(a, w, 0, 0, dt, { jump: true }); if (a.p[1] > top) { top = a.p[1]; at = t; } }
  assert.ok(Math.abs(top - F.jumpHeightM) < 0.15, `height ${top}`); assert.ok(Math.abs(at - F.jumpApexSec) < 0.06, `apex ${at}`); assert.ok(a.ground);
});

test('coyote time and the jump buffer forgive mistiming', () => {
  const a = new Actor('a', 'john'); a.ground = false; a.coyote = F.coyoteMs / 1000;
  for (let i = 0; i < 5; i++) { a.coyote -= dt; tryJump(a, false, false, dt); }
  assert.ok(tryJump(a, true, true, dt), 'late press still jumps');
  const b = new Actor('b', 'john'); b.ground = false; b.coyote = -1;
  assert.ok(!tryJump(b, true, true, dt)); for (let i = 0; i < 5; i++) tryJump(b, false, true, dt);
  b.ground = true; assert.ok(tryJump(b, false, true, dt), 'early press is remembered');
  const c = new Actor('c', 'john'); c.ground = false; c.coyote = -1; tryJump(c, true, true, dt);
  for (let i = 0; i < 15; i++) tryJump(c, false, true, dt);
  c.ground = true; assert.ok(!tryJump(c, false, true, dt), 'stale press is forgotten');
});

test('walls stop bodies and paths go around them', () => {
  const w = new World(); w.add(solid(0, 0, 5, 6, 3, 1));
  const p = [0, 0, 4.6]; assert.ok(w.collide(p)); assert.ok(p[2] <= 4.21);
  assert.ok(!w.clear([0, 1, 0], [0, 1, 10]));
  const path = w.path([0, 0, 0], [0, 0, 10]); assert.ok(path.length > 1); assert.deepEqual(path.at(-1), [0, 0, 10]);
});

test('buildings move, carry riders and report motion', () => {
  const c = new City({ buildings: [{ id: 'a', h: 10 }] }); let done = 0;
  c.to('a', { h: 30 }, 2, { done: () => done++ }); for (let i = 0; i < 60; i++) c.update(dt);
  assert.ok(c.get('a').h > 15 && c.get('a').moving > 0.5); for (let i = 0; i < 70; i++) c.update(dt);
  assert.equal(c.get('a').h, 30); assert.equal(done, 1); assert.equal(c.floorAt(0, 0).y, 30);
  const g = game([], { me: ['john', 'a'] }); g.city.to('a', { h: 16, x: 5 }, 1); step(g, 1.2);
  assert.ok(Math.abs(g.me.p[1] - 16) < 0.01 && Math.abs(g.me.p[0] - 5) < 0.01);
});

test('holding Tune charges and releasing lets it fade', () => {
  const g = game([D.tune('box', 'x', { time: 2 })]);
  step(g, 1, { tune: true, tuneP: true }); assert.ok(Math.abs(g.task.v - 0.5) < 0.05);
  step(g, 1); assert.ok(g.task.v < 0.5 && g.task.v > 0);
  step(g, 2, { tune: true }); assert.equal(g.bi, 1); assert.equal(g.stats.tuned, 1);
});

test('shaping drives a building to its goal', () => {
  const g = game([D.shape('x', [{ b: 'a', to: 20 }])]);
  step(g, 0.1); step(g, 0.6, { tune: true, tuneP: true, my: -1 }); assert.ok(g.city.get('a').h < 10);
  step(g, F.shapeMaxSec + F.snagSec + 3, { tune: true, my: 1 }); assert.equal(g.bi, 1); step(g, 1); assert.equal(g.city.get('a').h, 20);
});

test('pushing through a tight goal still catches on it', () => {
  const g = game([D.shape('x', [{ b: 'a', to: 20, tol: 0.5, rate: 2 }])]);
  step(g, 0.1); step(g, F.shapeMaxSec + F.snagSec + 2, { tune: true, tuneP: true, my: 1 }); assert.equal(g.bi, 1); assert.equal(g.city.get('a').h, 20);
});

const until = (g, fn, inp, max = 20) => { for (let i = 0; i < max * 60 && !fn(); i++) g.update(dt, { ...blankInput(), ...inp }); assert.ok(fn(), 'condition never met'); };

test('a shaped building has weight, catches on the way and yields to a heave', () => {
  const run = heave => {
    const g = game([D.shape('x', [{ b: 'a', to: 14 }])]); step(g, 0.1); step(g, dt, { tune: true, tuneP: true, my: 1 });
    until(g, () => g.task.heaving, { tune: true, my: 1 });
    if (heave) { step(g, dt, { tune: true, my: 1, useP: true }); assert.ok(!g.task.heaving); }
    const t0 = g.time; until(g, () => g.bi === 1, { tune: true, my: 1 }); return [g.time - t0, g.time];
  };
  const [slow, all] = run(false), [fast] = run(true);
  assert.ok(all > F.shapeMinSec, `took ${all}`); assert.ok(fast < slow - 0.5);
  const g = game([D.shape('x', [{ b: 'a', to: 20 }])], {}, { assist: true }); step(g, 0.1); step(g, dt, { tune: true, tuneP: true });
  for (let i = 0; i < 600 && g.bi === 0; i++) { assert.ok(!g.task.heaving); step(g, dt, { tune: true }); }
  assert.equal(g.bi, 1);
});

test('surges of the machines and of another will can be countered', () => {
  const g = game([D.oppose('x', [{ b: 'a', to: 40, time: 16 }], { allow: 0 })]); step(g, F.opposeLurchSec);
  const h = g.task.fronts[0]; assert.ok(h.u > F.opposeLurch, 'the threat shows at once');
  step(g, dt, { tune: true, tuneP: true }); until(g, () => g.task.heaving, { tune: true });
  const life = h.life; step(g, dt, { tune: true, useP: true }); assert.ok(h.life < life - 0.15 && !g.task.heaving);
  const c = game([D.clash('book', 'x')], { cast: { book: 'far' } }); until(c, () => c.task.heaving, { tune: true });
  const v = c.task.v; step(c, dt, { tune: true, useP: true }); assert.ok(c.task.v > v + F.clashCounter * 0.9);
});

test('Mr. Book guards himself between bouts until the guard is broken', () => {
  const g = game([D.duel('x', { hp: 200, steps: [[]] })], { cast: { book: 'far' } }), t = g.task;
  t.hurtFoe(110); assert.equal(t.guard, 1); const hp = t.hp;
  t.hurtFoe(10); assert.ok(hp - t.hp < 5);
  t.cd = 99; step(g, F.duelBreakSec + 0.2, { tune: true }); assert.ok(t.guard <= 0 && t.open > 0);
  t.raise(); t.hurtFoe(F.returnDamage, true); assert.ok(t.guard <= 0);
});

test('resisting the machines holds; ignoring them fails and eases the retry', () => {
  const beat = D.oppose('x', [{ b: 'a', to: 40, time: 4 }], { allow: 0 });
  const g = game([beat]); step(g, 4.2); assert.ok(g.failed); step(g, F.retrySec + 0.1);
  assert.ok(!g.failed); assert.equal(g.ease, F.easePerFail); assert.ok(g.city.get('a').h < 15);
  step(g, 0.1); step(g, 6, { tune: true, tuneP: true }); assert.equal(g.bi, 1);
});

test('mercy frames and the last sliver soften damage', () => {
  const g = game([]); assert.ok(g.hurt(10)); assert.ok(!g.hurt(10)); step(g, F.mercySec + 0.05); assert.ok(g.hurt(10));
  g.health = 15; g.hurt(10, true); assert.equal(g.health, 15 - 10 * F.lastSliverMul);
});

test('a clash is won by holding and lost by letting go', () => {
  const o = { cast: { book: 'far' } };
  const g = game([D.clash('book', 'x')], o); step(g, 25, { tune: true }); assert.equal(g.bi, 1);
  const h = game([D.clash('book', 'x')], o); step(h, 8); assert.ok(h.stats.fails >= 1);
});

test('repeated blows come from holding or from unhurried taps', () => {
  const beat = () => D.tune(null, 'x', { kind: 'mash', gain: 0.7 });
  const g = game([beat()]); step(g, 8, { tune: true, tuneP: true }); assert.equal(g.bi, 1);
  const h = game([beat()]); for (let i = 0; i < 20 && !h.bi; i++) { step(h, 0.05, { tune: true, tuneP: true }); step(h, 0.8); } assert.equal(h.bi, 1);
  const k = game([beat()]); step(k, 0.05, { tune: true, tuneP: true }); step(k, F.mashGraceSec - 0.2); assert.ok(k.task.v > 0.05); step(k, 2); assert.equal(k.task.v, 0);
});

test('the last shot holds through a pause and through the fade out', () => {
  const shot = x => D.cam({ pos: [x, 2, 5], at: [0, 1, 0] });
  const g = new Game({ sets: { yard }, lines: () => script });
  g.start({ id: 't', power: 3, scenes: [{ id: 's', set: 'yard', me: 'john', beats: [D.cut(shot(1), 0.5), D.cut(0.5, shot(2), 0.5)] }] });
  const r = new Rig(), run = s => { for (let i = 0; i < s * 60; i++) { g.update(dt, blankInput()); r.update(g, dt, null); } };
  run(0.8); assert.equal(g.bi, 1); assert.equal(r.pos[0], 1);
  run(1); assert.ok(g.leaving); assert.equal(r.pos[0], 2);
  const h = game([D.cut(shot(1), 0.5), D.cut(F.camHoldSec + 1)]); const q = new Rig();
  for (let i = 0; i < (F.camHoldSec + 1) * 60; i++) { h.update(dt, blankInput()); q.update(h, dt, null); }
  assert.equal(q.mode, 'follow');
});

test('an actor named after its mark stands on it', () => {
  const g = game([], { cast: { far: ['book', 'far'] } }); assert.equal(g.actor('far').p[2], 8);
});

test('dialogue can be hurried and skipped', () => {
  const g = game([D.cut('hi', D.flag('a')), D.cut('hi', 5, D.flag('b'))]);
  assert.ok(g.line); step(g, 0.4); step(g, dt, { next: true }); step(g, 0.1); assert.ok(g.flags.a);
  step(g, dt, { skip: true }); step(g, 0.1); assert.ok(g.flags.b);
});

test('the simulation is repeatable', () => {
  const run = () => { const g = game([D.fight('x', [{ id: 'f', at: 'far' }, { id: 'h', at: [3, 0, 8], kind: 'caster' }])]); for (let i = 0; i < 900; i++) g.update(dt, botInput(g)); return JSON.stringify([g.me.p, g.health, g.score, g.bi]); };
  assert.equal(run(), run());
});

test('saves stay inside their bounds', () => {
  let d = Save.blank(); assert.ok(Save.validSave(d) && !Save.started(d));
  d = Save.mark(d, 3, 2, 999); assert.equal(d.bt, 255); assert.ok(Save.validSave(d));
  d = Save.record(d, 3, 1e9, 2, 5000, 29); assert.ok(Save.validSave(d) && Save.isDone(d, 3) && d.ch === 4);
  assert.equal(Save.record(d, 28, 10, 0, 0, 29).ch, 28);
  assert.ok(!Save.validSave({ ...d, extra: 1 }) && !Save.validSave({ ...d, ch: -1 }) && !Save.validSave(null));
});

test('long lines are paged without losing a word', () => {
  const t = 'One short sentence here. And another one follows it, with a clause, and then some more words to finish.';
  for (const max of [30, 44, 80]) { const p = pages(t, max); assert.equal(p.join(' '), t); assert.ok(p.every(s => s.length <= max)); assert.equal(pageAt(p, 1.2), p.length - 1); }
});

test('lips follow the syllables of a recording', () => {
  const rate = 24000, d = new Float32Array(rate * 2);
  for (let i = 0; i < rate * 1.2; i++) { const t = i / rate, k = Math.floor(t / 0.3), u = (t % 0.3) / 0.3, e = u < 0.7 ? Math.sin(Math.PI * u / 0.7) : 0; d[i] = 0.3 * e * (k % 2 ? Math.sin(2 * Math.PI * 2100 * t) + 0.5 * Math.sin(2 * Math.PI * 850 * t) : Math.sin(2 * Math.PI * 380 * t)); }
  const tr = lipTrack(d, rate);
  assert.ok(Math.abs(tr.open.length - 2 * LIPS_HZ) <= 1);
  assert.ok(lipsAt(tr, 0.1).open > 0.6 && lipsAt(tr, 0.27).open < 0.3 && lipsAt(tr, 1.8).open < 0.01);
});

test('every module of the game parses', async () => {
  const { readdirSync } = await import('node:fs'), { execFile } = await import('node:child_process');
  const root = new URL('../../games/dark-city/js/', import.meta.url).pathname;
  const files = readdirSync(root, { recursive: true }).filter(f => f.endsWith('.js') && !f.startsWith('vendor'));
  const bad = [];
  await Promise.all(files.map(f => new Promise(ok => execFile(process.execPath, ['--check', root + f], (e, _, err) => { if (e) bad.push(err); ok(); }))));
  assert.deepEqual(bad, []);
});

test('lens shots fill the frame as asked and carry their subject and light', async () => {
  const { single, over, pair, SIZES } = await import('../../games/dark-city/js/view/lens.js');
  const g = game([D.cut(D.touch('me', { seat: 0.5 }), D.cam(single('me', 'cu', { ang: 0, x: 0, y: 0, push: 0, drift: 0, light: 'side' })), 5)], { cast: { b: ['book', [0, 0, 2, Math.PI]] } });
  const r = new Rig(); g.update(dt, blankInput()); r.update(g, dt, null, 16 / 9);
  const h = g.me.face(), d = Math.hypot(...h.map((v, i) => v - r.pos[i]));
  assert.ok(Math.abs(2 * d * Math.tan(r.fov * Math.PI / 360) * (1 - F.lensBars) - SIZES.cu[0] * g.me.h / 1.78) < 0.02);
  assert.ok(r.who === g.me); assert.equal(r.light, 'side'); assert.equal(g.me.touch.seat, 0.5);
  for (const s of [over('me', 'b'), pair('me', 'b')]) { const v = r.authored(g, s, 0); assert.ok([...v.pos, ...v.at, v.fov].every(Number.isFinite)); }
});

test('a loose single in conversation is drawn in, unless kept', () => {
  const run = o => { const g = game([D.cut(D.cam({ pos: [0.3, 1.6, 2], at: [0, 1.4, 0], fov: 40, ...o }), 'hi', 1)]); const r = new Rig(); for (let i = 0; i < 10; i++) { g.update(dt, blankInput()); r.update(g, dt, null, 16 / 9); } return r; };
  const a = run({}); assert.ok(a.fov < 32 && a.who); assert.equal(run({ keep: true }).fov, 40);
});

test('the player steps up to what is handled and only looks at the rest', () => {
  const use = label => { const g = game([D.find('x', [['box', label, [D.flag('got')]], ['far', 'y', []]])]); step(g, 0.1); g.me.place([0, 0, 2.4]); g.settle(g.me); g.events.length = 0; g.task.take(g.task.items[0]); assert.equal(g.task.count, 1); step(g, 1.5); return { g, acts: g.events.filter(e => e.type === 'act').map(e => e.name) }; };
  const a = use('Open the box'); assert.ok(a.g.flags.got && Math.abs(4 - a.g.me.p[2] - F.handNearM) < 0.15); assert.deepEqual(a.acts, ['reach']);
  const b = use('Look at the box'); assert.ok(b.g.flags.got && Math.abs(b.g.me.p[2] - 2.4) < 0.01); assert.deepEqual(b.acts, []);
});

test('tuning leaves a hanging body facing the wall', () => {
  const g = game([]); step(g, 0.1); g.me.pose = 'hang'; const y = g.me.yaw;
  for (let i = 0; i < 30; i++) g.tuner.exert(dt, [10, 0, 0]);
  assert.equal(g.me.yaw, y);
  g.me.pose = null; for (let i = 0; i < 30; i++) g.tuner.exert(dt, [10, 0, 0]);
  assert.notEqual(g.me.yaw, y);
});

test('a captive looks ahead rather than craning round at the captor', () => {
  const script2 = { hi: [{ id: 'hi.1', group: 'hi', who: 'hand', mood: 'calm', text: 'Hello there.', fx: '' }] };
  const g = game([D.cut('hi', 1)], { cast: { hand: ['hand', [0.2, 0, 5.4, Math.PI]], emma: ['emma', [0, 0, 5, Math.PI], 'hostage'] } }, { lines: () => script2 });
  step(g, 0.2); const e = g.actor('emma'); assert.ok(e.look && e.look[2] < 1);
});

test('closer coverage follows a rider and keeps what is held in view', () => {
  const shot = { fn: g => { const p = g.me.p; return { pos: [p[0] + 0.3, p[1] + 1.6, p[2] + 2], at: [p[0], p[1] + 1.4, p[2]], fov: 36 }; } };
  const run = (pre, setup) => { const g = game([D.cut(...pre, D.cam(shot), 'hi', 1)]); const r = new Rig(); setup?.(r, g); const go = n => { for (let i = 0; i < n; i++) { g.update(dt, blankInput()); r.update(g, dt, null, 16 / 9); } }; go(10); return { g, r, go }; };
  const bare = run([]).r.fov, held = run([D.hold('me', 'papers')]).r.fov;
  assert.ok(held > bare && held < 36, 'held things leave more room');
  assert.equal(run([D.hold('me', 'photo')], (r, g) => { r.hand = () => [0, 0.8, 0]; }).r.fov, 36, 'a photograph held low keeps the staged frame');
  assert.equal(run([D.face('me', Math.PI)]).r.fov, 36);
  const { g, r, go } = run([D.ride('me', 'box', [0, 0, 0], 'sit')]);
  assert.ok(r.fov < 36 && r.closer.plan);
  const off = r.at[0] - g.me.p[0], th = g.things.box;
  for (let i = 0; i < 30; i++) { th.pos[0] += 0.05; go(1); }
  assert.ok(g.me.p[0] > 1 && r.closer.plan && !r.closer.plan.out);
  assert.ok(Math.abs(r.at[0] - g.me.p[0] - off) < 0.05, 'the frame travels with the rider');
});

test('the follow camera takes a stance per kind of play and eases between them', async () => {
  const { STANCES } = await import('../../games/dark-city/js/view/follow.js');
  const g = game([D.go('far', 'x'), D.shape('y', [{ b: 'a', to: 20 }])]), r = new Rig();
  const run = (s, inp = {}) => { for (let i = 0; i < s * 60; i++) { g.update(dt, { ...blankInput(), ...inp }); r.update(g, dt, null); } };
  run(0.2); assert.equal(r.mode, 'follow'); assert.ok(Math.abs(r.fov - STANCES.walk.out[1]) < 0.5);
  g.skip(); run(0.1); assert.equal(g.task.b.k, 'shape');
  assert.ok(r.dist < STANCES.shape.out[0] - 1, 'eases rather than jumps');
  run(3); assert.ok(Math.abs(r.dist - STANCES.shape.out[0]) < 0.2);
  assert.ok([...r.pos, ...r.at, r.fov].every(Number.isFinite));
  const p = game([D.go('far', 'x')], { cam: { plain: true } }), q = new Rig(); p.update(dt, blankInput()); q.update(p, dt, null);
  assert.equal(q.fov, F.fovDeg);
});
