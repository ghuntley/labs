// Plays chapters 12-23 off the default path: other answers, optional items, missed prompts, skipped cutscenes.
// FULL=1 node --test tests/the-hangover/afternoon/branches.test.mjs   runs at full speed. CH=trunk,jade narrows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../../../games/the-hangover/js/core/game.js';
import { autoplay } from '../../../games/the-hangover/js/core/autoplay.js';
import { loadChapter } from '../../../games/the-hangover/js/core/registry.js';
import { CHAPTERS } from '../../../games/the-hangover/js/core/chapters.js';

const ids = process.env.CH ? process.env.CH.split(',') : CHAPTERS.filter(c => c.act === 'afternoon' || c.act === 'homecoming').map(c => c.id);
const quick = !process.env.FULL;
const P = Game.prototype, orig = { menu: P.menu, pick: P.pick, react: P.react };

async function play(ch, o, mode) {
  const seen = new Map();
  if (mode) {
    P.menu = function (items, opt = {}) {
      const open = items.map((c, i) => (c.off ? -1 : i)).filter(i => i >= 0), best = opt.auto ?? open[0];
      const key = `${this.index}:${opt.title}:${items.map(c => c.text).join('|')}`, n = seen.get(key) || 0; seen.set(key, n + 1);
      const others = open.filter(i => i !== best);
      // A repeated question means the other answer loops, so fall back to the default.
      if (!others.length || n > 0) return orig.menu.call(this, items, opt);
      return orig.menu.call(this, items, { ...opt, auto: others[(mode - 1) % others.length] });
    };
    P.pick = function (items, opt = {}) {
      const extra = Object.keys(items).find(k => items[k].extra && !items[k].off);
      return orig.pick.call(this, items, extra ? { ...opt, auto: extra } : opt);
    };
    P.react = function (opt = {}) { return opt.once ? Promise.resolve('miss') : orig.react.call(this, opt); };
  }
  try { return await autoplay(ch, { limit: 400, ...o }); } finally { Object.assign(P, orig); }
}
const fine = (r, what) => {
  assert.equal(r.state, 'done', `${what}: ${r.scene} ${r.error?.stack || r.why || JSON.stringify(r.stuck)}`);
  assert.deepEqual(r.warnings, [], what);
};

for (const id of ids) test(`${id}: other paths`, async () => {
  const ch = await loadChapter(id);
  const a = await play(ch, { quick }, 1); fine(a, 'alternate');
  fine(await play(ch, { quick: true }, 2), 'second alternate');
  fine(await play(ch, { quick: true }, 3), 'third alternate');
  fine(await play(ch, { autoSkip: true, dt: 1 / 20 }), 'skipped cutscenes');
  if (!quick) { const b = await play(ch, {}); fine(b, 'default'); const heard = new Set([...a.said, ...b.said]); console.log(id, 'unheard on both paths:', Object.keys(ch.lines).filter(l => !heard.has(l)).join(' ')); }
});

test('scripted drives end on their marks', async () => {
  for (const [id, scene, place, stop = 'car'] of [['trunk', 1, 'aft-impound'], ['trunk', 2, 'aft-roadside'], ['exchange', 0, 'lakebed', 'meet_car']]) {
    for (const autoSkip of [false, true]) {
      let off = null;
      const r = await autoplay(id, { scene, single: true, autoSkip, limit: 200, each(g) {
        const c = g.things.get('car');
        if (off === null && g.placeId === place && c && !g.cine && g.jobs.some(j => j.kind === 'use' || j.kind === 'reach')) off = c.distTo(g.spot(stop));
      } });
      assert.ok(off !== null && off < 0.5, `${id}/${scene}: car stopped ${off} m from its mark`);
      assert.deepEqual(r.warnings, []);
    }
  }
});

test('every hidden snapshot has its picture', async () => {
  const { existsSync } = await import('node:fs');
  for (const id of ids) {
    const ch = await loadChapter(id);
    assert.ok(ch.photos?.length, `${id} hides no snapshot`);
    for (const p of ch.photos) assert.ok(existsSync(new URL(`../../../games/the-hangover/${p.art}`, import.meta.url)), `${p.art} is missing`);
  }
});
