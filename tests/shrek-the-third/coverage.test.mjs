import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, flush } from '../../games/shrek-the-third/core/game.js';
import { makeEnv } from '../../games/shrek-the-third/core/headless.js';
import { project } from '../../games/shrek-the-third/core/layout.js';
import { SIZES, solve, followHead } from '../../games/shrek-the-third/core/coverage.js';
import { T } from '../../games/shrek-the-third/core/tuning.js';

const EMOS = ['calm', 'tender', 'furious', 'theatrical', 'sad', 'joking', 'surprised', 'calm'];
async function stage(o = {}, run = async () => {}) {
  const lines = Object.fromEntries(EMOS.map((emo, i) => [`c.${i + 1}`, { who: i % 2 ? 'charming' : 'artie', emo, int: 0.5 + (i % 3) * 0.2, text: i === 4 ? 'This is a rather long and sorrowful line that goes on for quite some time, long enough to look away.' : 'Well, here we are again.' }]));
  const g = new Game(makeEnv(), { headless: true, auto: true, quiet: true, aspect: 16 / 9, ...o });
  await g.start({ id: 'cov', mode: true, sets: ['meadow'], lines, beats: [{ id: 'a', set: 'meadow', async run(g) { g.hero('artie', [0, 0, 0, 0]); g.spawn('charming', [0, 0, 2.5, Math.PI]); g.cutscene(true); await run(g); await g.wait(100); } }] });
  await flush(); g.step(1 / 30); await flush();
  return g;
}
const inView = (g, p, w = 1600, h = 900) => { const [x, y, z] = project(g, p, w, h); return z > 0 && x > w * 0.1 && x < w * 0.9 && y > h * 0.1 && y < h * 0.9; };

test('every size keeps the eyes in frame on wide and tall screens', async () => {
  for (const [w, h] of [[1600, 900], [450, 900]]) {
    const g = await stage({ aspect: w / h }), a = g.actor('artie'), b = g.actor('charming');
    for (const kind of [...Object.keys(SIZES), 'ots', 'two']) {
      g.cam.cover(a, kind, { from: b, dur: 3 });
      assert.ok(inView(g, a.eye, w, h), `${kind} ${w}x${h}`);
      if (kind === 'two') assert.ok(inView(g, b.eye, w, h), 'two keeps both');
      assert.equal(g.cam.subject, a);
    }
  }
});

test('reverse shots stay on one side of the line', async () => {
  const g = await stage(), a = g.actor('artie'), b = g.actor('charming');
  for (const kind of ['close', 'mcu', 'ots', 'two']) {
    g.cam.cover(a, kind, { from: b }); const x1 = g.cam.pos[0];
    g.cam.cover(b, kind, { from: a }); const x2 = g.cam.pos[0];
    assert.ok(x1 * x2 > 0, `${kind}: ${x1} ${x2}`);
  }
});

test('the lens steps around bystanders and walls', async () => {
  const g = await stage(), a = g.actor('artie'), b = g.actor('charming');
  const s0 = solve(g.cam, a, 'medium', { from: b });
  const m = s0.pos.map((v, i) => (v + a.eye[i]) / 2);
  const x = g.spawn('x', 'knight', [m[0], 0, m[2]]);
  const s1 = solve(g.cam, a, 'medium', { from: b });
  assert.ok(s1.cost < 5 && Math.hypot(s1.pos[0] - s0.pos[0], s1.pos[2] - s0.pos[2]) > 0.3);
  x.remove();
  g.world.add({ box: [0, 2, 1.2, 20, 4, 0.2] });
  const s2 = solve(g.cam, a, 'full', { from: b });
  assert.ok(g.world.clear(a.eye, s2.pos, 'cam'));
});

test('shot choice follows feeling and avoids jump cuts', async () => {
  const g = await stage(), a = g.actor('artie'), b = g.actor('charming');
  assert.equal(g.cam.pick({ id: '1', emo: 'calm', text: 'Hi.' }, a, b, { n: 0 }), 'two');
  assert.equal(g.cam.pick({ id: '2', emo: 'heartbroken', int: 0.9, text: 'No.' }, b, a), 'close');
  assert.notEqual(g.cam.pick({ id: '3', emo: 'heartbroken', int: 0.9, text: 'No.' }, b, a), 'close');
});

test('a conversation plays through and glances at the listener on long lines', async () => {
  let done = false;
  const g = await stage({}, async g => { await g.talk('c'); done = true; });
  let reacted = false;
  for (let i = 0; i < 30 * 60 && !done; i++) {
    g.step(1 / 30); await flush();
    const L = g.line; if (L?.id === 'c.5' && L.t > L.dur * T.coverReactAtFrac + 0.1 && g.cam.subject !== L.actorRef) reacted = true;
  }
  assert.ok(done && reacted);
});

test('authored shots infer their subject', async () => {
  const g = await stage(), b = g.actor('charming');
  g.cam.shot({ pos: [1, 1.7, 0.8], look: [0, 1.6, 2.5], fov: 30 });
  assert.equal(g.cam.subject, null); assert.equal(g.cam.star, b);
  g.cam.shot({ pos: [1, 1.7, 0.8], look: [0, 1.6, 2.5], subject: null });
  assert.equal(g.cam.star, null);
});

test('framed shots follow a straying head within limits', () => {
  assert.deepEqual(followHead('close', [0, -T.followBiasM, 0]), [0, 0, 0]);
  const d = followHead('close', [0, -0.3, 0]); assert.ok(d[1] < -0.1 && d[1] > -0.3);
  assert.ok(Math.abs(Math.hypot(...followHead('close', [0, -3, 0])) - T.followMaxM) < 1e-9);
  assert.equal(followHead('wide', [0, -1, 0]), null); assert.equal(followHead('shot', [0, -1, 0]), null);
});
