// node --test tests/shrek-the-third/crown/crown.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay } from '../../../games/shrek-the-third/core/headless.js';
import { loadChapter } from '../../../games/shrek-the-third/core/registry.js';
import { chapters, sets } from '../../../games/shrek-the-third/story/crown/index.js';
import { CHAPTERS } from '../../../games/shrek-the-third/core/chapters.js';
import { freezeTag, stride, whack } from '../../../games/shrek-the-third/story/crown/lib/games2.js';
import * as G from '../../../games/shrek-the-third/story/crown/lib/games.js';
import { adapt } from '../../../games/shrek-the-third/story/crown/lib/portrait.js';
import { footprint } from '../../../games/shrek-the-third/story/crown/lib/dress.js';
import { project } from '../../../games/shrek-the-third/core/layout.js';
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

test('every other crown mechanic can be won on each difficulty', async () => {
  const near = (g, x, z) => [g.player.pos[0] + x, g.player.pos[1], g.player.pos[2] + z];
  const games = {
    timing: g => G.timing(g, { rounds: 3 }),
    charge: g => G.charge(g, { rounds: 2 }),
    herd: g => G.herd(g, { actors: [g.spawn('a', 'pig', near(g, 4, 3)), g.spawn('b', 'pig', near(g, -4, 5))] }),
    ferry: g => G.ferry(g, { items: [{ from: near(g, 4, 0), label: 'Take' }], to: near(g, -4, 2) }),
    catch: g => G.lanes(g, { count: 6, kind: 'crate' }),
    dodge: g => G.lanes(g, { mode: 'dodge', count: 6, kind: 'crate' }),
    fling: g => { g.cam.shot({ pos: near(g, 0, -6).map((v, i) => v + (i === 1 ? 3 : 0)), look: near(g, 0, 6) }); return G.fling(g, { targets: [near(g, -2, 6), near(g, 2, 6)], kind: 'crate' }); },
    course: g => G.course(g, { path: [near(g, 0, 0), near(g, 5, 40), near(g, 0, 80)], good: 'crate', bad: 'barrel', n: 8 }),
    seek: g => G.seek(g, { dur: 2 }),
    flee: g => G.flee(g, { goal: near(g, 0, 15), chasers: [g.spawn('c', 'pig', near(g, 0, -8))] }),
    calls: g => G.calls(g, { calls: [{ a: 'attack', text: 'A' }, { a: 'jump', text: 'B' }, { a: 'heavy', text: 'C' }] }),
    ...Object.fromEntries(['mash', 'stop', 'alt', 'hold'].map(k => ['micro-' + k, g => G.micro(g, { kind: k, verb: 'Go', text: 'Go' })])),
  };
  for (const difficulty of [0, 1, 2]) for (const [k, f] of Object.entries(games)) {
    const r = await autoplay(arena(async g => { g.vars.r = (await f(g)).score; }), { check: false, difficulty, limit: 120 });
    assert.equal(r.state, 'done', `${k}@${difficulty}: ${r.error?.stack || r.reason}`);
    assert.ok(r.game.vars.r > 0.6, `${k}@${difficulty} scored ${r.game.vars.r}`);
  }
});

test('portrait reframing keeps the chosen subjects in view', async () => {
  const r = await autoplay(arena(async g => {
    adapt(g);
    const a = g.player, p = a.pos, b = g.spawn('b', 'shrek', [p[0] + 3, p[1], p[2]]);
    g.cam.shot({ pos: [p[0], p[1] + 2, p[2] + 7], look: [p[0], p[1] + 1.5, p[2]], fov: 45, keep: [a, b] });
    await g.wait(0.1);
    g.vars.x = [a, b].map(q => project(g, q.eye, 390, 844)[0] / 390);
  }), { check: false, aspect: 390 / 844 });
  for (const x of r.game.vars.x) assert.ok(x > 0.05 && x < 0.95, `subject at ${x}`);
});

test('automatic dressing keeps clear of staged ground', () => {
  const used = footprint('c-hut');
  assert.ok(used(0, 0.5)); assert.ok(!used(100, 100));
  assert.ok(sets['c-hut'].env.dress.keepOut.some(k => typeof k === 'function'));
});

test('skipping every cutscene still reaches the end', async () => {
  for (const id of ids) {
    const r = await autoplay(id, { quick: true, limit: 400, autoSkip: true });
    assert.equal(r.state, 'done', `${id} stuck in ${r.beat}: ${r.error?.stack || r.reason}`);
    assert.deepEqual(r.warnings, [], id);
  }
});

test('the camera stays finite on a portrait screen', async () => {
  for (const id of ids) {
    let bad = null;
    await autoplay(id, { quick: true, limit: 400, aspect: 390 / 844, each(g) {
      const c = g.cam; if (!bad && ![...c.pos, ...c.look, c.fov, c.roll].every(Number.isFinite)) bad = `${id}/${g.chapter.beats[g.beat]?.id}`;
    } });
    assert.equal(bad, null);
  }
});

test('the library fight never strands Fiona', async () => {
  const ch = await loadChapter('invasion'), beat = ch.beats.findIndex(b => b.id === 'barricade');
  for (const [seed, difficulty] of [[7, 0], [9, 2], [11, 1], [15, 0]]) {
    const r = await autoplay(ch, { beat, single: true, seed, difficulty, autoSkip: true, limit: 120 });
    assert.equal(r.beats.length, 1, `seed ${seed}: ${JSON.stringify(r.stuck)}`);
  }
});
