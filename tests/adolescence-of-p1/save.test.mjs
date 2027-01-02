// A saved game picks up at the line or objective where the player stopped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../games/adolescence-of-p1/js/story/index.js';
import { Game } from '../../games/adolescence-of-p1/core/game.js';
import { LIMITS, blank, validSave } from '../../games/adolescence-of-p1/core/net.js';

const moment = g => `${g.sc.id} ${g.mode} ${g.line?.t || g.ask?.ask || g.walk?.goal || (g.chal && g.chal.kind + g.chal.level) || ''}`;
const cast = g => [...g.actors.values()].map(a => `${a.id}:${a.prop || ''}`).sort();
function onward(g, pick) {
  if (g.mode === 'say') g.next();
  else if (g.mode === 'ask') g.choose(pick % g.ask.opts.length);
  else if (g.mode === 'play') { g.chal.score = 100; g.finishPlay(false); }
  else if (g.mode === 'walk') { const it = g.walk.items.find(i => g.open(i) && i.k !== 'go') || g.target; const p = g.itemPos(it); [g.me.x, g.me.z] = g.beside({ x: p.x, z: p.z, yaw: 0 }, 0.9, g.me); g.use(it); }
  g.events.length = 0;
}
const resume = (ci, b) => new Game(CHAPTERS, { chapter: ci, scene: b.sc, at: b, quick: true });

test('bookmarks fit the save format', () => {
  for (const c of CHAPTERS) for (const s of c.scenes) {
    assert.ok(s.steps.length < LIMITS.step, s.id);
    const asks = s.steps.filter(q => q.ask); assert.ok(asks.length <= 4, s.id);
    for (const q of asks) { assert.ok(q.opts.length <= 3, s.id); for (const o of q.opts) assert.ok(o.steps.length < LIMITS.sub); }
  }
});

for (const pick of [0, 1, 2]) test(`every moment of the story can be resumed (choice ${pick + 1})`, () => {
  let n = 0;
  CHAPTERS.forEach((c, ci) => c.scenes.forEach((sc, si) => {
    const g = new Game(CHAPTERS, { chapter: ci, scene: si, quick: true }); g.score = 700;
    for (let i = 0; i < 400 && g.si === si && g.mode !== 'end'; i++) {
      const b = g.bookmark(), kind = g.stack[1]?.kind;
      assert.ok(validSave({ ...blank(), ch: ci, ...b }), JSON.stringify(b));
      if (i > 0 && kind !== 'go' && kind !== 'rest') {
        const h = resume(ci, b), want = moment(g);
        assert.equal(h.score, g.score);
        assert.ok(!h.events.some(e => e.type === 'sfx' || e.type === 'enter'), 'replayed cues stay silent');
        if (kind === 'item') assert.equal(h.mode, 'walk', want);
        else {
          assert.equal(moment(h), want);
          assert.deepEqual(cast(h), cast(g), want);
          assert.equal(h.power, g.power, want); assert.equal(h.gatesOpen, g.gatesOpen, want);
          if (g.me && g.mode !== 'walk') assert.ok(Math.hypot(h.me.x - g.me.x, h.me.z - g.me.z) < 5, `${want}: resumed far from where play was`);
        }
        if (g.walk) assert.deepEqual(h.walk.items.map(x => x.done), g.walk.items.map(x => x.done), want);
        n++;
      }
      onward(g, pick);
    }
    assert.ok(g.si !== si || g.mode === 'end', sc.id);
  }));
  assert.ok(n > 700, String(n));
});

test('a won challenge stays won and a stale bookmark is harmless', () => {
  const g = new Game(CHAPTERS, { quick: true });
  while (g.mode !== 'play') onward(g, 0);
  const at = g.bookmark(); assert.equal(resume(0, at).mode, 'play');
  onward(g, 0); const after = g.bookmark();
  assert.ok(after.step > at.step); assert.equal(after.pts, at.pts + 100);
  assert.notEqual(resume(0, after).mode, 'play');
  const k = resume(0, { sc: 0, step: 255, sub: 9, pick: 255, items: 255, pts: 0 }); assert.equal(k.si, 1);
});
