// Staging that the animators rely on: bodies, cameras and pursuers keep out of each other's way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';

const play = async (id, beat, each, o = {}) => {
  const i = (await loadChapter(id)).beats.findIndex(b => b.id === beat); assert.ok(i >= 0, beat);
  const r = await autoplay(id, { beat: i, single: true, limit: 120, ...o, each(g) { if (g.beat === i) each(g); } });
  assert.equal(r.beats.length, 1, `${id}/${beat}: ${r.error || r.reason || JSON.stringify(r.stuck)}`); assert.deepEqual(r.warnings, []);
  return r;
};
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

test('a body thrown into a wall stays upright on the way', async () => {
  for (const [beat, who, mark] of [['first', 'smith', 'wall_a'], ['crush', 'neo', 'kiosk']]) {
    const flew = new Set();
    await play('subway', beat, g => {
      const a = g.actor(who), to = g.where(mark).pos;
      if (a?.mode === 'fixed' && a.act && Math.abs(a.pos[2] - to[2]) < 0.05 && Math.abs(a.pos[0] - to[0]) < 1.5) flew.add(a.act.clip);
    });
    assert.deepEqual([...flew], ['hit_heavy'], beat);
  }
});

test('Neo runs clear of the camera after snatching the phone', async () => {
  for (const aspect of [16 / 9, 9 / 19.5]) {
    let near = 99, past = 99, n = 0;
    await play('chase', 'snatch', g => {
      const neo = g.actor('neo'), suit = g.actor('suit');
      if (!neo?.held.handL || !suit || g.cam.mode !== 'shot' || neo.speed < 1) return;
      n++; near = Math.min(near, flat(neo.pos, g.cam.pos)); past = Math.min(past, flat(neo.pos, suit.pos));
    }, { aspect });
    assert.ok(n > 10, 'Neo runs'); assert.ok(near > 1.8, `camera ${near.toFixed(2)} m at ${aspect}`); assert.ok(past > 0.6, `suit ${past.toFixed(2)} m`);
  }
});

test('pursuers in the market keep their own places and report their real pace', async () => {
  let near = 99, top = 0;
  await play('chase', 'market', g => {
    const c = ['brown', 'smith', 'jones'].map(id => g.actor(id)).filter(a => a && !a.removed);
    for (const a of c) { top = Math.max(top, a.speed); for (const b of c) if (a !== b && a.pos[2] > -50 && b.pos[2] > -50) near = Math.min(near, flat(a.pos, b.pos)); }
  }, { autoSkip: true });
  assert.ok(near > 0.8 && near < 99, `pursuers ${near} m apart`); assert.ok(top > 3, `pace ${top}`);
});

test('Smith is left to the animator while the light breaks out of him', async () => {
  let n = 0;
  await play('the-one', 'absorb', g => {
    const sm = g.actor('smith'); if (!sm?.fx.cracks) return;
    n++; if (sm.act?.clip === 'spasm') return;
    assert.ok(!sm.ik.handL && !sm.ik.handR, 'no hand targets'); assert.ok(!sm.lookAt && !sm.act);
  });
  assert.ok(n > 30);
});

test('the low shot of Neo\'s body keeps clear of kneeling Brown', async () => {
  let near = Infinity;
  await play('the-one', 'gone', g => {
    const b = g.actor('brown');
    if (b?.base === 'kneel' && g.cam.pos[1] < 0.8) near = Math.min(near, flat(g.cam.pos, b.pos));
  });
  assert.ok(near > 0.6 && near < Infinity, `camera ${near.toFixed(2)} m from Brown`);
});
