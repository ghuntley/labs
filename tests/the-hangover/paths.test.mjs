// The autopilot takes the first road through each chapter. These take the others.
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoplay } from '../../games/the-hangover/js/core/autoplay.js';
import { CHAPTERS } from '../../games/the-hangover/js/core/chapters.js';
import { loadChapter } from '../../games/the-hangover/js/core/registry.js';
import { Game } from '../../games/the-hangover/js/core/game.js';

const { menu, pick } = Game.prototype;
async function every(o, patch) {
  const bad = [];
  try {
    patch?.();
    for (const c of CHAPTERS) {
      const r = await autoplay(await loadChapter(c.id), { quick: true, limit: 300, seed: 31, ...o });
      if (r.state !== 'done' || r.warnings.length) bad.push(`${c.id}/${r.scene}: ${r.error?.stack || r.why || r.warnings.join('; ') || JSON.stringify(r.stuck)}`);
    }
  } finally { Object.assign(Game.prototype, { menu, pick }); }
  assert.deepEqual(bad, []);
}
const other = last => () => {
  Game.prototype.menu = function (items, o = {}) {
    // Stray once per question; some are asked again until answered well.
    const asked = (this.asked ||= new Set()), q = this.shareKey(o.title + '|' + items.map(c => c.text).sort()[0]);
    const ok = asked.has(q) ? [] : items.map((c, i) => (c.off ? -1 : i)).filter(i => i >= 0 && i !== (o.auto ?? 0));
    asked.add(q);
    return menu.call(this, items, ok.length ? { ...o, auto: last ? ok.at(-1) : ok[0] } : o);
  };
  // Optional things first, and required things in reverse.
  Game.prototype.pick = function (items, o = {}) {
    const ks = Object.keys(items).filter(k => !items[k].off), seen = (this.tried ||= new Set());
    const k = ks.find(k => items[k].extra && !seen.has(this.shareKey(k))) ?? ks.filter(k => !items[k].extra).at(-1);
    if (k) seen.add(this.shareKey(k));
    return pick.call(this, items, k ? { ...o, auto: k } : o);
  };
};

test('other choices and optional finds', () => every({}, other(false)));
test('the last choice everywhere', () => every({}, other(true)));
test('skipping every cutscene', () => every({ autoSkip: true }));
test('friends online finding everything first', () => every({ shared: { has: () => true } }));
test('relaxed play with help', () => every({ easy: true, holdToMash: true, assist: 1 }));
test('switching friends along the way', () => {
  let n = 0;
  return every({ each(g) { if (++n % 20 === 0 && g.free && g.canSwap && !g.ui.game) { const f = g.party.filter(p => p !== g.me && !p.fixed && p.visible); if (f.length) g.become(f[n % f.length]); } } });
});
