import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS } from '../../games/dungeon-crawler-carl/story/chapters.js';
import { Game } from '../../games/dungeon-crawler-carl/core/game.js';
import { Bot } from '../../games/dungeon-crawler-carl/core/bot.js';
import * as S from '../../games/dungeon-crawler-carl/core/state.js';
import * as D from '../../games/dungeon-crawler-carl/core/data.js';
import { rng } from '../../games/dungeon-crawler-carl/core/util.js';

const save = (g, prev) => { const m = g.mark(); const d = JSON.parse(JSON.stringify(S.toSave(m.s, prev, m))); assert.ok(S.validSave(d), JSON.stringify(d)); return d; };
const load = d => new Game({ ch: d.ch, seed: 5, staged: true, god: true, state: S.fromSave(d, rng(5), d.ch, true), resume: S.placeOf(d) });
const world = g => ({ set: g.set, lay: g.lay, setN: g.setN, safe: g.safe, hud: g.hud, clock: g.clock, riding: g.riding, flip: g.flip, collapsed: g.collapsed, beacon: g.beacon, rave: g.rave,
  npcs: g.ents.filter(e => e.nid && !e.gone && !e.leaving).map(e => `${e.nid}:${e.look}${e.ally ? '+' : ''}`).sort() });
const story = s => ({ ach: [...s.ach].sort(), codex: [...s.codex].sort(), learned: [...s.learned].sort(), flags: [...s.flags].sort(), stars: s.stars, boxes: s.boxes.filter(b => !b.x).map(b => b.tier + b.kind + b.items.length).sort() });
const carried = s => ({ lvl: s.lvl, xp: Math.floor(s.xp), gold: Math.floor(s.gold), pts: s.pts, gear: s.gear, kills: s.kills, loot: s.boxes.filter(b => b.x).length,
  bag: Object.keys(D.ITEMS).filter(id => ['use', 'ammo'].includes(D.ITEMS[id].kind)).map(id => S.count(s, id)) });
const finish = (g, limit = 600) => { const b = new Bot(g, { delay: 0.05 }); for (let t = 0; t < limit && g.mode !== 'end'; t += 1 / 30) { g.update(1 / 30, b.step(1 / 30)); g.events.length = 0; } return g.mode; };

test('every step of the story can be saved and resumed', () => {
  const g = new Game({ ch: 1, seed: 2, staged: true, god: true, quick: true }), b = new Bot(g, { delay: 0.02, skill: 0.8 });
  let prev = S.SAVE0, seen = new Set(), checked = 0, played = 0;
  for (let c = 1; c <= 48; c++) {
    if (c > 1) g.nextChapter();
    for (let t = 0; t < 900 && g.mode !== 'end'; t += 1 / 20) {
      const m = g.mark(), id = `${c}.${m.beat}.${m.phase}`;
      if (!seen.has(id)) {
        seen.add(id);
        const d = prev = save(g, prev); checked++;
        assert.ok(JSON.stringify(d).length < 2000);
        const h = load(d), where = `chapter ${c} beat ${m.beat} phase ${m.phase}`;
        if (h.mode !== 'end') {
          assert.equal(h.bi, m.beat, where);
          const back = h.mark();
          assert.equal(back.phase, m.phase, where);
          assert.deepEqual(story(back.s), story(m.s), where);
          assert.deepEqual(carried(back.s), carried(m.s), where);
          assert.equal(back.score, m.score, where);
          if (m.phase === 0 || m.phase === 2) {
            if (m.phase === 0) assert.deepEqual([h.snap.set, h.snap.setN, h.snap.safe, h.snap.hud, h.snap.riding, h.snap.flip, h.snap.dm], [g.snap.set, g.snap.setN, g.snap.safe, g.snap.hud, g.snap.riding, g.snap.flip, g.snap.dm], where);
            assert.deepEqual(world(h), world(g), where);
            assert.equal(h.line?.text, g.line?.text, where);
          } else assert.equal(h.goal.kind, g.goal.kind, where);
          if (m.beat === Math.floor(CHAPTERS[c - 1].beats.length / 2) && c % 4 === 1 && !seen.has('p' + c)) { seen.add('p' + c); h.quick = true; assert.equal(finish(h), 'end', where); played++; }
        }
      }
      g.update(1 / 20, b.step(1 / 20)); g.events.length = 0;
    }
    assert.equal(g.mode, 'end', `chapter ${c}`);
    assert.equal(g.mark(), null);
    prev = S.toSave(g.s, prev); assert.equal(S.placeOf(prev), null);
  }
  assert.ok(checked > 349 && played >= 10, `${checked} ${played}`);
});

test('menu choices, deaths and skipped objectives survive a resume', () => {
  const bi = CHAPTERS[23].beats.findIndex(b => b.t === 'fight');
  const g = new Game({ ch: 24, beat: bi, seed: 3, staged: true }); while (g.mode === 'talk') g.skipTalk();
  g.s.pts = { str: 0, int: 0, con: 0, dex: 0, cha: 0 }; g.snap.s.pts = { ...g.s.pts };
  assert.ok(g.assign('con'));
  S.addBox(g.snap.s, { tier: 'gold', kind: 'Benefactor', items: [] }, 'carl', true);
  g.fail('test'); g.retry();
  let h = load(save(g));
  assert.equal(h.s.pts.con, 1); assert.equal(h.s.deaths, 1); assert.equal(h.chDeaths, 1);
  assert.ok(h.s.boxes.some(b => b.x && b.kind === 'Benefactor'));
  while (h.mode === 'talk') h.skipTalk();
  assert.ok(h.skipGoal());
  h = load(save(h)); assert.ok(h.skipped);
  // starting another chapter from the menu does not inherit the saved place
  const d = save(h); assert.equal(S.fromSave(d, rng(1), 20, true).ch, 20);
  assert.equal(S.placeOf({ ...d, beat: 63 }), null);
  for (const bad of [{ beat: 64 }, { bag: [-1] }, { loot: 'x' }, { at: new Array(17).fill(0) }, { run: [1.5] }]) assert.equal(S.validSave({ ...d, ...bad }), false);
});
