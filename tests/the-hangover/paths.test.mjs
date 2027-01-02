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
// The autopilot takes a few shortcuts. This drives the same controls as a player would.
const hands = (g, sloppy) => {
  const inp = g.input; inp.x = inp.y = 0; inp.held.run = false;
  for (const j of [...g.jobs]) {
    if (!j.bot || !g.jobs.includes(j) || (j.kind === 'menu' && j.t < 0.3)) continue;
    if (sloppy && (j.kind === 'game' || (j.kind === 'react' && (g.slips = (g.slips || 0) + 1) % 400 < 150)) && j.t < 8) {
      if (g.rand() < 0.1) inp.tap(g.rand.pick(g.ui.buttons?.length ? g.ui.buttons : ['use']));
      const m = g.ui.menu?.items; if (m && g.rand() < 0.1) inp.pick = g.rand.int(0, m.length - 1);
      inp.x = Math.sin(j.t * 1.3); inp.y = g.ui.game?.kind === 'drive' ? 1 : Math.cos(j.t * 0.9);
      continue;
    }
    j.bot(inp, j);
  }
};
test('played by hand at full length', () => every({ quick: false, auto: false, limit: 500, host: { voice: () => 0.3 }, each: g => hands(g) }));
test('played carelessly', () => every({ quick: false, auto: false, limit: 600, retries: 3, host: { voice: () => 0.3 }, each: g => hands(g, true) }));
test('switching friends along the way', () => {
  let n = 0;
  return every({ each(g) { if (++n % 20 === 0 && g.free && g.canSwap && !g.ui.game) { const f = g.party.filter(p => p !== g.me && !p.fixed && p.visible); if (f.length) g.become(f[n % f.length]); } } });
});
