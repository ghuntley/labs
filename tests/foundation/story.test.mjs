import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import SOURCE from '../../games/foundation/core/book.js';
import { loadBook, SIM_KEYS, order, guessScore, grade } from '../../games/foundation/core/story.js';
import { Chronicle, bookmark, stageFor, makeTask, PROJ_TASKS } from '../../games/foundation/core/chronicle.js';
import { BY_ID } from '../../games/foundation/core/galaxy.js';
import { canAct } from '../../games/foundation/core/sim.js';
import { blank, validSave, cleared, CHAPTERS, JOURNAL_MAX } from '../../games/foundation/core/save.js';
import { build, out } from './build-story.mjs';

const book = loadBook(SOURCE);

test('the packed book matches its sources', () => assert.ok(readFileSync(out, 'utf8') === build(), 'run node tests/foundation/build-story.mjs'));

test('every chapter and every page of the novel is present', () => {
  assert.deepEqual(book.parts.map(p => p.chapters.length), [8, 7, 9, 6, 18]);
  assert.equal(book.chapters.length, CHAPTERS);
  const pages = book.chapters.flatMap(c => c.beats.map(b => b.page));
  for (let p = 7; p <= 200; p++) assert.ok(pages.includes(p), `page ${p}`);
  assert.deepEqual(pages, [...pages].sort((a, b) => a - b));
});

test('every beat is well formed and staged with a real asset', () => {
  for (const c of book.chapters) {
    assert.ok(BY_ID[c.at] !== undefined && c.beats.length > 0 && c.beats.length < 16, c.title);
    for (const b of c.beats) {
      const at = `p.${b.page}`;
      assert.ok(b.lines.length > 0, at);
      for (const d of b.details) assert.ok(d.t && d.d, at);
      assert.equal(!!b.ask, b.choices.length > 0, at);
      if (b.choices.length) assert.ok(b.choices.some(x => x.q === 2) && b.choices.length <= 3, at);
      for (const x of b.choices) for (const k in x.fx) assert.ok(['a', 'b', 'c', ...SIM_KEYS].includes(k), at + k);
      const st = stageFor(c, b);
      if (st.plate) for (const f of [`p_${st.plate}.webp`, `p_${st.plate}_d.webp`]) assert.ok(existsSync(new URL(`../../games/foundation/assets/${f}`, import.meta.url)), f);
      else if (st.site) assert.ok(st.site.kind && st.site.realm, at);
      else assert.ok(['orbit', 'voyage', 'approach', 'fleet', 'trade'].includes(st.space), at);
      const t = makeTask(b.task);
      if (t) {
        assert.ok(['goto', 'route', 'act', 'proj', 'guess', 'play'].includes(t.kind) && t.text, at);
        for (const i of t.ids || []) assert.ok(Number.isInteger(i), at);
        if (t.kind === 'act') assert.ok(Number.isInteger(t.act));
        if (t.kind === 'proj') assert.ok(PROJ_TASKS[t.focus]);
        if (t.after) assert.ok(b.choices.length > 0, at);
        for (const i of t.at || []) assert.ok(Number.isInteger(i), at);
      }
    }
  }
});

test('the whole Chronicle can be played from start to finish', () => {
  const c = new Chronicle(book); let chapters = 0;
  for (let i = 0; i < CHAPTERS; i++) {
    c.start(i);
    for (let n = 0; n < 200 && !c.over; n++) {
      const t = c.task;
      if (t?.kind === 'act' && !t.done) assert.equal(canAct(c.sim, t.act, t.ids[0]), '', `act on p.${c.beat.page}`);
      if (!c.ready) assert.equal(c.next(), '');
      c.look(0); assert.ok(c.auto());
    }
    assert.ok(c.over); assert.equal(c.result.grade, 3); chapters++;
  }
  assert.equal(chapters, 48); assert.ok(c.result.end);
});

test('any chapter can be entered directly', () => {
  const c = new Chronicle(book);
  for (const i of [47, 3, 20, 8, 29]) { c.start(i, 99); assert.equal(c.ch.i, i); assert.equal(c.b, c.ch.beats.length - 1); }
});

test('choices, guesses and tasks are judged', () => {
  assert.deepEqual(order(3, 5).sort(), [0, 1, 2]); assert.deepEqual(order(3, 5), order(3, 5));
  assert.equal(guessScore(92, 92.5, 40), 2); assert.equal(guessScore(86, 92.5, 40), 1); assert.equal(guessScore(60, 92.5, 40), 0);
  assert.equal(grade({ total: 4, good: 1 }), 1);
  const c = new Chronicle(book).start(0);
  assert.equal(c.visit(0), 'miss'); assert.equal(c.visit(BY_ID.synnax), 'done'); assert.equal(c.task.q, 1);
  assert.ok(c.look(0)); assert.ok(!c.look(0));
  c.next(); const bad = c.choices.findIndex(x => x.q === 0), m = c.run.m[0];
  c.choose(bad); assert.ok(c.run.m[0] < m); assert.equal(c.choose(0), null);
});

test('saves are validated', () => {
  const d = blank(); assert.ok(validSave(d)); assert.equal(cleared(d), 0);
  for (const bad of [null, {}, { ...d, ch: '9'.repeat(48) }, { ...d, at: 48 }, { ...d, fx: [0] }, { ...d, x: 1 }, { ...d, pts: -1 }, { ...d, j: [] }, { ...d, j: ['<script>', '', '', '', ''] }, { ...d, j: ['A'.repeat(500), '', '', '', ''] }]) assert.ok(!validSave(bad));
  assert.ok(JSON.stringify(d).length < 400);
});

const state = c => JSON.stringify({ ch: c.ch.i, b: c.b, over: c.over, run: c.run, crun: c.crun, seen: [...c.seen].sort(), pick: c.beat.choices.indexOf(c.chosen),
  task: c.task && [c.task.done, c.task.q, c.task.done ? 0 : c.task.misses, c.task.kind === 'guess' ? c.task.value.toFixed(1) : 0, c.task.kind === 'route' && !c.task.done ? [...c.task.got].sort() : 0],
  g: c.sim.g, y: c.sim.year, own: [...c.sim.own].join(''), infl: [...c.sim.infl].map(v => v.toFixed(3)).join(), res: c.over ? c.result : 0 });

test('a journal restores every page of the Chronicle exactly', () => {
  const c = new Chronicle(book), d = blank(); let n = 0;
  const check = () => {
    const j = c.journal(), r = new Chronicle(book);
    assert.ok(j.length <= JOURNAL_MAX && validSave({ ...d, j: [j, '', '', '', ''] }), j);
    assert.ok(r.resume(c.part.n, j)); assert.equal(state(r), state(c)); assert.equal(r.journal(), j);
    return j;
  };
  for (let i = 0; i < CHAPTERS; i++) {
    c.start(i);
    while (!c.over) {
      n++;
      c.beat.details.forEach((_, k) => (n + k) % 2 && c.look(k));
      const t = c.task;
      if (t?.after) { check(); c.choose(n % c.choices.length); check(); c.slip(); c.slip(); }
      if (t) {
        if (t.kind === 'play' && !t.after) c.slip();
        if (t.ids) { c.visit(t.ids.includes(100) ? 101 : 100); if (t.kind === 'route') c.visit(t.ids[1]); }
        if (t.kind === 'guess') t.value = Math.round((t.lo + 3.3) * 10) / 10;
        check();
        if (n % 3 === 0) c.skip(); else if (t.kind === 'guess') c.guess(t.target - 5.2); else while (!t.done) c.auto();
        check();
      }
      if (c.choices.length) { c.choose(n % c.choices.length); if (n % 4 === 0) check(); }
      c.next();
    }
    d.j[c.part.n - 1] = check();
  }
  assert.ok(validSave(d)); assert.ok(JSON.stringify(d).length < 1500);
});

test('replaying a chapter replaces it, and bad journals are refused', () => {
  const c = new Chronicle(book);
  const play = i => { c.start(i); while (!c.over) c.auto(); };
  play(0); play(1);
  const once = c.run.pts;
  play(1); assert.equal(c.run.pts, once);
  c.start(2, 1);
  assert.deepEqual(bookmark(book, 1, c.journal()), { ch: 2, beat: 1, over: false, touched: true });
  assert.equal(bookmark(book, 2, c.journal()), null);
  assert.equal(bookmark(book, 1, new Chronicle(book).start(0).journal()).touched, false);
  for (const bad of ['', 'zz', null, '__AA']) assert.equal(new Chronicle(book).resume(1, bad), false);
  assert.ok(new Chronicle(book).resume(1, 'AA__'));
  const p = new Chronicle(book); for (const ch of book.parts[3].chapters) { p.start(ch.i); while (!p.over) p.auto(); }
  p.start(book.parts[3].chapters[0].i); assert.equal(p.run.pts, 0);
});
