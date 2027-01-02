// A saved game picks up at the line or objective where the player stopped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../games/neuromancer/js/story/index.js';
import { walk } from '../../games/neuromancer/core/script.js';
import { Game } from '../../games/neuromancer/core/game.js';
import { free } from '../../games/neuromancer/core/layouts.js';
import { LIMITS, blank, validSave } from '../../games/neuromancer/core/net.js';

const DT = 1 / 30;
const moment = g => `${g.sc.id} ${g.mode} ${g.line?.text || g.choice?.text || g.goal?.label || g.course?.id || ''}`;
const cast = g => [...g.actors.values()].filter(a => !a.leaving).map(a => a.id).sort();
// Step through a scene the quick way.
function onward(g, pick) {
  if (g.mode === 'say' || g.mode === 'wait') g.mode = 'next';
  else if (g.mode === 'choose') g.choose(Math.min(pick, g.choice.opts.length - 1));
  else if (['play', 'task', 'run'].includes(g.mode)) { if (g.goal && typeof g.goal.at === 'string') { const m = g.where(g.goal.at); if (free(g.L, m.x, m.z)) Object.assign(g.p, { x: m.x, z: m.z }); } if (g.goal?.t === 'gather') { const m = g.where(g.goal.at.at(-1)); Object.assign(g.p, { x: m.x, z: m.z }); } if (g.goal?.t === 'chase') { const r = g.goal.runner, [x, z] = r.path.at(-1); Object.assign(g.p, { x, z }); } g.skipGoal(); }
  else g.update(DT);
  g.events.length = 0;
  for (const a of g.actors.values()) if (a.path?.length && !a.chased) { [a.x, a.z] = a.path.at(-1); a.path = null; if (a.leaving) g.actors.delete(a.id); }
}

test('bookmarks fit the save format', () => {
  let looks = 0;
  for (const c of CHAPTERS) for (const s of c.scenes) {
    looks += s.looks.length; let choices = 0;
    assert.ok(s.steps.length < LIMITS.step, s.id);
    walk(s.steps, st => {
      if (st.t === 'choose') { choices++; for (const o of st.opts) assert.ok(o.steps.length < 255 && o.steps.every(q => ['say', 'do', 'note'].includes(q.t)), s.id); }
      if (st.t === 'if') for (const q of [...st.yes, ...st.no]) assert.ok(['say', 'do', 'note'].includes(q.t), s.id);
    });
    assert.ok(choices <= 1, `${s.id}: one choice per scene`);
  }
  assert.ok(looks <= 30);
});

for (const pick of [0, 1]) test(`every moment of the campaign can be resumed (choice ${pick + 1})`, () => {
  let n = 0;
  CHAPTERS.forEach((c, ci) => c.scenes.forEach((sc, si) => {
    const g = new Game(CHAPTERS, { chapter: ci, scene: si }); g.readNotes = true; g.chScore = 700;
    for (let i = 0; i < 400 && g.si === si && g.mode !== 'chapterEnd'; i++) {
      if (['say', 'choose', 'play', 'task', 'run', 'next'].includes(g.mode) && i > 0) {
        const b = g.bookmark();
        assert.ok(validSave({ ...blank(), ch: ci, ...b }), JSON.stringify(b));
        const want = g.mode === 'next' ? null : moment(g);
        const h = new Game(CHAPTERS, { chapter: ci, scene: b.sc, flags: [...g.flags] }); h.readNotes = true;
        h.resume(b);
        assert.ok(h.events.every(e => e.type === 'scene' || (e.type === 'fx' && e.past)));
        assert.equal(h.chScore, g.chScore);
        h.update(DT); while (h.mode === 'wait') onward(h, pick);
        if (want) {
          assert.equal(moment(h), want);
          assert.deepEqual(cast(h), cast(g), want);
          assert.equal(h.notes.length, g.notes.length, want);
          if (g.mode === 'say') assert.ok(Math.hypot(h.p.x - g.p.x, h.p.z - g.p.z) < 4.5, `${want}: resumed far from where play was`);
        } else if (b.sc === si) assert.equal(h.si, si);
        n++;
      }
      onward(g, pick);
    }
  }));
  assert.ok(n > 1000);
});

test('a finished objective stays finished, and leaving resumes in the next scene', () => {
  const g = new Game(CHAPTERS);
  while (g.mode !== 'play') onward(g, 0);
  const at = g.bookmark(); assert.ok(at.step > 0);
  g.complete(100); assert.equal(g.bookmark().sc, 1); assert.equal(g.bookmark().pts, 100);
  while (g.mode !== 'leave') onward(g, 0);
  assert.deepEqual(g.bookmark(), { sc: 1, step: 0, sub: 0, pick: 0, pts: 100 });
  const h = new Game(CHAPTERS); const passed = h.resume(at);
  assert.ok(passed.length >= 2 && passed[0].text.startsWith('The sky'));
  h.update(DT); assert.equal(h.mode, 'play');
  const m = new Game(CHAPTERS, { scene: 1 }); while (m.mode !== 'play') onward(m, 0);
  const was = m.bookmark(); m.complete(50); assert.equal(m.bookmark().step, was.step + 1);
  const k = new Game(CHAPTERS); k.resume({ step: 250, sub: 9, pick: 4 }); k.update(DT); assert.equal(k.mode, 'leave');
});
