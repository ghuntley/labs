// Saves written by the first release still load, whatever has changed in how places look.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEATS } from '../../games/the-dark-forest/js/campaign.js';
import { Game } from '../../games/the-dark-forest/js/sim.js';
import { Bot } from '../../games/the-dark-forest/js/bot.js';

const saves = JSON.parse(readFileSync(new URL('saves.json', import.meta.url), 'utf8'));
test('saves from the first release resume and can be finished', () => {
  assert.equal(saves.length, BEATS.length);
  for (const { i, cast, s } of saves) {
    const b = BEATS[i], id = `${b.ch.n}.${b.bi} ${b.set}`, g = new Game(b);
    assert.equal(g.m.cast.map(c => c.id).join(','), cast, `${id}: the cast changed`);
    if (!s) continue;
    const h = new Game(b, { resume: s }), bot = new Bot({ skip: true, dwell: 0 });
    if (b.mode === 'walk' && s.m?.p) assert.ok(Math.hypot(h.m.p.x - s.m.p[0], h.m.p.z - s.m.p[1]) < 1.5, `${id}: the saved spot is blocked`);
    for (let k = 0; k < 300 * 30 && !h.done && !h.failed; k++) { h.step(1 / 30, bot.input(h, 1 / 30)); h.events.length = 0; }
    assert.ok(h.done, `${id}: ${h.failed || 'stuck'}`);
  }
});
