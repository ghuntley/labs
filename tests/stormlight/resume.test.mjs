import test from 'node:test';
import assert from 'node:assert/strict';
import { C, chapters, index } from './load.mjs';
import { Mission } from '../../games/stormlight/core/mission.js';
import { autoplay, botInput, botUi } from '../../games/stormlight/core/bot.js';
import { newSave } from '../../games/stormlight/core/rpg.js';
import { readMarks, setMark, dropMark, cleanLog } from '../../games/stormlight/core/marks.js';

const make = (id, o = {}) => new Mission(chapters[id], C, newSave(), { arc: 'all', quick: true, ...o });
const again = m => make(m.ch.id, { resume: JSON.parse(JSON.stringify(m.snapshot())) });
const tick = m => { if (m.ui) { botUi(m); if (m.ui?.kind === 'game') m.step(1 / 30); } else m.step(1 / 30, botInput(m)); m.events.length = 0; };

test('a chapter picked up part way keeps its place, rewards and oaths', () => {
  const seen = new Set();
  for (const id of ['wok-003', 'wok-006', 'wok-067', 'wok-011', 'wor-056', 'ob-119', ...index.filter((_, i) => i % 61 === 7).map(c => c.id)]) {
    const m = make(id); m.w.god = true; let n = 0;
    while (m.phase !== 'done' && n++ < 20000) {
      if (m.phase === 'failed') m.skip();
      const key = `${m.g.stage}|${m.ui?.kind}|${m.beat.type}`;
      if ((!seen.has(key) || n % 97 === 0) && m.g.stage !== undefined || n % 211 === 0) {
        seen.add(key); const r = again(m);
        assert.ok(r.i === m.i || r.i === m.i + 1, `${id} ${key}: ${r.i} vs ${m.i}`);
        if (r.i === m.i && m.ui?.kind === 'lines' && (m.g.stage !== 'main' || m.beat.type === 'talk')) { assert.equal(r.ui?.i, m.ui.i, `${id} ${key}`); assert.deepEqual(r.ui.lines[r.ui.i], m.ui.lines[m.ui.i]); }
        if (r.i === m.i && m.ui?.kind === 'debate') assert.equal(r.g.round, m.g.round);
        if (r.i === m.i && m.who === r.who) assert.equal(r.w.S.ideal, m.w.S.ideal, `${id} ${key}`);
        assert.ok(r.stats.xp <= m.stats.xp && r.stats.xp >= m.mark.stats.xp);
      }
      tick(m);
    }
  }
  assert.ok(seen.size > 15, [...seen].join());
});

test('resuming after an oath and a found detail loses neither', () => {
  const K = o => make('wor-084', { arc: 'kaladin', ...o }), m = K(), k = m.beats.findIndex(b => b.type === 'oath') + 1; const d = m.details[0]; if (d) m.interact({ kind: 'detail', o: d });
  while (m.i < k) { if (m.beat.type === 'oath') { while (m.ui?.kind === 'lines') m.act('skip'); m.act('done'); } else m.skip(); }
  const r = K({ resume: m.snapshot() }); assert.equal(r.i, k); assert.equal(r.w.S.ideal, 3); assert.equal(r.stats.xp, m.stats.xp); assert.deepEqual([...r.found], [...m.found]);
  assert.equal(K({ from: k }).w.S.ideal, 3);
  autoplay(r, { limit: 600 }); assert.equal(r.phase, 'done');
  const full = autoplay(make('wok-003'), { limit: 600 }), half = make('wok-003'); while (half.i < 2) tick(half);
  assert.equal(autoplay(again(half), { limit: 600 }).stats.xp, full.stats.xp);
});

test('damaged bookmarks fall back safely', () => {
  for (const resume of [{ beat: 99 }, { beat: -1 }, { beat: 'x' }, { beat: 1, stats: { xp: 'lots', tones: 5 }, found: [1e9, 'a'], pos: [NaN, 0, 0], stage: 'main', pick: 77, round: -4, step: 1e9, got: 'no', at: [1e9, 1e9, 0] }, { beat: 0, stage: 'after', line: 500 }]) {
    for (const id of ['wok-003', 'wok-006']) { const m = make(id, { resume }); assert.ok(m.i >= 0 && Math.abs(m.w.p.x) < 200 && m.stats.xp < 1e5); }
  }
});

test('each path keeps its own bookmark', () => {
  const arcs = ['kaladin', 'shallan', 'all']; let M = readMarks(null, C, arcs); assert.equal(M.last, null);
  setMark(M, 'kaladin', 'wok-011', { beat: 3 }); setMark(M, 'shallan', 'wok-003', null, Array(100).fill(['', 'x']));
  M = readMarks(JSON.parse(JSON.stringify(M)), C, arcs); assert.equal(M.last, 'shallan'); assert.equal(M.at.kaladin.beat, 3); assert.equal(cleanLog(M.at.shallan.log).length, 60);
  dropMark(M, 'shallan'); assert.equal(M.last, null); assert.ok(M.at.kaladin);
  assert.equal(readMarks({ id: 'wok-003', arc: 'shallan', beat: 1 }, C, arcs).at.shallan.beat, 1);
  assert.deepEqual(readMarks({ at: { kaladin: { id: 'toString' }, nobody: { id: 'wok-003' } }, last: 'kaladin' }, C, arcs), { last: null, at: {} });
});
