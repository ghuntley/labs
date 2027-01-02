import test from 'node:test';
import assert from 'node:assert/strict';
import { Director, autopilot } from '../../games/children-of-men/js/core/director.js';
import * as C from '../../games/children-of-men/js/campaign.js';

const { CHAPTERS, SCENES } = C;
const copy = o => JSON.parse(JSON.stringify(o));
const staging = d => ({
  look: d.look, music: d.music, torch: d.torch, cam: !!d.cam, fade: d.fadeTo, tags: [...d.tags].sort(), fires: Object.keys(d.fires).sort(),
  props: Object.keys(d.props).filter(p => !/^it\d/.test(p)).sort(),
  cast: Object.values(d.cast).filter(a => !a.guard).map(a => `${a.id}:${a.model}:${a.hidden ? 'h' : ''}:${a.hold || ''}`).sort(),
});

test('every step of every scene can be resumed with its staging intact', () => {
  let n = 0;
  for (const s of SCENES) {
    const marks = [];
    const d = new Director(CHAPTERS, { on: (e, x) => { if (e === 'step' && d.si === s.si && x.k !== 'do') marks.push({ m: copy(d.bookmark()), st: staging(d) }); } });
    d.start(s.ci, s.si);
    for (let t = 0; d.si === s.si && d.mode !== 'end' && t < 900; t += 1 / 20) d.update(1 / 20, autopilot(d, 1 / 20));
    for (const { m, st } of marks) {
      const r = new Director(CHAPTERS); r.start(s.ci, s.si, m);
      const where = `${s.ch.n}.${s.si}.${m.step} ${m.k}`;
      assert.ok(r.resumed, where); assert.equal(r.idx, m.step, where); assert.equal(r.chScore, m.score, where);
      assert.deepEqual(staging(r), st, where); n++;
    }
  }
  assert.ok(n > 500);
});

test('a resumed scene plays on to the end of its chapter', () => {
  for (const s of SCENES.filter((_, i) => i % 3 === 0)) {
    const steps = s.sc.steps, mid = steps.findIndex((st, i) => i >= steps.length / 2 && st.k !== 'do');
    if (mid < 0) continue;
    const d = new Director(CHAPTERS); d.start(s.ci, s.si, { step: mid, k: steps[mid].k });
    for (let t = 0; d.mode !== 'end' && t < 2000; t += 1 / 20) d.update(1 / 20, autopilot(d, 1 / 20));
    assert.equal(d.mode, 'end', `${s.ch.n}.${s.si}`);
  }
});

const reach = (d, k) => { for (let i = 0; i < 20000 && d.step?.k !== k; i++) d.update(1 / 20, autopilot(d, 1 / 20)); assert.equal(d.step.k, k); };
const again = d => { const r = new Director(CHAPTERS); r.start(d.ci, d.si, copy(d.bookmark())); return r; };

test('the line, the things found, the round and the distance driven are kept', () => {
  let d = new Director(CHAPTERS); d.start(0);
  reach(d, 'say'); d.dlg.t = 1; d.advance();
  assert.equal(again(d).dlg.i, 1);
  reach(d, 'explore'); d.use(d.items[0]); d.skipTalk(); d.use(d.items[3]); d.skipTalk(); d.use(d.items[1]);
  let r = again(d);
  assert.deepEqual(r.items.filter(i => i.done).map(i => i.i), [0, 3], 'an item mid-sentence is offered again');
  assert.equal(r.got, 1); assert.equal(r.lore.size, 1); assert.equal(r.chScore, d.chScore - 20);

  d = new Director(CHAPTERS); d.start(16); reach(d, 'debate');
  d.skipTalk(); d.pick(d.ch_.best()); d.skipTalk();
  r = again(d); assert.equal(r.ch_.i, 1); assert.equal(r.ch_.score, d.ch_.score); assert.equal(r.dlg.cur.text, d.dlg.cur.text);

  d = new Director(CHAPTERS); d.start(8); reach(d, 'drive');
  while (d.ch_.prog < 0.5) d.update(1 / 20, autopilot(d, 1 / 20));
  r = again(d); assert.ok(Math.abs(r.ch_.prog - d.ch_.prog) < 0.01);
});

test('stale or damaged bookmarks fall back safely', () => {
  const d = new Director(CHAPTERS); d.start(0, 0, { step: 2, k: 'drive' }); assert.equal(d.idx, 0);
  const e = new Director(CHAPTERS); e.start(0, 0, { step: 2, k: 'explore', items: [99, 'x'], pos: [1e9, 0, 0, 0], score: NaN, lore: 5 });
  assert.equal(e.idx, 2); assert.equal(e.chScore, 0); assert.equal(e.got, 0);
  const s = C.mark(C.blank(), 7, 4);
  assert.ok(C.validSave(s) && C.started(s) && C.started(C.mark(C.blank(), 0, 2)));
  assert.deepEqual(C.bookmarkFor(s, { at: 3, step: 4 }), { at: 7, step: 4, k: '' });
  assert.equal(C.bookmarkFor(s, { at: 7, step: 4, line: 2 }).line, 2);
  assert.equal(C.bookmarkFor(C.blank(), null), null);
  assert.equal(C.record(s, 0, 10).step, 0);
});
