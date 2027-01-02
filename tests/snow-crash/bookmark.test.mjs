import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../games/snow-crash/core/campaign.js';
import { ahead, bookmark, readBookmark, resumeAt } from '../../games/snow-crash/core/bookmark.js';
import { emptyInput } from '../../games/snow-crash/core/sim.js';
import { Bot } from '../../games/snow-crash/core/bot.js';

const all = C.CHAPTERS.flatMap(c => c.beats.map((b, i) => ({ ch: c.n, b: i, mode: b.mode, n: b.lines.length })));
const tally = (ch, b) => ({ ch, b, from: 0, score: 1200, fails: 1, beatFails: 1, skips: 0, hp: 80, n: 1, time: 42.5, stats: { near: 3 } });
const trip = (run, g) => readBookmark(JSON.parse(JSON.stringify(bookmark(run, g))), run.ch, run.b);
const next = g => { g.update(0.2, emptyInput()); g.update(1 / 60, { ...emptyInput(), a: true, pa: true }); };

test('the chapter tally survives leaving and belongs to one scene', () => {
  const m = trip(tally(2, 1), null);
  assert.equal(m.score, 1200); assert.equal(m.from, 0); assert.equal(m.beatFails, 1); assert.deepEqual(m.stats, { near: 3 });
  assert.equal(readBookmark(bookmark(tally(2, 1), null), 3, 0), null);
  for (const junk of [null, 5, 'x', {}, { ch: 99, b: 0 }]) assert.equal(readBookmark(junk, 1, 0), null);
  const odd = readBookmark({ ch: 2, b: 1, score: 'lots', fails: -4, from: 9, stats: { '<b>': 1, near: NaN } }, 2, 1);
  assert.equal(odd.score, 0); assert.equal(odd.fails, 0); assert.equal(odd.from, 1); assert.deepEqual(odd.stats, { near: 0 });
});

test('a conversation resumes on the same line', () => {
  const x = all.find(a => a.mode === 'talk' && a.n > 6), g = C.startBeat(x.ch, x.b);
  for (let i = 0; i < 4; i++) next(g);
  assert.equal(g.i, 4);
  const h = C.startBeat(x.ch, x.b); resumeAt(h, trip(tally(x.ch, x.b), g).spot);
  assert.equal(h.i, 4); assert.equal(h.cur.text, g.cur.text); assert.equal(h.intel, g.intel);
  assert.deepEqual(h.events.map(e => e.type), ['line']);
});

test('every research session resumes mid-topic or between topics and can be finished', () => {
  for (const x of all.filter(a => a.mode === 'research')) {
    const g = C.startBeat(x.ch, x.b), bot = new Bot(); bot.gap = 0.2;
    const step = (s, b) => { s.update(1 / 60, b.read(s, 1 / 60)); s.events.length = 0; };
    while (g.open && !g.over) step(g, bot);
    if (g.over) continue;
    let h = C.startBeat(x.ch, x.b); resumeAt(h, trip(tally(x.ch, x.b), g).spot);
    assert.equal(h.open, null); assert.equal(h.said, g.said); assert.equal(h.intel, g.intel);
    while (!g.open) step(g, bot);
    next(g);
    h = C.startBeat(x.ch, x.b); resumeAt(h, trip(tally(x.ch, x.b), g).spot);
    assert.equal(h.said, g.said, `${x.ch}.${x.b}`); assert.equal(h.intel, g.intel); assert.equal(h.cur?.text, g.cur?.text);
    const b2 = new Bot(); b2.gap = 0.2;
    while (!h.over && h.t < 600) step(h, b2);
    assert.equal(h.state, 'won'); assert.equal(h.said, h.lines.length);
  }
});

test('a won scene counts toward the next one', () => {
  const g = C.startBeat(1, 0); g.add(500); g.count('near', 2); g.win();
  const r = ahead(tally(1, 0), g), m = readBookmark(bookmark(r, null), 1, 1);
  assert.equal(m.score, 1700); assert.equal(m.n, 2); assert.equal(m.stats.near, 5); assert.equal(m.beatFails, 0);
});
