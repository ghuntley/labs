import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay, makeEnv } from '../../games/shrek-2/core/autoplay.js';
import { Game } from '../../games/shrek-2/core/game.js';
import { Collide } from '../../games/shrek-2/core/collide.js';
import { project } from '../../games/shrek-2/core/layout.js';
import { eyes } from '../../games/shrek-2/core/director.js';
import { audit } from './tools/overlay.mjs';

const course = { id: 'course', lines: { 'a.1': { who: 'shrek', text: 'Hello there.', mood: 'warm', power: 0.5, dir: 'x' } }, scenes: [{ id: 'all', stage: 'meadow', async run(g) {
  const s = g.hero('shrek', 'start'), d = g.spawn('donkey', [2, 0, -6]), f = g.spawn('fiona', [-2, 0, -6]);
  g.coinLine([0, 0, -5], [0, 0, 0], 5);
  await g.talk('a');
  await g.gather({ x: { at: [3, 0, 0], label: 'X' }, y: { at: [-3, 0, 0], label: 'Y' } }, { text: 'Gather' });
  await g.challenge('tug', {}); await g.challenge('aim', { targets: ['a', 'b'] }); await g.challenge('balance', { dur: 2 }); await g.challenge('rhythm', { beats: 4 });
  await g.challenge('collect', { points: [[0, 0, 3], [3, 0, 3]] }); await g.challenge('dodge', { dur: 2 });
  await g.challenge('keepaway', { friends: [s, d, f], passes: 2 });
  await g.challenge('chase', { target: f, path: [[0, 0, 12]] });
  await g.challenge('sneak', { to: [0, 0, 0], watchers: [{ at: [10, 0, 10] }] });
  await g.challenge('escape', { to: [0, 0, -10], chasers: [{ at: [0, 0, 20] }] });
  await g.transform(d, 'stallion'); await g.transform(s, 'human');
  s.ride(d); await g.reach([10, 0, -10], 'Ride');
  await g.challenge('ride', { path: [[10, 0, 10], [-10, 0, 20]] });
  s.dismount(); g.abilities('walk');
  const cart = g.addProp('cart', { model: 'cart', at: [0, 0, -20] }); s.ride(cart, [0, 1, 0]); await cart.drive([[0, 0, -30]], 1); s.dismount();
  await g.arc(s, [0, 0, -25], 0.5, { height: 2 });
  g.party([s, f])(f); assert.equal(g.player, f);
  await g.brawl({ foes: [{ type: 'crossbow', at: 'a' }, { type: 'guard', at: 'b', n: 2 }], allies: [s] });
} }] };

test('shared mechanics complete', async () => { for (const quick of [true, false]) { const r = await autoplay(course, { quick, limit: 400 }); assert.ifError(r.error); assert.deepEqual(r.warnings, []); assert.equal(r.state, 'done', JSON.stringify(r.stuck)); } });
test('default mechanic overlays keep to the edges', async () => assert.deepEqual(await audit(course, { quick: true }), []));
test('collision and paths', () => {
  const w = new Collide({ solids: [{ box: [0, 1, 0, 6, 2, 1] }] });
  const p = [0, 0, 0.6]; assert.ok(w.push(p)); assert.ok(p[2] >= 0.8);
  assert.ok(w.path([0, 0, -3], [0, 0, 3]).length > 1); assert.ok(!w.sees([0, 1, -3], [0, 1, 3]));
  const t = new Collide({ terrain: (x, z) => x * 0.1 }); assert.equal(t.ground(10, 0, 0).y, 1);
});
test('retry restores checkpoint vars', async () => {
  const g = new Game(makeEnv(), { headless: true, quiet: true }); let n = 0;
  await g.start({ id: 'r', scenes: [{ id: 'a', stage: 'meadow', async run(g) { g.hero('shrek', 'start'); g.vars.n = (g.vars.n || 0) + 1; if (!n++) await g.fail('no'); } }] });
  assert.equal(g.state, 'failed'); g.retry(); await g.advance(2); assert.equal(g.state, 'done'); assert.equal(g.vars.n, 1);
});

test('prompts keep their button while the hero is free to move', async () => {
  for (const action of ['jump', 'act', 'dodge', 'special']) {
    const g = new Game(makeEnv(), { headless: true, quiet: true }); let r = null, hits = 0;
    await g.start({ id: 'p', scenes: [{ id: 'a', stage: 'meadow', async run(g) {
      g.hero('shrek', 'start', { kit: 'ogre' }); await g.wait(0.2);
      r = await g.timing({ action, retry: false });
      await g.minigame({ control: 'free', buttons: ['act'], update: (s, dt, g, i) => (i.take('act') ? ++hits : false) });
    } }] });
    await g.advance(30); assert.ok(g.free && g.ui.timing);
    g.input.tap(action); await g.advance(3);
    assert.equal(r, 'good', action); assert.ok(g.player.grounded, 'the press did not also jump'); assert.equal(g.play.strike, null);
    g.input.tap('act'); await g.advance(3); assert.equal(hits, 1); assert.equal(g.state, 'done');
  }
});

test('framed shots find a clear view and follow a walking subject', async () => {
  const g = new Game(makeEnv(), { headless: true, quiet: true }); let a, b;
  await g.start({ id: 'c', scenes: [{ id: 'a', stage: 'meadow', async run(g) { a = g.spawn('fiona:human', [0, 0, 0, 0]); b = g.spawn('guard', [0.5, 0, 1.2, 0]); await g.wait(99); } }] });
  await g.advance(2);
  const seen = () => { const q = project(g, eyes(a), 1600, 900); return q[2] > 0 && q[0] > 200 && q[0] < 1400 && q[1] > 100 && q[1] < 800; };
  g.cam.frame(a, 'medium'); assert.ok(seen());
  const c = g.cam.pos, e = eyes(a), dx = e[0] - c[0], dz = e[2] - c[2], t = Math.max(0, Math.min(1, ((b.pos[0] - c[0]) * dx + (b.pos[2] - c[2]) * dz) / (dx * dx + dz * dz)));
  assert.ok(t > 0.95 || Math.hypot(b.pos[0] - c[0] - dx * t, b.pos[2] - c[2] - dz * t) > 0.3, 'bystander is out of the way');
  b.remove(); a.walk([0, 0, 4]); g.cam.frame(a, 'close'); await g.advance(60); assert.ok(seen());
  a.halt(); a.turn(Math.PI); g.cam.frame(a, 'close'); assert.ok(g.cam.pos[2] < a.pos[2], 'framed from where the subject is turning');
  a.place([0, 0, 0, 0]); const o = g.spawn('guard', [0, 0, 2, Math.PI]);
  for (const side of [1, -1]) { g.cam.director = null; g.cam.frame(a, 'two', { from: o, side, angle: 0.5 }); assert.ok(g.cam.pos[2] > 1.5, 'two-shots lean toward the speaker'); }
});

test('conversation coverage leaves look room and keeps the listener in over-the-shoulder shots', async () => {
  const g = new Game(makeEnv(), { headless: true, quiet: true }); let a, b;
  await g.start({ id: 'c', scenes: [{ id: 'a', stage: 'meadow', async run(g) { a = g.spawn('fiona:human', [0, 0, 0, 0]); b = g.spawn('harold', [0, 0, 2.2, Math.PI]); await g.wait(99); } }] });
  await g.advance(2);
  const x = who => project(g, eyes(who), 1600, 900)[0] / 800 - 1;
  for (const side of [1, -1]) {
    g.cam.director = null; g.cam.shot({ pos: [side * 5, 1.5, 1], look: [0, 1, 1] });
    g.cam.frame(a, 'medium', { from: b });
    // With the camera on +X, the listener lies to screen left, so the speaker sits right of centre.
    assert.ok(x(a) * side > 0.1, 'look room ' + x(a));
    g.cam.frame(a, 'ots', { from: b });
    assert.equal(g.cam.shotState.kind, 'ots');
    assert.ok(g.cam.pos[0] * side > 0 && g.cam.pos[2] > 2.2, 'behind the listener on the same side');
    assert.ok(x(a) * side > 0.05 && x(b) * side < -0.3 && Math.abs(x(b)) < 1.4, `speaker ${x(a)} listener ${x(b)}`);
  }
});
