// node --test tests/shrek-the-third/crown/crown.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay } from '../../../games/shrek-the-third/core/headless.js';
import { loadChapter } from '../../../games/shrek-the-third/core/registry.js';
import { chapters, sets } from '../../../games/shrek-the-third/story/crown/index.js';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';
import { freezeTag, stride, whack } from '../../../games/shrek-the-third/story/crown/lib/games2.js';
import { MEM, at, ROAD, fieldH } from '../../../games/shrek-the-third/story/crown/sets/memories.js';

const ids = Object.keys(chapters);

test('every chapter hides exactly one golden onion and covers its film range', async () => {
  for (const id of ids) {
    const ch = await loadChapter(id), meta = CHAPTERS.find(c => c.id === id), found = new Set();
    const r = await autoplay(ch, { quick: true, each(g) { for (const p of g.pickups.values()) if (p.kind === 'secret') found.add(p.key); } });
    assert.equal(r.state, 'done', id);
    assert.equal(found.size, 1, `${id}: ${found.size} golden onions`);
    for (let i = 1; i < ch.beats.length; i++) assert.ok(ch.beats[i].film[0] >= ch.beats[i - 1].film[0], `${id}: beats out of order`);
    assert.equal(ch.beats[0].film[0], meta.film[0], `${id} start`); assert.equal(ch.beats.at(-1).film[1], meta.film[1], `${id} end`);
  }
});

test('wrong answers never strand the player', async () => {
  for (const id of ids) {
    const seen = new Map();
    const r = await autoplay(id, { quick: true, limit: 400, each(g) {
      for (const t of g.tasks) if (t.kind === 'choose' && !t.wrong) {
        t.wrong = true; const key = g.ui.choices.prompt, n = seen.get(key) || 0; seen.set(key, n + 1);
        const orig = t.bot; t.bot = (i, k) => { orig(i, k); if (n < 2) i.choice = (i.choice + 1) % g.ui.choices.items.length; };
      }
    } });
    assert.equal(r.state, 'done', `${id} stuck in ${r.beat}: ${r.error?.stack || r.reason}`);
    assert.deepEqual(r.warnings, [], id);
    if (id === 'gingy') { assert.ok(r.said.includes('lie.1') && r.said.includes('truth.1')); assert.ok(r.game.vars.slips >= 3); }
  }
});

const arena = run => ({ id: 'arena', lines: {}, beats: [{ id: 'a', title: 'a', set: 'meadow', run: async g => { g.hero('fiona', 'start'); await run(g); } }] });
const idle = g => { for (const t of g.tasks) if (t.kind === 'activity') t.bot = () => {}; };

test('freeze, stride and whack can be won and always end', async () => {
  const games = {
    freeze: g => freezeTag(g, {}),
    stride: g => stride(g, { dur: 3 }),
    whack: g => { g.cam.shot({ pos: [0, 2, 8], look: [0, 1, 0] }); return whack(g, { spots: [[-2, 0, 0], [0, 0, 0], [2, 0, 0]], n: 6, bad: 3, make: (g, i, p) => g.addProp('w' + i, { pos: p }) }); },
  };
  for (const [k, f] of Object.entries(games)) {
    const won = await autoplay(arena(async g => { g.vars.r = (await f(g)).score; }), { check: false });
    assert.equal(won.state, 'done', k); assert.ok(won.game.vars.r > 0.8, `${k} scored ${won.game.vars.r}`);
    const lazy = await autoplay(arena(async g => { g.vars.r = (await f(g)).score; }), { check: false, each: idle, limit: 200 });
    assert.equal(lazy.state, 'done', `${k} never ends for an idle player`);
  }
});

test('memories do not overlap and the road is drivable', () => {
  const xs = Object.values(MEM).map(m => m.x).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 50);
  assert.equal(at('school', 1, 2, 3)[0], MEM.school.x + 1);
  for (let i = 1; i < ROAD.length; i++) assert.ok(Math.abs(ROAD[i][1] - ROAD[i - 1][1]) < 3);
  assert.equal(fieldH(0, 0), fieldH(0, 0)); assert.ok(Math.abs(fieldH(5, 5)) < 0.5);
  assert.ok(sets['c-memories']);
});
