import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES, createGame, botInput, W, H } from '../../games/ready-player-one/core/arcade.js';
import { layoutFor } from '../../games/ready-player-one/js/hud.js';

const read = f => readFileSync(new URL(`../../games/ready-player-one/${f}`, import.meta.url), 'utf8');
const canvas = seen => new Proxy({}, { get: (o, k) => (k === 'fillText' || k === 'strokeText' ? (s, x, y) => seen.push([s, x, y]) : k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) });

test('each screen shape gets its own arrangement', () => {
  assert.equal(layoutFor(390, 664), 'tall'); assert.equal(layoutFor(820, 1180), 'tall');
  assert.equal(layoutFor(750, 340), 'short'); assert.equal(layoutFor(932, 430), 'short');
  assert.equal(layoutFor(1180, 820), 'wide'); assert.equal(layoutFor(1920, 1080), 'wide');
});

test('the world overlay draws shapes only', () => {
  assert.doesNotMatch(read('js/hud.js'), /fillText|strokeText/);
});

test('every HUD piece the code reaches for exists', () => {
  const html = read('index.html'), ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));
  for (const f of ['js/hud.js', 'js/ui.js', 'js/main.js', 'js/cabinet.js']) {
    for (const m of read(f).matchAll(/(?:\$|this\.(?:text|html|show|bar|timed))\('([\w-]+)'/g)) assert.ok(ids.has(m[1]), `${f}: #${m[1]}`);
  }
});

test('arcade messages stay off the playfield', () => {
  for (const id in GAMES) {
    const g = createGame(id, { seed: 3 }), seen = [], c = canvas(seen);
    for (let i = 0; i < 60 * 20 && !g.over; i++) { g.tick(1 / 60, botInput(g)); if (i % 30 === 0) { g.draw(c); assert.equal(typeof g.note, 'string'); } }
    // the Almanac's letter grid is the puzzle itself
    for (const [s, x, y] of seen) assert.ok((id === 'cipher' && s.length === 1) || y < H * 0.15 || y > H * 0.85 || x < W * 0.15 || x > W * 0.85, `${id}: "${s}"`);
  }
});

test('every arcade game can be won with the touch controls it offers', () => {
  for (const id in GAMES) {
    const def = GAMES[id], g = createGame(id, { seed: 5 }); g.touch = true; let n = 0;
    while (!g.over && n++ < 60 * 300) {
      const b = botInput(g); let i = { x: b.x, y: b.y, a: !!b.a, hit: !!b.hit };
      if (def.pad === 'none') {
        assert.ok(!b.hit, `${id} needs a button`);
        i = b.click ? { x: 0, y: 0, click: true, px: b.px, py: b.py } : { x: 0, y: 0 };
        if (id === 'scan') i = { x: 0, y: 0, a: true, px: g.c.x + b.x * 30, py: g.c.y + b.y * 30 };
      } else if (def.pad === 'lr') { i.y = 0; i.alt = b.y < 0; }
      else if (def.lanes) i = { lanes: b.lanes };
      else if (!def.btn) assert.ok(!b.hit && !b.a, `${id} needs a button`);
      if (['galaga', 'robotron', 'tempest'].includes(id)) i.auto = true;
      g.tick(1 / 60, i);
    }
    assert.ok(g.won, `${id}: ${g.msg}`);
  }
  const r = createGame('rhythm'); r.touch = true;
  for (let l = 0; l < 4; l++) assert.equal(r.laneAt(r.laneX(l)), l);
});
