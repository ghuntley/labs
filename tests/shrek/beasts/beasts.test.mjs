import test from 'node:test';
import assert from 'node:assert/strict';
import { stage, finite } from '../heroes/harness.mjs';
import { CLIPS, CAST } from '../../../games/shrek/engine/vocab.js';
import { CLIP_INFO } from '../../../games/shrek/anim/info.js';
import { CLIP_MOVE, MOVES } from '../../../games/shrek/beasts/moves.js';
import { beast } from '../../../games/shrek/beasts/index.js';

const ALL = { ...CLIPS, ...CLIP_INFO };
const built = Object.keys(CAST).filter(id => CAST[id].by === 'beasts' && beast(id, CAST[id].looks[0]));

test('every clip maps to a creature move', () => {
  for (const c in ALL) assert.ok(MOVES[CLIP_MOVE[c]], `no move for ${c}`);
});

for (const id of built) {
  test(`${id} performs every clip`, async () => {
    const { make } = await stage(0), { a, fig, run } = await make(id);
    assert.ok(fig.loaded && fig.animate);
    for (const s of ['mouth', 'head', 'seat', 'back']) assert.ok(fig.hasSocket(s), s);
    run(0.1, 0); run(0.5, 0.25);
    for (const c in ALL) {
      if (ALL[c].loop) { a.halt(); a.pose(c); run(0.3, 0.1); } else { a.pose('idle'); a.play(c); run(0.4, 0.1); }
      assert.equal(finite(fig), null, c);
    }
    a.halt(); a.pose('idle');
    for (const v of [1, 3, 7]) { a.speed = v * a.pace; for (let i = 0; i < 30; i++) { a.pos[2] += a.speed / 30; run(1 / 30); } }
    a.speed = 0; a.yaw = 1; run(1);
    a.line = { text: 'hello there', dur: 2, t: 0, power: 1 }; a.gaze = [3, 2, 4]; run(0.5); a.line = null;
    assert.equal(finite(fig), null);
    fig.teleport(); run(0.1); fig.dispose();
  });
}

test('donkey plants hooves on a slope and turns to look', async () => {
  const { g, make } = await stage(3), { a, fig, run } = await make('donkey');
  g.world.ground = (x, y, z) => ({ y: z * 0.2 });
  run(1);
  const F = fig.animator.feet; assert.ok(F[0].gy > 0.02 && F[2].gy < -0.02);
  a.gaze = [5, 1.2, 2]; run(1.5);
  assert.ok(fig.animator.lookY > 0.5);
});

test('costumes show their own pieces and fur scales with the tier', async () => {
  const { make } = await stage(3);
  for (const id of ['donkey', 'dragon']) for (const look of CAST[id].looks) {
    const { fig, run } = await make(`${id}:${look}`); run(0.3);
    const tags = fig.meshes.map(m => m.userData.part.tag).filter(Boolean);
    assert.deepEqual(tags, look === 'plain' ? [] : [look], `${id}:${look}`);
    assert.equal(finite(fig), null);
    if (id === 'donkey') assert.ok(fig.shells.length > 0);
    if (id === 'dragon') assert.ok(fig.hasSocket('collar') && fig.hasSocket('seat2'));
    fig.dispose();
  }
  const low = await (await stage(1)).make('donkey'); assert.ok(!low.fig.shells);
});

test('a resting smile gives way to sadness', async () => {
  const { make } = await stage(1), { fig } = await make('donkey');
  const f = fig.face, show = n => { f.setFace(n); f.fresh = true; f.update(0.1); return f.W.smileL || 0; };
  assert.ok(show('neutral') > 0.2); assert.ok(show('sad') < 0.05);
});
